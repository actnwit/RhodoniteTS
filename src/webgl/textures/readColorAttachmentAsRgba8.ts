/**
 * Converts floating-point RGBA values to 8-bit unsigned normalized values, as a draw into an rgba8unorm target would:
 * each value is clamped to [0, 1], scaled to [0, 255] and rounded to the nearest integer.
 *
 * @param floats - RGBA values
 * @returns The bytes, one per value
 */
export function convertFloatsToUnorm8(floats: Float32Array): Uint8Array {
  const bytes = new Uint8Array(floats.length);
  for (let i = 0; i < floats.length; i++) {
    const value = floats[i];
    // NaN fails both comparisons and becomes 0.
    bytes[i] = value >= 1 ? 255 : value > 0 ? Math.round(value * 255) : 0;
  }
  return bytes;
}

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
export function readColorAttachmentAsRgba8(
  gl: WebGL2RenderingContext,
  attachment: number,
  x: number,
  y: number,
  width: number,
  height: number
): Uint8Array {
  const componentType = gl.getFramebufferAttachmentParameter(
    gl.READ_FRAMEBUFFER,
    attachment,
    gl.FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE
  ) as number;
  if (componentType === gl.UNSIGNED_NORMALIZED) {
    const data = new Uint8Array(width * height * 4);
    gl.readPixels(x, y, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);
    return data;
  }
  if (componentType === gl.FLOAT) {
    const floats = new Float32Array(width * height * 4);
    gl.readPixels(x, y, width, height, gl.RGBA, gl.FLOAT, floats);
    return convertFloatsToUnorm8(floats);
  }
  throw new Error(
    `readColorAttachmentAsRgba8: cannot read back a color buffer whose component type is 0x${componentType.toString(16)}.`
  );
}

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
export function withReadFramebuffer<T>(
  gl: WebGL2RenderingContext,
  framebuffer: WebGLFramebuffer,
  attachment: number,
  read: () => T
): T {
  const previousReadFramebuffer = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, framebuffer);
  const previousReadBuffer = gl.getParameter(gl.READ_BUFFER) as number;
  gl.readBuffer(attachment);
  try {
    return read();
  } finally {
    gl.readBuffer(previousReadBuffer);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, previousReadFramebuffer);
  }
}
