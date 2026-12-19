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

  test('matches the context after the stereo blit protocol (forget the unit, raw bind, record the source)', () => {
    const context = setup();
    const materialTexture = { id: 'material' } as any;
    const materialSampler = { id: 'sampler' } as any;
    const source = { id: 'source' } as any;
    context.state.bindTexture2D(15, materialTexture);
    context.state.bindTextureSampler(15, materialSampler);
    context.state.bindTexture2D(3, materialTexture);

    // WebGLResourceRepository.blitToTexture2dFromTexture2dArrayFake
    context.state.unbindTexture2DArray(15);
    context.state.bindTextureSampler(15, null as any);
    context.gl.activeTexture(context.gl.TEXTURE0 + 15); // WebGLStereoUtil.blitFake on the raw context
    context.gl.bindTexture(context.gl.TEXTURE_2D_ARRAY, source);
    context.state.bindTexture2DArray(15, source);

    expect(context.gl.bindSampler).toHaveBeenLastCalledWith(15, null);
    context.gl.activeTexture.mockClear();
    context.gl.bindTexture.mockClear();
    // The material's texture is bound again on unit 15, and unit 3 is activated (the active unit was 15).
    context.state.bindTexture2D(15, materialTexture);
    context.state.bindTexture2D(3, { id: 'other' } as any);
    expect(context.gl.bindTexture.mock.calls).toEqual([
      [context.gl.TEXTURE_2D, materialTexture],
      [context.gl.TEXTURE_2D, { id: 'other' }],
    ]);
    expect(context.gl.activeTexture.mock.calls).toEqual([[context.gl.TEXTURE0 + 3]]);
  });

  test('the cleanup unbinds the source the stereo blit recorded', () => {
    const context = setup();
    const source = { id: 'source' } as any;
    context.state.unbindTexture2DArray(15);
    context.state.bindTexture2DArray(15, source);
    context.gl.bindTexture.mockClear();
    context.state.unbindTextures();
    expect(context.gl.bindTexture.mock.calls).toEqual([[context.gl.TEXTURE_2D_ARRAY, null]]);
  });
});
