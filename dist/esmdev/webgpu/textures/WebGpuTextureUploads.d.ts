import type { ComponentTypeEnum } from '../../foundation/definitions/ComponentType';
import { type TextureFormatEnum } from '../../foundation/definitions/TextureFormat';
import type { TextureParameterEnum } from '../../foundation/definitions/TextureParameter';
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
export declare class WebGpuTextureUploads {
    private __resources;
    constructor(resources: WebGpuTextureUploadResources);
    private get __webGpuDeviceWrapper();
    private __registerResource;
    private __getResource;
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
    createTextureFromImageBitmapData(imageData: ImageBitmapData, { internalFormat, width, height, generateMipmap, }: {
        internalFormat: TextureParameterEnum;
        width: Size;
        height: Size;
        generateMipmap: boolean;
    }): Promise<WebGPUResourceHandle>;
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
    createTextureFromDataUri(dataUri: string, { internalFormat, generateMipmap, }: {
        internalFormat: TextureParameterEnum;
        generateMipmap: boolean;
    }): Promise<WebGPUResourceHandle>;
    /**
     * create a Texture
     * @param imageData
     * @param param1
     * @returns
     */
    createTextureFromHTMLImageElement(imageData: HTMLImageElement, { internalFormat, width, height, generateMipmap, }: {
        internalFormat: TextureParameterEnum;
        width: Size;
        height: Size;
        generateMipmap: boolean;
    }): Promise<WebGPUResourceHandle>;
    /**
     * Creates the texture of an image bitmap (or another image source) and registers it.
     */
    private __createTextureInner;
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
    loadImageToMipLevelOfTexture2D({ mipLevel, textureUid, format, type, xOffset, yOffset, width, height, rowSizeByPixel, data, }: {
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
    }): Promise<void>;
}
