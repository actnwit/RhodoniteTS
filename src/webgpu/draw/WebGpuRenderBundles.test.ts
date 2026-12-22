import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import type { WebGpuGpuCulling } from '../gpuDriven/WebGpuGpuCulling';
import { WebGpuRenderBundles } from './WebGpuRenderBundles';

/** Creates the module over a fake device, render pass encoder and GPU culling. */
function setup({
  cacheBundles = true,
  gpuCullingEnabled = false,
  systemDepthFormat,
}: {
  cacheBundles?: boolean;
  gpuCullingEnabled?: boolean;
  systemDepthFormat?: string;
} = {}) {
  let nextBundle = 0;
  const device = {
    createRenderBundleEncoder: vi.fn((desc: any) => ({
      id: `encoder#${desc.colorFormats.join(',')}`,
      desc,
      setPipeline: vi.fn(),
      setBindGroup: vi.fn(),
      setVertexBuffer: vi.fn(),
      setIndexBuffer: vi.fn(),
      draw: vi.fn(),
      drawIndexed: vi.fn(),
      drawIndirect: vi.fn(),
      drawIndexedIndirect: vi.fn(),
      finish: vi.fn(() => ({ id: `bundle#${++nextBundle}` })),
    })),
  };
  const resources = new Map<number, any>();
  const executed: any[][] = [];
  const passEncoder = {
    id: 'passEncoder',
    executeBundles: vi.fn((bundles: any[]) => executed.push([...bundles])),
  };
  let currentPassEncoder: any;
  const gpuCulling = {
    beginRecording: vi.fn(),
    abortRecording: vi.fn(),
    finishRecording: vi.fn(),
    retireAllBundles: vi.fn(),
  };
  let gpuCullingCreated = false;
  const ensureGpuCulling = vi.fn(() => {
    gpuCullingCreated = true;
    return gpuCulling as unknown as WebGpuGpuCulling;
  });
  const prepareRenderBundles = vi.fn();
  const clearRenderBundleCache = vi.fn();
  const renderBundles = new WebGpuRenderBundles({
    getDeviceWrapper: () => ({ gpuDevice: device }) as unknown as WebGpuDeviceWrapper,
    getResource: handle => resources.get(handle),
    getSystemDepthTexture: () => (systemDepthFormat != null ? { format: systemDepthFormat } : undefined) as any,
    getGpuCulling: () => (gpuCullingCreated ? (gpuCulling as unknown as WebGpuGpuCulling) : undefined),
    ensureGpuCulling,
    getRenderPassEncoder: () => currentPassEncoder,
    ensureRenderPassEncoder: vi.fn(() => {
      currentPassEncoder = passEncoder;
    }),
    prepareRenderBundles,
    clearRenderBundleCache,
  });
  const engine = {
    config: { isGpuCullingEnabled: gpuCullingEnabled, cacheWebGpuRenderBundles: cacheBundles },
    _webXRSystemIfEnabled: undefined,
    engineState: {},
  } as unknown as Engine;
  const renderPass = {
    renderPassUID: 1,
    getFramebuffer: () => null,
    getResolveFramebuffer: () => null,
    isOutputForVr: false,
    _isChangedSortRenderResult: false,
  } as unknown as RenderPass;
  return {
    renderBundles,
    device,
    resources,
    engine,
    renderPass,
    passEncoder,
    executed,
    gpuCulling,
    ensureGpuCulling,
    prepareRenderBundles,
    clearRenderBundleCache,
  };
}

const lastEncoder = (device: ReturnType<typeof setup>['device']) =>
  device.createRenderBundleEncoder.mock.results.at(-1)!.value as any;

beforeEach(() => {
  vi.stubGlobal('navigator', { gpu: { getPreferredCanvasFormat: () => 'bgra8unorm' } });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('WebGpuRenderBundles.createRenderBundleEncoder', () => {
  test('describes the canvas target with the system depth format', () => {
    const context = setup({ systemDepthFormat: 'depth24plus' });

    context.renderBundles.createRenderBundleEncoder(context.engine, context.renderPass, 0);

    expect(context.device.createRenderBundleEncoder).toHaveBeenCalledWith({
      colorFormats: ['bgra8unorm'],
      depthStencilFormat: 'depth24plus',
      sampleCount: 1,
    });
  });

  test('describes a framebuffer target from its attachments', () => {
    const context = setup();
    context.resources.set(7, { format: 'rgba8unorm' });
    context.resources.set(8, { format: 'depth32plus' });
    const framebuffer = {
      colorAttachments: [{ _textureResourceUid: 7, sampleCount: 4 }],
      depthAttachment: { _textureResourceUid: 8 },
    };
    const renderPass = {
      ...context.renderPass,
      getFramebuffer: () => framebuffer,
      getResolveFramebuffer: () => ({ colorAttachments: [{ sampleCount: 4 }] }),
    } as unknown as RenderPass;

    context.renderBundles.createRenderBundleEncoder(context.engine, renderPass, 0);

    expect(context.device.createRenderBundleEncoder).toHaveBeenCalledWith({
      colorFormats: ['rgba8unorm'],
      depthStencilFormat: 'depth32plus',
      sampleCount: 4,
    });
  });

  test('keeps the encoder when the descriptor did not change', () => {
    const context = setup();

    context.renderBundles.createRenderBundleEncoder(context.engine, context.renderPass, 0);
    context.renderBundles.createRenderBundleEncoder(context.engine, context.renderPass, 0);

    expect(context.device.createRenderBundleEncoder).toHaveBeenCalledTimes(1);
  });

  test('recreates the encoder and resets the recorded state when the descriptor changes', () => {
    const context = setup();
    const pipeline = { id: 'pipeline' } as unknown as GPURenderPipeline;
    context.renderBundles.createRenderBundleEncoder(context.engine, context.renderPass, 0);
    context.renderBundles.setPipeline(pipeline);

    // A framebuffer target has a different descriptor, so a new encoder starts without any state.
    context.resources.set(7, { format: 'rgba8unorm' });
    const framebufferPass = {
      ...context.renderPass,
      getFramebuffer: () => ({ colorAttachments: [{ _textureResourceUid: 7 }], depthAttachment: null }),
    } as unknown as RenderPass;
    context.renderBundles.createRenderBundleEncoder(context.engine, framebufferPass, 0);
    context.renderBundles.setPipeline(pipeline);

    expect(context.device.createRenderBundleEncoder).toHaveBeenCalledTimes(2);
    expect(lastEncoder(context.device).setPipeline).toHaveBeenCalledTimes(1);
  });

  test('starts the GPU culling recording when it is enabled', () => {
    const context = setup({ gpuCullingEnabled: true });

    context.renderBundles.createRenderBundleEncoder(context.engine, context.renderPass, 0);

    expect(context.ensureGpuCulling).toHaveBeenCalledTimes(1);
    expect(context.gpuCulling.beginRecording).toHaveBeenCalledTimes(1);
  });
});

describe('WebGpuRenderBundles command recording', () => {
  const range = { buffer: { id: 'buffer' } as unknown as GPUBuffer, offset: 16, size: 32 };

  test('skips commands that would set the state already set', () => {
    const context = setup();
    context.renderBundles.createRenderBundleEncoder(context.engine, context.renderPass, 0);
    const encoder = lastEncoder(context.device);
    const pipeline = { id: 'pipeline' } as unknown as GPURenderPipeline;
    const group = { id: 'bindGroup' } as unknown as GPUBindGroup;

    context.renderBundles.setPipeline(pipeline);
    context.renderBundles.setPipeline(pipeline);
    context.renderBundles.setBindGroup(0, group);
    context.renderBundles.setBindGroup(0, group);
    context.renderBundles.setVertexBuffer(0, range);
    context.renderBundles.setVertexBuffer(0, range);
    context.renderBundles.setIndexBuffer(range, 'uint16');
    context.renderBundles.setIndexBuffer(range, 'uint16');

    expect(encoder.setPipeline).toHaveBeenCalledTimes(1);
    expect(encoder.setBindGroup).toHaveBeenCalledTimes(1);
    expect(encoder.setBindGroup).toHaveBeenCalledWith(0, group);
    expect(encoder.setVertexBuffer).toHaveBeenCalledTimes(1);
    expect(encoder.setVertexBuffer).toHaveBeenCalledWith(0, range.buffer, 16, 32);
    expect(encoder.setIndexBuffer).toHaveBeenCalledTimes(1);
    expect(encoder.setIndexBuffer).toHaveBeenCalledWith(range.buffer, 'uint16', 16, 32);

    // A new index format invalidates the binding even for the same range.
    context.renderBundles.setIndexBuffer(range, 'uint32');
    expect(encoder.setIndexBuffer).toHaveBeenCalledTimes(2);
    expect(encoder.setIndexBuffer).toHaveBeenLastCalledWith(range.buffer, 'uint32', 16, 32);
  });

  test('records the draw variants with and without an instance count', () => {
    const context = setup();
    context.renderBundles.createRenderBundleEncoder(context.engine, context.renderPass, 0);
    const encoder = lastEncoder(context.device);
    const indirectBuffer = { id: 'indirect' } as unknown as GPUBuffer;

    context.renderBundles.draw(3);
    context.renderBundles.draw(3, 4);
    context.renderBundles.drawIndexed(6);
    context.renderBundles.drawIndexed(6, 2);
    context.renderBundles.drawIndirect(indirectBuffer, 0);
    context.renderBundles.drawIndexedIndirect(indirectBuffer, 8);

    expect(encoder.draw.mock.calls).toEqual([[3], [3, 4]]);
    expect(encoder.drawIndexed.mock.calls).toEqual([[6], [6, 2]]);
    expect(encoder.drawIndirect).toHaveBeenCalledWith(indirectBuffer, 0);
    expect(encoder.drawIndexedIndirect).toHaveBeenCalledWith(indirectBuffer, 8);
  });
});

describe('WebGpuRenderBundles lifetime', () => {
  test('finishes the encoder into the matching render pass only', () => {
    const context = setup();
    context.renderBundles.createRenderBundleEncoder(context.engine, context.renderPass, 0);
    const otherPass = { ...context.renderPass } as unknown as RenderPass;

    context.renderBundles.finishIntoPass(context.passEncoder as any, otherPass, 0);
    expect(context.executed).toHaveLength(0);

    context.renderBundles.finishIntoPass(context.passEncoder as any, context.renderPass, 0);
    expect(context.executed).toHaveLength(1);
    // The encoder is gone, so a second finish does nothing.
    context.renderBundles.finishIntoPass(context.passEncoder as any, context.renderPass, 0);
    expect(context.executed).toHaveLength(1);
  });

  test('finishes, caches and replays a bundle', () => {
    const context = setup();
    context.renderBundles.createRenderBundleEncoder(context.engine, context.renderPass, 0);
    const encoder = lastEncoder(context.device);

    context.renderBundles.finishRenderBundleEncoder(context.engine, context.renderPass, 0);

    const bundle = encoder.finish.mock.results[0].value;
    expect(context.gpuCulling.finishRecording).not.toHaveBeenCalled();
    // The bundle is queued for the open pass.
    context.renderBundles.executePendingBundles();
    expect(context.executed).toEqual([[bundle]]);

    // The cached bundle is replayed on the next frame.
    expect(context.renderBundles.renderWithRenderBundle(context.engine, context.renderPass, 0)).toBe(true);
    expect(context.prepareRenderBundles).toHaveBeenCalledWith(context.engine);
    context.renderBundles.executePendingBundles();
    expect(context.executed).toEqual([[bundle], [bundle]]);
  });

  test('records the bundle again for a render pass retargeted to attachments of other formats', () => {
    const context = setup({ systemDepthFormat: 'depth32float' });
    context.renderBundles.createRenderBundleEncoder(context.engine, context.renderPass, 0);
    context.renderBundles.finishRenderBundleEncoder(context.engine, context.renderPass, 0);
    // Same attachment state: the cached bundle is replayed.
    expect(context.renderBundles.renderWithRenderBundle(context.engine, context.renderPass, 0)).toBe(true);

    context.resources.set(10, { format: 'rgba16float' });
    let framebuffer: any = { colorAttachments: [{ _textureResourceUid: 10 }], depthAttachment: null };
    const retargeted = { ...context.renderPass, getFramebuffer: () => framebuffer } as unknown as RenderPass;
    expect(context.renderBundles.renderWithRenderBundle(context.engine, retargeted, 0)).toBe(false);
    expect(context.renderBundles.renderWithRenderBundleAndKeepRenderPass(context.engine, retargeted, 0)).toBe(
      undefined
    );

    // Recorded for the new formats, it replaces the cached bundle; a framebuffer of the same formats replays it.
    context.renderBundles.createRenderBundleEncoder(context.engine, retargeted, 0);
    expect(context.renderBundles.getRenderBundleEncoderAttachmentStateKey()).toBe('rgba16float||1');
    context.renderBundles.finishRenderBundleEncoder(context.engine, retargeted, 0);
    context.resources.set(11, { format: 'rgba16float' });
    framebuffer = { colorAttachments: [{ _textureResourceUid: 11 }], depthAttachment: null };
    expect(context.renderBundles.renderWithRenderBundle(context.engine, retargeted, 0)).toBe(true);
    expect(context.renderBundles.renderWithRenderBundle(context.engine, context.renderPass, 0)).toBe(false);
  });

  test('does not cache the bundle when caching is disabled', () => {
    const context = setup({ cacheBundles: false });
    context.renderBundles.createRenderBundleEncoder(context.engine, context.renderPass, 0);

    context.renderBundles.finishRenderBundleEncoder(context.engine, context.renderPass, 0);

    expect(context.clearRenderBundleCache).toHaveBeenCalled();
    expect(context.renderBundles.renderWithRenderBundle(context.engine, context.renderPass, 0)).toBe(false);
  });

  test('hands out the render pass encoder from the keepRenderPass variants', () => {
    const context = setup();
    context.renderBundles.createRenderBundleEncoder(context.engine, context.renderPass, 0);
    expect(
      context.renderBundles.finishRenderBundleEncoderAndKeepRenderPass(context.engine, context.renderPass, 0)
    ).toBe(context.passEncoder);
    expect(context.executed).toHaveLength(1);

    expect(context.renderBundles.renderWithRenderBundleAndKeepRenderPass(context.engine, context.renderPass, 0)).toBe(
      context.passEncoder
    );
    expect(context.executed).toHaveLength(2);
  });

  test('reports the GPU culling of the cached bundles and drops the cache', () => {
    const context = setup({ gpuCullingEnabled: true });
    context.renderBundles.createRenderBundleEncoder(context.engine, context.renderPass, 0);
    context.renderBundles.finishRenderBundleEncoder(context.engine, context.renderPass, 0);

    expect(context.gpuCulling.finishRecording).toHaveBeenCalledWith('1-0');
    expect(context.gpuCulling.abortRecording).toHaveBeenCalled();

    context.renderBundles.clearCache();
    expect(context.renderBundles.renderWithRenderBundle(context.engine, context.renderPass, 0)).toBe(false);
  });
});
