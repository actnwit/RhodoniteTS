/**
 * Minimal PNG decoder for the RGB9_E5 cubemap faces.
 *
 * The browser PNG decoders do not expose the RGBA bytes directly (a 2D canvas premultiplies alpha and the
 * ImageBitmap path does not hand out the pixel data), and the alpha channel of an RGB9_E5 PNG carries the
 * high byte of the packed word. The files are 8-bit RGBA, non-interlaced PNGs, so a small decoder using the
 * platform DecompressionStream is enough and keeps the packed bytes intact.
 */
export async function decodePngToRgba8(
  bytes: Uint8Array
): Promise<{ width: number; height: number; data: Uint8Array }> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < signature.length; i++) {
    if (bytes[i] !== signature[i]) {
      throw new Error('Not a PNG file');
    }
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlaceMethod = 0;
  const idatChunks: Uint8Array[] = [];
  let idatLength = 0;

  while (offset < bytes.length) {
    const chunkLength = view.getUint32(offset);
    const chunkType = String.fromCharCode(bytes[offset + 4], bytes[offset + 5], bytes[offset + 6], bytes[offset + 7]);
    const chunkData = bytes.subarray(offset + 8, offset + 8 + chunkLength);
    if (chunkType === 'IHDR') {
      width = view.getUint32(offset + 8);
      height = view.getUint32(offset + 12);
      bitDepth = bytes[offset + 16];
      colorType = bytes[offset + 17];
      interlaceMethod = bytes[offset + 20];
    } else if (chunkType === 'IDAT') {
      idatChunks.push(chunkData);
      idatLength += chunkData.length;
    } else if (chunkType === 'IEND') {
      break;
    }
    offset += 12 + chunkLength;
  }

  if (bitDepth !== 8 || colorType !== 6 || interlaceMethod !== 0) {
    throw new Error(`Unsupported PNG format (bitDepth ${bitDepth}, colorType ${colorType})`);
  }

  const compressed = new Uint8Array(idatLength);
  let compressedOffset = 0;
  for (const chunk of idatChunks) {
    compressed.set(chunk, compressedOffset);
    compressedOffset += chunk.length;
  }
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DecompressionStream is required to decode RGB9_E5 PNG files');
  }
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate'));
  const inflated = new Uint8Array(await new Response(stream).arrayBuffer());
  const bytesPerPixel = 4;
  const stride = width * bytesPerPixel;
  const expectedLength = height * (stride + 1);
  if (inflated.length < expectedLength) {
    throw new Error('Truncated PNG image data');
  }

  const data = new Uint8Array(stride * height);
  let readOffset = 0;
  for (let y = 0; y < height; y++) {
    const filterType = inflated[readOffset++];
    for (let x = 0; x < stride; x++) {
      const raw = inflated[readOffset++];
      const i = y * stride + x;
      const left = x >= bytesPerPixel ? data[i - bytesPerPixel] : 0;
      const up = y > 0 ? data[i - stride] : 0;
      const upLeft = x >= bytesPerPixel && y > 0 ? data[i - stride - bytesPerPixel] : 0;
      let value: number;
      switch (filterType) {
        case 0:
          value = raw;
          break;
        case 1:
          value = raw + left;
          break;
        case 2:
          value = raw + up;
          break;
        case 3:
          value = raw + ((left + up) >> 1);
          break;
        case 4: {
          const p = left + up - upLeft;
          const pa = Math.abs(p - left);
          const pb = Math.abs(p - up);
          const pc = Math.abs(p - upLeft);
          const predictor = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
          value = raw + predictor;
          break;
        }
        default:
          throw new Error(`Unsupported PNG filter type ${filterType}`);
      }
      data[i] = value & 255;
    }
  }

  return { width, height, data };
}

/**
 * Converts the hdrpng.js RGB9_E5 PNG byte layout (R[31:23], G[22:14], B[13:5], E[4:0], stored little-endian)
 * to the native UNSIGNED_INT_5_9_9_9_REV / rgb9e5ufloat layout (E[31:27], B[26:18], G[17:9], R[8:0]).
 */
export function convertHdrpngRgb9E5ToNative(rgba: Uint8Array, pixelCount: number): Uint32Array {
  const result = new Uint32Array(pixelCount);
  for (let i = 0; i < pixelCount; i++) {
    const word = rgba[i * 4] | (rgba[i * 4 + 1] << 8) | (rgba[i * 4 + 2] << 16) | (rgba[i * 4 + 3] << 24);
    const exponent = word & 31;
    const r9 = (word >>> 23) & 511;
    const g9 = (word >>> 14) & 511;
    const b9 = (word >>> 5) & 511;
    result[i] = (exponent << 27) + (b9 << 18) + (g9 << 9) + r9;
  }
  return result;
}
