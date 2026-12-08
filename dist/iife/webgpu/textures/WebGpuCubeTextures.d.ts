import { type HdriFormatEnum } from '../../foundation/definitions/HdriFormat';
import type { DirectTextureData } from '../../foundation/renderer/CGAPIResourceRepository';
import type { Engine } from '../../foundation/system/Engine';
import { Sampler } from '../../foundation/textures/Sampler';
import type { Count, Size, WebGPUResourceHandle } from '../../types/CommonTypes';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import type { WebGpuResource } from '../resources/WebGpuResourceRepository';
/**
 * What `WebGpuCubeTextures` needs from the resource repository that owns it.
 */
export interface WebGpuCubeTextureResources {
    /** The device wrapper, which is set when the repository is given a device. */
    getDeviceWrapper(): WebGpuDeviceWrapper | undefined;
    /** Registers a WebGPU object and returns its resource handle. */
    registerResource(obj: WebGpuResource): WebGPUResourceHandle;
    /** Returns the WebGPU object of a resource handle. */
    getResource(handle: WebGPUResourceHandle): WebGpuResource | undefined;
}
/**
 * Creates the cube textures of the WebGPU backend (from decoded images and image files) and reads their faces back.
 *
 * Owned by `WebGpuResourceRepository`, which exposes these operations through its public methods.
 */
export declare class WebGpuCubeTextures {
    private __resources;
    constructor(resources: WebGpuCubeTextureResources);
    private get __webGpuDeviceWrapper();
    private __registerResource;
    private __getResource;
    /**
     * create a CubeTexture
     *
     * @param mipLevelCount
     * @param images
     * @param width
     * @param height
     * @returns resource handle
     */
    createCubeTexture(engine: Engine, mipLevelCount: Count, images: Array<{
        posX: DirectTextureData;
        negX: DirectTextureData;
        posY: DirectTextureData;
        negY: DirectTextureData;
        posZ: DirectTextureData;
        negZ: DirectTextureData;
    }>, width: Size, height: Size): [number, Sampler];
    /**
     * Create Cube Texture from image files.
     * @param baseUri the base uri to load images;
     * @param mipLevelCount the number of mip levels (include root level). if no mipmap, the value should be 1;
     * @returns the WebGLResourceHandle for the generated Cube Texture
     */
    createCubeTextureFromFiles(engine: Engine, baseUri: string, mipLevelCount: Count, isNamePosNeg: boolean, hdriFormat: HdriFormatEnum): Promise<[number, Sampler, number, number]>;
    /**
     * Loads RGB9_E5 PNG cubemap faces and uploads them as a native rgb9e5ufloat cube texture.
     * rgb9e5ufloat is 4 bytes per texel and filterable; the hardware converts the shared-exponent
     * values before filtering, so smooth prefiltered reflections do not band.
     */
    private __createCubeTextureRgb9E5FromFiles;
    /**
     * Reads pixel data from a specific face of a cube texture.
     * Uses a shader-based approach to sample the cubemap and render to a 2D texture,
     * then copies the result to a buffer for CPU access.
     *
     * @param textureHandle - Handle to the cube texture
     * @param width - Width of the face texture
     * @param height - Height of the face texture
     * @param faceIndex - Index of the cube face (0=+X, 1=-X, 2=+Y, 3=-Y, 4=+Z, 5=-Z)
     * @returns Promise resolving to the pixel data as a Uint8Array (RGBA format)
     */
    getCubeTexturePixelData(textureHandle: WebGPUResourceHandle, width: number, height: number, faceIndex: number): Promise<Uint8Array>;
}
