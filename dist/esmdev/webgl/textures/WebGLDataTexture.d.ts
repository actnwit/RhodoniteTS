import type { Engine } from '../../foundation/system/Engine';
import type { CGAPIResourceHandle } from '../../types/CommonTypes';
import type { InstanceSidTable } from '../draw/InstanceSidTable';
/**
 * The data texture of the WebGL2 renderer: an RGBA32F texture that holds the GPU instance data (the component and
 * material data read by the shaders), the morph target data after it, and, for multi-draw rendering, the instance
 * SID / remap tables in reserved rows at the end.
 *
 * Owned by `WebGLStrategyWebGL2`, which calls `update` when the GPU instance data changed and binds the texture to
 * texture unit 0 when it draws.
 */
export declare class WebGLDataTexture {
    private __engine;
    private __onDeleted;
    private __dataTextureUid;
    /** Layout of the instance SID / remap regions inside the data texture. */
    private __dataTextureWidth;
    private __instanceSidBaseRow;
    private __instanceRemapBaseRow;
    private __instanceSidBaseVec4;
    private __instanceRemapBaseVec4;
    private __instanceSidCapacity;
    /**
     * Total byte length of the GPUVertexData (morph target) buffers that the current data texture
     * contains. They are appended after the instance data, so the texture has to be recreated when
     * a mesh setup adds new ones.
     */
    private __dataTextureMorphDataByteLength;
    private __lastGpuInstanceDataBufferCount;
    /**
     * @param engine - The engine
     * @param onDeleted - Called whenever the texture is deleted (to be recreated by the next `update`), so that the
     *   owner binds the new texture at the next draw
     */
    constructor(engine: Engine, onDeleted: () => void);
    /** The texture, or `InvalidCGAPIResourceUid` until the next `update` creates it. */
    get textureUid(): CGAPIResourceHandle;
    /** The index (in vec4 texels) of the instance SID region in the data texture. */
    get instanceSidBaseVec4(): number;
    /** The index (in vec4 texels) of the instance remap region in the data texture. */
    get instanceRemapBaseVec4(): number;
    /**
     * Creates the data texture, or uploads the changed data of the GPU instance data to it.
     * This method handles the actual texture creation, data copying, and GPU upload.
     *
     * @remarks
     * This method performs several critical operations:
     * - Retrieves the GPU instance data buffer from memory manager
     * - Calculates appropriate texture size based on the reserved layout
     * - Handles both texture creation (first time) and texture updates (subsequent calls)
     * - Combines GPU instance data with morph target data for complete texture
     * - Uploads only the bytes in use, not the whole reserved capacity
     * - Manages texture alignment and padding requirements
     */
    update(): void;
    /**
     * Uploads the bytes `[start, end)` of the GPU instance data (16-byte aligned, in the concatenated layers) to the
     * data texture, where texel `n` holds bytes `16n` to `16n + 15`. The range is split into a partial first row, full
     * rows and a partial last row.
     *
     * @param layerArray - The whole memory of the layer that contains the range
     * @param layerByteOffset - The byte offset of the layer in the concatenated layers
     */
    private __uploadDataTextureTexels;
    /**
     * Recreates the data texture when the mesh setup added morph target data.
     *
     * @remarks
     * The GPUVertexData (morph target) buffers are laid out after the instance data in the data
     * texture, so new buffers change the texture layout and the texture has to be recreated. Any
     * other mesh setup only adds instance data within the already allocated layers, which the
     * row-range update of `update` uploads without a full recreation.
     */
    recreateIfMorphDataGrew(): void;
    /**
     * Recreates the data texture when the instance SID / remap regions appended to it are too small: when the number
     * of stable instance slots outgrows the currently reserved rows.
     */
    recreateIfInstanceSidCapacityExceeded(): void;
    /**
     * Uploads the dirty instance SID / remap rows into the engine data texture.
     * The two tables are stored in reserved rows after the component data, so the
     * shader can read them from texture unit 0 and no extra texture unit is consumed.
     *
     * @param table - The engine-wide instance SID table
     * @param instanceRemapIdentity - 1 when no instance of the pass is culled (the shader skips the remap lookup)
     */
    uploadInstanceSidTables(table: InstanceSidTable, instanceRemapIdentity: number): void;
    /**
     * Uploads `texelCount` texels starting at `baseRow` to the data texture. Rows are
     * `this.__dataTextureWidth` texels wide, so the last row is uploaded partially.
     */
    private __uploadInstanceRegion;
    /**
     * Deletes the current data texture and frees associated GPU resources.
     * This method should be called when the data texture needs to be recreated
     * or when cleaning up resources.
     *
     * @remarks
     * After calling this method, the data texture UID is reset to an invalid state,
     * and a new data texture will be created on the next rendering cycle.
     */
    delete(): void;
    /**
     * Deletes the texture when the engine is destroyed.
     */
    destroy(): void;
}
