import type { BasisFile } from '../../types/BasisTexture';
import type { Index } from '../../types/CommonTypes';
import type { BasisCompressionTypeEnum } from '../definitions/BasisCompressionType';
import { Logger } from '../misc/Logger';

/**
 * Decodes a specific image and mip level from a Basis Universal file to the target compression format.
 * This method handles the transcoding process from Basis format to hardware-specific formats.
 *
 * @param basisFile - The Basis Universal file containing the texture data
 * @param basisCompressionType - The target compression format to transcode to
 * @param imageIndex - Index of the image to decode (for texture arrays)
 * @param levelIndex - Mip level index to decode
 * @returns Uint8Array containing the transcoded texture data
 */
export function decodeBasisImage(
  basisFile: BasisFile,
  basisCompressionType: BasisCompressionTypeEnum,
  imageIndex: Index,
  levelIndex: Index
) {
  const extractSize = basisFile.getImageTranscodedSizeInBytes(imageIndex, levelIndex, basisCompressionType!.index);
  const textureSource = new Uint8Array(extractSize);
  if (!basisFile.transcodeImage(textureSource, imageIndex, levelIndex, basisCompressionType!.index, 0, 0)) {
    Logger.default.error('failed to transcode the image.');
  }
  return textureSource;
}
