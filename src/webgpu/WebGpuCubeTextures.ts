import HDRImage from '../../vendor/hdrpng.js';
import { HdriFormat, type HdriFormatEnum } from '../foundation/definitions/HdriFormat';
import { TextureParameter } from '../foundation/definitions/TextureParameter';
import { Logger } from '../foundation/misc/Logger';
import { convertHdrpngRgb9E5ToNative, decodePngToRgba8 } from '../foundation/misc/PngDecoder';
import type { DirectTextureData } from '../foundation/renderer/CGAPIResourceRepository';
import type { Engine } from '../foundation/system/Engine';
import { Sampler } from '../foundation/textures/Sampler';
import type { Count, Size, WebGPUResourceHandle } from '../types/CommonTypes';
import { packRgbaRowsForUpload } from './packRgbaRowsForUpload';
import type { WebGpuDeviceWrapper } from './WebGpuDeviceWrapper';
import type { WebGpuResource } from './WebGpuResourceRepository';

/**
 * What `WebGpuCubeTextures` needs from the resource repository that owns it.
 */
export interface WebGpuCubeTextureResources {
  /** The device wrapper, which is set when the repository is given a device. */
  getDeviceWrapper(): WebGpuDeviceWrapper | undefined;
  /** Registers a WebGPU object and returns its resource handle. */
  registerResource(obj: WebGpuResource): WebGPUResourceHandle;
  /** Returns the WebGPU object of a resource handle. */
  getResource(handle: WebGPUResourceHandle): WebGpuResource | undefined;
}

/**
 * Creates the cube textures of the WebGPU backend (from decoded images and image files) and reads their faces back.
 *
 * Owned by `WebGpuResourceRepository`, which exposes these operations through its public methods.
 */
export class WebGpuCubeTextures {
  private __resources: WebGpuCubeTextureResources;

  constructor(resources: WebGpuCubeTextureResources) {
    this.__resources = resources;
  }

  private get __webGpuDeviceWrapper(): WebGpuDeviceWrapper | undefined {
    return this.__resources.getDeviceWrapper();
  }

  private __registerResource(obj: WebGpuResource): WebGPUResourceHandle {
    return this.__resources.registerResource(obj);
  }

  private __getResource(handle: WebGPUResourceHandle): WebGpuResource | undefined {
    return this.__resources.getResource(handle);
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
    const mipmaps: (ImageBitmap | HTMLCanvasElement)[][] = [];
    for (let i = 0; i < mipLevelCount; i++) {
      const imageBitmaps: (ImageBitmap | HTMLCanvasElement)[] = [];
      if (images[i].posX instanceof ImageBitmap || images[0].posX instanceof HTMLCanvasElement) {
        imageBitmaps.push(images[i].posX as any);
        imageBitmaps.push(images[i].negX as any);
        imageBitmaps.push(images[i].posY as any);
        imageBitmaps.push(images[i].negY as any);
        imageBitmaps.push(images[i].posZ as any);
        imageBitmaps.push(images[i].negZ as any);
      }
      mipmaps.push(imageBitmaps);
    }
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const isHdrLinear = (mipmaps[0][0] as any)?.hdriFormat === HdriFormat.HDR_LINEAR;
    // A 32-bit float texture is only filterable with the optional float32-filterable feature. The
    // texture bind group layouts use the default sampleType 'float', so on devices without the
    // feature (iOS Safari) binding an rgba32float texture is a validation error and every draw
    // using it is dropped. Half float filtering is core WebGPU, so use it as the fallback.
    const cubemapFormat: GPUTextureFormat = isHdrLinear
      ? gpuDevice.features.has('float32-filterable')
        ? 'rgba32float'
        : 'rgba16float'
      : 'rgba8unorm';
    const cubemapTexture = gpuDevice.createTexture({
      dimension: '2d',
      size: [width, height, 6],
      format: cubemapFormat,
      mipLevelCount: mipLevelCount,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
    });

    for (let i = 0; i < mipLevelCount; i++) {
      for (let j = 0; j < mipmaps[i].length; j++) {
        const imageBitmap = mipmaps[i][j];
        if ((imageBitmap as any).hdriFormat === HdriFormat.HDR_LINEAR) {
          // HDR image is 3 channels, so we need to convert it to 4 channels
          const newFloat323Array = new Float32Array(imageBitmap.width * imageBitmap.height * 4);
          const dataFloat = (imageBitmap as any).dataFloat;
          const size = imageBitmap.width * imageBitmap.height;
          for (let k = 0; k < size; k++) {
            newFloat323Array[k * 4] = dataFloat[k * 3];
            newFloat323Array[k * 4 + 1] = dataFloat[k * 3 + 1];
            newFloat323Array[k * 4 + 2] = dataFloat[k * 3 + 2];
            newFloat323Array[k * 4 + 3] = 1.0;
          }

          const isFloat16 = cubemapFormat === 'rgba16float';
          const packed = packRgbaRowsForUpload(newFloat323Array, imageBitmap.width, imageBitmap.height, isFloat16);

          const buffer = gpuDevice.createBuffer({
            size: packed.data.byteLength,
            usage: GPUBufferUsage.COPY_SRC,
            mappedAtCreation: true,
          });

          if (isFloat16) {
            new Uint16Array(buffer.getMappedRange()).set(packed.data as Uint16Array);
          } else {
            new Float32Array(buffer.getMappedRange()).set(packed.data as Float32Array);
          }
          buffer.unmap();

          const commandEncoder = gpuDevice.createCommandEncoder();

          commandEncoder.copyBufferToTexture(
            {
              buffer: buffer,
              bytesPerRow: packed.bytesPerRow,
              rowsPerImage: imageBitmap.height,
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

    const handle = this.__registerResource(cubemapTexture);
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
  async createCubeTextureFromFiles(
    engine: Engine,
    baseUri: string,
    mipLevelCount: Count,
    isNamePosNeg: boolean,
    hdriFormat: HdriFormatEnum
  ) {
    if (hdriFormat === HdriFormat.RGB9_E5_PNG) {
      return this.__createCubeTextureRgb9E5FromFiles(engine, baseUri, mipLevelCount, isNamePosNeg);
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
        return new Promise<HTMLImageElement[] | HTMLCanvasElement[]>((resolve, reject) => {
          let loadedCount = 0;
          const images: HTMLImageElement[] = [];
          let extension = '.jpg';
          if (hdriFormat === HdriFormat.HDR_LINEAR) {
            extension = '.hdr';
          } else if (hdriFormat === HdriFormat.RGBE_PNG) {
            extension = '.RGBE.PNG';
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
            [baseUri + posX + i + extension, 'posX'],
            [baseUri + negX + i + extension, 'negX'],
            [baseUri + posY + i + extension, 'posY'],
            [baseUri + negY + i + extension, 'negY'],
            [baseUri + posZ + i + extension, 'posZ'],
            [baseUri + negZ + i + extension, 'negZ'],
          ];
          for (let j = 0; j < faces.length; j++) {
            const face = faces[j][1];
            let image: any;
            if (hdriFormat === HdriFormat.HDR_LINEAR || hdriFormat === HdriFormat.RGB9_E5_PNG) {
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

      let images: HTMLImageElement[] | HTMLCanvasElement[];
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
      const imageBitmaps: ImageBitmap[] | HTMLCanvasElement[] = [];
      for (const image of images!) {
        if ((image as any).hdriFormat === HdriFormat.HDR_LINEAR) {
          imageBitmaps.push(image as any);
        } else {
          await (image as any).decode();
          const imageBitmap = await createImageBitmap(image);
          imageBitmaps.push(imageBitmap as any);
          (imageBitmap as any).side = (image as any).side;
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
      for (const imageBitmap of imageBitmaps) {
        switch ((imageBitmap as any).side) {
          case 'posX':
            imageObj.posX = imageBitmap;
            break;
          case 'posY':
            imageObj.posY = imageBitmap;
            break;
          case 'posZ':
            imageObj.posZ = imageBitmap;
            break;
          case 'negX':
            imageObj.negX = imageBitmap;
            break;
          case 'negY':
            imageObj.negY = imageBitmap;
            break;
          case 'negZ':
            imageObj.negZ = imageBitmap;
            break;
        }
        if (i === 0) {
          width = imageBitmap.width;
          height = imageBitmap.height;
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
    return [resourceHandle, sampler, width, height] as [number, Sampler, number, number];
  }

  /**
   * Loads RGB9_E5 PNG cubemap faces and uploads them as a native rgb9e5ufloat cube texture.
   * rgb9e5ufloat is 4 bytes per texel and filterable; the hardware converts the shared-exponent
   * values before filtering, so smooth prefiltered reflections do not band.
   */
  private async __createCubeTextureRgb9E5FromFiles(
    engine: Engine,
    baseUri: string,
    mipLevelCount: Count,
    isNamePosNeg: boolean
  ): Promise<[number, Sampler, number, number]> {
    const faceNames = isNamePosNeg
      ? ['posx', 'negx', 'posy', 'negy', 'posz', 'negz']
      : ['right', 'left', 'top', 'bottom', 'front', 'back'];
    const levels: Uint32Array[][] = [];
    let width = 0;
    let height = 0;
    for (let i = 0; i < mipLevelCount; i++) {
      const faces: Uint32Array[] = [];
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

    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const cubemapTexture = gpuDevice.createTexture({
      dimension: '2d',
      size: [width, height, 6],
      format: 'rgb9e5ufloat',
      mipLevelCount,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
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

    const handle = this.__registerResource(cubemapTexture);
    const sampler = new Sampler(engine, {
      wrapS: TextureParameter.Repeat,
      wrapT: TextureParameter.Repeat,
      minFilter: mipLevelCount === 1 ? TextureParameter.Linear : TextureParameter.LinearMipmapLinear,
      magFilter: TextureParameter.Linear,
      anisotropy: false,
    });
    sampler.create();
    return [handle, sampler, width, height] as [number, Sampler, number, number];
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
  async getCubeTexturePixelData(
    textureHandle: WebGPUResourceHandle,
    width: number,
    height: number,
    faceIndex: number
  ): Promise<Uint8Array> {
    const gpuTexture = this.__getResource(textureHandle) as GPUTexture;
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;

    // Determine if texture is HDR (floating-point format) or LDR
    // HDR textures need tone mapping and gamma correction, LDR textures should pass through unchanged
    const textureFormat = gpuTexture.format;
    // HDR formats: floating-point formats (r16float, rg16float, rgba16float, r32float, rg32float, rgba32float, rg11b10ufloat)
    // and rgb10a2unorm which has higher precision often used for HDR.
    // Note: Do NOT match integer formats like rgba16uint, rgba16sint, rgba32uint, rgba32sint
    const isHdrFormat = textureFormat.includes('float') || textureFormat === 'rgb10a2unorm';

    // Create shader module for sampling cubemap
    const shaderModule = gpuDevice.createShaderModule({
      code: /* wgsl */ `
        struct VertexOutput {
          @builtin(position) position: vec4f,
          @location(0) texCoord: vec2f,
        };

        @vertex
        fn vertexMain(@builtin(vertex_index) vertexIndex: u32) -> VertexOutput {
          var pos = array<vec2f, 4>(
            vec2f(-1.0, -1.0),
            vec2f( 1.0, -1.0),
            vec2f(-1.0,  1.0),
            vec2f( 1.0,  1.0)
          );

          var output: VertexOutput;
          output.position = vec4f(pos[vertexIndex], 0.0, 1.0);
          output.texCoord = pos[vertexIndex] * 0.5 + 0.5;
          return output;
        }

        @group(0) @binding(0) var cubemapTexture: texture_cube<f32>;
        @group(0) @binding(1) var cubemapSampler: sampler;

        struct Uniforms {
          faceIndex: i32,
          isHdr: i32,
        };
        @group(0) @binding(2) var<uniform> uniforms: Uniforms;

        fn getDirection(face: i32, uv: vec2f) -> vec3f {
          var st = uv * 2.0 - 1.0;
          if (face == 0) { return vec3f( 1.0, -st.y, -st.x); } // +X
          if (face == 1) { return vec3f(-1.0, -st.y,  st.x); } // -X
          if (face == 2) { return vec3f( st.x,  1.0,  st.y); } // +Y
          if (face == 3) { return vec3f( st.x, -1.0, -st.y); } // -Y
          if (face == 4) { return vec3f( st.x, -st.y,  1.0); } // +Z
          return vec3f(-st.x, -st.y, -1.0); // -Z
        }

        @fragment
        fn fragmentMain(input: VertexOutput) -> @location(0) vec4f {
          // Flip Y coordinate to match WebGPU's top-left origin coordinate system
          var flippedTexCoord = vec2f(input.texCoord.x, 1.0 - input.texCoord.y);
          var dir = normalize(getDirection(uniforms.faceIndex, flippedTexCoord));
          var color = textureSample(cubemapTexture, cubemapSampler, dir).rgb;

          // Only apply tone mapping and gamma correction for HDR textures
          // LDR textures (e.g., rgba8unorm) should pass through unchanged
          if (uniforms.isHdr != 0) {
            // Reinhard tone mapping
            color = color / (1.0 + color);

            // Gamma correction
            color = pow(color, vec3f(1.0 / 2.2));
          }

          return vec4f(color, 1.0);
        }
      `,
    });

    // Create render pipeline
    const pipeline = gpuDevice.createRenderPipeline({
      layout: 'auto',
      vertex: {
        module: shaderModule,
        entryPoint: 'vertexMain',
      },
      fragment: {
        module: shaderModule,
        entryPoint: 'fragmentMain',
        targets: [{ format: 'rgba8unorm' }],
      },
      primitive: {
        topology: 'triangle-strip',
      },
    });

    // Create render target texture with CopySrc usage
    const renderTexture = gpuDevice.createTexture({
      size: [width, height],
      format: 'rgba8unorm',
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
    });

    // Create sampler
    const sampler = gpuDevice.createSampler({
      magFilter: 'linear',
      minFilter: 'linear',
    });

    // Create uniform buffer for face index and HDR flag
    const uniformBuffer = gpuDevice.createBuffer({
      size: 16, // Align to 16 bytes (2 i32 values = 8 bytes, padded to 16)
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    gpuDevice.queue.writeBuffer(uniformBuffer, 0, new Int32Array([faceIndex, isHdrFormat ? 1 : 0]));

    // Create texture view for cubemap
    const cubeTextureView = gpuTexture.createView({
      dimension: 'cube',
    });

    // Create bind group
    const bindGroup = gpuDevice.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: cubeTextureView },
        { binding: 1, resource: sampler },
        { binding: 2, resource: { buffer: uniformBuffer } },
      ],
    });

    // Render
    const commandEncoder = gpuDevice.createCommandEncoder();
    const renderPass = commandEncoder.beginRenderPass({
      colorAttachments: [
        {
          view: renderTexture.createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
    });

    renderPass.setPipeline(pipeline);
    renderPass.setBindGroup(0, bindGroup);
    renderPass.draw(4);
    renderPass.end();

    // Copy render texture to buffer
    const bytesPerRow = Math.ceil((width * 4) / 256) * 256;
    const buffer = gpuDevice.createBuffer({
      size: bytesPerRow * height,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });

    commandEncoder.copyTextureToBuffer({ texture: renderTexture }, { buffer, bytesPerRow }, { width, height });

    gpuDevice.queue.submit([commandEncoder.finish()]);

    // Read back data
    await buffer.mapAsync(GPUMapMode.READ);
    const arrayBuffer = buffer.getMappedRange();

    const textureData = new Uint8Array(width * height * 4);
    const srcArray = new Uint8Array(arrayBuffer);
    for (let y = 0; y < height; y++) {
      const srcOffset = y * bytesPerRow;
      const dstOffset = y * width * 4;
      textureData.set(srcArray.slice(srcOffset, srcOffset + width * 4), dstOffset);
    }

    buffer.unmap();

    // Cleanup
    buffer.destroy();
    uniformBuffer.destroy();
    renderTexture.destroy();

    return textureData;
  }
}
