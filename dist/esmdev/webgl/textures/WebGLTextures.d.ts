import type { ComponentTypeEnum } from '../../foundation/definitions/ComponentType';
import type { CompressionTextureTypeEnum } from '../../foundation/definitions/CompressionTextureType';
import type { PixelFormatEnum } from '../../foundation/definitions/PixelFormat';
import type { TextureFormatEnum } from '../../foundation/definitions/TextureFormat';
import type { TextureParameterEnum } from '../../foundation/definitions/TextureParameter';
import type { DirectTextureData, ImageBitmapData, TextureData } from '../../foundation/renderer/CGAPIResourceRepository';
import type { BasisFile } from '../../types/BasisTexture';
import type { CGAPIResourceHandle, Count, Index, Offset, Size, TypedArray, WebGLResourceHandle } from '../../types/CommonTypes';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import type { WebGLResource } from '../resources/WebGLResourceRepository';
/**
 * What `WebGLTextures` needs from the resource repository that owns it.
 */
export interface WebGLTextureResources {
    /** The current WebGL context wrapper, which is replaced when a context is added. */
    getContextWrapper(): WebGLContextWrapper | undefined;
    /** Registers a WebGL object and returns its resource handle. */
    registerResource(obj: WebGLResource): WebGLResourceHandle;
    /** Returns the WebGL object of a resource handle. */
    getWebGLResource(handle: WebGLResourceHandle): WebGLResource | null;
    /** Removes a resource handle from the repository. */
    deleteWebGLResource(handle: WebGLResourceHandle): void;
}
/**
 * Creates the 2D, array, cube and compressed textures of the WebGL backend, their samplers and texture views,
 * generates their mip levels, uploads image data and reads 2D textures back.
 *
 * Owned by `WebGLResourceRepository`, which exposes these operations through its public methods.
 */
export declare class WebGLTextures {
    private __resources;
    private __compressedTextures;
    private __samplers;
    private __uploads;
    constructor(resources: WebGLTextureResources);
    private get __glw();
    private __registerResource;
    private getWebGLResource;
    /**
     * Creates a 2D texture with immutable storage using texStorage2D.
     * This method allocates texture storage with the specified parameters.
     *
     * @param params - Configuration object for texture creation
     * @param params.levels - Number of mipmap levels to allocate
     * @param params.internalFormat - Internal format of the texture
     * @param params.width - Width of the texture
     * @param params.height - Height of the texture
     * @returns The handle of the created texture
     */
    createTexStorage2D({ levels, internalFormat, width, height, }: {
        levels: Index;
        internalFormat: TextureParameterEnum | PixelFormatEnum;
        width: Size;
        height: Size;
    }): WebGLResourceHandle;
    /**
     * Creates a new texture sampler with the specified filtering and wrapping parameters.
     */
    createTextureSampler({ magFilter, minFilter, wrapS, wrapT, wrapR, anisotropy, shadowCompareMode, }: {
        magFilter: TextureParameterEnum;
        minFilter: TextureParameterEnum;
        wrapS: TextureParameterEnum;
        wrapT: TextureParameterEnum;
        wrapR: TextureParameterEnum;
        anisotropy: boolean;
        shadowCompareMode: boolean;
    }): number;
    createOrGetTextureSamplerClampToEdgeLinear(): number;
    createOrGetTextureSamplerRepeatNearest(): number;
    createOrGetTextureSamplerRepeatTriLinear(): number;
    createOrGetTextureSamplerShadow(): number;
    createTextureFromImageBitmapData(imageData: ImageBitmapData, { internalFormat, width, height, format, type, generateMipmap, }: {
        internalFormat: TextureFormatEnum;
        width: Size;
        height: Size;
        format: PixelFormatEnum;
        type: ComponentTypeEnum;
        generateMipmap: boolean;
    }): Promise<WebGLResourceHandle>;
    createTextureFromHTMLImageElement(imageData: HTMLImageElement, { internalFormat, width, height, format, type, generateMipmap, }: {
        internalFormat: TextureParameterEnum;
        width: Size;
        height: Size;
        format: PixelFormatEnum;
        type: ComponentTypeEnum;
        generateMipmap: boolean;
    }): Promise<WebGLResourceHandle>;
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
    /**
     * Creates a 2D texture array with specified dimensions and format.
     * Texture arrays allow storing multiple texture layers in a single texture object.
     *
     * @param width - Width of each texture layer
     * @param height - Height of each texture layer
     * @param arrayLength - Number of texture layers in the array
     * @param mipLevelCount - Number of mipmap levels
     * @param internalFormat - Internal format of the texture
     * @param format - Pixel format of the source data
     * @param type - Data type of the source data
     * @param imageData - Typed array containing the texture data
     * @returns The handle of the created texture array
     */
    createTextureArray(width: Size, height: Size, arrayLength: Size, mipLevelCount: Size, internalFormat: TextureFormatEnum, format: PixelFormatEnum, type: ComponentTypeEnum, imageData: TypedArray): CGAPIResourceHandle;
    /**
     * Allocates texture storage without uploading any image data.
     * This method creates an empty texture with the specified format and dimensions.
     *
     * @param params - Configuration object for texture allocation
     * @param params.format - Internal format of the texture
     * @param params.width - Width of the texture
     * @param params.height - Height of the texture
     * @param params.mipLevelCount - Number of mipmap levels to allocate
     * @returns The handle of the allocated texture
     */
    allocateTexture({ format, width, height, mipLevelCount, }: {
        format: TextureFormatEnum;
        width: Size;
        height: Size;
        mipLevelCount: Count;
    }): WebGLResourceHandle;
    /**
     * Creates a 2D texture from a typed array with specified parameters.
     * This method is useful for creating textures from raw pixel data.
     *
     * @param imageData - The typed array containing the pixel data
     * @param params - Configuration object for texture creation
     * @param params.internalFormat - Internal format of the texture
     * @param params.width - Width of the texture
     * @param params.height - Height of the texture
     * @param params.format - Pixel format of the source data
     * @param params.type - Data type of the source data
     * @param params.generateMipmap - Whether to generate mipmaps automatically
     * @returns The handle of the created texture
     */
    createTextureFromTypedArray(imageData: TypedArray, { internalFormat, width, height, format, type, generateMipmap, }: {
        internalFormat: TextureFormatEnum;
        width: Size;
        height: Size;
        format: PixelFormatEnum;
        type: ComponentTypeEnum;
        generateMipmap: boolean;
    }): WebGLResourceHandle;
    /**
     * Creates a compressed texture from pre-transcoded texture data for multiple mip levels.
     */
    createCompressedTexture(textureDataArray: TextureData[], compressionTextureType: CompressionTextureTypeEnum): Promise<WebGLResourceHandle>;
    /**
     * Creates a compressed texture from a Basis Universal file.
     */
    createCompressedTextureFromBasis(basisFile: BasisFile, { border, }: {
        border: Size;
    }): WebGLResourceHandle;
    /**
     * create a RenderTargetTexture
     * @param param0
     * @returns
     */
    createRenderTargetTexture({ width, height, mipLevelCount, format, }: {
        width: Size;
        height: Size;
        mipLevelCount: Count;
        format: TextureParameterEnum;
    }): number;
    /**
     * create a RenderTargetTextureArray
     * @param param0
     * @returns
     */
    createRenderTargetTextureArray({ width, height, internalFormat, arrayLength, }: {
        width: Size;
        height: Size;
        internalFormat: TextureParameterEnum;
        arrayLength: Count;
    }): WebGLResourceHandle;
    /**
     * create a RenderTargetTextureCube
     * @param param0
     * @returns
     */
    createRenderTargetTextureCube({ width, height, mipLevelCount, format, }: {
        width: Size;
        height: Size;
        mipLevelCount: Size;
        format: TextureParameterEnum;
    }): number;
    setWebGLTextureDirectly(webGLTexture: WebGLTexture): number;
    createTextureFromDataUri(dataUri: string, { internalFormat, format, type, generateMipmap, }: {
        internalFormat: TextureParameterEnum;
        format: PixelFormatEnum;
        type: ComponentTypeEnum;
        generateMipmap: boolean;
    }): Promise<WebGLResourceHandle>;
    updateTexture(textureUid: WebGLResourceHandle, textureData: DirectTextureData, { level, offsetX, offsetY, width, height, format, type, }: {
        level: Index;
        offsetX: Offset;
        offsetY: Offset;
        width: Size;
        height: Size;
        format: PixelFormatEnum;
        type: ComponentTypeEnum;
    }): void;
    /**
     * WebGL has no texture views: returns -1.
     *
     * @param _textureHandle - Handle to the texture
     * @returns -1
     */
    createTextureView2d(_textureHandle: WebGLResourceHandle): WebGLResourceHandle;
    /**
     * WebGL has no texture views: returns -1.
     *
     * @param _textureHandle - Handle to the texture
     * @returns -1
     */
    createTextureViewAsRenderTarget(_textureHandle: WebGLResourceHandle): WebGLResourceHandle;
    /**
     * WebGL has no texture views: returns -1.
     *
     * @param _textureHandle - Handle to the cube texture
     * @returns -1
     */
    createTextureViewCube(_textureHandle: WebGLResourceHandle): WebGLResourceHandle;
    /**
     * WebGL has no texture views: returns -1.
     *
     * @param _textureHandle - Handle to the array texture
     * @param _arrayLayerCount - Number of layers of the view
     * @returns -1
     */
    createTextureView2dArray(_textureHandle: WebGLResourceHandle, _arrayLayerCount: Count): WebGLResourceHandle;
    /**
     * WebGL has no texture views: returns -1. Layers are attached with
     * attachColorBufferLayerToFrameBufferObject instead.
     *
     * @param _textureHandle - Handle to the array texture
     * @param _arrayIdx - Layer to render to
     * @param _mipLevel - Mip level to render to
     * @returns -1
     */
    createTextureView2dArrayAsRenderTarget(_textureHandle: WebGLResourceHandle, _arrayIdx: Index, _mipLevel: Index): WebGLResourceHandle;
    /**
     * WebGL has no texture views: returns -1. Faces are attached with
     * attachColorBufferCubeToFrameBufferObject instead.
     *
     * @param _textureHandle - Handle to the cube texture
     * @param _faceIdx - Face to render to
     * @param _mipLevel - Mip level to render to
     * @returns -1
     */
    createCubeTextureViewAsRenderTarget(_textureHandle: WebGLResourceHandle, _faceIdx: Index, _mipLevel: Index): WebGLResourceHandle;
    deleteTexture(textureHandle: WebGLResourceHandle): void;
    generateMipmaps2d(textureHandle: WebGLResourceHandle, width: number, height: number): void;
    generateMipmapsCube(textureHandle: WebGLResourceHandle, _width: number, _height: number): void;
    /**
     * Reads the pixels of a render target texture as RGBA8, from the frame buffer object it is attached to.
     * Normalized fixed-point buffers are read as stored; floating-point buffers are clamped to [0, 1] and converted
     * to 8 bits, as the WebGPU backend does.
     *
     * @param _textureHandle - Not used: the texture is read through its frame buffer object
     * @param width - Width of the region to read
     * @param height - Height of the region to read
     * @param frameBufferUid - Handle to the frame buffer object the texture is attached to
     * @param colorAttachmentIndex - Index of the color attachment of the texture
     * @returns Promise that resolves to the pixel data, `width * 4` bytes per row, starting from the bottom row
     */
    getTexturePixelData(_textureHandle: WebGLResourceHandle, width: number, height: number, frameBufferUid: WebGLResourceHandle, colorAttachmentIndex: number): Promise<Uint8Array>;
    /**
     * Internal helper method for common texture setup operations.
     * This method handles mipmap generation and texture parameter setup.
     *
     * @param gl - The WebGL2 rendering context
     * @param width - Width of the texture
     * @param height - Height of the texture
     * @param generateMipmap - Whether to generate mipmaps
     */
    private __generateMipmapsAndUnbind;
    /**
     * Reads a region of mip level 0 of a 2D texture as RGBA8, through a temporary frame buffer object.
     * Normalized fixed-point textures are read as stored; floating-point textures are clamped to [0, 1] and converted
     * to 8 bits, as the WebGPU backend does. Texels outside the texture are returned as zero.
     *
     * @param texUid - Handle to the texture to read from
     * @param x - X offset of the region, in texels from the left
     * @param y - Y offset of the region, in texels from texel row 0 (the bottom row of a render target, the first row of
     * the uploaded image or data of another texture)
     * @param width - Width of the region to read
     * @param height - Height of the region to read
     * @returns The pixel data, `width * 4` bytes per row from texel row `y`, or an empty array for a missing texture or
     * an empty region
     * @throws When the texture cannot be attached as a color buffer (e.g. a depth, compressed or RGB float texture)
     */
    getPixelDataFromTexture(texUid: WebGLResourceHandle, x: number, y: number, width: number, height: number): Uint8Array<ArrayBufferLike>;
    /**
     * Reads pixel data directly from a 2D texture asynchronously.
     * This is the async version of getPixelDataFromTexture for API consistency with WebGPU.
     *
     * @param texUid - Handle to the texture to read from
     * @param x - X offset to start reading from
     * @param y - Y offset to start reading from
     * @param width - Width of the region to read
     * @param height - Height of the region to read
     * @returns Promise resolving to the pixel data as a Uint8Array in RGBA format
     */
    getPixelDataFromTextureAsync(texUid: WebGLResourceHandle, x: number, y: number, width: number, height: number): Promise<Uint8Array>;
}
