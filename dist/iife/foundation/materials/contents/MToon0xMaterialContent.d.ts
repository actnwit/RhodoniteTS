import type { RenderingArgWebGL, RenderingArgWebGpu } from '../../../webgl/types/CommonTypes';
import type { Engine } from '../../system/Engine';
import type { Material } from '../core/Material';
import { CustomMaterialContent, type CustomMaterialContentInit } from './CustomMaterialContent';
/**
 * The material content of the `MToon0x` material type (MToon 0.x, see `MToon0xMaterialType.ts`): before a material is
 * drawn, it sets the up vector of the camera, and the aspect ratio for outlines whose width is in screen space.
 */
export declare class MToon0xMaterialContent extends CustomMaterialContent {
    private readonly __isOutlineWidthScreen;
    /**
     * @param engine - The engine
     * @param init - The options of the material content, from the material type
     */
    constructor(engine: Engine, init: CustomMaterialContentInit);
    /**
     * Sets the camera values for WebGPU rendering.
     *
     * @param params - The parameters
     * @param params.engine - The engine
     * @param params.material - The material
     * @param params.args - The WebGPU rendering arguments
     */
    _setInternalSettingParametersToGpuWebGpu({ engine, material, args, }: {
        engine: Engine;
        material: Material;
        args: RenderingArgWebGpu;
    }): void;
    /**
     * Sets the camera values of the render pass's camera (or the current camera) for WebGL rendering.
     *
     * @param params - The parameters
     * @param params.engine - The engine
     * @param params.material - The material
     * @param params.args - The WebGL rendering arguments
     */
    _setInternalSettingParametersToGpuWebGLPerMaterial({ engine, material, args, }: {
        engine: Engine;
        material: Material;
        shaderProgram: WebGLProgram;
        firstTime: boolean;
        args: RenderingArgWebGL;
    }): void;
    private __setCameraValues;
    /**
     * Converts Unity blend mode enum values to corresponding WebGL blend constants.
     * This method maps Unity's blend mode enumeration to the appropriate
     * WebGL blend function constants for proper alpha blending.
     *
     * @param enumNumber - Unity blend mode enum value
     * @returns Corresponding WebGL blend constant
     */
    static unityBlendEnumCorrespondence(enumNumber: number): number;
}
