import { describe, expect, test } from 'vitest';
import { Blend } from './index';

describe('definitions barrel', () => {
  test('exports Blend, which material.renderState.blendColor / blendAlpha take', () => {
    expect(Blend.SrcAlpha.webgpu).toBe('src-alpha');
    expect(Blend.OneMinusSrcAlpha.webgpu).toBe('one-minus-src-alpha');
    expect(Blend.EquationFuncAdd.webgpu).toBe('add');
  });
});
