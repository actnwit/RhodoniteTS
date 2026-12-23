// src/webgpu/frame/WebGpuRenderPassEncoders.ts
import { hasStencilAspect } from "../pipelines/WebGpuRenderPipelines.js";
import { WebGpuExternalRenderPass } from "./WebGpuExternalRenderPass.js";
var RENDER_PASS_TARGET_KIND_NONE = 0;
var RENDER_PASS_TARGET_KIND_MSAA_RESOLVE = 1;
var RENDER_PASS_TARGET_KIND_FRAMEBUFFER = 2;
var RENDER_PASS_TARGET_KIND_CANVAS = 3;
function setStencilOps(attachment, format, stencilClearValue) {
  if (!hasStencilAspect(format)) {
    return;
  }
  attachment.stencilLoadOp = stencilClearValue != null ? "clear" : "load";
  attachment.stencilStoreOp = "store";
  if (stencilClearValue != null) {
    attachment.stencilClearValue = stencilClearValue;
  }
}
var WebGpuRenderPassEncoders = class _WebGpuRenderPassEncoders {
  constructor(resources) {
    this.$I = -1;
    this.cJ = RENDER_PASS_TARGET_KIND_NONE;
    /** The stencil reference set on the open render pass encoder (a new encoder starts with 0). */
    this.xy = 0;
    this.dJ = [];
    /** Scratch array swapped with `__renderPassEncoderTargetViews` to avoid per-pass allocations. */
    this.eJ = [];
    /**
     * The clear of a render pass that draws nothing, not encoded yet. See clearFrameBuffer().
     * The object is reused to keep the per-frame path free of allocations.
     */
    this.ZI = {
      active: false,
      targetKind: RENDER_PASS_TARGET_KIND_NONE,
      targetViews: [],
      /** The format of the depth view (the last target view), which decides the stencil ops. */
      depthFormat: void 0,
      label: "",
      isColorClear: false,
      isDepthClear: false,
      isStencilClear: false,
      clearColor: { r: 0, g: 0, b: 0, a: 0 },
      clearDepth: 1,
      clearStencil: 0
    };
    /** Whether a render pass recorded since the last submission attaches the current system depth texture. */
    this.jJ = false;
    this.kD = resources;
    this.bJ = new WebGpuExternalRenderPass({
      getResource: (handle) => this.jH(handle),
      getRenderBundles: () => this.kD.getRenderBundles(),
      getCommandEncoder: () => this.kD.getCommandEncoder(),
      getContextCurrentTextureView: () => this.gJ(),
      addTimestampWrites: (renderPassDescriptor) => this.pJ(renderPassDescriptor),
      flushRenderPassWork: () => this.flushRenderPassWork(),
      getRenderPassEncoder: () => this.YI,
      setRenderPassEncoder: (renderPassEncoder) => {
        this.YI = renderPassEncoder;
      },
      endRenderPassEncoder: () => this.hJ()
    });
  }
  get iH() {
    return this.kD.getDeviceWrapper();
  }
  jH(handle) {
    return this.kD.getResource(handle);
  }
  JE() {
    return this.kD.getGpuTimer();
  }
  /** The render pass encoder that is currently open, if any. */
  getRenderPassEncoder() {
    return this.YI;
  }
  /**
   * Defers a depth-only clear of the system depth texture with nothing drawn after it in this frame.
   * The texture is only a render attachment, so its contents can only be observed by later render
   * passes: the clear is deferred to the next render pass that attaches it (see __beginRenderPass).
   */
  deferPendingSystemDepthClearForFlush() {
    const pendingClear = this.ZI;
    if (pendingClear.active && !pendingClear.isColorClear && !pendingClear.isStencilClear && pendingClear.targetKind === RENDER_PASS_TARGET_KIND_CANVAS && pendingClear.targetViews[pendingClear.targetViews.length - 1] === this.kD.getSystemDepthTextureView()) {
      this.fJ = pendingClear.clearDepth;
      this.lJ();
    }
  }
  /** A recreated system depth texture starts empty, so a deferred clear of the old one is dropped. */
  resetDeferredSystemDepthClear() {
    this.fJ = void 0;
  }
  /**
   * Whether commands recorded and not submitted yet (render passes, or the pending clear) attach the current system
   * depth texture, which must then stay alive until they are submitted.
   */
  isSystemDepthTextureReferenced() {
    if (this.jJ) {
      return true;
    }
    const pendingClear = this.ZI;
    const systemDepthTextureView = this.kD.getSystemDepthTextureView();
    return pendingClear.active && pendingClear.targetViews.includes(systemDepthTextureView);
  }
  /** Called after a submission and when the system depth texture is replaced (nothing recorded attaches the new one). */
  resetRecordedSystemDepthTexture() {
    this.jJ = false;
  }
  /** The canvas texture view of the frame is dropped after the frame is submitted. */
  resetContextTextureView() {
    this.kJ = void 0;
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
    const targetViews = this.eJ;
    const targetKind = this.qJ(engine, renderPass, targetViews);
    if (this.YI != null && this._I === renderPass && this.$I === displayIdx && !this.ZI.active && targetKind === this.cJ && _WebGpuRenderPassEncoders.iJ(targetViews, this.dJ)) {
      this.mJ(renderPass);
      return;
    }
    let mergePendingClear = false;
    const pendingClear = this.ZI;
    if (pendingClear.active) {
      if (targetKind !== RENDER_PASS_TARGET_KIND_NONE && targetKind === pendingClear.targetKind && _WebGpuRenderPassEncoders.iJ(targetViews, pendingClear.targetViews)) {
        mergePendingClear = true;
      } else {
        this.nJ();
      }
    }
    if (this.YI != null) {
      if (!mergePendingClear && targetKind !== RENDER_PASS_TARGET_KIND_NONE && targetKind === this.cJ && !renderPass.toClearColorBuffer && !renderPass.toClearDepthBuffer && !renderPass.toClearStencilBuffer && _WebGpuRenderPassEncoders.iJ(targetViews, this.dJ)) {
        this._I = renderPass;
        this.$I = displayIdx;
        this.mJ(renderPass);
        return;
      }
      this.hJ();
    }
    this.rJ(engine, renderPass, displayIdx, mergePendingClear);
    if (mergePendingClear) {
      this.lJ();
    }
    if (this.YI != null) {
      this._I = renderPass;
      this.$I = displayIdx;
      this.cJ = targetKind;
      this.mJ(renderPass);
      this.eJ = this.dJ;
      this.dJ = targetViews;
    }
  }
  /**
   * Sets the render pass's stencil reference on the open encoder. Render bundles cannot set it: they draw with the
   * reference of the pass encoder when they are executed, so the bundles batched for the previous reference are
   * executed first.
   */
  mJ(renderPass) {
    const renderPassEncoder = this.YI;
    const reference = renderPass.stencilReference;
    if (renderPassEncoder == null || reference === this.xy) {
      return;
    }
    this.kD.getRenderBundles().executePendingBundles();
    renderPassEncoder.setStencilReference(reference);
    this.xy = reference;
  }
  static iJ(a, b) {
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
  qJ(engine, renderPass, out) {
    var _a;
    out.length = 0;
    const framebuffer = renderPass.getFramebuffer();
    const resolveFramebuffer = renderPass.getResolveFramebuffer();
    const webGpuResources = { get: (handle) => this.jH(handle) };
    if (resolveFramebuffer != null && framebuffer != null) {
      for (let i = 0; i < resolveFramebuffer.colorAttachments.length; i++) {
        const colorAttachment = framebuffer.colorAttachments[i];
        const resolveColorAttachment = resolveFramebuffer.colorAttachments[i];
        out.push(webGpuResources.get(colorAttachment._textureViewAsRenderTargetResourceUid));
        out.push(webGpuResources.get(resolveColorAttachment._textureViewAsRenderTargetResourceUid));
      }
      let depthTextureView = this.kD.getSystemDepthTextureView();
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
    out.push(this.gJ());
    out.push(this.kD.getSystemDepthTextureView());
    return RENDER_PASS_TARGET_KIND_CANVAS;
  }
  /**
   * Returns the attachment for the current canvas texture of this frame.
   *
   * When the browser accepts a GPUTexture where a GPUTextureView is expected (the texture's default
   * view is used), the texture itself is returned. This saves a `createView()` call per frame.
   */
  gJ() {
    let view = this.kJ;
    if (view == null) {
      const texture = this.iH.context.getCurrentTexture();
      view = _WebGpuRenderPassEncoders.sJ(this.iH.gpuDevice) ? texture : texture.createView();
      this.kJ = view;
    }
    return view;
  }
  /**
   * Detects once whether a GPUTexture can be passed as a render pass attachment view.
   * Browsers that do not support it throw a TypeError while converting the descriptor.
   */
  static sJ(gpuDevice) {
    let supported = _WebGpuRenderPassEncoders.oJ;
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
    _WebGpuRenderPassEncoders.oJ = supported;
    return supported;
  }
  /**
   * Begins a render pass on the frame's command encoder. A deferred clear of the system depth
   * texture (see flush()) is applied here to the first render pass that attaches it.
   */
  aJ(renderPassDescriptor) {
    const depthStencilAttachment = renderPassDescriptor.depthStencilAttachment;
    const isSystemDepthTextureAttached = depthStencilAttachment != null && depthStencilAttachment.view === this.kD.getSystemDepthTextureView();
    if (isSystemDepthTextureAttached) {
      this.jJ = true;
    }
    const deferredDepthClearValue = this.fJ;
    if (deferredDepthClearValue !== void 0) {
      if (isSystemDepthTextureAttached) {
        if (depthStencilAttachment.depthLoadOp === "load") {
          depthStencilAttachment.depthLoadOp = "clear";
          depthStencilAttachment.depthClearValue = deferredDepthClearValue;
        }
        this.fJ = void 0;
      }
    }
    this.pJ(renderPassDescriptor);
    this.xy = 0;
    return this.kD.getCommandEncoder().beginRenderPass(renderPassDescriptor);
  }
  /** Lets the GPU timer measure the render pass while a frame is being measured. */
  pJ(renderPassDescriptor) {
    var _a;
    const gpuTimer = this.JE();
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
  nJ() {
    const pendingClear = this.ZI;
    if (!pendingClear.active) {
      return;
    }
    this.hJ();
    const targetViews = pendingClear.targetViews;
    const colorCount = targetViews.length - 1;
    const colorAttachments = [];
    const c = pendingClear.clearColor;
    for (let i = 0; i < colorCount; i++) {
      colorAttachments.push({
        view: targetViews[i],
        clearValue: pendingClear.isColorClear ? { r: c.r, g: c.g, b: c.b, a: c.a } : void 0,
        loadOp: pendingClear.isColorClear ? "clear" : "load",
        storeOp: "store"
      });
    }
    const depthView = targetViews[colorCount];
    let depthStencilAttachment;
    if (depthView != null) {
      depthStencilAttachment = {
        view: depthView,
        depthClearValue: pendingClear.isDepthClear ? pendingClear.clearDepth : void 0,
        depthLoadOp: pendingClear.isDepthClear ? "clear" : "load",
        depthStoreOp: "store"
      };
      setStencilOps(
        depthStencilAttachment,
        pendingClear.depthFormat,
        pendingClear.isStencilClear ? pendingClear.clearStencil : void 0
      );
    }
    const renderPassEncoder = this.aJ({
      colorAttachments,
      depthStencilAttachment,
      label: pendingClear.label
    });
    this.lJ();
    renderPassEncoder.end();
  }
  lJ() {
    const pendingClear = this.ZI;
    pendingClear.active = false;
    pendingClear.targetViews.length = 0;
    pendingClear.depthFormat = void 0;
    pendingClear.isColorClear = false;
    pendingClear.isDepthClear = false;
    pendingClear.isStencilClear = false;
  }
  /**
   * Ends the open render pass (if any) and encodes a pending clear, so that commands can be recorded
   * directly on the command encoder (copies, mipmap generation, external rendering, submission).
   */
  flushRenderPassWork() {
    this.nJ();
    this.hJ();
  }
  /**
   * Ends the open render pass encoder, if any.
   *
   * A pending render bundle encoder is executed into the pass only when it was recorded for the
   * same render pass. Otherwise it belongs to a render pass that is still being recorded (the open
   * encoder is just being kept for merging) and must stay pending.
   */
  hJ() {
    const renderPassEncoder = this.YI;
    if (renderPassEncoder == null) {
      return;
    }
    this.kD.getRenderBundles().executePendingBundles();
    this.kD.getRenderBundles().finishIntoPass(renderPassEncoder, this._I, this.$I);
    renderPassEncoder.end();
    this.YI = void 0;
    this._I = void 0;
    this.$I = -1;
    this.cJ = RENDER_PASS_TARGET_KIND_NONE;
  }
  /**
   * Begins a new render pass encoder for the render pass. The caller must have ended any open encoder.
   */
  rJ(engine, renderPass, displayIdx, mergePendingClear) {
    const framebuffer = renderPass.getFramebuffer();
    const resolveFramebuffer = renderPass.getResolveFramebuffer();
    const pendingClear = mergePendingClear ? this.ZI : void 0;
    let clearValue;
    if (renderPass.toClearColorBuffer) {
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
    if (renderPass.toClearDepthBuffer) {
      depthClearValue = renderPass.clearDepth;
    } else if (pendingClear == null ? void 0 : pendingClear.isDepthClear) {
      depthClearValue = pendingClear.clearDepth;
    }
    let stencilClearValue;
    if (renderPass.toClearStencilBuffer) {
      stencilClearValue = renderPass.clearStencil;
    } else if (pendingClear == null ? void 0 : pendingClear.isStencilClear) {
      stencilClearValue = pendingClear.clearStencil;
    }
    const colorLoadOp = clearValue != null ? "clear" : "load";
    const depthLoadOp = depthClearValue != null ? "clear" : "load";
    const systemDepthFormat = this.iH.systemDepthFormat;
    const webxrSystem = engine._webXRSystemIfEnabled;
    if (resolveFramebuffer != null && framebuffer != null) {
      let depthTextureView = this.kD.getSystemDepthTextureView();
      let depthFormat = systemDepthFormat;
      if (framebuffer.depthAttachment != null) {
        const depthTexture = this.jH(framebuffer.depthAttachment._textureResourceUid);
        if (depthTexture != null) {
          depthTextureView = this.jH(framebuffer.depthAttachment._textureViewResourceUid);
          depthFormat = depthTexture.format;
        }
      }
      const depthStencilAttachment = {
        view: depthTextureView,
        depthClearValue,
        depthLoadOp,
        depthStoreOp: "store"
      };
      setStencilOps(depthStencilAttachment, depthFormat, stencilClearValue);
      const renderPassDescriptor = {
        colorAttachments: [],
        depthStencilAttachment,
        label: renderPass.uniqueName
      };
      const colorAttachments = [];
      for (let i = 0; i < resolveFramebuffer.colorAttachments.length; i++) {
        const colorAttachment = framebuffer.colorAttachments[i];
        const resolveColorAttachment = resolveFramebuffer.colorAttachments[i];
        const textureView = this.jH(colorAttachment._textureViewAsRenderTargetResourceUid);
        let resolveTextureView = this.jH(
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
      this.YI = this.aJ(renderPassDescriptor);
    } else if (framebuffer != null) {
      let depthTextureView;
      let depthFormat;
      if (framebuffer.depthAttachment != null) {
        const depthTexture = this.jH(framebuffer.depthAttachment._textureResourceUid);
        if (depthTexture != null) {
          depthTextureView = this.jH(
            framebuffer.depthAttachment._textureViewAsRenderTargetResourceUid
          );
          depthFormat = depthTexture.format;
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
        setStencilOps(depthStencilAttachment, depthFormat, stencilClearValue);
      }
      const renderPassDescriptor = {
        colorAttachments: [],
        depthStencilAttachment,
        label: renderPass.uniqueName
      };
      const colorAttachments = [];
      for (let colorAttachment of framebuffer.colorAttachments) {
        const textureView = this.jH(colorAttachment._textureViewAsRenderTargetResourceUid);
        colorAttachments.push({
          view: textureView,
          clearValue,
          loadOp: colorLoadOp,
          storeOp: "store"
        });
      }
      renderPassDescriptor.colorAttachments = colorAttachments;
      this.YI = this.aJ(renderPassDescriptor);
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
      setStencilOps(depthStencilAttachment, subImage.depthStencilTexture.format, stencilClearValue);
      const renderPassDescriptor = {
        colorAttachments,
        depthStencilAttachment
      };
      this.YI = this.aJ(renderPassDescriptor);
    } else {
      const renderPassDescriptor = {
        colorAttachments: [
          {
            view: this.gJ(),
            clearValue,
            loadOp: colorLoadOp,
            storeOp: "store"
          }
        ],
        depthStencilAttachment: {
          view: this.kD.getSystemDepthTextureView(),
          depthClearValue,
          depthLoadOp,
          depthStoreOp: "store"
        },
        label: renderPass.uniqueName
      };
      setStencilOps(renderPassDescriptor.depthStencilAttachment, systemDepthFormat, stencilClearValue);
      this.YI = this.aJ(renderPassDescriptor);
    }
  }
  /** The format of the depth view that __collectRenderPassTargetViews collects for the render pass, if any. */
  tJ(renderPass, targetKind) {
    var _a, _b;
    if (targetKind === RENDER_PASS_TARGET_KIND_CANVAS) {
      return this.iH.systemDepthFormat;
    }
    const depthAttachment = (_a = renderPass.getFramebuffer()) == null ? void 0 : _a.depthAttachment;
    if (depthAttachment == null) {
      return void 0;
    }
    return (_b = this.jH(depthAttachment._textureResourceUid)) == null ? void 0 : _b.format;
  }
  /**
   * Whether the depth buffer that a clear of the render pass would attach has a stencil. A framebuffer without a depth
   * attachment has none: the system depth buffer that an MSAA pass attaches then is not its.
   */
  uJ(renderPass) {
    const framebuffer = renderPass.getFramebuffer();
    if (framebuffer == null) {
      return hasStencilAspect(this.iH.systemDepthFormat);
    }
    const depthAttachment = framebuffer.depthAttachment;
    if (depthAttachment == null) {
      return false;
    }
    const depthTexture = this.jH(depthAttachment._textureResourceUid);
    return depthTexture == null || hasStencilAspect(depthTexture.format);
  }
  /**
   * Clears the framebuffer with the specified clear values.
   * This method is executed when the render pass has no entities to render,
   * but still needs to perform clear operations.
   *
   * @param renderPass - The render pass containing clear settings and target framebuffer
   */
  clearFrameBuffer(engine, renderPass, displayIdx) {
    if (this._I === renderPass) {
      this._I = void 0;
      this.$I = -1;
    }
    if (renderPass.entities.length > 0) {
      return;
    }
    const toClearStencil = renderPass.toClearStencilBuffer && this.uJ(renderPass);
    if (!renderPass.toClearColorBuffer && !renderPass.toClearDepthBuffer && !toClearStencil) {
      return;
    }
    const webXRSystem = engine._webXRSystemIfEnabled;
    const isXrTarget = renderPass.getFramebuffer() == null && (webXRSystem == null ? void 0 : webXRSystem.isWebXRMode) && renderPass.isOutputForVr;
    if (renderPass.getResolveFramebuffer() == null && !isXrTarget) {
      const targetViews = this.eJ;
      const targetKind = this.qJ(engine, renderPass, targetViews);
      const pendingClear = this.ZI;
      if (pendingClear.active) {
        if (targetKind !== pendingClear.targetKind || !_WebGpuRenderPassEncoders.iJ(targetViews, pendingClear.targetViews)) {
          this.nJ();
        }
      }
      if (!pendingClear.active) {
        pendingClear.active = true;
        pendingClear.targetKind = targetKind;
        pendingClear.depthFormat = this.tJ(renderPass, targetKind);
        pendingClear.label = renderPass.uniqueName;
        this.eJ = pendingClear.targetViews;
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
      if (toClearStencil) {
        pendingClear.isStencilClear = true;
        pendingClear.clearStencil = renderPass.clearStencil;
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
          const textureView = this.jH(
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
          view: this.gJ(),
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
    if (renderPass.toClearDepthBuffer || toClearStencil) {
      const depthLoadOp = renderPass.toClearDepthBuffer ? "clear" : "load";
      const stencilClearValue = toClearStencil ? renderPass.clearStencil : void 0;
      const framebuffer = renderPass.getFramebuffer();
      let depthFormat;
      if (framebuffer != null && framebuffer.depthAttachment != null) {
        const depthTextureView = this.jH(
          framebuffer.depthAttachment._textureViewAsRenderTargetResourceUid
        );
        depthFormat = this.jH(framebuffer.depthAttachment._textureResourceUid).format;
        depthStencilAttachment = {
          view: depthTextureView,
          depthClearValue: renderPass.clearDepth,
          depthLoadOp,
          depthStoreOp: "store"
        };
      } else if ((webxrSystem == null ? void 0 : webxrSystem.isWebXRMode) && renderPass.isOutputForVr) {
        const view = engine.engineState.xrPoseWebGPU.views[displayIdx];
        const subImage = engine.engineState.xrGpuBinding.getViewSubImage(
          engine.engineState.xrProjectionLayerWebGPU,
          view
        );
        depthFormat = subImage.depthStencilTexture.format;
        depthStencilAttachment = {
          view: subImage.depthStencilTexture.createView(subImage.getViewDescriptor()),
          depthClearValue: renderPass.clearDepth,
          depthLoadOp,
          depthStoreOp: "store"
        };
      } else {
        depthFormat = this.iH.systemDepthFormat;
        depthStencilAttachment = {
          view: this.kD.getSystemDepthTextureView(),
          depthClearValue: renderPass.clearDepth,
          depthLoadOp,
          depthStoreOp: "store"
        };
      }
      setStencilOps(depthStencilAttachment, depthFormat, stencilClearValue);
    }
    const renderPassDescriptor = {
      colorAttachments,
      depthStencilAttachment,
      label: renderPass.uniqueName
    };
    const passEncoder = this.aJ(renderPassDescriptor);
    passEncoder.end();
  }
  getEffekseerRenderPassOptions(engine, renderPass, displayIdx = 0) {
    return this.bJ.getEffekseerRenderPassOptions(engine, renderPass, displayIdx);
  }
  getOrCreateRenderPassEncoderForEffekseerExternalRendering(engine, renderPass, displayIdx) {
    return this.bJ.getOrCreateRenderPassEncoderForEffekseerExternalRendering(
      engine,
      renderPass,
      displayIdx
    );
  }
  endRenderPassEncoderForExternalRendering() {
    this.bJ.endRenderPassEncoderForExternalRendering();
  }
};
export {
  WebGpuRenderPassEncoders
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdwdS9mcmFtZS9XZWJHcHVSZW5kZXJQYXNzRW5jb2RlcnMudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB0eXBlIHsgUmVuZGVyUGFzcyB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvUmVuZGVyUGFzcyc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgdHlwZSB7IFJlbmRlckJ1ZmZlciB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vdGV4dHVyZXMvUmVuZGVyQnVmZmVyJztcbmltcG9ydCB0eXBlIHsgV2ViR1BVUmVzb3VyY2VIYW5kbGUgfSBmcm9tICcuLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgdHlwZSB7IFdlYkdwdURldmljZVdyYXBwZXIgfSBmcm9tICcuLi9jb250ZXh0L1dlYkdwdURldmljZVdyYXBwZXInO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVSZW5kZXJCdW5kbGVzIH0gZnJvbSAnLi4vZHJhdy9XZWJHcHVSZW5kZXJCdW5kbGVzJztcbmltcG9ydCB7IGhhc1N0ZW5jaWxBc3BlY3QgfSBmcm9tICcuLi9waXBlbGluZXMvV2ViR3B1UmVuZGVyUGlwZWxpbmVzJztcbmltcG9ydCB0eXBlIHsgV2ViR3B1UmVzb3VyY2UgfSBmcm9tICcuLi9yZXNvdXJjZXMvV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5JztcbmltcG9ydCB7IFdlYkdwdUV4dGVybmFsUmVuZGVyUGFzcyB9IGZyb20gJy4vV2ViR3B1RXh0ZXJuYWxSZW5kZXJQYXNzJztcbmltcG9ydCB0eXBlIHsgV2ViR3B1R3B1VGltZXIgfSBmcm9tICcuL1dlYkdwdUdwdVRpbWVyJztcblxuLy8gS2luZHMgb2YgYXR0YWNobWVudCBzZXRzIGEgcmVuZGVyIHBhc3MgZW5jb2RlciBjYW4gdGFyZ2V0LiBSZW5kZXIgcGFzc2VzIGFyZSBtZXJnZWQgaW50byBhblxuLy8gb3BlbiBlbmNvZGVyIG9ubHkgd2hlbiBib3RoIHRoZSBraW5kIGFuZCBldmVyeSBhdHRhY2htZW50IHZpZXcgbWF0Y2guXG5jb25zdCBSRU5ERVJfUEFTU19UQVJHRVRfS0lORF9OT05FID0gMDtcbmNvbnN0IFJFTkRFUl9QQVNTX1RBUkdFVF9LSU5EX01TQUFfUkVTT0xWRSA9IDE7XG5jb25zdCBSRU5ERVJfUEFTU19UQVJHRVRfS0lORF9GUkFNRUJVRkZFUiA9IDI7XG5jb25zdCBSRU5ERVJfUEFTU19UQVJHRVRfS0lORF9DQU5WQVMgPSAzO1xuXG4vKipcbiAqIEFkZHMgdGhlIHN0ZW5jaWwgb3BzIHRvIGEgZGVwdGgtc3RlbmNpbCBhdHRhY2htZW50IHdob3NlIGZvcm1hdCBoYXMgYSBzdGVuY2lsIGFzcGVjdCAoV2ViR1BVIHJlcXVpcmVzIHRoZW0gdGhlcmVcbiAqIGFuZCBmb3JiaWRzIHRoZW0gZWxzZXdoZXJlKS4gVGhlIHN0ZW5jaWwgaXMgY2xlYXJlZCB3aGVuIGEgY2xlYXIgdmFsdWUgaXMgZ2l2ZW4gYW5kIGtlcHQgb3RoZXJ3aXNlLlxuICovXG5mdW5jdGlvbiBzZXRTdGVuY2lsT3BzKFxuICBhdHRhY2htZW50OiBHUFVSZW5kZXJQYXNzRGVwdGhTdGVuY2lsQXR0YWNobWVudCxcbiAgZm9ybWF0OiBHUFVUZXh0dXJlRm9ybWF0LFxuICBzdGVuY2lsQ2xlYXJWYWx1ZTogbnVtYmVyIHwgdW5kZWZpbmVkXG4pIHtcbiAgaWYgKCFoYXNTdGVuY2lsQXNwZWN0KGZvcm1hdCkpIHtcbiAgICByZXR1cm47XG4gIH1cbiAgYXR0YWNobWVudC5zdGVuY2lsTG9hZE9wID0gc3RlbmNpbENsZWFyVmFsdWUgIT0gbnVsbCA/ICdjbGVhcicgOiAnbG9hZCc7XG4gIGF0dGFjaG1lbnQuc3RlbmNpbFN0b3JlT3AgPSAnc3RvcmUnO1xuICBpZiAoc3RlbmNpbENsZWFyVmFsdWUgIT0gbnVsbCkge1xuICAgIGF0dGFjaG1lbnQuc3RlbmNpbENsZWFyVmFsdWUgPSBzdGVuY2lsQ2xlYXJWYWx1ZTtcbiAgfVxufVxuXG4vKipcbiAqIFdoYXQgYFdlYkdwdVJlbmRlclBhc3NFbmNvZGVyc2AgbmVlZHMgZnJvbSB0aGUgcmVzb3VyY2UgcmVwb3NpdG9yeSB0aGF0IG93bnMgaXQuXG4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgV2ViR3B1UmVuZGVyUGFzc0VuY29kZXJSZXNvdXJjZXMge1xuICAvKiogVGhlIGRldmljZSB3cmFwcGVyLCB3aGljaCBpcyBzZXQgd2hlbiB0aGUgcmVwb3NpdG9yeSBpcyBnaXZlbiBhIGRldmljZS4gKi9cbiAgZ2V0RGV2aWNlV3JhcHBlcigpOiBXZWJHcHVEZXZpY2VXcmFwcGVyIHwgdW5kZWZpbmVkO1xuICAvKiogVGhlIGNvbW1hbmQgZW5jb2RlciBvZiB0aGUgZnJhbWUuICovXG4gIGdldENvbW1hbmRFbmNvZGVyKCk6IEdQVUNvbW1hbmRFbmNvZGVyIHwgdW5kZWZpbmVkO1xuICAvKiogUmV0dXJucyB0aGUgV2ViR1BVIG9iamVjdCBvZiBhIHJlc291cmNlIGhhbmRsZS4gKi9cbiAgZ2V0UmVzb3VyY2UoaGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSk6IFdlYkdwdVJlc291cmNlIHwgdW5kZWZpbmVkO1xuICAvKiogVGhlIGRlcHRoIHRleHR1cmUgdmlldyB0aGUgZW5naW5lIHJlbmRlcnMgdGhlIHNjZW5lIGludG8gYmVmb3JlIHByZXNlbnRpbmcgaXQuICovXG4gIGdldFN5c3RlbURlcHRoVGV4dHVyZVZpZXcoKTogR1BVVGV4dHVyZVZpZXcgfCB1bmRlZmluZWQ7XG4gIC8qKiBUaGUgR1BVIHRpbWVyIHRoYXQgbWVhc3VyZXMgdGhlIHJlbmRlciBwYXNzZXMsIHdoZW4gYSBmcmFtZSBpcyBiZWluZyBtZWFzdXJlZC4gKi9cbiAgZ2V0R3B1VGltZXIoKTogV2ViR3B1R3B1VGltZXIgfCB1bmRlZmluZWQ7XG4gIC8qKiBUaGUgcmVuZGVyIGJ1bmRsZXMgcmVjb3JkZWQgZm9yIHRoZSByZW5kZXIgcGFzc2VzLiAqL1xuICBnZXRSZW5kZXJCdW5kbGVzKCk6IFdlYkdwdVJlbmRlckJ1bmRsZXM7XG59XG5cbi8qKlxuICogQmVnaW5zIGFuZCBlbmRzIHRoZSByZW5kZXIgcGFzc2VzIG9mIHRoZSBXZWJHUFUgYmFja2VuZCwgbWVyZ2VzIHRoZSBwYXNzZXMgdGhhdCB0YXJnZXQgdGhlIHNhbWVcbiAqIGF0dGFjaG1lbnRzIGludG8gb25lIGVuY29kZXIsIGFuZCBkZWZlcnMgdGhlIGNsZWFycyBvZiBwYXNzZXMgdGhhdCBkcmF3IG5vdGhpbmcuXG4gKlxuICogT3duZWQgYnkgYFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeWAsIHdoaWNoIGV4cG9zZXMgdGhlc2Ugb3BlcmF0aW9ucyB0aHJvdWdoIGl0cyBwdWJsaWMgbWV0aG9kcy5cbiAqL1xuZXhwb3J0IGNsYXNzIFdlYkdwdVJlbmRlclBhc3NFbmNvZGVycyB7XG4gIHByaXZhdGUgX19yZXNvdXJjZXM6IFdlYkdwdVJlbmRlclBhc3NFbmNvZGVyUmVzb3VyY2VzO1xuICBwcml2YXRlIF9fZXh0ZXJuYWxSZW5kZXJQYXNzOiBXZWJHcHVFeHRlcm5hbFJlbmRlclBhc3M7XG4gIHByaXZhdGUgX19yZW5kZXJQYXNzRW5jb2Rlcj86IEdQVVJlbmRlclBhc3NFbmNvZGVyO1xuICBwcml2YXRlIF9fcmVuZGVyUGFzc0VuY29kZXJPd25lcj86IFJlbmRlclBhc3M7XG4gIHByaXZhdGUgX19yZW5kZXJQYXNzRW5jb2RlckRpc3BsYXlJZHggPSAtMTtcbiAgcHJpdmF0ZSBfX3JlbmRlclBhc3NFbmNvZGVyVGFyZ2V0S2luZCA9IFJFTkRFUl9QQVNTX1RBUkdFVF9LSU5EX05PTkU7XG4gIC8qKiBUaGUgc3RlbmNpbCByZWZlcmVuY2Ugc2V0IG9uIHRoZSBvcGVuIHJlbmRlciBwYXNzIGVuY29kZXIgKGEgbmV3IGVuY29kZXIgc3RhcnRzIHdpdGggMCkuICovXG4gIHByaXZhdGUgX19zdGVuY2lsUmVmZXJlbmNlID0gMDtcbiAgcHJpdmF0ZSBfX3JlbmRlclBhc3NFbmNvZGVyVGFyZ2V0Vmlld3M6IChHUFVUZXh0dXJlVmlldyB8IHVuZGVmaW5lZClbXSA9IFtdO1xuICAvKiogU2NyYXRjaCBhcnJheSBzd2FwcGVkIHdpdGggYF9fcmVuZGVyUGFzc0VuY29kZXJUYXJnZXRWaWV3c2AgdG8gYXZvaWQgcGVyLXBhc3MgYWxsb2NhdGlvbnMuICovXG4gIHByaXZhdGUgX19jYW5kaWRhdGVSZW5kZXJQYXNzVGFyZ2V0Vmlld3M6IChHUFVUZXh0dXJlVmlldyB8IHVuZGVmaW5lZClbXSA9IFtdO1xuICAvKipcbiAgICogVGhlIGNsZWFyIG9mIGEgcmVuZGVyIHBhc3MgdGhhdCBkcmF3cyBub3RoaW5nLCBub3QgZW5jb2RlZCB5ZXQuIFNlZSBjbGVhckZyYW1lQnVmZmVyKCkuXG4gICAqIFRoZSBvYmplY3QgaXMgcmV1c2VkIHRvIGtlZXAgdGhlIHBlci1mcmFtZSBwYXRoIGZyZWUgb2YgYWxsb2NhdGlvbnMuXG4gICAqL1xuICBwcml2YXRlIF9fcGVuZGluZ0NsZWFyID0ge1xuICAgIGFjdGl2ZTogZmFsc2UsXG4gICAgdGFyZ2V0S2luZDogUkVOREVSX1BBU1NfVEFSR0VUX0tJTkRfTk9ORSxcbiAgICB0YXJnZXRWaWV3czogW10gYXMgKEdQVVRleHR1cmVWaWV3IHwgdW5kZWZpbmVkKVtdLFxuICAgIC8qKiBUaGUgZm9ybWF0IG9mIHRoZSBkZXB0aCB2aWV3ICh0aGUgbGFzdCB0YXJnZXQgdmlldyksIHdoaWNoIGRlY2lkZXMgdGhlIHN0ZW5jaWwgb3BzLiAqL1xuICAgIGRlcHRoRm9ybWF0OiB1bmRlZmluZWQgYXMgR1BVVGV4dHVyZUZvcm1hdCB8IHVuZGVmaW5lZCxcbiAgICBsYWJlbDogJycsXG4gICAgaXNDb2xvckNsZWFyOiBmYWxzZSxcbiAgICBpc0RlcHRoQ2xlYXI6IGZhbHNlLFxuICAgIGlzU3RlbmNpbENsZWFyOiBmYWxzZSxcbiAgICBjbGVhckNvbG9yOiB7IHI6IDAsIGc6IDAsIGI6IDAsIGE6IDAgfSxcbiAgICBjbGVhckRlcHRoOiAxLFxuICAgIGNsZWFyU3RlbmNpbDogMCxcbiAgfTtcbiAgLyoqIFdoZXRoZXIgYSByZW5kZXIgcGFzcyByZWNvcmRlZCBzaW5jZSB0aGUgbGFzdCBzdWJtaXNzaW9uIGF0dGFjaGVzIHRoZSBjdXJyZW50IHN5c3RlbSBkZXB0aCB0ZXh0dXJlLiAqL1xuICBwcml2YXRlIF9faXNTeXN0ZW1EZXB0aFRleHR1cmVSZWNvcmRlZCA9IGZhbHNlO1xuICAvKiogQSBkZXB0aCBjbGVhciBvZiB0aGUgc3lzdGVtIGRlcHRoIHRleHR1cmUgZGVmZXJyZWQgdG8gdGhlIG5leHQgcmVuZGVyIHBhc3MgYXR0YWNoaW5nIGl0LiBTZWUgZmx1c2goKS4gKi9cbiAgcHJpdmF0ZSBfX2RlZmVycmVkU3lzdGVtRGVwdGhDbGVhclZhbHVlOiBudW1iZXIgfCB1bmRlZmluZWQ7XG4gIC8qKiBUaGUgY2FudmFzIHRleHR1cmUgdmlldyBvZiB0aGlzIGZyYW1lLCBjcmVhdGVkIG9uY2UgYW5kIGludmFsaWRhdGVkIGFmdGVyIHRoZSBmcmFtZSBpcyBzdWJtaXR0ZWQuICovXG4gIHByaXZhdGUgX19jb250ZXh0Q3VycmVudFRleHR1cmVWaWV3PzogR1BVVGV4dHVyZVZpZXc7XG4gIHByaXZhdGUgc3RhdGljIF9fdGV4dHVyZUFzQXR0YWNobWVudFZpZXdTdXBwb3J0OiBib29sZWFuIHwgdW5kZWZpbmVkO1xuXG4gIGNvbnN0cnVjdG9yKHJlc291cmNlczogV2ViR3B1UmVuZGVyUGFzc0VuY29kZXJSZXNvdXJjZXMpIHtcbiAgICB0aGlzLl9fcmVzb3VyY2VzID0gcmVzb3VyY2VzO1xuICAgIHRoaXMuX19leHRlcm5hbFJlbmRlclBhc3MgPSBuZXcgV2ViR3B1RXh0ZXJuYWxSZW5kZXJQYXNzKHtcbiAgICAgIGdldFJlc291cmNlOiBoYW5kbGUgPT4gdGhpcy5fX2dldFJlc291cmNlKGhhbmRsZSksXG4gICAgICBnZXRSZW5kZXJCdW5kbGVzOiAoKSA9PiB0aGlzLl9fcmVzb3VyY2VzLmdldFJlbmRlckJ1bmRsZXMoKSxcbiAgICAgIGdldENvbW1hbmRFbmNvZGVyOiAoKSA9PiB0aGlzLl9fcmVzb3VyY2VzLmdldENvbW1hbmRFbmNvZGVyKCksXG4gICAgICBnZXRDb250ZXh0Q3VycmVudFRleHR1cmVWaWV3OiAoKSA9PiB0aGlzLl9fZ2V0Q29udGV4dEN1cnJlbnRUZXh0dXJlVmlldygpLFxuICAgICAgYWRkVGltZXN0YW1wV3JpdGVzOiByZW5kZXJQYXNzRGVzY3JpcHRvciA9PiB0aGlzLl9fYWRkVGltZXN0YW1wV3JpdGVzKHJlbmRlclBhc3NEZXNjcmlwdG9yKSxcbiAgICAgIGZsdXNoUmVuZGVyUGFzc1dvcms6ICgpID0+IHRoaXMuZmx1c2hSZW5kZXJQYXNzV29yaygpLFxuICAgICAgZ2V0UmVuZGVyUGFzc0VuY29kZXI6ICgpID0+IHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlcixcbiAgICAgIHNldFJlbmRlclBhc3NFbmNvZGVyOiByZW5kZXJQYXNzRW5jb2RlciA9PiB7XG4gICAgICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlciA9IHJlbmRlclBhc3NFbmNvZGVyO1xuICAgICAgfSxcbiAgICAgIGVuZFJlbmRlclBhc3NFbmNvZGVyOiAoKSA9PiB0aGlzLl9fZW5kUmVuZGVyUGFzc0VuY29kZXIoKSxcbiAgICB9KTtcbiAgfVxuXG4gIHByaXZhdGUgZ2V0IF9fd2ViR3B1RGV2aWNlV3JhcHBlcigpOiBXZWJHcHVEZXZpY2VXcmFwcGVyIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3Jlc291cmNlcy5nZXREZXZpY2VXcmFwcGVyKCk7XG4gIH1cblxuICBwcml2YXRlIF9fZ2V0UmVzb3VyY2UoaGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSk6IFdlYkdwdVJlc291cmNlIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3Jlc291cmNlcy5nZXRSZXNvdXJjZShoYW5kbGUpO1xuICB9XG5cbiAgcHJpdmF0ZSBfX2dldEdwdVRpbWVyKCk6IFdlYkdwdUdwdVRpbWVyIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3Jlc291cmNlcy5nZXRHcHVUaW1lcigpO1xuICB9XG5cbiAgLyoqIFRoZSByZW5kZXIgcGFzcyBlbmNvZGVyIHRoYXQgaXMgY3VycmVudGx5IG9wZW4sIGlmIGFueS4gKi9cbiAgZ2V0UmVuZGVyUGFzc0VuY29kZXIoKTogR1BVUmVuZGVyUGFzc0VuY29kZXIgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXI7XG4gIH1cblxuICAvKipcbiAgICogRGVmZXJzIGEgZGVwdGgtb25seSBjbGVhciBvZiB0aGUgc3lzdGVtIGRlcHRoIHRleHR1cmUgd2l0aCBub3RoaW5nIGRyYXduIGFmdGVyIGl0IGluIHRoaXMgZnJhbWUuXG4gICAqIFRoZSB0ZXh0dXJlIGlzIG9ubHkgYSByZW5kZXIgYXR0YWNobWVudCwgc28gaXRzIGNvbnRlbnRzIGNhbiBvbmx5IGJlIG9ic2VydmVkIGJ5IGxhdGVyIHJlbmRlclxuICAgKiBwYXNzZXM6IHRoZSBjbGVhciBpcyBkZWZlcnJlZCB0byB0aGUgbmV4dCByZW5kZXIgcGFzcyB0aGF0IGF0dGFjaGVzIGl0IChzZWUgX19iZWdpblJlbmRlclBhc3MpLlxuICAgKi9cbiAgZGVmZXJQZW5kaW5nU3lzdGVtRGVwdGhDbGVhckZvckZsdXNoKCkge1xuICAgIGNvbnN0IHBlbmRpbmdDbGVhciA9IHRoaXMuX19wZW5kaW5nQ2xlYXI7XG4gICAgaWYgKFxuICAgICAgcGVuZGluZ0NsZWFyLmFjdGl2ZSAmJlxuICAgICAgIXBlbmRpbmdDbGVhci5pc0NvbG9yQ2xlYXIgJiZcbiAgICAgICFwZW5kaW5nQ2xlYXIuaXNTdGVuY2lsQ2xlYXIgJiZcbiAgICAgIHBlbmRpbmdDbGVhci50YXJnZXRLaW5kID09PSBSRU5ERVJfUEFTU19UQVJHRVRfS0lORF9DQU5WQVMgJiZcbiAgICAgIHBlbmRpbmdDbGVhci50YXJnZXRWaWV3c1twZW5kaW5nQ2xlYXIudGFyZ2V0Vmlld3MubGVuZ3RoIC0gMV0gPT09IHRoaXMuX19yZXNvdXJjZXMuZ2V0U3lzdGVtRGVwdGhUZXh0dXJlVmlldygpXG4gICAgKSB7XG4gICAgICB0aGlzLl9fZGVmZXJyZWRTeXN0ZW1EZXB0aENsZWFyVmFsdWUgPSBwZW5kaW5nQ2xlYXIuY2xlYXJEZXB0aDtcbiAgICAgIHRoaXMuX19yZXNldFBlbmRpbmdDbGVhcigpO1xuICAgIH1cbiAgfVxuXG4gIC8qKiBBIHJlY3JlYXRlZCBzeXN0ZW0gZGVwdGggdGV4dHVyZSBzdGFydHMgZW1wdHksIHNvIGEgZGVmZXJyZWQgY2xlYXIgb2YgdGhlIG9sZCBvbmUgaXMgZHJvcHBlZC4gKi9cbiAgcmVzZXREZWZlcnJlZFN5c3RlbURlcHRoQ2xlYXIoKSB7XG4gICAgdGhpcy5fX2RlZmVycmVkU3lzdGVtRGVwdGhDbGVhclZhbHVlID0gdW5kZWZpbmVkO1xuICB9XG5cbiAgLyoqXG4gICAqIFdoZXRoZXIgY29tbWFuZHMgcmVjb3JkZWQgYW5kIG5vdCBzdWJtaXR0ZWQgeWV0IChyZW5kZXIgcGFzc2VzLCBvciB0aGUgcGVuZGluZyBjbGVhcikgYXR0YWNoIHRoZSBjdXJyZW50IHN5c3RlbVxuICAgKiBkZXB0aCB0ZXh0dXJlLCB3aGljaCBtdXN0IHRoZW4gc3RheSBhbGl2ZSB1bnRpbCB0aGV5IGFyZSBzdWJtaXR0ZWQuXG4gICAqL1xuICBpc1N5c3RlbURlcHRoVGV4dHVyZVJlZmVyZW5jZWQoKTogYm9vbGVhbiB7XG4gICAgaWYgKHRoaXMuX19pc1N5c3RlbURlcHRoVGV4dHVyZVJlY29yZGVkKSB7XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG4gICAgY29uc3QgcGVuZGluZ0NsZWFyID0gdGhpcy5fX3BlbmRpbmdDbGVhcjtcbiAgICBjb25zdCBzeXN0ZW1EZXB0aFRleHR1cmVWaWV3ID0gdGhpcy5fX3Jlc291cmNlcy5nZXRTeXN0ZW1EZXB0aFRleHR1cmVWaWV3KCk7XG4gICAgcmV0dXJuIHBlbmRpbmdDbGVhci5hY3RpdmUgJiYgcGVuZGluZ0NsZWFyLnRhcmdldFZpZXdzLmluY2x1ZGVzKHN5c3RlbURlcHRoVGV4dHVyZVZpZXcpO1xuICB9XG5cbiAgLyoqIENhbGxlZCBhZnRlciBhIHN1Ym1pc3Npb24gYW5kIHdoZW4gdGhlIHN5c3RlbSBkZXB0aCB0ZXh0dXJlIGlzIHJlcGxhY2VkIChub3RoaW5nIHJlY29yZGVkIGF0dGFjaGVzIHRoZSBuZXcgb25lKS4gKi9cbiAgcmVzZXRSZWNvcmRlZFN5c3RlbURlcHRoVGV4dHVyZSgpIHtcbiAgICB0aGlzLl9faXNTeXN0ZW1EZXB0aFRleHR1cmVSZWNvcmRlZCA9IGZhbHNlO1xuICB9XG5cbiAgLyoqIFRoZSBjYW52YXMgdGV4dHVyZSB2aWV3IG9mIHRoZSBmcmFtZSBpcyBkcm9wcGVkIGFmdGVyIHRoZSBmcmFtZSBpcyBzdWJtaXR0ZWQuICovXG4gIHJlc2V0Q29udGV4dFRleHR1cmVWaWV3KCkge1xuICAgIHRoaXMuX19jb250ZXh0Q3VycmVudFRleHR1cmVWaWV3ID0gdW5kZWZpbmVkO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSByZW5kZXIgcGFzcyBlbmNvZGVyIGZvciBpbW1lZGlhdGUgcmVuZGVyaW5nIGNvbW1hbmRzLlxuICAgKiBUaGlzIGVuY29kZXIgaXMgdXNlZCBmb3IgcmVjb3JkaW5nIHJlbmRlcmluZyBjb21tYW5kcyB0aGF0IHdpbGwgYmUgZXhlY3V0ZWQgaW1tZWRpYXRlbHkuXG4gICAqXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlXG4gICAqIEBwYXJhbSByZW5kZXJQYXNzIC0gVGhlIHJlbmRlciBwYXNzIGNvbmZpZ3VyYXRpb24gaW5jbHVkaW5nIHRhcmdldHMgYW5kIGNsZWFyIHZhbHVlc1xuICAgKiBAcGFyYW0gZGlzcGxheUlkeCAtIFRoZSBkaXNwbGF5IGluZGV4IGZvciBzdGVyZW8gcmVuZGVyaW5nICgwIGZvciBsZWZ0IGV5ZSwgMSBmb3IgcmlnaHQgZXllKVxuICAgKi9cbiAgY3JlYXRlUmVuZGVyUGFzc0VuY29kZXIoZW5naW5lOiBFbmdpbmUsIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsIGRpc3BsYXlJZHg6IG51bWJlcikge1xuICAgIGNvbnN0IHRhcmdldFZpZXdzID0gdGhpcy5fX2NhbmRpZGF0ZVJlbmRlclBhc3NUYXJnZXRWaWV3cztcbiAgICBjb25zdCB0YXJnZXRLaW5kID0gdGhpcy5fX2NvbGxlY3RSZW5kZXJQYXNzVGFyZ2V0Vmlld3MoZW5naW5lLCByZW5kZXJQYXNzLCB0YXJnZXRWaWV3cyk7XG4gICAgLy8gVGhlIHJlbmRlciBwYXNzIGtlZXBzIGl0cyBvcGVuIGVuY29kZXIgb25seSB3aGlsZSBpdCBzdGlsbCB0YXJnZXRzIHRoZSBlbmNvZGVyJ3MgYXR0YWNobWVudHM6IHJldGFyZ2V0ZWQgKGUuZy5cbiAgICAvLyB0byBhbm90aGVyIGZyYW1lYnVmZmVyKSwgaXQgYmVnaW5zIGEgbmV3IG9uZSwgc28gdGhhdCBpdCBuZWl0aGVyIGRyYXdzIGludG8gbm9yIHNldHMgdGhlIHN0ZW5jaWwgcmVmZXJlbmNlIG9mXG4gICAgLy8gdGhlIHByZXZpb3VzIHRhcmdldC5cbiAgICBpZiAoXG4gICAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXIgIT0gbnVsbCAmJlxuICAgICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyT3duZXIgPT09IHJlbmRlclBhc3MgJiZcbiAgICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlckRpc3BsYXlJZHggPT09IGRpc3BsYXlJZHggJiZcbiAgICAgICF0aGlzLl9fcGVuZGluZ0NsZWFyLmFjdGl2ZSAmJlxuICAgICAgdGFyZ2V0S2luZCA9PT0gdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyVGFyZ2V0S2luZCAmJlxuICAgICAgV2ViR3B1UmVuZGVyUGFzc0VuY29kZXJzLl9faXNTYW1lVGFyZ2V0Vmlld3ModGFyZ2V0Vmlld3MsIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlclRhcmdldFZpZXdzKVxuICAgICkge1xuICAgICAgdGhpcy5fX2FwcGx5U3RlbmNpbFJlZmVyZW5jZShyZW5kZXJQYXNzKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBsZXQgbWVyZ2VQZW5kaW5nQ2xlYXIgPSBmYWxzZTtcbiAgICBjb25zdCBwZW5kaW5nQ2xlYXIgPSB0aGlzLl9fcGVuZGluZ0NsZWFyO1xuICAgIGlmIChwZW5kaW5nQ2xlYXIuYWN0aXZlKSB7XG4gICAgICBpZiAoXG4gICAgICAgIHRhcmdldEtpbmQgIT09IFJFTkRFUl9QQVNTX1RBUkdFVF9LSU5EX05PTkUgJiZcbiAgICAgICAgdGFyZ2V0S2luZCA9PT0gcGVuZGluZ0NsZWFyLnRhcmdldEtpbmQgJiZcbiAgICAgICAgV2ViR3B1UmVuZGVyUGFzc0VuY29kZXJzLl9faXNTYW1lVGFyZ2V0Vmlld3ModGFyZ2V0Vmlld3MsIHBlbmRpbmdDbGVhci50YXJnZXRWaWV3cylcbiAgICAgICkge1xuICAgICAgICAvLyBOb3RoaW5nIGhhcyBiZWVuIGVuY29kZWQgYmV0d2VlbiB0aGUgcGVuZGluZyBjbGVhciBhbmQgdGhpcyByZW5kZXIgcGFzcywgc28gdGhlIGNsZWFyXG4gICAgICAgIC8vIGNhbiBiZSBmb2xkZWQgaW50byB0aGUgbG9hZCBvcHMgb2YgdGhlIHJlbmRlciBwYXNzIHRoYXQgaXMgYmVndW4gYmVsb3cuXG4gICAgICAgIG1lcmdlUGVuZGluZ0NsZWFyID0gdHJ1ZTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHRoaXMuX19lbmNvZGVQZW5kaW5nQ2xlYXIoKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBpZiAodGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyICE9IG51bGwpIHtcbiAgICAgIGlmIChcbiAgICAgICAgIW1lcmdlUGVuZGluZ0NsZWFyICYmXG4gICAgICAgIHRhcmdldEtpbmQgIT09IFJFTkRFUl9QQVNTX1RBUkdFVF9LSU5EX05PTkUgJiZcbiAgICAgICAgdGFyZ2V0S2luZCA9PT0gdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyVGFyZ2V0S2luZCAmJlxuICAgICAgICAhcmVuZGVyUGFzcy50b0NsZWFyQ29sb3JCdWZmZXIgJiZcbiAgICAgICAgIXJlbmRlclBhc3MudG9DbGVhckRlcHRoQnVmZmVyICYmXG4gICAgICAgICFyZW5kZXJQYXNzLnRvQ2xlYXJTdGVuY2lsQnVmZmVyICYmXG4gICAgICAgIFdlYkdwdVJlbmRlclBhc3NFbmNvZGVycy5fX2lzU2FtZVRhcmdldFZpZXdzKHRhcmdldFZpZXdzLCB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJUYXJnZXRWaWV3cylcbiAgICAgICkge1xuICAgICAgICAvLyBTYW1lIGF0dGFjaG1lbnRzIGFuZCBub3RoaW5nIHRvIGNsZWFyOiBrZWVwIGRyYXdpbmcgaW50byB0aGUgb3BlbiByZW5kZXIgcGFzcy5cbiAgICAgICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyT3duZXIgPSByZW5kZXJQYXNzO1xuICAgICAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJEaXNwbGF5SWR4ID0gZGlzcGxheUlkeDtcbiAgICAgICAgdGhpcy5fX2FwcGx5U3RlbmNpbFJlZmVyZW5jZShyZW5kZXJQYXNzKTtcbiAgICAgICAgcmV0dXJuO1xuICAgICAgfVxuICAgICAgdGhpcy5fX2VuZFJlbmRlclBhc3NFbmNvZGVyKCk7XG4gICAgfVxuXG4gICAgdGhpcy5fX2JlZ2luUmVuZGVyUGFzc0VuY29kZXIoZW5naW5lLCByZW5kZXJQYXNzLCBkaXNwbGF5SWR4LCBtZXJnZVBlbmRpbmdDbGVhcik7XG4gICAgaWYgKG1lcmdlUGVuZGluZ0NsZWFyKSB7XG4gICAgICB0aGlzLl9fcmVzZXRQZW5kaW5nQ2xlYXIoKTtcbiAgICB9XG5cbiAgICBpZiAodGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2Rlck93bmVyID0gcmVuZGVyUGFzcztcbiAgICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlckRpc3BsYXlJZHggPSBkaXNwbGF5SWR4O1xuICAgICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyVGFyZ2V0S2luZCA9IHRhcmdldEtpbmQ7XG4gICAgICB0aGlzLl9fYXBwbHlTdGVuY2lsUmVmZXJlbmNlKHJlbmRlclBhc3MpO1xuICAgICAgLy8gU3dhcCB0aGUgc2NyYXRjaCBhcnJheXMgaW5zdGVhZCBvZiBjb3B5aW5nIHRoZSB2aWV3cy5cbiAgICAgIHRoaXMuX19jYW5kaWRhdGVSZW5kZXJQYXNzVGFyZ2V0Vmlld3MgPSB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJUYXJnZXRWaWV3cztcbiAgICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlclRhcmdldFZpZXdzID0gdGFyZ2V0Vmlld3M7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIHJlbmRlciBwYXNzJ3Mgc3RlbmNpbCByZWZlcmVuY2Ugb24gdGhlIG9wZW4gZW5jb2Rlci4gUmVuZGVyIGJ1bmRsZXMgY2Fubm90IHNldCBpdDogdGhleSBkcmF3IHdpdGggdGhlXG4gICAqIHJlZmVyZW5jZSBvZiB0aGUgcGFzcyBlbmNvZGVyIHdoZW4gdGhleSBhcmUgZXhlY3V0ZWQsIHNvIHRoZSBidW5kbGVzIGJhdGNoZWQgZm9yIHRoZSBwcmV2aW91cyByZWZlcmVuY2UgYXJlXG4gICAqIGV4ZWN1dGVkIGZpcnN0LlxuICAgKi9cbiAgcHJpdmF0ZSBfX2FwcGx5U3RlbmNpbFJlZmVyZW5jZShyZW5kZXJQYXNzOiBSZW5kZXJQYXNzKSB7XG4gICAgY29uc3QgcmVuZGVyUGFzc0VuY29kZXIgPSB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXI7XG4gICAgY29uc3QgcmVmZXJlbmNlID0gcmVuZGVyUGFzcy5zdGVuY2lsUmVmZXJlbmNlO1xuICAgIGlmIChyZW5kZXJQYXNzRW5jb2RlciA9PSBudWxsIHx8IHJlZmVyZW5jZSA9PT0gdGhpcy5fX3N0ZW5jaWxSZWZlcmVuY2UpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgdGhpcy5fX3Jlc291cmNlcy5nZXRSZW5kZXJCdW5kbGVzKCkuZXhlY3V0ZVBlbmRpbmdCdW5kbGVzKCk7XG4gICAgcmVuZGVyUGFzc0VuY29kZXIuc2V0U3RlbmNpbFJlZmVyZW5jZShyZWZlcmVuY2UpO1xuICAgIHRoaXMuX19zdGVuY2lsUmVmZXJlbmNlID0gcmVmZXJlbmNlO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19pc1NhbWVUYXJnZXRWaWV3cyhhOiAoR1BVVGV4dHVyZVZpZXcgfCB1bmRlZmluZWQpW10sIGI6IChHUFVUZXh0dXJlVmlldyB8IHVuZGVmaW5lZClbXSkge1xuICAgIGlmIChhLmxlbmd0aCAhPT0gYi5sZW5ndGgpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBhLmxlbmd0aDsgaSsrKSB7XG4gICAgICBpZiAoYVtpXSAhPT0gYltpXSkge1xuICAgICAgICByZXR1cm4gZmFsc2U7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIENvbGxlY3RzIHRoZSBhdHRhY2htZW50IHZpZXdzIGBfX2JlZ2luUmVuZGVyUGFzc0VuY29kZXJgIHdvdWxkIHVzZSBmb3IgdGhlIHJlbmRlciBwYXNzLlxuICAgKiBNdXN0IGJlIGtlcHQgaW4gc3luYyB3aXRoIHRoZSBhdHRhY2htZW50IHNlbGVjdGlvbiBpbiBgX19iZWdpblJlbmRlclBhc3NFbmNvZGVyYC5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIGtpbmQgb2YgdGhlIHRhcmdldCwgb3IgYFJFTkRFUl9QQVNTX1RBUkdFVF9LSU5EX05PTkVgIGlmIHRoZSByZW5kZXIgcGFzcyBtdXN0IG5vdCBiZSBtZXJnZWQuXG4gICAqL1xuICBwcml2YXRlIF9fY29sbGVjdFJlbmRlclBhc3NUYXJnZXRWaWV3cyhcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLFxuICAgIG91dDogKEdQVVRleHR1cmVWaWV3IHwgdW5kZWZpbmVkKVtdXG4gICk6IG51bWJlciB7XG4gICAgb3V0Lmxlbmd0aCA9IDA7XG4gICAgY29uc3QgZnJhbWVidWZmZXIgPSByZW5kZXJQYXNzLmdldEZyYW1lYnVmZmVyKCk7XG4gICAgY29uc3QgcmVzb2x2ZUZyYW1lYnVmZmVyID0gcmVuZGVyUGFzcy5nZXRSZXNvbHZlRnJhbWVidWZmZXIoKTtcbiAgICBjb25zdCB3ZWJHcHVSZXNvdXJjZXMgPSB7IGdldDogKGhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUpID0+IHRoaXMuX19nZXRSZXNvdXJjZShoYW5kbGUpIH07XG5cbiAgICBpZiAocmVzb2x2ZUZyYW1lYnVmZmVyICE9IG51bGwgJiYgZnJhbWVidWZmZXIgIT0gbnVsbCkge1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCByZXNvbHZlRnJhbWVidWZmZXIuY29sb3JBdHRhY2htZW50cy5sZW5ndGg7IGkrKykge1xuICAgICAgICBjb25zdCBjb2xvckF0dGFjaG1lbnQgPSBmcmFtZWJ1ZmZlci5jb2xvckF0dGFjaG1lbnRzW2ldIGFzIFJlbmRlckJ1ZmZlcjtcbiAgICAgICAgY29uc3QgcmVzb2x2ZUNvbG9yQXR0YWNobWVudCA9IHJlc29sdmVGcmFtZWJ1ZmZlci5jb2xvckF0dGFjaG1lbnRzW2ldIGFzIFJlbmRlckJ1ZmZlcjtcbiAgICAgICAgb3V0LnB1c2god2ViR3B1UmVzb3VyY2VzLmdldChjb2xvckF0dGFjaG1lbnQuX3RleHR1cmVWaWV3QXNSZW5kZXJUYXJnZXRSZXNvdXJjZVVpZCkgYXMgR1BVVGV4dHVyZVZpZXcpO1xuICAgICAgICBvdXQucHVzaCh3ZWJHcHVSZXNvdXJjZXMuZ2V0KHJlc29sdmVDb2xvckF0dGFjaG1lbnQuX3RleHR1cmVWaWV3QXNSZW5kZXJUYXJnZXRSZXNvdXJjZVVpZCkgYXMgR1BVVGV4dHVyZVZpZXcpO1xuICAgICAgfVxuICAgICAgbGV0IGRlcHRoVGV4dHVyZVZpZXcgPSB0aGlzLl9fcmVzb3VyY2VzLmdldFN5c3RlbURlcHRoVGV4dHVyZVZpZXcoKTtcbiAgICAgIGNvbnN0IGRlcHRoQXR0YWNobWVudCA9IGZyYW1lYnVmZmVyLmRlcHRoQXR0YWNobWVudDtcbiAgICAgIGlmIChkZXB0aEF0dGFjaG1lbnQgIT0gbnVsbCAmJiB3ZWJHcHVSZXNvdXJjZXMuZ2V0KGRlcHRoQXR0YWNobWVudC5fdGV4dHVyZVJlc291cmNlVWlkKSAhPSBudWxsKSB7XG4gICAgICAgIGRlcHRoVGV4dHVyZVZpZXcgPSB3ZWJHcHVSZXNvdXJjZXMuZ2V0KGRlcHRoQXR0YWNobWVudC5fdGV4dHVyZVZpZXdSZXNvdXJjZVVpZCkgYXMgR1BVVGV4dHVyZVZpZXc7XG4gICAgICB9XG4gICAgICBvdXQucHVzaChkZXB0aFRleHR1cmVWaWV3KTtcbiAgICAgIHJldHVybiBSRU5ERVJfUEFTU19UQVJHRVRfS0lORF9NU0FBX1JFU09MVkU7XG4gICAgfVxuXG4gICAgaWYgKGZyYW1lYnVmZmVyICE9IG51bGwpIHtcbiAgICAgIGZvciAoY29uc3QgY29sb3JBdHRhY2htZW50IG9mIGZyYW1lYnVmZmVyLmNvbG9yQXR0YWNobWVudHMpIHtcbiAgICAgICAgb3V0LnB1c2god2ViR3B1UmVzb3VyY2VzLmdldChjb2xvckF0dGFjaG1lbnQuX3RleHR1cmVWaWV3QXNSZW5kZXJUYXJnZXRSZXNvdXJjZVVpZCkgYXMgR1BVVGV4dHVyZVZpZXcpO1xuICAgICAgfVxuICAgICAgbGV0IGRlcHRoVGV4dHVyZVZpZXc6IEdQVVRleHR1cmVWaWV3IHwgdW5kZWZpbmVkO1xuICAgICAgY29uc3QgZGVwdGhBdHRhY2htZW50ID0gZnJhbWVidWZmZXIuZGVwdGhBdHRhY2htZW50O1xuICAgICAgaWYgKGRlcHRoQXR0YWNobWVudCAhPSBudWxsICYmIHdlYkdwdVJlc291cmNlcy5nZXQoZGVwdGhBdHRhY2htZW50Ll90ZXh0dXJlUmVzb3VyY2VVaWQpICE9IG51bGwpIHtcbiAgICAgICAgZGVwdGhUZXh0dXJlVmlldyA9IHdlYkdwdVJlc291cmNlcy5nZXQoZGVwdGhBdHRhY2htZW50Ll90ZXh0dXJlVmlld0FzUmVuZGVyVGFyZ2V0UmVzb3VyY2VVaWQpIGFzIEdQVVRleHR1cmVWaWV3O1xuICAgICAgfVxuICAgICAgb3V0LnB1c2goZGVwdGhUZXh0dXJlVmlldyk7XG4gICAgICByZXR1cm4gUkVOREVSX1BBU1NfVEFSR0VUX0tJTkRfRlJBTUVCVUZGRVI7XG4gICAgfVxuXG4gICAgaWYgKGVuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ/LmlzV2ViWFJNb2RlICYmIHJlbmRlclBhc3MuaXNPdXRwdXRGb3JWcikge1xuICAgICAgLy8gV2ViWFIgc3ViLWltYWdlIHZpZXdzIGFyZSBjcmVhdGVkIHBlciByZW5kZXIgcGFzcywgc28gdGhleSBhcmUgbmV2ZXIgbWVyZ2VkLlxuICAgICAgcmV0dXJuIFJFTkRFUl9QQVNTX1RBUkdFVF9LSU5EX05PTkU7XG4gICAgfVxuXG4gICAgb3V0LnB1c2godGhpcy5fX2dldENvbnRleHRDdXJyZW50VGV4dHVyZVZpZXcoKSk7XG4gICAgb3V0LnB1c2godGhpcy5fX3Jlc291cmNlcy5nZXRTeXN0ZW1EZXB0aFRleHR1cmVWaWV3KCkpO1xuICAgIHJldHVybiBSRU5ERVJfUEFTU19UQVJHRVRfS0lORF9DQU5WQVM7XG4gIH1cblxuICAvKipcbiAgICogUmV0dXJucyB0aGUgYXR0YWNobWVudCBmb3IgdGhlIGN1cnJlbnQgY2FudmFzIHRleHR1cmUgb2YgdGhpcyBmcmFtZS5cbiAgICpcbiAgICogV2hlbiB0aGUgYnJvd3NlciBhY2NlcHRzIGEgR1BVVGV4dHVyZSB3aGVyZSBhIEdQVVRleHR1cmVWaWV3IGlzIGV4cGVjdGVkICh0aGUgdGV4dHVyZSdzIGRlZmF1bHRcbiAgICogdmlldyBpcyB1c2VkKSwgdGhlIHRleHR1cmUgaXRzZWxmIGlzIHJldHVybmVkLiBUaGlzIHNhdmVzIGEgYGNyZWF0ZVZpZXcoKWAgY2FsbCBwZXIgZnJhbWUuXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0Q29udGV4dEN1cnJlbnRUZXh0dXJlVmlldygpOiBHUFVUZXh0dXJlVmlldyB7XG4gICAgbGV0IHZpZXcgPSB0aGlzLl9fY29udGV4dEN1cnJlbnRUZXh0dXJlVmlldztcbiAgICBpZiAodmlldyA9PSBudWxsKSB7XG4gICAgICBjb25zdCB0ZXh0dXJlID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmNvbnRleHQuZ2V0Q3VycmVudFRleHR1cmUoKTtcbiAgICAgIHZpZXcgPSBXZWJHcHVSZW5kZXJQYXNzRW5jb2RlcnMuX19pc1RleHR1cmVBc0F0dGFjaG1lbnRWaWV3U3VwcG9ydGVkKHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5ncHVEZXZpY2UpXG4gICAgICAgID8gKHRleHR1cmUgYXMgdW5rbm93biBhcyBHUFVUZXh0dXJlVmlldylcbiAgICAgICAgOiB0ZXh0dXJlLmNyZWF0ZVZpZXcoKTtcbiAgICAgIHRoaXMuX19jb250ZXh0Q3VycmVudFRleHR1cmVWaWV3ID0gdmlldztcbiAgICB9XG4gICAgcmV0dXJuIHZpZXc7XG4gIH1cblxuICAvKipcbiAgICogRGV0ZWN0cyBvbmNlIHdoZXRoZXIgYSBHUFVUZXh0dXJlIGNhbiBiZSBwYXNzZWQgYXMgYSByZW5kZXIgcGFzcyBhdHRhY2htZW50IHZpZXcuXG4gICAqIEJyb3dzZXJzIHRoYXQgZG8gbm90IHN1cHBvcnQgaXQgdGhyb3cgYSBUeXBlRXJyb3Igd2hpbGUgY29udmVydGluZyB0aGUgZGVzY3JpcHRvci5cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9faXNUZXh0dXJlQXNBdHRhY2htZW50Vmlld1N1cHBvcnRlZChncHVEZXZpY2U6IEdQVURldmljZSk6IGJvb2xlYW4ge1xuICAgIGxldCBzdXBwb3J0ZWQgPSBXZWJHcHVSZW5kZXJQYXNzRW5jb2RlcnMuX190ZXh0dXJlQXNBdHRhY2htZW50Vmlld1N1cHBvcnQ7XG4gICAgaWYgKHN1cHBvcnRlZCAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICByZXR1cm4gc3VwcG9ydGVkO1xuICAgIH1cbiAgICBsZXQgdGV4dHVyZTogR1BVVGV4dHVyZSB8IHVuZGVmaW5lZDtcbiAgICB0cnkge1xuICAgICAgdGV4dHVyZSA9IGdwdURldmljZS5jcmVhdGVUZXh0dXJlKHtcbiAgICAgICAgc2l6ZTogWzEsIDFdLFxuICAgICAgICBmb3JtYXQ6ICdyZ2JhOHVub3JtJyxcbiAgICAgICAgdXNhZ2U6IEdQVVRleHR1cmVVc2FnZS5SRU5ERVJfQVRUQUNITUVOVCxcbiAgICAgIH0pO1xuICAgICAgLy8gVGhlIGVuY29kZXIgaXMgbmV2ZXIgZmluaXNoZWQgb3Igc3VibWl0dGVkLCBzbyB0aGlzIGhhcyBubyBzaWRlIGVmZmVjdCBvbiB0aGUgR1BVLlxuICAgICAgY29uc3QgcGFzcyA9IGdwdURldmljZS5jcmVhdGVDb21tYW5kRW5jb2RlcigpLmJlZ2luUmVuZGVyUGFzcyh7XG4gICAgICAgIGNvbG9yQXR0YWNobWVudHM6IFt7IHZpZXc6IHRleHR1cmUgYXMgdW5rbm93biBhcyBHUFVUZXh0dXJlVmlldywgbG9hZE9wOiAnY2xlYXInLCBzdG9yZU9wOiAnc3RvcmUnIH1dLFxuICAgICAgfSk7XG4gICAgICBwYXNzLmVuZCgpO1xuICAgICAgc3VwcG9ydGVkID0gdHJ1ZTtcbiAgICB9IGNhdGNoIHtcbiAgICAgIHN1cHBvcnRlZCA9IGZhbHNlO1xuICAgIH0gZmluYWxseSB7XG4gICAgICB0ZXh0dXJlPy5kZXN0cm95KCk7XG4gICAgfVxuICAgIFdlYkdwdVJlbmRlclBhc3NFbmNvZGVycy5fX3RleHR1cmVBc0F0dGFjaG1lbnRWaWV3U3VwcG9ydCA9IHN1cHBvcnRlZDtcbiAgICByZXR1cm4gc3VwcG9ydGVkO1xuICB9XG5cbiAgLyoqXG4gICAqIEJlZ2lucyBhIHJlbmRlciBwYXNzIG9uIHRoZSBmcmFtZSdzIGNvbW1hbmQgZW5jb2Rlci4gQSBkZWZlcnJlZCBjbGVhciBvZiB0aGUgc3lzdGVtIGRlcHRoXG4gICAqIHRleHR1cmUgKHNlZSBmbHVzaCgpKSBpcyBhcHBsaWVkIGhlcmUgdG8gdGhlIGZpcnN0IHJlbmRlciBwYXNzIHRoYXQgYXR0YWNoZXMgaXQuXG4gICAqL1xuICBwcml2YXRlIF9fYmVnaW5SZW5kZXJQYXNzKHJlbmRlclBhc3NEZXNjcmlwdG9yOiBHUFVSZW5kZXJQYXNzRGVzY3JpcHRvcik6IEdQVVJlbmRlclBhc3NFbmNvZGVyIHtcbiAgICBjb25zdCBkZXB0aFN0ZW5jaWxBdHRhY2htZW50ID0gcmVuZGVyUGFzc0Rlc2NyaXB0b3IuZGVwdGhTdGVuY2lsQXR0YWNobWVudDtcbiAgICBjb25zdCBpc1N5c3RlbURlcHRoVGV4dHVyZUF0dGFjaGVkID1cbiAgICAgIGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQgIT0gbnVsbCAmJiBkZXB0aFN0ZW5jaWxBdHRhY2htZW50LnZpZXcgPT09IHRoaXMuX19yZXNvdXJjZXMuZ2V0U3lzdGVtRGVwdGhUZXh0dXJlVmlldygpO1xuICAgIGlmIChpc1N5c3RlbURlcHRoVGV4dHVyZUF0dGFjaGVkKSB7XG4gICAgICB0aGlzLl9faXNTeXN0ZW1EZXB0aFRleHR1cmVSZWNvcmRlZCA9IHRydWU7XG4gICAgfVxuICAgIGNvbnN0IGRlZmVycmVkRGVwdGhDbGVhclZhbHVlID0gdGhpcy5fX2RlZmVycmVkU3lzdGVtRGVwdGhDbGVhclZhbHVlO1xuICAgIGlmIChkZWZlcnJlZERlcHRoQ2xlYXJWYWx1ZSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICBpZiAoaXNTeXN0ZW1EZXB0aFRleHR1cmVBdHRhY2hlZCkge1xuICAgICAgICBpZiAoZGVwdGhTdGVuY2lsQXR0YWNobWVudC5kZXB0aExvYWRPcCA9PT0gJ2xvYWQnKSB7XG4gICAgICAgICAgZGVwdGhTdGVuY2lsQXR0YWNobWVudC5kZXB0aExvYWRPcCA9ICdjbGVhcic7XG4gICAgICAgICAgZGVwdGhTdGVuY2lsQXR0YWNobWVudC5kZXB0aENsZWFyVmFsdWUgPSBkZWZlcnJlZERlcHRoQ2xlYXJWYWx1ZTtcbiAgICAgICAgfVxuICAgICAgICB0aGlzLl9fZGVmZXJyZWRTeXN0ZW1EZXB0aENsZWFyVmFsdWUgPSB1bmRlZmluZWQ7XG4gICAgICB9XG4gICAgfVxuICAgIHRoaXMuX19hZGRUaW1lc3RhbXBXcml0ZXMocmVuZGVyUGFzc0Rlc2NyaXB0b3IpO1xuICAgIC8vIEEgbmV3IHJlbmRlciBwYXNzIGVuY29kZXIgc3RhcnRzIHdpdGggdGhlIHN0ZW5jaWwgcmVmZXJlbmNlIDAuXG4gICAgdGhpcy5fX3N0ZW5jaWxSZWZlcmVuY2UgPSAwO1xuICAgIHJldHVybiB0aGlzLl9fcmVzb3VyY2VzLmdldENvbW1hbmRFbmNvZGVyKCkhLmJlZ2luUmVuZGVyUGFzcyhyZW5kZXJQYXNzRGVzY3JpcHRvcik7XG4gIH1cblxuICAvKiogTGV0cyB0aGUgR1BVIHRpbWVyIG1lYXN1cmUgdGhlIHJlbmRlciBwYXNzIHdoaWxlIGEgZnJhbWUgaXMgYmVpbmcgbWVhc3VyZWQuICovXG4gIHByaXZhdGUgX19hZGRUaW1lc3RhbXBXcml0ZXMocmVuZGVyUGFzc0Rlc2NyaXB0b3I6IEdQVVJlbmRlclBhc3NEZXNjcmlwdG9yKSB7XG4gICAgY29uc3QgZ3B1VGltZXIgPSB0aGlzLl9fZ2V0R3B1VGltZXIoKTtcbiAgICBpZiAoZ3B1VGltZXIgPT0gbnVsbCB8fCByZW5kZXJQYXNzRGVzY3JpcHRvci50aW1lc3RhbXBXcml0ZXMgIT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCB0aW1lc3RhbXBXcml0ZXMgPSBncHVUaW1lci5nZXRUaW1lc3RhbXBXcml0ZXMocmVuZGVyUGFzc0Rlc2NyaXB0b3IubGFiZWwgPz8gJ3JlbmRlclBhc3MnKTtcbiAgICBpZiAodGltZXN0YW1wV3JpdGVzICE9IG51bGwpIHtcbiAgICAgIHJlbmRlclBhc3NEZXNjcmlwdG9yLnRpbWVzdGFtcFdyaXRlcyA9IHRpbWVzdGFtcFdyaXRlcztcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogRW5jb2RlcyB0aGUgcGVuZGluZyBjbGVhciAoc2VlIGNsZWFyRnJhbWVCdWZmZXIpIGFzIGEgcmVuZGVyIHBhc3Mgb2YgaXRzIG93bi5cbiAgICogQW55dGhpbmcgcmVjb3JkZWQgaW4gdGhlIG9wZW4gcmVuZGVyIHBhc3MgaGFwcGVuZWQgYmVmb3JlIHRoZSBjbGVhciwgc28gaXQgaXMgZW5kZWQgZmlyc3QuXG4gICAqL1xuICBwcml2YXRlIF9fZW5jb2RlUGVuZGluZ0NsZWFyKCkge1xuICAgIGNvbnN0IHBlbmRpbmdDbGVhciA9IHRoaXMuX19wZW5kaW5nQ2xlYXI7XG4gICAgaWYgKCFwZW5kaW5nQ2xlYXIuYWN0aXZlKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHRoaXMuX19lbmRSZW5kZXJQYXNzRW5jb2RlcigpO1xuICAgIC8vIFRoZSBhdHRhY2htZW50cyBhcmUgdGhlIHZpZXdzIHJlY29yZGVkIHdoZW4gdGhlIGNsZWFyIHdhcyByZXF1ZXN0ZWQgKHRoZSBjb2xvcnMsIHRoZW4gdGhlIGRlcHRoKTogdGhlIHJlbmRlclxuICAgIC8vIHBhc3MgbWF5IGhhdmUgYmVlbiByZXRhcmdldGVkIHNpbmNlIHRoZW4gKGUuZy4gYnkgaXRzIHBvc3QtcmVuZGVyIGNhbGxiYWNrKS5cbiAgICBjb25zdCB0YXJnZXRWaWV3cyA9IHBlbmRpbmdDbGVhci50YXJnZXRWaWV3cztcbiAgICBjb25zdCBjb2xvckNvdW50ID0gdGFyZ2V0Vmlld3MubGVuZ3RoIC0gMTtcbiAgICBjb25zdCBjb2xvckF0dGFjaG1lbnRzOiBHUFVSZW5kZXJQYXNzQ29sb3JBdHRhY2htZW50W10gPSBbXTtcbiAgICBjb25zdCBjID0gcGVuZGluZ0NsZWFyLmNsZWFyQ29sb3I7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBjb2xvckNvdW50OyBpKyspIHtcbiAgICAgIGNvbG9yQXR0YWNobWVudHMucHVzaCh7XG4gICAgICAgIHZpZXc6IHRhcmdldFZpZXdzW2ldIGFzIEdQVVRleHR1cmVWaWV3LFxuICAgICAgICBjbGVhclZhbHVlOiBwZW5kaW5nQ2xlYXIuaXNDb2xvckNsZWFyID8geyByOiBjLnIsIGc6IGMuZywgYjogYy5iLCBhOiBjLmEgfSA6IHVuZGVmaW5lZCxcbiAgICAgICAgbG9hZE9wOiBwZW5kaW5nQ2xlYXIuaXNDb2xvckNsZWFyID8gJ2NsZWFyJyA6ICdsb2FkJyxcbiAgICAgICAgc3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgIH0pO1xuICAgIH1cbiAgICBjb25zdCBkZXB0aFZpZXcgPSB0YXJnZXRWaWV3c1tjb2xvckNvdW50XTtcbiAgICBsZXQgZGVwdGhTdGVuY2lsQXR0YWNobWVudDogR1BVUmVuZGVyUGFzc0RlcHRoU3RlbmNpbEF0dGFjaG1lbnQgfCB1bmRlZmluZWQ7XG4gICAgaWYgKGRlcHRoVmlldyAhPSBudWxsKSB7XG4gICAgICBkZXB0aFN0ZW5jaWxBdHRhY2htZW50ID0ge1xuICAgICAgICB2aWV3OiBkZXB0aFZpZXcsXG4gICAgICAgIGRlcHRoQ2xlYXJWYWx1ZTogcGVuZGluZ0NsZWFyLmlzRGVwdGhDbGVhciA/IHBlbmRpbmdDbGVhci5jbGVhckRlcHRoIDogdW5kZWZpbmVkLFxuICAgICAgICBkZXB0aExvYWRPcDogcGVuZGluZ0NsZWFyLmlzRGVwdGhDbGVhciA/ICdjbGVhcicgOiAnbG9hZCcsXG4gICAgICAgIGRlcHRoU3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgIH07XG4gICAgICBzZXRTdGVuY2lsT3BzKFxuICAgICAgICBkZXB0aFN0ZW5jaWxBdHRhY2htZW50LFxuICAgICAgICBwZW5kaW5nQ2xlYXIuZGVwdGhGb3JtYXQhLFxuICAgICAgICBwZW5kaW5nQ2xlYXIuaXNTdGVuY2lsQ2xlYXIgPyBwZW5kaW5nQ2xlYXIuY2xlYXJTdGVuY2lsIDogdW5kZWZpbmVkXG4gICAgICApO1xuICAgIH1cbiAgICBjb25zdCByZW5kZXJQYXNzRW5jb2RlciA9IHRoaXMuX19iZWdpblJlbmRlclBhc3Moe1xuICAgICAgY29sb3JBdHRhY2htZW50cyxcbiAgICAgIGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQsXG4gICAgICBsYWJlbDogcGVuZGluZ0NsZWFyLmxhYmVsLFxuICAgIH0pO1xuICAgIHRoaXMuX19yZXNldFBlbmRpbmdDbGVhcigpO1xuICAgIHJlbmRlclBhc3NFbmNvZGVyLmVuZCgpO1xuICB9XG5cbiAgcHJpdmF0ZSBfX3Jlc2V0UGVuZGluZ0NsZWFyKCkge1xuICAgIGNvbnN0IHBlbmRpbmdDbGVhciA9IHRoaXMuX19wZW5kaW5nQ2xlYXI7XG4gICAgcGVuZGluZ0NsZWFyLmFjdGl2ZSA9IGZhbHNlO1xuICAgIHBlbmRpbmdDbGVhci50YXJnZXRWaWV3cy5sZW5ndGggPSAwO1xuICAgIHBlbmRpbmdDbGVhci5kZXB0aEZvcm1hdCA9IHVuZGVmaW5lZDtcbiAgICBwZW5kaW5nQ2xlYXIuaXNDb2xvckNsZWFyID0gZmFsc2U7XG4gICAgcGVuZGluZ0NsZWFyLmlzRGVwdGhDbGVhciA9IGZhbHNlO1xuICAgIHBlbmRpbmdDbGVhci5pc1N0ZW5jaWxDbGVhciA9IGZhbHNlO1xuICB9XG5cbiAgLyoqXG4gICAqIEVuZHMgdGhlIG9wZW4gcmVuZGVyIHBhc3MgKGlmIGFueSkgYW5kIGVuY29kZXMgYSBwZW5kaW5nIGNsZWFyLCBzbyB0aGF0IGNvbW1hbmRzIGNhbiBiZSByZWNvcmRlZFxuICAgKiBkaXJlY3RseSBvbiB0aGUgY29tbWFuZCBlbmNvZGVyIChjb3BpZXMsIG1pcG1hcCBnZW5lcmF0aW9uLCBleHRlcm5hbCByZW5kZXJpbmcsIHN1Ym1pc3Npb24pLlxuICAgKi9cbiAgZmx1c2hSZW5kZXJQYXNzV29yaygpIHtcbiAgICB0aGlzLl9fZW5jb2RlUGVuZGluZ0NsZWFyKCk7XG4gICAgdGhpcy5fX2VuZFJlbmRlclBhc3NFbmNvZGVyKCk7XG4gIH1cblxuICAvKipcbiAgICogRW5kcyB0aGUgb3BlbiByZW5kZXIgcGFzcyBlbmNvZGVyLCBpZiBhbnkuXG4gICAqXG4gICAqIEEgcGVuZGluZyByZW5kZXIgYnVuZGxlIGVuY29kZXIgaXMgZXhlY3V0ZWQgaW50byB0aGUgcGFzcyBvbmx5IHdoZW4gaXQgd2FzIHJlY29yZGVkIGZvciB0aGVcbiAgICogc2FtZSByZW5kZXIgcGFzcy4gT3RoZXJ3aXNlIGl0IGJlbG9uZ3MgdG8gYSByZW5kZXIgcGFzcyB0aGF0IGlzIHN0aWxsIGJlaW5nIHJlY29yZGVkICh0aGUgb3BlblxuICAgKiBlbmNvZGVyIGlzIGp1c3QgYmVpbmcga2VwdCBmb3IgbWVyZ2luZykgYW5kIG11c3Qgc3RheSBwZW5kaW5nLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2VuZFJlbmRlclBhc3NFbmNvZGVyKCkge1xuICAgIGNvbnN0IHJlbmRlclBhc3NFbmNvZGVyID0gdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyO1xuICAgIGlmIChyZW5kZXJQYXNzRW5jb2RlciA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHRoaXMuX19yZXNvdXJjZXMuZ2V0UmVuZGVyQnVuZGxlcygpLmV4ZWN1dGVQZW5kaW5nQnVuZGxlcygpO1xuICAgIHRoaXMuX19yZXNvdXJjZXNcbiAgICAgIC5nZXRSZW5kZXJCdW5kbGVzKClcbiAgICAgIC5maW5pc2hJbnRvUGFzcyhyZW5kZXJQYXNzRW5jb2RlciwgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyT3duZXIsIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlckRpc3BsYXlJZHgpO1xuICAgIHJlbmRlclBhc3NFbmNvZGVyLmVuZCgpO1xuICAgIHRoaXMuX19yZW5kZXJQYXNzRW5jb2RlciA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJPd25lciA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJEaXNwbGF5SWR4ID0gLTE7XG4gICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyVGFyZ2V0S2luZCA9IFJFTkRFUl9QQVNTX1RBUkdFVF9LSU5EX05PTkU7XG4gIH1cblxuICAvKipcbiAgICogQmVnaW5zIGEgbmV3IHJlbmRlciBwYXNzIGVuY29kZXIgZm9yIHRoZSByZW5kZXIgcGFzcy4gVGhlIGNhbGxlciBtdXN0IGhhdmUgZW5kZWQgYW55IG9wZW4gZW5jb2Rlci5cbiAgICovXG4gIHByaXZhdGUgX19iZWdpblJlbmRlclBhc3NFbmNvZGVyKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsXG4gICAgZGlzcGxheUlkeDogbnVtYmVyLFxuICAgIG1lcmdlUGVuZGluZ0NsZWFyOiBib29sZWFuXG4gICkge1xuICAgIGNvbnN0IGZyYW1lYnVmZmVyID0gcmVuZGVyUGFzcy5nZXRGcmFtZWJ1ZmZlcigpO1xuICAgIGNvbnN0IHJlc29sdmVGcmFtZWJ1ZmZlciA9IHJlbmRlclBhc3MuZ2V0UmVzb2x2ZUZyYW1lYnVmZmVyKCk7XG5cbiAgICAvLyBBIHBlbmRpbmcgY2xlYXIgZm9yIHRoZSBzYW1lIGF0dGFjaG1lbnRzIChzZWUgY2xlYXJGcmFtZUJ1ZmZlcikgaXMgZm9sZGVkIGludG8gdGhlIGxvYWQgb3BzLlxuICAgIC8vIFRoZSByZW5kZXIgcGFzcycgb3duIGNsZWFycyB3aW4gYmVjYXVzZSB0aGV5IHdvdWxkIGhhdmUgYmVlbiBleGVjdXRlZCBhZnRlciB0aGUgcGVuZGluZyBvbmUuXG4gICAgY29uc3QgcGVuZGluZ0NsZWFyID0gbWVyZ2VQZW5kaW5nQ2xlYXIgPyB0aGlzLl9fcGVuZGluZ0NsZWFyIDogdW5kZWZpbmVkO1xuICAgIGxldCBjbGVhclZhbHVlOiBHUFVDb2xvckRpY3QgfCB1bmRlZmluZWQ7XG4gICAgaWYgKHJlbmRlclBhc3MudG9DbGVhckNvbG9yQnVmZmVyKSB7XG4gICAgICBjbGVhclZhbHVlID0ge1xuICAgICAgICByOiByZW5kZXJQYXNzLmNsZWFyQ29sb3IueCxcbiAgICAgICAgZzogcmVuZGVyUGFzcy5jbGVhckNvbG9yLnksXG4gICAgICAgIGI6IHJlbmRlclBhc3MuY2xlYXJDb2xvci56LFxuICAgICAgICBhOiByZW5kZXJQYXNzLmNsZWFyQ29sb3IudyxcbiAgICAgIH07XG4gICAgfSBlbHNlIGlmIChwZW5kaW5nQ2xlYXI/LmlzQ29sb3JDbGVhcikge1xuICAgICAgY29uc3QgYyA9IHBlbmRpbmdDbGVhci5jbGVhckNvbG9yO1xuICAgICAgY2xlYXJWYWx1ZSA9IHsgcjogYy5yLCBnOiBjLmcsIGI6IGMuYiwgYTogYy5hIH07XG4gICAgfVxuICAgIGxldCBkZXB0aENsZWFyVmFsdWU6IG51bWJlciB8IHVuZGVmaW5lZDtcbiAgICBpZiAocmVuZGVyUGFzcy50b0NsZWFyRGVwdGhCdWZmZXIpIHtcbiAgICAgIGRlcHRoQ2xlYXJWYWx1ZSA9IHJlbmRlclBhc3MuY2xlYXJEZXB0aDtcbiAgICB9IGVsc2UgaWYgKHBlbmRpbmdDbGVhcj8uaXNEZXB0aENsZWFyKSB7XG4gICAgICBkZXB0aENsZWFyVmFsdWUgPSBwZW5kaW5nQ2xlYXIuY2xlYXJEZXB0aDtcbiAgICB9XG4gICAgbGV0IHN0ZW5jaWxDbGVhclZhbHVlOiBudW1iZXIgfCB1bmRlZmluZWQ7XG4gICAgaWYgKHJlbmRlclBhc3MudG9DbGVhclN0ZW5jaWxCdWZmZXIpIHtcbiAgICAgIHN0ZW5jaWxDbGVhclZhbHVlID0gcmVuZGVyUGFzcy5jbGVhclN0ZW5jaWw7XG4gICAgfSBlbHNlIGlmIChwZW5kaW5nQ2xlYXI/LmlzU3RlbmNpbENsZWFyKSB7XG4gICAgICBzdGVuY2lsQ2xlYXJWYWx1ZSA9IHBlbmRpbmdDbGVhci5jbGVhclN0ZW5jaWw7XG4gICAgfVxuICAgIGNvbnN0IGNvbG9yTG9hZE9wOiBHUFVMb2FkT3AgPSBjbGVhclZhbHVlICE9IG51bGwgPyAnY2xlYXInIDogJ2xvYWQnO1xuICAgIGNvbnN0IGRlcHRoTG9hZE9wOiBHUFVMb2FkT3AgPSBkZXB0aENsZWFyVmFsdWUgIT0gbnVsbCA/ICdjbGVhcicgOiAnbG9hZCc7XG4gICAgY29uc3Qgc3lzdGVtRGVwdGhGb3JtYXQgPSB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlciEuc3lzdGVtRGVwdGhGb3JtYXQ7XG5cbiAgICBjb25zdCB3ZWJ4clN5c3RlbSA9IGVuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ7XG5cbiAgICBpZiAocmVzb2x2ZUZyYW1lYnVmZmVyICE9IG51bGwgJiYgZnJhbWVidWZmZXIgIT0gbnVsbCkge1xuICAgICAgbGV0IGRlcHRoVGV4dHVyZVZpZXcgPSB0aGlzLl9fcmVzb3VyY2VzLmdldFN5c3RlbURlcHRoVGV4dHVyZVZpZXcoKSE7XG4gICAgICBsZXQgZGVwdGhGb3JtYXQgPSBzeXN0ZW1EZXB0aEZvcm1hdDtcbiAgICAgIGlmIChmcmFtZWJ1ZmZlci5kZXB0aEF0dGFjaG1lbnQgIT0gbnVsbCkge1xuICAgICAgICBjb25zdCBkZXB0aFRleHR1cmUgPSB0aGlzLl9fZ2V0UmVzb3VyY2UoZnJhbWVidWZmZXIuZGVwdGhBdHRhY2htZW50Ll90ZXh0dXJlUmVzb3VyY2VVaWQpIGFzIEdQVVRleHR1cmU7XG4gICAgICAgIGlmIChkZXB0aFRleHR1cmUgIT0gbnVsbCkge1xuICAgICAgICAgIGRlcHRoVGV4dHVyZVZpZXcgPSB0aGlzLl9fZ2V0UmVzb3VyY2UoZnJhbWVidWZmZXIuZGVwdGhBdHRhY2htZW50Ll90ZXh0dXJlVmlld1Jlc291cmNlVWlkKSBhcyBHUFVUZXh0dXJlVmlldztcbiAgICAgICAgICBkZXB0aEZvcm1hdCA9IGRlcHRoVGV4dHVyZS5mb3JtYXQ7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGNvbnN0IGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQ6IEdQVVJlbmRlclBhc3NEZXB0aFN0ZW5jaWxBdHRhY2htZW50ID0ge1xuICAgICAgICB2aWV3OiBkZXB0aFRleHR1cmVWaWV3LFxuICAgICAgICBkZXB0aENsZWFyVmFsdWU6IGRlcHRoQ2xlYXJWYWx1ZSxcbiAgICAgICAgZGVwdGhMb2FkT3A6IGRlcHRoTG9hZE9wLFxuICAgICAgICBkZXB0aFN0b3JlT3A6ICdzdG9yZScsXG4gICAgICB9O1xuICAgICAgc2V0U3RlbmNpbE9wcyhkZXB0aFN0ZW5jaWxBdHRhY2htZW50LCBkZXB0aEZvcm1hdCwgc3RlbmNpbENsZWFyVmFsdWUpO1xuICAgICAgY29uc3QgcmVuZGVyUGFzc0Rlc2NyaXB0b3I6IEdQVVJlbmRlclBhc3NEZXNjcmlwdG9yID0ge1xuICAgICAgICBjb2xvckF0dGFjaG1lbnRzOiBbXSxcbiAgICAgICAgZGVwdGhTdGVuY2lsQXR0YWNobWVudCxcbiAgICAgICAgbGFiZWw6IHJlbmRlclBhc3MudW5pcXVlTmFtZSxcbiAgICAgIH07XG4gICAgICBjb25zdCBjb2xvckF0dGFjaG1lbnRzOiBHUFVSZW5kZXJQYXNzQ29sb3JBdHRhY2htZW50W10gPSBbXTtcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgcmVzb2x2ZUZyYW1lYnVmZmVyLmNvbG9yQXR0YWNobWVudHMubGVuZ3RoOyBpKyspIHtcbiAgICAgICAgY29uc3QgY29sb3JBdHRhY2htZW50ID0gZnJhbWVidWZmZXIuY29sb3JBdHRhY2htZW50c1tpXSBhcyBSZW5kZXJCdWZmZXI7XG4gICAgICAgIGNvbnN0IHJlc29sdmVDb2xvckF0dGFjaG1lbnQgPSByZXNvbHZlRnJhbWVidWZmZXIuY29sb3JBdHRhY2htZW50c1tpXSBhcyBSZW5kZXJCdWZmZXI7XG4gICAgICAgIGNvbnN0IHRleHR1cmVWaWV3ID0gdGhpcy5fX2dldFJlc291cmNlKGNvbG9yQXR0YWNobWVudC5fdGV4dHVyZVZpZXdBc1JlbmRlclRhcmdldFJlc291cmNlVWlkKSBhcyBHUFVUZXh0dXJlVmlldztcbiAgICAgICAgbGV0IHJlc29sdmVUZXh0dXJlVmlldyA9IHRoaXMuX19nZXRSZXNvdXJjZShcbiAgICAgICAgICByZXNvbHZlQ29sb3JBdHRhY2htZW50Ll90ZXh0dXJlVmlld0FzUmVuZGVyVGFyZ2V0UmVzb3VyY2VVaWRcbiAgICAgICAgKSBhcyBHUFVUZXh0dXJlVmlldztcbiAgICAgICAgY29sb3JBdHRhY2htZW50cy5wdXNoKHtcbiAgICAgICAgICB2aWV3OiB0ZXh0dXJlVmlldyxcbiAgICAgICAgICByZXNvbHZlVGFyZ2V0OiByZXNvbHZlVGV4dHVyZVZpZXcsXG4gICAgICAgICAgY2xlYXJWYWx1ZTogY2xlYXJWYWx1ZSxcbiAgICAgICAgICBsb2FkT3A6IGNvbG9yTG9hZE9wLFxuICAgICAgICAgIHN0b3JlT3A6ICdzdG9yZScsXG4gICAgICAgIH0pO1xuICAgICAgfVxuICAgICAgcmVuZGVyUGFzc0Rlc2NyaXB0b3IuY29sb3JBdHRhY2htZW50cyA9IGNvbG9yQXR0YWNobWVudHMgYXMgR1BVUmVuZGVyUGFzc0NvbG9yQXR0YWNobWVudFtdO1xuICAgICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyID0gdGhpcy5fX2JlZ2luUmVuZGVyUGFzcyhyZW5kZXJQYXNzRGVzY3JpcHRvcik7XG4gICAgfSBlbHNlIGlmIChmcmFtZWJ1ZmZlciAhPSBudWxsKSB7XG4gICAgICBsZXQgZGVwdGhUZXh0dXJlVmlldzogR1BVVGV4dHVyZVZpZXcgfCB1bmRlZmluZWQ7XG4gICAgICBsZXQgZGVwdGhGb3JtYXQ6IEdQVVRleHR1cmVGb3JtYXQgfCB1bmRlZmluZWQ7XG4gICAgICBpZiAoZnJhbWVidWZmZXIuZGVwdGhBdHRhY2htZW50ICE9IG51bGwpIHtcbiAgICAgICAgY29uc3QgZGVwdGhUZXh0dXJlID0gdGhpcy5fX2dldFJlc291cmNlKGZyYW1lYnVmZmVyLmRlcHRoQXR0YWNobWVudC5fdGV4dHVyZVJlc291cmNlVWlkKSBhcyBHUFVUZXh0dXJlO1xuICAgICAgICBpZiAoZGVwdGhUZXh0dXJlICE9IG51bGwpIHtcbiAgICAgICAgICBkZXB0aFRleHR1cmVWaWV3ID0gdGhpcy5fX2dldFJlc291cmNlKFxuICAgICAgICAgICAgZnJhbWVidWZmZXIuZGVwdGhBdHRhY2htZW50Ll90ZXh0dXJlVmlld0FzUmVuZGVyVGFyZ2V0UmVzb3VyY2VVaWRcbiAgICAgICAgICApIGFzIEdQVVRleHR1cmVWaWV3O1xuICAgICAgICAgIGRlcHRoRm9ybWF0ID0gZGVwdGhUZXh0dXJlLmZvcm1hdDtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgbGV0IGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQ6IEdQVVJlbmRlclBhc3NEZXB0aFN0ZW5jaWxBdHRhY2htZW50IHwgdW5kZWZpbmVkO1xuICAgICAgaWYgKGRlcHRoVGV4dHVyZVZpZXcgIT0gbnVsbCkge1xuICAgICAgICBkZXB0aFN0ZW5jaWxBdHRhY2htZW50ID0ge1xuICAgICAgICAgIHZpZXc6IGRlcHRoVGV4dHVyZVZpZXcsXG4gICAgICAgICAgZGVwdGhDbGVhclZhbHVlOiBkZXB0aENsZWFyVmFsdWUsXG4gICAgICAgICAgZGVwdGhMb2FkT3A6IGRlcHRoTG9hZE9wLFxuICAgICAgICAgIGRlcHRoU3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgICAgfTtcbiAgICAgICAgc2V0U3RlbmNpbE9wcyhkZXB0aFN0ZW5jaWxBdHRhY2htZW50LCBkZXB0aEZvcm1hdCEsIHN0ZW5jaWxDbGVhclZhbHVlKTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IHJlbmRlclBhc3NEZXNjcmlwdG9yOiBHUFVSZW5kZXJQYXNzRGVzY3JpcHRvciA9IHtcbiAgICAgICAgY29sb3JBdHRhY2htZW50czogW10sXG4gICAgICAgIGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQ6IGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQsXG4gICAgICAgIGxhYmVsOiByZW5kZXJQYXNzLnVuaXF1ZU5hbWUsXG4gICAgICB9O1xuICAgICAgY29uc3QgY29sb3JBdHRhY2htZW50czogR1BVUmVuZGVyUGFzc0NvbG9yQXR0YWNobWVudFtdID0gW107XG4gICAgICBmb3IgKGxldCBjb2xvckF0dGFjaG1lbnQgb2YgZnJhbWVidWZmZXIuY29sb3JBdHRhY2htZW50cykge1xuICAgICAgICBjb25zdCB0ZXh0dXJlVmlldyA9IHRoaXMuX19nZXRSZXNvdXJjZShjb2xvckF0dGFjaG1lbnQuX3RleHR1cmVWaWV3QXNSZW5kZXJUYXJnZXRSZXNvdXJjZVVpZCkgYXMgR1BVVGV4dHVyZVZpZXc7XG4gICAgICAgIGNvbG9yQXR0YWNobWVudHMucHVzaCh7XG4gICAgICAgICAgdmlldzogdGV4dHVyZVZpZXcsXG4gICAgICAgICAgY2xlYXJWYWx1ZTogY2xlYXJWYWx1ZSxcbiAgICAgICAgICBsb2FkT3A6IGNvbG9yTG9hZE9wLFxuICAgICAgICAgIHN0b3JlT3A6ICdzdG9yZScsXG4gICAgICAgIH0pO1xuICAgICAgfVxuICAgICAgcmVuZGVyUGFzc0Rlc2NyaXB0b3IuY29sb3JBdHRhY2htZW50cyA9IGNvbG9yQXR0YWNobWVudHMgYXMgR1BVUmVuZGVyUGFzc0NvbG9yQXR0YWNobWVudFtdO1xuICAgICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyID0gdGhpcy5fX2JlZ2luUmVuZGVyUGFzcyhyZW5kZXJQYXNzRGVzY3JpcHRvcik7XG4gICAgfSBlbHNlIGlmICh3ZWJ4clN5c3RlbT8uaXNXZWJYUk1vZGUgJiYgcmVuZGVyUGFzcy5pc091dHB1dEZvclZyKSB7XG4gICAgICBjb25zdCBjb2xvckF0dGFjaG1lbnRzOiBHUFVSZW5kZXJQYXNzQ29sb3JBdHRhY2htZW50W10gPSBbXTtcbiAgICAgIGNvbnN0IHZpZXcgPSBlbmdpbmUuZW5naW5lU3RhdGUueHJQb3NlV2ViR1BVIS52aWV3c1tkaXNwbGF5SWR4XTtcbiAgICAgIGNvbnN0IHN1YkltYWdlID0gZW5naW5lLmVuZ2luZVN0YXRlLnhyR3B1QmluZGluZy5nZXRWaWV3U3ViSW1hZ2UoXG4gICAgICAgIGVuZ2luZS5lbmdpbmVTdGF0ZS54clByb2plY3Rpb25MYXllcldlYkdQVSEsXG4gICAgICAgIHZpZXdcbiAgICAgICk7XG4gICAgICBjb2xvckF0dGFjaG1lbnRzLnB1c2goe1xuICAgICAgICB2aWV3OiBzdWJJbWFnZS5jb2xvclRleHR1cmUuY3JlYXRlVmlldyhzdWJJbWFnZS5nZXRWaWV3RGVzY3JpcHRvcigpKSxcbiAgICAgICAgY2xlYXJWYWx1ZTogY2xlYXJWYWx1ZSxcbiAgICAgICAgbG9hZE9wOiBjb2xvckxvYWRPcCxcbiAgICAgICAgc3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgIH0pO1xuICAgICAgY29uc3QgZGVwdGhTdGVuY2lsQXR0YWNobWVudDogR1BVUmVuZGVyUGFzc0RlcHRoU3RlbmNpbEF0dGFjaG1lbnQgPSB7XG4gICAgICAgIHZpZXc6IHN1YkltYWdlLmRlcHRoU3RlbmNpbFRleHR1cmUuY3JlYXRlVmlldyhzdWJJbWFnZS5nZXRWaWV3RGVzY3JpcHRvcigpKSxcbiAgICAgICAgZGVwdGhDbGVhclZhbHVlOiBkZXB0aENsZWFyVmFsdWUsXG4gICAgICAgIGRlcHRoTG9hZE9wOiBkZXB0aExvYWRPcCxcbiAgICAgICAgZGVwdGhTdG9yZU9wOiAnc3RvcmUnLFxuICAgICAgfTtcbiAgICAgIHNldFN0ZW5jaWxPcHMoZGVwdGhTdGVuY2lsQXR0YWNobWVudCwgc3ViSW1hZ2UuZGVwdGhTdGVuY2lsVGV4dHVyZS5mb3JtYXQsIHN0ZW5jaWxDbGVhclZhbHVlKTtcbiAgICAgIGNvbnN0IHJlbmRlclBhc3NEZXNjcmlwdG9yOiBHUFVSZW5kZXJQYXNzRGVzY3JpcHRvciA9IHtcbiAgICAgICAgY29sb3JBdHRhY2htZW50czogY29sb3JBdHRhY2htZW50cyBhcyBHUFVSZW5kZXJQYXNzQ29sb3JBdHRhY2htZW50W10sXG4gICAgICAgIGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQ6IGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQsXG4gICAgICB9O1xuICAgICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyID0gdGhpcy5fX2JlZ2luUmVuZGVyUGFzcyhyZW5kZXJQYXNzRGVzY3JpcHRvcik7XG4gICAgfSBlbHNlIHtcbiAgICAgIGNvbnN0IHJlbmRlclBhc3NEZXNjcmlwdG9yOiBHUFVSZW5kZXJQYXNzRGVzY3JpcHRvciA9IHtcbiAgICAgICAgY29sb3JBdHRhY2htZW50czogW1xuICAgICAgICAgIHtcbiAgICAgICAgICAgIHZpZXc6IHRoaXMuX19nZXRDb250ZXh0Q3VycmVudFRleHR1cmVWaWV3KCksXG4gICAgICAgICAgICBjbGVhclZhbHVlOiBjbGVhclZhbHVlLFxuICAgICAgICAgICAgbG9hZE9wOiBjb2xvckxvYWRPcCxcbiAgICAgICAgICAgIHN0b3JlT3A6ICdzdG9yZScsXG4gICAgICAgICAgfSxcbiAgICAgICAgXSxcbiAgICAgICAgZGVwdGhTdGVuY2lsQXR0YWNobWVudDoge1xuICAgICAgICAgIHZpZXc6IHRoaXMuX19yZXNvdXJjZXMuZ2V0U3lzdGVtRGVwdGhUZXh0dXJlVmlldygpISxcbiAgICAgICAgICBkZXB0aENsZWFyVmFsdWU6IGRlcHRoQ2xlYXJWYWx1ZSxcbiAgICAgICAgICBkZXB0aExvYWRPcDogZGVwdGhMb2FkT3AsXG4gICAgICAgICAgZGVwdGhTdG9yZU9wOiAnc3RvcmUnLFxuICAgICAgICB9LFxuICAgICAgICBsYWJlbDogcmVuZGVyUGFzcy51bmlxdWVOYW1lLFxuICAgICAgfTtcbiAgICAgIHNldFN0ZW5jaWxPcHMocmVuZGVyUGFzc0Rlc2NyaXB0b3IuZGVwdGhTdGVuY2lsQXR0YWNobWVudCEsIHN5c3RlbURlcHRoRm9ybWF0LCBzdGVuY2lsQ2xlYXJWYWx1ZSk7XG4gICAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXIgPSB0aGlzLl9fYmVnaW5SZW5kZXJQYXNzKHJlbmRlclBhc3NEZXNjcmlwdG9yKTtcbiAgICB9XG4gIH1cblxuICAvKiogVGhlIGZvcm1hdCBvZiB0aGUgZGVwdGggdmlldyB0aGF0IF9fY29sbGVjdFJlbmRlclBhc3NUYXJnZXRWaWV3cyBjb2xsZWN0cyBmb3IgdGhlIHJlbmRlciBwYXNzLCBpZiBhbnkuICovXG4gIHByaXZhdGUgX19nZXRUYXJnZXREZXB0aEZvcm1hdChyZW5kZXJQYXNzOiBSZW5kZXJQYXNzLCB0YXJnZXRLaW5kOiBudW1iZXIpOiBHUFVUZXh0dXJlRm9ybWF0IHwgdW5kZWZpbmVkIHtcbiAgICBpZiAodGFyZ2V0S2luZCA9PT0gUkVOREVSX1BBU1NfVEFSR0VUX0tJTkRfQ0FOVkFTKSB7XG4gICAgICByZXR1cm4gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLnN5c3RlbURlcHRoRm9ybWF0O1xuICAgIH1cbiAgICBjb25zdCBkZXB0aEF0dGFjaG1lbnQgPSByZW5kZXJQYXNzLmdldEZyYW1lYnVmZmVyKCk/LmRlcHRoQXR0YWNobWVudDtcbiAgICBpZiAoZGVwdGhBdHRhY2htZW50ID09IG51bGwpIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIHJldHVybiAodGhpcy5fX2dldFJlc291cmNlKGRlcHRoQXR0YWNobWVudC5fdGV4dHVyZVJlc291cmNlVWlkKSBhcyBHUFVUZXh0dXJlIHwgdW5kZWZpbmVkKT8uZm9ybWF0O1xuICB9XG5cbiAgLyoqXG4gICAqIFdoZXRoZXIgdGhlIGRlcHRoIGJ1ZmZlciB0aGF0IGEgY2xlYXIgb2YgdGhlIHJlbmRlciBwYXNzIHdvdWxkIGF0dGFjaCBoYXMgYSBzdGVuY2lsLiBBIGZyYW1lYnVmZmVyIHdpdGhvdXQgYSBkZXB0aFxuICAgKiBhdHRhY2htZW50IGhhcyBub25lOiB0aGUgc3lzdGVtIGRlcHRoIGJ1ZmZlciB0aGF0IGFuIE1TQUEgcGFzcyBhdHRhY2hlcyB0aGVuIGlzIG5vdCBpdHMuXG4gICAqL1xuICBwcml2YXRlIF9faGFzU3RlbmNpbFRvQ2xlYXIocmVuZGVyUGFzczogUmVuZGVyUGFzcykge1xuICAgIGNvbnN0IGZyYW1lYnVmZmVyID0gcmVuZGVyUGFzcy5nZXRGcmFtZWJ1ZmZlcigpO1xuICAgIGlmIChmcmFtZWJ1ZmZlciA9PSBudWxsKSB7XG4gICAgICByZXR1cm4gaGFzU3RlbmNpbEFzcGVjdCh0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlciEuc3lzdGVtRGVwdGhGb3JtYXQpO1xuICAgIH1cbiAgICBjb25zdCBkZXB0aEF0dGFjaG1lbnQgPSBmcmFtZWJ1ZmZlci5kZXB0aEF0dGFjaG1lbnQ7XG4gICAgaWYgKGRlcHRoQXR0YWNobWVudCA9PSBudWxsKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGNvbnN0IGRlcHRoVGV4dHVyZSA9IHRoaXMuX19nZXRSZXNvdXJjZShkZXB0aEF0dGFjaG1lbnQuX3RleHR1cmVSZXNvdXJjZVVpZCkgYXMgR1BVVGV4dHVyZSB8IHVuZGVmaW5lZDtcbiAgICAvLyBXaXRob3V0IGl0cyB0ZXh0dXJlIHRoZSBmb3JtYXQgaXMgbm90IGtub3duIGhlcmU7IHRoZSBzdGVuY2lsIG9wcyBvZiB0aGUgYXR0YWNobWVudCB0aGVuIGRlY2lkZS5cbiAgICByZXR1cm4gZGVwdGhUZXh0dXJlID09IG51bGwgfHwgaGFzU3RlbmNpbEFzcGVjdChkZXB0aFRleHR1cmUuZm9ybWF0KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDbGVhcnMgdGhlIGZyYW1lYnVmZmVyIHdpdGggdGhlIHNwZWNpZmllZCBjbGVhciB2YWx1ZXMuXG4gICAqIFRoaXMgbWV0aG9kIGlzIGV4ZWN1dGVkIHdoZW4gdGhlIHJlbmRlciBwYXNzIGhhcyBubyBlbnRpdGllcyB0byByZW5kZXIsXG4gICAqIGJ1dCBzdGlsbCBuZWVkcyB0byBwZXJmb3JtIGNsZWFyIG9wZXJhdGlvbnMuXG4gICAqXG4gICAqIEBwYXJhbSByZW5kZXJQYXNzIC0gVGhlIHJlbmRlciBwYXNzIGNvbnRhaW5pbmcgY2xlYXIgc2V0dGluZ3MgYW5kIHRhcmdldCBmcmFtZWJ1ZmZlclxuICAgKi9cbiAgY2xlYXJGcmFtZUJ1ZmZlcihlbmdpbmU6IEVuZ2luZSwgcmVuZGVyUGFzczogUmVuZGVyUGFzcywgZGlzcGxheUlkeDogbnVtYmVyKSB7XG4gICAgLy8gRXZlcnkgcnVuIG9mIGEgcmVuZGVyIHBhc3MgYmVnaW5zIGhlcmUuIEFuIGVuY29kZXIgc3RpbGwgb3BlbiBmcm9tIHRoZSBwcmV2aW91cyBydW4gb2YgdGhpcyByZW5kZXIgcGFzcyBubyBsb25nZXJcbiAgICAvLyBiZWxvbmdzIHRvIGl0OiB0aGUgc2FtZS1wYXNzIHNob3J0Y3V0IG9mIGNyZWF0ZVJlbmRlclBhc3NFbmNvZGVyIG11c3Qgbm90IGtlZXAgaXQgKHRoZSBuZXcgcnVuIGdvZXMgdGhyb3VnaCB0aGVcbiAgICAvLyBtZXJnZSBjaGVjaywgd2hpY2ggaG9ub3JzIGl0cyBjbGVhcnMpLCBhbmQgZW5kaW5nIGl0IG11c3Qgbm90IGV4ZWN1dGUgdGhlIGJ1bmRsZSBvZiB0aGUgbmV3IHJ1biBpbnRvIGl0LlxuICAgIGlmICh0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJPd25lciA9PT0gcmVuZGVyUGFzcykge1xuICAgICAgdGhpcy5fX3JlbmRlclBhc3NFbmNvZGVyT3duZXIgPSB1bmRlZmluZWQ7XG4gICAgICB0aGlzLl9fcmVuZGVyUGFzc0VuY29kZXJEaXNwbGF5SWR4ID0gLTE7XG4gICAgfVxuICAgIGlmIChyZW5kZXJQYXNzLmVudGl0aWVzLmxlbmd0aCA+IDApIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgLy8gdGhpcyBtZXRob2QgaXMgZXhlY3V0ZWQgd2hlbiB0aGUgcmVuZGVyUGFzcyBoYXMgbm8gZW50aXRpZXMuXG4gICAgLy8gSWYgdGhlIHJlbmRlclBhc3MgaGFzIGVudGl0aWVzLCB0aGUgY2xlYXIgb3BlcmF0aW9uIGlzIGV4ZWN1dGVkIGluIHRoZSBjcmVhdGVSZW5kZXJQYXNzRW5jb2RlciBtZXRob2QuXG5cbiAgICAvLyBBIHRhcmdldCB3aXRob3V0IGEgc3RlbmNpbCBoYXMgbm9uZSB0byBjbGVhciAodGhlIHN0ZW5jaWwgcmVxdWVzdCBtdXN0IG5vdCBrZWVwIGEgZGVwdGggY2xlYXIgZnJvbSBkZWZlcnJpbmcpLlxuICAgIGNvbnN0IHRvQ2xlYXJTdGVuY2lsID0gcmVuZGVyUGFzcy50b0NsZWFyU3RlbmNpbEJ1ZmZlciAmJiB0aGlzLl9faGFzU3RlbmNpbFRvQ2xlYXIocmVuZGVyUGFzcyk7XG4gICAgaWYgKCFyZW5kZXJQYXNzLnRvQ2xlYXJDb2xvckJ1ZmZlciAmJiAhcmVuZGVyUGFzcy50b0NsZWFyRGVwdGhCdWZmZXIgJiYgIXRvQ2xlYXJTdGVuY2lsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3Qgd2ViWFJTeXN0ZW0gPSBlbmdpbmUuX3dlYlhSU3lzdGVtSWZFbmFibGVkO1xuICAgIGNvbnN0IGlzWHJUYXJnZXQgPSByZW5kZXJQYXNzLmdldEZyYW1lYnVmZmVyKCkgPT0gbnVsbCAmJiB3ZWJYUlN5c3RlbT8uaXNXZWJYUk1vZGUgJiYgcmVuZGVyUGFzcy5pc091dHB1dEZvclZyO1xuICAgIGlmIChyZW5kZXJQYXNzLmdldFJlc29sdmVGcmFtZWJ1ZmZlcigpID09IG51bGwgJiYgIWlzWHJUYXJnZXQpIHtcbiAgICAgIC8vIE5vdGhpbmcgaXMgZHJhd24gYnkgdGhpcyByZW5kZXIgcGFzcywgc28gYmVnaW5uaW5nIGEgcmVuZGVyIHBhc3Mgb25seSB0byBjbGVhciBpcyBkZWZlcnJlZC5cbiAgICAgIC8vIFRoZSBjbGVhciBpcyBmb2xkZWQgaW50byB0aGUgbG9hZCBvcHMgb2YgdGhlIG5leHQgcmVuZGVyIHBhc3Mgb24gdGhlIHNhbWUgYXR0YWNobWVudHNcbiAgICAgIC8vIChzZWUgY3JlYXRlUmVuZGVyUGFzc0VuY29kZXIpLCBvciBlbmNvZGVkIG9uIGl0cyBvd24gd2hlbiBzb21ldGhpbmcgZWxzZSBjb21lcyBmaXJzdC5cbiAgICAgIGNvbnN0IHRhcmdldFZpZXdzID0gdGhpcy5fX2NhbmRpZGF0ZVJlbmRlclBhc3NUYXJnZXRWaWV3cztcbiAgICAgIGNvbnN0IHRhcmdldEtpbmQgPSB0aGlzLl9fY29sbGVjdFJlbmRlclBhc3NUYXJnZXRWaWV3cyhlbmdpbmUsIHJlbmRlclBhc3MsIHRhcmdldFZpZXdzKTtcbiAgICAgIGNvbnN0IHBlbmRpbmdDbGVhciA9IHRoaXMuX19wZW5kaW5nQ2xlYXI7XG4gICAgICBpZiAocGVuZGluZ0NsZWFyLmFjdGl2ZSkge1xuICAgICAgICBpZiAoXG4gICAgICAgICAgdGFyZ2V0S2luZCAhPT0gcGVuZGluZ0NsZWFyLnRhcmdldEtpbmQgfHxcbiAgICAgICAgICAhV2ViR3B1UmVuZGVyUGFzc0VuY29kZXJzLl9faXNTYW1lVGFyZ2V0Vmlld3ModGFyZ2V0Vmlld3MsIHBlbmRpbmdDbGVhci50YXJnZXRWaWV3cylcbiAgICAgICAgKSB7XG4gICAgICAgICAgdGhpcy5fX2VuY29kZVBlbmRpbmdDbGVhcigpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBpZiAoIXBlbmRpbmdDbGVhci5hY3RpdmUpIHtcbiAgICAgICAgcGVuZGluZ0NsZWFyLmFjdGl2ZSA9IHRydWU7XG4gICAgICAgIHBlbmRpbmdDbGVhci50YXJnZXRLaW5kID0gdGFyZ2V0S2luZDtcbiAgICAgICAgcGVuZGluZ0NsZWFyLmRlcHRoRm9ybWF0ID0gdGhpcy5fX2dldFRhcmdldERlcHRoRm9ybWF0KHJlbmRlclBhc3MsIHRhcmdldEtpbmQpO1xuICAgICAgICBwZW5kaW5nQ2xlYXIubGFiZWwgPSByZW5kZXJQYXNzLnVuaXF1ZU5hbWU7XG4gICAgICAgIC8vIFN3YXAgdGhlIHNjcmF0Y2ggYXJyYXlzIGluc3RlYWQgb2YgY29weWluZyB0aGUgdmlld3MuXG4gICAgICAgIHRoaXMuX19jYW5kaWRhdGVSZW5kZXJQYXNzVGFyZ2V0Vmlld3MgPSBwZW5kaW5nQ2xlYXIudGFyZ2V0Vmlld3M7XG4gICAgICAgIHBlbmRpbmdDbGVhci50YXJnZXRWaWV3cyA9IHRhcmdldFZpZXdzO1xuICAgICAgfVxuICAgICAgLy8gQSBsYXRlciBjbGVhciBvZiB0aGUgc2FtZSBhdHRhY2htZW50IG92ZXJyaWRlcyBhbiBlYXJsaWVyIG9uZS5cbiAgICAgIGlmIChyZW5kZXJQYXNzLnRvQ2xlYXJDb2xvckJ1ZmZlcikge1xuICAgICAgICBjb25zdCBjbGVhckNvbG9yID0gcmVuZGVyUGFzcy5jbGVhckNvbG9yO1xuICAgICAgICBwZW5kaW5nQ2xlYXIuaXNDb2xvckNsZWFyID0gdHJ1ZTtcbiAgICAgICAgcGVuZGluZ0NsZWFyLmNsZWFyQ29sb3IuciA9IGNsZWFyQ29sb3IueDtcbiAgICAgICAgcGVuZGluZ0NsZWFyLmNsZWFyQ29sb3IuZyA9IGNsZWFyQ29sb3IueTtcbiAgICAgICAgcGVuZGluZ0NsZWFyLmNsZWFyQ29sb3IuYiA9IGNsZWFyQ29sb3IuejtcbiAgICAgICAgcGVuZGluZ0NsZWFyLmNsZWFyQ29sb3IuYSA9IGNsZWFyQ29sb3IudztcbiAgICAgIH1cbiAgICAgIGlmIChyZW5kZXJQYXNzLnRvQ2xlYXJEZXB0aEJ1ZmZlcikge1xuICAgICAgICBwZW5kaW5nQ2xlYXIuaXNEZXB0aENsZWFyID0gdHJ1ZTtcbiAgICAgICAgcGVuZGluZ0NsZWFyLmNsZWFyRGVwdGggPSByZW5kZXJQYXNzLmNsZWFyRGVwdGg7XG4gICAgICB9XG4gICAgICBpZiAodG9DbGVhclN0ZW5jaWwpIHtcbiAgICAgICAgcGVuZGluZ0NsZWFyLmlzU3RlbmNpbENsZWFyID0gdHJ1ZTtcbiAgICAgICAgcGVuZGluZ0NsZWFyLmNsZWFyU3RlbmNpbCA9IHJlbmRlclBhc3MuY2xlYXJTdGVuY2lsO1xuICAgICAgfVxuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICAvLyBBIE1TQUEgcGFzcyB3b3VsZCByZXNvbHZlIGludG8gaXRzIHJlc29sdmUgdGFyZ2V0IGF0IHRoZSBlbmQgb2YgdGhlIHBhc3MsIHdoaWNoIHRoZVxuICAgIC8vIHN0YW5kYWxvbmUgY2xlYXIgYmVsb3cgbmV2ZXIgZGlkLCBzbyBpdCBpcyBub3QgbWVyZ2VkLlxuICAgIHRoaXMuZmx1c2hSZW5kZXJQYXNzV29yaygpO1xuXG4gICAgY29uc3QgY29sb3JBdHRhY2htZW50czogR1BVUmVuZGVyUGFzc0NvbG9yQXR0YWNobWVudFtdID0gW107XG4gICAgbGV0IGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQ6IEdQVVJlbmRlclBhc3NEZXB0aFN0ZW5jaWxBdHRhY2htZW50IHwgdW5kZWZpbmVkO1xuICAgIGNvbnN0IHdlYnhyU3lzdGVtID0gZW5naW5lLl93ZWJYUlN5c3RlbUlmRW5hYmxlZDtcbiAgICBpZiAocmVuZGVyUGFzcy50b0NsZWFyQ29sb3JCdWZmZXIpIHtcbiAgICAgIGNvbnN0IGZyYW1lYnVmZmVyID0gcmVuZGVyUGFzcy5nZXRGcmFtZWJ1ZmZlcigpO1xuICAgICAgaWYgKGZyYW1lYnVmZmVyICE9IG51bGwpIHtcbiAgICAgICAgZm9yIChsZXQgY29sb3JBdHRhY2htZW50IG9mIGZyYW1lYnVmZmVyLmNvbG9yQXR0YWNobWVudHMpIHtcbiAgICAgICAgICBjb25zdCB0ZXh0dXJlVmlldyA9IHRoaXMuX19nZXRSZXNvdXJjZShcbiAgICAgICAgICAgIGNvbG9yQXR0YWNobWVudC5fdGV4dHVyZVZpZXdBc1JlbmRlclRhcmdldFJlc291cmNlVWlkXG4gICAgICAgICAgKSBhcyBHUFVUZXh0dXJlVmlldztcbiAgICAgICAgICBjb2xvckF0dGFjaG1lbnRzLnB1c2goe1xuICAgICAgICAgICAgdmlldzogdGV4dHVyZVZpZXcsXG4gICAgICAgICAgICBjbGVhclZhbHVlOiB7XG4gICAgICAgICAgICAgIHI6IHJlbmRlclBhc3MuY2xlYXJDb2xvci54LFxuICAgICAgICAgICAgICBnOiByZW5kZXJQYXNzLmNsZWFyQ29sb3IueSxcbiAgICAgICAgICAgICAgYjogcmVuZGVyUGFzcy5jbGVhckNvbG9yLnosXG4gICAgICAgICAgICAgIGE6IHJlbmRlclBhc3MuY2xlYXJDb2xvci53LFxuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIGxvYWRPcDogJ2NsZWFyJyxcbiAgICAgICAgICAgIHN0b3JlT3A6ICdzdG9yZScsXG4gICAgICAgICAgfSk7XG4gICAgICAgIH1cbiAgICAgIH0gZWxzZSBpZiAod2VieHJTeXN0ZW0/LmlzV2ViWFJNb2RlICYmIHJlbmRlclBhc3MuaXNPdXRwdXRGb3JWcikge1xuICAgICAgICBjb25zdCB2aWV3ID0gZW5naW5lLmVuZ2luZVN0YXRlLnhyUG9zZVdlYkdQVSEudmlld3NbZGlzcGxheUlkeF07XG4gICAgICAgIGNvbnN0IHN1YkltYWdlID0gZW5naW5lLmVuZ2luZVN0YXRlLnhyR3B1QmluZGluZy5nZXRWaWV3U3ViSW1hZ2UoXG4gICAgICAgICAgZW5naW5lLmVuZ2luZVN0YXRlLnhyUHJvamVjdGlvbkxheWVyV2ViR1BVISxcbiAgICAgICAgICB2aWV3XG4gICAgICAgICk7XG4gICAgICAgIGNvbG9yQXR0YWNobWVudHMucHVzaCh7XG4gICAgICAgICAgdmlldzogc3ViSW1hZ2UuY29sb3JUZXh0dXJlLmNyZWF0ZVZpZXcoc3ViSW1hZ2UuZ2V0Vmlld0Rlc2NyaXB0b3IoKSksXG4gICAgICAgICAgY2xlYXJWYWx1ZToge1xuICAgICAgICAgICAgcjogcmVuZGVyUGFzcy5jbGVhckNvbG9yLngsXG4gICAgICAgICAgICBnOiByZW5kZXJQYXNzLmNsZWFyQ29sb3IueSxcbiAgICAgICAgICAgIGI6IHJlbmRlclBhc3MuY2xlYXJDb2xvci56LFxuICAgICAgICAgICAgYTogcmVuZGVyUGFzcy5jbGVhckNvbG9yLncsXG4gICAgICAgICAgfSxcbiAgICAgICAgICBsb2FkT3A6ICdjbGVhcicsXG4gICAgICAgICAgc3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgICAgfSk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBjb2xvckF0dGFjaG1lbnRzLnB1c2goe1xuICAgICAgICAgIHZpZXc6IHRoaXMuX19nZXRDb250ZXh0Q3VycmVudFRleHR1cmVWaWV3KCksXG4gICAgICAgICAgY2xlYXJWYWx1ZToge1xuICAgICAgICAgICAgcjogcmVuZGVyUGFzcy5jbGVhckNvbG9yLngsXG4gICAgICAgICAgICBnOiByZW5kZXJQYXNzLmNsZWFyQ29sb3IueSxcbiAgICAgICAgICAgIGI6IHJlbmRlclBhc3MuY2xlYXJDb2xvci56LFxuICAgICAgICAgICAgYTogcmVuZGVyUGFzcy5jbGVhckNvbG9yLncsXG4gICAgICAgICAgfSxcbiAgICAgICAgICBsb2FkT3A6ICdjbGVhcicsXG4gICAgICAgICAgc3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgfVxuICAgIGlmIChyZW5kZXJQYXNzLnRvQ2xlYXJEZXB0aEJ1ZmZlciB8fCB0b0NsZWFyU3RlbmNpbCkge1xuICAgICAgY29uc3QgZGVwdGhMb2FkT3A6IEdQVUxvYWRPcCA9IHJlbmRlclBhc3MudG9DbGVhckRlcHRoQnVmZmVyID8gJ2NsZWFyJyA6ICdsb2FkJztcbiAgICAgIGNvbnN0IHN0ZW5jaWxDbGVhclZhbHVlID0gdG9DbGVhclN0ZW5jaWwgPyByZW5kZXJQYXNzLmNsZWFyU3RlbmNpbCA6IHVuZGVmaW5lZDtcbiAgICAgIGNvbnN0IGZyYW1lYnVmZmVyID0gcmVuZGVyUGFzcy5nZXRGcmFtZWJ1ZmZlcigpO1xuICAgICAgbGV0IGRlcHRoRm9ybWF0OiBHUFVUZXh0dXJlRm9ybWF0O1xuICAgICAgaWYgKGZyYW1lYnVmZmVyICE9IG51bGwgJiYgZnJhbWVidWZmZXIuZGVwdGhBdHRhY2htZW50ICE9IG51bGwpIHtcbiAgICAgICAgY29uc3QgZGVwdGhUZXh0dXJlVmlldyA9IHRoaXMuX19nZXRSZXNvdXJjZShcbiAgICAgICAgICBmcmFtZWJ1ZmZlci5kZXB0aEF0dGFjaG1lbnQuX3RleHR1cmVWaWV3QXNSZW5kZXJUYXJnZXRSZXNvdXJjZVVpZFxuICAgICAgICApIGFzIEdQVVRleHR1cmVWaWV3O1xuICAgICAgICBkZXB0aEZvcm1hdCA9ICh0aGlzLl9fZ2V0UmVzb3VyY2UoZnJhbWVidWZmZXIuZGVwdGhBdHRhY2htZW50Ll90ZXh0dXJlUmVzb3VyY2VVaWQpIGFzIEdQVVRleHR1cmUpLmZvcm1hdDtcbiAgICAgICAgZGVwdGhTdGVuY2lsQXR0YWNobWVudCA9IHtcbiAgICAgICAgICB2aWV3OiBkZXB0aFRleHR1cmVWaWV3LFxuICAgICAgICAgIGRlcHRoQ2xlYXJWYWx1ZTogcmVuZGVyUGFzcy5jbGVhckRlcHRoLFxuICAgICAgICAgIGRlcHRoTG9hZE9wLFxuICAgICAgICAgIGRlcHRoU3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgICAgfTtcbiAgICAgIH0gZWxzZSBpZiAod2VieHJTeXN0ZW0/LmlzV2ViWFJNb2RlICYmIHJlbmRlclBhc3MuaXNPdXRwdXRGb3JWcikge1xuICAgICAgICBjb25zdCB2aWV3ID0gZW5naW5lLmVuZ2luZVN0YXRlLnhyUG9zZVdlYkdQVSEudmlld3NbZGlzcGxheUlkeF07XG4gICAgICAgIGNvbnN0IHN1YkltYWdlID0gZW5naW5lLmVuZ2luZVN0YXRlLnhyR3B1QmluZGluZy5nZXRWaWV3U3ViSW1hZ2UoXG4gICAgICAgICAgZW5naW5lLmVuZ2luZVN0YXRlLnhyUHJvamVjdGlvbkxheWVyV2ViR1BVISxcbiAgICAgICAgICB2aWV3XG4gICAgICAgICk7XG4gICAgICAgIGRlcHRoRm9ybWF0ID0gc3ViSW1hZ2UuZGVwdGhTdGVuY2lsVGV4dHVyZS5mb3JtYXQ7XG4gICAgICAgIGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQgPSB7XG4gICAgICAgICAgdmlldzogc3ViSW1hZ2UuZGVwdGhTdGVuY2lsVGV4dHVyZS5jcmVhdGVWaWV3KHN1YkltYWdlLmdldFZpZXdEZXNjcmlwdG9yKCkpLFxuICAgICAgICAgIGRlcHRoQ2xlYXJWYWx1ZTogcmVuZGVyUGFzcy5jbGVhckRlcHRoLFxuICAgICAgICAgIGRlcHRoTG9hZE9wLFxuICAgICAgICAgIGRlcHRoU3RvcmVPcDogJ3N0b3JlJyxcbiAgICAgICAgfTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGRlcHRoRm9ybWF0ID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLnN5c3RlbURlcHRoRm9ybWF0O1xuICAgICAgICBkZXB0aFN0ZW5jaWxBdHRhY2htZW50ID0ge1xuICAgICAgICAgIHZpZXc6IHRoaXMuX19yZXNvdXJjZXMuZ2V0U3lzdGVtRGVwdGhUZXh0dXJlVmlldygpISxcbiAgICAgICAgICBkZXB0aENsZWFyVmFsdWU6IHJlbmRlclBhc3MuY2xlYXJEZXB0aCxcbiAgICAgICAgICBkZXB0aExvYWRPcCxcbiAgICAgICAgICBkZXB0aFN0b3JlT3A6ICdzdG9yZScsXG4gICAgICAgIH07XG4gICAgICB9XG4gICAgICBzZXRTdGVuY2lsT3BzKGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQsIGRlcHRoRm9ybWF0LCBzdGVuY2lsQ2xlYXJWYWx1ZSk7XG4gICAgfVxuXG4gICAgY29uc3QgcmVuZGVyUGFzc0Rlc2NyaXB0b3I6IEdQVVJlbmRlclBhc3NEZXNjcmlwdG9yID0ge1xuICAgICAgY29sb3JBdHRhY2htZW50czogY29sb3JBdHRhY2htZW50cyxcbiAgICAgIGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQ6IGRlcHRoU3RlbmNpbEF0dGFjaG1lbnQsXG4gICAgICBsYWJlbDogcmVuZGVyUGFzcy51bmlxdWVOYW1lLFxuICAgIH07XG4gICAgY29uc3QgcGFzc0VuY29kZXIgPSB0aGlzLl9fYmVnaW5SZW5kZXJQYXNzKHJlbmRlclBhc3NEZXNjcmlwdG9yKTtcbiAgICBwYXNzRW5jb2Rlci5lbmQoKTtcbiAgfVxuXG4gIGdldEVmZmVrc2VlclJlbmRlclBhc3NPcHRpb25zKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIHJlbmRlclBhc3M/OiBSZW5kZXJQYXNzLFxuICAgIGRpc3BsYXlJZHggPSAwXG4gICk6IHsgY29sb3JGb3JtYXQ/OiBHUFVUZXh0dXJlRm9ybWF0OyBkZXB0aEZvcm1hdD86IEdQVVRleHR1cmVGb3JtYXQgfSB7XG4gICAgcmV0dXJuIHRoaXMuX19leHRlcm5hbFJlbmRlclBhc3MuZ2V0RWZmZWtzZWVyUmVuZGVyUGFzc09wdGlvbnMoZW5naW5lLCByZW5kZXJQYXNzLCBkaXNwbGF5SWR4KTtcbiAgfVxuXG4gIGdldE9yQ3JlYXRlUmVuZGVyUGFzc0VuY29kZXJGb3JFZmZla3NlZXJFeHRlcm5hbFJlbmRlcmluZyhcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLFxuICAgIGRpc3BsYXlJZHg6IG51bWJlclxuICApOiBHUFVSZW5kZXJQYXNzRW5jb2RlciB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19leHRlcm5hbFJlbmRlclBhc3MuZ2V0T3JDcmVhdGVSZW5kZXJQYXNzRW5jb2RlckZvckVmZmVrc2VlckV4dGVybmFsUmVuZGVyaW5nKFxuICAgICAgZW5naW5lLFxuICAgICAgcmVuZGVyUGFzcyxcbiAgICAgIGRpc3BsYXlJZHhcbiAgICApO1xuICB9XG5cbiAgZW5kUmVuZGVyUGFzc0VuY29kZXJGb3JFeHRlcm5hbFJlbmRlcmluZygpIHtcbiAgICB0aGlzLl9fZXh0ZXJuYWxSZW5kZXJQYXNzLmVuZFJlbmRlclBhc3NFbmNvZGVyRm9yRXh0ZXJuYWxSZW5kZXJpbmcoKTtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQU1BLFNBQVMsd0JBQXdCO0FBRWpDLFNBQVMsZ0NBQWdDO0FBS3pDLElBQU0sK0JBQStCO0FBQ3JDLElBQU0sdUNBQXVDO0FBQzdDLElBQU0sc0NBQXNDO0FBQzVDLElBQU0saUNBQWlDO0FBTXZDLFNBQVMsY0FDUCxZQUNBLFFBQ0EsbUJBQ0E7QUFDQSxNQUFJLENBQUMsaUJBQWlCLE1BQU0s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QUFRLFlBQVksVUFBVTtBQUFBLEVBQy9GO0FBQUEsRUFFQSwwREFDRSxRQUNBLFlBQ0EsWUFDa0M7QUFDbEMsV0FBTyxLQUFLQSxHQUFxQjtBQUFBLE1BQy9CO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxJQUNGO0FBQUEsRUFDRjtBQUFBLEVBRUEsMkNBQTJDO0FBQ3pDLFNBQUtBLEdBQXFCLHlDQUF5QztBQUFBLEVBQ3JFO0FBQ0Y7IiwKICAibmFtZXMiOiBbIl9fcmVuZGVyUGFzc0VuY29kZXJEaXNwbGF5SWR4IiwgIl9fcmVuZGVyUGFzc0VuY29kZXJUYXJnZXRLaW5kIiwgIl9fc3RlbmNpbFJlZmVyZW5jZSIsICJfX3JlbmRlclBhc3NFbmNvZGVyVGFyZ2V0Vmlld3MiLCAiX19jYW5kaWRhdGVSZW5kZXJQYXNzVGFyZ2V0Vmlld3MiLCAiX19wZW5kaW5nQ2xlYXIiLCAiX19pc1N5c3RlbURlcHRoVGV4dHVyZVJlY29yZGVkIiwgIl9fcmVzb3VyY2VzIiwgIl9fZXh0ZXJuYWxSZW5kZXJQYXNzIiwgIl9fZ2V0UmVzb3VyY2UiLCAiX19nZXRDb250ZXh0Q3VycmVudFRleHR1cmVWaWV3IiwgIl9fYWRkVGltZXN0YW1wV3JpdGVzIiwgIl9fcmVuZGVyUGFzc0VuY29kZXIiLCAiX19lbmRSZW5kZXJQYXNzRW5jb2RlciIsICJfX3dlYkdwdURldmljZVdyYXBwZXIiLCAiX19nZXRHcHVUaW1lciIsICJfX2RlZmVycmVkU3lzdGVtRGVwdGhDbGVhclZhbHVlIiwgIl9fcmVzZXRQZW5kaW5nQ2xlYXIiLCAiX19jb250ZXh0Q3VycmVudFRleHR1cmVWaWV3IiwgIl9fY29sbGVjdFJlbmRlclBhc3NUYXJnZXRWaWV3cyIsICJfX3JlbmRlclBhc3NFbmNvZGVyT3duZXIiLCAiX19pc1NhbWVUYXJnZXRWaWV3cyIsICJfX2FwcGx5U3RlbmNpbFJlZmVyZW5jZSIsICJfX2VuY29kZVBlbmRpbmdDbGVhciIsICJfX2JlZ2luUmVuZGVyUGFzc0VuY29kZXIiLCAiX19pc1RleHR1cmVBc0F0dGFjaG1lbnRWaWV3U3VwcG9ydGVkIiwgIl9fdGV4dHVyZUFzQXR0YWNobWVudFZpZXdTdXBwb3J0IiwgIl9fYmVnaW5SZW5kZXJQYXNzIiwgIl9fZ2V0VGFyZ2V0RGVwdGhGb3JtYXQiLCAiX19oYXNTdGVuY2lsVG9DbGVhciJdCn0K
