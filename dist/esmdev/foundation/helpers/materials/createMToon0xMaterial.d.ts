import type { Vrm0xMaterialProperty } from '../../../types';
import type { Count } from '../../../types/CommonTypes';
import type { MaterialOfType } from '../../materials/schema/defineMaterialType';
import type { Engine } from '../../system/Engine';
import type { Sampler } from '../../textures/Sampler';
import { MToon0x } from './MToon0xMaterialType';
/**
 * Creates an MToon 0.x material for VRM character rendering with toon shading.
 * This material implements the MToon 0.x specification for anime/toon-style rendering.
 *
 * The VRM 0.x material properties (Unity shader properties) set the features (outline, blend and debug modes), the
 * parameters and the render state (blending, culling, depth write) of the {@link MToon0x} material.
 *
 * @param options - Configuration object for the MToon 0.x material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.isMorphing - Enable morph target animation support
 * @param options.isSkinning - Enable skeletal animation support
 * @param options.isLighting - Enable lighting calculations
 * @param options.useTangentAttribute - Use tangent attributes for normal mapping
 * @param options.isOutline - Enable outline rendering
 * @param options.materialProperties - MToon material property definitions
 * @param options.textures - Unused; the importer binds the textures
 * @param options.samplers - Unused; the importer binds the textures with their samplers
 * @param options.debugMode - Debug mode settings (overrides `_DebugMode`)
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @param options.makeOutputSrgb - Whether to convert output to sRGB color space
 * @returns A configured MToon 0.x Material instance
 */
export declare function createMToon0xMaterial(engine: Engine, { additionalName, isMorphing, isSkinning, isLighting, useTangentAttribute, isOutline, materialProperties, debugMode, maxInstancesNumber, makeOutputSrgb, }: {
    additionalName?: string;
    isMorphing?: boolean;
    isSkinning?: boolean;
    isLighting?: boolean;
    useTangentAttribute?: boolean;
    isOutline?: boolean;
    materialProperties?: Vrm0xMaterialProperty;
    textures?: any[];
    samplers?: Sampler[];
    debugMode?: any;
    maxInstancesNumber?: Count;
    makeOutputSrgb?: boolean;
}): MaterialOfType<typeof MToon0x>;
