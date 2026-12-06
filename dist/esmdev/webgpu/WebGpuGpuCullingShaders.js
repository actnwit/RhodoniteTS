// src/webgpu/WebGpuGpuCullingShaders.ts
var commonWgsl = (
  /* wgsl */
  `
struct CullGroup {
  rangeBase: u32,     // the first instance slot of the group
  instanceCount: u32, // the number of instances (0 for an unused group slot)
  viewIndex: u32,     // the view the instances are culled with
  chunkBase: u32,     // the first chunk slot of the group
}

struct Params {
  groupCount: u32,
  drawCount: u32,
  chunkCount: u32,
  chunksPerRow: u32,
}

const CHUNK_SIZE: u32 = 64u;
const INVALID: u32 = 0xffffffffu;
`
);
var cullChunksWgsl = (
  /* wgsl */
  `
${commonWgsl}
struct CullRecord {
  ids: vec4<u32>,             // the instance variation data (sceneGraphSID, skeletalSID, blendShapeSID, 0)
  center: vec3<f32>,          // the center of the local AABB of the mesh
  worldMatrixIndex: u32,      // vec4 index of the world matrix of the instance in data
  extent: vec3<f32>,          // the half size of the local AABB of the mesh
  isVisibleIndex: u32,        // float index of the isVisible flag of the instance in data
  isBillboardIndex: u32,      // float index of the isBillboard flag of the instance in data
  flags: u32,                 // bit 0: always visible (not culled), bit 1: deformed (the AABB is in bounds)
  boundsSlot: u32,            // the deformed bounding box of the instance (WebGpuVertexDeformer)
  pad1: u32,
}

struct CullView {
  header: vec4<f32>,             // x: 1 if the view culls
  planes: array<vec4<f32>, 6>,   // top, bottom, right, left, near, far (as Frustum.getPlane)
  corners: array<vec4<f32>, 8>,  // the frustum corners in world space
}

@group(0) @binding(0) var<storage, read> data: array<vec4<f32>>;
@group(0) @binding(1) var<uniform> params: Params;
@group(0) @binding(2) var<storage, read> records: array<CullRecord>;
@group(0) @binding(3) var<storage, read> groups: array<CullGroup>;
@group(0) @binding(4) var<storage, read> views: array<CullView>;
// (group index, index of the chunk's first instance in the group), or (INVALID, 0) for an unused chunk slot
@group(0) @binding(5) var<storage, read> chunks: array<vec2<u32>>;
@group(0) @binding(6) var<storage, read_write> scratchIds: array<vec4<u32>>;
@group(0) @binding(7) var<storage, read_write> chunkCounts: array<u32>;
// The local bounding boxes of the deformed instances (2 vec4 per instance: ~min.xyz and max.xyz, encoded by
// encodeOrderedFloat in WebGpuVertexDeformer; all 0 before the first deformation)
@group(0) @binding(8) var<storage, read> bounds: array<vec4<u32>>;

const ALWAYS_VISIBLE: u32 = 1u;
const DEFORMED: u32 = 2u;

fn decodeOrderedFloat(encoded: vec3<u32>) -> vec3<f32> {
  return bitcast<vec3<f32>>(select(~encoded, encoded & vec3<u32>(0x7fffffffu), (encoded & vec3<u32>(0x80000000u)) != vec3<u32>(0u)));
}

var<workgroup> scan: array<u32, 64>;

fn fetchScalar(floatIndex: u32) -> f32 {
  let value = data[floatIndex / 4u];
  return value[floatIndex % 4u];
}

fn isInstanceVisible(record: CullRecord, view: CullView) -> bool {
  if ((record.flags & ALWAYS_VISIBLE) != 0u) {
    return true;
  }
  // The same rule as the CPU culling (SceneGraphComponent.isVisible) and the vertex shaders (get_isVisible).
  if (fetchScalar(record.isVisibleIndex) <= 0.5) {
    return false;
  }
  if (view.header.x < 0.5) {
    return true;
  }
  // A billboard is rotated toward the camera in the vertex shader, so its world AABB is not known here.
  if (fetchScalar(record.isBillboardIndex) > 0.5) {
    return true;
  }
  var localCenter = record.center;
  var localExtent = record.extent;
  if ((record.flags & DEFORMED) != 0u) {
    let encodedMax = bounds[record.boundsSlot * 2u + 1u];
    if (encodedMax.x == 0u) {
      // Not deformed yet.
      return true;
    }
    let localMin = decodeOrderedFloat(~bounds[record.boundsSlot * 2u].xyz);
    let localMax = decodeOrderedFloat(encodedMax.xyz);
    localCenter = (localMin + localMax) * 0.5;
    localExtent = (localMax - localMin) * 0.5;
  }
  let m = mat4x4<f32>(
    data[record.worldMatrixIndex],
    data[record.worldMatrixIndex + 1u],
    data[record.worldMatrixIndex + 2u],
    data[record.worldMatrixIndex + 3u]
  );
  // The world AABB of the transformed local AABB (the same box as transforming its 8 corners).
  let center = (m * vec4<f32>(localCenter, 1.0)).xyz;
  let extent = abs(m[0].xyz) * localExtent.x + abs(m[1].xyz) * localExtent.y + abs(m[2].xyz) * localExtent.z;
  let minPoint = center - extent;
  let maxPoint = center + extent;

  // The box is completely outside of a plane exactly when its corner farthest along the plane normal is.
  for (var i = 0u; i < 6u; i = i + 1u) {
    let plane = view.planes[i];
    let farthest = select(minPoint, maxPoint, plane.xyz >= vec3<f32>(0.0));
    if (dot(plane.xyz, farthest) + plane.w < 0.0) {
      return false;
    }
  }

  // The frustum is completely outside of one of the box faces.
  var outMax = vec3<u32>(0u);
  var outMin = vec3<u32>(0u);
  for (var i = 0u; i < 8u; i = i + 1u) {
    let corner = view.corners[i].xyz;
    outMax = outMax + select(vec3<u32>(0u), vec3<u32>(1u), corner > maxPoint);
    outMin = outMin + select(vec3<u32>(0u), vec3<u32>(1u), corner < minPoint);
  }
  if (any(outMax == vec3<u32>(8u)) || any(outMin == vec3<u32>(8u))) {
    return false;
  }
  return true;
}

@compute @workgroup_size(64)
fn cullChunks(@builtin(workgroup_id) workgroupId: vec3<u32>, @builtin(local_invocation_index) lid: u32) {
  // c is uniform in the workgroup, so this return keeps the barriers below in uniform control flow.
  let c = workgroupId.y * params.chunksPerRow + workgroupId.x;
  if (c >= params.chunkCount) {
    return;
  }
  let chunk = chunks[c];
  var visible = 0u;
  var ids = vec4<u32>(0u);
  var chunkSlotBase = 0u;
  if (chunk.x != INVALID) {
    let group = groups[chunk.x];
    chunkSlotBase = group.rangeBase + chunk.y;
    if (chunk.y + lid < group.instanceCount) {
      let record = records[chunkSlotBase + lid];
      ids = record.ids;
      if (isInstanceVisible(record, views[group.viewIndex])) {
        visible = 1u;
      }
    }
  }
  // Inclusive prefix sum of the visibility (Hillis-Steele).
  scan[lid] = visible;
  workgroupBarrier();
  for (var offset = 1u; offset < CHUNK_SIZE; offset = offset << 1u) {
    var addend = 0u;
    if (lid >= offset) {
      addend = scan[lid - offset];
    }
    workgroupBarrier();
    scan[lid] = scan[lid] + addend;
    workgroupBarrier();
  }
  if (visible == 1u) {
    scratchIds[chunkSlotBase + scan[lid] - 1u] = ids;
  }
  if (lid == CHUNK_SIZE - 1u) {
    chunkCounts[c] = scan[lid];
  }
}
`
);
var prefixGroupsWgsl = (
  /* wgsl */
  `
${commonWgsl}
@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage, read> groups: array<CullGroup>;
@group(0) @binding(2) var<storage, read> chunkCounts: array<u32>;
@group(0) @binding(3) var<storage, read_write> chunkOffsets: array<u32>;
@group(0) @binding(4) var<storage, read_write> visibleCounts: array<u32>;

@compute @workgroup_size(64)
fn prefixGroups(@builtin(global_invocation_id) id: vec3<u32>) {
  let g = id.x;
  if (g >= params.groupCount) {
    return;
  }
  let group = groups[g];
  let chunkCount = (group.instanceCount + CHUNK_SIZE - 1u) / CHUNK_SIZE;
  var sum = 0u;
  for (var k = 0u; k < chunkCount; k = k + 1u) {
    chunkOffsets[group.chunkBase + k] = sum;
    sum = sum + chunkCounts[group.chunkBase + k];
  }
  visibleCounts[g] = sum;
}
`
);
var scatterWgsl = (
  /* wgsl */
  `
${commonWgsl}
@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage, read> groups: array<CullGroup>;
@group(0) @binding(2) var<storage, read> chunks: array<vec2<u32>>;
@group(0) @binding(3) var<storage, read> chunkCounts: array<u32>;
@group(0) @binding(4) var<storage, read> chunkOffsets: array<u32>;
@group(0) @binding(5) var<storage, read> scratchIds: array<vec4<u32>>;
@group(0) @binding(6) var<storage, read_write> visibleIds: array<vec4<u32>>;

@compute @workgroup_size(64)
fn scatter(@builtin(workgroup_id) workgroupId: vec3<u32>, @builtin(local_invocation_index) lid: u32) {
  let c = workgroupId.y * params.chunksPerRow + workgroupId.x;
  if (c >= params.chunkCount) {
    return;
  }
  let chunk = chunks[c];
  if (chunk.x == INVALID || lid >= chunkCounts[c]) {
    return;
  }
  let rangeBase = groups[chunk.x].rangeBase;
  visibleIds[rangeBase + chunkOffsets[c] + lid] = scratchIds[rangeBase + chunk.y + lid];
}
`
);
var finalizeWgsl = (
  /* wgsl */
  `
${commonWgsl}
@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage, read> visibleCounts: array<u32>;
@group(0) @binding(2) var<storage, read> drawGroups: array<u32>;
@group(0) @binding(3) var<storage, read_write> args: array<u32>;

@compute @workgroup_size(64)
fn finalize(@builtin(global_invocation_id) id: vec3<u32>) {
  let d = id.x;
  if (d >= params.drawCount) {
    return;
  }
  let g = drawGroups[d];
  var count = 0u;
  if (g != INVALID) {
    count = visibleCounts[g];
  }
  // The indirect arguments are [indexCount or vertexCount, instanceCount, ...].
  args[d * 5u + 1u] = count;
}
`
);
export {
  commonWgsl,
  cullChunksWgsl,
  finalizeWgsl,
  prefixGroupsWgsl,
  scatterWgsl
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vc3JjL3dlYmdwdS9XZWJHcHVHcHVDdWxsaW5nU2hhZGVycy50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiLyoqXG4gKiBUaGUgV0dTTCBzaGFyZWQgYnkgdGhlIGN1bGxpbmcgcGFzc2VzLlxuICpcbiAqIFRoZSBpbnN0YW5jZXMgb2YgYSBjdWxsIGdyb3VwIGFyZSBwcm9jZXNzZWQgaW4gY2h1bmtzIG9mIDY0IGNvbnNlY3V0aXZlIGluc3RhbmNlcyAoR3B1Q3VsbGluZ0NodW5rU2l6ZSksIG9uZVxuICogd29ya2dyb3VwIHBlciBjaHVuaywgc28gdGhhdCBhIG1lc2ggd2l0aCBtYW55IGluc3RhbmNlcyBpcyBjdWxsZWQgaW4gcGFyYWxsZWw6XG4gKiAxLiBgY3VsbENodW5rc2A6IGVhY2ggY2h1bmsgdGVzdHMgaXRzIGluc3RhbmNlcyBhbmQgY29tcGFjdHMgdGhlIHZpc2libGUgb25lcyB0byB0aGUgZnJvbnQgb2YgaXRzIG93biBzbG90cyBvZlxuICogICAgYHNjcmF0Y2hJZHNgIHdpdGggYSB3b3JrZ3JvdXAgcHJlZml4IHN1bSwgYW5kIHdyaXRlcyBpdHMgdmlzaWJsZSBjb3VudCB0byBgY2h1bmtDb3VudHNgLlxuICogMi4gYHByZWZpeEdyb3Vwc2A6IG9uZSBpbnZvY2F0aW9uIHBlciBncm91cCBzdW1zIHRoZSBjb3VudHMgb2YgaXRzIGNodW5rcyBpbiBvcmRlciwgd3JpdGluZyB0aGUgb3V0cHV0IG9mZnNldCBvZlxuICogICAgZWFjaCBjaHVuayB0byBgY2h1bmtPZmZzZXRzYCBhbmQgdGhlIHZpc2libGUgY291bnQgb2YgdGhlIGdyb3VwIHRvIGB2aXNpYmxlQ291bnRzYC5cbiAqIDMuIGBzY2F0dGVyYDogZWFjaCBjaHVuayBjb3BpZXMgaXRzIGNvbXBhY3RlZCBpbnN0YW5jZXMgdG8gYHZpc2libGVJZHNgIGF0IHRoZSBncm91cCdzIHJhbmdlIHBsdXMgaXRzIG9mZnNldC5cbiAqIDQuIGBmaW5hbGl6ZWA6IG9uZSBpbnZvY2F0aW9uIHBlciBpbmRpcmVjdCBkcmF3IHdyaXRlcyB0aGUgdmlzaWJsZSBjb3VudCBvZiB0aGUgZHJhdydzIGdyb3VwIGFzIGl0cyBpbnN0YW5jZSBjb3VudC5cbiAqXG4gKiBUaGUgY29tcGFjdGlvbiBrZWVwcyB0aGUgb3JpZ2luYWwgaW5zdGFuY2Ugb3JkZXIgYW5kIHVzZXMgbm8gYXRvbWljcywgc28gdGhlIGRyYXdpbmcgb3JkZXIgKGFuZCBibGVuZGluZykgaXNcbiAqIGRldGVybWluaXN0aWMuXG4gKi9cbmV4cG9ydCBjb25zdCBjb21tb25XZ3NsID0gLyogd2dzbCAqLyBgXG5zdHJ1Y3QgQ3VsbEdyb3VwIHtcbiAgcmFuZ2VCYXNlOiB1MzIsICAgICAvLyB0aGUgZmlyc3QgaW5zdGFuY2Ugc2xvdCBvZiB0aGUgZ3JvdXBcbiAgaW5zdGFuY2VDb3VudDogdTMyLCAvLyB0aGUgbnVtYmVyIG9mIGluc3RhbmNlcyAoMCBmb3IgYW4gdW51c2VkIGdyb3VwIHNsb3QpXG4gIHZpZXdJbmRleDogdTMyLCAgICAgLy8gdGhlIHZpZXcgdGhlIGluc3RhbmNlcyBhcmUgY3VsbGVkIHdpdGhcbiAgY2h1bmtCYXNlOiB1MzIsICAgICAvLyB0aGUgZmlyc3QgY2h1bmsgc2xvdCBvZiB0aGUgZ3JvdXBcbn1cblxuc3RydWN0IFBhcmFtcyB7XG4gIGdyb3VwQ291bnQ6IHUzMixcbiAgZHJhd0NvdW50OiB1MzIsXG4gIGNodW5rQ291bnQ6IHUzMixcbiAgY2h1bmtzUGVyUm93OiB1MzIsXG59XG5cbmNvbnN0IENIVU5LX1NJWkU6IHUzMiA9IDY0dTtcbmNvbnN0IElOVkFMSUQ6IHUzMiA9IDB4ZmZmZmZmZmZ1O1xuYDtcblxuLyoqXG4gKiBQYXNzIDE6IHRoZSB2aXNpYmlsaXR5IHRlc3QgYW5kIHRoZSBjb21wYWN0aW9uIHdpdGhpbiBlYWNoIGNodW5rLlxuICpcbiAqIFRoZSB2aXNpYmlsaXR5IHRlc3QgaXMgdGhlIG9uZSBvZiBGcnVzdHVtLmN1bGxpbmcgKENQVSk6IHRoZSB3b3JsZCBBQUJCIGlzIG91dHNpZGUgb2YgYSBmcnVzdHVtIHBsYW5lICh0ZXN0ZWQgd2l0aFxuICogaXRzIFwicG9zaXRpdmUgdmVydGV4XCIpLCBvciBhbGwgdGhlIGZydXN0dW0gY29ybmVycyBhcmUgb3V0c2lkZSBvZiBvbmUgb2YgaXRzIGZhY2VzLiBUaGUgd29ybGQgQUFCQiBpcyBjb21wdXRlZCBmcm9tXG4gKiB0aGUgbG9jYWwgQUFCQiBvZiB0aGUgbWVzaCBhbmQgdGhlIHdvcmxkIG1hdHJpeCByZWFkIGZyb20gdGhlIEdQVSBpbnN0YW5jZSBkYXRhLCBzbyB0aGUgY3VsbGluZyBmb2xsb3dzIHRoZVxuICogdHJhbnNmb3JtcyB0aGF0IHdlcmUgdXBsb2FkZWQgZm9yIHRoZSBmcmFtZSB3aXRob3V0IGFueSBDUFUgd29yayBwZXIgaW5zdGFuY2UuXG4gKi9cbmV4cG9ydCBjb25zdCBjdWxsQ2h1bmtzV2dzbCA9IC8qIHdnc2wgKi8gYFxuJHtjb21tb25XZ3NsfVxuc3RydWN0IEN1bGxSZWNvcmQge1xuICBpZHM6IHZlYzQ8dTMyPiwgICAgICAgICAgICAgLy8gdGhlIGluc3RhbmNlIHZhcmlhdGlvbiBkYXRhIChzY2VuZUdyYXBoU0lELCBza2VsZXRhbFNJRCwgYmxlbmRTaGFwZVNJRCwgMClcbiAgY2VudGVyOiB2ZWMzPGYzMj4sICAgICAgICAgIC8vIHRoZSBjZW50ZXIgb2YgdGhlIGxvY2FsIEFBQkIgb2YgdGhlIG1lc2hcbiAgd29ybGRNYXRyaXhJbmRleDogdTMyLCAgICAgIC8vIHZlYzQgaW5kZXggb2YgdGhlIHdvcmxkIG1hdHJpeCBvZiB0aGUgaW5zdGFuY2UgaW4gZGF0YVxuICBleHRlbnQ6IHZlYzM8ZjMyPiwgICAgICAgICAgLy8gdGhlIGhhbGYgc2l6ZSBvZiB0aGUgbG9jYWwgQUFCQiBvZiB0aGUgbWVzaFxuICBpc1Zpc2libGVJbmRleDogdTMyLCAgICAgICAgLy8gZmxvYXQgaW5kZXggb2YgdGhlIGlzVmlzaWJsZSBmbGFnIG9mIHRoZSBpbnN0YW5jZSBpbiBkYXRhXG4gIGlzQmlsbGJvYXJkSW5kZXg6IHUzMiwgICAgICAvLyBmbG9hdCBpbmRleCBvZiB0aGUgaXNCaWxsYm9hcmQgZmxhZyBvZiB0aGUgaW5zdGFuY2UgaW4gZGF0YVxuICBmbGFnczogdTMyLCAgICAgICAgICAgICAgICAgLy8gYml0IDA6IGFsd2F5cyB2aXNpYmxlIChub3QgY3VsbGVkKSwgYml0IDE6IGRlZm9ybWVkICh0aGUgQUFCQiBpcyBpbiBib3VuZHMpXG4gIGJvdW5kc1Nsb3Q6IHUzMiwgICAgICAgICAgICAvLyB0aGUgZGVmb3JtZWQgYm91bmRpbmcgYm94IG9mIHRoZSBpbnN0YW5jZSAoV2ViR3B1VmVydGV4RGVmb3JtZXIpXG4gIHBhZDE6IHUzMixcbn1cblxuc3RydWN0IEN1bGxWaWV3IHtcbiAgaGVhZGVyOiB2ZWM0PGYzMj4sICAgICAgICAgICAgIC8vIHg6IDEgaWYgdGhlIHZpZXcgY3VsbHNcbiAgcGxhbmVzOiBhcnJheTx2ZWM0PGYzMj4sIDY+LCAgIC8vIHRvcCwgYm90dG9tLCByaWdodCwgbGVmdCwgbmVhciwgZmFyIChhcyBGcnVzdHVtLmdldFBsYW5lKVxuICBjb3JuZXJzOiBhcnJheTx2ZWM0PGYzMj4sIDg+LCAgLy8gdGhlIGZydXN0dW0gY29ybmVycyBpbiB3b3JsZCBzcGFjZVxufVxuXG5AZ3JvdXAoMCkgQGJpbmRpbmcoMCkgdmFyPHN0b3JhZ2UsIHJlYWQ+IGRhdGE6IGFycmF5PHZlYzQ8ZjMyPj47XG5AZ3JvdXAoMCkgQGJpbmRpbmcoMSkgdmFyPHVuaWZvcm0+IHBhcmFtczogUGFyYW1zO1xuQGdyb3VwKDApIEBiaW5kaW5nKDIpIHZhcjxzdG9yYWdlLCByZWFkPiByZWNvcmRzOiBhcnJheTxDdWxsUmVjb3JkPjtcbkBncm91cCgwKSBAYmluZGluZygzKSB2YXI8c3RvcmFnZSwgcmVhZD4gZ3JvdXBzOiBhcnJheTxDdWxsR3JvdXA+O1xuQGdyb3VwKDApIEBiaW5kaW5nKDQpIHZhcjxzdG9yYWdlLCByZWFkPiB2aWV3czogYXJyYXk8Q3VsbFZpZXc+O1xuLy8gKGdyb3VwIGluZGV4LCBpbmRleCBvZiB0aGUgY2h1bmsncyBmaXJzdCBpbnN0YW5jZSBpbiB0aGUgZ3JvdXApLCBvciAoSU5WQUxJRCwgMCkgZm9yIGFuIHVudXNlZCBjaHVuayBzbG90XG5AZ3JvdXAoMCkgQGJpbmRpbmcoNSkgdmFyPHN0b3JhZ2UsIHJlYWQ+IGNodW5rczogYXJyYXk8dmVjMjx1MzI+PjtcbkBncm91cCgwKSBAYmluZGluZyg2KSB2YXI8c3RvcmFnZSwgcmVhZF93cml0ZT4gc2NyYXRjaElkczogYXJyYXk8dmVjNDx1MzI+PjtcbkBncm91cCgwKSBAYmluZGluZyg3KSB2YXI8c3RvcmFnZSwgcmVhZF93cml0ZT4gY2h1bmtDb3VudHM6IGFycmF5PHUzMj47XG4vLyBUaGUgbG9jYWwgYm91bmRpbmcgYm94ZXMgb2YgdGhlIGRlZm9ybWVkIGluc3RhbmNlcyAoMiB2ZWM0IHBlciBpbnN0YW5jZTogfm1pbi54eXogYW5kIG1heC54eXosIGVuY29kZWQgYnlcbi8vIGVuY29kZU9yZGVyZWRGbG9hdCBpbiBXZWJHcHVWZXJ0ZXhEZWZvcm1lcjsgYWxsIDAgYmVmb3JlIHRoZSBmaXJzdCBkZWZvcm1hdGlvbilcbkBncm91cCgwKSBAYmluZGluZyg4KSB2YXI8c3RvcmFnZSwgcmVhZD4gYm91bmRzOiBhcnJheTx2ZWM0PHUzMj4+O1xuXG5jb25zdCBBTFdBWVNfVklTSUJMRTogdTMyID0gMXU7XG5jb25zdCBERUZPUk1FRDogdTMyID0gMnU7XG5cbmZuIGRlY29kZU9yZGVyZWRGbG9hdChlbmNvZGVkOiB2ZWMzPHUzMj4pIC0+IHZlYzM8ZjMyPiB7XG4gIHJldHVybiBiaXRjYXN0PHZlYzM8ZjMyPj4oc2VsZWN0KH5lbmNvZGVkLCBlbmNvZGVkICYgdmVjMzx1MzI+KDB4N2ZmZmZmZmZ1KSwgKGVuY29kZWQgJiB2ZWMzPHUzMj4oMHg4MDAwMDAwMHUpKSAhPSB2ZWMzPHUzMj4oMHUpKSk7XG59XG5cbnZhcjx3b3JrZ3JvdXA+IHNjYW46IGFycmF5PHUzMiwgNjQ+O1xuXG5mbiBmZXRjaFNjYWxhcihmbG9hdEluZGV4OiB1MzIpIC0+IGYzMiB7XG4gIGxldCB2YWx1ZSA9IGRhdGFbZmxvYXRJbmRleCAvIDR1XTtcbiAgcmV0dXJuIHZhbHVlW2Zsb2F0SW5kZXggJSA0dV07XG59XG5cbmZuIGlzSW5zdGFuY2VWaXNpYmxlKHJlY29yZDogQ3VsbFJlY29yZCwgdmlldzogQ3VsbFZpZXcpIC0+IGJvb2wge1xuICBpZiAoKHJlY29yZC5mbGFncyAmIEFMV0FZU19WSVNJQkxFKSAhPSAwdSkge1xuICAgIHJldHVybiB0cnVlO1xuICB9XG4gIC8vIFRoZSBzYW1lIHJ1bGUgYXMgdGhlIENQVSBjdWxsaW5nIChTY2VuZUdyYXBoQ29tcG9uZW50LmlzVmlzaWJsZSkgYW5kIHRoZSB2ZXJ0ZXggc2hhZGVycyAoZ2V0X2lzVmlzaWJsZSkuXG4gIGlmIChmZXRjaFNjYWxhcihyZWNvcmQuaXNWaXNpYmxlSW5kZXgpIDw9IDAuNSkge1xuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuICBpZiAodmlldy5oZWFkZXIueCA8IDAuNSkge1xuICAgIHJldHVybiB0cnVlO1xuICB9XG4gIC8vIEEgYmlsbGJvYXJkIGlzIHJvdGF0ZWQgdG93YXJkIHRoZSBjYW1lcmEgaW4gdGhlIHZlcnRleCBzaGFkZXIsIHNvIGl0cyB3b3JsZCBBQUJCIGlzIG5vdCBrbm93biBoZXJlLlxuICBpZiAoZmV0Y2hTY2FsYXIocmVjb3JkLmlzQmlsbGJvYXJkSW5kZXgpID4gMC41KSB7XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cbiAgdmFyIGxvY2FsQ2VudGVyID0gcmVjb3JkLmNlbnRlcjtcbiAgdmFyIGxvY2FsRXh0ZW50ID0gcmVjb3JkLmV4dGVudDtcbiAgaWYgKChyZWNvcmQuZmxhZ3MgJiBERUZPUk1FRCkgIT0gMHUpIHtcbiAgICBsZXQgZW5jb2RlZE1heCA9IGJvdW5kc1tyZWNvcmQuYm91bmRzU2xvdCAqIDJ1ICsgMXVdO1xuICAgIGlmIChlbmNvZGVkTWF4LnggPT0gMHUpIHtcbiAgICAgIC8vIE5vdCBkZWZvcm1lZCB5ZXQuXG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG4gICAgbGV0IGxvY2FsTWluID0gZGVjb2RlT3JkZXJlZEZsb2F0KH5ib3VuZHNbcmVjb3JkLmJvdW5kc1Nsb3QgKiAydV0ueHl6KTtcbiAgICBsZXQgbG9jYWxNYXggPSBkZWNvZGVPcmRlcmVkRmxvYXQoZW5jb2RlZE1heC54eXopO1xuICAgIGxvY2FsQ2VudGVyID0gKGxvY2FsTWluICsgbG9jYWxNYXgpICogMC41O1xuICAgIGxvY2FsRXh0ZW50ID0gKGxvY2FsTWF4IC0gbG9jYWxNaW4pICogMC41O1xuICB9XG4gIGxldCBtID0gbWF0NHg0PGYzMj4oXG4gICAgZGF0YVtyZWNvcmQud29ybGRNYXRyaXhJbmRleF0sXG4gICAgZGF0YVtyZWNvcmQud29ybGRNYXRyaXhJbmRleCArIDF1XSxcbiAgICBkYXRhW3JlY29yZC53b3JsZE1hdHJpeEluZGV4ICsgMnVdLFxuICAgIGRhdGFbcmVjb3JkLndvcmxkTWF0cml4SW5kZXggKyAzdV1cbiAgKTtcbiAgLy8gVGhlIHdvcmxkIEFBQkIgb2YgdGhlIHRyYW5zZm9ybWVkIGxvY2FsIEFBQkIgKHRoZSBzYW1lIGJveCBhcyB0cmFuc2Zvcm1pbmcgaXRzIDggY29ybmVycykuXG4gIGxldCBjZW50ZXIgPSAobSAqIHZlYzQ8ZjMyPihsb2NhbENlbnRlciwgMS4wKSkueHl6O1xuICBsZXQgZXh0ZW50ID0gYWJzKG1bMF0ueHl6KSAqIGxvY2FsRXh0ZW50LnggKyBhYnMobVsxXS54eXopICogbG9jYWxFeHRlbnQueSArIGFicyhtWzJdLnh5eikgKiBsb2NhbEV4dGVudC56O1xuICBsZXQgbWluUG9pbnQgPSBjZW50ZXIgLSBleHRlbnQ7XG4gIGxldCBtYXhQb2ludCA9IGNlbnRlciArIGV4dGVudDtcblxuICAvLyBUaGUgYm94IGlzIGNvbXBsZXRlbHkgb3V0c2lkZSBvZiBhIHBsYW5lIGV4YWN0bHkgd2hlbiBpdHMgY29ybmVyIGZhcnRoZXN0IGFsb25nIHRoZSBwbGFuZSBub3JtYWwgaXMuXG4gIGZvciAodmFyIGkgPSAwdTsgaSA8IDZ1OyBpID0gaSArIDF1KSB7XG4gICAgbGV0IHBsYW5lID0gdmlldy5wbGFuZXNbaV07XG4gICAgbGV0IGZhcnRoZXN0ID0gc2VsZWN0KG1pblBvaW50LCBtYXhQb2ludCwgcGxhbmUueHl6ID49IHZlYzM8ZjMyPigwLjApKTtcbiAgICBpZiAoZG90KHBsYW5lLnh5eiwgZmFydGhlc3QpICsgcGxhbmUudyA8IDAuMCkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgfVxuXG4gIC8vIFRoZSBmcnVzdHVtIGlzIGNvbXBsZXRlbHkgb3V0c2lkZSBvZiBvbmUgb2YgdGhlIGJveCBmYWNlcy5cbiAgdmFyIG91dE1heCA9IHZlYzM8dTMyPigwdSk7XG4gIHZhciBvdXRNaW4gPSB2ZWMzPHUzMj4oMHUpO1xuICBmb3IgKHZhciBpID0gMHU7IGkgPCA4dTsgaSA9IGkgKyAxdSkge1xuICAgIGxldCBjb3JuZXIgPSB2aWV3LmNvcm5lcnNbaV0ueHl6O1xuICAgIG91dE1heCA9IG91dE1heCArIHNlbGVjdCh2ZWMzPHUzMj4oMHUpLCB2ZWMzPHUzMj4oMXUpLCBjb3JuZXIgPiBtYXhQb2ludCk7XG4gICAgb3V0TWluID0gb3V0TWluICsgc2VsZWN0KHZlYzM8dTMyPigwdSksIHZlYzM8dTMyPigxdSksIGNvcm5lciA8IG1pblBvaW50KTtcbiAgfVxuICBpZiAoYW55KG91dE1heCA9PSB2ZWMzPHUzMj4oOHUpKSB8fCBhbnkob3V0TWluID09IHZlYzM8dTMyPig4dSkpKSB7XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG4gIHJldHVybiB0cnVlO1xufVxuXG5AY29tcHV0ZSBAd29ya2dyb3VwX3NpemUoNjQpXG5mbiBjdWxsQ2h1bmtzKEBidWlsdGluKHdvcmtncm91cF9pZCkgd29ya2dyb3VwSWQ6IHZlYzM8dTMyPiwgQGJ1aWx0aW4obG9jYWxfaW52b2NhdGlvbl9pbmRleCkgbGlkOiB1MzIpIHtcbiAgLy8gYyBpcyB1bmlmb3JtIGluIHRoZSB3b3JrZ3JvdXAsIHNvIHRoaXMgcmV0dXJuIGtlZXBzIHRoZSBiYXJyaWVycyBiZWxvdyBpbiB1bmlmb3JtIGNvbnRyb2wgZmxvdy5cbiAgbGV0IGMgPSB3b3JrZ3JvdXBJZC55ICogcGFyYW1zLmNodW5rc1BlclJvdyArIHdvcmtncm91cElkLng7XG4gIGlmIChjID49IHBhcmFtcy5jaHVua0NvdW50KSB7XG4gICAgcmV0dXJuO1xuICB9XG4gIGxldCBjaHVuayA9IGNodW5rc1tjXTtcbiAgdmFyIHZpc2libGUgPSAwdTtcbiAgdmFyIGlkcyA9IHZlYzQ8dTMyPigwdSk7XG4gIHZhciBjaHVua1Nsb3RCYXNlID0gMHU7XG4gIGlmIChjaHVuay54ICE9IElOVkFMSUQpIHtcbiAgICBsZXQgZ3JvdXAgPSBncm91cHNbY2h1bmsueF07XG4gICAgY2h1bmtTbG90QmFzZSA9IGdyb3VwLnJhbmdlQmFzZSArIGNodW5rLnk7XG4gICAgaWYgKGNodW5rLnkgKyBsaWQgPCBncm91cC5pbnN0YW5jZUNvdW50KSB7XG4gICAgICBsZXQgcmVjb3JkID0gcmVjb3Jkc1tjaHVua1Nsb3RCYXNlICsgbGlkXTtcbiAgICAgIGlkcyA9IHJlY29yZC5pZHM7XG4gICAgICBpZiAoaXNJbnN0YW5jZVZpc2libGUocmVjb3JkLCB2aWV3c1tncm91cC52aWV3SW5kZXhdKSkge1xuICAgICAgICB2aXNpYmxlID0gMXU7XG4gICAgICB9XG4gICAgfVxuICB9XG4gIC8vIEluY2x1c2l2ZSBwcmVmaXggc3VtIG9mIHRoZSB2aXNpYmlsaXR5IChIaWxsaXMtU3RlZWxlKS5cbiAgc2NhbltsaWRdID0gdmlzaWJsZTtcbiAgd29ya2dyb3VwQmFycmllcigpO1xuICBmb3IgKHZhciBvZmZzZXQgPSAxdTsgb2Zmc2V0IDwgQ0hVTktfU0laRTsgb2Zmc2V0ID0gb2Zmc2V0IDw8IDF1KSB7XG4gICAgdmFyIGFkZGVuZCA9IDB1O1xuICAgIGlmIChsaWQgPj0gb2Zmc2V0KSB7XG4gICAgICBhZGRlbmQgPSBzY2FuW2xpZCAtIG9mZnNldF07XG4gICAgfVxuICAgIHdvcmtncm91cEJhcnJpZXIoKTtcbiAgICBzY2FuW2xpZF0gPSBzY2FuW2xpZF0gKyBhZGRlbmQ7XG4gICAgd29ya2dyb3VwQmFycmllcigpO1xuICB9XG4gIGlmICh2aXNpYmxlID09IDF1KSB7XG4gICAgc2NyYXRjaElkc1tjaHVua1Nsb3RCYXNlICsgc2NhbltsaWRdIC0gMXVdID0gaWRzO1xuICB9XG4gIGlmIChsaWQgPT0gQ0hVTktfU0laRSAtIDF1KSB7XG4gICAgY2h1bmtDb3VudHNbY10gPSBzY2FuW2xpZF07XG4gIH1cbn1cbmA7XG5cbi8qKiBQYXNzIDI6IHRoZSBvdXRwdXQgb2Zmc2V0IG9mIGVhY2ggY2h1bmsgYW5kIHRoZSB2aXNpYmxlIGNvdW50IG9mIGVhY2ggZ3JvdXAuICovXG5leHBvcnQgY29uc3QgcHJlZml4R3JvdXBzV2dzbCA9IC8qIHdnc2wgKi8gYFxuJHtjb21tb25XZ3NsfVxuQGdyb3VwKDApIEBiaW5kaW5nKDApIHZhcjx1bmlmb3JtPiBwYXJhbXM6IFBhcmFtcztcbkBncm91cCgwKSBAYmluZGluZygxKSB2YXI8c3RvcmFnZSwgcmVhZD4gZ3JvdXBzOiBhcnJheTxDdWxsR3JvdXA+O1xuQGdyb3VwKDApIEBiaW5kaW5nKDIpIHZhcjxzdG9yYWdlLCByZWFkPiBjaHVua0NvdW50czogYXJyYXk8dTMyPjtcbkBncm91cCgwKSBAYmluZGluZygzKSB2YXI8c3RvcmFnZSwgcmVhZF93cml0ZT4gY2h1bmtPZmZzZXRzOiBhcnJheTx1MzI+O1xuQGdyb3VwKDApIEBiaW5kaW5nKDQpIHZhcjxzdG9yYWdlLCByZWFkX3dyaXRlPiB2aXNpYmxlQ291bnRzOiBhcnJheTx1MzI+O1xuXG5AY29tcHV0ZSBAd29ya2dyb3VwX3NpemUoNjQpXG5mbiBwcmVmaXhHcm91cHMoQGJ1aWx0aW4oZ2xvYmFsX2ludm9jYXRpb25faWQpIGlkOiB2ZWMzPHUzMj4pIHtcbiAgbGV0IGcgPSBpZC54O1xuICBpZiAoZyA+PSBwYXJhbXMuZ3JvdXBDb3VudCkge1xuICAgIHJldHVybjtcbiAgfVxuICBsZXQgZ3JvdXAgPSBncm91cHNbZ107XG4gIGxldCBjaHVua0NvdW50ID0gKGdyb3VwLmluc3RhbmNlQ291bnQgKyBDSFVOS19TSVpFIC0gMXUpIC8gQ0hVTktfU0laRTtcbiAgdmFyIHN1bSA9IDB1O1xuICBmb3IgKHZhciBrID0gMHU7IGsgPCBjaHVua0NvdW50OyBrID0gayArIDF1KSB7XG4gICAgY2h1bmtPZmZzZXRzW2dyb3VwLmNodW5rQmFzZSArIGtdID0gc3VtO1xuICAgIHN1bSA9IHN1bSArIGNodW5rQ291bnRzW2dyb3VwLmNodW5rQmFzZSArIGtdO1xuICB9XG4gIHZpc2libGVDb3VudHNbZ10gPSBzdW07XG59XG5gO1xuXG4vKiogUGFzcyAzOiB0aGUgY29weSBvZiB0aGUgY29tcGFjdGVkIGluc3RhbmNlcyBvZiBlYWNoIGNodW5rIHRvIHRoZSB2aXNpYmxlIGluc3RhbmNlIGJ1ZmZlci4gKi9cbmV4cG9ydCBjb25zdCBzY2F0dGVyV2dzbCA9IC8qIHdnc2wgKi8gYFxuJHtjb21tb25XZ3NsfVxuQGdyb3VwKDApIEBiaW5kaW5nKDApIHZhcjx1bmlmb3JtPiBwYXJhbXM6IFBhcmFtcztcbkBncm91cCgwKSBAYmluZGluZygxKSB2YXI8c3RvcmFnZSwgcmVhZD4gZ3JvdXBzOiBhcnJheTxDdWxsR3JvdXA+O1xuQGdyb3VwKDApIEBiaW5kaW5nKDIpIHZhcjxzdG9yYWdlLCByZWFkPiBjaHVua3M6IGFycmF5PHZlYzI8dTMyPj47XG5AZ3JvdXAoMCkgQGJpbmRpbmcoMykgdmFyPHN0b3JhZ2UsIHJlYWQ+IGNodW5rQ291bnRzOiBhcnJheTx1MzI+O1xuQGdyb3VwKDApIEBiaW5kaW5nKDQpIHZhcjxzdG9yYWdlLCByZWFkPiBjaHVua09mZnNldHM6IGFycmF5PHUzMj47XG5AZ3JvdXAoMCkgQGJpbmRpbmcoNSkgdmFyPHN0b3JhZ2UsIHJlYWQ+IHNjcmF0Y2hJZHM6IGFycmF5PHZlYzQ8dTMyPj47XG5AZ3JvdXAoMCkgQGJpbmRpbmcoNikgdmFyPHN0b3JhZ2UsIHJlYWRfd3JpdGU+IHZpc2libGVJZHM6IGFycmF5PHZlYzQ8dTMyPj47XG5cbkBjb21wdXRlIEB3b3JrZ3JvdXBfc2l6ZSg2NClcbmZuIHNjYXR0ZXIoQGJ1aWx0aW4od29ya2dyb3VwX2lkKSB3b3JrZ3JvdXBJZDogdmVjMzx1MzI+LCBAYnVpbHRpbihsb2NhbF9pbnZvY2F0aW9uX2luZGV4KSBsaWQ6IHUzMikge1xuICBsZXQgYyA9IHdvcmtncm91cElkLnkgKiBwYXJhbXMuY2h1bmtzUGVyUm93ICsgd29ya2dyb3VwSWQueDtcbiAgaWYgKGMgPj0gcGFyYW1zLmNodW5rQ291bnQpIHtcbiAgICByZXR1cm47XG4gIH1cbiAgbGV0IGNodW5rID0gY2h1bmtzW2NdO1xuICBpZiAoY2h1bmsueCA9PSBJTlZBTElEIHx8IGxpZCA+PSBjaHVua0NvdW50c1tjXSkge1xuICAgIHJldHVybjtcbiAgfVxuICBsZXQgcmFuZ2VCYXNlID0gZ3JvdXBzW2NodW5rLnhdLnJhbmdlQmFzZTtcbiAgdmlzaWJsZUlkc1tyYW5nZUJhc2UgKyBjaHVua09mZnNldHNbY10gKyBsaWRdID0gc2NyYXRjaElkc1tyYW5nZUJhc2UgKyBjaHVuay55ICsgbGlkXTtcbn1cbmA7XG5cbi8qKlxuICogUGFzcyA0OiB0aGUgaW5zdGFuY2UgY291bnQgb2YgZWFjaCBpbmRpcmVjdCBkcmF3LCB0aGUgdmlzaWJsZSBjb3VudCBvZiB0aGUgZHJhdydzIGdyb3VwLlxuICogU2V2ZXJhbCBkcmF3cyBzaGFyZSBhIGdyb3VwICh0aGUgcHJpbWl0aXZlcyBvZiBhIG1lc2ggYW5kIHRoZSBkZXB0aCBwcmVwYXNzKS5cbiAqL1xuZXhwb3J0IGNvbnN0IGZpbmFsaXplV2dzbCA9IC8qIHdnc2wgKi8gYFxuJHtjb21tb25XZ3NsfVxuQGdyb3VwKDApIEBiaW5kaW5nKDApIHZhcjx1bmlmb3JtPiBwYXJhbXM6IFBhcmFtcztcbkBncm91cCgwKSBAYmluZGluZygxKSB2YXI8c3RvcmFnZSwgcmVhZD4gdmlzaWJsZUNvdW50czogYXJyYXk8dTMyPjtcbkBncm91cCgwKSBAYmluZGluZygyKSB2YXI8c3RvcmFnZSwgcmVhZD4gZHJhd0dyb3VwczogYXJyYXk8dTMyPjtcbkBncm91cCgwKSBAYmluZGluZygzKSB2YXI8c3RvcmFnZSwgcmVhZF93cml0ZT4gYXJnczogYXJyYXk8dTMyPjtcblxuQGNvbXB1dGUgQHdvcmtncm91cF9zaXplKDY0KVxuZm4gZmluYWxpemUoQGJ1aWx0aW4oZ2xvYmFsX2ludm9jYXRpb25faWQpIGlkOiB2ZWMzPHUzMj4pIHtcbiAgbGV0IGQgPSBpZC54O1xuICBpZiAoZCA+PSBwYXJhbXMuZHJhd0NvdW50KSB7XG4gICAgcmV0dXJuO1xuICB9XG4gIGxldCBnID0gZHJhd0dyb3Vwc1tkXTtcbiAgdmFyIGNvdW50ID0gMHU7XG4gIGlmIChnICE9IElOVkFMSUQpIHtcbiAgICBjb3VudCA9IHZpc2libGVDb3VudHNbZ107XG4gIH1cbiAgLy8gVGhlIGluZGlyZWN0IGFyZ3VtZW50cyBhcmUgW2luZGV4Q291bnQgb3IgdmVydGV4Q291bnQsIGluc3RhbmNlQ291bnQsIC4uLl0uXG4gIGFyZ3NbZCAqIDV1ICsgMXVdID0gY291bnQ7XG59XG5gO1xuIl0sCiAgIm1hcHBpbmdzIjogIjtBQWVPLElBQU07QUFBQTtBQUFBLEVBQXdCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBMkI5QixJQUFNO0FBQUE7QUFBQSxFQUE0QjtBQUFBLEVBQ3ZDLFVBQVU7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQXlKTCxJQUFNO0FBQUE7QUFBQSxFQUE4QjtBQUFBLEVBQ3pDLFVBQVU7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBeUJMLElBQU07QUFBQTtBQUFBLEVBQXlCO0FBQUEsRUFDcEMsVUFBVTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUE0QkwsSUFBTTtBQUFBO0FBQUEsRUFBMEI7QUFBQSxFQUNyQyxVQUFVO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBOyIsCiAgIm5hbWVzIjogW10KfQo=
