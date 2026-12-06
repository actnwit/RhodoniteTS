// src/webgl/WebGLContextWrapper.ts
import { Vector4 } from "../foundation/math/Vector4.js";
import { Logger } from "../foundation/misc/Logger.js";
import { WebGLExtension } from "./WebGLExtension.js";
import { WebGLTextureUnitState } from "./WebGLTextureUnitState.js";
var INVALID_SIZE = -1;
var WebGLContextWrapper = class {
  /**
   * Creates a new WebGLContextWrapper instance.
   * @param config - The configuration for the WebGL context
   * @param gl - The WebGL2 rendering context to wrap
   * @param canvas - The HTML canvas element associated with the context
   */
  constructor(config, gl, canvas) {
    this.sD = 1;
    this.width = 0;
    this.height = 0;
    this.oD = 0;
    this.pD = 0;
    this.lD = 0;
    this.mD = 0;
    this.AD = 0;
    this.BD = 0;
    this.tD = 0;
    this.uD = 0;
    this.vD = INVALID_SIZE;
    this.wD = INVALID_SIZE;
    this.xD = INVALID_SIZE;
    this.yD = INVALID_SIZE;
    this.CD = INVALID_SIZE;
    this.DD = INVALID_SIZE;
    this.qD = INVALID_SIZE;
    this.ED = INVALID_SIZE;
    this.zD = INVALID_SIZE;
    this._isWebXRMode = false;
    /**
     * Cached results of getExtension / vendor-prefixed getExtension.
     * Values are WebGL extension API objects (distinct from WebGLResource: buffers, textures, programs, etc.).
     */
    this.nD = /* @__PURE__ */ new Map();
    this.hD = gl;
    this.jD = new WebGLTextureUnitState({ getContext: () => this.hD });
    this.width = canvas.width;
    this.height = canvas.height;
    this.canvas = canvas;
    this.lD = this.tD = this.width;
    this.mD = this.uD = this.height;
    this.rD = true;
    if (this.hD.constructor.name === "WebGL2RenderingContext") {
      this.sD = 2;
      this.webgl2ExtTFL = this.iD(config, WebGLExtension.TextureFloatLinear);
      this.webgl2ExtTHFL = this.iD(config, WebGLExtension.TextureHalfFloatLinear);
      this.webgl2ExtTFA = this.iD(config, WebGLExtension.TextureFilterAnisotropic);
      this.webgl2ExtCBF = this.iD(config, WebGLExtension.ColorBufferFloatWebGL2);
      this.webgl2ExtCBHF = this.iD(config, WebGLExtension.ColorBufferHalfFloatWebGL2);
      this.webgl2ExtCTAstc = this.kD(config, WebGLExtension.CompressedTextureAstc);
      this.webgl2ExtCTS3tc = this.kD(config, WebGLExtension.CompressedTextureS3tc);
      this.webgl2ExtCTPvrtc = this.kD(config, WebGLExtension.CompressedTexturePvrtc);
      this.webgl2ExtCTAtc = this.kD(config, WebGLExtension.CompressedTextureAtc);
      this.webgl2ExtCTEtc = this.kD(config, WebGLExtension.CompressedTextureEtc);
      this.webgl2ExtCTEtc1 = this.kD(config, WebGLExtension.CompressedTextureEtc1);
      this.webgl2ExtCTBptc = this.kD(config, WebGLExtension.CompressedTextureBptc);
      this.webgl2ExtMLTVIEW = this.iD(config, WebGLExtension.OculusMultiview);
      if (this.webgl2ExtMLTVIEW) {
        this.webgl2ExtMLTVIEW.is_multisample = true;
      } else {
        this.webgl2ExtMLTVIEW = this.iD(config, WebGLExtension.OvrMultiview2);
        if (this.webgl2ExtMLTVIEW) {
          this.webgl2ExtMLTVIEW.is_multisample = false;
        } else {
          if (config.cgApiDebugConsoleOutput) {
            Logger.default.info("OCULUS_multiview and OVR_multiview2 extensions are not supported");
          }
          this.rD = false;
        }
      }
      this.webgl2ExtClipCtrl = this.iD(config, WebGLExtension.ClipControl);
      this.webgl2ExtMD = this.iD(config, WebGLExtension.MultiDraw);
      if (config.cgApiDebugConsoleOutput) {
        this.webgl2ExtGmanWM = this.iD(config, WebGLExtension.GMAN_WEBGL_MEMORY);
      }
    }
    this.FD();
    this.GD();
    this.HD();
  }
  /**
   * Gets the raw WebGL rendering context.
   * @returns The underlying WebGL context (WebGL1 or WebGL2)
   */
  getRawContext() {
    return this.hD;
  }
  /**
   * Gets the raw WebGL context cast as WebGL1.
   * @returns The underlying WebGL context as WebGL1 type
   */
  getRawContextAsWebGL1() {
    return this.hD;
  }
  /**
   * Gets the raw WebGL context cast as WebGL2.
   * @returns The underlying WebGL context as WebGL2 type
   */
  getRawContextAsWebGL2() {
    return this.hD;
  }
  /**
   * Gets the current viewport settings.
   * @returns A Vector4 containing viewport left, top, width, and height
   */
  get viewport() {
    return Vector4.fromCopyArray([
      this.oD,
      this.pD,
      this.lD,
      this.mD
    ]);
  }
  /**
   * Gets the default viewport settings.
   * @returns A Vector4 containing default viewport left, top, width, and height
   */
  get defaultViewport() {
    return Vector4.fromCopyArray([
      this.AD,
      this.BD,
      this.tD,
      this.uD
    ]);
  }
  /**
   * Checks if a WebGL1 extension is supported.
   * @param webGLExtension - The WebGL extension to check
   * @returns True if the extension is supported, false otherwise
   */
  isSupportWebGL1Extension(config, webGLExtension) {
    if (this.iD(config, webGLExtension)) {
      return true;
    }
    return false;
  }
  /**
   * Checks if a WebGL1 extension is not supported.
   * @param webGLExtension - The WebGL extension to check
   * @returns True if the extension is not supported, false otherwise
   */
  isNotSupportWebGL1Extension(config, webGLExtension) {
    return !this.isSupportWebGL1Extension(config, webGLExtension);
  }
  /**
   * Type guard to check if the context is WebGL2.
   * @param gl - The WebGL context to check
   * @returns True if the context is WebGL2, false otherwise
   */
  getIsWebGL2(gl) {
    return this.isWebGL2;
  }
  /**
   * Checks if the current context is WebGL2.
   * @returns True if WebGL2, false if WebGL1
   */
  get isWebGL2() {
    if (this.sD === 2) {
      return true;
    }
    return false;
  }
  /**
   * Creates a new vertex array object.
   * @returns A new WebGL vertex array object
   */
  createVertexArray() {
    return this.hD.createVertexArray();
  }
  /**
   * Deletes a vertex array object.
   * @param vertexArray - The vertex array object to delete
   */
  deleteVertexArray(vertexArray) {
    this.hD.deleteVertexArray(vertexArray);
  }
  /**
   * Binds a vertex array object.
   * @param vao - The vertex array object to bind, or null to unbind
   */
  bindVertexArray(vao) {
    this.hD.bindVertexArray(vao);
  }
  /**
   * Sets the divisor for instanced rendering for a vertex attribute.
   * @param index - The index of the vertex attribute
   * @param divisor - The divisor value (0 for per-vertex, 1+ for per-instance)
   */
  vertexAttribDivisor(index, divisor) {
    this.hD.vertexAttribDivisor(index, divisor);
  }
  /**
   * Draws elements with instancing support.
   * @param primitiveMode - The primitive mode (GL_TRIANGLES, etc.)
   * @param indexCount - The number of indices to draw
   * @param type - The type of the index values
   * @param offset - The offset in the index buffer
   * @param instanceCount - The number of instances to draw
   */
  drawElementsInstanced(primitiveMode, indexCount, type, offset, instanceCount) {
    this.hD.drawElementsInstanced(primitiveMode, indexCount, type, offset, instanceCount);
  }
  /**
   * Draws arrays with instancing support.
   * @param primitiveMode - The primitive mode (GL_TRIANGLES, etc.)
   * @param first - The starting index in the enabled arrays
   * @param count - The number of vertices to draw
   * @param instanceCount - The number of instances to draw
   */
  drawArraysInstanced(primitiveMode, first, count, instanceCount) {
    this.hD.drawArraysInstanced(primitiveMode, first, count, instanceCount);
  }
  /**
   * Issues multiple instanced indexed draws with one call when WEBGL_multi_draw is available.
   * Falls back to individual drawElementsInstanced calls otherwise.
   * The offsets are byte offsets into the currently bound element array buffer.
   */
  multiDrawElementsInstanced(primitiveMode, counts, countsOffset, type, offsets, offsetsOffset, instanceCounts, instanceCountsOffset, drawcount) {
    const ext = this.webgl2ExtMD;
    if (ext != null) {
      ext.multiDrawElementsInstancedWEBGL(
        primitiveMode,
        counts,
        countsOffset,
        type,
        offsets,
        offsetsOffset,
        instanceCounts,
        instanceCountsOffset,
        drawcount
      );
      return;
    }
    for (let i = 0; i < drawcount; i++) {
      this.hD.drawElementsInstanced(
        primitiveMode,
        counts[countsOffset + i],
        type,
        offsets[offsetsOffset + i],
        instanceCounts[instanceCountsOffset + i]
      );
    }
  }
  /**
   * Issues multiple instanced non-indexed draws with one call when WEBGL_multi_draw is available.
   * Falls back to individual drawArraysInstanced calls otherwise.
   */
  multiDrawArraysInstanced(primitiveMode, firsts, firstsOffset, counts, countsOffset, instanceCounts, instanceCountsOffset, drawcount) {
    const ext = this.webgl2ExtMD;
    if (ext != null) {
      ext.multiDrawArraysInstancedWEBGL(
        primitiveMode,
        firsts,
        firstsOffset,
        counts,
        countsOffset,
        instanceCounts,
        instanceCountsOffset,
        drawcount
      );
      return;
    }
    for (let i = 0; i < drawcount; i++) {
      this.hD.drawArraysInstanced(
        primitiveMode,
        firsts[firstsOffset + i],
        counts[countsOffset + i],
        instanceCounts[instanceCountsOffset + i]
      );
    }
  }
  /**
   * Gets the color attachment constant for a given index.
   * @param index - The attachment index
   * @returns The WebGL color attachment constant
   */
  colorAttachment(index) {
    return 36064 + index;
  }
  /**
   * Sets the draw buffers for multiple render targets.
   * @param buffers - Array of render buffer targets to draw to
   */
  drawBuffers(buffers) {
    const gl = this.hD;
    if (buffers.length === 0) {
      gl.drawBuffers([gl.NONE]);
      return;
    }
    const buffer = buffers[0].webGLConstantValue();
    gl.drawBuffers(
      buffers.map((buf) => {
        return buf.webGLConstantValue();
      })
    );
    if (buffer === gl.NONE || buffers.length === 0) {
      gl.colorMask(false, false, false, false);
    } else {
      gl.colorMask(true, true, true, true);
    }
  }
  /** Binds a 2D texture to a specific texture unit. */
  bindTexture2D(activeTextureIndex, texture) {
    this.jD.bindTexture2D(activeTextureIndex, texture);
  }
  /** Binds a 2D array texture to a specific texture unit. */
  bindTexture2DArray(activeTextureIndex, texture) {
    this.jD.bindTexture2DArray(activeTextureIndex, texture);
  }
  /** Binds a sampler object to a specific texture unit. */
  bindTextureSampler(activeTextureIndex, sampler) {
    this.jD.bindTextureSampler(activeTextureIndex, sampler);
  }
  /** Binds a cube map texture to a specific texture unit. */
  bindTextureCube(activeTextureIndex, texture) {
    this.jD.bindTextureCube(activeTextureIndex, texture);
  }
  /** Unbinds a 2D texture from a specific texture unit. */
  unbindTexture2D(activeTextureIndex) {
    this.jD.unbindTexture2D(activeTextureIndex);
  }
  /** Unbinds a 2D array texture from a specific texture unit. */
  unbindTexture2DArray(activeTextureIndex) {
    this.jD.unbindTexture2DArray(activeTextureIndex);
  }
  /** Unbinds a cube map texture from a specific texture unit. */
  unbindTextureCube(activeTextureIndex) {
    this.jD.unbindTextureCube(activeTextureIndex);
  }
  /** Unbinds all currently bound textures from all texture units. */
  unbindTextures() {
    this.jD.unbindTextures();
  }
  /**
   * Gets a WebGL extension and caches it for future use.
   * @param config - The configuration for the WebGL context
   * @param extension - The extension to retrieve
   * @returns The extension object or null if not available
   */
  iD(config, extension) {
    const gl = this.hD;
    if (!this.nD.has(extension)) {
      const extObj = gl.getExtension(extension.toString());
      if (extObj == null && config.cgApiDebugConsoleOutput) {
        const text = `${extension.toString()} Not Available in this environment`;
        Logger.default.info(text);
      }
      this.nD.set(extension, extObj);
      return extObj;
    }
    return this.nD.get(extension);
  }
  /**
   * Gets a compressed texture extension with vendor prefix support.
   * @param extension - The compressed texture extension to retrieve
   * @returns The extension object or null if not available
   */
  kD(config, extension) {
    var _a, _b;
    const gl = this.hD;
    if (!this.nD.has(extension)) {
      const extensionName = extension.toString();
      const extObj = (_b = (_a = gl.getExtension(extensionName)) != null ? _a : gl.getExtension(`MOZ_${extensionName}`)) != null ? _b : gl.getExtension(`WEBKIT_${extensionName}`);
      if (extObj == null && config.cgApiDebugConsoleOutput) {
        const text = `${extension.toString()} Not Available in this environment`;
        Logger.default.info(text);
      } else {
        this.nD.set(extension, extObj);
      }
      return extObj;
    }
    return this.nD.get(extension);
  }
  /**
   * Sets the viewport with optimization to avoid redundant state changes.
   * @param left - Left coordinate of the viewport
   * @param top - Top coordinate of the viewport
   * @param width - Width of the viewport
   * @param height - Height of the viewport
   */
  setViewport(left, top, width, height) {
    const gl = this.hD;
    if (this.lD !== width || this.mD !== height || this.oD !== left || this.pD !== top) {
      gl.viewport(left, top, width, height);
      this.oD = left;
      this.pD = top;
      this.lD = width;
      this.mD = height;
    }
  }
  /**
   * Sets the viewport using a Vector4 with optimization to avoid redundant state changes.
   * @param viewport - Vector4 containing left, top, width, and height
   */
  setViewportAsVector4(viewport) {
    const gl = this.hD;
    if (this.lD !== viewport.z || this.mD !== viewport.w || this.oD !== viewport.x || this.pD !== viewport.y) {
      gl.viewport(viewport.x, viewport.y, viewport.z, viewport.w);
      this.oD = viewport.x;
      this.pD = viewport.y;
      this.lD = viewport.z;
      this.mD = viewport.w;
    }
  }
  /**
   * Retrieves and caches uniform buffer information for WebGL2.
   * This includes alignment requirements and size limits.
   */
  FD() {
    if (!this.isWebGL2) {
      return;
    }
    const gl = this.hD;
    const offsetAlignment = gl.getParameter(gl.UNIFORM_BUFFER_OFFSET_ALIGNMENT);
    const maxBlockSize = gl.getParameter(gl.MAX_UNIFORM_BLOCK_SIZE);
    this.wD = gl.getParameter(gl.MAX_VERTEX_UNIFORM_BLOCKS);
    this.xD = gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_BLOCKS);
    this.yD = Math.min(this.wD, this.xD);
    this.vD = maxBlockSize - maxBlockSize % offsetAlignment;
    this.CD = offsetAlignment;
    this.DD = maxBlockSize;
  }
  /**
   * Retrieves and caches the maximum number of uniform vectors for vertex and fragment shaders.
   */
  GD() {
    const gl = this.getRawContext();
    this.qD = gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS);
    this.qD = gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS);
  }
  /**
   * Retrieves and caches the maximum texture size.
   */
  HD() {
    const gl = this.getRawContext();
    this.zD = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  }
  /**
   * Gets the maximum texture size.
   * @returns The maximum texture size
   */
  getMaxTextureSize() {
    return this.zD;
  }
  /**
   * Gets the maximum number of uniform blocks that can be used in both vertex and fragment shaders.
   * @returns The minimum of vertex and fragment shader uniform block limits
   */
  getMaxConventionUniformBlocks() {
    return this.yD;
  }
  /**
   * Gets the maximum uniform block size aligned to the required offset alignment.
   * @returns The aligned maximum uniform block size in bytes
   */
  getAlignedMaxUniformBlockSize() {
    return this.vD;
  }
  /**
   * Gets the maximum number of uniform vectors available in vertex shaders.
   * @returns The maximum vertex uniform vectors
   */
  getMaxVertexUniformVectors() {
    return this.qD;
  }
  /**
   * Gets the maximum number of uniform vectors available in fragment shaders.
   * @returns The maximum fragment uniform vectors
   */
  getMaxFragmentUniformVectors() {
    return this.ED;
  }
  /**
   * Gets WebGL memory usage information if the GMAN_WEBGL_MEMORY extension is available.
   * @returns Memory information object or undefined if extension is not available
   */
  getWebGLMemoryInfo() {
    if (this.webgl2ExtGmanWM) {
      const result = this.webgl2ExtGmanWM.getMemoryInfo();
      return result;
    }
    return void 0;
  }
  /**
   * Checks if multiview rendering is supported and enabled.
   * @returns True if multiview is available and enabled for WebVR
   */
  isMultiview(config) {
    return this.rD && config.multiViewForWebVR;
  }
};
export {
  WebGLContextWrapper
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vc3JjL3dlYmdsL1dlYkdMQ29udGV4dFdyYXBwZXIudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB0eXBlIHsgQ29uZmlnIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9jb3JlL0NvbmZpZyc7XG5pbXBvcnQgdHlwZSB7IFJlbmRlckJ1ZmZlclRhcmdldEVudW0gfSBmcm9tICcuLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1JlbmRlckJ1ZmZlclRhcmdldCc7XG5pbXBvcnQgeyBWZWN0b3I0IH0gZnJvbSAnLi4vZm91bmRhdGlvbi9tYXRoL1ZlY3RvcjQnO1xuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9taXNjL0xvZ2dlcic7XG5pbXBvcnQgdHlwZSB7IEluZGV4LCBTaXplIH0gZnJvbSAnLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHsgV2ViR0xFeHRlbnNpb24sIHR5cGUgV2ViR0xFeHRlbnNpb25FbnVtIH0gZnJvbSAnLi9XZWJHTEV4dGVuc2lvbic7XG5pbXBvcnQgeyBXZWJHTFRleHR1cmVVbml0U3RhdGUgfSBmcm9tICcuL1dlYkdMVGV4dHVyZVVuaXRTdGF0ZSc7XG5cbmNvbnN0IElOVkFMSURfU0laRSA9IC0xO1xuXG5pbnRlcmZhY2UgV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX2V0YyB7XG4gIHJlYWRvbmx5IENPTVBSRVNTRURfUkdCQThfRVRDMl9FQUM6IG51bWJlcjtcbn1cbmludGVyZmFjZSBXRUJHTF9jb21wcmVzc2VkX3RleHR1cmVfYnB0YyB7XG4gIHJlYWRvbmx5IENPTVBSRVNTRURfUkdCQV9CUFRDX1VOT1JNX0VYVDogbnVtYmVyO1xufVxuXG4vKiogUFZSVEMgKG9mdGVuIGV4cG9zZWQgdmlhIFdFQktJVF8gcHJlZml4KTsgbm90IGFsd2F5cyBwcmVzZW50IGluIFRTIERPTSBsaWJzICovXG5pbnRlcmZhY2UgV0VCS0lUX1dFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9wdnJ0YyB7XG4gIHJlYWRvbmx5IENPTVBSRVNTRURfUkdCX1BWUlRDXzRCUFBWMV9JTUc6IG51bWJlcjtcbiAgcmVhZG9ubHkgQ09NUFJFU1NFRF9SR0JfUFZSVENfMkJQUFYxX0lNRzogbnVtYmVyO1xuICByZWFkb25seSBDT01QUkVTU0VEX1JHQkFfUFZSVENfNEJQUFYxX0lNRzogbnVtYmVyO1xuICByZWFkb25seSBDT01QUkVTU0VEX1JHQkFfUFZSVENfMkJQUFYxX0lNRzogbnVtYmVyO1xufVxuXG4vKiogQVRDIGNvbXByZXNzaW9uIChtb2JpbGUpOyBub3QgYWx3YXlzIHByZXNlbnQgaW4gVFMgRE9NIGxpYnMgKi9cbmludGVyZmFjZSBXRUJHTF9jb21wcmVzc2VkX3RleHR1cmVfYXRjIHtcbiAgcmVhZG9ubHkgQ09NUFJFU1NFRF9SR0JfQVRDX1dFQkdMOiBudW1iZXI7XG4gIHJlYWRvbmx5IENPTVBSRVNTRURfUkdCQV9BVENfRVhQTElDSVRfQUxQSEFfV0VCR0w6IG51bWJlcjtcbiAgcmVhZG9ubHkgQ09NUFJFU1NFRF9SR0JBX0FUQ19JTlRFUlBPTEFURURfQUxQSEFfV0VCR0w6IG51bWJlcjtcbn1cblxuaW50ZXJmYWNlIFdFQkdMX211bHRpdmlldyB7XG4gIGZyYW1lYnVmZmVyVGV4dHVyZU11bHRpdmlld09WUihcbiAgICB0YXJnZXQ6IG51bWJlcixcbiAgICBhdHRhY2htZW50OiBudW1iZXIsXG4gICAgdGV4dHVyZTogV2ViR0xUZXh0dXJlLFxuICAgIGxldmVsOiBudW1iZXIsXG4gICAgYmFzZVZpZXdJbmRleDogbnVtYmVyLFxuICAgIG51bVZpZXdzOiBudW1iZXJcbiAgKTogdm9pZDtcbiAgZnJhbWVidWZmZXJUZXh0dXJlTXVsdGlzYW1wbGVNdWx0aXZpZXdPVlIoXG4gICAgdGFyZ2V0OiBudW1iZXIsXG4gICAgYXR0YWNobWVudDogbnVtYmVyLFxuICAgIHRleHR1cmU6IFdlYkdMVGV4dHVyZSxcbiAgICBsZXZlbDogbnVtYmVyLFxuICAgIHNhbXBsZXM6IG51bWJlcixcbiAgICBiYXNlVmlld0luZGV4OiBudW1iZXIsXG4gICAgbnVtVmlld3M6IG51bWJlclxuICApOiB2b2lkO1xuICBpc19tdWx0aXNhbXBsZTogYm9vbGVhbjtcbn1cblxuLyoqXG4gKiBBIHdyYXBwZXIgY2xhc3MgZm9yIFdlYkdMIGNvbnRleHQgdGhhdCBwcm92aWRlcyBlbmhhbmNlZCBmdW5jdGlvbmFsaXR5IGFuZCBzdGF0ZSBtYW5hZ2VtZW50LlxuICogVGhpcyBjbGFzcyBoYW5kbGVzIFdlYkdMIHN0YXRlIG9wdGltaXphdGlvbiwgZXh0ZW5zaW9uIG1hbmFnZW1lbnQsIGFuZCBwcm92aWRlcyBjb252ZW5pZW5jZSBtZXRob2RzXG4gKiBmb3IgY29tbW9uIFdlYkdMIG9wZXJhdGlvbnMgd2hpbGUgbWFpbnRhaW5pbmcgY29tcGF0aWJpbGl0eSB3aXRoIGJvdGggV2ViR0wxIGFuZCBXZWJHTDIuXG4gKi9cbmV4cG9ydCBjbGFzcyBXZWJHTENvbnRleHRXcmFwcGVyIHtcbiAgX19nbDogV2ViR0wyUmVuZGVyaW5nQ29udGV4dDtcbiAgX193ZWJnbFZlcnNpb24gPSAxO1xuICBwdWJsaWMgd2lkdGg6IFNpemUgPSAwO1xuICBwdWJsaWMgaGVpZ2h0OiBTaXplID0gMDtcbiAgcHVibGljIHJlYWRvbmx5IGNhbnZhczogSFRNTENhbnZhc0VsZW1lbnQ7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDFFeHRWQU8/OiBPRVNfdmVydGV4X2FycmF5X29iamVjdDtcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMUV4dElBPzogQU5HTEVfaW5zdGFuY2VkX2FycmF5cztcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMUV4dFRGPzogT0VTX3RleHR1cmVfZmxvYXQ7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDFFeHRUSEY/OiBPRVNfdGV4dHVyZV9oYWxmX2Zsb2F0O1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wxRXh0VEZMPzogT0VTX3RleHR1cmVfZmxvYXRfbGluZWFyO1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wxRXh0VEhGTD86IE9FU190ZXh0dXJlX2hhbGZfZmxvYXRfbGluZWFyO1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wxRXh0VEZBPzogRVhUX3RleHR1cmVfZmlsdGVyX2FuaXNvdHJvcGljO1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wxRXh0RUlVST86IE9FU19lbGVtZW50X2luZGV4X3VpbnQ7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDFFeHRTVEw/OiBFWFRfc2hhZGVyX3RleHR1cmVfbG9kO1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wxRXh0RFJWPzogT0VTX3N0YW5kYXJkX2Rlcml2YXRpdmVzO1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wxRXh0REI/OiBXRUJHTF9kcmF3X2J1ZmZlcnM7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDFFeHRCTT86IEVYVF9ibGVuZF9taW5tYXg7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDFFeHRDQkY/OiBXRUJHTF9jb2xvcl9idWZmZXJfZmxvYXQ7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDFFeHRDVEFzdGM/OiBXRUJHTF9jb21wcmVzc2VkX3RleHR1cmVfYXN0YztcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMUV4dENUUzN0Yz86IFdFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9zM3RjO1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wxRXh0Q1RQdnJ0Yz86IFdFQktJVF9XRUJHTF9jb21wcmVzc2VkX3RleHR1cmVfcHZydGM7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDFFeHRDVEF0Yz86IFdFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9hdGM7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDFFeHRDVEV0Yz86IFdFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9ldGM7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDFFeHRDVEV0YzE/OiBXRUJHTF9jb21wcmVzc2VkX3RleHR1cmVfZXRjMTtcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMUV4dENUQnB0Yz86IFdFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9icHRjO1xuXG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDJFeHRURkw/OiBPRVNfdGV4dHVyZV9mbG9hdF9saW5lYXI7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDJFeHRUSEZMPzogT0VTX3RleHR1cmVfaGFsZl9mbG9hdF9saW5lYXI7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDJFeHRURkE/OiBFWFRfdGV4dHVyZV9maWx0ZXJfYW5pc290cm9waWM7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDJFeHRDQkY/OiBFWFRfY29sb3JfYnVmZmVyX2Zsb2F0O1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wyRXh0Q0JIRj86IEVYVF9jb2xvcl9idWZmZXJfaGFsZl9mbG9hdDtcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMkV4dENUQXN0Yz86IFdFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9hc3RjO1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wyRXh0Q1RTM3RjPzogV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX3MzdGM7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDJFeHRDVFB2cnRjPzogV0VCS0lUX1dFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9wdnJ0YztcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMkV4dENUQXRjPzogV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX2F0YztcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMkV4dENURXRjPzogV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX2V0YztcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMkV4dENURXRjMT86IFdFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9ldGMxO1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wyRXh0Q1RCcHRjPzogV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX2JwdGM7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDJFeHRNTFRWSUVXPzogV0VCR0xfbXVsdGl2aWV3O1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wyRXh0Q2xpcEN0cmw/OiBhbnk7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDJFeHRHbWFuV00/OiBhbnk7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDJFeHRNRD86IFdFQkdMX211bHRpX2RyYXcgfCBudWxsO1xuXG4gIHByaXZhdGUgX190ZXh0dXJlVW5pdHM6IFdlYkdMVGV4dHVyZVVuaXRTdGF0ZTtcbiAgcHJpdmF0ZSBfX3ZpZXdwb3J0X2xlZnQgPSAwO1xuICBwcml2YXRlIF9fdmlld3BvcnRfdG9wID0gMDtcbiAgcHJpdmF0ZSBfX3ZpZXdwb3J0X3dpZHRoID0gMDtcbiAgcHJpdmF0ZSBfX3ZpZXdwb3J0X2hlaWdodCA9IDA7XG4gIHByaXZhdGUgX19kZWZhdWx0X3ZpZXdwb3J0X2xlZnQgPSAwO1xuICBwcml2YXRlIF9fZGVmYXVsdF92aWV3cG9ydF90b3AgPSAwO1xuICBwcml2YXRlIF9fZGVmYXVsdF92aWV3cG9ydF93aWR0aCA9IDA7XG4gIHByaXZhdGUgX19kZWZhdWx0X3ZpZXdwb3J0X2hlaWdodCA9IDA7XG4gIHByaXZhdGUgX19hbGlnbmVkTWF4VW5pZm9ybUJsb2NrU2l6ZSA9IElOVkFMSURfU0laRTtcbiAgcHJpdmF0ZSBfX21heFZlcnRleFVuaWZvcm1CbG9ja3MgPSBJTlZBTElEX1NJWkU7XG4gIHByaXZhdGUgX19tYXhGcmFnbWVudFVuaWZvcm1CbG9ja3MgPSBJTlZBTElEX1NJWkU7XG4gIHByaXZhdGUgX19tYXhDb252ZW50aW9uVW5pZm9ybUJsb2NrcyA9IElOVkFMSURfU0laRTtcbiAgcHJpdmF0ZSBfX3VuaWZvcm1CdWZmZXJPZmZzZXRBbGlnbm1lbnQgPSBJTlZBTElEX1NJWkU7XG4gIHByaXZhdGUgX19tYXhVbmlmb3JtQmxvY2tTaXplID0gSU5WQUxJRF9TSVpFO1xuICBwcml2YXRlIF9fbWF4VmVydGV4VW5pZm9ybVZlY3RvcnMgPSBJTlZBTElEX1NJWkU7XG4gIHByaXZhdGUgX19tYXhGcmFnbWVudFVuaWZvcm1WZWN0b3JzID0gSU5WQUxJRF9TSVpFO1xuICBwcml2YXRlIF9fbWF4VGV4dHVyZVNpemU6IFNpemUgPSBJTlZBTElEX1NJWkU7XG4gIHByaXZhdGUgcmVhZG9ubHkgX19pc19tdWx0aXZpZXc6IGJvb2xlYW47XG4gIF9pc1dlYlhSTW9kZSA9IGZhbHNlO1xuXG4gIC8qKlxuICAgKiBDYWNoZWQgcmVzdWx0cyBvZiBnZXRFeHRlbnNpb24gLyB2ZW5kb3ItcHJlZml4ZWQgZ2V0RXh0ZW5zaW9uLlxuICAgKiBWYWx1ZXMgYXJlIFdlYkdMIGV4dGVuc2lvbiBBUEkgb2JqZWN0cyAoZGlzdGluY3QgZnJvbSBXZWJHTFJlc291cmNlOiBidWZmZXJzLCB0ZXh0dXJlcywgcHJvZ3JhbXMsIGV0Yy4pLlxuICAgKi9cbiAgX19leHRlbnNpb25zOiBNYXA8V2ViR0xFeHRlbnNpb25FbnVtLCBvYmplY3QgfCBudWxsPiA9IG5ldyBNYXAoKTtcblxuICAvKipcbiAgICogQ3JlYXRlcyBhIG5ldyBXZWJHTENvbnRleHRXcmFwcGVyIGluc3RhbmNlLlxuICAgKiBAcGFyYW0gY29uZmlnIC0gVGhlIGNvbmZpZ3VyYXRpb24gZm9yIHRoZSBXZWJHTCBjb250ZXh0XG4gICAqIEBwYXJhbSBnbCAtIFRoZSBXZWJHTDIgcmVuZGVyaW5nIGNvbnRleHQgdG8gd3JhcFxuICAgKiBAcGFyYW0gY2FudmFzIC0gVGhlIEhUTUwgY2FudmFzIGVsZW1lbnQgYXNzb2NpYXRlZCB3aXRoIHRoZSBjb250ZXh0XG4gICAqL1xuICBjb25zdHJ1Y3Rvcihjb25maWc6IENvbmZpZywgZ2w6IFdlYkdMMlJlbmRlcmluZ0NvbnRleHQsIGNhbnZhczogSFRNTENhbnZhc0VsZW1lbnQpIHtcbiAgICB0aGlzLl9fZ2wgPSBnbDtcbiAgICB0aGlzLl9fdGV4dHVyZVVuaXRzID0gbmV3IFdlYkdMVGV4dHVyZVVuaXRTdGF0ZSh7IGdldENvbnRleHQ6ICgpID0+IHRoaXMuX19nbCB9KTtcbiAgICB0aGlzLndpZHRoID0gY2FudmFzLndpZHRoO1xuICAgIHRoaXMuaGVpZ2h0ID0gY2FudmFzLmhlaWdodDtcbiAgICB0aGlzLmNhbnZhcyA9IGNhbnZhcztcbiAgICB0aGlzLl9fdmlld3BvcnRfd2lkdGggPSB0aGlzLl9fZGVmYXVsdF92aWV3cG9ydF93aWR0aCA9IHRoaXMud2lkdGg7XG4gICAgdGhpcy5fX3ZpZXdwb3J0X2hlaWdodCA9IHRoaXMuX19kZWZhdWx0X3ZpZXdwb3J0X2hlaWdodCA9IHRoaXMuaGVpZ2h0O1xuXG4gICAgdGhpcy5fX2lzX211bHRpdmlldyA9IHRydWU7XG5cbiAgICBpZiAodGhpcy5fX2dsLmNvbnN0cnVjdG9yLm5hbWUgPT09ICdXZWJHTDJSZW5kZXJpbmdDb250ZXh0Jykge1xuICAgICAgdGhpcy5fX3dlYmdsVmVyc2lvbiA9IDI7XG4gICAgICB0aGlzLndlYmdsMkV4dFRGTCA9IHRoaXMuX19nZXRFeHRlbnNpb24oY29uZmlnLCBXZWJHTEV4dGVuc2lvbi5UZXh0dXJlRmxvYXRMaW5lYXIpO1xuICAgICAgdGhpcy53ZWJnbDJFeHRUSEZMID0gdGhpcy5fX2dldEV4dGVuc2lvbihjb25maWcsIFdlYkdMRXh0ZW5zaW9uLlRleHR1cmVIYWxmRmxvYXRMaW5lYXIpO1xuICAgICAgdGhpcy53ZWJnbDJFeHRURkEgPSB0aGlzLl9fZ2V0RXh0ZW5zaW9uKGNvbmZpZywgV2ViR0xFeHRlbnNpb24uVGV4dHVyZUZpbHRlckFuaXNvdHJvcGljKTtcbiAgICAgIHRoaXMud2ViZ2wyRXh0Q0JGID0gdGhpcy5fX2dldEV4dGVuc2lvbihjb25maWcsIFdlYkdMRXh0ZW5zaW9uLkNvbG9yQnVmZmVyRmxvYXRXZWJHTDIpO1xuICAgICAgdGhpcy53ZWJnbDJFeHRDQkhGID0gdGhpcy5fX2dldEV4dGVuc2lvbihjb25maWcsIFdlYkdMRXh0ZW5zaW9uLkNvbG9yQnVmZmVySGFsZkZsb2F0V2ViR0wyKTtcbiAgICAgIHRoaXMud2ViZ2wyRXh0Q1RBc3RjID0gdGhpcy5fX2dldENvbXByZXNzZWRUZXh0dXJlRXh0ZW5zaW9uKGNvbmZpZywgV2ViR0xFeHRlbnNpb24uQ29tcHJlc3NlZFRleHR1cmVBc3RjKTtcbiAgICAgIHRoaXMud2ViZ2wyRXh0Q1RTM3RjID0gdGhpcy5fX2dldENvbXByZXNzZWRUZXh0dXJlRXh0ZW5zaW9uKGNvbmZpZywgV2ViR0xFeHRlbnNpb24uQ29tcHJlc3NlZFRleHR1cmVTM3RjKTtcbiAgICAgIHRoaXMud2ViZ2wyRXh0Q1RQdnJ0YyA9IHRoaXMuX19nZXRDb21wcmVzc2VkVGV4dHVyZUV4dGVuc2lvbihjb25maWcsIFdlYkdMRXh0ZW5zaW9uLkNvbXByZXNzZWRUZXh0dXJlUHZydGMpO1xuICAgICAgdGhpcy53ZWJnbDJFeHRDVEF0YyA9IHRoaXMuX19nZXRDb21wcmVzc2VkVGV4dHVyZUV4dGVuc2lvbihjb25maWcsIFdlYkdMRXh0ZW5zaW9uLkNvbXByZXNzZWRUZXh0dXJlQXRjKTtcbiAgICAgIHRoaXMud2ViZ2wyRXh0Q1RFdGMgPSB0aGlzLl9fZ2V0Q29tcHJlc3NlZFRleHR1cmVFeHRlbnNpb24oY29uZmlnLCBXZWJHTEV4dGVuc2lvbi5Db21wcmVzc2VkVGV4dHVyZUV0Yyk7XG4gICAgICB0aGlzLndlYmdsMkV4dENURXRjMSA9IHRoaXMuX19nZXRDb21wcmVzc2VkVGV4dHVyZUV4dGVuc2lvbihjb25maWcsIFdlYkdMRXh0ZW5zaW9uLkNvbXByZXNzZWRUZXh0dXJlRXRjMSk7XG4gICAgICB0aGlzLndlYmdsMkV4dENUQnB0YyA9IHRoaXMuX19nZXRDb21wcmVzc2VkVGV4dHVyZUV4dGVuc2lvbihjb25maWcsIFdlYkdMRXh0ZW5zaW9uLkNvbXByZXNzZWRUZXh0dXJlQnB0Yyk7XG4gICAgICB0aGlzLndlYmdsMkV4dE1MVFZJRVcgPSB0aGlzLl9fZ2V0RXh0ZW5zaW9uKGNvbmZpZywgV2ViR0xFeHRlbnNpb24uT2N1bHVzTXVsdGl2aWV3KTtcbiAgICAgIGlmICh0aGlzLndlYmdsMkV4dE1MVFZJRVcpIHtcbiAgICAgICAgdGhpcy53ZWJnbDJFeHRNTFRWSUVXLmlzX211bHRpc2FtcGxlID0gdHJ1ZTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHRoaXMud2ViZ2wyRXh0TUxUVklFVyA9IHRoaXMuX19nZXRFeHRlbnNpb24oY29uZmlnLCBXZWJHTEV4dGVuc2lvbi5PdnJNdWx0aXZpZXcyKTtcbiAgICAgICAgaWYgKHRoaXMud2ViZ2wyRXh0TUxUVklFVykge1xuICAgICAgICAgIHRoaXMud2ViZ2wyRXh0TUxUVklFVy5pc19tdWx0aXNhbXBsZSA9IGZhbHNlO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIGlmIChjb25maWcuY2dBcGlEZWJ1Z0NvbnNvbGVPdXRwdXQpIHtcbiAgICAgICAgICAgIExvZ2dlci5kZWZhdWx0LmluZm8oJ09DVUxVU19tdWx0aXZpZXcgYW5kIE9WUl9tdWx0aXZpZXcyIGV4dGVuc2lvbnMgYXJlIG5vdCBzdXBwb3J0ZWQnKTtcbiAgICAgICAgICB9XG4gICAgICAgICAgdGhpcy5fX2lzX211bHRpdmlldyA9IGZhbHNlO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICB0aGlzLndlYmdsMkV4dENsaXBDdHJsID0gdGhpcy5fX2dldEV4dGVuc2lvbihjb25maWcsIFdlYkdMRXh0ZW5zaW9uLkNsaXBDb250cm9sKTtcbiAgICAgIHRoaXMud2ViZ2wyRXh0TUQgPSB0aGlzLl9fZ2V0RXh0ZW5zaW9uKGNvbmZpZywgV2ViR0xFeHRlbnNpb24uTXVsdGlEcmF3KSBhcyBXRUJHTF9tdWx0aV9kcmF3IHwgbnVsbDtcbiAgICAgIGlmIChjb25maWcuY2dBcGlEZWJ1Z0NvbnNvbGVPdXRwdXQpIHtcbiAgICAgICAgdGhpcy53ZWJnbDJFeHRHbWFuV00gPSB0aGlzLl9fZ2V0RXh0ZW5zaW9uKGNvbmZpZywgV2ViR0xFeHRlbnNpb24uR01BTl9XRUJHTF9NRU1PUlkpO1xuICAgICAgfVxuICAgIH1cbiAgICB0aGlzLl9fZ2V0VW5pZm9ybUJ1ZmZlckluZm8oKTtcbiAgICB0aGlzLl9fZ2V0TWF4VW5pZm9ybVZlY3RvcnMoKTtcbiAgICB0aGlzLl9fZ2V0TWF4VGV4dHVyZVNpemUoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSByYXcgV2ViR0wgcmVuZGVyaW5nIGNvbnRleHQuXG4gICAqIEByZXR1cm5zIFRoZSB1bmRlcmx5aW5nIFdlYkdMIGNvbnRleHQgKFdlYkdMMSBvciBXZWJHTDIpXG4gICAqL1xuICBnZXRSYXdDb250ZXh0KCk6IFdlYkdMUmVuZGVyaW5nQ29udGV4dCB8IFdlYkdMMlJlbmRlcmluZ0NvbnRleHQge1xuICAgIHJldHVybiB0aGlzLl9fZ2w7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgcmF3IFdlYkdMIGNvbnRleHQgY2FzdCBhcyBXZWJHTDEuXG4gICAqIEByZXR1cm5zIFRoZSB1bmRlcmx5aW5nIFdlYkdMIGNvbnRleHQgYXMgV2ViR0wxIHR5cGVcbiAgICovXG4gIGdldFJhd0NvbnRleHRBc1dlYkdMMSgpOiBXZWJHTFJlbmRlcmluZ0NvbnRleHQge1xuICAgIHJldHVybiB0aGlzLl9fZ2wgYXMgV2ViR0xSZW5kZXJpbmdDb250ZXh0O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHJhdyBXZWJHTCBjb250ZXh0IGNhc3QgYXMgV2ViR0wyLlxuICAgKiBAcmV0dXJucyBUaGUgdW5kZXJseWluZyBXZWJHTCBjb250ZXh0IGFzIFdlYkdMMiB0eXBlXG4gICAqL1xuICBnZXRSYXdDb250ZXh0QXNXZWJHTDIoKTogV2ViR0wyUmVuZGVyaW5nQ29udGV4dCB7XG4gICAgcmV0dXJuIHRoaXMuX19nbCBhcyBXZWJHTDJSZW5kZXJpbmdDb250ZXh0O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGN1cnJlbnQgdmlld3BvcnQgc2V0dGluZ3MuXG4gICAqIEByZXR1cm5zIEEgVmVjdG9yNCBjb250YWluaW5nIHZpZXdwb3J0IGxlZnQsIHRvcCwgd2lkdGgsIGFuZCBoZWlnaHRcbiAgICovXG4gIGdldCB2aWV3cG9ydCgpIHtcbiAgICByZXR1cm4gVmVjdG9yNC5mcm9tQ29weUFycmF5KFtcbiAgICAgIHRoaXMuX192aWV3cG9ydF9sZWZ0LFxuICAgICAgdGhpcy5fX3ZpZXdwb3J0X3RvcCxcbiAgICAgIHRoaXMuX192aWV3cG9ydF93aWR0aCxcbiAgICAgIHRoaXMuX192aWV3cG9ydF9oZWlnaHQsXG4gICAgXSk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgZGVmYXVsdCB2aWV3cG9ydCBzZXR0aW5ncy5cbiAgICogQHJldHVybnMgQSBWZWN0b3I0IGNvbnRhaW5pbmcgZGVmYXVsdCB2aWV3cG9ydCBsZWZ0LCB0b3AsIHdpZHRoLCBhbmQgaGVpZ2h0XG4gICAqL1xuICBnZXQgZGVmYXVsdFZpZXdwb3J0KCkge1xuICAgIHJldHVybiBWZWN0b3I0LmZyb21Db3B5QXJyYXkoW1xuICAgICAgdGhpcy5fX2RlZmF1bHRfdmlld3BvcnRfbGVmdCxcbiAgICAgIHRoaXMuX19kZWZhdWx0X3ZpZXdwb3J0X3RvcCxcbiAgICAgIHRoaXMuX19kZWZhdWx0X3ZpZXdwb3J0X3dpZHRoLFxuICAgICAgdGhpcy5fX2RlZmF1bHRfdmlld3BvcnRfaGVpZ2h0LFxuICAgIF0pO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiBhIFdlYkdMMSBleHRlbnNpb24gaXMgc3VwcG9ydGVkLlxuICAgKiBAcGFyYW0gd2ViR0xFeHRlbnNpb24gLSBUaGUgV2ViR0wgZXh0ZW5zaW9uIHRvIGNoZWNrXG4gICAqIEByZXR1cm5zIFRydWUgaWYgdGhlIGV4dGVuc2lvbiBpcyBzdXBwb3J0ZWQsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgaXNTdXBwb3J0V2ViR0wxRXh0ZW5zaW9uKGNvbmZpZzogQ29uZmlnLCB3ZWJHTEV4dGVuc2lvbjogV2ViR0xFeHRlbnNpb25FbnVtKSB7XG4gICAgaWYgKHRoaXMuX19nZXRFeHRlbnNpb24oY29uZmlnLCB3ZWJHTEV4dGVuc2lvbikpIHtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIGEgV2ViR0wxIGV4dGVuc2lvbiBpcyBub3Qgc3VwcG9ydGVkLlxuICAgKiBAcGFyYW0gd2ViR0xFeHRlbnNpb24gLSBUaGUgV2ViR0wgZXh0ZW5zaW9uIHRvIGNoZWNrXG4gICAqIEByZXR1cm5zIFRydWUgaWYgdGhlIGV4dGVuc2lvbiBpcyBub3Qgc3VwcG9ydGVkLCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIGlzTm90U3VwcG9ydFdlYkdMMUV4dGVuc2lvbihjb25maWc6IENvbmZpZywgd2ViR0xFeHRlbnNpb246IFdlYkdMRXh0ZW5zaW9uRW51bSkge1xuICAgIHJldHVybiAhdGhpcy5pc1N1cHBvcnRXZWJHTDFFeHRlbnNpb24oY29uZmlnLCB3ZWJHTEV4dGVuc2lvbik7XG4gIH1cblxuICAvKipcbiAgICogVHlwZSBndWFyZCB0byBjaGVjayBpZiB0aGUgY29udGV4dCBpcyBXZWJHTDIuXG4gICAqIEBwYXJhbSBnbCAtIFRoZSBXZWJHTCBjb250ZXh0IHRvIGNoZWNrXG4gICAqIEByZXR1cm5zIFRydWUgaWYgdGhlIGNvbnRleHQgaXMgV2ViR0wyLCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIGdldElzV2ViR0wyKGdsOiBXZWJHTFJlbmRlcmluZ0NvbnRleHQgfCBXZWJHTDJSZW5kZXJpbmdDb250ZXh0KTogZ2wgaXMgV2ViR0wyUmVuZGVyaW5nQ29udGV4dCB7XG4gICAgcmV0dXJuIHRoaXMuaXNXZWJHTDI7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIHRoZSBjdXJyZW50IGNvbnRleHQgaXMgV2ViR0wyLlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIFdlYkdMMiwgZmFsc2UgaWYgV2ViR0wxXG4gICAqL1xuICBnZXQgaXNXZWJHTDIoKSB7XG4gICAgaWYgKHRoaXMuX193ZWJnbFZlcnNpb24gPT09IDIpIHtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIG5ldyB2ZXJ0ZXggYXJyYXkgb2JqZWN0LlxuICAgKiBAcmV0dXJucyBBIG5ldyBXZWJHTCB2ZXJ0ZXggYXJyYXkgb2JqZWN0XG4gICAqL1xuICBjcmVhdGVWZXJ0ZXhBcnJheSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX2dsLmNyZWF0ZVZlcnRleEFycmF5KCk7XG4gIH1cblxuICAvKipcbiAgICogRGVsZXRlcyBhIHZlcnRleCBhcnJheSBvYmplY3QuXG4gICAqIEBwYXJhbSB2ZXJ0ZXhBcnJheSAtIFRoZSB2ZXJ0ZXggYXJyYXkgb2JqZWN0IHRvIGRlbGV0ZVxuICAgKi9cbiAgZGVsZXRlVmVydGV4QXJyYXkodmVydGV4QXJyYXk6IFdlYkdMVmVydGV4QXJyYXlPYmplY3QgfCBXZWJHTFZlcnRleEFycmF5T2JqZWN0T0VTKSB7XG4gICAgdGhpcy5fX2dsLmRlbGV0ZVZlcnRleEFycmF5KHZlcnRleEFycmF5KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBCaW5kcyBhIHZlcnRleCBhcnJheSBvYmplY3QuXG4gICAqIEBwYXJhbSB2YW8gLSBUaGUgdmVydGV4IGFycmF5IG9iamVjdCB0byBiaW5kLCBvciBudWxsIHRvIHVuYmluZFxuICAgKi9cbiAgYmluZFZlcnRleEFycmF5KHZhbzogV2ViR0xWZXJ0ZXhBcnJheU9iamVjdE9FUyB8IG51bGwpIHtcbiAgICB0aGlzLl9fZ2wuYmluZFZlcnRleEFycmF5KHZhbyk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgZGl2aXNvciBmb3IgaW5zdGFuY2VkIHJlbmRlcmluZyBmb3IgYSB2ZXJ0ZXggYXR0cmlidXRlLlxuICAgKiBAcGFyYW0gaW5kZXggLSBUaGUgaW5kZXggb2YgdGhlIHZlcnRleCBhdHRyaWJ1dGVcbiAgICogQHBhcmFtIGRpdmlzb3IgLSBUaGUgZGl2aXNvciB2YWx1ZSAoMCBmb3IgcGVyLXZlcnRleCwgMSsgZm9yIHBlci1pbnN0YW5jZSlcbiAgICovXG4gIHZlcnRleEF0dHJpYkRpdmlzb3IoaW5kZXg6IG51bWJlciwgZGl2aXNvcjogbnVtYmVyKSB7XG4gICAgdGhpcy5fX2dsLnZlcnRleEF0dHJpYkRpdmlzb3IoaW5kZXgsIGRpdmlzb3IpO1xuICB9XG5cbiAgLyoqXG4gICAqIERyYXdzIGVsZW1lbnRzIHdpdGggaW5zdGFuY2luZyBzdXBwb3J0LlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlTW9kZSAtIFRoZSBwcmltaXRpdmUgbW9kZSAoR0xfVFJJQU5HTEVTLCBldGMuKVxuICAgKiBAcGFyYW0gaW5kZXhDb3VudCAtIFRoZSBudW1iZXIgb2YgaW5kaWNlcyB0byBkcmF3XG4gICAqIEBwYXJhbSB0eXBlIC0gVGhlIHR5cGUgb2YgdGhlIGluZGV4IHZhbHVlc1xuICAgKiBAcGFyYW0gb2Zmc2V0IC0gVGhlIG9mZnNldCBpbiB0aGUgaW5kZXggYnVmZmVyXG4gICAqIEBwYXJhbSBpbnN0YW5jZUNvdW50IC0gVGhlIG51bWJlciBvZiBpbnN0YW5jZXMgdG8gZHJhd1xuICAgKi9cbiAgZHJhd0VsZW1lbnRzSW5zdGFuY2VkKFxuICAgIHByaW1pdGl2ZU1vZGU6IG51bWJlcixcbiAgICBpbmRleENvdW50OiBudW1iZXIsXG4gICAgdHlwZTogbnVtYmVyLFxuICAgIG9mZnNldDogbnVtYmVyLFxuICAgIGluc3RhbmNlQ291bnQ6IG51bWJlclxuICApIHtcbiAgICB0aGlzLl9fZ2wuZHJhd0VsZW1lbnRzSW5zdGFuY2VkKHByaW1pdGl2ZU1vZGUsIGluZGV4Q291bnQsIHR5cGUsIG9mZnNldCwgaW5zdGFuY2VDb3VudCk7XG4gIH1cblxuICAvKipcbiAgICogRHJhd3MgYXJyYXlzIHdpdGggaW5zdGFuY2luZyBzdXBwb3J0LlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlTW9kZSAtIFRoZSBwcmltaXRpdmUgbW9kZSAoR0xfVFJJQU5HTEVTLCBldGMuKVxuICAgKiBAcGFyYW0gZmlyc3QgLSBUaGUgc3RhcnRpbmcgaW5kZXggaW4gdGhlIGVuYWJsZWQgYXJyYXlzXG4gICAqIEBwYXJhbSBjb3VudCAtIFRoZSBudW1iZXIgb2YgdmVydGljZXMgdG8gZHJhd1xuICAgKiBAcGFyYW0gaW5zdGFuY2VDb3VudCAtIFRoZSBudW1iZXIgb2YgaW5zdGFuY2VzIHRvIGRyYXdcbiAgICovXG4gIGRyYXdBcnJheXNJbnN0YW5jZWQocHJpbWl0aXZlTW9kZTogbnVtYmVyLCBmaXJzdDogbnVtYmVyLCBjb3VudDogbnVtYmVyLCBpbnN0YW5jZUNvdW50OiBudW1iZXIpIHtcbiAgICB0aGlzLl9fZ2wuZHJhd0FycmF5c0luc3RhbmNlZChwcmltaXRpdmVNb2RlLCBmaXJzdCwgY291bnQsIGluc3RhbmNlQ291bnQpO1xuICB9XG5cbiAgLyoqXG4gICAqIElzc3VlcyBtdWx0aXBsZSBpbnN0YW5jZWQgaW5kZXhlZCBkcmF3cyB3aXRoIG9uZSBjYWxsIHdoZW4gV0VCR0xfbXVsdGlfZHJhdyBpcyBhdmFpbGFibGUuXG4gICAqIEZhbGxzIGJhY2sgdG8gaW5kaXZpZHVhbCBkcmF3RWxlbWVudHNJbnN0YW5jZWQgY2FsbHMgb3RoZXJ3aXNlLlxuICAgKiBUaGUgb2Zmc2V0cyBhcmUgYnl0ZSBvZmZzZXRzIGludG8gdGhlIGN1cnJlbnRseSBib3VuZCBlbGVtZW50IGFycmF5IGJ1ZmZlci5cbiAgICovXG4gIG11bHRpRHJhd0VsZW1lbnRzSW5zdGFuY2VkKFxuICAgIHByaW1pdGl2ZU1vZGU6IG51bWJlcixcbiAgICBjb3VudHM6IEludDMyQXJyYXksXG4gICAgY291bnRzT2Zmc2V0OiBudW1iZXIsXG4gICAgdHlwZTogbnVtYmVyLFxuICAgIG9mZnNldHM6IEludDMyQXJyYXksXG4gICAgb2Zmc2V0c09mZnNldDogbnVtYmVyLFxuICAgIGluc3RhbmNlQ291bnRzOiBJbnQzMkFycmF5LFxuICAgIGluc3RhbmNlQ291bnRzT2Zmc2V0OiBudW1iZXIsXG4gICAgZHJhd2NvdW50OiBudW1iZXJcbiAgKSB7XG4gICAgY29uc3QgZXh0ID0gdGhpcy53ZWJnbDJFeHRNRDtcbiAgICBpZiAoZXh0ICE9IG51bGwpIHtcbiAgICAgIGV4dC5tdWx0aURyYXdFbGVtZW50c0luc3RhbmNlZFdFQkdMKFxuICAgICAgICBwcmltaXRpdmVNb2RlLFxuICAgICAgICBjb3VudHMsXG4gICAgICAgIGNvdW50c09mZnNldCxcbiAgICAgICAgdHlwZSxcbiAgICAgICAgb2Zmc2V0cyxcbiAgICAgICAgb2Zmc2V0c09mZnNldCxcbiAgICAgICAgaW5zdGFuY2VDb3VudHMsXG4gICAgICAgIGluc3RhbmNlQ291bnRzT2Zmc2V0LFxuICAgICAgICBkcmF3Y291bnRcbiAgICAgICk7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgZHJhd2NvdW50OyBpKyspIHtcbiAgICAgIHRoaXMuX19nbC5kcmF3RWxlbWVudHNJbnN0YW5jZWQoXG4gICAgICAgIHByaW1pdGl2ZU1vZGUsXG4gICAgICAgIGNvdW50c1tjb3VudHNPZmZzZXQgKyBpXSxcbiAgICAgICAgdHlwZSxcbiAgICAgICAgb2Zmc2V0c1tvZmZzZXRzT2Zmc2V0ICsgaV0sXG4gICAgICAgIGluc3RhbmNlQ291bnRzW2luc3RhbmNlQ291bnRzT2Zmc2V0ICsgaV1cbiAgICAgICk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIElzc3VlcyBtdWx0aXBsZSBpbnN0YW5jZWQgbm9uLWluZGV4ZWQgZHJhd3Mgd2l0aCBvbmUgY2FsbCB3aGVuIFdFQkdMX211bHRpX2RyYXcgaXMgYXZhaWxhYmxlLlxuICAgKiBGYWxscyBiYWNrIHRvIGluZGl2aWR1YWwgZHJhd0FycmF5c0luc3RhbmNlZCBjYWxscyBvdGhlcndpc2UuXG4gICAqL1xuICBtdWx0aURyYXdBcnJheXNJbnN0YW5jZWQoXG4gICAgcHJpbWl0aXZlTW9kZTogbnVtYmVyLFxuICAgIGZpcnN0czogSW50MzJBcnJheSxcbiAgICBmaXJzdHNPZmZzZXQ6IG51bWJlcixcbiAgICBjb3VudHM6IEludDMyQXJyYXksXG4gICAgY291bnRzT2Zmc2V0OiBudW1iZXIsXG4gICAgaW5zdGFuY2VDb3VudHM6IEludDMyQXJyYXksXG4gICAgaW5zdGFuY2VDb3VudHNPZmZzZXQ6IG51bWJlcixcbiAgICBkcmF3Y291bnQ6IG51bWJlclxuICApIHtcbiAgICBjb25zdCBleHQgPSB0aGlzLndlYmdsMkV4dE1EO1xuICAgIGlmIChleHQgIT0gbnVsbCkge1xuICAgICAgZXh0Lm11bHRpRHJhd0FycmF5c0luc3RhbmNlZFdFQkdMKFxuICAgICAgICBwcmltaXRpdmVNb2RlLFxuICAgICAgICBmaXJzdHMsXG4gICAgICAgIGZpcnN0c09mZnNldCxcbiAgICAgICAgY291bnRzLFxuICAgICAgICBjb3VudHNPZmZzZXQsXG4gICAgICAgIGluc3RhbmNlQ291bnRzLFxuICAgICAgICBpbnN0YW5jZUNvdW50c09mZnNldCxcbiAgICAgICAgZHJhd2NvdW50XG4gICAgICApO1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGRyYXdjb3VudDsgaSsrKSB7XG4gICAgICB0aGlzLl9fZ2wuZHJhd0FycmF5c0luc3RhbmNlZChcbiAgICAgICAgcHJpbWl0aXZlTW9kZSxcbiAgICAgICAgZmlyc3RzW2ZpcnN0c09mZnNldCArIGldLFxuICAgICAgICBjb3VudHNbY291bnRzT2Zmc2V0ICsgaV0sXG4gICAgICAgIGluc3RhbmNlQ291bnRzW2luc3RhbmNlQ291bnRzT2Zmc2V0ICsgaV1cbiAgICAgICk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGNvbG9yIGF0dGFjaG1lbnQgY29uc3RhbnQgZm9yIGEgZ2l2ZW4gaW5kZXguXG4gICAqIEBwYXJhbSBpbmRleCAtIFRoZSBhdHRhY2htZW50IGluZGV4XG4gICAqIEByZXR1cm5zIFRoZSBXZWJHTCBjb2xvciBhdHRhY2htZW50IGNvbnN0YW50XG4gICAqL1xuICBjb2xvckF0dGFjaG1lbnQoaW5kZXg6IEluZGV4KSB7XG4gICAgcmV0dXJuIDB4OGNlMCArIGluZGV4OyAvLyBHTF9DT0xPUl9BVFRBQ0hNRU5UMCA9IDB4OGNlMFxuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGRyYXcgYnVmZmVycyBmb3IgbXVsdGlwbGUgcmVuZGVyIHRhcmdldHMuXG4gICAqIEBwYXJhbSBidWZmZXJzIC0gQXJyYXkgb2YgcmVuZGVyIGJ1ZmZlciB0YXJnZXRzIHRvIGRyYXcgdG9cbiAgICovXG4gIGRyYXdCdWZmZXJzKGJ1ZmZlcnM6IFJlbmRlckJ1ZmZlclRhcmdldEVudW1bXSkge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsIGFzIFdlYkdMMlJlbmRlcmluZ0NvbnRleHQ7XG4gICAgaWYgKGJ1ZmZlcnMubGVuZ3RoID09PSAwKSB7XG4gICAgICBnbC5kcmF3QnVmZmVycyhbZ2wuTk9ORV0pO1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCBidWZmZXIgPSBidWZmZXJzWzBdLndlYkdMQ29uc3RhbnRWYWx1ZSgpO1xuICAgIGdsLmRyYXdCdWZmZXJzKFxuICAgICAgYnVmZmVycy5tYXAoYnVmID0+IHtcbiAgICAgICAgcmV0dXJuIGJ1Zi53ZWJHTENvbnN0YW50VmFsdWUoKTtcbiAgICAgIH0pXG4gICAgKTtcblxuICAgIGlmIChidWZmZXIgPT09IGdsLk5PTkUgfHwgYnVmZmVycy5sZW5ndGggPT09IDApIHtcbiAgICAgIGdsLmNvbG9yTWFzayhmYWxzZSwgZmFsc2UsIGZhbHNlLCBmYWxzZSk7XG4gICAgfSBlbHNlIHtcbiAgICAgIGdsLmNvbG9yTWFzayh0cnVlLCB0cnVlLCB0cnVlLCB0cnVlKTtcbiAgICB9XG4gIH1cblxuICAvKiogQmluZHMgYSAyRCB0ZXh0dXJlIHRvIGEgc3BlY2lmaWMgdGV4dHVyZSB1bml0LiAqL1xuICBiaW5kVGV4dHVyZTJEKGFjdGl2ZVRleHR1cmVJbmRleDogSW5kZXgsIHRleHR1cmU6IFdlYkdMVGV4dHVyZSkge1xuICAgIHRoaXMuX190ZXh0dXJlVW5pdHMuYmluZFRleHR1cmUyRChhY3RpdmVUZXh0dXJlSW5kZXgsIHRleHR1cmUpO1xuICB9XG5cbiAgLyoqIEJpbmRzIGEgMkQgYXJyYXkgdGV4dHVyZSB0byBhIHNwZWNpZmljIHRleHR1cmUgdW5pdC4gKi9cbiAgYmluZFRleHR1cmUyREFycmF5KGFjdGl2ZVRleHR1cmVJbmRleDogSW5kZXgsIHRleHR1cmU6IFdlYkdMVGV4dHVyZSkge1xuICAgIHRoaXMuX190ZXh0dXJlVW5pdHMuYmluZFRleHR1cmUyREFycmF5KGFjdGl2ZVRleHR1cmVJbmRleCwgdGV4dHVyZSk7XG4gIH1cblxuICAvKiogQmluZHMgYSBzYW1wbGVyIG9iamVjdCB0byBhIHNwZWNpZmljIHRleHR1cmUgdW5pdC4gKi9cbiAgYmluZFRleHR1cmVTYW1wbGVyKGFjdGl2ZVRleHR1cmVJbmRleDogSW5kZXgsIHNhbXBsZXI6IFdlYkdMU2FtcGxlcikge1xuICAgIHRoaXMuX190ZXh0dXJlVW5pdHMuYmluZFRleHR1cmVTYW1wbGVyKGFjdGl2ZVRleHR1cmVJbmRleCwgc2FtcGxlcik7XG4gIH1cblxuICAvKiogQmluZHMgYSBjdWJlIG1hcCB0ZXh0dXJlIHRvIGEgc3BlY2lmaWMgdGV4dHVyZSB1bml0LiAqL1xuICBiaW5kVGV4dHVyZUN1YmUoYWN0aXZlVGV4dHVyZUluZGV4OiBJbmRleCwgdGV4dHVyZTogV2ViR0xUZXh0dXJlKSB7XG4gICAgdGhpcy5fX3RleHR1cmVVbml0cy5iaW5kVGV4dHVyZUN1YmUoYWN0aXZlVGV4dHVyZUluZGV4LCB0ZXh0dXJlKTtcbiAgfVxuXG4gIC8qKiBVbmJpbmRzIGEgMkQgdGV4dHVyZSBmcm9tIGEgc3BlY2lmaWMgdGV4dHVyZSB1bml0LiAqL1xuICB1bmJpbmRUZXh0dXJlMkQoYWN0aXZlVGV4dHVyZUluZGV4OiBJbmRleCkge1xuICAgIHRoaXMuX190ZXh0dXJlVW5pdHMudW5iaW5kVGV4dHVyZTJEKGFjdGl2ZVRleHR1cmVJbmRleCk7XG4gIH1cblxuICAvKiogVW5iaW5kcyBhIDJEIGFycmF5IHRleHR1cmUgZnJvbSBhIHNwZWNpZmljIHRleHR1cmUgdW5pdC4gKi9cbiAgdW5iaW5kVGV4dHVyZTJEQXJyYXkoYWN0aXZlVGV4dHVyZUluZGV4OiBJbmRleCkge1xuICAgIHRoaXMuX190ZXh0dXJlVW5pdHMudW5iaW5kVGV4dHVyZTJEQXJyYXkoYWN0aXZlVGV4dHVyZUluZGV4KTtcbiAgfVxuXG4gIC8qKiBVbmJpbmRzIGEgY3ViZSBtYXAgdGV4dHVyZSBmcm9tIGEgc3BlY2lmaWMgdGV4dHVyZSB1bml0LiAqL1xuICB1bmJpbmRUZXh0dXJlQ3ViZShhY3RpdmVUZXh0dXJlSW5kZXg6IEluZGV4KSB7XG4gICAgdGhpcy5fX3RleHR1cmVVbml0cy51bmJpbmRUZXh0dXJlQ3ViZShhY3RpdmVUZXh0dXJlSW5kZXgpO1xuICB9XG5cbiAgLyoqIFVuYmluZHMgYWxsIGN1cnJlbnRseSBib3VuZCB0ZXh0dXJlcyBmcm9tIGFsbCB0ZXh0dXJlIHVuaXRzLiAqL1xuICB1bmJpbmRUZXh0dXJlcygpIHtcbiAgICB0aGlzLl9fdGV4dHVyZVVuaXRzLnVuYmluZFRleHR1cmVzKCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBhIFdlYkdMIGV4dGVuc2lvbiBhbmQgY2FjaGVzIGl0IGZvciBmdXR1cmUgdXNlLlxuICAgKiBAcGFyYW0gY29uZmlnIC0gVGhlIGNvbmZpZ3VyYXRpb24gZm9yIHRoZSBXZWJHTCBjb250ZXh0XG4gICAqIEBwYXJhbSBleHRlbnNpb24gLSBUaGUgZXh0ZW5zaW9uIHRvIHJldHJpZXZlXG4gICAqIEByZXR1cm5zIFRoZSBleHRlbnNpb24gb2JqZWN0IG9yIG51bGwgaWYgbm90IGF2YWlsYWJsZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldEV4dGVuc2lvbihjb25maWc6IENvbmZpZywgZXh0ZW5zaW9uOiBXZWJHTEV4dGVuc2lvbkVudW0pIHtcbiAgICBjb25zdCBnbDogYW55ID0gdGhpcy5fX2dsO1xuXG4gICAgaWYgKCF0aGlzLl9fZXh0ZW5zaW9ucy5oYXMoZXh0ZW5zaW9uKSkge1xuICAgICAgY29uc3QgZXh0T2JqID0gZ2wuZ2V0RXh0ZW5zaW9uKGV4dGVuc2lvbi50b1N0cmluZygpKTtcbiAgICAgIGlmIChleHRPYmogPT0gbnVsbCAmJiBjb25maWcuY2dBcGlEZWJ1Z0NvbnNvbGVPdXRwdXQpIHtcbiAgICAgICAgY29uc3QgdGV4dCA9IGAke2V4dGVuc2lvbi50b1N0cmluZygpfSBOb3QgQXZhaWxhYmxlIGluIHRoaXMgZW52aXJvbm1lbnRgO1xuICAgICAgICBMb2dnZXIuZGVmYXVsdC5pbmZvKHRleHQpO1xuICAgICAgfVxuICAgICAgdGhpcy5fX2V4dGVuc2lvbnMuc2V0KGV4dGVuc2lvbiwgZXh0T2JqKTtcbiAgICAgIHJldHVybiBleHRPYmo7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fZXh0ZW5zaW9ucy5nZXQoZXh0ZW5zaW9uKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIGEgY29tcHJlc3NlZCB0ZXh0dXJlIGV4dGVuc2lvbiB3aXRoIHZlbmRvciBwcmVmaXggc3VwcG9ydC5cbiAgICogQHBhcmFtIGV4dGVuc2lvbiAtIFRoZSBjb21wcmVzc2VkIHRleHR1cmUgZXh0ZW5zaW9uIHRvIHJldHJpZXZlXG4gICAqIEByZXR1cm5zIFRoZSBleHRlbnNpb24gb2JqZWN0IG9yIG51bGwgaWYgbm90IGF2YWlsYWJsZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldENvbXByZXNzZWRUZXh0dXJlRXh0ZW5zaW9uKGNvbmZpZzogQ29uZmlnLCBleHRlbnNpb246IFdlYkdMRXh0ZW5zaW9uRW51bSkge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsIGFzIFdlYkdMUmVuZGVyaW5nQ29udGV4dCB8IFdlYkdMMlJlbmRlcmluZ0NvbnRleHQ7XG5cbiAgICBpZiAoIXRoaXMuX19leHRlbnNpb25zLmhhcyhleHRlbnNpb24pKSB7XG4gICAgICBjb25zdCBleHRlbnNpb25OYW1lID0gZXh0ZW5zaW9uLnRvU3RyaW5nKCk7XG4gICAgICBjb25zdCBleHRPYmogPVxuICAgICAgICBnbC5nZXRFeHRlbnNpb24oZXh0ZW5zaW9uTmFtZSkgPz9cbiAgICAgICAgZ2wuZ2V0RXh0ZW5zaW9uKGBNT1pfJHtleHRlbnNpb25OYW1lfWApID8/XG4gICAgICAgIGdsLmdldEV4dGVuc2lvbihgV0VCS0lUXyR7ZXh0ZW5zaW9uTmFtZX1gKTtcblxuICAgICAgaWYgKGV4dE9iaiA9PSBudWxsICYmIGNvbmZpZy5jZ0FwaURlYnVnQ29uc29sZU91dHB1dCkge1xuICAgICAgICBjb25zdCB0ZXh0ID0gYCR7ZXh0ZW5zaW9uLnRvU3RyaW5nKCl9IE5vdCBBdmFpbGFibGUgaW4gdGhpcyBlbnZpcm9ubWVudGA7XG4gICAgICAgIExvZ2dlci5kZWZhdWx0LmluZm8odGV4dCk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICB0aGlzLl9fZXh0ZW5zaW9ucy5zZXQoZXh0ZW5zaW9uLCBleHRPYmopO1xuICAgICAgfVxuICAgICAgcmV0dXJuIGV4dE9iajtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX19leHRlbnNpb25zLmdldChleHRlbnNpb24pO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIHZpZXdwb3J0IHdpdGggb3B0aW1pemF0aW9uIHRvIGF2b2lkIHJlZHVuZGFudCBzdGF0ZSBjaGFuZ2VzLlxuICAgKiBAcGFyYW0gbGVmdCAtIExlZnQgY29vcmRpbmF0ZSBvZiB0aGUgdmlld3BvcnRcbiAgICogQHBhcmFtIHRvcCAtIFRvcCBjb29yZGluYXRlIG9mIHRoZSB2aWV3cG9ydFxuICAgKiBAcGFyYW0gd2lkdGggLSBXaWR0aCBvZiB0aGUgdmlld3BvcnRcbiAgICogQHBhcmFtIGhlaWdodCAtIEhlaWdodCBvZiB0aGUgdmlld3BvcnRcbiAgICovXG4gIHNldFZpZXdwb3J0KGxlZnQ6IG51bWJlciwgdG9wOiBudW1iZXIsIHdpZHRoOiBudW1iZXIsIGhlaWdodDogbnVtYmVyKTogdm9pZCB7XG4gICAgY29uc3QgZ2w6IGFueSA9IHRoaXMuX19nbDtcbiAgICBpZiAoXG4gICAgICB0aGlzLl9fdmlld3BvcnRfd2lkdGggIT09IHdpZHRoIHx8XG4gICAgICB0aGlzLl9fdmlld3BvcnRfaGVpZ2h0ICE9PSBoZWlnaHQgfHxcbiAgICAgIHRoaXMuX192aWV3cG9ydF9sZWZ0ICE9PSBsZWZ0IHx8XG4gICAgICB0aGlzLl9fdmlld3BvcnRfdG9wICE9PSB0b3BcbiAgICApIHtcbiAgICAgIGdsLnZpZXdwb3J0KGxlZnQsIHRvcCwgd2lkdGgsIGhlaWdodCk7XG4gICAgICB0aGlzLl9fdmlld3BvcnRfbGVmdCA9IGxlZnQ7XG4gICAgICB0aGlzLl9fdmlld3BvcnRfdG9wID0gdG9wO1xuICAgICAgdGhpcy5fX3ZpZXdwb3J0X3dpZHRoID0gd2lkdGg7XG4gICAgICB0aGlzLl9fdmlld3BvcnRfaGVpZ2h0ID0gaGVpZ2h0O1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSB2aWV3cG9ydCB1c2luZyBhIFZlY3RvcjQgd2l0aCBvcHRpbWl6YXRpb24gdG8gYXZvaWQgcmVkdW5kYW50IHN0YXRlIGNoYW5nZXMuXG4gICAqIEBwYXJhbSB2aWV3cG9ydCAtIFZlY3RvcjQgY29udGFpbmluZyBsZWZ0LCB0b3AsIHdpZHRoLCBhbmQgaGVpZ2h0XG4gICAqL1xuICBzZXRWaWV3cG9ydEFzVmVjdG9yNCh2aWV3cG9ydDogVmVjdG9yNCk6IHZvaWQge1xuICAgIGNvbnN0IGdsOiBhbnkgPSB0aGlzLl9fZ2w7XG4gICAgaWYgKFxuICAgICAgdGhpcy5fX3ZpZXdwb3J0X3dpZHRoICE9PSB2aWV3cG9ydC56IHx8XG4gICAgICB0aGlzLl9fdmlld3BvcnRfaGVpZ2h0ICE9PSB2aWV3cG9ydC53IHx8XG4gICAgICB0aGlzLl9fdmlld3BvcnRfbGVmdCAhPT0gdmlld3BvcnQueCB8fFxuICAgICAgdGhpcy5fX3ZpZXdwb3J0X3RvcCAhPT0gdmlld3BvcnQueVxuICAgICkge1xuICAgICAgZ2wudmlld3BvcnQodmlld3BvcnQueCwgdmlld3BvcnQueSwgdmlld3BvcnQueiwgdmlld3BvcnQudyk7XG4gICAgICB0aGlzLl9fdmlld3BvcnRfbGVmdCA9IHZpZXdwb3J0Lng7XG4gICAgICB0aGlzLl9fdmlld3BvcnRfdG9wID0gdmlld3BvcnQueTtcbiAgICAgIHRoaXMuX192aWV3cG9ydF93aWR0aCA9IHZpZXdwb3J0Lno7XG4gICAgICB0aGlzLl9fdmlld3BvcnRfaGVpZ2h0ID0gdmlld3BvcnQudztcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUmV0cmlldmVzIGFuZCBjYWNoZXMgdW5pZm9ybSBidWZmZXIgaW5mb3JtYXRpb24gZm9yIFdlYkdMMi5cbiAgICogVGhpcyBpbmNsdWRlcyBhbGlnbm1lbnQgcmVxdWlyZW1lbnRzIGFuZCBzaXplIGxpbWl0cy5cbiAgICovXG4gIHByaXZhdGUgX19nZXRVbmlmb3JtQnVmZmVySW5mbygpIHtcbiAgICBpZiAoIXRoaXMuaXNXZWJHTDIpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCBnbDogYW55ID0gdGhpcy5fX2dsO1xuICAgIGNvbnN0IG9mZnNldEFsaWdubWVudCA9IGdsLmdldFBhcmFtZXRlcihnbC5VTklGT1JNX0JVRkZFUl9PRkZTRVRfQUxJR05NRU5UKSBhcyBudW1iZXI7XG4gICAgY29uc3QgbWF4QmxvY2tTaXplID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLk1BWF9VTklGT1JNX0JMT0NLX1NJWkUpIGFzIG51bWJlcjtcbiAgICB0aGlzLl9fbWF4VmVydGV4VW5pZm9ybUJsb2NrcyA9IGdsLmdldFBhcmFtZXRlcihnbC5NQVhfVkVSVEVYX1VOSUZPUk1fQkxPQ0tTKSBhcyBudW1iZXI7XG4gICAgdGhpcy5fX21heEZyYWdtZW50VW5pZm9ybUJsb2NrcyA9IGdsLmdldFBhcmFtZXRlcihnbC5NQVhfRlJBR01FTlRfVU5JRk9STV9CTE9DS1MpIGFzIG51bWJlcjtcbiAgICB0aGlzLl9fbWF4Q29udmVudGlvblVuaWZvcm1CbG9ja3MgPSBNYXRoLm1pbih0aGlzLl9fbWF4VmVydGV4VW5pZm9ybUJsb2NrcywgdGhpcy5fX21heEZyYWdtZW50VW5pZm9ybUJsb2Nrcyk7XG4gICAgdGhpcy5fX2FsaWduZWRNYXhVbmlmb3JtQmxvY2tTaXplID0gbWF4QmxvY2tTaXplIC0gKG1heEJsb2NrU2l6ZSAlIG9mZnNldEFsaWdubWVudCk7XG4gICAgdGhpcy5fX3VuaWZvcm1CdWZmZXJPZmZzZXRBbGlnbm1lbnQgPSBvZmZzZXRBbGlnbm1lbnQ7XG4gICAgdGhpcy5fX21heFVuaWZvcm1CbG9ja1NpemUgPSBtYXhCbG9ja1NpemU7XG4gIH1cblxuICAvKipcbiAgICogUmV0cmlldmVzIGFuZCBjYWNoZXMgdGhlIG1heGltdW0gbnVtYmVyIG9mIHVuaWZvcm0gdmVjdG9ycyBmb3IgdmVydGV4IGFuZCBmcmFnbWVudCBzaGFkZXJzLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldE1heFVuaWZvcm1WZWN0b3JzKCkge1xuICAgIGNvbnN0IGdsID0gdGhpcy5nZXRSYXdDb250ZXh0KCk7XG4gICAgdGhpcy5fX21heFZlcnRleFVuaWZvcm1WZWN0b3JzID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLk1BWF9WRVJURVhfVU5JRk9STV9WRUNUT1JTKSBhcyBudW1iZXI7XG4gICAgdGhpcy5fX21heFZlcnRleFVuaWZvcm1WZWN0b3JzID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLk1BWF9WRVJURVhfVU5JRk9STV9WRUNUT1JTKSBhcyBudW1iZXI7XG4gIH1cblxuICAvKipcbiAgICogUmV0cmlldmVzIGFuZCBjYWNoZXMgdGhlIG1heGltdW0gdGV4dHVyZSBzaXplLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldE1heFRleHR1cmVTaXplKCkge1xuICAgIGNvbnN0IGdsID0gdGhpcy5nZXRSYXdDb250ZXh0KCk7XG4gICAgdGhpcy5fX21heFRleHR1cmVTaXplID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLk1BWF9URVhUVVJFX1NJWkUpIGFzIG51bWJlcjtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBtYXhpbXVtIHRleHR1cmUgc2l6ZS5cbiAgICogQHJldHVybnMgVGhlIG1heGltdW0gdGV4dHVyZSBzaXplXG4gICAqL1xuICBnZXRNYXhUZXh0dXJlU2l6ZSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX21heFRleHR1cmVTaXplO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIG1heGltdW0gbnVtYmVyIG9mIHVuaWZvcm0gYmxvY2tzIHRoYXQgY2FuIGJlIHVzZWQgaW4gYm90aCB2ZXJ0ZXggYW5kIGZyYWdtZW50IHNoYWRlcnMuXG4gICAqIEByZXR1cm5zIFRoZSBtaW5pbXVtIG9mIHZlcnRleCBhbmQgZnJhZ21lbnQgc2hhZGVyIHVuaWZvcm0gYmxvY2sgbGltaXRzXG4gICAqL1xuICBnZXRNYXhDb252ZW50aW9uVW5pZm9ybUJsb2NrcygpIHtcbiAgICByZXR1cm4gdGhpcy5fX21heENvbnZlbnRpb25Vbmlmb3JtQmxvY2tzO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIG1heGltdW0gdW5pZm9ybSBibG9jayBzaXplIGFsaWduZWQgdG8gdGhlIHJlcXVpcmVkIG9mZnNldCBhbGlnbm1lbnQuXG4gICAqIEByZXR1cm5zIFRoZSBhbGlnbmVkIG1heGltdW0gdW5pZm9ybSBibG9jayBzaXplIGluIGJ5dGVzXG4gICAqL1xuICBnZXRBbGlnbmVkTWF4VW5pZm9ybUJsb2NrU2l6ZSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX2FsaWduZWRNYXhVbmlmb3JtQmxvY2tTaXplO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIG1heGltdW0gbnVtYmVyIG9mIHVuaWZvcm0gdmVjdG9ycyBhdmFpbGFibGUgaW4gdmVydGV4IHNoYWRlcnMuXG4gICAqIEByZXR1cm5zIFRoZSBtYXhpbXVtIHZlcnRleCB1bmlmb3JtIHZlY3RvcnNcbiAgICovXG4gIGdldE1heFZlcnRleFVuaWZvcm1WZWN0b3JzKCkge1xuICAgIHJldHVybiB0aGlzLl9fbWF4VmVydGV4VW5pZm9ybVZlY3RvcnM7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgbWF4aW11bSBudW1iZXIgb2YgdW5pZm9ybSB2ZWN0b3JzIGF2YWlsYWJsZSBpbiBmcmFnbWVudCBzaGFkZXJzLlxuICAgKiBAcmV0dXJucyBUaGUgbWF4aW11bSBmcmFnbWVudCB1bmlmb3JtIHZlY3RvcnNcbiAgICovXG4gIGdldE1heEZyYWdtZW50VW5pZm9ybVZlY3RvcnMoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19tYXhGcmFnbWVudFVuaWZvcm1WZWN0b3JzO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgV2ViR0wgbWVtb3J5IHVzYWdlIGluZm9ybWF0aW9uIGlmIHRoZSBHTUFOX1dFQkdMX01FTU9SWSBleHRlbnNpb24gaXMgYXZhaWxhYmxlLlxuICAgKiBAcmV0dXJucyBNZW1vcnkgaW5mb3JtYXRpb24gb2JqZWN0IG9yIHVuZGVmaW5lZCBpZiBleHRlbnNpb24gaXMgbm90IGF2YWlsYWJsZVxuICAgKi9cbiAgZ2V0V2ViR0xNZW1vcnlJbmZvKCkge1xuICAgIGlmICh0aGlzLndlYmdsMkV4dEdtYW5XTSkge1xuICAgICAgY29uc3QgcmVzdWx0ID0gdGhpcy53ZWJnbDJFeHRHbWFuV00uZ2V0TWVtb3J5SW5mbygpO1xuICAgICAgcmV0dXJuIHJlc3VsdDtcbiAgICB9XG5cbiAgICByZXR1cm4gdW5kZWZpbmVkO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiBtdWx0aXZpZXcgcmVuZGVyaW5nIGlzIHN1cHBvcnRlZCBhbmQgZW5hYmxlZC5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiBtdWx0aXZpZXcgaXMgYXZhaWxhYmxlIGFuZCBlbmFibGVkIGZvciBXZWJWUlxuICAgKi9cbiAgaXNNdWx0aXZpZXcoY29uZmlnOiBDb25maWcpIHtcbiAgICByZXR1cm4gdGhpcy5fX2lzX211bHRpdmlldyAmJiBjb25maWcubXVsdGlWaWV3Rm9yV2ViVlI7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFFQSxTQUFTLGVBQWU7QUFDeEIsU0FBUyxjQUFjO0FBRXZCLFNBQVMsc0JBQStDO0FBQ3hELFNBQVMsNkJBQTZCO0FBRXRDLElBQU0sZUFBZTtBQWtEZCxJQUFNLHNCQUFOLE1BQTBCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUE2RS9CLFlBQVksUUFBZ0IsSUFBNEIsUUFBMkI7QUEzRW5GLFNBQUFBLEtBQWlCO0FBQ2pCLFNBQU8sUUFBYztBQUNyQixTQUFPLFNBQWU7QUF5Q3RCLFNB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RUFDaEY7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQUtRVyxLQUFzQjtBQUM1QixVQUFNLEtBQUssS0FBSyxjQUFjO0FBQzlCLFNBQUtULEtBQW1CLEdBQUcsYUFBYSxHQUFHLGdCQUFnQjtBQUFBLEVBQzdEO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLG9CQUFvQjtBQUNsQixXQUFPLEtBQUtBO0FBQUEsRUFDZDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxnQ0FBZ0M7QUFDOUIsV0FBTyxLQUFLTDtBQUFBLEVBQ2Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsZ0NBQWdDO0FBQzlCLFdBQU8sS0FBS0g7QUFBQSxFQUNkO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLDZCQUE2QjtBQUMzQixXQUFPLEtBQUtNO0FBQUEsRUFDZDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSwrQkFBK0I7QUFDN0IsV0FBTyxLQUFLQztBQUFBLEVBQ2Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEscUJBQXFCO0FBQ25CLFFBQUksS0FBSyxpQkFBaUI7QUFDeEIsWUFBTSxTQUFTLEtBQUssZ0JBQWdCLGNBQWM7QUFDbEQsYUFBTztBQUFBLElBQ1Q7QUFFQSxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxZQUFZLFFBQWdCO0FBQzFCLFdBQU8sS0FBS0ssTUFBa0IsT0FBTztBQUFBLEVBQ3ZDO0FBQ0Y7IiwKICAibmFtZXMiOiBbIl9fd2ViZ2xWZXJzaW9uIiwgIl9fdmlld3BvcnRfbGVmdCIsICJfX3ZpZXdwb3J0X3RvcCIsICJfX3ZpZXdwb3J0X3dpZHRoIiwgIl9fdmlld3BvcnRfaGVpZ2h0IiwgIl9fZGVmYXVsdF92aWV3cG9ydF9sZWZ0IiwgIl9fZGVmYXVsdF92aWV3cG9ydF90b3AiLCAiX19kZWZhdWx0X3ZpZXdwb3J0X3dpZHRoIiwgIl9fZGVmYXVsdF92aWV3cG9ydF9oZWlnaHQiLCAiX19hbGlnbmVkTWF4VW5pZm9ybUJsb2NrU2l6ZSIsICJfX21heFZlcnRleFVuaWZvcm1CbG9ja3MiLCAiX19tYXhGcmFnbWVudFVuaWZvcm1CbG9ja3MiLCAiX19tYXhDb252ZW50aW9uVW5pZm9ybUJsb2NrcyIsICJfX3VuaWZvcm1CdWZmZXJPZmZzZXRBbGlnbm1lbnQiLCAiX19tYXhVbmlmb3JtQmxvY2tTaXplIiwgIl9fbWF4VmVydGV4VW5pZm9ybVZlY3RvcnMiLCAiX19tYXhGcmFnbWVudFVuaWZvcm1WZWN0b3JzIiwgIl9fbWF4VGV4dHVyZVNpemUiLCAiX19leHRlbnNpb25zIiwgIl9fZ2wiLCAiX190ZXh0dXJlVW5pdHMiLCAiX19pc19tdWx0aXZpZXciLCAiX19nZXRFeHRlbnNpb24iLCAiX19nZXRDb21wcmVzc2VkVGV4dHVyZUV4dGVuc2lvbiIsICJfX2dldFVuaWZvcm1CdWZmZXJJbmZvIiwgIl9fZ2V0TWF4VW5pZm9ybVZlY3RvcnMiLCAiX19nZXRNYXhUZXh0dXJlU2l6ZSJdCn0K
