import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import type { WebGLResourceHandle } from '../../types/CommonTypes';
import type { WebGpuRenderBundles } from '../draw/WebGpuRenderBundles';
import type { WebGpuResource } from '../resources/WebGpuResourceRepository';

/**
 * What `WebGpuExternalRenderPass` needs from the render pass encoders that own it.
 */
export interface WebGpuExternalRenderPassResources {
  /** Returns the WebGPU object of a resource handle. */
  getResource(handle: WebGLResourceHandle): WebGpuResource | undefined;
  /** The render bundles recorded for the render passes. */
  getRenderBundles(): WebGpuRenderBundles;
  /** The command encoder of the frame. */
  getCommandEncoder(): GPUCommandEncoder | undefined;
  /** The canvas texture view of this frame. */
  getContextCurrentTextureView(): GPUTextureView;
  /** Lets the GPU timer measure the render pass while a frame is being measured. */
  addTimestampWrites(renderPassDescriptor: GPURenderPassDescriptor): void;
  /** Ends the open render pass and encodes a pending clear, so commands can be recorded directly. */
  flushRenderPassWork(): void;
  /** The render pass encoder that is currently open, if any. */
  getRenderPassEncoder(): GPURenderPassEncoder | undefined;
  /** Makes the given encoder the open render pass encoder. */
  setRenderPassEncoder(renderPassEncoder: GPURenderPassEncoder | undefined): void;
  /** Ends the open render pass encoder (executing its pending bundles). */
  endRenderPassEncoder(): void;
}

/**
 * The render pass of the Effekseer external renderer: a load-only pass over the current targets that the external
 * renderer draws into on its own command buffer.
 *
 * Owned by `WebGpuRenderPassEncoders`, which exposes these operations through its public methods.
 */
export class WebGpuExternalRenderPass {
  private __resources: WebGpuExternalRenderPassResources;

  constructor(resources: WebGpuExternalRenderPassResources) {
    this.__resources = resources;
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
        textureResourceUid != null
          ? (this.__resources.getResource(textureResourceUid) as GPUTexture | undefined)
          : undefined;
      colorFormat = texture?.format;
    } else if (framebuffer != null && framebuffer.colorAttachments.length > 0) {
      const textureResourceUid = (framebuffer.colorAttachments[0] as { _textureResourceUid?: WebGLResourceHandle })
        ._textureResourceUid;
      const texture =
        textureResourceUid != null
          ? (this.__resources.getResource(textureResourceUid) as GPUTexture | undefined)
          : undefined;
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
    this.__resources.flushRenderPassWork();
    this.__resources.getRenderBundles().clearRenderBundleEncoder();

    const framebuffer = renderPass.getFramebuffer();
    const resolveFramebuffer = renderPass.getResolveFramebuffer();
    const webxrSystem = engine._webXRSystemIfEnabled;
    const colorAttachments: GPURenderPassColorAttachment[] = [];
    if (resolveFramebuffer != null) {
      for (const colorAttachment of resolveFramebuffer.colorAttachments) {
        const textureView = this.__resources.getResource(
          colorAttachment._textureViewAsRenderTargetResourceUid
        ) as GPUTextureView;
        colorAttachments.push({
          view: textureView,
          loadOp: 'load',
          storeOp: 'store',
        });
      }
    } else if (framebuffer != null) {
      for (const colorAttachment of framebuffer.colorAttachments) {
        const textureView = this.__resources.getResource(
          colorAttachment._textureViewAsRenderTargetResourceUid
        ) as GPUTextureView;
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
        view: this.__resources.getContextCurrentTextureView(),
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
    this.__resources.addTimestampWrites(renderPassDescriptor);
    this.__resources.setRenderPassEncoder(this.__resources.getCommandEncoder()!.beginRenderPass(renderPassDescriptor));
    return this.__resources.getRenderPassEncoder();
  }

  endRenderPassEncoderForExternalRendering() {
    if (this.__resources.getRenderPassEncoder() == null) {
      return;
    }
    const renderPassEncoder = this.__resources.getRenderPassEncoder();
    this.__resources.getRenderBundles().executePendingBundles();
    if (renderPassEncoder != null) {
      this.__resources.getRenderBundles().finishIntoPass(renderPassEncoder, undefined, -1, false);
    }
    this.__resources.endRenderPassEncoder();
  }
}
