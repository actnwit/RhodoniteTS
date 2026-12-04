/** WebGPU requires the `bytesPerRow` of a copy between a texture and a buffer to be a multiple of this. */
export const COPY_BYTES_PER_ROW_ALIGNMENT = 256;

/**
 * Returns `rowByteLength` rounded up to the `bytesPerRow` alignment of a copy between a texture and a buffer.
 *
 * @param rowByteLength - Byte length of one row of texels
 */
export function alignBytesPerRow(rowByteLength: number): number {
  return Math.ceil(rowByteLength / COPY_BYTES_PER_ROW_ALIGNMENT) * COPY_BYTES_PER_ROW_ALIGNMENT;
}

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
export function removeRowPadding(
  source: Uint8Array,
  rowByteLength: number,
  rowCount: number,
  bytesPerRow: number,
  reverseRowOrder = false
): Uint8Array {
  if (bytesPerRow === rowByteLength && !reverseRowOrder) {
    return source.slice(0, rowByteLength * rowCount);
  }
  const data = new Uint8Array(rowByteLength * rowCount);
  for (let row = 0; row < rowCount; row++) {
    const srcOffset = row * bytesPerRow;
    const destRow = reverseRowOrder ? rowCount - 1 - row : row;
    data.set(source.subarray(srcOffset, srcOffset + rowByteLength), destRow * rowByteLength);
  }
  return data;
}
