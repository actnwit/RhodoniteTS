import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { Logger } from '../../foundation/misc/Logger';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import { WebGpuFrame } from './WebGpuFrame';

/** Creates the module over a fake device, render pass encoders and GPU culling. */
function setup({ canvasSize = { width: 100, height: 50 } } = {}) {
  let nextEncoder = 1;
  const submit = vi.fn();
  const device = {
    createCommandEncoder: vi.fn(() => ({
      id: `encoder#${nextEncoder++}`,
      finish: vi.fn(() => `commands#${nextEncoder}`),
    })),
    queue: { submit },
    createTexture: vi.fn((desc: any) => ({
      id: 'depthTexture',
      desc,
      destroy: vi.fn(),
      createView: () => ({ id: 'depthView' }),
    })),
  };
  const wrapper = {
    gpuDevice: device,
    canvas: { ...canvasSize },
    systemDepthFormat: 'depth32float',
  } as unknown as WebGpuDeviceWrapper;
  const encoders = {
    deferPendingSystemDepthClearForFlush: vi.fn(),
    flushRenderPassWork: vi.fn(),
    resetDeferredSystemDepthClear: vi.fn(),
    resetContextTextureView: vi.fn(),
    isSystemDepthTextureReferenced: vi.fn(() => false),
    resetRecordedSystemDepthTexture: vi.fn(),
  };
  const storageBuffers = {
    getStorageBuffer: () => 'storageBuffer',
    getStorageBlendShapeBuffer: () => 'blendShapeBuffer',
    getUniformMorphOffsetsBuffer: () => 'morphOffsetsBuffer',
    getUniformMorphWeightsBuffer: () => 'morphWeightsBuffer',
  };
  const gpuCulling = { encode: vi.fn(() => 'cullingCommands'), afterSubmit: vi.fn(() => false) };
  const markGpuCullingResetPending = vi.fn();
  const clearRenderBundleCache = vi.fn();
  const frame = new WebGpuFrame({
    getRenderPassEncoders: () => encoders as any,
    getGpuCulling: () => gpuCulling as any,
    getStorageBuffers: () => storageBuffers as any,
    markGpuCullingResetPending,
    clearRenderBundleCache,
  });
  return {
    frame,
    device,
    wrapper,
    submit,
    encoders,
    gpuCulling,
    markGpuCullingResetPending,
    clearRenderBundleCache,
  };
}

beforeEach(() => {
  vi.stubGlobal('GPUTextureUsage', { RENDER_ATTACHMENT: 1 });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('WebGpuFrame device setup', () => {
  test('addDeviceWrapper stores the device and opens the frame command encoder', () => {
    const context = setup();

    context.frame.addDeviceWrapper(context.wrapper);

    expect(context.frame.getDeviceWrapper()).toBe(context.wrapper);
    expect(context.device.createCommandEncoder).toHaveBeenCalledTimes(1);
    expect(context.frame.getCommandEncoder()).toEqual(expect.objectContaining({ id: 'encoder#1' }));
  });

  test('creates the GPU timer on first use and reuses it', () => {
    const context = setup();
    context.frame.addDeviceWrapper(context.wrapper);

    expect(context.frame.getGpuTimer()).toBeUndefined();
    const timer = context.frame.getOrCreateGpuTimer();
    expect(context.frame.getOrCreateGpuTimer()).toBe(timer);
    expect(context.frame.getGpuTimer()).toBe(timer);
  });
});

describe('WebGpuFrame.recreateSystemDepthTexture', () => {
  test('recreates the depth texture with the canvas size', () => {
    const context = setup();
    context.frame.addDeviceWrapper(context.wrapper);

    context.frame.recreateSystemDepthTexture();

    expect(context.device.createTexture).toHaveBeenCalledWith({
      size: [100, 50],
      format: 'depth32float',
      usage: 1,
    });
    expect(context.frame.getSystemDepthTexture()).toBe(context.device.createTexture.mock.results[0].value);
    expect(context.frame.getSystemDepthTextureView()).toEqual({ id: 'depthView' });
    expect(context.encoders.resetDeferredSystemDepthClear).toHaveBeenCalledTimes(1);
  });

  test('destroys a replaced depth texture at once, or after the next submission while recorded commands attach it', () => {
    const context = setup({ canvasSize: { width: 0, height: 0 } });
    const warn = vi.spyOn(Logger.default, 'warn').mockImplementation(() => {});
    context.frame.addDeviceWrapper(context.wrapper);

    context.frame.recreateSystemDepthTexture();

    expect(warn).toHaveBeenCalled();
    expect(context.device.createTexture).not.toHaveBeenCalled();

    const sized = setup();
    sized.frame.addDeviceWrapper(sized.wrapper);
    sized.frame.recreateSystemDepthTexture();
    // Nothing recorded attaches it: repeated resizes without rendering keep no texture.
    const unreferenced = sized.device.createTexture.mock.results[0].value;
    sized.frame.recreateSystemDepthTexture();
    expect(unreferenced.destroy).toHaveBeenCalledTimes(1);

    // Commands recorded before the replacement (e.g. a deferred clear) attach it.
    sized.encoders.isSystemDepthTextureReferenced.mockReturnValueOnce(true);
    const texture = sized.device.createTexture.mock.results[1].value;
    sized.frame.recreateSystemDepthTexture();
    expect(texture.destroy).not.toHaveBeenCalled();
    sized.frame.flush();
    expect(sized.submit).toHaveBeenCalledTimes(1);
    expect(texture.destroy).toHaveBeenCalledTimes(1);
    sized.frame.flush();
    expect(texture.destroy).toHaveBeenCalledTimes(1);
  });
});

describe('WebGpuFrame.flush', () => {
  test('flushes the render passes and submits the culling and render commands', () => {
    const context = setup();
    context.frame.addDeviceWrapper(context.wrapper);

    context.frame.flush();

    expect(context.encoders.deferPendingSystemDepthClearForFlush).toHaveBeenCalledTimes(1);
    expect(context.encoders.flushRenderPassWork).toHaveBeenCalledTimes(1);
    expect(context.gpuCulling.encode).toHaveBeenCalledWith('storageBuffer', undefined, {
      blendShapeData: 'blendShapeBuffer',
      morphOffsets: 'morphOffsetsBuffer',
      morphWeights: 'morphWeightsBuffer',
    });
    expect(context.encoders.resetContextTextureView).toHaveBeenCalledTimes(1);
    // The bundles are kept when the GPU culling did not replace its buffers.
    expect(context.clearRenderBundleCache).not.toHaveBeenCalled();
    expect(context.markGpuCullingResetPending).not.toHaveBeenCalled();
  });

  test('submits the culling commands before the render commands and resets the encoder', () => {
    const context = setup();
    context.frame.addDeviceWrapper(context.wrapper);
    const firstEncoder = context.frame.getCommandEncoder() as any;

    context.frame.flush();

    expect(firstEncoder.finish).toHaveBeenCalledTimes(1);
    expect(context.submit).toHaveBeenCalledTimes(1);
    // The culling commands are the first argument, the render commands the second.
    expect(context.submit.mock.calls[0][0]).toHaveLength(2);
    expect(context.submit.mock.calls[0][0][0]).toBe('cullingCommands');
    expect(context.submit.mock.calls[0][0][1]).toBe(firstEncoder.finish.mock.results[0].value);
    expect(context.frame.getCommandEncoder()).not.toBe(firstEncoder);
  });

  test('resolves the GPU timer before submitting when a frame is measured', () => {
    const context = setup();
    context.frame.addDeviceWrapper(context.wrapper);
    const timer = context.frame.getOrCreateGpuTimer();
    const encodeResolve = vi.spyOn(timer, 'encodeResolve').mockImplementation(() => {});
    const afterSubmit = vi.spyOn(timer, 'afterSubmit').mockImplementation(() => false);
    const commandEncoder = context.frame.getCommandEncoder();

    context.frame.flush();

    expect(context.gpuCulling.encode).toHaveBeenCalledWith(
      'storageBuffer',
      timer,
      expect.objectContaining({ blendShapeData: 'blendShapeBuffer' })
    );
    expect(encodeResolve).toHaveBeenCalledWith(commandEncoder);
    expect(afterSubmit).toHaveBeenCalledTimes(1);
  });

  test('drops the cached bundles when the GPU culling replaced its buffers', () => {
    const context = setup();
    context.gpuCulling.afterSubmit.mockReturnValue(true);
    context.frame.addDeviceWrapper(context.wrapper);

    context.frame.flush();

    expect(context.clearRenderBundleCache).toHaveBeenCalledTimes(1);
    expect(context.markGpuCullingResetPending).toHaveBeenCalledTimes(1);
  });
});
