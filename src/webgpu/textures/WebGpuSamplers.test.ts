import { describe, expect, test, vi } from 'vitest';
import { TextureParameter } from '../../foundation/definitions/TextureParameter';
import { WebGpuSamplers } from './WebGpuSamplers';

/** Creates the module over a fake device that records the sampler descriptors. */
function setup() {
  const device = { createSampler: vi.fn((desc: any) => ({ id: 'sampler', desc })) };
  const wrapper = { gpuDevice: device };
  const registerResource = vi.fn(() => 10);
  const samplers = new WebGpuSamplers({ getDeviceWrapper: () => wrapper as any, registerResource });
  return { samplers, device, registerResource };
}

describe('WebGpuSamplers.createTextureSampler', () => {
  test('creates and registers the sampler with the WebGPU descriptors', () => {
    const context = setup();

    const handle = context.samplers.createTextureSampler({
      magFilter: TextureParameter.Linear,
      minFilter: TextureParameter.Linear,
      wrapS: TextureParameter.Repeat,
      wrapT: TextureParameter.ClampToEdge,
      wrapR: TextureParameter.ClampToEdge,
      anisotropy: false,
    });

    expect(handle).toBe(10);
    expect(context.device.createSampler).toHaveBeenCalledTimes(1);
    expect(context.device.createSampler.mock.calls[0][0]).toMatchObject({
      magFilter: 'linear',
      minFilter: 'linear',
      mipmapFilter: 'nearest',
      addressModeU: 'repeat',
      addressModeV: 'clamp-to-edge',
      addressModeW: 'clamp-to-edge',
      maxAnisotropy: 1,
    });
    expect(context.registerResource).toHaveBeenCalledTimes(1);
  });

  test('uses a linear mipmap filter for the mipmapped min filters', () => {
    const context = setup();

    context.samplers.createTextureSampler({
      magFilter: TextureParameter.Linear,
      minFilter: TextureParameter.LinearMipmapLinear,
      wrapS: TextureParameter.Repeat,
      wrapT: TextureParameter.Repeat,
      wrapR: TextureParameter.Repeat,
      anisotropy: false,
    });

    expect(context.device.createSampler.mock.calls[0][0].mipmapFilter).toBe('linear');
  });

  test('enables the anisotropic filtering when requested', () => {
    const context = setup();

    context.samplers.createTextureSampler({
      magFilter: TextureParameter.Linear,
      minFilter: TextureParameter.LinearMipmapLinear,
      wrapS: TextureParameter.Repeat,
      wrapT: TextureParameter.Repeat,
      wrapR: TextureParameter.Repeat,
      anisotropy: true,
    });

    expect(context.device.createSampler.mock.calls[0][0].maxAnisotropy).toBe(4);
  });

  test('disables the anisotropic filtering for the nearest filters', () => {
    const context = setup();

    context.samplers.createTextureSampler({
      magFilter: TextureParameter.Nearest,
      minFilter: TextureParameter.Linear,
      wrapS: TextureParameter.Repeat,
      wrapT: TextureParameter.Repeat,
      wrapR: TextureParameter.Repeat,
      anisotropy: true,
    });

    expect(context.device.createSampler.mock.calls[0][0].maxAnisotropy).toBe(1);
  });
});
