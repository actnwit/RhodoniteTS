// src/webgpu/gpuDriven/WebGpuGpuCullingShaders.ts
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
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdwdS9ncHVEcml2ZW4vV2ViR3B1R3B1Q3VsbGluZ1NoYWRlcnMudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbIi8qKlxuICogVGhlIFdHU0wgc2hhcmVkIGJ5IHRoZSBjdWxsaW5nIHBhc3Nlcy5cbiAqXG4gKiBUaGUgaW5zdGFuY2VzIG9mIGEgY3VsbCBncm91cCBhcmUgcHJvY2Vzc2VkIGluIGNodW5rcyBvZiA2NCBjb25zZWN1dGl2ZSBpbnN0YW5jZXMgKEdwdUN1bGxpbmdDaHVua1NpemUpLCBvbmVcbiAqIHdvcmtncm91cCBwZXIgY2h1bmssIHNvIHRoYXQgYSBtZXNoIHdpdGggbWFueSBpbnN0YW5jZXMgaXMgY3VsbGVkIGluIHBhcmFsbGVsOlxuICogMS4gYGN1bGxDaHVua3NgOiBlYWNoIGNodW5rIHRlc3RzIGl0cyBpbnN0YW5jZXMgYW5kIGNvbXBhY3RzIHRoZSB2aXNpYmxlIG9uZXMgdG8gdGhlIGZyb250IG9mIGl0cyBvd24gc2xvdHMgb2ZcbiAqICAgIGBzY3JhdGNoSWRzYCB3aXRoIGEgd29ya2dyb3VwIHByZWZpeCBzdW0sIGFuZCB3cml0ZXMgaXRzIHZpc2libGUgY291bnQgdG8gYGNodW5rQ291bnRzYC5cbiAqIDIuIGBwcmVmaXhHcm91cHNgOiBvbmUgaW52b2NhdGlvbiBwZXIgZ3JvdXAgc3VtcyB0aGUgY291bnRzIG9mIGl0cyBjaHVua3MgaW4gb3JkZXIsIHdyaXRpbmcgdGhlIG91dHB1dCBvZmZzZXQgb2ZcbiAqICAgIGVhY2ggY2h1bmsgdG8gYGNodW5rT2Zmc2V0c2AgYW5kIHRoZSB2aXNpYmxlIGNvdW50IG9mIHRoZSBncm91cCB0byBgdmlzaWJsZUNvdW50c2AuXG4gKiAzLiBgc2NhdHRlcmA6IGVhY2ggY2h1bmsgY29waWVzIGl0cyBjb21wYWN0ZWQgaW5zdGFuY2VzIHRvIGB2aXNpYmxlSWRzYCBhdCB0aGUgZ3JvdXAncyByYW5nZSBwbHVzIGl0cyBvZmZzZXQuXG4gKiA0LiBgZmluYWxpemVgOiBvbmUgaW52b2NhdGlvbiBwZXIgaW5kaXJlY3QgZHJhdyB3cml0ZXMgdGhlIHZpc2libGUgY291bnQgb2YgdGhlIGRyYXcncyBncm91cCBhcyBpdHMgaW5zdGFuY2UgY291bnQuXG4gKlxuICogVGhlIGNvbXBhY3Rpb24ga2VlcHMgdGhlIG9yaWdpbmFsIGluc3RhbmNlIG9yZGVyIGFuZCB1c2VzIG5vIGF0b21pY3MsIHNvIHRoZSBkcmF3aW5nIG9yZGVyIChhbmQgYmxlbmRpbmcpIGlzXG4gKiBkZXRlcm1pbmlzdGljLlxuICovXG5leHBvcnQgY29uc3QgY29tbW9uV2dzbCA9IC8qIHdnc2wgKi8gYFxuc3RydWN0IEN1bGxHcm91cCB7XG4gIHJhbmdlQmFzZTogdTMyLCAgICAgLy8gdGhlIGZpcnN0IGluc3RhbmNlIHNsb3Qgb2YgdGhlIGdyb3VwXG4gIGluc3RhbmNlQ291bnQ6IHUzMiwgLy8gdGhlIG51bWJlciBvZiBpbnN0YW5jZXMgKDAgZm9yIGFuIHVudXNlZCBncm91cCBzbG90KVxuICB2aWV3SW5kZXg6IHUzMiwgICAgIC8vIHRoZSB2aWV3IHRoZSBpbnN0YW5jZXMgYXJlIGN1bGxlZCB3aXRoXG4gIGNodW5rQmFzZTogdTMyLCAgICAgLy8gdGhlIGZpcnN0IGNodW5rIHNsb3Qgb2YgdGhlIGdyb3VwXG59XG5cbnN0cnVjdCBQYXJhbXMge1xuICBncm91cENvdW50OiB1MzIsXG4gIGRyYXdDb3VudDogdTMyLFxuICBjaHVua0NvdW50OiB1MzIsXG4gIGNodW5rc1BlclJvdzogdTMyLFxufVxuXG5jb25zdCBDSFVOS19TSVpFOiB1MzIgPSA2NHU7XG5jb25zdCBJTlZBTElEOiB1MzIgPSAweGZmZmZmZmZmdTtcbmA7XG5cbi8qKlxuICogUGFzcyAxOiB0aGUgdmlzaWJpbGl0eSB0ZXN0IGFuZCB0aGUgY29tcGFjdGlvbiB3aXRoaW4gZWFjaCBjaHVuay5cbiAqXG4gKiBUaGUgdmlzaWJpbGl0eSB0ZXN0IGlzIHRoZSBvbmUgb2YgRnJ1c3R1bS5jdWxsaW5nIChDUFUpOiB0aGUgd29ybGQgQUFCQiBpcyBvdXRzaWRlIG9mIGEgZnJ1c3R1bSBwbGFuZSAodGVzdGVkIHdpdGhcbiAqIGl0cyBcInBvc2l0aXZlIHZlcnRleFwiKSwgb3IgYWxsIHRoZSBmcnVzdHVtIGNvcm5lcnMgYXJlIG91dHNpZGUgb2Ygb25lIG9mIGl0cyBmYWNlcy4gVGhlIHdvcmxkIEFBQkIgaXMgY29tcHV0ZWQgZnJvbVxuICogdGhlIGxvY2FsIEFBQkIgb2YgdGhlIG1lc2ggYW5kIHRoZSB3b3JsZCBtYXRyaXggcmVhZCBmcm9tIHRoZSBHUFUgaW5zdGFuY2UgZGF0YSwgc28gdGhlIGN1bGxpbmcgZm9sbG93cyB0aGVcbiAqIHRyYW5zZm9ybXMgdGhhdCB3ZXJlIHVwbG9hZGVkIGZvciB0aGUgZnJhbWUgd2l0aG91dCBhbnkgQ1BVIHdvcmsgcGVyIGluc3RhbmNlLlxuICovXG5leHBvcnQgY29uc3QgY3VsbENodW5rc1dnc2wgPSAvKiB3Z3NsICovIGBcbiR7Y29tbW9uV2dzbH1cbnN0cnVjdCBDdWxsUmVjb3JkIHtcbiAgaWRzOiB2ZWM0PHUzMj4sICAgICAgICAgICAgIC8vIHRoZSBpbnN0YW5jZSB2YXJpYXRpb24gZGF0YSAoc2NlbmVHcmFwaFNJRCwgc2tlbGV0YWxTSUQsIGJsZW5kU2hhcGVTSUQsIDApXG4gIGNlbnRlcjogdmVjMzxmMzI+LCAgICAgICAgICAvLyB0aGUgY2VudGVyIG9mIHRoZSBsb2NhbCBBQUJCIG9mIHRoZSBtZXNoXG4gIHdvcmxkTWF0cml4SW5kZXg6IHUzMiwgICAgICAvLyB2ZWM0IGluZGV4IG9mIHRoZSB3b3JsZCBtYXRyaXggb2YgdGhlIGluc3RhbmNlIGluIGRhdGFcbiAgZXh0ZW50OiB2ZWMzPGYzMj4sICAgICAgICAgIC8vIHRoZSBoYWxmIHNpemUgb2YgdGhlIGxvY2FsIEFBQkIgb2YgdGhlIG1lc2hcbiAgaXNWaXNpYmxlSW5kZXg6IHUzMiwgICAgICAgIC8vIGZsb2F0IGluZGV4IG9mIHRoZSBpc1Zpc2libGUgZmxhZyBvZiB0aGUgaW5zdGFuY2UgaW4gZGF0YVxuICBpc0JpbGxib2FyZEluZGV4OiB1MzIsICAgICAgLy8gZmxvYXQgaW5kZXggb2YgdGhlIGlzQmlsbGJvYXJkIGZsYWcgb2YgdGhlIGluc3RhbmNlIGluIGRhdGFcbiAgZmxhZ3M6IHUzMiwgICAgICAgICAgICAgICAgIC8vIGJpdCAwOiBhbHdheXMgdmlzaWJsZSAobm90IGN1bGxlZCksIGJpdCAxOiBkZWZvcm1lZCAodGhlIEFBQkIgaXMgaW4gYm91bmRzKVxuICBib3VuZHNTbG90OiB1MzIsICAgICAgICAgICAgLy8gdGhlIGRlZm9ybWVkIGJvdW5kaW5nIGJveCBvZiB0aGUgaW5zdGFuY2UgKFdlYkdwdVZlcnRleERlZm9ybWVyKVxuICBwYWQxOiB1MzIsXG59XG5cbnN0cnVjdCBDdWxsVmlldyB7XG4gIGhlYWRlcjogdmVjNDxmMzI+LCAgICAgICAgICAgICAvLyB4OiAxIGlmIHRoZSB2aWV3IGN1bGxzXG4gIHBsYW5lczogYXJyYXk8dmVjNDxmMzI+LCA2PiwgICAvLyB0b3AsIGJvdHRvbSwgcmlnaHQsIGxlZnQsIG5lYXIsIGZhciAoYXMgRnJ1c3R1bS5nZXRQbGFuZSlcbiAgY29ybmVyczogYXJyYXk8dmVjNDxmMzI+LCA4PiwgIC8vIHRoZSBmcnVzdHVtIGNvcm5lcnMgaW4gd29ybGQgc3BhY2Vcbn1cblxuQGdyb3VwKDApIEBiaW5kaW5nKDApIHZhcjxzdG9yYWdlLCByZWFkPiBkYXRhOiBhcnJheTx2ZWM0PGYzMj4+O1xuQGdyb3VwKDApIEBiaW5kaW5nKDEpIHZhcjx1bmlmb3JtPiBwYXJhbXM6IFBhcmFtcztcbkBncm91cCgwKSBAYmluZGluZygyKSB2YXI8c3RvcmFnZSwgcmVhZD4gcmVjb3JkczogYXJyYXk8Q3VsbFJlY29yZD47XG5AZ3JvdXAoMCkgQGJpbmRpbmcoMykgdmFyPHN0b3JhZ2UsIHJlYWQ+IGdyb3VwczogYXJyYXk8Q3VsbEdyb3VwPjtcbkBncm91cCgwKSBAYmluZGluZyg0KSB2YXI8c3RvcmFnZSwgcmVhZD4gdmlld3M6IGFycmF5PEN1bGxWaWV3Pjtcbi8vIChncm91cCBpbmRleCwgaW5kZXggb2YgdGhlIGNodW5rJ3MgZmlyc3QgaW5zdGFuY2UgaW4gdGhlIGdyb3VwKSwgb3IgKElOVkFMSUQsIDApIGZvciBhbiB1bnVzZWQgY2h1bmsgc2xvdFxuQGdyb3VwKDApIEBiaW5kaW5nKDUpIHZhcjxzdG9yYWdlLCByZWFkPiBjaHVua3M6IGFycmF5PHZlYzI8dTMyPj47XG5AZ3JvdXAoMCkgQGJpbmRpbmcoNikgdmFyPHN0b3JhZ2UsIHJlYWRfd3JpdGU+IHNjcmF0Y2hJZHM6IGFycmF5PHZlYzQ8dTMyPj47XG5AZ3JvdXAoMCkgQGJpbmRpbmcoNykgdmFyPHN0b3JhZ2UsIHJlYWRfd3JpdGU+IGNodW5rQ291bnRzOiBhcnJheTx1MzI+O1xuLy8gVGhlIGxvY2FsIGJvdW5kaW5nIGJveGVzIG9mIHRoZSBkZWZvcm1lZCBpbnN0YW5jZXMgKDIgdmVjNCBwZXIgaW5zdGFuY2U6IH5taW4ueHl6IGFuZCBtYXgueHl6LCBlbmNvZGVkIGJ5XG4vLyBlbmNvZGVPcmRlcmVkRmxvYXQgaW4gV2ViR3B1VmVydGV4RGVmb3JtZXI7IGFsbCAwIGJlZm9yZSB0aGUgZmlyc3QgZGVmb3JtYXRpb24pXG5AZ3JvdXAoMCkgQGJpbmRpbmcoOCkgdmFyPHN0b3JhZ2UsIHJlYWQ+IGJvdW5kczogYXJyYXk8dmVjNDx1MzI+PjtcblxuY29uc3QgQUxXQVlTX1ZJU0lCTEU6IHUzMiA9IDF1O1xuY29uc3QgREVGT1JNRUQ6IHUzMiA9IDJ1O1xuXG5mbiBkZWNvZGVPcmRlcmVkRmxvYXQoZW5jb2RlZDogdmVjMzx1MzI+KSAtPiB2ZWMzPGYzMj4ge1xuICByZXR1cm4gYml0Y2FzdDx2ZWMzPGYzMj4+KHNlbGVjdCh+ZW5jb2RlZCwgZW5jb2RlZCAmIHZlYzM8dTMyPigweDdmZmZmZmZmdSksIChlbmNvZGVkICYgdmVjMzx1MzI+KDB4ODAwMDAwMDB1KSkgIT0gdmVjMzx1MzI+KDB1KSkpO1xufVxuXG52YXI8d29ya2dyb3VwPiBzY2FuOiBhcnJheTx1MzIsIDY0PjtcblxuZm4gZmV0Y2hTY2FsYXIoZmxvYXRJbmRleDogdTMyKSAtPiBmMzIge1xuICBsZXQgdmFsdWUgPSBkYXRhW2Zsb2F0SW5kZXggLyA0dV07XG4gIHJldHVybiB2YWx1ZVtmbG9hdEluZGV4ICUgNHVdO1xufVxuXG5mbiBpc0luc3RhbmNlVmlzaWJsZShyZWNvcmQ6IEN1bGxSZWNvcmQsIHZpZXc6IEN1bGxWaWV3KSAtPiBib29sIHtcbiAgaWYgKChyZWNvcmQuZmxhZ3MgJiBBTFdBWVNfVklTSUJMRSkgIT0gMHUpIHtcbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuICAvLyBUaGUgc2FtZSBydWxlIGFzIHRoZSBDUFUgY3VsbGluZyAoU2NlbmVHcmFwaENvbXBvbmVudC5pc1Zpc2libGUpIGFuZCB0aGUgdmVydGV4IHNoYWRlcnMgKGdldF9pc1Zpc2libGUpLlxuICBpZiAoZmV0Y2hTY2FsYXIocmVjb3JkLmlzVmlzaWJsZUluZGV4KSA8PSAwLjUpIHtcbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cbiAgaWYgKHZpZXcuaGVhZGVyLnggPCAwLjUpIHtcbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuICAvLyBBIGJpbGxib2FyZCBpcyByb3RhdGVkIHRvd2FyZCB0aGUgY2FtZXJhIGluIHRoZSB2ZXJ0ZXggc2hhZGVyLCBzbyBpdHMgd29ybGQgQUFCQiBpcyBub3Qga25vd24gaGVyZS5cbiAgaWYgKGZldGNoU2NhbGFyKHJlY29yZC5pc0JpbGxib2FyZEluZGV4KSA+IDAuNSkge1xuICAgIHJldHVybiB0cnVlO1xuICB9XG4gIHZhciBsb2NhbENlbnRlciA9IHJlY29yZC5jZW50ZXI7XG4gIHZhciBsb2NhbEV4dGVudCA9IHJlY29yZC5leHRlbnQ7XG4gIGlmICgocmVjb3JkLmZsYWdzICYgREVGT1JNRUQpICE9IDB1KSB7XG4gICAgbGV0IGVuY29kZWRNYXggPSBib3VuZHNbcmVjb3JkLmJvdW5kc1Nsb3QgKiAydSArIDF1XTtcbiAgICBpZiAoZW5jb2RlZE1heC54ID09IDB1KSB7XG4gICAgICAvLyBOb3QgZGVmb3JtZWQgeWV0LlxuICAgICAgcmV0dXJuIHRydWU7XG4gICAgfVxuICAgIGxldCBsb2NhbE1pbiA9IGRlY29kZU9yZGVyZWRGbG9hdCh+Ym91bmRzW3JlY29yZC5ib3VuZHNTbG90ICogMnVdLnh5eik7XG4gICAgbGV0IGxvY2FsTWF4ID0gZGVjb2RlT3JkZXJlZEZsb2F0KGVuY29kZWRNYXgueHl6KTtcbiAgICBsb2NhbENlbnRlciA9IChsb2NhbE1pbiArIGxvY2FsTWF4KSAqIDAuNTtcbiAgICBsb2NhbEV4dGVudCA9IChsb2NhbE1heCAtIGxvY2FsTWluKSAqIDAuNTtcbiAgfVxuICBsZXQgbSA9IG1hdDR4NDxmMzI+KFxuICAgIGRhdGFbcmVjb3JkLndvcmxkTWF0cml4SW5kZXhdLFxuICAgIGRhdGFbcmVjb3JkLndvcmxkTWF0cml4SW5kZXggKyAxdV0sXG4gICAgZGF0YVtyZWNvcmQud29ybGRNYXRyaXhJbmRleCArIDJ1XSxcbiAgICBkYXRhW3JlY29yZC53b3JsZE1hdHJpeEluZGV4ICsgM3VdXG4gICk7XG4gIC8vIFRoZSB3b3JsZCBBQUJCIG9mIHRoZSB0cmFuc2Zvcm1lZCBsb2NhbCBBQUJCICh0aGUgc2FtZSBib3ggYXMgdHJhbnNmb3JtaW5nIGl0cyA4IGNvcm5lcnMpLlxuICBsZXQgY2VudGVyID0gKG0gKiB2ZWM0PGYzMj4obG9jYWxDZW50ZXIsIDEuMCkpLnh5ejtcbiAgbGV0IGV4dGVudCA9IGFicyhtWzBdLnh5eikgKiBsb2NhbEV4dGVudC54ICsgYWJzKG1bMV0ueHl6KSAqIGxvY2FsRXh0ZW50LnkgKyBhYnMobVsyXS54eXopICogbG9jYWxFeHRlbnQuejtcbiAgbGV0IG1pblBvaW50ID0gY2VudGVyIC0gZXh0ZW50O1xuICBsZXQgbWF4UG9pbnQgPSBjZW50ZXIgKyBleHRlbnQ7XG5cbiAgLy8gVGhlIGJveCBpcyBjb21wbGV0ZWx5IG91dHNpZGUgb2YgYSBwbGFuZSBleGFjdGx5IHdoZW4gaXRzIGNvcm5lciBmYXJ0aGVzdCBhbG9uZyB0aGUgcGxhbmUgbm9ybWFsIGlzLlxuICBmb3IgKHZhciBpID0gMHU7IGkgPCA2dTsgaSA9IGkgKyAxdSkge1xuICAgIGxldCBwbGFuZSA9IHZpZXcucGxhbmVzW2ldO1xuICAgIGxldCBmYXJ0aGVzdCA9IHNlbGVjdChtaW5Qb2ludCwgbWF4UG9pbnQsIHBsYW5lLnh5eiA+PSB2ZWMzPGYzMj4oMC4wKSk7XG4gICAgaWYgKGRvdChwbGFuZS54eXosIGZhcnRoZXN0KSArIHBsYW5lLncgPCAwLjApIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gIH1cblxuICAvLyBUaGUgZnJ1c3R1bSBpcyBjb21wbGV0ZWx5IG91dHNpZGUgb2Ygb25lIG9mIHRoZSBib3ggZmFjZXMuXG4gIHZhciBvdXRNYXggPSB2ZWMzPHUzMj4oMHUpO1xuICB2YXIgb3V0TWluID0gdmVjMzx1MzI+KDB1KTtcbiAgZm9yICh2YXIgaSA9IDB1OyBpIDwgOHU7IGkgPSBpICsgMXUpIHtcbiAgICBsZXQgY29ybmVyID0gdmlldy5jb3JuZXJzW2ldLnh5ejtcbiAgICBvdXRNYXggPSBvdXRNYXggKyBzZWxlY3QodmVjMzx1MzI+KDB1KSwgdmVjMzx1MzI+KDF1KSwgY29ybmVyID4gbWF4UG9pbnQpO1xuICAgIG91dE1pbiA9IG91dE1pbiArIHNlbGVjdCh2ZWMzPHUzMj4oMHUpLCB2ZWMzPHUzMj4oMXUpLCBjb3JuZXIgPCBtaW5Qb2ludCk7XG4gIH1cbiAgaWYgKGFueShvdXRNYXggPT0gdmVjMzx1MzI+KDh1KSkgfHwgYW55KG91dE1pbiA9PSB2ZWMzPHUzMj4oOHUpKSkge1xuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuICByZXR1cm4gdHJ1ZTtcbn1cblxuQGNvbXB1dGUgQHdvcmtncm91cF9zaXplKDY0KVxuZm4gY3VsbENodW5rcyhAYnVpbHRpbih3b3JrZ3JvdXBfaWQpIHdvcmtncm91cElkOiB2ZWMzPHUzMj4sIEBidWlsdGluKGxvY2FsX2ludm9jYXRpb25faW5kZXgpIGxpZDogdTMyKSB7XG4gIC8vIGMgaXMgdW5pZm9ybSBpbiB0aGUgd29ya2dyb3VwLCBzbyB0aGlzIHJldHVybiBrZWVwcyB0aGUgYmFycmllcnMgYmVsb3cgaW4gdW5pZm9ybSBjb250cm9sIGZsb3cuXG4gIGxldCBjID0gd29ya2dyb3VwSWQueSAqIHBhcmFtcy5jaHVua3NQZXJSb3cgKyB3b3JrZ3JvdXBJZC54O1xuICBpZiAoYyA+PSBwYXJhbXMuY2h1bmtDb3VudCkge1xuICAgIHJldHVybjtcbiAgfVxuICBsZXQgY2h1bmsgPSBjaHVua3NbY107XG4gIHZhciB2aXNpYmxlID0gMHU7XG4gIHZhciBpZHMgPSB2ZWM0PHUzMj4oMHUpO1xuICB2YXIgY2h1bmtTbG90QmFzZSA9IDB1O1xuICBpZiAoY2h1bmsueCAhPSBJTlZBTElEKSB7XG4gICAgbGV0IGdyb3VwID0gZ3JvdXBzW2NodW5rLnhdO1xuICAgIGNodW5rU2xvdEJhc2UgPSBncm91cC5yYW5nZUJhc2UgKyBjaHVuay55O1xuICAgIGlmIChjaHVuay55ICsgbGlkIDwgZ3JvdXAuaW5zdGFuY2VDb3VudCkge1xuICAgICAgbGV0IHJlY29yZCA9IHJlY29yZHNbY2h1bmtTbG90QmFzZSArIGxpZF07XG4gICAgICBpZHMgPSByZWNvcmQuaWRzO1xuICAgICAgaWYgKGlzSW5zdGFuY2VWaXNpYmxlKHJlY29yZCwgdmlld3NbZ3JvdXAudmlld0luZGV4XSkpIHtcbiAgICAgICAgdmlzaWJsZSA9IDF1O1xuICAgICAgfVxuICAgIH1cbiAgfVxuICAvLyBJbmNsdXNpdmUgcHJlZml4IHN1bSBvZiB0aGUgdmlzaWJpbGl0eSAoSGlsbGlzLVN0ZWVsZSkuXG4gIHNjYW5bbGlkXSA9IHZpc2libGU7XG4gIHdvcmtncm91cEJhcnJpZXIoKTtcbiAgZm9yICh2YXIgb2Zmc2V0ID0gMXU7IG9mZnNldCA8IENIVU5LX1NJWkU7IG9mZnNldCA9IG9mZnNldCA8PCAxdSkge1xuICAgIHZhciBhZGRlbmQgPSAwdTtcbiAgICBpZiAobGlkID49IG9mZnNldCkge1xuICAgICAgYWRkZW5kID0gc2NhbltsaWQgLSBvZmZzZXRdO1xuICAgIH1cbiAgICB3b3JrZ3JvdXBCYXJyaWVyKCk7XG4gICAgc2NhbltsaWRdID0gc2NhbltsaWRdICsgYWRkZW5kO1xuICAgIHdvcmtncm91cEJhcnJpZXIoKTtcbiAgfVxuICBpZiAodmlzaWJsZSA9PSAxdSkge1xuICAgIHNjcmF0Y2hJZHNbY2h1bmtTbG90QmFzZSArIHNjYW5bbGlkXSAtIDF1XSA9IGlkcztcbiAgfVxuICBpZiAobGlkID09IENIVU5LX1NJWkUgLSAxdSkge1xuICAgIGNodW5rQ291bnRzW2NdID0gc2NhbltsaWRdO1xuICB9XG59XG5gO1xuXG4vKiogUGFzcyAyOiB0aGUgb3V0cHV0IG9mZnNldCBvZiBlYWNoIGNodW5rIGFuZCB0aGUgdmlzaWJsZSBjb3VudCBvZiBlYWNoIGdyb3VwLiAqL1xuZXhwb3J0IGNvbnN0IHByZWZpeEdyb3Vwc1dnc2wgPSAvKiB3Z3NsICovIGBcbiR7Y29tbW9uV2dzbH1cbkBncm91cCgwKSBAYmluZGluZygwKSB2YXI8dW5pZm9ybT4gcGFyYW1zOiBQYXJhbXM7XG5AZ3JvdXAoMCkgQGJpbmRpbmcoMSkgdmFyPHN0b3JhZ2UsIHJlYWQ+IGdyb3VwczogYXJyYXk8Q3VsbEdyb3VwPjtcbkBncm91cCgwKSBAYmluZGluZygyKSB2YXI8c3RvcmFnZSwgcmVhZD4gY2h1bmtDb3VudHM6IGFycmF5PHUzMj47XG5AZ3JvdXAoMCkgQGJpbmRpbmcoMykgdmFyPHN0b3JhZ2UsIHJlYWRfd3JpdGU+IGNodW5rT2Zmc2V0czogYXJyYXk8dTMyPjtcbkBncm91cCgwKSBAYmluZGluZyg0KSB2YXI8c3RvcmFnZSwgcmVhZF93cml0ZT4gdmlzaWJsZUNvdW50czogYXJyYXk8dTMyPjtcblxuQGNvbXB1dGUgQHdvcmtncm91cF9zaXplKDY0KVxuZm4gcHJlZml4R3JvdXBzKEBidWlsdGluKGdsb2JhbF9pbnZvY2F0aW9uX2lkKSBpZDogdmVjMzx1MzI+KSB7XG4gIGxldCBnID0gaWQueDtcbiAgaWYgKGcgPj0gcGFyYW1zLmdyb3VwQ291bnQpIHtcbiAgICByZXR1cm47XG4gIH1cbiAgbGV0IGdyb3VwID0gZ3JvdXBzW2ddO1xuICBsZXQgY2h1bmtDb3VudCA9IChncm91cC5pbnN0YW5jZUNvdW50ICsgQ0hVTktfU0laRSAtIDF1KSAvIENIVU5LX1NJWkU7XG4gIHZhciBzdW0gPSAwdTtcbiAgZm9yICh2YXIgayA9IDB1OyBrIDwgY2h1bmtDb3VudDsgayA9IGsgKyAxdSkge1xuICAgIGNodW5rT2Zmc2V0c1tncm91cC5jaHVua0Jhc2UgKyBrXSA9IHN1bTtcbiAgICBzdW0gPSBzdW0gKyBjaHVua0NvdW50c1tncm91cC5jaHVua0Jhc2UgKyBrXTtcbiAgfVxuICB2aXNpYmxlQ291bnRzW2ddID0gc3VtO1xufVxuYDtcblxuLyoqIFBhc3MgMzogdGhlIGNvcHkgb2YgdGhlIGNvbXBhY3RlZCBpbnN0YW5jZXMgb2YgZWFjaCBjaHVuayB0byB0aGUgdmlzaWJsZSBpbnN0YW5jZSBidWZmZXIuICovXG5leHBvcnQgY29uc3Qgc2NhdHRlcldnc2wgPSAvKiB3Z3NsICovIGBcbiR7Y29tbW9uV2dzbH1cbkBncm91cCgwKSBAYmluZGluZygwKSB2YXI8dW5pZm9ybT4gcGFyYW1zOiBQYXJhbXM7XG5AZ3JvdXAoMCkgQGJpbmRpbmcoMSkgdmFyPHN0b3JhZ2UsIHJlYWQ+IGdyb3VwczogYXJyYXk8Q3VsbEdyb3VwPjtcbkBncm91cCgwKSBAYmluZGluZygyKSB2YXI8c3RvcmFnZSwgcmVhZD4gY2h1bmtzOiBhcnJheTx2ZWMyPHUzMj4+O1xuQGdyb3VwKDApIEBiaW5kaW5nKDMpIHZhcjxzdG9yYWdlLCByZWFkPiBjaHVua0NvdW50czogYXJyYXk8dTMyPjtcbkBncm91cCgwKSBAYmluZGluZyg0KSB2YXI8c3RvcmFnZSwgcmVhZD4gY2h1bmtPZmZzZXRzOiBhcnJheTx1MzI+O1xuQGdyb3VwKDApIEBiaW5kaW5nKDUpIHZhcjxzdG9yYWdlLCByZWFkPiBzY3JhdGNoSWRzOiBhcnJheTx2ZWM0PHUzMj4+O1xuQGdyb3VwKDApIEBiaW5kaW5nKDYpIHZhcjxzdG9yYWdlLCByZWFkX3dyaXRlPiB2aXNpYmxlSWRzOiBhcnJheTx2ZWM0PHUzMj4+O1xuXG5AY29tcHV0ZSBAd29ya2dyb3VwX3NpemUoNjQpXG5mbiBzY2F0dGVyKEBidWlsdGluKHdvcmtncm91cF9pZCkgd29ya2dyb3VwSWQ6IHZlYzM8dTMyPiwgQGJ1aWx0aW4obG9jYWxfaW52b2NhdGlvbl9pbmRleCkgbGlkOiB1MzIpIHtcbiAgbGV0IGMgPSB3b3JrZ3JvdXBJZC55ICogcGFyYW1zLmNodW5rc1BlclJvdyArIHdvcmtncm91cElkLng7XG4gIGlmIChjID49IHBhcmFtcy5jaHVua0NvdW50KSB7XG4gICAgcmV0dXJuO1xuICB9XG4gIGxldCBjaHVuayA9IGNodW5rc1tjXTtcbiAgaWYgKGNodW5rLnggPT0gSU5WQUxJRCB8fCBsaWQgPj0gY2h1bmtDb3VudHNbY10pIHtcbiAgICByZXR1cm47XG4gIH1cbiAgbGV0IHJhbmdlQmFzZSA9IGdyb3Vwc1tjaHVuay54XS5yYW5nZUJhc2U7XG4gIHZpc2libGVJZHNbcmFuZ2VCYXNlICsgY2h1bmtPZmZzZXRzW2NdICsgbGlkXSA9IHNjcmF0Y2hJZHNbcmFuZ2VCYXNlICsgY2h1bmsueSArIGxpZF07XG59XG5gO1xuXG4vKipcbiAqIFBhc3MgNDogdGhlIGluc3RhbmNlIGNvdW50IG9mIGVhY2ggaW5kaXJlY3QgZHJhdywgdGhlIHZpc2libGUgY291bnQgb2YgdGhlIGRyYXcncyBncm91cC5cbiAqIFNldmVyYWwgZHJhd3Mgc2hhcmUgYSBncm91cCAodGhlIHByaW1pdGl2ZXMgb2YgYSBtZXNoIGFuZCB0aGUgZGVwdGggcHJlcGFzcykuXG4gKi9cbmV4cG9ydCBjb25zdCBmaW5hbGl6ZVdnc2wgPSAvKiB3Z3NsICovIGBcbiR7Y29tbW9uV2dzbH1cbkBncm91cCgwKSBAYmluZGluZygwKSB2YXI8dW5pZm9ybT4gcGFyYW1zOiBQYXJhbXM7XG5AZ3JvdXAoMCkgQGJpbmRpbmcoMSkgdmFyPHN0b3JhZ2UsIHJlYWQ+IHZpc2libGVDb3VudHM6IGFycmF5PHUzMj47XG5AZ3JvdXAoMCkgQGJpbmRpbmcoMikgdmFyPHN0b3JhZ2UsIHJlYWQ+IGRyYXdHcm91cHM6IGFycmF5PHUzMj47XG5AZ3JvdXAoMCkgQGJpbmRpbmcoMykgdmFyPHN0b3JhZ2UsIHJlYWRfd3JpdGU+IGFyZ3M6IGFycmF5PHUzMj47XG5cbkBjb21wdXRlIEB3b3JrZ3JvdXBfc2l6ZSg2NClcbmZuIGZpbmFsaXplKEBidWlsdGluKGdsb2JhbF9pbnZvY2F0aW9uX2lkKSBpZDogdmVjMzx1MzI+KSB7XG4gIGxldCBkID0gaWQueDtcbiAgaWYgKGQgPj0gcGFyYW1zLmRyYXdDb3VudCkge1xuICAgIHJldHVybjtcbiAgfVxuICBsZXQgZyA9IGRyYXdHcm91cHNbZF07XG4gIHZhciBjb3VudCA9IDB1O1xuICBpZiAoZyAhPSBJTlZBTElEKSB7XG4gICAgY291bnQgPSB2aXNpYmxlQ291bnRzW2ddO1xuICB9XG4gIC8vIFRoZSBpbmRpcmVjdCBhcmd1bWVudHMgYXJlIFtpbmRleENvdW50IG9yIHZlcnRleENvdW50LCBpbnN0YW5jZUNvdW50LCAuLi5dLlxuICBhcmdzW2QgKiA1dSArIDF1XSA9IGNvdW50O1xufVxuYDtcbiJdLAogICJtYXBwaW5ncyI6ICI7QUFlTyxJQUFNO0FBQUE7QUFBQSxFQUF3QjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQTJCOUIsSUFBTTtBQUFBO0FBQUEsRUFBNEI7QUFBQSxFQUN2QyxVQUFVO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUF5SkwsSUFBTTtBQUFBO0FBQUEsRUFBOEI7QUFBQSxFQUN6QyxVQUFVO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQXlCTCxJQUFNO0FBQUE7QUFBQSxFQUF5QjtBQUFBLEVBQ3BDLFVBQVU7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBNEJMLElBQU07QUFBQTtBQUFBLEVBQTBCO0FBQUEsRUFDckMsVUFBVTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTsiLAogICJuYW1lcyI6IFtdCn0K
