// src/webgpu/gpuDriven/WebGpuGpuCulling.ts
import { CameraComponent } from "../../foundation/components/Camera/CameraComponent.js";
import { SceneGraphComponent } from "../../foundation/components/SceneGraph/SceneGraphComponent.js";
import { Component } from "../../foundation/core/Component.js";
import { Mesh } from "../../foundation/geometry/Mesh.js";
import { DirtySpan } from "../resources/DirtySpan.js";
import {
  GpuCullingChunkSize,
  GpuCullingRegistry
} from "./GpuCullingRegistry.js";
import { cullChunksWgsl, finalizeWgsl, prefixGroupsWgsl, scatterWgsl } from "./WebGpuGpuCullingShaders.js";
import { WebGpuVertexDeformer } from "./WebGpuVertexDeformer.js";
var WorkgroupSize = 64;
var MaxWorkgroupsPerDimension = 65535;
var RecordByteSize = 64;
var RecordWordSize = RecordByteSize / 4;
var GroupByteSize = 16;
var ViewWordSize = 15 * 4;
var ViewByteSize = ViewWordSize * 4;
var GpuCullingArgsByteSize = 20;
var ArgsWordSize = GpuCullingArgsByteSize / 4;
var InstanceByteSize = 16;
var ParamsByteSize = 16;
var InvalidGroup = 4294967295;
var FlagAlwaysVisible = 1;
var FlagDeformed = 2;
var ChunkByteSize = 8;
var InitialCapacities = { instances: 8192, groups: 2048, draws: 4096, chunks: 4096 };
var WebGpuGpuCulling = class {
  constructor(device) {
    this.FK = new Uint32Array(ParamsByteSize / 4);
    this.VJ = 0;
    this.xK = new Float32Array(0);
    this.yK = new Float32Array(0);
    this.oK = new DirtySpan();
    this.aK = new DirtySpan();
    this.bK = new DirtySpan();
    this.tK = new DirtySpan();
    this.cK = new DirtySpan();
    /**
     * The live group of each group slot, with the vertex buffer range of its visible instances and the source of its
     * records. `positionUpdateCount` is the mesh's `primitivePositionUpdateCount` the local AABB was written for.
     */
    this.WJ = [];
    this.uK = [];
    this.zK = /* @__PURE__ */ new Map();
    this.dK = true;
    /** `Mesh._primitivePositionUpdateVersion` when the records were last revalidated. */
    this.AK = -1;
    this.BK = -1;
    this.MI = device;
    this.QJ = new GpuCullingRegistry(InitialCapacities);
    this.RJ = new WebGpuVertexDeformer(device);
    const createStage = (label, code, entryPoint, types) => {
      const layout = device.createBindGroupLayout({
        label: `GpuCulling.${label}`,
        entries: types.map((type, binding) => ({ binding, visibility: GPUShaderStage.COMPUTE, buffer: { type } }))
      });
      const pipeline = device.createComputePipeline({
        label: `GpuCulling.${label}`,
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
        compute: { module: device.createShaderModule({ label: `GpuCulling.${label}`, code }), entryPoint }
      });
      return { layout, pipeline };
    };
    const r = "read-only-storage";
    const w = "storage";
    const u = "uniform";
    this.fK = {
      cull: createStage("cullChunks", cullChunksWgsl, "cullChunks", [r, u, r, r, r, r, w, w, r]),
      prefix: createStage("prefixGroups", prefixGroupsWgsl, "prefixGroups", [u, r, r, w, w]),
      scatter: createStage("scatter", scatterWgsl, "scatter", [u, r, r, r, r, r, w]),
      finalize: createStage("finalize", finalizeWgsl, "finalize", [u, r, r, w])
    };
    this.SJ = device.createBuffer({
      label: "GpuCulling.params",
      size: ParamsByteSize,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
    });
    this.CK(InitialCapacities);
  }
  /** The bookkeeping of the allocations (exposed for tests and statistics). */
  get registry() {
    return this.QJ;
  }
  /** The vertex deformation of the deformed meshes (exposed for tests and statistics). */
  get deformer() {
    return this.RJ;
  }
  /** The deformed vertices, bound at group 0, binding 4 of the draws (see processGeometry). */
  get deformedVerticesBuffer() {
    return this.RJ.deformedVerticesBuffer;
  }
  /** Starts a render bundle recording. See GpuCullingRegistry.beginRecording. */
  beginRecording() {
    this.QJ.beginRecording();
  }
  /** Whether a render bundle recording is in progress. */
  get isRecording() {
    return this.QJ.isRecording;
  }
  /** Finishes a render bundle recording. See GpuCullingRegistry.finishRecording. */
  finishRecording(bundleKey) {
    this.QJ.finishRecording(bundleKey);
  }
  /** Drops the render bundle recording in progress. See GpuCullingRegistry.abortRecording. */
  abortRecording() {
    this.QJ.abortRecording();
  }
  /** Retires the allocations of all the cached render bundles (the bundle cache is cleared). */
  retireAllBundles() {
    this.QJ.retireAllBundles();
  }
  /**
   * Marks the inputs of the culling (the GPU instance data: transforms, visibility, cameras) as changed, so the
   * next `encode` dispatches the culling.
   */
  markInputsDirty() {
    this.dK = true;
  }
  /**
   * Registers an indirect draw of a primitive of `mesh` in the render bundle being recorded.
   *
   * @param engine - The engine
   * @param mesh - The mesh drawn (its instances are culled)
   * @param primitive - The primitive drawn
   * @param cameraSID - The camera the draw renders with; its frustum is used for the culling
   * @param elementCount - The index count (indexed draw) or the vertex count of the primitive
   * @returns The draw, or undefined when the draw cannot be culled on the GPU (draw it without culling)
   */
  registerDraw(engine, mesh, primitive, cameraSID, elementCount) {
    const registry = this.QJ;
    if (!registry.isRecording) {
      return void 0;
    }
    const entityInfo = mesh._variationEntityInfo;
    const instanceCount = mesh.meshEntitiesInner.length;
    if (entityInfo === void 0 || entityInfo.length !== instanceCount * 4 || instanceCount === 0) {
      return void 0;
    }
    const viewIndex = this.GK(engine, cameraSID);
    if (viewIndex < 0) {
      return void 0;
    }
    const group = registry.getOrAllocateGroup(mesh, viewIndex, instanceCount);
    if (group === void 0) {
      return void 0;
    }
    let groupEntry = this.WJ[group.index];
    if (groupEntry === void 0 || groupEntry.group !== group) {
      const needsDeformation = mesh._needsComputeDeformation;
      const deform = needsDeformation ? this.RJ.acquire(engine, mesh, entityInfo) : void 0;
      groupEntry = {
        group,
        range: {
          buffer: this.hK,
          offset: group.instanceRange.offset * InstanceByteSize,
          size: instanceCount * InstanceByteSize
        },
        engine,
        mesh,
        entityInfo,
        positionUpdateCount: mesh.primitivePositionUpdateCount,
        deform,
        isDeformFailed: needsDeformation && deform === void 0
      };
      this.WJ[group.index] = groupEntry;
      this.DK(engine, mesh, group, entityInfo, deform);
    }
    if (groupEntry.isDeformFailed) {
      return void 0;
    }
    let deformedVertexOffset;
    if (groupEntry.deform !== void 0) {
      deformedVertexOffset = this.RJ.getPrimitiveOffset(groupEntry.deform, primitive);
      if (deformedVertexOffset === void 0) {
        return void 0;
      }
    }
    const slot = registry.allocateDraw();
    if (slot < 0) {
      return void 0;
    }
    const args = this.sK;
    const argsBase = slot * ArgsWordSize;
    args[argsBase] = elementCount;
    args[argsBase + 1] = 0;
    args[argsBase + 2] = 0;
    args[argsBase + 3] = 0;
    args[argsBase + 4] = 0;
    this.tK.add(slot, slot + 1);
    this.nK[slot] = group.index;
    this.bK.add(slot, slot + 1);
    return {
      instanceVertexBuffer: groupEntry.range,
      indirectBuffer: this.YJ,
      indirectOffset: slot * GpuCullingArgsByteSize,
      deformedVertexOffset
    };
  }
  /**
   * Records the culling compute pass when its inputs changed since the last one.
   * Submit the returned command buffer before the render commands that execute the culled draws.
   *
   * The vertex deformation of the deformed meshes is recorded first in the same command buffer, when its inputs
   * changed (the GPU instance data holds the bone data).
   *
   * @param storageBuffer - The storage buffer of the GPU instance data
   * @param gpuTimer - When set (and a frame is being measured), measures the culling as the 'GpuCulling' pass and
   *   the deformation as the 'GpuSkinning' pass
   * @param morphBuffers - The buffers of the morph targets, read by the deformation
   * @returns The command buffer, or undefined when nothing has to be dispatched
   */
  encode(storageBuffer, gpuTimer, morphBuffers = {}) {
    var _a, _b, _c, _d, _e, _f;
    const registry = this.QJ;
    const groupCount = registry.groupHighWater;
    const drawCount = registry.drawHighWater;
    if (storageBuffer == null || groupCount === 0) {
      return void 0;
    }
    const viewsChanged = this.HK();
    const positionUpdateVersion = Mesh._primitivePositionUpdateVersion;
    if (positionUpdateVersion !== this.AK) {
      this.AK = positionUpdateVersion;
      this.IK();
    }
    const deformer = this.RJ;
    deformer.refresh();
    const needsDeformation = deformer.hasEntries && (this.dK || deformer.isChanged || this.XJ !== storageBuffer);
    if (!this.dK && !needsDeformation && this.oK.isEmpty && !viewsChanged && registry.version === this.BK && this.XJ === storageBuffer) {
      return void 0;
    }
    this.dK = false;
    this.BK = registry.version;
    const device = this.MI;
    this.eK(this.gK, this.rK, this.oK, RecordWordSize);
    this.eK(this.UJ, this.mK, this.aK, GroupByteSize / 4);
    this.eK(this.ZJ, this.$J, this.cK, ChunkByteSize / 4);
    this.eK(this.jK, this.nK, this.bK, 1);
    this.eK(this.YJ, this.sK, this.tK, ArgsWordSize);
    const chunkCount = registry.chunkHighWater;
    const chunksPerRow = Math.max(1, Math.min(chunkCount, MaxWorkgroupsPerDimension));
    const params = this.FK;
    params[0] = groupCount;
    params[1] = drawCount;
    params[2] = chunkCount;
    params[3] = chunksPerRow;
    device.queue.writeBuffer(this.SJ, 0, params);
    const passes = this.fK;
    if (passes.cull.bindGroup == null || this.XJ !== storageBuffer || this.vK !== deformer.boundsBuffer) {
      passes.cull.bindGroup = this.pK(passes.cull, [
        storageBuffer,
        this.SJ,
        this.gK,
        this.UJ,
        this.TJ,
        this.ZJ,
        this.lK,
        this._J,
        deformer.boundsBuffer
      ]);
      this.XJ = storageBuffer;
      this.vK = deformer.boundsBuffer;
    }
    (_b = (_a = passes.prefix).bindGroup) != null ? _b : _a.bindGroup = this.pK(passes.prefix, [
      this.SJ,
      this.UJ,
      this._J,
      this.kK,
      this.iK
    ]);
    (_d = (_c = passes.scatter).bindGroup) != null ? _d : _c.bindGroup = this.pK(passes.scatter, [
      this.SJ,
      this.UJ,
      this.ZJ,
      this._J,
      this.kK,
      this.lK,
      this.hK
    ]);
    (_f = (_e = passes.finalize).bindGroup) != null ? _f : _e.bindGroup = this.pK(passes.finalize, [
      this.SJ,
      this.iK,
      this.jK,
      this.YJ
    ]);
    const encoder = device.createCommandEncoder({ label: "GpuCulling" });
    if (needsDeformation) {
      deformer.encode(encoder, storageBuffer, morphBuffers, gpuTimer);
    }
    const passDescriptor = { label: "GpuCulling" };
    const timestampWrites = gpuTimer == null ? void 0 : gpuTimer.getTimestampWrites("GpuCulling");
    if (timestampWrites != null) {
      passDescriptor.timestampWrites = timestampWrites;
    }
    const pass = encoder.beginComputePass(passDescriptor);
    const chunkRows = Math.ceil(chunkCount / chunksPerRow);
    if (chunkCount > 0) {
      pass.setPipeline(passes.cull.pipeline);
      pass.setBindGroup(0, passes.cull.bindGroup);
      pass.dispatchWorkgroups(chunksPerRow, chunkRows);
    }
    pass.setPipeline(passes.prefix.pipeline);
    pass.setBindGroup(0, passes.prefix.bindGroup);
    pass.dispatchWorkgroups(Math.ceil(groupCount / WorkgroupSize));
    if (chunkCount > 0) {
      pass.setPipeline(passes.scatter.pipeline);
      pass.setBindGroup(0, passes.scatter.bindGroup);
      pass.dispatchWorkgroups(chunksPerRow, chunkRows);
    }
    if (drawCount > 0) {
      pass.setPipeline(passes.finalize.pipeline);
      pass.setBindGroup(0, passes.finalize.bindGroup);
      pass.dispatchWorkgroups(Math.ceil(drawCount / WorkgroupSize));
    }
    pass.end();
    return encoder.finish();
  }
  pK(stage, buffers) {
    return this.MI.createBindGroup({
      label: stage.pipeline.label,
      layout: stage.layout,
      entries: buffers.map((buffer, binding) => ({ binding, resource: { buffer } }))
    });
  }
  /**
   * Call after the frame's commands were submitted. Releases the allocations of the dropped bundles, and grows the
   * tables when an allocation failed.
   *
   * @returns True when the tables were recreated: every render bundle recorded before must be dropped
   */
  afterSubmit() {
    const registry = this.QJ;
    const released = registry.releaseRetired();
    if (released !== void 0) {
      const groups = this.mK;
      for (const group of released.groups) {
        groups[group.index * 4 + 1] = 0;
        this.aK.add(group.index, group.index + 1);
        const chunks = this.$J;
        for (let k = 0; k < group.chunkCount; k++) {
          chunks[(group.chunkRange.offset + k) * 2] = InvalidGroup;
          chunks[(group.chunkRange.offset + k) * 2 + 1] = 0;
        }
        this.cK.add(group.chunkRange.offset, group.chunkRange.offset + group.chunkCount);
        const groupEntry = this.WJ[group.index];
        if ((groupEntry == null ? void 0 : groupEntry.group) === group) {
          if (groupEntry.deform !== void 0) {
            this.RJ.release(groupEntry.deform);
          }
          this.WJ[group.index] = void 0;
        }
      }
      const drawGroups = this.nK;
      for (const draw of released.draws) {
        drawGroups[draw] = InvalidGroup;
        this.bK.add(draw, draw + 1);
      }
    }
    const deformer = this.RJ;
    const cullingCapacities = this.JK();
    const deformCapacities = deformer.getGrownCapacities();
    if (cullingCapacities === void 0 && deformCapacities === void 0 && !deformer.isResetRequested) {
      return false;
    }
    const capacities = cullingCapacities != null ? cullingCapacities : { ...registry.capacities };
    this.EK();
    this.CK(capacities);
    registry.reset(capacities);
    deformer.reset(deformCapacities != null ? deformCapacities : { ...deformer.capacities });
    this.WJ.length = 0;
    this.dK = true;
    return true;
  }
  /**
   * The capacities the culling tables must grow to after an allocation failed, or undefined when they did not
   * overflow or cannot grow (the device limits are reached).
   */
  JK() {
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
      instances: grow(current.instances, required.instances, RecordByteSize),
      groups: grow(current.groups, required.groups, GroupByteSize),
      draws: grow(current.draws, required.draws, GpuCullingArgsByteSize),
      chunks: grow(current.chunks, required.chunks, ChunkByteSize)
    };
    if (capacities.instances === current.instances && capacities.groups === current.groups && capacities.draws === current.draws && capacities.chunks === current.chunks) {
      return void 0;
    }
    return capacities;
  }
  /**
   * Releases the GPU resources.
   */
  destroy() {
    var _a;
    this.EK();
    this.RJ.destroy();
    this.SJ.destroy();
    (_a = this.TJ) == null ? void 0 : _a.destroy();
    this.TJ = void 0;
  }
  CK(capacities) {
    const device = this.MI;
    const usage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;
    this.gK = device.createBuffer({
      label: "GpuCulling.records",
      size: capacities.instances * RecordByteSize,
      usage
    });
    this.UJ = device.createBuffer({
      label: "GpuCulling.groups",
      size: capacities.groups * GroupByteSize,
      usage
    });
    this.iK = device.createBuffer({
      label: "GpuCulling.visibleCounts",
      size: capacities.groups * 4,
      usage: GPUBufferUsage.STORAGE
    });
    this.jK = device.createBuffer({
      label: "GpuCulling.drawGroups",
      size: capacities.draws * 4,
      usage
    });
    this.hK = device.createBuffer({
      label: "GpuCulling.visibleIds",
      size: capacities.instances * InstanceByteSize,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.STORAGE
    });
    this.ZJ = device.createBuffer({
      label: "GpuCulling.chunks",
      size: capacities.chunks * ChunkByteSize,
      usage
    });
    this._J = device.createBuffer({
      label: "GpuCulling.chunkCounts",
      size: capacities.chunks * 4,
      usage: GPUBufferUsage.STORAGE
    });
    this.kK = device.createBuffer({
      label: "GpuCulling.chunkOffsets",
      size: capacities.chunks * 4,
      usage: GPUBufferUsage.STORAGE
    });
    this.lK = device.createBuffer({
      label: "GpuCulling.scratchIds",
      size: capacities.instances * InstanceByteSize,
      usage: GPUBufferUsage.STORAGE
    });
    this.YJ = device.createBuffer({
      label: "GpuCulling.args",
      size: capacities.draws * GpuCullingArgsByteSize,
      // COPY_SRC lets tests and tools read back the culled instance counts.
      usage: GPUBufferUsage.INDIRECT | GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC
    });
    this.qK = new ArrayBuffer(capacities.instances * RecordByteSize);
    this.rK = new Uint32Array(this.qK);
    this.wK = new Float32Array(this.qK);
    this.mK = new Uint32Array(capacities.groups * 4);
    this.nK = new Uint32Array(capacities.draws).fill(InvalidGroup);
    this.sK = new Uint32Array(capacities.draws * ArgsWordSize);
    this.$J = new Uint32Array(capacities.chunks * 2);
    for (let i = 0; i < capacities.chunks; i++) {
      this.$J[i * 2] = InvalidGroup;
    }
    this.oK.clear();
    this.aK.clear();
    this.aK.add(0, capacities.groups);
    this.bK.clear();
    this.bK.add(0, capacities.draws);
    this.tK.clear();
    this.cK.clear();
    this.cK.add(0, capacities.chunks);
    this.KK();
  }
  KK() {
    const passes = this.fK;
    passes.cull.bindGroup = void 0;
    passes.prefix.bindGroup = void 0;
    passes.scatter.bindGroup = void 0;
    passes.finalize.bindGroup = void 0;
    this.XJ = void 0;
  }
  EK() {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
    (_a = this.gK) == null ? void 0 : _a.destroy();
    (_b = this.UJ) == null ? void 0 : _b.destroy();
    (_c = this.iK) == null ? void 0 : _c.destroy();
    (_d = this.jK) == null ? void 0 : _d.destroy();
    (_e = this.hK) == null ? void 0 : _e.destroy();
    (_f = this.YJ) == null ? void 0 : _f.destroy();
    (_g = this.ZJ) == null ? void 0 : _g.destroy();
    (_h = this._J) == null ? void 0 : _h.destroy();
    (_i = this.kK) == null ? void 0 : _i.destroy();
    (_j = this.lK) == null ? void 0 : _j.destroy();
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
   * Rewrites the records of the groups whose mesh vertex positions were updated after the records were written
   * (the local AABB changed while the render bundles stayed valid).
   */
  IK() {
    const entries = this.WJ;
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (entry === void 0 || entry.mesh.primitivePositionUpdateCount === entry.positionUpdateCount) {
        continue;
      }
      entry.positionUpdateCount = entry.mesh.primitivePositionUpdateCount;
      this.DK(entry.engine, entry.mesh, entry.group, entry.entityInfo, entry.deform);
    }
  }
  /**
   * Writes the group table entry and the per-instance records of a group.
   * The records of a deformed group point to the deformed vertices (instance ids w) and bounding box of each instance.
   */
  DK(engine, mesh, group, entityInfo, deform) {
    var _a, _b, _c, _d, _e;
    const groups = this.mK;
    const g = group.index * 4;
    groups[g] = group.instanceRange.offset;
    groups[g + 1] = group.instanceCount;
    groups[g + 2] = group.viewIndex;
    groups[g + 3] = group.chunkRange.offset;
    this.aK.add(group.index, group.index + 1);
    const chunks = this.$J;
    for (let k = 0; k < group.chunkCount; k++) {
      chunks[(group.chunkRange.offset + k) * 2] = group.index;
      chunks[(group.chunkRange.offset + k) * 2 + 1] = k * GpuCullingChunkSize;
    }
    this.cK.add(group.chunkRange.offset, group.chunkRange.offset + group.chunkCount);
    const countPerBufferView = (_a = Component.getComponentCountPerBufferView(engine).get(SceneGraphComponent)) != null ? _a : 1;
    const worldMatrixOffsets = Component.getLocationOffsetOfMemberOfComponent(
      engine,
      SceneGraphComponent,
      "worldMatrix"
    );
    const isVisibleOffsets = Component.getLocationOffsetOfMemberOfComponent(engine, SceneGraphComponent, "isVisible");
    const isBillboardOffsets = Component.getLocationOffsetOfMemberOfComponent(
      engine,
      SceneGraphComponent,
      "isBillboard"
    );
    const aabb = mesh.AABB;
    const isAabbValid = !aabb.isVanilla();
    const minPoint = aabb.minPoint._v;
    const maxPoint = aabb.maxPoint._v;
    const cx = (minPoint[0] + maxPoint[0]) * 0.5;
    const cy = (minPoint[1] + maxPoint[1]) * 0.5;
    const cz = (minPoint[2] + maxPoint[2]) * 0.5;
    const ex = (maxPoint[0] - minPoint[0]) * 0.5;
    const ey = (maxPoint[1] - minPoint[1]) * 0.5;
    const ez = (maxPoint[2] - minPoint[2]) * 0.5;
    const u32 = this.rK;
    const f32 = this.wK;
    const entities = mesh.meshEntitiesInner;
    const deformer = this.RJ;
    for (let i = 0; i < group.instanceCount; i++) {
      const r = (group.instanceRange.offset + i) * RecordWordSize;
      const sid = entityInfo[4 * i];
      const bufferViewIndex = Math.floor(sid / countPerBufferView);
      const indexInBufferView = sid % countPerBufferView;
      u32[r] = sid;
      u32[r + 1] = entityInfo[4 * i + 1];
      u32[r + 2] = entityInfo[4 * i + 2];
      u32[r + 3] = deform !== void 0 ? deformer.getInstanceDeformedBase(deform, i) + 1 : entityInfo[4 * i + 3];
      f32[r + 4] = cx;
      f32[r + 5] = cy;
      f32[r + 6] = cz;
      u32[r + 7] = ((_b = worldMatrixOffsets[bufferViewIndex]) != null ? _b : 0) + 4 * indexInBufferView;
      f32[r + 8] = ex;
      f32[r + 9] = ey;
      f32[r + 10] = ez;
      u32[r + 11] = ((_c = isVisibleOffsets[bufferViewIndex]) != null ? _c : 0) * 4 + indexInBufferView;
      u32[r + 12] = ((_d = isBillboardOffsets[bufferViewIndex]) != null ? _d : 0) * 4 + indexInBufferView;
      const isBackgroundAsset = ((_e = entities[i]) == null ? void 0 : _e.getTagValue("type")) === "background-assets";
      if (deform !== void 0) {
        u32[r + 13] = FlagDeformed | (isBackgroundAsset ? FlagAlwaysVisible : 0);
        u32[r + 14] = deformer.getInstanceBoundsSlot(deform, i);
      } else {
        u32[r + 13] = !isAabbValid || isBackgroundAsset ? FlagAlwaysVisible : 0;
        u32[r + 14] = 0;
      }
      u32[r + 15] = 0;
    }
    this.oK.add(group.instanceRange.offset, group.instanceRange.offset + group.instanceCount);
  }
  GK(engine, cameraSID) {
    if (cameraSID < 0) {
      return -1;
    }
    const camera = engine.componentRepository.getComponent(CameraComponent, cameraSID);
    if (camera == null) {
      return -1;
    }
    let viewIndex = this.zK.get(camera);
    if (viewIndex === void 0) {
      viewIndex = this.uK.length;
      this.uK.push({ camera });
      this.zK.set(camera, viewIndex);
    }
    return viewIndex;
  }
  /**
   * Computes the frusta of the views from their cameras and uploads them when they changed.
   * @returns True when a view changed
   */
  HK() {
    var _a;
    const views = this.uK;
    const viewCount = views.length;
    if (viewCount === 0) {
      return false;
    }
    let resized = false;
    if (this.TJ == null || this.VJ < viewCount) {
      (_a = this.TJ) == null ? void 0 : _a.destroy();
      this.VJ = Math.max(8, this.VJ * 2, viewCount);
      this.TJ = this.MI.createBuffer({
        label: "GpuCulling.views",
        size: this.VJ * ViewByteSize,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
      });
      this.xK = new Float32Array(this.VJ * ViewWordSize);
      this.yK = new Float32Array(this.VJ * ViewWordSize);
      this.fK.cull.bindGroup = void 0;
      resized = true;
    }
    const data = this.xK;
    for (let v = 0; v < viewCount; v++) {
      const camera = views[v].camera;
      const base = v * ViewWordSize;
      if (!camera._isAlive) {
        data[base] = 0;
        continue;
      }
      camera.updateFrustum();
      const frustum = camera.frustum;
      data[base] = 1;
      data[base + 1] = 0;
      data[base + 2] = 0;
      data[base + 3] = 0;
      for (let i = 0; i < 6; i++) {
        const plane = frustum.getPlane(i)._v;
        const p = base + 4 + i * 4;
        data[p] = plane[0];
        data[p + 1] = plane[1];
        data[p + 2] = plane[2];
        data[p + 3] = plane[3];
      }
      const corners = frustum.corners;
      for (let i = 0; i < 8; i++) {
        const corner = corners[i]._v;
        const p = base + 28 + i * 4;
        data[p] = corner[0];
        data[p + 1] = corner[1];
        data[p + 2] = corner[2];
        data[p + 3] = 1;
      }
    }
    const usedLength = viewCount * ViewWordSize;
    const uploaded = this.yK;
    let changed = resized;
    if (!changed) {
      for (let i = 0; i < usedLength; i++) {
        if (data[i] !== uploaded[i]) {
          changed = true;
          break;
        }
      }
    }
    if (changed) {
      this.MI.queue.writeBuffer(this.TJ, 0, data, 0, usedLength);
      uploaded.set(data.subarray(0, usedLength));
    }
    return changed;
  }
};
export {
  GpuCullingArgsByteSize,
  WebGpuGpuCulling
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdwdS9ncHVEcml2ZW4vV2ViR3B1R3B1Q3VsbGluZy50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHsgQ2FtZXJhQ29tcG9uZW50IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL0NhbWVyYS9DYW1lcmFDb21wb25lbnQnO1xuaW1wb3J0IHsgU2NlbmVHcmFwaENvbXBvbmVudCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9TY2VuZUdyYXBoL1NjZW5lR3JhcGhDb21wb25lbnQnO1xuaW1wb3J0IHsgQ29tcG9uZW50IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb3JlL0NvbXBvbmVudCc7XG5pbXBvcnQgeyBNZXNoIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9nZW9tZXRyeS9NZXNoJztcbmltcG9ydCB0eXBlIHsgUHJpbWl0aXZlIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9nZW9tZXRyeS9QcmltaXRpdmUnO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVHcHVUaW1lciB9IGZyb20gJy4uL2ZyYW1lL1dlYkdwdUdwdVRpbWVyJztcbmltcG9ydCB7IERpcnR5U3BhbiB9IGZyb20gJy4uL3Jlc291cmNlcy9EaXJ0eVNwYW4nO1xuaW1wb3J0IHtcbiAgdHlwZSBHcHVDdWxsaW5nQ2FwYWNpdGllcyxcbiAgR3B1Q3VsbGluZ0NodW5rU2l6ZSxcbiAgdHlwZSBHcHVDdWxsaW5nR3JvdXAsXG4gIEdwdUN1bGxpbmdSZWdpc3RyeSxcbn0gZnJvbSAnLi9HcHVDdWxsaW5nUmVnaXN0cnknO1xuaW1wb3J0IHR5cGUgeyBHcHVEZWZvcm1FbnRyeSB9IGZyb20gJy4vR3B1RGVmb3JtUmVnaXN0cnknO1xuaW1wb3J0IHsgY3VsbENodW5rc1dnc2wsIGZpbmFsaXplV2dzbCwgcHJlZml4R3JvdXBzV2dzbCwgc2NhdHRlcldnc2wgfSBmcm9tICcuL1dlYkdwdUdwdUN1bGxpbmdTaGFkZXJzJztcbmltcG9ydCB7IHR5cGUgR3B1RGVmb3JtTW9ycGhCdWZmZXJzLCBXZWJHcHVWZXJ0ZXhEZWZvcm1lciB9IGZyb20gJy4vV2ViR3B1VmVydGV4RGVmb3JtZXInO1xuXG5jb25zdCBXb3JrZ3JvdXBTaXplID0gNjQ7XG5jb25zdCBNYXhXb3JrZ3JvdXBzUGVyRGltZW5zaW9uID0gNjU1MzU7XG4vKiogVGhlIGJ5dGUgc2l6ZSBvZiBhIEN1bGxSZWNvcmQuICovXG5jb25zdCBSZWNvcmRCeXRlU2l6ZSA9IDY0O1xuY29uc3QgUmVjb3JkV29yZFNpemUgPSBSZWNvcmRCeXRlU2l6ZSAvIDQ7XG4vKiogVGhlIGJ5dGUgc2l6ZSBvZiBhIEN1bGxHcm91cC4gKi9cbmNvbnN0IEdyb3VwQnl0ZVNpemUgPSAxNjtcbi8qKiBUaGUgYnl0ZSBzaXplIG9mIGEgQ3VsbFZpZXcgKDEgaGVhZGVyICsgNiBwbGFuZXMgKyA4IGNvcm5lcnMpLiAqL1xuY29uc3QgVmlld1dvcmRTaXplID0gMTUgKiA0O1xuY29uc3QgVmlld0J5dGVTaXplID0gVmlld1dvcmRTaXplICogNDtcbi8qKiBUaGUgYnl0ZSBzaXplIG9mIHRoZSBpbmRpcmVjdCBhcmd1bWVudHMgb2YgYSBkcmF3IChkcmF3SW5kZXhlZEluZGlyZWN0IHVzZXMgNSB1MzIsIGRyYXdJbmRpcmVjdCA0IHUzMikuICovXG5leHBvcnQgY29uc3QgR3B1Q3VsbGluZ0FyZ3NCeXRlU2l6ZSA9IDIwO1xuY29uc3QgQXJnc1dvcmRTaXplID0gR3B1Q3VsbGluZ0FyZ3NCeXRlU2l6ZSAvIDQ7XG4vKiogVGhlIGJ5dGUgc2l6ZSBvZiBhIHZpc2libGUgaW5zdGFuY2UgKHRoZSBpbnN0YW5jZSB2YXJpYXRpb24gZGF0YSwgdWludDMyeDQpLiAqL1xuY29uc3QgSW5zdGFuY2VCeXRlU2l6ZSA9IDE2O1xuY29uc3QgUGFyYW1zQnl0ZVNpemUgPSAxNjtcbmNvbnN0IEludmFsaWRHcm91cCA9IDB4ZmZmZmZmZmY7XG5jb25zdCBGbGFnQWx3YXlzVmlzaWJsZSA9IDE7XG5jb25zdCBGbGFnRGVmb3JtZWQgPSAyO1xuXG4vKiogVGhlIGJ5dGUgc2l6ZSBvZiBhIGNodW5rIHRhYmxlIGVudHJ5IChncm91cCBpbmRleCwgZmlyc3QgaW5zdGFuY2UgaW4gdGhlIGdyb3VwKS4gKi9cbmNvbnN0IENodW5rQnl0ZVNpemUgPSA4O1xuXG5jb25zdCBJbml0aWFsQ2FwYWNpdGllczogR3B1Q3VsbGluZ0NhcGFjaXRpZXMgPSB7IGluc3RhbmNlczogODE5MiwgZ3JvdXBzOiAyMDQ4LCBkcmF3czogNDA5NiwgY2h1bmtzOiA0MDk2IH07XG5cbi8qKiBBbiBpbmRpcmVjdCBkcmF3IHJlZ2lzdGVyZWQgZm9yIEdQVSBjdWxsaW5nLiAqL1xuZXhwb3J0IGludGVyZmFjZSBHcHVDdWxsZWREcmF3IHtcbiAgLyoqIFRoZSByYW5nZSBvZiB0aGUgdmlzaWJsZSBpbnN0YW5jZSBidWZmZXIgdG8gYmluZCBhcyB0aGUgaW5zdGFuY2UgdmVydGV4IGJ1ZmZlciAoc2xvdCAwKS4gKi9cbiAgcmVhZG9ubHkgaW5zdGFuY2VWZXJ0ZXhCdWZmZXI6IHsgYnVmZmVyOiBHUFVCdWZmZXI7IG9mZnNldDogbnVtYmVyOyBzaXplOiBudW1iZXIgfTtcbiAgLyoqIFRoZSBpbmRpcmVjdCBidWZmZXIgb2YgdGhlIGRyYXcuICovXG4gIHJlYWRvbmx5IGluZGlyZWN0QnVmZmVyOiBHUFVCdWZmZXI7XG4gIC8qKiBUaGUgYnl0ZSBvZmZzZXQgb2YgdGhlIGRyYXcncyBhcmd1bWVudHMgaW4gYGluZGlyZWN0QnVmZmVyYC4gKi9cbiAgcmVhZG9ubHkgaW5kaXJlY3RPZmZzZXQ6IG51bWJlcjtcbiAgLyoqXG4gICAqIEZvciBhIG1lc2ggZGVmb3JtZWQgYnkgdGhlIGNvbXB1dGUgc2hhZGVyIChXZWJHcHVWZXJ0ZXhEZWZvcm1lcik6IHRoZSBpbmRleCBvZiB0aGUgZmlyc3QgZGVmb3JtZWQgdmVydGV4IG9mIHRoZVxuICAgKiBwcmltaXRpdmUgYW1vbmcgdGhlIGRlZm9ybWVkIHZlcnRpY2VzIG9mIGFuIGluc3RhbmNlIChgVW5pZm9ybURyYXdQYXJhbWV0ZXJzLmRlZm9ybWVkVmVydGV4T2Zmc2V0YCkuXG4gICAqL1xuICByZWFkb25seSBkZWZvcm1lZFZlcnRleE9mZnNldD86IG51bWJlcjtcbn1cblxuLyoqIEEgY29tcHV0ZSBwaXBlbGluZSBvZiB0aGUgY3VsbGluZyBhbmQgaXRzIGJpbmQgZ3JvdXAuICovXG50eXBlIENvbXB1dGVTdGFnZSA9IHtcbiAgbGF5b3V0OiBHUFVCaW5kR3JvdXBMYXlvdXQ7XG4gIHBpcGVsaW5lOiBHUFVDb21wdXRlUGlwZWxpbmU7XG4gIGJpbmRHcm91cD86IEdQVUJpbmRHcm91cDtcbn07XG5cbi8qKiBUaGUgdmlldyAoY2FtZXJhKSBhIGdyb3VwIGlzIGN1bGxlZCB3aXRoLiAqL1xudHlwZSBDdWxsVmlldyA9IHtcbiAgY2FtZXJhOiBDYW1lcmFDb21wb25lbnQ7XG59O1xuXG4vKipcbiAqIEdQVS1kcml2ZW4gZnJ1c3R1bSBjdWxsaW5nIG9mIHRoZSBpbnN0YW5jZXMgZm9yIFdlYkdQVSwgd2l0aCBpbmRpcmVjdCBkcmF3cyByZWNvcmRlZCBpbiByZW5kZXIgYnVuZGxlcy5cbiAqXG4gKiBUaGlzIGZvbGxvd3MgdGhlIFwib2JqZWN0IGN1bGxpbmdcIiBwYXR0ZXJuIG9mIHRoZSByZW5kZXIgYnVuZGxlIGJlc3QgcHJhY3RpY2VzICh0b2ppLmRldik6IHRoZSBidW5kbGVzIHJlY29yZCBvbmVcbiAqIGluZGlyZWN0IGRyYXcgcGVyIHByaW1pdGl2ZSB3aXRoIGZpeGVkIGJpbmRpbmdzLCBhbmQgb25lIGNvbXB1dGUgcGFzcyBwZXIgZnJhbWUgZGVjaWRlcyBob3cgbWFueSBpbnN0YW5jZXMgZWFjaFxuICogZHJhdyByZW5kZXJzLiBUaGUgYnVuZGxlcyB0aGVyZWZvcmUgZG8gbm90IGNoYW5nZSB3aGVuIHRoZSBjYW1lcmEgbW92ZXMgb3IgdGhlIHZpc2libGUgc2V0IGNoYW5nZXMuXG4gKlxuICogLSBXaGlsZSBhIGJ1bmRsZSBpcyByZWNvcmRlZCwgYHJlZ2lzdGVyRHJhd2AgYWxsb2NhdGVzIGEgY3VsbCBncm91cCBwZXIgbWVzaCBhbmQgdmlldywgd3JpdGVzIHRoZSBwZXItaW5zdGFuY2VcbiAqICAgcmVjb3JkcyAoaW5zdGFuY2UgZGF0YSwgbG9jYWwgQUFCQiBhbmQgdGhlIHN0b3JhZ2UgaW5kaWNlcyBvZiB0aGUgdHJhbnNmb3JtKSBhbmQgYW4gaW5kaXJlY3QgZHJhdyBzbG90LlxuICogICBUaGUgZHJhdyBiaW5kcyB0aGUgZ3JvdXAncyByYW5nZSBvZiB0aGUgdmlzaWJsZSBpbnN0YW5jZSBidWZmZXIgYXMgdGhlIGluc3RhbmNlIHZlcnRleCBidWZmZXIsIHdoaWNoIGhhcyB0aGVcbiAqICAgc2FtZSBsYXlvdXQgYXMgdGhlIG1lc2gncyB2YXJpYXRpb24gVkJPLCBzbyB0aGUgdmVydGV4IHNoYWRlcnMgZG8gbm90IGNoYW5nZS5cbiAqIC0gYGVuY29kZWAgKGZyb20gZmx1c2gpIHVwbG9hZHMgdGhlIGNoYW5nZWQgdGFibGVzIGFuZCB0aGUgdmlldyBmcnVzdGEgYW5kIHJlY29yZHMgdGhlIGNvbXB1dGUgcGFzcywgd2hlbiBhbnl0aGluZ1xuICogICBjaGFuZ2VkIHNpbmNlIHRoZSBsYXN0IG9uZS4gVGhlIGNvbW1hbmQgYnVmZmVyIGlzIHN1Ym1pdHRlZCBiZWZvcmUgdGhlIGZyYW1lJ3MgcmVuZGVyIGNvbW1hbmRzLlxuICogLSBgYWZ0ZXJTdWJtaXRgIHJlbGVhc2VzIHRoZSBhbGxvY2F0aW9ucyBvZiB0aGUgYnVuZGxlcyB0aGF0IHdlcmUgZHJvcHBlZCwgYW5kIGdyb3dzIHRoZSBidWZmZXJzIHdoZW4gYW5cbiAqICAgYWxsb2NhdGlvbiBmYWlsZWQgKHRoZSBmYWlsZWQgZHJhd3Mgd2VyZSBkcmF3biB3aXRob3V0IGN1bGxpbmcpLiBHcm93aW5nIHJlcGxhY2VzIHRoZSBidWZmZXJzIGJvdW5kIGluIHRoZVxuICogICBidW5kbGVzLCBzbyB0aGUgY2FsbGVyIG11c3QgY2xlYXIgdGhlIGJ1bmRsZSBjYWNoZSB0aGVuLlxuICovXG5leHBvcnQgY2xhc3MgV2ViR3B1R3B1Q3VsbGluZyB7XG4gIHByaXZhdGUgX19kZXZpY2U6IEdQVURldmljZTtcbiAgcHJpdmF0ZSBfX3JlZ2lzdHJ5OiBHcHVDdWxsaW5nUmVnaXN0cnk7XG4gIHByaXZhdGUgX19wYXNzZXM6IHtcbiAgICBjdWxsOiBDb21wdXRlU3RhZ2U7XG4gICAgcHJlZml4OiBDb21wdXRlU3RhZ2U7XG4gICAgc2NhdHRlcjogQ29tcHV0ZVN0YWdlO1xuICAgIGZpbmFsaXplOiBDb21wdXRlU3RhZ2U7XG4gIH07XG4gIC8qKiBUaGUgc3RvcmFnZSBidWZmZXIgb2YgdGhlIEdQVSBpbnN0YW5jZSBkYXRhIGJvdW5kIGluIHRoZSBjdWxsIGJpbmQgZ3JvdXAuICovXG4gIHByaXZhdGUgX19jdWxsQmluZEdyb3VwU3RvcmFnZUJ1ZmZlcj86IEdQVUJ1ZmZlcjtcbiAgLyoqIFRoZSBkZWZvcm1lZCBib3VuZGluZyBib3ggYnVmZmVyIGJvdW5kIGluIHRoZSBjdWxsIGJpbmQgZ3JvdXAuICovXG4gIHByaXZhdGUgX19jdWxsQmluZEdyb3VwQm91bmRzQnVmZmVyPzogR1BVQnVmZmVyO1xuICAvKiogVGhlIHZlcnRleCBkZWZvcm1hdGlvbiAoc2tpbm5pbmcsIGJsZW5kIHNoYXBlcykgb2YgdGhlIGRlZm9ybWVkIG1lc2hlcyAoQ29uZmlnLmlzQ29tcHV0ZVNraW5uaW5nRW5hYmxlZCkuICovXG4gIHByaXZhdGUgX19kZWZvcm1lcjogV2ViR3B1VmVydGV4RGVmb3JtZXI7XG5cbiAgcHJpdmF0ZSBfX3BhcmFtc0J1ZmZlcjogR1BVQnVmZmVyO1xuICBwcml2YXRlIF9fcGFyYW1zQXJyYXkgPSBuZXcgVWludDMyQXJyYXkoUGFyYW1zQnl0ZVNpemUgLyA0KTtcbiAgcHJpdmF0ZSBfX3JlY29yZHNCdWZmZXIhOiBHUFVCdWZmZXI7XG4gIHByaXZhdGUgX19ncm91cHNCdWZmZXIhOiBHUFVCdWZmZXI7XG4gIHByaXZhdGUgX192aXNpYmxlSWRzQnVmZmVyITogR1BVQnVmZmVyO1xuICBwcml2YXRlIF9fdmlzaWJsZUNvdW50c0J1ZmZlciE6IEdQVUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX2RyYXdHcm91cHNCdWZmZXIhOiBHUFVCdWZmZXI7XG4gIHByaXZhdGUgX19hcmdzQnVmZmVyITogR1BVQnVmZmVyO1xuICBwcml2YXRlIF9fY2h1bmtzQnVmZmVyITogR1BVQnVmZmVyO1xuICBwcml2YXRlIF9fY2h1bmtDb3VudHNCdWZmZXIhOiBHUFVCdWZmZXI7XG4gIHByaXZhdGUgX19jaHVua09mZnNldHNCdWZmZXIhOiBHUFVCdWZmZXI7XG4gIHByaXZhdGUgX19zY3JhdGNoSWRzQnVmZmVyITogR1BVQnVmZmVyO1xuICBwcml2YXRlIF9fdmlld3NCdWZmZXI/OiBHUFVCdWZmZXI7XG4gIHByaXZhdGUgX192aWV3c0NhcGFjaXR5ID0gMDtcblxuICBwcml2YXRlIF9fcmVjb3Jkc0FycmF5QnVmZmVyITogQXJyYXlCdWZmZXI7XG4gIHByaXZhdGUgX19yZWNvcmRzVTMyITogVWludDMyQXJyYXk7XG4gIHByaXZhdGUgX19yZWNvcmRzRjMyITogRmxvYXQzMkFycmF5O1xuICBwcml2YXRlIF9fZ3JvdXBzVTMyITogVWludDMyQXJyYXk7XG4gIHByaXZhdGUgX19kcmF3R3JvdXBzVTMyITogVWludDMyQXJyYXk7XG4gIHByaXZhdGUgX19hcmdzVTMyITogVWludDMyQXJyYXk7XG4gIHByaXZhdGUgX19jaHVua3NVMzIhOiBVaW50MzJBcnJheTtcbiAgcHJpdmF0ZSBfX3ZpZXdzRjMyID0gbmV3IEZsb2F0MzJBcnJheSgwKTtcbiAgcHJpdmF0ZSBfX3VwbG9hZGVkVmlld3NGMzIgPSBuZXcgRmxvYXQzMkFycmF5KDApO1xuXG4gIHByaXZhdGUgX19yZWNvcmRzRGlydHkgPSBuZXcgRGlydHlTcGFuKCk7XG4gIHByaXZhdGUgX19ncm91cHNEaXJ0eSA9IG5ldyBEaXJ0eVNwYW4oKTtcbiAgcHJpdmF0ZSBfX2RyYXdHcm91cHNEaXJ0eSA9IG5ldyBEaXJ0eVNwYW4oKTtcbiAgcHJpdmF0ZSBfX2FyZ3NEaXJ0eSA9IG5ldyBEaXJ0eVNwYW4oKTtcbiAgcHJpdmF0ZSBfX2NodW5rc0RpcnR5ID0gbmV3IERpcnR5U3BhbigpO1xuXG4gIC8qKlxuICAgKiBUaGUgbGl2ZSBncm91cCBvZiBlYWNoIGdyb3VwIHNsb3QsIHdpdGggdGhlIHZlcnRleCBidWZmZXIgcmFuZ2Ugb2YgaXRzIHZpc2libGUgaW5zdGFuY2VzIGFuZCB0aGUgc291cmNlIG9mIGl0c1xuICAgKiByZWNvcmRzLiBgcG9zaXRpb25VcGRhdGVDb3VudGAgaXMgdGhlIG1lc2gncyBgcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVDb3VudGAgdGhlIGxvY2FsIEFBQkIgd2FzIHdyaXR0ZW4gZm9yLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2dyb3VwVmVydGV4UmFuZ2VzOiAoXG4gICAgfCB7XG4gICAgICAgIGdyb3VwOiBHcHVDdWxsaW5nR3JvdXA7XG4gICAgICAgIHJhbmdlOiBHcHVDdWxsZWREcmF3WydpbnN0YW5jZVZlcnRleEJ1ZmZlciddO1xuICAgICAgICBlbmdpbmU6IEVuZ2luZTtcbiAgICAgICAgbWVzaDogTWVzaDtcbiAgICAgICAgZW50aXR5SW5mbzogVWludDMyQXJyYXk7XG4gICAgICAgIHBvc2l0aW9uVXBkYXRlQ291bnQ6IG51bWJlcjtcbiAgICAgICAgLyoqIFRoZSBkZWZvcm1hdGlvbiBvZiB0aGUgaW5zdGFuY2VzLCBmb3IgYSBkZWZvcm1lZCBtZXNoLiAqL1xuICAgICAgICBkZWZvcm06IEdwdURlZm9ybUVudHJ5IHwgdW5kZWZpbmVkO1xuICAgICAgICAvKiogV2hldGhlciB0aGUgbWVzaCBuZWVkcyBhIGRlZm9ybWF0aW9uIHRoYXQgY291bGQgbm90IGJlIGFsbG9jYXRlZCAoaXRzIGRyYXdzIGFyZSBub3QgY3VsbGVkKS4gKi9cbiAgICAgICAgaXNEZWZvcm1GYWlsZWQ6IGJvb2xlYW47XG4gICAgICB9XG4gICAgfCB1bmRlZmluZWRcbiAgKVtdID0gW107XG4gIHByaXZhdGUgX192aWV3czogQ3VsbFZpZXdbXSA9IFtdO1xuICBwcml2YXRlIF9fdmlld0luZGV4T2ZDYW1lcmEgPSBuZXcgTWFwPENhbWVyYUNvbXBvbmVudCwgbnVtYmVyPigpO1xuXG4gIHByaXZhdGUgX19pbnB1dHNEaXJ0eSA9IHRydWU7XG4gIC8qKiBgTWVzaC5fcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVWZXJzaW9uYCB3aGVuIHRoZSByZWNvcmRzIHdlcmUgbGFzdCByZXZhbGlkYXRlZC4gKi9cbiAgcHJpdmF0ZSBfX2xhc3RQb3NpdGlvblVwZGF0ZVZlcnNpb24gPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RFbmNvZGVkUmVnaXN0cnlWZXJzaW9uID0gLTE7XG5cbiAgY29uc3RydWN0b3IoZGV2aWNlOiBHUFVEZXZpY2UpIHtcbiAgICB0aGlzLl9fZGV2aWNlID0gZGV2aWNlO1xuICAgIHRoaXMuX19yZWdpc3RyeSA9IG5ldyBHcHVDdWxsaW5nUmVnaXN0cnkoSW5pdGlhbENhcGFjaXRpZXMpO1xuICAgIC8vIENyZWF0ZWQgdXAgZnJvbnQsIHNvIHRoYXQgdGhlIGRlZm9ybWVkIHZlcnRleCBidWZmZXIgZXhpc3RzIGJlZm9yZSB0aGUgZmlyc3QgZHJhdyBiaW5kcyBncm91cCAwLlxuICAgIHRoaXMuX19kZWZvcm1lciA9IG5ldyBXZWJHcHVWZXJ0ZXhEZWZvcm1lcihkZXZpY2UpO1xuICAgIGNvbnN0IGNyZWF0ZVN0YWdlID0gKGxhYmVsOiBzdHJpbmcsIGNvZGU6IHN0cmluZywgZW50cnlQb2ludDogc3RyaW5nLCB0eXBlczogR1BVQnVmZmVyQmluZGluZ1R5cGVbXSkgPT4ge1xuICAgICAgY29uc3QgbGF5b3V0ID0gZGV2aWNlLmNyZWF0ZUJpbmRHcm91cExheW91dCh7XG4gICAgICAgIGxhYmVsOiBgR3B1Q3VsbGluZy4ke2xhYmVsfWAsXG4gICAgICAgIGVudHJpZXM6IHR5cGVzLm1hcCgodHlwZSwgYmluZGluZykgPT4gKHsgYmluZGluZywgdmlzaWJpbGl0eTogR1BVU2hhZGVyU3RhZ2UuQ09NUFVURSwgYnVmZmVyOiB7IHR5cGUgfSB9KSksXG4gICAgICB9KTtcbiAgICAgIGNvbnN0IHBpcGVsaW5lID0gZGV2aWNlLmNyZWF0ZUNvbXB1dGVQaXBlbGluZSh7XG4gICAgICAgIGxhYmVsOiBgR3B1Q3VsbGluZy4ke2xhYmVsfWAsXG4gICAgICAgIGxheW91dDogZGV2aWNlLmNyZWF0ZVBpcGVsaW5lTGF5b3V0KHsgYmluZEdyb3VwTGF5b3V0czogW2xheW91dF0gfSksXG4gICAgICAgIGNvbXB1dGU6IHsgbW9kdWxlOiBkZXZpY2UuY3JlYXRlU2hhZGVyTW9kdWxlKHsgbGFiZWw6IGBHcHVDdWxsaW5nLiR7bGFiZWx9YCwgY29kZSB9KSwgZW50cnlQb2ludCB9LFxuICAgICAgfSk7XG4gICAgICByZXR1cm4geyBsYXlvdXQsIHBpcGVsaW5lIH0gYXMgQ29tcHV0ZVN0YWdlO1xuICAgIH07XG4gICAgY29uc3QgciA9ICdyZWFkLW9ubHktc3RvcmFnZSc7XG4gICAgY29uc3QgdyA9ICdzdG9yYWdlJztcbiAgICBjb25zdCB1ID0gJ3VuaWZvcm0nO1xuICAgIHRoaXMuX19wYXNzZXMgPSB7XG4gICAgICBjdWxsOiBjcmVhdGVTdGFnZSgnY3VsbENodW5rcycsIGN1bGxDaHVua3NXZ3NsLCAnY3VsbENodW5rcycsIFtyLCB1LCByLCByLCByLCByLCB3LCB3LCByXSksXG4gICAgICBwcmVmaXg6IGNyZWF0ZVN0YWdlKCdwcmVmaXhHcm91cHMnLCBwcmVmaXhHcm91cHNXZ3NsLCAncHJlZml4R3JvdXBzJywgW3UsIHIsIHIsIHcsIHddKSxcbiAgICAgIHNjYXR0ZXI6IGNyZWF0ZVN0YWdlKCdzY2F0dGVyJywgc2NhdHRlcldnc2wsICdzY2F0dGVyJywgW3UsIHIsIHIsIHIsIHIsIHIsIHddKSxcbiAgICAgIGZpbmFsaXplOiBjcmVhdGVTdGFnZSgnZmluYWxpemUnLCBmaW5hbGl6ZVdnc2wsICdmaW5hbGl6ZScsIFt1LCByLCByLCB3XSksXG4gICAgfTtcbiAgICB0aGlzLl9fcGFyYW1zQnVmZmVyID0gZGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICBsYWJlbDogJ0dwdUN1bGxpbmcucGFyYW1zJyxcbiAgICAgIHNpemU6IFBhcmFtc0J5dGVTaXplLFxuICAgICAgdXNhZ2U6IEdQVUJ1ZmZlclVzYWdlLlVOSUZPUk0gfCBHUFVCdWZmZXJVc2FnZS5DT1BZX0RTVCxcbiAgICB9KTtcbiAgICB0aGlzLl9fY3JlYXRlVGFibGVzKEluaXRpYWxDYXBhY2l0aWVzKTtcbiAgfVxuXG4gIC8qKiBUaGUgYm9va2tlZXBpbmcgb2YgdGhlIGFsbG9jYXRpb25zIChleHBvc2VkIGZvciB0ZXN0cyBhbmQgc3RhdGlzdGljcykuICovXG4gIGdldCByZWdpc3RyeSgpOiBHcHVDdWxsaW5nUmVnaXN0cnkge1xuICAgIHJldHVybiB0aGlzLl9fcmVnaXN0cnk7XG4gIH1cblxuICAvKiogVGhlIHZlcnRleCBkZWZvcm1hdGlvbiBvZiB0aGUgZGVmb3JtZWQgbWVzaGVzIChleHBvc2VkIGZvciB0ZXN0cyBhbmQgc3RhdGlzdGljcykuICovXG4gIGdldCBkZWZvcm1lcigpOiBXZWJHcHVWZXJ0ZXhEZWZvcm1lciB7XG4gICAgcmV0dXJuIHRoaXMuX19kZWZvcm1lcjtcbiAgfVxuXG4gIC8qKiBUaGUgZGVmb3JtZWQgdmVydGljZXMsIGJvdW5kIGF0IGdyb3VwIDAsIGJpbmRpbmcgNCBvZiB0aGUgZHJhd3MgKHNlZSBwcm9jZXNzR2VvbWV0cnkpLiAqL1xuICBnZXQgZGVmb3JtZWRWZXJ0aWNlc0J1ZmZlcigpOiBHUFVCdWZmZXIge1xuICAgIHJldHVybiB0aGlzLl9fZGVmb3JtZXIuZGVmb3JtZWRWZXJ0aWNlc0J1ZmZlcjtcbiAgfVxuXG4gIC8qKiBTdGFydHMgYSByZW5kZXIgYnVuZGxlIHJlY29yZGluZy4gU2VlIEdwdUN1bGxpbmdSZWdpc3RyeS5iZWdpblJlY29yZGluZy4gKi9cbiAgYmVnaW5SZWNvcmRpbmcoKSB7XG4gICAgdGhpcy5fX3JlZ2lzdHJ5LmJlZ2luUmVjb3JkaW5nKCk7XG4gIH1cblxuICAvKiogV2hldGhlciBhIHJlbmRlciBidW5kbGUgcmVjb3JkaW5nIGlzIGluIHByb2dyZXNzLiAqL1xuICBnZXQgaXNSZWNvcmRpbmcoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19yZWdpc3RyeS5pc1JlY29yZGluZztcbiAgfVxuXG4gIC8qKiBGaW5pc2hlcyBhIHJlbmRlciBidW5kbGUgcmVjb3JkaW5nLiBTZWUgR3B1Q3VsbGluZ1JlZ2lzdHJ5LmZpbmlzaFJlY29yZGluZy4gKi9cbiAgZmluaXNoUmVjb3JkaW5nKGJ1bmRsZUtleTogc3RyaW5nIHwgdW5kZWZpbmVkKSB7XG4gICAgdGhpcy5fX3JlZ2lzdHJ5LmZpbmlzaFJlY29yZGluZyhidW5kbGVLZXkpO1xuICB9XG5cbiAgLyoqIERyb3BzIHRoZSByZW5kZXIgYnVuZGxlIHJlY29yZGluZyBpbiBwcm9ncmVzcy4gU2VlIEdwdUN1bGxpbmdSZWdpc3RyeS5hYm9ydFJlY29yZGluZy4gKi9cbiAgYWJvcnRSZWNvcmRpbmcoKSB7XG4gICAgdGhpcy5fX3JlZ2lzdHJ5LmFib3J0UmVjb3JkaW5nKCk7XG4gIH1cblxuICAvKiogUmV0aXJlcyB0aGUgYWxsb2NhdGlvbnMgb2YgYWxsIHRoZSBjYWNoZWQgcmVuZGVyIGJ1bmRsZXMgKHRoZSBidW5kbGUgY2FjaGUgaXMgY2xlYXJlZCkuICovXG4gIHJldGlyZUFsbEJ1bmRsZXMoKSB7XG4gICAgdGhpcy5fX3JlZ2lzdHJ5LnJldGlyZUFsbEJ1bmRsZXMoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBNYXJrcyB0aGUgaW5wdXRzIG9mIHRoZSBjdWxsaW5nICh0aGUgR1BVIGluc3RhbmNlIGRhdGE6IHRyYW5zZm9ybXMsIHZpc2liaWxpdHksIGNhbWVyYXMpIGFzIGNoYW5nZWQsIHNvIHRoZVxuICAgKiBuZXh0IGBlbmNvZGVgIGRpc3BhdGNoZXMgdGhlIGN1bGxpbmcuXG4gICAqL1xuICBtYXJrSW5wdXRzRGlydHkoKSB7XG4gICAgdGhpcy5fX2lucHV0c0RpcnR5ID0gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWdpc3RlcnMgYW4gaW5kaXJlY3QgZHJhdyBvZiBhIHByaW1pdGl2ZSBvZiBgbWVzaGAgaW4gdGhlIHJlbmRlciBidW5kbGUgYmVpbmcgcmVjb3JkZWQuXG4gICAqXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lXG4gICAqIEBwYXJhbSBtZXNoIC0gVGhlIG1lc2ggZHJhd24gKGl0cyBpbnN0YW5jZXMgYXJlIGN1bGxlZClcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBwcmltaXRpdmUgZHJhd25cbiAgICogQHBhcmFtIGNhbWVyYVNJRCAtIFRoZSBjYW1lcmEgdGhlIGRyYXcgcmVuZGVycyB3aXRoOyBpdHMgZnJ1c3R1bSBpcyB1c2VkIGZvciB0aGUgY3VsbGluZ1xuICAgKiBAcGFyYW0gZWxlbWVudENvdW50IC0gVGhlIGluZGV4IGNvdW50IChpbmRleGVkIGRyYXcpIG9yIHRoZSB2ZXJ0ZXggY291bnQgb2YgdGhlIHByaW1pdGl2ZVxuICAgKiBAcmV0dXJucyBUaGUgZHJhdywgb3IgdW5kZWZpbmVkIHdoZW4gdGhlIGRyYXcgY2Fubm90IGJlIGN1bGxlZCBvbiB0aGUgR1BVIChkcmF3IGl0IHdpdGhvdXQgY3VsbGluZylcbiAgICovXG4gIHJlZ2lzdGVyRHJhdyhcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBtZXNoOiBNZXNoLFxuICAgIHByaW1pdGl2ZTogUHJpbWl0aXZlLFxuICAgIGNhbWVyYVNJRDogbnVtYmVyLFxuICAgIGVsZW1lbnRDb3VudDogbnVtYmVyXG4gICk6IEdwdUN1bGxlZERyYXcgfCB1bmRlZmluZWQge1xuICAgIGNvbnN0IHJlZ2lzdHJ5ID0gdGhpcy5fX3JlZ2lzdHJ5O1xuICAgIGlmICghcmVnaXN0cnkuaXNSZWNvcmRpbmcpIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIGNvbnN0IGVudGl0eUluZm8gPSBtZXNoLl92YXJpYXRpb25FbnRpdHlJbmZvO1xuICAgIGNvbnN0IGluc3RhbmNlQ291bnQgPSBtZXNoLm1lc2hFbnRpdGllc0lubmVyLmxlbmd0aDtcbiAgICBpZiAoZW50aXR5SW5mbyA9PT0gdW5kZWZpbmVkIHx8IGVudGl0eUluZm8ubGVuZ3RoICE9PSBpbnN0YW5jZUNvdW50ICogNCB8fCBpbnN0YW5jZUNvdW50ID09PSAwKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICBjb25zdCB2aWV3SW5kZXggPSB0aGlzLl9fZ2V0T3JDcmVhdGVWaWV3KGVuZ2luZSwgY2FtZXJhU0lEKTtcbiAgICBpZiAodmlld0luZGV4IDwgMCkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgY29uc3QgZ3JvdXAgPSByZWdpc3RyeS5nZXRPckFsbG9jYXRlR3JvdXAobWVzaCwgdmlld0luZGV4LCBpbnN0YW5jZUNvdW50KTtcbiAgICBpZiAoZ3JvdXAgPT09IHVuZGVmaW5lZCkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgbGV0IGdyb3VwRW50cnkgPSB0aGlzLl9fZ3JvdXBWZXJ0ZXhSYW5nZXNbZ3JvdXAuaW5kZXhdO1xuICAgIGlmIChncm91cEVudHJ5ID09PSB1bmRlZmluZWQgfHwgZ3JvdXBFbnRyeS5ncm91cCAhPT0gZ3JvdXApIHtcbiAgICAgIC8vIFRoZSBkZWZvcm1hdGlvbiBpcyBzaGFyZWQgYnkgdGhlIGdyb3VwcyBvZiB0aGUgbWVzaCAodmlld3MsIHJlbmRlciBidW5kbGVzKSBhbmQgcmVsZWFzZWQgd2l0aCBlYWNoIGdyb3VwLlxuICAgICAgY29uc3QgbmVlZHNEZWZvcm1hdGlvbiA9IG1lc2guX25lZWRzQ29tcHV0ZURlZm9ybWF0aW9uO1xuICAgICAgY29uc3QgZGVmb3JtID0gbmVlZHNEZWZvcm1hdGlvbiA/IHRoaXMuX19kZWZvcm1lci5hY3F1aXJlKGVuZ2luZSwgbWVzaCwgZW50aXR5SW5mbykgOiB1bmRlZmluZWQ7XG4gICAgICBncm91cEVudHJ5ID0ge1xuICAgICAgICBncm91cCxcbiAgICAgICAgcmFuZ2U6IHtcbiAgICAgICAgICBidWZmZXI6IHRoaXMuX192aXNpYmxlSWRzQnVmZmVyLFxuICAgICAgICAgIG9mZnNldDogZ3JvdXAuaW5zdGFuY2VSYW5nZS5vZmZzZXQgKiBJbnN0YW5jZUJ5dGVTaXplLFxuICAgICAgICAgIHNpemU6IGluc3RhbmNlQ291bnQgKiBJbnN0YW5jZUJ5dGVTaXplLFxuICAgICAgICB9LFxuICAgICAgICBlbmdpbmUsXG4gICAgICAgIG1lc2gsXG4gICAgICAgIGVudGl0eUluZm8sXG4gICAgICAgIHBvc2l0aW9uVXBkYXRlQ291bnQ6IG1lc2gucHJpbWl0aXZlUG9zaXRpb25VcGRhdGVDb3VudCxcbiAgICAgICAgZGVmb3JtLFxuICAgICAgICBpc0RlZm9ybUZhaWxlZDogbmVlZHNEZWZvcm1hdGlvbiAmJiBkZWZvcm0gPT09IHVuZGVmaW5lZCxcbiAgICAgIH07XG4gICAgICB0aGlzLl9fZ3JvdXBWZXJ0ZXhSYW5nZXNbZ3JvdXAuaW5kZXhdID0gZ3JvdXBFbnRyeTtcbiAgICAgIHRoaXMuX193cml0ZUdyb3VwKGVuZ2luZSwgbWVzaCwgZ3JvdXAsIGVudGl0eUluZm8sIGRlZm9ybSk7XG4gICAgfVxuICAgIGlmIChncm91cEVudHJ5LmlzRGVmb3JtRmFpbGVkKSB7XG4gICAgICAvLyBUaGUgZGVmb3JtYXRpb24gdGFibGVzIGFyZSBmdWxsOiB0aGUgZHJhdyBkZWZvcm1zIGluIHRoZSB2ZXJ0ZXggc2hhZGVyIHdpdGhvdXQgY3VsbGluZywgdW50aWwgdGhleSBncm93LlxuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgbGV0IGRlZm9ybWVkVmVydGV4T2Zmc2V0OiBudW1iZXIgfCB1bmRlZmluZWQ7XG4gICAgaWYgKGdyb3VwRW50cnkuZGVmb3JtICE9PSB1bmRlZmluZWQpIHtcbiAgICAgIGRlZm9ybWVkVmVydGV4T2Zmc2V0ID0gdGhpcy5fX2RlZm9ybWVyLmdldFByaW1pdGl2ZU9mZnNldChncm91cEVudHJ5LmRlZm9ybSwgcHJpbWl0aXZlKTtcbiAgICAgIGlmIChkZWZvcm1lZFZlcnRleE9mZnNldCA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgICB9XG4gICAgfVxuICAgIGNvbnN0IHNsb3QgPSByZWdpc3RyeS5hbGxvY2F0ZURyYXcoKTtcbiAgICBpZiAoc2xvdCA8IDApIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIGNvbnN0IGFyZ3MgPSB0aGlzLl9fYXJnc1UzMjtcbiAgICBjb25zdCBhcmdzQmFzZSA9IHNsb3QgKiBBcmdzV29yZFNpemU7XG4gICAgLy8gW2luZGV4Q291bnQgfCB2ZXJ0ZXhDb3VudCwgaW5zdGFuY2VDb3VudCAod3JpdHRlbiBieSB0aGUgY3VsbGluZyksIGZpcnN0SW5kZXggfCBmaXJzdFZlcnRleCxcbiAgICAvLyAgYmFzZVZlcnRleCB8IGZpcnN0SW5zdGFuY2UsIGZpcnN0SW5zdGFuY2VdLiBUaGUgdmVydGV4IGFuZCBpbmRleCBidWZmZXJzIGFyZSBib3VuZCB3aXRoIG9mZnNldHMsIHNvIHRoZVxuICAgIC8vIG90aGVyIGZpZWxkcyBhcmUgMCAoYSBub24temVybyBmaXJzdEluc3RhbmNlIHdvdWxkIHJlcXVpcmUgdGhlICdpbmRpcmVjdC1maXJzdC1pbnN0YW5jZScgZmVhdHVyZSkuXG4gICAgYXJnc1thcmdzQmFzZV0gPSBlbGVtZW50Q291bnQ7XG4gICAgYXJnc1thcmdzQmFzZSArIDFdID0gMDtcbiAgICBhcmdzW2FyZ3NCYXNlICsgMl0gPSAwO1xuICAgIGFyZ3NbYXJnc0Jhc2UgKyAzXSA9IDA7XG4gICAgYXJnc1thcmdzQmFzZSArIDRdID0gMDtcbiAgICB0aGlzLl9fYXJnc0RpcnR5LmFkZChzbG90LCBzbG90ICsgMSk7XG4gICAgdGhpcy5fX2RyYXdHcm91cHNVMzJbc2xvdF0gPSBncm91cC5pbmRleDtcbiAgICB0aGlzLl9fZHJhd0dyb3Vwc0RpcnR5LmFkZChzbG90LCBzbG90ICsgMSk7XG4gICAgcmV0dXJuIHtcbiAgICAgIGluc3RhbmNlVmVydGV4QnVmZmVyOiBncm91cEVudHJ5LnJhbmdlLFxuICAgICAgaW5kaXJlY3RCdWZmZXI6IHRoaXMuX19hcmdzQnVmZmVyLFxuICAgICAgaW5kaXJlY3RPZmZzZXQ6IHNsb3QgKiBHcHVDdWxsaW5nQXJnc0J5dGVTaXplLFxuICAgICAgZGVmb3JtZWRWZXJ0ZXhPZmZzZXQsXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWNvcmRzIHRoZSBjdWxsaW5nIGNvbXB1dGUgcGFzcyB3aGVuIGl0cyBpbnB1dHMgY2hhbmdlZCBzaW5jZSB0aGUgbGFzdCBvbmUuXG4gICAqIFN1Ym1pdCB0aGUgcmV0dXJuZWQgY29tbWFuZCBidWZmZXIgYmVmb3JlIHRoZSByZW5kZXIgY29tbWFuZHMgdGhhdCBleGVjdXRlIHRoZSBjdWxsZWQgZHJhd3MuXG4gICAqXG4gICAqIFRoZSB2ZXJ0ZXggZGVmb3JtYXRpb24gb2YgdGhlIGRlZm9ybWVkIG1lc2hlcyBpcyByZWNvcmRlZCBmaXJzdCBpbiB0aGUgc2FtZSBjb21tYW5kIGJ1ZmZlciwgd2hlbiBpdHMgaW5wdXRzXG4gICAqIGNoYW5nZWQgKHRoZSBHUFUgaW5zdGFuY2UgZGF0YSBob2xkcyB0aGUgYm9uZSBkYXRhKS5cbiAgICpcbiAgICogQHBhcmFtIHN0b3JhZ2VCdWZmZXIgLSBUaGUgc3RvcmFnZSBidWZmZXIgb2YgdGhlIEdQVSBpbnN0YW5jZSBkYXRhXG4gICAqIEBwYXJhbSBncHVUaW1lciAtIFdoZW4gc2V0IChhbmQgYSBmcmFtZSBpcyBiZWluZyBtZWFzdXJlZCksIG1lYXN1cmVzIHRoZSBjdWxsaW5nIGFzIHRoZSAnR3B1Q3VsbGluZycgcGFzcyBhbmRcbiAgICogICB0aGUgZGVmb3JtYXRpb24gYXMgdGhlICdHcHVTa2lubmluZycgcGFzc1xuICAgKiBAcGFyYW0gbW9ycGhCdWZmZXJzIC0gVGhlIGJ1ZmZlcnMgb2YgdGhlIG1vcnBoIHRhcmdldHMsIHJlYWQgYnkgdGhlIGRlZm9ybWF0aW9uXG4gICAqIEByZXR1cm5zIFRoZSBjb21tYW5kIGJ1ZmZlciwgb3IgdW5kZWZpbmVkIHdoZW4gbm90aGluZyBoYXMgdG8gYmUgZGlzcGF0Y2hlZFxuICAgKi9cbiAgZW5jb2RlKFxuICAgIHN0b3JhZ2VCdWZmZXI6IEdQVUJ1ZmZlciB8IHVuZGVmaW5lZCxcbiAgICBncHVUaW1lcj86IFdlYkdwdUdwdVRpbWVyLFxuICAgIG1vcnBoQnVmZmVyczogR3B1RGVmb3JtTW9ycGhCdWZmZXJzID0ge31cbiAgKTogR1BVQ29tbWFuZEJ1ZmZlciB8IHVuZGVmaW5lZCB7XG4gICAgY29uc3QgcmVnaXN0cnkgPSB0aGlzLl9fcmVnaXN0cnk7XG4gICAgY29uc3QgZ3JvdXBDb3VudCA9IHJlZ2lzdHJ5Lmdyb3VwSGlnaFdhdGVyO1xuICAgIGNvbnN0IGRyYXdDb3VudCA9IHJlZ2lzdHJ5LmRyYXdIaWdoV2F0ZXI7XG4gICAgaWYgKHN0b3JhZ2VCdWZmZXIgPT0gbnVsbCB8fCBncm91cENvdW50ID09PSAwKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICBjb25zdCB2aWV3c0NoYW5nZWQgPSB0aGlzLl9fdXBkYXRlVmlld3MoKTtcbiAgICBjb25zdCBwb3NpdGlvblVwZGF0ZVZlcnNpb24gPSBNZXNoLl9wcmltaXRpdmVQb3NpdGlvblVwZGF0ZVZlcnNpb247XG4gICAgaWYgKHBvc2l0aW9uVXBkYXRlVmVyc2lvbiAhPT0gdGhpcy5fX2xhc3RQb3NpdGlvblVwZGF0ZVZlcnNpb24pIHtcbiAgICAgIHRoaXMuX19sYXN0UG9zaXRpb25VcGRhdGVWZXJzaW9uID0gcG9zaXRpb25VcGRhdGVWZXJzaW9uO1xuICAgICAgdGhpcy5fX3JlZnJlc2hDaGFuZ2VkQm91bmRzKCk7XG4gICAgfVxuICAgIGNvbnN0IGRlZm9ybWVyID0gdGhpcy5fX2RlZm9ybWVyO1xuICAgIGRlZm9ybWVyLnJlZnJlc2goKTtcbiAgICAvLyBUaGUgZGVmb3JtYXRpb24gaW5wdXRzIGFyZSB0aGUgYm9uZSBkYXRhIGFuZCB0aGUgYmxlbmQgc2hhcGUgd2VpZ2h0cyAoYm90aCBtYXJrZWQgYXMgaW5wdXRzKSwgYW5kIHRoZSB0YWJsZXMuXG4gICAgY29uc3QgbmVlZHNEZWZvcm1hdGlvbiA9XG4gICAgICBkZWZvcm1lci5oYXNFbnRyaWVzICYmXG4gICAgICAodGhpcy5fX2lucHV0c0RpcnR5IHx8IGRlZm9ybWVyLmlzQ2hhbmdlZCB8fCB0aGlzLl9fY3VsbEJpbmRHcm91cFN0b3JhZ2VCdWZmZXIgIT09IHN0b3JhZ2VCdWZmZXIpO1xuICAgIGlmIChcbiAgICAgICF0aGlzLl9faW5wdXRzRGlydHkgJiZcbiAgICAgICFuZWVkc0RlZm9ybWF0aW9uICYmXG4gICAgICB0aGlzLl9fcmVjb3Jkc0RpcnR5LmlzRW1wdHkgJiZcbiAgICAgICF2aWV3c0NoYW5nZWQgJiZcbiAgICAgIHJlZ2lzdHJ5LnZlcnNpb24gPT09IHRoaXMuX19sYXN0RW5jb2RlZFJlZ2lzdHJ5VmVyc2lvbiAmJlxuICAgICAgdGhpcy5fX2N1bGxCaW5kR3JvdXBTdG9yYWdlQnVmZmVyID09PSBzdG9yYWdlQnVmZmVyXG4gICAgKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICB0aGlzLl9faW5wdXRzRGlydHkgPSBmYWxzZTtcbiAgICB0aGlzLl9fbGFzdEVuY29kZWRSZWdpc3RyeVZlcnNpb24gPSByZWdpc3RyeS52ZXJzaW9uO1xuXG4gICAgY29uc3QgZGV2aWNlID0gdGhpcy5fX2RldmljZTtcbiAgICB0aGlzLl9fdXBsb2FkRGlydHkodGhpcy5fX3JlY29yZHNCdWZmZXIsIHRoaXMuX19yZWNvcmRzVTMyLCB0aGlzLl9fcmVjb3Jkc0RpcnR5LCBSZWNvcmRXb3JkU2l6ZSk7XG4gICAgdGhpcy5fX3VwbG9hZERpcnR5KHRoaXMuX19ncm91cHNCdWZmZXIsIHRoaXMuX19ncm91cHNVMzIsIHRoaXMuX19ncm91cHNEaXJ0eSwgR3JvdXBCeXRlU2l6ZSAvIDQpO1xuICAgIHRoaXMuX191cGxvYWREaXJ0eSh0aGlzLl9fY2h1bmtzQnVmZmVyLCB0aGlzLl9fY2h1bmtzVTMyLCB0aGlzLl9fY2h1bmtzRGlydHksIENodW5rQnl0ZVNpemUgLyA0KTtcbiAgICB0aGlzLl9fdXBsb2FkRGlydHkodGhpcy5fX2RyYXdHcm91cHNCdWZmZXIsIHRoaXMuX19kcmF3R3JvdXBzVTMyLCB0aGlzLl9fZHJhd0dyb3Vwc0RpcnR5LCAxKTtcbiAgICB0aGlzLl9fdXBsb2FkRGlydHkodGhpcy5fX2FyZ3NCdWZmZXIsIHRoaXMuX19hcmdzVTMyLCB0aGlzLl9fYXJnc0RpcnR5LCBBcmdzV29yZFNpemUpO1xuXG4gICAgY29uc3QgY2h1bmtDb3VudCA9IHJlZ2lzdHJ5LmNodW5rSGlnaFdhdGVyO1xuICAgIGNvbnN0IGNodW5rc1BlclJvdyA9IE1hdGgubWF4KDEsIE1hdGgubWluKGNodW5rQ291bnQsIE1heFdvcmtncm91cHNQZXJEaW1lbnNpb24pKTtcbiAgICBjb25zdCBwYXJhbXMgPSB0aGlzLl9fcGFyYW1zQXJyYXk7XG4gICAgcGFyYW1zWzBdID0gZ3JvdXBDb3VudDtcbiAgICBwYXJhbXNbMV0gPSBkcmF3Q291bnQ7XG4gICAgcGFyYW1zWzJdID0gY2h1bmtDb3VudDtcbiAgICBwYXJhbXNbM10gPSBjaHVua3NQZXJSb3c7XG4gICAgZGV2aWNlLnF1ZXVlLndyaXRlQnVmZmVyKHRoaXMuX19wYXJhbXNCdWZmZXIsIDAsIHBhcmFtcyk7XG5cbiAgICBjb25zdCBwYXNzZXMgPSB0aGlzLl9fcGFzc2VzO1xuICAgIGlmIChcbiAgICAgIHBhc3Nlcy5jdWxsLmJpbmRHcm91cCA9PSBudWxsIHx8XG4gICAgICB0aGlzLl9fY3VsbEJpbmRHcm91cFN0b3JhZ2VCdWZmZXIgIT09IHN0b3JhZ2VCdWZmZXIgfHxcbiAgICAgIHRoaXMuX19jdWxsQmluZEdyb3VwQm91bmRzQnVmZmVyICE9PSBkZWZvcm1lci5ib3VuZHNCdWZmZXJcbiAgICApIHtcbiAgICAgIHBhc3Nlcy5jdWxsLmJpbmRHcm91cCA9IHRoaXMuX19jcmVhdGVCaW5kR3JvdXAocGFzc2VzLmN1bGwsIFtcbiAgICAgICAgc3RvcmFnZUJ1ZmZlcixcbiAgICAgICAgdGhpcy5fX3BhcmFtc0J1ZmZlcixcbiAgICAgICAgdGhpcy5fX3JlY29yZHNCdWZmZXIsXG4gICAgICAgIHRoaXMuX19ncm91cHNCdWZmZXIsXG4gICAgICAgIHRoaXMuX192aWV3c0J1ZmZlciEsXG4gICAgICAgIHRoaXMuX19jaHVua3NCdWZmZXIsXG4gICAgICAgIHRoaXMuX19zY3JhdGNoSWRzQnVmZmVyLFxuICAgICAgICB0aGlzLl9fY2h1bmtDb3VudHNCdWZmZXIsXG4gICAgICAgIGRlZm9ybWVyLmJvdW5kc0J1ZmZlcixcbiAgICAgIF0pO1xuICAgICAgdGhpcy5fX2N1bGxCaW5kR3JvdXBTdG9yYWdlQnVmZmVyID0gc3RvcmFnZUJ1ZmZlcjtcbiAgICAgIHRoaXMuX19jdWxsQmluZEdyb3VwQm91bmRzQnVmZmVyID0gZGVmb3JtZXIuYm91bmRzQnVmZmVyO1xuICAgIH1cbiAgICBwYXNzZXMucHJlZml4LmJpbmRHcm91cCA/Pz0gdGhpcy5fX2NyZWF0ZUJpbmRHcm91cChwYXNzZXMucHJlZml4LCBbXG4gICAgICB0aGlzLl9fcGFyYW1zQnVmZmVyLFxuICAgICAgdGhpcy5fX2dyb3Vwc0J1ZmZlcixcbiAgICAgIHRoaXMuX19jaHVua0NvdW50c0J1ZmZlcixcbiAgICAgIHRoaXMuX19jaHVua09mZnNldHNCdWZmZXIsXG4gICAgICB0aGlzLl9fdmlzaWJsZUNvdW50c0J1ZmZlcixcbiAgICBdKTtcbiAgICBwYXNzZXMuc2NhdHRlci5iaW5kR3JvdXAgPz89IHRoaXMuX19jcmVhdGVCaW5kR3JvdXAocGFzc2VzLnNjYXR0ZXIsIFtcbiAgICAgIHRoaXMuX19wYXJhbXNCdWZmZXIsXG4gICAgICB0aGlzLl9fZ3JvdXBzQnVmZmVyLFxuICAgICAgdGhpcy5fX2NodW5rc0J1ZmZlcixcbiAgICAgIHRoaXMuX19jaHVua0NvdW50c0J1ZmZlcixcbiAgICAgIHRoaXMuX19jaHVua09mZnNldHNCdWZmZXIsXG4gICAgICB0aGlzLl9fc2NyYXRjaElkc0J1ZmZlcixcbiAgICAgIHRoaXMuX192aXNpYmxlSWRzQnVmZmVyLFxuICAgIF0pO1xuICAgIHBhc3Nlcy5maW5hbGl6ZS5iaW5kR3JvdXAgPz89IHRoaXMuX19jcmVhdGVCaW5kR3JvdXAocGFzc2VzLmZpbmFsaXplLCBbXG4gICAgICB0aGlzLl9fcGFyYW1zQnVmZmVyLFxuICAgICAgdGhpcy5fX3Zpc2libGVDb3VudHNCdWZmZXIsXG4gICAgICB0aGlzLl9fZHJhd0dyb3Vwc0J1ZmZlcixcbiAgICAgIHRoaXMuX19hcmdzQnVmZmVyLFxuICAgIF0pO1xuXG4gICAgY29uc3QgZW5jb2RlciA9IGRldmljZS5jcmVhdGVDb21tYW5kRW5jb2Rlcih7IGxhYmVsOiAnR3B1Q3VsbGluZycgfSk7XG4gICAgaWYgKG5lZWRzRGVmb3JtYXRpb24pIHtcbiAgICAgIC8vIFRoZSBkZWZvcm1lZCBib3VuZGluZyBib3hlcyBhcmUgd3JpdHRlbiBiZWZvcmUgdGhlIGN1bGxpbmcgcmVhZHMgdGhlbSAoYSBzZXBhcmF0ZSBwYXNzKS5cbiAgICAgIGRlZm9ybWVyLmVuY29kZShlbmNvZGVyLCBzdG9yYWdlQnVmZmVyLCBtb3JwaEJ1ZmZlcnMsIGdwdVRpbWVyKTtcbiAgICB9XG4gICAgY29uc3QgcGFzc0Rlc2NyaXB0b3I6IEdQVUNvbXB1dGVQYXNzRGVzY3JpcHRvciA9IHsgbGFiZWw6ICdHcHVDdWxsaW5nJyB9O1xuICAgIGNvbnN0IHRpbWVzdGFtcFdyaXRlcyA9IGdwdVRpbWVyPy5nZXRUaW1lc3RhbXBXcml0ZXMoJ0dwdUN1bGxpbmcnKTtcbiAgICBpZiAodGltZXN0YW1wV3JpdGVzICE9IG51bGwpIHtcbiAgICAgIHBhc3NEZXNjcmlwdG9yLnRpbWVzdGFtcFdyaXRlcyA9IHRpbWVzdGFtcFdyaXRlcztcbiAgICB9XG4gICAgLy8gT25lIGNvbXB1dGUgcGFzczogdGhlIGRpc3BhdGNoZXMgcnVuIGluIG9yZGVyLCBhbmQgdGhlIHdyaXRlcyBvZiBhIGRpc3BhdGNoIGFyZSB2aXNpYmxlIHRvIHRoZSBuZXh0IG9uZS5cbiAgICBjb25zdCBwYXNzID0gZW5jb2Rlci5iZWdpbkNvbXB1dGVQYXNzKHBhc3NEZXNjcmlwdG9yKTtcbiAgICBjb25zdCBjaHVua1Jvd3MgPSBNYXRoLmNlaWwoY2h1bmtDb3VudCAvIGNodW5rc1BlclJvdyk7XG4gICAgaWYgKGNodW5rQ291bnQgPiAwKSB7XG4gICAgICBwYXNzLnNldFBpcGVsaW5lKHBhc3Nlcy5jdWxsLnBpcGVsaW5lKTtcbiAgICAgIHBhc3Muc2V0QmluZEdyb3VwKDAsIHBhc3Nlcy5jdWxsLmJpbmRHcm91cCk7XG4gICAgICBwYXNzLmRpc3BhdGNoV29ya2dyb3VwcyhjaHVua3NQZXJSb3csIGNodW5rUm93cyk7XG4gICAgfVxuICAgIHBhc3Muc2V0UGlwZWxpbmUocGFzc2VzLnByZWZpeC5waXBlbGluZSk7XG4gICAgcGFzcy5zZXRCaW5kR3JvdXAoMCwgcGFzc2VzLnByZWZpeC5iaW5kR3JvdXApO1xuICAgIHBhc3MuZGlzcGF0Y2hXb3JrZ3JvdXBzKE1hdGguY2VpbChncm91cENvdW50IC8gV29ya2dyb3VwU2l6ZSkpO1xuICAgIGlmIChjaHVua0NvdW50ID4gMCkge1xuICAgICAgcGFzcy5zZXRQaXBlbGluZShwYXNzZXMuc2NhdHRlci5waXBlbGluZSk7XG4gICAgICBwYXNzLnNldEJpbmRHcm91cCgwLCBwYXNzZXMuc2NhdHRlci5iaW5kR3JvdXApO1xuICAgICAgcGFzcy5kaXNwYXRjaFdvcmtncm91cHMoY2h1bmtzUGVyUm93LCBjaHVua1Jvd3MpO1xuICAgIH1cbiAgICBpZiAoZHJhd0NvdW50ID4gMCkge1xuICAgICAgcGFzcy5zZXRQaXBlbGluZShwYXNzZXMuZmluYWxpemUucGlwZWxpbmUpO1xuICAgICAgcGFzcy5zZXRCaW5kR3JvdXAoMCwgcGFzc2VzLmZpbmFsaXplLmJpbmRHcm91cCk7XG4gICAgICBwYXNzLmRpc3BhdGNoV29ya2dyb3VwcyhNYXRoLmNlaWwoZHJhd0NvdW50IC8gV29ya2dyb3VwU2l6ZSkpO1xuICAgIH1cbiAgICBwYXNzLmVuZCgpO1xuICAgIHJldHVybiBlbmNvZGVyLmZpbmlzaCgpO1xuICB9XG5cbiAgcHJpdmF0ZSBfX2NyZWF0ZUJpbmRHcm91cChzdGFnZTogQ29tcHV0ZVN0YWdlLCBidWZmZXJzOiBHUFVCdWZmZXJbXSk6IEdQVUJpbmRHcm91cCB7XG4gICAgcmV0dXJuIHRoaXMuX19kZXZpY2UuY3JlYXRlQmluZEdyb3VwKHtcbiAgICAgIGxhYmVsOiBzdGFnZS5waXBlbGluZS5sYWJlbCxcbiAgICAgIGxheW91dDogc3RhZ2UubGF5b3V0LFxuICAgICAgZW50cmllczogYnVmZmVycy5tYXAoKGJ1ZmZlciwgYmluZGluZykgPT4gKHsgYmluZGluZywgcmVzb3VyY2U6IHsgYnVmZmVyIH0gfSkpLFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIENhbGwgYWZ0ZXIgdGhlIGZyYW1lJ3MgY29tbWFuZHMgd2VyZSBzdWJtaXR0ZWQuIFJlbGVhc2VzIHRoZSBhbGxvY2F0aW9ucyBvZiB0aGUgZHJvcHBlZCBidW5kbGVzLCBhbmQgZ3Jvd3MgdGhlXG4gICAqIHRhYmxlcyB3aGVuIGFuIGFsbG9jYXRpb24gZmFpbGVkLlxuICAgKlxuICAgKiBAcmV0dXJucyBUcnVlIHdoZW4gdGhlIHRhYmxlcyB3ZXJlIHJlY3JlYXRlZDogZXZlcnkgcmVuZGVyIGJ1bmRsZSByZWNvcmRlZCBiZWZvcmUgbXVzdCBiZSBkcm9wcGVkXG4gICAqL1xuICBhZnRlclN1Ym1pdCgpOiBib29sZWFuIHtcbiAgICBjb25zdCByZWdpc3RyeSA9IHRoaXMuX19yZWdpc3RyeTtcbiAgICBjb25zdCByZWxlYXNlZCA9IHJlZ2lzdHJ5LnJlbGVhc2VSZXRpcmVkKCk7XG4gICAgaWYgKHJlbGVhc2VkICE9PSB1bmRlZmluZWQpIHtcbiAgICAgIGNvbnN0IGdyb3VwcyA9IHRoaXMuX19ncm91cHNVMzI7XG4gICAgICBmb3IgKGNvbnN0IGdyb3VwIG9mIHJlbGVhc2VkLmdyb3Vwcykge1xuICAgICAgICAvLyBBbiB1bnVzZWQgZ3JvdXAgc2xvdCBjdWxscyBub3RoaW5nIGFuZCByZXBvcnRzIDAgdmlzaWJsZSBpbnN0YW5jZXMuXG4gICAgICAgIGdyb3Vwc1tncm91cC5pbmRleCAqIDQgKyAxXSA9IDA7XG4gICAgICAgIHRoaXMuX19ncm91cHNEaXJ0eS5hZGQoZ3JvdXAuaW5kZXgsIGdyb3VwLmluZGV4ICsgMSk7XG4gICAgICAgIGNvbnN0IGNodW5rcyA9IHRoaXMuX19jaHVua3NVMzI7XG4gICAgICAgIGZvciAobGV0IGsgPSAwOyBrIDwgZ3JvdXAuY2h1bmtDb3VudDsgaysrKSB7XG4gICAgICAgICAgY2h1bmtzWyhncm91cC5jaHVua1JhbmdlLm9mZnNldCArIGspICogMl0gPSBJbnZhbGlkR3JvdXA7XG4gICAgICAgICAgY2h1bmtzWyhncm91cC5jaHVua1JhbmdlLm9mZnNldCArIGspICogMiArIDFdID0gMDtcbiAgICAgICAgfVxuICAgICAgICB0aGlzLl9fY2h1bmtzRGlydHkuYWRkKGdyb3VwLmNodW5rUmFuZ2Uub2Zmc2V0LCBncm91cC5jaHVua1JhbmdlLm9mZnNldCArIGdyb3VwLmNodW5rQ291bnQpO1xuICAgICAgICBjb25zdCBncm91cEVudHJ5ID0gdGhpcy5fX2dyb3VwVmVydGV4UmFuZ2VzW2dyb3VwLmluZGV4XTtcbiAgICAgICAgaWYgKGdyb3VwRW50cnk/Lmdyb3VwID09PSBncm91cCkge1xuICAgICAgICAgIGlmIChncm91cEVudHJ5LmRlZm9ybSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgICAgICB0aGlzLl9fZGVmb3JtZXIucmVsZWFzZShncm91cEVudHJ5LmRlZm9ybSk7XG4gICAgICAgICAgfVxuICAgICAgICAgIHRoaXMuX19ncm91cFZlcnRleFJhbmdlc1tncm91cC5pbmRleF0gPSB1bmRlZmluZWQ7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGNvbnN0IGRyYXdHcm91cHMgPSB0aGlzLl9fZHJhd0dyb3Vwc1UzMjtcbiAgICAgIGZvciAoY29uc3QgZHJhdyBvZiByZWxlYXNlZC5kcmF3cykge1xuICAgICAgICBkcmF3R3JvdXBzW2RyYXddID0gSW52YWxpZEdyb3VwO1xuICAgICAgICB0aGlzLl9fZHJhd0dyb3Vwc0RpcnR5LmFkZChkcmF3LCBkcmF3ICsgMSk7XG4gICAgICB9XG4gICAgfVxuICAgIGNvbnN0IGRlZm9ybWVyID0gdGhpcy5fX2RlZm9ybWVyO1xuICAgIGNvbnN0IGN1bGxpbmdDYXBhY2l0aWVzID0gdGhpcy5fX2dldEdyb3duQ2FwYWNpdGllcygpO1xuICAgIGNvbnN0IGRlZm9ybUNhcGFjaXRpZXMgPSBkZWZvcm1lci5nZXRHcm93bkNhcGFjaXRpZXMoKTtcbiAgICBpZiAoY3VsbGluZ0NhcGFjaXRpZXMgPT09IHVuZGVmaW5lZCAmJiBkZWZvcm1DYXBhY2l0aWVzID09PSB1bmRlZmluZWQgJiYgIWRlZm9ybWVyLmlzUmVzZXRSZXF1ZXN0ZWQpIHtcbiAgICAgIC8vIE5vdGhpbmcgb3ZlcmZsb3dlZCwgb3IgdGhlIGRldmljZSBsaW1pdHMgYXJlIHJlYWNoZWQ6IGtlZXAgdGhlIHRhYmxlczsgdGhlIGRyYXdzIHRoYXQgZG8gbm90IGZpdCBzdGF5IHVuY3VsbGVkLlxuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICAvLyBUaGUgY3VsbCBncm91cHMgcmVmZXIgdG8gdGhlIGRlZm9ybWF0aW9uIGVudHJpZXMgKGFuZCB0aGUgYnVuZGxlcyB0byBib3RoKSwgc28gYm90aCBzdGFydCBvdmVyLlxuICAgIGNvbnN0IGNhcGFjaXRpZXMgPSBjdWxsaW5nQ2FwYWNpdGllcyA/PyB7IC4uLnJlZ2lzdHJ5LmNhcGFjaXRpZXMgfTtcbiAgICB0aGlzLl9fZGVzdHJveVRhYmxlcygpO1xuICAgIHRoaXMuX19jcmVhdGVUYWJsZXMoY2FwYWNpdGllcyk7XG4gICAgcmVnaXN0cnkucmVzZXQoY2FwYWNpdGllcyk7XG4gICAgZGVmb3JtZXIucmVzZXQoZGVmb3JtQ2FwYWNpdGllcyA/PyB7IC4uLmRlZm9ybWVyLmNhcGFjaXRpZXMgfSk7XG4gICAgdGhpcy5fX2dyb3VwVmVydGV4UmFuZ2VzLmxlbmd0aCA9IDA7XG4gICAgdGhpcy5fX2lucHV0c0RpcnR5ID0gdHJ1ZTtcbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgY2FwYWNpdGllcyB0aGUgY3VsbGluZyB0YWJsZXMgbXVzdCBncm93IHRvIGFmdGVyIGFuIGFsbG9jYXRpb24gZmFpbGVkLCBvciB1bmRlZmluZWQgd2hlbiB0aGV5IGRpZCBub3RcbiAgICogb3ZlcmZsb3cgb3IgY2Fubm90IGdyb3cgKHRoZSBkZXZpY2UgbGltaXRzIGFyZSByZWFjaGVkKS5cbiAgICovXG4gIHByaXZhdGUgX19nZXRHcm93bkNhcGFjaXRpZXMoKTogR3B1Q3VsbGluZ0NhcGFjaXRpZXMgfCB1bmRlZmluZWQge1xuICAgIGNvbnN0IHJlZ2lzdHJ5ID0gdGhpcy5fX3JlZ2lzdHJ5O1xuICAgIGlmICghcmVnaXN0cnkuaXNPdmVyZmxvd2VkKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICBjb25zdCByZXF1aXJlZCA9IHJlZ2lzdHJ5LnJlcXVpcmVkQ2FwYWNpdGllcztcbiAgICBjb25zdCBjdXJyZW50ID0gcmVnaXN0cnkuY2FwYWNpdGllcztcbiAgICBjb25zdCBsaW1pdHMgPSB0aGlzLl9fZGV2aWNlLmxpbWl0cztcbiAgICBjb25zdCBtYXhCeXRlcyA9IE1hdGgubWluKGxpbWl0cy5tYXhTdG9yYWdlQnVmZmVyQmluZGluZ1NpemUsIGxpbWl0cy5tYXhCdWZmZXJTaXplKTtcbiAgICAvLyBPbmx5IHRoZSB0YWJsZXMgdGhhdCBhcmUgdG9vIHNtYWxsIGdyb3cgKGJ5IHBvd2VycyBvZiB0d28sIHdpdGggc29tZSBoZWFkcm9vbSkuXG4gICAgY29uc3QgZ3JvdyA9IChjYXBhY2l0eTogbnVtYmVyLCBuZWVkZWQ6IG51bWJlciwgYnl0ZXNQZXJTbG90OiBudW1iZXIpID0+IHtcbiAgICAgIGxldCBuZXh0ID0gY2FwYWNpdHk7XG4gICAgICB3aGlsZSAobmV4dCA8IG5lZWRlZCAqIDEuMjUpIHtcbiAgICAgICAgbmV4dCAqPSAyO1xuICAgICAgfVxuICAgICAgcmV0dXJuIE1hdGgubWF4KGNhcGFjaXR5LCBNYXRoLm1pbihuZXh0LCBNYXRoLmZsb29yKG1heEJ5dGVzIC8gYnl0ZXNQZXJTbG90KSkpO1xuICAgIH07XG4gICAgY29uc3QgY2FwYWNpdGllczogR3B1Q3VsbGluZ0NhcGFjaXRpZXMgPSB7XG4gICAgICBpbnN0YW5jZXM6IGdyb3coY3VycmVudC5pbnN0YW5jZXMsIHJlcXVpcmVkLmluc3RhbmNlcywgUmVjb3JkQnl0ZVNpemUpLFxuICAgICAgZ3JvdXBzOiBncm93KGN1cnJlbnQuZ3JvdXBzLCByZXF1aXJlZC5ncm91cHMsIEdyb3VwQnl0ZVNpemUpLFxuICAgICAgZHJhd3M6IGdyb3coY3VycmVudC5kcmF3cywgcmVxdWlyZWQuZHJhd3MsIEdwdUN1bGxpbmdBcmdzQnl0ZVNpemUpLFxuICAgICAgY2h1bmtzOiBncm93KGN1cnJlbnQuY2h1bmtzLCByZXF1aXJlZC5jaHVua3MsIENodW5rQnl0ZVNpemUpLFxuICAgIH07XG4gICAgaWYgKFxuICAgICAgY2FwYWNpdGllcy5pbnN0YW5jZXMgPT09IGN1cnJlbnQuaW5zdGFuY2VzICYmXG4gICAgICBjYXBhY2l0aWVzLmdyb3VwcyA9PT0gY3VycmVudC5ncm91cHMgJiZcbiAgICAgIGNhcGFjaXRpZXMuZHJhd3MgPT09IGN1cnJlbnQuZHJhd3MgJiZcbiAgICAgIGNhcGFjaXRpZXMuY2h1bmtzID09PSBjdXJyZW50LmNodW5rc1xuICAgICkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgcmV0dXJuIGNhcGFjaXRpZXM7XG4gIH1cblxuICAvKipcbiAgICogUmVsZWFzZXMgdGhlIEdQVSByZXNvdXJjZXMuXG4gICAqL1xuICBkZXN0cm95KCkge1xuICAgIHRoaXMuX19kZXN0cm95VGFibGVzKCk7XG4gICAgdGhpcy5fX2RlZm9ybWVyLmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fcGFyYW1zQnVmZmVyLmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fdmlld3NCdWZmZXI/LmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fdmlld3NCdWZmZXIgPSB1bmRlZmluZWQ7XG4gIH1cblxuICBwcml2YXRlIF9fY3JlYXRlVGFibGVzKGNhcGFjaXRpZXM6IEdwdUN1bGxpbmdDYXBhY2l0aWVzKSB7XG4gICAgY29uc3QgZGV2aWNlID0gdGhpcy5fX2RldmljZTtcbiAgICBjb25zdCB1c2FnZSA9IEdQVUJ1ZmZlclVzYWdlLlNUT1JBR0UgfCBHUFVCdWZmZXJVc2FnZS5DT1BZX0RTVDtcbiAgICB0aGlzLl9fcmVjb3Jkc0J1ZmZlciA9IGRldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgbGFiZWw6ICdHcHVDdWxsaW5nLnJlY29yZHMnLFxuICAgICAgc2l6ZTogY2FwYWNpdGllcy5pbnN0YW5jZXMgKiBSZWNvcmRCeXRlU2l6ZSxcbiAgICAgIHVzYWdlLFxuICAgIH0pO1xuICAgIHRoaXMuX19ncm91cHNCdWZmZXIgPSBkZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgIGxhYmVsOiAnR3B1Q3VsbGluZy5ncm91cHMnLFxuICAgICAgc2l6ZTogY2FwYWNpdGllcy5ncm91cHMgKiBHcm91cEJ5dGVTaXplLFxuICAgICAgdXNhZ2UsXG4gICAgfSk7XG4gICAgdGhpcy5fX3Zpc2libGVDb3VudHNCdWZmZXIgPSBkZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgIGxhYmVsOiAnR3B1Q3VsbGluZy52aXNpYmxlQ291bnRzJyxcbiAgICAgIHNpemU6IGNhcGFjaXRpZXMuZ3JvdXBzICogNCxcbiAgICAgIHVzYWdlOiBHUFVCdWZmZXJVc2FnZS5TVE9SQUdFLFxuICAgIH0pO1xuICAgIHRoaXMuX19kcmF3R3JvdXBzQnVmZmVyID0gZGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICBsYWJlbDogJ0dwdUN1bGxpbmcuZHJhd0dyb3VwcycsXG4gICAgICBzaXplOiBjYXBhY2l0aWVzLmRyYXdzICogNCxcbiAgICAgIHVzYWdlLFxuICAgIH0pO1xuICAgIC8vIEJvdW5kIGluIHRoZSByZW5kZXIgYnVuZGxlczogcmVwbGFjaW5nIHRoZW0gcmVxdWlyZXMgcmUtcmVjb3JkaW5nIHRoZSBidW5kbGVzLlxuICAgIHRoaXMuX192aXNpYmxlSWRzQnVmZmVyID0gZGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICBsYWJlbDogJ0dwdUN1bGxpbmcudmlzaWJsZUlkcycsXG4gICAgICBzaXplOiBjYXBhY2l0aWVzLmluc3RhbmNlcyAqIEluc3RhbmNlQnl0ZVNpemUsXG4gICAgICB1c2FnZTogR1BVQnVmZmVyVXNhZ2UuVkVSVEVYIHwgR1BVQnVmZmVyVXNhZ2UuU1RPUkFHRSxcbiAgICB9KTtcbiAgICB0aGlzLl9fY2h1bmtzQnVmZmVyID0gZGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICBsYWJlbDogJ0dwdUN1bGxpbmcuY2h1bmtzJyxcbiAgICAgIHNpemU6IGNhcGFjaXRpZXMuY2h1bmtzICogQ2h1bmtCeXRlU2l6ZSxcbiAgICAgIHVzYWdlLFxuICAgIH0pO1xuICAgIHRoaXMuX19jaHVua0NvdW50c0J1ZmZlciA9IGRldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgbGFiZWw6ICdHcHVDdWxsaW5nLmNodW5rQ291bnRzJyxcbiAgICAgIHNpemU6IGNhcGFjaXRpZXMuY2h1bmtzICogNCxcbiAgICAgIHVzYWdlOiBHUFVCdWZmZXJVc2FnZS5TVE9SQUdFLFxuICAgIH0pO1xuICAgIHRoaXMuX19jaHVua09mZnNldHNCdWZmZXIgPSBkZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgIGxhYmVsOiAnR3B1Q3VsbGluZy5jaHVua09mZnNldHMnLFxuICAgICAgc2l6ZTogY2FwYWNpdGllcy5jaHVua3MgKiA0LFxuICAgICAgdXNhZ2U6IEdQVUJ1ZmZlclVzYWdlLlNUT1JBR0UsXG4gICAgfSk7XG4gICAgdGhpcy5fX3NjcmF0Y2hJZHNCdWZmZXIgPSBkZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgIGxhYmVsOiAnR3B1Q3VsbGluZy5zY3JhdGNoSWRzJyxcbiAgICAgIHNpemU6IGNhcGFjaXRpZXMuaW5zdGFuY2VzICogSW5zdGFuY2VCeXRlU2l6ZSxcbiAgICAgIHVzYWdlOiBHUFVCdWZmZXJVc2FnZS5TVE9SQUdFLFxuICAgIH0pO1xuICAgIHRoaXMuX19hcmdzQnVmZmVyID0gZGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICBsYWJlbDogJ0dwdUN1bGxpbmcuYXJncycsXG4gICAgICBzaXplOiBjYXBhY2l0aWVzLmRyYXdzICogR3B1Q3VsbGluZ0FyZ3NCeXRlU2l6ZSxcbiAgICAgIC8vIENPUFlfU1JDIGxldHMgdGVzdHMgYW5kIHRvb2xzIHJlYWQgYmFjayB0aGUgY3VsbGVkIGluc3RhbmNlIGNvdW50cy5cbiAgICAgIHVzYWdlOiBHUFVCdWZmZXJVc2FnZS5JTkRJUkVDVCB8IEdQVUJ1ZmZlclVzYWdlLlNUT1JBR0UgfCBHUFVCdWZmZXJVc2FnZS5DT1BZX0RTVCB8IEdQVUJ1ZmZlclVzYWdlLkNPUFlfU1JDLFxuICAgIH0pO1xuXG4gICAgdGhpcy5fX3JlY29yZHNBcnJheUJ1ZmZlciA9IG5ldyBBcnJheUJ1ZmZlcihjYXBhY2l0aWVzLmluc3RhbmNlcyAqIFJlY29yZEJ5dGVTaXplKTtcbiAgICB0aGlzLl9fcmVjb3Jkc1UzMiA9IG5ldyBVaW50MzJBcnJheSh0aGlzLl9fcmVjb3Jkc0FycmF5QnVmZmVyKTtcbiAgICB0aGlzLl9fcmVjb3Jkc0YzMiA9IG5ldyBGbG9hdDMyQXJyYXkodGhpcy5fX3JlY29yZHNBcnJheUJ1ZmZlcik7XG4gICAgdGhpcy5fX2dyb3Vwc1UzMiA9IG5ldyBVaW50MzJBcnJheShjYXBhY2l0aWVzLmdyb3VwcyAqIDQpO1xuICAgIHRoaXMuX19kcmF3R3JvdXBzVTMyID0gbmV3IFVpbnQzMkFycmF5KGNhcGFjaXRpZXMuZHJhd3MpLmZpbGwoSW52YWxpZEdyb3VwKTtcbiAgICB0aGlzLl9fYXJnc1UzMiA9IG5ldyBVaW50MzJBcnJheShjYXBhY2l0aWVzLmRyYXdzICogQXJnc1dvcmRTaXplKTtcbiAgICB0aGlzLl9fY2h1bmtzVTMyID0gbmV3IFVpbnQzMkFycmF5KGNhcGFjaXRpZXMuY2h1bmtzICogMik7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBjYXBhY2l0aWVzLmNodW5rczsgaSsrKSB7XG4gICAgICB0aGlzLl9fY2h1bmtzVTMyW2kgKiAyXSA9IEludmFsaWRHcm91cDtcbiAgICB9XG4gICAgLy8gVGhlIG5ldyBidWZmZXJzIGFyZSB1bmluaXRpYWxpemVkOiB1cGxvYWQgdGhlIHdob2xlIGRyYXcgZ3JvdXAgdGFibGUgKGFsbCBpbnZhbGlkKSBhbmQgdGhlIGdyb3VwIHRhYmxlIChhbGxcbiAgICAvLyB1bnVzZWQpIG9uY2UsIHNvIHRoZSBkaXNwYXRjaGVzIG5ldmVyIHJlYWQgZ2FyYmFnZS5cbiAgICB0aGlzLl9fcmVjb3Jkc0RpcnR5LmNsZWFyKCk7XG4gICAgdGhpcy5fX2dyb3Vwc0RpcnR5LmNsZWFyKCk7XG4gICAgdGhpcy5fX2dyb3Vwc0RpcnR5LmFkZCgwLCBjYXBhY2l0aWVzLmdyb3Vwcyk7XG4gICAgdGhpcy5fX2RyYXdHcm91cHNEaXJ0eS5jbGVhcigpO1xuICAgIHRoaXMuX19kcmF3R3JvdXBzRGlydHkuYWRkKDAsIGNhcGFjaXRpZXMuZHJhd3MpO1xuICAgIHRoaXMuX19hcmdzRGlydHkuY2xlYXIoKTtcbiAgICB0aGlzLl9fY2h1bmtzRGlydHkuY2xlYXIoKTtcbiAgICB0aGlzLl9fY2h1bmtzRGlydHkuYWRkKDAsIGNhcGFjaXRpZXMuY2h1bmtzKTtcbiAgICB0aGlzLl9fcmVzZXRCaW5kR3JvdXBzKCk7XG4gIH1cblxuICBwcml2YXRlIF9fcmVzZXRCaW5kR3JvdXBzKCkge1xuICAgIGNvbnN0IHBhc3NlcyA9IHRoaXMuX19wYXNzZXM7XG4gICAgcGFzc2VzLmN1bGwuYmluZEdyb3VwID0gdW5kZWZpbmVkO1xuICAgIHBhc3Nlcy5wcmVmaXguYmluZEdyb3VwID0gdW5kZWZpbmVkO1xuICAgIHBhc3Nlcy5zY2F0dGVyLmJpbmRHcm91cCA9IHVuZGVmaW5lZDtcbiAgICBwYXNzZXMuZmluYWxpemUuYmluZEdyb3VwID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19jdWxsQmluZEdyb3VwU3RvcmFnZUJ1ZmZlciA9IHVuZGVmaW5lZDtcbiAgfVxuXG4gIHByaXZhdGUgX19kZXN0cm95VGFibGVzKCkge1xuICAgIHRoaXMuX19yZWNvcmRzQnVmZmVyPy5kZXN0cm95KCk7XG4gICAgdGhpcy5fX2dyb3Vwc0J1ZmZlcj8uZGVzdHJveSgpO1xuICAgIHRoaXMuX192aXNpYmxlQ291bnRzQnVmZmVyPy5kZXN0cm95KCk7XG4gICAgdGhpcy5fX2RyYXdHcm91cHNCdWZmZXI/LmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fdmlzaWJsZUlkc0J1ZmZlcj8uZGVzdHJveSgpO1xuICAgIHRoaXMuX19hcmdzQnVmZmVyPy5kZXN0cm95KCk7XG4gICAgdGhpcy5fX2NodW5rc0J1ZmZlcj8uZGVzdHJveSgpO1xuICAgIHRoaXMuX19jaHVua0NvdW50c0J1ZmZlcj8uZGVzdHJveSgpO1xuICAgIHRoaXMuX19jaHVua09mZnNldHNCdWZmZXI/LmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fc2NyYXRjaElkc0J1ZmZlcj8uZGVzdHJveSgpO1xuICB9XG5cbiAgcHJpdmF0ZSBfX3VwbG9hZERpcnR5KGJ1ZmZlcjogR1BVQnVmZmVyLCBtaXJyb3I6IFVpbnQzMkFycmF5LCBkaXJ0eTogRGlydHlTcGFuLCB3b3Jkc1BlclNsb3Q6IG51bWJlcikge1xuICAgIGlmIChkaXJ0eS5pc0VtcHR5KSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IGJlZ2luID0gZGlydHkuYmVnaW4gKiB3b3Jkc1BlclNsb3Q7XG4gICAgY29uc3QgZW5kID0gTWF0aC5taW4oZGlydHkuZW5kICogd29yZHNQZXJTbG90LCBtaXJyb3IubGVuZ3RoKTtcbiAgICB0aGlzLl9fZGV2aWNlLnF1ZXVlLndyaXRlQnVmZmVyKGJ1ZmZlciwgYmVnaW4gKiA0LCBtaXJyb3IsIGJlZ2luLCBlbmQgLSBiZWdpbik7XG4gICAgZGlydHkuY2xlYXIoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXdyaXRlcyB0aGUgcmVjb3JkcyBvZiB0aGUgZ3JvdXBzIHdob3NlIG1lc2ggdmVydGV4IHBvc2l0aW9ucyB3ZXJlIHVwZGF0ZWQgYWZ0ZXIgdGhlIHJlY29yZHMgd2VyZSB3cml0dGVuXG4gICAqICh0aGUgbG9jYWwgQUFCQiBjaGFuZ2VkIHdoaWxlIHRoZSByZW5kZXIgYnVuZGxlcyBzdGF5ZWQgdmFsaWQpLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3JlZnJlc2hDaGFuZ2VkQm91bmRzKCkge1xuICAgIGNvbnN0IGVudHJpZXMgPSB0aGlzLl9fZ3JvdXBWZXJ0ZXhSYW5nZXM7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBlbnRyaWVzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBlbnRyeSA9IGVudHJpZXNbaV07XG4gICAgICBpZiAoZW50cnkgPT09IHVuZGVmaW5lZCB8fCBlbnRyeS5tZXNoLnByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlQ291bnQgPT09IGVudHJ5LnBvc2l0aW9uVXBkYXRlQ291bnQpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBlbnRyeS5wb3NpdGlvblVwZGF0ZUNvdW50ID0gZW50cnkubWVzaC5wcmltaXRpdmVQb3NpdGlvblVwZGF0ZUNvdW50O1xuICAgICAgdGhpcy5fX3dyaXRlR3JvdXAoZW50cnkuZW5naW5lLCBlbnRyeS5tZXNoLCBlbnRyeS5ncm91cCwgZW50cnkuZW50aXR5SW5mbywgZW50cnkuZGVmb3JtKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogV3JpdGVzIHRoZSBncm91cCB0YWJsZSBlbnRyeSBhbmQgdGhlIHBlci1pbnN0YW5jZSByZWNvcmRzIG9mIGEgZ3JvdXAuXG4gICAqIFRoZSByZWNvcmRzIG9mIGEgZGVmb3JtZWQgZ3JvdXAgcG9pbnQgdG8gdGhlIGRlZm9ybWVkIHZlcnRpY2VzIChpbnN0YW5jZSBpZHMgdykgYW5kIGJvdW5kaW5nIGJveCBvZiBlYWNoIGluc3RhbmNlLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3dyaXRlR3JvdXAoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgbWVzaDogTWVzaCxcbiAgICBncm91cDogR3B1Q3VsbGluZ0dyb3VwLFxuICAgIGVudGl0eUluZm86IFVpbnQzMkFycmF5LFxuICAgIGRlZm9ybTogR3B1RGVmb3JtRW50cnkgfCB1bmRlZmluZWRcbiAgKSB7XG4gICAgY29uc3QgZ3JvdXBzID0gdGhpcy5fX2dyb3Vwc1UzMjtcbiAgICBjb25zdCBnID0gZ3JvdXAuaW5kZXggKiA0O1xuICAgIGdyb3Vwc1tnXSA9IGdyb3VwLmluc3RhbmNlUmFuZ2Uub2Zmc2V0O1xuICAgIGdyb3Vwc1tnICsgMV0gPSBncm91cC5pbnN0YW5jZUNvdW50O1xuICAgIGdyb3Vwc1tnICsgMl0gPSBncm91cC52aWV3SW5kZXg7XG4gICAgZ3JvdXBzW2cgKyAzXSA9IGdyb3VwLmNodW5rUmFuZ2Uub2Zmc2V0O1xuICAgIHRoaXMuX19ncm91cHNEaXJ0eS5hZGQoZ3JvdXAuaW5kZXgsIGdyb3VwLmluZGV4ICsgMSk7XG4gICAgY29uc3QgY2h1bmtzID0gdGhpcy5fX2NodW5rc1UzMjtcbiAgICBmb3IgKGxldCBrID0gMDsgayA8IGdyb3VwLmNodW5rQ291bnQ7IGsrKykge1xuICAgICAgY2h1bmtzWyhncm91cC5jaHVua1JhbmdlLm9mZnNldCArIGspICogMl0gPSBncm91cC5pbmRleDtcbiAgICAgIGNodW5rc1soZ3JvdXAuY2h1bmtSYW5nZS5vZmZzZXQgKyBrKSAqIDIgKyAxXSA9IGsgKiBHcHVDdWxsaW5nQ2h1bmtTaXplO1xuICAgIH1cbiAgICB0aGlzLl9fY2h1bmtzRGlydHkuYWRkKGdyb3VwLmNodW5rUmFuZ2Uub2Zmc2V0LCBncm91cC5jaHVua1JhbmdlLm9mZnNldCArIGdyb3VwLmNodW5rQ291bnQpO1xuXG4gICAgLy8gVGhlIHN0b3JhZ2UgbG9jYXRpb25zIG9mIHRoZSBTY2VuZUdyYXBoQ29tcG9uZW50IG1lbWJlcnMsIHdpdGggdGhlIHNhbWUgZm9ybXVsYSBhcyB0aGUgZ2V0dGVycyBnZW5lcmF0ZWQgYnlcbiAgICAvLyBXZWJHcHVTdHJhdGVneUJhc2ljLmdldFZlcnRleFNoYWRlck1ldGhvZERlZmluaXRpb25zX3N0b3JhZ2VCdWZmZXIuXG4gICAgY29uc3QgY291bnRQZXJCdWZmZXJWaWV3ID0gQ29tcG9uZW50LmdldENvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldyhlbmdpbmUpLmdldChTY2VuZUdyYXBoQ29tcG9uZW50KSA/PyAxO1xuICAgIGNvbnN0IHdvcmxkTWF0cml4T2Zmc2V0cyA9IENvbXBvbmVudC5nZXRMb2NhdGlvbk9mZnNldE9mTWVtYmVyT2ZDb21wb25lbnQoXG4gICAgICBlbmdpbmUsXG4gICAgICBTY2VuZUdyYXBoQ29tcG9uZW50LFxuICAgICAgJ3dvcmxkTWF0cml4J1xuICAgICk7XG4gICAgY29uc3QgaXNWaXNpYmxlT2Zmc2V0cyA9IENvbXBvbmVudC5nZXRMb2NhdGlvbk9mZnNldE9mTWVtYmVyT2ZDb21wb25lbnQoZW5naW5lLCBTY2VuZUdyYXBoQ29tcG9uZW50LCAnaXNWaXNpYmxlJyk7XG4gICAgY29uc3QgaXNCaWxsYm9hcmRPZmZzZXRzID0gQ29tcG9uZW50LmdldExvY2F0aW9uT2Zmc2V0T2ZNZW1iZXJPZkNvbXBvbmVudChcbiAgICAgIGVuZ2luZSxcbiAgICAgIFNjZW5lR3JhcGhDb21wb25lbnQsXG4gICAgICAnaXNCaWxsYm9hcmQnXG4gICAgKTtcblxuICAgIGNvbnN0IGFhYmIgPSBtZXNoLkFBQkI7XG4gICAgY29uc3QgaXNBYWJiVmFsaWQgPSAhYWFiYi5pc1ZhbmlsbGEoKTtcbiAgICBjb25zdCBtaW5Qb2ludCA9IGFhYmIubWluUG9pbnQuX3Y7XG4gICAgY29uc3QgbWF4UG9pbnQgPSBhYWJiLm1heFBvaW50Ll92O1xuICAgIGNvbnN0IGN4ID0gKG1pblBvaW50WzBdICsgbWF4UG9pbnRbMF0pICogMC41O1xuICAgIGNvbnN0IGN5ID0gKG1pblBvaW50WzFdICsgbWF4UG9pbnRbMV0pICogMC41O1xuICAgIGNvbnN0IGN6ID0gKG1pblBvaW50WzJdICsgbWF4UG9pbnRbMl0pICogMC41O1xuICAgIGNvbnN0IGV4ID0gKG1heFBvaW50WzBdIC0gbWluUG9pbnRbMF0pICogMC41O1xuICAgIGNvbnN0IGV5ID0gKG1heFBvaW50WzFdIC0gbWluUG9pbnRbMV0pICogMC41O1xuICAgIGNvbnN0IGV6ID0gKG1heFBvaW50WzJdIC0gbWluUG9pbnRbMl0pICogMC41O1xuXG4gICAgY29uc3QgdTMyID0gdGhpcy5fX3JlY29yZHNVMzI7XG4gICAgY29uc3QgZjMyID0gdGhpcy5fX3JlY29yZHNGMzI7XG4gICAgY29uc3QgZW50aXRpZXMgPSBtZXNoLm1lc2hFbnRpdGllc0lubmVyO1xuICAgIGNvbnN0IGRlZm9ybWVyID0gdGhpcy5fX2RlZm9ybWVyO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgZ3JvdXAuaW5zdGFuY2VDb3VudDsgaSsrKSB7XG4gICAgICBjb25zdCByID0gKGdyb3VwLmluc3RhbmNlUmFuZ2Uub2Zmc2V0ICsgaSkgKiBSZWNvcmRXb3JkU2l6ZTtcbiAgICAgIGNvbnN0IHNpZCA9IGVudGl0eUluZm9bNCAqIGldO1xuICAgICAgY29uc3QgYnVmZmVyVmlld0luZGV4ID0gTWF0aC5mbG9vcihzaWQgLyBjb3VudFBlckJ1ZmZlclZpZXcpO1xuICAgICAgY29uc3QgaW5kZXhJbkJ1ZmZlclZpZXcgPSBzaWQgJSBjb3VudFBlckJ1ZmZlclZpZXc7XG4gICAgICB1MzJbcl0gPSBzaWQ7XG4gICAgICB1MzJbciArIDFdID0gZW50aXR5SW5mb1s0ICogaSArIDFdO1xuICAgICAgdTMyW3IgKyAyXSA9IGVudGl0eUluZm9bNCAqIGkgKyAyXTtcbiAgICAgIC8vIDEgKyB0aGUgZmlyc3QgZGVmb3JtZWQgdmVydGV4IG9mIHRoZSBpbnN0YW5jZSwgcmVhZCBieSBwcm9jZXNzR2VvbWV0cnkgKDA6IGRlZm9ybWVkIGluIHRoZSB2ZXJ0ZXggc2hhZGVyKS5cbiAgICAgIHUzMltyICsgM10gPSBkZWZvcm0gIT09IHVuZGVmaW5lZCA/IGRlZm9ybWVyLmdldEluc3RhbmNlRGVmb3JtZWRCYXNlKGRlZm9ybSwgaSkgKyAxIDogZW50aXR5SW5mb1s0ICogaSArIDNdO1xuICAgICAgZjMyW3IgKyA0XSA9IGN4O1xuICAgICAgZjMyW3IgKyA1XSA9IGN5O1xuICAgICAgZjMyW3IgKyA2XSA9IGN6O1xuICAgICAgdTMyW3IgKyA3XSA9ICh3b3JsZE1hdHJpeE9mZnNldHNbYnVmZmVyVmlld0luZGV4XSA/PyAwKSArIDQgKiBpbmRleEluQnVmZmVyVmlldztcbiAgICAgIGYzMltyICsgOF0gPSBleDtcbiAgICAgIGYzMltyICsgOV0gPSBleTtcbiAgICAgIGYzMltyICsgMTBdID0gZXo7XG4gICAgICB1MzJbciArIDExXSA9IChpc1Zpc2libGVPZmZzZXRzW2J1ZmZlclZpZXdJbmRleF0gPz8gMCkgKiA0ICsgaW5kZXhJbkJ1ZmZlclZpZXc7XG4gICAgICB1MzJbciArIDEyXSA9IChpc0JpbGxib2FyZE9mZnNldHNbYnVmZmVyVmlld0luZGV4XSA/PyAwKSAqIDQgKyBpbmRleEluQnVmZmVyVmlldztcbiAgICAgIC8vIFRoZSBzYW1lIGV4Y2VwdGlvbiBhcyB0aGUgQ1BVIGN1bGxpbmcgKE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2N1bGxpbmdXaXRoVmlld0ZydXN0dW0pLlxuICAgICAgY29uc3QgaXNCYWNrZ3JvdW5kQXNzZXQgPSBlbnRpdGllc1tpXT8uZ2V0VGFnVmFsdWUoJ3R5cGUnKSA9PT0gJ2JhY2tncm91bmQtYXNzZXRzJztcbiAgICAgIGlmIChkZWZvcm0gIT09IHVuZGVmaW5lZCkge1xuICAgICAgICAvLyBUaGUgYm91bmRpbmcgYm94IG9mIHRoZSBkZWZvcm1lZCB2ZXJ0aWNlcyBpcyBjb21wdXRlZCBvbiB0aGUgR1BVLlxuICAgICAgICB1MzJbciArIDEzXSA9IEZsYWdEZWZvcm1lZCB8IChpc0JhY2tncm91bmRBc3NldCA/IEZsYWdBbHdheXNWaXNpYmxlIDogMCk7XG4gICAgICAgIHUzMltyICsgMTRdID0gZGVmb3JtZXIuZ2V0SW5zdGFuY2VCb3VuZHNTbG90KGRlZm9ybSwgaSk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICB1MzJbciArIDEzXSA9ICFpc0FhYmJWYWxpZCB8fCBpc0JhY2tncm91bmRBc3NldCA/IEZsYWdBbHdheXNWaXNpYmxlIDogMDtcbiAgICAgICAgdTMyW3IgKyAxNF0gPSAwO1xuICAgICAgfVxuICAgICAgdTMyW3IgKyAxNV0gPSAwO1xuICAgIH1cbiAgICB0aGlzLl9fcmVjb3Jkc0RpcnR5LmFkZChncm91cC5pbnN0YW5jZVJhbmdlLm9mZnNldCwgZ3JvdXAuaW5zdGFuY2VSYW5nZS5vZmZzZXQgKyBncm91cC5pbnN0YW5jZUNvdW50KTtcbiAgfVxuXG4gIHByaXZhdGUgX19nZXRPckNyZWF0ZVZpZXcoZW5naW5lOiBFbmdpbmUsIGNhbWVyYVNJRDogbnVtYmVyKTogbnVtYmVyIHtcbiAgICBpZiAoY2FtZXJhU0lEIDwgMCkge1xuICAgICAgcmV0dXJuIC0xO1xuICAgIH1cbiAgICBjb25zdCBjYW1lcmEgPSBlbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnQoQ2FtZXJhQ29tcG9uZW50LCBjYW1lcmFTSUQpIGFzIENhbWVyYUNvbXBvbmVudCB8IHVuZGVmaW5lZDtcbiAgICBpZiAoY2FtZXJhID09IG51bGwpIHtcbiAgICAgIHJldHVybiAtMTtcbiAgICB9XG4gICAgbGV0IHZpZXdJbmRleCA9IHRoaXMuX192aWV3SW5kZXhPZkNhbWVyYS5nZXQoY2FtZXJhKTtcbiAgICBpZiAodmlld0luZGV4ID09PSB1bmRlZmluZWQpIHtcbiAgICAgIHZpZXdJbmRleCA9IHRoaXMuX192aWV3cy5sZW5ndGg7XG4gICAgICB0aGlzLl9fdmlld3MucHVzaCh7IGNhbWVyYSB9KTtcbiAgICAgIHRoaXMuX192aWV3SW5kZXhPZkNhbWVyYS5zZXQoY2FtZXJhLCB2aWV3SW5kZXgpO1xuICAgIH1cbiAgICByZXR1cm4gdmlld0luZGV4O1xuICB9XG5cbiAgLyoqXG4gICAqIENvbXB1dGVzIHRoZSBmcnVzdGEgb2YgdGhlIHZpZXdzIGZyb20gdGhlaXIgY2FtZXJhcyBhbmQgdXBsb2FkcyB0aGVtIHdoZW4gdGhleSBjaGFuZ2VkLlxuICAgKiBAcmV0dXJucyBUcnVlIHdoZW4gYSB2aWV3IGNoYW5nZWRcbiAgICovXG4gIHByaXZhdGUgX191cGRhdGVWaWV3cygpOiBib29sZWFuIHtcbiAgICBjb25zdCB2aWV3cyA9IHRoaXMuX192aWV3cztcbiAgICBjb25zdCB2aWV3Q291bnQgPSB2aWV3cy5sZW5ndGg7XG4gICAgaWYgKHZpZXdDb3VudCA9PT0gMCkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBsZXQgcmVzaXplZCA9IGZhbHNlO1xuICAgIGlmICh0aGlzLl9fdmlld3NCdWZmZXIgPT0gbnVsbCB8fCB0aGlzLl9fdmlld3NDYXBhY2l0eSA8IHZpZXdDb3VudCkge1xuICAgICAgdGhpcy5fX3ZpZXdzQnVmZmVyPy5kZXN0cm95KCk7XG4gICAgICB0aGlzLl9fdmlld3NDYXBhY2l0eSA9IE1hdGgubWF4KDgsIHRoaXMuX192aWV3c0NhcGFjaXR5ICogMiwgdmlld0NvdW50KTtcbiAgICAgIHRoaXMuX192aWV3c0J1ZmZlciA9IHRoaXMuX19kZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgICAgbGFiZWw6ICdHcHVDdWxsaW5nLnZpZXdzJyxcbiAgICAgICAgc2l6ZTogdGhpcy5fX3ZpZXdzQ2FwYWNpdHkgKiBWaWV3Qnl0ZVNpemUsXG4gICAgICAgIHVzYWdlOiBHUFVCdWZmZXJVc2FnZS5TVE9SQUdFIHwgR1BVQnVmZmVyVXNhZ2UuQ09QWV9EU1QsXG4gICAgICB9KTtcbiAgICAgIHRoaXMuX192aWV3c0YzMiA9IG5ldyBGbG9hdDMyQXJyYXkodGhpcy5fX3ZpZXdzQ2FwYWNpdHkgKiBWaWV3V29yZFNpemUpO1xuICAgICAgdGhpcy5fX3VwbG9hZGVkVmlld3NGMzIgPSBuZXcgRmxvYXQzMkFycmF5KHRoaXMuX192aWV3c0NhcGFjaXR5ICogVmlld1dvcmRTaXplKTtcbiAgICAgIHRoaXMuX19wYXNzZXMuY3VsbC5iaW5kR3JvdXAgPSB1bmRlZmluZWQ7XG4gICAgICByZXNpemVkID0gdHJ1ZTtcbiAgICB9XG4gICAgY29uc3QgZGF0YSA9IHRoaXMuX192aWV3c0YzMjtcbiAgICBmb3IgKGxldCB2ID0gMDsgdiA8IHZpZXdDb3VudDsgdisrKSB7XG4gICAgICBjb25zdCBjYW1lcmEgPSB2aWV3c1t2XS5jYW1lcmE7XG4gICAgICBjb25zdCBiYXNlID0gdiAqIFZpZXdXb3JkU2l6ZTtcbiAgICAgIGlmICghY2FtZXJhLl9pc0FsaXZlKSB7XG4gICAgICAgIC8vIEEgZGVhZCBjYW1lcmEgZG9lcyBub3QgY3VsbCAoaXRzIGJ1bmRsZXMgYXJlIGRyb3BwZWQgd2l0aCB0aGUgY2FtZXJhKS5cbiAgICAgICAgZGF0YVtiYXNlXSA9IDA7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY2FtZXJhLnVwZGF0ZUZydXN0dW0oKTtcbiAgICAgIGNvbnN0IGZydXN0dW0gPSBjYW1lcmEuZnJ1c3R1bTtcbiAgICAgIGRhdGFbYmFzZV0gPSAxO1xuICAgICAgZGF0YVtiYXNlICsgMV0gPSAwO1xuICAgICAgZGF0YVtiYXNlICsgMl0gPSAwO1xuICAgICAgZGF0YVtiYXNlICsgM10gPSAwO1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCA2OyBpKyspIHtcbiAgICAgICAgY29uc3QgcGxhbmUgPSBmcnVzdHVtLmdldFBsYW5lKGkpLl92O1xuICAgICAgICBjb25zdCBwID0gYmFzZSArIDQgKyBpICogNDtcbiAgICAgICAgZGF0YVtwXSA9IHBsYW5lWzBdO1xuICAgICAgICBkYXRhW3AgKyAxXSA9IHBsYW5lWzFdO1xuICAgICAgICBkYXRhW3AgKyAyXSA9IHBsYW5lWzJdO1xuICAgICAgICBkYXRhW3AgKyAzXSA9IHBsYW5lWzNdO1xuICAgICAgfVxuICAgICAgY29uc3QgY29ybmVycyA9IGZydXN0dW0uY29ybmVycztcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgODsgaSsrKSB7XG4gICAgICAgIGNvbnN0IGNvcm5lciA9IGNvcm5lcnNbaV0uX3Y7XG4gICAgICAgIGNvbnN0IHAgPSBiYXNlICsgMjggKyBpICogNDtcbiAgICAgICAgZGF0YVtwXSA9IGNvcm5lclswXTtcbiAgICAgICAgZGF0YVtwICsgMV0gPSBjb3JuZXJbMV07XG4gICAgICAgIGRhdGFbcCArIDJdID0gY29ybmVyWzJdO1xuICAgICAgICBkYXRhW3AgKyAzXSA9IDE7XG4gICAgICB9XG4gICAgfVxuICAgIGNvbnN0IHVzZWRMZW5ndGggPSB2aWV3Q291bnQgKiBWaWV3V29yZFNpemU7XG4gICAgY29uc3QgdXBsb2FkZWQgPSB0aGlzLl9fdXBsb2FkZWRWaWV3c0YzMjtcbiAgICBsZXQgY2hhbmdlZCA9IHJlc2l6ZWQ7XG4gICAgaWYgKCFjaGFuZ2VkKSB7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IHVzZWRMZW5ndGg7IGkrKykge1xuICAgICAgICBpZiAoZGF0YVtpXSAhPT0gdXBsb2FkZWRbaV0pIHtcbiAgICAgICAgICBjaGFuZ2VkID0gdHJ1ZTtcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgICBpZiAoY2hhbmdlZCkge1xuICAgICAgdGhpcy5fX2RldmljZS5xdWV1ZS53cml0ZUJ1ZmZlcih0aGlzLl9fdmlld3NCdWZmZXIhLCAwLCBkYXRhLCAwLCB1c2VkTGVuZ3RoKTtcbiAgICAgIHVwbG9hZGVkLnNldChkYXRhLnN1YmFycmF5KDAsIHVzZWRMZW5ndGgpKTtcbiAgICB9XG4gICAgcmV0dXJuIGNoYW5nZWQ7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBQSxTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLDJCQUEyQjtBQUNwQyxTQUFTLGlCQUFpQjtBQUMxQixTQUFTLFlBQVk7QUFJckIsU0FBUyxpQkFBaUI7QUFDMUI7QUFBQSxFQUVFO0FBQUEsRUFFQTtBQUFBLE9BQ0s7QUFFUCxTQUFTLGdCQUFnQixjQUFjLGtCQUFrQixtQkFBbUI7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CiAgIm5hbWVzIjogWyJfX3BhcmFtc0FycmF5IiwgIl9fdmlld3NDYXBhY2l0eSIsICJfX3ZpZXdzRjMyIiwgIl9fdXBsb2FkZWRWaWV3c0YzMiIsICJfX3JlY29yZHNEaXJ0eSIsICJfX2dyb3Vwc0RpcnR5IiwgIl9fZHJhd0dyb3Vwc0RpcnR5IiwgIl9fYXJnc0RpcnR5IiwgIl9fY2h1bmtzRGlydHkiLCAiX19ncm91cFZlcnRleFJhbmdlcyIsICJfX3ZpZXdzIiwgIl9fdmlld0luZGV4T2ZDYW1lcmEiLCAiX19pbnB1dHNEaXJ0eSIsICJfX2xhc3RQb3NpdGlvblVwZGF0ZVZlcnNpb24iLCAiX19sYXN0RW5jb2RlZFJlZ2lzdHJ5VmVyc2lvbiIsICJfX2RldmljZSIsICJfX3JlZ2lzdHJ5IiwgIl9fZGVmb3JtZXIiLCAiX19wYXNzZXMiLCAiX19wYXJhbXNCdWZmZXIiLCAiX19jcmVhdGVUYWJsZXMiLCAiX19nZXRPckNyZWF0ZVZpZXciLCAiX192aXNpYmxlSWRzQnVmZmVyIiwgIl9fd3JpdGVHcm91cCIsICJfX2FyZ3NVMzIiLCAiX19kcmF3R3JvdXBzVTMyIiwgIl9fYXJnc0J1ZmZlciIsICJfX3VwZGF0ZVZpZXdzIiwgIl9fcmVmcmVzaENoYW5nZWRCb3VuZHMiLCAiX19jdWxsQmluZEdyb3VwU3RvcmFnZUJ1ZmZlciIsICJfX3VwbG9hZERpcnR5IiwgIl9fcmVjb3Jkc0J1ZmZlciIsICJfX3JlY29yZHNVMzIiLCAiX19ncm91cHNCdWZmZXIiLCAiX19ncm91cHNVMzIiLCAiX19jaHVua3NCdWZmZXIiLCAiX19jaHVua3NVMzIiLCAiX19kcmF3R3JvdXBzQnVmZmVyIiwgIl9fY3VsbEJpbmRHcm91cEJvdW5kc0J1ZmZlciIsICJfX2NyZWF0ZUJpbmRHcm91cCIsICJfX3ZpZXdzQnVmZmVyIiwgIl9fc2NyYXRjaElkc0J1ZmZlciIsICJfX2NodW5rQ291bnRzQnVmZmVyIiwgIl9fY2h1bmtPZmZzZXRzQnVmZmVyIiwgIl9fdmlzaWJsZUNvdW50c0J1ZmZlciIsICJfX2dldEdyb3duQ2FwYWNpdGllcyIsICJfX2Rlc3Ryb3lUYWJsZXMiLCAiX19yZWNvcmRzQXJyYXlCdWZmZXIiLCAiX19yZWNvcmRzRjMyIiwgIl9fcmVzZXRCaW5kR3JvdXBzIl0KfQo=
