// src/webgl/context/WebGLContextWrapper.ts
import { Vector4 } from "../../foundation/math/Vector4.js";
import { Logger } from "../../foundation/misc/Logger.js";
import { WebGLTextureUnitState } from "../buffers/WebGLTextureUnitState.js";
import { WebGLExtension } from "./WebGLExtension.js";
var INVALID_SIZE = -1;
var WebGLContextWrapper = class {
  /**
   * Creates a new WebGLContextWrapper instance.
   * @param config - The configuration for the WebGL context
   * @param gl - The WebGL2 rendering context to wrap
   * @param canvas - The HTML canvas element associated with the context
   */
  constructor(config, gl, canvas) {
    this.aE = 1;
    this.width = 0;
    this.height = 0;
    this.YD = 0;
    this.ZD = 0;
    this.VD = 0;
    this.WD = 0;
    this.iE = 0;
    this.jE = 0;
    this.bE = 0;
    this.cE = 0;
    this.dE = INVALID_SIZE;
    this.eE = INVALID_SIZE;
    this.fE = INVALID_SIZE;
    this.gE = INVALID_SIZE;
    this.kE = INVALID_SIZE;
    this.lE = INVALID_SIZE;
    this._D = INVALID_SIZE;
    this.mE = INVALID_SIZE;
    this.hE = INVALID_SIZE;
    this._isWebXRMode = false;
    /**
     * Cached results of getExtension / vendor-prefixed getExtension.
     * Values are WebGL extension API objects (distinct from WebGLResource: buffers, textures, programs, etc.).
     */
    this.XD = /* @__PURE__ */ new Map();
    this.HD = gl;
    this.TD = new WebGLTextureUnitState({ getContext: () => this.HD });
    this.width = canvas.width;
    this.height = canvas.height;
    this.canvas = canvas;
    this.VD = this.bE = this.width;
    this.WD = this.cE = this.height;
    this.$D = true;
    if (this.HD.constructor.name === "WebGL2RenderingContext") {
      this.aE = 2;
      this.webgl2ExtTFL = this.SD(config, WebGLExtension.TextureFloatLinear);
      this.webgl2ExtTHFL = this.SD(config, WebGLExtension.TextureHalfFloatLinear);
      this.webgl2ExtTFA = this.SD(config, WebGLExtension.TextureFilterAnisotropic);
      this.webgl2ExtCBF = this.SD(config, WebGLExtension.ColorBufferFloatWebGL2);
      this.webgl2ExtCBHF = this.SD(config, WebGLExtension.ColorBufferHalfFloatWebGL2);
      this.webgl2ExtCTAstc = this.UD(config, WebGLExtension.CompressedTextureAstc);
      this.webgl2ExtCTS3tc = this.UD(config, WebGLExtension.CompressedTextureS3tc);
      this.webgl2ExtCTS3tcSrgb = this.UD(config, WebGLExtension.CompressedTextureS3tcSrgb);
      this.webgl2ExtCTPvrtc = this.UD(config, WebGLExtension.CompressedTexturePvrtc);
      this.webgl2ExtCTAtc = this.UD(config, WebGLExtension.CompressedTextureAtc);
      this.webgl2ExtCTEtc = this.UD(config, WebGLExtension.CompressedTextureEtc);
      this.webgl2ExtCTEtc1 = this.UD(config, WebGLExtension.CompressedTextureEtc1);
      this.webgl2ExtCTBptc = this.UD(config, WebGLExtension.CompressedTextureBptc);
      this.webgl2ExtMLTVIEW = this.SD(config, WebGLExtension.OculusMultiview);
      if (this.webgl2ExtMLTVIEW) {
        this.webgl2ExtMLTVIEW.is_multisample = true;
      } else {
        this.webgl2ExtMLTVIEW = this.SD(config, WebGLExtension.OvrMultiview2);
        if (this.webgl2ExtMLTVIEW) {
          this.webgl2ExtMLTVIEW.is_multisample = false;
        } else {
          if (config.cgApiDebugConsoleOutput) {
            Logger.default.info("OCULUS_multiview and OVR_multiview2 extensions are not supported");
          }
          this.$D = false;
        }
      }
      this.webgl2ExtClipCtrl = this.SD(config, WebGLExtension.ClipControl);
      this.webgl2ExtMD = this.SD(config, WebGLExtension.MultiDraw);
      if (config.cgApiDebugConsoleOutput) {
        this.webgl2ExtGmanWM = this.SD(config, WebGLExtension.GMAN_WEBGL_MEMORY);
      }
    }
    this.nE();
    this.oE();
    this.pE();
  }
  /**
   * Gets the raw WebGL rendering context.
   * @returns The underlying WebGL context (WebGL1 or WebGL2)
   */
  getRawContext() {
    return this.HD;
  }
  /**
   * Gets the raw WebGL context cast as WebGL1.
   * @returns The underlying WebGL context as WebGL1 type
   */
  getRawContextAsWebGL1() {
    return this.HD;
  }
  /**
   * Gets the raw WebGL context cast as WebGL2.
   * @returns The underlying WebGL context as WebGL2 type
   */
  getRawContextAsWebGL2() {
    return this.HD;
  }
  /**
   * Gets the current viewport settings.
   * @returns A Vector4 containing viewport left, top, width, and height
   */
  get viewport() {
    return Vector4.fromCopyArray([
      this.YD,
      this.ZD,
      this.VD,
      this.WD
    ]);
  }
  /**
   * Gets the default viewport settings.
   * @returns A Vector4 containing default viewport left, top, width, and height
   */
  get defaultViewport() {
    return Vector4.fromCopyArray([
      this.iE,
      this.jE,
      this.bE,
      this.cE
    ]);
  }
  /**
   * Checks if a WebGL1 extension is supported.
   * @param webGLExtension - The WebGL extension to check
   * @returns True if the extension is supported, false otherwise
   */
  isSupportWebGL1Extension(config, webGLExtension) {
    if (this.SD(config, webGLExtension)) {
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
    if (this.aE === 2) {
      return true;
    }
    return false;
  }
  /**
   * Creates a new vertex array object.
   * @returns A new WebGL vertex array object
   */
  createVertexArray() {
    return this.HD.createVertexArray();
  }
  /**
   * Deletes a vertex array object.
   * @param vertexArray - The vertex array object to delete
   */
  deleteVertexArray(vertexArray) {
    this.HD.deleteVertexArray(vertexArray);
  }
  /**
   * Binds a vertex array object.
   * @param vao - The vertex array object to bind, or null to unbind
   */
  bindVertexArray(vao) {
    this.HD.bindVertexArray(vao);
  }
  /**
   * Sets the divisor for instanced rendering for a vertex attribute.
   * @param index - The index of the vertex attribute
   * @param divisor - The divisor value (0 for per-vertex, 1+ for per-instance)
   */
  vertexAttribDivisor(index, divisor) {
    this.HD.vertexAttribDivisor(index, divisor);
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
    this.HD.drawElementsInstanced(primitiveMode, indexCount, type, offset, instanceCount);
  }
  /**
   * Draws arrays with instancing support.
   * @param primitiveMode - The primitive mode (GL_TRIANGLES, etc.)
   * @param first - The starting index in the enabled arrays
   * @param count - The number of vertices to draw
   * @param instanceCount - The number of instances to draw
   */
  drawArraysInstanced(primitiveMode, first, count, instanceCount) {
    this.HD.drawArraysInstanced(primitiveMode, first, count, instanceCount);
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
      this.HD.drawElementsInstanced(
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
      this.HD.drawArraysInstanced(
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
    const gl = this.HD;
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
    this.TD.bindTexture2D(activeTextureIndex, texture);
  }
  /** Binds a 2D array texture to a specific texture unit. */
  bindTexture2DArray(activeTextureIndex, texture) {
    this.TD.bindTexture2DArray(activeTextureIndex, texture);
  }
  /** Binds a sampler object to a specific texture unit. */
  bindTextureSampler(activeTextureIndex, sampler) {
    this.TD.bindTextureSampler(activeTextureIndex, sampler);
  }
  /** Binds a cube map texture to a specific texture unit. */
  bindTextureCube(activeTextureIndex, texture) {
    this.TD.bindTextureCube(activeTextureIndex, texture);
  }
  /** Unbinds a 2D texture from a specific texture unit. */
  unbindTexture2D(activeTextureIndex) {
    this.TD.unbindTexture2D(activeTextureIndex);
  }
  /** Unbinds a 2D array texture from a specific texture unit. */
  unbindTexture2DArray(activeTextureIndex) {
    this.TD.unbindTexture2DArray(activeTextureIndex);
  }
  /** Unbinds a cube map texture from a specific texture unit. */
  unbindTextureCube(activeTextureIndex) {
    this.TD.unbindTextureCube(activeTextureIndex);
  }
  /** Unbinds all currently bound textures from all texture units. */
  unbindTextures() {
    this.TD.unbindTextures();
  }
  /**
   * Gets a WebGL extension and caches it for future use.
   * @param config - The configuration for the WebGL context
   * @param extension - The extension to retrieve
   * @returns The extension object or null if not available
   */
  SD(config, extension) {
    const gl = this.HD;
    if (!this.XD.has(extension)) {
      const extObj = gl.getExtension(extension.toString());
      if (extObj == null && config.cgApiDebugConsoleOutput) {
        const text = `${extension.toString()} Not Available in this environment`;
        Logger.default.info(text);
      }
      this.XD.set(extension, extObj);
      return extObj;
    }
    return this.XD.get(extension);
  }
  /**
   * Gets a compressed texture extension with vendor prefix support.
   * @param extension - The compressed texture extension to retrieve
   * @returns The extension object or null if not available
   */
  UD(config, extension) {
    var _a, _b;
    const gl = this.HD;
    if (!this.XD.has(extension)) {
      const extensionName = extension.toString();
      const extObj = (_b = (_a = gl.getExtension(extensionName)) != null ? _a : gl.getExtension(`MOZ_${extensionName}`)) != null ? _b : gl.getExtension(`WEBKIT_${extensionName}`);
      if (extObj == null && config.cgApiDebugConsoleOutput) {
        const text = `${extension.toString()} Not Available in this environment`;
        Logger.default.info(text);
      } else {
        this.XD.set(extension, extObj);
      }
      return extObj;
    }
    return this.XD.get(extension);
  }
  /**
   * Sets the viewport with optimization to avoid redundant state changes.
   * @param left - Left coordinate of the viewport
   * @param top - Top coordinate of the viewport
   * @param width - Width of the viewport
   * @param height - Height of the viewport
   */
  setViewport(left, top, width, height) {
    const gl = this.HD;
    if (this.VD !== width || this.WD !== height || this.YD !== left || this.ZD !== top) {
      gl.viewport(left, top, width, height);
      this.YD = left;
      this.ZD = top;
      this.VD = width;
      this.WD = height;
    }
  }
  /**
   * Sets the viewport using a Vector4 with optimization to avoid redundant state changes.
   * @param viewport - Vector4 containing left, top, width, and height
   */
  setViewportAsVector4(viewport) {
    const gl = this.HD;
    if (this.VD !== viewport.z || this.WD !== viewport.w || this.YD !== viewport.x || this.ZD !== viewport.y) {
      gl.viewport(viewport.x, viewport.y, viewport.z, viewport.w);
      this.YD = viewport.x;
      this.ZD = viewport.y;
      this.VD = viewport.z;
      this.WD = viewport.w;
    }
  }
  /**
   * Retrieves and caches uniform buffer information for WebGL2.
   * This includes alignment requirements and size limits.
   */
  nE() {
    if (!this.isWebGL2) {
      return;
    }
    const gl = this.HD;
    const offsetAlignment = gl.getParameter(gl.UNIFORM_BUFFER_OFFSET_ALIGNMENT);
    const maxBlockSize = gl.getParameter(gl.MAX_UNIFORM_BLOCK_SIZE);
    this.eE = gl.getParameter(gl.MAX_VERTEX_UNIFORM_BLOCKS);
    this.fE = gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_BLOCKS);
    this.gE = Math.min(this.eE, this.fE);
    this.dE = maxBlockSize - maxBlockSize % offsetAlignment;
    this.kE = offsetAlignment;
    this.lE = maxBlockSize;
  }
  /**
   * Retrieves and caches the maximum number of uniform vectors for vertex and fragment shaders.
   */
  oE() {
    const gl = this.getRawContext();
    this._D = gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS);
    this._D = gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS);
  }
  /**
   * Retrieves and caches the maximum texture size.
   */
  pE() {
    const gl = this.getRawContext();
    this.hE = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  }
  /**
   * Gets the maximum texture size.
   * @returns The maximum texture size
   */
  getMaxTextureSize() {
    return this.hE;
  }
  /**
   * Gets the maximum number of uniform blocks that can be used in both vertex and fragment shaders.
   * @returns The minimum of vertex and fragment shader uniform block limits
   */
  getMaxConventionUniformBlocks() {
    return this.gE;
  }
  /**
   * Gets the maximum uniform block size aligned to the required offset alignment.
   * @returns The aligned maximum uniform block size in bytes
   */
  getAlignedMaxUniformBlockSize() {
    return this.dE;
  }
  /**
   * Gets the maximum number of uniform vectors available in vertex shaders.
   * @returns The maximum vertex uniform vectors
   */
  getMaxVertexUniformVectors() {
    return this._D;
  }
  /**
   * Gets the maximum number of uniform vectors available in fragment shaders.
   * @returns The maximum fragment uniform vectors
   */
  getMaxFragmentUniformVectors() {
    return this.mE;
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
    return this.$D && config.multiViewForWebVR;
  }
};
export {
  WebGLContextWrapper
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdsL2NvbnRleHQvV2ViR0xDb250ZXh0V3JhcHBlci50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBDb25maWcgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvcmUvQ29uZmlnJztcbmltcG9ydCB0eXBlIHsgUmVuZGVyQnVmZmVyVGFyZ2V0RW51bSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvUmVuZGVyQnVmZmVyVGFyZ2V0JztcbmltcG9ydCB7IFZlY3RvcjQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL21hdGgvVmVjdG9yNCc7XG5pbXBvcnQgeyBMb2dnZXIgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL21pc2MvTG9nZ2VyJztcbmltcG9ydCB0eXBlIHsgSW5kZXgsIFNpemUgfSBmcm9tICcuLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgeyBXZWJHTFRleHR1cmVVbml0U3RhdGUgfSBmcm9tICcuLi9idWZmZXJzL1dlYkdMVGV4dHVyZVVuaXRTdGF0ZSc7XG5pbXBvcnQgeyBXZWJHTEV4dGVuc2lvbiwgdHlwZSBXZWJHTEV4dGVuc2lvbkVudW0gfSBmcm9tICcuL1dlYkdMRXh0ZW5zaW9uJztcblxuY29uc3QgSU5WQUxJRF9TSVpFID0gLTE7XG5cbmludGVyZmFjZSBXRUJHTF9jb21wcmVzc2VkX3RleHR1cmVfZXRjIHtcbiAgcmVhZG9ubHkgQ09NUFJFU1NFRF9SR0JBOF9FVEMyX0VBQzogbnVtYmVyO1xufVxuaW50ZXJmYWNlIFdFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9icHRjIHtcbiAgcmVhZG9ubHkgQ09NUFJFU1NFRF9SR0JBX0JQVENfVU5PUk1fRVhUOiBudW1iZXI7XG59XG5cbi8qKiBQVlJUQyAob2Z0ZW4gZXhwb3NlZCB2aWEgV0VCS0lUXyBwcmVmaXgpOyBub3QgYWx3YXlzIHByZXNlbnQgaW4gVFMgRE9NIGxpYnMgKi9cbmludGVyZmFjZSBXRUJLSVRfV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX3B2cnRjIHtcbiAgcmVhZG9ubHkgQ09NUFJFU1NFRF9SR0JfUFZSVENfNEJQUFYxX0lNRzogbnVtYmVyO1xuICByZWFkb25seSBDT01QUkVTU0VEX1JHQl9QVlJUQ18yQlBQVjFfSU1HOiBudW1iZXI7XG4gIHJlYWRvbmx5IENPTVBSRVNTRURfUkdCQV9QVlJUQ180QlBQVjFfSU1HOiBudW1iZXI7XG4gIHJlYWRvbmx5IENPTVBSRVNTRURfUkdCQV9QVlJUQ18yQlBQVjFfSU1HOiBudW1iZXI7XG59XG5cbi8qKiBBVEMgY29tcHJlc3Npb24gKG1vYmlsZSk7IG5vdCBhbHdheXMgcHJlc2VudCBpbiBUUyBET00gbGlicyAqL1xuaW50ZXJmYWNlIFdFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9hdGMge1xuICByZWFkb25seSBDT01QUkVTU0VEX1JHQl9BVENfV0VCR0w6IG51bWJlcjtcbiAgcmVhZG9ubHkgQ09NUFJFU1NFRF9SR0JBX0FUQ19FWFBMSUNJVF9BTFBIQV9XRUJHTDogbnVtYmVyO1xuICByZWFkb25seSBDT01QUkVTU0VEX1JHQkFfQVRDX0lOVEVSUE9MQVRFRF9BTFBIQV9XRUJHTDogbnVtYmVyO1xufVxuXG5pbnRlcmZhY2UgV0VCR0xfbXVsdGl2aWV3IHtcbiAgZnJhbWVidWZmZXJUZXh0dXJlTXVsdGl2aWV3T1ZSKFxuICAgIHRhcmdldDogbnVtYmVyLFxuICAgIGF0dGFjaG1lbnQ6IG51bWJlcixcbiAgICB0ZXh0dXJlOiBXZWJHTFRleHR1cmUsXG4gICAgbGV2ZWw6IG51bWJlcixcbiAgICBiYXNlVmlld0luZGV4OiBudW1iZXIsXG4gICAgbnVtVmlld3M6IG51bWJlclxuICApOiB2b2lkO1xuICBmcmFtZWJ1ZmZlclRleHR1cmVNdWx0aXNhbXBsZU11bHRpdmlld09WUihcbiAgICB0YXJnZXQ6IG51bWJlcixcbiAgICBhdHRhY2htZW50OiBudW1iZXIsXG4gICAgdGV4dHVyZTogV2ViR0xUZXh0dXJlLFxuICAgIGxldmVsOiBudW1iZXIsXG4gICAgc2FtcGxlczogbnVtYmVyLFxuICAgIGJhc2VWaWV3SW5kZXg6IG51bWJlcixcbiAgICBudW1WaWV3czogbnVtYmVyXG4gICk6IHZvaWQ7XG4gIGlzX211bHRpc2FtcGxlOiBib29sZWFuO1xufVxuXG4vKipcbiAqIEEgd3JhcHBlciBjbGFzcyBmb3IgV2ViR0wgY29udGV4dCB0aGF0IHByb3ZpZGVzIGVuaGFuY2VkIGZ1bmN0aW9uYWxpdHkgYW5kIHN0YXRlIG1hbmFnZW1lbnQuXG4gKiBUaGlzIGNsYXNzIGhhbmRsZXMgV2ViR0wgc3RhdGUgb3B0aW1pemF0aW9uLCBleHRlbnNpb24gbWFuYWdlbWVudCwgYW5kIHByb3ZpZGVzIGNvbnZlbmllbmNlIG1ldGhvZHNcbiAqIGZvciBjb21tb24gV2ViR0wgb3BlcmF0aW9ucyB3aGlsZSBtYWludGFpbmluZyBjb21wYXRpYmlsaXR5IHdpdGggYm90aCBXZWJHTDEgYW5kIFdlYkdMMi5cbiAqL1xuZXhwb3J0IGNsYXNzIFdlYkdMQ29udGV4dFdyYXBwZXIge1xuICBfX2dsOiBXZWJHTDJSZW5kZXJpbmdDb250ZXh0O1xuICBfX3dlYmdsVmVyc2lvbiA9IDE7XG4gIHB1YmxpYyB3aWR0aDogU2l6ZSA9IDA7XG4gIHB1YmxpYyBoZWlnaHQ6IFNpemUgPSAwO1xuICBwdWJsaWMgcmVhZG9ubHkgY2FudmFzOiBIVE1MQ2FudmFzRWxlbWVudDtcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMUV4dFZBTz86IE9FU192ZXJ0ZXhfYXJyYXlfb2JqZWN0O1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wxRXh0SUE/OiBBTkdMRV9pbnN0YW5jZWRfYXJyYXlzO1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wxRXh0VEY/OiBPRVNfdGV4dHVyZV9mbG9hdDtcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMUV4dFRIRj86IE9FU190ZXh0dXJlX2hhbGZfZmxvYXQ7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDFFeHRURkw/OiBPRVNfdGV4dHVyZV9mbG9hdF9saW5lYXI7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDFFeHRUSEZMPzogT0VTX3RleHR1cmVfaGFsZl9mbG9hdF9saW5lYXI7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDFFeHRURkE/OiBFWFRfdGV4dHVyZV9maWx0ZXJfYW5pc290cm9waWM7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDFFeHRFSVVJPzogT0VTX2VsZW1lbnRfaW5kZXhfdWludDtcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMUV4dFNUTD86IEVYVF9zaGFkZXJfdGV4dHVyZV9sb2Q7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDFFeHREUlY/OiBPRVNfc3RhbmRhcmRfZGVyaXZhdGl2ZXM7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDFFeHREQj86IFdFQkdMX2RyYXdfYnVmZmVycztcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMUV4dEJNPzogRVhUX2JsZW5kX21pbm1heDtcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMUV4dENCRj86IFdFQkdMX2NvbG9yX2J1ZmZlcl9mbG9hdDtcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMUV4dENUQXN0Yz86IFdFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9hc3RjO1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wxRXh0Q1RTM3RjPzogV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX3MzdGM7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDFFeHRDVFB2cnRjPzogV0VCS0lUX1dFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9wdnJ0YztcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMUV4dENUQXRjPzogV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX2F0YztcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMUV4dENURXRjPzogV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX2V0YztcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMUV4dENURXRjMT86IFdFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9ldGMxO1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wxRXh0Q1RCcHRjPzogV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX2JwdGM7XG5cbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMkV4dFRGTD86IE9FU190ZXh0dXJlX2Zsb2F0X2xpbmVhcjtcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMkV4dFRIRkw/OiBPRVNfdGV4dHVyZV9oYWxmX2Zsb2F0X2xpbmVhcjtcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMkV4dFRGQT86IEVYVF90ZXh0dXJlX2ZpbHRlcl9hbmlzb3Ryb3BpYztcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMkV4dENCRj86IEVYVF9jb2xvcl9idWZmZXJfZmxvYXQ7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDJFeHRDQkhGPzogRVhUX2NvbG9yX2J1ZmZlcl9oYWxmX2Zsb2F0O1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wyRXh0Q1RBc3RjPzogV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX2FzdGM7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDJFeHRDVFMzdGM/OiBXRUJHTF9jb21wcmVzc2VkX3RleHR1cmVfczN0YztcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMkV4dENUUzN0Y1NyZ2I/OiBXRUJHTF9jb21wcmVzc2VkX3RleHR1cmVfczN0Y19zcmdiO1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wyRXh0Q1RQdnJ0Yz86IFdFQktJVF9XRUJHTF9jb21wcmVzc2VkX3RleHR1cmVfcHZydGM7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDJFeHRDVEF0Yz86IFdFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9hdGM7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDJFeHRDVEV0Yz86IFdFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9ldGM7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDJFeHRDVEV0YzE/OiBXRUJHTF9jb21wcmVzc2VkX3RleHR1cmVfZXRjMTtcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMkV4dENUQnB0Yz86IFdFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9icHRjO1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wyRXh0TUxUVklFVz86IFdFQkdMX211bHRpdmlldztcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMkV4dENsaXBDdHJsPzogYW55O1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wyRXh0R21hbldNPzogYW55O1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wyRXh0TUQ/OiBXRUJHTF9tdWx0aV9kcmF3IHwgbnVsbDtcblxuICBwcml2YXRlIF9fdGV4dHVyZVVuaXRzOiBXZWJHTFRleHR1cmVVbml0U3RhdGU7XG4gIHByaXZhdGUgX192aWV3cG9ydF9sZWZ0ID0gMDtcbiAgcHJpdmF0ZSBfX3ZpZXdwb3J0X3RvcCA9IDA7XG4gIHByaXZhdGUgX192aWV3cG9ydF93aWR0aCA9IDA7XG4gIHByaXZhdGUgX192aWV3cG9ydF9oZWlnaHQgPSAwO1xuICBwcml2YXRlIF9fZGVmYXVsdF92aWV3cG9ydF9sZWZ0ID0gMDtcbiAgcHJpdmF0ZSBfX2RlZmF1bHRfdmlld3BvcnRfdG9wID0gMDtcbiAgcHJpdmF0ZSBfX2RlZmF1bHRfdmlld3BvcnRfd2lkdGggPSAwO1xuICBwcml2YXRlIF9fZGVmYXVsdF92aWV3cG9ydF9oZWlnaHQgPSAwO1xuICBwcml2YXRlIF9fYWxpZ25lZE1heFVuaWZvcm1CbG9ja1NpemUgPSBJTlZBTElEX1NJWkU7XG4gIHByaXZhdGUgX19tYXhWZXJ0ZXhVbmlmb3JtQmxvY2tzID0gSU5WQUxJRF9TSVpFO1xuICBwcml2YXRlIF9fbWF4RnJhZ21lbnRVbmlmb3JtQmxvY2tzID0gSU5WQUxJRF9TSVpFO1xuICBwcml2YXRlIF9fbWF4Q29udmVudGlvblVuaWZvcm1CbG9ja3MgPSBJTlZBTElEX1NJWkU7XG4gIHByaXZhdGUgX191bmlmb3JtQnVmZmVyT2Zmc2V0QWxpZ25tZW50ID0gSU5WQUxJRF9TSVpFO1xuICBwcml2YXRlIF9fbWF4VW5pZm9ybUJsb2NrU2l6ZSA9IElOVkFMSURfU0laRTtcbiAgcHJpdmF0ZSBfX21heFZlcnRleFVuaWZvcm1WZWN0b3JzID0gSU5WQUxJRF9TSVpFO1xuICBwcml2YXRlIF9fbWF4RnJhZ21lbnRVbmlmb3JtVmVjdG9ycyA9IElOVkFMSURfU0laRTtcbiAgcHJpdmF0ZSBfX21heFRleHR1cmVTaXplOiBTaXplID0gSU5WQUxJRF9TSVpFO1xuICBwcml2YXRlIHJlYWRvbmx5IF9faXNfbXVsdGl2aWV3OiBib29sZWFuO1xuICBfaXNXZWJYUk1vZGUgPSBmYWxzZTtcblxuICAvKipcbiAgICogQ2FjaGVkIHJlc3VsdHMgb2YgZ2V0RXh0ZW5zaW9uIC8gdmVuZG9yLXByZWZpeGVkIGdldEV4dGVuc2lvbi5cbiAgICogVmFsdWVzIGFyZSBXZWJHTCBleHRlbnNpb24gQVBJIG9iamVjdHMgKGRpc3RpbmN0IGZyb20gV2ViR0xSZXNvdXJjZTogYnVmZmVycywgdGV4dHVyZXMsIHByb2dyYW1zLCBldGMuKS5cbiAgICovXG4gIF9fZXh0ZW5zaW9uczogTWFwPFdlYkdMRXh0ZW5zaW9uRW51bSwgb2JqZWN0IHwgbnVsbD4gPSBuZXcgTWFwKCk7XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBuZXcgV2ViR0xDb250ZXh0V3JhcHBlciBpbnN0YW5jZS5cbiAgICogQHBhcmFtIGNvbmZpZyAtIFRoZSBjb25maWd1cmF0aW9uIGZvciB0aGUgV2ViR0wgY29udGV4dFxuICAgKiBAcGFyYW0gZ2wgLSBUaGUgV2ViR0wyIHJlbmRlcmluZyBjb250ZXh0IHRvIHdyYXBcbiAgICogQHBhcmFtIGNhbnZhcyAtIFRoZSBIVE1MIGNhbnZhcyBlbGVtZW50IGFzc29jaWF0ZWQgd2l0aCB0aGUgY29udGV4dFxuICAgKi9cbiAgY29uc3RydWN0b3IoY29uZmlnOiBDb25maWcsIGdsOiBXZWJHTDJSZW5kZXJpbmdDb250ZXh0LCBjYW52YXM6IEhUTUxDYW52YXNFbGVtZW50KSB7XG4gICAgdGhpcy5fX2dsID0gZ2w7XG4gICAgdGhpcy5fX3RleHR1cmVVbml0cyA9IG5ldyBXZWJHTFRleHR1cmVVbml0U3RhdGUoeyBnZXRDb250ZXh0OiAoKSA9PiB0aGlzLl9fZ2wgfSk7XG4gICAgdGhpcy53aWR0aCA9IGNhbnZhcy53aWR0aDtcbiAgICB0aGlzLmhlaWdodCA9IGNhbnZhcy5oZWlnaHQ7XG4gICAgdGhpcy5jYW52YXMgPSBjYW52YXM7XG4gICAgdGhpcy5fX3ZpZXdwb3J0X3dpZHRoID0gdGhpcy5fX2RlZmF1bHRfdmlld3BvcnRfd2lkdGggPSB0aGlzLndpZHRoO1xuICAgIHRoaXMuX192aWV3cG9ydF9oZWlnaHQgPSB0aGlzLl9fZGVmYXVsdF92aWV3cG9ydF9oZWlnaHQgPSB0aGlzLmhlaWdodDtcblxuICAgIHRoaXMuX19pc19tdWx0aXZpZXcgPSB0cnVlO1xuXG4gICAgaWYgKHRoaXMuX19nbC5jb25zdHJ1Y3Rvci5uYW1lID09PSAnV2ViR0wyUmVuZGVyaW5nQ29udGV4dCcpIHtcbiAgICAgIHRoaXMuX193ZWJnbFZlcnNpb24gPSAyO1xuICAgICAgdGhpcy53ZWJnbDJFeHRURkwgPSB0aGlzLl9fZ2V0RXh0ZW5zaW9uKGNvbmZpZywgV2ViR0xFeHRlbnNpb24uVGV4dHVyZUZsb2F0TGluZWFyKTtcbiAgICAgIHRoaXMud2ViZ2wyRXh0VEhGTCA9IHRoaXMuX19nZXRFeHRlbnNpb24oY29uZmlnLCBXZWJHTEV4dGVuc2lvbi5UZXh0dXJlSGFsZkZsb2F0TGluZWFyKTtcbiAgICAgIHRoaXMud2ViZ2wyRXh0VEZBID0gdGhpcy5fX2dldEV4dGVuc2lvbihjb25maWcsIFdlYkdMRXh0ZW5zaW9uLlRleHR1cmVGaWx0ZXJBbmlzb3Ryb3BpYyk7XG4gICAgICB0aGlzLndlYmdsMkV4dENCRiA9IHRoaXMuX19nZXRFeHRlbnNpb24oY29uZmlnLCBXZWJHTEV4dGVuc2lvbi5Db2xvckJ1ZmZlckZsb2F0V2ViR0wyKTtcbiAgICAgIHRoaXMud2ViZ2wyRXh0Q0JIRiA9IHRoaXMuX19nZXRFeHRlbnNpb24oY29uZmlnLCBXZWJHTEV4dGVuc2lvbi5Db2xvckJ1ZmZlckhhbGZGbG9hdFdlYkdMMik7XG4gICAgICB0aGlzLndlYmdsMkV4dENUQXN0YyA9IHRoaXMuX19nZXRDb21wcmVzc2VkVGV4dHVyZUV4dGVuc2lvbihjb25maWcsIFdlYkdMRXh0ZW5zaW9uLkNvbXByZXNzZWRUZXh0dXJlQXN0Yyk7XG4gICAgICB0aGlzLndlYmdsMkV4dENUUzN0YyA9IHRoaXMuX19nZXRDb21wcmVzc2VkVGV4dHVyZUV4dGVuc2lvbihjb25maWcsIFdlYkdMRXh0ZW5zaW9uLkNvbXByZXNzZWRUZXh0dXJlUzN0Yyk7XG4gICAgICB0aGlzLndlYmdsMkV4dENUUzN0Y1NyZ2IgPSB0aGlzLl9fZ2V0Q29tcHJlc3NlZFRleHR1cmVFeHRlbnNpb24oY29uZmlnLCBXZWJHTEV4dGVuc2lvbi5Db21wcmVzc2VkVGV4dHVyZVMzdGNTcmdiKTtcbiAgICAgIHRoaXMud2ViZ2wyRXh0Q1RQdnJ0YyA9IHRoaXMuX19nZXRDb21wcmVzc2VkVGV4dHVyZUV4dGVuc2lvbihjb25maWcsIFdlYkdMRXh0ZW5zaW9uLkNvbXByZXNzZWRUZXh0dXJlUHZydGMpO1xuICAgICAgdGhpcy53ZWJnbDJFeHRDVEF0YyA9IHRoaXMuX19nZXRDb21wcmVzc2VkVGV4dHVyZUV4dGVuc2lvbihjb25maWcsIFdlYkdMRXh0ZW5zaW9uLkNvbXByZXNzZWRUZXh0dXJlQXRjKTtcbiAgICAgIHRoaXMud2ViZ2wyRXh0Q1RFdGMgPSB0aGlzLl9fZ2V0Q29tcHJlc3NlZFRleHR1cmVFeHRlbnNpb24oY29uZmlnLCBXZWJHTEV4dGVuc2lvbi5Db21wcmVzc2VkVGV4dHVyZUV0Yyk7XG4gICAgICB0aGlzLndlYmdsMkV4dENURXRjMSA9IHRoaXMuX19nZXRDb21wcmVzc2VkVGV4dHVyZUV4dGVuc2lvbihjb25maWcsIFdlYkdMRXh0ZW5zaW9uLkNvbXByZXNzZWRUZXh0dXJlRXRjMSk7XG4gICAgICB0aGlzLndlYmdsMkV4dENUQnB0YyA9IHRoaXMuX19nZXRDb21wcmVzc2VkVGV4dHVyZUV4dGVuc2lvbihjb25maWcsIFdlYkdMRXh0ZW5zaW9uLkNvbXByZXNzZWRUZXh0dXJlQnB0Yyk7XG4gICAgICB0aGlzLndlYmdsMkV4dE1MVFZJRVcgPSB0aGlzLl9fZ2V0RXh0ZW5zaW9uKGNvbmZpZywgV2ViR0xFeHRlbnNpb24uT2N1bHVzTXVsdGl2aWV3KTtcbiAgICAgIGlmICh0aGlzLndlYmdsMkV4dE1MVFZJRVcpIHtcbiAgICAgICAgdGhpcy53ZWJnbDJFeHRNTFRWSUVXLmlzX211bHRpc2FtcGxlID0gdHJ1ZTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHRoaXMud2ViZ2wyRXh0TUxUVklFVyA9IHRoaXMuX19nZXRFeHRlbnNpb24oY29uZmlnLCBXZWJHTEV4dGVuc2lvbi5PdnJNdWx0aXZpZXcyKTtcbiAgICAgICAgaWYgKHRoaXMud2ViZ2wyRXh0TUxUVklFVykge1xuICAgICAgICAgIHRoaXMud2ViZ2wyRXh0TUxUVklFVy5pc19tdWx0aXNhbXBsZSA9IGZhbHNlO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIGlmIChjb25maWcuY2dBcGlEZWJ1Z0NvbnNvbGVPdXRwdXQpIHtcbiAgICAgICAgICAgIExvZ2dlci5kZWZhdWx0LmluZm8oJ09DVUxVU19tdWx0aXZpZXcgYW5kIE9WUl9tdWx0aXZpZXcyIGV4dGVuc2lvbnMgYXJlIG5vdCBzdXBwb3J0ZWQnKTtcbiAgICAgICAgICB9XG4gICAgICAgICAgdGhpcy5fX2lzX211bHRpdmlldyA9IGZhbHNlO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICB0aGlzLndlYmdsMkV4dENsaXBDdHJsID0gdGhpcy5fX2dldEV4dGVuc2lvbihjb25maWcsIFdlYkdMRXh0ZW5zaW9uLkNsaXBDb250cm9sKTtcbiAgICAgIHRoaXMud2ViZ2wyRXh0TUQgPSB0aGlzLl9fZ2V0RXh0ZW5zaW9uKGNvbmZpZywgV2ViR0xFeHRlbnNpb24uTXVsdGlEcmF3KSBhcyBXRUJHTF9tdWx0aV9kcmF3IHwgbnVsbDtcbiAgICAgIGlmIChjb25maWcuY2dBcGlEZWJ1Z0NvbnNvbGVPdXRwdXQpIHtcbiAgICAgICAgdGhpcy53ZWJnbDJFeHRHbWFuV00gPSB0aGlzLl9fZ2V0RXh0ZW5zaW9uKGNvbmZpZywgV2ViR0xFeHRlbnNpb24uR01BTl9XRUJHTF9NRU1PUlkpO1xuICAgICAgfVxuICAgIH1cbiAgICB0aGlzLl9fZ2V0VW5pZm9ybUJ1ZmZlckluZm8oKTtcbiAgICB0aGlzLl9fZ2V0TWF4VW5pZm9ybVZlY3RvcnMoKTtcbiAgICB0aGlzLl9fZ2V0TWF4VGV4dHVyZVNpemUoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSByYXcgV2ViR0wgcmVuZGVyaW5nIGNvbnRleHQuXG4gICAqIEByZXR1cm5zIFRoZSB1bmRlcmx5aW5nIFdlYkdMIGNvbnRleHQgKFdlYkdMMSBvciBXZWJHTDIpXG4gICAqL1xuICBnZXRSYXdDb250ZXh0KCk6IFdlYkdMUmVuZGVyaW5nQ29udGV4dCB8IFdlYkdMMlJlbmRlcmluZ0NvbnRleHQge1xuICAgIHJldHVybiB0aGlzLl9fZ2w7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgcmF3IFdlYkdMIGNvbnRleHQgY2FzdCBhcyBXZWJHTDEuXG4gICAqIEByZXR1cm5zIFRoZSB1bmRlcmx5aW5nIFdlYkdMIGNvbnRleHQgYXMgV2ViR0wxIHR5cGVcbiAgICovXG4gIGdldFJhd0NvbnRleHRBc1dlYkdMMSgpOiBXZWJHTFJlbmRlcmluZ0NvbnRleHQge1xuICAgIHJldHVybiB0aGlzLl9fZ2wgYXMgV2ViR0xSZW5kZXJpbmdDb250ZXh0O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHJhdyBXZWJHTCBjb250ZXh0IGNhc3QgYXMgV2ViR0wyLlxuICAgKiBAcmV0dXJucyBUaGUgdW5kZXJseWluZyBXZWJHTCBjb250ZXh0IGFzIFdlYkdMMiB0eXBlXG4gICAqL1xuICBnZXRSYXdDb250ZXh0QXNXZWJHTDIoKTogV2ViR0wyUmVuZGVyaW5nQ29udGV4dCB7XG4gICAgcmV0dXJuIHRoaXMuX19nbCBhcyBXZWJHTDJSZW5kZXJpbmdDb250ZXh0O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGN1cnJlbnQgdmlld3BvcnQgc2V0dGluZ3MuXG4gICAqIEByZXR1cm5zIEEgVmVjdG9yNCBjb250YWluaW5nIHZpZXdwb3J0IGxlZnQsIHRvcCwgd2lkdGgsIGFuZCBoZWlnaHRcbiAgICovXG4gIGdldCB2aWV3cG9ydCgpIHtcbiAgICByZXR1cm4gVmVjdG9yNC5mcm9tQ29weUFycmF5KFtcbiAgICAgIHRoaXMuX192aWV3cG9ydF9sZWZ0LFxuICAgICAgdGhpcy5fX3ZpZXdwb3J0X3RvcCxcbiAgICAgIHRoaXMuX192aWV3cG9ydF93aWR0aCxcbiAgICAgIHRoaXMuX192aWV3cG9ydF9oZWlnaHQsXG4gICAgXSk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgZGVmYXVsdCB2aWV3cG9ydCBzZXR0aW5ncy5cbiAgICogQHJldHVybnMgQSBWZWN0b3I0IGNvbnRhaW5pbmcgZGVmYXVsdCB2aWV3cG9ydCBsZWZ0LCB0b3AsIHdpZHRoLCBhbmQgaGVpZ2h0XG4gICAqL1xuICBnZXQgZGVmYXVsdFZpZXdwb3J0KCkge1xuICAgIHJldHVybiBWZWN0b3I0LmZyb21Db3B5QXJyYXkoW1xuICAgICAgdGhpcy5fX2RlZmF1bHRfdmlld3BvcnRfbGVmdCxcbiAgICAgIHRoaXMuX19kZWZhdWx0X3ZpZXdwb3J0X3RvcCxcbiAgICAgIHRoaXMuX19kZWZhdWx0X3ZpZXdwb3J0X3dpZHRoLFxuICAgICAgdGhpcy5fX2RlZmF1bHRfdmlld3BvcnRfaGVpZ2h0LFxuICAgIF0pO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiBhIFdlYkdMMSBleHRlbnNpb24gaXMgc3VwcG9ydGVkLlxuICAgKiBAcGFyYW0gd2ViR0xFeHRlbnNpb24gLSBUaGUgV2ViR0wgZXh0ZW5zaW9uIHRvIGNoZWNrXG4gICAqIEByZXR1cm5zIFRydWUgaWYgdGhlIGV4dGVuc2lvbiBpcyBzdXBwb3J0ZWQsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgaXNTdXBwb3J0V2ViR0wxRXh0ZW5zaW9uKGNvbmZpZzogQ29uZmlnLCB3ZWJHTEV4dGVuc2lvbjogV2ViR0xFeHRlbnNpb25FbnVtKSB7XG4gICAgaWYgKHRoaXMuX19nZXRFeHRlbnNpb24oY29uZmlnLCB3ZWJHTEV4dGVuc2lvbikpIHtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIGEgV2ViR0wxIGV4dGVuc2lvbiBpcyBub3Qgc3VwcG9ydGVkLlxuICAgKiBAcGFyYW0gd2ViR0xFeHRlbnNpb24gLSBUaGUgV2ViR0wgZXh0ZW5zaW9uIHRvIGNoZWNrXG4gICAqIEByZXR1cm5zIFRydWUgaWYgdGhlIGV4dGVuc2lvbiBpcyBub3Qgc3VwcG9ydGVkLCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIGlzTm90U3VwcG9ydFdlYkdMMUV4dGVuc2lvbihjb25maWc6IENvbmZpZywgd2ViR0xFeHRlbnNpb246IFdlYkdMRXh0ZW5zaW9uRW51bSkge1xuICAgIHJldHVybiAhdGhpcy5pc1N1cHBvcnRXZWJHTDFFeHRlbnNpb24oY29uZmlnLCB3ZWJHTEV4dGVuc2lvbik7XG4gIH1cblxuICAvKipcbiAgICogVHlwZSBndWFyZCB0byBjaGVjayBpZiB0aGUgY29udGV4dCBpcyBXZWJHTDIuXG4gICAqIEBwYXJhbSBnbCAtIFRoZSBXZWJHTCBjb250ZXh0IHRvIGNoZWNrXG4gICAqIEByZXR1cm5zIFRydWUgaWYgdGhlIGNvbnRleHQgaXMgV2ViR0wyLCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIGdldElzV2ViR0wyKGdsOiBXZWJHTFJlbmRlcmluZ0NvbnRleHQgfCBXZWJHTDJSZW5kZXJpbmdDb250ZXh0KTogZ2wgaXMgV2ViR0wyUmVuZGVyaW5nQ29udGV4dCB7XG4gICAgcmV0dXJuIHRoaXMuaXNXZWJHTDI7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIHRoZSBjdXJyZW50IGNvbnRleHQgaXMgV2ViR0wyLlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIFdlYkdMMiwgZmFsc2UgaWYgV2ViR0wxXG4gICAqL1xuICBnZXQgaXNXZWJHTDIoKSB7XG4gICAgaWYgKHRoaXMuX193ZWJnbFZlcnNpb24gPT09IDIpIHtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIG5ldyB2ZXJ0ZXggYXJyYXkgb2JqZWN0LlxuICAgKiBAcmV0dXJucyBBIG5ldyBXZWJHTCB2ZXJ0ZXggYXJyYXkgb2JqZWN0XG4gICAqL1xuICBjcmVhdGVWZXJ0ZXhBcnJheSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX2dsLmNyZWF0ZVZlcnRleEFycmF5KCk7XG4gIH1cblxuICAvKipcbiAgICogRGVsZXRlcyBhIHZlcnRleCBhcnJheSBvYmplY3QuXG4gICAqIEBwYXJhbSB2ZXJ0ZXhBcnJheSAtIFRoZSB2ZXJ0ZXggYXJyYXkgb2JqZWN0IHRvIGRlbGV0ZVxuICAgKi9cbiAgZGVsZXRlVmVydGV4QXJyYXkodmVydGV4QXJyYXk6IFdlYkdMVmVydGV4QXJyYXlPYmplY3QgfCBXZWJHTFZlcnRleEFycmF5T2JqZWN0T0VTKSB7XG4gICAgdGhpcy5fX2dsLmRlbGV0ZVZlcnRleEFycmF5KHZlcnRleEFycmF5KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBCaW5kcyBhIHZlcnRleCBhcnJheSBvYmplY3QuXG4gICAqIEBwYXJhbSB2YW8gLSBUaGUgdmVydGV4IGFycmF5IG9iamVjdCB0byBiaW5kLCBvciBudWxsIHRvIHVuYmluZFxuICAgKi9cbiAgYmluZFZlcnRleEFycmF5KHZhbzogV2ViR0xWZXJ0ZXhBcnJheU9iamVjdE9FUyB8IG51bGwpIHtcbiAgICB0aGlzLl9fZ2wuYmluZFZlcnRleEFycmF5KHZhbyk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgZGl2aXNvciBmb3IgaW5zdGFuY2VkIHJlbmRlcmluZyBmb3IgYSB2ZXJ0ZXggYXR0cmlidXRlLlxuICAgKiBAcGFyYW0gaW5kZXggLSBUaGUgaW5kZXggb2YgdGhlIHZlcnRleCBhdHRyaWJ1dGVcbiAgICogQHBhcmFtIGRpdmlzb3IgLSBUaGUgZGl2aXNvciB2YWx1ZSAoMCBmb3IgcGVyLXZlcnRleCwgMSsgZm9yIHBlci1pbnN0YW5jZSlcbiAgICovXG4gIHZlcnRleEF0dHJpYkRpdmlzb3IoaW5kZXg6IG51bWJlciwgZGl2aXNvcjogbnVtYmVyKSB7XG4gICAgdGhpcy5fX2dsLnZlcnRleEF0dHJpYkRpdmlzb3IoaW5kZXgsIGRpdmlzb3IpO1xuICB9XG5cbiAgLyoqXG4gICAqIERyYXdzIGVsZW1lbnRzIHdpdGggaW5zdGFuY2luZyBzdXBwb3J0LlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlTW9kZSAtIFRoZSBwcmltaXRpdmUgbW9kZSAoR0xfVFJJQU5HTEVTLCBldGMuKVxuICAgKiBAcGFyYW0gaW5kZXhDb3VudCAtIFRoZSBudW1iZXIgb2YgaW5kaWNlcyB0byBkcmF3XG4gICAqIEBwYXJhbSB0eXBlIC0gVGhlIHR5cGUgb2YgdGhlIGluZGV4IHZhbHVlc1xuICAgKiBAcGFyYW0gb2Zmc2V0IC0gVGhlIG9mZnNldCBpbiB0aGUgaW5kZXggYnVmZmVyXG4gICAqIEBwYXJhbSBpbnN0YW5jZUNvdW50IC0gVGhlIG51bWJlciBvZiBpbnN0YW5jZXMgdG8gZHJhd1xuICAgKi9cbiAgZHJhd0VsZW1lbnRzSW5zdGFuY2VkKFxuICAgIHByaW1pdGl2ZU1vZGU6IG51bWJlcixcbiAgICBpbmRleENvdW50OiBudW1iZXIsXG4gICAgdHlwZTogbnVtYmVyLFxuICAgIG9mZnNldDogbnVtYmVyLFxuICAgIGluc3RhbmNlQ291bnQ6IG51bWJlclxuICApIHtcbiAgICB0aGlzLl9fZ2wuZHJhd0VsZW1lbnRzSW5zdGFuY2VkKHByaW1pdGl2ZU1vZGUsIGluZGV4Q291bnQsIHR5cGUsIG9mZnNldCwgaW5zdGFuY2VDb3VudCk7XG4gIH1cblxuICAvKipcbiAgICogRHJhd3MgYXJyYXlzIHdpdGggaW5zdGFuY2luZyBzdXBwb3J0LlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlTW9kZSAtIFRoZSBwcmltaXRpdmUgbW9kZSAoR0xfVFJJQU5HTEVTLCBldGMuKVxuICAgKiBAcGFyYW0gZmlyc3QgLSBUaGUgc3RhcnRpbmcgaW5kZXggaW4gdGhlIGVuYWJsZWQgYXJyYXlzXG4gICAqIEBwYXJhbSBjb3VudCAtIFRoZSBudW1iZXIgb2YgdmVydGljZXMgdG8gZHJhd1xuICAgKiBAcGFyYW0gaW5zdGFuY2VDb3VudCAtIFRoZSBudW1iZXIgb2YgaW5zdGFuY2VzIHRvIGRyYXdcbiAgICovXG4gIGRyYXdBcnJheXNJbnN0YW5jZWQocHJpbWl0aXZlTW9kZTogbnVtYmVyLCBmaXJzdDogbnVtYmVyLCBjb3VudDogbnVtYmVyLCBpbnN0YW5jZUNvdW50OiBudW1iZXIpIHtcbiAgICB0aGlzLl9fZ2wuZHJhd0FycmF5c0luc3RhbmNlZChwcmltaXRpdmVNb2RlLCBmaXJzdCwgY291bnQsIGluc3RhbmNlQ291bnQpO1xuICB9XG5cbiAgLyoqXG4gICAqIElzc3VlcyBtdWx0aXBsZSBpbnN0YW5jZWQgaW5kZXhlZCBkcmF3cyB3aXRoIG9uZSBjYWxsIHdoZW4gV0VCR0xfbXVsdGlfZHJhdyBpcyBhdmFpbGFibGUuXG4gICAqIEZhbGxzIGJhY2sgdG8gaW5kaXZpZHVhbCBkcmF3RWxlbWVudHNJbnN0YW5jZWQgY2FsbHMgb3RoZXJ3aXNlLlxuICAgKiBUaGUgb2Zmc2V0cyBhcmUgYnl0ZSBvZmZzZXRzIGludG8gdGhlIGN1cnJlbnRseSBib3VuZCBlbGVtZW50IGFycmF5IGJ1ZmZlci5cbiAgICovXG4gIG11bHRpRHJhd0VsZW1lbnRzSW5zdGFuY2VkKFxuICAgIHByaW1pdGl2ZU1vZGU6IG51bWJlcixcbiAgICBjb3VudHM6IEludDMyQXJyYXksXG4gICAgY291bnRzT2Zmc2V0OiBudW1iZXIsXG4gICAgdHlwZTogbnVtYmVyLFxuICAgIG9mZnNldHM6IEludDMyQXJyYXksXG4gICAgb2Zmc2V0c09mZnNldDogbnVtYmVyLFxuICAgIGluc3RhbmNlQ291bnRzOiBJbnQzMkFycmF5LFxuICAgIGluc3RhbmNlQ291bnRzT2Zmc2V0OiBudW1iZXIsXG4gICAgZHJhd2NvdW50OiBudW1iZXJcbiAgKSB7XG4gICAgY29uc3QgZXh0ID0gdGhpcy53ZWJnbDJFeHRNRDtcbiAgICBpZiAoZXh0ICE9IG51bGwpIHtcbiAgICAgIGV4dC5tdWx0aURyYXdFbGVtZW50c0luc3RhbmNlZFdFQkdMKFxuICAgICAgICBwcmltaXRpdmVNb2RlLFxuICAgICAgICBjb3VudHMsXG4gICAgICAgIGNvdW50c09mZnNldCxcbiAgICAgICAgdHlwZSxcbiAgICAgICAgb2Zmc2V0cyxcbiAgICAgICAgb2Zmc2V0c09mZnNldCxcbiAgICAgICAgaW5zdGFuY2VDb3VudHMsXG4gICAgICAgIGluc3RhbmNlQ291bnRzT2Zmc2V0LFxuICAgICAgICBkcmF3Y291bnRcbiAgICAgICk7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgZHJhd2NvdW50OyBpKyspIHtcbiAgICAgIHRoaXMuX19nbC5kcmF3RWxlbWVudHNJbnN0YW5jZWQoXG4gICAgICAgIHByaW1pdGl2ZU1vZGUsXG4gICAgICAgIGNvdW50c1tjb3VudHNPZmZzZXQgKyBpXSxcbiAgICAgICAgdHlwZSxcbiAgICAgICAgb2Zmc2V0c1tvZmZzZXRzT2Zmc2V0ICsgaV0sXG4gICAgICAgIGluc3RhbmNlQ291bnRzW2luc3RhbmNlQ291bnRzT2Zmc2V0ICsgaV1cbiAgICAgICk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIElzc3VlcyBtdWx0aXBsZSBpbnN0YW5jZWQgbm9uLWluZGV4ZWQgZHJhd3Mgd2l0aCBvbmUgY2FsbCB3aGVuIFdFQkdMX211bHRpX2RyYXcgaXMgYXZhaWxhYmxlLlxuICAgKiBGYWxscyBiYWNrIHRvIGluZGl2aWR1YWwgZHJhd0FycmF5c0luc3RhbmNlZCBjYWxscyBvdGhlcndpc2UuXG4gICAqL1xuICBtdWx0aURyYXdBcnJheXNJbnN0YW5jZWQoXG4gICAgcHJpbWl0aXZlTW9kZTogbnVtYmVyLFxuICAgIGZpcnN0czogSW50MzJBcnJheSxcbiAgICBmaXJzdHNPZmZzZXQ6IG51bWJlcixcbiAgICBjb3VudHM6IEludDMyQXJyYXksXG4gICAgY291bnRzT2Zmc2V0OiBudW1iZXIsXG4gICAgaW5zdGFuY2VDb3VudHM6IEludDMyQXJyYXksXG4gICAgaW5zdGFuY2VDb3VudHNPZmZzZXQ6IG51bWJlcixcbiAgICBkcmF3Y291bnQ6IG51bWJlclxuICApIHtcbiAgICBjb25zdCBleHQgPSB0aGlzLndlYmdsMkV4dE1EO1xuICAgIGlmIChleHQgIT0gbnVsbCkge1xuICAgICAgZXh0Lm11bHRpRHJhd0FycmF5c0luc3RhbmNlZFdFQkdMKFxuICAgICAgICBwcmltaXRpdmVNb2RlLFxuICAgICAgICBmaXJzdHMsXG4gICAgICAgIGZpcnN0c09mZnNldCxcbiAgICAgICAgY291bnRzLFxuICAgICAgICBjb3VudHNPZmZzZXQsXG4gICAgICAgIGluc3RhbmNlQ291bnRzLFxuICAgICAgICBpbnN0YW5jZUNvdW50c09mZnNldCxcbiAgICAgICAgZHJhd2NvdW50XG4gICAgICApO1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGRyYXdjb3VudDsgaSsrKSB7XG4gICAgICB0aGlzLl9fZ2wuZHJhd0FycmF5c0luc3RhbmNlZChcbiAgICAgICAgcHJpbWl0aXZlTW9kZSxcbiAgICAgICAgZmlyc3RzW2ZpcnN0c09mZnNldCArIGldLFxuICAgICAgICBjb3VudHNbY291bnRzT2Zmc2V0ICsgaV0sXG4gICAgICAgIGluc3RhbmNlQ291bnRzW2luc3RhbmNlQ291bnRzT2Zmc2V0ICsgaV1cbiAgICAgICk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGNvbG9yIGF0dGFjaG1lbnQgY29uc3RhbnQgZm9yIGEgZ2l2ZW4gaW5kZXguXG4gICAqIEBwYXJhbSBpbmRleCAtIFRoZSBhdHRhY2htZW50IGluZGV4XG4gICAqIEByZXR1cm5zIFRoZSBXZWJHTCBjb2xvciBhdHRhY2htZW50IGNvbnN0YW50XG4gICAqL1xuICBjb2xvckF0dGFjaG1lbnQoaW5kZXg6IEluZGV4KSB7XG4gICAgcmV0dXJuIDB4OGNlMCArIGluZGV4OyAvLyBHTF9DT0xPUl9BVFRBQ0hNRU5UMCA9IDB4OGNlMFxuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGRyYXcgYnVmZmVycyBmb3IgbXVsdGlwbGUgcmVuZGVyIHRhcmdldHMuXG4gICAqIEBwYXJhbSBidWZmZXJzIC0gQXJyYXkgb2YgcmVuZGVyIGJ1ZmZlciB0YXJnZXRzIHRvIGRyYXcgdG9cbiAgICovXG4gIGRyYXdCdWZmZXJzKGJ1ZmZlcnM6IFJlbmRlckJ1ZmZlclRhcmdldEVudW1bXSkge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsIGFzIFdlYkdMMlJlbmRlcmluZ0NvbnRleHQ7XG4gICAgaWYgKGJ1ZmZlcnMubGVuZ3RoID09PSAwKSB7XG4gICAgICBnbC5kcmF3QnVmZmVycyhbZ2wuTk9ORV0pO1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCBidWZmZXIgPSBidWZmZXJzWzBdLndlYkdMQ29uc3RhbnRWYWx1ZSgpO1xuICAgIGdsLmRyYXdCdWZmZXJzKFxuICAgICAgYnVmZmVycy5tYXAoYnVmID0+IHtcbiAgICAgICAgcmV0dXJuIGJ1Zi53ZWJHTENvbnN0YW50VmFsdWUoKTtcbiAgICAgIH0pXG4gICAgKTtcblxuICAgIGlmIChidWZmZXIgPT09IGdsLk5PTkUgfHwgYnVmZmVycy5sZW5ndGggPT09IDApIHtcbiAgICAgIGdsLmNvbG9yTWFzayhmYWxzZSwgZmFsc2UsIGZhbHNlLCBmYWxzZSk7XG4gICAgfSBlbHNlIHtcbiAgICAgIGdsLmNvbG9yTWFzayh0cnVlLCB0cnVlLCB0cnVlLCB0cnVlKTtcbiAgICB9XG4gIH1cblxuICAvKiogQmluZHMgYSAyRCB0ZXh0dXJlIHRvIGEgc3BlY2lmaWMgdGV4dHVyZSB1bml0LiAqL1xuICBiaW5kVGV4dHVyZTJEKGFjdGl2ZVRleHR1cmVJbmRleDogSW5kZXgsIHRleHR1cmU6IFdlYkdMVGV4dHVyZSkge1xuICAgIHRoaXMuX190ZXh0dXJlVW5pdHMuYmluZFRleHR1cmUyRChhY3RpdmVUZXh0dXJlSW5kZXgsIHRleHR1cmUpO1xuICB9XG5cbiAgLyoqIEJpbmRzIGEgMkQgYXJyYXkgdGV4dHVyZSB0byBhIHNwZWNpZmljIHRleHR1cmUgdW5pdC4gKi9cbiAgYmluZFRleHR1cmUyREFycmF5KGFjdGl2ZVRleHR1cmVJbmRleDogSW5kZXgsIHRleHR1cmU6IFdlYkdMVGV4dHVyZSkge1xuICAgIHRoaXMuX190ZXh0dXJlVW5pdHMuYmluZFRleHR1cmUyREFycmF5KGFjdGl2ZVRleHR1cmVJbmRleCwgdGV4dHVyZSk7XG4gIH1cblxuICAvKiogQmluZHMgYSBzYW1wbGVyIG9iamVjdCB0byBhIHNwZWNpZmljIHRleHR1cmUgdW5pdC4gKi9cbiAgYmluZFRleHR1cmVTYW1wbGVyKGFjdGl2ZVRleHR1cmVJbmRleDogSW5kZXgsIHNhbXBsZXI6IFdlYkdMU2FtcGxlcikge1xuICAgIHRoaXMuX190ZXh0dXJlVW5pdHMuYmluZFRleHR1cmVTYW1wbGVyKGFjdGl2ZVRleHR1cmVJbmRleCwgc2FtcGxlcik7XG4gIH1cblxuICAvKiogQmluZHMgYSBjdWJlIG1hcCB0ZXh0dXJlIHRvIGEgc3BlY2lmaWMgdGV4dHVyZSB1bml0LiAqL1xuICBiaW5kVGV4dHVyZUN1YmUoYWN0aXZlVGV4dHVyZUluZGV4OiBJbmRleCwgdGV4dHVyZTogV2ViR0xUZXh0dXJlKSB7XG4gICAgdGhpcy5fX3RleHR1cmVVbml0cy5iaW5kVGV4dHVyZUN1YmUoYWN0aXZlVGV4dHVyZUluZGV4LCB0ZXh0dXJlKTtcbiAgfVxuXG4gIC8qKiBVbmJpbmRzIGEgMkQgdGV4dHVyZSBmcm9tIGEgc3BlY2lmaWMgdGV4dHVyZSB1bml0LiAqL1xuICB1bmJpbmRUZXh0dXJlMkQoYWN0aXZlVGV4dHVyZUluZGV4OiBJbmRleCkge1xuICAgIHRoaXMuX190ZXh0dXJlVW5pdHMudW5iaW5kVGV4dHVyZTJEKGFjdGl2ZVRleHR1cmVJbmRleCk7XG4gIH1cblxuICAvKiogVW5iaW5kcyBhIDJEIGFycmF5IHRleHR1cmUgZnJvbSBhIHNwZWNpZmljIHRleHR1cmUgdW5pdC4gKi9cbiAgdW5iaW5kVGV4dHVyZTJEQXJyYXkoYWN0aXZlVGV4dHVyZUluZGV4OiBJbmRleCkge1xuICAgIHRoaXMuX190ZXh0dXJlVW5pdHMudW5iaW5kVGV4dHVyZTJEQXJyYXkoYWN0aXZlVGV4dHVyZUluZGV4KTtcbiAgfVxuXG4gIC8qKiBVbmJpbmRzIGEgY3ViZSBtYXAgdGV4dHVyZSBmcm9tIGEgc3BlY2lmaWMgdGV4dHVyZSB1bml0LiAqL1xuICB1bmJpbmRUZXh0dXJlQ3ViZShhY3RpdmVUZXh0dXJlSW5kZXg6IEluZGV4KSB7XG4gICAgdGhpcy5fX3RleHR1cmVVbml0cy51bmJpbmRUZXh0dXJlQ3ViZShhY3RpdmVUZXh0dXJlSW5kZXgpO1xuICB9XG5cbiAgLyoqIFVuYmluZHMgYWxsIGN1cnJlbnRseSBib3VuZCB0ZXh0dXJlcyBmcm9tIGFsbCB0ZXh0dXJlIHVuaXRzLiAqL1xuICB1bmJpbmRUZXh0dXJlcygpIHtcbiAgICB0aGlzLl9fdGV4dHVyZVVuaXRzLnVuYmluZFRleHR1cmVzKCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBhIFdlYkdMIGV4dGVuc2lvbiBhbmQgY2FjaGVzIGl0IGZvciBmdXR1cmUgdXNlLlxuICAgKiBAcGFyYW0gY29uZmlnIC0gVGhlIGNvbmZpZ3VyYXRpb24gZm9yIHRoZSBXZWJHTCBjb250ZXh0XG4gICAqIEBwYXJhbSBleHRlbnNpb24gLSBUaGUgZXh0ZW5zaW9uIHRvIHJldHJpZXZlXG4gICAqIEByZXR1cm5zIFRoZSBleHRlbnNpb24gb2JqZWN0IG9yIG51bGwgaWYgbm90IGF2YWlsYWJsZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldEV4dGVuc2lvbihjb25maWc6IENvbmZpZywgZXh0ZW5zaW9uOiBXZWJHTEV4dGVuc2lvbkVudW0pIHtcbiAgICBjb25zdCBnbDogYW55ID0gdGhpcy5fX2dsO1xuXG4gICAgaWYgKCF0aGlzLl9fZXh0ZW5zaW9ucy5oYXMoZXh0ZW5zaW9uKSkge1xuICAgICAgY29uc3QgZXh0T2JqID0gZ2wuZ2V0RXh0ZW5zaW9uKGV4dGVuc2lvbi50b1N0cmluZygpKTtcbiAgICAgIGlmIChleHRPYmogPT0gbnVsbCAmJiBjb25maWcuY2dBcGlEZWJ1Z0NvbnNvbGVPdXRwdXQpIHtcbiAgICAgICAgY29uc3QgdGV4dCA9IGAke2V4dGVuc2lvbi50b1N0cmluZygpfSBOb3QgQXZhaWxhYmxlIGluIHRoaXMgZW52aXJvbm1lbnRgO1xuICAgICAgICBMb2dnZXIuZGVmYXVsdC5pbmZvKHRleHQpO1xuICAgICAgfVxuICAgICAgdGhpcy5fX2V4dGVuc2lvbnMuc2V0KGV4dGVuc2lvbiwgZXh0T2JqKTtcbiAgICAgIHJldHVybiBleHRPYmo7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fZXh0ZW5zaW9ucy5nZXQoZXh0ZW5zaW9uKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIGEgY29tcHJlc3NlZCB0ZXh0dXJlIGV4dGVuc2lvbiB3aXRoIHZlbmRvciBwcmVmaXggc3VwcG9ydC5cbiAgICogQHBhcmFtIGV4dGVuc2lvbiAtIFRoZSBjb21wcmVzc2VkIHRleHR1cmUgZXh0ZW5zaW9uIHRvIHJldHJpZXZlXG4gICAqIEByZXR1cm5zIFRoZSBleHRlbnNpb24gb2JqZWN0IG9yIG51bGwgaWYgbm90IGF2YWlsYWJsZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldENvbXByZXNzZWRUZXh0dXJlRXh0ZW5zaW9uKGNvbmZpZzogQ29uZmlnLCBleHRlbnNpb246IFdlYkdMRXh0ZW5zaW9uRW51bSkge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsIGFzIFdlYkdMUmVuZGVyaW5nQ29udGV4dCB8IFdlYkdMMlJlbmRlcmluZ0NvbnRleHQ7XG5cbiAgICBpZiAoIXRoaXMuX19leHRlbnNpb25zLmhhcyhleHRlbnNpb24pKSB7XG4gICAgICBjb25zdCBleHRlbnNpb25OYW1lID0gZXh0ZW5zaW9uLnRvU3RyaW5nKCk7XG4gICAgICBjb25zdCBleHRPYmogPVxuICAgICAgICBnbC5nZXRFeHRlbnNpb24oZXh0ZW5zaW9uTmFtZSkgPz9cbiAgICAgICAgZ2wuZ2V0RXh0ZW5zaW9uKGBNT1pfJHtleHRlbnNpb25OYW1lfWApID8/XG4gICAgICAgIGdsLmdldEV4dGVuc2lvbihgV0VCS0lUXyR7ZXh0ZW5zaW9uTmFtZX1gKTtcblxuICAgICAgaWYgKGV4dE9iaiA9PSBudWxsICYmIGNvbmZpZy5jZ0FwaURlYnVnQ29uc29sZU91dHB1dCkge1xuICAgICAgICBjb25zdCB0ZXh0ID0gYCR7ZXh0ZW5zaW9uLnRvU3RyaW5nKCl9IE5vdCBBdmFpbGFibGUgaW4gdGhpcyBlbnZpcm9ubWVudGA7XG4gICAgICAgIExvZ2dlci5kZWZhdWx0LmluZm8odGV4dCk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICB0aGlzLl9fZXh0ZW5zaW9ucy5zZXQoZXh0ZW5zaW9uLCBleHRPYmopO1xuICAgICAgfVxuICAgICAgcmV0dXJuIGV4dE9iajtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX19leHRlbnNpb25zLmdldChleHRlbnNpb24pO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIHZpZXdwb3J0IHdpdGggb3B0aW1pemF0aW9uIHRvIGF2b2lkIHJlZHVuZGFudCBzdGF0ZSBjaGFuZ2VzLlxuICAgKiBAcGFyYW0gbGVmdCAtIExlZnQgY29vcmRpbmF0ZSBvZiB0aGUgdmlld3BvcnRcbiAgICogQHBhcmFtIHRvcCAtIFRvcCBjb29yZGluYXRlIG9mIHRoZSB2aWV3cG9ydFxuICAgKiBAcGFyYW0gd2lkdGggLSBXaWR0aCBvZiB0aGUgdmlld3BvcnRcbiAgICogQHBhcmFtIGhlaWdodCAtIEhlaWdodCBvZiB0aGUgdmlld3BvcnRcbiAgICovXG4gIHNldFZpZXdwb3J0KGxlZnQ6IG51bWJlciwgdG9wOiBudW1iZXIsIHdpZHRoOiBudW1iZXIsIGhlaWdodDogbnVtYmVyKTogdm9pZCB7XG4gICAgY29uc3QgZ2w6IGFueSA9IHRoaXMuX19nbDtcbiAgICBpZiAoXG4gICAgICB0aGlzLl9fdmlld3BvcnRfd2lkdGggIT09IHdpZHRoIHx8XG4gICAgICB0aGlzLl9fdmlld3BvcnRfaGVpZ2h0ICE9PSBoZWlnaHQgfHxcbiAgICAgIHRoaXMuX192aWV3cG9ydF9sZWZ0ICE9PSBsZWZ0IHx8XG4gICAgICB0aGlzLl9fdmlld3BvcnRfdG9wICE9PSB0b3BcbiAgICApIHtcbiAgICAgIGdsLnZpZXdwb3J0KGxlZnQsIHRvcCwgd2lkdGgsIGhlaWdodCk7XG4gICAgICB0aGlzLl9fdmlld3BvcnRfbGVmdCA9IGxlZnQ7XG4gICAgICB0aGlzLl9fdmlld3BvcnRfdG9wID0gdG9wO1xuICAgICAgdGhpcy5fX3ZpZXdwb3J0X3dpZHRoID0gd2lkdGg7XG4gICAgICB0aGlzLl9fdmlld3BvcnRfaGVpZ2h0ID0gaGVpZ2h0O1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSB2aWV3cG9ydCB1c2luZyBhIFZlY3RvcjQgd2l0aCBvcHRpbWl6YXRpb24gdG8gYXZvaWQgcmVkdW5kYW50IHN0YXRlIGNoYW5nZXMuXG4gICAqIEBwYXJhbSB2aWV3cG9ydCAtIFZlY3RvcjQgY29udGFpbmluZyBsZWZ0LCB0b3AsIHdpZHRoLCBhbmQgaGVpZ2h0XG4gICAqL1xuICBzZXRWaWV3cG9ydEFzVmVjdG9yNCh2aWV3cG9ydDogVmVjdG9yNCk6IHZvaWQge1xuICAgIGNvbnN0IGdsOiBhbnkgPSB0aGlzLl9fZ2w7XG4gICAgaWYgKFxuICAgICAgdGhpcy5fX3ZpZXdwb3J0X3dpZHRoICE9PSB2aWV3cG9ydC56IHx8XG4gICAgICB0aGlzLl9fdmlld3BvcnRfaGVpZ2h0ICE9PSB2aWV3cG9ydC53IHx8XG4gICAgICB0aGlzLl9fdmlld3BvcnRfbGVmdCAhPT0gdmlld3BvcnQueCB8fFxuICAgICAgdGhpcy5fX3ZpZXdwb3J0X3RvcCAhPT0gdmlld3BvcnQueVxuICAgICkge1xuICAgICAgZ2wudmlld3BvcnQodmlld3BvcnQueCwgdmlld3BvcnQueSwgdmlld3BvcnQueiwgdmlld3BvcnQudyk7XG4gICAgICB0aGlzLl9fdmlld3BvcnRfbGVmdCA9IHZpZXdwb3J0Lng7XG4gICAgICB0aGlzLl9fdmlld3BvcnRfdG9wID0gdmlld3BvcnQueTtcbiAgICAgIHRoaXMuX192aWV3cG9ydF93aWR0aCA9IHZpZXdwb3J0Lno7XG4gICAgICB0aGlzLl9fdmlld3BvcnRfaGVpZ2h0ID0gdmlld3BvcnQudztcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUmV0cmlldmVzIGFuZCBjYWNoZXMgdW5pZm9ybSBidWZmZXIgaW5mb3JtYXRpb24gZm9yIFdlYkdMMi5cbiAgICogVGhpcyBpbmNsdWRlcyBhbGlnbm1lbnQgcmVxdWlyZW1lbnRzIGFuZCBzaXplIGxpbWl0cy5cbiAgICovXG4gIHByaXZhdGUgX19nZXRVbmlmb3JtQnVmZmVySW5mbygpIHtcbiAgICBpZiAoIXRoaXMuaXNXZWJHTDIpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCBnbDogYW55ID0gdGhpcy5fX2dsO1xuICAgIGNvbnN0IG9mZnNldEFsaWdubWVudCA9IGdsLmdldFBhcmFtZXRlcihnbC5VTklGT1JNX0JVRkZFUl9PRkZTRVRfQUxJR05NRU5UKSBhcyBudW1iZXI7XG4gICAgY29uc3QgbWF4QmxvY2tTaXplID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLk1BWF9VTklGT1JNX0JMT0NLX1NJWkUpIGFzIG51bWJlcjtcbiAgICB0aGlzLl9fbWF4VmVydGV4VW5pZm9ybUJsb2NrcyA9IGdsLmdldFBhcmFtZXRlcihnbC5NQVhfVkVSVEVYX1VOSUZPUk1fQkxPQ0tTKSBhcyBudW1iZXI7XG4gICAgdGhpcy5fX21heEZyYWdtZW50VW5pZm9ybUJsb2NrcyA9IGdsLmdldFBhcmFtZXRlcihnbC5NQVhfRlJBR01FTlRfVU5JRk9STV9CTE9DS1MpIGFzIG51bWJlcjtcbiAgICB0aGlzLl9fbWF4Q29udmVudGlvblVuaWZvcm1CbG9ja3MgPSBNYXRoLm1pbih0aGlzLl9fbWF4VmVydGV4VW5pZm9ybUJsb2NrcywgdGhpcy5fX21heEZyYWdtZW50VW5pZm9ybUJsb2Nrcyk7XG4gICAgdGhpcy5fX2FsaWduZWRNYXhVbmlmb3JtQmxvY2tTaXplID0gbWF4QmxvY2tTaXplIC0gKG1heEJsb2NrU2l6ZSAlIG9mZnNldEFsaWdubWVudCk7XG4gICAgdGhpcy5fX3VuaWZvcm1CdWZmZXJPZmZzZXRBbGlnbm1lbnQgPSBvZmZzZXRBbGlnbm1lbnQ7XG4gICAgdGhpcy5fX21heFVuaWZvcm1CbG9ja1NpemUgPSBtYXhCbG9ja1NpemU7XG4gIH1cblxuICAvKipcbiAgICogUmV0cmlldmVzIGFuZCBjYWNoZXMgdGhlIG1heGltdW0gbnVtYmVyIG9mIHVuaWZvcm0gdmVjdG9ycyBmb3IgdmVydGV4IGFuZCBmcmFnbWVudCBzaGFkZXJzLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldE1heFVuaWZvcm1WZWN0b3JzKCkge1xuICAgIGNvbnN0IGdsID0gdGhpcy5nZXRSYXdDb250ZXh0KCk7XG4gICAgdGhpcy5fX21heFZlcnRleFVuaWZvcm1WZWN0b3JzID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLk1BWF9WRVJURVhfVU5JRk9STV9WRUNUT1JTKSBhcyBudW1iZXI7XG4gICAgdGhpcy5fX21heFZlcnRleFVuaWZvcm1WZWN0b3JzID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLk1BWF9WRVJURVhfVU5JRk9STV9WRUNUT1JTKSBhcyBudW1iZXI7XG4gIH1cblxuICAvKipcbiAgICogUmV0cmlldmVzIGFuZCBjYWNoZXMgdGhlIG1heGltdW0gdGV4dHVyZSBzaXplLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldE1heFRleHR1cmVTaXplKCkge1xuICAgIGNvbnN0IGdsID0gdGhpcy5nZXRSYXdDb250ZXh0KCk7XG4gICAgdGhpcy5fX21heFRleHR1cmVTaXplID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLk1BWF9URVhUVVJFX1NJWkUpIGFzIG51bWJlcjtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBtYXhpbXVtIHRleHR1cmUgc2l6ZS5cbiAgICogQHJldHVybnMgVGhlIG1heGltdW0gdGV4dHVyZSBzaXplXG4gICAqL1xuICBnZXRNYXhUZXh0dXJlU2l6ZSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX21heFRleHR1cmVTaXplO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIG1heGltdW0gbnVtYmVyIG9mIHVuaWZvcm0gYmxvY2tzIHRoYXQgY2FuIGJlIHVzZWQgaW4gYm90aCB2ZXJ0ZXggYW5kIGZyYWdtZW50IHNoYWRlcnMuXG4gICAqIEByZXR1cm5zIFRoZSBtaW5pbXVtIG9mIHZlcnRleCBhbmQgZnJhZ21lbnQgc2hhZGVyIHVuaWZvcm0gYmxvY2sgbGltaXRzXG4gICAqL1xuICBnZXRNYXhDb252ZW50aW9uVW5pZm9ybUJsb2NrcygpIHtcbiAgICByZXR1cm4gdGhpcy5fX21heENvbnZlbnRpb25Vbmlmb3JtQmxvY2tzO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIG1heGltdW0gdW5pZm9ybSBibG9jayBzaXplIGFsaWduZWQgdG8gdGhlIHJlcXVpcmVkIG9mZnNldCBhbGlnbm1lbnQuXG4gICAqIEByZXR1cm5zIFRoZSBhbGlnbmVkIG1heGltdW0gdW5pZm9ybSBibG9jayBzaXplIGluIGJ5dGVzXG4gICAqL1xuICBnZXRBbGlnbmVkTWF4VW5pZm9ybUJsb2NrU2l6ZSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX2FsaWduZWRNYXhVbmlmb3JtQmxvY2tTaXplO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIG1heGltdW0gbnVtYmVyIG9mIHVuaWZvcm0gdmVjdG9ycyBhdmFpbGFibGUgaW4gdmVydGV4IHNoYWRlcnMuXG4gICAqIEByZXR1cm5zIFRoZSBtYXhpbXVtIHZlcnRleCB1bmlmb3JtIHZlY3RvcnNcbiAgICovXG4gIGdldE1heFZlcnRleFVuaWZvcm1WZWN0b3JzKCkge1xuICAgIHJldHVybiB0aGlzLl9fbWF4VmVydGV4VW5pZm9ybVZlY3RvcnM7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgbWF4aW11bSBudW1iZXIgb2YgdW5pZm9ybSB2ZWN0b3JzIGF2YWlsYWJsZSBpbiBmcmFnbWVudCBzaGFkZXJzLlxuICAgKiBAcmV0dXJucyBUaGUgbWF4aW11bSBmcmFnbWVudCB1bmlmb3JtIHZlY3RvcnNcbiAgICovXG4gIGdldE1heEZyYWdtZW50VW5pZm9ybVZlY3RvcnMoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19tYXhGcmFnbWVudFVuaWZvcm1WZWN0b3JzO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgV2ViR0wgbWVtb3J5IHVzYWdlIGluZm9ybWF0aW9uIGlmIHRoZSBHTUFOX1dFQkdMX01FTU9SWSBleHRlbnNpb24gaXMgYXZhaWxhYmxlLlxuICAgKiBAcmV0dXJucyBNZW1vcnkgaW5mb3JtYXRpb24gb2JqZWN0IG9yIHVuZGVmaW5lZCBpZiBleHRlbnNpb24gaXMgbm90IGF2YWlsYWJsZVxuICAgKi9cbiAgZ2V0V2ViR0xNZW1vcnlJbmZvKCkge1xuICAgIGlmICh0aGlzLndlYmdsMkV4dEdtYW5XTSkge1xuICAgICAgY29uc3QgcmVzdWx0ID0gdGhpcy53ZWJnbDJFeHRHbWFuV00uZ2V0TWVtb3J5SW5mbygpO1xuICAgICAgcmV0dXJuIHJlc3VsdDtcbiAgICB9XG5cbiAgICByZXR1cm4gdW5kZWZpbmVkO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiBtdWx0aXZpZXcgcmVuZGVyaW5nIGlzIHN1cHBvcnRlZCBhbmQgZW5hYmxlZC5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiBtdWx0aXZpZXcgaXMgYXZhaWxhYmxlIGFuZCBlbmFibGVkIGZvciBXZWJWUlxuICAgKi9cbiAgaXNNdWx0aXZpZXcoY29uZmlnOiBDb25maWcpIHtcbiAgICByZXR1cm4gdGhpcy5fX2lzX211bHRpdmlldyAmJiBjb25maWcubXVsdGlWaWV3Rm9yV2ViVlI7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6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TyxLQUFLSyxNQUFrQixPQUFPO0FBQUEsRUFDdkM7QUFDRjsiLAogICJuYW1lcyI6IFsiX193ZWJnbFZlcnNpb24iLCAiX192aWV3cG9ydF9sZWZ0IiwgIl9fdmlld3BvcnRfdG9wIiwgIl9fdmlld3BvcnRfd2lkdGgiLCAiX192aWV3cG9ydF9oZWlnaHQiLCAiX19kZWZhdWx0X3ZpZXdwb3J0X2xlZnQiLCAiX19kZWZhdWx0X3ZpZXdwb3J0X3RvcCIsICJfX2RlZmF1bHRfdmlld3BvcnRfd2lkdGgiLCAiX19kZWZhdWx0X3ZpZXdwb3J0X2hlaWdodCIsICJfX2FsaWduZWRNYXhVbmlmb3JtQmxvY2tTaXplIiwgIl9fbWF4VmVydGV4VW5pZm9ybUJsb2NrcyIsICJfX21heEZyYWdtZW50VW5pZm9ybUJsb2NrcyIsICJfX21heENvbnZlbnRpb25Vbmlmb3JtQmxvY2tzIiwgIl9fdW5pZm9ybUJ1ZmZlck9mZnNldEFsaWdubWVudCIsICJfX21heFVuaWZvcm1CbG9ja1NpemUiLCAiX19tYXhWZXJ0ZXhVbmlmb3JtVmVjdG9ycyIsICJfX21heEZyYWdtZW50VW5pZm9ybVZlY3RvcnMiLCAiX19tYXhUZXh0dXJlU2l6ZSIsICJfX2V4dGVuc2lvbnMiLCAiX19nbCIsICJfX3RleHR1cmVVbml0cyIsICJfX2lzX211bHRpdmlldyIsICJfX2dldEV4dGVuc2lvbiIsICJfX2dldENvbXByZXNzZWRUZXh0dXJlRXh0ZW5zaW9uIiwgIl9fZ2V0VW5pZm9ybUJ1ZmZlckluZm8iLCAiX19nZXRNYXhVbmlmb3JtVmVjdG9ycyIsICJfX2dldE1heFRleHR1cmVTaXplIl0KfQo=
