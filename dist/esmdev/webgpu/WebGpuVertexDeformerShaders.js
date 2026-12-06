// src/webgpu/WebGpuVertexDeformerShaders.ts
import { Component } from "../foundation/core/Component.js";
import { boneDecodeWgsl } from "./shaderity_shaders/common/boneDecode.js";
var deformWgsl = (
  /* wgsl */
  `
${boneDecodeWgsl.code}

struct DeformChunk {
  srcBase: u32,               // the index of the first source vertex of the chunk
  vertexCount: u32,           // the number of vertices of the chunk (0 for an unused chunk slot)
  dstBase: u32,               // the index of the first deformed vertex of the chunk
  boundsSlot: u32,            // the bounding box of the instance
  boneDataLocationIndex: u32, // vec4 index of the boneDataLocation of the skeleton in data, or INVALID
  boneDataInfoIndex: u32,     // vec4 index of the boneDataInfo of the skeleton in data
  morphOffsetBase: u32,       // index of the morph target offsets of the primitive in morphOffsets
  morphTargetCount: u32,      // the number of morph targets applied (0: no morphing)
  morphWeightBase: u32,       // index of the weights of the blend shape component in morphWeights
  pad0: u32,
  pad1: u32,
  pad2: u32,
}

struct Params {
  chunkCount: u32,
  chunksPerRow: u32,
  pad0: u32,
  pad1: u32,
}

@group(0) @binding(0) var<storage, read> data: array<vec4<f32>>;
@group(0) @binding(1) var<uniform> params: Params;
// 4 vec4 per vertex: [position.xyz, morph vertex index (u32)], [normal.xyz, 0], [joints (u32)], [weights]
@group(0) @binding(2) var<storage, read> sources: array<vec4<f32>>;
@group(0) @binding(3) var<storage, read> chunks: array<DeformChunk>;
// The buffers of the morph targets, shared with the vertex shaders (uniformMorphOffsets, uniformMorphWeights)
@group(0) @binding(4) var<storage, read> blendShapeData: array<f32>;
@group(0) @binding(5) var<storage, read> morphOffsets: array<u32>;
@group(0) @binding(6) var<storage, read> morphWeights: array<f32>;
// 2 vec4 per vertex: [the skinned position (with the w of the skinning matrix product)], [normal.xyz, 0]
@group(0) @binding(7) var<storage, read_write> deformed: array<vec4<f32>>;
// 8 u32 per instance: [~min.xyz, 0, max.xyz, 0] encoded by encodeOrderedFloat
@group(0) @binding(8) var<storage, read_write> bounds: array<atomic<u32>>;

const INVALID: u32 = 0xffffffffu;
const LOCATION_RADIX: u32 = ${Component._variableLengthLocationRadix}u;

var<workgroup> localBounds: array<atomic<u32>, 6>;

// A u32 whose unsigned order is the order of the floats (GpuDeformRegistry.encodeOrderedFloat)
fn encodeOrderedFloat(value: f32) -> u32 {
  let bits = bitcast<u32>(value);
  return select(bits | 0x80000000u, ~bits, (bits & 0x80000000u) != 0u);
}

fn boneMatrix(boneDataBase: u32, jointIdx: u32, boneDataType: i32, boneDataInfo: vec4<f32>) -> mat4x4<f32> {
  let chunkCount = boneDataChunkCountOfJoint(boneDataType);
  let base = boneDataBase + jointIdx * chunkCount;
  let c0 = data[base];
  var c1 = vec4<f32>(0.0);
  var c2 = vec4<f32>(0.0);
  if (chunkCount >= 2u) {
    c1 = data[base + 1u];
  }
  if (chunkCount >= 3u) {
    c2 = data[base + 2u];
  }
  return decodeBoneMatrix(boneDataType, c0, c1, c2, boneDataInfo);
}

@compute @workgroup_size(64)
fn deform(@builtin(workgroup_id) workgroupId: vec3<u32>, @builtin(local_invocation_index) lid: u32) {
  // c is uniform in the workgroup, so this return keeps the barrier below in uniform control flow.
  let c = workgroupId.y * params.chunksPerRow + workgroupId.x;
  if (c >= params.chunkCount) {
    return;
  }
  let chunk = chunks[c];
  if (lid < chunk.vertexCount) {
    let src = (chunk.srcBase + lid) * 4u;
    let source0 = sources[src];
    var positionInLocal = source0.xyz;
    var normal = sources[src + 1u].xyz;

    // The morphing of get_position (WebGpuStrategyBasic)
    let vertexId = bitcast<u32>(source0.w);
    for (var i = 0u; i < chunk.morphTargetCount; i = i + 1u) {
      let base = morphOffsets[chunk.morphOffsetBase + i] * 4u + 3u * vertexId;
      let delta = vec3<f32>(blendShapeData[base], blendShapeData[base + 1u], blendShapeData[base + 2u]);
      positionInLocal += delta * morphWeights[chunk.morphWeightBase + i];
    }

    // The skinning of processGeometry
    var position = vec4<f32>(positionInLocal, 1.0);
    if (chunk.boneDataLocationIndex != INVALID) {
      let location = data[chunk.boneDataLocationIndex];
      let boneDataBase = u32(location.x) * LOCATION_RADIX + u32(location.y);
      let boneDataInfo = data[chunk.boneDataInfoIndex];
      let boneDataType = i32(boneDataInfo.w + 0.5);
      let joint = bitcast<vec4<u32>>(sources[src + 2u]);
      let weight = sources[src + 3u];
      var skinMat: mat4x4<f32> = weight.x * boneMatrix(boneDataBase, joint.x, boneDataType, boneDataInfo);
      skinMat += weight.y * boneMatrix(boneDataBase, joint.y, boneDataType, boneDataInfo);
      skinMat += weight.z * boneMatrix(boneDataBase, joint.z, boneDataType, boneDataInfo);
      skinMat += weight.w * boneMatrix(boneDataBase, joint.w, boneDataType, boneDataInfo);
      position = skinMat * position;
      normal = toNormalMatrix(skinMat) * normal;
    }

    let dst = (chunk.dstBase + lid) * 2u;
    deformed[dst] = position;
    deformed[dst + 1u] = vec4<f32>(normal, 0.0);

    // The vertex shaders transform the homogeneous position, so the bounds are those of the projected point.
    let point = select(position.xyz, position.xyz / position.w, position.w != 0.0);
    atomicMax(&localBounds[0], ~encodeOrderedFloat(point.x));
    atomicMax(&localBounds[1], ~encodeOrderedFloat(point.y));
    atomicMax(&localBounds[2], ~encodeOrderedFloat(point.z));
    atomicMax(&localBounds[3], encodeOrderedFloat(point.x));
    atomicMax(&localBounds[4], encodeOrderedFloat(point.y));
    atomicMax(&localBounds[5], encodeOrderedFloat(point.z));
  }
  workgroupBarrier();
  if (lid < 6u && chunk.vertexCount > 0u) {
    let slot = chunk.boundsSlot * 8u + select(lid, lid + 1u, lid >= 3u);
    atomicMax(&bounds[slot], atomicLoad(&localBounds[lid]));
  }
}
`
);
export {
  deformWgsl
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vc3JjL3dlYmdwdS9XZWJHcHVWZXJ0ZXhEZWZvcm1lclNoYWRlcnMudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7IENvbXBvbmVudCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29yZS9Db21wb25lbnQnO1xuaW1wb3J0IHsgYm9uZURlY29kZVdnc2wgfSBmcm9tICcuL3NoYWRlcml0eV9zaGFkZXJzL2NvbW1vbi9ib25lRGVjb2RlJztcblxuLyoqXG4gKiBUaGUgZGVmb3JtYXRpb24gY29tcHV0ZSBzaGFkZXIuIE9uZSB3b3JrZ3JvdXAgZGVmb3JtcyBvbmUgY2h1bms6IHVwIHRvIDY0IGNvbnNlY3V0aXZlIHZlcnRpY2VzIG9mIGEgcHJpbWl0aXZlIG9mIGFuXG4gKiBpbnN0YW5jZS4gRWFjaCB2ZXJ0ZXggaXMgbW9ycGhlZCAoYmxlbmQgc2hhcGVzKSBhbmQgdGhlbiBza2lubmVkLCBleGFjdGx5IGFzIGBwcm9jZXNzR2VvbWV0cnlgIChXR1NMKSBkb2VzIGluIHRoZVxuICogdmVydGV4IHNoYWRlcnMsIGFuZCB3cml0dGVuIGluIHRoZSBsb2NhbCBzcGFjZSBvZiB0aGUgbWVzaC4gVGhlIHdvcmtncm91cCByZWR1Y2VzIHRoZSBib3VuZGluZyBib3ggb2YgaXRzIHZlcnRpY2VzXG4gKiBhbmQgbWVyZ2VzIGl0IGludG8gdGhlIGJvdW5kaW5nIGJveCBvZiB0aGUgaW5zdGFuY2Ugd2l0aCBhdG9taWNzICh0aGUgb3JkZXItcHJlc2VydmluZyBmbG9hdCBlbmNvZGluZykuXG4gKi9cbmV4cG9ydCBjb25zdCBkZWZvcm1XZ3NsID0gLyogd2dzbCAqLyBgXG4ke2JvbmVEZWNvZGVXZ3NsLmNvZGV9XG5cbnN0cnVjdCBEZWZvcm1DaHVuayB7XG4gIHNyY0Jhc2U6IHUzMiwgICAgICAgICAgICAgICAvLyB0aGUgaW5kZXggb2YgdGhlIGZpcnN0IHNvdXJjZSB2ZXJ0ZXggb2YgdGhlIGNodW5rXG4gIHZlcnRleENvdW50OiB1MzIsICAgICAgICAgICAvLyB0aGUgbnVtYmVyIG9mIHZlcnRpY2VzIG9mIHRoZSBjaHVuayAoMCBmb3IgYW4gdW51c2VkIGNodW5rIHNsb3QpXG4gIGRzdEJhc2U6IHUzMiwgICAgICAgICAgICAgICAvLyB0aGUgaW5kZXggb2YgdGhlIGZpcnN0IGRlZm9ybWVkIHZlcnRleCBvZiB0aGUgY2h1bmtcbiAgYm91bmRzU2xvdDogdTMyLCAgICAgICAgICAgIC8vIHRoZSBib3VuZGluZyBib3ggb2YgdGhlIGluc3RhbmNlXG4gIGJvbmVEYXRhTG9jYXRpb25JbmRleDogdTMyLCAvLyB2ZWM0IGluZGV4IG9mIHRoZSBib25lRGF0YUxvY2F0aW9uIG9mIHRoZSBza2VsZXRvbiBpbiBkYXRhLCBvciBJTlZBTElEXG4gIGJvbmVEYXRhSW5mb0luZGV4OiB1MzIsICAgICAvLyB2ZWM0IGluZGV4IG9mIHRoZSBib25lRGF0YUluZm8gb2YgdGhlIHNrZWxldG9uIGluIGRhdGFcbiAgbW9ycGhPZmZzZXRCYXNlOiB1MzIsICAgICAgIC8vIGluZGV4IG9mIHRoZSBtb3JwaCB0YXJnZXQgb2Zmc2V0cyBvZiB0aGUgcHJpbWl0aXZlIGluIG1vcnBoT2Zmc2V0c1xuICBtb3JwaFRhcmdldENvdW50OiB1MzIsICAgICAgLy8gdGhlIG51bWJlciBvZiBtb3JwaCB0YXJnZXRzIGFwcGxpZWQgKDA6IG5vIG1vcnBoaW5nKVxuICBtb3JwaFdlaWdodEJhc2U6IHUzMiwgICAgICAgLy8gaW5kZXggb2YgdGhlIHdlaWdodHMgb2YgdGhlIGJsZW5kIHNoYXBlIGNvbXBvbmVudCBpbiBtb3JwaFdlaWdodHNcbiAgcGFkMDogdTMyLFxuICBwYWQxOiB1MzIsXG4gIHBhZDI6IHUzMixcbn1cblxuc3RydWN0IFBhcmFtcyB7XG4gIGNodW5rQ291bnQ6IHUzMixcbiAgY2h1bmtzUGVyUm93OiB1MzIsXG4gIHBhZDA6IHUzMixcbiAgcGFkMTogdTMyLFxufVxuXG5AZ3JvdXAoMCkgQGJpbmRpbmcoMCkgdmFyPHN0b3JhZ2UsIHJlYWQ+IGRhdGE6IGFycmF5PHZlYzQ8ZjMyPj47XG5AZ3JvdXAoMCkgQGJpbmRpbmcoMSkgdmFyPHVuaWZvcm0+IHBhcmFtczogUGFyYW1zO1xuLy8gNCB2ZWM0IHBlciB2ZXJ0ZXg6IFtwb3NpdGlvbi54eXosIG1vcnBoIHZlcnRleCBpbmRleCAodTMyKV0sIFtub3JtYWwueHl6LCAwXSwgW2pvaW50cyAodTMyKV0sIFt3ZWlnaHRzXVxuQGdyb3VwKDApIEBiaW5kaW5nKDIpIHZhcjxzdG9yYWdlLCByZWFkPiBzb3VyY2VzOiBhcnJheTx2ZWM0PGYzMj4+O1xuQGdyb3VwKDApIEBiaW5kaW5nKDMpIHZhcjxzdG9yYWdlLCByZWFkPiBjaHVua3M6IGFycmF5PERlZm9ybUNodW5rPjtcbi8vIFRoZSBidWZmZXJzIG9mIHRoZSBtb3JwaCB0YXJnZXRzLCBzaGFyZWQgd2l0aCB0aGUgdmVydGV4IHNoYWRlcnMgKHVuaWZvcm1Nb3JwaE9mZnNldHMsIHVuaWZvcm1Nb3JwaFdlaWdodHMpXG5AZ3JvdXAoMCkgQGJpbmRpbmcoNCkgdmFyPHN0b3JhZ2UsIHJlYWQ+IGJsZW5kU2hhcGVEYXRhOiBhcnJheTxmMzI+O1xuQGdyb3VwKDApIEBiaW5kaW5nKDUpIHZhcjxzdG9yYWdlLCByZWFkPiBtb3JwaE9mZnNldHM6IGFycmF5PHUzMj47XG5AZ3JvdXAoMCkgQGJpbmRpbmcoNikgdmFyPHN0b3JhZ2UsIHJlYWQ+IG1vcnBoV2VpZ2h0czogYXJyYXk8ZjMyPjtcbi8vIDIgdmVjNCBwZXIgdmVydGV4OiBbdGhlIHNraW5uZWQgcG9zaXRpb24gKHdpdGggdGhlIHcgb2YgdGhlIHNraW5uaW5nIG1hdHJpeCBwcm9kdWN0KV0sIFtub3JtYWwueHl6LCAwXVxuQGdyb3VwKDApIEBiaW5kaW5nKDcpIHZhcjxzdG9yYWdlLCByZWFkX3dyaXRlPiBkZWZvcm1lZDogYXJyYXk8dmVjNDxmMzI+Pjtcbi8vIDggdTMyIHBlciBpbnN0YW5jZTogW35taW4ueHl6LCAwLCBtYXgueHl6LCAwXSBlbmNvZGVkIGJ5IGVuY29kZU9yZGVyZWRGbG9hdFxuQGdyb3VwKDApIEBiaW5kaW5nKDgpIHZhcjxzdG9yYWdlLCByZWFkX3dyaXRlPiBib3VuZHM6IGFycmF5PGF0b21pYzx1MzI+PjtcblxuY29uc3QgSU5WQUxJRDogdTMyID0gMHhmZmZmZmZmZnU7XG5jb25zdCBMT0NBVElPTl9SQURJWDogdTMyID0gJHtDb21wb25lbnQuX3ZhcmlhYmxlTGVuZ3RoTG9jYXRpb25SYWRpeH11O1xuXG52YXI8d29ya2dyb3VwPiBsb2NhbEJvdW5kczogYXJyYXk8YXRvbWljPHUzMj4sIDY+O1xuXG4vLyBBIHUzMiB3aG9zZSB1bnNpZ25lZCBvcmRlciBpcyB0aGUgb3JkZXIgb2YgdGhlIGZsb2F0cyAoR3B1RGVmb3JtUmVnaXN0cnkuZW5jb2RlT3JkZXJlZEZsb2F0KVxuZm4gZW5jb2RlT3JkZXJlZEZsb2F0KHZhbHVlOiBmMzIpIC0+IHUzMiB7XG4gIGxldCBiaXRzID0gYml0Y2FzdDx1MzI+KHZhbHVlKTtcbiAgcmV0dXJuIHNlbGVjdChiaXRzIHwgMHg4MDAwMDAwMHUsIH5iaXRzLCAoYml0cyAmIDB4ODAwMDAwMDB1KSAhPSAwdSk7XG59XG5cbmZuIGJvbmVNYXRyaXgoYm9uZURhdGFCYXNlOiB1MzIsIGpvaW50SWR4OiB1MzIsIGJvbmVEYXRhVHlwZTogaTMyLCBib25lRGF0YUluZm86IHZlYzQ8ZjMyPikgLT4gbWF0NHg0PGYzMj4ge1xuICBsZXQgY2h1bmtDb3VudCA9IGJvbmVEYXRhQ2h1bmtDb3VudE9mSm9pbnQoYm9uZURhdGFUeXBlKTtcbiAgbGV0IGJhc2UgPSBib25lRGF0YUJhc2UgKyBqb2ludElkeCAqIGNodW5rQ291bnQ7XG4gIGxldCBjMCA9IGRhdGFbYmFzZV07XG4gIHZhciBjMSA9IHZlYzQ8ZjMyPigwLjApO1xuICB2YXIgYzIgPSB2ZWM0PGYzMj4oMC4wKTtcbiAgaWYgKGNodW5rQ291bnQgPj0gMnUpIHtcbiAgICBjMSA9IGRhdGFbYmFzZSArIDF1XTtcbiAgfVxuICBpZiAoY2h1bmtDb3VudCA+PSAzdSkge1xuICAgIGMyID0gZGF0YVtiYXNlICsgMnVdO1xuICB9XG4gIHJldHVybiBkZWNvZGVCb25lTWF0cml4KGJvbmVEYXRhVHlwZSwgYzAsIGMxLCBjMiwgYm9uZURhdGFJbmZvKTtcbn1cblxuQGNvbXB1dGUgQHdvcmtncm91cF9zaXplKDY0KVxuZm4gZGVmb3JtKEBidWlsdGluKHdvcmtncm91cF9pZCkgd29ya2dyb3VwSWQ6IHZlYzM8dTMyPiwgQGJ1aWx0aW4obG9jYWxfaW52b2NhdGlvbl9pbmRleCkgbGlkOiB1MzIpIHtcbiAgLy8gYyBpcyB1bmlmb3JtIGluIHRoZSB3b3JrZ3JvdXAsIHNvIHRoaXMgcmV0dXJuIGtlZXBzIHRoZSBiYXJyaWVyIGJlbG93IGluIHVuaWZvcm0gY29udHJvbCBmbG93LlxuICBsZXQgYyA9IHdvcmtncm91cElkLnkgKiBwYXJhbXMuY2h1bmtzUGVyUm93ICsgd29ya2dyb3VwSWQueDtcbiAgaWYgKGMgPj0gcGFyYW1zLmNodW5rQ291bnQpIHtcbiAgICByZXR1cm47XG4gIH1cbiAgbGV0IGNodW5rID0gY2h1bmtzW2NdO1xuICBpZiAobGlkIDwgY2h1bmsudmVydGV4Q291bnQpIHtcbiAgICBsZXQgc3JjID0gKGNodW5rLnNyY0Jhc2UgKyBsaWQpICogNHU7XG4gICAgbGV0IHNvdXJjZTAgPSBzb3VyY2VzW3NyY107XG4gICAgdmFyIHBvc2l0aW9uSW5Mb2NhbCA9IHNvdXJjZTAueHl6O1xuICAgIHZhciBub3JtYWwgPSBzb3VyY2VzW3NyYyArIDF1XS54eXo7XG5cbiAgICAvLyBUaGUgbW9ycGhpbmcgb2YgZ2V0X3Bvc2l0aW9uIChXZWJHcHVTdHJhdGVneUJhc2ljKVxuICAgIGxldCB2ZXJ0ZXhJZCA9IGJpdGNhc3Q8dTMyPihzb3VyY2UwLncpO1xuICAgIGZvciAodmFyIGkgPSAwdTsgaSA8IGNodW5rLm1vcnBoVGFyZ2V0Q291bnQ7IGkgPSBpICsgMXUpIHtcbiAgICAgIGxldCBiYXNlID0gbW9ycGhPZmZzZXRzW2NodW5rLm1vcnBoT2Zmc2V0QmFzZSArIGldICogNHUgKyAzdSAqIHZlcnRleElkO1xuICAgICAgbGV0IGRlbHRhID0gdmVjMzxmMzI+KGJsZW5kU2hhcGVEYXRhW2Jhc2VdLCBibGVuZFNoYXBlRGF0YVtiYXNlICsgMXVdLCBibGVuZFNoYXBlRGF0YVtiYXNlICsgMnVdKTtcbiAgICAgIHBvc2l0aW9uSW5Mb2NhbCArPSBkZWx0YSAqIG1vcnBoV2VpZ2h0c1tjaHVuay5tb3JwaFdlaWdodEJhc2UgKyBpXTtcbiAgICB9XG5cbiAgICAvLyBUaGUgc2tpbm5pbmcgb2YgcHJvY2Vzc0dlb21ldHJ5XG4gICAgdmFyIHBvc2l0aW9uID0gdmVjNDxmMzI+KHBvc2l0aW9uSW5Mb2NhbCwgMS4wKTtcbiAgICBpZiAoY2h1bmsuYm9uZURhdGFMb2NhdGlvbkluZGV4ICE9IElOVkFMSUQpIHtcbiAgICAgIGxldCBsb2NhdGlvbiA9IGRhdGFbY2h1bmsuYm9uZURhdGFMb2NhdGlvbkluZGV4XTtcbiAgICAgIGxldCBib25lRGF0YUJhc2UgPSB1MzIobG9jYXRpb24ueCkgKiBMT0NBVElPTl9SQURJWCArIHUzMihsb2NhdGlvbi55KTtcbiAgICAgIGxldCBib25lRGF0YUluZm8gPSBkYXRhW2NodW5rLmJvbmVEYXRhSW5mb0luZGV4XTtcbiAgICAgIGxldCBib25lRGF0YVR5cGUgPSBpMzIoYm9uZURhdGFJbmZvLncgKyAwLjUpO1xuICAgICAgbGV0IGpvaW50ID0gYml0Y2FzdDx2ZWM0PHUzMj4+KHNvdXJjZXNbc3JjICsgMnVdKTtcbiAgICAgIGxldCB3ZWlnaHQgPSBzb3VyY2VzW3NyYyArIDN1XTtcbiAgICAgIHZhciBza2luTWF0OiBtYXQ0eDQ8ZjMyPiA9IHdlaWdodC54ICogYm9uZU1hdHJpeChib25lRGF0YUJhc2UsIGpvaW50LngsIGJvbmVEYXRhVHlwZSwgYm9uZURhdGFJbmZvKTtcbiAgICAgIHNraW5NYXQgKz0gd2VpZ2h0LnkgKiBib25lTWF0cml4KGJvbmVEYXRhQmFzZSwgam9pbnQueSwgYm9uZURhdGFUeXBlLCBib25lRGF0YUluZm8pO1xuICAgICAgc2tpbk1hdCArPSB3ZWlnaHQueiAqIGJvbmVNYXRyaXgoYm9uZURhdGFCYXNlLCBqb2ludC56LCBib25lRGF0YVR5cGUsIGJvbmVEYXRhSW5mbyk7XG4gICAgICBza2luTWF0ICs9IHdlaWdodC53ICogYm9uZU1hdHJpeChib25lRGF0YUJhc2UsIGpvaW50LncsIGJvbmVEYXRhVHlwZSwgYm9uZURhdGFJbmZvKTtcbiAgICAgIHBvc2l0aW9uID0gc2tpbk1hdCAqIHBvc2l0aW9uO1xuICAgICAgbm9ybWFsID0gdG9Ob3JtYWxNYXRyaXgoc2tpbk1hdCkgKiBub3JtYWw7XG4gICAgfVxuXG4gICAgbGV0IGRzdCA9IChjaHVuay5kc3RCYXNlICsgbGlkKSAqIDJ1O1xuICAgIGRlZm9ybWVkW2RzdF0gPSBwb3NpdGlvbjtcbiAgICBkZWZvcm1lZFtkc3QgKyAxdV0gPSB2ZWM0PGYzMj4obm9ybWFsLCAwLjApO1xuXG4gICAgLy8gVGhlIHZlcnRleCBzaGFkZXJzIHRyYW5zZm9ybSB0aGUgaG9tb2dlbmVvdXMgcG9zaXRpb24sIHNvIHRoZSBib3VuZHMgYXJlIHRob3NlIG9mIHRoZSBwcm9qZWN0ZWQgcG9pbnQuXG4gICAgbGV0IHBvaW50ID0gc2VsZWN0KHBvc2l0aW9uLnh5eiwgcG9zaXRpb24ueHl6IC8gcG9zaXRpb24udywgcG9zaXRpb24udyAhPSAwLjApO1xuICAgIGF0b21pY01heCgmbG9jYWxCb3VuZHNbMF0sIH5lbmNvZGVPcmRlcmVkRmxvYXQocG9pbnQueCkpO1xuICAgIGF0b21pY01heCgmbG9jYWxCb3VuZHNbMV0sIH5lbmNvZGVPcmRlcmVkRmxvYXQocG9pbnQueSkpO1xuICAgIGF0b21pY01heCgmbG9jYWxCb3VuZHNbMl0sIH5lbmNvZGVPcmRlcmVkRmxvYXQocG9pbnQueikpO1xuICAgIGF0b21pY01heCgmbG9jYWxCb3VuZHNbM10sIGVuY29kZU9yZGVyZWRGbG9hdChwb2ludC54KSk7XG4gICAgYXRvbWljTWF4KCZsb2NhbEJvdW5kc1s0XSwgZW5jb2RlT3JkZXJlZEZsb2F0KHBvaW50LnkpKTtcbiAgICBhdG9taWNNYXgoJmxvY2FsQm91bmRzWzVdLCBlbmNvZGVPcmRlcmVkRmxvYXQocG9pbnQueikpO1xuICB9XG4gIHdvcmtncm91cEJhcnJpZXIoKTtcbiAgaWYgKGxpZCA8IDZ1ICYmIGNodW5rLnZlcnRleENvdW50ID4gMHUpIHtcbiAgICBsZXQgc2xvdCA9IGNodW5rLmJvdW5kc1Nsb3QgKiA4dSArIHNlbGVjdChsaWQsIGxpZCArIDF1LCBsaWQgPj0gM3UpO1xuICAgIGF0b21pY01heCgmYm91bmRzW3Nsb3RdLCBhdG9taWNMb2FkKCZsb2NhbEJvdW5kc1tsaWRdKSk7XG4gIH1cbn1cbmA7XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUEsU0FBUyxpQkFBaUI7QUFDMUIsU0FBUyxzQkFBc0I7QUFReEIsSUFBTTtBQUFBO0FBQUEsRUFBd0I7QUFBQSxFQUNuQyxlQUFlLElBQUk7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsOEJBdUNTLFVBQVUsNEJBQTRCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBOyIsCiAgIm5hbWVzIjogW10KfQo=
