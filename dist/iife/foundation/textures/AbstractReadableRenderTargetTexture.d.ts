import type { Index } from '../../types/CommonTypes';
import { Vector4 } from '../math/Vector4';
import { AbstractRenderTargetTexture } from './AbstractRenderTargetTexture';
/**
 * Base class for render target textures whose rendered image can be read back to the CPU.
 *
 * The rows of the read data start from the bottom of the rendered image on every backend, which is the
 * row order of WebGL readPixels. So y counts from the bottom row in getPixelValueAt, and
 * downloadTexturePixelData flips the rows for the canvas, whose rows start from the top.
 *
 * @abstract
 * @extends AbstractRenderTargetTexture
 */
export declare abstract class AbstractReadableRenderTargetTexture extends AbstractRenderTargetTexture {
    /**
     * Retrieves the pixel data from the render target texture.
     * This operation reads back the texture data from GPU memory to CPU memory.
     *
     * @returns A promise that resolves to a Uint8Array containing the pixel data,
     * `width * 4` bytes per row, starting from the bottom row of the rendered image
     */
    getTexturePixelData(): Promise<Uint8Array<ArrayBufferLike>>;
    /**
     * Gets the pixel value at the specified coordinates.
     * The coordinate system has its origin at the bottom-left corner.
     *
     * @param x - Horizontal pixel position (0 is left edge)
     * @param y - Vertical pixel position (0 is bottom edge)
     * @param argByteArray - Optional pre-fetched pixel data array to avoid redundant GPU reads
     * @returns A promise that resolves to a Vector4 containing the RGBA pixel values (0-255)
     */
    getPixelValueAt(x: Index, y: Index, argByteArray?: Uint8Array): Promise<Vector4>;
    /**
     * Downloads the texture pixel data as a PNG image file.
     * This method creates a canvas, draws the texture data to it, and triggers
     * a download of the resulting image.
     */
    downloadTexturePixelData(): Promise<void>;
}
