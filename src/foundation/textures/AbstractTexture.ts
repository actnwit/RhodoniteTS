import type { CGAPIResourceHandle, Index, Size, TextureUID } from '../../types/CommonTypes';
import { RnObject } from '../core/RnObject';
import { ComponentType, type ComponentTypeEnum } from '../definitions/ComponentType';
import { CompositionType, type CompositionTypeEnum } from '../definitions/CompositionType';
import { PixelFormat, type PixelFormatEnum } from '../definitions/PixelFormat';
import type { TextureColorSpace } from '../definitions/TextureColorSpace';
import { TextureFormat, type TextureFormatEnum } from '../definitions/TextureFormat';
import type { ColorRgb } from '../math/ColorRgb';
import type { ColorRgba } from '../math/ColorRgba';
import type { MutableVector3 } from '../math/MutableVector3';
import type { MutableVector4 } from '../math/MutableVector4';
import type { Vector3 } from '../math/Vector3';
import type { Vector4 } from '../math/Vector4';
import { Is } from '../misc/Is';
import type { Engine } from '../system/Engine';
import type { Sampler } from './Sampler';
import { TextureDataFloat } from './TextureDataFloat';

/**
 * Abstract base class for all texture types in the Rhodonite engine.
 * Provides common functionality for texture management, pixel manipulation,
 * and resource handling across different texture implementations.
 *
 * @abstract
 * @extends RnObject
 */
export abstract class AbstractTexture extends RnObject {
  protected __engine: Engine;
  protected __width: Size = 0;
  protected __height: Size = 0;
  protected __level: Index = 0;
  protected __mipLevelCount: Index = 1;
  protected __internalFormat: TextureFormatEnum = TextureFormat.RGBA8;
  protected __format: PixelFormatEnum = PixelFormat.RGBA;
  protected __type: ComponentTypeEnum = ComponentType.UnsignedByte;

  protected __hasTransparentPixels = false;
  protected __isDummyTexture = false;

  private static readonly InvalidTextureUid: TextureUID = -1;
  private static __textureUidCount: TextureUID = AbstractTexture.InvalidTextureUid;
  private __textureUid: TextureUID;
  protected __img?: HTMLImageElement;
  protected __isTextureReady = false;
  protected __startedToLoad = false;
  protected __htmlImageElement?: HTMLImageElement;
  protected __htmlCanvasElement?: HTMLCanvasElement;
  protected __canvasContext?: CanvasRenderingContext2D;
  protected __uri?: string;
  protected __name = 'untitled';
  public _textureResourceUid: CGAPIResourceHandle = -1;
  public _samplerResourceUid: CGAPIResourceHandle = -1;
  public _textureViewResourceUid: CGAPIResourceHandle = -1;
  public _textureViewAsRenderTargetResourceUid: CGAPIResourceHandle = -1;
  public _recommendedTextureSampler?: Sampler;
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
  public colorSpace: TextureColorSpace | undefined = undefined;
  private __isSrgbFormat = false;
  /** Called each time the texture is uploaded, keyed by material and parameter: the materials bound to it. */
  private __srgbFormatListeners: Map<string, () => void> | undefined = undefined;

  /**
   * Creates a new AbstractTexture instance.
   * Automatically assigns a unique texture UID to this texture.
   */
  constructor(engine: Engine) {
    super();
    this.__textureUid = ++AbstractTexture.__textureUidCount;
    this.__engine = engine;
  }

  /**
   * Gets the unique identifier for this texture.
   *
   * @returns The unique texture UID
   */
  get textureUID() {
    return this.__textureUid;
  }

  /**
   * Whether the texture is stored in an sRGB format (such as `SRGB8_ALPHA8` / `rgba8unorm-srgb`): sampling it returns
   * its RGB decoded to linear values, decoded before filtering. False until the texture is uploaded.
   */
  get isSrgbFormat(): boolean {
    return this.__isSrgbFormat;
  }

  /**
   * Records whether the uploaded data is stored in an sRGB format, and tells the materials bound to the texture, also
   * when an uploaded texture is uploaded again (for example in another format).
   * @internal Called by the texture classes when they upload the texture
   */
  _setIsSrgbFormat(isSrgbFormat: boolean): void {
    this.__isSrgbFormat = isSrgbFormat;
    const listeners = this.__srgbFormatListeners;
    if (listeners != null) {
      // Copied: a listener removes itself when its material no longer binds the texture.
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
  _addSrgbFormatListener(key: string, listener: () => void): void {
    this.__srgbFormatListeners ??= new Map();
    this.__srgbFormatListeners.set(key, listener);
  }

  /**
   * Removes a listener added by {@link _addSrgbFormatListener}.
   * @internal Called by `Material`
   */
  _removeSrgbFormatListener(key: string): void {
    const listeners = this.__srgbFormatListeners;
    if (listeners?.delete(key) && listeners.size === 0) {
      this.__srgbFormatListeners = undefined;
    }
  }

  /**
   * The internal format of the texture.
   * @internal Read by the renderers (e.g. to attach a depth-stencil format with its stencil)
   */
  get _internalFormat(): TextureFormatEnum {
    return this.__internalFormat;
  }

  /**
   * Gets the width of the texture in pixels.
   *
   * @returns The texture width
   */
  get width() {
    return this.__width;
  }

  /**
   * Calculates the width of the texture at a specific mip level.
   *
   * @param mipLevel - The mip level to calculate width for
   * @returns The width at the specified mip level (minimum 1 pixel)
   */
  getWidthAtMipLevel(mipLevel: Index) {
    return Math.max(1, Math.floor(this.__width / 2 ** mipLevel));
  }

  /**
   * Calculates the height of the texture at a specific mip level.
   *
   * @param mipLevel - The mip level to calculate height for
   * @returns The height at the specified mip level (minimum 1 pixel)
   */
  getHeightAtMipLevel(mipLevel: Index) {
    return Math.max(1, Math.floor(this.__height / 2 ** mipLevel));
  }

  /**
   * Sets the width of the texture in pixels.
   *
   * @param val - The new width value
   */
  set width(val: Size) {
    this.__width = val;
  }

  /**
   * Gets the height of the texture in pixels.
   *
   * @returns The texture height
   */
  get height() {
    return this.__height;
  }

  /**
   * Sets the height of the texture in pixels.
   *
   * @param val - The new height value
   */
  set height(val: Size) {
    this.__height = val;
  }

  /**
   * Checks if the texture is ready for use.
   *
   * @returns True if the texture is ready, false otherwise
   */
  get isTextureReady() {
    return this.__isTextureReady;
  }

  /**
   * Checks if the texture has started loading.
   *
   * @returns True if loading has started, false otherwise
   */
  get startedToLoad() {
    return this.__startedToLoad;
  }

  /**
   * Checks whether this texture is marked as a dummy (placeholder) texture.
   *
   * @returns True if the texture is marked as dummy, false otherwise
   */
  get isDummyTexture() {
    return this.__isDummyTexture;
  }

  /**
   * Marks this texture as a dummy (placeholder) texture.
   *
   * @param isDummy - Whether to mark the texture as dummy (default: true)
   */
  markAsDummyTexture(isDummy = true) {
    this.__isDummyTexture = isDummy;
  }

  /**
   * Gets the HTML image element associated with this texture.
   *
   * @returns The HTML image element or undefined if not available
   */
  get htmlImageElement() {
    return this.__htmlImageElement;
  }

  /**
   * Gets or creates an HTML canvas element with the texture content.
   * If an image element exists, it will be drawn onto the canvas.
   *
   * @returns The HTML canvas element containing the texture data
   */
  get htmlCanvasElement() {
    const canvas = document.createElement('canvas');
    const ctx = canvas?.getContext('2d');
    this.__htmlCanvasElement = canvas;
    if (Is.exist(ctx) && Is.exist(this.__htmlImageElement)) {
      canvas.width = this.__htmlImageElement.width;
      canvas.height = this.__htmlImageElement.height;
      ctx.drawImage(this.__htmlImageElement, 0, 0, this.__htmlImageElement.width, this.__htmlImageElement.height);
    }
    return this.__htmlCanvasElement;
  }

  /**
   * Gets the URI/URL of the texture source.
   *
   * @returns The texture URI or undefined if not set
   */
  get uri() {
    return this.__uri;
  }

  /**
   * Sets the name of the texture.
   *
   * @param name - The new texture name
   */
  set name(name: string) {
    this.__name = name;
  }

  /**
   * Gets the name of the texture.
   *
   * @returns The texture name
   */
  get name(): string {
    return this.__name;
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
  getImageData(x: Index, y: Index, width: Size, height: Size) {
    if (this.__canvasContext === undefined) {
      this.createInternalCanvasContext();
    }

    return (this.__canvasContext as CanvasRenderingContext2D).getImageData(x, y, width, height);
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
  getPixelAs(
    x: Index,
    y: Index,
    typeClass:
      | typeof ColorRgb
      | typeof ColorRgba
      | typeof Vector3
      | typeof MutableVector3
      | typeof Vector4
      | typeof MutableVector4
  ) {
    const pixel = this.getImageData(x, y, 1, 1);
    const data = pixel.data;
    if (typeClass.compositionType === CompositionType.Vec4) {
      return new (typeClass as any)(new Float32Array([data[0], data[1], data[2], data[3]]));
    }
    return new (typeClass as any)(new Float32Array([data[0], data[1], data[2]]));
  }

  /**
   * Gets the pixel data at the specified coordinates as a raw Uint8ClampedArray.
   * This provides direct access to the RGBA values as 8-bit integers.
   *
   * @param x - The x-coordinate of the pixel
   * @param y - The y-coordinate of the pixel
   * @returns A Uint8ClampedArray containing the RGBA pixel data
   */
  getPixelAsArray(x: Index, y: Index): Uint8ClampedArray {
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
  setPixel(x: Index, y: Index, value: ColorRgb | ColorRgba | Vector3 | MutableVector3 | Vector4 | MutableVector4) {
    const pixel = this.getImageData(x, y, 1, 1);
    const data = pixel.data;
    const classOfValue = value.constructor as unknown as {
      compositionType: CompositionTypeEnum; // value.constructor needs to have compositionType only
    };

    const numberOfComponents = classOfValue.compositionType.getNumberOfComponents();
    for (let i = 0; i < numberOfComponents; i++) {
      data[i] = value.at(i);
    }
    this.__canvasContext!.putImageData(pixel, x, y);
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
  setPixelAtChannel(x: Index, y: Index, channelIdx: Index, value: number) {
    const pixel = this.getImageData(x, y, 1, 1);
    const data = pixel.data;
    data[channelIdx] = value;
    this.__canvasContext!.putImageData(pixel, x, y);
  }

  /**
   * Checks if the texture contains transparent pixels.
   *
   * @returns True if the texture has transparency, false otherwise
   */
  get isTransparent() {
    return this.__hasTransparentPixels;
  }

  /**
   * Creates an internal canvas context for pixel manipulation operations.
   * Uses existing canvas element if available, otherwise creates a new one.
   */
  createInternalCanvasContext() {
    let canvas: HTMLCanvasElement;
    if (this.__htmlCanvasElement != null) {
      canvas = this.__htmlCanvasElement;
    } else {
      canvas = document.createElement('canvas');
      canvas.width = this.width;
      canvas.height = this.height;
    }
    this.__htmlCanvasElement = canvas;
    this.__canvasContext = canvas.getContext('2d')!;
  }

  /**
   * Converts the texture data to a TextureDataFloat object with the specified number of channels.
   * This is useful for processing texture data in floating-point format.
   *
   * @param channels - The number of channels to include in the output (1-4)
   * @returns A TextureDataFloat object containing the converted pixel data
   */
  getTextureDataFloat(channels: Size): TextureDataFloat {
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
  async getTexturePixelDataFromGPU(): Promise<Uint8Array | undefined> {
    if (!this.__isTextureReady || this._textureResourceUid < 0 || this.__width <= 0 || this.__height <= 0) {
      return undefined;
    }

    try {
      const cgApiResourceRepository = this.__engine.cgApiResourceRepository;
      const pixels = await cgApiResourceRepository.getPixelDataFromTextureAsync(
        this._textureResourceUid,
        0,
        0,
        this.__width,
        this.__height
      );
      return pixels;
    } catch (e) {
      console.warn('Failed to read texture pixel data from GPU:', e);
      return undefined;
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
  async createCanvasFromGPU(): Promise<HTMLCanvasElement | undefined> {
    const pixels = await this.getTexturePixelDataFromGPU();
    if (!pixels || pixels.length === 0) {
      return undefined;
    }

    const canvas = document.createElement('canvas');
    canvas.width = this.__width;
    canvas.height = this.__height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return undefined;
    }

    // Create ImageData from the pixel array
    const imageData = new ImageData(new Uint8ClampedArray(pixels), this.__width, this.__height);
    ctx.putImageData(imageData, 0, 0);

    return canvas;
  }
}
