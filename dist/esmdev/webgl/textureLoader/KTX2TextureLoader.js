// src/webgl/textureLoader/KTX2TextureLoader.ts
import {
  KHR_DF_MODEL_UASTC,
  KHR_DF_TRANSFER_LINEAR,
  KHR_DF_TRANSFER_SRGB,
  KHR_SUPERCOMPRESSION_BASISLZ,
  KHR_SUPERCOMPRESSION_ZSTD,
  read
} from "../../_deps/ktx-parse.js";
import { ZSTDDecoder } from "../../_deps/zstddec.js";
import {
  CompressionTextureType
} from "../../foundation/definitions/CompressionTextureType.js";
import { RenderBackend } from "../../foundation/definitions/RenderBackend.js";
import { Logger } from "../../foundation/misc/Logger.js";
var KTX2ChannelETC1S = {
  RGB: 0,
  RRR: 3,
  GGG: 4,
  AAA: 15
};
var KTX2ChannelUASTC = {
  RGB: 0,
  RGBA: 3,
  RRR: 4,
  RRRG: 5
};
var CompressedTextureFormat = {
  ETC1S: 0,
  UASTC4x4: 1
};
function colorSpaceOfKtx2TransferFunction(transferFunction) {
  if (transferFunction === KHR_DF_TRANSFER_SRGB) {
    return "srgb";
  }
  if (transferFunction === KHR_DF_TRANSFER_LINEAR) {
    return "linear";
  }
  return void 0;
}
function ktx2SrgbCompressionTextureType(type, isS3tcSrgbAvailable) {
  const variant = CompressionTextureType.getSrgbVariant(type);
  const isS3tc = variant === CompressionTextureType.S3TC_SRGB_DXT1 || variant === CompressionTextureType.S3TC_SRGB_ALPHA_DXT5;
  if (isS3tc && !isS3tcSrgbAvailable) {
    return void 0;
  }
  return variant;
}
var UASTC_BLOCK_BYTE_LENGTH = 16;
var TranscodeTarget = {
  ETC1_RGB: "ETC1_RGB",
  BC1_RGB: "BC1_RGB",
  BC4_R: "BC4_R",
  BC5_RG: "BC5_RG",
  BC3_RGBA: "BC3_RGBA",
  PVRTC1_4_RGB: "PVRTC1_4_RGB",
  PVRTC1_4_RGBA: "PVRTC1_4_RGBA",
  BC7_RGBA: "BC7_RGBA",
  BC7_M6_RGB: "BC7_M6_RGB",
  BC7_M5_RGBA: "BC7_M5_RGBA",
  ETC2_RGBA: "ETC2_RGBA",
  ASTC_4x4_RGBA: "ASTC_4x4_RGBA",
  RGBA32: "RGBA32",
  RGB565: "RGB565",
  BGR565: "BGR565",
  RGBA4444: "RGBA4444",
  PVRTC2_4_RGB: "PVRTC2_4_RGB",
  PVRTC2_4_RGBA: "PVRTC2_4_RGBA",
  EAC_R11: "EAC_R11",
  EAC_RG11: "EAC_RG11"
};
var KTX2TextureLoader = class _KTX2TextureLoader {
  /**
   * Creates a new KTX2TextureLoader instance.
   *
   * Initializes the MSC transcoder module required for texture transcoding.
   * Logs an error if the MSC_TRANSCODER function is not available.
   */
  constructor() {
    if (typeof MSC_TRANSCODER === "undefined") {
      Logger.default.error("Failed to call MSC_TRANSCODER() function. Please check to import msc_basis_transcoder.js.");
    }
    this.wG = this.zG();
  }
  /**
   * Gets the singleton instance of KTX2TextureLoader.
   *
   * @returns The singleton KTX2TextureLoader instance
   */
  static getInstance() {
    if (!this.bj) {
      this.bj = new _KTX2TextureLoader();
    }
    return this.bj;
  }
  /**
   * Transcodes a KTX2 texture from the provided byte array.
   *
   * This method parses the KTX2 container, validates its format constraints,
   * and transcodes the texture data to a format suitable for the current GPU.
   *
   * @param uint8Array - The KTX2 texture data as a Uint8Array
   * @param options - Transcoding options
   * @param options.isSrgbFormatAllowed - Whether sRGB data may be uploaded in an sRGB format; false keeps the format
   *   the sampler returns the encoded values from
   * @returns A promise that resolves to the transcoded texture data
   * @throws Error if the texture format is not supported (3D textures, array textures, or cube textures)
   *
   * @example
   * ```typescript
   * const ktx2Data = new Uint8Array(buffer);
   * const textureData = await loader.transcode(ktx2Data);
   * ```
   */
  transcode(engine, uint8Array, { isSrgbFormatAllowed = false } = {}) {
    const ktx2Container = this.AG(uint8Array);
    if (ktx2Container.pixelDepth > 0) {
      throw new Error("Only 2D textures are currently supported");
    }
    if (ktx2Container.layerCount > 1) {
      throw new Error("Array textures are not currently supported");
    }
    if (ktx2Container.faceCount > 1) {
      throw new Error("Cube textures are not currently supported");
    }
    if (ktx2Container.supercompressionScheme === KHR_SUPERCOMPRESSION_ZSTD) {
      if (_KTX2TextureLoader.uG == null) {
        _KTX2TextureLoader.uG = new ZSTDDecoder();
      }
      return _KTX2TextureLoader.uG.init().then(() => {
        return this.wG.then(() => {
          return this.yG(engine, ktx2Container, isSrgbFormatAllowed);
        });
      });
    }
    return this.wG.then(() => {
      return this.yG(engine, ktx2Container, isSrgbFormatAllowed);
    });
  }
  /**
   * Loads and initializes the MSC (Basis Universal) transcoder module.
   *
   * This method ensures the transcoder is loaded only once and initializes
   * the transcoder functions required for texture decompression.
   *
   * @returns A promise that resolves when the transcoder is ready
   * @private
   */
  zG() {
    return new Promise((resolve) => {
      if (_KTX2TextureLoader.vG) {
        resolve();
      }
      MSC_TRANSCODER().then((transcoderModule) => {
        transcoderModule.initTranscoders();
        _KTX2TextureLoader.vG = transcoderModule;
        resolve();
      });
    });
  }
  /**
   * Determines the optimal transcoding parameters for WebGL contexts.
   *
   * Analyzes available WebGL extensions to select the best compression format
   * and transcoding target based on GPU capabilities. Prioritizes formats in
   * order of quality: ASTC > BPTC > S3TC > PVRTC > ETC2 > ETC1 > RGBA32.
   *
   * @param hasAlpha - Whether the texture contains alpha channel data
   * @returns An object containing the transcoding target string and compression type
   * @private
   */
  BG(engine, hasAlpha) {
    const webGLResourceRepository = engine.webglResourceRepository;
    const glw = webGLResourceRepository.currentWebGLContextWrapper;
    const astc = glw.webgl2ExtCTAstc || glw.webgl1ExtCTAstc;
    const bptc = glw.webgl2ExtCTBptc || glw.webgl1ExtCTBptc;
    const s3tc = glw.webgl2ExtCTS3tc || glw.webgl1ExtCTS3tc;
    const pvrtc = glw.webgl2ExtCTPvrtc || glw.webgl1ExtCTPvrtc;
    const etc2 = glw.webgl2ExtCTEtc || glw.webgl1ExtCTEtc;
    const etc1 = glw.webgl2ExtCTEtc1 || glw.webgl1ExtCTEtc1;
    let transcodeTargetStr;
    let compressionTextureType;
    if (astc) {
      transcodeTargetStr = TranscodeTarget.ASTC_4x4_RGBA;
      compressionTextureType = CompressionTextureType.ASTC_RGBA_4x4;
    } else if (bptc) {
      transcodeTargetStr = TranscodeTarget.BC7_RGBA;
      compressionTextureType = CompressionTextureType.BPTC_RGBA;
    } else if (s3tc) {
      if (hasAlpha) {
        transcodeTargetStr = TranscodeTarget.BC3_RGBA;
        compressionTextureType = CompressionTextureType.S3TC_RGBA_DXT5;
      } else {
        transcodeTargetStr = TranscodeTarget.BC1_RGB;
        compressionTextureType = CompressionTextureType.S3TC_RGB_DXT1;
      }
    } else if (pvrtc) {
      if (hasAlpha) {
        transcodeTargetStr = TranscodeTarget.PVRTC1_4_RGBA;
        compressionTextureType = CompressionTextureType.PVRTC_RGBA_4BPPV1;
      } else {
        transcodeTargetStr = TranscodeTarget.PVRTC1_4_RGB;
        compressionTextureType = CompressionTextureType.PVRTC_RGB_4BPPV1;
      }
    } else if (etc2) {
      if (hasAlpha) {
        transcodeTargetStr = TranscodeTarget.ETC2_RGBA;
        compressionTextureType = CompressionTextureType.ETC2_RGBA8_EAC;
      } else {
        transcodeTargetStr = TranscodeTarget.ETC1_RGB;
        compressionTextureType = CompressionTextureType.ETC2_RGB8;
      }
    } else if (etc1) {
      transcodeTargetStr = TranscodeTarget.ETC1_RGB;
      compressionTextureType = CompressionTextureType.ETC1_RGB;
    } else {
      transcodeTargetStr = TranscodeTarget.RGBA32;
      compressionTextureType = CompressionTextureType.RGBA8_EXT;
    }
    return { transcodeTargetStr, compressionTextureType };
  }
  /**
   * Determines the optimal transcoding parameters for WebGPU contexts.
   *
   * Analyzes available WebGPU texture compression features to select the best
   * compression format and transcoding target. Prioritizes formats in order
   * of quality: ASTC > BC (S3TC) > ETC2 > RGBA32.
   *
   * @param hasAlpha - Whether the texture contains alpha channel data
   * @returns An object containing the transcoding target string and compression type
   * @private
   */
  CG(engine, hasAlpha) {
    const webGpuResourceRepository = engine.webGpuResourceRepository;
    const adapter = webGpuResourceRepository.getWebGpuDeviceWrapper().gpuAdapter;
    const astc = adapter.features.has("texture-compression-astc");
    const s3tc = adapter.features.has("texture-compression-bc");
    const etc2 = adapter.features.has("texture-compression-etc2");
    let transcodeTargetStr;
    let compressionTextureType;
    if (astc) {
      transcodeTargetStr = TranscodeTarget.ASTC_4x4_RGBA;
      compressionTextureType = CompressionTextureType.ASTC_RGBA_4x4;
    } else if (s3tc) {
      if (hasAlpha) {
        transcodeTargetStr = TranscodeTarget.BC3_RGBA;
        compressionTextureType = CompressionTextureType.S3TC_RGBA_DXT5;
      } else {
        transcodeTargetStr = TranscodeTarget.BC1_RGB;
        compressionTextureType = CompressionTextureType.S3TC_RGB_DXT1;
      }
    } else if (etc2) {
      if (hasAlpha) {
        transcodeTargetStr = TranscodeTarget.ETC2_RGBA;
        compressionTextureType = CompressionTextureType.ETC2_RGBA8_EAC;
      } else {
        transcodeTargetStr = TranscodeTarget.ETC1_RGB;
        compressionTextureType = CompressionTextureType.ETC2_RGB8;
      }
    } else {
      transcodeTargetStr = TranscodeTarget.RGBA32;
      compressionTextureType = CompressionTextureType.RGBA8_EXT;
    }
    return { transcodeTargetStr, compressionTextureType };
  }
  /**
   * Parses a KTX2 container from the provided byte array.
   *
   * Uses the ktx-parse library to read and validate the KTX2 file format.
   * The parser automatically detects invalid identifiers and throws errors
   * for malformed files.
   *
   * @param uint8Array - The raw KTX2 file data
   * @returns The parsed KTX2 container with all metadata and texture data
   * @private
   */
  AG(uint8Array) {
    return read(uint8Array);
  }
  /**
   * Transcodes the texture data from the KTX2 container to the target format.
   *
   * This method handles the core transcoding logic, including:
   * - Determining the source compression format (ETC1S or UASTC4x4)
   * - Selecting the appropriate transcoder and target format
   * - Processing all mipmap levels
   * - Handling ZSTD decompression if needed
   * - Managing Basis Universal palette and table data for ETC1S
   *
   * @param ktx2Container - The parsed KTX2 container
   * @param isSrgbFormatAllowed - Whether sRGB data may be uploaded in an sRGB format
   * @returns The transcoded texture data with all mipmap levels
   * @private
   */
  yG(engine, ktx2Container, isSrgbFormatAllowed) {
    var _a, _b;
    const width = ktx2Container.pixelWidth;
    const height = ktx2Container.pixelHeight;
    const faceCount = ktx2Container.faceCount;
    const imageDescs = (_a = ktx2Container.globalData) == null ? void 0 : _a.imageDescs;
    const dfd = ktx2Container.dataFormatDescriptor[0];
    const compressedTextureFormat = dfd.colorModel === KHR_DF_MODEL_UASTC ? CompressedTextureFormat.UASTC4x4 : CompressedTextureFormat.ETC1S;
    const hasAlpha = this.DG(dfd, compressedTextureFormat);
    const isVideo = false;
    const transcoderModule = _KTX2TextureLoader.vG;
    const transcoder = compressedTextureFormat === CompressedTextureFormat.UASTC4x4 ? new transcoderModule.UastcImageTranscoder() : new transcoderModule.BasisLzEtc1sImageTranscoder();
    const textureFormat = compressedTextureFormat === CompressedTextureFormat.UASTC4x4 ? transcoderModule.TextureFormat.UASTC4x4 : transcoderModule.TextureFormat.ETC1S;
    const { transcodeTargetStr, compressionTextureType } = engine.engineState.currentRenderBackend === RenderBackend.WebGPU ? this.CG(engine, hasAlpha) : this.BG(engine, hasAlpha);
    const transcodeTarget = transcoderModule.TranscodeTarget[transcodeTargetStr];
    const colorSpace = colorSpaceOfKtx2TransferFunction(dfd.transferFunction);
    const srgbCompressionTextureType = colorSpace === "srgb" && isSrgbFormatAllowed ? ktx2SrgbCompressionTextureType(
      compressionTextureType,
      engine.engineState.currentRenderBackend === RenderBackend.WebGPU || ((_b = engine.webglResourceRepository.currentWebGLContextWrapper) == null ? void 0 : _b.webgl2ExtCTS3tcSrgb) != null
    ) : void 0;
    const mipmapData = [];
    const transcodedData = {
      width,
      height,
      compressionTextureType: srgbCompressionTextureType != null ? srgbCompressionTextureType : compressionTextureType,
      mipmapData,
      needGammaCorrection: dfd.transferFunction !== KHR_DF_TRANSFER_SRGB,
      colorSpace,
      /** Whether the data is uploaded in an sRGB format, which the sampler decodes. */
      isSrgbFormat: srgbCompressionTextureType != null
    };
    for (let level = 0; level < ktx2Container.levels.length; level++) {
      const levelWidth = Math.max(1, width >> level);
      const levelHeight = Math.max(1, height >> level);
      const imageInfo = new transcoderModule.ImageInfo(textureFormat, levelWidth, levelHeight, level);
      let levelBuffer = ktx2Container.levels[level].levelData;
      const levelUncompressedByteLength = ktx2Container.levels[level].uncompressedByteLength;
      const levelBufferByteLength = imageInfo.numBlocksX * imageInfo.numBlocksY * UASTC_BLOCK_BYTE_LENGTH;
      if (ktx2Container.supercompressionScheme === KHR_SUPERCOMPRESSION_ZSTD) {
        levelBuffer = new Uint8Array(
          _KTX2TextureLoader.uG.decode(
            new Uint8Array(levelBuffer.buffer, levelBuffer.byteOffset, levelBuffer.byteLength),
            levelUncompressedByteLength
          )
        );
      }
      let faceBufferByteOffset = 0;
      const firstImageDescIndexInLevel = level * Math.max(ktx2Container.layerCount, 1) * faceCount * Math.max(ktx2Container.pixelDepth, 1);
      for (let faceIndex = 0; faceIndex < faceCount; faceIndex++) {
        let imageDesc = null;
        let faceBuffer;
        if (ktx2Container.supercompressionScheme === KHR_SUPERCOMPRESSION_BASISLZ) {
          imageDesc = imageDescs == null ? void 0 : imageDescs[firstImageDescIndexInLevel + faceIndex];
          faceBuffer = new Uint8Array(
            levelBuffer.buffer,
            levelBuffer.byteOffset + imageDesc.rgbSliceByteOffset,
            imageDesc.rgbSliceByteLength + imageDesc.alphaSliceByteLength
          );
        } else {
          faceBuffer = new Uint8Array(
            levelBuffer.buffer,
            levelBuffer.byteOffset + faceBufferByteOffset,
            levelBufferByteLength
          );
          faceBufferByteOffset += levelBufferByteLength;
        }
        let result;
        if (compressedTextureFormat === CompressedTextureFormat.UASTC4x4) {
          imageInfo.flags = 0;
          imageInfo.rgbByteOffset = 0;
          imageInfo.rgbByteLength = levelUncompressedByteLength;
          imageInfo.alphaByteOffset = 0;
          imageInfo.alphaByteLength = 0;
          result = transcoder.transcodeImage(
            transcodeTarget,
            faceBuffer,
            imageInfo,
            0,
            hasAlpha,
            isVideo
          );
        } else {
          const sgd = ktx2Container.globalData;
          const basisTranscoder = transcoder;
          basisTranscoder.decodePalettes(sgd.endpointCount, sgd.endpointsData, sgd.selectorCount, sgd.selectorsData);
          basisTranscoder.decodeTables(sgd.tablesData);
          imageInfo.flags = imageDesc.imageFlags;
          imageInfo.rgbByteOffset = 0;
          imageInfo.rgbByteLength = imageDesc.rgbSliceByteLength;
          imageInfo.alphaByteOffset = imageDesc.alphaSliceByteOffset > 0 ? imageDesc.rgbSliceByteLength : 0;
          imageInfo.alphaByteLength = imageDesc.alphaSliceByteLength;
          result = basisTranscoder.transcodeImage(transcodeTarget, faceBuffer, imageInfo, 0, isVideo);
        }
        if ((result == null ? void 0 : result.transcodedImage) != null) {
          const transcodedTextureBuffer = result.transcodedImage.get_typed_memory_view().slice();
          result.transcodedImage.delete();
          const mipmap = {
            level,
            width: levelWidth,
            height: levelHeight,
            buffer: transcodedTextureBuffer
          };
          mipmapData.push(mipmap);
        } else {
          const formatName = compressedTextureFormat === CompressedTextureFormat.UASTC4x4 ? "UASTC" : "ETC1S";
          Logger.default.warn(
            `KTX2TextureLoader: failed to transcode level ${level} (face ${faceIndex}, ${levelWidth}x${levelHeight}) of a ${formatName} texture to ${transcodeTargetStr}. The level is skipped.`
          );
        }
      }
    }
    return transcodedData;
  }
  /**
   * Determines whether the texture contains alpha channel data.
   *
   * For UASTC4x4 format, checks if the channel ID indicates RGBA data.
   * For ETC1S format, checks if any sample contains alpha channel information.
   *
   * @param dfd - The data format descriptor from the KTX2 container
   * @param compressedTextureFormat - The compression format (ETC1S or UASTC4x4)
   * @returns True if the texture has alpha channel data, false otherwise
   * @private
   */
  DG(dfd, compressedTextureFormat) {
    if (compressedTextureFormat === CompressedTextureFormat.UASTC4x4) {
      return _KTX2TextureLoader.xG(dfd.samples[0]) === KTX2ChannelUASTC.RGBA;
    }
    return dfd.samples.length === 2 && (_KTX2TextureLoader.xG(dfd.samples[0]) === KTX2ChannelETC1S.AAA || _KTX2TextureLoader.xG(dfd.samples[1]) === KTX2ChannelETC1S.AAA);
  }
  /**
   * Returns the KHR_DF channel ID of a DFD sample.
   *
   * ktx-parse v2 renamed the former `channelID` property to `channelType`.
   * The property is read in a version tolerant way so that both ktx-parse
   * generations keep working for consumers that supply custom DFD samples.
   *
   * @param sample - A basic format sample of the data format descriptor
   * @returns The numeric KHR_DF channel ID
   * @private
   */
  static xG(sample) {
    var _a, _b;
    const versionTolerantSample = sample;
    return (_b = (_a = versionTolerantSample.channelType) != null ? _a : versionTolerantSample.channelID) != null ? _b : 0;
  }
};
export {
  KTX2TextureLoader,
  colorSpaceOfKtx2TransferFunction,
  ktx2SrgbCompressionTextureType
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdsL3RleHR1cmVMb2FkZXIvS1RYMlRleHR1cmVMb2FkZXIudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7XG4gIEtIUl9ERl9NT0RFTF9VQVNUQyxcbiAgS0hSX0RGX1RSQU5TRkVSX0xJTkVBUixcbiAgS0hSX0RGX1RSQU5TRkVSX1NSR0IsXG4gIEtIUl9TVVBFUkNPTVBSRVNTSU9OX0JBU0lTTFosXG4gIEtIUl9TVVBFUkNPTVBSRVNTSU9OX1pTVEQsXG4gIHR5cGUgS1RYMkJhc2ljRm9ybWF0U2FtcGxlLFxuICB0eXBlIEtUWDJDb250YWluZXIsXG4gIHR5cGUgS1RYMkRhdGFGb3JtYXREZXNjcmlwdG9yQmFzaWNGb3JtYXQsXG4gIHR5cGUgS1RYMkdsb2JhbERhdGFCYXNpc0xaLFxuICByZWFkLFxufSBmcm9tICdrdHgtcGFyc2UnO1xuaW1wb3J0IHsgWlNURERlY29kZXIgfSBmcm9tICd6c3RkZGVjJztcbmltcG9ydCB7XG4gIENvbXByZXNzaW9uVGV4dHVyZVR5cGUsXG4gIHR5cGUgQ29tcHJlc3Npb25UZXh0dXJlVHlwZUVudW0sXG59IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvQ29tcHJlc3Npb25UZXh0dXJlVHlwZSc7XG5pbXBvcnQgeyBSZW5kZXJCYWNrZW5kIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9SZW5kZXJCYWNrZW5kJztcbmltcG9ydCB0eXBlIHsgVGV4dHVyZUNvbG9yU3BhY2UgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1RleHR1cmVDb2xvclNwYWNlJztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vbWlzYy9Mb2dnZXInO1xuaW1wb3J0IHR5cGUgeyBUZXh0dXJlRGF0YSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnknO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHR5cGUge1xuICBCYXNpc0x6RXRjMXNJbWFnZVRyYW5zY29kZXIsXG4gIE1TQ19UUkFOU0NPREVSX1RZUEUsXG4gIE1zY1RyYW5zY29kZXJNb2R1bGUsXG4gIFRyYW5zY29kZWRJbWFnZSxcbiAgVWFzdGNJbWFnZVRyYW5zY29kZXIsXG59IGZyb20gJy4uLy4uL3R5cGVzL0tUWDJUZXh0dXJlJztcbmltcG9ydCB0eXBlIHsgV2ViR0xDb250ZXh0V3JhcHBlciB9IGZyb20gJy4uL2NvbnRleHQvV2ViR0xDb250ZXh0V3JhcHBlcic7XG5cbi8qKlxuICogS0hSX0RGIGNoYW5uZWwgSURzIHVzZWQgYnkgdGhlIGRhdGEgZm9ybWF0IGRlc2NyaXB0b3JzIG9mIEJhc2lzIFVuaXZlcnNhbCB0ZXh0dXJlcy5cbiAqXG4gKiBUaGVzZSB2YWx1ZXMgYXJlIGRlZmluZWQgYnkgdGhlIEtUWDIgc3BlY2lmaWNhdGlvbiAoS0hSX0RGX0NIQU5ORUxfKikgYW5kIGFyZSBrZXB0XG4gKiBsb2NhbCBiZWNhdXNlIGt0eC1wYXJzZSB2MiBubyBsb25nZXIgZXhwb3J0cyB0aGUgZGVkaWNhdGVkIGVudW1zIGZvciB0aGVtLlxuICovXG5jb25zdCBLVFgyQ2hhbm5lbEVUQzFTID0ge1xuICBSR0I6IDAsXG4gIFJSUjogMyxcbiAgR0dHOiA0LFxuICBBQUE6IDE1LFxufSBhcyBjb25zdDtcbmNvbnN0IEtUWDJDaGFubmVsVUFTVEMgPSB7XG4gIFJHQjogMCxcbiAgUkdCQTogMyxcbiAgUlJSOiA0LFxuICBSUlJHOiA1LFxufSBhcyBjb25zdDtcblxuY29uc3QgQ29tcHJlc3NlZFRleHR1cmVGb3JtYXQgPSB7XG4gIEVUQzFTOiAwLFxuICBVQVNUQzR4NDogMSxcbn0gYXMgY29uc3Q7XG50eXBlIENvbXByZXNzZWRUZXh0dXJlRm9ybWF0ID0gKHR5cGVvZiBDb21wcmVzc2VkVGV4dHVyZUZvcm1hdClba2V5b2YgdHlwZW9mIENvbXByZXNzZWRUZXh0dXJlRm9ybWF0XTtcblxuLyoqXG4gKiBSZXR1cm5zIHRoZSBjb2xvciBzcGFjZSBvZiBhIEtUWDIgZGF0YSBmb3JtYXQgZGVzY3JpcHRvcidzIHRyYW5zZmVyIGZ1bmN0aW9uOiBgc3JnYmAgZm9yIEtIUl9ERl9UUkFOU0ZFUl9TUkdCLFxuICogYGxpbmVhcmAgZm9yIEtIUl9ERl9UUkFOU0ZFUl9MSU5FQVIsIHVuZGVmaW5lZCBmb3IgdGhlIG90aGVycyAod2hpY2ggdGhpcyBlbmdpbmUgZG9lcyBub3QgZGVjb2RlKS5cbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGNvbG9yU3BhY2VPZkt0eDJUcmFuc2ZlckZ1bmN0aW9uKHRyYW5zZmVyRnVuY3Rpb246IG51bWJlcik6IFRleHR1cmVDb2xvclNwYWNlIHwgdW5kZWZpbmVkIHtcbiAgaWYgKHRyYW5zZmVyRnVuY3Rpb24gPT09IEtIUl9ERl9UUkFOU0ZFUl9TUkdCKSB7XG4gICAgcmV0dXJuICdzcmdiJztcbiAgfVxuICBpZiAodHJhbnNmZXJGdW5jdGlvbiA9PT0gS0hSX0RGX1RSQU5TRkVSX0xJTkVBUikge1xuICAgIHJldHVybiAnbGluZWFyJztcbiAgfVxuICByZXR1cm4gdW5kZWZpbmVkO1xufVxuXG4vKipcbiAqIFJldHVybnMgdGhlIHNSR0IgdmFyaWFudCBvZiB0aGUgY29tcHJlc3NlZCBmb3JtYXQgdGhhdCBhIEtUWDIgdGV4dHVyZSBpcyB0cmFuc2NvZGVkIHRvLCBvciB1bmRlZmluZWQgd2hlbiB0aGVcbiAqIGRldmljZSBjYW5ub3Qgc2FtcGxlIGl0LiBUaGUgc1JHQiBTM1RDIChCQzEvQkMzKSBmb3JtYXRzIG5lZWQgdGhlaXIgb3duIFdlYkdMIGV4dGVuc2lvblxuICogKGBXRUJHTF9jb21wcmVzc2VkX3RleHR1cmVfczN0Y19zcmdiYCk7IHRoZSBvdGhlciB2YXJpYW50cyBjb21lIHdpdGggdGhlIGV4dGVuc2lvbiBvZiB0aGVpciBmb3JtYXQsIGFuZCB3aXRoIHRoZVxuICogV2ViR1BVIGZlYXR1cmUgb2YgdGhlaXIgZm9ybWF0LlxuICovXG5leHBvcnQgZnVuY3Rpb24ga3R4MlNyZ2JDb21wcmVzc2lvblRleHR1cmVUeXBlKFxuICB0eXBlOiBDb21wcmVzc2lvblRleHR1cmVUeXBlRW51bSxcbiAgaXNTM3RjU3JnYkF2YWlsYWJsZTogYm9vbGVhblxuKTogQ29tcHJlc3Npb25UZXh0dXJlVHlwZUVudW0gfCB1bmRlZmluZWQge1xuICBjb25zdCB2YXJpYW50ID0gQ29tcHJlc3Npb25UZXh0dXJlVHlwZS5nZXRTcmdiVmFyaWFudCh0eXBlKTtcbiAgY29uc3QgaXNTM3RjID1cbiAgICB2YXJpYW50ID09PSBDb21wcmVzc2lvblRleHR1cmVUeXBlLlMzVENfU1JHQl9EWFQxIHx8IHZhcmlhbnQgPT09IENvbXByZXNzaW9uVGV4dHVyZVR5cGUuUzNUQ19TUkdCX0FMUEhBX0RYVDU7XG4gIGlmIChpc1MzdGMgJiYgIWlzUzN0Y1NyZ2JBdmFpbGFibGUpIHtcbiAgICByZXR1cm4gdW5kZWZpbmVkO1xuICB9XG4gIHJldHVybiB2YXJpYW50O1xufVxuXG4vKiogQnl0ZXMgcGVyIDR4NCBibG9jayBvZiBVQVNUQy4gKi9cbmNvbnN0IFVBU1RDX0JMT0NLX0JZVEVfTEVOR1RIID0gMTY7XG5cbmNvbnN0IFRyYW5zY29kZVRhcmdldCA9IHtcbiAgRVRDMV9SR0I6ICdFVEMxX1JHQicsXG4gIEJDMV9SR0I6ICdCQzFfUkdCJyxcbiAgQkM0X1I6ICdCQzRfUicsXG4gIEJDNV9SRzogJ0JDNV9SRycsXG4gIEJDM19SR0JBOiAnQkMzX1JHQkEnLFxuICBQVlJUQzFfNF9SR0I6ICdQVlJUQzFfNF9SR0InLFxuICBQVlJUQzFfNF9SR0JBOiAnUFZSVEMxXzRfUkdCQScsXG4gIEJDN19SR0JBOiAnQkM3X1JHQkEnLFxuICBCQzdfTTZfUkdCOiAnQkM3X002X1JHQicsXG4gIEJDN19NNV9SR0JBOiAnQkM3X001X1JHQkEnLFxuICBFVEMyX1JHQkE6ICdFVEMyX1JHQkEnLFxuICBBU1RDXzR4NF9SR0JBOiAnQVNUQ180eDRfUkdCQScsXG4gIFJHQkEzMjogJ1JHQkEzMicsXG4gIFJHQjU2NTogJ1JHQjU2NScsXG4gIEJHUjU2NTogJ0JHUjU2NScsXG4gIFJHQkE0NDQ0OiAnUkdCQTQ0NDQnLFxuICBQVlJUQzJfNF9SR0I6ICdQVlJUQzJfNF9SR0InLFxuICBQVlJUQzJfNF9SR0JBOiAnUFZSVEMyXzRfUkdCQScsXG4gIEVBQ19SMTE6ICdFQUNfUjExJyxcbiAgRUFDX1JHMTE6ICdFQUNfUkcxMScsXG59IGFzIGNvbnN0O1xudHlwZSBUcmFuc2NvZGVUYXJnZXQgPSAodHlwZW9mIFRyYW5zY29kZVRhcmdldClba2V5b2YgdHlwZW9mIFRyYW5zY29kZVRhcmdldF07XG5cbmludGVyZmFjZSBLVFgyR2xvYmFsRGF0YUJhc2lzTFpJbWFnZURlc2Mge1xuICBpbWFnZUZsYWdzOiBudW1iZXI7XG4gIHJnYlNsaWNlQnl0ZU9mZnNldDogbnVtYmVyO1xuICByZ2JTbGljZUJ5dGVMZW5ndGg6IG51bWJlcjtcbiAgYWxwaGFTbGljZUJ5dGVPZmZzZXQ6IG51bWJlcjtcbiAgYWxwaGFTbGljZUJ5dGVMZW5ndGg6IG51bWJlcjtcbn1cblxuZGVjbGFyZSBjb25zdCBNU0NfVFJBTlNDT0RFUjogTVNDX1RSQU5TQ09ERVJfVFlQRTtcblxuLyoqXG4gKiBBIHRleHR1cmUgbG9hZGVyIGZvciBLVFgyIGZvcm1hdCBmaWxlcyB0aGF0IGhhbmRsZXMgdHJhbnNjb2Rpbmcgb2YgY29tcHJlc3NlZCB0ZXh0dXJlIGRhdGEuXG4gKlxuICogS1RYMiBpcyBhIGNvbnRhaW5lciBmb3JtYXQgZm9yIEdQVSB0ZXh0dXJlcyB0aGF0IHN1cHBvcnRzIHZhcmlvdXMgY29tcHJlc3Npb24gZm9ybWF0c1xuICogaW5jbHVkaW5nIEJhc2lzIFVuaXZlcnNhbCAoRVRDMVMgYW5kIFVBU1RDKS4gVGhpcyBsb2FkZXIgY2FuIHRyYW5zY29kZSBLVFgyIHRleHR1cmVzXG4gKiB0byBkZXZpY2Utc3BlY2lmaWMgZm9ybWF0cyBiYXNlZCBvbiBhdmFpbGFibGUgR1BVIGV4dGVuc2lvbnMuXG4gKlxuICogVGhlIGxvYWRlciBzdXBwb3J0czpcbiAqIC0gRVRDMVMgYW5kIFVBU1RDNHg0IGNvbXByZXNzZWQgZm9ybWF0c1xuICogLSBNdWx0aXBsZSB0YXJnZXQgZm9ybWF0cyAoQVNUQywgQkMsIEVUQywgUFZSVEMsIGV0Yy4pXG4gKiAtIFpTVEQgc3VwZXJjb21wcmVzc2lvblxuICogLSBNaXBtYXAgZ2VuZXJhdGlvblxuICogLSBCb3RoIFdlYkdMIGFuZCBXZWJHUFUgcmVuZGVyaW5nIGNvbnRleHRzXG4gKlxuICogQGV4YW1wbGVcbiAqIGBgYHR5cGVzY3JpcHRcbiAqIGNvbnN0IGxvYWRlciA9IEtUWDJUZXh0dXJlTG9hZGVyLmdldEluc3RhbmNlKCk7XG4gKiBjb25zdCB0ZXh0dXJlRGF0YSA9IGF3YWl0IGxvYWRlci50cmFuc2NvZGUoa3R4MkFycmF5QnVmZmVyKTtcbiAqIGBgYFxuICovXG5leHBvcnQgY2xhc3MgS1RYMlRleHR1cmVMb2FkZXIge1xuICBwcml2YXRlIHN0YXRpYyBfX2luc3RhbmNlOiBLVFgyVGV4dHVyZUxvYWRlcjtcblxuICAvLyBUT0RPOiBjcmVhdGUgdHlwZSBvZiBfX21zY1RyYW5zY29kZXJNb2R1bGVcbiAgcHJpdmF0ZSBzdGF0aWMgX19tc2NUcmFuc2NvZGVyTW9kdWxlOiBNc2NUcmFuc2NvZGVyTW9kdWxlO1xuICBwcml2YXRlIHN0YXRpYyBfX3pzdGREZWNvZGVyOiBaU1RERGVjb2RlcjtcblxuICBwcml2YXRlIF9fbXNjVHJhbnNjb2RlclByb21pc2U6IFByb21pc2U8dm9pZD47XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBuZXcgS1RYMlRleHR1cmVMb2FkZXIgaW5zdGFuY2UuXG4gICAqXG4gICAqIEluaXRpYWxpemVzIHRoZSBNU0MgdHJhbnNjb2RlciBtb2R1bGUgcmVxdWlyZWQgZm9yIHRleHR1cmUgdHJhbnNjb2RpbmcuXG4gICAqIExvZ3MgYW4gZXJyb3IgaWYgdGhlIE1TQ19UUkFOU0NPREVSIGZ1bmN0aW9uIGlzIG5vdCBhdmFpbGFibGUuXG4gICAqL1xuICBjb25zdHJ1Y3RvcigpIHtcbiAgICBpZiAodHlwZW9mIE1TQ19UUkFOU0NPREVSID09PSAndW5kZWZpbmVkJykge1xuICAgICAgTG9nZ2VyLmRlZmF1bHQuZXJyb3IoJ0ZhaWxlZCB0byBjYWxsIE1TQ19UUkFOU0NPREVSKCkgZnVuY3Rpb24uIFBsZWFzZSBjaGVjayB0byBpbXBvcnQgbXNjX2Jhc2lzX3RyYW5zY29kZXIuanMuJyk7XG4gICAgfVxuICAgIHRoaXMuX19tc2NUcmFuc2NvZGVyUHJvbWlzZSA9IHRoaXMuX19sb2FkTVNDVHJhbnNjb2RlcigpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHNpbmdsZXRvbiBpbnN0YW5jZSBvZiBLVFgyVGV4dHVyZUxvYWRlci5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIHNpbmdsZXRvbiBLVFgyVGV4dHVyZUxvYWRlciBpbnN0YW5jZVxuICAgKi9cbiAgc3RhdGljIGdldEluc3RhbmNlKCkge1xuICAgIGlmICghdGhpcy5fX2luc3RhbmNlKSB7XG4gICAgICB0aGlzLl9faW5zdGFuY2UgPSBuZXcgS1RYMlRleHR1cmVMb2FkZXIoKTtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX19pbnN0YW5jZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUcmFuc2NvZGVzIGEgS1RYMiB0ZXh0dXJlIGZyb20gdGhlIHByb3ZpZGVkIGJ5dGUgYXJyYXkuXG4gICAqXG4gICAqIFRoaXMgbWV0aG9kIHBhcnNlcyB0aGUgS1RYMiBjb250YWluZXIsIHZhbGlkYXRlcyBpdHMgZm9ybWF0IGNvbnN0cmFpbnRzLFxuICAgKiBhbmQgdHJhbnNjb2RlcyB0aGUgdGV4dHVyZSBkYXRhIHRvIGEgZm9ybWF0IHN1aXRhYmxlIGZvciB0aGUgY3VycmVudCBHUFUuXG4gICAqXG4gICAqIEBwYXJhbSB1aW50OEFycmF5IC0gVGhlIEtUWDIgdGV4dHVyZSBkYXRhIGFzIGEgVWludDhBcnJheVxuICAgKiBAcGFyYW0gb3B0aW9ucyAtIFRyYW5zY29kaW5nIG9wdGlvbnNcbiAgICogQHBhcmFtIG9wdGlvbnMuaXNTcmdiRm9ybWF0QWxsb3dlZCAtIFdoZXRoZXIgc1JHQiBkYXRhIG1heSBiZSB1cGxvYWRlZCBpbiBhbiBzUkdCIGZvcm1hdDsgZmFsc2Uga2VlcHMgdGhlIGZvcm1hdFxuICAgKiAgIHRoZSBzYW1wbGVyIHJldHVybnMgdGhlIGVuY29kZWQgdmFsdWVzIGZyb21cbiAgICogQHJldHVybnMgQSBwcm9taXNlIHRoYXQgcmVzb2x2ZXMgdG8gdGhlIHRyYW5zY29kZWQgdGV4dHVyZSBkYXRhXG4gICAqIEB0aHJvd3MgRXJyb3IgaWYgdGhlIHRleHR1cmUgZm9ybWF0IGlzIG5vdCBzdXBwb3J0ZWQgKDNEIHRleHR1cmVzLCBhcnJheSB0ZXh0dXJlcywgb3IgY3ViZSB0ZXh0dXJlcylcbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHlwZXNjcmlwdFxuICAgKiBjb25zdCBrdHgyRGF0YSA9IG5ldyBVaW50OEFycmF5KGJ1ZmZlcik7XG4gICAqIGNvbnN0IHRleHR1cmVEYXRhID0gYXdhaXQgbG9hZGVyLnRyYW5zY29kZShrdHgyRGF0YSk7XG4gICAqIGBgYFxuICAgKi9cbiAgdHJhbnNjb2RlKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIHVpbnQ4QXJyYXk6IFVpbnQ4QXJyYXksXG4gICAgeyBpc1NyZ2JGb3JtYXRBbGxvd2VkID0gZmFsc2UgfTogeyBpc1NyZ2JGb3JtYXRBbGxvd2VkPzogYm9vbGVhbiB9ID0ge31cbiAgKSB7XG4gICAgY29uc3Qga3R4MkNvbnRhaW5lciA9IHRoaXMuX19wYXJzZSh1aW50OEFycmF5KTtcblxuICAgIGlmIChrdHgyQ29udGFpbmVyLnBpeGVsRGVwdGggPiAwKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ09ubHkgMkQgdGV4dHVyZXMgYXJlIGN1cnJlbnRseSBzdXBwb3J0ZWQnKTtcbiAgICB9XG5cbiAgICBpZiAoa3R4MkNvbnRhaW5lci5sYXllckNvdW50ID4gMSkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdBcnJheSB0ZXh0dXJlcyBhcmUgbm90IGN1cnJlbnRseSBzdXBwb3J0ZWQnKTtcbiAgICB9XG5cbiAgICBpZiAoa3R4MkNvbnRhaW5lci5mYWNlQ291bnQgPiAxKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ0N1YmUgdGV4dHVyZXMgYXJlIG5vdCBjdXJyZW50bHkgc3VwcG9ydGVkJyk7XG4gICAgfVxuXG4gICAgaWYgKGt0eDJDb250YWluZXIuc3VwZXJjb21wcmVzc2lvblNjaGVtZSA9PT0gS0hSX1NVUEVSQ09NUFJFU1NJT05fWlNURCkge1xuICAgICAgaWYgKEtUWDJUZXh0dXJlTG9hZGVyLl9fenN0ZERlY29kZXIgPT0gbnVsbCkge1xuICAgICAgICBLVFgyVGV4dHVyZUxvYWRlci5fX3pzdGREZWNvZGVyID0gbmV3IFpTVEREZWNvZGVyKCk7XG4gICAgICB9XG5cbiAgICAgIHJldHVybiBLVFgyVGV4dHVyZUxvYWRlci5fX3pzdGREZWNvZGVyLmluaXQoKS50aGVuKCgpID0+IHtcbiAgICAgICAgcmV0dXJuIHRoaXMuX19tc2NUcmFuc2NvZGVyUHJvbWlzZS50aGVuKCgpID0+IHtcbiAgICAgICAgICByZXR1cm4gdGhpcy5fX3RyYW5zY29kZURhdGEoZW5naW5lLCBrdHgyQ29udGFpbmVyLCBpc1NyZ2JGb3JtYXRBbGxvd2VkKTtcbiAgICAgICAgfSk7XG4gICAgICB9KTtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX19tc2NUcmFuc2NvZGVyUHJvbWlzZS50aGVuKCgpID0+IHtcbiAgICAgIHJldHVybiB0aGlzLl9fdHJhbnNjb2RlRGF0YShlbmdpbmUsIGt0eDJDb250YWluZXIsIGlzU3JnYkZvcm1hdEFsbG93ZWQpO1xuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIExvYWRzIGFuZCBpbml0aWFsaXplcyB0aGUgTVNDIChCYXNpcyBVbml2ZXJzYWwpIHRyYW5zY29kZXIgbW9kdWxlLlxuICAgKlxuICAgKiBUaGlzIG1ldGhvZCBlbnN1cmVzIHRoZSB0cmFuc2NvZGVyIGlzIGxvYWRlZCBvbmx5IG9uY2UgYW5kIGluaXRpYWxpemVzXG4gICAqIHRoZSB0cmFuc2NvZGVyIGZ1bmN0aW9ucyByZXF1aXJlZCBmb3IgdGV4dHVyZSBkZWNvbXByZXNzaW9uLlxuICAgKlxuICAgKiBAcmV0dXJucyBBIHByb21pc2UgdGhhdCByZXNvbHZlcyB3aGVuIHRoZSB0cmFuc2NvZGVyIGlzIHJlYWR5XG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIF9fbG9hZE1TQ1RyYW5zY29kZXIoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgcmV0dXJuIG5ldyBQcm9taXNlKHJlc29sdmUgPT4ge1xuICAgICAgaWYgKEtUWDJUZXh0dXJlTG9hZGVyLl9fbXNjVHJhbnNjb2Rlck1vZHVsZSkge1xuICAgICAgICByZXNvbHZlKCk7XG4gICAgICB9XG5cbiAgICAgIE1TQ19UUkFOU0NPREVSKCkudGhlbigodHJhbnNjb2Rlck1vZHVsZTogTXNjVHJhbnNjb2Rlck1vZHVsZSkgPT4ge1xuICAgICAgICB0cmFuc2NvZGVyTW9kdWxlLmluaXRUcmFuc2NvZGVycygpO1xuICAgICAgICBLVFgyVGV4dHVyZUxvYWRlci5fX21zY1RyYW5zY29kZXJNb2R1bGUgPSB0cmFuc2NvZGVyTW9kdWxlO1xuICAgICAgICByZXNvbHZlKCk7XG4gICAgICB9KTtcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZXRlcm1pbmVzIHRoZSBvcHRpbWFsIHRyYW5zY29kaW5nIHBhcmFtZXRlcnMgZm9yIFdlYkdMIGNvbnRleHRzLlxuICAgKlxuICAgKiBBbmFseXplcyBhdmFpbGFibGUgV2ViR0wgZXh0ZW5zaW9ucyB0byBzZWxlY3QgdGhlIGJlc3QgY29tcHJlc3Npb24gZm9ybWF0XG4gICAqIGFuZCB0cmFuc2NvZGluZyB0YXJnZXQgYmFzZWQgb24gR1BVIGNhcGFiaWxpdGllcy4gUHJpb3JpdGl6ZXMgZm9ybWF0cyBpblxuICAgKiBvcmRlciBvZiBxdWFsaXR5OiBBU1RDID4gQlBUQyA+IFMzVEMgPiBQVlJUQyA+IEVUQzIgPiBFVEMxID4gUkdCQTMyLlxuICAgKlxuICAgKiBAcGFyYW0gaGFzQWxwaGEgLSBXaGV0aGVyIHRoZSB0ZXh0dXJlIGNvbnRhaW5zIGFscGhhIGNoYW5uZWwgZGF0YVxuICAgKiBAcmV0dXJucyBBbiBvYmplY3QgY29udGFpbmluZyB0aGUgdHJhbnNjb2RpbmcgdGFyZ2V0IHN0cmluZyBhbmQgY29tcHJlc3Npb24gdHlwZVxuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldERldmljZURlcGVuZGVudFBhcmFtZXRlcnNXZWJHTChlbmdpbmU6IEVuZ2luZSwgaGFzQWxwaGE6IGJvb2xlYW4pIHtcbiAgICBjb25zdCB3ZWJHTFJlc291cmNlUmVwb3NpdG9yeSA9IGVuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjb25zdCBnbHcgPSB3ZWJHTFJlc291cmNlUmVwb3NpdG9yeS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlciBhcyBXZWJHTENvbnRleHRXcmFwcGVyO1xuXG4gICAgY29uc3QgYXN0YyA9IGdsdy53ZWJnbDJFeHRDVEFzdGMgfHwgZ2x3LndlYmdsMUV4dENUQXN0YztcbiAgICBjb25zdCBicHRjID0gZ2x3LndlYmdsMkV4dENUQnB0YyB8fCBnbHcud2ViZ2wxRXh0Q1RCcHRjO1xuICAgIGNvbnN0IHMzdGMgPSBnbHcud2ViZ2wyRXh0Q1RTM3RjIHx8IGdsdy53ZWJnbDFFeHRDVFMzdGM7XG4gICAgY29uc3QgcHZydGMgPSBnbHcud2ViZ2wyRXh0Q1RQdnJ0YyB8fCBnbHcud2ViZ2wxRXh0Q1RQdnJ0YztcbiAgICBjb25zdCBldGMyID0gZ2x3LndlYmdsMkV4dENURXRjIHx8IGdsdy53ZWJnbDFFeHRDVEV0YztcbiAgICBjb25zdCBldGMxID0gZ2x3LndlYmdsMkV4dENURXRjMSB8fCBnbHcud2ViZ2wxRXh0Q1RFdGMxO1xuXG4gICAgbGV0IHRyYW5zY29kZVRhcmdldFN0cjogVHJhbnNjb2RlVGFyZ2V0O1xuICAgIGxldCBjb21wcmVzc2lvblRleHR1cmVUeXBlOiBDb21wcmVzc2lvblRleHR1cmVUeXBlRW51bTtcbiAgICBpZiAoYXN0Yykge1xuICAgICAgdHJhbnNjb2RlVGFyZ2V0U3RyID0gVHJhbnNjb2RlVGFyZ2V0LkFTVENfNHg0X1JHQkE7XG4gICAgICBjb21wcmVzc2lvblRleHR1cmVUeXBlID0gQ29tcHJlc3Npb25UZXh0dXJlVHlwZS5BU1RDX1JHQkFfNHg0O1xuICAgIH0gZWxzZSBpZiAoYnB0Yykge1xuICAgICAgdHJhbnNjb2RlVGFyZ2V0U3RyID0gVHJhbnNjb2RlVGFyZ2V0LkJDN19SR0JBO1xuICAgICAgY29tcHJlc3Npb25UZXh0dXJlVHlwZSA9IENvbXByZXNzaW9uVGV4dHVyZVR5cGUuQlBUQ19SR0JBO1xuICAgIH0gZWxzZSBpZiAoczN0Yykge1xuICAgICAgaWYgKGhhc0FscGhhKSB7XG4gICAgICAgIHRyYW5zY29kZVRhcmdldFN0ciA9IFRyYW5zY29kZVRhcmdldC5CQzNfUkdCQTtcbiAgICAgICAgY29tcHJlc3Npb25UZXh0dXJlVHlwZSA9IENvbXByZXNzaW9uVGV4dHVyZVR5cGUuUzNUQ19SR0JBX0RYVDU7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICB0cmFuc2NvZGVUYXJnZXRTdHIgPSBUcmFuc2NvZGVUYXJnZXQuQkMxX1JHQjtcbiAgICAgICAgY29tcHJlc3Npb25UZXh0dXJlVHlwZSA9IENvbXByZXNzaW9uVGV4dHVyZVR5cGUuUzNUQ19SR0JfRFhUMTtcbiAgICAgIH1cbiAgICB9IGVsc2UgaWYgKHB2cnRjKSB7XG4gICAgICBpZiAoaGFzQWxwaGEpIHtcbiAgICAgICAgdHJhbnNjb2RlVGFyZ2V0U3RyID0gVHJhbnNjb2RlVGFyZ2V0LlBWUlRDMV80X1JHQkE7XG4gICAgICAgIGNvbXByZXNzaW9uVGV4dHVyZVR5cGUgPSBDb21wcmVzc2lvblRleHR1cmVUeXBlLlBWUlRDX1JHQkFfNEJQUFYxO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdHJhbnNjb2RlVGFyZ2V0U3RyID0gVHJhbnNjb2RlVGFyZ2V0LlBWUlRDMV80X1JHQjtcbiAgICAgICAgY29tcHJlc3Npb25UZXh0dXJlVHlwZSA9IENvbXByZXNzaW9uVGV4dHVyZVR5cGUuUFZSVENfUkdCXzRCUFBWMTtcbiAgICAgIH1cbiAgICB9IGVsc2UgaWYgKGV0YzIpIHtcbiAgICAgIGlmIChoYXNBbHBoYSkge1xuICAgICAgICB0cmFuc2NvZGVUYXJnZXRTdHIgPSBUcmFuc2NvZGVUYXJnZXQuRVRDMl9SR0JBO1xuICAgICAgICBjb21wcmVzc2lvblRleHR1cmVUeXBlID0gQ29tcHJlc3Npb25UZXh0dXJlVHlwZS5FVEMyX1JHQkE4X0VBQztcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHRyYW5zY29kZVRhcmdldFN0ciA9IFRyYW5zY29kZVRhcmdldC5FVEMxX1JHQjtcbiAgICAgICAgY29tcHJlc3Npb25UZXh0dXJlVHlwZSA9IENvbXByZXNzaW9uVGV4dHVyZVR5cGUuRVRDMl9SR0I4O1xuICAgICAgfVxuICAgIH0gZWxzZSBpZiAoZXRjMSkge1xuICAgICAgdHJhbnNjb2RlVGFyZ2V0U3RyID0gVHJhbnNjb2RlVGFyZ2V0LkVUQzFfUkdCO1xuICAgICAgY29tcHJlc3Npb25UZXh0dXJlVHlwZSA9IENvbXByZXNzaW9uVGV4dHVyZVR5cGUuRVRDMV9SR0I7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRyYW5zY29kZVRhcmdldFN0ciA9IFRyYW5zY29kZVRhcmdldC5SR0JBMzI7XG4gICAgICBjb21wcmVzc2lvblRleHR1cmVUeXBlID0gQ29tcHJlc3Npb25UZXh0dXJlVHlwZS5SR0JBOF9FWFQ7XG4gICAgfVxuXG4gICAgcmV0dXJuIHsgdHJhbnNjb2RlVGFyZ2V0U3RyLCBjb21wcmVzc2lvblRleHR1cmVUeXBlIH07XG4gIH1cblxuICAvKipcbiAgICogRGV0ZXJtaW5lcyB0aGUgb3B0aW1hbCB0cmFuc2NvZGluZyBwYXJhbWV0ZXJzIGZvciBXZWJHUFUgY29udGV4dHMuXG4gICAqXG4gICAqIEFuYWx5emVzIGF2YWlsYWJsZSBXZWJHUFUgdGV4dHVyZSBjb21wcmVzc2lvbiBmZWF0dXJlcyB0byBzZWxlY3QgdGhlIGJlc3RcbiAgICogY29tcHJlc3Npb24gZm9ybWF0IGFuZCB0cmFuc2NvZGluZyB0YXJnZXQuIFByaW9yaXRpemVzIGZvcm1hdHMgaW4gb3JkZXJcbiAgICogb2YgcXVhbGl0eTogQVNUQyA+IEJDIChTM1RDKSA+IEVUQzIgPiBSR0JBMzIuXG4gICAqXG4gICAqIEBwYXJhbSBoYXNBbHBoYSAtIFdoZXRoZXIgdGhlIHRleHR1cmUgY29udGFpbnMgYWxwaGEgY2hhbm5lbCBkYXRhXG4gICAqIEByZXR1cm5zIEFuIG9iamVjdCBjb250YWluaW5nIHRoZSB0cmFuc2NvZGluZyB0YXJnZXQgc3RyaW5nIGFuZCBjb21wcmVzc2lvbiB0eXBlXG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0RGV2aWNlRGVwZW5kZW50UGFyYW1ldGVyc1dlYkdQVShlbmdpbmU6IEVuZ2luZSwgaGFzQWxwaGE6IGJvb2xlYW4pIHtcbiAgICBjb25zdCB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkgPSBlbmdpbmUud2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGNvbnN0IGFkYXB0ZXIgPSB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0V2ViR3B1RGV2aWNlV3JhcHBlcigpLmdwdUFkYXB0ZXI7XG5cbiAgICBjb25zdCBhc3RjID0gYWRhcHRlci5mZWF0dXJlcy5oYXMoJ3RleHR1cmUtY29tcHJlc3Npb24tYXN0YycpO1xuICAgIGNvbnN0IHMzdGMgPSBhZGFwdGVyLmZlYXR1cmVzLmhhcygndGV4dHVyZS1jb21wcmVzc2lvbi1iYycpO1xuICAgIGNvbnN0IGV0YzIgPSBhZGFwdGVyLmZlYXR1cmVzLmhhcygndGV4dHVyZS1jb21wcmVzc2lvbi1ldGMyJyk7XG5cbiAgICBsZXQgdHJhbnNjb2RlVGFyZ2V0U3RyOiBUcmFuc2NvZGVUYXJnZXQ7XG4gICAgbGV0IGNvbXByZXNzaW9uVGV4dHVyZVR5cGU6IENvbXByZXNzaW9uVGV4dHVyZVR5cGVFbnVtO1xuICAgIGlmIChhc3RjKSB7XG4gICAgICB0cmFuc2NvZGVUYXJnZXRTdHIgPSBUcmFuc2NvZGVUYXJnZXQuQVNUQ180eDRfUkdCQTtcbiAgICAgIGNvbXByZXNzaW9uVGV4dHVyZVR5cGUgPSBDb21wcmVzc2lvblRleHR1cmVUeXBlLkFTVENfUkdCQV80eDQ7XG4gICAgfSBlbHNlIGlmIChzM3RjKSB7XG4gICAgICBpZiAoaGFzQWxwaGEpIHtcbiAgICAgICAgdHJhbnNjb2RlVGFyZ2V0U3RyID0gVHJhbnNjb2RlVGFyZ2V0LkJDM19SR0JBO1xuICAgICAgICBjb21wcmVzc2lvblRleHR1cmVUeXBlID0gQ29tcHJlc3Npb25UZXh0dXJlVHlwZS5TM1RDX1JHQkFfRFhUNTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHRyYW5zY29kZVRhcmdldFN0ciA9IFRyYW5zY29kZVRhcmdldC5CQzFfUkdCO1xuICAgICAgICBjb21wcmVzc2lvblRleHR1cmVUeXBlID0gQ29tcHJlc3Npb25UZXh0dXJlVHlwZS5TM1RDX1JHQl9EWFQxO1xuICAgICAgfVxuICAgIH0gZWxzZSBpZiAoZXRjMikge1xuICAgICAgaWYgKGhhc0FscGhhKSB7XG4gICAgICAgIHRyYW5zY29kZVRhcmdldFN0ciA9IFRyYW5zY29kZVRhcmdldC5FVEMyX1JHQkE7XG4gICAgICAgIGNvbXByZXNzaW9uVGV4dHVyZVR5cGUgPSBDb21wcmVzc2lvblRleHR1cmVUeXBlLkVUQzJfUkdCQThfRUFDO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdHJhbnNjb2RlVGFyZ2V0U3RyID0gVHJhbnNjb2RlVGFyZ2V0LkVUQzFfUkdCO1xuICAgICAgICBjb21wcmVzc2lvblRleHR1cmVUeXBlID0gQ29tcHJlc3Npb25UZXh0dXJlVHlwZS5FVEMyX1JHQjg7XG4gICAgICB9XG4gICAgfSBlbHNlIHtcbiAgICAgIHRyYW5zY29kZVRhcmdldFN0ciA9IFRyYW5zY29kZVRhcmdldC5SR0JBMzI7XG4gICAgICBjb21wcmVzc2lvblRleHR1cmVUeXBlID0gQ29tcHJlc3Npb25UZXh0dXJlVHlwZS5SR0JBOF9FWFQ7XG4gICAgfVxuXG4gICAgcmV0dXJuIHsgdHJhbnNjb2RlVGFyZ2V0U3RyLCBjb21wcmVzc2lvblRleHR1cmVUeXBlIH07XG4gIH1cblxuICAvKipcbiAgICogUGFyc2VzIGEgS1RYMiBjb250YWluZXIgZnJvbSB0aGUgcHJvdmlkZWQgYnl0ZSBhcnJheS5cbiAgICpcbiAgICogVXNlcyB0aGUga3R4LXBhcnNlIGxpYnJhcnkgdG8gcmVhZCBhbmQgdmFsaWRhdGUgdGhlIEtUWDIgZmlsZSBmb3JtYXQuXG4gICAqIFRoZSBwYXJzZXIgYXV0b21hdGljYWxseSBkZXRlY3RzIGludmFsaWQgaWRlbnRpZmllcnMgYW5kIHRocm93cyBlcnJvcnNcbiAgICogZm9yIG1hbGZvcm1lZCBmaWxlcy5cbiAgICpcbiAgICogQHBhcmFtIHVpbnQ4QXJyYXkgLSBUaGUgcmF3IEtUWDIgZmlsZSBkYXRhXG4gICAqIEByZXR1cm5zIFRoZSBwYXJzZWQgS1RYMiBjb250YWluZXIgd2l0aCBhbGwgbWV0YWRhdGEgYW5kIHRleHR1cmUgZGF0YVxuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX3BhcnNlKHVpbnQ4QXJyYXk6IFVpbnQ4QXJyYXkpOiBLVFgyQ29udGFpbmVyIHtcbiAgICByZXR1cm4gcmVhZCh1aW50OEFycmF5KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUcmFuc2NvZGVzIHRoZSB0ZXh0dXJlIGRhdGEgZnJvbSB0aGUgS1RYMiBjb250YWluZXIgdG8gdGhlIHRhcmdldCBmb3JtYXQuXG4gICAqXG4gICAqIFRoaXMgbWV0aG9kIGhhbmRsZXMgdGhlIGNvcmUgdHJhbnNjb2RpbmcgbG9naWMsIGluY2x1ZGluZzpcbiAgICogLSBEZXRlcm1pbmluZyB0aGUgc291cmNlIGNvbXByZXNzaW9uIGZvcm1hdCAoRVRDMVMgb3IgVUFTVEM0eDQpXG4gICAqIC0gU2VsZWN0aW5nIHRoZSBhcHByb3ByaWF0ZSB0cmFuc2NvZGVyIGFuZCB0YXJnZXQgZm9ybWF0XG4gICAqIC0gUHJvY2Vzc2luZyBhbGwgbWlwbWFwIGxldmVsc1xuICAgKiAtIEhhbmRsaW5nIFpTVEQgZGVjb21wcmVzc2lvbiBpZiBuZWVkZWRcbiAgICogLSBNYW5hZ2luZyBCYXNpcyBVbml2ZXJzYWwgcGFsZXR0ZSBhbmQgdGFibGUgZGF0YSBmb3IgRVRDMVNcbiAgICpcbiAgICogQHBhcmFtIGt0eDJDb250YWluZXIgLSBUaGUgcGFyc2VkIEtUWDIgY29udGFpbmVyXG4gICAqIEBwYXJhbSBpc1NyZ2JGb3JtYXRBbGxvd2VkIC0gV2hldGhlciBzUkdCIGRhdGEgbWF5IGJlIHVwbG9hZGVkIGluIGFuIHNSR0IgZm9ybWF0XG4gICAqIEByZXR1cm5zIFRoZSB0cmFuc2NvZGVkIHRleHR1cmUgZGF0YSB3aXRoIGFsbCBtaXBtYXAgbGV2ZWxzXG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIF9fdHJhbnNjb2RlRGF0YShlbmdpbmU6IEVuZ2luZSwga3R4MkNvbnRhaW5lcjogS1RYMkNvbnRhaW5lciwgaXNTcmdiRm9ybWF0QWxsb3dlZDogYm9vbGVhbikge1xuICAgIGNvbnN0IHdpZHRoID0ga3R4MkNvbnRhaW5lci5waXhlbFdpZHRoO1xuICAgIGNvbnN0IGhlaWdodCA9IGt0eDJDb250YWluZXIucGl4ZWxIZWlnaHQ7XG4gICAgY29uc3QgZmFjZUNvdW50ID0ga3R4MkNvbnRhaW5lci5mYWNlQ291bnQ7IC8vIGZhY2VDb3VudCBpcyA2IGlmIHRoZSB0cmFuc2NvZGVkIGRhdGEgaXMgYSBjdWJlIG1hcCAobm90IHN1cHBvcnQgeWV0KVxuXG4gICAgY29uc3QgaW1hZ2VEZXNjcyA9IGt0eDJDb250YWluZXIuZ2xvYmFsRGF0YT8uaW1hZ2VEZXNjcztcblxuICAgIGNvbnN0IGRmZCA9IGt0eDJDb250YWluZXIuZGF0YUZvcm1hdERlc2NyaXB0b3JbMF07XG4gICAgY29uc3QgY29tcHJlc3NlZFRleHR1cmVGb3JtYXQgPVxuICAgICAgZGZkLmNvbG9yTW9kZWwgPT09IEtIUl9ERl9NT0RFTF9VQVNUQyA/IENvbXByZXNzZWRUZXh0dXJlRm9ybWF0LlVBU1RDNHg0IDogQ29tcHJlc3NlZFRleHR1cmVGb3JtYXQuRVRDMVM7XG5cbiAgICBjb25zdCBoYXNBbHBoYSA9IHRoaXMuX19oYXNBbHBoYShkZmQsIGNvbXByZXNzZWRUZXh0dXJlRm9ybWF0KTtcbiAgICBjb25zdCBpc1ZpZGVvID0gZmFsc2U7XG5cbiAgICBjb25zdCB0cmFuc2NvZGVyTW9kdWxlID0gS1RYMlRleHR1cmVMb2FkZXIuX19tc2NUcmFuc2NvZGVyTW9kdWxlO1xuICAgIGNvbnN0IHRyYW5zY29kZXIgPVxuICAgICAgY29tcHJlc3NlZFRleHR1cmVGb3JtYXQgPT09IENvbXByZXNzZWRUZXh0dXJlRm9ybWF0LlVBU1RDNHg0XG4gICAgICAgID8gbmV3IHRyYW5zY29kZXJNb2R1bGUuVWFzdGNJbWFnZVRyYW5zY29kZXIoKVxuICAgICAgICA6IG5ldyB0cmFuc2NvZGVyTW9kdWxlLkJhc2lzTHpFdGMxc0ltYWdlVHJhbnNjb2RlcigpO1xuICAgIGNvbnN0IHRleHR1cmVGb3JtYXQgPVxuICAgICAgY29tcHJlc3NlZFRleHR1cmVGb3JtYXQgPT09IENvbXByZXNzZWRUZXh0dXJlRm9ybWF0LlVBU1RDNHg0XG4gICAgICAgID8gdHJhbnNjb2Rlck1vZHVsZS5UZXh0dXJlRm9ybWF0LlVBU1RDNHg0XG4gICAgICAgIDogdHJhbnNjb2Rlck1vZHVsZS5UZXh0dXJlRm9ybWF0LkVUQzFTO1xuXG4gICAgY29uc3QgeyB0cmFuc2NvZGVUYXJnZXRTdHIsIGNvbXByZXNzaW9uVGV4dHVyZVR5cGUgfSA9XG4gICAgICBlbmdpbmUuZW5naW5lU3RhdGUuY3VycmVudFJlbmRlckJhY2tlbmQgPT09IFJlbmRlckJhY2tlbmQuV2ViR1BVXG4gICAgICAgID8gdGhpcy5fX2dldERldmljZURlcGVuZGVudFBhcmFtZXRlcnNXZWJHUFUoZW5naW5lLCBoYXNBbHBoYSlcbiAgICAgICAgOiB0aGlzLl9fZ2V0RGV2aWNlRGVwZW5kZW50UGFyYW1ldGVyc1dlYkdMKGVuZ2luZSwgaGFzQWxwaGEpO1xuXG4gICAgY29uc3QgdHJhbnNjb2RlVGFyZ2V0ID0gdHJhbnNjb2Rlck1vZHVsZS5UcmFuc2NvZGVUYXJnZXRbdHJhbnNjb2RlVGFyZ2V0U3RyXTtcblxuICAgIC8vIEFuIHNSR0IgdGV4dHVyZSBpcyB1cGxvYWRlZCBpbiB0aGUgc1JHQiB2YXJpYW50IG9mIGl0cyBmb3JtYXQgKHRoZSBzYW1lIGJsb2Nrcykgd2hlbiB0aGUgY2FsbGVyIGFsbG93cyBpdCwgc29cbiAgICAvLyB0aGF0IHRoZSBzYW1wbGVyIGRlY29kZXMgaXQuXG4gICAgY29uc3QgY29sb3JTcGFjZSA9IGNvbG9yU3BhY2VPZkt0eDJUcmFuc2ZlckZ1bmN0aW9uKGRmZC50cmFuc2ZlckZ1bmN0aW9uKTtcbiAgICBjb25zdCBzcmdiQ29tcHJlc3Npb25UZXh0dXJlVHlwZSA9XG4gICAgICBjb2xvclNwYWNlID09PSAnc3JnYicgJiYgaXNTcmdiRm9ybWF0QWxsb3dlZFxuICAgICAgICA/IGt0eDJTcmdiQ29tcHJlc3Npb25UZXh0dXJlVHlwZShcbiAgICAgICAgICAgIGNvbXByZXNzaW9uVGV4dHVyZVR5cGUsXG4gICAgICAgICAgICBlbmdpbmUuZW5naW5lU3RhdGUuY3VycmVudFJlbmRlckJhY2tlbmQgPT09IFJlbmRlckJhY2tlbmQuV2ViR1BVIHx8XG4gICAgICAgICAgICAgIChlbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuY3VycmVudFdlYkdMQ29udGV4dFdyYXBwZXIgYXMgV2ViR0xDb250ZXh0V3JhcHBlciB8IHVuZGVmaW5lZClcbiAgICAgICAgICAgICAgICA/LndlYmdsMkV4dENUUzN0Y1NyZ2IgIT0gbnVsbFxuICAgICAgICAgIClcbiAgICAgICAgOiB1bmRlZmluZWQ7XG5cbiAgICBjb25zdCBtaXBtYXBEYXRhOiBUZXh0dXJlRGF0YVtdID0gW107XG4gICAgY29uc3QgdHJhbnNjb2RlZERhdGEgPSB7XG4gICAgICB3aWR0aCxcbiAgICAgIGhlaWdodCxcbiAgICAgIGNvbXByZXNzaW9uVGV4dHVyZVR5cGU6IHNyZ2JDb21wcmVzc2lvblRleHR1cmVUeXBlID8/IGNvbXByZXNzaW9uVGV4dHVyZVR5cGUsXG4gICAgICBtaXBtYXBEYXRhLFxuICAgICAgbmVlZEdhbW1hQ29ycmVjdGlvbjogZGZkLnRyYW5zZmVyRnVuY3Rpb24gIT09IEtIUl9ERl9UUkFOU0ZFUl9TUkdCLFxuICAgICAgY29sb3JTcGFjZSxcbiAgICAgIC8qKiBXaGV0aGVyIHRoZSBkYXRhIGlzIHVwbG9hZGVkIGluIGFuIHNSR0IgZm9ybWF0LCB3aGljaCB0aGUgc2FtcGxlciBkZWNvZGVzLiAqL1xuICAgICAgaXNTcmdiRm9ybWF0OiBzcmdiQ29tcHJlc3Npb25UZXh0dXJlVHlwZSAhPSBudWxsLFxuICAgIH07XG5cbiAgICBmb3IgKGxldCBsZXZlbCA9IDA7IGxldmVsIDwga3R4MkNvbnRhaW5lci5sZXZlbHMubGVuZ3RoOyBsZXZlbCsrKSB7XG4gICAgICBjb25zdCBsZXZlbFdpZHRoID0gTWF0aC5tYXgoMSwgd2lkdGggPj4gbGV2ZWwpO1xuICAgICAgY29uc3QgbGV2ZWxIZWlnaHQgPSBNYXRoLm1heCgxLCBoZWlnaHQgPj4gbGV2ZWwpO1xuXG4gICAgICBjb25zdCBpbWFnZUluZm8gPSBuZXcgdHJhbnNjb2Rlck1vZHVsZS5JbWFnZUluZm8odGV4dHVyZUZvcm1hdCwgbGV2ZWxXaWR0aCwgbGV2ZWxIZWlnaHQsIGxldmVsKTtcblxuICAgICAgbGV0IGxldmVsQnVmZmVyOiBVaW50OEFycmF5PEFycmF5QnVmZmVyPiA9IGt0eDJDb250YWluZXIubGV2ZWxzW2xldmVsXS5sZXZlbERhdGE7XG4gICAgICBjb25zdCBsZXZlbFVuY29tcHJlc3NlZEJ5dGVMZW5ndGggPSBrdHgyQ29udGFpbmVyLmxldmVsc1tsZXZlbF0udW5jb21wcmVzc2VkQnl0ZUxlbmd0aDtcbiAgICAgIC8vIFRoZSBieXRlIGxlbmd0aCBvZiBvbmUgZmFjZSBvZiB0aGlzIGxldmVsLCB1c2VkIG9ubHkgZm9yIFVBU1RDIChFVEMxUyB0YWtlcyB0aGUgc2xpY2VzIGZyb20gaW1hZ2VEZXNjcykuXG4gICAgICAvLyBJdCBpcyBub3QgY29tcHV0ZWQgZnJvbSBkZmQuYnl0ZXNQbGFuZVswXTogdGhlIEtUWDIgc3BlY2lmaWNhdGlvbiByZXF1aXJlcyBieXRlc1BsYW5lIHRvIGJlIDAgZm9yXG4gICAgICAvLyBzdXBlcmNvbXByZXNzZWQgZGF0YSwgYW5kIFVBU1RDIHRleHR1cmVzIGFyZSB1c3VhbGx5IFpzdGFuZGFyZCBzdXBlcmNvbXByZXNzZWQuXG4gICAgICBjb25zdCBsZXZlbEJ1ZmZlckJ5dGVMZW5ndGggPSBpbWFnZUluZm8ubnVtQmxvY2tzWCAqIGltYWdlSW5mby5udW1CbG9ja3NZICogVUFTVENfQkxPQ0tfQllURV9MRU5HVEg7XG5cbiAgICAgIGlmIChrdHgyQ29udGFpbmVyLnN1cGVyY29tcHJlc3Npb25TY2hlbWUgPT09IEtIUl9TVVBFUkNPTVBSRVNTSU9OX1pTVEQpIHtcbiAgICAgICAgbGV2ZWxCdWZmZXIgPSBuZXcgVWludDhBcnJheShcbiAgICAgICAgICBLVFgyVGV4dHVyZUxvYWRlci5fX3pzdGREZWNvZGVyLmRlY29kZShcbiAgICAgICAgICAgIG5ldyBVaW50OEFycmF5KGxldmVsQnVmZmVyLmJ1ZmZlciwgbGV2ZWxCdWZmZXIuYnl0ZU9mZnNldCwgbGV2ZWxCdWZmZXIuYnl0ZUxlbmd0aCksXG4gICAgICAgICAgICBsZXZlbFVuY29tcHJlc3NlZEJ5dGVMZW5ndGhcbiAgICAgICAgICApXG4gICAgICAgICk7XG4gICAgICB9XG5cbiAgICAgIGxldCBmYWNlQnVmZmVyQnl0ZU9mZnNldCA9IDA7XG4gICAgICBjb25zdCBmaXJzdEltYWdlRGVzY0luZGV4SW5MZXZlbCA9XG4gICAgICAgIGxldmVsICogTWF0aC5tYXgoa3R4MkNvbnRhaW5lci5sYXllckNvdW50LCAxKSAqIGZhY2VDb3VudCAqIE1hdGgubWF4KGt0eDJDb250YWluZXIucGl4ZWxEZXB0aCwgMSk7XG5cbiAgICAgIGZvciAobGV0IGZhY2VJbmRleCA9IDA7IGZhY2VJbmRleCA8IGZhY2VDb3VudDsgZmFjZUluZGV4KyspIHtcbiAgICAgICAgbGV0IGltYWdlRGVzYzogS1RYMkdsb2JhbERhdGFCYXNpc0xaSW1hZ2VEZXNjIHwgbnVsbCA9IG51bGw7XG4gICAgICAgIGxldCBmYWNlQnVmZmVyOiBVaW50OEFycmF5PEFycmF5QnVmZmVyPjtcbiAgICAgICAgaWYgKGt0eDJDb250YWluZXIuc3VwZXJjb21wcmVzc2lvblNjaGVtZSA9PT0gS0hSX1NVUEVSQ09NUFJFU1NJT05fQkFTSVNMWikge1xuICAgICAgICAgIGltYWdlRGVzYyA9IGltYWdlRGVzY3M/LltmaXJzdEltYWdlRGVzY0luZGV4SW5MZXZlbCArIGZhY2VJbmRleF0gYXMgS1RYMkdsb2JhbERhdGFCYXNpc0xaSW1hZ2VEZXNjO1xuXG4gICAgICAgICAgZmFjZUJ1ZmZlciA9IG5ldyBVaW50OEFycmF5KFxuICAgICAgICAgICAgbGV2ZWxCdWZmZXIuYnVmZmVyLFxuICAgICAgICAgICAgbGV2ZWxCdWZmZXIuYnl0ZU9mZnNldCArIGltYWdlRGVzYy5yZ2JTbGljZUJ5dGVPZmZzZXQsXG4gICAgICAgICAgICBpbWFnZURlc2MucmdiU2xpY2VCeXRlTGVuZ3RoICsgaW1hZ2VEZXNjLmFscGhhU2xpY2VCeXRlTGVuZ3RoXG4gICAgICAgICAgKTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBmYWNlQnVmZmVyID0gbmV3IFVpbnQ4QXJyYXkoXG4gICAgICAgICAgICBsZXZlbEJ1ZmZlci5idWZmZXIsXG4gICAgICAgICAgICBsZXZlbEJ1ZmZlci5ieXRlT2Zmc2V0ICsgZmFjZUJ1ZmZlckJ5dGVPZmZzZXQsXG4gICAgICAgICAgICBsZXZlbEJ1ZmZlckJ5dGVMZW5ndGhcbiAgICAgICAgICApO1xuICAgICAgICAgIGZhY2VCdWZmZXJCeXRlT2Zmc2V0ICs9IGxldmVsQnVmZmVyQnl0ZUxlbmd0aDtcbiAgICAgICAgfVxuXG4gICAgICAgIGxldCByZXN1bHQ6IFRyYW5zY29kZWRJbWFnZSB8IHVuZGVmaW5lZDtcbiAgICAgICAgaWYgKGNvbXByZXNzZWRUZXh0dXJlRm9ybWF0ID09PSBDb21wcmVzc2VkVGV4dHVyZUZvcm1hdC5VQVNUQzR4NCkge1xuICAgICAgICAgIGltYWdlSW5mby5mbGFncyA9IDA7XG4gICAgICAgICAgaW1hZ2VJbmZvLnJnYkJ5dGVPZmZzZXQgPSAwO1xuICAgICAgICAgIGltYWdlSW5mby5yZ2JCeXRlTGVuZ3RoID0gbGV2ZWxVbmNvbXByZXNzZWRCeXRlTGVuZ3RoO1xuICAgICAgICAgIGltYWdlSW5mby5hbHBoYUJ5dGVPZmZzZXQgPSAwO1xuICAgICAgICAgIGltYWdlSW5mby5hbHBoYUJ5dGVMZW5ndGggPSAwO1xuXG4gICAgICAgICAgcmVzdWx0ID0gKHRyYW5zY29kZXIgYXMgVWFzdGNJbWFnZVRyYW5zY29kZXIpLnRyYW5zY29kZUltYWdlKFxuICAgICAgICAgICAgdHJhbnNjb2RlVGFyZ2V0LFxuICAgICAgICAgICAgZmFjZUJ1ZmZlcixcbiAgICAgICAgICAgIGltYWdlSW5mbyxcbiAgICAgICAgICAgIDAsXG4gICAgICAgICAgICBoYXNBbHBoYSxcbiAgICAgICAgICAgIGlzVmlkZW9cbiAgICAgICAgICApO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIGNvbnN0IHNnZCA9IGt0eDJDb250YWluZXIuZ2xvYmFsRGF0YSBhcyBLVFgyR2xvYmFsRGF0YUJhc2lzTFo7XG4gICAgICAgICAgY29uc3QgYmFzaXNUcmFuc2NvZGVyID0gdHJhbnNjb2RlciBhcyBCYXNpc0x6RXRjMXNJbWFnZVRyYW5zY29kZXI7XG4gICAgICAgICAgYmFzaXNUcmFuc2NvZGVyLmRlY29kZVBhbGV0dGVzKHNnZC5lbmRwb2ludENvdW50LCBzZ2QuZW5kcG9pbnRzRGF0YSwgc2dkLnNlbGVjdG9yQ291bnQsIHNnZC5zZWxlY3RvcnNEYXRhKTtcbiAgICAgICAgICBiYXNpc1RyYW5zY29kZXIuZGVjb2RlVGFibGVzKHNnZC50YWJsZXNEYXRhKTtcblxuICAgICAgICAgIGltYWdlSW5mby5mbGFncyA9IGltYWdlRGVzYyEuaW1hZ2VGbGFncztcbiAgICAgICAgICBpbWFnZUluZm8ucmdiQnl0ZU9mZnNldCA9IDA7XG4gICAgICAgICAgaW1hZ2VJbmZvLnJnYkJ5dGVMZW5ndGggPSBpbWFnZURlc2MhLnJnYlNsaWNlQnl0ZUxlbmd0aDtcbiAgICAgICAgICBpbWFnZUluZm8uYWxwaGFCeXRlT2Zmc2V0ID0gaW1hZ2VEZXNjIS5hbHBoYVNsaWNlQnl0ZU9mZnNldCA+IDAgPyBpbWFnZURlc2MhLnJnYlNsaWNlQnl0ZUxlbmd0aCA6IDA7XG4gICAgICAgICAgaW1hZ2VJbmZvLmFscGhhQnl0ZUxlbmd0aCA9IGltYWdlRGVzYyEuYWxwaGFTbGljZUJ5dGVMZW5ndGg7XG5cbiAgICAgICAgICByZXN1bHQgPSBiYXNpc1RyYW5zY29kZXIudHJhbnNjb2RlSW1hZ2UodHJhbnNjb2RlVGFyZ2V0LCBmYWNlQnVmZmVyLCBpbWFnZUluZm8sIDAsIGlzVmlkZW8pO1xuICAgICAgICB9XG5cbiAgICAgICAgaWYgKHJlc3VsdD8udHJhbnNjb2RlZEltYWdlICE9IG51bGwpIHtcbiAgICAgICAgICBjb25zdCB0cmFuc2NvZGVkVGV4dHVyZUJ1ZmZlciA9IHJlc3VsdC50cmFuc2NvZGVkSW1hZ2UuZ2V0X3R5cGVkX21lbW9yeV92aWV3KCkuc2xpY2UoKTtcbiAgICAgICAgICByZXN1bHQudHJhbnNjb2RlZEltYWdlLmRlbGV0ZSgpO1xuXG4gICAgICAgICAgY29uc3QgbWlwbWFwID0ge1xuICAgICAgICAgICAgbGV2ZWwsXG4gICAgICAgICAgICB3aWR0aDogbGV2ZWxXaWR0aCxcbiAgICAgICAgICAgIGhlaWdodDogbGV2ZWxIZWlnaHQsXG4gICAgICAgICAgICBidWZmZXI6IHRyYW5zY29kZWRUZXh0dXJlQnVmZmVyLFxuICAgICAgICAgIH0gYXMgVGV4dHVyZURhdGE7XG4gICAgICAgICAgbWlwbWFwRGF0YS5wdXNoKG1pcG1hcCk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgY29uc3QgZm9ybWF0TmFtZSA9IGNvbXByZXNzZWRUZXh0dXJlRm9ybWF0ID09PSBDb21wcmVzc2VkVGV4dHVyZUZvcm1hdC5VQVNUQzR4NCA/ICdVQVNUQycgOiAnRVRDMVMnO1xuICAgICAgICAgIExvZ2dlci5kZWZhdWx0Lndhcm4oXG4gICAgICAgICAgICBgS1RYMlRleHR1cmVMb2FkZXI6IGZhaWxlZCB0byB0cmFuc2NvZGUgbGV2ZWwgJHtsZXZlbH0gKGZhY2UgJHtmYWNlSW5kZXh9LCAke2xldmVsV2lkdGh9eCR7bGV2ZWxIZWlnaHR9KSBvZiBhICR7Zm9ybWF0TmFtZX0gdGV4dHVyZSB0byAke3RyYW5zY29kZVRhcmdldFN0cn0uIFRoZSBsZXZlbCBpcyBza2lwcGVkLmBcbiAgICAgICAgICApO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuXG4gICAgcmV0dXJuIHRyYW5zY29kZWREYXRhO1xuICB9XG5cbiAgLyoqXG4gICAqIERldGVybWluZXMgd2hldGhlciB0aGUgdGV4dHVyZSBjb250YWlucyBhbHBoYSBjaGFubmVsIGRhdGEuXG4gICAqXG4gICAqIEZvciBVQVNUQzR4NCBmb3JtYXQsIGNoZWNrcyBpZiB0aGUgY2hhbm5lbCBJRCBpbmRpY2F0ZXMgUkdCQSBkYXRhLlxuICAgKiBGb3IgRVRDMVMgZm9ybWF0LCBjaGVja3MgaWYgYW55IHNhbXBsZSBjb250YWlucyBhbHBoYSBjaGFubmVsIGluZm9ybWF0aW9uLlxuICAgKlxuICAgKiBAcGFyYW0gZGZkIC0gVGhlIGRhdGEgZm9ybWF0IGRlc2NyaXB0b3IgZnJvbSB0aGUgS1RYMiBjb250YWluZXJcbiAgICogQHBhcmFtIGNvbXByZXNzZWRUZXh0dXJlRm9ybWF0IC0gVGhlIGNvbXByZXNzaW9uIGZvcm1hdCAoRVRDMVMgb3IgVUFTVEM0eDQpXG4gICAqIEByZXR1cm5zIFRydWUgaWYgdGhlIHRleHR1cmUgaGFzIGFscGhhIGNoYW5uZWwgZGF0YSwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIF9faGFzQWxwaGEoZGZkOiBLVFgyRGF0YUZvcm1hdERlc2NyaXB0b3JCYXNpY0Zvcm1hdCwgY29tcHJlc3NlZFRleHR1cmVGb3JtYXQ6IENvbXByZXNzZWRUZXh0dXJlRm9ybWF0KSB7XG4gICAgaWYgKGNvbXByZXNzZWRUZXh0dXJlRm9ybWF0ID09PSBDb21wcmVzc2VkVGV4dHVyZUZvcm1hdC5VQVNUQzR4NCkge1xuICAgICAgcmV0dXJuIEtUWDJUZXh0dXJlTG9hZGVyLl9fZ2V0Q2hhbm5lbFR5cGUoZGZkLnNhbXBsZXNbMF0pID09PSBLVFgyQ2hhbm5lbFVBU1RDLlJHQkE7XG4gICAgfVxuICAgIHJldHVybiAoXG4gICAgICBkZmQuc2FtcGxlcy5sZW5ndGggPT09IDIgJiZcbiAgICAgIChLVFgyVGV4dHVyZUxvYWRlci5fX2dldENoYW5uZWxUeXBlKGRmZC5zYW1wbGVzWzBdKSA9PT0gS1RYMkNoYW5uZWxFVEMxUy5BQUEgfHxcbiAgICAgICAgS1RYMlRleHR1cmVMb2FkZXIuX19nZXRDaGFubmVsVHlwZShkZmQuc2FtcGxlc1sxXSkgPT09IEtUWDJDaGFubmVsRVRDMVMuQUFBKVxuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogUmV0dXJucyB0aGUgS0hSX0RGIGNoYW5uZWwgSUQgb2YgYSBERkQgc2FtcGxlLlxuICAgKlxuICAgKiBrdHgtcGFyc2UgdjIgcmVuYW1lZCB0aGUgZm9ybWVyIGBjaGFubmVsSURgIHByb3BlcnR5IHRvIGBjaGFubmVsVHlwZWAuXG4gICAqIFRoZSBwcm9wZXJ0eSBpcyByZWFkIGluIGEgdmVyc2lvbiB0b2xlcmFudCB3YXkgc28gdGhhdCBib3RoIGt0eC1wYXJzZVxuICAgKiBnZW5lcmF0aW9ucyBrZWVwIHdvcmtpbmcgZm9yIGNvbnN1bWVycyB0aGF0IHN1cHBseSBjdXN0b20gREZEIHNhbXBsZXMuXG4gICAqXG4gICAqIEBwYXJhbSBzYW1wbGUgLSBBIGJhc2ljIGZvcm1hdCBzYW1wbGUgb2YgdGhlIGRhdGEgZm9ybWF0IGRlc2NyaXB0b3JcbiAgICogQHJldHVybnMgVGhlIG51bWVyaWMgS0hSX0RGIGNoYW5uZWwgSURcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0Q2hhbm5lbFR5cGUoc2FtcGxlOiBLVFgyQmFzaWNGb3JtYXRTYW1wbGUpIHtcbiAgICBjb25zdCB2ZXJzaW9uVG9sZXJhbnRTYW1wbGUgPSBzYW1wbGUgYXMgdW5rbm93biBhcyB7IGNoYW5uZWxUeXBlPzogbnVtYmVyOyBjaGFubmVsSUQ/OiBudW1iZXIgfTtcbiAgICByZXR1cm4gdmVyc2lvblRvbGVyYW50U2FtcGxlLmNoYW5uZWxUeXBlID8/IHZlcnNpb25Ub2xlcmFudFNhbXBsZS5jaGFubmVsSUQgPz8gMDtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUFBO0FBQUEsRUFDRTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUtBO0FBQUEsT0FDSztBQUNQLFNBQVMsbUJBQW1CO0FBQzVCO0FBQUEsRUFDRTtBQUFBLE9BRUs7QUFDUCxTQUFTLHFCQUFxQjtBQUU5QixTQUFTLGNBQWM7QUFrQnZCLElBQU0sbUJBQW1CO0FBQUEsRUFDdkIsS0FBSztBQUFBLEVBQ0wsS0FBSztBQUFBLEVBQ0wsS0FBSztBQUFBLEVBQ0wsS0FBSztBQUNQO0FBQ0EsSUFBTSxtQkFBbUI7QUFBQSxFQUN2QixLQUFLO0FBQUEsRUFDTCxNQUFNO0FBQUEsRUFDTixLQUFLO0FBQUEsRUFDTCxNQUFNO0FBQ1I7QUFFQSxJQUFNLDBCQUEwQjtBQUFBLEVBQzlCLE9BQU87QUFBQSxFQUNQLFVBQVU7QUFDWjtBQU9PLFNBQVMsaUNBQWlDLGtCQUF5RDtBQUN4RyxNQUFJLHFCQUFxQixzQkFBc0I7QUFDN0MsV0FBTztBQUFBLEVBQ1Q7QUFDQSxNQUFJLHFCQUFxQix3QkFBd0I7QUFDL0MsV0FBTztBQUFBLEVBQ1Q7QUFDQSxTQUFPO0FBQ1Q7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Q0EsT0FBTztBQUFBLFlBQ1AsUUFBUTtBQUFBLFlBQ1IsUUFBUTtBQUFBLFVBQ1Y7QUFDQSxxQkFBVyxLQUFLLE1BQU07QUFBQSxRQUN4QixPQUFPO0FBQ0wsZ0JBQU0sYUFBYSw0QkFBNEIsd0JBQXdCLFdBQVcsVUFBVTtBQUM1RixpQkFBTyxRQUFRO0FBQUEsWUFDYixnREFBZ0QsS0FBSyxVQUFVLFNBQVMsS0FBSyxVQUFVLElBQUksV0FBVyxVQUFVLFVBQVUsZUFBZSxrQkFBa0I7QUFBQSxVQUM3SjtBQUFBLFFBQ0Y7QUFBQSxNQUNGO0FBQUEsSUFDRjtBQUVBLFdBQU87QUFBQSxFQUNUO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBYVFLLEdBQVcsS0FBMEMseUJBQWtEO0FBQzdHLFFBQUksNEJBQTRCLHdCQUF3QixVQUFVO0FBQ2hFLGFBQU8sbUJBQWtCQyxHQUFpQixJQUFJLFFBQVEsQ0FBQyxDQUFDLE1BQU0saUJBQWlCO0FBQUEsSUFDakY7QUFDQSxXQUNFLElBQUksUUFBUSxXQUFXLE1BQ3RCLG1CQUFrQkEsR0FBaUIsSUFBSSxRQUFRLENBQUMsQ0FBQyxNQUFNLGlCQUFpQixPQUN2RSxtQkFBa0JBLEdBQWlCLElBQUksUUFBUSxDQUFDLENBQUMsTUFBTSxpQkFBaUI7QUFBQSxFQUU5RTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQWFBLE9BQWVBLEdBQWlCLFFBQStCO0FBN2tCakU7QUE4a0JJLFVBQU0sd0JBQXdCO0FBQzlCLFlBQU8saUNBQXNCLGdCQUF0QixZQUFxQyxzQkFBc0IsY0FBM0QsWUFBd0U7QUFBQSxFQUNqRjtBQUNGOyIsCiAgIm5hbWVzIjogWyJfX21zY1RyYW5zY29kZXJQcm9taXNlIiwgIl9fbG9hZE1TQ1RyYW5zY29kZXIiLCAiX19pbnN0YW5jZSIsICJfX3BhcnNlIiwgIl9fenN0ZERlY29kZXIiLCAiX190cmFuc2NvZGVEYXRhIiwgIl9fbXNjVHJhbnNjb2Rlck1vZHVsZSIsICJfX2dldERldmljZURlcGVuZGVudFBhcmFtZXRlcnNXZWJHTCIsICJfX2dldERldmljZURlcGVuZGVudFBhcmFtZXRlcnNXZWJHUFUiLCAiX19oYXNBbHBoYSIsICJfX2dldENoYW5uZWxUeXBlIl0KfQo=
