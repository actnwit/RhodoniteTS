import { describe, expect, test } from 'vitest';
import { mipmapShaderWgsl } from './WebGpuMipmapShaders';

describe('WebGpuMipmapShaders', () => {
  test('declares the mipmap blit pass', () => {
    expect(mipmapShaderWgsl).toContain('fn vertexMain(');
    expect(mipmapShaderWgsl).toContain('fn fragmentMain(');
    expect(mipmapShaderWgsl).toContain('return textureSample(img, imgSampler, texCoord);');
  });
});
