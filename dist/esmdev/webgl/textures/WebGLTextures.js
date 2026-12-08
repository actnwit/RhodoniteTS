// src/webgl/textures/WebGLTextures.ts
import { MathUtil } from "../../foundation/math/MathUtil.js";
import { Logger } from "../../foundation/misc/Logger.js";
import { MiscUtil } from "../../foundation/misc/MiscUtil.js";
import { GL_TEXTURE_2D } from "../../types/WebGLConstants.js";
import { readColorAttachmentAsRgba8, withReadFramebuffer } from "./readColorAttachmentAsRgba8.js";
import { WebGLCompressedTextures } from "./WebGLCompressedTextures.js";
import { WebGLSamplers } from "./WebGLSamplers.js";
import { WebGLTextureUploads } from "./WebGLTextureUploads.js";
var WebGLTextures = class {
  constructor(resources) {
    this.WC = resources;
    this.KG = new WebGLCompressedTextures({
      getContextWrapper: () => this.WC.getContextWrapper(),
      registerResource: (obj) => this.WC.registerResource(obj)
    });
    this.IG = new WebGLSamplers({
      getContextWrapper: () => this.WC.getContextWrapper(),
      registerResource: (obj) => this.WC.registerResource(obj)
    });
    this.JG = new WebGLTextureUploads({
      getContextWrapper: () => this.WC.getContextWrapper(),
      registerResource: (obj) => this.WC.registerResource(obj),
      getWebGLResource: (handle) => this.WC.getWebGLResource(handle),
      generateMipmapsAndUnbind: (gl, width, height, generateMipmap) => this.LG(gl, width, height, generateMipmap)
    });
  }
  get VC() {
    return this.WC.getContextWrapper();
  }
  _C(obj) {
    return this.WC.registerResource(obj);
  }
  getWebGLResource(handle) {
    return this.WC.getWebGLResource(handle);
  }
  /**
   * Creates a 2D texture with immutable storage using texStorage2D.
   * This method allocates texture storage with the specified parameters.
   *
   * @param params - Configuration object for texture creation
   * @param params.levels - Number of mipmap levels to allocate
   * @param params.internalFormat - Internal format of the texture
   * @param params.width - Width of the texture
   * @param params.height - Height of the texture
   * @returns The handle of the created texture
   */
  createTexStorage2D({
    levels,
    internalFormat,
    width,
    height
  }) {
    const gl = this.VC.getRawContextAsWebGL2();
    const texture = gl.createTexture();
    this.VC.bindTexture2D(15, texture);
    gl.texStorage2D(GL_TEXTURE_2D, levels, internalFormat.index, width, height);
    const resourceHandle = this._C(texture);
    this.VC.unbindTexture2D(15);
    return resourceHandle;
  }
  /**
   * Creates a new texture sampler with the specified filtering and wrapping parameters.
   */
  createTextureSampler({
    magFilter,
    minFilter,
    wrapS,
    wrapT,
    wrapR,
    anisotropy,
    shadowCompareMode
  }) {
    return this.IG.createTextureSampler({
      magFilter,
      minFilter,
      wrapS,
      wrapT,
      wrapR,
      anisotropy,
      shadowCompareMode
    });
  }
  createOrGetTextureSamplerClampToEdgeLinear() {
    return this.IG.createOrGetTextureSamplerClampToEdgeLinear();
  }
  createOrGetTextureSamplerRepeatNearest() {
    return this.IG.createOrGetTextureSamplerRepeatNearest();
  }
  createOrGetTextureSamplerRepeatTriLinear() {
    return this.IG.createOrGetTextureSamplerRepeatTriLinear();
  }
  createOrGetTextureSamplerShadow() {
    return this.IG.createOrGetTextureSamplerShadow();
  }
  async createTextureFromImageBitmapData(imageData, {
    internalFormat,
    width,
    height,
    format,
    type,
    generateMipmap
  }) {
    return this.JG.createTextureFromImageBitmapData(imageData, {
      internalFormat,
      width,
      height,
      format,
      type,
      generateMipmap
    });
  }
  async createTextureFromHTMLImageElement(imageData, {
    internalFormat,
    width,
    height,
    format,
    type,
    generateMipmap
  }) {
    return this.JG.createTextureFromHTMLImageElement(imageData, {
      internalFormat,
      width,
      height,
      format,
      type,
      generateMipmap
    });
  }
  loadImageToMipLevelOfTexture2D({
    mipLevel,
    textureUid,
    format,
    type,
    xOffset,
    yOffset,
    width,
    height,
    rowSizeByPixel,
    data
  }) {
    this.JG.loadImageToMipLevelOfTexture2D({
      mipLevel,
      textureUid,
      format,
      type,
      xOffset,
      yOffset,
      width,
      height,
      rowSizeByPixel,
      data
    });
  }
  /**
   * Creates a 2D texture array with specified dimensions and format.
   * Texture arrays allow storing multiple texture layers in a single texture object.
   *
   * @param width - Width of each texture layer
   * @param height - Height of each texture layer
   * @param arrayLength - Number of texture layers in the array
   * @param mipLevelCount - Number of mipmap levels
   * @param internalFormat - Internal format of the texture
   * @param format - Pixel format of the source data
   * @param type - Data type of the source data
   * @param imageData - Typed array containing the texture data
   * @returns The handle of the created texture array
   */
  createTextureArray(width, height, arrayLength, mipLevelCount, internalFormat, format, type, imageData) {
    const gl = this.VC.getRawContextAsWebGL2();
    const texture = gl.createTexture();
    const resourceHandle = this._C(texture);
    this.VC.bindTexture2DArray(15, texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, mipLevelCount, internalFormat.index, width, height, arrayLength);
    for (let layer = 0; layer < arrayLength; layer++) {
      gl.texSubImage3D(
        gl.TEXTURE_2D_ARRAY,
        0,
        // Mipmap Level
        0,
        // x Offset
        0,
        // y Offset
        layer,
        // z Offset
        width,
        height,
        1,
        // depth
        format.index,
        type.index,
        imageData
      );
    }
    this.VC.unbindTexture2DArray(15);
    return resourceHandle;
  }
  /**
   * Allocates texture storage without uploading any image data.
   * This method creates an empty texture with the specified format and dimensions.
   *
   * @param params - Configuration object for texture allocation
   * @param params.format - Internal format of the texture
   * @param params.width - Width of the texture
   * @param params.height - Height of the texture
   * @param params.mipLevelCount - Number of mipmap levels to allocate
   * @returns The handle of the allocated texture
   */
  allocateTexture({
    format,
    width,
    height,
    mipLevelCount
  }) {
    const gl = this.VC.getRawContextAsWebGL2();
    const texture = gl.createTexture();
    const resourceHandle = this._C(texture);
    this.VC.bindTexture2D(15, texture);
    gl.texStorage2D(GL_TEXTURE_2D, mipLevelCount, format.index, width, height);
    this.VC.unbindTexture2D(15);
    return resourceHandle;
  }
  /**
   * Creates a 2D texture from a typed array with specified parameters.
   * This method is useful for creating textures from raw pixel data.
   *
   * @param imageData - The typed array containing the pixel data
   * @param params - Configuration object for texture creation
   * @param params.internalFormat - Internal format of the texture
   * @param params.width - Width of the texture
   * @param params.height - Height of the texture
   * @param params.format - Pixel format of the source data
   * @param params.type - Data type of the source data
   * @param params.generateMipmap - Whether to generate mipmaps automatically
   * @returns The handle of the created texture
   */
  createTextureFromTypedArray(imageData, {
    internalFormat,
    width,
    height,
    format,
    type,
    generateMipmap
  }) {
    const gl = this.VC.getRawContextAsWebGL2();
    const texture = gl.createTexture();
    const resourceHandle = this._C(texture);
    this.VC.bindTexture2D(15, texture);
    const levels = generateMipmap ? MathUtil.getMipLevelCount(width, height) : 1;
    gl.texStorage2D(GL_TEXTURE_2D, levels, internalFormat.index, width, height);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      width,
      height,
      format.index,
      type.index,
      imageData
    );
    this.LG(gl, width, height, generateMipmap);
    return resourceHandle;
  }
  /**
   * Creates a compressed texture from pre-transcoded texture data for multiple mip levels.
   */
  async createCompressedTexture(textureDataArray, compressionTextureType) {
    return this.KG.createCompressedTexture(textureDataArray, compressionTextureType);
  }
  /**
   * Creates a compressed texture from a Basis Universal file.
   */
  createCompressedTextureFromBasis(basisFile, {
    border
  }) {
    return this.KG.createCompressedTextureFromBasis(basisFile, { border });
  }
  /**
   * create a RenderTargetTexture
   * @param param0
   * @returns
   */
  createRenderTargetTexture({
    width,
    height,
    mipLevelCount,
    format
  }) {
    const gl = this.VC.getRawContextAsWebGL2();
    const texture = gl.createTexture();
    const resourceHandle = this._C(texture);
    this.VC.bindTexture2D(15, texture);
    gl.texStorage2D(gl.TEXTURE_2D, mipLevelCount, format.index, width, height);
    this.VC.unbindTexture2D(15);
    return resourceHandle;
  }
  /**
   * create a RenderTargetTextureArray
   * @param param0
   * @returns
   */
  createRenderTargetTextureArray({
    width,
    height,
    internalFormat,
    arrayLength
  }) {
    const gl = this.VC.getRawContextAsWebGL2();
    const texture = gl.createTexture();
    const resourceHandle = this._C(texture);
    this.VC.bindTexture2DArray(15, texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, internalFormat.index, width, height, arrayLength);
    this.VC.unbindTexture2DArray(15);
    return resourceHandle;
  }
  /**
   * create a RenderTargetTextureCube
   * @param param0
   * @returns
   */
  createRenderTargetTextureCube({
    width,
    height,
    mipLevelCount,
    format
  }) {
    const gl = this.VC.getRawContextAsWebGL2();
    const texture = gl.createTexture();
    const resourceHandle = this._C(texture);
    this.VC.bindTextureCube(15, texture);
    gl.texStorage2D(gl.TEXTURE_CUBE_MAP, mipLevelCount, format.index, width, height);
    this.VC.unbindTextureCube(15);
    return resourceHandle;
  }
  setWebGLTextureDirectly(webGLTexture) {
    const texture = webGLTexture;
    const resourceHandle = this._C(texture);
    return resourceHandle;
  }
  async createTextureFromDataUri(dataUri, {
    internalFormat,
    format,
    type,
    generateMipmap
  }) {
    return new Promise((resolve) => {
      const img = new Image();
      if (!dataUri.match(/^data:/)) {
        img.crossOrigin = "Anonymous";
      }
      img.onload = () => {
        const width = img.width;
        const height = img.height;
        const texture = this.createTextureFromHTMLImageElement(img, {
          internalFormat,
          width,
          height,
          format,
          type,
          generateMipmap
        });
        resolve(texture);
      };
      img.src = dataUri;
    });
  }
  updateTexture(textureUid, textureData, {
    level,
    offsetX,
    offsetY,
    width,
    height,
    format,
    type
  }) {
    const texture = this.getWebGLResource(textureUid);
    this.VC.bindTexture2D(15, texture);
    const gl = this.VC.getRawContextAsWebGL2();
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      level,
      offsetX,
      offsetY,
      width,
      height,
      format.index,
      type.index,
      textureData
    );
    this.VC.unbindTexture2D(15);
  }
  /**
   * WebGL has no texture views: returns -1.
   *
   * @param _textureHandle - Handle to the texture
   * @returns -1
   */
  createTextureView2d(_textureHandle) {
    return -1;
  }
  /**
   * WebGL has no texture views: returns -1.
   *
   * @param _textureHandle - Handle to the texture
   * @returns -1
   */
  createTextureViewAsRenderTarget(_textureHandle) {
    return -1;
  }
  /**
   * WebGL has no texture views: returns -1.
   *
   * @param _textureHandle - Handle to the cube texture
   * @returns -1
   */
  createTextureViewCube(_textureHandle) {
    return -1;
  }
  /**
   * WebGL has no texture views: returns -1.
   *
   * @param _textureHandle - Handle to the array texture
   * @param _arrayLayerCount - Number of layers of the view
   * @returns -1
   */
  createTextureView2dArray(_textureHandle, _arrayLayerCount) {
    return -1;
  }
  /**
   * WebGL has no texture views: returns -1. Layers are attached with
   * attachColorBufferLayerToFrameBufferObject instead.
   *
   * @param _textureHandle - Handle to the array texture
   * @param _arrayIdx - Layer to render to
   * @param _mipLevel - Mip level to render to
   * @returns -1
   */
  createTextureView2dArrayAsRenderTarget(_textureHandle, _arrayIdx, _mipLevel) {
    return -1;
  }
  /**
   * WebGL has no texture views: returns -1. Faces are attached with
   * attachColorBufferCubeToFrameBufferObject instead.
   *
   * @param _textureHandle - Handle to the cube texture
   * @param _faceIdx - Face to render to
   * @param _mipLevel - Mip level to render to
   * @returns -1
   */
  createCubeTextureViewAsRenderTarget(_textureHandle, _faceIdx, _mipLevel) {
    return -1;
  }
  deleteTexture(textureHandle) {
    const texture = this.getWebGLResource(textureHandle);
    const gl = this.VC.getRawContext();
    if (texture != null) {
      gl.deleteTexture(texture);
      this.WC.deleteWebGLResource(textureHandle);
      Logger.default.debug(`gl.deleteTexture called: ${textureHandle}`);
    }
  }
  generateMipmaps2d(textureHandle, width, height) {
    if (!MathUtil.isPowerOfTwoTexture(width, height) && MiscUtil.isIOS()) {
      return;
    }
    const gl = this.VC.getRawContext();
    const texture = this.getWebGLResource(textureHandle);
    this.VC.bindTexture2D(15, texture);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.VC.unbindTexture2D(15);
  }
  generateMipmapsCube(textureHandle, _width, _height) {
    const gl = this.VC.getRawContext();
    const texture = this.getWebGLResource(textureHandle);
    this.VC.bindTextureCube(15, texture);
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    this.VC.unbindTextureCube(15);
  }
  /**
   * Reads the pixels of a render target texture as RGBA8, from the frame buffer object it is attached to.
   * Normalized fixed-point buffers are read as stored; floating-point buffers are clamped to [0, 1] and converted
   * to 8 bits, as the WebGPU backend does.
   *
   * @param _textureHandle - Not used: the texture is read through its frame buffer object
   * @param width - Width of the region to read
   * @param height - Height of the region to read
   * @param frameBufferUid - Handle to the frame buffer object the texture is attached to
   * @param colorAttachmentIndex - Index of the color attachment of the texture
   * @returns Promise that resolves to the pixel data, `width * 4` bytes per row, starting from the bottom row
   */
  async getTexturePixelData(_textureHandle, width, height, frameBufferUid, colorAttachmentIndex) {
    const gl = this.VC.getRawContextAsWebGL2();
    const fbo = this.getWebGLResource(frameBufferUid);
    if (fbo == null) {
      throw new Error("getTexturePixelData: the texture is not attached to a frame buffer object.");
    }
    if (colorAttachmentIndex < 0) {
      throw new Error("getTexturePixelData: only a color attachment can be read back, not a depth or stencil one.");
    }
    const attachment = gl.COLOR_ATTACHMENT0 + colorAttachmentIndex;
    return withReadFramebuffer(
      gl,
      fbo,
      attachment,
      () => readColorAttachmentAsRgba8(gl, attachment, 0, 0, width, height)
    );
  }
  /**
   * Internal helper method for common texture setup operations.
   * This method handles mipmap generation and texture parameter setup.
   *
   * @param gl - The WebGL2 rendering context
   * @param width - Width of the texture
   * @param height - Height of the texture
   * @param generateMipmap - Whether to generate mipmaps
   */
  LG(gl, _width, _height, _generateMipmap) {
    gl.generateMipmap(gl.TEXTURE_2D);
    this.VC.unbindTexture2D(15);
  }
  /**
   * Reads a region of mip level 0 of a 2D texture as RGBA8, through a temporary frame buffer object.
   * Normalized fixed-point textures are read as stored; floating-point textures are clamped to [0, 1] and converted
   * to 8 bits, as the WebGPU backend does. Texels outside the texture are returned as zero.
   *
   * @param texUid - Handle to the texture to read from
   * @param x - X offset of the region, in texels from the left
   * @param y - Y offset of the region, in texels from texel row 0 (the bottom row of a render target, the first row of
   * the uploaded image or data of another texture)
   * @param width - Width of the region to read
   * @param height - Height of the region to read
   * @returns The pixel data, `width * 4` bytes per row from texel row `y`, or an empty array for a missing texture or
   * an empty region
   * @throws When the texture cannot be attached as a color buffer (e.g. a depth, compressed or RGB float texture)
   */
  getPixelDataFromTexture(texUid, x, y, width, height) {
    const gl = this.VC.getRawContextAsWebGL2();
    const texture = this.getWebGLResource(texUid);
    if (texture == null || width <= 0 || height <= 0) {
      return new Uint8Array(0);
    }
    const fbo = gl.createFramebuffer();
    try {
      return withReadFramebuffer(gl, fbo, gl.COLOR_ATTACHMENT0, () => {
        gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
        const status = gl.checkFramebufferStatus(gl.READ_FRAMEBUFFER);
        if (status !== gl.FRAMEBUFFER_COMPLETE) {
          throw new Error(
            `getPixelDataFromTexture: the texture cannot be read back (framebuffer status 0x${status.toString(16)}).`
          );
        }
        return readColorAttachmentAsRgba8(gl, gl.COLOR_ATTACHMENT0, x, y, width, height);
      });
    } finally {
      gl.deleteFramebuffer(fbo);
    }
  }
  /**
   * Reads pixel data directly from a 2D texture asynchronously.
   * This is the async version of getPixelDataFromTexture for API consistency with WebGPU.
   *
   * @param texUid - Handle to the texture to read from
   * @param x - X offset to start reading from
   * @param y - Y offset to start reading from
   * @param width - Width of the region to read
   * @param height - Height of the region to read
   * @returns Promise resolving to the pixel data as a Uint8Array in RGBA format
   */
  async getPixelDataFromTextureAsync(texUid, x, y, width, height) {
    return this.getPixelDataFromTexture(texUid, x, y, width, height);
  }
};
export {
  WebGLTextures
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdsL3RleHR1cmVzL1dlYkdMVGV4dHVyZXMudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB0eXBlIHsgQ29tcG9uZW50VHlwZUVudW0gfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL0NvbXBvbmVudFR5cGUnO1xuaW1wb3J0IHR5cGUgeyBDb21wcmVzc2lvblRleHR1cmVUeXBlRW51bSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvQ29tcHJlc3Npb25UZXh0dXJlVHlwZSc7XG5pbXBvcnQgdHlwZSB7IFBpeGVsRm9ybWF0RW51bSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvUGl4ZWxGb3JtYXQnO1xuaW1wb3J0IHR5cGUgeyBUZXh0dXJlRm9ybWF0RW51bSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvVGV4dHVyZUZvcm1hdCc7XG5pbXBvcnQgdHlwZSB7IFRleHR1cmVQYXJhbWV0ZXJFbnVtIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9UZXh0dXJlUGFyYW1ldGVyJztcbmltcG9ydCB7IE1hdGhVdGlsIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9tYXRoL01hdGhVdGlsJztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vbWlzYy9Mb2dnZXInO1xuaW1wb3J0IHsgTWlzY1V0aWwgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL21pc2MvTWlzY1V0aWwnO1xuaW1wb3J0IHR5cGUge1xuICBEaXJlY3RUZXh0dXJlRGF0YSxcbiAgSW1hZ2VCaXRtYXBEYXRhLFxuICBUZXh0dXJlRGF0YSxcbn0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9yZW5kZXJlci9DR0FQSVJlc291cmNlUmVwb3NpdG9yeSc7XG5pbXBvcnQgdHlwZSB7IEJhc2lzRmlsZSB9IGZyb20gJy4uLy4uL3R5cGVzL0Jhc2lzVGV4dHVyZSc7XG5pbXBvcnQgdHlwZSB7XG4gIENHQVBJUmVzb3VyY2VIYW5kbGUsXG4gIENvdW50LFxuICBJbmRleCxcbiAgT2Zmc2V0LFxuICBTaXplLFxuICBUeXBlZEFycmF5LFxuICBXZWJHTFJlc291cmNlSGFuZGxlLFxufSBmcm9tICcuLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgeyBHTF9URVhUVVJFXzJEIH0gZnJvbSAnLi4vLi4vdHlwZXMvV2ViR0xDb25zdGFudHMnO1xuaW1wb3J0IHR5cGUgeyBXZWJHTENvbnRleHRXcmFwcGVyIH0gZnJvbSAnLi4vY29udGV4dC9XZWJHTENvbnRleHRXcmFwcGVyJztcbmltcG9ydCB0eXBlIHsgUm5XZWJHTFRleHR1cmUgfSBmcm9tICcuLi9jb250ZXh0L1dlYkdMRXh0ZW5kZWRUeXBlcyc7XG5pbXBvcnQgdHlwZSB7IFdlYkdMUmVzb3VyY2UgfSBmcm9tICcuLi9yZXNvdXJjZXMvV2ViR0xSZXNvdXJjZVJlcG9zaXRvcnknO1xuaW1wb3J0IHsgcmVhZENvbG9yQXR0YWNobWVudEFzUmdiYTgsIHdpdGhSZWFkRnJhbWVidWZmZXIgfSBmcm9tICcuL3JlYWRDb2xvckF0dGFjaG1lbnRBc1JnYmE4JztcbmltcG9ydCB7IFdlYkdMQ29tcHJlc3NlZFRleHR1cmVzIH0gZnJvbSAnLi9XZWJHTENvbXByZXNzZWRUZXh0dXJlcyc7XG5pbXBvcnQgeyBXZWJHTFNhbXBsZXJzIH0gZnJvbSAnLi9XZWJHTFNhbXBsZXJzJztcbmltcG9ydCB7IFdlYkdMVGV4dHVyZVVwbG9hZHMgfSBmcm9tICcuL1dlYkdMVGV4dHVyZVVwbG9hZHMnO1xuXG4vKipcbiAqIFdoYXQgYFdlYkdMVGV4dHVyZXNgIG5lZWRzIGZyb20gdGhlIHJlc291cmNlIHJlcG9zaXRvcnkgdGhhdCBvd25zIGl0LlxuICovXG5leHBvcnQgaW50ZXJmYWNlIFdlYkdMVGV4dHVyZVJlc291cmNlcyB7XG4gIC8qKiBUaGUgY3VycmVudCBXZWJHTCBjb250ZXh0IHdyYXBwZXIsIHdoaWNoIGlzIHJlcGxhY2VkIHdoZW4gYSBjb250ZXh0IGlzIGFkZGVkLiAqL1xuICBnZXRDb250ZXh0V3JhcHBlcigpOiBXZWJHTENvbnRleHRXcmFwcGVyIHwgdW5kZWZpbmVkO1xuICAvKiogUmVnaXN0ZXJzIGEgV2ViR0wgb2JqZWN0IGFuZCByZXR1cm5zIGl0cyByZXNvdXJjZSBoYW5kbGUuICovXG4gIHJlZ2lzdGVyUmVzb3VyY2Uob2JqOiBXZWJHTFJlc291cmNlKTogV2ViR0xSZXNvdXJjZUhhbmRsZTtcbiAgLyoqIFJldHVybnMgdGhlIFdlYkdMIG9iamVjdCBvZiBhIHJlc291cmNlIGhhbmRsZS4gKi9cbiAgZ2V0V2ViR0xSZXNvdXJjZShoYW5kbGU6IFdlYkdMUmVzb3VyY2VIYW5kbGUpOiBXZWJHTFJlc291cmNlIHwgbnVsbDtcbiAgLyoqIFJlbW92ZXMgYSByZXNvdXJjZSBoYW5kbGUgZnJvbSB0aGUgcmVwb3NpdG9yeS4gKi9cbiAgZGVsZXRlV2ViR0xSZXNvdXJjZShoYW5kbGU6IFdlYkdMUmVzb3VyY2VIYW5kbGUpOiB2b2lkO1xufVxuXG4vKipcbiAqIENyZWF0ZXMgdGhlIDJELCBhcnJheSwgY3ViZSBhbmQgY29tcHJlc3NlZCB0ZXh0dXJlcyBvZiB0aGUgV2ViR0wgYmFja2VuZCwgdGhlaXIgc2FtcGxlcnMgYW5kIHRleHR1cmUgdmlld3MsXG4gKiBnZW5lcmF0ZXMgdGhlaXIgbWlwIGxldmVscywgdXBsb2FkcyBpbWFnZSBkYXRhIGFuZCByZWFkcyAyRCB0ZXh0dXJlcyBiYWNrLlxuICpcbiAqIE93bmVkIGJ5IGBXZWJHTFJlc291cmNlUmVwb3NpdG9yeWAsIHdoaWNoIGV4cG9zZXMgdGhlc2Ugb3BlcmF0aW9ucyB0aHJvdWdoIGl0cyBwdWJsaWMgbWV0aG9kcy5cbiAqL1xuZXhwb3J0IGNsYXNzIFdlYkdMVGV4dHVyZXMge1xuICBwcml2YXRlIF9fcmVzb3VyY2VzOiBXZWJHTFRleHR1cmVSZXNvdXJjZXM7XG4gIHByaXZhdGUgX19jb21wcmVzc2VkVGV4dHVyZXM6IFdlYkdMQ29tcHJlc3NlZFRleHR1cmVzO1xuICBwcml2YXRlIF9fc2FtcGxlcnM6IFdlYkdMU2FtcGxlcnM7XG4gIHByaXZhdGUgX191cGxvYWRzOiBXZWJHTFRleHR1cmVVcGxvYWRzO1xuXG4gIGNvbnN0cnVjdG9yKHJlc291cmNlczogV2ViR0xUZXh0dXJlUmVzb3VyY2VzKSB7XG4gICAgdGhpcy5fX3Jlc291cmNlcyA9IHJlc291cmNlcztcbiAgICB0aGlzLl9fY29tcHJlc3NlZFRleHR1cmVzID0gbmV3IFdlYkdMQ29tcHJlc3NlZFRleHR1cmVzKHtcbiAgICAgIGdldENvbnRleHRXcmFwcGVyOiAoKSA9PiB0aGlzLl9fcmVzb3VyY2VzLmdldENvbnRleHRXcmFwcGVyKCksXG4gICAgICByZWdpc3RlclJlc291cmNlOiBvYmogPT4gdGhpcy5fX3Jlc291cmNlcy5yZWdpc3RlclJlc291cmNlKG9iaiksXG4gICAgfSk7XG4gICAgdGhpcy5fX3NhbXBsZXJzID0gbmV3IFdlYkdMU2FtcGxlcnMoe1xuICAgICAgZ2V0Q29udGV4dFdyYXBwZXI6ICgpID0+IHRoaXMuX19yZXNvdXJjZXMuZ2V0Q29udGV4dFdyYXBwZXIoKSxcbiAgICAgIHJlZ2lzdGVyUmVzb3VyY2U6IG9iaiA9PiB0aGlzLl9fcmVzb3VyY2VzLnJlZ2lzdGVyUmVzb3VyY2Uob2JqKSxcbiAgICB9KTtcbiAgICB0aGlzLl9fdXBsb2FkcyA9IG5ldyBXZWJHTFRleHR1cmVVcGxvYWRzKHtcbiAgICAgIGdldENvbnRleHRXcmFwcGVyOiAoKSA9PiB0aGlzLl9fcmVzb3VyY2VzLmdldENvbnRleHRXcmFwcGVyKCksXG4gICAgICByZWdpc3RlclJlc291cmNlOiBvYmogPT4gdGhpcy5fX3Jlc291cmNlcy5yZWdpc3RlclJlc291cmNlKG9iaiksXG4gICAgICBnZXRXZWJHTFJlc291cmNlOiBoYW5kbGUgPT4gdGhpcy5fX3Jlc291cmNlcy5nZXRXZWJHTFJlc291cmNlKGhhbmRsZSksXG4gICAgICBnZW5lcmF0ZU1pcG1hcHNBbmRVbmJpbmQ6IChnbCwgd2lkdGgsIGhlaWdodCwgZ2VuZXJhdGVNaXBtYXApID0+XG4gICAgICAgIHRoaXMuX19nZW5lcmF0ZU1pcG1hcHNBbmRVbmJpbmQoZ2wsIHdpZHRoLCBoZWlnaHQsIGdlbmVyYXRlTWlwbWFwKSxcbiAgICB9KTtcbiAgfVxuXG4gIHByaXZhdGUgZ2V0IF9fZ2x3KCk6IFdlYkdMQ29udGV4dFdyYXBwZXIgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fcmVzb3VyY2VzLmdldENvbnRleHRXcmFwcGVyKCk7XG4gIH1cblxuICBwcml2YXRlIF9fcmVnaXN0ZXJSZXNvdXJjZShvYmo6IFdlYkdMUmVzb3VyY2UpOiBXZWJHTFJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gdGhpcy5fX3Jlc291cmNlcy5yZWdpc3RlclJlc291cmNlKG9iaik7XG4gIH1cblxuICBwcml2YXRlIGdldFdlYkdMUmVzb3VyY2UoaGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlKTogV2ViR0xSZXNvdXJjZSB8IG51bGwge1xuICAgIHJldHVybiB0aGlzLl9fcmVzb3VyY2VzLmdldFdlYkdMUmVzb3VyY2UoaGFuZGxlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgMkQgdGV4dHVyZSB3aXRoIGltbXV0YWJsZSBzdG9yYWdlIHVzaW5nIHRleFN0b3JhZ2UyRC5cbiAgICogVGhpcyBtZXRob2QgYWxsb2NhdGVzIHRleHR1cmUgc3RvcmFnZSB3aXRoIHRoZSBzcGVjaWZpZWQgcGFyYW1ldGVycy5cbiAgICpcbiAgICogQHBhcmFtIHBhcmFtcyAtIENvbmZpZ3VyYXRpb24gb2JqZWN0IGZvciB0ZXh0dXJlIGNyZWF0aW9uXG4gICAqIEBwYXJhbSBwYXJhbXMubGV2ZWxzIC0gTnVtYmVyIG9mIG1pcG1hcCBsZXZlbHMgdG8gYWxsb2NhdGVcbiAgICogQHBhcmFtIHBhcmFtcy5pbnRlcm5hbEZvcm1hdCAtIEludGVybmFsIGZvcm1hdCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW1zLndpZHRoIC0gV2lkdGggb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIHBhcmFtcy5oZWlnaHQgLSBIZWlnaHQgb2YgdGhlIHRleHR1cmVcbiAgICogQHJldHVybnMgVGhlIGhhbmRsZSBvZiB0aGUgY3JlYXRlZCB0ZXh0dXJlXG4gICAqL1xuICBjcmVhdGVUZXhTdG9yYWdlMkQoe1xuICAgIGxldmVscyxcbiAgICBpbnRlcm5hbEZvcm1hdCxcbiAgICB3aWR0aCxcbiAgICBoZWlnaHQsXG4gIH06IHtcbiAgICBsZXZlbHM6IEluZGV4O1xuICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlUGFyYW1ldGVyRW51bSB8IFBpeGVsRm9ybWF0RW51bTtcbiAgICB3aWR0aDogU2l6ZTtcbiAgICBoZWlnaHQ6IFNpemU7XG4gIH0pOiBXZWJHTFJlc291cmNlSGFuZGxlIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuICAgIGNvbnN0IHRleHR1cmUgPSBnbC5jcmVhdGVUZXh0dXJlKCk7XG4gICAgdGhpcy5fX2dsdyEuYmluZFRleHR1cmUyRCgxNSwgdGV4dHVyZSEpO1xuICAgIGdsLnRleFN0b3JhZ2UyRChHTF9URVhUVVJFXzJELCBsZXZlbHMsIGludGVybmFsRm9ybWF0LmluZGV4LCB3aWR0aCwgaGVpZ2h0KTtcbiAgICBjb25zdCByZXNvdXJjZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKHRleHR1cmUhKTtcbiAgICB0aGlzLl9fZ2x3IS51bmJpbmRUZXh0dXJlMkQoMTUpO1xuXG4gICAgcmV0dXJuIHJlc291cmNlSGFuZGxlO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBuZXcgdGV4dHVyZSBzYW1wbGVyIHdpdGggdGhlIHNwZWNpZmllZCBmaWx0ZXJpbmcgYW5kIHdyYXBwaW5nIHBhcmFtZXRlcnMuXG4gICAqL1xuICBjcmVhdGVUZXh0dXJlU2FtcGxlcih7XG4gICAgbWFnRmlsdGVyLFxuICAgIG1pbkZpbHRlcixcbiAgICB3cmFwUyxcbiAgICB3cmFwVCxcbiAgICB3cmFwUixcbiAgICBhbmlzb3Ryb3B5LFxuICAgIHNoYWRvd0NvbXBhcmVNb2RlLFxuICB9OiB7XG4gICAgbWFnRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICBtaW5GaWx0ZXI6IFRleHR1cmVQYXJhbWV0ZXJFbnVtO1xuICAgIHdyYXBTOiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICB3cmFwVDogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gICAgd3JhcFI6IFRleHR1cmVQYXJhbWV0ZXJFbnVtO1xuICAgIGFuaXNvdHJvcHk6IGJvb2xlYW47XG4gICAgc2hhZG93Q29tcGFyZU1vZGU6IGJvb2xlYW47XG4gIH0pIHtcbiAgICByZXR1cm4gdGhpcy5fX3NhbXBsZXJzLmNyZWF0ZVRleHR1cmVTYW1wbGVyKHtcbiAgICAgIG1hZ0ZpbHRlcixcbiAgICAgIG1pbkZpbHRlcixcbiAgICAgIHdyYXBTLFxuICAgICAgd3JhcFQsXG4gICAgICB3cmFwUixcbiAgICAgIGFuaXNvdHJvcHksXG4gICAgICBzaGFkb3dDb21wYXJlTW9kZSxcbiAgICB9KTtcbiAgfVxuXG4gIGNyZWF0ZU9yR2V0VGV4dHVyZVNhbXBsZXJDbGFtcFRvRWRnZUxpbmVhcigpIHtcbiAgICByZXR1cm4gdGhpcy5fX3NhbXBsZXJzLmNyZWF0ZU9yR2V0VGV4dHVyZVNhbXBsZXJDbGFtcFRvRWRnZUxpbmVhcigpO1xuICB9XG5cbiAgY3JlYXRlT3JHZXRUZXh0dXJlU2FtcGxlclJlcGVhdE5lYXJlc3QoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19zYW1wbGVycy5jcmVhdGVPckdldFRleHR1cmVTYW1wbGVyUmVwZWF0TmVhcmVzdCgpO1xuICB9XG5cbiAgY3JlYXRlT3JHZXRUZXh0dXJlU2FtcGxlclJlcGVhdFRyaUxpbmVhcigpIHtcbiAgICByZXR1cm4gdGhpcy5fX3NhbXBsZXJzLmNyZWF0ZU9yR2V0VGV4dHVyZVNhbXBsZXJSZXBlYXRUcmlMaW5lYXIoKTtcbiAgfVxuXG4gIGNyZWF0ZU9yR2V0VGV4dHVyZVNhbXBsZXJTaGFkb3coKSB7XG4gICAgcmV0dXJuIHRoaXMuX19zYW1wbGVycy5jcmVhdGVPckdldFRleHR1cmVTYW1wbGVyU2hhZG93KCk7XG4gIH1cblxuICBhc3luYyBjcmVhdGVUZXh0dXJlRnJvbUltYWdlQml0bWFwRGF0YShcbiAgICBpbWFnZURhdGE6IEltYWdlQml0bWFwRGF0YSxcbiAgICB7XG4gICAgICBpbnRlcm5hbEZvcm1hdCxcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgZm9ybWF0LFxuICAgICAgdHlwZSxcbiAgICAgIGdlbmVyYXRlTWlwbWFwLFxuICAgIH06IHtcbiAgICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlRm9ybWF0RW51bTtcbiAgICAgIHdpZHRoOiBTaXplO1xuICAgICAgaGVpZ2h0OiBTaXplO1xuICAgICAgZm9ybWF0OiBQaXhlbEZvcm1hdEVudW07XG4gICAgICB0eXBlOiBDb21wb25lbnRUeXBlRW51bTtcbiAgICAgIGdlbmVyYXRlTWlwbWFwOiBib29sZWFuO1xuICAgIH1cbiAgKTogUHJvbWlzZTxXZWJHTFJlc291cmNlSGFuZGxlPiB7XG4gICAgcmV0dXJuIHRoaXMuX191cGxvYWRzLmNyZWF0ZVRleHR1cmVGcm9tSW1hZ2VCaXRtYXBEYXRhKGltYWdlRGF0YSwge1xuICAgICAgaW50ZXJuYWxGb3JtYXQsXG4gICAgICB3aWR0aCxcbiAgICAgIGhlaWdodCxcbiAgICAgIGZvcm1hdCxcbiAgICAgIHR5cGUsXG4gICAgICBnZW5lcmF0ZU1pcG1hcCxcbiAgICB9KTtcbiAgfVxuXG4gIGFzeW5jIGNyZWF0ZVRleHR1cmVGcm9tSFRNTEltYWdlRWxlbWVudChcbiAgICBpbWFnZURhdGE6IEhUTUxJbWFnZUVsZW1lbnQsXG4gICAge1xuICAgICAgaW50ZXJuYWxGb3JtYXQsXG4gICAgICB3aWR0aCxcbiAgICAgIGhlaWdodCxcbiAgICAgIGZvcm1hdCxcbiAgICAgIHR5cGUsXG4gICAgICBnZW5lcmF0ZU1pcG1hcCxcbiAgICB9OiB7XG4gICAgICBpbnRlcm5hbEZvcm1hdDogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gICAgICB3aWR0aDogU2l6ZTtcbiAgICAgIGhlaWdodDogU2l6ZTtcbiAgICAgIGZvcm1hdDogUGl4ZWxGb3JtYXRFbnVtO1xuICAgICAgdHlwZTogQ29tcG9uZW50VHlwZUVudW07XG4gICAgICBnZW5lcmF0ZU1pcG1hcDogYm9vbGVhbjtcbiAgICB9XG4gICk6IFByb21pc2U8V2ViR0xSZXNvdXJjZUhhbmRsZT4ge1xuICAgIHJldHVybiB0aGlzLl9fdXBsb2Fkcy5jcmVhdGVUZXh0dXJlRnJvbUhUTUxJbWFnZUVsZW1lbnQoaW1hZ2VEYXRhLCB7XG4gICAgICBpbnRlcm5hbEZvcm1hdCxcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgZm9ybWF0LFxuICAgICAgdHlwZSxcbiAgICAgIGdlbmVyYXRlTWlwbWFwLFxuICAgIH0pO1xuICB9XG5cbiAgbG9hZEltYWdlVG9NaXBMZXZlbE9mVGV4dHVyZTJEKHtcbiAgICBtaXBMZXZlbCxcbiAgICB0ZXh0dXJlVWlkLFxuICAgIGZvcm1hdCxcbiAgICB0eXBlLFxuICAgIHhPZmZzZXQsXG4gICAgeU9mZnNldCxcbiAgICB3aWR0aCxcbiAgICBoZWlnaHQsXG4gICAgcm93U2l6ZUJ5UGl4ZWwsXG4gICAgZGF0YSxcbiAgfToge1xuICAgIG1pcExldmVsOiBJbmRleDtcbiAgICB0ZXh0dXJlVWlkOiBXZWJHTFJlc291cmNlSGFuZGxlO1xuICAgIGZvcm1hdDogVGV4dHVyZUZvcm1hdEVudW07XG4gICAgdHlwZTogQ29tcG9uZW50VHlwZUVudW07XG4gICAgeE9mZnNldDogbnVtYmVyO1xuICAgIHlPZmZzZXQ6IG51bWJlcjtcbiAgICB3aWR0aDogbnVtYmVyO1xuICAgIGhlaWdodDogbnVtYmVyO1xuICAgIHJvd1NpemVCeVBpeGVsOiBudW1iZXI7XG4gICAgZGF0YTogVHlwZWRBcnJheTtcbiAgfSkge1xuICAgIHRoaXMuX191cGxvYWRzLmxvYWRJbWFnZVRvTWlwTGV2ZWxPZlRleHR1cmUyRCh7XG4gICAgICBtaXBMZXZlbCxcbiAgICAgIHRleHR1cmVVaWQsXG4gICAgICBmb3JtYXQsXG4gICAgICB0eXBlLFxuICAgICAgeE9mZnNldCxcbiAgICAgIHlPZmZzZXQsXG4gICAgICB3aWR0aCxcbiAgICAgIGhlaWdodCxcbiAgICAgIHJvd1NpemVCeVBpeGVsLFxuICAgICAgZGF0YSxcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgMkQgdGV4dHVyZSBhcnJheSB3aXRoIHNwZWNpZmllZCBkaW1lbnNpb25zIGFuZCBmb3JtYXQuXG4gICAqIFRleHR1cmUgYXJyYXlzIGFsbG93IHN0b3JpbmcgbXVsdGlwbGUgdGV4dHVyZSBsYXllcnMgaW4gYSBzaW5nbGUgdGV4dHVyZSBvYmplY3QuXG4gICAqXG4gICAqIEBwYXJhbSB3aWR0aCAtIFdpZHRoIG9mIGVhY2ggdGV4dHVyZSBsYXllclxuICAgKiBAcGFyYW0gaGVpZ2h0IC0gSGVpZ2h0IG9mIGVhY2ggdGV4dHVyZSBsYXllclxuICAgKiBAcGFyYW0gYXJyYXlMZW5ndGggLSBOdW1iZXIgb2YgdGV4dHVyZSBsYXllcnMgaW4gdGhlIGFycmF5XG4gICAqIEBwYXJhbSBtaXBMZXZlbENvdW50IC0gTnVtYmVyIG9mIG1pcG1hcCBsZXZlbHNcbiAgICogQHBhcmFtIGludGVybmFsRm9ybWF0IC0gSW50ZXJuYWwgZm9ybWF0IG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBmb3JtYXQgLSBQaXhlbCBmb3JtYXQgb2YgdGhlIHNvdXJjZSBkYXRhXG4gICAqIEBwYXJhbSB0eXBlIC0gRGF0YSB0eXBlIG9mIHRoZSBzb3VyY2UgZGF0YVxuICAgKiBAcGFyYW0gaW1hZ2VEYXRhIC0gVHlwZWQgYXJyYXkgY29udGFpbmluZyB0aGUgdGV4dHVyZSBkYXRhXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIGNyZWF0ZWQgdGV4dHVyZSBhcnJheVxuICAgKi9cbiAgY3JlYXRlVGV4dHVyZUFycmF5KFxuICAgIHdpZHRoOiBTaXplLFxuICAgIGhlaWdodDogU2l6ZSxcbiAgICBhcnJheUxlbmd0aDogU2l6ZSxcbiAgICBtaXBMZXZlbENvdW50OiBTaXplLFxuICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlRm9ybWF0RW51bSxcbiAgICBmb3JtYXQ6IFBpeGVsRm9ybWF0RW51bSxcbiAgICB0eXBlOiBDb21wb25lbnRUeXBlRW51bSxcbiAgICBpbWFnZURhdGE6IFR5cGVkQXJyYXlcbiAgKTogQ0dBUElSZXNvdXJjZUhhbmRsZSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcbiAgICBjb25zdCB0ZXh0dXJlID0gZ2wuY3JlYXRlVGV4dHVyZSgpIGFzIFJuV2ViR0xUZXh0dXJlO1xuICAgIGNvbnN0IHJlc291cmNlSGFuZGxlID0gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2UodGV4dHVyZSk7XG5cbiAgICB0aGlzLl9fZ2x3IS5iaW5kVGV4dHVyZTJEQXJyYXkoMTUsIHRleHR1cmUpO1xuICAgIGdsLnRleFN0b3JhZ2UzRChnbC5URVhUVVJFXzJEX0FSUkFZLCBtaXBMZXZlbENvdW50LCBpbnRlcm5hbEZvcm1hdC5pbmRleCwgd2lkdGgsIGhlaWdodCwgYXJyYXlMZW5ndGgpO1xuXG4gICAgZm9yIChsZXQgbGF5ZXIgPSAwOyBsYXllciA8IGFycmF5TGVuZ3RoOyBsYXllcisrKSB7XG4gICAgICBnbC50ZXhTdWJJbWFnZTNEKFxuICAgICAgICBnbC5URVhUVVJFXzJEX0FSUkFZLFxuICAgICAgICAwLCAvLyBNaXBtYXAgTGV2ZWxcbiAgICAgICAgMCwgLy8geCBPZmZzZXRcbiAgICAgICAgMCwgLy8geSBPZmZzZXRcbiAgICAgICAgbGF5ZXIsIC8vIHogT2Zmc2V0XG4gICAgICAgIHdpZHRoLFxuICAgICAgICBoZWlnaHQsXG4gICAgICAgIDEsIC8vIGRlcHRoXG4gICAgICAgIGZvcm1hdC5pbmRleCxcbiAgICAgICAgdHlwZS5pbmRleCxcbiAgICAgICAgaW1hZ2VEYXRhXG4gICAgICApO1xuICAgIH1cblxuICAgIHRoaXMuX19nbHchLnVuYmluZFRleHR1cmUyREFycmF5KDE1KTtcblxuICAgIHJldHVybiByZXNvdXJjZUhhbmRsZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBBbGxvY2F0ZXMgdGV4dHVyZSBzdG9yYWdlIHdpdGhvdXQgdXBsb2FkaW5nIGFueSBpbWFnZSBkYXRhLlxuICAgKiBUaGlzIG1ldGhvZCBjcmVhdGVzIGFuIGVtcHR5IHRleHR1cmUgd2l0aCB0aGUgc3BlY2lmaWVkIGZvcm1hdCBhbmQgZGltZW5zaW9ucy5cbiAgICpcbiAgICogQHBhcmFtIHBhcmFtcyAtIENvbmZpZ3VyYXRpb24gb2JqZWN0IGZvciB0ZXh0dXJlIGFsbG9jYXRpb25cbiAgICogQHBhcmFtIHBhcmFtcy5mb3JtYXQgLSBJbnRlcm5hbCBmb3JtYXQgb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIHBhcmFtcy53aWR0aCAtIFdpZHRoIG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMuaGVpZ2h0IC0gSGVpZ2h0IG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMubWlwTGV2ZWxDb3VudCAtIE51bWJlciBvZiBtaXBtYXAgbGV2ZWxzIHRvIGFsbG9jYXRlXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIGFsbG9jYXRlZCB0ZXh0dXJlXG4gICAqL1xuICBhbGxvY2F0ZVRleHR1cmUoe1xuICAgIGZvcm1hdCxcbiAgICB3aWR0aCxcbiAgICBoZWlnaHQsXG4gICAgbWlwTGV2ZWxDb3VudCxcbiAgfToge1xuICAgIGZvcm1hdDogVGV4dHVyZUZvcm1hdEVudW07XG4gICAgd2lkdGg6IFNpemU7XG4gICAgaGVpZ2h0OiBTaXplO1xuICAgIG1pcExldmVsQ291bnQ6IENvdW50O1xuICB9KTogV2ViR0xSZXNvdXJjZUhhbmRsZSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcbiAgICBjb25zdCB0ZXh0dXJlID0gZ2wuY3JlYXRlVGV4dHVyZSgpIGFzIFJuV2ViR0xUZXh0dXJlO1xuICAgIGNvbnN0IHJlc291cmNlSGFuZGxlID0gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2UodGV4dHVyZSk7XG5cbiAgICB0aGlzLl9fZ2x3IS5iaW5kVGV4dHVyZTJEKDE1LCB0ZXh0dXJlKTtcbiAgICBnbC50ZXhTdG9yYWdlMkQoR0xfVEVYVFVSRV8yRCwgbWlwTGV2ZWxDb3VudCwgZm9ybWF0LmluZGV4LCB3aWR0aCwgaGVpZ2h0KTtcbiAgICB0aGlzLl9fZ2x3IS51bmJpbmRUZXh0dXJlMkQoMTUpO1xuXG4gICAgcmV0dXJuIHJlc291cmNlSGFuZGxlO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSAyRCB0ZXh0dXJlIGZyb20gYSB0eXBlZCBhcnJheSB3aXRoIHNwZWNpZmllZCBwYXJhbWV0ZXJzLlxuICAgKiBUaGlzIG1ldGhvZCBpcyB1c2VmdWwgZm9yIGNyZWF0aW5nIHRleHR1cmVzIGZyb20gcmF3IHBpeGVsIGRhdGEuXG4gICAqXG4gICAqIEBwYXJhbSBpbWFnZURhdGEgLSBUaGUgdHlwZWQgYXJyYXkgY29udGFpbmluZyB0aGUgcGl4ZWwgZGF0YVxuICAgKiBAcGFyYW0gcGFyYW1zIC0gQ29uZmlndXJhdGlvbiBvYmplY3QgZm9yIHRleHR1cmUgY3JlYXRpb25cbiAgICogQHBhcmFtIHBhcmFtcy5pbnRlcm5hbEZvcm1hdCAtIEludGVybmFsIGZvcm1hdCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW1zLndpZHRoIC0gV2lkdGggb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIHBhcmFtcy5oZWlnaHQgLSBIZWlnaHQgb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIHBhcmFtcy5mb3JtYXQgLSBQaXhlbCBmb3JtYXQgb2YgdGhlIHNvdXJjZSBkYXRhXG4gICAqIEBwYXJhbSBwYXJhbXMudHlwZSAtIERhdGEgdHlwZSBvZiB0aGUgc291cmNlIGRhdGFcbiAgICogQHBhcmFtIHBhcmFtcy5nZW5lcmF0ZU1pcG1hcCAtIFdoZXRoZXIgdG8gZ2VuZXJhdGUgbWlwbWFwcyBhdXRvbWF0aWNhbGx5XG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIGNyZWF0ZWQgdGV4dHVyZVxuICAgKi9cbiAgY3JlYXRlVGV4dHVyZUZyb21UeXBlZEFycmF5KFxuICAgIGltYWdlRGF0YTogVHlwZWRBcnJheSxcbiAgICB7XG4gICAgICBpbnRlcm5hbEZvcm1hdCxcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgZm9ybWF0LFxuICAgICAgdHlwZSxcbiAgICAgIGdlbmVyYXRlTWlwbWFwLFxuICAgIH06IHtcbiAgICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlRm9ybWF0RW51bTtcbiAgICAgIHdpZHRoOiBTaXplO1xuICAgICAgaGVpZ2h0OiBTaXplO1xuICAgICAgZm9ybWF0OiBQaXhlbEZvcm1hdEVudW07XG4gICAgICB0eXBlOiBDb21wb25lbnRUeXBlRW51bTtcbiAgICAgIGdlbmVyYXRlTWlwbWFwOiBib29sZWFuO1xuICAgIH1cbiAgKTogV2ViR0xSZXNvdXJjZUhhbmRsZSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcbiAgICBjb25zdCB0ZXh0dXJlID0gZ2wuY3JlYXRlVGV4dHVyZSgpIGFzIFJuV2ViR0xUZXh0dXJlO1xuICAgIGNvbnN0IHJlc291cmNlSGFuZGxlID0gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2UodGV4dHVyZSk7XG5cbiAgICB0aGlzLl9fZ2x3IS5iaW5kVGV4dHVyZTJEKDE1LCB0ZXh0dXJlKTtcbiAgICBjb25zdCBsZXZlbHMgPSBnZW5lcmF0ZU1pcG1hcCA/IE1hdGhVdGlsLmdldE1pcExldmVsQ291bnQod2lkdGgsIGhlaWdodCkgOiAxO1xuICAgIGdsLnRleFN0b3JhZ2UyRChHTF9URVhUVVJFXzJELCBsZXZlbHMsIGludGVybmFsRm9ybWF0LmluZGV4LCB3aWR0aCwgaGVpZ2h0KTtcbiAgICBnbC50ZXhTdWJJbWFnZTJEKFxuICAgICAgZ2wuVEVYVFVSRV8yRCxcbiAgICAgIDAsXG4gICAgICAwLFxuICAgICAgMCxcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgZm9ybWF0LmluZGV4LFxuICAgICAgdHlwZS5pbmRleCxcbiAgICAgIGltYWdlRGF0YSBhcyBhbnkgYXMgQXJyYXlCdWZmZXJWaWV3XG4gICAgKTtcblxuICAgIHRoaXMuX19nZW5lcmF0ZU1pcG1hcHNBbmRVbmJpbmQoZ2wsIHdpZHRoLCBoZWlnaHQsIGdlbmVyYXRlTWlwbWFwKTtcblxuICAgIHJldHVybiByZXNvdXJjZUhhbmRsZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgY29tcHJlc3NlZCB0ZXh0dXJlIGZyb20gcHJlLXRyYW5zY29kZWQgdGV4dHVyZSBkYXRhIGZvciBtdWx0aXBsZSBtaXAgbGV2ZWxzLlxuICAgKi9cbiAgYXN5bmMgY3JlYXRlQ29tcHJlc3NlZFRleHR1cmUoXG4gICAgdGV4dHVyZURhdGFBcnJheTogVGV4dHVyZURhdGFbXSxcbiAgICBjb21wcmVzc2lvblRleHR1cmVUeXBlOiBDb21wcmVzc2lvblRleHR1cmVUeXBlRW51bVxuICApOiBQcm9taXNlPFdlYkdMUmVzb3VyY2VIYW5kbGU+IHtcbiAgICByZXR1cm4gdGhpcy5fX2NvbXByZXNzZWRUZXh0dXJlcy5jcmVhdGVDb21wcmVzc2VkVGV4dHVyZSh0ZXh0dXJlRGF0YUFycmF5LCBjb21wcmVzc2lvblRleHR1cmVUeXBlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgY29tcHJlc3NlZCB0ZXh0dXJlIGZyb20gYSBCYXNpcyBVbml2ZXJzYWwgZmlsZS5cbiAgICovXG4gIGNyZWF0ZUNvbXByZXNzZWRUZXh0dXJlRnJvbUJhc2lzKFxuICAgIGJhc2lzRmlsZTogQmFzaXNGaWxlLFxuICAgIHtcbiAgICAgIGJvcmRlcixcbiAgICB9OiB7XG4gICAgICBib3JkZXI6IFNpemU7XG4gICAgfVxuICApOiBXZWJHTFJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gdGhpcy5fX2NvbXByZXNzZWRUZXh0dXJlcy5jcmVhdGVDb21wcmVzc2VkVGV4dHVyZUZyb21CYXNpcyhiYXNpc0ZpbGUsIHsgYm9yZGVyIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIGNyZWF0ZSBhIFJlbmRlclRhcmdldFRleHR1cmVcbiAgICogQHBhcmFtIHBhcmFtMFxuICAgKiBAcmV0dXJuc1xuICAgKi9cbiAgY3JlYXRlUmVuZGVyVGFyZ2V0VGV4dHVyZSh7XG4gICAgd2lkdGgsXG4gICAgaGVpZ2h0LFxuICAgIG1pcExldmVsQ291bnQsXG4gICAgZm9ybWF0LFxuICB9OiB7XG4gICAgd2lkdGg6IFNpemU7XG4gICAgaGVpZ2h0OiBTaXplO1xuICAgIG1pcExldmVsQ291bnQ6IENvdW50O1xuICAgIGZvcm1hdDogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gIH0pIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuXG4gICAgY29uc3QgdGV4dHVyZSA9IGdsLmNyZWF0ZVRleHR1cmUoKSBhcyBSbldlYkdMVGV4dHVyZTtcbiAgICBjb25zdCByZXNvdXJjZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKHRleHR1cmUpO1xuXG4gICAgdGhpcy5fX2dsdyEuYmluZFRleHR1cmUyRCgxNSwgdGV4dHVyZSk7XG5cbiAgICBnbC50ZXhTdG9yYWdlMkQoZ2wuVEVYVFVSRV8yRCwgbWlwTGV2ZWxDb3VudCwgZm9ybWF0LmluZGV4LCB3aWR0aCwgaGVpZ2h0KTtcblxuICAgIHRoaXMuX19nbHchLnVuYmluZFRleHR1cmUyRCgxNSk7XG5cbiAgICByZXR1cm4gcmVzb3VyY2VIYW5kbGU7XG4gIH1cblxuICAvKipcbiAgICogY3JlYXRlIGEgUmVuZGVyVGFyZ2V0VGV4dHVyZUFycmF5XG4gICAqIEBwYXJhbSBwYXJhbTBcbiAgICogQHJldHVybnNcbiAgICovXG4gIGNyZWF0ZVJlbmRlclRhcmdldFRleHR1cmVBcnJheSh7XG4gICAgd2lkdGgsXG4gICAgaGVpZ2h0LFxuICAgIGludGVybmFsRm9ybWF0LFxuICAgIGFycmF5TGVuZ3RoLFxuICB9OiB7XG4gICAgd2lkdGg6IFNpemU7XG4gICAgaGVpZ2h0OiBTaXplO1xuICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICBhcnJheUxlbmd0aDogQ291bnQ7XG4gIH0pOiBXZWJHTFJlc291cmNlSGFuZGxlIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuXG4gICAgY29uc3QgdGV4dHVyZSA9IGdsLmNyZWF0ZVRleHR1cmUoKSBhcyBSbldlYkdMVGV4dHVyZTtcbiAgICBjb25zdCByZXNvdXJjZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKHRleHR1cmUpO1xuXG4gICAgdGhpcy5fX2dsdyEuYmluZFRleHR1cmUyREFycmF5KDE1LCB0ZXh0dXJlKTtcbiAgICBnbC50ZXhTdG9yYWdlM0QoZ2wuVEVYVFVSRV8yRF9BUlJBWSwgMSwgaW50ZXJuYWxGb3JtYXQuaW5kZXgsIHdpZHRoLCBoZWlnaHQsIGFycmF5TGVuZ3RoKTtcbiAgICB0aGlzLl9fZ2x3IS51bmJpbmRUZXh0dXJlMkRBcnJheSgxNSk7XG4gICAgcmV0dXJuIHJlc291cmNlSGFuZGxlO1xuICB9XG5cbiAgLyoqXG4gICAqIGNyZWF0ZSBhIFJlbmRlclRhcmdldFRleHR1cmVDdWJlXG4gICAqIEBwYXJhbSBwYXJhbTBcbiAgICogQHJldHVybnNcbiAgICovXG4gIGNyZWF0ZVJlbmRlclRhcmdldFRleHR1cmVDdWJlKHtcbiAgICB3aWR0aCxcbiAgICBoZWlnaHQsXG4gICAgbWlwTGV2ZWxDb3VudCxcbiAgICBmb3JtYXQsXG4gIH06IHtcbiAgICB3aWR0aDogU2l6ZTtcbiAgICBoZWlnaHQ6IFNpemU7XG4gICAgbWlwTGV2ZWxDb3VudDogU2l6ZTtcbiAgICBmb3JtYXQ6IFRleHR1cmVQYXJhbWV0ZXJFbnVtO1xuICB9KSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcblxuICAgIGNvbnN0IHRleHR1cmUgPSBnbC5jcmVhdGVUZXh0dXJlKCkgYXMgUm5XZWJHTFRleHR1cmU7XG4gICAgY29uc3QgcmVzb3VyY2VIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZSh0ZXh0dXJlKTtcblxuICAgIHRoaXMuX19nbHchLmJpbmRUZXh0dXJlQ3ViZSgxNSwgdGV4dHVyZSk7XG5cbiAgICBnbC50ZXhTdG9yYWdlMkQoZ2wuVEVYVFVSRV9DVUJFX01BUCwgbWlwTGV2ZWxDb3VudCwgZm9ybWF0LmluZGV4LCB3aWR0aCwgaGVpZ2h0KTtcblxuICAgIHRoaXMuX19nbHchLnVuYmluZFRleHR1cmVDdWJlKDE1KTtcblxuICAgIHJldHVybiByZXNvdXJjZUhhbmRsZTtcbiAgfVxuXG4gIHNldFdlYkdMVGV4dHVyZURpcmVjdGx5KHdlYkdMVGV4dHVyZTogV2ViR0xUZXh0dXJlKSB7XG4gICAgY29uc3QgdGV4dHVyZSA9IHdlYkdMVGV4dHVyZTtcbiAgICBjb25zdCByZXNvdXJjZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKHRleHR1cmUpO1xuXG4gICAgcmV0dXJuIHJlc291cmNlSGFuZGxlO1xuICB9XG5cbiAgYXN5bmMgY3JlYXRlVGV4dHVyZUZyb21EYXRhVXJpKFxuICAgIGRhdGFVcmk6IHN0cmluZyxcbiAgICB7XG4gICAgICBpbnRlcm5hbEZvcm1hdCxcbiAgICAgIGZvcm1hdCxcbiAgICAgIHR5cGUsXG4gICAgICBnZW5lcmF0ZU1pcG1hcCxcbiAgICB9OiB7XG4gICAgICBpbnRlcm5hbEZvcm1hdDogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gICAgICBmb3JtYXQ6IFBpeGVsRm9ybWF0RW51bTtcbiAgICAgIHR5cGU6IENvbXBvbmVudFR5cGVFbnVtO1xuICAgICAgZ2VuZXJhdGVNaXBtYXA6IGJvb2xlYW47XG4gICAgfVxuICApOiBQcm9taXNlPFdlYkdMUmVzb3VyY2VIYW5kbGU+IHtcbiAgICByZXR1cm4gbmV3IFByb21pc2U8V2ViR0xSZXNvdXJjZUhhbmRsZT4ocmVzb2x2ZSA9PiB7XG4gICAgICBjb25zdCBpbWcgPSBuZXcgSW1hZ2UoKTtcbiAgICAgIGlmICghZGF0YVVyaS5tYXRjaCgvXmRhdGE6LykpIHtcbiAgICAgICAgaW1nLmNyb3NzT3JpZ2luID0gJ0Fub255bW91cyc7XG4gICAgICB9XG4gICAgICBpbWcub25sb2FkID0gKCkgPT4ge1xuICAgICAgICBjb25zdCB3aWR0aCA9IGltZy53aWR0aDtcbiAgICAgICAgY29uc3QgaGVpZ2h0ID0gaW1nLmhlaWdodDtcblxuICAgICAgICBjb25zdCB0ZXh0dXJlID0gdGhpcy5jcmVhdGVUZXh0dXJlRnJvbUhUTUxJbWFnZUVsZW1lbnQoaW1nLCB7XG4gICAgICAgICAgaW50ZXJuYWxGb3JtYXQsXG4gICAgICAgICAgd2lkdGgsXG4gICAgICAgICAgaGVpZ2h0LFxuICAgICAgICAgIGZvcm1hdCxcbiAgICAgICAgICB0eXBlLFxuICAgICAgICAgIGdlbmVyYXRlTWlwbWFwLFxuICAgICAgICB9KTtcblxuICAgICAgICByZXNvbHZlKHRleHR1cmUpO1xuICAgICAgfTtcblxuICAgICAgaW1nLnNyYyA9IGRhdGFVcmk7XG4gICAgfSk7XG4gIH1cblxuICB1cGRhdGVUZXh0dXJlKFxuICAgIHRleHR1cmVVaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUsXG4gICAgdGV4dHVyZURhdGE6IERpcmVjdFRleHR1cmVEYXRhLFxuICAgIHtcbiAgICAgIGxldmVsLFxuICAgICAgb2Zmc2V0WCxcbiAgICAgIG9mZnNldFksXG4gICAgICB3aWR0aCxcbiAgICAgIGhlaWdodCxcbiAgICAgIGZvcm1hdCxcbiAgICAgIHR5cGUsXG4gICAgfToge1xuICAgICAgbGV2ZWw6IEluZGV4O1xuICAgICAgb2Zmc2V0WDogT2Zmc2V0O1xuICAgICAgb2Zmc2V0WTogT2Zmc2V0O1xuICAgICAgd2lkdGg6IFNpemU7XG4gICAgICBoZWlnaHQ6IFNpemU7XG4gICAgICBmb3JtYXQ6IFBpeGVsRm9ybWF0RW51bTtcbiAgICAgIHR5cGU6IENvbXBvbmVudFR5cGVFbnVtO1xuICAgIH1cbiAgKSB7XG4gICAgY29uc3QgdGV4dHVyZSA9IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZSh0ZXh0dXJlVWlkKSBhcyBXZWJHTFRleHR1cmU7XG5cbiAgICB0aGlzLl9fZ2x3IS5iaW5kVGV4dHVyZTJEKDE1LCB0ZXh0dXJlKTtcblxuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG4gICAgZ2wudGV4U3ViSW1hZ2UyRChcbiAgICAgIGdsLlRFWFRVUkVfMkQsXG4gICAgICBsZXZlbCxcbiAgICAgIG9mZnNldFgsXG4gICAgICBvZmZzZXRZLFxuICAgICAgd2lkdGgsXG4gICAgICBoZWlnaHQsXG4gICAgICBmb3JtYXQuaW5kZXgsXG4gICAgICB0eXBlLmluZGV4LFxuICAgICAgdGV4dHVyZURhdGEgYXMgYW55IGFzIEFycmF5QnVmZmVyVmlld1xuICAgICk7XG4gICAgdGhpcy5fX2dsdyEudW5iaW5kVGV4dHVyZTJEKDE1KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXZWJHTCBoYXMgbm8gdGV4dHVyZSB2aWV3czogcmV0dXJucyAtMS5cbiAgICpcbiAgICogQHBhcmFtIF90ZXh0dXJlSGFuZGxlIC0gSGFuZGxlIHRvIHRoZSB0ZXh0dXJlXG4gICAqIEByZXR1cm5zIC0xXG4gICAqL1xuICBjcmVhdGVUZXh0dXJlVmlldzJkKF90ZXh0dXJlSGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlKTogV2ViR0xSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIC0xO1xuICB9XG5cbiAgLyoqXG4gICAqIFdlYkdMIGhhcyBubyB0ZXh0dXJlIHZpZXdzOiByZXR1cm5zIC0xLlxuICAgKlxuICAgKiBAcGFyYW0gX3RleHR1cmVIYW5kbGUgLSBIYW5kbGUgdG8gdGhlIHRleHR1cmVcbiAgICogQHJldHVybnMgLTFcbiAgICovXG4gIGNyZWF0ZVRleHR1cmVWaWV3QXNSZW5kZXJUYXJnZXQoX3RleHR1cmVIYW5kbGU6IFdlYkdMUmVzb3VyY2VIYW5kbGUpOiBXZWJHTFJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gLTE7XG4gIH1cblxuICAvKipcbiAgICogV2ViR0wgaGFzIG5vIHRleHR1cmUgdmlld3M6IHJldHVybnMgLTEuXG4gICAqXG4gICAqIEBwYXJhbSBfdGV4dHVyZUhhbmRsZSAtIEhhbmRsZSB0byB0aGUgY3ViZSB0ZXh0dXJlXG4gICAqIEByZXR1cm5zIC0xXG4gICAqL1xuICBjcmVhdGVUZXh0dXJlVmlld0N1YmUoX3RleHR1cmVIYW5kbGU6IFdlYkdMUmVzb3VyY2VIYW5kbGUpOiBXZWJHTFJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gLTE7XG4gIH1cblxuICAvKipcbiAgICogV2ViR0wgaGFzIG5vIHRleHR1cmUgdmlld3M6IHJldHVybnMgLTEuXG4gICAqXG4gICAqIEBwYXJhbSBfdGV4dHVyZUhhbmRsZSAtIEhhbmRsZSB0byB0aGUgYXJyYXkgdGV4dHVyZVxuICAgKiBAcGFyYW0gX2FycmF5TGF5ZXJDb3VudCAtIE51bWJlciBvZiBsYXllcnMgb2YgdGhlIHZpZXdcbiAgICogQHJldHVybnMgLTFcbiAgICovXG4gIGNyZWF0ZVRleHR1cmVWaWV3MmRBcnJheShfdGV4dHVyZUhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSwgX2FycmF5TGF5ZXJDb3VudDogQ291bnQpOiBXZWJHTFJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gLTE7XG4gIH1cblxuICAvKipcbiAgICogV2ViR0wgaGFzIG5vIHRleHR1cmUgdmlld3M6IHJldHVybnMgLTEuIExheWVycyBhcmUgYXR0YWNoZWQgd2l0aFxuICAgKiBhdHRhY2hDb2xvckJ1ZmZlckxheWVyVG9GcmFtZUJ1ZmZlck9iamVjdCBpbnN0ZWFkLlxuICAgKlxuICAgKiBAcGFyYW0gX3RleHR1cmVIYW5kbGUgLSBIYW5kbGUgdG8gdGhlIGFycmF5IHRleHR1cmVcbiAgICogQHBhcmFtIF9hcnJheUlkeCAtIExheWVyIHRvIHJlbmRlciB0b1xuICAgKiBAcGFyYW0gX21pcExldmVsIC0gTWlwIGxldmVsIHRvIHJlbmRlciB0b1xuICAgKiBAcmV0dXJucyAtMVxuICAgKi9cbiAgY3JlYXRlVGV4dHVyZVZpZXcyZEFycmF5QXNSZW5kZXJUYXJnZXQoXG4gICAgX3RleHR1cmVIYW5kbGU6IFdlYkdMUmVzb3VyY2VIYW5kbGUsXG4gICAgX2FycmF5SWR4OiBJbmRleCxcbiAgICBfbWlwTGV2ZWw6IEluZGV4XG4gICk6IFdlYkdMUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiAtMTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXZWJHTCBoYXMgbm8gdGV4dHVyZSB2aWV3czogcmV0dXJucyAtMS4gRmFjZXMgYXJlIGF0dGFjaGVkIHdpdGhcbiAgICogYXR0YWNoQ29sb3JCdWZmZXJDdWJlVG9GcmFtZUJ1ZmZlck9iamVjdCBpbnN0ZWFkLlxuICAgKlxuICAgKiBAcGFyYW0gX3RleHR1cmVIYW5kbGUgLSBIYW5kbGUgdG8gdGhlIGN1YmUgdGV4dHVyZVxuICAgKiBAcGFyYW0gX2ZhY2VJZHggLSBGYWNlIHRvIHJlbmRlciB0b1xuICAgKiBAcGFyYW0gX21pcExldmVsIC0gTWlwIGxldmVsIHRvIHJlbmRlciB0b1xuICAgKiBAcmV0dXJucyAtMVxuICAgKi9cbiAgY3JlYXRlQ3ViZVRleHR1cmVWaWV3QXNSZW5kZXJUYXJnZXQoXG4gICAgX3RleHR1cmVIYW5kbGU6IFdlYkdMUmVzb3VyY2VIYW5kbGUsXG4gICAgX2ZhY2VJZHg6IEluZGV4LFxuICAgIF9taXBMZXZlbDogSW5kZXhcbiAgKTogV2ViR0xSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIC0xO1xuICB9XG5cbiAgZGVsZXRlVGV4dHVyZSh0ZXh0dXJlSGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlKSB7XG4gICAgY29uc3QgdGV4dHVyZSA9IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZSh0ZXh0dXJlSGFuZGxlKSBhcyBXZWJHTFRleHR1cmU7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0KCk7XG4gICAgaWYgKHRleHR1cmUgIT0gbnVsbCkge1xuICAgICAgZ2wuZGVsZXRlVGV4dHVyZSh0ZXh0dXJlISk7XG4gICAgICB0aGlzLl9fcmVzb3VyY2VzLmRlbGV0ZVdlYkdMUmVzb3VyY2UodGV4dHVyZUhhbmRsZSk7XG4gICAgICBMb2dnZXIuZGVmYXVsdC5kZWJ1ZyhgZ2wuZGVsZXRlVGV4dHVyZSBjYWxsZWQ6ICR7dGV4dHVyZUhhbmRsZX1gKTtcbiAgICB9XG4gIH1cblxuICBnZW5lcmF0ZU1pcG1hcHMyZCh0ZXh0dXJlSGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlLCB3aWR0aDogbnVtYmVyLCBoZWlnaHQ6IG51bWJlcik6IHZvaWQge1xuICAgIGlmICghTWF0aFV0aWwuaXNQb3dlck9mVHdvVGV4dHVyZSh3aWR0aCwgaGVpZ2h0KSAmJiBNaXNjVXRpbC5pc0lPUygpKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0KCk7XG4gICAgY29uc3QgdGV4dHVyZSA9IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZSh0ZXh0dXJlSGFuZGxlKSBhcyBXZWJHTFRleHR1cmU7XG4gICAgdGhpcy5fX2dsdyEuYmluZFRleHR1cmUyRCgxNSwgdGV4dHVyZSk7XG4gICAgZ2wuZ2VuZXJhdGVNaXBtYXAoZ2wuVEVYVFVSRV8yRCk7XG4gICAgdGhpcy5fX2dsdyEudW5iaW5kVGV4dHVyZTJEKDE1KTtcbiAgfVxuXG4gIGdlbmVyYXRlTWlwbWFwc0N1YmUodGV4dHVyZUhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSwgX3dpZHRoOiBudW1iZXIsIF9oZWlnaHQ6IG51bWJlcik6IHZvaWQge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dCgpO1xuICAgIGNvbnN0IHRleHR1cmUgPSB0aGlzLmdldFdlYkdMUmVzb3VyY2UodGV4dHVyZUhhbmRsZSkgYXMgV2ViR0xUZXh0dXJlO1xuICAgIHRoaXMuX19nbHchLmJpbmRUZXh0dXJlQ3ViZSgxNSwgdGV4dHVyZSk7XG4gICAgZ2wuZ2VuZXJhdGVNaXBtYXAoZ2wuVEVYVFVSRV9DVUJFX01BUCk7XG4gICAgdGhpcy5fX2dsdyEudW5iaW5kVGV4dHVyZUN1YmUoMTUpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlYWRzIHRoZSBwaXhlbHMgb2YgYSByZW5kZXIgdGFyZ2V0IHRleHR1cmUgYXMgUkdCQTgsIGZyb20gdGhlIGZyYW1lIGJ1ZmZlciBvYmplY3QgaXQgaXMgYXR0YWNoZWQgdG8uXG4gICAqIE5vcm1hbGl6ZWQgZml4ZWQtcG9pbnQgYnVmZmVycyBhcmUgcmVhZCBhcyBzdG9yZWQ7IGZsb2F0aW5nLXBvaW50IGJ1ZmZlcnMgYXJlIGNsYW1wZWQgdG8gWzAsIDFdIGFuZCBjb252ZXJ0ZWRcbiAgICogdG8gOCBiaXRzLCBhcyB0aGUgV2ViR1BVIGJhY2tlbmQgZG9lcy5cbiAgICpcbiAgICogQHBhcmFtIF90ZXh0dXJlSGFuZGxlIC0gTm90IHVzZWQ6IHRoZSB0ZXh0dXJlIGlzIHJlYWQgdGhyb3VnaCBpdHMgZnJhbWUgYnVmZmVyIG9iamVjdFxuICAgKiBAcGFyYW0gd2lkdGggLSBXaWR0aCBvZiB0aGUgcmVnaW9uIHRvIHJlYWRcbiAgICogQHBhcmFtIGhlaWdodCAtIEhlaWdodCBvZiB0aGUgcmVnaW9uIHRvIHJlYWRcbiAgICogQHBhcmFtIGZyYW1lQnVmZmVyVWlkIC0gSGFuZGxlIHRvIHRoZSBmcmFtZSBidWZmZXIgb2JqZWN0IHRoZSB0ZXh0dXJlIGlzIGF0dGFjaGVkIHRvXG4gICAqIEBwYXJhbSBjb2xvckF0dGFjaG1lbnRJbmRleCAtIEluZGV4IG9mIHRoZSBjb2xvciBhdHRhY2htZW50IG9mIHRoZSB0ZXh0dXJlXG4gICAqIEByZXR1cm5zIFByb21pc2UgdGhhdCByZXNvbHZlcyB0byB0aGUgcGl4ZWwgZGF0YSwgYHdpZHRoICogNGAgYnl0ZXMgcGVyIHJvdywgc3RhcnRpbmcgZnJvbSB0aGUgYm90dG9tIHJvd1xuICAgKi9cbiAgYXN5bmMgZ2V0VGV4dHVyZVBpeGVsRGF0YShcbiAgICBfdGV4dHVyZUhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSxcbiAgICB3aWR0aDogbnVtYmVyLFxuICAgIGhlaWdodDogbnVtYmVyLFxuICAgIGZyYW1lQnVmZmVyVWlkOiBXZWJHTFJlc291cmNlSGFuZGxlLFxuICAgIGNvbG9yQXR0YWNobWVudEluZGV4OiBudW1iZXJcbiAgKTogUHJvbWlzZTxVaW50OEFycmF5PiB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcbiAgICBjb25zdCBmYm8gPSB0aGlzLmdldFdlYkdMUmVzb3VyY2UoZnJhbWVCdWZmZXJVaWQpIGFzIFdlYkdMRnJhbWVidWZmZXIgfCBudWxsO1xuICAgIGlmIChmYm8gPT0gbnVsbCkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdnZXRUZXh0dXJlUGl4ZWxEYXRhOiB0aGUgdGV4dHVyZSBpcyBub3QgYXR0YWNoZWQgdG8gYSBmcmFtZSBidWZmZXIgb2JqZWN0LicpO1xuICAgIH1cbiAgICBpZiAoY29sb3JBdHRhY2htZW50SW5kZXggPCAwKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ2dldFRleHR1cmVQaXhlbERhdGE6IG9ubHkgYSBjb2xvciBhdHRhY2htZW50IGNhbiBiZSByZWFkIGJhY2ssIG5vdCBhIGRlcHRoIG9yIHN0ZW5jaWwgb25lLicpO1xuICAgIH1cbiAgICBjb25zdCBhdHRhY2htZW50ID0gZ2wuQ09MT1JfQVRUQUNITUVOVDAgKyBjb2xvckF0dGFjaG1lbnRJbmRleDtcbiAgICByZXR1cm4gd2l0aFJlYWRGcmFtZWJ1ZmZlcihnbCwgZmJvLCBhdHRhY2htZW50LCAoKSA9PlxuICAgICAgcmVhZENvbG9yQXR0YWNobWVudEFzUmdiYTgoZ2wsIGF0dGFjaG1lbnQsIDAsIDAsIHdpZHRoLCBoZWlnaHQpXG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbnRlcm5hbCBoZWxwZXIgbWV0aG9kIGZvciBjb21tb24gdGV4dHVyZSBzZXR1cCBvcGVyYXRpb25zLlxuICAgKiBUaGlzIG1ldGhvZCBoYW5kbGVzIG1pcG1hcCBnZW5lcmF0aW9uIGFuZCB0ZXh0dXJlIHBhcmFtZXRlciBzZXR1cC5cbiAgICpcbiAgICogQHBhcmFtIGdsIC0gVGhlIFdlYkdMMiByZW5kZXJpbmcgY29udGV4dFxuICAgKiBAcGFyYW0gd2lkdGggLSBXaWR0aCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gaGVpZ2h0IC0gSGVpZ2h0IG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBnZW5lcmF0ZU1pcG1hcCAtIFdoZXRoZXIgdG8gZ2VuZXJhdGUgbWlwbWFwc1xuICAgKi9cbiAgcHJpdmF0ZSBfX2dlbmVyYXRlTWlwbWFwc0FuZFVuYmluZChcbiAgICBnbDogV2ViR0wyUmVuZGVyaW5nQ29udGV4dCxcbiAgICBfd2lkdGg6IG51bWJlcixcbiAgICBfaGVpZ2h0OiBudW1iZXIsXG4gICAgX2dlbmVyYXRlTWlwbWFwOiBib29sZWFuXG4gICkge1xuICAgIC8vIGdsLnRleFBhcmFtZXRlcmkoZ2wuVEVYVFVSRV8yRCwgZ2wuVEVYVFVSRV9XUkFQX1MsIHdyYXBTLmluZGV4KTtcbiAgICAvLyBnbC50ZXhQYXJhbWV0ZXJpKGdsLlRFWFRVUkVfMkQsIGdsLlRFWFRVUkVfV1JBUF9ULCB3cmFwVC5pbmRleCk7XG4gICAgLy8gZ2wudGV4UGFyYW1ldGVyaShnbC5URVhUVVJFXzJELCBnbC5URVhUVVJFX01BR19GSUxURVIsIG1hZ0ZpbHRlci5pbmRleCk7XG4gICAgLy8gZ2wudGV4UGFyYW1ldGVyaShnbC5URVhUVVJFXzJELCBnbC5URVhUVVJFX01JTl9GSUxURVIsIG1pbkZpbHRlci5pbmRleCk7XG4gICAgLy8gaWYgKGlzUHJlbXVsdGlwbGllZEFscGhhKSB7XG4gICAgLy8gICAvLyBnbC50ZXhQYXJhbWV0ZXJpKGdsLlRFWFRVUkVfMkQsIGdsLlVOUEFDS19QUkVNVUxUSVBMWV9BTFBIQV9XRUJHTCwgZmFsc2UpO1xuICAgIC8vIH0gZWxzZSB7XG4gICAgLy8gICAvLyBnbC50ZXhQYXJhbWV0ZXJpKGdsLlRFWFRVUkVfMkQsIGdsLlVOUEFDS19QUkVNVUxUSVBMWV9BTFBIQV9XRUJHTCwgdHJ1ZSk7XG4gICAgLy8gfVxuICAgIC8vIGlmIChNYXRoVXRpbC5pc1Bvd2VyT2ZUd29UZXh0dXJlKHdpZHRoLCBoZWlnaHQpKSB7XG4gICAgLy8gaWYgKGFuaXNvdHJvcHkpIHtcbiAgICAvLyAgIGlmICh0aGlzLl9fZ2x3IS53ZWJnbDJFeHRURkEpIHtcbiAgICAvLyAgICAgZ2wudGV4UGFyYW1ldGVyaShnbC5URVhUVVJFXzJELCB0aGlzLl9fZ2x3IS53ZWJnbDJFeHRURkEhLlRFWFRVUkVfTUFYX0FOSVNPVFJPUFlfRVhULCA0KTtcbiAgICAvLyAgIH1cbiAgICAvLyB9XG5cbiAgICBnbC5nZW5lcmF0ZU1pcG1hcChnbC5URVhUVVJFXzJEKTtcblxuICAgIHRoaXMuX19nbHchLnVuYmluZFRleHR1cmUyRCgxNSk7XG4gIH1cblxuICAvKipcbiAgICogUmVhZHMgYSByZWdpb24gb2YgbWlwIGxldmVsIDAgb2YgYSAyRCB0ZXh0dXJlIGFzIFJHQkE4LCB0aHJvdWdoIGEgdGVtcG9yYXJ5IGZyYW1lIGJ1ZmZlciBvYmplY3QuXG4gICAqIE5vcm1hbGl6ZWQgZml4ZWQtcG9pbnQgdGV4dHVyZXMgYXJlIHJlYWQgYXMgc3RvcmVkOyBmbG9hdGluZy1wb2ludCB0ZXh0dXJlcyBhcmUgY2xhbXBlZCB0byBbMCwgMV0gYW5kIGNvbnZlcnRlZFxuICAgKiB0byA4IGJpdHMsIGFzIHRoZSBXZWJHUFUgYmFja2VuZCBkb2VzLiBUZXhlbHMgb3V0c2lkZSB0aGUgdGV4dHVyZSBhcmUgcmV0dXJuZWQgYXMgemVyby5cbiAgICpcbiAgICogQHBhcmFtIHRleFVpZCAtIEhhbmRsZSB0byB0aGUgdGV4dHVyZSB0byByZWFkIGZyb21cbiAgICogQHBhcmFtIHggLSBYIG9mZnNldCBvZiB0aGUgcmVnaW9uLCBpbiB0ZXhlbHMgZnJvbSB0aGUgbGVmdFxuICAgKiBAcGFyYW0geSAtIFkgb2Zmc2V0IG9mIHRoZSByZWdpb24sIGluIHRleGVscyBmcm9tIHRleGVsIHJvdyAwICh0aGUgYm90dG9tIHJvdyBvZiBhIHJlbmRlciB0YXJnZXQsIHRoZSBmaXJzdCByb3cgb2ZcbiAgICogdGhlIHVwbG9hZGVkIGltYWdlIG9yIGRhdGEgb2YgYW5vdGhlciB0ZXh0dXJlKVxuICAgKiBAcGFyYW0gd2lkdGggLSBXaWR0aCBvZiB0aGUgcmVnaW9uIHRvIHJlYWRcbiAgICogQHBhcmFtIGhlaWdodCAtIEhlaWdodCBvZiB0aGUgcmVnaW9uIHRvIHJlYWRcbiAgICogQHJldHVybnMgVGhlIHBpeGVsIGRhdGEsIGB3aWR0aCAqIDRgIGJ5dGVzIHBlciByb3cgZnJvbSB0ZXhlbCByb3cgYHlgLCBvciBhbiBlbXB0eSBhcnJheSBmb3IgYSBtaXNzaW5nIHRleHR1cmUgb3JcbiAgICogYW4gZW1wdHkgcmVnaW9uXG4gICAqIEB0aHJvd3MgV2hlbiB0aGUgdGV4dHVyZSBjYW5ub3QgYmUgYXR0YWNoZWQgYXMgYSBjb2xvciBidWZmZXIgKGUuZy4gYSBkZXB0aCwgY29tcHJlc3NlZCBvciBSR0IgZmxvYXQgdGV4dHVyZSlcbiAgICovXG4gIGdldFBpeGVsRGF0YUZyb21UZXh0dXJlKHRleFVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZSwgeDogbnVtYmVyLCB5OiBudW1iZXIsIHdpZHRoOiBudW1iZXIsIGhlaWdodDogbnVtYmVyKSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcbiAgICBjb25zdCB0ZXh0dXJlID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKHRleFVpZCkgYXMgV2ViR0xUZXh0dXJlIHwgbnVsbDtcbiAgICBpZiAodGV4dHVyZSA9PSBudWxsIHx8IHdpZHRoIDw9IDAgfHwgaGVpZ2h0IDw9IDApIHtcbiAgICAgIHJldHVybiBuZXcgVWludDhBcnJheSgwKTtcbiAgICB9XG4gICAgY29uc3QgZmJvID0gZ2wuY3JlYXRlRnJhbWVidWZmZXIoKSE7XG4gICAgdHJ5IHtcbiAgICAgIHJldHVybiB3aXRoUmVhZEZyYW1lYnVmZmVyKGdsLCBmYm8sIGdsLkNPTE9SX0FUVEFDSE1FTlQwLCAoKSA9PiB7XG4gICAgICAgIGdsLmZyYW1lYnVmZmVyVGV4dHVyZTJEKGdsLlJFQURfRlJBTUVCVUZGRVIsIGdsLkNPTE9SX0FUVEFDSE1FTlQwLCBnbC5URVhUVVJFXzJELCB0ZXh0dXJlLCAwKTtcbiAgICAgICAgY29uc3Qgc3RhdHVzID0gZ2wuY2hlY2tGcmFtZWJ1ZmZlclN0YXR1cyhnbC5SRUFEX0ZSQU1FQlVGRkVSKTtcbiAgICAgICAgaWYgKHN0YXR1cyAhPT0gZ2wuRlJBTUVCVUZGRVJfQ09NUExFVEUpIHtcbiAgICAgICAgICB0aHJvdyBuZXcgRXJyb3IoXG4gICAgICAgICAgICBgZ2V0UGl4ZWxEYXRhRnJvbVRleHR1cmU6IHRoZSB0ZXh0dXJlIGNhbm5vdCBiZSByZWFkIGJhY2sgKGZyYW1lYnVmZmVyIHN0YXR1cyAweCR7c3RhdHVzLnRvU3RyaW5nKDE2KX0pLmBcbiAgICAgICAgICApO1xuICAgICAgICB9XG4gICAgICAgIHJldHVybiByZWFkQ29sb3JBdHRhY2htZW50QXNSZ2JhOChnbCwgZ2wuQ09MT1JfQVRUQUNITUVOVDAsIHgsIHksIHdpZHRoLCBoZWlnaHQpO1xuICAgICAgfSk7XG4gICAgfSBmaW5hbGx5IHtcbiAgICAgIGdsLmRlbGV0ZUZyYW1lYnVmZmVyKGZibyk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFJlYWRzIHBpeGVsIGRhdGEgZGlyZWN0bHkgZnJvbSBhIDJEIHRleHR1cmUgYXN5bmNocm9ub3VzbHkuXG4gICAqIFRoaXMgaXMgdGhlIGFzeW5jIHZlcnNpb24gb2YgZ2V0UGl4ZWxEYXRhRnJvbVRleHR1cmUgZm9yIEFQSSBjb25zaXN0ZW5jeSB3aXRoIFdlYkdQVS5cbiAgICpcbiAgICogQHBhcmFtIHRleFVpZCAtIEhhbmRsZSB0byB0aGUgdGV4dHVyZSB0byByZWFkIGZyb21cbiAgICogQHBhcmFtIHggLSBYIG9mZnNldCB0byBzdGFydCByZWFkaW5nIGZyb21cbiAgICogQHBhcmFtIHkgLSBZIG9mZnNldCB0byBzdGFydCByZWFkaW5nIGZyb21cbiAgICogQHBhcmFtIHdpZHRoIC0gV2lkdGggb2YgdGhlIHJlZ2lvbiB0byByZWFkXG4gICAqIEBwYXJhbSBoZWlnaHQgLSBIZWlnaHQgb2YgdGhlIHJlZ2lvbiB0byByZWFkXG4gICAqIEByZXR1cm5zIFByb21pc2UgcmVzb2x2aW5nIHRvIHRoZSBwaXhlbCBkYXRhIGFzIGEgVWludDhBcnJheSBpbiBSR0JBIGZvcm1hdFxuICAgKi9cbiAgYXN5bmMgZ2V0UGl4ZWxEYXRhRnJvbVRleHR1cmVBc3luYyhcbiAgICB0ZXhVaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUsXG4gICAgeDogbnVtYmVyLFxuICAgIHk6IG51bWJlcixcbiAgICB3aWR0aDogbnVtYmVyLFxuICAgIGhlaWdodDogbnVtYmVyXG4gICk6IFByb21pc2U8VWludDhBcnJheT4ge1xuICAgIC8vIFdlYkdMIHJlYWRQaXhlbHMgaXMgc3luY2hyb25vdXMsIHNvIHdlIGp1c3Qgd3JhcCB0aGUgc3luYyB2ZXJzaW9uXG4gICAgcmV0dXJuIHRoaXMuZ2V0UGl4ZWxEYXRhRnJvbVRleHR1cmUodGV4VWlkLCB4LCB5LCB3aWR0aCwgaGVpZ2h0KTtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUtBLFNBQVMsZ0JBQWdCO0FBQ3pCLFNBQVMsY0FBYztBQUN2QixTQUFTLGdCQUFnQjtBQWdCekIsU0FBUyxxQkFBcUI7QUFJOUIsU0FBUyw0QkFBNEIsMkJBQTJCO0FBQ2hFLFNBQVMsK0JBQStCO0FBQ3hDLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsMkJBQTJCO0FBc0I3QixJQUFNLGdCQUFOLE1BQW9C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QWtCLEdBQUcsbUJBQW1CLEdBQUcsWUFBWSxTQUFTLENBQUM7QUFDNUYsY0FBTSxTQUFTLEdBQUcsdUJBQXVCLEdBQUcsZ0JBQWdCO0FBQzVELFlBQUksV0FBVyxHQUFHLHNCQUFzQjtBQUN0QyxnQkFBTSxJQUFJO0FBQUEsWUFDUixrRkFBa0YsT0FBTyxTQUFTLEVBQUUsQ0FBQztBQUFBLFVBQ3ZHO0FBQUEsUUFDRjtBQUNBLGVBQU8sMkJBQTJCLElBQUksR0FBRyxtQkFBbUIsR0FBRyxHQUFHLE9BQU8sTUFBTTtBQUFBLE1BQ2pGLENBQUM7QUFBQSxJQUNILFVBQUU7QUFDQSxTQUFHLGtCQUFrQixHQUFHO0FBQUEsSUFDMUI7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBYUEsTUFBTSw2QkFDSixRQUNBLEdBQ0EsR0FDQSxPQUNBLFFBQ3FCO0FBRXJCLFdBQU8sS0FBSyx3QkFBd0IsUUFBUSxHQUFHLEdBQUcsT0FBTyxNQUFNO0FBQUEsRUFDakU7QUFDRjsiLAogICJuYW1lcyI6IFsiX19yZXNvdXJjZXMiLCAiX19jb21wcmVzc2VkVGV4dHVyZXMiLCAiX19zYW1wbGVycyIsICJfX3VwbG9hZHMiLCAiX19nZW5lcmF0ZU1pcG1hcHNBbmRVbmJpbmQiLCAiX19nbHciLCAiX19yZWdpc3RlclJlc291cmNlIl0KfQo=
