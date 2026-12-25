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
function isSrgbCompressionTextureType(type) {
  return type.str.includes("SRGB");
}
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
   * @param isSrgbFormat - Whether the texture is stored in an sRGB format (see `isSrgbFormat`)
   */
  MC(textureResourceUid, uniqueName, isSrgbFormat = false) {
    this._textureResourceUid = textureResourceUid;
    _Texture.managedRegistry.register(this, { textureResourceUid, engine: this.c, uniqueName }, this);
    this._setIsSrgbFormat(isSrgbFormat);
  }
  /**
   * Sets the texture resource UID and creates the sampling view of the texture.
   * @param textureResourceUid - The texture resource handle from the graphics API
   * @param isSrgbFormat - Whether the texture is stored in an sRGB format (see `isSrgbFormat`)
   */
  YC(textureResourceUid, isSrgbFormat = false) {
    this._textureViewResourceUid = this.c.cgApiResourceRepository.createTextureView2d(textureResourceUid);
    this.MC(textureResourceUid, this.uniqueName, isSrgbFormat);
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
  async cD(img, {
    level = 0,
    internalFormat = TextureFormat.RGBA8,
    format = PixelFormat.RGBA,
    type = ComponentType.UnsignedByte,
    generateMipmap = true
  } = {}) {
    this.vC = img;
    if (this.autoDetectTransparency) {
      this.EC = DataUtil.detectTransparentPixelExistence(img);
    }
    this.em = img.width;
    this._y = img.height;
    const resolvedInternalFormat = this.colorSpace === "srgb" && internalFormat === TextureFormat.RGBA8 ? TextureFormat.SRGB8_ALPHA8 : internalFormat;
    const isSrgbFormat = resolvedInternalFormat === TextureFormat.SRGB8_ALPHA8;
    const cgApiResourceRepository = this.c.cgApiResourceRepository;
    const texture = await cgApiResourceRepository.createTextureFromHTMLImageElement(img, {
      level,
      internalFormat: resolvedInternalFormat,
      width: this.em,
      height: this._y,
      border: 0,
      format,
      type,
      generateMipmap
    });
    this.YC(texture, isSrgbFormat);
    this.BC = true;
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
    this.GC = true;
    if (typeof BASIS === "undefined") {
      Logger.default.error("Failed to call BASIS() function. Please check to import basis_transcoder.js.");
    }
    if (!_Texture.bD) {
      _Texture.bD = true;
      _Texture.ZC = new Promise((resolve) => {
        BASIS().then((basisTransCoder) => {
          const { initializeBasis } = basisTransCoder;
          initializeBasis();
          _Texture._C = basisTransCoder.BasisFile;
          this.aD(uint8Array, options);
          resolve();
        });
      });
    } else {
      if (_Texture._C) {
        this.aD(uint8Array, options);
      } else {
        (_a = _Texture.ZC) == null ? void 0 : _a.then(() => {
          this.aD(uint8Array, options);
        });
      }
    }
    await _Texture.ZC;
  }
  /**
   * Internal method to set up a Basis texture with the transcoder.
   * @param uint8Array - The Basis Universal compressed data
   * @param options - Texture generation options with defaults
   */
  aD(uint8Array, {
    _level = 0,
    _internalFormat = TextureFormat.RGBA8,
    format = PixelFormat.RGBA,
    type = ComponentType.UnsignedByte,
    _generateMipmap = true
  } = {}) {
    this.GC = true;
    const basisFile = new _Texture._C(uint8Array);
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
    this.YC(texture);
    this.BC = true;
    basisFile.close();
    basisFile.delete();
  }
  /**
   * Generates a texture from KTX2 compressed data.
   * KTX2 is a container format for GPU textures that supports various compression formats.
   * Sets {@link colorSpace} from the transfer function of the file's data format descriptor. sRGB data is stored in
   * the sRGB variant of its compressed format only when {@link colorSpace} is already `'srgb'` before the call (as for images: the importer sets it when every material
   * that uses the image accounts for the format), so that materials that sample it without knowing the format keep
   * reading the encoded values.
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
    this.GC = true;
    const { KTX2TextureLoader } = await import("../../webgl/textureLoader/KTX2TextureLoader.js");
    const transcodedData = await KTX2TextureLoader.getInstance().transcode(this.c, uint8Array, {
      isSrgbFormatAllowed: this.colorSpace === "srgb"
    });
    this.em = transcodedData.width;
    this._y = transcodedData.height;
    await this.generateCompressedTextureWithMipmapFromTypedArray(
      transcodedData.mipmapData,
      transcodedData.compressionTextureType
    );
    this.colorSpace = transcodedData.colorSpace;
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
    this.GC = true;
    if (!(image instanceof HTMLImageElement)) {
      throw new Error("Unsupported image type.");
    }
    await this.cD(image, {
      level,
      internalFormat,
      format,
      type,
      generateMipmap
    });
    this.HC = image.src;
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
    this.HC = imageUri;
    this.GC = true;
    return new Promise((resolve, _reject) => {
      this.LC = new Image();
      if (!imageUri.match(/^data:/)) {
        this.LC.crossOrigin = "Anonymous";
      }
      this.LC.onload = () => {
        const img = this.LC;
        (async () => {
          if (!(img instanceof HTMLImageElement)) {
            throw new Error("Unsupported image type");
          }
          await this.cD(img, {
            level,
            internalFormat,
            format,
            type,
            generateMipmap
          });
          resolve();
        })();
      };
      this.LC.src = imageUri;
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
    this.em = 1;
    this._y = 1;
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
    this.YC(textureHandle);
    this.BC = true;
  }
  /**
   * Generates a sheen lookup table texture from embedded data URI.
   * This is used for physically-based rendering (PBR) sheen calculations.
   * The PBR module (which contains the image data) is loaded on demand and only once.
   *
   * @returns Promise that resolves when texture is ready
   */
  async generateSheenLutTextureFromDataUri() {
    if (this.BC) {
      return;
    }
    if (this.$C == null) {
      this.$C = this.dD();
    }
    await this.$C;
  }
  async dD() {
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
    this.YC(textureHandle);
    this.BC = true;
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
    this.em = desc.width;
    this._y = desc.height;
    this.JC = desc.mipLevelCount;
    this.DC = desc.format;
    this.YC(texture, desc.format === TextureFormat.SRGB8_ALPHA8);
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
      format: this.DC,
      type: desc.type,
      xOffset: desc.xOffset,
      yOffset: desc.yOffset,
      width: desc.width,
      height: desc.height,
      rowSizeByPixel: desc.rowSizeByPixel,
      data: desc.data
    });
    if (desc.mipLevel === 0) {
      this.BC = true;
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
    this.em = width;
    this._y = height;
    const textureData = {
      level: 0,
      width,
      height,
      buffer: typedArray
    };
    const cgApiResourceRepository = this.c.cgApiResourceRepository;
    const textureHandle = await cgApiResourceRepository.createCompressedTexture([textureData], compressionTextureType);
    this.YC(textureHandle, isSrgbCompressionTextureType(compressionTextureType));
    this.BC = true;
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
    this.em = originalTextureData.width;
    this._y = originalTextureData.height;
    const cgApiResourceRepository = this.c.cgApiResourceRepository;
    const textureHandle = await cgApiResourceRepository.createCompressedTexture(
      textureDataArray,
      compressionTextureType
    );
    this.YC(textureHandle, isSrgbCompressionTextureType(compressionTextureType));
    this.BC = true;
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
    cgApiResourceRepository.generateMipmaps2d(this._textureResourceUid, this.em, this._y);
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
    this.em = width;
    this._y = height;
    const webGLResourceRepository = this.c.webglResourceRepository;
    const texture = webGLResourceRepository.setWebGLTextureDirectly(webGLTexture);
    this.MC(texture, this.uniqueName);
    this.GC = true;
    this.BC = true;
  }
  /**
   * Destroys the 3D API resources associated with this texture.
   * This releases GPU memory and invalidates the texture.
   *
   * @returns Always returns true
   */
  destroy3DAPIResources() {
    _Texture.NC(this.c, this._textureResourceUid);
    this._textureResourceUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    this._samplerResourceUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    if (this._recommendedTextureSampler) {
      this._recommendedTextureSampler.destroy();
    }
    this.BC = false;
    this.GC = false;
    return true;
  }
  /**
   * Internal method to delete a texture resource from the graphics API.
   * @param textureResourceUid - The texture resource handle to delete
   */
  static NC(engine, textureResourceUid) {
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
_Texture.bD = false;
_Texture.managedRegistry = new FinalizationRegistry((texObj) => {
  Logger.default.info(
    `WebGL/WebGPU 2D texture "${texObj.uniqueName}" was automatically released along with GC. But explicit release is recommended.`
  );
  _Texture.NC(texObj.engine, texObj.textureResourceUid);
});
var Texture = _Texture;
export {
  Texture
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vdGV4dHVyZXMvVGV4dHVyZS50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBDb21wb25lbnRUeXBlRW51bSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvQ29tcG9uZW50VHlwZSc7XG5pbXBvcnQgdHlwZSB7IEJBU0lTX1RZUEUsIEJhc2lzRmlsZSwgQmFzaXNUcmFuc2NvZGVyIH0gZnJvbSAnLi4vLi4vdHlwZXMvQmFzaXNUZXh0dXJlJztcbmltcG9ydCB0eXBlIHsgQ0dBUElSZXNvdXJjZUhhbmRsZSwgQ291bnQsIEluZGV4LCBPZmZzZXQsIFNpemUsIFR5cGVkQXJyYXkgfSBmcm9tICcuLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgeyBDb21wb25lbnRUeXBlIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvQ29tcG9uZW50VHlwZSc7XG5pbXBvcnQgdHlwZSB7IENvbXByZXNzaW9uVGV4dHVyZVR5cGVFbnVtIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvQ29tcHJlc3Npb25UZXh0dXJlVHlwZSc7XG5pbXBvcnQgeyBQaXhlbEZvcm1hdCwgdHlwZSBQaXhlbEZvcm1hdEVudW0gfSBmcm9tICcuLi9kZWZpbml0aW9ucy9QaXhlbEZvcm1hdCc7XG5pbXBvcnQgeyBUZXh0dXJlRm9ybWF0LCB0eXBlIFRleHR1cmVGb3JtYXRFbnVtIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvVGV4dHVyZUZvcm1hdCc7XG5pbXBvcnQgdHlwZSB7IFRleHR1cmVQYXJhbWV0ZXJFbnVtIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvVGV4dHVyZVBhcmFtZXRlcic7XG5pbXBvcnQgeyBNYXRoVXRpbCB9IGZyb20gJy4uL21hdGgvTWF0aFV0aWwnO1xuaW1wb3J0IHsgRGF0YVV0aWwgfSBmcm9tICcuLi9taXNjL0RhdGFVdGlsJztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uL21pc2MvTG9nZ2VyJztcbmltcG9ydCB0eXBlIHsgVGV4dHVyZURhdGEgfSBmcm9tICcuLi9yZW5kZXJlci9DR0FQSVJlc291cmNlUmVwb3NpdG9yeSc7XG5pbXBvcnQgeyBDR0FQSVJlc291cmNlUmVwb3NpdG9yeSB9IGZyb20gJy4uL3JlbmRlcmVyL0NHQVBJUmVzb3VyY2VSZXBvc2l0b3J5JztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgeyBNb2R1bGVNYW5hZ2VyIH0gZnJvbSAnLi4vc3lzdGVtL01vZHVsZU1hbmFnZXInO1xuaW1wb3J0IHsgQWJzdHJhY3RUZXh0dXJlIH0gZnJvbSAnLi9BYnN0cmFjdFRleHR1cmUnO1xuXG5kZWNsYXJlIGNvbnN0IEJBU0lTOiBCQVNJU19UWVBFO1xuXG4vKiogV2hldGhlciBhIGNvbXByZXNzZWQgZm9ybWF0IGlzIGFuIHNSR0Igb25lIChpdHMgUkdCIGlzIGRlY29kZWQgYnkgdGhlIHNhbXBsZXIpLiAqL1xuZnVuY3Rpb24gaXNTcmdiQ29tcHJlc3Npb25UZXh0dXJlVHlwZSh0eXBlOiBDb21wcmVzc2lvblRleHR1cmVUeXBlRW51bSk6IGJvb2xlYW4ge1xuICByZXR1cm4gdHlwZS5zdHIuaW5jbHVkZXMoJ1NSR0InKTtcbn1cblxuLyoqXG4gKiBEZXNjcmlwdG9yIGZvciBsb2FkaW5nIGltYWdlIGRhdGEgdG8gYSBzcGVjaWZpYyBtaXAgbGV2ZWwgb2YgYSB0ZXh0dXJlLlxuICovXG5leHBvcnQgaW50ZXJmYWNlIExvYWRJbWFnZVRvTWlwTGV2ZWxEZXNjcmlwdG9yIHtcbiAgLyoqIE1pcCBsZXZlbCB0byBsb2FkIHRoZSBpbWFnZSBkYXRhIHRvICovXG4gIG1pcExldmVsOiBJbmRleDtcbiAgLyoqIFggb2Zmc2V0IGluIHRoZSB0ZXh0dXJlIHRvIGNvcHkgZGF0YSAqL1xuICB4T2Zmc2V0OiBPZmZzZXQ7XG4gIC8qKiBZIG9mZnNldCBpbiB0aGUgdGV4dHVyZSB0byBjb3B5IGRhdGEgKi9cbiAgeU9mZnNldDogT2Zmc2V0O1xuICAvKiogV2lkdGggaW4gdGhlIHRleHR1cmUgdG8gY29weSAqL1xuICB3aWR0aDogU2l6ZTtcbiAgLyoqIEhlaWdodCBpbiB0aGUgdGV4dHVyZSB0byBjb3B5ICovXG4gIGhlaWdodDogU2l6ZTtcbiAgLyoqIEltYWdlIGRhdGEgaW4gVHlwZWRBcnJheSBmb3JtYXQgKi9cbiAgZGF0YTogVHlwZWRBcnJheTtcbiAgLyoqIFJvdyBzaXplIGJ5IHBpeGVsIG9mIHRoZSBpbWFnZSBkYXRhICovXG4gIHJvd1NpemVCeVBpeGVsOiBTaXplO1xuICAvKiogQ29tcG9uZW50IHR5cGUgb2YgdGhlIGltYWdlIGRhdGEgKi9cbiAgdHlwZTogQ29tcG9uZW50VHlwZUVudW07XG59XG5cbnR5cGUgRmluYWxpemF0aW9uUmVnaXN0cnlPYmplY3QgPSB7XG4gIHRleHR1cmVSZXNvdXJjZVVpZDogQ0dBUElSZXNvdXJjZUhhbmRsZTtcbiAgZW5naW5lOiBFbmdpbmU7XG4gIHVuaXF1ZU5hbWU6IHN0cmluZztcbn07XG5cbi8qKlxuICogQSAyRCB0ZXh0dXJlIGNsYXNzIHRoYXQgZXh0ZW5kcyBBYnN0cmFjdFRleHR1cmUgYW5kIHByb3ZpZGVzIGZ1bmN0aW9uYWxpdHkgZm9yXG4gKiBjcmVhdGluZywgbG9hZGluZywgYW5kIG1hbmFnaW5nIHRleHR1cmVzIGZyb20gdmFyaW91cyBzb3VyY2VzIGluY2x1ZGluZyBpbWFnZXMsXG4gKiBjb21wcmVzc2VkIGZvcm1hdHMgKEJhc2lzLCBLVFgyKSwgYW5kIHJhdyBkYXRhLlxuICpcbiAqIFRoaXMgY2xhc3Mgc3VwcG9ydHM6XG4gKiAtIExvYWRpbmcgdGV4dHVyZXMgZnJvbSBVUkxzLCBIVE1MIGltYWdlIGVsZW1lbnRzLCBhbmQgZGF0YSBVUklzXG4gKiAtIENvbXByZXNzZWQgdGV4dHVyZSBmb3JtYXRzIChCYXNpcyBVbml2ZXJzYWwsIEtUWDIpXG4gKiAtIE1pcG1hcCBnZW5lcmF0aW9uIGFuZCBtYW5hZ2VtZW50XG4gKiAtIEF1dG9tYXRpYyBtZW1vcnkgbWFuYWdlbWVudCB3aXRoIGZpbmFsaXphdGlvbiByZWdpc3RyeVxuICogLSBCb3RoIFdlYkdMIGFuZCBXZWJHUFUgYmFja2VuZHNcbiAqXG4gKiBAZXhhbXBsZVxuICogYGBgdHlwZXNjcmlwdFxuICogLy8gTG9hZCB0ZXh0dXJlIGZyb20gVVJMXG4gKiBjb25zdCB0ZXh0dXJlID0gYXdhaXQgVGV4dHVyZS5sb2FkRnJvbVVybCgncGF0aC90by9pbWFnZS5qcGcnKTtcbiAqXG4gKiAvLyBDcmVhdGUgdGV4dHVyZSBmcm9tIGltYWdlIGVsZW1lbnRcbiAqIGNvbnN0IHRleHR1cmUyID0gbmV3IFRleHR1cmUoKTtcbiAqIGF3YWl0IHRleHR1cmUyLmdlbmVyYXRlVGV4dHVyZUZyb21JbWFnZShpbWFnZUVsZW1lbnQpO1xuICpcbiAqIC8vIEdlbmVyYXRlIDF4MSBzb2xpZCBjb2xvciB0ZXh0dXJlXG4gKiBjb25zdCB3aGl0ZVRleHR1cmUgPSBuZXcgVGV4dHVyZSgpO1xuICogYXdhaXQgd2hpdGVUZXh0dXJlLmdlbmVyYXRlMXgxVGV4dHVyZUZyb20oJ3JnYmEoMjU1LDI1NSwyNTUsMSknKTtcbiAqIGBgYFxuICovXG5leHBvcnQgY2xhc3MgVGV4dHVyZSBleHRlbmRzIEFic3RyYWN0VGV4dHVyZSBpbXBsZW1lbnRzIERpc3Bvc2FibGUge1xuICAvKiogV2hldGhlciB0byBhdXRvbWF0aWNhbGx5IGRldGVjdCB0cmFuc3BhcmVuY3kgaW4gbG9hZGVkIGltYWdlcyAqL1xuICBwdWJsaWMgYXV0b0RldGVjdFRyYW5zcGFyZW5jeSA9IGZhbHNlO1xuXG4gIHByaXZhdGUgc3RhdGljIF9fbG9hZGVkQmFzaXNGdW5jID0gZmFsc2U7XG4gIHByaXZhdGUgc3RhdGljIF9fYmFzaXNMb2FkUHJvbWlzZT86IFByb21pc2U8dm9pZD47XG4gIHByaXZhdGUgc3RhdGljIF9fQmFzaXNGaWxlPzogbmV3IChcbiAgICB4OiBVaW50OEFycmF5XG4gICkgPT4gQmFzaXNGaWxlO1xuICBwcml2YXRlIF9fb3B0aW9uc1RvTG9hZExhenk/OiB7XG4gICAgbGV2ZWw6IG51bWJlcjtcbiAgICBpbnRlcm5hbEZvcm1hdDogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gICAgZm9ybWF0OiBQaXhlbEZvcm1hdEVudW07XG4gICAgdHlwZTogQ29tcG9uZW50VHlwZUVudW07XG4gICAgZ2VuZXJhdGVNaXBtYXA6IGJvb2xlYW47XG4gIH07XG4gIC8qKiBLZWVwcyBjb25jdXJyZW50IHNoZWVuIExVVCByZXF1ZXN0cyBmcm9tIGxvYWRpbmcgdGhlIFBCUiBtb2R1bGUgYW5kIHRoZSBpbWFnZSBtb3JlIHRoYW4gb25jZS4gKi9cbiAgcHJpdmF0ZSBfX3NoZWVuTHV0TG9hZFByb21pc2U/OiBQcm9taXNlPHZvaWQ+O1xuXG4gIHByaXZhdGUgc3RhdGljIG1hbmFnZWRSZWdpc3RyeTogRmluYWxpemF0aW9uUmVnaXN0cnk8RmluYWxpemF0aW9uUmVnaXN0cnlPYmplY3Q+ID1cbiAgICBuZXcgRmluYWxpemF0aW9uUmVnaXN0cnk8RmluYWxpemF0aW9uUmVnaXN0cnlPYmplY3Q+KHRleE9iaiA9PiB7XG4gICAgICBMb2dnZXIuZGVmYXVsdC5pbmZvKFxuICAgICAgICBgV2ViR0wvV2ViR1BVIDJEIHRleHR1cmUgXCIke3RleE9iai51bmlxdWVOYW1lfVwiIHdhcyBhdXRvbWF0aWNhbGx5IHJlbGVhc2VkIGFsb25nIHdpdGggR0MuIEJ1dCBleHBsaWNpdCByZWxlYXNlIGlzIHJlY29tbWVuZGVkLmBcbiAgICAgICk7XG4gICAgICBUZXh0dXJlLl9fZGVsZXRlSW50ZXJuYWxUZXh0dXJlKHRleE9iai5lbmdpbmUsIHRleE9iai50ZXh0dXJlUmVzb3VyY2VVaWQpO1xuICAgIH0pO1xuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSB0ZXh0dXJlIHJlc291cmNlIFVJRCBhbmQgcmVnaXN0ZXJzIGl0IGZvciBhdXRvbWF0aWMgY2xlYW51cC5cbiAgICogQHBhcmFtIHRleHR1cmVSZXNvdXJjZVVpZCAtIFRoZSB0ZXh0dXJlIHJlc291cmNlIGhhbmRsZSBmcm9tIHRoZSBncmFwaGljcyBBUElcbiAgICogQHBhcmFtIHVuaXF1ZU5hbWUgLSBVbmlxdWUgbmFtZSBmb3IgZGVidWdnaW5nIGFuZCBsb2dnaW5nIHB1cnBvc2VzXG4gICAqIEBwYXJhbSBpc1NyZ2JGb3JtYXQgLSBXaGV0aGVyIHRoZSB0ZXh0dXJlIGlzIHN0b3JlZCBpbiBhbiBzUkdCIGZvcm1hdCAoc2VlIGBpc1NyZ2JGb3JtYXRgKVxuICAgKi9cbiAgcHJpdmF0ZSBfX3NldFRleHR1cmVSZXNvdXJjZVVpZCh0ZXh0dXJlUmVzb3VyY2VVaWQ6IENHQVBJUmVzb3VyY2VIYW5kbGUsIHVuaXF1ZU5hbWU6IHN0cmluZywgaXNTcmdiRm9ybWF0ID0gZmFsc2UpIHtcbiAgICB0aGlzLl90ZXh0dXJlUmVzb3VyY2VVaWQgPSB0ZXh0dXJlUmVzb3VyY2VVaWQ7XG4gICAgVGV4dHVyZS5tYW5hZ2VkUmVnaXN0cnkucmVnaXN0ZXIodGhpcywgeyB0ZXh0dXJlUmVzb3VyY2VVaWQsIGVuZ2luZTogdGhpcy5fX2VuZ2luZSwgdW5pcXVlTmFtZSB9LCB0aGlzKTtcbiAgICB0aGlzLl9zZXRJc1NyZ2JGb3JtYXQoaXNTcmdiRm9ybWF0KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSB0ZXh0dXJlIHJlc291cmNlIFVJRCBhbmQgY3JlYXRlcyB0aGUgc2FtcGxpbmcgdmlldyBvZiB0aGUgdGV4dHVyZS5cbiAgICogQHBhcmFtIHRleHR1cmVSZXNvdXJjZVVpZCAtIFRoZSB0ZXh0dXJlIHJlc291cmNlIGhhbmRsZSBmcm9tIHRoZSBncmFwaGljcyBBUElcbiAgICogQHBhcmFtIGlzU3JnYkZvcm1hdCAtIFdoZXRoZXIgdGhlIHRleHR1cmUgaXMgc3RvcmVkIGluIGFuIHNSR0IgZm9ybWF0IChzZWUgYGlzU3JnYkZvcm1hdGApXG4gICAqL1xuICBwcml2YXRlIF9fc2V0VGV4dHVyZVJlc291cmNlVWlkQW5kVmlldyh0ZXh0dXJlUmVzb3VyY2VVaWQ6IENHQVBJUmVzb3VyY2VIYW5kbGUsIGlzU3JnYkZvcm1hdCA9IGZhbHNlKSB7XG4gICAgdGhpcy5fdGV4dHVyZVZpZXdSZXNvdXJjZVVpZCA9IHRoaXMuX19lbmdpbmUuY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkuY3JlYXRlVGV4dHVyZVZpZXcyZCh0ZXh0dXJlUmVzb3VyY2VVaWQpO1xuICAgIHRoaXMuX19zZXRUZXh0dXJlUmVzb3VyY2VVaWQodGV4dHVyZVJlc291cmNlVWlkLCB0aGlzLnVuaXF1ZU5hbWUsIGlzU3JnYkZvcm1hdCk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyB0aGUgdGV4dHVyZSBvZiBhIGxvYWRlZCBpbWFnZSBhbmQgbWFrZXMgaXQgcmVhZHk6IHRha2VzIHRoZSBzaXplIGZyb20gdGhlIGltYWdlLFxuICAgKiBkZXRlY3RzIHRyYW5zcGFyZW5jeSB3aGVuIGF1dG9EZXRlY3RUcmFuc3BhcmVuY3kgaXMgc2V0LCB1cGxvYWRzIHRoZSBpbWFnZSBhbmQgY3JlYXRlcyBpdHMgdmlldy5cbiAgICpcbiAgICogQHBhcmFtIGltZyAtIFRoZSBsb2FkZWQgaW1hZ2VcbiAgICogQHBhcmFtIG9wdGlvbnMgLSBVcGxvYWQgb3B0aW9uc1xuICAgKiBAcGFyYW0gb3B0aW9ucy5sZXZlbCAtIE1pcCBsZXZlbFxuICAgKiBAcGFyYW0gb3B0aW9ucy5pbnRlcm5hbEZvcm1hdCAtIEludGVybmFsIGZvcm1hdCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gb3B0aW9ucy5mb3JtYXQgLSBQaXhlbCBmb3JtYXQgb2YgdGhlIGltYWdlIGRhdGFcbiAgICogQHBhcmFtIG9wdGlvbnMudHlwZSAtIENvbXBvbmVudCB0eXBlIG9mIHRoZSBpbWFnZSBkYXRhXG4gICAqIEBwYXJhbSBvcHRpb25zLmdlbmVyYXRlTWlwbWFwIC0gV2hldGhlciB0byBnZW5lcmF0ZSBtaXBtYXBzXG4gICAqL1xuICBwcml2YXRlIGFzeW5jIF9fZ2VuZXJhdGVUZXh0dXJlRnJvbUxvYWRlZEltYWdlKFxuICAgIGltZzogSFRNTEltYWdlRWxlbWVudCxcbiAgICB7XG4gICAgICBsZXZlbCA9IDAsXG4gICAgICBpbnRlcm5hbEZvcm1hdCA9IFRleHR1cmVGb3JtYXQuUkdCQTgsXG4gICAgICBmb3JtYXQgPSBQaXhlbEZvcm1hdC5SR0JBLFxuICAgICAgdHlwZSA9IENvbXBvbmVudFR5cGUuVW5zaWduZWRCeXRlLFxuICAgICAgZ2VuZXJhdGVNaXBtYXAgPSB0cnVlLFxuICAgIH0gPSB7fVxuICApIHtcbiAgICB0aGlzLl9faHRtbEltYWdlRWxlbWVudCA9IGltZztcblxuICAgIGlmICh0aGlzLmF1dG9EZXRlY3RUcmFuc3BhcmVuY3kpIHtcbiAgICAgIHRoaXMuX19oYXNUcmFuc3BhcmVudFBpeGVscyA9IERhdGFVdGlsLmRldGVjdFRyYW5zcGFyZW50UGl4ZWxFeGlzdGVuY2UoaW1nKTtcbiAgICB9XG5cbiAgICB0aGlzLl9fd2lkdGggPSBpbWcud2lkdGg7XG4gICAgdGhpcy5fX2hlaWdodCA9IGltZy5oZWlnaHQ7XG5cbiAgICAvLyBBbiBzUkdCIGltYWdlIGlzIHN0b3JlZCBpbiBhbiBzUkdCIGZvcm1hdCwgc28gdGhhdCB0aGUgc2FtcGxlciBkZWNvZGVzIGl0LlxuICAgIGNvbnN0IHJlc29sdmVkSW50ZXJuYWxGb3JtYXQgPVxuICAgICAgdGhpcy5jb2xvclNwYWNlID09PSAnc3JnYicgJiYgaW50ZXJuYWxGb3JtYXQgPT09IFRleHR1cmVGb3JtYXQuUkdCQThcbiAgICAgICAgPyBUZXh0dXJlRm9ybWF0LlNSR0I4X0FMUEhBOFxuICAgICAgICA6IGludGVybmFsRm9ybWF0O1xuICAgIC8vIEFsc28gdHJ1ZSB3aGVuIHRoZSBjYWxsZXIgcmVxdWVzdHMgdGhlIHNSR0IgZm9ybWF0IGl0c2VsZi5cbiAgICBjb25zdCBpc1NyZ2JGb3JtYXQgPSByZXNvbHZlZEludGVybmFsRm9ybWF0ID09PSBUZXh0dXJlRm9ybWF0LlNSR0I4X0FMUEhBODtcblxuICAgIGNvbnN0IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS5jZ0FwaVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjb25zdCB0ZXh0dXJlID0gYXdhaXQgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkuY3JlYXRlVGV4dHVyZUZyb21IVE1MSW1hZ2VFbGVtZW50KGltZywge1xuICAgICAgbGV2ZWwsXG4gICAgICBpbnRlcm5hbEZvcm1hdDogcmVzb2x2ZWRJbnRlcm5hbEZvcm1hdCxcbiAgICAgIHdpZHRoOiB0aGlzLl9fd2lkdGgsXG4gICAgICBoZWlnaHQ6IHRoaXMuX19oZWlnaHQsXG4gICAgICBib3JkZXI6IDAsXG4gICAgICBmb3JtYXQsXG4gICAgICB0eXBlLFxuICAgICAgZ2VuZXJhdGVNaXBtYXAsXG4gICAgfSk7XG5cbiAgICB0aGlzLl9fc2V0VGV4dHVyZVJlc291cmNlVWlkQW5kVmlldyh0ZXh0dXJlLCBpc1NyZ2JGb3JtYXQpO1xuICAgIHRoaXMuX19pc1RleHR1cmVSZWFkeSA9IHRydWU7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIGEgdGV4dHVyZSBmcm9tIEJhc2lzIFVuaXZlcnNhbCBjb21wcmVzc2VkIGRhdGEuXG4gICAqIEJhc2lzIFVuaXZlcnNhbCBpcyBhIHN1cGVyY29tcHJlc3NlZCBHUFUgdGV4dHVyZSBjb2RlYyB0aGF0IHN1cHBvcnRzIG11bHRpcGxlIGZvcm1hdHMuXG4gICAqXG4gICAqIEBwYXJhbSB1aW50OEFycmF5IC0gVGhlIEJhc2lzIFVuaXZlcnNhbCBjb21wcmVzc2VkIGRhdGFcbiAgICogQHBhcmFtIG9wdGlvbnMgLSBDb25maWd1cmF0aW9uIG9wdGlvbnMgZm9yIHRleHR1cmUgZ2VuZXJhdGlvblxuICAgKiBAcGFyYW0gb3B0aW9ucy5sZXZlbCAtIE1pcCBsZXZlbCAoZGVmYXVsdDogMClcbiAgICogQHBhcmFtIG9wdGlvbnMuaW50ZXJuYWxGb3JtYXQgLSBJbnRlcm5hbCB0ZXh0dXJlIGZvcm1hdCAoZGVmYXVsdDogUkdCQTgpXG4gICAqIEBwYXJhbSBvcHRpb25zLmZvcm1hdCAtIFBpeGVsIGZvcm1hdCAoZGVmYXVsdDogUkdCQSlcbiAgICogQHBhcmFtIG9wdGlvbnMudHlwZSAtIENvbXBvbmVudCB0eXBlIChkZWZhdWx0OiBVbnNpZ25lZEJ5dGUpXG4gICAqIEBwYXJhbSBvcHRpb25zLmdlbmVyYXRlTWlwbWFwIC0gV2hldGhlciB0byBnZW5lcmF0ZSBtaXBtYXBzIChkZWZhdWx0OiB0cnVlKVxuICAgKiBAcmV0dXJucyBQcm9taXNlIHRoYXQgcmVzb2x2ZXMgd2hlbiB0ZXh0dXJlIGlzIHJlYWR5XG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIGBgYHR5cGVzY3JpcHRcbiAgICogY29uc3QgdGV4dHVyZSA9IG5ldyBUZXh0dXJlKCk7XG4gICAqIGNvbnN0IGJhc2lzRGF0YSA9IG5ldyBVaW50OEFycmF5KGJhc2lzRmlsZUJ1ZmZlcik7XG4gICAqIGF3YWl0IHRleHR1cmUuZ2VuZXJhdGVUZXh0dXJlRnJvbUJhc2lzKGJhc2lzRGF0YSk7XG4gICAqIGBgYFxuICAgKi9cbiAgYXN5bmMgZ2VuZXJhdGVUZXh0dXJlRnJvbUJhc2lzKFxuICAgIHVpbnQ4QXJyYXk6IFVpbnQ4QXJyYXksXG4gICAgb3B0aW9uczoge1xuICAgICAgbGV2ZWw/OiBDb3VudDtcbiAgICAgIGludGVybmFsRm9ybWF0PzogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gICAgICBmb3JtYXQ/OiBQaXhlbEZvcm1hdEVudW07XG4gICAgICB0eXBlPzogQ29tcG9uZW50VHlwZUVudW07XG4gICAgICBnZW5lcmF0ZU1pcG1hcD86IGJvb2xlYW47XG4gICAgfVxuICApOiBQcm9taXNlPHZvaWQ+IHtcbiAgICB0aGlzLl9fc3RhcnRlZFRvTG9hZCA9IHRydWU7XG4gICAgaWYgKHR5cGVvZiBCQVNJUyA9PT0gJ3VuZGVmaW5lZCcpIHtcbiAgICAgIExvZ2dlci5kZWZhdWx0LmVycm9yKCdGYWlsZWQgdG8gY2FsbCBCQVNJUygpIGZ1bmN0aW9uLiBQbGVhc2UgY2hlY2sgdG8gaW1wb3J0IGJhc2lzX3RyYW5zY29kZXIuanMuJyk7XG4gICAgfVxuXG4gICAgLy8gZG93bmxvYWQgYmFzaXNfdHJhbnNjb2Rlci53YXNtIG9uY2VcbiAgICBpZiAoIVRleHR1cmUuX19sb2FkZWRCYXNpc0Z1bmMpIHtcbiAgICAgIFRleHR1cmUuX19sb2FkZWRCYXNpc0Z1bmMgPSB0cnVlO1xuXG4gICAgICBUZXh0dXJlLl9fYmFzaXNMb2FkUHJvbWlzZSA9IG5ldyBQcm9taXNlKHJlc29sdmUgPT4ge1xuICAgICAgICBCQVNJUygpLnRoZW4oKGJhc2lzVHJhbnNDb2RlcjogQmFzaXNUcmFuc2NvZGVyKSA9PiB7XG4gICAgICAgICAgY29uc3QgeyBpbml0aWFsaXplQmFzaXMgfSA9IGJhc2lzVHJhbnNDb2RlcjtcbiAgICAgICAgICBpbml0aWFsaXplQmFzaXMoKTtcbiAgICAgICAgICBUZXh0dXJlLl9fQmFzaXNGaWxlID0gYmFzaXNUcmFuc0NvZGVyLkJhc2lzRmlsZTtcblxuICAgICAgICAgIHRoaXMuX19zZXRCYXNpc1RleHR1cmUodWludDhBcnJheSwgb3B0aW9ucyk7XG4gICAgICAgICAgcmVzb2x2ZSgpO1xuICAgICAgICB9KTtcbiAgICAgIH0pO1xuICAgIH0gZWxzZSB7XG4gICAgICAvLyBhbHJlYWR5IGRvd25sb2FkIGJhc2lzX3RyYW5zY29kZXIud2FzbSBvciBub3RcbiAgICAgIGlmIChUZXh0dXJlLl9fQmFzaXNGaWxlKSB7XG4gICAgICAgIHRoaXMuX19zZXRCYXNpc1RleHR1cmUodWludDhBcnJheSwgb3B0aW9ucyk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBUZXh0dXJlLl9fYmFzaXNMb2FkUHJvbWlzZT8udGhlbigoKSA9PiB7XG4gICAgICAgICAgdGhpcy5fX3NldEJhc2lzVGV4dHVyZSh1aW50OEFycmF5LCBvcHRpb25zKTtcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgfVxuICAgIGF3YWl0IFRleHR1cmUuX19iYXNpc0xvYWRQcm9taXNlO1xuICB9XG5cbiAgLyoqXG4gICAqIEludGVybmFsIG1ldGhvZCB0byBzZXQgdXAgYSBCYXNpcyB0ZXh0dXJlIHdpdGggdGhlIHRyYW5zY29kZXIuXG4gICAqIEBwYXJhbSB1aW50OEFycmF5IC0gVGhlIEJhc2lzIFVuaXZlcnNhbCBjb21wcmVzc2VkIGRhdGFcbiAgICogQHBhcmFtIG9wdGlvbnMgLSBUZXh0dXJlIGdlbmVyYXRpb24gb3B0aW9ucyB3aXRoIGRlZmF1bHRzXG4gICAqL1xuICBwcml2YXRlIF9fc2V0QmFzaXNUZXh0dXJlKFxuICAgIHVpbnQ4QXJyYXk6IFVpbnQ4QXJyYXksXG4gICAge1xuICAgICAgX2xldmVsID0gMCxcbiAgICAgIF9pbnRlcm5hbEZvcm1hdCA9IFRleHR1cmVGb3JtYXQuUkdCQTgsXG4gICAgICBmb3JtYXQgPSBQaXhlbEZvcm1hdC5SR0JBLFxuICAgICAgdHlwZSA9IENvbXBvbmVudFR5cGUuVW5zaWduZWRCeXRlIGFzIENvbXBvbmVudFR5cGVFbnVtLFxuICAgICAgX2dlbmVyYXRlTWlwbWFwID0gdHJ1ZSxcbiAgICB9ID0ge31cbiAgKTogdm9pZCB7XG4gICAgdGhpcy5fX3N0YXJ0ZWRUb0xvYWQgPSB0cnVlO1xuXG4gICAgY29uc3QgYmFzaXNGaWxlID0gbmV3IFRleHR1cmUuX19CYXNpc0ZpbGUhKHVpbnQ4QXJyYXkpO1xuXG4gICAgaWYgKCFiYXNpc0ZpbGUuc3RhcnRUcmFuc2NvZGluZygpKSB7XG4gICAgICBMb2dnZXIuZGVmYXVsdC5lcnJvcignZmFpbGVkIHRvIHN0YXJ0IHRyYW5zY29kaW5nLicpO1xuICAgICAgYmFzaXNGaWxlLmNsb3NlKCk7XG4gICAgICBiYXNpc0ZpbGUuZGVsZXRlKCk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLmNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGNvbnN0IHRleHR1cmUgPSBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeS5jcmVhdGVDb21wcmVzc2VkVGV4dHVyZUZyb21CYXNpcyhiYXNpc0ZpbGUsIHtcbiAgICAgIGJvcmRlcjogMCxcbiAgICAgIGZvcm1hdCxcbiAgICAgIHR5cGUsXG4gICAgfSk7XG5cbiAgICAvLyBUaGUgdmlldyB0b286IFdlYkdQVSBzYW1wbGVzIHRoZSB2aWV3LCBhbmQgYW4gdXBsb2FkIHRoYXQgcmVwbGFjZXMgYSB0ZXh0dXJlIG11c3QgcmVwbGFjZSBpdHMgdmlldyB3aXRoIGl0LlxuICAgIHRoaXMuX19zZXRUZXh0dXJlUmVzb3VyY2VVaWRBbmRWaWV3KHRleHR1cmUpO1xuXG4gICAgdGhpcy5fX2lzVGV4dHVyZVJlYWR5ID0gdHJ1ZTtcblxuICAgIGJhc2lzRmlsZS5jbG9zZSgpO1xuICAgIGJhc2lzRmlsZS5kZWxldGUoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgYSB0ZXh0dXJlIGZyb20gS1RYMiBjb21wcmVzc2VkIGRhdGEuXG4gICAqIEtUWDIgaXMgYSBjb250YWluZXIgZm9ybWF0IGZvciBHUFUgdGV4dHVyZXMgdGhhdCBzdXBwb3J0cyB2YXJpb3VzIGNvbXByZXNzaW9uIGZvcm1hdHMuXG4gICAqIFNldHMge0BsaW5rIGNvbG9yU3BhY2V9IGZyb20gdGhlIHRyYW5zZmVyIGZ1bmN0aW9uIG9mIHRoZSBmaWxlJ3MgZGF0YSBmb3JtYXQgZGVzY3JpcHRvci4gc1JHQiBkYXRhIGlzIHN0b3JlZCBpblxuICAgKiB0aGUgc1JHQiB2YXJpYW50IG9mIGl0cyBjb21wcmVzc2VkIGZvcm1hdCBvbmx5IHdoZW4ge0BsaW5rIGNvbG9yU3BhY2V9IGlzIGFscmVhZHkgYCdzcmdiJ2AgYmVmb3JlIHRoZSBjYWxsIChhcyBmb3IgaW1hZ2VzOiB0aGUgaW1wb3J0ZXIgc2V0cyBpdCB3aGVuIGV2ZXJ5IG1hdGVyaWFsXG4gICAqIHRoYXQgdXNlcyB0aGUgaW1hZ2UgYWNjb3VudHMgZm9yIHRoZSBmb3JtYXQpLCBzbyB0aGF0IG1hdGVyaWFscyB0aGF0IHNhbXBsZSBpdCB3aXRob3V0IGtub3dpbmcgdGhlIGZvcm1hdCBrZWVwXG4gICAqIHJlYWRpbmcgdGhlIGVuY29kZWQgdmFsdWVzLlxuICAgKlxuICAgKiBAcGFyYW0gdWludDhBcnJheSAtIFRoZSBLVFgyIGNvbXByZXNzZWQgZGF0YVxuICAgKiBAcmV0dXJucyBQcm9taXNlIHRoYXQgcmVzb2x2ZXMgd2hlbiB0ZXh0dXJlIGlzIHJlYWR5XG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIGBgYHR5cGVzY3JpcHRcbiAgICogY29uc3QgdGV4dHVyZSA9IG5ldyBUZXh0dXJlKCk7XG4gICAqIGNvbnN0IGt0eDJEYXRhID0gbmV3IFVpbnQ4QXJyYXkoa3R4MkZpbGVCdWZmZXIpO1xuICAgKiBhd2FpdCB0ZXh0dXJlLmdlbmVyYXRlVGV4dHVyZUZyb21LVFgyKGt0eDJEYXRhKTtcbiAgICogYGBgXG4gICAqL1xuICBhc3luYyBnZW5lcmF0ZVRleHR1cmVGcm9tS1RYMih1aW50OEFycmF5OiBVaW50OEFycmF5KSB7XG4gICAgdGhpcy5fX3N0YXJ0ZWRUb0xvYWQgPSB0cnVlO1xuXG4gICAgLy8gTG9hZGVkIG9uIGRlbWFuZDogdGhlIEtUWDIgbG9hZGVyIGJ1bmRsZXMgdGhlIFpzdGFuZGFyZCBkZWNvZGVyIGFuZCBrdHgtcGFyc2UsIHdoaWNoIGFwcGxpY2F0aW9uc1xuICAgIC8vIHRoYXQgZG8gbm90IHVzZSBLVFgyIHRleHR1cmVzIHNob3VsZCBub3QgcGF5IGZvci5cbiAgICBjb25zdCB7IEtUWDJUZXh0dXJlTG9hZGVyIH0gPSBhd2FpdCBpbXBvcnQoJy4uLy4uL3dlYmdsL3RleHR1cmVMb2FkZXIvS1RYMlRleHR1cmVMb2FkZXInKTtcbiAgICBjb25zdCB0cmFuc2NvZGVkRGF0YSA9IGF3YWl0IEtUWDJUZXh0dXJlTG9hZGVyLmdldEluc3RhbmNlKCkudHJhbnNjb2RlKHRoaXMuX19lbmdpbmUsIHVpbnQ4QXJyYXksIHtcbiAgICAgIGlzU3JnYkZvcm1hdEFsbG93ZWQ6IHRoaXMuY29sb3JTcGFjZSA9PT0gJ3NyZ2InLFxuICAgIH0pO1xuICAgIHRoaXMuX193aWR0aCA9IHRyYW5zY29kZWREYXRhLndpZHRoO1xuICAgIHRoaXMuX19oZWlnaHQgPSB0cmFuc2NvZGVkRGF0YS5oZWlnaHQ7XG4gICAgYXdhaXQgdGhpcy5nZW5lcmF0ZUNvbXByZXNzZWRUZXh0dXJlV2l0aE1pcG1hcEZyb21UeXBlZEFycmF5KFxuICAgICAgdHJhbnNjb2RlZERhdGEubWlwbWFwRGF0YSxcbiAgICAgIHRyYW5zY29kZWREYXRhLmNvbXByZXNzaW9uVGV4dHVyZVR5cGVcbiAgICApO1xuICAgIC8vIFNldCBhZnRlciB0aGUgdXBsb2FkLCBzbyB0aGF0IGEgZmFpbGVkIHVwbG9hZCBrZWVwcyB0aGUgY29sb3Igc3BhY2Ugb2YgdGhlIHRleHR1cmUncyBjdXJyZW50IGRhdGEuXG4gICAgdGhpcy5jb2xvclNwYWNlID0gdHJhbnNjb2RlZERhdGEuY29sb3JTcGFjZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgYSB0ZXh0dXJlIGZyb20gYW4gSFRNTCBpbWFnZSBlbGVtZW50LlxuICAgKlxuICAgKiBAcGFyYW0gaW1hZ2UgLSBUaGUgSFRNTCBpbWFnZSBlbGVtZW50IHRvIGNyZWF0ZSB0ZXh0dXJlIGZyb21cbiAgICogQHBhcmFtIG9wdGlvbnMgLSBDb25maWd1cmF0aW9uIG9wdGlvbnMgZm9yIHRleHR1cmUgZ2VuZXJhdGlvblxuICAgKiBAcGFyYW0gb3B0aW9ucy5sZXZlbCAtIE1pcCBsZXZlbCAoZGVmYXVsdDogMClcbiAgICogQHBhcmFtIG9wdGlvbnMuaW50ZXJuYWxGb3JtYXQgLSBJbnRlcm5hbCB0ZXh0dXJlIGZvcm1hdCAoZGVmYXVsdDogUkdCQTgpXG4gICAqIEBwYXJhbSBvcHRpb25zLmZvcm1hdCAtIFBpeGVsIGZvcm1hdCAoZGVmYXVsdDogUkdCQSlcbiAgICogQHBhcmFtIG9wdGlvbnMudHlwZSAtIENvbXBvbmVudCB0eXBlIChkZWZhdWx0OiBVbnNpZ25lZEJ5dGUpXG4gICAqIEBwYXJhbSBvcHRpb25zLmdlbmVyYXRlTWlwbWFwIC0gV2hldGhlciB0byBnZW5lcmF0ZSBtaXBtYXBzIChkZWZhdWx0OiB0cnVlKVxuICAgKiBAcmV0dXJucyBQcm9taXNlIHRoYXQgcmVzb2x2ZXMgd2hlbiB0ZXh0dXJlIGlzIHJlYWR5XG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIGBgYHR5cGVzY3JpcHRcbiAgICogY29uc3QgdGV4dHVyZSA9IG5ldyBUZXh0dXJlKCk7XG4gICAqIGNvbnN0IGltZyA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdteUltYWdlJykgYXMgSFRNTEltYWdlRWxlbWVudDtcbiAgICogYXdhaXQgdGV4dHVyZS5nZW5lcmF0ZVRleHR1cmVGcm9tSW1hZ2UoaW1nLCB7IGdlbmVyYXRlTWlwbWFwOiBmYWxzZSB9KTtcbiAgICogYGBgXG4gICAqL1xuICBhc3luYyBnZW5lcmF0ZVRleHR1cmVGcm9tSW1hZ2UoXG4gICAgaW1hZ2U6IEhUTUxJbWFnZUVsZW1lbnQsXG4gICAge1xuICAgICAgbGV2ZWwgPSAwLFxuICAgICAgaW50ZXJuYWxGb3JtYXQgPSBUZXh0dXJlRm9ybWF0LlJHQkE4LFxuICAgICAgZm9ybWF0ID0gUGl4ZWxGb3JtYXQuUkdCQSxcbiAgICAgIHR5cGUgPSBDb21wb25lbnRUeXBlLlVuc2lnbmVkQnl0ZSxcbiAgICAgIGdlbmVyYXRlTWlwbWFwID0gdHJ1ZSxcbiAgICB9ID0ge31cbiAgKSB7XG4gICAgdGhpcy5fX3N0YXJ0ZWRUb0xvYWQgPSB0cnVlO1xuICAgIGlmICghKGltYWdlIGluc3RhbmNlb2YgSFRNTEltYWdlRWxlbWVudCkpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignVW5zdXBwb3J0ZWQgaW1hZ2UgdHlwZS4nKTtcbiAgICB9XG5cbiAgICBhd2FpdCB0aGlzLl9fZ2VuZXJhdGVUZXh0dXJlRnJvbUxvYWRlZEltYWdlKGltYWdlLCB7XG4gICAgICBsZXZlbCxcbiAgICAgIGludGVybmFsRm9ybWF0LFxuICAgICAgZm9ybWF0LFxuICAgICAgdHlwZSxcbiAgICAgIGdlbmVyYXRlTWlwbWFwLFxuICAgIH0pO1xuICAgIHRoaXMuX191cmkgPSBpbWFnZS5zcmM7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIGEgdGV4dHVyZSBieSBsb2FkaW5nIGFuIGltYWdlIGZyb20gYSBVUkwuXG4gICAqIFN1cHBvcnRzIGJvdGggcmVndWxhciBVUkxzIGFuZCBkYXRhIFVSSXMuIEZvciBleHRlcm5hbCBVUkxzLCBDT1JTIGlzIGhhbmRsZWQgYXV0b21hdGljYWxseS5cbiAgICpcbiAgICogQHBhcmFtIGltYWdlVXJpIC0gVGhlIFVSTCBvciBkYXRhIFVSSSBvZiB0aGUgaW1hZ2UgdG8gbG9hZFxuICAgKiBAcGFyYW0gb3B0aW9ucyAtIENvbmZpZ3VyYXRpb24gb3B0aW9ucyBmb3IgdGV4dHVyZSBnZW5lcmF0aW9uXG4gICAqIEBwYXJhbSBvcHRpb25zLmxldmVsIC0gTWlwIGxldmVsIChkZWZhdWx0OiAwKVxuICAgKiBAcGFyYW0gb3B0aW9ucy5pbnRlcm5hbEZvcm1hdCAtIEludGVybmFsIHRleHR1cmUgZm9ybWF0IChkZWZhdWx0OiBSR0JBOClcbiAgICogQHBhcmFtIG9wdGlvbnMuZm9ybWF0IC0gUGl4ZWwgZm9ybWF0IChkZWZhdWx0OiBSR0JBKVxuICAgKiBAcGFyYW0gb3B0aW9ucy50eXBlIC0gQ29tcG9uZW50IHR5cGUgKGRlZmF1bHQ6IFVuc2lnbmVkQnl0ZSlcbiAgICogQHBhcmFtIG9wdGlvbnMuZ2VuZXJhdGVNaXBtYXAgLSBXaGV0aGVyIHRvIGdlbmVyYXRlIG1pcG1hcHMgKGRlZmF1bHQ6IHRydWUpXG4gICAqIEByZXR1cm5zIFByb21pc2UgdGhhdCByZXNvbHZlcyB3aGVuIHRleHR1cmUgaXMgbG9hZGVkIGFuZCByZWFkeVxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIGNvbnN0IHRleHR1cmUgPSBuZXcgVGV4dHVyZSgpO1xuICAgKiBhd2FpdCB0ZXh0dXJlLmdlbmVyYXRlVGV4dHVyZUZyb21VcmwoJ2h0dHBzOi8vZXhhbXBsZS5jb20vaW1hZ2UuanBnJyk7XG4gICAqIGBgYFxuICAgKi9cbiAgYXN5bmMgZ2VuZXJhdGVUZXh0dXJlRnJvbVVybChcbiAgICBpbWFnZVVyaTogc3RyaW5nLFxuICAgIHtcbiAgICAgIGxldmVsID0gMCxcbiAgICAgIGludGVybmFsRm9ybWF0ID0gVGV4dHVyZUZvcm1hdC5SR0JBOCxcbiAgICAgIGZvcm1hdCA9IFBpeGVsRm9ybWF0LlJHQkEsXG4gICAgICB0eXBlID0gQ29tcG9uZW50VHlwZS5VbnNpZ25lZEJ5dGUsXG4gICAgICBnZW5lcmF0ZU1pcG1hcCA9IHRydWUsXG4gICAgfSA9IHt9XG4gICkge1xuICAgIHRoaXMuX191cmkgPSBpbWFnZVVyaTtcbiAgICB0aGlzLl9fc3RhcnRlZFRvTG9hZCA9IHRydWU7XG4gICAgcmV0dXJuIG5ldyBQcm9taXNlKChyZXNvbHZlLCBfcmVqZWN0KSA9PiB7XG4gICAgICB0aGlzLl9faW1nID0gbmV3IEltYWdlKCk7XG4gICAgICBpZiAoIWltYWdlVXJpLm1hdGNoKC9eZGF0YTovKSkge1xuICAgICAgICB0aGlzLl9faW1nLmNyb3NzT3JpZ2luID0gJ0Fub255bW91cyc7XG4gICAgICB9XG4gICAgICB0aGlzLl9faW1nLm9ubG9hZCA9ICgpID0+IHtcbiAgICAgICAgY29uc3QgaW1nID0gdGhpcy5fX2ltZyE7XG5cbiAgICAgICAgKGFzeW5jICgpID0+IHtcbiAgICAgICAgICBpZiAoIShpbWcgaW5zdGFuY2VvZiBIVE1MSW1hZ2VFbGVtZW50KSkge1xuICAgICAgICAgICAgdGhyb3cgbmV3IEVycm9yKCdVbnN1cHBvcnRlZCBpbWFnZSB0eXBlJyk7XG4gICAgICAgICAgfVxuICAgICAgICAgIGF3YWl0IHRoaXMuX19nZW5lcmF0ZVRleHR1cmVGcm9tTG9hZGVkSW1hZ2UoaW1nLCB7XG4gICAgICAgICAgICBsZXZlbCxcbiAgICAgICAgICAgIGludGVybmFsRm9ybWF0LFxuICAgICAgICAgICAgZm9ybWF0LFxuICAgICAgICAgICAgdHlwZSxcbiAgICAgICAgICAgIGdlbmVyYXRlTWlwbWFwLFxuICAgICAgICAgIH0pO1xuICAgICAgICAgIHJlc29sdmUoKTtcbiAgICAgICAgfSkoKTtcbiAgICAgIH07XG5cbiAgICAgIHRoaXMuX19pbWcuc3JjID0gaW1hZ2VVcmk7XG4gICAgfSkgYXMgUHJvbWlzZTx2b2lkPjtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgYSAxeDEgcGl4ZWwgdGV4dHVyZSB3aXRoIGEgc29saWQgY29sb3IuXG4gICAqIFVzZWZ1bCBmb3IgY3JlYXRpbmcgcGxhY2Vob2xkZXIgdGV4dHVyZXMgb3Igc29saWQgY29sb3IgbWF0ZXJpYWxzLlxuICAgKlxuICAgKiBAcGFyYW0gcmdiYVN0ciAtIENTUyBjb2xvciBzdHJpbmcgaW4gcmdiYSBmb3JtYXQgKGRlZmF1bHQ6ICdyZ2JhKDI1NSwyNTUsMjU1LDEpJylcbiAgICogQHJldHVybnMgUHJvbWlzZSB0aGF0IHJlc29sdmVzIHdoZW4gdGV4dHVyZSBpcyByZWFkeVxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIGNvbnN0IHRleHR1cmUgPSBuZXcgVGV4dHVyZSgpO1xuICAgKiBhd2FpdCB0ZXh0dXJlLmdlbmVyYXRlMXgxVGV4dHVyZUZyb20oJ3JnYmEoMjU1LDAsMCwxKScpOyAvLyBSZWQgdGV4dHVyZVxuICAgKiBgYGBcbiAgICovXG4gIGFzeW5jIGdlbmVyYXRlMXgxVGV4dHVyZUZyb20ocmdiYVN0ciA9ICdyZ2JhKDI1NSwyNTUsMjU1LDEpJykge1xuICAgIGNvbnN0IGNhbnZhcyA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ2NhbnZhcycpO1xuICAgIGNhbnZhcy53aWR0aCA9IDE7XG4gICAgY2FudmFzLmhlaWdodCA9IDE7XG4gICAgdGhpcy5fX3dpZHRoID0gMTtcbiAgICB0aGlzLl9faGVpZ2h0ID0gMTtcbiAgICBjb25zdCBjdHggPSBjYW52YXMuZ2V0Q29udGV4dCgnMmQnKTtcbiAgICBpZiAoY3R4ID09IG51bGwpIHtcbiAgICAgIExvZ2dlci5kZWZhdWx0LmVycm9yKCdGYWlsZWQgdG8gZ2V0IGNhbnZhcyBjb250ZXh0LicpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjdHguZmlsbFN0eWxlID0gcmdiYVN0cjtcbiAgICBjdHguZmlsbFJlY3QoMCwgMCwgMSwgMSk7XG5cbiAgICBjb25zdCBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUuY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgY29uc3QgdGV4dHVyZUhhbmRsZSA9IGF3YWl0IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5LmNyZWF0ZVRleHR1cmVGcm9tSW1hZ2VCaXRtYXBEYXRhKGNhbnZhcywge1xuICAgICAgbGV2ZWw6IDAsXG4gICAgICBpbnRlcm5hbEZvcm1hdDogVGV4dHVyZUZvcm1hdC5SR0JBOCxcbiAgICAgIHdpZHRoOiAxLFxuICAgICAgaGVpZ2h0OiAxLFxuICAgICAgYm9yZGVyOiAwLFxuICAgICAgZm9ybWF0OiBQaXhlbEZvcm1hdC5SR0JBLFxuICAgICAgdHlwZTogQ29tcG9uZW50VHlwZS5VbnNpZ25lZEJ5dGUsXG4gICAgICBnZW5lcmF0ZU1pcG1hcDogZmFsc2UsXG4gICAgfSk7XG5cbiAgICB0aGlzLl9fc2V0VGV4dHVyZVJlc291cmNlVWlkQW5kVmlldyh0ZXh0dXJlSGFuZGxlKTtcbiAgICB0aGlzLl9faXNUZXh0dXJlUmVhZHkgPSB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlcyBhIHNoZWVuIGxvb2t1cCB0YWJsZSB0ZXh0dXJlIGZyb20gZW1iZWRkZWQgZGF0YSBVUkkuXG4gICAqIFRoaXMgaXMgdXNlZCBmb3IgcGh5c2ljYWxseS1iYXNlZCByZW5kZXJpbmcgKFBCUikgc2hlZW4gY2FsY3VsYXRpb25zLlxuICAgKiBUaGUgUEJSIG1vZHVsZSAod2hpY2ggY29udGFpbnMgdGhlIGltYWdlIGRhdGEpIGlzIGxvYWRlZCBvbiBkZW1hbmQgYW5kIG9ubHkgb25jZS5cbiAgICpcbiAgICogQHJldHVybnMgUHJvbWlzZSB0aGF0IHJlc29sdmVzIHdoZW4gdGV4dHVyZSBpcyByZWFkeVxuICAgKi9cbiAgYXN5bmMgZ2VuZXJhdGVTaGVlbkx1dFRleHR1cmVGcm9tRGF0YVVyaSgpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBpZiAodGhpcy5fX2lzVGV4dHVyZVJlYWR5KSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGlmICh0aGlzLl9fc2hlZW5MdXRMb2FkUHJvbWlzZSA9PSBudWxsKSB7XG4gICAgICB0aGlzLl9fc2hlZW5MdXRMb2FkUHJvbWlzZSA9IHRoaXMuX19nZW5lcmF0ZVNoZWVuTHV0VGV4dHVyZUZyb21EYXRhVXJpKCk7XG4gICAgfVxuICAgIGF3YWl0IHRoaXMuX19zaGVlbkx1dExvYWRQcm9taXNlO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBfX2dlbmVyYXRlU2hlZW5MdXRUZXh0dXJlRnJvbURhdGFVcmkoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgY29uc3QgbW9kdWxlTmFtZSA9ICdwYnInO1xuICAgIGNvbnN0IG1vZHVsZU1hbmFnZXIgPSBNb2R1bGVNYW5hZ2VyLmdldEluc3RhbmNlKCk7XG4gICAgY29uc3QgcGJyTW9kdWxlID0gKGF3YWl0IG1vZHVsZU1hbmFnZXIubG9hZE1vZHVsZShtb2R1bGVOYW1lKSkgYXMgeyBzaGVlbl9FX2FuZF9ER1Rlcm06IHN0cmluZyB9O1xuICAgIGNvbnN0IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS5jZ0FwaVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBpZiAoY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgPT0gbnVsbCkge1xuICAgICAgTG9nZ2VyLmRlZmF1bHQuZXJyb3IoJ0ZhaWxlZCB0byBnZXQgQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuJyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IHRleHR1cmVIYW5kbGUgPSBhd2FpdCBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeS5jcmVhdGVUZXh0dXJlRnJvbURhdGFVcmkocGJyTW9kdWxlLnNoZWVuX0VfYW5kX0RHVGVybSwge1xuICAgICAgbGV2ZWw6IDAsXG4gICAgICBpbnRlcm5hbEZvcm1hdDogVGV4dHVyZUZvcm1hdC5SR0JBOCxcbiAgICAgIGJvcmRlcjogMCxcbiAgICAgIGZvcm1hdDogUGl4ZWxGb3JtYXQuUkdCQSxcbiAgICAgIHR5cGU6IENvbXBvbmVudFR5cGUuVW5zaWduZWRCeXRlLFxuICAgICAgZ2VuZXJhdGVNaXBtYXA6IGZhbHNlLFxuICAgIH0pO1xuICAgIHRoaXMuX19zZXRUZXh0dXJlUmVzb3VyY2VVaWRBbmRWaWV3KHRleHR1cmVIYW5kbGUpO1xuICAgIHRoaXMuX19pc1RleHR1cmVSZWFkeSA9IHRydWU7XG4gIH1cblxuICAvKipcbiAgICogQWxsb2NhdGVzIGFuIGVtcHR5IHRleHR1cmUgd2l0aCBzcGVjaWZpZWQgZGltZW5zaW9ucyBhbmQgZm9ybWF0LlxuICAgKiBUaGUgdGV4dHVyZSBjYW4gYmUgZmlsbGVkIHdpdGggZGF0YSBsYXRlciB1c2luZyBsb2FkSW1hZ2VUb01pcExldmVsLlxuICAgKlxuICAgKiBAcGFyYW0gZGVzYyAtIFRleHR1cmUgYWxsb2NhdGlvbiBkZXNjcmlwdG9yXG4gICAqIEBwYXJhbSBkZXNjLm1pcExldmVsQ291bnQgLSBOdW1iZXIgb2YgbWlwIGxldmVscyAoYXV0by1jYWxjdWxhdGVkIGlmIG5vdCBwcm92aWRlZClcbiAgICogQHBhcmFtIGRlc2Mud2lkdGggLSBUZXh0dXJlIHdpZHRoIGluIHBpeGVsc1xuICAgKiBAcGFyYW0gZGVzYy5oZWlnaHQgLSBUZXh0dXJlIGhlaWdodCBpbiBwaXhlbHNcbiAgICogQHBhcmFtIGRlc2MuZm9ybWF0IC0gVGV4dHVyZSBmb3JtYXRcbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHlwZXNjcmlwdFxuICAgKiBjb25zdCB0ZXh0dXJlID0gbmV3IFRleHR1cmUoKTtcbiAgICogdGV4dHVyZS5hbGxvY2F0ZSh7XG4gICAqICAgd2lkdGg6IDUxMixcbiAgICogICBoZWlnaHQ6IDUxMixcbiAgICogICBmb3JtYXQ6IFRleHR1cmVGb3JtYXQuUkdCQThcbiAgICogfSk7XG4gICAqIGBgYFxuICAgKi9cbiAgYWxsb2NhdGUoZGVzYzogeyBtaXBMZXZlbENvdW50PzogQ291bnQ7IHdpZHRoOiBudW1iZXI7IGhlaWdodDogbnVtYmVyOyBmb3JtYXQ6IFRleHR1cmVGb3JtYXRFbnVtIH0pIHtcbiAgICBjb25zdCBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUuY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk7XG5cbiAgICBkZXNjLm1pcExldmVsQ291bnQgPSBkZXNjLm1pcExldmVsQ291bnQgPz8gTWF0aFV0aWwuZ2V0TWlwTGV2ZWxDb3VudChkZXNjLndpZHRoLCBkZXNjLmhlaWdodCk7XG5cbiAgICBjb25zdCB0ZXh0dXJlID0gY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkuYWxsb2NhdGVUZXh0dXJlKHtcbiAgICAgIG1pcExldmVsQ291bnQ6IGRlc2MubWlwTGV2ZWxDb3VudCxcbiAgICAgIHdpZHRoOiBkZXNjLndpZHRoLFxuICAgICAgaGVpZ2h0OiBkZXNjLmhlaWdodCxcbiAgICAgIGZvcm1hdDogZGVzYy5mb3JtYXQsXG4gICAgfSk7XG5cbiAgICB0aGlzLl9fd2lkdGggPSBkZXNjLndpZHRoO1xuICAgIHRoaXMuX19oZWlnaHQgPSBkZXNjLmhlaWdodDtcbiAgICB0aGlzLl9fbWlwTGV2ZWxDb3VudCA9IGRlc2MubWlwTGV2ZWxDb3VudDtcbiAgICB0aGlzLl9faW50ZXJuYWxGb3JtYXQgPSBkZXNjLmZvcm1hdDtcbiAgICB0aGlzLl9fc2V0VGV4dHVyZVJlc291cmNlVWlkQW5kVmlldyh0ZXh0dXJlLCBkZXNjLmZvcm1hdCA9PT0gVGV4dHVyZUZvcm1hdC5TUkdCOF9BTFBIQTgpO1xuICB9XG5cbiAgLyoqXG4gICAqIExvYWRzIGltYWdlIGRhdGEgdG8gYSBzcGVjaWZpYyBtaXAgbGV2ZWwgb2YgYW4gYWxsb2NhdGVkIHRleHR1cmUuXG4gICAqIFRoZSB0ZXh0dXJlIG11c3QgYmUgYWxsb2NhdGVkIGZpcnN0IHVzaW5nIHRoZSBhbGxvY2F0ZSBtZXRob2QuXG4gICAqXG4gICAqIEBwYXJhbSBkZXNjIC0gRGVzY3JpcHRvciBjb250YWluaW5nIGltYWdlIGRhdGEgYW5kIHRhcmdldCBsb2NhdGlvblxuICAgKiBAcmV0dXJucyBQcm9taXNlIHRoYXQgcmVzb2x2ZXMgd2hlbiBkYXRhIGlzIGxvYWRlZFxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIGF3YWl0IHRleHR1cmUubG9hZEltYWdlVG9NaXBMZXZlbCh7XG4gICAqICAgbWlwTGV2ZWw6IDAsXG4gICAqICAgeE9mZnNldDogMCxcbiAgICogICB5T2Zmc2V0OiAwLFxuICAgKiAgIHdpZHRoOiAyNTYsXG4gICAqICAgaGVpZ2h0OiAyNTYsXG4gICAqICAgZGF0YTogaW1hZ2VEYXRhLFxuICAgKiAgIHJvd1NpemVCeVBpeGVsOiAyNTYsXG4gICAqICAgdHlwZTogQ29tcG9uZW50VHlwZS5VbnNpZ25lZEJ5dGVcbiAgICogfSk7XG4gICAqIGBgYFxuICAgKi9cbiAgYXN5bmMgbG9hZEltYWdlVG9NaXBMZXZlbChkZXNjOiBMb2FkSW1hZ2VUb01pcExldmVsRGVzY3JpcHRvcikge1xuICAgIGNvbnN0IHdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS5jZ0FwaVJlc291cmNlUmVwb3NpdG9yeTtcblxuICAgIGF3YWl0IHdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5LmxvYWRJbWFnZVRvTWlwTGV2ZWxPZlRleHR1cmUyRCh7XG4gICAgICBtaXBMZXZlbDogZGVzYy5taXBMZXZlbCxcbiAgICAgIHRleHR1cmVVaWQ6IHRoaXMuX3RleHR1cmVSZXNvdXJjZVVpZCxcbiAgICAgIGZvcm1hdDogdGhpcy5fX2ludGVybmFsRm9ybWF0LFxuICAgICAgdHlwZTogZGVzYy50eXBlLFxuICAgICAgeE9mZnNldDogZGVzYy54T2Zmc2V0LFxuICAgICAgeU9mZnNldDogZGVzYy55T2Zmc2V0LFxuICAgICAgd2lkdGg6IGRlc2Mud2lkdGgsXG4gICAgICBoZWlnaHQ6IGRlc2MuaGVpZ2h0LFxuICAgICAgcm93U2l6ZUJ5UGl4ZWw6IGRlc2Mucm93U2l6ZUJ5UGl4ZWwsXG4gICAgICBkYXRhOiBkZXNjLmRhdGEsXG4gICAgfSk7XG5cbiAgICBpZiAoZGVzYy5taXBMZXZlbCA9PT0gMCkge1xuICAgICAgdGhpcy5fX2lzVGV4dHVyZVJlYWR5ID0gdHJ1ZTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIGEgY29tcHJlc3NlZCB0ZXh0dXJlIGZyb20gcmF3IHR5cGVkIGFycmF5IGRhdGEuXG4gICAqXG4gICAqIEBwYXJhbSB0eXBlZEFycmF5IC0gVGhlIGNvbXByZXNzZWQgdGV4dHVyZSBkYXRhXG4gICAqIEBwYXJhbSB3aWR0aCAtIFRleHR1cmUgd2lkdGggaW4gcGl4ZWxzXG4gICAqIEBwYXJhbSBoZWlnaHQgLSBUZXh0dXJlIGhlaWdodCBpbiBwaXhlbHNcbiAgICogQHBhcmFtIGNvbXByZXNzaW9uVGV4dHVyZVR5cGUgLSBUeXBlIG9mIGNvbXByZXNzaW9uIHVzZWRcbiAgICogQHJldHVybnMgUHJvbWlzZSB0aGF0IHJlc29sdmVzIHdoZW4gdGV4dHVyZSBpcyByZWFkeVxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIGNvbnN0IHRleHR1cmUgPSBuZXcgVGV4dHVyZSgpO1xuICAgKiBhd2FpdCB0ZXh0dXJlLmdlbmVyYXRlQ29tcHJlc3NlZFRleHR1cmVGcm9tVHlwZWRBcnJheShcbiAgICogICBjb21wcmVzc2VkRGF0YSxcbiAgICogICA1MTIsXG4gICAqICAgNTEyLFxuICAgKiAgIENvbXByZXNzaW9uVGV4dHVyZVR5cGUuUzNUQ19EWFQxXG4gICAqICk7XG4gICAqIGBgYFxuICAgKi9cbiAgYXN5bmMgZ2VuZXJhdGVDb21wcmVzc2VkVGV4dHVyZUZyb21UeXBlZEFycmF5KFxuICAgIHR5cGVkQXJyYXk6IFR5cGVkQXJyYXksXG4gICAgd2lkdGg6IG51bWJlcixcbiAgICBoZWlnaHQ6IG51bWJlcixcbiAgICBjb21wcmVzc2lvblRleHR1cmVUeXBlOiBDb21wcmVzc2lvblRleHR1cmVUeXBlRW51bVxuICApIHtcbiAgICB0aGlzLl9fd2lkdGggPSB3aWR0aDtcbiAgICB0aGlzLl9faGVpZ2h0ID0gaGVpZ2h0O1xuXG4gICAgY29uc3QgdGV4dHVyZURhdGEgPSB7XG4gICAgICBsZXZlbDogMCxcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgYnVmZmVyOiB0eXBlZEFycmF5LFxuICAgIH0gYXMgVGV4dHVyZURhdGE7XG5cbiAgICBjb25zdCBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUuY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgY29uc3QgdGV4dHVyZUhhbmRsZSA9IGF3YWl0IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5LmNyZWF0ZUNvbXByZXNzZWRUZXh0dXJlKFt0ZXh0dXJlRGF0YV0sIGNvbXByZXNzaW9uVGV4dHVyZVR5cGUpO1xuXG4gICAgdGhpcy5fX3NldFRleHR1cmVSZXNvdXJjZVVpZEFuZFZpZXcodGV4dHVyZUhhbmRsZSwgaXNTcmdiQ29tcHJlc3Npb25UZXh0dXJlVHlwZShjb21wcmVzc2lvblRleHR1cmVUeXBlKSk7XG4gICAgdGhpcy5fX2lzVGV4dHVyZVJlYWR5ID0gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgYSBjb21wcmVzc2VkIHRleHR1cmUgd2l0aCBtaXBtYXBzIGZyb20gYW4gYXJyYXkgb2YgdGV4dHVyZSBkYXRhLlxuICAgKiBFYWNoIFRleHR1cmVEYXRhIG9iamVjdCByZXByZXNlbnRzIGEgZGlmZmVyZW50IG1pcCBsZXZlbC5cbiAgICpcbiAgICogQHBhcmFtIHRleHR1cmVEYXRhQXJyYXkgLSBBcnJheSBvZiB0ZXh0dXJlIGRhdGEgZm9yIGRpZmZlcmVudCBtaXAgbGV2ZWxzXG4gICAqIEBwYXJhbSBjb21wcmVzc2lvblRleHR1cmVUeXBlIC0gVHlwZSBvZiBjb21wcmVzc2lvbiB1c2VkXG4gICAqIEByZXR1cm5zIFByb21pc2UgdGhhdCByZXNvbHZlcyB3aGVuIHRleHR1cmUgaXMgcmVhZHlcbiAgICogQHRocm93cyBFcnJvciBpZiBsZXZlbCAwIHRleHR1cmUgZGF0YSBpcyBub3QgZm91bmRcbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHlwZXNjcmlwdFxuICAgKiBjb25zdCB0ZXh0dXJlID0gbmV3IFRleHR1cmUoKTtcbiAgICogY29uc3QgbWlwbWFwRGF0YSA9IFtcbiAgICogICB7IGxldmVsOiAwLCB3aWR0aDogNTEyLCBoZWlnaHQ6IDUxMiwgYnVmZmVyOiBsZXZlbDBEYXRhIH0sXG4gICAqICAgeyBsZXZlbDogMSwgd2lkdGg6IDI1NiwgaGVpZ2h0OiAyNTYsIGJ1ZmZlcjogbGV2ZWwxRGF0YSB9LFxuICAgKiAgIC8vIC4uLiBtb3JlIGxldmVsc1xuICAgKiBdO1xuICAgKiBhd2FpdCB0ZXh0dXJlLmdlbmVyYXRlQ29tcHJlc3NlZFRleHR1cmVXaXRoTWlwbWFwRnJvbVR5cGVkQXJyYXkoXG4gICAqICAgbWlwbWFwRGF0YSxcbiAgICogICBDb21wcmVzc2lvblRleHR1cmVUeXBlLlMzVENfRFhUMVxuICAgKiApO1xuICAgKiBgYGBcbiAgICovXG4gIGFzeW5jIGdlbmVyYXRlQ29tcHJlc3NlZFRleHR1cmVXaXRoTWlwbWFwRnJvbVR5cGVkQXJyYXkoXG4gICAgdGV4dHVyZURhdGFBcnJheTogVGV4dHVyZURhdGFbXSxcbiAgICBjb21wcmVzc2lvblRleHR1cmVUeXBlOiBDb21wcmVzc2lvblRleHR1cmVUeXBlRW51bVxuICApIHtcbiAgICBjb25zdCBvcmlnaW5hbFRleHR1cmVEYXRhID0gdGV4dHVyZURhdGFBcnJheS5maW5kKHRleHR1cmVEYXRhID0+IHRleHR1cmVEYXRhLmxldmVsID09PSAwKTtcbiAgICBpZiAob3JpZ2luYWxUZXh0dXJlRGF0YSA9PSBudWxsKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ3RleHR1cmUgZGF0YSB3aXRoIGxldmVsIDAgaXMgbm90IGZvdW5kJyk7XG4gICAgfVxuXG4gICAgdGhpcy5fX3dpZHRoID0gb3JpZ2luYWxUZXh0dXJlRGF0YS53aWR0aDtcbiAgICB0aGlzLl9faGVpZ2h0ID0gb3JpZ2luYWxUZXh0dXJlRGF0YS5oZWlnaHQ7XG5cbiAgICBjb25zdCBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUuY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgY29uc3QgdGV4dHVyZUhhbmRsZSA9IGF3YWl0IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5LmNyZWF0ZUNvbXByZXNzZWRUZXh0dXJlKFxuICAgICAgdGV4dHVyZURhdGFBcnJheSxcbiAgICAgIGNvbXByZXNzaW9uVGV4dHVyZVR5cGVcbiAgICApO1xuXG4gICAgdGhpcy5fX3NldFRleHR1cmVSZXNvdXJjZVVpZEFuZFZpZXcodGV4dHVyZUhhbmRsZSwgaXNTcmdiQ29tcHJlc3Npb25UZXh0dXJlVHlwZShjb21wcmVzc2lvblRleHR1cmVUeXBlKSk7XG4gICAgdGhpcy5fX2lzVGV4dHVyZVJlYWR5ID0gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgbWlwbWFwcyBmb3IgdGhlIHRleHR1cmUgYXV0b21hdGljYWxseS5cbiAgICogVGhlIHRleHR1cmUgbXVzdCBhbHJlYWR5IGJlIGxvYWRlZCBhbmQgcmVhZHkgYmVmb3JlIGNhbGxpbmcgdGhpcyBtZXRob2QuXG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIGBgYHR5cGVzY3JpcHRcbiAgICogY29uc3QgdGV4dHVyZSA9IG5ldyBUZXh0dXJlKCk7XG4gICAqIGF3YWl0IHRleHR1cmUuZ2VuZXJhdGVUZXh0dXJlRnJvbVVybCgnaW1hZ2UuanBnJywgeyBnZW5lcmF0ZU1pcG1hcDogZmFsc2UgfSk7XG4gICAqIHRleHR1cmUuZ2VuZXJhdGVNaXBtYXBzKCk7IC8vIEdlbmVyYXRlIG1pcG1hcHMgbWFudWFsbHlcbiAgICogYGBgXG4gICAqL1xuICBnZW5lcmF0ZU1pcG1hcHMoKSB7XG4gICAgY29uc3QgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLmNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5LmdlbmVyYXRlTWlwbWFwczJkKHRoaXMuX3RleHR1cmVSZXNvdXJjZVVpZCwgdGhpcy5fX3dpZHRoLCB0aGlzLl9faGVpZ2h0KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbXBvcnRzIGFuIGV4aXN0aW5nIFdlYkdMIHRleHR1cmUgZGlyZWN0bHkgd2l0aG91dCBjb3B5aW5nIGRhdGEuXG4gICAqIFRoaXMgaXMgdXNlZnVsIGZvciBpbnRlZ3JhdGluZyB3aXRoIGV4dGVybmFsIFdlYkdMIGNvZGUgb3IgbGlicmFyaWVzLlxuICAgKlxuICAgKiBAcGFyYW0gd2ViR0xUZXh0dXJlIC0gVGhlIFdlYkdMIHRleHR1cmUgb2JqZWN0IHRvIGltcG9ydFxuICAgKiBAcGFyYW0gd2lkdGggLSBUZXh0dXJlIHdpZHRoIGluIHBpeGVscyAoZGVmYXVsdDogMClcbiAgICogQHBhcmFtIGhlaWdodCAtIFRleHR1cmUgaGVpZ2h0IGluIHBpeGVscyAoZGVmYXVsdDogMClcbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHlwZXNjcmlwdFxuICAgKiBjb25zdCB0ZXh0dXJlID0gbmV3IFRleHR1cmUoKTtcbiAgICogY29uc3Qgd2ViZ2xUZXh0dXJlID0gZ2wuY3JlYXRlVGV4dHVyZSgpO1xuICAgKiAvLyAuLi4gc2V0IHVwIHdlYmdsVGV4dHVyZVxuICAgKiB0ZXh0dXJlLmltcG9ydFdlYkdMVGV4dHVyZURpcmVjdGx5KHdlYmdsVGV4dHVyZSwgNTEyLCA1MTIpO1xuICAgKiBgYGBcbiAgICovXG4gIGltcG9ydFdlYkdMVGV4dHVyZURpcmVjdGx5KHdlYkdMVGV4dHVyZTogV2ViR0xUZXh0dXJlLCB3aWR0aCA9IDAsIGhlaWdodCA9IDApIHtcbiAgICB0aGlzLl9fd2lkdGggPSB3aWR0aDtcbiAgICB0aGlzLl9faGVpZ2h0ID0gaGVpZ2h0O1xuICAgIGNvbnN0IHdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjb25zdCB0ZXh0dXJlID0gd2ViR0xSZXNvdXJjZVJlcG9zaXRvcnkuc2V0V2ViR0xUZXh0dXJlRGlyZWN0bHkod2ViR0xUZXh0dXJlKTtcbiAgICB0aGlzLl9fc2V0VGV4dHVyZVJlc291cmNlVWlkKHRleHR1cmUsIHRoaXMudW5pcXVlTmFtZSk7XG4gICAgdGhpcy5fX3N0YXJ0ZWRUb0xvYWQgPSB0cnVlO1xuICAgIHRoaXMuX19pc1RleHR1cmVSZWFkeSA9IHRydWU7XG4gIH1cblxuICAvKipcbiAgICogRGVzdHJveXMgdGhlIDNEIEFQSSByZXNvdXJjZXMgYXNzb2NpYXRlZCB3aXRoIHRoaXMgdGV4dHVyZS5cbiAgICogVGhpcyByZWxlYXNlcyBHUFUgbWVtb3J5IGFuZCBpbnZhbGlkYXRlcyB0aGUgdGV4dHVyZS5cbiAgICpcbiAgICogQHJldHVybnMgQWx3YXlzIHJldHVybnMgdHJ1ZVxuICAgKi9cbiAgZGVzdHJveTNEQVBJUmVzb3VyY2VzKCkge1xuICAgIFRleHR1cmUuX19kZWxldGVJbnRlcm5hbFRleHR1cmUodGhpcy5fX2VuZ2luZSwgdGhpcy5fdGV4dHVyZVJlc291cmNlVWlkKTtcbiAgICB0aGlzLl90ZXh0dXJlUmVzb3VyY2VVaWQgPSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZDtcbiAgICB0aGlzLl9zYW1wbGVyUmVzb3VyY2VVaWQgPSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZDtcbiAgICBpZiAodGhpcy5fcmVjb21tZW5kZWRUZXh0dXJlU2FtcGxlcikge1xuICAgICAgdGhpcy5fcmVjb21tZW5kZWRUZXh0dXJlU2FtcGxlci5kZXN0cm95KCk7XG4gICAgfVxuICAgIHRoaXMuX19pc1RleHR1cmVSZWFkeSA9IGZhbHNlO1xuICAgIHRoaXMuX19zdGFydGVkVG9Mb2FkID0gZmFsc2U7XG5cbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbnRlcm5hbCBtZXRob2QgdG8gZGVsZXRlIGEgdGV4dHVyZSByZXNvdXJjZSBmcm9tIHRoZSBncmFwaGljcyBBUEkuXG4gICAqIEBwYXJhbSB0ZXh0dXJlUmVzb3VyY2VVaWQgLSBUaGUgdGV4dHVyZSByZXNvdXJjZSBoYW5kbGUgdG8gZGVsZXRlXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2RlbGV0ZUludGVybmFsVGV4dHVyZShlbmdpbmU6IEVuZ2luZSwgdGV4dHVyZVJlc291cmNlVWlkOiBDR0FQSVJlc291cmNlSGFuZGxlKSB7XG4gICAgY29uc3QgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkgPSBlbmdpbmUuY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkuZGVsZXRlVGV4dHVyZSh0ZXh0dXJlUmVzb3VyY2VVaWQpO1xuICB9XG5cbiAgLyoqXG4gICAqIFN5bWJvbC5kaXNwb3NlIGltcGxlbWVudGF0aW9uIGZvciBhdXRvbWF0aWMgcmVzb3VyY2UgY2xlYW51cC5cbiAgICogQ2FsbGVkIGF1dG9tYXRpY2FsbHkgd2hlbiB1c2luZyAndXNpbmcnIGRlY2xhcmF0aW9ucyBpbiBUeXBlU2NyaXB0IDUuMisuXG4gICAqL1xuICBbU3ltYm9sLmRpc3Bvc2VdKCkge1xuICAgIExvZ2dlci5kZWZhdWx0LmRlYnVnKCdbU3ltYm9sLmRpc3Bvc2VdIGlzIGNhbGxlZCcpO1xuICAgIHRoaXMuZGVzdHJveSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIERlc3Ryb3lzIHRoZSB0ZXh0dXJlIGFuZCByZWxlYXNlcyBhbGwgYXNzb2NpYXRlZCByZXNvdXJjZXMuXG4gICAqIFRoaXMgaW5jbHVkZXMgR1BVIG1lbW9yeSwgZmluYWxpemF0aW9uIHJlZ2lzdHJ5IGVudHJpZXMsIGFuZCBvdGhlciBjbGVhbnVwLlxuICAgKiBBZnRlciBjYWxsaW5nIHRoaXMgbWV0aG9kLCB0aGUgdGV4dHVyZSBzaG91bGQgbm90IGJlIHVzZWQuXG4gICAqL1xuICBkZXN0cm95KCkge1xuICAgIHRoaXMuZGVzdHJveTNEQVBJUmVzb3VyY2VzKCk7XG4gICAgdGhpcy51bnJlZ2lzdGVyKCk7XG4gICAgVGV4dHVyZS5tYW5hZ2VkUmVnaXN0cnkudW5yZWdpc3Rlcih0aGlzKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTdGF0aWMgZmFjdG9yeSBtZXRob2QgdG8gY3JlYXRlIGFuZCBsb2FkIGEgdGV4dHVyZSBmcm9tIGEgVVJMLlxuICAgKiBUaGlzIGlzIGEgY29udmVuaWVuY2UgbWV0aG9kIHRoYXQgY29tYmluZXMgdGV4dHVyZSBjcmVhdGlvbiBhbmQgbG9hZGluZy5cbiAgICpcbiAgICogQHBhcmFtIHVyaSAtIFRoZSBVUkwgb3IgZGF0YSBVUkkgb2YgdGhlIGltYWdlIHRvIGxvYWRcbiAgICogQHBhcmFtIG9wdGlvbnMgLSBDb25maWd1cmF0aW9uIG9wdGlvbnMgZm9yIHRleHR1cmUgZ2VuZXJhdGlvblxuICAgKiBAcGFyYW0gb3B0aW9ucy5sZXZlbCAtIE1pcCBsZXZlbCAoZGVmYXVsdDogMClcbiAgICogQHBhcmFtIG9wdGlvbnMuaW50ZXJuYWxGb3JtYXQgLSBJbnRlcm5hbCB0ZXh0dXJlIGZvcm1hdCAoZGVmYXVsdDogUkdCQTgpXG4gICAqIEBwYXJhbSBvcHRpb25zLmZvcm1hdCAtIFBpeGVsIGZvcm1hdCAoZGVmYXVsdDogUkdCQSlcbiAgICogQHBhcmFtIG9wdGlvbnMudHlwZSAtIENvbXBvbmVudCB0eXBlIChkZWZhdWx0OiBVbnNpZ25lZEJ5dGUpXG4gICAqIEBwYXJhbSBvcHRpb25zLmdlbmVyYXRlTWlwbWFwIC0gV2hldGhlciB0byBnZW5lcmF0ZSBtaXBtYXBzIChkZWZhdWx0OiB0cnVlKVxuICAgKiBAcmV0dXJucyBQcm9taXNlIHRoYXQgcmVzb2x2ZXMgdG8gdGhlIGxvYWRlZCB0ZXh0dXJlXG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIGBgYHR5cGVzY3JpcHRcbiAgICogY29uc3QgdGV4dHVyZSA9IGF3YWl0IFRleHR1cmUubG9hZEZyb21VcmwoJ2h0dHBzOi8vZXhhbXBsZS5jb20vaW1hZ2UuanBnJywge1xuICAgKiAgIGdlbmVyYXRlTWlwbWFwOiBmYWxzZSxcbiAgICogICBmb3JtYXQ6IFBpeGVsRm9ybWF0LlJHQlxuICAgKiB9KTtcbiAgICogYGBgXG4gICAqL1xuICBzdGF0aWMgYXN5bmMgbG9hZEZyb21VcmwoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgdXJpOiBzdHJpbmcsXG4gICAge1xuICAgICAgbGV2ZWwgPSAwLFxuICAgICAgaW50ZXJuYWxGb3JtYXQgPSBUZXh0dXJlRm9ybWF0LlJHQkE4LFxuICAgICAgZm9ybWF0ID0gUGl4ZWxGb3JtYXQuUkdCQSxcbiAgICAgIHR5cGUgPSBDb21wb25lbnRUeXBlLlVuc2lnbmVkQnl0ZSxcbiAgICAgIGdlbmVyYXRlTWlwbWFwID0gdHJ1ZSxcbiAgICB9ID0ge31cbiAgKSB7XG4gICAgY29uc3QgdGV4dHVyZSA9IG5ldyBUZXh0dXJlKGVuZ2luZSk7XG4gICAgYXdhaXQgdGV4dHVyZS5nZW5lcmF0ZVRleHR1cmVGcm9tVXJsKHVyaSwge1xuICAgICAgbGV2ZWwsXG4gICAgICBpbnRlcm5hbEZvcm1hdCxcbiAgICAgIGZvcm1hdCxcbiAgICAgIHR5cGUsXG4gICAgICBnZW5lcmF0ZU1pcG1hcCxcbiAgICB9KTtcbiAgICByZXR1cm4gdGV4dHVyZTtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUdBLFNBQVMscUJBQXFCO0FBRTlCLFNBQVMsbUJBQXlDO0FBQ2xELFNBQVMscUJBQTZDO0FBRXRELFNBQVMsZ0JBQWdCO0FBQ3pCLFNBQVMsZ0JBQWdCO0FBQ3pCLFNBQVMsY0FBYztBQUV2QixTQUFTLCtCQUErQjtBQUV4QyxTQUFTLHFCQUFxQjtBQUM5QixTQUFTLHVCQUF1QjtBQUtoQyxTQUFTLDZCQUE2QixNQUEyQztBQUMvRSxTQUFPLEtBQUssSUFBSSxTQUFTLE1BQU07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QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUF1QkEsYUFBYSxZQUNYLFFBQ0EsS0FDQTtBQUFBLElBQ0UsUUFBUTtBQUFBLElBQ1IsaUJBQWlCLGNBQWM7QUFBQSxJQUMvQixTQUFTLFlBQVk7QUFBQSxJQUNyQixPQUFPLGNBQWM7QUFBQSxJQUNyQixpQkFBaUI7QUFBQSxFQUNuQixJQUFJLENBQUMsR0FDTDtBQUNBLFVBQU0sVUFBVSxJQUFJLFNBQVEsTUFBTTtBQUNsQyxVQUFNLFFBQVEsdUJBQXVCLEtBQUs7QUFBQSxNQUN4QztBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxJQUNGLENBQUM7QUFDRCxXQUFPO0FBQUEsRUFDVDtBQUNGO0FBenRCYSxTQUlJVixLQUFvQjtBQUp4QixTQW1CSSxrQkFDYixJQUFJLHFCQUFpRCxZQUFVO0FBQzdELFNBQU8sUUFBUTtBQUFBLElBQ2IsNEJBQTRCLE9BQU8sVUFBVTtBQUFBLEVBQy9DO0FBQ0EsV0FBUVUsR0FBd0IsT0FBTyxRQUFRLE9BQU8sa0JBQWtCO0FBQzFFLENBQUM7QUF6QkUsSUFBTSxVQUFOOyIsCiAgIm5hbWVzIjogWyJfX3NldFRleHR1cmVSZXNvdXJjZVVpZCIsICJfX2VuZ2luZSIsICJfX3NldFRleHR1cmVSZXNvdXJjZVVpZEFuZFZpZXciLCAiX19nZW5lcmF0ZVRleHR1cmVGcm9tTG9hZGVkSW1hZ2UiLCAiX19odG1sSW1hZ2VFbGVtZW50IiwgIl9faGFzVHJhbnNwYXJlbnRQaXhlbHMiLCAiX193aWR0aCIsICJfX2hlaWdodCIsICJfX2lzVGV4dHVyZVJlYWR5IiwgIl9fc3RhcnRlZFRvTG9hZCIsICJfX2xvYWRlZEJhc2lzRnVuYyIsICJfX2Jhc2lzTG9hZFByb21pc2UiLCAiX19CYXNpc0ZpbGUiLCAiX19zZXRCYXNpc1RleHR1cmUiLCAiX191cmkiLCAiX19pbWciLCAiX19zaGVlbkx1dExvYWRQcm9taXNlIiwgIl9fZ2VuZXJhdGVTaGVlbkx1dFRleHR1cmVGcm9tRGF0YVVyaSIsICJfX21pcExldmVsQ291bnQiLCAiX19pbnRlcm5hbEZvcm1hdCIsICJfX2RlbGV0ZUludGVybmFsVGV4dHVyZSJdCn0K
