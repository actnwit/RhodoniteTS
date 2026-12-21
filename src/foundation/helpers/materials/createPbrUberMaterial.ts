import type { Count } from '../../../types/CommonTypes';
import type { ShaderSemanticsInfo } from '../../definitions/ShaderSemanticsInfo';
import type { FeatureOptions, MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { Engine } from '../../system/Engine';
import { PbrUber } from './PbrUberMaterialType';

export type PbrUberMaterialOptions = {
  isPbr?: boolean;
  additionalShaderSemanticInfo?: ShaderSemanticsInfo[];
  additionalName?: string;
  isMorphing?: boolean;
  isSkinning?: boolean;
  isLighting?: boolean;
  isOcclusion?: boolean;
  isEmissive?: boolean;
  isClearcoat?: boolean;
  isTransmission?: boolean;
  isVolume?: boolean;
  isSheen?: boolean;
  isSpecular?: boolean;
  isIridescence?: boolean;
  isAnisotropy?: boolean;
  isDispersion?: boolean;
  isEmissiveStrength?: boolean;
  isDiffuseTransmission?: boolean;
  isShadow?: boolean;
  useNormalTexture?: boolean;
  /**
   * The features of the {@link PbrUber} material type to enable or disable, over the options above. For example,
   * `{ clearcoatNormalTexture: false }` makes a clearcoat material that does not sample a clearcoat normal texture
   * (the textures of the extensions are features, enabled by default, so that a material can leave out the textures it
   * does not use: a device allows few textures per shader stage).
   */
  features?: FeatureOptions<(typeof PbrUber)['schema']>;
  maxInstancesNumber?: Count;
};

/**
 * Creates a PBR (Physically Based Rendering) Uber material with extensive feature support.
 * This is a comprehensive material that supports various PBR extensions and features.
 *
 * This is the option-based entry point of the {@link PbrUber} material type. It returns a typed material
 * (`material.params`); the parameters of the features it enables from run-time options are optional. `PbrUber.create`
 * creates the same material, and literal feature options there make those parameters required or absent.
 *
 * @param options - Configuration object for the PBR material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.isMorphing - Enable morph target animation support
 * @param options.isSkinning - Enable skeletal animation support
 * @param options.isLighting - Enable lighting calculations
 * @param options.isOcclusion - Enable ambient occlusion texture support
 * @param options.isEmissive - Enable emissive texture support
 * @param options.isClearcoat - Enable clear coat extension (KHR_materials_clearcoat)
 * @param options.isTransmission - Enable transmission extension (KHR_materials_transmission)
 * @param options.isVolume - Enable volume extension (KHR_materials_volume)
 * @param options.isSheen - Enable sheen extension (KHR_materials_sheen)
 * @param options.isSpecular - Enable specular extension (KHR_materials_specular)
 * @param options.isIridescence - Enable iridescence extension (KHR_materials_iridescence)
 * @param options.isAnisotropy - Enable anisotropy extension (KHR_materials_anisotropy)
 * @param options.isDispersion - Enable dispersion extension (KHR_materials_dispersion)
 * @param options.isEmissiveStrength - Enable emissive strength extension
 * @param options.isDiffuseTransmission - Enable diffuse transmission extension
 * @param options.isShadow - Enable shadow mapping support
 * @param options.useNormalTexture - Enable normal texture support
 * @param options.features - The features of the material type to enable or disable, over the other options
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @returns A configured PBR Uber Material instance
 */
export function createPbrUberMaterial(
  engine: Engine,
  {
    additionalName = '',
    isMorphing = true,
    isSkinning = true,
    isLighting = true,
    isOcclusion = false,
    isEmissive = false,
    isClearcoat = false,
    isTransmission = false,
    isVolume = false,
    isSheen = false,
    isSpecular = false,
    isIridescence = false,
    isAnisotropy = false,
    isDispersion = false,
    isEmissiveStrength = false,
    isDiffuseTransmission = false,
    isShadow = false,
    useNormalTexture = true,
    features: featureOverrides = {},
    maxInstancesNumber = engine.config.materialCountPerBufferView,
  }: PbrUberMaterialOptions = {}
): MaterialOfType<typeof PbrUber> {
  const features: FeatureOptions<(typeof PbrUber)['schema']> = {
    lighting: isLighting,
    shadow: isShadow,
    skinning: isSkinning,
    morphing: isMorphing,
    normalTexture: useNormalTexture,
    occlusion: isOcclusion,
    emissive: isEmissive,
    clearcoat: isClearcoat,
    transmission: isTransmission,
    volume: isVolume,
    sheen: isSheen,
    specular: isSpecular,
    iridescence: isIridescence,
    anisotropy: isAnisotropy,
    dispersion: isDispersion,
    emissiveStrength: isEmissiveStrength,
    diffuseTransmission: isDiffuseTransmission,
    ...featureOverrides,
  };
  return PbrUber.create(engine, { features, additionalName, maxInstancesNumber });
}
