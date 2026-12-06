import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import { WebGpuExternalRenderPass } from './WebGpuExternalRenderPass';

/** Creates the module over fake resources, render bundles and a fake command encoder. */
function setup() {
  const resources = new Map<number, any>();
  const bundles = {
    executePendingBundles: vi.fn(),
    finishIntoPass: vi.fn(),
    clearRenderBundleEncoder: vi.fn(),
  };
  const commandEncoder = {
    beginRenderPass: vi.fn((desc: any) => ({ id: 'externalPass', desc, end: vi.fn() })),
  };
  const contextView = { id: 'canvasView' };
  let currentPassEncoder: any;
  const resourcesApi = {
    getResource: vi.fn((handle: number) => resources.get(handle)),
    getRenderBundles: () => bundles as any,
    getCommandEncoder: () => commandEncoder as unknown as GPUCommandEncoder,
    getContextCurrentTextureView: () => contextView as unknown as GPUTextureView,
    addTimestampWrites: vi.fn(),
    flushRenderPassWork: vi.fn(),
    getRenderPassEncoder: () => currentPassEncoder,
    setRenderPassEncoder: vi.fn((encoder: GPURenderPassEncoder | undefined) => {
      currentPassEncoder = encoder;
    }),
    endRenderPassEncoder: vi.fn(() => {
      currentPassEncoder = undefined;
    }),
  };
  const external = new WebGpuExternalRenderPass(resourcesApi);
  const engine = { _webXRSystemIfEnabled: undefined, engineState: {} } as unknown as Engine;
  return {
    external,
    engine,
    resources,
    bundles,
    commandEncoder,
    contextView,
    resourcesApi,
    setPassEncoder: (encoder: any) => {
      currentPassEncoder = encoder;
    },
    getPassEncoder: () => currentPassEncoder,
  };
}

/** A render pass with the given framebuffer (null for the canvas) and VR output flag. */
const renderPass = ({ framebuffer = null as any, resolveFramebuffer = null as any, isOutputForVr = false } = {}) =>
  ({
    uniqueName: 'pass',
    getFramebuffer: () => framebuffer,
    getResolveFramebuffer: () => resolveFramebuffer,
    isOutputForVr,
  }) as unknown as RenderPass;

beforeEach(() => {
  vi.stubGlobal('navigator', { gpu: { getPreferredCanvasFormat: () => 'bgra8unorm' } });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('WebGpuExternalRenderPass.getEffekseerRenderPassOptions', () => {
  test('returns the preferred canvas format without a render pass', () => {
    const context = setup();

    expect(context.external.getEffekseerRenderPassOptions(context.engine)).toEqual({
      colorFormat: 'bgra8unorm',
      depthFormat: undefined,
    });
  });

  test('prefers the resolve framebuffer format over the framebuffer format', () => {
    const context = setup();
    context.resources.set(10, { format: 'rgba8unorm' });
    context.resources.set(11, { format: 'rgba16float' });

    const pass = renderPass({
      framebuffer: { colorAttachments: [{ _textureResourceUid: 10 }], depthAttachment: null },
      resolveFramebuffer: { colorAttachments: [{ _textureResourceUid: 11 }] },
    });

    expect(context.external.getEffekseerRenderPassOptions(context.engine, pass).colorFormat).toBe('rgba16float');
    expect(context.resourcesApi.getResource).toHaveBeenCalledWith(11);
  });

  test('returns the framebuffer format without a resolve framebuffer', () => {
    const context = setup();
    context.resources.set(10, { format: 'rgba8unorm' });
    const pass = renderPass({
      framebuffer: { colorAttachments: [{ _textureResourceUid: 10 }], depthAttachment: null },
    });

    expect(context.external.getEffekseerRenderPassOptions(context.engine, pass).colorFormat).toBe('rgba8unorm');
  });

  test('returns the canvas format for a pass without color attachments', () => {
    const context = setup();
    const pass = renderPass({ framebuffer: { colorAttachments: [], depthAttachment: null } });

    expect(context.external.getEffekseerRenderPassOptions(context.engine, pass).colorFormat).toBe('bgra8unorm');
  });

  test('returns the VR color texture format for a VR pass', () => {
    const context = setup();
    const view = { id: 'view0' };
    (context.engine as any)._webXRSystemIfEnabled = { isWebXRMode: true };
    (context.engine as any).engineState = {
      xrPoseWebGPU: { views: [view, { id: 'view1' }] },
      xrProjectionLayerWebGPU: { id: 'projectionLayer' },
      xrGpuBinding: {
        getViewSubImage: vi.fn(() => ({ colorTexture: { format: 'rgba16float' } })),
      },
    };

    const options = context.external.getEffekseerRenderPassOptions(
      context.engine,
      renderPass({ isOutputForVr: true }),
      1
    );

    expect(options.colorFormat).toBe('rgba16float');
    expect((context.engine as any).engineState.xrGpuBinding.getViewSubImage).toHaveBeenCalledWith(
      (context.engine as any).engineState.xrProjectionLayerWebGPU,
      { id: 'view1' }
    );
  });
});

describe('WebGpuExternalRenderPass.getOrCreateRenderPassEncoderForEffekseerExternalRendering', () => {
  test('opens a load-only pass over the framebuffer attachments', () => {
    const context = setup();
    context.resources.set(7, { id: 'colorView' });
    const pass = renderPass({
      framebuffer: { colorAttachments: [{ _textureViewAsRenderTargetResourceUid: 7 }], depthAttachment: null },
    });

    const encoder = context.external.getOrCreateRenderPassEncoderForEffekseerExternalRendering(context.engine, pass, 0);

    expect(context.resourcesApi.flushRenderPassWork).toHaveBeenCalledTimes(1);
    expect(context.bundles.clearRenderBundleEncoder).toHaveBeenCalledTimes(1);
    expect(context.commandEncoder.beginRenderPass).toHaveBeenCalledWith({
      colorAttachments: [{ view: { id: 'colorView' }, loadOp: 'load', storeOp: 'store' }],
      label: 'pass_EffekseerExternal',
    });
    expect(context.resourcesApi.addTimestampWrites).toHaveBeenCalledWith(
      context.commandEncoder.beginRenderPass.mock.calls[0][0]
    );
    expect(context.resourcesApi.setRenderPassEncoder).toHaveBeenCalledWith(encoder);
    expect(context.getPassEncoder()).toBe(encoder);
    expect(encoder).toBe(context.commandEncoder.beginRenderPass.mock.results[0].value);
  });

  test('prefers the resolve framebuffer attachments', () => {
    const context = setup();
    context.resources.set(8, { id: 'resolveView' });
    const pass = renderPass({
      framebuffer: { colorAttachments: [{ _textureViewAsRenderTargetResourceUid: 7 }], depthAttachment: null },
      resolveFramebuffer: { colorAttachments: [{ _textureViewAsRenderTargetResourceUid: 8 }] },
    });

    context.external.getOrCreateRenderPassEncoderForEffekseerExternalRendering(context.engine, pass, 0);

    expect(context.commandEncoder.beginRenderPass.mock.calls[0][0].colorAttachments[0].view).toEqual({
      id: 'resolveView',
    });
  });

  test('uses the canvas view without a framebuffer', () => {
    const context = setup();

    context.external.getOrCreateRenderPassEncoderForEffekseerExternalRendering(context.engine, renderPass(), 0);

    expect(context.commandEncoder.beginRenderPass.mock.calls[0][0].colorAttachments[0].view).toBe(context.contextView);
  });

  test('opens the pass over the VR color texture', () => {
    const context = setup();
    const vrView = { id: 'vrView' };
    (context.engine as any)._webXRSystemIfEnabled = { isWebXRMode: true };
    (context.engine as any).engineState = {
      xrPoseWebGPU: { views: [{ id: 'view0' }] },
      xrProjectionLayerWebGPU: { id: 'projectionLayer' },
      xrGpuBinding: {
        getViewSubImage: vi.fn(() => ({
          colorTexture: { createView: vi.fn(() => vrView) },
          getViewDescriptor: () => ({ format: 'rgba16float' }),
        })),
      },
    };

    context.external.getOrCreateRenderPassEncoderForEffekseerExternalRendering(
      context.engine,
      renderPass({ isOutputForVr: true }),
      0
    );

    expect(context.commandEncoder.beginRenderPass.mock.calls[0][0].colorAttachments[0].view).toBe(vrView);
  });

  test('returns undefined without color attachments', () => {
    const context = setup();
    const pass = renderPass({ framebuffer: { colorAttachments: [], depthAttachment: null } });

    expect(
      context.external.getOrCreateRenderPassEncoderForEffekseerExternalRendering(context.engine, pass, 0)
    ).toBeUndefined();
    expect(context.commandEncoder.beginRenderPass).not.toHaveBeenCalled();
    expect(context.resourcesApi.setRenderPassEncoder).not.toHaveBeenCalled();
  });
});

describe('WebGpuExternalRenderPass.endRenderPassEncoderForExternalRendering', () => {
  test('executes the pending bundles and ends the external pass', () => {
    const context = setup();
    const passEncoder = { id: 'externalPass', end: vi.fn() };
    context.setPassEncoder(passEncoder);

    context.external.endRenderPassEncoderForExternalRendering();

    expect(context.bundles.executePendingBundles).toHaveBeenCalledTimes(1);
    expect(context.bundles.finishIntoPass).toHaveBeenCalledWith(passEncoder, undefined, -1, false);
    expect(context.resourcesApi.endRenderPassEncoder).toHaveBeenCalledTimes(1);
  });

  test('does nothing without an open pass', () => {
    const context = setup();

    context.external.endRenderPassEncoderForExternalRendering();

    expect(context.bundles.executePendingBundles).not.toHaveBeenCalled();
    expect(context.bundles.finishIntoPass).not.toHaveBeenCalled();
    expect(context.resourcesApi.endRenderPassEncoder).not.toHaveBeenCalled();
  });
});
