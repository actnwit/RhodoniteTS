import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import type { RenderBuffer } from '../../foundation/textures/RenderBuffer';
import type { WebGLResourceHandle, WebGPUResourceHandle } from '../../types/CommonTypes';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import type { WebGpuGpuCulling } from '../gpuDriven/WebGpuGpuCulling';
import type { WebGpuResource } from '../resources/WebGpuResourceRepository';

/** The part of a buffer range that a vertex or index buffer binding needs. */
export type BufferRangeBinding = { buffer: GPUBuffer; offset: number; size: number };

/**
 * What `WebGpuRenderBundles` needs from the resource repository that owns it.
 */
export interface WebGpuRenderBundleResources {
  /** The device wrapper, which is set when the repository is given a device. */
  getDeviceWrapper(): WebGpuDeviceWrapper | undefined;
  /** Returns the WebGPU object of a resource handle. */
  getResource(handle: WebGPUResourceHandle): WebGpuResource | undefined;
  /** The depth texture the engine renders the scene into before presenting it. */
  getSystemDepthTexture(): GPUTexture | undefined;
  /** The GPU frustum culling, which owns the allocations of the cached bundles. */
  getGpuCulling(): WebGpuGpuCulling | undefined;
  /** Creates the GPU frustum culling on first use. */
  ensureGpuCulling(): WebGpuGpuCulling;
  /** The render pass encoder that is currently open, if any. */
  getRenderPassEncoder(): GPURenderPassEncoder | undefined;
  /** Opens a render pass encoder for the render pass if none is open (or the open one cannot be merged). */
  ensureRenderPassEncoder(engine: Engine, renderPass: RenderPass, displayIdx: number): void;
  /** Drops the bundles whose recorded state no longer matches (materials, cameras, culling flags, buffers). */
  prepareRenderBundles(engine: Engine): void;
  /** Drops the cached bundles and releases the GPU culling allocations of their draws. */
  clearRenderBundleCache(): void;
}

/**
 * Records, caches and executes the render bundles of the WebGPU backend. A bundle holds the commands of a
 * render pass, replayed every frame; the per-command setters skip commands that would set the state already
 * set by the previous draw of the same encoder.
 *
 * Owned by `WebGpuResourceRepository`, which exposes these operations through its public methods.
 */
export class WebGpuRenderBundles {
  private __resources: WebGpuRenderBundleResources;
  /** State last recorded into the current render bundle encoder, used to skip redundant commands. */
  private __bundlePipeline?: GPURenderPipeline;
  private __bundleBindGroups: (GPUBindGroup | undefined)[] = [];
  private __bundleVertexBuffers: ({ buffer: GPUBuffer; offset: number; size: number } | undefined)[] = [];
  private __bundleIndexBuffer?: BufferRangeBinding;
  private __bundleIndexFormat?: GPUIndexFormat;
  private __renderBundleEncoder?: GPURenderBundleEncoder;
  /** The attachment state (formats and sample count) of the render bundle encoder. See __toAttachmentStateKey. */
  private __renderBundleEncoderKey?: string;
  private __renderBundleEncoderOwner?: RenderPass;
  private __renderBundleEncoderDisplayIdx = -1;
  /**
   * The cached render bundles by render pass and display, with the attachment state they were recorded for: a bundle
   * can only be executed in a render pass with the same attachment formats and sample count.
   */
  private __renderBundles: Map<string, { renderBundle: GPURenderBundle; attachmentStateKey: string }> = new Map();
  /** Render bundles waiting to be executed in the open render pass. See __executeRenderBundle(). */
  private __pendingRenderBundles: GPURenderBundle[] = [];

  constructor(resources: WebGpuRenderBundleResources) {
    this.__resources = resources;
  }

  private get __webGpuDeviceWrapper(): WebGpuDeviceWrapper | undefined {
    return this.__resources.getDeviceWrapper();
  }

  private __getResource(handle: WebGPUResourceHandle): WebGpuResource | undefined {
    return this.__resources.getResource(handle);
  }

  private __getGpuCulling(): WebGpuGpuCulling | undefined {
    return this.__resources.getGpuCulling();
  }

  /** Records the pipeline of the next draw, skipping a pipeline that is already set. */
  setPipeline(pipeline: GPURenderPipeline) {
    if (this.__bundlePipeline !== pipeline) {
      this.__renderBundleEncoder!.setPipeline(pipeline);
      this.__bundlePipeline = pipeline;
    }
  }

  /** Records a bind group of the next draw, skipping a group that is already bound at that index. */
  setBindGroup(index: number, bindGroup: GPUBindGroup) {
    const boundBindGroups = this.__bundleBindGroups;
    if (boundBindGroups[index] !== bindGroup) {
      this.__renderBundleEncoder!.setBindGroup(index, bindGroup);
      boundBindGroups[index] = bindGroup;
    }
  }

  /** Records a vertex buffer of the next draw, skipping a range that is already bound at that slot. */
  setVertexBuffer(index: number, range: BufferRangeBinding) {
    const boundVertexBuffers = this.__bundleVertexBuffers;
    if (boundVertexBuffers[index] !== range) {
      this.__renderBundleEncoder!.setVertexBuffer(index, range.buffer, range.offset, range.size);
      boundVertexBuffers[index] = range;
    }
  }

  /** Records the index buffer of the next draw, skipping a range and format that are already set. */
  setIndexBuffer(range: BufferRangeBinding, format: GPUIndexFormat) {
    if (this.__bundleIndexBuffer !== range || this.__bundleIndexFormat !== format) {
      this.__renderBundleEncoder!.setIndexBuffer(range.buffer, format, range.offset, range.size);
      this.__bundleIndexBuffer = range;
      this.__bundleIndexFormat = format;
    }
  }

  draw(vertexCount: number, instanceCount?: number) {
    if (instanceCount == null) {
      this.__renderBundleEncoder!.draw(vertexCount);
    } else {
      this.__renderBundleEncoder!.draw(vertexCount, instanceCount);
    }
  }

  drawIndexed(indexCount: number, instanceCount?: number) {
    if (instanceCount == null) {
      this.__renderBundleEncoder!.drawIndexed(indexCount);
    } else {
      this.__renderBundleEncoder!.drawIndexed(indexCount, instanceCount);
    }
  }

  drawIndirect(indirectBuffer: GPUBuffer, indirectOffset: number) {
    this.__renderBundleEncoder!.drawIndirect(indirectBuffer, indirectOffset);
  }

  drawIndexedIndirect(indirectBuffer: GPUBuffer, indirectOffset: number) {
    this.__renderBundleEncoder!.drawIndexedIndirect(indirectBuffer, indirectOffset);
  }

  /**
   * Finishes the render bundle encoder into the open render pass encoder, when it was recorded for it.
   * With `checkOwner` false, any open bundle encoder is finished (external rendering).
   */
  finishIntoPass(
    renderPassEncoder: GPURenderPassEncoder,
    owner: RenderPass | undefined,
    displayIdx: number,
    checkOwner = true
  ) {
    if (this.__renderBundleEncoder == null) {
      return;
    }
    if (
      checkOwner &&
      (this.__renderBundleEncoderOwner !== owner || this.__renderBundleEncoderDisplayIdx !== displayIdx)
    ) {
      return;
    }
    renderPassEncoder.executeBundles([this.__renderBundleEncoder.finish()]);
    this.__clearRenderBundleEncoder();
  }

  /**
   * Ends the render bundle encoder without finishing it (the bundle is dropped).
   */
  clearRenderBundleEncoder() {
    this.__clearRenderBundleEncoder();
  }

  /**
   * Drops every cached render bundle. The GPU culling allocations of the dropped bundles are released by
   * the repository (see clearRenderBundleCache).
   */
  clearCache() {
    this.__renderBundles.clear();
  }

  /**
   * Creates a render bundle encoder for efficient rendering.
   * Render bundles allow pre-recording of rendering commands for better performance.
   *
   * @param renderPass - The render pass that will use this render bundle encoder
   */
  private __getRenderBundleDescriptor(
    engine: Engine,
    renderPass: RenderPass,
    displayIdx: number
  ): GPURenderBundleEncoderDescriptor {
    const framebuffer = renderPass.getFramebuffer();
    const resolveFramebuffer = renderPass.getResolveFramebuffer();
    let colorFormats: GPUTextureFormat[] = [];
    let depthStencilFormat: GPUTextureFormat | undefined;
    let sampleCount = 1;
    const webxrSystem = engine._webXRSystemIfEnabled;
    if (framebuffer != null) {
      for (const colorAttachment of framebuffer.colorAttachments) {
        if (colorAttachment == null) {
          continue;
        }
        const textureResourceUid = (colorAttachment as { _textureResourceUid?: WebGLResourceHandle })
          ._textureResourceUid;
        if (textureResourceUid == null || textureResourceUid < 0) {
          continue;
        }
        const texture = this.__getResource(textureResourceUid) as GPUTexture | undefined;
        if (texture != null) {
          colorFormats.push(texture.format);
        }
      }

      if (resolveFramebuffer != null && framebuffer.colorAttachments.length > 0) {
        const msaaAttachment = framebuffer.colorAttachments[0] as RenderBuffer | undefined;
        const sampledCount = msaaAttachment?.sampleCount;
        if (typeof sampledCount === 'number' && sampledCount > 0) {
          sampleCount = sampledCount;
        }
      }

      if (framebuffer.depthAttachment != null) {
        const depthTextureUid = (framebuffer.depthAttachment as { _textureResourceUid?: WebGLResourceHandle })
          ._textureResourceUid;
        if (depthTextureUid != null && depthTextureUid >= 0) {
          const depthTexture = this.__getResource(depthTextureUid) as GPUTexture | undefined;
          depthStencilFormat = depthTexture?.format;
        } else {
          depthStencilFormat = undefined;
        }
      } else {
        depthStencilFormat = undefined;
      }
    } else if (webxrSystem?.isWebXRMode && renderPass.isOutputForVr) {
      const view = engine.engineState.xrPoseWebGPU!.views[displayIdx];
      const subImage = engine.engineState.xrGpuBinding.getViewSubImage(
        engine.engineState.xrProjectionLayerWebGPU!,
        view
      );
      colorFormats = [subImage.colorTexture.format];
      depthStencilFormat = subImage.depthStencilTexture.format;
    } else {
      colorFormats = [navigator.gpu.getPreferredCanvasFormat()];
      const systemDepthTexture = this.__resources.getSystemDepthTexture();
      depthStencilFormat =
        systemDepthTexture != null ? systemDepthTexture.format : this.__webGpuDeviceWrapper!.systemDepthFormat;
    }

    if (colorFormats.length === 0) {
      colorFormats = [navigator.gpu.getPreferredCanvasFormat()];
    }

    const descriptor = {
      colorFormats,
      depthStencilFormat,
      sampleCount,
    };

    return descriptor;
  }

  /** A key of the attachment state of a render bundle descriptor: the color and depth formats and the sample count. */
  private static __toAttachmentStateKey(descriptor: GPURenderBundleEncoderDescriptor) {
    return `${Array.from(descriptor.colorFormats).join(',')}|${descriptor.depthStencilFormat ?? ''}|${descriptor.sampleCount}`;
  }

  /** The attachment state the render pass has now (it changes when the render pass is retargeted). */
  private __getAttachmentStateKey(engine: Engine, renderPass: RenderPass, displayIdx: number) {
    return WebGpuRenderBundles.__toAttachmentStateKey(this.__getRenderBundleDescriptor(engine, renderPass, displayIdx));
  }

  /**
   * The attachment state of the render bundle encoder being recorded, which the render pipelines recorded into it are
   * created for (so the pipeline cache keys them by it).
   */
  getRenderBundleEncoderAttachmentStateKey(): string | undefined {
    return this.__renderBundleEncoderKey;
  }

  /** The cached render bundle of the render pass, if it was recorded for the attachment state the pass has now. */
  private __getCachedRenderBundle(engine: Engine, renderPass: RenderPass, displayIdx: number) {
    const cached = this.__renderBundles.get(`${renderPass.renderPassUID}-${displayIdx}`);
    if (cached == null || cached.attachmentStateKey !== this.__getAttachmentStateKey(engine, renderPass, displayIdx)) {
      return undefined;
    }
    return cached.renderBundle;
  }

  createRenderBundleEncoder(engine: Engine, renderPass: RenderPass, displayIdx: number) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const renderBundleDescriptor = this.__getRenderBundleDescriptor(engine, renderPass, displayIdx);
    const descriptorKey = WebGpuRenderBundles.__toAttachmentStateKey(renderBundleDescriptor);

    this.__renderBundleEncoderOwner = renderPass;
    this.__renderBundleEncoderDisplayIdx = displayIdx;
    if (this.__renderBundleEncoder != null && this.__renderBundleEncoderKey === descriptorKey) {
      return;
    }

    this.__renderBundleEncoder = gpuDevice.createRenderBundleEncoder(renderBundleDescriptor);
    this.__renderBundleEncoderKey = descriptorKey;
    this.__resetBundleEncoderState();
    // The GPU culling allocations made by the draws of this encoder belong to the bundle it produces.
    if (engine.config.isGpuCullingEnabled) {
      this.__resources.ensureGpuCulling();
    }
    this.__getGpuCulling()?.beginRecording();
  }

  /**
   * Forgets the state recorded into the render bundle encoder. A new encoder starts without any
   * pipeline, bind group or buffer set.
   */
  private __resetBundleEncoderState() {
    this.__bundlePipeline = undefined;
    this.__bundleBindGroups.length = 0;
    this.__bundleVertexBuffers.length = 0;
    this.__bundleIndexBuffer = undefined;
    this.__bundleIndexFormat = undefined;
  }

  /**
   * Executes a render bundle in the open render pass. Bundles are batched and executed with a
   * single executeBundles() call when the pass is ended or handed out for direct drawing.
   */
  private __executeRenderBundle(renderBundle: GPURenderBundle) {
    this.__pendingRenderBundles.push(renderBundle);
  }

  executePendingBundles() {
    const pendingRenderBundles = this.__pendingRenderBundles;
    const renderPassEncoder = this.__resources.getRenderPassEncoder();
    if (pendingRenderBundles.length === 0 || renderPassEncoder == null) {
      return;
    }
    renderPassEncoder.executeBundles(pendingRenderBundles);
    pendingRenderBundles.length = 0;
  }

  private __clearRenderBundleEncoder() {
    // The bundle of the encoder is either dropped or executed once without being cached: in both cases the GPU
    // culling allocations of its draws are released after the frame.
    this.__getGpuCulling()?.abortRecording();
    this.__renderBundleEncoder = undefined;
    this.__resetBundleEncoderState();
    this.__renderBundleEncoderKey = undefined;
    this.__renderBundleEncoderOwner = undefined;
    this.__renderBundleEncoderDisplayIdx = -1;
  }

  /**
   * Caches a recorded render bundle, or drops the cache when caching is disabled.
   */
  private __cacheRenderBundle(engine: Engine, renderBundleKey: string, renderBundle: GPURenderBundle) {
    if (engine.config.cacheWebGpuRenderBundles) {
      this.__getGpuCulling()?.finishRecording(renderBundleKey);
      this.__renderBundles.set(renderBundleKey, { renderBundle, attachmentStateKey: this.__renderBundleEncoderKey! });
    } else {
      this.__getGpuCulling()?.finishRecording(undefined);
      this.__resources.clearRenderBundleCache();
    }
  }

  renderWithRenderBundle(engine: Engine, renderPass: RenderPass, displayIdx: number) {
    this.__resources.prepareRenderBundles(engine);
    if (renderPass._isChangedSortRenderResult || !engine.config.cacheWebGpuRenderBundles) {
      this.__resources.clearRenderBundleCache();
    }

    // A bundle recorded for other attachment formats is recorded again (and replaces the cached one).
    const renderBundle = this.__getCachedRenderBundle(engine, renderPass, displayIdx);
    if (renderBundle != null) {
      this.__resources.ensureRenderPassEncoder(engine, renderPass, displayIdx);

      if (this.__resources.getRenderPassEncoder() != null) {
        this.__executeRenderBundle(renderBundle);
        // The pass is intentionally left open so that following render passes targeting the same
        // attachments can be merged into it. It is ended on demand or in flush().
        return true;
      }
    }

    return false;
  }

  renderWithRenderBundleAndKeepRenderPass(
    engine: Engine,
    renderPass: RenderPass,
    displayIdx: number
  ): GPURenderPassEncoder | undefined {
    this.__resources.prepareRenderBundles(engine);
    if (renderPass._isChangedSortRenderResult || !engine.config.cacheWebGpuRenderBundles) {
      this.__resources.clearRenderBundleCache();
    }

    const renderBundle = this.__getCachedRenderBundle(engine, renderPass, displayIdx);
    if (renderBundle != null) {
      this.__resources.ensureRenderPassEncoder(engine, renderPass, displayIdx);

      if (this.__resources.getRenderPassEncoder() != null) {
        this.__executeRenderBundle(renderBundle);
        // The encoder is handed out for direct drawing, so the batched bundles must be executed now.
        this.executePendingBundles();
        this.__clearRenderBundleEncoder();
        return this.__resources.getRenderPassEncoder();
      }
    }

    return undefined;
  }

  finishRenderBundleEncoder(engine: Engine, renderPass: RenderPass, displayIdx: number) {
    this.__resources.ensureRenderPassEncoder(engine, renderPass, displayIdx);

    if (this.__resources.getRenderPassEncoder() != null && this.__renderBundleEncoder != null) {
      const renderBundle = this.__renderBundleEncoder.finish();
      this.__cacheRenderBundle(engine, `${renderPass.renderPassUID}-${displayIdx}`, renderBundle);
      this.__executeRenderBundle(renderBundle);
      // Left open for merging. See renderWithRenderBundle().
      this.__clearRenderBundleEncoder();
    } else {
      console.log('renderPassEncoder is null');
    }
  }

  finishRenderBundleEncoderAndKeepRenderPass(
    engine: Engine,
    renderPass: RenderPass,
    displayIdx: number
  ): GPURenderPassEncoder | undefined {
    this.__resources.ensureRenderPassEncoder(engine, renderPass, displayIdx);

    if (this.__resources.getRenderPassEncoder() != null && this.__renderBundleEncoder != null) {
      const renderBundle = this.__renderBundleEncoder.finish();
      this.__cacheRenderBundle(engine, `${renderPass.renderPassUID}-${displayIdx}`, renderBundle);
      this.__executeRenderBundle(renderBundle);
      this.__clearRenderBundleEncoder();
    }
    // The encoder is handed out for direct drawing, so the batched bundles must be executed now.
    this.executePendingBundles();

    return this.__resources.getRenderPassEncoder();
  }
}
