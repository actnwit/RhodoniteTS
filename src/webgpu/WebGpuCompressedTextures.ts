import { BasisCompressionType, type BasisCompressionTypeEnum } from '../foundation/definitions/BasisCompressionType';
import type { CompressionTextureTypeEnum } from '../foundation/definitions/CompressionTextureType';
import type { TextureData } from '../foundation/renderer/CGAPIResourceRepository';
import { decodeBasisImage } from '../foundation/textures/decodeBasisImage';
import type { BasisFile } from '../types/BasisTexture';
import type { WebGPUResourceHandle } from '../types/CommonTypes';
import { assertArrayBufferView } from './assertArrayBufferView';
import type { WebGpuDeviceWrapper } from './WebGpuDeviceWrapper';
import type { WebGpuResource } from './WebGpuResourceRepository';

/**
 * What `WebGpuCompressedTextures` needs from the resource repository that owns it.
 */
export interface WebGpuCompressedTextureResources {
  /** The device wrapper, which is set when the repository is given a device. */
  getDeviceWrapper(): WebGpuDeviceWrapper | undefined;
  /** Registers a WebGPU object and returns its resource handle. */
  registerResource(obj: WebGpuResource): WebGPUResourceHandle;
}

/**
 * Creates the block-compressed textures of the WebGPU backend, from Basis files and from transcoded level data.
 *
 * Owned by `WebGpuResourceRepository`, which exposes these operations through its public methods.
 */
export class WebGpuCompressedTextures {
  private __resources: WebGpuCompressedTextureResources;

  constructor(resources: WebGpuCompressedTextureResources) {
    this.__resources = resources;
  }

  private get __webGpuDeviceWrapper(): WebGpuDeviceWrapper | undefined {
    return this.__resources.getDeviceWrapper();
  }

  private __registerResource(obj: WebGpuResource): WebGPUResourceHandle {
    return this.__resources.registerResource(obj);
  }

  /**
   * create CompressedTextureFromBasis
   * @param basisFile
   * @returns
   */
  createCompressedTextureFromBasis(basisFile: BasisFile): WebGPUResourceHandle {
    let basisCompressionType: BasisCompressionTypeEnum;
    let compressionType: GPUTextureFormat | undefined;
    const mipmapDepth = basisFile.getNumLevels(0);
    const width = basisFile.getImageWidth(0, 0);
    const height = basisFile.getImageHeight(0, 0);

    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const gpuAdapter = this.__webGpuDeviceWrapper!.gpuAdapter;

    // デバッグ情報：サポートされている圧縮フォーマットを確認
    const s3tc = gpuAdapter.features.has('texture-compression-bc');
    const etc2 = gpuAdapter.features.has('texture-compression-etc2');
    const astc = gpuAdapter.features.has('texture-compression-astc');

    if (s3tc) {
      basisCompressionType = BasisCompressionType.BC3;
      compressionType = 'bc3-rgba-unorm';
    } else if (etc2) {
      basisCompressionType = BasisCompressionType.ETC2;
      compressionType = 'etc2-rgba8unorm';
    } else if (astc) {
      basisCompressionType = BasisCompressionType.ASTC;
      compressionType = 'astc-4x4-unorm';
    }

    if (!compressionType) {
      console.warn('No supported compression format found, falling back to uncompressed');
      throw new Error('No supported compression format found');
    }

    const textureDescriptor: GPUTextureDescriptor = {
      size: [width, height, 1],
      format: compressionType,
      mipLevelCount: mipmapDepth,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    };

    const gpuTexture = gpuDevice.createTexture(textureDescriptor);

    // Retrieve block information for the compressed format
    let blockInfo = { byteSize: 16, width: 4, height: 4 }; // デフォルト値
    if (compressionType === 'bc1-rgba-unorm') {
      blockInfo = { byteSize: 8, width: 4, height: 4 };
    } else if (compressionType === 'bc3-rgba-unorm' || compressionType === 'astc-4x4-unorm') {
      blockInfo = { byteSize: 16, width: 4, height: 4 };
    } else if (compressionType === 'etc2-rgba8unorm') {
      blockInfo = { byteSize: 16, width: 4, height: 4 };
    } else if (compressionType === 'etc2-rgb8unorm') {
      blockInfo = { byteSize: 8, width: 4, height: 4 };
    }

    for (let i = 0; i < mipmapDepth; i++) {
      const mipWidth = basisFile.getImageWidth(0, i);
      const mipHeight = basisFile.getImageHeight(0, i);
      const textureSource = decodeBasisImage(basisFile, basisCompressionType!, 0, i);

      // Calculate the number of blocks for the compressed texture (minimum 1 block)
      const blocksWide = Math.max(1, Math.ceil(mipWidth / blockInfo.width));
      const blocksHigh = Math.max(1, Math.ceil(mipHeight / blockInfo.height));

      // For compressed textures in WebGPU, bytesPerRow must be a multiple of 256 bytes
      const unalignedBytesPerRow = blocksWide * blockInfo.byteSize;
      const bytesPerRow = Math.ceil(unalignedBytesPerRow / 256) * 256;

      // Check if data needs to be padded
      let compressedTextureData: Uint8Array;
      const expectedDataSize = bytesPerRow * blocksHigh;

      if (bytesPerRow !== unalignedBytesPerRow || textureSource.length < expectedDataSize) {
        // If padding is needed or the actual data size is smaller than expected
        const paddedData = new Uint8Array(expectedDataSize);

        if (textureSource.length > 0) {
          // If actual data exists, copy it row by row
          const actualRowsAvailable = Math.floor(textureSource.length / unalignedBytesPerRow);
          for (let row = 0; row < Math.min(blocksHigh, actualRowsAvailable); row++) {
            const srcOffset = row * unalignedBytesPerRow;
            const dstOffset = row * bytesPerRow;
            const copyLength = Math.min(unalignedBytesPerRow, textureSource.length - srcOffset);
            if (copyLength > 0) {
              paddedData.set(textureSource.subarray(srcOffset, srcOffset + copyLength), dstOffset);
            }
          }
        }
        compressedTextureData = paddedData;
      } else {
        compressedTextureData = textureSource;
      }

      assertArrayBufferView(compressedTextureData);
      gpuDevice.queue.writeTexture(
        {
          texture: gpuTexture,
          mipLevel: i,
        },
        compressedTextureData,
        {
          offset: 0,
          bytesPerRow,
          rowsPerImage: blocksHigh,
        },
        {
          width: Math.ceil(mipWidth / blockInfo.width) * blockInfo.width,
          height: Math.ceil(mipHeight / blockInfo.height) * blockInfo.height,
        }
      );
    }

    const textureHandle = this.__registerResource(gpuTexture);
    return textureHandle;
  }

  /**
   * Create and bind compressed texture object
   * @param textureDataArray transcoded texture data for each mipmaps(levels)
   * @param compressionTextureType
   */
  async createCompressedTexture(
    textureDataArray: TextureData[],
    compressionTextureType: CompressionTextureTypeEnum
  ): Promise<WebGPUResourceHandle> {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const blockInfo = compressionTextureType.blockInfo || { byteSize: 4, width: 1, height: 1 };

    const textureDataLevel0 = textureDataArray[0];

    const textureDescriptor: GPUTextureDescriptor = {
      size: [
        Math.ceil(textureDataLevel0.width / blockInfo.width) * blockInfo.width,
        Math.ceil(textureDataLevel0.height / blockInfo.height) * blockInfo.height,
        1,
      ],
      format: compressionTextureType.webgpu as GPUTextureFormat,
      mipLevelCount: textureDataArray.length,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    };

    const texture = gpuDevice.createTexture(textureDescriptor);

    for (let level = 0; level < textureDataArray.length; level++) {
      const textureData = textureDataArray[level];
      const mipWidth = textureData.width;
      const mipHeight = textureData.height;

      // Calculate the number of blocks for the compressed texture (minimum 1 block)
      const blocksWide = Math.max(1, Math.ceil(mipWidth / blockInfo.width));
      const blocksHigh = Math.max(1, Math.ceil(mipHeight / blockInfo.height));

      // For compressed textures in WebGPU, bytesPerRow must be a multiple of 256 bytes
      const unalignedBytesPerRow = blocksWide * blockInfo.byteSize;
      const bytesPerRow = Math.ceil(unalignedBytesPerRow / 256) * 256;

      // Retrieve the appropriate Uint8Array from ArrayBufferView
      const originalData =
        textureData.buffer instanceof Uint8Array
          ? textureData.buffer
          : new Uint8Array(textureData.buffer.buffer, textureData.buffer.byteOffset, textureData.buffer.byteLength);

      // If bytesPerRow is not aligned, data needs to be padded
      let compressedTextureData: Uint8Array;
      const expectedDataSize = bytesPerRow * blocksHigh;

      if (bytesPerRow !== unalignedBytesPerRow || originalData.length < expectedDataSize) {
        // Padding is needed, or the actual data size is smaller than expected
        const paddedData = new Uint8Array(expectedDataSize);

        if (originalData.length > 0) {
          // If there is actual data, copy it row by row
          const actualRowsAvailable = Math.floor(originalData.length / unalignedBytesPerRow);
          for (let row = 0; row < Math.min(blocksHigh, actualRowsAvailable); row++) {
            const srcOffset = row * unalignedBytesPerRow;
            const dstOffset = row * bytesPerRow;
            const copyLength = Math.min(unalignedBytesPerRow, originalData.length - srcOffset);
            if (copyLength > 0) {
              paddedData.set(originalData.subarray(srcOffset, srcOffset + copyLength), dstOffset);
            }
          }
        }
        compressedTextureData = paddedData;
      } else {
        compressedTextureData = originalData;
      }

      assertArrayBufferView(compressedTextureData);
      gpuDevice.queue.writeTexture(
        {
          texture,
          mipLevel: level,
        },
        compressedTextureData,
        {
          offset: 0,
          bytesPerRow,
          rowsPerImage: blocksHigh,
        },
        {
          width: Math.ceil(mipWidth / blockInfo.width) * blockInfo.width,
          height: Math.ceil(mipHeight / blockInfo.height) * blockInfo.height,
        }
      );
    }

    await gpuDevice.queue.onSubmittedWorkDone();

    const textureHandle = this.__registerResource(texture);
    return textureHandle;
  }
}
