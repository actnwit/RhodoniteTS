import type { BasisFile } from '../../types/BasisTexture';
import type { Index } from '../../types/CommonTypes';
import type { BasisCompressionTypeEnum } from '../definitions/BasisCompressionType';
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
export declare function decodeBasisImage(basisFile: BasisFile, basisCompressionType: BasisCompressionTypeEnum, imageIndex: Index, levelIndex: Index): Uint8Array<ArrayBuffer>;
