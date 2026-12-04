import { describe, expect, test } from 'vitest';
import { padCompressedRowsForUpload } from './padCompressedRowsForUpload';

const bytes = (length: number) => Uint8Array.from({ length }, (_, i) => (i + 1) % 256);

describe('padCompressedRowsForUpload', () => {
  test('places each row of blocks at a 256-byte stride and leaves the padding zero', () => {
    // 3 blocks of 16 bytes per row, 2 rows.
    const source = bytes(96);

    const { data, bytesPerRow } = padCompressedRowsForUpload(source, 3, 2, 16);

    expect(bytesPerRow).toBe(256);
    expect(data.length).toBe(512);
    expect(Array.from(data.subarray(0, 48))).toEqual(Array.from(source.subarray(0, 48)));
    expect(data.subarray(48, 256).every(byte => byte === 0)).toBe(true);
    expect(Array.from(data.subarray(256, 304))).toEqual(Array.from(source.subarray(48, 96)));
    expect(data.subarray(304).every(byte => byte === 0)).toBe(true);
  });

  test('rounds a row longer than 256 bytes up to the next multiple of 256', () => {
    // 18 blocks of 16 bytes = 288 bytes per row.
    const { data, bytesPerRow } = padCompressedRowsForUpload(bytes(288 * 2), 18, 2, 16);

    expect(bytesPerRow).toBe(512);
    expect(data.length).toBe(1024);
    expect(data[512]).toBe((288 + 1) % 256);
  });

  test('returns the source itself when the rows are aligned and complete', () => {
    const source = bytes(512 + 10);

    const result = padCompressedRowsForUpload(source, 16, 2, 16);

    expect(result.data).toBe(source);
    expect(result.bytesPerRow).toBe(256);
  });

  test('copies only the whole rows the source covers and zero-fills the rest', () => {
    // 2 rows of 256 bytes expected, but only 1.5 rows of data.
    const source = bytes(384);

    const { data } = padCompressedRowsForUpload(source, 16, 2, 16);

    expect(data).not.toBe(source);
    expect(Array.from(data.subarray(0, 256))).toEqual(Array.from(source.subarray(0, 256)));
    expect(data.subarray(256).every(byte => byte === 0)).toBe(true);
  });

  test('returns zeros for an empty source', () => {
    const { data, bytesPerRow } = padCompressedRowsForUpload(new Uint8Array(0), 1, 1, 8);

    expect(bytesPerRow).toBe(256);
    expect(data.length).toBe(256);
    expect(data.every(byte => byte === 0)).toBe(true);
  });

  test('ignores source bytes beyond the last row', () => {
    const source = bytes(16 * 3);

    const { data } = padCompressedRowsForUpload(source, 1, 2, 16);

    expect(data.length).toBe(512);
    expect(data.subarray(256 + 16).every(byte => byte === 0)).toBe(true);
  });

  test('matches the row padding it replaced for random sizes and source lengths', () => {
    // The loop that createCompressedTexture and createCompressedTextureFromBasis each had before.
    function original(source: Uint8Array, blocksWide: number, blocksHigh: number, blockByteSize: number) {
      const unalignedBytesPerRow = blocksWide * blockByteSize;
      const bytesPerRow = Math.ceil(unalignedBytesPerRow / 256) * 256;
      let compressedTextureData: Uint8Array;
      const expectedDataSize = bytesPerRow * blocksHigh;
      if (bytesPerRow !== unalignedBytesPerRow || source.length < expectedDataSize) {
        const paddedData = new Uint8Array(expectedDataSize);
        if (source.length > 0) {
          const actualRowsAvailable = Math.floor(source.length / unalignedBytesPerRow);
          for (let row = 0; row < Math.min(blocksHigh, actualRowsAvailable); row++) {
            const srcOffset = row * unalignedBytesPerRow;
            const dstOffset = row * bytesPerRow;
            const copyLength = Math.min(unalignedBytesPerRow, source.length - srcOffset);
            if (copyLength > 0) {
              paddedData.set(source.subarray(srcOffset, srcOffset + copyLength), dstOffset);
            }
          }
        }
        compressedTextureData = paddedData;
      } else {
        compressedTextureData = source;
      }
      return { data: compressedTextureData, bytesPerRow };
    }

    let seed = 12345;
    const random = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    for (let i = 0; i < 3000; i++) {
      const blockByteSize = [4, 8, 16][random(3)];
      const blocksWide = 1 + random(80);
      const blocksHigh = 1 + random(12);
      const exact = blocksWide * blockByteSize * blocksHigh;
      const length = [0, exact, exact + random(300), random(exact + 1), 256 * blocksHigh][random(5)];
      const source = Uint8Array.from({ length }, () => random(256));

      const expected = original(source, blocksWide, blocksHigh, blockByteSize);
      const actual = padCompressedRowsForUpload(source, blocksWide, blocksHigh, blockByteSize);

      expect(actual.bytesPerRow).toBe(expected.bytesPerRow);
      expect(actual.data === source).toBe(expected.data === source);
      expect(actual.data).toEqual(expected.data);
    }
  });
});
