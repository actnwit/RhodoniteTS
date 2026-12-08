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
    this.KD = 1;
    this.width = 0;
    this.height = 0;
    this.GD = 0;
    this.HD = 0;
    this.DD = 0;
    this.ED = 0;
    this.SD = 0;
    this.TD = 0;
    this.LD = 0;
    this.MD = 0;
    this.ND = INVALID_SIZE;
    this.OD = INVALID_SIZE;
    this.PD = INVALID_SIZE;
    this.QD = INVALID_SIZE;
    this.UD = INVALID_SIZE;
    this.VD = INVALID_SIZE;
    this.ID = INVALID_SIZE;
    this.WD = INVALID_SIZE;
    this.RD = INVALID_SIZE;
    this._isWebXRMode = false;
    /**
     * Cached results of getExtension / vendor-prefixed getExtension.
     * Values are WebGL extension API objects (distinct from WebGLResource: buffers, textures, programs, etc.).
     */
    this.FD = /* @__PURE__ */ new Map();
    this.pD = gl;
    this.BD = new WebGLTextureUnitState({ getContext: () => this.pD });
    this.width = canvas.width;
    this.height = canvas.height;
    this.canvas = canvas;
    this.DD = this.LD = this.width;
    this.ED = this.MD = this.height;
    this.JD = true;
    if (this.pD.constructor.name === "WebGL2RenderingContext") {
      this.KD = 2;
      this.webgl2ExtTFL = this.AD(config, WebGLExtension.TextureFloatLinear);
      this.webgl2ExtTHFL = this.AD(config, WebGLExtension.TextureHalfFloatLinear);
      this.webgl2ExtTFA = this.AD(config, WebGLExtension.TextureFilterAnisotropic);
      this.webgl2ExtCBF = this.AD(config, WebGLExtension.ColorBufferFloatWebGL2);
      this.webgl2ExtCBHF = this.AD(config, WebGLExtension.ColorBufferHalfFloatWebGL2);
      this.webgl2ExtCTAstc = this.CD(config, WebGLExtension.CompressedTextureAstc);
      this.webgl2ExtCTS3tc = this.CD(config, WebGLExtension.CompressedTextureS3tc);
      this.webgl2ExtCTPvrtc = this.CD(config, WebGLExtension.CompressedTexturePvrtc);
      this.webgl2ExtCTAtc = this.CD(config, WebGLExtension.CompressedTextureAtc);
      this.webgl2ExtCTEtc = this.CD(config, WebGLExtension.CompressedTextureEtc);
      this.webgl2ExtCTEtc1 = this.CD(config, WebGLExtension.CompressedTextureEtc1);
      this.webgl2ExtCTBptc = this.CD(config, WebGLExtension.CompressedTextureBptc);
      this.webgl2ExtMLTVIEW = this.AD(config, WebGLExtension.OculusMultiview);
      if (this.webgl2ExtMLTVIEW) {
        this.webgl2ExtMLTVIEW.is_multisample = true;
      } else {
        this.webgl2ExtMLTVIEW = this.AD(config, WebGLExtension.OvrMultiview2);
        if (this.webgl2ExtMLTVIEW) {
          this.webgl2ExtMLTVIEW.is_multisample = false;
        } else {
          if (config.cgApiDebugConsoleOutput) {
            Logger.default.info("OCULUS_multiview and OVR_multiview2 extensions are not supported");
          }
          this.JD = false;
        }
      }
      this.webgl2ExtClipCtrl = this.AD(config, WebGLExtension.ClipControl);
      this.webgl2ExtMD = this.AD(config, WebGLExtension.MultiDraw);
      if (config.cgApiDebugConsoleOutput) {
        this.webgl2ExtGmanWM = this.AD(config, WebGLExtension.GMAN_WEBGL_MEMORY);
      }
    }
    this.XD();
    this.YD();
    this.ZD();
  }
  /**
   * Gets the raw WebGL rendering context.
   * @returns The underlying WebGL context (WebGL1 or WebGL2)
   */
  getRawContext() {
    return this.pD;
  }
  /**
   * Gets the raw WebGL context cast as WebGL1.
   * @returns The underlying WebGL context as WebGL1 type
   */
  getRawContextAsWebGL1() {
    return this.pD;
  }
  /**
   * Gets the raw WebGL context cast as WebGL2.
   * @returns The underlying WebGL context as WebGL2 type
   */
  getRawContextAsWebGL2() {
    return this.pD;
  }
  /**
   * Gets the current viewport settings.
   * @returns A Vector4 containing viewport left, top, width, and height
   */
  get viewport() {
    return Vector4.fromCopyArray([
      this.GD,
      this.HD,
      this.DD,
      this.ED
    ]);
  }
  /**
   * Gets the default viewport settings.
   * @returns A Vector4 containing default viewport left, top, width, and height
   */
  get defaultViewport() {
    return Vector4.fromCopyArray([
      this.SD,
      this.TD,
      this.LD,
      this.MD
    ]);
  }
  /**
   * Checks if a WebGL1 extension is supported.
   * @param webGLExtension - The WebGL extension to check
   * @returns True if the extension is supported, false otherwise
   */
  isSupportWebGL1Extension(config, webGLExtension) {
    if (this.AD(config, webGLExtension)) {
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
    if (this.KD === 2) {
      return true;
    }
    return false;
  }
  /**
   * Creates a new vertex array object.
   * @returns A new WebGL vertex array object
   */
  createVertexArray() {
    return this.pD.createVertexArray();
  }
  /**
   * Deletes a vertex array object.
   * @param vertexArray - The vertex array object to delete
   */
  deleteVertexArray(vertexArray) {
    this.pD.deleteVertexArray(vertexArray);
  }
  /**
   * Binds a vertex array object.
   * @param vao - The vertex array object to bind, or null to unbind
   */
  bindVertexArray(vao) {
    this.pD.bindVertexArray(vao);
  }
  /**
   * Sets the divisor for instanced rendering for a vertex attribute.
   * @param index - The index of the vertex attribute
   * @param divisor - The divisor value (0 for per-vertex, 1+ for per-instance)
   */
  vertexAttribDivisor(index, divisor) {
    this.pD.vertexAttribDivisor(index, divisor);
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
    this.pD.drawElementsInstanced(primitiveMode, indexCount, type, offset, instanceCount);
  }
  /**
   * Draws arrays with instancing support.
   * @param primitiveMode - The primitive mode (GL_TRIANGLES, etc.)
   * @param first - The starting index in the enabled arrays
   * @param count - The number of vertices to draw
   * @param instanceCount - The number of instances to draw
   */
  drawArraysInstanced(primitiveMode, first, count, instanceCount) {
    this.pD.drawArraysInstanced(primitiveMode, first, count, instanceCount);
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
      this.pD.drawElementsInstanced(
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
      this.pD.drawArraysInstanced(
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
    const gl = this.pD;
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
    this.BD.bindTexture2D(activeTextureIndex, texture);
  }
  /** Binds a 2D array texture to a specific texture unit. */
  bindTexture2DArray(activeTextureIndex, texture) {
    this.BD.bindTexture2DArray(activeTextureIndex, texture);
  }
  /** Binds a sampler object to a specific texture unit. */
  bindTextureSampler(activeTextureIndex, sampler) {
    this.BD.bindTextureSampler(activeTextureIndex, sampler);
  }
  /** Binds a cube map texture to a specific texture unit. */
  bindTextureCube(activeTextureIndex, texture) {
    this.BD.bindTextureCube(activeTextureIndex, texture);
  }
  /** Unbinds a 2D texture from a specific texture unit. */
  unbindTexture2D(activeTextureIndex) {
    this.BD.unbindTexture2D(activeTextureIndex);
  }
  /** Unbinds a 2D array texture from a specific texture unit. */
  unbindTexture2DArray(activeTextureIndex) {
    this.BD.unbindTexture2DArray(activeTextureIndex);
  }
  /** Unbinds a cube map texture from a specific texture unit. */
  unbindTextureCube(activeTextureIndex) {
    this.BD.unbindTextureCube(activeTextureIndex);
  }
  /** Unbinds all currently bound textures from all texture units. */
  unbindTextures() {
    this.BD.unbindTextures();
  }
  /**
   * Gets a WebGL extension and caches it for future use.
   * @param config - The configuration for the WebGL context
   * @param extension - The extension to retrieve
   * @returns The extension object or null if not available
   */
  AD(config, extension) {
    const gl = this.pD;
    if (!this.FD.has(extension)) {
      const extObj = gl.getExtension(extension.toString());
      if (extObj == null && config.cgApiDebugConsoleOutput) {
        const text = `${extension.toString()} Not Available in this environment`;
        Logger.default.info(text);
      }
      this.FD.set(extension, extObj);
      return extObj;
    }
    return this.FD.get(extension);
  }
  /**
   * Gets a compressed texture extension with vendor prefix support.
   * @param extension - The compressed texture extension to retrieve
   * @returns The extension object or null if not available
   */
  CD(config, extension) {
    var _a, _b;
    const gl = this.pD;
    if (!this.FD.has(extension)) {
      const extensionName = extension.toString();
      const extObj = (_b = (_a = gl.getExtension(extensionName)) != null ? _a : gl.getExtension(`MOZ_${extensionName}`)) != null ? _b : gl.getExtension(`WEBKIT_${extensionName}`);
      if (extObj == null && config.cgApiDebugConsoleOutput) {
        const text = `${extension.toString()} Not Available in this environment`;
        Logger.default.info(text);
      } else {
        this.FD.set(extension, extObj);
      }
      return extObj;
    }
    return this.FD.get(extension);
  }
  /**
   * Sets the viewport with optimization to avoid redundant state changes.
   * @param left - Left coordinate of the viewport
   * @param top - Top coordinate of the viewport
   * @param width - Width of the viewport
   * @param height - Height of the viewport
   */
  setViewport(left, top, width, height) {
    const gl = this.pD;
    if (this.DD !== width || this.ED !== height || this.GD !== left || this.HD !== top) {
      gl.viewport(left, top, width, height);
      this.GD = left;
      this.HD = top;
      this.DD = width;
      this.ED = height;
    }
  }
  /**
   * Sets the viewport using a Vector4 with optimization to avoid redundant state changes.
   * @param viewport - Vector4 containing left, top, width, and height
   */
  setViewportAsVector4(viewport) {
    const gl = this.pD;
    if (this.DD !== viewport.z || this.ED !== viewport.w || this.GD !== viewport.x || this.HD !== viewport.y) {
      gl.viewport(viewport.x, viewport.y, viewport.z, viewport.w);
      this.GD = viewport.x;
      this.HD = viewport.y;
      this.DD = viewport.z;
      this.ED = viewport.w;
    }
  }
  /**
   * Retrieves and caches uniform buffer information for WebGL2.
   * This includes alignment requirements and size limits.
   */
  XD() {
    if (!this.isWebGL2) {
      return;
    }
    const gl = this.pD;
    const offsetAlignment = gl.getParameter(gl.UNIFORM_BUFFER_OFFSET_ALIGNMENT);
    const maxBlockSize = gl.getParameter(gl.MAX_UNIFORM_BLOCK_SIZE);
    this.OD = gl.getParameter(gl.MAX_VERTEX_UNIFORM_BLOCKS);
    this.PD = gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_BLOCKS);
    this.QD = Math.min(this.OD, this.PD);
    this.ND = maxBlockSize - maxBlockSize % offsetAlignment;
    this.UD = offsetAlignment;
    this.VD = maxBlockSize;
  }
  /**
   * Retrieves and caches the maximum number of uniform vectors for vertex and fragment shaders.
   */
  YD() {
    const gl = this.getRawContext();
    this.ID = gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS);
    this.ID = gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS);
  }
  /**
   * Retrieves and caches the maximum texture size.
   */
  ZD() {
    const gl = this.getRawContext();
    this.RD = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  }
  /**
   * Gets the maximum texture size.
   * @returns The maximum texture size
   */
  getMaxTextureSize() {
    return this.RD;
  }
  /**
   * Gets the maximum number of uniform blocks that can be used in both vertex and fragment shaders.
   * @returns The minimum of vertex and fragment shader uniform block limits
   */
  getMaxConventionUniformBlocks() {
    return this.QD;
  }
  /**
   * Gets the maximum uniform block size aligned to the required offset alignment.
   * @returns The aligned maximum uniform block size in bytes
   */
  getAlignedMaxUniformBlockSize() {
    return this.ND;
  }
  /**
   * Gets the maximum number of uniform vectors available in vertex shaders.
   * @returns The maximum vertex uniform vectors
   */
  getMaxVertexUniformVectors() {
    return this.ID;
  }
  /**
   * Gets the maximum number of uniform vectors available in fragment shaders.
   * @returns The maximum fragment uniform vectors
   */
  getMaxFragmentUniformVectors() {
    return this.WD;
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
    return this.JD && config.multiViewForWebVR;
  }
};
export {
  WebGLContextWrapper
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdsL2NvbnRleHQvV2ViR0xDb250ZXh0V3JhcHBlci50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBDb25maWcgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvcmUvQ29uZmlnJztcbmltcG9ydCB0eXBlIHsgUmVuZGVyQnVmZmVyVGFyZ2V0RW51bSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvUmVuZGVyQnVmZmVyVGFyZ2V0JztcbmltcG9ydCB7IFZlY3RvcjQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL21hdGgvVmVjdG9yNCc7XG5pbXBvcnQgeyBMb2dnZXIgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL21pc2MvTG9nZ2VyJztcbmltcG9ydCB0eXBlIHsgSW5kZXgsIFNpemUgfSBmcm9tICcuLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgeyBXZWJHTFRleHR1cmVVbml0U3RhdGUgfSBmcm9tICcuLi9idWZmZXJzL1dlYkdMVGV4dHVyZVVuaXRTdGF0ZSc7XG5pbXBvcnQgeyBXZWJHTEV4dGVuc2lvbiwgdHlwZSBXZWJHTEV4dGVuc2lvbkVudW0gfSBmcm9tICcuL1dlYkdMRXh0ZW5zaW9uJztcblxuY29uc3QgSU5WQUxJRF9TSVpFID0gLTE7XG5cbmludGVyZmFjZSBXRUJHTF9jb21wcmVzc2VkX3RleHR1cmVfZXRjIHtcbiAgcmVhZG9ubHkgQ09NUFJFU1NFRF9SR0JBOF9FVEMyX0VBQzogbnVtYmVyO1xufVxuaW50ZXJmYWNlIFdFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9icHRjIHtcbiAgcmVhZG9ubHkgQ09NUFJFU1NFRF9SR0JBX0JQVENfVU5PUk1fRVhUOiBudW1iZXI7XG59XG5cbi8qKiBQVlJUQyAob2Z0ZW4gZXhwb3NlZCB2aWEgV0VCS0lUXyBwcmVmaXgpOyBub3QgYWx3YXlzIHByZXNlbnQgaW4gVFMgRE9NIGxpYnMgKi9cbmludGVyZmFjZSBXRUJLSVRfV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX3B2cnRjIHtcbiAgcmVhZG9ubHkgQ09NUFJFU1NFRF9SR0JfUFZSVENfNEJQUFYxX0lNRzogbnVtYmVyO1xuICByZWFkb25seSBDT01QUkVTU0VEX1JHQl9QVlJUQ18yQlBQVjFfSU1HOiBudW1iZXI7XG4gIHJlYWRvbmx5IENPTVBSRVNTRURfUkdCQV9QVlJUQ180QlBQVjFfSU1HOiBudW1iZXI7XG4gIHJlYWRvbmx5IENPTVBSRVNTRURfUkdCQV9QVlJUQ18yQlBQVjFfSU1HOiBudW1iZXI7XG59XG5cbi8qKiBBVEMgY29tcHJlc3Npb24gKG1vYmlsZSk7IG5vdCBhbHdheXMgcHJlc2VudCBpbiBUUyBET00gbGlicyAqL1xuaW50ZXJmYWNlIFdFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9hdGMge1xuICByZWFkb25seSBDT01QUkVTU0VEX1JHQl9BVENfV0VCR0w6IG51bWJlcjtcbiAgcmVhZG9ubHkgQ09NUFJFU1NFRF9SR0JBX0FUQ19FWFBMSUNJVF9BTFBIQV9XRUJHTDogbnVtYmVyO1xuICByZWFkb25seSBDT01QUkVTU0VEX1JHQkFfQVRDX0lOVEVSUE9MQVRFRF9BTFBIQV9XRUJHTDogbnVtYmVyO1xufVxuXG5pbnRlcmZhY2UgV0VCR0xfbXVsdGl2aWV3IHtcbiAgZnJhbWVidWZmZXJUZXh0dXJlTXVsdGl2aWV3T1ZSKFxuICAgIHRhcmdldDogbnVtYmVyLFxuICAgIGF0dGFjaG1lbnQ6IG51bWJlcixcbiAgICB0ZXh0dXJlOiBXZWJHTFRleHR1cmUsXG4gICAgbGV2ZWw6IG51bWJlcixcbiAgICBiYXNlVmlld0luZGV4OiBudW1iZXIsXG4gICAgbnVtVmlld3M6IG51bWJlclxuICApOiB2b2lkO1xuICBmcmFtZWJ1ZmZlclRleHR1cmVNdWx0aXNhbXBsZU11bHRpdmlld09WUihcbiAgICB0YXJnZXQ6IG51bWJlcixcbiAgICBhdHRhY2htZW50OiBudW1iZXIsXG4gICAgdGV4dHVyZTogV2ViR0xUZXh0dXJlLFxuICAgIGxldmVsOiBudW1iZXIsXG4gICAgc2FtcGxlczogbnVtYmVyLFxuICAgIGJhc2VWaWV3SW5kZXg6IG51bWJlcixcbiAgICBudW1WaWV3czogbnVtYmVyXG4gICk6IHZvaWQ7XG4gIGlzX211bHRpc2FtcGxlOiBib29sZWFuO1xufVxuXG4vKipcbiAqIEEgd3JhcHBlciBjbGFzcyBmb3IgV2ViR0wgY29udGV4dCB0aGF0IHByb3ZpZGVzIGVuaGFuY2VkIGZ1bmN0aW9uYWxpdHkgYW5kIHN0YXRlIG1hbmFnZW1lbnQuXG4gKiBUaGlzIGNsYXNzIGhhbmRsZXMgV2ViR0wgc3RhdGUgb3B0aW1pemF0aW9uLCBleHRlbnNpb24gbWFuYWdlbWVudCwgYW5kIHByb3ZpZGVzIGNvbnZlbmllbmNlIG1ldGhvZHNcbiAqIGZvciBjb21tb24gV2ViR0wgb3BlcmF0aW9ucyB3aGlsZSBtYWludGFpbmluZyBjb21wYXRpYmlsaXR5IHdpdGggYm90aCBXZWJHTDEgYW5kIFdlYkdMMi5cbiAqL1xuZXhwb3J0IGNsYXNzIFdlYkdMQ29udGV4dFdyYXBwZXIge1xuICBfX2dsOiBXZWJHTDJSZW5kZXJpbmdDb250ZXh0O1xuICBfX3dlYmdsVmVyc2lvbiA9IDE7XG4gIHB1YmxpYyB3aWR0aDogU2l6ZSA9IDA7XG4gIHB1YmxpYyBoZWlnaHQ6IFNpemUgPSAwO1xuICBwdWJsaWMgcmVhZG9ubHkgY2FudmFzOiBIVE1MQ2FudmFzRWxlbWVudDtcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMUV4dFZBTz86IE9FU192ZXJ0ZXhfYXJyYXlfb2JqZWN0O1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wxRXh0SUE/OiBBTkdMRV9pbnN0YW5jZWRfYXJyYXlzO1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wxRXh0VEY/OiBPRVNfdGV4dHVyZV9mbG9hdDtcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMUV4dFRIRj86IE9FU190ZXh0dXJlX2hhbGZfZmxvYXQ7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDFFeHRURkw/OiBPRVNfdGV4dHVyZV9mbG9hdF9saW5lYXI7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDFFeHRUSEZMPzogT0VTX3RleHR1cmVfaGFsZl9mbG9hdF9saW5lYXI7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDFFeHRURkE/OiBFWFRfdGV4dHVyZV9maWx0ZXJfYW5pc290cm9waWM7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDFFeHRFSVVJPzogT0VTX2VsZW1lbnRfaW5kZXhfdWludDtcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMUV4dFNUTD86IEVYVF9zaGFkZXJfdGV4dHVyZV9sb2Q7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDFFeHREUlY/OiBPRVNfc3RhbmRhcmRfZGVyaXZhdGl2ZXM7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDFFeHREQj86IFdFQkdMX2RyYXdfYnVmZmVycztcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMUV4dEJNPzogRVhUX2JsZW5kX21pbm1heDtcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMUV4dENCRj86IFdFQkdMX2NvbG9yX2J1ZmZlcl9mbG9hdDtcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMUV4dENUQXN0Yz86IFdFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9hc3RjO1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wxRXh0Q1RTM3RjPzogV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX3MzdGM7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDFFeHRDVFB2cnRjPzogV0VCS0lUX1dFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9wdnJ0YztcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMUV4dENUQXRjPzogV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX2F0YztcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMUV4dENURXRjPzogV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX2V0YztcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMUV4dENURXRjMT86IFdFQkdMX2NvbXByZXNzZWRfdGV4dHVyZV9ldGMxO1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wxRXh0Q1RCcHRjPzogV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX2JwdGM7XG5cbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMkV4dFRGTD86IE9FU190ZXh0dXJlX2Zsb2F0X2xpbmVhcjtcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMkV4dFRIRkw/OiBPRVNfdGV4dHVyZV9oYWxmX2Zsb2F0X2xpbmVhcjtcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMkV4dFRGQT86IEVYVF90ZXh0dXJlX2ZpbHRlcl9hbmlzb3Ryb3BpYztcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMkV4dENCRj86IEVYVF9jb2xvcl9idWZmZXJfZmxvYXQ7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDJFeHRDQkhGPzogRVhUX2NvbG9yX2J1ZmZlcl9oYWxmX2Zsb2F0O1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wyRXh0Q1RBc3RjPzogV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX2FzdGM7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDJFeHRDVFMzdGM/OiBXRUJHTF9jb21wcmVzc2VkX3RleHR1cmVfczN0YztcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMkV4dENUUHZydGM/OiBXRUJLSVRfV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX3B2cnRjO1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wyRXh0Q1RBdGM/OiBXRUJHTF9jb21wcmVzc2VkX3RleHR1cmVfYXRjO1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wyRXh0Q1RFdGM/OiBXRUJHTF9jb21wcmVzc2VkX3RleHR1cmVfZXRjO1xuICBwdWJsaWMgcmVhZG9ubHkgd2ViZ2wyRXh0Q1RFdGMxPzogV0VCR0xfY29tcHJlc3NlZF90ZXh0dXJlX2V0YzE7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDJFeHRDVEJwdGM/OiBXRUJHTF9jb21wcmVzc2VkX3RleHR1cmVfYnB0YztcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMkV4dE1MVFZJRVc/OiBXRUJHTF9tdWx0aXZpZXc7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJnbDJFeHRDbGlwQ3RybD86IGFueTtcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMkV4dEdtYW5XTT86IGFueTtcbiAgcHVibGljIHJlYWRvbmx5IHdlYmdsMkV4dE1EPzogV0VCR0xfbXVsdGlfZHJhdyB8IG51bGw7XG5cbiAgcHJpdmF0ZSBfX3RleHR1cmVVbml0czogV2ViR0xUZXh0dXJlVW5pdFN0YXRlO1xuICBwcml2YXRlIF9fdmlld3BvcnRfbGVmdCA9IDA7XG4gIHByaXZhdGUgX192aWV3cG9ydF90b3AgPSAwO1xuICBwcml2YXRlIF9fdmlld3BvcnRfd2lkdGggPSAwO1xuICBwcml2YXRlIF9fdmlld3BvcnRfaGVpZ2h0ID0gMDtcbiAgcHJpdmF0ZSBfX2RlZmF1bHRfdmlld3BvcnRfbGVmdCA9IDA7XG4gIHByaXZhdGUgX19kZWZhdWx0X3ZpZXdwb3J0X3RvcCA9IDA7XG4gIHByaXZhdGUgX19kZWZhdWx0X3ZpZXdwb3J0X3dpZHRoID0gMDtcbiAgcHJpdmF0ZSBfX2RlZmF1bHRfdmlld3BvcnRfaGVpZ2h0ID0gMDtcbiAgcHJpdmF0ZSBfX2FsaWduZWRNYXhVbmlmb3JtQmxvY2tTaXplID0gSU5WQUxJRF9TSVpFO1xuICBwcml2YXRlIF9fbWF4VmVydGV4VW5pZm9ybUJsb2NrcyA9IElOVkFMSURfU0laRTtcbiAgcHJpdmF0ZSBfX21heEZyYWdtZW50VW5pZm9ybUJsb2NrcyA9IElOVkFMSURfU0laRTtcbiAgcHJpdmF0ZSBfX21heENvbnZlbnRpb25Vbmlmb3JtQmxvY2tzID0gSU5WQUxJRF9TSVpFO1xuICBwcml2YXRlIF9fdW5pZm9ybUJ1ZmZlck9mZnNldEFsaWdubWVudCA9IElOVkFMSURfU0laRTtcbiAgcHJpdmF0ZSBfX21heFVuaWZvcm1CbG9ja1NpemUgPSBJTlZBTElEX1NJWkU7XG4gIHByaXZhdGUgX19tYXhWZXJ0ZXhVbmlmb3JtVmVjdG9ycyA9IElOVkFMSURfU0laRTtcbiAgcHJpdmF0ZSBfX21heEZyYWdtZW50VW5pZm9ybVZlY3RvcnMgPSBJTlZBTElEX1NJWkU7XG4gIHByaXZhdGUgX19tYXhUZXh0dXJlU2l6ZTogU2l6ZSA9IElOVkFMSURfU0laRTtcbiAgcHJpdmF0ZSByZWFkb25seSBfX2lzX211bHRpdmlldzogYm9vbGVhbjtcbiAgX2lzV2ViWFJNb2RlID0gZmFsc2U7XG5cbiAgLyoqXG4gICAqIENhY2hlZCByZXN1bHRzIG9mIGdldEV4dGVuc2lvbiAvIHZlbmRvci1wcmVmaXhlZCBnZXRFeHRlbnNpb24uXG4gICAqIFZhbHVlcyBhcmUgV2ViR0wgZXh0ZW5zaW9uIEFQSSBvYmplY3RzIChkaXN0aW5jdCBmcm9tIFdlYkdMUmVzb3VyY2U6IGJ1ZmZlcnMsIHRleHR1cmVzLCBwcm9ncmFtcywgZXRjLikuXG4gICAqL1xuICBfX2V4dGVuc2lvbnM6IE1hcDxXZWJHTEV4dGVuc2lvbkVudW0sIG9iamVjdCB8IG51bGw+ID0gbmV3IE1hcCgpO1xuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgbmV3IFdlYkdMQ29udGV4dFdyYXBwZXIgaW5zdGFuY2UuXG4gICAqIEBwYXJhbSBjb25maWcgLSBUaGUgY29uZmlndXJhdGlvbiBmb3IgdGhlIFdlYkdMIGNvbnRleHRcbiAgICogQHBhcmFtIGdsIC0gVGhlIFdlYkdMMiByZW5kZXJpbmcgY29udGV4dCB0byB3cmFwXG4gICAqIEBwYXJhbSBjYW52YXMgLSBUaGUgSFRNTCBjYW52YXMgZWxlbWVudCBhc3NvY2lhdGVkIHdpdGggdGhlIGNvbnRleHRcbiAgICovXG4gIGNvbnN0cnVjdG9yKGNvbmZpZzogQ29uZmlnLCBnbDogV2ViR0wyUmVuZGVyaW5nQ29udGV4dCwgY2FudmFzOiBIVE1MQ2FudmFzRWxlbWVudCkge1xuICAgIHRoaXMuX19nbCA9IGdsO1xuICAgIHRoaXMuX190ZXh0dXJlVW5pdHMgPSBuZXcgV2ViR0xUZXh0dXJlVW5pdFN0YXRlKHsgZ2V0Q29udGV4dDogKCkgPT4gdGhpcy5fX2dsIH0pO1xuICAgIHRoaXMud2lkdGggPSBjYW52YXMud2lkdGg7XG4gICAgdGhpcy5oZWlnaHQgPSBjYW52YXMuaGVpZ2h0O1xuICAgIHRoaXMuY2FudmFzID0gY2FudmFzO1xuICAgIHRoaXMuX192aWV3cG9ydF93aWR0aCA9IHRoaXMuX19kZWZhdWx0X3ZpZXdwb3J0X3dpZHRoID0gdGhpcy53aWR0aDtcbiAgICB0aGlzLl9fdmlld3BvcnRfaGVpZ2h0ID0gdGhpcy5fX2RlZmF1bHRfdmlld3BvcnRfaGVpZ2h0ID0gdGhpcy5oZWlnaHQ7XG5cbiAgICB0aGlzLl9faXNfbXVsdGl2aWV3ID0gdHJ1ZTtcblxuICAgIGlmICh0aGlzLl9fZ2wuY29uc3RydWN0b3IubmFtZSA9PT0gJ1dlYkdMMlJlbmRlcmluZ0NvbnRleHQnKSB7XG4gICAgICB0aGlzLl9fd2ViZ2xWZXJzaW9uID0gMjtcbiAgICAgIHRoaXMud2ViZ2wyRXh0VEZMID0gdGhpcy5fX2dldEV4dGVuc2lvbihjb25maWcsIFdlYkdMRXh0ZW5zaW9uLlRleHR1cmVGbG9hdExpbmVhcik7XG4gICAgICB0aGlzLndlYmdsMkV4dFRIRkwgPSB0aGlzLl9fZ2V0RXh0ZW5zaW9uKGNvbmZpZywgV2ViR0xFeHRlbnNpb24uVGV4dHVyZUhhbGZGbG9hdExpbmVhcik7XG4gICAgICB0aGlzLndlYmdsMkV4dFRGQSA9IHRoaXMuX19nZXRFeHRlbnNpb24oY29uZmlnLCBXZWJHTEV4dGVuc2lvbi5UZXh0dXJlRmlsdGVyQW5pc290cm9waWMpO1xuICAgICAgdGhpcy53ZWJnbDJFeHRDQkYgPSB0aGlzLl9fZ2V0RXh0ZW5zaW9uKGNvbmZpZywgV2ViR0xFeHRlbnNpb24uQ29sb3JCdWZmZXJGbG9hdFdlYkdMMik7XG4gICAgICB0aGlzLndlYmdsMkV4dENCSEYgPSB0aGlzLl9fZ2V0RXh0ZW5zaW9uKGNvbmZpZywgV2ViR0xFeHRlbnNpb24uQ29sb3JCdWZmZXJIYWxmRmxvYXRXZWJHTDIpO1xuICAgICAgdGhpcy53ZWJnbDJFeHRDVEFzdGMgPSB0aGlzLl9fZ2V0Q29tcHJlc3NlZFRleHR1cmVFeHRlbnNpb24oY29uZmlnLCBXZWJHTEV4dGVuc2lvbi5Db21wcmVzc2VkVGV4dHVyZUFzdGMpO1xuICAgICAgdGhpcy53ZWJnbDJFeHRDVFMzdGMgPSB0aGlzLl9fZ2V0Q29tcHJlc3NlZFRleHR1cmVFeHRlbnNpb24oY29uZmlnLCBXZWJHTEV4dGVuc2lvbi5Db21wcmVzc2VkVGV4dHVyZVMzdGMpO1xuICAgICAgdGhpcy53ZWJnbDJFeHRDVFB2cnRjID0gdGhpcy5fX2dldENvbXByZXNzZWRUZXh0dXJlRXh0ZW5zaW9uKGNvbmZpZywgV2ViR0xFeHRlbnNpb24uQ29tcHJlc3NlZFRleHR1cmVQdnJ0Yyk7XG4gICAgICB0aGlzLndlYmdsMkV4dENUQXRjID0gdGhpcy5fX2dldENvbXByZXNzZWRUZXh0dXJlRXh0ZW5zaW9uKGNvbmZpZywgV2ViR0xFeHRlbnNpb24uQ29tcHJlc3NlZFRleHR1cmVBdGMpO1xuICAgICAgdGhpcy53ZWJnbDJFeHRDVEV0YyA9IHRoaXMuX19nZXRDb21wcmVzc2VkVGV4dHVyZUV4dGVuc2lvbihjb25maWcsIFdlYkdMRXh0ZW5zaW9uLkNvbXByZXNzZWRUZXh0dXJlRXRjKTtcbiAgICAgIHRoaXMud2ViZ2wyRXh0Q1RFdGMxID0gdGhpcy5fX2dldENvbXByZXNzZWRUZXh0dXJlRXh0ZW5zaW9uKGNvbmZpZywgV2ViR0xFeHRlbnNpb24uQ29tcHJlc3NlZFRleHR1cmVFdGMxKTtcbiAgICAgIHRoaXMud2ViZ2wyRXh0Q1RCcHRjID0gdGhpcy5fX2dldENvbXByZXNzZWRUZXh0dXJlRXh0ZW5zaW9uKGNvbmZpZywgV2ViR0xFeHRlbnNpb24uQ29tcHJlc3NlZFRleHR1cmVCcHRjKTtcbiAgICAgIHRoaXMud2ViZ2wyRXh0TUxUVklFVyA9IHRoaXMuX19nZXRFeHRlbnNpb24oY29uZmlnLCBXZWJHTEV4dGVuc2lvbi5PY3VsdXNNdWx0aXZpZXcpO1xuICAgICAgaWYgKHRoaXMud2ViZ2wyRXh0TUxUVklFVykge1xuICAgICAgICB0aGlzLndlYmdsMkV4dE1MVFZJRVcuaXNfbXVsdGlzYW1wbGUgPSB0cnVlO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdGhpcy53ZWJnbDJFeHRNTFRWSUVXID0gdGhpcy5fX2dldEV4dGVuc2lvbihjb25maWcsIFdlYkdMRXh0ZW5zaW9uLk92ck11bHRpdmlldzIpO1xuICAgICAgICBpZiAodGhpcy53ZWJnbDJFeHRNTFRWSUVXKSB7XG4gICAgICAgICAgdGhpcy53ZWJnbDJFeHRNTFRWSUVXLmlzX211bHRpc2FtcGxlID0gZmFsc2U7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgaWYgKGNvbmZpZy5jZ0FwaURlYnVnQ29uc29sZU91dHB1dCkge1xuICAgICAgICAgICAgTG9nZ2VyLmRlZmF1bHQuaW5mbygnT0NVTFVTX211bHRpdmlldyBhbmQgT1ZSX211bHRpdmlldzIgZXh0ZW5zaW9ucyBhcmUgbm90IHN1cHBvcnRlZCcpO1xuICAgICAgICAgIH1cbiAgICAgICAgICB0aGlzLl9faXNfbXVsdGl2aWV3ID0gZmFsc2U7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIHRoaXMud2ViZ2wyRXh0Q2xpcEN0cmwgPSB0aGlzLl9fZ2V0RXh0ZW5zaW9uKGNvbmZpZywgV2ViR0xFeHRlbnNpb24uQ2xpcENvbnRyb2wpO1xuICAgICAgdGhpcy53ZWJnbDJFeHRNRCA9IHRoaXMuX19nZXRFeHRlbnNpb24oY29uZmlnLCBXZWJHTEV4dGVuc2lvbi5NdWx0aURyYXcpIGFzIFdFQkdMX211bHRpX2RyYXcgfCBudWxsO1xuICAgICAgaWYgKGNvbmZpZy5jZ0FwaURlYnVnQ29uc29sZU91dHB1dCkge1xuICAgICAgICB0aGlzLndlYmdsMkV4dEdtYW5XTSA9IHRoaXMuX19nZXRFeHRlbnNpb24oY29uZmlnLCBXZWJHTEV4dGVuc2lvbi5HTUFOX1dFQkdMX01FTU9SWSk7XG4gICAgICB9XG4gICAgfVxuICAgIHRoaXMuX19nZXRVbmlmb3JtQnVmZmVySW5mbygpO1xuICAgIHRoaXMuX19nZXRNYXhVbmlmb3JtVmVjdG9ycygpO1xuICAgIHRoaXMuX19nZXRNYXhUZXh0dXJlU2l6ZSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHJhdyBXZWJHTCByZW5kZXJpbmcgY29udGV4dC5cbiAgICogQHJldHVybnMgVGhlIHVuZGVybHlpbmcgV2ViR0wgY29udGV4dCAoV2ViR0wxIG9yIFdlYkdMMilcbiAgICovXG4gIGdldFJhd0NvbnRleHQoKTogV2ViR0xSZW5kZXJpbmdDb250ZXh0IHwgV2ViR0wyUmVuZGVyaW5nQ29udGV4dCB7XG4gICAgcmV0dXJuIHRoaXMuX19nbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSByYXcgV2ViR0wgY29udGV4dCBjYXN0IGFzIFdlYkdMMS5cbiAgICogQHJldHVybnMgVGhlIHVuZGVybHlpbmcgV2ViR0wgY29udGV4dCBhcyBXZWJHTDEgdHlwZVxuICAgKi9cbiAgZ2V0UmF3Q29udGV4dEFzV2ViR0wxKCk6IFdlYkdMUmVuZGVyaW5nQ29udGV4dCB7XG4gICAgcmV0dXJuIHRoaXMuX19nbCBhcyBXZWJHTFJlbmRlcmluZ0NvbnRleHQ7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgcmF3IFdlYkdMIGNvbnRleHQgY2FzdCBhcyBXZWJHTDIuXG4gICAqIEByZXR1cm5zIFRoZSB1bmRlcmx5aW5nIFdlYkdMIGNvbnRleHQgYXMgV2ViR0wyIHR5cGVcbiAgICovXG4gIGdldFJhd0NvbnRleHRBc1dlYkdMMigpOiBXZWJHTDJSZW5kZXJpbmdDb250ZXh0IHtcbiAgICByZXR1cm4gdGhpcy5fX2dsIGFzIFdlYkdMMlJlbmRlcmluZ0NvbnRleHQ7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY3VycmVudCB2aWV3cG9ydCBzZXR0aW5ncy5cbiAgICogQHJldHVybnMgQSBWZWN0b3I0IGNvbnRhaW5pbmcgdmlld3BvcnQgbGVmdCwgdG9wLCB3aWR0aCwgYW5kIGhlaWdodFxuICAgKi9cbiAgZ2V0IHZpZXdwb3J0KCkge1xuICAgIHJldHVybiBWZWN0b3I0LmZyb21Db3B5QXJyYXkoW1xuICAgICAgdGhpcy5fX3ZpZXdwb3J0X2xlZnQsXG4gICAgICB0aGlzLl9fdmlld3BvcnRfdG9wLFxuICAgICAgdGhpcy5fX3ZpZXdwb3J0X3dpZHRoLFxuICAgICAgdGhpcy5fX3ZpZXdwb3J0X2hlaWdodCxcbiAgICBdKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBkZWZhdWx0IHZpZXdwb3J0IHNldHRpbmdzLlxuICAgKiBAcmV0dXJucyBBIFZlY3RvcjQgY29udGFpbmluZyBkZWZhdWx0IHZpZXdwb3J0IGxlZnQsIHRvcCwgd2lkdGgsIGFuZCBoZWlnaHRcbiAgICovXG4gIGdldCBkZWZhdWx0Vmlld3BvcnQoKSB7XG4gICAgcmV0dXJuIFZlY3RvcjQuZnJvbUNvcHlBcnJheShbXG4gICAgICB0aGlzLl9fZGVmYXVsdF92aWV3cG9ydF9sZWZ0LFxuICAgICAgdGhpcy5fX2RlZmF1bHRfdmlld3BvcnRfdG9wLFxuICAgICAgdGhpcy5fX2RlZmF1bHRfdmlld3BvcnRfd2lkdGgsXG4gICAgICB0aGlzLl9fZGVmYXVsdF92aWV3cG9ydF9oZWlnaHQsXG4gICAgXSk7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIGEgV2ViR0wxIGV4dGVuc2lvbiBpcyBzdXBwb3J0ZWQuXG4gICAqIEBwYXJhbSB3ZWJHTEV4dGVuc2lvbiAtIFRoZSBXZWJHTCBleHRlbnNpb24gdG8gY2hlY2tcbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgZXh0ZW5zaW9uIGlzIHN1cHBvcnRlZCwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBpc1N1cHBvcnRXZWJHTDFFeHRlbnNpb24oY29uZmlnOiBDb25maWcsIHdlYkdMRXh0ZW5zaW9uOiBXZWJHTEV4dGVuc2lvbkVudW0pIHtcbiAgICBpZiAodGhpcy5fX2dldEV4dGVuc2lvbihjb25maWcsIHdlYkdMRXh0ZW5zaW9uKSkge1xuICAgICAgcmV0dXJuIHRydWU7XG4gICAgfVxuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgYSBXZWJHTDEgZXh0ZW5zaW9uIGlzIG5vdCBzdXBwb3J0ZWQuXG4gICAqIEBwYXJhbSB3ZWJHTEV4dGVuc2lvbiAtIFRoZSBXZWJHTCBleHRlbnNpb24gdG8gY2hlY2tcbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgZXh0ZW5zaW9uIGlzIG5vdCBzdXBwb3J0ZWQsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgaXNOb3RTdXBwb3J0V2ViR0wxRXh0ZW5zaW9uKGNvbmZpZzogQ29uZmlnLCB3ZWJHTEV4dGVuc2lvbjogV2ViR0xFeHRlbnNpb25FbnVtKSB7XG4gICAgcmV0dXJuICF0aGlzLmlzU3VwcG9ydFdlYkdMMUV4dGVuc2lvbihjb25maWcsIHdlYkdMRXh0ZW5zaW9uKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUeXBlIGd1YXJkIHRvIGNoZWNrIGlmIHRoZSBjb250ZXh0IGlzIFdlYkdMMi5cbiAgICogQHBhcmFtIGdsIC0gVGhlIFdlYkdMIGNvbnRleHQgdG8gY2hlY2tcbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgY29udGV4dCBpcyBXZWJHTDIsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgZ2V0SXNXZWJHTDIoZ2w6IFdlYkdMUmVuZGVyaW5nQ29udGV4dCB8IFdlYkdMMlJlbmRlcmluZ0NvbnRleHQpOiBnbCBpcyBXZWJHTDJSZW5kZXJpbmdDb250ZXh0IHtcbiAgICByZXR1cm4gdGhpcy5pc1dlYkdMMjtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhlIGN1cnJlbnQgY29udGV4dCBpcyBXZWJHTDIuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgV2ViR0wyLCBmYWxzZSBpZiBXZWJHTDFcbiAgICovXG4gIGdldCBpc1dlYkdMMigpIHtcbiAgICBpZiAodGhpcy5fX3dlYmdsVmVyc2lvbiA9PT0gMikge1xuICAgICAgcmV0dXJuIHRydWU7XG4gICAgfVxuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgbmV3IHZlcnRleCBhcnJheSBvYmplY3QuXG4gICAqIEByZXR1cm5zIEEgbmV3IFdlYkdMIHZlcnRleCBhcnJheSBvYmplY3RcbiAgICovXG4gIGNyZWF0ZVZlcnRleEFycmF5KCkge1xuICAgIHJldHVybiB0aGlzLl9fZ2wuY3JlYXRlVmVydGV4QXJyYXkoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZWxldGVzIGEgdmVydGV4IGFycmF5IG9iamVjdC5cbiAgICogQHBhcmFtIHZlcnRleEFycmF5IC0gVGhlIHZlcnRleCBhcnJheSBvYmplY3QgdG8gZGVsZXRlXG4gICAqL1xuICBkZWxldGVWZXJ0ZXhBcnJheSh2ZXJ0ZXhBcnJheTogV2ViR0xWZXJ0ZXhBcnJheU9iamVjdCB8IFdlYkdMVmVydGV4QXJyYXlPYmplY3RPRVMpIHtcbiAgICB0aGlzLl9fZ2wuZGVsZXRlVmVydGV4QXJyYXkodmVydGV4QXJyYXkpO1xuICB9XG5cbiAgLyoqXG4gICAqIEJpbmRzIGEgdmVydGV4IGFycmF5IG9iamVjdC5cbiAgICogQHBhcmFtIHZhbyAtIFRoZSB2ZXJ0ZXggYXJyYXkgb2JqZWN0IHRvIGJpbmQsIG9yIG51bGwgdG8gdW5iaW5kXG4gICAqL1xuICBiaW5kVmVydGV4QXJyYXkodmFvOiBXZWJHTFZlcnRleEFycmF5T2JqZWN0T0VTIHwgbnVsbCkge1xuICAgIHRoaXMuX19nbC5iaW5kVmVydGV4QXJyYXkodmFvKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBkaXZpc29yIGZvciBpbnN0YW5jZWQgcmVuZGVyaW5nIGZvciBhIHZlcnRleCBhdHRyaWJ1dGUuXG4gICAqIEBwYXJhbSBpbmRleCAtIFRoZSBpbmRleCBvZiB0aGUgdmVydGV4IGF0dHJpYnV0ZVxuICAgKiBAcGFyYW0gZGl2aXNvciAtIFRoZSBkaXZpc29yIHZhbHVlICgwIGZvciBwZXItdmVydGV4LCAxKyBmb3IgcGVyLWluc3RhbmNlKVxuICAgKi9cbiAgdmVydGV4QXR0cmliRGl2aXNvcihpbmRleDogbnVtYmVyLCBkaXZpc29yOiBudW1iZXIpIHtcbiAgICB0aGlzLl9fZ2wudmVydGV4QXR0cmliRGl2aXNvcihpbmRleCwgZGl2aXNvcik7XG4gIH1cblxuICAvKipcbiAgICogRHJhd3MgZWxlbWVudHMgd2l0aCBpbnN0YW5jaW5nIHN1cHBvcnQuXG4gICAqIEBwYXJhbSBwcmltaXRpdmVNb2RlIC0gVGhlIHByaW1pdGl2ZSBtb2RlIChHTF9UUklBTkdMRVMsIGV0Yy4pXG4gICAqIEBwYXJhbSBpbmRleENvdW50IC0gVGhlIG51bWJlciBvZiBpbmRpY2VzIHRvIGRyYXdcbiAgICogQHBhcmFtIHR5cGUgLSBUaGUgdHlwZSBvZiB0aGUgaW5kZXggdmFsdWVzXG4gICAqIEBwYXJhbSBvZmZzZXQgLSBUaGUgb2Zmc2V0IGluIHRoZSBpbmRleCBidWZmZXJcbiAgICogQHBhcmFtIGluc3RhbmNlQ291bnQgLSBUaGUgbnVtYmVyIG9mIGluc3RhbmNlcyB0byBkcmF3XG4gICAqL1xuICBkcmF3RWxlbWVudHNJbnN0YW5jZWQoXG4gICAgcHJpbWl0aXZlTW9kZTogbnVtYmVyLFxuICAgIGluZGV4Q291bnQ6IG51bWJlcixcbiAgICB0eXBlOiBudW1iZXIsXG4gICAgb2Zmc2V0OiBudW1iZXIsXG4gICAgaW5zdGFuY2VDb3VudDogbnVtYmVyXG4gICkge1xuICAgIHRoaXMuX19nbC5kcmF3RWxlbWVudHNJbnN0YW5jZWQocHJpbWl0aXZlTW9kZSwgaW5kZXhDb3VudCwgdHlwZSwgb2Zmc2V0LCBpbnN0YW5jZUNvdW50KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEcmF3cyBhcnJheXMgd2l0aCBpbnN0YW5jaW5nIHN1cHBvcnQuXG4gICAqIEBwYXJhbSBwcmltaXRpdmVNb2RlIC0gVGhlIHByaW1pdGl2ZSBtb2RlIChHTF9UUklBTkdMRVMsIGV0Yy4pXG4gICAqIEBwYXJhbSBmaXJzdCAtIFRoZSBzdGFydGluZyBpbmRleCBpbiB0aGUgZW5hYmxlZCBhcnJheXNcbiAgICogQHBhcmFtIGNvdW50IC0gVGhlIG51bWJlciBvZiB2ZXJ0aWNlcyB0byBkcmF3XG4gICAqIEBwYXJhbSBpbnN0YW5jZUNvdW50IC0gVGhlIG51bWJlciBvZiBpbnN0YW5jZXMgdG8gZHJhd1xuICAgKi9cbiAgZHJhd0FycmF5c0luc3RhbmNlZChwcmltaXRpdmVNb2RlOiBudW1iZXIsIGZpcnN0OiBudW1iZXIsIGNvdW50OiBudW1iZXIsIGluc3RhbmNlQ291bnQ6IG51bWJlcikge1xuICAgIHRoaXMuX19nbC5kcmF3QXJyYXlzSW5zdGFuY2VkKHByaW1pdGl2ZU1vZGUsIGZpcnN0LCBjb3VudCwgaW5zdGFuY2VDb3VudCk7XG4gIH1cblxuICAvKipcbiAgICogSXNzdWVzIG11bHRpcGxlIGluc3RhbmNlZCBpbmRleGVkIGRyYXdzIHdpdGggb25lIGNhbGwgd2hlbiBXRUJHTF9tdWx0aV9kcmF3IGlzIGF2YWlsYWJsZS5cbiAgICogRmFsbHMgYmFjayB0byBpbmRpdmlkdWFsIGRyYXdFbGVtZW50c0luc3RhbmNlZCBjYWxscyBvdGhlcndpc2UuXG4gICAqIFRoZSBvZmZzZXRzIGFyZSBieXRlIG9mZnNldHMgaW50byB0aGUgY3VycmVudGx5IGJvdW5kIGVsZW1lbnQgYXJyYXkgYnVmZmVyLlxuICAgKi9cbiAgbXVsdGlEcmF3RWxlbWVudHNJbnN0YW5jZWQoXG4gICAgcHJpbWl0aXZlTW9kZTogbnVtYmVyLFxuICAgIGNvdW50czogSW50MzJBcnJheSxcbiAgICBjb3VudHNPZmZzZXQ6IG51bWJlcixcbiAgICB0eXBlOiBudW1iZXIsXG4gICAgb2Zmc2V0czogSW50MzJBcnJheSxcbiAgICBvZmZzZXRzT2Zmc2V0OiBudW1iZXIsXG4gICAgaW5zdGFuY2VDb3VudHM6IEludDMyQXJyYXksXG4gICAgaW5zdGFuY2VDb3VudHNPZmZzZXQ6IG51bWJlcixcbiAgICBkcmF3Y291bnQ6IG51bWJlclxuICApIHtcbiAgICBjb25zdCBleHQgPSB0aGlzLndlYmdsMkV4dE1EO1xuICAgIGlmIChleHQgIT0gbnVsbCkge1xuICAgICAgZXh0Lm11bHRpRHJhd0VsZW1lbnRzSW5zdGFuY2VkV0VCR0woXG4gICAgICAgIHByaW1pdGl2ZU1vZGUsXG4gICAgICAgIGNvdW50cyxcbiAgICAgICAgY291bnRzT2Zmc2V0LFxuICAgICAgICB0eXBlLFxuICAgICAgICBvZmZzZXRzLFxuICAgICAgICBvZmZzZXRzT2Zmc2V0LFxuICAgICAgICBpbnN0YW5jZUNvdW50cyxcbiAgICAgICAgaW5zdGFuY2VDb3VudHNPZmZzZXQsXG4gICAgICAgIGRyYXdjb3VudFxuICAgICAgKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBkcmF3Y291bnQ7IGkrKykge1xuICAgICAgdGhpcy5fX2dsLmRyYXdFbGVtZW50c0luc3RhbmNlZChcbiAgICAgICAgcHJpbWl0aXZlTW9kZSxcbiAgICAgICAgY291bnRzW2NvdW50c09mZnNldCArIGldLFxuICAgICAgICB0eXBlLFxuICAgICAgICBvZmZzZXRzW29mZnNldHNPZmZzZXQgKyBpXSxcbiAgICAgICAgaW5zdGFuY2VDb3VudHNbaW5zdGFuY2VDb3VudHNPZmZzZXQgKyBpXVxuICAgICAgKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogSXNzdWVzIG11bHRpcGxlIGluc3RhbmNlZCBub24taW5kZXhlZCBkcmF3cyB3aXRoIG9uZSBjYWxsIHdoZW4gV0VCR0xfbXVsdGlfZHJhdyBpcyBhdmFpbGFibGUuXG4gICAqIEZhbGxzIGJhY2sgdG8gaW5kaXZpZHVhbCBkcmF3QXJyYXlzSW5zdGFuY2VkIGNhbGxzIG90aGVyd2lzZS5cbiAgICovXG4gIG11bHRpRHJhd0FycmF5c0luc3RhbmNlZChcbiAgICBwcmltaXRpdmVNb2RlOiBudW1iZXIsXG4gICAgZmlyc3RzOiBJbnQzMkFycmF5LFxuICAgIGZpcnN0c09mZnNldDogbnVtYmVyLFxuICAgIGNvdW50czogSW50MzJBcnJheSxcbiAgICBjb3VudHNPZmZzZXQ6IG51bWJlcixcbiAgICBpbnN0YW5jZUNvdW50czogSW50MzJBcnJheSxcbiAgICBpbnN0YW5jZUNvdW50c09mZnNldDogbnVtYmVyLFxuICAgIGRyYXdjb3VudDogbnVtYmVyXG4gICkge1xuICAgIGNvbnN0IGV4dCA9IHRoaXMud2ViZ2wyRXh0TUQ7XG4gICAgaWYgKGV4dCAhPSBudWxsKSB7XG4gICAgICBleHQubXVsdGlEcmF3QXJyYXlzSW5zdGFuY2VkV0VCR0woXG4gICAgICAgIHByaW1pdGl2ZU1vZGUsXG4gICAgICAgIGZpcnN0cyxcbiAgICAgICAgZmlyc3RzT2Zmc2V0LFxuICAgICAgICBjb3VudHMsXG4gICAgICAgIGNvdW50c09mZnNldCxcbiAgICAgICAgaW5zdGFuY2VDb3VudHMsXG4gICAgICAgIGluc3RhbmNlQ291bnRzT2Zmc2V0LFxuICAgICAgICBkcmF3Y291bnRcbiAgICAgICk7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgZHJhd2NvdW50OyBpKyspIHtcbiAgICAgIHRoaXMuX19nbC5kcmF3QXJyYXlzSW5zdGFuY2VkKFxuICAgICAgICBwcmltaXRpdmVNb2RlLFxuICAgICAgICBmaXJzdHNbZmlyc3RzT2Zmc2V0ICsgaV0sXG4gICAgICAgIGNvdW50c1tjb3VudHNPZmZzZXQgKyBpXSxcbiAgICAgICAgaW5zdGFuY2VDb3VudHNbaW5zdGFuY2VDb3VudHNPZmZzZXQgKyBpXVxuICAgICAgKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY29sb3IgYXR0YWNobWVudCBjb25zdGFudCBmb3IgYSBnaXZlbiBpbmRleC5cbiAgICogQHBhcmFtIGluZGV4IC0gVGhlIGF0dGFjaG1lbnQgaW5kZXhcbiAgICogQHJldHVybnMgVGhlIFdlYkdMIGNvbG9yIGF0dGFjaG1lbnQgY29uc3RhbnRcbiAgICovXG4gIGNvbG9yQXR0YWNobWVudChpbmRleDogSW5kZXgpIHtcbiAgICByZXR1cm4gMHg4Y2UwICsgaW5kZXg7IC8vIEdMX0NPTE9SX0FUVEFDSE1FTlQwID0gMHg4Y2UwXG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgZHJhdyBidWZmZXJzIGZvciBtdWx0aXBsZSByZW5kZXIgdGFyZ2V0cy5cbiAgICogQHBhcmFtIGJ1ZmZlcnMgLSBBcnJheSBvZiByZW5kZXIgYnVmZmVyIHRhcmdldHMgdG8gZHJhdyB0b1xuICAgKi9cbiAgZHJhd0J1ZmZlcnMoYnVmZmVyczogUmVuZGVyQnVmZmVyVGFyZ2V0RW51bVtdKSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2wgYXMgV2ViR0wyUmVuZGVyaW5nQ29udGV4dDtcbiAgICBpZiAoYnVmZmVycy5sZW5ndGggPT09IDApIHtcbiAgICAgIGdsLmRyYXdCdWZmZXJzKFtnbC5OT05FXSk7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IGJ1ZmZlciA9IGJ1ZmZlcnNbMF0ud2ViR0xDb25zdGFudFZhbHVlKCk7XG4gICAgZ2wuZHJhd0J1ZmZlcnMoXG4gICAgICBidWZmZXJzLm1hcChidWYgPT4ge1xuICAgICAgICByZXR1cm4gYnVmLndlYkdMQ29uc3RhbnRWYWx1ZSgpO1xuICAgICAgfSlcbiAgICApO1xuXG4gICAgaWYgKGJ1ZmZlciA9PT0gZ2wuTk9ORSB8fCBidWZmZXJzLmxlbmd0aCA9PT0gMCkge1xuICAgICAgZ2wuY29sb3JNYXNrKGZhbHNlLCBmYWxzZSwgZmFsc2UsIGZhbHNlKTtcbiAgICB9IGVsc2Uge1xuICAgICAgZ2wuY29sb3JNYXNrKHRydWUsIHRydWUsIHRydWUsIHRydWUpO1xuICAgIH1cbiAgfVxuXG4gIC8qKiBCaW5kcyBhIDJEIHRleHR1cmUgdG8gYSBzcGVjaWZpYyB0ZXh0dXJlIHVuaXQuICovXG4gIGJpbmRUZXh0dXJlMkQoYWN0aXZlVGV4dHVyZUluZGV4OiBJbmRleCwgdGV4dHVyZTogV2ViR0xUZXh0dXJlKSB7XG4gICAgdGhpcy5fX3RleHR1cmVVbml0cy5iaW5kVGV4dHVyZTJEKGFjdGl2ZVRleHR1cmVJbmRleCwgdGV4dHVyZSk7XG4gIH1cblxuICAvKiogQmluZHMgYSAyRCBhcnJheSB0ZXh0dXJlIHRvIGEgc3BlY2lmaWMgdGV4dHVyZSB1bml0LiAqL1xuICBiaW5kVGV4dHVyZTJEQXJyYXkoYWN0aXZlVGV4dHVyZUluZGV4OiBJbmRleCwgdGV4dHVyZTogV2ViR0xUZXh0dXJlKSB7XG4gICAgdGhpcy5fX3RleHR1cmVVbml0cy5iaW5kVGV4dHVyZTJEQXJyYXkoYWN0aXZlVGV4dHVyZUluZGV4LCB0ZXh0dXJlKTtcbiAgfVxuXG4gIC8qKiBCaW5kcyBhIHNhbXBsZXIgb2JqZWN0IHRvIGEgc3BlY2lmaWMgdGV4dHVyZSB1bml0LiAqL1xuICBiaW5kVGV4dHVyZVNhbXBsZXIoYWN0aXZlVGV4dHVyZUluZGV4OiBJbmRleCwgc2FtcGxlcjogV2ViR0xTYW1wbGVyKSB7XG4gICAgdGhpcy5fX3RleHR1cmVVbml0cy5iaW5kVGV4dHVyZVNhbXBsZXIoYWN0aXZlVGV4dHVyZUluZGV4LCBzYW1wbGVyKTtcbiAgfVxuXG4gIC8qKiBCaW5kcyBhIGN1YmUgbWFwIHRleHR1cmUgdG8gYSBzcGVjaWZpYyB0ZXh0dXJlIHVuaXQuICovXG4gIGJpbmRUZXh0dXJlQ3ViZShhY3RpdmVUZXh0dXJlSW5kZXg6IEluZGV4LCB0ZXh0dXJlOiBXZWJHTFRleHR1cmUpIHtcbiAgICB0aGlzLl9fdGV4dHVyZVVuaXRzLmJpbmRUZXh0dXJlQ3ViZShhY3RpdmVUZXh0dXJlSW5kZXgsIHRleHR1cmUpO1xuICB9XG5cbiAgLyoqIFVuYmluZHMgYSAyRCB0ZXh0dXJlIGZyb20gYSBzcGVjaWZpYyB0ZXh0dXJlIHVuaXQuICovXG4gIHVuYmluZFRleHR1cmUyRChhY3RpdmVUZXh0dXJlSW5kZXg6IEluZGV4KSB7XG4gICAgdGhpcy5fX3RleHR1cmVVbml0cy51bmJpbmRUZXh0dXJlMkQoYWN0aXZlVGV4dHVyZUluZGV4KTtcbiAgfVxuXG4gIC8qKiBVbmJpbmRzIGEgMkQgYXJyYXkgdGV4dHVyZSBmcm9tIGEgc3BlY2lmaWMgdGV4dHVyZSB1bml0LiAqL1xuICB1bmJpbmRUZXh0dXJlMkRBcnJheShhY3RpdmVUZXh0dXJlSW5kZXg6IEluZGV4KSB7XG4gICAgdGhpcy5fX3RleHR1cmVVbml0cy51bmJpbmRUZXh0dXJlMkRBcnJheShhY3RpdmVUZXh0dXJlSW5kZXgpO1xuICB9XG5cbiAgLyoqIFVuYmluZHMgYSBjdWJlIG1hcCB0ZXh0dXJlIGZyb20gYSBzcGVjaWZpYyB0ZXh0dXJlIHVuaXQuICovXG4gIHVuYmluZFRleHR1cmVDdWJlKGFjdGl2ZVRleHR1cmVJbmRleDogSW5kZXgpIHtcbiAgICB0aGlzLl9fdGV4dHVyZVVuaXRzLnVuYmluZFRleHR1cmVDdWJlKGFjdGl2ZVRleHR1cmVJbmRleCk7XG4gIH1cblxuICAvKiogVW5iaW5kcyBhbGwgY3VycmVudGx5IGJvdW5kIHRleHR1cmVzIGZyb20gYWxsIHRleHR1cmUgdW5pdHMuICovXG4gIHVuYmluZFRleHR1cmVzKCkge1xuICAgIHRoaXMuX190ZXh0dXJlVW5pdHMudW5iaW5kVGV4dHVyZXMoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIGEgV2ViR0wgZXh0ZW5zaW9uIGFuZCBjYWNoZXMgaXQgZm9yIGZ1dHVyZSB1c2UuXG4gICAqIEBwYXJhbSBjb25maWcgLSBUaGUgY29uZmlndXJhdGlvbiBmb3IgdGhlIFdlYkdMIGNvbnRleHRcbiAgICogQHBhcmFtIGV4dGVuc2lvbiAtIFRoZSBleHRlbnNpb24gdG8gcmV0cmlldmVcbiAgICogQHJldHVybnMgVGhlIGV4dGVuc2lvbiBvYmplY3Qgb3IgbnVsbCBpZiBub3QgYXZhaWxhYmxlXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0RXh0ZW5zaW9uKGNvbmZpZzogQ29uZmlnLCBleHRlbnNpb246IFdlYkdMRXh0ZW5zaW9uRW51bSkge1xuICAgIGNvbnN0IGdsOiBhbnkgPSB0aGlzLl9fZ2w7XG5cbiAgICBpZiAoIXRoaXMuX19leHRlbnNpb25zLmhhcyhleHRlbnNpb24pKSB7XG4gICAgICBjb25zdCBleHRPYmogPSBnbC5nZXRFeHRlbnNpb24oZXh0ZW5zaW9uLnRvU3RyaW5nKCkpO1xuICAgICAgaWYgKGV4dE9iaiA9PSBudWxsICYmIGNvbmZpZy5jZ0FwaURlYnVnQ29uc29sZU91dHB1dCkge1xuICAgICAgICBjb25zdCB0ZXh0ID0gYCR7ZXh0ZW5zaW9uLnRvU3RyaW5nKCl9IE5vdCBBdmFpbGFibGUgaW4gdGhpcyBlbnZpcm9ubWVudGA7XG4gICAgICAgIExvZ2dlci5kZWZhdWx0LmluZm8odGV4dCk7XG4gICAgICB9XG4gICAgICB0aGlzLl9fZXh0ZW5zaW9ucy5zZXQoZXh0ZW5zaW9uLCBleHRPYmopO1xuICAgICAgcmV0dXJuIGV4dE9iajtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX19leHRlbnNpb25zLmdldChleHRlbnNpb24pO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgYSBjb21wcmVzc2VkIHRleHR1cmUgZXh0ZW5zaW9uIHdpdGggdmVuZG9yIHByZWZpeCBzdXBwb3J0LlxuICAgKiBAcGFyYW0gZXh0ZW5zaW9uIC0gVGhlIGNvbXByZXNzZWQgdGV4dHVyZSBleHRlbnNpb24gdG8gcmV0cmlldmVcbiAgICogQHJldHVybnMgVGhlIGV4dGVuc2lvbiBvYmplY3Qgb3IgbnVsbCBpZiBub3QgYXZhaWxhYmxlXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0Q29tcHJlc3NlZFRleHR1cmVFeHRlbnNpb24oY29uZmlnOiBDb25maWcsIGV4dGVuc2lvbjogV2ViR0xFeHRlbnNpb25FbnVtKSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2wgYXMgV2ViR0xSZW5kZXJpbmdDb250ZXh0IHwgV2ViR0wyUmVuZGVyaW5nQ29udGV4dDtcblxuICAgIGlmICghdGhpcy5fX2V4dGVuc2lvbnMuaGFzKGV4dGVuc2lvbikpIHtcbiAgICAgIGNvbnN0IGV4dGVuc2lvbk5hbWUgPSBleHRlbnNpb24udG9TdHJpbmcoKTtcbiAgICAgIGNvbnN0IGV4dE9iaiA9XG4gICAgICAgIGdsLmdldEV4dGVuc2lvbihleHRlbnNpb25OYW1lKSA/P1xuICAgICAgICBnbC5nZXRFeHRlbnNpb24oYE1PWl8ke2V4dGVuc2lvbk5hbWV9YCkgPz9cbiAgICAgICAgZ2wuZ2V0RXh0ZW5zaW9uKGBXRUJLSVRfJHtleHRlbnNpb25OYW1lfWApO1xuXG4gICAgICBpZiAoZXh0T2JqID09IG51bGwgJiYgY29uZmlnLmNnQXBpRGVidWdDb25zb2xlT3V0cHV0KSB7XG4gICAgICAgIGNvbnN0IHRleHQgPSBgJHtleHRlbnNpb24udG9TdHJpbmcoKX0gTm90IEF2YWlsYWJsZSBpbiB0aGlzIGVudmlyb25tZW50YDtcbiAgICAgICAgTG9nZ2VyLmRlZmF1bHQuaW5mbyh0ZXh0KTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHRoaXMuX19leHRlbnNpb25zLnNldChleHRlbnNpb24sIGV4dE9iaik7XG4gICAgICB9XG4gICAgICByZXR1cm4gZXh0T2JqO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX2V4dGVuc2lvbnMuZ2V0KGV4dGVuc2lvbik7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgdmlld3BvcnQgd2l0aCBvcHRpbWl6YXRpb24gdG8gYXZvaWQgcmVkdW5kYW50IHN0YXRlIGNoYW5nZXMuXG4gICAqIEBwYXJhbSBsZWZ0IC0gTGVmdCBjb29yZGluYXRlIG9mIHRoZSB2aWV3cG9ydFxuICAgKiBAcGFyYW0gdG9wIC0gVG9wIGNvb3JkaW5hdGUgb2YgdGhlIHZpZXdwb3J0XG4gICAqIEBwYXJhbSB3aWR0aCAtIFdpZHRoIG9mIHRoZSB2aWV3cG9ydFxuICAgKiBAcGFyYW0gaGVpZ2h0IC0gSGVpZ2h0IG9mIHRoZSB2aWV3cG9ydFxuICAgKi9cbiAgc2V0Vmlld3BvcnQobGVmdDogbnVtYmVyLCB0b3A6IG51bWJlciwgd2lkdGg6IG51bWJlciwgaGVpZ2h0OiBudW1iZXIpOiB2b2lkIHtcbiAgICBjb25zdCBnbDogYW55ID0gdGhpcy5fX2dsO1xuICAgIGlmIChcbiAgICAgIHRoaXMuX192aWV3cG9ydF93aWR0aCAhPT0gd2lkdGggfHxcbiAgICAgIHRoaXMuX192aWV3cG9ydF9oZWlnaHQgIT09IGhlaWdodCB8fFxuICAgICAgdGhpcy5fX3ZpZXdwb3J0X2xlZnQgIT09IGxlZnQgfHxcbiAgICAgIHRoaXMuX192aWV3cG9ydF90b3AgIT09IHRvcFxuICAgICkge1xuICAgICAgZ2wudmlld3BvcnQobGVmdCwgdG9wLCB3aWR0aCwgaGVpZ2h0KTtcbiAgICAgIHRoaXMuX192aWV3cG9ydF9sZWZ0ID0gbGVmdDtcbiAgICAgIHRoaXMuX192aWV3cG9ydF90b3AgPSB0b3A7XG4gICAgICB0aGlzLl9fdmlld3BvcnRfd2lkdGggPSB3aWR0aDtcbiAgICAgIHRoaXMuX192aWV3cG9ydF9oZWlnaHQgPSBoZWlnaHQ7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIHZpZXdwb3J0IHVzaW5nIGEgVmVjdG9yNCB3aXRoIG9wdGltaXphdGlvbiB0byBhdm9pZCByZWR1bmRhbnQgc3RhdGUgY2hhbmdlcy5cbiAgICogQHBhcmFtIHZpZXdwb3J0IC0gVmVjdG9yNCBjb250YWluaW5nIGxlZnQsIHRvcCwgd2lkdGgsIGFuZCBoZWlnaHRcbiAgICovXG4gIHNldFZpZXdwb3J0QXNWZWN0b3I0KHZpZXdwb3J0OiBWZWN0b3I0KTogdm9pZCB7XG4gICAgY29uc3QgZ2w6IGFueSA9IHRoaXMuX19nbDtcbiAgICBpZiAoXG4gICAgICB0aGlzLl9fdmlld3BvcnRfd2lkdGggIT09IHZpZXdwb3J0LnogfHxcbiAgICAgIHRoaXMuX192aWV3cG9ydF9oZWlnaHQgIT09IHZpZXdwb3J0LncgfHxcbiAgICAgIHRoaXMuX192aWV3cG9ydF9sZWZ0ICE9PSB2aWV3cG9ydC54IHx8XG4gICAgICB0aGlzLl9fdmlld3BvcnRfdG9wICE9PSB2aWV3cG9ydC55XG4gICAgKSB7XG4gICAgICBnbC52aWV3cG9ydCh2aWV3cG9ydC54LCB2aWV3cG9ydC55LCB2aWV3cG9ydC56LCB2aWV3cG9ydC53KTtcbiAgICAgIHRoaXMuX192aWV3cG9ydF9sZWZ0ID0gdmlld3BvcnQueDtcbiAgICAgIHRoaXMuX192aWV3cG9ydF90b3AgPSB2aWV3cG9ydC55O1xuICAgICAgdGhpcy5fX3ZpZXdwb3J0X3dpZHRoID0gdmlld3BvcnQuejtcbiAgICAgIHRoaXMuX192aWV3cG9ydF9oZWlnaHQgPSB2aWV3cG9ydC53O1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBSZXRyaWV2ZXMgYW5kIGNhY2hlcyB1bmlmb3JtIGJ1ZmZlciBpbmZvcm1hdGlvbiBmb3IgV2ViR0wyLlxuICAgKiBUaGlzIGluY2x1ZGVzIGFsaWdubWVudCByZXF1aXJlbWVudHMgYW5kIHNpemUgbGltaXRzLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldFVuaWZvcm1CdWZmZXJJbmZvKCkge1xuICAgIGlmICghdGhpcy5pc1dlYkdMMikge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IGdsOiBhbnkgPSB0aGlzLl9fZ2w7XG4gICAgY29uc3Qgb2Zmc2V0QWxpZ25tZW50ID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLlVOSUZPUk1fQlVGRkVSX09GRlNFVF9BTElHTk1FTlQpIGFzIG51bWJlcjtcbiAgICBjb25zdCBtYXhCbG9ja1NpemUgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuTUFYX1VOSUZPUk1fQkxPQ0tfU0laRSkgYXMgbnVtYmVyO1xuICAgIHRoaXMuX19tYXhWZXJ0ZXhVbmlmb3JtQmxvY2tzID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLk1BWF9WRVJURVhfVU5JRk9STV9CTE9DS1MpIGFzIG51bWJlcjtcbiAgICB0aGlzLl9fbWF4RnJhZ21lbnRVbmlmb3JtQmxvY2tzID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLk1BWF9GUkFHTUVOVF9VTklGT1JNX0JMT0NLUykgYXMgbnVtYmVyO1xuICAgIHRoaXMuX19tYXhDb252ZW50aW9uVW5pZm9ybUJsb2NrcyA9IE1hdGgubWluKHRoaXMuX19tYXhWZXJ0ZXhVbmlmb3JtQmxvY2tzLCB0aGlzLl9fbWF4RnJhZ21lbnRVbmlmb3JtQmxvY2tzKTtcbiAgICB0aGlzLl9fYWxpZ25lZE1heFVuaWZvcm1CbG9ja1NpemUgPSBtYXhCbG9ja1NpemUgLSAobWF4QmxvY2tTaXplICUgb2Zmc2V0QWxpZ25tZW50KTtcbiAgICB0aGlzLl9fdW5pZm9ybUJ1ZmZlck9mZnNldEFsaWdubWVudCA9IG9mZnNldEFsaWdubWVudDtcbiAgICB0aGlzLl9fbWF4VW5pZm9ybUJsb2NrU2l6ZSA9IG1heEJsb2NrU2l6ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXRyaWV2ZXMgYW5kIGNhY2hlcyB0aGUgbWF4aW11bSBudW1iZXIgb2YgdW5pZm9ybSB2ZWN0b3JzIGZvciB2ZXJ0ZXggYW5kIGZyYWdtZW50IHNoYWRlcnMuXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0TWF4VW5pZm9ybVZlY3RvcnMoKSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLmdldFJhd0NvbnRleHQoKTtcbiAgICB0aGlzLl9fbWF4VmVydGV4VW5pZm9ybVZlY3RvcnMgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuTUFYX1ZFUlRFWF9VTklGT1JNX1ZFQ1RPUlMpIGFzIG51bWJlcjtcbiAgICB0aGlzLl9fbWF4VmVydGV4VW5pZm9ybVZlY3RvcnMgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuTUFYX1ZFUlRFWF9VTklGT1JNX1ZFQ1RPUlMpIGFzIG51bWJlcjtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXRyaWV2ZXMgYW5kIGNhY2hlcyB0aGUgbWF4aW11bSB0ZXh0dXJlIHNpemUuXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0TWF4VGV4dHVyZVNpemUoKSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLmdldFJhd0NvbnRleHQoKTtcbiAgICB0aGlzLl9fbWF4VGV4dHVyZVNpemUgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuTUFYX1RFWFRVUkVfU0laRSkgYXMgbnVtYmVyO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIG1heGltdW0gdGV4dHVyZSBzaXplLlxuICAgKiBAcmV0dXJucyBUaGUgbWF4aW11bSB0ZXh0dXJlIHNpemVcbiAgICovXG4gIGdldE1heFRleHR1cmVTaXplKCkge1xuICAgIHJldHVybiB0aGlzLl9fbWF4VGV4dHVyZVNpemU7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgbWF4aW11bSBudW1iZXIgb2YgdW5pZm9ybSBibG9ja3MgdGhhdCBjYW4gYmUgdXNlZCBpbiBib3RoIHZlcnRleCBhbmQgZnJhZ21lbnQgc2hhZGVycy5cbiAgICogQHJldHVybnMgVGhlIG1pbmltdW0gb2YgdmVydGV4IGFuZCBmcmFnbWVudCBzaGFkZXIgdW5pZm9ybSBibG9jayBsaW1pdHNcbiAgICovXG4gIGdldE1heENvbnZlbnRpb25Vbmlmb3JtQmxvY2tzKCkge1xuICAgIHJldHVybiB0aGlzLl9fbWF4Q29udmVudGlvblVuaWZvcm1CbG9ja3M7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgbWF4aW11bSB1bmlmb3JtIGJsb2NrIHNpemUgYWxpZ25lZCB0byB0aGUgcmVxdWlyZWQgb2Zmc2V0IGFsaWdubWVudC5cbiAgICogQHJldHVybnMgVGhlIGFsaWduZWQgbWF4aW11bSB1bmlmb3JtIGJsb2NrIHNpemUgaW4gYnl0ZXNcbiAgICovXG4gIGdldEFsaWduZWRNYXhVbmlmb3JtQmxvY2tTaXplKCkge1xuICAgIHJldHVybiB0aGlzLl9fYWxpZ25lZE1heFVuaWZvcm1CbG9ja1NpemU7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgbWF4aW11bSBudW1iZXIgb2YgdW5pZm9ybSB2ZWN0b3JzIGF2YWlsYWJsZSBpbiB2ZXJ0ZXggc2hhZGVycy5cbiAgICogQHJldHVybnMgVGhlIG1heGltdW0gdmVydGV4IHVuaWZvcm0gdmVjdG9yc1xuICAgKi9cbiAgZ2V0TWF4VmVydGV4VW5pZm9ybVZlY3RvcnMoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19tYXhWZXJ0ZXhVbmlmb3JtVmVjdG9ycztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBtYXhpbXVtIG51bWJlciBvZiB1bmlmb3JtIHZlY3RvcnMgYXZhaWxhYmxlIGluIGZyYWdtZW50IHNoYWRlcnMuXG4gICAqIEByZXR1cm5zIFRoZSBtYXhpbXVtIGZyYWdtZW50IHVuaWZvcm0gdmVjdG9yc1xuICAgKi9cbiAgZ2V0TWF4RnJhZ21lbnRVbmlmb3JtVmVjdG9ycygpIHtcbiAgICByZXR1cm4gdGhpcy5fX21heEZyYWdtZW50VW5pZm9ybVZlY3RvcnM7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBXZWJHTCBtZW1vcnkgdXNhZ2UgaW5mb3JtYXRpb24gaWYgdGhlIEdNQU5fV0VCR0xfTUVNT1JZIGV4dGVuc2lvbiBpcyBhdmFpbGFibGUuXG4gICAqIEByZXR1cm5zIE1lbW9yeSBpbmZvcm1hdGlvbiBvYmplY3Qgb3IgdW5kZWZpbmVkIGlmIGV4dGVuc2lvbiBpcyBub3QgYXZhaWxhYmxlXG4gICAqL1xuICBnZXRXZWJHTE1lbW9yeUluZm8oKSB7XG4gICAgaWYgKHRoaXMud2ViZ2wyRXh0R21hbldNKSB7XG4gICAgICBjb25zdCByZXN1bHQgPSB0aGlzLndlYmdsMkV4dEdtYW5XTS5nZXRNZW1vcnlJbmZvKCk7XG4gICAgICByZXR1cm4gcmVzdWx0O1xuICAgIH1cblxuICAgIHJldHVybiB1bmRlZmluZWQ7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIG11bHRpdmlldyByZW5kZXJpbmcgaXMgc3VwcG9ydGVkIGFuZCBlbmFibGVkLlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIG11bHRpdmlldyBpcyBhdmFpbGFibGUgYW5kIGVuYWJsZWQgZm9yIFdlYlZSXG4gICAqL1xuICBpc011bHRpdmlldyhjb25maWc6IENvbmZpZykge1xuICAgIHJldHVybiB0aGlzLl9faXNfbXVsdGl2aWV3ICYmIGNvbmZpZy5tdWx0aVZpZXdGb3JXZWJWUjtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUVBLFNBQVMsZUFBZTtBQUN4QixTQUFTLGNBQWM7QUFFdkIsU0FBUyw2QkFBNkI7QUFDdEMsU0FBUyxzQkFBK0M7QUFFeEQsSUFBTSxlQUFlO0FBa0RkLElBQU0sc0JBQU4sTUFBMEI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQTZFL0IsWUFBWSxRQUFnQixJQUE0QixRQUEyQjtBQTNFbkYsU0FBQUEsS0FBaUI7QUFDakIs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QSxLQUE0QixHQUFHLGFBQWEsR0FBRywwQkFBMEI7QUFBQSxFQUNoRjtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBS1FXLEtBQXNCO0FBQzVCLFVBQU0sS0FBSyxLQUFLLGNBQWM7QUFDOUIsU0FBS1QsS0FBbUIsR0FBRyxhQUFhLEdBQUcsZ0JBQWdCO0FBQUEsRUFDN0Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsb0JBQW9CO0FBQ2xCLFdBQU8sS0FBS0E7QUFBQSxFQUNkO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLGdDQUFnQztBQUM5QixXQUFPLEtBQUtMO0FBQUEsRUFDZDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxnQ0FBZ0M7QUFDOUIsV0FBTyxLQUFLSDtBQUFBLEVBQ2Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsNkJBQTZCO0FBQzNCLFdBQU8sS0FBS007QUFBQSxFQUNkO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLCtCQUErQjtBQUM3QixXQUFPLEtBQUtDO0FBQUEsRUFDZDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxxQkFBcUI7QUFDbkIsUUFBSSxLQUFLLGlCQUFpQjtBQUN4QixZQUFNLFNBQVMsS0FBSyxnQkFBZ0IsY0FBYztBQUNsRCxhQUFPO0FBQUEsSUFDVDtBQUVBLFdBQU87QUFBQSxFQUNUO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLFlBQVksUUFBZ0I7QUFDMUIsV0FBTyxLQUFLSyxNQUFrQixPQUFPO0FBQUEsRUFDdkM7QUFDRjsiLAogICJuYW1lcyI6IFsiX193ZWJnbFZlcnNpb24iLCAiX192aWV3cG9ydF9sZWZ0IiwgIl9fdmlld3BvcnRfdG9wIiwgIl9fdmlld3BvcnRfd2lkdGgiLCAiX192aWV3cG9ydF9oZWlnaHQiLCAiX19kZWZhdWx0X3ZpZXdwb3J0X2xlZnQiLCAiX19kZWZhdWx0X3ZpZXdwb3J0X3RvcCIsICJfX2RlZmF1bHRfdmlld3BvcnRfd2lkdGgiLCAiX19kZWZhdWx0X3ZpZXdwb3J0X2hlaWdodCIsICJfX2FsaWduZWRNYXhVbmlmb3JtQmxvY2tTaXplIiwgIl9fbWF4VmVydGV4VW5pZm9ybUJsb2NrcyIsICJfX21heEZyYWdtZW50VW5pZm9ybUJsb2NrcyIsICJfX21heENvbnZlbnRpb25Vbmlmb3JtQmxvY2tzIiwgIl9fdW5pZm9ybUJ1ZmZlck9mZnNldEFsaWdubWVudCIsICJfX21heFVuaWZvcm1CbG9ja1NpemUiLCAiX19tYXhWZXJ0ZXhVbmlmb3JtVmVjdG9ycyIsICJfX21heEZyYWdtZW50VW5pZm9ybVZlY3RvcnMiLCAiX19tYXhUZXh0dXJlU2l6ZSIsICJfX2V4dGVuc2lvbnMiLCAiX19nbCIsICJfX3RleHR1cmVVbml0cyIsICJfX2lzX211bHRpdmlldyIsICJfX2dldEV4dGVuc2lvbiIsICJfX2dldENvbXByZXNzZWRUZXh0dXJlRXh0ZW5zaW9uIiwgIl9fZ2V0VW5pZm9ybUJ1ZmZlckluZm8iLCAiX19nZXRNYXhVbmlmb3JtVmVjdG9ycyIsICJfX2dldE1heFRleHR1cmVTaXplIl0KfQo=
