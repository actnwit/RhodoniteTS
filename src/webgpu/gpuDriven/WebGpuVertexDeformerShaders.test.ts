import { describe, expect, test } from 'vitest';
import { deformWgsl } from './WebGpuVertexDeformerShaders';

describe('WebGpuVertexDeformerShaders', () => {
  test('declares the chunk and parameter structs', () => {
    expect(deformWgsl).toContain('struct DeformChunk {');
    expect(deformWgsl).toContain('struct Params {');
    // Component._variableLengthLocationRadix
    expect(deformWgsl).toContain('const LOCATION_RADIX: u32 = 65536u;');
  });

  test('embeds the shared bone decoding', () => {
    // The decode function itself is interpolated from boneDecodeWgsl (verified by the build and the E2E samples).
    expect(deformWgsl).toContain('return decodeBoneMatrix(boneDataType, c0, c1, c2, boneDataInfo);');
    expect(deformWgsl).toContain('fn boneMatrix(');
  });

  test('declares the compute entry point with one workgroup of 64 invocations', () => {
    expect(deformWgsl).toContain('@compute @workgroup_size(64)\nfn deform(');
  });

  test('writes the deformed position and normal', () => {
    expect(deformWgsl).toContain('deformed[dst] = position;');
    expect(deformWgsl).toContain('deformed[dst + 1u] = vec4<f32>(normal, 0.0);');
  });

  test('merges the workgroup bounding box into the instance with the order-preserving encoding', () => {
    expect(deformWgsl).toContain('fn encodeOrderedFloat(value: f32) -> u32 {');
    expect(deformWgsl).toContain('atomicMax(&bounds[slot], atomicLoad(&localBounds[lid]));');
  });
});
