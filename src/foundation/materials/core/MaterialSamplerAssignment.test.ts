import { describe, expect, test } from 'vitest';
import type { Sampler } from '../../textures/Sampler';
import { assignSamplerBindings } from './MaterialSamplerAssignment';

const samplerWith = (descriptorKey: string) => ({ _descriptorKey: descriptorKey }) as unknown as Sampler;

describe('assignSamplerBindings', () => {
  test('shares a binding between textures whose samplers have the same descriptor', () => {
    const repeat = samplerWith('repeat');
    const assignment = assignSamplerBindings([
      { semantic: 'baseColorTexture', sampler: repeat },
      { semantic: 'normalTexture', sampler: samplerWith('repeat') },
      { semantic: 'occlusionTexture', sampler: samplerWith('clamp') },
      { semantic: 'emissiveTexture', sampler: repeat },
    ]);
    expect([...assignment.bindings]).toEqual([
      ['baseColorTexture', 0],
      ['normalTexture', 0],
      ['occlusionTexture', 1],
      ['emissiveTexture', 0],
    ]);
    expect(assignment.count).toBe(2);
    expect(assignment.key).toBe('0,0,1,0,');
  });

  test('gives each IBL cube map a binding of its own', () => {
    const repeat = samplerWith('repeat');
    const assignment = assignSamplerBindings([
      { semantic: 'diffuseEnvTexture', sampler: repeat },
      { semantic: 'baseColorTexture', sampler: repeat },
      { semantic: 'specularEnvTexture', sampler: repeat },
      { semantic: 'sheenEnvTexture', sampler: undefined },
      { semantic: 'normalTexture', sampler: repeat },
    ]);
    expect([...assignment.bindings]).toEqual([
      ['diffuseEnvTexture', 0],
      ['baseColorTexture', 1],
      ['specularEnvTexture', 2],
      ['sheenEnvTexture', 3],
      ['normalTexture', 1],
    ]);
    expect(assignment.count).toBe(4);
  });

  test('shares one binding between textures that have no sampler', () => {
    const assignment = assignSamplerBindings([
      { semantic: 'aTexture', sampler: undefined },
      { semantic: 'bTexture', sampler: samplerWith('repeat') },
      { semantic: 'cTexture', sampler: undefined },
    ]);
    expect(assignment.key).toBe('0,1,0,');
    expect(assignment.count).toBe(2);
  });

  test('has no bindings without textures', () => {
    expect(assignSamplerBindings([])).toEqual({ bindings: new Map(), count: 0, key: '' });
  });
});
