import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import { WebGpuRenderPassEncoders } from './WebGpuRenderPassEncoders';

/** Creates the module over fake WebGPU objects and records the render passes that are begun. */
function setup({ systemDepthFormat = 'depth32float' as GPUTextureFormat } = {}) {
  /** The stencil references set and the pending bundles executed, in order. */
  const log: unknown[][] = [];
  const passes: { desc: any; end: ReturnType<typeof vi.fn>; setStencilReference: ReturnType<typeof vi.fn> }[] = [];
  const commandEncoder = {
    beginRenderPass: vi.fn((desc: any) => {
      const pass = {
        desc,
        end: vi.fn(),
        setStencilReference: vi.fn((reference: number) => log.push(['setStencilReference', reference])),
      };
      passes.push(pass);
      return pass;
    }),
  };
  const canvasView = { id: 'canvasView' };
  const canvasTexture = { id: 'canvasTexture', createView: () => canvasView };
  const gpuDevice = {
    createTexture: vi.fn(() => ({ destroy: vi.fn() })),
    createCommandEncoder: vi.fn(() => ({ beginRenderPass: () => ({ end: vi.fn() }) })),
    context: { getCurrentTexture: vi.fn(() => canvasTexture) },
  };
  const resources = new Map<number, any>();
  const systemDepthView = { id: 'systemDepthView' };
  const renderBundles = {
    executePendingBundles: vi.fn(() => log.push(['executePendingBundles'])),
    finishIntoPass: vi.fn(),
    clearRenderBundleEncoder: vi.fn(),
  };
  const encoders = new WebGpuRenderPassEncoders({
    getDeviceWrapper: () =>
      ({ gpuDevice, context: gpuDevice.context, systemDepthFormat }) as unknown as WebGpuDeviceWrapper,
    getCommandEncoder: () => commandEncoder as unknown as GPUCommandEncoder,
    getResource: handle => resources.get(handle),
    getSystemDepthTextureView: () => systemDepthView as unknown as GPUTextureView,
    getGpuTimer: () => undefined,
    getRenderBundles: () => renderBundles as any,
  });
  const engine = { _webXRSystemIfEnabled: undefined, engineState: {} } as unknown as Engine;
  return {
    encoders,
    commandEncoder,
    passes,
    log,
    canvasView,
    systemDepthView,
    resources,
    renderBundles,
    engine,
    getCurrentTexture: gpuDevice.context.getCurrentTexture,
  };
}

/** A render pass with the given framebuffer (null for the canvas) and clear settings. */
const renderPass = ({
  framebuffer = null as any,
  resolveFramebuffer = null as any,
  toClearColorBuffer = false,
  toClearDepthBuffer = false,
  toClearStencilBuffer = false,
  stencilReference = 0,
} = {}) =>
  ({
    uniqueName: 'pass',
    entities: [],
    isOutputForVr: false,
    getFramebuffer: () => framebuffer,
    getResolveFramebuffer: () => resolveFramebuffer,
    toClearColorBuffer,
    toClearDepthBuffer,
    toClearStencilBuffer,
    clearColor: { x: 0.1, y: 0.2, z: 0.3, w: 0.4 },
    clearDepth: 0.5,
    clearStencil: 7,
    stencilReference,
  }) as unknown as RenderPass;

beforeEach(() => {
  vi.stubGlobal('navigator', { gpu: { getPreferredCanvasFormat: () => 'bgra8unorm' } });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('WebGpuRenderPassEncoders clearing', () => {
  test('defers a clear of a pass that draws nothing and folds it into the next pass on the same target', () => {
    const context = setup();
    const clearPass = renderPass({ toClearColorBuffer: true, toClearDepthBuffer: true });

    context.encoders.clearFrameBuffer(context.engine, clearPass, 0);
    expect(context.commandEncoder.beginRenderPass).not.toHaveBeenCalled();

    context.encoders.createRenderPassEncoder(context.engine, renderPass(), 0);
    expect(context.commandEncoder.beginRenderPass).toHaveBeenCalledTimes(1);
    const desc = context.passes[0].desc;
    expect(desc.colorAttachments[0]).toMatchObject({
      view: context.canvasView,
      loadOp: 'clear',
      clearValue: { r: 0.1, g: 0.2, b: 0.3, a: 0.4 },
    });
    expect(desc.depthStencilAttachment).toMatchObject({
      view: context.systemDepthView,
      depthLoadOp: 'clear',
      depthClearValue: 0.5,
    });
  });

  test('encodes a pending clear before a pass with another target', () => {
    const context = setup();
    context.resources.set(10, { id: 'colorView' });
    const framebufferPass = renderPass({
      framebuffer: { colorAttachments: [{ _textureViewAsRenderTargetResourceUid: 10 }], depthAttachment: null },
    });

    context.encoders.clearFrameBuffer(context.engine, renderPass({ toClearColorBuffer: true }), 0);
    context.encoders.createRenderPassEncoder(context.engine, framebufferPass, 0);

    // The pending canvas clear is encoded first, then the framebuffer pass begins.
    expect(context.commandEncoder.beginRenderPass).toHaveBeenCalledTimes(2);
    expect(context.passes[0].desc.colorAttachments[0].view).toBe(context.canvasView);
    expect(context.passes[0].end).toHaveBeenCalledTimes(1);
    expect(context.passes[1].desc.colorAttachments[0].view).toEqual({ id: 'colorView' });
  });

  test('a later clear of the same target overrides the pending clear', () => {
    const context = setup();
    const first = renderPass({ toClearColorBuffer: true });
    const second = renderPass({ toClearColorBuffer: true });
    (second as any).clearColor = { x: 0.9, y: 0.8, z: 0.7, w: 0.6 };

    context.encoders.clearFrameBuffer(context.engine, first, 0);
    context.encoders.clearFrameBuffer(context.engine, second, 0);
    context.encoders.flushRenderPassWork();

    expect(context.passes[0].desc.colorAttachments[0].clearValue).toEqual({
      r: 0.9,
      g: 0.8,
      b: 0.7,
      a: 0.6,
    });
  });

  test('encodes a clear of an MSAA pass immediately', () => {
    const context = setup();
    context.resources.set(10, { id: 'colorView' });
    context.resources.set(11, { id: 'resolveView' });
    const msaaPass = renderPass({
      framebuffer: { colorAttachments: [{ _textureViewAsRenderTargetResourceUid: 10 }], depthAttachment: null },
      resolveFramebuffer: { colorAttachments: [{ _textureViewAsRenderTargetResourceUid: 11 }] },
      toClearColorBuffer: true,
    });

    context.encoders.clearFrameBuffer(context.engine, msaaPass, 0);

    expect(context.commandEncoder.beginRenderPass).toHaveBeenCalledTimes(1);
    const color = context.passes[0].desc.colorAttachments[0];
    // The standalone clear never resolves into the resolve target (the comment in clearFrameBuffer).
    expect(color).toMatchObject({ view: { id: 'colorView' }, loadOp: 'clear' });
    expect(context.passes[0].end).toHaveBeenCalledTimes(1);
  });

  test('keeps drawing into an open pass with the same attachments and no clears', () => {
    const context = setup();

    context.encoders.createRenderPassEncoder(context.engine, renderPass(), 0);
    context.encoders.createRenderPassEncoder(context.engine, renderPass(), 0);

    expect(context.commandEncoder.beginRenderPass).toHaveBeenCalledTimes(1);
  });

  test('encodes a pending clear into the attachments it was requested for, even if the pass was retargeted', () => {
    const context = setup({ systemDepthFormat: 'depth24plus-stencil8' });
    context.resources.set(10, { id: 'colorA' });
    context.resources.set(20, { format: 'depth24plus-stencil8' });
    context.resources.set(21, { id: 'depthA' });
    context.resources.set(30, { id: 'colorB' });
    const framebufferA = {
      colorAttachments: [{ _textureViewAsRenderTargetResourceUid: 10 }],
      depthAttachment: { _textureResourceUid: 20, _textureViewAsRenderTargetResourceUid: 21 },
    };
    const framebufferB = { colorAttachments: [{ _textureViewAsRenderTargetResourceUid: 30 }], depthAttachment: null };
    let framebuffer: any = framebufferA;
    const clearPass = {
      ...renderPass({ toClearColorBuffer: true, toClearStencilBuffer: true }),
      getFramebuffer: () => framebuffer,
    } as unknown as RenderPass;

    context.encoders.clearFrameBuffer(context.engine, clearPass, 0);
    // E.g. its post-render callback retargets the pass before the clear is encoded.
    framebuffer = framebufferB;
    context.encoders.flushRenderPassWork();

    expect(context.passes).toHaveLength(1);
    expect(context.passes[0].desc.colorAttachments).toEqual([
      expect.objectContaining({ view: { id: 'colorA' }, loadOp: 'clear' }),
    ]);
    expect(context.passes[0].desc.depthStencilAttachment).toMatchObject({
      view: { id: 'depthA' },
      depthLoadOp: 'load',
      stencilLoadOp: 'clear',
      stencilClearValue: 7,
    });
  });

  test('begins a new encoder with its clears for each run of a pass, but keeps it within a run', () => {
    const context = setup();
    const pass = { ...renderPass({ toClearColorBuffer: true }), entities: [{}] } as unknown as RenderPass;
    const run = () => {
      // Every run of a pass begins with clearFrameBuffer (WebGpuFrameRenderer), which clears nothing for a pass with
      // entities: its clears are those of the encoder it begins.
      context.encoders.clearFrameBuffer(context.engine, pass, 0);
      context.encoders.createRenderPassEncoder(context.engine, pass, 0);
      context.encoders.createRenderPassEncoder(context.engine, pass, 0);
    };

    run();
    expect(context.commandEncoder.beginRenderPass).toHaveBeenCalledTimes(1);
    run();
    expect(context.commandEncoder.beginRenderPass).toHaveBeenCalledTimes(2);
    expect(context.passes[0].end).toHaveBeenCalled();
    expect(context.passes[1].desc.colorAttachments[0]).toMatchObject({ view: context.canvasView, loadOp: 'clear' });
  });

  test('does not execute the bundle of a new run of a pass into the encoder of its previous run', () => {
    const context = setup();
    const pass = { ...renderPass({ toClearColorBuffer: true }), entities: [{}] } as unknown as RenderPass;
    let currentRun = 0;
    // The bundle of the run being recorded (owned by the pass) goes into the encoder the owner check lets it into.
    context.renderBundles.finishIntoPass.mockImplementation((encoder: any, owner: unknown) => {
      if (owner === pass) {
        context.log.push(['bundle', currentRun, context.passes.indexOf(encoder)]);
      }
    });

    for (currentRun = 0; currentRun < 2; currentRun++) {
      context.encoders.clearFrameBuffer(context.engine, pass, 0);
      // finishRenderBundleEncoder: the encoder is ensured, then the bundle recorded for this run is executed into it.
      context.encoders.createRenderPassEncoder(context.engine, pass, 0);
    }

    expect(context.commandEncoder.beginRenderPass).toHaveBeenCalledTimes(2);
    expect(context.log.filter(entry => entry[0] === 'bundle')).toEqual([]);
  });
});

describe('WebGpuRenderPassEncoders depth clear deferral', () => {
  test('applies a deferred system depth clear to the next pass attaching the depth texture', () => {
    const context = setup();
    context.encoders.clearFrameBuffer(context.engine, renderPass({ toClearDepthBuffer: true }), 0);

    context.encoders.deferPendingSystemDepthClearForFlush();
    context.encoders.createRenderPassEncoder(context.engine, renderPass(), 0);

    expect(context.passes[0].desc.depthStencilAttachment).toMatchObject({
      depthLoadOp: 'clear',
      depthClearValue: 0.5,
    });
    // The deferred clear is consumed once.
    context.encoders.flushRenderPassWork();
    context.encoders.createRenderPassEncoder(context.engine, renderPass(), 0);
    expect(context.passes[1].desc.depthStencilAttachment.depthLoadOp).toBe('load');
  });
});

describe('WebGpuRenderPassEncoders system depth texture references', () => {
  test('reports the system depth texture referenced by a recorded pass or the pending clear until reset', () => {
    const context = setup();
    expect(context.encoders.isSystemDepthTextureReferenced()).toBe(false);

    // A pending canvas clear attaches it.
    context.encoders.clearFrameBuffer(context.engine, renderPass({ toClearColorBuffer: true }), 0);
    expect(context.encoders.isSystemDepthTextureReferenced()).toBe(true);
    // Encoded, it is a recorded pass.
    context.encoders.flushRenderPassWork();
    expect(context.encoders.isSystemDepthTextureReferenced()).toBe(true);
    context.encoders.resetRecordedSystemDepthTexture();
    expect(context.encoders.isSystemDepthTextureReferenced()).toBe(false);

    // A framebuffer pass without a depth attachment does not attach it.
    context.resources.set(10, { id: 'colorView' });
    context.encoders.createRenderPassEncoder(
      context.engine,
      renderPass({
        framebuffer: { colorAttachments: [{ _textureViewAsRenderTargetResourceUid: 10 }], depthAttachment: null },
      }),
      0
    );
    expect(context.encoders.isSystemDepthTextureReferenced()).toBe(false);
    context.encoders.createRenderPassEncoder(context.engine, renderPass(), 0);
    expect(context.encoders.isSystemDepthTextureReferenced()).toBe(true);
  });
});

describe('WebGpuRenderPassEncoders flush and external rendering', () => {
  test('does not defer a pending color clear', () => {
    const context = setup();
    context.encoders.clearFrameBuffer(context.engine, renderPass({ toClearColorBuffer: true }), 0);

    context.encoders.deferPendingSystemDepthClearForFlush();
    context.encoders.flushRenderPassWork();

    // The color clear is encoded as its own pass instead of being deferred.
    expect(context.commandEncoder.beginRenderPass).toHaveBeenCalledTimes(1);
  });

  test('flushRenderPassWork encodes a pending clear and ends the open pass', () => {
    const context = setup();
    context.encoders.clearFrameBuffer(context.engine, renderPass({ toClearColorBuffer: true }), 0);

    context.encoders.flushRenderPassWork();

    expect(context.commandEncoder.beginRenderPass).toHaveBeenCalledTimes(1);
    expect(context.passes[0].end).toHaveBeenCalledTimes(1);
    expect(context.encoders.getRenderPassEncoder()).toBeUndefined();
  });

  test('returns the color and depth formats for the Effekseer external pass', () => {
    const context = setup();
    context.resources.set(10, { format: 'rgba8unorm' });
    context.resources.set(11, { format: 'rgba16float' });

    expect(context.encoders.getEffekseerRenderPassOptions(context.engine)).toEqual({
      colorFormat: 'bgra8unorm',
      depthFormat: undefined,
    });
    const framebufferPass = renderPass({
      framebuffer: { colorAttachments: [{ _textureResourceUid: 10 }], depthAttachment: null },
    });
    expect(context.encoders.getEffekseerRenderPassOptions(context.engine, framebufferPass)).toEqual({
      colorFormat: 'rgba8unorm',
      depthFormat: undefined,
    });
    const msaaPass = renderPass({
      framebuffer: { colorAttachments: [{ _textureResourceUid: 10 }], depthAttachment: null },
      resolveFramebuffer: { colorAttachments: [{ _textureResourceUid: 11 }] },
    });
    expect(context.encoders.getEffekseerRenderPassOptions(context.engine, msaaPass).colorFormat).toBe('rgba16float');
  });

  test('opens a load-only pass for the external rendering and ends it with the pending bundles', () => {
    const context = setup();
    context.resources.set(10, { id: 'colorView' });
    const framebufferPass = renderPass({
      framebuffer: { colorAttachments: [{ _textureViewAsRenderTargetResourceUid: 10 }], depthAttachment: null },
    });

    const encoder = context.encoders.getOrCreateRenderPassEncoderForEffekseerExternalRendering(
      context.engine,
      framebufferPass,
      0
    );

    expect(encoder).toBe(context.encoders.getRenderPassEncoder());
    expect(context.passes[0].desc.colorAttachments[0]).toMatchObject({ view: { id: 'colorView' }, loadOp: 'load' });
    expect(context.renderBundles.clearRenderBundleEncoder).toHaveBeenCalledTimes(1);

    context.encoders.endRenderPassEncoderForExternalRendering();

    expect(context.renderBundles.executePendingBundles).toHaveBeenCalled();
    expect(context.renderBundles.finishIntoPass).toHaveBeenCalledWith(context.passes[0], undefined, -1, false);
    expect(context.passes[0].end).toHaveBeenCalledTimes(1);
    expect(context.encoders.getRenderPassEncoder()).toBeUndefined();
  });

  test('returns undefined for the external rendering without attachments', () => {
    const context = setup();

    expect(
      context.encoders.getOrCreateRenderPassEncoderForEffekseerExternalRendering(
        context.engine,
        renderPass({ framebuffer: { colorAttachments: [], depthAttachment: null } }),
        0
      )
    ).toBeUndefined();
  });

  test('caches the canvas texture view until the frame is reset', () => {
    const context = setup();

    context.encoders.createRenderPassEncoder(context.engine, renderPass(), 0);
    expect(context.encoders.getRenderPassEncoder()).toBeDefined();
    context.encoders.flushRenderPassWork();
    context.encoders.createRenderPassEncoder(context.engine, renderPass(), 0);
    expect(context.getCurrentTexture).toHaveBeenCalledTimes(1);

    context.encoders.resetContextTextureView();
    context.encoders.flushRenderPassWork();
    context.encoders.createRenderPassEncoder(context.engine, renderPass(), 0);
    expect(context.getCurrentTexture).toHaveBeenCalledTimes(2);
  });
});

describe('WebGpuRenderPassEncoders stencil', () => {
  test('gives a depth buffer with a stencil its stencil ops, clearing the stencil only when asked', () => {
    const context = setup({ systemDepthFormat: 'depth24plus-stencil8' });

    context.encoders.createRenderPassEncoder(context.engine, renderPass({ toClearStencilBuffer: true }), 0);
    context.encoders.createRenderPassEncoder(context.engine, renderPass({ toClearDepthBuffer: true }), 0);

    expect(context.passes[0].desc.depthStencilAttachment).toMatchObject({
      depthLoadOp: 'load',
      stencilLoadOp: 'clear',
      stencilStoreOp: 'store',
      stencilClearValue: 7,
    });
    expect(context.passes[1].desc.depthStencilAttachment).toMatchObject({
      depthLoadOp: 'clear',
      stencilLoadOp: 'load',
      stencilStoreOp: 'store',
    });
    expect(context.passes[1].desc.depthStencilAttachment.stencilClearValue).toBeUndefined();
  });

  test('gives a depth buffer without a stencil no stencil ops (WebGPU forbids them)', () => {
    const context = setup();
    context.encoders.createRenderPassEncoder(context.engine, renderPass({ toClearStencilBuffer: true }), 0);
    const attachment = context.passes[0].desc.depthStencilAttachment;
    expect('stencilLoadOp' in attachment || 'stencilStoreOp' in attachment).toBe(false);
  });

  test('takes the stencil ops from the format of a framebuffer depth attachment', () => {
    const context = setup();
    context.resources.set(10, { id: 'colorView' });
    context.resources.set(20, { format: 'depth32float-stencil8' });
    context.resources.set(21, { id: 'depthStencilView' });
    const framebuffer = {
      colorAttachments: [{ _textureViewAsRenderTargetResourceUid: 10 }],
      depthAttachment: { _textureResourceUid: 20, _textureViewAsRenderTargetResourceUid: 21 },
    };
    context.encoders.createRenderPassEncoder(context.engine, renderPass({ framebuffer }), 0);
    expect(context.passes[0].desc.depthStencilAttachment).toMatchObject({
      view: { id: 'depthStencilView' },
      stencilLoadOp: 'load',
      stencilStoreOp: 'store',
    });
  });

  test('does not clear the stencil of the system depth buffer for an MSAA framebuffer without a depth attachment', () => {
    const context = setup({ systemDepthFormat: 'depth24plus-stencil8' });
    context.resources.set(10, { id: 'colorView' });
    context.resources.set(11, { id: 'resolveView' });
    const msaaPass = (options: { toClearColorBuffer?: boolean; toClearStencilBuffer?: boolean }) =>
      renderPass({
        framebuffer: { colorAttachments: [{ _textureViewAsRenderTargetResourceUid: 10 }], depthAttachment: null },
        resolveFramebuffer: { colorAttachments: [{ _textureViewAsRenderTargetResourceUid: 11 }] },
        ...options,
      });

    // The canvas stencil is not the framebuffer's: a stencil clear alone encodes nothing.
    context.encoders.clearFrameBuffer(context.engine, msaaPass({ toClearStencilBuffer: true }), 0);
    expect(context.commandEncoder.beginRenderPass).not.toHaveBeenCalled();

    context.encoders.clearFrameBuffer(
      context.engine,
      msaaPass({ toClearColorBuffer: true, toClearStencilBuffer: true }),
      0
    );
    expect(context.passes[0].desc.depthStencilAttachment).toBeUndefined();
  });

  test('folds a pending stencil clear into the next pass and does not defer it with the depth clear', () => {
    const context = setup({ systemDepthFormat: 'depth24plus-stencil8' });
    context.encoders.clearFrameBuffer(context.engine, renderPass({ toClearStencilBuffer: true }), 0);
    expect(context.commandEncoder.beginRenderPass).not.toHaveBeenCalled();
    context.encoders.createRenderPassEncoder(context.engine, renderPass(), 0);
    expect(context.passes[0].desc.depthStencilAttachment).toMatchObject({
      stencilLoadOp: 'clear',
      stencilClearValue: 7,
    });

    // A depth and stencil clear with nothing drawn after it is encoded on its own at the flush.
    const other = setup({ systemDepthFormat: 'depth24plus-stencil8' });
    other.encoders.clearFrameBuffer(
      other.engine,
      renderPass({ toClearDepthBuffer: true, toClearStencilBuffer: true }),
      0
    );
    other.encoders.deferPendingSystemDepthClearForFlush();
    other.encoders.flushRenderPassWork();
    expect(other.passes[0].desc.depthStencilAttachment).toMatchObject({
      depthLoadOp: 'clear',
      stencilLoadOp: 'clear',
    });
  });

  test('defers a depth and stencil clear of a canvas without a stencil like a depth clear', () => {
    const context = setup();
    context.encoders.clearFrameBuffer(
      context.engine,
      renderPass({ toClearDepthBuffer: true, toClearStencilBuffer: true }),
      0
    );
    context.encoders.deferPendingSystemDepthClearForFlush();
    context.encoders.flushRenderPassWork();
    expect(context.commandEncoder.beginRenderPass).not.toHaveBeenCalled();

    context.encoders.createRenderPassEncoder(context.engine, renderPass(), 0);
    expect(context.passes[0].desc.depthStencilAttachment).toMatchObject({ depthLoadOp: 'clear', depthClearValue: 0.5 });

    // A stencil clear alone has nothing to clear there.
    const other = setup();
    other.encoders.clearFrameBuffer(other.engine, renderPass({ toClearStencilBuffer: true }), 0);
    other.encoders.flushRenderPassWork();
    expect(other.commandEncoder.beginRenderPass).not.toHaveBeenCalled();
  });

  test('sets the stencil reference of each pass, executing the bundles batched for the previous one first', () => {
    const context = setup({ systemDepthFormat: 'depth24plus-stencil8' });

    // A new encoder starts with the reference 0.
    context.encoders.createRenderPassEncoder(context.engine, renderPass(), 0);
    expect(context.log).toEqual([]);
    // A pass merged into the open encoder with another reference.
    context.encoders.createRenderPassEncoder(context.engine, renderPass({ stencilReference: 1 }), 0);
    context.encoders.createRenderPassEncoder(context.engine, renderPass({ stencilReference: 1 }), 0);
    expect(context.log).toEqual([['executePendingBundles'], ['setStencilReference', 1]]);
    expect(context.commandEncoder.beginRenderPass).toHaveBeenCalledTimes(1);

    // A new encoder for a pass with a reference sets it once it has begun.
    context.log.length = 0;
    context.encoders.createRenderPassEncoder(
      context.engine,
      renderPass({ toClearColorBuffer: true, stencilReference: 3 }),
      0
    );
    expect(context.commandEncoder.beginRenderPass).toHaveBeenCalledTimes(2);
    expect(context.passes[1].setStencilReference).toHaveBeenCalledWith(3);
    expect(context.passes[0].setStencilReference).toHaveBeenCalledTimes(1);
  });

  test('begins a new encoder for a pass retargeted to another framebuffer, leaving the previous target alone', () => {
    const context = setup();
    const framebufferWith = (colorUid: number, depthUid: number) => {
      context.resources.set(colorUid, { id: `color${colorUid}` });
      context.resources.set(depthUid, { format: 'depth24plus-stencil8' });
      context.resources.set(depthUid + 1, { id: `depth${depthUid}` });
      return {
        colorAttachments: [{ _textureViewAsRenderTargetResourceUid: colorUid }],
        depthAttachment: { _textureResourceUid: depthUid, _textureViewAsRenderTargetResourceUid: depthUid + 1 },
      };
    };
    const first = framebufferWith(10, 20);
    const second = framebufferWith(30, 40);
    let framebuffer = first;
    let stencilReference = 1;
    const pass = { ...renderPass(), getFramebuffer: () => framebuffer } as unknown as RenderPass;
    Object.defineProperty(pass, 'stencilReference', { get: () => stencilReference });

    context.encoders.createRenderPassEncoder(context.engine, pass, 0);
    // Still the same target: the open encoder is kept.
    context.encoders.createRenderPassEncoder(context.engine, pass, 0);
    expect(context.commandEncoder.beginRenderPass).toHaveBeenCalledTimes(1);

    framebuffer = second;
    stencilReference = 2;
    context.encoders.createRenderPassEncoder(context.engine, pass, 0);
    expect(context.commandEncoder.beginRenderPass).toHaveBeenCalledTimes(2);
    expect(context.passes[0].end).toHaveBeenCalled();
    expect(context.passes[0].setStencilReference).not.toHaveBeenCalledWith(2);
    expect(context.passes[1].desc.colorAttachments[0].view).toEqual({ id: 'color30' });
    expect(context.passes[1].setStencilReference).toHaveBeenCalledWith(2);
  });
});
