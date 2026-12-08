import type { WebGPUResourceHandle } from '../../types/CommonTypes';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import type { WebGpuResource } from '../resources/WebGpuResourceRepository';
/**
 * What `WebGpuTextureReadback` needs from the resource repository that owns it.
 */
export interface WebGpuTextureReadbackResources {
    /** The device wrapper, which is set when the repository is given a device. */
    getDeviceWrapper(): WebGpuDeviceWrapper | undefined;
    /** Returns the WebGPU object of a resource handle. */
    getResource(handle: WebGPUResourceHandle): WebGpuResource | undefined;
    /** Whether the texture was created as a render target, which the engine renders into with row 0 at the top. */
    isRenderTarget(texture: GPUTexture): boolean;
}
/** How `copyRgba8TextureToCpu` reads the rows. */
export interface RowReadOptions {
    /** The first texel row to read (row 0 is the first row of the texture). */
    originY?: number;
    /** Return the last row read first. */
    bottomRowFirst?: boolean;
}
/**
 * Copies `height` rows of an rgba8unorm (or rgba8unorm-srgb) texture, starting at row `originY`, into a mapped
 * buffer and returns them tightly packed.
 *
 * The rows are copied at the 256-byte aligned `bytesPerRow` WebGPU requires, and the padding is removed afterwards.
 * The texture needs COPY_SRC usage. The commands recorded in `commandEncoder` are submitted with the copy.
 *
 * @param gpuDevice - The device
 * @param commandEncoder - The encoder to record the copy into; it is finished and submitted here
 * @param texture - The texture to read
 * @param width - Width of the region to read
 * @param height - Height of the region to read
 * @param options - The first row to read and the order of the returned rows
 * @returns The texels, `width * 4` bytes per row
 */
export declare function copyRgba8TextureToCpu(gpuDevice: GPUDevice, commandEncoder: GPUCommandEncoder, texture: GPUTexture, width: number, height: number, { originY, bottomRowFirst }?: RowReadOptions): Promise<Uint8Array>;
/**
 * Draws a full-screen triangle strip into a temporary rgba8unorm texture and reads the texture back.
 *
 * `shaderCode` must have the entry points `vertexMain` (drawn with 4 vertices as a triangle strip) and
 * `fragmentMain` (one rgba8unorm target), and its bind group 0 gets `bindGroupEntries`. Reading a texture through a
 * draw works for textures without COPY_SRC usage, and converts any color format into rgba8unorm.
 *
 * @param gpuDevice - The device
 * @param shaderCode - WGSL of the vertex and fragment shader
 * @param width - Width of the image to draw and read
 * @param height - Height of the image to draw and read
 * @param bindGroupEntries - The entries of bind group 0
 * @param bottomRowFirst - Return the last row of the drawn image (the bottom of the framebuffer) first
 * @returns The drawn texels, `width * 4` bytes per row
 */
export declare function drawRgba8AndReadBack(gpuDevice: GPUDevice, shaderCode: string, width: number, height: number, bindGroupEntries: GPUBindGroupEntry[], bottomRowFirst?: boolean): Promise<Uint8Array>;
/**
 * Reads the pixels of 2D textures of the WebGPU backend back to the CPU.
 *
 * The rows come back in the order of the WebGL backend. The engine renders into a WebGPU render target with row 0 at
 * the top of the image, and into a WebGL one with row 0 at the bottom (readPixels returns the bottom row first). So
 * a render target is read bottom row first, and `y` counts from its bottom row. Other textures are read from texel
 * row 0 (the first row of the uploaded image or data), as on WebGL.
 *
 * Owned by `WebGpuResourceRepository`, which exposes these operations through its public methods.
 */
export declare class WebGpuTextureReadback {
    private __resources;
    constructor(resources: WebGpuTextureReadbackResources);
    private get __webGpuDeviceWrapper();
    private __getResource;
    /**
     * Converts a region given in the row order of the WebGL backend into texel rows of the texture.
     *
     * @param texture - The texture to read
     * @param y - Y offset of the region: from the bottom row of a render target, from texel row 0 otherwise
     * @param height - Height of the region
     * @returns The first texel row to read and whether the rows must be returned in reverse order
     */
    private __rowsToRead;
    /**
     * Reads the pixels of a texture (typically a render target) as RGBA8.
     *
     * rgba8unorm and rgba8unorm-srgb textures with COPY_SRC usage are copied as they are stored. Other color formats
     * are converted to rgba8unorm through a draw, so floating-point values are clamped to [0, 1]. Reads the region at
     * (0, 0) in the row order of the WebGL backend (see the class description).
     *
     * @param textureHandle - Handle to the texture resource
     * @param width - Width of the texture region to read
     * @param height - Height of the texture region to read
     * @param _frameBufferUid - Not used by WebGPU
     * @param _colorAttachmentIndex - Not used by WebGPU
     * @returns Promise that resolves to the pixel data, `width * 4` bytes per row, starting from the bottom row for a
     * render target
     */
    getTexturePixelData(textureHandle: WebGPUResourceHandle, width: number, height: number, _frameBufferUid: WebGPUResourceHandle, _colorAttachmentIndex: number): Promise<Uint8Array>;
    /**
     * Reads a region of mip level 0 of a 2D texture as RGBA8.
     *
     * The texels are copied through a draw into a temporary rgba8unorm texture, so the source texture does not need
     * COPY_SRC usage and any color format can be read; floating-point values are clamped to [0, 1]. Texels outside the
     * texture are returned as zero. The rows come in the order of the WebGL backend (see the class description).
     *
     * @param textureHandle - Handle to the texture to read from
     * @param x - X offset of the region, in texels from the left
     * @param y - Y offset of the region, in texels from the bottom row of a render target, or from texel row 0 of
     * another texture
     * @param width - Width of the region to read
     * @param height - Height of the region to read
     * @returns Promise resolving to the pixel data, `width * 4` bytes per row, starting from the bottom row for a
     * render target
     */
    getPixelDataFromTextureAsync(textureHandle: WebGPUResourceHandle, x: number, y: number, width: number, height: number): Promise<Uint8Array>;
}
