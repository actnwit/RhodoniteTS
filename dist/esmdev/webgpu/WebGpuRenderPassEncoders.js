// src/webgpu/WebGpuRenderPassEncoders.ts
import { WebGpuExternalRenderPass } from "./WebGpuExternalRenderPass.js";
var RENDER_PASS_TARGET_KIND_NONE = 0;
var RENDER_PASS_TARGET_KIND_MSAA_RESOLVE = 1;
var RENDER_PASS_TARGET_KIND_FRAMEBUFFER = 2;
var RENDER_PASS_TARGET_KIND_CANVAS = 3;
var WebGpuRenderPassEncoders = class _WebGpuRenderPassEncoders {
  constructor(resources) {
    this.YJ = -1;
    this.dK = RENDER_PASS_TARGET_KIND_NONE;
    this.eK = [];
    /** Scratch array swapped with `__renderPassEncoderTargetViews` to avoid per-pass allocations. */
    this.$J = [];
    /**
     * The clear of a render pass that draws nothing, not encoded yet. See clearFrameBuffer().
     * The object is reused to keep the per-frame path free of allocations.
     */
    this.WJ = {
      active: false,
      engine: void 0,
      renderPass: void 0,
      displayIdx: 0,
      targetKind: RENDER_PASS_TARGET_KIND_NONE,
      targetViews: [],
      isColorClear: false,
      isDepthClear: false,
      clearColor: { r: 0, g: 0, b: 0, a: 0 },
      clearDepth: 1
    };
    this.fD = resources;
    this._J = new WebGpuExternalRenderPass({
      getResource: (handle) => this.CH(handle),
      getRenderBundles: () => this.fD.getRenderBundles(),
      getCommandEncoder: () => this.fD.getCommandEncoder(),
      getContextCurrentTextureView: () => this.bK(),
      addTimestampWrites: (renderPassDescriptor) => this.kK(renderPassDescriptor),
      flushRenderPassWork: () => this.flushRenderPassWork(),
      getRenderPassEncoder: () => this.VJ,
      setRenderPassEncoder: (renderPassEncoder) => {
        this.VJ = renderPassEncoder;
      },
      endRenderPassEncoder: () => this.cK()
    });
  }
  get jH() {
    return this.fD.getDeviceWrapper();
  }
  CH(handle) {
    return this.fD.getResource(handle);
  }
  $D() {
    return this.fD.getGpuTimer();
  }
  /** The render pass encoder that is currently open, if any. */
  getRenderPassEncoder() {
    return this.VJ;
  }
  /**
   * Defers a depth-only clear of the system depth texture with nothing drawn after it in this frame.
   * The texture is only a render attachment, so its contents can only be observed by later render
   * passes: the clear is deferred to the next render pass that attaches it (see __beginRenderPass).
   */
  deferPendingSystemDepthClearForFlush() {
    const pendingClear = this.WJ;
    if (pendingClear.active && !pendingClear.isColorClear && pendingClear.targetKind === RENDER_PASS_TARGET_KIND_CANVAS && pendingClear.targetViews[pendingClear.targetViews.length - 1] === this.fD.getSystemDepthTextureView()) {
      this.aK = pendingClear.clearDepth;
      this.gK();
    }
  }
  /** A recreated system depth texture starts empty, so a deferred clear of the old one is dropped. */
  resetDeferredSystemDepthClear() {
    this.aK = void 0;
  }
  /** The canvas texture view of the frame is dropped after the frame is submitted. */
  resetContextTextureView() {
    this.fK = void 0;
  }
  /**
   * Creates a render pass encoder for immediate rendering commands.
   * This encoder is used for recording rendering commands that will be executed immediately.
   *
   * @param engine - The engine instance
   * @param renderPass - The render pass configuration including targets and clear values
   * @param displayIdx - The display index for stereo rendering (0 for left eye, 1 for right eye)
   */
  createRenderPassEncoder(engine, renderPass, displayIdx) {
    if (this.VJ != null && this.XJ === renderPass && this.YJ === displayIdx && !this.WJ.active) {
      return;
    }
    const targetViews = this.$J;
    const targetKind = this.lK(engine, renderPass, targetViews);
    let mergePendingClear = false;
    const pendingClear = this.WJ;
    if (pendingClear.active) {
      if (targetKind !== RENDER_PASS_TARGET_KIND_NONE && targetKind === pendingClear.targetKind && _WebGpuRenderPassEncoders.hK(targetViews, pendingClear.targetViews)) {
        mergePendingClear = true;
      } else {
        this.iK();
      }
    }
    if (this.VJ != null) {
      if (!mergePendingClear && targetKind !== RENDER_PASS_TARGET_KIND_NONE && targetKind === this.dK && !renderPass.toClearColorBuffer && !renderPass.toClearDepthBuffer && _WebGpuRenderPassEncoders.hK(targetViews, this.eK)) {
        this.XJ = renderPass;
        this.YJ = displayIdx;
        return;
      }
      this.cK();
    }
    this.mK(engine, renderPass, displayIdx, mergePendingClear);
    if (mergePendingClear) {
      this.gK();
    }
    if (this.VJ != null) {
      this.XJ = renderPass;
      this.YJ = displayIdx;
      this.dK = targetKind;
      this.$J = this.eK;
      this.eK = targetViews;
    }
  }
  static hK(a, b) {
    if (a.length !== b.length) {
      return false;
    }
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) {
        return false;
      }
    }
    return true;
  }
  /**
   * Collects the attachment views `__beginRenderPassEncoder` would use for the render pass.
   * Must be kept in sync with the attachment selection in `__beginRenderPassEncoder`.
   *
   * @returns The kind of the target, or `RENDER_PASS_TARGET_KIND_NONE` if the render pass must not be merged.
   */
  lK(engine, renderPass, out) {
    var _a;
    out.length = 0;
    const framebuffer = renderPass.getFramebuffer();
    const resolveFramebuffer = renderPass.getResolveFramebuffer();
    const webGpuResources = { get: (handle) => this.CH(handle) };
    if (resolveFramebuffer != null && framebuffer != null) {
      for (let i = 0; i < resolveFramebuffer.colorAttachments.length; i++) {
        const colorAttachment = framebuffer.colorAttachments[i];
        const resolveColorAttachment = resolveFramebuffer.colorAttachments[i];
        out.push(webGpuResources.get(colorAttachment._textureViewAsRenderTargetResourceUid));
        out.push(webGpuResources.get(resolveColorAttachment._textureViewAsRenderTargetResourceUid));
      }
      let depthTextureView = this.fD.getSystemDepthTextureView();
      const depthAttachment = framebuffer.depthAttachment;
      if (depthAttachment != null && webGpuResources.get(depthAttachment._textureResourceUid) != null) {
        depthTextureView = webGpuResources.get(depthAttachment._textureViewResourceUid);
      }
      out.push(depthTextureView);
      return RENDER_PASS_TARGET_KIND_MSAA_RESOLVE;
    }
    if (framebuffer != null) {
      for (const colorAttachment of framebuffer.colorAttachments) {
        out.push(webGpuResources.get(colorAttachment._textureViewAsRenderTargetResourceUid));
      }
      let depthTextureView;
      const depthAttachment = framebuffer.depthAttachment;
      if (depthAttachment != null && webGpuResources.get(depthAttachment._textureResourceUid) != null) {
        depthTextureView = webGpuResources.get(depthAttachment._textureViewAsRenderTargetResourceUid);
      }
      out.push(depthTextureView);
      return RENDER_PASS_TARGET_KIND_FRAMEBUFFER;
    }
    if (((_a = engine._webXRSystemIfEnabled) == null ? void 0 : _a.isWebXRMode) && renderPass.isOutputForVr) {
      return RENDER_PASS_TARGET_KIND_NONE;
    }
    out.push(this.bK());
    out.push(this.fD.getSystemDepthTextureView());
    return RENDER_PASS_TARGET_KIND_CANVAS;
  }
  /**
   * Returns the attachment for the current canvas texture of this frame.
   *
   * When the browser accepts a GPUTexture where a GPUTextureView is expected (the texture's default
   * view is used), the texture itself is returned. This saves a `createView()` call per frame.
   */
  bK() {
    let view = this.fK;
    if (view == null) {
      const texture = this.jH.context.getCurrentTexture();
      view = _WebGpuRenderPassEncoders.nK(this.jH.gpuDevice) ? texture : texture.createView();
      this.fK = view;
    }
    return view;
  }
  /**
   * Detects once whether a GPUTexture can be passed as a render pass attachment view.
   * Browsers that do not support it throw a TypeError while converting the descriptor.
   */
  static nK(gpuDevice) {
    let supported = _WebGpuRenderPassEncoders.jK;
    if (supported !== void 0) {
      return supported;
    }
    let texture;
    try {
      texture = gpuDevice.createTexture({
        size: [1, 1],
        format: "rgba8unorm",
        usage: GPUTextureUsage.RENDER_ATTACHMENT
      });
      const pass = gpuDevice.createCommandEncoder().beginRenderPass({
        colorAttachments: [{ view: texture, loadOp: "clear", storeOp: "store" }]
      });
      pass.end();
      supported = true;
    } catch {
      supported = false;
    } finally {
      texture == null ? void 0 : texture.destroy();
    }
    _WebGpuRenderPassEncoders.jK = supported;
    return supported;
  }
  /**
   * Begins a render pass on the frame's command encoder. A deferred clear of the system depth
   * texture (see flush()) is applied here to the first render pass that attaches it.
   */
  ZJ(renderPassDescriptor) {
    const deferredDepthClearValue = this.aK;
    if (deferredDepthClearValue !== void 0) {
      const depthStencilAttachment = renderPassDescriptor.depthStencilAttachment;
      if (depthStencilAttachment != null && depthStencilAttachment.view === this.fD.getSystemDepthTextureView()) {
        if (depthStencilAttachment.depthLoadOp === "load") {
          depthStencilAttachment.depthLoadOp = "clear";
          depthStencilAttachment.depthClearValue = deferredDepthClearValue;
        }
        this.aK = void 0;
      }
    }
    this.kK(renderPassDescriptor);
    return this.fD.getCommandEncoder().beginRenderPass(renderPassDescriptor);
  }
  /** Lets the GPU timer measure the render pass while a frame is being measured. */
  kK(renderPassDescriptor) {
    var _a;
    const gpuTimer = this.$D();
    if (gpuTimer == null || renderPassDescriptor.timestampWrites != null) {
      return;
    }
    const timestampWrites = gpuTimer.getTimestampWrites((_a = renderPassDescriptor.label) != null ? _a : "renderPass");
    if (timestampWrites != null) {
      renderPassDescriptor.timestampWrites = timestampWrites;
    }
  }
  /**
   * Encodes the pending clear (see clearFrameBuffer) as a render pass of its own.
   * Anything recorded in the open render pass happened before the clear, so it is ended first.
   */
  iK() {
    var _a;
    const pendingClear = this.WJ;
    if (!pendingClear.active) {
      return;
    }
    this.cK();
    this.mK(pendingClear.engine, pendingClear.renderPass, pendingClear.displayIdx, true, false);
    this.gK();
    (_a = this.VJ) == null ? void 0 : _a.end();
    this.VJ = void 0;
  }
  gK() {
    const pendingClear = this.WJ;
    pendingClear.active = false;
    pendingClear.engine = void 0;
    pendingClear.renderPass = void 0;
    pendingClear.targetViews.length = 0;
    pendingClear.isColorClear = false;
    pendingClear.isDepthClear = false;
  }
  /**
   * Ends the open render pass (if any) and encodes a pending clear, so that commands can be recorded
   * directly on the command encoder (copies, mipmap generation, external rendering, submission).
   */
  flushRenderPassWork() {
    this.iK();
    this.cK();
  }
  /**
   * Ends the open render pass encoder, if any.
   *
   * A pending render bundle encoder is executed into the pass only when it was recorded for the
   * same render pass. Otherwise it belongs to a render pass that is still being recorded (the open
   * encoder is just being kept for merging) and must stay pending.
   */
  cK() {
    const renderPassEncoder = this.VJ;
    if (renderPassEncoder == null) {
      return;
    }
    this.fD.getRenderBundles().executePendingBundles();
    this.fD.getRenderBundles().finishIntoPass(renderPassEncoder, this.XJ, this.YJ);
    renderPassEncoder.end();
    this.VJ = void 0;
    this.XJ = void 0;
    this.YJ = -1;
    this.dK = RENDER_PASS_TARGET_KIND_NONE;
  }
  /**
   * Begins a new render pass encoder for the render pass. The caller must have ended any open encoder.
   */
  mK(engine, renderPass, displayIdx, mergePendingClear, useOwnClears = true) {
    const framebuffer = renderPass.getFramebuffer();
    const resolveFramebuffer = renderPass.getResolveFramebuffer();
    const pendingClear = mergePendingClear ? this.WJ : void 0;
    let clearValue;
    if (useOwnClears && renderPass.toClearColorBuffer) {
      clearValue = {
        r: renderPass.clearColor.x,
        g: renderPass.clearColor.y,
        b: renderPass.clearColor.z,
        a: renderPass.clearColor.w
      };
    } else if (pendingClear == null ? void 0 : pendingClear.isColorClear) {
      const c = pendingClear.clearColor;
      clearValue = { r: c.r, g: c.g, b: c.b, a: c.a };
    }
    let depthClearValue;
    if (useOwnClears && renderPass.toClearDepthBuffer) {
      depthClearValue = renderPass.clearDepth;
    } else if (pendingClear == null ? void 0 : pendingClear.isDepthClear) {
      depthClearValue = pendingClear.clearDepth;
    }
    const colorLoadOp = clearValue != null ? "clear" : "load";
    const depthLoadOp = depthClearValue != null ? "clear" : "load";
    const webxrSystem = engine._webXRSystemIfEnabled;
    if (resolveFramebuffer != null && framebuffer != null) {
      let depthTextureView = this.fD.getSystemDepthTextureView();
      if (framebuffer.depthAttachment != null) {
        const depthTexture = this.CH(framebuffer.depthAttachment._textureResourceUid);
        if (depthTexture != null) {
          depthTextureView = this.CH(framebuffer.depthAttachment._textureViewResourceUid);
        }
      }
      const renderPassDescriptor = {
        colorAttachments: [],
        depthStencilAttachment: {
          view: depthTextureView,
          depthClearValue,
          depthLoadOp,
          depthStoreOp: "store"
        },
        label: renderPass.uniqueName
      };
      const colorAttachments = [];
      for (let i = 0; i < resolveFramebuffer.colorAttachments.length; i++) {
        const colorAttachment = framebuffer.colorAttachments[i];
        const resolveColorAttachment = resolveFramebuffer.colorAttachments[i];
        const textureView = this.CH(colorAttachment._textureViewAsRenderTargetResourceUid);
        let resolveTextureView = this.CH(
          resolveColorAttachment._textureViewAsRenderTargetResourceUid
        );
        colorAttachments.push({
          view: textureView,
          resolveTarget: resolveTextureView,
          clearValue,
          loadOp: colorLoadOp,
          storeOp: "store"
        });
      }
      renderPassDescriptor.colorAttachments = colorAttachments;
      this.VJ = this.ZJ(renderPassDescriptor);
    } else if (framebuffer != null) {
      let depthTextureView;
      if (framebuffer.depthAttachment != null) {
        const depthTexture = this.CH(framebuffer.depthAttachment._textureResourceUid);
        if (depthTexture != null) {
          depthTextureView = this.CH(
            framebuffer.depthAttachment._textureViewAsRenderTargetResourceUid
          );
        }
      }
      let depthStencilAttachment;
      if (depthTextureView != null) {
        depthStencilAttachment = {
          view: depthTextureView,
          depthClearValue,
          depthLoadOp,
          depthStoreOp: "store"
        };
      }
      const renderPassDescriptor = {
        colorAttachments: [],
        depthStencilAttachment,
        label: renderPass.uniqueName
      };
      const colorAttachments = [];
      for (let colorAttachment of framebuffer.colorAttachments) {
        const textureView = this.CH(colorAttachment._textureViewAsRenderTargetResourceUid);
        colorAttachments.push({
          view: textureView,
          clearValue,
          loadOp: colorLoadOp,
          storeOp: "store"
        });
      }
      renderPassDescriptor.colorAttachments = colorAttachments;
      this.VJ = this.ZJ(renderPassDescriptor);
    } else if ((webxrSystem == null ? void 0 : webxrSystem.isWebXRMode) && renderPass.isOutputForVr) {
      const colorAttachments = [];
      const view = engine.engineState.xrPoseWebGPU.views[displayIdx];
      const subImage = engine.engineState.xrGpuBinding.getViewSubImage(
        engine.engineState.xrProjectionLayerWebGPU,
        view
      );
      colorAttachments.push({
        view: subImage.colorTexture.createView(subImage.getViewDescriptor()),
        clearValue,
        loadOp: colorLoadOp,
        storeOp: "store"
      });
      const depthStencilAttachment = {
        view: subImage.depthStencilTexture.createView(subImage.getViewDescriptor()),
        depthClearValue,
        depthLoadOp,
        depthStoreOp: "store"
      };
      const renderPassDescriptor = {
        colorAttachments,
        depthStencilAttachment
      };
      this.VJ = this.ZJ(renderPassDescriptor);
    } else {
      const renderPassDescriptor = {
        colorAttachments: [
          {
            view: this.bK(),
            clearValue,
            loadOp: colorLoadOp,
            storeOp: "store"
          }
        ],
        depthStencilAttachment: {
          view: this.fD.getSystemDepthTextureView(),
          depthClearValue,
          depthLoadOp,
          depthStoreOp: "store"
        },
        label: renderPass.uniqueName
      };
      this.VJ = this.ZJ(renderPassDescriptor);
    }
  }
  /**
   * Clears the framebuffer with the specified clear values.
   * This method is executed when the render pass has no entities to render,
   * but still needs to perform clear operations.
   *
   * @param renderPass - The render pass containing clear settings and target framebuffer
   */
  clearFrameBuffer(engine, renderPass, displayIdx) {
    if (renderPass.entities.length > 0) {
      return;
    }
    if (!renderPass.toClearColorBuffer && !renderPass.toClearDepthBuffer) {
      return;
    }
    const webXRSystem = engine._webXRSystemIfEnabled;
    const isXrTarget = renderPass.getFramebuffer() == null && (webXRSystem == null ? void 0 : webXRSystem.isWebXRMode) && renderPass.isOutputForVr;
    if (renderPass.getResolveFramebuffer() == null && !isXrTarget) {
      const targetViews = this.$J;
      const targetKind = this.lK(engine, renderPass, targetViews);
      const pendingClear = this.WJ;
      if (pendingClear.active) {
        if (targetKind !== pendingClear.targetKind || !_WebGpuRenderPassEncoders.hK(targetViews, pendingClear.targetViews)) {
          this.iK();
        }
      }
      if (!pendingClear.active) {
        pendingClear.active = true;
        pendingClear.engine = engine;
        pendingClear.renderPass = renderPass;
        pendingClear.displayIdx = displayIdx;
        pendingClear.targetKind = targetKind;
        this.$J = pendingClear.targetViews;
        pendingClear.targetViews = targetViews;
      }
      if (renderPass.toClearColorBuffer) {
        const clearColor = renderPass.clearColor;
        pendingClear.isColorClear = true;
        pendingClear.clearColor.r = clearColor.x;
        pendingClear.clearColor.g = clearColor.y;
        pendingClear.clearColor.b = clearColor.z;
        pendingClear.clearColor.a = clearColor.w;
      }
      if (renderPass.toClearDepthBuffer) {
        pendingClear.isDepthClear = true;
        pendingClear.clearDepth = renderPass.clearDepth;
      }
      return;
    }
    this.flushRenderPassWork();
    const colorAttachments = [];
    let depthStencilAttachment;
    const webxrSystem = engine._webXRSystemIfEnabled;
    if (renderPass.toClearColorBuffer) {
      const framebuffer = renderPass.getFramebuffer();
      if (framebuffer != null) {
        for (let colorAttachment of framebuffer.colorAttachments) {
          const textureView = this.CH(
            colorAttachment._textureViewAsRenderTargetResourceUid
          );
          colorAttachments.push({
            view: textureView,
            clearValue: {
              r: renderPass.clearColor.x,
              g: renderPass.clearColor.y,
              b: renderPass.clearColor.z,
              a: renderPass.clearColor.w
            },
            loadOp: "clear",
            storeOp: "store"
          });
        }
      } else if ((webxrSystem == null ? void 0 : webxrSystem.isWebXRMode) && renderPass.isOutputForVr) {
        const view = engine.engineState.xrPoseWebGPU.views[displayIdx];
        const subImage = engine.engineState.xrGpuBinding.getViewSubImage(
          engine.engineState.xrProjectionLayerWebGPU,
          view
        );
        colorAttachments.push({
          view: subImage.colorTexture.createView(subImage.getViewDescriptor()),
          clearValue: {
            r: renderPass.clearColor.x,
            g: renderPass.clearColor.y,
            b: renderPass.clearColor.z,
            a: renderPass.clearColor.w
          },
          loadOp: "clear",
          storeOp: "store"
        });
      } else {
        colorAttachments.push({
          view: this.bK(),
          clearValue: {
            r: renderPass.clearColor.x,
            g: renderPass.clearColor.y,
            b: renderPass.clearColor.z,
            a: renderPass.clearColor.w
          },
          loadOp: "clear",
          storeOp: "store"
        });
      }
    }
    if (renderPass.toClearDepthBuffer) {
      const framebuffer = renderPass.getFramebuffer();
      if (framebuffer != null && framebuffer.depthAttachment != null) {
        const depthTextureView = this.CH(
          framebuffer.depthAttachment._textureViewAsRenderTargetResourceUid
        );
        depthStencilAttachment = {
          view: depthTextureView,
          depthClearValue: renderPass.clearDepth,
          depthLoadOp: "clear",
          depthStoreOp: "store"
        };
      } else if ((webxrSystem == null ? void 0 : webxrSystem.isWebXRMode) && renderPass.isOutputForVr) {
        const view = engine.engineState.xrPoseWebGPU.views[displayIdx];
        const subImage = engine.engineState.xrGpuBinding.getViewSubImage(
          engine.engineState.xrProjectionLayerWebGPU,
          view
        );
        depthStencilAttachment = {
          view: subImage.depthStencilTexture.createView(subImage.getViewDescriptor()),
          depthClearValue: renderPass.clearDepth,
          depthLoadOp: "clear",
          depthStoreOp: "store"
        };
      } else {
        depthStencilAttachment = {
          view: this.fD.getSystemDepthTextureView(),
          depthClearValue: renderPass.clearDepth,
          depthLoadOp: "clear",
          depthStoreOp: "store"
        };
      }
    }
    const renderPassDescriptor = {
      colorAttachments,
      depthStencilAttachment,
      label: renderPass.uniqueName
    };
    const passEncoder = this.ZJ(renderPassDescriptor);
    passEncoder.end();
  }
  getEffekseerRenderPassOptions(engine, renderPass, displayIdx = 0) {
    return this._J.getEffekseerRenderPassOptions(engine, renderPass, displayIdx);
  }
  getOrCreateRenderPassEncoderForEffekseerExternalRendering(engine, renderPass, displayIdx) {
    return this._J.getOrCreateRenderPassEncoderForEffekseerExternalRendering(
      engine,
      renderPass,
      displayIdx
    );
  }
  endRenderPassEncoderForExternalRendering() {
    this._J.endRenderPassEncoderForExternalRendering();
  }
};
export {
  WebGpuRenderPassEncoders
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vc3JjL3dlYmdwdS9XZWJHcHVSZW5kZXJQYXNzRW5jb2RlcnMudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB0eXBlIHsgUmVuZGVyUGFzcyB9IGZyb20gJy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvUmVuZGVyUGFzcyc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgdHlwZSB7IFJlbmRlckJ1ZmZlciB9IGZyb20gJy4uL2ZvdW5kYXRpb24vdGV4dHVyZXMvUmVuZGVyQnVmZmVyJztcbmltcG9ydCB0eXBlIHsgV2ViR1BVUmVzb3VyY2VIYW5kbGUgfSBmcm9tICcuLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgdHlwZSB7IFdlYkdwdURldmljZVdyYXBwZXIgfSBmcm9tICcuL1dlYkdwdURldmljZVdyYXBwZXInO1xuaW1wb3J0IHsgV2ViR3B1RXh0ZXJuYWxSZW5kZXJQYXNzIH0gZnJvbSAnLi9XZWJHcHVFeHRlcm5hbFJlbmRlclBhc3MnO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVHcHVUaW1lciB9IGZyb20gJy4vV2ViR3B1R3B1VGltZXInO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVSZW5kZXJCdW5kbGVzIH0gZnJvbSAnLi9XZWJHcHVSZW5kZXJCdW5kbGVzJztcbmltcG9ydCB0eXBlIHsgV2ViR3B1UmVzb3VyY2UgfSBmcm9tICcuL1dlYkdwdVJlc291cmNlUmVwb3NpdG9yeSc7XG5cbi8vIEtpbmRzIG9mIGF0dGFjaG1lbnQgc2V0cyBhIHJlbmRlciBwYXNzIGVuY29kZXIgY2FuIHRhcmdldC4gUmVuZGVyIHBhc3NlcyBhcmUgbWVyZ2VkIGludG8gYW5cbi8vIG9wZW4gZW5jb2RlciBvbmx5IHdoZW4gYm90aCB0aGUga2luZCBhbmQgZXZlcnkgYXR0YWNobWVudCB2aWV3IG1hdGNoLlxuY29uc3QgUkVOREVSX1BBU1NfVEFSR0VUX0tJTkRfTk9ORSA9IDA7XG5jb25zdCBSRU5ERVJfUEFTU19UQVJHRVRfS0lORF9NU0FBX1JFU09MVkUgPSAxO1xuY29uc3QgUkVOREVSX1BBU1NfVEFSR0VUX0tJTkRfRlJBTUVCVUZGRVIgPSAyO1xuY29uc3QgUkVOREVSX1BBU1NfVEFSR0VUX0tJTkRfQ0FOVkFTID0gMztcblxuLyoqXG4gKiBXaGF0IGBXZWJHcHVSZW5kZXJQYXNzRW5jb2RlcnNgIG5lZWRzIGZyb20gdGhlIHJlc291cmNlIHJlcG9zaXRvcnkgdGhhdCBvd25zIGl0LlxuICovXG5leHBvcnQgaW50ZXJmYWNlIFdlYkdwdVJlbmRlclBhc3NFbmNvZGVyUmVzb3VyY2VzIHtcbiAgLyoqIFRoZSBkZXZpY2Ugd3JhcHBlciwgd2hpY2ggaXMgc2V0IHdoZW4gdGhlIHJlcG9zaXRvcnkgaXMgZ2l2ZW4gYSBkZXZpY2UuICovXG4gIGdldERldmljZVdyYXBwZXIoKTogV2ViR3B1RGV2aWNlV3JhcHBlciB8IHVuZGVmaW5lZDtcbiAgLyoqIFRoZSBjb21tYW5kIGVuY29kZXIgb2YgdGhlIGZyYW1lLiAqL1xuICBnZXRDb21tYW5kRW5jb2RlcigpOiBHUFVDb21tYW5kRW5jb2RlciB8IHVuZGVmaW5lZDtcbiAgLyoqIFJldHVybnMgdGhlIFdlYkdQVSBvYmplY3Qgb2YgYSByZXNvdXJjZSBoYW5kbGUuICovXG4gIGdldFJlc291cmNlKGhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUpOiBXZWJHcHVSZXNvdXJjZSB8IHVuZGVmaW5lZDtcbiAgLyoqIFRoZSBkZXB0aCB0ZXh0dXJlIHZpZXcgdGhlIGVuZ2luZSByZW5kZXJzIHRoZSBzY2VuZSBpbnRvIGJlZm9yZSBwcmVzZW50aW5nIGl0LiAqL1xuICBnZXRTeXN0ZW1EZXB0aFRleHR1cmVWaWV3KCk6IEdQVVRleHR1cmVWaWV3IHwgdW5kZWZpbmVkO1xuICAvKiogVGhlIEdQVSB0aW1lciB0aGF0IG1lYXN1cmVzIHRoZSByZW5kZXIgcGFzc2VzLCB3aGVuIGEgZnJhbWUgaXMgYmVpbmcgbWVhc3VyZWQuICovXG4gIGdldEdwdVRpbWVyKCk6IFdlYkdwdUdwdVRpbWVyIHwgdW5kZWZpbmVkO1xuICAvKiogVGhlIHJlbmRlciBidW5kbGVzIHJlY29yZGVkIGZvciB0aGUgcmVuZGVyIHBhc3Nlcy4gKi9cbiAgZ2V0UmVuZGVyQnVuZGxlcygpOiBXZWJHcHVSZW5kZXJCdW5kbGVzO1xufVxuXG4vKipcbiAqIEJlZ2lucyBhbmQgZW5kcyB0aGUgcmVuZGVyIHBhc3NlcyBvZiB0aGUgV2ViR1BVIGJhY2tlbmQsIG1lcmdlcyB0aGUgcGFzc2VzIHRoYXQgdGFyZ2V0IHRoZSBzYW1lXG4gKiBhdHRhY2htZW50cyBpbnRvIG9uZSBlbmNvZGVyLCBhbmQgZGVmZXJzIHRoZSBjbGVhcnMgb2YgcGFzc2VzIHRoYXQgZHJhdyBub3RoaW5nLlxuICpcbiAqIE93bmVkIGJ5IGBXZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnlgLCB3aGljaCBleHBvc2VzIHRoZXNlIG9wZXJhdGlvbnMgdGhyb3VnaCBpdHMgcHVibGljIG1ldGhvZHMuXG4gKi9cbmV4cG9ydCBjbGFzcyBXZWJHcHVSZW5kZXJQYXNzRW5jb2RlcnMge1xuICBwcml2YXRlIF9fcmVzb3VyY2VzOiBXZWJHcHVSZW5kZXJQYXNzRW5jb2RlclJlc291cmNlcztcbiAgcHJpdmF0ZSBfX2V4dGVybmFsUmVuZGVyUGFzczogV2ViR3B1RXh0ZXJuYWxSZW5kZXJQYXNzO1xuICBwcml2YXRlIF9fcmVuZGVyUGFzc0VuY29kZXI/OiBHUFVSZW5kZXJQYXNzRW5jb2RlcjtcbiAgcHJpdmF0ZSBfX3JlbmRlclBhc3NFbmNvZGVyT3duZXI/OiBSZW5kZXJQYXNzO1xuICBwcml2YXRlIF9fcmVuZGVyUGFzc0VuY29kZXJEaXNwbGF5SWR4ID0gLTE7XG4gIHByaXZhdGUgX19yZW5kZXJQYXNzRW5jb2RlclRhcmdldEtpbmQgPSBSRU5ERVJfUEFTU19UQVJHRVRfS0lORF9OT05FO1xuICBwcml2YXRlIF9fcmVuZGVyUGFzc0VuY29kZXJUYXJnZXRWaWV3czogKEdQVVRleHR1cmVWaWV3IHwgdW5kZWZpbmVkKVtdID0gW107XG4gIC8qKiBTY3JhdGNoIGFycmF5IHN3YXBwZWQgd2l0aCBgX19yZW5kZXJQYXNzRW5jb2RlclRhcmdldFZpZXdzYCB0byBhdm9pZCBwZXItcGFzcyBhbGxvY2F0aW9ucy4gKi9cbiAgcHJpdmF0ZSBfX2NhbmRpZGF0ZVJlbmRlclBhc3NUYXJnZXRWaWV3czogKEdQVVRleHR1cmVWaWV3IHwgdW5kZWZpbmVkKVtdID0gW107XG4gIC8qKlxuICAgKiBUaGUgY2xlYXIgb2YgYSByZW5kZXIgcGFzcyB0aGF0IGRyYXdzIG5vdGhpbmcsIG5vdCBlbmNvZGVkIHlldC4gU2VlIGNsZWFyRnJhbWVCdWZmZXIoKS5cbiAgICogVGhlIG9iamVjdCBpcyByZXVzZWQgdG8ga2VlcCB0aGUgcGVyLWZyYW1lIHBhdGggZnJlZSBvZiBhbGxvY2F0aW9ucy5cbiAgICovXG4gIHByaXZhdGUgX19wZW5kaW5nQ2xlYXIgPSB7XG4gICAgYWN0aXZlOiBmYWxzZSxcbiAgICBlbmdpbmU6IHVuZGVmaW5lZCBhcyBFbmdpbmUgfCB1bmRlZmluZWQsXG4gICAgcmVuZGVyUGFzczogdW5kZWZpbmVkIGFzIFJlbmRlclBhc3MgfCB1bmRlZmluZWQsXG4gICAgZGlzcGxheUlkeDogMCxcbiAgICB0YXJnZXRLaW5kOiBSRU5ERVJfUEFTU19UQVJHRVRfS0lORF9OT05FLFxuICAgIHRhcmdldFZpZXdzOiBbXSBhcyAoR1BVVGV4dHVyZVZpZXcgfCB1bmRlZmluZWQpW10sXG4gICAgaXNDb2xvckNsZWFyOiBmYWxzZSxcbiAgICBpc0RlcHRoQ2xlYXI6IGZhbHNlLFxuICAgIGNsZWFyQ29sb3I6IHsgcjogMCwgZzogMCwgYjogMCwgYTogMCB9LFxuICAgIGNsZWFyRGVwdGg6IDEsXG4gIH07XG4gIC8qKiBBIGRlcHRoIGNsZWFyIG9mIHRoZSBzeXN0ZW0gZGVwdGggdGV4dHVyZSBkZWZlcnJlZCB0byB0aGUgbmV4dCByZW5kZXIgcGFzcyBhdHRhY2hpbmcgaXQuIFNlZSBmbHVzaCgpLiAqL1xuICBwcml2YXRlIF9fZGVmZXJyZWRTeXN0ZW1EZXB0aENsZWFyVmFsdWU6IG51bWJlciB8IHVuZGVmaW5lZDtcbiAgLyoqIFRoZSBjYW52YXMgdGV4dHVyZSB2aWV3IG9mIHRoaXMgZnJhbWUsIGNyZWF0ZWQgb25jZSBhbmQgaW52YWxpZGF0ZWQgYWZ0ZXIgdGhlIGZyYW1lIGlzIHN1Ym1pdHRlZC4gKi9cbiAgcHJpdmF0ZSBfX2NvbnRleHRDdXJyZW50VGV4dHVyZVZpZXc/OiBHUFVUZXh0dXJlVmlldztcbiAgcHJpdmF0ZSBzdGF0aWMgX190ZXh0dXJlQXNBdHRhY2htZW50Vmlld1N1cHBvcnQ6IGJvb2xlYW4gfCB1bmRlZmluZWQ7XG5cbiAgY29uc3RydWN0b3IocmVzb3VyY2VzOiBXZWJHcHVSZW5kZXJQYXNzRW5jb2RlclJlc291cmNlcykge1xuICAgIHRoaXMuX19yZXNvdXJjZXMgPSByZXNvdXJjZXM7XG4gICAgdGhpcy5fX2V4dGVybmFsUmVuZGVyUGFzcyA9IG5ldyBXZWJHcHVFeHRlcm5hbFJlbmRlclBhc3Moe1xuICAgICAgZ2V0UmVzb3VyY2U6IGhhbmRsZSA9PiB0aGlzLl9fZ2V0UmVzb3VyY2UoaGFuZGxlKSxcbiAgICAgIGdldFJlbmRlckJ1bmRsZXM6ICgpID0+IHRoaXMuX19yZXNvdXJjZXMuZ2V0UmVuZGVyQnVuZGxlcygpLFxuICAgICAgZ2V0Q29tbWFuZEVuY29kZXI6ICgpID0+IHRoaXMuX19yZXNvdXJjZXMuZ2V0Q29tbWFuZEVuY29kZXIoKSxcbiAgICAgIGdldENvbnRleHRDdXJyZW50VGV4dHVyZVZpZXc6ICgpID0+IHRoaXMuX19nZXRDb250ZXh0Q3VycmVudFRleHR1cmVWaWV3KCksXG4gICAgICBhZGRUaW1lc3RhbXBXcml0ZXM6IHJlbmRlclBhc3NEZXNjcmlwdG9yID0+IHRoaXMuX19hZGRUaW1lc3RhbXBXcml0ZXMocmVuZGVyUGFzc0Rlc2NyaXB0b3IpLFxuICAgICAgZmx1c2hSZW5kZXJQYXNzV29yazogKCkgPT4gdGhpcy5mbHVzaFJlbmRlclBhc3NXb3JrKCksXG4gICAgICBnZXRSZW5kZXJQYXNzRW5jb2RlcjogKCkgPT4gdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyLFxuICAgICAgc2V0UmVuZGVyUGFzc0VuY29kZXI6IHJlbmRlclBhc3NFbmNvZGVyID0+IHtcbiAgICAgICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyID0gcmVuZGVyUGFzc0VuY29kZXI7XG4gICAgICB9LFxuICAgICAgZW5kUmVuZGVyUGFzc0VuY29kZXI6ICgpID0+IHRoaXMuX19lbmRSZW5kZXJQYXNzRW5jb2RlcigpLFxuICAgIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSBnZXQgX193ZWJHcHVEZXZpY2VXcmFwcGVyKCk6IFdlYkdwdURldmljZVdyYXBwZXIgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fcmVzb3VyY2VzLmdldERldmljZVdyYXBwZXIoKTtcbiAgfVxuXG4gIHByaXZhdGUgX19nZXRSZXNvdXJjZShoYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlKTogV2ViR3B1UmVzb3VyY2UgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fcmVzb3VyY2VzLmdldFJlc291cmNlKGhhbmRsZSk7XG4gIH1cblxuICBwcml2YXRlIF9fZ2V0R3B1VGltZXIoKTogV2ViR3B1R3B1VGltZXIgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fcmVzb3VyY2VzLmdldEdwdVRpbWVyKCk7XG4gIH1cblxuICAvKiogVGhlIHJlbmRlciBwYXNzIGVuY29kZXIgdGhhdCBpcyBjdXJyZW50bHkgb3BlbiwgaWYgYW55LiAqL1xuICBnZXRSZW5kZXJQYXNzRW5jb2RlcigpOiBHUFVSZW5kZXJQYXNzRW5jb2RlciB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlcjtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZWZlcnMgYSBkZXB0aC1vbmx5IGNsZWFyIG9mIHRoZSBzeXN0ZW0gZGVwdGggdGV4dHVyZSB3aXRoIG5vdGhpbmcgZHJhd24gYWZ0ZXIgaXQgaW4gdGhpcyBmcmFtZS5cbiAgICogVGhlIHRleHR1cmUgaXMgb25seSBhIHJlbmRlciBhdHRhY2htZW50LCBzbyBpdHMgY29udGVudHMgY2FuIG9ubHkgYmUgb2JzZXJ2ZWQgYnkgbGF0ZXIgcmVuZGVyXG4gICAqIHBhc3NlczogdGhlIGNsZWFyIGlzIGRlZmVycmVkIHRvIHRoZSBuZXh0IHJlbmRlciBwYXNzIHRoYXQgYXR0YWNoZXMgaXQgKHNlZSBfX2JlZ2luUmVuZGVyUGFzcykuXG4gICAqL1xuICBkZWZlclBlbmRpbmdTeXN0ZW1EZXB0aENsZWFyRm9yRmx1c2goKSB7XG4gICAgY29uc3QgcGVuZGluZ0NsZWFyID0gdGhpcy5fX3BlbmRpbmdDbGVhcjtcbiAgICBpZiAoXG4gICAgICBwZW5kaW5nQ2xlYXIuYWN0aXZlICYmXG4gICAgICAhcGVuZGluZ0NsZWFyLmlzQ29sb3JDbGVhciAmJlxuICAgICAgcGVuZGluZ0NsZWFyLnRhcmdldEtpbmQgPT09IFJFTkRFUl9QQVNTX1RBUkdFVF9LSU5EX0NBTlZBUyAmJlxuICAgICAgcGVuZGluZ0NsZWFyLnRhcmdldFZpZXdzW3BlbmRpbmdDbGVhci50YXJnZXRWaWV3cy5sZW5ndGggLSAxXSA9PT0gdGhpcy5fX3Jlc291cmNlcy5nZXRTeXN0ZW1EZXB0aFRleHR1cmVWaWV3KClcbiAgICApIHtcbiAgICAgIHRoaXMuX19kZWZlcnJlZFN5c3RlbURlcHRoQ2xlYXJWYWx1ZSA9IHBlbmRpbmdDbGVhci5jbGVhckRlcHRoO1xuICAgICAgdGhpcy5fX3Jlc2V0UGVuZGluZ0NsZWFyKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqIEEgcmVjcmVhdGVkIHN5c3RlbSBkZXB0aCB0ZXh0dXJlIHN0YXJ0cyBlbXB0eSwgc28gYSBkZWZlcnJlZCBjbGVhciBvZiB0aGUgb2xkIG9uZSBpcyBkcm9wcGVkLiAqL1xuICByZXNldERlZmVycmVkU3lzdGVtRGVwdGhDbGVhcigpIHtcbiAgICB0aGlzLl9fZGVmZXJyZWRTeXN0ZW1EZXB0aENsZWFyVmFsdWUgPSB1bmRlZmluZWQ7XG4gIH1cblxuICAvKiogVGhlIGNhbnZhcyB0ZXh0dXJlIHZpZXcgb2YgdGhlIGZyYW1lIGlzIGRyb3BwZWQgYWZ0ZXIgdGhlIGZyYW1lIGlzIHN1Ym1pdHRlZC4gKi9cbiAgcmVzZXRDb250ZXh0VGV4dHVyZVZpZXcoKSB7XG4gICAgdGhpcy5fX2NvbnRleHRDdXJyZW50VGV4dHVyZVZpZXcgPSB1bmRlZmluZWQ7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIHJlbmRlciBwYXNzIGVuY29kZXIgZm9yIGltbWVkaWF0ZSByZW5kZXJpbmcgY29tbWFuZHMuXG4gICAqIFRoaXMgZW5jb2RlciBpcyB1c2VkIGZvciByZWNvcmRpbmcgcmVuZGVyaW5nIGNvbW1hbmRzIHRoYXQgd2lsbCBiZSBleGVjdXRlZCBpbW1lZGlhdGVseS5cbiAgICpcbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAgICogQHBhcmFtIHJlbmRlclBhc3MgLSBUaGUgcmVuZGVyIHBhc3MgY29uZmlndXJhdGlvbiBpbmNsdWRpbmcgdGFyZ2V0cyBhbmQgY2xlYXIgdmFsdWVzXG4gICAqIEBwYXJhbSBkaXNwbGF5SWR4IC0gVGhlIGRpc3BsYXkgaW5kZXggZm9yIHN0ZXJlbyByZW5kZXJpbmcgKDAgZm9yIGxlZnQgZXllLCAxIGZvciByaWdodCBleWUpXG4gICAqL1xuICBjcmVhdGVSZW5kZXJQYXNzRW5jb2RlcihlbmdpbmU6IEVuZ2luZSwgcmVuZGVyUGFzczogUmVuZGVyUGFzcywgZGlzcGxheUlkeDogbnVtYmVyKSB7XG4gICAgaWYgKFxuICAgICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyICE9IG51bGwgJiZcbiAgICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2Rlck93bmVyID09PSByZW5kZXJQYXNzICYmXG4gICAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJEaXNwbGF5SWR4ID09PSBkaXNwbGF5SWR4ICYmXG4gICAgICAhdGhpcy5fX3BlbmRpbmdDbGVhci5hY3RpdmVcbiAgICApIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgdGFyZ2V0Vmlld3MgPSB0aGlzLl9fY2FuZGlkYXRlUmVuZGVyUGFzc1RhcmdldFZpZXdzO1xuICAgIGNvbnN0IHRhcmdldEtpbmQgPSB0aGlzLl9fY29sbGVjdFJlbmRlclBhc3NUYXJnZXRWaWV3cyhlbmdpbmUsIHJlbmRlclBhc3MsIHRhcmdldFZpZXdzKTtcblxuICAgIGxldCBtZXJnZVBlbmRpbmdDbGVhciA9IGZhbHNlO1xuICAgIGNvbnN0IHBlbmRpbmdDbGVhciA9IHRoaXMuX19wZW5kaW5nQ2xlYXI7XG4gICAgaWYgKHBlbmRpbmdDbGVhci5hY3RpdmUpIHtcbiAgICAgIGlmIChcbiAgICAgICAgdGFyZ2V0S2luZCAhPT0gUkVOREVSX1BBU1NfVEFSR0VUX0tJTkRfTk9ORSAmJlxuICAgICAgICB0YXJnZXRLaW5kID09PSBwZW5kaW5nQ2xlYXIudGFyZ2V0S2luZCAmJlxuICAgICAgICBXZWJHcHVSZW5kZXJQYXNzRW5jb2RlcnMuX19pc1NhbWVUYXJnZXRWaWV3cyh0YXJnZXRWaWV3cywgcGVuZGluZ0NsZWFyLnRhcmdldFZpZXdzKVxuICAgICAgKSB7XG4gICAgICAgIC8vIE5vdGhpbmcgaGFzIGJlZW4gZW5jb2RlZCBiZXR3ZWVuIHRoZSBwZW5kaW5nIGNsZWFyIGFuZCB0aGlzIHJlbmRlciBwYXNzLCBzbyB0aGUgY2xlYXJcbiAgICAgICAgLy8gY2FuIGJlIGZvbGRlZCBpbnRvIHRoZSBsb2FkIG9wcyBvZiB0aGUgcmVuZGVyIHBhc3MgdGhhdCBpcyBiZWd1biBiZWxvdy5cbiAgICAgICAgbWVyZ2VQZW5kaW5nQ2xlYXIgPSB0cnVlO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdGhpcy5fX2VuY29kZVBlbmRpbmdDbGVhcigpO1xuICAgICAgfVxuICAgIH1cblxuICAgIGlmICh0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXIgIT0gbnVsbCkge1xuICAgICAgaWYgKFxuICAgICAgICAhbWVyZ2VQZW5kaW5nQ2xlYXIgJiZcbiAgICAgICAgdGFyZ2V0S2luZCAhPT0gUkVOREVSX1BBU1NfVEFSR0VUX0tJTkRfTk9ORSAmJlxuICAgICAgICB0YXJnZXRLaW5kID09PSB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJUYXJnZXRLaW5kICYmXG4gICAgICAgICFyZW5kZXJQYXNzLnRvQ2xlYXJDb2xvckJ1ZmZlciAmJlxuICAgICAgICAhcmVuZGVyUGFzcy50b0NsZWFyRGVwdGhCdWZmZXIgJiZcbiAgICAgICAgV2ViR3B1UmVuZGVyUGFzc0VuY29kZXJzLl9faXNTYW1lVGFyZ2V0Vmlld3ModGFyZ2V0Vmlld3MsIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlclRhcmdldFZpZXdzKVxuICAgICAgKSB7XG4gICAgICAgIC8vIFNhbWUgYXR0YWNobWVudHMgYW5kIG5vdGhpbmcgdG8gY2xlYXI6IGtlZXAgZHJhd2luZyBpbnRvIHRoZSBvcGVuIHJlbmRlciBwYXNzLlxuICAgICAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJPd25lciA9IHJlbmRlclBhc3M7XG4gICAgICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlckRpc3BsYXlJZHggPSBkaXNwbGF5SWR4O1xuICAgICAgICByZXR1cm47XG4gICAgICB9XG4gICAgICB0aGlzLl9fZW5kUmVuZGVyUGFzc0VuY29kZXIoKTtcbiAgICB9XG5cbiAgICB0aGlzLl9fYmVnaW5SZW5kZXJQYXNzRW5jb2RlcihlbmdpbmUsIHJlbmRlclBhc3MsIGRpc3BsYXlJZHgsIG1lcmdlUGVuZGluZ0NsZWFyKTtcbiAgICBpZiAobWVyZ2VQZW5kaW5nQ2xlYXIpIHtcbiAgICAgIHRoaXMuX19yZXNldFBlbmRpbmdDbGVhcigpO1xuICAgIH1cblxuICAgIGlmICh0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXIgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyT3duZXIgPSByZW5kZXJQYXNzO1xuICAgICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyRGlzcGxheUlkeCA9IGRpc3BsYXlJZHg7XG4gICAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJUYXJnZXRLaW5kID0gdGFyZ2V0S2luZDtcbiAgICAgIC8vIFN3YXAgdGhlIHNjcmF0Y2ggYXJyYXlzIGluc3RlYWQgb2YgY29weWluZyB0aGUgdmlld3MuXG4gICAgICB0aGlzLl9fY2FuZGlkYXRlUmVuZGVyUGFzc1RhcmdldFZpZXdzID0gdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyVGFyZ2V0Vmlld3M7XG4gICAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJUYXJnZXRWaWV3cyA9IHRhcmdldFZpZXdzO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIF9faXNTYW1lVGFyZ2V0Vmlld3MoYTogKEdQVVRleHR1cmVWaWV3IHwgdW5kZWZpbmVkKVtdLCBiOiAoR1BVVGV4dHVyZVZpZXcgfCB1bmRlZmluZWQpW10pIHtcbiAgICBpZiAoYS5sZW5ndGggIT09IGIubGVuZ3RoKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgYS5sZW5ndGg7IGkrKykge1xuICAgICAgaWYgKGFbaV0gIT09IGJbaV0pIHtcbiAgICAgICAgcmV0dXJuIGZhbHNlO1xuICAgICAgfVxuICAgIH1cbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb2xsZWN0cyB0aGUgYXR0YWNobWVudCB2aWV3cyBgX19iZWdpblJlbmRlclBhc3NFbmNvZGVyYCB3b3VsZCB1c2UgZm9yIHRoZSByZW5kZXIgcGFzcy5cbiAgICogTXVzdCBiZSBrZXB0IGluIHN5bmMgd2l0aCB0aGUgYXR0YWNobWVudCBzZWxlY3Rpb24gaW4gYF9fYmVnaW5SZW5kZXJQYXNzRW5jb2RlcmAuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBraW5kIG9mIHRoZSB0YXJnZXQsIG9yIGBSRU5ERVJfUEFTU19UQVJHRVRfS0lORF9OT05FYCBpZiB0aGUgcmVuZGVyIHBhc3MgbXVzdCBub3QgYmUgbWVyZ2VkLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2NvbGxlY3RSZW5kZXJQYXNzVGFyZ2V0Vmlld3MoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgcmVuZGVyUGFzczogUmVuZGVyUGFzcyxcbiAgICBvdXQ6IChHUFVUZXh0dXJlVmlldyB8IHVuZGVmaW5lZClbXVxuICApOiBudW1iZXIge1xuICAgIG91dC5sZW5ndGggPSAwO1xuICAgIGNvbnN0IGZyYW1lYnVmZmVyID0gcmVuZGVyUGFzcy5nZXRGcmFtZWJ1ZmZlcigpO1xuICAgIGNvbnN0IHJlc29sdmVGcmFtZWJ1ZmZlciA9IHJlbmRlclBhc3MuZ2V0UmVzb2x2ZUZyYW1lYnVmZmVyKCk7XG4gICAgY29uc3Qgd2ViR3B1UmVzb3VyY2VzID0geyBnZXQ6IChoYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlKSA9PiB0aGlzLl9fZ2V0UmVzb3VyY2UoaGFuZGxlKSB9O1xuXG4gICAgaWYgKHJlc29sdmVGcmFtZWJ1ZmZlciAhPSBudWxsICYmIGZyYW1lYnVmZmVyICE9IG51bGwpIHtcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgcmVzb2x2ZUZyYW1lYnVmZmVyLmNvbG9yQXR0YWNobWVudHMubGVuZ3RoOyBpKyspIHtcbiAgICAgICAgY29uc3QgY29sb3JBdHRhY2htZW50ID0gZnJhbWVidWZmZXIuY29sb3JBdHRhY2htZW50c1tpXSBhcyBSZW5kZXJCdWZmZXI7XG4gICAgICAgIGNvbnN0IHJlc29sdmVDb2xvckF0dGFjaG1lbnQgPSByZXNvbHZlRnJhbWVidWZmZXIuY29sb3JBdHRhY2htZW50c1tpXSBhcyBSZW5kZXJCdWZmZXI7XG4gICAgICAgIG91dC5wdXNoKHdlYkdwdVJlc291cmNlcy5nZXQoY29sb3JBdHRhY2htZW50Ll90ZXh0dXJlVmlld0FzUmVuZGVyVGFyZ2V0UmVzb3VyY2VVaWQpIGFzIEdQVVRleHR1cmVWaWV3KTtcbiAgICAgICAgb3V0LnB1c2god2ViR3B1UmVzb3VyY2VzLmdldChyZXNvbHZlQ29sb3JBdHRhY2htZW50Ll90ZXh0dXJlVmlld0FzUmVuZGVyVGFyZ2V0UmVzb3VyY2VVaWQpIGFzIEdQVVRleHR1cmVWaWV3KTtcbiAgICAgIH1cbiAgICAgIGxldCBkZXB0aFRleHR1cmVWaWV3ID0gdGhpcy5fX3Jlc291cmNlcy5nZXRTeXN0ZW1EZXB0aFRleHR1cmVWaWV3KCk7XG4gICAgICBjb25zdCBkZXB0aEF0dGFjaG1lbnQgPSBmcmFtZWJ1ZmZlci5kZXB0aEF0dGFjaG1lbnQ7XG4gICAgICBpZiAoZGVwdGhBdHRhY2htZW50ICE9IG51bGwgJiYgd2ViR3B1UmVzb3VyY2VzLmdldChkZXB0aEF0dGFjaG1lbnQuX3RleHR1cmVSZXNvdXJjZVVpZCkgIT0gbnVsbCkge1xuICAgICAgICBkZXB0aFRleHR1cmVWaWV3ID0gd2ViR3B1UmVzb3VyY2VzLmdldChkZXB0aEF0dGFjaG1lbnQuX3RleHR1cmVWaWV3UmVzb3VyY2VVaWQpIGFzIEdQVVRleHR1cmVWaWV3O1xuICAgICAgfVxuICAgICAgb3V0LnB1c2goZGVwdGhUZXh0dXJlVmlldyk7XG4gICAgICByZXR1cm4gUkVOREVSX1BBU1NfVEFSR0VUX0tJTkRfTVNBQV9SRVNPTFZFO1xuICAgIH1cblxuICAgIGlmIChmcmFtZWJ1ZmZlciAhPSBudWxsKSB7XG4gICAgICBmb3IgKGNvbnN0IGNvbG9yQXR0YWNobWVudCBvZiBmcmFtZWJ1ZmZlci5jb2xvckF0dGFjaG1lbnRzKSB7XG4gICAgICAgIG91dC5wdXNoKHdlYkdwdVJlc291cmNlcy5nZXQoY29sb3JBdHRhY2htZW50Ll90ZXh0dXJlVmlld0FzUmVuZGVyVGFyZ2V0UmVzb3VyY2VVaWQpIGFzIEdQVVRleHR1cmVWaWV3KTtcbiAgICAgIH1cbiAgICAgIGxldCBkZXB0aFRleHR1cmVWaWV3OiBHUFVUZXh0dXJlVmlldyB8IHVuZGVmaW5lZDtcbiAgICAgIGNvbnN0IGRlcHRoQXR0YWNobWVudCA9IGZyYW1lYnVmZmVyLmRlcHRoQXR0YWNobWVudDtcbiAgICAgIGlmIChkZXB0aEF0dGFjaG1lbnQgIT0gbnVsbCAmJiB3ZWJHcHVSZXNvdXJjZXMuZ2V0KGRlcHRoQXR0YWNobWVudC5fdGV4dHVyZVJlc291cmNlVWlkKSAhPSBudWxsKSB7XG4gICAgICAgIGRlcHRoVGV4dHVyZVZpZXcgPSB3ZWJHcHVSZXNvdXJjZXMuZ2V0KGRlcHRoQXR0YWNobWVudC5fdGV4dHVyZVZpZXdBc1JlbmRlclRhcmdldFJlc291cmNlVWlkKSBhcyBHUFVUZXh0dXJlVmlldztcbiAgICAgIH1cbiAgICAgIG91dC5wdXNoKGRlcHRoVGV4dHVyZVZpZXcpO1xuICAgICAgcmV0dXJuIFJFTkRFUl9QQVNTX1RBUkdFVF9LSU5EX0ZSQU1FQlVGRkVSO1xuICAgIH1cblxuICAgIGlmIChlbmdpbmUuX3dlYlhSU3lzdGVtSWZFbmFibGVkPy5pc1dlYlhSTW9kZSAmJiByZW5kZXJQYXNzLmlzT3V0cHV0Rm9yVnIpIHtcbiAgICAgIC8vIFdlYlhSIHN1Yi1pbWFnZSB2aWV3cyBhcmUgY3JlYXRlZCBwZXIgcmVuZGVyIHBhc3MsIHNvIHRoZXkgYXJlIG5ldmVyIG1lcmdlZC5cbiAgICAgIHJldHVybiBSRU5ERVJfUEFTU19UQVJHRVRfS0lORF9OT05FO1xuICAgIH1cblxuICAgIG91dC5wdXNoKHRoaXMuX19nZXRDb250ZXh0Q3VycmVudFRleHR1cmVWaWV3KCkpO1xuICAgIG91dC5wdXNoKHRoaXMuX19yZXNvdXJjZXMuZ2V0U3lzdGVtRGVwdGhUZXh0dXJlVmlldygpKTtcbiAgICByZXR1cm4gUkVOREVSX1BBU1NfVEFSR0VUX0tJTkRfQ0FOVkFTO1xuICB9XG5cbiAgLyoqXG4gICAqIFJldHVybnMgdGhlIGF0dGFjaG1lbnQgZm9yIHRoZSBjdXJyZW50IGNhbnZhcyB0ZXh0dXJlIG9mIHRoaXMgZnJhbWUuXG4gICAqXG4gICAqIFdoZW4gdGhlIGJyb3dzZXIgYWNjZXB0cyBhIEdQVVRleHR1cmUgd2hlcmUgYSBHUFVUZXh0dXJlVmlldyBpcyBleHBlY3RlZCAodGhlIHRleHR1cmUncyBkZWZhdWx0XG4gICAqIHZpZXcgaXMgdXNlZCksIHRoZSB0ZXh0dXJlIGl0c2VsZiBpcyByZXR1cm5lZC4gVGhpcyBzYXZlcyBhIGBjcmVhdGVWaWV3KClgIGNhbGwgcGVyIGZyYW1lLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldENvbnRleHRDdXJyZW50VGV4dHVyZVZpZXcoKTogR1BVVGV4dHVyZVZpZXcge1xuICAgIGxldCB2aWV3ID0gdGhpcy5fX2NvbnRleHRDdXJyZW50VGV4dHVyZVZpZXc7XG4gICAgaWYgKHZpZXcgPT0gbnVsbCkge1xuICAgICAgY29uc3QgdGV4dHVyZSA9IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5jb250ZXh0LmdldEN1cnJlbnRUZXh0dXJlKCk7XG4gICAgICB2aWV3ID0gV2ViR3B1UmVuZGVyUGFzc0VuY29kZXJzLl9faXNUZXh0dXJlQXNBdHRhY2htZW50Vmlld1N1cHBvcnRlZCh0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlciEuZ3B1RGV2aWNlKVxuICAgICAgICA/ICh0ZXh0dXJlIGFzIHVua25vd24gYXMgR1BVVGV4dHVyZVZpZXcpXG4gICAgICAgIDogdGV4dHVyZS5jcmVhdGVWaWV3KCk7XG4gICAgICB0aGlzLl9fY29udGV4dEN1cnJlbnRUZXh0dXJlVmlldyA9IHZpZXc7XG4gICAgfVxuICAgIHJldHVybiB2aWV3O1xuICB9XG5cbiAgLyoqXG4gICAqIERldGVjdHMgb25jZSB3aGV0aGVyIGEgR1BVVGV4dHVyZSBjYW4gYmUgcGFzc2VkIGFzIGEgcmVuZGVyIHBhc3MgYXR0YWNobWVudCB2aWV3LlxuICAgKiBCcm93c2VycyB0aGF0IGRvIG5vdCBzdXBwb3J0IGl0IHRocm93IGEgVHlwZUVycm9yIHdoaWxlIGNvbnZlcnRpbmcgdGhlIGRlc2NyaXB0b3IuXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2lzVGV4dHVyZUFzQXR0YWNobWVudFZpZXdTdXBwb3J0ZWQoZ3B1RGV2aWNlOiBHUFVEZXZpY2UpOiBib29sZWFuIHtcbiAgICBsZXQgc3VwcG9ydGVkID0gV2ViR3B1UmVuZGVyUGFzc0VuY29kZXJzLl9fdGV4dHVyZUFzQXR0YWNobWVudFZpZXdTdXBwb3J0O1xuICAgIGlmIChzdXBwb3J0ZWQgIT09IHVuZGVmaW5lZCkge1xuICAgICAgcmV0dXJuIHN1cHBvcnRlZDtcbiAgICB9XG4gICAgbGV0IHRleHR1cmU6IEdQVVRleHR1cmUgfCB1bmRlZmluZWQ7XG4gICAgdHJ5IHtcbiAgICAgIHRleHR1cmUgPSBncHVEZXZpY2UuY3JlYXRlVGV4dHVyZSh7XG4gICAgICAgIHNpemU6IFsxLCAxXSxcbiAgICAgICAgZm9ybWF0OiAncmdiYTh1bm9ybScsXG4gICAgICAgIHVzYWdlOiBHUFVUZXh0dXJlVXNhZ2UuUkVOREVSX0FUVEFDSE1FTlQsXG4gICAgICB9KTtcbiAgICAgIC8vIFRoZSBlbmNvZGVyIGlzIG5ldmVyIGZpbmlzaGVkIG9yIHN1Ym1pdHRlZCwgc28gdGhpcyBoYXMgbm8gc2lkZSBlZmZlY3Qgb24gdGhlIEdQVS5cbiAgICAgIGNvbnN0IHBhc3MgPSBncHVEZXZpY2UuY3JlYXRlQ29tbWFuZEVuY29kZXIoKS5iZWdpblJlbmRlclBhc3Moe1xuICAgICAgICBjb2xvckF0dGFjaG1lbnRzOiBbeyB2aWV3OiB0ZXh0dXJlIGFzIHVua25vd24gYXMgR1BVVGV4dHVyZVZpZXcsIGxvYWRPcDogJ2NsZWFyJywgc3RvcmVPcDogJ3N0b3JlJyB9XSxcbiAgICAgIH0pO1xuICAgICAgcGFzcy5lbmQoKTtcbiAgICAgIHN1cHBvcnRlZCA9IHRydWU7XG4gICAgfSBjYXRjaCB7XG4gICAgICBzdXBwb3J0ZWQgPSBmYWxzZTtcbiAgICB9IGZpbmFsbHkge1xuICAgICAgdGV4dHVyZT8uZGVzdHJveSgpO1xuICAgIH1cbiAgICBXZWJHcHVSZW5kZXJQYXNzRW5jb2RlcnMuX190ZXh0dXJlQXNBdHRhY2htZW50Vmlld1N1cHBvcnQgPSBzdXBwb3J0ZWQ7XG4gICAgcmV0dXJuIHN1cHBvcnRlZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBCZWdpbnMgYSByZW5kZXIgcGFzcyBvbiB0aGUgZnJhbWUncyBjb21tYW5kIGVuY29kZXIuIEEgZGVmZXJyZWQgY2xlYXIgb2YgdGhlIHN5c3RlbSBkZXB0aFxuICAgKiB0ZXh0dXJlIChzZWUgZmx1c2goKSkgaXMgYXBwbGllZCBoZXJlIHRvIHRoZSBmaXJzdCByZW5kZXIgcGFzcyB0aGF0IGF0dGFjaGVzIGl0LlxuICAgKi9cbiAgcHJpdmF0ZSBfX2JlZ2luUmVuZGVyUGFzcyhyZW5kZXJQYXNzRGVzY3JpcHRvcjogR1BVUmVuZGVyUGFzc0Rlc2NyaXB0b3IpOiBHUFVSZW5kZXJQYXNzRW5jb2RlciB7XG4gICAgY29uc3QgZGVmZXJyZWREZXB0aENsZWFyVmFsdWUgPSB0aGlzLl9fZGVmZXJyZWRTeXN0ZW1EZXB0aENsZWFyVmFsdWU7XG4gICAgaWYgKGRlZmVycmVkRGVwdGhDbGVhclZhbHVlICE9PSB1bmRlZmluZWQpIHtcbiAgICAgIGNvbnN0IGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQgPSByZW5kZXJQYXNzRGVzY3JpcHRvci5kZXB0aFN0ZW5jaWxBdHRhY2htZW50O1xuICAgICAgaWYgKFxuICAgICAgICBkZXB0aFN0ZW5jaWxBdHRhY2htZW50ICE9IG51bGwgJiZcbiAgICAgICAgZGVwdGhTdGVuY2lsQXR0YWNobWVudC52aWV3ID09PSB0aGlzLl9fcmVzb3VyY2VzLmdldFN5c3RlbURlcHRoVGV4dHVyZVZpZXcoKVxuICAgICAgKSB7XG4gICAgICAgIGlmIChkZXB0aFN0ZW5jaWxBdHRhY2htZW50LmRlcHRoTG9hZE9wID09PSAnbG9hZCcpIHtcbiAgICAgICAgICBkZXB0aFN0ZW5jaWxBdHRhY2htZW50LmRlcHRoTG9hZE9wID0gJ2NsZWFyJztcbiAgICAgICAgICBkZXB0aFN0ZW5jaWxBdHRhY2htZW50LmRlcHRoQ2xlYXJWYWx1ZSA9IGRlZmVycmVkRGVwdGhDbGVhclZhbHVlO1xuICAgICAgICB9XG4gICAgICAgIHRoaXMuX19kZWZlcnJlZFN5c3RlbURlcHRoQ2xlYXJWYWx1ZSA9IHVuZGVmaW5lZDtcbiAgICAgIH1cbiAgICB9XG4gICAgdGhpcy5fX2FkZFRpbWVzdGFtcFdyaXRlcyhyZW5kZXJQYXNzRGVzY3JpcHRvcik7XG4gICAgcmV0dXJuIHRoaXMuX19yZXNvdXJjZXMuZ2V0Q29tbWFuZEVuY29kZXIoKSEuYmVnaW5SZW5kZXJQYXNzKHJlbmRlclBhc3NEZXNjcmlwdG9yKTtcbiAgfVxuXG4gIC8qKiBMZXRzIHRoZSBHUFUgdGltZXIgbWVhc3VyZSB0aGUgcmVuZGVyIHBhc3Mgd2hpbGUgYSBmcmFtZSBpcyBiZWluZyBtZWFzdXJlZC4gKi9cbiAgcHJpdmF0ZSBfX2FkZFRpbWVzdGFtcFdyaXRlcyhyZW5kZXJQYXNzRGVzY3JpcHRvcjogR1BVUmVuZGVyUGFzc0Rlc2NyaXB0b3IpIHtcbiAgICBjb25zdCBncHVUaW1lciA9IHRoaXMuX19nZXRHcHVUaW1lcigpO1xuICAgIGlmIChncHVUaW1lciA9PSBudWxsIHx8IHJlbmRlclBhc3NEZXNjcmlwdG9yLnRpbWVzdGFtcFdyaXRlcyAhPSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IHRpbWVzdGFtcFdyaXRlcyA9IGdwdVRpbWVyLmdldFRpbWVzdGFtcFdyaXRlcyhyZW5kZXJQYXNzRGVzY3JpcHRvci5sYWJlbCA/PyAncmVuZGVyUGFzcycpO1xuICAgIGlmICh0aW1lc3RhbXBXcml0ZXMgIT0gbnVsbCkge1xuICAgICAgcmVuZGVyUGFzc0Rlc2NyaXB0b3IudGltZXN0YW1wV3JpdGVzID0gdGltZXN0YW1wV3JpdGVzO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBFbmNvZGVzIHRoZSBwZW5kaW5nIGNsZWFyIChzZWUgY2xlYXJGcmFtZUJ1ZmZlcikgYXMgYSByZW5kZXIgcGFzcyBvZiBpdHMgb3duLlxuICAgKiBBbnl0aGluZyByZWNvcmRlZCBpbiB0aGUgb3BlbiByZW5kZXIgcGFzcyBoYXBwZW5lZCBiZWZvcmUgdGhlIGNsZWFyLCBzbyBpdCBpcyBlbmRlZCBmaXJzdC5cbiAgICovXG4gIHByaXZhdGUgX19lbmNvZGVQZW5kaW5nQ2xlYXIoKSB7XG4gICAgY29uc3QgcGVuZGluZ0NsZWFyID0gdGhpcy5fX3BlbmRpbmdDbGVhcjtcbiAgICBpZiAoIXBlbmRpbmdDbGVhci5hY3RpdmUpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgdGhpcy5fX2VuZFJlbmRlclBhc3NFbmNvZGVyKCk7XG4gICAgLy8gVGhlIHBlbmRpbmcgY2xlYXIgY2FycmllcyB0aGUgKHBvc3NpYmx5IG1lcmdlZCkgY2xlYXIgb3BzLiBUaGUgcmVuZGVyIHBhc3MgaXMgb25seSB1c2VkIGZvclxuICAgIC8vIGl0cyBhdHRhY2htZW50cywgaXRzIG93biBjbGVhcnMgYXJlIGFscmVhZHkgcGFydCBvZiB0aGUgcGVuZGluZyBjbGVhci5cbiAgICB0aGlzLl9fYmVnaW5SZW5kZXJQYXNzRW5jb2RlcihwZW5kaW5nQ2xlYXIuZW5naW5lISwgcGVuZGluZ0NsZWFyLnJlbmRlclBhc3MhLCBwZW5kaW5nQ2xlYXIuZGlzcGxheUlkeCwgdHJ1ZSwgZmFsc2UpO1xuICAgIHRoaXMuX19yZXNldFBlbmRpbmdDbGVhcigpO1xuICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2Rlcj8uZW5kKCk7XG4gICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyID0gdW5kZWZpbmVkO1xuICB9XG5cbiAgcHJpdmF0ZSBfX3Jlc2V0UGVuZGluZ0NsZWFyKCkge1xuICAgIGNvbnN0IHBlbmRpbmdDbGVhciA9IHRoaXMuX19wZW5kaW5nQ2xlYXI7XG4gICAgcGVuZGluZ0NsZWFyLmFjdGl2ZSA9IGZhbHNlO1xuICAgIHBlbmRpbmdDbGVhci5lbmdpbmUgPSB1bmRlZmluZWQ7XG4gICAgcGVuZGluZ0NsZWFyLnJlbmRlclBhc3MgPSB1bmRlZmluZWQ7XG4gICAgcGVuZGluZ0NsZWFyLnRhcmdldFZpZXdzLmxlbmd0aCA9IDA7XG4gICAgcGVuZGluZ0NsZWFyLmlzQ29sb3JDbGVhciA9IGZhbHNlO1xuICAgIHBlbmRpbmdDbGVhci5pc0RlcHRoQ2xlYXIgPSBmYWxzZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBFbmRzIHRoZSBvcGVuIHJlbmRlciBwYXNzIChpZiBhbnkpIGFuZCBlbmNvZGVzIGEgcGVuZGluZyBjbGVhciwgc28gdGhhdCBjb21tYW5kcyBjYW4gYmUgcmVjb3JkZWRcbiAgICogZGlyZWN0bHkgb24gdGhlIGNvbW1hbmQgZW5jb2RlciAoY29waWVzLCBtaXBtYXAgZ2VuZXJhdGlvbiwgZXh0ZXJuYWwgcmVuZGVyaW5nLCBzdWJtaXNzaW9uKS5cbiAgICovXG4gIGZsdXNoUmVuZGVyUGFzc1dvcmsoKSB7XG4gICAgdGhpcy5fX2VuY29kZVBlbmRpbmdDbGVhcigpO1xuICAgIHRoaXMuX19lbmRSZW5kZXJQYXNzRW5jb2RlcigpO1xuICB9XG5cbiAgLyoqXG4gICAqIEVuZHMgdGhlIG9wZW4gcmVuZGVyIHBhc3MgZW5jb2RlciwgaWYgYW55LlxuICAgKlxuICAgKiBBIHBlbmRpbmcgcmVuZGVyIGJ1bmRsZSBlbmNvZGVyIGlzIGV4ZWN1dGVkIGludG8gdGhlIHBhc3Mgb25seSB3aGVuIGl0IHdhcyByZWNvcmRlZCBmb3IgdGhlXG4gICAqIHNhbWUgcmVuZGVyIHBhc3MuIE90aGVyd2lzZSBpdCBiZWxvbmdzIHRvIGEgcmVuZGVyIHBhc3MgdGhhdCBpcyBzdGlsbCBiZWluZyByZWNvcmRlZCAodGhlIG9wZW5cbiAgICogZW5jb2RlciBpcyBqdXN0IGJlaW5nIGtlcHQgZm9yIG1lcmdpbmcpIGFuZCBtdXN0IHN0YXkgcGVuZGluZy5cbiAgICovXG4gIHByaXZhdGUgX19lbmRSZW5kZXJQYXNzRW5jb2RlcigpIHtcbiAgICBjb25zdCByZW5kZXJQYXNzRW5jb2RlciA9IHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlcjtcbiAgICBpZiAocmVuZGVyUGFzc0VuY29kZXIgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICB0aGlzLl9fcmVzb3VyY2VzLmdldFJlbmRlckJ1bmRsZXMoKS5leGVjdXRlUGVuZGluZ0J1bmRsZXMoKTtcbiAgICB0aGlzLl9fcmVzb3VyY2VzXG4gICAgICAuZ2V0UmVuZGVyQnVuZGxlcygpXG4gICAgICAuZmluaXNoSW50b1Bhc3MocmVuZGVyUGFzc0VuY29kZXIsIHRoaXMuX19yZW5kZXJQYXNzRW5jb2Rlck93bmVyLCB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJEaXNwbGF5SWR4KTtcbiAgICByZW5kZXJQYXNzRW5jb2Rlci5lbmQoKTtcbiAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXIgPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyT3duZXIgPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyRGlzcGxheUlkeCA9IC0xO1xuICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlclRhcmdldEtpbmQgPSBSRU5ERVJfUEFTU19UQVJHRVRfS0lORF9OT05FO1xuICB9XG5cbiAgLyoqXG4gICAqIEJlZ2lucyBhIG5ldyByZW5kZXIgcGFzcyBlbmNvZGVyIGZvciB0aGUgcmVuZGVyIHBhc3MuIFRoZSBjYWxsZXIgbXVzdCBoYXZlIGVuZGVkIGFueSBvcGVuIGVuY29kZXIuXG4gICAqL1xuICBwcml2YXRlIF9fYmVnaW5SZW5kZXJQYXNzRW5jb2RlcihcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLFxuICAgIGRpc3BsYXlJZHg6IG51bWJlcixcbiAgICBtZXJnZVBlbmRpbmdDbGVhcjogYm9vbGVhbixcbiAgICB1c2VPd25DbGVhcnMgPSB0cnVlXG4gICkge1xuICAgIGNvbnN0IGZyYW1lYnVmZmVyID0gcmVuZGVyUGFzcy5nZXRGcmFtZWJ1ZmZlcigpO1xuICAgIGNvbnN0IHJlc29sdmVGcmFtZWJ1ZmZlciA9IHJlbmRlclBhc3MuZ2V0UmVzb2x2ZUZyYW1lYnVmZmVyKCk7XG5cbiAgICAvLyBBIHBlbmRpbmcgY2xlYXIgZm9yIHRoZSBzYW1lIGF0dGFjaG1lbnRzIChzZWUgY2xlYXJGcmFtZUJ1ZmZlcikgaXMgZm9sZGVkIGludG8gdGhlIGxvYWQgb3BzLlxuICAgIC8vIFRoZSByZW5kZXIgcGFzcycgb3duIGNsZWFycyB3aW4gYmVjYXVzZSB0aGV5IHdvdWxkIGhhdmUgYmVlbiBleGVjdXRlZCBhZnRlciB0aGUgcGVuZGluZyBvbmUuXG4gICAgY29uc3QgcGVuZGluZ0NsZWFyID0gbWVyZ2VQZW5kaW5nQ2xlYXIgPyB0aGlzLl9fcGVuZGluZ0NsZWFyIDogdW5kZWZpbmVkO1xuICAgIGxldCBjbGVhclZhbHVlOiBHUFVDb2xvckRpY3QgfCB1bmRlZmluZWQ7XG4gICAgaWYgKHVzZU93bkNsZWFycyAmJiByZW5kZXJQYXNzLnRvQ2xlYXJDb2xvckJ1ZmZlcikge1xuICAgICAgY2xlYXJWYWx1ZSA9IHtcbiAgICAgICAgcjogcmVuZGVyUGFzcy5jbGVhckNvbG9yLngsXG4gICAgICAgIGc6IHJlbmRlclBhc3MuY2xlYXJDb2xvci55LFxuICAgICAgICBiOiByZW5kZXJQYXNzLmNsZWFyQ29sb3IueixcbiAgICAgICAgYTogcmVuZGVyUGFzcy5jbGVhckNvbG9yLncsXG4gICAgICB9O1xuICAgIH0gZWxzZSBpZiAocGVuZGluZ0NsZWFyPy5pc0NvbG9yQ2xlYXIpIHtcbiAgICAgIGNvbnN0IGMgPSBwZW5kaW5nQ2xlYXIuY2xlYXJDb2xvcjtcbiAgICAgIGNsZWFyVmFsdWUgPSB7IHI6IGMuciwgZzogYy5nLCBiOiBjLmIsIGE6IGMuYSB9O1xuICAgIH1cbiAgICBsZXQgZGVwdGhDbGVhclZhbHVlOiBudW1iZXIgfCB1bmRlZmluZWQ7XG4gICAgaWYgKHVzZU93bkNsZWFycyAmJiByZW5kZXJQYXNzLnRvQ2xlYXJEZXB0aEJ1ZmZlcikge1xuICAgICAgZGVwdGhDbGVhclZhbHVlID0gcmVuZGVyUGFzcy5jbGVhckRlcHRoO1xuICAgIH0gZWxzZSBpZiAocGVuZGluZ0NsZWFyPy5pc0RlcHRoQ2xlYXIpIHtcbiAgICAgIGRlcHRoQ2xlYXJWYWx1ZSA9IHBlbmRpbmdDbGVhci5jbGVhckRlcHRoO1xuICAgIH1cbiAgICBjb25zdCBjb2xvckxvYWRPcDogR1BVTG9hZE9wID0gY2xlYXJWYWx1ZSAhPSBudWxsID8gJ2NsZWFyJyA6ICdsb2FkJztcbiAgICBjb25zdCBkZXB0aExvYWRPcDogR1BVTG9hZE9wID0gZGVwdGhDbGVhclZhbHVlICE9IG51bGwgPyAnY2xlYXInIDogJ2xvYWQnO1xuXG4gICAgY29uc3Qgd2VieHJTeXN0ZW0gPSBlbmdpbmUuX3dlYlhSU3lzdGVtSWZFbmFibGVkO1xuXG4gICAgaWYgKHJlc29sdmVGcmFtZWJ1ZmZlciAhPSBudWxsICYmIGZyYW1lYnVmZmVyICE9IG51bGwpIHtcbiAgICAgIGxldCBkZXB0aFRleHR1cmVWaWV3ID0gdGhpcy5fX3Jlc291cmNlcy5nZXRTeXN0ZW1EZXB0aFRleHR1cmVWaWV3KCkhO1xuICAgICAgaWYgKGZyYW1lYnVmZmVyLmRlcHRoQXR0YWNobWVudCAhPSBudWxsKSB7XG4gICAgICAgIGNvbnN0IGRlcHRoVGV4dHVyZSA9IHRoaXMuX19nZXRSZXNvdXJjZShmcmFtZWJ1ZmZlci5kZXB0aEF0dGFjaG1lbnQuX3RleHR1cmVSZXNvdXJjZVVpZCkgYXMgR1BVVGV4dHVyZTtcbiAgICAgICAgaWYgKGRlcHRoVGV4dHVyZSAhPSBudWxsKSB7XG4gICAgICAgICAgZGVwdGhUZXh0dXJlVmlldyA9IHRoaXMuX19nZXRSZXNvdXJjZShmcmFtZWJ1ZmZlci5kZXB0aEF0dGFjaG1lbnQuX3RleHR1cmVWaWV3UmVzb3VyY2VVaWQpIGFzIEdQVVRleHR1cmVWaWV3O1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBjb25zdCByZW5kZXJQYXNzRGVzY3JpcHRvcjogR1BVUmVuZGVyUGFzc0Rlc2NyaXB0b3IgPSB7XG4gICAgICAgIGNvbG9yQXR0YWNobWVudHM6IFtdLFxuICAgICAgICBkZXB0aFN0ZW5jaWxBdHRhY2htZW50OiB7XG4gICAgICAgICAgdmlldzogZGVwdGhUZXh0dXJlVmlldyxcbiAgICAgICAgICBkZXB0aENsZWFyVmFsdWU6IGRlcHRoQ2xlYXJWYWx1ZSxcbiAgICAgICAgICBkZXB0aExvYWRPcDogZGVwdGhMb2FkT3AsXG4gICAgICAgICAgZGVwdGhTdG9yZU9wOiAnc3RvcmUnLFxuICAgICAgICB9LFxuICAgICAgICBsYWJlbDogcmVuZGVyUGFzcy51bmlxdWVOYW1lLFxuICAgICAgfTtcbiAgICAgIGNvbnN0IGNvbG9yQXR0YWNobWVudHM6IEdQVVJlbmRlclBhc3NDb2xvckF0dGFjaG1lbnRbXSA9IFtdO1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCByZXNvbHZlRnJhbWVidWZmZXIuY29sb3JBdHRhY2htZW50cy5sZW5ndGg7IGkrKykge1xuICAgICAgICBjb25zdCBjb2xvckF0dGFjaG1lbnQgPSBmcmFtZWJ1ZmZlci5jb2xvckF0dGFjaG1lbnRzW2ldIGFzIFJlbmRlckJ1ZmZlcjtcbiAgICAgICAgY29uc3QgcmVzb2x2ZUNvbG9yQXR0YWNobWVudCA9IHJlc29sdmVGcmFtZWJ1ZmZlci5jb2xvckF0dGFjaG1lbnRzW2ldIGFzIFJlbmRlckJ1ZmZlcjtcbiAgICAgICAgY29uc3QgdGV4dHVyZVZpZXcgPSB0aGlzLl9fZ2V0UmVzb3VyY2UoY29sb3JBdHRhY2htZW50Ll90ZXh0dXJlVmlld0FzUmVuZGVyVGFyZ2V0UmVzb3VyY2VVaWQpIGFzIEdQVVRleHR1cmVWaWV3O1xuICAgICAgICBsZXQgcmVzb2x2ZVRleHR1cmVWaWV3ID0gdGhpcy5fX2dldFJlc291cmNlKFxuICAgICAgICAgIHJlc29sdmVDb2xvckF0dGFjaG1lbnQuX3RleHR1cmVWaWV3QXNSZW5kZXJUYXJnZXRSZXNvdXJjZVVpZFxuICAgICAgICApIGFzIEdQVVRleHR1cmVWaWV3O1xuICAgICAgICBjb2xvckF0dGFjaG1lbnRzLnB1c2goe1xuICAgICAgICAgIHZpZXc6IHRleHR1cmVWaWV3LFxuICAgICAgICAgIHJlc29sdmVUYXJnZXQ6IHJlc29sdmVUZXh0dXJlVmlldyxcbiAgICAgICAgICBjbGVhclZhbHVlOiBjbGVhclZhbHVlLFxuICAgICAgICAgIGxvYWRPcDogY29sb3JMb2FkT3AsXG4gICAgICAgICAgc3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgICByZW5kZXJQYXNzRGVzY3JpcHRvci5jb2xvckF0dGFjaG1lbnRzID0gY29sb3JBdHRhY2htZW50cyBhcyBHUFVSZW5kZXJQYXNzQ29sb3JBdHRhY2htZW50W107XG4gICAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXIgPSB0aGlzLl9fYmVnaW5SZW5kZXJQYXNzKHJlbmRlclBhc3NEZXNjcmlwdG9yKTtcbiAgICB9IGVsc2UgaWYgKGZyYW1lYnVmZmVyICE9IG51bGwpIHtcbiAgICAgIGxldCBkZXB0aFRleHR1cmVWaWV3OiBHUFVUZXh0dXJlVmlldyB8IHVuZGVmaW5lZDtcbiAgICAgIGlmIChmcmFtZWJ1ZmZlci5kZXB0aEF0dGFjaG1lbnQgIT0gbnVsbCkge1xuICAgICAgICBjb25zdCBkZXB0aFRleHR1cmUgPSB0aGlzLl9fZ2V0UmVzb3VyY2UoZnJhbWVidWZmZXIuZGVwdGhBdHRhY2htZW50Ll90ZXh0dXJlUmVzb3VyY2VVaWQpIGFzIEdQVVRleHR1cmU7XG4gICAgICAgIGlmIChkZXB0aFRleHR1cmUgIT0gbnVsbCkge1xuICAgICAgICAgIGRlcHRoVGV4dHVyZVZpZXcgPSB0aGlzLl9fZ2V0UmVzb3VyY2UoXG4gICAgICAgICAgICBmcmFtZWJ1ZmZlci5kZXB0aEF0dGFjaG1lbnQuX3RleHR1cmVWaWV3QXNSZW5kZXJUYXJnZXRSZXNvdXJjZVVpZFxuICAgICAgICAgICkgYXMgR1BVVGV4dHVyZVZpZXc7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGxldCBkZXB0aFN0ZW5jaWxBdHRhY2htZW50OiBHUFVSZW5kZXJQYXNzRGVwdGhTdGVuY2lsQXR0YWNobWVudCB8IHVuZGVmaW5lZDtcbiAgICAgIGlmIChkZXB0aFRleHR1cmVWaWV3ICE9IG51bGwpIHtcbiAgICAgICAgZGVwdGhTdGVuY2lsQXR0YWNobWVudCA9IHtcbiAgICAgICAgICB2aWV3OiBkZXB0aFRleHR1cmVWaWV3LFxuICAgICAgICAgIGRlcHRoQ2xlYXJWYWx1ZTogZGVwdGhDbGVhclZhbHVlLFxuICAgICAgICAgIGRlcHRoTG9hZE9wOiBkZXB0aExvYWRPcCxcbiAgICAgICAgICBkZXB0aFN0b3JlT3A6ICdzdG9yZScsXG4gICAgICAgIH07XG4gICAgICB9XG4gICAgICBjb25zdCByZW5kZXJQYXNzRGVzY3JpcHRvcjogR1BVUmVuZGVyUGFzc0Rlc2NyaXB0b3IgPSB7XG4gICAgICAgIGNvbG9yQXR0YWNobWVudHM6IFtdLFxuICAgICAgICBkZXB0aFN0ZW5jaWxBdHRhY2htZW50OiBkZXB0aFN0ZW5jaWxBdHRhY2htZW50LFxuICAgICAgICBsYWJlbDogcmVuZGVyUGFzcy51bmlxdWVOYW1lLFxuICAgICAgfTtcbiAgICAgIGNvbnN0IGNvbG9yQXR0YWNobWVudHM6IEdQVVJlbmRlclBhc3NDb2xvckF0dGFjaG1lbnRbXSA9IFtdO1xuICAgICAgZm9yIChsZXQgY29sb3JBdHRhY2htZW50IG9mIGZyYW1lYnVmZmVyLmNvbG9yQXR0YWNobWVudHMpIHtcbiAgICAgICAgY29uc3QgdGV4dHVyZVZpZXcgPSB0aGlzLl9fZ2V0UmVzb3VyY2UoY29sb3JBdHRhY2htZW50Ll90ZXh0dXJlVmlld0FzUmVuZGVyVGFyZ2V0UmVzb3VyY2VVaWQpIGFzIEdQVVRleHR1cmVWaWV3O1xuICAgICAgICBjb2xvckF0dGFjaG1lbnRzLnB1c2goe1xuICAgICAgICAgIHZpZXc6IHRleHR1cmVWaWV3LFxuICAgICAgICAgIGNsZWFyVmFsdWU6IGNsZWFyVmFsdWUsXG4gICAgICAgICAgbG9hZE9wOiBjb2xvckxvYWRPcCxcbiAgICAgICAgICBzdG9yZU9wOiAnc3RvcmUnLFxuICAgICAgICB9KTtcbiAgICAgIH1cbiAgICAgIHJlbmRlclBhc3NEZXNjcmlwdG9yLmNvbG9yQXR0YWNobWVudHMgPSBjb2xvckF0dGFjaG1lbnRzIGFzIEdQVVJlbmRlclBhc3NDb2xvckF0dGFjaG1lbnRbXTtcbiAgICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlciA9IHRoaXMuX19iZWdpblJlbmRlclBhc3MocmVuZGVyUGFzc0Rlc2NyaXB0b3IpO1xuICAgIH0gZWxzZSBpZiAod2VieHJTeXN0ZW0/LmlzV2ViWFJNb2RlICYmIHJlbmRlclBhc3MuaXNPdXRwdXRGb3JWcikge1xuICAgICAgY29uc3QgY29sb3JBdHRhY2htZW50czogR1BVUmVuZGVyUGFzc0NvbG9yQXR0YWNobWVudFtdID0gW107XG4gICAgICBjb25zdCB2aWV3ID0gZW5naW5lLmVuZ2luZVN0YXRlLnhyUG9zZVdlYkdQVSEudmlld3NbZGlzcGxheUlkeF07XG4gICAgICBjb25zdCBzdWJJbWFnZSA9IGVuZ2luZS5lbmdpbmVTdGF0ZS54ckdwdUJpbmRpbmcuZ2V0Vmlld1N1YkltYWdlKFxuICAgICAgICBlbmdpbmUuZW5naW5lU3RhdGUueHJQcm9qZWN0aW9uTGF5ZXJXZWJHUFUhLFxuICAgICAgICB2aWV3XG4gICAgICApO1xuICAgICAgY29sb3JBdHRhY2htZW50cy5wdXNoKHtcbiAgICAgICAgdmlldzogc3ViSW1hZ2UuY29sb3JUZXh0dXJlLmNyZWF0ZVZpZXcoc3ViSW1hZ2UuZ2V0Vmlld0Rlc2NyaXB0b3IoKSksXG4gICAgICAgIGNsZWFyVmFsdWU6IGNsZWFyVmFsdWUsXG4gICAgICAgIGxvYWRPcDogY29sb3JMb2FkT3AsXG4gICAgICAgIHN0b3JlT3A6ICdzdG9yZScsXG4gICAgICB9KTtcbiAgICAgIGNvbnN0IGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQ6IEdQVVJlbmRlclBhc3NEZXB0aFN0ZW5jaWxBdHRhY2htZW50ID0ge1xuICAgICAgICB2aWV3OiBzdWJJbWFnZS5kZXB0aFN0ZW5jaWxUZXh0dXJlLmNyZWF0ZVZpZXcoc3ViSW1hZ2UuZ2V0Vmlld0Rlc2NyaXB0b3IoKSksXG4gICAgICAgIGRlcHRoQ2xlYXJWYWx1ZTogZGVwdGhDbGVhclZhbHVlLFxuICAgICAgICBkZXB0aExvYWRPcDogZGVwdGhMb2FkT3AsXG4gICAgICAgIGRlcHRoU3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgIH07XG4gICAgICBjb25zdCByZW5kZXJQYXNzRGVzY3JpcHRvcjogR1BVUmVuZGVyUGFzc0Rlc2NyaXB0b3IgPSB7XG4gICAgICAgIGNvbG9yQXR0YWNobWVudHM6IGNvbG9yQXR0YWNobWVudHMgYXMgR1BVUmVuZGVyUGFzc0NvbG9yQXR0YWNobWVudFtdLFxuICAgICAgICBkZXB0aFN0ZW5jaWxBdHRhY2htZW50OiBkZXB0aFN0ZW5jaWxBdHRhY2htZW50LFxuICAgICAgfTtcbiAgICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlciA9IHRoaXMuX19iZWdpblJlbmRlclBhc3MocmVuZGVyUGFzc0Rlc2NyaXB0b3IpO1xuICAgIH0gZWxzZSB7XG4gICAgICBjb25zdCByZW5kZXJQYXNzRGVzY3JpcHRvcjogR1BVUmVuZGVyUGFzc0Rlc2NyaXB0b3IgPSB7XG4gICAgICAgIGNvbG9yQXR0YWNobWVudHM6IFtcbiAgICAgICAgICB7XG4gICAgICAgICAgICB2aWV3OiB0aGlzLl9fZ2V0Q29udGV4dEN1cnJlbnRUZXh0dXJlVmlldygpLFxuICAgICAgICAgICAgY2xlYXJWYWx1ZTogY2xlYXJWYWx1ZSxcbiAgICAgICAgICAgIGxvYWRPcDogY29sb3JMb2FkT3AsXG4gICAgICAgICAgICBzdG9yZU9wOiAnc3RvcmUnLFxuICAgICAgICAgIH0sXG4gICAgICAgIF0sXG4gICAgICAgIGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQ6IHtcbiAgICAgICAgICB2aWV3OiB0aGlzLl9fcmVzb3VyY2VzLmdldFN5c3RlbURlcHRoVGV4dHVyZVZpZXcoKSEsXG4gICAgICAgICAgZGVwdGhDbGVhclZhbHVlOiBkZXB0aENsZWFyVmFsdWUsXG4gICAgICAgICAgZGVwdGhMb2FkT3A6IGRlcHRoTG9hZE9wLFxuICAgICAgICAgIGRlcHRoU3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgICAgfSxcbiAgICAgICAgbGFiZWw6IHJlbmRlclBhc3MudW5pcXVlTmFtZSxcbiAgICAgIH07XG4gICAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXIgPSB0aGlzLl9fYmVnaW5SZW5kZXJQYXNzKHJlbmRlclBhc3NEZXNjcmlwdG9yKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ2xlYXJzIHRoZSBmcmFtZWJ1ZmZlciB3aXRoIHRoZSBzcGVjaWZpZWQgY2xlYXIgdmFsdWVzLlxuICAgKiBUaGlzIG1ldGhvZCBpcyBleGVjdXRlZCB3aGVuIHRoZSByZW5kZXIgcGFzcyBoYXMgbm8gZW50aXRpZXMgdG8gcmVuZGVyLFxuICAgKiBidXQgc3RpbGwgbmVlZHMgdG8gcGVyZm9ybSBjbGVhciBvcGVyYXRpb25zLlxuICAgKlxuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFRoZSByZW5kZXIgcGFzcyBjb250YWluaW5nIGNsZWFyIHNldHRpbmdzIGFuZCB0YXJnZXQgZnJhbWVidWZmZXJcbiAgICovXG4gIGNsZWFyRnJhbWVCdWZmZXIoZW5naW5lOiBFbmdpbmUsIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsIGRpc3BsYXlJZHg6IG51bWJlcikge1xuICAgIGlmIChyZW5kZXJQYXNzLmVudGl0aWVzLmxlbmd0aCA+IDApIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgLy8gdGhpcyBtZXRob2QgaXMgZXhlY3V0ZWQgd2hlbiB0aGUgcmVuZGVyUGFzcyBoYXMgbm8gZW50aXRpZXMuXG4gICAgLy8gSWYgdGhlIHJlbmRlclBhc3MgaGFzIGVudGl0aWVzLCB0aGUgY2xlYXIgb3BlcmF0aW9uIGlzIGV4ZWN1dGVkIGluIHRoZSBjcmVhdGVSZW5kZXJQYXNzRW5jb2RlciBtZXRob2QuXG5cbiAgICBpZiAoIXJlbmRlclBhc3MudG9DbGVhckNvbG9yQnVmZmVyICYmICFyZW5kZXJQYXNzLnRvQ2xlYXJEZXB0aEJ1ZmZlcikge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IHdlYlhSU3lzdGVtID0gZW5naW5lLl93ZWJYUlN5c3RlbUlmRW5hYmxlZDtcbiAgICBjb25zdCBpc1hyVGFyZ2V0ID0gcmVuZGVyUGFzcy5nZXRGcmFtZWJ1ZmZlcigpID09IG51bGwgJiYgd2ViWFJTeXN0ZW0/LmlzV2ViWFJNb2RlICYmIHJlbmRlclBhc3MuaXNPdXRwdXRGb3JWcjtcbiAgICBpZiAocmVuZGVyUGFzcy5nZXRSZXNvbHZlRnJhbWVidWZmZXIoKSA9PSBudWxsICYmICFpc1hyVGFyZ2V0KSB7XG4gICAgICAvLyBOb3RoaW5nIGlzIGRyYXduIGJ5IHRoaXMgcmVuZGVyIHBhc3MsIHNvIGJlZ2lubmluZyBhIHJlbmRlciBwYXNzIG9ubHkgdG8gY2xlYXIgaXMgZGVmZXJyZWQuXG4gICAgICAvLyBUaGUgY2xlYXIgaXMgZm9sZGVkIGludG8gdGhlIGxvYWQgb3BzIG9mIHRoZSBuZXh0IHJlbmRlciBwYXNzIG9uIHRoZSBzYW1lIGF0dGFjaG1lbnRzXG4gICAgICAvLyAoc2VlIGNyZWF0ZVJlbmRlclBhc3NFbmNvZGVyKSwgb3IgZW5jb2RlZCBvbiBpdHMgb3duIHdoZW4gc29tZXRoaW5nIGVsc2UgY29tZXMgZmlyc3QuXG4gICAgICBjb25zdCB0YXJnZXRWaWV3cyA9IHRoaXMuX19jYW5kaWRhdGVSZW5kZXJQYXNzVGFyZ2V0Vmlld3M7XG4gICAgICBjb25zdCB0YXJnZXRLaW5kID0gdGhpcy5fX2NvbGxlY3RSZW5kZXJQYXNzVGFyZ2V0Vmlld3MoZW5naW5lLCByZW5kZXJQYXNzLCB0YXJnZXRWaWV3cyk7XG4gICAgICBjb25zdCBwZW5kaW5nQ2xlYXIgPSB0aGlzLl9fcGVuZGluZ0NsZWFyO1xuICAgICAgaWYgKHBlbmRpbmdDbGVhci5hY3RpdmUpIHtcbiAgICAgICAgaWYgKFxuICAgICAgICAgIHRhcmdldEtpbmQgIT09IHBlbmRpbmdDbGVhci50YXJnZXRLaW5kIHx8XG4gICAgICAgICAgIVdlYkdwdVJlbmRlclBhc3NFbmNvZGVycy5fX2lzU2FtZVRhcmdldFZpZXdzKHRhcmdldFZpZXdzLCBwZW5kaW5nQ2xlYXIudGFyZ2V0Vmlld3MpXG4gICAgICAgICkge1xuICAgICAgICAgIHRoaXMuX19lbmNvZGVQZW5kaW5nQ2xlYXIoKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgaWYgKCFwZW5kaW5nQ2xlYXIuYWN0aXZlKSB7XG4gICAgICAgIHBlbmRpbmdDbGVhci5hY3RpdmUgPSB0cnVlO1xuICAgICAgICBwZW5kaW5nQ2xlYXIuZW5naW5lID0gZW5naW5lO1xuICAgICAgICBwZW5kaW5nQ2xlYXIucmVuZGVyUGFzcyA9IHJlbmRlclBhc3M7XG4gICAgICAgIHBlbmRpbmdDbGVhci5kaXNwbGF5SWR4ID0gZGlzcGxheUlkeDtcbiAgICAgICAgcGVuZGluZ0NsZWFyLnRhcmdldEtpbmQgPSB0YXJnZXRLaW5kO1xuICAgICAgICAvLyBTd2FwIHRoZSBzY3JhdGNoIGFycmF5cyBpbnN0ZWFkIG9mIGNvcHlpbmcgdGhlIHZpZXdzLlxuICAgICAgICB0aGlzLl9fY2FuZGlkYXRlUmVuZGVyUGFzc1RhcmdldFZpZXdzID0gcGVuZGluZ0NsZWFyLnRhcmdldFZpZXdzO1xuICAgICAgICBwZW5kaW5nQ2xlYXIudGFyZ2V0Vmlld3MgPSB0YXJnZXRWaWV3cztcbiAgICAgIH1cbiAgICAgIC8vIEEgbGF0ZXIgY2xlYXIgb2YgdGhlIHNhbWUgYXR0YWNobWVudCBvdmVycmlkZXMgYW4gZWFybGllciBvbmUuXG4gICAgICBpZiAocmVuZGVyUGFzcy50b0NsZWFyQ29sb3JCdWZmZXIpIHtcbiAgICAgICAgY29uc3QgY2xlYXJDb2xvciA9IHJlbmRlclBhc3MuY2xlYXJDb2xvcjtcbiAgICAgICAgcGVuZGluZ0NsZWFyLmlzQ29sb3JDbGVhciA9IHRydWU7XG4gICAgICAgIHBlbmRpbmdDbGVhci5jbGVhckNvbG9yLnIgPSBjbGVhckNvbG9yLng7XG4gICAgICAgIHBlbmRpbmdDbGVhci5jbGVhckNvbG9yLmcgPSBjbGVhckNvbG9yLnk7XG4gICAgICAgIHBlbmRpbmdDbGVhci5jbGVhckNvbG9yLmIgPSBjbGVhckNvbG9yLno7XG4gICAgICAgIHBlbmRpbmdDbGVhci5jbGVhckNvbG9yLmEgPSBjbGVhckNvbG9yLnc7XG4gICAgICB9XG4gICAgICBpZiAocmVuZGVyUGFzcy50b0NsZWFyRGVwdGhCdWZmZXIpIHtcbiAgICAgICAgcGVuZGluZ0NsZWFyLmlzRGVwdGhDbGVhciA9IHRydWU7XG4gICAgICAgIHBlbmRpbmdDbGVhci5jbGVhckRlcHRoID0gcmVuZGVyUGFzcy5jbGVhckRlcHRoO1xuICAgICAgfVxuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICAvLyBBIE1TQUEgcGFzcyB3b3VsZCByZXNvbHZlIGludG8gaXRzIHJlc29sdmUgdGFyZ2V0IGF0IHRoZSBlbmQgb2YgdGhlIHBhc3MsIHdoaWNoIHRoZVxuICAgIC8vIHN0YW5kYWxvbmUgY2xlYXIgYmVsb3cgbmV2ZXIgZGlkLCBzbyBpdCBpcyBub3QgbWVyZ2VkLlxuICAgIHRoaXMuZmx1c2hSZW5kZXJQYXNzV29yaygpO1xuXG4gICAgY29uc3QgY29sb3JBdHRhY2htZW50czogR1BVUmVuZGVyUGFzc0NvbG9yQXR0YWNobWVudFtdID0gW107XG4gICAgbGV0IGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQ6IEdQVVJlbmRlclBhc3NEZXB0aFN0ZW5jaWxBdHRhY2htZW50IHwgdW5kZWZpbmVkO1xuICAgIGNvbnN0IHdlYnhyU3lzdGVtID0gZW5naW5lLl93ZWJYUlN5c3RlbUlmRW5hYmxlZDtcbiAgICBpZiAocmVuZGVyUGFzcy50b0NsZWFyQ29sb3JCdWZmZXIpIHtcbiAgICAgIGNvbnN0IGZyYW1lYnVmZmVyID0gcmVuZGVyUGFzcy5nZXRGcmFtZWJ1ZmZlcigpO1xuICAgICAgaWYgKGZyYW1lYnVmZmVyICE9IG51bGwpIHtcbiAgICAgICAgZm9yIChsZXQgY29sb3JBdHRhY2htZW50IG9mIGZyYW1lYnVmZmVyLmNvbG9yQXR0YWNobWVudHMpIHtcbiAgICAgICAgICBjb25zdCB0ZXh0dXJlVmlldyA9IHRoaXMuX19nZXRSZXNvdXJjZShcbiAgICAgICAgICAgIGNvbG9yQXR0YWNobWVudC5fdGV4dHVyZVZpZXdBc1JlbmRlclRhcmdldFJlc291cmNlVWlkXG4gICAgICAgICAgKSBhcyBHUFVUZXh0dXJlVmlldztcbiAgICAgICAgICBjb2xvckF0dGFjaG1lbnRzLnB1c2goe1xuICAgICAgICAgICAgdmlldzogdGV4dHVyZVZpZXcsXG4gICAgICAgICAgICBjbGVhclZhbHVlOiB7XG4gICAgICAgICAgICAgIHI6IHJlbmRlclBhc3MuY2xlYXJDb2xvci54LFxuICAgICAgICAgICAgICBnOiByZW5kZXJQYXNzLmNsZWFyQ29sb3IueSxcbiAgICAgICAgICAgICAgYjogcmVuZGVyUGFzcy5jbGVhckNvbG9yLnosXG4gICAgICAgICAgICAgIGE6IHJlbmRlclBhc3MuY2xlYXJDb2xvci53LFxuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIGxvYWRPcDogJ2NsZWFyJyxcbiAgICAgICAgICAgIHN0b3JlT3A6ICdzdG9yZScsXG4gICAgICAgICAgfSk7XG4gICAgICAgIH1cbiAgICAgIH0gZWxzZSBpZiAod2VieHJTeXN0ZW0/LmlzV2ViWFJNb2RlICYmIHJlbmRlclBhc3MuaXNPdXRwdXRGb3JWcikge1xuICAgICAgICBjb25zdCB2aWV3ID0gZW5naW5lLmVuZ2luZVN0YXRlLnhyUG9zZVdlYkdQVSEudmlld3NbZGlzcGxheUlkeF07XG4gICAgICAgIGNvbnN0IHN1YkltYWdlID0gZW5naW5lLmVuZ2luZVN0YXRlLnhyR3B1QmluZGluZy5nZXRWaWV3U3ViSW1hZ2UoXG4gICAgICAgICAgZW5naW5lLmVuZ2luZVN0YXRlLnhyUHJvamVjdGlvbkxheWVyV2ViR1BVISxcbiAgICAgICAgICB2aWV3XG4gICAgICAgICk7XG4gICAgICAgIGNvbG9yQXR0YWNobWVudHMucHVzaCh7XG4gICAgICAgICAgdmlldzogc3ViSW1hZ2UuY29sb3JUZXh0dXJlLmNyZWF0ZVZpZXcoc3ViSW1hZ2UuZ2V0Vmlld0Rlc2NyaXB0b3IoKSksXG4gICAgICAgICAgY2xlYXJWYWx1ZToge1xuICAgICAgICAgICAgcjogcmVuZGVyUGFzcy5jbGVhckNvbG9yLngsXG4gICAgICAgICAgICBnOiByZW5kZXJQYXNzLmNsZWFyQ29sb3IueSxcbiAgICAgICAgICAgIGI6IHJlbmRlclBhc3MuY2xlYXJDb2xvci56LFxuICAgICAgICAgICAgYTogcmVuZGVyUGFzcy5jbGVhckNvbG9yLncsXG4gICAgICAgICAgfSxcbiAgICAgICAgICBsb2FkT3A6ICdjbGVhcicsXG4gICAgICAgICAgc3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgICAgfSk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBjb2xvckF0dGFjaG1lbnRzLnB1c2goe1xuICAgICAgICAgIHZpZXc6IHRoaXMuX19nZXRDb250ZXh0Q3VycmVudFRleHR1cmVWaWV3KCksXG4gICAgICAgICAgY2xlYXJWYWx1ZToge1xuICAgICAgICAgICAgcjogcmVuZGVyUGFzcy5jbGVhckNvbG9yLngsXG4gICAgICAgICAgICBnOiByZW5kZXJQYXNzLmNsZWFyQ29sb3IueSxcbiAgICAgICAgICAgIGI6IHJlbmRlclBhc3MuY2xlYXJDb2xvci56LFxuICAgICAgICAgICAgYTogcmVuZGVyUGFzcy5jbGVhckNvbG9yLncsXG4gICAgICAgICAgfSxcbiAgICAgICAgICBsb2FkT3A6ICdjbGVhcicsXG4gICAgICAgICAgc3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgfVxuICAgIGlmIChyZW5kZXJQYXNzLnRvQ2xlYXJEZXB0aEJ1ZmZlcikge1xuICAgICAgY29uc3QgZnJhbWVidWZmZXIgPSByZW5kZXJQYXNzLmdldEZyYW1lYnVmZmVyKCk7XG4gICAgICBpZiAoZnJhbWVidWZmZXIgIT0gbnVsbCAmJiBmcmFtZWJ1ZmZlci5kZXB0aEF0dGFjaG1lbnQgIT0gbnVsbCkge1xuICAgICAgICBjb25zdCBkZXB0aFRleHR1cmVWaWV3ID0gdGhpcy5fX2dldFJlc291cmNlKFxuICAgICAgICAgIGZyYW1lYnVmZmVyLmRlcHRoQXR0YWNobWVudC5fdGV4dHVyZVZpZXdBc1JlbmRlclRhcmdldFJlc291cmNlVWlkXG4gICAgICAgICkgYXMgR1BVVGV4dHVyZVZpZXc7XG4gICAgICAgIGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQgPSB7XG4gICAgICAgICAgdmlldzogZGVwdGhUZXh0dXJlVmlldyxcbiAgICAgICAgICBkZXB0aENsZWFyVmFsdWU6IHJlbmRlclBhc3MuY2xlYXJEZXB0aCxcbiAgICAgICAgICBkZXB0aExvYWRPcDogJ2NsZWFyJyxcbiAgICAgICAgICBkZXB0aFN0b3JlT3A6ICdzdG9yZScsXG4gICAgICAgIH07XG4gICAgICB9IGVsc2UgaWYgKHdlYnhyU3lzdGVtPy5pc1dlYlhSTW9kZSAmJiByZW5kZXJQYXNzLmlzT3V0cHV0Rm9yVnIpIHtcbiAgICAgICAgY29uc3QgdmlldyA9IGVuZ2luZS5lbmdpbmVTdGF0ZS54clBvc2VXZWJHUFUhLnZpZXdzW2Rpc3BsYXlJZHhdO1xuICAgICAgICBjb25zdCBzdWJJbWFnZSA9IGVuZ2luZS5lbmdpbmVTdGF0ZS54ckdwdUJpbmRpbmcuZ2V0Vmlld1N1YkltYWdlKFxuICAgICAgICAgIGVuZ2luZS5lbmdpbmVTdGF0ZS54clByb2plY3Rpb25MYXllcldlYkdQVSEsXG4gICAgICAgICAgdmlld1xuICAgICAgICApO1xuICAgICAgICBkZXB0aFN0ZW5jaWxBdHRhY2htZW50ID0ge1xuICAgICAgICAgIHZpZXc6IHN1YkltYWdlLmRlcHRoU3RlbmNpbFRleHR1cmUuY3JlYXRlVmlldyhzdWJJbWFnZS5nZXRWaWV3RGVzY3JpcHRvcigpKSxcbiAgICAgICAgICBkZXB0aENsZWFyVmFsdWU6IHJlbmRlclBhc3MuY2xlYXJEZXB0aCxcbiAgICAgICAgICBkZXB0aExvYWRPcDogJ2NsZWFyJyxcbiAgICAgICAgICBkZXB0aFN0b3JlT3A6ICdzdG9yZScsXG4gICAgICAgIH07XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBkZXB0aFN0ZW5jaWxBdHRhY2htZW50ID0ge1xuICAgICAgICAgIHZpZXc6IHRoaXMuX19yZXNvdXJjZXMuZ2V0U3lzdGVtRGVwdGhUZXh0dXJlVmlldygpISxcbiAgICAgICAgICBkZXB0aENsZWFyVmFsdWU6IHJlbmRlclBhc3MuY2xlYXJEZXB0aCxcbiAgICAgICAgICBkZXB0aExvYWRPcDogJ2NsZWFyJyxcbiAgICAgICAgICBkZXB0aFN0b3JlT3A6ICdzdG9yZScsXG4gICAgICAgIH07XG4gICAgICB9XG4gICAgfVxuXG4gICAgY29uc3QgcmVuZGVyUGFzc0Rlc2NyaXB0b3I6IEdQVVJlbmRlclBhc3NEZXNjcmlwdG9yID0ge1xuICAgICAgY29sb3JBdHRhY2htZW50czogY29sb3JBdHRhY2htZW50cyxcbiAgICAgIGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQ6IGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQsXG4gICAgICBsYWJlbDogcmVuZGVyUGFzcy51bmlxdWVOYW1lLFxuICAgIH07XG4gICAgY29uc3QgcGFzc0VuY29kZXIgPSB0aGlzLl9fYmVnaW5SZW5kZXJQYXNzKHJlbmRlclBhc3NEZXNjcmlwdG9yKTtcbiAgICBwYXNzRW5jb2Rlci5lbmQoKTtcbiAgfVxuXG4gIGdldEVmZmVrc2VlclJlbmRlclBhc3NPcHRpb25zKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIHJlbmRlclBhc3M/OiBSZW5kZXJQYXNzLFxuICAgIGRpc3BsYXlJZHggPSAwXG4gICk6IHsgY29sb3JGb3JtYXQ/OiBHUFVUZXh0dXJlRm9ybWF0OyBkZXB0aEZvcm1hdD86IEdQVVRleHR1cmVGb3JtYXQgfSB7XG4gICAgcmV0dXJuIHRoaXMuX19leHRlcm5hbFJlbmRlclBhc3MuZ2V0RWZmZWtzZWVyUmVuZGVyUGFzc09wdGlvbnMoZW5naW5lLCByZW5kZXJQYXNzLCBkaXNwbGF5SWR4KTtcbiAgfVxuXG4gIGdldE9yQ3JlYXRlUmVuZGVyUGFzc0VuY29kZXJGb3JFZmZla3NlZXJFeHRlcm5hbFJlbmRlcmluZyhcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLFxuICAgIGRpc3BsYXlJZHg6IG51bWJlclxuICApOiBHUFVSZW5kZXJQYXNzRW5jb2RlciB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19leHRlcm5hbFJlbmRlclBhc3MuZ2V0T3JDcmVhdGVSZW5kZXJQYXNzRW5jb2RlckZvckVmZmVrc2VlckV4dGVybmFsUmVuZGVyaW5nKFxuICAgICAgZW5naW5lLFxuICAgICAgcmVuZGVyUGFzcyxcbiAgICAgIGRpc3BsYXlJZHhcbiAgICApO1xuICB9XG5cbiAgZW5kUmVuZGVyUGFzc0VuY29kZXJGb3JFeHRlcm5hbFJlbmRlcmluZygpIHtcbiAgICB0aGlzLl9fZXh0ZXJuYWxSZW5kZXJQYXNzLmVuZFJlbmRlclBhc3NFbmNvZGVyRm9yRXh0ZXJuYWxSZW5kZXJpbmcoKTtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUtBLFNBQVMsZ0NBQWdDO0FBT3pDLElBQU0sK0JBQStCO0FBQ3JDLElBQU0sdUNBQXVDO0FBQzdDLElBQU0sc0NBQXNDO0FBQzVDLElBQU0saUNBQWlDO0FBMEJoQyxJQUFNLDJCQUFOLE1BQU0sMEJBQXlCO0FBQUEsRUFnQ3BDLFlBQVksV0FBNkM7QUEzQnpELFNBQVFBLEtBQWdDO0FBQ3hDLFNBQVFDLEtBQWdDO0FBQ3hDLFNBQVFDLEtBQWlFLENBQUM7QUFFMUU7QUFBQSxTQUFRQyxLQUFtRSxDQUFDO0FBSzVFO0FBQUE7QUFBQTtBQUFBO0FBQUEsU0FBUUMsS0FBaUI7QUFBQSxNQUN2QixRQUFRO0FBQUEsTUFDUixRQUFRO0FBQUEsTUFDUixZQUFZO0FBQUEsTUFDWixZQUFZO0FBQUEsTUFDWixZQUFZO0FBQUEsTUFDWixhQUFhLENBQUM7QUFBQSxNQUNkLGNBQWM7QUFBQSxNQUNkLGNBQWM7QUFBQSxNQUNkLFlBQVksRUFBRSxHQUFHLEdBQUcsR0FBRyxHQUFHLEdBQUcsR0FBRyxHQUFHLEVBQUU7QUFBQSxNQUNyQyxZQUFZO0FBQUEsSUFDZDtBQVFFLFNBQUtDLEtBQWM7QUFDbkIsU0FBS0MsS0FBdUIsSUFBSSx5QkFBeUI7QUFBQSxNQUN2RCxhQUFhLFlBQVUsS0FBS0MsR0FBYyxNQUFNO0FBQUEsTUFDaEQsa0JBQWtCLE1BQU0sS0FBS0YsR0FBWSxpQkFBaUI7QUFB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QWlCLFdBQVc7QUFBQSxVQUM1QixhQUFhO0FBQUEsVUFDYixjQUFjO0FBQUEsUUFDaEI7QUFBQSxNQUNGO0FBQUEsSUFDRjtBQUVBLFVBQU0sdUJBQWdEO0FBQUEsTUFDcEQ7QUFBQSxNQUNBO0FBQUEsTUFDQSxPQUFPLFdBQVc7QUFBQSxJQUNwQjtBQUNBLFVBQU0sY0FBYyxLQUFLbUIsR0FBa0Isb0JBQW9CO0FBQy9ELGdCQUFZLElBQUk7QUFBQSxFQUNsQjtBQUFBLEVBRUEsOEJBQ0UsUUFDQSxZQUNBLGFBQWEsR0FDdUQ7QUFDcEUsV0FBTyxLQUFLbEIsR0FBcUIsOEJBQThCLFFBQVEsWUFBWSxVQUFVO0FBQUEsRUFDL0Y7QUFBQSxFQUVBLDBEQUNFLFFBQ0EsWUFDQSxZQUNrQztBQUNsQyxXQUFPLEtBQUtBLEdBQXFCO0FBQUEsTUFDL0I7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLElBQ0Y7QUFBQSxFQUNGO0FBQUEsRUFFQSwyQ0FBMkM7QUFDekMsU0FBS0EsR0FBcUIseUNBQXlDO0FBQUEsRUFDckU7QUFDRjsiLAogICJuYW1lcyI6IFsiX19yZW5kZXJQYXNzRW5jb2RlckRpc3BsYXlJZHgiLCAiX19yZW5kZXJQYXNzRW5jb2RlclRhcmdldEtpbmQiLCAiX19yZW5kZXJQYXNzRW5jb2RlclRhcmdldFZpZXdzIiwgIl9fY2FuZGlkYXRlUmVuZGVyUGFzc1RhcmdldFZpZXdzIiwgIl9fcGVuZGluZ0NsZWFyIiwgIl9fcmVzb3VyY2VzIiwgIl9fZXh0ZXJuYWxSZW5kZXJQYXNzIiwgIl9fZ2V0UmVzb3VyY2UiLCAiX19nZXRDb250ZXh0Q3VycmVudFRleHR1cmVWaWV3IiwgIl9fYWRkVGltZXN0YW1wV3JpdGVzIiwgIl9fcmVuZGVyUGFzc0VuY29kZXIiLCAiX19lbmRSZW5kZXJQYXNzRW5jb2RlciIsICJfX3dlYkdwdURldmljZVdyYXBwZXIiLCAiX19nZXRHcHVUaW1lciIsICJfX2RlZmVycmVkU3lzdGVtRGVwdGhDbGVhclZhbHVlIiwgIl9fcmVzZXRQZW5kaW5nQ2xlYXIiLCAiX19jb250ZXh0Q3VycmVudFRleHR1cmVWaWV3IiwgIl9fcmVuZGVyUGFzc0VuY29kZXJPd25lciIsICJfX2NvbGxlY3RSZW5kZXJQYXNzVGFyZ2V0Vmlld3MiLCAiX19pc1NhbWVUYXJnZXRWaWV3cyIsICJfX2VuY29kZVBlbmRpbmdDbGVhciIsICJfX2JlZ2luUmVuZGVyUGFzc0VuY29kZXIiLCAiX19pc1RleHR1cmVBc0F0dGFjaG1lbnRWaWV3U3VwcG9ydGVkIiwgIl9fdGV4dHVyZUFzQXR0YWNobWVudFZpZXdTdXBwb3J0IiwgIl9fYmVnaW5SZW5kZXJQYXNzIl0KfQo=
