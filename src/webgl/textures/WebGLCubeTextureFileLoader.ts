import HDRImage from '../../../vendor/hdrpng.js';
import { HdriFormat, type HdriFormatEnum } from '../../foundation/definitions/HdriFormat';
import { Logger } from '../../foundation/misc/Logger';
import type { DirectTextureData } from '../../foundation/renderer/CGAPIResourceRepository';
import type { Engine } from '../../foundation/system/Engine';
import type { Sampler } from '../../foundation/textures/Sampler';
import type { Count, Size } from '../../types/CommonTypes';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';

/**
 * What `WebGLCubeTextureFileLoader` needs from the cube textures module that owns it.
 */
export interface WebGLCubeTextureFileLoaderResources {
  /** The current WebGL context wrapper, which is replaced when a context is added. */
  getContextWrapper(): WebGLContextWrapper | undefined;
  /** Creates the cube texture from the decoded faces of every mip level. */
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
  ): [number, Sampler];
}

/**
 * Loads the faces of a cube texture from image files (jpg, hdr, RGBE PNG and RGB9_E5 PNG).
 *
 * Owned by `WebGLCubeTextures`, which exposes these operations through its public methods.
 */
export class WebGLCubeTextureFileLoader {
  private __resources: WebGLCubeTextureFileLoaderResources;

  constructor(resources: WebGLCubeTextureFileLoaderResources) {
    this.__resources = resources;
  }

  private get __glw(): WebGLContextWrapper | undefined {
    return this.__resources.getContextWrapper();
  }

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

    const [resourceHandle, sampler] = this.__resources.createCubeTexture(
      engine,
      mipLevelCount,
      imageArgs,
      width,
      height
    );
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
}
