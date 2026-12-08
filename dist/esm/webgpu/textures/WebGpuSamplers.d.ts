import { type TextureParameterEnum } from '../../foundation/definitions/TextureParameter';
import type { WebGPUResourceHandle } from '../../types/CommonTypes';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import type { WebGpuResource } from '../resources/WebGpuResourceRepository';
/**
 * What `WebGpuSamplers` needs from the textures module that owns it.
 */
export interface WebGpuSamplerResources {
    /** The device wrapper, which is set when the repository is given a device. */
    getDeviceWrapper(): WebGpuDeviceWrapper | undefined;
    /** Registers a WebGPU object and returns its resource handle. */
    registerResource(obj: WebGpuResource): WebGPUResourceHandle;
}
/**
 * Creates the texture samplers of the WebGPU backend.
 *
 * Owned by `WebGpuTextures`, which exposes these operations through its public methods.
 */
export declare class WebGpuSamplers {
    private __resources;
    constructor(resources: WebGpuSamplerResources);
    private get __webGpuDeviceWrapper();
    private __registerResource;
    /**
     * Creates a texture sampler with the specified filtering and wrapping parameters.
     * The sampler defines how textures are filtered and wrapped when accessed in shaders.
     *
     * @param params - Configuration object for the sampler
     * @param params.magFilter - Magnification filter mode
     * @param params.minFilter - Minification filter mode
     * @param params.wrapS - Wrapping mode for S (U) texture coordinate
     * @param params.wrapT - Wrapping mode for T (V) texture coordinate
     * @param params.wrapR - Wrapping mode for R (W) texture coordinate
     * @param params.anisotropy - Whether to enable anisotropic filtering
     * @returns Handle to the created sampler resource
     */
    createTextureSampler({ magFilter, minFilter, wrapS, wrapT, wrapR, anisotropy, }: {
        magFilter: TextureParameterEnum;
        minFilter: TextureParameterEnum;
        wrapS: TextureParameterEnum;
        wrapT: TextureParameterEnum;
        wrapR: TextureParameterEnum;
        anisotropy: boolean;
    }): WebGPUResourceHandle;
}
