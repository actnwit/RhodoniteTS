import type { CompressionTextureTypeEnum } from '../../foundation/definitions/CompressionTextureType';
import type { TextureData } from '../../foundation/renderer/CGAPIResourceRepository';
import type { BasisFile } from '../../types/BasisTexture';
import type { WebGPUResourceHandle } from '../../types/CommonTypes';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import type { WebGpuResource } from '../resources/WebGpuResourceRepository';
/**
 * What `WebGpuCompressedTextures` needs from the resource repository that owns it.
 */
export interface WebGpuCompressedTextureResources {
    /** The device wrapper, which is set when the repository is given a device. */
    getDeviceWrapper(): WebGpuDeviceWrapper | undefined;
    /** Registers a WebGPU object and returns its resource handle. */
    registerResource(obj: WebGpuResource): WebGPUResourceHandle;
}
/**
 * Creates the block-compressed textures of the WebGPU backend, from Basis files and from transcoded level data.
 *
 * Owned by `WebGpuResourceRepository`, which exposes these operations through its public methods.
 */
export declare class WebGpuCompressedTextures {
    private __resources;
    constructor(resources: WebGpuCompressedTextureResources);
    private get __webGpuDeviceWrapper();
    private __registerResource;
    /**
     * create CompressedTextureFromBasis
     * @param basisFile
     * @returns
     */
    createCompressedTextureFromBasis(basisFile: BasisFile): WebGPUResourceHandle;
    /**
     * Create and bind compressed texture object
     * @param textureDataArray transcoded texture data for each mipmaps(levels)
     * @param compressionTextureType
     */
    createCompressedTexture(textureDataArray: TextureData[], compressionTextureType: CompressionTextureTypeEnum): Promise<WebGPUResourceHandle>;
}
