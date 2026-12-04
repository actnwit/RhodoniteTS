import type { ComponentTypeEnum } from '../foundation/definitions/ComponentType';
import { PixelFormat, type PixelFormatEnum } from '../foundation/definitions/PixelFormat';
import { TextureFormat, type TextureFormatEnum } from '../foundation/definitions/TextureFormat';
import { TextureParameter, type TextureParameterEnum } from '../foundation/definitions/TextureParameter';
import { MathUtil } from '../foundation/math/MathUtil';
import { Logger } from '../foundation/misc/Logger';
import type { ImageBitmapData } from '../foundation/renderer/CGAPIResourceRepository';
import type { Count, Index, Size, TypedArray, WebGLResourceHandle, WebGPUResourceHandle } from '../types/CommonTypes';
import type { WebGpuDeviceWrapper } from './WebGpuDeviceWrapper';
import type { WebGpuMipmapGenerator } from './WebGpuMipmapGenerator';
import type { WebGpuResource } from './WebGpuResourceRepository';

/**
 * What `WebGpuTextures` needs from the resource repository that owns it.
 */
export interface WebGpuTextureResources {
  /** The device wrapper, which is set when the repository is given a device. */
  getDeviceWrapper(): WebGpuDeviceWrapper | undefined;
  /** Registers a WebGPU object and returns its resource handle. */
  registerResource(obj: WebGpuResource): WebGPUResourceHandle;
  /** Returns the WebGPU object of a resource handle. */
  getResource(handle: WebGPUResourceHandle): WebGpuResource | undefined;
  /** The generator that fills the mip levels of the textures this module creates. */
  getMipmapGenerator(): WebGpuMipmapGenerator;
}

/**
 * Creates the 2D, array and render target textures of the WebGPU backend, creates their views and samplers,
 * generates their mip levels and uploads image data to them.
 *
 * Owned by `WebGpuResourceRepository`, which exposes these operations through its public methods.
 */
export class WebGpuTextures {
  private __resources: WebGpuTextureResources;
  /** The textures created as render targets, which the readback reads in the row order of the WebGL backend. */
  private __renderTargetTextures = new WeakSet<GPUTexture>();

  constructor(resources: WebGpuTextureResources) {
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

  private get __mipmapGenerator(): WebGpuMipmapGenerator {
    return this.__resources.getMipmapGenerator();
  }

  /**
   * Whether the texture was created as a render target by this module.
   *
   * @param texture - The texture to check
   * @returns True for the textures created by createRenderTargetTexture, createRenderTargetTextureArray and
   * createRenderTargetTextureCube
   */
  isRenderTarget(texture: GPUTexture): boolean {
    return this.__renderTargetTextures.has(texture);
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
      this.generateMipmaps(gpuTexture, textureDescriptor);
    }

    await gpuDevice.queue.onSubmittedWorkDone();

    const textureHandle = this.__registerResource(gpuTexture);
    return textureHandle;
  }

  /**
   * allocate a Texture
   * @param format - the format of the texture
   * @param width - the width of the texture
   * @param height - the height of the texture
   * @param mipmapCount - the number of mipmap levels
   * @returns the handle of the texture
   */
  allocateTexture({
    format,
    width,
    height,
    mipLevelCount,
  }: {
    format: TextureFormatEnum;
    width: Size;
    height: Size;
    mipLevelCount: Count;
  }): WebGPUResourceHandle {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;

    const textureDescriptor: GPUTextureDescriptor = {
      size: [width, height, 1],
      mipLevelCount: mipLevelCount,
      format: format.webgpu as GPUTextureFormat,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
    };

    const gpuTexture = gpuDevice.createTexture(textureDescriptor);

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

  /**
   * create a TextureArray
   * @param width
   * @param height
   * @param arrayLength
   * @param mipLevelCount
   * @param internalFormat
   * @param format
   * @param type
   * @returns texture handle
   */
  createTextureArray(
    width: Size,
    height: Size,
    arrayLength: Size,
    mipLevelCount: Size,
    internalFormat: TextureFormatEnum,
    _format: PixelFormatEnum,
    _type: ComponentTypeEnum,
    imageData: TypedArray
  ): WebGPUResourceHandle {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const textureDescriptor: GPUTextureDescriptor = {
      size: [width, height, arrayLength],
      format: internalFormat.webgpu as GPUTextureFormat,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
      dimension: '2d',
      mipLevelCount: mipLevelCount,
    };

    const gpuTexture = gpuDevice.createTexture(textureDescriptor);

    if (!(imageData.buffer instanceof ArrayBuffer)) {
      throw new Error('SharedArrayBuffer is not supported in this code path.');
    }
    const pixelData =
      imageData instanceof Uint8ClampedArray
        ? (imageData as Uint8ClampedArray<ArrayBuffer>)
        : new Uint8ClampedArray(
            imageData.buffer as ArrayBuffer,
            imageData.byteOffset,
            imageData.byteLength / Uint8ClampedArray.BYTES_PER_ELEMENT
          );

    // Upload the bytes with writeTexture instead of copyExternalImageToTexture: not every browser's
    // WebGPU implementation accepts ImageData as a copy source (Firefox rejects it).
    const bytesPerRow = width * 4;
    let uploadData: Uint8ClampedArray = pixelData;
    let uploadBytesPerRow = bytesPerRow;
    if (height > 1 && bytesPerRow % 256 !== 0) {
      // writeTexture requires each row of a multi-row copy to be 256-byte aligned.
      uploadBytesPerRow = Math.ceil(bytesPerRow / 256) * 256;
      uploadData = new Uint8ClampedArray(uploadBytesPerRow * height);
      for (let y = 0; y < height; y++) {
        uploadData.set(pixelData.subarray(y * bytesPerRow, (y + 1) * bytesPerRow), y * uploadBytesPerRow);
      }
    }

    for (let i = 0; i < arrayLength; i++) {
      gpuDevice.queue.writeTexture(
        { texture: gpuTexture, origin: [0, 0, i] },
        uploadData,
        { bytesPerRow: uploadBytesPerRow, rowsPerImage: height },
        [width, height, 1]
      );
    }

    const textureHandle = this.__registerResource(gpuTexture);
    return textureHandle;
  }

  /**
   * Creates a render target texture that can be used as a color attachment in framebuffers.
   * This texture can be rendered to and also used as a texture input in shaders.
   *
   * @param params - Configuration for the render target texture
   * @param params.width - Width of the texture in pixels
   * @param params.height - Height of the texture in pixels
   * @param params.mipLevelCount - Number of mipmap levels to create
   * @param params.format - Texture format for the render target
   * @returns Handle to the created render target texture resource
   */
  createRenderTargetTexture({
    width,
    height,
    mipLevelCount,
    format,
  }: {
    width: Size;
    height: Size;
    mipLevelCount: Count;
    format: TextureParameterEnum;
  }): WebGPUResourceHandle {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const textureDescriptor: GPUTextureDescriptor = {
      size: [width, height, 1],
      format: format.webgpu as GPUTextureFormat,
      mipLevelCount,
      usage:
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.COPY_SRC |
        GPUTextureUsage.COPY_DST |
        GPUTextureUsage.RENDER_ATTACHMENT,
    };

    const gpuTexture = gpuDevice.createTexture(textureDescriptor);
    this.__renderTargetTextures.add(gpuTexture);

    const textureHandle = this.__registerResource(gpuTexture);

    return textureHandle;
  }

  /**
   * Creates a render target texture array that can hold multiple 2D textures.
   * Useful for techniques like shadow mapping with multiple lights or layered rendering.
   *
   * @param params - Configuration for the render target texture array
   * @param params.width - Width of each texture layer in pixels
   * @param params.height - Height of each texture layer in pixels
   * @param params.internalFormat - Internal format of the texture
   * @param params.arrayLength - Number of texture layers in the array
   * @returns Handle to the created render target texture array resource
   */
  createRenderTargetTextureArray({
    width,
    height,
    internalFormat,
    arrayLength,
  }: {
    width: Size;
    height: Size;
    internalFormat: TextureParameterEnum;
    arrayLength: Count;
  }): WebGPUResourceHandle {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const textureDescriptor: GPUTextureDescriptor = {
      dimension: '2d',
      size: [width, height, arrayLength],
      format: internalFormat.webgpu as GPUTextureFormat,
      mipLevelCount: 1,
      usage:
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.COPY_SRC |
        GPUTextureUsage.COPY_DST |
        GPUTextureUsage.RENDER_ATTACHMENT,
    };

    const gpuTexture = gpuDevice.createTexture(textureDescriptor);
    this.__renderTargetTextures.add(gpuTexture);

    const textureHandle = this.__registerResource(gpuTexture);

    return textureHandle;
  }

  /**
   * Creates a render target cube texture for environment mapping or omnidirectional shadow mapping.
   * This creates a cube texture with 6 faces that can be rendered to.
   *
   * @param params - Configuration for the render target cube texture
   * @param params.width - Width of each cube face in pixels
   * @param params.height - Height of each cube face in pixels
   * @param params.mipLevelCount - Number of mipmap levels to create
   * @param params.format - Texture format for the render target
   * @returns Handle to the created render target cube texture resource
   */
  createRenderTargetTextureCube({
    width,
    height,
    mipLevelCount,
    format,
  }: {
    width: Size;
    height: Size;
    mipLevelCount: Count;
    format: TextureParameterEnum;
  }): WebGPUResourceHandle {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const textureDescriptor: GPUTextureDescriptor = {
      dimension: '2d',
      size: [width, height, 6],
      format: format.webgpu as GPUTextureFormat,
      mipLevelCount,
      usage:
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.COPY_SRC |
        GPUTextureUsage.COPY_DST |
        GPUTextureUsage.RENDER_ATTACHMENT,
    };

    const gpuTexture = gpuDevice.createTexture(textureDescriptor);

    const textureHandle = this.__registerResource(gpuTexture);

    return textureHandle;
  }

  /**
   * Creates a texture sampler with the specified filtering and wrapping parameters.
   * The sampler defines how textures are filtered and wrapped when accessed in shaders.
   *
   * @param params - Configuration object for the sampler
   * @param params.magFilter - Magnification filter mode
   * @param params.minFilter - Minification filter mode
   * @param params.wrapS - Wrapping mode for S (U) texture coordinate
   * @param params.wrapT - Wrapping mode for T (V) texture coordinate
   * @param params.wrapR - Wrapping mode for R (W) texture coordinate
   * @param params.anisotropy - Whether to enable anisotropic filtering
   * @returns Handle to the created sampler resource
   */
  createTextureSampler({
    magFilter,
    minFilter,
    wrapS,
    wrapT,
    wrapR,
    anisotropy,
  }: {
    magFilter: TextureParameterEnum;
    minFilter: TextureParameterEnum;
    wrapS: TextureParameterEnum;
    wrapT: TextureParameterEnum;
    wrapR: TextureParameterEnum;
    anisotropy: boolean;
  }): WebGPUResourceHandle {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const maxAnisotropy = anisotropy ? 4 : 1;

    const desc = {
      magFilter: magFilter.webgpu as GPUFilterMode,
      minFilter: minFilter.webgpu as GPUFilterMode,
      mipmapFilter:
        minFilter === TextureParameter.LinearMipmapLinear || minFilter === TextureParameter.NearestMipmapLinear
          ? 'linear'
          : 'nearest',
      addressModeU: wrapS.webgpu as GPUAddressMode,
      addressModeV: wrapT.webgpu as GPUAddressMode,
      addressModeW: wrapR.webgpu as GPUAddressMode,
      // lodMinClamp: 0,
      // lodMaxClamp: 32,
      maxAnisotropy,
    } as GPUSamplerDescriptor;

    if (desc.magFilter === 'nearest' || desc.minFilter === 'nearest' || desc.mipmapFilter === 'nearest') {
      desc.maxAnisotropy = 1;
    }

    const sampler = gpuDevice.createSampler(desc);

    const samplerHandle = this.__registerResource(sampler);

    return samplerHandle;
  }

  /**
   * Generates mipmaps for a texture using render passes (including CubeMap support).
   * This is an optimized method adapted from WebGPU best practices that uses
   * a custom shader to generate each mipmap level from the previous one.
   *
   * @remarks
   * Adapted from: https://toji.dev/webgpu-best-practices/img-textures#generating-mipmaps
   *
   * The levels and the format are taken from the texture, so a single-level texture is left unchanged.
   *
   * @param texture - The GPU texture to generate mipmaps for
   * @param _textureDescriptor - Unused; kept for compatibility. The level count and the format come from the texture
   */
  generateMipmaps(texture: GPUTexture, _textureDescriptor?: GPUTextureDescriptor) {
    this.__mipmapGenerator.generateMipmaps(texture);
  }

  /**
   * Generates the mip levels of a 2D texture from its base level.
   * The levels generated are those the texture was allocated with; a single-level texture is left unchanged.
   *
   * @param textureHandle - Handle to the texture resource
   * @param _width - Unused; the size and level count come from the texture
   * @param _height - Unused; the size and level count come from the texture
   */
  generateMipmaps2d(textureHandle: WebGPUResourceHandle, _width: number, _height: number): void {
    const gpuTexture = this.__getResource(textureHandle) as GPUTexture;
    this.__mipmapGenerator.generateMipmaps(gpuTexture);
  }

  /**
   * Generates the mip levels of all 6 faces of a cube texture from their base levels.
   * The levels generated are those the texture was allocated with; a single-level texture is left unchanged.
   *
   * @param textureHandle - Handle to the cube texture resource
   * @param _width - Unused; the size and level count come from the texture
   * @param _height - Unused; the size and level count come from the texture
   */
  generateMipmapsCube(textureHandle: WebGPUResourceHandle, _width: number, _height: number): void {
    const gpuTexture = this.__getResource(textureHandle) as GPUTexture;
    this.__mipmapGenerator.generateMipmaps(gpuTexture);
  }

  /**
   * Creates a 2D texture view from a texture resource.
   * This view can be used for sampling the texture in shaders.
   *
   * @param textureHandle - Handle to the source texture
   * @returns Handle to the created texture view
   */
  createTextureView2d(textureHandle: WebGPUResourceHandle): WebGPUResourceHandle {
    const texture = this.__getResource(textureHandle) as GPUTexture;
    const textureView = texture.createView();
    const textureViewHandle = this.__registerResource(textureView);

    return textureViewHandle;
  }

  /**
   * Creates a texture view suitable for use as a render target.
   * This view targets only the base mip level and first array layer.
   *
   * @param textureHandle - Handle to the source texture
   * @returns Handle to the created render target texture view
   */
  createTextureViewAsRenderTarget(textureHandle: WebGPUResourceHandle): WebGPUResourceHandle {
    const texture = this.__getResource(textureHandle) as GPUTexture;
    const textureView = texture.createView({
      baseMipLevel: 0,
      mipLevelCount: 1,
      arrayLayerCount: 1,
    });
    const textureViewHandle = this.__registerResource(textureView);

    return textureViewHandle;
  }

  /**
   * Creates a cube texture view from a cube texture resource.
   * This view exposes all 6 faces of the cube texture for sampling.
   *
   * @param textureHandle - Handle to the source cube texture
   * @returns Handle to the created cube texture view
   */
  createTextureViewCube(textureHandle: WebGPUResourceHandle): WebGPUResourceHandle {
    const texture = this.__getResource(textureHandle) as GPUTexture;
    const textureView = texture.createView({ dimension: 'cube' });
    const textureViewHandle = this.__registerResource(textureView);

    return textureViewHandle;
  }

  createTextureView2dArray(textureHandle: WebGPUResourceHandle, arrayLayerCount: Count): WebGPUResourceHandle {
    const texture = this.__getResource(textureHandle) as GPUTexture;
    const textureView = texture.createView({
      dimension: '2d-array',
      baseArrayLayer: 0,
      arrayLayerCount: arrayLayerCount,
    });
    const textureViewHandle = this.__registerResource(textureView);

    return textureViewHandle;
  }

  createTextureView2dArrayAsRenderTarget(
    textureHandle: WebGPUResourceHandle,
    arrayIdx: Index,
    mipLevel: Index
  ): WebGPUResourceHandle {
    const texture = this.__getResource(textureHandle) as GPUTexture;
    const textureView = texture.createView({
      dimension: '2d',
      arrayLayerCount: 1,
      baseArrayLayer: arrayIdx,
      baseMipLevel: mipLevel,
      mipLevelCount: 1,
      aspect: 'all',
    });
    const textureViewHandle = this.__registerResource(textureView);

    return textureViewHandle;
  }

  createCubeTextureViewAsRenderTarget(
    textureHandle: WebGPUResourceHandle,
    faceIdx: Index,
    mipLevel: Index
  ): WebGPUResourceHandle {
    const texture = this.__getResource(textureHandle) as GPUTexture;
    const textureView = texture.createView({
      dimension: '2d',
      arrayLayerCount: 1,
      baseArrayLayer: faceIdx,
      baseMipLevel: mipLevel,
      mipLevelCount: 1,
      aspect: 'all',
    });
    const textureViewHandle = this.__registerResource(textureView);

    return textureViewHandle;
  }
}
