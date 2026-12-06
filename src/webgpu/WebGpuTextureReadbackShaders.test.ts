import { describe, expect, test } from 'vitest';
import { COPY_REGION_SHADER } from './WebGpuTextureReadbackShaders';

describe('WebGpuTextureReadbackShaders', () => {
  test('declares the copy pass', () => {
    expect(COPY_REGION_SHADER).toContain('fn vertexMain(');
    expect(COPY_REGION_SHADER).toContain('fn fragmentMain(');
    expect(COPY_REGION_SHADER).toContain('return textureLoad(inputTexture, texel, 0);');
  });

  test('zeroes the texels outside the texture', () => {
    expect(COPY_REGION_SHADER).toContain('if (any(texel < vec2i(0)) || any(texel >= size)) {');
    expect(COPY_REGION_SHADER).toContain('return vec4f(0.0);');
  });
});
