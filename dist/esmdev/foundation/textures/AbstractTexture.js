// src/foundation/textures/AbstractTexture.ts
import { RnObject } from "../core/RnObject.js";
import { ComponentType } from "../definitions/ComponentType.js";
import { CompositionType } from "../definitions/CompositionType.js";
import { PixelFormat } from "../definitions/PixelFormat.js";
import { TextureFormat } from "../definitions/TextureFormat.js";
import { Is } from "../misc/Is.js";
import { TextureDataFloat } from "./TextureDataFloat.js";
var _AbstractTexture = class _AbstractTexture extends RnObject {
  /**
   * Creates a new AbstractTexture instance.
   * Automatically assigns a unique texture UID to this texture.
   */
  constructor(engine) {
    super();
    this.em = 0;
    this._y = 0;
    this.IC = 0;
    this.JC = 1;
    this.DC = TextureFormat.RGBA8;
    this.KC = PixelFormat.RGBA;
    this.Gc = ComponentType.UnsignedByte;
    this.EC = false;
    this.zC = false;
    this.BC = false;
    this.GC = false;
    this.Mu = "untitled";
    this._textureResourceUid = -1;
    this._samplerResourceUid = -1;
    this._textureViewResourceUid = -1;
    this._textureViewAsRenderTargetResourceUid = -1;
    /**
     * The transfer function the RGB channels of the texture are stored with, or undefined when it is not known. The
     * KTX2 loader sets it from the file's data format descriptor; set it for other textures when it is known. Binding
     * the texture to a texture parameter that declares another color space logs a warning (once per texture and
     * parameter). An image texture whose color space is `'srgb'` when it is uploaded is stored in an sRGB format (see
     * {@link isSrgbFormat}), and so is a KTX2 texture whose descriptor also says sRGB; otherwise it does not change how
     * the texture is uploaded or sampled. It is undefined by default: set it to `'srgb'` before loading an image that
     * holds colors (base color, emissive and so on) so that the sampler decodes it before filtering. A texture of unknown
     * color space is stored as it is requested, and the materials that expect sRGB data decode it in the shader.
     */
    this.colorSpace = void 0;
    this.CC = false;
    /** Called each time the texture is uploaded, keyed by material and parameter: the materials bound to it. */
    this.yC = void 0;
    this.AC = ++_AbstractTexture.FC;
    this.c = engine;
  }
  /**
   * Gets the unique identifier for this texture.
   *
   * @returns The unique texture UID
   */
  get textureUID() {
    return this.AC;
  }
  /**
   * Whether the texture is stored in an sRGB format (such as `SRGB8_ALPHA8` / `rgba8unorm-srgb`): sampling it returns
   * its RGB decoded to linear values, decoded before filtering. False until the texture is uploaded.
   */
  get isSrgbFormat() {
    return this.CC;
  }
  /**
   * Records whether the uploaded data is stored in an sRGB format, and tells the materials bound to the texture, also
   * when an uploaded texture is uploaded again (for example in another format).
   * @internal Called by the texture classes when they upload the texture
   */
  _setIsSrgbFormat(isSrgbFormat) {
    this.CC = isSrgbFormat;
    const listeners = this.yC;
    if (listeners != null) {
      for (const listener of [...listeners.values()]) {
        listener();
      }
    }
  }
  /**
   * Calls a function each time the texture is uploaded, so that a material bound to the texture learns whether it is
   * stored in an sRGB format. A listener with the same key replaces the former one.
   * @internal Called by `Material`
   */
  _addSrgbFormatListener(key, listener) {
    var _a, _b;
    (_b = this[_a = "yC"]) != null ? _b : this[_a] = /* @__PURE__ */ new Map();
    this.yC.set(key, listener);
  }
  /**
   * Removes a listener added by {@link _addSrgbFormatListener}.
   * @internal Called by `Material`
   */
  _removeSrgbFormatListener(key) {
    const listeners = this.yC;
    if ((listeners == null ? void 0 : listeners.delete(key)) && listeners.size === 0) {
      this.yC = void 0;
    }
  }
  /**
   * The internal format of the texture.
   * @internal Read by the renderers (e.g. to attach a depth-stencil format with its stencil)
   */
  get _internalFormat() {
    return this.DC;
  }
  /**
   * Gets the width of the texture in pixels.
   *
   * @returns The texture width
   */
  get width() {
    return this.em;
  }
  /**
   * Calculates the width of the texture at a specific mip level.
   *
   * @param mipLevel - The mip level to calculate width for
   * @returns The width at the specified mip level (minimum 1 pixel)
   */
  getWidthAtMipLevel(mipLevel) {
    return Math.max(1, Math.floor(this.em / 2 ** mipLevel));
  }
  /**
   * Calculates the height of the texture at a specific mip level.
   *
   * @param mipLevel - The mip level to calculate height for
   * @returns The height at the specified mip level (minimum 1 pixel)
   */
  getHeightAtMipLevel(mipLevel) {
    return Math.max(1, Math.floor(this._y / 2 ** mipLevel));
  }
  /**
   * Sets the width of the texture in pixels.
   *
   * @param val - The new width value
   */
  set width(val) {
    this.em = val;
  }
  /**
   * Gets the height of the texture in pixels.
   *
   * @returns The texture height
   */
  get height() {
    return this._y;
  }
  /**
   * Sets the height of the texture in pixels.
   *
   * @param val - The new height value
   */
  set height(val) {
    this._y = val;
  }
  /**
   * Checks if the texture is ready for use.
   *
   * @returns True if the texture is ready, false otherwise
   */
  get isTextureReady() {
    return this.BC;
  }
  /**
   * Checks if the texture has started loading.
   *
   * @returns True if loading has started, false otherwise
   */
  get startedToLoad() {
    return this.GC;
  }
  /**
   * Checks whether this texture is marked as a dummy (placeholder) texture.
   *
   * @returns True if the texture is marked as dummy, false otherwise
   */
  get isDummyTexture() {
    return this.zC;
  }
  /**
   * Marks this texture as a dummy (placeholder) texture.
   *
   * @param isDummy - Whether to mark the texture as dummy (default: true)
   */
  markAsDummyTexture(isDummy = true) {
    this.zC = isDummy;
  }
  /**
   * Gets the HTML image element associated with this texture.
   *
   * @returns The HTML image element or undefined if not available
   */
  get htmlImageElement() {
    return this.vC;
  }
  /**
   * Gets or creates an HTML canvas element with the texture content.
   * If an image element exists, it will be drawn onto the canvas.
   *
   * @returns The HTML canvas element containing the texture data
   */
  get htmlCanvasElement() {
    const canvas = document.createElement("canvas");
    const ctx = canvas == null ? void 0 : canvas.getContext("2d");
    this.wC = canvas;
    if (Is.exist(ctx) && Is.exist(this.vC)) {
      canvas.width = this.vC.width;
      canvas.height = this.vC.height;
      ctx.drawImage(this.vC, 0, 0, this.vC.width, this.vC.height);
    }
    return this.wC;
  }
  /**
   * Gets the URI/URL of the texture source.
   *
   * @returns The texture URI or undefined if not set
   */
  get uri() {
    return this.HC;
  }
  /**
   * Sets the name of the texture.
   *
   * @param name - The new texture name
   */
  set name(name) {
    this.Mu = name;
  }
  /**
   * Gets the name of the texture.
   *
   * @returns The texture name
   */
  get name() {
    return this.Mu;
  }
  /**
   * Retrieves image data from a rectangular region of the texture.
   * Creates an internal canvas context if one doesn't exist.
   *
   * @param x - The x-coordinate of the top-left corner
   * @param y - The y-coordinate of the top-left corner
   * @param width - The width of the region
   * @param height - The height of the region
   * @returns ImageData object containing the pixel data
   */
  getImageData(x, y, width, height) {
    if (this.xC === void 0) {
      this.createInternalCanvasContext();
    }
    return this.xC.getImageData(x, y, width, height);
  }
  /**
   * Gets a single pixel value at the specified coordinates as a specific type.
   * Supports various color and vector types for different use cases.
   *
   * @param x - The x-coordinate of the pixel
   * @param y - The y-coordinate of the pixel
   * @param typeClass - The class type to return the pixel as (ColorRgb, ColorRgba, Vector3, etc.)
   * @returns An instance of the specified type containing the pixel data
   */
  getPixelAs(x, y, typeClass) {
    const pixel = this.getImageData(x, y, 1, 1);
    const data = pixel.data;
    if (typeClass.compositionType === CompositionType.Vec4) {
      return new typeClass(new Float32Array([data[0], data[1], data[2], data[3]]));
    }
    return new typeClass(new Float32Array([data[0], data[1], data[2]]));
  }
  /**
   * Gets the pixel data at the specified coordinates as a raw Uint8ClampedArray.
   * This provides direct access to the RGBA values as 8-bit integers.
   *
   * @param x - The x-coordinate of the pixel
   * @param y - The y-coordinate of the pixel
   * @returns A Uint8ClampedArray containing the RGBA pixel data
   */
  getPixelAsArray(x, y) {
    const pixel = this.getImageData(x, y, 1, 1);
    return pixel.data;
  }
  /**
   * Sets a pixel value at the specified coordinates using a color or vector object.
   * Automatically determines the number of components based on the input type.
   *
   * @param x - The x-coordinate of the pixel
   * @param y - The y-coordinate of the pixel
   * @param value - The color or vector value to set
   */
  setPixel(x, y, value) {
    const pixel = this.getImageData(x, y, 1, 1);
    const data = pixel.data;
    const classOfValue = value.constructor;
    const numberOfComponents = classOfValue.compositionType.getNumberOfComponents();
    for (let i = 0; i < numberOfComponents; i++) {
      data[i] = value.at(i);
    }
    this.xC.putImageData(pixel, x, y);
  }
  /**
   * Sets a specific channel value for a pixel at the given coordinates.
   * Useful for modifying individual color channels (R, G, B, A).
   *
   * @param x - The x-coordinate of the pixel
   * @param y - The y-coordinate of the pixel
   * @param channelIdx - The channel index (0=R, 1=G, 2=B, 3=A)
   * @param value - The new value for the channel (0-255)
   */
  setPixelAtChannel(x, y, channelIdx, value) {
    const pixel = this.getImageData(x, y, 1, 1);
    const data = pixel.data;
    data[channelIdx] = value;
    this.xC.putImageData(pixel, x, y);
  }
  /**
   * Checks if the texture contains transparent pixels.
   *
   * @returns True if the texture has transparency, false otherwise
   */
  get isTransparent() {
    return this.EC;
  }
  /**
   * Creates an internal canvas context for pixel manipulation operations.
   * Uses existing canvas element if available, otherwise creates a new one.
   */
  createInternalCanvasContext() {
    let canvas;
    if (this.wC != null) {
      canvas = this.wC;
    } else {
      canvas = document.createElement("canvas");
      canvas.width = this.width;
      canvas.height = this.height;
    }
    this.wC = canvas;
    this.xC = canvas.getContext("2d");
  }
  /**
   * Converts the texture data to a TextureDataFloat object with the specified number of channels.
   * This is useful for processing texture data in floating-point format.
   *
   * @param channels - The number of channels to include in the output (1-4)
   * @returns A TextureDataFloat object containing the converted pixel data
   */
  getTextureDataFloat(channels) {
    const pixel = this.getImageData(0, 0, this.width, this.height);
    const textureDataFloat = new TextureDataFloat(this.width, this.height, channels);
    const data = pixel.data;
    for (let i = 0; i < this.height; i++) {
      for (let j = 0; j < this.width; j++) {
        for (let k = 0; k < channels; k++) {
          textureDataFloat.setPixelAtChannel(j, i, k, data[i * this.width * 4 + j * 4 + k] / 255);
        }
      }
    }
    return textureDataFloat;
  }
  /**
   * Reads the texture data from GPU and returns it as a Uint8Array.
   * This method works with both WebGL and WebGPU backends.
   * Useful for textures that don't have an associated htmlImageElement (e.g., dummy textures).
   *
   * @returns Promise resolving to the pixel data as a Uint8Array in RGBA format,
   *          or undefined if the texture is not ready or reading fails
   */
  async getTexturePixelDataFromGPU() {
    if (!this.BC || this._textureResourceUid < 0 || this.em <= 0 || this._y <= 0) {
      return void 0;
    }
    try {
      const cgApiResourceRepository = this.c.cgApiResourceRepository;
      const pixels = await cgApiResourceRepository.getPixelDataFromTextureAsync(
        this._textureResourceUid,
        0,
        0,
        this.em,
        this._y
      );
      return pixels;
    } catch (e) {
      console.warn("Failed to read texture pixel data from GPU:", e);
      return void 0;
    }
  }
  /**
   * Creates an HTMLCanvasElement containing the texture data read from GPU.
   * This is useful for displaying texture previews when htmlImageElement is not available.
   * Works with both WebGL and WebGPU backends.
   *
   * @returns Promise resolving to an HTMLCanvasElement with the texture content,
   *          or undefined if the texture is not ready or reading fails
   */
  async createCanvasFromGPU() {
    const pixels = await this.getTexturePixelDataFromGPU();
    if (!pixels || pixels.length === 0) {
      return void 0;
    }
    const canvas = document.createElement("canvas");
    canvas.width = this.em;
    canvas.height = this._y;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return void 0;
    }
    const imageData = new ImageData(new Uint8ClampedArray(pixels), this.em, this._y);
    ctx.putImageData(imageData, 0, 0);
    return canvas;
  }
};
_AbstractTexture.InvalidTextureUid = -1;
_AbstractTexture.FC = _AbstractTexture.InvalidTextureUid;
var AbstractTexture = _AbstractTexture;
export {
  AbstractTexture
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vdGV4dHVyZXMvQWJzdHJhY3RUZXh0dXJlLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgdHlwZSB7IENHQVBJUmVzb3VyY2VIYW5kbGUsIEluZGV4LCBTaXplLCBUZXh0dXJlVUlEIH0gZnJvbSAnLi4vLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHsgUm5PYmplY3QgfSBmcm9tICcuLi9jb3JlL1JuT2JqZWN0JztcbmltcG9ydCB7IENvbXBvbmVudFR5cGUsIHR5cGUgQ29tcG9uZW50VHlwZUVudW0gfSBmcm9tICcuLi9kZWZpbml0aW9ucy9Db21wb25lbnRUeXBlJztcbmltcG9ydCB7IENvbXBvc2l0aW9uVHlwZSwgdHlwZSBDb21wb3NpdGlvblR5cGVFbnVtIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvQ29tcG9zaXRpb25UeXBlJztcbmltcG9ydCB7IFBpeGVsRm9ybWF0LCB0eXBlIFBpeGVsRm9ybWF0RW51bSB9IGZyb20gJy4uL2RlZmluaXRpb25zL1BpeGVsRm9ybWF0JztcbmltcG9ydCB0eXBlIHsgVGV4dHVyZUNvbG9yU3BhY2UgfSBmcm9tICcuLi9kZWZpbml0aW9ucy9UZXh0dXJlQ29sb3JTcGFjZSc7XG5pbXBvcnQgeyBUZXh0dXJlRm9ybWF0LCB0eXBlIFRleHR1cmVGb3JtYXRFbnVtIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvVGV4dHVyZUZvcm1hdCc7XG5pbXBvcnQgdHlwZSB7IENvbG9yUmdiIH0gZnJvbSAnLi4vbWF0aC9Db2xvclJnYic7XG5pbXBvcnQgdHlwZSB7IENvbG9yUmdiYSB9IGZyb20gJy4uL21hdGgvQ29sb3JSZ2JhJztcbmltcG9ydCB0eXBlIHsgTXV0YWJsZVZlY3RvcjMgfSBmcm9tICcuLi9tYXRoL011dGFibGVWZWN0b3IzJztcbmltcG9ydCB0eXBlIHsgTXV0YWJsZVZlY3RvcjQgfSBmcm9tICcuLi9tYXRoL011dGFibGVWZWN0b3I0JztcbmltcG9ydCB0eXBlIHsgVmVjdG9yMyB9IGZyb20gJy4uL21hdGgvVmVjdG9yMyc7XG5pbXBvcnQgdHlwZSB7IFZlY3RvcjQgfSBmcm9tICcuLi9tYXRoL1ZlY3RvcjQnO1xuaW1wb3J0IHsgSXMgfSBmcm9tICcuLi9taXNjL0lzJztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgdHlwZSB7IFNhbXBsZXIgfSBmcm9tICcuL1NhbXBsZXInO1xuaW1wb3J0IHsgVGV4dHVyZURhdGFGbG9hdCB9IGZyb20gJy4vVGV4dHVyZURhdGFGbG9hdCc7XG5cbi8qKlxuICogQWJzdHJhY3QgYmFzZSBjbGFzcyBmb3IgYWxsIHRleHR1cmUgdHlwZXMgaW4gdGhlIFJob2Rvbml0ZSBlbmdpbmUuXG4gKiBQcm92aWRlcyBjb21tb24gZnVuY3Rpb25hbGl0eSBmb3IgdGV4dHVyZSBtYW5hZ2VtZW50LCBwaXhlbCBtYW5pcHVsYXRpb24sXG4gKiBhbmQgcmVzb3VyY2UgaGFuZGxpbmcgYWNyb3NzIGRpZmZlcmVudCB0ZXh0dXJlIGltcGxlbWVudGF0aW9ucy5cbiAqXG4gKiBAYWJzdHJhY3RcbiAqIEBleHRlbmRzIFJuT2JqZWN0XG4gKi9cbmV4cG9ydCBhYnN0cmFjdCBjbGFzcyBBYnN0cmFjdFRleHR1cmUgZXh0ZW5kcyBSbk9iamVjdCB7XG4gIHByb3RlY3RlZCBfX2VuZ2luZTogRW5naW5lO1xuICBwcm90ZWN0ZWQgX193aWR0aDogU2l6ZSA9IDA7XG4gIHByb3RlY3RlZCBfX2hlaWdodDogU2l6ZSA9IDA7XG4gIHByb3RlY3RlZCBfX2xldmVsOiBJbmRleCA9IDA7XG4gIHByb3RlY3RlZCBfX21pcExldmVsQ291bnQ6IEluZGV4ID0gMTtcbiAgcHJvdGVjdGVkIF9faW50ZXJuYWxGb3JtYXQ6IFRleHR1cmVGb3JtYXRFbnVtID0gVGV4dHVyZUZvcm1hdC5SR0JBODtcbiAgcHJvdGVjdGVkIF9fZm9ybWF0OiBQaXhlbEZvcm1hdEVudW0gPSBQaXhlbEZvcm1hdC5SR0JBO1xuICBwcm90ZWN0ZWQgX190eXBlOiBDb21wb25lbnRUeXBlRW51bSA9IENvbXBvbmVudFR5cGUuVW5zaWduZWRCeXRlO1xuXG4gIHByb3RlY3RlZCBfX2hhc1RyYW5zcGFyZW50UGl4ZWxzID0gZmFsc2U7XG4gIHByb3RlY3RlZCBfX2lzRHVtbXlUZXh0dXJlID0gZmFsc2U7XG5cbiAgcHJpdmF0ZSBzdGF0aWMgcmVhZG9ubHkgSW52YWxpZFRleHR1cmVVaWQ6IFRleHR1cmVVSUQgPSAtMTtcbiAgcHJpdmF0ZSBzdGF0aWMgX190ZXh0dXJlVWlkQ291bnQ6IFRleHR1cmVVSUQgPSBBYnN0cmFjdFRleHR1cmUuSW52YWxpZFRleHR1cmVVaWQ7XG4gIHByaXZhdGUgX190ZXh0dXJlVWlkOiBUZXh0dXJlVUlEO1xuICBwcm90ZWN0ZWQgX19pbWc/OiBIVE1MSW1hZ2VFbGVtZW50O1xuICBwcm90ZWN0ZWQgX19pc1RleHR1cmVSZWFkeSA9IGZhbHNlO1xuICBwcm90ZWN0ZWQgX19zdGFydGVkVG9Mb2FkID0gZmFsc2U7XG4gIHByb3RlY3RlZCBfX2h0bWxJbWFnZUVsZW1lbnQ/OiBIVE1MSW1hZ2VFbGVtZW50O1xuICBwcm90ZWN0ZWQgX19odG1sQ2FudmFzRWxlbWVudD86IEhUTUxDYW52YXNFbGVtZW50O1xuICBwcm90ZWN0ZWQgX19jYW52YXNDb250ZXh0PzogQ2FudmFzUmVuZGVyaW5nQ29udGV4dDJEO1xuICBwcm90ZWN0ZWQgX191cmk/OiBzdHJpbmc7XG4gIHByb3RlY3RlZCBfX25hbWUgPSAndW50aXRsZWQnO1xuICBwdWJsaWMgX3RleHR1cmVSZXNvdXJjZVVpZDogQ0dBUElSZXNvdXJjZUhhbmRsZSA9IC0xO1xuICBwdWJsaWMgX3NhbXBsZXJSZXNvdXJjZVVpZDogQ0dBUElSZXNvdXJjZUhhbmRsZSA9IC0xO1xuICBwdWJsaWMgX3RleHR1cmVWaWV3UmVzb3VyY2VVaWQ6IENHQVBJUmVzb3VyY2VIYW5kbGUgPSAtMTtcbiAgcHVibGljIF90ZXh0dXJlVmlld0FzUmVuZGVyVGFyZ2V0UmVzb3VyY2VVaWQ6IENHQVBJUmVzb3VyY2VIYW5kbGUgPSAtMTtcbiAgcHVibGljIF9yZWNvbW1lbmRlZFRleHR1cmVTYW1wbGVyPzogU2FtcGxlcjtcbiAgLyoqXG4gICAqIFRoZSB0cmFuc2ZlciBmdW5jdGlvbiB0aGUgUkdCIGNoYW5uZWxzIG9mIHRoZSB0ZXh0dXJlIGFyZSBzdG9yZWQgd2l0aCwgb3IgdW5kZWZpbmVkIHdoZW4gaXQgaXMgbm90IGtub3duLiBUaGVcbiAgICogS1RYMiBsb2FkZXIgc2V0cyBpdCBmcm9tIHRoZSBmaWxlJ3MgZGF0YSBmb3JtYXQgZGVzY3JpcHRvcjsgc2V0IGl0IGZvciBvdGhlciB0ZXh0dXJlcyB3aGVuIGl0IGlzIGtub3duLiBCaW5kaW5nXG4gICAqIHRoZSB0ZXh0dXJlIHRvIGEgdGV4dHVyZSBwYXJhbWV0ZXIgdGhhdCBkZWNsYXJlcyBhbm90aGVyIGNvbG9yIHNwYWNlIGxvZ3MgYSB3YXJuaW5nIChvbmNlIHBlciB0ZXh0dXJlIGFuZFxuICAgKiBwYXJhbWV0ZXIpLiBBbiBpbWFnZSB0ZXh0dXJlIHdob3NlIGNvbG9yIHNwYWNlIGlzIGAnc3JnYidgIHdoZW4gaXQgaXMgdXBsb2FkZWQgaXMgc3RvcmVkIGluIGFuIHNSR0IgZm9ybWF0IChzZWVcbiAgICoge0BsaW5rIGlzU3JnYkZvcm1hdH0pLCBhbmQgc28gaXMgYSBLVFgyIHRleHR1cmUgd2hvc2UgZGVzY3JpcHRvciBhbHNvIHNheXMgc1JHQjsgb3RoZXJ3aXNlIGl0IGRvZXMgbm90IGNoYW5nZSBob3dcbiAgICogdGhlIHRleHR1cmUgaXMgdXBsb2FkZWQgb3Igc2FtcGxlZC4gSXQgaXMgdW5kZWZpbmVkIGJ5IGRlZmF1bHQ6IHNldCBpdCB0byBgJ3NyZ2InYCBiZWZvcmUgbG9hZGluZyBhbiBpbWFnZSB0aGF0XG4gICAqIGhvbGRzIGNvbG9ycyAoYmFzZSBjb2xvciwgZW1pc3NpdmUgYW5kIHNvIG9uKSBzbyB0aGF0IHRoZSBzYW1wbGVyIGRlY29kZXMgaXQgYmVmb3JlIGZpbHRlcmluZy4gQSB0ZXh0dXJlIG9mIHVua25vd25cbiAgICogY29sb3Igc3BhY2UgaXMgc3RvcmVkIGFzIGl0IGlzIHJlcXVlc3RlZCwgYW5kIHRoZSBtYXRlcmlhbHMgdGhhdCBleHBlY3Qgc1JHQiBkYXRhIGRlY29kZSBpdCBpbiB0aGUgc2hhZGVyLlxuICAgKi9cbiAgcHVibGljIGNvbG9yU3BhY2U6IFRleHR1cmVDb2xvclNwYWNlIHwgdW5kZWZpbmVkID0gdW5kZWZpbmVkO1xuICBwcml2YXRlIF9faXNTcmdiRm9ybWF0ID0gZmFsc2U7XG4gIC8qKiBDYWxsZWQgZWFjaCB0aW1lIHRoZSB0ZXh0dXJlIGlzIHVwbG9hZGVkLCBrZXllZCBieSBtYXRlcmlhbCBhbmQgcGFyYW1ldGVyOiB0aGUgbWF0ZXJpYWxzIGJvdW5kIHRvIGl0LiAqL1xuICBwcml2YXRlIF9fc3JnYkZvcm1hdExpc3RlbmVyczogTWFwPHN0cmluZywgKCkgPT4gdm9pZD4gfCB1bmRlZmluZWQgPSB1bmRlZmluZWQ7XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBuZXcgQWJzdHJhY3RUZXh0dXJlIGluc3RhbmNlLlxuICAgKiBBdXRvbWF0aWNhbGx5IGFzc2lnbnMgYSB1bmlxdWUgdGV4dHVyZSBVSUQgdG8gdGhpcyB0ZXh0dXJlLlxuICAgKi9cbiAgY29uc3RydWN0b3IoZW5naW5lOiBFbmdpbmUpIHtcbiAgICBzdXBlcigpO1xuICAgIHRoaXMuX190ZXh0dXJlVWlkID0gKytBYnN0cmFjdFRleHR1cmUuX190ZXh0dXJlVWlkQ291bnQ7XG4gICAgdGhpcy5fX2VuZ2luZSA9IGVuZ2luZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB1bmlxdWUgaWRlbnRpZmllciBmb3IgdGhpcyB0ZXh0dXJlLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgdW5pcXVlIHRleHR1cmUgVUlEXG4gICAqL1xuICBnZXQgdGV4dHVyZVVJRCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3RleHR1cmVVaWQ7XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciB0aGUgdGV4dHVyZSBpcyBzdG9yZWQgaW4gYW4gc1JHQiBmb3JtYXQgKHN1Y2ggYXMgYFNSR0I4X0FMUEhBOGAgLyBgcmdiYTh1bm9ybS1zcmdiYCk6IHNhbXBsaW5nIGl0IHJldHVybnNcbiAgICogaXRzIFJHQiBkZWNvZGVkIHRvIGxpbmVhciB2YWx1ZXMsIGRlY29kZWQgYmVmb3JlIGZpbHRlcmluZy4gRmFsc2UgdW50aWwgdGhlIHRleHR1cmUgaXMgdXBsb2FkZWQuXG4gICAqL1xuICBnZXQgaXNTcmdiRm9ybWF0KCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9faXNTcmdiRm9ybWF0O1xuICB9XG5cbiAgLyoqXG4gICAqIFJlY29yZHMgd2hldGhlciB0aGUgdXBsb2FkZWQgZGF0YSBpcyBzdG9yZWQgaW4gYW4gc1JHQiBmb3JtYXQsIGFuZCB0ZWxscyB0aGUgbWF0ZXJpYWxzIGJvdW5kIHRvIHRoZSB0ZXh0dXJlLCBhbHNvXG4gICAqIHdoZW4gYW4gdXBsb2FkZWQgdGV4dHVyZSBpcyB1cGxvYWRlZCBhZ2FpbiAoZm9yIGV4YW1wbGUgaW4gYW5vdGhlciBmb3JtYXQpLlxuICAgKiBAaW50ZXJuYWwgQ2FsbGVkIGJ5IHRoZSB0ZXh0dXJlIGNsYXNzZXMgd2hlbiB0aGV5IHVwbG9hZCB0aGUgdGV4dHVyZVxuICAgKi9cbiAgX3NldElzU3JnYkZvcm1hdChpc1NyZ2JGb3JtYXQ6IGJvb2xlYW4pOiB2b2lkIHtcbiAgICB0aGlzLl9faXNTcmdiRm9ybWF0ID0gaXNTcmdiRm9ybWF0O1xuICAgIGNvbnN0IGxpc3RlbmVycyA9IHRoaXMuX19zcmdiRm9ybWF0TGlzdGVuZXJzO1xuICAgIGlmIChsaXN0ZW5lcnMgIT0gbnVsbCkge1xuICAgICAgLy8gQ29waWVkOiBhIGxpc3RlbmVyIHJlbW92ZXMgaXRzZWxmIHdoZW4gaXRzIG1hdGVyaWFsIG5vIGxvbmdlciBiaW5kcyB0aGUgdGV4dHVyZS5cbiAgICAgIGZvciAoY29uc3QgbGlzdGVuZXIgb2YgWy4uLmxpc3RlbmVycy52YWx1ZXMoKV0pIHtcbiAgICAgICAgbGlzdGVuZXIoKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ2FsbHMgYSBmdW5jdGlvbiBlYWNoIHRpbWUgdGhlIHRleHR1cmUgaXMgdXBsb2FkZWQsIHNvIHRoYXQgYSBtYXRlcmlhbCBib3VuZCB0byB0aGUgdGV4dHVyZSBsZWFybnMgd2hldGhlciBpdCBpc1xuICAgKiBzdG9yZWQgaW4gYW4gc1JHQiBmb3JtYXQuIEEgbGlzdGVuZXIgd2l0aCB0aGUgc2FtZSBrZXkgcmVwbGFjZXMgdGhlIGZvcm1lciBvbmUuXG4gICAqIEBpbnRlcm5hbCBDYWxsZWQgYnkgYE1hdGVyaWFsYFxuICAgKi9cbiAgX2FkZFNyZ2JGb3JtYXRMaXN0ZW5lcihrZXk6IHN0cmluZywgbGlzdGVuZXI6ICgpID0+IHZvaWQpOiB2b2lkIHtcbiAgICB0aGlzLl9fc3JnYkZvcm1hdExpc3RlbmVycyA/Pz0gbmV3IE1hcCgpO1xuICAgIHRoaXMuX19zcmdiRm9ybWF0TGlzdGVuZXJzLnNldChrZXksIGxpc3RlbmVyKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZW1vdmVzIGEgbGlzdGVuZXIgYWRkZWQgYnkge0BsaW5rIF9hZGRTcmdiRm9ybWF0TGlzdGVuZXJ9LlxuICAgKiBAaW50ZXJuYWwgQ2FsbGVkIGJ5IGBNYXRlcmlhbGBcbiAgICovXG4gIF9yZW1vdmVTcmdiRm9ybWF0TGlzdGVuZXIoa2V5OiBzdHJpbmcpOiB2b2lkIHtcbiAgICBjb25zdCBsaXN0ZW5lcnMgPSB0aGlzLl9fc3JnYkZvcm1hdExpc3RlbmVycztcbiAgICBpZiAobGlzdGVuZXJzPy5kZWxldGUoa2V5KSAmJiBsaXN0ZW5lcnMuc2l6ZSA9PT0gMCkge1xuICAgICAgdGhpcy5fX3NyZ2JGb3JtYXRMaXN0ZW5lcnMgPSB1bmRlZmluZWQ7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBpbnRlcm5hbCBmb3JtYXQgb2YgdGhlIHRleHR1cmUuXG4gICAqIEBpbnRlcm5hbCBSZWFkIGJ5IHRoZSByZW5kZXJlcnMgKGUuZy4gdG8gYXR0YWNoIGEgZGVwdGgtc3RlbmNpbCBmb3JtYXQgd2l0aCBpdHMgc3RlbmNpbClcbiAgICovXG4gIGdldCBfaW50ZXJuYWxGb3JtYXQoKTogVGV4dHVyZUZvcm1hdEVudW0ge1xuICAgIHJldHVybiB0aGlzLl9faW50ZXJuYWxGb3JtYXQ7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgd2lkdGggb2YgdGhlIHRleHR1cmUgaW4gcGl4ZWxzLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgdGV4dHVyZSB3aWR0aFxuICAgKi9cbiAgZ2V0IHdpZHRoKCkge1xuICAgIHJldHVybiB0aGlzLl9fd2lkdGg7XG4gIH1cblxuICAvKipcbiAgICogQ2FsY3VsYXRlcyB0aGUgd2lkdGggb2YgdGhlIHRleHR1cmUgYXQgYSBzcGVjaWZpYyBtaXAgbGV2ZWwuXG4gICAqXG4gICAqIEBwYXJhbSBtaXBMZXZlbCAtIFRoZSBtaXAgbGV2ZWwgdG8gY2FsY3VsYXRlIHdpZHRoIGZvclxuICAgKiBAcmV0dXJucyBUaGUgd2lkdGggYXQgdGhlIHNwZWNpZmllZCBtaXAgbGV2ZWwgKG1pbmltdW0gMSBwaXhlbClcbiAgICovXG4gIGdldFdpZHRoQXRNaXBMZXZlbChtaXBMZXZlbDogSW5kZXgpIHtcbiAgICByZXR1cm4gTWF0aC5tYXgoMSwgTWF0aC5mbG9vcih0aGlzLl9fd2lkdGggLyAyICoqIG1pcExldmVsKSk7XG4gIH1cblxuICAvKipcbiAgICogQ2FsY3VsYXRlcyB0aGUgaGVpZ2h0IG9mIHRoZSB0ZXh0dXJlIGF0IGEgc3BlY2lmaWMgbWlwIGxldmVsLlxuICAgKlxuICAgKiBAcGFyYW0gbWlwTGV2ZWwgLSBUaGUgbWlwIGxldmVsIHRvIGNhbGN1bGF0ZSBoZWlnaHQgZm9yXG4gICAqIEByZXR1cm5zIFRoZSBoZWlnaHQgYXQgdGhlIHNwZWNpZmllZCBtaXAgbGV2ZWwgKG1pbmltdW0gMSBwaXhlbClcbiAgICovXG4gIGdldEhlaWdodEF0TWlwTGV2ZWwobWlwTGV2ZWw6IEluZGV4KSB7XG4gICAgcmV0dXJuIE1hdGgubWF4KDEsIE1hdGguZmxvb3IodGhpcy5fX2hlaWdodCAvIDIgKiogbWlwTGV2ZWwpKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSB3aWR0aCBvZiB0aGUgdGV4dHVyZSBpbiBwaXhlbHMuXG4gICAqXG4gICAqIEBwYXJhbSB2YWwgLSBUaGUgbmV3IHdpZHRoIHZhbHVlXG4gICAqL1xuICBzZXQgd2lkdGgodmFsOiBTaXplKSB7XG4gICAgdGhpcy5fX3dpZHRoID0gdmFsO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGhlaWdodCBvZiB0aGUgdGV4dHVyZSBpbiBwaXhlbHMuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSB0ZXh0dXJlIGhlaWdodFxuICAgKi9cbiAgZ2V0IGhlaWdodCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX2hlaWdodDtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBoZWlnaHQgb2YgdGhlIHRleHR1cmUgaW4gcGl4ZWxzLlxuICAgKlxuICAgKiBAcGFyYW0gdmFsIC0gVGhlIG5ldyBoZWlnaHQgdmFsdWVcbiAgICovXG4gIHNldCBoZWlnaHQodmFsOiBTaXplKSB7XG4gICAgdGhpcy5fX2hlaWdodCA9IHZhbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhlIHRleHR1cmUgaXMgcmVhZHkgZm9yIHVzZS5cbiAgICpcbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgdGV4dHVyZSBpcyByZWFkeSwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBnZXQgaXNUZXh0dXJlUmVhZHkoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19pc1RleHR1cmVSZWFkeTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhlIHRleHR1cmUgaGFzIHN0YXJ0ZWQgbG9hZGluZy5cbiAgICpcbiAgICogQHJldHVybnMgVHJ1ZSBpZiBsb2FkaW5nIGhhcyBzdGFydGVkLCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIGdldCBzdGFydGVkVG9Mb2FkKCkge1xuICAgIHJldHVybiB0aGlzLl9fc3RhcnRlZFRvTG9hZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3Mgd2hldGhlciB0aGlzIHRleHR1cmUgaXMgbWFya2VkIGFzIGEgZHVtbXkgKHBsYWNlaG9sZGVyKSB0ZXh0dXJlLlxuICAgKlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIHRoZSB0ZXh0dXJlIGlzIG1hcmtlZCBhcyBkdW1teSwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBnZXQgaXNEdW1teVRleHR1cmUoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19pc0R1bW15VGV4dHVyZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBNYXJrcyB0aGlzIHRleHR1cmUgYXMgYSBkdW1teSAocGxhY2Vob2xkZXIpIHRleHR1cmUuXG4gICAqXG4gICAqIEBwYXJhbSBpc0R1bW15IC0gV2hldGhlciB0byBtYXJrIHRoZSB0ZXh0dXJlIGFzIGR1bW15IChkZWZhdWx0OiB0cnVlKVxuICAgKi9cbiAgbWFya0FzRHVtbXlUZXh0dXJlKGlzRHVtbXkgPSB0cnVlKSB7XG4gICAgdGhpcy5fX2lzRHVtbXlUZXh0dXJlID0gaXNEdW1teTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBIVE1MIGltYWdlIGVsZW1lbnQgYXNzb2NpYXRlZCB3aXRoIHRoaXMgdGV4dHVyZS5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIEhUTUwgaW1hZ2UgZWxlbWVudCBvciB1bmRlZmluZWQgaWYgbm90IGF2YWlsYWJsZVxuICAgKi9cbiAgZ2V0IGh0bWxJbWFnZUVsZW1lbnQoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19odG1sSW1hZ2VFbGVtZW50O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgb3IgY3JlYXRlcyBhbiBIVE1MIGNhbnZhcyBlbGVtZW50IHdpdGggdGhlIHRleHR1cmUgY29udGVudC5cbiAgICogSWYgYW4gaW1hZ2UgZWxlbWVudCBleGlzdHMsIGl0IHdpbGwgYmUgZHJhd24gb250byB0aGUgY2FudmFzLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgSFRNTCBjYW52YXMgZWxlbWVudCBjb250YWluaW5nIHRoZSB0ZXh0dXJlIGRhdGFcbiAgICovXG4gIGdldCBodG1sQ2FudmFzRWxlbWVudCgpIHtcbiAgICBjb25zdCBjYW52YXMgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdjYW52YXMnKTtcbiAgICBjb25zdCBjdHggPSBjYW52YXM/LmdldENvbnRleHQoJzJkJyk7XG4gICAgdGhpcy5fX2h0bWxDYW52YXNFbGVtZW50ID0gY2FudmFzO1xuICAgIGlmIChJcy5leGlzdChjdHgpICYmIElzLmV4aXN0KHRoaXMuX19odG1sSW1hZ2VFbGVtZW50KSkge1xuICAgICAgY2FudmFzLndpZHRoID0gdGhpcy5fX2h0bWxJbWFnZUVsZW1lbnQud2lkdGg7XG4gICAgICBjYW52YXMuaGVpZ2h0ID0gdGhpcy5fX2h0bWxJbWFnZUVsZW1lbnQuaGVpZ2h0O1xuICAgICAgY3R4LmRyYXdJbWFnZSh0aGlzLl9faHRtbEltYWdlRWxlbWVudCwgMCwgMCwgdGhpcy5fX2h0bWxJbWFnZUVsZW1lbnQud2lkdGgsIHRoaXMuX19odG1sSW1hZ2VFbGVtZW50LmhlaWdodCk7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9faHRtbENhbnZhc0VsZW1lbnQ7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgVVJJL1VSTCBvZiB0aGUgdGV4dHVyZSBzb3VyY2UuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSB0ZXh0dXJlIFVSSSBvciB1bmRlZmluZWQgaWYgbm90IHNldFxuICAgKi9cbiAgZ2V0IHVyaSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3VyaTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBuYW1lIG9mIHRoZSB0ZXh0dXJlLlxuICAgKlxuICAgKiBAcGFyYW0gbmFtZSAtIFRoZSBuZXcgdGV4dHVyZSBuYW1lXG4gICAqL1xuICBzZXQgbmFtZShuYW1lOiBzdHJpbmcpIHtcbiAgICB0aGlzLl9fbmFtZSA9IG5hbWU7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgbmFtZSBvZiB0aGUgdGV4dHVyZS5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIHRleHR1cmUgbmFtZVxuICAgKi9cbiAgZ2V0IG5hbWUoKTogc3RyaW5nIHtcbiAgICByZXR1cm4gdGhpcy5fX25hbWU7XG4gIH1cblxuICAvKipcbiAgICogUmV0cmlldmVzIGltYWdlIGRhdGEgZnJvbSBhIHJlY3Rhbmd1bGFyIHJlZ2lvbiBvZiB0aGUgdGV4dHVyZS5cbiAgICogQ3JlYXRlcyBhbiBpbnRlcm5hbCBjYW52YXMgY29udGV4dCBpZiBvbmUgZG9lc24ndCBleGlzdC5cbiAgICpcbiAgICogQHBhcmFtIHggLSBUaGUgeC1jb29yZGluYXRlIG9mIHRoZSB0b3AtbGVmdCBjb3JuZXJcbiAgICogQHBhcmFtIHkgLSBUaGUgeS1jb29yZGluYXRlIG9mIHRoZSB0b3AtbGVmdCBjb3JuZXJcbiAgICogQHBhcmFtIHdpZHRoIC0gVGhlIHdpZHRoIG9mIHRoZSByZWdpb25cbiAgICogQHBhcmFtIGhlaWdodCAtIFRoZSBoZWlnaHQgb2YgdGhlIHJlZ2lvblxuICAgKiBAcmV0dXJucyBJbWFnZURhdGEgb2JqZWN0IGNvbnRhaW5pbmcgdGhlIHBpeGVsIGRhdGFcbiAgICovXG4gIGdldEltYWdlRGF0YSh4OiBJbmRleCwgeTogSW5kZXgsIHdpZHRoOiBTaXplLCBoZWlnaHQ6IFNpemUpIHtcbiAgICBpZiAodGhpcy5fX2NhbnZhc0NvbnRleHQgPT09IHVuZGVmaW5lZCkge1xuICAgICAgdGhpcy5jcmVhdGVJbnRlcm5hbENhbnZhc0NvbnRleHQoKTtcbiAgICB9XG5cbiAgICByZXR1cm4gKHRoaXMuX19jYW52YXNDb250ZXh0IGFzIENhbnZhc1JlbmRlcmluZ0NvbnRleHQyRCkuZ2V0SW1hZ2VEYXRhKHgsIHksIHdpZHRoLCBoZWlnaHQpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgYSBzaW5nbGUgcGl4ZWwgdmFsdWUgYXQgdGhlIHNwZWNpZmllZCBjb29yZGluYXRlcyBhcyBhIHNwZWNpZmljIHR5cGUuXG4gICAqIFN1cHBvcnRzIHZhcmlvdXMgY29sb3IgYW5kIHZlY3RvciB0eXBlcyBmb3IgZGlmZmVyZW50IHVzZSBjYXNlcy5cbiAgICpcbiAgICogQHBhcmFtIHggLSBUaGUgeC1jb29yZGluYXRlIG9mIHRoZSBwaXhlbFxuICAgKiBAcGFyYW0geSAtIFRoZSB5LWNvb3JkaW5hdGUgb2YgdGhlIHBpeGVsXG4gICAqIEBwYXJhbSB0eXBlQ2xhc3MgLSBUaGUgY2xhc3MgdHlwZSB0byByZXR1cm4gdGhlIHBpeGVsIGFzIChDb2xvclJnYiwgQ29sb3JSZ2JhLCBWZWN0b3IzLCBldGMuKVxuICAgKiBAcmV0dXJucyBBbiBpbnN0YW5jZSBvZiB0aGUgc3BlY2lmaWVkIHR5cGUgY29udGFpbmluZyB0aGUgcGl4ZWwgZGF0YVxuICAgKi9cbiAgZ2V0UGl4ZWxBcyhcbiAgICB4OiBJbmRleCxcbiAgICB5OiBJbmRleCxcbiAgICB0eXBlQ2xhc3M6XG4gICAgICB8IHR5cGVvZiBDb2xvclJnYlxuICAgICAgfCB0eXBlb2YgQ29sb3JSZ2JhXG4gICAgICB8IHR5cGVvZiBWZWN0b3IzXG4gICAgICB8IHR5cGVvZiBNdXRhYmxlVmVjdG9yM1xuICAgICAgfCB0eXBlb2YgVmVjdG9yNFxuICAgICAgfCB0eXBlb2YgTXV0YWJsZVZlY3RvcjRcbiAgKSB7XG4gICAgY29uc3QgcGl4ZWwgPSB0aGlzLmdldEltYWdlRGF0YSh4LCB5LCAxLCAxKTtcbiAgICBjb25zdCBkYXRhID0gcGl4ZWwuZGF0YTtcbiAgICBpZiAodHlwZUNsYXNzLmNvbXBvc2l0aW9uVHlwZSA9PT0gQ29tcG9zaXRpb25UeXBlLlZlYzQpIHtcbiAgICAgIHJldHVybiBuZXcgKHR5cGVDbGFzcyBhcyBhbnkpKG5ldyBGbG9hdDMyQXJyYXkoW2RhdGFbMF0sIGRhdGFbMV0sIGRhdGFbMl0sIGRhdGFbM11dKSk7XG4gICAgfVxuICAgIHJldHVybiBuZXcgKHR5cGVDbGFzcyBhcyBhbnkpKG5ldyBGbG9hdDMyQXJyYXkoW2RhdGFbMF0sIGRhdGFbMV0sIGRhdGFbMl1dKSk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgcGl4ZWwgZGF0YSBhdCB0aGUgc3BlY2lmaWVkIGNvb3JkaW5hdGVzIGFzIGEgcmF3IFVpbnQ4Q2xhbXBlZEFycmF5LlxuICAgKiBUaGlzIHByb3ZpZGVzIGRpcmVjdCBhY2Nlc3MgdG8gdGhlIFJHQkEgdmFsdWVzIGFzIDgtYml0IGludGVnZXJzLlxuICAgKlxuICAgKiBAcGFyYW0geCAtIFRoZSB4LWNvb3JkaW5hdGUgb2YgdGhlIHBpeGVsXG4gICAqIEBwYXJhbSB5IC0gVGhlIHktY29vcmRpbmF0ZSBvZiB0aGUgcGl4ZWxcbiAgICogQHJldHVybnMgQSBVaW50OENsYW1wZWRBcnJheSBjb250YWluaW5nIHRoZSBSR0JBIHBpeGVsIGRhdGFcbiAgICovXG4gIGdldFBpeGVsQXNBcnJheSh4OiBJbmRleCwgeTogSW5kZXgpOiBVaW50OENsYW1wZWRBcnJheSB7XG4gICAgY29uc3QgcGl4ZWwgPSB0aGlzLmdldEltYWdlRGF0YSh4LCB5LCAxLCAxKTtcbiAgICByZXR1cm4gcGl4ZWwuZGF0YTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIGEgcGl4ZWwgdmFsdWUgYXQgdGhlIHNwZWNpZmllZCBjb29yZGluYXRlcyB1c2luZyBhIGNvbG9yIG9yIHZlY3RvciBvYmplY3QuXG4gICAqIEF1dG9tYXRpY2FsbHkgZGV0ZXJtaW5lcyB0aGUgbnVtYmVyIG9mIGNvbXBvbmVudHMgYmFzZWQgb24gdGhlIGlucHV0IHR5cGUuXG4gICAqXG4gICAqIEBwYXJhbSB4IC0gVGhlIHgtY29vcmRpbmF0ZSBvZiB0aGUgcGl4ZWxcbiAgICogQHBhcmFtIHkgLSBUaGUgeS1jb29yZGluYXRlIG9mIHRoZSBwaXhlbFxuICAgKiBAcGFyYW0gdmFsdWUgLSBUaGUgY29sb3Igb3IgdmVjdG9yIHZhbHVlIHRvIHNldFxuICAgKi9cbiAgc2V0UGl4ZWwoeDogSW5kZXgsIHk6IEluZGV4LCB2YWx1ZTogQ29sb3JSZ2IgfCBDb2xvclJnYmEgfCBWZWN0b3IzIHwgTXV0YWJsZVZlY3RvcjMgfCBWZWN0b3I0IHwgTXV0YWJsZVZlY3RvcjQpIHtcbiAgICBjb25zdCBwaXhlbCA9IHRoaXMuZ2V0SW1hZ2VEYXRhKHgsIHksIDEsIDEpO1xuICAgIGNvbnN0IGRhdGEgPSBwaXhlbC5kYXRhO1xuICAgIGNvbnN0IGNsYXNzT2ZWYWx1ZSA9IHZhbHVlLmNvbnN0cnVjdG9yIGFzIHVua25vd24gYXMge1xuICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGVFbnVtOyAvLyB2YWx1ZS5jb25zdHJ1Y3RvciBuZWVkcyB0byBoYXZlIGNvbXBvc2l0aW9uVHlwZSBvbmx5XG4gICAgfTtcblxuICAgIGNvbnN0IG51bWJlck9mQ29tcG9uZW50cyA9IGNsYXNzT2ZWYWx1ZS5jb21wb3NpdGlvblR5cGUuZ2V0TnVtYmVyT2ZDb21wb25lbnRzKCk7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBudW1iZXJPZkNvbXBvbmVudHM7IGkrKykge1xuICAgICAgZGF0YVtpXSA9IHZhbHVlLmF0KGkpO1xuICAgIH1cbiAgICB0aGlzLl9fY2FudmFzQ29udGV4dCEucHV0SW1hZ2VEYXRhKHBpeGVsLCB4LCB5KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIGEgc3BlY2lmaWMgY2hhbm5lbCB2YWx1ZSBmb3IgYSBwaXhlbCBhdCB0aGUgZ2l2ZW4gY29vcmRpbmF0ZXMuXG4gICAqIFVzZWZ1bCBmb3IgbW9kaWZ5aW5nIGluZGl2aWR1YWwgY29sb3IgY2hhbm5lbHMgKFIsIEcsIEIsIEEpLlxuICAgKlxuICAgKiBAcGFyYW0geCAtIFRoZSB4LWNvb3JkaW5hdGUgb2YgdGhlIHBpeGVsXG4gICAqIEBwYXJhbSB5IC0gVGhlIHktY29vcmRpbmF0ZSBvZiB0aGUgcGl4ZWxcbiAgICogQHBhcmFtIGNoYW5uZWxJZHggLSBUaGUgY2hhbm5lbCBpbmRleCAoMD1SLCAxPUcsIDI9QiwgMz1BKVxuICAgKiBAcGFyYW0gdmFsdWUgLSBUaGUgbmV3IHZhbHVlIGZvciB0aGUgY2hhbm5lbCAoMC0yNTUpXG4gICAqL1xuICBzZXRQaXhlbEF0Q2hhbm5lbCh4OiBJbmRleCwgeTogSW5kZXgsIGNoYW5uZWxJZHg6IEluZGV4LCB2YWx1ZTogbnVtYmVyKSB7XG4gICAgY29uc3QgcGl4ZWwgPSB0aGlzLmdldEltYWdlRGF0YSh4LCB5LCAxLCAxKTtcbiAgICBjb25zdCBkYXRhID0gcGl4ZWwuZGF0YTtcbiAgICBkYXRhW2NoYW5uZWxJZHhdID0gdmFsdWU7XG4gICAgdGhpcy5fX2NhbnZhc0NvbnRleHQhLnB1dEltYWdlRGF0YShwaXhlbCwgeCwgeSk7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIHRoZSB0ZXh0dXJlIGNvbnRhaW5zIHRyYW5zcGFyZW50IHBpeGVscy5cbiAgICpcbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgdGV4dHVyZSBoYXMgdHJhbnNwYXJlbmN5LCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIGdldCBpc1RyYW5zcGFyZW50KCkge1xuICAgIHJldHVybiB0aGlzLl9faGFzVHJhbnNwYXJlbnRQaXhlbHM7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhbiBpbnRlcm5hbCBjYW52YXMgY29udGV4dCBmb3IgcGl4ZWwgbWFuaXB1bGF0aW9uIG9wZXJhdGlvbnMuXG4gICAqIFVzZXMgZXhpc3RpbmcgY2FudmFzIGVsZW1lbnQgaWYgYXZhaWxhYmxlLCBvdGhlcndpc2UgY3JlYXRlcyBhIG5ldyBvbmUuXG4gICAqL1xuICBjcmVhdGVJbnRlcm5hbENhbnZhc0NvbnRleHQoKSB7XG4gICAgbGV0IGNhbnZhczogSFRNTENhbnZhc0VsZW1lbnQ7XG4gICAgaWYgKHRoaXMuX19odG1sQ2FudmFzRWxlbWVudCAhPSBudWxsKSB7XG4gICAgICBjYW52YXMgPSB0aGlzLl9faHRtbENhbnZhc0VsZW1lbnQ7XG4gICAgfSBlbHNlIHtcbiAgICAgIGNhbnZhcyA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ2NhbnZhcycpO1xuICAgICAgY2FudmFzLndpZHRoID0gdGhpcy53aWR0aDtcbiAgICAgIGNhbnZhcy5oZWlnaHQgPSB0aGlzLmhlaWdodDtcbiAgICB9XG4gICAgdGhpcy5fX2h0bWxDYW52YXNFbGVtZW50ID0gY2FudmFzO1xuICAgIHRoaXMuX19jYW52YXNDb250ZXh0ID0gY2FudmFzLmdldENvbnRleHQoJzJkJykhO1xuICB9XG5cbiAgLyoqXG4gICAqIENvbnZlcnRzIHRoZSB0ZXh0dXJlIGRhdGEgdG8gYSBUZXh0dXJlRGF0YUZsb2F0IG9iamVjdCB3aXRoIHRoZSBzcGVjaWZpZWQgbnVtYmVyIG9mIGNoYW5uZWxzLlxuICAgKiBUaGlzIGlzIHVzZWZ1bCBmb3IgcHJvY2Vzc2luZyB0ZXh0dXJlIGRhdGEgaW4gZmxvYXRpbmctcG9pbnQgZm9ybWF0LlxuICAgKlxuICAgKiBAcGFyYW0gY2hhbm5lbHMgLSBUaGUgbnVtYmVyIG9mIGNoYW5uZWxzIHRvIGluY2x1ZGUgaW4gdGhlIG91dHB1dCAoMS00KVxuICAgKiBAcmV0dXJucyBBIFRleHR1cmVEYXRhRmxvYXQgb2JqZWN0IGNvbnRhaW5pbmcgdGhlIGNvbnZlcnRlZCBwaXhlbCBkYXRhXG4gICAqL1xuICBnZXRUZXh0dXJlRGF0YUZsb2F0KGNoYW5uZWxzOiBTaXplKTogVGV4dHVyZURhdGFGbG9hdCB7XG4gICAgY29uc3QgcGl4ZWwgPSB0aGlzLmdldEltYWdlRGF0YSgwLCAwLCB0aGlzLndpZHRoLCB0aGlzLmhlaWdodCk7XG4gICAgY29uc3QgdGV4dHVyZURhdGFGbG9hdCA9IG5ldyBUZXh0dXJlRGF0YUZsb2F0KHRoaXMud2lkdGgsIHRoaXMuaGVpZ2h0LCBjaGFubmVscyk7XG4gICAgY29uc3QgZGF0YSA9IHBpeGVsLmRhdGE7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCB0aGlzLmhlaWdodDsgaSsrKSB7XG4gICAgICBmb3IgKGxldCBqID0gMDsgaiA8IHRoaXMud2lkdGg7IGorKykge1xuICAgICAgICBmb3IgKGxldCBrID0gMDsgayA8IGNoYW5uZWxzOyBrKyspIHtcbiAgICAgICAgICB0ZXh0dXJlRGF0YUZsb2F0LnNldFBpeGVsQXRDaGFubmVsKGosIGksIGssIGRhdGFbaSAqIHRoaXMud2lkdGggKiA0ICsgaiAqIDQgKyBrXSAvIDI1NSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIHRleHR1cmVEYXRhRmxvYXQ7XG4gIH1cblxuICAvKipcbiAgICogUmVhZHMgdGhlIHRleHR1cmUgZGF0YSBmcm9tIEdQVSBhbmQgcmV0dXJucyBpdCBhcyBhIFVpbnQ4QXJyYXkuXG4gICAqIFRoaXMgbWV0aG9kIHdvcmtzIHdpdGggYm90aCBXZWJHTCBhbmQgV2ViR1BVIGJhY2tlbmRzLlxuICAgKiBVc2VmdWwgZm9yIHRleHR1cmVzIHRoYXQgZG9uJ3QgaGF2ZSBhbiBhc3NvY2lhdGVkIGh0bWxJbWFnZUVsZW1lbnQgKGUuZy4sIGR1bW15IHRleHR1cmVzKS5cbiAgICpcbiAgICogQHJldHVybnMgUHJvbWlzZSByZXNvbHZpbmcgdG8gdGhlIHBpeGVsIGRhdGEgYXMgYSBVaW50OEFycmF5IGluIFJHQkEgZm9ybWF0LFxuICAgKiAgICAgICAgICBvciB1bmRlZmluZWQgaWYgdGhlIHRleHR1cmUgaXMgbm90IHJlYWR5IG9yIHJlYWRpbmcgZmFpbHNcbiAgICovXG4gIGFzeW5jIGdldFRleHR1cmVQaXhlbERhdGFGcm9tR1BVKCk6IFByb21pc2U8VWludDhBcnJheSB8IHVuZGVmaW5lZD4ge1xuICAgIGlmICghdGhpcy5fX2lzVGV4dHVyZVJlYWR5IHx8IHRoaXMuX3RleHR1cmVSZXNvdXJjZVVpZCA8IDAgfHwgdGhpcy5fX3dpZHRoIDw9IDAgfHwgdGhpcy5fX2hlaWdodCA8PSAwKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cblxuICAgIHRyeSB7XG4gICAgICBjb25zdCBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUuY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgICBjb25zdCBwaXhlbHMgPSBhd2FpdCBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeS5nZXRQaXhlbERhdGFGcm9tVGV4dHVyZUFzeW5jKFxuICAgICAgICB0aGlzLl90ZXh0dXJlUmVzb3VyY2VVaWQsXG4gICAgICAgIDAsXG4gICAgICAgIDAsXG4gICAgICAgIHRoaXMuX193aWR0aCxcbiAgICAgICAgdGhpcy5fX2hlaWdodFxuICAgICAgKTtcbiAgICAgIHJldHVybiBwaXhlbHM7XG4gICAgfSBjYXRjaCAoZSkge1xuICAgICAgY29uc29sZS53YXJuKCdGYWlsZWQgdG8gcmVhZCB0ZXh0dXJlIHBpeGVsIGRhdGEgZnJvbSBHUFU6JywgZSk7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGFuIEhUTUxDYW52YXNFbGVtZW50IGNvbnRhaW5pbmcgdGhlIHRleHR1cmUgZGF0YSByZWFkIGZyb20gR1BVLlxuICAgKiBUaGlzIGlzIHVzZWZ1bCBmb3IgZGlzcGxheWluZyB0ZXh0dXJlIHByZXZpZXdzIHdoZW4gaHRtbEltYWdlRWxlbWVudCBpcyBub3QgYXZhaWxhYmxlLlxuICAgKiBXb3JrcyB3aXRoIGJvdGggV2ViR0wgYW5kIFdlYkdQVSBiYWNrZW5kcy5cbiAgICpcbiAgICogQHJldHVybnMgUHJvbWlzZSByZXNvbHZpbmcgdG8gYW4gSFRNTENhbnZhc0VsZW1lbnQgd2l0aCB0aGUgdGV4dHVyZSBjb250ZW50LFxuICAgKiAgICAgICAgICBvciB1bmRlZmluZWQgaWYgdGhlIHRleHR1cmUgaXMgbm90IHJlYWR5IG9yIHJlYWRpbmcgZmFpbHNcbiAgICovXG4gIGFzeW5jIGNyZWF0ZUNhbnZhc0Zyb21HUFUoKTogUHJvbWlzZTxIVE1MQ2FudmFzRWxlbWVudCB8IHVuZGVmaW5lZD4ge1xuICAgIGNvbnN0IHBpeGVscyA9IGF3YWl0IHRoaXMuZ2V0VGV4dHVyZVBpeGVsRGF0YUZyb21HUFUoKTtcbiAgICBpZiAoIXBpeGVscyB8fCBwaXhlbHMubGVuZ3RoID09PSAwKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cblxuICAgIGNvbnN0IGNhbnZhcyA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ2NhbnZhcycpO1xuICAgIGNhbnZhcy53aWR0aCA9IHRoaXMuX193aWR0aDtcbiAgICBjYW52YXMuaGVpZ2h0ID0gdGhpcy5fX2hlaWdodDtcbiAgICBjb25zdCBjdHggPSBjYW52YXMuZ2V0Q29udGV4dCgnMmQnKTtcbiAgICBpZiAoIWN0eCkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG5cbiAgICAvLyBDcmVhdGUgSW1hZ2VEYXRhIGZyb20gdGhlIHBpeGVsIGFycmF5XG4gICAgY29uc3QgaW1hZ2VEYXRhID0gbmV3IEltYWdlRGF0YShuZXcgVWludDhDbGFtcGVkQXJyYXkocGl4ZWxzKSwgdGhpcy5fX3dpZHRoLCB0aGlzLl9faGVpZ2h0KTtcbiAgICBjdHgucHV0SW1hZ2VEYXRhKGltYWdlRGF0YSwgMCwgMCk7XG5cbiAgICByZXR1cm4gY2FudmFzO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQ0EsU0FBUyxnQkFBZ0I7QUFDekIsU0FBUyxxQkFBNkM7QUFDdEQsU0FBUyx1QkFBaUQ7QUFDMUQsU0FBUyxtQkFBeUM7QUFFbEQsU0FBUyxxQkFBNkM7QUFPdEQsU0FBUyxVQUFVO0FBR25CLFNBQVMsd0JBQXdCO0FBVTFCLElBQWUsbUJBQWYsTUFBZSx5QkFBd0IsU0FBUztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFnRHJELFlBQVksUUFBZ0I7QUFDMUIsVUFBTTtBQS9DUixTQUFVQSxLQUFnQjtBQUMxQixTQUFVQyxLQUFpQjtBQUMzQixTQUFVQyxLQUFpQjtBQUMzQixTQUFVQyxLQUF5QjtBQUNuQyxTQUFVQyxLQUFzQyxjQUFjO0FBQzlELFNBQVVDLEtBQTRCLFlBQVk7QUFDbEQsU0FBVUMsS0FBNEIsY0FBYztBQUVwRCxTQUFVQyxLQUF5QjtBQUNuQyxTQUFVQyxLQUFtQjtBQU03QixTQUFVQyxLQUFtQjtBQUM3QixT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QUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVVBLE1BQU0sNkJBQThEO0FBQ2xFLFFBQUksQ0FBQyxLQUFLWCxNQUFvQixLQUFLLHNCQUFzQixLQUFLLEtBQUtULE1BQVcsS0FBSyxLQUFLQyxNQUFZLEdBQUc7QUFDckcsYUFBTztBQUFBLElBQ1Q7QUFFQSxRQUFJO0FBQ0YsWUFBTSwwQkFBMEIsS0FBS2UsRUFBUztBQUM5QyxZQUFNLFNBQVMsTUFBTSx3QkFBd0I7QUFBQSxRQUMzQyxLQUFLO0FBQUEsUUFDTDtBQUFBLFFBQ0E7QUFBQSxRQUNBLEtBQUtoQjtBQUFBLFFBQ0wsS0FBS0M7QUFBQSxNQUNQO0FBQ0EsYUFBTztBQUFBLElBQ1QsU0FBUyxHQUFHO0FBQ1YsY0FBUSxLQUFLLCtDQUErQyxDQUFDO0FBQzdELGFBQU87QUFBQSxJQUNUO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVVBLE1BQU0sc0JBQThEO0FBQ2xFLFVBQU0sU0FBUyxNQUFNLEtBQUssMkJBQTJCO0FBQ3JELFFBQUksQ0FBQyxVQUFVLE9BQU8sV0FBVyxHQUFHO0FBQ2xDLGFBQU87QUFBQSxJQUNUO0FBRUEsVUFBTSxTQUFTLFNBQVMsY0FBYyxRQUFRO0FBQzlDLFdBQU8sUUFBUSxLQUFLRDtBQUNwQixXQUFPLFNBQVMsS0FBS0M7QUFDckIsVUFBTSxNQUFNLE9BQU8sV0FBVyxJQUFJO0FBQ2xDLFFBQUksQ0FBQyxLQUFLO0FBQ1IsYUFBTztBQUFBLElBQ1Q7QUFHQSxVQUFNLFlBQVksSUFBSSxVQUFVLElBQUksa0JBQWtCLE1BQU0sR0FBRyxLQUFLRCxJQUFTLEtBQUtDLEVBQVE7QUFDMUYsUUFBSSxhQUFhLFdBQVcsR0FBRyxDQUFDO0FBRWhDLFdBQU87QUFBQSxFQUNUO0FBQ0Y7QUEvY3NCLGlCQWFJLG9CQUFnQztBQWJwQyxpQkFjTGMsS0FBZ0MsaUJBQWdCO0FBZDFELElBQWUsa0JBQWY7IiwKICAibmFtZXMiOiBbIl9fd2lkdGgiLCAiX19oZWlnaHQiLCAiX19sZXZlbCIsICJfX21pcExldmVsQ291bnQiLCAiX19pbnRlcm5hbEZvcm1hdCIsICJfX2Zvcm1hdCIsICJfX3R5cGUiLCAiX19oYXNUcmFuc3BhcmVudFBpeGVscyIsICJfX2lzRHVtbXlUZXh0dXJlIiwgIl9faXNUZXh0dXJlUmVhZHkiLCAiX19zdGFydGVkVG9Mb2FkIiwgIl9fbmFtZSIsICJfX2lzU3JnYkZvcm1hdCIsICJfX3NyZ2JGb3JtYXRMaXN0ZW5lcnMiLCAiX190ZXh0dXJlVWlkIiwgIl9fdGV4dHVyZVVpZENvdW50IiwgIl9fZW5naW5lIiwgIl9faHRtbEltYWdlRWxlbWVudCIsICJfX2h0bWxDYW52YXNFbGVtZW50IiwgIl9fdXJpIiwgIl9fY2FudmFzQ29udGV4dCJdCn0K
