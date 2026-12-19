import {
  createDefaultContainer,
  KHR_SUPERCOMPRESSION_NONE,
  KHR_SUPERCOMPRESSION_ZSTD,
  type Supercompression,
  write,
} from 'ktx-parse';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { CompressionTextureType } from '../../foundation/definitions/CompressionTextureType';
import { RenderBackend } from '../../foundation/definitions/RenderBackend';
import { Logger } from '../../foundation/misc/Logger';
import type { Engine } from '../../foundation/system/Engine';
import { KTX2TextureLoader, ktx2SrgbCompressionTextureType } from './KTX2TextureLoader';

const KHR_DF_MODEL_UASTC = 166;
const UASTC_BLOCK_BYTE_LENGTH = 16;

/**
 * A transcoder module that records the data it is given. Like the real transcoder, `transcodeImage` fails (returns
 * no image) when the data is shorter than the blocks of the image, and otherwise returns the data as the image.
 * It also fails for the levels in `failingLevels`.
 */
function createTranscoderModule(failingLevels: number[] = []) {
  const transcoded: { level: number; width: number; height: number; byteLength: number }[] = [];
  class ImageInfo {
    numBlocksX: number;
    numBlocksY: number;
    constructor(
      _format: unknown,
      public width: number,
      public height: number,
      public level: number
    ) {
      this.numBlocksX = Math.ceil(width / 4);
      this.numBlocksY = Math.ceil(height / 4);
    }
  }
  class UastcImageTranscoder {
    transcodeImage(_target: unknown, data: Uint8Array, info: ImageInfo) {
      transcoded.push({ level: info.level, width: info.width, height: info.height, byteLength: data.byteLength });
      if (
        failingLevels.includes(info.level) ||
        data.byteLength < info.numBlocksX * info.numBlocksY * UASTC_BLOCK_BYTE_LENGTH
      ) {
        return { transcodedImage: null };
      }
      return { transcodedImage: { get_typed_memory_view: () => data, delete: () => {} } };
    }
  }
  const transcoderModule = {
    initTranscoders: () => {},
    ImageInfo,
    UastcImageTranscoder,
    BasisLzEtc1sImageTranscoder: class {},
    TextureFormat: { UASTC4x4: 'UASTC4x4', ETC1S: 'ETC1S' },
    TranscodeTarget: new Proxy({}, { get: (_, name) => name }),
  };
  return { transcoderModule, transcoded };
}

/** A 2D UASTC KTX2 file whose level `n` holds `width >> n` x `height >> n` pixels of numbered blocks. */
function createUastcKtx2(
  width: number,
  height: number,
  levelCount: number,
  supercompressionScheme: Supercompression,
  transferFunction = 1
) {
  const container = createDefaultContainer();
  container.pixelWidth = width;
  container.pixelHeight = height;
  container.supercompressionScheme = supercompressionScheme;
  container.levelCount = levelCount;
  const dfd = container.dataFormatDescriptor[0];
  dfd.colorModel = KHR_DF_MODEL_UASTC;
  dfd.transferFunction = transferFunction;
  dfd.texelBlockDimension = [3, 3, 0, 0];
  // The KTX2 specification requires bytesPlane to be 0 for supercompressed data.
  dfd.bytesPlane = [
    supercompressionScheme === KHR_SUPERCOMPRESSION_NONE ? UASTC_BLOCK_BYTE_LENGTH : 0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
  ];
  dfd.samples = [
    {
      bitOffset: 0,
      bitLength: 127,
      channelType: 0,
      samplePosition: [0, 0, 0, 0],
      sampleLower: 0,
      sampleUpper: 0xffffffff,
    },
  ];
  for (let level = 0; level < levelCount; level++) {
    const blocks = Math.ceil(Math.max(1, width >> level) / 4) * Math.ceil(Math.max(1, height >> level) / 4);
    const levelData = Uint8Array.from({ length: blocks * UASTC_BLOCK_BYTE_LENGTH }, (_, i) => (i + level) % 256);
    container.levels.push({ levelData, uncompressedByteLength: levelData.byteLength });
  }
  return write(container);
}

function createEngine({ isSrgbTextureFormatEnabled = false } = {}) {
  return {
    config: { isSrgbTextureFormatEnabled },
    engineState: { currentRenderBackend: RenderBackend.WebGPU },
    webGpuResourceRepository: {
      getWebGpuDeviceWrapper: () => ({ gpuAdapter: { features: new Set(['texture-compression-astc']) } }),
    },
  } as unknown as Engine;
}

/** A fresh loader that uses the fake transcoder and, for Zstandard, a decoder that returns its input. */
function setup({ failingLevels = [] as number[] } = {}) {
  const { transcoderModule, transcoded } = createTranscoderModule(failingLevels);
  vi.stubGlobal('MSC_TRANSCODER', () => Promise.resolve(transcoderModule));
  const statics = KTX2TextureLoader as unknown as Record<string, unknown>;
  statics.__instance = undefined;
  statics.__mscTranscoderModule = undefined;
  statics.__zstdDecoder = {
    init: () => Promise.resolve(),
    decode: (data: Uint8Array, uncompressedByteLength: number) => {
      expect(data.byteLength).toBe(uncompressedByteLength);
      return data.slice();
    },
  };
  return { loader: KTX2TextureLoader.getInstance(), transcoded };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  const statics = KTX2TextureLoader as unknown as Record<string, unknown>;
  statics.__instance = undefined;
  statics.__mscTranscoderModule = undefined;
  statics.__zstdDecoder = undefined;
});

describe('KTX2TextureLoader.transcode for UASTC', () => {
  test.each<[string, Supercompression]>([
    ['Zstandard supercompressed (bytesPlane is 0)', KHR_SUPERCOMPRESSION_ZSTD],
    ['not supercompressed', KHR_SUPERCOMPRESSION_NONE],
  ])('passes the whole blocks of every level to the transcoder when %s', async (_name, supercompressionScheme) => {
    const { loader, transcoded } = setup();

    const result = await loader.transcode(createEngine(), createUastcKtx2(20, 8, 4, supercompressionScheme));

    // 20x8 -> 5x2 blocks, 10x4 -> 3x1, 5x2 -> 2x1, 2x1 -> 1x1
    expect(transcoded).toEqual([
      { level: 0, width: 20, height: 8, byteLength: 10 * UASTC_BLOCK_BYTE_LENGTH },
      { level: 1, width: 10, height: 4, byteLength: 3 * UASTC_BLOCK_BYTE_LENGTH },
      { level: 2, width: 5, height: 2, byteLength: 2 * UASTC_BLOCK_BYTE_LENGTH },
      { level: 3, width: 2, height: 1, byteLength: 1 * UASTC_BLOCK_BYTE_LENGTH },
    ]);
    expect(result.width).toBe(20);
    expect(result.height).toBe(8);
    expect(result.mipmapData.map(({ level, width, height }) => ({ level, width, height }))).toEqual([
      { level: 0, width: 20, height: 8 },
      { level: 1, width: 10, height: 4 },
      { level: 2, width: 5, height: 2 },
      { level: 3, width: 2, height: 1 },
    ]);
    // The loader uploads the transcoded bytes as a Uint8Array view.
    const level1 = result.mipmapData[1].buffer as Uint8Array;
    expect(Array.from(level1.subarray(0, 4))).toEqual([1, 2, 3, 4]);
  });

  test('warns about a level that fails to transcode and skips it', async () => {
    const warn = vi.spyOn(Logger.default, 'warn').mockImplementation(() => {});
    const { loader } = setup({ failingLevels: [1] });

    const result = await loader.transcode(createEngine(), createUastcKtx2(20, 8, 3, KHR_SUPERCOMPRESSION_ZSTD));

    expect(result.mipmapData.map(({ level }) => level)).toEqual([0, 2]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toBe(
      'KTX2TextureLoader: failed to transcode level 1 (face 0, 10x4) of a UASTC texture to ASTC_4x4_RGBA. The level is skipped.'
    );
  });

  test('does not warn when every level transcodes', async () => {
    const warn = vi.spyOn(Logger.default, 'warn').mockImplementation(() => {});
    const { loader } = setup();

    await loader.transcode(createEngine(), createUastcKtx2(20, 8, 3, KHR_SUPERCOMPRESSION_ZSTD));

    expect(warn).not.toHaveBeenCalled();
  });
});

describe('KTX2TextureLoader.transcode color space', () => {
  test.each<[number, 'srgb' | 'linear' | undefined]>([
    [2, 'srgb'], // KHR_DF_TRANSFER_SRGB
    [1, 'linear'], // KHR_DF_TRANSFER_LINEAR
    [0, undefined], // KHR_DF_TRANSFER_UNSPECIFIED
    [7, undefined], // KHR_DF_TRANSFER_BT1886
  ])('reports the color space of the transfer function %i as %s', async (transferFunction, colorSpace) => {
    const { loader } = setup();

    const result = await loader.transcode(
      createEngine(),
      createUastcKtx2(4, 4, 1, KHR_SUPERCOMPRESSION_NONE, transferFunction)
    );

    expect(result.colorSpace).toBe(colorSpace);
  });
});

describe('KTX2TextureLoader.transcode with sRGB texture formats', () => {
  test('uploads an sRGB texture in the sRGB variant of its format when the engine enables sRGB formats', async () => {
    const { loader } = setup();

    const result = await loader.transcode(
      createEngine({ isSrgbTextureFormatEnabled: true }),
      createUastcKtx2(4, 4, 1, KHR_SUPERCOMPRESSION_NONE, 2),
      { isSrgbFormatAllowed: true }
    );

    expect(result.compressionTextureType).toBe(CompressionTextureType.ASTC_SRGB_4x4);
    expect(result.isSrgbFormat).toBe(true);
  });

  test.each<[string, number, boolean, boolean]>([
    ['a linear texture', 1, true, true],
    ['an sRGB texture when the engine does not enable sRGB formats', 2, false, true],
    ['an sRGB texture when the caller does not allow sRGB formats', 2, true, false],
  ])('keeps the format of %s', async (_name, transferFunction, isSrgbTextureFormatEnabled, isSrgbFormatAllowed) => {
    const { loader } = setup();

    const result = await loader.transcode(
      createEngine({ isSrgbTextureFormatEnabled }),
      createUastcKtx2(4, 4, 1, KHR_SUPERCOMPRESSION_NONE, transferFunction),
      { isSrgbFormatAllowed }
    );

    expect(result.compressionTextureType).toBe(CompressionTextureType.ASTC_RGBA_4x4);
    expect(result.isSrgbFormat).toBe(false);
  });
});

describe('ktx2SrgbCompressionTextureType', () => {
  test.each([
    [CompressionTextureType.ASTC_RGBA_4x4, CompressionTextureType.ASTC_SRGB_4x4],
    [CompressionTextureType.BPTC_RGBA, CompressionTextureType.BPTC_SRGB_ALPHA],
    [CompressionTextureType.S3TC_RGBA_DXT5, CompressionTextureType.S3TC_SRGB_ALPHA_DXT5],
    [CompressionTextureType.S3TC_RGB_DXT1, CompressionTextureType.S3TC_SRGB_DXT1],
    [CompressionTextureType.ETC2_RGBA8_EAC, CompressionTextureType.ETC2_SRGB8_ALPHA8_EAC],
    [CompressionTextureType.ETC2_RGB8, CompressionTextureType.ETC2_SRGB8],
  ])('maps %s to its sRGB variant', (type, variant) => {
    expect(ktx2SrgbCompressionTextureType(type, true)).toBe(variant);
    expect(variant.webgpu?.endsWith('-srgb')).toBe(true);
  });

  test('needs the sRGB S3TC extension for the S3TC formats only', () => {
    expect(ktx2SrgbCompressionTextureType(CompressionTextureType.S3TC_RGBA_DXT5, false)).toBeUndefined();
    expect(ktx2SrgbCompressionTextureType(CompressionTextureType.S3TC_RGB_DXT1, false)).toBeUndefined();
    expect(ktx2SrgbCompressionTextureType(CompressionTextureType.BPTC_RGBA, false)).toBe(
      CompressionTextureType.BPTC_SRGB_ALPHA
    );
  });

  test.each([
    CompressionTextureType.PVRTC_RGBA_4BPPV1,
    CompressionTextureType.ETC1_RGB,
    CompressionTextureType.RGBA8_EXT,
  ])('keeps %s, which has no sRGB variant', type => {
    expect(ktx2SrgbCompressionTextureType(type, true)).toBeUndefined();
  });
});
