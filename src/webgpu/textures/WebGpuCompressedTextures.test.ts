import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { BasisCompressionType } from '../../foundation/definitions/BasisCompressionType';
import { CompressionTextureType } from '../../foundation/definitions/CompressionTextureType';
import type { TextureData } from '../../foundation/renderer/CGAPIResourceRepository';
import type { BasisFile } from '../../types/BasisTexture';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import { WebGpuCompressedTextures } from './WebGpuCompressedTextures';

const GPU_TEXTURE_USAGE = { COPY_SRC: 1, COPY_DST: 2, TEXTURE_BINDING: 4, STORAGE_BINDING: 8, RENDER_ATTACHMENT: 16 };

type Call = [string, ...any[]];

function setup({ features = [] as string[] } = {}) {
  const calls: Call[] = [];
  const registered: any[] = [];
  let resolveSubmittedWork: (() => void) | undefined;
  const device = {
    createTexture: (desc: any) => {
      calls.push(['createTexture', desc]);
      return { id: 'texture', desc };
    },
    queue: {
      writeTexture: (destination: any, data: Uint8Array, layout: any, size: any) =>
        // Copy the data, so that later changes to the source cannot affect the assertions.
        calls.push(['writeTexture', destination, Uint8Array.from(data), layout, size, data]),
      onSubmittedWorkDone: () => {
        calls.push(['onSubmittedWorkDone']);
        return new Promise<void>(resolve => {
          resolveSubmittedWork = resolve;
        });
      },
    },
  };
  const compressedTextures = new WebGpuCompressedTextures({
    getDeviceWrapper: () =>
      ({ gpuDevice: device, gpuAdapter: { features: new Set(features) } }) as unknown as WebGpuDeviceWrapper,
    registerResource: obj => {
      registered.push(obj);
      return 40 + registered.length;
    },
  });
  return {
    compressedTextures,
    calls,
    registered,
    finishSubmittedWork: () => resolveSubmittedWork!(),
  };
}

const writes = (calls: Call[]) => calls.filter(call => call[0] === 'writeTexture');

/** Bytes `start, start + 1, ...` (mod 256). */
function bytes(length: number, start = 1) {
  return Uint8Array.from({ length }, (_, i) => (start + i) % 256);
}

/** The expected padded upload: each source row of `rowBytes` bytes placed at a `bytesPerRow` stride. */
function padded(source: Uint8Array, rowBytes: number, rows: number, bytesPerRow: number) {
  const result = new Uint8Array(bytesPerRow * rows);
  for (let row = 0; row < rows; row++) {
    const start = row * rowBytes;
    if (start < source.length) {
      result.set(source.subarray(start, Math.min(start + rowBytes, source.length)), row * bytesPerRow);
    }
  }
  return result;
}

beforeEach(() => {
  vi.stubGlobal('GPUTextureUsage', GPU_TEXTURE_USAGE);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('WebGpuCompressedTextures.createCompressedTexture', () => {
  test('creates a texture rounded up to whole blocks and uploads every level with 256-byte rows', async () => {
    const { compressedTextures, calls, registered, finishSubmittedWork } = setup();
    // ASTC 4x4: 16 bytes per 4x4 block. 70x9 -> 18x3 blocks (288 bytes per row), 35x4 -> 9x1 blocks.
    const level0 = bytes(288 * 3);
    const level1 = bytes(144, 7);
    const textureDataArray: TextureData[] = [
      { level: 0, width: 70, height: 9, buffer: level0 },
      { level: 1, width: 35, height: 4, buffer: level1 },
    ];

    const promise = compressedTextures.createCompressedTexture(textureDataArray, CompressionTextureType.ASTC_RGBA_4x4);

    expect(calls[0]).toEqual([
      'createTexture',
      { size: [72, 12, 1], format: 'astc-4x4-unorm', mipLevelCount: 2, usage: 4 | 2 },
    ]);
    const [first, second] = writes(calls);
    expect(first[1]).toEqual({ texture: { id: 'texture', desc: calls[0][1] }, mipLevel: 0 });
    expect(first[3]).toEqual({ offset: 0, bytesPerRow: 512, rowsPerImage: 3 });
    expect(first[4]).toEqual({ width: 72, height: 12 });
    expect(Array.from(first[2])).toEqual(Array.from(padded(level0, 288, 3, 512)));
    expect(second[1].mipLevel).toBe(1);
    expect(second[3]).toEqual({ offset: 0, bytesPerRow: 256, rowsPerImage: 1 });
    expect(second[4]).toEqual({ width: 36, height: 4 });
    expect(Array.from(second[2])).toEqual(Array.from(padded(level1, 144, 1, 256)));

    // The texture is registered only after the uploads have been processed.
    expect(registered).toEqual([]);
    finishSubmittedWork();
    expect(await promise).toBe(41);
    expect(registered.map(texture => texture.id)).toEqual(['texture']);
  });

  test('uploads the source data itself when the rows are already aligned and complete', async () => {
    const { compressedTextures, calls, finishSubmittedWork } = setup();
    // 64x8 ASTC 4x4: 16 blocks of 16 bytes = 256 bytes per row, 2 rows.
    const level0 = bytes(512);

    const promise = compressedTextures.createCompressedTexture(
      [{ level: 0, width: 64, height: 8, buffer: level0 }],
      CompressionTextureType.ASTC_RGBA_4x4
    );
    finishSubmittedWork();
    await promise;

    expect(writes(calls)[0][5]).toBe(level0);
    expect(writes(calls)[0][3]).toEqual({ offset: 0, bytesPerRow: 256, rowsPerImage: 2 });
  });

  test('reads non-Uint8Array level data through its byte view', async () => {
    const { compressedTextures, calls, finishSubmittedWork } = setup();
    // 8x4 ETC2 RGBA8: 2 blocks of 16 bytes = 32 bytes per row; a Uint32Array view with a byte offset.
    const backing = bytes(40);
    const view = new Uint32Array(backing.buffer, 8, 8);

    const promise = compressedTextures.createCompressedTexture(
      [{ level: 0, width: 8, height: 4, buffer: view }],
      CompressionTextureType.ETC2_RGBA8_EAC
    );
    finishSubmittedWork();
    await promise;

    expect(calls[0][1].format).toBe('etc2-rgba8unorm');
    expect(Array.from(writes(calls)[0][2])).toEqual(Array.from(padded(backing.subarray(8), 32, 1, 256)));
  });

  test('zero-fills the rows that the level data does not cover', async () => {
    const { compressedTextures, calls, finishSubmittedWork } = setup();
    // 64x12 ASTC 4x4: 3 rows of 256 bytes, but only 1.5 rows of data.
    const level0 = bytes(384);

    const promise = compressedTextures.createCompressedTexture(
      [{ level: 0, width: 64, height: 12, buffer: level0 }],
      CompressionTextureType.ASTC_RGBA_4x4
    );
    finishSubmittedWork();
    await promise;

    // Only whole rows are copied; the partial second row stays zero.
    const expected = new Uint8Array(768);
    expected.set(level0.subarray(0, 256));
    expect(Array.from(writes(calls)[0][2])).toEqual(Array.from(expected));
  });

  test('uses one block for levels smaller than a block', async () => {
    const { compressedTextures, calls, finishSubmittedWork } = setup();

    const promise = compressedTextures.createCompressedTexture(
      [
        { level: 0, width: 8, height: 8, buffer: bytes(64) },
        { level: 1, width: 4, height: 4, buffer: bytes(16) },
        { level: 2, width: 2, height: 2, buffer: bytes(16, 9) },
        { level: 3, width: 1, height: 1, buffer: bytes(16, 3) },
      ],
      CompressionTextureType.ETC2_RGB8
    );
    finishSubmittedWork();
    await promise;

    // ETC2 RGB8 has 8-byte blocks.
    expect(writes(calls).map(call => [call[1].mipLevel, call[3].bytesPerRow, call[3].rowsPerImage, call[4]])).toEqual([
      [0, 256, 2, { width: 8, height: 8 }],
      [1, 256, 1, { width: 4, height: 4 }],
      [2, 256, 1, { width: 4, height: 4 }],
      [3, 256, 1, { width: 4, height: 4 }],
    ]);
    expect(Array.from(writes(calls)[2][2].subarray(0, 10))).toEqual([9, 10, 11, 12, 13, 14, 15, 16, 0, 0]);
  });

  test('counts blocks per axis for non-square blocks', async () => {
    const { compressedTextures, calls, finishSubmittedWork } = setup();
    // A hypothetical 8x4 block of 16 bytes: 20x10 -> 3x3 blocks.
    const compressionType = {
      webgpu: 'astc-8x4-unorm',
      blockInfo: { byteSize: 16, width: 8, height: 4 },
    } as unknown as typeof CompressionTextureType.ASTC_RGBA_4x4;

    const promise = compressedTextures.createCompressedTexture(
      [{ level: 0, width: 20, height: 10, buffer: bytes(144) }],
      compressionType
    );
    finishSubmittedWork();
    await promise;

    expect(calls[0][1].size).toEqual([24, 12, 1]);
    expect(writes(calls)[0][3]).toEqual({ offset: 0, bytesPerRow: 256, rowsPerImage: 3 });
    expect(writes(calls)[0][4]).toEqual({ width: 24, height: 12 });
  });
});

describe('WebGpuCompressedTextures.createCompressedTextureFromBasis', () => {
  function createBasisFile(sizes: [number, number][]) {
    const transcoded: [number, number, number][] = [];
    const basisFile = {
      getNumLevels: (imageIndex: number) => {
        expect(imageIndex).toBe(0);
        return sizes.length;
      },
      getImageWidth: (_imageIndex: number, level: number) => sizes[level][0],
      getImageHeight: (_imageIndex: number, level: number) => sizes[level][1],
      getImageTranscodedSizeInBytes: (_imageIndex: number, level: number, _format: number) =>
        Math.ceil(sizes[level][0] / 4) * Math.ceil(sizes[level][1] / 4) * 16,
      transcodeImage: (dst: Uint8Array, imageIndex: number, level: number, format: number) => {
        transcoded.push([imageIndex, level, format]);
        for (let i = 0; i < dst.length; i++) {
          dst[i] = (level * 50 + i) % 256;
        }
        return true;
      },
    } as unknown as BasisFile;
    return { basisFile, transcoded };
  }

  test.each([
    [['texture-compression-bc', 'texture-compression-etc2', 'texture-compression-astc'], 'bc3-rgba-unorm', 'BC3'],
    [['texture-compression-etc2', 'texture-compression-astc'], 'etc2-rgba8unorm', 'ETC2'],
    [['texture-compression-astc'], 'astc-4x4-unorm', 'ASTC'],
  ] as const)('with %j, transcodes to %s', (features, format, basisType) => {
    const { compressedTextures, calls } = setup({ features: [...features] });
    const { basisFile, transcoded } = createBasisFile([[8, 8]]);

    compressedTextures.createCompressedTextureFromBasis(basisFile);

    expect(calls[0][1].format).toBe(format);
    expect(transcoded).toEqual([[0, 0, BasisCompressionType[basisType].index]]);
  });

  test('throws when the adapter supports no block compression', () => {
    const { compressedTextures, calls } = setup();
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(() => compressedTextures.createCompressedTextureFromBasis(createBasisFile([[8, 8]]).basisFile)).toThrow(
      'No supported compression format found'
    );
    expect(calls).toEqual([]);
  });

  test('uploads every transcoded level with 256-byte rows and registers the texture', () => {
    const { compressedTextures, calls, registered } = setup({ features: ['texture-compression-bc'] });
    const { basisFile, transcoded } = createBasisFile([
      [72, 12],
      [36, 6],
      [1, 1],
    ]);

    const handle = compressedTextures.createCompressedTextureFromBasis(basisFile);

    expect(calls[0]).toEqual([
      'createTexture',
      { size: [72, 12, 1], format: 'bc3-rgba-unorm', mipLevelCount: 3, usage: 4 | 2 },
    ]);
    expect(transcoded.map(([, level]) => level)).toEqual([0, 1, 2]);
    expect(writes(calls).map(call => [call[1].mipLevel, call[3].bytesPerRow, call[3].rowsPerImage, call[4]])).toEqual([
      [0, 512, 3, { width: 72, height: 12 }],
      [1, 256, 2, { width: 36, height: 8 }],
      [2, 256, 1, { width: 4, height: 4 }],
    ]);
    const level1 = Uint8Array.from({ length: 9 * 2 * 16 }, (_, i) => (50 + i) % 256);
    expect(Array.from(writes(calls)[1][2])).toEqual(Array.from(padded(level1, 144, 2, 256)));
    expect(handle).toBe(41);
    expect(registered.map(texture => texture.id)).toEqual(['texture']);
  });
});
