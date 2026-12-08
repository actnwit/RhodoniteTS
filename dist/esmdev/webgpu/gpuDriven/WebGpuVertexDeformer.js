// src/webgpu/gpuDriven/WebGpuVertexDeformer.ts
import { BlendShapeComponent } from "../../foundation/components/BlendShape/BlendShapeComponent.js";
import { SkeletalComponent } from "../../foundation/components/Skeletal/SkeletalComponent.js";
import { Component } from "../../foundation/core/Component.js";
import { Mesh } from "../../foundation/geometry/Mesh.js";
import { Primitive } from "../../foundation/geometry/Primitive.js";
import { AttributeReader } from "../buffers/AttributeReader.js";
import { DirtyRange } from "../resources/DirtyRange.js";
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
    this.cK = new Uint32Array(ParamsByteSize / 4);
    this.wK = new DirtyRange();
    this.BJ = new DirtyRange();
    this.pK = /* @__PURE__ */ new Map();
    this.Hu = 0;
    this.zK = -1;
    this.xK = false;
    /** `Mesh._primitivePositionUpdateVersion` when the sources were last revalidated. */
    this.ZJ = -1;
    this.nI = device;
    this.nJ = new GpuDeformRegistry(InitialCapacities);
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
    this.sK = { layout, pipeline, bindGroupBuffers: [] };
    this.pJ = device.createBuffer({
      label: "GpuSkinning.params",
      size: ParamsByteSize,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
    });
    this.qK = device.createBuffer({
      label: "GpuSkinning.dummy",
      size: 16,
      usage: GPUBufferUsage.STORAGE
    });
    this.$J(InitialCapacities);
  }
  /** The bookkeeping of the allocations (exposed for tests and statistics). */
  get registry() {
    return this.nJ;
  }
  /** The deformed vertices, read by the vertex shaders (group 0, binding 4). */
  get deformedVerticesBuffer() {
    return this.uK;
  }
  /** The bounding boxes of the deformed instances, read by the culling. */
  get boundsBuffer() {
    return this.rK;
  }
  /** Whether any entry is alive. */
  get hasEntries() {
    return this.nJ.entryCount > 0;
  }
  /** Whether the tables changed since the last dispatch (the deformation must run again). */
  get isChanged() {
    return this.Hu !== this.zK;
  }
  /** Whether an allocation failed since the last reset (the tables must grow). */
  get isOverflowed() {
    return this.nJ.isOverflowed;
  }
  /**
   * Whether the entries can no longer be updated in place (the vertex counts of a mesh changed): every entry must be
   * dropped with `reset`.
   */
  get isResetRequested() {
    return this.xK;
  }
  /** The current capacities of the tables. */
  get capacities() {
    return this.nJ.capacities;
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
    const result = this.nJ.acquire(entityInfo, vertexCounts, entityInfo.length / 4);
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
      this.pK.set(result.entry, info);
      this.AK(result.entry, info);
      this.BK(result.entry, info);
      this.Hu++;
    }
    return result.entry;
  }
  /**
   * Removes the reference of a cull group to an entry (after the commands that used it were submitted).
   */
  release(entry) {
    if (!this.nJ.release(entry)) {
      return;
    }
    this.pK.delete(entry);
    const chunks = this.yJ;
    for (let k = 0; k < entry.chunkCount; k++) {
      chunks[(entry.chunkBase + k) * ChunkWordSize + 1] = 0;
    }
    this.BJ.add(entry.chunkBase, entry.chunkBase + entry.chunkCount);
    this.Hu++;
  }
  /**
   * The index of the first deformed vertex of a primitive among the deformed vertices of an instance
   * (`UniformDrawParameters.deformedVertexOffset`), or undefined when the primitive is not one of the entry's mesh.
   */
  getPrimitiveOffset(entry, primitive) {
    const info = this.pK.get(entry);
    if (info === void 0) {
      return void 0;
    }
    const index = info.primitives.indexOf(primitive);
    return index < 0 ? void 0 : entry.primitiveOffsets[index];
  }
  /** The index of the first deformed vertex of an instance (the w of its instance ids minus 1). */
  getInstanceDeformedBase(entry, instanceIndex) {
    return entry.deformedBase + instanceIndex * entry.vertexCount;
  }
  /** The bounding box slot of an instance. */
  getInstanceBoundsSlot(entry, instanceIndex) {
    return entry.boundsBase + instanceIndex;
  }
  /**
   * Rewrites the tables that depend on data changed since they were written: the sources of the meshes whose vertex
   * positions were updated, and the chunks when the layout of the morph targets changed. Call once per frame before
   * `encode`.
   */
  refresh() {
    const positionUpdateVersion = Mesh._primitivePositionUpdateVersion;
    if (positionUpdateVersion !== this.ZJ) {
      this.ZJ = positionUpdateVersion;
      this.CK();
    }
    this.DK();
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
    const registry = this.nJ;
    if (registry.entryCount === 0) {
      return false;
    }
    const device = this.nI;
    this.DJ(this.tK, this.vK, this.wK, SourceVertexWordSize);
    this.DJ(this.wJ, this.yJ, this.BJ, ChunkWordSize);
    const chunkCount = registry.chunkHighWater;
    const chunksPerRow = Math.max(1, Math.min(chunkCount, MaxWorkgroupsPerDimension));
    const params = this.cK;
    params[0] = chunkCount;
    params[1] = chunksPerRow;
    device.queue.writeBuffer(this.pJ, 0, params);
    const stage = this.sK;
    const buffers = [
      storageBuffer,
      this.pJ,
      this.tK,
      this.wJ,
      (_a = morphBuffers.blendShapeData) != null ? _a : this.qK,
      (_b = morphBuffers.morphOffsets) != null ? _b : this.qK,
      (_c = morphBuffers.morphWeights) != null ? _c : this.qK,
      this.uK,
      this.rK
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
    encoder.clearBuffer(this.rK, 0, registry.boundsHighWater * DeformBoundsByteSize);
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
    this.zK = this.Hu;
    return true;
  }
  /**
   * The capacities the tables must grow to after an allocation failed, or undefined when they did not overflow or
   * cannot grow (the device limits are reached; the failed draws stay unculled).
   */
  getGrownCapacities() {
    const registry = this.nJ;
    if (!registry.isOverflowed) {
      return void 0;
    }
    const required = registry.requiredCapacities;
    const current = registry.capacities;
    const limits = this.nI.limits;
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
    this.bK();
    this.$J(capacities);
    this.nJ.reset(capacities);
    this.pK.clear();
    this.xK = false;
    this.Hu++;
  }
  /** Releases the GPU resources. */
  destroy() {
    this.bK();
    this.pJ.destroy();
    this.qK.destroy();
  }
  $J(capacities) {
    const device = this.nI;
    this.tK = device.createBuffer({
      label: "GpuSkinning.sources",
      size: capacities.sourceVertices * SourceVertexByteSize,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
    });
    this.wJ = device.createBuffer({
      label: "GpuSkinning.chunks",
      size: capacities.chunks * ChunkByteSize,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
    });
    this.uK = device.createBuffer({
      label: "GpuSkinning.deformedVertices",
      size: capacities.deformedVertices * DeformedVertexByteSize,
      // COPY_SRC lets tests and tools read back the deformed vertices.
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC
    });
    this.rK = device.createBuffer({
      label: "GpuSkinning.bounds",
      size: capacities.bounds * DeformBoundsByteSize,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC
    });
    const sources = new ArrayBuffer(capacities.sourceVertices * SourceVertexByteSize);
    this.vK = new Uint32Array(sources);
    this.yK = new Float32Array(sources);
    this.yJ = new Uint32Array(capacities.chunks * ChunkWordSize);
    this.wK.clear();
    this.BJ.clear();
    this.BJ.add(0, capacities.chunks);
    this.sK.bindGroup = void 0;
    this.sK.bindGroupBuffers = [];
  }
  bK() {
    var _a, _b, _c, _d;
    (_a = this.tK) == null ? void 0 : _a.destroy();
    (_b = this.wJ) == null ? void 0 : _b.destroy();
    (_c = this.uK) == null ? void 0 : _c.destroy();
    (_d = this.rK) == null ? void 0 : _d.destroy();
  }
  DJ(buffer, mirror, dirty, wordsPerSlot) {
    if (dirty.isEmpty) {
      return;
    }
    const begin = dirty.min * wordsPerSlot;
    const end = Math.min(dirty.max * wordsPerSlot, mirror.length);
    this.nI.queue.writeBuffer(buffer, begin * 4, mirror, begin, end - begin);
    dirty.clear();
  }
  /**
   * Writes the undeformed vertices of the primitives of an entry's mesh.
   */
  AK(entry, info) {
    const u32 = this.vK;
    const f32 = this.yK;
    for (let p = 0; p < info.primitives.length; p++) {
      const primitive = info.primitives[p];
      const position = new AttributeReader(findAttribute(primitive, "POSITION"));
      const normal = new AttributeReader(findAttribute(primitive, "NORMAL"));
      const joints = new AttributeReader(findAttribute(primitive, "JOINTS_0"));
      const weights = new AttributeReader(findAttribute(primitive, "WEIGHTS_0"));
      const baryCentricCoord = new AttributeReader(findAttribute(primitive, "BARY_CENTRIC_COORD"));
      const base = entry.sourceBase + entry.primitiveOffsets[p];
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
    this.wK.add(entry.sourceBase, entry.sourceBase + entry.vertexCount);
  }
  /**
   * Writes the chunks of an entry: the source and destination ranges, the skeleton and the morph targets applied to
   * each primitive of each instance.
   */
  BK(entry, info) {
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
    const chunks = this.yJ;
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
      let chunkIndex = entry.chunkBase + i * entry.chunkCountPerInstance;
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
          chunks[w] = entry.sourceBase + primitiveOffset + first;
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
    this.BJ.add(entry.chunkBase, entry.chunkBase + entry.chunkCount);
  }
  /**
   * Rewrites the sources of the meshes whose vertex positions were updated. When the vertex counts changed, the entry
   * layout is no longer valid and a reset is requested.
   */
  CK() {
    for (const [entry, info] of this.pK) {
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
        this.xK = true;
        continue;
      }
      this.AK(entry, info);
      this.Hu++;
    }
  }
  /**
   * Rewrites the chunks of the entries when the morph target or blend shape weight layouts changed (primitives with
   * morph targets or blend shape components were created or destroyed).
   */
  DK() {
    const morphPrimitiveCount = Primitive.getPrimitiveCountHasMorph();
    for (const [entry, info] of this.pK) {
      if (info.morphPrimitiveCount === morphPrimitiveCount && info.blendShapeOffsets === BlendShapeComponent.getOffsetsInUniform(info.engine)) {
        continue;
      }
      this.BK(entry, info);
      this.Hu++;
    }
  }
};
export {
  DeformBoundsByteSize,
  DeformedVertexByteSize,
  WebGpuVertexDeformer
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdwdS9ncHVEcml2ZW4vV2ViR3B1VmVydGV4RGVmb3JtZXIudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7IEJsZW5kU2hhcGVDb21wb25lbnQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvQmxlbmRTaGFwZS9CbGVuZFNoYXBlQ29tcG9uZW50JztcbmltcG9ydCB7IFNrZWxldGFsQ29tcG9uZW50IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL1NrZWxldGFsL1NrZWxldGFsQ29tcG9uZW50JztcbmltcG9ydCB7IENvbXBvbmVudCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29yZS9Db21wb25lbnQnO1xuaW1wb3J0IHsgTWVzaCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZ2VvbWV0cnkvTWVzaCc7XG5pbXBvcnQgeyBQcmltaXRpdmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgdHlwZSB7IEFjY2Vzc29yIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9tZW1vcnkvQWNjZXNzb3InO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHsgQXR0cmlidXRlUmVhZGVyIH0gZnJvbSAnLi4vYnVmZmVycy9BdHRyaWJ1dGVSZWFkZXInO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVHcHVUaW1lciB9IGZyb20gJy4uL2ZyYW1lL1dlYkdwdUdwdVRpbWVyJztcbmltcG9ydCB7IERpcnR5UmFuZ2UgfSBmcm9tICcuLi9yZXNvdXJjZXMvRGlydHlSYW5nZSc7XG5pbXBvcnQge1xuICB0eXBlIEdwdURlZm9ybUNhcGFjaXRpZXMsXG4gIEdwdURlZm9ybUNodW5rU2l6ZSxcbiAgdHlwZSBHcHVEZWZvcm1FbnRyeSxcbiAgR3B1RGVmb3JtUmVnaXN0cnksXG59IGZyb20gJy4vR3B1RGVmb3JtUmVnaXN0cnknO1xuaW1wb3J0IHsgZGVmb3JtV2dzbCB9IGZyb20gJy4vV2ViR3B1VmVydGV4RGVmb3JtZXJTaGFkZXJzJztcblxuY29uc3QgTWF4V29ya2dyb3Vwc1BlckRpbWVuc2lvbiA9IDY1NTM1O1xuLyoqIFRoZSBieXRlIHNpemUgb2YgYSBzb3VyY2UgdmVydGV4ICg0IHZlYzQpLiAqL1xuY29uc3QgU291cmNlVmVydGV4Qnl0ZVNpemUgPSA2NDtcbmNvbnN0IFNvdXJjZVZlcnRleFdvcmRTaXplID0gU291cmNlVmVydGV4Qnl0ZVNpemUgLyA0O1xuLyoqIFRoZSBieXRlIHNpemUgb2YgYSBkZWZvcm1lZCB2ZXJ0ZXggKDIgdmVjNCkuICovXG5leHBvcnQgY29uc3QgRGVmb3JtZWRWZXJ0ZXhCeXRlU2l6ZSA9IDMyO1xuLyoqIFRoZSBieXRlIHNpemUgb2YgdGhlIGJvdW5kaW5nIGJveCBvZiBhbiBpbnN0YW5jZSAoMiB4IHZlYzQ8dTMyPikuICovXG5leHBvcnQgY29uc3QgRGVmb3JtQm91bmRzQnl0ZVNpemUgPSAzMjtcbi8qKiBUaGUgYnl0ZSBzaXplIG9mIGEgRGVmb3JtQ2h1bmsuICovXG5jb25zdCBDaHVua0J5dGVTaXplID0gNDg7XG5jb25zdCBDaHVua1dvcmRTaXplID0gQ2h1bmtCeXRlU2l6ZSAvIDQ7XG5jb25zdCBQYXJhbXNCeXRlU2l6ZSA9IDE2O1xuY29uc3QgSW52YWxpZCA9IDB4ZmZmZmZmZmY7XG5cbmNvbnN0IEluaXRpYWxDYXBhY2l0aWVzOiBHcHVEZWZvcm1DYXBhY2l0aWVzID0ge1xuICBzb3VyY2VWZXJ0aWNlczogODE5MixcbiAgZGVmb3JtZWRWZXJ0aWNlczogMTYzODQsXG4gIGJvdW5kczogMjU2LFxuICBjaHVua3M6IDEwMjQsXG59O1xuXG4vKiogVGhlIHNvdXJjZSBvZiB0aGUgcmVjb3JkcyBvZiBhbiBlbnRyeS4gKi9cbnR5cGUgRW50cnlJbmZvID0ge1xuICBlbmdpbmU6IEVuZ2luZTtcbiAgbWVzaDogTWVzaDtcbiAgZW50aXR5SW5mbzogVWludDMyQXJyYXk7XG4gIHByaW1pdGl2ZXM6IFByaW1pdGl2ZVtdO1xuICAvKiogYG1lc2gucHJpbWl0aXZlUG9zaXRpb25VcGRhdGVDb3VudGAgdGhlIHNvdXJjZXMgd2VyZSB3cml0dGVuIGZvci4gKi9cbiAgcG9zaXRpb25VcGRhdGVDb3VudDogbnVtYmVyO1xuICAvKiogVGhlIG1vcnBoIGxheW91dCB0aGUgY2h1bmtzIHdlcmUgd3JpdHRlbiBmb3IgKHNlZSBgX19yZWZyZXNoTW9ycGhMYXlvdXRzYCkuICovXG4gIG1vcnBoUHJpbWl0aXZlQ291bnQ6IG51bWJlcjtcbiAgYmxlbmRTaGFwZU9mZnNldHM6IHJlYWRvbmx5IG51bWJlcltdO1xufTtcblxuLyoqIFRoZSBidWZmZXJzIG9mIHRoZSBtb3JwaCB0YXJnZXRzIChvd25lZCBieSBXZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkpLCB1bmRlZmluZWQgd2hlbiBub3QgY3JlYXRlZCB5ZXQuICovXG5leHBvcnQgaW50ZXJmYWNlIEdwdURlZm9ybU1vcnBoQnVmZmVycyB7XG4gIGJsZW5kU2hhcGVEYXRhPzogR1BVQnVmZmVyO1xuICBtb3JwaE9mZnNldHM/OiBHUFVCdWZmZXI7XG4gIG1vcnBoV2VpZ2h0cz86IEdQVUJ1ZmZlcjtcbn1cblxuLyoqXG4gKiBGaW5kcyB0aGUgYXR0cmlidXRlIGFjY2Vzc29yIG9mIGEgcHJpbWl0aXZlIGJ5IHRoZSBhdHRyaWJ1dGUgbmFtZSAoZS5nLiAnUE9TSVRJT04nLCAnSk9JTlRTXzAnKS5cbiAqL1xuZnVuY3Rpb24gZmluZEF0dHJpYnV0ZShwcmltaXRpdmU6IFByaW1pdGl2ZSwgbmFtZTogc3RyaW5nKTogQWNjZXNzb3IgfCB1bmRlZmluZWQge1xuICBmb3IgKGNvbnN0IHNlbWFudGljIG9mIHByaW1pdGl2ZS5hdHRyaWJ1dGVTZW1hbnRpY3MpIHtcbiAgICBpZiAoc2VtYW50aWMuc3BsaXQoJy4nKVswXSA9PT0gbmFtZSkge1xuICAgICAgcmV0dXJuIHByaW1pdGl2ZS5nZXRBdHRyaWJ1dGUoc2VtYW50aWMpO1xuICAgIH1cbiAgfVxuICByZXR1cm4gdW5kZWZpbmVkO1xufVxuXG4vKiogQSBjb21wdXRlIHN0YWdlIGFuZCBpdHMgYmluZCBncm91cC4gKi9cbnR5cGUgRGVmb3JtU3RhZ2UgPSB7XG4gIGxheW91dDogR1BVQmluZEdyb3VwTGF5b3V0O1xuICBwaXBlbGluZTogR1BVQ29tcHV0ZVBpcGVsaW5lO1xuICBiaW5kR3JvdXA/OiBHUFVCaW5kR3JvdXA7XG4gIGJpbmRHcm91cEJ1ZmZlcnM6IChHUFVCdWZmZXIgfCB1bmRlZmluZWQpW107XG59O1xuXG4vKipcbiAqIFRoZSB2ZXJ0ZXggZGVmb3JtYXRpb24gKGJsZW5kIHNoYXBlcywgdGhlbiBza2lubmluZykgb2YgdGhlIG1lc2hlcyBjdWxsZWQgb24gdGhlIEdQVSAoV2ViR3B1R3B1Q3VsbGluZykuXG4gKlxuICogVGhlIHZlcnRpY2VzIG9mIGV2ZXJ5IGluc3RhbmNlIG9mIGEgZGVmb3JtZWQgbWVzaCBhcmUgZGVmb3JtZWQgb25jZSBwZXIgZnJhbWUgYnkgYSBjb21wdXRlIHBhc3MgaW50byB0aGUgZGVmb3JtZWRcbiAqIHZlcnRleCBidWZmZXIsIHdoaWNoIHRoZSB2ZXJ0ZXggc2hhZGVycyByZWFkIChib3VuZCBhdCBncm91cCAwLCBiaW5kaW5nIDQ7IHNlZSBwcm9jZXNzR2VvbWV0cnkpIGluc3RlYWQgb2YgZGVmb3JtaW5nXG4gKiB0aGUgdmVydGljZXMgaW4gZXZlcnkgcmVuZGVyIHBhc3MuIFRoZSBwYXNzIGFsc28gY29tcHV0ZXMgdGhlIGJvdW5kaW5nIGJveCBvZiBlYWNoIGRlZm9ybWVkIGluc3RhbmNlLCB3aGljaCB0aGVcbiAqIGN1bGxpbmcgdGVzdHMgaW5zdGVhZCBvZiB0aGUgc3RhdGljIGxvY2FsIGJvdW5kaW5nIGJveCBvZiB0aGUgbWVzaC5cbiAqXG4gKiBFYWNoIGN1bGwgZ3JvdXAgb2YgYSBkZWZvcm1lZCBtZXNoIGFjcXVpcmVzIHRoZSBkZWZvcm1hdGlvbiBlbnRyeSBvZiB0aGUgbWVzaCdzIGluc3RhbmNlIHZhcmlhdGlvbiBkYXRhIChzaGFyZWQgYnlcbiAqIHRoZSB2aWV3cyBhbmQgcmVuZGVyIGJ1bmRsZXMgdGhhdCBkcmF3IHRoZSBtZXNoKSBhbmQgcmVsZWFzZXMgaXQgd2l0aCB0aGUgZ3JvdXAuXG4gKi9cbmV4cG9ydCBjbGFzcyBXZWJHcHVWZXJ0ZXhEZWZvcm1lciB7XG4gIHByaXZhdGUgX19kZXZpY2U6IEdQVURldmljZTtcbiAgcHJpdmF0ZSBfX3JlZ2lzdHJ5OiBHcHVEZWZvcm1SZWdpc3RyeTtcbiAgcHJpdmF0ZSBfX3N0YWdlOiBEZWZvcm1TdGFnZTtcbiAgcHJpdmF0ZSBfX3BhcmFtc0J1ZmZlcjogR1BVQnVmZmVyO1xuICBwcml2YXRlIF9fcGFyYW1zQXJyYXkgPSBuZXcgVWludDMyQXJyYXkoUGFyYW1zQnl0ZVNpemUgLyA0KTtcbiAgcHJpdmF0ZSBfX2R1bW15QnVmZmVyOiBHUFVCdWZmZXI7XG5cbiAgcHJpdmF0ZSBfX3NvdXJjZXNCdWZmZXIhOiBHUFVCdWZmZXI7XG4gIHByaXZhdGUgX19jaHVua3NCdWZmZXIhOiBHUFVCdWZmZXI7XG4gIHByaXZhdGUgX19kZWZvcm1lZEJ1ZmZlciE6IEdQVUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX2JvdW5kc0J1ZmZlciE6IEdQVUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX3NvdXJjZXNVMzIhOiBVaW50MzJBcnJheTtcbiAgcHJpdmF0ZSBfX3NvdXJjZXNGMzIhOiBGbG9hdDMyQXJyYXk7XG4gIHByaXZhdGUgX19jaHVua3NVMzIhOiBVaW50MzJBcnJheTtcbiAgcHJpdmF0ZSBfX3NvdXJjZXNEaXJ0eSA9IG5ldyBEaXJ0eVJhbmdlKCk7XG4gIHByaXZhdGUgX19jaHVua3NEaXJ0eSA9IG5ldyBEaXJ0eVJhbmdlKCk7XG5cbiAgcHJpdmF0ZSBfX2VudHJ5SW5mb3MgPSBuZXcgTWFwPEdwdURlZm9ybUVudHJ5LCBFbnRyeUluZm8+KCk7XG4gIHByaXZhdGUgX192ZXJzaW9uID0gMDtcbiAgcHJpdmF0ZSBfX2xhc3REaXNwYXRjaGVkVmVyc2lvbiA9IC0xO1xuICBwcml2YXRlIF9fcmVzZXRSZXF1ZXN0ZWQgPSBmYWxzZTtcbiAgLyoqIGBNZXNoLl9wcmltaXRpdmVQb3NpdGlvblVwZGF0ZVZlcnNpb25gIHdoZW4gdGhlIHNvdXJjZXMgd2VyZSBsYXN0IHJldmFsaWRhdGVkLiAqL1xuICBwcml2YXRlIF9fbGFzdFBvc2l0aW9uVXBkYXRlVmVyc2lvbiA9IC0xO1xuXG4gIGNvbnN0cnVjdG9yKGRldmljZTogR1BVRGV2aWNlKSB7XG4gICAgdGhpcy5fX2RldmljZSA9IGRldmljZTtcbiAgICB0aGlzLl9fcmVnaXN0cnkgPSBuZXcgR3B1RGVmb3JtUmVnaXN0cnkoSW5pdGlhbENhcGFjaXRpZXMpO1xuICAgIGNvbnN0IHIgPSAncmVhZC1vbmx5LXN0b3JhZ2UnO1xuICAgIGNvbnN0IHR5cGVzOiBHUFVCdWZmZXJCaW5kaW5nVHlwZVtdID0gW3IsICd1bmlmb3JtJywgciwgciwgciwgciwgciwgJ3N0b3JhZ2UnLCAnc3RvcmFnZSddO1xuICAgIGNvbnN0IGxheW91dCA9IGRldmljZS5jcmVhdGVCaW5kR3JvdXBMYXlvdXQoe1xuICAgICAgbGFiZWw6ICdHcHVTa2lubmluZy5kZWZvcm0nLFxuICAgICAgZW50cmllczogdHlwZXMubWFwKCh0eXBlLCBiaW5kaW5nKSA9PiAoeyBiaW5kaW5nLCB2aXNpYmlsaXR5OiBHUFVTaGFkZXJTdGFnZS5DT01QVVRFLCBidWZmZXI6IHsgdHlwZSB9IH0pKSxcbiAgICB9KTtcbiAgICBjb25zdCBwaXBlbGluZSA9IGRldmljZS5jcmVhdGVDb21wdXRlUGlwZWxpbmUoe1xuICAgICAgbGFiZWw6ICdHcHVTa2lubmluZy5kZWZvcm0nLFxuICAgICAgbGF5b3V0OiBkZXZpY2UuY3JlYXRlUGlwZWxpbmVMYXlvdXQoeyBiaW5kR3JvdXBMYXlvdXRzOiBbbGF5b3V0XSB9KSxcbiAgICAgIGNvbXB1dGU6IHtcbiAgICAgICAgbW9kdWxlOiBkZXZpY2UuY3JlYXRlU2hhZGVyTW9kdWxlKHsgbGFiZWw6ICdHcHVTa2lubmluZy5kZWZvcm0nLCBjb2RlOiBkZWZvcm1XZ3NsIH0pLFxuICAgICAgICBlbnRyeVBvaW50OiAnZGVmb3JtJyxcbiAgICAgIH0sXG4gICAgfSk7XG4gICAgdGhpcy5fX3N0YWdlID0geyBsYXlvdXQsIHBpcGVsaW5lLCBiaW5kR3JvdXBCdWZmZXJzOiBbXSB9O1xuICAgIHRoaXMuX19wYXJhbXNCdWZmZXIgPSBkZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgIGxhYmVsOiAnR3B1U2tpbm5pbmcucGFyYW1zJyxcbiAgICAgIHNpemU6IFBhcmFtc0J5dGVTaXplLFxuICAgICAgdXNhZ2U6IEdQVUJ1ZmZlclVzYWdlLlVOSUZPUk0gfCBHUFVCdWZmZXJVc2FnZS5DT1BZX0RTVCxcbiAgICB9KTtcbiAgICB0aGlzLl9fZHVtbXlCdWZmZXIgPSBkZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgIGxhYmVsOiAnR3B1U2tpbm5pbmcuZHVtbXknLFxuICAgICAgc2l6ZTogMTYsXG4gICAgICB1c2FnZTogR1BVQnVmZmVyVXNhZ2UuU1RPUkFHRSxcbiAgICB9KTtcbiAgICB0aGlzLl9fY3JlYXRlVGFibGVzKEluaXRpYWxDYXBhY2l0aWVzKTtcbiAgfVxuXG4gIC8qKiBUaGUgYm9va2tlZXBpbmcgb2YgdGhlIGFsbG9jYXRpb25zIChleHBvc2VkIGZvciB0ZXN0cyBhbmQgc3RhdGlzdGljcykuICovXG4gIGdldCByZWdpc3RyeSgpOiBHcHVEZWZvcm1SZWdpc3RyeSB7XG4gICAgcmV0dXJuIHRoaXMuX19yZWdpc3RyeTtcbiAgfVxuXG4gIC8qKiBUaGUgZGVmb3JtZWQgdmVydGljZXMsIHJlYWQgYnkgdGhlIHZlcnRleCBzaGFkZXJzIChncm91cCAwLCBiaW5kaW5nIDQpLiAqL1xuICBnZXQgZGVmb3JtZWRWZXJ0aWNlc0J1ZmZlcigpOiBHUFVCdWZmZXIge1xuICAgIHJldHVybiB0aGlzLl9fZGVmb3JtZWRCdWZmZXI7XG4gIH1cblxuICAvKiogVGhlIGJvdW5kaW5nIGJveGVzIG9mIHRoZSBkZWZvcm1lZCBpbnN0YW5jZXMsIHJlYWQgYnkgdGhlIGN1bGxpbmcuICovXG4gIGdldCBib3VuZHNCdWZmZXIoKTogR1BVQnVmZmVyIHtcbiAgICByZXR1cm4gdGhpcy5fX2JvdW5kc0J1ZmZlcjtcbiAgfVxuXG4gIC8qKiBXaGV0aGVyIGFueSBlbnRyeSBpcyBhbGl2ZS4gKi9cbiAgZ2V0IGhhc0VudHJpZXMoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX19yZWdpc3RyeS5lbnRyeUNvdW50ID4gMDtcbiAgfVxuXG4gIC8qKiBXaGV0aGVyIHRoZSB0YWJsZXMgY2hhbmdlZCBzaW5jZSB0aGUgbGFzdCBkaXNwYXRjaCAodGhlIGRlZm9ybWF0aW9uIG11c3QgcnVuIGFnYWluKS4gKi9cbiAgZ2V0IGlzQ2hhbmdlZCgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5fX3ZlcnNpb24gIT09IHRoaXMuX19sYXN0RGlzcGF0Y2hlZFZlcnNpb247XG4gIH1cblxuICAvKiogV2hldGhlciBhbiBhbGxvY2F0aW9uIGZhaWxlZCBzaW5jZSB0aGUgbGFzdCByZXNldCAodGhlIHRhYmxlcyBtdXN0IGdyb3cpLiAqL1xuICBnZXQgaXNPdmVyZmxvd2VkKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9fcmVnaXN0cnkuaXNPdmVyZmxvd2VkO1xuICB9XG5cbiAgLyoqXG4gICAqIFdoZXRoZXIgdGhlIGVudHJpZXMgY2FuIG5vIGxvbmdlciBiZSB1cGRhdGVkIGluIHBsYWNlICh0aGUgdmVydGV4IGNvdW50cyBvZiBhIG1lc2ggY2hhbmdlZCk6IGV2ZXJ5IGVudHJ5IG11c3QgYmVcbiAgICogZHJvcHBlZCB3aXRoIGByZXNldGAuXG4gICAqL1xuICBnZXQgaXNSZXNldFJlcXVlc3RlZCgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5fX3Jlc2V0UmVxdWVzdGVkO1xuICB9XG5cbiAgLyoqIFRoZSBjdXJyZW50IGNhcGFjaXRpZXMgb2YgdGhlIHRhYmxlcy4gKi9cbiAgZ2V0IGNhcGFjaXRpZXMoKTogUmVhZG9ubHk8R3B1RGVmb3JtQ2FwYWNpdGllcz4ge1xuICAgIHJldHVybiB0aGlzLl9fcmVnaXN0cnkuY2FwYWNpdGllcztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBkZWZvcm1hdGlvbiBvZiB0aGUgaW5zdGFuY2VzIG9mIGEgbWVzaCwgYWxsb2NhdGluZyBhbmQgd3JpdGluZyBpdHMgdGFibGVzIG9uIGZpcnN0IHVzZS5cbiAgICpcbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmVcbiAgICogQHBhcmFtIG1lc2ggLSBUaGUgbWVzaCAoYE1lc2guX25lZWRzQ29tcHV0ZURlZm9ybWF0aW9uYClcbiAgICogQHBhcmFtIGVudGl0eUluZm8gLSBUaGUgaW5zdGFuY2UgdmFyaWF0aW9uIGRhdGEgb2YgdGhlIG1lc2ggKGBNZXNoLl92YXJpYXRpb25FbnRpdHlJbmZvYCksIHdoaWNoIGlkZW50aWZpZXMgdGhlXG4gICAqICAgZGVmb3JtYXRpb246IGEgbmV3IGFycmF5IChpbnN0YW5jZXMgYWRkZWQgb3IgcmVtb3ZlZCkgaXMgYSBuZXcgZGVmb3JtYXRpb25cbiAgICogQHJldHVybnMgVGhlIGVudHJ5LCBvciB1bmRlZmluZWQgd2hlbiB0aGUgdGFibGVzIGFyZSBmdWxsIChkcmF3IHRoZSBtZXNoIHdpdGhvdXQgdGhlIEdQVSBjdWxsaW5nKVxuICAgKi9cbiAgYWNxdWlyZShlbmdpbmU6IEVuZ2luZSwgbWVzaDogTWVzaCwgZW50aXR5SW5mbzogVWludDMyQXJyYXkpOiBHcHVEZWZvcm1FbnRyeSB8IHVuZGVmaW5lZCB7XG4gICAgY29uc3QgcHJpbWl0aXZlczogUHJpbWl0aXZlW10gPSBbXTtcbiAgICBjb25zdCB2ZXJ0ZXhDb3VudHM6IG51bWJlcltdID0gW107XG4gICAgY29uc3QgcHJpbWl0aXZlTnVtYmVyID0gbWVzaC5nZXRQcmltaXRpdmVOdW1iZXIoKTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHByaW1pdGl2ZU51bWJlcjsgaSsrKSB7XG4gICAgICBjb25zdCBwcmltaXRpdmUgPSBtZXNoLmdldFByaW1pdGl2ZUF0KGkpO1xuICAgICAgY29uc3QgcG9zaXRpb24gPSBmaW5kQXR0cmlidXRlKHByaW1pdGl2ZSwgJ1BPU0lUSU9OJyk7XG4gICAgICBpZiAocG9zaXRpb24gPT09IHVuZGVmaW5lZCkge1xuICAgICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgICAgfVxuICAgICAgcHJpbWl0aXZlcy5wdXNoKHByaW1pdGl2ZSk7XG4gICAgICB2ZXJ0ZXhDb3VudHMucHVzaChwb3NpdGlvbi5lbGVtZW50Q291bnQpO1xuICAgIH1cbiAgICBjb25zdCByZXN1bHQgPSB0aGlzLl9fcmVnaXN0cnkuYWNxdWlyZShlbnRpdHlJbmZvLCB2ZXJ0ZXhDb3VudHMsIGVudGl0eUluZm8ubGVuZ3RoIC8gNCk7XG4gICAgaWYgKHJlc3VsdCA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICBpZiAocmVzdWx0LmlzTmV3KSB7XG4gICAgICBjb25zdCBpbmZvOiBFbnRyeUluZm8gPSB7XG4gICAgICAgIGVuZ2luZSxcbiAgICAgICAgbWVzaCxcbiAgICAgICAgZW50aXR5SW5mbyxcbiAgICAgICAgcHJpbWl0aXZlcyxcbiAgICAgICAgcG9zaXRpb25VcGRhdGVDb3VudDogbWVzaC5wcmltaXRpdmVQb3NpdGlvblVwZGF0ZUNvdW50LFxuICAgICAgICBtb3JwaFByaW1pdGl2ZUNvdW50OiAtMSxcbiAgICAgICAgYmxlbmRTaGFwZU9mZnNldHM6IFtdLFxuICAgICAgfTtcbiAgICAgIHRoaXMuX19lbnRyeUluZm9zLnNldChyZXN1bHQuZW50cnksIGluZm8pO1xuICAgICAgdGhpcy5fX3dyaXRlU291cmNlcyhyZXN1bHQuZW50cnksIGluZm8pO1xuICAgICAgdGhpcy5fX3dyaXRlQ2h1bmtzKHJlc3VsdC5lbnRyeSwgaW5mbyk7XG4gICAgICB0aGlzLl9fdmVyc2lvbisrO1xuICAgIH1cbiAgICByZXR1cm4gcmVzdWx0LmVudHJ5O1xuICB9XG5cbiAgLyoqXG4gICAqIFJlbW92ZXMgdGhlIHJlZmVyZW5jZSBvZiBhIGN1bGwgZ3JvdXAgdG8gYW4gZW50cnkgKGFmdGVyIHRoZSBjb21tYW5kcyB0aGF0IHVzZWQgaXQgd2VyZSBzdWJtaXR0ZWQpLlxuICAgKi9cbiAgcmVsZWFzZShlbnRyeTogR3B1RGVmb3JtRW50cnkpIHtcbiAgICBpZiAoIXRoaXMuX19yZWdpc3RyeS5yZWxlYXNlKGVudHJ5KSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICB0aGlzLl9fZW50cnlJbmZvcy5kZWxldGUoZW50cnkpO1xuICAgIGNvbnN0IGNodW5rcyA9IHRoaXMuX19jaHVua3NVMzI7XG4gICAgZm9yIChsZXQgayA9IDA7IGsgPCBlbnRyeS5jaHVua0NvdW50OyBrKyspIHtcbiAgICAgIC8vIEFuIHVudXNlZCBjaHVuayBzbG90IGRlZm9ybXMgbm8gdmVydGV4LlxuICAgICAgY2h1bmtzWyhlbnRyeS5jaHVua0Jhc2UgKyBrKSAqIENodW5rV29yZFNpemUgKyAxXSA9IDA7XG4gICAgfVxuICAgIHRoaXMuX19jaHVua3NEaXJ0eS5hZGQoZW50cnkuY2h1bmtCYXNlLCBlbnRyeS5jaHVua0Jhc2UgKyBlbnRyeS5jaHVua0NvdW50KTtcbiAgICB0aGlzLl9fdmVyc2lvbisrO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBpbmRleCBvZiB0aGUgZmlyc3QgZGVmb3JtZWQgdmVydGV4IG9mIGEgcHJpbWl0aXZlIGFtb25nIHRoZSBkZWZvcm1lZCB2ZXJ0aWNlcyBvZiBhbiBpbnN0YW5jZVxuICAgKiAoYFVuaWZvcm1EcmF3UGFyYW1ldGVycy5kZWZvcm1lZFZlcnRleE9mZnNldGApLCBvciB1bmRlZmluZWQgd2hlbiB0aGUgcHJpbWl0aXZlIGlzIG5vdCBvbmUgb2YgdGhlIGVudHJ5J3MgbWVzaC5cbiAgICovXG4gIGdldFByaW1pdGl2ZU9mZnNldChlbnRyeTogR3B1RGVmb3JtRW50cnksIHByaW1pdGl2ZTogUHJpbWl0aXZlKTogbnVtYmVyIHwgdW5kZWZpbmVkIHtcbiAgICBjb25zdCBpbmZvID0gdGhpcy5fX2VudHJ5SW5mb3MuZ2V0KGVudHJ5KTtcbiAgICBpZiAoaW5mbyA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICBjb25zdCBpbmRleCA9IGluZm8ucHJpbWl0aXZlcy5pbmRleE9mKHByaW1pdGl2ZSk7XG4gICAgcmV0dXJuIGluZGV4IDwgMCA/IHVuZGVmaW5lZCA6IGVudHJ5LnByaW1pdGl2ZU9mZnNldHNbaW5kZXhdO1xuICB9XG5cbiAgLyoqIFRoZSBpbmRleCBvZiB0aGUgZmlyc3QgZGVmb3JtZWQgdmVydGV4IG9mIGFuIGluc3RhbmNlICh0aGUgdyBvZiBpdHMgaW5zdGFuY2UgaWRzIG1pbnVzIDEpLiAqL1xuICBnZXRJbnN0YW5jZURlZm9ybWVkQmFzZShlbnRyeTogR3B1RGVmb3JtRW50cnksIGluc3RhbmNlSW5kZXg6IG51bWJlcik6IG51bWJlciB7XG4gICAgcmV0dXJuIGVudHJ5LmRlZm9ybWVkQmFzZSArIGluc3RhbmNlSW5kZXggKiBlbnRyeS52ZXJ0ZXhDb3VudDtcbiAgfVxuXG4gIC8qKiBUaGUgYm91bmRpbmcgYm94IHNsb3Qgb2YgYW4gaW5zdGFuY2UuICovXG4gIGdldEluc3RhbmNlQm91bmRzU2xvdChlbnRyeTogR3B1RGVmb3JtRW50cnksIGluc3RhbmNlSW5kZXg6IG51bWJlcik6IG51bWJlciB7XG4gICAgcmV0dXJuIGVudHJ5LmJvdW5kc0Jhc2UgKyBpbnN0YW5jZUluZGV4O1xuICB9XG5cbiAgLyoqXG4gICAqIFJld3JpdGVzIHRoZSB0YWJsZXMgdGhhdCBkZXBlbmQgb24gZGF0YSBjaGFuZ2VkIHNpbmNlIHRoZXkgd2VyZSB3cml0dGVuOiB0aGUgc291cmNlcyBvZiB0aGUgbWVzaGVzIHdob3NlIHZlcnRleFxuICAgKiBwb3NpdGlvbnMgd2VyZSB1cGRhdGVkLCBhbmQgdGhlIGNodW5rcyB3aGVuIHRoZSBsYXlvdXQgb2YgdGhlIG1vcnBoIHRhcmdldHMgY2hhbmdlZC4gQ2FsbCBvbmNlIHBlciBmcmFtZSBiZWZvcmVcbiAgICogYGVuY29kZWAuXG4gICAqL1xuICByZWZyZXNoKCkge1xuICAgIGNvbnN0IHBvc2l0aW9uVXBkYXRlVmVyc2lvbiA9IE1lc2guX3ByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlVmVyc2lvbjtcbiAgICBpZiAocG9zaXRpb25VcGRhdGVWZXJzaW9uICE9PSB0aGlzLl9fbGFzdFBvc2l0aW9uVXBkYXRlVmVyc2lvbikge1xuICAgICAgdGhpcy5fX2xhc3RQb3NpdGlvblVwZGF0ZVZlcnNpb24gPSBwb3NpdGlvblVwZGF0ZVZlcnNpb247XG4gICAgICB0aGlzLl9fcmVmcmVzaENoYW5nZWRTb3VyY2VzKCk7XG4gICAgfVxuICAgIHRoaXMuX19yZWZyZXNoTW9ycGhMYXlvdXRzKCk7XG4gIH1cblxuICAvKipcbiAgICogUmVjb3JkcyB0aGUgZGVmb3JtYXRpb24gY29tcHV0ZSBwYXNzIChhZnRlciBjbGVhcmluZyB0aGUgYm91bmRpbmcgYm94ZXMpIHdoZW4gdGhlcmUgaXMgYW55dGhpbmcgdG8gZGVmb3JtLlxuICAgKlxuICAgKiBAcGFyYW0gZW5jb2RlciAtIFRoZSBjb21tYW5kIGVuY29kZXIsIHN1Ym1pdHRlZCBiZWZvcmUgdGhlIGNvbW1hbmRzIHRoYXQgZHJhdyB0aGUgZGVmb3JtZWQgdmVydGljZXNcbiAgICogQHBhcmFtIHN0b3JhZ2VCdWZmZXIgLSBUaGUgc3RvcmFnZSBidWZmZXIgb2YgdGhlIEdQVSBpbnN0YW5jZSBkYXRhICh0aGUgYm9uZSBkYXRhKVxuICAgKiBAcGFyYW0gbW9ycGhCdWZmZXJzIC0gVGhlIGJ1ZmZlcnMgb2YgdGhlIG1vcnBoIHRhcmdldHNcbiAgICogQHBhcmFtIGdwdVRpbWVyIC0gV2hlbiBzZXQgKGFuZCBhIGZyYW1lIGlzIGJlaW5nIG1lYXN1cmVkKSwgbWVhc3VyZXMgdGhlIHBhc3MgYXMgJ0dwdVNraW5uaW5nJ1xuICAgKiBAcmV0dXJucyBUcnVlIHdoZW4gdGhlIHBhc3Mgd2FzIHJlY29yZGVkXG4gICAqL1xuICBlbmNvZGUoXG4gICAgZW5jb2RlcjogR1BVQ29tbWFuZEVuY29kZXIsXG4gICAgc3RvcmFnZUJ1ZmZlcjogR1BVQnVmZmVyLFxuICAgIG1vcnBoQnVmZmVyczogR3B1RGVmb3JtTW9ycGhCdWZmZXJzLFxuICAgIGdwdVRpbWVyPzogV2ViR3B1R3B1VGltZXJcbiAgKTogYm9vbGVhbiB7XG4gICAgY29uc3QgcmVnaXN0cnkgPSB0aGlzLl9fcmVnaXN0cnk7XG4gICAgaWYgKHJlZ2lzdHJ5LmVudHJ5Q291bnQgPT09IDApIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgY29uc3QgZGV2aWNlID0gdGhpcy5fX2RldmljZTtcbiAgICB0aGlzLl9fdXBsb2FkRGlydHkodGhpcy5fX3NvdXJjZXNCdWZmZXIsIHRoaXMuX19zb3VyY2VzVTMyLCB0aGlzLl9fc291cmNlc0RpcnR5LCBTb3VyY2VWZXJ0ZXhXb3JkU2l6ZSk7XG4gICAgdGhpcy5fX3VwbG9hZERpcnR5KHRoaXMuX19jaHVua3NCdWZmZXIsIHRoaXMuX19jaHVua3NVMzIsIHRoaXMuX19jaHVua3NEaXJ0eSwgQ2h1bmtXb3JkU2l6ZSk7XG5cbiAgICBjb25zdCBjaHVua0NvdW50ID0gcmVnaXN0cnkuY2h1bmtIaWdoV2F0ZXI7XG4gICAgY29uc3QgY2h1bmtzUGVyUm93ID0gTWF0aC5tYXgoMSwgTWF0aC5taW4oY2h1bmtDb3VudCwgTWF4V29ya2dyb3Vwc1BlckRpbWVuc2lvbikpO1xuICAgIGNvbnN0IHBhcmFtcyA9IHRoaXMuX19wYXJhbXNBcnJheTtcbiAgICBwYXJhbXNbMF0gPSBjaHVua0NvdW50O1xuICAgIHBhcmFtc1sxXSA9IGNodW5rc1BlclJvdztcbiAgICBkZXZpY2UucXVldWUud3JpdGVCdWZmZXIodGhpcy5fX3BhcmFtc0J1ZmZlciwgMCwgcGFyYW1zKTtcblxuICAgIGNvbnN0IHN0YWdlID0gdGhpcy5fX3N0YWdlO1xuICAgIGNvbnN0IGJ1ZmZlcnMgPSBbXG4gICAgICBzdG9yYWdlQnVmZmVyLFxuICAgICAgdGhpcy5fX3BhcmFtc0J1ZmZlcixcbiAgICAgIHRoaXMuX19zb3VyY2VzQnVmZmVyLFxuICAgICAgdGhpcy5fX2NodW5rc0J1ZmZlcixcbiAgICAgIG1vcnBoQnVmZmVycy5ibGVuZFNoYXBlRGF0YSA/PyB0aGlzLl9fZHVtbXlCdWZmZXIsXG4gICAgICBtb3JwaEJ1ZmZlcnMubW9ycGhPZmZzZXRzID8/IHRoaXMuX19kdW1teUJ1ZmZlcixcbiAgICAgIG1vcnBoQnVmZmVycy5tb3JwaFdlaWdodHMgPz8gdGhpcy5fX2R1bW15QnVmZmVyLFxuICAgICAgdGhpcy5fX2RlZm9ybWVkQnVmZmVyLFxuICAgICAgdGhpcy5fX2JvdW5kc0J1ZmZlcixcbiAgICBdO1xuICAgIGxldCBpc0JpbmRHcm91cFZhbGlkID0gc3RhZ2UuYmluZEdyb3VwICE9IG51bGw7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBidWZmZXJzLmxlbmd0aCAmJiBpc0JpbmRHcm91cFZhbGlkOyBpKyspIHtcbiAgICAgIGlzQmluZEdyb3VwVmFsaWQgPSBzdGFnZS5iaW5kR3JvdXBCdWZmZXJzW2ldID09PSBidWZmZXJzW2ldO1xuICAgIH1cbiAgICBpZiAoIWlzQmluZEdyb3VwVmFsaWQpIHtcbiAgICAgIHN0YWdlLmJpbmRHcm91cCA9IGRldmljZS5jcmVhdGVCaW5kR3JvdXAoe1xuICAgICAgICBsYWJlbDogJ0dwdVNraW5uaW5nLmRlZm9ybScsXG4gICAgICAgIGxheW91dDogc3RhZ2UubGF5b3V0LFxuICAgICAgICBlbnRyaWVzOiBidWZmZXJzLm1hcCgoYnVmZmVyLCBiaW5kaW5nKSA9PiAoeyBiaW5kaW5nLCByZXNvdXJjZTogeyBidWZmZXIgfSB9KSksXG4gICAgICB9KTtcbiAgICAgIHN0YWdlLmJpbmRHcm91cEJ1ZmZlcnMgPSBidWZmZXJzO1xuICAgIH1cblxuICAgIC8vIFRoZSBib3VuZGluZyBib3hlcyBhcmUgbWVyZ2VkIHdpdGggYXRvbWljTWF4LCBmcm9tIDAgKGVtcHR5KS5cbiAgICBlbmNvZGVyLmNsZWFyQnVmZmVyKHRoaXMuX19ib3VuZHNCdWZmZXIsIDAsIHJlZ2lzdHJ5LmJvdW5kc0hpZ2hXYXRlciAqIERlZm9ybUJvdW5kc0J5dGVTaXplKTtcbiAgICBjb25zdCBwYXNzRGVzY3JpcHRvcjogR1BVQ29tcHV0ZVBhc3NEZXNjcmlwdG9yID0geyBsYWJlbDogJ0dwdVNraW5uaW5nJyB9O1xuICAgIGNvbnN0IHRpbWVzdGFtcFdyaXRlcyA9IGdwdVRpbWVyPy5nZXRUaW1lc3RhbXBXcml0ZXMoJ0dwdVNraW5uaW5nJyk7XG4gICAgaWYgKHRpbWVzdGFtcFdyaXRlcyAhPSBudWxsKSB7XG4gICAgICBwYXNzRGVzY3JpcHRvci50aW1lc3RhbXBXcml0ZXMgPSB0aW1lc3RhbXBXcml0ZXM7XG4gICAgfVxuICAgIGNvbnN0IHBhc3MgPSBlbmNvZGVyLmJlZ2luQ29tcHV0ZVBhc3MocGFzc0Rlc2NyaXB0b3IpO1xuICAgIGlmIChjaHVua0NvdW50ID4gMCkge1xuICAgICAgcGFzcy5zZXRQaXBlbGluZShzdGFnZS5waXBlbGluZSk7XG4gICAgICBwYXNzLnNldEJpbmRHcm91cCgwLCBzdGFnZS5iaW5kR3JvdXAhKTtcbiAgICAgIHBhc3MuZGlzcGF0Y2hXb3JrZ3JvdXBzKGNodW5rc1BlclJvdywgTWF0aC5jZWlsKGNodW5rQ291bnQgLyBjaHVua3NQZXJSb3cpKTtcbiAgICB9XG4gICAgcGFzcy5lbmQoKTtcbiAgICB0aGlzLl9fbGFzdERpc3BhdGNoZWRWZXJzaW9uID0gdGhpcy5fX3ZlcnNpb247XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogVGhlIGNhcGFjaXRpZXMgdGhlIHRhYmxlcyBtdXN0IGdyb3cgdG8gYWZ0ZXIgYW4gYWxsb2NhdGlvbiBmYWlsZWQsIG9yIHVuZGVmaW5lZCB3aGVuIHRoZXkgZGlkIG5vdCBvdmVyZmxvdyBvclxuICAgKiBjYW5ub3QgZ3JvdyAodGhlIGRldmljZSBsaW1pdHMgYXJlIHJlYWNoZWQ7IHRoZSBmYWlsZWQgZHJhd3Mgc3RheSB1bmN1bGxlZCkuXG4gICAqL1xuICBnZXRHcm93bkNhcGFjaXRpZXMoKTogR3B1RGVmb3JtQ2FwYWNpdGllcyB8IHVuZGVmaW5lZCB7XG4gICAgY29uc3QgcmVnaXN0cnkgPSB0aGlzLl9fcmVnaXN0cnk7XG4gICAgaWYgKCFyZWdpc3RyeS5pc092ZXJmbG93ZWQpIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIGNvbnN0IHJlcXVpcmVkID0gcmVnaXN0cnkucmVxdWlyZWRDYXBhY2l0aWVzO1xuICAgIGNvbnN0IGN1cnJlbnQgPSByZWdpc3RyeS5jYXBhY2l0aWVzO1xuICAgIGNvbnN0IGxpbWl0cyA9IHRoaXMuX19kZXZpY2UubGltaXRzO1xuICAgIGNvbnN0IG1heEJ5dGVzID0gTWF0aC5taW4obGltaXRzLm1heFN0b3JhZ2VCdWZmZXJCaW5kaW5nU2l6ZSwgbGltaXRzLm1heEJ1ZmZlclNpemUpO1xuICAgIGNvbnN0IGdyb3cgPSAoY2FwYWNpdHk6IG51bWJlciwgbmVlZGVkOiBudW1iZXIsIGJ5dGVzUGVyU2xvdDogbnVtYmVyKSA9PiB7XG4gICAgICBsZXQgbmV4dCA9IGNhcGFjaXR5O1xuICAgICAgd2hpbGUgKG5leHQgPCBuZWVkZWQgKiAxLjI1KSB7XG4gICAgICAgIG5leHQgKj0gMjtcbiAgICAgIH1cbiAgICAgIHJldHVybiBNYXRoLm1heChjYXBhY2l0eSwgTWF0aC5taW4obmV4dCwgTWF0aC5mbG9vcihtYXhCeXRlcyAvIGJ5dGVzUGVyU2xvdCkpKTtcbiAgICB9O1xuICAgIGNvbnN0IGNhcGFjaXRpZXM6IEdwdURlZm9ybUNhcGFjaXRpZXMgPSB7XG4gICAgICBzb3VyY2VWZXJ0aWNlczogZ3JvdyhjdXJyZW50LnNvdXJjZVZlcnRpY2VzLCByZXF1aXJlZC5zb3VyY2VWZXJ0aWNlcywgU291cmNlVmVydGV4Qnl0ZVNpemUpLFxuICAgICAgZGVmb3JtZWRWZXJ0aWNlczogZ3JvdyhjdXJyZW50LmRlZm9ybWVkVmVydGljZXMsIHJlcXVpcmVkLmRlZm9ybWVkVmVydGljZXMsIERlZm9ybWVkVmVydGV4Qnl0ZVNpemUpLFxuICAgICAgYm91bmRzOiBncm93KGN1cnJlbnQuYm91bmRzLCByZXF1aXJlZC5ib3VuZHMsIERlZm9ybUJvdW5kc0J5dGVTaXplKSxcbiAgICAgIGNodW5rczogZ3JvdyhjdXJyZW50LmNodW5rcywgcmVxdWlyZWQuY2h1bmtzLCBDaHVua0J5dGVTaXplKSxcbiAgICB9O1xuICAgIGlmIChcbiAgICAgIGNhcGFjaXRpZXMuc291cmNlVmVydGljZXMgPT09IGN1cnJlbnQuc291cmNlVmVydGljZXMgJiZcbiAgICAgIGNhcGFjaXRpZXMuZGVmb3JtZWRWZXJ0aWNlcyA9PT0gY3VycmVudC5kZWZvcm1lZFZlcnRpY2VzICYmXG4gICAgICBjYXBhY2l0aWVzLmJvdW5kcyA9PT0gY3VycmVudC5ib3VuZHMgJiZcbiAgICAgIGNhcGFjaXRpZXMuY2h1bmtzID09PSBjdXJyZW50LmNodW5rc1xuICAgICkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgcmV0dXJuIGNhcGFjaXRpZXM7XG4gIH1cblxuICAvKipcbiAgICogRHJvcHMgZXZlcnkgZW50cnkgYW5kIHJlY3JlYXRlcyB0aGUgdGFibGVzLiBUaGUgY3VsbCBncm91cHMgdGhhdCByZWZlcmVuY2VkIHRoZSBlbnRyaWVzIG11c3QgYmUgZHJvcHBlZCBhcyB3ZWxsLFxuICAgKiBhbmQgdGhlIHJlbmRlciBidW5kbGVzIHRoYXQgYm91bmQgdGhlIGRlZm9ybWVkIHZlcnRleCBidWZmZXIuXG4gICAqL1xuICByZXNldChjYXBhY2l0aWVzOiBHcHVEZWZvcm1DYXBhY2l0aWVzKSB7XG4gICAgdGhpcy5fX2Rlc3Ryb3lUYWJsZXMoKTtcbiAgICB0aGlzLl9fY3JlYXRlVGFibGVzKGNhcGFjaXRpZXMpO1xuICAgIHRoaXMuX19yZWdpc3RyeS5yZXNldChjYXBhY2l0aWVzKTtcbiAgICB0aGlzLl9fZW50cnlJbmZvcy5jbGVhcigpO1xuICAgIHRoaXMuX19yZXNldFJlcXVlc3RlZCA9IGZhbHNlO1xuICAgIHRoaXMuX192ZXJzaW9uKys7XG4gIH1cblxuICAvKiogUmVsZWFzZXMgdGhlIEdQVSByZXNvdXJjZXMuICovXG4gIGRlc3Ryb3koKSB7XG4gICAgdGhpcy5fX2Rlc3Ryb3lUYWJsZXMoKTtcbiAgICB0aGlzLl9fcGFyYW1zQnVmZmVyLmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fZHVtbXlCdWZmZXIuZGVzdHJveSgpO1xuICB9XG5cbiAgcHJpdmF0ZSBfX2NyZWF0ZVRhYmxlcyhjYXBhY2l0aWVzOiBHcHVEZWZvcm1DYXBhY2l0aWVzKSB7XG4gICAgY29uc3QgZGV2aWNlID0gdGhpcy5fX2RldmljZTtcbiAgICB0aGlzLl9fc291cmNlc0J1ZmZlciA9IGRldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgbGFiZWw6ICdHcHVTa2lubmluZy5zb3VyY2VzJyxcbiAgICAgIHNpemU6IGNhcGFjaXRpZXMuc291cmNlVmVydGljZXMgKiBTb3VyY2VWZXJ0ZXhCeXRlU2l6ZSxcbiAgICAgIHVzYWdlOiBHUFVCdWZmZXJVc2FnZS5TVE9SQUdFIHwgR1BVQnVmZmVyVXNhZ2UuQ09QWV9EU1QsXG4gICAgfSk7XG4gICAgdGhpcy5fX2NodW5rc0J1ZmZlciA9IGRldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgbGFiZWw6ICdHcHVTa2lubmluZy5jaHVua3MnLFxuICAgICAgc2l6ZTogY2FwYWNpdGllcy5jaHVua3MgKiBDaHVua0J5dGVTaXplLFxuICAgICAgdXNhZ2U6IEdQVUJ1ZmZlclVzYWdlLlNUT1JBR0UgfCBHUFVCdWZmZXJVc2FnZS5DT1BZX0RTVCxcbiAgICB9KTtcbiAgICAvLyBCb3VuZCBpbiBncm91cCAwIG9mIHRoZSBkcmF3czogcmVwbGFjaW5nIGl0IHJlcXVpcmVzIHJlLXJlY29yZGluZyB0aGUgcmVuZGVyIGJ1bmRsZXMuXG4gICAgdGhpcy5fX2RlZm9ybWVkQnVmZmVyID0gZGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICBsYWJlbDogJ0dwdVNraW5uaW5nLmRlZm9ybWVkVmVydGljZXMnLFxuICAgICAgc2l6ZTogY2FwYWNpdGllcy5kZWZvcm1lZFZlcnRpY2VzICogRGVmb3JtZWRWZXJ0ZXhCeXRlU2l6ZSxcbiAgICAgIC8vIENPUFlfU1JDIGxldHMgdGVzdHMgYW5kIHRvb2xzIHJlYWQgYmFjayB0aGUgZGVmb3JtZWQgdmVydGljZXMuXG4gICAgICB1c2FnZTogR1BVQnVmZmVyVXNhZ2UuU1RPUkFHRSB8IEdQVUJ1ZmZlclVzYWdlLkNPUFlfU1JDLFxuICAgIH0pO1xuICAgIHRoaXMuX19ib3VuZHNCdWZmZXIgPSBkZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgIGxhYmVsOiAnR3B1U2tpbm5pbmcuYm91bmRzJyxcbiAgICAgIHNpemU6IGNhcGFjaXRpZXMuYm91bmRzICogRGVmb3JtQm91bmRzQnl0ZVNpemUsXG4gICAgICB1c2FnZTogR1BVQnVmZmVyVXNhZ2UuU1RPUkFHRSB8IEdQVUJ1ZmZlclVzYWdlLkNPUFlfRFNUIHwgR1BVQnVmZmVyVXNhZ2UuQ09QWV9TUkMsXG4gICAgfSk7XG4gICAgY29uc3Qgc291cmNlcyA9IG5ldyBBcnJheUJ1ZmZlcihjYXBhY2l0aWVzLnNvdXJjZVZlcnRpY2VzICogU291cmNlVmVydGV4Qnl0ZVNpemUpO1xuICAgIHRoaXMuX19zb3VyY2VzVTMyID0gbmV3IFVpbnQzMkFycmF5KHNvdXJjZXMpO1xuICAgIHRoaXMuX19zb3VyY2VzRjMyID0gbmV3IEZsb2F0MzJBcnJheShzb3VyY2VzKTtcbiAgICB0aGlzLl9fY2h1bmtzVTMyID0gbmV3IFVpbnQzMkFycmF5KGNhcGFjaXRpZXMuY2h1bmtzICogQ2h1bmtXb3JkU2l6ZSk7XG4gICAgdGhpcy5fX3NvdXJjZXNEaXJ0eS5jbGVhcigpO1xuICAgIC8vIFRoZSBuZXcgY2h1bmsgYnVmZmVyIGlzIHVuaW5pdGlhbGl6ZWQ6IHVwbG9hZCBpdCB3aG9sZSAoYWxsIHVudXNlZCkgb25jZS5cbiAgICB0aGlzLl9fY2h1bmtzRGlydHkuY2xlYXIoKTtcbiAgICB0aGlzLl9fY2h1bmtzRGlydHkuYWRkKDAsIGNhcGFjaXRpZXMuY2h1bmtzKTtcbiAgICB0aGlzLl9fc3RhZ2UuYmluZEdyb3VwID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19zdGFnZS5iaW5kR3JvdXBCdWZmZXJzID0gW107XG4gIH1cblxuICBwcml2YXRlIF9fZGVzdHJveVRhYmxlcygpIHtcbiAgICB0aGlzLl9fc291cmNlc0J1ZmZlcj8uZGVzdHJveSgpO1xuICAgIHRoaXMuX19jaHVua3NCdWZmZXI/LmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fZGVmb3JtZWRCdWZmZXI/LmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fYm91bmRzQnVmZmVyPy5kZXN0cm95KCk7XG4gIH1cblxuICBwcml2YXRlIF9fdXBsb2FkRGlydHkoYnVmZmVyOiBHUFVCdWZmZXIsIG1pcnJvcjogVWludDMyQXJyYXksIGRpcnR5OiBEaXJ0eVJhbmdlLCB3b3Jkc1BlclNsb3Q6IG51bWJlcikge1xuICAgIGlmIChkaXJ0eS5pc0VtcHR5KSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IGJlZ2luID0gZGlydHkubWluICogd29yZHNQZXJTbG90O1xuICAgIGNvbnN0IGVuZCA9IE1hdGgubWluKGRpcnR5Lm1heCAqIHdvcmRzUGVyU2xvdCwgbWlycm9yLmxlbmd0aCk7XG4gICAgdGhpcy5fX2RldmljZS5xdWV1ZS53cml0ZUJ1ZmZlcihidWZmZXIsIGJlZ2luICogNCwgbWlycm9yLCBiZWdpbiwgZW5kIC0gYmVnaW4pO1xuICAgIGRpcnR5LmNsZWFyKCk7XG4gIH1cblxuICAvKipcbiAgICogV3JpdGVzIHRoZSB1bmRlZm9ybWVkIHZlcnRpY2VzIG9mIHRoZSBwcmltaXRpdmVzIG9mIGFuIGVudHJ5J3MgbWVzaC5cbiAgICovXG4gIHByaXZhdGUgX193cml0ZVNvdXJjZXMoZW50cnk6IEdwdURlZm9ybUVudHJ5LCBpbmZvOiBFbnRyeUluZm8pIHtcbiAgICBjb25zdCB1MzIgPSB0aGlzLl9fc291cmNlc1UzMjtcbiAgICBjb25zdCBmMzIgPSB0aGlzLl9fc291cmNlc0YzMjtcbiAgICBmb3IgKGxldCBwID0gMDsgcCA8IGluZm8ucHJpbWl0aXZlcy5sZW5ndGg7IHArKykge1xuICAgICAgY29uc3QgcHJpbWl0aXZlID0gaW5mby5wcmltaXRpdmVzW3BdO1xuICAgICAgY29uc3QgcG9zaXRpb24gPSBuZXcgQXR0cmlidXRlUmVhZGVyKGZpbmRBdHRyaWJ1dGUocHJpbWl0aXZlLCAnUE9TSVRJT04nKSk7XG4gICAgICBjb25zdCBub3JtYWwgPSBuZXcgQXR0cmlidXRlUmVhZGVyKGZpbmRBdHRyaWJ1dGUocHJpbWl0aXZlLCAnTk9STUFMJykpO1xuICAgICAgY29uc3Qgam9pbnRzID0gbmV3IEF0dHJpYnV0ZVJlYWRlcihmaW5kQXR0cmlidXRlKHByaW1pdGl2ZSwgJ0pPSU5UU18wJykpO1xuICAgICAgY29uc3Qgd2VpZ2h0cyA9IG5ldyBBdHRyaWJ1dGVSZWFkZXIoZmluZEF0dHJpYnV0ZShwcmltaXRpdmUsICdXRUlHSFRTXzAnKSk7XG4gICAgICBjb25zdCBiYXJ5Q2VudHJpY0Nvb3JkID0gbmV3IEF0dHJpYnV0ZVJlYWRlcihmaW5kQXR0cmlidXRlKHByaW1pdGl2ZSwgJ0JBUllfQ0VOVFJJQ19DT09SRCcpKTtcbiAgICAgIGNvbnN0IGJhc2UgPSBlbnRyeS5zb3VyY2VCYXNlICsgZW50cnkucHJpbWl0aXZlT2Zmc2V0c1twXTtcbiAgICAgIGNvbnN0IHZlcnRleENvdW50ID0gZW50cnkucHJpbWl0aXZlVmVydGV4Q291bnRzW3BdO1xuICAgICAgZm9yIChsZXQgdiA9IDA7IHYgPCB2ZXJ0ZXhDb3VudDsgdisrKSB7XG4gICAgICAgIGNvbnN0IHcgPSAoYmFzZSArIHYpICogU291cmNlVmVydGV4V29yZFNpemU7XG4gICAgICAgIGYzMlt3XSA9IHBvc2l0aW9uLnJlYWQodiwgMCk7XG4gICAgICAgIGYzMlt3ICsgMV0gPSBwb3NpdGlvbi5yZWFkKHYsIDEpO1xuICAgICAgICBmMzJbdyArIDJdID0gcG9zaXRpb24ucmVhZCh2LCAyKTtcbiAgICAgICAgLy8gVGhlIHZlcnRleCBpbmRleCBvZiB0aGUgbW9ycGggdGFyZ2V0cywgYXMgcHJvY2Vzc0dlb21ldHJ5IHJlYWRzIGl0IGZyb20gdGhlIGJhcnljZW50cmljIGNvb3JkaW5hdGUuXG4gICAgICAgIHUzMlt3ICsgM10gPSBiYXJ5Q2VudHJpY0Nvb3JkLmV4aXN0cyA/IE1hdGgubWF4KDAsIE1hdGgudHJ1bmMoYmFyeUNlbnRyaWNDb29yZC5yZWFkKHYsIDMpKSkgOiB2O1xuICAgICAgICBpZiAobm9ybWFsLmV4aXN0cykge1xuICAgICAgICAgIGYzMlt3ICsgNF0gPSBub3JtYWwucmVhZCh2LCAwKTtcbiAgICAgICAgICBmMzJbdyArIDVdID0gbm9ybWFsLnJlYWQodiwgMSk7XG4gICAgICAgICAgZjMyW3cgKyA2XSA9IG5vcm1hbC5yZWFkKHYsIDIpO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIGYzMlt3ICsgNF0gPSAwO1xuICAgICAgICAgIGYzMlt3ICsgNV0gPSAwO1xuICAgICAgICAgIGYzMlt3ICsgNl0gPSAwO1xuICAgICAgICB9XG4gICAgICAgIGYzMlt3ICsgN10gPSAwO1xuICAgICAgICBmb3IgKGxldCBjID0gMDsgYyA8IDQ7IGMrKykge1xuICAgICAgICAgIHUzMlt3ICsgOCArIGNdID0gam9pbnRzLmV4aXN0cyA/IE1hdGgubWF4KDAsIE1hdGgudHJ1bmMoam9pbnRzLnJlYWQodiwgYykpKSA6IDA7XG4gICAgICAgICAgZjMyW3cgKyAxMiArIGNdID0gd2VpZ2h0cy5leGlzdHMgPyB3ZWlnaHRzLnJlYWQodiwgYykgOiAwO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICAgIHRoaXMuX19zb3VyY2VzRGlydHkuYWRkKGVudHJ5LnNvdXJjZUJhc2UsIGVudHJ5LnNvdXJjZUJhc2UgKyBlbnRyeS52ZXJ0ZXhDb3VudCk7XG4gIH1cblxuICAvKipcbiAgICogV3JpdGVzIHRoZSBjaHVua3Mgb2YgYW4gZW50cnk6IHRoZSBzb3VyY2UgYW5kIGRlc3RpbmF0aW9uIHJhbmdlcywgdGhlIHNrZWxldG9uIGFuZCB0aGUgbW9ycGggdGFyZ2V0cyBhcHBsaWVkIHRvXG4gICAqIGVhY2ggcHJpbWl0aXZlIG9mIGVhY2ggaW5zdGFuY2UuXG4gICAqL1xuICBwcml2YXRlIF9fd3JpdGVDaHVua3MoZW50cnk6IEdwdURlZm9ybUVudHJ5LCBpbmZvOiBFbnRyeUluZm8pIHtcbiAgICBjb25zdCBlbmdpbmUgPSBpbmZvLmVuZ2luZTtcbiAgICBjb25zdCBlbnRpdHlJbmZvID0gaW5mby5lbnRpdHlJbmZvO1xuICAgIGluZm8ubW9ycGhQcmltaXRpdmVDb3VudCA9IFByaW1pdGl2ZS5nZXRQcmltaXRpdmVDb3VudEhhc01vcnBoKCk7XG4gICAgaW5mby5ibGVuZFNoYXBlT2Zmc2V0cyA9IEJsZW5kU2hhcGVDb21wb25lbnQuZ2V0T2Zmc2V0c0luVW5pZm9ybShlbmdpbmUpO1xuICAgIGNvbnN0IG1vcnBoT2Zmc2V0cyA9IFByaW1pdGl2ZS5nZXRNb3JwaFVuaWZvcm1EYXRhT2Zmc2V0cygpO1xuICAgIGNvbnN0IGJsZW5kU2hhcGVPZmZzZXRzID0gaW5mby5ibGVuZFNoYXBlT2Zmc2V0cztcblxuICAgIC8vIFRoZSBzdG9yYWdlIGxvY2F0aW9ucyBvZiB0aGUgU2tlbGV0YWxDb21wb25lbnQgbWVtYmVycywgd2l0aCB0aGUgc2FtZSBmb3JtdWxhIGFzIHRoZSBnZXR0ZXJzIGdlbmVyYXRlZCBieVxuICAgIC8vIFdlYkdwdVN0cmF0ZWd5QmFzaWMuZ2V0VmVydGV4U2hhZGVyTWV0aG9kRGVmaW5pdGlvbnNfc3RvcmFnZUJ1ZmZlciAoVmVjNCBtZW1iZXJzKS5cbiAgICBjb25zdCBjb3VudFBlckJ1ZmZlclZpZXcgPSBDb21wb25lbnQuZ2V0Q29tcG9uZW50Q291bnRQZXJCdWZmZXJWaWV3KGVuZ2luZSkuZ2V0KFNrZWxldGFsQ29tcG9uZW50KSA/PyAxO1xuICAgIGNvbnN0IGxvY2F0aW9uT2Zmc2V0cyA9IENvbXBvbmVudC5nZXRMb2NhdGlvbk9mZnNldE9mTWVtYmVyT2ZDb21wb25lbnQoXG4gICAgICBlbmdpbmUsXG4gICAgICBTa2VsZXRhbENvbXBvbmVudCxcbiAgICAgIENvbXBvbmVudC5fZ2V0VmFyaWFibGVMZW5ndGhMb2NhdGlvbk1lbWJlck5hbWUoJ2JvbmVEYXRhJylcbiAgICApO1xuICAgIGNvbnN0IGluZm9PZmZzZXRzID0gQ29tcG9uZW50LmdldExvY2F0aW9uT2Zmc2V0T2ZNZW1iZXJPZkNvbXBvbmVudChlbmdpbmUsIFNrZWxldGFsQ29tcG9uZW50LCAnYm9uZURhdGFJbmZvJyk7XG5cbiAgICBjb25zdCBjaHVua3MgPSB0aGlzLl9fY2h1bmtzVTMyO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgZW50cnkuaW5zdGFuY2VDb3VudDsgaSsrKSB7XG4gICAgICBjb25zdCBza2VsZXRhbFNJRCA9IGVudGl0eUluZm9bNCAqIGkgKyAxXTtcbiAgICAgIGNvbnN0IGJsZW5kU2hhcGVTSUQgPSBlbnRpdHlJbmZvWzQgKiBpICsgMl07XG4gICAgICBsZXQgYm9uZURhdGFMb2NhdGlvbkluZGV4ID0gSW52YWxpZDtcbiAgICAgIGxldCBib25lRGF0YUluZm9JbmRleCA9IDA7XG4gICAgICBpZiAoc2tlbGV0YWxTSUQgIT09IEludmFsaWQpIHtcbiAgICAgICAgY29uc3QgYnVmZmVyVmlld0luZGV4ID0gTWF0aC5mbG9vcihza2VsZXRhbFNJRCAvIGNvdW50UGVyQnVmZmVyVmlldyk7XG4gICAgICAgIGNvbnN0IGluZGV4SW5CdWZmZXJWaWV3ID0gc2tlbGV0YWxTSUQgJSBjb3VudFBlckJ1ZmZlclZpZXc7XG4gICAgICAgIGJvbmVEYXRhTG9jYXRpb25JbmRleCA9IChsb2NhdGlvbk9mZnNldHNbYnVmZmVyVmlld0luZGV4XSA/PyAwKSArIGluZGV4SW5CdWZmZXJWaWV3O1xuICAgICAgICBib25lRGF0YUluZm9JbmRleCA9IChpbmZvT2Zmc2V0c1tidWZmZXJWaWV3SW5kZXhdID8/IDApICsgaW5kZXhJbkJ1ZmZlclZpZXc7XG4gICAgICB9XG4gICAgICBjb25zdCBpbnN0YW5jZURlZm9ybWVkQmFzZSA9IHRoaXMuZ2V0SW5zdGFuY2VEZWZvcm1lZEJhc2UoZW50cnksIGkpO1xuICAgICAgY29uc3QgYm91bmRzU2xvdCA9IHRoaXMuZ2V0SW5zdGFuY2VCb3VuZHNTbG90KGVudHJ5LCBpKTtcbiAgICAgIGxldCBjaHVua0luZGV4ID0gZW50cnkuY2h1bmtCYXNlICsgaSAqIGVudHJ5LmNodW5rQ291bnRQZXJJbnN0YW5jZTtcbiAgICAgIGZvciAobGV0IHAgPSAwOyBwIDwgaW5mby5wcmltaXRpdmVzLmxlbmd0aDsgcCsrKSB7XG4gICAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IGluZm8ucHJpbWl0aXZlc1twXTtcbiAgICAgICAgLy8gVGhlIHNhbWUgY29uZGl0aW9uIGFzIHRoZSB2ZXJ0ZXggc2hhZGVycyAoUk5fSVNfTU9SUEhJTkcgYW5kIHVuaWZvcm1EcmF3UGFyYW1ldGVycy5tb3JwaFRhcmdldE51bWJlciksIGZvclxuICAgICAgICAvLyB0aGUgaW5zdGFuY2VzIHdpdGggYSBibGVuZCBzaGFwZSBjb21wb25lbnQuXG4gICAgICAgIGxldCBtb3JwaE9mZnNldEJhc2UgPSAwO1xuICAgICAgICBsZXQgbW9ycGhUYXJnZXRDb3VudCA9IDA7XG4gICAgICAgIGxldCBtb3JwaFdlaWdodEJhc2UgPSAwO1xuICAgICAgICBjb25zdCB0YXJnZXRDb3VudCA9IHByaW1pdGl2ZS50YXJnZXRzLmxlbmd0aDtcbiAgICAgICAgY29uc3QgbW9ycGhJbmRleCA9IFByaW1pdGl2ZS5nZXRQcmltaXRpdmVJZHhIYXNNb3JwaChwcmltaXRpdmUucHJpbWl0aXZlVWlkKTtcbiAgICAgICAgaWYgKHRhcmdldENvdW50ID4gMCAmJiBibGVuZFNoYXBlU0lEICE9PSBJbnZhbGlkICYmIG1vcnBoSW5kZXggIT09IHVuZGVmaW5lZCkge1xuICAgICAgICAgIGNvbnN0IHdlaWdodEJhc2UgPSBibGVuZFNoYXBlT2Zmc2V0c1tibGVuZFNoYXBlU0lEXTtcbiAgICAgICAgICBpZiAod2VpZ2h0QmFzZSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgICAgICBtb3JwaE9mZnNldEJhc2UgPSBtb3JwaE9mZnNldHNbbW9ycGhJbmRleF0gPz8gMDtcbiAgICAgICAgICAgIG1vcnBoVGFyZ2V0Q291bnQgPSB0YXJnZXRDb3VudDtcbiAgICAgICAgICAgIG1vcnBoV2VpZ2h0QmFzZSA9IHdlaWdodEJhc2U7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICAgIGNvbnN0IHByaW1pdGl2ZU9mZnNldCA9IGVudHJ5LnByaW1pdGl2ZU9mZnNldHNbcF07XG4gICAgICAgIGNvbnN0IHZlcnRleENvdW50ID0gZW50cnkucHJpbWl0aXZlVmVydGV4Q291bnRzW3BdO1xuICAgICAgICBmb3IgKGxldCBrID0gMDsgayA8IGVudHJ5LnByaW1pdGl2ZUNodW5rQ291bnRzW3BdOyBrKyspIHtcbiAgICAgICAgICBjb25zdCBmaXJzdCA9IGsgKiBHcHVEZWZvcm1DaHVua1NpemU7XG4gICAgICAgICAgY29uc3QgdyA9IGNodW5rSW5kZXggKiBDaHVua1dvcmRTaXplO1xuICAgICAgICAgIGNodW5rc1t3XSA9IGVudHJ5LnNvdXJjZUJhc2UgKyBwcmltaXRpdmVPZmZzZXQgKyBmaXJzdDtcbiAgICAgICAgICBjaHVua3NbdyArIDFdID0gTWF0aC5taW4oR3B1RGVmb3JtQ2h1bmtTaXplLCB2ZXJ0ZXhDb3VudCAtIGZpcnN0KTtcbiAgICAgICAgICBjaHVua3NbdyArIDJdID0gaW5zdGFuY2VEZWZvcm1lZEJhc2UgKyBwcmltaXRpdmVPZmZzZXQgKyBmaXJzdDtcbiAgICAgICAgICBjaHVua3NbdyArIDNdID0gYm91bmRzU2xvdDtcbiAgICAgICAgICBjaHVua3NbdyArIDRdID0gYm9uZURhdGFMb2NhdGlvbkluZGV4O1xuICAgICAgICAgIGNodW5rc1t3ICsgNV0gPSBib25lRGF0YUluZm9JbmRleDtcbiAgICAgICAgICBjaHVua3NbdyArIDZdID0gbW9ycGhPZmZzZXRCYXNlO1xuICAgICAgICAgIGNodW5rc1t3ICsgN10gPSBtb3JwaFRhcmdldENvdW50O1xuICAgICAgICAgIGNodW5rc1t3ICsgOF0gPSBtb3JwaFdlaWdodEJhc2U7XG4gICAgICAgICAgY2h1bmtzW3cgKyA5XSA9IDA7XG4gICAgICAgICAgY2h1bmtzW3cgKyAxMF0gPSAwO1xuICAgICAgICAgIGNodW5rc1t3ICsgMTFdID0gMDtcbiAgICAgICAgICBjaHVua0luZGV4Kys7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgdGhpcy5fX2NodW5rc0RpcnR5LmFkZChlbnRyeS5jaHVua0Jhc2UsIGVudHJ5LmNodW5rQmFzZSArIGVudHJ5LmNodW5rQ291bnQpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJld3JpdGVzIHRoZSBzb3VyY2VzIG9mIHRoZSBtZXNoZXMgd2hvc2UgdmVydGV4IHBvc2l0aW9ucyB3ZXJlIHVwZGF0ZWQuIFdoZW4gdGhlIHZlcnRleCBjb3VudHMgY2hhbmdlZCwgdGhlIGVudHJ5XG4gICAqIGxheW91dCBpcyBubyBsb25nZXIgdmFsaWQgYW5kIGEgcmVzZXQgaXMgcmVxdWVzdGVkLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3JlZnJlc2hDaGFuZ2VkU291cmNlcygpIHtcbiAgICBmb3IgKGNvbnN0IFtlbnRyeSwgaW5mb10gb2YgdGhpcy5fX2VudHJ5SW5mb3MpIHtcbiAgICAgIGNvbnN0IG1lc2ggPSBpbmZvLm1lc2g7XG4gICAgICBpZiAobWVzaC5wcmltaXRpdmVQb3NpdGlvblVwZGF0ZUNvdW50ID09PSBpbmZvLnBvc2l0aW9uVXBkYXRlQ291bnQpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBpbmZvLnBvc2l0aW9uVXBkYXRlQ291bnQgPSBtZXNoLnByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlQ291bnQ7XG4gICAgICBsZXQgaXNMYXlvdXRWYWxpZCA9IG1lc2guZ2V0UHJpbWl0aXZlTnVtYmVyKCkgPT09IGluZm8ucHJpbWl0aXZlcy5sZW5ndGg7XG4gICAgICBmb3IgKGxldCBwID0gMDsgcCA8IGluZm8ucHJpbWl0aXZlcy5sZW5ndGggJiYgaXNMYXlvdXRWYWxpZDsgcCsrKSB7XG4gICAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IG1lc2guZ2V0UHJpbWl0aXZlQXQocCk7XG4gICAgICAgIGNvbnN0IHBvc2l0aW9uID0gZmluZEF0dHJpYnV0ZShwcmltaXRpdmUsICdQT1NJVElPTicpO1xuICAgICAgICBpc0xheW91dFZhbGlkID1cbiAgICAgICAgICBwcmltaXRpdmUgPT09IGluZm8ucHJpbWl0aXZlc1twXSAmJlxuICAgICAgICAgIHBvc2l0aW9uICE9PSB1bmRlZmluZWQgJiZcbiAgICAgICAgICBwb3NpdGlvbi5lbGVtZW50Q291bnQgPT09IGVudHJ5LnByaW1pdGl2ZVZlcnRleENvdW50c1twXTtcbiAgICAgIH1cbiAgICAgIGlmICghaXNMYXlvdXRWYWxpZCkge1xuICAgICAgICB0aGlzLl9fcmVzZXRSZXF1ZXN0ZWQgPSB0cnVlO1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIHRoaXMuX193cml0ZVNvdXJjZXMoZW50cnksIGluZm8pO1xuICAgICAgdGhpcy5fX3ZlcnNpb24rKztcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUmV3cml0ZXMgdGhlIGNodW5rcyBvZiB0aGUgZW50cmllcyB3aGVuIHRoZSBtb3JwaCB0YXJnZXQgb3IgYmxlbmQgc2hhcGUgd2VpZ2h0IGxheW91dHMgY2hhbmdlZCAocHJpbWl0aXZlcyB3aXRoXG4gICAqIG1vcnBoIHRhcmdldHMgb3IgYmxlbmQgc2hhcGUgY29tcG9uZW50cyB3ZXJlIGNyZWF0ZWQgb3IgZGVzdHJveWVkKS5cbiAgICovXG4gIHByaXZhdGUgX19yZWZyZXNoTW9ycGhMYXlvdXRzKCkge1xuICAgIGNvbnN0IG1vcnBoUHJpbWl0aXZlQ291bnQgPSBQcmltaXRpdmUuZ2V0UHJpbWl0aXZlQ291bnRIYXNNb3JwaCgpO1xuICAgIGZvciAoY29uc3QgW2VudHJ5LCBpbmZvXSBvZiB0aGlzLl9fZW50cnlJbmZvcykge1xuICAgICAgaWYgKFxuICAgICAgICBpbmZvLm1vcnBoUHJpbWl0aXZlQ291bnQgPT09IG1vcnBoUHJpbWl0aXZlQ291bnQgJiZcbiAgICAgICAgaW5mby5ibGVuZFNoYXBlT2Zmc2V0cyA9PT0gQmxlbmRTaGFwZUNvbXBvbmVudC5nZXRPZmZzZXRzSW5Vbmlmb3JtKGluZm8uZW5naW5lKVxuICAgICAgKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgdGhpcy5fX3dyaXRlQ2h1bmtzKGVudHJ5LCBpbmZvKTtcbiAgICAgIHRoaXMuX192ZXJzaW9uKys7XG4gICAgfVxuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUEsU0FBUywyQkFBMkI7QUFDcEMsU0FBUyx5QkFBeUI7QUFDbEMsU0FBUyxpQkFBaUI7QUFDMUIsU0FBUyxZQUFZO0FBQ3JCLFNBQVMsaUJBQWlCO0FBRzFCLFNBQVMsdUJBQXVCO0FBRWhDLFNBQVMsa0JBQWtCO0FBQzNCO0FBQUEsRUFFRTtBQUFBLEVBRUE7QUFBQSxPQUNLO0FBQ1AsU0FBUyxrQkFBa0I7QUFFM0IsSUFBTSw0QkFBNEI7QUFFbEMsSUFBTSx1QkFBdUI7QUFDN0IsSUFBTSx1QkFBdUIsdUJBQXVCO0FBRTdDLElBQU0seUJBQXlCO0FBRS9CLElBQU0sdUJBQXVCO0FBRXBDLElBQU0sZ0JBQWdCO0FBQ3RCLElBQU0sZ0JBQWdCLGdCQUFnQjtBQUN0QyxJQUFNLGlCQUFpQjtBQUN2QixJQUFNLFVBQVU7QUFFaEIsSUFBTSxvQkFBeUM7QUFBQSxFQUM3QyxnQkFBZ0I7QUFBQSxFQUNoQixrQkFBa0I7QUFBQSxFQUNsQixRQUFRO0FBQUEsRUFDUixRQUFRO0FBQ1Y7QUF5QkEsU0FBUyxjQUFjLFdBQXNCLE1BQW9DO0FBQy9FLGFBQVcsWUFBWSxVQUFVLG9CQUFvQjtBQUNuRCxRQUFJLFNBQVMsTUFBTSxHQUFHLEVBQUUsQ0FBQyxNQUFNLE1BQU07QUFDbkMsYUFBTyxVQUFVLGFBQWEsUUFBUTtBQUFBLElBQ3hDO0FBQUEsRUFDRjtBQUNBLFNBQU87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QUFBQSxJQUNQO0FBQUEsRUFDRjtBQUNGOyIsCiAgIm5hbWVzIjogWyJfX3BhcmFtc0FycmF5IiwgIl9fc291cmNlc0RpcnR5IiwgIl9fY2h1bmtzRGlydHkiLCAiX19lbnRyeUluZm9zIiwgIl9fdmVyc2lvbiIsICJfX2xhc3REaXNwYXRjaGVkVmVyc2lvbiIsICJfX3Jlc2V0UmVxdWVzdGVkIiwgIl9fbGFzdFBvc2l0aW9uVXBkYXRlVmVyc2lvbiIsICJfX2RldmljZSIsICJfX3JlZ2lzdHJ5IiwgIl9fc3RhZ2UiLCAiX19wYXJhbXNCdWZmZXIiLCAiX19kdW1teUJ1ZmZlciIsICJfX2NyZWF0ZVRhYmxlcyIsICJfX2RlZm9ybWVkQnVmZmVyIiwgIl9fYm91bmRzQnVmZmVyIiwgIl9fd3JpdGVTb3VyY2VzIiwgIl9fd3JpdGVDaHVua3MiLCAiX19jaHVua3NVMzIiLCAiX19yZWZyZXNoQ2hhbmdlZFNvdXJjZXMiLCAiX19yZWZyZXNoTW9ycGhMYXlvdXRzIiwgIl9fdXBsb2FkRGlydHkiLCAiX19zb3VyY2VzQnVmZmVyIiwgIl9fc291cmNlc1UzMiIsICJfX2NodW5rc0J1ZmZlciIsICJfX2Rlc3Ryb3lUYWJsZXMiLCAiX19zb3VyY2VzRjMyIl0KfQo=
