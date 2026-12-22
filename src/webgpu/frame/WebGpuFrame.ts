import { Logger } from '../../foundation/misc/Logger';
import type { WebGpuStorageBuffers } from '../buffers/WebGpuStorageBuffers';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import type { WebGpuGpuCulling } from '../gpuDriven/WebGpuGpuCulling';
import { WebGpuGpuTimer } from './WebGpuGpuTimer';
import type { WebGpuRenderPassEncoders } from './WebGpuRenderPassEncoders';

/**
 * What `WebGpuFrame` needs from the resource repository that owns it.
 */
export interface WebGpuFrameResources {
  /** The render pass encoders that record the frame. */
  getRenderPassEncoders(): WebGpuRenderPassEncoders;
  /** The GPU frustum culling of the instances, when it was created. */
  getGpuCulling(): WebGpuGpuCulling | undefined;
  /** The storage buffers submitted to the GPU culling. */
  getStorageBuffers(): WebGpuStorageBuffers;
  /** Marks that the GPU culling recreated its buffers, so the bundles must be re-recorded. */
  markGpuCullingResetPending(): void;
  /** Drops the cached render bundles. */
  clearRenderBundleCache(): void;
}

/**
 * Owns the WebGPU device of the frame, its command encoder and queue, the GPU timer and the system depth
 * texture, and submits the recorded commands in flush().
 *
 * Owned by `WebGpuResourceRepository`, which exposes these operations through its public methods.
 */
export class WebGpuFrame {
  private __resources: WebGpuFrameResources;
  private __webGpuDeviceWrapper?: WebGpuDeviceWrapper;
  private __commandEncoder?: GPUCommandEncoder;
  private __gpuQueue?: GPUQueue;
  private __gpuTimer?: WebGpuGpuTimer;
  private __systemDepthTexture?: GPUTexture;
  private __systemDepthTextureView?: GPUTextureView;
  /**
   * Replaced system depth textures that commands recorded before the replacement (a render pass, a deferred clear)
   * still attach, destroyed after the next submission: a destroyed attachment would make the whole submission fail.
   * A replaced texture that nothing recorded attaches is destroyed at once, so resizes without rendering keep none.
   */
  private __retiredSystemDepthTextures: GPUTexture[] = [];

  constructor(resources: WebGpuFrameResources) {
    this.__resources = resources;
  }

  /** Sets up the frame device: the command encoder and the queue of the device. */
  addDeviceWrapper(webGpuDeviceWrapper: WebGpuDeviceWrapper) {
    this.__webGpuDeviceWrapper = webGpuDeviceWrapper;
    this.__gpuQueue = webGpuDeviceWrapper.gpuDevice.queue;
    this.__commandEncoder = this.__webGpuDeviceWrapper.gpuDevice.createCommandEncoder();
  }

  getDeviceWrapper(): WebGpuDeviceWrapper | undefined {
    return this.__webGpuDeviceWrapper;
  }

  getCommandEncoder(): GPUCommandEncoder | undefined {
    return this.__commandEncoder;
  }

  getSystemDepthTexture(): GPUTexture | undefined {
    return this.__systemDepthTexture;
  }

  getSystemDepthTextureView(): GPUTextureView | undefined {
    return this.__systemDepthTextureView;
  }

  getGpuTimer(): WebGpuGpuTimer | undefined {
    return this.__gpuTimer;
  }

  /** Returns the GPU timer, creating it on first use. */
  getOrCreateGpuTimer(): WebGpuGpuTimer {
    if (this.__gpuTimer == null) {
      this.__gpuTimer = new WebGpuGpuTimer(this.__webGpuDeviceWrapper!.gpuDevice);
    }
    return this.__gpuTimer;
  }

  /**
   * Recreates the system depth texture with the current canvas dimensions.
   * This is called when the canvas is resized or initialized.
   */
  recreateSystemDepthTexture() {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const canvas = this.__webGpuDeviceWrapper!.canvas;

    const renderPassEncoders = this.__resources.getRenderPassEncoders();
    if (this.__systemDepthTexture != null) {
      if (renderPassEncoders.isSystemDepthTextureReferenced()) {
        this.__retiredSystemDepthTextures.push(this.__systemDepthTexture);
      } else {
        this.__systemDepthTexture.destroy();
      }
      this.__systemDepthTexture = undefined;
      this.__systemDepthTextureView = undefined;
    }
    renderPassEncoders.resetRecordedSystemDepthTexture();
    // A new texture starts with its own (zero) contents, as it did before deferring the clear.
    renderPassEncoders.resetDeferredSystemDepthClear();
    if (canvas.width <= 0 || canvas.height <= 0) {
      Logger.default.warn('Skip recreating system depth texture because the canvas size is zero.');
      return;
    }
    this.__systemDepthTexture = gpuDevice.createTexture({
      size: [canvas.width, canvas.height],
      format: this.__webGpuDeviceWrapper!.systemDepthFormat,
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });
    this.__systemDepthTextureView = this.__systemDepthTexture.createView();
  }

  /**
   * Submits all recorded commands to the GPU queue and resets the command encoder.
   * This method must be called to execute any recorded rendering commands.
   */
  flush() {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    // A depth-only clear of the system depth texture with nothing drawn after it in this frame is
    // deferred to the next render pass that attaches it instead of encoding a pass just for clearing.
    this.__resources.getRenderPassEncoders().deferPendingSystemDepthClearForFlush();
    this.__resources.getRenderPassEncoders().flushRenderPassWork();
    const gpuTimer = this.__gpuTimer;
    const gpuCulling = this.__resources.getGpuCulling();
    // The culling is recorded after the render commands (their draws register what to cull while the bundles are
    // recorded), but it is submitted before them.
    const cullingCommands = gpuCulling?.encode(this.__resources.getStorageBuffers().getStorageBuffer(), gpuTimer, {
      blendShapeData: this.__resources.getStorageBuffers().getStorageBlendShapeBuffer(),
      morphOffsets: this.__resources.getStorageBuffers().getUniformMorphOffsetsBuffer(),
      morphWeights: this.__resources.getStorageBuffers().getUniformMorphWeightsBuffer(),
    });
    gpuTimer?.encodeResolve(this.__commandEncoder!);
    const commands = this.__commandEncoder!.finish();
    this.__gpuQueue!.submit(cullingCommands != null ? [cullingCommands, commands] : [commands]);
    gpuTimer?.afterSubmit();
    for (const texture of this.__retiredSystemDepthTextures) {
      texture.destroy();
    }
    this.__retiredSystemDepthTextures.length = 0;
    this.__resources.getRenderPassEncoders().resetRecordedSystemDepthTexture();
    this.__commandEncoder = gpuDevice.createCommandEncoder();
    if (gpuCulling?.afterSubmit()) {
      // The culling buffers bound in the bundles were replaced: re-record every bundle on the next frame.
      this.__resources.clearRenderBundleCache();
      this.__resources.markGpuCullingResetPending();
    }

    this.__resources.getRenderPassEncoders().resetContextTextureView();
  }
}
