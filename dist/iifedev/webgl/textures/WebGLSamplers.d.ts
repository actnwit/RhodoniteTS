import type { TextureParameterEnum } from '../../foundation/definitions/TextureParameter';
import type { WebGLResourceHandle } from '../../types/CommonTypes';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import type { WebGLResource } from '../resources/WebGLResourceRepository';
/**
 * What `WebGLSamplers` needs from the textures module that owns it.
 */
export interface WebGLSamplerResources {
    /** The current WebGL context wrapper, which is replaced when a context is added. */
    getContextWrapper(): WebGLContextWrapper | undefined;
    /** Registers a WebGL object and returns its resource handle. */
    registerResource(obj: WebGLResource): WebGLResourceHandle;
}
/**
 * Creates the texture samplers of the WebGL backend and keeps the samplers shared by the engine.
 *
 * Owned by `WebGLTextures`, which exposes these operations through its public methods.
 */
export declare class WebGLSamplers {
    private __resources;
    private __samplerClampToEdgeLinearUid;
    private __samplerRepeatNearestUid;
    private __samplerShadowUid;
    private __samplerRepeatTriLinearUid;
    constructor(resources: WebGLSamplerResources);
    private get __glw();
    private __registerResource;
    /**
     * Creates a new texture sampler with the specified filtering and wrapping parameters.
     *
     * @param params - Configuration object for sampler creation
     * @param params.magFilter - Magnification filter mode
     * @param params.minFilter - Minification filter mode
     * @param params.wrapS - Wrapping mode for S coordinate
     * @param params.wrapT - Wrapping mode for T coordinate
     * @param params.wrapR - Wrapping mode for R coordinate
     * @param params.anisotropy - Whether to enable anisotropic filtering
     * @param params.shadowCompareMode - Whether to enable shadow comparison mode
     * @returns The handle of the created sampler
     */
    createTextureSampler({ magFilter, minFilter, wrapS, wrapT, wrapR, anisotropy, shadowCompareMode, }: {
        magFilter: TextureParameterEnum;
        minFilter: TextureParameterEnum;
        wrapS: TextureParameterEnum;
        wrapT: TextureParameterEnum;
        wrapR: TextureParameterEnum;
        anisotropy: boolean;
        shadowCompareMode: boolean;
    }): number;
    /**
     * Creates or returns an existing texture sampler with clamp-to-edge wrapping and linear filtering.
     * This method implements a singleton pattern for commonly used sampler configurations.
     *
     * @returns The handle of the clamp-to-edge linear sampler
     */
    createOrGetTextureSamplerClampToEdgeLinear(): number;
    /**
     * Creates or returns an existing texture sampler with repeat wrapping and nearest filtering.
     * This method implements a singleton pattern for commonly used sampler configurations.
     *
     * @returns The handle of the repeat nearest sampler
     */
    createOrGetTextureSamplerRepeatNearest(): number;
    /**
     * Creates or returns an existing texture sampler with repeat wrapping and trilinear filtering.
     * This method implements a singleton pattern for commonly used sampler configurations.
     *
     * @returns The handle of the repeat trilinear sampler
     */
    createOrGetTextureSamplerRepeatTriLinear(): number;
    /**
     * Creates or returns an existing texture sampler configured for shadow mapping.
     * This sampler uses nearest filtering and enables shadow comparison functionality.
     *
     * @returns The handle of the shadow sampler
     */
    createOrGetTextureSamplerShadow(): number;
}
