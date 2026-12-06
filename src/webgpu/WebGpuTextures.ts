import type { ComponentTypeEnum } from '../foundation/definitions/ComponentType';
import type { PixelFormatEnum } from '../foundation/definitions/PixelFormat';
import type { TextureFormatEnum } from '../foundation/definitions/TextureFormat';
import type { TextureParameterEnum } from '../foundation/definitions/TextureParameter';
import type { ImageBitmapData } from '../foundation/renderer/CGAPIResourceRepository';
import type { Count, Index, Size, TypedArray, WebGLResourceHandle, WebGPUResourceHandle } from '../types/CommonTypes';
import type { WebGpuDeviceWrapper } from './WebGpuDeviceWrapper';
import type { WebGpuMipmapGenerator } from './WebGpuMipmapGenerator';
import type { WebGpuResource } from './WebGpuResourceRepository';
import { WebGpuSamplers } from './WebGpuSamplers';
import { WebGpuTextureUploads } from './WebGpuTextureUploads';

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
  private __samplers: WebGpuSamplers;
  private __uploads: WebGpuTextureUploads;
  /** The textures created as render targets, which the readback reads in the row order of the WebGL backend. */
  private __renderTargetTextures = new WeakSet<GPUTexture>();

  constructor(resources: WebGpuTextureResources) {
    this.__resources = resources;
    this.__samplers = new WebGpuSamplers({
      getDeviceWrapper: () => this.__resources.getDeviceWrapper(),
      registerResource: obj => this.__resources.registerResource(obj),
    });
    this.__uploads = new WebGpuTextureUploads({
      getDeviceWrapper: () => this.__resources.getDeviceWrapper(),
      registerResource: obj => this.__resources.registerResource(obj),
      getResource: handle => this.__resources.getResource(handle),
      generateMipmaps: (texture, textureDescriptor) => this.generateMipmaps(texture, textureDescriptor),
    });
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
    return this.__uploads.createTextureFromImageBitmapData(imageData, {
      internalFormat,
      width,
      height,
      generateMipmap,
    });
  }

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
    return this.__uploads.createTextureFromDataUri(dataUri, { internalFormat, generateMipmap });
  }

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
    return this.__uploads.createTextureFromHTMLImageElement(imageData, {
      internalFormat,
      width,
      height,
      generateMipmap,
    });
  }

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
    return this.__uploads.loadImageToMipLevelOfTexture2D({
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
    });
  }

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
    return this.__samplers.createTextureSampler({ magFilter, minFilter, wrapS, wrapT, wrapR, anisotropy });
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
