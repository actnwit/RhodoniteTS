import type { ComponentTypeEnum } from '../../foundation/definitions/ComponentType';
import { type PixelFormatEnum } from '../../foundation/definitions/PixelFormat';
import { type TextureFormatEnum } from '../../foundation/definitions/TextureFormat';
import type { TextureParameterEnum } from '../../foundation/definitions/TextureParameter';
import type { ImageBitmapData } from '../../foundation/renderer/CGAPIResourceRepository';
import type { Index, Size, TypedArray, WebGLResourceHandle } from '../../types/CommonTypes';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import type { WebGLResource } from '../resources/WebGLResourceRepository';
/**
 * What `WebGLTextureUploads` needs from the textures module that owns it.
 */
export interface WebGLTextureUploadResources {
    /** The current WebGL context wrapper, which is replaced when a context is added. */
    getContextWrapper(): WebGLContextWrapper | undefined;
    /** Registers a WebGL object and returns its resource handle. */
    registerResource(obj: WebGLResource): WebGLResourceHandle;
    /** Returns the WebGL object of a resource handle. */
    getWebGLResource(handle: WebGLResourceHandle): WebGLResource | null;
    /** Generates the mipmap chain of the texture bound to unit 15 and unbinds it. */
    generateMipmapsAndUnbind(gl: WebGL2RenderingContext, width: number, height: number, generateMipmap: boolean): void;
}
/**
 * Uploads image data to 2D textures of the WebGL backend: ImageBitmap and HTMLImageElement sources, and the pixels
 * of one mip level with row padding.
 *
 * Owned by `WebGLTextures`, which exposes these operations through its public methods.
 */
export declare class WebGLTextureUploads {
    private __resources;
    constructor(resources: WebGLTextureUploadResources);
    private get __glw();
    private __registerResource;
    private getWebGLResource;
    /**
     * Creates a 2D texture from ImageBitmap data with specified parameters.
     * This method allocates texture storage and uploads the image data to the GPU.
     *
     * @param imageData - The ImageBitmap or ImageBitmapSource data to upload
     * @param params - Configuration object for texture creation
     * @param params.internalFormat - Internal format of the texture
     * @param params.width - Width of the texture
     * @param params.height - Height of the texture
     * @param params.format - Pixel format of the source data
     * @param params.type - Data type of the source data
     * @param params.generateMipmap - Whether to generate mipmaps automatically
     * @returns Promise that resolves to the handle of the created texture
     */
    createTextureFromImageBitmapData(imageData: ImageBitmapData, { internalFormat, width, height, format, type, generateMipmap, }: {
        internalFormat: TextureFormatEnum;
        width: Size;
        height: Size;
        format: PixelFormatEnum;
        type: ComponentTypeEnum;
        generateMipmap: boolean;
    }): Promise<WebGLResourceHandle>;
    /**
     * Creates a 2D texture from an HTML image element with specified parameters.
     * This method allocates texture storage and uploads the image data to the GPU.
     *
     * @param imageData - The HTML image element containing the image data
     * @param params - Configuration object for texture creation
     * @param params.internalFormat - Internal format of the texture
     * @param params.width - Width of the texture
     * @param params.height - Height of the texture
     * @param params.format - Pixel format of the source data
     * @param params.type - Data type of the source data
     * @param params.generateMipmap - Whether to generate mipmaps automatically
     * @returns Promise that resolves to the handle of the created texture
     */
    createTextureFromHTMLImageElement(imageData: HTMLImageElement, { internalFormat, width, height, format, type, generateMipmap, }: {
        internalFormat: TextureParameterEnum;
        width: Size;
        height: Size;
        format: PixelFormatEnum;
        type: ComponentTypeEnum;
        generateMipmap: boolean;
    }): Promise<WebGLResourceHandle>;
    /**
     * Loads image data to a specific mip level of an existing 2D texture.
     * This method supports uploading data with row padding, extracting only the relevant pixels.
     *
     * @param params - Configuration object for image loading
     * @param params.mipLevel - The mip level to load the image to
     * @param params.textureUid - The handle of the target texture
     * @param params.format - The format of the image
     * @param params.type - The data type of the image
     * @param params.xOffset - X offset of the copy region
     * @param params.yOffset - Y offset of the copy region
     * @param params.width - Width of the image to copy
     * @param params.height - Height of the image to copy
     * @param params.rowSizeByPixel - Size of each row in pixels (including padding)
     * @param params.data - The typed array containing the image data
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
    }): void;
}
