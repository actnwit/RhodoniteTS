import { type HdriFormatEnum } from '../../foundation/definitions/HdriFormat';
import type { DirectTextureData } from '../../foundation/renderer/CGAPIResourceRepository';
import type { Engine } from '../../foundation/system/Engine';
import type { Sampler } from '../../foundation/textures/Sampler';
import type { Count, Size } from '../../types/CommonTypes';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
/**
 * What `WebGLCubeTextureFileLoader` needs from the cube textures module that owns it.
 */
export interface WebGLCubeTextureFileLoaderResources {
    /** The current WebGL context wrapper, which is replaced when a context is added. */
    getContextWrapper(): WebGLContextWrapper | undefined;
    /** Creates the cube texture from the decoded faces of every mip level. */
    createCubeTexture(engine: Engine, mipLevelCount: Count, images: Array<{
        posX: DirectTextureData;
        negX: DirectTextureData;
        posY: DirectTextureData;
        negY: DirectTextureData;
        posZ: DirectTextureData;
        negZ: DirectTextureData;
    }>, width: Size, height: Size): [number, Sampler];
}
/**
 * Loads the faces of a cube texture from image files (jpg, hdr, RGBE PNG and RGB9_E5 PNG).
 *
 * Owned by `WebGLCubeTextures`, which exposes these operations through its public methods.
 */
export declare class WebGLCubeTextureFileLoader {
    private __resources;
    constructor(resources: WebGLCubeTextureFileLoaderResources);
    private get __glw();
    createCubeTextureFromFiles(engine: Engine, baseUri: string, mipLevelCount: Count, isNamePosNeg: boolean, hdriFormat: HdriFormatEnum): Promise<[number, Sampler, number, number]>;
    /**
     * Reads back an RGB9_E5 PNG image (hdrpng.js layout, little-endian packed word) and repacks it
     * to the native UNSIGNED_INT_5_9_9_9_REV layout: E[31:27], B[26:18], G[17:9], R[8:0].
     */
    private __decodeRgb9E5PngToNative;
}
