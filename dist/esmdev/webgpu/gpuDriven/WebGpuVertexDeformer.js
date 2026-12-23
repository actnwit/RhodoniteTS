// src/webgpu/gpuDriven/WebGpuVertexDeformer.ts
import { BlendShapeComponent } from "../../foundation/components/BlendShape/BlendShapeComponent.js";
import { SkeletalComponent } from "../../foundation/components/Skeletal/SkeletalComponent.js";
import { Component } from "../../foundation/core/Component.js";
import { Mesh } from "../../foundation/geometry/Mesh.js";
import { Primitive } from "../../foundation/geometry/Primitive.js";
import { AttributeReader } from "../buffers/AttributeReader.js";
import { DirtySpan } from "../resources/DirtySpan.js";
import {
  GpuDeformChunkSize,
  GpuDeformRegistry
} from "./GpuDeformRegistry.js";
import { deformWgsl } from "./WebGpuVertexDeformerShaders.js";
var MaxWorkgroupsPerDimension = 65535;
var SourceVertexByteSize = 64;
var SourceVertexWordSize = SourceVertexByteSize / 4;
var DeformedVertexByteSize = 32;
var DeformBoundsByteSize = 32;
var ChunkByteSize = 48;
var ChunkWordSize = ChunkByteSize / 4;
var ParamsByteSize = 16;
var Invalid = 4294967295;
var InitialCapacities = {
  sourceVertices: 8192,
  deformedVertices: 16384,
  bounds: 256,
  chunks: 1024
};
function findAttribute(primitive, name) {
  for (const semantic of primitive.attributeSemantics) {
    if (semantic.split(".")[0] === name) {
      return primitive.getAttribute(semantic);
    }
  }
  return void 0;
}
var WebGpuVertexDeformer = class {
  constructor(device) {
    this.FK = new Uint32Array(ParamsByteSize / 4);
    this.ZK = new DirtySpan();
    this.cK = new DirtySpan();
    this.SK = /* @__PURE__ */ new Map();
    this.Du = 0;
    this.aL = -1;
    this._K = false;
    /** `Mesh._primitivePositionUpdateVersion` when the sources were last revalidated. */
    this.AK = -1;
    this.MI = device;
    this.QJ = new GpuDeformRegistry(InitialCapacities);
    const r = "read-only-storage";
    const types = [r, "uniform", r, r, r, r, r, "storage", "storage"];
    const layout = device.createBindGroupLayout({
      label: "GpuSkinning.deform",
      entries: types.map((type, binding) => ({ binding, visibility: GPUShaderStage.COMPUTE, buffer: { type } }))
    });
    const pipeline = device.createComputePipeline({
      label: "GpuSkinning.deform",
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
      compute: {
        module: device.createShaderModule({ label: "GpuSkinning.deform", code: deformWgsl }),
        entryPoint: "deform"
      }
    });
    this.VK = { layout, pipeline, bindGroupBuffers: [] };
    this.SJ = device.createBuffer({
      label: "GpuSkinning.params",
      size: ParamsByteSize,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
    });
    this.TK = device.createBuffer({
      label: "GpuSkinning.dummy",
      size: 16,
      usage: GPUBufferUsage.STORAGE
    });
    this.CK(InitialCapacities);
  }
  /** The bookkeeping of the allocations (exposed for tests and statistics). */
  get registry() {
    return this.QJ;
  }
  /** The deformed vertices, read by the vertex shaders (group 0, binding 4). */
  get deformedVerticesBuffer() {
    return this.XK;
  }
  /** The bounding boxes of the deformed instances, read by the culling. */
  get boundsBuffer() {
    return this.UK;
  }
  /** Whether any entry is alive. */
  get hasEntries() {
    return this.QJ.entryCount > 0;
  }
  /** Whether the tables changed since the last dispatch (the deformation must run again). */
  get isChanged() {
    return this.Du !== this.aL;
  }
  /** Whether an allocation failed since the last reset (the tables must grow). */
  get isOverflowed() {
    return this.QJ.isOverflowed;
  }
  /**
   * Whether the entries can no longer be updated in place (the vertex counts of a mesh changed): every entry must be
   * dropped with `reset`.
   */
  get isResetRequested() {
    return this._K;
  }
  /** The current capacities of the tables. */
  get capacities() {
    return this.QJ.capacities;
  }
  /**
   * Gets the deformation of the instances of a mesh, allocating and writing its tables on first use.
   *
   * @param engine - The engine
   * @param mesh - The mesh (`Mesh._needsComputeDeformation`)
   * @param entityInfo - The instance variation data of the mesh (`Mesh._variationEntityInfo`), which identifies the
   *   deformation: a new array (instances added or removed) is a new deformation
   * @returns The entry, or undefined when the tables are full (draw the mesh without the GPU culling)
   */
  acquire(engine, mesh, entityInfo) {
    const primitives = [];
    const vertexCounts = [];
    const primitiveNumber = mesh.getPrimitiveNumber();
    for (let i = 0; i < primitiveNumber; i++) {
      const primitive = mesh.getPrimitiveAt(i);
      const position = findAttribute(primitive, "POSITION");
      if (position === void 0) {
        return void 0;
      }
      primitives.push(primitive);
      vertexCounts.push(position.elementCount);
    }
    const result = this.QJ.acquire(entityInfo, vertexCounts, entityInfo.length / 4);
    if (result === void 0) {
      return void 0;
    }
    if (result.isNew) {
      const info = {
        engine,
        mesh,
        entityInfo,
        primitives,
        positionUpdateCount: mesh.primitivePositionUpdateCount,
        morphPrimitiveCount: -1,
        blendShapeOffsets: []
      };
      this.SK.set(result.entry, info);
      this.bL(result.entry, info);
      this.cL(result.entry, info);
      this.Du++;
    }
    return result.entry;
  }
  /**
   * Removes the reference of a cull group to an entry (after the commands that used it were submitted).
   */
  release(entry) {
    if (!this.QJ.release(entry)) {
      return;
    }
    this.SK.delete(entry);
    const chunks = this.$J;
    for (let k = 0; k < entry.chunkCount; k++) {
      chunks[(entry.chunkRange.offset + k) * ChunkWordSize + 1] = 0;
    }
    this.cK.add(entry.chunkRange.offset, entry.chunkRange.offset + entry.chunkCount);
    this.Du++;
  }
  /**
   * The index of the first deformed vertex of a primitive among the deformed vertices of an instance
   * (`UniformDrawParameters.deformedVertexOffset`), or undefined when the primitive is not one of the entry's mesh.
   */
  getPrimitiveOffset(entry, primitive) {
    const info = this.SK.get(entry);
    if (info === void 0) {
      return void 0;
    }
    const index = info.primitives.indexOf(primitive);
    return index < 0 ? void 0 : entry.primitiveOffsets[index];
  }
  /** The index of the first deformed vertex of an instance (the w of its instance ids minus 1). */
  getInstanceDeformedBase(entry, instanceIndex) {
    return entry.deformedRange.offset + instanceIndex * entry.vertexCount;
  }
  /** The bounding box slot of an instance. */
  getInstanceBoundsSlot(entry, instanceIndex) {
    return entry.boundsRange.offset + instanceIndex;
  }
  /**
   * Rewrites the tables that depend on data changed since they were written: the sources of the meshes whose vertex
   * positions were updated, and the chunks when the layout of the morph targets changed. Call once per frame before
   * `encode`.
   */
  refresh() {
    const positionUpdateVersion = Mesh._primitivePositionUpdateVersion;
    if (positionUpdateVersion !== this.AK) {
      this.AK = positionUpdateVersion;
      this.dL();
    }
    this.eL();
  }
  /**
   * Records the deformation compute pass (after clearing the bounding boxes) when there is anything to deform.
   *
   * @param encoder - The command encoder, submitted before the commands that draw the deformed vertices
   * @param storageBuffer - The storage buffer of the GPU instance data (the bone data)
   * @param morphBuffers - The buffers of the morph targets
   * @param gpuTimer - When set (and a frame is being measured), measures the pass as 'GpuSkinning'
   * @returns True when the pass was recorded
   */
  encode(encoder, storageBuffer, morphBuffers, gpuTimer) {
    var _a, _b, _c;
    const registry = this.QJ;
    if (registry.entryCount === 0) {
      return false;
    }
    const device = this.MI;
    this.eK(this.WK, this.YK, this.ZK, SourceVertexWordSize);
    this.eK(this.ZJ, this.$J, this.cK, ChunkWordSize);
    const chunkCount = registry.chunkHighWater;
    const chunksPerRow = Math.max(1, Math.min(chunkCount, MaxWorkgroupsPerDimension));
    const params = this.FK;
    params[0] = chunkCount;
    params[1] = chunksPerRow;
    device.queue.writeBuffer(this.SJ, 0, params);
    const stage = this.VK;
    const buffers = [
      storageBuffer,
      this.SJ,
      this.WK,
      this.ZJ,
      (_a = morphBuffers.blendShapeData) != null ? _a : this.TK,
      (_b = morphBuffers.morphOffsets) != null ? _b : this.TK,
      (_c = morphBuffers.morphWeights) != null ? _c : this.TK,
      this.XK,
      this.UK
    ];
    let isBindGroupValid = stage.bindGroup != null;
    for (let i = 0; i < buffers.length && isBindGroupValid; i++) {
      isBindGroupValid = stage.bindGroupBuffers[i] === buffers[i];
    }
    if (!isBindGroupValid) {
      stage.bindGroup = device.createBindGroup({
        label: "GpuSkinning.deform",
        layout: stage.layout,
        entries: buffers.map((buffer, binding) => ({ binding, resource: { buffer } }))
      });
      stage.bindGroupBuffers = buffers;
    }
    encoder.clearBuffer(this.UK, 0, registry.boundsHighWater * DeformBoundsByteSize);
    const passDescriptor = { label: "GpuSkinning" };
    const timestampWrites = gpuTimer == null ? void 0 : gpuTimer.getTimestampWrites("GpuSkinning");
    if (timestampWrites != null) {
      passDescriptor.timestampWrites = timestampWrites;
    }
    const pass = encoder.beginComputePass(passDescriptor);
    if (chunkCount > 0) {
      pass.setPipeline(stage.pipeline);
      pass.setBindGroup(0, stage.bindGroup);
      pass.dispatchWorkgroups(chunksPerRow, Math.ceil(chunkCount / chunksPerRow));
    }
    pass.end();
    this.aL = this.Du;
    return true;
  }
  /**
   * The capacities the tables must grow to after an allocation failed, or undefined when they did not overflow or
   * cannot grow (the device limits are reached; the failed draws stay unculled).
   */
  getGrownCapacities() {
    const registry = this.QJ;
    if (!registry.isOverflowed) {
      return void 0;
    }
    const required = registry.requiredCapacities;
    const current = registry.capacities;
    const limits = this.MI.limits;
    const maxBytes = Math.min(limits.maxStorageBufferBindingSize, limits.maxBufferSize);
    const grow = (capacity, needed, bytesPerSlot) => {
      let next = capacity;
      while (next < needed * 1.25) {
        next *= 2;
      }
      return Math.max(capacity, Math.min(next, Math.floor(maxBytes / bytesPerSlot)));
    };
    const capacities = {
      sourceVertices: grow(current.sourceVertices, required.sourceVertices, SourceVertexByteSize),
      deformedVertices: grow(current.deformedVertices, required.deformedVertices, DeformedVertexByteSize),
      bounds: grow(current.bounds, required.bounds, DeformBoundsByteSize),
      chunks: grow(current.chunks, required.chunks, ChunkByteSize)
    };
    if (capacities.sourceVertices === current.sourceVertices && capacities.deformedVertices === current.deformedVertices && capacities.bounds === current.bounds && capacities.chunks === current.chunks) {
      return void 0;
    }
    return capacities;
  }
  /**
   * Drops every entry and recreates the tables. The cull groups that referenced the entries must be dropped as well,
   * and the render bundles that bound the deformed vertex buffer.
   */
  reset(capacities) {
    this.EK();
    this.CK(capacities);
    this.QJ.reset(capacities);
    this.SK.clear();
    this._K = false;
    this.Du++;
  }
  /** Releases the GPU resources. */
  destroy() {
    this.EK();
    this.SJ.destroy();
    this.TK.destroy();
  }
  CK(capacities) {
    const device = this.MI;
    this.WK = device.createBuffer({
      label: "GpuSkinning.sources",
      size: capacities.sourceVertices * SourceVertexByteSize,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
    });
    this.ZJ = device.createBuffer({
      label: "GpuSkinning.chunks",
      size: capacities.chunks * ChunkByteSize,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
    });
    this.XK = device.createBuffer({
      label: "GpuSkinning.deformedVertices",
      size: capacities.deformedVertices * DeformedVertexByteSize,
      // COPY_SRC lets tests and tools read back the deformed vertices.
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC
    });
    this.UK = device.createBuffer({
      label: "GpuSkinning.bounds",
      size: capacities.bounds * DeformBoundsByteSize,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC
    });
    const sources = new ArrayBuffer(capacities.sourceVertices * SourceVertexByteSize);
    this.YK = new Uint32Array(sources);
    this.$K = new Float32Array(sources);
    this.$J = new Uint32Array(capacities.chunks * ChunkWordSize);
    this.ZK.clear();
    this.cK.clear();
    this.cK.add(0, capacities.chunks);
    this.VK.bindGroup = void 0;
    this.VK.bindGroupBuffers = [];
  }
  EK() {
    var _a, _b, _c, _d;
    (_a = this.WK) == null ? void 0 : _a.destroy();
    (_b = this.ZJ) == null ? void 0 : _b.destroy();
    (_c = this.XK) == null ? void 0 : _c.destroy();
    (_d = this.UK) == null ? void 0 : _d.destroy();
  }
  eK(buffer, mirror, dirty, wordsPerSlot) {
    if (dirty.isEmpty) {
      return;
    }
    const begin = dirty.begin * wordsPerSlot;
    const end = Math.min(dirty.end * wordsPerSlot, mirror.length);
    this.MI.queue.writeBuffer(buffer, begin * 4, mirror, begin, end - begin);
    dirty.clear();
  }
  /**
   * Writes the undeformed vertices of the primitives of an entry's mesh.
   */
  bL(entry, info) {
    const u32 = this.YK;
    const f32 = this.$K;
    for (let p = 0; p < info.primitives.length; p++) {
      const primitive = info.primitives[p];
      const position = new AttributeReader(findAttribute(primitive, "POSITION"));
      const normal = new AttributeReader(findAttribute(primitive, "NORMAL"));
      const joints = new AttributeReader(findAttribute(primitive, "JOINTS_0"));
      const weights = new AttributeReader(findAttribute(primitive, "WEIGHTS_0"));
      const baryCentricCoord = new AttributeReader(findAttribute(primitive, "BARY_CENTRIC_COORD"));
      const base = entry.sourceRange.offset + entry.primitiveOffsets[p];
      const vertexCount = entry.primitiveVertexCounts[p];
      for (let v = 0; v < vertexCount; v++) {
        const w = (base + v) * SourceVertexWordSize;
        f32[w] = position.read(v, 0);
        f32[w + 1] = position.read(v, 1);
        f32[w + 2] = position.read(v, 2);
        u32[w + 3] = baryCentricCoord.exists ? Math.max(0, Math.trunc(baryCentricCoord.read(v, 3))) : v;
        if (normal.exists) {
          f32[w + 4] = normal.read(v, 0);
          f32[w + 5] = normal.read(v, 1);
          f32[w + 6] = normal.read(v, 2);
        } else {
          f32[w + 4] = 0;
          f32[w + 5] = 0;
          f32[w + 6] = 0;
        }
        f32[w + 7] = 0;
        for (let c = 0; c < 4; c++) {
          u32[w + 8 + c] = joints.exists ? Math.max(0, Math.trunc(joints.read(v, c))) : 0;
          f32[w + 12 + c] = weights.exists ? weights.read(v, c) : 0;
        }
      }
    }
    this.ZK.add(entry.sourceRange.offset, entry.sourceRange.offset + entry.vertexCount);
  }
  /**
   * Writes the chunks of an entry: the source and destination ranges, the skeleton and the morph targets applied to
   * each primitive of each instance.
   */
  cL(entry, info) {
    var _a, _b, _c, _d;
    const engine = info.engine;
    const entityInfo = info.entityInfo;
    info.morphPrimitiveCount = Primitive.getPrimitiveCountHasMorph();
    info.blendShapeOffsets = BlendShapeComponent.getOffsetsInUniform(engine);
    const morphOffsets = Primitive.getMorphUniformDataOffsets();
    const blendShapeOffsets = info.blendShapeOffsets;
    const countPerBufferView = (_a = Component.getComponentCountPerBufferView(engine).get(SkeletalComponent)) != null ? _a : 1;
    const locationOffsets = Component.getLocationOffsetOfMemberOfComponent(
      engine,
      SkeletalComponent,
      Component._getVariableLengthLocationMemberName("boneData")
    );
    const infoOffsets = Component.getLocationOffsetOfMemberOfComponent(engine, SkeletalComponent, "boneDataInfo");
    const chunks = this.$J;
    for (let i = 0; i < entry.instanceCount; i++) {
      const skeletalSID = entityInfo[4 * i + 1];
      const blendShapeSID = entityInfo[4 * i + 2];
      let boneDataLocationIndex = Invalid;
      let boneDataInfoIndex = 0;
      if (skeletalSID !== Invalid) {
        const bufferViewIndex = Math.floor(skeletalSID / countPerBufferView);
        const indexInBufferView = skeletalSID % countPerBufferView;
        boneDataLocationIndex = ((_b = locationOffsets[bufferViewIndex]) != null ? _b : 0) + indexInBufferView;
        boneDataInfoIndex = ((_c = infoOffsets[bufferViewIndex]) != null ? _c : 0) + indexInBufferView;
      }
      const instanceDeformedBase = this.getInstanceDeformedBase(entry, i);
      const boundsSlot = this.getInstanceBoundsSlot(entry, i);
      let chunkIndex = entry.chunkRange.offset + i * entry.chunkCountPerInstance;
      for (let p = 0; p < info.primitives.length; p++) {
        const primitive = info.primitives[p];
        let morphOffsetBase = 0;
        let morphTargetCount = 0;
        let morphWeightBase = 0;
        const targetCount = primitive.targets.length;
        const morphIndex = Primitive.getPrimitiveIdxHasMorph(primitive.primitiveUid);
        if (targetCount > 0 && blendShapeSID !== Invalid && morphIndex !== void 0) {
          const weightBase = blendShapeOffsets[blendShapeSID];
          if (weightBase !== void 0) {
            morphOffsetBase = (_d = morphOffsets[morphIndex]) != null ? _d : 0;
            morphTargetCount = targetCount;
            morphWeightBase = weightBase;
          }
        }
        const primitiveOffset = entry.primitiveOffsets[p];
        const vertexCount = entry.primitiveVertexCounts[p];
        for (let k = 0; k < entry.primitiveChunkCounts[p]; k++) {
          const first = k * GpuDeformChunkSize;
          const w = chunkIndex * ChunkWordSize;
          chunks[w] = entry.sourceRange.offset + primitiveOffset + first;
          chunks[w + 1] = Math.min(GpuDeformChunkSize, vertexCount - first);
          chunks[w + 2] = instanceDeformedBase + primitiveOffset + first;
          chunks[w + 3] = boundsSlot;
          chunks[w + 4] = boneDataLocationIndex;
          chunks[w + 5] = boneDataInfoIndex;
          chunks[w + 6] = morphOffsetBase;
          chunks[w + 7] = morphTargetCount;
          chunks[w + 8] = morphWeightBase;
          chunks[w + 9] = 0;
          chunks[w + 10] = 0;
          chunks[w + 11] = 0;
          chunkIndex++;
        }
      }
    }
    this.cK.add(entry.chunkRange.offset, entry.chunkRange.offset + entry.chunkCount);
  }
  /**
   * Rewrites the sources of the meshes whose vertex positions were updated. When the vertex counts changed, the entry
   * layout is no longer valid and a reset is requested.
   */
  dL() {
    for (const [entry, info] of this.SK) {
      const mesh = info.mesh;
      if (mesh.primitivePositionUpdateCount === info.positionUpdateCount) {
        continue;
      }
      info.positionUpdateCount = mesh.primitivePositionUpdateCount;
      let isLayoutValid = mesh.getPrimitiveNumber() === info.primitives.length;
      for (let p = 0; p < info.primitives.length && isLayoutValid; p++) {
        const primitive = mesh.getPrimitiveAt(p);
        const position = findAttribute(primitive, "POSITION");
        isLayoutValid = primitive === info.primitives[p] && position !== void 0 && position.elementCount === entry.primitiveVertexCounts[p];
      }
      if (!isLayoutValid) {
        this._K = true;
        continue;
      }
      this.bL(entry, info);
      this.Du++;
    }
  }
  /**
   * Rewrites the chunks of the entries when the morph target or blend shape weight layouts changed (primitives with
   * morph targets or blend shape components were created or destroyed).
   */
  eL() {
    const morphPrimitiveCount = Primitive.getPrimitiveCountHasMorph();
    for (const [entry, info] of this.SK) {
      if (info.morphPrimitiveCount === morphPrimitiveCount && info.blendShapeOffsets === BlendShapeComponent.getOffsetsInUniform(info.engine)) {
        continue;
      }
      this.cL(entry, info);
      this.Du++;
    }
  }
};
export {
  DeformBoundsByteSize,
  DeformedVertexByteSize,
  WebGpuVertexDeformer
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdwdS9ncHVEcml2ZW4vV2ViR3B1VmVydGV4RGVmb3JtZXIudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7IEJsZW5kU2hhcGVDb21wb25lbnQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvQmxlbmRTaGFwZS9CbGVuZFNoYXBlQ29tcG9uZW50JztcbmltcG9ydCB7IFNrZWxldGFsQ29tcG9uZW50IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL1NrZWxldGFsL1NrZWxldGFsQ29tcG9uZW50JztcbmltcG9ydCB7IENvbXBvbmVudCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29yZS9Db21wb25lbnQnO1xuaW1wb3J0IHsgTWVzaCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZ2VvbWV0cnkvTWVzaCc7XG5pbXBvcnQgeyBQcmltaXRpdmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgdHlwZSB7IEFjY2Vzc29yIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9tZW1vcnkvQWNjZXNzb3InO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHsgQXR0cmlidXRlUmVhZGVyIH0gZnJvbSAnLi4vYnVmZmVycy9BdHRyaWJ1dGVSZWFkZXInO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVHcHVUaW1lciB9IGZyb20gJy4uL2ZyYW1lL1dlYkdwdUdwdVRpbWVyJztcbmltcG9ydCB7IERpcnR5U3BhbiB9IGZyb20gJy4uL3Jlc291cmNlcy9EaXJ0eVNwYW4nO1xuaW1wb3J0IHtcbiAgdHlwZSBHcHVEZWZvcm1DYXBhY2l0aWVzLFxuICBHcHVEZWZvcm1DaHVua1NpemUsXG4gIHR5cGUgR3B1RGVmb3JtRW50cnksXG4gIEdwdURlZm9ybVJlZ2lzdHJ5LFxufSBmcm9tICcuL0dwdURlZm9ybVJlZ2lzdHJ5JztcbmltcG9ydCB7IGRlZm9ybVdnc2wgfSBmcm9tICcuL1dlYkdwdVZlcnRleERlZm9ybWVyU2hhZGVycyc7XG5cbmNvbnN0IE1heFdvcmtncm91cHNQZXJEaW1lbnNpb24gPSA2NTUzNTtcbi8qKiBUaGUgYnl0ZSBzaXplIG9mIGEgc291cmNlIHZlcnRleCAoNCB2ZWM0KS4gKi9cbmNvbnN0IFNvdXJjZVZlcnRleEJ5dGVTaXplID0gNjQ7XG5jb25zdCBTb3VyY2VWZXJ0ZXhXb3JkU2l6ZSA9IFNvdXJjZVZlcnRleEJ5dGVTaXplIC8gNDtcbi8qKiBUaGUgYnl0ZSBzaXplIG9mIGEgZGVmb3JtZWQgdmVydGV4ICgyIHZlYzQpLiAqL1xuZXhwb3J0IGNvbnN0IERlZm9ybWVkVmVydGV4Qnl0ZVNpemUgPSAzMjtcbi8qKiBUaGUgYnl0ZSBzaXplIG9mIHRoZSBib3VuZGluZyBib3ggb2YgYW4gaW5zdGFuY2UgKDIgeCB2ZWM0PHUzMj4pLiAqL1xuZXhwb3J0IGNvbnN0IERlZm9ybUJvdW5kc0J5dGVTaXplID0gMzI7XG4vKiogVGhlIGJ5dGUgc2l6ZSBvZiBhIERlZm9ybUNodW5rLiAqL1xuY29uc3QgQ2h1bmtCeXRlU2l6ZSA9IDQ4O1xuY29uc3QgQ2h1bmtXb3JkU2l6ZSA9IENodW5rQnl0ZVNpemUgLyA0O1xuY29uc3QgUGFyYW1zQnl0ZVNpemUgPSAxNjtcbmNvbnN0IEludmFsaWQgPSAweGZmZmZmZmZmO1xuXG5jb25zdCBJbml0aWFsQ2FwYWNpdGllczogR3B1RGVmb3JtQ2FwYWNpdGllcyA9IHtcbiAgc291cmNlVmVydGljZXM6IDgxOTIsXG4gIGRlZm9ybWVkVmVydGljZXM6IDE2Mzg0LFxuICBib3VuZHM6IDI1NixcbiAgY2h1bmtzOiAxMDI0LFxufTtcblxuLyoqIFRoZSBzb3VyY2Ugb2YgdGhlIHJlY29yZHMgb2YgYW4gZW50cnkuICovXG50eXBlIEVudHJ5SW5mbyA9IHtcbiAgZW5naW5lOiBFbmdpbmU7XG4gIG1lc2g6IE1lc2g7XG4gIGVudGl0eUluZm86IFVpbnQzMkFycmF5O1xuICBwcmltaXRpdmVzOiBQcmltaXRpdmVbXTtcbiAgLyoqIGBtZXNoLnByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlQ291bnRgIHRoZSBzb3VyY2VzIHdlcmUgd3JpdHRlbiBmb3IuICovXG4gIHBvc2l0aW9uVXBkYXRlQ291bnQ6IG51bWJlcjtcbiAgLyoqIFRoZSBtb3JwaCBsYXlvdXQgdGhlIGNodW5rcyB3ZXJlIHdyaXR0ZW4gZm9yIChzZWUgYF9fcmVmcmVzaE1vcnBoTGF5b3V0c2ApLiAqL1xuICBtb3JwaFByaW1pdGl2ZUNvdW50OiBudW1iZXI7XG4gIGJsZW5kU2hhcGVPZmZzZXRzOiByZWFkb25seSBudW1iZXJbXTtcbn07XG5cbi8qKiBUaGUgYnVmZmVycyBvZiB0aGUgbW9ycGggdGFyZ2V0cyAob3duZWQgYnkgV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5KSwgdW5kZWZpbmVkIHdoZW4gbm90IGNyZWF0ZWQgeWV0LiAqL1xuZXhwb3J0IGludGVyZmFjZSBHcHVEZWZvcm1Nb3JwaEJ1ZmZlcnMge1xuICBibGVuZFNoYXBlRGF0YT86IEdQVUJ1ZmZlcjtcbiAgbW9ycGhPZmZzZXRzPzogR1BVQnVmZmVyO1xuICBtb3JwaFdlaWdodHM/OiBHUFVCdWZmZXI7XG59XG5cbi8qKlxuICogRmluZHMgdGhlIGF0dHJpYnV0ZSBhY2Nlc3NvciBvZiBhIHByaW1pdGl2ZSBieSB0aGUgYXR0cmlidXRlIG5hbWUgKGUuZy4gJ1BPU0lUSU9OJywgJ0pPSU5UU18wJykuXG4gKi9cbmZ1bmN0aW9uIGZpbmRBdHRyaWJ1dGUocHJpbWl0aXZlOiBQcmltaXRpdmUsIG5hbWU6IHN0cmluZyk6IEFjY2Vzc29yIHwgdW5kZWZpbmVkIHtcbiAgZm9yIChjb25zdCBzZW1hbnRpYyBvZiBwcmltaXRpdmUuYXR0cmlidXRlU2VtYW50aWNzKSB7XG4gICAgaWYgKHNlbWFudGljLnNwbGl0KCcuJylbMF0gPT09IG5hbWUpIHtcbiAgICAgIHJldHVybiBwcmltaXRpdmUuZ2V0QXR0cmlidXRlKHNlbWFudGljKTtcbiAgICB9XG4gIH1cbiAgcmV0dXJuIHVuZGVmaW5lZDtcbn1cblxuLyoqIEEgY29tcHV0ZSBzdGFnZSBhbmQgaXRzIGJpbmQgZ3JvdXAuICovXG50eXBlIERlZm9ybVN0YWdlID0ge1xuICBsYXlvdXQ6IEdQVUJpbmRHcm91cExheW91dDtcbiAgcGlwZWxpbmU6IEdQVUNvbXB1dGVQaXBlbGluZTtcbiAgYmluZEdyb3VwPzogR1BVQmluZEdyb3VwO1xuICBiaW5kR3JvdXBCdWZmZXJzOiAoR1BVQnVmZmVyIHwgdW5kZWZpbmVkKVtdO1xufTtcblxuLyoqXG4gKiBUaGUgdmVydGV4IGRlZm9ybWF0aW9uIChibGVuZCBzaGFwZXMsIHRoZW4gc2tpbm5pbmcpIG9mIHRoZSBtZXNoZXMgY3VsbGVkIG9uIHRoZSBHUFUgKFdlYkdwdUdwdUN1bGxpbmcpLlxuICpcbiAqIFRoZSB2ZXJ0aWNlcyBvZiBldmVyeSBpbnN0YW5jZSBvZiBhIGRlZm9ybWVkIG1lc2ggYXJlIGRlZm9ybWVkIG9uY2UgcGVyIGZyYW1lIGJ5IGEgY29tcHV0ZSBwYXNzIGludG8gdGhlIGRlZm9ybWVkXG4gKiB2ZXJ0ZXggYnVmZmVyLCB3aGljaCB0aGUgdmVydGV4IHNoYWRlcnMgcmVhZCAoYm91bmQgYXQgZ3JvdXAgMCwgYmluZGluZyA0OyBzZWUgcHJvY2Vzc0dlb21ldHJ5KSBpbnN0ZWFkIG9mIGRlZm9ybWluZ1xuICogdGhlIHZlcnRpY2VzIGluIGV2ZXJ5IHJlbmRlciBwYXNzLiBUaGUgcGFzcyBhbHNvIGNvbXB1dGVzIHRoZSBib3VuZGluZyBib3ggb2YgZWFjaCBkZWZvcm1lZCBpbnN0YW5jZSwgd2hpY2ggdGhlXG4gKiBjdWxsaW5nIHRlc3RzIGluc3RlYWQgb2YgdGhlIHN0YXRpYyBsb2NhbCBib3VuZGluZyBib3ggb2YgdGhlIG1lc2guXG4gKlxuICogRWFjaCBjdWxsIGdyb3VwIG9mIGEgZGVmb3JtZWQgbWVzaCBhY3F1aXJlcyB0aGUgZGVmb3JtYXRpb24gZW50cnkgb2YgdGhlIG1lc2gncyBpbnN0YW5jZSB2YXJpYXRpb24gZGF0YSAoc2hhcmVkIGJ5XG4gKiB0aGUgdmlld3MgYW5kIHJlbmRlciBidW5kbGVzIHRoYXQgZHJhdyB0aGUgbWVzaCkgYW5kIHJlbGVhc2VzIGl0IHdpdGggdGhlIGdyb3VwLlxuICovXG5leHBvcnQgY2xhc3MgV2ViR3B1VmVydGV4RGVmb3JtZXIge1xuICBwcml2YXRlIF9fZGV2aWNlOiBHUFVEZXZpY2U7XG4gIHByaXZhdGUgX19yZWdpc3RyeTogR3B1RGVmb3JtUmVnaXN0cnk7XG4gIHByaXZhdGUgX19zdGFnZTogRGVmb3JtU3RhZ2U7XG4gIHByaXZhdGUgX19wYXJhbXNCdWZmZXI6IEdQVUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX3BhcmFtc0FycmF5ID0gbmV3IFVpbnQzMkFycmF5KFBhcmFtc0J5dGVTaXplIC8gNCk7XG4gIHByaXZhdGUgX19kdW1teUJ1ZmZlcjogR1BVQnVmZmVyO1xuXG4gIHByaXZhdGUgX19zb3VyY2VzQnVmZmVyITogR1BVQnVmZmVyO1xuICBwcml2YXRlIF9fY2h1bmtzQnVmZmVyITogR1BVQnVmZmVyO1xuICBwcml2YXRlIF9fZGVmb3JtZWRCdWZmZXIhOiBHUFVCdWZmZXI7XG4gIHByaXZhdGUgX19ib3VuZHNCdWZmZXIhOiBHUFVCdWZmZXI7XG4gIHByaXZhdGUgX19zb3VyY2VzVTMyITogVWludDMyQXJyYXk7XG4gIHByaXZhdGUgX19zb3VyY2VzRjMyITogRmxvYXQzMkFycmF5O1xuICBwcml2YXRlIF9fY2h1bmtzVTMyITogVWludDMyQXJyYXk7XG4gIHByaXZhdGUgX19zb3VyY2VzRGlydHkgPSBuZXcgRGlydHlTcGFuKCk7XG4gIHByaXZhdGUgX19jaHVua3NEaXJ0eSA9IG5ldyBEaXJ0eVNwYW4oKTtcblxuICBwcml2YXRlIF9fZW50cnlJbmZvcyA9IG5ldyBNYXA8R3B1RGVmb3JtRW50cnksIEVudHJ5SW5mbz4oKTtcbiAgcHJpdmF0ZSBfX3ZlcnNpb24gPSAwO1xuICBwcml2YXRlIF9fbGFzdERpc3BhdGNoZWRWZXJzaW9uID0gLTE7XG4gIHByaXZhdGUgX19yZXNldFJlcXVlc3RlZCA9IGZhbHNlO1xuICAvKiogYE1lc2guX3ByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlVmVyc2lvbmAgd2hlbiB0aGUgc291cmNlcyB3ZXJlIGxhc3QgcmV2YWxpZGF0ZWQuICovXG4gIHByaXZhdGUgX19sYXN0UG9zaXRpb25VcGRhdGVWZXJzaW9uID0gLTE7XG5cbiAgY29uc3RydWN0b3IoZGV2aWNlOiBHUFVEZXZpY2UpIHtcbiAgICB0aGlzLl9fZGV2aWNlID0gZGV2aWNlO1xuICAgIHRoaXMuX19yZWdpc3RyeSA9IG5ldyBHcHVEZWZvcm1SZWdpc3RyeShJbml0aWFsQ2FwYWNpdGllcyk7XG4gICAgY29uc3QgciA9ICdyZWFkLW9ubHktc3RvcmFnZSc7XG4gICAgY29uc3QgdHlwZXM6IEdQVUJ1ZmZlckJpbmRpbmdUeXBlW10gPSBbciwgJ3VuaWZvcm0nLCByLCByLCByLCByLCByLCAnc3RvcmFnZScsICdzdG9yYWdlJ107XG4gICAgY29uc3QgbGF5b3V0ID0gZGV2aWNlLmNyZWF0ZUJpbmRHcm91cExheW91dCh7XG4gICAgICBsYWJlbDogJ0dwdVNraW5uaW5nLmRlZm9ybScsXG4gICAgICBlbnRyaWVzOiB0eXBlcy5tYXAoKHR5cGUsIGJpbmRpbmcpID0+ICh7IGJpbmRpbmcsIHZpc2liaWxpdHk6IEdQVVNoYWRlclN0YWdlLkNPTVBVVEUsIGJ1ZmZlcjogeyB0eXBlIH0gfSkpLFxuICAgIH0pO1xuICAgIGNvbnN0IHBpcGVsaW5lID0gZGV2aWNlLmNyZWF0ZUNvbXB1dGVQaXBlbGluZSh7XG4gICAgICBsYWJlbDogJ0dwdVNraW5uaW5nLmRlZm9ybScsXG4gICAgICBsYXlvdXQ6IGRldmljZS5jcmVhdGVQaXBlbGluZUxheW91dCh7IGJpbmRHcm91cExheW91dHM6IFtsYXlvdXRdIH0pLFxuICAgICAgY29tcHV0ZToge1xuICAgICAgICBtb2R1bGU6IGRldmljZS5jcmVhdGVTaGFkZXJNb2R1bGUoeyBsYWJlbDogJ0dwdVNraW5uaW5nLmRlZm9ybScsIGNvZGU6IGRlZm9ybVdnc2wgfSksXG4gICAgICAgIGVudHJ5UG9pbnQ6ICdkZWZvcm0nLFxuICAgICAgfSxcbiAgICB9KTtcbiAgICB0aGlzLl9fc3RhZ2UgPSB7IGxheW91dCwgcGlwZWxpbmUsIGJpbmRHcm91cEJ1ZmZlcnM6IFtdIH07XG4gICAgdGhpcy5fX3BhcmFtc0J1ZmZlciA9IGRldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgbGFiZWw6ICdHcHVTa2lubmluZy5wYXJhbXMnLFxuICAgICAgc2l6ZTogUGFyYW1zQnl0ZVNpemUsXG4gICAgICB1c2FnZTogR1BVQnVmZmVyVXNhZ2UuVU5JRk9STSB8IEdQVUJ1ZmZlclVzYWdlLkNPUFlfRFNULFxuICAgIH0pO1xuICAgIHRoaXMuX19kdW1teUJ1ZmZlciA9IGRldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgbGFiZWw6ICdHcHVTa2lubmluZy5kdW1teScsXG4gICAgICBzaXplOiAxNixcbiAgICAgIHVzYWdlOiBHUFVCdWZmZXJVc2FnZS5TVE9SQUdFLFxuICAgIH0pO1xuICAgIHRoaXMuX19jcmVhdGVUYWJsZXMoSW5pdGlhbENhcGFjaXRpZXMpO1xuICB9XG5cbiAgLyoqIFRoZSBib29ra2VlcGluZyBvZiB0aGUgYWxsb2NhdGlvbnMgKGV4cG9zZWQgZm9yIHRlc3RzIGFuZCBzdGF0aXN0aWNzKS4gKi9cbiAgZ2V0IHJlZ2lzdHJ5KCk6IEdwdURlZm9ybVJlZ2lzdHJ5IHtcbiAgICByZXR1cm4gdGhpcy5fX3JlZ2lzdHJ5O1xuICB9XG5cbiAgLyoqIFRoZSBkZWZvcm1lZCB2ZXJ0aWNlcywgcmVhZCBieSB0aGUgdmVydGV4IHNoYWRlcnMgKGdyb3VwIDAsIGJpbmRpbmcgNCkuICovXG4gIGdldCBkZWZvcm1lZFZlcnRpY2VzQnVmZmVyKCk6IEdQVUJ1ZmZlciB7XG4gICAgcmV0dXJuIHRoaXMuX19kZWZvcm1lZEJ1ZmZlcjtcbiAgfVxuXG4gIC8qKiBUaGUgYm91bmRpbmcgYm94ZXMgb2YgdGhlIGRlZm9ybWVkIGluc3RhbmNlcywgcmVhZCBieSB0aGUgY3VsbGluZy4gKi9cbiAgZ2V0IGJvdW5kc0J1ZmZlcigpOiBHUFVCdWZmZXIge1xuICAgIHJldHVybiB0aGlzLl9fYm91bmRzQnVmZmVyO1xuICB9XG5cbiAgLyoqIFdoZXRoZXIgYW55IGVudHJ5IGlzIGFsaXZlLiAqL1xuICBnZXQgaGFzRW50cmllcygpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5fX3JlZ2lzdHJ5LmVudHJ5Q291bnQgPiAwO1xuICB9XG5cbiAgLyoqIFdoZXRoZXIgdGhlIHRhYmxlcyBjaGFuZ2VkIHNpbmNlIHRoZSBsYXN0IGRpc3BhdGNoICh0aGUgZGVmb3JtYXRpb24gbXVzdCBydW4gYWdhaW4pLiAqL1xuICBnZXQgaXNDaGFuZ2VkKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9fdmVyc2lvbiAhPT0gdGhpcy5fX2xhc3REaXNwYXRjaGVkVmVyc2lvbjtcbiAgfVxuXG4gIC8qKiBXaGV0aGVyIGFuIGFsbG9jYXRpb24gZmFpbGVkIHNpbmNlIHRoZSBsYXN0IHJlc2V0ICh0aGUgdGFibGVzIG11c3QgZ3JvdykuICovXG4gIGdldCBpc092ZXJmbG93ZWQoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX19yZWdpc3RyeS5pc092ZXJmbG93ZWQ7XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciB0aGUgZW50cmllcyBjYW4gbm8gbG9uZ2VyIGJlIHVwZGF0ZWQgaW4gcGxhY2UgKHRoZSB2ZXJ0ZXggY291bnRzIG9mIGEgbWVzaCBjaGFuZ2VkKTogZXZlcnkgZW50cnkgbXVzdCBiZVxuICAgKiBkcm9wcGVkIHdpdGggYHJlc2V0YC5cbiAgICovXG4gIGdldCBpc1Jlc2V0UmVxdWVzdGVkKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9fcmVzZXRSZXF1ZXN0ZWQ7XG4gIH1cblxuICAvKiogVGhlIGN1cnJlbnQgY2FwYWNpdGllcyBvZiB0aGUgdGFibGVzLiAqL1xuICBnZXQgY2FwYWNpdGllcygpOiBSZWFkb25seTxHcHVEZWZvcm1DYXBhY2l0aWVzPiB7XG4gICAgcmV0dXJuIHRoaXMuX19yZWdpc3RyeS5jYXBhY2l0aWVzO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGRlZm9ybWF0aW9uIG9mIHRoZSBpbnN0YW5jZXMgb2YgYSBtZXNoLCBhbGxvY2F0aW5nIGFuZCB3cml0aW5nIGl0cyB0YWJsZXMgb24gZmlyc3QgdXNlLlxuICAgKlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZVxuICAgKiBAcGFyYW0gbWVzaCAtIFRoZSBtZXNoIChgTWVzaC5fbmVlZHNDb21wdXRlRGVmb3JtYXRpb25gKVxuICAgKiBAcGFyYW0gZW50aXR5SW5mbyAtIFRoZSBpbnN0YW5jZSB2YXJpYXRpb24gZGF0YSBvZiB0aGUgbWVzaCAoYE1lc2guX3ZhcmlhdGlvbkVudGl0eUluZm9gKSwgd2hpY2ggaWRlbnRpZmllcyB0aGVcbiAgICogICBkZWZvcm1hdGlvbjogYSBuZXcgYXJyYXkgKGluc3RhbmNlcyBhZGRlZCBvciByZW1vdmVkKSBpcyBhIG5ldyBkZWZvcm1hdGlvblxuICAgKiBAcmV0dXJucyBUaGUgZW50cnksIG9yIHVuZGVmaW5lZCB3aGVuIHRoZSB0YWJsZXMgYXJlIGZ1bGwgKGRyYXcgdGhlIG1lc2ggd2l0aG91dCB0aGUgR1BVIGN1bGxpbmcpXG4gICAqL1xuICBhY3F1aXJlKGVuZ2luZTogRW5naW5lLCBtZXNoOiBNZXNoLCBlbnRpdHlJbmZvOiBVaW50MzJBcnJheSk6IEdwdURlZm9ybUVudHJ5IHwgdW5kZWZpbmVkIHtcbiAgICBjb25zdCBwcmltaXRpdmVzOiBQcmltaXRpdmVbXSA9IFtdO1xuICAgIGNvbnN0IHZlcnRleENvdW50czogbnVtYmVyW10gPSBbXTtcbiAgICBjb25zdCBwcmltaXRpdmVOdW1iZXIgPSBtZXNoLmdldFByaW1pdGl2ZU51bWJlcigpO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgcHJpbWl0aXZlTnVtYmVyOyBpKyspIHtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IG1lc2guZ2V0UHJpbWl0aXZlQXQoaSk7XG4gICAgICBjb25zdCBwb3NpdGlvbiA9IGZpbmRBdHRyaWJ1dGUocHJpbWl0aXZlLCAnUE9TSVRJT04nKTtcbiAgICAgIGlmIChwb3NpdGlvbiA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgICB9XG4gICAgICBwcmltaXRpdmVzLnB1c2gocHJpbWl0aXZlKTtcbiAgICAgIHZlcnRleENvdW50cy5wdXNoKHBvc2l0aW9uLmVsZW1lbnRDb3VudCk7XG4gICAgfVxuICAgIGNvbnN0IHJlc3VsdCA9IHRoaXMuX19yZWdpc3RyeS5hY3F1aXJlKGVudGl0eUluZm8sIHZlcnRleENvdW50cywgZW50aXR5SW5mby5sZW5ndGggLyA0KTtcbiAgICBpZiAocmVzdWx0ID09PSB1bmRlZmluZWQpIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIGlmIChyZXN1bHQuaXNOZXcpIHtcbiAgICAgIGNvbnN0IGluZm86IEVudHJ5SW5mbyA9IHtcbiAgICAgICAgZW5naW5lLFxuICAgICAgICBtZXNoLFxuICAgICAgICBlbnRpdHlJbmZvLFxuICAgICAgICBwcmltaXRpdmVzLFxuICAgICAgICBwb3NpdGlvblVwZGF0ZUNvdW50OiBtZXNoLnByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlQ291bnQsXG4gICAgICAgIG1vcnBoUHJpbWl0aXZlQ291bnQ6IC0xLFxuICAgICAgICBibGVuZFNoYXBlT2Zmc2V0czogW10sXG4gICAgICB9O1xuICAgICAgdGhpcy5fX2VudHJ5SW5mb3Muc2V0KHJlc3VsdC5lbnRyeSwgaW5mbyk7XG4gICAgICB0aGlzLl9fd3JpdGVTb3VyY2VzKHJlc3VsdC5lbnRyeSwgaW5mbyk7XG4gICAgICB0aGlzLl9fd3JpdGVDaHVua3MocmVzdWx0LmVudHJ5LCBpbmZvKTtcbiAgICAgIHRoaXMuX192ZXJzaW9uKys7XG4gICAgfVxuICAgIHJldHVybiByZXN1bHQuZW50cnk7XG4gIH1cblxuICAvKipcbiAgICogUmVtb3ZlcyB0aGUgcmVmZXJlbmNlIG9mIGEgY3VsbCBncm91cCB0byBhbiBlbnRyeSAoYWZ0ZXIgdGhlIGNvbW1hbmRzIHRoYXQgdXNlZCBpdCB3ZXJlIHN1Ym1pdHRlZCkuXG4gICAqL1xuICByZWxlYXNlKGVudHJ5OiBHcHVEZWZvcm1FbnRyeSkge1xuICAgIGlmICghdGhpcy5fX3JlZ2lzdHJ5LnJlbGVhc2UoZW50cnkpKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHRoaXMuX19lbnRyeUluZm9zLmRlbGV0ZShlbnRyeSk7XG4gICAgY29uc3QgY2h1bmtzID0gdGhpcy5fX2NodW5rc1UzMjtcbiAgICBmb3IgKGxldCBrID0gMDsgayA8IGVudHJ5LmNodW5rQ291bnQ7IGsrKykge1xuICAgICAgLy8gQW4gdW51c2VkIGNodW5rIHNsb3QgZGVmb3JtcyBubyB2ZXJ0ZXguXG4gICAgICBjaHVua3NbKGVudHJ5LmNodW5rUmFuZ2Uub2Zmc2V0ICsgaykgKiBDaHVua1dvcmRTaXplICsgMV0gPSAwO1xuICAgIH1cbiAgICB0aGlzLl9fY2h1bmtzRGlydHkuYWRkKGVudHJ5LmNodW5rUmFuZ2Uub2Zmc2V0LCBlbnRyeS5jaHVua1JhbmdlLm9mZnNldCArIGVudHJ5LmNodW5rQ291bnQpO1xuICAgIHRoaXMuX192ZXJzaW9uKys7XG4gIH1cblxuICAvKipcbiAgICogVGhlIGluZGV4IG9mIHRoZSBmaXJzdCBkZWZvcm1lZCB2ZXJ0ZXggb2YgYSBwcmltaXRpdmUgYW1vbmcgdGhlIGRlZm9ybWVkIHZlcnRpY2VzIG9mIGFuIGluc3RhbmNlXG4gICAqIChgVW5pZm9ybURyYXdQYXJhbWV0ZXJzLmRlZm9ybWVkVmVydGV4T2Zmc2V0YCksIG9yIHVuZGVmaW5lZCB3aGVuIHRoZSBwcmltaXRpdmUgaXMgbm90IG9uZSBvZiB0aGUgZW50cnkncyBtZXNoLlxuICAgKi9cbiAgZ2V0UHJpbWl0aXZlT2Zmc2V0KGVudHJ5OiBHcHVEZWZvcm1FbnRyeSwgcHJpbWl0aXZlOiBQcmltaXRpdmUpOiBudW1iZXIgfCB1bmRlZmluZWQge1xuICAgIGNvbnN0IGluZm8gPSB0aGlzLl9fZW50cnlJbmZvcy5nZXQoZW50cnkpO1xuICAgIGlmIChpbmZvID09PSB1bmRlZmluZWQpIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIGNvbnN0IGluZGV4ID0gaW5mby5wcmltaXRpdmVzLmluZGV4T2YocHJpbWl0aXZlKTtcbiAgICByZXR1cm4gaW5kZXggPCAwID8gdW5kZWZpbmVkIDogZW50cnkucHJpbWl0aXZlT2Zmc2V0c1tpbmRleF07XG4gIH1cblxuICAvKiogVGhlIGluZGV4IG9mIHRoZSBmaXJzdCBkZWZvcm1lZCB2ZXJ0ZXggb2YgYW4gaW5zdGFuY2UgKHRoZSB3IG9mIGl0cyBpbnN0YW5jZSBpZHMgbWludXMgMSkuICovXG4gIGdldEluc3RhbmNlRGVmb3JtZWRCYXNlKGVudHJ5OiBHcHVEZWZvcm1FbnRyeSwgaW5zdGFuY2VJbmRleDogbnVtYmVyKTogbnVtYmVyIHtcbiAgICByZXR1cm4gZW50cnkuZGVmb3JtZWRSYW5nZS5vZmZzZXQgKyBpbnN0YW5jZUluZGV4ICogZW50cnkudmVydGV4Q291bnQ7XG4gIH1cblxuICAvKiogVGhlIGJvdW5kaW5nIGJveCBzbG90IG9mIGFuIGluc3RhbmNlLiAqL1xuICBnZXRJbnN0YW5jZUJvdW5kc1Nsb3QoZW50cnk6IEdwdURlZm9ybUVudHJ5LCBpbnN0YW5jZUluZGV4OiBudW1iZXIpOiBudW1iZXIge1xuICAgIHJldHVybiBlbnRyeS5ib3VuZHNSYW5nZS5vZmZzZXQgKyBpbnN0YW5jZUluZGV4O1xuICB9XG5cbiAgLyoqXG4gICAqIFJld3JpdGVzIHRoZSB0YWJsZXMgdGhhdCBkZXBlbmQgb24gZGF0YSBjaGFuZ2VkIHNpbmNlIHRoZXkgd2VyZSB3cml0dGVuOiB0aGUgc291cmNlcyBvZiB0aGUgbWVzaGVzIHdob3NlIHZlcnRleFxuICAgKiBwb3NpdGlvbnMgd2VyZSB1cGRhdGVkLCBhbmQgdGhlIGNodW5rcyB3aGVuIHRoZSBsYXlvdXQgb2YgdGhlIG1vcnBoIHRhcmdldHMgY2hhbmdlZC4gQ2FsbCBvbmNlIHBlciBmcmFtZSBiZWZvcmVcbiAgICogYGVuY29kZWAuXG4gICAqL1xuICByZWZyZXNoKCkge1xuICAgIGNvbnN0IHBvc2l0aW9uVXBkYXRlVmVyc2lvbiA9IE1lc2guX3ByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlVmVyc2lvbjtcbiAgICBpZiAocG9zaXRpb25VcGRhdGVWZXJzaW9uICE9PSB0aGlzLl9fbGFzdFBvc2l0aW9uVXBkYXRlVmVyc2lvbikge1xuICAgICAgdGhpcy5fX2xhc3RQb3NpdGlvblVwZGF0ZVZlcnNpb24gPSBwb3NpdGlvblVwZGF0ZVZlcnNpb247XG4gICAgICB0aGlzLl9fcmVmcmVzaENoYW5nZWRTb3VyY2VzKCk7XG4gICAgfVxuICAgIHRoaXMuX19yZWZyZXNoTW9ycGhMYXlvdXRzKCk7XG4gIH1cblxuICAvKipcbiAgICogUmVjb3JkcyB0aGUgZGVmb3JtYXRpb24gY29tcHV0ZSBwYXNzIChhZnRlciBjbGVhcmluZyB0aGUgYm91bmRpbmcgYm94ZXMpIHdoZW4gdGhlcmUgaXMgYW55dGhpbmcgdG8gZGVmb3JtLlxuICAgKlxuICAgKiBAcGFyYW0gZW5jb2RlciAtIFRoZSBjb21tYW5kIGVuY29kZXIsIHN1Ym1pdHRlZCBiZWZvcmUgdGhlIGNvbW1hbmRzIHRoYXQgZHJhdyB0aGUgZGVmb3JtZWQgdmVydGljZXNcbiAgICogQHBhcmFtIHN0b3JhZ2VCdWZmZXIgLSBUaGUgc3RvcmFnZSBidWZmZXIgb2YgdGhlIEdQVSBpbnN0YW5jZSBkYXRhICh0aGUgYm9uZSBkYXRhKVxuICAgKiBAcGFyYW0gbW9ycGhCdWZmZXJzIC0gVGhlIGJ1ZmZlcnMgb2YgdGhlIG1vcnBoIHRhcmdldHNcbiAgICogQHBhcmFtIGdwdVRpbWVyIC0gV2hlbiBzZXQgKGFuZCBhIGZyYW1lIGlzIGJlaW5nIG1lYXN1cmVkKSwgbWVhc3VyZXMgdGhlIHBhc3MgYXMgJ0dwdVNraW5uaW5nJ1xuICAgKiBAcmV0dXJucyBUcnVlIHdoZW4gdGhlIHBhc3Mgd2FzIHJlY29yZGVkXG4gICAqL1xuICBlbmNvZGUoXG4gICAgZW5jb2RlcjogR1BVQ29tbWFuZEVuY29kZXIsXG4gICAgc3RvcmFnZUJ1ZmZlcjogR1BVQnVmZmVyLFxuICAgIG1vcnBoQnVmZmVyczogR3B1RGVmb3JtTW9ycGhCdWZmZXJzLFxuICAgIGdwdVRpbWVyPzogV2ViR3B1R3B1VGltZXJcbiAgKTogYm9vbGVhbiB7XG4gICAgY29uc3QgcmVnaXN0cnkgPSB0aGlzLl9fcmVnaXN0cnk7XG4gICAgaWYgKHJlZ2lzdHJ5LmVudHJ5Q291bnQgPT09IDApIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgY29uc3QgZGV2aWNlID0gdGhpcy5fX2RldmljZTtcbiAgICB0aGlzLl9fdXBsb2FkRGlydHkodGhpcy5fX3NvdXJjZXNCdWZmZXIsIHRoaXMuX19zb3VyY2VzVTMyLCB0aGlzLl9fc291cmNlc0RpcnR5LCBTb3VyY2VWZXJ0ZXhXb3JkU2l6ZSk7XG4gICAgdGhpcy5fX3VwbG9hZERpcnR5KHRoaXMuX19jaHVua3NCdWZmZXIsIHRoaXMuX19jaHVua3NVMzIsIHRoaXMuX19jaHVua3NEaXJ0eSwgQ2h1bmtXb3JkU2l6ZSk7XG5cbiAgICBjb25zdCBjaHVua0NvdW50ID0gcmVnaXN0cnkuY2h1bmtIaWdoV2F0ZXI7XG4gICAgY29uc3QgY2h1bmtzUGVyUm93ID0gTWF0aC5tYXgoMSwgTWF0aC5taW4oY2h1bmtDb3VudCwgTWF4V29ya2dyb3Vwc1BlckRpbWVuc2lvbikpO1xuICAgIGNvbnN0IHBhcmFtcyA9IHRoaXMuX19wYXJhbXNBcnJheTtcbiAgICBwYXJhbXNbMF0gPSBjaHVua0NvdW50O1xuICAgIHBhcmFtc1sxXSA9IGNodW5rc1BlclJvdztcbiAgICBkZXZpY2UucXVldWUud3JpdGVCdWZmZXIodGhpcy5fX3BhcmFtc0J1ZmZlciwgMCwgcGFyYW1zKTtcblxuICAgIGNvbnN0IHN0YWdlID0gdGhpcy5fX3N0YWdlO1xuICAgIGNvbnN0IGJ1ZmZlcnMgPSBbXG4gICAgICBzdG9yYWdlQnVmZmVyLFxuICAgICAgdGhpcy5fX3BhcmFtc0J1ZmZlcixcbiAgICAgIHRoaXMuX19zb3VyY2VzQnVmZmVyLFxuICAgICAgdGhpcy5fX2NodW5rc0J1ZmZlcixcbiAgICAgIG1vcnBoQnVmZmVycy5ibGVuZFNoYXBlRGF0YSA/PyB0aGlzLl9fZHVtbXlCdWZmZXIsXG4gICAgICBtb3JwaEJ1ZmZlcnMubW9ycGhPZmZzZXRzID8/IHRoaXMuX19kdW1teUJ1ZmZlcixcbiAgICAgIG1vcnBoQnVmZmVycy5tb3JwaFdlaWdodHMgPz8gdGhpcy5fX2R1bW15QnVmZmVyLFxuICAgICAgdGhpcy5fX2RlZm9ybWVkQnVmZmVyLFxuICAgICAgdGhpcy5fX2JvdW5kc0J1ZmZlcixcbiAgICBdO1xuICAgIGxldCBpc0JpbmRHcm91cFZhbGlkID0gc3RhZ2UuYmluZEdyb3VwICE9IG51bGw7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBidWZmZXJzLmxlbmd0aCAmJiBpc0JpbmRHcm91cFZhbGlkOyBpKyspIHtcbiAgICAgIGlzQmluZEdyb3VwVmFsaWQgPSBzdGFnZS5iaW5kR3JvdXBCdWZmZXJzW2ldID09PSBidWZmZXJzW2ldO1xuICAgIH1cbiAgICBpZiAoIWlzQmluZEdyb3VwVmFsaWQpIHtcbiAgICAgIHN0YWdlLmJpbmRHcm91cCA9IGRldmljZS5jcmVhdGVCaW5kR3JvdXAoe1xuICAgICAgICBsYWJlbDogJ0dwdVNraW5uaW5nLmRlZm9ybScsXG4gICAgICAgIGxheW91dDogc3RhZ2UubGF5b3V0LFxuICAgICAgICBlbnRyaWVzOiBidWZmZXJzLm1hcCgoYnVmZmVyLCBiaW5kaW5nKSA9PiAoeyBiaW5kaW5nLCByZXNvdXJjZTogeyBidWZmZXIgfSB9KSksXG4gICAgICB9KTtcbiAgICAgIHN0YWdlLmJpbmRHcm91cEJ1ZmZlcnMgPSBidWZmZXJzO1xuICAgIH1cblxuICAgIC8vIFRoZSBib3VuZGluZyBib3hlcyBhcmUgbWVyZ2VkIHdpdGggYXRvbWljTWF4LCBmcm9tIDAgKGVtcHR5KS5cbiAgICBlbmNvZGVyLmNsZWFyQnVmZmVyKHRoaXMuX19ib3VuZHNCdWZmZXIsIDAsIHJlZ2lzdHJ5LmJvdW5kc0hpZ2hXYXRlciAqIERlZm9ybUJvdW5kc0J5dGVTaXplKTtcbiAgICBjb25zdCBwYXNzRGVzY3JpcHRvcjogR1BVQ29tcHV0ZVBhc3NEZXNjcmlwdG9yID0geyBsYWJlbDogJ0dwdVNraW5uaW5nJyB9O1xuICAgIGNvbnN0IHRpbWVzdGFtcFdyaXRlcyA9IGdwdVRpbWVyPy5nZXRUaW1lc3RhbXBXcml0ZXMoJ0dwdVNraW5uaW5nJyk7XG4gICAgaWYgKHRpbWVzdGFtcFdyaXRlcyAhPSBudWxsKSB7XG4gICAgICBwYXNzRGVzY3JpcHRvci50aW1lc3RhbXBXcml0ZXMgPSB0aW1lc3RhbXBXcml0ZXM7XG4gICAgfVxuICAgIGNvbnN0IHBhc3MgPSBlbmNvZGVyLmJlZ2luQ29tcHV0ZVBhc3MocGFzc0Rlc2NyaXB0b3IpO1xuICAgIGlmIChjaHVua0NvdW50ID4gMCkge1xuICAgICAgcGFzcy5zZXRQaXBlbGluZShzdGFnZS5waXBlbGluZSk7XG4gICAgICBwYXNzLnNldEJpbmRHcm91cCgwLCBzdGFnZS5iaW5kR3JvdXAhKTtcbiAgICAgIHBhc3MuZGlzcGF0Y2hXb3JrZ3JvdXBzKGNodW5rc1BlclJvdywgTWF0aC5jZWlsKGNodW5rQ291bnQgLyBjaHVua3NQZXJSb3cpKTtcbiAgICB9XG4gICAgcGFzcy5lbmQoKTtcbiAgICB0aGlzLl9fbGFzdERpc3BhdGNoZWRWZXJzaW9uID0gdGhpcy5fX3ZlcnNpb247XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogVGhlIGNhcGFjaXRpZXMgdGhlIHRhYmxlcyBtdXN0IGdyb3cgdG8gYWZ0ZXIgYW4gYWxsb2NhdGlvbiBmYWlsZWQsIG9yIHVuZGVmaW5lZCB3aGVuIHRoZXkgZGlkIG5vdCBvdmVyZmxvdyBvclxuICAgKiBjYW5ub3QgZ3JvdyAodGhlIGRldmljZSBsaW1pdHMgYXJlIHJlYWNoZWQ7IHRoZSBmYWlsZWQgZHJhd3Mgc3RheSB1bmN1bGxlZCkuXG4gICAqL1xuICBnZXRHcm93bkNhcGFjaXRpZXMoKTogR3B1RGVmb3JtQ2FwYWNpdGllcyB8IHVuZGVmaW5lZCB7XG4gICAgY29uc3QgcmVnaXN0cnkgPSB0aGlzLl9fcmVnaXN0cnk7XG4gICAgaWYgKCFyZWdpc3RyeS5pc092ZXJmbG93ZWQpIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIGNvbnN0IHJlcXVpcmVkID0gcmVnaXN0cnkucmVxdWlyZWRDYXBhY2l0aWVzO1xuICAgIGNvbnN0IGN1cnJlbnQgPSByZWdpc3RyeS5jYXBhY2l0aWVzO1xuICAgIGNvbnN0IGxpbWl0cyA9IHRoaXMuX19kZXZpY2UubGltaXRzO1xuICAgIGNvbnN0IG1heEJ5dGVzID0gTWF0aC5taW4obGltaXRzLm1heFN0b3JhZ2VCdWZmZXJCaW5kaW5nU2l6ZSwgbGltaXRzLm1heEJ1ZmZlclNpemUpO1xuICAgIGNvbnN0IGdyb3cgPSAoY2FwYWNpdHk6IG51bWJlciwgbmVlZGVkOiBudW1iZXIsIGJ5dGVzUGVyU2xvdDogbnVtYmVyKSA9PiB7XG4gICAgICBsZXQgbmV4dCA9IGNhcGFjaXR5O1xuICAgICAgd2hpbGUgKG5leHQgPCBuZWVkZWQgKiAxLjI1KSB7XG4gICAgICAgIG5leHQgKj0gMjtcbiAgICAgIH1cbiAgICAgIHJldHVybiBNYXRoLm1heChjYXBhY2l0eSwgTWF0aC5taW4obmV4dCwgTWF0aC5mbG9vcihtYXhCeXRlcyAvIGJ5dGVzUGVyU2xvdCkpKTtcbiAgICB9O1xuICAgIGNvbnN0IGNhcGFjaXRpZXM6IEdwdURlZm9ybUNhcGFjaXRpZXMgPSB7XG4gICAgICBzb3VyY2VWZXJ0aWNlczogZ3JvdyhjdXJyZW50LnNvdXJjZVZlcnRpY2VzLCByZXF1aXJlZC5zb3VyY2VWZXJ0aWNlcywgU291cmNlVmVydGV4Qnl0ZVNpemUpLFxuICAgICAgZGVmb3JtZWRWZXJ0aWNlczogZ3JvdyhjdXJyZW50LmRlZm9ybWVkVmVydGljZXMsIHJlcXVpcmVkLmRlZm9ybWVkVmVydGljZXMsIERlZm9ybWVkVmVydGV4Qnl0ZVNpemUpLFxuICAgICAgYm91bmRzOiBncm93KGN1cnJlbnQuYm91bmRzLCByZXF1aXJlZC5ib3VuZHMsIERlZm9ybUJvdW5kc0J5dGVTaXplKSxcbiAgICAgIGNodW5rczogZ3JvdyhjdXJyZW50LmNodW5rcywgcmVxdWlyZWQuY2h1bmtzLCBDaHVua0J5dGVTaXplKSxcbiAgICB9O1xuICAgIGlmIChcbiAgICAgIGNhcGFjaXRpZXMuc291cmNlVmVydGljZXMgPT09IGN1cnJlbnQuc291cmNlVmVydGljZXMgJiZcbiAgICAgIGNhcGFjaXRpZXMuZGVmb3JtZWRWZXJ0aWNlcyA9PT0gY3VycmVudC5kZWZvcm1lZFZlcnRpY2VzICYmXG4gICAgICBjYXBhY2l0aWVzLmJvdW5kcyA9PT0gY3VycmVudC5ib3VuZHMgJiZcbiAgICAgIGNhcGFjaXRpZXMuY2h1bmtzID09PSBjdXJyZW50LmNodW5rc1xuICAgICkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgcmV0dXJuIGNhcGFjaXRpZXM7XG4gIH1cblxuICAvKipcbiAgICogRHJvcHMgZXZlcnkgZW50cnkgYW5kIHJlY3JlYXRlcyB0aGUgdGFibGVzLiBUaGUgY3VsbCBncm91cHMgdGhhdCByZWZlcmVuY2VkIHRoZSBlbnRyaWVzIG11c3QgYmUgZHJvcHBlZCBhcyB3ZWxsLFxuICAgKiBhbmQgdGhlIHJlbmRlciBidW5kbGVzIHRoYXQgYm91bmQgdGhlIGRlZm9ybWVkIHZlcnRleCBidWZmZXIuXG4gICAqL1xuICByZXNldChjYXBhY2l0aWVzOiBHcHVEZWZvcm1DYXBhY2l0aWVzKSB7XG4gICAgdGhpcy5fX2Rlc3Ryb3lUYWJsZXMoKTtcbiAgICB0aGlzLl9fY3JlYXRlVGFibGVzKGNhcGFjaXRpZXMpO1xuICAgIHRoaXMuX19yZWdpc3RyeS5yZXNldChjYXBhY2l0aWVzKTtcbiAgICB0aGlzLl9fZW50cnlJbmZvcy5jbGVhcigpO1xuICAgIHRoaXMuX19yZXNldFJlcXVlc3RlZCA9IGZhbHNlO1xuICAgIHRoaXMuX192ZXJzaW9uKys7XG4gIH1cblxuICAvKiogUmVsZWFzZXMgdGhlIEdQVSByZXNvdXJjZXMuICovXG4gIGRlc3Ryb3koKSB7XG4gICAgdGhpcy5fX2Rlc3Ryb3lUYWJsZXMoKTtcbiAgICB0aGlzLl9fcGFyYW1zQnVmZmVyLmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fZHVtbXlCdWZmZXIuZGVzdHJveSgpO1xuICB9XG5cbiAgcHJpdmF0ZSBfX2NyZWF0ZVRhYmxlcyhjYXBhY2l0aWVzOiBHcHVEZWZvcm1DYXBhY2l0aWVzKSB7XG4gICAgY29uc3QgZGV2aWNlID0gdGhpcy5fX2RldmljZTtcbiAgICB0aGlzLl9fc291cmNlc0J1ZmZlciA9IGRldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgbGFiZWw6ICdHcHVTa2lubmluZy5zb3VyY2VzJyxcbiAgICAgIHNpemU6IGNhcGFjaXRpZXMuc291cmNlVmVydGljZXMgKiBTb3VyY2VWZXJ0ZXhCeXRlU2l6ZSxcbiAgICAgIHVzYWdlOiBHUFVCdWZmZXJVc2FnZS5TVE9SQUdFIHwgR1BVQnVmZmVyVXNhZ2UuQ09QWV9EU1QsXG4gICAgfSk7XG4gICAgdGhpcy5fX2NodW5rc0J1ZmZlciA9IGRldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgbGFiZWw6ICdHcHVTa2lubmluZy5jaHVua3MnLFxuICAgICAgc2l6ZTogY2FwYWNpdGllcy5jaHVua3MgKiBDaHVua0J5dGVTaXplLFxuICAgICAgdXNhZ2U6IEdQVUJ1ZmZlclVzYWdlLlNUT1JBR0UgfCBHUFVCdWZmZXJVc2FnZS5DT1BZX0RTVCxcbiAgICB9KTtcbiAgICAvLyBCb3VuZCBpbiBncm91cCAwIG9mIHRoZSBkcmF3czogcmVwbGFjaW5nIGl0IHJlcXVpcmVzIHJlLXJlY29yZGluZyB0aGUgcmVuZGVyIGJ1bmRsZXMuXG4gICAgdGhpcy5fX2RlZm9ybWVkQnVmZmVyID0gZGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICBsYWJlbDogJ0dwdVNraW5uaW5nLmRlZm9ybWVkVmVydGljZXMnLFxuICAgICAgc2l6ZTogY2FwYWNpdGllcy5kZWZvcm1lZFZlcnRpY2VzICogRGVmb3JtZWRWZXJ0ZXhCeXRlU2l6ZSxcbiAgICAgIC8vIENPUFlfU1JDIGxldHMgdGVzdHMgYW5kIHRvb2xzIHJlYWQgYmFjayB0aGUgZGVmb3JtZWQgdmVydGljZXMuXG4gICAgICB1c2FnZTogR1BVQnVmZmVyVXNhZ2UuU1RPUkFHRSB8IEdQVUJ1ZmZlclVzYWdlLkNPUFlfU1JDLFxuICAgIH0pO1xuICAgIHRoaXMuX19ib3VuZHNCdWZmZXIgPSBkZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgIGxhYmVsOiAnR3B1U2tpbm5pbmcuYm91bmRzJyxcbiAgICAgIHNpemU6IGNhcGFjaXRpZXMuYm91bmRzICogRGVmb3JtQm91bmRzQnl0ZVNpemUsXG4gICAgICB1c2FnZTogR1BVQnVmZmVyVXNhZ2UuU1RPUkFHRSB8IEdQVUJ1ZmZlclVzYWdlLkNPUFlfRFNUIHwgR1BVQnVmZmVyVXNhZ2UuQ09QWV9TUkMsXG4gICAgfSk7XG4gICAgY29uc3Qgc291cmNlcyA9IG5ldyBBcnJheUJ1ZmZlcihjYXBhY2l0aWVzLnNvdXJjZVZlcnRpY2VzICogU291cmNlVmVydGV4Qnl0ZVNpemUpO1xuICAgIHRoaXMuX19zb3VyY2VzVTMyID0gbmV3IFVpbnQzMkFycmF5KHNvdXJjZXMpO1xuICAgIHRoaXMuX19zb3VyY2VzRjMyID0gbmV3IEZsb2F0MzJBcnJheShzb3VyY2VzKTtcbiAgICB0aGlzLl9fY2h1bmtzVTMyID0gbmV3IFVpbnQzMkFycmF5KGNhcGFjaXRpZXMuY2h1bmtzICogQ2h1bmtXb3JkU2l6ZSk7XG4gICAgdGhpcy5fX3NvdXJjZXNEaXJ0eS5jbGVhcigpO1xuICAgIC8vIFRoZSBuZXcgY2h1bmsgYnVmZmVyIGlzIHVuaW5pdGlhbGl6ZWQ6IHVwbG9hZCBpdCB3aG9sZSAoYWxsIHVudXNlZCkgb25jZS5cbiAgICB0aGlzLl9fY2h1bmtzRGlydHkuY2xlYXIoKTtcbiAgICB0aGlzLl9fY2h1bmtzRGlydHkuYWRkKDAsIGNhcGFjaXRpZXMuY2h1bmtzKTtcbiAgICB0aGlzLl9fc3RhZ2UuYmluZEdyb3VwID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19zdGFnZS5iaW5kR3JvdXBCdWZmZXJzID0gW107XG4gIH1cblxuICBwcml2YXRlIF9fZGVzdHJveVRhYmxlcygpIHtcbiAgICB0aGlzLl9fc291cmNlc0J1ZmZlcj8uZGVzdHJveSgpO1xuICAgIHRoaXMuX19jaHVua3NCdWZmZXI/LmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fZGVmb3JtZWRCdWZmZXI/LmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fYm91bmRzQnVmZmVyPy5kZXN0cm95KCk7XG4gIH1cblxuICBwcml2YXRlIF9fdXBsb2FkRGlydHkoYnVmZmVyOiBHUFVCdWZmZXIsIG1pcnJvcjogVWludDMyQXJyYXksIGRpcnR5OiBEaXJ0eVNwYW4sIHdvcmRzUGVyU2xvdDogbnVtYmVyKSB7XG4gICAgaWYgKGRpcnR5LmlzRW1wdHkpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgYmVnaW4gPSBkaXJ0eS5iZWdpbiAqIHdvcmRzUGVyU2xvdDtcbiAgICBjb25zdCBlbmQgPSBNYXRoLm1pbihkaXJ0eS5lbmQgKiB3b3Jkc1BlclNsb3QsIG1pcnJvci5sZW5ndGgpO1xuICAgIHRoaXMuX19kZXZpY2UucXVldWUud3JpdGVCdWZmZXIoYnVmZmVyLCBiZWdpbiAqIDQsIG1pcnJvciwgYmVnaW4sIGVuZCAtIGJlZ2luKTtcbiAgICBkaXJ0eS5jbGVhcigpO1xuICB9XG5cbiAgLyoqXG4gICAqIFdyaXRlcyB0aGUgdW5kZWZvcm1lZCB2ZXJ0aWNlcyBvZiB0aGUgcHJpbWl0aXZlcyBvZiBhbiBlbnRyeSdzIG1lc2guXG4gICAqL1xuICBwcml2YXRlIF9fd3JpdGVTb3VyY2VzKGVudHJ5OiBHcHVEZWZvcm1FbnRyeSwgaW5mbzogRW50cnlJbmZvKSB7XG4gICAgY29uc3QgdTMyID0gdGhpcy5fX3NvdXJjZXNVMzI7XG4gICAgY29uc3QgZjMyID0gdGhpcy5fX3NvdXJjZXNGMzI7XG4gICAgZm9yIChsZXQgcCA9IDA7IHAgPCBpbmZvLnByaW1pdGl2ZXMubGVuZ3RoOyBwKyspIHtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IGluZm8ucHJpbWl0aXZlc1twXTtcbiAgICAgIGNvbnN0IHBvc2l0aW9uID0gbmV3IEF0dHJpYnV0ZVJlYWRlcihmaW5kQXR0cmlidXRlKHByaW1pdGl2ZSwgJ1BPU0lUSU9OJykpO1xuICAgICAgY29uc3Qgbm9ybWFsID0gbmV3IEF0dHJpYnV0ZVJlYWRlcihmaW5kQXR0cmlidXRlKHByaW1pdGl2ZSwgJ05PUk1BTCcpKTtcbiAgICAgIGNvbnN0IGpvaW50cyA9IG5ldyBBdHRyaWJ1dGVSZWFkZXIoZmluZEF0dHJpYnV0ZShwcmltaXRpdmUsICdKT0lOVFNfMCcpKTtcbiAgICAgIGNvbnN0IHdlaWdodHMgPSBuZXcgQXR0cmlidXRlUmVhZGVyKGZpbmRBdHRyaWJ1dGUocHJpbWl0aXZlLCAnV0VJR0hUU18wJykpO1xuICAgICAgY29uc3QgYmFyeUNlbnRyaWNDb29yZCA9IG5ldyBBdHRyaWJ1dGVSZWFkZXIoZmluZEF0dHJpYnV0ZShwcmltaXRpdmUsICdCQVJZX0NFTlRSSUNfQ09PUkQnKSk7XG4gICAgICBjb25zdCBiYXNlID0gZW50cnkuc291cmNlUmFuZ2Uub2Zmc2V0ICsgZW50cnkucHJpbWl0aXZlT2Zmc2V0c1twXTtcbiAgICAgIGNvbnN0IHZlcnRleENvdW50ID0gZW50cnkucHJpbWl0aXZlVmVydGV4Q291bnRzW3BdO1xuICAgICAgZm9yIChsZXQgdiA9IDA7IHYgPCB2ZXJ0ZXhDb3VudDsgdisrKSB7XG4gICAgICAgIGNvbnN0IHcgPSAoYmFzZSArIHYpICogU291cmNlVmVydGV4V29yZFNpemU7XG4gICAgICAgIGYzMlt3XSA9IHBvc2l0aW9uLnJlYWQodiwgMCk7XG4gICAgICAgIGYzMlt3ICsgMV0gPSBwb3NpdGlvbi5yZWFkKHYsIDEpO1xuICAgICAgICBmMzJbdyArIDJdID0gcG9zaXRpb24ucmVhZCh2LCAyKTtcbiAgICAgICAgLy8gVGhlIHZlcnRleCBpbmRleCBvZiB0aGUgbW9ycGggdGFyZ2V0cywgYXMgcHJvY2Vzc0dlb21ldHJ5IHJlYWRzIGl0IGZyb20gdGhlIGJhcnljZW50cmljIGNvb3JkaW5hdGUuXG4gICAgICAgIHUzMlt3ICsgM10gPSBiYXJ5Q2VudHJpY0Nvb3JkLmV4aXN0cyA/IE1hdGgubWF4KDAsIE1hdGgudHJ1bmMoYmFyeUNlbnRyaWNDb29yZC5yZWFkKHYsIDMpKSkgOiB2O1xuICAgICAgICBpZiAobm9ybWFsLmV4aXN0cykge1xuICAgICAgICAgIGYzMlt3ICsgNF0gPSBub3JtYWwucmVhZCh2LCAwKTtcbiAgICAgICAgICBmMzJbdyArIDVdID0gbm9ybWFsLnJlYWQodiwgMSk7XG4gICAgICAgICAgZjMyW3cgKyA2XSA9IG5vcm1hbC5yZWFkKHYsIDIpO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIGYzMlt3ICsgNF0gPSAwO1xuICAgICAgICAgIGYzMlt3ICsgNV0gPSAwO1xuICAgICAgICAgIGYzMlt3ICsgNl0gPSAwO1xuICAgICAgICB9XG4gICAgICAgIGYzMlt3ICsgN10gPSAwO1xuICAgICAgICBmb3IgKGxldCBjID0gMDsgYyA8IDQ7IGMrKykge1xuICAgICAgICAgIHUzMlt3ICsgOCArIGNdID0gam9pbnRzLmV4aXN0cyA/IE1hdGgubWF4KDAsIE1hdGgudHJ1bmMoam9pbnRzLnJlYWQodiwgYykpKSA6IDA7XG4gICAgICAgICAgZjMyW3cgKyAxMiArIGNdID0gd2VpZ2h0cy5leGlzdHMgPyB3ZWlnaHRzLnJlYWQodiwgYykgOiAwO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICAgIHRoaXMuX19zb3VyY2VzRGlydHkuYWRkKGVudHJ5LnNvdXJjZVJhbmdlLm9mZnNldCwgZW50cnkuc291cmNlUmFuZ2Uub2Zmc2V0ICsgZW50cnkudmVydGV4Q291bnQpO1xuICB9XG5cbiAgLyoqXG4gICAqIFdyaXRlcyB0aGUgY2h1bmtzIG9mIGFuIGVudHJ5OiB0aGUgc291cmNlIGFuZCBkZXN0aW5hdGlvbiByYW5nZXMsIHRoZSBza2VsZXRvbiBhbmQgdGhlIG1vcnBoIHRhcmdldHMgYXBwbGllZCB0b1xuICAgKiBlYWNoIHByaW1pdGl2ZSBvZiBlYWNoIGluc3RhbmNlLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3dyaXRlQ2h1bmtzKGVudHJ5OiBHcHVEZWZvcm1FbnRyeSwgaW5mbzogRW50cnlJbmZvKSB7XG4gICAgY29uc3QgZW5naW5lID0gaW5mby5lbmdpbmU7XG4gICAgY29uc3QgZW50aXR5SW5mbyA9IGluZm8uZW50aXR5SW5mbztcbiAgICBpbmZvLm1vcnBoUHJpbWl0aXZlQ291bnQgPSBQcmltaXRpdmUuZ2V0UHJpbWl0aXZlQ291bnRIYXNNb3JwaCgpO1xuICAgIGluZm8uYmxlbmRTaGFwZU9mZnNldHMgPSBCbGVuZFNoYXBlQ29tcG9uZW50LmdldE9mZnNldHNJblVuaWZvcm0oZW5naW5lKTtcbiAgICBjb25zdCBtb3JwaE9mZnNldHMgPSBQcmltaXRpdmUuZ2V0TW9ycGhVbmlmb3JtRGF0YU9mZnNldHMoKTtcbiAgICBjb25zdCBibGVuZFNoYXBlT2Zmc2V0cyA9IGluZm8uYmxlbmRTaGFwZU9mZnNldHM7XG5cbiAgICAvLyBUaGUgc3RvcmFnZSBsb2NhdGlvbnMgb2YgdGhlIFNrZWxldGFsQ29tcG9uZW50IG1lbWJlcnMsIHdpdGggdGhlIHNhbWUgZm9ybXVsYSBhcyB0aGUgZ2V0dGVycyBnZW5lcmF0ZWQgYnlcbiAgICAvLyBXZWJHcHVTdHJhdGVneUJhc2ljLmdldFZlcnRleFNoYWRlck1ldGhvZERlZmluaXRpb25zX3N0b3JhZ2VCdWZmZXIgKFZlYzQgbWVtYmVycykuXG4gICAgY29uc3QgY291bnRQZXJCdWZmZXJWaWV3ID0gQ29tcG9uZW50LmdldENvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldyhlbmdpbmUpLmdldChTa2VsZXRhbENvbXBvbmVudCkgPz8gMTtcbiAgICBjb25zdCBsb2NhdGlvbk9mZnNldHMgPSBDb21wb25lbnQuZ2V0TG9jYXRpb25PZmZzZXRPZk1lbWJlck9mQ29tcG9uZW50KFxuICAgICAgZW5naW5lLFxuICAgICAgU2tlbGV0YWxDb21wb25lbnQsXG4gICAgICBDb21wb25lbnQuX2dldFZhcmlhYmxlTGVuZ3RoTG9jYXRpb25NZW1iZXJOYW1lKCdib25lRGF0YScpXG4gICAgKTtcbiAgICBjb25zdCBpbmZvT2Zmc2V0cyA9IENvbXBvbmVudC5nZXRMb2NhdGlvbk9mZnNldE9mTWVtYmVyT2ZDb21wb25lbnQoZW5naW5lLCBTa2VsZXRhbENvbXBvbmVudCwgJ2JvbmVEYXRhSW5mbycpO1xuXG4gICAgY29uc3QgY2h1bmtzID0gdGhpcy5fX2NodW5rc1UzMjtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGVudHJ5Lmluc3RhbmNlQ291bnQ7IGkrKykge1xuICAgICAgY29uc3Qgc2tlbGV0YWxTSUQgPSBlbnRpdHlJbmZvWzQgKiBpICsgMV07XG4gICAgICBjb25zdCBibGVuZFNoYXBlU0lEID0gZW50aXR5SW5mb1s0ICogaSArIDJdO1xuICAgICAgbGV0IGJvbmVEYXRhTG9jYXRpb25JbmRleCA9IEludmFsaWQ7XG4gICAgICBsZXQgYm9uZURhdGFJbmZvSW5kZXggPSAwO1xuICAgICAgaWYgKHNrZWxldGFsU0lEICE9PSBJbnZhbGlkKSB7XG4gICAgICAgIGNvbnN0IGJ1ZmZlclZpZXdJbmRleCA9IE1hdGguZmxvb3Ioc2tlbGV0YWxTSUQgLyBjb3VudFBlckJ1ZmZlclZpZXcpO1xuICAgICAgICBjb25zdCBpbmRleEluQnVmZmVyVmlldyA9IHNrZWxldGFsU0lEICUgY291bnRQZXJCdWZmZXJWaWV3O1xuICAgICAgICBib25lRGF0YUxvY2F0aW9uSW5kZXggPSAobG9jYXRpb25PZmZzZXRzW2J1ZmZlclZpZXdJbmRleF0gPz8gMCkgKyBpbmRleEluQnVmZmVyVmlldztcbiAgICAgICAgYm9uZURhdGFJbmZvSW5kZXggPSAoaW5mb09mZnNldHNbYnVmZmVyVmlld0luZGV4XSA/PyAwKSArIGluZGV4SW5CdWZmZXJWaWV3O1xuICAgICAgfVxuICAgICAgY29uc3QgaW5zdGFuY2VEZWZvcm1lZEJhc2UgPSB0aGlzLmdldEluc3RhbmNlRGVmb3JtZWRCYXNlKGVudHJ5LCBpKTtcbiAgICAgIGNvbnN0IGJvdW5kc1Nsb3QgPSB0aGlzLmdldEluc3RhbmNlQm91bmRzU2xvdChlbnRyeSwgaSk7XG4gICAgICBsZXQgY2h1bmtJbmRleCA9IGVudHJ5LmNodW5rUmFuZ2Uub2Zmc2V0ICsgaSAqIGVudHJ5LmNodW5rQ291bnRQZXJJbnN0YW5jZTtcbiAgICAgIGZvciAobGV0IHAgPSAwOyBwIDwgaW5mby5wcmltaXRpdmVzLmxlbmd0aDsgcCsrKSB7XG4gICAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IGluZm8ucHJpbWl0aXZlc1twXTtcbiAgICAgICAgLy8gVGhlIHNhbWUgY29uZGl0aW9uIGFzIHRoZSB2ZXJ0ZXggc2hhZGVycyAoUk5fSVNfTU9SUEhJTkcgYW5kIHVuaWZvcm1EcmF3UGFyYW1ldGVycy5tb3JwaFRhcmdldE51bWJlciksIGZvclxuICAgICAgICAvLyB0aGUgaW5zdGFuY2VzIHdpdGggYSBibGVuZCBzaGFwZSBjb21wb25lbnQuXG4gICAgICAgIGxldCBtb3JwaE9mZnNldEJhc2UgPSAwO1xuICAgICAgICBsZXQgbW9ycGhUYXJnZXRDb3VudCA9IDA7XG4gICAgICAgIGxldCBtb3JwaFdlaWdodEJhc2UgPSAwO1xuICAgICAgICBjb25zdCB0YXJnZXRDb3VudCA9IHByaW1pdGl2ZS50YXJnZXRzLmxlbmd0aDtcbiAgICAgICAgY29uc3QgbW9ycGhJbmRleCA9IFByaW1pdGl2ZS5nZXRQcmltaXRpdmVJZHhIYXNNb3JwaChwcmltaXRpdmUucHJpbWl0aXZlVWlkKTtcbiAgICAgICAgaWYgKHRhcmdldENvdW50ID4gMCAmJiBibGVuZFNoYXBlU0lEICE9PSBJbnZhbGlkICYmIG1vcnBoSW5kZXggIT09IHVuZGVmaW5lZCkge1xuICAgICAgICAgIGNvbnN0IHdlaWdodEJhc2UgPSBibGVuZFNoYXBlT2Zmc2V0c1tibGVuZFNoYXBlU0lEXTtcbiAgICAgICAgICBpZiAod2VpZ2h0QmFzZSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgICAgICBtb3JwaE9mZnNldEJhc2UgPSBtb3JwaE9mZnNldHNbbW9ycGhJbmRleF0gPz8gMDtcbiAgICAgICAgICAgIG1vcnBoVGFyZ2V0Q291bnQgPSB0YXJnZXRDb3VudDtcbiAgICAgICAgICAgIG1vcnBoV2VpZ2h0QmFzZSA9IHdlaWdodEJhc2U7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICAgIGNvbnN0IHByaW1pdGl2ZU9mZnNldCA9IGVudHJ5LnByaW1pdGl2ZU9mZnNldHNbcF07XG4gICAgICAgIGNvbnN0IHZlcnRleENvdW50ID0gZW50cnkucHJpbWl0aXZlVmVydGV4Q291bnRzW3BdO1xuICAgICAgICBmb3IgKGxldCBrID0gMDsgayA8IGVudHJ5LnByaW1pdGl2ZUNodW5rQ291bnRzW3BdOyBrKyspIHtcbiAgICAgICAgICBjb25zdCBmaXJzdCA9IGsgKiBHcHVEZWZvcm1DaHVua1NpemU7XG4gICAgICAgICAgY29uc3QgdyA9IGNodW5rSW5kZXggKiBDaHVua1dvcmRTaXplO1xuICAgICAgICAgIGNodW5rc1t3XSA9IGVudHJ5LnNvdXJjZVJhbmdlLm9mZnNldCArIHByaW1pdGl2ZU9mZnNldCArIGZpcnN0O1xuICAgICAgICAgIGNodW5rc1t3ICsgMV0gPSBNYXRoLm1pbihHcHVEZWZvcm1DaHVua1NpemUsIHZlcnRleENvdW50IC0gZmlyc3QpO1xuICAgICAgICAgIGNodW5rc1t3ICsgMl0gPSBpbnN0YW5jZURlZm9ybWVkQmFzZSArIHByaW1pdGl2ZU9mZnNldCArIGZpcnN0O1xuICAgICAgICAgIGNodW5rc1t3ICsgM10gPSBib3VuZHNTbG90O1xuICAgICAgICAgIGNodW5rc1t3ICsgNF0gPSBib25lRGF0YUxvY2F0aW9uSW5kZXg7XG4gICAgICAgICAgY2h1bmtzW3cgKyA1XSA9IGJvbmVEYXRhSW5mb0luZGV4O1xuICAgICAgICAgIGNodW5rc1t3ICsgNl0gPSBtb3JwaE9mZnNldEJhc2U7XG4gICAgICAgICAgY2h1bmtzW3cgKyA3XSA9IG1vcnBoVGFyZ2V0Q291bnQ7XG4gICAgICAgICAgY2h1bmtzW3cgKyA4XSA9IG1vcnBoV2VpZ2h0QmFzZTtcbiAgICAgICAgICBjaHVua3NbdyArIDldID0gMDtcbiAgICAgICAgICBjaHVua3NbdyArIDEwXSA9IDA7XG4gICAgICAgICAgY2h1bmtzW3cgKyAxMV0gPSAwO1xuICAgICAgICAgIGNodW5rSW5kZXgrKztcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgICB0aGlzLl9fY2h1bmtzRGlydHkuYWRkKGVudHJ5LmNodW5rUmFuZ2Uub2Zmc2V0LCBlbnRyeS5jaHVua1JhbmdlLm9mZnNldCArIGVudHJ5LmNodW5rQ291bnQpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJld3JpdGVzIHRoZSBzb3VyY2VzIG9mIHRoZSBtZXNoZXMgd2hvc2UgdmVydGV4IHBvc2l0aW9ucyB3ZXJlIHVwZGF0ZWQuIFdoZW4gdGhlIHZlcnRleCBjb3VudHMgY2hhbmdlZCwgdGhlIGVudHJ5XG4gICAqIGxheW91dCBpcyBubyBsb25nZXIgdmFsaWQgYW5kIGEgcmVzZXQgaXMgcmVxdWVzdGVkLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3JlZnJlc2hDaGFuZ2VkU291cmNlcygpIHtcbiAgICBmb3IgKGNvbnN0IFtlbnRyeSwgaW5mb10gb2YgdGhpcy5fX2VudHJ5SW5mb3MpIHtcbiAgICAgIGNvbnN0IG1lc2ggPSBpbmZvLm1lc2g7XG4gICAgICBpZiAobWVzaC5wcmltaXRpdmVQb3NpdGlvblVwZGF0ZUNvdW50ID09PSBpbmZvLnBvc2l0aW9uVXBkYXRlQ291bnQpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBpbmZvLnBvc2l0aW9uVXBkYXRlQ291bnQgPSBtZXNoLnByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlQ291bnQ7XG4gICAgICBsZXQgaXNMYXlvdXRWYWxpZCA9IG1lc2guZ2V0UHJpbWl0aXZlTnVtYmVyKCkgPT09IGluZm8ucHJpbWl0aXZlcy5sZW5ndGg7XG4gICAgICBmb3IgKGxldCBwID0gMDsgcCA8IGluZm8ucHJpbWl0aXZlcy5sZW5ndGggJiYgaXNMYXlvdXRWYWxpZDsgcCsrKSB7XG4gICAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IG1lc2guZ2V0UHJpbWl0aXZlQXQocCk7XG4gICAgICAgIGNvbnN0IHBvc2l0aW9uID0gZmluZEF0dHJpYnV0ZShwcmltaXRpdmUsICdQT1NJVElPTicpO1xuICAgICAgICBpc0xheW91dFZhbGlkID1cbiAgICAgICAgICBwcmltaXRpdmUgPT09IGluZm8ucHJpbWl0aXZlc1twXSAmJlxuICAgICAgICAgIHBvc2l0aW9uICE9PSB1bmRlZmluZWQgJiZcbiAgICAgICAgICBwb3NpdGlvbi5lbGVtZW50Q291bnQgPT09IGVudHJ5LnByaW1pdGl2ZVZlcnRleENvdW50c1twXTtcbiAgICAgIH1cbiAgICAgIGlmICghaXNMYXlvdXRWYWxpZCkge1xuICAgICAgICB0aGlzLl9fcmVzZXRSZXF1ZXN0ZWQgPSB0cnVlO1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIHRoaXMuX193cml0ZVNvdXJjZXMoZW50cnksIGluZm8pO1xuICAgICAgdGhpcy5fX3ZlcnNpb24rKztcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUmV3cml0ZXMgdGhlIGNodW5rcyBvZiB0aGUgZW50cmllcyB3aGVuIHRoZSBtb3JwaCB0YXJnZXQgb3IgYmxlbmQgc2hhcGUgd2VpZ2h0IGxheW91dHMgY2hhbmdlZCAocHJpbWl0aXZlcyB3aXRoXG4gICAqIG1vcnBoIHRhcmdldHMgb3IgYmxlbmQgc2hhcGUgY29tcG9uZW50cyB3ZXJlIGNyZWF0ZWQgb3IgZGVzdHJveWVkKS5cbiAgICovXG4gIHByaXZhdGUgX19yZWZyZXNoTW9ycGhMYXlvdXRzKCkge1xuICAgIGNvbnN0IG1vcnBoUHJpbWl0aXZlQ291bnQgPSBQcmltaXRpdmUuZ2V0UHJpbWl0aXZlQ291bnRIYXNNb3JwaCgpO1xuICAgIGZvciAoY29uc3QgW2VudHJ5LCBpbmZvXSBvZiB0aGlzLl9fZW50cnlJbmZvcykge1xuICAgICAgaWYgKFxuICAgICAgICBpbmZvLm1vcnBoUHJpbWl0aXZlQ291bnQgPT09IG1vcnBoUHJpbWl0aXZlQ291bnQgJiZcbiAgICAgICAgaW5mby5ibGVuZFNoYXBlT2Zmc2V0cyA9PT0gQmxlbmRTaGFwZUNvbXBvbmVudC5nZXRPZmZzZXRzSW5Vbmlmb3JtKGluZm8uZW5naW5lKVxuICAgICAgKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgdGhpcy5fX3dyaXRlQ2h1bmtzKGVudHJ5LCBpbmZvKTtcbiAgICAgIHRoaXMuX192ZXJzaW9uKys7XG4gICAgfVxuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUEsU0FBUywyQkFBMkI7QUFDcEMsU0FBUyx5QkFBeUI7QUFDbEMsU0FBUyxpQkFBaUI7QUFDMUIsU0FBUyxZQUFZO0FBQ3JCLFNBQVMsaUJBQWlCO0FBRzFCLFNBQVMsdUJBQXVCO0FBRWhDLFNBQVMsaUJBQWlCO0FBQzFCO0FBQUEsRUFFRTtBQUFBLEVBRUE7QUFBQSxPQUNLO0FBQ1AsU0FBUyxrQkFBa0I7QUFFM0IsSUFBTSw0QkFBNEI7QUFFbEMsSUFBTSx1QkFBdUI7QUFDN0IsSUFBTSx1QkFBdUIsdUJBQXVCO0FBRTdDLElBQU0seUJBQXlCO0FBRS9CLElBQU0sdUJBQXVCO0FBRXBDLElBQU0sZ0JBQWdCO0FBQ3RCLElBQU0sZ0JBQWdCLGdCQUFnQjtBQUN0QyxJQUFNLGlCQUFpQjtBQUN2QixJQUFNLFVBQVU7QUFFaEIsSUFBTSxvQkFBeUM7QUFBQSxFQUM3QyxnQkFBZ0I7QUFBQSxFQUNoQixrQkFBa0I7QUFBQSxFQUNsQixRQUFRO0FBQUEsRUFDUixRQUFRO0FBQ1Y7QUF5QkEsU0FBUyxjQUFjLFdBQXNCLE1BQW9DO0FBQy9FLGFBQVcsWUFBWSxVQUFVLG9CQUFvQjtBQUNuRCxRQUFJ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LE9BQU8sSUFBSSxLQUFLLEtBQUtqQixJQUFjO0FBQzdDLFVBQ0UsS0FBSyx3QkFBd0IsdUJBQzdCLEtBQUssc0JBQXNCLG9CQUFvQixvQkFBb0IsS0FBSyxNQUFNLEdBQzlFO0FBQ0E7QUFBQSxNQUNGO0FBQ0EsV0FBS2MsR0FBYyxPQUFPLElBQUk7QUFDOUIsV0FBS2I7QUFBQSxJQUNQO0FBQUEsRUFDRjtBQUNGOyIsCiAgIm5hbWVzIjogWyJfX3BhcmFtc0FycmF5IiwgIl9fc291cmNlc0RpcnR5IiwgIl9fY2h1bmtzRGlydHkiLCAiX19lbnRyeUluZm9zIiwgIl9fdmVyc2lvbiIsICJfX2xhc3REaXNwYXRjaGVkVmVyc2lvbiIsICJfX3Jlc2V0UmVxdWVzdGVkIiwgIl9fbGFzdFBvc2l0aW9uVXBkYXRlVmVyc2lvbiIsICJfX2RldmljZSIsICJfX3JlZ2lzdHJ5IiwgIl9fc3RhZ2UiLCAiX19wYXJhbXNCdWZmZXIiLCAiX19kdW1teUJ1ZmZlciIsICJfX2NyZWF0ZVRhYmxlcyIsICJfX2RlZm9ybWVkQnVmZmVyIiwgIl9fYm91bmRzQnVmZmVyIiwgIl9fd3JpdGVTb3VyY2VzIiwgIl9fd3JpdGVDaHVua3MiLCAiX19jaHVua3NVMzIiLCAiX19yZWZyZXNoQ2hhbmdlZFNvdXJjZXMiLCAiX19yZWZyZXNoTW9ycGhMYXlvdXRzIiwgIl9fdXBsb2FkRGlydHkiLCAiX19zb3VyY2VzQnVmZmVyIiwgIl9fc291cmNlc1UzMiIsICJfX2NodW5rc0J1ZmZlciIsICJfX2Rlc3Ryb3lUYWJsZXMiLCAiX19zb3VyY2VzRjMyIl0KfQo=
