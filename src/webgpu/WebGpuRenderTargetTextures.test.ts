import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { WebGpuRenderTargetTextures } from './WebGpuRenderTargetTextures';

/** Creates the module over a fake device that records the texture descriptors. */
function setup() {
  const device = { createTexture: vi.fn((desc: any) => ({ id: 'texture', desc })) };
  const wrapper = { gpuDevice: device };
  const registerResource = vi.fn(() => 10);
  const renderTargets = new WebGpuRenderTargetTextures({
    getDeviceWrapper: () => wrapper as any,
    registerResource,
  });
  return { renderTargets, device, registerResource };
}

const format = { webgpu: 'rgba8unorm' } as any;

beforeEach(() => {
  vi.stubGlobal('GPUTextureUsage', { TEXTURE_BINDING: 1, COPY_SRC: 8, COPY_DST: 2, RENDER_ATTACHMENT: 4 });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('WebGpuRenderTargetTextures', () => {
  test('creates a render target texture and remembers it', () => {
    const context = setup();

    const handle = context.renderTargets.createRenderTargetTexture({
      width: 4,
      height: 2,
      mipLevelCount: 2,
      format,
    });

    expect(handle).toBe(10);
    expect(context.device.createTexture).toHaveBeenCalledWith({
      size: [4, 2, 1],
      format: 'rgba8unorm',
      mipLevelCount: 2,
      usage: 1 | 8 | 2 | 4,
    });
    expect(context.renderTargets.isRenderTarget(context.device.createTexture.mock.results[0].value)).toBe(true);
    expect(context.registerResource).toHaveBeenCalledTimes(1);
  });

  test('creates a render target texture array with a single mip level', () => {
    const context = setup();

    context.renderTargets.createRenderTargetTextureArray({
      width: 4,
      height: 2,
      internalFormat: format,
      arrayLength: 3,
    });

    expect(context.device.createTexture).toHaveBeenCalledWith({
      dimension: '2d',
      size: [4, 2, 3],
      format: 'rgba8unorm',
      mipLevelCount: 1,
      usage: 1 | 8 | 2 | 4,
    });
    expect(context.renderTargets.isRenderTarget(context.device.createTexture.mock.results[0].value)).toBe(true);
  });

  test('creates a render target cube texture', () => {
    const context = setup();

    context.renderTargets.createRenderTargetTextureCube({
      width: 4,
      height: 2,
      mipLevelCount: 2,
      format,
    });

    expect(context.device.createTexture).toHaveBeenCalledWith({
      dimension: '2d',
      size: [4, 2, 6],
      format: 'rgba8unorm',
      mipLevelCount: 2,
      usage: 1 | 8 | 2 | 4,
    });
  });

  test('reports unknown textures as not being render targets', () => {
    const context = setup();

    expect(context.renderTargets.isRenderTarget({ id: 'other' } as any)).toBe(false);
  });
});
