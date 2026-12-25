// src/webgpu/draw/WebGpuRenderBundles.ts
import { Logger } from "../../foundation/misc/Logger.js";
var RENDER_PASS_PARTS = ["opaque", "blend"];
var UNUSED_RENDER_BUNDLE_LIFETIME = 10;
var WebGpuRenderBundles = class _WebGpuRenderBundles {
  constructor(resources) {
    this.uI = [];
    this.vI = [];
    this.sI = -1;
    /** The cached render bundles by render pass, display and part. See __toBundleKey. */
    this.mI = /* @__PURE__ */ new Map();
    /** The number of the current frame, to find the cached bundles that are not used anymore. */
    this.aA = 0;
    /** Render bundles waiting to be executed in the open render pass. See __executeRenderBundle(). */
    this.wI = [];
    this.lD = resources;
  }
  get jH() {
    return this.lD.getDeviceWrapper();
  }
  kH(handle) {
    return this.lD.getResource(handle);
  }
  nI() {
    return this.lD.getGpuCulling();
  }
  /** Records the pipeline of the next draw, skipping a pipeline that is already set. */
  setPipeline(pipeline) {
    if (this.oI !== pipeline) {
      this.kI.setPipeline(pipeline);
      this.oI = pipeline;
    }
  }
  /** Records a bind group of the next draw, skipping a group that is already bound at that index. */
  setBindGroup(index, bindGroup) {
    const boundBindGroups = this.uI;
    if (boundBindGroups[index] !== bindGroup) {
      this.kI.setBindGroup(index, bindGroup);
      boundBindGroups[index] = bindGroup;
    }
  }
  /** Records a vertex buffer of the next draw, skipping a range that is already bound at that slot. */
  setVertexBuffer(index, range) {
    const boundVertexBuffers = this.vI;
    if (boundVertexBuffers[index] !== range) {
      this.kI.setVertexBuffer(index, range.buffer, range.offset, range.size);
      boundVertexBuffers[index] = range;
    }
  }
  /** Records the index buffer of the next draw, skipping a range and format that are already set. */
  setIndexBuffer(range, format) {
    if (this.pI !== range || this.qI !== format) {
      this.kI.setIndexBuffer(range.buffer, format, range.offset, range.size);
      this.pI = range;
      this.qI = format;
    }
  }
  draw(vertexCount, instanceCount) {
    if (instanceCount == null) {
      this.kI.draw(vertexCount);
    } else {
      this.kI.draw(vertexCount, instanceCount);
    }
  }
  drawIndexed(indexCount, instanceCount) {
    if (instanceCount == null) {
      this.kI.drawIndexed(indexCount);
    } else {
      this.kI.drawIndexed(indexCount, instanceCount);
    }
  }
  drawIndirect(indirectBuffer, indirectOffset) {
    this.kI.drawIndirect(indirectBuffer, indirectOffset);
  }
  drawIndexedIndirect(indirectBuffer, indirectOffset) {
    this.kI.drawIndexedIndirect(indirectBuffer, indirectOffset);
  }
  /**
   * Finishes the render bundle encoder into the open render pass encoder, when it was recorded for it.
   * With `checkOwner` false, any open bundle encoder is finished (external rendering).
   */
  finishIntoPass(renderPassEncoder, owner, displayIdx, checkOwner = true) {
    if (this.kI == null) {
      return;
    }
    if (checkOwner && (this.rI !== owner || this.sI !== displayIdx)) {
      return;
    }
    renderPassEncoder.executeBundles([this.kI.finish()]);
    this.tI();
  }
  /**
   * Ends the render bundle encoder without finishing it (the bundle is dropped).
   */
  clearRenderBundleEncoder() {
    this.tI();
  }
  /** Notifies the start of a frame. */
  beginFrame() {
    this.aA++;
  }
  /**
   * Drops every cached render bundle. The GPU culling allocations of the dropped bundles are released by
   * the repository (see clearRenderBundleCache).
   */
  clearCache() {
    this.mI.clear();
  }
  /**
   * Creates a render bundle encoder for efficient rendering.
   * Render bundles allow pre-recording of rendering commands for better performance.
   *
   * @param renderPass - The render pass that will use this render bundle encoder
   */
  xI(engine, renderPass, displayIdx) {
    const framebuffer = renderPass.getFramebuffer();
    const resolveFramebuffer = renderPass.getResolveFramebuffer();
    let colorFormats = [];
    let depthStencilFormat;
    let sampleCount = 1;
    const webxrSystem = engine._webXRSystemIfEnabled;
    if (framebuffer != null) {
      for (const colorAttachment of framebuffer.colorAttachments) {
        if (colorAttachment == null) {
          continue;
        }
        const textureResourceUid = colorAttachment._textureResourceUid;
        if (textureResourceUid == null || textureResourceUid < 0) {
          continue;
        }
        const texture = this.kH(textureResourceUid);
        if (texture != null) {
          colorFormats.push(texture.format);
        }
      }
      if (resolveFramebuffer != null && framebuffer.colorAttachments.length > 0) {
        const msaaAttachment = framebuffer.colorAttachments[0];
        const sampledCount = msaaAttachment == null ? void 0 : msaaAttachment.sampleCount;
        if (typeof sampledCount === "number" && sampledCount > 0) {
          sampleCount = sampledCount;
        }
      }
      if (framebuffer.depthAttachment != null) {
        const depthTextureUid = framebuffer.depthAttachment._textureResourceUid;
        if (depthTextureUid != null && depthTextureUid >= 0) {
          const depthTexture = this.kH(depthTextureUid);
          depthStencilFormat = depthTexture == null ? void 0 : depthTexture.format;
        } else {
          depthStencilFormat = void 0;
        }
      } else {
        depthStencilFormat = void 0;
      }
    } else if ((webxrSystem == null ? void 0 : webxrSystem.isWebXRMode) && renderPass.isOutputForVr) {
      const view = engine.engineState.xrPoseWebGPU.views[displayIdx];
      const subImage = engine.engineState.xrGpuBinding.getViewSubImage(
        engine.engineState.xrProjectionLayerWebGPU,
        view
      );
      colorFormats = [subImage.colorTexture.format];
      depthStencilFormat = subImage.depthStencilTexture.format;
    } else {
      colorFormats = [navigator.gpu.getPreferredCanvasFormat()];
      const systemDepthTexture = this.lD.getSystemDepthTexture();
      depthStencilFormat = systemDepthTexture != null ? systemDepthTexture.format : this.jH.systemDepthFormat;
    }
    if (colorFormats.length === 0) {
      colorFormats = [navigator.gpu.getPreferredCanvasFormat()];
    }
    const descriptor = {
      colorFormats,
      depthStencilFormat,
      sampleCount
    };
    return descriptor;
  }
  /** A key of the attachment state of a render bundle descriptor: the color and depth formats and the sample count. */
  static yI(descriptor) {
    var _a;
    return `${Array.from(descriptor.colorFormats).join(",")}|${(_a = descriptor.depthStencilFormat) != null ? _a : ""}|${descriptor.sampleCount}`;
  }
  /** The attachment state the render pass has now (it changes when the render pass is retargeted). */
  CI(engine, renderPass, displayIdx) {
    return _WebGpuRenderBundles.yI(this.xI(engine, renderPass, displayIdx));
  }
  /**
   * The attachment state of the render bundle encoder being recorded, which the render pipelines recorded into it are
   * created for (so the pipeline cache keys them by it).
   */
  getRenderBundleEncoderAttachmentStateKey() {
    return this.lI;
  }
  static zI(renderPass, displayIdx, part) {
    return `${renderPass.renderPassUID}-${displayIdx}-${part}`;
  }
  /** Drops a cached render bundle, and the GPU culling allocations of its draws. */
  AI(bundleKey) {
    var _a;
    if (this.mI.delete(bundleKey)) {
      (_a = this.nI()) == null ? void 0 : _a.retireBundle(bundleKey);
    }
  }
  /**
   * Drops the cached render bundles that were not used in the last frames.
   */
  DI() {
    for (const [bundleKey, cached] of this.mI) {
      if (this.aA - cached.lastUsedFrame > UNUSED_RENDER_BUNDLE_LIFETIME) {
        this.AI(bundleKey);
      }
    }
  }
  createRenderBundleEncoder(engine, renderPass, displayIdx) {
    var _a;
    const gpuDevice = this.jH.gpuDevice;
    const renderBundleDescriptor = this.xI(engine, renderPass, displayIdx);
    const descriptorKey = _WebGpuRenderBundles.yI(renderBundleDescriptor);
    this.rI = renderPass;
    this.sI = displayIdx;
    if (this.kI != null && this.lI === descriptorKey) {
      return;
    }
    this.kI = gpuDevice.createRenderBundleEncoder(renderBundleDescriptor);
    this.lI = descriptorKey;
    this.BI();
    if (engine.config.isGpuCullingEnabled) {
      this.lD.ensureGpuCulling();
    }
    (_a = this.nI()) == null ? void 0 : _a.beginRecording();
  }
  /**
   * Forgets the state recorded into the render bundle encoder. A new encoder starts without any
   * pipeline, bind group or buffer set.
   */
  BI() {
    this.oI = void 0;
    this.uI.length = 0;
    this.vI.length = 0;
    this.pI = void 0;
    this.qI = void 0;
  }
  /**
   * Executes the batched render bundles in the open render pass.
   */
  executePendingBundles() {
    const pendingRenderBundles = this.wI;
    const renderPassEncoder = this.lD.getRenderPassEncoder();
    if (pendingRenderBundles.length === 0 || renderPassEncoder == null) {
      return;
    }
    renderPassEncoder.executeBundles(pendingRenderBundles);
    pendingRenderBundles.length = 0;
  }
  tI() {
    var _a;
    (_a = this.nI()) == null ? void 0 : _a.abortRecording();
    this.kI = void 0;
    this.BI();
    this.lI = void 0;
    this.rI = void 0;
    this.sI = -1;
  }
  /**
   * Caches the result of a recording, or drops the cache when caching is disabled.
   * @param renderBundle - The recorded bundle, or undefined when nothing was drawn
   */
  EI(engine, bundleKey, renderBundle) {
    var _a, _b;
    if (engine.config.cacheWebGpuRenderBundles) {
      (_a = this.nI()) == null ? void 0 : _a.finishRecording(bundleKey);
      this.mI.set(bundleKey, {
        renderBundle,
        attachmentStateKey: this.lI,
        lastUsedFrame: this.aA
      });
      this.DI();
    } else {
      (_b = this.nI()) == null ? void 0 : _b.finishRecording(void 0);
      this.lD.clearRenderBundleCache();
    }
  }
  /**
   * Records a part of a render pass into a new render bundle and caches it.
   * @returns The bundle, or undefined when nothing was drawn
   */
  FI(engine, renderPass, displayIdx, part, recordPart) {
    this.createRenderBundleEncoder(engine, renderPass, displayIdx);
    const isDrawn = recordPart(part);
    const renderBundle = isDrawn ? this.kI.finish() : void 0;
    this.EI(engine, _WebGpuRenderBundles.zI(renderPass, displayIdx, part), renderBundle);
    this.tI();
    return renderBundle;
  }
  /**
   * Draws a render pass with its cached render bundles, and records the ones that are missing or whose draws changed.
   *
   * Only the changed part of the render pass is recorded again: the bundles of the other part and of the other render
   * passes stay valid. All the parts are recorded before the first one is executed, because recording can end the open
   * render pass (e.g. to generate mipmaps).
   *
   * @param recordPart - Records the draws of a part and returns whether something was drawn
   * @param executesImmediately - Whether the bundles must be executed now, because the render pass encoder is used for
   *   direct drawing afterwards. Otherwise they are batched until the pass is ended
   * @returns Whether a part was recorded, and whether the render pass draws something
   */
  renderWithRenderBundles(engine, renderPass, displayIdx, recordPart, executesImmediately) {
    this.lD.prepareRenderBundles(engine);
    if (!engine.config.cacheWebGpuRenderBundles) {
      this.lD.clearRenderBundleCache();
    }
    const attachmentStateKey = this.CI(engine, renderPass, displayIdx);
    const renderBundles = [];
    let isRecorded = false;
    for (const part of RENDER_PASS_PARTS) {
      const bundleKey = _WebGpuRenderBundles.zI(renderPass, displayIdx, part);
      const isChanged = part === "opaque" ? renderPass._isOpaquePartChanged : renderPass._isBlendPartChanged;
      if (isChanged) {
        this.AI(bundleKey);
      }
      if (!renderPass._hasDrawsOfPart(part)) {
        continue;
      }
      const cached = this.mI.get(bundleKey);
      let renderBundle;
      if (cached != null && cached.attachmentStateKey === attachmentStateKey) {
        cached.lastUsedFrame = this.aA;
        renderBundle = cached.renderBundle;
      } else {
        isRecorded = true;
        renderBundle = this.FI(engine, renderPass, displayIdx, part, recordPart);
      }
      if (renderBundle != null) {
        renderBundles.push(renderBundle);
      }
    }
    if (renderBundles.length === 0) {
      return { isRecorded, isDrawn: false };
    }
    this.lD.ensureRenderPassEncoder(engine, renderPass, displayIdx);
    if (this.lD.getRenderPassEncoder() == null) {
      Logger.default.warn("The render bundles are not executed because the render pass could not be opened.");
      return { isRecorded, isDrawn: true };
    }
    this.wI.push(...renderBundles);
    if (executesImmediately) {
      this.executePendingBundles();
    }
    return { isRecorded, isDrawn: true };
  }
};
export {
  WebGpuRenderBundles
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdwdS9kcmF3L1dlYkdwdVJlbmRlckJ1bmRsZXMudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vbWlzYy9Mb2dnZXInO1xuaW1wb3J0IHR5cGUgeyBSZW5kZXJQYXNzIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9yZW5kZXJlci9SZW5kZXJQYXNzJztcbmltcG9ydCB0eXBlIHsgUmVuZGVyUGFzc1BhcnQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3JlbmRlcmVyL1JlbmRlclBhc3NQYXJ0JztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB0eXBlIHsgUmVuZGVyQnVmZmVyIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi90ZXh0dXJlcy9SZW5kZXJCdWZmZXInO1xuaW1wb3J0IHR5cGUgeyBXZWJHTFJlc291cmNlSGFuZGxlLCBXZWJHUFVSZXNvdXJjZUhhbmRsZSB9IGZyb20gJy4uLy4uL3R5cGVzL0NvbW1vblR5cGVzJztcbmltcG9ydCB0eXBlIHsgV2ViR3B1RGV2aWNlV3JhcHBlciB9IGZyb20gJy4uL2NvbnRleHQvV2ViR3B1RGV2aWNlV3JhcHBlcic7XG5pbXBvcnQgdHlwZSB7IFdlYkdwdUdwdUN1bGxpbmcgfSBmcm9tICcuLi9ncHVEcml2ZW4vV2ViR3B1R3B1Q3VsbGluZyc7XG5pbXBvcnQgdHlwZSB7IFdlYkdwdVJlc291cmNlIH0gZnJvbSAnLi4vcmVzb3VyY2VzL1dlYkdwdVJlc291cmNlUmVwb3NpdG9yeSc7XG5cbi8qKiBUaGUgcGFydHMgb2YgYSByZW5kZXIgcGFzcyBpbiBkcmF3aW5nIG9yZGVyLCBlYWNoIHJlY29yZGVkIGludG8gYSByZW5kZXIgYnVuZGxlIG9mIGl0cyBvd24uICovXG5jb25zdCBSRU5ERVJfUEFTU19QQVJUUzogcmVhZG9ubHkgUmVuZGVyUGFzc1BhcnRbXSA9IFsnb3BhcXVlJywgJ2JsZW5kJ107XG5cbi8qKlxuICogQSBjYWNoZWQgYnVuZGxlIHRoYXQgd2FzIG5vdCB1c2VkIGZvciB0aGlzIG51bWJlciBvZiBmcmFtZXMgaXMgZHJvcHBlZCB3aGVuIGFub3RoZXIgb25lIGlzIHJlY29yZGVkLiBUaGUgcmVuZGVyIHBhc3NcbiAqIGl0IGJlbG9uZ3MgdG8gbWF5IGJlIGdvbmU6IGFuIGFwcGxpY2F0aW9uIGNhbiBjcmVhdGUgbmV3IHJlbmRlciBwYXNzZXMgaW5zdGVhZCBvZiByZXVzaW5nIHRoZW0uXG4gKi9cbmNvbnN0IFVOVVNFRF9SRU5ERVJfQlVORExFX0xJRkVUSU1FID0gMTA7XG5cbnR5cGUgQ2FjaGVkUmVuZGVyQnVuZGxlID0ge1xuICAvKiogVW5kZWZpbmVkIHdoZW4gdGhlIHBhcnQgd2FzIHJlY29yZGVkIHdpdGhvdXQgYW55IGRyYXcsIHNvIHRoYXQgaXQgaXMgbm90IHJlY29yZGVkIGFnYWluIG9uIGV2ZXJ5IGZyYW1lLiAqL1xuICByZW5kZXJCdW5kbGU6IEdQVVJlbmRlckJ1bmRsZSB8IHVuZGVmaW5lZDtcbiAgLyoqIFRoZSBhdHRhY2htZW50IHN0YXRlIHRoZSBidW5kbGUgd2FzIHJlY29yZGVkIGZvcjogaXQgY2FuIG9ubHkgYmUgZXhlY3V0ZWQgaW4gYSByZW5kZXIgcGFzcyB3aXRoIHRoZSBzYW1lIG9uZS4gKi9cbiAgYXR0YWNobWVudFN0YXRlS2V5OiBzdHJpbmc7XG4gIGxhc3RVc2VkRnJhbWU6IG51bWJlcjtcbn07XG5cbi8qKiBUaGUgcGFydCBvZiBhIGJ1ZmZlciByYW5nZSB0aGF0IGEgdmVydGV4IG9yIGluZGV4IGJ1ZmZlciBiaW5kaW5nIG5lZWRzLiAqL1xuZXhwb3J0IHR5cGUgQnVmZmVyUmFuZ2VCaW5kaW5nID0geyBidWZmZXI6IEdQVUJ1ZmZlcjsgb2Zmc2V0OiBudW1iZXI7IHNpemU6IG51bWJlciB9O1xuXG4vKipcbiAqIFdoYXQgYFdlYkdwdVJlbmRlckJ1bmRsZXNgIG5lZWRzIGZyb20gdGhlIHJlc291cmNlIHJlcG9zaXRvcnkgdGhhdCBvd25zIGl0LlxuICovXG5leHBvcnQgaW50ZXJmYWNlIFdlYkdwdVJlbmRlckJ1bmRsZVJlc291cmNlcyB7XG4gIC8qKiBUaGUgZGV2aWNlIHdyYXBwZXIsIHdoaWNoIGlzIHNldCB3aGVuIHRoZSByZXBvc2l0b3J5IGlzIGdpdmVuIGEgZGV2aWNlLiAqL1xuICBnZXREZXZpY2VXcmFwcGVyKCk6IFdlYkdwdURldmljZVdyYXBwZXIgfCB1bmRlZmluZWQ7XG4gIC8qKiBSZXR1cm5zIHRoZSBXZWJHUFUgb2JqZWN0IG9mIGEgcmVzb3VyY2UgaGFuZGxlLiAqL1xuICBnZXRSZXNvdXJjZShoYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlKTogV2ViR3B1UmVzb3VyY2UgfCB1bmRlZmluZWQ7XG4gIC8qKiBUaGUgZGVwdGggdGV4dHVyZSB0aGUgZW5naW5lIHJlbmRlcnMgdGhlIHNjZW5lIGludG8gYmVmb3JlIHByZXNlbnRpbmcgaXQuICovXG4gIGdldFN5c3RlbURlcHRoVGV4dHVyZSgpOiBHUFVUZXh0dXJlIHwgdW5kZWZpbmVkO1xuICAvKiogVGhlIEdQVSBmcnVzdHVtIGN1bGxpbmcsIHdoaWNoIG93bnMgdGhlIGFsbG9jYXRpb25zIG9mIHRoZSBjYWNoZWQgYnVuZGxlcy4gKi9cbiAgZ2V0R3B1Q3VsbGluZygpOiBXZWJHcHVHcHVDdWxsaW5nIHwgdW5kZWZpbmVkO1xuICAvKiogQ3JlYXRlcyB0aGUgR1BVIGZydXN0dW0gY3VsbGluZyBvbiBmaXJzdCB1c2UuICovXG4gIGVuc3VyZUdwdUN1bGxpbmcoKTogV2ViR3B1R3B1Q3VsbGluZztcbiAgLyoqIFRoZSByZW5kZXIgcGFzcyBlbmNvZGVyIHRoYXQgaXMgY3VycmVudGx5IG9wZW4sIGlmIGFueS4gKi9cbiAgZ2V0UmVuZGVyUGFzc0VuY29kZXIoKTogR1BVUmVuZGVyUGFzc0VuY29kZXIgfCB1bmRlZmluZWQ7XG4gIC8qKiBPcGVucyBhIHJlbmRlciBwYXNzIGVuY29kZXIgZm9yIHRoZSByZW5kZXIgcGFzcyBpZiBub25lIGlzIG9wZW4gKG9yIHRoZSBvcGVuIG9uZSBjYW5ub3QgYmUgbWVyZ2VkKS4gKi9cbiAgZW5zdXJlUmVuZGVyUGFzc0VuY29kZXIoZW5naW5lOiBFbmdpbmUsIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsIGRpc3BsYXlJZHg6IG51bWJlcik6IHZvaWQ7XG4gIC8qKiBEcm9wcyB0aGUgYnVuZGxlcyB3aG9zZSByZWNvcmRlZCBzdGF0ZSBubyBsb25nZXIgbWF0Y2hlcyAobWF0ZXJpYWxzLCBjYW1lcmFzLCBjdWxsaW5nIGZsYWdzLCBidWZmZXJzKS4gKi9cbiAgcHJlcGFyZVJlbmRlckJ1bmRsZXMoZW5naW5lOiBFbmdpbmUpOiB2b2lkO1xuICAvKiogRHJvcHMgdGhlIGNhY2hlZCBidW5kbGVzIGFuZCByZWxlYXNlcyB0aGUgR1BVIGN1bGxpbmcgYWxsb2NhdGlvbnMgb2YgdGhlaXIgZHJhd3MuICovXG4gIGNsZWFyUmVuZGVyQnVuZGxlQ2FjaGUoKTogdm9pZDtcbn1cblxuLyoqXG4gKiBSZWNvcmRzLCBjYWNoZXMgYW5kIGV4ZWN1dGVzIHRoZSByZW5kZXIgYnVuZGxlcyBvZiB0aGUgV2ViR1BVIGJhY2tlbmQuIEEgYnVuZGxlIGhvbGRzIHRoZSBjb21tYW5kcyBvZiBvbmUgcGFydCBvZiBhXG4gKiByZW5kZXIgcGFzcyAoc2VlIGBSZW5kZXJQYXNzUGFydGApLCByZXBsYXllZCBldmVyeSBmcmFtZTsgdGhlIHBlci1jb21tYW5kIHNldHRlcnMgc2tpcCBjb21tYW5kcyB0aGF0IHdvdWxkIHNldCB0aGUgc3RhdGUgYWxyZWFkeVxuICogc2V0IGJ5IHRoZSBwcmV2aW91cyBkcmF3IG9mIHRoZSBzYW1lIGVuY29kZXIuXG4gKlxuICogT3duZWQgYnkgYFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeWAsIHdoaWNoIGV4cG9zZXMgdGhlc2Ugb3BlcmF0aW9ucyB0aHJvdWdoIGl0cyBwdWJsaWMgbWV0aG9kcy5cbiAqL1xuZXhwb3J0IGNsYXNzIFdlYkdwdVJlbmRlckJ1bmRsZXMge1xuICBwcml2YXRlIF9fcmVzb3VyY2VzOiBXZWJHcHVSZW5kZXJCdW5kbGVSZXNvdXJjZXM7XG4gIC8qKiBTdGF0ZSBsYXN0IHJlY29yZGVkIGludG8gdGhlIGN1cnJlbnQgcmVuZGVyIGJ1bmRsZSBlbmNvZGVyLCB1c2VkIHRvIHNraXAgcmVkdW5kYW50IGNvbW1hbmRzLiAqL1xuICBwcml2YXRlIF9fYnVuZGxlUGlwZWxpbmU/OiBHUFVSZW5kZXJQaXBlbGluZTtcbiAgcHJpdmF0ZSBfX2J1bmRsZUJpbmRHcm91cHM6IChHUFVCaW5kR3JvdXAgfCB1bmRlZmluZWQpW10gPSBbXTtcbiAgcHJpdmF0ZSBfX2J1bmRsZVZlcnRleEJ1ZmZlcnM6ICh7IGJ1ZmZlcjogR1BVQnVmZmVyOyBvZmZzZXQ6IG51bWJlcjsgc2l6ZTogbnVtYmVyIH0gfCB1bmRlZmluZWQpW10gPSBbXTtcbiAgcHJpdmF0ZSBfX2J1bmRsZUluZGV4QnVmZmVyPzogQnVmZmVyUmFuZ2VCaW5kaW5nO1xuICBwcml2YXRlIF9fYnVuZGxlSW5kZXhGb3JtYXQ/OiBHUFVJbmRleEZvcm1hdDtcbiAgcHJpdmF0ZSBfX3JlbmRlckJ1bmRsZUVuY29kZXI/OiBHUFVSZW5kZXJCdW5kbGVFbmNvZGVyO1xuICAvKiogVGhlIGF0dGFjaG1lbnQgc3RhdGUgKGZvcm1hdHMgYW5kIHNhbXBsZSBjb3VudCkgb2YgdGhlIHJlbmRlciBidW5kbGUgZW5jb2Rlci4gU2VlIF9fdG9BdHRhY2htZW50U3RhdGVLZXkuICovXG4gIHByaXZhdGUgX19yZW5kZXJCdW5kbGVFbmNvZGVyS2V5Pzogc3RyaW5nO1xuICBwcml2YXRlIF9fcmVuZGVyQnVuZGxlRW5jb2Rlck93bmVyPzogUmVuZGVyUGFzcztcbiAgcHJpdmF0ZSBfX3JlbmRlckJ1bmRsZUVuY29kZXJEaXNwbGF5SWR4ID0gLTE7XG4gIC8qKiBUaGUgY2FjaGVkIHJlbmRlciBidW5kbGVzIGJ5IHJlbmRlciBwYXNzLCBkaXNwbGF5IGFuZCBwYXJ0LiBTZWUgX190b0J1bmRsZUtleS4gKi9cbiAgcHJpdmF0ZSBfX3JlbmRlckJ1bmRsZXM6IE1hcDxzdHJpbmcsIENhY2hlZFJlbmRlckJ1bmRsZT4gPSBuZXcgTWFwKCk7XG4gIC8qKiBUaGUgbnVtYmVyIG9mIHRoZSBjdXJyZW50IGZyYW1lLCB0byBmaW5kIHRoZSBjYWNoZWQgYnVuZGxlcyB0aGF0IGFyZSBub3QgdXNlZCBhbnltb3JlLiAqL1xuICBwcml2YXRlIF9fZnJhbWUgPSAwO1xuICAvKiogUmVuZGVyIGJ1bmRsZXMgd2FpdGluZyB0byBiZSBleGVjdXRlZCBpbiB0aGUgb3BlbiByZW5kZXIgcGFzcy4gU2VlIF9fZXhlY3V0ZVJlbmRlckJ1bmRsZSgpLiAqL1xuICBwcml2YXRlIF9fcGVuZGluZ1JlbmRlckJ1bmRsZXM6IEdQVVJlbmRlckJ1bmRsZVtdID0gW107XG5cbiAgY29uc3RydWN0b3IocmVzb3VyY2VzOiBXZWJHcHVSZW5kZXJCdW5kbGVSZXNvdXJjZXMpIHtcbiAgICB0aGlzLl9fcmVzb3VyY2VzID0gcmVzb3VyY2VzO1xuICB9XG5cbiAgcHJpdmF0ZSBnZXQgX193ZWJHcHVEZXZpY2VXcmFwcGVyKCk6IFdlYkdwdURldmljZVdyYXBwZXIgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fcmVzb3VyY2VzLmdldERldmljZVdyYXBwZXIoKTtcbiAgfVxuXG4gIHByaXZhdGUgX19nZXRSZXNvdXJjZShoYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlKTogV2ViR3B1UmVzb3VyY2UgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fcmVzb3VyY2VzLmdldFJlc291cmNlKGhhbmRsZSk7XG4gIH1cblxuICBwcml2YXRlIF9fZ2V0R3B1Q3VsbGluZygpOiBXZWJHcHVHcHVDdWxsaW5nIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3Jlc291cmNlcy5nZXRHcHVDdWxsaW5nKCk7XG4gIH1cblxuICAvKiogUmVjb3JkcyB0aGUgcGlwZWxpbmUgb2YgdGhlIG5leHQgZHJhdywgc2tpcHBpbmcgYSBwaXBlbGluZSB0aGF0IGlzIGFscmVhZHkgc2V0LiAqL1xuICBzZXRQaXBlbGluZShwaXBlbGluZTogR1BVUmVuZGVyUGlwZWxpbmUpIHtcbiAgICBpZiAodGhpcy5fX2J1bmRsZVBpcGVsaW5lICE9PSBwaXBlbGluZSkge1xuICAgICAgdGhpcy5fX3JlbmRlckJ1bmRsZUVuY29kZXIhLnNldFBpcGVsaW5lKHBpcGVsaW5lKTtcbiAgICAgIHRoaXMuX19idW5kbGVQaXBlbGluZSA9IHBpcGVsaW5lO1xuICAgIH1cbiAgfVxuXG4gIC8qKiBSZWNvcmRzIGEgYmluZCBncm91cCBvZiB0aGUgbmV4dCBkcmF3LCBza2lwcGluZyBhIGdyb3VwIHRoYXQgaXMgYWxyZWFkeSBib3VuZCBhdCB0aGF0IGluZGV4LiAqL1xuICBzZXRCaW5kR3JvdXAoaW5kZXg6IG51bWJlciwgYmluZEdyb3VwOiBHUFVCaW5kR3JvdXApIHtcbiAgICBjb25zdCBib3VuZEJpbmRHcm91cHMgPSB0aGlzLl9fYnVuZGxlQmluZEdyb3VwcztcbiAgICBpZiAoYm91bmRCaW5kR3JvdXBzW2luZGV4XSAhPT0gYmluZEdyb3VwKSB7XG4gICAgICB0aGlzLl9fcmVuZGVyQnVuZGxlRW5jb2RlciEuc2V0QmluZEdyb3VwKGluZGV4LCBiaW5kR3JvdXApO1xuICAgICAgYm91bmRCaW5kR3JvdXBzW2luZGV4XSA9IGJpbmRHcm91cDtcbiAgICB9XG4gIH1cblxuICAvKiogUmVjb3JkcyBhIHZlcnRleCBidWZmZXIgb2YgdGhlIG5leHQgZHJhdywgc2tpcHBpbmcgYSByYW5nZSB0aGF0IGlzIGFscmVhZHkgYm91bmQgYXQgdGhhdCBzbG90LiAqL1xuICBzZXRWZXJ0ZXhCdWZmZXIoaW5kZXg6IG51bWJlciwgcmFuZ2U6IEJ1ZmZlclJhbmdlQmluZGluZykge1xuICAgIGNvbnN0IGJvdW5kVmVydGV4QnVmZmVycyA9IHRoaXMuX19idW5kbGVWZXJ0ZXhCdWZmZXJzO1xuICAgIGlmIChib3VuZFZlcnRleEJ1ZmZlcnNbaW5kZXhdICE9PSByYW5nZSkge1xuICAgICAgdGhpcy5fX3JlbmRlckJ1bmRsZUVuY29kZXIhLnNldFZlcnRleEJ1ZmZlcihpbmRleCwgcmFuZ2UuYnVmZmVyLCByYW5nZS5vZmZzZXQsIHJhbmdlLnNpemUpO1xuICAgICAgYm91bmRWZXJ0ZXhCdWZmZXJzW2luZGV4XSA9IHJhbmdlO1xuICAgIH1cbiAgfVxuXG4gIC8qKiBSZWNvcmRzIHRoZSBpbmRleCBidWZmZXIgb2YgdGhlIG5leHQgZHJhdywgc2tpcHBpbmcgYSByYW5nZSBhbmQgZm9ybWF0IHRoYXQgYXJlIGFscmVhZHkgc2V0LiAqL1xuICBzZXRJbmRleEJ1ZmZlcihyYW5nZTogQnVmZmVyUmFuZ2VCaW5kaW5nLCBmb3JtYXQ6IEdQVUluZGV4Rm9ybWF0KSB7XG4gICAgaWYgKHRoaXMuX19idW5kbGVJbmRleEJ1ZmZlciAhPT0gcmFuZ2UgfHwgdGhpcy5fX2J1bmRsZUluZGV4Rm9ybWF0ICE9PSBmb3JtYXQpIHtcbiAgICAgIHRoaXMuX19yZW5kZXJCdW5kbGVFbmNvZGVyIS5zZXRJbmRleEJ1ZmZlcihyYW5nZS5idWZmZXIsIGZvcm1hdCwgcmFuZ2Uub2Zmc2V0LCByYW5nZS5zaXplKTtcbiAgICAgIHRoaXMuX19idW5kbGVJbmRleEJ1ZmZlciA9IHJhbmdlO1xuICAgICAgdGhpcy5fX2J1bmRsZUluZGV4Rm9ybWF0ID0gZm9ybWF0O1xuICAgIH1cbiAgfVxuXG4gIGRyYXcodmVydGV4Q291bnQ6IG51bWJlciwgaW5zdGFuY2VDb3VudD86IG51bWJlcikge1xuICAgIGlmIChpbnN0YW5jZUNvdW50ID09IG51bGwpIHtcbiAgICAgIHRoaXMuX19yZW5kZXJCdW5kbGVFbmNvZGVyIS5kcmF3KHZlcnRleENvdW50KTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5fX3JlbmRlckJ1bmRsZUVuY29kZXIhLmRyYXcodmVydGV4Q291bnQsIGluc3RhbmNlQ291bnQpO1xuICAgIH1cbiAgfVxuXG4gIGRyYXdJbmRleGVkKGluZGV4Q291bnQ6IG51bWJlciwgaW5zdGFuY2VDb3VudD86IG51bWJlcikge1xuICAgIGlmIChpbnN0YW5jZUNvdW50ID09IG51bGwpIHtcbiAgICAgIHRoaXMuX19yZW5kZXJCdW5kbGVFbmNvZGVyIS5kcmF3SW5kZXhlZChpbmRleENvdW50KTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5fX3JlbmRlckJ1bmRsZUVuY29kZXIhLmRyYXdJbmRleGVkKGluZGV4Q291bnQsIGluc3RhbmNlQ291bnQpO1xuICAgIH1cbiAgfVxuXG4gIGRyYXdJbmRpcmVjdChpbmRpcmVjdEJ1ZmZlcjogR1BVQnVmZmVyLCBpbmRpcmVjdE9mZnNldDogbnVtYmVyKSB7XG4gICAgdGhpcy5fX3JlbmRlckJ1bmRsZUVuY29kZXIhLmRyYXdJbmRpcmVjdChpbmRpcmVjdEJ1ZmZlciwgaW5kaXJlY3RPZmZzZXQpO1xuICB9XG5cbiAgZHJhd0luZGV4ZWRJbmRpcmVjdChpbmRpcmVjdEJ1ZmZlcjogR1BVQnVmZmVyLCBpbmRpcmVjdE9mZnNldDogbnVtYmVyKSB7XG4gICAgdGhpcy5fX3JlbmRlckJ1bmRsZUVuY29kZXIhLmRyYXdJbmRleGVkSW5kaXJlY3QoaW5kaXJlY3RCdWZmZXIsIGluZGlyZWN0T2Zmc2V0KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBGaW5pc2hlcyB0aGUgcmVuZGVyIGJ1bmRsZSBlbmNvZGVyIGludG8gdGhlIG9wZW4gcmVuZGVyIHBhc3MgZW5jb2Rlciwgd2hlbiBpdCB3YXMgcmVjb3JkZWQgZm9yIGl0LlxuICAgKiBXaXRoIGBjaGVja093bmVyYCBmYWxzZSwgYW55IG9wZW4gYnVuZGxlIGVuY29kZXIgaXMgZmluaXNoZWQgKGV4dGVybmFsIHJlbmRlcmluZykuXG4gICAqL1xuICBmaW5pc2hJbnRvUGFzcyhcbiAgICByZW5kZXJQYXNzRW5jb2RlcjogR1BVUmVuZGVyUGFzc0VuY29kZXIsXG4gICAgb3duZXI6IFJlbmRlclBhc3MgfCB1bmRlZmluZWQsXG4gICAgZGlzcGxheUlkeDogbnVtYmVyLFxuICAgIGNoZWNrT3duZXIgPSB0cnVlXG4gICkge1xuICAgIGlmICh0aGlzLl9fcmVuZGVyQnVuZGxlRW5jb2RlciA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGlmIChcbiAgICAgIGNoZWNrT3duZXIgJiZcbiAgICAgICh0aGlzLl9fcmVuZGVyQnVuZGxlRW5jb2Rlck93bmVyICE9PSBvd25lciB8fCB0aGlzLl9fcmVuZGVyQnVuZGxlRW5jb2RlckRpc3BsYXlJZHggIT09IGRpc3BsYXlJZHgpXG4gICAgKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHJlbmRlclBhc3NFbmNvZGVyLmV4ZWN1dGVCdW5kbGVzKFt0aGlzLl9fcmVuZGVyQnVuZGxlRW5jb2Rlci5maW5pc2goKV0pO1xuICAgIHRoaXMuX19jbGVhclJlbmRlckJ1bmRsZUVuY29kZXIoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBFbmRzIHRoZSByZW5kZXIgYnVuZGxlIGVuY29kZXIgd2l0aG91dCBmaW5pc2hpbmcgaXQgKHRoZSBidW5kbGUgaXMgZHJvcHBlZCkuXG4gICAqL1xuICBjbGVhclJlbmRlckJ1bmRsZUVuY29kZXIoKSB7XG4gICAgdGhpcy5fX2NsZWFyUmVuZGVyQnVuZGxlRW5jb2RlcigpO1xuICB9XG5cbiAgLyoqIE5vdGlmaWVzIHRoZSBzdGFydCBvZiBhIGZyYW1lLiAqL1xuICBiZWdpbkZyYW1lKCkge1xuICAgIHRoaXMuX19mcmFtZSsrO1xuICB9XG5cbiAgLyoqXG4gICAqIERyb3BzIGV2ZXJ5IGNhY2hlZCByZW5kZXIgYnVuZGxlLiBUaGUgR1BVIGN1bGxpbmcgYWxsb2NhdGlvbnMgb2YgdGhlIGRyb3BwZWQgYnVuZGxlcyBhcmUgcmVsZWFzZWQgYnlcbiAgICogdGhlIHJlcG9zaXRvcnkgKHNlZSBjbGVhclJlbmRlckJ1bmRsZUNhY2hlKS5cbiAgICovXG4gIGNsZWFyQ2FjaGUoKSB7XG4gICAgdGhpcy5fX3JlbmRlckJ1bmRsZXMuY2xlYXIoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgcmVuZGVyIGJ1bmRsZSBlbmNvZGVyIGZvciBlZmZpY2llbnQgcmVuZGVyaW5nLlxuICAgKiBSZW5kZXIgYnVuZGxlcyBhbGxvdyBwcmUtcmVjb3JkaW5nIG9mIHJlbmRlcmluZyBjb21tYW5kcyBmb3IgYmV0dGVyIHBlcmZvcm1hbmNlLlxuICAgKlxuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFRoZSByZW5kZXIgcGFzcyB0aGF0IHdpbGwgdXNlIHRoaXMgcmVuZGVyIGJ1bmRsZSBlbmNvZGVyXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0UmVuZGVyQnVuZGxlRGVzY3JpcHRvcihcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLFxuICAgIGRpc3BsYXlJZHg6IG51bWJlclxuICApOiBHUFVSZW5kZXJCdW5kbGVFbmNvZGVyRGVzY3JpcHRvciB7XG4gICAgY29uc3QgZnJhbWVidWZmZXIgPSByZW5kZXJQYXNzLmdldEZyYW1lYnVmZmVyKCk7XG4gICAgY29uc3QgcmVzb2x2ZUZyYW1lYnVmZmVyID0gcmVuZGVyUGFzcy5nZXRSZXNvbHZlRnJhbWVidWZmZXIoKTtcbiAgICBsZXQgY29sb3JGb3JtYXRzOiBHUFVUZXh0dXJlRm9ybWF0W10gPSBbXTtcbiAgICBsZXQgZGVwdGhTdGVuY2lsRm9ybWF0OiBHUFVUZXh0dXJlRm9ybWF0IHwgdW5kZWZpbmVkO1xuICAgIGxldCBzYW1wbGVDb3VudCA9IDE7XG4gICAgY29uc3Qgd2VieHJTeXN0ZW0gPSBlbmdpbmUuX3dlYlhSU3lzdGVtSWZFbmFibGVkO1xuICAgIGlmIChmcmFtZWJ1ZmZlciAhPSBudWxsKSB7XG4gICAgICBmb3IgKGNvbnN0IGNvbG9yQXR0YWNobWVudCBvZiBmcmFtZWJ1ZmZlci5jb2xvckF0dGFjaG1lbnRzKSB7XG4gICAgICAgIGlmIChjb2xvckF0dGFjaG1lbnQgPT0gbnVsbCkge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IHRleHR1cmVSZXNvdXJjZVVpZCA9IChjb2xvckF0dGFjaG1lbnQgYXMgeyBfdGV4dHVyZVJlc291cmNlVWlkPzogV2ViR0xSZXNvdXJjZUhhbmRsZSB9KVxuICAgICAgICAgIC5fdGV4dHVyZVJlc291cmNlVWlkO1xuICAgICAgICBpZiAodGV4dHVyZVJlc291cmNlVWlkID09IG51bGwgfHwgdGV4dHVyZVJlc291cmNlVWlkIDwgMCkge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IHRleHR1cmUgPSB0aGlzLl9fZ2V0UmVzb3VyY2UodGV4dHVyZVJlc291cmNlVWlkKSBhcyBHUFVUZXh0dXJlIHwgdW5kZWZpbmVkO1xuICAgICAgICBpZiAodGV4dHVyZSAhPSBudWxsKSB7XG4gICAgICAgICAgY29sb3JGb3JtYXRzLnB1c2godGV4dHVyZS5mb3JtYXQpO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIGlmIChyZXNvbHZlRnJhbWVidWZmZXIgIT0gbnVsbCAmJiBmcmFtZWJ1ZmZlci5jb2xvckF0dGFjaG1lbnRzLmxlbmd0aCA+IDApIHtcbiAgICAgICAgY29uc3QgbXNhYUF0dGFjaG1lbnQgPSBmcmFtZWJ1ZmZlci5jb2xvckF0dGFjaG1lbnRzWzBdIGFzIFJlbmRlckJ1ZmZlciB8IHVuZGVmaW5lZDtcbiAgICAgICAgY29uc3Qgc2FtcGxlZENvdW50ID0gbXNhYUF0dGFjaG1lbnQ/LnNhbXBsZUNvdW50O1xuICAgICAgICBpZiAodHlwZW9mIHNhbXBsZWRDb3VudCA9PT0gJ251bWJlcicgJiYgc2FtcGxlZENvdW50ID4gMCkge1xuICAgICAgICAgIHNhbXBsZUNvdW50ID0gc2FtcGxlZENvdW50O1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIGlmIChmcmFtZWJ1ZmZlci5kZXB0aEF0dGFjaG1lbnQgIT0gbnVsbCkge1xuICAgICAgICBjb25zdCBkZXB0aFRleHR1cmVVaWQgPSAoZnJhbWVidWZmZXIuZGVwdGhBdHRhY2htZW50IGFzIHsgX3RleHR1cmVSZXNvdXJjZVVpZD86IFdlYkdMUmVzb3VyY2VIYW5kbGUgfSlcbiAgICAgICAgICAuX3RleHR1cmVSZXNvdXJjZVVpZDtcbiAgICAgICAgaWYgKGRlcHRoVGV4dHVyZVVpZCAhPSBudWxsICYmIGRlcHRoVGV4dHVyZVVpZCA+PSAwKSB7XG4gICAgICAgICAgY29uc3QgZGVwdGhUZXh0dXJlID0gdGhpcy5fX2dldFJlc291cmNlKGRlcHRoVGV4dHVyZVVpZCkgYXMgR1BVVGV4dHVyZSB8IHVuZGVmaW5lZDtcbiAgICAgICAgICBkZXB0aFN0ZW5jaWxGb3JtYXQgPSBkZXB0aFRleHR1cmU/LmZvcm1hdDtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBkZXB0aFN0ZW5jaWxGb3JtYXQgPSB1bmRlZmluZWQ7XG4gICAgICAgIH1cbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGRlcHRoU3RlbmNpbEZvcm1hdCA9IHVuZGVmaW5lZDtcbiAgICAgIH1cbiAgICB9IGVsc2UgaWYgKHdlYnhyU3lzdGVtPy5pc1dlYlhSTW9kZSAmJiByZW5kZXJQYXNzLmlzT3V0cHV0Rm9yVnIpIHtcbiAgICAgIGNvbnN0IHZpZXcgPSBlbmdpbmUuZW5naW5lU3RhdGUueHJQb3NlV2ViR1BVIS52aWV3c1tkaXNwbGF5SWR4XTtcbiAgICAgIGNvbnN0IHN1YkltYWdlID0gZW5naW5lLmVuZ2luZVN0YXRlLnhyR3B1QmluZGluZy5nZXRWaWV3U3ViSW1hZ2UoXG4gICAgICAgIGVuZ2luZS5lbmdpbmVTdGF0ZS54clByb2plY3Rpb25MYXllcldlYkdQVSEsXG4gICAgICAgIHZpZXdcbiAgICAgICk7XG4gICAgICBjb2xvckZvcm1hdHMgPSBbc3ViSW1hZ2UuY29sb3JUZXh0dXJlLmZvcm1hdF07XG4gICAgICBkZXB0aFN0ZW5jaWxGb3JtYXQgPSBzdWJJbWFnZS5kZXB0aFN0ZW5jaWxUZXh0dXJlLmZvcm1hdDtcbiAgICB9IGVsc2Uge1xuICAgICAgY29sb3JGb3JtYXRzID0gW25hdmlnYXRvci5ncHUuZ2V0UHJlZmVycmVkQ2FudmFzRm9ybWF0KCldO1xuICAgICAgY29uc3Qgc3lzdGVtRGVwdGhUZXh0dXJlID0gdGhpcy5fX3Jlc291cmNlcy5nZXRTeXN0ZW1EZXB0aFRleHR1cmUoKTtcbiAgICAgIGRlcHRoU3RlbmNpbEZvcm1hdCA9XG4gICAgICAgIHN5c3RlbURlcHRoVGV4dHVyZSAhPSBudWxsID8gc3lzdGVtRGVwdGhUZXh0dXJlLmZvcm1hdCA6IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5zeXN0ZW1EZXB0aEZvcm1hdDtcbiAgICB9XG5cbiAgICBpZiAoY29sb3JGb3JtYXRzLmxlbmd0aCA9PT0gMCkge1xuICAgICAgY29sb3JGb3JtYXRzID0gW25hdmlnYXRvci5ncHUuZ2V0UHJlZmVycmVkQ2FudmFzRm9ybWF0KCldO1xuICAgIH1cblxuICAgIGNvbnN0IGRlc2NyaXB0b3IgPSB7XG4gICAgICBjb2xvckZvcm1hdHMsXG4gICAgICBkZXB0aFN0ZW5jaWxGb3JtYXQsXG4gICAgICBzYW1wbGVDb3VudCxcbiAgICB9O1xuXG4gICAgcmV0dXJuIGRlc2NyaXB0b3I7XG4gIH1cblxuICAvKiogQSBrZXkgb2YgdGhlIGF0dGFjaG1lbnQgc3RhdGUgb2YgYSByZW5kZXIgYnVuZGxlIGRlc2NyaXB0b3I6IHRoZSBjb2xvciBhbmQgZGVwdGggZm9ybWF0cyBhbmQgdGhlIHNhbXBsZSBjb3VudC4gKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX190b0F0dGFjaG1lbnRTdGF0ZUtleShkZXNjcmlwdG9yOiBHUFVSZW5kZXJCdW5kbGVFbmNvZGVyRGVzY3JpcHRvcikge1xuICAgIHJldHVybiBgJHtBcnJheS5mcm9tKGRlc2NyaXB0b3IuY29sb3JGb3JtYXRzKS5qb2luKCcsJyl9fCR7ZGVzY3JpcHRvci5kZXB0aFN0ZW5jaWxGb3JtYXQgPz8gJyd9fCR7ZGVzY3JpcHRvci5zYW1wbGVDb3VudH1gO1xuICB9XG5cbiAgLyoqIFRoZSBhdHRhY2htZW50IHN0YXRlIHRoZSByZW5kZXIgcGFzcyBoYXMgbm93IChpdCBjaGFuZ2VzIHdoZW4gdGhlIHJlbmRlciBwYXNzIGlzIHJldGFyZ2V0ZWQpLiAqL1xuICBwcml2YXRlIF9fZ2V0QXR0YWNobWVudFN0YXRlS2V5KGVuZ2luZTogRW5naW5lLCByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLCBkaXNwbGF5SWR4OiBudW1iZXIpIHtcbiAgICByZXR1cm4gV2ViR3B1UmVuZGVyQnVuZGxlcy5fX3RvQXR0YWNobWVudFN0YXRlS2V5KHRoaXMuX19nZXRSZW5kZXJCdW5kbGVEZXNjcmlwdG9yKGVuZ2luZSwgcmVuZGVyUGFzcywgZGlzcGxheUlkeCkpO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBhdHRhY2htZW50IHN0YXRlIG9mIHRoZSByZW5kZXIgYnVuZGxlIGVuY29kZXIgYmVpbmcgcmVjb3JkZWQsIHdoaWNoIHRoZSByZW5kZXIgcGlwZWxpbmVzIHJlY29yZGVkIGludG8gaXQgYXJlXG4gICAqIGNyZWF0ZWQgZm9yIChzbyB0aGUgcGlwZWxpbmUgY2FjaGUga2V5cyB0aGVtIGJ5IGl0KS5cbiAgICovXG4gIGdldFJlbmRlckJ1bmRsZUVuY29kZXJBdHRhY2htZW50U3RhdGVLZXkoKTogc3RyaW5nIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3JlbmRlckJ1bmRsZUVuY29kZXJLZXk7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX3RvQnVuZGxlS2V5KHJlbmRlclBhc3M6IFJlbmRlclBhc3MsIGRpc3BsYXlJZHg6IG51bWJlciwgcGFydDogUmVuZGVyUGFzc1BhcnQpIHtcbiAgICByZXR1cm4gYCR7cmVuZGVyUGFzcy5yZW5kZXJQYXNzVUlEfS0ke2Rpc3BsYXlJZHh9LSR7cGFydH1gO1xuICB9XG5cbiAgLyoqIERyb3BzIGEgY2FjaGVkIHJlbmRlciBidW5kbGUsIGFuZCB0aGUgR1BVIGN1bGxpbmcgYWxsb2NhdGlvbnMgb2YgaXRzIGRyYXdzLiAqL1xuICBwcml2YXRlIF9fZHJvcFJlbmRlckJ1bmRsZShidW5kbGVLZXk6IHN0cmluZykge1xuICAgIGlmICh0aGlzLl9fcmVuZGVyQnVuZGxlcy5kZWxldGUoYnVuZGxlS2V5KSkge1xuICAgICAgdGhpcy5fX2dldEdwdUN1bGxpbmcoKT8ucmV0aXJlQnVuZGxlKGJ1bmRsZUtleSk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIERyb3BzIHRoZSBjYWNoZWQgcmVuZGVyIGJ1bmRsZXMgdGhhdCB3ZXJlIG5vdCB1c2VkIGluIHRoZSBsYXN0IGZyYW1lcy5cbiAgICovXG4gIHByaXZhdGUgX19kcm9wVW51c2VkUmVuZGVyQnVuZGxlcygpIHtcbiAgICBmb3IgKGNvbnN0IFtidW5kbGVLZXksIGNhY2hlZF0gb2YgdGhpcy5fX3JlbmRlckJ1bmRsZXMpIHtcbiAgICAgIGlmICh0aGlzLl9fZnJhbWUgLSBjYWNoZWQubGFzdFVzZWRGcmFtZSA+IFVOVVNFRF9SRU5ERVJfQlVORExFX0xJRkVUSU1FKSB7XG4gICAgICAgIHRoaXMuX19kcm9wUmVuZGVyQnVuZGxlKGJ1bmRsZUtleSk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgY3JlYXRlUmVuZGVyQnVuZGxlRW5jb2RlcihlbmdpbmU6IEVuZ2luZSwgcmVuZGVyUGFzczogUmVuZGVyUGFzcywgZGlzcGxheUlkeDogbnVtYmVyKSB7XG4gICAgY29uc3QgZ3B1RGV2aWNlID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZTtcbiAgICBjb25zdCByZW5kZXJCdW5kbGVEZXNjcmlwdG9yID0gdGhpcy5fX2dldFJlbmRlckJ1bmRsZURlc2NyaXB0b3IoZW5naW5lLCByZW5kZXJQYXNzLCBkaXNwbGF5SWR4KTtcbiAgICBjb25zdCBkZXNjcmlwdG9yS2V5ID0gV2ViR3B1UmVuZGVyQnVuZGxlcy5fX3RvQXR0YWNobWVudFN0YXRlS2V5KHJlbmRlckJ1bmRsZURlc2NyaXB0b3IpO1xuXG4gICAgdGhpcy5fX3JlbmRlckJ1bmRsZUVuY29kZXJPd25lciA9IHJlbmRlclBhc3M7XG4gICAgdGhpcy5fX3JlbmRlckJ1bmRsZUVuY29kZXJEaXNwbGF5SWR4ID0gZGlzcGxheUlkeDtcbiAgICBpZiAodGhpcy5fX3JlbmRlckJ1bmRsZUVuY29kZXIgIT0gbnVsbCAmJiB0aGlzLl9fcmVuZGVyQnVuZGxlRW5jb2RlcktleSA9PT0gZGVzY3JpcHRvcktleSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIHRoaXMuX19yZW5kZXJCdW5kbGVFbmNvZGVyID0gZ3B1RGV2aWNlLmNyZWF0ZVJlbmRlckJ1bmRsZUVuY29kZXIocmVuZGVyQnVuZGxlRGVzY3JpcHRvcik7XG4gICAgdGhpcy5fX3JlbmRlckJ1bmRsZUVuY29kZXJLZXkgPSBkZXNjcmlwdG9yS2V5O1xuICAgIHRoaXMuX19yZXNldEJ1bmRsZUVuY29kZXJTdGF0ZSgpO1xuICAgIC8vIFRoZSBHUFUgY3VsbGluZyBhbGxvY2F0aW9ucyBtYWRlIGJ5IHRoZSBkcmF3cyBvZiB0aGlzIGVuY29kZXIgYmVsb25nIHRvIHRoZSBidW5kbGUgaXQgcHJvZHVjZXMuXG4gICAgaWYgKGVuZ2luZS5jb25maWcuaXNHcHVDdWxsaW5nRW5hYmxlZCkge1xuICAgICAgdGhpcy5fX3Jlc291cmNlcy5lbnN1cmVHcHVDdWxsaW5nKCk7XG4gICAgfVxuICAgIHRoaXMuX19nZXRHcHVDdWxsaW5nKCk/LmJlZ2luUmVjb3JkaW5nKCk7XG4gIH1cblxuICAvKipcbiAgICogRm9yZ2V0cyB0aGUgc3RhdGUgcmVjb3JkZWQgaW50byB0aGUgcmVuZGVyIGJ1bmRsZSBlbmNvZGVyLiBBIG5ldyBlbmNvZGVyIHN0YXJ0cyB3aXRob3V0IGFueVxuICAgKiBwaXBlbGluZSwgYmluZCBncm91cCBvciBidWZmZXIgc2V0LlxuICAgKi9cbiAgcHJpdmF0ZSBfX3Jlc2V0QnVuZGxlRW5jb2RlclN0YXRlKCkge1xuICAgIHRoaXMuX19idW5kbGVQaXBlbGluZSA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fYnVuZGxlQmluZEdyb3Vwcy5sZW5ndGggPSAwO1xuICAgIHRoaXMuX19idW5kbGVWZXJ0ZXhCdWZmZXJzLmxlbmd0aCA9IDA7XG4gICAgdGhpcy5fX2J1bmRsZUluZGV4QnVmZmVyID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19idW5kbGVJbmRleEZvcm1hdCA9IHVuZGVmaW5lZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBFeGVjdXRlcyB0aGUgYmF0Y2hlZCByZW5kZXIgYnVuZGxlcyBpbiB0aGUgb3BlbiByZW5kZXIgcGFzcy5cbiAgICovXG4gIGV4ZWN1dGVQZW5kaW5nQnVuZGxlcygpIHtcbiAgICBjb25zdCBwZW5kaW5nUmVuZGVyQnVuZGxlcyA9IHRoaXMuX19wZW5kaW5nUmVuZGVyQnVuZGxlcztcbiAgICBjb25zdCByZW5kZXJQYXNzRW5jb2RlciA9IHRoaXMuX19yZXNvdXJjZXMuZ2V0UmVuZGVyUGFzc0VuY29kZXIoKTtcbiAgICBpZiAocGVuZGluZ1JlbmRlckJ1bmRsZXMubGVuZ3RoID09PSAwIHx8IHJlbmRlclBhc3NFbmNvZGVyID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgcmVuZGVyUGFzc0VuY29kZXIuZXhlY3V0ZUJ1bmRsZXMocGVuZGluZ1JlbmRlckJ1bmRsZXMpO1xuICAgIHBlbmRpbmdSZW5kZXJCdW5kbGVzLmxlbmd0aCA9IDA7XG4gIH1cblxuICBwcml2YXRlIF9fY2xlYXJSZW5kZXJCdW5kbGVFbmNvZGVyKCkge1xuICAgIC8vIFRoZSBidW5kbGUgb2YgdGhlIGVuY29kZXIgaXMgZWl0aGVyIGRyb3BwZWQgb3IgZXhlY3V0ZWQgb25jZSB3aXRob3V0IGJlaW5nIGNhY2hlZDogaW4gYm90aCBjYXNlcyB0aGUgR1BVXG4gICAgLy8gY3VsbGluZyBhbGxvY2F0aW9ucyBvZiBpdHMgZHJhd3MgYXJlIHJlbGVhc2VkIGFmdGVyIHRoZSBmcmFtZS5cbiAgICB0aGlzLl9fZ2V0R3B1Q3VsbGluZygpPy5hYm9ydFJlY29yZGluZygpO1xuICAgIHRoaXMuX19yZW5kZXJCdW5kbGVFbmNvZGVyID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19yZXNldEJ1bmRsZUVuY29kZXJTdGF0ZSgpO1xuICAgIHRoaXMuX19yZW5kZXJCdW5kbGVFbmNvZGVyS2V5ID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19yZW5kZXJCdW5kbGVFbmNvZGVyT3duZXIgPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX3JlbmRlckJ1bmRsZUVuY29kZXJEaXNwbGF5SWR4ID0gLTE7XG4gIH1cblxuICAvKipcbiAgICogQ2FjaGVzIHRoZSByZXN1bHQgb2YgYSByZWNvcmRpbmcsIG9yIGRyb3BzIHRoZSBjYWNoZSB3aGVuIGNhY2hpbmcgaXMgZGlzYWJsZWQuXG4gICAqIEBwYXJhbSByZW5kZXJCdW5kbGUgLSBUaGUgcmVjb3JkZWQgYnVuZGxlLCBvciB1bmRlZmluZWQgd2hlbiBub3RoaW5nIHdhcyBkcmF3blxuICAgKi9cbiAgcHJpdmF0ZSBfX2NhY2hlUmVuZGVyQnVuZGxlKGVuZ2luZTogRW5naW5lLCBidW5kbGVLZXk6IHN0cmluZywgcmVuZGVyQnVuZGxlOiBHUFVSZW5kZXJCdW5kbGUgfCB1bmRlZmluZWQpIHtcbiAgICBpZiAoZW5naW5lLmNvbmZpZy5jYWNoZVdlYkdwdVJlbmRlckJ1bmRsZXMpIHtcbiAgICAgIHRoaXMuX19nZXRHcHVDdWxsaW5nKCk/LmZpbmlzaFJlY29yZGluZyhidW5kbGVLZXkpO1xuICAgICAgdGhpcy5fX3JlbmRlckJ1bmRsZXMuc2V0KGJ1bmRsZUtleSwge1xuICAgICAgICByZW5kZXJCdW5kbGUsXG4gICAgICAgIGF0dGFjaG1lbnRTdGF0ZUtleTogdGhpcy5fX3JlbmRlckJ1bmRsZUVuY29kZXJLZXkhLFxuICAgICAgICBsYXN0VXNlZEZyYW1lOiB0aGlzLl9fZnJhbWUsXG4gICAgICB9KTtcbiAgICAgIHRoaXMuX19kcm9wVW51c2VkUmVuZGVyQnVuZGxlcygpO1xuICAgIH0gZWxzZSB7XG4gICAgICB0aGlzLl9fZ2V0R3B1Q3VsbGluZygpPy5maW5pc2hSZWNvcmRpbmcodW5kZWZpbmVkKTtcbiAgICAgIHRoaXMuX19yZXNvdXJjZXMuY2xlYXJSZW5kZXJCdW5kbGVDYWNoZSgpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBSZWNvcmRzIGEgcGFydCBvZiBhIHJlbmRlciBwYXNzIGludG8gYSBuZXcgcmVuZGVyIGJ1bmRsZSBhbmQgY2FjaGVzIGl0LlxuICAgKiBAcmV0dXJucyBUaGUgYnVuZGxlLCBvciB1bmRlZmluZWQgd2hlbiBub3RoaW5nIHdhcyBkcmF3blxuICAgKi9cbiAgcHJpdmF0ZSBfX3JlY29yZFJlbmRlckJ1bmRsZShcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLFxuICAgIGRpc3BsYXlJZHg6IG51bWJlcixcbiAgICBwYXJ0OiBSZW5kZXJQYXNzUGFydCxcbiAgICByZWNvcmRQYXJ0OiAocGFydDogUmVuZGVyUGFzc1BhcnQpID0+IGJvb2xlYW5cbiAgKTogR1BVUmVuZGVyQnVuZGxlIHwgdW5kZWZpbmVkIHtcbiAgICB0aGlzLmNyZWF0ZVJlbmRlckJ1bmRsZUVuY29kZXIoZW5naW5lLCByZW5kZXJQYXNzLCBkaXNwbGF5SWR4KTtcbiAgICBjb25zdCBpc0RyYXduID0gcmVjb3JkUGFydChwYXJ0KTtcbiAgICBjb25zdCByZW5kZXJCdW5kbGUgPSBpc0RyYXduID8gdGhpcy5fX3JlbmRlckJ1bmRsZUVuY29kZXIhLmZpbmlzaCgpIDogdW5kZWZpbmVkO1xuICAgIHRoaXMuX19jYWNoZVJlbmRlckJ1bmRsZShlbmdpbmUsIFdlYkdwdVJlbmRlckJ1bmRsZXMuX190b0J1bmRsZUtleShyZW5kZXJQYXNzLCBkaXNwbGF5SWR4LCBwYXJ0KSwgcmVuZGVyQnVuZGxlKTtcbiAgICB0aGlzLl9fY2xlYXJSZW5kZXJCdW5kbGVFbmNvZGVyKCk7XG4gICAgcmV0dXJuIHJlbmRlckJ1bmRsZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEcmF3cyBhIHJlbmRlciBwYXNzIHdpdGggaXRzIGNhY2hlZCByZW5kZXIgYnVuZGxlcywgYW5kIHJlY29yZHMgdGhlIG9uZXMgdGhhdCBhcmUgbWlzc2luZyBvciB3aG9zZSBkcmF3cyBjaGFuZ2VkLlxuICAgKlxuICAgKiBPbmx5IHRoZSBjaGFuZ2VkIHBhcnQgb2YgdGhlIHJlbmRlciBwYXNzIGlzIHJlY29yZGVkIGFnYWluOiB0aGUgYnVuZGxlcyBvZiB0aGUgb3RoZXIgcGFydCBhbmQgb2YgdGhlIG90aGVyIHJlbmRlclxuICAgKiBwYXNzZXMgc3RheSB2YWxpZC4gQWxsIHRoZSBwYXJ0cyBhcmUgcmVjb3JkZWQgYmVmb3JlIHRoZSBmaXJzdCBvbmUgaXMgZXhlY3V0ZWQsIGJlY2F1c2UgcmVjb3JkaW5nIGNhbiBlbmQgdGhlIG9wZW5cbiAgICogcmVuZGVyIHBhc3MgKGUuZy4gdG8gZ2VuZXJhdGUgbWlwbWFwcykuXG4gICAqXG4gICAqIEBwYXJhbSByZWNvcmRQYXJ0IC0gUmVjb3JkcyB0aGUgZHJhd3Mgb2YgYSBwYXJ0IGFuZCByZXR1cm5zIHdoZXRoZXIgc29tZXRoaW5nIHdhcyBkcmF3blxuICAgKiBAcGFyYW0gZXhlY3V0ZXNJbW1lZGlhdGVseSAtIFdoZXRoZXIgdGhlIGJ1bmRsZXMgbXVzdCBiZSBleGVjdXRlZCBub3csIGJlY2F1c2UgdGhlIHJlbmRlciBwYXNzIGVuY29kZXIgaXMgdXNlZCBmb3JcbiAgICogICBkaXJlY3QgZHJhd2luZyBhZnRlcndhcmRzLiBPdGhlcndpc2UgdGhleSBhcmUgYmF0Y2hlZCB1bnRpbCB0aGUgcGFzcyBpcyBlbmRlZFxuICAgKiBAcmV0dXJucyBXaGV0aGVyIGEgcGFydCB3YXMgcmVjb3JkZWQsIGFuZCB3aGV0aGVyIHRoZSByZW5kZXIgcGFzcyBkcmF3cyBzb21ldGhpbmdcbiAgICovXG4gIHJlbmRlcldpdGhSZW5kZXJCdW5kbGVzKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsXG4gICAgZGlzcGxheUlkeDogbnVtYmVyLFxuICAgIHJlY29yZFBhcnQ6IChwYXJ0OiBSZW5kZXJQYXNzUGFydCkgPT4gYm9vbGVhbixcbiAgICBleGVjdXRlc0ltbWVkaWF0ZWx5OiBib29sZWFuXG4gICk6IHsgaXNSZWNvcmRlZDogYm9vbGVhbjsgaXNEcmF3bjogYm9vbGVhbiB9IHtcbiAgICB0aGlzLl9fcmVzb3VyY2VzLnByZXBhcmVSZW5kZXJCdW5kbGVzKGVuZ2luZSk7XG4gICAgaWYgKCFlbmdpbmUuY29uZmlnLmNhY2hlV2ViR3B1UmVuZGVyQnVuZGxlcykge1xuICAgICAgdGhpcy5fX3Jlc291cmNlcy5jbGVhclJlbmRlckJ1bmRsZUNhY2hlKCk7XG4gICAgfVxuXG4gICAgY29uc3QgYXR0YWNobWVudFN0YXRlS2V5ID0gdGhpcy5fX2dldEF0dGFjaG1lbnRTdGF0ZUtleShlbmdpbmUsIHJlbmRlclBhc3MsIGRpc3BsYXlJZHgpO1xuICAgIGNvbnN0IHJlbmRlckJ1bmRsZXM6IEdQVVJlbmRlckJ1bmRsZVtdID0gW107XG4gICAgbGV0IGlzUmVjb3JkZWQgPSBmYWxzZTtcbiAgICBmb3IgKGNvbnN0IHBhcnQgb2YgUkVOREVSX1BBU1NfUEFSVFMpIHtcbiAgICAgIGNvbnN0IGJ1bmRsZUtleSA9IFdlYkdwdVJlbmRlckJ1bmRsZXMuX190b0J1bmRsZUtleShyZW5kZXJQYXNzLCBkaXNwbGF5SWR4LCBwYXJ0KTtcbiAgICAgIGNvbnN0IGlzQ2hhbmdlZCA9IHBhcnQgPT09ICdvcGFxdWUnID8gcmVuZGVyUGFzcy5faXNPcGFxdWVQYXJ0Q2hhbmdlZCA6IHJlbmRlclBhc3MuX2lzQmxlbmRQYXJ0Q2hhbmdlZDtcbiAgICAgIGlmIChpc0NoYW5nZWQpIHtcbiAgICAgICAgdGhpcy5fX2Ryb3BSZW5kZXJCdW5kbGUoYnVuZGxlS2V5KTtcbiAgICAgIH1cbiAgICAgIGlmICghcmVuZGVyUGFzcy5faGFzRHJhd3NPZlBhcnQocGFydCkpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBjYWNoZWQgPSB0aGlzLl9fcmVuZGVyQnVuZGxlcy5nZXQoYnVuZGxlS2V5KTtcbiAgICAgIGxldCByZW5kZXJCdW5kbGU6IEdQVVJlbmRlckJ1bmRsZSB8IHVuZGVmaW5lZDtcbiAgICAgIC8vIEEgYnVuZGxlIHJlY29yZGVkIGZvciBvdGhlciBhdHRhY2htZW50IGZvcm1hdHMgaXMgcmVjb3JkZWQgYWdhaW4gKGFuZCByZXBsYWNlcyB0aGUgY2FjaGVkIG9uZSkuXG4gICAgICBpZiAoY2FjaGVkICE9IG51bGwgJiYgY2FjaGVkLmF0dGFjaG1lbnRTdGF0ZUtleSA9PT0gYXR0YWNobWVudFN0YXRlS2V5KSB7XG4gICAgICAgIGNhY2hlZC5sYXN0VXNlZEZyYW1lID0gdGhpcy5fX2ZyYW1lO1xuICAgICAgICByZW5kZXJCdW5kbGUgPSBjYWNoZWQucmVuZGVyQnVuZGxlO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgaXNSZWNvcmRlZCA9IHRydWU7XG4gICAgICAgIHJlbmRlckJ1bmRsZSA9IHRoaXMuX19yZWNvcmRSZW5kZXJCdW5kbGUoZW5naW5lLCByZW5kZXJQYXNzLCBkaXNwbGF5SWR4LCBwYXJ0LCByZWNvcmRQYXJ0KTtcbiAgICAgIH1cbiAgICAgIGlmIChyZW5kZXJCdW5kbGUgIT0gbnVsbCkge1xuICAgICAgICByZW5kZXJCdW5kbGVzLnB1c2gocmVuZGVyQnVuZGxlKTtcbiAgICAgIH1cbiAgICB9XG4gICAgaWYgKHJlbmRlckJ1bmRsZXMubGVuZ3RoID09PSAwKSB7XG4gICAgICByZXR1cm4geyBpc1JlY29yZGVkLCBpc0RyYXduOiBmYWxzZSB9O1xuICAgIH1cblxuICAgIC8vIFRoZSBwYXNzIGlzIGludGVudGlvbmFsbHkgbGVmdCBvcGVuIHNvIHRoYXQgZm9sbG93aW5nIHJlbmRlciBwYXNzZXMgdGFyZ2V0aW5nIHRoZSBzYW1lXG4gICAgLy8gYXR0YWNobWVudHMgY2FuIGJlIG1lcmdlZCBpbnRvIGl0LiBJdCBpcyBlbmRlZCBvbiBkZW1hbmQgb3IgaW4gZmx1c2goKS5cbiAgICB0aGlzLl9fcmVzb3VyY2VzLmVuc3VyZVJlbmRlclBhc3NFbmNvZGVyKGVuZ2luZSwgcmVuZGVyUGFzcywgZGlzcGxheUlkeCk7XG4gICAgaWYgKHRoaXMuX19yZXNvdXJjZXMuZ2V0UmVuZGVyUGFzc0VuY29kZXIoKSA9PSBudWxsKSB7XG4gICAgICBMb2dnZXIuZGVmYXVsdC53YXJuKCdUaGUgcmVuZGVyIGJ1bmRsZXMgYXJlIG5vdCBleGVjdXRlZCBiZWNhdXNlIHRoZSByZW5kZXIgcGFzcyBjb3VsZCBub3QgYmUgb3BlbmVkLicpO1xuICAgICAgcmV0dXJuIHsgaXNSZWNvcmRlZCwgaXNEcmF3bjogdHJ1ZSB9O1xuICAgIH1cbiAgICB0aGlzLl9fcGVuZGluZ1JlbmRlckJ1bmRsZXMucHVzaCguLi5yZW5kZXJCdW5kbGVzKTtcbiAgICBpZiAoZXhlY3V0ZXNJbW1lZGlhdGVseSkge1xuICAgICAgdGhpcy5leGVjdXRlUGVuZGluZ0J1bmRsZXMoKTtcbiAgICB9XG4gICAgcmV0dXJuIHsgaXNSZWNvcmRlZCwgaXNEcmF3bjogdHJ1ZSB9O1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUEsU0FBUyxjQUFjO0FBV3ZCLElBQU0sb0JBQStDLENBQUMsVUFBVSxPQUFPO0FBTXZFLElBQU0sZ0NBQWdDO0FBNEMvQixJQUFNLHNCQUFOLE1BQU0scUJBQW9CO0FBQUEsRUFvQi9CLFlBQVksV0FBd0M7QUFoQnBELFNBQVFBLEtBQW1ELENBQUM7QUFDNUQsU0FBUUMsS0FBNkYsQ0FBQztBQU90RyxTQUFRQyxLQUFrQztBQUUxQztBQUFBLFNBQVFDLEtBQW1ELG9CQUFJLElBQUk7QUFFbkU7QUFBQSxTQUFRQyxLQUFVO0FBRWxCO0FBQUEsU0FBUUMsS0FBNEMsQ0FBQztBQUduRCxTQUFLQyxLQUFjO0FBQUEsRUFDckI7QUFBQSxFQUVBLElBQVlDLEtBQXlEO0FBQ25FLFdBQU8sS0FBS0QsR0FBWSxpQkFBaUI7QUFBQSxFQUMzQztBQUFBLEVBRVFFLEdBQWMsUUFBMEQ7QUFDOUUsV0FBTyxLQUFLRixHQUFZLFlBQVksTUFBTTtBQUFBLEVBQzVDO0FBQUEsRUFFUUcsS0FBZ0Q7QUFDdEQsV0FBTyxLQUFLSCxHQUFZLGNBQWM7QUFBQSxFQUN4QztBQUFBO0FBQUEsRUFHQSxZQUFZLFVBQTZCO0FBQ3ZDLFFBQUksS0FBS0ksT0FBcUIsVUFBVTtBQUN0QyxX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QW1CO0FBQ3BDLFlBQU0sWUFBWSxxQkFBb0JFLEdBQWMsWUFBWSxZQUFZLElBQUk7QUFDaEYsWUFBTSxZQUFZLFNBQVMsV0FBVyxXQUFXLHVCQUF1QixXQUFXO0FBQ25GLFVBQUksV0FBVztBQUNiLGFBQUtDLEdBQW1CLFNBQVM7QUFBQSxNQUNuQztBQUNBLFVBQUksQ0FBQyxXQUFXLGdCQUFnQixJQUFJLEdBQUc7QUFDckM7QUFBQSxNQUNGO0FBQ0EsWUFBTSxTQUFTLEtBQUtsQixHQUFnQixJQUFJLFNBQVM7QUFDakQsVUFBSTtBQUVKLFVBQUksVUFBVSxRQUFRLE9BQU8sdUJBQXVCLG9CQUFvQjtBQUN0RSxlQUFPLGdCQUFnQixLQUFLQztBQUM1Qix1QkFBZSxPQUFPO0FBQUEsTUFDeEIsT0FBTztBQUNMLHFCQUFhO0FBQ2IsdUJBQWUsS0FBS3FCLEdBQXFCLFFBQVEsWUFBWSxZQUFZLE1BQU0sVUFBVTtBQUFBLE1BQzNGO0FBQ0EsVUFBSSxnQkFBZ0IsTUFBTTtBQUN4QixzQkFBYyxLQUFLLFlBQVk7QUFBQSxNQUNqQztBQUFBLElBQ0Y7QUFDQSxRQUFJLGNBQWMsV0FBVyxHQUFHO0FBQzlCLGFBQU8sRUFBRSxZQUFZLFNBQVMsTUFBTTtBQUFBLElBQ3RDO0FBSUEsU0FBS25CLEdBQVksd0JBQXdCLFFBQVEsWUFBWSxVQUFVO0FBQ3ZFLFFBQUksS0FBS0EsR0FBWSxxQkFBcUIsS0FBSyxNQUFNO0FBQ25ELGFBQU8sUUFBUSxLQUFLLGtGQUFrRjtBQUN0RyxhQUFPLEVBQUUsWUFBWSxTQUFTLEtBQUs7QUFBQSxJQUNyQztBQUNBLFNBQUtELEdBQXVCLEtBQUssR0FBRyxhQUFhO0FBQ2pELFFBQUkscUJBQXFCO0FBQ3ZCLFdBQUssc0JBQXNCO0FBQUEsSUFDN0I7QUFDQSxXQUFPLEVBQUUsWUFBWSxTQUFTLEtBQUs7QUFBQSxFQUNyQztBQUNGOyIsCiAgIm5hbWVzIjogWyJfX2J1bmRsZUJpbmRHcm91cHMiLCAiX19idW5kbGVWZXJ0ZXhCdWZmZXJzIiwgIl9fcmVuZGVyQnVuZGxlRW5jb2RlckRpc3BsYXlJZHgiLCAiX19yZW5kZXJCdW5kbGVzIiwgIl9fZnJhbWUiLCAiX19wZW5kaW5nUmVuZGVyQnVuZGxlcyIsICJfX3Jlc291cmNlcyIsICJfX3dlYkdwdURldmljZVdyYXBwZXIiLCAiX19nZXRSZXNvdXJjZSIsICJfX2dldEdwdUN1bGxpbmciLCAiX19idW5kbGVQaXBlbGluZSIsICJfX3JlbmRlckJ1bmRsZUVuY29kZXIiLCAiX19idW5kbGVJbmRleEJ1ZmZlciIsICJfX2J1bmRsZUluZGV4Rm9ybWF0IiwgIl9fcmVuZGVyQnVuZGxlRW5jb2Rlck93bmVyIiwgIl9fY2xlYXJSZW5kZXJCdW5kbGVFbmNvZGVyIiwgIl9fZ2V0UmVuZGVyQnVuZGxlRGVzY3JpcHRvciIsICJfX3RvQXR0YWNobWVudFN0YXRlS2V5IiwgIl9fZ2V0QXR0YWNobWVudFN0YXRlS2V5IiwgIl9fcmVuZGVyQnVuZGxlRW5jb2RlcktleSIsICJfX3RvQnVuZGxlS2V5IiwgIl9fZHJvcFJlbmRlckJ1bmRsZSIsICJfX2Ryb3BVbnVzZWRSZW5kZXJCdW5kbGVzIiwgIl9fcmVzZXRCdW5kbGVFbmNvZGVyU3RhdGUiLCAiX19jYWNoZVJlbmRlckJ1bmRsZSIsICJfX3JlY29yZFJlbmRlckJ1bmRsZSJdCn0K
