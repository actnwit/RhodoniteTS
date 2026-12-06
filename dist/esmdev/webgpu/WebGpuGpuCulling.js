// src/webgpu/WebGpuGpuCulling.ts
import { CameraComponent } from "../foundation/components/Camera/CameraComponent.js";
import { SceneGraphComponent } from "../foundation/components/SceneGraph/SceneGraphComponent.js";
import { Component } from "../foundation/core/Component.js";
import { Mesh } from "../foundation/geometry/Mesh.js";
import { DirtyRange } from "./DirtyRange.js";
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
    this.YI = new Uint32Array(ParamsByteSize / 4);
    this.mI = 0;
    this.QI = new Float32Array(0);
    this.RI = new Float32Array(0);
    this.HI = new DirtyRange();
    this.tI = new DirtyRange();
    this.uI = new DirtyRange();
    this.MI = new DirtyRange();
    this.vI = new DirtyRange();
    /**
     * The live group of each group slot, with the vertex buffer range of its visible instances and the source of its
     * records. `positionUpdateCount` is the mesh's `primitivePositionUpdateCount` the local AABB was written for.
     */
    this.nI = [];
    this.NI = [];
    this.SI = /* @__PURE__ */ new Map();
    this.wI = true;
    /** `Mesh._primitivePositionUpdateVersion` when the records were last revalidated. */
    this.TI = -1;
    this.UI = -1;
    this.LH = device;
    this.hI = new GpuCullingRegistry(InitialCapacities);
    this.iI = new WebGpuVertexDeformer(device);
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
    this.yI = {
      cull: createStage("cullChunks", cullChunksWgsl, "cullChunks", [r, u, r, r, r, r, w, w, r]),
      prefix: createStage("prefixGroups", prefixGroupsWgsl, "prefixGroups", [u, r, r, w, w]),
      scatter: createStage("scatter", scatterWgsl, "scatter", [u, r, r, r, r, r, w]),
      finalize: createStage("finalize", finalizeWgsl, "finalize", [u, r, r, w])
    };
    this.jI = device.createBuffer({
      label: "GpuCulling.params",
      size: ParamsByteSize,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
    });
    this.VI(InitialCapacities);
  }
  /** The bookkeeping of the allocations (exposed for tests and statistics). */
  get registry() {
    return this.hI;
  }
  /** The vertex deformation of the deformed meshes (exposed for tests and statistics). */
  get deformer() {
    return this.iI;
  }
  /** The deformed vertices, bound at group 0, binding 4 of the draws (see processGeometry). */
  get deformedVerticesBuffer() {
    return this.iI.deformedVerticesBuffer;
  }
  /** Starts a render bundle recording. See GpuCullingRegistry.beginRecording. */
  beginRecording() {
    this.hI.beginRecording();
  }
  /** Whether a render bundle recording is in progress. */
  get isRecording() {
    return this.hI.isRecording;
  }
  /** Finishes a render bundle recording. See GpuCullingRegistry.finishRecording. */
  finishRecording(bundleKey) {
    this.hI.finishRecording(bundleKey);
  }
  /** Drops the render bundle recording in progress. See GpuCullingRegistry.abortRecording. */
  abortRecording() {
    this.hI.abortRecording();
  }
  /** Retires the allocations of all the cached render bundles (the bundle cache is cleared). */
  retireAllBundles() {
    this.hI.retireAllBundles();
  }
  /**
   * Marks the inputs of the culling (the GPU instance data: transforms, visibility, cameras) as changed, so the
   * next `encode` dispatches the culling.
   */
  markInputsDirty() {
    this.wI = true;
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
    const registry = this.hI;
    if (!registry.isRecording) {
      return void 0;
    }
    const entityInfo = mesh._variationEntityInfo;
    const instanceCount = mesh.meshEntitiesInner.length;
    if (entityInfo === void 0 || entityInfo.length !== instanceCount * 4 || instanceCount === 0) {
      return void 0;
    }
    const viewIndex = this.ZI(engine, cameraSID);
    if (viewIndex < 0) {
      return void 0;
    }
    const group = registry.getOrAllocateGroup(mesh, viewIndex, instanceCount);
    if (group === void 0) {
      return void 0;
    }
    let groupEntry = this.nI[group.index];
    if (groupEntry === void 0 || groupEntry.group !== group) {
      const needsDeformation = mesh._needsComputeDeformation;
      const deform = needsDeformation ? this.iI.acquire(engine, mesh, entityInfo) : void 0;
      groupEntry = {
        group,
        range: {
          buffer: this.AI,
          offset: group.rangeBase * InstanceByteSize,
          size: instanceCount * InstanceByteSize
        },
        engine,
        mesh,
        entityInfo,
        positionUpdateCount: mesh.primitivePositionUpdateCount,
        deform,
        isDeformFailed: needsDeformation && deform === void 0
      };
      this.nI[group.index] = groupEntry;
      this.WI(engine, mesh, group, entityInfo, deform);
    }
    if (groupEntry.isDeformFailed) {
      return void 0;
    }
    let deformedVertexOffset;
    if (groupEntry.deform !== void 0) {
      deformedVertexOffset = this.iI.getPrimitiveOffset(groupEntry.deform, primitive);
      if (deformedVertexOffset === void 0) {
        return void 0;
      }
    }
    const slot = registry.allocateDraw();
    if (slot < 0) {
      return void 0;
    }
    const args = this.LI;
    const argsBase = slot * ArgsWordSize;
    args[argsBase] = elementCount;
    args[argsBase + 1] = 0;
    args[argsBase + 2] = 0;
    args[argsBase + 3] = 0;
    args[argsBase + 4] = 0;
    this.MI.add(slot, slot + 1);
    this.GI[slot] = group.index;
    this.uI.add(slot, slot + 1);
    return {
      instanceVertexBuffer: groupEntry.range,
      indirectBuffer: this.pI,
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
    const registry = this.hI;
    const groupCount = registry.groupHighWater;
    const drawCount = registry.drawHighWater;
    if (storageBuffer == null || groupCount === 0) {
      return void 0;
    }
    const viewsChanged = this._I();
    const positionUpdateVersion = Mesh._primitivePositionUpdateVersion;
    if (positionUpdateVersion !== this.TI) {
      this.TI = positionUpdateVersion;
      this.$I();
    }
    const deformer = this.iI;
    deformer.refresh();
    const needsDeformation = deformer.hasEntries && (this.wI || deformer.isChanged || this.oI !== storageBuffer);
    if (!this.wI && !needsDeformation && this.HI.isEmpty && !viewsChanged && registry.version === this.UI && this.oI === storageBuffer) {
      return void 0;
    }
    this.wI = false;
    this.UI = registry.version;
    const device = this.LH;
    this.xI(this.zI, this.KI, this.HI, RecordWordSize);
    this.xI(this.lI, this.FI, this.tI, GroupByteSize / 4);
    this.xI(this.qI, this.sI, this.vI, ChunkByteSize / 4);
    this.xI(this.CI, this.GI, this.uI, 1);
    this.xI(this.pI, this.LI, this.MI, ArgsWordSize);
    const chunkCount = registry.chunkHighWater;
    const chunksPerRow = Math.max(1, Math.min(chunkCount, MaxWorkgroupsPerDimension));
    const params = this.YI;
    params[0] = groupCount;
    params[1] = drawCount;
    params[2] = chunkCount;
    params[3] = chunksPerRow;
    device.queue.writeBuffer(this.jI, 0, params);
    const passes = this.yI;
    if (passes.cull.bindGroup == null || this.oI !== storageBuffer || this.OI !== deformer.boundsBuffer) {
      passes.cull.bindGroup = this.II(passes.cull, [
        storageBuffer,
        this.jI,
        this.zI,
        this.lI,
        this.kI,
        this.qI,
        this.EI,
        this.rI,
        deformer.boundsBuffer
      ]);
      this.oI = storageBuffer;
      this.OI = deformer.boundsBuffer;
    }
    (_b = (_a = passes.prefix).bindGroup) != null ? _b : _a.bindGroup = this.II(passes.prefix, [
      this.jI,
      this.lI,
      this.rI,
      this.DI,
      this.BI
    ]);
    (_d = (_c = passes.scatter).bindGroup) != null ? _d : _c.bindGroup = this.II(passes.scatter, [
      this.jI,
      this.lI,
      this.qI,
      this.rI,
      this.DI,
      this.EI,
      this.AI
    ]);
    (_f = (_e = passes.finalize).bindGroup) != null ? _f : _e.bindGroup = this.II(passes.finalize, [
      this.jI,
      this.BI,
      this.CI,
      this.pI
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
  II(stage, buffers) {
    return this.LH.createBindGroup({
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
    const registry = this.hI;
    const released = registry.releaseRetired();
    if (released !== void 0) {
      const groups = this.FI;
      for (const group of released.groups) {
        groups[group.index * 4 + 1] = 0;
        this.tI.add(group.index, group.index + 1);
        const chunks = this.sI;
        for (let k = 0; k < group.chunkCount; k++) {
          chunks[(group.chunkBase + k) * 2] = InvalidGroup;
          chunks[(group.chunkBase + k) * 2 + 1] = 0;
        }
        this.vI.add(group.chunkBase, group.chunkBase + group.chunkCount);
        const groupEntry = this.nI[group.index];
        if ((groupEntry == null ? void 0 : groupEntry.group) === group) {
          if (groupEntry.deform !== void 0) {
            this.iI.release(groupEntry.deform);
          }
          this.nI[group.index] = void 0;
        }
      }
      const drawGroups = this.GI;
      for (const draw of released.draws) {
        drawGroups[draw] = InvalidGroup;
        this.uI.add(draw, draw + 1);
      }
    }
    const deformer = this.iI;
    const cullingCapacities = this.aJ();
    const deformCapacities = deformer.getGrownCapacities();
    if (cullingCapacities === void 0 && deformCapacities === void 0 && !deformer.isResetRequested) {
      return false;
    }
    const capacities = cullingCapacities != null ? cullingCapacities : { ...registry.capacities };
    this.XI();
    this.VI(capacities);
    registry.reset(capacities);
    deformer.reset(deformCapacities != null ? deformCapacities : { ...deformer.capacities });
    this.nI.length = 0;
    this.wI = true;
    return true;
  }
  /**
   * The capacities the culling tables must grow to after an allocation failed, or undefined when they did not
   * overflow or cannot grow (the device limits are reached).
   */
  aJ() {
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
    this.XI();
    this.iI.destroy();
    this.jI.destroy();
    (_a = this.kI) == null ? void 0 : _a.destroy();
    this.kI = void 0;
  }
  VI(capacities) {
    const device = this.LH;
    const usage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;
    this.zI = device.createBuffer({
      label: "GpuCulling.records",
      size: capacities.instances * RecordByteSize,
      usage
    });
    this.lI = device.createBuffer({
      label: "GpuCulling.groups",
      size: capacities.groups * GroupByteSize,
      usage
    });
    this.BI = device.createBuffer({
      label: "GpuCulling.visibleCounts",
      size: capacities.groups * 4,
      usage: GPUBufferUsage.STORAGE
    });
    this.CI = device.createBuffer({
      label: "GpuCulling.drawGroups",
      size: capacities.draws * 4,
      usage
    });
    this.AI = device.createBuffer({
      label: "GpuCulling.visibleIds",
      size: capacities.instances * InstanceByteSize,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.STORAGE
    });
    this.qI = device.createBuffer({
      label: "GpuCulling.chunks",
      size: capacities.chunks * ChunkByteSize,
      usage
    });
    this.rI = device.createBuffer({
      label: "GpuCulling.chunkCounts",
      size: capacities.chunks * 4,
      usage: GPUBufferUsage.STORAGE
    });
    this.DI = device.createBuffer({
      label: "GpuCulling.chunkOffsets",
      size: capacities.chunks * 4,
      usage: GPUBufferUsage.STORAGE
    });
    this.EI = device.createBuffer({
      label: "GpuCulling.scratchIds",
      size: capacities.instances * InstanceByteSize,
      usage: GPUBufferUsage.STORAGE
    });
    this.pI = device.createBuffer({
      label: "GpuCulling.args",
      size: capacities.draws * GpuCullingArgsByteSize,
      // COPY_SRC lets tests and tools read back the culled instance counts.
      usage: GPUBufferUsage.INDIRECT | GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC
    });
    this.JI = new ArrayBuffer(capacities.instances * RecordByteSize);
    this.KI = new Uint32Array(this.JI);
    this.PI = new Float32Array(this.JI);
    this.FI = new Uint32Array(capacities.groups * 4);
    this.GI = new Uint32Array(capacities.draws).fill(InvalidGroup);
    this.LI = new Uint32Array(capacities.draws * ArgsWordSize);
    this.sI = new Uint32Array(capacities.chunks * 2);
    for (let i = 0; i < capacities.chunks; i++) {
      this.sI[i * 2] = InvalidGroup;
    }
    this.HI.clear();
    this.tI.clear();
    this.tI.add(0, capacities.groups);
    this.uI.clear();
    this.uI.add(0, capacities.draws);
    this.MI.clear();
    this.vI.clear();
    this.vI.add(0, capacities.chunks);
    this.bJ();
  }
  bJ() {
    const passes = this.yI;
    passes.cull.bindGroup = void 0;
    passes.prefix.bindGroup = void 0;
    passes.scatter.bindGroup = void 0;
    passes.finalize.bindGroup = void 0;
    this.oI = void 0;
  }
  XI() {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
    (_a = this.zI) == null ? void 0 : _a.destroy();
    (_b = this.lI) == null ? void 0 : _b.destroy();
    (_c = this.BI) == null ? void 0 : _c.destroy();
    (_d = this.CI) == null ? void 0 : _d.destroy();
    (_e = this.AI) == null ? void 0 : _e.destroy();
    (_f = this.pI) == null ? void 0 : _f.destroy();
    (_g = this.qI) == null ? void 0 : _g.destroy();
    (_h = this.rI) == null ? void 0 : _h.destroy();
    (_i = this.DI) == null ? void 0 : _i.destroy();
    (_j = this.EI) == null ? void 0 : _j.destroy();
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
   * Rewrites the records of the groups whose mesh vertex positions were updated after the records were written
   * (the local AABB changed while the render bundles stayed valid).
   */
  $I() {
    const entries = this.nI;
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (entry === void 0 || entry.mesh.primitivePositionUpdateCount === entry.positionUpdateCount) {
        continue;
      }
      entry.positionUpdateCount = entry.mesh.primitivePositionUpdateCount;
      this.WI(entry.engine, entry.mesh, entry.group, entry.entityInfo, entry.deform);
    }
  }
  /**
   * Writes the group table entry and the per-instance records of a group.
   * The records of a deformed group point to the deformed vertices (instance ids w) and bounding box of each instance.
   */
  WI(engine, mesh, group, entityInfo, deform) {
    var _a, _b, _c, _d, _e;
    const groups = this.FI;
    const g = group.index * 4;
    groups[g] = group.rangeBase;
    groups[g + 1] = group.instanceCount;
    groups[g + 2] = group.viewIndex;
    groups[g + 3] = group.chunkBase;
    this.tI.add(group.index, group.index + 1);
    const chunks = this.sI;
    for (let k = 0; k < group.chunkCount; k++) {
      chunks[(group.chunkBase + k) * 2] = group.index;
      chunks[(group.chunkBase + k) * 2 + 1] = k * GpuCullingChunkSize;
    }
    this.vI.add(group.chunkBase, group.chunkBase + group.chunkCount);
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
    const u32 = this.KI;
    const f32 = this.PI;
    const entities = mesh.meshEntitiesInner;
    const deformer = this.iI;
    for (let i = 0; i < group.instanceCount; i++) {
      const r = (group.rangeBase + i) * RecordWordSize;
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
    this.HI.add(group.rangeBase, group.rangeBase + group.instanceCount);
  }
  ZI(engine, cameraSID) {
    if (cameraSID < 0) {
      return -1;
    }
    const camera = engine.componentRepository.getComponent(CameraComponent, cameraSID);
    if (camera == null) {
      return -1;
    }
    let viewIndex = this.SI.get(camera);
    if (viewIndex === void 0) {
      viewIndex = this.NI.length;
      this.NI.push({ camera });
      this.SI.set(camera, viewIndex);
    }
    return viewIndex;
  }
  /**
   * Computes the frusta of the views from their cameras and uploads them when they changed.
   * @returns True when a view changed
   */
  _I() {
    var _a;
    const views = this.NI;
    const viewCount = views.length;
    if (viewCount === 0) {
      return false;
    }
    let resized = false;
    if (this.kI == null || this.mI < viewCount) {
      (_a = this.kI) == null ? void 0 : _a.destroy();
      this.mI = Math.max(8, this.mI * 2, viewCount);
      this.kI = this.LH.createBuffer({
        label: "GpuCulling.views",
        size: this.mI * ViewByteSize,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
      });
      this.QI = new Float32Array(this.mI * ViewWordSize);
      this.RI = new Float32Array(this.mI * ViewWordSize);
      this.yI.cull.bindGroup = void 0;
      resized = true;
    }
    const data = this.QI;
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
    const uploaded = this.RI;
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
      this.LH.queue.writeBuffer(this.kI, 0, data, 0, usedLength);
      uploaded.set(data.subarray(0, usedLength));
    }
    return changed;
  }
};
export {
  GpuCullingArgsByteSize,
  WebGpuGpuCulling
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vc3JjL3dlYmdwdS9XZWJHcHVHcHVDdWxsaW5nLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgeyBDYW1lcmFDb21wb25lbnQgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvQ2FtZXJhL0NhbWVyYUNvbXBvbmVudCc7XG5pbXBvcnQgeyBTY2VuZUdyYXBoQ29tcG9uZW50IH0gZnJvbSAnLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL1NjZW5lR3JhcGgvU2NlbmVHcmFwaENvbXBvbmVudCc7XG5pbXBvcnQgeyBDb21wb25lbnQgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2NvcmUvQ29tcG9uZW50JztcbmltcG9ydCB7IE1lc2ggfSBmcm9tICcuLi9mb3VuZGF0aW9uL2dlb21ldHJ5L01lc2gnO1xuaW1wb3J0IHR5cGUgeyBQcmltaXRpdmUgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgeyBEaXJ0eVJhbmdlIH0gZnJvbSAnLi9EaXJ0eVJhbmdlJztcbmltcG9ydCB7XG4gIHR5cGUgR3B1Q3VsbGluZ0NhcGFjaXRpZXMsXG4gIEdwdUN1bGxpbmdDaHVua1NpemUsXG4gIHR5cGUgR3B1Q3VsbGluZ0dyb3VwLFxuICBHcHVDdWxsaW5nUmVnaXN0cnksXG59IGZyb20gJy4vR3B1Q3VsbGluZ1JlZ2lzdHJ5JztcbmltcG9ydCB0eXBlIHsgR3B1RGVmb3JtRW50cnkgfSBmcm9tICcuL0dwdURlZm9ybVJlZ2lzdHJ5JztcbmltcG9ydCB7IGN1bGxDaHVua3NXZ3NsLCBmaW5hbGl6ZVdnc2wsIHByZWZpeEdyb3Vwc1dnc2wsIHNjYXR0ZXJXZ3NsIH0gZnJvbSAnLi9XZWJHcHVHcHVDdWxsaW5nU2hhZGVycyc7XG5pbXBvcnQgdHlwZSB7IFdlYkdwdUdwdVRpbWVyIH0gZnJvbSAnLi9XZWJHcHVHcHVUaW1lcic7XG5pbXBvcnQgeyB0eXBlIEdwdURlZm9ybU1vcnBoQnVmZmVycywgV2ViR3B1VmVydGV4RGVmb3JtZXIgfSBmcm9tICcuL1dlYkdwdVZlcnRleERlZm9ybWVyJztcblxuY29uc3QgV29ya2dyb3VwU2l6ZSA9IDY0O1xuY29uc3QgTWF4V29ya2dyb3Vwc1BlckRpbWVuc2lvbiA9IDY1NTM1O1xuLyoqIFRoZSBieXRlIHNpemUgb2YgYSBDdWxsUmVjb3JkLiAqL1xuY29uc3QgUmVjb3JkQnl0ZVNpemUgPSA2NDtcbmNvbnN0IFJlY29yZFdvcmRTaXplID0gUmVjb3JkQnl0ZVNpemUgLyA0O1xuLyoqIFRoZSBieXRlIHNpemUgb2YgYSBDdWxsR3JvdXAuICovXG5jb25zdCBHcm91cEJ5dGVTaXplID0gMTY7XG4vKiogVGhlIGJ5dGUgc2l6ZSBvZiBhIEN1bGxWaWV3ICgxIGhlYWRlciArIDYgcGxhbmVzICsgOCBjb3JuZXJzKS4gKi9cbmNvbnN0IFZpZXdXb3JkU2l6ZSA9IDE1ICogNDtcbmNvbnN0IFZpZXdCeXRlU2l6ZSA9IFZpZXdXb3JkU2l6ZSAqIDQ7XG4vKiogVGhlIGJ5dGUgc2l6ZSBvZiB0aGUgaW5kaXJlY3QgYXJndW1lbnRzIG9mIGEgZHJhdyAoZHJhd0luZGV4ZWRJbmRpcmVjdCB1c2VzIDUgdTMyLCBkcmF3SW5kaXJlY3QgNCB1MzIpLiAqL1xuZXhwb3J0IGNvbnN0IEdwdUN1bGxpbmdBcmdzQnl0ZVNpemUgPSAyMDtcbmNvbnN0IEFyZ3NXb3JkU2l6ZSA9IEdwdUN1bGxpbmdBcmdzQnl0ZVNpemUgLyA0O1xuLyoqIFRoZSBieXRlIHNpemUgb2YgYSB2aXNpYmxlIGluc3RhbmNlICh0aGUgaW5zdGFuY2UgdmFyaWF0aW9uIGRhdGEsIHVpbnQzMng0KS4gKi9cbmNvbnN0IEluc3RhbmNlQnl0ZVNpemUgPSAxNjtcbmNvbnN0IFBhcmFtc0J5dGVTaXplID0gMTY7XG5jb25zdCBJbnZhbGlkR3JvdXAgPSAweGZmZmZmZmZmO1xuY29uc3QgRmxhZ0Fsd2F5c1Zpc2libGUgPSAxO1xuY29uc3QgRmxhZ0RlZm9ybWVkID0gMjtcblxuLyoqIFRoZSBieXRlIHNpemUgb2YgYSBjaHVuayB0YWJsZSBlbnRyeSAoZ3JvdXAgaW5kZXgsIGZpcnN0IGluc3RhbmNlIGluIHRoZSBncm91cCkuICovXG5jb25zdCBDaHVua0J5dGVTaXplID0gODtcblxuY29uc3QgSW5pdGlhbENhcGFjaXRpZXM6IEdwdUN1bGxpbmdDYXBhY2l0aWVzID0geyBpbnN0YW5jZXM6IDgxOTIsIGdyb3VwczogMjA0OCwgZHJhd3M6IDQwOTYsIGNodW5rczogNDA5NiB9O1xuXG4vKiogQW4gaW5kaXJlY3QgZHJhdyByZWdpc3RlcmVkIGZvciBHUFUgY3VsbGluZy4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgR3B1Q3VsbGVkRHJhdyB7XG4gIC8qKiBUaGUgcmFuZ2Ugb2YgdGhlIHZpc2libGUgaW5zdGFuY2UgYnVmZmVyIHRvIGJpbmQgYXMgdGhlIGluc3RhbmNlIHZlcnRleCBidWZmZXIgKHNsb3QgMCkuICovXG4gIHJlYWRvbmx5IGluc3RhbmNlVmVydGV4QnVmZmVyOiB7IGJ1ZmZlcjogR1BVQnVmZmVyOyBvZmZzZXQ6IG51bWJlcjsgc2l6ZTogbnVtYmVyIH07XG4gIC8qKiBUaGUgaW5kaXJlY3QgYnVmZmVyIG9mIHRoZSBkcmF3LiAqL1xuICByZWFkb25seSBpbmRpcmVjdEJ1ZmZlcjogR1BVQnVmZmVyO1xuICAvKiogVGhlIGJ5dGUgb2Zmc2V0IG9mIHRoZSBkcmF3J3MgYXJndW1lbnRzIGluIGBpbmRpcmVjdEJ1ZmZlcmAuICovXG4gIHJlYWRvbmx5IGluZGlyZWN0T2Zmc2V0OiBudW1iZXI7XG4gIC8qKlxuICAgKiBGb3IgYSBtZXNoIGRlZm9ybWVkIGJ5IHRoZSBjb21wdXRlIHNoYWRlciAoV2ViR3B1VmVydGV4RGVmb3JtZXIpOiB0aGUgaW5kZXggb2YgdGhlIGZpcnN0IGRlZm9ybWVkIHZlcnRleCBvZiB0aGVcbiAgICogcHJpbWl0aXZlIGFtb25nIHRoZSBkZWZvcm1lZCB2ZXJ0aWNlcyBvZiBhbiBpbnN0YW5jZSAoYFVuaWZvcm1EcmF3UGFyYW1ldGVycy5kZWZvcm1lZFZlcnRleE9mZnNldGApLlxuICAgKi9cbiAgcmVhZG9ubHkgZGVmb3JtZWRWZXJ0ZXhPZmZzZXQ/OiBudW1iZXI7XG59XG5cbi8qKiBBIGNvbXB1dGUgcGlwZWxpbmUgb2YgdGhlIGN1bGxpbmcgYW5kIGl0cyBiaW5kIGdyb3VwLiAqL1xudHlwZSBDb21wdXRlU3RhZ2UgPSB7XG4gIGxheW91dDogR1BVQmluZEdyb3VwTGF5b3V0O1xuICBwaXBlbGluZTogR1BVQ29tcHV0ZVBpcGVsaW5lO1xuICBiaW5kR3JvdXA/OiBHUFVCaW5kR3JvdXA7XG59O1xuXG4vKiogVGhlIHZpZXcgKGNhbWVyYSkgYSBncm91cCBpcyBjdWxsZWQgd2l0aC4gKi9cbnR5cGUgQ3VsbFZpZXcgPSB7XG4gIGNhbWVyYTogQ2FtZXJhQ29tcG9uZW50O1xufTtcblxuLyoqXG4gKiBHUFUtZHJpdmVuIGZydXN0dW0gY3VsbGluZyBvZiB0aGUgaW5zdGFuY2VzIGZvciBXZWJHUFUsIHdpdGggaW5kaXJlY3QgZHJhd3MgcmVjb3JkZWQgaW4gcmVuZGVyIGJ1bmRsZXMuXG4gKlxuICogVGhpcyBmb2xsb3dzIHRoZSBcIm9iamVjdCBjdWxsaW5nXCIgcGF0dGVybiBvZiB0aGUgcmVuZGVyIGJ1bmRsZSBiZXN0IHByYWN0aWNlcyAodG9qaS5kZXYpOiB0aGUgYnVuZGxlcyByZWNvcmQgb25lXG4gKiBpbmRpcmVjdCBkcmF3IHBlciBwcmltaXRpdmUgd2l0aCBmaXhlZCBiaW5kaW5ncywgYW5kIG9uZSBjb21wdXRlIHBhc3MgcGVyIGZyYW1lIGRlY2lkZXMgaG93IG1hbnkgaW5zdGFuY2VzIGVhY2hcbiAqIGRyYXcgcmVuZGVycy4gVGhlIGJ1bmRsZXMgdGhlcmVmb3JlIGRvIG5vdCBjaGFuZ2Ugd2hlbiB0aGUgY2FtZXJhIG1vdmVzIG9yIHRoZSB2aXNpYmxlIHNldCBjaGFuZ2VzLlxuICpcbiAqIC0gV2hpbGUgYSBidW5kbGUgaXMgcmVjb3JkZWQsIGByZWdpc3RlckRyYXdgIGFsbG9jYXRlcyBhIGN1bGwgZ3JvdXAgcGVyIG1lc2ggYW5kIHZpZXcsIHdyaXRlcyB0aGUgcGVyLWluc3RhbmNlXG4gKiAgIHJlY29yZHMgKGluc3RhbmNlIGRhdGEsIGxvY2FsIEFBQkIgYW5kIHRoZSBzdG9yYWdlIGluZGljZXMgb2YgdGhlIHRyYW5zZm9ybSkgYW5kIGFuIGluZGlyZWN0IGRyYXcgc2xvdC5cbiAqICAgVGhlIGRyYXcgYmluZHMgdGhlIGdyb3VwJ3MgcmFuZ2Ugb2YgdGhlIHZpc2libGUgaW5zdGFuY2UgYnVmZmVyIGFzIHRoZSBpbnN0YW5jZSB2ZXJ0ZXggYnVmZmVyLCB3aGljaCBoYXMgdGhlXG4gKiAgIHNhbWUgbGF5b3V0IGFzIHRoZSBtZXNoJ3MgdmFyaWF0aW9uIFZCTywgc28gdGhlIHZlcnRleCBzaGFkZXJzIGRvIG5vdCBjaGFuZ2UuXG4gKiAtIGBlbmNvZGVgIChmcm9tIGZsdXNoKSB1cGxvYWRzIHRoZSBjaGFuZ2VkIHRhYmxlcyBhbmQgdGhlIHZpZXcgZnJ1c3RhIGFuZCByZWNvcmRzIHRoZSBjb21wdXRlIHBhc3MsIHdoZW4gYW55dGhpbmdcbiAqICAgY2hhbmdlZCBzaW5jZSB0aGUgbGFzdCBvbmUuIFRoZSBjb21tYW5kIGJ1ZmZlciBpcyBzdWJtaXR0ZWQgYmVmb3JlIHRoZSBmcmFtZSdzIHJlbmRlciBjb21tYW5kcy5cbiAqIC0gYGFmdGVyU3VibWl0YCByZWxlYXNlcyB0aGUgYWxsb2NhdGlvbnMgb2YgdGhlIGJ1bmRsZXMgdGhhdCB3ZXJlIGRyb3BwZWQsIGFuZCBncm93cyB0aGUgYnVmZmVycyB3aGVuIGFuXG4gKiAgIGFsbG9jYXRpb24gZmFpbGVkICh0aGUgZmFpbGVkIGRyYXdzIHdlcmUgZHJhd24gd2l0aG91dCBjdWxsaW5nKS4gR3Jvd2luZyByZXBsYWNlcyB0aGUgYnVmZmVycyBib3VuZCBpbiB0aGVcbiAqICAgYnVuZGxlcywgc28gdGhlIGNhbGxlciBtdXN0IGNsZWFyIHRoZSBidW5kbGUgY2FjaGUgdGhlbi5cbiAqL1xuZXhwb3J0IGNsYXNzIFdlYkdwdUdwdUN1bGxpbmcge1xuICBwcml2YXRlIF9fZGV2aWNlOiBHUFVEZXZpY2U7XG4gIHByaXZhdGUgX19yZWdpc3RyeTogR3B1Q3VsbGluZ1JlZ2lzdHJ5O1xuICBwcml2YXRlIF9fcGFzc2VzOiB7XG4gICAgY3VsbDogQ29tcHV0ZVN0YWdlO1xuICAgIHByZWZpeDogQ29tcHV0ZVN0YWdlO1xuICAgIHNjYXR0ZXI6IENvbXB1dGVTdGFnZTtcbiAgICBmaW5hbGl6ZTogQ29tcHV0ZVN0YWdlO1xuICB9O1xuICAvKiogVGhlIHN0b3JhZ2UgYnVmZmVyIG9mIHRoZSBHUFUgaW5zdGFuY2UgZGF0YSBib3VuZCBpbiB0aGUgY3VsbCBiaW5kIGdyb3VwLiAqL1xuICBwcml2YXRlIF9fY3VsbEJpbmRHcm91cFN0b3JhZ2VCdWZmZXI/OiBHUFVCdWZmZXI7XG4gIC8qKiBUaGUgZGVmb3JtZWQgYm91bmRpbmcgYm94IGJ1ZmZlciBib3VuZCBpbiB0aGUgY3VsbCBiaW5kIGdyb3VwLiAqL1xuICBwcml2YXRlIF9fY3VsbEJpbmRHcm91cEJvdW5kc0J1ZmZlcj86IEdQVUJ1ZmZlcjtcbiAgLyoqIFRoZSB2ZXJ0ZXggZGVmb3JtYXRpb24gKHNraW5uaW5nLCBibGVuZCBzaGFwZXMpIG9mIHRoZSBkZWZvcm1lZCBtZXNoZXMgKENvbmZpZy5pc0NvbXB1dGVTa2lubmluZ0VuYWJsZWQpLiAqL1xuICBwcml2YXRlIF9fZGVmb3JtZXI6IFdlYkdwdVZlcnRleERlZm9ybWVyO1xuXG4gIHByaXZhdGUgX19wYXJhbXNCdWZmZXI6IEdQVUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX3BhcmFtc0FycmF5ID0gbmV3IFVpbnQzMkFycmF5KFBhcmFtc0J5dGVTaXplIC8gNCk7XG4gIHByaXZhdGUgX19yZWNvcmRzQnVmZmVyITogR1BVQnVmZmVyO1xuICBwcml2YXRlIF9fZ3JvdXBzQnVmZmVyITogR1BVQnVmZmVyO1xuICBwcml2YXRlIF9fdmlzaWJsZUlkc0J1ZmZlciE6IEdQVUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX3Zpc2libGVDb3VudHNCdWZmZXIhOiBHUFVCdWZmZXI7XG4gIHByaXZhdGUgX19kcmF3R3JvdXBzQnVmZmVyITogR1BVQnVmZmVyO1xuICBwcml2YXRlIF9fYXJnc0J1ZmZlciE6IEdQVUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX2NodW5rc0J1ZmZlciE6IEdQVUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX2NodW5rQ291bnRzQnVmZmVyITogR1BVQnVmZmVyO1xuICBwcml2YXRlIF9fY2h1bmtPZmZzZXRzQnVmZmVyITogR1BVQnVmZmVyO1xuICBwcml2YXRlIF9fc2NyYXRjaElkc0J1ZmZlciE6IEdQVUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX3ZpZXdzQnVmZmVyPzogR1BVQnVmZmVyO1xuICBwcml2YXRlIF9fdmlld3NDYXBhY2l0eSA9IDA7XG5cbiAgcHJpdmF0ZSBfX3JlY29yZHNBcnJheUJ1ZmZlciE6IEFycmF5QnVmZmVyO1xuICBwcml2YXRlIF9fcmVjb3Jkc1UzMiE6IFVpbnQzMkFycmF5O1xuICBwcml2YXRlIF9fcmVjb3Jkc0YzMiE6IEZsb2F0MzJBcnJheTtcbiAgcHJpdmF0ZSBfX2dyb3Vwc1UzMiE6IFVpbnQzMkFycmF5O1xuICBwcml2YXRlIF9fZHJhd0dyb3Vwc1UzMiE6IFVpbnQzMkFycmF5O1xuICBwcml2YXRlIF9fYXJnc1UzMiE6IFVpbnQzMkFycmF5O1xuICBwcml2YXRlIF9fY2h1bmtzVTMyITogVWludDMyQXJyYXk7XG4gIHByaXZhdGUgX192aWV3c0YzMiA9IG5ldyBGbG9hdDMyQXJyYXkoMCk7XG4gIHByaXZhdGUgX191cGxvYWRlZFZpZXdzRjMyID0gbmV3IEZsb2F0MzJBcnJheSgwKTtcblxuICBwcml2YXRlIF9fcmVjb3Jkc0RpcnR5ID0gbmV3IERpcnR5UmFuZ2UoKTtcbiAgcHJpdmF0ZSBfX2dyb3Vwc0RpcnR5ID0gbmV3IERpcnR5UmFuZ2UoKTtcbiAgcHJpdmF0ZSBfX2RyYXdHcm91cHNEaXJ0eSA9IG5ldyBEaXJ0eVJhbmdlKCk7XG4gIHByaXZhdGUgX19hcmdzRGlydHkgPSBuZXcgRGlydHlSYW5nZSgpO1xuICBwcml2YXRlIF9fY2h1bmtzRGlydHkgPSBuZXcgRGlydHlSYW5nZSgpO1xuXG4gIC8qKlxuICAgKiBUaGUgbGl2ZSBncm91cCBvZiBlYWNoIGdyb3VwIHNsb3QsIHdpdGggdGhlIHZlcnRleCBidWZmZXIgcmFuZ2Ugb2YgaXRzIHZpc2libGUgaW5zdGFuY2VzIGFuZCB0aGUgc291cmNlIG9mIGl0c1xuICAgKiByZWNvcmRzLiBgcG9zaXRpb25VcGRhdGVDb3VudGAgaXMgdGhlIG1lc2gncyBgcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVDb3VudGAgdGhlIGxvY2FsIEFBQkIgd2FzIHdyaXR0ZW4gZm9yLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2dyb3VwVmVydGV4UmFuZ2VzOiAoXG4gICAgfCB7XG4gICAgICAgIGdyb3VwOiBHcHVDdWxsaW5nR3JvdXA7XG4gICAgICAgIHJhbmdlOiBHcHVDdWxsZWREcmF3WydpbnN0YW5jZVZlcnRleEJ1ZmZlciddO1xuICAgICAgICBlbmdpbmU6IEVuZ2luZTtcbiAgICAgICAgbWVzaDogTWVzaDtcbiAgICAgICAgZW50aXR5SW5mbzogVWludDMyQXJyYXk7XG4gICAgICAgIHBvc2l0aW9uVXBkYXRlQ291bnQ6IG51bWJlcjtcbiAgICAgICAgLyoqIFRoZSBkZWZvcm1hdGlvbiBvZiB0aGUgaW5zdGFuY2VzLCBmb3IgYSBkZWZvcm1lZCBtZXNoLiAqL1xuICAgICAgICBkZWZvcm06IEdwdURlZm9ybUVudHJ5IHwgdW5kZWZpbmVkO1xuICAgICAgICAvKiogV2hldGhlciB0aGUgbWVzaCBuZWVkcyBhIGRlZm9ybWF0aW9uIHRoYXQgY291bGQgbm90IGJlIGFsbG9jYXRlZCAoaXRzIGRyYXdzIGFyZSBub3QgY3VsbGVkKS4gKi9cbiAgICAgICAgaXNEZWZvcm1GYWlsZWQ6IGJvb2xlYW47XG4gICAgICB9XG4gICAgfCB1bmRlZmluZWRcbiAgKVtdID0gW107XG4gIHByaXZhdGUgX192aWV3czogQ3VsbFZpZXdbXSA9IFtdO1xuICBwcml2YXRlIF9fdmlld0luZGV4T2ZDYW1lcmEgPSBuZXcgTWFwPENhbWVyYUNvbXBvbmVudCwgbnVtYmVyPigpO1xuXG4gIHByaXZhdGUgX19pbnB1dHNEaXJ0eSA9IHRydWU7XG4gIC8qKiBgTWVzaC5fcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVWZXJzaW9uYCB3aGVuIHRoZSByZWNvcmRzIHdlcmUgbGFzdCByZXZhbGlkYXRlZC4gKi9cbiAgcHJpdmF0ZSBfX2xhc3RQb3NpdGlvblVwZGF0ZVZlcnNpb24gPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RFbmNvZGVkUmVnaXN0cnlWZXJzaW9uID0gLTE7XG5cbiAgY29uc3RydWN0b3IoZGV2aWNlOiBHUFVEZXZpY2UpIHtcbiAgICB0aGlzLl9fZGV2aWNlID0gZGV2aWNlO1xuICAgIHRoaXMuX19yZWdpc3RyeSA9IG5ldyBHcHVDdWxsaW5nUmVnaXN0cnkoSW5pdGlhbENhcGFjaXRpZXMpO1xuICAgIC8vIENyZWF0ZWQgdXAgZnJvbnQsIHNvIHRoYXQgdGhlIGRlZm9ybWVkIHZlcnRleCBidWZmZXIgZXhpc3RzIGJlZm9yZSB0aGUgZmlyc3QgZHJhdyBiaW5kcyBncm91cCAwLlxuICAgIHRoaXMuX19kZWZvcm1lciA9IG5ldyBXZWJHcHVWZXJ0ZXhEZWZvcm1lcihkZXZpY2UpO1xuICAgIGNvbnN0IGNyZWF0ZVN0YWdlID0gKGxhYmVsOiBzdHJpbmcsIGNvZGU6IHN0cmluZywgZW50cnlQb2ludDogc3RyaW5nLCB0eXBlczogR1BVQnVmZmVyQmluZGluZ1R5cGVbXSkgPT4ge1xuICAgICAgY29uc3QgbGF5b3V0ID0gZGV2aWNlLmNyZWF0ZUJpbmRHcm91cExheW91dCh7XG4gICAgICAgIGxhYmVsOiBgR3B1Q3VsbGluZy4ke2xhYmVsfWAsXG4gICAgICAgIGVudHJpZXM6IHR5cGVzLm1hcCgodHlwZSwgYmluZGluZykgPT4gKHsgYmluZGluZywgdmlzaWJpbGl0eTogR1BVU2hhZGVyU3RhZ2UuQ09NUFVURSwgYnVmZmVyOiB7IHR5cGUgfSB9KSksXG4gICAgICB9KTtcbiAgICAgIGNvbnN0IHBpcGVsaW5lID0gZGV2aWNlLmNyZWF0ZUNvbXB1dGVQaXBlbGluZSh7XG4gICAgICAgIGxhYmVsOiBgR3B1Q3VsbGluZy4ke2xhYmVsfWAsXG4gICAgICAgIGxheW91dDogZGV2aWNlLmNyZWF0ZVBpcGVsaW5lTGF5b3V0KHsgYmluZEdyb3VwTGF5b3V0czogW2xheW91dF0gfSksXG4gICAgICAgIGNvbXB1dGU6IHsgbW9kdWxlOiBkZXZpY2UuY3JlYXRlU2hhZGVyTW9kdWxlKHsgbGFiZWw6IGBHcHVDdWxsaW5nLiR7bGFiZWx9YCwgY29kZSB9KSwgZW50cnlQb2ludCB9LFxuICAgICAgfSk7XG4gICAgICByZXR1cm4geyBsYXlvdXQsIHBpcGVsaW5lIH0gYXMgQ29tcHV0ZVN0YWdlO1xuICAgIH07XG4gICAgY29uc3QgciA9ICdyZWFkLW9ubHktc3RvcmFnZSc7XG4gICAgY29uc3QgdyA9ICdzdG9yYWdlJztcbiAgICBjb25zdCB1ID0gJ3VuaWZvcm0nO1xuICAgIHRoaXMuX19wYXNzZXMgPSB7XG4gICAgICBjdWxsOiBjcmVhdGVTdGFnZSgnY3VsbENodW5rcycsIGN1bGxDaHVua3NXZ3NsLCAnY3VsbENodW5rcycsIFtyLCB1LCByLCByLCByLCByLCB3LCB3LCByXSksXG4gICAgICBwcmVmaXg6IGNyZWF0ZVN0YWdlKCdwcmVmaXhHcm91cHMnLCBwcmVmaXhHcm91cHNXZ3NsLCAncHJlZml4R3JvdXBzJywgW3UsIHIsIHIsIHcsIHddKSxcbiAgICAgIHNjYXR0ZXI6IGNyZWF0ZVN0YWdlKCdzY2F0dGVyJywgc2NhdHRlcldnc2wsICdzY2F0dGVyJywgW3UsIHIsIHIsIHIsIHIsIHIsIHddKSxcbiAgICAgIGZpbmFsaXplOiBjcmVhdGVTdGFnZSgnZmluYWxpemUnLCBmaW5hbGl6ZVdnc2wsICdmaW5hbGl6ZScsIFt1LCByLCByLCB3XSksXG4gICAgfTtcbiAgICB0aGlzLl9fcGFyYW1zQnVmZmVyID0gZGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICBsYWJlbDogJ0dwdUN1bGxpbmcucGFyYW1zJyxcbiAgICAgIHNpemU6IFBhcmFtc0J5dGVTaXplLFxuICAgICAgdXNhZ2U6IEdQVUJ1ZmZlclVzYWdlLlVOSUZPUk0gfCBHUFVCdWZmZXJVc2FnZS5DT1BZX0RTVCxcbiAgICB9KTtcbiAgICB0aGlzLl9fY3JlYXRlVGFibGVzKEluaXRpYWxDYXBhY2l0aWVzKTtcbiAgfVxuXG4gIC8qKiBUaGUgYm9va2tlZXBpbmcgb2YgdGhlIGFsbG9jYXRpb25zIChleHBvc2VkIGZvciB0ZXN0cyBhbmQgc3RhdGlzdGljcykuICovXG4gIGdldCByZWdpc3RyeSgpOiBHcHVDdWxsaW5nUmVnaXN0cnkge1xuICAgIHJldHVybiB0aGlzLl9fcmVnaXN0cnk7XG4gIH1cblxuICAvKiogVGhlIHZlcnRleCBkZWZvcm1hdGlvbiBvZiB0aGUgZGVmb3JtZWQgbWVzaGVzIChleHBvc2VkIGZvciB0ZXN0cyBhbmQgc3RhdGlzdGljcykuICovXG4gIGdldCBkZWZvcm1lcigpOiBXZWJHcHVWZXJ0ZXhEZWZvcm1lciB7XG4gICAgcmV0dXJuIHRoaXMuX19kZWZvcm1lcjtcbiAgfVxuXG4gIC8qKiBUaGUgZGVmb3JtZWQgdmVydGljZXMsIGJvdW5kIGF0IGdyb3VwIDAsIGJpbmRpbmcgNCBvZiB0aGUgZHJhd3MgKHNlZSBwcm9jZXNzR2VvbWV0cnkpLiAqL1xuICBnZXQgZGVmb3JtZWRWZXJ0aWNlc0J1ZmZlcigpOiBHUFVCdWZmZXIge1xuICAgIHJldHVybiB0aGlzLl9fZGVmb3JtZXIuZGVmb3JtZWRWZXJ0aWNlc0J1ZmZlcjtcbiAgfVxuXG4gIC8qKiBTdGFydHMgYSByZW5kZXIgYnVuZGxlIHJlY29yZGluZy4gU2VlIEdwdUN1bGxpbmdSZWdpc3RyeS5iZWdpblJlY29yZGluZy4gKi9cbiAgYmVnaW5SZWNvcmRpbmcoKSB7XG4gICAgdGhpcy5fX3JlZ2lzdHJ5LmJlZ2luUmVjb3JkaW5nKCk7XG4gIH1cblxuICAvKiogV2hldGhlciBhIHJlbmRlciBidW5kbGUgcmVjb3JkaW5nIGlzIGluIHByb2dyZXNzLiAqL1xuICBnZXQgaXNSZWNvcmRpbmcoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19yZWdpc3RyeS5pc1JlY29yZGluZztcbiAgfVxuXG4gIC8qKiBGaW5pc2hlcyBhIHJlbmRlciBidW5kbGUgcmVjb3JkaW5nLiBTZWUgR3B1Q3VsbGluZ1JlZ2lzdHJ5LmZpbmlzaFJlY29yZGluZy4gKi9cbiAgZmluaXNoUmVjb3JkaW5nKGJ1bmRsZUtleTogc3RyaW5nIHwgdW5kZWZpbmVkKSB7XG4gICAgdGhpcy5fX3JlZ2lzdHJ5LmZpbmlzaFJlY29yZGluZyhidW5kbGVLZXkpO1xuICB9XG5cbiAgLyoqIERyb3BzIHRoZSByZW5kZXIgYnVuZGxlIHJlY29yZGluZyBpbiBwcm9ncmVzcy4gU2VlIEdwdUN1bGxpbmdSZWdpc3RyeS5hYm9ydFJlY29yZGluZy4gKi9cbiAgYWJvcnRSZWNvcmRpbmcoKSB7XG4gICAgdGhpcy5fX3JlZ2lzdHJ5LmFib3J0UmVjb3JkaW5nKCk7XG4gIH1cblxuICAvKiogUmV0aXJlcyB0aGUgYWxsb2NhdGlvbnMgb2YgYWxsIHRoZSBjYWNoZWQgcmVuZGVyIGJ1bmRsZXMgKHRoZSBidW5kbGUgY2FjaGUgaXMgY2xlYXJlZCkuICovXG4gIHJldGlyZUFsbEJ1bmRsZXMoKSB7XG4gICAgdGhpcy5fX3JlZ2lzdHJ5LnJldGlyZUFsbEJ1bmRsZXMoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBNYXJrcyB0aGUgaW5wdXRzIG9mIHRoZSBjdWxsaW5nICh0aGUgR1BVIGluc3RhbmNlIGRhdGE6IHRyYW5zZm9ybXMsIHZpc2liaWxpdHksIGNhbWVyYXMpIGFzIGNoYW5nZWQsIHNvIHRoZVxuICAgKiBuZXh0IGBlbmNvZGVgIGRpc3BhdGNoZXMgdGhlIGN1bGxpbmcuXG4gICAqL1xuICBtYXJrSW5wdXRzRGlydHkoKSB7XG4gICAgdGhpcy5fX2lucHV0c0RpcnR5ID0gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWdpc3RlcnMgYW4gaW5kaXJlY3QgZHJhdyBvZiBhIHByaW1pdGl2ZSBvZiBgbWVzaGAgaW4gdGhlIHJlbmRlciBidW5kbGUgYmVpbmcgcmVjb3JkZWQuXG4gICAqXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lXG4gICAqIEBwYXJhbSBtZXNoIC0gVGhlIG1lc2ggZHJhd24gKGl0cyBpbnN0YW5jZXMgYXJlIGN1bGxlZClcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBwcmltaXRpdmUgZHJhd25cbiAgICogQHBhcmFtIGNhbWVyYVNJRCAtIFRoZSBjYW1lcmEgdGhlIGRyYXcgcmVuZGVycyB3aXRoOyBpdHMgZnJ1c3R1bSBpcyB1c2VkIGZvciB0aGUgY3VsbGluZ1xuICAgKiBAcGFyYW0gZWxlbWVudENvdW50IC0gVGhlIGluZGV4IGNvdW50IChpbmRleGVkIGRyYXcpIG9yIHRoZSB2ZXJ0ZXggY291bnQgb2YgdGhlIHByaW1pdGl2ZVxuICAgKiBAcmV0dXJucyBUaGUgZHJhdywgb3IgdW5kZWZpbmVkIHdoZW4gdGhlIGRyYXcgY2Fubm90IGJlIGN1bGxlZCBvbiB0aGUgR1BVIChkcmF3IGl0IHdpdGhvdXQgY3VsbGluZylcbiAgICovXG4gIHJlZ2lzdGVyRHJhdyhcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBtZXNoOiBNZXNoLFxuICAgIHByaW1pdGl2ZTogUHJpbWl0aXZlLFxuICAgIGNhbWVyYVNJRDogbnVtYmVyLFxuICAgIGVsZW1lbnRDb3VudDogbnVtYmVyXG4gICk6IEdwdUN1bGxlZERyYXcgfCB1bmRlZmluZWQge1xuICAgIGNvbnN0IHJlZ2lzdHJ5ID0gdGhpcy5fX3JlZ2lzdHJ5O1xuICAgIGlmICghcmVnaXN0cnkuaXNSZWNvcmRpbmcpIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIGNvbnN0IGVudGl0eUluZm8gPSBtZXNoLl92YXJpYXRpb25FbnRpdHlJbmZvO1xuICAgIGNvbnN0IGluc3RhbmNlQ291bnQgPSBtZXNoLm1lc2hFbnRpdGllc0lubmVyLmxlbmd0aDtcbiAgICBpZiAoZW50aXR5SW5mbyA9PT0gdW5kZWZpbmVkIHx8IGVudGl0eUluZm8ubGVuZ3RoICE9PSBpbnN0YW5jZUNvdW50ICogNCB8fCBpbnN0YW5jZUNvdW50ID09PSAwKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICBjb25zdCB2aWV3SW5kZXggPSB0aGlzLl9fZ2V0T3JDcmVhdGVWaWV3KGVuZ2luZSwgY2FtZXJhU0lEKTtcbiAgICBpZiAodmlld0luZGV4IDwgMCkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgY29uc3QgZ3JvdXAgPSByZWdpc3RyeS5nZXRPckFsbG9jYXRlR3JvdXAobWVzaCwgdmlld0luZGV4LCBpbnN0YW5jZUNvdW50KTtcbiAgICBpZiAoZ3JvdXAgPT09IHVuZGVmaW5lZCkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgbGV0IGdyb3VwRW50cnkgPSB0aGlzLl9fZ3JvdXBWZXJ0ZXhSYW5nZXNbZ3JvdXAuaW5kZXhdO1xuICAgIGlmIChncm91cEVudHJ5ID09PSB1bmRlZmluZWQgfHwgZ3JvdXBFbnRyeS5ncm91cCAhPT0gZ3JvdXApIHtcbiAgICAgIC8vIFRoZSBkZWZvcm1hdGlvbiBpcyBzaGFyZWQgYnkgdGhlIGdyb3VwcyBvZiB0aGUgbWVzaCAodmlld3MsIHJlbmRlciBidW5kbGVzKSBhbmQgcmVsZWFzZWQgd2l0aCBlYWNoIGdyb3VwLlxuICAgICAgY29uc3QgbmVlZHNEZWZvcm1hdGlvbiA9IG1lc2guX25lZWRzQ29tcHV0ZURlZm9ybWF0aW9uO1xuICAgICAgY29uc3QgZGVmb3JtID0gbmVlZHNEZWZvcm1hdGlvbiA/IHRoaXMuX19kZWZvcm1lci5hY3F1aXJlKGVuZ2luZSwgbWVzaCwgZW50aXR5SW5mbykgOiB1bmRlZmluZWQ7XG4gICAgICBncm91cEVudHJ5ID0ge1xuICAgICAgICBncm91cCxcbiAgICAgICAgcmFuZ2U6IHtcbiAgICAgICAgICBidWZmZXI6IHRoaXMuX192aXNpYmxlSWRzQnVmZmVyLFxuICAgICAgICAgIG9mZnNldDogZ3JvdXAucmFuZ2VCYXNlICogSW5zdGFuY2VCeXRlU2l6ZSxcbiAgICAgICAgICBzaXplOiBpbnN0YW5jZUNvdW50ICogSW5zdGFuY2VCeXRlU2l6ZSxcbiAgICAgICAgfSxcbiAgICAgICAgZW5naW5lLFxuICAgICAgICBtZXNoLFxuICAgICAgICBlbnRpdHlJbmZvLFxuICAgICAgICBwb3NpdGlvblVwZGF0ZUNvdW50OiBtZXNoLnByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlQ291bnQsXG4gICAgICAgIGRlZm9ybSxcbiAgICAgICAgaXNEZWZvcm1GYWlsZWQ6IG5lZWRzRGVmb3JtYXRpb24gJiYgZGVmb3JtID09PSB1bmRlZmluZWQsXG4gICAgICB9O1xuICAgICAgdGhpcy5fX2dyb3VwVmVydGV4UmFuZ2VzW2dyb3VwLmluZGV4XSA9IGdyb3VwRW50cnk7XG4gICAgICB0aGlzLl9fd3JpdGVHcm91cChlbmdpbmUsIG1lc2gsIGdyb3VwLCBlbnRpdHlJbmZvLCBkZWZvcm0pO1xuICAgIH1cbiAgICBpZiAoZ3JvdXBFbnRyeS5pc0RlZm9ybUZhaWxlZCkge1xuICAgICAgLy8gVGhlIGRlZm9ybWF0aW9uIHRhYmxlcyBhcmUgZnVsbDogdGhlIGRyYXcgZGVmb3JtcyBpbiB0aGUgdmVydGV4IHNoYWRlciB3aXRob3V0IGN1bGxpbmcsIHVudGlsIHRoZXkgZ3Jvdy5cbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIGxldCBkZWZvcm1lZFZlcnRleE9mZnNldDogbnVtYmVyIHwgdW5kZWZpbmVkO1xuICAgIGlmIChncm91cEVudHJ5LmRlZm9ybSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICBkZWZvcm1lZFZlcnRleE9mZnNldCA9IHRoaXMuX19kZWZvcm1lci5nZXRQcmltaXRpdmVPZmZzZXQoZ3JvdXBFbnRyeS5kZWZvcm0sIHByaW1pdGl2ZSk7XG4gICAgICBpZiAoZGVmb3JtZWRWZXJ0ZXhPZmZzZXQgPT09IHVuZGVmaW5lZCkge1xuICAgICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgICAgfVxuICAgIH1cbiAgICBjb25zdCBzbG90ID0gcmVnaXN0cnkuYWxsb2NhdGVEcmF3KCk7XG4gICAgaWYgKHNsb3QgPCAwKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICBjb25zdCBhcmdzID0gdGhpcy5fX2FyZ3NVMzI7XG4gICAgY29uc3QgYXJnc0Jhc2UgPSBzbG90ICogQXJnc1dvcmRTaXplO1xuICAgIC8vIFtpbmRleENvdW50IHwgdmVydGV4Q291bnQsIGluc3RhbmNlQ291bnQgKHdyaXR0ZW4gYnkgdGhlIGN1bGxpbmcpLCBmaXJzdEluZGV4IHwgZmlyc3RWZXJ0ZXgsXG4gICAgLy8gIGJhc2VWZXJ0ZXggfCBmaXJzdEluc3RhbmNlLCBmaXJzdEluc3RhbmNlXS4gVGhlIHZlcnRleCBhbmQgaW5kZXggYnVmZmVycyBhcmUgYm91bmQgd2l0aCBvZmZzZXRzLCBzbyB0aGVcbiAgICAvLyBvdGhlciBmaWVsZHMgYXJlIDAgKGEgbm9uLXplcm8gZmlyc3RJbnN0YW5jZSB3b3VsZCByZXF1aXJlIHRoZSAnaW5kaXJlY3QtZmlyc3QtaW5zdGFuY2UnIGZlYXR1cmUpLlxuICAgIGFyZ3NbYXJnc0Jhc2VdID0gZWxlbWVudENvdW50O1xuICAgIGFyZ3NbYXJnc0Jhc2UgKyAxXSA9IDA7XG4gICAgYXJnc1thcmdzQmFzZSArIDJdID0gMDtcbiAgICBhcmdzW2FyZ3NCYXNlICsgM10gPSAwO1xuICAgIGFyZ3NbYXJnc0Jhc2UgKyA0XSA9IDA7XG4gICAgdGhpcy5fX2FyZ3NEaXJ0eS5hZGQoc2xvdCwgc2xvdCArIDEpO1xuICAgIHRoaXMuX19kcmF3R3JvdXBzVTMyW3Nsb3RdID0gZ3JvdXAuaW5kZXg7XG4gICAgdGhpcy5fX2RyYXdHcm91cHNEaXJ0eS5hZGQoc2xvdCwgc2xvdCArIDEpO1xuICAgIHJldHVybiB7XG4gICAgICBpbnN0YW5jZVZlcnRleEJ1ZmZlcjogZ3JvdXBFbnRyeS5yYW5nZSxcbiAgICAgIGluZGlyZWN0QnVmZmVyOiB0aGlzLl9fYXJnc0J1ZmZlcixcbiAgICAgIGluZGlyZWN0T2Zmc2V0OiBzbG90ICogR3B1Q3VsbGluZ0FyZ3NCeXRlU2l6ZSxcbiAgICAgIGRlZm9ybWVkVmVydGV4T2Zmc2V0LFxuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogUmVjb3JkcyB0aGUgY3VsbGluZyBjb21wdXRlIHBhc3Mgd2hlbiBpdHMgaW5wdXRzIGNoYW5nZWQgc2luY2UgdGhlIGxhc3Qgb25lLlxuICAgKiBTdWJtaXQgdGhlIHJldHVybmVkIGNvbW1hbmQgYnVmZmVyIGJlZm9yZSB0aGUgcmVuZGVyIGNvbW1hbmRzIHRoYXQgZXhlY3V0ZSB0aGUgY3VsbGVkIGRyYXdzLlxuICAgKlxuICAgKiBUaGUgdmVydGV4IGRlZm9ybWF0aW9uIG9mIHRoZSBkZWZvcm1lZCBtZXNoZXMgaXMgcmVjb3JkZWQgZmlyc3QgaW4gdGhlIHNhbWUgY29tbWFuZCBidWZmZXIsIHdoZW4gaXRzIGlucHV0c1xuICAgKiBjaGFuZ2VkICh0aGUgR1BVIGluc3RhbmNlIGRhdGEgaG9sZHMgdGhlIGJvbmUgZGF0YSkuXG4gICAqXG4gICAqIEBwYXJhbSBzdG9yYWdlQnVmZmVyIC0gVGhlIHN0b3JhZ2UgYnVmZmVyIG9mIHRoZSBHUFUgaW5zdGFuY2UgZGF0YVxuICAgKiBAcGFyYW0gZ3B1VGltZXIgLSBXaGVuIHNldCAoYW5kIGEgZnJhbWUgaXMgYmVpbmcgbWVhc3VyZWQpLCBtZWFzdXJlcyB0aGUgY3VsbGluZyBhcyB0aGUgJ0dwdUN1bGxpbmcnIHBhc3MgYW5kXG4gICAqICAgdGhlIGRlZm9ybWF0aW9uIGFzIHRoZSAnR3B1U2tpbm5pbmcnIHBhc3NcbiAgICogQHBhcmFtIG1vcnBoQnVmZmVycyAtIFRoZSBidWZmZXJzIG9mIHRoZSBtb3JwaCB0YXJnZXRzLCByZWFkIGJ5IHRoZSBkZWZvcm1hdGlvblxuICAgKiBAcmV0dXJucyBUaGUgY29tbWFuZCBidWZmZXIsIG9yIHVuZGVmaW5lZCB3aGVuIG5vdGhpbmcgaGFzIHRvIGJlIGRpc3BhdGNoZWRcbiAgICovXG4gIGVuY29kZShcbiAgICBzdG9yYWdlQnVmZmVyOiBHUFVCdWZmZXIgfCB1bmRlZmluZWQsXG4gICAgZ3B1VGltZXI/OiBXZWJHcHVHcHVUaW1lcixcbiAgICBtb3JwaEJ1ZmZlcnM6IEdwdURlZm9ybU1vcnBoQnVmZmVycyA9IHt9XG4gICk6IEdQVUNvbW1hbmRCdWZmZXIgfCB1bmRlZmluZWQge1xuICAgIGNvbnN0IHJlZ2lzdHJ5ID0gdGhpcy5fX3JlZ2lzdHJ5O1xuICAgIGNvbnN0IGdyb3VwQ291bnQgPSByZWdpc3RyeS5ncm91cEhpZ2hXYXRlcjtcbiAgICBjb25zdCBkcmF3Q291bnQgPSByZWdpc3RyeS5kcmF3SGlnaFdhdGVyO1xuICAgIGlmIChzdG9yYWdlQnVmZmVyID09IG51bGwgfHwgZ3JvdXBDb3VudCA9PT0gMCkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgY29uc3Qgdmlld3NDaGFuZ2VkID0gdGhpcy5fX3VwZGF0ZVZpZXdzKCk7XG4gICAgY29uc3QgcG9zaXRpb25VcGRhdGVWZXJzaW9uID0gTWVzaC5fcHJpbWl0aXZlUG9zaXRpb25VcGRhdGVWZXJzaW9uO1xuICAgIGlmIChwb3NpdGlvblVwZGF0ZVZlcnNpb24gIT09IHRoaXMuX19sYXN0UG9zaXRpb25VcGRhdGVWZXJzaW9uKSB7XG4gICAgICB0aGlzLl9fbGFzdFBvc2l0aW9uVXBkYXRlVmVyc2lvbiA9IHBvc2l0aW9uVXBkYXRlVmVyc2lvbjtcbiAgICAgIHRoaXMuX19yZWZyZXNoQ2hhbmdlZEJvdW5kcygpO1xuICAgIH1cbiAgICBjb25zdCBkZWZvcm1lciA9IHRoaXMuX19kZWZvcm1lcjtcbiAgICBkZWZvcm1lci5yZWZyZXNoKCk7XG4gICAgLy8gVGhlIGRlZm9ybWF0aW9uIGlucHV0cyBhcmUgdGhlIGJvbmUgZGF0YSBhbmQgdGhlIGJsZW5kIHNoYXBlIHdlaWdodHMgKGJvdGggbWFya2VkIGFzIGlucHV0cyksIGFuZCB0aGUgdGFibGVzLlxuICAgIGNvbnN0IG5lZWRzRGVmb3JtYXRpb24gPVxuICAgICAgZGVmb3JtZXIuaGFzRW50cmllcyAmJlxuICAgICAgKHRoaXMuX19pbnB1dHNEaXJ0eSB8fCBkZWZvcm1lci5pc0NoYW5nZWQgfHwgdGhpcy5fX2N1bGxCaW5kR3JvdXBTdG9yYWdlQnVmZmVyICE9PSBzdG9yYWdlQnVmZmVyKTtcbiAgICBpZiAoXG4gICAgICAhdGhpcy5fX2lucHV0c0RpcnR5ICYmXG4gICAgICAhbmVlZHNEZWZvcm1hdGlvbiAmJlxuICAgICAgdGhpcy5fX3JlY29yZHNEaXJ0eS5pc0VtcHR5ICYmXG4gICAgICAhdmlld3NDaGFuZ2VkICYmXG4gICAgICByZWdpc3RyeS52ZXJzaW9uID09PSB0aGlzLl9fbGFzdEVuY29kZWRSZWdpc3RyeVZlcnNpb24gJiZcbiAgICAgIHRoaXMuX19jdWxsQmluZEdyb3VwU3RvcmFnZUJ1ZmZlciA9PT0gc3RvcmFnZUJ1ZmZlclxuICAgICkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgdGhpcy5fX2lucHV0c0RpcnR5ID0gZmFsc2U7XG4gICAgdGhpcy5fX2xhc3RFbmNvZGVkUmVnaXN0cnlWZXJzaW9uID0gcmVnaXN0cnkudmVyc2lvbjtcblxuICAgIGNvbnN0IGRldmljZSA9IHRoaXMuX19kZXZpY2U7XG4gICAgdGhpcy5fX3VwbG9hZERpcnR5KHRoaXMuX19yZWNvcmRzQnVmZmVyLCB0aGlzLl9fcmVjb3Jkc1UzMiwgdGhpcy5fX3JlY29yZHNEaXJ0eSwgUmVjb3JkV29yZFNpemUpO1xuICAgIHRoaXMuX191cGxvYWREaXJ0eSh0aGlzLl9fZ3JvdXBzQnVmZmVyLCB0aGlzLl9fZ3JvdXBzVTMyLCB0aGlzLl9fZ3JvdXBzRGlydHksIEdyb3VwQnl0ZVNpemUgLyA0KTtcbiAgICB0aGlzLl9fdXBsb2FkRGlydHkodGhpcy5fX2NodW5rc0J1ZmZlciwgdGhpcy5fX2NodW5rc1UzMiwgdGhpcy5fX2NodW5rc0RpcnR5LCBDaHVua0J5dGVTaXplIC8gNCk7XG4gICAgdGhpcy5fX3VwbG9hZERpcnR5KHRoaXMuX19kcmF3R3JvdXBzQnVmZmVyLCB0aGlzLl9fZHJhd0dyb3Vwc1UzMiwgdGhpcy5fX2RyYXdHcm91cHNEaXJ0eSwgMSk7XG4gICAgdGhpcy5fX3VwbG9hZERpcnR5KHRoaXMuX19hcmdzQnVmZmVyLCB0aGlzLl9fYXJnc1UzMiwgdGhpcy5fX2FyZ3NEaXJ0eSwgQXJnc1dvcmRTaXplKTtcblxuICAgIGNvbnN0IGNodW5rQ291bnQgPSByZWdpc3RyeS5jaHVua0hpZ2hXYXRlcjtcbiAgICBjb25zdCBjaHVua3NQZXJSb3cgPSBNYXRoLm1heCgxLCBNYXRoLm1pbihjaHVua0NvdW50LCBNYXhXb3JrZ3JvdXBzUGVyRGltZW5zaW9uKSk7XG4gICAgY29uc3QgcGFyYW1zID0gdGhpcy5fX3BhcmFtc0FycmF5O1xuICAgIHBhcmFtc1swXSA9IGdyb3VwQ291bnQ7XG4gICAgcGFyYW1zWzFdID0gZHJhd0NvdW50O1xuICAgIHBhcmFtc1syXSA9IGNodW5rQ291bnQ7XG4gICAgcGFyYW1zWzNdID0gY2h1bmtzUGVyUm93O1xuICAgIGRldmljZS5xdWV1ZS53cml0ZUJ1ZmZlcih0aGlzLl9fcGFyYW1zQnVmZmVyLCAwLCBwYXJhbXMpO1xuXG4gICAgY29uc3QgcGFzc2VzID0gdGhpcy5fX3Bhc3NlcztcbiAgICBpZiAoXG4gICAgICBwYXNzZXMuY3VsbC5iaW5kR3JvdXAgPT0gbnVsbCB8fFxuICAgICAgdGhpcy5fX2N1bGxCaW5kR3JvdXBTdG9yYWdlQnVmZmVyICE9PSBzdG9yYWdlQnVmZmVyIHx8XG4gICAgICB0aGlzLl9fY3VsbEJpbmRHcm91cEJvdW5kc0J1ZmZlciAhPT0gZGVmb3JtZXIuYm91bmRzQnVmZmVyXG4gICAgKSB7XG4gICAgICBwYXNzZXMuY3VsbC5iaW5kR3JvdXAgPSB0aGlzLl9fY3JlYXRlQmluZEdyb3VwKHBhc3Nlcy5jdWxsLCBbXG4gICAgICAgIHN0b3JhZ2VCdWZmZXIsXG4gICAgICAgIHRoaXMuX19wYXJhbXNCdWZmZXIsXG4gICAgICAgIHRoaXMuX19yZWNvcmRzQnVmZmVyLFxuICAgICAgICB0aGlzLl9fZ3JvdXBzQnVmZmVyLFxuICAgICAgICB0aGlzLl9fdmlld3NCdWZmZXIhLFxuICAgICAgICB0aGlzLl9fY2h1bmtzQnVmZmVyLFxuICAgICAgICB0aGlzLl9fc2NyYXRjaElkc0J1ZmZlcixcbiAgICAgICAgdGhpcy5fX2NodW5rQ291bnRzQnVmZmVyLFxuICAgICAgICBkZWZvcm1lci5ib3VuZHNCdWZmZXIsXG4gICAgICBdKTtcbiAgICAgIHRoaXMuX19jdWxsQmluZEdyb3VwU3RvcmFnZUJ1ZmZlciA9IHN0b3JhZ2VCdWZmZXI7XG4gICAgICB0aGlzLl9fY3VsbEJpbmRHcm91cEJvdW5kc0J1ZmZlciA9IGRlZm9ybWVyLmJvdW5kc0J1ZmZlcjtcbiAgICB9XG4gICAgcGFzc2VzLnByZWZpeC5iaW5kR3JvdXAgPz89IHRoaXMuX19jcmVhdGVCaW5kR3JvdXAocGFzc2VzLnByZWZpeCwgW1xuICAgICAgdGhpcy5fX3BhcmFtc0J1ZmZlcixcbiAgICAgIHRoaXMuX19ncm91cHNCdWZmZXIsXG4gICAgICB0aGlzLl9fY2h1bmtDb3VudHNCdWZmZXIsXG4gICAgICB0aGlzLl9fY2h1bmtPZmZzZXRzQnVmZmVyLFxuICAgICAgdGhpcy5fX3Zpc2libGVDb3VudHNCdWZmZXIsXG4gICAgXSk7XG4gICAgcGFzc2VzLnNjYXR0ZXIuYmluZEdyb3VwID8/PSB0aGlzLl9fY3JlYXRlQmluZEdyb3VwKHBhc3Nlcy5zY2F0dGVyLCBbXG4gICAgICB0aGlzLl9fcGFyYW1zQnVmZmVyLFxuICAgICAgdGhpcy5fX2dyb3Vwc0J1ZmZlcixcbiAgICAgIHRoaXMuX19jaHVua3NCdWZmZXIsXG4gICAgICB0aGlzLl9fY2h1bmtDb3VudHNCdWZmZXIsXG4gICAgICB0aGlzLl9fY2h1bmtPZmZzZXRzQnVmZmVyLFxuICAgICAgdGhpcy5fX3NjcmF0Y2hJZHNCdWZmZXIsXG4gICAgICB0aGlzLl9fdmlzaWJsZUlkc0J1ZmZlcixcbiAgICBdKTtcbiAgICBwYXNzZXMuZmluYWxpemUuYmluZEdyb3VwID8/PSB0aGlzLl9fY3JlYXRlQmluZEdyb3VwKHBhc3Nlcy5maW5hbGl6ZSwgW1xuICAgICAgdGhpcy5fX3BhcmFtc0J1ZmZlcixcbiAgICAgIHRoaXMuX192aXNpYmxlQ291bnRzQnVmZmVyLFxuICAgICAgdGhpcy5fX2RyYXdHcm91cHNCdWZmZXIsXG4gICAgICB0aGlzLl9fYXJnc0J1ZmZlcixcbiAgICBdKTtcblxuICAgIGNvbnN0IGVuY29kZXIgPSBkZXZpY2UuY3JlYXRlQ29tbWFuZEVuY29kZXIoeyBsYWJlbDogJ0dwdUN1bGxpbmcnIH0pO1xuICAgIGlmIChuZWVkc0RlZm9ybWF0aW9uKSB7XG4gICAgICAvLyBUaGUgZGVmb3JtZWQgYm91bmRpbmcgYm94ZXMgYXJlIHdyaXR0ZW4gYmVmb3JlIHRoZSBjdWxsaW5nIHJlYWRzIHRoZW0gKGEgc2VwYXJhdGUgcGFzcykuXG4gICAgICBkZWZvcm1lci5lbmNvZGUoZW5jb2Rlciwgc3RvcmFnZUJ1ZmZlciwgbW9ycGhCdWZmZXJzLCBncHVUaW1lcik7XG4gICAgfVxuICAgIGNvbnN0IHBhc3NEZXNjcmlwdG9yOiBHUFVDb21wdXRlUGFzc0Rlc2NyaXB0b3IgPSB7IGxhYmVsOiAnR3B1Q3VsbGluZycgfTtcbiAgICBjb25zdCB0aW1lc3RhbXBXcml0ZXMgPSBncHVUaW1lcj8uZ2V0VGltZXN0YW1wV3JpdGVzKCdHcHVDdWxsaW5nJyk7XG4gICAgaWYgKHRpbWVzdGFtcFdyaXRlcyAhPSBudWxsKSB7XG4gICAgICBwYXNzRGVzY3JpcHRvci50aW1lc3RhbXBXcml0ZXMgPSB0aW1lc3RhbXBXcml0ZXM7XG4gICAgfVxuICAgIC8vIE9uZSBjb21wdXRlIHBhc3M6IHRoZSBkaXNwYXRjaGVzIHJ1biBpbiBvcmRlciwgYW5kIHRoZSB3cml0ZXMgb2YgYSBkaXNwYXRjaCBhcmUgdmlzaWJsZSB0byB0aGUgbmV4dCBvbmUuXG4gICAgY29uc3QgcGFzcyA9IGVuY29kZXIuYmVnaW5Db21wdXRlUGFzcyhwYXNzRGVzY3JpcHRvcik7XG4gICAgY29uc3QgY2h1bmtSb3dzID0gTWF0aC5jZWlsKGNodW5rQ291bnQgLyBjaHVua3NQZXJSb3cpO1xuICAgIGlmIChjaHVua0NvdW50ID4gMCkge1xuICAgICAgcGFzcy5zZXRQaXBlbGluZShwYXNzZXMuY3VsbC5waXBlbGluZSk7XG4gICAgICBwYXNzLnNldEJpbmRHcm91cCgwLCBwYXNzZXMuY3VsbC5iaW5kR3JvdXApO1xuICAgICAgcGFzcy5kaXNwYXRjaFdvcmtncm91cHMoY2h1bmtzUGVyUm93LCBjaHVua1Jvd3MpO1xuICAgIH1cbiAgICBwYXNzLnNldFBpcGVsaW5lKHBhc3Nlcy5wcmVmaXgucGlwZWxpbmUpO1xuICAgIHBhc3Muc2V0QmluZEdyb3VwKDAsIHBhc3Nlcy5wcmVmaXguYmluZEdyb3VwKTtcbiAgICBwYXNzLmRpc3BhdGNoV29ya2dyb3VwcyhNYXRoLmNlaWwoZ3JvdXBDb3VudCAvIFdvcmtncm91cFNpemUpKTtcbiAgICBpZiAoY2h1bmtDb3VudCA+IDApIHtcbiAgICAgIHBhc3Muc2V0UGlwZWxpbmUocGFzc2VzLnNjYXR0ZXIucGlwZWxpbmUpO1xuICAgICAgcGFzcy5zZXRCaW5kR3JvdXAoMCwgcGFzc2VzLnNjYXR0ZXIuYmluZEdyb3VwKTtcbiAgICAgIHBhc3MuZGlzcGF0Y2hXb3JrZ3JvdXBzKGNodW5rc1BlclJvdywgY2h1bmtSb3dzKTtcbiAgICB9XG4gICAgaWYgKGRyYXdDb3VudCA+IDApIHtcbiAgICAgIHBhc3Muc2V0UGlwZWxpbmUocGFzc2VzLmZpbmFsaXplLnBpcGVsaW5lKTtcbiAgICAgIHBhc3Muc2V0QmluZEdyb3VwKDAsIHBhc3Nlcy5maW5hbGl6ZS5iaW5kR3JvdXApO1xuICAgICAgcGFzcy5kaXNwYXRjaFdvcmtncm91cHMoTWF0aC5jZWlsKGRyYXdDb3VudCAvIFdvcmtncm91cFNpemUpKTtcbiAgICB9XG4gICAgcGFzcy5lbmQoKTtcbiAgICByZXR1cm4gZW5jb2Rlci5maW5pc2goKTtcbiAgfVxuXG4gIHByaXZhdGUgX19jcmVhdGVCaW5kR3JvdXAoc3RhZ2U6IENvbXB1dGVTdGFnZSwgYnVmZmVyczogR1BVQnVmZmVyW10pOiBHUFVCaW5kR3JvdXAge1xuICAgIHJldHVybiB0aGlzLl9fZGV2aWNlLmNyZWF0ZUJpbmRHcm91cCh7XG4gICAgICBsYWJlbDogc3RhZ2UucGlwZWxpbmUubGFiZWwsXG4gICAgICBsYXlvdXQ6IHN0YWdlLmxheW91dCxcbiAgICAgIGVudHJpZXM6IGJ1ZmZlcnMubWFwKChidWZmZXIsIGJpbmRpbmcpID0+ICh7IGJpbmRpbmcsIHJlc291cmNlOiB7IGJ1ZmZlciB9IH0pKSxcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDYWxsIGFmdGVyIHRoZSBmcmFtZSdzIGNvbW1hbmRzIHdlcmUgc3VibWl0dGVkLiBSZWxlYXNlcyB0aGUgYWxsb2NhdGlvbnMgb2YgdGhlIGRyb3BwZWQgYnVuZGxlcywgYW5kIGdyb3dzIHRoZVxuICAgKiB0YWJsZXMgd2hlbiBhbiBhbGxvY2F0aW9uIGZhaWxlZC5cbiAgICpcbiAgICogQHJldHVybnMgVHJ1ZSB3aGVuIHRoZSB0YWJsZXMgd2VyZSByZWNyZWF0ZWQ6IGV2ZXJ5IHJlbmRlciBidW5kbGUgcmVjb3JkZWQgYmVmb3JlIG11c3QgYmUgZHJvcHBlZFxuICAgKi9cbiAgYWZ0ZXJTdWJtaXQoKTogYm9vbGVhbiB7XG4gICAgY29uc3QgcmVnaXN0cnkgPSB0aGlzLl9fcmVnaXN0cnk7XG4gICAgY29uc3QgcmVsZWFzZWQgPSByZWdpc3RyeS5yZWxlYXNlUmV0aXJlZCgpO1xuICAgIGlmIChyZWxlYXNlZCAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICBjb25zdCBncm91cHMgPSB0aGlzLl9fZ3JvdXBzVTMyO1xuICAgICAgZm9yIChjb25zdCBncm91cCBvZiByZWxlYXNlZC5ncm91cHMpIHtcbiAgICAgICAgLy8gQW4gdW51c2VkIGdyb3VwIHNsb3QgY3VsbHMgbm90aGluZyBhbmQgcmVwb3J0cyAwIHZpc2libGUgaW5zdGFuY2VzLlxuICAgICAgICBncm91cHNbZ3JvdXAuaW5kZXggKiA0ICsgMV0gPSAwO1xuICAgICAgICB0aGlzLl9fZ3JvdXBzRGlydHkuYWRkKGdyb3VwLmluZGV4LCBncm91cC5pbmRleCArIDEpO1xuICAgICAgICBjb25zdCBjaHVua3MgPSB0aGlzLl9fY2h1bmtzVTMyO1xuICAgICAgICBmb3IgKGxldCBrID0gMDsgayA8IGdyb3VwLmNodW5rQ291bnQ7IGsrKykge1xuICAgICAgICAgIGNodW5rc1soZ3JvdXAuY2h1bmtCYXNlICsgaykgKiAyXSA9IEludmFsaWRHcm91cDtcbiAgICAgICAgICBjaHVua3NbKGdyb3VwLmNodW5rQmFzZSArIGspICogMiArIDFdID0gMDtcbiAgICAgICAgfVxuICAgICAgICB0aGlzLl9fY2h1bmtzRGlydHkuYWRkKGdyb3VwLmNodW5rQmFzZSwgZ3JvdXAuY2h1bmtCYXNlICsgZ3JvdXAuY2h1bmtDb3VudCk7XG4gICAgICAgIGNvbnN0IGdyb3VwRW50cnkgPSB0aGlzLl9fZ3JvdXBWZXJ0ZXhSYW5nZXNbZ3JvdXAuaW5kZXhdO1xuICAgICAgICBpZiAoZ3JvdXBFbnRyeT8uZ3JvdXAgPT09IGdyb3VwKSB7XG4gICAgICAgICAgaWYgKGdyb3VwRW50cnkuZGVmb3JtICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgICAgIHRoaXMuX19kZWZvcm1lci5yZWxlYXNlKGdyb3VwRW50cnkuZGVmb3JtKTtcbiAgICAgICAgICB9XG4gICAgICAgICAgdGhpcy5fX2dyb3VwVmVydGV4UmFuZ2VzW2dyb3VwLmluZGV4XSA9IHVuZGVmaW5lZDtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgY29uc3QgZHJhd0dyb3VwcyA9IHRoaXMuX19kcmF3R3JvdXBzVTMyO1xuICAgICAgZm9yIChjb25zdCBkcmF3IG9mIHJlbGVhc2VkLmRyYXdzKSB7XG4gICAgICAgIGRyYXdHcm91cHNbZHJhd10gPSBJbnZhbGlkR3JvdXA7XG4gICAgICAgIHRoaXMuX19kcmF3R3JvdXBzRGlydHkuYWRkKGRyYXcsIGRyYXcgKyAxKTtcbiAgICAgIH1cbiAgICB9XG4gICAgY29uc3QgZGVmb3JtZXIgPSB0aGlzLl9fZGVmb3JtZXI7XG4gICAgY29uc3QgY3VsbGluZ0NhcGFjaXRpZXMgPSB0aGlzLl9fZ2V0R3Jvd25DYXBhY2l0aWVzKCk7XG4gICAgY29uc3QgZGVmb3JtQ2FwYWNpdGllcyA9IGRlZm9ybWVyLmdldEdyb3duQ2FwYWNpdGllcygpO1xuICAgIGlmIChjdWxsaW5nQ2FwYWNpdGllcyA9PT0gdW5kZWZpbmVkICYmIGRlZm9ybUNhcGFjaXRpZXMgPT09IHVuZGVmaW5lZCAmJiAhZGVmb3JtZXIuaXNSZXNldFJlcXVlc3RlZCkge1xuICAgICAgLy8gTm90aGluZyBvdmVyZmxvd2VkLCBvciB0aGUgZGV2aWNlIGxpbWl0cyBhcmUgcmVhY2hlZDoga2VlcCB0aGUgdGFibGVzOyB0aGUgZHJhd3MgdGhhdCBkbyBub3QgZml0IHN0YXkgdW5jdWxsZWQuXG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIC8vIFRoZSBjdWxsIGdyb3VwcyByZWZlciB0byB0aGUgZGVmb3JtYXRpb24gZW50cmllcyAoYW5kIHRoZSBidW5kbGVzIHRvIGJvdGgpLCBzbyBib3RoIHN0YXJ0IG92ZXIuXG4gICAgY29uc3QgY2FwYWNpdGllcyA9IGN1bGxpbmdDYXBhY2l0aWVzID8/IHsgLi4ucmVnaXN0cnkuY2FwYWNpdGllcyB9O1xuICAgIHRoaXMuX19kZXN0cm95VGFibGVzKCk7XG4gICAgdGhpcy5fX2NyZWF0ZVRhYmxlcyhjYXBhY2l0aWVzKTtcbiAgICByZWdpc3RyeS5yZXNldChjYXBhY2l0aWVzKTtcbiAgICBkZWZvcm1lci5yZXNldChkZWZvcm1DYXBhY2l0aWVzID8/IHsgLi4uZGVmb3JtZXIuY2FwYWNpdGllcyB9KTtcbiAgICB0aGlzLl9fZ3JvdXBWZXJ0ZXhSYW5nZXMubGVuZ3RoID0gMDtcbiAgICB0aGlzLl9faW5wdXRzRGlydHkgPSB0cnVlO1xuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBjYXBhY2l0aWVzIHRoZSBjdWxsaW5nIHRhYmxlcyBtdXN0IGdyb3cgdG8gYWZ0ZXIgYW4gYWxsb2NhdGlvbiBmYWlsZWQsIG9yIHVuZGVmaW5lZCB3aGVuIHRoZXkgZGlkIG5vdFxuICAgKiBvdmVyZmxvdyBvciBjYW5ub3QgZ3JvdyAodGhlIGRldmljZSBsaW1pdHMgYXJlIHJlYWNoZWQpLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldEdyb3duQ2FwYWNpdGllcygpOiBHcHVDdWxsaW5nQ2FwYWNpdGllcyB8IHVuZGVmaW5lZCB7XG4gICAgY29uc3QgcmVnaXN0cnkgPSB0aGlzLl9fcmVnaXN0cnk7XG4gICAgaWYgKCFyZWdpc3RyeS5pc092ZXJmbG93ZWQpIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIGNvbnN0IHJlcXVpcmVkID0gcmVnaXN0cnkucmVxdWlyZWRDYXBhY2l0aWVzO1xuICAgIGNvbnN0IGN1cnJlbnQgPSByZWdpc3RyeS5jYXBhY2l0aWVzO1xuICAgIGNvbnN0IGxpbWl0cyA9IHRoaXMuX19kZXZpY2UubGltaXRzO1xuICAgIGNvbnN0IG1heEJ5dGVzID0gTWF0aC5taW4obGltaXRzLm1heFN0b3JhZ2VCdWZmZXJCaW5kaW5nU2l6ZSwgbGltaXRzLm1heEJ1ZmZlclNpemUpO1xuICAgIC8vIE9ubHkgdGhlIHRhYmxlcyB0aGF0IGFyZSB0b28gc21hbGwgZ3JvdyAoYnkgcG93ZXJzIG9mIHR3bywgd2l0aCBzb21lIGhlYWRyb29tKS5cbiAgICBjb25zdCBncm93ID0gKGNhcGFjaXR5OiBudW1iZXIsIG5lZWRlZDogbnVtYmVyLCBieXRlc1BlclNsb3Q6IG51bWJlcikgPT4ge1xuICAgICAgbGV0IG5leHQgPSBjYXBhY2l0eTtcbiAgICAgIHdoaWxlIChuZXh0IDwgbmVlZGVkICogMS4yNSkge1xuICAgICAgICBuZXh0ICo9IDI7XG4gICAgICB9XG4gICAgICByZXR1cm4gTWF0aC5tYXgoY2FwYWNpdHksIE1hdGgubWluKG5leHQsIE1hdGguZmxvb3IobWF4Qnl0ZXMgLyBieXRlc1BlclNsb3QpKSk7XG4gICAgfTtcbiAgICBjb25zdCBjYXBhY2l0aWVzOiBHcHVDdWxsaW5nQ2FwYWNpdGllcyA9IHtcbiAgICAgIGluc3RhbmNlczogZ3JvdyhjdXJyZW50Lmluc3RhbmNlcywgcmVxdWlyZWQuaW5zdGFuY2VzLCBSZWNvcmRCeXRlU2l6ZSksXG4gICAgICBncm91cHM6IGdyb3coY3VycmVudC5ncm91cHMsIHJlcXVpcmVkLmdyb3VwcywgR3JvdXBCeXRlU2l6ZSksXG4gICAgICBkcmF3czogZ3JvdyhjdXJyZW50LmRyYXdzLCByZXF1aXJlZC5kcmF3cywgR3B1Q3VsbGluZ0FyZ3NCeXRlU2l6ZSksXG4gICAgICBjaHVua3M6IGdyb3coY3VycmVudC5jaHVua3MsIHJlcXVpcmVkLmNodW5rcywgQ2h1bmtCeXRlU2l6ZSksXG4gICAgfTtcbiAgICBpZiAoXG4gICAgICBjYXBhY2l0aWVzLmluc3RhbmNlcyA9PT0gY3VycmVudC5pbnN0YW5jZXMgJiZcbiAgICAgIGNhcGFjaXRpZXMuZ3JvdXBzID09PSBjdXJyZW50Lmdyb3VwcyAmJlxuICAgICAgY2FwYWNpdGllcy5kcmF3cyA9PT0gY3VycmVudC5kcmF3cyAmJlxuICAgICAgY2FwYWNpdGllcy5jaHVua3MgPT09IGN1cnJlbnQuY2h1bmtzXG4gICAgKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICByZXR1cm4gY2FwYWNpdGllcztcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWxlYXNlcyB0aGUgR1BVIHJlc291cmNlcy5cbiAgICovXG4gIGRlc3Ryb3koKSB7XG4gICAgdGhpcy5fX2Rlc3Ryb3lUYWJsZXMoKTtcbiAgICB0aGlzLl9fZGVmb3JtZXIuZGVzdHJveSgpO1xuICAgIHRoaXMuX19wYXJhbXNCdWZmZXIuZGVzdHJveSgpO1xuICAgIHRoaXMuX192aWV3c0J1ZmZlcj8uZGVzdHJveSgpO1xuICAgIHRoaXMuX192aWV3c0J1ZmZlciA9IHVuZGVmaW5lZDtcbiAgfVxuXG4gIHByaXZhdGUgX19jcmVhdGVUYWJsZXMoY2FwYWNpdGllczogR3B1Q3VsbGluZ0NhcGFjaXRpZXMpIHtcbiAgICBjb25zdCBkZXZpY2UgPSB0aGlzLl9fZGV2aWNlO1xuICAgIGNvbnN0IHVzYWdlID0gR1BVQnVmZmVyVXNhZ2UuU1RPUkFHRSB8IEdQVUJ1ZmZlclVzYWdlLkNPUFlfRFNUO1xuICAgIHRoaXMuX19yZWNvcmRzQnVmZmVyID0gZGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICBsYWJlbDogJ0dwdUN1bGxpbmcucmVjb3JkcycsXG4gICAgICBzaXplOiBjYXBhY2l0aWVzLmluc3RhbmNlcyAqIFJlY29yZEJ5dGVTaXplLFxuICAgICAgdXNhZ2UsXG4gICAgfSk7XG4gICAgdGhpcy5fX2dyb3Vwc0J1ZmZlciA9IGRldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgbGFiZWw6ICdHcHVDdWxsaW5nLmdyb3VwcycsXG4gICAgICBzaXplOiBjYXBhY2l0aWVzLmdyb3VwcyAqIEdyb3VwQnl0ZVNpemUsXG4gICAgICB1c2FnZSxcbiAgICB9KTtcbiAgICB0aGlzLl9fdmlzaWJsZUNvdW50c0J1ZmZlciA9IGRldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgbGFiZWw6ICdHcHVDdWxsaW5nLnZpc2libGVDb3VudHMnLFxuICAgICAgc2l6ZTogY2FwYWNpdGllcy5ncm91cHMgKiA0LFxuICAgICAgdXNhZ2U6IEdQVUJ1ZmZlclVzYWdlLlNUT1JBR0UsXG4gICAgfSk7XG4gICAgdGhpcy5fX2RyYXdHcm91cHNCdWZmZXIgPSBkZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgIGxhYmVsOiAnR3B1Q3VsbGluZy5kcmF3R3JvdXBzJyxcbiAgICAgIHNpemU6IGNhcGFjaXRpZXMuZHJhd3MgKiA0LFxuICAgICAgdXNhZ2UsXG4gICAgfSk7XG4gICAgLy8gQm91bmQgaW4gdGhlIHJlbmRlciBidW5kbGVzOiByZXBsYWNpbmcgdGhlbSByZXF1aXJlcyByZS1yZWNvcmRpbmcgdGhlIGJ1bmRsZXMuXG4gICAgdGhpcy5fX3Zpc2libGVJZHNCdWZmZXIgPSBkZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgIGxhYmVsOiAnR3B1Q3VsbGluZy52aXNpYmxlSWRzJyxcbiAgICAgIHNpemU6IGNhcGFjaXRpZXMuaW5zdGFuY2VzICogSW5zdGFuY2VCeXRlU2l6ZSxcbiAgICAgIHVzYWdlOiBHUFVCdWZmZXJVc2FnZS5WRVJURVggfCBHUFVCdWZmZXJVc2FnZS5TVE9SQUdFLFxuICAgIH0pO1xuICAgIHRoaXMuX19jaHVua3NCdWZmZXIgPSBkZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgIGxhYmVsOiAnR3B1Q3VsbGluZy5jaHVua3MnLFxuICAgICAgc2l6ZTogY2FwYWNpdGllcy5jaHVua3MgKiBDaHVua0J5dGVTaXplLFxuICAgICAgdXNhZ2UsXG4gICAgfSk7XG4gICAgdGhpcy5fX2NodW5rQ291bnRzQnVmZmVyID0gZGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICBsYWJlbDogJ0dwdUN1bGxpbmcuY2h1bmtDb3VudHMnLFxuICAgICAgc2l6ZTogY2FwYWNpdGllcy5jaHVua3MgKiA0LFxuICAgICAgdXNhZ2U6IEdQVUJ1ZmZlclVzYWdlLlNUT1JBR0UsXG4gICAgfSk7XG4gICAgdGhpcy5fX2NodW5rT2Zmc2V0c0J1ZmZlciA9IGRldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgbGFiZWw6ICdHcHVDdWxsaW5nLmNodW5rT2Zmc2V0cycsXG4gICAgICBzaXplOiBjYXBhY2l0aWVzLmNodW5rcyAqIDQsXG4gICAgICB1c2FnZTogR1BVQnVmZmVyVXNhZ2UuU1RPUkFHRSxcbiAgICB9KTtcbiAgICB0aGlzLl9fc2NyYXRjaElkc0J1ZmZlciA9IGRldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgbGFiZWw6ICdHcHVDdWxsaW5nLnNjcmF0Y2hJZHMnLFxuICAgICAgc2l6ZTogY2FwYWNpdGllcy5pbnN0YW5jZXMgKiBJbnN0YW5jZUJ5dGVTaXplLFxuICAgICAgdXNhZ2U6IEdQVUJ1ZmZlclVzYWdlLlNUT1JBR0UsXG4gICAgfSk7XG4gICAgdGhpcy5fX2FyZ3NCdWZmZXIgPSBkZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgIGxhYmVsOiAnR3B1Q3VsbGluZy5hcmdzJyxcbiAgICAgIHNpemU6IGNhcGFjaXRpZXMuZHJhd3MgKiBHcHVDdWxsaW5nQXJnc0J5dGVTaXplLFxuICAgICAgLy8gQ09QWV9TUkMgbGV0cyB0ZXN0cyBhbmQgdG9vbHMgcmVhZCBiYWNrIHRoZSBjdWxsZWQgaW5zdGFuY2UgY291bnRzLlxuICAgICAgdXNhZ2U6IEdQVUJ1ZmZlclVzYWdlLklORElSRUNUIHwgR1BVQnVmZmVyVXNhZ2UuU1RPUkFHRSB8IEdQVUJ1ZmZlclVzYWdlLkNPUFlfRFNUIHwgR1BVQnVmZmVyVXNhZ2UuQ09QWV9TUkMsXG4gICAgfSk7XG5cbiAgICB0aGlzLl9fcmVjb3Jkc0FycmF5QnVmZmVyID0gbmV3IEFycmF5QnVmZmVyKGNhcGFjaXRpZXMuaW5zdGFuY2VzICogUmVjb3JkQnl0ZVNpemUpO1xuICAgIHRoaXMuX19yZWNvcmRzVTMyID0gbmV3IFVpbnQzMkFycmF5KHRoaXMuX19yZWNvcmRzQXJyYXlCdWZmZXIpO1xuICAgIHRoaXMuX19yZWNvcmRzRjMyID0gbmV3IEZsb2F0MzJBcnJheSh0aGlzLl9fcmVjb3Jkc0FycmF5QnVmZmVyKTtcbiAgICB0aGlzLl9fZ3JvdXBzVTMyID0gbmV3IFVpbnQzMkFycmF5KGNhcGFjaXRpZXMuZ3JvdXBzICogNCk7XG4gICAgdGhpcy5fX2RyYXdHcm91cHNVMzIgPSBuZXcgVWludDMyQXJyYXkoY2FwYWNpdGllcy5kcmF3cykuZmlsbChJbnZhbGlkR3JvdXApO1xuICAgIHRoaXMuX19hcmdzVTMyID0gbmV3IFVpbnQzMkFycmF5KGNhcGFjaXRpZXMuZHJhd3MgKiBBcmdzV29yZFNpemUpO1xuICAgIHRoaXMuX19jaHVua3NVMzIgPSBuZXcgVWludDMyQXJyYXkoY2FwYWNpdGllcy5jaHVua3MgKiAyKTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGNhcGFjaXRpZXMuY2h1bmtzOyBpKyspIHtcbiAgICAgIHRoaXMuX19jaHVua3NVMzJbaSAqIDJdID0gSW52YWxpZEdyb3VwO1xuICAgIH1cbiAgICAvLyBUaGUgbmV3IGJ1ZmZlcnMgYXJlIHVuaW5pdGlhbGl6ZWQ6IHVwbG9hZCB0aGUgd2hvbGUgZHJhdyBncm91cCB0YWJsZSAoYWxsIGludmFsaWQpIGFuZCB0aGUgZ3JvdXAgdGFibGUgKGFsbFxuICAgIC8vIHVudXNlZCkgb25jZSwgc28gdGhlIGRpc3BhdGNoZXMgbmV2ZXIgcmVhZCBnYXJiYWdlLlxuICAgIHRoaXMuX19yZWNvcmRzRGlydHkuY2xlYXIoKTtcbiAgICB0aGlzLl9fZ3JvdXBzRGlydHkuY2xlYXIoKTtcbiAgICB0aGlzLl9fZ3JvdXBzRGlydHkuYWRkKDAsIGNhcGFjaXRpZXMuZ3JvdXBzKTtcbiAgICB0aGlzLl9fZHJhd0dyb3Vwc0RpcnR5LmNsZWFyKCk7XG4gICAgdGhpcy5fX2RyYXdHcm91cHNEaXJ0eS5hZGQoMCwgY2FwYWNpdGllcy5kcmF3cyk7XG4gICAgdGhpcy5fX2FyZ3NEaXJ0eS5jbGVhcigpO1xuICAgIHRoaXMuX19jaHVua3NEaXJ0eS5jbGVhcigpO1xuICAgIHRoaXMuX19jaHVua3NEaXJ0eS5hZGQoMCwgY2FwYWNpdGllcy5jaHVua3MpO1xuICAgIHRoaXMuX19yZXNldEJpbmRHcm91cHMoKTtcbiAgfVxuXG4gIHByaXZhdGUgX19yZXNldEJpbmRHcm91cHMoKSB7XG4gICAgY29uc3QgcGFzc2VzID0gdGhpcy5fX3Bhc3NlcztcbiAgICBwYXNzZXMuY3VsbC5iaW5kR3JvdXAgPSB1bmRlZmluZWQ7XG4gICAgcGFzc2VzLnByZWZpeC5iaW5kR3JvdXAgPSB1bmRlZmluZWQ7XG4gICAgcGFzc2VzLnNjYXR0ZXIuYmluZEdyb3VwID0gdW5kZWZpbmVkO1xuICAgIHBhc3Nlcy5maW5hbGl6ZS5iaW5kR3JvdXAgPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX2N1bGxCaW5kR3JvdXBTdG9yYWdlQnVmZmVyID0gdW5kZWZpbmVkO1xuICB9XG5cbiAgcHJpdmF0ZSBfX2Rlc3Ryb3lUYWJsZXMoKSB7XG4gICAgdGhpcy5fX3JlY29yZHNCdWZmZXI/LmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fZ3JvdXBzQnVmZmVyPy5kZXN0cm95KCk7XG4gICAgdGhpcy5fX3Zpc2libGVDb3VudHNCdWZmZXI/LmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fZHJhd0dyb3Vwc0J1ZmZlcj8uZGVzdHJveSgpO1xuICAgIHRoaXMuX192aXNpYmxlSWRzQnVmZmVyPy5kZXN0cm95KCk7XG4gICAgdGhpcy5fX2FyZ3NCdWZmZXI/LmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fY2h1bmtzQnVmZmVyPy5kZXN0cm95KCk7XG4gICAgdGhpcy5fX2NodW5rQ291bnRzQnVmZmVyPy5kZXN0cm95KCk7XG4gICAgdGhpcy5fX2NodW5rT2Zmc2V0c0J1ZmZlcj8uZGVzdHJveSgpO1xuICAgIHRoaXMuX19zY3JhdGNoSWRzQnVmZmVyPy5kZXN0cm95KCk7XG4gIH1cblxuICBwcml2YXRlIF9fdXBsb2FkRGlydHkoYnVmZmVyOiBHUFVCdWZmZXIsIG1pcnJvcjogVWludDMyQXJyYXksIGRpcnR5OiBEaXJ0eVJhbmdlLCB3b3Jkc1BlclNsb3Q6IG51bWJlcikge1xuICAgIGlmIChkaXJ0eS5pc0VtcHR5KSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IGJlZ2luID0gZGlydHkubWluICogd29yZHNQZXJTbG90O1xuICAgIGNvbnN0IGVuZCA9IE1hdGgubWluKGRpcnR5Lm1heCAqIHdvcmRzUGVyU2xvdCwgbWlycm9yLmxlbmd0aCk7XG4gICAgdGhpcy5fX2RldmljZS5xdWV1ZS53cml0ZUJ1ZmZlcihidWZmZXIsIGJlZ2luICogNCwgbWlycm9yLCBiZWdpbiwgZW5kIC0gYmVnaW4pO1xuICAgIGRpcnR5LmNsZWFyKCk7XG4gIH1cblxuICAvKipcbiAgICogUmV3cml0ZXMgdGhlIHJlY29yZHMgb2YgdGhlIGdyb3VwcyB3aG9zZSBtZXNoIHZlcnRleCBwb3NpdGlvbnMgd2VyZSB1cGRhdGVkIGFmdGVyIHRoZSByZWNvcmRzIHdlcmUgd3JpdHRlblxuICAgKiAodGhlIGxvY2FsIEFBQkIgY2hhbmdlZCB3aGlsZSB0aGUgcmVuZGVyIGJ1bmRsZXMgc3RheWVkIHZhbGlkKS5cbiAgICovXG4gIHByaXZhdGUgX19yZWZyZXNoQ2hhbmdlZEJvdW5kcygpIHtcbiAgICBjb25zdCBlbnRyaWVzID0gdGhpcy5fX2dyb3VwVmVydGV4UmFuZ2VzO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgZW50cmllcy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgZW50cnkgPSBlbnRyaWVzW2ldO1xuICAgICAgaWYgKGVudHJ5ID09PSB1bmRlZmluZWQgfHwgZW50cnkubWVzaC5wcmltaXRpdmVQb3NpdGlvblVwZGF0ZUNvdW50ID09PSBlbnRyeS5wb3NpdGlvblVwZGF0ZUNvdW50KSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgZW50cnkucG9zaXRpb25VcGRhdGVDb3VudCA9IGVudHJ5Lm1lc2gucHJpbWl0aXZlUG9zaXRpb25VcGRhdGVDb3VudDtcbiAgICAgIHRoaXMuX193cml0ZUdyb3VwKGVudHJ5LmVuZ2luZSwgZW50cnkubWVzaCwgZW50cnkuZ3JvdXAsIGVudHJ5LmVudGl0eUluZm8sIGVudHJ5LmRlZm9ybSk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFdyaXRlcyB0aGUgZ3JvdXAgdGFibGUgZW50cnkgYW5kIHRoZSBwZXItaW5zdGFuY2UgcmVjb3JkcyBvZiBhIGdyb3VwLlxuICAgKiBUaGUgcmVjb3JkcyBvZiBhIGRlZm9ybWVkIGdyb3VwIHBvaW50IHRvIHRoZSBkZWZvcm1lZCB2ZXJ0aWNlcyAoaW5zdGFuY2UgaWRzIHcpIGFuZCBib3VuZGluZyBib3ggb2YgZWFjaCBpbnN0YW5jZS5cbiAgICovXG4gIHByaXZhdGUgX193cml0ZUdyb3VwKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIG1lc2g6IE1lc2gsXG4gICAgZ3JvdXA6IEdwdUN1bGxpbmdHcm91cCxcbiAgICBlbnRpdHlJbmZvOiBVaW50MzJBcnJheSxcbiAgICBkZWZvcm06IEdwdURlZm9ybUVudHJ5IHwgdW5kZWZpbmVkXG4gICkge1xuICAgIGNvbnN0IGdyb3VwcyA9IHRoaXMuX19ncm91cHNVMzI7XG4gICAgY29uc3QgZyA9IGdyb3VwLmluZGV4ICogNDtcbiAgICBncm91cHNbZ10gPSBncm91cC5yYW5nZUJhc2U7XG4gICAgZ3JvdXBzW2cgKyAxXSA9IGdyb3VwLmluc3RhbmNlQ291bnQ7XG4gICAgZ3JvdXBzW2cgKyAyXSA9IGdyb3VwLnZpZXdJbmRleDtcbiAgICBncm91cHNbZyArIDNdID0gZ3JvdXAuY2h1bmtCYXNlO1xuICAgIHRoaXMuX19ncm91cHNEaXJ0eS5hZGQoZ3JvdXAuaW5kZXgsIGdyb3VwLmluZGV4ICsgMSk7XG4gICAgY29uc3QgY2h1bmtzID0gdGhpcy5fX2NodW5rc1UzMjtcbiAgICBmb3IgKGxldCBrID0gMDsgayA8IGdyb3VwLmNodW5rQ291bnQ7IGsrKykge1xuICAgICAgY2h1bmtzWyhncm91cC5jaHVua0Jhc2UgKyBrKSAqIDJdID0gZ3JvdXAuaW5kZXg7XG4gICAgICBjaHVua3NbKGdyb3VwLmNodW5rQmFzZSArIGspICogMiArIDFdID0gayAqIEdwdUN1bGxpbmdDaHVua1NpemU7XG4gICAgfVxuICAgIHRoaXMuX19jaHVua3NEaXJ0eS5hZGQoZ3JvdXAuY2h1bmtCYXNlLCBncm91cC5jaHVua0Jhc2UgKyBncm91cC5jaHVua0NvdW50KTtcblxuICAgIC8vIFRoZSBzdG9yYWdlIGxvY2F0aW9ucyBvZiB0aGUgU2NlbmVHcmFwaENvbXBvbmVudCBtZW1iZXJzLCB3aXRoIHRoZSBzYW1lIGZvcm11bGEgYXMgdGhlIGdldHRlcnMgZ2VuZXJhdGVkIGJ5XG4gICAgLy8gV2ViR3B1U3RyYXRlZ3lCYXNpYy5nZXRWZXJ0ZXhTaGFkZXJNZXRob2REZWZpbml0aW9uc19zdG9yYWdlQnVmZmVyLlxuICAgIGNvbnN0IGNvdW50UGVyQnVmZmVyVmlldyA9IENvbXBvbmVudC5nZXRDb21wb25lbnRDb3VudFBlckJ1ZmZlclZpZXcoZW5naW5lKS5nZXQoU2NlbmVHcmFwaENvbXBvbmVudCkgPz8gMTtcbiAgICBjb25zdCB3b3JsZE1hdHJpeE9mZnNldHMgPSBDb21wb25lbnQuZ2V0TG9jYXRpb25PZmZzZXRPZk1lbWJlck9mQ29tcG9uZW50KFxuICAgICAgZW5naW5lLFxuICAgICAgU2NlbmVHcmFwaENvbXBvbmVudCxcbiAgICAgICd3b3JsZE1hdHJpeCdcbiAgICApO1xuICAgIGNvbnN0IGlzVmlzaWJsZU9mZnNldHMgPSBDb21wb25lbnQuZ2V0TG9jYXRpb25PZmZzZXRPZk1lbWJlck9mQ29tcG9uZW50KGVuZ2luZSwgU2NlbmVHcmFwaENvbXBvbmVudCwgJ2lzVmlzaWJsZScpO1xuICAgIGNvbnN0IGlzQmlsbGJvYXJkT2Zmc2V0cyA9IENvbXBvbmVudC5nZXRMb2NhdGlvbk9mZnNldE9mTWVtYmVyT2ZDb21wb25lbnQoXG4gICAgICBlbmdpbmUsXG4gICAgICBTY2VuZUdyYXBoQ29tcG9uZW50LFxuICAgICAgJ2lzQmlsbGJvYXJkJ1xuICAgICk7XG5cbiAgICBjb25zdCBhYWJiID0gbWVzaC5BQUJCO1xuICAgIGNvbnN0IGlzQWFiYlZhbGlkID0gIWFhYmIuaXNWYW5pbGxhKCk7XG4gICAgY29uc3QgbWluUG9pbnQgPSBhYWJiLm1pblBvaW50Ll92O1xuICAgIGNvbnN0IG1heFBvaW50ID0gYWFiYi5tYXhQb2ludC5fdjtcbiAgICBjb25zdCBjeCA9IChtaW5Qb2ludFswXSArIG1heFBvaW50WzBdKSAqIDAuNTtcbiAgICBjb25zdCBjeSA9IChtaW5Qb2ludFsxXSArIG1heFBvaW50WzFdKSAqIDAuNTtcbiAgICBjb25zdCBjeiA9IChtaW5Qb2ludFsyXSArIG1heFBvaW50WzJdKSAqIDAuNTtcbiAgICBjb25zdCBleCA9IChtYXhQb2ludFswXSAtIG1pblBvaW50WzBdKSAqIDAuNTtcbiAgICBjb25zdCBleSA9IChtYXhQb2ludFsxXSAtIG1pblBvaW50WzFdKSAqIDAuNTtcbiAgICBjb25zdCBleiA9IChtYXhQb2ludFsyXSAtIG1pblBvaW50WzJdKSAqIDAuNTtcblxuICAgIGNvbnN0IHUzMiA9IHRoaXMuX19yZWNvcmRzVTMyO1xuICAgIGNvbnN0IGYzMiA9IHRoaXMuX19yZWNvcmRzRjMyO1xuICAgIGNvbnN0IGVudGl0aWVzID0gbWVzaC5tZXNoRW50aXRpZXNJbm5lcjtcbiAgICBjb25zdCBkZWZvcm1lciA9IHRoaXMuX19kZWZvcm1lcjtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGdyb3VwLmluc3RhbmNlQ291bnQ7IGkrKykge1xuICAgICAgY29uc3QgciA9IChncm91cC5yYW5nZUJhc2UgKyBpKSAqIFJlY29yZFdvcmRTaXplO1xuICAgICAgY29uc3Qgc2lkID0gZW50aXR5SW5mb1s0ICogaV07XG4gICAgICBjb25zdCBidWZmZXJWaWV3SW5kZXggPSBNYXRoLmZsb29yKHNpZCAvIGNvdW50UGVyQnVmZmVyVmlldyk7XG4gICAgICBjb25zdCBpbmRleEluQnVmZmVyVmlldyA9IHNpZCAlIGNvdW50UGVyQnVmZmVyVmlldztcbiAgICAgIHUzMltyXSA9IHNpZDtcbiAgICAgIHUzMltyICsgMV0gPSBlbnRpdHlJbmZvWzQgKiBpICsgMV07XG4gICAgICB1MzJbciArIDJdID0gZW50aXR5SW5mb1s0ICogaSArIDJdO1xuICAgICAgLy8gMSArIHRoZSBmaXJzdCBkZWZvcm1lZCB2ZXJ0ZXggb2YgdGhlIGluc3RhbmNlLCByZWFkIGJ5IHByb2Nlc3NHZW9tZXRyeSAoMDogZGVmb3JtZWQgaW4gdGhlIHZlcnRleCBzaGFkZXIpLlxuICAgICAgdTMyW3IgKyAzXSA9IGRlZm9ybSAhPT0gdW5kZWZpbmVkID8gZGVmb3JtZXIuZ2V0SW5zdGFuY2VEZWZvcm1lZEJhc2UoZGVmb3JtLCBpKSArIDEgOiBlbnRpdHlJbmZvWzQgKiBpICsgM107XG4gICAgICBmMzJbciArIDRdID0gY3g7XG4gICAgICBmMzJbciArIDVdID0gY3k7XG4gICAgICBmMzJbciArIDZdID0gY3o7XG4gICAgICB1MzJbciArIDddID0gKHdvcmxkTWF0cml4T2Zmc2V0c1tidWZmZXJWaWV3SW5kZXhdID8/IDApICsgNCAqIGluZGV4SW5CdWZmZXJWaWV3O1xuICAgICAgZjMyW3IgKyA4XSA9IGV4O1xuICAgICAgZjMyW3IgKyA5XSA9IGV5O1xuICAgICAgZjMyW3IgKyAxMF0gPSBlejtcbiAgICAgIHUzMltyICsgMTFdID0gKGlzVmlzaWJsZU9mZnNldHNbYnVmZmVyVmlld0luZGV4XSA/PyAwKSAqIDQgKyBpbmRleEluQnVmZmVyVmlldztcbiAgICAgIHUzMltyICsgMTJdID0gKGlzQmlsbGJvYXJkT2Zmc2V0c1tidWZmZXJWaWV3SW5kZXhdID8/IDApICogNCArIGluZGV4SW5CdWZmZXJWaWV3O1xuICAgICAgLy8gVGhlIHNhbWUgZXhjZXB0aW9uIGFzIHRoZSBDUFUgY3VsbGluZyAoTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fY3VsbGluZ1dpdGhWaWV3RnJ1c3R1bSkuXG4gICAgICBjb25zdCBpc0JhY2tncm91bmRBc3NldCA9IGVudGl0aWVzW2ldPy5nZXRUYWdWYWx1ZSgndHlwZScpID09PSAnYmFja2dyb3VuZC1hc3NldHMnO1xuICAgICAgaWYgKGRlZm9ybSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgIC8vIFRoZSBib3VuZGluZyBib3ggb2YgdGhlIGRlZm9ybWVkIHZlcnRpY2VzIGlzIGNvbXB1dGVkIG9uIHRoZSBHUFUuXG4gICAgICAgIHUzMltyICsgMTNdID0gRmxhZ0RlZm9ybWVkIHwgKGlzQmFja2dyb3VuZEFzc2V0ID8gRmxhZ0Fsd2F5c1Zpc2libGUgOiAwKTtcbiAgICAgICAgdTMyW3IgKyAxNF0gPSBkZWZvcm1lci5nZXRJbnN0YW5jZUJvdW5kc1Nsb3QoZGVmb3JtLCBpKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHUzMltyICsgMTNdID0gIWlzQWFiYlZhbGlkIHx8IGlzQmFja2dyb3VuZEFzc2V0ID8gRmxhZ0Fsd2F5c1Zpc2libGUgOiAwO1xuICAgICAgICB1MzJbciArIDE0XSA9IDA7XG4gICAgICB9XG4gICAgICB1MzJbciArIDE1XSA9IDA7XG4gICAgfVxuICAgIHRoaXMuX19yZWNvcmRzRGlydHkuYWRkKGdyb3VwLnJhbmdlQmFzZSwgZ3JvdXAucmFuZ2VCYXNlICsgZ3JvdXAuaW5zdGFuY2VDb3VudCk7XG4gIH1cblxuICBwcml2YXRlIF9fZ2V0T3JDcmVhdGVWaWV3KGVuZ2luZTogRW5naW5lLCBjYW1lcmFTSUQ6IG51bWJlcik6IG51bWJlciB7XG4gICAgaWYgKGNhbWVyYVNJRCA8IDApIHtcbiAgICAgIHJldHVybiAtMTtcbiAgICB9XG4gICAgY29uc3QgY2FtZXJhID0gZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50KENhbWVyYUNvbXBvbmVudCwgY2FtZXJhU0lEKSBhcyBDYW1lcmFDb21wb25lbnQgfCB1bmRlZmluZWQ7XG4gICAgaWYgKGNhbWVyYSA9PSBudWxsKSB7XG4gICAgICByZXR1cm4gLTE7XG4gICAgfVxuICAgIGxldCB2aWV3SW5kZXggPSB0aGlzLl9fdmlld0luZGV4T2ZDYW1lcmEuZ2V0KGNhbWVyYSk7XG4gICAgaWYgKHZpZXdJbmRleCA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICB2aWV3SW5kZXggPSB0aGlzLl9fdmlld3MubGVuZ3RoO1xuICAgICAgdGhpcy5fX3ZpZXdzLnB1c2goeyBjYW1lcmEgfSk7XG4gICAgICB0aGlzLl9fdmlld0luZGV4T2ZDYW1lcmEuc2V0KGNhbWVyYSwgdmlld0luZGV4KTtcbiAgICB9XG4gICAgcmV0dXJuIHZpZXdJbmRleDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb21wdXRlcyB0aGUgZnJ1c3RhIG9mIHRoZSB2aWV3cyBmcm9tIHRoZWlyIGNhbWVyYXMgYW5kIHVwbG9hZHMgdGhlbSB3aGVuIHRoZXkgY2hhbmdlZC5cbiAgICogQHJldHVybnMgVHJ1ZSB3aGVuIGEgdmlldyBjaGFuZ2VkXG4gICAqL1xuICBwcml2YXRlIF9fdXBkYXRlVmlld3MoKTogYm9vbGVhbiB7XG4gICAgY29uc3Qgdmlld3MgPSB0aGlzLl9fdmlld3M7XG4gICAgY29uc3Qgdmlld0NvdW50ID0gdmlld3MubGVuZ3RoO1xuICAgIGlmICh2aWV3Q291bnQgPT09IDApIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgbGV0IHJlc2l6ZWQgPSBmYWxzZTtcbiAgICBpZiAodGhpcy5fX3ZpZXdzQnVmZmVyID09IG51bGwgfHwgdGhpcy5fX3ZpZXdzQ2FwYWNpdHkgPCB2aWV3Q291bnQpIHtcbiAgICAgIHRoaXMuX192aWV3c0J1ZmZlcj8uZGVzdHJveSgpO1xuICAgICAgdGhpcy5fX3ZpZXdzQ2FwYWNpdHkgPSBNYXRoLm1heCg4LCB0aGlzLl9fdmlld3NDYXBhY2l0eSAqIDIsIHZpZXdDb3VudCk7XG4gICAgICB0aGlzLl9fdmlld3NCdWZmZXIgPSB0aGlzLl9fZGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICAgIGxhYmVsOiAnR3B1Q3VsbGluZy52aWV3cycsXG4gICAgICAgIHNpemU6IHRoaXMuX192aWV3c0NhcGFjaXR5ICogVmlld0J5dGVTaXplLFxuICAgICAgICB1c2FnZTogR1BVQnVmZmVyVXNhZ2UuU1RPUkFHRSB8IEdQVUJ1ZmZlclVzYWdlLkNPUFlfRFNULFxuICAgICAgfSk7XG4gICAgICB0aGlzLl9fdmlld3NGMzIgPSBuZXcgRmxvYXQzMkFycmF5KHRoaXMuX192aWV3c0NhcGFjaXR5ICogVmlld1dvcmRTaXplKTtcbiAgICAgIHRoaXMuX191cGxvYWRlZFZpZXdzRjMyID0gbmV3IEZsb2F0MzJBcnJheSh0aGlzLl9fdmlld3NDYXBhY2l0eSAqIFZpZXdXb3JkU2l6ZSk7XG4gICAgICB0aGlzLl9fcGFzc2VzLmN1bGwuYmluZEdyb3VwID0gdW5kZWZpbmVkO1xuICAgICAgcmVzaXplZCA9IHRydWU7XG4gICAgfVxuICAgIGNvbnN0IGRhdGEgPSB0aGlzLl9fdmlld3NGMzI7XG4gICAgZm9yIChsZXQgdiA9IDA7IHYgPCB2aWV3Q291bnQ7IHYrKykge1xuICAgICAgY29uc3QgY2FtZXJhID0gdmlld3Nbdl0uY2FtZXJhO1xuICAgICAgY29uc3QgYmFzZSA9IHYgKiBWaWV3V29yZFNpemU7XG4gICAgICBpZiAoIWNhbWVyYS5faXNBbGl2ZSkge1xuICAgICAgICAvLyBBIGRlYWQgY2FtZXJhIGRvZXMgbm90IGN1bGwgKGl0cyBidW5kbGVzIGFyZSBkcm9wcGVkIHdpdGggdGhlIGNhbWVyYSkuXG4gICAgICAgIGRhdGFbYmFzZV0gPSAwO1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNhbWVyYS51cGRhdGVGcnVzdHVtKCk7XG4gICAgICBjb25zdCBmcnVzdHVtID0gY2FtZXJhLmZydXN0dW07XG4gICAgICBkYXRhW2Jhc2VdID0gMTtcbiAgICAgIGRhdGFbYmFzZSArIDFdID0gMDtcbiAgICAgIGRhdGFbYmFzZSArIDJdID0gMDtcbiAgICAgIGRhdGFbYmFzZSArIDNdID0gMDtcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgNjsgaSsrKSB7XG4gICAgICAgIGNvbnN0IHBsYW5lID0gZnJ1c3R1bS5nZXRQbGFuZShpKS5fdjtcbiAgICAgICAgY29uc3QgcCA9IGJhc2UgKyA0ICsgaSAqIDQ7XG4gICAgICAgIGRhdGFbcF0gPSBwbGFuZVswXTtcbiAgICAgICAgZGF0YVtwICsgMV0gPSBwbGFuZVsxXTtcbiAgICAgICAgZGF0YVtwICsgMl0gPSBwbGFuZVsyXTtcbiAgICAgICAgZGF0YVtwICsgM10gPSBwbGFuZVszXTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IGNvcm5lcnMgPSBmcnVzdHVtLmNvcm5lcnM7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IDg7IGkrKykge1xuICAgICAgICBjb25zdCBjb3JuZXIgPSBjb3JuZXJzW2ldLl92O1xuICAgICAgICBjb25zdCBwID0gYmFzZSArIDI4ICsgaSAqIDQ7XG4gICAgICAgIGRhdGFbcF0gPSBjb3JuZXJbMF07XG4gICAgICAgIGRhdGFbcCArIDFdID0gY29ybmVyWzFdO1xuICAgICAgICBkYXRhW3AgKyAyXSA9IGNvcm5lclsyXTtcbiAgICAgICAgZGF0YVtwICsgM10gPSAxO1xuICAgICAgfVxuICAgIH1cbiAgICBjb25zdCB1c2VkTGVuZ3RoID0gdmlld0NvdW50ICogVmlld1dvcmRTaXplO1xuICAgIGNvbnN0IHVwbG9hZGVkID0gdGhpcy5fX3VwbG9hZGVkVmlld3NGMzI7XG4gICAgbGV0IGNoYW5nZWQgPSByZXNpemVkO1xuICAgIGlmICghY2hhbmdlZCkge1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCB1c2VkTGVuZ3RoOyBpKyspIHtcbiAgICAgICAgaWYgKGRhdGFbaV0gIT09IHVwbG9hZGVkW2ldKSB7XG4gICAgICAgICAgY2hhbmdlZCA9IHRydWU7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgaWYgKGNoYW5nZWQpIHtcbiAgICAgIHRoaXMuX19kZXZpY2UucXVldWUud3JpdGVCdWZmZXIodGhpcy5fX3ZpZXdzQnVmZmVyISwgMCwgZGF0YSwgMCwgdXNlZExlbmd0aCk7XG4gICAgICB1cGxvYWRlZC5zZXQoZGF0YS5zdWJhcnJheSgwLCB1c2VkTGVuZ3RoKSk7XG4gICAgfVxuICAgIHJldHVybiBjaGFuZ2VkO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUEsU0FBUyx1QkFBdUI7QUFDaEMsU0FBUywyQkFBMkI7QUFDcEMsU0FBUyxpQkFBaUI7QUFDMUIsU0FBUyxZQUFZO0FBR3JCLFNBQVMsa0JBQWtCO0FBQzNCO0FBQUEsRUFFRTtBQUFBLEVBRUE7QUFBQSxPQUNLO0FBRVAsU0FBUyxnQkFBZ0IsY0FBYyxrQkFBa0IsbUJBQW1CO0FBRTVFLFNBQXFDLDRCQUE0QjtBQUVqRSxJQUFNLGdCQUFnQjtBQUN0QixJQUFNLDRCQUE0QjtBQUVsQyxJQUFNLGlCQUFpQjtBQUN2QixJQUFNLGlCQUFpQixpQkFBaUI7QUFFeEMsSUFBTSxnQkFBZ0I7QUFFdEIsSUFBTSxlQUFlLEtBQUs7QUFDMUIsSUFBTSxlQUFlLGVBQWU7QUFFN0IsSUFBTSx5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SyxJQUFJLENBQUMsSUFBSSxNQUFNLENBQUM7QUFBQSxNQUN2QjtBQUNBLFlBQU0sVUFBVSxRQUFRO0FBQ3hCLGVBQVMsSUFBSSxHQUFHLElBQUksR0FBRyxLQUFLO0FBQzFCLGNBQU0sU0FBUyxRQUFRLENBQUMsRUFBRTtBQUMxQixjQUFNLElBQUksT0FBTyxLQUFLLElBQUk7QUFDMUIsYUFBSyxDQUFDLElBQUksT0FBTyxDQUFDO0FBQ2xCLGFBQUssSUFBSSxDQUFDLElBQUksT0FBTyxDQUFDO0FBQ3RCLGFBQUssSUFBSSxDQUFDLElBQUksT0FBTyxDQUFDO0FBQ3RCLGFBQUssSUFBSSxDQUFDLElBQUk7QUFBQSxNQUNoQjtBQUFBLElBQ0Y7QUFDQSxVQUFNLGFBQWEsWUFBWTtBQUMvQixVQUFNLFdBQVcsS0FBS0M7QUFDdEIsUUFBSSxVQUFVO0FBQ2QsUUFBSSxDQUFDLFNBQVM7QUFDWixlQUFTLElBQUksR0FBRyxJQUFJLFlBQVksS0FBSztBQUNuQyxZQUFJLEtBQUssQ0FBQyxNQUFNLFNBQVMsQ0FBQyxHQUFHO0FBQzNCLG9CQUFVO0FBQ1Y7QUFBQSxRQUNGO0FBQUEsTUFDRjtBQUFBLElBQ0Y7QUFDQSxRQUFJLFNBQVM7QUFDWCxXQUFLWSxHQUFTLE1BQU0sWUFBWSxLQUFLeUIsSUFBZ0IsR0FBRyxNQUFNLEdBQUcsVUFBVTtBQUMzRSxlQUFTLElBQUksS0FBSyxTQUFTLEdBQUcsVUFBVSxDQUFDO0FBQUEsSUFDM0M7QUFDQSxXQUFPO0FBQUEsRUFDVDtBQUNGOyIsCiAgIm5hbWVzIjogWyJfX3BhcmFtc0FycmF5IiwgIl9fdmlld3NDYXBhY2l0eSIsICJfX3ZpZXdzRjMyIiwgIl9fdXBsb2FkZWRWaWV3c0YzMiIsICJfX3JlY29yZHNEaXJ0eSIsICJfX2dyb3Vwc0RpcnR5IiwgIl9fZHJhd0dyb3Vwc0RpcnR5IiwgIl9fYXJnc0RpcnR5IiwgIl9fY2h1bmtzRGlydHkiLCAiX19ncm91cFZlcnRleFJhbmdlcyIsICJfX3ZpZXdzIiwgIl9fdmlld0luZGV4T2ZDYW1lcmEiLCAiX19pbnB1dHNEaXJ0eSIsICJfX2xhc3RQb3NpdGlvblVwZGF0ZVZlcnNpb24iLCAiX19sYXN0RW5jb2RlZFJlZ2lzdHJ5VmVyc2lvbiIsICJfX2RldmljZSIsICJfX3JlZ2lzdHJ5IiwgIl9fZGVmb3JtZXIiLCAiX19wYXNzZXMiLCAiX19wYXJhbXNCdWZmZXIiLCAiX19jcmVhdGVUYWJsZXMiLCAiX19nZXRPckNyZWF0ZVZpZXciLCAiX192aXNpYmxlSWRzQnVmZmVyIiwgIl9fd3JpdGVHcm91cCIsICJfX2FyZ3NVMzIiLCAiX19kcmF3R3JvdXBzVTMyIiwgIl9fYXJnc0J1ZmZlciIsICJfX3VwZGF0ZVZpZXdzIiwgIl9fcmVmcmVzaENoYW5nZWRCb3VuZHMiLCAiX19jdWxsQmluZEdyb3VwU3RvcmFnZUJ1ZmZlciIsICJfX3VwbG9hZERpcnR5IiwgIl9fcmVjb3Jkc0J1ZmZlciIsICJfX3JlY29yZHNVMzIiLCAiX19ncm91cHNCdWZmZXIiLCAiX19ncm91cHNVMzIiLCAiX19jaHVua3NCdWZmZXIiLCAiX19jaHVua3NVMzIiLCAiX19kcmF3R3JvdXBzQnVmZmVyIiwgIl9fY3VsbEJpbmRHcm91cEJvdW5kc0J1ZmZlciIsICJfX2NyZWF0ZUJpbmRHcm91cCIsICJfX3ZpZXdzQnVmZmVyIiwgIl9fc2NyYXRjaElkc0J1ZmZlciIsICJfX2NodW5rQ291bnRzQnVmZmVyIiwgIl9fY2h1bmtPZmZzZXRzQnVmZmVyIiwgIl9fdmlzaWJsZUNvdW50c0J1ZmZlciIsICJfX2dldEdyb3duQ2FwYWNpdGllcyIsICJfX2Rlc3Ryb3lUYWJsZXMiLCAiX19yZWNvcmRzQXJyYXlCdWZmZXIiLCAiX19yZWNvcmRzRjMyIiwgIl9fcmVzZXRCaW5kR3JvdXBzIl0KfQo=
