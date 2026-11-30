/**
 * Minimal PNG decoder for the RGB9_E5 cubemap faces.
 *
 * The browser PNG decoders do not expose the RGBA bytes directly (a 2D canvas premultiplies alpha and the
 * ImageBitmap path does not hand out the pixel data), and the alpha channel of an RGB9_E5 PNG carries the
 * high byte of the packed word. The files are 8-bit RGBA, non-interlaced PNGs, so a small decoder using the
 * platform DecompressionStream is enough and keeps the packed bytes intact.
 */
export declare function decodePngToRgba8(bytes: Uint8Array): Promise<{
    width: number;
    height: number;
    data: Uint8Array;
}>;
/**
 * Converts the hdrpng.js RGB9_E5 PNG byte layout (R[31:23], G[22:14], B[13:5], E[4:0], stored little-endian)
 * to the native UNSIGNED_INT_5_9_9_9_REV / rgb9e5ufloat layout (E[31:27], B[26:18], G[17:9], R[8:0]).
 */
export declare function convertHdrpngRgb9E5ToNative(rgba: Uint8Array, pixelCount: number): Uint32Array;
