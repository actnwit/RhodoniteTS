// src/webgl/textureLoader/KTX2TextureLoader.ts
import {
  KHR_DF_MODEL_UASTC,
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
    this.eG = this.hG();
  }
  /**
   * Gets the singleton instance of KTX2TextureLoader.
   *
   * @returns The singleton KTX2TextureLoader instance
   */
  static getInstance() {
    if (!this.kj) {
      this.kj = new _KTX2TextureLoader();
    }
    return this.kj;
  }
  /**
   * Transcodes a KTX2 texture from the provided byte array.
   *
   * This method parses the KTX2 container, validates its format constraints,
   * and transcodes the texture data to a format suitable for the current GPU.
   *
   * @param uint8Array - The KTX2 texture data as a Uint8Array
   * @returns A promise that resolves to the transcoded texture data
   * @throws Error if the texture format is not supported (3D textures, array textures, or cube textures)
   *
   * @example
   * ```typescript
   * const ktx2Data = new Uint8Array(buffer);
   * const textureData = await loader.transcode(ktx2Data);
   * ```
   */
  transcode(engine, uint8Array) {
    const ktx2Container = this.iG(uint8Array);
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
      if (_KTX2TextureLoader.cG == null) {
        _KTX2TextureLoader.cG = new ZSTDDecoder();
      }
      return _KTX2TextureLoader.cG.init().then(() => {
        return this.eG.then(() => {
          return this.gG(engine, ktx2Container);
        });
      });
    }
    return this.eG.then(() => {
      return this.gG(engine, ktx2Container);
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
  hG() {
    return new Promise((resolve) => {
      if (_KTX2TextureLoader.dG) {
        resolve();
      }
      MSC_TRANSCODER().then((transcoderModule) => {
        transcoderModule.initTranscoders();
        _KTX2TextureLoader.dG = transcoderModule;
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
  jG(engine, hasAlpha) {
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
  kG(engine, hasAlpha) {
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
  iG(uint8Array) {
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
   * @returns The transcoded texture data with all mipmap levels
   * @private
   */
  gG(engine, ktx2Container) {
    var _a;
    const width = ktx2Container.pixelWidth;
    const height = ktx2Container.pixelHeight;
    const faceCount = ktx2Container.faceCount;
    const imageDescs = (_a = ktx2Container.globalData) == null ? void 0 : _a.imageDescs;
    const dfd = ktx2Container.dataFormatDescriptor[0];
    const compressedTextureFormat = dfd.colorModel === KHR_DF_MODEL_UASTC ? CompressedTextureFormat.UASTC4x4 : CompressedTextureFormat.ETC1S;
    const hasAlpha = this.lG(dfd, compressedTextureFormat);
    const isVideo = false;
    const transcoderModule = _KTX2TextureLoader.dG;
    const transcoder = compressedTextureFormat === CompressedTextureFormat.UASTC4x4 ? new transcoderModule.UastcImageTranscoder() : new transcoderModule.BasisLzEtc1sImageTranscoder();
    const textureFormat = compressedTextureFormat === CompressedTextureFormat.UASTC4x4 ? transcoderModule.TextureFormat.UASTC4x4 : transcoderModule.TextureFormat.ETC1S;
    const { transcodeTargetStr, compressionTextureType } = engine.engineState.currentRenderBackend === RenderBackend.WebGPU ? this.kG(engine, hasAlpha) : this.jG(engine, hasAlpha);
    const transcodeTarget = transcoderModule.TranscodeTarget[transcodeTargetStr];
    const mipmapData = [];
    const transcodedData = {
      width,
      height,
      compressionTextureType,
      mipmapData,
      needGammaCorrection: dfd.transferFunction !== KHR_DF_TRANSFER_SRGB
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
          _KTX2TextureLoader.cG.decode(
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
  lG(dfd, compressedTextureFormat) {
    if (compressedTextureFormat === CompressedTextureFormat.UASTC4x4) {
      return _KTX2TextureLoader.fG(dfd.samples[0]) === KTX2ChannelUASTC.RGBA;
    }
    return dfd.samples.length === 2 && (_KTX2TextureLoader.fG(dfd.samples[0]) === KTX2ChannelETC1S.AAA || _KTX2TextureLoader.fG(dfd.samples[1]) === KTX2ChannelETC1S.AAA);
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
  static fG(sample) {
    var _a, _b;
    const versionTolerantSample = sample;
    return (_b = (_a = versionTolerantSample.channelType) != null ? _a : versionTolerantSample.channelID) != null ? _b : 0;
  }
};
export {
  KTX2TextureLoader
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdsL3RleHR1cmVMb2FkZXIvS1RYMlRleHR1cmVMb2FkZXIudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7XG4gIEtIUl9ERl9NT0RFTF9VQVNUQyxcbiAgS0hSX0RGX1RSQU5TRkVSX1NSR0IsXG4gIEtIUl9TVVBFUkNPTVBSRVNTSU9OX0JBU0lTTFosXG4gIEtIUl9TVVBFUkNPTVBSRVNTSU9OX1pTVEQsXG4gIHR5cGUgS1RYMkJhc2ljRm9ybWF0U2FtcGxlLFxuICB0eXBlIEtUWDJDb250YWluZXIsXG4gIHR5cGUgS1RYMkRhdGFGb3JtYXREZXNjcmlwdG9yQmFzaWNGb3JtYXQsXG4gIHR5cGUgS1RYMkdsb2JhbERhdGFCYXNpc0xaLFxuICByZWFkLFxufSBmcm9tICdrdHgtcGFyc2UnO1xuaW1wb3J0IHsgWlNURERlY29kZXIgfSBmcm9tICd6c3RkZGVjJztcbmltcG9ydCB7XG4gIENvbXByZXNzaW9uVGV4dHVyZVR5cGUsXG4gIHR5cGUgQ29tcHJlc3Npb25UZXh0dXJlVHlwZUVudW0sXG59IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvQ29tcHJlc3Npb25UZXh0dXJlVHlwZSc7XG5pbXBvcnQgeyBSZW5kZXJCYWNrZW5kIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9SZW5kZXJCYWNrZW5kJztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vbWlzYy9Mb2dnZXInO1xuaW1wb3J0IHR5cGUgeyBUZXh0dXJlRGF0YSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnknO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHR5cGUge1xuICBCYXNpc0x6RXRjMXNJbWFnZVRyYW5zY29kZXIsXG4gIE1TQ19UUkFOU0NPREVSX1RZUEUsXG4gIE1zY1RyYW5zY29kZXJNb2R1bGUsXG4gIFRyYW5zY29kZWRJbWFnZSxcbiAgVWFzdGNJbWFnZVRyYW5zY29kZXIsXG59IGZyb20gJy4uLy4uL3R5cGVzL0tUWDJUZXh0dXJlJztcbmltcG9ydCB0eXBlIHsgV2ViR0xDb250ZXh0V3JhcHBlciB9IGZyb20gJy4uL2NvbnRleHQvV2ViR0xDb250ZXh0V3JhcHBlcic7XG5cbi8qKlxuICogS0hSX0RGIGNoYW5uZWwgSURzIHVzZWQgYnkgdGhlIGRhdGEgZm9ybWF0IGRlc2NyaXB0b3JzIG9mIEJhc2lzIFVuaXZlcnNhbCB0ZXh0dXJlcy5cbiAqXG4gKiBUaGVzZSB2YWx1ZXMgYXJlIGRlZmluZWQgYnkgdGhlIEtUWDIgc3BlY2lmaWNhdGlvbiAoS0hSX0RGX0NIQU5ORUxfKikgYW5kIGFyZSBrZXB0XG4gKiBsb2NhbCBiZWNhdXNlIGt0eC1wYXJzZSB2MiBubyBsb25nZXIgZXhwb3J0cyB0aGUgZGVkaWNhdGVkIGVudW1zIGZvciB0aGVtLlxuICovXG5jb25zdCBLVFgyQ2hhbm5lbEVUQzFTID0ge1xuICBSR0I6IDAsXG4gIFJSUjogMyxcbiAgR0dHOiA0LFxuICBBQUE6IDE1LFxufSBhcyBjb25zdDtcbmNvbnN0IEtUWDJDaGFubmVsVUFTVEMgPSB7XG4gIFJHQjogMCxcbiAgUkdCQTogMyxcbiAgUlJSOiA0LFxuICBSUlJHOiA1LFxufSBhcyBjb25zdDtcblxuY29uc3QgQ29tcHJlc3NlZFRleHR1cmVGb3JtYXQgPSB7XG4gIEVUQzFTOiAwLFxuICBVQVNUQzR4NDogMSxcbn0gYXMgY29uc3Q7XG50eXBlIENvbXByZXNzZWRUZXh0dXJlRm9ybWF0ID0gKHR5cGVvZiBDb21wcmVzc2VkVGV4dHVyZUZvcm1hdClba2V5b2YgdHlwZW9mIENvbXByZXNzZWRUZXh0dXJlRm9ybWF0XTtcblxuLyoqIEJ5dGVzIHBlciA0eDQgYmxvY2sgb2YgVUFTVEMuICovXG5jb25zdCBVQVNUQ19CTE9DS19CWVRFX0xFTkdUSCA9IDE2O1xuXG5jb25zdCBUcmFuc2NvZGVUYXJnZXQgPSB7XG4gIEVUQzFfUkdCOiAnRVRDMV9SR0InLFxuICBCQzFfUkdCOiAnQkMxX1JHQicsXG4gIEJDNF9SOiAnQkM0X1InLFxuICBCQzVfUkc6ICdCQzVfUkcnLFxuICBCQzNfUkdCQTogJ0JDM19SR0JBJyxcbiAgUFZSVEMxXzRfUkdCOiAnUFZSVEMxXzRfUkdCJyxcbiAgUFZSVEMxXzRfUkdCQTogJ1BWUlRDMV80X1JHQkEnLFxuICBCQzdfUkdCQTogJ0JDN19SR0JBJyxcbiAgQkM3X002X1JHQjogJ0JDN19NNl9SR0InLFxuICBCQzdfTTVfUkdCQTogJ0JDN19NNV9SR0JBJyxcbiAgRVRDMl9SR0JBOiAnRVRDMl9SR0JBJyxcbiAgQVNUQ180eDRfUkdCQTogJ0FTVENfNHg0X1JHQkEnLFxuICBSR0JBMzI6ICdSR0JBMzInLFxuICBSR0I1NjU6ICdSR0I1NjUnLFxuICBCR1I1NjU6ICdCR1I1NjUnLFxuICBSR0JBNDQ0NDogJ1JHQkE0NDQ0JyxcbiAgUFZSVEMyXzRfUkdCOiAnUFZSVEMyXzRfUkdCJyxcbiAgUFZSVEMyXzRfUkdCQTogJ1BWUlRDMl80X1JHQkEnLFxuICBFQUNfUjExOiAnRUFDX1IxMScsXG4gIEVBQ19SRzExOiAnRUFDX1JHMTEnLFxufSBhcyBjb25zdDtcbnR5cGUgVHJhbnNjb2RlVGFyZ2V0ID0gKHR5cGVvZiBUcmFuc2NvZGVUYXJnZXQpW2tleW9mIHR5cGVvZiBUcmFuc2NvZGVUYXJnZXRdO1xuXG5pbnRlcmZhY2UgS1RYMkdsb2JhbERhdGFCYXNpc0xaSW1hZ2VEZXNjIHtcbiAgaW1hZ2VGbGFnczogbnVtYmVyO1xuICByZ2JTbGljZUJ5dGVPZmZzZXQ6IG51bWJlcjtcbiAgcmdiU2xpY2VCeXRlTGVuZ3RoOiBudW1iZXI7XG4gIGFscGhhU2xpY2VCeXRlT2Zmc2V0OiBudW1iZXI7XG4gIGFscGhhU2xpY2VCeXRlTGVuZ3RoOiBudW1iZXI7XG59XG5cbmRlY2xhcmUgY29uc3QgTVNDX1RSQU5TQ09ERVI6IE1TQ19UUkFOU0NPREVSX1RZUEU7XG5cbi8qKlxuICogQSB0ZXh0dXJlIGxvYWRlciBmb3IgS1RYMiBmb3JtYXQgZmlsZXMgdGhhdCBoYW5kbGVzIHRyYW5zY29kaW5nIG9mIGNvbXByZXNzZWQgdGV4dHVyZSBkYXRhLlxuICpcbiAqIEtUWDIgaXMgYSBjb250YWluZXIgZm9ybWF0IGZvciBHUFUgdGV4dHVyZXMgdGhhdCBzdXBwb3J0cyB2YXJpb3VzIGNvbXByZXNzaW9uIGZvcm1hdHNcbiAqIGluY2x1ZGluZyBCYXNpcyBVbml2ZXJzYWwgKEVUQzFTIGFuZCBVQVNUQykuIFRoaXMgbG9hZGVyIGNhbiB0cmFuc2NvZGUgS1RYMiB0ZXh0dXJlc1xuICogdG8gZGV2aWNlLXNwZWNpZmljIGZvcm1hdHMgYmFzZWQgb24gYXZhaWxhYmxlIEdQVSBleHRlbnNpb25zLlxuICpcbiAqIFRoZSBsb2FkZXIgc3VwcG9ydHM6XG4gKiAtIEVUQzFTIGFuZCBVQVNUQzR4NCBjb21wcmVzc2VkIGZvcm1hdHNcbiAqIC0gTXVsdGlwbGUgdGFyZ2V0IGZvcm1hdHMgKEFTVEMsIEJDLCBFVEMsIFBWUlRDLCBldGMuKVxuICogLSBaU1REIHN1cGVyY29tcHJlc3Npb25cbiAqIC0gTWlwbWFwIGdlbmVyYXRpb25cbiAqIC0gQm90aCBXZWJHTCBhbmQgV2ViR1BVIHJlbmRlcmluZyBjb250ZXh0c1xuICpcbiAqIEBleGFtcGxlXG4gKiBgYGB0eXBlc2NyaXB0XG4gKiBjb25zdCBsb2FkZXIgPSBLVFgyVGV4dHVyZUxvYWRlci5nZXRJbnN0YW5jZSgpO1xuICogY29uc3QgdGV4dHVyZURhdGEgPSBhd2FpdCBsb2FkZXIudHJhbnNjb2RlKGt0eDJBcnJheUJ1ZmZlcik7XG4gKiBgYGBcbiAqL1xuZXhwb3J0IGNsYXNzIEtUWDJUZXh0dXJlTG9hZGVyIHtcbiAgcHJpdmF0ZSBzdGF0aWMgX19pbnN0YW5jZTogS1RYMlRleHR1cmVMb2FkZXI7XG5cbiAgLy8gVE9ETzogY3JlYXRlIHR5cGUgb2YgX19tc2NUcmFuc2NvZGVyTW9kdWxlXG4gIHByaXZhdGUgc3RhdGljIF9fbXNjVHJhbnNjb2Rlck1vZHVsZTogTXNjVHJhbnNjb2Rlck1vZHVsZTtcbiAgcHJpdmF0ZSBzdGF0aWMgX196c3RkRGVjb2RlcjogWlNURERlY29kZXI7XG5cbiAgcHJpdmF0ZSBfX21zY1RyYW5zY29kZXJQcm9taXNlOiBQcm9taXNlPHZvaWQ+O1xuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgbmV3IEtUWDJUZXh0dXJlTG9hZGVyIGluc3RhbmNlLlxuICAgKlxuICAgKiBJbml0aWFsaXplcyB0aGUgTVNDIHRyYW5zY29kZXIgbW9kdWxlIHJlcXVpcmVkIGZvciB0ZXh0dXJlIHRyYW5zY29kaW5nLlxuICAgKiBMb2dzIGFuIGVycm9yIGlmIHRoZSBNU0NfVFJBTlNDT0RFUiBmdW5jdGlvbiBpcyBub3QgYXZhaWxhYmxlLlxuICAgKi9cbiAgY29uc3RydWN0b3IoKSB7XG4gICAgaWYgKHR5cGVvZiBNU0NfVFJBTlNDT0RFUiA9PT0gJ3VuZGVmaW5lZCcpIHtcbiAgICAgIExvZ2dlci5kZWZhdWx0LmVycm9yKCdGYWlsZWQgdG8gY2FsbCBNU0NfVFJBTlNDT0RFUigpIGZ1bmN0aW9uLiBQbGVhc2UgY2hlY2sgdG8gaW1wb3J0IG1zY19iYXNpc190cmFuc2NvZGVyLmpzLicpO1xuICAgIH1cbiAgICB0aGlzLl9fbXNjVHJhbnNjb2RlclByb21pc2UgPSB0aGlzLl9fbG9hZE1TQ1RyYW5zY29kZXIoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBzaW5nbGV0b24gaW5zdGFuY2Ugb2YgS1RYMlRleHR1cmVMb2FkZXIuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBzaW5nbGV0b24gS1RYMlRleHR1cmVMb2FkZXIgaW5zdGFuY2VcbiAgICovXG4gIHN0YXRpYyBnZXRJbnN0YW5jZSgpIHtcbiAgICBpZiAoIXRoaXMuX19pbnN0YW5jZSkge1xuICAgICAgdGhpcy5fX2luc3RhbmNlID0gbmV3IEtUWDJUZXh0dXJlTG9hZGVyKCk7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9faW5zdGFuY2U7XG4gIH1cblxuICAvKipcbiAgICogVHJhbnNjb2RlcyBhIEtUWDIgdGV4dHVyZSBmcm9tIHRoZSBwcm92aWRlZCBieXRlIGFycmF5LlxuICAgKlxuICAgKiBUaGlzIG1ldGhvZCBwYXJzZXMgdGhlIEtUWDIgY29udGFpbmVyLCB2YWxpZGF0ZXMgaXRzIGZvcm1hdCBjb25zdHJhaW50cyxcbiAgICogYW5kIHRyYW5zY29kZXMgdGhlIHRleHR1cmUgZGF0YSB0byBhIGZvcm1hdCBzdWl0YWJsZSBmb3IgdGhlIGN1cnJlbnQgR1BVLlxuICAgKlxuICAgKiBAcGFyYW0gdWludDhBcnJheSAtIFRoZSBLVFgyIHRleHR1cmUgZGF0YSBhcyBhIFVpbnQ4QXJyYXlcbiAgICogQHJldHVybnMgQSBwcm9taXNlIHRoYXQgcmVzb2x2ZXMgdG8gdGhlIHRyYW5zY29kZWQgdGV4dHVyZSBkYXRhXG4gICAqIEB0aHJvd3MgRXJyb3IgaWYgdGhlIHRleHR1cmUgZm9ybWF0IGlzIG5vdCBzdXBwb3J0ZWQgKDNEIHRleHR1cmVzLCBhcnJheSB0ZXh0dXJlcywgb3IgY3ViZSB0ZXh0dXJlcylcbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHlwZXNjcmlwdFxuICAgKiBjb25zdCBrdHgyRGF0YSA9IG5ldyBVaW50OEFycmF5KGJ1ZmZlcik7XG4gICAqIGNvbnN0IHRleHR1cmVEYXRhID0gYXdhaXQgbG9hZGVyLnRyYW5zY29kZShrdHgyRGF0YSk7XG4gICAqIGBgYFxuICAgKi9cbiAgdHJhbnNjb2RlKGVuZ2luZTogRW5naW5lLCB1aW50OEFycmF5OiBVaW50OEFycmF5KSB7XG4gICAgY29uc3Qga3R4MkNvbnRhaW5lciA9IHRoaXMuX19wYXJzZSh1aW50OEFycmF5KTtcblxuICAgIGlmIChrdHgyQ29udGFpbmVyLnBpeGVsRGVwdGggPiAwKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ09ubHkgMkQgdGV4dHVyZXMgYXJlIGN1cnJlbnRseSBzdXBwb3J0ZWQnKTtcbiAgICB9XG5cbiAgICBpZiAoa3R4MkNvbnRhaW5lci5sYXllckNvdW50ID4gMSkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdBcnJheSB0ZXh0dXJlcyBhcmUgbm90IGN1cnJlbnRseSBzdXBwb3J0ZWQnKTtcbiAgICB9XG5cbiAgICBpZiAoa3R4MkNvbnRhaW5lci5mYWNlQ291bnQgPiAxKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ0N1YmUgdGV4dHVyZXMgYXJlIG5vdCBjdXJyZW50bHkgc3VwcG9ydGVkJyk7XG4gICAgfVxuXG4gICAgaWYgKGt0eDJDb250YWluZXIuc3VwZXJjb21wcmVzc2lvblNjaGVtZSA9PT0gS0hSX1NVUEVSQ09NUFJFU1NJT05fWlNURCkge1xuICAgICAgaWYgKEtUWDJUZXh0dXJlTG9hZGVyLl9fenN0ZERlY29kZXIgPT0gbnVsbCkge1xuICAgICAgICBLVFgyVGV4dHVyZUxvYWRlci5fX3pzdGREZWNvZGVyID0gbmV3IFpTVEREZWNvZGVyKCk7XG4gICAgICB9XG5cbiAgICAgIHJldHVybiBLVFgyVGV4dHVyZUxvYWRlci5fX3pzdGREZWNvZGVyLmluaXQoKS50aGVuKCgpID0+IHtcbiAgICAgICAgcmV0dXJuIHRoaXMuX19tc2NUcmFuc2NvZGVyUHJvbWlzZS50aGVuKCgpID0+IHtcbiAgICAgICAgICByZXR1cm4gdGhpcy5fX3RyYW5zY29kZURhdGEoZW5naW5lLCBrdHgyQ29udGFpbmVyKTtcbiAgICAgICAgfSk7XG4gICAgICB9KTtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX19tc2NUcmFuc2NvZGVyUHJvbWlzZS50aGVuKCgpID0+IHtcbiAgICAgIHJldHVybiB0aGlzLl9fdHJhbnNjb2RlRGF0YShlbmdpbmUsIGt0eDJDb250YWluZXIpO1xuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIExvYWRzIGFuZCBpbml0aWFsaXplcyB0aGUgTVNDIChCYXNpcyBVbml2ZXJzYWwpIHRyYW5zY29kZXIgbW9kdWxlLlxuICAgKlxuICAgKiBUaGlzIG1ldGhvZCBlbnN1cmVzIHRoZSB0cmFuc2NvZGVyIGlzIGxvYWRlZCBvbmx5IG9uY2UgYW5kIGluaXRpYWxpemVzXG4gICAqIHRoZSB0cmFuc2NvZGVyIGZ1bmN0aW9ucyByZXF1aXJlZCBmb3IgdGV4dHVyZSBkZWNvbXByZXNzaW9uLlxuICAgKlxuICAgKiBAcmV0dXJucyBBIHByb21pc2UgdGhhdCByZXNvbHZlcyB3aGVuIHRoZSB0cmFuc2NvZGVyIGlzIHJlYWR5XG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIF9fbG9hZE1TQ1RyYW5zY29kZXIoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgcmV0dXJuIG5ldyBQcm9taXNlKHJlc29sdmUgPT4ge1xuICAgICAgaWYgKEtUWDJUZXh0dXJlTG9hZGVyLl9fbXNjVHJhbnNjb2Rlck1vZHVsZSkge1xuICAgICAgICByZXNvbHZlKCk7XG4gICAgICB9XG5cbiAgICAgIE1TQ19UUkFOU0NPREVSKCkudGhlbigodHJhbnNjb2Rlck1vZHVsZTogTXNjVHJhbnNjb2Rlck1vZHVsZSkgPT4ge1xuICAgICAgICB0cmFuc2NvZGVyTW9kdWxlLmluaXRUcmFuc2NvZGVycygpO1xuICAgICAgICBLVFgyVGV4dHVyZUxvYWRlci5fX21zY1RyYW5zY29kZXJNb2R1bGUgPSB0cmFuc2NvZGVyTW9kdWxlO1xuICAgICAgICByZXNvbHZlKCk7XG4gICAgICB9KTtcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZXRlcm1pbmVzIHRoZSBvcHRpbWFsIHRyYW5zY29kaW5nIHBhcmFtZXRlcnMgZm9yIFdlYkdMIGNvbnRleHRzLlxuICAgKlxuICAgKiBBbmFseXplcyBhdmFpbGFibGUgV2ViR0wgZXh0ZW5zaW9ucyB0byBzZWxlY3QgdGhlIGJlc3QgY29tcHJlc3Npb24gZm9ybWF0XG4gICAqIGFuZCB0cmFuc2NvZGluZyB0YXJnZXQgYmFzZWQgb24gR1BVIGNhcGFiaWxpdGllcy4gUHJpb3JpdGl6ZXMgZm9ybWF0cyBpblxuICAgKiBvcmRlciBvZiBxdWFsaXR5OiBBU1RDID4gQlBUQyA+IFMzVEMgPiBQVlJUQyA+IEVUQzIgPiBFVEMxID4gUkdCQTMyLlxuICAgKlxuICAgKiBAcGFyYW0gaGFzQWxwaGEgLSBXaGV0aGVyIHRoZSB0ZXh0dXJlIGNvbnRhaW5zIGFscGhhIGNoYW5uZWwgZGF0YVxuICAgKiBAcmV0dXJucyBBbiBvYmplY3QgY29udGFpbmluZyB0aGUgdHJhbnNjb2RpbmcgdGFyZ2V0IHN0cmluZyBhbmQgY29tcHJlc3Npb24gdHlwZVxuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldERldmljZURlcGVuZGVudFBhcmFtZXRlcnNXZWJHTChlbmdpbmU6IEVuZ2luZSwgaGFzQWxwaGE6IGJvb2xlYW4pIHtcbiAgICBjb25zdCB3ZWJHTFJlc291cmNlUmVwb3NpdG9yeSA9IGVuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjb25zdCBnbHcgPSB3ZWJHTFJlc291cmNlUmVwb3NpdG9yeS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlciBhcyBXZWJHTENvbnRleHRXcmFwcGVyO1xuXG4gICAgY29uc3QgYXN0YyA9IGdsdy53ZWJnbDJFeHRDVEFzdGMgfHwgZ2x3LndlYmdsMUV4dENUQXN0YztcbiAgICBjb25zdCBicHRjID0gZ2x3LndlYmdsMkV4dENUQnB0YyB8fCBnbHcud2ViZ2wxRXh0Q1RCcHRjO1xuICAgIGNvbnN0IHMzdGMgPSBnbHcud2ViZ2wyRXh0Q1RTM3RjIHx8IGdsdy53ZWJnbDFFeHRDVFMzdGM7XG4gICAgY29uc3QgcHZydGMgPSBnbHcud2ViZ2wyRXh0Q1RQdnJ0YyB8fCBnbHcud2ViZ2wxRXh0Q1RQdnJ0YztcbiAgICBjb25zdCBldGMyID0gZ2x3LndlYmdsMkV4dENURXRjIHx8IGdsdy53ZWJnbDFFeHRDVEV0YztcbiAgICBjb25zdCBldGMxID0gZ2x3LndlYmdsMkV4dENURXRjMSB8fCBnbHcud2ViZ2wxRXh0Q1RFdGMxO1xuXG4gICAgbGV0IHRyYW5zY29kZVRhcmdldFN0cjogVHJhbnNjb2RlVGFyZ2V0O1xuICAgIGxldCBjb21wcmVzc2lvblRleHR1cmVUeXBlOiBDb21wcmVzc2lvblRleHR1cmVUeXBlRW51bTtcbiAgICBpZiAoYXN0Yykge1xuICAgICAgdHJhbnNjb2RlVGFyZ2V0U3RyID0gVHJhbnNjb2RlVGFyZ2V0LkFTVENfNHg0X1JHQkE7XG4gICAgICBjb21wcmVzc2lvblRleHR1cmVUeXBlID0gQ29tcHJlc3Npb25UZXh0dXJlVHlwZS5BU1RDX1JHQkFfNHg0O1xuICAgIH0gZWxzZSBpZiAoYnB0Yykge1xuICAgICAgdHJhbnNjb2RlVGFyZ2V0U3RyID0gVHJhbnNjb2RlVGFyZ2V0LkJDN19SR0JBO1xuICAgICAgY29tcHJlc3Npb25UZXh0dXJlVHlwZSA9IENvbXByZXNzaW9uVGV4dHVyZVR5cGUuQlBUQ19SR0JBO1xuICAgIH0gZWxzZSBpZiAoczN0Yykge1xuICAgICAgaWYgKGhhc0FscGhhKSB7XG4gICAgICAgIHRyYW5zY29kZVRhcmdldFN0ciA9IFRyYW5zY29kZVRhcmdldC5CQzNfUkdCQTtcbiAgICAgICAgY29tcHJlc3Npb25UZXh0dXJlVHlwZSA9IENvbXByZXNzaW9uVGV4dHVyZVR5cGUuUzNUQ19SR0JBX0RYVDU7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICB0cmFuc2NvZGVUYXJnZXRTdHIgPSBUcmFuc2NvZGVUYXJnZXQuQkMxX1JHQjtcbiAgICAgICAgY29tcHJlc3Npb25UZXh0dXJlVHlwZSA9IENvbXByZXNzaW9uVGV4dHVyZVR5cGUuUzNUQ19SR0JfRFhUMTtcbiAgICAgIH1cbiAgICB9IGVsc2UgaWYgKHB2cnRjKSB7XG4gICAgICBpZiAoaGFzQWxwaGEpIHtcbiAgICAgICAgdHJhbnNjb2RlVGFyZ2V0U3RyID0gVHJhbnNjb2RlVGFyZ2V0LlBWUlRDMV80X1JHQkE7XG4gICAgICAgIGNvbXByZXNzaW9uVGV4dHVyZVR5cGUgPSBDb21wcmVzc2lvblRleHR1cmVUeXBlLlBWUlRDX1JHQkFfNEJQUFYxO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdHJhbnNjb2RlVGFyZ2V0U3RyID0gVHJhbnNjb2RlVGFyZ2V0LlBWUlRDMV80X1JHQjtcbiAgICAgICAgY29tcHJlc3Npb25UZXh0dXJlVHlwZSA9IENvbXByZXNzaW9uVGV4dHVyZVR5cGUuUFZSVENfUkdCXzRCUFBWMTtcbiAgICAgIH1cbiAgICB9IGVsc2UgaWYgKGV0YzIpIHtcbiAgICAgIGlmIChoYXNBbHBoYSkge1xuICAgICAgICB0cmFuc2NvZGVUYXJnZXRTdHIgPSBUcmFuc2NvZGVUYXJnZXQuRVRDMl9SR0JBO1xuICAgICAgICBjb21wcmVzc2lvblRleHR1cmVUeXBlID0gQ29tcHJlc3Npb25UZXh0dXJlVHlwZS5FVEMyX1JHQkE4X0VBQztcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHRyYW5zY29kZVRhcmdldFN0ciA9IFRyYW5zY29kZVRhcmdldC5FVEMxX1JHQjtcbiAgICAgICAgY29tcHJlc3Npb25UZXh0dXJlVHlwZSA9IENvbXByZXNzaW9uVGV4dHVyZVR5cGUuRVRDMl9SR0I4O1xuICAgICAgfVxuICAgIH0gZWxzZSBpZiAoZXRjMSkge1xuICAgICAgdHJhbnNjb2RlVGFyZ2V0U3RyID0gVHJhbnNjb2RlVGFyZ2V0LkVUQzFfUkdCO1xuICAgICAgY29tcHJlc3Npb25UZXh0dXJlVHlwZSA9IENvbXByZXNzaW9uVGV4dHVyZVR5cGUuRVRDMV9SR0I7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRyYW5zY29kZVRhcmdldFN0ciA9IFRyYW5zY29kZVRhcmdldC5SR0JBMzI7XG4gICAgICBjb21wcmVzc2lvblRleHR1cmVUeXBlID0gQ29tcHJlc3Npb25UZXh0dXJlVHlwZS5SR0JBOF9FWFQ7XG4gICAgfVxuXG4gICAgcmV0dXJuIHsgdHJhbnNjb2RlVGFyZ2V0U3RyLCBjb21wcmVzc2lvblRleHR1cmVUeXBlIH07XG4gIH1cblxuICAvKipcbiAgICogRGV0ZXJtaW5lcyB0aGUgb3B0aW1hbCB0cmFuc2NvZGluZyBwYXJhbWV0ZXJzIGZvciBXZWJHUFUgY29udGV4dHMuXG4gICAqXG4gICAqIEFuYWx5emVzIGF2YWlsYWJsZSBXZWJHUFUgdGV4dHVyZSBjb21wcmVzc2lvbiBmZWF0dXJlcyB0byBzZWxlY3QgdGhlIGJlc3RcbiAgICogY29tcHJlc3Npb24gZm9ybWF0IGFuZCB0cmFuc2NvZGluZyB0YXJnZXQuIFByaW9yaXRpemVzIGZvcm1hdHMgaW4gb3JkZXJcbiAgICogb2YgcXVhbGl0eTogQVNUQyA+IEJDIChTM1RDKSA+IEVUQzIgPiBSR0JBMzIuXG4gICAqXG4gICAqIEBwYXJhbSBoYXNBbHBoYSAtIFdoZXRoZXIgdGhlIHRleHR1cmUgY29udGFpbnMgYWxwaGEgY2hhbm5lbCBkYXRhXG4gICAqIEByZXR1cm5zIEFuIG9iamVjdCBjb250YWluaW5nIHRoZSB0cmFuc2NvZGluZyB0YXJnZXQgc3RyaW5nIGFuZCBjb21wcmVzc2lvbiB0eXBlXG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0RGV2aWNlRGVwZW5kZW50UGFyYW1ldGVyc1dlYkdQVShlbmdpbmU6IEVuZ2luZSwgaGFzQWxwaGE6IGJvb2xlYW4pIHtcbiAgICBjb25zdCB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkgPSBlbmdpbmUud2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGNvbnN0IGFkYXB0ZXIgPSB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0V2ViR3B1RGV2aWNlV3JhcHBlcigpLmdwdUFkYXB0ZXI7XG5cbiAgICBjb25zdCBhc3RjID0gYWRhcHRlci5mZWF0dXJlcy5oYXMoJ3RleHR1cmUtY29tcHJlc3Npb24tYXN0YycpO1xuICAgIGNvbnN0IHMzdGMgPSBhZGFwdGVyLmZlYXR1cmVzLmhhcygndGV4dHVyZS1jb21wcmVzc2lvbi1iYycpO1xuICAgIGNvbnN0IGV0YzIgPSBhZGFwdGVyLmZlYXR1cmVzLmhhcygndGV4dHVyZS1jb21wcmVzc2lvbi1ldGMyJyk7XG5cbiAgICBsZXQgdHJhbnNjb2RlVGFyZ2V0U3RyOiBUcmFuc2NvZGVUYXJnZXQ7XG4gICAgbGV0IGNvbXByZXNzaW9uVGV4dHVyZVR5cGU6IENvbXByZXNzaW9uVGV4dHVyZVR5cGVFbnVtO1xuICAgIGlmIChhc3RjKSB7XG4gICAgICB0cmFuc2NvZGVUYXJnZXRTdHIgPSBUcmFuc2NvZGVUYXJnZXQuQVNUQ180eDRfUkdCQTtcbiAgICAgIGNvbXByZXNzaW9uVGV4dHVyZVR5cGUgPSBDb21wcmVzc2lvblRleHR1cmVUeXBlLkFTVENfUkdCQV80eDQ7XG4gICAgfSBlbHNlIGlmIChzM3RjKSB7XG4gICAgICBpZiAoaGFzQWxwaGEpIHtcbiAgICAgICAgdHJhbnNjb2RlVGFyZ2V0U3RyID0gVHJhbnNjb2RlVGFyZ2V0LkJDM19SR0JBO1xuICAgICAgICBjb21wcmVzc2lvblRleHR1cmVUeXBlID0gQ29tcHJlc3Npb25UZXh0dXJlVHlwZS5TM1RDX1JHQkFfRFhUNTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHRyYW5zY29kZVRhcmdldFN0ciA9IFRyYW5zY29kZVRhcmdldC5CQzFfUkdCO1xuICAgICAgICBjb21wcmVzc2lvblRleHR1cmVUeXBlID0gQ29tcHJlc3Npb25UZXh0dXJlVHlwZS5TM1RDX1JHQl9EWFQxO1xuICAgICAgfVxuICAgIH0gZWxzZSBpZiAoZXRjMikge1xuICAgICAgaWYgKGhhc0FscGhhKSB7XG4gICAgICAgIHRyYW5zY29kZVRhcmdldFN0ciA9IFRyYW5zY29kZVRhcmdldC5FVEMyX1JHQkE7XG4gICAgICAgIGNvbXByZXNzaW9uVGV4dHVyZVR5cGUgPSBDb21wcmVzc2lvblRleHR1cmVUeXBlLkVUQzJfUkdCQThfRUFDO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdHJhbnNjb2RlVGFyZ2V0U3RyID0gVHJhbnNjb2RlVGFyZ2V0LkVUQzFfUkdCO1xuICAgICAgICBjb21wcmVzc2lvblRleHR1cmVUeXBlID0gQ29tcHJlc3Npb25UZXh0dXJlVHlwZS5FVEMyX1JHQjg7XG4gICAgICB9XG4gICAgfSBlbHNlIHtcbiAgICAgIHRyYW5zY29kZVRhcmdldFN0ciA9IFRyYW5zY29kZVRhcmdldC5SR0JBMzI7XG4gICAgICBjb21wcmVzc2lvblRleHR1cmVUeXBlID0gQ29tcHJlc3Npb25UZXh0dXJlVHlwZS5SR0JBOF9FWFQ7XG4gICAgfVxuXG4gICAgcmV0dXJuIHsgdHJhbnNjb2RlVGFyZ2V0U3RyLCBjb21wcmVzc2lvblRleHR1cmVUeXBlIH07XG4gIH1cblxuICAvKipcbiAgICogUGFyc2VzIGEgS1RYMiBjb250YWluZXIgZnJvbSB0aGUgcHJvdmlkZWQgYnl0ZSBhcnJheS5cbiAgICpcbiAgICogVXNlcyB0aGUga3R4LXBhcnNlIGxpYnJhcnkgdG8gcmVhZCBhbmQgdmFsaWRhdGUgdGhlIEtUWDIgZmlsZSBmb3JtYXQuXG4gICAqIFRoZSBwYXJzZXIgYXV0b21hdGljYWxseSBkZXRlY3RzIGludmFsaWQgaWRlbnRpZmllcnMgYW5kIHRocm93cyBlcnJvcnNcbiAgICogZm9yIG1hbGZvcm1lZCBmaWxlcy5cbiAgICpcbiAgICogQHBhcmFtIHVpbnQ4QXJyYXkgLSBUaGUgcmF3IEtUWDIgZmlsZSBkYXRhXG4gICAqIEByZXR1cm5zIFRoZSBwYXJzZWQgS1RYMiBjb250YWluZXIgd2l0aCBhbGwgbWV0YWRhdGEgYW5kIHRleHR1cmUgZGF0YVxuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX3BhcnNlKHVpbnQ4QXJyYXk6IFVpbnQ4QXJyYXkpOiBLVFgyQ29udGFpbmVyIHtcbiAgICByZXR1cm4gcmVhZCh1aW50OEFycmF5KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUcmFuc2NvZGVzIHRoZSB0ZXh0dXJlIGRhdGEgZnJvbSB0aGUgS1RYMiBjb250YWluZXIgdG8gdGhlIHRhcmdldCBmb3JtYXQuXG4gICAqXG4gICAqIFRoaXMgbWV0aG9kIGhhbmRsZXMgdGhlIGNvcmUgdHJhbnNjb2RpbmcgbG9naWMsIGluY2x1ZGluZzpcbiAgICogLSBEZXRlcm1pbmluZyB0aGUgc291cmNlIGNvbXByZXNzaW9uIGZvcm1hdCAoRVRDMVMgb3IgVUFTVEM0eDQpXG4gICAqIC0gU2VsZWN0aW5nIHRoZSBhcHByb3ByaWF0ZSB0cmFuc2NvZGVyIGFuZCB0YXJnZXQgZm9ybWF0XG4gICAqIC0gUHJvY2Vzc2luZyBhbGwgbWlwbWFwIGxldmVsc1xuICAgKiAtIEhhbmRsaW5nIFpTVEQgZGVjb21wcmVzc2lvbiBpZiBuZWVkZWRcbiAgICogLSBNYW5hZ2luZyBCYXNpcyBVbml2ZXJzYWwgcGFsZXR0ZSBhbmQgdGFibGUgZGF0YSBmb3IgRVRDMVNcbiAgICpcbiAgICogQHBhcmFtIGt0eDJDb250YWluZXIgLSBUaGUgcGFyc2VkIEtUWDIgY29udGFpbmVyXG4gICAqIEByZXR1cm5zIFRoZSB0cmFuc2NvZGVkIHRleHR1cmUgZGF0YSB3aXRoIGFsbCBtaXBtYXAgbGV2ZWxzXG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIF9fdHJhbnNjb2RlRGF0YShlbmdpbmU6IEVuZ2luZSwga3R4MkNvbnRhaW5lcjogS1RYMkNvbnRhaW5lcikge1xuICAgIGNvbnN0IHdpZHRoID0ga3R4MkNvbnRhaW5lci5waXhlbFdpZHRoO1xuICAgIGNvbnN0IGhlaWdodCA9IGt0eDJDb250YWluZXIucGl4ZWxIZWlnaHQ7XG4gICAgY29uc3QgZmFjZUNvdW50ID0ga3R4MkNvbnRhaW5lci5mYWNlQ291bnQ7IC8vIGZhY2VDb3VudCBpcyA2IGlmIHRoZSB0cmFuc2NvZGVkIGRhdGEgaXMgYSBjdWJlIG1hcCAobm90IHN1cHBvcnQgeWV0KVxuXG4gICAgY29uc3QgaW1hZ2VEZXNjcyA9IGt0eDJDb250YWluZXIuZ2xvYmFsRGF0YT8uaW1hZ2VEZXNjcztcblxuICAgIGNvbnN0IGRmZCA9IGt0eDJDb250YWluZXIuZGF0YUZvcm1hdERlc2NyaXB0b3JbMF07XG4gICAgY29uc3QgY29tcHJlc3NlZFRleHR1cmVGb3JtYXQgPVxuICAgICAgZGZkLmNvbG9yTW9kZWwgPT09IEtIUl9ERl9NT0RFTF9VQVNUQyA/IENvbXByZXNzZWRUZXh0dXJlRm9ybWF0LlVBU1RDNHg0IDogQ29tcHJlc3NlZFRleHR1cmVGb3JtYXQuRVRDMVM7XG5cbiAgICBjb25zdCBoYXNBbHBoYSA9IHRoaXMuX19oYXNBbHBoYShkZmQsIGNvbXByZXNzZWRUZXh0dXJlRm9ybWF0KTtcbiAgICBjb25zdCBpc1ZpZGVvID0gZmFsc2U7XG5cbiAgICBjb25zdCB0cmFuc2NvZGVyTW9kdWxlID0gS1RYMlRleHR1cmVMb2FkZXIuX19tc2NUcmFuc2NvZGVyTW9kdWxlO1xuICAgIGNvbnN0IHRyYW5zY29kZXIgPVxuICAgICAgY29tcHJlc3NlZFRleHR1cmVGb3JtYXQgPT09IENvbXByZXNzZWRUZXh0dXJlRm9ybWF0LlVBU1RDNHg0XG4gICAgICAgID8gbmV3IHRyYW5zY29kZXJNb2R1bGUuVWFzdGNJbWFnZVRyYW5zY29kZXIoKVxuICAgICAgICA6IG5ldyB0cmFuc2NvZGVyTW9kdWxlLkJhc2lzTHpFdGMxc0ltYWdlVHJhbnNjb2RlcigpO1xuICAgIGNvbnN0IHRleHR1cmVGb3JtYXQgPVxuICAgICAgY29tcHJlc3NlZFRleHR1cmVGb3JtYXQgPT09IENvbXByZXNzZWRUZXh0dXJlRm9ybWF0LlVBU1RDNHg0XG4gICAgICAgID8gdHJhbnNjb2Rlck1vZHVsZS5UZXh0dXJlRm9ybWF0LlVBU1RDNHg0XG4gICAgICAgIDogdHJhbnNjb2Rlck1vZHVsZS5UZXh0dXJlRm9ybWF0LkVUQzFTO1xuXG4gICAgY29uc3QgeyB0cmFuc2NvZGVUYXJnZXRTdHIsIGNvbXByZXNzaW9uVGV4dHVyZVR5cGUgfSA9XG4gICAgICBlbmdpbmUuZW5naW5lU3RhdGUuY3VycmVudFJlbmRlckJhY2tlbmQgPT09IFJlbmRlckJhY2tlbmQuV2ViR1BVXG4gICAgICAgID8gdGhpcy5fX2dldERldmljZURlcGVuZGVudFBhcmFtZXRlcnNXZWJHUFUoZW5naW5lLCBoYXNBbHBoYSlcbiAgICAgICAgOiB0aGlzLl9fZ2V0RGV2aWNlRGVwZW5kZW50UGFyYW1ldGVyc1dlYkdMKGVuZ2luZSwgaGFzQWxwaGEpO1xuXG4gICAgY29uc3QgdHJhbnNjb2RlVGFyZ2V0ID0gdHJhbnNjb2Rlck1vZHVsZS5UcmFuc2NvZGVUYXJnZXRbdHJhbnNjb2RlVGFyZ2V0U3RyXTtcblxuICAgIGNvbnN0IG1pcG1hcERhdGE6IFRleHR1cmVEYXRhW10gPSBbXTtcbiAgICBjb25zdCB0cmFuc2NvZGVkRGF0YSA9IHtcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgY29tcHJlc3Npb25UZXh0dXJlVHlwZSxcbiAgICAgIG1pcG1hcERhdGEsXG4gICAgICBuZWVkR2FtbWFDb3JyZWN0aW9uOiBkZmQudHJhbnNmZXJGdW5jdGlvbiAhPT0gS0hSX0RGX1RSQU5TRkVSX1NSR0IsXG4gICAgfTtcblxuICAgIGZvciAobGV0IGxldmVsID0gMDsgbGV2ZWwgPCBrdHgyQ29udGFpbmVyLmxldmVscy5sZW5ndGg7IGxldmVsKyspIHtcbiAgICAgIGNvbnN0IGxldmVsV2lkdGggPSBNYXRoLm1heCgxLCB3aWR0aCA+PiBsZXZlbCk7XG4gICAgICBjb25zdCBsZXZlbEhlaWdodCA9IE1hdGgubWF4KDEsIGhlaWdodCA+PiBsZXZlbCk7XG5cbiAgICAgIGNvbnN0IGltYWdlSW5mbyA9IG5ldyB0cmFuc2NvZGVyTW9kdWxlLkltYWdlSW5mbyh0ZXh0dXJlRm9ybWF0LCBsZXZlbFdpZHRoLCBsZXZlbEhlaWdodCwgbGV2ZWwpO1xuXG4gICAgICBsZXQgbGV2ZWxCdWZmZXI6IFVpbnQ4QXJyYXk8QXJyYXlCdWZmZXI+ID0ga3R4MkNvbnRhaW5lci5sZXZlbHNbbGV2ZWxdLmxldmVsRGF0YTtcbiAgICAgIGNvbnN0IGxldmVsVW5jb21wcmVzc2VkQnl0ZUxlbmd0aCA9IGt0eDJDb250YWluZXIubGV2ZWxzW2xldmVsXS51bmNvbXByZXNzZWRCeXRlTGVuZ3RoO1xuICAgICAgLy8gVGhlIGJ5dGUgbGVuZ3RoIG9mIG9uZSBmYWNlIG9mIHRoaXMgbGV2ZWwsIHVzZWQgb25seSBmb3IgVUFTVEMgKEVUQzFTIHRha2VzIHRoZSBzbGljZXMgZnJvbSBpbWFnZURlc2NzKS5cbiAgICAgIC8vIEl0IGlzIG5vdCBjb21wdXRlZCBmcm9tIGRmZC5ieXRlc1BsYW5lWzBdOiB0aGUgS1RYMiBzcGVjaWZpY2F0aW9uIHJlcXVpcmVzIGJ5dGVzUGxhbmUgdG8gYmUgMCBmb3JcbiAgICAgIC8vIHN1cGVyY29tcHJlc3NlZCBkYXRhLCBhbmQgVUFTVEMgdGV4dHVyZXMgYXJlIHVzdWFsbHkgWnN0YW5kYXJkIHN1cGVyY29tcHJlc3NlZC5cbiAgICAgIGNvbnN0IGxldmVsQnVmZmVyQnl0ZUxlbmd0aCA9IGltYWdlSW5mby5udW1CbG9ja3NYICogaW1hZ2VJbmZvLm51bUJsb2Nrc1kgKiBVQVNUQ19CTE9DS19CWVRFX0xFTkdUSDtcblxuICAgICAgaWYgKGt0eDJDb250YWluZXIuc3VwZXJjb21wcmVzc2lvblNjaGVtZSA9PT0gS0hSX1NVUEVSQ09NUFJFU1NJT05fWlNURCkge1xuICAgICAgICBsZXZlbEJ1ZmZlciA9IG5ldyBVaW50OEFycmF5KFxuICAgICAgICAgIEtUWDJUZXh0dXJlTG9hZGVyLl9fenN0ZERlY29kZXIuZGVjb2RlKFxuICAgICAgICAgICAgbmV3IFVpbnQ4QXJyYXkobGV2ZWxCdWZmZXIuYnVmZmVyLCBsZXZlbEJ1ZmZlci5ieXRlT2Zmc2V0LCBsZXZlbEJ1ZmZlci5ieXRlTGVuZ3RoKSxcbiAgICAgICAgICAgIGxldmVsVW5jb21wcmVzc2VkQnl0ZUxlbmd0aFxuICAgICAgICAgIClcbiAgICAgICAgKTtcbiAgICAgIH1cblxuICAgICAgbGV0IGZhY2VCdWZmZXJCeXRlT2Zmc2V0ID0gMDtcbiAgICAgIGNvbnN0IGZpcnN0SW1hZ2VEZXNjSW5kZXhJbkxldmVsID1cbiAgICAgICAgbGV2ZWwgKiBNYXRoLm1heChrdHgyQ29udGFpbmVyLmxheWVyQ291bnQsIDEpICogZmFjZUNvdW50ICogTWF0aC5tYXgoa3R4MkNvbnRhaW5lci5waXhlbERlcHRoLCAxKTtcblxuICAgICAgZm9yIChsZXQgZmFjZUluZGV4ID0gMDsgZmFjZUluZGV4IDwgZmFjZUNvdW50OyBmYWNlSW5kZXgrKykge1xuICAgICAgICBsZXQgaW1hZ2VEZXNjOiBLVFgyR2xvYmFsRGF0YUJhc2lzTFpJbWFnZURlc2MgfCBudWxsID0gbnVsbDtcbiAgICAgICAgbGV0IGZhY2VCdWZmZXI6IFVpbnQ4QXJyYXk8QXJyYXlCdWZmZXI+O1xuICAgICAgICBpZiAoa3R4MkNvbnRhaW5lci5zdXBlcmNvbXByZXNzaW9uU2NoZW1lID09PSBLSFJfU1VQRVJDT01QUkVTU0lPTl9CQVNJU0xaKSB7XG4gICAgICAgICAgaW1hZ2VEZXNjID0gaW1hZ2VEZXNjcz8uW2ZpcnN0SW1hZ2VEZXNjSW5kZXhJbkxldmVsICsgZmFjZUluZGV4XSBhcyBLVFgyR2xvYmFsRGF0YUJhc2lzTFpJbWFnZURlc2M7XG5cbiAgICAgICAgICBmYWNlQnVmZmVyID0gbmV3IFVpbnQ4QXJyYXkoXG4gICAgICAgICAgICBsZXZlbEJ1ZmZlci5idWZmZXIsXG4gICAgICAgICAgICBsZXZlbEJ1ZmZlci5ieXRlT2Zmc2V0ICsgaW1hZ2VEZXNjLnJnYlNsaWNlQnl0ZU9mZnNldCxcbiAgICAgICAgICAgIGltYWdlRGVzYy5yZ2JTbGljZUJ5dGVMZW5ndGggKyBpbWFnZURlc2MuYWxwaGFTbGljZUJ5dGVMZW5ndGhcbiAgICAgICAgICApO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIGZhY2VCdWZmZXIgPSBuZXcgVWludDhBcnJheShcbiAgICAgICAgICAgIGxldmVsQnVmZmVyLmJ1ZmZlcixcbiAgICAgICAgICAgIGxldmVsQnVmZmVyLmJ5dGVPZmZzZXQgKyBmYWNlQnVmZmVyQnl0ZU9mZnNldCxcbiAgICAgICAgICAgIGxldmVsQnVmZmVyQnl0ZUxlbmd0aFxuICAgICAgICAgICk7XG4gICAgICAgICAgZmFjZUJ1ZmZlckJ5dGVPZmZzZXQgKz0gbGV2ZWxCdWZmZXJCeXRlTGVuZ3RoO1xuICAgICAgICB9XG5cbiAgICAgICAgbGV0IHJlc3VsdDogVHJhbnNjb2RlZEltYWdlIHwgdW5kZWZpbmVkO1xuICAgICAgICBpZiAoY29tcHJlc3NlZFRleHR1cmVGb3JtYXQgPT09IENvbXByZXNzZWRUZXh0dXJlRm9ybWF0LlVBU1RDNHg0KSB7XG4gICAgICAgICAgaW1hZ2VJbmZvLmZsYWdzID0gMDtcbiAgICAgICAgICBpbWFnZUluZm8ucmdiQnl0ZU9mZnNldCA9IDA7XG4gICAgICAgICAgaW1hZ2VJbmZvLnJnYkJ5dGVMZW5ndGggPSBsZXZlbFVuY29tcHJlc3NlZEJ5dGVMZW5ndGg7XG4gICAgICAgICAgaW1hZ2VJbmZvLmFscGhhQnl0ZU9mZnNldCA9IDA7XG4gICAgICAgICAgaW1hZ2VJbmZvLmFscGhhQnl0ZUxlbmd0aCA9IDA7XG5cbiAgICAgICAgICByZXN1bHQgPSAodHJhbnNjb2RlciBhcyBVYXN0Y0ltYWdlVHJhbnNjb2RlcikudHJhbnNjb2RlSW1hZ2UoXG4gICAgICAgICAgICB0cmFuc2NvZGVUYXJnZXQsXG4gICAgICAgICAgICBmYWNlQnVmZmVyLFxuICAgICAgICAgICAgaW1hZ2VJbmZvLFxuICAgICAgICAgICAgMCxcbiAgICAgICAgICAgIGhhc0FscGhhLFxuICAgICAgICAgICAgaXNWaWRlb1xuICAgICAgICAgICk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgY29uc3Qgc2dkID0ga3R4MkNvbnRhaW5lci5nbG9iYWxEYXRhIGFzIEtUWDJHbG9iYWxEYXRhQmFzaXNMWjtcbiAgICAgICAgICBjb25zdCBiYXNpc1RyYW5zY29kZXIgPSB0cmFuc2NvZGVyIGFzIEJhc2lzTHpFdGMxc0ltYWdlVHJhbnNjb2RlcjtcbiAgICAgICAgICBiYXNpc1RyYW5zY29kZXIuZGVjb2RlUGFsZXR0ZXMoc2dkLmVuZHBvaW50Q291bnQsIHNnZC5lbmRwb2ludHNEYXRhLCBzZ2Quc2VsZWN0b3JDb3VudCwgc2dkLnNlbGVjdG9yc0RhdGEpO1xuICAgICAgICAgIGJhc2lzVHJhbnNjb2Rlci5kZWNvZGVUYWJsZXMoc2dkLnRhYmxlc0RhdGEpO1xuXG4gICAgICAgICAgaW1hZ2VJbmZvLmZsYWdzID0gaW1hZ2VEZXNjIS5pbWFnZUZsYWdzO1xuICAgICAgICAgIGltYWdlSW5mby5yZ2JCeXRlT2Zmc2V0ID0gMDtcbiAgICAgICAgICBpbWFnZUluZm8ucmdiQnl0ZUxlbmd0aCA9IGltYWdlRGVzYyEucmdiU2xpY2VCeXRlTGVuZ3RoO1xuICAgICAgICAgIGltYWdlSW5mby5hbHBoYUJ5dGVPZmZzZXQgPSBpbWFnZURlc2MhLmFscGhhU2xpY2VCeXRlT2Zmc2V0ID4gMCA/IGltYWdlRGVzYyEucmdiU2xpY2VCeXRlTGVuZ3RoIDogMDtcbiAgICAgICAgICBpbWFnZUluZm8uYWxwaGFCeXRlTGVuZ3RoID0gaW1hZ2VEZXNjIS5hbHBoYVNsaWNlQnl0ZUxlbmd0aDtcblxuICAgICAgICAgIHJlc3VsdCA9IGJhc2lzVHJhbnNjb2Rlci50cmFuc2NvZGVJbWFnZSh0cmFuc2NvZGVUYXJnZXQsIGZhY2VCdWZmZXIsIGltYWdlSW5mbywgMCwgaXNWaWRlbyk7XG4gICAgICAgIH1cblxuICAgICAgICBpZiAocmVzdWx0Py50cmFuc2NvZGVkSW1hZ2UgIT0gbnVsbCkge1xuICAgICAgICAgIGNvbnN0IHRyYW5zY29kZWRUZXh0dXJlQnVmZmVyID0gcmVzdWx0LnRyYW5zY29kZWRJbWFnZS5nZXRfdHlwZWRfbWVtb3J5X3ZpZXcoKS5zbGljZSgpO1xuICAgICAgICAgIHJlc3VsdC50cmFuc2NvZGVkSW1hZ2UuZGVsZXRlKCk7XG5cbiAgICAgICAgICBjb25zdCBtaXBtYXAgPSB7XG4gICAgICAgICAgICBsZXZlbCxcbiAgICAgICAgICAgIHdpZHRoOiBsZXZlbFdpZHRoLFxuICAgICAgICAgICAgaGVpZ2h0OiBsZXZlbEhlaWdodCxcbiAgICAgICAgICAgIGJ1ZmZlcjogdHJhbnNjb2RlZFRleHR1cmVCdWZmZXIsXG4gICAgICAgICAgfSBhcyBUZXh0dXJlRGF0YTtcbiAgICAgICAgICBtaXBtYXBEYXRhLnB1c2gobWlwbWFwKTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBjb25zdCBmb3JtYXROYW1lID0gY29tcHJlc3NlZFRleHR1cmVGb3JtYXQgPT09IENvbXByZXNzZWRUZXh0dXJlRm9ybWF0LlVBU1RDNHg0ID8gJ1VBU1RDJyA6ICdFVEMxUyc7XG4gICAgICAgICAgTG9nZ2VyLmRlZmF1bHQud2FybihcbiAgICAgICAgICAgIGBLVFgyVGV4dHVyZUxvYWRlcjogZmFpbGVkIHRvIHRyYW5zY29kZSBsZXZlbCAke2xldmVsfSAoZmFjZSAke2ZhY2VJbmRleH0sICR7bGV2ZWxXaWR0aH14JHtsZXZlbEhlaWdodH0pIG9mIGEgJHtmb3JtYXROYW1lfSB0ZXh0dXJlIHRvICR7dHJhbnNjb2RlVGFyZ2V0U3RyfS4gVGhlIGxldmVsIGlzIHNraXBwZWQuYFxuICAgICAgICAgICk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4gdHJhbnNjb2RlZERhdGE7XG4gIH1cblxuICAvKipcbiAgICogRGV0ZXJtaW5lcyB3aGV0aGVyIHRoZSB0ZXh0dXJlIGNvbnRhaW5zIGFscGhhIGNoYW5uZWwgZGF0YS5cbiAgICpcbiAgICogRm9yIFVBU1RDNHg0IGZvcm1hdCwgY2hlY2tzIGlmIHRoZSBjaGFubmVsIElEIGluZGljYXRlcyBSR0JBIGRhdGEuXG4gICAqIEZvciBFVEMxUyBmb3JtYXQsIGNoZWNrcyBpZiBhbnkgc2FtcGxlIGNvbnRhaW5zIGFscGhhIGNoYW5uZWwgaW5mb3JtYXRpb24uXG4gICAqXG4gICAqIEBwYXJhbSBkZmQgLSBUaGUgZGF0YSBmb3JtYXQgZGVzY3JpcHRvciBmcm9tIHRoZSBLVFgyIGNvbnRhaW5lclxuICAgKiBAcGFyYW0gY29tcHJlc3NlZFRleHR1cmVGb3JtYXQgLSBUaGUgY29tcHJlc3Npb24gZm9ybWF0IChFVEMxUyBvciBVQVNUQzR4NClcbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgdGV4dHVyZSBoYXMgYWxwaGEgY2hhbm5lbCBkYXRhLCBmYWxzZSBvdGhlcndpc2VcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19oYXNBbHBoYShkZmQ6IEtUWDJEYXRhRm9ybWF0RGVzY3JpcHRvckJhc2ljRm9ybWF0LCBjb21wcmVzc2VkVGV4dHVyZUZvcm1hdDogQ29tcHJlc3NlZFRleHR1cmVGb3JtYXQpIHtcbiAgICBpZiAoY29tcHJlc3NlZFRleHR1cmVGb3JtYXQgPT09IENvbXByZXNzZWRUZXh0dXJlRm9ybWF0LlVBU1RDNHg0KSB7XG4gICAgICByZXR1cm4gS1RYMlRleHR1cmVMb2FkZXIuX19nZXRDaGFubmVsVHlwZShkZmQuc2FtcGxlc1swXSkgPT09IEtUWDJDaGFubmVsVUFTVEMuUkdCQTtcbiAgICB9XG4gICAgcmV0dXJuIChcbiAgICAgIGRmZC5zYW1wbGVzLmxlbmd0aCA9PT0gMiAmJlxuICAgICAgKEtUWDJUZXh0dXJlTG9hZGVyLl9fZ2V0Q2hhbm5lbFR5cGUoZGZkLnNhbXBsZXNbMF0pID09PSBLVFgyQ2hhbm5lbEVUQzFTLkFBQSB8fFxuICAgICAgICBLVFgyVGV4dHVyZUxvYWRlci5fX2dldENoYW5uZWxUeXBlKGRmZC5zYW1wbGVzWzFdKSA9PT0gS1RYMkNoYW5uZWxFVEMxUy5BQUEpXG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHRoZSBLSFJfREYgY2hhbm5lbCBJRCBvZiBhIERGRCBzYW1wbGUuXG4gICAqXG4gICAqIGt0eC1wYXJzZSB2MiByZW5hbWVkIHRoZSBmb3JtZXIgYGNoYW5uZWxJRGAgcHJvcGVydHkgdG8gYGNoYW5uZWxUeXBlYC5cbiAgICogVGhlIHByb3BlcnR5IGlzIHJlYWQgaW4gYSB2ZXJzaW9uIHRvbGVyYW50IHdheSBzbyB0aGF0IGJvdGgga3R4LXBhcnNlXG4gICAqIGdlbmVyYXRpb25zIGtlZXAgd29ya2luZyBmb3IgY29uc3VtZXJzIHRoYXQgc3VwcGx5IGN1c3RvbSBERkQgc2FtcGxlcy5cbiAgICpcbiAgICogQHBhcmFtIHNhbXBsZSAtIEEgYmFzaWMgZm9ybWF0IHNhbXBsZSBvZiB0aGUgZGF0YSBmb3JtYXQgZGVzY3JpcHRvclxuICAgKiBAcmV0dXJucyBUaGUgbnVtZXJpYyBLSFJfREYgY2hhbm5lbCBJRFxuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19nZXRDaGFubmVsVHlwZShzYW1wbGU6IEtUWDJCYXNpY0Zvcm1hdFNhbXBsZSkge1xuICAgIGNvbnN0IHZlcnNpb25Ub2xlcmFudFNhbXBsZSA9IHNhbXBsZSBhcyB1bmtub3duIGFzIHsgY2hhbm5lbFR5cGU/OiBudW1iZXI7IGNoYW5uZWxJRD86IG51bWJlciB9O1xuICAgIHJldHVybiB2ZXJzaW9uVG9sZXJhbnRTYW1wbGUuY2hhbm5lbFR5cGUgPz8gdmVyc2lvblRvbGVyYW50U2FtcGxlLmNoYW5uZWxJRCA/PyAwO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUE7QUFBQSxFQUNFO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFLQTtBQUFBLE9BQ0s7QUFDUCxTQUFTLG1CQUFtQjtBQUM1QjtBQUFBLEVBQ0U7QUFBQSxPQUVLO0FBQ1AsU0FBUyxxQkFBcUI7QUFDOUIsU0FBUyxjQUFjO0FBa0J2QixJQUFNLG1CQUFtQjtBQUFBLEVBQ3ZCLEtBQUs7QUFBQSxFQUNMLEtBQUs7QUFBQSxFQUNMLEtBQUs7QUFBQSxFQUNMLEtBQUs7QUFDUDtBQUNBLElBQU0sbUJBQW1CO0FBQUEsRUFDdkIsS0FBSztBQUFBLEVBQ0wsTUFBTTtBQUFBLEVBQ04sS0FBSztBQUFBLEVBQ0wsTUFBTTtBQUNSO0FBRUEsSUFBTSwwQkFBMEI7QUFBQSxFQUM5QixPQUFPO0FBQUEsRUFDUCxVQUFVO0FBQ1o7QUFJQSxJQUFNLDBCQUEwQjtBQUVoQyxJQUFNLGtCQUFrQjtBQUFBLEVBQ3RCLFVBQVU7QUFBQSxFQUNWLFNBQVM7QUFBQSxFQUNULE9BQU87QUFBQSxFQUNQLFFBQVE7QUFBQSxFQUNSLFVBQVU7QUFBQSxFQUNWLGNBQWM7QUFBQSxFQUNkLGVBQWU7QUFBQSxFQUNmLFVBQVU7QUFBQSxFQUNWLFlBQVk7QUFBQSxFQUNaLGFBQWE7QUFBQSxFQUNiLFdBQVc7QUFBQSxFQUNYLGVBQWU7QUFBQSxFQUNmLFFBQVE7QUFBQSxFQUNSLFFBQVE7QUFBQSxFQUNSLFFBQVE7QUFBQSxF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aUJBQWlCLFlBQVksV0FBVyxHQUFHLE9BQU87QUFBQSxRQUM1RjtBQUVBLGFBQUksaUNBQVEsb0JBQW1CLE1BQU07QUFDbkMsZ0JBQU0sMEJBQTBCLE9BQU8sZ0JBQWdCLHNCQUFzQixFQUFFLE1BQU07QUFDckYsaUJBQU8sZ0JBQWdCLE9BQU87QUFFOUIsZ0JBQU0sU0FBUztBQUFBLFlBQ2I7QUFBQSxZQUNBLE9BQU87QUFBQSxZQUNQLFFBQVE7QUFBQSxZQUNSLFFBQVE7QUFBQSxVQUNWO0FBQ0EscUJBQVcsS0FBSyxNQUFNO0FBQUEsUUFDeEIsT0FBTztBQUNMLGdCQUFNLGFBQWEsNEJBQTRCLHdCQUF3QixXQUFXLFVBQVU7QUFDNUYsaUJBQU8sUUFBUTtBQUFBLFlBQ2IsZ0RBQWdELEtBQUssVUFBVSxTQUFTLEtBQUssVUFBVSxJQUFJLFdBQVcsVUFBVSxVQUFVLGVBQWUsa0JBQWtCO0FBQUEsVUFDN0o7QUFBQSxRQUNGO0FBQUEsTUFDRjtBQUFBLElBQ0Y7QUFFQSxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQWFRSyxHQUFXLEtBQTBDLHlCQUFrRDtBQUM3RyxRQUFJLDRCQUE0Qix3QkFBd0IsVUFBVTtBQUNoRSxhQUFPLG1CQUFrQkMsR0FBaUIsSUFBSSxRQUFRLENBQUMsQ0FBQyxNQUFNLGlCQUFpQjtBQUFBLElBQ2pGO0FBQ0EsV0FDRSxJQUFJLFFBQVEsV0FBVyxNQUN0QixtQkFBa0JBLEdBQWlCLElBQUksUUFBUSxDQUFDLENBQUMsTUFBTSxpQkFBaUIsT0FDdkUsbUJBQWtCQSxHQUFpQixJQUFJLFFBQVEsQ0FBQyxDQUFDLE1BQU0saUJBQWlCO0FBQUEsRUFFOUU7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFhQSxPQUFlQSxHQUFpQixRQUErQjtBQWxoQmpFO0FBbWhCSSxVQUFNLHdCQUF3QjtBQUM5QixZQUFPLGlDQUFzQixnQkFBdEIsWUFBcUMsc0JBQXNCLGNBQTNELFlBQXdFO0FBQUEsRUFDakY7QUFDRjsiLAogICJuYW1lcyI6IFsiX19tc2NUcmFuc2NvZGVyUHJvbWlzZSIsICJfX2xvYWRNU0NUcmFuc2NvZGVyIiwgIl9faW5zdGFuY2UiLCAiX19wYXJzZSIsICJfX3pzdGREZWNvZGVyIiwgIl9fdHJhbnNjb2RlRGF0YSIsICJfX21zY1RyYW5zY29kZXJNb2R1bGUiLCAiX19nZXREZXZpY2VEZXBlbmRlbnRQYXJhbWV0ZXJzV2ViR0wiLCAiX19nZXREZXZpY2VEZXBlbmRlbnRQYXJhbWV0ZXJzV2ViR1BVIiwgIl9faGFzQWxwaGEiLCAiX19nZXRDaGFubmVsVHlwZSJdCn0K
