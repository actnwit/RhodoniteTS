import type { Index } from '../../types/CommonTypes';
/**
 * What `WebGLTextureUnitState` needs from the context wrapper that owns it.
 */
export interface WebGLTextureUnitStateResources {
    /** The raw WebGL context whose texture units are tracked. */
    getContext(): WebGL2RenderingContext;
}
/**
 * Tracks the active texture unit and the textures and samplers bound to the units of a WebGL context, so that the
 * redundant bindings are skipped.
 *
 * Owned by `WebGLContextWrapper`, which exposes these operations through its public methods.
 */
export declare class WebGLTextureUnitState {
    private __resources;
    private __activeTextureBackup;
    private __activeTextures2D;
    private __activeTextures2DArray;
    private __activeTexturesCube;
    private __boundTextures;
    private __boundSamplers;
    constructor(resources: WebGLTextureUnitStateResources);
    private get __gl();
    /**
     * Activates a texture unit for subsequent texture operations.
     * Optimized to avoid redundant state changes.
     * @param activeTextureIndex - The texture unit index to activate
     */
    private __activeTexture;
    /**
     * Binds a 2D texture to a specific texture unit.
     * Optimized to avoid redundant state changes.
     * @param activeTextureIndex - The texture unit index
     * @param texture - The 2D texture to bind
     */
    bindTexture2D(activeTextureIndex: Index, texture: WebGLTexture): void;
    /**
     * Binds a 2D array texture to a specific texture unit.
     * Optimized to avoid redundant state changes.
     * @param activeTextureIndex - The texture unit index
     * @param texture - The 2D array texture to bind
     */
    bindTexture2DArray(activeTextureIndex: Index, texture: WebGLTexture): void;
    /**
     * Binds a sampler object to a specific texture unit.
     * Optimized to avoid redundant state changes.
     * @param activeTextureIndex - The texture unit index
     * @param sampler - The sampler object to bind
     */
    bindTextureSampler(activeTextureIndex: Index, sampler: WebGLSampler): void;
    /**
     * Binds a cube map texture to a specific texture unit.
     * Optimized to avoid redundant state changes.
     * @param activeTextureIndex - The texture unit index
     * @param texture - The cube map texture to bind
     */
    bindTextureCube(activeTextureIndex: Index, texture: WebGLTexture): void;
    /**
     * Unbinds a 2D texture from a specific texture unit.
     * @param activeTextureIndex - The texture unit index
     */
    unbindTexture2D(activeTextureIndex: Index): void;
    /**
     * Unbinds a 2D array texture from a specific texture unit.
     * @param activeTextureIndex - The texture unit index
     */
    unbindTexture2DArray(activeTextureIndex: Index): void;
    /**
     * Unbinds a cube map texture from a specific texture unit.
     * @param activeTextureIndex - The texture unit index
     */
    unbindTextureCube(activeTextureIndex: Index): void;
    /**
     * Unbinds all currently bound textures from all texture units.
     * This is useful for cleanup operations.
     */
    unbindTextures(): void;
}
