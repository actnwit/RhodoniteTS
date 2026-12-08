// src/foundation/textures/Texture.ts
import { ComponentType } from "../definitions/ComponentType.js";
import { PixelFormat } from "../definitions/PixelFormat.js";
import { TextureFormat } from "../definitions/TextureFormat.js";
import { MathUtil } from "../math/MathUtil.js";
import { DataUtil } from "../misc/DataUtil.js";
import { Logger } from "../misc/Logger.js";
import { CGAPIResourceRepository } from "../renderer/CGAPIResourceRepository.js";
import { ModuleManager } from "../system/ModuleManager.js";
import { AbstractTexture } from "./AbstractTexture.js";
var _Texture = class _Texture extends AbstractTexture {
  constructor() {
    super(...arguments);
    /** Whether to automatically detect transparency in loaded images */
    this.autoDetectTransparency = false;
  }
  /**
   * Sets the texture resource UID and registers it for automatic cleanup.
   * @param textureResourceUid - The texture resource handle from the graphics API
   * @param uniqueName - Unique name for debugging and logging purposes
   */
  vC(textureResourceUid, uniqueName) {
    this._textureResourceUid = textureResourceUid;
    _Texture.managedRegistry.register(this, { textureResourceUid, engine: this.c, uniqueName }, this);
  }
  /**
   * Sets the texture resource UID and creates the sampling view of the texture.
   * @param textureResourceUid - The texture resource handle from the graphics API
   */
  HC(textureResourceUid) {
    this.vC(textureResourceUid, this.uniqueName);
    this._textureViewResourceUid = this.c.cgApiResourceRepository.createTextureView2d(this._textureResourceUid);
  }
  /**
   * Creates the texture of a loaded image and makes it ready: takes the size from the image,
   * detects transparency when autoDetectTransparency is set, uploads the image and creates its view.
   *
   * @param img - The loaded image
   * @param options - Upload options
   * @param options.level - Mip level
   * @param options.internalFormat - Internal format of the texture
   * @param options.format - Pixel format of the image data
   * @param options.type - Component type of the image data
   * @param options.generateMipmap - Whether to generate mipmaps
   */
  async NC(img, {
    level = 0,
    internalFormat = TextureFormat.RGBA8,
    format = PixelFormat.RGBA,
    type = ComponentType.UnsignedByte,
    generateMipmap = true
  } = {}) {
    this.gC = img;
    if (this.autoDetectTransparency) {
      this.mC = DataUtil.detectTransparentPixelExistence(img);
    }
    this.mm = img.width;
    this.Dy = img.height;
    const cgApiResourceRepository = this.c.cgApiResourceRepository;
    const texture = await cgApiResourceRepository.createTextureFromHTMLImageElement(img, {
      level,
      internalFormat,
      width: this.mm,
      height: this.Dy,
      border: 0,
      format,
      type,
      generateMipmap
    });
    this.HC(texture);
    this.lC = true;
  }
  /**
   * Generates a texture from Basis Universal compressed data.
   * Basis Universal is a supercompressed GPU texture codec that supports multiple formats.
   *
   * @param uint8Array - The Basis Universal compressed data
   * @param options - Configuration options for texture generation
   * @param options.level - Mip level (default: 0)
   * @param options.internalFormat - Internal texture format (default: RGBA8)
   * @param options.format - Pixel format (default: RGBA)
   * @param options.type - Component type (default: UnsignedByte)
   * @param options.generateMipmap - Whether to generate mipmaps (default: true)
   * @returns Promise that resolves when texture is ready
   *
   * @example
   * ```typescript
   * const texture = new Texture();
   * const basisData = new Uint8Array(basisFileBuffer);
   * await texture.generateTextureFromBasis(basisData);
   * ```
   */
  async generateTextureFromBasis(uint8Array, options) {
    var _a;
    this.oC = true;
    if (typeof BASIS === "undefined") {
      Logger.default.error("Failed to call BASIS() function. Please check to import basis_transcoder.js.");
    }
    if (!_Texture.MC) {
      _Texture.MC = true;
      _Texture.IC = new Promise((resolve) => {
        BASIS().then((basisTransCoder) => {
          const { initializeBasis } = basisTransCoder;
          initializeBasis();
          _Texture.JC = basisTransCoder.BasisFile;
          this.LC(uint8Array, options);
          resolve();
        });
      });
    } else {
      if (_Texture.JC) {
        this.LC(uint8Array, options);
      } else {
        (_a = _Texture.IC) == null ? void 0 : _a.then(() => {
          this.LC(uint8Array, options);
        });
      }
    }
    await _Texture.IC;
  }
  /**
   * Internal method to set up a Basis texture with the transcoder.
   * @param uint8Array - The Basis Universal compressed data
   * @param options - Texture generation options with defaults
   */
  LC(uint8Array, {
    _level = 0,
    _internalFormat = TextureFormat.RGBA8,
    format = PixelFormat.RGBA,
    type = ComponentType.UnsignedByte,
    _generateMipmap = true
  } = {}) {
    this.oC = true;
    const basisFile = new _Texture.JC(uint8Array);
    if (!basisFile.startTranscoding()) {
      Logger.default.error("failed to start transcoding.");
      basisFile.close();
      basisFile.delete();
      return;
    }
    const cgApiResourceRepository = this.c.cgApiResourceRepository;
    const texture = cgApiResourceRepository.createCompressedTextureFromBasis(basisFile, {
      border: 0,
      format,
      type
    });
    this.vC(texture, this.uniqueName);
    this.lC = true;
    basisFile.close();
    basisFile.delete();
  }
  /**
   * Generates a texture from KTX2 compressed data.
   * KTX2 is a container format for GPU textures that supports various compression formats.
   *
   * @param uint8Array - The KTX2 compressed data
   * @returns Promise that resolves when texture is ready
   *
   * @example
   * ```typescript
   * const texture = new Texture();
   * const ktx2Data = new Uint8Array(ktx2FileBuffer);
   * await texture.generateTextureFromKTX2(ktx2Data);
   * ```
   */
  async generateTextureFromKTX2(uint8Array) {
    this.oC = true;
    const { KTX2TextureLoader } = await import("../../webgl/textureLoader/KTX2TextureLoader.js");
    const transcodedData = await KTX2TextureLoader.getInstance().transcode(this.c, uint8Array);
    this.mm = transcodedData.width;
    this.Dy = transcodedData.height;
    await this.generateCompressedTextureWithMipmapFromTypedArray(
      transcodedData.mipmapData,
      transcodedData.compressionTextureType
    );
  }
  /**
   * Generates a texture from an HTML image element.
   *
   * @param image - The HTML image element to create texture from
   * @param options - Configuration options for texture generation
   * @param options.level - Mip level (default: 0)
   * @param options.internalFormat - Internal texture format (default: RGBA8)
   * @param options.format - Pixel format (default: RGBA)
   * @param options.type - Component type (default: UnsignedByte)
   * @param options.generateMipmap - Whether to generate mipmaps (default: true)
   * @returns Promise that resolves when texture is ready
   *
   * @example
   * ```typescript
   * const texture = new Texture();
   * const img = document.getElementById('myImage') as HTMLImageElement;
   * await texture.generateTextureFromImage(img, { generateMipmap: false });
   * ```
   */
  async generateTextureFromImage(image, {
    level = 0,
    internalFormat = TextureFormat.RGBA8,
    format = PixelFormat.RGBA,
    type = ComponentType.UnsignedByte,
    generateMipmap = true
  } = {}) {
    this.oC = true;
    if (!(image instanceof HTMLImageElement)) {
      throw new Error("Unsupported image type.");
    }
    await this.NC(image, {
      level,
      internalFormat,
      format,
      type,
      generateMipmap
    });
    this.pC = image.src;
  }
  /**
   * Generates a texture by loading an image from a URL.
   * Supports both regular URLs and data URIs. For external URLs, CORS is handled automatically.
   *
   * @param imageUri - The URL or data URI of the image to load
   * @param options - Configuration options for texture generation
   * @param options.level - Mip level (default: 0)
   * @param options.internalFormat - Internal texture format (default: RGBA8)
   * @param options.format - Pixel format (default: RGBA)
   * @param options.type - Component type (default: UnsignedByte)
   * @param options.generateMipmap - Whether to generate mipmaps (default: true)
   * @returns Promise that resolves when texture is loaded and ready
   *
   * @example
   * ```typescript
   * const texture = new Texture();
   * await texture.generateTextureFromUrl('https://example.com/image.jpg');
   * ```
   */
  async generateTextureFromUrl(imageUri, {
    level = 0,
    internalFormat = TextureFormat.RGBA8,
    format = PixelFormat.RGBA,
    type = ComponentType.UnsignedByte,
    generateMipmap = true
  } = {}) {
    this.pC = imageUri;
    this.oC = true;
    return new Promise((resolve, _reject) => {
      this.uC = new Image();
      if (!imageUri.match(/^data:/)) {
        this.uC.crossOrigin = "Anonymous";
      }
      this.uC.onload = () => {
        const img = this.uC;
        (async () => {
          if (!(img instanceof HTMLImageElement)) {
            throw new Error("Unsupported image type");
          }
          await this.NC(img, {
            level,
            internalFormat,
            format,
            type,
            generateMipmap
          });
          resolve();
        })();
      };
      this.uC.src = imageUri;
    });
  }
  /**
   * Generates a 1x1 pixel texture with a solid color.
   * Useful for creating placeholder textures or solid color materials.
   *
   * @param rgbaStr - CSS color string in rgba format (default: 'rgba(255,255,255,1)')
   * @returns Promise that resolves when texture is ready
   *
   * @example
   * ```typescript
   * const texture = new Texture();
   * await texture.generate1x1TextureFrom('rgba(255,0,0,1)'); // Red texture
   * ```
   */
  async generate1x1TextureFrom(rgbaStr = "rgba(255,255,255,1)") {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    this.mm = 1;
    this.Dy = 1;
    const ctx = canvas.getContext("2d");
    if (ctx == null) {
      Logger.default.error("Failed to get canvas context.");
      return;
    }
    ctx.fillStyle = rgbaStr;
    ctx.fillRect(0, 0, 1, 1);
    const cgApiResourceRepository = this.c.cgApiResourceRepository;
    const textureHandle = await cgApiResourceRepository.createTextureFromImageBitmapData(canvas, {
      level: 0,
      internalFormat: TextureFormat.RGBA8,
      width: 1,
      height: 1,
      border: 0,
      format: PixelFormat.RGBA,
      type: ComponentType.UnsignedByte,
      generateMipmap: false
    });
    this.HC(textureHandle);
    this.lC = true;
  }
  /**
   * Generates a sheen lookup table texture from embedded data URI.
   * This is used for physically-based rendering (PBR) sheen calculations.
   * The PBR module (which contains the image data) is loaded on demand and only once.
   *
   * @returns Promise that resolves when texture is ready
   */
  async generateSheenLutTextureFromDataUri() {
    if (this.lC) {
      return;
    }
    if (this.KC == null) {
      this.KC = this.OC();
    }
    await this.KC;
  }
  async OC() {
    const moduleName = "pbr";
    const moduleManager = ModuleManager.getInstance();
    const pbrModule = await moduleManager.loadModule(moduleName);
    const cgApiResourceRepository = this.c.cgApiResourceRepository;
    if (cgApiResourceRepository == null) {
      Logger.default.error("Failed to get CGAPIResourceRepository.");
      return;
    }
    const textureHandle = await cgApiResourceRepository.createTextureFromDataUri(pbrModule.sheen_E_and_DGTerm, {
      level: 0,
      internalFormat: TextureFormat.RGBA8,
      border: 0,
      format: PixelFormat.RGBA,
      type: ComponentType.UnsignedByte,
      generateMipmap: false
    });
    this.HC(textureHandle);
    this.lC = true;
  }
  /**
   * Allocates an empty texture with specified dimensions and format.
   * The texture can be filled with data later using loadImageToMipLevel.
   *
   * @param desc - Texture allocation descriptor
   * @param desc.mipLevelCount - Number of mip levels (auto-calculated if not provided)
   * @param desc.width - Texture width in pixels
   * @param desc.height - Texture height in pixels
   * @param desc.format - Texture format
   *
   * @example
   * ```typescript
   * const texture = new Texture();
   * texture.allocate({
   *   width: 512,
   *   height: 512,
   *   format: TextureFormat.RGBA8
   * });
   * ```
   */
  allocate(desc) {
    var _a;
    const cgApiResourceRepository = this.c.cgApiResourceRepository;
    desc.mipLevelCount = (_a = desc.mipLevelCount) != null ? _a : MathUtil.getMipLevelCount(desc.width, desc.height);
    const texture = cgApiResourceRepository.allocateTexture({
      mipLevelCount: desc.mipLevelCount,
      width: desc.width,
      height: desc.height,
      format: desc.format
    });
    this.HC(texture);
    this.mm = desc.width;
    this.Dy = desc.height;
    this.rC = desc.mipLevelCount;
    this.sC = desc.format;
  }
  /**
   * Loads image data to a specific mip level of an allocated texture.
   * The texture must be allocated first using the allocate method.
   *
   * @param desc - Descriptor containing image data and target location
   * @returns Promise that resolves when data is loaded
   *
   * @example
   * ```typescript
   * await texture.loadImageToMipLevel({
   *   mipLevel: 0,
   *   xOffset: 0,
   *   yOffset: 0,
   *   width: 256,
   *   height: 256,
   *   data: imageData,
   *   rowSizeByPixel: 256,
   *   type: ComponentType.UnsignedByte
   * });
   * ```
   */
  async loadImageToMipLevel(desc) {
    const webGLResourceRepository = this.c.cgApiResourceRepository;
    await webGLResourceRepository.loadImageToMipLevelOfTexture2D({
      mipLevel: desc.mipLevel,
      textureUid: this._textureResourceUid,
      format: this.sC,
      type: desc.type,
      xOffset: desc.xOffset,
      yOffset: desc.yOffset,
      width: desc.width,
      height: desc.height,
      rowSizeByPixel: desc.rowSizeByPixel,
      data: desc.data
    });
    if (desc.mipLevel === 0) {
      this.lC = true;
    }
  }
  /**
   * Generates a compressed texture from raw typed array data.
   *
   * @param typedArray - The compressed texture data
   * @param width - Texture width in pixels
   * @param height - Texture height in pixels
   * @param compressionTextureType - Type of compression used
   * @returns Promise that resolves when texture is ready
   *
   * @example
   * ```typescript
   * const texture = new Texture();
   * await texture.generateCompressedTextureFromTypedArray(
   *   compressedData,
   *   512,
   *   512,
   *   CompressionTextureType.S3TC_DXT1
   * );
   * ```
   */
  async generateCompressedTextureFromTypedArray(typedArray, width, height, compressionTextureType) {
    this.mm = width;
    this.Dy = height;
    const textureData = {
      level: 0,
      width,
      height,
      buffer: typedArray
    };
    const cgApiResourceRepository = this.c.cgApiResourceRepository;
    const textureHandle = await cgApiResourceRepository.createCompressedTexture([textureData], compressionTextureType);
    this.HC(textureHandle);
    this.lC = true;
  }
  /**
   * Generates a compressed texture with mipmaps from an array of texture data.
   * Each TextureData object represents a different mip level.
   *
   * @param textureDataArray - Array of texture data for different mip levels
   * @param compressionTextureType - Type of compression used
   * @returns Promise that resolves when texture is ready
   * @throws Error if level 0 texture data is not found
   *
   * @example
   * ```typescript
   * const texture = new Texture();
   * const mipmapData = [
   *   { level: 0, width: 512, height: 512, buffer: level0Data },
   *   { level: 1, width: 256, height: 256, buffer: level1Data },
   *   // ... more levels
   * ];
   * await texture.generateCompressedTextureWithMipmapFromTypedArray(
   *   mipmapData,
   *   CompressionTextureType.S3TC_DXT1
   * );
   * ```
   */
  async generateCompressedTextureWithMipmapFromTypedArray(textureDataArray, compressionTextureType) {
    const originalTextureData = textureDataArray.find((textureData) => textureData.level === 0);
    if (originalTextureData == null) {
      throw new Error("texture data with level 0 is not found");
    }
    this.mm = originalTextureData.width;
    this.Dy = originalTextureData.height;
    const cgApiResourceRepository = this.c.cgApiResourceRepository;
    const textureHandle = await cgApiResourceRepository.createCompressedTexture(
      textureDataArray,
      compressionTextureType
    );
    this.HC(textureHandle);
    this.lC = true;
  }
  /**
   * Generates mipmaps for the texture automatically.
   * The texture must already be loaded and ready before calling this method.
   *
   * @example
   * ```typescript
   * const texture = new Texture();
   * await texture.generateTextureFromUrl('image.jpg', { generateMipmap: false });
   * texture.generateMipmaps(); // Generate mipmaps manually
   * ```
   */
  generateMipmaps() {
    const cgApiResourceRepository = this.c.cgApiResourceRepository;
    cgApiResourceRepository.generateMipmaps2d(this._textureResourceUid, this.mm, this.Dy);
  }
  /**
   * Imports an existing WebGL texture directly without copying data.
   * This is useful for integrating with external WebGL code or libraries.
   *
   * @param webGLTexture - The WebGL texture object to import
   * @param width - Texture width in pixels (default: 0)
   * @param height - Texture height in pixels (default: 0)
   *
   * @example
   * ```typescript
   * const texture = new Texture();
   * const webglTexture = gl.createTexture();
   * // ... set up webglTexture
   * texture.importWebGLTextureDirectly(webglTexture, 512, 512);
   * ```
   */
  importWebGLTextureDirectly(webGLTexture, width = 0, height = 0) {
    this.mm = width;
    this.Dy = height;
    const webGLResourceRepository = this.c.webglResourceRepository;
    const texture = webGLResourceRepository.setWebGLTextureDirectly(webGLTexture);
    this.vC(texture, this.uniqueName);
    this.oC = true;
    this.lC = true;
  }
  /**
   * Destroys the 3D API resources associated with this texture.
   * This releases GPU memory and invalidates the texture.
   *
   * @returns Always returns true
   */
  destroy3DAPIResources() {
    _Texture.wC(this.c, this._textureResourceUid);
    this._textureResourceUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    this._samplerResourceUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    if (this._recommendedTextureSampler) {
      this._recommendedTextureSampler.destroy();
    }
    this.lC = false;
    this.oC = false;
    return true;
  }
  /**
   * Internal method to delete a texture resource from the graphics API.
   * @param textureResourceUid - The texture resource handle to delete
   */
  static wC(engine, textureResourceUid) {
    const cgApiResourceRepository = engine.cgApiResourceRepository;
    cgApiResourceRepository.deleteTexture(textureResourceUid);
  }
  /**
   * Symbol.dispose implementation for automatic resource cleanup.
   * Called automatically when using 'using' declarations in TypeScript 5.2+.
   */
  [Symbol.dispose]() {
    Logger.default.debug("[Symbol.dispose] is called");
    this.destroy();
  }
  /**
   * Destroys the texture and releases all associated resources.
   * This includes GPU memory, finalization registry entries, and other cleanup.
   * After calling this method, the texture should not be used.
   */
  destroy() {
    this.destroy3DAPIResources();
    this.unregister();
    _Texture.managedRegistry.unregister(this);
  }
  /**
   * Static factory method to create and load a texture from a URL.
   * This is a convenience method that combines texture creation and loading.
   *
   * @param uri - The URL or data URI of the image to load
   * @param options - Configuration options for texture generation
   * @param options.level - Mip level (default: 0)
   * @param options.internalFormat - Internal texture format (default: RGBA8)
   * @param options.format - Pixel format (default: RGBA)
   * @param options.type - Component type (default: UnsignedByte)
   * @param options.generateMipmap - Whether to generate mipmaps (default: true)
   * @returns Promise that resolves to the loaded texture
   *
   * @example
   * ```typescript
   * const texture = await Texture.loadFromUrl('https://example.com/image.jpg', {
   *   generateMipmap: false,
   *   format: PixelFormat.RGB
   * });
   * ```
   */
  static async loadFromUrl(engine, uri, {
    level = 0,
    internalFormat = TextureFormat.RGBA8,
    format = PixelFormat.RGBA,
    type = ComponentType.UnsignedByte,
    generateMipmap = true
  } = {}) {
    const texture = new _Texture(engine);
    await texture.generateTextureFromUrl(uri, {
      level,
      internalFormat,
      format,
      type,
      generateMipmap
    });
    return texture;
  }
};
_Texture.MC = false;
_Texture.managedRegistry = new FinalizationRegistry((texObj) => {
  Logger.default.info(
    `WebGL/WebGPU 2D texture "${texObj.uniqueName}" was automatically released along with GC. But explicit release is recommended.`
  );
  _Texture.wC(texObj.engine, texObj.textureResourceUid);
});
var Texture = _Texture;
export {
  Texture
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vdGV4dHVyZXMvVGV4dHVyZS50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBDb21wb25lbnRUeXBlRW51bSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvQ29tcG9uZW50VHlwZSc7XG5pbXBvcnQgdHlwZSB7IEJBU0lTX1RZUEUsIEJhc2lzRmlsZSwgQmFzaXNUcmFuc2NvZGVyIH0gZnJvbSAnLi4vLi4vdHlwZXMvQmFzaXNUZXh0dXJlJztcbmltcG9ydCB0eXBlIHsgQ0dBUElSZXNvdXJjZUhhbmRsZSwgQ291bnQsIEluZGV4LCBPZmZzZXQsIFNpemUsIFR5cGVkQXJyYXkgfSBmcm9tICcuLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgeyBDb21wb25lbnRUeXBlIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvQ29tcG9uZW50VHlwZSc7XG5pbXBvcnQgdHlwZSB7IENvbXByZXNzaW9uVGV4dHVyZVR5cGVFbnVtIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvQ29tcHJlc3Npb25UZXh0dXJlVHlwZSc7XG5pbXBvcnQgeyBQaXhlbEZvcm1hdCwgdHlwZSBQaXhlbEZvcm1hdEVudW0gfSBmcm9tICcuLi9kZWZpbml0aW9ucy9QaXhlbEZvcm1hdCc7XG5pbXBvcnQgeyBUZXh0dXJlRm9ybWF0LCB0eXBlIFRleHR1cmVGb3JtYXRFbnVtIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvVGV4dHVyZUZvcm1hdCc7XG5pbXBvcnQgdHlwZSB7IFRleHR1cmVQYXJhbWV0ZXJFbnVtIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvVGV4dHVyZVBhcmFtZXRlcic7XG5pbXBvcnQgeyBNYXRoVXRpbCB9IGZyb20gJy4uL21hdGgvTWF0aFV0aWwnO1xuaW1wb3J0IHsgRGF0YVV0aWwgfSBmcm9tICcuLi9taXNjL0RhdGFVdGlsJztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uL21pc2MvTG9nZ2VyJztcbmltcG9ydCB0eXBlIHsgVGV4dHVyZURhdGEgfSBmcm9tICcuLi9yZW5kZXJlci9DR0FQSVJlc291cmNlUmVwb3NpdG9yeSc7XG5pbXBvcnQgeyBDR0FQSVJlc291cmNlUmVwb3NpdG9yeSB9IGZyb20gJy4uL3JlbmRlcmVyL0NHQVBJUmVzb3VyY2VSZXBvc2l0b3J5JztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgeyBNb2R1bGVNYW5hZ2VyIH0gZnJvbSAnLi4vc3lzdGVtL01vZHVsZU1hbmFnZXInO1xuaW1wb3J0IHsgQWJzdHJhY3RUZXh0dXJlIH0gZnJvbSAnLi9BYnN0cmFjdFRleHR1cmUnO1xuXG5kZWNsYXJlIGNvbnN0IEJBU0lTOiBCQVNJU19UWVBFO1xuXG4vKipcbiAqIERlc2NyaXB0b3IgZm9yIGxvYWRpbmcgaW1hZ2UgZGF0YSB0byBhIHNwZWNpZmljIG1pcCBsZXZlbCBvZiBhIHRleHR1cmUuXG4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgTG9hZEltYWdlVG9NaXBMZXZlbERlc2NyaXB0b3Ige1xuICAvKiogTWlwIGxldmVsIHRvIGxvYWQgdGhlIGltYWdlIGRhdGEgdG8gKi9cbiAgbWlwTGV2ZWw6IEluZGV4O1xuICAvKiogWCBvZmZzZXQgaW4gdGhlIHRleHR1cmUgdG8gY29weSBkYXRhICovXG4gIHhPZmZzZXQ6IE9mZnNldDtcbiAgLyoqIFkgb2Zmc2V0IGluIHRoZSB0ZXh0dXJlIHRvIGNvcHkgZGF0YSAqL1xuICB5T2Zmc2V0OiBPZmZzZXQ7XG4gIC8qKiBXaWR0aCBpbiB0aGUgdGV4dHVyZSB0byBjb3B5ICovXG4gIHdpZHRoOiBTaXplO1xuICAvKiogSGVpZ2h0IGluIHRoZSB0ZXh0dXJlIHRvIGNvcHkgKi9cbiAgaGVpZ2h0OiBTaXplO1xuICAvKiogSW1hZ2UgZGF0YSBpbiBUeXBlZEFycmF5IGZvcm1hdCAqL1xuICBkYXRhOiBUeXBlZEFycmF5O1xuICAvKiogUm93IHNpemUgYnkgcGl4ZWwgb2YgdGhlIGltYWdlIGRhdGEgKi9cbiAgcm93U2l6ZUJ5UGl4ZWw6IFNpemU7XG4gIC8qKiBDb21wb25lbnQgdHlwZSBvZiB0aGUgaW1hZ2UgZGF0YSAqL1xuICB0eXBlOiBDb21wb25lbnRUeXBlRW51bTtcbn1cblxudHlwZSBGaW5hbGl6YXRpb25SZWdpc3RyeU9iamVjdCA9IHtcbiAgdGV4dHVyZVJlc291cmNlVWlkOiBDR0FQSVJlc291cmNlSGFuZGxlO1xuICBlbmdpbmU6IEVuZ2luZTtcbiAgdW5pcXVlTmFtZTogc3RyaW5nO1xufTtcblxuLyoqXG4gKiBBIDJEIHRleHR1cmUgY2xhc3MgdGhhdCBleHRlbmRzIEFic3RyYWN0VGV4dHVyZSBhbmQgcHJvdmlkZXMgZnVuY3Rpb25hbGl0eSBmb3JcbiAqIGNyZWF0aW5nLCBsb2FkaW5nLCBhbmQgbWFuYWdpbmcgdGV4dHVyZXMgZnJvbSB2YXJpb3VzIHNvdXJjZXMgaW5jbHVkaW5nIGltYWdlcyxcbiAqIGNvbXByZXNzZWQgZm9ybWF0cyAoQmFzaXMsIEtUWDIpLCBhbmQgcmF3IGRhdGEuXG4gKlxuICogVGhpcyBjbGFzcyBzdXBwb3J0czpcbiAqIC0gTG9hZGluZyB0ZXh0dXJlcyBmcm9tIFVSTHMsIEhUTUwgaW1hZ2UgZWxlbWVudHMsIGFuZCBkYXRhIFVSSXNcbiAqIC0gQ29tcHJlc3NlZCB0ZXh0dXJlIGZvcm1hdHMgKEJhc2lzIFVuaXZlcnNhbCwgS1RYMilcbiAqIC0gTWlwbWFwIGdlbmVyYXRpb24gYW5kIG1hbmFnZW1lbnRcbiAqIC0gQXV0b21hdGljIG1lbW9yeSBtYW5hZ2VtZW50IHdpdGggZmluYWxpemF0aW9uIHJlZ2lzdHJ5XG4gKiAtIEJvdGggV2ViR0wgYW5kIFdlYkdQVSBiYWNrZW5kc1xuICpcbiAqIEBleGFtcGxlXG4gKiBgYGB0eXBlc2NyaXB0XG4gKiAvLyBMb2FkIHRleHR1cmUgZnJvbSBVUkxcbiAqIGNvbnN0IHRleHR1cmUgPSBhd2FpdCBUZXh0dXJlLmxvYWRGcm9tVXJsKCdwYXRoL3RvL2ltYWdlLmpwZycpO1xuICpcbiAqIC8vIENyZWF0ZSB0ZXh0dXJlIGZyb20gaW1hZ2UgZWxlbWVudFxuICogY29uc3QgdGV4dHVyZTIgPSBuZXcgVGV4dHVyZSgpO1xuICogYXdhaXQgdGV4dHVyZTIuZ2VuZXJhdGVUZXh0dXJlRnJvbUltYWdlKGltYWdlRWxlbWVudCk7XG4gKlxuICogLy8gR2VuZXJhdGUgMXgxIHNvbGlkIGNvbG9yIHRleHR1cmVcbiAqIGNvbnN0IHdoaXRlVGV4dHVyZSA9IG5ldyBUZXh0dXJlKCk7XG4gKiBhd2FpdCB3aGl0ZVRleHR1cmUuZ2VuZXJhdGUxeDFUZXh0dXJlRnJvbSgncmdiYSgyNTUsMjU1LDI1NSwxKScpO1xuICogYGBgXG4gKi9cbmV4cG9ydCBjbGFzcyBUZXh0dXJlIGV4dGVuZHMgQWJzdHJhY3RUZXh0dXJlIGltcGxlbWVudHMgRGlzcG9zYWJsZSB7XG4gIC8qKiBXaGV0aGVyIHRvIGF1dG9tYXRpY2FsbHkgZGV0ZWN0IHRyYW5zcGFyZW5jeSBpbiBsb2FkZWQgaW1hZ2VzICovXG4gIHB1YmxpYyBhdXRvRGV0ZWN0VHJhbnNwYXJlbmN5ID0gZmFsc2U7XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19sb2FkZWRCYXNpc0Z1bmMgPSBmYWxzZTtcbiAgcHJpdmF0ZSBzdGF0aWMgX19iYXNpc0xvYWRQcm9taXNlPzogUHJvbWlzZTx2b2lkPjtcbiAgcHJpdmF0ZSBzdGF0aWMgX19CYXNpc0ZpbGU/OiBuZXcgKFxuICAgIHg6IFVpbnQ4QXJyYXlcbiAgKSA9PiBCYXNpc0ZpbGU7XG4gIHByaXZhdGUgX19vcHRpb25zVG9Mb2FkTGF6eT86IHtcbiAgICBsZXZlbDogbnVtYmVyO1xuICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICBmb3JtYXQ6IFBpeGVsRm9ybWF0RW51bTtcbiAgICB0eXBlOiBDb21wb25lbnRUeXBlRW51bTtcbiAgICBnZW5lcmF0ZU1pcG1hcDogYm9vbGVhbjtcbiAgfTtcbiAgLyoqIEtlZXBzIGNvbmN1cnJlbnQgc2hlZW4gTFVUIHJlcXVlc3RzIGZyb20gbG9hZGluZyB0aGUgUEJSIG1vZHVsZSBhbmQgdGhlIGltYWdlIG1vcmUgdGhhbiBvbmNlLiAqL1xuICBwcml2YXRlIF9fc2hlZW5MdXRMb2FkUHJvbWlzZT86IFByb21pc2U8dm9pZD47XG5cbiAgcHJpdmF0ZSBzdGF0aWMgbWFuYWdlZFJlZ2lzdHJ5OiBGaW5hbGl6YXRpb25SZWdpc3RyeTxGaW5hbGl6YXRpb25SZWdpc3RyeU9iamVjdD4gPVxuICAgIG5ldyBGaW5hbGl6YXRpb25SZWdpc3RyeTxGaW5hbGl6YXRpb25SZWdpc3RyeU9iamVjdD4odGV4T2JqID0+IHtcbiAgICAgIExvZ2dlci5kZWZhdWx0LmluZm8oXG4gICAgICAgIGBXZWJHTC9XZWJHUFUgMkQgdGV4dHVyZSBcIiR7dGV4T2JqLnVuaXF1ZU5hbWV9XCIgd2FzIGF1dG9tYXRpY2FsbHkgcmVsZWFzZWQgYWxvbmcgd2l0aCBHQy4gQnV0IGV4cGxpY2l0IHJlbGVhc2UgaXMgcmVjb21tZW5kZWQuYFxuICAgICAgKTtcbiAgICAgIFRleHR1cmUuX19kZWxldGVJbnRlcm5hbFRleHR1cmUodGV4T2JqLmVuZ2luZSwgdGV4T2JqLnRleHR1cmVSZXNvdXJjZVVpZCk7XG4gICAgfSk7XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIHRleHR1cmUgcmVzb3VyY2UgVUlEIGFuZCByZWdpc3RlcnMgaXQgZm9yIGF1dG9tYXRpYyBjbGVhbnVwLlxuICAgKiBAcGFyYW0gdGV4dHVyZVJlc291cmNlVWlkIC0gVGhlIHRleHR1cmUgcmVzb3VyY2UgaGFuZGxlIGZyb20gdGhlIGdyYXBoaWNzIEFQSVxuICAgKiBAcGFyYW0gdW5pcXVlTmFtZSAtIFVuaXF1ZSBuYW1lIGZvciBkZWJ1Z2dpbmcgYW5kIGxvZ2dpbmcgcHVycG9zZXNcbiAgICovXG4gIHByaXZhdGUgX19zZXRUZXh0dXJlUmVzb3VyY2VVaWQodGV4dHVyZVJlc291cmNlVWlkOiBDR0FQSVJlc291cmNlSGFuZGxlLCB1bmlxdWVOYW1lOiBzdHJpbmcpIHtcbiAgICB0aGlzLl90ZXh0dXJlUmVzb3VyY2VVaWQgPSB0ZXh0dXJlUmVzb3VyY2VVaWQ7XG4gICAgVGV4dHVyZS5tYW5hZ2VkUmVnaXN0cnkucmVnaXN0ZXIodGhpcywgeyB0ZXh0dXJlUmVzb3VyY2VVaWQsIGVuZ2luZTogdGhpcy5fX2VuZ2luZSwgdW5pcXVlTmFtZSB9LCB0aGlzKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSB0ZXh0dXJlIHJlc291cmNlIFVJRCBhbmQgY3JlYXRlcyB0aGUgc2FtcGxpbmcgdmlldyBvZiB0aGUgdGV4dHVyZS5cbiAgICogQHBhcmFtIHRleHR1cmVSZXNvdXJjZVVpZCAtIFRoZSB0ZXh0dXJlIHJlc291cmNlIGhhbmRsZSBmcm9tIHRoZSBncmFwaGljcyBBUElcbiAgICovXG4gIHByaXZhdGUgX19zZXRUZXh0dXJlUmVzb3VyY2VVaWRBbmRWaWV3KHRleHR1cmVSZXNvdXJjZVVpZDogQ0dBUElSZXNvdXJjZUhhbmRsZSkge1xuICAgIHRoaXMuX19zZXRUZXh0dXJlUmVzb3VyY2VVaWQodGV4dHVyZVJlc291cmNlVWlkLCB0aGlzLnVuaXF1ZU5hbWUpO1xuICAgIHRoaXMuX3RleHR1cmVWaWV3UmVzb3VyY2VVaWQgPSB0aGlzLl9fZW5naW5lLmNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5LmNyZWF0ZVRleHR1cmVWaWV3MmQodGhpcy5fdGV4dHVyZVJlc291cmNlVWlkKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIHRoZSB0ZXh0dXJlIG9mIGEgbG9hZGVkIGltYWdlIGFuZCBtYWtlcyBpdCByZWFkeTogdGFrZXMgdGhlIHNpemUgZnJvbSB0aGUgaW1hZ2UsXG4gICAqIGRldGVjdHMgdHJhbnNwYXJlbmN5IHdoZW4gYXV0b0RldGVjdFRyYW5zcGFyZW5jeSBpcyBzZXQsIHVwbG9hZHMgdGhlIGltYWdlIGFuZCBjcmVhdGVzIGl0cyB2aWV3LlxuICAgKlxuICAgKiBAcGFyYW0gaW1nIC0gVGhlIGxvYWRlZCBpbWFnZVxuICAgKiBAcGFyYW0gb3B0aW9ucyAtIFVwbG9hZCBvcHRpb25zXG4gICAqIEBwYXJhbSBvcHRpb25zLmxldmVsIC0gTWlwIGxldmVsXG4gICAqIEBwYXJhbSBvcHRpb25zLmludGVybmFsRm9ybWF0IC0gSW50ZXJuYWwgZm9ybWF0IG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBvcHRpb25zLmZvcm1hdCAtIFBpeGVsIGZvcm1hdCBvZiB0aGUgaW1hZ2UgZGF0YVxuICAgKiBAcGFyYW0gb3B0aW9ucy50eXBlIC0gQ29tcG9uZW50IHR5cGUgb2YgdGhlIGltYWdlIGRhdGFcbiAgICogQHBhcmFtIG9wdGlvbnMuZ2VuZXJhdGVNaXBtYXAgLSBXaGV0aGVyIHRvIGdlbmVyYXRlIG1pcG1hcHNcbiAgICovXG4gIHByaXZhdGUgYXN5bmMgX19nZW5lcmF0ZVRleHR1cmVGcm9tTG9hZGVkSW1hZ2UoXG4gICAgaW1nOiBIVE1MSW1hZ2VFbGVtZW50LFxuICAgIHtcbiAgICAgIGxldmVsID0gMCxcbiAgICAgIGludGVybmFsRm9ybWF0ID0gVGV4dHVyZUZvcm1hdC5SR0JBOCxcbiAgICAgIGZvcm1hdCA9IFBpeGVsRm9ybWF0LlJHQkEsXG4gICAgICB0eXBlID0gQ29tcG9uZW50VHlwZS5VbnNpZ25lZEJ5dGUsXG4gICAgICBnZW5lcmF0ZU1pcG1hcCA9IHRydWUsXG4gICAgfSA9IHt9XG4gICkge1xuICAgIHRoaXMuX19odG1sSW1hZ2VFbGVtZW50ID0gaW1nO1xuXG4gICAgaWYgKHRoaXMuYXV0b0RldGVjdFRyYW5zcGFyZW5jeSkge1xuICAgICAgdGhpcy5fX2hhc1RyYW5zcGFyZW50UGl4ZWxzID0gRGF0YVV0aWwuZGV0ZWN0VHJhbnNwYXJlbnRQaXhlbEV4aXN0ZW5jZShpbWcpO1xuICAgIH1cblxuICAgIHRoaXMuX193aWR0aCA9IGltZy53aWR0aDtcbiAgICB0aGlzLl9faGVpZ2h0ID0gaW1nLmhlaWdodDtcblxuICAgIGNvbnN0IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS5jZ0FwaVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjb25zdCB0ZXh0dXJlID0gYXdhaXQgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkuY3JlYXRlVGV4dHVyZUZyb21IVE1MSW1hZ2VFbGVtZW50KGltZywge1xuICAgICAgbGV2ZWwsXG4gICAgICBpbnRlcm5hbEZvcm1hdCxcbiAgICAgIHdpZHRoOiB0aGlzLl9fd2lkdGgsXG4gICAgICBoZWlnaHQ6IHRoaXMuX19oZWlnaHQsXG4gICAgICBib3JkZXI6IDAsXG4gICAgICBmb3JtYXQsXG4gICAgICB0eXBlLFxuICAgICAgZ2VuZXJhdGVNaXBtYXAsXG4gICAgfSk7XG5cbiAgICB0aGlzLl9fc2V0VGV4dHVyZVJlc291cmNlVWlkQW5kVmlldyh0ZXh0dXJlKTtcbiAgICB0aGlzLl9faXNUZXh0dXJlUmVhZHkgPSB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlcyBhIHRleHR1cmUgZnJvbSBCYXNpcyBVbml2ZXJzYWwgY29tcHJlc3NlZCBkYXRhLlxuICAgKiBCYXNpcyBVbml2ZXJzYWwgaXMgYSBzdXBlcmNvbXByZXNzZWQgR1BVIHRleHR1cmUgY29kZWMgdGhhdCBzdXBwb3J0cyBtdWx0aXBsZSBmb3JtYXRzLlxuICAgKlxuICAgKiBAcGFyYW0gdWludDhBcnJheSAtIFRoZSBCYXNpcyBVbml2ZXJzYWwgY29tcHJlc3NlZCBkYXRhXG4gICAqIEBwYXJhbSBvcHRpb25zIC0gQ29uZmlndXJhdGlvbiBvcHRpb25zIGZvciB0ZXh0dXJlIGdlbmVyYXRpb25cbiAgICogQHBhcmFtIG9wdGlvbnMubGV2ZWwgLSBNaXAgbGV2ZWwgKGRlZmF1bHQ6IDApXG4gICAqIEBwYXJhbSBvcHRpb25zLmludGVybmFsRm9ybWF0IC0gSW50ZXJuYWwgdGV4dHVyZSBmb3JtYXQgKGRlZmF1bHQ6IFJHQkE4KVxuICAgKiBAcGFyYW0gb3B0aW9ucy5mb3JtYXQgLSBQaXhlbCBmb3JtYXQgKGRlZmF1bHQ6IFJHQkEpXG4gICAqIEBwYXJhbSBvcHRpb25zLnR5cGUgLSBDb21wb25lbnQgdHlwZSAoZGVmYXVsdDogVW5zaWduZWRCeXRlKVxuICAgKiBAcGFyYW0gb3B0aW9ucy5nZW5lcmF0ZU1pcG1hcCAtIFdoZXRoZXIgdG8gZ2VuZXJhdGUgbWlwbWFwcyAoZGVmYXVsdDogdHJ1ZSlcbiAgICogQHJldHVybnMgUHJvbWlzZSB0aGF0IHJlc29sdmVzIHdoZW4gdGV4dHVyZSBpcyByZWFkeVxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIGNvbnN0IHRleHR1cmUgPSBuZXcgVGV4dHVyZSgpO1xuICAgKiBjb25zdCBiYXNpc0RhdGEgPSBuZXcgVWludDhBcnJheShiYXNpc0ZpbGVCdWZmZXIpO1xuICAgKiBhd2FpdCB0ZXh0dXJlLmdlbmVyYXRlVGV4dHVyZUZyb21CYXNpcyhiYXNpc0RhdGEpO1xuICAgKiBgYGBcbiAgICovXG4gIGFzeW5jIGdlbmVyYXRlVGV4dHVyZUZyb21CYXNpcyhcbiAgICB1aW50OEFycmF5OiBVaW50OEFycmF5LFxuICAgIG9wdGlvbnM6IHtcbiAgICAgIGxldmVsPzogQ291bnQ7XG4gICAgICBpbnRlcm5hbEZvcm1hdD86IFRleHR1cmVQYXJhbWV0ZXJFbnVtO1xuICAgICAgZm9ybWF0PzogUGl4ZWxGb3JtYXRFbnVtO1xuICAgICAgdHlwZT86IENvbXBvbmVudFR5cGVFbnVtO1xuICAgICAgZ2VuZXJhdGVNaXBtYXA/OiBib29sZWFuO1xuICAgIH1cbiAgKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgdGhpcy5fX3N0YXJ0ZWRUb0xvYWQgPSB0cnVlO1xuICAgIGlmICh0eXBlb2YgQkFTSVMgPT09ICd1bmRlZmluZWQnKSB7XG4gICAgICBMb2dnZXIuZGVmYXVsdC5lcnJvcignRmFpbGVkIHRvIGNhbGwgQkFTSVMoKSBmdW5jdGlvbi4gUGxlYXNlIGNoZWNrIHRvIGltcG9ydCBiYXNpc190cmFuc2NvZGVyLmpzLicpO1xuICAgIH1cblxuICAgIC8vIGRvd25sb2FkIGJhc2lzX3RyYW5zY29kZXIud2FzbSBvbmNlXG4gICAgaWYgKCFUZXh0dXJlLl9fbG9hZGVkQmFzaXNGdW5jKSB7XG4gICAgICBUZXh0dXJlLl9fbG9hZGVkQmFzaXNGdW5jID0gdHJ1ZTtcblxuICAgICAgVGV4dHVyZS5fX2Jhc2lzTG9hZFByb21pc2UgPSBuZXcgUHJvbWlzZShyZXNvbHZlID0+IHtcbiAgICAgICAgQkFTSVMoKS50aGVuKChiYXNpc1RyYW5zQ29kZXI6IEJhc2lzVHJhbnNjb2RlcikgPT4ge1xuICAgICAgICAgIGNvbnN0IHsgaW5pdGlhbGl6ZUJhc2lzIH0gPSBiYXNpc1RyYW5zQ29kZXI7XG4gICAgICAgICAgaW5pdGlhbGl6ZUJhc2lzKCk7XG4gICAgICAgICAgVGV4dHVyZS5fX0Jhc2lzRmlsZSA9IGJhc2lzVHJhbnNDb2Rlci5CYXNpc0ZpbGU7XG5cbiAgICAgICAgICB0aGlzLl9fc2V0QmFzaXNUZXh0dXJlKHVpbnQ4QXJyYXksIG9wdGlvbnMpO1xuICAgICAgICAgIHJlc29sdmUoKTtcbiAgICAgICAgfSk7XG4gICAgICB9KTtcbiAgICB9IGVsc2Uge1xuICAgICAgLy8gYWxyZWFkeSBkb3dubG9hZCBiYXNpc190cmFuc2NvZGVyLndhc20gb3Igbm90XG4gICAgICBpZiAoVGV4dHVyZS5fX0Jhc2lzRmlsZSkge1xuICAgICAgICB0aGlzLl9fc2V0QmFzaXNUZXh0dXJlKHVpbnQ4QXJyYXksIG9wdGlvbnMpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgVGV4dHVyZS5fX2Jhc2lzTG9hZFByb21pc2U/LnRoZW4oKCkgPT4ge1xuICAgICAgICAgIHRoaXMuX19zZXRCYXNpc1RleHR1cmUodWludDhBcnJheSwgb3B0aW9ucyk7XG4gICAgICAgIH0pO1xuICAgICAgfVxuICAgIH1cbiAgICBhd2FpdCBUZXh0dXJlLl9fYmFzaXNMb2FkUHJvbWlzZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbnRlcm5hbCBtZXRob2QgdG8gc2V0IHVwIGEgQmFzaXMgdGV4dHVyZSB3aXRoIHRoZSB0cmFuc2NvZGVyLlxuICAgKiBAcGFyYW0gdWludDhBcnJheSAtIFRoZSBCYXNpcyBVbml2ZXJzYWwgY29tcHJlc3NlZCBkYXRhXG4gICAqIEBwYXJhbSBvcHRpb25zIC0gVGV4dHVyZSBnZW5lcmF0aW9uIG9wdGlvbnMgd2l0aCBkZWZhdWx0c1xuICAgKi9cbiAgcHJpdmF0ZSBfX3NldEJhc2lzVGV4dHVyZShcbiAgICB1aW50OEFycmF5OiBVaW50OEFycmF5LFxuICAgIHtcbiAgICAgIF9sZXZlbCA9IDAsXG4gICAgICBfaW50ZXJuYWxGb3JtYXQgPSBUZXh0dXJlRm9ybWF0LlJHQkE4LFxuICAgICAgZm9ybWF0ID0gUGl4ZWxGb3JtYXQuUkdCQSxcbiAgICAgIHR5cGUgPSBDb21wb25lbnRUeXBlLlVuc2lnbmVkQnl0ZSBhcyBDb21wb25lbnRUeXBlRW51bSxcbiAgICAgIF9nZW5lcmF0ZU1pcG1hcCA9IHRydWUsXG4gICAgfSA9IHt9XG4gICk6IHZvaWQge1xuICAgIHRoaXMuX19zdGFydGVkVG9Mb2FkID0gdHJ1ZTtcblxuICAgIGNvbnN0IGJhc2lzRmlsZSA9IG5ldyBUZXh0dXJlLl9fQmFzaXNGaWxlISh1aW50OEFycmF5KTtcblxuICAgIGlmICghYmFzaXNGaWxlLnN0YXJ0VHJhbnNjb2RpbmcoKSkge1xuICAgICAgTG9nZ2VyLmRlZmF1bHQuZXJyb3IoJ2ZhaWxlZCB0byBzdGFydCB0cmFuc2NvZGluZy4nKTtcbiAgICAgIGJhc2lzRmlsZS5jbG9zZSgpO1xuICAgICAgYmFzaXNGaWxlLmRlbGV0ZSgpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS5jZ0FwaVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjb25zdCB0ZXh0dXJlID0gY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkuY3JlYXRlQ29tcHJlc3NlZFRleHR1cmVGcm9tQmFzaXMoYmFzaXNGaWxlLCB7XG4gICAgICBib3JkZXI6IDAsXG4gICAgICBmb3JtYXQsXG4gICAgICB0eXBlLFxuICAgIH0pO1xuXG4gICAgdGhpcy5fX3NldFRleHR1cmVSZXNvdXJjZVVpZCh0ZXh0dXJlLCB0aGlzLnVuaXF1ZU5hbWUpO1xuXG4gICAgdGhpcy5fX2lzVGV4dHVyZVJlYWR5ID0gdHJ1ZTtcblxuICAgIGJhc2lzRmlsZS5jbG9zZSgpO1xuICAgIGJhc2lzRmlsZS5kZWxldGUoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgYSB0ZXh0dXJlIGZyb20gS1RYMiBjb21wcmVzc2VkIGRhdGEuXG4gICAqIEtUWDIgaXMgYSBjb250YWluZXIgZm9ybWF0IGZvciBHUFUgdGV4dHVyZXMgdGhhdCBzdXBwb3J0cyB2YXJpb3VzIGNvbXByZXNzaW9uIGZvcm1hdHMuXG4gICAqXG4gICAqIEBwYXJhbSB1aW50OEFycmF5IC0gVGhlIEtUWDIgY29tcHJlc3NlZCBkYXRhXG4gICAqIEByZXR1cm5zIFByb21pc2UgdGhhdCByZXNvbHZlcyB3aGVuIHRleHR1cmUgaXMgcmVhZHlcbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHlwZXNjcmlwdFxuICAgKiBjb25zdCB0ZXh0dXJlID0gbmV3IFRleHR1cmUoKTtcbiAgICogY29uc3Qga3R4MkRhdGEgPSBuZXcgVWludDhBcnJheShrdHgyRmlsZUJ1ZmZlcik7XG4gICAqIGF3YWl0IHRleHR1cmUuZ2VuZXJhdGVUZXh0dXJlRnJvbUtUWDIoa3R4MkRhdGEpO1xuICAgKiBgYGBcbiAgICovXG4gIGFzeW5jIGdlbmVyYXRlVGV4dHVyZUZyb21LVFgyKHVpbnQ4QXJyYXk6IFVpbnQ4QXJyYXkpIHtcbiAgICB0aGlzLl9fc3RhcnRlZFRvTG9hZCA9IHRydWU7XG5cbiAgICAvLyBMb2FkZWQgb24gZGVtYW5kOiB0aGUgS1RYMiBsb2FkZXIgYnVuZGxlcyB0aGUgWnN0YW5kYXJkIGRlY29kZXIgYW5kIGt0eC1wYXJzZSwgd2hpY2ggYXBwbGljYXRpb25zXG4gICAgLy8gdGhhdCBkbyBub3QgdXNlIEtUWDIgdGV4dHVyZXMgc2hvdWxkIG5vdCBwYXkgZm9yLlxuICAgIGNvbnN0IHsgS1RYMlRleHR1cmVMb2FkZXIgfSA9IGF3YWl0IGltcG9ydCgnLi4vLi4vd2ViZ2wvdGV4dHVyZUxvYWRlci9LVFgyVGV4dHVyZUxvYWRlcicpO1xuICAgIGNvbnN0IHRyYW5zY29kZWREYXRhID0gYXdhaXQgS1RYMlRleHR1cmVMb2FkZXIuZ2V0SW5zdGFuY2UoKS50cmFuc2NvZGUodGhpcy5fX2VuZ2luZSwgdWludDhBcnJheSk7XG4gICAgdGhpcy5fX3dpZHRoID0gdHJhbnNjb2RlZERhdGEud2lkdGg7XG4gICAgdGhpcy5fX2hlaWdodCA9IHRyYW5zY29kZWREYXRhLmhlaWdodDtcbiAgICBhd2FpdCB0aGlzLmdlbmVyYXRlQ29tcHJlc3NlZFRleHR1cmVXaXRoTWlwbWFwRnJvbVR5cGVkQXJyYXkoXG4gICAgICB0cmFuc2NvZGVkRGF0YS5taXBtYXBEYXRhLFxuICAgICAgdHJhbnNjb2RlZERhdGEuY29tcHJlc3Npb25UZXh0dXJlVHlwZVxuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIGEgdGV4dHVyZSBmcm9tIGFuIEhUTUwgaW1hZ2UgZWxlbWVudC5cbiAgICpcbiAgICogQHBhcmFtIGltYWdlIC0gVGhlIEhUTUwgaW1hZ2UgZWxlbWVudCB0byBjcmVhdGUgdGV4dHVyZSBmcm9tXG4gICAqIEBwYXJhbSBvcHRpb25zIC0gQ29uZmlndXJhdGlvbiBvcHRpb25zIGZvciB0ZXh0dXJlIGdlbmVyYXRpb25cbiAgICogQHBhcmFtIG9wdGlvbnMubGV2ZWwgLSBNaXAgbGV2ZWwgKGRlZmF1bHQ6IDApXG4gICAqIEBwYXJhbSBvcHRpb25zLmludGVybmFsRm9ybWF0IC0gSW50ZXJuYWwgdGV4dHVyZSBmb3JtYXQgKGRlZmF1bHQ6IFJHQkE4KVxuICAgKiBAcGFyYW0gb3B0aW9ucy5mb3JtYXQgLSBQaXhlbCBmb3JtYXQgKGRlZmF1bHQ6IFJHQkEpXG4gICAqIEBwYXJhbSBvcHRpb25zLnR5cGUgLSBDb21wb25lbnQgdHlwZSAoZGVmYXVsdDogVW5zaWduZWRCeXRlKVxuICAgKiBAcGFyYW0gb3B0aW9ucy5nZW5lcmF0ZU1pcG1hcCAtIFdoZXRoZXIgdG8gZ2VuZXJhdGUgbWlwbWFwcyAoZGVmYXVsdDogdHJ1ZSlcbiAgICogQHJldHVybnMgUHJvbWlzZSB0aGF0IHJlc29sdmVzIHdoZW4gdGV4dHVyZSBpcyByZWFkeVxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIGNvbnN0IHRleHR1cmUgPSBuZXcgVGV4dHVyZSgpO1xuICAgKiBjb25zdCBpbWcgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnbXlJbWFnZScpIGFzIEhUTUxJbWFnZUVsZW1lbnQ7XG4gICAqIGF3YWl0IHRleHR1cmUuZ2VuZXJhdGVUZXh0dXJlRnJvbUltYWdlKGltZywgeyBnZW5lcmF0ZU1pcG1hcDogZmFsc2UgfSk7XG4gICAqIGBgYFxuICAgKi9cbiAgYXN5bmMgZ2VuZXJhdGVUZXh0dXJlRnJvbUltYWdlKFxuICAgIGltYWdlOiBIVE1MSW1hZ2VFbGVtZW50LFxuICAgIHtcbiAgICAgIGxldmVsID0gMCxcbiAgICAgIGludGVybmFsRm9ybWF0ID0gVGV4dHVyZUZvcm1hdC5SR0JBOCxcbiAgICAgIGZvcm1hdCA9IFBpeGVsRm9ybWF0LlJHQkEsXG4gICAgICB0eXBlID0gQ29tcG9uZW50VHlwZS5VbnNpZ25lZEJ5dGUsXG4gICAgICBnZW5lcmF0ZU1pcG1hcCA9IHRydWUsXG4gICAgfSA9IHt9XG4gICkge1xuICAgIHRoaXMuX19zdGFydGVkVG9Mb2FkID0gdHJ1ZTtcbiAgICBpZiAoIShpbWFnZSBpbnN0YW5jZW9mIEhUTUxJbWFnZUVsZW1lbnQpKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ1Vuc3VwcG9ydGVkIGltYWdlIHR5cGUuJyk7XG4gICAgfVxuXG4gICAgYXdhaXQgdGhpcy5fX2dlbmVyYXRlVGV4dHVyZUZyb21Mb2FkZWRJbWFnZShpbWFnZSwge1xuICAgICAgbGV2ZWwsXG4gICAgICBpbnRlcm5hbEZvcm1hdCxcbiAgICAgIGZvcm1hdCxcbiAgICAgIHR5cGUsXG4gICAgICBnZW5lcmF0ZU1pcG1hcCxcbiAgICB9KTtcbiAgICB0aGlzLl9fdXJpID0gaW1hZ2Uuc3JjO1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlcyBhIHRleHR1cmUgYnkgbG9hZGluZyBhbiBpbWFnZSBmcm9tIGEgVVJMLlxuICAgKiBTdXBwb3J0cyBib3RoIHJlZ3VsYXIgVVJMcyBhbmQgZGF0YSBVUklzLiBGb3IgZXh0ZXJuYWwgVVJMcywgQ09SUyBpcyBoYW5kbGVkIGF1dG9tYXRpY2FsbHkuXG4gICAqXG4gICAqIEBwYXJhbSBpbWFnZVVyaSAtIFRoZSBVUkwgb3IgZGF0YSBVUkkgb2YgdGhlIGltYWdlIHRvIGxvYWRcbiAgICogQHBhcmFtIG9wdGlvbnMgLSBDb25maWd1cmF0aW9uIG9wdGlvbnMgZm9yIHRleHR1cmUgZ2VuZXJhdGlvblxuICAgKiBAcGFyYW0gb3B0aW9ucy5sZXZlbCAtIE1pcCBsZXZlbCAoZGVmYXVsdDogMClcbiAgICogQHBhcmFtIG9wdGlvbnMuaW50ZXJuYWxGb3JtYXQgLSBJbnRlcm5hbCB0ZXh0dXJlIGZvcm1hdCAoZGVmYXVsdDogUkdCQTgpXG4gICAqIEBwYXJhbSBvcHRpb25zLmZvcm1hdCAtIFBpeGVsIGZvcm1hdCAoZGVmYXVsdDogUkdCQSlcbiAgICogQHBhcmFtIG9wdGlvbnMudHlwZSAtIENvbXBvbmVudCB0eXBlIChkZWZhdWx0OiBVbnNpZ25lZEJ5dGUpXG4gICAqIEBwYXJhbSBvcHRpb25zLmdlbmVyYXRlTWlwbWFwIC0gV2hldGhlciB0byBnZW5lcmF0ZSBtaXBtYXBzIChkZWZhdWx0OiB0cnVlKVxuICAgKiBAcmV0dXJucyBQcm9taXNlIHRoYXQgcmVzb2x2ZXMgd2hlbiB0ZXh0dXJlIGlzIGxvYWRlZCBhbmQgcmVhZHlcbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHlwZXNjcmlwdFxuICAgKiBjb25zdCB0ZXh0dXJlID0gbmV3IFRleHR1cmUoKTtcbiAgICogYXdhaXQgdGV4dHVyZS5nZW5lcmF0ZVRleHR1cmVGcm9tVXJsKCdodHRwczovL2V4YW1wbGUuY29tL2ltYWdlLmpwZycpO1xuICAgKiBgYGBcbiAgICovXG4gIGFzeW5jIGdlbmVyYXRlVGV4dHVyZUZyb21VcmwoXG4gICAgaW1hZ2VVcmk6IHN0cmluZyxcbiAgICB7XG4gICAgICBsZXZlbCA9IDAsXG4gICAgICBpbnRlcm5hbEZvcm1hdCA9IFRleHR1cmVGb3JtYXQuUkdCQTgsXG4gICAgICBmb3JtYXQgPSBQaXhlbEZvcm1hdC5SR0JBLFxuICAgICAgdHlwZSA9IENvbXBvbmVudFR5cGUuVW5zaWduZWRCeXRlLFxuICAgICAgZ2VuZXJhdGVNaXBtYXAgPSB0cnVlLFxuICAgIH0gPSB7fVxuICApIHtcbiAgICB0aGlzLl9fdXJpID0gaW1hZ2VVcmk7XG4gICAgdGhpcy5fX3N0YXJ0ZWRUb0xvYWQgPSB0cnVlO1xuICAgIHJldHVybiBuZXcgUHJvbWlzZSgocmVzb2x2ZSwgX3JlamVjdCkgPT4ge1xuICAgICAgdGhpcy5fX2ltZyA9IG5ldyBJbWFnZSgpO1xuICAgICAgaWYgKCFpbWFnZVVyaS5tYXRjaCgvXmRhdGE6LykpIHtcbiAgICAgICAgdGhpcy5fX2ltZy5jcm9zc09yaWdpbiA9ICdBbm9ueW1vdXMnO1xuICAgICAgfVxuICAgICAgdGhpcy5fX2ltZy5vbmxvYWQgPSAoKSA9PiB7XG4gICAgICAgIGNvbnN0IGltZyA9IHRoaXMuX19pbWchO1xuXG4gICAgICAgIChhc3luYyAoKSA9PiB7XG4gICAgICAgICAgaWYgKCEoaW1nIGluc3RhbmNlb2YgSFRNTEltYWdlRWxlbWVudCkpIHtcbiAgICAgICAgICAgIHRocm93IG5ldyBFcnJvcignVW5zdXBwb3J0ZWQgaW1hZ2UgdHlwZScpO1xuICAgICAgICAgIH1cbiAgICAgICAgICBhd2FpdCB0aGlzLl9fZ2VuZXJhdGVUZXh0dXJlRnJvbUxvYWRlZEltYWdlKGltZywge1xuICAgICAgICAgICAgbGV2ZWwsXG4gICAgICAgICAgICBpbnRlcm5hbEZvcm1hdCxcbiAgICAgICAgICAgIGZvcm1hdCxcbiAgICAgICAgICAgIHR5cGUsXG4gICAgICAgICAgICBnZW5lcmF0ZU1pcG1hcCxcbiAgICAgICAgICB9KTtcbiAgICAgICAgICByZXNvbHZlKCk7XG4gICAgICAgIH0pKCk7XG4gICAgICB9O1xuXG4gICAgICB0aGlzLl9faW1nLnNyYyA9IGltYWdlVXJpO1xuICAgIH0pIGFzIFByb21pc2U8dm9pZD47XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIGEgMXgxIHBpeGVsIHRleHR1cmUgd2l0aCBhIHNvbGlkIGNvbG9yLlxuICAgKiBVc2VmdWwgZm9yIGNyZWF0aW5nIHBsYWNlaG9sZGVyIHRleHR1cmVzIG9yIHNvbGlkIGNvbG9yIG1hdGVyaWFscy5cbiAgICpcbiAgICogQHBhcmFtIHJnYmFTdHIgLSBDU1MgY29sb3Igc3RyaW5nIGluIHJnYmEgZm9ybWF0IChkZWZhdWx0OiAncmdiYSgyNTUsMjU1LDI1NSwxKScpXG4gICAqIEByZXR1cm5zIFByb21pc2UgdGhhdCByZXNvbHZlcyB3aGVuIHRleHR1cmUgaXMgcmVhZHlcbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHlwZXNjcmlwdFxuICAgKiBjb25zdCB0ZXh0dXJlID0gbmV3IFRleHR1cmUoKTtcbiAgICogYXdhaXQgdGV4dHVyZS5nZW5lcmF0ZTF4MVRleHR1cmVGcm9tKCdyZ2JhKDI1NSwwLDAsMSknKTsgLy8gUmVkIHRleHR1cmVcbiAgICogYGBgXG4gICAqL1xuICBhc3luYyBnZW5lcmF0ZTF4MVRleHR1cmVGcm9tKHJnYmFTdHIgPSAncmdiYSgyNTUsMjU1LDI1NSwxKScpIHtcbiAgICBjb25zdCBjYW52YXMgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdjYW52YXMnKTtcbiAgICBjYW52YXMud2lkdGggPSAxO1xuICAgIGNhbnZhcy5oZWlnaHQgPSAxO1xuICAgIHRoaXMuX193aWR0aCA9IDE7XG4gICAgdGhpcy5fX2hlaWdodCA9IDE7XG4gICAgY29uc3QgY3R4ID0gY2FudmFzLmdldENvbnRleHQoJzJkJyk7XG4gICAgaWYgKGN0eCA9PSBudWxsKSB7XG4gICAgICBMb2dnZXIuZGVmYXVsdC5lcnJvcignRmFpbGVkIHRvIGdldCBjYW52YXMgY29udGV4dC4nKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY3R4LmZpbGxTdHlsZSA9IHJnYmFTdHI7XG4gICAgY3R4LmZpbGxSZWN0KDAsIDAsIDEsIDEpO1xuXG4gICAgY29uc3QgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLmNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGNvbnN0IHRleHR1cmVIYW5kbGUgPSBhd2FpdCBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeS5jcmVhdGVUZXh0dXJlRnJvbUltYWdlQml0bWFwRGF0YShjYW52YXMsIHtcbiAgICAgIGxldmVsOiAwLFxuICAgICAgaW50ZXJuYWxGb3JtYXQ6IFRleHR1cmVGb3JtYXQuUkdCQTgsXG4gICAgICB3aWR0aDogMSxcbiAgICAgIGhlaWdodDogMSxcbiAgICAgIGJvcmRlcjogMCxcbiAgICAgIGZvcm1hdDogUGl4ZWxGb3JtYXQuUkdCQSxcbiAgICAgIHR5cGU6IENvbXBvbmVudFR5cGUuVW5zaWduZWRCeXRlLFxuICAgICAgZ2VuZXJhdGVNaXBtYXA6IGZhbHNlLFxuICAgIH0pO1xuXG4gICAgdGhpcy5fX3NldFRleHR1cmVSZXNvdXJjZVVpZEFuZFZpZXcodGV4dHVyZUhhbmRsZSk7XG4gICAgdGhpcy5fX2lzVGV4dHVyZVJlYWR5ID0gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgYSBzaGVlbiBsb29rdXAgdGFibGUgdGV4dHVyZSBmcm9tIGVtYmVkZGVkIGRhdGEgVVJJLlxuICAgKiBUaGlzIGlzIHVzZWQgZm9yIHBoeXNpY2FsbHktYmFzZWQgcmVuZGVyaW5nIChQQlIpIHNoZWVuIGNhbGN1bGF0aW9ucy5cbiAgICogVGhlIFBCUiBtb2R1bGUgKHdoaWNoIGNvbnRhaW5zIHRoZSBpbWFnZSBkYXRhKSBpcyBsb2FkZWQgb24gZGVtYW5kIGFuZCBvbmx5IG9uY2UuXG4gICAqXG4gICAqIEByZXR1cm5zIFByb21pc2UgdGhhdCByZXNvbHZlcyB3aGVuIHRleHR1cmUgaXMgcmVhZHlcbiAgICovXG4gIGFzeW5jIGdlbmVyYXRlU2hlZW5MdXRUZXh0dXJlRnJvbURhdGFVcmkoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgaWYgKHRoaXMuX19pc1RleHR1cmVSZWFkeSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBpZiAodGhpcy5fX3NoZWVuTHV0TG9hZFByb21pc2UgPT0gbnVsbCkge1xuICAgICAgdGhpcy5fX3NoZWVuTHV0TG9hZFByb21pc2UgPSB0aGlzLl9fZ2VuZXJhdGVTaGVlbkx1dFRleHR1cmVGcm9tRGF0YVVyaSgpO1xuICAgIH1cbiAgICBhd2FpdCB0aGlzLl9fc2hlZW5MdXRMb2FkUHJvbWlzZTtcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgX19nZW5lcmF0ZVNoZWVuTHV0VGV4dHVyZUZyb21EYXRhVXJpKCk6IFByb21pc2U8dm9pZD4ge1xuICAgIGNvbnN0IG1vZHVsZU5hbWUgPSAncGJyJztcbiAgICBjb25zdCBtb2R1bGVNYW5hZ2VyID0gTW9kdWxlTWFuYWdlci5nZXRJbnN0YW5jZSgpO1xuICAgIGNvbnN0IHBick1vZHVsZSA9IChhd2FpdCBtb2R1bGVNYW5hZ2VyLmxvYWRNb2R1bGUobW9kdWxlTmFtZSkpIGFzIHsgc2hlZW5fRV9hbmRfREdUZXJtOiBzdHJpbmcgfTtcbiAgICBjb25zdCBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUuY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgaWYgKGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5ID09IG51bGwpIHtcbiAgICAgIExvZ2dlci5kZWZhdWx0LmVycm9yKCdGYWlsZWQgdG8gZ2V0IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LicpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCB0ZXh0dXJlSGFuZGxlID0gYXdhaXQgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkuY3JlYXRlVGV4dHVyZUZyb21EYXRhVXJpKHBick1vZHVsZS5zaGVlbl9FX2FuZF9ER1Rlcm0sIHtcbiAgICAgIGxldmVsOiAwLFxuICAgICAgaW50ZXJuYWxGb3JtYXQ6IFRleHR1cmVGb3JtYXQuUkdCQTgsXG4gICAgICBib3JkZXI6IDAsXG4gICAgICBmb3JtYXQ6IFBpeGVsRm9ybWF0LlJHQkEsXG4gICAgICB0eXBlOiBDb21wb25lbnRUeXBlLlVuc2lnbmVkQnl0ZSxcbiAgICAgIGdlbmVyYXRlTWlwbWFwOiBmYWxzZSxcbiAgICB9KTtcbiAgICB0aGlzLl9fc2V0VGV4dHVyZVJlc291cmNlVWlkQW5kVmlldyh0ZXh0dXJlSGFuZGxlKTtcbiAgICB0aGlzLl9faXNUZXh0dXJlUmVhZHkgPSB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIEFsbG9jYXRlcyBhbiBlbXB0eSB0ZXh0dXJlIHdpdGggc3BlY2lmaWVkIGRpbWVuc2lvbnMgYW5kIGZvcm1hdC5cbiAgICogVGhlIHRleHR1cmUgY2FuIGJlIGZpbGxlZCB3aXRoIGRhdGEgbGF0ZXIgdXNpbmcgbG9hZEltYWdlVG9NaXBMZXZlbC5cbiAgICpcbiAgICogQHBhcmFtIGRlc2MgLSBUZXh0dXJlIGFsbG9jYXRpb24gZGVzY3JpcHRvclxuICAgKiBAcGFyYW0gZGVzYy5taXBMZXZlbENvdW50IC0gTnVtYmVyIG9mIG1pcCBsZXZlbHMgKGF1dG8tY2FsY3VsYXRlZCBpZiBub3QgcHJvdmlkZWQpXG4gICAqIEBwYXJhbSBkZXNjLndpZHRoIC0gVGV4dHVyZSB3aWR0aCBpbiBwaXhlbHNcbiAgICogQHBhcmFtIGRlc2MuaGVpZ2h0IC0gVGV4dHVyZSBoZWlnaHQgaW4gcGl4ZWxzXG4gICAqIEBwYXJhbSBkZXNjLmZvcm1hdCAtIFRleHR1cmUgZm9ybWF0XG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIGBgYHR5cGVzY3JpcHRcbiAgICogY29uc3QgdGV4dHVyZSA9IG5ldyBUZXh0dXJlKCk7XG4gICAqIHRleHR1cmUuYWxsb2NhdGUoe1xuICAgKiAgIHdpZHRoOiA1MTIsXG4gICAqICAgaGVpZ2h0OiA1MTIsXG4gICAqICAgZm9ybWF0OiBUZXh0dXJlRm9ybWF0LlJHQkE4XG4gICAqIH0pO1xuICAgKiBgYGBcbiAgICovXG4gIGFsbG9jYXRlKGRlc2M6IHsgbWlwTGV2ZWxDb3VudD86IENvdW50OyB3aWR0aDogbnVtYmVyOyBoZWlnaHQ6IG51bWJlcjsgZm9ybWF0OiBUZXh0dXJlRm9ybWF0RW51bSB9KSB7XG4gICAgY29uc3QgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLmNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5O1xuXG4gICAgZGVzYy5taXBMZXZlbENvdW50ID0gZGVzYy5taXBMZXZlbENvdW50ID8/IE1hdGhVdGlsLmdldE1pcExldmVsQ291bnQoZGVzYy53aWR0aCwgZGVzYy5oZWlnaHQpO1xuXG4gICAgY29uc3QgdGV4dHVyZSA9IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5LmFsbG9jYXRlVGV4dHVyZSh7XG4gICAgICBtaXBMZXZlbENvdW50OiBkZXNjLm1pcExldmVsQ291bnQsXG4gICAgICB3aWR0aDogZGVzYy53aWR0aCxcbiAgICAgIGhlaWdodDogZGVzYy5oZWlnaHQsXG4gICAgICBmb3JtYXQ6IGRlc2MuZm9ybWF0LFxuICAgIH0pO1xuXG4gICAgdGhpcy5fX3NldFRleHR1cmVSZXNvdXJjZVVpZEFuZFZpZXcodGV4dHVyZSk7XG4gICAgdGhpcy5fX3dpZHRoID0gZGVzYy53aWR0aDtcbiAgICB0aGlzLl9faGVpZ2h0ID0gZGVzYy5oZWlnaHQ7XG4gICAgdGhpcy5fX21pcExldmVsQ291bnQgPSBkZXNjLm1pcExldmVsQ291bnQ7XG4gICAgdGhpcy5fX2ludGVybmFsRm9ybWF0ID0gZGVzYy5mb3JtYXQ7XG4gIH1cblxuICAvKipcbiAgICogTG9hZHMgaW1hZ2UgZGF0YSB0byBhIHNwZWNpZmljIG1pcCBsZXZlbCBvZiBhbiBhbGxvY2F0ZWQgdGV4dHVyZS5cbiAgICogVGhlIHRleHR1cmUgbXVzdCBiZSBhbGxvY2F0ZWQgZmlyc3QgdXNpbmcgdGhlIGFsbG9jYXRlIG1ldGhvZC5cbiAgICpcbiAgICogQHBhcmFtIGRlc2MgLSBEZXNjcmlwdG9yIGNvbnRhaW5pbmcgaW1hZ2UgZGF0YSBhbmQgdGFyZ2V0IGxvY2F0aW9uXG4gICAqIEByZXR1cm5zIFByb21pc2UgdGhhdCByZXNvbHZlcyB3aGVuIGRhdGEgaXMgbG9hZGVkXG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIGBgYHR5cGVzY3JpcHRcbiAgICogYXdhaXQgdGV4dHVyZS5sb2FkSW1hZ2VUb01pcExldmVsKHtcbiAgICogICBtaXBMZXZlbDogMCxcbiAgICogICB4T2Zmc2V0OiAwLFxuICAgKiAgIHlPZmZzZXQ6IDAsXG4gICAqICAgd2lkdGg6IDI1NixcbiAgICogICBoZWlnaHQ6IDI1NixcbiAgICogICBkYXRhOiBpbWFnZURhdGEsXG4gICAqICAgcm93U2l6ZUJ5UGl4ZWw6IDI1NixcbiAgICogICB0eXBlOiBDb21wb25lbnRUeXBlLlVuc2lnbmVkQnl0ZVxuICAgKiB9KTtcbiAgICogYGBgXG4gICAqL1xuICBhc3luYyBsb2FkSW1hZ2VUb01pcExldmVsKGRlc2M6IExvYWRJbWFnZVRvTWlwTGV2ZWxEZXNjcmlwdG9yKSB7XG4gICAgY29uc3Qgd2ViR0xSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLmNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5O1xuXG4gICAgYXdhaXQgd2ViR0xSZXNvdXJjZVJlcG9zaXRvcnkubG9hZEltYWdlVG9NaXBMZXZlbE9mVGV4dHVyZTJEKHtcbiAgICAgIG1pcExldmVsOiBkZXNjLm1pcExldmVsLFxuICAgICAgdGV4dHVyZVVpZDogdGhpcy5fdGV4dHVyZVJlc291cmNlVWlkLFxuICAgICAgZm9ybWF0OiB0aGlzLl9faW50ZXJuYWxGb3JtYXQsXG4gICAgICB0eXBlOiBkZXNjLnR5cGUsXG4gICAgICB4T2Zmc2V0OiBkZXNjLnhPZmZzZXQsXG4gICAgICB5T2Zmc2V0OiBkZXNjLnlPZmZzZXQsXG4gICAgICB3aWR0aDogZGVzYy53aWR0aCxcbiAgICAgIGhlaWdodDogZGVzYy5oZWlnaHQsXG4gICAgICByb3dTaXplQnlQaXhlbDogZGVzYy5yb3dTaXplQnlQaXhlbCxcbiAgICAgIGRhdGE6IGRlc2MuZGF0YSxcbiAgICB9KTtcblxuICAgIGlmIChkZXNjLm1pcExldmVsID09PSAwKSB7XG4gICAgICB0aGlzLl9faXNUZXh0dXJlUmVhZHkgPSB0cnVlO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgYSBjb21wcmVzc2VkIHRleHR1cmUgZnJvbSByYXcgdHlwZWQgYXJyYXkgZGF0YS5cbiAgICpcbiAgICogQHBhcmFtIHR5cGVkQXJyYXkgLSBUaGUgY29tcHJlc3NlZCB0ZXh0dXJlIGRhdGFcbiAgICogQHBhcmFtIHdpZHRoIC0gVGV4dHVyZSB3aWR0aCBpbiBwaXhlbHNcbiAgICogQHBhcmFtIGhlaWdodCAtIFRleHR1cmUgaGVpZ2h0IGluIHBpeGVsc1xuICAgKiBAcGFyYW0gY29tcHJlc3Npb25UZXh0dXJlVHlwZSAtIFR5cGUgb2YgY29tcHJlc3Npb24gdXNlZFxuICAgKiBAcmV0dXJucyBQcm9taXNlIHRoYXQgcmVzb2x2ZXMgd2hlbiB0ZXh0dXJlIGlzIHJlYWR5XG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIGBgYHR5cGVzY3JpcHRcbiAgICogY29uc3QgdGV4dHVyZSA9IG5ldyBUZXh0dXJlKCk7XG4gICAqIGF3YWl0IHRleHR1cmUuZ2VuZXJhdGVDb21wcmVzc2VkVGV4dHVyZUZyb21UeXBlZEFycmF5KFxuICAgKiAgIGNvbXByZXNzZWREYXRhLFxuICAgKiAgIDUxMixcbiAgICogICA1MTIsXG4gICAqICAgQ29tcHJlc3Npb25UZXh0dXJlVHlwZS5TM1RDX0RYVDFcbiAgICogKTtcbiAgICogYGBgXG4gICAqL1xuICBhc3luYyBnZW5lcmF0ZUNvbXByZXNzZWRUZXh0dXJlRnJvbVR5cGVkQXJyYXkoXG4gICAgdHlwZWRBcnJheTogVHlwZWRBcnJheSxcbiAgICB3aWR0aDogbnVtYmVyLFxuICAgIGhlaWdodDogbnVtYmVyLFxuICAgIGNvbXByZXNzaW9uVGV4dHVyZVR5cGU6IENvbXByZXNzaW9uVGV4dHVyZVR5cGVFbnVtXG4gICkge1xuICAgIHRoaXMuX193aWR0aCA9IHdpZHRoO1xuICAgIHRoaXMuX19oZWlnaHQgPSBoZWlnaHQ7XG5cbiAgICBjb25zdCB0ZXh0dXJlRGF0YSA9IHtcbiAgICAgIGxldmVsOiAwLFxuICAgICAgd2lkdGgsXG4gICAgICBoZWlnaHQsXG4gICAgICBidWZmZXI6IHR5cGVkQXJyYXksXG4gICAgfSBhcyBUZXh0dXJlRGF0YTtcblxuICAgIGNvbnN0IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS5jZ0FwaVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjb25zdCB0ZXh0dXJlSGFuZGxlID0gYXdhaXQgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkuY3JlYXRlQ29tcHJlc3NlZFRleHR1cmUoW3RleHR1cmVEYXRhXSwgY29tcHJlc3Npb25UZXh0dXJlVHlwZSk7XG5cbiAgICB0aGlzLl9fc2V0VGV4dHVyZVJlc291cmNlVWlkQW5kVmlldyh0ZXh0dXJlSGFuZGxlKTtcbiAgICB0aGlzLl9faXNUZXh0dXJlUmVhZHkgPSB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlcyBhIGNvbXByZXNzZWQgdGV4dHVyZSB3aXRoIG1pcG1hcHMgZnJvbSBhbiBhcnJheSBvZiB0ZXh0dXJlIGRhdGEuXG4gICAqIEVhY2ggVGV4dHVyZURhdGEgb2JqZWN0IHJlcHJlc2VudHMgYSBkaWZmZXJlbnQgbWlwIGxldmVsLlxuICAgKlxuICAgKiBAcGFyYW0gdGV4dHVyZURhdGFBcnJheSAtIEFycmF5IG9mIHRleHR1cmUgZGF0YSBmb3IgZGlmZmVyZW50IG1pcCBsZXZlbHNcbiAgICogQHBhcmFtIGNvbXByZXNzaW9uVGV4dHVyZVR5cGUgLSBUeXBlIG9mIGNvbXByZXNzaW9uIHVzZWRcbiAgICogQHJldHVybnMgUHJvbWlzZSB0aGF0IHJlc29sdmVzIHdoZW4gdGV4dHVyZSBpcyByZWFkeVxuICAgKiBAdGhyb3dzIEVycm9yIGlmIGxldmVsIDAgdGV4dHVyZSBkYXRhIGlzIG5vdCBmb3VuZFxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIGNvbnN0IHRleHR1cmUgPSBuZXcgVGV4dHVyZSgpO1xuICAgKiBjb25zdCBtaXBtYXBEYXRhID0gW1xuICAgKiAgIHsgbGV2ZWw6IDAsIHdpZHRoOiA1MTIsIGhlaWdodDogNTEyLCBidWZmZXI6IGxldmVsMERhdGEgfSxcbiAgICogICB7IGxldmVsOiAxLCB3aWR0aDogMjU2LCBoZWlnaHQ6IDI1NiwgYnVmZmVyOiBsZXZlbDFEYXRhIH0sXG4gICAqICAgLy8gLi4uIG1vcmUgbGV2ZWxzXG4gICAqIF07XG4gICAqIGF3YWl0IHRleHR1cmUuZ2VuZXJhdGVDb21wcmVzc2VkVGV4dHVyZVdpdGhNaXBtYXBGcm9tVHlwZWRBcnJheShcbiAgICogICBtaXBtYXBEYXRhLFxuICAgKiAgIENvbXByZXNzaW9uVGV4dHVyZVR5cGUuUzNUQ19EWFQxXG4gICAqICk7XG4gICAqIGBgYFxuICAgKi9cbiAgYXN5bmMgZ2VuZXJhdGVDb21wcmVzc2VkVGV4dHVyZVdpdGhNaXBtYXBGcm9tVHlwZWRBcnJheShcbiAgICB0ZXh0dXJlRGF0YUFycmF5OiBUZXh0dXJlRGF0YVtdLFxuICAgIGNvbXByZXNzaW9uVGV4dHVyZVR5cGU6IENvbXByZXNzaW9uVGV4dHVyZVR5cGVFbnVtXG4gICkge1xuICAgIGNvbnN0IG9yaWdpbmFsVGV4dHVyZURhdGEgPSB0ZXh0dXJlRGF0YUFycmF5LmZpbmQodGV4dHVyZURhdGEgPT4gdGV4dHVyZURhdGEubGV2ZWwgPT09IDApO1xuICAgIGlmIChvcmlnaW5hbFRleHR1cmVEYXRhID09IG51bGwpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcigndGV4dHVyZSBkYXRhIHdpdGggbGV2ZWwgMCBpcyBub3QgZm91bmQnKTtcbiAgICB9XG5cbiAgICB0aGlzLl9fd2lkdGggPSBvcmlnaW5hbFRleHR1cmVEYXRhLndpZHRoO1xuICAgIHRoaXMuX19oZWlnaHQgPSBvcmlnaW5hbFRleHR1cmVEYXRhLmhlaWdodDtcblxuICAgIGNvbnN0IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS5jZ0FwaVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjb25zdCB0ZXh0dXJlSGFuZGxlID0gYXdhaXQgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkuY3JlYXRlQ29tcHJlc3NlZFRleHR1cmUoXG4gICAgICB0ZXh0dXJlRGF0YUFycmF5LFxuICAgICAgY29tcHJlc3Npb25UZXh0dXJlVHlwZVxuICAgICk7XG5cbiAgICB0aGlzLl9fc2V0VGV4dHVyZVJlc291cmNlVWlkQW5kVmlldyh0ZXh0dXJlSGFuZGxlKTtcbiAgICB0aGlzLl9faXNUZXh0dXJlUmVhZHkgPSB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlcyBtaXBtYXBzIGZvciB0aGUgdGV4dHVyZSBhdXRvbWF0aWNhbGx5LlxuICAgKiBUaGUgdGV4dHVyZSBtdXN0IGFscmVhZHkgYmUgbG9hZGVkIGFuZCByZWFkeSBiZWZvcmUgY2FsbGluZyB0aGlzIG1ldGhvZC5cbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHlwZXNjcmlwdFxuICAgKiBjb25zdCB0ZXh0dXJlID0gbmV3IFRleHR1cmUoKTtcbiAgICogYXdhaXQgdGV4dHVyZS5nZW5lcmF0ZVRleHR1cmVGcm9tVXJsKCdpbWFnZS5qcGcnLCB7IGdlbmVyYXRlTWlwbWFwOiBmYWxzZSB9KTtcbiAgICogdGV4dHVyZS5nZW5lcmF0ZU1pcG1hcHMoKTsgLy8gR2VuZXJhdGUgbWlwbWFwcyBtYW51YWxseVxuICAgKiBgYGBcbiAgICovXG4gIGdlbmVyYXRlTWlwbWFwcygpIHtcbiAgICBjb25zdCBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUuY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkuZ2VuZXJhdGVNaXBtYXBzMmQodGhpcy5fdGV4dHVyZVJlc291cmNlVWlkLCB0aGlzLl9fd2lkdGgsIHRoaXMuX19oZWlnaHQpO1xuICB9XG5cbiAgLyoqXG4gICAqIEltcG9ydHMgYW4gZXhpc3RpbmcgV2ViR0wgdGV4dHVyZSBkaXJlY3RseSB3aXRob3V0IGNvcHlpbmcgZGF0YS5cbiAgICogVGhpcyBpcyB1c2VmdWwgZm9yIGludGVncmF0aW5nIHdpdGggZXh0ZXJuYWwgV2ViR0wgY29kZSBvciBsaWJyYXJpZXMuXG4gICAqXG4gICAqIEBwYXJhbSB3ZWJHTFRleHR1cmUgLSBUaGUgV2ViR0wgdGV4dHVyZSBvYmplY3QgdG8gaW1wb3J0XG4gICAqIEBwYXJhbSB3aWR0aCAtIFRleHR1cmUgd2lkdGggaW4gcGl4ZWxzIChkZWZhdWx0OiAwKVxuICAgKiBAcGFyYW0gaGVpZ2h0IC0gVGV4dHVyZSBoZWlnaHQgaW4gcGl4ZWxzIChkZWZhdWx0OiAwKVxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIGNvbnN0IHRleHR1cmUgPSBuZXcgVGV4dHVyZSgpO1xuICAgKiBjb25zdCB3ZWJnbFRleHR1cmUgPSBnbC5jcmVhdGVUZXh0dXJlKCk7XG4gICAqIC8vIC4uLiBzZXQgdXAgd2ViZ2xUZXh0dXJlXG4gICAqIHRleHR1cmUuaW1wb3J0V2ViR0xUZXh0dXJlRGlyZWN0bHkod2ViZ2xUZXh0dXJlLCA1MTIsIDUxMik7XG4gICAqIGBgYFxuICAgKi9cbiAgaW1wb3J0V2ViR0xUZXh0dXJlRGlyZWN0bHkod2ViR0xUZXh0dXJlOiBXZWJHTFRleHR1cmUsIHdpZHRoID0gMCwgaGVpZ2h0ID0gMCkge1xuICAgIHRoaXMuX193aWR0aCA9IHdpZHRoO1xuICAgIHRoaXMuX19oZWlnaHQgPSBoZWlnaHQ7XG4gICAgY29uc3Qgd2ViR0xSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGNvbnN0IHRleHR1cmUgPSB3ZWJHTFJlc291cmNlUmVwb3NpdG9yeS5zZXRXZWJHTFRleHR1cmVEaXJlY3RseSh3ZWJHTFRleHR1cmUpO1xuICAgIHRoaXMuX19zZXRUZXh0dXJlUmVzb3VyY2VVaWQodGV4dHVyZSwgdGhpcy51bmlxdWVOYW1lKTtcbiAgICB0aGlzLl9fc3RhcnRlZFRvTG9hZCA9IHRydWU7XG4gICAgdGhpcy5fX2lzVGV4dHVyZVJlYWR5ID0gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZXN0cm95cyB0aGUgM0QgQVBJIHJlc291cmNlcyBhc3NvY2lhdGVkIHdpdGggdGhpcyB0ZXh0dXJlLlxuICAgKiBUaGlzIHJlbGVhc2VzIEdQVSBtZW1vcnkgYW5kIGludmFsaWRhdGVzIHRoZSB0ZXh0dXJlLlxuICAgKlxuICAgKiBAcmV0dXJucyBBbHdheXMgcmV0dXJucyB0cnVlXG4gICAqL1xuICBkZXN0cm95M0RBUElSZXNvdXJjZXMoKSB7XG4gICAgVGV4dHVyZS5fX2RlbGV0ZUludGVybmFsVGV4dHVyZSh0aGlzLl9fZW5naW5lLCB0aGlzLl90ZXh0dXJlUmVzb3VyY2VVaWQpO1xuICAgIHRoaXMuX3RleHR1cmVSZXNvdXJjZVVpZCA9IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkO1xuICAgIHRoaXMuX3NhbXBsZXJSZXNvdXJjZVVpZCA9IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkO1xuICAgIGlmICh0aGlzLl9yZWNvbW1lbmRlZFRleHR1cmVTYW1wbGVyKSB7XG4gICAgICB0aGlzLl9yZWNvbW1lbmRlZFRleHR1cmVTYW1wbGVyLmRlc3Ryb3koKTtcbiAgICB9XG4gICAgdGhpcy5fX2lzVGV4dHVyZVJlYWR5ID0gZmFsc2U7XG4gICAgdGhpcy5fX3N0YXJ0ZWRUb0xvYWQgPSBmYWxzZTtcblxuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIEludGVybmFsIG1ldGhvZCB0byBkZWxldGUgYSB0ZXh0dXJlIHJlc291cmNlIGZyb20gdGhlIGdyYXBoaWNzIEFQSS5cbiAgICogQHBhcmFtIHRleHR1cmVSZXNvdXJjZVVpZCAtIFRoZSB0ZXh0dXJlIHJlc291cmNlIGhhbmRsZSB0byBkZWxldGVcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZGVsZXRlSW50ZXJuYWxUZXh0dXJlKGVuZ2luZTogRW5naW5lLCB0ZXh0dXJlUmVzb3VyY2VVaWQ6IENHQVBJUmVzb3VyY2VIYW5kbGUpIHtcbiAgICBjb25zdCBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSA9IGVuZ2luZS5jZ0FwaVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeS5kZWxldGVUZXh0dXJlKHRleHR1cmVSZXNvdXJjZVVpZCk7XG4gIH1cblxuICAvKipcbiAgICogU3ltYm9sLmRpc3Bvc2UgaW1wbGVtZW50YXRpb24gZm9yIGF1dG9tYXRpYyByZXNvdXJjZSBjbGVhbnVwLlxuICAgKiBDYWxsZWQgYXV0b21hdGljYWxseSB3aGVuIHVzaW5nICd1c2luZycgZGVjbGFyYXRpb25zIGluIFR5cGVTY3JpcHQgNS4yKy5cbiAgICovXG4gIFtTeW1ib2wuZGlzcG9zZV0oKSB7XG4gICAgTG9nZ2VyLmRlZmF1bHQuZGVidWcoJ1tTeW1ib2wuZGlzcG9zZV0gaXMgY2FsbGVkJyk7XG4gICAgdGhpcy5kZXN0cm95KCk7XG4gIH1cblxuICAvKipcbiAgICogRGVzdHJveXMgdGhlIHRleHR1cmUgYW5kIHJlbGVhc2VzIGFsbCBhc3NvY2lhdGVkIHJlc291cmNlcy5cbiAgICogVGhpcyBpbmNsdWRlcyBHUFUgbWVtb3J5LCBmaW5hbGl6YXRpb24gcmVnaXN0cnkgZW50cmllcywgYW5kIG90aGVyIGNsZWFudXAuXG4gICAqIEFmdGVyIGNhbGxpbmcgdGhpcyBtZXRob2QsIHRoZSB0ZXh0dXJlIHNob3VsZCBub3QgYmUgdXNlZC5cbiAgICovXG4gIGRlc3Ryb3koKSB7XG4gICAgdGhpcy5kZXN0cm95M0RBUElSZXNvdXJjZXMoKTtcbiAgICB0aGlzLnVucmVnaXN0ZXIoKTtcbiAgICBUZXh0dXJlLm1hbmFnZWRSZWdpc3RyeS51bnJlZ2lzdGVyKHRoaXMpO1xuICB9XG5cbiAgLyoqXG4gICAqIFN0YXRpYyBmYWN0b3J5IG1ldGhvZCB0byBjcmVhdGUgYW5kIGxvYWQgYSB0ZXh0dXJlIGZyb20gYSBVUkwuXG4gICAqIFRoaXMgaXMgYSBjb252ZW5pZW5jZSBtZXRob2QgdGhhdCBjb21iaW5lcyB0ZXh0dXJlIGNyZWF0aW9uIGFuZCBsb2FkaW5nLlxuICAgKlxuICAgKiBAcGFyYW0gdXJpIC0gVGhlIFVSTCBvciBkYXRhIFVSSSBvZiB0aGUgaW1hZ2UgdG8gbG9hZFxuICAgKiBAcGFyYW0gb3B0aW9ucyAtIENvbmZpZ3VyYXRpb24gb3B0aW9ucyBmb3IgdGV4dHVyZSBnZW5lcmF0aW9uXG4gICAqIEBwYXJhbSBvcHRpb25zLmxldmVsIC0gTWlwIGxldmVsIChkZWZhdWx0OiAwKVxuICAgKiBAcGFyYW0gb3B0aW9ucy5pbnRlcm5hbEZvcm1hdCAtIEludGVybmFsIHRleHR1cmUgZm9ybWF0IChkZWZhdWx0OiBSR0JBOClcbiAgICogQHBhcmFtIG9wdGlvbnMuZm9ybWF0IC0gUGl4ZWwgZm9ybWF0IChkZWZhdWx0OiBSR0JBKVxuICAgKiBAcGFyYW0gb3B0aW9ucy50eXBlIC0gQ29tcG9uZW50IHR5cGUgKGRlZmF1bHQ6IFVuc2lnbmVkQnl0ZSlcbiAgICogQHBhcmFtIG9wdGlvbnMuZ2VuZXJhdGVNaXBtYXAgLSBXaGV0aGVyIHRvIGdlbmVyYXRlIG1pcG1hcHMgKGRlZmF1bHQ6IHRydWUpXG4gICAqIEByZXR1cm5zIFByb21pc2UgdGhhdCByZXNvbHZlcyB0byB0aGUgbG9hZGVkIHRleHR1cmVcbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHlwZXNjcmlwdFxuICAgKiBjb25zdCB0ZXh0dXJlID0gYXdhaXQgVGV4dHVyZS5sb2FkRnJvbVVybCgnaHR0cHM6Ly9leGFtcGxlLmNvbS9pbWFnZS5qcGcnLCB7XG4gICAqICAgZ2VuZXJhdGVNaXBtYXA6IGZhbHNlLFxuICAgKiAgIGZvcm1hdDogUGl4ZWxGb3JtYXQuUkdCXG4gICAqIH0pO1xuICAgKiBgYGBcbiAgICovXG4gIHN0YXRpYyBhc3luYyBsb2FkRnJvbVVybChcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICB1cmk6IHN0cmluZyxcbiAgICB7XG4gICAgICBsZXZlbCA9IDAsXG4gICAgICBpbnRlcm5hbEZvcm1hdCA9IFRleHR1cmVGb3JtYXQuUkdCQTgsXG4gICAgICBmb3JtYXQgPSBQaXhlbEZvcm1hdC5SR0JBLFxuICAgICAgdHlwZSA9IENvbXBvbmVudFR5cGUuVW5zaWduZWRCeXRlLFxuICAgICAgZ2VuZXJhdGVNaXBtYXAgPSB0cnVlLFxuICAgIH0gPSB7fVxuICApIHtcbiAgICBjb25zdCB0ZXh0dXJlID0gbmV3IFRleHR1cmUoZW5naW5lKTtcbiAgICBhd2FpdCB0ZXh0dXJlLmdlbmVyYXRlVGV4dHVyZUZyb21VcmwodXJpLCB7XG4gICAgICBsZXZlbCxcbiAgICAgIGludGVybmFsRm9ybWF0LFxuICAgICAgZm9ybWF0LFxuICAgICAgdHlwZSxcbiAgICAgIGdlbmVyYXRlTWlwbWFwLFxuICAgIH0pO1xuICAgIHJldHVybiB0ZXh0dXJlO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBR0EsU0FBUyxxQkFBcUI7QUFFOUIsU0FBUyxtQkFBeUM7QUFDbEQsU0FBUyxxQkFBNkM7QUFFdEQsU0FBUyxnQkFBZ0I7QUFDekIsU0FBUyxnQkFBZ0I7QUFDekIsU0FBUyxjQUFjO0FBRXZCLFNBQVMsK0JBQStCO0FBRXhDLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsdUJBQXVCO0FBMER6QixJQUFNLFdBQU4sTUFBTSxpQkFBZ0IsZ0JBQXNDO0FBQUEsRUFBNUQ7QUFBQTtBQUVMO0FBQUEsU0FBTyx5QkFBeUI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQThCeEJBLEdBQXdCLG9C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LFNBQU8sUUFBUTtBQUFBLElBQ2IsNEJBQTRCLE9BQU8sVUFBVTtBQUFBLEVBQy9DO0FBQ0EsV0FBUVUsR0FBd0IsT0FBTyxRQUFRLE9BQU8sa0JBQWtCO0FBQzFFLENBQUM7QUF6QkUsSUFBTSxVQUFOOyIsCiAgIm5hbWVzIjogWyJfX3NldFRleHR1cmVSZXNvdXJjZVVpZCIsICJfX2VuZ2luZSIsICJfX3NldFRleHR1cmVSZXNvdXJjZVVpZEFuZFZpZXciLCAiX19nZW5lcmF0ZVRleHR1cmVGcm9tTG9hZGVkSW1hZ2UiLCAiX19odG1sSW1hZ2VFbGVtZW50IiwgIl9faGFzVHJhbnNwYXJlbnRQaXhlbHMiLCAiX193aWR0aCIsICJfX2hlaWdodCIsICJfX2lzVGV4dHVyZVJlYWR5IiwgIl9fc3RhcnRlZFRvTG9hZCIsICJfX2xvYWRlZEJhc2lzRnVuYyIsICJfX2Jhc2lzTG9hZFByb21pc2UiLCAiX19CYXNpc0ZpbGUiLCAiX19zZXRCYXNpc1RleHR1cmUiLCAiX191cmkiLCAiX19pbWciLCAiX19zaGVlbkx1dExvYWRQcm9taXNlIiwgIl9fZ2VuZXJhdGVTaGVlbkx1dFRleHR1cmVGcm9tRGF0YVVyaSIsICJfX21pcExldmVsQ291bnQiLCAiX19pbnRlcm5hbEZvcm1hdCIsICJfX2RlbGV0ZUludGVybmFsVGV4dHVyZSJdCn0K
