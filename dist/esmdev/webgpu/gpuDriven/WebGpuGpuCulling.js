// src/webgpu/gpuDriven/WebGpuGpuCulling.ts
import { CameraComponent } from "../../foundation/components/Camera/CameraComponent.js";
import { SceneGraphComponent } from "../../foundation/components/SceneGraph/SceneGraphComponent.js";
import { Component } from "../../foundation/core/Component.js";
import { Mesh } from "../../foundation/geometry/Mesh.js";
import { DirtyRange } from "../resources/DirtyRange.js";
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
    this.cK = new Uint32Array(ParamsByteSize / 4);
    this.sJ = 0;
    this.WJ = new Float32Array(0);
    this.XJ = new Float32Array(0);
    this.NJ = new DirtyRange();
    this.zJ = new DirtyRange();
    this.AJ = new DirtyRange();
    this.SJ = new DirtyRange();
    this.BJ = new DirtyRange();
    /**
     * The live group of each group slot, with the vertex buffer range of its visible instances and the source of its
     * records. `positionUpdateCount` is the mesh's `primitivePositionUpdateCount` the local AABB was written for.
     */
    this.tJ = [];
    this.TJ = [];
    this.YJ = /* @__PURE__ */ new Map();
    this.CJ = true;
    /** `Mesh._primitivePositionUpdateVersion` when the records were last revalidated. */
    this.ZJ = -1;
    this._J = -1;
    this.nI = device;
    this.nJ = new GpuCullingRegistry(InitialCapacities);
    this.oJ = new WebGpuVertexDeformer(device);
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
    this.EJ = {
      cull: createStage("cullChunks", cullChunksWgsl, "cullChunks", [r, u, r, r, r, r, w, w, r]),
      prefix: createStage("prefixGroups", prefixGroupsWgsl, "prefixGroups", [u, r, r, w, w]),
      scatter: createStage("scatter", scatterWgsl, "scatter", [u, r, r, r, r, r, w]),
      finalize: createStage("finalize", finalizeWgsl, "finalize", [u, r, r, w])
    };
    this.pJ = device.createBuffer({
      label: "GpuCulling.params",
      size: ParamsByteSize,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
    });
    this.$J(InitialCapacities);
  }
  /** The bookkeeping of the allocations (exposed for tests and statistics). */
  get registry() {
    return this.nJ;
  }
  /** The vertex deformation of the deformed meshes (exposed for tests and statistics). */
  get deformer() {
    return this.oJ;
  }
  /** The deformed vertices, bound at group 0, binding 4 of the draws (see processGeometry). */
  get deformedVerticesBuffer() {
    return this.oJ.deformedVerticesBuffer;
  }
  /** Starts a render bundle recording. See GpuCullingRegistry.beginRecording. */
  beginRecording() {
    this.nJ.beginRecording();
  }
  /** Whether a render bundle recording is in progress. */
  get isRecording() {
    return this.nJ.isRecording;
  }
  /** Finishes a render bundle recording. See GpuCullingRegistry.finishRecording. */
  finishRecording(bundleKey) {
    this.nJ.finishRecording(bundleKey);
  }
  /** Drops the render bundle recording in progress. See GpuCullingRegistry.abortRecording. */
  abortRecording() {
    this.nJ.abortRecording();
  }
  /** Retires the allocations of all the cached render bundles (the bundle cache is cleared). */
  retireAllBundles() {
    this.nJ.retireAllBundles();
  }
  /**
   * Marks the inputs of the culling (the GPU instance data: transforms, visibility, cameras) as changed, so the
   * next `encode` dispatches the culling.
   */
  markInputsDirty() {
    this.CJ = true;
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
    const registry = this.nJ;
    if (!registry.isRecording) {
      return void 0;
    }
    const entityInfo = mesh._variationEntityInfo;
    const instanceCount = mesh.meshEntitiesInner.length;
    if (entityInfo === void 0 || entityInfo.length !== instanceCount * 4 || instanceCount === 0) {
      return void 0;
    }
    const viewIndex = this.dK(engine, cameraSID);
    if (viewIndex < 0) {
      return void 0;
    }
    const group = registry.getOrAllocateGroup(mesh, viewIndex, instanceCount);
    if (group === void 0) {
      return void 0;
    }
    let groupEntry = this.tJ[group.index];
    if (groupEntry === void 0 || groupEntry.group !== group) {
      const needsDeformation = mesh._needsComputeDeformation;
      const deform = needsDeformation ? this.oJ.acquire(engine, mesh, entityInfo) : void 0;
      groupEntry = {
        group,
        range: {
          buffer: this.GJ,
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
      this.tJ[group.index] = groupEntry;
      this.aK(engine, mesh, group, entityInfo, deform);
    }
    if (groupEntry.isDeformFailed) {
      return void 0;
    }
    let deformedVertexOffset;
    if (groupEntry.deform !== void 0) {
      deformedVertexOffset = this.oJ.getPrimitiveOffset(groupEntry.deform, primitive);
      if (deformedVertexOffset === void 0) {
        return void 0;
      }
    }
    const slot = registry.allocateDraw();
    if (slot < 0) {
      return void 0;
    }
    const args = this.RJ;
    const argsBase = slot * ArgsWordSize;
    args[argsBase] = elementCount;
    args[argsBase + 1] = 0;
    args[argsBase + 2] = 0;
    args[argsBase + 3] = 0;
    args[argsBase + 4] = 0;
    this.SJ.add(slot, slot + 1);
    this.MJ[slot] = group.index;
    this.AJ.add(slot, slot + 1);
    return {
      instanceVertexBuffer: groupEntry.range,
      indirectBuffer: this.vJ,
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
    const registry = this.nJ;
    const groupCount = registry.groupHighWater;
    const drawCount = registry.drawHighWater;
    if (storageBuffer == null || groupCount === 0) {
      return void 0;
    }
    const viewsChanged = this.eK();
    const positionUpdateVersion = Mesh._primitivePositionUpdateVersion;
    if (positionUpdateVersion !== this.ZJ) {
      this.ZJ = positionUpdateVersion;
      this.fK();
    }
    const deformer = this.oJ;
    deformer.refresh();
    const needsDeformation = deformer.hasEntries && (this.CJ || deformer.isChanged || this.uJ !== storageBuffer);
    if (!this.CJ && !needsDeformation && this.NJ.isEmpty && !viewsChanged && registry.version === this._J && this.uJ === storageBuffer) {
      return void 0;
    }
    this.CJ = false;
    this._J = registry.version;
    const device = this.nI;
    this.DJ(this.FJ, this.QJ, this.NJ, RecordWordSize);
    this.DJ(this.rJ, this.LJ, this.zJ, GroupByteSize / 4);
    this.DJ(this.wJ, this.yJ, this.BJ, ChunkByteSize / 4);
    this.DJ(this.IJ, this.MJ, this.AJ, 1);
    this.DJ(this.vJ, this.RJ, this.SJ, ArgsWordSize);
    const chunkCount = registry.chunkHighWater;
    const chunksPerRow = Math.max(1, Math.min(chunkCount, MaxWorkgroupsPerDimension));
    const params = this.cK;
    params[0] = groupCount;
    params[1] = drawCount;
    params[2] = chunkCount;
    params[3] = chunksPerRow;
    device.queue.writeBuffer(this.pJ, 0, params);
    const passes = this.EJ;
    if (passes.cull.bindGroup == null || this.uJ !== storageBuffer || this.UJ !== deformer.boundsBuffer) {
      passes.cull.bindGroup = this.OJ(passes.cull, [
        storageBuffer,
        this.pJ,
        this.FJ,
        this.rJ,
        this.qJ,
        this.wJ,
        this.KJ,
        this.xJ,
        deformer.boundsBuffer
      ]);
      this.uJ = storageBuffer;
      this.UJ = deformer.boundsBuffer;
    }
    (_b = (_a = passes.prefix).bindGroup) != null ? _b : _a.bindGroup = this.OJ(passes.prefix, [
      this.pJ,
      this.rJ,
      this.xJ,
      this.JJ,
      this.HJ
    ]);
    (_d = (_c = passes.scatter).bindGroup) != null ? _d : _c.bindGroup = this.OJ(passes.scatter, [
      this.pJ,
      this.rJ,
      this.wJ,
      this.xJ,
      this.JJ,
      this.KJ,
      this.GJ
    ]);
    (_f = (_e = passes.finalize).bindGroup) != null ? _f : _e.bindGroup = this.OJ(passes.finalize, [
      this.pJ,
      this.HJ,
      this.IJ,
      this.vJ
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
  OJ(stage, buffers) {
    return this.nI.createBindGroup({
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
    const registry = this.nJ;
    const released = registry.releaseRetired();
    if (released !== void 0) {
      const groups = this.LJ;
      for (const group of released.groups) {
        groups[group.index * 4 + 1] = 0;
        this.zJ.add(group.index, group.index + 1);
        const chunks = this.yJ;
        for (let k = 0; k < group.chunkCount; k++) {
          chunks[(group.chunkBase + k) * 2] = InvalidGroup;
          chunks[(group.chunkBase + k) * 2 + 1] = 0;
        }
        this.BJ.add(group.chunkBase, group.chunkBase + group.chunkCount);
        const groupEntry = this.tJ[group.index];
        if ((groupEntry == null ? void 0 : groupEntry.group) === group) {
          if (groupEntry.deform !== void 0) {
            this.oJ.release(groupEntry.deform);
          }
          this.tJ[group.index] = void 0;
        }
      }
      const drawGroups = this.MJ;
      for (const draw of released.draws) {
        drawGroups[draw] = InvalidGroup;
        this.AJ.add(draw, draw + 1);
      }
    }
    const deformer = this.oJ;
    const cullingCapacities = this.gK();
    const deformCapacities = deformer.getGrownCapacities();
    if (cullingCapacities === void 0 && deformCapacities === void 0 && !deformer.isResetRequested) {
      return false;
    }
    const capacities = cullingCapacities != null ? cullingCapacities : { ...registry.capacities };
    this.bK();
    this.$J(capacities);
    registry.reset(capacities);
    deformer.reset(deformCapacities != null ? deformCapacities : { ...deformer.capacities });
    this.tJ.length = 0;
    this.CJ = true;
    return true;
  }
  /**
   * The capacities the culling tables must grow to after an allocation failed, or undefined when they did not
   * overflow or cannot grow (the device limits are reached).
   */
  gK() {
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
    this.bK();
    this.oJ.destroy();
    this.pJ.destroy();
    (_a = this.qJ) == null ? void 0 : _a.destroy();
    this.qJ = void 0;
  }
  $J(capacities) {
    const device = this.nI;
    const usage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;
    this.FJ = device.createBuffer({
      label: "GpuCulling.records",
      size: capacities.instances * RecordByteSize,
      usage
    });
    this.rJ = device.createBuffer({
      label: "GpuCulling.groups",
      size: capacities.groups * GroupByteSize,
      usage
    });
    this.HJ = device.createBuffer({
      label: "GpuCulling.visibleCounts",
      size: capacities.groups * 4,
      usage: GPUBufferUsage.STORAGE
    });
    this.IJ = device.createBuffer({
      label: "GpuCulling.drawGroups",
      size: capacities.draws * 4,
      usage
    });
    this.GJ = device.createBuffer({
      label: "GpuCulling.visibleIds",
      size: capacities.instances * InstanceByteSize,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.STORAGE
    });
    this.wJ = device.createBuffer({
      label: "GpuCulling.chunks",
      size: capacities.chunks * ChunkByteSize,
      usage
    });
    this.xJ = device.createBuffer({
      label: "GpuCulling.chunkCounts",
      size: capacities.chunks * 4,
      usage: GPUBufferUsage.STORAGE
    });
    this.JJ = device.createBuffer({
      label: "GpuCulling.chunkOffsets",
      size: capacities.chunks * 4,
      usage: GPUBufferUsage.STORAGE
    });
    this.KJ = device.createBuffer({
      label: "GpuCulling.scratchIds",
      size: capacities.instances * InstanceByteSize,
      usage: GPUBufferUsage.STORAGE
    });
    this.vJ = device.createBuffer({
      label: "GpuCulling.args",
      size: capacities.draws * GpuCullingArgsByteSize,
      // COPY_SRC lets tests and tools read back the culled instance counts.
      usage: GPUBufferUsage.INDIRECT | GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC
    });
    this.PJ = new ArrayBuffer(capacities.instances * RecordByteSize);
    this.QJ = new Uint32Array(this.PJ);
    this.VJ = new Float32Array(this.PJ);
    this.LJ = new Uint32Array(capacities.groups * 4);
    this.MJ = new Uint32Array(capacities.draws).fill(InvalidGroup);
    this.RJ = new Uint32Array(capacities.draws * ArgsWordSize);
    this.yJ = new Uint32Array(capacities.chunks * 2);
    for (let i = 0; i < capacities.chunks; i++) {
      this.yJ[i * 2] = InvalidGroup;
    }
    this.NJ.clear();
    this.zJ.clear();
    this.zJ.add(0, capacities.groups);
    this.AJ.clear();
    this.AJ.add(0, capacities.draws);
    this.SJ.clear();
    this.BJ.clear();
    this.BJ.add(0, capacities.chunks);
    this.hK();
  }
  hK() {
    const passes = this.EJ;
    passes.cull.bindGroup = void 0;
    passes.prefix.bindGroup = void 0;
    passes.scatter.bindGroup = void 0;
    passes.finalize.bindGroup = void 0;
    this.uJ = void 0;
  }
  bK() {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
    (_a = this.FJ) == null ? void 0 : _a.destroy();
    (_b = this.rJ) == null ? void 0 : _b.destroy();
    (_c = this.HJ) == null ? void 0 : _c.destroy();
    (_d = this.IJ) == null ? void 0 : _d.destroy();
    (_e = this.GJ) == null ? void 0 : _e.destroy();
    (_f = this.vJ) == null ? void 0 : _f.destroy();
    (_g = this.wJ) == null ? void 0 : _g.destroy();
    (_h = this.xJ) == null ? void 0 : _h.destroy();
    (_i = this.JJ) == null ? void 0 : _i.destroy();
    (_j = this.KJ) == null ? void 0 : _j.destroy();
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
   * Rewrites the records of the groups whose mesh vertex positions were updated after the records were written
   * (the local AABB changed while the render bundles stayed valid).
   */
  fK() {
    const entries = this.tJ;
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (entry === void 0 || entry.mesh.primitivePositionUpdateCount === entry.positionUpdateCount) {
        continue;
      }
      entry.positionUpdateCount = entry.mesh.primitivePositionUpdateCount;
      this.aK(entry.engine, entry.mesh, entry.group, entry.entityInfo, entry.deform);
    }
  }
  /**
   * Writes the group table entry and the per-instance records of a group.
   * The records of a deformed group point to the deformed vertices (instance ids w) and bounding box of each instance.
   */
  aK(engine, mesh, group, entityInfo, deform) {
    var _a, _b, _c, _d, _e;
    const groups = this.LJ;
    const g = group.index * 4;
    groups[g] = group.rangeBase;
    groups[g + 1] = group.instanceCount;
    groups[g + 2] = group.viewIndex;
    groups[g + 3] = group.chunkBase;
    this.zJ.add(group.index, group.index + 1);
    const chunks = this.yJ;
    for (let k = 0; k < group.chunkCount; k++) {
      chunks[(group.chunkBase + k) * 2] = group.index;
      chunks[(group.chunkBase + k) * 2 + 1] = k * GpuCullingChunkSize;
    }
    this.BJ.add(group.chunkBase, group.chunkBase + group.chunkCount);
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
    const u32 = this.QJ;
    const f32 = this.VJ;
    const entities = mesh.meshEntitiesInner;
    const deformer = this.oJ;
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
    this.NJ.add(group.rangeBase, group.rangeBase + group.instanceCount);
  }
  dK(engine, cameraSID) {
    if (cameraSID < 0) {
      return -1;
    }
    const camera = engine.componentRepository.getComponent(CameraComponent, cameraSID);
    if (camera == null) {
      return -1;
    }
    let viewIndex = this.YJ.get(camera);
    if (viewIndex === void 0) {
      viewIndex = this.TJ.length;
      this.TJ.push({ camera });
      this.YJ.set(camera, viewIndex);
    }
    return viewIndex;
  }
  /**
   * Computes the frusta of the views from their cameras and uploads them when they changed.
   * @returns True when a view changed
   */
  eK() {
    var _a;
    const views = this.TJ;
    const viewCount = views.length;
    if (viewCount === 0) {
      return false;
    }
    let resized = false;
    if (this.qJ == null || this.sJ < viewCount) {
      (_a = this.qJ) == null ? void 0 : _a.destroy();
      this.sJ = Math.max(8, this.sJ * 2, viewCount);
      this.qJ = this.nI.createBuffer({
        label: "GpuCulling.views",
        size: this.sJ * ViewByteSize,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
      });
      this.WJ = new Float32Array(this.sJ * ViewWordSize);
      this.XJ = new Float32Array(this.sJ * ViewWordSize);
      this.EJ.cull.bindGroup = void 0;
      resized = true;
    }
    const data = this.WJ;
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
    const uploaded = this.XJ;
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
      this.nI.queue.writeBuffer(this.qJ, 0, data, 0, usedLength);
      uploaded.set(data.subarray(0, usedLength));
    }
    return changed;
  }
};
export {
  GpuCullingArgsByteSize,
  WebGpuGpuCulling
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdwdS9ncHVEcml2ZW4vV2ViR3B1R3B1Q3VsbGluZy50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHsgQ2FtZXJhQ29tcG9uZW50IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL0NhbWVyYS9DYW1lcmFDb21wb25lbnQnO1xuaW1wb3J0IHsgU2NlbmVHcmFwaENvbXBvbmVudCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9TY2VuZUdyYXBoL1NjZW5lR3JhcGhDb21wb25lbnQnO1xuaW1wb3J0IHsgQ29tcG9uZW50IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb3JlL0NvbXBvbmVudCc7XG5pbXBvcnQgeyBNZXNoIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9nZW9tZXRyeS9NZXNoJztcbmltcG9ydCB0eXBlIHsgUHJpbWl0aXZlIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9nZW9tZXRyeS9QcmltaXRpdmUnO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVHcHVUaW1lciB9IGZyb20gJy4uL2ZyYW1lL1dlYkdwdUdwdVRpbWVyJztcbmltcG9ydCB7IERpcnR5UmFuZ2UgfSBmcm9tICcuLi9yZXNvdXJjZXMvRGlydHlSYW5nZSc7XG5pbXBvcnQge1xuICB0eXBlIEdwdUN1bGxpbmdDYXBhY2l0aWVzLFxuICBHcHVDdWxsaW5nQ2h1bmtTaXplLFxuICB0eXBlIEdwdUN1bGxpbmdHcm91cCxcbiAgR3B1Q3VsbGluZ1JlZ2lzdHJ5LFxufSBmcm9tICcuL0dwdUN1bGxpbmdSZWdpc3RyeSc7XG5pbXBvcnQgdHlwZSB7IEdwdURlZm9ybUVudHJ5IH0gZnJvbSAnLi9HcHVEZWZvcm1SZWdpc3RyeSc7XG5pbXBvcnQgeyBjdWxsQ2h1bmtzV2dzbCwgZmluYWxpemVXZ3NsLCBwcmVmaXhHcm91cHNXZ3NsLCBzY2F0dGVyV2dzbCB9IGZyb20gJy4vV2ViR3B1R3B1Q3VsbGluZ1NoYWRlcnMnO1xuaW1wb3J0IHsgdHlwZSBHcHVEZWZvcm1Nb3JwaEJ1ZmZlcnMsIFdlYkdwdVZlcnRleERlZm9ybWVyIH0gZnJvbSAnLi9XZWJHcHVWZXJ0ZXhEZWZvcm1lcic7XG5cbmNvbnN0IFdvcmtncm91cFNpemUgPSA2NDtcbmNvbnN0IE1heFdvcmtncm91cHNQZXJEaW1lbnNpb24gPSA2NTUzNTtcbi8qKiBUaGUgYnl0ZSBzaXplIG9mIGEgQ3VsbFJlY29yZC4gKi9cbmNvbnN0IFJlY29yZEJ5dGVTaXplID0gNjQ7XG5jb25zdCBSZWNvcmRXb3JkU2l6ZSA9IFJlY29yZEJ5dGVTaXplIC8gNDtcbi8qKiBUaGUgYnl0ZSBzaXplIG9mIGEgQ3VsbEdyb3VwLiAqL1xuY29uc3QgR3JvdXBCeXRlU2l6ZSA9IDE2O1xuLyoqIFRoZSBieXRlIHNpemUgb2YgYSBDdWxsVmlldyAoMSBoZWFkZXIgKyA2IHBsYW5lcyArIDggY29ybmVycykuICovXG5jb25zdCBWaWV3V29yZFNpemUgPSAxNSAqIDQ7XG5jb25zdCBWaWV3Qnl0ZVNpemUgPSBWaWV3V29yZFNpemUgKiA0O1xuLyoqIFRoZSBieXRlIHNpemUgb2YgdGhlIGluZGlyZWN0IGFyZ3VtZW50cyBvZiBhIGRyYXcgKGRyYXdJbmRleGVkSW5kaXJlY3QgdXNlcyA1IHUzMiwgZHJhd0luZGlyZWN0IDQgdTMyKS4gKi9cbmV4cG9ydCBjb25zdCBHcHVDdWxsaW5nQXJnc0J5dGVTaXplID0gMjA7XG5jb25zdCBBcmdzV29yZFNpemUgPSBHcHVDdWxsaW5nQXJnc0J5dGVTaXplIC8gNDtcbi8qKiBUaGUgYnl0ZSBzaXplIG9mIGEgdmlzaWJsZSBpbnN0YW5jZSAodGhlIGluc3RhbmNlIHZhcmlhdGlvbiBkYXRhLCB1aW50MzJ4NCkuICovXG5jb25zdCBJbnN0YW5jZUJ5dGVTaXplID0gMTY7XG5jb25zdCBQYXJhbXNCeXRlU2l6ZSA9IDE2O1xuY29uc3QgSW52YWxpZEdyb3VwID0gMHhmZmZmZmZmZjtcbmNvbnN0IEZsYWdBbHdheXNWaXNpYmxlID0gMTtcbmNvbnN0IEZsYWdEZWZvcm1lZCA9IDI7XG5cbi8qKiBUaGUgYnl0ZSBzaXplIG9mIGEgY2h1bmsgdGFibGUgZW50cnkgKGdyb3VwIGluZGV4LCBmaXJzdCBpbnN0YW5jZSBpbiB0aGUgZ3JvdXApLiAqL1xuY29uc3QgQ2h1bmtCeXRlU2l6ZSA9IDg7XG5cbmNvbnN0IEluaXRpYWxDYXBhY2l0aWVzOiBHcHVDdWxsaW5nQ2FwYWNpdGllcyA9IHsgaW5zdGFuY2VzOiA4MTkyLCBncm91cHM6IDIwNDgsIGRyYXdzOiA0MDk2LCBjaHVua3M6IDQwOTYgfTtcblxuLyoqIEFuIGluZGlyZWN0IGRyYXcgcmVnaXN0ZXJlZCBmb3IgR1BVIGN1bGxpbmcuICovXG5leHBvcnQgaW50ZXJmYWNlIEdwdUN1bGxlZERyYXcge1xuICAvKiogVGhlIHJhbmdlIG9mIHRoZSB2aXNpYmxlIGluc3RhbmNlIGJ1ZmZlciB0byBiaW5kIGFzIHRoZSBpbnN0YW5jZSB2ZXJ0ZXggYnVmZmVyIChzbG90IDApLiAqL1xuICByZWFkb25seSBpbnN0YW5jZVZlcnRleEJ1ZmZlcjogeyBidWZmZXI6IEdQVUJ1ZmZlcjsgb2Zmc2V0OiBudW1iZXI7IHNpemU6IG51bWJlciB9O1xuICAvKiogVGhlIGluZGlyZWN0IGJ1ZmZlciBvZiB0aGUgZHJhdy4gKi9cbiAgcmVhZG9ubHkgaW5kaXJlY3RCdWZmZXI6IEdQVUJ1ZmZlcjtcbiAgLyoqIFRoZSBieXRlIG9mZnNldCBvZiB0aGUgZHJhdydzIGFyZ3VtZW50cyBpbiBgaW5kaXJlY3RCdWZmZXJgLiAqL1xuICByZWFkb25seSBpbmRpcmVjdE9mZnNldDogbnVtYmVyO1xuICAvKipcbiAgICogRm9yIGEgbWVzaCBkZWZvcm1lZCBieSB0aGUgY29tcHV0ZSBzaGFkZXIgKFdlYkdwdVZlcnRleERlZm9ybWVyKTogdGhlIGluZGV4IG9mIHRoZSBmaXJzdCBkZWZvcm1lZCB2ZXJ0ZXggb2YgdGhlXG4gICAqIHByaW1pdGl2ZSBhbW9uZyB0aGUgZGVmb3JtZWQgdmVydGljZXMgb2YgYW4gaW5zdGFuY2UgKGBVbmlmb3JtRHJhd1BhcmFtZXRlcnMuZGVmb3JtZWRWZXJ0ZXhPZmZzZXRgKS5cbiAgICovXG4gIHJlYWRvbmx5IGRlZm9ybWVkVmVydGV4T2Zmc2V0PzogbnVtYmVyO1xufVxuXG4vKiogQSBjb21wdXRlIHBpcGVsaW5lIG9mIHRoZSBjdWxsaW5nIGFuZCBpdHMgYmluZCBncm91cC4gKi9cbnR5cGUgQ29tcHV0ZVN0YWdlID0ge1xuICBsYXlvdXQ6IEdQVUJpbmRHcm91cExheW91dDtcbiAgcGlwZWxpbmU6IEdQVUNvbXB1dGVQaXBlbGluZTtcbiAgYmluZEdyb3VwPzogR1BVQmluZEdyb3VwO1xufTtcblxuLyoqIFRoZSB2aWV3IChjYW1lcmEpIGEgZ3JvdXAgaXMgY3VsbGVkIHdpdGguICovXG50eXBlIEN1bGxWaWV3ID0ge1xuICBjYW1lcmE6IENhbWVyYUNvbXBvbmVudDtcbn07XG5cbi8qKlxuICogR1BVLWRyaXZlbiBmcnVzdHVtIGN1bGxpbmcgb2YgdGhlIGluc3RhbmNlcyBmb3IgV2ViR1BVLCB3aXRoIGluZGlyZWN0IGRyYXdzIHJlY29yZGVkIGluIHJlbmRlciBidW5kbGVzLlxuICpcbiAqIFRoaXMgZm9sbG93cyB0aGUgXCJvYmplY3QgY3VsbGluZ1wiIHBhdHRlcm4gb2YgdGhlIHJlbmRlciBidW5kbGUgYmVzdCBwcmFjdGljZXMgKHRvamkuZGV2KTogdGhlIGJ1bmRsZXMgcmVjb3JkIG9uZVxuICogaW5kaXJlY3QgZHJhdyBwZXIgcHJpbWl0aXZlIHdpdGggZml4ZWQgYmluZGluZ3MsIGFuZCBvbmUgY29tcHV0ZSBwYXNzIHBlciBmcmFtZSBkZWNpZGVzIGhvdyBtYW55IGluc3RhbmNlcyBlYWNoXG4gKiBkcmF3IHJlbmRlcnMuIFRoZSBidW5kbGVzIHRoZXJlZm9yZSBkbyBub3QgY2hhbmdlIHdoZW4gdGhlIGNhbWVyYSBtb3ZlcyBvciB0aGUgdmlzaWJsZSBzZXQgY2hhbmdlcy5cbiAqXG4gKiAtIFdoaWxlIGEgYnVuZGxlIGlzIHJlY29yZGVkLCBgcmVnaXN0ZXJEcmF3YCBhbGxvY2F0ZXMgYSBjdWxsIGdyb3VwIHBlciBtZXNoIGFuZCB2aWV3LCB3cml0ZXMgdGhlIHBlci1pbnN0YW5jZVxuICogICByZWNvcmRzIChpbnN0YW5jZSBkYXRhLCBsb2NhbCBBQUJCIGFuZCB0aGUgc3RvcmFnZSBpbmRpY2VzIG9mIHRoZSB0cmFuc2Zvcm0pIGFuZCBhbiBpbmRpcmVjdCBkcmF3IHNsb3QuXG4gKiAgIFRoZSBkcmF3IGJpbmRzIHRoZSBncm91cCdzIHJhbmdlIG9mIHRoZSB2aXNpYmxlIGluc3RhbmNlIGJ1ZmZlciBhcyB0aGUgaW5zdGFuY2UgdmVydGV4IGJ1ZmZlciwgd2hpY2ggaGFzIHRoZVxuICogICBzYW1lIGxheW91dCBhcyB0aGUgbWVzaCdzIHZhcmlhdGlvbiBWQk8sIHNvIHRoZSB2ZXJ0ZXggc2hhZGVycyBkbyBub3QgY2hhbmdlLlxuICogLSBgZW5jb2RlYCAoZnJvbSBmbHVzaCkgdXBsb2FkcyB0aGUgY2hhbmdlZCB0YWJsZXMgYW5kIHRoZSB2aWV3IGZydXN0YSBhbmQgcmVjb3JkcyB0aGUgY29tcHV0ZSBwYXNzLCB3aGVuIGFueXRoaW5nXG4gKiAgIGNoYW5nZWQgc2luY2UgdGhlIGxhc3Qgb25lLiBUaGUgY29tbWFuZCBidWZmZXIgaXMgc3VibWl0dGVkIGJlZm9yZSB0aGUgZnJhbWUncyByZW5kZXIgY29tbWFuZHMuXG4gKiAtIGBhZnRlclN1Ym1pdGAgcmVsZWFzZXMgdGhlIGFsbG9jYXRpb25zIG9mIHRoZSBidW5kbGVzIHRoYXQgd2VyZSBkcm9wcGVkLCBhbmQgZ3Jvd3MgdGhlIGJ1ZmZlcnMgd2hlbiBhblxuICogICBhbGxvY2F0aW9uIGZhaWxlZCAodGhlIGZhaWxlZCBkcmF3cyB3ZXJlIGRyYXduIHdpdGhvdXQgY3VsbGluZykuIEdyb3dpbmcgcmVwbGFjZXMgdGhlIGJ1ZmZlcnMgYm91bmQgaW4gdGhlXG4gKiAgIGJ1bmRsZXMsIHNvIHRoZSBjYWxsZXIgbXVzdCBjbGVhciB0aGUgYnVuZGxlIGNhY2hlIHRoZW4uXG4gKi9cbmV4cG9ydCBjbGFzcyBXZWJHcHVHcHVDdWxsaW5nIHtcbiAgcHJpdmF0ZSBfX2RldmljZTogR1BVRGV2aWNlO1xuICBwcml2YXRlIF9fcmVnaXN0cnk6IEdwdUN1bGxpbmdSZWdpc3RyeTtcbiAgcHJpdmF0ZSBfX3Bhc3Nlczoge1xuICAgIGN1bGw6IENvbXB1dGVTdGFnZTtcbiAgICBwcmVmaXg6IENvbXB1dGVTdGFnZTtcbiAgICBzY2F0dGVyOiBDb21wdXRlU3RhZ2U7XG4gICAgZmluYWxpemU6IENvbXB1dGVTdGFnZTtcbiAgfTtcbiAgLyoqIFRoZSBzdG9yYWdlIGJ1ZmZlciBvZiB0aGUgR1BVIGluc3RhbmNlIGRhdGEgYm91bmQgaW4gdGhlIGN1bGwgYmluZCBncm91cC4gKi9cbiAgcHJpdmF0ZSBfX2N1bGxCaW5kR3JvdXBTdG9yYWdlQnVmZmVyPzogR1BVQnVmZmVyO1xuICAvKiogVGhlIGRlZm9ybWVkIGJvdW5kaW5nIGJveCBidWZmZXIgYm91bmQgaW4gdGhlIGN1bGwgYmluZCBncm91cC4gKi9cbiAgcHJpdmF0ZSBfX2N1bGxCaW5kR3JvdXBCb3VuZHNCdWZmZXI/OiBHUFVCdWZmZXI7XG4gIC8qKiBUaGUgdmVydGV4IGRlZm9ybWF0aW9uIChza2lubmluZywgYmxlbmQgc2hhcGVzKSBvZiB0aGUgZGVmb3JtZWQgbWVzaGVzIChDb25maWcuaXNDb21wdXRlU2tpbm5pbmdFbmFibGVkKS4gKi9cbiAgcHJpdmF0ZSBfX2RlZm9ybWVyOiBXZWJHcHVWZXJ0ZXhEZWZvcm1lcjtcblxuICBwcml2YXRlIF9fcGFyYW1zQnVmZmVyOiBHUFVCdWZmZXI7XG4gIHByaXZhdGUgX19wYXJhbXNBcnJheSA9IG5ldyBVaW50MzJBcnJheShQYXJhbXNCeXRlU2l6ZSAvIDQpO1xuICBwcml2YXRlIF9fcmVjb3Jkc0J1ZmZlciE6IEdQVUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX2dyb3Vwc0J1ZmZlciE6IEdQVUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX3Zpc2libGVJZHNCdWZmZXIhOiBHUFVCdWZmZXI7XG4gIHByaXZhdGUgX192aXNpYmxlQ291bnRzQnVmZmVyITogR1BVQnVmZmVyO1xuICBwcml2YXRlIF9fZHJhd0dyb3Vwc0J1ZmZlciE6IEdQVUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX2FyZ3NCdWZmZXIhOiBHUFVCdWZmZXI7XG4gIHByaXZhdGUgX19jaHVua3NCdWZmZXIhOiBHUFVCdWZmZXI7XG4gIHByaXZhdGUgX19jaHVua0NvdW50c0J1ZmZlciE6IEdQVUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX2NodW5rT2Zmc2V0c0J1ZmZlciE6IEdQVUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX3NjcmF0Y2hJZHNCdWZmZXIhOiBHUFVCdWZmZXI7XG4gIHByaXZhdGUgX192aWV3c0J1ZmZlcj86IEdQVUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX3ZpZXdzQ2FwYWNpdHkgPSAwO1xuXG4gIHByaXZhdGUgX19yZWNvcmRzQXJyYXlCdWZmZXIhOiBBcnJheUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX3JlY29yZHNVMzIhOiBVaW50MzJBcnJheTtcbiAgcHJpdmF0ZSBfX3JlY29yZHNGMzIhOiBGbG9hdDMyQXJyYXk7XG4gIHByaXZhdGUgX19ncm91cHNVMzIhOiBVaW50MzJBcnJheTtcbiAgcHJpdmF0ZSBfX2RyYXdHcm91cHNVMzIhOiBVaW50MzJBcnJheTtcbiAgcHJpdmF0ZSBfX2FyZ3NVMzIhOiBVaW50MzJBcnJheTtcbiAgcHJpdmF0ZSBfX2NodW5rc1UzMiE6IFVpbnQzMkFycmF5O1xuICBwcml2YXRlIF9fdmlld3NGMzIgPSBuZXcgRmxvYXQzMkFycmF5KDApO1xuICBwcml2YXRlIF9fdXBsb2FkZWRWaWV3c0YzMiA9IG5ldyBGbG9hdDMyQXJyYXkoMCk7XG5cbiAgcHJpdmF0ZSBfX3JlY29yZHNEaXJ0eSA9IG5ldyBEaXJ0eVJhbmdlKCk7XG4gIHByaXZhdGUgX19ncm91cHNEaXJ0eSA9IG5ldyBEaXJ0eVJhbmdlKCk7XG4gIHByaXZhdGUgX19kcmF3R3JvdXBzRGlydHkgPSBuZXcgRGlydHlSYW5nZSgpO1xuICBwcml2YXRlIF9fYXJnc0RpcnR5ID0gbmV3IERpcnR5UmFuZ2UoKTtcbiAgcHJpdmF0ZSBfX2NodW5rc0RpcnR5ID0gbmV3IERpcnR5UmFuZ2UoKTtcblxuICAvKipcbiAgICogVGhlIGxpdmUgZ3JvdXAgb2YgZWFjaCBncm91cCBzbG90LCB3aXRoIHRoZSB2ZXJ0ZXggYnVmZmVyIHJhbmdlIG9mIGl0cyB2aXNpYmxlIGluc3RhbmNlcyBhbmQgdGhlIHNvdXJjZSBvZiBpdHNcbiAgICogcmVjb3Jkcy4gYHBvc2l0aW9uVXBkYXRlQ291bnRgIGlzIHRoZSBtZXNoJ3MgYHByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlQ291bnRgIHRoZSBsb2NhbCBBQUJCIHdhcyB3cml0dGVuIGZvci5cbiAgICovXG4gIHByaXZhdGUgX19ncm91cFZlcnRleFJhbmdlczogKFxuICAgIHwge1xuICAgICAgICBncm91cDogR3B1Q3VsbGluZ0dyb3VwO1xuICAgICAgICByYW5nZTogR3B1Q3VsbGVkRHJhd1snaW5zdGFuY2VWZXJ0ZXhCdWZmZXInXTtcbiAgICAgICAgZW5naW5lOiBFbmdpbmU7XG4gICAgICAgIG1lc2g6IE1lc2g7XG4gICAgICAgIGVudGl0eUluZm86IFVpbnQzMkFycmF5O1xuICAgICAgICBwb3NpdGlvblVwZGF0ZUNvdW50OiBudW1iZXI7XG4gICAgICAgIC8qKiBUaGUgZGVmb3JtYXRpb24gb2YgdGhlIGluc3RhbmNlcywgZm9yIGEgZGVmb3JtZWQgbWVzaC4gKi9cbiAgICAgICAgZGVmb3JtOiBHcHVEZWZvcm1FbnRyeSB8IHVuZGVmaW5lZDtcbiAgICAgICAgLyoqIFdoZXRoZXIgdGhlIG1lc2ggbmVlZHMgYSBkZWZvcm1hdGlvbiB0aGF0IGNvdWxkIG5vdCBiZSBhbGxvY2F0ZWQgKGl0cyBkcmF3cyBhcmUgbm90IGN1bGxlZCkuICovXG4gICAgICAgIGlzRGVmb3JtRmFpbGVkOiBib29sZWFuO1xuICAgICAgfVxuICAgIHwgdW5kZWZpbmVkXG4gIClbXSA9IFtdO1xuICBwcml2YXRlIF9fdmlld3M6IEN1bGxWaWV3W10gPSBbXTtcbiAgcHJpdmF0ZSBfX3ZpZXdJbmRleE9mQ2FtZXJhID0gbmV3IE1hcDxDYW1lcmFDb21wb25lbnQsIG51bWJlcj4oKTtcblxuICBwcml2YXRlIF9faW5wdXRzRGlydHkgPSB0cnVlO1xuICAvKiogYE1lc2guX3ByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlVmVyc2lvbmAgd2hlbiB0aGUgcmVjb3JkcyB3ZXJlIGxhc3QgcmV2YWxpZGF0ZWQuICovXG4gIHByaXZhdGUgX19sYXN0UG9zaXRpb25VcGRhdGVWZXJzaW9uID0gLTE7XG4gIHByaXZhdGUgX19sYXN0RW5jb2RlZFJlZ2lzdHJ5VmVyc2lvbiA9IC0xO1xuXG4gIGNvbnN0cnVjdG9yKGRldmljZTogR1BVRGV2aWNlKSB7XG4gICAgdGhpcy5fX2RldmljZSA9IGRldmljZTtcbiAgICB0aGlzLl9fcmVnaXN0cnkgPSBuZXcgR3B1Q3VsbGluZ1JlZ2lzdHJ5KEluaXRpYWxDYXBhY2l0aWVzKTtcbiAgICAvLyBDcmVhdGVkIHVwIGZyb250LCBzbyB0aGF0IHRoZSBkZWZvcm1lZCB2ZXJ0ZXggYnVmZmVyIGV4aXN0cyBiZWZvcmUgdGhlIGZpcnN0IGRyYXcgYmluZHMgZ3JvdXAgMC5cbiAgICB0aGlzLl9fZGVmb3JtZXIgPSBuZXcgV2ViR3B1VmVydGV4RGVmb3JtZXIoZGV2aWNlKTtcbiAgICBjb25zdCBjcmVhdGVTdGFnZSA9IChsYWJlbDogc3RyaW5nLCBjb2RlOiBzdHJpbmcsIGVudHJ5UG9pbnQ6IHN0cmluZywgdHlwZXM6IEdQVUJ1ZmZlckJpbmRpbmdUeXBlW10pID0+IHtcbiAgICAgIGNvbnN0IGxheW91dCA9IGRldmljZS5jcmVhdGVCaW5kR3JvdXBMYXlvdXQoe1xuICAgICAgICBsYWJlbDogYEdwdUN1bGxpbmcuJHtsYWJlbH1gLFxuICAgICAgICBlbnRyaWVzOiB0eXBlcy5tYXAoKHR5cGUsIGJpbmRpbmcpID0+ICh7IGJpbmRpbmcsIHZpc2liaWxpdHk6IEdQVVNoYWRlclN0YWdlLkNPTVBVVEUsIGJ1ZmZlcjogeyB0eXBlIH0gfSkpLFxuICAgICAgfSk7XG4gICAgICBjb25zdCBwaXBlbGluZSA9IGRldmljZS5jcmVhdGVDb21wdXRlUGlwZWxpbmUoe1xuICAgICAgICBsYWJlbDogYEdwdUN1bGxpbmcuJHtsYWJlbH1gLFxuICAgICAgICBsYXlvdXQ6IGRldmljZS5jcmVhdGVQaXBlbGluZUxheW91dCh7IGJpbmRHcm91cExheW91dHM6IFtsYXlvdXRdIH0pLFxuICAgICAgICBjb21wdXRlOiB7IG1vZHVsZTogZGV2aWNlLmNyZWF0ZVNoYWRlck1vZHVsZSh7IGxhYmVsOiBgR3B1Q3VsbGluZy4ke2xhYmVsfWAsIGNvZGUgfSksIGVudHJ5UG9pbnQgfSxcbiAgICAgIH0pO1xuICAgICAgcmV0dXJuIHsgbGF5b3V0LCBwaXBlbGluZSB9IGFzIENvbXB1dGVTdGFnZTtcbiAgICB9O1xuICAgIGNvbnN0IHIgPSAncmVhZC1vbmx5LXN0b3JhZ2UnO1xuICAgIGNvbnN0IHcgPSAnc3RvcmFnZSc7XG4gICAgY29uc3QgdSA9ICd1bmlmb3JtJztcbiAgICB0aGlzLl9fcGFzc2VzID0ge1xuICAgICAgY3VsbDogY3JlYXRlU3RhZ2UoJ2N1bGxDaHVua3MnLCBjdWxsQ2h1bmtzV2dzbCwgJ2N1bGxDaHVua3MnLCBbciwgdSwgciwgciwgciwgciwgdywgdywgcl0pLFxuICAgICAgcHJlZml4OiBjcmVhdGVTdGFnZSgncHJlZml4R3JvdXBzJywgcHJlZml4R3JvdXBzV2dzbCwgJ3ByZWZpeEdyb3VwcycsIFt1LCByLCByLCB3LCB3XSksXG4gICAgICBzY2F0dGVyOiBjcmVhdGVTdGFnZSgnc2NhdHRlcicsIHNjYXR0ZXJXZ3NsLCAnc2NhdHRlcicsIFt1LCByLCByLCByLCByLCByLCB3XSksXG4gICAgICBmaW5hbGl6ZTogY3JlYXRlU3RhZ2UoJ2ZpbmFsaXplJywgZmluYWxpemVXZ3NsLCAnZmluYWxpemUnLCBbdSwgciwgciwgd10pLFxuICAgIH07XG4gICAgdGhpcy5fX3BhcmFtc0J1ZmZlciA9IGRldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgbGFiZWw6ICdHcHVDdWxsaW5nLnBhcmFtcycsXG4gICAgICBzaXplOiBQYXJhbXNCeXRlU2l6ZSxcbiAgICAgIHVzYWdlOiBHUFVCdWZmZXJVc2FnZS5VTklGT1JNIHwgR1BVQnVmZmVyVXNhZ2UuQ09QWV9EU1QsXG4gICAgfSk7XG4gICAgdGhpcy5fX2NyZWF0ZVRhYmxlcyhJbml0aWFsQ2FwYWNpdGllcyk7XG4gIH1cblxuICAvKiogVGhlIGJvb2trZWVwaW5nIG9mIHRoZSBhbGxvY2F0aW9ucyAoZXhwb3NlZCBmb3IgdGVzdHMgYW5kIHN0YXRpc3RpY3MpLiAqL1xuICBnZXQgcmVnaXN0cnkoKTogR3B1Q3VsbGluZ1JlZ2lzdHJ5IHtcbiAgICByZXR1cm4gdGhpcy5fX3JlZ2lzdHJ5O1xuICB9XG5cbiAgLyoqIFRoZSB2ZXJ0ZXggZGVmb3JtYXRpb24gb2YgdGhlIGRlZm9ybWVkIG1lc2hlcyAoZXhwb3NlZCBmb3IgdGVzdHMgYW5kIHN0YXRpc3RpY3MpLiAqL1xuICBnZXQgZGVmb3JtZXIoKTogV2ViR3B1VmVydGV4RGVmb3JtZXIge1xuICAgIHJldHVybiB0aGlzLl9fZGVmb3JtZXI7XG4gIH1cblxuICAvKiogVGhlIGRlZm9ybWVkIHZlcnRpY2VzLCBib3VuZCBhdCBncm91cCAwLCBiaW5kaW5nIDQgb2YgdGhlIGRyYXdzIChzZWUgcHJvY2Vzc0dlb21ldHJ5KS4gKi9cbiAgZ2V0IGRlZm9ybWVkVmVydGljZXNCdWZmZXIoKTogR1BVQnVmZmVyIHtcbiAgICByZXR1cm4gdGhpcy5fX2RlZm9ybWVyLmRlZm9ybWVkVmVydGljZXNCdWZmZXI7XG4gIH1cblxuICAvKiogU3RhcnRzIGEgcmVuZGVyIGJ1bmRsZSByZWNvcmRpbmcuIFNlZSBHcHVDdWxsaW5nUmVnaXN0cnkuYmVnaW5SZWNvcmRpbmcuICovXG4gIGJlZ2luUmVjb3JkaW5nKCkge1xuICAgIHRoaXMuX19yZWdpc3RyeS5iZWdpblJlY29yZGluZygpO1xuICB9XG5cbiAgLyoqIFdoZXRoZXIgYSByZW5kZXIgYnVuZGxlIHJlY29yZGluZyBpcyBpbiBwcm9ncmVzcy4gKi9cbiAgZ2V0IGlzUmVjb3JkaW5nKCkge1xuICAgIHJldHVybiB0aGlzLl9fcmVnaXN0cnkuaXNSZWNvcmRpbmc7XG4gIH1cblxuICAvKiogRmluaXNoZXMgYSByZW5kZXIgYnVuZGxlIHJlY29yZGluZy4gU2VlIEdwdUN1bGxpbmdSZWdpc3RyeS5maW5pc2hSZWNvcmRpbmcuICovXG4gIGZpbmlzaFJlY29yZGluZyhidW5kbGVLZXk6IHN0cmluZyB8IHVuZGVmaW5lZCkge1xuICAgIHRoaXMuX19yZWdpc3RyeS5maW5pc2hSZWNvcmRpbmcoYnVuZGxlS2V5KTtcbiAgfVxuXG4gIC8qKiBEcm9wcyB0aGUgcmVuZGVyIGJ1bmRsZSByZWNvcmRpbmcgaW4gcHJvZ3Jlc3MuIFNlZSBHcHVDdWxsaW5nUmVnaXN0cnkuYWJvcnRSZWNvcmRpbmcuICovXG4gIGFib3J0UmVjb3JkaW5nKCkge1xuICAgIHRoaXMuX19yZWdpc3RyeS5hYm9ydFJlY29yZGluZygpO1xuICB9XG5cbiAgLyoqIFJldGlyZXMgdGhlIGFsbG9jYXRpb25zIG9mIGFsbCB0aGUgY2FjaGVkIHJlbmRlciBidW5kbGVzICh0aGUgYnVuZGxlIGNhY2hlIGlzIGNsZWFyZWQpLiAqL1xuICByZXRpcmVBbGxCdW5kbGVzKCkge1xuICAgIHRoaXMuX19yZWdpc3RyeS5yZXRpcmVBbGxCdW5kbGVzKCk7XG4gIH1cblxuICAvKipcbiAgICogTWFya3MgdGhlIGlucHV0cyBvZiB0aGUgY3VsbGluZyAodGhlIEdQVSBpbnN0YW5jZSBkYXRhOiB0cmFuc2Zvcm1zLCB2aXNpYmlsaXR5LCBjYW1lcmFzKSBhcyBjaGFuZ2VkLCBzbyB0aGVcbiAgICogbmV4dCBgZW5jb2RlYCBkaXNwYXRjaGVzIHRoZSBjdWxsaW5nLlxuICAgKi9cbiAgbWFya0lucHV0c0RpcnR5KCkge1xuICAgIHRoaXMuX19pbnB1dHNEaXJ0eSA9IHRydWU7XG4gIH1cblxuICAvKipcbiAgICogUmVnaXN0ZXJzIGFuIGluZGlyZWN0IGRyYXcgb2YgYSBwcmltaXRpdmUgb2YgYG1lc2hgIGluIHRoZSByZW5kZXIgYnVuZGxlIGJlaW5nIHJlY29yZGVkLlxuICAgKlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZVxuICAgKiBAcGFyYW0gbWVzaCAtIFRoZSBtZXNoIGRyYXduIChpdHMgaW5zdGFuY2VzIGFyZSBjdWxsZWQpXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIGRyYXduXG4gICAqIEBwYXJhbSBjYW1lcmFTSUQgLSBUaGUgY2FtZXJhIHRoZSBkcmF3IHJlbmRlcnMgd2l0aDsgaXRzIGZydXN0dW0gaXMgdXNlZCBmb3IgdGhlIGN1bGxpbmdcbiAgICogQHBhcmFtIGVsZW1lbnRDb3VudCAtIFRoZSBpbmRleCBjb3VudCAoaW5kZXhlZCBkcmF3KSBvciB0aGUgdmVydGV4IGNvdW50IG9mIHRoZSBwcmltaXRpdmVcbiAgICogQHJldHVybnMgVGhlIGRyYXcsIG9yIHVuZGVmaW5lZCB3aGVuIHRoZSBkcmF3IGNhbm5vdCBiZSBjdWxsZWQgb24gdGhlIEdQVSAoZHJhdyBpdCB3aXRob3V0IGN1bGxpbmcpXG4gICAqL1xuICByZWdpc3RlckRyYXcoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgbWVzaDogTWVzaCxcbiAgICBwcmltaXRpdmU6IFByaW1pdGl2ZSxcbiAgICBjYW1lcmFTSUQ6IG51bWJlcixcbiAgICBlbGVtZW50Q291bnQ6IG51bWJlclxuICApOiBHcHVDdWxsZWREcmF3IHwgdW5kZWZpbmVkIHtcbiAgICBjb25zdCByZWdpc3RyeSA9IHRoaXMuX19yZWdpc3RyeTtcbiAgICBpZiAoIXJlZ2lzdHJ5LmlzUmVjb3JkaW5nKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICBjb25zdCBlbnRpdHlJbmZvID0gbWVzaC5fdmFyaWF0aW9uRW50aXR5SW5mbztcbiAgICBjb25zdCBpbnN0YW5jZUNvdW50ID0gbWVzaC5tZXNoRW50aXRpZXNJbm5lci5sZW5ndGg7XG4gICAgaWYgKGVudGl0eUluZm8gPT09IHVuZGVmaW5lZCB8fCBlbnRpdHlJbmZvLmxlbmd0aCAhPT0gaW5zdGFuY2VDb3VudCAqIDQgfHwgaW5zdGFuY2VDb3VudCA9PT0gMCkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgY29uc3Qgdmlld0luZGV4ID0gdGhpcy5fX2dldE9yQ3JlYXRlVmlldyhlbmdpbmUsIGNhbWVyYVNJRCk7XG4gICAgaWYgKHZpZXdJbmRleCA8IDApIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIGNvbnN0IGdyb3VwID0gcmVnaXN0cnkuZ2V0T3JBbGxvY2F0ZUdyb3VwKG1lc2gsIHZpZXdJbmRleCwgaW5zdGFuY2VDb3VudCk7XG4gICAgaWYgKGdyb3VwID09PSB1bmRlZmluZWQpIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIGxldCBncm91cEVudHJ5ID0gdGhpcy5fX2dyb3VwVmVydGV4UmFuZ2VzW2dyb3VwLmluZGV4XTtcbiAgICBpZiAoZ3JvdXBFbnRyeSA9PT0gdW5kZWZpbmVkIHx8IGdyb3VwRW50cnkuZ3JvdXAgIT09IGdyb3VwKSB7XG4gICAgICAvLyBUaGUgZGVmb3JtYXRpb24gaXMgc2hhcmVkIGJ5IHRoZSBncm91cHMgb2YgdGhlIG1lc2ggKHZpZXdzLCByZW5kZXIgYnVuZGxlcykgYW5kIHJlbGVhc2VkIHdpdGggZWFjaCBncm91cC5cbiAgICAgIGNvbnN0IG5lZWRzRGVmb3JtYXRpb24gPSBtZXNoLl9uZWVkc0NvbXB1dGVEZWZvcm1hdGlvbjtcbiAgICAgIGNvbnN0IGRlZm9ybSA9IG5lZWRzRGVmb3JtYXRpb24gPyB0aGlzLl9fZGVmb3JtZXIuYWNxdWlyZShlbmdpbmUsIG1lc2gsIGVudGl0eUluZm8pIDogdW5kZWZpbmVkO1xuICAgICAgZ3JvdXBFbnRyeSA9IHtcbiAgICAgICAgZ3JvdXAsXG4gICAgICAgIHJhbmdlOiB7XG4gICAgICAgICAgYnVmZmVyOiB0aGlzLl9fdmlzaWJsZUlkc0J1ZmZlcixcbiAgICAgICAgICBvZmZzZXQ6IGdyb3VwLnJhbmdlQmFzZSAqIEluc3RhbmNlQnl0ZVNpemUsXG4gICAgICAgICAgc2l6ZTogaW5zdGFuY2VDb3VudCAqIEluc3RhbmNlQnl0ZVNpemUsXG4gICAgICAgIH0sXG4gICAgICAgIGVuZ2luZSxcbiAgICAgICAgbWVzaCxcbiAgICAgICAgZW50aXR5SW5mbyxcbiAgICAgICAgcG9zaXRpb25VcGRhdGVDb3VudDogbWVzaC5wcmltaXRpdmVQb3NpdGlvblVwZGF0ZUNvdW50LFxuICAgICAgICBkZWZvcm0sXG4gICAgICAgIGlzRGVmb3JtRmFpbGVkOiBuZWVkc0RlZm9ybWF0aW9uICYmIGRlZm9ybSA9PT0gdW5kZWZpbmVkLFxuICAgICAgfTtcbiAgICAgIHRoaXMuX19ncm91cFZlcnRleFJhbmdlc1tncm91cC5pbmRleF0gPSBncm91cEVudHJ5O1xuICAgICAgdGhpcy5fX3dyaXRlR3JvdXAoZW5naW5lLCBtZXNoLCBncm91cCwgZW50aXR5SW5mbywgZGVmb3JtKTtcbiAgICB9XG4gICAgaWYgKGdyb3VwRW50cnkuaXNEZWZvcm1GYWlsZWQpIHtcbiAgICAgIC8vIFRoZSBkZWZvcm1hdGlvbiB0YWJsZXMgYXJlIGZ1bGw6IHRoZSBkcmF3IGRlZm9ybXMgaW4gdGhlIHZlcnRleCBzaGFkZXIgd2l0aG91dCBjdWxsaW5nLCB1bnRpbCB0aGV5IGdyb3cuXG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICBsZXQgZGVmb3JtZWRWZXJ0ZXhPZmZzZXQ6IG51bWJlciB8IHVuZGVmaW5lZDtcbiAgICBpZiAoZ3JvdXBFbnRyeS5kZWZvcm0gIT09IHVuZGVmaW5lZCkge1xuICAgICAgZGVmb3JtZWRWZXJ0ZXhPZmZzZXQgPSB0aGlzLl9fZGVmb3JtZXIuZ2V0UHJpbWl0aXZlT2Zmc2V0KGdyb3VwRW50cnkuZGVmb3JtLCBwcmltaXRpdmUpO1xuICAgICAgaWYgKGRlZm9ybWVkVmVydGV4T2Zmc2V0ID09PSB1bmRlZmluZWQpIHtcbiAgICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICAgIH1cbiAgICB9XG4gICAgY29uc3Qgc2xvdCA9IHJlZ2lzdHJ5LmFsbG9jYXRlRHJhdygpO1xuICAgIGlmIChzbG90IDwgMCkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgY29uc3QgYXJncyA9IHRoaXMuX19hcmdzVTMyO1xuICAgIGNvbnN0IGFyZ3NCYXNlID0gc2xvdCAqIEFyZ3NXb3JkU2l6ZTtcbiAgICAvLyBbaW5kZXhDb3VudCB8IHZlcnRleENvdW50LCBpbnN0YW5jZUNvdW50ICh3cml0dGVuIGJ5IHRoZSBjdWxsaW5nKSwgZmlyc3RJbmRleCB8IGZpcnN0VmVydGV4LFxuICAgIC8vICBiYXNlVmVydGV4IHwgZmlyc3RJbnN0YW5jZSwgZmlyc3RJbnN0YW5jZV0uIFRoZSB2ZXJ0ZXggYW5kIGluZGV4IGJ1ZmZlcnMgYXJlIGJvdW5kIHdpdGggb2Zmc2V0cywgc28gdGhlXG4gICAgLy8gb3RoZXIgZmllbGRzIGFyZSAwIChhIG5vbi16ZXJvIGZpcnN0SW5zdGFuY2Ugd291bGQgcmVxdWlyZSB0aGUgJ2luZGlyZWN0LWZpcnN0LWluc3RhbmNlJyBmZWF0dXJlKS5cbiAgICBhcmdzW2FyZ3NCYXNlXSA9IGVsZW1lbnRDb3VudDtcbiAgICBhcmdzW2FyZ3NCYXNlICsgMV0gPSAwO1xuICAgIGFyZ3NbYXJnc0Jhc2UgKyAyXSA9IDA7XG4gICAgYXJnc1thcmdzQmFzZSArIDNdID0gMDtcbiAgICBhcmdzW2FyZ3NCYXNlICsgNF0gPSAwO1xuICAgIHRoaXMuX19hcmdzRGlydHkuYWRkKHNsb3QsIHNsb3QgKyAxKTtcbiAgICB0aGlzLl9fZHJhd0dyb3Vwc1UzMltzbG90XSA9IGdyb3VwLmluZGV4O1xuICAgIHRoaXMuX19kcmF3R3JvdXBzRGlydHkuYWRkKHNsb3QsIHNsb3QgKyAxKTtcbiAgICByZXR1cm4ge1xuICAgICAgaW5zdGFuY2VWZXJ0ZXhCdWZmZXI6IGdyb3VwRW50cnkucmFuZ2UsXG4gICAgICBpbmRpcmVjdEJ1ZmZlcjogdGhpcy5fX2FyZ3NCdWZmZXIsXG4gICAgICBpbmRpcmVjdE9mZnNldDogc2xvdCAqIEdwdUN1bGxpbmdBcmdzQnl0ZVNpemUsXG4gICAgICBkZWZvcm1lZFZlcnRleE9mZnNldCxcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIFJlY29yZHMgdGhlIGN1bGxpbmcgY29tcHV0ZSBwYXNzIHdoZW4gaXRzIGlucHV0cyBjaGFuZ2VkIHNpbmNlIHRoZSBsYXN0IG9uZS5cbiAgICogU3VibWl0IHRoZSByZXR1cm5lZCBjb21tYW5kIGJ1ZmZlciBiZWZvcmUgdGhlIHJlbmRlciBjb21tYW5kcyB0aGF0IGV4ZWN1dGUgdGhlIGN1bGxlZCBkcmF3cy5cbiAgICpcbiAgICogVGhlIHZlcnRleCBkZWZvcm1hdGlvbiBvZiB0aGUgZGVmb3JtZWQgbWVzaGVzIGlzIHJlY29yZGVkIGZpcnN0IGluIHRoZSBzYW1lIGNvbW1hbmQgYnVmZmVyLCB3aGVuIGl0cyBpbnB1dHNcbiAgICogY2hhbmdlZCAodGhlIEdQVSBpbnN0YW5jZSBkYXRhIGhvbGRzIHRoZSBib25lIGRhdGEpLlxuICAgKlxuICAgKiBAcGFyYW0gc3RvcmFnZUJ1ZmZlciAtIFRoZSBzdG9yYWdlIGJ1ZmZlciBvZiB0aGUgR1BVIGluc3RhbmNlIGRhdGFcbiAgICogQHBhcmFtIGdwdVRpbWVyIC0gV2hlbiBzZXQgKGFuZCBhIGZyYW1lIGlzIGJlaW5nIG1lYXN1cmVkKSwgbWVhc3VyZXMgdGhlIGN1bGxpbmcgYXMgdGhlICdHcHVDdWxsaW5nJyBwYXNzIGFuZFxuICAgKiAgIHRoZSBkZWZvcm1hdGlvbiBhcyB0aGUgJ0dwdVNraW5uaW5nJyBwYXNzXG4gICAqIEBwYXJhbSBtb3JwaEJ1ZmZlcnMgLSBUaGUgYnVmZmVycyBvZiB0aGUgbW9ycGggdGFyZ2V0cywgcmVhZCBieSB0aGUgZGVmb3JtYXRpb25cbiAgICogQHJldHVybnMgVGhlIGNvbW1hbmQgYnVmZmVyLCBvciB1bmRlZmluZWQgd2hlbiBub3RoaW5nIGhhcyB0byBiZSBkaXNwYXRjaGVkXG4gICAqL1xuICBlbmNvZGUoXG4gICAgc3RvcmFnZUJ1ZmZlcjogR1BVQnVmZmVyIHwgdW5kZWZpbmVkLFxuICAgIGdwdVRpbWVyPzogV2ViR3B1R3B1VGltZXIsXG4gICAgbW9ycGhCdWZmZXJzOiBHcHVEZWZvcm1Nb3JwaEJ1ZmZlcnMgPSB7fVxuICApOiBHUFVDb21tYW5kQnVmZmVyIHwgdW5kZWZpbmVkIHtcbiAgICBjb25zdCByZWdpc3RyeSA9IHRoaXMuX19yZWdpc3RyeTtcbiAgICBjb25zdCBncm91cENvdW50ID0gcmVnaXN0cnkuZ3JvdXBIaWdoV2F0ZXI7XG4gICAgY29uc3QgZHJhd0NvdW50ID0gcmVnaXN0cnkuZHJhd0hpZ2hXYXRlcjtcbiAgICBpZiAoc3RvcmFnZUJ1ZmZlciA9PSBudWxsIHx8IGdyb3VwQ291bnQgPT09IDApIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIGNvbnN0IHZpZXdzQ2hhbmdlZCA9IHRoaXMuX191cGRhdGVWaWV3cygpO1xuICAgIGNvbnN0IHBvc2l0aW9uVXBkYXRlVmVyc2lvbiA9IE1lc2guX3ByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlVmVyc2lvbjtcbiAgICBpZiAocG9zaXRpb25VcGRhdGVWZXJzaW9uICE9PSB0aGlzLl9fbGFzdFBvc2l0aW9uVXBkYXRlVmVyc2lvbikge1xuICAgICAgdGhpcy5fX2xhc3RQb3NpdGlvblVwZGF0ZVZlcnNpb24gPSBwb3NpdGlvblVwZGF0ZVZlcnNpb247XG4gICAgICB0aGlzLl9fcmVmcmVzaENoYW5nZWRCb3VuZHMoKTtcbiAgICB9XG4gICAgY29uc3QgZGVmb3JtZXIgPSB0aGlzLl9fZGVmb3JtZXI7XG4gICAgZGVmb3JtZXIucmVmcmVzaCgpO1xuICAgIC8vIFRoZSBkZWZvcm1hdGlvbiBpbnB1dHMgYXJlIHRoZSBib25lIGRhdGEgYW5kIHRoZSBibGVuZCBzaGFwZSB3ZWlnaHRzIChib3RoIG1hcmtlZCBhcyBpbnB1dHMpLCBhbmQgdGhlIHRhYmxlcy5cbiAgICBjb25zdCBuZWVkc0RlZm9ybWF0aW9uID1cbiAgICAgIGRlZm9ybWVyLmhhc0VudHJpZXMgJiZcbiAgICAgICh0aGlzLl9faW5wdXRzRGlydHkgfHwgZGVmb3JtZXIuaXNDaGFuZ2VkIHx8IHRoaXMuX19jdWxsQmluZEdyb3VwU3RvcmFnZUJ1ZmZlciAhPT0gc3RvcmFnZUJ1ZmZlcik7XG4gICAgaWYgKFxuICAgICAgIXRoaXMuX19pbnB1dHNEaXJ0eSAmJlxuICAgICAgIW5lZWRzRGVmb3JtYXRpb24gJiZcbiAgICAgIHRoaXMuX19yZWNvcmRzRGlydHkuaXNFbXB0eSAmJlxuICAgICAgIXZpZXdzQ2hhbmdlZCAmJlxuICAgICAgcmVnaXN0cnkudmVyc2lvbiA9PT0gdGhpcy5fX2xhc3RFbmNvZGVkUmVnaXN0cnlWZXJzaW9uICYmXG4gICAgICB0aGlzLl9fY3VsbEJpbmRHcm91cFN0b3JhZ2VCdWZmZXIgPT09IHN0b3JhZ2VCdWZmZXJcbiAgICApIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIHRoaXMuX19pbnB1dHNEaXJ0eSA9IGZhbHNlO1xuICAgIHRoaXMuX19sYXN0RW5jb2RlZFJlZ2lzdHJ5VmVyc2lvbiA9IHJlZ2lzdHJ5LnZlcnNpb247XG5cbiAgICBjb25zdCBkZXZpY2UgPSB0aGlzLl9fZGV2aWNlO1xuICAgIHRoaXMuX191cGxvYWREaXJ0eSh0aGlzLl9fcmVjb3Jkc0J1ZmZlciwgdGhpcy5fX3JlY29yZHNVMzIsIHRoaXMuX19yZWNvcmRzRGlydHksIFJlY29yZFdvcmRTaXplKTtcbiAgICB0aGlzLl9fdXBsb2FkRGlydHkodGhpcy5fX2dyb3Vwc0J1ZmZlciwgdGhpcy5fX2dyb3Vwc1UzMiwgdGhpcy5fX2dyb3Vwc0RpcnR5LCBHcm91cEJ5dGVTaXplIC8gNCk7XG4gICAgdGhpcy5fX3VwbG9hZERpcnR5KHRoaXMuX19jaHVua3NCdWZmZXIsIHRoaXMuX19jaHVua3NVMzIsIHRoaXMuX19jaHVua3NEaXJ0eSwgQ2h1bmtCeXRlU2l6ZSAvIDQpO1xuICAgIHRoaXMuX191cGxvYWREaXJ0eSh0aGlzLl9fZHJhd0dyb3Vwc0J1ZmZlciwgdGhpcy5fX2RyYXdHcm91cHNVMzIsIHRoaXMuX19kcmF3R3JvdXBzRGlydHksIDEpO1xuICAgIHRoaXMuX191cGxvYWREaXJ0eSh0aGlzLl9fYXJnc0J1ZmZlciwgdGhpcy5fX2FyZ3NVMzIsIHRoaXMuX19hcmdzRGlydHksIEFyZ3NXb3JkU2l6ZSk7XG5cbiAgICBjb25zdCBjaHVua0NvdW50ID0gcmVnaXN0cnkuY2h1bmtIaWdoV2F0ZXI7XG4gICAgY29uc3QgY2h1bmtzUGVyUm93ID0gTWF0aC5tYXgoMSwgTWF0aC5taW4oY2h1bmtDb3VudCwgTWF4V29ya2dyb3Vwc1BlckRpbWVuc2lvbikpO1xuICAgIGNvbnN0IHBhcmFtcyA9IHRoaXMuX19wYXJhbXNBcnJheTtcbiAgICBwYXJhbXNbMF0gPSBncm91cENvdW50O1xuICAgIHBhcmFtc1sxXSA9IGRyYXdDb3VudDtcbiAgICBwYXJhbXNbMl0gPSBjaHVua0NvdW50O1xuICAgIHBhcmFtc1szXSA9IGNodW5rc1BlclJvdztcbiAgICBkZXZpY2UucXVldWUud3JpdGVCdWZmZXIodGhpcy5fX3BhcmFtc0J1ZmZlciwgMCwgcGFyYW1zKTtcblxuICAgIGNvbnN0IHBhc3NlcyA9IHRoaXMuX19wYXNzZXM7XG4gICAgaWYgKFxuICAgICAgcGFzc2VzLmN1bGwuYmluZEdyb3VwID09IG51bGwgfHxcbiAgICAgIHRoaXMuX19jdWxsQmluZEdyb3VwU3RvcmFnZUJ1ZmZlciAhPT0gc3RvcmFnZUJ1ZmZlciB8fFxuICAgICAgdGhpcy5fX2N1bGxCaW5kR3JvdXBCb3VuZHNCdWZmZXIgIT09IGRlZm9ybWVyLmJvdW5kc0J1ZmZlclxuICAgICkge1xuICAgICAgcGFzc2VzLmN1bGwuYmluZEdyb3VwID0gdGhpcy5fX2NyZWF0ZUJpbmRHcm91cChwYXNzZXMuY3VsbCwgW1xuICAgICAgICBzdG9yYWdlQnVmZmVyLFxuICAgICAgICB0aGlzLl9fcGFyYW1zQnVmZmVyLFxuICAgICAgICB0aGlzLl9fcmVjb3Jkc0J1ZmZlcixcbiAgICAgICAgdGhpcy5fX2dyb3Vwc0J1ZmZlcixcbiAgICAgICAgdGhpcy5fX3ZpZXdzQnVmZmVyISxcbiAgICAgICAgdGhpcy5fX2NodW5rc0J1ZmZlcixcbiAgICAgICAgdGhpcy5fX3NjcmF0Y2hJZHNCdWZmZXIsXG4gICAgICAgIHRoaXMuX19jaHVua0NvdW50c0J1ZmZlcixcbiAgICAgICAgZGVmb3JtZXIuYm91bmRzQnVmZmVyLFxuICAgICAgXSk7XG4gICAgICB0aGlzLl9fY3VsbEJpbmRHcm91cFN0b3JhZ2VCdWZmZXIgPSBzdG9yYWdlQnVmZmVyO1xuICAgICAgdGhpcy5fX2N1bGxCaW5kR3JvdXBCb3VuZHNCdWZmZXIgPSBkZWZvcm1lci5ib3VuZHNCdWZmZXI7XG4gICAgfVxuICAgIHBhc3Nlcy5wcmVmaXguYmluZEdyb3VwID8/PSB0aGlzLl9fY3JlYXRlQmluZEdyb3VwKHBhc3Nlcy5wcmVmaXgsIFtcbiAgICAgIHRoaXMuX19wYXJhbXNCdWZmZXIsXG4gICAgICB0aGlzLl9fZ3JvdXBzQnVmZmVyLFxuICAgICAgdGhpcy5fX2NodW5rQ291bnRzQnVmZmVyLFxuICAgICAgdGhpcy5fX2NodW5rT2Zmc2V0c0J1ZmZlcixcbiAgICAgIHRoaXMuX192aXNpYmxlQ291bnRzQnVmZmVyLFxuICAgIF0pO1xuICAgIHBhc3Nlcy5zY2F0dGVyLmJpbmRHcm91cCA/Pz0gdGhpcy5fX2NyZWF0ZUJpbmRHcm91cChwYXNzZXMuc2NhdHRlciwgW1xuICAgICAgdGhpcy5fX3BhcmFtc0J1ZmZlcixcbiAgICAgIHRoaXMuX19ncm91cHNCdWZmZXIsXG4gICAgICB0aGlzLl9fY2h1bmtzQnVmZmVyLFxuICAgICAgdGhpcy5fX2NodW5rQ291bnRzQnVmZmVyLFxuICAgICAgdGhpcy5fX2NodW5rT2Zmc2V0c0J1ZmZlcixcbiAgICAgIHRoaXMuX19zY3JhdGNoSWRzQnVmZmVyLFxuICAgICAgdGhpcy5fX3Zpc2libGVJZHNCdWZmZXIsXG4gICAgXSk7XG4gICAgcGFzc2VzLmZpbmFsaXplLmJpbmRHcm91cCA/Pz0gdGhpcy5fX2NyZWF0ZUJpbmRHcm91cChwYXNzZXMuZmluYWxpemUsIFtcbiAgICAgIHRoaXMuX19wYXJhbXNCdWZmZXIsXG4gICAgICB0aGlzLl9fdmlzaWJsZUNvdW50c0J1ZmZlcixcbiAgICAgIHRoaXMuX19kcmF3R3JvdXBzQnVmZmVyLFxuICAgICAgdGhpcy5fX2FyZ3NCdWZmZXIsXG4gICAgXSk7XG5cbiAgICBjb25zdCBlbmNvZGVyID0gZGV2aWNlLmNyZWF0ZUNvbW1hbmRFbmNvZGVyKHsgbGFiZWw6ICdHcHVDdWxsaW5nJyB9KTtcbiAgICBpZiAobmVlZHNEZWZvcm1hdGlvbikge1xuICAgICAgLy8gVGhlIGRlZm9ybWVkIGJvdW5kaW5nIGJveGVzIGFyZSB3cml0dGVuIGJlZm9yZSB0aGUgY3VsbGluZyByZWFkcyB0aGVtIChhIHNlcGFyYXRlIHBhc3MpLlxuICAgICAgZGVmb3JtZXIuZW5jb2RlKGVuY29kZXIsIHN0b3JhZ2VCdWZmZXIsIG1vcnBoQnVmZmVycywgZ3B1VGltZXIpO1xuICAgIH1cbiAgICBjb25zdCBwYXNzRGVzY3JpcHRvcjogR1BVQ29tcHV0ZVBhc3NEZXNjcmlwdG9yID0geyBsYWJlbDogJ0dwdUN1bGxpbmcnIH07XG4gICAgY29uc3QgdGltZXN0YW1wV3JpdGVzID0gZ3B1VGltZXI/LmdldFRpbWVzdGFtcFdyaXRlcygnR3B1Q3VsbGluZycpO1xuICAgIGlmICh0aW1lc3RhbXBXcml0ZXMgIT0gbnVsbCkge1xuICAgICAgcGFzc0Rlc2NyaXB0b3IudGltZXN0YW1wV3JpdGVzID0gdGltZXN0YW1wV3JpdGVzO1xuICAgIH1cbiAgICAvLyBPbmUgY29tcHV0ZSBwYXNzOiB0aGUgZGlzcGF0Y2hlcyBydW4gaW4gb3JkZXIsIGFuZCB0aGUgd3JpdGVzIG9mIGEgZGlzcGF0Y2ggYXJlIHZpc2libGUgdG8gdGhlIG5leHQgb25lLlxuICAgIGNvbnN0IHBhc3MgPSBlbmNvZGVyLmJlZ2luQ29tcHV0ZVBhc3MocGFzc0Rlc2NyaXB0b3IpO1xuICAgIGNvbnN0IGNodW5rUm93cyA9IE1hdGguY2VpbChjaHVua0NvdW50IC8gY2h1bmtzUGVyUm93KTtcbiAgICBpZiAoY2h1bmtDb3VudCA+IDApIHtcbiAgICAgIHBhc3Muc2V0UGlwZWxpbmUocGFzc2VzLmN1bGwucGlwZWxpbmUpO1xuICAgICAgcGFzcy5zZXRCaW5kR3JvdXAoMCwgcGFzc2VzLmN1bGwuYmluZEdyb3VwKTtcbiAgICAgIHBhc3MuZGlzcGF0Y2hXb3JrZ3JvdXBzKGNodW5rc1BlclJvdywgY2h1bmtSb3dzKTtcbiAgICB9XG4gICAgcGFzcy5zZXRQaXBlbGluZShwYXNzZXMucHJlZml4LnBpcGVsaW5lKTtcbiAgICBwYXNzLnNldEJpbmRHcm91cCgwLCBwYXNzZXMucHJlZml4LmJpbmRHcm91cCk7XG4gICAgcGFzcy5kaXNwYXRjaFdvcmtncm91cHMoTWF0aC5jZWlsKGdyb3VwQ291bnQgLyBXb3JrZ3JvdXBTaXplKSk7XG4gICAgaWYgKGNodW5rQ291bnQgPiAwKSB7XG4gICAgICBwYXNzLnNldFBpcGVsaW5lKHBhc3Nlcy5zY2F0dGVyLnBpcGVsaW5lKTtcbiAgICAgIHBhc3Muc2V0QmluZEdyb3VwKDAsIHBhc3Nlcy5zY2F0dGVyLmJpbmRHcm91cCk7XG4gICAgICBwYXNzLmRpc3BhdGNoV29ya2dyb3VwcyhjaHVua3NQZXJSb3csIGNodW5rUm93cyk7XG4gICAgfVxuICAgIGlmIChkcmF3Q291bnQgPiAwKSB7XG4gICAgICBwYXNzLnNldFBpcGVsaW5lKHBhc3Nlcy5maW5hbGl6ZS5waXBlbGluZSk7XG4gICAgICBwYXNzLnNldEJpbmRHcm91cCgwLCBwYXNzZXMuZmluYWxpemUuYmluZEdyb3VwKTtcbiAgICAgIHBhc3MuZGlzcGF0Y2hXb3JrZ3JvdXBzKE1hdGguY2VpbChkcmF3Q291bnQgLyBXb3JrZ3JvdXBTaXplKSk7XG4gICAgfVxuICAgIHBhc3MuZW5kKCk7XG4gICAgcmV0dXJuIGVuY29kZXIuZmluaXNoKCk7XG4gIH1cblxuICBwcml2YXRlIF9fY3JlYXRlQmluZEdyb3VwKHN0YWdlOiBDb21wdXRlU3RhZ2UsIGJ1ZmZlcnM6IEdQVUJ1ZmZlcltdKTogR1BVQmluZEdyb3VwIHtcbiAgICByZXR1cm4gdGhpcy5fX2RldmljZS5jcmVhdGVCaW5kR3JvdXAoe1xuICAgICAgbGFiZWw6IHN0YWdlLnBpcGVsaW5lLmxhYmVsLFxuICAgICAgbGF5b3V0OiBzdGFnZS5sYXlvdXQsXG4gICAgICBlbnRyaWVzOiBidWZmZXJzLm1hcCgoYnVmZmVyLCBiaW5kaW5nKSA9PiAoeyBiaW5kaW5nLCByZXNvdXJjZTogeyBidWZmZXIgfSB9KSksXG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogQ2FsbCBhZnRlciB0aGUgZnJhbWUncyBjb21tYW5kcyB3ZXJlIHN1Ym1pdHRlZC4gUmVsZWFzZXMgdGhlIGFsbG9jYXRpb25zIG9mIHRoZSBkcm9wcGVkIGJ1bmRsZXMsIGFuZCBncm93cyB0aGVcbiAgICogdGFibGVzIHdoZW4gYW4gYWxsb2NhdGlvbiBmYWlsZWQuXG4gICAqXG4gICAqIEByZXR1cm5zIFRydWUgd2hlbiB0aGUgdGFibGVzIHdlcmUgcmVjcmVhdGVkOiBldmVyeSByZW5kZXIgYnVuZGxlIHJlY29yZGVkIGJlZm9yZSBtdXN0IGJlIGRyb3BwZWRcbiAgICovXG4gIGFmdGVyU3VibWl0KCk6IGJvb2xlYW4ge1xuICAgIGNvbnN0IHJlZ2lzdHJ5ID0gdGhpcy5fX3JlZ2lzdHJ5O1xuICAgIGNvbnN0IHJlbGVhc2VkID0gcmVnaXN0cnkucmVsZWFzZVJldGlyZWQoKTtcbiAgICBpZiAocmVsZWFzZWQgIT09IHVuZGVmaW5lZCkge1xuICAgICAgY29uc3QgZ3JvdXBzID0gdGhpcy5fX2dyb3Vwc1UzMjtcbiAgICAgIGZvciAoY29uc3QgZ3JvdXAgb2YgcmVsZWFzZWQuZ3JvdXBzKSB7XG4gICAgICAgIC8vIEFuIHVudXNlZCBncm91cCBzbG90IGN1bGxzIG5vdGhpbmcgYW5kIHJlcG9ydHMgMCB2aXNpYmxlIGluc3RhbmNlcy5cbiAgICAgICAgZ3JvdXBzW2dyb3VwLmluZGV4ICogNCArIDFdID0gMDtcbiAgICAgICAgdGhpcy5fX2dyb3Vwc0RpcnR5LmFkZChncm91cC5pbmRleCwgZ3JvdXAuaW5kZXggKyAxKTtcbiAgICAgICAgY29uc3QgY2h1bmtzID0gdGhpcy5fX2NodW5rc1UzMjtcbiAgICAgICAgZm9yIChsZXQgayA9IDA7IGsgPCBncm91cC5jaHVua0NvdW50OyBrKyspIHtcbiAgICAgICAgICBjaHVua3NbKGdyb3VwLmNodW5rQmFzZSArIGspICogMl0gPSBJbnZhbGlkR3JvdXA7XG4gICAgICAgICAgY2h1bmtzWyhncm91cC5jaHVua0Jhc2UgKyBrKSAqIDIgKyAxXSA9IDA7XG4gICAgICAgIH1cbiAgICAgICAgdGhpcy5fX2NodW5rc0RpcnR5LmFkZChncm91cC5jaHVua0Jhc2UsIGdyb3VwLmNodW5rQmFzZSArIGdyb3VwLmNodW5rQ291bnQpO1xuICAgICAgICBjb25zdCBncm91cEVudHJ5ID0gdGhpcy5fX2dyb3VwVmVydGV4UmFuZ2VzW2dyb3VwLmluZGV4XTtcbiAgICAgICAgaWYgKGdyb3VwRW50cnk/Lmdyb3VwID09PSBncm91cCkge1xuICAgICAgICAgIGlmIChncm91cEVudHJ5LmRlZm9ybSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgICAgICB0aGlzLl9fZGVmb3JtZXIucmVsZWFzZShncm91cEVudHJ5LmRlZm9ybSk7XG4gICAgICAgICAgfVxuICAgICAgICAgIHRoaXMuX19ncm91cFZlcnRleFJhbmdlc1tncm91cC5pbmRleF0gPSB1bmRlZmluZWQ7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGNvbnN0IGRyYXdHcm91cHMgPSB0aGlzLl9fZHJhd0dyb3Vwc1UzMjtcbiAgICAgIGZvciAoY29uc3QgZHJhdyBvZiByZWxlYXNlZC5kcmF3cykge1xuICAgICAgICBkcmF3R3JvdXBzW2RyYXddID0gSW52YWxpZEdyb3VwO1xuICAgICAgICB0aGlzLl9fZHJhd0dyb3Vwc0RpcnR5LmFkZChkcmF3LCBkcmF3ICsgMSk7XG4gICAgICB9XG4gICAgfVxuICAgIGNvbnN0IGRlZm9ybWVyID0gdGhpcy5fX2RlZm9ybWVyO1xuICAgIGNvbnN0IGN1bGxpbmdDYXBhY2l0aWVzID0gdGhpcy5fX2dldEdyb3duQ2FwYWNpdGllcygpO1xuICAgIGNvbnN0IGRlZm9ybUNhcGFjaXRpZXMgPSBkZWZvcm1lci5nZXRHcm93bkNhcGFjaXRpZXMoKTtcbiAgICBpZiAoY3VsbGluZ0NhcGFjaXRpZXMgPT09IHVuZGVmaW5lZCAmJiBkZWZvcm1DYXBhY2l0aWVzID09PSB1bmRlZmluZWQgJiYgIWRlZm9ybWVyLmlzUmVzZXRSZXF1ZXN0ZWQpIHtcbiAgICAgIC8vIE5vdGhpbmcgb3ZlcmZsb3dlZCwgb3IgdGhlIGRldmljZSBsaW1pdHMgYXJlIHJlYWNoZWQ6IGtlZXAgdGhlIHRhYmxlczsgdGhlIGRyYXdzIHRoYXQgZG8gbm90IGZpdCBzdGF5IHVuY3VsbGVkLlxuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICAvLyBUaGUgY3VsbCBncm91cHMgcmVmZXIgdG8gdGhlIGRlZm9ybWF0aW9uIGVudHJpZXMgKGFuZCB0aGUgYnVuZGxlcyB0byBib3RoKSwgc28gYm90aCBzdGFydCBvdmVyLlxuICAgIGNvbnN0IGNhcGFjaXRpZXMgPSBjdWxsaW5nQ2FwYWNpdGllcyA/PyB7IC4uLnJlZ2lzdHJ5LmNhcGFjaXRpZXMgfTtcbiAgICB0aGlzLl9fZGVzdHJveVRhYmxlcygpO1xuICAgIHRoaXMuX19jcmVhdGVUYWJsZXMoY2FwYWNpdGllcyk7XG4gICAgcmVnaXN0cnkucmVzZXQoY2FwYWNpdGllcyk7XG4gICAgZGVmb3JtZXIucmVzZXQoZGVmb3JtQ2FwYWNpdGllcyA/PyB7IC4uLmRlZm9ybWVyLmNhcGFjaXRpZXMgfSk7XG4gICAgdGhpcy5fX2dyb3VwVmVydGV4UmFuZ2VzLmxlbmd0aCA9IDA7XG4gICAgdGhpcy5fX2lucHV0c0RpcnR5ID0gdHJ1ZTtcbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgY2FwYWNpdGllcyB0aGUgY3VsbGluZyB0YWJsZXMgbXVzdCBncm93IHRvIGFmdGVyIGFuIGFsbG9jYXRpb24gZmFpbGVkLCBvciB1bmRlZmluZWQgd2hlbiB0aGV5IGRpZCBub3RcbiAgICogb3ZlcmZsb3cgb3IgY2Fubm90IGdyb3cgKHRoZSBkZXZpY2UgbGltaXRzIGFyZSByZWFjaGVkKS5cbiAgICovXG4gIHByaXZhdGUgX19nZXRHcm93bkNhcGFjaXRpZXMoKTogR3B1Q3VsbGluZ0NhcGFjaXRpZXMgfCB1bmRlZmluZWQge1xuICAgIGNvbnN0IHJlZ2lzdHJ5ID0gdGhpcy5fX3JlZ2lzdHJ5O1xuICAgIGlmICghcmVnaXN0cnkuaXNPdmVyZmxvd2VkKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICBjb25zdCByZXF1aXJlZCA9IHJlZ2lzdHJ5LnJlcXVpcmVkQ2FwYWNpdGllcztcbiAgICBjb25zdCBjdXJyZW50ID0gcmVnaXN0cnkuY2FwYWNpdGllcztcbiAgICBjb25zdCBsaW1pdHMgPSB0aGlzLl9fZGV2aWNlLmxpbWl0cztcbiAgICBjb25zdCBtYXhCeXRlcyA9IE1hdGgubWluKGxpbWl0cy5tYXhTdG9yYWdlQnVmZmVyQmluZGluZ1NpemUsIGxpbWl0cy5tYXhCdWZmZXJTaXplKTtcbiAgICAvLyBPbmx5IHRoZSB0YWJsZXMgdGhhdCBhcmUgdG9vIHNtYWxsIGdyb3cgKGJ5IHBvd2VycyBvZiB0d28sIHdpdGggc29tZSBoZWFkcm9vbSkuXG4gICAgY29uc3QgZ3JvdyA9IChjYXBhY2l0eTogbnVtYmVyLCBuZWVkZWQ6IG51bWJlciwgYnl0ZXNQZXJTbG90OiBudW1iZXIpID0+IHtcbiAgICAgIGxldCBuZXh0ID0gY2FwYWNpdHk7XG4gICAgICB3aGlsZSAobmV4dCA8IG5lZWRlZCAqIDEuMjUpIHtcbiAgICAgICAgbmV4dCAqPSAyO1xuICAgICAgfVxuICAgICAgcmV0dXJuIE1hdGgubWF4KGNhcGFjaXR5LCBNYXRoLm1pbihuZXh0LCBNYXRoLmZsb29yKG1heEJ5dGVzIC8gYnl0ZXNQZXJTbG90KSkpO1xuICAgIH07XG4gICAgY29uc3QgY2FwYWNpdGllczogR3B1Q3VsbGluZ0NhcGFjaXRpZXMgPSB7XG4gICAgICBpbnN0YW5jZXM6IGdyb3coY3VycmVudC5pbnN0YW5jZXMsIHJlcXVpcmVkLmluc3RhbmNlcywgUmVjb3JkQnl0ZVNpemUpLFxuICAgICAgZ3JvdXBzOiBncm93KGN1cnJlbnQuZ3JvdXBzLCByZXF1aXJlZC5ncm91cHMsIEdyb3VwQnl0ZVNpemUpLFxuICAgICAgZHJhd3M6IGdyb3coY3VycmVudC5kcmF3cywgcmVxdWlyZWQuZHJhd3MsIEdwdUN1bGxpbmdBcmdzQnl0ZVNpemUpLFxuICAgICAgY2h1bmtzOiBncm93KGN1cnJlbnQuY2h1bmtzLCByZXF1aXJlZC5jaHVua3MsIENodW5rQnl0ZVNpemUpLFxuICAgIH07XG4gICAgaWYgKFxuICAgICAgY2FwYWNpdGllcy5pbnN0YW5jZXMgPT09IGN1cnJlbnQuaW5zdGFuY2VzICYmXG4gICAgICBjYXBhY2l0aWVzLmdyb3VwcyA9PT0gY3VycmVudC5ncm91cHMgJiZcbiAgICAgIGNhcGFjaXRpZXMuZHJhd3MgPT09IGN1cnJlbnQuZHJhd3MgJiZcbiAgICAgIGNhcGFjaXRpZXMuY2h1bmtzID09PSBjdXJyZW50LmNodW5rc1xuICAgICkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgcmV0dXJuIGNhcGFjaXRpZXM7XG4gIH1cblxuICAvKipcbiAgICogUmVsZWFzZXMgdGhlIEdQVSByZXNvdXJjZXMuXG4gICAqL1xuICBkZXN0cm95KCkge1xuICAgIHRoaXMuX19kZXN0cm95VGFibGVzKCk7XG4gICAgdGhpcy5fX2RlZm9ybWVyLmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fcGFyYW1zQnVmZmVyLmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fdmlld3NCdWZmZXI/LmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fdmlld3NCdWZmZXIgPSB1bmRlZmluZWQ7XG4gIH1cblxuICBwcml2YXRlIF9fY3JlYXRlVGFibGVzKGNhcGFjaXRpZXM6IEdwdUN1bGxpbmdDYXBhY2l0aWVzKSB7XG4gICAgY29uc3QgZGV2aWNlID0gdGhpcy5fX2RldmljZTtcbiAgICBjb25zdCB1c2FnZSA9IEdQVUJ1ZmZlclVzYWdlLlNUT1JBR0UgfCBHUFVCdWZmZXJVc2FnZS5DT1BZX0RTVDtcbiAgICB0aGlzLl9fcmVjb3Jkc0J1ZmZlciA9IGRldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgbGFiZWw6ICdHcHVDdWxsaW5nLnJlY29yZHMnLFxuICAgICAgc2l6ZTogY2FwYWNpdGllcy5pbnN0YW5jZXMgKiBSZWNvcmRCeXRlU2l6ZSxcbiAgICAgIHVzYWdlLFxuICAgIH0pO1xuICAgIHRoaXMuX19ncm91cHNCdWZmZXIgPSBkZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgIGxhYmVsOiAnR3B1Q3VsbGluZy5ncm91cHMnLFxuICAgICAgc2l6ZTogY2FwYWNpdGllcy5ncm91cHMgKiBHcm91cEJ5dGVTaXplLFxuICAgICAgdXNhZ2UsXG4gICAgfSk7XG4gICAgdGhpcy5fX3Zpc2libGVDb3VudHNCdWZmZXIgPSBkZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgIGxhYmVsOiAnR3B1Q3VsbGluZy52aXNpYmxlQ291bnRzJyxcbiAgICAgIHNpemU6IGNhcGFjaXRpZXMuZ3JvdXBzICogNCxcbiAgICAgIHVzYWdlOiBHUFVCdWZmZXJVc2FnZS5TVE9SQUdFLFxuICAgIH0pO1xuICAgIHRoaXMuX19kcmF3R3JvdXBzQnVmZmVyID0gZGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICBsYWJlbDogJ0dwdUN1bGxpbmcuZHJhd0dyb3VwcycsXG4gICAgICBzaXplOiBjYXBhY2l0aWVzLmRyYXdzICogNCxcbiAgICAgIHVzYWdlLFxuICAgIH0pO1xuICAgIC8vIEJvdW5kIGluIHRoZSByZW5kZXIgYnVuZGxlczogcmVwbGFjaW5nIHRoZW0gcmVxdWlyZXMgcmUtcmVjb3JkaW5nIHRoZSBidW5kbGVzLlxuICAgIHRoaXMuX192aXNpYmxlSWRzQnVmZmVyID0gZGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICBsYWJlbDogJ0dwdUN1bGxpbmcudmlzaWJsZUlkcycsXG4gICAgICBzaXplOiBjYXBhY2l0aWVzLmluc3RhbmNlcyAqIEluc3RhbmNlQnl0ZVNpemUsXG4gICAgICB1c2FnZTogR1BVQnVmZmVyVXNhZ2UuVkVSVEVYIHwgR1BVQnVmZmVyVXNhZ2UuU1RPUkFHRSxcbiAgICB9KTtcbiAgICB0aGlzLl9fY2h1bmtzQnVmZmVyID0gZGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICBsYWJlbDogJ0dwdUN1bGxpbmcuY2h1bmtzJyxcbiAgICAgIHNpemU6IGNhcGFjaXRpZXMuY2h1bmtzICogQ2h1bmtCeXRlU2l6ZSxcbiAgICAgIHVzYWdlLFxuICAgIH0pO1xuICAgIHRoaXMuX19jaHVua0NvdW50c0J1ZmZlciA9IGRldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgbGFiZWw6ICdHcHVDdWxsaW5nLmNodW5rQ291bnRzJyxcbiAgICAgIHNpemU6IGNhcGFjaXRpZXMuY2h1bmtzICogNCxcbiAgICAgIHVzYWdlOiBHUFVCdWZmZXJVc2FnZS5TVE9SQUdFLFxuICAgIH0pO1xuICAgIHRoaXMuX19jaHVua09mZnNldHNCdWZmZXIgPSBkZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgIGxhYmVsOiAnR3B1Q3VsbGluZy5jaHVua09mZnNldHMnLFxuICAgICAgc2l6ZTogY2FwYWNpdGllcy5jaHVua3MgKiA0LFxuICAgICAgdXNhZ2U6IEdQVUJ1ZmZlclVzYWdlLlNUT1JBR0UsXG4gICAgfSk7XG4gICAgdGhpcy5fX3NjcmF0Y2hJZHNCdWZmZXIgPSBkZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgIGxhYmVsOiAnR3B1Q3VsbGluZy5zY3JhdGNoSWRzJyxcbiAgICAgIHNpemU6IGNhcGFjaXRpZXMuaW5zdGFuY2VzICogSW5zdGFuY2VCeXRlU2l6ZSxcbiAgICAgIHVzYWdlOiBHUFVCdWZmZXJVc2FnZS5TVE9SQUdFLFxuICAgIH0pO1xuICAgIHRoaXMuX19hcmdzQnVmZmVyID0gZGV2aWNlLmNyZWF0ZUJ1ZmZlcih7XG4gICAgICBsYWJlbDogJ0dwdUN1bGxpbmcuYXJncycsXG4gICAgICBzaXplOiBjYXBhY2l0aWVzLmRyYXdzICogR3B1Q3VsbGluZ0FyZ3NCeXRlU2l6ZSxcbiAgICAgIC8vIENPUFlfU1JDIGxldHMgdGVzdHMgYW5kIHRvb2xzIHJlYWQgYmFjayB0aGUgY3VsbGVkIGluc3RhbmNlIGNvdW50cy5cbiAgICAgIHVzYWdlOiBHUFVCdWZmZXJVc2FnZS5JTkRJUkVDVCB8IEdQVUJ1ZmZlclVzYWdlLlNUT1JBR0UgfCBHUFVCdWZmZXJVc2FnZS5DT1BZX0RTVCB8IEdQVUJ1ZmZlclVzYWdlLkNPUFlfU1JDLFxuICAgIH0pO1xuXG4gICAgdGhpcy5fX3JlY29yZHNBcnJheUJ1ZmZlciA9IG5ldyBBcnJheUJ1ZmZlcihjYXBhY2l0aWVzLmluc3RhbmNlcyAqIFJlY29yZEJ5dGVTaXplKTtcbiAgICB0aGlzLl9fcmVjb3Jkc1UzMiA9IG5ldyBVaW50MzJBcnJheSh0aGlzLl9fcmVjb3Jkc0FycmF5QnVmZmVyKTtcbiAgICB0aGlzLl9fcmVjb3Jkc0YzMiA9IG5ldyBGbG9hdDMyQXJyYXkodGhpcy5fX3JlY29yZHNBcnJheUJ1ZmZlcik7XG4gICAgdGhpcy5fX2dyb3Vwc1UzMiA9IG5ldyBVaW50MzJBcnJheShjYXBhY2l0aWVzLmdyb3VwcyAqIDQpO1xuICAgIHRoaXMuX19kcmF3R3JvdXBzVTMyID0gbmV3IFVpbnQzMkFycmF5KGNhcGFjaXRpZXMuZHJhd3MpLmZpbGwoSW52YWxpZEdyb3VwKTtcbiAgICB0aGlzLl9fYXJnc1UzMiA9IG5ldyBVaW50MzJBcnJheShjYXBhY2l0aWVzLmRyYXdzICogQXJnc1dvcmRTaXplKTtcbiAgICB0aGlzLl9fY2h1bmtzVTMyID0gbmV3IFVpbnQzMkFycmF5KGNhcGFjaXRpZXMuY2h1bmtzICogMik7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBjYXBhY2l0aWVzLmNodW5rczsgaSsrKSB7XG4gICAgICB0aGlzLl9fY2h1bmtzVTMyW2kgKiAyXSA9IEludmFsaWRHcm91cDtcbiAgICB9XG4gICAgLy8gVGhlIG5ldyBidWZmZXJzIGFyZSB1bmluaXRpYWxpemVkOiB1cGxvYWQgdGhlIHdob2xlIGRyYXcgZ3JvdXAgdGFibGUgKGFsbCBpbnZhbGlkKSBhbmQgdGhlIGdyb3VwIHRhYmxlIChhbGxcbiAgICAvLyB1bnVzZWQpIG9uY2UsIHNvIHRoZSBkaXNwYXRjaGVzIG5ldmVyIHJlYWQgZ2FyYmFnZS5cbiAgICB0aGlzLl9fcmVjb3Jkc0RpcnR5LmNsZWFyKCk7XG4gICAgdGhpcy5fX2dyb3Vwc0RpcnR5LmNsZWFyKCk7XG4gICAgdGhpcy5fX2dyb3Vwc0RpcnR5LmFkZCgwLCBjYXBhY2l0aWVzLmdyb3Vwcyk7XG4gICAgdGhpcy5fX2RyYXdHcm91cHNEaXJ0eS5jbGVhcigpO1xuICAgIHRoaXMuX19kcmF3R3JvdXBzRGlydHkuYWRkKDAsIGNhcGFjaXRpZXMuZHJhd3MpO1xuICAgIHRoaXMuX19hcmdzRGlydHkuY2xlYXIoKTtcbiAgICB0aGlzLl9fY2h1bmtzRGlydHkuY2xlYXIoKTtcbiAgICB0aGlzLl9fY2h1bmtzRGlydHkuYWRkKDAsIGNhcGFjaXRpZXMuY2h1bmtzKTtcbiAgICB0aGlzLl9fcmVzZXRCaW5kR3JvdXBzKCk7XG4gIH1cblxuICBwcml2YXRlIF9fcmVzZXRCaW5kR3JvdXBzKCkge1xuICAgIGNvbnN0IHBhc3NlcyA9IHRoaXMuX19wYXNzZXM7XG4gICAgcGFzc2VzLmN1bGwuYmluZEdyb3VwID0gdW5kZWZpbmVkO1xuICAgIHBhc3Nlcy5wcmVmaXguYmluZEdyb3VwID0gdW5kZWZpbmVkO1xuICAgIHBhc3Nlcy5zY2F0dGVyLmJpbmRHcm91cCA9IHVuZGVmaW5lZDtcbiAgICBwYXNzZXMuZmluYWxpemUuYmluZEdyb3VwID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19jdWxsQmluZEdyb3VwU3RvcmFnZUJ1ZmZlciA9IHVuZGVmaW5lZDtcbiAgfVxuXG4gIHByaXZhdGUgX19kZXN0cm95VGFibGVzKCkge1xuICAgIHRoaXMuX19yZWNvcmRzQnVmZmVyPy5kZXN0cm95KCk7XG4gICAgdGhpcy5fX2dyb3Vwc0J1ZmZlcj8uZGVzdHJveSgpO1xuICAgIHRoaXMuX192aXNpYmxlQ291bnRzQnVmZmVyPy5kZXN0cm95KCk7XG4gICAgdGhpcy5fX2RyYXdHcm91cHNCdWZmZXI/LmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fdmlzaWJsZUlkc0J1ZmZlcj8uZGVzdHJveSgpO1xuICAgIHRoaXMuX19hcmdzQnVmZmVyPy5kZXN0cm95KCk7XG4gICAgdGhpcy5fX2NodW5rc0J1ZmZlcj8uZGVzdHJveSgpO1xuICAgIHRoaXMuX19jaHVua0NvdW50c0J1ZmZlcj8uZGVzdHJveSgpO1xuICAgIHRoaXMuX19jaHVua09mZnNldHNCdWZmZXI/LmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fc2NyYXRjaElkc0J1ZmZlcj8uZGVzdHJveSgpO1xuICB9XG5cbiAgcHJpdmF0ZSBfX3VwbG9hZERpcnR5KGJ1ZmZlcjogR1BVQnVmZmVyLCBtaXJyb3I6IFVpbnQzMkFycmF5LCBkaXJ0eTogRGlydHlSYW5nZSwgd29yZHNQZXJTbG90OiBudW1iZXIpIHtcbiAgICBpZiAoZGlydHkuaXNFbXB0eSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCBiZWdpbiA9IGRpcnR5Lm1pbiAqIHdvcmRzUGVyU2xvdDtcbiAgICBjb25zdCBlbmQgPSBNYXRoLm1pbihkaXJ0eS5tYXggKiB3b3Jkc1BlclNsb3QsIG1pcnJvci5sZW5ndGgpO1xuICAgIHRoaXMuX19kZXZpY2UucXVldWUud3JpdGVCdWZmZXIoYnVmZmVyLCBiZWdpbiAqIDQsIG1pcnJvciwgYmVnaW4sIGVuZCAtIGJlZ2luKTtcbiAgICBkaXJ0eS5jbGVhcigpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJld3JpdGVzIHRoZSByZWNvcmRzIG9mIHRoZSBncm91cHMgd2hvc2UgbWVzaCB2ZXJ0ZXggcG9zaXRpb25zIHdlcmUgdXBkYXRlZCBhZnRlciB0aGUgcmVjb3JkcyB3ZXJlIHdyaXR0ZW5cbiAgICogKHRoZSBsb2NhbCBBQUJCIGNoYW5nZWQgd2hpbGUgdGhlIHJlbmRlciBidW5kbGVzIHN0YXllZCB2YWxpZCkuXG4gICAqL1xuICBwcml2YXRlIF9fcmVmcmVzaENoYW5nZWRCb3VuZHMoKSB7XG4gICAgY29uc3QgZW50cmllcyA9IHRoaXMuX19ncm91cFZlcnRleFJhbmdlcztcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGVudHJpZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IGVudHJ5ID0gZW50cmllc1tpXTtcbiAgICAgIGlmIChlbnRyeSA9PT0gdW5kZWZpbmVkIHx8IGVudHJ5Lm1lc2gucHJpbWl0aXZlUG9zaXRpb25VcGRhdGVDb3VudCA9PT0gZW50cnkucG9zaXRpb25VcGRhdGVDb3VudCkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGVudHJ5LnBvc2l0aW9uVXBkYXRlQ291bnQgPSBlbnRyeS5tZXNoLnByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlQ291bnQ7XG4gICAgICB0aGlzLl9fd3JpdGVHcm91cChlbnRyeS5lbmdpbmUsIGVudHJ5Lm1lc2gsIGVudHJ5Lmdyb3VwLCBlbnRyeS5lbnRpdHlJbmZvLCBlbnRyeS5kZWZvcm0pO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBXcml0ZXMgdGhlIGdyb3VwIHRhYmxlIGVudHJ5IGFuZCB0aGUgcGVyLWluc3RhbmNlIHJlY29yZHMgb2YgYSBncm91cC5cbiAgICogVGhlIHJlY29yZHMgb2YgYSBkZWZvcm1lZCBncm91cCBwb2ludCB0byB0aGUgZGVmb3JtZWQgdmVydGljZXMgKGluc3RhbmNlIGlkcyB3KSBhbmQgYm91bmRpbmcgYm94IG9mIGVhY2ggaW5zdGFuY2UuXG4gICAqL1xuICBwcml2YXRlIF9fd3JpdGVHcm91cChcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBtZXNoOiBNZXNoLFxuICAgIGdyb3VwOiBHcHVDdWxsaW5nR3JvdXAsXG4gICAgZW50aXR5SW5mbzogVWludDMyQXJyYXksXG4gICAgZGVmb3JtOiBHcHVEZWZvcm1FbnRyeSB8IHVuZGVmaW5lZFxuICApIHtcbiAgICBjb25zdCBncm91cHMgPSB0aGlzLl9fZ3JvdXBzVTMyO1xuICAgIGNvbnN0IGcgPSBncm91cC5pbmRleCAqIDQ7XG4gICAgZ3JvdXBzW2ddID0gZ3JvdXAucmFuZ2VCYXNlO1xuICAgIGdyb3Vwc1tnICsgMV0gPSBncm91cC5pbnN0YW5jZUNvdW50O1xuICAgIGdyb3Vwc1tnICsgMl0gPSBncm91cC52aWV3SW5kZXg7XG4gICAgZ3JvdXBzW2cgKyAzXSA9IGdyb3VwLmNodW5rQmFzZTtcbiAgICB0aGlzLl9fZ3JvdXBzRGlydHkuYWRkKGdyb3VwLmluZGV4LCBncm91cC5pbmRleCArIDEpO1xuICAgIGNvbnN0IGNodW5rcyA9IHRoaXMuX19jaHVua3NVMzI7XG4gICAgZm9yIChsZXQgayA9IDA7IGsgPCBncm91cC5jaHVua0NvdW50OyBrKyspIHtcbiAgICAgIGNodW5rc1soZ3JvdXAuY2h1bmtCYXNlICsgaykgKiAyXSA9IGdyb3VwLmluZGV4O1xuICAgICAgY2h1bmtzWyhncm91cC5jaHVua0Jhc2UgKyBrKSAqIDIgKyAxXSA9IGsgKiBHcHVDdWxsaW5nQ2h1bmtTaXplO1xuICAgIH1cbiAgICB0aGlzLl9fY2h1bmtzRGlydHkuYWRkKGdyb3VwLmNodW5rQmFzZSwgZ3JvdXAuY2h1bmtCYXNlICsgZ3JvdXAuY2h1bmtDb3VudCk7XG5cbiAgICAvLyBUaGUgc3RvcmFnZSBsb2NhdGlvbnMgb2YgdGhlIFNjZW5lR3JhcGhDb21wb25lbnQgbWVtYmVycywgd2l0aCB0aGUgc2FtZSBmb3JtdWxhIGFzIHRoZSBnZXR0ZXJzIGdlbmVyYXRlZCBieVxuICAgIC8vIFdlYkdwdVN0cmF0ZWd5QmFzaWMuZ2V0VmVydGV4U2hhZGVyTWV0aG9kRGVmaW5pdGlvbnNfc3RvcmFnZUJ1ZmZlci5cbiAgICBjb25zdCBjb3VudFBlckJ1ZmZlclZpZXcgPSBDb21wb25lbnQuZ2V0Q29tcG9uZW50Q291bnRQZXJCdWZmZXJWaWV3KGVuZ2luZSkuZ2V0KFNjZW5lR3JhcGhDb21wb25lbnQpID8/IDE7XG4gICAgY29uc3Qgd29ybGRNYXRyaXhPZmZzZXRzID0gQ29tcG9uZW50LmdldExvY2F0aW9uT2Zmc2V0T2ZNZW1iZXJPZkNvbXBvbmVudChcbiAgICAgIGVuZ2luZSxcbiAgICAgIFNjZW5lR3JhcGhDb21wb25lbnQsXG4gICAgICAnd29ybGRNYXRyaXgnXG4gICAgKTtcbiAgICBjb25zdCBpc1Zpc2libGVPZmZzZXRzID0gQ29tcG9uZW50LmdldExvY2F0aW9uT2Zmc2V0T2ZNZW1iZXJPZkNvbXBvbmVudChlbmdpbmUsIFNjZW5lR3JhcGhDb21wb25lbnQsICdpc1Zpc2libGUnKTtcbiAgICBjb25zdCBpc0JpbGxib2FyZE9mZnNldHMgPSBDb21wb25lbnQuZ2V0TG9jYXRpb25PZmZzZXRPZk1lbWJlck9mQ29tcG9uZW50KFxuICAgICAgZW5naW5lLFxuICAgICAgU2NlbmVHcmFwaENvbXBvbmVudCxcbiAgICAgICdpc0JpbGxib2FyZCdcbiAgICApO1xuXG4gICAgY29uc3QgYWFiYiA9IG1lc2guQUFCQjtcbiAgICBjb25zdCBpc0FhYmJWYWxpZCA9ICFhYWJiLmlzVmFuaWxsYSgpO1xuICAgIGNvbnN0IG1pblBvaW50ID0gYWFiYi5taW5Qb2ludC5fdjtcbiAgICBjb25zdCBtYXhQb2ludCA9IGFhYmIubWF4UG9pbnQuX3Y7XG4gICAgY29uc3QgY3ggPSAobWluUG9pbnRbMF0gKyBtYXhQb2ludFswXSkgKiAwLjU7XG4gICAgY29uc3QgY3kgPSAobWluUG9pbnRbMV0gKyBtYXhQb2ludFsxXSkgKiAwLjU7XG4gICAgY29uc3QgY3ogPSAobWluUG9pbnRbMl0gKyBtYXhQb2ludFsyXSkgKiAwLjU7XG4gICAgY29uc3QgZXggPSAobWF4UG9pbnRbMF0gLSBtaW5Qb2ludFswXSkgKiAwLjU7XG4gICAgY29uc3QgZXkgPSAobWF4UG9pbnRbMV0gLSBtaW5Qb2ludFsxXSkgKiAwLjU7XG4gICAgY29uc3QgZXogPSAobWF4UG9pbnRbMl0gLSBtaW5Qb2ludFsyXSkgKiAwLjU7XG5cbiAgICBjb25zdCB1MzIgPSB0aGlzLl9fcmVjb3Jkc1UzMjtcbiAgICBjb25zdCBmMzIgPSB0aGlzLl9fcmVjb3Jkc0YzMjtcbiAgICBjb25zdCBlbnRpdGllcyA9IG1lc2gubWVzaEVudGl0aWVzSW5uZXI7XG4gICAgY29uc3QgZGVmb3JtZXIgPSB0aGlzLl9fZGVmb3JtZXI7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBncm91cC5pbnN0YW5jZUNvdW50OyBpKyspIHtcbiAgICAgIGNvbnN0IHIgPSAoZ3JvdXAucmFuZ2VCYXNlICsgaSkgKiBSZWNvcmRXb3JkU2l6ZTtcbiAgICAgIGNvbnN0IHNpZCA9IGVudGl0eUluZm9bNCAqIGldO1xuICAgICAgY29uc3QgYnVmZmVyVmlld0luZGV4ID0gTWF0aC5mbG9vcihzaWQgLyBjb3VudFBlckJ1ZmZlclZpZXcpO1xuICAgICAgY29uc3QgaW5kZXhJbkJ1ZmZlclZpZXcgPSBzaWQgJSBjb3VudFBlckJ1ZmZlclZpZXc7XG4gICAgICB1MzJbcl0gPSBzaWQ7XG4gICAgICB1MzJbciArIDFdID0gZW50aXR5SW5mb1s0ICogaSArIDFdO1xuICAgICAgdTMyW3IgKyAyXSA9IGVudGl0eUluZm9bNCAqIGkgKyAyXTtcbiAgICAgIC8vIDEgKyB0aGUgZmlyc3QgZGVmb3JtZWQgdmVydGV4IG9mIHRoZSBpbnN0YW5jZSwgcmVhZCBieSBwcm9jZXNzR2VvbWV0cnkgKDA6IGRlZm9ybWVkIGluIHRoZSB2ZXJ0ZXggc2hhZGVyKS5cbiAgICAgIHUzMltyICsgM10gPSBkZWZvcm0gIT09IHVuZGVmaW5lZCA/IGRlZm9ybWVyLmdldEluc3RhbmNlRGVmb3JtZWRCYXNlKGRlZm9ybSwgaSkgKyAxIDogZW50aXR5SW5mb1s0ICogaSArIDNdO1xuICAgICAgZjMyW3IgKyA0XSA9IGN4O1xuICAgICAgZjMyW3IgKyA1XSA9IGN5O1xuICAgICAgZjMyW3IgKyA2XSA9IGN6O1xuICAgICAgdTMyW3IgKyA3XSA9ICh3b3JsZE1hdHJpeE9mZnNldHNbYnVmZmVyVmlld0luZGV4XSA/PyAwKSArIDQgKiBpbmRleEluQnVmZmVyVmlldztcbiAgICAgIGYzMltyICsgOF0gPSBleDtcbiAgICAgIGYzMltyICsgOV0gPSBleTtcbiAgICAgIGYzMltyICsgMTBdID0gZXo7XG4gICAgICB1MzJbciArIDExXSA9IChpc1Zpc2libGVPZmZzZXRzW2J1ZmZlclZpZXdJbmRleF0gPz8gMCkgKiA0ICsgaW5kZXhJbkJ1ZmZlclZpZXc7XG4gICAgICB1MzJbciArIDEyXSA9IChpc0JpbGxib2FyZE9mZnNldHNbYnVmZmVyVmlld0luZGV4XSA/PyAwKSAqIDQgKyBpbmRleEluQnVmZmVyVmlldztcbiAgICAgIC8vIFRoZSBzYW1lIGV4Y2VwdGlvbiBhcyB0aGUgQ1BVIGN1bGxpbmcgKE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2N1bGxpbmdXaXRoVmlld0ZydXN0dW0pLlxuICAgICAgY29uc3QgaXNCYWNrZ3JvdW5kQXNzZXQgPSBlbnRpdGllc1tpXT8uZ2V0VGFnVmFsdWUoJ3R5cGUnKSA9PT0gJ2JhY2tncm91bmQtYXNzZXRzJztcbiAgICAgIGlmIChkZWZvcm0gIT09IHVuZGVmaW5lZCkge1xuICAgICAgICAvLyBUaGUgYm91bmRpbmcgYm94IG9mIHRoZSBkZWZvcm1lZCB2ZXJ0aWNlcyBpcyBjb21wdXRlZCBvbiB0aGUgR1BVLlxuICAgICAgICB1MzJbciArIDEzXSA9IEZsYWdEZWZvcm1lZCB8IChpc0JhY2tncm91bmRBc3NldCA/IEZsYWdBbHdheXNWaXNpYmxlIDogMCk7XG4gICAgICAgIHUzMltyICsgMTRdID0gZGVmb3JtZXIuZ2V0SW5zdGFuY2VCb3VuZHNTbG90KGRlZm9ybSwgaSk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICB1MzJbciArIDEzXSA9ICFpc0FhYmJWYWxpZCB8fCBpc0JhY2tncm91bmRBc3NldCA/IEZsYWdBbHdheXNWaXNpYmxlIDogMDtcbiAgICAgICAgdTMyW3IgKyAxNF0gPSAwO1xuICAgICAgfVxuICAgICAgdTMyW3IgKyAxNV0gPSAwO1xuICAgIH1cbiAgICB0aGlzLl9fcmVjb3Jkc0RpcnR5LmFkZChncm91cC5yYW5nZUJhc2UsIGdyb3VwLnJhbmdlQmFzZSArIGdyb3VwLmluc3RhbmNlQ291bnQpO1xuICB9XG5cbiAgcHJpdmF0ZSBfX2dldE9yQ3JlYXRlVmlldyhlbmdpbmU6IEVuZ2luZSwgY2FtZXJhU0lEOiBudW1iZXIpOiBudW1iZXIge1xuICAgIGlmIChjYW1lcmFTSUQgPCAwKSB7XG4gICAgICByZXR1cm4gLTE7XG4gICAgfVxuICAgIGNvbnN0IGNhbWVyYSA9IGVuZ2luZS5jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudChDYW1lcmFDb21wb25lbnQsIGNhbWVyYVNJRCkgYXMgQ2FtZXJhQ29tcG9uZW50IHwgdW5kZWZpbmVkO1xuICAgIGlmIChjYW1lcmEgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIC0xO1xuICAgIH1cbiAgICBsZXQgdmlld0luZGV4ID0gdGhpcy5fX3ZpZXdJbmRleE9mQ2FtZXJhLmdldChjYW1lcmEpO1xuICAgIGlmICh2aWV3SW5kZXggPT09IHVuZGVmaW5lZCkge1xuICAgICAgdmlld0luZGV4ID0gdGhpcy5fX3ZpZXdzLmxlbmd0aDtcbiAgICAgIHRoaXMuX192aWV3cy5wdXNoKHsgY2FtZXJhIH0pO1xuICAgICAgdGhpcy5fX3ZpZXdJbmRleE9mQ2FtZXJhLnNldChjYW1lcmEsIHZpZXdJbmRleCk7XG4gICAgfVxuICAgIHJldHVybiB2aWV3SW5kZXg7XG4gIH1cblxuICAvKipcbiAgICogQ29tcHV0ZXMgdGhlIGZydXN0YSBvZiB0aGUgdmlld3MgZnJvbSB0aGVpciBjYW1lcmFzIGFuZCB1cGxvYWRzIHRoZW0gd2hlbiB0aGV5IGNoYW5nZWQuXG4gICAqIEByZXR1cm5zIFRydWUgd2hlbiBhIHZpZXcgY2hhbmdlZFxuICAgKi9cbiAgcHJpdmF0ZSBfX3VwZGF0ZVZpZXdzKCk6IGJvb2xlYW4ge1xuICAgIGNvbnN0IHZpZXdzID0gdGhpcy5fX3ZpZXdzO1xuICAgIGNvbnN0IHZpZXdDb3VudCA9IHZpZXdzLmxlbmd0aDtcbiAgICBpZiAodmlld0NvdW50ID09PSAwKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGxldCByZXNpemVkID0gZmFsc2U7XG4gICAgaWYgKHRoaXMuX192aWV3c0J1ZmZlciA9PSBudWxsIHx8IHRoaXMuX192aWV3c0NhcGFjaXR5IDwgdmlld0NvdW50KSB7XG4gICAgICB0aGlzLl9fdmlld3NCdWZmZXI/LmRlc3Ryb3koKTtcbiAgICAgIHRoaXMuX192aWV3c0NhcGFjaXR5ID0gTWF0aC5tYXgoOCwgdGhpcy5fX3ZpZXdzQ2FwYWNpdHkgKiAyLCB2aWV3Q291bnQpO1xuICAgICAgdGhpcy5fX3ZpZXdzQnVmZmVyID0gdGhpcy5fX2RldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgICBsYWJlbDogJ0dwdUN1bGxpbmcudmlld3MnLFxuICAgICAgICBzaXplOiB0aGlzLl9fdmlld3NDYXBhY2l0eSAqIFZpZXdCeXRlU2l6ZSxcbiAgICAgICAgdXNhZ2U6IEdQVUJ1ZmZlclVzYWdlLlNUT1JBR0UgfCBHUFVCdWZmZXJVc2FnZS5DT1BZX0RTVCxcbiAgICAgIH0pO1xuICAgICAgdGhpcy5fX3ZpZXdzRjMyID0gbmV3IEZsb2F0MzJBcnJheSh0aGlzLl9fdmlld3NDYXBhY2l0eSAqIFZpZXdXb3JkU2l6ZSk7XG4gICAgICB0aGlzLl9fdXBsb2FkZWRWaWV3c0YzMiA9IG5ldyBGbG9hdDMyQXJyYXkodGhpcy5fX3ZpZXdzQ2FwYWNpdHkgKiBWaWV3V29yZFNpemUpO1xuICAgICAgdGhpcy5fX3Bhc3Nlcy5jdWxsLmJpbmRHcm91cCA9IHVuZGVmaW5lZDtcbiAgICAgIHJlc2l6ZWQgPSB0cnVlO1xuICAgIH1cbiAgICBjb25zdCBkYXRhID0gdGhpcy5fX3ZpZXdzRjMyO1xuICAgIGZvciAobGV0IHYgPSAwOyB2IDwgdmlld0NvdW50OyB2KyspIHtcbiAgICAgIGNvbnN0IGNhbWVyYSA9IHZpZXdzW3ZdLmNhbWVyYTtcbiAgICAgIGNvbnN0IGJhc2UgPSB2ICogVmlld1dvcmRTaXplO1xuICAgICAgaWYgKCFjYW1lcmEuX2lzQWxpdmUpIHtcbiAgICAgICAgLy8gQSBkZWFkIGNhbWVyYSBkb2VzIG5vdCBjdWxsIChpdHMgYnVuZGxlcyBhcmUgZHJvcHBlZCB3aXRoIHRoZSBjYW1lcmEpLlxuICAgICAgICBkYXRhW2Jhc2VdID0gMDtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjYW1lcmEudXBkYXRlRnJ1c3R1bSgpO1xuICAgICAgY29uc3QgZnJ1c3R1bSA9IGNhbWVyYS5mcnVzdHVtO1xuICAgICAgZGF0YVtiYXNlXSA9IDE7XG4gICAgICBkYXRhW2Jhc2UgKyAxXSA9IDA7XG4gICAgICBkYXRhW2Jhc2UgKyAyXSA9IDA7XG4gICAgICBkYXRhW2Jhc2UgKyAzXSA9IDA7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IDY7IGkrKykge1xuICAgICAgICBjb25zdCBwbGFuZSA9IGZydXN0dW0uZ2V0UGxhbmUoaSkuX3Y7XG4gICAgICAgIGNvbnN0IHAgPSBiYXNlICsgNCArIGkgKiA0O1xuICAgICAgICBkYXRhW3BdID0gcGxhbmVbMF07XG4gICAgICAgIGRhdGFbcCArIDFdID0gcGxhbmVbMV07XG4gICAgICAgIGRhdGFbcCArIDJdID0gcGxhbmVbMl07XG4gICAgICAgIGRhdGFbcCArIDNdID0gcGxhbmVbM107XG4gICAgICB9XG4gICAgICBjb25zdCBjb3JuZXJzID0gZnJ1c3R1bS5jb3JuZXJzO1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCA4OyBpKyspIHtcbiAgICAgICAgY29uc3QgY29ybmVyID0gY29ybmVyc1tpXS5fdjtcbiAgICAgICAgY29uc3QgcCA9IGJhc2UgKyAyOCArIGkgKiA0O1xuICAgICAgICBkYXRhW3BdID0gY29ybmVyWzBdO1xuICAgICAgICBkYXRhW3AgKyAxXSA9IGNvcm5lclsxXTtcbiAgICAgICAgZGF0YVtwICsgMl0gPSBjb3JuZXJbMl07XG4gICAgICAgIGRhdGFbcCArIDNdID0gMTtcbiAgICAgIH1cbiAgICB9XG4gICAgY29uc3QgdXNlZExlbmd0aCA9IHZpZXdDb3VudCAqIFZpZXdXb3JkU2l6ZTtcbiAgICBjb25zdCB1cGxvYWRlZCA9IHRoaXMuX191cGxvYWRlZFZpZXdzRjMyO1xuICAgIGxldCBjaGFuZ2VkID0gcmVzaXplZDtcbiAgICBpZiAoIWNoYW5nZWQpIHtcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgdXNlZExlbmd0aDsgaSsrKSB7XG4gICAgICAgIGlmIChkYXRhW2ldICE9PSB1cGxvYWRlZFtpXSkge1xuICAgICAgICAgIGNoYW5nZWQgPSB0cnVlO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICAgIGlmIChjaGFuZ2VkKSB7XG4gICAgICB0aGlzLl9fZGV2aWNlLnF1ZXVlLndyaXRlQnVmZmVyKHRoaXMuX192aWV3c0J1ZmZlciEsIDAsIGRhdGEsIDAsIHVzZWRMZW5ndGgpO1xuICAgICAgdXBsb2FkZWQuc2V0KGRhdGEuc3ViYXJyYXkoMCwgdXNlZExlbmd0aCkpO1xuICAgIH1cbiAgICByZXR1cm4gY2hhbmdlZDtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUFBLFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMsMkJBQTJCO0FBQ3BDLFNBQVMsaUJBQWlCO0FBQzFCLFNBQVMsWUFBWTtBQUlyQixTQUFTLGtCQUFrQjtBQUMzQjtBQUFBLEVBRUU7QUFBQSxFQUVBO0FBQUEsT0FDSztBQUVQLFNBQVMsZ0JBQWdCLGNBQWMsa0JBQWtCLG1CQUFtQjtBQUM1RSxTQUFxQyw0QkFBNEI7QUFFakUsSUFBTSxnQkFBZ0I7QUFDdEIsSUFBTSw0QkFBNEI7QUFFbEMsSUFBTSxpQkFBaUI7QUFDdkIsSUFBTSxpQkFBaUIsaUJBQWlCO0FBRXhDLElBQU0sZ0JBQWdCO0FBRXRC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QUFDO0FBQ3JCLGFBQUssSUFBSSxDQUFDLElBQUksTUFBTSxDQUFDO0FBQ3JCLGFBQUssSUFBSSxDQUFDLElBQUksTUFBTSxDQUFDO0FBQUEsTUFDdkI7QUFDQSxZQUFNLFVBQVUsUUFBUTtBQUN4QixlQUFTLElBQUksR0FBRyxJQUFJLEdBQUcsS0FBSztBQUMxQixjQUFNLFNBQVMsUUFBUSxDQUFDLEVBQUU7QUFDMUIsY0FBTSxJQUFJLE9BQU8sS0FBSyxJQUFJO0FBQzFCLGFBQUssQ0FBQyxJQUFJLE9BQU8sQ0FBQztBQUNsQixhQUFLLElBQUksQ0FBQyxJQUFJLE9BQU8sQ0FBQztBQUN0QixhQUFLLElBQUksQ0FBQyxJQUFJLE9BQU8sQ0FBQztBQUN0QixhQUFLLElBQUksQ0FBQyxJQUFJO0FBQUEsTUFDaEI7QUFBQSxJQUNGO0FBQ0EsVUFBTSxhQUFhLFlBQVk7QUFDL0IsVUFBTSxXQUFXLEtBQUtDO0FBQ3RCLFFBQUksVUFBVTtBQUNkLFFBQUksQ0FBQyxTQUFTO0FBQ1osZUFBUyxJQUFJLEdBQUcsSUFBSSxZQUFZLEtBQUs7QUFDbkMsWUFBSSxLQUFLLENBQUMsTUFBTSxTQUFTLENBQUMsR0FBRztBQUMzQixvQkFBVTtBQUNWO0FBQUEsUUFDRjtBQUFBLE1BQ0Y7QUFBQSxJQUNGO0FBQ0EsUUFBSSxTQUFTO0FBQ1gsV0FBS1ksR0FBUyxNQUFNLFlBQVksS0FBS3lCLElBQWdCLEdBQUcsTUFBTSxHQUFHLFVBQVU7QUFDM0UsZUFBUyxJQUFJLEtBQUssU0FBUyxHQUFHLFVBQVUsQ0FBQztBQUFBLElBQzNDO0FBQ0EsV0FBTztBQUFBLEVBQ1Q7QUFDRjsiLAogICJuYW1lcyI6IFsiX19wYXJhbXNBcnJheSIsICJfX3ZpZXdzQ2FwYWNpdHkiLCAiX192aWV3c0YzMiIsICJfX3VwbG9hZGVkVmlld3NGMzIiLCAiX19yZWNvcmRzRGlydHkiLCAiX19ncm91cHNEaXJ0eSIsICJfX2RyYXdHcm91cHNEaXJ0eSIsICJfX2FyZ3NEaXJ0eSIsICJfX2NodW5rc0RpcnR5IiwgIl9fZ3JvdXBWZXJ0ZXhSYW5nZXMiLCAiX192aWV3cyIsICJfX3ZpZXdJbmRleE9mQ2FtZXJhIiwgIl9faW5wdXRzRGlydHkiLCAiX19sYXN0UG9zaXRpb25VcGRhdGVWZXJzaW9uIiwgIl9fbGFzdEVuY29kZWRSZWdpc3RyeVZlcnNpb24iLCAiX19kZXZpY2UiLCAiX19yZWdpc3RyeSIsICJfX2RlZm9ybWVyIiwgIl9fcGFzc2VzIiwgIl9fcGFyYW1zQnVmZmVyIiwgIl9fY3JlYXRlVGFibGVzIiwgIl9fZ2V0T3JDcmVhdGVWaWV3IiwgIl9fdmlzaWJsZUlkc0J1ZmZlciIsICJfX3dyaXRlR3JvdXAiLCAiX19hcmdzVTMyIiwgIl9fZHJhd0dyb3Vwc1UzMiIsICJfX2FyZ3NCdWZmZXIiLCAiX191cGRhdGVWaWV3cyIsICJfX3JlZnJlc2hDaGFuZ2VkQm91bmRzIiwgIl9fY3VsbEJpbmRHcm91cFN0b3JhZ2VCdWZmZXIiLCAiX191cGxvYWREaXJ0eSIsICJfX3JlY29yZHNCdWZmZXIiLCAiX19yZWNvcmRzVTMyIiwgIl9fZ3JvdXBzQnVmZmVyIiwgIl9fZ3JvdXBzVTMyIiwgIl9fY2h1bmtzQnVmZmVyIiwgIl9fY2h1bmtzVTMyIiwgIl9fZHJhd0dyb3Vwc0J1ZmZlciIsICJfX2N1bGxCaW5kR3JvdXBCb3VuZHNCdWZmZXIiLCAiX19jcmVhdGVCaW5kR3JvdXAiLCAiX192aWV3c0J1ZmZlciIsICJfX3NjcmF0Y2hJZHNCdWZmZXIiLCAiX19jaHVua0NvdW50c0J1ZmZlciIsICJfX2NodW5rT2Zmc2V0c0J1ZmZlciIsICJfX3Zpc2libGVDb3VudHNCdWZmZXIiLCAiX19nZXRHcm93bkNhcGFjaXRpZXMiLCAiX19kZXN0cm95VGFibGVzIiwgIl9fcmVjb3Jkc0FycmF5QnVmZmVyIiwgIl9fcmVjb3Jkc0YzMiIsICJfX3Jlc2V0QmluZEdyb3VwcyJdCn0K
