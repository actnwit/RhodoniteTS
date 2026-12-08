// src/webgpu/frame/WebGpuRenderPassEncoders.ts
import { WebGpuExternalRenderPass } from "./WebGpuExternalRenderPass.js";
var RENDER_PASS_TARGET_KIND_NONE = 0;
var RENDER_PASS_TARGET_KIND_MSAA_RESOLVE = 1;
var RENDER_PASS_TARGET_KIND_FRAMEBUFFER = 2;
var RENDER_PASS_TARGET_KIND_CANVAS = 3;
var WebGpuRenderPassEncoders = class _WebGpuRenderPassEncoders {
  constructor(resources) {
    this.BI = -1;
    this.II = RENDER_PASS_TARGET_KIND_NONE;
    this.JI = [];
    /** Scratch array swapped with `__renderPassEncoderTargetViews` to avoid per-pass allocations. */
    this.EI = [];
    /**
     * The clear of a render pass that draws nothing, not encoded yet. See clearFrameBuffer().
     * The object is reused to keep the per-frame path free of allocations.
     */
    this.zI = {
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
    this.VC = resources;
    this.DI = new WebGpuExternalRenderPass({
      getResource: (handle) => this.QG(handle),
      getRenderBundles: () => this.VC.getRenderBundles(),
      getCommandEncoder: () => this.VC.getCommandEncoder(),
      getContextCurrentTextureView: () => this.GI(),
      addTimestampWrites: (renderPassDescriptor) => this.PI(renderPassDescriptor),
      flushRenderPassWork: () => this.flushRenderPassWork(),
      getRenderPassEncoder: () => this.yI,
      setRenderPassEncoder: (renderPassEncoder) => {
        this.yI = renderPassEncoder;
      },
      endRenderPassEncoder: () => this.HI()
    });
  }
  get PG() {
    return this.VC.getDeviceWrapper();
  }
  QG(handle) {
    return this.VC.getResource(handle);
  }
  sE() {
    return this.VC.getGpuTimer();
  }
  /** The render pass encoder that is currently open, if any. */
  getRenderPassEncoder() {
    return this.yI;
  }
  /**
   * Defers a depth-only clear of the system depth texture with nothing drawn after it in this frame.
   * The texture is only a render attachment, so its contents can only be observed by later render
   * passes: the clear is deferred to the next render pass that attaches it (see __beginRenderPass).
   */
  deferPendingSystemDepthClearForFlush() {
    const pendingClear = this.zI;
    if (pendingClear.active && !pendingClear.isColorClear && pendingClear.targetKind === RENDER_PASS_TARGET_KIND_CANVAS && pendingClear.targetViews[pendingClear.targetViews.length - 1] === this.VC.getSystemDepthTextureView()) {
      this.FI = pendingClear.clearDepth;
      this.LI();
    }
  }
  /** A recreated system depth texture starts empty, so a deferred clear of the old one is dropped. */
  resetDeferredSystemDepthClear() {
    this.FI = void 0;
  }
  /** The canvas texture view of the frame is dropped after the frame is submitted. */
  resetContextTextureView() {
    this.KI = void 0;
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
    if (this.yI != null && this.AI === renderPass && this.BI === displayIdx && !this.zI.active) {
      return;
    }
    const targetViews = this.EI;
    const targetKind = this.QI(engine, renderPass, targetViews);
    let mergePendingClear = false;
    const pendingClear = this.zI;
    if (pendingClear.active) {
      if (targetKind !== RENDER_PASS_TARGET_KIND_NONE && targetKind === pendingClear.targetKind && _WebGpuRenderPassEncoders.MI(targetViews, pendingClear.targetViews)) {
        mergePendingClear = true;
      } else {
        this.NI();
      }
    }
    if (this.yI != null) {
      if (!mergePendingClear && targetKind !== RENDER_PASS_TARGET_KIND_NONE && targetKind === this.II && !renderPass.toClearColorBuffer && !renderPass.toClearDepthBuffer && _WebGpuRenderPassEncoders.MI(targetViews, this.JI)) {
        this.AI = renderPass;
        this.BI = displayIdx;
        return;
      }
      this.HI();
    }
    this.RI(engine, renderPass, displayIdx, mergePendingClear);
    if (mergePendingClear) {
      this.LI();
    }
    if (this.yI != null) {
      this.AI = renderPass;
      this.BI = displayIdx;
      this.II = targetKind;
      this.EI = this.JI;
      this.JI = targetViews;
    }
  }
  static MI(a, b) {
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
  QI(engine, renderPass, out) {
    var _a;
    out.length = 0;
    const framebuffer = renderPass.getFramebuffer();
    const resolveFramebuffer = renderPass.getResolveFramebuffer();
    const webGpuResources = { get: (handle) => this.QG(handle) };
    if (resolveFramebuffer != null && framebuffer != null) {
      for (let i = 0; i < resolveFramebuffer.colorAttachments.length; i++) {
        const colorAttachment = framebuffer.colorAttachments[i];
        const resolveColorAttachment = resolveFramebuffer.colorAttachments[i];
        out.push(webGpuResources.get(colorAttachment._textureViewAsRenderTargetResourceUid));
        out.push(webGpuResources.get(resolveColorAttachment._textureViewAsRenderTargetResourceUid));
      }
      let depthTextureView = this.VC.getSystemDepthTextureView();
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
    out.push(this.GI());
    out.push(this.VC.getSystemDepthTextureView());
    return RENDER_PASS_TARGET_KIND_CANVAS;
  }
  /**
   * Returns the attachment for the current canvas texture of this frame.
   *
   * When the browser accepts a GPUTexture where a GPUTextureView is expected (the texture's default
   * view is used), the texture itself is returned. This saves a `createView()` call per frame.
   */
  GI() {
    let view = this.KI;
    if (view == null) {
      const texture = this.PG.context.getCurrentTexture();
      view = _WebGpuRenderPassEncoders.SI(this.PG.gpuDevice) ? texture : texture.createView();
      this.KI = view;
    }
    return view;
  }
  /**
   * Detects once whether a GPUTexture can be passed as a render pass attachment view.
   * Browsers that do not support it throw a TypeError while converting the descriptor.
   */
  static SI(gpuDevice) {
    let supported = _WebGpuRenderPassEncoders.OI;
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
    _WebGpuRenderPassEncoders.OI = supported;
    return supported;
  }
  /**
   * Begins a render pass on the frame's command encoder. A deferred clear of the system depth
   * texture (see flush()) is applied here to the first render pass that attaches it.
   */
  CI(renderPassDescriptor) {
    const deferredDepthClearValue = this.FI;
    if (deferredDepthClearValue !== void 0) {
      const depthStencilAttachment = renderPassDescriptor.depthStencilAttachment;
      if (depthStencilAttachment != null && depthStencilAttachment.view === this.VC.getSystemDepthTextureView()) {
        if (depthStencilAttachment.depthLoadOp === "load") {
          depthStencilAttachment.depthLoadOp = "clear";
          depthStencilAttachment.depthClearValue = deferredDepthClearValue;
        }
        this.FI = void 0;
      }
    }
    this.PI(renderPassDescriptor);
    return this.VC.getCommandEncoder().beginRenderPass(renderPassDescriptor);
  }
  /** Lets the GPU timer measure the render pass while a frame is being measured. */
  PI(renderPassDescriptor) {
    var _a;
    const gpuTimer = this.sE();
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
  NI() {
    var _a;
    const pendingClear = this.zI;
    if (!pendingClear.active) {
      return;
    }
    this.HI();
    this.RI(pendingClear.engine, pendingClear.renderPass, pendingClear.displayIdx, true, false);
    this.LI();
    (_a = this.yI) == null ? void 0 : _a.end();
    this.yI = void 0;
  }
  LI() {
    const pendingClear = this.zI;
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
    this.NI();
    this.HI();
  }
  /**
   * Ends the open render pass encoder, if any.
   *
   * A pending render bundle encoder is executed into the pass only when it was recorded for the
   * same render pass. Otherwise it belongs to a render pass that is still being recorded (the open
   * encoder is just being kept for merging) and must stay pending.
   */
  HI() {
    const renderPassEncoder = this.yI;
    if (renderPassEncoder == null) {
      return;
    }
    this.VC.getRenderBundles().executePendingBundles();
    this.VC.getRenderBundles().finishIntoPass(renderPassEncoder, this.AI, this.BI);
    renderPassEncoder.end();
    this.yI = void 0;
    this.AI = void 0;
    this.BI = -1;
    this.II = RENDER_PASS_TARGET_KIND_NONE;
  }
  /**
   * Begins a new render pass encoder for the render pass. The caller must have ended any open encoder.
   */
  RI(engine, renderPass, displayIdx, mergePendingClear, useOwnClears = true) {
    const framebuffer = renderPass.getFramebuffer();
    const resolveFramebuffer = renderPass.getResolveFramebuffer();
    const pendingClear = mergePendingClear ? this.zI : void 0;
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
      let depthTextureView = this.VC.getSystemDepthTextureView();
      if (framebuffer.depthAttachment != null) {
        const depthTexture = this.QG(framebuffer.depthAttachment._textureResourceUid);
        if (depthTexture != null) {
          depthTextureView = this.QG(framebuffer.depthAttachment._textureViewResourceUid);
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
        const textureView = this.QG(colorAttachment._textureViewAsRenderTargetResourceUid);
        let resolveTextureView = this.QG(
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
      this.yI = this.CI(renderPassDescriptor);
    } else if (framebuffer != null) {
      let depthTextureView;
      if (framebuffer.depthAttachment != null) {
        const depthTexture = this.QG(framebuffer.depthAttachment._textureResourceUid);
        if (depthTexture != null) {
          depthTextureView = this.QG(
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
        const textureView = this.QG(colorAttachment._textureViewAsRenderTargetResourceUid);
        colorAttachments.push({
          view: textureView,
          clearValue,
          loadOp: colorLoadOp,
          storeOp: "store"
        });
      }
      renderPassDescriptor.colorAttachments = colorAttachments;
      this.yI = this.CI(renderPassDescriptor);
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
      this.yI = this.CI(renderPassDescriptor);
    } else {
      const renderPassDescriptor = {
        colorAttachments: [
          {
            view: this.GI(),
            clearValue,
            loadOp: colorLoadOp,
            storeOp: "store"
          }
        ],
        depthStencilAttachment: {
          view: this.VC.getSystemDepthTextureView(),
          depthClearValue,
          depthLoadOp,
          depthStoreOp: "store"
        },
        label: renderPass.uniqueName
      };
      this.yI = this.CI(renderPassDescriptor);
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
      const targetViews = this.EI;
      const targetKind = this.QI(engine, renderPass, targetViews);
      const pendingClear = this.zI;
      if (pendingClear.active) {
        if (targetKind !== pendingClear.targetKind || !_WebGpuRenderPassEncoders.MI(targetViews, pendingClear.targetViews)) {
          this.NI();
        }
      }
      if (!pendingClear.active) {
        pendingClear.active = true;
        pendingClear.engine = engine;
        pendingClear.renderPass = renderPass;
        pendingClear.displayIdx = displayIdx;
        pendingClear.targetKind = targetKind;
        this.EI = pendingClear.targetViews;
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
          const textureView = this.QG(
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
          view: this.GI(),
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
        const depthTextureView = this.QG(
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
          view: this.VC.getSystemDepthTextureView(),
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
    const passEncoder = this.CI(renderPassDescriptor);
    passEncoder.end();
  }
  getEffekseerRenderPassOptions(engine, renderPass, displayIdx = 0) {
    return this.DI.getEffekseerRenderPassOptions(engine, renderPass, displayIdx);
  }
  getOrCreateRenderPassEncoderForEffekseerExternalRendering(engine, renderPass, displayIdx) {
    return this.DI.getOrCreateRenderPassEncoderForEffekseerExternalRendering(
      engine,
      renderPass,
      displayIdx
    );
  }
  endRenderPassEncoderForExternalRendering() {
    this.DI.endRenderPassEncoderForExternalRendering();
  }
};
export {
  WebGpuRenderPassEncoders
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdwdS9mcmFtZS9XZWJHcHVSZW5kZXJQYXNzRW5jb2RlcnMudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB0eXBlIHsgUmVuZGVyUGFzcyB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvUmVuZGVyUGFzcyc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgdHlwZSB7IFJlbmRlckJ1ZmZlciB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vdGV4dHVyZXMvUmVuZGVyQnVmZmVyJztcbmltcG9ydCB0eXBlIHsgV2ViR1BVUmVzb3VyY2VIYW5kbGUgfSBmcm9tICcuLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgdHlwZSB7IFdlYkdwdURldmljZVdyYXBwZXIgfSBmcm9tICcuLi9jb250ZXh0L1dlYkdwdURldmljZVdyYXBwZXInO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVSZW5kZXJCdW5kbGVzIH0gZnJvbSAnLi4vZHJhdy9XZWJHcHVSZW5kZXJCdW5kbGVzJztcbmltcG9ydCB0eXBlIHsgV2ViR3B1UmVzb3VyY2UgfSBmcm9tICcuLi9yZXNvdXJjZXMvV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5JztcbmltcG9ydCB7IFdlYkdwdUV4dGVybmFsUmVuZGVyUGFzcyB9IGZyb20gJy4vV2ViR3B1RXh0ZXJuYWxSZW5kZXJQYXNzJztcbmltcG9ydCB0eXBlIHsgV2ViR3B1R3B1VGltZXIgfSBmcm9tICcuL1dlYkdwdUdwdVRpbWVyJztcblxuLy8gS2luZHMgb2YgYXR0YWNobWVudCBzZXRzIGEgcmVuZGVyIHBhc3MgZW5jb2RlciBjYW4gdGFyZ2V0LiBSZW5kZXIgcGFzc2VzIGFyZSBtZXJnZWQgaW50byBhblxuLy8gb3BlbiBlbmNvZGVyIG9ubHkgd2hlbiBib3RoIHRoZSBraW5kIGFuZCBldmVyeSBhdHRhY2htZW50IHZpZXcgbWF0Y2guXG5jb25zdCBSRU5ERVJfUEFTU19UQVJHRVRfS0lORF9OT05FID0gMDtcbmNvbnN0IFJFTkRFUl9QQVNTX1RBUkdFVF9LSU5EX01TQUFfUkVTT0xWRSA9IDE7XG5jb25zdCBSRU5ERVJfUEFTU19UQVJHRVRfS0lORF9GUkFNRUJVRkZFUiA9IDI7XG5jb25zdCBSRU5ERVJfUEFTU19UQVJHRVRfS0lORF9DQU5WQVMgPSAzO1xuXG4vKipcbiAqIFdoYXQgYFdlYkdwdVJlbmRlclBhc3NFbmNvZGVyc2AgbmVlZHMgZnJvbSB0aGUgcmVzb3VyY2UgcmVwb3NpdG9yeSB0aGF0IG93bnMgaXQuXG4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgV2ViR3B1UmVuZGVyUGFzc0VuY29kZXJSZXNvdXJjZXMge1xuICAvKiogVGhlIGRldmljZSB3cmFwcGVyLCB3aGljaCBpcyBzZXQgd2hlbiB0aGUgcmVwb3NpdG9yeSBpcyBnaXZlbiBhIGRldmljZS4gKi9cbiAgZ2V0RGV2aWNlV3JhcHBlcigpOiBXZWJHcHVEZXZpY2VXcmFwcGVyIHwgdW5kZWZpbmVkO1xuICAvKiogVGhlIGNvbW1hbmQgZW5jb2RlciBvZiB0aGUgZnJhbWUuICovXG4gIGdldENvbW1hbmRFbmNvZGVyKCk6IEdQVUNvbW1hbmRFbmNvZGVyIHwgdW5kZWZpbmVkO1xuICAvKiogUmV0dXJucyB0aGUgV2ViR1BVIG9iamVjdCBvZiBhIHJlc291cmNlIGhhbmRsZS4gKi9cbiAgZ2V0UmVzb3VyY2UoaGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSk6IFdlYkdwdVJlc291cmNlIHwgdW5kZWZpbmVkO1xuICAvKiogVGhlIGRlcHRoIHRleHR1cmUgdmlldyB0aGUgZW5naW5lIHJlbmRlcnMgdGhlIHNjZW5lIGludG8gYmVmb3JlIHByZXNlbnRpbmcgaXQuICovXG4gIGdldFN5c3RlbURlcHRoVGV4dHVyZVZpZXcoKTogR1BVVGV4dHVyZVZpZXcgfCB1bmRlZmluZWQ7XG4gIC8qKiBUaGUgR1BVIHRpbWVyIHRoYXQgbWVhc3VyZXMgdGhlIHJlbmRlciBwYXNzZXMsIHdoZW4gYSBmcmFtZSBpcyBiZWluZyBtZWFzdXJlZC4gKi9cbiAgZ2V0R3B1VGltZXIoKTogV2ViR3B1R3B1VGltZXIgfCB1bmRlZmluZWQ7XG4gIC8qKiBUaGUgcmVuZGVyIGJ1bmRsZXMgcmVjb3JkZWQgZm9yIHRoZSByZW5kZXIgcGFzc2VzLiAqL1xuICBnZXRSZW5kZXJCdW5kbGVzKCk6IFdlYkdwdVJlbmRlckJ1bmRsZXM7XG59XG5cbi8qKlxuICogQmVnaW5zIGFuZCBlbmRzIHRoZSByZW5kZXIgcGFzc2VzIG9mIHRoZSBXZWJHUFUgYmFja2VuZCwgbWVyZ2VzIHRoZSBwYXNzZXMgdGhhdCB0YXJnZXQgdGhlIHNhbWVcbiAqIGF0dGFjaG1lbnRzIGludG8gb25lIGVuY29kZXIsIGFuZCBkZWZlcnMgdGhlIGNsZWFycyBvZiBwYXNzZXMgdGhhdCBkcmF3IG5vdGhpbmcuXG4gKlxuICogT3duZWQgYnkgYFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeWAsIHdoaWNoIGV4cG9zZXMgdGhlc2Ugb3BlcmF0aW9ucyB0aHJvdWdoIGl0cyBwdWJsaWMgbWV0aG9kcy5cbiAqL1xuZXhwb3J0IGNsYXNzIFdlYkdwdVJlbmRlclBhc3NFbmNvZGVycyB7XG4gIHByaXZhdGUgX19yZXNvdXJjZXM6IFdlYkdwdVJlbmRlclBhc3NFbmNvZGVyUmVzb3VyY2VzO1xuICBwcml2YXRlIF9fZXh0ZXJuYWxSZW5kZXJQYXNzOiBXZWJHcHVFeHRlcm5hbFJlbmRlclBhc3M7XG4gIHByaXZhdGUgX19yZW5kZXJQYXNzRW5jb2Rlcj86IEdQVVJlbmRlclBhc3NFbmNvZGVyO1xuICBwcml2YXRlIF9fcmVuZGVyUGFzc0VuY29kZXJPd25lcj86IFJlbmRlclBhc3M7XG4gIHByaXZhdGUgX19yZW5kZXJQYXNzRW5jb2RlckRpc3BsYXlJZHggPSAtMTtcbiAgcHJpdmF0ZSBfX3JlbmRlclBhc3NFbmNvZGVyVGFyZ2V0S2luZCA9IFJFTkRFUl9QQVNTX1RBUkdFVF9LSU5EX05PTkU7XG4gIHByaXZhdGUgX19yZW5kZXJQYXNzRW5jb2RlclRhcmdldFZpZXdzOiAoR1BVVGV4dHVyZVZpZXcgfCB1bmRlZmluZWQpW10gPSBbXTtcbiAgLyoqIFNjcmF0Y2ggYXJyYXkgc3dhcHBlZCB3aXRoIGBfX3JlbmRlclBhc3NFbmNvZGVyVGFyZ2V0Vmlld3NgIHRvIGF2b2lkIHBlci1wYXNzIGFsbG9jYXRpb25zLiAqL1xuICBwcml2YXRlIF9fY2FuZGlkYXRlUmVuZGVyUGFzc1RhcmdldFZpZXdzOiAoR1BVVGV4dHVyZVZpZXcgfCB1bmRlZmluZWQpW10gPSBbXTtcbiAgLyoqXG4gICAqIFRoZSBjbGVhciBvZiBhIHJlbmRlciBwYXNzIHRoYXQgZHJhd3Mgbm90aGluZywgbm90IGVuY29kZWQgeWV0LiBTZWUgY2xlYXJGcmFtZUJ1ZmZlcigpLlxuICAgKiBUaGUgb2JqZWN0IGlzIHJldXNlZCB0byBrZWVwIHRoZSBwZXItZnJhbWUgcGF0aCBmcmVlIG9mIGFsbG9jYXRpb25zLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3BlbmRpbmdDbGVhciA9IHtcbiAgICBhY3RpdmU6IGZhbHNlLFxuICAgIGVuZ2luZTogdW5kZWZpbmVkIGFzIEVuZ2luZSB8IHVuZGVmaW5lZCxcbiAgICByZW5kZXJQYXNzOiB1bmRlZmluZWQgYXMgUmVuZGVyUGFzcyB8IHVuZGVmaW5lZCxcbiAgICBkaXNwbGF5SWR4OiAwLFxuICAgIHRhcmdldEtpbmQ6IFJFTkRFUl9QQVNTX1RBUkdFVF9LSU5EX05PTkUsXG4gICAgdGFyZ2V0Vmlld3M6IFtdIGFzIChHUFVUZXh0dXJlVmlldyB8IHVuZGVmaW5lZClbXSxcbiAgICBpc0NvbG9yQ2xlYXI6IGZhbHNlLFxuICAgIGlzRGVwdGhDbGVhcjogZmFsc2UsXG4gICAgY2xlYXJDb2xvcjogeyByOiAwLCBnOiAwLCBiOiAwLCBhOiAwIH0sXG4gICAgY2xlYXJEZXB0aDogMSxcbiAgfTtcbiAgLyoqIEEgZGVwdGggY2xlYXIgb2YgdGhlIHN5c3RlbSBkZXB0aCB0ZXh0dXJlIGRlZmVycmVkIHRvIHRoZSBuZXh0IHJlbmRlciBwYXNzIGF0dGFjaGluZyBpdC4gU2VlIGZsdXNoKCkuICovXG4gIHByaXZhdGUgX19kZWZlcnJlZFN5c3RlbURlcHRoQ2xlYXJWYWx1ZTogbnVtYmVyIHwgdW5kZWZpbmVkO1xuICAvKiogVGhlIGNhbnZhcyB0ZXh0dXJlIHZpZXcgb2YgdGhpcyBmcmFtZSwgY3JlYXRlZCBvbmNlIGFuZCBpbnZhbGlkYXRlZCBhZnRlciB0aGUgZnJhbWUgaXMgc3VibWl0dGVkLiAqL1xuICBwcml2YXRlIF9fY29udGV4dEN1cnJlbnRUZXh0dXJlVmlldz86IEdQVVRleHR1cmVWaWV3O1xuICBwcml2YXRlIHN0YXRpYyBfX3RleHR1cmVBc0F0dGFjaG1lbnRWaWV3U3VwcG9ydDogYm9vbGVhbiB8IHVuZGVmaW5lZDtcblxuICBjb25zdHJ1Y3RvcihyZXNvdXJjZXM6IFdlYkdwdVJlbmRlclBhc3NFbmNvZGVyUmVzb3VyY2VzKSB7XG4gICAgdGhpcy5fX3Jlc291cmNlcyA9IHJlc291cmNlcztcbiAgICB0aGlzLl9fZXh0ZXJuYWxSZW5kZXJQYXNzID0gbmV3IFdlYkdwdUV4dGVybmFsUmVuZGVyUGFzcyh7XG4gICAgICBnZXRSZXNvdXJjZTogaGFuZGxlID0+IHRoaXMuX19nZXRSZXNvdXJjZShoYW5kbGUpLFxuICAgICAgZ2V0UmVuZGVyQnVuZGxlczogKCkgPT4gdGhpcy5fX3Jlc291cmNlcy5nZXRSZW5kZXJCdW5kbGVzKCksXG4gICAgICBnZXRDb21tYW5kRW5jb2RlcjogKCkgPT4gdGhpcy5fX3Jlc291cmNlcy5nZXRDb21tYW5kRW5jb2RlcigpLFxuICAgICAgZ2V0Q29udGV4dEN1cnJlbnRUZXh0dXJlVmlldzogKCkgPT4gdGhpcy5fX2dldENvbnRleHRDdXJyZW50VGV4dHVyZVZpZXcoKSxcbiAgICAgIGFkZFRpbWVzdGFtcFdyaXRlczogcmVuZGVyUGFzc0Rlc2NyaXB0b3IgPT4gdGhpcy5fX2FkZFRpbWVzdGFtcFdyaXRlcyhyZW5kZXJQYXNzRGVzY3JpcHRvciksXG4gICAgICBmbHVzaFJlbmRlclBhc3NXb3JrOiAoKSA9PiB0aGlzLmZsdXNoUmVuZGVyUGFzc1dvcmsoKSxcbiAgICAgIGdldFJlbmRlclBhc3NFbmNvZGVyOiAoKSA9PiB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXIsXG4gICAgICBzZXRSZW5kZXJQYXNzRW5jb2RlcjogcmVuZGVyUGFzc0VuY29kZXIgPT4ge1xuICAgICAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXIgPSByZW5kZXJQYXNzRW5jb2RlcjtcbiAgICAgIH0sXG4gICAgICBlbmRSZW5kZXJQYXNzRW5jb2RlcjogKCkgPT4gdGhpcy5fX2VuZFJlbmRlclBhc3NFbmNvZGVyKCksXG4gICAgfSk7XG4gIH1cblxuICBwcml2YXRlIGdldCBfX3dlYkdwdURldmljZVdyYXBwZXIoKTogV2ViR3B1RGV2aWNlV3JhcHBlciB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19yZXNvdXJjZXMuZ2V0RGV2aWNlV3JhcHBlcigpO1xuICB9XG5cbiAgcHJpdmF0ZSBfX2dldFJlc291cmNlKGhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUpOiBXZWJHcHVSZXNvdXJjZSB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19yZXNvdXJjZXMuZ2V0UmVzb3VyY2UoaGFuZGxlKTtcbiAgfVxuXG4gIHByaXZhdGUgX19nZXRHcHVUaW1lcigpOiBXZWJHcHVHcHVUaW1lciB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19yZXNvdXJjZXMuZ2V0R3B1VGltZXIoKTtcbiAgfVxuXG4gIC8qKiBUaGUgcmVuZGVyIHBhc3MgZW5jb2RlciB0aGF0IGlzIGN1cnJlbnRseSBvcGVuLCBpZiBhbnkuICovXG4gIGdldFJlbmRlclBhc3NFbmNvZGVyKCk6IEdQVVJlbmRlclBhc3NFbmNvZGVyIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyO1xuICB9XG5cbiAgLyoqXG4gICAqIERlZmVycyBhIGRlcHRoLW9ubHkgY2xlYXIgb2YgdGhlIHN5c3RlbSBkZXB0aCB0ZXh0dXJlIHdpdGggbm90aGluZyBkcmF3biBhZnRlciBpdCBpbiB0aGlzIGZyYW1lLlxuICAgKiBUaGUgdGV4dHVyZSBpcyBvbmx5IGEgcmVuZGVyIGF0dGFjaG1lbnQsIHNvIGl0cyBjb250ZW50cyBjYW4gb25seSBiZSBvYnNlcnZlZCBieSBsYXRlciByZW5kZXJcbiAgICogcGFzc2VzOiB0aGUgY2xlYXIgaXMgZGVmZXJyZWQgdG8gdGhlIG5leHQgcmVuZGVyIHBhc3MgdGhhdCBhdHRhY2hlcyBpdCAoc2VlIF9fYmVnaW5SZW5kZXJQYXNzKS5cbiAgICovXG4gIGRlZmVyUGVuZGluZ1N5c3RlbURlcHRoQ2xlYXJGb3JGbHVzaCgpIHtcbiAgICBjb25zdCBwZW5kaW5nQ2xlYXIgPSB0aGlzLl9fcGVuZGluZ0NsZWFyO1xuICAgIGlmIChcbiAgICAgIHBlbmRpbmdDbGVhci5hY3RpdmUgJiZcbiAgICAgICFwZW5kaW5nQ2xlYXIuaXNDb2xvckNsZWFyICYmXG4gICAgICBwZW5kaW5nQ2xlYXIudGFyZ2V0S2luZCA9PT0gUkVOREVSX1BBU1NfVEFSR0VUX0tJTkRfQ0FOVkFTICYmXG4gICAgICBwZW5kaW5nQ2xlYXIudGFyZ2V0Vmlld3NbcGVuZGluZ0NsZWFyLnRhcmdldFZpZXdzLmxlbmd0aCAtIDFdID09PSB0aGlzLl9fcmVzb3VyY2VzLmdldFN5c3RlbURlcHRoVGV4dHVyZVZpZXcoKVxuICAgICkge1xuICAgICAgdGhpcy5fX2RlZmVycmVkU3lzdGVtRGVwdGhDbGVhclZhbHVlID0gcGVuZGluZ0NsZWFyLmNsZWFyRGVwdGg7XG4gICAgICB0aGlzLl9fcmVzZXRQZW5kaW5nQ2xlYXIoKTtcbiAgICB9XG4gIH1cblxuICAvKiogQSByZWNyZWF0ZWQgc3lzdGVtIGRlcHRoIHRleHR1cmUgc3RhcnRzIGVtcHR5LCBzbyBhIGRlZmVycmVkIGNsZWFyIG9mIHRoZSBvbGQgb25lIGlzIGRyb3BwZWQuICovXG4gIHJlc2V0RGVmZXJyZWRTeXN0ZW1EZXB0aENsZWFyKCkge1xuICAgIHRoaXMuX19kZWZlcnJlZFN5c3RlbURlcHRoQ2xlYXJWYWx1ZSA9IHVuZGVmaW5lZDtcbiAgfVxuXG4gIC8qKiBUaGUgY2FudmFzIHRleHR1cmUgdmlldyBvZiB0aGUgZnJhbWUgaXMgZHJvcHBlZCBhZnRlciB0aGUgZnJhbWUgaXMgc3VibWl0dGVkLiAqL1xuICByZXNldENvbnRleHRUZXh0dXJlVmlldygpIHtcbiAgICB0aGlzLl9fY29udGV4dEN1cnJlbnRUZXh0dXJlVmlldyA9IHVuZGVmaW5lZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgcmVuZGVyIHBhc3MgZW5jb2RlciBmb3IgaW1tZWRpYXRlIHJlbmRlcmluZyBjb21tYW5kcy5cbiAgICogVGhpcyBlbmNvZGVyIGlzIHVzZWQgZm9yIHJlY29yZGluZyByZW5kZXJpbmcgY29tbWFuZHMgdGhhdCB3aWxsIGJlIGV4ZWN1dGVkIGltbWVkaWF0ZWx5LlxuICAgKlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZVxuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFRoZSByZW5kZXIgcGFzcyBjb25maWd1cmF0aW9uIGluY2x1ZGluZyB0YXJnZXRzIGFuZCBjbGVhciB2YWx1ZXNcbiAgICogQHBhcmFtIGRpc3BsYXlJZHggLSBUaGUgZGlzcGxheSBpbmRleCBmb3Igc3RlcmVvIHJlbmRlcmluZyAoMCBmb3IgbGVmdCBleWUsIDEgZm9yIHJpZ2h0IGV5ZSlcbiAgICovXG4gIGNyZWF0ZVJlbmRlclBhc3NFbmNvZGVyKGVuZ2luZTogRW5naW5lLCByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLCBkaXNwbGF5SWR4OiBudW1iZXIpIHtcbiAgICBpZiAoXG4gICAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXIgIT0gbnVsbCAmJlxuICAgICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyT3duZXIgPT09IHJlbmRlclBhc3MgJiZcbiAgICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlckRpc3BsYXlJZHggPT09IGRpc3BsYXlJZHggJiZcbiAgICAgICF0aGlzLl9fcGVuZGluZ0NsZWFyLmFjdGl2ZVxuICAgICkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCB0YXJnZXRWaWV3cyA9IHRoaXMuX19jYW5kaWRhdGVSZW5kZXJQYXNzVGFyZ2V0Vmlld3M7XG4gICAgY29uc3QgdGFyZ2V0S2luZCA9IHRoaXMuX19jb2xsZWN0UmVuZGVyUGFzc1RhcmdldFZpZXdzKGVuZ2luZSwgcmVuZGVyUGFzcywgdGFyZ2V0Vmlld3MpO1xuXG4gICAgbGV0IG1lcmdlUGVuZGluZ0NsZWFyID0gZmFsc2U7XG4gICAgY29uc3QgcGVuZGluZ0NsZWFyID0gdGhpcy5fX3BlbmRpbmdDbGVhcjtcbiAgICBpZiAocGVuZGluZ0NsZWFyLmFjdGl2ZSkge1xuICAgICAgaWYgKFxuICAgICAgICB0YXJnZXRLaW5kICE9PSBSRU5ERVJfUEFTU19UQVJHRVRfS0lORF9OT05FICYmXG4gICAgICAgIHRhcmdldEtpbmQgPT09IHBlbmRpbmdDbGVhci50YXJnZXRLaW5kICYmXG4gICAgICAgIFdlYkdwdVJlbmRlclBhc3NFbmNvZGVycy5fX2lzU2FtZVRhcmdldFZpZXdzKHRhcmdldFZpZXdzLCBwZW5kaW5nQ2xlYXIudGFyZ2V0Vmlld3MpXG4gICAgICApIHtcbiAgICAgICAgLy8gTm90aGluZyBoYXMgYmVlbiBlbmNvZGVkIGJldHdlZW4gdGhlIHBlbmRpbmcgY2xlYXIgYW5kIHRoaXMgcmVuZGVyIHBhc3MsIHNvIHRoZSBjbGVhclxuICAgICAgICAvLyBjYW4gYmUgZm9sZGVkIGludG8gdGhlIGxvYWQgb3BzIG9mIHRoZSByZW5kZXIgcGFzcyB0aGF0IGlzIGJlZ3VuIGJlbG93LlxuICAgICAgICBtZXJnZVBlbmRpbmdDbGVhciA9IHRydWU7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICB0aGlzLl9fZW5jb2RlUGVuZGluZ0NsZWFyKCk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgaWYgKHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlciAhPSBudWxsKSB7XG4gICAgICBpZiAoXG4gICAgICAgICFtZXJnZVBlbmRpbmdDbGVhciAmJlxuICAgICAgICB0YXJnZXRLaW5kICE9PSBSRU5ERVJfUEFTU19UQVJHRVRfS0lORF9OT05FICYmXG4gICAgICAgIHRhcmdldEtpbmQgPT09IHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlclRhcmdldEtpbmQgJiZcbiAgICAgICAgIXJlbmRlclBhc3MudG9DbGVhckNvbG9yQnVmZmVyICYmXG4gICAgICAgICFyZW5kZXJQYXNzLnRvQ2xlYXJEZXB0aEJ1ZmZlciAmJlxuICAgICAgICBXZWJHcHVSZW5kZXJQYXNzRW5jb2RlcnMuX19pc1NhbWVUYXJnZXRWaWV3cyh0YXJnZXRWaWV3cywgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyVGFyZ2V0Vmlld3MpXG4gICAgICApIHtcbiAgICAgICAgLy8gU2FtZSBhdHRhY2htZW50cyBhbmQgbm90aGluZyB0byBjbGVhcjoga2VlcCBkcmF3aW5nIGludG8gdGhlIG9wZW4gcmVuZGVyIHBhc3MuXG4gICAgICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2Rlck93bmVyID0gcmVuZGVyUGFzcztcbiAgICAgICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyRGlzcGxheUlkeCA9IGRpc3BsYXlJZHg7XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cbiAgICAgIHRoaXMuX19lbmRSZW5kZXJQYXNzRW5jb2RlcigpO1xuICAgIH1cblxuICAgIHRoaXMuX19iZWdpblJlbmRlclBhc3NFbmNvZGVyKGVuZ2luZSwgcmVuZGVyUGFzcywgZGlzcGxheUlkeCwgbWVyZ2VQZW5kaW5nQ2xlYXIpO1xuICAgIGlmIChtZXJnZVBlbmRpbmdDbGVhcikge1xuICAgICAgdGhpcy5fX3Jlc2V0UGVuZGluZ0NsZWFyKCk7XG4gICAgfVxuXG4gICAgaWYgKHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlciAhPSBudWxsKSB7XG4gICAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJPd25lciA9IHJlbmRlclBhc3M7XG4gICAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJEaXNwbGF5SWR4ID0gZGlzcGxheUlkeDtcbiAgICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlclRhcmdldEtpbmQgPSB0YXJnZXRLaW5kO1xuICAgICAgLy8gU3dhcCB0aGUgc2NyYXRjaCBhcnJheXMgaW5zdGVhZCBvZiBjb3B5aW5nIHRoZSB2aWV3cy5cbiAgICAgIHRoaXMuX19jYW5kaWRhdGVSZW5kZXJQYXNzVGFyZ2V0Vmlld3MgPSB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJUYXJnZXRWaWV3cztcbiAgICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlclRhcmdldFZpZXdzID0gdGFyZ2V0Vmlld3M7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19pc1NhbWVUYXJnZXRWaWV3cyhhOiAoR1BVVGV4dHVyZVZpZXcgfCB1bmRlZmluZWQpW10sIGI6IChHUFVUZXh0dXJlVmlldyB8IHVuZGVmaW5lZClbXSkge1xuICAgIGlmIChhLmxlbmd0aCAhPT0gYi5sZW5ndGgpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBhLmxlbmd0aDsgaSsrKSB7XG4gICAgICBpZiAoYVtpXSAhPT0gYltpXSkge1xuICAgICAgICByZXR1cm4gZmFsc2U7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIENvbGxlY3RzIHRoZSBhdHRhY2htZW50IHZpZXdzIGBfX2JlZ2luUmVuZGVyUGFzc0VuY29kZXJgIHdvdWxkIHVzZSBmb3IgdGhlIHJlbmRlciBwYXNzLlxuICAgKiBNdXN0IGJlIGtlcHQgaW4gc3luYyB3aXRoIHRoZSBhdHRhY2htZW50IHNlbGVjdGlvbiBpbiBgX19iZWdpblJlbmRlclBhc3NFbmNvZGVyYC5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGtpbmQgb2YgdGhlIHRhcmdldCwgb3IgYFJFTkRFUl9QQVNTX1RBUkdFVF9LSU5EX05PTkVgIGlmIHRoZSByZW5kZXIgcGFzcyBtdXN0IG5vdCBiZSBtZXJnZWQuXG4gICAqL1xuICBwcml2YXRlIF9fY29sbGVjdFJlbmRlclBhc3NUYXJnZXRWaWV3cyhcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLFxuICAgIG91dDogKEdQVVRleHR1cmVWaWV3IHwgdW5kZWZpbmVkKVtdXG4gICk6IG51bWJlciB7XG4gICAgb3V0Lmxlbmd0aCA9IDA7XG4gICAgY29uc3QgZnJhbWVidWZmZXIgPSByZW5kZXJQYXNzLmdldEZyYW1lYnVmZmVyKCk7XG4gICAgY29uc3QgcmVzb2x2ZUZyYW1lYnVmZmVyID0gcmVuZGVyUGFzcy5nZXRSZXNvbHZlRnJhbWVidWZmZXIoKTtcbiAgICBjb25zdCB3ZWJHcHVSZXNvdXJjZXMgPSB7IGdldDogKGhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUpID0+IHRoaXMuX19nZXRSZXNvdXJjZShoYW5kbGUpIH07XG5cbiAgICBpZiAocmVzb2x2ZUZyYW1lYnVmZmVyICE9IG51bGwgJiYgZnJhbWVidWZmZXIgIT0gbnVsbCkge1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCByZXNvbHZlRnJhbWVidWZmZXIuY29sb3JBdHRhY2htZW50cy5sZW5ndGg7IGkrKykge1xuICAgICAgICBjb25zdCBjb2xvckF0dGFjaG1lbnQgPSBmcmFtZWJ1ZmZlci5jb2xvckF0dGFjaG1lbnRzW2ldIGFzIFJlbmRlckJ1ZmZlcjtcbiAgICAgICAgY29uc3QgcmVzb2x2ZUNvbG9yQXR0YWNobWVudCA9IHJlc29sdmVGcmFtZWJ1ZmZlci5jb2xvckF0dGFjaG1lbnRzW2ldIGFzIFJlbmRlckJ1ZmZlcjtcbiAgICAgICAgb3V0LnB1c2god2ViR3B1UmVzb3VyY2VzLmdldChjb2xvckF0dGFjaG1lbnQuX3RleHR1cmVWaWV3QXNSZW5kZXJUYXJnZXRSZXNvdXJjZVVpZCkgYXMgR1BVVGV4dHVyZVZpZXcpO1xuICAgICAgICBvdXQucHVzaCh3ZWJHcHVSZXNvdXJjZXMuZ2V0KHJlc29sdmVDb2xvckF0dGFjaG1lbnQuX3RleHR1cmVWaWV3QXNSZW5kZXJUYXJnZXRSZXNvdXJjZVVpZCkgYXMgR1BVVGV4dHVyZVZpZXcpO1xuICAgICAgfVxuICAgICAgbGV0IGRlcHRoVGV4dHVyZVZpZXcgPSB0aGlzLl9fcmVzb3VyY2VzLmdldFN5c3RlbURlcHRoVGV4dHVyZVZpZXcoKTtcbiAgICAgIGNvbnN0IGRlcHRoQXR0YWNobWVudCA9IGZyYW1lYnVmZmVyLmRlcHRoQXR0YWNobWVudDtcbiAgICAgIGlmIChkZXB0aEF0dGFjaG1lbnQgIT0gbnVsbCAmJiB3ZWJHcHVSZXNvdXJjZXMuZ2V0KGRlcHRoQXR0YWNobWVudC5fdGV4dHVyZVJlc291cmNlVWlkKSAhPSBudWxsKSB7XG4gICAgICAgIGRlcHRoVGV4dHVyZVZpZXcgPSB3ZWJHcHVSZXNvdXJjZXMuZ2V0KGRlcHRoQXR0YWNobWVudC5fdGV4dHVyZVZpZXdSZXNvdXJjZVVpZCkgYXMgR1BVVGV4dHVyZVZpZXc7XG4gICAgICB9XG4gICAgICBvdXQucHVzaChkZXB0aFRleHR1cmVWaWV3KTtcbiAgICAgIHJldHVybiBSRU5ERVJfUEFTU19UQVJHRVRfS0lORF9NU0FBX1JFU09MVkU7XG4gICAgfVxuXG4gICAgaWYgKGZyYW1lYnVmZmVyICE9IG51bGwpIHtcbiAgICAgIGZvciAoY29uc3QgY29sb3JBdHRhY2htZW50IG9mIGZyYW1lYnVmZmVyLmNvbG9yQXR0YWNobWVudHMpIHtcbiAgICAgICAgb3V0LnB1c2god2ViR3B1UmVzb3VyY2VzLmdldChjb2xvckF0dGFjaG1lbnQuX3RleHR1cmVWaWV3QXNSZW5kZXJUYXJnZXRSZXNvdXJjZVVpZCkgYXMgR1BVVGV4dHVyZVZpZXcpO1xuICAgICAgfVxuICAgICAgbGV0IGRlcHRoVGV4dHVyZVZpZXc6IEdQVVRleHR1cmVWaWV3IHwgdW5kZWZpbmVkO1xuICAgICAgY29uc3QgZGVwdGhBdHRhY2htZW50ID0gZnJhbWVidWZmZXIuZGVwdGhBdHRhY2htZW50O1xuICAgICAgaWYgKGRlcHRoQXR0YWNobWVudCAhPSBudWxsICYmIHdlYkdwdVJlc291cmNlcy5nZXQoZGVwdGhBdHRhY2htZW50Ll90ZXh0dXJlUmVzb3VyY2VVaWQpICE9IG51bGwpIHtcbiAgICAgICAgZGVwdGhUZXh0dXJlVmlldyA9IHdlYkdwdVJlc291cmNlcy5nZXQoZGVwdGhBdHRhY2htZW50Ll90ZXh0dXJlVmlld0FzUmVuZGVyVGFyZ2V0UmVzb3VyY2VVaWQpIGFzIEdQVVRleHR1cmVWaWV3O1xuICAgICAgfVxuICAgICAgb3V0LnB1c2goZGVwdGhUZXh0dXJlVmlldyk7XG4gICAgICByZXR1cm4gUkVOREVSX1BBU1NfVEFSR0VUX0tJTkRfRlJBTUVCVUZGRVI7XG4gICAgfVxuXG4gICAgaWYgKGVuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ/LmlzV2ViWFJNb2RlICYmIHJlbmRlclBhc3MuaXNPdXRwdXRGb3JWcikge1xuICAgICAgLy8gV2ViWFIgc3ViLWltYWdlIHZpZXdzIGFyZSBjcmVhdGVkIHBlciByZW5kZXIgcGFzcywgc28gdGhleSBhcmUgbmV2ZXIgbWVyZ2VkLlxuICAgICAgcmV0dXJuIFJFTkRFUl9QQVNTX1RBUkdFVF9LSU5EX05PTkU7XG4gICAgfVxuXG4gICAgb3V0LnB1c2godGhpcy5fX2dldENvbnRleHRDdXJyZW50VGV4dHVyZVZpZXcoKSk7XG4gICAgb3V0LnB1c2godGhpcy5fX3Jlc291cmNlcy5nZXRTeXN0ZW1EZXB0aFRleHR1cmVWaWV3KCkpO1xuICAgIHJldHVybiBSRU5ERVJfUEFTU19UQVJHRVRfS0lORF9DQU5WQVM7XG4gIH1cblxuICAvKipcbiAgICogUmV0dXJucyB0aGUgYXR0YWNobWVudCBmb3IgdGhlIGN1cnJlbnQgY2FudmFzIHRleHR1cmUgb2YgdGhpcyBmcmFtZS5cbiAgICpcbiAgICogV2hlbiB0aGUgYnJvd3NlciBhY2NlcHRzIGEgR1BVVGV4dHVyZSB3aGVyZSBhIEdQVVRleHR1cmVWaWV3IGlzIGV4cGVjdGVkICh0aGUgdGV4dHVyZSdzIGRlZmF1bHRcbiAgICogdmlldyBpcyB1c2VkKSwgdGhlIHRleHR1cmUgaXRzZWxmIGlzIHJldHVybmVkLiBUaGlzIHNhdmVzIGEgYGNyZWF0ZVZpZXcoKWAgY2FsbCBwZXIgZnJhbWUuXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0Q29udGV4dEN1cnJlbnRUZXh0dXJlVmlldygpOiBHUFVUZXh0dXJlVmlldyB7XG4gICAgbGV0IHZpZXcgPSB0aGlzLl9fY29udGV4dEN1cnJlbnRUZXh0dXJlVmlldztcbiAgICBpZiAodmlldyA9PSBudWxsKSB7XG4gICAgICBjb25zdCB0ZXh0dXJlID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmNvbnRleHQuZ2V0Q3VycmVudFRleHR1cmUoKTtcbiAgICAgIHZpZXcgPSBXZWJHcHVSZW5kZXJQYXNzRW5jb2RlcnMuX19pc1RleHR1cmVBc0F0dGFjaG1lbnRWaWV3U3VwcG9ydGVkKHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5ncHVEZXZpY2UpXG4gICAgICAgID8gKHRleHR1cmUgYXMgdW5rbm93biBhcyBHUFVUZXh0dXJlVmlldylcbiAgICAgICAgOiB0ZXh0dXJlLmNyZWF0ZVZpZXcoKTtcbiAgICAgIHRoaXMuX19jb250ZXh0Q3VycmVudFRleHR1cmVWaWV3ID0gdmlldztcbiAgICB9XG4gICAgcmV0dXJuIHZpZXc7XG4gIH1cblxuICAvKipcbiAgICogRGV0ZWN0cyBvbmNlIHdoZXRoZXIgYSBHUFVUZXh0dXJlIGNhbiBiZSBwYXNzZWQgYXMgYSByZW5kZXIgcGFzcyBhdHRhY2htZW50IHZpZXcuXG4gICAqIEJyb3dzZXJzIHRoYXQgZG8gbm90IHN1cHBvcnQgaXQgdGhyb3cgYSBUeXBlRXJyb3Igd2hpbGUgY29udmVydGluZyB0aGUgZGVzY3JpcHRvci5cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9faXNUZXh0dXJlQXNBdHRhY2htZW50Vmlld1N1cHBvcnRlZChncHVEZXZpY2U6IEdQVURldmljZSk6IGJvb2xlYW4ge1xuICAgIGxldCBzdXBwb3J0ZWQgPSBXZWJHcHVSZW5kZXJQYXNzRW5jb2RlcnMuX190ZXh0dXJlQXNBdHRhY2htZW50Vmlld1N1cHBvcnQ7XG4gICAgaWYgKHN1cHBvcnRlZCAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICByZXR1cm4gc3VwcG9ydGVkO1xuICAgIH1cbiAgICBsZXQgdGV4dHVyZTogR1BVVGV4dHVyZSB8IHVuZGVmaW5lZDtcbiAgICB0cnkge1xuICAgICAgdGV4dHVyZSA9IGdwdURldmljZS5jcmVhdGVUZXh0dXJlKHtcbiAgICAgICAgc2l6ZTogWzEsIDFdLFxuICAgICAgICBmb3JtYXQ6ICdyZ2JhOHVub3JtJyxcbiAgICAgICAgdXNhZ2U6IEdQVVRleHR1cmVVc2FnZS5SRU5ERVJfQVRUQUNITUVOVCxcbiAgICAgIH0pO1xuICAgICAgLy8gVGhlIGVuY29kZXIgaXMgbmV2ZXIgZmluaXNoZWQgb3Igc3VibWl0dGVkLCBzbyB0aGlzIGhhcyBubyBzaWRlIGVmZmVjdCBvbiB0aGUgR1BVLlxuICAgICAgY29uc3QgcGFzcyA9IGdwdURldmljZS5jcmVhdGVDb21tYW5kRW5jb2RlcigpLmJlZ2luUmVuZGVyUGFzcyh7XG4gICAgICAgIGNvbG9yQXR0YWNobWVudHM6IFt7IHZpZXc6IHRleHR1cmUgYXMgdW5rbm93biBhcyBHUFVUZXh0dXJlVmlldywgbG9hZE9wOiAnY2xlYXInLCBzdG9yZU9wOiAnc3RvcmUnIH1dLFxuICAgICAgfSk7XG4gICAgICBwYXNzLmVuZCgpO1xuICAgICAgc3VwcG9ydGVkID0gdHJ1ZTtcbiAgICB9IGNhdGNoIHtcbiAgICAgIHN1cHBvcnRlZCA9IGZhbHNlO1xuICAgIH0gZmluYWxseSB7XG4gICAgICB0ZXh0dXJlPy5kZXN0cm95KCk7XG4gICAgfVxuICAgIFdlYkdwdVJlbmRlclBhc3NFbmNvZGVycy5fX3RleHR1cmVBc0F0dGFjaG1lbnRWaWV3U3VwcG9ydCA9IHN1cHBvcnRlZDtcbiAgICByZXR1cm4gc3VwcG9ydGVkO1xuICB9XG5cbiAgLyoqXG4gICAqIEJlZ2lucyBhIHJlbmRlciBwYXNzIG9uIHRoZSBmcmFtZSdzIGNvbW1hbmQgZW5jb2Rlci4gQSBkZWZlcnJlZCBjbGVhciBvZiB0aGUgc3lzdGVtIGRlcHRoXG4gICAqIHRleHR1cmUgKHNlZSBmbHVzaCgpKSBpcyBhcHBsaWVkIGhlcmUgdG8gdGhlIGZpcnN0IHJlbmRlciBwYXNzIHRoYXQgYXR0YWNoZXMgaXQuXG4gICAqL1xuICBwcml2YXRlIF9fYmVnaW5SZW5kZXJQYXNzKHJlbmRlclBhc3NEZXNjcmlwdG9yOiBHUFVSZW5kZXJQYXNzRGVzY3JpcHRvcik6IEdQVVJlbmRlclBhc3NFbmNvZGVyIHtcbiAgICBjb25zdCBkZWZlcnJlZERlcHRoQ2xlYXJWYWx1ZSA9IHRoaXMuX19kZWZlcnJlZFN5c3RlbURlcHRoQ2xlYXJWYWx1ZTtcbiAgICBpZiAoZGVmZXJyZWREZXB0aENsZWFyVmFsdWUgIT09IHVuZGVmaW5lZCkge1xuICAgICAgY29uc3QgZGVwdGhTdGVuY2lsQXR0YWNobWVudCA9IHJlbmRlclBhc3NEZXNjcmlwdG9yLmRlcHRoU3RlbmNpbEF0dGFjaG1lbnQ7XG4gICAgICBpZiAoXG4gICAgICAgIGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQgIT0gbnVsbCAmJlxuICAgICAgICBkZXB0aFN0ZW5jaWxBdHRhY2htZW50LnZpZXcgPT09IHRoaXMuX19yZXNvdXJjZXMuZ2V0U3lzdGVtRGVwdGhUZXh0dXJlVmlldygpXG4gICAgICApIHtcbiAgICAgICAgaWYgKGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQuZGVwdGhMb2FkT3AgPT09ICdsb2FkJykge1xuICAgICAgICAgIGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQuZGVwdGhMb2FkT3AgPSAnY2xlYXInO1xuICAgICAgICAgIGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQuZGVwdGhDbGVhclZhbHVlID0gZGVmZXJyZWREZXB0aENsZWFyVmFsdWU7XG4gICAgICAgIH1cbiAgICAgICAgdGhpcy5fX2RlZmVycmVkU3lzdGVtRGVwdGhDbGVhclZhbHVlID0gdW5kZWZpbmVkO1xuICAgICAgfVxuICAgIH1cbiAgICB0aGlzLl9fYWRkVGltZXN0YW1wV3JpdGVzKHJlbmRlclBhc3NEZXNjcmlwdG9yKTtcbiAgICByZXR1cm4gdGhpcy5fX3Jlc291cmNlcy5nZXRDb21tYW5kRW5jb2RlcigpIS5iZWdpblJlbmRlclBhc3MocmVuZGVyUGFzc0Rlc2NyaXB0b3IpO1xuICB9XG5cbiAgLyoqIExldHMgdGhlIEdQVSB0aW1lciBtZWFzdXJlIHRoZSByZW5kZXIgcGFzcyB3aGlsZSBhIGZyYW1lIGlzIGJlaW5nIG1lYXN1cmVkLiAqL1xuICBwcml2YXRlIF9fYWRkVGltZXN0YW1wV3JpdGVzKHJlbmRlclBhc3NEZXNjcmlwdG9yOiBHUFVSZW5kZXJQYXNzRGVzY3JpcHRvcikge1xuICAgIGNvbnN0IGdwdVRpbWVyID0gdGhpcy5fX2dldEdwdVRpbWVyKCk7XG4gICAgaWYgKGdwdVRpbWVyID09IG51bGwgfHwgcmVuZGVyUGFzc0Rlc2NyaXB0b3IudGltZXN0YW1wV3JpdGVzICE9IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgdGltZXN0YW1wV3JpdGVzID0gZ3B1VGltZXIuZ2V0VGltZXN0YW1wV3JpdGVzKHJlbmRlclBhc3NEZXNjcmlwdG9yLmxhYmVsID8/ICdyZW5kZXJQYXNzJyk7XG4gICAgaWYgKHRpbWVzdGFtcFdyaXRlcyAhPSBudWxsKSB7XG4gICAgICByZW5kZXJQYXNzRGVzY3JpcHRvci50aW1lc3RhbXBXcml0ZXMgPSB0aW1lc3RhbXBXcml0ZXM7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEVuY29kZXMgdGhlIHBlbmRpbmcgY2xlYXIgKHNlZSBjbGVhckZyYW1lQnVmZmVyKSBhcyBhIHJlbmRlciBwYXNzIG9mIGl0cyBvd24uXG4gICAqIEFueXRoaW5nIHJlY29yZGVkIGluIHRoZSBvcGVuIHJlbmRlciBwYXNzIGhhcHBlbmVkIGJlZm9yZSB0aGUgY2xlYXIsIHNvIGl0IGlzIGVuZGVkIGZpcnN0LlxuICAgKi9cbiAgcHJpdmF0ZSBfX2VuY29kZVBlbmRpbmdDbGVhcigpIHtcbiAgICBjb25zdCBwZW5kaW5nQ2xlYXIgPSB0aGlzLl9fcGVuZGluZ0NsZWFyO1xuICAgIGlmICghcGVuZGluZ0NsZWFyLmFjdGl2ZSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICB0aGlzLl9fZW5kUmVuZGVyUGFzc0VuY29kZXIoKTtcbiAgICAvLyBUaGUgcGVuZGluZyBjbGVhciBjYXJyaWVzIHRoZSAocG9zc2libHkgbWVyZ2VkKSBjbGVhciBvcHMuIFRoZSByZW5kZXIgcGFzcyBpcyBvbmx5IHVzZWQgZm9yXG4gICAgLy8gaXRzIGF0dGFjaG1lbnRzLCBpdHMgb3duIGNsZWFycyBhcmUgYWxyZWFkeSBwYXJ0IG9mIHRoZSBwZW5kaW5nIGNsZWFyLlxuICAgIHRoaXMuX19iZWdpblJlbmRlclBhc3NFbmNvZGVyKHBlbmRpbmdDbGVhci5lbmdpbmUhLCBwZW5kaW5nQ2xlYXIucmVuZGVyUGFzcyEsIHBlbmRpbmdDbGVhci5kaXNwbGF5SWR4LCB0cnVlLCBmYWxzZSk7XG4gICAgdGhpcy5fX3Jlc2V0UGVuZGluZ0NsZWFyKCk7XG4gICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyPy5lbmQoKTtcbiAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXIgPSB1bmRlZmluZWQ7XG4gIH1cblxuICBwcml2YXRlIF9fcmVzZXRQZW5kaW5nQ2xlYXIoKSB7XG4gICAgY29uc3QgcGVuZGluZ0NsZWFyID0gdGhpcy5fX3BlbmRpbmdDbGVhcjtcbiAgICBwZW5kaW5nQ2xlYXIuYWN0aXZlID0gZmFsc2U7XG4gICAgcGVuZGluZ0NsZWFyLmVuZ2luZSA9IHVuZGVmaW5lZDtcbiAgICBwZW5kaW5nQ2xlYXIucmVuZGVyUGFzcyA9IHVuZGVmaW5lZDtcbiAgICBwZW5kaW5nQ2xlYXIudGFyZ2V0Vmlld3MubGVuZ3RoID0gMDtcbiAgICBwZW5kaW5nQ2xlYXIuaXNDb2xvckNsZWFyID0gZmFsc2U7XG4gICAgcGVuZGluZ0NsZWFyLmlzRGVwdGhDbGVhciA9IGZhbHNlO1xuICB9XG5cbiAgLyoqXG4gICAqIEVuZHMgdGhlIG9wZW4gcmVuZGVyIHBhc3MgKGlmIGFueSkgYW5kIGVuY29kZXMgYSBwZW5kaW5nIGNsZWFyLCBzbyB0aGF0IGNvbW1hbmRzIGNhbiBiZSByZWNvcmRlZFxuICAgKiBkaXJlY3RseSBvbiB0aGUgY29tbWFuZCBlbmNvZGVyIChjb3BpZXMsIG1pcG1hcCBnZW5lcmF0aW9uLCBleHRlcm5hbCByZW5kZXJpbmcsIHN1Ym1pc3Npb24pLlxuICAgKi9cbiAgZmx1c2hSZW5kZXJQYXNzV29yaygpIHtcbiAgICB0aGlzLl9fZW5jb2RlUGVuZGluZ0NsZWFyKCk7XG4gICAgdGhpcy5fX2VuZFJlbmRlclBhc3NFbmNvZGVyKCk7XG4gIH1cblxuICAvKipcbiAgICogRW5kcyB0aGUgb3BlbiByZW5kZXIgcGFzcyBlbmNvZGVyLCBpZiBhbnkuXG4gICAqXG4gICAqIEEgcGVuZGluZyByZW5kZXIgYnVuZGxlIGVuY29kZXIgaXMgZXhlY3V0ZWQgaW50byB0aGUgcGFzcyBvbmx5IHdoZW4gaXQgd2FzIHJlY29yZGVkIGZvciB0aGVcbiAgICogc2FtZSByZW5kZXIgcGFzcy4gT3RoZXJ3aXNlIGl0IGJlbG9uZ3MgdG8gYSByZW5kZXIgcGFzcyB0aGF0IGlzIHN0aWxsIGJlaW5nIHJlY29yZGVkICh0aGUgb3BlblxuICAgKiBlbmNvZGVyIGlzIGp1c3QgYmVpbmcga2VwdCBmb3IgbWVyZ2luZykgYW5kIG11c3Qgc3RheSBwZW5kaW5nLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2VuZFJlbmRlclBhc3NFbmNvZGVyKCkge1xuICAgIGNvbnN0IHJlbmRlclBhc3NFbmNvZGVyID0gdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyO1xuICAgIGlmIChyZW5kZXJQYXNzRW5jb2RlciA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHRoaXMuX19yZXNvdXJjZXMuZ2V0UmVuZGVyQnVuZGxlcygpLmV4ZWN1dGVQZW5kaW5nQnVuZGxlcygpO1xuICAgIHRoaXMuX19yZXNvdXJjZXNcbiAgICAgIC5nZXRSZW5kZXJCdW5kbGVzKClcbiAgICAgIC5maW5pc2hJbnRvUGFzcyhyZW5kZXJQYXNzRW5jb2RlciwgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyT3duZXIsIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlckRpc3BsYXlJZHgpO1xuICAgIHJlbmRlclBhc3NFbmNvZGVyLmVuZCgpO1xuICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlciA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJPd25lciA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJEaXNwbGF5SWR4ID0gLTE7XG4gICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyVGFyZ2V0S2luZCA9IFJFTkRFUl9QQVNTX1RBUkdFVF9LSU5EX05PTkU7XG4gIH1cblxuICAvKipcbiAgICogQmVnaW5zIGEgbmV3IHJlbmRlciBwYXNzIGVuY29kZXIgZm9yIHRoZSByZW5kZXIgcGFzcy4gVGhlIGNhbGxlciBtdXN0IGhhdmUgZW5kZWQgYW55IG9wZW4gZW5jb2Rlci5cbiAgICovXG4gIHByaXZhdGUgX19iZWdpblJlbmRlclBhc3NFbmNvZGVyKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsXG4gICAgZGlzcGxheUlkeDogbnVtYmVyLFxuICAgIG1lcmdlUGVuZGluZ0NsZWFyOiBib29sZWFuLFxuICAgIHVzZU93bkNsZWFycyA9IHRydWVcbiAgKSB7XG4gICAgY29uc3QgZnJhbWVidWZmZXIgPSByZW5kZXJQYXNzLmdldEZyYW1lYnVmZmVyKCk7XG4gICAgY29uc3QgcmVzb2x2ZUZyYW1lYnVmZmVyID0gcmVuZGVyUGFzcy5nZXRSZXNvbHZlRnJhbWVidWZmZXIoKTtcblxuICAgIC8vIEEgcGVuZGluZyBjbGVhciBmb3IgdGhlIHNhbWUgYXR0YWNobWVudHMgKHNlZSBjbGVhckZyYW1lQnVmZmVyKSBpcyBmb2xkZWQgaW50byB0aGUgbG9hZCBvcHMuXG4gICAgLy8gVGhlIHJlbmRlciBwYXNzJyBvd24gY2xlYXJzIHdpbiBiZWNhdXNlIHRoZXkgd291bGQgaGF2ZSBiZWVuIGV4ZWN1dGVkIGFmdGVyIHRoZSBwZW5kaW5nIG9uZS5cbiAgICBjb25zdCBwZW5kaW5nQ2xlYXIgPSBtZXJnZVBlbmRpbmdDbGVhciA/IHRoaXMuX19wZW5kaW5nQ2xlYXIgOiB1bmRlZmluZWQ7XG4gICAgbGV0IGNsZWFyVmFsdWU6IEdQVUNvbG9yRGljdCB8IHVuZGVmaW5lZDtcbiAgICBpZiAodXNlT3duQ2xlYXJzICYmIHJlbmRlclBhc3MudG9DbGVhckNvbG9yQnVmZmVyKSB7XG4gICAgICBjbGVhclZhbHVlID0ge1xuICAgICAgICByOiByZW5kZXJQYXNzLmNsZWFyQ29sb3IueCxcbiAgICAgICAgZzogcmVuZGVyUGFzcy5jbGVhckNvbG9yLnksXG4gICAgICAgIGI6IHJlbmRlclBhc3MuY2xlYXJDb2xvci56LFxuICAgICAgICBhOiByZW5kZXJQYXNzLmNsZWFyQ29sb3IudyxcbiAgICAgIH07XG4gICAgfSBlbHNlIGlmIChwZW5kaW5nQ2xlYXI/LmlzQ29sb3JDbGVhcikge1xuICAgICAgY29uc3QgYyA9IHBlbmRpbmdDbGVhci5jbGVhckNvbG9yO1xuICAgICAgY2xlYXJWYWx1ZSA9IHsgcjogYy5yLCBnOiBjLmcsIGI6IGMuYiwgYTogYy5hIH07XG4gICAgfVxuICAgIGxldCBkZXB0aENsZWFyVmFsdWU6IG51bWJlciB8IHVuZGVmaW5lZDtcbiAgICBpZiAodXNlT3duQ2xlYXJzICYmIHJlbmRlclBhc3MudG9DbGVhckRlcHRoQnVmZmVyKSB7XG4gICAgICBkZXB0aENsZWFyVmFsdWUgPSByZW5kZXJQYXNzLmNsZWFyRGVwdGg7XG4gICAgfSBlbHNlIGlmIChwZW5kaW5nQ2xlYXI/LmlzRGVwdGhDbGVhcikge1xuICAgICAgZGVwdGhDbGVhclZhbHVlID0gcGVuZGluZ0NsZWFyLmNsZWFyRGVwdGg7XG4gICAgfVxuICAgIGNvbnN0IGNvbG9yTG9hZE9wOiBHUFVMb2FkT3AgPSBjbGVhclZhbHVlICE9IG51bGwgPyAnY2xlYXInIDogJ2xvYWQnO1xuICAgIGNvbnN0IGRlcHRoTG9hZE9wOiBHUFVMb2FkT3AgPSBkZXB0aENsZWFyVmFsdWUgIT0gbnVsbCA/ICdjbGVhcicgOiAnbG9hZCc7XG5cbiAgICBjb25zdCB3ZWJ4clN5c3RlbSA9IGVuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ7XG5cbiAgICBpZiAocmVzb2x2ZUZyYW1lYnVmZmVyICE9IG51bGwgJiYgZnJhbWVidWZmZXIgIT0gbnVsbCkge1xuICAgICAgbGV0IGRlcHRoVGV4dHVyZVZpZXcgPSB0aGlzLl9fcmVzb3VyY2VzLmdldFN5c3RlbURlcHRoVGV4dHVyZVZpZXcoKSE7XG4gICAgICBpZiAoZnJhbWVidWZmZXIuZGVwdGhBdHRhY2htZW50ICE9IG51bGwpIHtcbiAgICAgICAgY29uc3QgZGVwdGhUZXh0dXJlID0gdGhpcy5fX2dldFJlc291cmNlKGZyYW1lYnVmZmVyLmRlcHRoQXR0YWNobWVudC5fdGV4dHVyZVJlc291cmNlVWlkKSBhcyBHUFVUZXh0dXJlO1xuICAgICAgICBpZiAoZGVwdGhUZXh0dXJlICE9IG51bGwpIHtcbiAgICAgICAgICBkZXB0aFRleHR1cmVWaWV3ID0gdGhpcy5fX2dldFJlc291cmNlKGZyYW1lYnVmZmVyLmRlcHRoQXR0YWNobWVudC5fdGV4dHVyZVZpZXdSZXNvdXJjZVVpZCkgYXMgR1BVVGV4dHVyZVZpZXc7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGNvbnN0IHJlbmRlclBhc3NEZXNjcmlwdG9yOiBHUFVSZW5kZXJQYXNzRGVzY3JpcHRvciA9IHtcbiAgICAgICAgY29sb3JBdHRhY2htZW50czogW10sXG4gICAgICAgIGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQ6IHtcbiAgICAgICAgICB2aWV3OiBkZXB0aFRleHR1cmVWaWV3LFxuICAgICAgICAgIGRlcHRoQ2xlYXJWYWx1ZTogZGVwdGhDbGVhclZhbHVlLFxuICAgICAgICAgIGRlcHRoTG9hZE9wOiBkZXB0aExvYWRPcCxcbiAgICAgICAgICBkZXB0aFN0b3JlT3A6ICdzdG9yZScsXG4gICAgICAgIH0sXG4gICAgICAgIGxhYmVsOiByZW5kZXJQYXNzLnVuaXF1ZU5hbWUsXG4gICAgICB9O1xuICAgICAgY29uc3QgY29sb3JBdHRhY2htZW50czogR1BVUmVuZGVyUGFzc0NvbG9yQXR0YWNobWVudFtdID0gW107XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IHJlc29sdmVGcmFtZWJ1ZmZlci5jb2xvckF0dGFjaG1lbnRzLmxlbmd0aDsgaSsrKSB7XG4gICAgICAgIGNvbnN0IGNvbG9yQXR0YWNobWVudCA9IGZyYW1lYnVmZmVyLmNvbG9yQXR0YWNobWVudHNbaV0gYXMgUmVuZGVyQnVmZmVyO1xuICAgICAgICBjb25zdCByZXNvbHZlQ29sb3JBdHRhY2htZW50ID0gcmVzb2x2ZUZyYW1lYnVmZmVyLmNvbG9yQXR0YWNobWVudHNbaV0gYXMgUmVuZGVyQnVmZmVyO1xuICAgICAgICBjb25zdCB0ZXh0dXJlVmlldyA9IHRoaXMuX19nZXRSZXNvdXJjZShjb2xvckF0dGFjaG1lbnQuX3RleHR1cmVWaWV3QXNSZW5kZXJUYXJnZXRSZXNvdXJjZVVpZCkgYXMgR1BVVGV4dHVyZVZpZXc7XG4gICAgICAgIGxldCByZXNvbHZlVGV4dHVyZVZpZXcgPSB0aGlzLl9fZ2V0UmVzb3VyY2UoXG4gICAgICAgICAgcmVzb2x2ZUNvbG9yQXR0YWNobWVudC5fdGV4dHVyZVZpZXdBc1JlbmRlclRhcmdldFJlc291cmNlVWlkXG4gICAgICAgICkgYXMgR1BVVGV4dHVyZVZpZXc7XG4gICAgICAgIGNvbG9yQXR0YWNobWVudHMucHVzaCh7XG4gICAgICAgICAgdmlldzogdGV4dHVyZVZpZXcsXG4gICAgICAgICAgcmVzb2x2ZVRhcmdldDogcmVzb2x2ZVRleHR1cmVWaWV3LFxuICAgICAgICAgIGNsZWFyVmFsdWU6IGNsZWFyVmFsdWUsXG4gICAgICAgICAgbG9hZE9wOiBjb2xvckxvYWRPcCxcbiAgICAgICAgICBzdG9yZU9wOiAnc3RvcmUnLFxuICAgICAgICB9KTtcbiAgICAgIH1cbiAgICAgIHJlbmRlclBhc3NEZXNjcmlwdG9yLmNvbG9yQXR0YWNobWVudHMgPSBjb2xvckF0dGFjaG1lbnRzIGFzIEdQVVJlbmRlclBhc3NDb2xvckF0dGFjaG1lbnRbXTtcbiAgICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlciA9IHRoaXMuX19iZWdpblJlbmRlclBhc3MocmVuZGVyUGFzc0Rlc2NyaXB0b3IpO1xuICAgIH0gZWxzZSBpZiAoZnJhbWVidWZmZXIgIT0gbnVsbCkge1xuICAgICAgbGV0IGRlcHRoVGV4dHVyZVZpZXc6IEdQVVRleHR1cmVWaWV3IHwgdW5kZWZpbmVkO1xuICAgICAgaWYgKGZyYW1lYnVmZmVyLmRlcHRoQXR0YWNobWVudCAhPSBudWxsKSB7XG4gICAgICAgIGNvbnN0IGRlcHRoVGV4dHVyZSA9IHRoaXMuX19nZXRSZXNvdXJjZShmcmFtZWJ1ZmZlci5kZXB0aEF0dGFjaG1lbnQuX3RleHR1cmVSZXNvdXJjZVVpZCkgYXMgR1BVVGV4dHVyZTtcbiAgICAgICAgaWYgKGRlcHRoVGV4dHVyZSAhPSBudWxsKSB7XG4gICAgICAgICAgZGVwdGhUZXh0dXJlVmlldyA9IHRoaXMuX19nZXRSZXNvdXJjZShcbiAgICAgICAgICAgIGZyYW1lYnVmZmVyLmRlcHRoQXR0YWNobWVudC5fdGV4dHVyZVZpZXdBc1JlbmRlclRhcmdldFJlc291cmNlVWlkXG4gICAgICAgICAgKSBhcyBHUFVUZXh0dXJlVmlldztcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgbGV0IGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQ6IEdQVVJlbmRlclBhc3NEZXB0aFN0ZW5jaWxBdHRhY2htZW50IHwgdW5kZWZpbmVkO1xuICAgICAgaWYgKGRlcHRoVGV4dHVyZVZpZXcgIT0gbnVsbCkge1xuICAgICAgICBkZXB0aFN0ZW5jaWxBdHRhY2htZW50ID0ge1xuICAgICAgICAgIHZpZXc6IGRlcHRoVGV4dHVyZVZpZXcsXG4gICAgICAgICAgZGVwdGhDbGVhclZhbHVlOiBkZXB0aENsZWFyVmFsdWUsXG4gICAgICAgICAgZGVwdGhMb2FkT3A6IGRlcHRoTG9hZE9wLFxuICAgICAgICAgIGRlcHRoU3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgICAgfTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IHJlbmRlclBhc3NEZXNjcmlwdG9yOiBHUFVSZW5kZXJQYXNzRGVzY3JpcHRvciA9IHtcbiAgICAgICAgY29sb3JBdHRhY2htZW50czogW10sXG4gICAgICAgIGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQ6IGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQsXG4gICAgICAgIGxhYmVsOiByZW5kZXJQYXNzLnVuaXF1ZU5hbWUsXG4gICAgICB9O1xuICAgICAgY29uc3QgY29sb3JBdHRhY2htZW50czogR1BVUmVuZGVyUGFzc0NvbG9yQXR0YWNobWVudFtdID0gW107XG4gICAgICBmb3IgKGxldCBjb2xvckF0dGFjaG1lbnQgb2YgZnJhbWVidWZmZXIuY29sb3JBdHRhY2htZW50cykge1xuICAgICAgICBjb25zdCB0ZXh0dXJlVmlldyA9IHRoaXMuX19nZXRSZXNvdXJjZShjb2xvckF0dGFjaG1lbnQuX3RleHR1cmVWaWV3QXNSZW5kZXJUYXJnZXRSZXNvdXJjZVVpZCkgYXMgR1BVVGV4dHVyZVZpZXc7XG4gICAgICAgIGNvbG9yQXR0YWNobWVudHMucHVzaCh7XG4gICAgICAgICAgdmlldzogdGV4dHVyZVZpZXcsXG4gICAgICAgICAgY2xlYXJWYWx1ZTogY2xlYXJWYWx1ZSxcbiAgICAgICAgICBsb2FkT3A6IGNvbG9yTG9hZE9wLFxuICAgICAgICAgIHN0b3JlT3A6ICdzdG9yZScsXG4gICAgICAgIH0pO1xuICAgICAgfVxuICAgICAgcmVuZGVyUGFzc0Rlc2NyaXB0b3IuY29sb3JBdHRhY2htZW50cyA9IGNvbG9yQXR0YWNobWVudHMgYXMgR1BVUmVuZGVyUGFzc0NvbG9yQXR0YWNobWVudFtdO1xuICAgICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyID0gdGhpcy5fX2JlZ2luUmVuZGVyUGFzcyhyZW5kZXJQYXNzRGVzY3JpcHRvcik7XG4gICAgfSBlbHNlIGlmICh3ZWJ4clN5c3RlbT8uaXNXZWJYUk1vZGUgJiYgcmVuZGVyUGFzcy5pc091dHB1dEZvclZyKSB7XG4gICAgICBjb25zdCBjb2xvckF0dGFjaG1lbnRzOiBHUFVSZW5kZXJQYXNzQ29sb3JBdHRhY2htZW50W10gPSBbXTtcbiAgICAgIGNvbnN0IHZpZXcgPSBlbmdpbmUuZW5naW5lU3RhdGUueHJQb3NlV2ViR1BVIS52aWV3c1tkaXNwbGF5SWR4XTtcbiAgICAgIGNvbnN0IHN1YkltYWdlID0gZW5naW5lLmVuZ2luZVN0YXRlLnhyR3B1QmluZGluZy5nZXRWaWV3U3ViSW1hZ2UoXG4gICAgICAgIGVuZ2luZS5lbmdpbmVTdGF0ZS54clByb2plY3Rpb25MYXllcldlYkdQVSEsXG4gICAgICAgIHZpZXdcbiAgICAgICk7XG4gICAgICBjb2xvckF0dGFjaG1lbnRzLnB1c2goe1xuICAgICAgICB2aWV3OiBzdWJJbWFnZS5jb2xvclRleHR1cmUuY3JlYXRlVmlldyhzdWJJbWFnZS5nZXRWaWV3RGVzY3JpcHRvcigpKSxcbiAgICAgICAgY2xlYXJWYWx1ZTogY2xlYXJWYWx1ZSxcbiAgICAgICAgbG9hZE9wOiBjb2xvckxvYWRPcCxcbiAgICAgICAgc3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgIH0pO1xuICAgICAgY29uc3QgZGVwdGhTdGVuY2lsQXR0YWNobWVudDogR1BVUmVuZGVyUGFzc0RlcHRoU3RlbmNpbEF0dGFjaG1lbnQgPSB7XG4gICAgICAgIHZpZXc6IHN1YkltYWdlLmRlcHRoU3RlbmNpbFRleHR1cmUuY3JlYXRlVmlldyhzdWJJbWFnZS5nZXRWaWV3RGVzY3JpcHRvcigpKSxcbiAgICAgICAgZGVwdGhDbGVhclZhbHVlOiBkZXB0aENsZWFyVmFsdWUsXG4gICAgICAgIGRlcHRoTG9hZE9wOiBkZXB0aExvYWRPcCxcbiAgICAgICAgZGVwdGhTdG9yZU9wOiAnc3RvcmUnLFxuICAgICAgfTtcbiAgICAgIGNvbnN0IHJlbmRlclBhc3NEZXNjcmlwdG9yOiBHUFVSZW5kZXJQYXNzRGVzY3JpcHRvciA9IHtcbiAgICAgICAgY29sb3JBdHRhY2htZW50czogY29sb3JBdHRhY2htZW50cyBhcyBHUFVSZW5kZXJQYXNzQ29sb3JBdHRhY2htZW50W10sXG4gICAgICAgIGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQ6IGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQsXG4gICAgICB9O1xuICAgICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyID0gdGhpcy5fX2JlZ2luUmVuZGVyUGFzcyhyZW5kZXJQYXNzRGVzY3JpcHRvcik7XG4gICAgfSBlbHNlIHtcbiAgICAgIGNvbnN0IHJlbmRlclBhc3NEZXNjcmlwdG9yOiBHUFVSZW5kZXJQYXNzRGVzY3JpcHRvciA9IHtcbiAgICAgICAgY29sb3JBdHRhY2htZW50czogW1xuICAgICAgICAgIHtcbiAgICAgICAgICAgIHZpZXc6IHRoaXMuX19nZXRDb250ZXh0Q3VycmVudFRleHR1cmVWaWV3KCksXG4gICAgICAgICAgICBjbGVhclZhbHVlOiBjbGVhclZhbHVlLFxuICAgICAgICAgICAgbG9hZE9wOiBjb2xvckxvYWRPcCxcbiAgICAgICAgICAgIHN0b3JlT3A6ICdzdG9yZScsXG4gICAgICAgICAgfSxcbiAgICAgICAgXSxcbiAgICAgICAgZGVwdGhTdGVuY2lsQXR0YWNobWVudDoge1xuICAgICAgICAgIHZpZXc6IHRoaXMuX19yZXNvdXJjZXMuZ2V0U3lzdGVtRGVwdGhUZXh0dXJlVmlldygpISxcbiAgICAgICAgICBkZXB0aENsZWFyVmFsdWU6IGRlcHRoQ2xlYXJWYWx1ZSxcbiAgICAgICAgICBkZXB0aExvYWRPcDogZGVwdGhMb2FkT3AsXG4gICAgICAgICAgZGVwdGhTdG9yZU9wOiAnc3RvcmUnLFxuICAgICAgICB9LFxuICAgICAgICBsYWJlbDogcmVuZGVyUGFzcy51bmlxdWVOYW1lLFxuICAgICAgfTtcbiAgICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlciA9IHRoaXMuX19iZWdpblJlbmRlclBhc3MocmVuZGVyUGFzc0Rlc2NyaXB0b3IpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDbGVhcnMgdGhlIGZyYW1lYnVmZmVyIHdpdGggdGhlIHNwZWNpZmllZCBjbGVhciB2YWx1ZXMuXG4gICAqIFRoaXMgbWV0aG9kIGlzIGV4ZWN1dGVkIHdoZW4gdGhlIHJlbmRlciBwYXNzIGhhcyBubyBlbnRpdGllcyB0byByZW5kZXIsXG4gICAqIGJ1dCBzdGlsbCBuZWVkcyB0byBwZXJmb3JtIGNsZWFyIG9wZXJhdGlvbnMuXG4gICAqXG4gICAqIEBwYXJhbSByZW5kZXJQYXNzIC0gVGhlIHJlbmRlciBwYXNzIGNvbnRhaW5pbmcgY2xlYXIgc2V0dGluZ3MgYW5kIHRhcmdldCBmcmFtZWJ1ZmZlclxuICAgKi9cbiAgY2xlYXJGcmFtZUJ1ZmZlcihlbmdpbmU6IEVuZ2luZSwgcmVuZGVyUGFzczogUmVuZGVyUGFzcywgZGlzcGxheUlkeDogbnVtYmVyKSB7XG4gICAgaWYgKHJlbmRlclBhc3MuZW50aXRpZXMubGVuZ3RoID4gMCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICAvLyB0aGlzIG1ldGhvZCBpcyBleGVjdXRlZCB3aGVuIHRoZSByZW5kZXJQYXNzIGhhcyBubyBlbnRpdGllcy5cbiAgICAvLyBJZiB0aGUgcmVuZGVyUGFzcyBoYXMgZW50aXRpZXMsIHRoZSBjbGVhciBvcGVyYXRpb24gaXMgZXhlY3V0ZWQgaW4gdGhlIGNyZWF0ZVJlbmRlclBhc3NFbmNvZGVyIG1ldGhvZC5cblxuICAgIGlmICghcmVuZGVyUGFzcy50b0NsZWFyQ29sb3JCdWZmZXIgJiYgIXJlbmRlclBhc3MudG9DbGVhckRlcHRoQnVmZmVyKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3Qgd2ViWFJTeXN0ZW0gPSBlbmdpbmUuX3dlYlhSU3lzdGVtSWZFbmFibGVkO1xuICAgIGNvbnN0IGlzWHJUYXJnZXQgPSByZW5kZXJQYXNzLmdldEZyYW1lYnVmZmVyKCkgPT0gbnVsbCAmJiB3ZWJYUlN5c3RlbT8uaXNXZWJYUk1vZGUgJiYgcmVuZGVyUGFzcy5pc091dHB1dEZvclZyO1xuICAgIGlmIChyZW5kZXJQYXNzLmdldFJlc29sdmVGcmFtZWJ1ZmZlcigpID09IG51bGwgJiYgIWlzWHJUYXJnZXQpIHtcbiAgICAgIC8vIE5vdGhpbmcgaXMgZHJhd24gYnkgdGhpcyByZW5kZXIgcGFzcywgc28gYmVnaW5uaW5nIGEgcmVuZGVyIHBhc3Mgb25seSB0byBjbGVhciBpcyBkZWZlcnJlZC5cbiAgICAgIC8vIFRoZSBjbGVhciBpcyBmb2xkZWQgaW50byB0aGUgbG9hZCBvcHMgb2YgdGhlIG5leHQgcmVuZGVyIHBhc3Mgb24gdGhlIHNhbWUgYXR0YWNobWVudHNcbiAgICAgIC8vIChzZWUgY3JlYXRlUmVuZGVyUGFzc0VuY29kZXIpLCBvciBlbmNvZGVkIG9uIGl0cyBvd24gd2hlbiBzb21ldGhpbmcgZWxzZSBjb21lcyBmaXJzdC5cbiAgICAgIGNvbnN0IHRhcmdldFZpZXdzID0gdGhpcy5fX2NhbmRpZGF0ZVJlbmRlclBhc3NUYXJnZXRWaWV3cztcbiAgICAgIGNvbnN0IHRhcmdldEtpbmQgPSB0aGlzLl9fY29sbGVjdFJlbmRlclBhc3NUYXJnZXRWaWV3cyhlbmdpbmUsIHJlbmRlclBhc3MsIHRhcmdldFZpZXdzKTtcbiAgICAgIGNvbnN0IHBlbmRpbmdDbGVhciA9IHRoaXMuX19wZW5kaW5nQ2xlYXI7XG4gICAgICBpZiAocGVuZGluZ0NsZWFyLmFjdGl2ZSkge1xuICAgICAgICBpZiAoXG4gICAgICAgICAgdGFyZ2V0S2luZCAhPT0gcGVuZGluZ0NsZWFyLnRhcmdldEtpbmQgfHxcbiAgICAgICAgICAhV2ViR3B1UmVuZGVyUGFzc0VuY29kZXJzLl9faXNTYW1lVGFyZ2V0Vmlld3ModGFyZ2V0Vmlld3MsIHBlbmRpbmdDbGVhci50YXJnZXRWaWV3cylcbiAgICAgICAgKSB7XG4gICAgICAgICAgdGhpcy5fX2VuY29kZVBlbmRpbmdDbGVhcigpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBpZiAoIXBlbmRpbmdDbGVhci5hY3RpdmUpIHtcbiAgICAgICAgcGVuZGluZ0NsZWFyLmFjdGl2ZSA9IHRydWU7XG4gICAgICAgIHBlbmRpbmdDbGVhci5lbmdpbmUgPSBlbmdpbmU7XG4gICAgICAgIHBlbmRpbmdDbGVhci5yZW5kZXJQYXNzID0gcmVuZGVyUGFzcztcbiAgICAgICAgcGVuZGluZ0NsZWFyLmRpc3BsYXlJZHggPSBkaXNwbGF5SWR4O1xuICAgICAgICBwZW5kaW5nQ2xlYXIudGFyZ2V0S2luZCA9IHRhcmdldEtpbmQ7XG4gICAgICAgIC8vIFN3YXAgdGhlIHNjcmF0Y2ggYXJyYXlzIGluc3RlYWQgb2YgY29weWluZyB0aGUgdmlld3MuXG4gICAgICAgIHRoaXMuX19jYW5kaWRhdGVSZW5kZXJQYXNzVGFyZ2V0Vmlld3MgPSBwZW5kaW5nQ2xlYXIudGFyZ2V0Vmlld3M7XG4gICAgICAgIHBlbmRpbmdDbGVhci50YXJnZXRWaWV3cyA9IHRhcmdldFZpZXdzO1xuICAgICAgfVxuICAgICAgLy8gQSBsYXRlciBjbGVhciBvZiB0aGUgc2FtZSBhdHRhY2htZW50IG92ZXJyaWRlcyBhbiBlYXJsaWVyIG9uZS5cbiAgICAgIGlmIChyZW5kZXJQYXNzLnRvQ2xlYXJDb2xvckJ1ZmZlcikge1xuICAgICAgICBjb25zdCBjbGVhckNvbG9yID0gcmVuZGVyUGFzcy5jbGVhckNvbG9yO1xuICAgICAgICBwZW5kaW5nQ2xlYXIuaXNDb2xvckNsZWFyID0gdHJ1ZTtcbiAgICAgICAgcGVuZGluZ0NsZWFyLmNsZWFyQ29sb3IuciA9IGNsZWFyQ29sb3IueDtcbiAgICAgICAgcGVuZGluZ0NsZWFyLmNsZWFyQ29sb3IuZyA9IGNsZWFyQ29sb3IueTtcbiAgICAgICAgcGVuZGluZ0NsZWFyLmNsZWFyQ29sb3IuYiA9IGNsZWFyQ29sb3IuejtcbiAgICAgICAgcGVuZGluZ0NsZWFyLmNsZWFyQ29sb3IuYSA9IGNsZWFyQ29sb3IudztcbiAgICAgIH1cbiAgICAgIGlmIChyZW5kZXJQYXNzLnRvQ2xlYXJEZXB0aEJ1ZmZlcikge1xuICAgICAgICBwZW5kaW5nQ2xlYXIuaXNEZXB0aENsZWFyID0gdHJ1ZTtcbiAgICAgICAgcGVuZGluZ0NsZWFyLmNsZWFyRGVwdGggPSByZW5kZXJQYXNzLmNsZWFyRGVwdGg7XG4gICAgICB9XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIC8vIEEgTVNBQSBwYXNzIHdvdWxkIHJlc29sdmUgaW50byBpdHMgcmVzb2x2ZSB0YXJnZXQgYXQgdGhlIGVuZCBvZiB0aGUgcGFzcywgd2hpY2ggdGhlXG4gICAgLy8gc3RhbmRhbG9uZSBjbGVhciBiZWxvdyBuZXZlciBkaWQsIHNvIGl0IGlzIG5vdCBtZXJnZWQuXG4gICAgdGhpcy5mbHVzaFJlbmRlclBhc3NXb3JrKCk7XG5cbiAgICBjb25zdCBjb2xvckF0dGFjaG1lbnRzOiBHUFVSZW5kZXJQYXNzQ29sb3JBdHRhY2htZW50W10gPSBbXTtcbiAgICBsZXQgZGVwdGhTdGVuY2lsQXR0YWNobWVudDogR1BVUmVuZGVyUGFzc0RlcHRoU3RlbmNpbEF0dGFjaG1lbnQgfCB1bmRlZmluZWQ7XG4gICAgY29uc3Qgd2VieHJTeXN0ZW0gPSBlbmdpbmUuX3dlYlhSU3lzdGVtSWZFbmFibGVkO1xuICAgIGlmIChyZW5kZXJQYXNzLnRvQ2xlYXJDb2xvckJ1ZmZlcikge1xuICAgICAgY29uc3QgZnJhbWVidWZmZXIgPSByZW5kZXJQYXNzLmdldEZyYW1lYnVmZmVyKCk7XG4gICAgICBpZiAoZnJhbWVidWZmZXIgIT0gbnVsbCkge1xuICAgICAgICBmb3IgKGxldCBjb2xvckF0dGFjaG1lbnQgb2YgZnJhbWVidWZmZXIuY29sb3JBdHRhY2htZW50cykge1xuICAgICAgICAgIGNvbnN0IHRleHR1cmVWaWV3ID0gdGhpcy5fX2dldFJlc291cmNlKFxuICAgICAgICAgICAgY29sb3JBdHRhY2htZW50Ll90ZXh0dXJlVmlld0FzUmVuZGVyVGFyZ2V0UmVzb3VyY2VVaWRcbiAgICAgICAgICApIGFzIEdQVVRleHR1cmVWaWV3O1xuICAgICAgICAgIGNvbG9yQXR0YWNobWVudHMucHVzaCh7XG4gICAgICAgICAgICB2aWV3OiB0ZXh0dXJlVmlldyxcbiAgICAgICAgICAgIGNsZWFyVmFsdWU6IHtcbiAgICAgICAgICAgICAgcjogcmVuZGVyUGFzcy5jbGVhckNvbG9yLngsXG4gICAgICAgICAgICAgIGc6IHJlbmRlclBhc3MuY2xlYXJDb2xvci55LFxuICAgICAgICAgICAgICBiOiByZW5kZXJQYXNzLmNsZWFyQ29sb3IueixcbiAgICAgICAgICAgICAgYTogcmVuZGVyUGFzcy5jbGVhckNvbG9yLncsXG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgbG9hZE9wOiAnY2xlYXInLFxuICAgICAgICAgICAgc3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgICAgICB9KTtcbiAgICAgICAgfVxuICAgICAgfSBlbHNlIGlmICh3ZWJ4clN5c3RlbT8uaXNXZWJYUk1vZGUgJiYgcmVuZGVyUGFzcy5pc091dHB1dEZvclZyKSB7XG4gICAgICAgIGNvbnN0IHZpZXcgPSBlbmdpbmUuZW5naW5lU3RhdGUueHJQb3NlV2ViR1BVIS52aWV3c1tkaXNwbGF5SWR4XTtcbiAgICAgICAgY29uc3Qgc3ViSW1hZ2UgPSBlbmdpbmUuZW5naW5lU3RhdGUueHJHcHVCaW5kaW5nLmdldFZpZXdTdWJJbWFnZShcbiAgICAgICAgICBlbmdpbmUuZW5naW5lU3RhdGUueHJQcm9qZWN0aW9uTGF5ZXJXZWJHUFUhLFxuICAgICAgICAgIHZpZXdcbiAgICAgICAgKTtcbiAgICAgICAgY29sb3JBdHRhY2htZW50cy5wdXNoKHtcbiAgICAgICAgICB2aWV3OiBzdWJJbWFnZS5jb2xvclRleHR1cmUuY3JlYXRlVmlldyhzdWJJbWFnZS5nZXRWaWV3RGVzY3JpcHRvcigpKSxcbiAgICAgICAgICBjbGVhclZhbHVlOiB7XG4gICAgICAgICAgICByOiByZW5kZXJQYXNzLmNsZWFyQ29sb3IueCxcbiAgICAgICAgICAgIGc6IHJlbmRlclBhc3MuY2xlYXJDb2xvci55LFxuICAgICAgICAgICAgYjogcmVuZGVyUGFzcy5jbGVhckNvbG9yLnosXG4gICAgICAgICAgICBhOiByZW5kZXJQYXNzLmNsZWFyQ29sb3IudyxcbiAgICAgICAgICB9LFxuICAgICAgICAgIGxvYWRPcDogJ2NsZWFyJyxcbiAgICAgICAgICBzdG9yZU9wOiAnc3RvcmUnLFxuICAgICAgICB9KTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGNvbG9yQXR0YWNobWVudHMucHVzaCh7XG4gICAgICAgICAgdmlldzogdGhpcy5fX2dldENvbnRleHRDdXJyZW50VGV4dHVyZVZpZXcoKSxcbiAgICAgICAgICBjbGVhclZhbHVlOiB7XG4gICAgICAgICAgICByOiByZW5kZXJQYXNzLmNsZWFyQ29sb3IueCxcbiAgICAgICAgICAgIGc6IHJlbmRlclBhc3MuY2xlYXJDb2xvci55LFxuICAgICAgICAgICAgYjogcmVuZGVyUGFzcy5jbGVhckNvbG9yLnosXG4gICAgICAgICAgICBhOiByZW5kZXJQYXNzLmNsZWFyQ29sb3IudyxcbiAgICAgICAgICB9LFxuICAgICAgICAgIGxvYWRPcDogJ2NsZWFyJyxcbiAgICAgICAgICBzdG9yZU9wOiAnc3RvcmUnLFxuICAgICAgICB9KTtcbiAgICAgIH1cbiAgICB9XG4gICAgaWYgKHJlbmRlclBhc3MudG9DbGVhckRlcHRoQnVmZmVyKSB7XG4gICAgICBjb25zdCBmcmFtZWJ1ZmZlciA9IHJlbmRlclBhc3MuZ2V0RnJhbWVidWZmZXIoKTtcbiAgICAgIGlmIChmcmFtZWJ1ZmZlciAhPSBudWxsICYmIGZyYW1lYnVmZmVyLmRlcHRoQXR0YWNobWVudCAhPSBudWxsKSB7XG4gICAgICAgIGNvbnN0IGRlcHRoVGV4dHVyZVZpZXcgPSB0aGlzLl9fZ2V0UmVzb3VyY2UoXG4gICAgICAgICAgZnJhbWVidWZmZXIuZGVwdGhBdHRhY2htZW50Ll90ZXh0dXJlVmlld0FzUmVuZGVyVGFyZ2V0UmVzb3VyY2VVaWRcbiAgICAgICAgKSBhcyBHUFVUZXh0dXJlVmlldztcbiAgICAgICAgZGVwdGhTdGVuY2lsQXR0YWNobWVudCA9IHtcbiAgICAgICAgICB2aWV3OiBkZXB0aFRleHR1cmVWaWV3LFxuICAgICAgICAgIGRlcHRoQ2xlYXJWYWx1ZTogcmVuZGVyUGFzcy5jbGVhckRlcHRoLFxuICAgICAgICAgIGRlcHRoTG9hZE9wOiAnY2xlYXInLFxuICAgICAgICAgIGRlcHRoU3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgICAgfTtcbiAgICAgIH0gZWxzZSBpZiAod2VieHJTeXN0ZW0/LmlzV2ViWFJNb2RlICYmIHJlbmRlclBhc3MuaXNPdXRwdXRGb3JWcikge1xuICAgICAgICBjb25zdCB2aWV3ID0gZW5naW5lLmVuZ2luZVN0YXRlLnhyUG9zZVdlYkdQVSEudmlld3NbZGlzcGxheUlkeF07XG4gICAgICAgIGNvbnN0IHN1YkltYWdlID0gZW5naW5lLmVuZ2luZVN0YXRlLnhyR3B1QmluZGluZy5nZXRWaWV3U3ViSW1hZ2UoXG4gICAgICAgICAgZW5naW5lLmVuZ2luZVN0YXRlLnhyUHJvamVjdGlvbkxheWVyV2ViR1BVISxcbiAgICAgICAgICB2aWV3XG4gICAgICAgICk7XG4gICAgICAgIGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQgPSB7XG4gICAgICAgICAgdmlldzogc3ViSW1hZ2UuZGVwdGhTdGVuY2lsVGV4dHVyZS5jcmVhdGVWaWV3KHN1YkltYWdlLmdldFZpZXdEZXNjcmlwdG9yKCkpLFxuICAgICAgICAgIGRlcHRoQ2xlYXJWYWx1ZTogcmVuZGVyUGFzcy5jbGVhckRlcHRoLFxuICAgICAgICAgIGRlcHRoTG9hZE9wOiAnY2xlYXInLFxuICAgICAgICAgIGRlcHRoU3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgICAgfTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQgPSB7XG4gICAgICAgICAgdmlldzogdGhpcy5fX3Jlc291cmNlcy5nZXRTeXN0ZW1EZXB0aFRleHR1cmVWaWV3KCkhLFxuICAgICAgICAgIGRlcHRoQ2xlYXJWYWx1ZTogcmVuZGVyUGFzcy5jbGVhckRlcHRoLFxuICAgICAgICAgIGRlcHRoTG9hZE9wOiAnY2xlYXInLFxuICAgICAgICAgIGRlcHRoU3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgICAgfTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBjb25zdCByZW5kZXJQYXNzRGVzY3JpcHRvcjogR1BVUmVuZGVyUGFzc0Rlc2NyaXB0b3IgPSB7XG4gICAgICBjb2xvckF0dGFjaG1lbnRzOiBjb2xvckF0dGFjaG1lbnRzLFxuICAgICAgZGVwdGhTdGVuY2lsQXR0YWNobWVudDogZGVwdGhTdGVuY2lsQXR0YWNobWVudCxcbiAgICAgIGxhYmVsOiByZW5kZXJQYXNzLnVuaXF1ZU5hbWUsXG4gICAgfTtcbiAgICBjb25zdCBwYXNzRW5jb2RlciA9IHRoaXMuX19iZWdpblJlbmRlclBhc3MocmVuZGVyUGFzc0Rlc2NyaXB0b3IpO1xuICAgIHBhc3NFbmNvZGVyLmVuZCgpO1xuICB9XG5cbiAgZ2V0RWZmZWtzZWVyUmVuZGVyUGFzc09wdGlvbnMoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgcmVuZGVyUGFzcz86IFJlbmRlclBhc3MsXG4gICAgZGlzcGxheUlkeCA9IDBcbiAgKTogeyBjb2xvckZvcm1hdD86IEdQVVRleHR1cmVGb3JtYXQ7IGRlcHRoRm9ybWF0PzogR1BVVGV4dHVyZUZvcm1hdCB9IHtcbiAgICByZXR1cm4gdGhpcy5fX2V4dGVybmFsUmVuZGVyUGFzcy5nZXRFZmZla3NlZXJSZW5kZXJQYXNzT3B0aW9ucyhlbmdpbmUsIHJlbmRlclBhc3MsIGRpc3BsYXlJZHgpO1xuICB9XG5cbiAgZ2V0T3JDcmVhdGVSZW5kZXJQYXNzRW5jb2RlckZvckVmZmVrc2VlckV4dGVybmFsUmVuZGVyaW5nKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsXG4gICAgZGlzcGxheUlkeDogbnVtYmVyXG4gICk6IEdQVVJlbmRlclBhc3NFbmNvZGVyIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX2V4dGVybmFsUmVuZGVyUGFzcy5nZXRPckNyZWF0ZVJlbmRlclBhc3NFbmNvZGVyRm9yRWZmZWtzZWVyRXh0ZXJuYWxSZW5kZXJpbmcoXG4gICAgICBlbmdpbmUsXG4gICAgICByZW5kZXJQYXNzLFxuICAgICAgZGlzcGxheUlkeFxuICAgICk7XG4gIH1cblxuICBlbmRSZW5kZXJQYXNzRW5jb2RlckZvckV4dGVybmFsUmVuZGVyaW5nKCkge1xuICAgIHRoaXMuX19leHRlcm5hbFJlbmRlclBhc3MuZW5kUmVuZGVyUGFzc0VuY29kZXJGb3JFeHRlcm5hbFJlbmRlcmluZygpO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBT0EsU0FBUyxnQ0FBZ0M7QUFLekMsSUFBTSwrQkFBK0I7QUFDckMsSUFBTSx1Q0FBdUM7QUFDN0MsSUFBTSxzQ0FBc0M7QUFDNUMsSUFBTSxpQ0FBaUM7QUEwQmhDLElBQU0sMkJBQU4sTUFBTSwwQkFBeUI7QUFBQSxFQWdDcEMsWUFBWSxXQUE2QztBQTNCekQsU0FBUUEsS0FBZ0M7QUFDeEMsU0FBUUMsS0FBZ0M7QUFDeEMsU0FBUUMsS0FBaUUsQ0FBQztBQUUxRTtBQUFBLFNBQVFDLEtBQW1FLENBQUM7QUFLNUU7QUFBQTtBQUFBO0FBQUE7QUFBQSxTQUFRQyxLQUFpQjtBQUFBLE1BQ3ZCLFFBQVE7QUFBQSxNQUNSLFFBQVE7QUFBQSxNQUNSLFlBQVk7QUFBQSxNQUNaLFlBQVk7QUFBQSxNQUNaLFlBQVk7QUFBQSxNQUNaLGFBQWEsQ0FBQztBQUFBLE1BQ2QsY0FBYztBQUFBLE1BQ2QsY0FBYztBQUFBLE1BQ2QsWUFBWSxFQUFFLEdBQUcsR0FBRyxHQUFHLEdBQUcsR0FBRyxHQUFHLEdBQUcsRUFBRTtBQUFBLE1BQ3JDLFlBQVk7QUFBQSxJQUNkO0FBUUUsU0FBS0MsS0FBYztBQUNuQixTQUFLQyxLQUF1QixJQUFJLHlCQUF5QjtBQUFBLE1BQ3ZELGFBQWEsWUFBVSxLQUFLQyxHQUFjLE1BQU07QUFBQSxNQUNoRCxrQkFBa0IsTUFBTSxLQUFLRixHQUFZLGlCQUFpQjtBQUFBLE1BQzFELG1CQUFtQixNQUFNLEtBQUtBLEdBQVksa0JBQWtCO0FBQUEsTUFDNUQsOEJBQThCLE1BQU0sS0FBS0csR0FBK0I7QUFBQSxNQUN4RSxvQkFBb0IsMEJBQXdCLEtBQUtDLEdBQXFCLG9CQUFvQjtBQUFBLE1BQzFGLHFCQUFxQixNQUFNLEtBQUssb0JBQW9CO0FBQUEsTUFDcEQsc0JBQXNCLE1BQU0sS0FBS0M7QUFBQSxNQUNqQyxzQkFBc0IsdUJBQXFCO0FBQ3pDLGFBQUtBLEtBQXNCO0FBQUEsTUFDN0I7QUFBQSxNQUNBLHNCQUFzQixNQUFNLEtBQUtDLEdBQXVCO0FBQUEsSUFDMUQsQ0FBQztBQUFBLEVBQ0g7QUFBQSxFQUVBLElBQVlDLEtBQXlEO0FBQ25FLFdBQU8sS0FBS1AsR0FBWSxpQkFBaUI7QUFBQSxFQUMzQztBQUFBLEVBRVFFLEdBQWMsUUFBMEQ7QUFDOUUsV0FBTyxLQUFLRixHQUFZLFlBQVksTUFBTTtBQUFBLEVBQzVDO0FBQUEsRUFFUVEsS0FBNEM7QUFDbEQsV0FBTyxLQUFLUixHQUFZLFlBQVk7QUFBQSxFQUN0QztBQUFBO0FBQUEsRUFHQSx1QkFBeUQ7QUFDdkQsV0FBTyxLQUFLSztBQUFBLEVBQ2Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPQSx1Q0FBdUM7QUFDckMsVUFBTSxlQUFlLEtBQUtOO0FBQzFCLFFBQ0UsYUFBYSxVQUNiLENBQUMsYUFBYSxnQkFDZCxhQUFhLGVBQWUsa0NBQzVCLGFBQWEsWUFBWSxhQUFhLFlBQVksU0FBUyxDQUFDLE1BQU0sS0FBS0MsR0FBWSwwQkFBMEIsR0FDN0c7QUFDQSxXQUFLUyxLQUFrQyxhQUFhO0FBQ3BELFdBQUtDLEdBQW9CO0FBQUEsSUFDM0I7QUFBQSxFQUNGO0FBQUE7QUFBQSxFQUdBLGdDQUFnQztBQUM5QixTQUFLRCxLQUFrQztBQUFBLEVBQ3pDO0FBQUE7QUFBQSxFQUdBLDBCQUEwQjtBQUN4QixTQUFLRSxLQUE4QjtBQUFBLEVBQ3JDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBVUEsd0JBQXdCLFFBQWdCLFlBQXdCLFlBQW9CO0FBQ2xGLFFBQ0UsS0FBS04sTUFBdUIsUUFDNUIsS0FBS08sT0FBNkIsY0FDbEMsS0FBS2pCLE9BQWtDLGNBQ3ZDLENBQUMsS0FBS0ksR0FBZSxRQUNyQjtBQUNBO0FBQUEsSUFDRjtBQUNBLFVBQU0sY0FBYyxLQUFLRDtBQUN6QixVQUFNLGFBQWEsS0FBS2UsR0FBK0IsUUFBUSxZQUFZLFdBQVc7QUFFdEYsUUFBSSxvQkFBb0I7QUFDeEIsVUFBTSxlQUFlLEtBQUtkO0FBQzFCLFFBQUksYUFBYSxRQUFRO0FBQ3ZCLFVBQ0UsZUFBZSxnQ0FDZixlQUFlLGFBQWEsY0FDNUIsMEJBQXlCZSxHQUFvQixhQUFhLGFBQWEsV0FBVyxHQUNsRjtBQUdBLDRCQUFvQjtBQUFBLE1BQ3RCLE9BQU87QUFDTCxhQUFLQyxHQUFxQjtBQUFBLE1BQzVCO0FBQUEsSUFDRjtBQUVBLFFBQUksS0FBS1YsTUFBdUIsTUFBTTtBQUNwQyxVQUNFLENBQUMscUJBQ0QsZUFBZSxnQ0FDZixlQUFlLEtBQUtULE1BQ3BCLENBQUMsV0FBVyxzQkFDWixDQUFDLFdBQVcsc0JBQ1osMEJBQXlCa0IsR0FBb0IsYUFBYSxLQUFLakIsRUFBOEIsR0FDN0Y7QUFFQSxhQUFLZSxLQUEyQjtBQUNoQyxhQUFLakIsS0FBZ0M7QUFDckM7QUFBQSxNQUNGO0FBQ0EsV0FBS1csR0FBdUI7QUFBQSxJQUM5QjtBQUVBLFNBQUtVLEdBQXlCLFFBQVEsWUFBWSxZQUFZLGlCQUFpQjtBQUMvRSxRQUFJLG1CQUFtQjtBQUNyQixXQUFLTixHQUFvQjtBQUFBLElBQzNCO0FBRUEsUUFBSSxLQUFLTCxNQUF1QixNQUFNO0FBQ3BDLFdBQUtPLEtBQTJCO0FBQ2hDLFdBQUtqQixLQUFnQztBQUNyQyxXQUFLQyxLQUFnQztBQUVyQyxXQUFLRSxLQUFtQyxLQUFLRDtBQUM3QyxXQUFLQSxLQUFpQztBQUFBLElBQ3hDO0FBQUEsRUFDRjtBQUFBLEVBRUEsT0FBZWlCLEdBQW9CLEdBQW1DLEdBQW1DO0FBQ3ZHLFFBQUksRUFBRSxXQUFXLEVBQUUsUUFBUTtBQUN6QixhQUFPO0FBQUEsSUFDVDtBQUNBLGFBQVMsSUFBSSxHQUFHLElBQUksRUFBRSxRQUFRLEtBQUs7QUFDakMsVUFBSSxFQUFFLENBQUMsTUFBTSxFQUFFLENBQUMsR0FBRztBQUNqQixlQUFPO0FBQUEsTUFDVDtBQUFBLElBQ0Y7QUFDQSxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUVFELEdBQ04sUUFDQSxZQUNBLEtBQ1E7QUFqT1o7QUFrT0ksUUFBSSxTQUFTO0FBQ2IsVUFBTSxjQUFjLFdBQVcsZUFBZTtBQUM5QyxVQUFNLHFCQUFxQixXQUFXLHNCQUFzQjtBQUM1RCxVQUFNLGtCQUFrQixFQUFFLEtBQUssQ0FBQyxXQUFpQyxLQUFLWCxHQUFjLE1BQU0sRUFBRTtBQUU1RixRQUFJLHNCQUFzQixRQUFRLGVBQWUsTUFBTTtBQUNyRCxlQUFTLElBQUksR0FBRyxJQUFJLG1CQUFtQixpQkFBaUIsUUFBUSxLQUFLO0FBQ25FLGNBQU0sa0JBQWtCLFlBQVksaUJBQWlCLENBQUM7QUFDdEQsY0FBTSx5QkFBeUIsbUJBQW1CLGlCQUFpQixDQUFDO0FBQ3BFLFlBQUksS0FBSyxnQkFBZ0IsSUFBSSxnQkFBZ0IscUNBQXFDLENBQW1CO0FBQ3JHLFlBQUksS0FBSyxnQkFBZ0IsSUFBSSx1QkFBdUIscUNBQXFDLENBQW1CO0FBQUEsTUFDOUc7QUFDQSxVQUFJLG1CQUFtQixLQUFLRixHQUFZLDBCQUEwQjtBQUNsRSxZQUFNLGtCQUFrQixZQUFZO0FBQ3BDLFVBQUksbUJBQW1CLFFBQVEsZ0JBQWdCLElBQUksZ0JBQWdCLG1CQUFtQixLQUFLLE1BQU07QUFDL0YsMkJBQW1CLGdCQUFnQixJQUFJLGdCQUFnQix1QkFBdUI7QUFBQSxNQUNoRjtBQUNBLFVBQUksS0FBSyxnQkFBZ0I7QUFDekIsYUFBTztBQUFBLElBQ1Q7QUFFQSxRQUFJLGVBQWUsTUFBTTtBQUN2QixpQkFBVyxtQkFBbUIsWUFBWSxrQkFBa0I7QUFDMUQsWUFBSSxLQUFLLGdCQUFnQixJQUFJLGdCQUFnQixxQ0FBcUMsQ0FBbUI7QUFBQSxNQUN2RztBQUNBLFVBQUk7QUFDSixZQUFNLGtCQUFrQixZQUFZO0FBQ3BDLFVBQUksbUJBQW1CLFFBQVEsZ0JBQWdCLElBQUksZ0JBQWdCLG1CQUFtQixLQUFLLE1BQU07QUFDL0YsMkJBQW1CLGdCQUFnQixJQUFJLGdCQUFnQixxQ0FBcUM7QUFBQSxNQUM5RjtBQUNBLFVBQUksS0FBSyxnQkFBZ0I7QUFDekIsYUFBTztBQUFBLElBQ1Q7QUFFQSxVQUFJLFlBQU8sMEJBQVAsbUJBQThCLGdCQUFlLFdBQVcsZUFBZTtBQUV6RSxhQUFPO0FBQUEsSUFDVDtBQUVBLFFBQUksS0FBSyxLQUFLRyxHQUErQixDQUFDO0FBQzlDLFFBQUksS0FBSyxLQUFLSCxHQUFZLDBCQUEwQixDQUFDO0FBQ3JELFdBQU87QUFBQSxFQUNUO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRUUcsS0FBaUQ7QUFDdkQsUUFBSSxPQUFPLEtBQUtRO0FBQ2hCLFFBQUksUUFBUSxNQUFNO0FBQ2hCLFlBQU0sVUFBVSxLQUFLSixHQUF1QixRQUFRLGtCQUFrQjtBQUN0RSxhQUFPLDBCQUF5QlUsR0FBcUMsS0FBS1YsR0FBdUIsU0FBUyxJQUNyRyxVQUNELFFBQVEsV0FBVztBQUN2QixXQUFLSSxLQUE4QjtBQUFBLElBQ3JDO0FBQ0EsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsT0FBZU0sR0FBcUMsV0FBK0I7QUFDakYsUUFBSSxZQUFZLDBCQUF5QkM7QUFDekMsUUFBSSxjQUFjLFFBQVc7QUFDM0IsYUFBTztBQUFBLElBQ1Q7QUFDQSxRQUFJO0FBQ0osUUFBSTtBQUNGLGdCQUFVLFVBQVUsY0FBYztBQUFBLFFBQ2hDLE1BQU0sQ0FBQyxHQUFHLENBQUM7QUFBQSxRQUNYLFFBQVE7QUFBQSxRQUNSLE9BQU8sZ0JBQWdCO0FBQUEsTUFDekIsQ0FBQztBQUVELFlBQU0sT0FBTyxVQUFVLHFCQUFxQixFQUFFLGdCQUFnQjtBQUFBLFFBQzVELGtCQUFrQixDQUFDLEVBQUUsTUFBTSxTQUFzQyxRQUFRLFNBQVMsU0FBUyxRQUFRLENBQUM7QUFBQSxNQUN0RyxDQUFDO0FBQ0QsV0FBSyxJQUFJO0FBQ1Qsa0JBQVk7QUFBQSxJQUNkLFFBQVE7QUFDTixrQkFBWTtBQUFBLElBQ2QsVUFBRTtBQUNBLHlDQUFTO0FBQUEsSUFDWDtBQUNBLDhCQUF5QkEsS0FBbUM7QUFDNUQsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTVFDLEdBQWtCLHNCQUFxRTtBQUM3RixVQUFNLDBCQUEwQixLQUFLVjtBQUNyQyxRQUFJLDRCQUE0QixRQUFXO0FBQ3pDLFlBQU0seUJBQXlCLHFCQUFxQjtBQUNwRCxVQUNFLDBCQUEwQixRQUMxQix1QkFBdUIsU0FBUyxLQUFLVCxHQUFZLDBCQUEwQixHQUMzRTtBQUNBLFlBQUksdUJBQXVCLGdCQUFnQixRQUFRO0FBQ2pELGlDQUF1QixjQUFjO0FBQ3JDLGlDQUF1QixrQkFBa0I7QUFBQSxRQUMzQztBQUNBLGFBQUtTLEtBQWtDO0FBQUEsTUFDekM7QUFBQSxJQUNGO0FBQ0EsU0FBS0wsR0FBcUIsb0JBQW9CO0FBQzlDLFdBQU8sS0FBS0osR0FBWSxrQkFBa0IsRUFBRyxnQkFBZ0Isb0JBQW9CO0FBQUEsRUFDbkY7QUFBQTtBQUFBLEVBR1FJLEdBQXFCLHNCQUErQztBQXZWOUU7QUF3VkksVUFBTSxXQUFXLEtBQUtJLEdBQWM7QUFDcEMsUUFBSSxZQUFZLFFBQVEscUJBQXFCLG1CQUFtQixNQUFNO0FBQ3BFO0FBQUEsSUFDRjtBQUNBLFVBQU0sa0JBQWtCLFNBQVMsb0JBQW1CLDBCQUFxQixVQUFyQixZQUE4QixZQUFZO0FBQzlGLFFBQUksbUJBQW1CLE1BQU07QUFDM0IsMkJBQXFCLGtCQUFrQjtBQUFBLElBQ3pDO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNUU8sS0FBdUI7QUF0V2pDO0FBdVdJLFVBQU0sZUFBZSxLQUFLaEI7QUFDMUIsUUFBSSxDQUFDLGFBQWEsUUFBUTtBQUN4QjtBQUFBLElBQ0Y7QUFDQSxTQUFLTyxHQUF1QjtBQUc1QixTQUFLVSxHQUF5QixhQUFhLFFBQVMsYUFBYSxZQUFhLGFBQWEsWUFBWSxNQUFNLEtBQUs7QUFDbEgsU0FBS04sR0FBb0I7QUFDekIsZUFBS0wsT0FBTCxtQkFBMEI7QUFDMUIsU0FBS0EsS0FBc0I7QUFBQSxFQUM3QjtBQUFBLEVBRVFLLEtBQXNCO0FBQzVCLFVBQU0sZUFBZSxLQUFLWDtBQUMxQixpQkFBYSxTQUFTO0FBQ3RCLGlCQUFhLFNBQVM7QUFDdEIsaUJBQWEsYUFBYTtBQUMxQixpQkFBYSxZQUFZLFNBQVM7QUFDbEMsaUJBQWEsZUFBZTtBQUM1QixpQkFBYSxlQUFlO0FBQUEsRUFDOUI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsc0JBQXNCO0FBQ3BCLFNBQUtnQixHQUFxQjtBQUMxQixTQUFLVCxHQUF1QjtBQUFBLEVBQzlCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVNRQSxLQUF5QjtBQUMvQixVQUFNLG9CQUFvQixLQUFLRDtBQUMvQixRQUFJLHFCQUFxQixNQUFNO0FBQzdCO0FBQUEsSUFDRjtBQUNBLFNBQUtMLEdBQVksaUJBQWlCLEVBQUUsc0JBQXNCO0FBQzFELFNBQUtBLEdBQ0YsaUJBQWlCLEVBQ2pCLGVBQWUsbUJBQW1CLEtBQUtZLElBQTBCLEtBQUtqQixFQUE2QjtBQUN0RyxzQkFBa0IsSUFBSTtBQUN0QixTQUFLVSxLQUFzQjtBQUMzQixTQUFLTyxLQUEyQjtBQUNoQyxTQUFLakIsS0FBZ0M7QUFDckMsU0FBS0MsS0FBZ0M7QUFBQSxFQUN2QztBQUFBO0FBQUE7QUFBQTtBQUFBLEVBS1FvQixHQUNOLFFBQ0EsWUFDQSxZQUNBLG1CQUNBLGVBQWUsTUFDZjtBQUNBLFVBQU0sY0FBYyxXQUFXLGVBQWU7QUFDOUMsVUFBTSxxQkFBcUIsV0FBVyxzQkFBc0I7QUFJNUQsVUFBTSxlQUFlLG9CQUFvQixLQUFLakIsS0FBaUI7QUFDL0QsUUFBSTtBQUNKLFFBQUksZ0JBQWdCLFdBQVcsb0JBQW9CO0FBQ2pELG1CQUFhO0FBQUEsUUFDWCxHQUFHLFdBQVcsV0FBVztBQUFBLFFBQ3pCLEdBQUcsV0FBVyxXQUFXO0FBQUEsUUFDekIsR0FBRyxXQUFXLFdBQVc7QUFBQSxRQUN6QixHQUFHLFdBQVcsV0FBVztBQUFBLE1BQzNCO0FBQUEsSUFDRixXQUFXLDZDQUFjLGNBQWM7QUFDckMsWUFBTSxJQUFJLGFBQWE7QUFDdkIsbUJBQWEsRUFBRSxHQUFHLEVBQUUsR0FBRyxHQUFHLEVBQUUsR0FBRyxHQUFHLEVBQUUsR0FBRyxHQUFHLEVBQUUsRUFBRTtBQUFBLElBQ2hEO0FBQ0EsUUFBSTtBQUNKLFFBQUksZ0JBQWdCLFdBQVcsb0JBQW9CO0FBQ2pELHdCQUFrQixXQUFXO0FBQUEsSUFDL0IsV0FBVyw2Q0FBYyxjQUFjO0FBQ3JDLHdCQUFrQixhQUFhO0FBQUEsSUFDakM7QUFDQSxVQUFNLGNBQXlCLGNBQWMsT0FBTyxVQUFVO0FBQzlELFVBQU0sY0FBeUIsbUJBQW1CLE9BQU8sVUFBVTtBQUVuRSxVQUFNLGNBQWMsT0FBTztBQUUzQixRQUFJLHNCQUFzQixRQUFRLGVBQWUsTUFBTTtBQUNyRCxVQUFJLG1CQUFtQixLQUFLQyxHQUFZLDBCQUEwQjtBQUNsRSxVQUFJLFlBQVksbUJBQW1CLE1BQU07QUFDdkMsY0FBTSxlQUFlLEtBQUtFLEdBQWMsWUFBWSxnQkFBZ0IsbUJBQW1CO0FBQ3ZGLFlBQUksZ0JBQWdCLE1BQU07QUFDeEIsNkJBQW1CLEtBQUtBLEdBQWMsWUFBWSxnQkFBZ0IsdUJBQXVCO0FBQUEsUUFDM0Y7QUFBQSxNQUNGO0FBQ0EsWUFBTSx1QkFBZ0Q7QUFBQSxRQUNwRCxrQkFBa0IsQ0FBQztBQUFBLFFBQ25CLHdCQUF3QjtBQUFBLFVBQ3RCLE1BQU07QUFBQSxVQUNOO0FBQUEsVUFDQTtBQUFBLFVBQ0EsY0FBYztBQUFBLFFBQ2hCO0FBQUEsUUFDQSxPQUFPLFdBQVc7QUFBQSxNQUNwQjtBQUNBLFlBQU0sbUJBQW1ELENBQUM7QUFDMUQsZUFBUyxJQUFJLEdBQUcsSUFBSSxtQkFBbUIsaUJBQWlCLFFBQVEsS0FBSztBQUNuRSxjQUFNLGtCQUFrQixZQUFZLGlCQUFpQixDQUFDO0FBQ3RELGNBQU0seUJBQXlCLG1CQUFtQixpQkFBaUIsQ0FBQztBQUNwRSxjQUFNLGNBQWMsS0FBS0EsR0FBYyxnQkFBZ0IscUNBQXFDO0FBQzVGLFlBQUkscUJBQXFCLEtBQUtBO0FBQUEsVUFDNUIsdUJBQXVCO0FBQUEsUUFDekI7QUFDQSx5QkFBaUIsS0FBSztBQUFBLFVBQ3BCLE1BQU07QUFBQSxVQUNOLGVBQWU7QUFBQSxVQUNmO0FBQUEsVUFDQSxRQUFRO0FBQUEsVUFDUixTQUFTO0FBQUEsUUFDWCxDQUFDO0FBQUEsTUFDSDtBQUNBLDJCQUFxQixtQkFBbUI7QUFDeEMsV0FBS0csS0FBc0IsS0FBS2MsR0FBa0Isb0JBQW9CO0FBQUEsSUFDeEUsV0FBVyxlQUFlLE1BQU07QUFDOUIsVUFBSTtBQUNKLFVBQUksWUFBWSxtQkFBbUIsTUFBTTtBQUN2QyxjQUFNLGVBQWUsS0FBS2pCLEdBQWMsWUFBWSxnQkFBZ0IsbUJBQW1CO0FBQ3ZGLFlBQUksZ0JBQWdCLE1BQU07QUFDeEIsNkJBQW1CLEtBQUtBO0FBQUEsWUFDdEIsWUFBWSxnQkFBZ0I7QUFBQSxVQUM5QjtBQUFBLFFBQ0Y7QUFBQSxNQUNGO0FBQ0EsVUFBSTtBQUNKLFVBQUksb0JBQW9CLE1BQU07QUFDNUIsaUNBQXlCO0FBQUEsVUFDdkIsTUFBTTtBQUFBLFVBQ047QUFBQSxVQUNBO0FBQUEsVUFDQSxjQUFjO0FBQUEsUUFDaEI7QUFBQSxNQUNGO0FBQ0EsWUFBTSx1QkFBZ0Q7QUFBQSxRQUNwRCxrQkFBa0IsQ0FBQztBQUFBLFFBQ25CO0FBQUEsUUFDQSxPQUFPLFdBQVc7QUFBQSxNQUNwQjtBQUNBLFlBQU0sbUJBQW1ELENBQUM7QUFDMUQsZUFBUyxtQkFBbUIsWUFBWSxrQkFBa0I7QUFDeEQsY0FBTSxjQUFjLEtBQUtBLEdBQWMsZ0JBQWdCLHFDQUFxQztBQUM1Rix5QkFBaUIsS0FBSztBQUFBLFVBQ3BCLE1BQU07QUFBQSxVQUNOO0FBQUEsVUFDQSxRQUFRO0FBQUEsVUFDUixTQUFTO0FBQUEsUUFDWCxDQUFDO0FBQUEsTUFDSDtBQUNBLDJCQUFxQixtQkFBbUI7QUFDeEMsV0FBS0csS0FBc0IsS0FBS2MsR0FBa0Isb0JBQW9CO0FBQUEsSUFDeEUsWUFBVywyQ0FBYSxnQkFBZSxXQUFXLGVBQWU7QUFDL0QsWUFBTSxtQkFBbUQsQ0FBQztBQUMxRCxZQUFNLE9BQU8sT0FBTyxZQUFZLGFBQWMsTUFBTSxVQUFVO0FBQzlELFlBQU0sV0FBVyxPQUFPLFlBQVksYUFBYTtBQUFBLFFBQy9DLE9BQU8sWUFBWTtBQUFBLFFBQ25CO0FBQUEsTUFDRjtBQUNBLHVCQUFpQixLQUFLO0FBQUEsUUFDcEIsTUFBTSxTQUFTLGFBQWEsV0FBVyxTQUFTLGtCQUFrQixDQUFDO0FBQUEsUUFDbkU7QUFBQSxRQUNBLFFBQVE7QUFBQSxRQUNSLFNBQVM7QUFBQSxNQUNYLENBQUM7QUFDRCxZQUFNLHlCQUE4RDtBQUFBLFFBQ2xFLE1BQU0sU0FBUyxvQkFBb0IsV0FBVyxTQUFTLGtCQUFrQixDQUFDO0FBQUEsUUFDMUU7QUFBQSxRQUNBO0FBQUEsUUFDQSxjQUFjO0FBQUEsTUFDaEI7QUFDQSxZQUFNLHVCQUFnRDtBQUFBLFFBQ3BEO0FBQUEsUUFDQTtBQUFBLE1BQ0Y7QUFDQSxXQUFLZCxLQUFzQixLQUFLYyxHQUFrQixvQkFBb0I7QUFBQSxJQUN4RSxPQUFPO0FBQ0wsWUFBTSx1QkFBZ0Q7QUFBQSxRQUNwRCxrQkFBa0I7QUFBQSxVQUNoQjtBQUFBLFlBQ0UsTUFBTSxLQUFLaEIsR0FBK0I7QUFBQSxZQUMxQztBQUFBLFlBQ0EsUUFBUTtBQUFBLFlBQ1IsU0FBUztBQUFBLFVBQ1g7QUFBQSxRQUNGO0FBQUEsUUFDQSx3QkFBd0I7QUFBQSxVQUN0QixNQUFNLEtBQUtILEdBQVksMEJBQTBCO0FBQUEsVUFDakQ7QUFBQSxVQUNBO0FBQUEsVUFDQSxjQUFjO0FBQUEsUUFDaEI7QUFBQSxRQUNBLE9BQU8sV0FBVztBQUFBLE1BQ3BCO0FBQ0EsV0FBS0ssS0FBc0IsS0FBS2MsR0FBa0Isb0JBQW9CO0FBQUEsSUFDeEU7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVNBLGlCQUFpQixRQUFnQixZQUF3QixZQUFvQjtBQUMzRSxRQUFJLFdBQVcsU0FBUyxTQUFTLEdBQUc7QUFDbEM7QUFBQSxJQUNGO0FBSUEsUUFBSSxDQUFDLFdBQVcsc0JBQXNCLENBQUMsV0FBVyxvQkFBb0I7QUFDcEU7QUFBQSxJQUNGO0FBRUEsVUFBTSxjQUFjLE9BQU87QUFDM0IsVUFBTSxhQUFhLFdBQVcsZUFBZSxLQUFLLFNBQVEsMkNBQWEsZ0JBQWUsV0FBVztBQUNqRyxRQUFJLFdBQVcsc0JBQXNCLEtBQUssUUFBUSxDQUFDLFlBQVk7QUFJN0QsWUFBTSxjQUFjLEtBQUtyQjtBQUN6QixZQUFNLGFBQWEsS0FBS2UsR0FBK0IsUUFBUSxZQUFZLFdBQVc7QUFDdEYsWUFBTSxlQUFlLEtBQUtkO0FBQzFCLFVBQUksYUFBYSxRQUFRO0FBQ3ZCLFlBQ0UsZUFBZSxhQUFhLGNBQzVCLENBQUMsMEJBQXlCZSxHQUFvQixhQUFhLGFBQWEsV0FBVyxHQUNuRjtBQUNBLGVBQUtDLEdBQXFCO0FBQUEsUUFDNUI7QUFBQSxNQUNGO0FBQ0EsVUFBSSxDQUFDLGFBQWEsUUFBUTtBQUN4QixxQkFBYSxTQUFTO0FBQ3RCLHFCQUFhLFNBQVM7QUFDdEIscUJBQWEsYUFBYTtBQUMxQixxQkFBYSxhQUFhO0FBQzFCLHFCQUFhLGFBQWE7QUFFMUIsYUFBS2pCLEtBQW1DLGFBQWE7QUFDckQscUJBQWEsY0FBYztBQUFBLE1BQzdCO0FBRUEsVUFBSSxXQUFXLG9CQUFvQjtBQUNqQyxjQUFNLGFBQWEsV0FBVztBQUM5QixxQkFBYSxlQUFlO0FBQzVCLHFCQUFhLFdBQVcsSUFBSSxXQUFXO0FBQ3ZDLHFCQUFhLFdBQVcsSUFBSSxXQUFXO0FBQ3ZDLHFCQUFhLFdBQVcsSUFBSSxXQUFXO0FBQ3ZDLHFCQUFhLFdBQVcsSUFBSSxXQUFXO0FBQUEsTUFDekM7QUFDQSxVQUFJLFdBQVcsb0JBQW9CO0FBQ2pDLHFCQUFhLGVBQWU7QUFDNUIscUJBQWEsYUFBYSxXQUFXO0FBQUEsTUFDdkM7QUFDQTtBQUFBLElBQ0Y7QUFHQSxTQUFLLG9CQUFvQjtBQUV6QixVQUFNLG1CQUFtRCxDQUFDO0FBQzFELFFBQUk7QUFDSixVQUFNLGNBQWMsT0FBTztBQUMzQixRQUFJLFdBQVcsb0JBQW9CO0FBQ2pDLFlBQU0sY0FBYyxXQUFXLGVBQWU7QUFDOUMsVUFBSSxlQUFlLE1BQU07QUFDdkIsaUJBQVMsbUJBQW1CLFlBQVksa0JBQWtCO0FBQ3hELGdCQUFNLGNBQWMsS0FBS0k7QUFBQSxZQUN2QixnQkFBZ0I7QUFBQSxVQUNsQjtBQUNBLDJCQUFpQixLQUFLO0FBQUEsWUFDcEIsTUFBTTtBQUFBLFlBQ04sWUFBWTtBQUFBLGNBQ1YsR0FBRyxXQUFXLFdBQVc7QUFBQSxjQUN6QixHQUFHLFdBQVcsV0FBVztBQUFBLGNBQ3pCLEdBQUcsV0FBVyxXQUFXO0FBQUEsY0FDekIsR0FBRyxXQUFXLFdBQVc7QUFBQSxZQUMzQjtBQUFBLFlBQ0EsUUFBUTtBQUFBLFlBQ1IsU0FBUztBQUFBLFVBQ1gsQ0FBQztBQUFBLFFBQ0g7QUFBQSxNQUNGLFlBQVcsMkNBQWEsZ0JBQWUsV0FBVyxlQUFlO0FBQy9ELGNBQU0sT0FBTyxPQUFPLFlBQVksYUFBYyxNQUFNLFVBQVU7QUFDOUQsY0FBTSxXQUFXLE9BQU8sWUFBWSxhQUFhO0FBQUEsVUFDL0MsT0FBTyxZQUFZO0FBQUEsVUFDbkI7QUFBQSxRQUNGO0FBQ0EseUJBQWlCLEtBQUs7QUFBQSxVQUNwQixNQUFNLFNBQVMsYUFBYSxXQUFXLFNBQVMsa0JBQWtCLENBQUM7QUFBQSxVQUNuRSxZQUFZO0FBQUEsWUFDVixHQUFHLFdBQVcsV0FBVztBQUFBLFlBQ3pCLEdBQUcsV0FBVyxXQUFXO0FBQUEsWUFDekIsR0FBRyxXQUFXLFdBQVc7QUFBQSxZQUN6QixHQUFHLFdBQVcsV0FBVztBQUFBLFVBQzNCO0FBQUEsVUFDQSxRQUFRO0FBQUEsVUFDUixTQUFTO0FBQUEsUUFDWCxDQUFDO0FBQUEsTUFDSCxPQUFPO0FBQ0wseUJBQWlCLEtBQUs7QUFBQSxVQUNwQixNQUFNLEtBQUtDLEdBQStCO0FBQUEsVUFDMUMsWUFBWTtBQUFBLFlBQ1YsR0FBRyxXQUFXLFdBQVc7QUFBQSxZQUN6QixHQUFHLFdBQVcsV0FBVztBQUFBLFlBQ3pCLEdBQUcsV0FBVyxXQUFXO0FBQUEsWUFDekIsR0FBRyxXQUFXLFdBQVc7QUFBQSxVQUMzQjtBQUFBLFVBQ0EsUUFBUTtBQUFBLFVBQ1IsU0FBUztBQUFBLFFBQ1gsQ0FBQztBQUFBLE1BQ0g7QUFBQSxJQUNGO0FBQ0EsUUFBSSxXQUFXLG9CQUFvQjtBQUNqQyxZQUFNLGNBQWMsV0FBVyxlQUFlO0FBQzlDLFVBQUksZUFBZSxRQUFRLFlBQVksbUJBQW1CLE1BQU07QUFDOUQsY0FBTSxtQkFBbUIsS0FBS0Q7QUFBQSxVQUM1QixZQUFZLGdCQUFnQjtBQUFBLFFBQzlCO0FBQ0EsaUNBQXlCO0FBQUEsVUFDdkIsTUFBTTtBQUFBLFVBQ04saUJBQWlCLFdBQVc7QUFBQSxVQUM1QixhQUFhO0FBQUEsVUFDYixjQUFjO0FBQUEsUUFDaEI7QUFBQSxNQUNGLFlBQVcsMkNBQWEsZ0JBQWUsV0FBVyxlQUFlO0FBQy9ELGNBQU0sT0FBTyxPQUFPLFlBQVksYUFBYyxNQUFNLFVBQVU7QUFDOUQsY0FBTSxXQUFXLE9BQU8sWUFBWSxhQUFhO0FBQUEsVUFDL0MsT0FBTyxZQUFZO0FBQUEsVUFDbkI7QUFBQSxRQUNGO0FBQ0EsaUNBQXlCO0FBQUEsVUFDdkIsTUFBTSxTQUFTLG9CQUFvQixXQUFXLFNBQVMsa0JBQWtCLENBQUM7QUFBQSxVQUMxRSxpQkFBaUIsV0FBVztBQUFBLFVBQzVCLGFBQWE7QUFBQSxVQUNiLGNBQWM7QUFBQSxRQUNoQjtBQUFBLE1BQ0YsT0FBTztBQUNMLGlDQUF5QjtBQUFBLFVBQ3ZCLE1BQU0sS0FBS0YsR0FBWSwwQkFBMEI7QUFBQSxVQUNqRCxpQkFBaUIsV0FBVztBQUFBLFVBQzVCLGFBQWE7QUFBQSxVQUNiLGNBQWM7QUFBQSxRQUNoQjtBQUFBLE1BQ0Y7QUFBQSxJQUNGO0FBRUEsVUFBTSx1QkFBZ0Q7QUFBQSxNQUNwRDtBQUFBLE1BQ0E7QUFBQSxNQUNBLE9BQU8sV0FBVztBQUFBLElBQ3BCO0FBQ0EsVUFBTSxjQUFjLEtBQUttQixHQUFrQixvQkFBb0I7QUFDL0QsZ0JBQVksSUFBSTtBQUFBLEVBQ2xCO0FBQUEsRUFFQSw4QkFDRSxRQUNBLFlBQ0EsYUFBYSxHQUN1RDtBQUNwRSxXQUFPLEtBQUtsQixHQUFxQiw4QkFBOEIsUUFBUSxZQUFZLFVBQVU7QUFBQSxFQUMvRjtBQUFBLEVBRUEsMERBQ0UsUUFDQSxZQUNBLFlBQ2tDO0FBQ2xDLFdBQU8sS0FBS0EsR0FBcUI7QUFBQSxNQUMvQjtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsSUFDRjtBQUFBLEVBQ0Y7QUFBQSxFQUVBLDJDQUEyQztBQUN6QyxTQUFLQSxHQUFxQix5Q0FBeUM7QUFBQSxFQUNyRTtBQUNGOyIsCiAgIm5hbWVzIjogWyJfX3JlbmRlclBhc3NFbmNvZGVyRGlzcGxheUlkeCIsICJfX3JlbmRlclBhc3NFbmNvZGVyVGFyZ2V0S2luZCIsICJfX3JlbmRlclBhc3NFbmNvZGVyVGFyZ2V0Vmlld3MiLCAiX19jYW5kaWRhdGVSZW5kZXJQYXNzVGFyZ2V0Vmlld3MiLCAiX19wZW5kaW5nQ2xlYXIiLCAiX19yZXNvdXJjZXMiLCAiX19leHRlcm5hbFJlbmRlclBhc3MiLCAiX19nZXRSZXNvdXJjZSIsICJfX2dldENvbnRleHRDdXJyZW50VGV4dHVyZVZpZXciLCAiX19hZGRUaW1lc3RhbXBXcml0ZXMiLCAiX19yZW5kZXJQYXNzRW5jb2RlciIsICJfX2VuZFJlbmRlclBhc3NFbmNvZGVyIiwgIl9fd2ViR3B1RGV2aWNlV3JhcHBlciIsICJfX2dldEdwdVRpbWVyIiwgIl9fZGVmZXJyZWRTeXN0ZW1EZXB0aENsZWFyVmFsdWUiLCAiX19yZXNldFBlbmRpbmdDbGVhciIsICJfX2NvbnRleHRDdXJyZW50VGV4dHVyZVZpZXciLCAiX19yZW5kZXJQYXNzRW5jb2Rlck93bmVyIiwgIl9fY29sbGVjdFJlbmRlclBhc3NUYXJnZXRWaWV3cyIsICJfX2lzU2FtZVRhcmdldFZpZXdzIiwgIl9fZW5jb2RlUGVuZGluZ0NsZWFyIiwgIl9fYmVnaW5SZW5kZXJQYXNzRW5jb2RlciIsICJfX2lzVGV4dHVyZUFzQXR0YWNobWVudFZpZXdTdXBwb3J0ZWQiLCAiX190ZXh0dXJlQXNBdHRhY2htZW50Vmlld1N1cHBvcnQiLCAiX19iZWdpblJlbmRlclBhc3MiXQp9Cg==
