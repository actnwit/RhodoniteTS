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
    this.IK = new Uint32Array(ParamsByteSize / 4);
    this.YJ = 0;
    this.AK = new Float32Array(0);
    this.BK = new Float32Array(0);
    this.rK = new DirtySpan();
    this.dK = new DirtySpan();
    this.eK = new DirtySpan();
    this.wK = new DirtySpan();
    this.fK = new DirtySpan();
    /**
     * The live group of each group slot, with the vertex buffer range of its visible instances and the source of its
     * records. `positionUpdateCount` is the mesh's `primitivePositionUpdateCount` the local AABB was written for.
     */
    this.ZJ = [];
    this.xK = [];
    this.CK = /* @__PURE__ */ new Map();
    this.gK = true;
    /** `Mesh._primitivePositionUpdateVersion` when the records were last revalidated. */
    this.DK = -1;
    this.EK = -1;
    this.PI = device;
    this.TJ = new GpuCullingRegistry(InitialCapacities);
    this.UJ = new WebGpuVertexDeformer(device);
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
    this.iK = {
      cull: createStage("cullChunks", cullChunksWgsl, "cullChunks", [r, u, r, r, r, r, w, w, r]),
      prefix: createStage("prefixGroups", prefixGroupsWgsl, "prefixGroups", [u, r, r, w, w]),
      scatter: createStage("scatter", scatterWgsl, "scatter", [u, r, r, r, r, r, w]),
      finalize: createStage("finalize", finalizeWgsl, "finalize", [u, r, r, w])
    };
    this.VJ = device.createBuffer({
      label: "GpuCulling.params",
      size: ParamsByteSize,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
    });
    this.FK(InitialCapacities);
  }
  /** The bookkeeping of the allocations (exposed for tests and statistics). */
  get registry() {
    return this.TJ;
  }
  /** The vertex deformation of the deformed meshes (exposed for tests and statistics). */
  get deformer() {
    return this.UJ;
  }
  /** The deformed vertices, bound at group 0, binding 4 of the draws (see processGeometry). */
  get deformedVerticesBuffer() {
    return this.UJ.deformedVerticesBuffer;
  }
  /** Starts a render bundle recording. See GpuCullingRegistry.beginRecording. */
  beginRecording() {
    this.TJ.beginRecording();
  }
  /** Whether a render bundle recording is in progress. */
  get isRecording() {
    return this.TJ.isRecording;
  }
  /** Finishes a render bundle recording. See GpuCullingRegistry.finishRecording. */
  finishRecording(bundleKey) {
    this.TJ.finishRecording(bundleKey);
  }
  /** Drops the render bundle recording in progress. See GpuCullingRegistry.abortRecording. */
  abortRecording() {
    this.TJ.abortRecording();
  }
  /** Retires the allocations of a cached render bundle (the bundle is dropped). */
  retireBundle(bundleKey) {
    this.TJ.retireBundle(bundleKey);
  }
  /** Retires the allocations of all the cached render bundles (the bundle cache is cleared). */
  retireAllBundles() {
    this.TJ.retireAllBundles();
  }
  /**
   * Marks the inputs of the culling (the GPU instance data: transforms, visibility, cameras) as changed, so the
   * next `encode` dispatches the culling.
   */
  markInputsDirty() {
    this.gK = true;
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
    const registry = this.TJ;
    if (!registry.isRecording) {
      return void 0;
    }
    const entityInfo = mesh._variationEntityInfo;
    const instanceCount = mesh.meshEntitiesInner.length;
    if (entityInfo === void 0 || entityInfo.length !== instanceCount * 4 || instanceCount === 0) {
      return void 0;
    }
    const viewIndex = this.JK(engine, cameraSID);
    if (viewIndex < 0) {
      return void 0;
    }
    const group = registry.getOrAllocateGroup(mesh, viewIndex, instanceCount);
    if (group === void 0) {
      return void 0;
    }
    let groupEntry = this.ZJ[group.index];
    if (groupEntry === void 0 || groupEntry.group !== group) {
      const needsDeformation = mesh._needsComputeDeformation;
      const deform = needsDeformation ? this.UJ.acquire(engine, mesh, entityInfo) : void 0;
      groupEntry = {
        group,
        range: {
          buffer: this.kK,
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
      this.ZJ[group.index] = groupEntry;
      this.GK(engine, mesh, group, entityInfo, deform);
    }
    if (groupEntry.isDeformFailed) {
      return void 0;
    }
    let deformedVertexOffset;
    if (groupEntry.deform !== void 0) {
      deformedVertexOffset = this.UJ.getPrimitiveOffset(groupEntry.deform, primitive);
      if (deformedVertexOffset === void 0) {
        return void 0;
      }
    }
    const slot = registry.allocateDraw();
    if (slot < 0) {
      return void 0;
    }
    const args = this.vK;
    const argsBase = slot * ArgsWordSize;
    args[argsBase] = elementCount;
    args[argsBase + 1] = 0;
    args[argsBase + 2] = 0;
    args[argsBase + 3] = 0;
    args[argsBase + 4] = 0;
    this.wK.add(slot, slot + 1);
    this.qK[slot] = group.index;
    this.eK.add(slot, slot + 1);
    return {
      instanceVertexBuffer: groupEntry.range,
      indirectBuffer: this.$J,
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
    const registry = this.TJ;
    const groupCount = registry.groupHighWater;
    const drawCount = registry.drawHighWater;
    if (storageBuffer == null || groupCount === 0) {
      return void 0;
    }
    const viewsChanged = this.KK();
    const positionUpdateVersion = Mesh._primitivePositionUpdateVersion;
    if (positionUpdateVersion !== this.DK) {
      this.DK = positionUpdateVersion;
      this.LK();
    }
    const deformer = this.UJ;
    deformer.refresh();
    const needsDeformation = deformer.hasEntries && (this.gK || deformer.isChanged || this._J !== storageBuffer);
    if (!this.gK && !needsDeformation && this.rK.isEmpty && !viewsChanged && registry.version === this.EK && this._J === storageBuffer) {
      return void 0;
    }
    this.gK = false;
    this.EK = registry.version;
    const device = this.PI;
    this.hK(this.jK, this.uK, this.rK, RecordWordSize);
    this.hK(this.XJ, this.pK, this.dK, GroupByteSize / 4);
    this.hK(this.aK, this.cK, this.fK, ChunkByteSize / 4);
    this.hK(this.mK, this.qK, this.eK, 1);
    this.hK(this.$J, this.vK, this.wK, ArgsWordSize);
    const chunkCount = registry.chunkHighWater;
    const chunksPerRow = Math.max(1, Math.min(chunkCount, MaxWorkgroupsPerDimension));
    const params = this.IK;
    params[0] = groupCount;
    params[1] = drawCount;
    params[2] = chunkCount;
    params[3] = chunksPerRow;
    device.queue.writeBuffer(this.VJ, 0, params);
    const passes = this.iK;
    if (passes.cull.bindGroup == null || this._J !== storageBuffer || this.yK !== deformer.boundsBuffer) {
      passes.cull.bindGroup = this.sK(passes.cull, [
        storageBuffer,
        this.VJ,
        this.jK,
        this.XJ,
        this.WJ,
        this.aK,
        this.oK,
        this.bK,
        deformer.boundsBuffer
      ]);
      this._J = storageBuffer;
      this.yK = deformer.boundsBuffer;
    }
    (_b = (_a = passes.prefix).bindGroup) != null ? _b : _a.bindGroup = this.sK(passes.prefix, [
      this.VJ,
      this.XJ,
      this.bK,
      this.nK,
      this.lK
    ]);
    (_d = (_c = passes.scatter).bindGroup) != null ? _d : _c.bindGroup = this.sK(passes.scatter, [
      this.VJ,
      this.XJ,
      this.aK,
      this.bK,
      this.nK,
      this.oK,
      this.kK
    ]);
    (_f = (_e = passes.finalize).bindGroup) != null ? _f : _e.bindGroup = this.sK(passes.finalize, [
      this.VJ,
      this.lK,
      this.mK,
      this.$J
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
  sK(stage, buffers) {
    return this.PI.createBindGroup({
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
    const registry = this.TJ;
    const released = registry.releaseRetired();
    if (released !== void 0) {
      const groups = this.pK;
      for (const group of released.groups) {
        groups[group.index * 4 + 1] = 0;
        this.dK.add(group.index, group.index + 1);
        const chunks = this.cK;
        for (let k = 0; k < group.chunkCount; k++) {
          chunks[(group.chunkRange.offset + k) * 2] = InvalidGroup;
          chunks[(group.chunkRange.offset + k) * 2 + 1] = 0;
        }
        this.fK.add(group.chunkRange.offset, group.chunkRange.offset + group.chunkCount);
        const groupEntry = this.ZJ[group.index];
        if ((groupEntry == null ? void 0 : groupEntry.group) === group) {
          if (groupEntry.deform !== void 0) {
            this.UJ.release(groupEntry.deform);
          }
          this.ZJ[group.index] = void 0;
        }
      }
      const drawGroups = this.qK;
      for (const draw of released.draws) {
        drawGroups[draw] = InvalidGroup;
        this.eK.add(draw, draw + 1);
      }
    }
    const deformer = this.UJ;
    const cullingCapacities = this.MK();
    const deformCapacities = deformer.getGrownCapacities();
    if (cullingCapacities === void 0 && deformCapacities === void 0 && !deformer.isResetRequested) {
      return false;
    }
    const capacities = cullingCapacities != null ? cullingCapacities : { ...registry.capacities };
    this.HK();
    this.FK(capacities);
    registry.reset(capacities);
    deformer.reset(deformCapacities != null ? deformCapacities : { ...deformer.capacities });
    this.ZJ.length = 0;
    this.gK = true;
    return true;
  }
  /**
   * The capacities the culling tables must grow to after an allocation failed, or undefined when they did not
   * overflow or cannot grow (the device limits are reached).
   */
  MK() {
    const registry = this.TJ;
    if (!registry.isOverflowed) {
      return void 0;
    }
    const required = registry.requiredCapacities;
    const current = registry.capacities;
    const limits = this.PI.limits;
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
    this.HK();
    this.UJ.destroy();
    this.VJ.destroy();
    (_a = this.WJ) == null ? void 0 : _a.destroy();
    this.WJ = void 0;
  }
  FK(capacities) {
    const device = this.PI;
    const usage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;
    this.jK = device.createBuffer({
      label: "GpuCulling.records",
      size: capacities.instances * RecordByteSize,
      usage
    });
    this.XJ = device.createBuffer({
      label: "GpuCulling.groups",
      size: capacities.groups * GroupByteSize,
      usage
    });
    this.lK = device.createBuffer({
      label: "GpuCulling.visibleCounts",
      size: capacities.groups * 4,
      usage: GPUBufferUsage.STORAGE
    });
    this.mK = device.createBuffer({
      label: "GpuCulling.drawGroups",
      size: capacities.draws * 4,
      usage
    });
    this.kK = device.createBuffer({
      label: "GpuCulling.visibleIds",
      size: capacities.instances * InstanceByteSize,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.STORAGE
    });
    this.aK = device.createBuffer({
      label: "GpuCulling.chunks",
      size: capacities.chunks * ChunkByteSize,
      usage
    });
    this.bK = device.createBuffer({
      label: "GpuCulling.chunkCounts",
      size: capacities.chunks * 4,
      usage: GPUBufferUsage.STORAGE
    });
    this.nK = device.createBuffer({
      label: "GpuCulling.chunkOffsets",
      size: capacities.chunks * 4,
      usage: GPUBufferUsage.STORAGE
    });
    this.oK = device.createBuffer({
      label: "GpuCulling.scratchIds",
      size: capacities.instances * InstanceByteSize,
      usage: GPUBufferUsage.STORAGE
    });
    this.$J = device.createBuffer({
      label: "GpuCulling.args",
      size: capacities.draws * GpuCullingArgsByteSize,
      // COPY_SRC lets tests and tools read back the culled instance counts.
      usage: GPUBufferUsage.INDIRECT | GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC
    });
    this.tK = new ArrayBuffer(capacities.instances * RecordByteSize);
    this.uK = new Uint32Array(this.tK);
    this.zK = new Float32Array(this.tK);
    this.pK = new Uint32Array(capacities.groups * 4);
    this.qK = new Uint32Array(capacities.draws).fill(InvalidGroup);
    this.vK = new Uint32Array(capacities.draws * ArgsWordSize);
    this.cK = new Uint32Array(capacities.chunks * 2);
    for (let i = 0; i < capacities.chunks; i++) {
      this.cK[i * 2] = InvalidGroup;
    }
    this.rK.clear();
    this.dK.clear();
    this.dK.add(0, capacities.groups);
    this.eK.clear();
    this.eK.add(0, capacities.draws);
    this.wK.clear();
    this.fK.clear();
    this.fK.add(0, capacities.chunks);
    this.NK();
  }
  NK() {
    const passes = this.iK;
    passes.cull.bindGroup = void 0;
    passes.prefix.bindGroup = void 0;
    passes.scatter.bindGroup = void 0;
    passes.finalize.bindGroup = void 0;
    this._J = void 0;
  }
  HK() {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
    (_a = this.jK) == null ? void 0 : _a.destroy();
    (_b = this.XJ) == null ? void 0 : _b.destroy();
    (_c = this.lK) == null ? void 0 : _c.destroy();
    (_d = this.mK) == null ? void 0 : _d.destroy();
    (_e = this.kK) == null ? void 0 : _e.destroy();
    (_f = this.$J) == null ? void 0 : _f.destroy();
    (_g = this.aK) == null ? void 0 : _g.destroy();
    (_h = this.bK) == null ? void 0 : _h.destroy();
    (_i = this.nK) == null ? void 0 : _i.destroy();
    (_j = this.oK) == null ? void 0 : _j.destroy();
  }
  hK(buffer, mirror, dirty, wordsPerSlot) {
    if (dirty.isEmpty) {
      return;
    }
    const begin = dirty.begin * wordsPerSlot;
    const end = Math.min(dirty.end * wordsPerSlot, mirror.length);
    this.PI.queue.writeBuffer(buffer, begin * 4, mirror, begin, end - begin);
    dirty.clear();
  }
  /**
   * Rewrites the records of the groups whose mesh vertex positions were updated after the records were written
   * (the local AABB changed while the render bundles stayed valid).
   */
  LK() {
    const entries = this.ZJ;
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (entry === void 0 || entry.mesh.primitivePositionUpdateCount === entry.positionUpdateCount) {
        continue;
      }
      entry.positionUpdateCount = entry.mesh.primitivePositionUpdateCount;
      this.GK(entry.engine, entry.mesh, entry.group, entry.entityInfo, entry.deform);
    }
  }
  /**
   * Writes the group table entry and the per-instance records of a group.
   * The records of a deformed group point to the deformed vertices (instance ids w) and bounding box of each instance.
   */
  GK(engine, mesh, group, entityInfo, deform) {
    var _a, _b, _c, _d, _e;
    const groups = this.pK;
    const g = group.index * 4;
    groups[g] = group.instanceRange.offset;
    groups[g + 1] = group.instanceCount;
    groups[g + 2] = group.viewIndex;
    groups[g + 3] = group.chunkRange.offset;
    this.dK.add(group.index, group.index + 1);
    const chunks = this.cK;
    for (let k = 0; k < group.chunkCount; k++) {
      chunks[(group.chunkRange.offset + k) * 2] = group.index;
      chunks[(group.chunkRange.offset + k) * 2 + 1] = k * GpuCullingChunkSize;
    }
    this.fK.add(group.chunkRange.offset, group.chunkRange.offset + group.chunkCount);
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
    const u32 = this.uK;
    const f32 = this.zK;
    const entities = mesh.meshEntitiesInner;
    const deformer = this.UJ;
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
    this.rK.add(group.instanceRange.offset, group.instanceRange.offset + group.instanceCount);
  }
  JK(engine, cameraSID) {
    if (cameraSID < 0) {
      return -1;
    }
    const camera = engine.componentRepository.getComponent(CameraComponent, cameraSID);
    if (camera == null) {
      return -1;
    }
    let viewIndex = this.CK.get(camera);
    if (viewIndex === void 0) {
      viewIndex = this.xK.length;
      this.xK.push({ camera });
      this.CK.set(camera, viewIndex);
    }
    return viewIndex;
  }
  /**
   * Computes the frusta of the views from their cameras and uploads them when they changed.
   * @returns True when a view changed
   */
  KK() {
    var _a;
    const views = this.xK;
    const viewCount = views.length;
    if (viewCount === 0) {
      return false;
    }
    let resized = false;
    if (this.WJ == null || this.YJ < viewCount) {
      (_a = this.WJ) == null ? void 0 : _a.destroy();
      this.YJ = Math.max(8, this.YJ * 2, viewCount);
      this.WJ = this.PI.createBuffer({
        label: "GpuCulling.views",
        size: this.YJ * ViewByteSize,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
      });
      this.AK = new Float32Array(this.YJ * ViewWordSize);
      this.BK = new Float32Array(this.YJ * ViewWordSize);
      this.iK.cull.bindGroup = void 0;
      resized = true;
    }
    const data = this.AK;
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
    const uploaded = this.BK;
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
      this.PI.queue.writeBuffer(this.WJ, 0, data, 0, usedLength);
      uploaded.set(data.subarray(0, usedLength));
    }
    return changed;
  }
};
export {
  GpuCullingArgsByteSize,
  WebGpuGpuCulling
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdwdS9ncHVEcml2ZW4vV2ViR3B1R3B1Q3VsbGluZy50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHsgQ2FtZXJhQ29tcG9uZW50IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL0NhbWVyYS9DYW1lcmFDb21wb25lbnQnO1xuaW1wb3J0IHsgU2NlbmVHcmFwaENvbXBvbmVudCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9TY2VuZUdyYXBoL1NjZW5lR3JhcGhDb21wb25lbnQnO1xuaW1wb3J0IHsgQ29tcG9uZW50IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb3JlL0NvbXBvbmVudCc7XG5pbXBvcnQgeyBNZXNoIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9nZW9tZXRyeS9NZXNoJztcbmltcG9ydCB0eXBlIHsgUHJpbWl0aXZlIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9nZW9tZXRyeS9QcmltaXRpdmUnO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVHcHVUaW1lciB9IGZyb20gJy4uL2ZyYW1lL1dlYkdwdUdwdVRpbWVyJztcbmltcG9ydCB7IERpcnR5U3BhbiB9IGZyb20gJy4uL3Jlc291cmNlcy9EaXJ0eVNwYW4nO1xuaW1wb3J0IHtcbiAgdHlwZSBHcHVDdWxsaW5nQ2FwYWNpdGllcyxcbiAgR3B1Q3VsbGluZ0NodW5rU2l6ZSxcbiAgdHlwZSBHcHVDdWxsaW5nR3JvdXAsXG4gIEdwdUN1bGxpbmdSZWdpc3RyeSxcbn0gZnJvbSAnLi9HcHVDdWxsaW5nUmVnaXN0cnknO1xuaW1wb3J0IHR5cGUgeyBHcHVEZWZvcm1FbnRyeSB9IGZyb20gJy4vR3B1RGVmb3JtUmVnaXN0cnknO1xuaW1wb3J0IHsgY3VsbENodW5rc1dnc2wsIGZpbmFsaXplV2dzbCwgcHJlZml4R3JvdXBzV2dzbCwgc2NhdHRlcldnc2wgfSBmcm9tICcuL1dlYkdwdUdwdUN1bGxpbmdTaGFkZXJzJztcbmltcG9ydCB7IHR5cGUgR3B1RGVmb3JtTW9ycGhCdWZmZXJzLCBXZWJHcHVWZXJ0ZXhEZWZvcm1lciB9IGZyb20gJy4vV2ViR3B1VmVydGV4RGVmb3JtZXInO1xuXG5jb25zdCBXb3JrZ3JvdXBTaXplID0gNjQ7XG5jb25zdCBNYXhXb3JrZ3JvdXBzUGVyRGltZW5zaW9uID0gNjU1MzU7XG4vKiogVGhlIGJ5dGUgc2l6ZSBvZiBhIEN1bGxSZWNvcmQuICovXG5jb25zdCBSZWNvcmRCeXRlU2l6ZSA9IDY0O1xuY29uc3QgUmVjb3JkV29yZFNpemUgPSBSZWNvcmRCeXRlU2l6ZSAvIDQ7XG4vKiogVGhlIGJ5dGUgc2l6ZSBvZiBhIEN1bGxHcm91cC4gKi9cbmNvbnN0IEdyb3VwQnl0ZVNpemUgPSAxNjtcbi8qKiBUaGUgYnl0ZSBzaXplIG9mIGEgQ3VsbFZpZXcgKDEgaGVhZGVyICsgNiBwbGFuZXMgKyA4IGNvcm5lcnMpLiAqL1xuY29uc3QgVmlld1dvcmRTaXplID0gMTUgKiA0O1xuY29uc3QgVmlld0J5dGVTaXplID0gVmlld1dvcmRTaXplICogNDtcbi8qKiBUaGUgYnl0ZSBzaXplIG9mIHRoZSBpbmRpcmVjdCBhcmd1bWVudHMgb2YgYSBkcmF3IChkcmF3SW5kZXhlZEluZGlyZWN0IHVzZXMgNSB1MzIsIGRyYXdJbmRpcmVjdCA0IHUzMikuICovXG5leHBvcnQgY29uc3QgR3B1Q3VsbGluZ0FyZ3NCeXRlU2l6ZSA9IDIwO1xuY29uc3QgQXJnc1dvcmRTaXplID0gR3B1Q3VsbGluZ0FyZ3NCeXRlU2l6ZSAvIDQ7XG4vKiogVGhlIGJ5dGUgc2l6ZSBvZiBhIHZpc2libGUgaW5zdGFuY2UgKHRoZSBpbnN0YW5jZSB2YXJpYXRpb24gZGF0YSwgdWludDMyeDQpLiAqL1xuY29uc3QgSW5zdGFuY2VCeXRlU2l6ZSA9IDE2O1xuY29uc3QgUGFyYW1zQnl0ZVNpemUgPSAxNjtcbmNvbnN0IEludmFsaWRHcm91cCA9IDB4ZmZmZmZmZmY7XG5jb25zdCBGbGFnQWx3YXlzVmlzaWJsZSA9IDE7XG5jb25zdCBGbGFnRGVmb3JtZWQgPSAyO1xuXG4vKiogVGhlIGJ5dGUgc2l6ZSBvZiBhIGNodW5rIHRhYmxlIGVudHJ5IChncm91cCBpbmRleCwgZmlyc3QgaW5zdGFuY2UgaW4gdGhlIGdyb3VwKS4gKi9cbmNvbnN0IENodW5rQnl0ZVNpemUgPSA4O1xuXG5jb25zdCBJbml0aWFsQ2FwYWNpdGllczogR3B1Q3VsbGluZ0NhcGFjaXRpZXMgPSB7IGluc3RhbmNlczogODE5MiwgZ3JvdXBzOiAyMDQ4LCBkcmF3czogNDA5NiwgY2h1bmtzOiA0MDk2IH07XG5cbi8qKiBBbiBpbmRpcmVjdCBkcmF3IHJlZ2lzdGVyZWQgZm9yIEdQVSBjdWxsaW5nLiAqL1xuZXhwb3J0IGludGVyZmFjZSBHcHVDdWxsZWREcmF3IHtcbiAgLyoqIFRoZSByYW5nZSBvZiB0aGUgdmlzaWJsZSBpbnN0YW5jZSBidWZmZXIgdG8gYmluZCBhcyB0aGUgaW5zdGFuY2UgdmVydGV4IGJ1ZmZlciAoc2xvdCAwKS4gKi9cbiAgcmVhZG9ubHkgaW5zdGFuY2VWZXJ0ZXhCdWZmZXI6IHsgYnVmZmVyOiBHUFVCdWZmZXI7IG9mZnNldDogbnVtYmVyOyBzaXplOiBudW1iZXIgfTtcbiAgLyoqIFRoZSBpbmRpcmVjdCBidWZmZXIgb2YgdGhlIGRyYXcuICovXG4gIHJlYWRvbmx5IGluZGlyZWN0QnVmZmVyOiBHUFVCdWZmZXI7XG4gIC8qKiBUaGUgYnl0ZSBvZmZzZXQgb2YgdGhlIGRyYXcncyBhcmd1bWVudHMgaW4gYGluZGlyZWN0QnVmZmVyYC4gKi9cbiAgcmVhZG9ubHkgaW5kaXJlY3RPZmZzZXQ6IG51bWJlcjtcbiAgLyoqXG4gICAqIEZvciBhIG1lc2ggZGVmb3JtZWQgYnkgdGhlIGNvbXB1dGUgc2hhZGVyIChXZWJHcHVWZXJ0ZXhEZWZvcm1lcik6IHRoZSBpbmRleCBvZiB0aGUgZmlyc3QgZGVmb3JtZWQgdmVydGV4IG9mIHRoZVxuICAgKiBwcmltaXRpdmUgYW1vbmcgdGhlIGRlZm9ybWVkIHZlcnRpY2VzIG9mIGFuIGluc3RhbmNlIChgVW5pZm9ybURyYXdQYXJhbWV0ZXJzLmRlZm9ybWVkVmVydGV4T2Zmc2V0YCkuXG4gICAqL1xuICByZWFkb25seSBkZWZvcm1lZFZlcnRleE9mZnNldD86IG51bWJlcjtcbn1cblxuLyoqIEEgY29tcHV0ZSBwaXBlbGluZSBvZiB0aGUgY3VsbGluZyBhbmQgaXRzIGJpbmQgZ3JvdXAuICovXG50eXBlIENvbXB1dGVTdGFnZSA9IHtcbiAgbGF5b3V0OiBHUFVCaW5kR3JvdXBMYXlvdXQ7XG4gIHBpcGVsaW5lOiBHUFVDb21wdXRlUGlwZWxpbmU7XG4gIGJpbmRHcm91cD86IEdQVUJpbmRHcm91cDtcbn07XG5cbi8qKiBUaGUgdmlldyAoY2FtZXJhKSBhIGdyb3VwIGlzIGN1bGxlZCB3aXRoLiAqL1xudHlwZSBDdWxsVmlldyA9IHtcbiAgY2FtZXJhOiBDYW1lcmFDb21wb25lbnQ7XG59O1xuXG4vKipcbiAqIEdQVS1kcml2ZW4gZnJ1c3R1bSBjdWxsaW5nIG9mIHRoZSBpbnN0YW5jZXMgZm9yIFdlYkdQVSwgd2l0aCBpbmRpcmVjdCBkcmF3cyByZWNvcmRlZCBpbiByZW5kZXIgYnVuZGxlcy5cbiAqXG4gKiBUaGlzIGZvbGxvd3MgdGhlIFwib2JqZWN0IGN1bGxpbmdcIiBwYXR0ZXJuIG9mIHRoZSByZW5kZXIgYnVuZGxlIGJlc3QgcHJhY3RpY2VzICh0b2ppLmRldik6IHRoZSBidW5kbGVzIHJlY29yZCBvbmVcbiAqIGluZGlyZWN0IGRyYXcgcGVyIHByaW1pdGl2ZSB3aXRoIGZpeGVkIGJpbmRpbmdzLCBhbmQgb25lIGNvbXB1dGUgcGFzcyBwZXIgZnJhbWUgZGVjaWRlcyBob3cgbWFueSBpbnN0YW5jZXMgZWFjaFxuICogZHJhdyByZW5kZXJzLiBUaGUgYnVuZGxlcyB0aGVyZWZvcmUgZG8gbm90IGNoYW5nZSB3aGVuIHRoZSBjYW1lcmEgbW92ZXMgb3IgdGhlIHZpc2libGUgc2V0IGNoYW5nZXMuXG4gKlxuICogLSBXaGlsZSBhIGJ1bmRsZSBpcyByZWNvcmRlZCwgYHJlZ2lzdGVyRHJhd2AgYWxsb2NhdGVzIGEgY3VsbCBncm91cCBwZXIgbWVzaCBhbmQgdmlldywgd3JpdGVzIHRoZSBwZXItaW5zdGFuY2VcbiAqICAgcmVjb3JkcyAoaW5zdGFuY2UgZGF0YSwgbG9jYWwgQUFCQiBhbmQgdGhlIHN0b3JhZ2UgaW5kaWNlcyBvZiB0aGUgdHJhbnNmb3JtKSBhbmQgYW4gaW5kaXJlY3QgZHJhdyBzbG90LlxuICogICBUaGUgZHJhdyBiaW5kcyB0aGUgZ3JvdXAncyByYW5nZSBvZiB0aGUgdmlzaWJsZSBpbnN0YW5jZSBidWZmZXIgYXMgdGhlIGluc3RhbmNlIHZlcnRleCBidWZmZXIsIHdoaWNoIGhhcyB0aGVcbiAqICAgc2FtZSBsYXlvdXQgYXMgdGhlIG1lc2gncyB2YXJpYXRpb24gVkJPLCBzbyB0aGUgdmVydGV4IHNoYWRlcnMgZG8gbm90IGNoYW5nZS5cbiAqIC0gYGVuY29kZWAgKGZyb20gZmx1c2gpIHVwbG9hZHMgdGhlIGNoYW5nZWQgdGFibGVzIGFuZCB0aGUgdmlldyBmcnVzdGEgYW5kIHJlY29yZHMgdGhlIGNvbXB1dGUgcGFzcywgd2hlbiBhbnl0aGluZ1xuICogICBjaGFuZ2VkIHNpbmNlIHRoZSBsYXN0IG9uZS4gVGhlIGNvbW1hbmQgYnVmZmVyIGlzIHN1Ym1pdHRlZCBiZWZvcmUgdGhlIGZyYW1lJ3MgcmVuZGVyIGNvbW1hbmRzLlxuICogLSBgYWZ0ZXJTdWJtaXRgIHJlbGVhc2VzIHRoZSBhbGxvY2F0aW9ucyBvZiB0aGUgYnVuZGxlcyB0aGF0IHdlcmUgZHJvcHBlZCwgYW5kIGdyb3dzIHRoZSBidWZmZXJzIHdoZW4gYW5cbiAqICAgYWxsb2NhdGlvbiBmYWlsZWQgKHRoZSBmYWlsZWQgZHJhd3Mgd2VyZSBkcmF3biB3aXRob3V0IGN1bGxpbmcpLiBHcm93aW5nIHJlcGxhY2VzIHRoZSBidWZmZXJzIGJvdW5kIGluIHRoZVxuICogICBidW5kbGVzLCBzbyB0aGUgY2FsbGVyIG11c3QgY2xlYXIgdGhlIGJ1bmRsZSBjYWNoZSB0aGVuLlxuICovXG5leHBvcnQgY2xhc3MgV2ViR3B1R3B1Q3VsbGluZyB7XG4gIHByaXZhdGUgX19kZXZpY2U6IEdQVURldmljZTtcbiAgcHJpdmF0ZSBfX3JlZ2lzdHJ5OiBHcHVDdWxsaW5nUmVnaXN0cnk7XG4gIHByaXZhdGUgX19wYXNzZXM6IHtcbiAgICBjdWxsOiBDb21wdXRlU3RhZ2U7XG4gICAgcHJlZml4OiBDb21wdXRlU3RhZ2U7XG4gICAgc2NhdHRlcjogQ29tcHV0ZVN0YWdlO1xuICAgIGZpbmFsaXplOiBDb21wdXRlU3RhZ2U7XG4gIH07XG4gIC8qKiBUaGUgc3RvcmFnZSBidWZmZXIgb2YgdGhlIEdQVSBpbnN0YW5jZSBkYXRhIGJvdW5kIGluIHRoZSBjdWxsIGJpbmQgZ3JvdXAuICovXG4gIHByaXZhdGUgX19jdWxsQmluZEdyb3VwU3RvcmFnZUJ1ZmZlcj86IEdQVUJ1ZmZlcjtcbiAgLyoqIFRoZSBkZWZvcm1lZCBib3VuZGluZyBib3ggYnVmZmVyIGJvdW5kIGluIHRoZSBjdWxsIGJpbmQgZ3JvdXAuICovXG4gIHByaXZhdGUgX19jdWxsQmluZEdyb3VwQm91bmRzQnVmZmVyPzogR1BVQnVmZmVyO1xuICAvKiogVGhlIHZlcnRleCBkZWZvcm1hdGlvbiAoc2tpbm5pbmcsIGJsZW5kIHNoYXBlcykgb2YgdGhlIGRlZm9ybWVkIG1lc2hlcyAoQ29uZmlnLmlzQ29tcHV0ZVNraW5uaW5nRW5hYmxlZCkuICovXG4gIHByaXZhdGUgX19kZWZvcm1lcjogV2ViR3B1VmVydGV4RGVmb3JtZXI7XG5cbiAgcHJpdmF0ZSBfX3BhcmFtc0J1ZmZlcjogR1BVQnVmZmVyO1xuICBwcml2YXRlIF9fcGFyYW1zQXJyYXkgPSBuZXcgVWludDMyQXJyYXkoUGFyYW1zQnl0ZVNpemUgLyA0KTtcbiAgcHJpdmF0ZSBfX3JlY29yZHNCdWZmZXIhOiBHUFVCdWZmZXI7XG4gIHByaXZhdGUgX19ncm91cHNCdWZmZXIhOiBHUFVCdWZmZXI7XG4gIHByaXZhdGUgX192aXNpYmxlSWRzQnVmZmVyITogR1BVQnVmZmVyO1xuICBwcml2YXRlIF9fdmlzaWJsZUNvdW50c0J1ZmZlciE6IEdQVUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX2RyYXdHcm91cHNCdWZmZXIhOiBHUFVCdWZmZXI7XG4gIHByaXZhdGUgX19hcmdzQnVmZmVyITogR1BVQnVmZmVyO1xuICBwcml2YXRlIF9fY2h1bmtzQnVmZmVyITogR1BVQnVmZmVyO1xuICBwcml2YXRlIF9fY2h1bmtDb3VudHNCdWZmZXIhOiBHUFVCdWZmZXI7XG4gIHByaXZhdGUgX19jaHVua09mZnNldHNCdWZmZXIhOiBHUFVCdWZmZXI7XG4gIHByaXZhdGUgX19zY3JhdGNoSWRzQnVmZmVyITogR1BVQnVmZmVyO1xuICBwcml2YXRlIF9fdmlld3NCdWZmZXI/OiBHUFVCdWZmZXI7XG4gIHByaXZhdGUgX192aWV3c0NhcGFjaXR5ID0gMDtcblxuICBwcml2YXRlIF9fcmVjb3Jkc0FycmF5QnVmZmVyITogQXJyYXlCdWZmZXI7XG4gIHByaXZhdGUgX19yZWNvcmRzVTMyITogVWludDMyQXJyYXk7XG4gIHByaXZhdGUgX19yZWNvcmRzRjMyITogRmxvYXQzMkFycmF5O1xuICBwcml2YXRlIF9fZ3JvdXBzVTMyITogVWludDMyQXJyYXk7XG4gIHByaXZhdGUgX19kcmF3R3JvdXBzVTMyITogVWludDMyQXJyYXk7XG4gIHByaXZhdGUgX19hcmdzVTMyITogVWludDMyQXJyYXk7XG4gIHByaXZhdGUgX19jaHVua3NVMzIhOiBVaW50MzJBcnJheTtcbiAgcHJpdmF0ZSBfX3ZpZXdzRjMyID0gbmV3IEZsb2F0MzJBcnJheSgwKTtcbiAgcHJpdmF0ZSBfX3VwbG9hZGVkVmlld3NGMzIgPSBuZXcgRmxvYXQzMkFycmF5KDApO1xuXG4gIHByaXZhdGUgX19yZWNvcmRzRGlydHkgPSBuZXcgRGlydHlTcGFuKCk7XG4gIHByaXZhdGUgX19ncm91cHNEaXJ0eSA9IG5ldyBEaXJ0eVNwYW4oKTtcbiAgcHJpdmF0ZSBfX2RyYXdHcm91cHNEaXJ0eSA9IG5ldyBEaXJ0eVNwYW4oKTtcbiAgcHJpdmF0ZSBfX2FyZ3NEaXJ0eSA9IG5ldyBEaXJ0eVNwYW4oKTtcbiAgcHJpdmF0ZSBfX2NodW5rc0RpcnR5ID0gbmV3IERpcnR5U3BhbigpO1xuXG4gIC8qKlxuICAgKiBUaGUgbGl2ZSBncm91cCBvZiBlYWNoIGdyb3VwIHNsb3QsIHdpdGggdGhlIHZlcnRleCBidWZmZXIgcmFuZ2Ugb2YgaXRzIHZpc2libGUgaW5zdGFuY2VzIGFuZCB0aGUgc291cmNlIG9mIGl0c1xuICAgKiByZWNvcmRzLiBgcG9zaXRpb25VcGRhdGVDb3VudGAgaXMgdGhlIG1lc2gncyBgcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVDb3VudGAgdGhlIGxvY2FsIEFBQkIgd2FzIHdyaXR0ZW4gZm9yLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2dyb3VwVmVydGV4UmFuZ2VzOiAoXG4gICAgfCB7XG4gICAgICAgIGdyb3VwOiBHcHVDdWxsaW5nR3JvdXA7XG4gICAgICAgIHJhbmdlOiBHcHVDdWxsZWREcmF3WydpbnN0YW5jZVZlcnRleEJ1ZmZlciddO1xuICAgICAgICBlbmdpbmU6IEVuZ2luZTtcbiAgICAgICAgbWVzaDogTWVzaDtcbiAgICAgICAgZW50aXR5SW5mbzogVWludDMyQXJyYXk7XG4gICAgICAgIHBvc2l0aW9uVXBkYXRlQ291bnQ6IG51bWJlcjtcbiAgICAgICAgLyoqIFRoZSBkZWZvcm1hdGlvbiBvZiB0aGUgaW5zdGFuY2VzLCBmb3IgYSBkZWZvcm1lZCBtZXNoLiAqL1xuICAgICAgICBkZWZvcm06IEdwdURlZm9ybUVudHJ5IHwgdW5kZWZpbmVkO1xuICAgICAgICAvKiogV2hldGhlciB0aGUgbWVzaCBuZWVkcyBhIGRlZm9ybWF0aW9uIHRoYXQgY291bGQgbm90IGJlIGFsbG9jYXRlZCAoaXRzIGRyYXdzIGFyZSBub3QgY3VsbGVkKS4gKi9cbiAgICAgICAgaXNEZWZvcm1GYWlsZWQ6IGJvb2xlYW47XG4gICAgICB9XG4gICAgfCB1bmRlZmluZWRcbiAgKVtdID0gW107XG4gIHByaXZhdGUgX192aWV3czogQ3VsbFZpZXdbXSA9IFtdO1xuICBwcml2YXRlIF9fdmlld0luZGV4T2ZDYW1lcmEgPSBuZXcgTWFwPENhbWVyYUNvbXBvbmVudCwgbnVtYmVyPigpO1xuXG4gIHByaXZhdGUgX19pbnB1dHNEaXJ0eSA9IHRydWU7XG4gIC8qKiBgTWVzaC5fcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVWZXJzaW9uYCB3aGVuIHRoZSByZWNvcmRzIHdlcmUgbGFzdCByZXZhbGlkYXRlZC4gKi9cbiAgcHJpdmF0ZSBfX2xhc3RQb3NpdGlvblVwZGF0ZVZlcnNpb24gPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RFbmNvZGVkUmVnaXN0cnlWZXJzaW9uID0gLTE7XG5cbiAgY29uc3RydWN0b3IoZGV2aWNlOiBHUFVEZXZpY2UpIHtcbiAgICB0aGlzLl9fZGV2aWNlID0gZGV2aWNlO1xuICAgIHRoaXMuX19yZWdpc3RyeSA9IG5ldyBHcHVDdWxsaW5nUmVnaXN0cnkoSW5pdGlhbENhcGFjaXRpZXMpO1xuICAgIC8vIENyZWF0ZWQgdXAgZnJvbnQsIHNvIHRoYXQgdGhlIGRlZm9ybWVkIHZlcnRleCBidWZmZXIgZXhpc3RzIGJlZm9yZSB0aGUgZmlyc3QgZHJhdyBiaW5kcyBncm91cCAwLlxuICAgIHRoaXMuX19kZWZvcm1lciA9IG5ldyBXZWJHcHVWZXJ0ZXhEZWZvcm1lcihkZXZpY2UpO1xuICAgIGNvbnN0IGNyZWF0ZVN0YWdlID0gKGxhYmVsOiBzdHJpbmcsIGNvZGU6IHN0cmluZywgZW50cnlQb2ludDogc3RyaW5nLCB0eXBlczogR1BVQnVmZmVyQmluZGluZ1R5cGVbXSkgPT4ge1xuICAgICAgY29uc3QgbGF5b3V0ID0gZGV2aWNlLmNyZWF0ZUJpbmRHcm91cExheW91dCh7XG4gICAgICAgIGxhYmVsOiBgR3B1Q3VsbGluZy4ke2xhYmVsfWAsXG4gICAgICAgIGVudHJpZXM6IHR5cGVzLm1hcCgodHlwZSwgYmluZGluZykgPT4gKHsgYmluZGluZywgdmlzaWJpbGl0eTogR1BVU2hhZGVyU3RhZ2UuQ09NUFVURSwgYnVmZmVyOiB7IHR5cGUgfSB9KSksXG4gICAgICB9KTtcbiAgICAgIGNvbnN0IHBpcGVsaW5lID0gZGV2aWNlLmNyZWF0ZUNvbXB1dGVQaXBlbGluZSh7XG4gICAgICAgIGxhYmVsOiBgR3B1Q3VsbGluZy4ke2xhYmVsfWAsXG4gICAgICAgIGxheW91dDogZGV2aWNlLmNyZWF0ZVBpcGVsaW5lTGF5b3V0KHsgYmluZEdyb3VwTGF5b3V0czogW2xheW91dF0gfSksXG4gICAgICAgIGNvbXB1dGU6IHsgbW9kdWxlOiBkZXZpY2UuY3JlYXRlU2hhZGVyTW9kdWxlKHsgbGFiZWw6IGBHcHVDdWxsaW5nLiR7bGFiZWx9YCwgY29kZSB9KSwgZW50cnlQb2ludCB9LFxuICAgICAgfSk7XG4gICAgICByZXR1cm4geyBsYXlvdXQsIHBpcGVsaW5lIH0gYXMgQ29tcHV0ZVN0YWdlO1xuICAgIH07XG4gICAgY29uc3QgciA9ICdyZWFkLW9ubHktc3RvcmFnZSc7XG4gICAgY29uc3QgdyA9ICdzdG9yYWdlJztcbiAgICBjb25zdCB1ID0gJ3VuaWZvcm0nO1xuICAgIHRoaXMuX19wYXNzZXMgPSB7XG4gICAgICBjdWxsOiBjcmVhdGVTdGFnZSgnY3VsbENodW5rcycsIGN1bGxDaHVua3NXZ3NsLCAnY3VsbENodW5rcycsIFtyLCB1LCByLCByLCByLCByLCB3LCB3LCByXSksXG4gICAgICBwcmVmaXg6IGNyZWF0ZVN0YWdlKCdwcmVmaXhHcm91cHMnLCBwcmVmaXhHcm91cHNXZ3NsLCAncHJlZml4R3JvdXBzJywgW3UsIHIsIHIsIHcsIHddKSxcbiAgICAgIHNjYXR0ZXI6IGNyZWF0ZVN0YWdlKCdzY2F0dGVyJywgc2NhdHRlcldnc2wsICdzY2F0dGVyJywgW3UsIHIsIHIsIHIsIHIsIHIsIHddKSxcbiAgICAgIGZpbmFsaXplOiBjcmVhdGVTdGFnZSgnZmluYWxpemUnLCBmaW5hbGl6ZVdnc2wsICdmaW5hbGl6ZScsIFt1LCByLCByLCB3XSksXG4gICAgfTtcbiAgICB0aGlzLl9fcGFyYW1zQnVmZmVyID0gZGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICBsYWJlbDogJ0dwdUN1bGxpbmcucGFyYW1zJyxcbiAgICAgIHNpemU6IFBhcmFtc0J5dGVTaXplLFxuICAgICAgdXNhZ2U6IEdQVUJ1ZmZlclVzYWdlLlVOSUZPUk0gfCBHUFVCdWZmZXJVc2FnZS5DT1BZX0RTVCxcbiAgICB9KTtcbiAgICB0aGlzLl9fY3JlYXRlVGFibGVzKEluaXRpYWxDYXBhY2l0aWVzKTtcbiAgfVxuXG4gIC8qKiBUaGUgYm9va2tlZXBpbmcgb2YgdGhlIGFsbG9jYXRpb25zIChleHBvc2VkIGZvciB0ZXN0cyBhbmQgc3RhdGlzdGljcykuICovXG4gIGdldCByZWdpc3RyeSgpOiBHcHVDdWxsaW5nUmVnaXN0cnkge1xuICAgIHJldHVybiB0aGlzLl9fcmVnaXN0cnk7XG4gIH1cblxuICAvKiogVGhlIHZlcnRleCBkZWZvcm1hdGlvbiBvZiB0aGUgZGVmb3JtZWQgbWVzaGVzIChleHBvc2VkIGZvciB0ZXN0cyBhbmQgc3RhdGlzdGljcykuICovXG4gIGdldCBkZWZvcm1lcigpOiBXZWJHcHVWZXJ0ZXhEZWZvcm1lciB7XG4gICAgcmV0dXJuIHRoaXMuX19kZWZvcm1lcjtcbiAgfVxuXG4gIC8qKiBUaGUgZGVmb3JtZWQgdmVydGljZXMsIGJvdW5kIGF0IGdyb3VwIDAsIGJpbmRpbmcgNCBvZiB0aGUgZHJhd3MgKHNlZSBwcm9jZXNzR2VvbWV0cnkpLiAqL1xuICBnZXQgZGVmb3JtZWRWZXJ0aWNlc0J1ZmZlcigpOiBHUFVCdWZmZXIge1xuICAgIHJldHVybiB0aGlzLl9fZGVmb3JtZXIuZGVmb3JtZWRWZXJ0aWNlc0J1ZmZlcjtcbiAgfVxuXG4gIC8qKiBTdGFydHMgYSByZW5kZXIgYnVuZGxlIHJlY29yZGluZy4gU2VlIEdwdUN1bGxpbmdSZWdpc3RyeS5iZWdpblJlY29yZGluZy4gKi9cbiAgYmVnaW5SZWNvcmRpbmcoKSB7XG4gICAgdGhpcy5fX3JlZ2lzdHJ5LmJlZ2luUmVjb3JkaW5nKCk7XG4gIH1cblxuICAvKiogV2hldGhlciBhIHJlbmRlciBidW5kbGUgcmVjb3JkaW5nIGlzIGluIHByb2dyZXNzLiAqL1xuICBnZXQgaXNSZWNvcmRpbmcoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19yZWdpc3RyeS5pc1JlY29yZGluZztcbiAgfVxuXG4gIC8qKiBGaW5pc2hlcyBhIHJlbmRlciBidW5kbGUgcmVjb3JkaW5nLiBTZWUgR3B1Q3VsbGluZ1JlZ2lzdHJ5LmZpbmlzaFJlY29yZGluZy4gKi9cbiAgZmluaXNoUmVjb3JkaW5nKGJ1bmRsZUtleTogc3RyaW5nIHwgdW5kZWZpbmVkKSB7XG4gICAgdGhpcy5fX3JlZ2lzdHJ5LmZpbmlzaFJlY29yZGluZyhidW5kbGVLZXkpO1xuICB9XG5cbiAgLyoqIERyb3BzIHRoZSByZW5kZXIgYnVuZGxlIHJlY29yZGluZyBpbiBwcm9ncmVzcy4gU2VlIEdwdUN1bGxpbmdSZWdpc3RyeS5hYm9ydFJlY29yZGluZy4gKi9cbiAgYWJvcnRSZWNvcmRpbmcoKSB7XG4gICAgdGhpcy5fX3JlZ2lzdHJ5LmFib3J0UmVjb3JkaW5nKCk7XG4gIH1cblxuICAvKiogUmV0aXJlcyB0aGUgYWxsb2NhdGlvbnMgb2YgYSBjYWNoZWQgcmVuZGVyIGJ1bmRsZSAodGhlIGJ1bmRsZSBpcyBkcm9wcGVkKS4gKi9cbiAgcmV0aXJlQnVuZGxlKGJ1bmRsZUtleTogc3RyaW5nKSB7XG4gICAgdGhpcy5fX3JlZ2lzdHJ5LnJldGlyZUJ1bmRsZShidW5kbGVLZXkpO1xuICB9XG5cbiAgLyoqIFJldGlyZXMgdGhlIGFsbG9jYXRpb25zIG9mIGFsbCB0aGUgY2FjaGVkIHJlbmRlciBidW5kbGVzICh0aGUgYnVuZGxlIGNhY2hlIGlzIGNsZWFyZWQpLiAqL1xuICByZXRpcmVBbGxCdW5kbGVzKCkge1xuICAgIHRoaXMuX19yZWdpc3RyeS5yZXRpcmVBbGxCdW5kbGVzKCk7XG4gIH1cblxuICAvKipcbiAgICogTWFya3MgdGhlIGlucHV0cyBvZiB0aGUgY3VsbGluZyAodGhlIEdQVSBpbnN0YW5jZSBkYXRhOiB0cmFuc2Zvcm1zLCB2aXNpYmlsaXR5LCBjYW1lcmFzKSBhcyBjaGFuZ2VkLCBzbyB0aGVcbiAgICogbmV4dCBgZW5jb2RlYCBkaXNwYXRjaGVzIHRoZSBjdWxsaW5nLlxuICAgKi9cbiAgbWFya0lucHV0c0RpcnR5KCkge1xuICAgIHRoaXMuX19pbnB1dHNEaXJ0eSA9IHRydWU7XG4gIH1cblxuICAvKipcbiAgICogUmVnaXN0ZXJzIGFuIGluZGlyZWN0IGRyYXcgb2YgYSBwcmltaXRpdmUgb2YgYG1lc2hgIGluIHRoZSByZW5kZXIgYnVuZGxlIGJlaW5nIHJlY29yZGVkLlxuICAgKlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZVxuICAgKiBAcGFyYW0gbWVzaCAtIFRoZSBtZXNoIGRyYXduIChpdHMgaW5zdGFuY2VzIGFyZSBjdWxsZWQpXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIGRyYXduXG4gICAqIEBwYXJhbSBjYW1lcmFTSUQgLSBUaGUgY2FtZXJhIHRoZSBkcmF3IHJlbmRlcnMgd2l0aDsgaXRzIGZydXN0dW0gaXMgdXNlZCBmb3IgdGhlIGN1bGxpbmdcbiAgICogQHBhcmFtIGVsZW1lbnRDb3VudCAtIFRoZSBpbmRleCBjb3VudCAoaW5kZXhlZCBkcmF3KSBvciB0aGUgdmVydGV4IGNvdW50IG9mIHRoZSBwcmltaXRpdmVcbiAgICogQHJldHVybnMgVGhlIGRyYXcsIG9yIHVuZGVmaW5lZCB3aGVuIHRoZSBkcmF3IGNhbm5vdCBiZSBjdWxsZWQgb24gdGhlIEdQVSAoZHJhdyBpdCB3aXRob3V0IGN1bGxpbmcpXG4gICAqL1xuICByZWdpc3RlckRyYXcoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgbWVzaDogTWVzaCxcbiAgICBwcmltaXRpdmU6IFByaW1pdGl2ZSxcbiAgICBjYW1lcmFTSUQ6IG51bWJlcixcbiAgICBlbGVtZW50Q291bnQ6IG51bWJlclxuICApOiBHcHVDdWxsZWREcmF3IHwgdW5kZWZpbmVkIHtcbiAgICBjb25zdCByZWdpc3RyeSA9IHRoaXMuX19yZWdpc3RyeTtcbiAgICBpZiAoIXJlZ2lzdHJ5LmlzUmVjb3JkaW5nKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICBjb25zdCBlbnRpdHlJbmZvID0gbWVzaC5fdmFyaWF0aW9uRW50aXR5SW5mbztcbiAgICBjb25zdCBpbnN0YW5jZUNvdW50ID0gbWVzaC5tZXNoRW50aXRpZXNJbm5lci5sZW5ndGg7XG4gICAgaWYgKGVudGl0eUluZm8gPT09IHVuZGVmaW5lZCB8fCBlbnRpdHlJbmZvLmxlbmd0aCAhPT0gaW5zdGFuY2VDb3VudCAqIDQgfHwgaW5zdGFuY2VDb3VudCA9PT0gMCkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgY29uc3Qgdmlld0luZGV4ID0gdGhpcy5fX2dldE9yQ3JlYXRlVmlldyhlbmdpbmUsIGNhbWVyYVNJRCk7XG4gICAgaWYgKHZpZXdJbmRleCA8IDApIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIGNvbnN0IGdyb3VwID0gcmVnaXN0cnkuZ2V0T3JBbGxvY2F0ZUdyb3VwKG1lc2gsIHZpZXdJbmRleCwgaW5zdGFuY2VDb3VudCk7XG4gICAgaWYgKGdyb3VwID09PSB1bmRlZmluZWQpIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIGxldCBncm91cEVudHJ5ID0gdGhpcy5fX2dyb3VwVmVydGV4UmFuZ2VzW2dyb3VwLmluZGV4XTtcbiAgICBpZiAoZ3JvdXBFbnRyeSA9PT0gdW5kZWZpbmVkIHx8IGdyb3VwRW50cnkuZ3JvdXAgIT09IGdyb3VwKSB7XG4gICAgICAvLyBUaGUgZGVmb3JtYXRpb24gaXMgc2hhcmVkIGJ5IHRoZSBncm91cHMgb2YgdGhlIG1lc2ggKHZpZXdzLCByZW5kZXIgYnVuZGxlcykgYW5kIHJlbGVhc2VkIHdpdGggZWFjaCBncm91cC5cbiAgICAgIGNvbnN0IG5lZWRzRGVmb3JtYXRpb24gPSBtZXNoLl9uZWVkc0NvbXB1dGVEZWZvcm1hdGlvbjtcbiAgICAgIGNvbnN0IGRlZm9ybSA9IG5lZWRzRGVmb3JtYXRpb24gPyB0aGlzLl9fZGVmb3JtZXIuYWNxdWlyZShlbmdpbmUsIG1lc2gsIGVudGl0eUluZm8pIDogdW5kZWZpbmVkO1xuICAgICAgZ3JvdXBFbnRyeSA9IHtcbiAgICAgICAgZ3JvdXAsXG4gICAgICAgIHJhbmdlOiB7XG4gICAgICAgICAgYnVmZmVyOiB0aGlzLl9fdmlzaWJsZUlkc0J1ZmZlcixcbiAgICAgICAgICBvZmZzZXQ6IGdyb3VwLmluc3RhbmNlUmFuZ2Uub2Zmc2V0ICogSW5zdGFuY2VCeXRlU2l6ZSxcbiAgICAgICAgICBzaXplOiBpbnN0YW5jZUNvdW50ICogSW5zdGFuY2VCeXRlU2l6ZSxcbiAgICAgICAgfSxcbiAgICAgICAgZW5naW5lLFxuICAgICAgICBtZXNoLFxuICAgICAgICBlbnRpdHlJbmZvLFxuICAgICAgICBwb3NpdGlvblVwZGF0ZUNvdW50OiBtZXNoLnByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlQ291bnQsXG4gICAgICAgIGRlZm9ybSxcbiAgICAgICAgaXNEZWZvcm1GYWlsZWQ6IG5lZWRzRGVmb3JtYXRpb24gJiYgZGVmb3JtID09PSB1bmRlZmluZWQsXG4gICAgICB9O1xuICAgICAgdGhpcy5fX2dyb3VwVmVydGV4UmFuZ2VzW2dyb3VwLmluZGV4XSA9IGdyb3VwRW50cnk7XG4gICAgICB0aGlzLl9fd3JpdGVHcm91cChlbmdpbmUsIG1lc2gsIGdyb3VwLCBlbnRpdHlJbmZvLCBkZWZvcm0pO1xuICAgIH1cbiAgICBpZiAoZ3JvdXBFbnRyeS5pc0RlZm9ybUZhaWxlZCkge1xuICAgICAgLy8gVGhlIGRlZm9ybWF0aW9uIHRhYmxlcyBhcmUgZnVsbDogdGhlIGRyYXcgZGVmb3JtcyBpbiB0aGUgdmVydGV4IHNoYWRlciB3aXRob3V0IGN1bGxpbmcsIHVudGlsIHRoZXkgZ3Jvdy5cbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIGxldCBkZWZvcm1lZFZlcnRleE9mZnNldDogbnVtYmVyIHwgdW5kZWZpbmVkO1xuICAgIGlmIChncm91cEVudHJ5LmRlZm9ybSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICBkZWZvcm1lZFZlcnRleE9mZnNldCA9IHRoaXMuX19kZWZvcm1lci5nZXRQcmltaXRpdmVPZmZzZXQoZ3JvdXBFbnRyeS5kZWZvcm0sIHByaW1pdGl2ZSk7XG4gICAgICBpZiAoZGVmb3JtZWRWZXJ0ZXhPZmZzZXQgPT09IHVuZGVmaW5lZCkge1xuICAgICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgICAgfVxuICAgIH1cbiAgICBjb25zdCBzbG90ID0gcmVnaXN0cnkuYWxsb2NhdGVEcmF3KCk7XG4gICAgaWYgKHNsb3QgPCAwKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICBjb25zdCBhcmdzID0gdGhpcy5fX2FyZ3NVMzI7XG4gICAgY29uc3QgYXJnc0Jhc2UgPSBzbG90ICogQXJnc1dvcmRTaXplO1xuICAgIC8vIFtpbmRleENvdW50IHwgdmVydGV4Q291bnQsIGluc3RhbmNlQ291bnQgKHdyaXR0ZW4gYnkgdGhlIGN1bGxpbmcpLCBmaXJzdEluZGV4IHwgZmlyc3RWZXJ0ZXgsXG4gICAgLy8gIGJhc2VWZXJ0ZXggfCBmaXJzdEluc3RhbmNlLCBmaXJzdEluc3RhbmNlXS4gVGhlIHZlcnRleCBhbmQgaW5kZXggYnVmZmVycyBhcmUgYm91bmQgd2l0aCBvZmZzZXRzLCBzbyB0aGVcbiAgICAvLyBvdGhlciBmaWVsZHMgYXJlIDAgKGEgbm9uLXplcm8gZmlyc3RJbnN0YW5jZSB3b3VsZCByZXF1aXJlIHRoZSAnaW5kaXJlY3QtZmlyc3QtaW5zdGFuY2UnIGZlYXR1cmUpLlxuICAgIGFyZ3NbYXJnc0Jhc2VdID0gZWxlbWVudENvdW50O1xuICAgIGFyZ3NbYXJnc0Jhc2UgKyAxXSA9IDA7XG4gICAgYXJnc1thcmdzQmFzZSArIDJdID0gMDtcbiAgICBhcmdzW2FyZ3NCYXNlICsgM10gPSAwO1xuICAgIGFyZ3NbYXJnc0Jhc2UgKyA0XSA9IDA7XG4gICAgdGhpcy5fX2FyZ3NEaXJ0eS5hZGQoc2xvdCwgc2xvdCArIDEpO1xuICAgIHRoaXMuX19kcmF3R3JvdXBzVTMyW3Nsb3RdID0gZ3JvdXAuaW5kZXg7XG4gICAgdGhpcy5fX2RyYXdHcm91cHNEaXJ0eS5hZGQoc2xvdCwgc2xvdCArIDEpO1xuICAgIHJldHVybiB7XG4gICAgICBpbnN0YW5jZVZlcnRleEJ1ZmZlcjogZ3JvdXBFbnRyeS5yYW5nZSxcbiAgICAgIGluZGlyZWN0QnVmZmVyOiB0aGlzLl9fYXJnc0J1ZmZlcixcbiAgICAgIGluZGlyZWN0T2Zmc2V0OiBzbG90ICogR3B1Q3VsbGluZ0FyZ3NCeXRlU2l6ZSxcbiAgICAgIGRlZm9ybWVkVmVydGV4T2Zmc2V0LFxuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogUmVjb3JkcyB0aGUgY3VsbGluZyBjb21wdXRlIHBhc3Mgd2hlbiBpdHMgaW5wdXRzIGNoYW5nZWQgc2luY2UgdGhlIGxhc3Qgb25lLlxuICAgKiBTdWJtaXQgdGhlIHJldHVybmVkIGNvbW1hbmQgYnVmZmVyIGJlZm9yZSB0aGUgcmVuZGVyIGNvbW1hbmRzIHRoYXQgZXhlY3V0ZSB0aGUgY3VsbGVkIGRyYXdzLlxuICAgKlxuICAgKiBUaGUgdmVydGV4IGRlZm9ybWF0aW9uIG9mIHRoZSBkZWZvcm1lZCBtZXNoZXMgaXMgcmVjb3JkZWQgZmlyc3QgaW4gdGhlIHNhbWUgY29tbWFuZCBidWZmZXIsIHdoZW4gaXRzIGlucHV0c1xuICAgKiBjaGFuZ2VkICh0aGUgR1BVIGluc3RhbmNlIGRhdGEgaG9sZHMgdGhlIGJvbmUgZGF0YSkuXG4gICAqXG4gICAqIEBwYXJhbSBzdG9yYWdlQnVmZmVyIC0gVGhlIHN0b3JhZ2UgYnVmZmVyIG9mIHRoZSBHUFUgaW5zdGFuY2UgZGF0YVxuICAgKiBAcGFyYW0gZ3B1VGltZXIgLSBXaGVuIHNldCAoYW5kIGEgZnJhbWUgaXMgYmVpbmcgbWVhc3VyZWQpLCBtZWFzdXJlcyB0aGUgY3VsbGluZyBhcyB0aGUgJ0dwdUN1bGxpbmcnIHBhc3MgYW5kXG4gICAqICAgdGhlIGRlZm9ybWF0aW9uIGFzIHRoZSAnR3B1U2tpbm5pbmcnIHBhc3NcbiAgICogQHBhcmFtIG1vcnBoQnVmZmVycyAtIFRoZSBidWZmZXJzIG9mIHRoZSBtb3JwaCB0YXJnZXRzLCByZWFkIGJ5IHRoZSBkZWZvcm1hdGlvblxuICAgKiBAcmV0dXJucyBUaGUgY29tbWFuZCBidWZmZXIsIG9yIHVuZGVmaW5lZCB3aGVuIG5vdGhpbmcgaGFzIHRvIGJlIGRpc3BhdGNoZWRcbiAgICovXG4gIGVuY29kZShcbiAgICBzdG9yYWdlQnVmZmVyOiBHUFVCdWZmZXIgfCB1bmRlZmluZWQsXG4gICAgZ3B1VGltZXI/OiBXZWJHcHVHcHVUaW1lcixcbiAgICBtb3JwaEJ1ZmZlcnM6IEdwdURlZm9ybU1vcnBoQnVmZmVycyA9IHt9XG4gICk6IEdQVUNvbW1hbmRCdWZmZXIgfCB1bmRlZmluZWQge1xuICAgIGNvbnN0IHJlZ2lzdHJ5ID0gdGhpcy5fX3JlZ2lzdHJ5O1xuICAgIGNvbnN0IGdyb3VwQ291bnQgPSByZWdpc3RyeS5ncm91cEhpZ2hXYXRlcjtcbiAgICBjb25zdCBkcmF3Q291bnQgPSByZWdpc3RyeS5kcmF3SGlnaFdhdGVyO1xuICAgIGlmIChzdG9yYWdlQnVmZmVyID09IG51bGwgfHwgZ3JvdXBDb3VudCA9PT0gMCkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgY29uc3Qgdmlld3NDaGFuZ2VkID0gdGhpcy5fX3VwZGF0ZVZpZXdzKCk7XG4gICAgY29uc3QgcG9zaXRpb25VcGRhdGVWZXJzaW9uID0gTWVzaC5fcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVWZXJzaW9uO1xuICAgIGlmIChwb3NpdGlvblVwZGF0ZVZlcnNpb24gIT09IHRoaXMuX19sYXN0UG9zaXRpb25VcGRhdGVWZXJzaW9uKSB7XG4gICAgICB0aGlzLl9fbGFzdFBvc2l0aW9uVXBkYXRlVmVyc2lvbiA9IHBvc2l0aW9uVXBkYXRlVmVyc2lvbjtcbiAgICAgIHRoaXMuX19yZWZyZXNoQ2hhbmdlZEJvdW5kcygpO1xuICAgIH1cbiAgICBjb25zdCBkZWZvcm1lciA9IHRoaXMuX19kZWZvcm1lcjtcbiAgICBkZWZvcm1lci5yZWZyZXNoKCk7XG4gICAgLy8gVGhlIGRlZm9ybWF0aW9uIGlucHV0cyBhcmUgdGhlIGJvbmUgZGF0YSBhbmQgdGhlIGJsZW5kIHNoYXBlIHdlaWdodHMgKGJvdGggbWFya2VkIGFzIGlucHV0cyksIGFuZCB0aGUgdGFibGVzLlxuICAgIGNvbnN0IG5lZWRzRGVmb3JtYXRpb24gPVxuICAgICAgZGVmb3JtZXIuaGFzRW50cmllcyAmJlxuICAgICAgKHRoaXMuX19pbnB1dHNEaXJ0eSB8fCBkZWZvcm1lci5pc0NoYW5nZWQgfHwgdGhpcy5fX2N1bGxCaW5kR3JvdXBTdG9yYWdlQnVmZmVyICE9PSBzdG9yYWdlQnVmZmVyKTtcbiAgICBpZiAoXG4gICAgICAhdGhpcy5fX2lucHV0c0RpcnR5ICYmXG4gICAgICAhbmVlZHNEZWZvcm1hdGlvbiAmJlxuICAgICAgdGhpcy5fX3JlY29yZHNEaXJ0eS5pc0VtcHR5ICYmXG4gICAgICAhdmlld3NDaGFuZ2VkICYmXG4gICAgICByZWdpc3RyeS52ZXJzaW9uID09PSB0aGlzLl9fbGFzdEVuY29kZWRSZWdpc3RyeVZlcnNpb24gJiZcbiAgICAgIHRoaXMuX19jdWxsQmluZEdyb3VwU3RvcmFnZUJ1ZmZlciA9PT0gc3RvcmFnZUJ1ZmZlclxuICAgICkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgdGhpcy5fX2lucHV0c0RpcnR5ID0gZmFsc2U7XG4gICAgdGhpcy5fX2xhc3RFbmNvZGVkUmVnaXN0cnlWZXJzaW9uID0gcmVnaXN0cnkudmVyc2lvbjtcblxuICAgIGNvbnN0IGRldmljZSA9IHRoaXMuX19kZXZpY2U7XG4gICAgdGhpcy5fX3VwbG9hZERpcnR5KHRoaXMuX19yZWNvcmRzQnVmZmVyLCB0aGlzLl9fcmVjb3Jkc1UzMiwgdGhpcy5fX3JlY29yZHNEaXJ0eSwgUmVjb3JkV29yZFNpemUpO1xuICAgIHRoaXMuX191cGxvYWREaXJ0eSh0aGlzLl9fZ3JvdXBzQnVmZmVyLCB0aGlzLl9fZ3JvdXBzVTMyLCB0aGlzLl9fZ3JvdXBzRGlydHksIEdyb3VwQnl0ZVNpemUgLyA0KTtcbiAgICB0aGlzLl9fdXBsb2FkRGlydHkodGhpcy5fX2NodW5rc0J1ZmZlciwgdGhpcy5fX2NodW5rc1UzMiwgdGhpcy5fX2NodW5rc0RpcnR5LCBDaHVua0J5dGVTaXplIC8gNCk7XG4gICAgdGhpcy5fX3VwbG9hZERpcnR5KHRoaXMuX19kcmF3R3JvdXBzQnVmZmVyLCB0aGlzLl9fZHJhd0dyb3Vwc1UzMiwgdGhpcy5fX2RyYXdHcm91cHNEaXJ0eSwgMSk7XG4gICAgdGhpcy5fX3VwbG9hZERpcnR5KHRoaXMuX19hcmdzQnVmZmVyLCB0aGlzLl9fYXJnc1UzMiwgdGhpcy5fX2FyZ3NEaXJ0eSwgQXJnc1dvcmRTaXplKTtcblxuICAgIGNvbnN0IGNodW5rQ291bnQgPSByZWdpc3RyeS5jaHVua0hpZ2hXYXRlcjtcbiAgICBjb25zdCBjaHVua3NQZXJSb3cgPSBNYXRoLm1heCgxLCBNYXRoLm1pbihjaHVua0NvdW50LCBNYXhXb3JrZ3JvdXBzUGVyRGltZW5zaW9uKSk7XG4gICAgY29uc3QgcGFyYW1zID0gdGhpcy5fX3BhcmFtc0FycmF5O1xuICAgIHBhcmFtc1swXSA9IGdyb3VwQ291bnQ7XG4gICAgcGFyYW1zWzFdID0gZHJhd0NvdW50O1xuICAgIHBhcmFtc1syXSA9IGNodW5rQ291bnQ7XG4gICAgcGFyYW1zWzNdID0gY2h1bmtzUGVyUm93O1xuICAgIGRldmljZS5xdWV1ZS53cml0ZUJ1ZmZlcih0aGlzLl9fcGFyYW1zQnVmZmVyLCAwLCBwYXJhbXMpO1xuXG4gICAgY29uc3QgcGFzc2VzID0gdGhpcy5fX3Bhc3NlcztcbiAgICBpZiAoXG4gICAgICBwYXNzZXMuY3VsbC5iaW5kR3JvdXAgPT0gbnVsbCB8fFxuICAgICAgdGhpcy5fX2N1bGxCaW5kR3JvdXBTdG9yYWdlQnVmZmVyICE9PSBzdG9yYWdlQnVmZmVyIHx8XG4gICAgICB0aGlzLl9fY3VsbEJpbmRHcm91cEJvdW5kc0J1ZmZlciAhPT0gZGVmb3JtZXIuYm91bmRzQnVmZmVyXG4gICAgKSB7XG4gICAgICBwYXNzZXMuY3VsbC5iaW5kR3JvdXAgPSB0aGlzLl9fY3JlYXRlQmluZEdyb3VwKHBhc3Nlcy5jdWxsLCBbXG4gICAgICAgIHN0b3JhZ2VCdWZmZXIsXG4gICAgICAgIHRoaXMuX19wYXJhbXNCdWZmZXIsXG4gICAgICAgIHRoaXMuX19yZWNvcmRzQnVmZmVyLFxuICAgICAgICB0aGlzLl9fZ3JvdXBzQnVmZmVyLFxuICAgICAgICB0aGlzLl9fdmlld3NCdWZmZXIhLFxuICAgICAgICB0aGlzLl9fY2h1bmtzQnVmZmVyLFxuICAgICAgICB0aGlzLl9fc2NyYXRjaElkc0J1ZmZlcixcbiAgICAgICAgdGhpcy5fX2NodW5rQ291bnRzQnVmZmVyLFxuICAgICAgICBkZWZvcm1lci5ib3VuZHNCdWZmZXIsXG4gICAgICBdKTtcbiAgICAgIHRoaXMuX19jdWxsQmluZEdyb3VwU3RvcmFnZUJ1ZmZlciA9IHN0b3JhZ2VCdWZmZXI7XG4gICAgICB0aGlzLl9fY3VsbEJpbmRHcm91cEJvdW5kc0J1ZmZlciA9IGRlZm9ybWVyLmJvdW5kc0J1ZmZlcjtcbiAgICB9XG4gICAgcGFzc2VzLnByZWZpeC5iaW5kR3JvdXAgPz89IHRoaXMuX19jcmVhdGVCaW5kR3JvdXAocGFzc2VzLnByZWZpeCwgW1xuICAgICAgdGhpcy5fX3BhcmFtc0J1ZmZlcixcbiAgICAgIHRoaXMuX19ncm91cHNCdWZmZXIsXG4gICAgICB0aGlzLl9fY2h1bmtDb3VudHNCdWZmZXIsXG4gICAgICB0aGlzLl9fY2h1bmtPZmZzZXRzQnVmZmVyLFxuICAgICAgdGhpcy5fX3Zpc2libGVDb3VudHNCdWZmZXIsXG4gICAgXSk7XG4gICAgcGFzc2VzLnNjYXR0ZXIuYmluZEdyb3VwID8/PSB0aGlzLl9fY3JlYXRlQmluZEdyb3VwKHBhc3Nlcy5zY2F0dGVyLCBbXG4gICAgICB0aGlzLl9fcGFyYW1zQnVmZmVyLFxuICAgICAgdGhpcy5fX2dyb3Vwc0J1ZmZlcixcbiAgICAgIHRoaXMuX19jaHVua3NCdWZmZXIsXG4gICAgICB0aGlzLl9fY2h1bmtDb3VudHNCdWZmZXIsXG4gICAgICB0aGlzLl9fY2h1bmtPZmZzZXRzQnVmZmVyLFxuICAgICAgdGhpcy5fX3NjcmF0Y2hJZHNCdWZmZXIsXG4gICAgICB0aGlzLl9fdmlzaWJsZUlkc0J1ZmZlcixcbiAgICBdKTtcbiAgICBwYXNzZXMuZmluYWxpemUuYmluZEdyb3VwID8/PSB0aGlzLl9fY3JlYXRlQmluZEdyb3VwKHBhc3Nlcy5maW5hbGl6ZSwgW1xuICAgICAgdGhpcy5fX3BhcmFtc0J1ZmZlcixcbiAgICAgIHRoaXMuX192aXNpYmxlQ291bnRzQnVmZmVyLFxuICAgICAgdGhpcy5fX2RyYXdHcm91cHNCdWZmZXIsXG4gICAgICB0aGlzLl9fYXJnc0J1ZmZlcixcbiAgICBdKTtcblxuICAgIGNvbnN0IGVuY29kZXIgPSBkZXZpY2UuY3JlYXRlQ29tbWFuZEVuY29kZXIoeyBsYWJlbDogJ0dwdUN1bGxpbmcnIH0pO1xuICAgIGlmIChuZWVkc0RlZm9ybWF0aW9uKSB7XG4gICAgICAvLyBUaGUgZGVmb3JtZWQgYm91bmRpbmcgYm94ZXMgYXJlIHdyaXR0ZW4gYmVmb3JlIHRoZSBjdWxsaW5nIHJlYWRzIHRoZW0gKGEgc2VwYXJhdGUgcGFzcykuXG4gICAgICBkZWZvcm1lci5lbmNvZGUoZW5jb2Rlciwgc3RvcmFnZUJ1ZmZlciwgbW9ycGhCdWZmZXJzLCBncHVUaW1lcik7XG4gICAgfVxuICAgIGNvbnN0IHBhc3NEZXNjcmlwdG9yOiBHUFVDb21wdXRlUGFzc0Rlc2NyaXB0b3IgPSB7IGxhYmVsOiAnR3B1Q3VsbGluZycgfTtcbiAgICBjb25zdCB0aW1lc3RhbXBXcml0ZXMgPSBncHVUaW1lcj8uZ2V0VGltZXN0YW1wV3JpdGVzKCdHcHVDdWxsaW5nJyk7XG4gICAgaWYgKHRpbWVzdGFtcFdyaXRlcyAhPSBudWxsKSB7XG4gICAgICBwYXNzRGVzY3JpcHRvci50aW1lc3RhbXBXcml0ZXMgPSB0aW1lc3RhbXBXcml0ZXM7XG4gICAgfVxuICAgIC8vIE9uZSBjb21wdXRlIHBhc3M6IHRoZSBkaXNwYXRjaGVzIHJ1biBpbiBvcmRlciwgYW5kIHRoZSB3cml0ZXMgb2YgYSBkaXNwYXRjaCBhcmUgdmlzaWJsZSB0byB0aGUgbmV4dCBvbmUuXG4gICAgY29uc3QgcGFzcyA9IGVuY29kZXIuYmVnaW5Db21wdXRlUGFzcyhwYXNzRGVzY3JpcHRvcik7XG4gICAgY29uc3QgY2h1bmtSb3dzID0gTWF0aC5jZWlsKGNodW5rQ291bnQgLyBjaHVua3NQZXJSb3cpO1xuICAgIGlmIChjaHVua0NvdW50ID4gMCkge1xuICAgICAgcGFzcy5zZXRQaXBlbGluZShwYXNzZXMuY3VsbC5waXBlbGluZSk7XG4gICAgICBwYXNzLnNldEJpbmRHcm91cCgwLCBwYXNzZXMuY3VsbC5iaW5kR3JvdXApO1xuICAgICAgcGFzcy5kaXNwYXRjaFdvcmtncm91cHMoY2h1bmtzUGVyUm93LCBjaHVua1Jvd3MpO1xuICAgIH1cbiAgICBwYXNzLnNldFBpcGVsaW5lKHBhc3Nlcy5wcmVmaXgucGlwZWxpbmUpO1xuICAgIHBhc3Muc2V0QmluZEdyb3VwKDAsIHBhc3Nlcy5wcmVmaXguYmluZEdyb3VwKTtcbiAgICBwYXNzLmRpc3BhdGNoV29ya2dyb3VwcyhNYXRoLmNlaWwoZ3JvdXBDb3VudCAvIFdvcmtncm91cFNpemUpKTtcbiAgICBpZiAoY2h1bmtDb3VudCA+IDApIHtcbiAgICAgIHBhc3Muc2V0UGlwZWxpbmUocGFzc2VzLnNjYXR0ZXIucGlwZWxpbmUpO1xuICAgICAgcGFzcy5zZXRCaW5kR3JvdXAoMCwgcGFzc2VzLnNjYXR0ZXIuYmluZEdyb3VwKTtcbiAgICAgIHBhc3MuZGlzcGF0Y2hXb3JrZ3JvdXBzKGNodW5rc1BlclJvdywgY2h1bmtSb3dzKTtcbiAgICB9XG4gICAgaWYgKGRyYXdDb3VudCA+IDApIHtcbiAgICAgIHBhc3Muc2V0UGlwZWxpbmUocGFzc2VzLmZpbmFsaXplLnBpcGVsaW5lKTtcbiAgICAgIHBhc3Muc2V0QmluZEdyb3VwKDAsIHBhc3Nlcy5maW5hbGl6ZS5iaW5kR3JvdXApO1xuICAgICAgcGFzcy5kaXNwYXRjaFdvcmtncm91cHMoTWF0aC5jZWlsKGRyYXdDb3VudCAvIFdvcmtncm91cFNpemUpKTtcbiAgICB9XG4gICAgcGFzcy5lbmQoKTtcbiAgICByZXR1cm4gZW5jb2Rlci5maW5pc2goKTtcbiAgfVxuXG4gIHByaXZhdGUgX19jcmVhdGVCaW5kR3JvdXAoc3RhZ2U6IENvbXB1dGVTdGFnZSwgYnVmZmVyczogR1BVQnVmZmVyW10pOiBHUFVCaW5kR3JvdXAge1xuICAgIHJldHVybiB0aGlzLl9fZGV2aWNlLmNyZWF0ZUJpbmRHcm91cCh7XG4gICAgICBsYWJlbDogc3RhZ2UucGlwZWxpbmUubGFiZWwsXG4gICAgICBsYXlvdXQ6IHN0YWdlLmxheW91dCxcbiAgICAgIGVudHJpZXM6IGJ1ZmZlcnMubWFwKChidWZmZXIsIGJpbmRpbmcpID0+ICh7IGJpbmRpbmcsIHJlc291cmNlOiB7IGJ1ZmZlciB9IH0pKSxcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDYWxsIGFmdGVyIHRoZSBmcmFtZSdzIGNvbW1hbmRzIHdlcmUgc3VibWl0dGVkLiBSZWxlYXNlcyB0aGUgYWxsb2NhdGlvbnMgb2YgdGhlIGRyb3BwZWQgYnVuZGxlcywgYW5kIGdyb3dzIHRoZVxuICAgKiB0YWJsZXMgd2hlbiBhbiBhbGxvY2F0aW9uIGZhaWxlZC5cbiAgICpcbiAgICogQHJldHVybnMgVHJ1ZSB3aGVuIHRoZSB0YWJsZXMgd2VyZSByZWNyZWF0ZWQ6IGV2ZXJ5IHJlbmRlciBidW5kbGUgcmVjb3JkZWQgYmVmb3JlIG11c3QgYmUgZHJvcHBlZFxuICAgKi9cbiAgYWZ0ZXJTdWJtaXQoKTogYm9vbGVhbiB7XG4gICAgY29uc3QgcmVnaXN0cnkgPSB0aGlzLl9fcmVnaXN0cnk7XG4gICAgY29uc3QgcmVsZWFzZWQgPSByZWdpc3RyeS5yZWxlYXNlUmV0aXJlZCgpO1xuICAgIGlmIChyZWxlYXNlZCAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICBjb25zdCBncm91cHMgPSB0aGlzLl9fZ3JvdXBzVTMyO1xuICAgICAgZm9yIChjb25zdCBncm91cCBvZiByZWxlYXNlZC5ncm91cHMpIHtcbiAgICAgICAgLy8gQW4gdW51c2VkIGdyb3VwIHNsb3QgY3VsbHMgbm90aGluZyBhbmQgcmVwb3J0cyAwIHZpc2libGUgaW5zdGFuY2VzLlxuICAgICAgICBncm91cHNbZ3JvdXAuaW5kZXggKiA0ICsgMV0gPSAwO1xuICAgICAgICB0aGlzLl9fZ3JvdXBzRGlydHkuYWRkKGdyb3VwLmluZGV4LCBncm91cC5pbmRleCArIDEpO1xuICAgICAgICBjb25zdCBjaHVua3MgPSB0aGlzLl9fY2h1bmtzVTMyO1xuICAgICAgICBmb3IgKGxldCBrID0gMDsgayA8IGdyb3VwLmNodW5rQ291bnQ7IGsrKykge1xuICAgICAgICAgIGNodW5rc1soZ3JvdXAuY2h1bmtSYW5nZS5vZmZzZXQgKyBrKSAqIDJdID0gSW52YWxpZEdyb3VwO1xuICAgICAgICAgIGNodW5rc1soZ3JvdXAuY2h1bmtSYW5nZS5vZmZzZXQgKyBrKSAqIDIgKyAxXSA9IDA7XG4gICAgICAgIH1cbiAgICAgICAgdGhpcy5fX2NodW5rc0RpcnR5LmFkZChncm91cC5jaHVua1JhbmdlLm9mZnNldCwgZ3JvdXAuY2h1bmtSYW5nZS5vZmZzZXQgKyBncm91cC5jaHVua0NvdW50KTtcbiAgICAgICAgY29uc3QgZ3JvdXBFbnRyeSA9IHRoaXMuX19ncm91cFZlcnRleFJhbmdlc1tncm91cC5pbmRleF07XG4gICAgICAgIGlmIChncm91cEVudHJ5Py5ncm91cCA9PT0gZ3JvdXApIHtcbiAgICAgICAgICBpZiAoZ3JvdXBFbnRyeS5kZWZvcm0gIT09IHVuZGVmaW5lZCkge1xuICAgICAgICAgICAgdGhpcy5fX2RlZm9ybWVyLnJlbGVhc2UoZ3JvdXBFbnRyeS5kZWZvcm0pO1xuICAgICAgICAgIH1cbiAgICAgICAgICB0aGlzLl9fZ3JvdXBWZXJ0ZXhSYW5nZXNbZ3JvdXAuaW5kZXhdID0gdW5kZWZpbmVkO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBjb25zdCBkcmF3R3JvdXBzID0gdGhpcy5fX2RyYXdHcm91cHNVMzI7XG4gICAgICBmb3IgKGNvbnN0IGRyYXcgb2YgcmVsZWFzZWQuZHJhd3MpIHtcbiAgICAgICAgZHJhd0dyb3Vwc1tkcmF3XSA9IEludmFsaWRHcm91cDtcbiAgICAgICAgdGhpcy5fX2RyYXdHcm91cHNEaXJ0eS5hZGQoZHJhdywgZHJhdyArIDEpO1xuICAgICAgfVxuICAgIH1cbiAgICBjb25zdCBkZWZvcm1lciA9IHRoaXMuX19kZWZvcm1lcjtcbiAgICBjb25zdCBjdWxsaW5nQ2FwYWNpdGllcyA9IHRoaXMuX19nZXRHcm93bkNhcGFjaXRpZXMoKTtcbiAgICBjb25zdCBkZWZvcm1DYXBhY2l0aWVzID0gZGVmb3JtZXIuZ2V0R3Jvd25DYXBhY2l0aWVzKCk7XG4gICAgaWYgKGN1bGxpbmdDYXBhY2l0aWVzID09PSB1bmRlZmluZWQgJiYgZGVmb3JtQ2FwYWNpdGllcyA9PT0gdW5kZWZpbmVkICYmICFkZWZvcm1lci5pc1Jlc2V0UmVxdWVzdGVkKSB7XG4gICAgICAvLyBOb3RoaW5nIG92ZXJmbG93ZWQsIG9yIHRoZSBkZXZpY2UgbGltaXRzIGFyZSByZWFjaGVkOiBrZWVwIHRoZSB0YWJsZXM7IHRoZSBkcmF3cyB0aGF0IGRvIG5vdCBmaXQgc3RheSB1bmN1bGxlZC5cbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgLy8gVGhlIGN1bGwgZ3JvdXBzIHJlZmVyIHRvIHRoZSBkZWZvcm1hdGlvbiBlbnRyaWVzIChhbmQgdGhlIGJ1bmRsZXMgdG8gYm90aCksIHNvIGJvdGggc3RhcnQgb3Zlci5cbiAgICBjb25zdCBjYXBhY2l0aWVzID0gY3VsbGluZ0NhcGFjaXRpZXMgPz8geyAuLi5yZWdpc3RyeS5jYXBhY2l0aWVzIH07XG4gICAgdGhpcy5fX2Rlc3Ryb3lUYWJsZXMoKTtcbiAgICB0aGlzLl9fY3JlYXRlVGFibGVzKGNhcGFjaXRpZXMpO1xuICAgIHJlZ2lzdHJ5LnJlc2V0KGNhcGFjaXRpZXMpO1xuICAgIGRlZm9ybWVyLnJlc2V0KGRlZm9ybUNhcGFjaXRpZXMgPz8geyAuLi5kZWZvcm1lci5jYXBhY2l0aWVzIH0pO1xuICAgIHRoaXMuX19ncm91cFZlcnRleFJhbmdlcy5sZW5ndGggPSAwO1xuICAgIHRoaXMuX19pbnB1dHNEaXJ0eSA9IHRydWU7XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogVGhlIGNhcGFjaXRpZXMgdGhlIGN1bGxpbmcgdGFibGVzIG11c3QgZ3JvdyB0byBhZnRlciBhbiBhbGxvY2F0aW9uIGZhaWxlZCwgb3IgdW5kZWZpbmVkIHdoZW4gdGhleSBkaWQgbm90XG4gICAqIG92ZXJmbG93IG9yIGNhbm5vdCBncm93ICh0aGUgZGV2aWNlIGxpbWl0cyBhcmUgcmVhY2hlZCkuXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0R3Jvd25DYXBhY2l0aWVzKCk6IEdwdUN1bGxpbmdDYXBhY2l0aWVzIHwgdW5kZWZpbmVkIHtcbiAgICBjb25zdCByZWdpc3RyeSA9IHRoaXMuX19yZWdpc3RyeTtcbiAgICBpZiAoIXJlZ2lzdHJ5LmlzT3ZlcmZsb3dlZCkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgY29uc3QgcmVxdWlyZWQgPSByZWdpc3RyeS5yZXF1aXJlZENhcGFjaXRpZXM7XG4gICAgY29uc3QgY3VycmVudCA9IHJlZ2lzdHJ5LmNhcGFjaXRpZXM7XG4gICAgY29uc3QgbGltaXRzID0gdGhpcy5fX2RldmljZS5saW1pdHM7XG4gICAgY29uc3QgbWF4Qnl0ZXMgPSBNYXRoLm1pbihsaW1pdHMubWF4U3RvcmFnZUJ1ZmZlckJpbmRpbmdTaXplLCBsaW1pdHMubWF4QnVmZmVyU2l6ZSk7XG4gICAgLy8gT25seSB0aGUgdGFibGVzIHRoYXQgYXJlIHRvbyBzbWFsbCBncm93IChieSBwb3dlcnMgb2YgdHdvLCB3aXRoIHNvbWUgaGVhZHJvb20pLlxuICAgIGNvbnN0IGdyb3cgPSAoY2FwYWNpdHk6IG51bWJlciwgbmVlZGVkOiBudW1iZXIsIGJ5dGVzUGVyU2xvdDogbnVtYmVyKSA9PiB7XG4gICAgICBsZXQgbmV4dCA9IGNhcGFjaXR5O1xuICAgICAgd2hpbGUgKG5leHQgPCBuZWVkZWQgKiAxLjI1KSB7XG4gICAgICAgIG5leHQgKj0gMjtcbiAgICAgIH1cbiAgICAgIHJldHVybiBNYXRoLm1heChjYXBhY2l0eSwgTWF0aC5taW4obmV4dCwgTWF0aC5mbG9vcihtYXhCeXRlcyAvIGJ5dGVzUGVyU2xvdCkpKTtcbiAgICB9O1xuICAgIGNvbnN0IGNhcGFjaXRpZXM6IEdwdUN1bGxpbmdDYXBhY2l0aWVzID0ge1xuICAgICAgaW5zdGFuY2VzOiBncm93KGN1cnJlbnQuaW5zdGFuY2VzLCByZXF1aXJlZC5pbnN0YW5jZXMsIFJlY29yZEJ5dGVTaXplKSxcbiAgICAgIGdyb3VwczogZ3JvdyhjdXJyZW50Lmdyb3VwcywgcmVxdWlyZWQuZ3JvdXBzLCBHcm91cEJ5dGVTaXplKSxcbiAgICAgIGRyYXdzOiBncm93KGN1cnJlbnQuZHJhd3MsIHJlcXVpcmVkLmRyYXdzLCBHcHVDdWxsaW5nQXJnc0J5dGVTaXplKSxcbiAgICAgIGNodW5rczogZ3JvdyhjdXJyZW50LmNodW5rcywgcmVxdWlyZWQuY2h1bmtzLCBDaHVua0J5dGVTaXplKSxcbiAgICB9O1xuICAgIGlmIChcbiAgICAgIGNhcGFjaXRpZXMuaW5zdGFuY2VzID09PSBjdXJyZW50Lmluc3RhbmNlcyAmJlxuICAgICAgY2FwYWNpdGllcy5ncm91cHMgPT09IGN1cnJlbnQuZ3JvdXBzICYmXG4gICAgICBjYXBhY2l0aWVzLmRyYXdzID09PSBjdXJyZW50LmRyYXdzICYmXG4gICAgICBjYXBhY2l0aWVzLmNodW5rcyA9PT0gY3VycmVudC5jaHVua3NcbiAgICApIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIHJldHVybiBjYXBhY2l0aWVzO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlbGVhc2VzIHRoZSBHUFUgcmVzb3VyY2VzLlxuICAgKi9cbiAgZGVzdHJveSgpIHtcbiAgICB0aGlzLl9fZGVzdHJveVRhYmxlcygpO1xuICAgIHRoaXMuX19kZWZvcm1lci5kZXN0cm95KCk7XG4gICAgdGhpcy5fX3BhcmFtc0J1ZmZlci5kZXN0cm95KCk7XG4gICAgdGhpcy5fX3ZpZXdzQnVmZmVyPy5kZXN0cm95KCk7XG4gICAgdGhpcy5fX3ZpZXdzQnVmZmVyID0gdW5kZWZpbmVkO1xuICB9XG5cbiAgcHJpdmF0ZSBfX2NyZWF0ZVRhYmxlcyhjYXBhY2l0aWVzOiBHcHVDdWxsaW5nQ2FwYWNpdGllcykge1xuICAgIGNvbnN0IGRldmljZSA9IHRoaXMuX19kZXZpY2U7XG4gICAgY29uc3QgdXNhZ2UgPSBHUFVCdWZmZXJVc2FnZS5TVE9SQUdFIHwgR1BVQnVmZmVyVXNhZ2UuQ09QWV9EU1Q7XG4gICAgdGhpcy5fX3JlY29yZHNCdWZmZXIgPSBkZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgIGxhYmVsOiAnR3B1Q3VsbGluZy5yZWNvcmRzJyxcbiAgICAgIHNpemU6IGNhcGFjaXRpZXMuaW5zdGFuY2VzICogUmVjb3JkQnl0ZVNpemUsXG4gICAgICB1c2FnZSxcbiAgICB9KTtcbiAgICB0aGlzLl9fZ3JvdXBzQnVmZmVyID0gZGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICBsYWJlbDogJ0dwdUN1bGxpbmcuZ3JvdXBzJyxcbiAgICAgIHNpemU6IGNhcGFjaXRpZXMuZ3JvdXBzICogR3JvdXBCeXRlU2l6ZSxcbiAgICAgIHVzYWdlLFxuICAgIH0pO1xuICAgIHRoaXMuX192aXNpYmxlQ291bnRzQnVmZmVyID0gZGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICBsYWJlbDogJ0dwdUN1bGxpbmcudmlzaWJsZUNvdW50cycsXG4gICAgICBzaXplOiBjYXBhY2l0aWVzLmdyb3VwcyAqIDQsXG4gICAgICB1c2FnZTogR1BVQnVmZmVyVXNhZ2UuU1RPUkFHRSxcbiAgICB9KTtcbiAgICB0aGlzLl9fZHJhd0dyb3Vwc0J1ZmZlciA9IGRldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgbGFiZWw6ICdHcHVDdWxsaW5nLmRyYXdHcm91cHMnLFxuICAgICAgc2l6ZTogY2FwYWNpdGllcy5kcmF3cyAqIDQsXG4gICAgICB1c2FnZSxcbiAgICB9KTtcbiAgICAvLyBCb3VuZCBpbiB0aGUgcmVuZGVyIGJ1bmRsZXM6IHJlcGxhY2luZyB0aGVtIHJlcXVpcmVzIHJlLXJlY29yZGluZyB0aGUgYnVuZGxlcy5cbiAgICB0aGlzLl9fdmlzaWJsZUlkc0J1ZmZlciA9IGRldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgbGFiZWw6ICdHcHVDdWxsaW5nLnZpc2libGVJZHMnLFxuICAgICAgc2l6ZTogY2FwYWNpdGllcy5pbnN0YW5jZXMgKiBJbnN0YW5jZUJ5dGVTaXplLFxuICAgICAgdXNhZ2U6IEdQVUJ1ZmZlclVzYWdlLlZFUlRFWCB8IEdQVUJ1ZmZlclVzYWdlLlNUT1JBR0UsXG4gICAgfSk7XG4gICAgdGhpcy5fX2NodW5rc0J1ZmZlciA9IGRldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgbGFiZWw6ICdHcHVDdWxsaW5nLmNodW5rcycsXG4gICAgICBzaXplOiBjYXBhY2l0aWVzLmNodW5rcyAqIENodW5rQnl0ZVNpemUsXG4gICAgICB1c2FnZSxcbiAgICB9KTtcbiAgICB0aGlzLl9fY2h1bmtDb3VudHNCdWZmZXIgPSBkZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgIGxhYmVsOiAnR3B1Q3VsbGluZy5jaHVua0NvdW50cycsXG4gICAgICBzaXplOiBjYXBhY2l0aWVzLmNodW5rcyAqIDQsXG4gICAgICB1c2FnZTogR1BVQnVmZmVyVXNhZ2UuU1RPUkFHRSxcbiAgICB9KTtcbiAgICB0aGlzLl9fY2h1bmtPZmZzZXRzQnVmZmVyID0gZGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICBsYWJlbDogJ0dwdUN1bGxpbmcuY2h1bmtPZmZzZXRzJyxcbiAgICAgIHNpemU6IGNhcGFjaXRpZXMuY2h1bmtzICogNCxcbiAgICAgIHVzYWdlOiBHUFVCdWZmZXJVc2FnZS5TVE9SQUdFLFxuICAgIH0pO1xuICAgIHRoaXMuX19zY3JhdGNoSWRzQnVmZmVyID0gZGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICBsYWJlbDogJ0dwdUN1bGxpbmcuc2NyYXRjaElkcycsXG4gICAgICBzaXplOiBjYXBhY2l0aWVzLmluc3RhbmNlcyAqIEluc3RhbmNlQnl0ZVNpemUsXG4gICAgICB1c2FnZTogR1BVQnVmZmVyVXNhZ2UuU1RPUkFHRSxcbiAgICB9KTtcbiAgICB0aGlzLl9fYXJnc0J1ZmZlciA9IGRldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgbGFiZWw6ICdHcHVDdWxsaW5nLmFyZ3MnLFxuICAgICAgc2l6ZTogY2FwYWNpdGllcy5kcmF3cyAqIEdwdUN1bGxpbmdBcmdzQnl0ZVNpemUsXG4gICAgICAvLyBDT1BZX1NSQyBsZXRzIHRlc3RzIGFuZCB0b29scyByZWFkIGJhY2sgdGhlIGN1bGxlZCBpbnN0YW5jZSBjb3VudHMuXG4gICAgICB1c2FnZTogR1BVQnVmZmVyVXNhZ2UuSU5ESVJFQ1QgfCBHUFVCdWZmZXJVc2FnZS5TVE9SQUdFIHwgR1BVQnVmZmVyVXNhZ2UuQ09QWV9EU1QgfCBHUFVCdWZmZXJVc2FnZS5DT1BZX1NSQyxcbiAgICB9KTtcblxuICAgIHRoaXMuX19yZWNvcmRzQXJyYXlCdWZmZXIgPSBuZXcgQXJyYXlCdWZmZXIoY2FwYWNpdGllcy5pbnN0YW5jZXMgKiBSZWNvcmRCeXRlU2l6ZSk7XG4gICAgdGhpcy5fX3JlY29yZHNVMzIgPSBuZXcgVWludDMyQXJyYXkodGhpcy5fX3JlY29yZHNBcnJheUJ1ZmZlcik7XG4gICAgdGhpcy5fX3JlY29yZHNGMzIgPSBuZXcgRmxvYXQzMkFycmF5KHRoaXMuX19yZWNvcmRzQXJyYXlCdWZmZXIpO1xuICAgIHRoaXMuX19ncm91cHNVMzIgPSBuZXcgVWludDMyQXJyYXkoY2FwYWNpdGllcy5ncm91cHMgKiA0KTtcbiAgICB0aGlzLl9fZHJhd0dyb3Vwc1UzMiA9IG5ldyBVaW50MzJBcnJheShjYXBhY2l0aWVzLmRyYXdzKS5maWxsKEludmFsaWRHcm91cCk7XG4gICAgdGhpcy5fX2FyZ3NVMzIgPSBuZXcgVWludDMyQXJyYXkoY2FwYWNpdGllcy5kcmF3cyAqIEFyZ3NXb3JkU2l6ZSk7XG4gICAgdGhpcy5fX2NodW5rc1UzMiA9IG5ldyBVaW50MzJBcnJheShjYXBhY2l0aWVzLmNodW5rcyAqIDIpO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgY2FwYWNpdGllcy5jaHVua3M7IGkrKykge1xuICAgICAgdGhpcy5fX2NodW5rc1UzMltpICogMl0gPSBJbnZhbGlkR3JvdXA7XG4gICAgfVxuICAgIC8vIFRoZSBuZXcgYnVmZmVycyBhcmUgdW5pbml0aWFsaXplZDogdXBsb2FkIHRoZSB3aG9sZSBkcmF3IGdyb3VwIHRhYmxlIChhbGwgaW52YWxpZCkgYW5kIHRoZSBncm91cCB0YWJsZSAoYWxsXG4gICAgLy8gdW51c2VkKSBvbmNlLCBzbyB0aGUgZGlzcGF0Y2hlcyBuZXZlciByZWFkIGdhcmJhZ2UuXG4gICAgdGhpcy5fX3JlY29yZHNEaXJ0eS5jbGVhcigpO1xuICAgIHRoaXMuX19ncm91cHNEaXJ0eS5jbGVhcigpO1xuICAgIHRoaXMuX19ncm91cHNEaXJ0eS5hZGQoMCwgY2FwYWNpdGllcy5ncm91cHMpO1xuICAgIHRoaXMuX19kcmF3R3JvdXBzRGlydHkuY2xlYXIoKTtcbiAgICB0aGlzLl9fZHJhd0dyb3Vwc0RpcnR5LmFkZCgwLCBjYXBhY2l0aWVzLmRyYXdzKTtcbiAgICB0aGlzLl9fYXJnc0RpcnR5LmNsZWFyKCk7XG4gICAgdGhpcy5fX2NodW5rc0RpcnR5LmNsZWFyKCk7XG4gICAgdGhpcy5fX2NodW5rc0RpcnR5LmFkZCgwLCBjYXBhY2l0aWVzLmNodW5rcyk7XG4gICAgdGhpcy5fX3Jlc2V0QmluZEdyb3VwcygpO1xuICB9XG5cbiAgcHJpdmF0ZSBfX3Jlc2V0QmluZEdyb3VwcygpIHtcbiAgICBjb25zdCBwYXNzZXMgPSB0aGlzLl9fcGFzc2VzO1xuICAgIHBhc3Nlcy5jdWxsLmJpbmRHcm91cCA9IHVuZGVmaW5lZDtcbiAgICBwYXNzZXMucHJlZml4LmJpbmRHcm91cCA9IHVuZGVmaW5lZDtcbiAgICBwYXNzZXMuc2NhdHRlci5iaW5kR3JvdXAgPSB1bmRlZmluZWQ7XG4gICAgcGFzc2VzLmZpbmFsaXplLmJpbmRHcm91cCA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fY3VsbEJpbmRHcm91cFN0b3JhZ2VCdWZmZXIgPSB1bmRlZmluZWQ7XG4gIH1cblxuICBwcml2YXRlIF9fZGVzdHJveVRhYmxlcygpIHtcbiAgICB0aGlzLl9fcmVjb3Jkc0J1ZmZlcj8uZGVzdHJveSgpO1xuICAgIHRoaXMuX19ncm91cHNCdWZmZXI/LmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fdmlzaWJsZUNvdW50c0J1ZmZlcj8uZGVzdHJveSgpO1xuICAgIHRoaXMuX19kcmF3R3JvdXBzQnVmZmVyPy5kZXN0cm95KCk7XG4gICAgdGhpcy5fX3Zpc2libGVJZHNCdWZmZXI/LmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fYXJnc0J1ZmZlcj8uZGVzdHJveSgpO1xuICAgIHRoaXMuX19jaHVua3NCdWZmZXI/LmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fY2h1bmtDb3VudHNCdWZmZXI/LmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fY2h1bmtPZmZzZXRzQnVmZmVyPy5kZXN0cm95KCk7XG4gICAgdGhpcy5fX3NjcmF0Y2hJZHNCdWZmZXI/LmRlc3Ryb3koKTtcbiAgfVxuXG4gIHByaXZhdGUgX191cGxvYWREaXJ0eShidWZmZXI6IEdQVUJ1ZmZlciwgbWlycm9yOiBVaW50MzJBcnJheSwgZGlydHk6IERpcnR5U3Bhbiwgd29yZHNQZXJTbG90OiBudW1iZXIpIHtcbiAgICBpZiAoZGlydHkuaXNFbXB0eSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCBiZWdpbiA9IGRpcnR5LmJlZ2luICogd29yZHNQZXJTbG90O1xuICAgIGNvbnN0IGVuZCA9IE1hdGgubWluKGRpcnR5LmVuZCAqIHdvcmRzUGVyU2xvdCwgbWlycm9yLmxlbmd0aCk7XG4gICAgdGhpcy5fX2RldmljZS5xdWV1ZS53cml0ZUJ1ZmZlcihidWZmZXIsIGJlZ2luICogNCwgbWlycm9yLCBiZWdpbiwgZW5kIC0gYmVnaW4pO1xuICAgIGRpcnR5LmNsZWFyKCk7XG4gIH1cblxuICAvKipcbiAgICogUmV3cml0ZXMgdGhlIHJlY29yZHMgb2YgdGhlIGdyb3VwcyB3aG9zZSBtZXNoIHZlcnRleCBwb3NpdGlvbnMgd2VyZSB1cGRhdGVkIGFmdGVyIHRoZSByZWNvcmRzIHdlcmUgd3JpdHRlblxuICAgKiAodGhlIGxvY2FsIEFBQkIgY2hhbmdlZCB3aGlsZSB0aGUgcmVuZGVyIGJ1bmRsZXMgc3RheWVkIHZhbGlkKS5cbiAgICovXG4gIHByaXZhdGUgX19yZWZyZXNoQ2hhbmdlZEJvdW5kcygpIHtcbiAgICBjb25zdCBlbnRyaWVzID0gdGhpcy5fX2dyb3VwVmVydGV4UmFuZ2VzO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgZW50cmllcy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgZW50cnkgPSBlbnRyaWVzW2ldO1xuICAgICAgaWYgKGVudHJ5ID09PSB1bmRlZmluZWQgfHwgZW50cnkubWVzaC5wcmltaXRpdmVQb3NpdGlvblVwZGF0ZUNvdW50ID09PSBlbnRyeS5wb3NpdGlvblVwZGF0ZUNvdW50KSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgZW50cnkucG9zaXRpb25VcGRhdGVDb3VudCA9IGVudHJ5Lm1lc2gucHJpbWl0aXZlUG9zaXRpb25VcGRhdGVDb3VudDtcbiAgICAgIHRoaXMuX193cml0ZUdyb3VwKGVudHJ5LmVuZ2luZSwgZW50cnkubWVzaCwgZW50cnkuZ3JvdXAsIGVudHJ5LmVudGl0eUluZm8sIGVudHJ5LmRlZm9ybSk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFdyaXRlcyB0aGUgZ3JvdXAgdGFibGUgZW50cnkgYW5kIHRoZSBwZXItaW5zdGFuY2UgcmVjb3JkcyBvZiBhIGdyb3VwLlxuICAgKiBUaGUgcmVjb3JkcyBvZiBhIGRlZm9ybWVkIGdyb3VwIHBvaW50IHRvIHRoZSBkZWZvcm1lZCB2ZXJ0aWNlcyAoaW5zdGFuY2UgaWRzIHcpIGFuZCBib3VuZGluZyBib3ggb2YgZWFjaCBpbnN0YW5jZS5cbiAgICovXG4gIHByaXZhdGUgX193cml0ZUdyb3VwKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIG1lc2g6IE1lc2gsXG4gICAgZ3JvdXA6IEdwdUN1bGxpbmdHcm91cCxcbiAgICBlbnRpdHlJbmZvOiBVaW50MzJBcnJheSxcbiAgICBkZWZvcm06IEdwdURlZm9ybUVudHJ5IHwgdW5kZWZpbmVkXG4gICkge1xuICAgIGNvbnN0IGdyb3VwcyA9IHRoaXMuX19ncm91cHNVMzI7XG4gICAgY29uc3QgZyA9IGdyb3VwLmluZGV4ICogNDtcbiAgICBncm91cHNbZ10gPSBncm91cC5pbnN0YW5jZVJhbmdlLm9mZnNldDtcbiAgICBncm91cHNbZyArIDFdID0gZ3JvdXAuaW5zdGFuY2VDb3VudDtcbiAgICBncm91cHNbZyArIDJdID0gZ3JvdXAudmlld0luZGV4O1xuICAgIGdyb3Vwc1tnICsgM10gPSBncm91cC5jaHVua1JhbmdlLm9mZnNldDtcbiAgICB0aGlzLl9fZ3JvdXBzRGlydHkuYWRkKGdyb3VwLmluZGV4LCBncm91cC5pbmRleCArIDEpO1xuICAgIGNvbnN0IGNodW5rcyA9IHRoaXMuX19jaHVua3NVMzI7XG4gICAgZm9yIChsZXQgayA9IDA7IGsgPCBncm91cC5jaHVua0NvdW50OyBrKyspIHtcbiAgICAgIGNodW5rc1soZ3JvdXAuY2h1bmtSYW5nZS5vZmZzZXQgKyBrKSAqIDJdID0gZ3JvdXAuaW5kZXg7XG4gICAgICBjaHVua3NbKGdyb3VwLmNodW5rUmFuZ2Uub2Zmc2V0ICsgaykgKiAyICsgMV0gPSBrICogR3B1Q3VsbGluZ0NodW5rU2l6ZTtcbiAgICB9XG4gICAgdGhpcy5fX2NodW5rc0RpcnR5LmFkZChncm91cC5jaHVua1JhbmdlLm9mZnNldCwgZ3JvdXAuY2h1bmtSYW5nZS5vZmZzZXQgKyBncm91cC5jaHVua0NvdW50KTtcblxuICAgIC8vIFRoZSBzdG9yYWdlIGxvY2F0aW9ucyBvZiB0aGUgU2NlbmVHcmFwaENvbXBvbmVudCBtZW1iZXJzLCB3aXRoIHRoZSBzYW1lIGZvcm11bGEgYXMgdGhlIGdldHRlcnMgZ2VuZXJhdGVkIGJ5XG4gICAgLy8gV2ViR3B1U3RyYXRlZ3lCYXNpYy5nZXRWZXJ0ZXhTaGFkZXJNZXRob2REZWZpbml0aW9uc19zdG9yYWdlQnVmZmVyLlxuICAgIGNvbnN0IGNvdW50UGVyQnVmZmVyVmlldyA9IENvbXBvbmVudC5nZXRDb21wb25lbnRDb3VudFBlckJ1ZmZlclZpZXcoZW5naW5lKS5nZXQoU2NlbmVHcmFwaENvbXBvbmVudCkgPz8gMTtcbiAgICBjb25zdCB3b3JsZE1hdHJpeE9mZnNldHMgPSBDb21wb25lbnQuZ2V0TG9jYXRpb25PZmZzZXRPZk1lbWJlck9mQ29tcG9uZW50KFxuICAgICAgZW5naW5lLFxuICAgICAgU2NlbmVHcmFwaENvbXBvbmVudCxcbiAgICAgICd3b3JsZE1hdHJpeCdcbiAgICApO1xuICAgIGNvbnN0IGlzVmlzaWJsZU9mZnNldHMgPSBDb21wb25lbnQuZ2V0TG9jYXRpb25PZmZzZXRPZk1lbWJlck9mQ29tcG9uZW50KGVuZ2luZSwgU2NlbmVHcmFwaENvbXBvbmVudCwgJ2lzVmlzaWJsZScpO1xuICAgIGNvbnN0IGlzQmlsbGJvYXJkT2Zmc2V0cyA9IENvbXBvbmVudC5nZXRMb2NhdGlvbk9mZnNldE9mTWVtYmVyT2ZDb21wb25lbnQoXG4gICAgICBlbmdpbmUsXG4gICAgICBTY2VuZUdyYXBoQ29tcG9uZW50LFxuICAgICAgJ2lzQmlsbGJvYXJkJ1xuICAgICk7XG5cbiAgICBjb25zdCBhYWJiID0gbWVzaC5BQUJCO1xuICAgIGNvbnN0IGlzQWFiYlZhbGlkID0gIWFhYmIuaXNWYW5pbGxhKCk7XG4gICAgY29uc3QgbWluUG9pbnQgPSBhYWJiLm1pblBvaW50Ll92O1xuICAgIGNvbnN0IG1heFBvaW50ID0gYWFiYi5tYXhQb2ludC5fdjtcbiAgICBjb25zdCBjeCA9IChtaW5Qb2ludFswXSArIG1heFBvaW50WzBdKSAqIDAuNTtcbiAgICBjb25zdCBjeSA9IChtaW5Qb2ludFsxXSArIG1heFBvaW50WzFdKSAqIDAuNTtcbiAgICBjb25zdCBjeiA9IChtaW5Qb2ludFsyXSArIG1heFBvaW50WzJdKSAqIDAuNTtcbiAgICBjb25zdCBleCA9IChtYXhQb2ludFswXSAtIG1pblBvaW50WzBdKSAqIDAuNTtcbiAgICBjb25zdCBleSA9IChtYXhQb2ludFsxXSAtIG1pblBvaW50WzFdKSAqIDAuNTtcbiAgICBjb25zdCBleiA9IChtYXhQb2ludFsyXSAtIG1pblBvaW50WzJdKSAqIDAuNTtcblxuICAgIGNvbnN0IHUzMiA9IHRoaXMuX19yZWNvcmRzVTMyO1xuICAgIGNvbnN0IGYzMiA9IHRoaXMuX19yZWNvcmRzRjMyO1xuICAgIGNvbnN0IGVudGl0aWVzID0gbWVzaC5tZXNoRW50aXRpZXNJbm5lcjtcbiAgICBjb25zdCBkZWZvcm1lciA9IHRoaXMuX19kZWZvcm1lcjtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGdyb3VwLmluc3RhbmNlQ291bnQ7IGkrKykge1xuICAgICAgY29uc3QgciA9IChncm91cC5pbnN0YW5jZVJhbmdlLm9mZnNldCArIGkpICogUmVjb3JkV29yZFNpemU7XG4gICAgICBjb25zdCBzaWQgPSBlbnRpdHlJbmZvWzQgKiBpXTtcbiAgICAgIGNvbnN0IGJ1ZmZlclZpZXdJbmRleCA9IE1hdGguZmxvb3Ioc2lkIC8gY291bnRQZXJCdWZmZXJWaWV3KTtcbiAgICAgIGNvbnN0IGluZGV4SW5CdWZmZXJWaWV3ID0gc2lkICUgY291bnRQZXJCdWZmZXJWaWV3O1xuICAgICAgdTMyW3JdID0gc2lkO1xuICAgICAgdTMyW3IgKyAxXSA9IGVudGl0eUluZm9bNCAqIGkgKyAxXTtcbiAgICAgIHUzMltyICsgMl0gPSBlbnRpdHlJbmZvWzQgKiBpICsgMl07XG4gICAgICAvLyAxICsgdGhlIGZpcnN0IGRlZm9ybWVkIHZlcnRleCBvZiB0aGUgaW5zdGFuY2UsIHJlYWQgYnkgcHJvY2Vzc0dlb21ldHJ5ICgwOiBkZWZvcm1lZCBpbiB0aGUgdmVydGV4IHNoYWRlcikuXG4gICAgICB1MzJbciArIDNdID0gZGVmb3JtICE9PSB1bmRlZmluZWQgPyBkZWZvcm1lci5nZXRJbnN0YW5jZURlZm9ybWVkQmFzZShkZWZvcm0sIGkpICsgMSA6IGVudGl0eUluZm9bNCAqIGkgKyAzXTtcbiAgICAgIGYzMltyICsgNF0gPSBjeDtcbiAgICAgIGYzMltyICsgNV0gPSBjeTtcbiAgICAgIGYzMltyICsgNl0gPSBjejtcbiAgICAgIHUzMltyICsgN10gPSAod29ybGRNYXRyaXhPZmZzZXRzW2J1ZmZlclZpZXdJbmRleF0gPz8gMCkgKyA0ICogaW5kZXhJbkJ1ZmZlclZpZXc7XG4gICAgICBmMzJbciArIDhdID0gZXg7XG4gICAgICBmMzJbciArIDldID0gZXk7XG4gICAgICBmMzJbciArIDEwXSA9IGV6O1xuICAgICAgdTMyW3IgKyAxMV0gPSAoaXNWaXNpYmxlT2Zmc2V0c1tidWZmZXJWaWV3SW5kZXhdID8/IDApICogNCArIGluZGV4SW5CdWZmZXJWaWV3O1xuICAgICAgdTMyW3IgKyAxMl0gPSAoaXNCaWxsYm9hcmRPZmZzZXRzW2J1ZmZlclZpZXdJbmRleF0gPz8gMCkgKiA0ICsgaW5kZXhJbkJ1ZmZlclZpZXc7XG4gICAgICAvLyBUaGUgc2FtZSBleGNlcHRpb24gYXMgdGhlIENQVSBjdWxsaW5nIChNZXNoUmVuZGVyZXJDb21wb25lbnQuX19jdWxsaW5nV2l0aFZpZXdGcnVzdHVtKS5cbiAgICAgIGNvbnN0IGlzQmFja2dyb3VuZEFzc2V0ID0gZW50aXRpZXNbaV0/LmdldFRhZ1ZhbHVlKCd0eXBlJykgPT09ICdiYWNrZ3JvdW5kLWFzc2V0cyc7XG4gICAgICBpZiAoZGVmb3JtICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgLy8gVGhlIGJvdW5kaW5nIGJveCBvZiB0aGUgZGVmb3JtZWQgdmVydGljZXMgaXMgY29tcHV0ZWQgb24gdGhlIEdQVS5cbiAgICAgICAgdTMyW3IgKyAxM10gPSBGbGFnRGVmb3JtZWQgfCAoaXNCYWNrZ3JvdW5kQXNzZXQgPyBGbGFnQWx3YXlzVmlzaWJsZSA6IDApO1xuICAgICAgICB1MzJbciArIDE0XSA9IGRlZm9ybWVyLmdldEluc3RhbmNlQm91bmRzU2xvdChkZWZvcm0sIGkpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdTMyW3IgKyAxM10gPSAhaXNBYWJiVmFsaWQgfHwgaXNCYWNrZ3JvdW5kQXNzZXQgPyBGbGFnQWx3YXlzVmlzaWJsZSA6IDA7XG4gICAgICAgIHUzMltyICsgMTRdID0gMDtcbiAgICAgIH1cbiAgICAgIHUzMltyICsgMTVdID0gMDtcbiAgICB9XG4gICAgdGhpcy5fX3JlY29yZHNEaXJ0eS5hZGQoZ3JvdXAuaW5zdGFuY2VSYW5nZS5vZmZzZXQsIGdyb3VwLmluc3RhbmNlUmFuZ2Uub2Zmc2V0ICsgZ3JvdXAuaW5zdGFuY2VDb3VudCk7XG4gIH1cblxuICBwcml2YXRlIF9fZ2V0T3JDcmVhdGVWaWV3KGVuZ2luZTogRW5naW5lLCBjYW1lcmFTSUQ6IG51bWJlcik6IG51bWJlciB7XG4gICAgaWYgKGNhbWVyYVNJRCA8IDApIHtcbiAgICAgIHJldHVybiAtMTtcbiAgICB9XG4gICAgY29uc3QgY2FtZXJhID0gZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50KENhbWVyYUNvbXBvbmVudCwgY2FtZXJhU0lEKSBhcyBDYW1lcmFDb21wb25lbnQgfCB1bmRlZmluZWQ7XG4gICAgaWYgKGNhbWVyYSA9PSBudWxsKSB7XG4gICAgICByZXR1cm4gLTE7XG4gICAgfVxuICAgIGxldCB2aWV3SW5kZXggPSB0aGlzLl9fdmlld0luZGV4T2ZDYW1lcmEuZ2V0KGNhbWVyYSk7XG4gICAgaWYgKHZpZXdJbmRleCA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICB2aWV3SW5kZXggPSB0aGlzLl9fdmlld3MubGVuZ3RoO1xuICAgICAgdGhpcy5fX3ZpZXdzLnB1c2goeyBjYW1lcmEgfSk7XG4gICAgICB0aGlzLl9fdmlld0luZGV4T2ZDYW1lcmEuc2V0KGNhbWVyYSwgdmlld0luZGV4KTtcbiAgICB9XG4gICAgcmV0dXJuIHZpZXdJbmRleDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb21wdXRlcyB0aGUgZnJ1c3RhIG9mIHRoZSB2aWV3cyBmcm9tIHRoZWlyIGNhbWVyYXMgYW5kIHVwbG9hZHMgdGhlbSB3aGVuIHRoZXkgY2hhbmdlZC5cbiAgICogQHJldHVybnMgVHJ1ZSB3aGVuIGEgdmlldyBjaGFuZ2VkXG4gICAqL1xuICBwcml2YXRlIF9fdXBkYXRlVmlld3MoKTogYm9vbGVhbiB7XG4gICAgY29uc3Qgdmlld3MgPSB0aGlzLl9fdmlld3M7XG4gICAgY29uc3Qgdmlld0NvdW50ID0gdmlld3MubGVuZ3RoO1xuICAgIGlmICh2aWV3Q291bnQgPT09IDApIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgbGV0IHJlc2l6ZWQgPSBmYWxzZTtcbiAgICBpZiAodGhpcy5fX3ZpZXdzQnVmZmVyID09IG51bGwgfHwgdGhpcy5fX3ZpZXdzQ2FwYWNpdHkgPCB2aWV3Q291bnQpIHtcbiAgICAgIHRoaXMuX192aWV3c0J1ZmZlcj8uZGVzdHJveSgpO1xuICAgICAgdGhpcy5fX3ZpZXdzQ2FwYWNpdHkgPSBNYXRoLm1heCg4LCB0aGlzLl9fdmlld3NDYXBhY2l0eSAqIDIsIHZpZXdDb3VudCk7XG4gICAgICB0aGlzLl9fdmlld3NCdWZmZXIgPSB0aGlzLl9fZGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICAgIGxhYmVsOiAnR3B1Q3VsbGluZy52aWV3cycsXG4gICAgICAgIHNpemU6IHRoaXMuX192aWV3c0NhcGFjaXR5ICogVmlld0J5dGVTaXplLFxuICAgICAgICB1c2FnZTogR1BVQnVmZmVyVXNhZ2UuU1RPUkFHRSB8IEdQVUJ1ZmZlclVzYWdlLkNPUFlfRFNULFxuICAgICAgfSk7XG4gICAgICB0aGlzLl9fdmlld3NGMzIgPSBuZXcgRmxvYXQzMkFycmF5KHRoaXMuX192aWV3c0NhcGFjaXR5ICogVmlld1dvcmRTaXplKTtcbiAgICAgIHRoaXMuX191cGxvYWRlZFZpZXdzRjMyID0gbmV3IEZsb2F0MzJBcnJheSh0aGlzLl9fdmlld3NDYXBhY2l0eSAqIFZpZXdXb3JkU2l6ZSk7XG4gICAgICB0aGlzLl9fcGFzc2VzLmN1bGwuYmluZEdyb3VwID0gdW5kZWZpbmVkO1xuICAgICAgcmVzaXplZCA9IHRydWU7XG4gICAgfVxuICAgIGNvbnN0IGRhdGEgPSB0aGlzLl9fdmlld3NGMzI7XG4gICAgZm9yIChsZXQgdiA9IDA7IHYgPCB2aWV3Q291bnQ7IHYrKykge1xuICAgICAgY29uc3QgY2FtZXJhID0gdmlld3Nbdl0uY2FtZXJhO1xuICAgICAgY29uc3QgYmFzZSA9IHYgKiBWaWV3V29yZFNpemU7XG4gICAgICBpZiAoIWNhbWVyYS5faXNBbGl2ZSkge1xuICAgICAgICAvLyBBIGRlYWQgY2FtZXJhIGRvZXMgbm90IGN1bGwgKGl0cyBidW5kbGVzIGFyZSBkcm9wcGVkIHdpdGggdGhlIGNhbWVyYSkuXG4gICAgICAgIGRhdGFbYmFzZV0gPSAwO1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNhbWVyYS51cGRhdGVGcnVzdHVtKCk7XG4gICAgICBjb25zdCBmcnVzdHVtID0gY2FtZXJhLmZydXN0dW07XG4gICAgICBkYXRhW2Jhc2VdID0gMTtcbiAgICAgIGRhdGFbYmFzZSArIDFdID0gMDtcbiAgICAgIGRhdGFbYmFzZSArIDJdID0gMDtcbiAgICAgIGRhdGFbYmFzZSArIDNdID0gMDtcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgNjsgaSsrKSB7XG4gICAgICAgIGNvbnN0IHBsYW5lID0gZnJ1c3R1bS5nZXRQbGFuZShpKS5fdjtcbiAgICAgICAgY29uc3QgcCA9IGJhc2UgKyA0ICsgaSAqIDQ7XG4gICAgICAgIGRhdGFbcF0gPSBwbGFuZVswXTtcbiAgICAgICAgZGF0YVtwICsgMV0gPSBwbGFuZVsxXTtcbiAgICAgICAgZGF0YVtwICsgMl0gPSBwbGFuZVsyXTtcbiAgICAgICAgZGF0YVtwICsgM10gPSBwbGFuZVszXTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IGNvcm5lcnMgPSBmcnVzdHVtLmNvcm5lcnM7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IDg7IGkrKykge1xuICAgICAgICBjb25zdCBjb3JuZXIgPSBjb3JuZXJzW2ldLl92O1xuICAgICAgICBjb25zdCBwID0gYmFzZSArIDI4ICsgaSAqIDQ7XG4gICAgICAgIGRhdGFbcF0gPSBjb3JuZXJbMF07XG4gICAgICAgIGRhdGFbcCArIDFdID0gY29ybmVyWzFdO1xuICAgICAgICBkYXRhW3AgKyAyXSA9IGNvcm5lclsyXTtcbiAgICAgICAgZGF0YVtwICsgM10gPSAxO1xuICAgICAgfVxuICAgIH1cbiAgICBjb25zdCB1c2VkTGVuZ3RoID0gdmlld0NvdW50ICogVmlld1dvcmRTaXplO1xuICAgIGNvbnN0IHVwbG9hZGVkID0gdGhpcy5fX3VwbG9hZGVkVmlld3NGMzI7XG4gICAgbGV0IGNoYW5nZWQgPSByZXNpemVkO1xuICAgIGlmICghY2hhbmdlZCkge1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCB1c2VkTGVuZ3RoOyBpKyspIHtcbiAgICAgICAgaWYgKGRhdGFbaV0gIT09IHVwbG9hZGVkW2ldKSB7XG4gICAgICAgICAgY2hhbmdlZCA9IHRydWU7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgaWYgKGNoYW5nZWQpIHtcbiAgICAgIHRoaXMuX19kZXZpY2UucXVldWUud3JpdGVCdWZmZXIodGhpcy5fX3ZpZXdzQnVmZmVyISwgMCwgZGF0YSwgMCwgdXNlZExlbmd0aCk7XG4gICAgICB1cGxvYWRlZC5zZXQoZGF0YS5zdWJhcnJheSgwLCB1c2VkTGVuZ3RoKSk7XG4gICAgfVxuICAgIHJldHVybiBjaGFuZ2VkO1xuICB9XG59XG4iXSwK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Q25DLFlBQUksS0FBSyxDQUFDLE1BQU0sU0FBUyxDQUFDLEdBQUc7QUFDM0Isb0JBQVU7QUFDVjtBQUFBLFFBQ0Y7QUFBQSxNQUNGO0FBQUEsSUFDRjtBQUNBLFFBQUksU0FBUztBQUNYLFdBQUtZLEdBQVMsTUFBTSxZQUFZLEtBQUt5QixJQUFnQixHQUFHLE1BQU0sR0FBRyxVQUFVO0FBQzNFLGVBQVMsSUFBSSxLQUFLLFNBQVMsR0FBRyxVQUFVLENBQUM7QUFBQSxJQUMzQztBQUNBLFdBQU87QUFBQSxFQUNUO0FBQ0Y7IiwKICAibmFtZXMiOiBbIl9fcGFyYW1zQXJyYXkiLCAiX192aWV3c0NhcGFjaXR5IiwgIl9fdmlld3NGMzIiLCAiX191cGxvYWRlZFZpZXdzRjMyIiwgIl9fcmVjb3Jkc0RpcnR5IiwgIl9fZ3JvdXBzRGlydHkiLCAiX19kcmF3R3JvdXBzRGlydHkiLCAiX19hcmdzRGlydHkiLCAiX19jaHVua3NEaXJ0eSIsICJfX2dyb3VwVmVydGV4UmFuZ2VzIiwgIl9fdmlld3MiLCAiX192aWV3SW5kZXhPZkNhbWVyYSIsICJfX2lucHV0c0RpcnR5IiwgIl9fbGFzdFBvc2l0aW9uVXBkYXRlVmVyc2lvbiIsICJfX2xhc3RFbmNvZGVkUmVnaXN0cnlWZXJzaW9uIiwgIl9fZGV2aWNlIiwgIl9fcmVnaXN0cnkiLCAiX19kZWZvcm1lciIsICJfX3Bhc3NlcyIsICJfX3BhcmFtc0J1ZmZlciIsICJfX2NyZWF0ZVRhYmxlcyIsICJfX2dldE9yQ3JlYXRlVmlldyIsICJfX3Zpc2libGVJZHNCdWZmZXIiLCAiX193cml0ZUdyb3VwIiwgIl9fYXJnc1UzMiIsICJfX2RyYXdHcm91cHNVMzIiLCAiX19hcmdzQnVmZmVyIiwgIl9fdXBkYXRlVmlld3MiLCAiX19yZWZyZXNoQ2hhbmdlZEJvdW5kcyIsICJfX2N1bGxCaW5kR3JvdXBTdG9yYWdlQnVmZmVyIiwgIl9fdXBsb2FkRGlydHkiLCAiX19yZWNvcmRzQnVmZmVyIiwgIl9fcmVjb3Jkc1UzMiIsICJfX2dyb3Vwc0J1ZmZlciIsICJfX2dyb3Vwc1UzMiIsICJfX2NodW5rc0J1ZmZlciIsICJfX2NodW5rc1UzMiIsICJfX2RyYXdHcm91cHNCdWZmZXIiLCAiX19jdWxsQmluZEdyb3VwQm91bmRzQnVmZmVyIiwgIl9fY3JlYXRlQmluZEdyb3VwIiwgIl9fdmlld3NCdWZmZXIiLCAiX19zY3JhdGNoSWRzQnVmZmVyIiwgIl9fY2h1bmtDb3VudHNCdWZmZXIiLCAiX19jaHVua09mZnNldHNCdWZmZXIiLCAiX192aXNpYmxlQ291bnRzQnVmZmVyIiwgIl9fZ2V0R3Jvd25DYXBhY2l0aWVzIiwgIl9fZGVzdHJveVRhYmxlcyIsICJfX3JlY29yZHNBcnJheUJ1ZmZlciIsICJfX3JlY29yZHNGMzIiLCAiX19yZXNldEJpbmRHcm91cHMiXQp9Cg==
