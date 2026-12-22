import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import type { RenderBuffer } from '../../foundation/textures/RenderBuffer';
import type { WebGPUResourceHandle } from '../../types/CommonTypes';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import type { WebGpuRenderBundles } from '../draw/WebGpuRenderBundles';
import { hasStencilAspect } from '../pipelines/WebGpuRenderPipelines';
import type { WebGpuResource } from '../resources/WebGpuResourceRepository';
import { WebGpuExternalRenderPass } from './WebGpuExternalRenderPass';
import type { WebGpuGpuTimer } from './WebGpuGpuTimer';

// Kinds of attachment sets a render pass encoder can target. Render passes are merged into an
// open encoder only when both the kind and every attachment view match.
const RENDER_PASS_TARGET_KIND_NONE = 0;
const RENDER_PASS_TARGET_KIND_MSAA_RESOLVE = 1;
const RENDER_PASS_TARGET_KIND_FRAMEBUFFER = 2;
const RENDER_PASS_TARGET_KIND_CANVAS = 3;

/**
 * Adds the stencil ops to a depth-stencil attachment whose format has a stencil aspect (WebGPU requires them there
 * and forbids them elsewhere). The stencil is cleared when a clear value is given and kept otherwise.
 */
function setStencilOps(
  attachment: GPURenderPassDepthStencilAttachment,
  format: GPUTextureFormat,
  stencilClearValue: number | undefined
) {
  if (!hasStencilAspect(format)) {
    return;
  }
  attachment.stencilLoadOp = stencilClearValue != null ? 'clear' : 'load';
  attachment.stencilStoreOp = 'store';
  if (stencilClearValue != null) {
    attachment.stencilClearValue = stencilClearValue;
  }
}

/**
 * What `WebGpuRenderPassEncoders` needs from the resource repository that owns it.
 */
export interface WebGpuRenderPassEncoderResources {
  /** The device wrapper, which is set when the repository is given a device. */
  getDeviceWrapper(): WebGpuDeviceWrapper | undefined;
  /** The command encoder of the frame. */
  getCommandEncoder(): GPUCommandEncoder | undefined;
  /** Returns the WebGPU object of a resource handle. */
  getResource(handle: WebGPUResourceHandle): WebGpuResource | undefined;
  /** The depth texture view the engine renders the scene into before presenting it. */
  getSystemDepthTextureView(): GPUTextureView | undefined;
  /** The GPU timer that measures the render passes, when a frame is being measured. */
  getGpuTimer(): WebGpuGpuTimer | undefined;
  /** The render bundles recorded for the render passes. */
  getRenderBundles(): WebGpuRenderBundles;
}

/**
 * Begins and ends the render passes of the WebGPU backend, merges the passes that target the same
 * attachments into one encoder, and defers the clears of passes that draw nothing.
 *
 * Owned by `WebGpuResourceRepository`, which exposes these operations through its public methods.
 */
export class WebGpuRenderPassEncoders {
  private __resources: WebGpuRenderPassEncoderResources;
  private __externalRenderPass: WebGpuExternalRenderPass;
  private __renderPassEncoder?: GPURenderPassEncoder;
  private __renderPassEncoderOwner?: RenderPass;
  private __renderPassEncoderDisplayIdx = -1;
  private __renderPassEncoderTargetKind = RENDER_PASS_TARGET_KIND_NONE;
  /** The stencil reference set on the open render pass encoder (a new encoder starts with 0). */
  private __stencilReference = 0;
  private __renderPassEncoderTargetViews: (GPUTextureView | undefined)[] = [];
  /** Scratch array swapped with `__renderPassEncoderTargetViews` to avoid per-pass allocations. */
  private __candidateRenderPassTargetViews: (GPUTextureView | undefined)[] = [];
  /**
   * The clear of a render pass that draws nothing, not encoded yet. See clearFrameBuffer().
   * The object is reused to keep the per-frame path free of allocations.
   */
  private __pendingClear = {
    active: false,
    targetKind: RENDER_PASS_TARGET_KIND_NONE,
    targetViews: [] as (GPUTextureView | undefined)[],
    /** The format of the depth view (the last target view), which decides the stencil ops. */
    depthFormat: undefined as GPUTextureFormat | undefined,
    label: '',
    isColorClear: false,
    isDepthClear: false,
    isStencilClear: false,
    clearColor: { r: 0, g: 0, b: 0, a: 0 },
    clearDepth: 1,
    clearStencil: 0,
  };
  /** Whether a render pass recorded since the last submission attaches the current system depth texture. */
  private __isSystemDepthTextureRecorded = false;
  /** A depth clear of the system depth texture deferred to the next render pass attaching it. See flush(). */
  private __deferredSystemDepthClearValue: number | undefined;
  /** The canvas texture view of this frame, created once and invalidated after the frame is submitted. */
  private __contextCurrentTextureView?: GPUTextureView;
  private static __textureAsAttachmentViewSupport: boolean | undefined;

  constructor(resources: WebGpuRenderPassEncoderResources) {
    this.__resources = resources;
    this.__externalRenderPass = new WebGpuExternalRenderPass({
      getResource: handle => this.__getResource(handle),
      getRenderBundles: () => this.__resources.getRenderBundles(),
      getCommandEncoder: () => this.__resources.getCommandEncoder(),
      getContextCurrentTextureView: () => this.__getContextCurrentTextureView(),
      addTimestampWrites: renderPassDescriptor => this.__addTimestampWrites(renderPassDescriptor),
      flushRenderPassWork: () => this.flushRenderPassWork(),
      getRenderPassEncoder: () => this.__renderPassEncoder,
      setRenderPassEncoder: renderPassEncoder => {
        this.__renderPassEncoder = renderPassEncoder;
      },
      endRenderPassEncoder: () => this.__endRenderPassEncoder(),
    });
  }

  private get __webGpuDeviceWrapper(): WebGpuDeviceWrapper | undefined {
    return this.__resources.getDeviceWrapper();
  }

  private __getResource(handle: WebGPUResourceHandle): WebGpuResource | undefined {
    return this.__resources.getResource(handle);
  }

  private __getGpuTimer(): WebGpuGpuTimer | undefined {
    return this.__resources.getGpuTimer();
  }

  /** The render pass encoder that is currently open, if any. */
  getRenderPassEncoder(): GPURenderPassEncoder | undefined {
    return this.__renderPassEncoder;
  }

  /**
   * Defers a depth-only clear of the system depth texture with nothing drawn after it in this frame.
   * The texture is only a render attachment, so its contents can only be observed by later render
   * passes: the clear is deferred to the next render pass that attaches it (see __beginRenderPass).
   */
  deferPendingSystemDepthClearForFlush() {
    const pendingClear = this.__pendingClear;
    if (
      pendingClear.active &&
      !pendingClear.isColorClear &&
      !pendingClear.isStencilClear &&
      pendingClear.targetKind === RENDER_PASS_TARGET_KIND_CANVAS &&
      pendingClear.targetViews[pendingClear.targetViews.length - 1] === this.__resources.getSystemDepthTextureView()
    ) {
      this.__deferredSystemDepthClearValue = pendingClear.clearDepth;
      this.__resetPendingClear();
    }
  }

  /** A recreated system depth texture starts empty, so a deferred clear of the old one is dropped. */
  resetDeferredSystemDepthClear() {
    this.__deferredSystemDepthClearValue = undefined;
  }

  /**
   * Whether commands recorded and not submitted yet (render passes, or the pending clear) attach the current system
   * depth texture, which must then stay alive until they are submitted.
   */
  isSystemDepthTextureReferenced(): boolean {
    if (this.__isSystemDepthTextureRecorded) {
      return true;
    }
    const pendingClear = this.__pendingClear;
    const systemDepthTextureView = this.__resources.getSystemDepthTextureView();
    return pendingClear.active && pendingClear.targetViews.includes(systemDepthTextureView);
  }

  /** Called after a submission and when the system depth texture is replaced (nothing recorded attaches the new one). */
  resetRecordedSystemDepthTexture() {
    this.__isSystemDepthTextureRecorded = false;
  }

  /** The canvas texture view of the frame is dropped after the frame is submitted. */
  resetContextTextureView() {
    this.__contextCurrentTextureView = undefined;
  }

  /**
   * Creates a render pass encoder for immediate rendering commands.
   * This encoder is used for recording rendering commands that will be executed immediately.
   *
   * @param engine - The engine instance
   * @param renderPass - The render pass configuration including targets and clear values
   * @param displayIdx - The display index for stereo rendering (0 for left eye, 1 for right eye)
   */
  createRenderPassEncoder(engine: Engine, renderPass: RenderPass, displayIdx: number) {
    const targetViews = this.__candidateRenderPassTargetViews;
    const targetKind = this.__collectRenderPassTargetViews(engine, renderPass, targetViews);
    // The render pass keeps its open encoder only while it still targets the encoder's attachments: retargeted (e.g.
    // to another framebuffer), it begins a new one, so that it neither draws into nor sets the stencil reference of
    // the previous target.
    if (
      this.__renderPassEncoder != null &&
      this.__renderPassEncoderOwner === renderPass &&
      this.__renderPassEncoderDisplayIdx === displayIdx &&
      !this.__pendingClear.active &&
      targetKind === this.__renderPassEncoderTargetKind &&
      WebGpuRenderPassEncoders.__isSameTargetViews(targetViews, this.__renderPassEncoderTargetViews)
    ) {
      this.__applyStencilReference(renderPass);
      return;
    }

    let mergePendingClear = false;
    const pendingClear = this.__pendingClear;
    if (pendingClear.active) {
      if (
        targetKind !== RENDER_PASS_TARGET_KIND_NONE &&
        targetKind === pendingClear.targetKind &&
        WebGpuRenderPassEncoders.__isSameTargetViews(targetViews, pendingClear.targetViews)
      ) {
        // Nothing has been encoded between the pending clear and this render pass, so the clear
        // can be folded into the load ops of the render pass that is begun below.
        mergePendingClear = true;
      } else {
        this.__encodePendingClear();
      }
    }

    if (this.__renderPassEncoder != null) {
      if (
        !mergePendingClear &&
        targetKind !== RENDER_PASS_TARGET_KIND_NONE &&
        targetKind === this.__renderPassEncoderTargetKind &&
        !renderPass.toClearColorBuffer &&
        !renderPass.toClearDepthBuffer &&
        !renderPass.toClearStencilBuffer &&
        WebGpuRenderPassEncoders.__isSameTargetViews(targetViews, this.__renderPassEncoderTargetViews)
      ) {
        // Same attachments and nothing to clear: keep drawing into the open render pass.
        this.__renderPassEncoderOwner = renderPass;
        this.__renderPassEncoderDisplayIdx = displayIdx;
        this.__applyStencilReference(renderPass);
        return;
      }
      this.__endRenderPassEncoder();
    }

    this.__beginRenderPassEncoder(engine, renderPass, displayIdx, mergePendingClear);
    if (mergePendingClear) {
      this.__resetPendingClear();
    }

    if (this.__renderPassEncoder != null) {
      this.__renderPassEncoderOwner = renderPass;
      this.__renderPassEncoderDisplayIdx = displayIdx;
      this.__renderPassEncoderTargetKind = targetKind;
      this.__applyStencilReference(renderPass);
      // Swap the scratch arrays instead of copying the views.
      this.__candidateRenderPassTargetViews = this.__renderPassEncoderTargetViews;
      this.__renderPassEncoderTargetViews = targetViews;
    }
  }

  /**
   * Sets the render pass's stencil reference on the open encoder. Render bundles cannot set it: they draw with the
   * reference of the pass encoder when they are executed, so the bundles batched for the previous reference are
   * executed first.
   */
  private __applyStencilReference(renderPass: RenderPass) {
    const renderPassEncoder = this.__renderPassEncoder;
    const reference = renderPass.stencilReference;
    if (renderPassEncoder == null || reference === this.__stencilReference) {
      return;
    }
    this.__resources.getRenderBundles().executePendingBundles();
    renderPassEncoder.setStencilReference(reference);
    this.__stencilReference = reference;
  }

  private static __isSameTargetViews(a: (GPUTextureView | undefined)[], b: (GPUTextureView | undefined)[]) {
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
  private __collectRenderPassTargetViews(
    engine: Engine,
    renderPass: RenderPass,
    out: (GPUTextureView | undefined)[]
  ): number {
    out.length = 0;
    const framebuffer = renderPass.getFramebuffer();
    const resolveFramebuffer = renderPass.getResolveFramebuffer();
    const webGpuResources = { get: (handle: WebGPUResourceHandle) => this.__getResource(handle) };

    if (resolveFramebuffer != null && framebuffer != null) {
      for (let i = 0; i < resolveFramebuffer.colorAttachments.length; i++) {
        const colorAttachment = framebuffer.colorAttachments[i] as RenderBuffer;
        const resolveColorAttachment = resolveFramebuffer.colorAttachments[i] as RenderBuffer;
        out.push(webGpuResources.get(colorAttachment._textureViewAsRenderTargetResourceUid) as GPUTextureView);
        out.push(webGpuResources.get(resolveColorAttachment._textureViewAsRenderTargetResourceUid) as GPUTextureView);
      }
      let depthTextureView = this.__resources.getSystemDepthTextureView();
      const depthAttachment = framebuffer.depthAttachment;
      if (depthAttachment != null && webGpuResources.get(depthAttachment._textureResourceUid) != null) {
        depthTextureView = webGpuResources.get(depthAttachment._textureViewResourceUid) as GPUTextureView;
      }
      out.push(depthTextureView);
      return RENDER_PASS_TARGET_KIND_MSAA_RESOLVE;
    }

    if (framebuffer != null) {
      for (const colorAttachment of framebuffer.colorAttachments) {
        out.push(webGpuResources.get(colorAttachment._textureViewAsRenderTargetResourceUid) as GPUTextureView);
      }
      let depthTextureView: GPUTextureView | undefined;
      const depthAttachment = framebuffer.depthAttachment;
      if (depthAttachment != null && webGpuResources.get(depthAttachment._textureResourceUid) != null) {
        depthTextureView = webGpuResources.get(depthAttachment._textureViewAsRenderTargetResourceUid) as GPUTextureView;
      }
      out.push(depthTextureView);
      return RENDER_PASS_TARGET_KIND_FRAMEBUFFER;
    }

    if (engine._webXRSystemIfEnabled?.isWebXRMode && renderPass.isOutputForVr) {
      // WebXR sub-image views are created per render pass, so they are never merged.
      return RENDER_PASS_TARGET_KIND_NONE;
    }

    out.push(this.__getContextCurrentTextureView());
    out.push(this.__resources.getSystemDepthTextureView());
    return RENDER_PASS_TARGET_KIND_CANVAS;
  }

  /**
   * Returns the attachment for the current canvas texture of this frame.
   *
   * When the browser accepts a GPUTexture where a GPUTextureView is expected (the texture's default
   * view is used), the texture itself is returned. This saves a `createView()` call per frame.
   */
  private __getContextCurrentTextureView(): GPUTextureView {
    let view = this.__contextCurrentTextureView;
    if (view == null) {
      const texture = this.__webGpuDeviceWrapper!.context.getCurrentTexture();
      view = WebGpuRenderPassEncoders.__isTextureAsAttachmentViewSupported(this.__webGpuDeviceWrapper!.gpuDevice)
        ? (texture as unknown as GPUTextureView)
        : texture.createView();
      this.__contextCurrentTextureView = view;
    }
    return view;
  }

  /**
   * Detects once whether a GPUTexture can be passed as a render pass attachment view.
   * Browsers that do not support it throw a TypeError while converting the descriptor.
   */
  private static __isTextureAsAttachmentViewSupported(gpuDevice: GPUDevice): boolean {
    let supported = WebGpuRenderPassEncoders.__textureAsAttachmentViewSupport;
    if (supported !== undefined) {
      return supported;
    }
    let texture: GPUTexture | undefined;
    try {
      texture = gpuDevice.createTexture({
        size: [1, 1],
        format: 'rgba8unorm',
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
      });
      // The encoder is never finished or submitted, so this has no side effect on the GPU.
      const pass = gpuDevice.createCommandEncoder().beginRenderPass({
        colorAttachments: [{ view: texture as unknown as GPUTextureView, loadOp: 'clear', storeOp: 'store' }],
      });
      pass.end();
      supported = true;
    } catch {
      supported = false;
    } finally {
      texture?.destroy();
    }
    WebGpuRenderPassEncoders.__textureAsAttachmentViewSupport = supported;
    return supported;
  }

  /**
   * Begins a render pass on the frame's command encoder. A deferred clear of the system depth
   * texture (see flush()) is applied here to the first render pass that attaches it.
   */
  private __beginRenderPass(renderPassDescriptor: GPURenderPassDescriptor): GPURenderPassEncoder {
    const depthStencilAttachment = renderPassDescriptor.depthStencilAttachment;
    const isSystemDepthTextureAttached =
      depthStencilAttachment != null && depthStencilAttachment.view === this.__resources.getSystemDepthTextureView();
    if (isSystemDepthTextureAttached) {
      this.__isSystemDepthTextureRecorded = true;
    }
    const deferredDepthClearValue = this.__deferredSystemDepthClearValue;
    if (deferredDepthClearValue !== undefined) {
      if (isSystemDepthTextureAttached) {
        if (depthStencilAttachment.depthLoadOp === 'load') {
          depthStencilAttachment.depthLoadOp = 'clear';
          depthStencilAttachment.depthClearValue = deferredDepthClearValue;
        }
        this.__deferredSystemDepthClearValue = undefined;
      }
    }
    this.__addTimestampWrites(renderPassDescriptor);
    // A new render pass encoder starts with the stencil reference 0.
    this.__stencilReference = 0;
    return this.__resources.getCommandEncoder()!.beginRenderPass(renderPassDescriptor);
  }

  /** Lets the GPU timer measure the render pass while a frame is being measured. */
  private __addTimestampWrites(renderPassDescriptor: GPURenderPassDescriptor) {
    const gpuTimer = this.__getGpuTimer();
    if (gpuTimer == null || renderPassDescriptor.timestampWrites != null) {
      return;
    }
    const timestampWrites = gpuTimer.getTimestampWrites(renderPassDescriptor.label ?? 'renderPass');
    if (timestampWrites != null) {
      renderPassDescriptor.timestampWrites = timestampWrites;
    }
  }

  /**
   * Encodes the pending clear (see clearFrameBuffer) as a render pass of its own.
   * Anything recorded in the open render pass happened before the clear, so it is ended first.
   */
  private __encodePendingClear() {
    const pendingClear = this.__pendingClear;
    if (!pendingClear.active) {
      return;
    }
    this.__endRenderPassEncoder();
    // The attachments are the views recorded when the clear was requested (the colors, then the depth): the render
    // pass may have been retargeted since then (e.g. by its post-render callback).
    const targetViews = pendingClear.targetViews;
    const colorCount = targetViews.length - 1;
    const colorAttachments: GPURenderPassColorAttachment[] = [];
    const c = pendingClear.clearColor;
    for (let i = 0; i < colorCount; i++) {
      colorAttachments.push({
        view: targetViews[i] as GPUTextureView,
        clearValue: pendingClear.isColorClear ? { r: c.r, g: c.g, b: c.b, a: c.a } : undefined,
        loadOp: pendingClear.isColorClear ? 'clear' : 'load',
        storeOp: 'store',
      });
    }
    const depthView = targetViews[colorCount];
    let depthStencilAttachment: GPURenderPassDepthStencilAttachment | undefined;
    if (depthView != null) {
      depthStencilAttachment = {
        view: depthView,
        depthClearValue: pendingClear.isDepthClear ? pendingClear.clearDepth : undefined,
        depthLoadOp: pendingClear.isDepthClear ? 'clear' : 'load',
        depthStoreOp: 'store',
      };
      setStencilOps(
        depthStencilAttachment,
        pendingClear.depthFormat!,
        pendingClear.isStencilClear ? pendingClear.clearStencil : undefined
      );
    }
    const renderPassEncoder = this.__beginRenderPass({
      colorAttachments,
      depthStencilAttachment,
      label: pendingClear.label,
    });
    this.__resetPendingClear();
    renderPassEncoder.end();
  }

  private __resetPendingClear() {
    const pendingClear = this.__pendingClear;
    pendingClear.active = false;
    pendingClear.targetViews.length = 0;
    pendingClear.depthFormat = undefined;
    pendingClear.isColorClear = false;
    pendingClear.isDepthClear = false;
    pendingClear.isStencilClear = false;
  }

  /**
   * Ends the open render pass (if any) and encodes a pending clear, so that commands can be recorded
   * directly on the command encoder (copies, mipmap generation, external rendering, submission).
   */
  flushRenderPassWork() {
    this.__encodePendingClear();
    this.__endRenderPassEncoder();
  }

  /**
   * Ends the open render pass encoder, if any.
   *
   * A pending render bundle encoder is executed into the pass only when it was recorded for the
   * same render pass. Otherwise it belongs to a render pass that is still being recorded (the open
   * encoder is just being kept for merging) and must stay pending.
   */
  private __endRenderPassEncoder() {
    const renderPassEncoder = this.__renderPassEncoder;
    if (renderPassEncoder == null) {
      return;
    }
    this.__resources.getRenderBundles().executePendingBundles();
    this.__resources
      .getRenderBundles()
      .finishIntoPass(renderPassEncoder, this.__renderPassEncoderOwner, this.__renderPassEncoderDisplayIdx);
    renderPassEncoder.end();
    this.__renderPassEncoder = undefined;
    this.__renderPassEncoderOwner = undefined;
    this.__renderPassEncoderDisplayIdx = -1;
    this.__renderPassEncoderTargetKind = RENDER_PASS_TARGET_KIND_NONE;
  }

  /**
   * Begins a new render pass encoder for the render pass. The caller must have ended any open encoder.
   */
  private __beginRenderPassEncoder(
    engine: Engine,
    renderPass: RenderPass,
    displayIdx: number,
    mergePendingClear: boolean
  ) {
    const framebuffer = renderPass.getFramebuffer();
    const resolveFramebuffer = renderPass.getResolveFramebuffer();

    // A pending clear for the same attachments (see clearFrameBuffer) is folded into the load ops.
    // The render pass' own clears win because they would have been executed after the pending one.
    const pendingClear = mergePendingClear ? this.__pendingClear : undefined;
    let clearValue: GPUColorDict | undefined;
    if (renderPass.toClearColorBuffer) {
      clearValue = {
        r: renderPass.clearColor.x,
        g: renderPass.clearColor.y,
        b: renderPass.clearColor.z,
        a: renderPass.clearColor.w,
      };
    } else if (pendingClear?.isColorClear) {
      const c = pendingClear.clearColor;
      clearValue = { r: c.r, g: c.g, b: c.b, a: c.a };
    }
    let depthClearValue: number | undefined;
    if (renderPass.toClearDepthBuffer) {
      depthClearValue = renderPass.clearDepth;
    } else if (pendingClear?.isDepthClear) {
      depthClearValue = pendingClear.clearDepth;
    }
    let stencilClearValue: number | undefined;
    if (renderPass.toClearStencilBuffer) {
      stencilClearValue = renderPass.clearStencil;
    } else if (pendingClear?.isStencilClear) {
      stencilClearValue = pendingClear.clearStencil;
    }
    const colorLoadOp: GPULoadOp = clearValue != null ? 'clear' : 'load';
    const depthLoadOp: GPULoadOp = depthClearValue != null ? 'clear' : 'load';
    const systemDepthFormat = this.__webGpuDeviceWrapper!.systemDepthFormat;

    const webxrSystem = engine._webXRSystemIfEnabled;

    if (resolveFramebuffer != null && framebuffer != null) {
      let depthTextureView = this.__resources.getSystemDepthTextureView()!;
      let depthFormat = systemDepthFormat;
      if (framebuffer.depthAttachment != null) {
        const depthTexture = this.__getResource(framebuffer.depthAttachment._textureResourceUid) as GPUTexture;
        if (depthTexture != null) {
          depthTextureView = this.__getResource(framebuffer.depthAttachment._textureViewResourceUid) as GPUTextureView;
          depthFormat = depthTexture.format;
        }
      }
      const depthStencilAttachment: GPURenderPassDepthStencilAttachment = {
        view: depthTextureView,
        depthClearValue: depthClearValue,
        depthLoadOp: depthLoadOp,
        depthStoreOp: 'store',
      };
      setStencilOps(depthStencilAttachment, depthFormat, stencilClearValue);
      const renderPassDescriptor: GPURenderPassDescriptor = {
        colorAttachments: [],
        depthStencilAttachment,
        label: renderPass.uniqueName,
      };
      const colorAttachments: GPURenderPassColorAttachment[] = [];
      for (let i = 0; i < resolveFramebuffer.colorAttachments.length; i++) {
        const colorAttachment = framebuffer.colorAttachments[i] as RenderBuffer;
        const resolveColorAttachment = resolveFramebuffer.colorAttachments[i] as RenderBuffer;
        const textureView = this.__getResource(colorAttachment._textureViewAsRenderTargetResourceUid) as GPUTextureView;
        let resolveTextureView = this.__getResource(
          resolveColorAttachment._textureViewAsRenderTargetResourceUid
        ) as GPUTextureView;
        colorAttachments.push({
          view: textureView,
          resolveTarget: resolveTextureView,
          clearValue: clearValue,
          loadOp: colorLoadOp,
          storeOp: 'store',
        });
      }
      renderPassDescriptor.colorAttachments = colorAttachments as GPURenderPassColorAttachment[];
      this.__renderPassEncoder = this.__beginRenderPass(renderPassDescriptor);
    } else if (framebuffer != null) {
      let depthTextureView: GPUTextureView | undefined;
      let depthFormat: GPUTextureFormat | undefined;
      if (framebuffer.depthAttachment != null) {
        const depthTexture = this.__getResource(framebuffer.depthAttachment._textureResourceUid) as GPUTexture;
        if (depthTexture != null) {
          depthTextureView = this.__getResource(
            framebuffer.depthAttachment._textureViewAsRenderTargetResourceUid
          ) as GPUTextureView;
          depthFormat = depthTexture.format;
        }
      }
      let depthStencilAttachment: GPURenderPassDepthStencilAttachment | undefined;
      if (depthTextureView != null) {
        depthStencilAttachment = {
          view: depthTextureView,
          depthClearValue: depthClearValue,
          depthLoadOp: depthLoadOp,
          depthStoreOp: 'store',
        };
        setStencilOps(depthStencilAttachment, depthFormat!, stencilClearValue);
      }
      const renderPassDescriptor: GPURenderPassDescriptor = {
        colorAttachments: [],
        depthStencilAttachment: depthStencilAttachment,
        label: renderPass.uniqueName,
      };
      const colorAttachments: GPURenderPassColorAttachment[] = [];
      for (let colorAttachment of framebuffer.colorAttachments) {
        const textureView = this.__getResource(colorAttachment._textureViewAsRenderTargetResourceUid) as GPUTextureView;
        colorAttachments.push({
          view: textureView,
          clearValue: clearValue,
          loadOp: colorLoadOp,
          storeOp: 'store',
        });
      }
      renderPassDescriptor.colorAttachments = colorAttachments as GPURenderPassColorAttachment[];
      this.__renderPassEncoder = this.__beginRenderPass(renderPassDescriptor);
    } else if (webxrSystem?.isWebXRMode && renderPass.isOutputForVr) {
      const colorAttachments: GPURenderPassColorAttachment[] = [];
      const view = engine.engineState.xrPoseWebGPU!.views[displayIdx];
      const subImage = engine.engineState.xrGpuBinding.getViewSubImage(
        engine.engineState.xrProjectionLayerWebGPU!,
        view
      );
      colorAttachments.push({
        view: subImage.colorTexture.createView(subImage.getViewDescriptor()),
        clearValue: clearValue,
        loadOp: colorLoadOp,
        storeOp: 'store',
      });
      const depthStencilAttachment: GPURenderPassDepthStencilAttachment = {
        view: subImage.depthStencilTexture.createView(subImage.getViewDescriptor()),
        depthClearValue: depthClearValue,
        depthLoadOp: depthLoadOp,
        depthStoreOp: 'store',
      };
      setStencilOps(depthStencilAttachment, subImage.depthStencilTexture.format, stencilClearValue);
      const renderPassDescriptor: GPURenderPassDescriptor = {
        colorAttachments: colorAttachments as GPURenderPassColorAttachment[],
        depthStencilAttachment: depthStencilAttachment,
      };
      this.__renderPassEncoder = this.__beginRenderPass(renderPassDescriptor);
    } else {
      const renderPassDescriptor: GPURenderPassDescriptor = {
        colorAttachments: [
          {
            view: this.__getContextCurrentTextureView(),
            clearValue: clearValue,
            loadOp: colorLoadOp,
            storeOp: 'store',
          },
        ],
        depthStencilAttachment: {
          view: this.__resources.getSystemDepthTextureView()!,
          depthClearValue: depthClearValue,
          depthLoadOp: depthLoadOp,
          depthStoreOp: 'store',
        },
        label: renderPass.uniqueName,
      };
      setStencilOps(renderPassDescriptor.depthStencilAttachment!, systemDepthFormat, stencilClearValue);
      this.__renderPassEncoder = this.__beginRenderPass(renderPassDescriptor);
    }
  }

  /** The format of the depth view that __collectRenderPassTargetViews collects for the render pass, if any. */
  private __getTargetDepthFormat(renderPass: RenderPass, targetKind: number): GPUTextureFormat | undefined {
    if (targetKind === RENDER_PASS_TARGET_KIND_CANVAS) {
      return this.__webGpuDeviceWrapper!.systemDepthFormat;
    }
    const depthAttachment = renderPass.getFramebuffer()?.depthAttachment;
    if (depthAttachment == null) {
      return undefined;
    }
    return (this.__getResource(depthAttachment._textureResourceUid) as GPUTexture | undefined)?.format;
  }

  /**
   * Whether the depth buffer that a clear of the render pass would attach has a stencil. A framebuffer without a depth
   * attachment has none: the system depth buffer that an MSAA pass attaches then is not its.
   */
  private __hasStencilToClear(renderPass: RenderPass) {
    const framebuffer = renderPass.getFramebuffer();
    if (framebuffer == null) {
      return hasStencilAspect(this.__webGpuDeviceWrapper!.systemDepthFormat);
    }
    const depthAttachment = framebuffer.depthAttachment;
    if (depthAttachment == null) {
      return false;
    }
    const depthTexture = this.__getResource(depthAttachment._textureResourceUid) as GPUTexture | undefined;
    // Without its texture the format is not known here; the stencil ops of the attachment then decide.
    return depthTexture == null || hasStencilAspect(depthTexture.format);
  }

  /**
   * Clears the framebuffer with the specified clear values.
   * This method is executed when the render pass has no entities to render,
   * but still needs to perform clear operations.
   *
   * @param renderPass - The render pass containing clear settings and target framebuffer
   */
  clearFrameBuffer(engine: Engine, renderPass: RenderPass, displayIdx: number) {
    // Every run of a render pass begins here. An encoder still open from the previous run of this render pass no longer
    // belongs to it: the same-pass shortcut of createRenderPassEncoder must not keep it (the new run goes through the
    // merge check, which honors its clears), and ending it must not execute the bundle of the new run into it.
    if (this.__renderPassEncoderOwner === renderPass) {
      this.__renderPassEncoderOwner = undefined;
      this.__renderPassEncoderDisplayIdx = -1;
    }
    if (renderPass.entities.length > 0) {
      return;
    }
    // this method is executed when the renderPass has no entities.
    // If the renderPass has entities, the clear operation is executed in the createRenderPassEncoder method.

    // A target without a stencil has none to clear (the stencil request must not keep a depth clear from deferring).
    const toClearStencil = renderPass.toClearStencilBuffer && this.__hasStencilToClear(renderPass);
    if (!renderPass.toClearColorBuffer && !renderPass.toClearDepthBuffer && !toClearStencil) {
      return;
    }

    const webXRSystem = engine._webXRSystemIfEnabled;
    const isXrTarget = renderPass.getFramebuffer() == null && webXRSystem?.isWebXRMode && renderPass.isOutputForVr;
    if (renderPass.getResolveFramebuffer() == null && !isXrTarget) {
      // Nothing is drawn by this render pass, so beginning a render pass only to clear is deferred.
      // The clear is folded into the load ops of the next render pass on the same attachments
      // (see createRenderPassEncoder), or encoded on its own when something else comes first.
      const targetViews = this.__candidateRenderPassTargetViews;
      const targetKind = this.__collectRenderPassTargetViews(engine, renderPass, targetViews);
      const pendingClear = this.__pendingClear;
      if (pendingClear.active) {
        if (
          targetKind !== pendingClear.targetKind ||
          !WebGpuRenderPassEncoders.__isSameTargetViews(targetViews, pendingClear.targetViews)
        ) {
          this.__encodePendingClear();
        }
      }
      if (!pendingClear.active) {
        pendingClear.active = true;
        pendingClear.targetKind = targetKind;
        pendingClear.depthFormat = this.__getTargetDepthFormat(renderPass, targetKind);
        pendingClear.label = renderPass.uniqueName;
        // Swap the scratch arrays instead of copying the views.
        this.__candidateRenderPassTargetViews = pendingClear.targetViews;
        pendingClear.targetViews = targetViews;
      }
      // A later clear of the same attachment overrides an earlier one.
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
    // A MSAA pass would resolve into its resolve target at the end of the pass, which the
    // standalone clear below never did, so it is not merged.
    this.flushRenderPassWork();

    const colorAttachments: GPURenderPassColorAttachment[] = [];
    let depthStencilAttachment: GPURenderPassDepthStencilAttachment | undefined;
    const webxrSystem = engine._webXRSystemIfEnabled;
    if (renderPass.toClearColorBuffer) {
      const framebuffer = renderPass.getFramebuffer();
      if (framebuffer != null) {
        for (let colorAttachment of framebuffer.colorAttachments) {
          const textureView = this.__getResource(
            colorAttachment._textureViewAsRenderTargetResourceUid
          ) as GPUTextureView;
          colorAttachments.push({
            view: textureView,
            clearValue: {
              r: renderPass.clearColor.x,
              g: renderPass.clearColor.y,
              b: renderPass.clearColor.z,
              a: renderPass.clearColor.w,
            },
            loadOp: 'clear',
            storeOp: 'store',
          });
        }
      } else if (webxrSystem?.isWebXRMode && renderPass.isOutputForVr) {
        const view = engine.engineState.xrPoseWebGPU!.views[displayIdx];
        const subImage = engine.engineState.xrGpuBinding.getViewSubImage(
          engine.engineState.xrProjectionLayerWebGPU!,
          view
        );
        colorAttachments.push({
          view: subImage.colorTexture.createView(subImage.getViewDescriptor()),
          clearValue: {
            r: renderPass.clearColor.x,
            g: renderPass.clearColor.y,
            b: renderPass.clearColor.z,
            a: renderPass.clearColor.w,
          },
          loadOp: 'clear',
          storeOp: 'store',
        });
      } else {
        colorAttachments.push({
          view: this.__getContextCurrentTextureView(),
          clearValue: {
            r: renderPass.clearColor.x,
            g: renderPass.clearColor.y,
            b: renderPass.clearColor.z,
            a: renderPass.clearColor.w,
          },
          loadOp: 'clear',
          storeOp: 'store',
        });
      }
    }
    if (renderPass.toClearDepthBuffer || toClearStencil) {
      const depthLoadOp: GPULoadOp = renderPass.toClearDepthBuffer ? 'clear' : 'load';
      const stencilClearValue = toClearStencil ? renderPass.clearStencil : undefined;
      const framebuffer = renderPass.getFramebuffer();
      let depthFormat: GPUTextureFormat;
      if (framebuffer != null && framebuffer.depthAttachment != null) {
        const depthTextureView = this.__getResource(
          framebuffer.depthAttachment._textureViewAsRenderTargetResourceUid
        ) as GPUTextureView;
        depthFormat = (this.__getResource(framebuffer.depthAttachment._textureResourceUid) as GPUTexture).format;
        depthStencilAttachment = {
          view: depthTextureView,
          depthClearValue: renderPass.clearDepth,
          depthLoadOp,
          depthStoreOp: 'store',
        };
      } else if (webxrSystem?.isWebXRMode && renderPass.isOutputForVr) {
        const view = engine.engineState.xrPoseWebGPU!.views[displayIdx];
        const subImage = engine.engineState.xrGpuBinding.getViewSubImage(
          engine.engineState.xrProjectionLayerWebGPU!,
          view
        );
        depthFormat = subImage.depthStencilTexture.format;
        depthStencilAttachment = {
          view: subImage.depthStencilTexture.createView(subImage.getViewDescriptor()),
          depthClearValue: renderPass.clearDepth,
          depthLoadOp,
          depthStoreOp: 'store',
        };
      } else {
        depthFormat = this.__webGpuDeviceWrapper!.systemDepthFormat;
        depthStencilAttachment = {
          view: this.__resources.getSystemDepthTextureView()!,
          depthClearValue: renderPass.clearDepth,
          depthLoadOp,
          depthStoreOp: 'store',
        };
      }
      setStencilOps(depthStencilAttachment, depthFormat, stencilClearValue);
    }

    const renderPassDescriptor: GPURenderPassDescriptor = {
      colorAttachments: colorAttachments,
      depthStencilAttachment: depthStencilAttachment,
      label: renderPass.uniqueName,
    };
    const passEncoder = this.__beginRenderPass(renderPassDescriptor);
    passEncoder.end();
  }

  getEffekseerRenderPassOptions(
    engine: Engine,
    renderPass?: RenderPass,
    displayIdx = 0
  ): { colorFormat?: GPUTextureFormat; depthFormat?: GPUTextureFormat } {
    return this.__externalRenderPass.getEffekseerRenderPassOptions(engine, renderPass, displayIdx);
  }

  getOrCreateRenderPassEncoderForEffekseerExternalRendering(
    engine: Engine,
    renderPass: RenderPass,
    displayIdx: number
  ): GPURenderPassEncoder | undefined {
    return this.__externalRenderPass.getOrCreateRenderPassEncoderForEffekseerExternalRendering(
      engine,
      renderPass,
      displayIdx
    );
  }

  endRenderPassEncoderForExternalRendering() {
    this.__externalRenderPass.endRenderPassEncoderForExternalRendering();
  }
}
