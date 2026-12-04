/** Block-compressed rows laid out for GPUQueue.writeTexture. */
export type PaddedCompressedRows = {
  /** The rows at a `bytesPerRow` stride. This is the source itself when no padding was needed. */
  data: Uint8Array;
  /** `bytesPerRow` for the upload, padded to the 256-byte alignment WebGPU requires. */
  bytesPerRow: number;
};

/**
 * Lays out the rows of blocks of one block-compressed texture level for GPUQueue.writeTexture.
 *
 * Every row of blocks (`blocksWide * blockByteSize` bytes) is placed at a `bytesPerRow` stride, padded to a multiple
 * of 256 bytes. Only whole source rows are copied; rows that the source does not fully cover are left zero.
 * When the rows are already aligned and the source covers all of them, the source is returned unchanged.
 *
 * @param source - The tightly packed blocks of the level
 * @param blocksWide - Number of blocks per row (at least 1)
 * @param blocksHigh - Number of rows of blocks (at least 1)
 * @param blockByteSize - Bytes per block
 */
export function padCompressedRowsForUpload(
  source: Uint8Array,
  blocksWide: number,
  blocksHigh: number,
  blockByteSize: number
): PaddedCompressedRows {
  const unalignedBytesPerRow = blocksWide * blockByteSize;
  const bytesPerRow = Math.ceil(unalignedBytesPerRow / 256) * 256;
  const expectedDataSize = bytesPerRow * blocksHigh;

  if (bytesPerRow === unalignedBytesPerRow && source.length >= expectedDataSize) {
    return { data: source, bytesPerRow };
  }

  const data = new Uint8Array(expectedDataSize);
  const rowsAvailable = Math.min(blocksHigh, Math.floor(source.length / unalignedBytesPerRow));
  for (let row = 0; row < rowsAvailable; row++) {
    const srcOffset = row * unalignedBytesPerRow;
    data.set(source.subarray(srcOffset, srcOffset + unalignedBytesPerRow), row * bytesPerRow);
  }
  return { data, bytesPerRow };
}
