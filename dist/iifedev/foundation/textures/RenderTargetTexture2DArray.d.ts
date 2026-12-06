import type { Index, Size } from '../../types/CommonTypes';
import { type ComponentTypeEnum } from '../definitions/ComponentType';
import { type PixelFormatEnum } from '../definitions/PixelFormat';
import { type TextureFormatEnum } from '../definitions/TextureFormat';
import { AbstractReadableRenderTargetTexture } from './AbstractReadableRenderTargetTexture';
/**
 * A 2D texture array that can be used as a render target.
 * This class extends AbstractReadableRenderTargetTexture and implements IRenderable to provide
 * functionality for creating and managing 2D texture arrays that can be
 * rendered to in graphics pipelines.
 */
export declare class RenderTargetTexture2DArray extends AbstractReadableRenderTargetTexture {
    private __arrayLength;
    /**
     * Creates and initializes the 2D texture array with the specified parameters.
     * @param params - Configuration object for texture creation
     * @param params.width - Width of the texture in pixels
     * @param params.height - Height of the texture in pixels
     * @param params.level - Mipmap level (default: 0)
     * @param params.internalFormat - Internal format of the texture (default: RGB8)
     * @param params.format - Pixel format of the texture (default: RGBA)
     * @param params.type - Component type of the texture data (default: UnsignedByte)
     * @param params.arrayLength - Number of layers in the texture array
     */
    create({ width, height, level, internalFormat, format, type, arrayLength, }: {
        width: Size;
        height: Size;
        level: number;
        internalFormat: TextureFormatEnum;
        format: PixelFormatEnum;
        type: ComponentTypeEnum;
        arrayLength: number;
    }): void;
    /**
     * Gets the number of layers in the texture array.
     * @returns The array length (number of layers)
     */
    get arrayLength(): number;
    /**
     * Creates the underlying graphics API resources for the render target texture array.
     * This method handles both WebGL and WebGPU resource creation.
     * @private
     */
    protected __createRenderTargetTexture(): void;
    /**
     * Changes the render target layer for WebGPU rendering.
     * This method creates a new texture view targeting a specific layer of the array.
     * On WebGL, which attaches layers to the framebuffer instead, the view handle stays -1.
     * @param layerIndex - The index of the layer to target for rendering
     */
    changeRenderTargetLayerWebGPU(layerIndex: Index): void;
    /**
     * Generates mipmaps for the texture.
     * This creates lower resolution versions of the texture for improved rendering performance
     * and quality when the texture is viewed at different distances.
     */
    generateMipmaps(): void;
    /**
     * Performs a fake blit operation from this texture array to a 2D texture.
     * This is likely a fallback or alternative implementation for specific use cases.
     * @param targetTexture2D - The target 2D texture to copy data to
     */
    blitToTexture2dFromTexture2dArrayFake(targetTexture2D: RenderTargetTexture2DArray): void;
}
