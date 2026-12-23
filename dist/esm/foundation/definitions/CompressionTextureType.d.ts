import { type EnumIO } from '../misc/EnumIO';
type BlockInfo = {
    byteSize: number;
    width: number;
    height: number;
};
export interface CompressionTextureTypeEnum extends EnumIO {
    webgpu?: string;
    blockInfo?: BlockInfo;
}
declare function from(index: number): CompressionTextureTypeEnum;
declare function fromString(str: string): CompressionTextureTypeEnum;
/**
 * Returns the sRGB variant of a compressed format (the same blocks, whose RGB the sampler decodes from sRGB), or
 * undefined when the format has none or is an sRGB format itself. Covers the formats that the KTX2 loader transcodes to.
 */
declare function getSrgbVariant(type: CompressionTextureTypeEnum): CompressionTextureTypeEnum | undefined;
export declare const CompressionTextureType: Readonly<{
    ASTC_RGBA_4x4: CompressionTextureTypeEnum;
    ASTC_RGBA_5x4: CompressionTextureTypeEnum;
    ASTC_RGBA_5x5: CompressionTextureTypeEnum;
    ASTC_RGBA_6x5: CompressionTextureTypeEnum;
    ASTC_RGBA_6x6: CompressionTextureTypeEnum;
    ASTC_RGBA_8x5: CompressionTextureTypeEnum;
    ASTC_RGBA_8x6: CompressionTextureTypeEnum;
    ASTC_RGBA_8x8: CompressionTextureTypeEnum;
    ASTC_RGBA_10x5: CompressionTextureTypeEnum;
    ASTC_RGBA_10x6: CompressionTextureTypeEnum;
    ASTC_RGBA_10x8: CompressionTextureTypeEnum;
    ASTC_RGBA_10x10: CompressionTextureTypeEnum;
    ASTC_RGBA_12x10: CompressionTextureTypeEnum;
    ASTC_RGBA_12x12: CompressionTextureTypeEnum;
    ASTC_SRGB_4x4: CompressionTextureTypeEnum;
    ASTC_SRGB_5x4: CompressionTextureTypeEnum;
    ASTC_SRGB_5x5: CompressionTextureTypeEnum;
    ASTC_SRGB_6x5: CompressionTextureTypeEnum;
    ASTC_SRGB_6x6: CompressionTextureTypeEnum;
    ASTC_SRGB_8x5: CompressionTextureTypeEnum;
    ASTC_SRGB_8x6: CompressionTextureTypeEnum;
    ASTC_SRGB_8x8: CompressionTextureTypeEnum;
    ASTC_SRGB_10x5: CompressionTextureTypeEnum;
    ASTC_SRGB_10x6: CompressionTextureTypeEnum;
    ASTC_SRGB_10x8: CompressionTextureTypeEnum;
    ASTC_SRGB_10x10: CompressionTextureTypeEnum;
    ASTC_SRGB_12x10: CompressionTextureTypeEnum;
    ASTC_SRGB_12x12: CompressionTextureTypeEnum;
    S3TC_RGB_DXT1: CompressionTextureTypeEnum;
    S3TC_RGBA_DXT1: CompressionTextureTypeEnum;
    S3TC_RGBA_DXT3: CompressionTextureTypeEnum;
    S3TC_RGBA_DXT5: CompressionTextureTypeEnum;
    BPTC_RGBA: CompressionTextureTypeEnum;
    PVRTC_RGBA_4BPPV1: CompressionTextureTypeEnum;
    PVRTC_RGB_4BPPV1: CompressionTextureTypeEnum;
    ETC2_RGBA8_EAC: CompressionTextureTypeEnum;
    ETC2_RGB8: CompressionTextureTypeEnum;
    ETC1_RGB: CompressionTextureTypeEnum;
    RGBA8_EXT: CompressionTextureTypeEnum;
    S3TC_SRGB_DXT1: CompressionTextureTypeEnum;
    S3TC_SRGB_ALPHA_DXT5: CompressionTextureTypeEnum;
    BPTC_SRGB_ALPHA: CompressionTextureTypeEnum;
    ETC2_SRGB8_ALPHA8_EAC: CompressionTextureTypeEnum;
    ETC2_SRGB8: CompressionTextureTypeEnum;
    from: typeof from;
    fromString: typeof fromString;
    getSrgbVariant: typeof getSrgbVariant;
}>;
export {};
