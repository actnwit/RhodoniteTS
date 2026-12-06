/**
 * Converts floating-point RGBA values to 8-bit unsigned normalized values, as a draw into an rgba8unorm target would:
 * each value is clamped to [0, 1], scaled to [0, 255] and rounded to the nearest integer.
 *
 * @param floats - RGBA values
 * @returns The bytes, one per value
 */
export declare function convertFloatsToUnorm8(floats: Float32Array): Uint8Array;
/**
 * Reads a region of a color attachment of the bound READ_FRAMEBUFFER as RGBA8, `width * 4` bytes per row.
 *
 * readPixels accepts RGBA / UNSIGNED_BYTE only for normalized fixed-point buffers, so floating-point buffers are read
 * as RGBA / FLOAT and converted like `convertFloatsToUnorm8`. This makes the result match the WebGPU backend, which
 * converts other formats to rgba8unorm. Integer buffers cannot be converted and throw.
 *
 * The caller binds the READ_FRAMEBUFFER and sets its read buffer to `attachment`.
 *
 * @param gl - The context
 * @param attachment - The color attachment that is the read buffer (gl.COLOR_ATTACHMENT0 + i)
 * @param x - X offset of the region
 * @param y - Y offset of the region
 * @param width - Width of the region
 * @param height - Height of the region
 */
export declare function readColorAttachmentAsRgba8(gl: WebGL2RenderingContext, attachment: number, x: number, y: number, width: number, height: number): Uint8Array;
/**
 * Binds `framebuffer` as the READ_FRAMEBUFFER, sets its read buffer to `attachment`, runs `read`, and restores the
 * READ_FRAMEBUFFER binding and the read buffer of `framebuffer`, so that a readback does not change the state that
 * rendering relies on.
 *
 * @param gl - The context
 * @param framebuffer - The framebuffer to read from
 * @param attachment - The color attachment to read (gl.COLOR_ATTACHMENT0 + i)
 * @param read - Reads the pixels while the framebuffer is bound
 */
export declare function withReadFramebuffer<T>(gl: WebGL2RenderingContext, framebuffer: WebGLFramebuffer, attachment: number, read: () => T): T;
