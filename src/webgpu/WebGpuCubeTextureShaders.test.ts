import { describe, expect, test } from 'vitest';
import { cubeTextureReadWgsl } from './WebGpuCubeTextureShaders';

describe('WebGpuCubeTextureShaders', () => {
  test('declares the fullscreen vertex pass and the cube texture sampling', () => {
    expect(cubeTextureReadWgsl).toContain('fn vertexMain(');
    expect(cubeTextureReadWgsl).toContain('texture_cube<f32>');
    expect(cubeTextureReadWgsl).toContain('textureSample(cubemapTexture, cubemapSampler, dir)');
  });

  test('applies the HDR tone mapping only when the uniform asks for it', () => {
    expect(cubeTextureReadWgsl).toContain('fn fragmentMain(');
    expect(cubeTextureReadWgsl).toContain('if (uniforms.isHdr != 0) {');
    expect(cubeTextureReadWgsl).toContain('color = color / (1.0 + color);');
  });
});
