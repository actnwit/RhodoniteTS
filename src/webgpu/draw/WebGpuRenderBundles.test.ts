import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { RenderPassPart } from '../../foundation/renderer/RenderPassPart';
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
    retireBundle: vi.fn(),
    retireAllBundles: vi.fn(),
  };
  let gpuCullingCreated = false;
  const ensureGpuCulling = vi.fn(() => {
    gpuCullingCreated = true;
    return gpuCulling as unknown as WebGpuGpuCulling;
  });
  const ensureRenderPassEncoder = vi.fn(() => {
    currentPassEncoder = passEncoder;
  });
  const prepareRenderBundles = vi.fn();
  const clearRenderBundleCache = vi.fn(() => renderBundles.clearCache());
  const renderBundles: WebGpuRenderBundles = new WebGpuRenderBundles({
    getDeviceWrapper: () => ({ gpuDevice: device }) as unknown as WebGpuDeviceWrapper,
    getResource: handle => resources.get(handle),
    getSystemDepthTexture: () => (systemDepthFormat != null ? { format: systemDepthFormat } : undefined) as any,
    getGpuCulling: () => (gpuCullingCreated ? (gpuCulling as unknown as WebGpuGpuCulling) : undefined),
    ensureGpuCulling,
    getRenderPassEncoder: () => currentPassEncoder,
    ensureRenderPassEncoder,
    prepareRenderBundles,
    clearRenderBundleCache,
  });
  const engine = {
    config: { isGpuCullingEnabled: gpuCullingEnabled, cacheWebGpuRenderBundles: cacheBundles },
    _webXRSystemIfEnabled: undefined,
    engineState: {},
  } as unknown as Engine;
  const createRenderPass = (renderPassUID: number, parts: RenderPassPart[] = ['opaque', 'blend']) =>
    ({
      renderPassUID,
      getFramebuffer: () => null,
      getResolveFramebuffer: () => null,
      isOutputForVr: false,
      _isOpaquePartChanged: false,
      _isBlendPartChanged: false,
      _hasDrawsOfPart: (part: RenderPassPart) => parts.includes(part),
    }) as unknown as RenderPass;
  const renderPass = createRenderPass(1);
  /** Renders a pass as a frame does. Returns the parts that were recorded. */
  const render = (
    pass: RenderPass,
    { isDrawn = () => true, displayIdx = 0 }: { isDrawn?: (part: RenderPassPart) => boolean; displayIdx?: number } = {}
  ) => {
    const recorded: RenderPassPart[] = [];
    const result = renderBundles.renderWithRenderBundles(
      engine,
      pass,
      displayIdx,
      part => {
        recorded.push(part);
        return isDrawn(part);
      },
      false
    );
    expect(result.isRecorded).toBe(recorded.length > 0);
    return recorded;
  };
  return {
    renderBundles,
    device,
    resources,
    engine,
    renderPass,
    createRenderPass,
    render,
    passEncoder,
    executed,
    gpuCulling,
    ensureGpuCulling,
    ensureRenderPassEncoder,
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

  test('records, caches and replays a bundle for each part, in drawing order', () => {
    const context = setup();

    expect(context.render(context.renderPass)).toEqual(['opaque', 'blend']);
    expect(context.prepareRenderBundles).toHaveBeenCalledWith(context.engine);
    // The bundles are queued for the open pass.
    expect(context.executed).toHaveLength(0);
    context.renderBundles.executePendingBundles();
    expect(context.executed).toEqual([[{ id: 'bundle#1' }, { id: 'bundle#2' }]]);

    // The cached bundles are replayed on the next frame.
    expect(context.render(context.renderPass)).toEqual([]);
    context.renderBundles.executePendingBundles();
    expect(context.executed[1]).toEqual([{ id: 'bundle#1' }, { id: 'bundle#2' }]);
  });

  test('opens the render pass only after all its parts were recorded', () => {
    // Recording can end the open render pass, which must not contain the first part already.
    const context = setup();
    const engine = context.engine;

    context.renderBundles.renderWithRenderBundles(
      engine,
      context.renderPass,
      0,
      () => {
        expect(context.ensureRenderPassEncoder).not.toHaveBeenCalled();
        return true;
      },
      false
    );

    expect(context.ensureRenderPassEncoder).toHaveBeenCalledTimes(1);
  });

  test('records only the changed part of the changed render pass again', () => {
    const context = setup();
    const shadowPass = context.createRenderPass(2, ['opaque']);
    context.render(shadowPass);
    context.render(context.renderPass);
    context.renderBundles.executePendingBundles();

    // Blended primitives changed places.
    context.renderPass._isBlendPartChanged = true;
    expect(context.render(shadowPass)).toEqual([]);
    expect(context.render(context.renderPass)).toEqual(['blend']);
    context.renderBundles.executePendingBundles();
    expect(context.executed).toEqual([
      [{ id: 'bundle#1' }, { id: 'bundle#2' }, { id: 'bundle#3' }],
      [{ id: 'bundle#1' }, { id: 'bundle#2' }, { id: 'bundle#4' }],
    ]);

    context.renderPass._isBlendPartChanged = false;
    context.renderPass._isOpaquePartChanged = true;
    expect(context.render(shadowPass)).toEqual([]);
    expect(context.render(context.renderPass)).toEqual(['opaque']);
    context.renderBundles.executePendingBundles();
    expect(context.executed[2]).toEqual([{ id: 'bundle#1' }, { id: 'bundle#5' }, { id: 'bundle#4' }]);
    expect(context.clearRenderBundleCache).not.toHaveBeenCalled();
  });

  test('keeps the bundles of the displays apart', () => {
    const context = setup();
    // The sort result is shared by the displays of a frame, so the flags are set for both.
    context.renderPass._isOpaquePartChanged = true;
    context.renderPass._isBlendPartChanged = true;
    context.render(context.renderPass, { displayIdx: 0 });
    context.render(context.renderPass, { displayIdx: 1 });
    context.renderPass._isOpaquePartChanged = false;
    context.renderPass._isBlendPartChanged = false;

    expect(context.render(context.renderPass, { displayIdx: 0 })).toEqual([]);
    expect(context.render(context.renderPass, { displayIdx: 1 })).toEqual([]);
  });

  test('does not record a part without any drawable primitive on every frame', () => {
    const context = setup();
    const isDrawn = (part: RenderPassPart) => part === 'opaque';

    expect(context.render(context.renderPass, { isDrawn })).toEqual(['opaque', 'blend']);
    expect(context.render(context.renderPass, { isDrawn })).toEqual([]);
    context.renderBundles.executePendingBundles();
    expect(context.executed).toEqual([[{ id: 'bundle#1' }, { id: 'bundle#1' }]]);
  });

  test('neither opens nor reports a render pass that draws nothing', () => {
    const context = setup();
    const emptyPass = context.createRenderPass(2, []);

    expect(context.renderBundles.renderWithRenderBundles(context.engine, emptyPass, 0, () => true, false)).toEqual({
      isRecorded: false,
      isDrawn: false,
    });
    expect(
      context.renderBundles.renderWithRenderBundles(context.engine, context.renderPass, 0, () => false, false)
    ).toEqual({ isRecorded: true, isDrawn: false });
    expect(context.ensureRenderPassEncoder).not.toHaveBeenCalled();
  });

  test('drops the bundles of render passes that are not rendered anymore', () => {
    const context = setup({ gpuCullingEnabled: true });
    const oldPass = context.createRenderPass(2, ['opaque']);
    context.render(oldPass);
    context.render(context.renderPass);

    for (let i = 0; i < 20; i++) {
      context.renderBundles.beginFrame();
      expect(context.render(context.renderPass)).toEqual([]);
    }
    expect(context.gpuCulling.retireBundle).not.toHaveBeenCalled();
    // The unused bundles are looked for when another one is recorded.
    context.render(context.createRenderPass(3, ['opaque']));

    expect(context.gpuCulling.retireBundle.mock.calls).toEqual([['2-0-opaque']]);
    expect(context.render(context.renderPass)).toEqual([]);
    expect(context.render(oldPass)).toEqual(['opaque']);
  });

  test('records the bundle again for a render pass retargeted to attachments of other formats', () => {
    const context = setup({ systemDepthFormat: 'depth32float' });
    const renderPass = context.createRenderPass(1, ['opaque']);
    context.render(renderPass);
    // Same attachment state: the cached bundle is replayed.
    expect(context.render(renderPass)).toEqual([]);

    context.resources.set(10, { format: 'rgba16float' });
    let framebuffer: any = { colorAttachments: [{ _textureResourceUid: 10 }], depthAttachment: null };
    const retargeted = { ...renderPass, getFramebuffer: () => framebuffer } as unknown as RenderPass;

    // Recorded for the new formats, it replaces the cached bundle; a framebuffer of the same formats replays it.
    let attachmentStateKey: string | undefined;
    const isDrawn = () => {
      attachmentStateKey = context.renderBundles.getRenderBundleEncoderAttachmentStateKey();
      return true;
    };
    expect(context.render(retargeted, { isDrawn })).toEqual(['opaque']);
    expect(attachmentStateKey).toBe('rgba16float||1');
    context.resources.set(11, { format: 'rgba16float' });
    framebuffer = { colorAttachments: [{ _textureResourceUid: 11 }], depthAttachment: null };
    expect(context.render(retargeted)).toEqual([]);
    expect(context.render(renderPass)).toEqual(['opaque']);
  });

  test('does not cache the bundles when caching is disabled', () => {
    const context = setup({ cacheBundles: false });

    expect(context.render(context.renderPass)).toEqual(['opaque', 'blend']);
    expect(context.render(context.renderPass)).toEqual(['opaque', 'blend']);

    // They are still executed once.
    context.renderBundles.executePendingBundles();
    expect(context.executed[0]).toHaveLength(4);
  });

  test('executes the bundles at once for direct drawing after them', () => {
    const context = setup();
    const renderNow = () =>
      context.renderBundles.renderWithRenderBundles(context.engine, context.renderPass, 0, () => true, true);

    renderNow();
    expect(context.executed).toHaveLength(1);
    renderNow();
    expect(context.executed).toHaveLength(2);
  });

  test('reports the GPU culling of the cached bundles and drops the cache', () => {
    const context = setup({ gpuCullingEnabled: true });
    context.render(context.renderPass);

    expect(context.gpuCulling.finishRecording.mock.calls).toEqual([['1-0-opaque'], ['1-0-blend']]);

    context.renderPass._isBlendPartChanged = true;
    context.render(context.renderPass);
    expect(context.gpuCulling.retireBundle.mock.calls).toEqual([['1-0-blend']]);
    context.renderPass._isBlendPartChanged = false;

    context.renderBundles.clearCache();
    expect(context.render(context.renderPass)).toEqual(['opaque', 'blend']);
  });
});
