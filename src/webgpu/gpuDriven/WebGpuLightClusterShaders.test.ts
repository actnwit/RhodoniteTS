import { describe, expect, test } from 'vitest';
import { lightClusterBuildWgsl } from './WebGpuLightClusterShaders';

describe('WebGpuLightClusterShaders', () => {
  test('declares the per-view parameters and the cluster helpers', () => {
    expect(lightClusterBuildWgsl).toContain('struct Params {');
    expect(lightClusterBuildWgsl).toContain(
      'fn planePasses(plane: vec4<f32>, center: vec3<f32>, radius: f32) -> bool {'
    );
    expect(lightClusterBuildWgsl).toContain('fn tableBase() -> u32 {');
    expect(lightClusterBuildWgsl).toContain('fn indexBase() -> u32 {');
  });

  test('declares the compute entry point with one workgroup of 64 invocations', () => {
    expect(lightClusterBuildWgsl).toContain('@compute @workgroup_size(64)\nfn buildClusters(');
  });

  test('writes the light list and the table entry of the cluster', () => {
    expect(lightClusterBuildWgsl).toContain('data[listBase + (count >> 2u)] = pending;');
    expect(lightClusterBuildWgsl).toContain(
      'data[tableBase() + cluster] = vec4<f32>(f32(cluster * params.entriesPerCluster), f32(count), 0.0, 0.0);'
    );
  });
});
