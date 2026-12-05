import { describe, expect, test } from 'vitest';
import { commonWgsl, cullChunksWgsl, finalizeWgsl, prefixGroupsWgsl, scatterWgsl } from './WebGpuGpuCullingShaders';

describe('WebGpuGpuCullingShaders', () => {
  test('declares the shared structs and constants', () => {
    expect(commonWgsl).toContain('struct CullGroup {');
    expect(commonWgsl).toContain('struct Params {');
    expect(commonWgsl).toContain('const CHUNK_SIZE: u32 = 64u;');
    expect(commonWgsl).toContain('const INVALID: u32 = 0xffffffffu;');
  });

  test('embeds the shared definitions in every pass shader', () => {
    for (const source of [cullChunksWgsl, prefixGroupsWgsl, scatterWgsl, finalizeWgsl]) {
      expect(source).toContain(commonWgsl);
    }
  });

  test('declares the compute entry points with one workgroup of 64 invocations', () => {
    expect(cullChunksWgsl).toContain('@compute @workgroup_size(64)\nfn cullChunks(');
    expect(prefixGroupsWgsl).toContain('@compute @workgroup_size(64)\nfn prefixGroups(');
    expect(scatterWgsl).toContain('@compute @workgroup_size(64)\nfn scatter(');
    expect(finalizeWgsl).toContain('@compute @workgroup_size(64)\nfn finalize(');
  });

  test('compacts the visible instances within each chunk', () => {
    // Pass 1 writes the visibility of the workgroup's instances, runs the workgroup prefix sum and keeps the
    // original order of the instances (the drawing order and blending must stay deterministic).
    expect(cullChunksWgsl).toContain('scan[lid] = visible;');
    expect(cullChunksWgsl).toContain('workgroupBarrier();');
    expect(cullChunksWgsl).toContain('scratchIds[chunkSlotBase + scan[lid] - 1u] = ids;');
    expect(cullChunksWgsl).toContain('chunkCounts[c] = scan[lid];');
  });

  test('writes the chunk offsets, the group counts and the instance counts of the draws', () => {
    expect(prefixGroupsWgsl).toContain('chunkOffsets[group.chunkBase + k] = sum;');
    expect(prefixGroupsWgsl).toContain('visibleCounts[g] = sum;');
    expect(scatterWgsl).toContain(
      'visibleIds[rangeBase + chunkOffsets[c] + lid] = scratchIds[rangeBase + chunk.y + lid];'
    );
    // The indirect arguments are [indexCount or vertexCount, instanceCount, ...].
    expect(finalizeWgsl).toContain('args[d * 5u + 1u] = count;');
  });
});
