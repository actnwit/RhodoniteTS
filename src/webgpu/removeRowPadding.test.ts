import { describe, expect, test } from 'vitest';
import { alignBytesPerRow, removeRowPadding } from './removeRowPadding';

const bytes = (length: number) => Uint8Array.from({ length }, (_, i) => (i + 1) % 256);

describe('alignBytesPerRow', () => {
  test.each([
    [1, 256],
    [256, 256],
    [257, 512],
    [400, 512],
    [1024, 1024],
  ])('rounds %i bytes up to %i', (rowByteLength, expected) => {
    expect(alignBytesPerRow(rowByteLength)).toBe(expected);
  });
});

describe('removeRowPadding', () => {
  test('packs the rows that are at a 256-byte stride and drops the padding', () => {
    // 3 texels of 4 bytes per row, 2 rows.
    const source = bytes(512);

    const data = removeRowPadding(source, 12, 2, 256);

    expect(Array.from(data)).toEqual([...source.subarray(0, 12), ...source.subarray(256, 268)]);
  });

  test('ignores source bytes beyond the last row', () => {
    const data = removeRowPadding(bytes(256 * 3), 8, 2, 256);

    expect(data.length).toBe(16);
  });

  test('returns a copy, not a view of the source, when the rows have no padding', () => {
    const source = bytes(256 * 2 + 10);

    const data = removeRowPadding(source, 256, 2, 256);

    expect(Array.from(data)).toEqual(Array.from(source.subarray(0, 512)));
    expect(data.buffer).not.toBe(source.buffer);
  });

  test.each([
    ['with padding', 12, 256],
    ['without padding', 12, 12],
  ])('puts the last row first when reverseRowOrder is set (%s)', (_name, rowByteLength, bytesPerRow) => {
    const source = bytes(bytesPerRow * 3);

    const data = removeRowPadding(source, rowByteLength, 3, bytesPerRow, true);

    const row = (index: number) =>
      Array.from(source.subarray(index * bytesPerRow, index * bytesPerRow + rowByteLength));
    expect(Array.from(data)).toEqual([...row(2), ...row(1), ...row(0)]);
    expect(data.buffer).not.toBe(source.buffer);
  });

  test('matches the loop it replaced for random sizes', () => {
    // The loop that getPixelDataFromTextureAsync and getCubeTexturePixelData each had before.
    function original(source: Uint8Array, width: number, height: number) {
      const bytesPerRow = Math.ceil((width * 4) / 256) * 256;
      const textureData = new Uint8Array(width * height * 4);
      for (let y = 0; y < height; y++) {
        const srcOffset = y * bytesPerRow;
        const dstOffset = y * width * 4;
        textureData.set(source.slice(srcOffset, srcOffset + width * 4), dstOffset);
      }
      return textureData;
    }

    let seed = 12345;
    const random = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    for (let i = 0; i < 1000; i++) {
      const width = 1 + random(200);
      const height = 1 + random(10);
      const bytesPerRow = alignBytesPerRow(width * 4);
      const source = Uint8Array.from({ length: bytesPerRow * height }, () => random(256));

      expect(removeRowPadding(source, width * 4, height, bytesPerRow)).toEqual(original(source, width, height));
    }
  });
});
