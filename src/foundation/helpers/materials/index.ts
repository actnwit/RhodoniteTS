export { ClassicUber, type ClassicUberMaterialType } from './ClassicUberMaterialType';
export { ColorGradingUsingLUTs, type ColorGradingUsingLUTsMaterialType } from './ColorGradingUsingLUTsMaterialType';
export { createClassicUberMaterial } from './createClassicUberMaterial';
export { createColorGradingUsingLUTsMaterial } from './createColorGradingUsingLUTsMaterial';
export { createDepthEncodeMaterial } from './createDepthEncodeMaterial';
export { createDepthMomentEncodeMaterial } from './createDepthMomentEncodeMaterial';
export { createDetectHighLuminanceMaterial } from './createDetectHighLuminanceMaterial';
export { createEntityUIDOutputMaterial } from './createEntityUIDOutputMaterial';
export { createEnvConstantMaterial } from './createEnvConstantMaterial';
export { createEnvConstantScreenSpaceMaterial } from './createEnvConstantScreenSpaceMaterial';
export { createFlatMaterial } from './createFlatMaterial';
export { createFurnaceTestMaterial } from './createFurnaceTestMaterial';
export { createFXAA3QualityMaterial } from './createFXAA3QualityMaterial';
export { createGammaCorrectionMaterial } from './createGammaCorrectionMaterial';
export { createGaussianBlurForEncodedDepthMaterial } from './createGaussianBlurForEncodedDepthMaterial';
export { createGaussianBlurMaterial } from './createGaussianBlurMaterial';
export { createMatCapMaterial } from './createMatCapMaterial';
export { changeMaterial, createMaterial, recreateMaterial } from './createMaterial';
// Node-based materials and MToon are exported from 'rhodonite/optional-materials' (see optionalMaterials.ts).
// Keeping them out of this barrel lets bundlers drop them from applications that only use other materials.
export { createPanoramaToCubeMaterial } from './createPanoramaToCubeMaterial';
export { createParaboloidDepthMomentEncodeMaterial } from './createParaboloidDepthMomentEncodeMaterial';
export { createPbrUberMaterial, type PbrUberMaterialOptions } from './createPbrUberMaterial';
export { createPrefilterIBLMaterial } from './createPrefilterIBLMaterial';
export { createShadowMapDecodeClassicSingleMaterial } from './createShadowMapDecodeClassicSingleMaterial';
export { createSummedAreaTableMaterial } from './createSummedAreaTableMaterial';
export { createSynthesizeHDRMaterial } from './createSynthesizeHDRMaterial';
export { createToneMappingMaterial } from './createToneMappingMaterial';
export { createVarianceShadowMapDecodeClassicSingleMaterial } from './createVarianceShadowMapDecodeClassicSingleMaterial';
export { DepthEncode, type DepthEncodeMaterialType } from './DepthEncodeMaterialType';
export { DepthMomentEncode, type DepthMomentEncodeMaterialType } from './DepthMomentEncodeMaterialType';
export { DetectHighLuminance, type DetectHighLuminanceMaterialType } from './DetectHighLuminanceMaterialType';
export { EntityUIDOutput, type EntityUIDOutputMaterialType } from './EntityUIDOutputMaterialType';
export { EnvConstant, type EnvConstantMaterialType } from './EnvConstantMaterialType';
export { EnvConstantScreenSpace, type EnvConstantScreenSpaceMaterialType } from './EnvConstantScreenSpaceMaterialType';
export { Flat, type FlatMaterialType } from './FlatMaterialType';
export { FurnaceTest, type FurnaceTestMaterialType } from './FurnaceTestMaterialType';
export { FXAA3Quality, type FXAA3QualityMaterialType } from './FXAA3QualityMaterialType';
export { GammaCorrection, type GammaCorrectionMaterialType } from './GammaCorrectionMaterialType';
export {
  GaussianBlurForEncodedDepth,
  type GaussianBlurForEncodedDepthMaterialType,
} from './GaussianBlurForEncodedDepthMaterialType';
export { GaussianBlurMaterial, type GaussianBlurMaterialType } from './GaussianBlurMaterialType';
export { MatCap, type MatCapMaterialType } from './MatCapMaterialType';
export { reuseOrRecreateCustomMaterial } from './nodeBasedMaterialCommon';
export { PanoramaToCube, type PanoramaToCubeMaterialType } from './PanoramaToCubeMaterialType';
export {
  ParaboloidDepthMomentEncode,
  type ParaboloidDepthMomentEncodeMaterialType,
} from './ParaboloidDepthMomentEncodeMaterialType';
export { getGltfMaterialBindingsOf, PbrUber, type PbrUberMaterialType } from './PbrUberMaterialType';
export { PrefilterIBL, type PrefilterIBLMaterialType } from './PrefilterIBLMaterialType';
export { ShadowMapDecodeClassic, type ShadowMapDecodeClassicMaterialType } from './ShadowMapDecodeClassicMaterialType';
export { SynthesizeHDR, type SynthesizeHDRMaterialType } from './SynthesizeHDRMaterialType';
export { ToneMapping, type ToneMappingMaterialType } from './ToneMappingMaterialType';
export {
  VarianceShadowMapDecodeClassic,
  type VarianceShadowMapDecodeClassicMaterialType,
} from './VarianceShadowMapDecodeClassicMaterialType';
