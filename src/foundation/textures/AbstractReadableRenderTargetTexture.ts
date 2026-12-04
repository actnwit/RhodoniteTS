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
export abstract class AbstractReadableRenderTargetTexture extends AbstractRenderTargetTexture {
  /**
   * Retrieves the pixel data from the render target texture.
   * This operation reads back the texture data from GPU memory to CPU memory.
   *
   * @returns A promise that resolves to a Uint8Array containing the pixel data,
   * `width * 4` bytes per row, starting from the bottom row of the rendered image
   */
  async getTexturePixelData() {
    const cgApiResourceRepository = this.__engine.cgApiResourceRepository;
    // The WebGPU backend reads the texture itself and does not attach it to a frame buffer object (no __fbo).
    const data = cgApiResourceRepository.getTexturePixelData(
      this._textureResourceUid,
      this.__width,
      this.__height,
      this.__fbo?.framebufferUID ?? -1,
      this.__fbo?.whichColorAttachment(this) ?? -1
    );

    return data;
  }

  /**
   * Gets the pixel value at the specified coordinates.
   * The coordinate system has its origin at the bottom-left corner.
   *
   * @param x - Horizontal pixel position (0 is left edge)
   * @param y - Vertical pixel position (0 is bottom edge)
   * @param argByteArray - Optional pre-fetched pixel data array to avoid redundant GPU reads
   * @returns A promise that resolves to a Vector4 containing the RGBA pixel values (0-255)
   */
  async getPixelValueAt(x: Index, y: Index, argByteArray?: Uint8Array): Promise<Vector4> {
    let byteArray = argByteArray;
    if (!byteArray) {
      byteArray = await this.getTexturePixelData();
    }

    const offset = (y * this.width + x) * 4;
    const color = Vector4.fromCopyArray([
      byteArray[offset + 0],
      byteArray[offset + 1],
      byteArray[offset + 2],
      byteArray[offset + 3],
    ]);
    return color;
  }

  /**
   * Downloads the texture pixel data as a PNG image file.
   * This method creates a canvas, draws the texture data to it, and triggers
   * a download of the resulting image.
   */
  async downloadTexturePixelData() {
    const data = await this.getTexturePixelData();
    const canvas = document.createElement('canvas');
    canvas.width = this.width;
    canvas.height = this.height;
    const ctx = canvas.getContext('2d')!;
    if (!(data.buffer instanceof ArrayBuffer)) {
      throw new Error('SharedArrayBuffer is not supported when downloading texture pixel data.');
    }
    const pixelData = new Uint8ClampedArray(
      data.buffer as ArrayBuffer,
      data.byteOffset,
      data.byteLength / Uint8ClampedArray.BYTES_PER_ELEMENT
    );
    // The read pixel data starts from the bottom row, while putImageData expects the top row first.
    const rowByteLength = this.width * 4;
    const topDownPixelData = new Uint8ClampedArray(pixelData.length);
    for (let row = 0; row < this.height; row++) {
      topDownPixelData.set(
        pixelData.subarray(row * rowByteLength, (row + 1) * rowByteLength),
        (this.height - 1 - row) * rowByteLength
      );
    }
    const imageData = new ImageData(topDownPixelData as Uint8ClampedArray<ArrayBuffer>, this.width, this.height);
    ctx.putImageData(imageData, 0, 0);
    const dataUri = canvas.toDataURL('image/png');

    const a = document.createElement('a');
    const e = document.createEvent('MouseEvent');
    a.href = dataUri;
    a.download = 'texture.png';
    e.initEvent('click', true, true); //, window, 1, 0, 0, 0, 0, false, false, false, false, 0, null)
    a.dispatchEvent(e);
  }
}
