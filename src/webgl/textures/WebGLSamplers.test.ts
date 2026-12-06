import { describe, expect, test, vi } from 'vitest';
import { TextureParameter } from '../../foundation/definitions/TextureParameter';
import { WebGLSamplers } from './WebGLSamplers';

/** Creates the module over a fake context and registers every sampler with an increasing handle. */
function setup({ anisotropyExtension = undefined as any } = {}) {
  const gl = {
    createSampler: vi.fn(() => ({ id: 'sampler' })),
    samplerParameteri: vi.fn(),
    TEXTURE_MIN_FILTER: 0x2801,
    TEXTURE_MAG_FILTER: 0x2800,
    TEXTURE_WRAP_S: 0x2802,
    TEXTURE_WRAP_T: 0x2803,
    TEXTURE_WRAP_R: 0x8072,
    TEXTURE_COMPARE_MODE: 0x884c,
    TEXTURE_COMPARE_FUNC: 0x884d,
    COMPARE_REF_TO_TEXTURE: 0x884e,
    LESS: 0x0201,
    LINEAR: 0x2601,
    NEAREST: 0x2600,
    CLAMP_TO_EDGE: 0x812f,
    REPEAT: 0x2901,
    LINEAR_MIPMAP_LINEAR: 0x2703,
    NEAREST_MIPMAP_NEAREST: 0x2700,
  };
  const glw = { getRawContextAsWebGL2: () => gl, webgl2ExtTFA: anisotropyExtension };
  let nextHandle = 10;
  const registerResource = vi.fn(() => nextHandle++);
  const samplers = new WebGLSamplers({ getContextWrapper: () => glw as any, registerResource });
  return { samplers, gl, glw, registerResource };
}

describe('WebGLSamplers.createTextureSampler', () => {
  test('creates and configures a sampler', () => {
    const context = setup();

    const handle = context.samplers.createTextureSampler({
      magFilter: TextureParameter.Nearest,
      minFilter: TextureParameter.Linear,
      wrapS: TextureParameter.Repeat,
      wrapT: TextureParameter.ClampToEdge,
      wrapR: TextureParameter.ClampToEdge,
      anisotropy: false,
      shadowCompareMode: false,
    });

    expect(handle).toBe(10);
    expect(context.gl.createSampler).toHaveBeenCalledTimes(1);
    expect(context.gl.samplerParameteri).toHaveBeenCalledWith(
      { id: 'sampler' },
      context.gl.TEXTURE_MIN_FILTER,
      TextureParameter.Linear.index
    );
    expect(context.gl.samplerParameteri).toHaveBeenCalledWith(
      { id: 'sampler' },
      context.gl.TEXTURE_MAG_FILTER,
      TextureParameter.Nearest.index
    );
    expect(context.gl.samplerParameteri).toHaveBeenCalledWith(
      { id: 'sampler' },
      context.gl.TEXTURE_WRAP_S,
      TextureParameter.Repeat.index
    );
    expect(context.gl.samplerParameteri).toHaveBeenCalledWith(
      { id: 'sampler' },
      context.gl.TEXTURE_WRAP_R,
      TextureParameter.ClampToEdge.index
    );
    expect(context.gl.samplerParameteri).not.toHaveBeenCalledWith(
      { id: 'sampler' },
      context.gl.TEXTURE_COMPARE_MODE,
      expect.anything()
    );
  });

  test('enables the shadow comparison and the anisotropy', () => {
    const context = setup({ anisotropyExtension: { TEXTURE_MAX_ANISOTROPY_EXT: 0x84fe } });

    context.samplers.createTextureSampler({
      magFilter: TextureParameter.Linear,
      minFilter: TextureParameter.Linear,
      wrapS: TextureParameter.ClampToEdge,
      wrapT: TextureParameter.ClampToEdge,
      wrapR: TextureParameter.ClampToEdge,
      anisotropy: true,
      shadowCompareMode: true,
    });

    expect(context.gl.samplerParameteri).toHaveBeenCalledWith(
      { id: 'sampler' },
      context.gl.TEXTURE_COMPARE_MODE,
      context.gl.COMPARE_REF_TO_TEXTURE
    );
    expect(context.gl.samplerParameteri).toHaveBeenCalledWith(
      { id: 'sampler' },
      context.gl.TEXTURE_COMPARE_FUNC,
      context.gl.LESS
    );
    expect(context.gl.samplerParameteri).toHaveBeenCalledWith({ id: 'sampler' }, 0x84fe, 4);
  });
});

describe('WebGLSamplers shared samplers', () => {
  test('creates each shared sampler once and returns the same handle', () => {
    const context = setup();

    const first = context.samplers.createOrGetTextureSamplerClampToEdgeLinear();
    const second = context.samplers.createOrGetTextureSamplerClampToEdgeLinear();

    expect(first).toBe(second);
    expect(context.gl.createSampler).toHaveBeenCalledTimes(1);
  });

  test('keeps one handle per shared sampler kind', () => {
    const context = setup();

    const handles = [
      context.samplers.createOrGetTextureSamplerClampToEdgeLinear(),
      context.samplers.createOrGetTextureSamplerRepeatNearest(),
      context.samplers.createOrGetTextureSamplerRepeatTriLinear(),
      context.samplers.createOrGetTextureSamplerShadow(),
    ];

    expect(new Set(handles).size).toBe(4);
    expect(context.gl.createSampler).toHaveBeenCalledTimes(4);
  });

  test('configures the repeat-tri-linear sampler with mipmapped filtering', () => {
    const context = setup();

    context.samplers.createOrGetTextureSamplerRepeatTriLinear();

    expect(context.gl.samplerParameteri).toHaveBeenCalledWith(
      { id: 'sampler' },
      context.gl.TEXTURE_MIN_FILTER,
      context.gl.LINEAR_MIPMAP_LINEAR
    );
    expect(context.gl.samplerParameteri).toHaveBeenCalledWith(
      { id: 'sampler' },
      context.gl.TEXTURE_WRAP_S,
      context.gl.REPEAT
    );
  });
});
