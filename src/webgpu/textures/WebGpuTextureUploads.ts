import type { ComponentTypeEnum } from '../../foundation/definitions/ComponentType';
import { PixelFormat } from '../../foundation/definitions/PixelFormat';
import { TextureFormat, type TextureFormatEnum } from '../../foundation/definitions/TextureFormat';
import type { TextureParameterEnum } from '../../foundation/definitions/TextureParameter';
import { MathUtil } from '../../foundation/math/MathUtil';
import { Logger } from '../../foundation/misc/Logger';
import type { ImageBitmapData } from '../../foundation/renderer/CGAPIResourceRepository';
import type { Index, Size, TypedArray, WebGLResourceHandle, WebGPUResourceHandle } from '../../types/CommonTypes';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import type { WebGpuResource } from '../resources/WebGpuResourceRepository';

/**
 * What `WebGpuTextureUploads` needs from the textures module that owns it.
 */
export interface WebGpuTextureUploadResources {
  /** The device wrapper, which is set when the repository is given a device. */
  getDeviceWrapper(): WebGpuDeviceWrapper | undefined;
  /** Registers a WebGPU object and returns its resource handle. */
  registerResource(obj: WebGpuResource): WebGPUResourceHandle;
  /** Returns the WebGPU object of a resource handle. */
  getResource(handle: WebGPUResourceHandle): WebGpuResource | undefined;
  /** Generates the mip levels of a texture this module created. */
  generateMipmaps(texture: GPUTexture, textureDescriptor?: GPUTextureDescriptor): void;
}

/**
 * Creates textures from image sources (ImageBitmap, data URI and HTMLImageElement) and uploads image data to the mip
 * levels of 2D textures.
 *
 * Owned by `WebGpuTextures`, which exposes these operations through its public methods.
 */
export class WebGpuTextureUploads {
  private __resources: WebGpuTextureUploadResources;

  constructor(resources: WebGpuTextureUploadResources) {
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
   * Creates a WebGPU texture from ImageBitmap data with specified parameters.
   * This method handles texture creation, data upload, and optional mipmap generation.
   *
   * @param imageData - The ImageBitmap data to create the texture from
   * @param params - Configuration object containing texture parameters
   * @param params.level - Mipmap level (typically 0 for base level)
   * @param params.internalFormat - Internal format of the texture
   * @param params.width - Width of the texture in pixels
   * @param params.height - Height of the texture in pixels
   * @param params.border - Border width (must be 0 for WebGPU)
   * @param params.format - Pixel format of the source data
   * @param params.type - Component type of the source data
   * @param params.generateMipmap - Whether to generate mipmaps automatically
   * @returns Promise that resolves to the texture resource handle
   */
  public async createTextureFromImageBitmapData(
    imageData: ImageBitmapData,
    {
      internalFormat,
      width,
      height,
      generateMipmap,
    }: {
      internalFormat: TextureParameterEnum;
      width: Size;
      height: Size;
      generateMipmap: boolean;
    }
  ): Promise<WebGPUResourceHandle> {
    const textureHandle = await this.__createTextureInner(width, height, internalFormat, generateMipmap, imageData);

    return textureHandle;
  }

  /**
   * Creates a WebGPU texture from a data URI string.
   * This method loads the image from the data URI and creates a texture from it.
   *
   * @param dataUri - The data URI string containing the image data
   * @param params - Configuration object containing texture parameters
   * @param params.internalFormat - Internal format of the texture
   * @param params.generateMipmap - Whether to generate mipmaps automatically
   * @returns Promise that resolves to the texture resource handle
   */
  async createTextureFromDataUri(
    dataUri: string,
    {
      internalFormat,
      generateMipmap,
    }: {
      internalFormat: TextureParameterEnum;
      generateMipmap: boolean;
    }
  ): Promise<WebGPUResourceHandle> {
    return new Promise<WebGPUResourceHandle>(resolve => {
      const img = new Image();
      if (!dataUri.match(/^data:/)) {
        img.crossOrigin = 'Anonymous';
      }
      img.onload = async () => {
        const width = img.width;
        const height = img.height;

        const texture = await this.createTextureFromHTMLImageElement(img, {
          internalFormat,
          width,
          height,
          generateMipmap,
        });

        resolve(texture);
      };

      img.src = dataUri;
    });
  }

  /**
   * create a Texture
   * @param imageData
   * @param param1
   * @returns
   */
  async createTextureFromHTMLImageElement(
    imageData: HTMLImageElement,
    {
      internalFormat,
      width,
      height,
      generateMipmap,
    }: {
      internalFormat: TextureParameterEnum;
      width: Size;
      height: Size;
      generateMipmap: boolean;
    }
  ): Promise<WebGPUResourceHandle> {
    imageData.crossOrigin = 'Anonymous';

    // Wait for the image to be fully loaded if it's not already
    if (!imageData.complete || imageData.naturalWidth === 0) {
      await new Promise<void>((resolve, reject) => {
        imageData.onload = () => resolve();
        imageData.onerror = () => reject(new Error('Failed to load image'));
      });
    }

    // Ensure the image is fully decoded before creating WebGPU texture
    // HTMLImageElement may not be ready for copyExternalImageToTexture
    await imageData.decode();

    // Using createImageBitmap ensures the image is properly prepared for WebGPU
    const imageBitmap = await createImageBitmap(imageData);

    const textureHandle = await this.__createTextureInner(width, height, internalFormat, generateMipmap, imageBitmap);

    return textureHandle;
  }

  /**
   * Creates the texture of an image bitmap (or another image source) and registers it.
   */
  private async __createTextureInner(
    width: number,
    height: number,
    internalFormat: TextureParameterEnum,
    generateMipmap: boolean,
    imageData: ImageBitmapData
  ) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const textureDescriptor: GPUTextureDescriptor = {
      size: [width, height, 1],
      format: internalFormat.webgpu as GPUTextureFormat,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
    };

    if (generateMipmap) {
      textureDescriptor.mipLevelCount = MathUtil.getMipLevelCount(width, height);
    }

    const gpuTexture = gpuDevice.createTexture(textureDescriptor);

    gpuDevice.queue.copyExternalImageToTexture({ source: imageData }, { texture: gpuTexture }, [width, height]);

    if (generateMipmap) {
      this.__resources.generateMipmaps(gpuTexture, textureDescriptor);
    }

    await gpuDevice.queue.onSubmittedWorkDone();

    const textureHandle = this.__registerResource(gpuTexture);
    return textureHandle;
  }

  /**
   * Load an image to a specific mip level of a texture
   * @param mipLevel - the mip level to load the image to
   * @param textureUid - the handle of the texture
   * @param format - the format of the image
   * @param type - the type of the data
   * @param xOffset - the x offset of copy region
   * @param yOffset - the y offset of copy region
   * @param width - the width of the image
   * @param height - the height of the image
   * @param data - the typedarray data of the image
   */
  async loadImageToMipLevelOfTexture2D({
    mipLevel,
    textureUid,
    format,
    type,
    xOffset,
    yOffset,
    width,
    height,
    rowSizeByPixel,
    data,
  }: {
    mipLevel: Index;
    textureUid: WebGLResourceHandle;
    format: TextureFormatEnum;
    type: ComponentTypeEnum;
    xOffset: number;
    yOffset: number;
    width: number;
    height: number;
    rowSizeByPixel: number;
    data: TypedArray;
  }) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const texture = this.__getResource(textureUid) as GPUTexture;
    const pixelFormat = TextureFormat.getPixelFormatFromTextureFormat(format);
    const compositionNum = PixelFormat.getCompositionNumFromPixelFormat(pixelFormat);

    const bytesPerRow = rowSizeByPixel * compositionNum * type.getSizeInBytes();

    // Align the row data size to multiple of 256 bytes due to the WebGPU spec
    const paddedBytesPerRow = Math.ceil(bytesPerRow / 256) * 256;

    // Copy data to padded buffer
    const paddedData = new Uint8Array(paddedBytesPerRow * height);
    for (let row = 0; row < height; row++) {
      const srcOffset = row * bytesPerRow;
      const dstOffset = row * paddedBytesPerRow;
      paddedData.set(new Uint8Array(data.buffer, srcOffset, bytesPerRow), dstOffset);
    }

    // バッファの作成
    const buffer = gpuDevice.createBuffer({
      size: paddedData.byteLength,
      usage: GPUBufferUsage.COPY_SRC,
      mappedAtCreation: true,
    });

    new Uint8Array(buffer.getMappedRange()).set(paddedData);
    buffer.unmap();

    const commandEncoder = gpuDevice.createCommandEncoder();

    commandEncoder.copyBufferToTexture(
      {
        buffer,
        offset: 0,
        bytesPerRow: paddedBytesPerRow,
        rowsPerImage: height,
      },
      {
        texture,
        mipLevel,
        origin: { x: xOffset, y: yOffset, z: 0 },
      },
      {
        width: width,
        height: height,
        depthOrArrayLayers: 1,
      }
    );

    const commandBuffer = commandEncoder.finish();
    gpuDevice.queue.submit([commandBuffer]);

    try {
      await gpuDevice.queue.onSubmittedWorkDone();
    } catch (e) {
      Logger.default.error(e as string);
    }
  }
}
