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

  test('keeps the parameters and locals named like a material sampler, and their uses', () => {
    const code = [
      'struct Samplers { occlusionSampler: f32 }',
      'fn sampleTwo(occlusionSampler: sampler, emissiveSampler: sampler, uv: vec2f) -> vec4f {',
      '  return textureSample(occlusionTexture, occlusionSampler, uv) + textureSample(emissiveTexture, emissiveSampler, uv);',
      '}',
      'fn main(s: Samplers, uv: vec2f) -> vec4f {',
      '  var color = sampleTwo(occlusionSampler, emissiveSampler, uv) * s.occlusionSampler;',
      '  if (color.a > 0.5) {',
      '    let emissiveSampler = 2.0;',
      '    color *= emissiveSampler;',
      '  }',
      '  return color + textureSample(emissiveTexture, emissiveSampler, uv);',
      '}',
    ].join('\n');
    const result = applyWgslSamplerAssignment(code, {
      bindings: new Map([
        ['occlusionTexture', 0],
        ['emissiveTexture', 0],
      ]),
      count: 1,
      key: '0,0,',
    });
    expect(result).toBe(
      [
        'struct Samplers { occlusionSampler: f32 }',
        // Two parameters that share a binding keep their distinct names.
        'fn sampleTwo(occlusionSampler: sampler, emissiveSampler: sampler, uv: vec2f) -> vec4f {',
        '  return textureSample(occlusionTexture, occlusionSampler, uv) + textureSample(emissiveTexture, emissiveSampler, uv);',
        '}',
        'fn main(s: Samplers, uv: vec2f) -> vec4f {',
        '  var color = sampleTwo(rnMaterialSampler0, rnMaterialSampler0, uv) * s.occlusionSampler;',
        '  if (color.a > 0.5) {',
        '    let emissiveSampler = 2.0;',
        '    color *= emissiveSampler;',
        '  }',
        // The local's scope ends with its block.
        '  return color + textureSample(emissiveTexture, rnMaterialSampler0, uv);',
        '}',
        '@group(2) @binding(0) var rnMaterialSampler0: sampler;',
        '',
      ].join('\n')
    );
  });

  test('replaces a reference in the initializer of a local that shadows it', () => {
    const result = applyWgslSamplerAssignment(
      'fn f(uv: vec2f) { let normalSampler = textureSample(normalTexture, normalSampler, uv); }',
      { bindings: new Map([['normalTexture', 0]]), count: 1, key: '0,' }
    );
    expect(result).toContain('let normalSampler = textureSample(normalTexture, rnMaterialSampler0, uv);');
  });

  test('ends the scope of a for statement initializer with the loop', () => {
    const code = [
      'fn f(uv: vec2f) -> vec4f {',
      '  var color = vec4f(0.0);',
      '  for (var normalSampler = 0; normalSampler < 2; normalSampler++) {',
      '    color += f32(normalSampler);',
      '  }',
      '  return color + textureSample(normalTexture, normalSampler, uv);',
      '}',
    ].join('\n');
    const result = applyWgslSamplerAssignment(code, {
      bindings: new Map([['normalTexture', 0]]),
      count: 1,
      key: '0,',
    });
    expect(result).toContain('for (var normalSampler = 0; normalSampler < 2; normalSampler++) {');
    expect(result).toContain('color += f32(normalSampler);');
    expect(result).toContain('return color + textureSample(normalTexture, rnMaterialSampler0, uv);');
  });

  test('ignores declarations in nested block comments', () => {
    const code = [
      'fn f(uv: vec2f) -> vec4f {',
      '  /* outer /* inner */ let normalSampler = 1.0; */',
      '  return textureSample(normalTexture, normalSampler, uv);',
      '}',
    ].join('\n');
    const result = applyWgslSamplerAssignment(code, {
      bindings: new Map([['normalTexture', 0]]),
      count: 1,
      key: '0,',
    });
    expect(result).toContain('/* outer /* inner */ let normalSampler = 1.0; */');
    expect(result).toContain('return textureSample(normalTexture, rnMaterialSampler0, uv);');
  });

  test('names the bindings so that no identifier of the module captures them', () => {
    const code = [
      'fn f(rnMaterialSampler0: sampler, uv: vec2f) -> vec4f {',
      '  return textureSample(normalTexture, normalSampler, uv) + textureSample(normalTexture, rnMaterialSampler0, uv);',
      '}',
    ].join('\n');
    const result = applyWgslSamplerAssignment(code, {
      bindings: new Map([['normalTexture', 0]]),
      count: 1,
      key: '0,',
    });
    expect(result).toBe(
      [
        'fn f(rnMaterialSampler0: sampler, uv: vec2f) -> vec4f {',
        '  return textureSample(normalTexture, rnMaterialSampler_0, uv) + textureSample(normalTexture, rnMaterialSampler0, uv);',
        '}',
        '@group(2) @binding(0) var rnMaterialSampler_0: sampler;',
        '',
      ].join('\n')
    );
  });

  test('reads Unicode identifiers whole', () => {
    const code = [
      'fn f(énormalSampler: sampler, normalSampleré: f32, uv: vec2f) -> vec4f {',
      '  return textureSample(normalTexture, normalSampler, uv) * normalSampleré;',
      '}',
    ].join('\n');
    const result = applyWgslSamplerAssignment(code, {
      bindings: new Map([['normalTexture', 0]]),
      count: 1,
      key: '0,',
    });
    expect(result).toContain('fn f(énormalSampler: sampler, normalSampleré: f32, uv: vec2f) -> vec4f {');
    expect(result).toContain('return textureSample(normalTexture, rnMaterialSampler0, uv) * normalSampleré;');
  });

  test('leaves a module without textures unchanged', () => {
    expect(applyWgslSamplerAssignment('fn main() {}', { bindings: new Map(), count: 0, key: '' })).toBe(
      'fn main() {}\n'
    );
  });
});
