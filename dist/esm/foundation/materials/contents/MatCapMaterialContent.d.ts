import { ShaderSemanticsClass } from '../../definitions/ShaderSemantics';
import type { Engine } from '../../system/Engine';
import { AbstractTexture } from '../../textures/AbstractTexture';
import type { Sampler } from '../../textures/Sampler';
import { AbstractMaterialContent } from '../core/AbstractMaterialContent';
/**
 * Material content implementation for MatCap (Material Capture) rendering.
 * MatCap is a technique that captures material appearance from a sphere under specific lighting conditions
 * and applies it to 3D objects for realistic material representation.
 */
export declare class MatCapMaterialContent extends AbstractMaterialContent {
    static MatCapTexture: ShaderSemanticsClass;
    /**
     * Creates a new MatCap material content instance.
     *
     * @param engine - The engine instance
     * @param materialName - The name identifier for this material
     * @param isSkinning - Whether this material supports skeletal animation/skinning
     * @param uri - Optional URI to load the MatCap texture from
     * @param texture - Optional pre-existing texture to use as the MatCap texture
     * @param sampler - Optional sampler settings for texture sampling behavior
     */
    constructor(engine: Engine, materialName: string, isSkinning: boolean, uri?: string, texture?: AbstractTexture, sampler?: Sampler);
}
