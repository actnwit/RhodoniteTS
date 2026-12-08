// src/webgpu/textures/WebGpuCubeTextures.ts
import HDRImage from "../../_deps/vendor__hdrpng.js";
import { HdriFormat } from "../../foundation/definitions/HdriFormat.js";
import { TextureParameter } from "../../foundation/definitions/TextureParameter.js";
import { Logger } from "../../foundation/misc/Logger.js";
import { convertHdrpngRgb9E5ToNative, decodePngToRgba8 } from "../../foundation/misc/PngDecoder.js";
import { Sampler } from "../../foundation/textures/Sampler.js";
import { packRgbaRowsForUpload } from "../helpers/packRgbaRowsForUpload.js";
import { cubeTextureReadWgsl } from "./WebGpuCubeTextureShaders.js";
import { drawRgba8AndReadBack } from "./WebGpuTextureReadback.js";
var WebGpuCubeTextures = class {
  constructor(resources) {
    this.VC = resources;
  }
  get PG() {
    return this.VC.getDeviceWrapper();
  }
  ZC(obj) {
    return this.VC.registerResource(obj);
  }
  QG(handle) {
    return this.VC.getResource(handle);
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
    const gpuDevice = this.PG.gpuDevice;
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
    const handle = this.ZC(cubemapTexture);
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
      return this.sL(engine, baseUri, mipLevelCount, isNamePosNeg);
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
  async sL(engine, baseUri, mipLevelCount, isNamePosNeg) {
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
    const gpuDevice = this.PG.gpuDevice;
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
    const handle = this.ZC(cubemapTexture);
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
    const gpuTexture = this.QG(textureHandle);
    const gpuDevice = this.PG.gpuDevice;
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
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdwdS90ZXh0dXJlcy9XZWJHcHVDdWJlVGV4dHVyZXMudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCBIRFJJbWFnZSBmcm9tICcuLi8uLi8uLi92ZW5kb3IvaGRycG5nLmpzJztcbmltcG9ydCB7IEhkcmlGb3JtYXQsIHR5cGUgSGRyaUZvcm1hdEVudW0gfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL0hkcmlGb3JtYXQnO1xuaW1wb3J0IHsgVGV4dHVyZVBhcmFtZXRlciB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvVGV4dHVyZVBhcmFtZXRlcic7XG5pbXBvcnQgeyBMb2dnZXIgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL21pc2MvTG9nZ2VyJztcbmltcG9ydCB7IGNvbnZlcnRIZHJwbmdSZ2I5RTVUb05hdGl2ZSwgZGVjb2RlUG5nVG9SZ2JhOCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vbWlzYy9QbmdEZWNvZGVyJztcbmltcG9ydCB0eXBlIHsgRGlyZWN0VGV4dHVyZURhdGEgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3JlbmRlcmVyL0NHQVBJUmVzb3VyY2VSZXBvc2l0b3J5JztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB7IFNhbXBsZXIgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3RleHR1cmVzL1NhbXBsZXInO1xuaW1wb3J0IHR5cGUgeyBDb3VudCwgU2l6ZSwgV2ViR1BVUmVzb3VyY2VIYW5kbGUgfSBmcm9tICcuLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgdHlwZSB7IFdlYkdwdURldmljZVdyYXBwZXIgfSBmcm9tICcuLi9jb250ZXh0L1dlYkdwdURldmljZVdyYXBwZXInO1xuaW1wb3J0IHsgcGFja1JnYmFSb3dzRm9yVXBsb2FkIH0gZnJvbSAnLi4vaGVscGVycy9wYWNrUmdiYVJvd3NGb3JVcGxvYWQnO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVSZXNvdXJjZSB9IGZyb20gJy4uL3Jlc291cmNlcy9XZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnknO1xuaW1wb3J0IHsgY3ViZVRleHR1cmVSZWFkV2dzbCB9IGZyb20gJy4vV2ViR3B1Q3ViZVRleHR1cmVTaGFkZXJzJztcbmltcG9ydCB7IGRyYXdSZ2JhOEFuZFJlYWRCYWNrIH0gZnJvbSAnLi9XZWJHcHVUZXh0dXJlUmVhZGJhY2snO1xuXG4vKipcbiAqIFdoYXQgYFdlYkdwdUN1YmVUZXh0dXJlc2AgbmVlZHMgZnJvbSB0aGUgcmVzb3VyY2UgcmVwb3NpdG9yeSB0aGF0IG93bnMgaXQuXG4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgV2ViR3B1Q3ViZVRleHR1cmVSZXNvdXJjZXMge1xuICAvKiogVGhlIGRldmljZSB3cmFwcGVyLCB3aGljaCBpcyBzZXQgd2hlbiB0aGUgcmVwb3NpdG9yeSBpcyBnaXZlbiBhIGRldmljZS4gKi9cbiAgZ2V0RGV2aWNlV3JhcHBlcigpOiBXZWJHcHVEZXZpY2VXcmFwcGVyIHwgdW5kZWZpbmVkO1xuICAvKiogUmVnaXN0ZXJzIGEgV2ViR1BVIG9iamVjdCBhbmQgcmV0dXJucyBpdHMgcmVzb3VyY2UgaGFuZGxlLiAqL1xuICByZWdpc3RlclJlc291cmNlKG9iajogV2ViR3B1UmVzb3VyY2UpOiBXZWJHUFVSZXNvdXJjZUhhbmRsZTtcbiAgLyoqIFJldHVybnMgdGhlIFdlYkdQVSBvYmplY3Qgb2YgYSByZXNvdXJjZSBoYW5kbGUuICovXG4gIGdldFJlc291cmNlKGhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUpOiBXZWJHcHVSZXNvdXJjZSB8IHVuZGVmaW5lZDtcbn1cblxuLyoqXG4gKiBDcmVhdGVzIHRoZSBjdWJlIHRleHR1cmVzIG9mIHRoZSBXZWJHUFUgYmFja2VuZCAoZnJvbSBkZWNvZGVkIGltYWdlcyBhbmQgaW1hZ2UgZmlsZXMpIGFuZCByZWFkcyB0aGVpciBmYWNlcyBiYWNrLlxuICpcbiAqIE93bmVkIGJ5IGBXZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnlgLCB3aGljaCBleHBvc2VzIHRoZXNlIG9wZXJhdGlvbnMgdGhyb3VnaCBpdHMgcHVibGljIG1ldGhvZHMuXG4gKi9cbmV4cG9ydCBjbGFzcyBXZWJHcHVDdWJlVGV4dHVyZXMge1xuICBwcml2YXRlIF9fcmVzb3VyY2VzOiBXZWJHcHVDdWJlVGV4dHVyZVJlc291cmNlcztcblxuICBjb25zdHJ1Y3RvcihyZXNvdXJjZXM6IFdlYkdwdUN1YmVUZXh0dXJlUmVzb3VyY2VzKSB7XG4gICAgdGhpcy5fX3Jlc291cmNlcyA9IHJlc291cmNlcztcbiAgfVxuXG4gIHByaXZhdGUgZ2V0IF9fd2ViR3B1RGV2aWNlV3JhcHBlcigpOiBXZWJHcHVEZXZpY2VXcmFwcGVyIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3Jlc291cmNlcy5nZXREZXZpY2VXcmFwcGVyKCk7XG4gIH1cblxuICBwcml2YXRlIF9fcmVnaXN0ZXJSZXNvdXJjZShvYmo6IFdlYkdwdVJlc291cmNlKTogV2ViR1BVUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fcmVzb3VyY2VzLnJlZ2lzdGVyUmVzb3VyY2Uob2JqKTtcbiAgfVxuXG4gIHByaXZhdGUgX19nZXRSZXNvdXJjZShoYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlKTogV2ViR3B1UmVzb3VyY2UgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fcmVzb3VyY2VzLmdldFJlc291cmNlKGhhbmRsZSk7XG4gIH1cblxuICAvKipcbiAgICogY3JlYXRlIGEgQ3ViZVRleHR1cmVcbiAgICpcbiAgICogQHBhcmFtIG1pcExldmVsQ291bnRcbiAgICogQHBhcmFtIGltYWdlc1xuICAgKiBAcGFyYW0gd2lkdGhcbiAgICogQHBhcmFtIGhlaWdodFxuICAgKiBAcmV0dXJucyByZXNvdXJjZSBoYW5kbGVcbiAgICovXG4gIGNyZWF0ZUN1YmVUZXh0dXJlKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIG1pcExldmVsQ291bnQ6IENvdW50LFxuICAgIGltYWdlczogQXJyYXk8e1xuICAgICAgcG9zWDogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICBuZWdYOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgIHBvc1k6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgbmVnWTogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICBwb3NaOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgIG5lZ1o6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgIH0+LFxuICAgIHdpZHRoOiBTaXplLFxuICAgIGhlaWdodDogU2l6ZVxuICApOiBbbnVtYmVyLCBTYW1wbGVyXSB7XG4gICAgY29uc3QgbWlwbWFwczogKEltYWdlQml0bWFwIHwgSFRNTENhbnZhc0VsZW1lbnQpW11bXSA9IFtdO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbWlwTGV2ZWxDb3VudDsgaSsrKSB7XG4gICAgICBjb25zdCBpbWFnZUJpdG1hcHM6IChJbWFnZUJpdG1hcCB8IEhUTUxDYW52YXNFbGVtZW50KVtdID0gW107XG4gICAgICBpZiAoaW1hZ2VzW2ldLnBvc1ggaW5zdGFuY2VvZiBJbWFnZUJpdG1hcCB8fCBpbWFnZXNbMF0ucG9zWCBpbnN0YW5jZW9mIEhUTUxDYW52YXNFbGVtZW50KSB7XG4gICAgICAgIGltYWdlQml0bWFwcy5wdXNoKGltYWdlc1tpXS5wb3NYIGFzIGFueSk7XG4gICAgICAgIGltYWdlQml0bWFwcy5wdXNoKGltYWdlc1tpXS5uZWdYIGFzIGFueSk7XG4gICAgICAgIGltYWdlQml0bWFwcy5wdXNoKGltYWdlc1tpXS5wb3NZIGFzIGFueSk7XG4gICAgICAgIGltYWdlQml0bWFwcy5wdXNoKGltYWdlc1tpXS5uZWdZIGFzIGFueSk7XG4gICAgICAgIGltYWdlQml0bWFwcy5wdXNoKGltYWdlc1tpXS5wb3NaIGFzIGFueSk7XG4gICAgICAgIGltYWdlQml0bWFwcy5wdXNoKGltYWdlc1tpXS5uZWdaIGFzIGFueSk7XG4gICAgICB9XG4gICAgICBtaXBtYXBzLnB1c2goaW1hZ2VCaXRtYXBzKTtcbiAgICB9XG4gICAgY29uc3QgZ3B1RGV2aWNlID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZTtcbiAgICBjb25zdCBpc0hkckxpbmVhciA9IChtaXBtYXBzWzBdWzBdIGFzIGFueSk/LmhkcmlGb3JtYXQgPT09IEhkcmlGb3JtYXQuSERSX0xJTkVBUjtcbiAgICAvLyBBIDMyLWJpdCBmbG9hdCB0ZXh0dXJlIGlzIG9ubHkgZmlsdGVyYWJsZSB3aXRoIHRoZSBvcHRpb25hbCBmbG9hdDMyLWZpbHRlcmFibGUgZmVhdHVyZS4gVGhlXG4gICAgLy8gdGV4dHVyZSBiaW5kIGdyb3VwIGxheW91dHMgdXNlIHRoZSBkZWZhdWx0IHNhbXBsZVR5cGUgJ2Zsb2F0Jywgc28gb24gZGV2aWNlcyB3aXRob3V0IHRoZVxuICAgIC8vIGZlYXR1cmUgKGlPUyBTYWZhcmkpIGJpbmRpbmcgYW4gcmdiYTMyZmxvYXQgdGV4dHVyZSBpcyBhIHZhbGlkYXRpb24gZXJyb3IgYW5kIGV2ZXJ5IGRyYXdcbiAgICAvLyB1c2luZyBpdCBpcyBkcm9wcGVkLiBIYWxmIGZsb2F0IGZpbHRlcmluZyBpcyBjb3JlIFdlYkdQVSwgc28gdXNlIGl0IGFzIHRoZSBmYWxsYmFjay5cbiAgICBjb25zdCBjdWJlbWFwRm9ybWF0OiBHUFVUZXh0dXJlRm9ybWF0ID0gaXNIZHJMaW5lYXJcbiAgICAgID8gZ3B1RGV2aWNlLmZlYXR1cmVzLmhhcygnZmxvYXQzMi1maWx0ZXJhYmxlJylcbiAgICAgICAgPyAncmdiYTMyZmxvYXQnXG4gICAgICAgIDogJ3JnYmExNmZsb2F0J1xuICAgICAgOiAncmdiYTh1bm9ybSc7XG4gICAgY29uc3QgY3ViZW1hcFRleHR1cmUgPSBncHVEZXZpY2UuY3JlYXRlVGV4dHVyZSh7XG4gICAgICBkaW1lbnNpb246ICcyZCcsXG4gICAgICBzaXplOiBbd2lkdGgsIGhlaWdodCwgNl0sXG4gICAgICBmb3JtYXQ6IGN1YmVtYXBGb3JtYXQsXG4gICAgICBtaXBMZXZlbENvdW50OiBtaXBMZXZlbENvdW50LFxuICAgICAgdXNhZ2U6IEdQVVRleHR1cmVVc2FnZS5URVhUVVJFX0JJTkRJTkcgfCBHUFVUZXh0dXJlVXNhZ2UuQ09QWV9EU1QgfCBHUFVUZXh0dXJlVXNhZ2UuUkVOREVSX0FUVEFDSE1FTlQsXG4gICAgfSk7XG5cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IG1pcExldmVsQ291bnQ7IGkrKykge1xuICAgICAgZm9yIChsZXQgaiA9IDA7IGogPCBtaXBtYXBzW2ldLmxlbmd0aDsgaisrKSB7XG4gICAgICAgIGNvbnN0IGltYWdlQml0bWFwID0gbWlwbWFwc1tpXVtqXTtcbiAgICAgICAgaWYgKChpbWFnZUJpdG1hcCBhcyBhbnkpLmhkcmlGb3JtYXQgPT09IEhkcmlGb3JtYXQuSERSX0xJTkVBUikge1xuICAgICAgICAgIC8vIEhEUiBpbWFnZSBpcyAzIGNoYW5uZWxzLCBzbyB3ZSBuZWVkIHRvIGNvbnZlcnQgaXQgdG8gNCBjaGFubmVsc1xuICAgICAgICAgIGNvbnN0IG5ld0Zsb2F0MzIzQXJyYXkgPSBuZXcgRmxvYXQzMkFycmF5KGltYWdlQml0bWFwLndpZHRoICogaW1hZ2VCaXRtYXAuaGVpZ2h0ICogNCk7XG4gICAgICAgICAgY29uc3QgZGF0YUZsb2F0ID0gKGltYWdlQml0bWFwIGFzIGFueSkuZGF0YUZsb2F0O1xuICAgICAgICAgIGNvbnN0IHNpemUgPSBpbWFnZUJpdG1hcC53aWR0aCAqIGltYWdlQml0bWFwLmhlaWdodDtcbiAgICAgICAgICBmb3IgKGxldCBrID0gMDsgayA8IHNpemU7IGsrKykge1xuICAgICAgICAgICAgbmV3RmxvYXQzMjNBcnJheVtrICogNF0gPSBkYXRhRmxvYXRbayAqIDNdO1xuICAgICAgICAgICAgbmV3RmxvYXQzMjNBcnJheVtrICogNCArIDFdID0gZGF0YUZsb2F0W2sgKiAzICsgMV07XG4gICAgICAgICAgICBuZXdGbG9hdDMyM0FycmF5W2sgKiA0ICsgMl0gPSBkYXRhRmxvYXRbayAqIDMgKyAyXTtcbiAgICAgICAgICAgIG5ld0Zsb2F0MzIzQXJyYXlbayAqIDQgKyAzXSA9IDEuMDtcbiAgICAgICAgICB9XG5cbiAgICAgICAgICBjb25zdCBpc0Zsb2F0MTYgPSBjdWJlbWFwRm9ybWF0ID09PSAncmdiYTE2ZmxvYXQnO1xuICAgICAgICAgIGNvbnN0IHBhY2tlZCA9IHBhY2tSZ2JhUm93c0ZvclVwbG9hZChuZXdGbG9hdDMyM0FycmF5LCBpbWFnZUJpdG1hcC53aWR0aCwgaW1hZ2VCaXRtYXAuaGVpZ2h0LCBpc0Zsb2F0MTYpO1xuXG4gICAgICAgICAgY29uc3QgYnVmZmVyID0gZ3B1RGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICAgICAgICBzaXplOiBwYWNrZWQuZGF0YS5ieXRlTGVuZ3RoLFxuICAgICAgICAgICAgdXNhZ2U6IEdQVUJ1ZmZlclVzYWdlLkNPUFlfU1JDLFxuICAgICAgICAgICAgbWFwcGVkQXRDcmVhdGlvbjogdHJ1ZSxcbiAgICAgICAgICB9KTtcblxuICAgICAgICAgIGlmIChpc0Zsb2F0MTYpIHtcbiAgICAgICAgICAgIG5ldyBVaW50MTZBcnJheShidWZmZXIuZ2V0TWFwcGVkUmFuZ2UoKSkuc2V0KHBhY2tlZC5kYXRhIGFzIFVpbnQxNkFycmF5KTtcbiAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgbmV3IEZsb2F0MzJBcnJheShidWZmZXIuZ2V0TWFwcGVkUmFuZ2UoKSkuc2V0KHBhY2tlZC5kYXRhIGFzIEZsb2F0MzJBcnJheSk7XG4gICAgICAgICAgfVxuICAgICAgICAgIGJ1ZmZlci51bm1hcCgpO1xuXG4gICAgICAgICAgY29uc3QgY29tbWFuZEVuY29kZXIgPSBncHVEZXZpY2UuY3JlYXRlQ29tbWFuZEVuY29kZXIoKTtcblxuICAgICAgICAgIGNvbW1hbmRFbmNvZGVyLmNvcHlCdWZmZXJUb1RleHR1cmUoXG4gICAgICAgICAgICB7XG4gICAgICAgICAgICAgIGJ1ZmZlcjogYnVmZmVyLFxuICAgICAgICAgICAgICBieXRlc1BlclJvdzogcGFja2VkLmJ5dGVzUGVyUm93LFxuICAgICAgICAgICAgICByb3dzUGVySW1hZ2U6IGltYWdlQml0bWFwLmhlaWdodCxcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICB7IHRleHR1cmU6IGN1YmVtYXBUZXh0dXJlLCBvcmlnaW46IFswLCAwLCBqXSwgbWlwTGV2ZWw6IGkgfSxcbiAgICAgICAgICAgIFtpbWFnZUJpdG1hcC53aWR0aCwgaW1hZ2VCaXRtYXAuaGVpZ2h0LCAxXVxuICAgICAgICAgICk7XG5cbiAgICAgICAgICBjb25zdCBjb21tYW5kQnVmZmVyID0gY29tbWFuZEVuY29kZXIuZmluaXNoKCk7XG4gICAgICAgICAgZ3B1RGV2aWNlLnF1ZXVlLnN1Ym1pdChbY29tbWFuZEJ1ZmZlcl0pO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIGdwdURldmljZS5xdWV1ZS5jb3B5RXh0ZXJuYWxJbWFnZVRvVGV4dHVyZShcbiAgICAgICAgICAgIHsgc291cmNlOiBpbWFnZUJpdG1hcCB9LFxuICAgICAgICAgICAgeyB0ZXh0dXJlOiBjdWJlbWFwVGV4dHVyZSwgb3JpZ2luOiBbMCwgMCwgal0sIG1pcExldmVsOiBpIH0sXG4gICAgICAgICAgICBbaW1hZ2VCaXRtYXAud2lkdGgsIGltYWdlQml0bWFwLmhlaWdodCwgMV1cbiAgICAgICAgICApO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuXG4gICAgY29uc3QgaGFuZGxlID0gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2UoY3ViZW1hcFRleHR1cmUpO1xuICAgIGNvbnN0IHdyYXBTID0gVGV4dHVyZVBhcmFtZXRlci5SZXBlYXQ7XG4gICAgY29uc3Qgd3JhcFQgPSBUZXh0dXJlUGFyYW1ldGVyLlJlcGVhdDtcbiAgICBjb25zdCBtaW5GaWx0ZXIgPSBtaXBMZXZlbENvdW50ID09PSAxID8gVGV4dHVyZVBhcmFtZXRlci5MaW5lYXIgOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhck1pcG1hcExpbmVhcjtcbiAgICBjb25zdCBtYWdGaWx0ZXIgPSBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcjtcblxuICAgIGNvbnN0IHNhbXBsZXIgPSBuZXcgU2FtcGxlcihlbmdpbmUsIHsgd3JhcFMsIHdyYXBULCBtaW5GaWx0ZXIsIG1hZ0ZpbHRlciwgYW5pc290cm9weTogZmFsc2UgfSk7XG4gICAgc2FtcGxlci5jcmVhdGUoKTtcblxuICAgIHJldHVybiBbaGFuZGxlLCBzYW1wbGVyXTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGUgQ3ViZSBUZXh0dXJlIGZyb20gaW1hZ2UgZmlsZXMuXG4gICAqIEBwYXJhbSBiYXNlVXJpIHRoZSBiYXNlIHVyaSB0byBsb2FkIGltYWdlcztcbiAgICogQHBhcmFtIG1pcExldmVsQ291bnQgdGhlIG51bWJlciBvZiBtaXAgbGV2ZWxzIChpbmNsdWRlIHJvb3QgbGV2ZWwpLiBpZiBubyBtaXBtYXAsIHRoZSB2YWx1ZSBzaG91bGQgYmUgMTtcbiAgICogQHJldHVybnMgdGhlIFdlYkdMUmVzb3VyY2VIYW5kbGUgZm9yIHRoZSBnZW5lcmF0ZWQgQ3ViZSBUZXh0dXJlXG4gICAqL1xuICBhc3luYyBjcmVhdGVDdWJlVGV4dHVyZUZyb21GaWxlcyhcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBiYXNlVXJpOiBzdHJpbmcsXG4gICAgbWlwTGV2ZWxDb3VudDogQ291bnQsXG4gICAgaXNOYW1lUG9zTmVnOiBib29sZWFuLFxuICAgIGhkcmlGb3JtYXQ6IEhkcmlGb3JtYXRFbnVtXG4gICkge1xuICAgIGlmIChoZHJpRm9ybWF0ID09PSBIZHJpRm9ybWF0LlJHQjlfRTVfUE5HKSB7XG4gICAgICByZXR1cm4gdGhpcy5fX2NyZWF0ZUN1YmVUZXh0dXJlUmdiOUU1RnJvbUZpbGVzKGVuZ2luZSwgYmFzZVVyaSwgbWlwTGV2ZWxDb3VudCwgaXNOYW1lUG9zTmVnKTtcbiAgICB9XG4gICAgY29uc3QgaW1hZ2VBcmdzOiBBcnJheTx7XG4gICAgICBwb3NYOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgIG5lZ1g6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgcG9zWTogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICBuZWdZOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgIHBvc1o6IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgbmVnWjogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgfT4gPSBbXTtcbiAgICBsZXQgd2lkdGggPSAwO1xuICAgIGxldCBoZWlnaHQgPSAwO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbWlwTGV2ZWxDb3VudDsgaSsrKSB7XG4gICAgICBjb25zdCBsb2FkT25lTGV2ZWwgPSAoKSA9PiB7XG4gICAgICAgIHJldHVybiBuZXcgUHJvbWlzZTxIVE1MSW1hZ2VFbGVtZW50W10gfCBIVE1MQ2FudmFzRWxlbWVudFtdPigocmVzb2x2ZSwgcmVqZWN0KSA9PiB7XG4gICAgICAgICAgbGV0IGxvYWRlZENvdW50ID0gMDtcbiAgICAgICAgICBjb25zdCBpbWFnZXM6IEhUTUxJbWFnZUVsZW1lbnRbXSA9IFtdO1xuICAgICAgICAgIGxldCBleHRlbnNpb24gPSAnLmpwZyc7XG4gICAgICAgICAgaWYgKGhkcmlGb3JtYXQgPT09IEhkcmlGb3JtYXQuSERSX0xJTkVBUikge1xuICAgICAgICAgICAgZXh0ZW5zaW9uID0gJy5oZHInO1xuICAgICAgICAgIH0gZWxzZSBpZiAoaGRyaUZvcm1hdCA9PT0gSGRyaUZvcm1hdC5SR0JFX1BORykge1xuICAgICAgICAgICAgZXh0ZW5zaW9uID0gJy5SR0JFLlBORyc7XG4gICAgICAgICAgfVxuXG4gICAgICAgICAgbGV0IHBvc1ggPSAnX3JpZ2h0Xyc7XG4gICAgICAgICAgbGV0IG5lZ1ggPSAnX2xlZnRfJztcbiAgICAgICAgICBsZXQgcG9zWSA9ICdfdG9wXyc7XG4gICAgICAgICAgbGV0IG5lZ1kgPSAnX2JvdHRvbV8nO1xuICAgICAgICAgIGxldCBwb3NaID0gJ19mcm9udF8nO1xuICAgICAgICAgIGxldCBuZWdaID0gJ19iYWNrXyc7XG4gICAgICAgICAgaWYgKGlzTmFtZVBvc05lZykge1xuICAgICAgICAgICAgcG9zWCA9ICdfcG9zeF8nO1xuICAgICAgICAgICAgbmVnWCA9ICdfbmVneF8nO1xuICAgICAgICAgICAgcG9zWSA9ICdfcG9zeV8nO1xuICAgICAgICAgICAgbmVnWSA9ICdfbmVneV8nO1xuICAgICAgICAgICAgcG9zWiA9ICdfcG9zel8nO1xuICAgICAgICAgICAgbmVnWiA9ICdfbmVnel8nO1xuICAgICAgICAgIH1cblxuICAgICAgICAgIGNvbnN0IGZhY2VzID0gW1xuICAgICAgICAgICAgW2Jhc2VVcmkgKyBwb3NYICsgaSArIGV4dGVuc2lvbiwgJ3Bvc1gnXSxcbiAgICAgICAgICAgIFtiYXNlVXJpICsgbmVnWCArIGkgKyBleHRlbnNpb24sICduZWdYJ10sXG4gICAgICAgICAgICBbYmFzZVVyaSArIHBvc1kgKyBpICsgZXh0ZW5zaW9uLCAncG9zWSddLFxuICAgICAgICAgICAgW2Jhc2VVcmkgKyBuZWdZICsgaSArIGV4dGVuc2lvbiwgJ25lZ1knXSxcbiAgICAgICAgICAgIFtiYXNlVXJpICsgcG9zWiArIGkgKyBleHRlbnNpb24sICdwb3NaJ10sXG4gICAgICAgICAgICBbYmFzZVVyaSArIG5lZ1ogKyBpICsgZXh0ZW5zaW9uLCAnbmVnWiddLFxuICAgICAgICAgIF07XG4gICAgICAgICAgZm9yIChsZXQgaiA9IDA7IGogPCBmYWNlcy5sZW5ndGg7IGorKykge1xuICAgICAgICAgICAgY29uc3QgZmFjZSA9IGZhY2VzW2pdWzFdO1xuICAgICAgICAgICAgbGV0IGltYWdlOiBhbnk7XG4gICAgICAgICAgICBpZiAoaGRyaUZvcm1hdCA9PT0gSGRyaUZvcm1hdC5IRFJfTElORUFSIHx8IGhkcmlGb3JtYXQgPT09IEhkcmlGb3JtYXQuUkdCOV9FNV9QTkcpIHtcbiAgICAgICAgICAgICAgaW1hZ2UgPSBuZXcgSERSSW1hZ2UoKTtcbiAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgIGltYWdlID0gbmV3IEltYWdlKCk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICBpbWFnZS5oZHJpRm9ybWF0ID0gaGRyaUZvcm1hdDtcblxuICAgICAgICAgICAgKGltYWdlIGFzIGFueSkuc2lkZSA9IGZhY2U7XG4gICAgICAgICAgICAoaW1hZ2UgYXMgYW55KS51cmkgPSBmYWNlc1tqXVswXTtcbiAgICAgICAgICAgIGltYWdlLmNyb3NzT3JpZ2luID0gJ0Fub255bW91cyc7XG4gICAgICAgICAgICBpbWFnZS5vbmxvYWQgPSAoKSA9PiB7XG4gICAgICAgICAgICAgIGxvYWRlZENvdW50Kys7XG4gICAgICAgICAgICAgIGltYWdlcy5wdXNoKGltYWdlKTtcbiAgICAgICAgICAgICAgaWYgKGxvYWRlZENvdW50ID09PSA2KSB7XG4gICAgICAgICAgICAgICAgcmVzb2x2ZShpbWFnZXMpO1xuICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9O1xuICAgICAgICAgICAgaW1hZ2Uub25lcnJvciA9ICgpID0+IHtcbiAgICAgICAgICAgICAgcmVqZWN0KChpbWFnZSBhcyBhbnkpLnVyaSk7XG4gICAgICAgICAgICB9O1xuICAgICAgICAgICAgaW1hZ2Uuc3JjID0gZmFjZXNbal1bMF07XG4gICAgICAgICAgfVxuICAgICAgICB9KTtcbiAgICAgIH07XG5cbiAgICAgIGxldCBpbWFnZXM6IEhUTUxJbWFnZUVsZW1lbnRbXSB8IEhUTUxDYW52YXNFbGVtZW50W107XG4gICAgICB0cnkge1xuICAgICAgICBpbWFnZXMgPSBhd2FpdCBsb2FkT25lTGV2ZWwoKTtcbiAgICAgIH0gY2F0Y2ggKF9lKSB7XG4gICAgICAgIC8vIFRyeSBhZ2FpbiBvbmNlXG4gICAgICAgIHRyeSB7XG4gICAgICAgICAgaW1hZ2VzID0gYXdhaXQgbG9hZE9uZUxldmVsKCk7XG4gICAgICAgIH0gY2F0Y2ggKHVyaSkge1xuICAgICAgICAgIC8vIEdpdmUgdXBcbiAgICAgICAgICBMb2dnZXIuZGVmYXVsdC5lcnJvcihgZmFpbGVkIHRvIGxvYWQgJHt1cml9YCk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGNvbnN0IGltYWdlQml0bWFwczogSW1hZ2VCaXRtYXBbXSB8IEhUTUxDYW52YXNFbGVtZW50W10gPSBbXTtcbiAgICAgIGZvciAoY29uc3QgaW1hZ2Ugb2YgaW1hZ2VzISkge1xuICAgICAgICBpZiAoKGltYWdlIGFzIGFueSkuaGRyaUZvcm1hdCA9PT0gSGRyaUZvcm1hdC5IRFJfTElORUFSKSB7XG4gICAgICAgICAgaW1hZ2VCaXRtYXBzLnB1c2goaW1hZ2UgYXMgYW55KTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBhd2FpdCAoaW1hZ2UgYXMgYW55KS5kZWNvZGUoKTtcbiAgICAgICAgICBjb25zdCBpbWFnZUJpdG1hcCA9IGF3YWl0IGNyZWF0ZUltYWdlQml0bWFwKGltYWdlKTtcbiAgICAgICAgICBpbWFnZUJpdG1hcHMucHVzaChpbWFnZUJpdG1hcCBhcyBhbnkpO1xuICAgICAgICAgIChpbWFnZUJpdG1hcCBhcyBhbnkpLnNpZGUgPSAoaW1hZ2UgYXMgYW55KS5zaWRlO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBjb25zdCBpbWFnZU9iajoge1xuICAgICAgICBwb3NYPzogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICAgIG5lZ1g/OiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgICAgcG9zWT86IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgICBuZWdZPzogRGlyZWN0VGV4dHVyZURhdGE7XG4gICAgICAgIHBvc1o/OiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgICAgbmVnWj86IERpcmVjdFRleHR1cmVEYXRhO1xuICAgICAgfSA9IHt9O1xuICAgICAgZm9yIChjb25zdCBpbWFnZUJpdG1hcCBvZiBpbWFnZUJpdG1hcHMpIHtcbiAgICAgICAgc3dpdGNoICgoaW1hZ2VCaXRtYXAgYXMgYW55KS5zaWRlKSB7XG4gICAgICAgICAgY2FzZSAncG9zWCc6XG4gICAgICAgICAgICBpbWFnZU9iai5wb3NYID0gaW1hZ2VCaXRtYXA7XG4gICAgICAgICAgICBicmVhaztcbiAgICAgICAgICBjYXNlICdwb3NZJzpcbiAgICAgICAgICAgIGltYWdlT2JqLnBvc1kgPSBpbWFnZUJpdG1hcDtcbiAgICAgICAgICAgIGJyZWFrO1xuICAgICAgICAgIGNhc2UgJ3Bvc1onOlxuICAgICAgICAgICAgaW1hZ2VPYmoucG9zWiA9IGltYWdlQml0bWFwO1xuICAgICAgICAgICAgYnJlYWs7XG4gICAgICAgICAgY2FzZSAnbmVnWCc6XG4gICAgICAgICAgICBpbWFnZU9iai5uZWdYID0gaW1hZ2VCaXRtYXA7XG4gICAgICAgICAgICBicmVhaztcbiAgICAgICAgICBjYXNlICduZWdZJzpcbiAgICAgICAgICAgIGltYWdlT2JqLm5lZ1kgPSBpbWFnZUJpdG1hcDtcbiAgICAgICAgICAgIGJyZWFrO1xuICAgICAgICAgIGNhc2UgJ25lZ1onOlxuICAgICAgICAgICAgaW1hZ2VPYmoubmVnWiA9IGltYWdlQml0bWFwO1xuICAgICAgICAgICAgYnJlYWs7XG4gICAgICAgIH1cbiAgICAgICAgaWYgKGkgPT09IDApIHtcbiAgICAgICAgICB3aWR0aCA9IGltYWdlQml0bWFwLndpZHRoO1xuICAgICAgICAgIGhlaWdodCA9IGltYWdlQml0bWFwLmhlaWdodDtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgaW1hZ2VBcmdzLnB1c2goXG4gICAgICAgIGltYWdlT2JqIGFzIHtcbiAgICAgICAgICBwb3NYOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgICAgICBuZWdYOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgICAgICBwb3NZOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgICAgICBuZWdZOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgICAgICBwb3NaOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgICAgICBuZWdaOiBEaXJlY3RUZXh0dXJlRGF0YTtcbiAgICAgICAgfVxuICAgICAgKTtcbiAgICB9XG4gICAgY29uc3QgW3Jlc291cmNlSGFuZGxlLCBzYW1wbGVyXSA9IHRoaXMuY3JlYXRlQ3ViZVRleHR1cmUoZW5naW5lLCBtaXBMZXZlbENvdW50LCBpbWFnZUFyZ3MsIHdpZHRoLCBoZWlnaHQpO1xuICAgIHJldHVybiBbcmVzb3VyY2VIYW5kbGUsIHNhbXBsZXIsIHdpZHRoLCBoZWlnaHRdIGFzIFtudW1iZXIsIFNhbXBsZXIsIG51bWJlciwgbnVtYmVyXTtcbiAgfVxuXG4gIC8qKlxuICAgKiBMb2FkcyBSR0I5X0U1IFBORyBjdWJlbWFwIGZhY2VzIGFuZCB1cGxvYWRzIHRoZW0gYXMgYSBuYXRpdmUgcmdiOWU1dWZsb2F0IGN1YmUgdGV4dHVyZS5cbiAgICogcmdiOWU1dWZsb2F0IGlzIDQgYnl0ZXMgcGVyIHRleGVsIGFuZCBmaWx0ZXJhYmxlOyB0aGUgaGFyZHdhcmUgY29udmVydHMgdGhlIHNoYXJlZC1leHBvbmVudFxuICAgKiB2YWx1ZXMgYmVmb3JlIGZpbHRlcmluZywgc28gc21vb3RoIHByZWZpbHRlcmVkIHJlZmxlY3Rpb25zIGRvIG5vdCBiYW5kLlxuICAgKi9cbiAgcHJpdmF0ZSBhc3luYyBfX2NyZWF0ZUN1YmVUZXh0dXJlUmdiOUU1RnJvbUZpbGVzKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIGJhc2VVcmk6IHN0cmluZyxcbiAgICBtaXBMZXZlbENvdW50OiBDb3VudCxcbiAgICBpc05hbWVQb3NOZWc6IGJvb2xlYW5cbiAgKTogUHJvbWlzZTxbbnVtYmVyLCBTYW1wbGVyLCBudW1iZXIsIG51bWJlcl0+IHtcbiAgICBjb25zdCBmYWNlTmFtZXMgPSBpc05hbWVQb3NOZWdcbiAgICAgID8gWydwb3N4JywgJ25lZ3gnLCAncG9zeScsICduZWd5JywgJ3Bvc3onLCAnbmVneiddXG4gICAgICA6IFsncmlnaHQnLCAnbGVmdCcsICd0b3AnLCAnYm90dG9tJywgJ2Zyb250JywgJ2JhY2snXTtcbiAgICBjb25zdCBsZXZlbHM6IFVpbnQzMkFycmF5W11bXSA9IFtdO1xuICAgIGxldCB3aWR0aCA9IDA7XG4gICAgbGV0IGhlaWdodCA9IDA7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBtaXBMZXZlbENvdW50OyBpKyspIHtcbiAgICAgIGNvbnN0IGZhY2VzOiBVaW50MzJBcnJheVtdID0gW107XG4gICAgICBmb3IgKGNvbnN0IGZhY2Ugb2YgZmFjZU5hbWVzKSB7XG4gICAgICAgIGNvbnN0IHVybCA9IGAke2Jhc2VVcml9XyR7ZmFjZX1fJHtpfS5SR0I5X0U1LlBOR2A7XG4gICAgICAgIGNvbnN0IHJlc3BvbnNlID0gYXdhaXQgZmV0Y2godXJsKTtcbiAgICAgICAgaWYgKCFyZXNwb25zZS5vaykge1xuICAgICAgICAgIHRocm93IG5ldyBFcnJvcihgRmFpbGVkIHRvIGxvYWQgJHt1cmx9OiAke3Jlc3BvbnNlLnN0YXR1c31gKTtcbiAgICAgICAgfVxuICAgICAgICBjb25zdCBwbmcgPSBhd2FpdCBkZWNvZGVQbmdUb1JnYmE4KG5ldyBVaW50OEFycmF5KGF3YWl0IHJlc3BvbnNlLmFycmF5QnVmZmVyKCkpKTtcbiAgICAgICAgaWYgKGkgPT09IDApIHtcbiAgICAgICAgICB3aWR0aCA9IHBuZy53aWR0aDtcbiAgICAgICAgICBoZWlnaHQgPSBwbmcuaGVpZ2h0O1xuICAgICAgICB9XG4gICAgICAgIGZhY2VzLnB1c2goY29udmVydEhkcnBuZ1JnYjlFNVRvTmF0aXZlKHBuZy5kYXRhLCBwbmcud2lkdGggKiBwbmcuaGVpZ2h0KSk7XG4gICAgICB9XG4gICAgICBsZXZlbHMucHVzaChmYWNlcyk7XG4gICAgfVxuXG4gICAgY29uc3QgZ3B1RGV2aWNlID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZTtcbiAgICBjb25zdCBjdWJlbWFwVGV4dHVyZSA9IGdwdURldmljZS5jcmVhdGVUZXh0dXJlKHtcbiAgICAgIGRpbWVuc2lvbjogJzJkJyxcbiAgICAgIHNpemU6IFt3aWR0aCwgaGVpZ2h0LCA2XSxcbiAgICAgIGZvcm1hdDogJ3JnYjllNXVmbG9hdCcsXG4gICAgICBtaXBMZXZlbENvdW50LFxuICAgICAgdXNhZ2U6IEdQVVRleHR1cmVVc2FnZS5URVhUVVJFX0JJTkRJTkcgfCBHUFVUZXh0dXJlVXNhZ2UuQ09QWV9EU1QsXG4gICAgfSk7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBtaXBMZXZlbENvdW50OyBpKyspIHtcbiAgICAgIGNvbnN0IG1pcFdpZHRoID0gTWF0aC5tYXgoMSwgd2lkdGggPj4gaSk7XG4gICAgICBjb25zdCBtaXBIZWlnaHQgPSBNYXRoLm1heCgxLCBoZWlnaHQgPj4gaSk7XG4gICAgICBmb3IgKGxldCBmYWNlID0gMDsgZmFjZSA8IDY7IGZhY2UrKykge1xuICAgICAgICBncHVEZXZpY2UucXVldWUud3JpdGVUZXh0dXJlKFxuICAgICAgICAgIHsgdGV4dHVyZTogY3ViZW1hcFRleHR1cmUsIG1pcExldmVsOiBpLCBvcmlnaW46IFswLCAwLCBmYWNlXSB9LFxuICAgICAgICAgIGxldmVsc1tpXVtmYWNlXSxcbiAgICAgICAgICB7IGJ5dGVzUGVyUm93OiBtaXBXaWR0aCAqIDQsIHJvd3NQZXJJbWFnZTogbWlwSGVpZ2h0IH0sXG4gICAgICAgICAgeyB3aWR0aDogbWlwV2lkdGgsIGhlaWdodDogbWlwSGVpZ2h0LCBkZXB0aE9yQXJyYXlMYXllcnM6IDEgfVxuICAgICAgICApO1xuICAgICAgfVxuICAgIH1cblxuICAgIGNvbnN0IGhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKGN1YmVtYXBUZXh0dXJlKTtcbiAgICBjb25zdCBzYW1wbGVyID0gbmV3IFNhbXBsZXIoZW5naW5lLCB7XG4gICAgICB3cmFwUzogVGV4dHVyZVBhcmFtZXRlci5SZXBlYXQsXG4gICAgICB3cmFwVDogVGV4dHVyZVBhcmFtZXRlci5SZXBlYXQsXG4gICAgICBtaW5GaWx0ZXI6IG1pcExldmVsQ291bnQgPT09IDEgPyBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhciA6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyTWlwbWFwTGluZWFyLFxuICAgICAgbWFnRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcixcbiAgICAgIGFuaXNvdHJvcHk6IGZhbHNlLFxuICAgIH0pO1xuICAgIHNhbXBsZXIuY3JlYXRlKCk7XG4gICAgcmV0dXJuIFtoYW5kbGUsIHNhbXBsZXIsIHdpZHRoLCBoZWlnaHRdIGFzIFtudW1iZXIsIFNhbXBsZXIsIG51bWJlciwgbnVtYmVyXTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWFkcyBwaXhlbCBkYXRhIGZyb20gYSBzcGVjaWZpYyBmYWNlIG9mIGEgY3ViZSB0ZXh0dXJlLlxuICAgKiBVc2VzIGEgc2hhZGVyLWJhc2VkIGFwcHJvYWNoIHRvIHNhbXBsZSB0aGUgY3ViZW1hcCBhbmQgcmVuZGVyIHRvIGEgMkQgdGV4dHVyZSxcbiAgICogdGhlbiBjb3BpZXMgdGhlIHJlc3VsdCB0byBhIGJ1ZmZlciBmb3IgQ1BVIGFjY2Vzcy5cbiAgICpcbiAgICogQHBhcmFtIHRleHR1cmVIYW5kbGUgLSBIYW5kbGUgdG8gdGhlIGN1YmUgdGV4dHVyZVxuICAgKiBAcGFyYW0gd2lkdGggLSBXaWR0aCBvZiB0aGUgZmFjZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBoZWlnaHQgLSBIZWlnaHQgb2YgdGhlIGZhY2UgdGV4dHVyZVxuICAgKiBAcGFyYW0gZmFjZUluZGV4IC0gSW5kZXggb2YgdGhlIGN1YmUgZmFjZSAoMD0rWCwgMT0tWCwgMj0rWSwgMz0tWSwgND0rWiwgNT0tWilcbiAgICogQHJldHVybnMgUHJvbWlzZSByZXNvbHZpbmcgdG8gdGhlIHBpeGVsIGRhdGEgYXMgYSBVaW50OEFycmF5IChSR0JBIGZvcm1hdClcbiAgICovXG4gIGFzeW5jIGdldEN1YmVUZXh0dXJlUGl4ZWxEYXRhKFxuICAgIHRleHR1cmVIYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlLFxuICAgIHdpZHRoOiBudW1iZXIsXG4gICAgaGVpZ2h0OiBudW1iZXIsXG4gICAgZmFjZUluZGV4OiBudW1iZXJcbiAgKTogUHJvbWlzZTxVaW50OEFycmF5PiB7XG4gICAgY29uc3QgZ3B1VGV4dHVyZSA9IHRoaXMuX19nZXRSZXNvdXJjZSh0ZXh0dXJlSGFuZGxlKSBhcyBHUFVUZXh0dXJlO1xuICAgIGNvbnN0IGdwdURldmljZSA9IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5ncHVEZXZpY2U7XG5cbiAgICAvLyBEZXRlcm1pbmUgaWYgdGV4dHVyZSBpcyBIRFIgKGZsb2F0aW5nLXBvaW50IGZvcm1hdCkgb3IgTERSXG4gICAgLy8gSERSIHRleHR1cmVzIG5lZWQgdG9uZSBtYXBwaW5nIGFuZCBnYW1tYSBjb3JyZWN0aW9uLCBMRFIgdGV4dHVyZXMgc2hvdWxkIHBhc3MgdGhyb3VnaCB1bmNoYW5nZWRcbiAgICBjb25zdCB0ZXh0dXJlRm9ybWF0ID0gZ3B1VGV4dHVyZS5mb3JtYXQ7XG4gICAgLy8gSERSIGZvcm1hdHM6IGZsb2F0aW5nLXBvaW50IGZvcm1hdHMgKHIxNmZsb2F0LCByZzE2ZmxvYXQsIHJnYmExNmZsb2F0LCByMzJmbG9hdCwgcmczMmZsb2F0LCByZ2JhMzJmbG9hdCwgcmcxMWIxMHVmbG9hdClcbiAgICAvLyBhbmQgcmdiMTBhMnVub3JtIHdoaWNoIGhhcyBoaWdoZXIgcHJlY2lzaW9uIG9mdGVuIHVzZWQgZm9yIEhEUi5cbiAgICAvLyBOb3RlOiBEbyBOT1QgbWF0Y2ggaW50ZWdlciBmb3JtYXRzIGxpa2UgcmdiYTE2dWludCwgcmdiYTE2c2ludCwgcmdiYTMydWludCwgcmdiYTMyc2ludFxuICAgIGNvbnN0IGlzSGRyRm9ybWF0ID0gdGV4dHVyZUZvcm1hdC5pbmNsdWRlcygnZmxvYXQnKSB8fCB0ZXh0dXJlRm9ybWF0ID09PSAncmdiMTBhMnVub3JtJztcblxuICAgIC8vIFNoYWRlciB0aGF0IHNhbXBsZXMgb25lIGZhY2Ugb2YgdGhlIGN1YmVtYXBcbiAgICBjb25zdCBzaGFkZXJDb2RlID0gY3ViZVRleHR1cmVSZWFkV2dzbDtcblxuICAgIC8vIENyZWF0ZSBzYW1wbGVyXG4gICAgY29uc3Qgc2FtcGxlciA9IGdwdURldmljZS5jcmVhdGVTYW1wbGVyKHtcbiAgICAgIG1hZ0ZpbHRlcjogJ2xpbmVhcicsXG4gICAgICBtaW5GaWx0ZXI6ICdsaW5lYXInLFxuICAgIH0pO1xuXG4gICAgLy8gQ3JlYXRlIHVuaWZvcm0gYnVmZmVyIGZvciBmYWNlIGluZGV4IGFuZCBIRFIgZmxhZ1xuICAgIGNvbnN0IHVuaWZvcm1CdWZmZXIgPSBncHVEZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgIHNpemU6IDE2LCAvLyBBbGlnbiB0byAxNiBieXRlcyAoMiBpMzIgdmFsdWVzID0gOCBieXRlcywgcGFkZGVkIHRvIDE2KVxuICAgICAgdXNhZ2U6IEdQVUJ1ZmZlclVzYWdlLlVOSUZPUk0gfCBHUFVCdWZmZXJVc2FnZS5DT1BZX0RTVCxcbiAgICB9KTtcbiAgICBncHVEZXZpY2UucXVldWUud3JpdGVCdWZmZXIodW5pZm9ybUJ1ZmZlciwgMCwgbmV3IEludDMyQXJyYXkoW2ZhY2VJbmRleCwgaXNIZHJGb3JtYXQgPyAxIDogMF0pKTtcblxuICAgIHRyeSB7XG4gICAgICByZXR1cm4gYXdhaXQgZHJhd1JnYmE4QW5kUmVhZEJhY2soZ3B1RGV2aWNlLCBzaGFkZXJDb2RlLCB3aWR0aCwgaGVpZ2h0LCBbXG4gICAgICAgIHsgYmluZGluZzogMCwgcmVzb3VyY2U6IGdwdVRleHR1cmUuY3JlYXRlVmlldyh7IGRpbWVuc2lvbjogJ2N1YmUnIH0pIH0sXG4gICAgICAgIHsgYmluZGluZzogMSwgcmVzb3VyY2U6IHNhbXBsZXIgfSxcbiAgICAgICAgeyBiaW5kaW5nOiAyLCByZXNvdXJjZTogeyBidWZmZXI6IHVuaWZvcm1CdWZmZXIgfSB9LFxuICAgICAgXSk7XG4gICAgfSBmaW5hbGx5IHtcbiAgICAgIHVuaWZvcm1CdWZmZXIuZGVzdHJveSgpO1xuICAgIH1cbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUFBLE9BQU8sY0FBYztBQUNyQixTQUFTLGtCQUF1QztBQUNoRCxTQUFTLHdCQUF3QjtBQUNqQyxTQUFTLGNBQWM7QUFDdkIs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QU8sQ0FBQyxFQUFFLElBQUk7QUFBQSxVQUNkLEVBQUUsYUFBYSxXQUFXLEdBQUcsY0FBYyxVQUFVO0FBQUEsVUFDckQsRUFBRSxPQUFPLFVBQVUsUUFBUSxXQUFXLG9CQUFvQixFQUFFO0FBQUEsUUFDOUQ7QUFBQSxNQUNGO0FBQUEsSUFDRjtBQUVBLFVBQU0sU0FBUyxLQUFLQyxHQUFtQixjQUFjO0FBQ3JELFVBQU0sVUFBVSxJQUFJLFFBQVEsUUFBUTtBQUFBLE1BQ2xDLE9BQU8saUJBQWlCO0FBQUEsTUFDeEIsT0FBTyxpQkFBaUI7QUFBQSxNQUN4QixXQUFXLGtCQUFrQixJQUFJLGlCQUFpQixTQUFTLGlCQUFpQjtBQUFBLE1BQzVFLFdBQVcsaUJBQWlCO0FBQUEsTUFDNUIsWUFBWTtBQUFBLElBQ2QsQ0FBQztBQUNELFlBQVEsT0FBTztBQUNmLFdBQU8sQ0FBQyxRQUFRLFNBQVMsT0FBTyxNQUFNO0FBQUEsRUFDeEM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFhQSxNQUFNLHdCQUNKLGVBQ0EsT0FDQSxRQUNBLFdBQ3FCO0FBQ3JCLFVBQU0sYUFBYSxLQUFLQyxHQUFjLGFBQWE7QUFDbkQsVUFBTSxZQUFZLEtBQUtGLEdBQXVCO0FBSTlDLFVBQU0sZ0JBQWdCLFdBQVc7QUFJakMsVUFBTSxjQUFjLGNBQWMsU0FBUyxPQUFPLEtBQUssa0JBQWtCO0FBR3pFLFVBQU0sYUFBYTtBQUduQixVQUFNLFVBQVUsVUFBVSxjQUFjO0FBQUEsTUFDdEMsV0FBVztBQUFBLE1BQ1gsV0FBVztBQUFBLElBQ2IsQ0FBQztBQUdELFVBQU0sZ0JBQWdCLFVBQVUsYUFBYTtBQUFBLE1BQzNDLE1BQU07QUFBQTtBQUFBLE1BQ04sT0FBTyxlQUFlLFVBQVUsZUFBZTtBQUFBLElBQ2pELENBQUM7QUFDRCxjQUFVLE1BQU0sWUFBWSxlQUFlLEdBQUcsSUFBSSxXQUFXLENBQUMsV0FBVyxjQUFjLElBQUksQ0FBQyxDQUFDLENBQUM7QUFFOUYsUUFBSTtBQUNGLGFBQU8sTUFBTSxxQkFBcUIsV0FBVyxZQUFZLE9BQU8sUUFBUTtBQUFBLFFBQ3RFLEVBQUUsU0FBUyxHQUFHLFVBQVUsV0FBVyxXQUFXLEVBQUUsV0FBVyxPQUFPLENBQUMsRUFBRTtBQUFBLFFBQ3JFLEVBQUUsU0FBUyxHQUFHLFVBQVUsUUFBUTtBQUFBLFFBQ2hDLEVBQUUsU0FBUyxHQUFHLFVBQVUsRUFBRSxRQUFRLGNBQWMsRUFBRTtBQUFBLE1BQ3BELENBQUM7QUFBQSxJQUNILFVBQUU7QUFDQSxvQkFBYyxRQUFRO0FBQUEsSUFDeEI7QUFBQSxFQUNGO0FBQ0Y7IiwKICAibmFtZXMiOiBbIl9fcmVzb3VyY2VzIiwgIl9fd2ViR3B1RGV2aWNlV3JhcHBlciIsICJfX3JlZ2lzdGVyUmVzb3VyY2UiLCAiX19nZXRSZXNvdXJjZSIsICJfX2NyZWF0ZUN1YmVUZXh0dXJlUmdiOUU1RnJvbUZpbGVzIiwgImltYWdlcyJdCn0K
