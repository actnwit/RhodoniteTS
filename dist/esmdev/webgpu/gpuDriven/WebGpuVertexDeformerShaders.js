// src/webgpu/gpuDriven/WebGpuVertexDeformerShaders.ts
import { Component } from "../../foundation/core/Component.js";
import { boneDecodeWgsl } from "../shaderity_shaders/common/boneDecode.js";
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
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdwdS9ncHVEcml2ZW4vV2ViR3B1VmVydGV4RGVmb3JtZXJTaGFkZXJzLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgeyBDb21wb25lbnQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvcmUvQ29tcG9uZW50JztcbmltcG9ydCB7IGJvbmVEZWNvZGVXZ3NsIH0gZnJvbSAnLi4vc2hhZGVyaXR5X3NoYWRlcnMvY29tbW9uL2JvbmVEZWNvZGUnO1xuXG4vKipcbiAqIFRoZSBkZWZvcm1hdGlvbiBjb21wdXRlIHNoYWRlci4gT25lIHdvcmtncm91cCBkZWZvcm1zIG9uZSBjaHVuazogdXAgdG8gNjQgY29uc2VjdXRpdmUgdmVydGljZXMgb2YgYSBwcmltaXRpdmUgb2YgYW5cbiAqIGluc3RhbmNlLiBFYWNoIHZlcnRleCBpcyBtb3JwaGVkIChibGVuZCBzaGFwZXMpIGFuZCB0aGVuIHNraW5uZWQsIGV4YWN0bHkgYXMgYHByb2Nlc3NHZW9tZXRyeWAgKFdHU0wpIGRvZXMgaW4gdGhlXG4gKiB2ZXJ0ZXggc2hhZGVycywgYW5kIHdyaXR0ZW4gaW4gdGhlIGxvY2FsIHNwYWNlIG9mIHRoZSBtZXNoLiBUaGUgd29ya2dyb3VwIHJlZHVjZXMgdGhlIGJvdW5kaW5nIGJveCBvZiBpdHMgdmVydGljZXNcbiAqIGFuZCBtZXJnZXMgaXQgaW50byB0aGUgYm91bmRpbmcgYm94IG9mIHRoZSBpbnN0YW5jZSB3aXRoIGF0b21pY3MgKHRoZSBvcmRlci1wcmVzZXJ2aW5nIGZsb2F0IGVuY29kaW5nKS5cbiAqL1xuZXhwb3J0IGNvbnN0IGRlZm9ybVdnc2wgPSAvKiB3Z3NsICovIGBcbiR7Ym9uZURlY29kZVdnc2wuY29kZX1cblxuc3RydWN0IERlZm9ybUNodW5rIHtcbiAgc3JjQmFzZTogdTMyLCAgICAgICAgICAgICAgIC8vIHRoZSBpbmRleCBvZiB0aGUgZmlyc3Qgc291cmNlIHZlcnRleCBvZiB0aGUgY2h1bmtcbiAgdmVydGV4Q291bnQ6IHUzMiwgICAgICAgICAgIC8vIHRoZSBudW1iZXIgb2YgdmVydGljZXMgb2YgdGhlIGNodW5rICgwIGZvciBhbiB1bnVzZWQgY2h1bmsgc2xvdClcbiAgZHN0QmFzZTogdTMyLCAgICAgICAgICAgICAgIC8vIHRoZSBpbmRleCBvZiB0aGUgZmlyc3QgZGVmb3JtZWQgdmVydGV4IG9mIHRoZSBjaHVua1xuICBib3VuZHNTbG90OiB1MzIsICAgICAgICAgICAgLy8gdGhlIGJvdW5kaW5nIGJveCBvZiB0aGUgaW5zdGFuY2VcbiAgYm9uZURhdGFMb2NhdGlvbkluZGV4OiB1MzIsIC8vIHZlYzQgaW5kZXggb2YgdGhlIGJvbmVEYXRhTG9jYXRpb24gb2YgdGhlIHNrZWxldG9uIGluIGRhdGEsIG9yIElOVkFMSURcbiAgYm9uZURhdGFJbmZvSW5kZXg6IHUzMiwgICAgIC8vIHZlYzQgaW5kZXggb2YgdGhlIGJvbmVEYXRhSW5mbyBvZiB0aGUgc2tlbGV0b24gaW4gZGF0YVxuICBtb3JwaE9mZnNldEJhc2U6IHUzMiwgICAgICAgLy8gaW5kZXggb2YgdGhlIG1vcnBoIHRhcmdldCBvZmZzZXRzIG9mIHRoZSBwcmltaXRpdmUgaW4gbW9ycGhPZmZzZXRzXG4gIG1vcnBoVGFyZ2V0Q291bnQ6IHUzMiwgICAgICAvLyB0aGUgbnVtYmVyIG9mIG1vcnBoIHRhcmdldHMgYXBwbGllZCAoMDogbm8gbW9ycGhpbmcpXG4gIG1vcnBoV2VpZ2h0QmFzZTogdTMyLCAgICAgICAvLyBpbmRleCBvZiB0aGUgd2VpZ2h0cyBvZiB0aGUgYmxlbmQgc2hhcGUgY29tcG9uZW50IGluIG1vcnBoV2VpZ2h0c1xuICBwYWQwOiB1MzIsXG4gIHBhZDE6IHUzMixcbiAgcGFkMjogdTMyLFxufVxuXG5zdHJ1Y3QgUGFyYW1zIHtcbiAgY2h1bmtDb3VudDogdTMyLFxuICBjaHVua3NQZXJSb3c6IHUzMixcbiAgcGFkMDogdTMyLFxuICBwYWQxOiB1MzIsXG59XG5cbkBncm91cCgwKSBAYmluZGluZygwKSB2YXI8c3RvcmFnZSwgcmVhZD4gZGF0YTogYXJyYXk8dmVjNDxmMzI+PjtcbkBncm91cCgwKSBAYmluZGluZygxKSB2YXI8dW5pZm9ybT4gcGFyYW1zOiBQYXJhbXM7XG4vLyA0IHZlYzQgcGVyIHZlcnRleDogW3Bvc2l0aW9uLnh5eiwgbW9ycGggdmVydGV4IGluZGV4ICh1MzIpXSwgW25vcm1hbC54eXosIDBdLCBbam9pbnRzICh1MzIpXSwgW3dlaWdodHNdXG5AZ3JvdXAoMCkgQGJpbmRpbmcoMikgdmFyPHN0b3JhZ2UsIHJlYWQ+IHNvdXJjZXM6IGFycmF5PHZlYzQ8ZjMyPj47XG5AZ3JvdXAoMCkgQGJpbmRpbmcoMykgdmFyPHN0b3JhZ2UsIHJlYWQ+IGNodW5rczogYXJyYXk8RGVmb3JtQ2h1bms+O1xuLy8gVGhlIGJ1ZmZlcnMgb2YgdGhlIG1vcnBoIHRhcmdldHMsIHNoYXJlZCB3aXRoIHRoZSB2ZXJ0ZXggc2hhZGVycyAodW5pZm9ybU1vcnBoT2Zmc2V0cywgdW5pZm9ybU1vcnBoV2VpZ2h0cylcbkBncm91cCgwKSBAYmluZGluZyg0KSB2YXI8c3RvcmFnZSwgcmVhZD4gYmxlbmRTaGFwZURhdGE6IGFycmF5PGYzMj47XG5AZ3JvdXAoMCkgQGJpbmRpbmcoNSkgdmFyPHN0b3JhZ2UsIHJlYWQ+IG1vcnBoT2Zmc2V0czogYXJyYXk8dTMyPjtcbkBncm91cCgwKSBAYmluZGluZyg2KSB2YXI8c3RvcmFnZSwgcmVhZD4gbW9ycGhXZWlnaHRzOiBhcnJheTxmMzI+O1xuLy8gMiB2ZWM0IHBlciB2ZXJ0ZXg6IFt0aGUgc2tpbm5lZCBwb3NpdGlvbiAod2l0aCB0aGUgdyBvZiB0aGUgc2tpbm5pbmcgbWF0cml4IHByb2R1Y3QpXSwgW25vcm1hbC54eXosIDBdXG5AZ3JvdXAoMCkgQGJpbmRpbmcoNykgdmFyPHN0b3JhZ2UsIHJlYWRfd3JpdGU+IGRlZm9ybWVkOiBhcnJheTx2ZWM0PGYzMj4+O1xuLy8gOCB1MzIgcGVyIGluc3RhbmNlOiBbfm1pbi54eXosIDAsIG1heC54eXosIDBdIGVuY29kZWQgYnkgZW5jb2RlT3JkZXJlZEZsb2F0XG5AZ3JvdXAoMCkgQGJpbmRpbmcoOCkgdmFyPHN0b3JhZ2UsIHJlYWRfd3JpdGU+IGJvdW5kczogYXJyYXk8YXRvbWljPHUzMj4+O1xuXG5jb25zdCBJTlZBTElEOiB1MzIgPSAweGZmZmZmZmZmdTtcbmNvbnN0IExPQ0FUSU9OX1JBRElYOiB1MzIgPSAke0NvbXBvbmVudC5fdmFyaWFibGVMZW5ndGhMb2NhdGlvblJhZGl4fXU7XG5cbnZhcjx3b3JrZ3JvdXA+IGxvY2FsQm91bmRzOiBhcnJheTxhdG9taWM8dTMyPiwgNj47XG5cbi8vIEEgdTMyIHdob3NlIHVuc2lnbmVkIG9yZGVyIGlzIHRoZSBvcmRlciBvZiB0aGUgZmxvYXRzIChHcHVEZWZvcm1SZWdpc3RyeS5lbmNvZGVPcmRlcmVkRmxvYXQpXG5mbiBlbmNvZGVPcmRlcmVkRmxvYXQodmFsdWU6IGYzMikgLT4gdTMyIHtcbiAgbGV0IGJpdHMgPSBiaXRjYXN0PHUzMj4odmFsdWUpO1xuICByZXR1cm4gc2VsZWN0KGJpdHMgfCAweDgwMDAwMDAwdSwgfmJpdHMsIChiaXRzICYgMHg4MDAwMDAwMHUpICE9IDB1KTtcbn1cblxuZm4gYm9uZU1hdHJpeChib25lRGF0YUJhc2U6IHUzMiwgam9pbnRJZHg6IHUzMiwgYm9uZURhdGFUeXBlOiBpMzIsIGJvbmVEYXRhSW5mbzogdmVjNDxmMzI+KSAtPiBtYXQ0eDQ8ZjMyPiB7XG4gIGxldCBjaHVua0NvdW50ID0gYm9uZURhdGFDaHVua0NvdW50T2ZKb2ludChib25lRGF0YVR5cGUpO1xuICBsZXQgYmFzZSA9IGJvbmVEYXRhQmFzZSArIGpvaW50SWR4ICogY2h1bmtDb3VudDtcbiAgbGV0IGMwID0gZGF0YVtiYXNlXTtcbiAgdmFyIGMxID0gdmVjNDxmMzI+KDAuMCk7XG4gIHZhciBjMiA9IHZlYzQ8ZjMyPigwLjApO1xuICBpZiAoY2h1bmtDb3VudCA+PSAydSkge1xuICAgIGMxID0gZGF0YVtiYXNlICsgMXVdO1xuICB9XG4gIGlmIChjaHVua0NvdW50ID49IDN1KSB7XG4gICAgYzIgPSBkYXRhW2Jhc2UgKyAydV07XG4gIH1cbiAgcmV0dXJuIGRlY29kZUJvbmVNYXRyaXgoYm9uZURhdGFUeXBlLCBjMCwgYzEsIGMyLCBib25lRGF0YUluZm8pO1xufVxuXG5AY29tcHV0ZSBAd29ya2dyb3VwX3NpemUoNjQpXG5mbiBkZWZvcm0oQGJ1aWx0aW4od29ya2dyb3VwX2lkKSB3b3JrZ3JvdXBJZDogdmVjMzx1MzI+LCBAYnVpbHRpbihsb2NhbF9pbnZvY2F0aW9uX2luZGV4KSBsaWQ6IHUzMikge1xuICAvLyBjIGlzIHVuaWZvcm0gaW4gdGhlIHdvcmtncm91cCwgc28gdGhpcyByZXR1cm4ga2VlcHMgdGhlIGJhcnJpZXIgYmVsb3cgaW4gdW5pZm9ybSBjb250cm9sIGZsb3cuXG4gIGxldCBjID0gd29ya2dyb3VwSWQueSAqIHBhcmFtcy5jaHVua3NQZXJSb3cgKyB3b3JrZ3JvdXBJZC54O1xuICBpZiAoYyA+PSBwYXJhbXMuY2h1bmtDb3VudCkge1xuICAgIHJldHVybjtcbiAgfVxuICBsZXQgY2h1bmsgPSBjaHVua3NbY107XG4gIGlmIChsaWQgPCBjaHVuay52ZXJ0ZXhDb3VudCkge1xuICAgIGxldCBzcmMgPSAoY2h1bmsuc3JjQmFzZSArIGxpZCkgKiA0dTtcbiAgICBsZXQgc291cmNlMCA9IHNvdXJjZXNbc3JjXTtcbiAgICB2YXIgcG9zaXRpb25JbkxvY2FsID0gc291cmNlMC54eXo7XG4gICAgdmFyIG5vcm1hbCA9IHNvdXJjZXNbc3JjICsgMXVdLnh5ejtcblxuICAgIC8vIFRoZSBtb3JwaGluZyBvZiBnZXRfcG9zaXRpb24gKFdlYkdwdVN0cmF0ZWd5QmFzaWMpXG4gICAgbGV0IHZlcnRleElkID0gYml0Y2FzdDx1MzI+KHNvdXJjZTAudyk7XG4gICAgZm9yICh2YXIgaSA9IDB1OyBpIDwgY2h1bmsubW9ycGhUYXJnZXRDb3VudDsgaSA9IGkgKyAxdSkge1xuICAgICAgbGV0IGJhc2UgPSBtb3JwaE9mZnNldHNbY2h1bmsubW9ycGhPZmZzZXRCYXNlICsgaV0gKiA0dSArIDN1ICogdmVydGV4SWQ7XG4gICAgICBsZXQgZGVsdGEgPSB2ZWMzPGYzMj4oYmxlbmRTaGFwZURhdGFbYmFzZV0sIGJsZW5kU2hhcGVEYXRhW2Jhc2UgKyAxdV0sIGJsZW5kU2hhcGVEYXRhW2Jhc2UgKyAydV0pO1xuICAgICAgcG9zaXRpb25JbkxvY2FsICs9IGRlbHRhICogbW9ycGhXZWlnaHRzW2NodW5rLm1vcnBoV2VpZ2h0QmFzZSArIGldO1xuICAgIH1cblxuICAgIC8vIFRoZSBza2lubmluZyBvZiBwcm9jZXNzR2VvbWV0cnlcbiAgICB2YXIgcG9zaXRpb24gPSB2ZWM0PGYzMj4ocG9zaXRpb25JbkxvY2FsLCAxLjApO1xuICAgIGlmIChjaHVuay5ib25lRGF0YUxvY2F0aW9uSW5kZXggIT0gSU5WQUxJRCkge1xuICAgICAgbGV0IGxvY2F0aW9uID0gZGF0YVtjaHVuay5ib25lRGF0YUxvY2F0aW9uSW5kZXhdO1xuICAgICAgbGV0IGJvbmVEYXRhQmFzZSA9IHUzMihsb2NhdGlvbi54KSAqIExPQ0FUSU9OX1JBRElYICsgdTMyKGxvY2F0aW9uLnkpO1xuICAgICAgbGV0IGJvbmVEYXRhSW5mbyA9IGRhdGFbY2h1bmsuYm9uZURhdGFJbmZvSW5kZXhdO1xuICAgICAgbGV0IGJvbmVEYXRhVHlwZSA9IGkzMihib25lRGF0YUluZm8udyArIDAuNSk7XG4gICAgICBsZXQgam9pbnQgPSBiaXRjYXN0PHZlYzQ8dTMyPj4oc291cmNlc1tzcmMgKyAydV0pO1xuICAgICAgbGV0IHdlaWdodCA9IHNvdXJjZXNbc3JjICsgM3VdO1xuICAgICAgdmFyIHNraW5NYXQ6IG1hdDR4NDxmMzI+ID0gd2VpZ2h0LnggKiBib25lTWF0cml4KGJvbmVEYXRhQmFzZSwgam9pbnQueCwgYm9uZURhdGFUeXBlLCBib25lRGF0YUluZm8pO1xuICAgICAgc2tpbk1hdCArPSB3ZWlnaHQueSAqIGJvbmVNYXRyaXgoYm9uZURhdGFCYXNlLCBqb2ludC55LCBib25lRGF0YVR5cGUsIGJvbmVEYXRhSW5mbyk7XG4gICAgICBza2luTWF0ICs9IHdlaWdodC56ICogYm9uZU1hdHJpeChib25lRGF0YUJhc2UsIGpvaW50LnosIGJvbmVEYXRhVHlwZSwgYm9uZURhdGFJbmZvKTtcbiAgICAgIHNraW5NYXQgKz0gd2VpZ2h0LncgKiBib25lTWF0cml4KGJvbmVEYXRhQmFzZSwgam9pbnQudywgYm9uZURhdGFUeXBlLCBib25lRGF0YUluZm8pO1xuICAgICAgcG9zaXRpb24gPSBza2luTWF0ICogcG9zaXRpb247XG4gICAgICBub3JtYWwgPSB0b05vcm1hbE1hdHJpeChza2luTWF0KSAqIG5vcm1hbDtcbiAgICB9XG5cbiAgICBsZXQgZHN0ID0gKGNodW5rLmRzdEJhc2UgKyBsaWQpICogMnU7XG4gICAgZGVmb3JtZWRbZHN0XSA9IHBvc2l0aW9uO1xuICAgIGRlZm9ybWVkW2RzdCArIDF1XSA9IHZlYzQ8ZjMyPihub3JtYWwsIDAuMCk7XG5cbiAgICAvLyBUaGUgdmVydGV4IHNoYWRlcnMgdHJhbnNmb3JtIHRoZSBob21vZ2VuZW91cyBwb3NpdGlvbiwgc28gdGhlIGJvdW5kcyBhcmUgdGhvc2Ugb2YgdGhlIHByb2plY3RlZCBwb2ludC5cbiAgICBsZXQgcG9pbnQgPSBzZWxlY3QocG9zaXRpb24ueHl6LCBwb3NpdGlvbi54eXogLyBwb3NpdGlvbi53LCBwb3NpdGlvbi53ICE9IDAuMCk7XG4gICAgYXRvbWljTWF4KCZsb2NhbEJvdW5kc1swXSwgfmVuY29kZU9yZGVyZWRGbG9hdChwb2ludC54KSk7XG4gICAgYXRvbWljTWF4KCZsb2NhbEJvdW5kc1sxXSwgfmVuY29kZU9yZGVyZWRGbG9hdChwb2ludC55KSk7XG4gICAgYXRvbWljTWF4KCZsb2NhbEJvdW5kc1syXSwgfmVuY29kZU9yZGVyZWRGbG9hdChwb2ludC56KSk7XG4gICAgYXRvbWljTWF4KCZsb2NhbEJvdW5kc1szXSwgZW5jb2RlT3JkZXJlZEZsb2F0KHBvaW50LngpKTtcbiAgICBhdG9taWNNYXgoJmxvY2FsQm91bmRzWzRdLCBlbmNvZGVPcmRlcmVkRmxvYXQocG9pbnQueSkpO1xuICAgIGF0b21pY01heCgmbG9jYWxCb3VuZHNbNV0sIGVuY29kZU9yZGVyZWRGbG9hdChwb2ludC56KSk7XG4gIH1cbiAgd29ya2dyb3VwQmFycmllcigpO1xuICBpZiAobGlkIDwgNnUgJiYgY2h1bmsudmVydGV4Q291bnQgPiAwdSkge1xuICAgIGxldCBzbG90ID0gY2h1bmsuYm91bmRzU2xvdCAqIDh1ICsgc2VsZWN0KGxpZCwgbGlkICsgMXUsIGxpZCA+PSAzdSk7XG4gICAgYXRvbWljTWF4KCZib3VuZHNbc2xvdF0sIGF0b21pY0xvYWQoJmxvY2FsQm91bmRzW2xpZF0pKTtcbiAgfVxufVxuYDtcbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBQSxTQUFTLGlCQUFpQjtBQUMxQixTQUFTLHNCQUFzQjtBQVF4QixJQUFNO0FBQUE7QUFBQSxFQUF3QjtBQUFBLEVBQ25DLGVBQWUsSUFBSTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSw4QkF1Q1MsVUFBVSw0QkFBNEI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7IiwKICAibmFtZXMiOiBbXQp9Cg==
