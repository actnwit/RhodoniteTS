import { describe, expect, test, vi } from 'vitest';
import { WebGLTextureUnitState } from './WebGLTextureUnitState';

/** Creates the state over a fake context that records the binding calls. */
function setup() {
  const gl = {
    TEXTURE0: 0x84c0,
    TEXTURE_2D: 0x0de1,
    TEXTURE_2D_ARRAY: 0x8c1a,
    TEXTURE_CUBE_MAP: 0x8513,
    activeTexture: vi.fn(),
    bindTexture: vi.fn(),
    bindSampler: vi.fn(),
  };
  const state = new WebGLTextureUnitState({ getContext: () => gl as any });
  return { state, gl };
}

describe('WebGLTextureUnitState', () => {
  test('binds a 2D texture and skips the redundant bindings', () => {
    const context = setup();
    const textureA = { id: 'A' } as any;
    const textureB = { id: 'B' } as any;

    context.state.bindTexture2D(0, textureA);
    context.state.bindTexture2D(0, textureA);
    context.state.bindTexture2D(1, textureA);
    context.state.bindTexture2D(0, textureB);

    expect(context.gl.activeTexture.mock.calls).toEqual([
      [context.gl.TEXTURE0 + 0],
      [context.gl.TEXTURE0 + 1],
      [context.gl.TEXTURE0 + 0],
    ]);
    expect(context.gl.bindTexture.mock.calls).toEqual([
      [context.gl.TEXTURE_2D, textureA],
      [context.gl.TEXTURE_2D, textureA],
      [context.gl.TEXTURE_2D, textureB],
    ]);
  });

  test('binds the array and cube textures with their targets', () => {
    const context = setup();
    const texture = { id: 'texture' } as any;

    context.state.bindTexture2DArray(0, texture);
    context.state.bindTextureCube(1, texture);

    expect(context.gl.bindTexture.mock.calls).toEqual([
      [context.gl.TEXTURE_2D_ARRAY, texture],
      [context.gl.TEXTURE_CUBE_MAP, texture],
    ]);
  });

  test('binds a sampler and skips the redundant bindings', () => {
    const context = setup();
    const sampler = { id: 'sampler' } as any;

    context.state.bindTextureSampler(0, sampler);
    context.state.bindTextureSampler(0, sampler);

    expect(context.gl.bindSampler.mock.calls).toEqual([[0, sampler]]);
  });

  test('unbinds the individual textures', () => {
    const context = setup();
    const texture = { id: 'texture' } as any;

    context.state.bindTexture2D(0, texture);
    context.state.unbindTexture2D(0);

    expect(context.gl.bindTexture.mock.calls.at(-1)).toEqual([context.gl.TEXTURE_2D, null]);
  });

  test('unbinds every bound texture when unbinding all', () => {
    const context = setup();
    const texture = { id: 'texture' } as any;
    context.state.bindTexture2D(0, texture);
    context.state.bindTexture2DArray(1, texture);
    context.state.bindTextureCube(2, texture);
    context.gl.bindTexture.mockClear();
    context.gl.activeTexture.mockClear();

    context.state.unbindTextures();

    // The unit is switched to 15 once, then each texture kind is unbound.
    expect(context.gl.activeTexture.mock.calls).toEqual([[context.gl.TEXTURE0 + 15]]);
    expect(context.gl.bindTexture.mock.calls).toEqual([
      [context.gl.TEXTURE_2D, null],
      [context.gl.TEXTURE_2D_ARRAY, null],
      [context.gl.TEXTURE_CUBE_MAP, null],
    ]);

    // The entries are gone, so a second call does nothing.
    context.gl.bindTexture.mockClear();
    context.state.unbindTextures();
    expect(context.gl.bindTexture).not.toHaveBeenCalled();
  });
});
