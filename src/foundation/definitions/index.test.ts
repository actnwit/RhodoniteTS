import { describe, expect, expectTypeOf, test } from 'vitest';
import { Blend, type BlendEnum } from './index';

describe('definitions barrel', () => {
  test('exports Blend, which material.renderState.blendColor / blendAlpha take', () => {
    expect(Blend.SrcAlpha.webgpu).toBe('src-alpha');
    expect(Blend.OneMinusSrcAlpha.webgpu).toBe('one-minus-src-alpha');
    expect(Blend.EquationFuncAdd.webgpu).toBe('add');
  });

  test('Blend.from returns undefined for a WebGL enum without a Rhodonite value', () => {
    expectTypeOf(Blend.from).returns.toEqualTypeOf<BlendEnum | undefined>();
    expect(Blend.from(0x0302)).toBe(Blend.SrcAlpha);
    expect(Blend.from(0x8006)).toBe(Blend.EquationFuncAdd);
    expect(Blend.from(0x0306)).toBeUndefined(); // DST_COLOR
  });
});
