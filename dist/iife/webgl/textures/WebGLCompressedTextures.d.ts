import type { CompressionTextureTypeEnum } from '../../foundation/definitions/CompressionTextureType';
import type { TextureData } from '../../foundation/renderer/CGAPIResourceRepository';
import type { BasisFile } from '../../types/BasisTexture';
import type { Size, WebGLResourceHandle } from '../../types/CommonTypes';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import type { WebGLResource } from '../resources/WebGLResourceRepository';
/**
 * What `WebGLCompressedTextures` needs from the textures module that owns it.
 */
export interface WebGLCompressedTextureResources {
    /** The current WebGL context wrapper, which is replaced when a context is added. */
    getContextWrapper(): WebGLContextWrapper | undefined;
    /** Registers a WebGL object and returns its resource handle. */
    registerResource(obj: WebGLResource): WebGLResourceHandle;
}
/**
 * Creates the compressed textures of the WebGL backend: from pre-transcoded mip data and from Basis Universal files.
 *
 * Owned by `WebGLTextures`, which exposes these operations through its public methods.
 */
export declare class WebGLCompressedTextures {
    private __resources;
    constructor(resources: WebGLCompressedTextureResources);
    private get __glw();
    private __registerResource;
    /**
     * Creates a compressed texture from pre-transcoded texture data for multiple mip levels.
     * This method handles various compressed texture formats and uploads the data to GPU.
     *
     * @param textureDataArray - Array of texture data for each mipmap level
     * @param compressionTextureType - The compression format type (e.g., DXT, ETC, ASTC)
     * @returns Promise that resolves to the handle of the created compressed texture
     */
    createCompressedTexture(textureDataArray: TextureData[], compressionTextureType: CompressionTextureTypeEnum): Promise<WebGLResourceHandle>;
    /**
     * Creates a compressed texture from a Basis Universal file.
     * This method automatically detects the best compression format supported by the hardware
     * and transcodes the Basis file accordingly.
     *
     * @param basisFile - The Basis Universal file containing the compressed texture data
     * @param params - Configuration object for texture creation
     * @param params.border - Border width (must be 0 in WebGL)
     * @returns The handle of the created compressed texture
     */
    createCompressedTextureFromBasis(basisFile: BasisFile, { border, }: {
        border: Size;
    }): WebGLResourceHandle;
}
