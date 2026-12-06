// src/webgpu/WebGpuVertexDeformer.ts
import { BlendShapeComponent } from "../foundation/components/BlendShape/BlendShapeComponent.js";
import { SkeletalComponent } from "../foundation/components/Skeletal/SkeletalComponent.js";
import { Component } from "../foundation/core/Component.js";
import { Mesh } from "../foundation/geometry/Mesh.js";
import { Primitive } from "../foundation/geometry/Primitive.js";
import { AttributeReader } from "./AttributeReader.js";
import { DirtyRange } from "./DirtyRange.js";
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
    this.YI = new Uint32Array(ParamsByteSize / 4);
    this.tL = new DirtyRange();
    this.vI = new DirtyRange();
    this.mL = /* @__PURE__ */ new Map();
    this.Cu = 0;
    this.wL = -1;
    this.uL = false;
    /** `Mesh._primitivePositionUpdateVersion` when the sources were last revalidated. */
    this.TI = -1;
    this.LH = device;
    this.hI = new GpuDeformRegistry(InitialCapacities);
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
    this.pL = { layout, pipeline, bindGroupBuffers: [] };
    this.jI = device.createBuffer({
      label: "GpuSkinning.params",
      size: ParamsByteSize,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
    });
    this.nL = device.createBuffer({
      label: "GpuSkinning.dummy",
      size: 16,
      usage: GPUBufferUsage.STORAGE
    });
    this.VI(InitialCapacities);
  }
  /** The bookkeeping of the allocations (exposed for tests and statistics). */
  get registry() {
    return this.hI;
  }
  /** The deformed vertices, read by the vertex shaders (group 0, binding 4). */
  get deformedVerticesBuffer() {
    return this.rL;
  }
  /** The bounding boxes of the deformed instances, read by the culling. */
  get boundsBuffer() {
    return this.oL;
  }
  /** Whether any entry is alive. */
  get hasEntries() {
    return this.hI.entryCount > 0;
  }
  /** Whether the tables changed since the last dispatch (the deformation must run again). */
  get isChanged() {
    return this.Cu !== this.wL;
  }
  /** Whether an allocation failed since the last reset (the tables must grow). */
  get isOverflowed() {
    return this.hI.isOverflowed;
  }
  /**
   * Whether the entries can no longer be updated in place (the vertex counts of a mesh changed): every entry must be
   * dropped with `reset`.
   */
  get isResetRequested() {
    return this.uL;
  }
  /** The current capacities of the tables. */
  get capacities() {
    return this.hI.capacities;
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
    const result = this.hI.acquire(entityInfo, vertexCounts, entityInfo.length / 4);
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
      this.mL.set(result.entry, info);
      this.xL(result.entry, info);
      this.yL(result.entry, info);
      this.Cu++;
    }
    return result.entry;
  }
  /**
   * Removes the reference of a cull group to an entry (after the commands that used it were submitted).
   */
  release(entry) {
    if (!this.hI.release(entry)) {
      return;
    }
    this.mL.delete(entry);
    const chunks = this.sI;
    for (let k = 0; k < entry.chunkCount; k++) {
      chunks[(entry.chunkBase + k) * ChunkWordSize + 1] = 0;
    }
    this.vI.add(entry.chunkBase, entry.chunkBase + entry.chunkCount);
    this.Cu++;
  }
  /**
   * The index of the first deformed vertex of a primitive among the deformed vertices of an instance
   * (`UniformDrawParameters.deformedVertexOffset`), or undefined when the primitive is not one of the entry's mesh.
   */
  getPrimitiveOffset(entry, primitive) {
    const info = this.mL.get(entry);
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
    if (positionUpdateVersion !== this.TI) {
      this.TI = positionUpdateVersion;
      this.zL();
    }
    this.AL();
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
    const registry = this.hI;
    if (registry.entryCount === 0) {
      return false;
    }
    const device = this.LH;
    this.xI(this.qL, this.sL, this.tL, SourceVertexWordSize);
    this.xI(this.qI, this.sI, this.vI, ChunkWordSize);
    const chunkCount = registry.chunkHighWater;
    const chunksPerRow = Math.max(1, Math.min(chunkCount, MaxWorkgroupsPerDimension));
    const params = this.YI;
    params[0] = chunkCount;
    params[1] = chunksPerRow;
    device.queue.writeBuffer(this.jI, 0, params);
    const stage = this.pL;
    const buffers = [
      storageBuffer,
      this.jI,
      this.qL,
      this.qI,
      (_a = morphBuffers.blendShapeData) != null ? _a : this.nL,
      (_b = morphBuffers.morphOffsets) != null ? _b : this.nL,
      (_c = morphBuffers.morphWeights) != null ? _c : this.nL,
      this.rL,
      this.oL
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
    encoder.clearBuffer(this.oL, 0, registry.boundsHighWater * DeformBoundsByteSize);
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
    this.wL = this.Cu;
    return true;
  }
  /**
   * The capacities the tables must grow to after an allocation failed, or undefined when they did not overflow or
   * cannot grow (the device limits are reached; the failed draws stay unculled).
   */
  getGrownCapacities() {
    const registry = this.hI;
    if (!registry.isOverflowed) {
      return void 0;
    }
    const required = registry.requiredCapacities;
    const current = registry.capacities;
    const limits = this.LH.limits;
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
    this.XI();
    this.VI(capacities);
    this.hI.reset(capacities);
    this.mL.clear();
    this.uL = false;
    this.Cu++;
  }
  /** Releases the GPU resources. */
  destroy() {
    this.XI();
    this.jI.destroy();
    this.nL.destroy();
  }
  VI(capacities) {
    const device = this.LH;
    this.qL = device.createBuffer({
      label: "GpuSkinning.sources",
      size: capacities.sourceVertices * SourceVertexByteSize,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
    });
    this.qI = device.createBuffer({
      label: "GpuSkinning.chunks",
      size: capacities.chunks * ChunkByteSize,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
    });
    this.rL = device.createBuffer({
      label: "GpuSkinning.deformedVertices",
      size: capacities.deformedVertices * DeformedVertexByteSize,
      // COPY_SRC lets tests and tools read back the deformed vertices.
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC
    });
    this.oL = device.createBuffer({
      label: "GpuSkinning.bounds",
      size: capacities.bounds * DeformBoundsByteSize,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC
    });
    const sources = new ArrayBuffer(capacities.sourceVertices * SourceVertexByteSize);
    this.sL = new Uint32Array(sources);
    this.vL = new Float32Array(sources);
    this.sI = new Uint32Array(capacities.chunks * ChunkWordSize);
    this.tL.clear();
    this.vI.clear();
    this.vI.add(0, capacities.chunks);
    this.pL.bindGroup = void 0;
    this.pL.bindGroupBuffers = [];
  }
  XI() {
    var _a, _b, _c, _d;
    (_a = this.qL) == null ? void 0 : _a.destroy();
    (_b = this.qI) == null ? void 0 : _b.destroy();
    (_c = this.rL) == null ? void 0 : _c.destroy();
    (_d = this.oL) == null ? void 0 : _d.destroy();
  }
  xI(buffer, mirror, dirty, wordsPerSlot) {
    if (dirty.isEmpty) {
      return;
    }
    const begin = dirty.min * wordsPerSlot;
    const end = Math.min(dirty.max * wordsPerSlot, mirror.length);
    this.LH.queue.writeBuffer(buffer, begin * 4, mirror, begin, end - begin);
    dirty.clear();
  }
  /**
   * Writes the undeformed vertices of the primitives of an entry's mesh.
   */
  xL(entry, info) {
    const u32 = this.sL;
    const f32 = this.vL;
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
    this.tL.add(entry.sourceBase, entry.sourceBase + entry.vertexCount);
  }
  /**
   * Writes the chunks of an entry: the source and destination ranges, the skeleton and the morph targets applied to
   * each primitive of each instance.
   */
  yL(entry, info) {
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
    const chunks = this.sI;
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
    this.vI.add(entry.chunkBase, entry.chunkBase + entry.chunkCount);
  }
  /**
   * Rewrites the sources of the meshes whose vertex positions were updated. When the vertex counts changed, the entry
   * layout is no longer valid and a reset is requested.
   */
  zL() {
    for (const [entry, info] of this.mL) {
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
        this.uL = true;
        continue;
      }
      this.xL(entry, info);
      this.Cu++;
    }
  }
  /**
   * Rewrites the chunks of the entries when the morph target or blend shape weight layouts changed (primitives with
   * morph targets or blend shape components were created or destroyed).
   */
  AL() {
    const morphPrimitiveCount = Primitive.getPrimitiveCountHasMorph();
    for (const [entry, info] of this.mL) {
      if (info.morphPrimitiveCount === morphPrimitiveCount && info.blendShapeOffsets === BlendShapeComponent.getOffsetsInUniform(info.engine)) {
        continue;
      }
      this.yL(entry, info);
      this.Cu++;
    }
  }
};
export {
  DeformBoundsByteSize,
  DeformedVertexByteSize,
  WebGpuVertexDeformer
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vc3JjL3dlYmdwdS9XZWJHcHVWZXJ0ZXhEZWZvcm1lci50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHsgQmxlbmRTaGFwZUNvbXBvbmVudCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9CbGVuZFNoYXBlL0JsZW5kU2hhcGVDb21wb25lbnQnO1xuaW1wb3J0IHsgU2tlbGV0YWxDb21wb25lbnQgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvU2tlbGV0YWwvU2tlbGV0YWxDb21wb25lbnQnO1xuaW1wb3J0IHsgQ29tcG9uZW50IH0gZnJvbSAnLi4vZm91bmRhdGlvbi9jb3JlL0NvbXBvbmVudCc7XG5pbXBvcnQgeyBNZXNoIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9nZW9tZXRyeS9NZXNoJztcbmltcG9ydCB7IFByaW1pdGl2ZSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZ2VvbWV0cnkvUHJpbWl0aXZlJztcbmltcG9ydCB0eXBlIHsgQWNjZXNzb3IgfSBmcm9tICcuLi9mb3VuZGF0aW9uL21lbW9yeS9BY2Nlc3Nvcic7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgeyBBdHRyaWJ1dGVSZWFkZXIgfSBmcm9tICcuL0F0dHJpYnV0ZVJlYWRlcic7XG5pbXBvcnQgeyBEaXJ0eVJhbmdlIH0gZnJvbSAnLi9EaXJ0eVJhbmdlJztcbmltcG9ydCB7XG4gIHR5cGUgR3B1RGVmb3JtQ2FwYWNpdGllcyxcbiAgR3B1RGVmb3JtQ2h1bmtTaXplLFxuICB0eXBlIEdwdURlZm9ybUVudHJ5LFxuICBHcHVEZWZvcm1SZWdpc3RyeSxcbn0gZnJvbSAnLi9HcHVEZWZvcm1SZWdpc3RyeSc7XG5pbXBvcnQgdHlwZSB7IFdlYkdwdUdwdVRpbWVyIH0gZnJvbSAnLi9XZWJHcHVHcHVUaW1lcic7XG5pbXBvcnQgeyBkZWZvcm1XZ3NsIH0gZnJvbSAnLi9XZWJHcHVWZXJ0ZXhEZWZvcm1lclNoYWRlcnMnO1xuXG5jb25zdCBNYXhXb3JrZ3JvdXBzUGVyRGltZW5zaW9uID0gNjU1MzU7XG4vKiogVGhlIGJ5dGUgc2l6ZSBvZiBhIHNvdXJjZSB2ZXJ0ZXggKDQgdmVjNCkuICovXG5jb25zdCBTb3VyY2VWZXJ0ZXhCeXRlU2l6ZSA9IDY0O1xuY29uc3QgU291cmNlVmVydGV4V29yZFNpemUgPSBTb3VyY2VWZXJ0ZXhCeXRlU2l6ZSAvIDQ7XG4vKiogVGhlIGJ5dGUgc2l6ZSBvZiBhIGRlZm9ybWVkIHZlcnRleCAoMiB2ZWM0KS4gKi9cbmV4cG9ydCBjb25zdCBEZWZvcm1lZFZlcnRleEJ5dGVTaXplID0gMzI7XG4vKiogVGhlIGJ5dGUgc2l6ZSBvZiB0aGUgYm91bmRpbmcgYm94IG9mIGFuIGluc3RhbmNlICgyIHggdmVjNDx1MzI+KS4gKi9cbmV4cG9ydCBjb25zdCBEZWZvcm1Cb3VuZHNCeXRlU2l6ZSA9IDMyO1xuLyoqIFRoZSBieXRlIHNpemUgb2YgYSBEZWZvcm1DaHVuay4gKi9cbmNvbnN0IENodW5rQnl0ZVNpemUgPSA0ODtcbmNvbnN0IENodW5rV29yZFNpemUgPSBDaHVua0J5dGVTaXplIC8gNDtcbmNvbnN0IFBhcmFtc0J5dGVTaXplID0gMTY7XG5jb25zdCBJbnZhbGlkID0gMHhmZmZmZmZmZjtcblxuY29uc3QgSW5pdGlhbENhcGFjaXRpZXM6IEdwdURlZm9ybUNhcGFjaXRpZXMgPSB7XG4gIHNvdXJjZVZlcnRpY2VzOiA4MTkyLFxuICBkZWZvcm1lZFZlcnRpY2VzOiAxNjM4NCxcbiAgYm91bmRzOiAyNTYsXG4gIGNodW5rczogMTAyNCxcbn07XG5cbi8qKiBUaGUgc291cmNlIG9mIHRoZSByZWNvcmRzIG9mIGFuIGVudHJ5LiAqL1xudHlwZSBFbnRyeUluZm8gPSB7XG4gIGVuZ2luZTogRW5naW5lO1xuICBtZXNoOiBNZXNoO1xuICBlbnRpdHlJbmZvOiBVaW50MzJBcnJheTtcbiAgcHJpbWl0aXZlczogUHJpbWl0aXZlW107XG4gIC8qKiBgbWVzaC5wcmltaXRpdmVQb3NpdGlvblVwZGF0ZUNvdW50YCB0aGUgc291cmNlcyB3ZXJlIHdyaXR0ZW4gZm9yLiAqL1xuICBwb3NpdGlvblVwZGF0ZUNvdW50OiBudW1iZXI7XG4gIC8qKiBUaGUgbW9ycGggbGF5b3V0IHRoZSBjaHVua3Mgd2VyZSB3cml0dGVuIGZvciAoc2VlIGBfX3JlZnJlc2hNb3JwaExheW91dHNgKS4gKi9cbiAgbW9ycGhQcmltaXRpdmVDb3VudDogbnVtYmVyO1xuICBibGVuZFNoYXBlT2Zmc2V0czogcmVhZG9ubHkgbnVtYmVyW107XG59O1xuXG4vKiogVGhlIGJ1ZmZlcnMgb2YgdGhlIG1vcnBoIHRhcmdldHMgKG93bmVkIGJ5IFdlYkdwdVJlc291cmNlUmVwb3NpdG9yeSksIHVuZGVmaW5lZCB3aGVuIG5vdCBjcmVhdGVkIHlldC4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgR3B1RGVmb3JtTW9ycGhCdWZmZXJzIHtcbiAgYmxlbmRTaGFwZURhdGE/OiBHUFVCdWZmZXI7XG4gIG1vcnBoT2Zmc2V0cz86IEdQVUJ1ZmZlcjtcbiAgbW9ycGhXZWlnaHRzPzogR1BVQnVmZmVyO1xufVxuXG4vKipcbiAqIEZpbmRzIHRoZSBhdHRyaWJ1dGUgYWNjZXNzb3Igb2YgYSBwcmltaXRpdmUgYnkgdGhlIGF0dHJpYnV0ZSBuYW1lIChlLmcuICdQT1NJVElPTicsICdKT0lOVFNfMCcpLlxuICovXG5mdW5jdGlvbiBmaW5kQXR0cmlidXRlKHByaW1pdGl2ZTogUHJpbWl0aXZlLCBuYW1lOiBzdHJpbmcpOiBBY2Nlc3NvciB8IHVuZGVmaW5lZCB7XG4gIGZvciAoY29uc3Qgc2VtYW50aWMgb2YgcHJpbWl0aXZlLmF0dHJpYnV0ZVNlbWFudGljcykge1xuICAgIGlmIChzZW1hbnRpYy5zcGxpdCgnLicpWzBdID09PSBuYW1lKSB7XG4gICAgICByZXR1cm4gcHJpbWl0aXZlLmdldEF0dHJpYnV0ZShzZW1hbnRpYyk7XG4gICAgfVxuICB9XG4gIHJldHVybiB1bmRlZmluZWQ7XG59XG5cbi8qKiBBIGNvbXB1dGUgc3RhZ2UgYW5kIGl0cyBiaW5kIGdyb3VwLiAqL1xudHlwZSBEZWZvcm1TdGFnZSA9IHtcbiAgbGF5b3V0OiBHUFVCaW5kR3JvdXBMYXlvdXQ7XG4gIHBpcGVsaW5lOiBHUFVDb21wdXRlUGlwZWxpbmU7XG4gIGJpbmRHcm91cD86IEdQVUJpbmRHcm91cDtcbiAgYmluZEdyb3VwQnVmZmVyczogKEdQVUJ1ZmZlciB8IHVuZGVmaW5lZClbXTtcbn07XG5cbi8qKlxuICogVGhlIHZlcnRleCBkZWZvcm1hdGlvbiAoYmxlbmQgc2hhcGVzLCB0aGVuIHNraW5uaW5nKSBvZiB0aGUgbWVzaGVzIGN1bGxlZCBvbiB0aGUgR1BVIChXZWJHcHVHcHVDdWxsaW5nKS5cbiAqXG4gKiBUaGUgdmVydGljZXMgb2YgZXZlcnkgaW5zdGFuY2Ugb2YgYSBkZWZvcm1lZCBtZXNoIGFyZSBkZWZvcm1lZCBvbmNlIHBlciBmcmFtZSBieSBhIGNvbXB1dGUgcGFzcyBpbnRvIHRoZSBkZWZvcm1lZFxuICogdmVydGV4IGJ1ZmZlciwgd2hpY2ggdGhlIHZlcnRleCBzaGFkZXJzIHJlYWQgKGJvdW5kIGF0IGdyb3VwIDAsIGJpbmRpbmcgNDsgc2VlIHByb2Nlc3NHZW9tZXRyeSkgaW5zdGVhZCBvZiBkZWZvcm1pbmdcbiAqIHRoZSB2ZXJ0aWNlcyBpbiBldmVyeSByZW5kZXIgcGFzcy4gVGhlIHBhc3MgYWxzbyBjb21wdXRlcyB0aGUgYm91bmRpbmcgYm94IG9mIGVhY2ggZGVmb3JtZWQgaW5zdGFuY2UsIHdoaWNoIHRoZVxuICogY3VsbGluZyB0ZXN0cyBpbnN0ZWFkIG9mIHRoZSBzdGF0aWMgbG9jYWwgYm91bmRpbmcgYm94IG9mIHRoZSBtZXNoLlxuICpcbiAqIEVhY2ggY3VsbCBncm91cCBvZiBhIGRlZm9ybWVkIG1lc2ggYWNxdWlyZXMgdGhlIGRlZm9ybWF0aW9uIGVudHJ5IG9mIHRoZSBtZXNoJ3MgaW5zdGFuY2UgdmFyaWF0aW9uIGRhdGEgKHNoYXJlZCBieVxuICogdGhlIHZpZXdzIGFuZCByZW5kZXIgYnVuZGxlcyB0aGF0IGRyYXcgdGhlIG1lc2gpIGFuZCByZWxlYXNlcyBpdCB3aXRoIHRoZSBncm91cC5cbiAqL1xuZXhwb3J0IGNsYXNzIFdlYkdwdVZlcnRleERlZm9ybWVyIHtcbiAgcHJpdmF0ZSBfX2RldmljZTogR1BVRGV2aWNlO1xuICBwcml2YXRlIF9fcmVnaXN0cnk6IEdwdURlZm9ybVJlZ2lzdHJ5O1xuICBwcml2YXRlIF9fc3RhZ2U6IERlZm9ybVN0YWdlO1xuICBwcml2YXRlIF9fcGFyYW1zQnVmZmVyOiBHUFVCdWZmZXI7XG4gIHByaXZhdGUgX19wYXJhbXNBcnJheSA9IG5ldyBVaW50MzJBcnJheShQYXJhbXNCeXRlU2l6ZSAvIDQpO1xuICBwcml2YXRlIF9fZHVtbXlCdWZmZXI6IEdQVUJ1ZmZlcjtcblxuICBwcml2YXRlIF9fc291cmNlc0J1ZmZlciE6IEdQVUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX2NodW5rc0J1ZmZlciE6IEdQVUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX2RlZm9ybWVkQnVmZmVyITogR1BVQnVmZmVyO1xuICBwcml2YXRlIF9fYm91bmRzQnVmZmVyITogR1BVQnVmZmVyO1xuICBwcml2YXRlIF9fc291cmNlc1UzMiE6IFVpbnQzMkFycmF5O1xuICBwcml2YXRlIF9fc291cmNlc0YzMiE6IEZsb2F0MzJBcnJheTtcbiAgcHJpdmF0ZSBfX2NodW5rc1UzMiE6IFVpbnQzMkFycmF5O1xuICBwcml2YXRlIF9fc291cmNlc0RpcnR5ID0gbmV3IERpcnR5UmFuZ2UoKTtcbiAgcHJpdmF0ZSBfX2NodW5rc0RpcnR5ID0gbmV3IERpcnR5UmFuZ2UoKTtcblxuICBwcml2YXRlIF9fZW50cnlJbmZvcyA9IG5ldyBNYXA8R3B1RGVmb3JtRW50cnksIEVudHJ5SW5mbz4oKTtcbiAgcHJpdmF0ZSBfX3ZlcnNpb24gPSAwO1xuICBwcml2YXRlIF9fbGFzdERpc3BhdGNoZWRWZXJzaW9uID0gLTE7XG4gIHByaXZhdGUgX19yZXNldFJlcXVlc3RlZCA9IGZhbHNlO1xuICAvKiogYE1lc2guX3ByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlVmVyc2lvbmAgd2hlbiB0aGUgc291cmNlcyB3ZXJlIGxhc3QgcmV2YWxpZGF0ZWQuICovXG4gIHByaXZhdGUgX19sYXN0UG9zaXRpb25VcGRhdGVWZXJzaW9uID0gLTE7XG5cbiAgY29uc3RydWN0b3IoZGV2aWNlOiBHUFVEZXZpY2UpIHtcbiAgICB0aGlzLl9fZGV2aWNlID0gZGV2aWNlO1xuICAgIHRoaXMuX19yZWdpc3RyeSA9IG5ldyBHcHVEZWZvcm1SZWdpc3RyeShJbml0aWFsQ2FwYWNpdGllcyk7XG4gICAgY29uc3QgciA9ICdyZWFkLW9ubHktc3RvcmFnZSc7XG4gICAgY29uc3QgdHlwZXM6IEdQVUJ1ZmZlckJpbmRpbmdUeXBlW10gPSBbciwgJ3VuaWZvcm0nLCByLCByLCByLCByLCByLCAnc3RvcmFnZScsICdzdG9yYWdlJ107XG4gICAgY29uc3QgbGF5b3V0ID0gZGV2aWNlLmNyZWF0ZUJpbmRHcm91cExheW91dCh7XG4gICAgICBsYWJlbDogJ0dwdVNraW5uaW5nLmRlZm9ybScsXG4gICAgICBlbnRyaWVzOiB0eXBlcy5tYXAoKHR5cGUsIGJpbmRpbmcpID0+ICh7IGJpbmRpbmcsIHZpc2liaWxpdHk6IEdQVVNoYWRlclN0YWdlLkNPTVBVVEUsIGJ1ZmZlcjogeyB0eXBlIH0gfSkpLFxuICAgIH0pO1xuICAgIGNvbnN0IHBpcGVsaW5lID0gZGV2aWNlLmNyZWF0ZUNvbXB1dGVQaXBlbGluZSh7XG4gICAgICBsYWJlbDogJ0dwdVNraW5uaW5nLmRlZm9ybScsXG4gICAgICBsYXlvdXQ6IGRldmljZS5jcmVhdGVQaXBlbGluZUxheW91dCh7IGJpbmRHcm91cExheW91dHM6IFtsYXlvdXRdIH0pLFxuICAgICAgY29tcHV0ZToge1xuICAgICAgICBtb2R1bGU6IGRldmljZS5jcmVhdGVTaGFkZXJNb2R1bGUoeyBsYWJlbDogJ0dwdVNraW5uaW5nLmRlZm9ybScsIGNvZGU6IGRlZm9ybVdnc2wgfSksXG4gICAgICAgIGVudHJ5UG9pbnQ6ICdkZWZvcm0nLFxuICAgICAgfSxcbiAgICB9KTtcbiAgICB0aGlzLl9fc3RhZ2UgPSB7IGxheW91dCwgcGlwZWxpbmUsIGJpbmRHcm91cEJ1ZmZlcnM6IFtdIH07XG4gICAgdGhpcy5fX3BhcmFtc0J1ZmZlciA9IGRldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgbGFiZWw6ICdHcHVTa2lubmluZy5wYXJhbXMnLFxuICAgICAgc2l6ZTogUGFyYW1zQnl0ZVNpemUsXG4gICAgICB1c2FnZTogR1BVQnVmZmVyVXNhZ2UuVU5JRk9STSB8IEdQVUJ1ZmZlclVzYWdlLkNPUFlfRFNULFxuICAgIH0pO1xuICAgIHRoaXMuX19kdW1teUJ1ZmZlciA9IGRldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgbGFiZWw6ICdHcHVTa2lubmluZy5kdW1teScsXG4gICAgICBzaXplOiAxNixcbiAgICAgIHVzYWdlOiBHUFVCdWZmZXJVc2FnZS5TVE9SQUdFLFxuICAgIH0pO1xuICAgIHRoaXMuX19jcmVhdGVUYWJsZXMoSW5pdGlhbENhcGFjaXRpZXMpO1xuICB9XG5cbiAgLyoqIFRoZSBib29ra2VlcGluZyBvZiB0aGUgYWxsb2NhdGlvbnMgKGV4cG9zZWQgZm9yIHRlc3RzIGFuZCBzdGF0aXN0aWNzKS4gKi9cbiAgZ2V0IHJlZ2lzdHJ5KCk6IEdwdURlZm9ybVJlZ2lzdHJ5IHtcbiAgICByZXR1cm4gdGhpcy5fX3JlZ2lzdHJ5O1xuICB9XG5cbiAgLyoqIFRoZSBkZWZvcm1lZCB2ZXJ0aWNlcywgcmVhZCBieSB0aGUgdmVydGV4IHNoYWRlcnMgKGdyb3VwIDAsIGJpbmRpbmcgNCkuICovXG4gIGdldCBkZWZvcm1lZFZlcnRpY2VzQnVmZmVyKCk6IEdQVUJ1ZmZlciB7XG4gICAgcmV0dXJuIHRoaXMuX19kZWZvcm1lZEJ1ZmZlcjtcbiAgfVxuXG4gIC8qKiBUaGUgYm91bmRpbmcgYm94ZXMgb2YgdGhlIGRlZm9ybWVkIGluc3RhbmNlcywgcmVhZCBieSB0aGUgY3VsbGluZy4gKi9cbiAgZ2V0IGJvdW5kc0J1ZmZlcigpOiBHUFVCdWZmZXIge1xuICAgIHJldHVybiB0aGlzLl9fYm91bmRzQnVmZmVyO1xuICB9XG5cbiAgLyoqIFdoZXRoZXIgYW55IGVudHJ5IGlzIGFsaXZlLiAqL1xuICBnZXQgaGFzRW50cmllcygpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5fX3JlZ2lzdHJ5LmVudHJ5Q291bnQgPiAwO1xuICB9XG5cbiAgLyoqIFdoZXRoZXIgdGhlIHRhYmxlcyBjaGFuZ2VkIHNpbmNlIHRoZSBsYXN0IGRpc3BhdGNoICh0aGUgZGVmb3JtYXRpb24gbXVzdCBydW4gYWdhaW4pLiAqL1xuICBnZXQgaXNDaGFuZ2VkKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9fdmVyc2lvbiAhPT0gdGhpcy5fX2xhc3REaXNwYXRjaGVkVmVyc2lvbjtcbiAgfVxuXG4gIC8qKiBXaGV0aGVyIGFuIGFsbG9jYXRpb24gZmFpbGVkIHNpbmNlIHRoZSBsYXN0IHJlc2V0ICh0aGUgdGFibGVzIG11c3QgZ3JvdykuICovXG4gIGdldCBpc092ZXJmbG93ZWQoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX19yZWdpc3RyeS5pc092ZXJmbG93ZWQ7XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciB0aGUgZW50cmllcyBjYW4gbm8gbG9uZ2VyIGJlIHVwZGF0ZWQgaW4gcGxhY2UgKHRoZSB2ZXJ0ZXggY291bnRzIG9mIGEgbWVzaCBjaGFuZ2VkKTogZXZlcnkgZW50cnkgbXVzdCBiZVxuICAgKiBkcm9wcGVkIHdpdGggYHJlc2V0YC5cbiAgICovXG4gIGdldCBpc1Jlc2V0UmVxdWVzdGVkKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9fcmVzZXRSZXF1ZXN0ZWQ7XG4gIH1cblxuICAvKiogVGhlIGN1cnJlbnQgY2FwYWNpdGllcyBvZiB0aGUgdGFibGVzLiAqL1xuICBnZXQgY2FwYWNpdGllcygpOiBSZWFkb25seTxHcHVEZWZvcm1DYXBhY2l0aWVzPiB7XG4gICAgcmV0dXJuIHRoaXMuX19yZWdpc3RyeS5jYXBhY2l0aWVzO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGRlZm9ybWF0aW9uIG9mIHRoZSBpbnN0YW5jZXMgb2YgYSBtZXNoLCBhbGxvY2F0aW5nIGFuZCB3cml0aW5nIGl0cyB0YWJsZXMgb24gZmlyc3QgdXNlLlxuICAgKlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZVxuICAgKiBAcGFyYW0gbWVzaCAtIFRoZSBtZXNoIChgTWVzaC5fbmVlZHNDb21wdXRlRGVmb3JtYXRpb25gKVxuICAgKiBAcGFyYW0gZW50aXR5SW5mbyAtIFRoZSBpbnN0YW5jZSB2YXJpYXRpb24gZGF0YSBvZiB0aGUgbWVzaCAoYE1lc2guX3ZhcmlhdGlvbkVudGl0eUluZm9gKSwgd2hpY2ggaWRlbnRpZmllcyB0aGVcbiAgICogICBkZWZvcm1hdGlvbjogYSBuZXcgYXJyYXkgKGluc3RhbmNlcyBhZGRlZCBvciByZW1vdmVkKSBpcyBhIG5ldyBkZWZvcm1hdGlvblxuICAgKiBAcmV0dXJucyBUaGUgZW50cnksIG9yIHVuZGVmaW5lZCB3aGVuIHRoZSB0YWJsZXMgYXJlIGZ1bGwgKGRyYXcgdGhlIG1lc2ggd2l0aG91dCB0aGUgR1BVIGN1bGxpbmcpXG4gICAqL1xuICBhY3F1aXJlKGVuZ2luZTogRW5naW5lLCBtZXNoOiBNZXNoLCBlbnRpdHlJbmZvOiBVaW50MzJBcnJheSk6IEdwdURlZm9ybUVudHJ5IHwgdW5kZWZpbmVkIHtcbiAgICBjb25zdCBwcmltaXRpdmVzOiBQcmltaXRpdmVbXSA9IFtdO1xuICAgIGNvbnN0IHZlcnRleENvdW50czogbnVtYmVyW10gPSBbXTtcbiAgICBjb25zdCBwcmltaXRpdmVOdW1iZXIgPSBtZXNoLmdldFByaW1pdGl2ZU51bWJlcigpO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgcHJpbWl0aXZlTnVtYmVyOyBpKyspIHtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IG1lc2guZ2V0UHJpbWl0aXZlQXQoaSk7XG4gICAgICBjb25zdCBwb3NpdGlvbiA9IGZpbmRBdHRyaWJ1dGUocHJpbWl0aXZlLCAnUE9TSVRJT04nKTtcbiAgICAgIGlmIChwb3NpdGlvbiA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgICB9XG4gICAgICBwcmltaXRpdmVzLnB1c2gocHJpbWl0aXZlKTtcbiAgICAgIHZlcnRleENvdW50cy5wdXNoKHBvc2l0aW9uLmVsZW1lbnRDb3VudCk7XG4gICAgfVxuICAgIGNvbnN0IHJlc3VsdCA9IHRoaXMuX19yZWdpc3RyeS5hY3F1aXJlKGVudGl0eUluZm8sIHZlcnRleENvdW50cywgZW50aXR5SW5mby5sZW5ndGggLyA0KTtcbiAgICBpZiAocmVzdWx0ID09PSB1bmRlZmluZWQpIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIGlmIChyZXN1bHQuaXNOZXcpIHtcbiAgICAgIGNvbnN0IGluZm86IEVudHJ5SW5mbyA9IHtcbiAgICAgICAgZW5naW5lLFxuICAgICAgICBtZXNoLFxuICAgICAgICBlbnRpdHlJbmZvLFxuICAgICAgICBwcmltaXRpdmVzLFxuICAgICAgICBwb3NpdGlvblVwZGF0ZUNvdW50OiBtZXNoLnByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlQ291bnQsXG4gICAgICAgIG1vcnBoUHJpbWl0aXZlQ291bnQ6IC0xLFxuICAgICAgICBibGVuZFNoYXBlT2Zmc2V0czogW10sXG4gICAgICB9O1xuICAgICAgdGhpcy5fX2VudHJ5SW5mb3Muc2V0KHJlc3VsdC5lbnRyeSwgaW5mbyk7XG4gICAgICB0aGlzLl9fd3JpdGVTb3VyY2VzKHJlc3VsdC5lbnRyeSwgaW5mbyk7XG4gICAgICB0aGlzLl9fd3JpdGVDaHVua3MocmVzdWx0LmVudHJ5LCBpbmZvKTtcbiAgICAgIHRoaXMuX192ZXJzaW9uKys7XG4gICAgfVxuICAgIHJldHVybiByZXN1bHQuZW50cnk7XG4gIH1cblxuICAvKipcbiAgICogUmVtb3ZlcyB0aGUgcmVmZXJlbmNlIG9mIGEgY3VsbCBncm91cCB0byBhbiBlbnRyeSAoYWZ0ZXIgdGhlIGNvbW1hbmRzIHRoYXQgdXNlZCBpdCB3ZXJlIHN1Ym1pdHRlZCkuXG4gICAqL1xuICByZWxlYXNlKGVudHJ5OiBHcHVEZWZvcm1FbnRyeSkge1xuICAgIGlmICghdGhpcy5fX3JlZ2lzdHJ5LnJlbGVhc2UoZW50cnkpKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHRoaXMuX19lbnRyeUluZm9zLmRlbGV0ZShlbnRyeSk7XG4gICAgY29uc3QgY2h1bmtzID0gdGhpcy5fX2NodW5rc1UzMjtcbiAgICBmb3IgKGxldCBrID0gMDsgayA8IGVudHJ5LmNodW5rQ291bnQ7IGsrKykge1xuICAgICAgLy8gQW4gdW51c2VkIGNodW5rIHNsb3QgZGVmb3JtcyBubyB2ZXJ0ZXguXG4gICAgICBjaHVua3NbKGVudHJ5LmNodW5rQmFzZSArIGspICogQ2h1bmtXb3JkU2l6ZSArIDFdID0gMDtcbiAgICB9XG4gICAgdGhpcy5fX2NodW5rc0RpcnR5LmFkZChlbnRyeS5jaHVua0Jhc2UsIGVudHJ5LmNodW5rQmFzZSArIGVudHJ5LmNodW5rQ291bnQpO1xuICAgIHRoaXMuX192ZXJzaW9uKys7XG4gIH1cblxuICAvKipcbiAgICogVGhlIGluZGV4IG9mIHRoZSBmaXJzdCBkZWZvcm1lZCB2ZXJ0ZXggb2YgYSBwcmltaXRpdmUgYW1vbmcgdGhlIGRlZm9ybWVkIHZlcnRpY2VzIG9mIGFuIGluc3RhbmNlXG4gICAqIChgVW5pZm9ybURyYXdQYXJhbWV0ZXJzLmRlZm9ybWVkVmVydGV4T2Zmc2V0YCksIG9yIHVuZGVmaW5lZCB3aGVuIHRoZSBwcmltaXRpdmUgaXMgbm90IG9uZSBvZiB0aGUgZW50cnkncyBtZXNoLlxuICAgKi9cbiAgZ2V0UHJpbWl0aXZlT2Zmc2V0KGVudHJ5OiBHcHVEZWZvcm1FbnRyeSwgcHJpbWl0aXZlOiBQcmltaXRpdmUpOiBudW1iZXIgfCB1bmRlZmluZWQge1xuICAgIGNvbnN0IGluZm8gPSB0aGlzLl9fZW50cnlJbmZvcy5nZXQoZW50cnkpO1xuICAgIGlmIChpbmZvID09PSB1bmRlZmluZWQpIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIGNvbnN0IGluZGV4ID0gaW5mby5wcmltaXRpdmVzLmluZGV4T2YocHJpbWl0aXZlKTtcbiAgICByZXR1cm4gaW5kZXggPCAwID8gdW5kZWZpbmVkIDogZW50cnkucHJpbWl0aXZlT2Zmc2V0c1tpbmRleF07XG4gIH1cblxuICAvKiogVGhlIGluZGV4IG9mIHRoZSBmaXJzdCBkZWZvcm1lZCB2ZXJ0ZXggb2YgYW4gaW5zdGFuY2UgKHRoZSB3IG9mIGl0cyBpbnN0YW5jZSBpZHMgbWludXMgMSkuICovXG4gIGdldEluc3RhbmNlRGVmb3JtZWRCYXNlKGVudHJ5OiBHcHVEZWZvcm1FbnRyeSwgaW5zdGFuY2VJbmRleDogbnVtYmVyKTogbnVtYmVyIHtcbiAgICByZXR1cm4gZW50cnkuZGVmb3JtZWRCYXNlICsgaW5zdGFuY2VJbmRleCAqIGVudHJ5LnZlcnRleENvdW50O1xuICB9XG5cbiAgLyoqIFRoZSBib3VuZGluZyBib3ggc2xvdCBvZiBhbiBpbnN0YW5jZS4gKi9cbiAgZ2V0SW5zdGFuY2VCb3VuZHNTbG90KGVudHJ5OiBHcHVEZWZvcm1FbnRyeSwgaW5zdGFuY2VJbmRleDogbnVtYmVyKTogbnVtYmVyIHtcbiAgICByZXR1cm4gZW50cnkuYm91bmRzQmFzZSArIGluc3RhbmNlSW5kZXg7XG4gIH1cblxuICAvKipcbiAgICogUmV3cml0ZXMgdGhlIHRhYmxlcyB0aGF0IGRlcGVuZCBvbiBkYXRhIGNoYW5nZWQgc2luY2UgdGhleSB3ZXJlIHdyaXR0ZW46IHRoZSBzb3VyY2VzIG9mIHRoZSBtZXNoZXMgd2hvc2UgdmVydGV4XG4gICAqIHBvc2l0aW9ucyB3ZXJlIHVwZGF0ZWQsIGFuZCB0aGUgY2h1bmtzIHdoZW4gdGhlIGxheW91dCBvZiB0aGUgbW9ycGggdGFyZ2V0cyBjaGFuZ2VkLiBDYWxsIG9uY2UgcGVyIGZyYW1lIGJlZm9yZVxuICAgKiBgZW5jb2RlYC5cbiAgICovXG4gIHJlZnJlc2goKSB7XG4gICAgY29uc3QgcG9zaXRpb25VcGRhdGVWZXJzaW9uID0gTWVzaC5fcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVWZXJzaW9uO1xuICAgIGlmIChwb3NpdGlvblVwZGF0ZVZlcnNpb24gIT09IHRoaXMuX19sYXN0UG9zaXRpb25VcGRhdGVWZXJzaW9uKSB7XG4gICAgICB0aGlzLl9fbGFzdFBvc2l0aW9uVXBkYXRlVmVyc2lvbiA9IHBvc2l0aW9uVXBkYXRlVmVyc2lvbjtcbiAgICAgIHRoaXMuX19yZWZyZXNoQ2hhbmdlZFNvdXJjZXMoKTtcbiAgICB9XG4gICAgdGhpcy5fX3JlZnJlc2hNb3JwaExheW91dHMoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWNvcmRzIHRoZSBkZWZvcm1hdGlvbiBjb21wdXRlIHBhc3MgKGFmdGVyIGNsZWFyaW5nIHRoZSBib3VuZGluZyBib3hlcykgd2hlbiB0aGVyZSBpcyBhbnl0aGluZyB0byBkZWZvcm0uXG4gICAqXG4gICAqIEBwYXJhbSBlbmNvZGVyIC0gVGhlIGNvbW1hbmQgZW5jb2Rlciwgc3VibWl0dGVkIGJlZm9yZSB0aGUgY29tbWFuZHMgdGhhdCBkcmF3IHRoZSBkZWZvcm1lZCB2ZXJ0aWNlc1xuICAgKiBAcGFyYW0gc3RvcmFnZUJ1ZmZlciAtIFRoZSBzdG9yYWdlIGJ1ZmZlciBvZiB0aGUgR1BVIGluc3RhbmNlIGRhdGEgKHRoZSBib25lIGRhdGEpXG4gICAqIEBwYXJhbSBtb3JwaEJ1ZmZlcnMgLSBUaGUgYnVmZmVycyBvZiB0aGUgbW9ycGggdGFyZ2V0c1xuICAgKiBAcGFyYW0gZ3B1VGltZXIgLSBXaGVuIHNldCAoYW5kIGEgZnJhbWUgaXMgYmVpbmcgbWVhc3VyZWQpLCBtZWFzdXJlcyB0aGUgcGFzcyBhcyAnR3B1U2tpbm5pbmcnXG4gICAqIEByZXR1cm5zIFRydWUgd2hlbiB0aGUgcGFzcyB3YXMgcmVjb3JkZWRcbiAgICovXG4gIGVuY29kZShcbiAgICBlbmNvZGVyOiBHUFVDb21tYW5kRW5jb2RlcixcbiAgICBzdG9yYWdlQnVmZmVyOiBHUFVCdWZmZXIsXG4gICAgbW9ycGhCdWZmZXJzOiBHcHVEZWZvcm1Nb3JwaEJ1ZmZlcnMsXG4gICAgZ3B1VGltZXI/OiBXZWJHcHVHcHVUaW1lclxuICApOiBib29sZWFuIHtcbiAgICBjb25zdCByZWdpc3RyeSA9IHRoaXMuX19yZWdpc3RyeTtcbiAgICBpZiAocmVnaXN0cnkuZW50cnlDb3VudCA9PT0gMCkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBjb25zdCBkZXZpY2UgPSB0aGlzLl9fZGV2aWNlO1xuICAgIHRoaXMuX191cGxvYWREaXJ0eSh0aGlzLl9fc291cmNlc0J1ZmZlciwgdGhpcy5fX3NvdXJjZXNVMzIsIHRoaXMuX19zb3VyY2VzRGlydHksIFNvdXJjZVZlcnRleFdvcmRTaXplKTtcbiAgICB0aGlzLl9fdXBsb2FkRGlydHkodGhpcy5fX2NodW5rc0J1ZmZlciwgdGhpcy5fX2NodW5rc1UzMiwgdGhpcy5fX2NodW5rc0RpcnR5LCBDaHVua1dvcmRTaXplKTtcblxuICAgIGNvbnN0IGNodW5rQ291bnQgPSByZWdpc3RyeS5jaHVua0hpZ2hXYXRlcjtcbiAgICBjb25zdCBjaHVua3NQZXJSb3cgPSBNYXRoLm1heCgxLCBNYXRoLm1pbihjaHVua0NvdW50LCBNYXhXb3JrZ3JvdXBzUGVyRGltZW5zaW9uKSk7XG4gICAgY29uc3QgcGFyYW1zID0gdGhpcy5fX3BhcmFtc0FycmF5O1xuICAgIHBhcmFtc1swXSA9IGNodW5rQ291bnQ7XG4gICAgcGFyYW1zWzFdID0gY2h1bmtzUGVyUm93O1xuICAgIGRldmljZS5xdWV1ZS53cml0ZUJ1ZmZlcih0aGlzLl9fcGFyYW1zQnVmZmVyLCAwLCBwYXJhbXMpO1xuXG4gICAgY29uc3Qgc3RhZ2UgPSB0aGlzLl9fc3RhZ2U7XG4gICAgY29uc3QgYnVmZmVycyA9IFtcbiAgICAgIHN0b3JhZ2VCdWZmZXIsXG4gICAgICB0aGlzLl9fcGFyYW1zQnVmZmVyLFxuICAgICAgdGhpcy5fX3NvdXJjZXNCdWZmZXIsXG4gICAgICB0aGlzLl9fY2h1bmtzQnVmZmVyLFxuICAgICAgbW9ycGhCdWZmZXJzLmJsZW5kU2hhcGVEYXRhID8/IHRoaXMuX19kdW1teUJ1ZmZlcixcbiAgICAgIG1vcnBoQnVmZmVycy5tb3JwaE9mZnNldHMgPz8gdGhpcy5fX2R1bW15QnVmZmVyLFxuICAgICAgbW9ycGhCdWZmZXJzLm1vcnBoV2VpZ2h0cyA/PyB0aGlzLl9fZHVtbXlCdWZmZXIsXG4gICAgICB0aGlzLl9fZGVmb3JtZWRCdWZmZXIsXG4gICAgICB0aGlzLl9fYm91bmRzQnVmZmVyLFxuICAgIF07XG4gICAgbGV0IGlzQmluZEdyb3VwVmFsaWQgPSBzdGFnZS5iaW5kR3JvdXAgIT0gbnVsbDtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGJ1ZmZlcnMubGVuZ3RoICYmIGlzQmluZEdyb3VwVmFsaWQ7IGkrKykge1xuICAgICAgaXNCaW5kR3JvdXBWYWxpZCA9IHN0YWdlLmJpbmRHcm91cEJ1ZmZlcnNbaV0gPT09IGJ1ZmZlcnNbaV07XG4gICAgfVxuICAgIGlmICghaXNCaW5kR3JvdXBWYWxpZCkge1xuICAgICAgc3RhZ2UuYmluZEdyb3VwID0gZGV2aWNlLmNyZWF0ZUJpbmRHcm91cCh7XG4gICAgICAgIGxhYmVsOiAnR3B1U2tpbm5pbmcuZGVmb3JtJyxcbiAgICAgICAgbGF5b3V0OiBzdGFnZS5sYXlvdXQsXG4gICAgICAgIGVudHJpZXM6IGJ1ZmZlcnMubWFwKChidWZmZXIsIGJpbmRpbmcpID0+ICh7IGJpbmRpbmcsIHJlc291cmNlOiB7IGJ1ZmZlciB9IH0pKSxcbiAgICAgIH0pO1xuICAgICAgc3RhZ2UuYmluZEdyb3VwQnVmZmVycyA9IGJ1ZmZlcnM7XG4gICAgfVxuXG4gICAgLy8gVGhlIGJvdW5kaW5nIGJveGVzIGFyZSBtZXJnZWQgd2l0aCBhdG9taWNNYXgsIGZyb20gMCAoZW1wdHkpLlxuICAgIGVuY29kZXIuY2xlYXJCdWZmZXIodGhpcy5fX2JvdW5kc0J1ZmZlciwgMCwgcmVnaXN0cnkuYm91bmRzSGlnaFdhdGVyICogRGVmb3JtQm91bmRzQnl0ZVNpemUpO1xuICAgIGNvbnN0IHBhc3NEZXNjcmlwdG9yOiBHUFVDb21wdXRlUGFzc0Rlc2NyaXB0b3IgPSB7IGxhYmVsOiAnR3B1U2tpbm5pbmcnIH07XG4gICAgY29uc3QgdGltZXN0YW1wV3JpdGVzID0gZ3B1VGltZXI/LmdldFRpbWVzdGFtcFdyaXRlcygnR3B1U2tpbm5pbmcnKTtcbiAgICBpZiAodGltZXN0YW1wV3JpdGVzICE9IG51bGwpIHtcbiAgICAgIHBhc3NEZXNjcmlwdG9yLnRpbWVzdGFtcFdyaXRlcyA9IHRpbWVzdGFtcFdyaXRlcztcbiAgICB9XG4gICAgY29uc3QgcGFzcyA9IGVuY29kZXIuYmVnaW5Db21wdXRlUGFzcyhwYXNzRGVzY3JpcHRvcik7XG4gICAgaWYgKGNodW5rQ291bnQgPiAwKSB7XG4gICAgICBwYXNzLnNldFBpcGVsaW5lKHN0YWdlLnBpcGVsaW5lKTtcbiAgICAgIHBhc3Muc2V0QmluZEdyb3VwKDAsIHN0YWdlLmJpbmRHcm91cCEpO1xuICAgICAgcGFzcy5kaXNwYXRjaFdvcmtncm91cHMoY2h1bmtzUGVyUm93LCBNYXRoLmNlaWwoY2h1bmtDb3VudCAvIGNodW5rc1BlclJvdykpO1xuICAgIH1cbiAgICBwYXNzLmVuZCgpO1xuICAgIHRoaXMuX19sYXN0RGlzcGF0Y2hlZFZlcnNpb24gPSB0aGlzLl9fdmVyc2lvbjtcbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgY2FwYWNpdGllcyB0aGUgdGFibGVzIG11c3QgZ3JvdyB0byBhZnRlciBhbiBhbGxvY2F0aW9uIGZhaWxlZCwgb3IgdW5kZWZpbmVkIHdoZW4gdGhleSBkaWQgbm90IG92ZXJmbG93IG9yXG4gICAqIGNhbm5vdCBncm93ICh0aGUgZGV2aWNlIGxpbWl0cyBhcmUgcmVhY2hlZDsgdGhlIGZhaWxlZCBkcmF3cyBzdGF5IHVuY3VsbGVkKS5cbiAgICovXG4gIGdldEdyb3duQ2FwYWNpdGllcygpOiBHcHVEZWZvcm1DYXBhY2l0aWVzIHwgdW5kZWZpbmVkIHtcbiAgICBjb25zdCByZWdpc3RyeSA9IHRoaXMuX19yZWdpc3RyeTtcbiAgICBpZiAoIXJlZ2lzdHJ5LmlzT3ZlcmZsb3dlZCkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgY29uc3QgcmVxdWlyZWQgPSByZWdpc3RyeS5yZXF1aXJlZENhcGFjaXRpZXM7XG4gICAgY29uc3QgY3VycmVudCA9IHJlZ2lzdHJ5LmNhcGFjaXRpZXM7XG4gICAgY29uc3QgbGltaXRzID0gdGhpcy5fX2RldmljZS5saW1pdHM7XG4gICAgY29uc3QgbWF4Qnl0ZXMgPSBNYXRoLm1pbihsaW1pdHMubWF4U3RvcmFnZUJ1ZmZlckJpbmRpbmdTaXplLCBsaW1pdHMubWF4QnVmZmVyU2l6ZSk7XG4gICAgY29uc3QgZ3JvdyA9IChjYXBhY2l0eTogbnVtYmVyLCBuZWVkZWQ6IG51bWJlciwgYnl0ZXNQZXJTbG90OiBudW1iZXIpID0+IHtcbiAgICAgIGxldCBuZXh0ID0gY2FwYWNpdHk7XG4gICAgICB3aGlsZSAobmV4dCA8IG5lZWRlZCAqIDEuMjUpIHtcbiAgICAgICAgbmV4dCAqPSAyO1xuICAgICAgfVxuICAgICAgcmV0dXJuIE1hdGgubWF4KGNhcGFjaXR5LCBNYXRoLm1pbihuZXh0LCBNYXRoLmZsb29yKG1heEJ5dGVzIC8gYnl0ZXNQZXJTbG90KSkpO1xuICAgIH07XG4gICAgY29uc3QgY2FwYWNpdGllczogR3B1RGVmb3JtQ2FwYWNpdGllcyA9IHtcbiAgICAgIHNvdXJjZVZlcnRpY2VzOiBncm93KGN1cnJlbnQuc291cmNlVmVydGljZXMsIHJlcXVpcmVkLnNvdXJjZVZlcnRpY2VzLCBTb3VyY2VWZXJ0ZXhCeXRlU2l6ZSksXG4gICAgICBkZWZvcm1lZFZlcnRpY2VzOiBncm93KGN1cnJlbnQuZGVmb3JtZWRWZXJ0aWNlcywgcmVxdWlyZWQuZGVmb3JtZWRWZXJ0aWNlcywgRGVmb3JtZWRWZXJ0ZXhCeXRlU2l6ZSksXG4gICAgICBib3VuZHM6IGdyb3coY3VycmVudC5ib3VuZHMsIHJlcXVpcmVkLmJvdW5kcywgRGVmb3JtQm91bmRzQnl0ZVNpemUpLFxuICAgICAgY2h1bmtzOiBncm93KGN1cnJlbnQuY2h1bmtzLCByZXF1aXJlZC5jaHVua3MsIENodW5rQnl0ZVNpemUpLFxuICAgIH07XG4gICAgaWYgKFxuICAgICAgY2FwYWNpdGllcy5zb3VyY2VWZXJ0aWNlcyA9PT0gY3VycmVudC5zb3VyY2VWZXJ0aWNlcyAmJlxuICAgICAgY2FwYWNpdGllcy5kZWZvcm1lZFZlcnRpY2VzID09PSBjdXJyZW50LmRlZm9ybWVkVmVydGljZXMgJiZcbiAgICAgIGNhcGFjaXRpZXMuYm91bmRzID09PSBjdXJyZW50LmJvdW5kcyAmJlxuICAgICAgY2FwYWNpdGllcy5jaHVua3MgPT09IGN1cnJlbnQuY2h1bmtzXG4gICAgKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICByZXR1cm4gY2FwYWNpdGllcztcbiAgfVxuXG4gIC8qKlxuICAgKiBEcm9wcyBldmVyeSBlbnRyeSBhbmQgcmVjcmVhdGVzIHRoZSB0YWJsZXMuIFRoZSBjdWxsIGdyb3VwcyB0aGF0IHJlZmVyZW5jZWQgdGhlIGVudHJpZXMgbXVzdCBiZSBkcm9wcGVkIGFzIHdlbGwsXG4gICAqIGFuZCB0aGUgcmVuZGVyIGJ1bmRsZXMgdGhhdCBib3VuZCB0aGUgZGVmb3JtZWQgdmVydGV4IGJ1ZmZlci5cbiAgICovXG4gIHJlc2V0KGNhcGFjaXRpZXM6IEdwdURlZm9ybUNhcGFjaXRpZXMpIHtcbiAgICB0aGlzLl9fZGVzdHJveVRhYmxlcygpO1xuICAgIHRoaXMuX19jcmVhdGVUYWJsZXMoY2FwYWNpdGllcyk7XG4gICAgdGhpcy5fX3JlZ2lzdHJ5LnJlc2V0KGNhcGFjaXRpZXMpO1xuICAgIHRoaXMuX19lbnRyeUluZm9zLmNsZWFyKCk7XG4gICAgdGhpcy5fX3Jlc2V0UmVxdWVzdGVkID0gZmFsc2U7XG4gICAgdGhpcy5fX3ZlcnNpb24rKztcbiAgfVxuXG4gIC8qKiBSZWxlYXNlcyB0aGUgR1BVIHJlc291cmNlcy4gKi9cbiAgZGVzdHJveSgpIHtcbiAgICB0aGlzLl9fZGVzdHJveVRhYmxlcygpO1xuICAgIHRoaXMuX19wYXJhbXNCdWZmZXIuZGVzdHJveSgpO1xuICAgIHRoaXMuX19kdW1teUJ1ZmZlci5kZXN0cm95KCk7XG4gIH1cblxuICBwcml2YXRlIF9fY3JlYXRlVGFibGVzKGNhcGFjaXRpZXM6IEdwdURlZm9ybUNhcGFjaXRpZXMpIHtcbiAgICBjb25zdCBkZXZpY2UgPSB0aGlzLl9fZGV2aWNlO1xuICAgIHRoaXMuX19zb3VyY2VzQnVmZmVyID0gZGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICBsYWJlbDogJ0dwdVNraW5uaW5nLnNvdXJjZXMnLFxuICAgICAgc2l6ZTogY2FwYWNpdGllcy5zb3VyY2VWZXJ0aWNlcyAqIFNvdXJjZVZlcnRleEJ5dGVTaXplLFxuICAgICAgdXNhZ2U6IEdQVUJ1ZmZlclVzYWdlLlNUT1JBR0UgfCBHUFVCdWZmZXJVc2FnZS5DT1BZX0RTVCxcbiAgICB9KTtcbiAgICB0aGlzLl9fY2h1bmtzQnVmZmVyID0gZGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICBsYWJlbDogJ0dwdVNraW5uaW5nLmNodW5rcycsXG4gICAgICBzaXplOiBjYXBhY2l0aWVzLmNodW5rcyAqIENodW5rQnl0ZVNpemUsXG4gICAgICB1c2FnZTogR1BVQnVmZmVyVXNhZ2UuU1RPUkFHRSB8IEdQVUJ1ZmZlclVzYWdlLkNPUFlfRFNULFxuICAgIH0pO1xuICAgIC8vIEJvdW5kIGluIGdyb3VwIDAgb2YgdGhlIGRyYXdzOiByZXBsYWNpbmcgaXQgcmVxdWlyZXMgcmUtcmVjb3JkaW5nIHRoZSByZW5kZXIgYnVuZGxlcy5cbiAgICB0aGlzLl9fZGVmb3JtZWRCdWZmZXIgPSBkZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgIGxhYmVsOiAnR3B1U2tpbm5pbmcuZGVmb3JtZWRWZXJ0aWNlcycsXG4gICAgICBzaXplOiBjYXBhY2l0aWVzLmRlZm9ybWVkVmVydGljZXMgKiBEZWZvcm1lZFZlcnRleEJ5dGVTaXplLFxuICAgICAgLy8gQ09QWV9TUkMgbGV0cyB0ZXN0cyBhbmQgdG9vbHMgcmVhZCBiYWNrIHRoZSBkZWZvcm1lZCB2ZXJ0aWNlcy5cbiAgICAgIHVzYWdlOiBHUFVCdWZmZXJVc2FnZS5TVE9SQUdFIHwgR1BVQnVmZmVyVXNhZ2UuQ09QWV9TUkMsXG4gICAgfSk7XG4gICAgdGhpcy5fX2JvdW5kc0J1ZmZlciA9IGRldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgbGFiZWw6ICdHcHVTa2lubmluZy5ib3VuZHMnLFxuICAgICAgc2l6ZTogY2FwYWNpdGllcy5ib3VuZHMgKiBEZWZvcm1Cb3VuZHNCeXRlU2l6ZSxcbiAgICAgIHVzYWdlOiBHUFVCdWZmZXJVc2FnZS5TVE9SQUdFIHwgR1BVQnVmZmVyVXNhZ2UuQ09QWV9EU1QgfCBHUFVCdWZmZXJVc2FnZS5DT1BZX1NSQyxcbiAgICB9KTtcbiAgICBjb25zdCBzb3VyY2VzID0gbmV3IEFycmF5QnVmZmVyKGNhcGFjaXRpZXMuc291cmNlVmVydGljZXMgKiBTb3VyY2VWZXJ0ZXhCeXRlU2l6ZSk7XG4gICAgdGhpcy5fX3NvdXJjZXNVMzIgPSBuZXcgVWludDMyQXJyYXkoc291cmNlcyk7XG4gICAgdGhpcy5fX3NvdXJjZXNGMzIgPSBuZXcgRmxvYXQzMkFycmF5KHNvdXJjZXMpO1xuICAgIHRoaXMuX19jaHVua3NVMzIgPSBuZXcgVWludDMyQXJyYXkoY2FwYWNpdGllcy5jaHVua3MgKiBDaHVua1dvcmRTaXplKTtcbiAgICB0aGlzLl9fc291cmNlc0RpcnR5LmNsZWFyKCk7XG4gICAgLy8gVGhlIG5ldyBjaHVuayBidWZmZXIgaXMgdW5pbml0aWFsaXplZDogdXBsb2FkIGl0IHdob2xlIChhbGwgdW51c2VkKSBvbmNlLlxuICAgIHRoaXMuX19jaHVua3NEaXJ0eS5jbGVhcigpO1xuICAgIHRoaXMuX19jaHVua3NEaXJ0eS5hZGQoMCwgY2FwYWNpdGllcy5jaHVua3MpO1xuICAgIHRoaXMuX19zdGFnZS5iaW5kR3JvdXAgPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX3N0YWdlLmJpbmRHcm91cEJ1ZmZlcnMgPSBbXTtcbiAgfVxuXG4gIHByaXZhdGUgX19kZXN0cm95VGFibGVzKCkge1xuICAgIHRoaXMuX19zb3VyY2VzQnVmZmVyPy5kZXN0cm95KCk7XG4gICAgdGhpcy5fX2NodW5rc0J1ZmZlcj8uZGVzdHJveSgpO1xuICAgIHRoaXMuX19kZWZvcm1lZEJ1ZmZlcj8uZGVzdHJveSgpO1xuICAgIHRoaXMuX19ib3VuZHNCdWZmZXI/LmRlc3Ryb3koKTtcbiAgfVxuXG4gIHByaXZhdGUgX191cGxvYWREaXJ0eShidWZmZXI6IEdQVUJ1ZmZlciwgbWlycm9yOiBVaW50MzJBcnJheSwgZGlydHk6IERpcnR5UmFuZ2UsIHdvcmRzUGVyU2xvdDogbnVtYmVyKSB7XG4gICAgaWYgKGRpcnR5LmlzRW1wdHkpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgYmVnaW4gPSBkaXJ0eS5taW4gKiB3b3Jkc1BlclNsb3Q7XG4gICAgY29uc3QgZW5kID0gTWF0aC5taW4oZGlydHkubWF4ICogd29yZHNQZXJTbG90LCBtaXJyb3IubGVuZ3RoKTtcbiAgICB0aGlzLl9fZGV2aWNlLnF1ZXVlLndyaXRlQnVmZmVyKGJ1ZmZlciwgYmVnaW4gKiA0LCBtaXJyb3IsIGJlZ2luLCBlbmQgLSBiZWdpbik7XG4gICAgZGlydHkuY2xlYXIoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXcml0ZXMgdGhlIHVuZGVmb3JtZWQgdmVydGljZXMgb2YgdGhlIHByaW1pdGl2ZXMgb2YgYW4gZW50cnkncyBtZXNoLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3dyaXRlU291cmNlcyhlbnRyeTogR3B1RGVmb3JtRW50cnksIGluZm86IEVudHJ5SW5mbykge1xuICAgIGNvbnN0IHUzMiA9IHRoaXMuX19zb3VyY2VzVTMyO1xuICAgIGNvbnN0IGYzMiA9IHRoaXMuX19zb3VyY2VzRjMyO1xuICAgIGZvciAobGV0IHAgPSAwOyBwIDwgaW5mby5wcmltaXRpdmVzLmxlbmd0aDsgcCsrKSB7XG4gICAgICBjb25zdCBwcmltaXRpdmUgPSBpbmZvLnByaW1pdGl2ZXNbcF07XG4gICAgICBjb25zdCBwb3NpdGlvbiA9IG5ldyBBdHRyaWJ1dGVSZWFkZXIoZmluZEF0dHJpYnV0ZShwcmltaXRpdmUsICdQT1NJVElPTicpKTtcbiAgICAgIGNvbnN0IG5vcm1hbCA9IG5ldyBBdHRyaWJ1dGVSZWFkZXIoZmluZEF0dHJpYnV0ZShwcmltaXRpdmUsICdOT1JNQUwnKSk7XG4gICAgICBjb25zdCBqb2ludHMgPSBuZXcgQXR0cmlidXRlUmVhZGVyKGZpbmRBdHRyaWJ1dGUocHJpbWl0aXZlLCAnSk9JTlRTXzAnKSk7XG4gICAgICBjb25zdCB3ZWlnaHRzID0gbmV3IEF0dHJpYnV0ZVJlYWRlcihmaW5kQXR0cmlidXRlKHByaW1pdGl2ZSwgJ1dFSUdIVFNfMCcpKTtcbiAgICAgIGNvbnN0IGJhcnlDZW50cmljQ29vcmQgPSBuZXcgQXR0cmlidXRlUmVhZGVyKGZpbmRBdHRyaWJ1dGUocHJpbWl0aXZlLCAnQkFSWV9DRU5UUklDX0NPT1JEJykpO1xuICAgICAgY29uc3QgYmFzZSA9IGVudHJ5LnNvdXJjZUJhc2UgKyBlbnRyeS5wcmltaXRpdmVPZmZzZXRzW3BdO1xuICAgICAgY29uc3QgdmVydGV4Q291bnQgPSBlbnRyeS5wcmltaXRpdmVWZXJ0ZXhDb3VudHNbcF07XG4gICAgICBmb3IgKGxldCB2ID0gMDsgdiA8IHZlcnRleENvdW50OyB2KyspIHtcbiAgICAgICAgY29uc3QgdyA9IChiYXNlICsgdikgKiBTb3VyY2VWZXJ0ZXhXb3JkU2l6ZTtcbiAgICAgICAgZjMyW3ddID0gcG9zaXRpb24ucmVhZCh2LCAwKTtcbiAgICAgICAgZjMyW3cgKyAxXSA9IHBvc2l0aW9uLnJlYWQodiwgMSk7XG4gICAgICAgIGYzMlt3ICsgMl0gPSBwb3NpdGlvbi5yZWFkKHYsIDIpO1xuICAgICAgICAvLyBUaGUgdmVydGV4IGluZGV4IG9mIHRoZSBtb3JwaCB0YXJnZXRzLCBhcyBwcm9jZXNzR2VvbWV0cnkgcmVhZHMgaXQgZnJvbSB0aGUgYmFyeWNlbnRyaWMgY29vcmRpbmF0ZS5cbiAgICAgICAgdTMyW3cgKyAzXSA9IGJhcnlDZW50cmljQ29vcmQuZXhpc3RzID8gTWF0aC5tYXgoMCwgTWF0aC50cnVuYyhiYXJ5Q2VudHJpY0Nvb3JkLnJlYWQodiwgMykpKSA6IHY7XG4gICAgICAgIGlmIChub3JtYWwuZXhpc3RzKSB7XG4gICAgICAgICAgZjMyW3cgKyA0XSA9IG5vcm1hbC5yZWFkKHYsIDApO1xuICAgICAgICAgIGYzMlt3ICsgNV0gPSBub3JtYWwucmVhZCh2LCAxKTtcbiAgICAgICAgICBmMzJbdyArIDZdID0gbm9ybWFsLnJlYWQodiwgMik7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgZjMyW3cgKyA0XSA9IDA7XG4gICAgICAgICAgZjMyW3cgKyA1XSA9IDA7XG4gICAgICAgICAgZjMyW3cgKyA2XSA9IDA7XG4gICAgICAgIH1cbiAgICAgICAgZjMyW3cgKyA3XSA9IDA7XG4gICAgICAgIGZvciAobGV0IGMgPSAwOyBjIDwgNDsgYysrKSB7XG4gICAgICAgICAgdTMyW3cgKyA4ICsgY10gPSBqb2ludHMuZXhpc3RzID8gTWF0aC5tYXgoMCwgTWF0aC50cnVuYyhqb2ludHMucmVhZCh2LCBjKSkpIDogMDtcbiAgICAgICAgICBmMzJbdyArIDEyICsgY10gPSB3ZWlnaHRzLmV4aXN0cyA/IHdlaWdodHMucmVhZCh2LCBjKSA6IDA7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgdGhpcy5fX3NvdXJjZXNEaXJ0eS5hZGQoZW50cnkuc291cmNlQmFzZSwgZW50cnkuc291cmNlQmFzZSArIGVudHJ5LnZlcnRleENvdW50KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXcml0ZXMgdGhlIGNodW5rcyBvZiBhbiBlbnRyeTogdGhlIHNvdXJjZSBhbmQgZGVzdGluYXRpb24gcmFuZ2VzLCB0aGUgc2tlbGV0b24gYW5kIHRoZSBtb3JwaCB0YXJnZXRzIGFwcGxpZWQgdG9cbiAgICogZWFjaCBwcmltaXRpdmUgb2YgZWFjaCBpbnN0YW5jZS5cbiAgICovXG4gIHByaXZhdGUgX193cml0ZUNodW5rcyhlbnRyeTogR3B1RGVmb3JtRW50cnksIGluZm86IEVudHJ5SW5mbykge1xuICAgIGNvbnN0IGVuZ2luZSA9IGluZm8uZW5naW5lO1xuICAgIGNvbnN0IGVudGl0eUluZm8gPSBpbmZvLmVudGl0eUluZm87XG4gICAgaW5mby5tb3JwaFByaW1pdGl2ZUNvdW50ID0gUHJpbWl0aXZlLmdldFByaW1pdGl2ZUNvdW50SGFzTW9ycGgoKTtcbiAgICBpbmZvLmJsZW5kU2hhcGVPZmZzZXRzID0gQmxlbmRTaGFwZUNvbXBvbmVudC5nZXRPZmZzZXRzSW5Vbmlmb3JtKGVuZ2luZSk7XG4gICAgY29uc3QgbW9ycGhPZmZzZXRzID0gUHJpbWl0aXZlLmdldE1vcnBoVW5pZm9ybURhdGFPZmZzZXRzKCk7XG4gICAgY29uc3QgYmxlbmRTaGFwZU9mZnNldHMgPSBpbmZvLmJsZW5kU2hhcGVPZmZzZXRzO1xuXG4gICAgLy8gVGhlIHN0b3JhZ2UgbG9jYXRpb25zIG9mIHRoZSBTa2VsZXRhbENvbXBvbmVudCBtZW1iZXJzLCB3aXRoIHRoZSBzYW1lIGZvcm11bGEgYXMgdGhlIGdldHRlcnMgZ2VuZXJhdGVkIGJ5XG4gICAgLy8gV2ViR3B1U3RyYXRlZ3lCYXNpYy5nZXRWZXJ0ZXhTaGFkZXJNZXRob2REZWZpbml0aW9uc19zdG9yYWdlQnVmZmVyIChWZWM0IG1lbWJlcnMpLlxuICAgIGNvbnN0IGNvdW50UGVyQnVmZmVyVmlldyA9IENvbXBvbmVudC5nZXRDb21wb25lbnRDb3VudFBlckJ1ZmZlclZpZXcoZW5naW5lKS5nZXQoU2tlbGV0YWxDb21wb25lbnQpID8/IDE7XG4gICAgY29uc3QgbG9jYXRpb25PZmZzZXRzID0gQ29tcG9uZW50LmdldExvY2F0aW9uT2Zmc2V0T2ZNZW1iZXJPZkNvbXBvbmVudChcbiAgICAgIGVuZ2luZSxcbiAgICAgIFNrZWxldGFsQ29tcG9uZW50LFxuICAgICAgQ29tcG9uZW50Ll9nZXRWYXJpYWJsZUxlbmd0aExvY2F0aW9uTWVtYmVyTmFtZSgnYm9uZURhdGEnKVxuICAgICk7XG4gICAgY29uc3QgaW5mb09mZnNldHMgPSBDb21wb25lbnQuZ2V0TG9jYXRpb25PZmZzZXRPZk1lbWJlck9mQ29tcG9uZW50KGVuZ2luZSwgU2tlbGV0YWxDb21wb25lbnQsICdib25lRGF0YUluZm8nKTtcblxuICAgIGNvbnN0IGNodW5rcyA9IHRoaXMuX19jaHVua3NVMzI7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBlbnRyeS5pbnN0YW5jZUNvdW50OyBpKyspIHtcbiAgICAgIGNvbnN0IHNrZWxldGFsU0lEID0gZW50aXR5SW5mb1s0ICogaSArIDFdO1xuICAgICAgY29uc3QgYmxlbmRTaGFwZVNJRCA9IGVudGl0eUluZm9bNCAqIGkgKyAyXTtcbiAgICAgIGxldCBib25lRGF0YUxvY2F0aW9uSW5kZXggPSBJbnZhbGlkO1xuICAgICAgbGV0IGJvbmVEYXRhSW5mb0luZGV4ID0gMDtcbiAgICAgIGlmIChza2VsZXRhbFNJRCAhPT0gSW52YWxpZCkge1xuICAgICAgICBjb25zdCBidWZmZXJWaWV3SW5kZXggPSBNYXRoLmZsb29yKHNrZWxldGFsU0lEIC8gY291bnRQZXJCdWZmZXJWaWV3KTtcbiAgICAgICAgY29uc3QgaW5kZXhJbkJ1ZmZlclZpZXcgPSBza2VsZXRhbFNJRCAlIGNvdW50UGVyQnVmZmVyVmlldztcbiAgICAgICAgYm9uZURhdGFMb2NhdGlvbkluZGV4ID0gKGxvY2F0aW9uT2Zmc2V0c1tidWZmZXJWaWV3SW5kZXhdID8/IDApICsgaW5kZXhJbkJ1ZmZlclZpZXc7XG4gICAgICAgIGJvbmVEYXRhSW5mb0luZGV4ID0gKGluZm9PZmZzZXRzW2J1ZmZlclZpZXdJbmRleF0gPz8gMCkgKyBpbmRleEluQnVmZmVyVmlldztcbiAgICAgIH1cbiAgICAgIGNvbnN0IGluc3RhbmNlRGVmb3JtZWRCYXNlID0gdGhpcy5nZXRJbnN0YW5jZURlZm9ybWVkQmFzZShlbnRyeSwgaSk7XG4gICAgICBjb25zdCBib3VuZHNTbG90ID0gdGhpcy5nZXRJbnN0YW5jZUJvdW5kc1Nsb3QoZW50cnksIGkpO1xuICAgICAgbGV0IGNodW5rSW5kZXggPSBlbnRyeS5jaHVua0Jhc2UgKyBpICogZW50cnkuY2h1bmtDb3VudFBlckluc3RhbmNlO1xuICAgICAgZm9yIChsZXQgcCA9IDA7IHAgPCBpbmZvLnByaW1pdGl2ZXMubGVuZ3RoOyBwKyspIHtcbiAgICAgICAgY29uc3QgcHJpbWl0aXZlID0gaW5mby5wcmltaXRpdmVzW3BdO1xuICAgICAgICAvLyBUaGUgc2FtZSBjb25kaXRpb24gYXMgdGhlIHZlcnRleCBzaGFkZXJzIChSTl9JU19NT1JQSElORyBhbmQgdW5pZm9ybURyYXdQYXJhbWV0ZXJzLm1vcnBoVGFyZ2V0TnVtYmVyKSwgZm9yXG4gICAgICAgIC8vIHRoZSBpbnN0YW5jZXMgd2l0aCBhIGJsZW5kIHNoYXBlIGNvbXBvbmVudC5cbiAgICAgICAgbGV0IG1vcnBoT2Zmc2V0QmFzZSA9IDA7XG4gICAgICAgIGxldCBtb3JwaFRhcmdldENvdW50ID0gMDtcbiAgICAgICAgbGV0IG1vcnBoV2VpZ2h0QmFzZSA9IDA7XG4gICAgICAgIGNvbnN0IHRhcmdldENvdW50ID0gcHJpbWl0aXZlLnRhcmdldHMubGVuZ3RoO1xuICAgICAgICBjb25zdCBtb3JwaEluZGV4ID0gUHJpbWl0aXZlLmdldFByaW1pdGl2ZUlkeEhhc01vcnBoKHByaW1pdGl2ZS5wcmltaXRpdmVVaWQpO1xuICAgICAgICBpZiAodGFyZ2V0Q291bnQgPiAwICYmIGJsZW5kU2hhcGVTSUQgIT09IEludmFsaWQgJiYgbW9ycGhJbmRleCAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgICAgY29uc3Qgd2VpZ2h0QmFzZSA9IGJsZW5kU2hhcGVPZmZzZXRzW2JsZW5kU2hhcGVTSURdO1xuICAgICAgICAgIGlmICh3ZWlnaHRCYXNlICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgICAgIG1vcnBoT2Zmc2V0QmFzZSA9IG1vcnBoT2Zmc2V0c1ttb3JwaEluZGV4XSA/PyAwO1xuICAgICAgICAgICAgbW9ycGhUYXJnZXRDb3VudCA9IHRhcmdldENvdW50O1xuICAgICAgICAgICAgbW9ycGhXZWlnaHRCYXNlID0gd2VpZ2h0QmFzZTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgICAgY29uc3QgcHJpbWl0aXZlT2Zmc2V0ID0gZW50cnkucHJpbWl0aXZlT2Zmc2V0c1twXTtcbiAgICAgICAgY29uc3QgdmVydGV4Q291bnQgPSBlbnRyeS5wcmltaXRpdmVWZXJ0ZXhDb3VudHNbcF07XG4gICAgICAgIGZvciAobGV0IGsgPSAwOyBrIDwgZW50cnkucHJpbWl0aXZlQ2h1bmtDb3VudHNbcF07IGsrKykge1xuICAgICAgICAgIGNvbnN0IGZpcnN0ID0gayAqIEdwdURlZm9ybUNodW5rU2l6ZTtcbiAgICAgICAgICBjb25zdCB3ID0gY2h1bmtJbmRleCAqIENodW5rV29yZFNpemU7XG4gICAgICAgICAgY2h1bmtzW3ddID0gZW50cnkuc291cmNlQmFzZSArIHByaW1pdGl2ZU9mZnNldCArIGZpcnN0O1xuICAgICAgICAgIGNodW5rc1t3ICsgMV0gPSBNYXRoLm1pbihHcHVEZWZvcm1DaHVua1NpemUsIHZlcnRleENvdW50IC0gZmlyc3QpO1xuICAgICAgICAgIGNodW5rc1t3ICsgMl0gPSBpbnN0YW5jZURlZm9ybWVkQmFzZSArIHByaW1pdGl2ZU9mZnNldCArIGZpcnN0O1xuICAgICAgICAgIGNodW5rc1t3ICsgM10gPSBib3VuZHNTbG90O1xuICAgICAgICAgIGNodW5rc1t3ICsgNF0gPSBib25lRGF0YUxvY2F0aW9uSW5kZXg7XG4gICAgICAgICAgY2h1bmtzW3cgKyA1XSA9IGJvbmVEYXRhSW5mb0luZGV4O1xuICAgICAgICAgIGNodW5rc1t3ICsgNl0gPSBtb3JwaE9mZnNldEJhc2U7XG4gICAgICAgICAgY2h1bmtzW3cgKyA3XSA9IG1vcnBoVGFyZ2V0Q291bnQ7XG4gICAgICAgICAgY2h1bmtzW3cgKyA4XSA9IG1vcnBoV2VpZ2h0QmFzZTtcbiAgICAgICAgICBjaHVua3NbdyArIDldID0gMDtcbiAgICAgICAgICBjaHVua3NbdyArIDEwXSA9IDA7XG4gICAgICAgICAgY2h1bmtzW3cgKyAxMV0gPSAwO1xuICAgICAgICAgIGNodW5rSW5kZXgrKztcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgICB0aGlzLl9fY2h1bmtzRGlydHkuYWRkKGVudHJ5LmNodW5rQmFzZSwgZW50cnkuY2h1bmtCYXNlICsgZW50cnkuY2h1bmtDb3VudCk7XG4gIH1cblxuICAvKipcbiAgICogUmV3cml0ZXMgdGhlIHNvdXJjZXMgb2YgdGhlIG1lc2hlcyB3aG9zZSB2ZXJ0ZXggcG9zaXRpb25zIHdlcmUgdXBkYXRlZC4gV2hlbiB0aGUgdmVydGV4IGNvdW50cyBjaGFuZ2VkLCB0aGUgZW50cnlcbiAgICogbGF5b3V0IGlzIG5vIGxvbmdlciB2YWxpZCBhbmQgYSByZXNldCBpcyByZXF1ZXN0ZWQuXG4gICAqL1xuICBwcml2YXRlIF9fcmVmcmVzaENoYW5nZWRTb3VyY2VzKCkge1xuICAgIGZvciAoY29uc3QgW2VudHJ5LCBpbmZvXSBvZiB0aGlzLl9fZW50cnlJbmZvcykge1xuICAgICAgY29uc3QgbWVzaCA9IGluZm8ubWVzaDtcbiAgICAgIGlmIChtZXNoLnByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlQ291bnQgPT09IGluZm8ucG9zaXRpb25VcGRhdGVDb3VudCkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGluZm8ucG9zaXRpb25VcGRhdGVDb3VudCA9IG1lc2gucHJpbWl0aXZlUG9zaXRpb25VcGRhdGVDb3VudDtcbiAgICAgIGxldCBpc0xheW91dFZhbGlkID0gbWVzaC5nZXRQcmltaXRpdmVOdW1iZXIoKSA9PT0gaW5mby5wcmltaXRpdmVzLmxlbmd0aDtcbiAgICAgIGZvciAobGV0IHAgPSAwOyBwIDwgaW5mby5wcmltaXRpdmVzLmxlbmd0aCAmJiBpc0xheW91dFZhbGlkOyBwKyspIHtcbiAgICAgICAgY29uc3QgcHJpbWl0aXZlID0gbWVzaC5nZXRQcmltaXRpdmVBdChwKTtcbiAgICAgICAgY29uc3QgcG9zaXRpb24gPSBmaW5kQXR0cmlidXRlKHByaW1pdGl2ZSwgJ1BPU0lUSU9OJyk7XG4gICAgICAgIGlzTGF5b3V0VmFsaWQgPVxuICAgICAgICAgIHByaW1pdGl2ZSA9PT0gaW5mby5wcmltaXRpdmVzW3BdICYmXG4gICAgICAgICAgcG9zaXRpb24gIT09IHVuZGVmaW5lZCAmJlxuICAgICAgICAgIHBvc2l0aW9uLmVsZW1lbnRDb3VudCA9PT0gZW50cnkucHJpbWl0aXZlVmVydGV4Q291bnRzW3BdO1xuICAgICAgfVxuICAgICAgaWYgKCFpc0xheW91dFZhbGlkKSB7XG4gICAgICAgIHRoaXMuX19yZXNldFJlcXVlc3RlZCA9IHRydWU7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgdGhpcy5fX3dyaXRlU291cmNlcyhlbnRyeSwgaW5mbyk7XG4gICAgICB0aGlzLl9fdmVyc2lvbisrO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBSZXdyaXRlcyB0aGUgY2h1bmtzIG9mIHRoZSBlbnRyaWVzIHdoZW4gdGhlIG1vcnBoIHRhcmdldCBvciBibGVuZCBzaGFwZSB3ZWlnaHQgbGF5b3V0cyBjaGFuZ2VkIChwcmltaXRpdmVzIHdpdGhcbiAgICogbW9ycGggdGFyZ2V0cyBvciBibGVuZCBzaGFwZSBjb21wb25lbnRzIHdlcmUgY3JlYXRlZCBvciBkZXN0cm95ZWQpLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3JlZnJlc2hNb3JwaExheW91dHMoKSB7XG4gICAgY29uc3QgbW9ycGhQcmltaXRpdmVDb3VudCA9IFByaW1pdGl2ZS5nZXRQcmltaXRpdmVDb3VudEhhc01vcnBoKCk7XG4gICAgZm9yIChjb25zdCBbZW50cnksIGluZm9dIG9mIHRoaXMuX19lbnRyeUluZm9zKSB7XG4gICAgICBpZiAoXG4gICAgICAgIGluZm8ubW9ycGhQcmltaXRpdmVDb3VudCA9PT0gbW9ycGhQcmltaXRpdmVDb3VudCAmJlxuICAgICAgICBpbmZvLmJsZW5kU2hhcGVPZmZzZXRzID09PSBCbGVuZFNoYXBlQ29tcG9uZW50LmdldE9mZnNldHNJblVuaWZvcm0oaW5mby5lbmdpbmUpXG4gICAgICApIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICB0aGlzLl9fd3JpdGVDaHVua3MoZW50cnksIGluZm8pO1xuICAgICAgdGhpcy5fX3ZlcnNpb24rKztcbiAgICB9XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBQSxTQUFTLDJCQUEyQjtBQUNwQyxTQUFTLHlCQUF5QjtBQUNsQyxTQUFTLGlCQUFpQjtBQUMxQixTQUFTLFlBQVk7QUFDckIsU0FBUyxpQkFBaUI7QUFHMUIsU0FBUyx1QkFBdUI7QUFDaEMsU0FBUyxrQkFBa0I7QUFDM0I7QUFBQSxFQUVFO0FBQUEsRUFFQTtBQUFBLE9BQ0s7QUFFUCxTQUFTLGtCQUFrQjtBQUUzQixJQUFNLDRCQUE0QjtBQUVsQyxJQUFNLHVCQUF1QjtBQUM3QixJQUFNLHVCQUF1Qix1QkFBdUI7QUFFN0MsSUFBTSx5QkFBeUI7QUFFL0IsSUFBTSx1QkFBdUI7QUFFcEMsSUFBTSxnQkFBZ0I7QUFDdEIsSUFBTSxnQkFBZ0IsZ0JBQWdCO0FBQ3RDLElBQU0saUJBQWlCO0FBQ3ZCLElBQU0sVUFBVTtBQUVoQixJQUFNLG9CQUF5QztBQUFBLEVBQzdDLGdCQUFnQjtBQUFBLEVBQ2hCLGtCQUFrQjtBQUFBLEVBQ2xCLFFBQVE7QUFBQSxFQUNSLFFBQVE7QUFDVjtBQXlCQSxTQUFTLGNBQWMsV0FBc0IsTUFBb0M7QUFDL0UsYUFBVyxZQUFZLFVBQVUsb0JBQW9CO0FBQ25ELFFBQUksU0FBUyxNQUFNLEdBQUcsRUFBRSxDQUFDLE1BQU0sTUFBTTtBQUNuQyxhQUFPLFVBQVUsYUFBYSxRQUFRO0FBQUEsSUFDeEM7QUFBQSxFQUNGO0FBQ0EsU0FBTztBQUNUO0FBcUJPLElBQU0sdUJBQU4sTUFBMkI7QUFBQSxFQXlCaEMsWUFBWSxRQUFtQjtBQXBCL0IsU0FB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b3VyY2VzRGlydHkiLCAiX19jaHVua3NEaXJ0eSIsICJfX2VudHJ5SW5mb3MiLCAiX192ZXJzaW9uIiwgIl9fbGFzdERpc3BhdGNoZWRWZXJzaW9uIiwgIl9fcmVzZXRSZXF1ZXN0ZWQiLCAiX19sYXN0UG9zaXRpb25VcGRhdGVWZXJzaW9uIiwgIl9fZGV2aWNlIiwgIl9fcmVnaXN0cnkiLCAiX19zdGFnZSIsICJfX3BhcmFtc0J1ZmZlciIsICJfX2R1bW15QnVmZmVyIiwgIl9fY3JlYXRlVGFibGVzIiwgIl9fZGVmb3JtZWRCdWZmZXIiLCAiX19ib3VuZHNCdWZmZXIiLCAiX193cml0ZVNvdXJjZXMiLCAiX193cml0ZUNodW5rcyIsICJfX2NodW5rc1UzMiIsICJfX3JlZnJlc2hDaGFuZ2VkU291cmNlcyIsICJfX3JlZnJlc2hNb3JwaExheW91dHMiLCAiX191cGxvYWREaXJ0eSIsICJfX3NvdXJjZXNCdWZmZXIiLCAiX19zb3VyY2VzVTMyIiwgIl9fY2h1bmtzQnVmZmVyIiwgIl9fZGVzdHJveVRhYmxlcyIsICJfX3NvdXJjZXNGMzIiXQp9Cg==
