/**
 * The transfer function the RGB channels of a texture are encoded with: `srgb` (the sRGB transfer function, as color
 * images are usually stored) or `linear` (data such as normals, roughness or occlusion). The alpha channel is linear
 * in both.
 *
 * A texture parameter of a material type declares the color space its shader expects (`colorSpace` in the texture
 * parameter options), and a texture can record the color space it is stored in (`AbstractTexture.colorSpace`). When
 * both are known and differ, binding the texture logs a warning.
 */
export type TextureColorSpace = 'srgb' | 'linear';
