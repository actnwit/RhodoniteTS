import { Logger } from '../../foundation/misc/Logger';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { RenderPassPart } from '../../foundation/renderer/RenderPassPart';
import type { Engine } from '../../foundation/system/Engine';
import type { RenderBuffer } from '../../foundation/textures/RenderBuffer';
import type { WebGLResourceHandle, WebGPUResourceHandle } from '../../types/CommonTypes';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import type { WebGpuGpuCulling } from '../gpuDriven/WebGpuGpuCulling';
import type { WebGpuResource } from '../resources/WebGpuResourceRepository';

/** The parts of a render pass in drawing order, each recorded into a render bundle of its own. */
const RENDER_PASS_PARTS: readonly RenderPassPart[] = ['opaque', 'blend'];

/**
 * A cached bundle that was not used for this number of frames is dropped when another one is recorded. The render pass
 * it belongs to may be gone: an application can create new render passes instead of reusing them.
 */
const UNUSED_RENDER_BUNDLE_LIFETIME = 10;

type CachedRenderBundle = {
  /** Undefined when the part was recorded without any draw, so that it is not recorded again on every frame. */
  renderBundle: GPURenderBundle | undefined;
  /** The attachment state the bundle was recorded for: it can only be executed in a render pass with the same one. */
  attachmentStateKey: string;
  lastUsedFrame: number;
};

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
 * Records, caches and executes the render bundles of the WebGPU backend. A bundle holds the commands of one part of a
 * render pass (see `RenderPassPart`), replayed every frame; the per-command setters skip commands that would set the state already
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
  /** The cached render bundles by render pass, display and part. See __toBundleKey. */
  private __renderBundles: Map<string, CachedRenderBundle> = new Map();
  /** The number of the current frame, to find the cached bundles that are not used anymore. */
  private __frame = 0;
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

  /** Notifies the start of a frame. */
  beginFrame() {
    this.__frame++;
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

  private static __toBundleKey(renderPass: RenderPass, displayIdx: number, part: RenderPassPart) {
    return `${renderPass.renderPassUID}-${displayIdx}-${part}`;
  }

  /** Drops a cached render bundle, and the GPU culling allocations of its draws. */
  private __dropRenderBundle(bundleKey: string) {
    if (this.__renderBundles.delete(bundleKey)) {
      this.__getGpuCulling()?.retireBundle(bundleKey);
    }
  }

  /**
   * Drops the cached render bundles that were not used in the last frames.
   */
  private __dropUnusedRenderBundles() {
    for (const [bundleKey, cached] of this.__renderBundles) {
      if (this.__frame - cached.lastUsedFrame > UNUSED_RENDER_BUNDLE_LIFETIME) {
        this.__dropRenderBundle(bundleKey);
      }
    }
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
   * Executes the batched render bundles in the open render pass.
   */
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
   * Caches the result of a recording, or drops the cache when caching is disabled.
   * @param renderBundle - The recorded bundle, or undefined when nothing was drawn
   */
  private __cacheRenderBundle(engine: Engine, bundleKey: string, renderBundle: GPURenderBundle | undefined) {
    if (engine.config.cacheWebGpuRenderBundles) {
      this.__getGpuCulling()?.finishRecording(bundleKey);
      this.__renderBundles.set(bundleKey, {
        renderBundle,
        attachmentStateKey: this.__renderBundleEncoderKey!,
        lastUsedFrame: this.__frame,
      });
      this.__dropUnusedRenderBundles();
    } else {
      this.__getGpuCulling()?.finishRecording(undefined);
      this.__resources.clearRenderBundleCache();
    }
  }

  /**
   * Records a part of a render pass into a new render bundle and caches it.
   * @returns The bundle, or undefined when nothing was drawn
   */
  private __recordRenderBundle(
    engine: Engine,
    renderPass: RenderPass,
    displayIdx: number,
    part: RenderPassPart,
    recordPart: (part: RenderPassPart) => boolean
  ): GPURenderBundle | undefined {
    this.createRenderBundleEncoder(engine, renderPass, displayIdx);
    const isDrawn = recordPart(part);
    const renderBundle = isDrawn ? this.__renderBundleEncoder!.finish() : undefined;
    this.__cacheRenderBundle(engine, WebGpuRenderBundles.__toBundleKey(renderPass, displayIdx, part), renderBundle);
    this.__clearRenderBundleEncoder();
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
  renderWithRenderBundles(
    engine: Engine,
    renderPass: RenderPass,
    displayIdx: number,
    recordPart: (part: RenderPassPart) => boolean,
    executesImmediately: boolean
  ): { isRecorded: boolean; isDrawn: boolean } {
    this.__resources.prepareRenderBundles(engine);
    if (!engine.config.cacheWebGpuRenderBundles) {
      this.__resources.clearRenderBundleCache();
    }

    const attachmentStateKey = this.__getAttachmentStateKey(engine, renderPass, displayIdx);
    const renderBundles: GPURenderBundle[] = [];
    let isRecorded = false;
    for (const part of RENDER_PASS_PARTS) {
      const bundleKey = WebGpuRenderBundles.__toBundleKey(renderPass, displayIdx, part);
      const isChanged = part === 'opaque' ? renderPass._isOpaquePartChanged : renderPass._isBlendPartChanged;
      if (isChanged) {
        this.__dropRenderBundle(bundleKey);
      }
      if (!renderPass._hasDrawsOfPart(part)) {
        continue;
      }
      const cached = this.__renderBundles.get(bundleKey);
      let renderBundle: GPURenderBundle | undefined;
      // A bundle recorded for other attachment formats is recorded again (and replaces the cached one).
      if (cached != null && cached.attachmentStateKey === attachmentStateKey) {
        cached.lastUsedFrame = this.__frame;
        renderBundle = cached.renderBundle;
      } else {
        isRecorded = true;
        renderBundle = this.__recordRenderBundle(engine, renderPass, displayIdx, part, recordPart);
      }
      if (renderBundle != null) {
        renderBundles.push(renderBundle);
      }
    }
    if (renderBundles.length === 0) {
      return { isRecorded, isDrawn: false };
    }

    // The pass is intentionally left open so that following render passes targeting the same
    // attachments can be merged into it. It is ended on demand or in flush().
    this.__resources.ensureRenderPassEncoder(engine, renderPass, displayIdx);
    if (this.__resources.getRenderPassEncoder() == null) {
      Logger.default.warn('The render bundles are not executed because the render pass could not be opened.');
      return { isRecorded, isDrawn: true };
    }
    this.__pendingRenderBundles.push(...renderBundles);
    if (executesImmediately) {
      this.executePendingBundles();
    }
    return { isRecorded, isDrawn: true };
  }
}
