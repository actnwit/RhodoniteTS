import type { RenderPass } from '../foundation/renderer/RenderPass';
import type { Engine } from '../foundation/system/Engine';
import type { RenderBuffer } from '../foundation/textures/RenderBuffer';
import type { WebGLResourceHandle, WebGPUResourceHandle } from '../types/CommonTypes';
import type { WebGpuDeviceWrapper } from './WebGpuDeviceWrapper';
import type { WebGpuGpuTimer } from './WebGpuGpuTimer';
import type { WebGpuRenderBundles } from './WebGpuRenderBundles';
import type { WebGpuResource } from './WebGpuResourceRepository';

// Kinds of attachment sets a render pass encoder can target. Render passes are merged into an
// open encoder only when both the kind and every attachment view match.
const RENDER_PASS_TARGET_KIND_NONE = 0;
const RENDER_PASS_TARGET_KIND_MSAA_RESOLVE = 1;
const RENDER_PASS_TARGET_KIND_FRAMEBUFFER = 2;
const RENDER_PASS_TARGET_KIND_CANVAS = 3;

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
  private __renderPassEncoder?: GPURenderPassEncoder;
  private __renderPassEncoderOwner?: RenderPass;
  private __renderPassEncoderDisplayIdx = -1;
  private __renderPassEncoderTargetKind = RENDER_PASS_TARGET_KIND_NONE;
  private __renderPassEncoderTargetViews: (GPUTextureView | undefined)[] = [];
  /** Scratch array swapped with `__renderPassEncoderTargetViews` to avoid per-pass allocations. */
  private __candidateRenderPassTargetViews: (GPUTextureView | undefined)[] = [];
  /**
   * The clear of a render pass that draws nothing, not encoded yet. See clearFrameBuffer().
   * The object is reused to keep the per-frame path free of allocations.
   */
  private __pendingClear = {
    active: false,
    engine: undefined as Engine | undefined,
    renderPass: undefined as RenderPass | undefined,
    displayIdx: 0,
    targetKind: RENDER_PASS_TARGET_KIND_NONE,
    targetViews: [] as (GPUTextureView | undefined)[],
    isColorClear: false,
    isDepthClear: false,
    clearColor: { r: 0, g: 0, b: 0, a: 0 },
    clearDepth: 1,
  };
  /** A depth clear of the system depth texture deferred to the next render pass attaching it. See flush(). */
  private __deferredSystemDepthClearValue: number | undefined;
  /** The canvas texture view of this frame, created once and invalidated after the frame is submitted. */
  private __contextCurrentTextureView?: GPUTextureView;
  private static __textureAsAttachmentViewSupport: boolean | undefined;

  constructor(resources: WebGpuRenderPassEncoderResources) {
    this.__resources = resources;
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
    if (
      this.__renderPassEncoder != null &&
      this.__renderPassEncoderOwner === renderPass &&
      this.__renderPassEncoderDisplayIdx === displayIdx &&
      !this.__pendingClear.active
    ) {
      return;
    }
    const targetViews = this.__candidateRenderPassTargetViews;
    const targetKind = this.__collectRenderPassTargetViews(engine, renderPass, targetViews);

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
        WebGpuRenderPassEncoders.__isSameTargetViews(targetViews, this.__renderPassEncoderTargetViews)
      ) {
        // Same attachments and nothing to clear: keep drawing into the open render pass.
        this.__renderPassEncoderOwner = renderPass;
        this.__renderPassEncoderDisplayIdx = displayIdx;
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
      // Swap the scratch arrays instead of copying the views.
      this.__candidateRenderPassTargetViews = this.__renderPassEncoderTargetViews;
      this.__renderPassEncoderTargetViews = targetViews;
    }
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
    const deferredDepthClearValue = this.__deferredSystemDepthClearValue;
    if (deferredDepthClearValue !== undefined) {
      const depthStencilAttachment = renderPassDescriptor.depthStencilAttachment;
      if (
        depthStencilAttachment != null &&
        depthStencilAttachment.view === this.__resources.getSystemDepthTextureView()
      ) {
        if (depthStencilAttachment.depthLoadOp === 'load') {
          depthStencilAttachment.depthLoadOp = 'clear';
          depthStencilAttachment.depthClearValue = deferredDepthClearValue;
        }
        this.__deferredSystemDepthClearValue = undefined;
      }
    }
    this.__addTimestampWrites(renderPassDescriptor);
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
    // The pending clear carries the (possibly merged) clear ops. The render pass is only used for
    // its attachments, its own clears are already part of the pending clear.
    this.__beginRenderPassEncoder(pendingClear.engine!, pendingClear.renderPass!, pendingClear.displayIdx, true, false);
    this.__resetPendingClear();
    this.__renderPassEncoder?.end();
    this.__renderPassEncoder = undefined;
  }

  private __resetPendingClear() {
    const pendingClear = this.__pendingClear;
    pendingClear.active = false;
    pendingClear.engine = undefined;
    pendingClear.renderPass = undefined;
    pendingClear.targetViews.length = 0;
    pendingClear.isColorClear = false;
    pendingClear.isDepthClear = false;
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
    mergePendingClear: boolean,
    useOwnClears = true
  ) {
    const framebuffer = renderPass.getFramebuffer();
    const resolveFramebuffer = renderPass.getResolveFramebuffer();

    // A pending clear for the same attachments (see clearFrameBuffer) is folded into the load ops.
    // The render pass' own clears win because they would have been executed after the pending one.
    const pendingClear = mergePendingClear ? this.__pendingClear : undefined;
    let clearValue: GPUColorDict | undefined;
    if (useOwnClears && renderPass.toClearColorBuffer) {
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
    if (useOwnClears && renderPass.toClearDepthBuffer) {
      depthClearValue = renderPass.clearDepth;
    } else if (pendingClear?.isDepthClear) {
      depthClearValue = pendingClear.clearDepth;
    }
    const colorLoadOp: GPULoadOp = clearValue != null ? 'clear' : 'load';
    const depthLoadOp: GPULoadOp = depthClearValue != null ? 'clear' : 'load';

    const webxrSystem = engine._webXRSystemIfEnabled;

    if (resolveFramebuffer != null && framebuffer != null) {
      let depthTextureView = this.__resources.getSystemDepthTextureView()!;
      if (framebuffer.depthAttachment != null) {
        const depthTexture = this.__getResource(framebuffer.depthAttachment._textureResourceUid) as GPUTexture;
        if (depthTexture != null) {
          depthTextureView = this.__getResource(framebuffer.depthAttachment._textureViewResourceUid) as GPUTextureView;
        }
      }
      const renderPassDescriptor: GPURenderPassDescriptor = {
        colorAttachments: [],
        depthStencilAttachment: {
          view: depthTextureView,
          depthClearValue: depthClearValue,
          depthLoadOp: depthLoadOp,
          depthStoreOp: 'store',
        },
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
      if (framebuffer.depthAttachment != null) {
        const depthTexture = this.__getResource(framebuffer.depthAttachment._textureResourceUid) as GPUTexture;
        if (depthTexture != null) {
          depthTextureView = this.__getResource(
            framebuffer.depthAttachment._textureViewAsRenderTargetResourceUid
          ) as GPUTextureView;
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
      this.__renderPassEncoder = this.__beginRenderPass(renderPassDescriptor);
    }
  }

  /**
   * Clears the framebuffer with the specified clear values.
   * This method is executed when the render pass has no entities to render,
   * but still needs to perform clear operations.
   *
   * @param renderPass - The render pass containing clear settings and target framebuffer
   */
  clearFrameBuffer(engine: Engine, renderPass: RenderPass, displayIdx: number) {
    if (renderPass.entities.length > 0) {
      return;
    }
    // this method is executed when the renderPass has no entities.
    // If the renderPass has entities, the clear operation is executed in the createRenderPassEncoder method.

    if (!renderPass.toClearColorBuffer && !renderPass.toClearDepthBuffer) {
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
        pendingClear.engine = engine;
        pendingClear.renderPass = renderPass;
        pendingClear.displayIdx = displayIdx;
        pendingClear.targetKind = targetKind;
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
    if (renderPass.toClearDepthBuffer) {
      const framebuffer = renderPass.getFramebuffer();
      if (framebuffer != null && framebuffer.depthAttachment != null) {
        const depthTextureView = this.__getResource(
          framebuffer.depthAttachment._textureViewAsRenderTargetResourceUid
        ) as GPUTextureView;
        depthStencilAttachment = {
          view: depthTextureView,
          depthClearValue: renderPass.clearDepth,
          depthLoadOp: 'clear',
          depthStoreOp: 'store',
        };
      } else if (webxrSystem?.isWebXRMode && renderPass.isOutputForVr) {
        const view = engine.engineState.xrPoseWebGPU!.views[displayIdx];
        const subImage = engine.engineState.xrGpuBinding.getViewSubImage(
          engine.engineState.xrProjectionLayerWebGPU!,
          view
        );
        depthStencilAttachment = {
          view: subImage.depthStencilTexture.createView(subImage.getViewDescriptor()),
          depthClearValue: renderPass.clearDepth,
          depthLoadOp: 'clear',
          depthStoreOp: 'store',
        };
      } else {
        depthStencilAttachment = {
          view: this.__resources.getSystemDepthTextureView()!,
          depthClearValue: renderPass.clearDepth,
          depthLoadOp: 'clear',
          depthStoreOp: 'store',
        };
      }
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
    if (renderPass == null) {
      const options = {
        colorFormat: navigator.gpu.getPreferredCanvasFormat(),
        depthFormat: undefined,
      };
      return options;
    }

    const framebuffer = renderPass.getFramebuffer();
    const resolveFramebuffer = renderPass.getResolveFramebuffer();
    let colorFormat: GPUTextureFormat | undefined;
    if (resolveFramebuffer != null && resolveFramebuffer.colorAttachments.length > 0) {
      const textureResourceUid = (
        resolveFramebuffer.colorAttachments[0] as { _textureResourceUid?: WebGLResourceHandle }
      )._textureResourceUid;
      const texture =
        textureResourceUid != null ? (this.__getResource(textureResourceUid) as GPUTexture | undefined) : undefined;
      colorFormat = texture?.format;
    } else if (framebuffer != null && framebuffer.colorAttachments.length > 0) {
      const textureResourceUid = (framebuffer.colorAttachments[0] as { _textureResourceUid?: WebGLResourceHandle })
        ._textureResourceUid;
      const texture =
        textureResourceUid != null ? (this.__getResource(textureResourceUid) as GPUTexture | undefined) : undefined;
      colorFormat = texture?.format;
    } else if (engine._webXRSystemIfEnabled?.isWebXRMode && renderPass.isOutputForVr) {
      const view = engine.engineState.xrPoseWebGPU!.views[displayIdx];
      const subImage = engine.engineState.xrGpuBinding.getViewSubImage(
        engine.engineState.xrProjectionLayerWebGPU!,
        view
      );
      colorFormat = subImage.colorTexture.format;
    } else {
      colorFormat = navigator.gpu.getPreferredCanvasFormat();
    }
    const options = {
      colorFormat,
      depthFormat: undefined,
    };
    return options;
  }

  getOrCreateRenderPassEncoderForEffekseerExternalRendering(
    engine: Engine,
    renderPass: RenderPass,
    displayIdx: number
  ): GPURenderPassEncoder | undefined {
    // Executes a pending bundle of the same render pass into the open pass, as before.
    this.flushRenderPassWork();
    this.__resources.getRenderBundles().clearRenderBundleEncoder();

    const framebuffer = renderPass.getFramebuffer();
    const resolveFramebuffer = renderPass.getResolveFramebuffer();
    const webxrSystem = engine._webXRSystemIfEnabled;
    const colorAttachments: GPURenderPassColorAttachment[] = [];
    if (resolveFramebuffer != null) {
      for (const colorAttachment of resolveFramebuffer.colorAttachments) {
        const textureView = this.__getResource(colorAttachment._textureViewAsRenderTargetResourceUid) as GPUTextureView;
        colorAttachments.push({
          view: textureView,
          loadOp: 'load',
          storeOp: 'store',
        });
      }
    } else if (framebuffer != null) {
      for (const colorAttachment of framebuffer.colorAttachments) {
        const textureView = this.__getResource(colorAttachment._textureViewAsRenderTargetResourceUid) as GPUTextureView;
        colorAttachments.push({
          view: textureView,
          loadOp: 'load',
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
        loadOp: 'load',
        storeOp: 'store',
      });
    } else {
      colorAttachments.push({
        view: this.__getContextCurrentTextureView(),
        loadOp: 'load',
        storeOp: 'store',
      });
    }

    if (colorAttachments.length === 0) {
      return undefined;
    }

    const renderPassDescriptor: GPURenderPassDescriptor = {
      colorAttachments,
      label: `${renderPass.uniqueName}_EffekseerExternal`,
    };
    this.__addTimestampWrites(renderPassDescriptor);
    this.__renderPassEncoder = this.__resources.getCommandEncoder()!.beginRenderPass(renderPassDescriptor);
    return this.__renderPassEncoder;
  }

  endRenderPassEncoderForExternalRendering() {
    if (this.__renderPassEncoder == null) {
      return;
    }
    const renderPassEncoder = this.__renderPassEncoder;
    this.__resources.getRenderBundles().executePendingBundles();
    if (renderPassEncoder != null) {
      this.__resources.getRenderBundles().finishIntoPass(renderPassEncoder, undefined, -1, false);
    }
    this.__endRenderPassEncoder();
  }
}
