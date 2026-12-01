import type { Engine } from '../../system/Engine';
/**
 * Creates a material that draws the environment cube map as a screen-space background.
 *
 * Unlike {@link createEnvConstantMaterial}, which samples the cube map from a sphere
 * mesh, this material is meant to be rendered by a buffer-less full-screen pass (see
 * `ForwardRenderPipeline.setBackgroundMaterial`). It reconstructs the world-space view
 * direction per pixel and has no geometry, so the background is independent of the
 * camera's near / far planes, frustum culling and any mesh scale.
 *
 * @param options - Configuration object for the background material
 * @param options.additionalName - Additional name suffix for the material
 * @param options.maxInstancesNumber - Maximum number of material instances
 * @param options.makeOutputSrgb - Whether to convert output to sRGB color space
 * @returns A configured screen-space environment material
 */
export declare function createEnvConstantScreenSpaceMaterial(engine: Engine, { additionalName, maxInstancesNumber, makeOutputSrgb }?: {
    additionalName?: string | undefined;
    makeOutputSrgb?: boolean | undefined;
    maxInstancesNumber?: number | undefined;
}): import("../..").Material;
