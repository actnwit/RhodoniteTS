import { type HdriFormatEnum } from '../../foundation/definitions/HdriFormat';
import type { DirectTextureData } from '../../foundation/renderer/CGAPIResourceRepository';
import type { Engine } from '../../foundation/system/Engine';
import { Sampler } from '../../foundation/textures/Sampler';
import type { BasisFile } from '../../types/BasisTexture';
import type { Count, Size, WebGLResourceHandle } from '../../types/CommonTypes';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import type { WebGLResource } from '../resources/WebGLResourceRepository';
/**
 * What `WebGLCubeTextures` needs from the resource repository that owns it.
 */
export interface WebGLCubeTextureResources {
    /** The current WebGL context wrapper, which is replaced when a context is added. */
    getContextWrapper(): WebGLContextWrapper | undefined;
    /** Registers a WebGL object and returns its resource handle. */
    registerResource(obj: WebGLResource): WebGLResourceHandle;
    /** Returns the WebGL object of a resource handle. */
    getWebGLResource(handle: WebGLResourceHandle): WebGLResource | null;
}
/**
 * Creates the cube textures of the WebGL2 backend (from decoded images, image files and Basis files) and reads
 * their faces back.
 *
 * Owned by `WebGLResourceRepository`, which exposes these operations through its public methods.
 */
export declare class WebGLCubeTextures {
    private __resources;
    private __fileLoader;
    constructor(resources: WebGLCubeTextureResources);
    private get __glw();
    private __registerResource;
    private getWebGLResource;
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
    createCubeTextureFromBasis(basisFile: BasisFile, { magFilter, minFilter, wrapS, wrapT, border, }: {
        border?: number | undefined;
        magFilter?: import("../..").TextureParameterEnum | undefined;
        minFilter?: import("../..").TextureParameterEnum | undefined;
        wrapS?: import("../..").TextureParameterEnum | undefined;
        wrapT?: import("../..").TextureParameterEnum | undefined;
    }): {
        resourceHandle: number;
        width: number;
        height: number;
    };
    /**
     * Reads pixel data from a specific face of a cube texture.
     * This creates a temporary framebuffer, attaches the cube face, and reads the pixels.
     * For floating-point textures (HDR), it uses a shader-based approach to sample and convert.
     *
     * @param textureHandle - Handle to the cube texture
     * @param width - Width of the face texture
     * @param height - Height of the face texture
     * @param faceIndex - Index of the cube face (0=+X, 1=-X, 2=+Y, 3=-Y, 4=+Z, 5=-Z)
     * @returns Promise resolving to the pixel data as a Uint8Array (RGBA format)
     */
    getCubeTexturePixelData(textureHandle: WebGLResourceHandle, width: number, height: number, faceIndex: number): Promise<Uint8Array>;
    /**
     * Reads cube texture data using a shader-based approach.
     * This is used for HDR/float textures that cannot be read directly.
     *
     * @param gl - WebGL2 rendering context
     * @param cubeTexture - The cube texture to read from
     * @param width - Width of the face texture
     * @param height - Height of the face texture
     * @param faceIndex - Index of the cube face (0=+X, 1=-X, 2=+Y, 3=-Y, 4=+Z, 5=-Z)
     * @param isHdrFormat - Whether the texture is HDR format (applies tone mapping and gamma correction if true)
     */
    private __readCubeTextureWithShader;
}
