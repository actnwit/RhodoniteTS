import { describe, expect, test } from 'vitest';
import { applyWgslSamplerAssignment } from './WgslSamplerBindings';

describe('applyWgslSamplerAssignment', () => {
  test('makes each sampler name refer to its binding and declares the bindings', () => {
    const code = [
      '@group(1) @binding(1) var baseColorTexture: texture_2d<f32>;',
      '@group(1) @binding(2) var normalTexture: texture_2d<f32>;',
      'fn sampleBoth(uv: vec2f) -> vec4f {',
      '  let base = textureSample(baseColorTexture, baseColorSampler, uv);',
      '  let normal = textureSample(normalTexture, normalSampler, uv);',
      '  let other = baseColorSamplerScale + normalSampler2;',
      '  return base + normal;',
      '}',
    ].join('\n');
    const result = applyWgslSamplerAssignment(code, {
      bindings: new Map([
        ['baseColorTexture', 0],
        ['normalTexture', 1],
      ]),
      count: 2,
      key: '0,1,',
    });
    expect(result).toBe(
      [
        '@group(1) @binding(1) var baseColorTexture: texture_2d<f32>;',
        '@group(1) @binding(2) var normalTexture: texture_2d<f32>;',
        'fn sampleBoth(uv: vec2f) -> vec4f {',
        '  let base = textureSample(baseColorTexture, rnMaterialSampler0, uv);',
        '  let normal = textureSample(normalTexture, rnMaterialSampler1, uv);',
        // Identifiers that only start with a sampler name are kept.
        '  let other = baseColorSamplerScale + normalSampler2;',
        '  return base + normal;',
        '}',
        '@group(2) @binding(0) var rnMaterialSampler0: sampler;',
        '@group(2) @binding(1) var rnMaterialSampler1: sampler;',
        '',
      ].join('\n')
    );
  });

  test('makes textures that share a binding use the same sampler', () => {
    const code =
      'textureSample(occlusionTexture, occlusionSampler, uv) * textureSample(emissiveTexture, emissiveSampler, uv)';
    const result = applyWgslSamplerAssignment(code, {
      bindings: new Map([
        ['occlusionTexture', 0],
        ['emissiveTexture', 0],
      ]),
      count: 1,
      key: '0,0,',
    });
    expect(result).toBe(
      'textureSample(occlusionTexture, rnMaterialSampler0, uv) * textureSample(emissiveTexture, rnMaterialSampler0, uv)\n@group(2) @binding(0) var rnMaterialSampler0: sampler;\n'
    );
  });

  test('names the sampler of a texture parameter not ending with Texture like its texture accessor', () => {
    const result = applyWgslSamplerAssignment('textureSample(matCapTexture, matCapSampler, uv)', {
      bindings: new Map([['matCap', 0]]),
      count: 1,
      key: '0,',
    });
    expect(result).toContain('textureSample(matCapTexture, rnMaterialSampler0, uv)');
  });

  test('leaves a module without textures unchanged', () => {
    expect(applyWgslSamplerAssignment('fn main() {}', { bindings: new Map(), count: 0, key: '' })).toBe(
      'fn main() {}\n'
    );
  });
});
