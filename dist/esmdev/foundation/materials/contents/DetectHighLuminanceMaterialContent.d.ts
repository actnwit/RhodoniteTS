import { type ShaderSemanticsEnum } from '../../definitions/ShaderSemantics';
import type { Engine } from '../../system/Engine';
import type { AbstractTexture } from '../../textures/AbstractTexture';
import { AbstractMaterialContent } from '../core/AbstractMaterialContent';
/**
 * A material content class that detects high luminance areas in textures and applies correction.
 * This is typically used for bloom effects or tone mapping where bright areas need to be identified.
 */
export declare class DetectHighLuminanceMaterialContent extends AbstractMaterialContent {
    /**
     * Shader semantic for the luminance criterion threshold value.
     * This determines the minimum luminance value to be considered as "high luminance".
     */
    static LuminanceCriterion: ShaderSemanticsEnum;
    /**
     * Creates a new DetectHighLuminanceMaterialContent instance.
     *
     * @param engine - The engine instance
     * @param materialName - The name identifier for this material
     * @param textureToDetectHighLuminance - The source texture to analyze for high luminance areas
     */
    constructor(engine: Engine, materialName: string, textureToDetectHighLuminance: AbstractTexture);
}
