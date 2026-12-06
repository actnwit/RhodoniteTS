// src/webgl/WebGLTextures.ts
import { MathUtil } from "../foundation/math/MathUtil.js";
import { Logger } from "../foundation/misc/Logger.js";
import { MiscUtil } from "../foundation/misc/MiscUtil.js";
import { GL_TEXTURE_2D } from "../types/WebGLConstants.js";
import { readColorAttachmentAsRgba8, withReadFramebuffer } from "./readColorAttachmentAsRgba8.js";
import { WebGLCompressedTextures } from "./WebGLCompressedTextures.js";
import { WebGLSamplers } from "./WebGLSamplers.js";
import { WebGLTextureUploads } from "./WebGLTextureUploads.js";
var WebGLTextures = class {
  constructor(resources) {
    this.fD = resources;
    this.bG = new WebGLCompressedTextures({
      getContextWrapper: () => this.fD.getContextWrapper(),
      registerResource: (obj) => this.fD.registerResource(obj)
    });
    this.$F = new WebGLSamplers({
      getContextWrapper: () => this.fD.getContextWrapper(),
      registerResource: (obj) => this.fD.registerResource(obj)
    });
    this.aG = new WebGLTextureUploads({
      getContextWrapper: () => this.fD.getContextWrapper(),
      registerResource: (obj) => this.fD.registerResource(obj),
      getWebGLResource: (handle) => this.fD.getWebGLResource(handle),
      generateMipmapsAndUnbind: (gl, width, height, generateMipmap) => this.cG(gl, width, height, generateMipmap)
    });
  }
  get eD() {
    return this.fD.getContextWrapper();
  }
  gD(obj) {
    return this.fD.registerResource(obj);
  }
  getWebGLResource(handle) {
    return this.fD.getWebGLResource(handle);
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
    const gl = this.eD.getRawContextAsWebGL2();
    const texture = gl.createTexture();
    this.eD.bindTexture2D(15, texture);
    gl.texStorage2D(GL_TEXTURE_2D, levels, internalFormat.index, width, height);
    const resourceHandle = this.gD(texture);
    this.eD.unbindTexture2D(15);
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
    return this.$F.createTextureSampler({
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
    return this.$F.createOrGetTextureSamplerClampToEdgeLinear();
  }
  createOrGetTextureSamplerRepeatNearest() {
    return this.$F.createOrGetTextureSamplerRepeatNearest();
  }
  createOrGetTextureSamplerRepeatTriLinear() {
    return this.$F.createOrGetTextureSamplerRepeatTriLinear();
  }
  createOrGetTextureSamplerShadow() {
    return this.$F.createOrGetTextureSamplerShadow();
  }
  async createTextureFromImageBitmapData(imageData, {
    internalFormat,
    width,
    height,
    format,
    type,
    generateMipmap
  }) {
    return this.aG.createTextureFromImageBitmapData(imageData, {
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
    return this.aG.createTextureFromHTMLImageElement(imageData, {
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
    this.aG.loadImageToMipLevelOfTexture2D({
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
    const gl = this.eD.getRawContextAsWebGL2();
    const texture = gl.createTexture();
    const resourceHandle = this.gD(texture);
    this.eD.bindTexture2DArray(15, texture);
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
    this.eD.unbindTexture2DArray(15);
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
    const gl = this.eD.getRawContextAsWebGL2();
    const texture = gl.createTexture();
    const resourceHandle = this.gD(texture);
    this.eD.bindTexture2D(15, texture);
    gl.texStorage2D(GL_TEXTURE_2D, mipLevelCount, format.index, width, height);
    this.eD.unbindTexture2D(15);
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
    const gl = this.eD.getRawContextAsWebGL2();
    const texture = gl.createTexture();
    const resourceHandle = this.gD(texture);
    this.eD.bindTexture2D(15, texture);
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
    this.cG(gl, width, height, generateMipmap);
    return resourceHandle;
  }
  /**
   * Creates a compressed texture from pre-transcoded texture data for multiple mip levels.
   */
  async createCompressedTexture(textureDataArray, compressionTextureType) {
    return this.bG.createCompressedTexture(textureDataArray, compressionTextureType);
  }
  /**
   * Creates a compressed texture from a Basis Universal file.
   */
  createCompressedTextureFromBasis(basisFile, {
    border
  }) {
    return this.bG.createCompressedTextureFromBasis(basisFile, { border });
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
    const gl = this.eD.getRawContextAsWebGL2();
    const texture = gl.createTexture();
    const resourceHandle = this.gD(texture);
    this.eD.bindTexture2D(15, texture);
    gl.texStorage2D(gl.TEXTURE_2D, mipLevelCount, format.index, width, height);
    this.eD.unbindTexture2D(15);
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
    const gl = this.eD.getRawContextAsWebGL2();
    const texture = gl.createTexture();
    const resourceHandle = this.gD(texture);
    this.eD.bindTexture2DArray(15, texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, internalFormat.index, width, height, arrayLength);
    this.eD.unbindTexture2DArray(15);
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
    const gl = this.eD.getRawContextAsWebGL2();
    const texture = gl.createTexture();
    const resourceHandle = this.gD(texture);
    this.eD.bindTextureCube(15, texture);
    gl.texStorage2D(gl.TEXTURE_CUBE_MAP, mipLevelCount, format.index, width, height);
    this.eD.unbindTextureCube(15);
    return resourceHandle;
  }
  setWebGLTextureDirectly(webGLTexture) {
    const texture = webGLTexture;
    const resourceHandle = this.gD(texture);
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
    this.eD.bindTexture2D(15, texture);
    const gl = this.eD.getRawContextAsWebGL2();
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
    this.eD.unbindTexture2D(15);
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
    const gl = this.eD.getRawContext();
    if (texture != null) {
      gl.deleteTexture(texture);
      this.fD.deleteWebGLResource(textureHandle);
      Logger.default.debug(`gl.deleteTexture called: ${textureHandle}`);
    }
  }
  generateMipmaps2d(textureHandle, width, height) {
    if (!MathUtil.isPowerOfTwoTexture(width, height) && MiscUtil.isIOS()) {
      return;
    }
    const gl = this.eD.getRawContext();
    const texture = this.getWebGLResource(textureHandle);
    this.eD.bindTexture2D(15, texture);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.eD.unbindTexture2D(15);
  }
  generateMipmapsCube(textureHandle, _width, _height) {
    const gl = this.eD.getRawContext();
    const texture = this.getWebGLResource(textureHandle);
    this.eD.bindTextureCube(15, texture);
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    this.eD.unbindTextureCube(15);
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
    const gl = this.eD.getRawContextAsWebGL2();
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
  cG(gl, _width, _height, _generateMipmap) {
    gl.generateMipmap(gl.TEXTURE_2D);
    this.eD.unbindTexture2D(15);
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
    const gl = this.eD.getRawContextAsWebGL2();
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
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vc3JjL3dlYmdsL1dlYkdMVGV4dHVyZXMudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB0eXBlIHsgQ29tcG9uZW50VHlwZUVudW0gfSBmcm9tICcuLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL0NvbXBvbmVudFR5cGUnO1xuaW1wb3J0IHR5cGUgeyBDb21wcmVzc2lvblRleHR1cmVUeXBlRW51bSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvQ29tcHJlc3Npb25UZXh0dXJlVHlwZSc7XG5pbXBvcnQgdHlwZSB7IFBpeGVsRm9ybWF0RW51bSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvUGl4ZWxGb3JtYXQnO1xuaW1wb3J0IHR5cGUgeyBUZXh0dXJlRm9ybWF0RW51bSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvVGV4dHVyZUZvcm1hdCc7XG5pbXBvcnQgdHlwZSB7IFRleHR1cmVQYXJhbWV0ZXJFbnVtIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9UZXh0dXJlUGFyYW1ldGVyJztcbmltcG9ydCB7IE1hdGhVdGlsIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9tYXRoL01hdGhVdGlsJztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uL2ZvdW5kYXRpb24vbWlzYy9Mb2dnZXInO1xuaW1wb3J0IHsgTWlzY1V0aWwgfSBmcm9tICcuLi9mb3VuZGF0aW9uL21pc2MvTWlzY1V0aWwnO1xuaW1wb3J0IHR5cGUgeyBEaXJlY3RUZXh0dXJlRGF0YSwgSW1hZ2VCaXRtYXBEYXRhLCBUZXh0dXJlRGF0YSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnknO1xuaW1wb3J0IHR5cGUgeyBCYXNpc0ZpbGUgfSBmcm9tICcuLi90eXBlcy9CYXNpc1RleHR1cmUnO1xuaW1wb3J0IHR5cGUge1xuICBDR0FQSVJlc291cmNlSGFuZGxlLFxuICBDb3VudCxcbiAgSW5kZXgsXG4gIE9mZnNldCxcbiAgU2l6ZSxcbiAgVHlwZWRBcnJheSxcbiAgV2ViR0xSZXNvdXJjZUhhbmRsZSxcbn0gZnJvbSAnLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHsgR0xfVEVYVFVSRV8yRCB9IGZyb20gJy4uL3R5cGVzL1dlYkdMQ29uc3RhbnRzJztcbmltcG9ydCB7IHJlYWRDb2xvckF0dGFjaG1lbnRBc1JnYmE4LCB3aXRoUmVhZEZyYW1lYnVmZmVyIH0gZnJvbSAnLi9yZWFkQ29sb3JBdHRhY2htZW50QXNSZ2JhOCc7XG5pbXBvcnQgeyBXZWJHTENvbXByZXNzZWRUZXh0dXJlcyB9IGZyb20gJy4vV2ViR0xDb21wcmVzc2VkVGV4dHVyZXMnO1xuaW1wb3J0IHR5cGUgeyBXZWJHTENvbnRleHRXcmFwcGVyIH0gZnJvbSAnLi9XZWJHTENvbnRleHRXcmFwcGVyJztcbmltcG9ydCB0eXBlIHsgUm5XZWJHTFRleHR1cmUgfSBmcm9tICcuL1dlYkdMRXh0ZW5kZWRUeXBlcyc7XG5pbXBvcnQgdHlwZSB7IFdlYkdMUmVzb3VyY2UgfSBmcm9tICcuL1dlYkdMUmVzb3VyY2VSZXBvc2l0b3J5JztcbmltcG9ydCB7IFdlYkdMU2FtcGxlcnMgfSBmcm9tICcuL1dlYkdMU2FtcGxlcnMnO1xuaW1wb3J0IHsgV2ViR0xUZXh0dXJlVXBsb2FkcyB9IGZyb20gJy4vV2ViR0xUZXh0dXJlVXBsb2Fkcyc7XG5cbi8qKlxuICogV2hhdCBgV2ViR0xUZXh0dXJlc2AgbmVlZHMgZnJvbSB0aGUgcmVzb3VyY2UgcmVwb3NpdG9yeSB0aGF0IG93bnMgaXQuXG4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgV2ViR0xUZXh0dXJlUmVzb3VyY2VzIHtcbiAgLyoqIFRoZSBjdXJyZW50IFdlYkdMIGNvbnRleHQgd3JhcHBlciwgd2hpY2ggaXMgcmVwbGFjZWQgd2hlbiBhIGNvbnRleHQgaXMgYWRkZWQuICovXG4gIGdldENvbnRleHRXcmFwcGVyKCk6IFdlYkdMQ29udGV4dFdyYXBwZXIgfCB1bmRlZmluZWQ7XG4gIC8qKiBSZWdpc3RlcnMgYSBXZWJHTCBvYmplY3QgYW5kIHJldHVybnMgaXRzIHJlc291cmNlIGhhbmRsZS4gKi9cbiAgcmVnaXN0ZXJSZXNvdXJjZShvYmo6IFdlYkdMUmVzb3VyY2UpOiBXZWJHTFJlc291cmNlSGFuZGxlO1xuICAvKiogUmV0dXJucyB0aGUgV2ViR0wgb2JqZWN0IG9mIGEgcmVzb3VyY2UgaGFuZGxlLiAqL1xuICBnZXRXZWJHTFJlc291cmNlKGhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSk6IFdlYkdMUmVzb3VyY2UgfCBudWxsO1xuICAvKiogUmVtb3ZlcyBhIHJlc291cmNlIGhhbmRsZSBmcm9tIHRoZSByZXBvc2l0b3J5LiAqL1xuICBkZWxldGVXZWJHTFJlc291cmNlKGhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSk6IHZvaWQ7XG59XG5cbi8qKlxuICogQ3JlYXRlcyB0aGUgMkQsIGFycmF5LCBjdWJlIGFuZCBjb21wcmVzc2VkIHRleHR1cmVzIG9mIHRoZSBXZWJHTCBiYWNrZW5kLCB0aGVpciBzYW1wbGVycyBhbmQgdGV4dHVyZSB2aWV3cyxcbiAqIGdlbmVyYXRlcyB0aGVpciBtaXAgbGV2ZWxzLCB1cGxvYWRzIGltYWdlIGRhdGEgYW5kIHJlYWRzIDJEIHRleHR1cmVzIGJhY2suXG4gKlxuICogT3duZWQgYnkgYFdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5YCwgd2hpY2ggZXhwb3NlcyB0aGVzZSBvcGVyYXRpb25zIHRocm91Z2ggaXRzIHB1YmxpYyBtZXRob2RzLlxuICovXG5leHBvcnQgY2xhc3MgV2ViR0xUZXh0dXJlcyB7XG4gIHByaXZhdGUgX19yZXNvdXJjZXM6IFdlYkdMVGV4dHVyZVJlc291cmNlcztcbiAgcHJpdmF0ZSBfX2NvbXByZXNzZWRUZXh0dXJlczogV2ViR0xDb21wcmVzc2VkVGV4dHVyZXM7XG4gIHByaXZhdGUgX19zYW1wbGVyczogV2ViR0xTYW1wbGVycztcbiAgcHJpdmF0ZSBfX3VwbG9hZHM6IFdlYkdMVGV4dHVyZVVwbG9hZHM7XG5cbiAgY29uc3RydWN0b3IocmVzb3VyY2VzOiBXZWJHTFRleHR1cmVSZXNvdXJjZXMpIHtcbiAgICB0aGlzLl9fcmVzb3VyY2VzID0gcmVzb3VyY2VzO1xuICAgIHRoaXMuX19jb21wcmVzc2VkVGV4dHVyZXMgPSBuZXcgV2ViR0xDb21wcmVzc2VkVGV4dHVyZXMoe1xuICAgICAgZ2V0Q29udGV4dFdyYXBwZXI6ICgpID0+IHRoaXMuX19yZXNvdXJjZXMuZ2V0Q29udGV4dFdyYXBwZXIoKSxcbiAgICAgIHJlZ2lzdGVyUmVzb3VyY2U6IG9iaiA9PiB0aGlzLl9fcmVzb3VyY2VzLnJlZ2lzdGVyUmVzb3VyY2Uob2JqKSxcbiAgICB9KTtcbiAgICB0aGlzLl9fc2FtcGxlcnMgPSBuZXcgV2ViR0xTYW1wbGVycyh7XG4gICAgICBnZXRDb250ZXh0V3JhcHBlcjogKCkgPT4gdGhpcy5fX3Jlc291cmNlcy5nZXRDb250ZXh0V3JhcHBlcigpLFxuICAgICAgcmVnaXN0ZXJSZXNvdXJjZTogb2JqID0+IHRoaXMuX19yZXNvdXJjZXMucmVnaXN0ZXJSZXNvdXJjZShvYmopLFxuICAgIH0pO1xuICAgIHRoaXMuX191cGxvYWRzID0gbmV3IFdlYkdMVGV4dHVyZVVwbG9hZHMoe1xuICAgICAgZ2V0Q29udGV4dFdyYXBwZXI6ICgpID0+IHRoaXMuX19yZXNvdXJjZXMuZ2V0Q29udGV4dFdyYXBwZXIoKSxcbiAgICAgIHJlZ2lzdGVyUmVzb3VyY2U6IG9iaiA9PiB0aGlzLl9fcmVzb3VyY2VzLnJlZ2lzdGVyUmVzb3VyY2Uob2JqKSxcbiAgICAgIGdldFdlYkdMUmVzb3VyY2U6IGhhbmRsZSA9PiB0aGlzLl9fcmVzb3VyY2VzLmdldFdlYkdMUmVzb3VyY2UoaGFuZGxlKSxcbiAgICAgIGdlbmVyYXRlTWlwbWFwc0FuZFVuYmluZDogKGdsLCB3aWR0aCwgaGVpZ2h0LCBnZW5lcmF0ZU1pcG1hcCkgPT5cbiAgICAgICAgdGhpcy5fX2dlbmVyYXRlTWlwbWFwc0FuZFVuYmluZChnbCwgd2lkdGgsIGhlaWdodCwgZ2VuZXJhdGVNaXBtYXApLFxuICAgIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSBnZXQgX19nbHcoKTogV2ViR0xDb250ZXh0V3JhcHBlciB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19yZXNvdXJjZXMuZ2V0Q29udGV4dFdyYXBwZXIoKTtcbiAgfVxuXG4gIHByaXZhdGUgX19yZWdpc3RlclJlc291cmNlKG9iajogV2ViR0xSZXNvdXJjZSk6IFdlYkdMUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fcmVzb3VyY2VzLnJlZ2lzdGVyUmVzb3VyY2Uob2JqKTtcbiAgfVxuXG4gIHByaXZhdGUgZ2V0V2ViR0xSZXNvdXJjZShoYW5kbGU6IFdlYkdMUmVzb3VyY2VIYW5kbGUpOiBXZWJHTFJlc291cmNlIHwgbnVsbCB7XG4gICAgcmV0dXJuIHRoaXMuX19yZXNvdXJjZXMuZ2V0V2ViR0xSZXNvdXJjZShoYW5kbGUpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSAyRCB0ZXh0dXJlIHdpdGggaW1tdXRhYmxlIHN0b3JhZ2UgdXNpbmcgdGV4U3RvcmFnZTJELlxuICAgKiBUaGlzIG1ldGhvZCBhbGxvY2F0ZXMgdGV4dHVyZSBzdG9yYWdlIHdpdGggdGhlIHNwZWNpZmllZCBwYXJhbWV0ZXJzLlxuICAgKlxuICAgKiBAcGFyYW0gcGFyYW1zIC0gQ29uZmlndXJhdGlvbiBvYmplY3QgZm9yIHRleHR1cmUgY3JlYXRpb25cbiAgICogQHBhcmFtIHBhcmFtcy5sZXZlbHMgLSBOdW1iZXIgb2YgbWlwbWFwIGxldmVscyB0byBhbGxvY2F0ZVxuICAgKiBAcGFyYW0gcGFyYW1zLmludGVybmFsRm9ybWF0IC0gSW50ZXJuYWwgZm9ybWF0IG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMud2lkdGggLSBXaWR0aCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW1zLmhlaWdodCAtIEhlaWdodCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcmV0dXJucyBUaGUgaGFuZGxlIG9mIHRoZSBjcmVhdGVkIHRleHR1cmVcbiAgICovXG4gIGNyZWF0ZVRleFN0b3JhZ2UyRCh7XG4gICAgbGV2ZWxzLFxuICAgIGludGVybmFsRm9ybWF0LFxuICAgIHdpZHRoLFxuICAgIGhlaWdodCxcbiAgfToge1xuICAgIGxldmVsczogSW5kZXg7XG4gICAgaW50ZXJuYWxGb3JtYXQ6IFRleHR1cmVQYXJhbWV0ZXJFbnVtIHwgUGl4ZWxGb3JtYXRFbnVtO1xuICAgIHdpZHRoOiBTaXplO1xuICAgIGhlaWdodDogU2l6ZTtcbiAgfSk6IFdlYkdMUmVzb3VyY2VIYW5kbGUge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG4gICAgY29uc3QgdGV4dHVyZSA9IGdsLmNyZWF0ZVRleHR1cmUoKTtcbiAgICB0aGlzLl9fZ2x3IS5iaW5kVGV4dHVyZTJEKDE1LCB0ZXh0dXJlISk7XG4gICAgZ2wudGV4U3RvcmFnZTJEKEdMX1RFWFRVUkVfMkQsIGxldmVscywgaW50ZXJuYWxGb3JtYXQuaW5kZXgsIHdpZHRoLCBoZWlnaHQpO1xuICAgIGNvbnN0IHJlc291cmNlSGFuZGxlID0gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2UodGV4dHVyZSEpO1xuICAgIHRoaXMuX19nbHchLnVuYmluZFRleHR1cmUyRCgxNSk7XG5cbiAgICByZXR1cm4gcmVzb3VyY2VIYW5kbGU7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIG5ldyB0ZXh0dXJlIHNhbXBsZXIgd2l0aCB0aGUgc3BlY2lmaWVkIGZpbHRlcmluZyBhbmQgd3JhcHBpbmcgcGFyYW1ldGVycy5cbiAgICovXG4gIGNyZWF0ZVRleHR1cmVTYW1wbGVyKHtcbiAgICBtYWdGaWx0ZXIsXG4gICAgbWluRmlsdGVyLFxuICAgIHdyYXBTLFxuICAgIHdyYXBULFxuICAgIHdyYXBSLFxuICAgIGFuaXNvdHJvcHksXG4gICAgc2hhZG93Q29tcGFyZU1vZGUsXG4gIH06IHtcbiAgICBtYWdGaWx0ZXI6IFRleHR1cmVQYXJhbWV0ZXJFbnVtO1xuICAgIG1pbkZpbHRlcjogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gICAgd3JhcFM6IFRleHR1cmVQYXJhbWV0ZXJFbnVtO1xuICAgIHdyYXBUOiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICB3cmFwUjogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gICAgYW5pc290cm9weTogYm9vbGVhbjtcbiAgICBzaGFkb3dDb21wYXJlTW9kZTogYm9vbGVhbjtcbiAgfSkge1xuICAgIHJldHVybiB0aGlzLl9fc2FtcGxlcnMuY3JlYXRlVGV4dHVyZVNhbXBsZXIoe1xuICAgICAgbWFnRmlsdGVyLFxuICAgICAgbWluRmlsdGVyLFxuICAgICAgd3JhcFMsXG4gICAgICB3cmFwVCxcbiAgICAgIHdyYXBSLFxuICAgICAgYW5pc290cm9weSxcbiAgICAgIHNoYWRvd0NvbXBhcmVNb2RlLFxuICAgIH0pO1xuICB9XG5cbiAgY3JlYXRlT3JHZXRUZXh0dXJlU2FtcGxlckNsYW1wVG9FZGdlTGluZWFyKCkge1xuICAgIHJldHVybiB0aGlzLl9fc2FtcGxlcnMuY3JlYXRlT3JHZXRUZXh0dXJlU2FtcGxlckNsYW1wVG9FZGdlTGluZWFyKCk7XG4gIH1cblxuICBjcmVhdGVPckdldFRleHR1cmVTYW1wbGVyUmVwZWF0TmVhcmVzdCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3NhbXBsZXJzLmNyZWF0ZU9yR2V0VGV4dHVyZVNhbXBsZXJSZXBlYXROZWFyZXN0KCk7XG4gIH1cblxuICBjcmVhdGVPckdldFRleHR1cmVTYW1wbGVyUmVwZWF0VHJpTGluZWFyKCkge1xuICAgIHJldHVybiB0aGlzLl9fc2FtcGxlcnMuY3JlYXRlT3JHZXRUZXh0dXJlU2FtcGxlclJlcGVhdFRyaUxpbmVhcigpO1xuICB9XG5cbiAgY3JlYXRlT3JHZXRUZXh0dXJlU2FtcGxlclNoYWRvdygpIHtcbiAgICByZXR1cm4gdGhpcy5fX3NhbXBsZXJzLmNyZWF0ZU9yR2V0VGV4dHVyZVNhbXBsZXJTaGFkb3coKTtcbiAgfVxuXG4gIGFzeW5jIGNyZWF0ZVRleHR1cmVGcm9tSW1hZ2VCaXRtYXBEYXRhKFxuICAgIGltYWdlRGF0YTogSW1hZ2VCaXRtYXBEYXRhLFxuICAgIHtcbiAgICAgIGludGVybmFsRm9ybWF0LFxuICAgICAgd2lkdGgsXG4gICAgICBoZWlnaHQsXG4gICAgICBmb3JtYXQsXG4gICAgICB0eXBlLFxuICAgICAgZ2VuZXJhdGVNaXBtYXAsXG4gICAgfToge1xuICAgICAgaW50ZXJuYWxGb3JtYXQ6IFRleHR1cmVGb3JtYXRFbnVtO1xuICAgICAgd2lkdGg6IFNpemU7XG4gICAgICBoZWlnaHQ6IFNpemU7XG4gICAgICBmb3JtYXQ6IFBpeGVsRm9ybWF0RW51bTtcbiAgICAgIHR5cGU6IENvbXBvbmVudFR5cGVFbnVtO1xuICAgICAgZ2VuZXJhdGVNaXBtYXA6IGJvb2xlYW47XG4gICAgfVxuICApOiBQcm9taXNlPFdlYkdMUmVzb3VyY2VIYW5kbGU+IHtcbiAgICByZXR1cm4gdGhpcy5fX3VwbG9hZHMuY3JlYXRlVGV4dHVyZUZyb21JbWFnZUJpdG1hcERhdGEoaW1hZ2VEYXRhLCB7XG4gICAgICBpbnRlcm5hbEZvcm1hdCxcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgZm9ybWF0LFxuICAgICAgdHlwZSxcbiAgICAgIGdlbmVyYXRlTWlwbWFwLFxuICAgIH0pO1xuICB9XG5cbiAgYXN5bmMgY3JlYXRlVGV4dHVyZUZyb21IVE1MSW1hZ2VFbGVtZW50KFxuICAgIGltYWdlRGF0YTogSFRNTEltYWdlRWxlbWVudCxcbiAgICB7XG4gICAgICBpbnRlcm5hbEZvcm1hdCxcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgZm9ybWF0LFxuICAgICAgdHlwZSxcbiAgICAgIGdlbmVyYXRlTWlwbWFwLFxuICAgIH06IHtcbiAgICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICAgIHdpZHRoOiBTaXplO1xuICAgICAgaGVpZ2h0OiBTaXplO1xuICAgICAgZm9ybWF0OiBQaXhlbEZvcm1hdEVudW07XG4gICAgICB0eXBlOiBDb21wb25lbnRUeXBlRW51bTtcbiAgICAgIGdlbmVyYXRlTWlwbWFwOiBib29sZWFuO1xuICAgIH1cbiAgKTogUHJvbWlzZTxXZWJHTFJlc291cmNlSGFuZGxlPiB7XG4gICAgcmV0dXJuIHRoaXMuX191cGxvYWRzLmNyZWF0ZVRleHR1cmVGcm9tSFRNTEltYWdlRWxlbWVudChpbWFnZURhdGEsIHtcbiAgICAgIGludGVybmFsRm9ybWF0LFxuICAgICAgd2lkdGgsXG4gICAgICBoZWlnaHQsXG4gICAgICBmb3JtYXQsXG4gICAgICB0eXBlLFxuICAgICAgZ2VuZXJhdGVNaXBtYXAsXG4gICAgfSk7XG4gIH1cblxuICBsb2FkSW1hZ2VUb01pcExldmVsT2ZUZXh0dXJlMkQoe1xuICAgIG1pcExldmVsLFxuICAgIHRleHR1cmVVaWQsXG4gICAgZm9ybWF0LFxuICAgIHR5cGUsXG4gICAgeE9mZnNldCxcbiAgICB5T2Zmc2V0LFxuICAgIHdpZHRoLFxuICAgIGhlaWdodCxcbiAgICByb3dTaXplQnlQaXhlbCxcbiAgICBkYXRhLFxuICB9OiB7XG4gICAgbWlwTGV2ZWw6IEluZGV4O1xuICAgIHRleHR1cmVVaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGU7XG4gICAgZm9ybWF0OiBUZXh0dXJlRm9ybWF0RW51bTtcbiAgICB0eXBlOiBDb21wb25lbnRUeXBlRW51bTtcbiAgICB4T2Zmc2V0OiBudW1iZXI7XG4gICAgeU9mZnNldDogbnVtYmVyO1xuICAgIHdpZHRoOiBudW1iZXI7XG4gICAgaGVpZ2h0OiBudW1iZXI7XG4gICAgcm93U2l6ZUJ5UGl4ZWw6IG51bWJlcjtcbiAgICBkYXRhOiBUeXBlZEFycmF5O1xuICB9KSB7XG4gICAgdGhpcy5fX3VwbG9hZHMubG9hZEltYWdlVG9NaXBMZXZlbE9mVGV4dHVyZTJEKHtcbiAgICAgIG1pcExldmVsLFxuICAgICAgdGV4dHVyZVVpZCxcbiAgICAgIGZvcm1hdCxcbiAgICAgIHR5cGUsXG4gICAgICB4T2Zmc2V0LFxuICAgICAgeU9mZnNldCxcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgcm93U2l6ZUJ5UGl4ZWwsXG4gICAgICBkYXRhLFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSAyRCB0ZXh0dXJlIGFycmF5IHdpdGggc3BlY2lmaWVkIGRpbWVuc2lvbnMgYW5kIGZvcm1hdC5cbiAgICogVGV4dHVyZSBhcnJheXMgYWxsb3cgc3RvcmluZyBtdWx0aXBsZSB0ZXh0dXJlIGxheWVycyBpbiBhIHNpbmdsZSB0ZXh0dXJlIG9iamVjdC5cbiAgICpcbiAgICogQHBhcmFtIHdpZHRoIC0gV2lkdGggb2YgZWFjaCB0ZXh0dXJlIGxheWVyXG4gICAqIEBwYXJhbSBoZWlnaHQgLSBIZWlnaHQgb2YgZWFjaCB0ZXh0dXJlIGxheWVyXG4gICAqIEBwYXJhbSBhcnJheUxlbmd0aCAtIE51bWJlciBvZiB0ZXh0dXJlIGxheWVycyBpbiB0aGUgYXJyYXlcbiAgICogQHBhcmFtIG1pcExldmVsQ291bnQgLSBOdW1iZXIgb2YgbWlwbWFwIGxldmVsc1xuICAgKiBAcGFyYW0gaW50ZXJuYWxGb3JtYXQgLSBJbnRlcm5hbCBmb3JtYXQgb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIGZvcm1hdCAtIFBpeGVsIGZvcm1hdCBvZiB0aGUgc291cmNlIGRhdGFcbiAgICogQHBhcmFtIHR5cGUgLSBEYXRhIHR5cGUgb2YgdGhlIHNvdXJjZSBkYXRhXG4gICAqIEBwYXJhbSBpbWFnZURhdGEgLSBUeXBlZCBhcnJheSBjb250YWluaW5nIHRoZSB0ZXh0dXJlIGRhdGFcbiAgICogQHJldHVybnMgVGhlIGhhbmRsZSBvZiB0aGUgY3JlYXRlZCB0ZXh0dXJlIGFycmF5XG4gICAqL1xuICBjcmVhdGVUZXh0dXJlQXJyYXkoXG4gICAgd2lkdGg6IFNpemUsXG4gICAgaGVpZ2h0OiBTaXplLFxuICAgIGFycmF5TGVuZ3RoOiBTaXplLFxuICAgIG1pcExldmVsQ291bnQ6IFNpemUsXG4gICAgaW50ZXJuYWxGb3JtYXQ6IFRleHR1cmVGb3JtYXRFbnVtLFxuICAgIGZvcm1hdDogUGl4ZWxGb3JtYXRFbnVtLFxuICAgIHR5cGU6IENvbXBvbmVudFR5cGVFbnVtLFxuICAgIGltYWdlRGF0YTogVHlwZWRBcnJheVxuICApOiBDR0FQSVJlc291cmNlSGFuZGxlIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuICAgIGNvbnN0IHRleHR1cmUgPSBnbC5jcmVhdGVUZXh0dXJlKCkgYXMgUm5XZWJHTFRleHR1cmU7XG4gICAgY29uc3QgcmVzb3VyY2VIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZSh0ZXh0dXJlKTtcblxuICAgIHRoaXMuX19nbHchLmJpbmRUZXh0dXJlMkRBcnJheSgxNSwgdGV4dHVyZSk7XG4gICAgZ2wudGV4U3RvcmFnZTNEKGdsLlRFWFRVUkVfMkRfQVJSQVksIG1pcExldmVsQ291bnQsIGludGVybmFsRm9ybWF0LmluZGV4LCB3aWR0aCwgaGVpZ2h0LCBhcnJheUxlbmd0aCk7XG5cbiAgICBmb3IgKGxldCBsYXllciA9IDA7IGxheWVyIDwgYXJyYXlMZW5ndGg7IGxheWVyKyspIHtcbiAgICAgIGdsLnRleFN1YkltYWdlM0QoXG4gICAgICAgIGdsLlRFWFRVUkVfMkRfQVJSQVksXG4gICAgICAgIDAsIC8vIE1pcG1hcCBMZXZlbFxuICAgICAgICAwLCAvLyB4IE9mZnNldFxuICAgICAgICAwLCAvLyB5IE9mZnNldFxuICAgICAgICBsYXllciwgLy8geiBPZmZzZXRcbiAgICAgICAgd2lkdGgsXG4gICAgICAgIGhlaWdodCxcbiAgICAgICAgMSwgLy8gZGVwdGhcbiAgICAgICAgZm9ybWF0LmluZGV4LFxuICAgICAgICB0eXBlLmluZGV4LFxuICAgICAgICBpbWFnZURhdGFcbiAgICAgICk7XG4gICAgfVxuXG4gICAgdGhpcy5fX2dsdyEudW5iaW5kVGV4dHVyZTJEQXJyYXkoMTUpO1xuXG4gICAgcmV0dXJuIHJlc291cmNlSGFuZGxlO1xuICB9XG5cbiAgLyoqXG4gICAqIEFsbG9jYXRlcyB0ZXh0dXJlIHN0b3JhZ2Ugd2l0aG91dCB1cGxvYWRpbmcgYW55IGltYWdlIGRhdGEuXG4gICAqIFRoaXMgbWV0aG9kIGNyZWF0ZXMgYW4gZW1wdHkgdGV4dHVyZSB3aXRoIHRoZSBzcGVjaWZpZWQgZm9ybWF0IGFuZCBkaW1lbnNpb25zLlxuICAgKlxuICAgKiBAcGFyYW0gcGFyYW1zIC0gQ29uZmlndXJhdGlvbiBvYmplY3QgZm9yIHRleHR1cmUgYWxsb2NhdGlvblxuICAgKiBAcGFyYW0gcGFyYW1zLmZvcm1hdCAtIEludGVybmFsIGZvcm1hdCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW1zLndpZHRoIC0gV2lkdGggb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIHBhcmFtcy5oZWlnaHQgLSBIZWlnaHQgb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIHBhcmFtcy5taXBMZXZlbENvdW50IC0gTnVtYmVyIG9mIG1pcG1hcCBsZXZlbHMgdG8gYWxsb2NhdGVcbiAgICogQHJldHVybnMgVGhlIGhhbmRsZSBvZiB0aGUgYWxsb2NhdGVkIHRleHR1cmVcbiAgICovXG4gIGFsbG9jYXRlVGV4dHVyZSh7XG4gICAgZm9ybWF0LFxuICAgIHdpZHRoLFxuICAgIGhlaWdodCxcbiAgICBtaXBMZXZlbENvdW50LFxuICB9OiB7XG4gICAgZm9ybWF0OiBUZXh0dXJlRm9ybWF0RW51bTtcbiAgICB3aWR0aDogU2l6ZTtcbiAgICBoZWlnaHQ6IFNpemU7XG4gICAgbWlwTGV2ZWxDb3VudDogQ291bnQ7XG4gIH0pOiBXZWJHTFJlc291cmNlSGFuZGxlIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuICAgIGNvbnN0IHRleHR1cmUgPSBnbC5jcmVhdGVUZXh0dXJlKCkgYXMgUm5XZWJHTFRleHR1cmU7XG4gICAgY29uc3QgcmVzb3VyY2VIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZSh0ZXh0dXJlKTtcblxuICAgIHRoaXMuX19nbHchLmJpbmRUZXh0dXJlMkQoMTUsIHRleHR1cmUpO1xuICAgIGdsLnRleFN0b3JhZ2UyRChHTF9URVhUVVJFXzJELCBtaXBMZXZlbENvdW50LCBmb3JtYXQuaW5kZXgsIHdpZHRoLCBoZWlnaHQpO1xuICAgIHRoaXMuX19nbHchLnVuYmluZFRleHR1cmUyRCgxNSk7XG5cbiAgICByZXR1cm4gcmVzb3VyY2VIYW5kbGU7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIDJEIHRleHR1cmUgZnJvbSBhIHR5cGVkIGFycmF5IHdpdGggc3BlY2lmaWVkIHBhcmFtZXRlcnMuXG4gICAqIFRoaXMgbWV0aG9kIGlzIHVzZWZ1bCBmb3IgY3JlYXRpbmcgdGV4dHVyZXMgZnJvbSByYXcgcGl4ZWwgZGF0YS5cbiAgICpcbiAgICogQHBhcmFtIGltYWdlRGF0YSAtIFRoZSB0eXBlZCBhcnJheSBjb250YWluaW5nIHRoZSBwaXhlbCBkYXRhXG4gICAqIEBwYXJhbSBwYXJhbXMgLSBDb25maWd1cmF0aW9uIG9iamVjdCBmb3IgdGV4dHVyZSBjcmVhdGlvblxuICAgKiBAcGFyYW0gcGFyYW1zLmludGVybmFsRm9ybWF0IC0gSW50ZXJuYWwgZm9ybWF0IG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBwYXJhbXMud2lkdGggLSBXaWR0aCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW1zLmhlaWdodCAtIEhlaWdodCBvZiB0aGUgdGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW1zLmZvcm1hdCAtIFBpeGVsIGZvcm1hdCBvZiB0aGUgc291cmNlIGRhdGFcbiAgICogQHBhcmFtIHBhcmFtcy50eXBlIC0gRGF0YSB0eXBlIG9mIHRoZSBzb3VyY2UgZGF0YVxuICAgKiBAcGFyYW0gcGFyYW1zLmdlbmVyYXRlTWlwbWFwIC0gV2hldGhlciB0byBnZW5lcmF0ZSBtaXBtYXBzIGF1dG9tYXRpY2FsbHlcbiAgICogQHJldHVybnMgVGhlIGhhbmRsZSBvZiB0aGUgY3JlYXRlZCB0ZXh0dXJlXG4gICAqL1xuICBjcmVhdGVUZXh0dXJlRnJvbVR5cGVkQXJyYXkoXG4gICAgaW1hZ2VEYXRhOiBUeXBlZEFycmF5LFxuICAgIHtcbiAgICAgIGludGVybmFsRm9ybWF0LFxuICAgICAgd2lkdGgsXG4gICAgICBoZWlnaHQsXG4gICAgICBmb3JtYXQsXG4gICAgICB0eXBlLFxuICAgICAgZ2VuZXJhdGVNaXBtYXAsXG4gICAgfToge1xuICAgICAgaW50ZXJuYWxGb3JtYXQ6IFRleHR1cmVGb3JtYXRFbnVtO1xuICAgICAgd2lkdGg6IFNpemU7XG4gICAgICBoZWlnaHQ6IFNpemU7XG4gICAgICBmb3JtYXQ6IFBpeGVsRm9ybWF0RW51bTtcbiAgICAgIHR5cGU6IENvbXBvbmVudFR5cGVFbnVtO1xuICAgICAgZ2VuZXJhdGVNaXBtYXA6IGJvb2xlYW47XG4gICAgfVxuICApOiBXZWJHTFJlc291cmNlSGFuZGxlIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuICAgIGNvbnN0IHRleHR1cmUgPSBnbC5jcmVhdGVUZXh0dXJlKCkgYXMgUm5XZWJHTFRleHR1cmU7XG4gICAgY29uc3QgcmVzb3VyY2VIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZSh0ZXh0dXJlKTtcblxuICAgIHRoaXMuX19nbHchLmJpbmRUZXh0dXJlMkQoMTUsIHRleHR1cmUpO1xuICAgIGNvbnN0IGxldmVscyA9IGdlbmVyYXRlTWlwbWFwID8gTWF0aFV0aWwuZ2V0TWlwTGV2ZWxDb3VudCh3aWR0aCwgaGVpZ2h0KSA6IDE7XG4gICAgZ2wudGV4U3RvcmFnZTJEKEdMX1RFWFRVUkVfMkQsIGxldmVscywgaW50ZXJuYWxGb3JtYXQuaW5kZXgsIHdpZHRoLCBoZWlnaHQpO1xuICAgIGdsLnRleFN1YkltYWdlMkQoXG4gICAgICBnbC5URVhUVVJFXzJELFxuICAgICAgMCxcbiAgICAgIDAsXG4gICAgICAwLFxuICAgICAgd2lkdGgsXG4gICAgICBoZWlnaHQsXG4gICAgICBmb3JtYXQuaW5kZXgsXG4gICAgICB0eXBlLmluZGV4LFxuICAgICAgaW1hZ2VEYXRhIGFzIGFueSBhcyBBcnJheUJ1ZmZlclZpZXdcbiAgICApO1xuXG4gICAgdGhpcy5fX2dlbmVyYXRlTWlwbWFwc0FuZFVuYmluZChnbCwgd2lkdGgsIGhlaWdodCwgZ2VuZXJhdGVNaXBtYXApO1xuXG4gICAgcmV0dXJuIHJlc291cmNlSGFuZGxlO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBjb21wcmVzc2VkIHRleHR1cmUgZnJvbSBwcmUtdHJhbnNjb2RlZCB0ZXh0dXJlIGRhdGEgZm9yIG11bHRpcGxlIG1pcCBsZXZlbHMuXG4gICAqL1xuICBhc3luYyBjcmVhdGVDb21wcmVzc2VkVGV4dHVyZShcbiAgICB0ZXh0dXJlRGF0YUFycmF5OiBUZXh0dXJlRGF0YVtdLFxuICAgIGNvbXByZXNzaW9uVGV4dHVyZVR5cGU6IENvbXByZXNzaW9uVGV4dHVyZVR5cGVFbnVtXG4gICk6IFByb21pc2U8V2ViR0xSZXNvdXJjZUhhbmRsZT4ge1xuICAgIHJldHVybiB0aGlzLl9fY29tcHJlc3NlZFRleHR1cmVzLmNyZWF0ZUNvbXByZXNzZWRUZXh0dXJlKHRleHR1cmVEYXRhQXJyYXksIGNvbXByZXNzaW9uVGV4dHVyZVR5cGUpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBjb21wcmVzc2VkIHRleHR1cmUgZnJvbSBhIEJhc2lzIFVuaXZlcnNhbCBmaWxlLlxuICAgKi9cbiAgY3JlYXRlQ29tcHJlc3NlZFRleHR1cmVGcm9tQmFzaXMoXG4gICAgYmFzaXNGaWxlOiBCYXNpc0ZpbGUsXG4gICAge1xuICAgICAgYm9yZGVyLFxuICAgIH06IHtcbiAgICAgIGJvcmRlcjogU2l6ZTtcbiAgICB9XG4gICk6IFdlYkdMUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiB0aGlzLl9fY29tcHJlc3NlZFRleHR1cmVzLmNyZWF0ZUNvbXByZXNzZWRUZXh0dXJlRnJvbUJhc2lzKGJhc2lzRmlsZSwgeyBib3JkZXIgfSk7XG4gIH1cblxuICAvKipcbiAgICogY3JlYXRlIGEgUmVuZGVyVGFyZ2V0VGV4dHVyZVxuICAgKiBAcGFyYW0gcGFyYW0wXG4gICAqIEByZXR1cm5zXG4gICAqL1xuICBjcmVhdGVSZW5kZXJUYXJnZXRUZXh0dXJlKHtcbiAgICB3aWR0aCxcbiAgICBoZWlnaHQsXG4gICAgbWlwTGV2ZWxDb3VudCxcbiAgICBmb3JtYXQsXG4gIH06IHtcbiAgICB3aWR0aDogU2l6ZTtcbiAgICBoZWlnaHQ6IFNpemU7XG4gICAgbWlwTGV2ZWxDb3VudDogQ291bnQ7XG4gICAgZm9ybWF0OiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgfSkge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG5cbiAgICBjb25zdCB0ZXh0dXJlID0gZ2wuY3JlYXRlVGV4dHVyZSgpIGFzIFJuV2ViR0xUZXh0dXJlO1xuICAgIGNvbnN0IHJlc291cmNlSGFuZGxlID0gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2UodGV4dHVyZSk7XG5cbiAgICB0aGlzLl9fZ2x3IS5iaW5kVGV4dHVyZTJEKDE1LCB0ZXh0dXJlKTtcblxuICAgIGdsLnRleFN0b3JhZ2UyRChnbC5URVhUVVJFXzJELCBtaXBMZXZlbENvdW50LCBmb3JtYXQuaW5kZXgsIHdpZHRoLCBoZWlnaHQpO1xuXG4gICAgdGhpcy5fX2dsdyEudW5iaW5kVGV4dHVyZTJEKDE1KTtcblxuICAgIHJldHVybiByZXNvdXJjZUhhbmRsZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBjcmVhdGUgYSBSZW5kZXJUYXJnZXRUZXh0dXJlQXJyYXlcbiAgICogQHBhcmFtIHBhcmFtMFxuICAgKiBAcmV0dXJuc1xuICAgKi9cbiAgY3JlYXRlUmVuZGVyVGFyZ2V0VGV4dHVyZUFycmF5KHtcbiAgICB3aWR0aCxcbiAgICBoZWlnaHQsXG4gICAgaW50ZXJuYWxGb3JtYXQsXG4gICAgYXJyYXlMZW5ndGgsXG4gIH06IHtcbiAgICB3aWR0aDogU2l6ZTtcbiAgICBoZWlnaHQ6IFNpemU7XG4gICAgaW50ZXJuYWxGb3JtYXQ6IFRleHR1cmVQYXJhbWV0ZXJFbnVtO1xuICAgIGFycmF5TGVuZ3RoOiBDb3VudDtcbiAgfSk6IFdlYkdMUmVzb3VyY2VIYW5kbGUge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdyEuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG5cbiAgICBjb25zdCB0ZXh0dXJlID0gZ2wuY3JlYXRlVGV4dHVyZSgpIGFzIFJuV2ViR0xUZXh0dXJlO1xuICAgIGNvbnN0IHJlc291cmNlSGFuZGxlID0gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2UodGV4dHVyZSk7XG5cbiAgICB0aGlzLl9fZ2x3IS5iaW5kVGV4dHVyZTJEQXJyYXkoMTUsIHRleHR1cmUpO1xuICAgIGdsLnRleFN0b3JhZ2UzRChnbC5URVhUVVJFXzJEX0FSUkFZLCAxLCBpbnRlcm5hbEZvcm1hdC5pbmRleCwgd2lkdGgsIGhlaWdodCwgYXJyYXlMZW5ndGgpO1xuICAgIHRoaXMuX19nbHchLnVuYmluZFRleHR1cmUyREFycmF5KDE1KTtcbiAgICByZXR1cm4gcmVzb3VyY2VIYW5kbGU7XG4gIH1cblxuICAvKipcbiAgICogY3JlYXRlIGEgUmVuZGVyVGFyZ2V0VGV4dHVyZUN1YmVcbiAgICogQHBhcmFtIHBhcmFtMFxuICAgKiBAcmV0dXJuc1xuICAgKi9cbiAgY3JlYXRlUmVuZGVyVGFyZ2V0VGV4dHVyZUN1YmUoe1xuICAgIHdpZHRoLFxuICAgIGhlaWdodCxcbiAgICBtaXBMZXZlbENvdW50LFxuICAgIGZvcm1hdCxcbiAgfToge1xuICAgIHdpZHRoOiBTaXplO1xuICAgIGhlaWdodDogU2l6ZTtcbiAgICBtaXBMZXZlbENvdW50OiBTaXplO1xuICAgIGZvcm1hdDogVGV4dHVyZVBhcmFtZXRlckVudW07XG4gIH0pIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuXG4gICAgY29uc3QgdGV4dHVyZSA9IGdsLmNyZWF0ZVRleHR1cmUoKSBhcyBSbldlYkdMVGV4dHVyZTtcbiAgICBjb25zdCByZXNvdXJjZUhhbmRsZSA9IHRoaXMuX19yZWdpc3RlclJlc291cmNlKHRleHR1cmUpO1xuXG4gICAgdGhpcy5fX2dsdyEuYmluZFRleHR1cmVDdWJlKDE1LCB0ZXh0dXJlKTtcblxuICAgIGdsLnRleFN0b3JhZ2UyRChnbC5URVhUVVJFX0NVQkVfTUFQLCBtaXBMZXZlbENvdW50LCBmb3JtYXQuaW5kZXgsIHdpZHRoLCBoZWlnaHQpO1xuXG4gICAgdGhpcy5fX2dsdyEudW5iaW5kVGV4dHVyZUN1YmUoMTUpO1xuXG4gICAgcmV0dXJuIHJlc291cmNlSGFuZGxlO1xuICB9XG5cbiAgc2V0V2ViR0xUZXh0dXJlRGlyZWN0bHkod2ViR0xUZXh0dXJlOiBXZWJHTFRleHR1cmUpIHtcbiAgICBjb25zdCB0ZXh0dXJlID0gd2ViR0xUZXh0dXJlO1xuICAgIGNvbnN0IHJlc291cmNlSGFuZGxlID0gdGhpcy5fX3JlZ2lzdGVyUmVzb3VyY2UodGV4dHVyZSk7XG5cbiAgICByZXR1cm4gcmVzb3VyY2VIYW5kbGU7XG4gIH1cblxuICBhc3luYyBjcmVhdGVUZXh0dXJlRnJvbURhdGFVcmkoXG4gICAgZGF0YVVyaTogc3RyaW5nLFxuICAgIHtcbiAgICAgIGludGVybmFsRm9ybWF0LFxuICAgICAgZm9ybWF0LFxuICAgICAgdHlwZSxcbiAgICAgIGdlbmVyYXRlTWlwbWFwLFxuICAgIH06IHtcbiAgICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlUGFyYW1ldGVyRW51bTtcbiAgICAgIGZvcm1hdDogUGl4ZWxGb3JtYXRFbnVtO1xuICAgICAgdHlwZTogQ29tcG9uZW50VHlwZUVudW07XG4gICAgICBnZW5lcmF0ZU1pcG1hcDogYm9vbGVhbjtcbiAgICB9XG4gICk6IFByb21pc2U8V2ViR0xSZXNvdXJjZUhhbmRsZT4ge1xuICAgIHJldHVybiBuZXcgUHJvbWlzZTxXZWJHTFJlc291cmNlSGFuZGxlPihyZXNvbHZlID0+IHtcbiAgICAgIGNvbnN0IGltZyA9IG5ldyBJbWFnZSgpO1xuICAgICAgaWYgKCFkYXRhVXJpLm1hdGNoKC9eZGF0YTovKSkge1xuICAgICAgICBpbWcuY3Jvc3NPcmlnaW4gPSAnQW5vbnltb3VzJztcbiAgICAgIH1cbiAgICAgIGltZy5vbmxvYWQgPSAoKSA9PiB7XG4gICAgICAgIGNvbnN0IHdpZHRoID0gaW1nLndpZHRoO1xuICAgICAgICBjb25zdCBoZWlnaHQgPSBpbWcuaGVpZ2h0O1xuXG4gICAgICAgIGNvbnN0IHRleHR1cmUgPSB0aGlzLmNyZWF0ZVRleHR1cmVGcm9tSFRNTEltYWdlRWxlbWVudChpbWcsIHtcbiAgICAgICAgICBpbnRlcm5hbEZvcm1hdCxcbiAgICAgICAgICB3aWR0aCxcbiAgICAgICAgICBoZWlnaHQsXG4gICAgICAgICAgZm9ybWF0LFxuICAgICAgICAgIHR5cGUsXG4gICAgICAgICAgZ2VuZXJhdGVNaXBtYXAsXG4gICAgICAgIH0pO1xuXG4gICAgICAgIHJlc29sdmUodGV4dHVyZSk7XG4gICAgICB9O1xuXG4gICAgICBpbWcuc3JjID0gZGF0YVVyaTtcbiAgICB9KTtcbiAgfVxuXG4gIHVwZGF0ZVRleHR1cmUoXG4gICAgdGV4dHVyZVVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZSxcbiAgICB0ZXh0dXJlRGF0YTogRGlyZWN0VGV4dHVyZURhdGEsXG4gICAge1xuICAgICAgbGV2ZWwsXG4gICAgICBvZmZzZXRYLFxuICAgICAgb2Zmc2V0WSxcbiAgICAgIHdpZHRoLFxuICAgICAgaGVpZ2h0LFxuICAgICAgZm9ybWF0LFxuICAgICAgdHlwZSxcbiAgICB9OiB7XG4gICAgICBsZXZlbDogSW5kZXg7XG4gICAgICBvZmZzZXRYOiBPZmZzZXQ7XG4gICAgICBvZmZzZXRZOiBPZmZzZXQ7XG4gICAgICB3aWR0aDogU2l6ZTtcbiAgICAgIGhlaWdodDogU2l6ZTtcbiAgICAgIGZvcm1hdDogUGl4ZWxGb3JtYXRFbnVtO1xuICAgICAgdHlwZTogQ29tcG9uZW50VHlwZUVudW07XG4gICAgfVxuICApIHtcbiAgICBjb25zdCB0ZXh0dXJlID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKHRleHR1cmVVaWQpIGFzIFdlYkdMVGV4dHVyZTtcblxuICAgIHRoaXMuX19nbHchLmJpbmRUZXh0dXJlMkQoMTUsIHRleHR1cmUpO1xuXG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcbiAgICBnbC50ZXhTdWJJbWFnZTJEKFxuICAgICAgZ2wuVEVYVFVSRV8yRCxcbiAgICAgIGxldmVsLFxuICAgICAgb2Zmc2V0WCxcbiAgICAgIG9mZnNldFksXG4gICAgICB3aWR0aCxcbiAgICAgIGhlaWdodCxcbiAgICAgIGZvcm1hdC5pbmRleCxcbiAgICAgIHR5cGUuaW5kZXgsXG4gICAgICB0ZXh0dXJlRGF0YSBhcyBhbnkgYXMgQXJyYXlCdWZmZXJWaWV3XG4gICAgKTtcbiAgICB0aGlzLl9fZ2x3IS51bmJpbmRUZXh0dXJlMkQoMTUpO1xuICB9XG5cbiAgLyoqXG4gICAqIFdlYkdMIGhhcyBubyB0ZXh0dXJlIHZpZXdzOiByZXR1cm5zIC0xLlxuICAgKlxuICAgKiBAcGFyYW0gX3RleHR1cmVIYW5kbGUgLSBIYW5kbGUgdG8gdGhlIHRleHR1cmVcbiAgICogQHJldHVybnMgLTFcbiAgICovXG4gIGNyZWF0ZVRleHR1cmVWaWV3MmQoX3RleHR1cmVIYW5kbGU6IFdlYkdMUmVzb3VyY2VIYW5kbGUpOiBXZWJHTFJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gLTE7XG4gIH1cblxuICAvKipcbiAgICogV2ViR0wgaGFzIG5vIHRleHR1cmUgdmlld3M6IHJldHVybnMgLTEuXG4gICAqXG4gICAqIEBwYXJhbSBfdGV4dHVyZUhhbmRsZSAtIEhhbmRsZSB0byB0aGUgdGV4dHVyZVxuICAgKiBAcmV0dXJucyAtMVxuICAgKi9cbiAgY3JlYXRlVGV4dHVyZVZpZXdBc1JlbmRlclRhcmdldChfdGV4dHVyZUhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSk6IFdlYkdMUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiAtMTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXZWJHTCBoYXMgbm8gdGV4dHVyZSB2aWV3czogcmV0dXJucyAtMS5cbiAgICpcbiAgICogQHBhcmFtIF90ZXh0dXJlSGFuZGxlIC0gSGFuZGxlIHRvIHRoZSBjdWJlIHRleHR1cmVcbiAgICogQHJldHVybnMgLTFcbiAgICovXG4gIGNyZWF0ZVRleHR1cmVWaWV3Q3ViZShfdGV4dHVyZUhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSk6IFdlYkdMUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiAtMTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXZWJHTCBoYXMgbm8gdGV4dHVyZSB2aWV3czogcmV0dXJucyAtMS5cbiAgICpcbiAgICogQHBhcmFtIF90ZXh0dXJlSGFuZGxlIC0gSGFuZGxlIHRvIHRoZSBhcnJheSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBfYXJyYXlMYXllckNvdW50IC0gTnVtYmVyIG9mIGxheWVycyBvZiB0aGUgdmlld1xuICAgKiBAcmV0dXJucyAtMVxuICAgKi9cbiAgY3JlYXRlVGV4dHVyZVZpZXcyZEFycmF5KF90ZXh0dXJlSGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlLCBfYXJyYXlMYXllckNvdW50OiBDb3VudCk6IFdlYkdMUmVzb3VyY2VIYW5kbGUge1xuICAgIHJldHVybiAtMTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXZWJHTCBoYXMgbm8gdGV4dHVyZSB2aWV3czogcmV0dXJucyAtMS4gTGF5ZXJzIGFyZSBhdHRhY2hlZCB3aXRoXG4gICAqIGF0dGFjaENvbG9yQnVmZmVyTGF5ZXJUb0ZyYW1lQnVmZmVyT2JqZWN0IGluc3RlYWQuXG4gICAqXG4gICAqIEBwYXJhbSBfdGV4dHVyZUhhbmRsZSAtIEhhbmRsZSB0byB0aGUgYXJyYXkgdGV4dHVyZVxuICAgKiBAcGFyYW0gX2FycmF5SWR4IC0gTGF5ZXIgdG8gcmVuZGVyIHRvXG4gICAqIEBwYXJhbSBfbWlwTGV2ZWwgLSBNaXAgbGV2ZWwgdG8gcmVuZGVyIHRvXG4gICAqIEByZXR1cm5zIC0xXG4gICAqL1xuICBjcmVhdGVUZXh0dXJlVmlldzJkQXJyYXlBc1JlbmRlclRhcmdldChcbiAgICBfdGV4dHVyZUhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSxcbiAgICBfYXJyYXlJZHg6IEluZGV4LFxuICAgIF9taXBMZXZlbDogSW5kZXhcbiAgKTogV2ViR0xSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIC0xO1xuICB9XG5cbiAgLyoqXG4gICAqIFdlYkdMIGhhcyBubyB0ZXh0dXJlIHZpZXdzOiByZXR1cm5zIC0xLiBGYWNlcyBhcmUgYXR0YWNoZWQgd2l0aFxuICAgKiBhdHRhY2hDb2xvckJ1ZmZlckN1YmVUb0ZyYW1lQnVmZmVyT2JqZWN0IGluc3RlYWQuXG4gICAqXG4gICAqIEBwYXJhbSBfdGV4dHVyZUhhbmRsZSAtIEhhbmRsZSB0byB0aGUgY3ViZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBfZmFjZUlkeCAtIEZhY2UgdG8gcmVuZGVyIHRvXG4gICAqIEBwYXJhbSBfbWlwTGV2ZWwgLSBNaXAgbGV2ZWwgdG8gcmVuZGVyIHRvXG4gICAqIEByZXR1cm5zIC0xXG4gICAqL1xuICBjcmVhdGVDdWJlVGV4dHVyZVZpZXdBc1JlbmRlclRhcmdldChcbiAgICBfdGV4dHVyZUhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSxcbiAgICBfZmFjZUlkeDogSW5kZXgsXG4gICAgX21pcExldmVsOiBJbmRleFxuICApOiBXZWJHTFJlc291cmNlSGFuZGxlIHtcbiAgICByZXR1cm4gLTE7XG4gIH1cblxuICBkZWxldGVUZXh0dXJlKHRleHR1cmVIYW5kbGU6IFdlYkdMUmVzb3VyY2VIYW5kbGUpIHtcbiAgICBjb25zdCB0ZXh0dXJlID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKHRleHR1cmVIYW5kbGUpIGFzIFdlYkdMVGV4dHVyZTtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHQoKTtcbiAgICBpZiAodGV4dHVyZSAhPSBudWxsKSB7XG4gICAgICBnbC5kZWxldGVUZXh0dXJlKHRleHR1cmUhKTtcbiAgICAgIHRoaXMuX19yZXNvdXJjZXMuZGVsZXRlV2ViR0xSZXNvdXJjZSh0ZXh0dXJlSGFuZGxlKTtcbiAgICAgIExvZ2dlci5kZWZhdWx0LmRlYnVnKGBnbC5kZWxldGVUZXh0dXJlIGNhbGxlZDogJHt0ZXh0dXJlSGFuZGxlfWApO1xuICAgIH1cbiAgfVxuXG4gIGdlbmVyYXRlTWlwbWFwczJkKHRleHR1cmVIYW5kbGU6IFdlYkdMUmVzb3VyY2VIYW5kbGUsIHdpZHRoOiBudW1iZXIsIGhlaWdodDogbnVtYmVyKTogdm9pZCB7XG4gICAgaWYgKCFNYXRoVXRpbC5pc1Bvd2VyT2ZUd29UZXh0dXJlKHdpZHRoLCBoZWlnaHQpICYmIE1pc2NVdGlsLmlzSU9TKCkpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHQoKTtcbiAgICBjb25zdCB0ZXh0dXJlID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKHRleHR1cmVIYW5kbGUpIGFzIFdlYkdMVGV4dHVyZTtcbiAgICB0aGlzLl9fZ2x3IS5iaW5kVGV4dHVyZTJEKDE1LCB0ZXh0dXJlKTtcbiAgICBnbC5nZW5lcmF0ZU1pcG1hcChnbC5URVhUVVJFXzJEKTtcbiAgICB0aGlzLl9fZ2x3IS51bmJpbmRUZXh0dXJlMkQoMTUpO1xuICB9XG5cbiAgZ2VuZXJhdGVNaXBtYXBzQ3ViZSh0ZXh0dXJlSGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlLCBfd2lkdGg6IG51bWJlciwgX2hlaWdodDogbnVtYmVyKTogdm9pZCB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3IS5nZXRSYXdDb250ZXh0KCk7XG4gICAgY29uc3QgdGV4dHVyZSA9IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZSh0ZXh0dXJlSGFuZGxlKSBhcyBXZWJHTFRleHR1cmU7XG4gICAgdGhpcy5fX2dsdyEuYmluZFRleHR1cmVDdWJlKDE1LCB0ZXh0dXJlKTtcbiAgICBnbC5nZW5lcmF0ZU1pcG1hcChnbC5URVhUVVJFX0NVQkVfTUFQKTtcbiAgICB0aGlzLl9fZ2x3IS51bmJpbmRUZXh0dXJlQ3ViZSgxNSk7XG4gIH1cblxuICAvKipcbiAgICogUmVhZHMgdGhlIHBpeGVscyBvZiBhIHJlbmRlciB0YXJnZXQgdGV4dHVyZSBhcyBSR0JBOCwgZnJvbSB0aGUgZnJhbWUgYnVmZmVyIG9iamVjdCBpdCBpcyBhdHRhY2hlZCB0by5cbiAgICogTm9ybWFsaXplZCBmaXhlZC1wb2ludCBidWZmZXJzIGFyZSByZWFkIGFzIHN0b3JlZDsgZmxvYXRpbmctcG9pbnQgYnVmZmVycyBhcmUgY2xhbXBlZCB0byBbMCwgMV0gYW5kIGNvbnZlcnRlZFxuICAgKiB0byA4IGJpdHMsIGFzIHRoZSBXZWJHUFUgYmFja2VuZCBkb2VzLlxuICAgKlxuICAgKiBAcGFyYW0gX3RleHR1cmVIYW5kbGUgLSBOb3QgdXNlZDogdGhlIHRleHR1cmUgaXMgcmVhZCB0aHJvdWdoIGl0cyBmcmFtZSBidWZmZXIgb2JqZWN0XG4gICAqIEBwYXJhbSB3aWR0aCAtIFdpZHRoIG9mIHRoZSByZWdpb24gdG8gcmVhZFxuICAgKiBAcGFyYW0gaGVpZ2h0IC0gSGVpZ2h0IG9mIHRoZSByZWdpb24gdG8gcmVhZFxuICAgKiBAcGFyYW0gZnJhbWVCdWZmZXJVaWQgLSBIYW5kbGUgdG8gdGhlIGZyYW1lIGJ1ZmZlciBvYmplY3QgdGhlIHRleHR1cmUgaXMgYXR0YWNoZWQgdG9cbiAgICogQHBhcmFtIGNvbG9yQXR0YWNobWVudEluZGV4IC0gSW5kZXggb2YgdGhlIGNvbG9yIGF0dGFjaG1lbnQgb2YgdGhlIHRleHR1cmVcbiAgICogQHJldHVybnMgUHJvbWlzZSB0aGF0IHJlc29sdmVzIHRvIHRoZSBwaXhlbCBkYXRhLCBgd2lkdGggKiA0YCBieXRlcyBwZXIgcm93LCBzdGFydGluZyBmcm9tIHRoZSBib3R0b20gcm93XG4gICAqL1xuICBhc3luYyBnZXRUZXh0dXJlUGl4ZWxEYXRhKFxuICAgIF90ZXh0dXJlSGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlLFxuICAgIHdpZHRoOiBudW1iZXIsXG4gICAgaGVpZ2h0OiBudW1iZXIsXG4gICAgZnJhbWVCdWZmZXJVaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGUsXG4gICAgY29sb3JBdHRhY2htZW50SW5kZXg6IG51bWJlclxuICApOiBQcm9taXNlPFVpbnQ4QXJyYXk+IHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuICAgIGNvbnN0IGZibyA9IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZShmcmFtZUJ1ZmZlclVpZCkgYXMgV2ViR0xGcmFtZWJ1ZmZlciB8IG51bGw7XG4gICAgaWYgKGZibyA9PSBudWxsKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ2dldFRleHR1cmVQaXhlbERhdGE6IHRoZSB0ZXh0dXJlIGlzIG5vdCBhdHRhY2hlZCB0byBhIGZyYW1lIGJ1ZmZlciBvYmplY3QuJyk7XG4gICAgfVxuICAgIGlmIChjb2xvckF0dGFjaG1lbnRJbmRleCA8IDApIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignZ2V0VGV4dHVyZVBpeGVsRGF0YTogb25seSBhIGNvbG9yIGF0dGFjaG1lbnQgY2FuIGJlIHJlYWQgYmFjaywgbm90IGEgZGVwdGggb3Igc3RlbmNpbCBvbmUuJyk7XG4gICAgfVxuICAgIGNvbnN0IGF0dGFjaG1lbnQgPSBnbC5DT0xPUl9BVFRBQ0hNRU5UMCArIGNvbG9yQXR0YWNobWVudEluZGV4O1xuICAgIHJldHVybiB3aXRoUmVhZEZyYW1lYnVmZmVyKGdsLCBmYm8sIGF0dGFjaG1lbnQsICgpID0+XG4gICAgICByZWFkQ29sb3JBdHRhY2htZW50QXNSZ2JhOChnbCwgYXR0YWNobWVudCwgMCwgMCwgd2lkdGgsIGhlaWdodClcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIEludGVybmFsIGhlbHBlciBtZXRob2QgZm9yIGNvbW1vbiB0ZXh0dXJlIHNldHVwIG9wZXJhdGlvbnMuXG4gICAqIFRoaXMgbWV0aG9kIGhhbmRsZXMgbWlwbWFwIGdlbmVyYXRpb24gYW5kIHRleHR1cmUgcGFyYW1ldGVyIHNldHVwLlxuICAgKlxuICAgKiBAcGFyYW0gZ2wgLSBUaGUgV2ViR0wyIHJlbmRlcmluZyBjb250ZXh0XG4gICAqIEBwYXJhbSB3aWR0aCAtIFdpZHRoIG9mIHRoZSB0ZXh0dXJlXG4gICAqIEBwYXJhbSBoZWlnaHQgLSBIZWlnaHQgb2YgdGhlIHRleHR1cmVcbiAgICogQHBhcmFtIGdlbmVyYXRlTWlwbWFwIC0gV2hldGhlciB0byBnZW5lcmF0ZSBtaXBtYXBzXG4gICAqL1xuICBwcml2YXRlIF9fZ2VuZXJhdGVNaXBtYXBzQW5kVW5iaW5kKFxuICAgIGdsOiBXZWJHTDJSZW5kZXJpbmdDb250ZXh0LFxuICAgIF93aWR0aDogbnVtYmVyLFxuICAgIF9oZWlnaHQ6IG51bWJlcixcbiAgICBfZ2VuZXJhdGVNaXBtYXA6IGJvb2xlYW5cbiAgKSB7XG4gICAgLy8gZ2wudGV4UGFyYW1ldGVyaShnbC5URVhUVVJFXzJELCBnbC5URVhUVVJFX1dSQVBfUywgd3JhcFMuaW5kZXgpO1xuICAgIC8vIGdsLnRleFBhcmFtZXRlcmkoZ2wuVEVYVFVSRV8yRCwgZ2wuVEVYVFVSRV9XUkFQX1QsIHdyYXBULmluZGV4KTtcbiAgICAvLyBnbC50ZXhQYXJhbWV0ZXJpKGdsLlRFWFRVUkVfMkQsIGdsLlRFWFRVUkVfTUFHX0ZJTFRFUiwgbWFnRmlsdGVyLmluZGV4KTtcbiAgICAvLyBnbC50ZXhQYXJhbWV0ZXJpKGdsLlRFWFRVUkVfMkQsIGdsLlRFWFRVUkVfTUlOX0ZJTFRFUiwgbWluRmlsdGVyLmluZGV4KTtcbiAgICAvLyBpZiAoaXNQcmVtdWx0aXBsaWVkQWxwaGEpIHtcbiAgICAvLyAgIC8vIGdsLnRleFBhcmFtZXRlcmkoZ2wuVEVYVFVSRV8yRCwgZ2wuVU5QQUNLX1BSRU1VTFRJUExZX0FMUEhBX1dFQkdMLCBmYWxzZSk7XG4gICAgLy8gfSBlbHNlIHtcbiAgICAvLyAgIC8vIGdsLnRleFBhcmFtZXRlcmkoZ2wuVEVYVFVSRV8yRCwgZ2wuVU5QQUNLX1BSRU1VTFRJUExZX0FMUEhBX1dFQkdMLCB0cnVlKTtcbiAgICAvLyB9XG4gICAgLy8gaWYgKE1hdGhVdGlsLmlzUG93ZXJPZlR3b1RleHR1cmUod2lkdGgsIGhlaWdodCkpIHtcbiAgICAvLyBpZiAoYW5pc290cm9weSkge1xuICAgIC8vICAgaWYgKHRoaXMuX19nbHchLndlYmdsMkV4dFRGQSkge1xuICAgIC8vICAgICBnbC50ZXhQYXJhbWV0ZXJpKGdsLlRFWFRVUkVfMkQsIHRoaXMuX19nbHchLndlYmdsMkV4dFRGQSEuVEVYVFVSRV9NQVhfQU5JU09UUk9QWV9FWFQsIDQpO1xuICAgIC8vICAgfVxuICAgIC8vIH1cblxuICAgIGdsLmdlbmVyYXRlTWlwbWFwKGdsLlRFWFRVUkVfMkQpO1xuXG4gICAgdGhpcy5fX2dsdyEudW5iaW5kVGV4dHVyZTJEKDE1KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWFkcyBhIHJlZ2lvbiBvZiBtaXAgbGV2ZWwgMCBvZiBhIDJEIHRleHR1cmUgYXMgUkdCQTgsIHRocm91Z2ggYSB0ZW1wb3JhcnkgZnJhbWUgYnVmZmVyIG9iamVjdC5cbiAgICogTm9ybWFsaXplZCBmaXhlZC1wb2ludCB0ZXh0dXJlcyBhcmUgcmVhZCBhcyBzdG9yZWQ7IGZsb2F0aW5nLXBvaW50IHRleHR1cmVzIGFyZSBjbGFtcGVkIHRvIFswLCAxXSBhbmQgY29udmVydGVkXG4gICAqIHRvIDggYml0cywgYXMgdGhlIFdlYkdQVSBiYWNrZW5kIGRvZXMuIFRleGVscyBvdXRzaWRlIHRoZSB0ZXh0dXJlIGFyZSByZXR1cm5lZCBhcyB6ZXJvLlxuICAgKlxuICAgKiBAcGFyYW0gdGV4VWlkIC0gSGFuZGxlIHRvIHRoZSB0ZXh0dXJlIHRvIHJlYWQgZnJvbVxuICAgKiBAcGFyYW0geCAtIFggb2Zmc2V0IG9mIHRoZSByZWdpb24sIGluIHRleGVscyBmcm9tIHRoZSBsZWZ0XG4gICAqIEBwYXJhbSB5IC0gWSBvZmZzZXQgb2YgdGhlIHJlZ2lvbiwgaW4gdGV4ZWxzIGZyb20gdGV4ZWwgcm93IDAgKHRoZSBib3R0b20gcm93IG9mIGEgcmVuZGVyIHRhcmdldCwgdGhlIGZpcnN0IHJvdyBvZlxuICAgKiB0aGUgdXBsb2FkZWQgaW1hZ2Ugb3IgZGF0YSBvZiBhbm90aGVyIHRleHR1cmUpXG4gICAqIEBwYXJhbSB3aWR0aCAtIFdpZHRoIG9mIHRoZSByZWdpb24gdG8gcmVhZFxuICAgKiBAcGFyYW0gaGVpZ2h0IC0gSGVpZ2h0IG9mIHRoZSByZWdpb24gdG8gcmVhZFxuICAgKiBAcmV0dXJucyBUaGUgcGl4ZWwgZGF0YSwgYHdpZHRoICogNGAgYnl0ZXMgcGVyIHJvdyBmcm9tIHRleGVsIHJvdyBgeWAsIG9yIGFuIGVtcHR5IGFycmF5IGZvciBhIG1pc3NpbmcgdGV4dHVyZSBvclxuICAgKiBhbiBlbXB0eSByZWdpb25cbiAgICogQHRocm93cyBXaGVuIHRoZSB0ZXh0dXJlIGNhbm5vdCBiZSBhdHRhY2hlZCBhcyBhIGNvbG9yIGJ1ZmZlciAoZS5nLiBhIGRlcHRoLCBjb21wcmVzc2VkIG9yIFJHQiBmbG9hdCB0ZXh0dXJlKVxuICAgKi9cbiAgZ2V0UGl4ZWxEYXRhRnJvbVRleHR1cmUodGV4VWlkOiBXZWJHTFJlc291cmNlSGFuZGxlLCB4OiBudW1iZXIsIHk6IG51bWJlciwgd2lkdGg6IG51bWJlciwgaGVpZ2h0OiBudW1iZXIpIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHchLmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuICAgIGNvbnN0IHRleHR1cmUgPSB0aGlzLmdldFdlYkdMUmVzb3VyY2UodGV4VWlkKSBhcyBXZWJHTFRleHR1cmUgfCBudWxsO1xuICAgIGlmICh0ZXh0dXJlID09IG51bGwgfHwgd2lkdGggPD0gMCB8fCBoZWlnaHQgPD0gMCkge1xuICAgICAgcmV0dXJuIG5ldyBVaW50OEFycmF5KDApO1xuICAgIH1cbiAgICBjb25zdCBmYm8gPSBnbC5jcmVhdGVGcmFtZWJ1ZmZlcigpITtcbiAgICB0cnkge1xuICAgICAgcmV0dXJuIHdpdGhSZWFkRnJhbWVidWZmZXIoZ2wsIGZibywgZ2wuQ09MT1JfQVRUQUNITUVOVDAsICgpID0+IHtcbiAgICAgICAgZ2wuZnJhbWVidWZmZXJUZXh0dXJlMkQoZ2wuUkVBRF9GUkFNRUJVRkZFUiwgZ2wuQ09MT1JfQVRUQUNITUVOVDAsIGdsLlRFWFRVUkVfMkQsIHRleHR1cmUsIDApO1xuICAgICAgICBjb25zdCBzdGF0dXMgPSBnbC5jaGVja0ZyYW1lYnVmZmVyU3RhdHVzKGdsLlJFQURfRlJBTUVCVUZGRVIpO1xuICAgICAgICBpZiAoc3RhdHVzICE9PSBnbC5GUkFNRUJVRkZFUl9DT01QTEVURSkge1xuICAgICAgICAgIHRocm93IG5ldyBFcnJvcihcbiAgICAgICAgICAgIGBnZXRQaXhlbERhdGFGcm9tVGV4dHVyZTogdGhlIHRleHR1cmUgY2Fubm90IGJlIHJlYWQgYmFjayAoZnJhbWVidWZmZXIgc3RhdHVzIDB4JHtzdGF0dXMudG9TdHJpbmcoMTYpfSkuYFxuICAgICAgICAgICk7XG4gICAgICAgIH1cbiAgICAgICAgcmV0dXJuIHJlYWRDb2xvckF0dGFjaG1lbnRBc1JnYmE4KGdsLCBnbC5DT0xPUl9BVFRBQ0hNRU5UMCwgeCwgeSwgd2lkdGgsIGhlaWdodCk7XG4gICAgICB9KTtcbiAgICB9IGZpbmFsbHkge1xuICAgICAgZ2wuZGVsZXRlRnJhbWVidWZmZXIoZmJvKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUmVhZHMgcGl4ZWwgZGF0YSBkaXJlY3RseSBmcm9tIGEgMkQgdGV4dHVyZSBhc3luY2hyb25vdXNseS5cbiAgICogVGhpcyBpcyB0aGUgYXN5bmMgdmVyc2lvbiBvZiBnZXRQaXhlbERhdGFGcm9tVGV4dHVyZSBmb3IgQVBJIGNvbnNpc3RlbmN5IHdpdGggV2ViR1BVLlxuICAgKlxuICAgKiBAcGFyYW0gdGV4VWlkIC0gSGFuZGxlIHRvIHRoZSB0ZXh0dXJlIHRvIHJlYWQgZnJvbVxuICAgKiBAcGFyYW0geCAtIFggb2Zmc2V0IHRvIHN0YXJ0IHJlYWRpbmcgZnJvbVxuICAgKiBAcGFyYW0geSAtIFkgb2Zmc2V0IHRvIHN0YXJ0IHJlYWRpbmcgZnJvbVxuICAgKiBAcGFyYW0gd2lkdGggLSBXaWR0aCBvZiB0aGUgcmVnaW9uIHRvIHJlYWRcbiAgICogQHBhcmFtIGhlaWdodCAtIEhlaWdodCBvZiB0aGUgcmVnaW9uIHRvIHJlYWRcbiAgICogQHJldHVybnMgUHJvbWlzZSByZXNvbHZpbmcgdG8gdGhlIHBpeGVsIGRhdGEgYXMgYSBVaW50OEFycmF5IGluIFJHQkEgZm9ybWF0XG4gICAqL1xuICBhc3luYyBnZXRQaXhlbERhdGFGcm9tVGV4dHVyZUFzeW5jKFxuICAgIHRleFVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZSxcbiAgICB4OiBudW1iZXIsXG4gICAgeTogbnVtYmVyLFxuICAgIHdpZHRoOiBudW1iZXIsXG4gICAgaGVpZ2h0OiBudW1iZXJcbiAgKTogUHJvbWlzZTxVaW50OEFycmF5PiB7XG4gICAgLy8gV2ViR0wgcmVhZFBpeGVscyBpcyBzeW5jaHJvbm91cywgc28gd2UganVzdCB3cmFwIHRoZSBzeW5jIHZlcnNpb25cbiAgICByZXR1cm4gdGhpcy5nZXRQaXhlbERhdGFGcm9tVGV4dHVyZSh0ZXhVaWQsIHgsIHksIHdpZHRoLCBoZWlnaHQpO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBS0EsU0FBUyxnQkFBZ0I7QUFDekIsU0FBUyxjQUFjO0FBQ3ZCLFNBQVMsZ0JBQWdCO0FBWXpCLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsNEJBQTRCLDJCQUEyQjtBQUNoRSxTQUFTLCtCQUErQjtBQUl4QyxTQUFTLHFCQUFxQjtBQUM5QixTQUFTLDJCQUEyQjtBQXNCN0IsSUFBTSxnQkFBTixNQUFvQjtBQUFBLEVBTXpCLFlBQVksV0FBa0M7QUFDNUMsU0FBS0EsS0FBYztBQUNuQixTQUFLQyxLQUF1QixJQUFJLHdCQUF3QjtBQUFBLE1BQ3RELG1CQUFtQixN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QVcsR0FBRyxzQkFBc0I7QUFDdEMsZ0JBQU0sSUFBSTtBQUFBLFlBQ1Isa0ZBQWtGLE9BQU8sU0FBUyxFQUFFLENBQUM7QUFBQSxVQUN2RztBQUFBLFFBQ0Y7QUFDQSxlQUFPLDJCQUEyQixJQUFJLEdBQUcsbUJBQW1CLEdBQUcsR0FBRyxPQUFPLE1BQU07QUFBQSxNQUNqRixDQUFDO0FBQUEsSUFDSCxVQUFFO0FBQ0EsU0FBRyxrQkFBa0IsR0FBRztBQUFBLElBQzFCO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQWFBLE1BQU0sNkJBQ0osUUFDQSxHQUNBLEdBQ0EsT0FDQSxRQUNxQjtBQUVyQixXQUFPLEtBQUssd0JBQXdCLFFBQVEsR0FBRyxHQUFHLE9BQU8sTUFBTTtBQUFBLEVBQ2pFO0FBQ0Y7IiwKICAibmFtZXMiOiBbIl9fcmVzb3VyY2VzIiwgIl9fY29tcHJlc3NlZFRleHR1cmVzIiwgIl9fc2FtcGxlcnMiLCAiX191cGxvYWRzIiwgIl9fZ2VuZXJhdGVNaXBtYXBzQW5kVW5iaW5kIiwgIl9fZ2x3IiwgIl9fcmVnaXN0ZXJSZXNvdXJjZSJdCn0K
