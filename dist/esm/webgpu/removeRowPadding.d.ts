/** WebGPU requires the `bytesPerRow` of a copy between a texture and a buffer to be a multiple of this. */
export declare const COPY_BYTES_PER_ROW_ALIGNMENT = 256;
/**
 * Returns `rowByteLength` rounded up to the `bytesPerRow` alignment of a copy between a texture and a buffer.
 *
 * @param rowByteLength - Byte length of one row of texels
 */
export declare function alignBytesPerRow(rowByteLength: number): number;
/**
 * Copies rows that are laid out at a `bytesPerRow` stride (as GPUCommandEncoder.copyTextureToBuffer writes them)
 * into a new, tightly packed array, optionally in reverse order.
 *
 * The result is always a copy, so it stays valid after the mapped range of the source buffer is unmapped.
 *
 * @param source - The rows at a `bytesPerRow` stride
 * @param rowByteLength - Bytes of data per row, without the padding
 * @param rowCount - Number of rows
 * @param bytesPerRow - Stride of the rows in `source` (at least `rowByteLength`)
 * @param reverseRowOrder - Put the last row of `source` first
 */
export declare function removeRowPadding(source: Uint8Array, rowByteLength: number, rowCount: number, bytesPerRow: number, reverseRowOrder?: boolean): Uint8Array;
