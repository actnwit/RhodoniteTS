// src/webgpu/draw/WebGpuBindGroups.ts
import { CompositionType } from "../../foundation/definitions/CompositionType.js";
import { ShaderSemantics } from "../../foundation/definitions/ShaderSemantics.js";
import { Is } from "../../foundation/misc/Is.js";
import { CubeTexture } from "../../foundation/textures/CubeTexture.js";
import { RenderTargetTexture2DArray } from "../../foundation/textures/RenderTargetTexture2DArray.js";
import { RenderTargetTextureCube } from "../../foundation/textures/RenderTargetTextureCube.js";
import { TextureArray } from "../../foundation/textures/TextureArray.js";
var WebGpuBindGroups = class {
  constructor(resources) {
    this.qH = "";
    /** The buffers bound by `__bindGroupStorageBuffer`, used to detect when it must be recreated. */
    this.kH = [];
    this.iH = /* @__PURE__ */ new Map();
    this.tH = /* @__PURE__ */ new Map();
    /** Group 1 (textures), keyed by layout and bound texture views. */
    this.lH = /* @__PURE__ */ new Map();
    /** Group 2 (samplers), keyed by layout and bound samplers. */
    this.mH = /* @__PURE__ */ new Map();
    /** Views created for dummy textures when a texture has no view yet, by texture and dimension. */
    this.uH = /* @__PURE__ */ new WeakMap();
    /** Identifiers of GPU objects used to build cache keys. */
    this.vH = /* @__PURE__ */ new WeakMap();
    this.yH = 0;
    this.hH = {
      count: 0,
      slots: [],
      dimensions: [],
      visibilities: [],
      views: [],
      samplers: []
    };
    this.VC = resources;
  }
  get PG() {
    return this.VC.getDeviceWrapper();
  }
  QG(handle) {
    return this.VC.getResource(handle);
  }
  get fH() {
    return this.VC.getStorageBuffers();
  }
  get zH() {
    return this.VC.getDrawParameters();
  }
  aH() {
    this.VC.clearRenderBundleCache();
  }
  /**
   * Clears the bind groups cached for the deleted textures and the group 0 bind group.
   */
  clearCache() {
    this.lH.clear();
    this.mH.clear();
    this.gH = void 0;
    this.kH.length = 0;
  }
  /**
   * Whether the group 0 bind group binds other buffers than the current storage and morph buffers
   * (for example after WebGpuStorageBuffers replaced one of them).
   */
  isStorageBindGroupStale() {
    const buffers = this.kH;
    return this.gH != null && (buffers[0] !== this.fH.getStorageBuffer() || buffers[1] !== this.fH.getStorageBlendShapeBuffer() || buffers[2] !== this.fH.getUniformMorphOffsetsBuffer() || buffers[3] !== this.fH.getUniformMorphWeightsBuffer() || buffers[4] !== this.nH());
  }
  /**
   * Returns a stable identifier of a GPU object for cache keys.
   */
  xH(obj) {
    let id = this.vH.get(obj);
    if (id === void 0) {
      id = ++this.yH;
      this.vH.set(obj, id);
    }
    return id;
  }
  /**
   * Returns the bind group layout for the given descriptor, shared by every bind group and pipeline
   * layout with the same descriptor.
   */
  oH(key, entries) {
    let layout = this.iH.get(key);
    if (layout == null) {
      layout = this.PG.gpuDevice.createBindGroupLayout({ entries });
      this.iH.set(key, layout);
    }
    return layout;
  }
  /**
   * Returns the view of a dummy texture with the given dimension. The view is created once per texture.
   */
  AH(gpuTexture, dimension) {
    let views = this.uH.get(gpuTexture);
    if (views == null) {
      views = /* @__PURE__ */ new Map();
      this.uH.set(gpuTexture, views);
    }
    let view = views.get(dimension);
    if (view == null) {
      view = dimension === "2d" ? gpuTexture.createView() : gpuTexture.createView({ dimension });
      views.set(dimension, view);
    }
    return view;
  }
  /**
   * The buffer bound at group 0, binding 4: the vertices deformed by the GPU culling, or a dummy buffer without it.
   */
  nH() {
    var _a, _b, _c;
    const deformedVerticesBuffer = (_a = this.VC.getGpuCulling()) == null ? void 0 : _a.deformedVerticesBuffer;
    if (deformedVerticesBuffer != null) {
      return deformedVerticesBuffer;
    }
    (_c = this[_b = "sH"]) != null ? _c : this[_b] = this.PG.gpuDevice.createBuffer({
      size: 32,
      usage: GPUBufferUsage.STORAGE
    });
    return this.sH;
  }
  /**
   * Returns the group 0 bind group (storage buffer, blend shape buffer, morph uniform buffers, deformed vertices).
   * It is recreated only when one of those buffers is replaced.
   */
  BH() {
    var _a, _b;
    const buffers = this.kH;
    if (this.gH != null && buffers[0] === this.fH.getStorageBuffer() && buffers[1] === this.fH.getStorageBlendShapeBuffer() && buffers[2] === this.fH.getUniformMorphOffsetsBuffer() && buffers[3] === this.fH.getUniformMorphWeightsBuffer() && buffers[4] === this.nH()) {
      return this.gH;
    }
    buffers[0] = this.fH.getStorageBuffer();
    buffers[1] = this.fH.getStorageBlendShapeBuffer();
    buffers[2] = this.fH.getUniformMorphOffsetsBuffer();
    buffers[3] = this.fH.getUniformMorphWeightsBuffer();
    buffers[4] = this.nH();
    const gpuDevice = this.PG.gpuDevice;
    const visibility = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
    const entries = [];
    const layoutEntries = [];
    let layoutKey = "";
    const storageBuffer = this.fH.getStorageBuffer();
    if (storageBuffer != null) {
      entries.push({ binding: 0, resource: { buffer: storageBuffer } });
      layoutEntries.push({ binding: 0, buffer: { type: "read-only-storage" }, visibility });
      layoutKey += "s";
    }
    let blendShapeBuffer = this.fH.getStorageBlendShapeBuffer();
    if (blendShapeBuffer == null) {
      (_b = this[_a = "rH"]) != null ? _b : this[_a] = gpuDevice.createBuffer({
        size: 16,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.STORAGE
      });
      blendShapeBuffer = this.rH;
    }
    entries.push({ binding: 1, resource: { buffer: blendShapeBuffer } });
    layoutEntries.push({ binding: 1, buffer: { type: "read-only-storage" }, visibility });
    layoutKey += "b";
    const morphOffsetsBuffer = this.fH.getUniformMorphOffsetsBuffer();
    if (morphOffsetsBuffer != null) {
      entries.push({ binding: 2, resource: { buffer: morphOffsetsBuffer } });
      layoutEntries.push({ binding: 2, buffer: { type: "uniform" }, visibility });
      layoutKey += "o";
    }
    const morphWeightsBuffer = this.fH.getUniformMorphWeightsBuffer();
    if (morphWeightsBuffer != null) {
      entries.push({ binding: 3, resource: { buffer: morphWeightsBuffer } });
      layoutEntries.push({ binding: 3, buffer: { type: "uniform" }, visibility });
      layoutKey += "w";
    }
    entries.push({ binding: 4, resource: { buffer: buffers[4] } });
    layoutEntries.push({ binding: 4, buffer: { type: "read-only-storage" }, visibility: GPUShaderStage.VERTEX });
    layoutKey += "d";
    layoutKey = `storage:${layoutKey}`;
    const layout = this.oH(layoutKey, layoutEntries);
    this.gH = gpuDevice.createBindGroup({ layout, entries });
    this.pH = layout;
    this.qH = layoutKey;
    this.aH();
    return this.gH;
  }
  /**
   * Appends a texture binding and its sampler to `__textureSamplerBindings`.
   */
  jH(slot, dimension, visibility, view, sampler) {
    const bindings = this.hH;
    const i = bindings.count++;
    bindings.slots[i] = slot;
    bindings.dimensions[i] = dimension;
    bindings.visibilities[i] = visibility;
    bindings.views[i] = view;
    bindings.samplers[i] = sampler;
  }
  /**
   * Collects the textures and samplers bound by a material into `__textureSamplerBindings`.
   * The IBL cube maps come from the mesh renderer component, not from the material.
   */
  CH(engine, material, diffuseCubeMap, specularCubeMap, sheenCubeMap) {
    this.hH.count = 0;
    const resources = { get: (handle) => this.QG(handle) };
    const visibility = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
    const dummyTextures = engine.dummyTextures;
    for (const value of material._autoTextureFieldVariablesOnly.values()) {
      const info = value.info;
      if (info.semantic === "diffuseEnvTexture" || info.semantic === "specularEnvTexture" || info.semantic === "sheenEnvTexture") {
        continue;
      }
      if (!CompositionType.isTexture(info.compositionType)) {
        continue;
      }
      const slot = value.value[0];
      const texture = value.value[1];
      const sampler = value.value[2];
      let dimension = "2d";
      if (texture instanceof CubeTexture || texture instanceof RenderTargetTextureCube) {
        dimension = "cube";
      } else if (texture instanceof TextureArray || texture instanceof RenderTargetTexture2DArray) {
        dimension = "2d-array";
      }
      let gpuTextureView = resources.get(texture._textureViewResourceUid);
      if (gpuTextureView == null) {
        const dummyTexture = dimension === "cube" ? dummyTextures.dummyBlackCubeTexture : dummyTextures.dummyWhiteTexture;
        const gpuTexture = resources.get(dummyTexture._textureResourceUid);
        gpuTextureView = this.AH(gpuTexture, dimension);
      }
      if (!sampler.created) {
        sampler.create();
      }
      const gpuSampler = resources.get(sampler._samplerResourceUid);
      this.jH(slot, dimension, visibility, gpuTextureView, gpuSampler);
    }
    const dummyCubeTexture = dummyTextures.dummyBlackCubeTexture;
    const dummyCubeTextureView = () => resources.get(dummyCubeTexture._textureViewResourceUid);
    const dummyCubeSampler = () => resources.get(dummyCubeTexture._samplerResourceUid);
    const diffuseEnvValue = material.getTextureParameter(ShaderSemantics.DiffuseEnvTexture.str);
    if (Is.exist(diffuseEnvValue)) {
      const view = resources.get(Is.exist(diffuseCubeMap) ? diffuseCubeMap._textureViewResourceUid : -1);
      const sampler = resources.get(Is.exist(diffuseCubeMap) ? diffuseCubeMap._samplerResourceUid : -1);
      this.jH(
        diffuseEnvValue[0],
        "cube",
        visibility,
        view != null ? view : dummyCubeTextureView(),
        sampler != null ? sampler : dummyCubeSampler()
      );
    }
    const specularEnvValue = material.getTextureParameter(ShaderSemantics.SpecularEnvTexture.str);
    if (Is.exist(specularEnvValue)) {
      const view = resources.get(Is.exist(specularCubeMap) ? specularCubeMap._textureViewResourceUid : -1);
      const sampler = resources.get(Is.exist(specularCubeMap) ? specularCubeMap._samplerResourceUid : -1);
      this.jH(
        specularEnvValue[0],
        "cube",
        visibility,
        view != null ? view : dummyCubeTextureView(),
        sampler != null ? sampler : dummyCubeSampler()
      );
    }
    const sheenEnvValue = material.getTextureParameter(ShaderSemantics.SheenEnvTexture.str);
    if (Is.exist(sheenEnvValue)) {
      const sheenSource = Is.exist(sheenCubeMap) ? sheenCubeMap : specularCubeMap;
      const view = Is.exist(sheenSource) ? resources.get(sheenSource._textureViewResourceUid) : void 0;
      const sampler = Is.exist(sheenSource) ? resources.get(sheenSource._samplerResourceUid) : void 0;
      this.jH(
        sheenEnvValue[0],
        "cube",
        GPUShaderStage.FRAGMENT,
        view != null ? view : dummyCubeTextureView(),
        sampler != null ? sampler : dummyCubeSampler()
      );
    }
  }
  /**
   * Returns the bind groups and the pipeline layout for drawing with a material.
   *
   * The texture (group 1) and sampler (group 2) bind groups are looked up by the resources they bind,
   * so materials binding the same textures and samplers share them. They do not depend on the render
   * pipeline, so a pipeline can be recreated without recreating bind groups and vice versa.
   */
  getDrawBindGroups(engine, material, diffuseCubeMap, specularCubeMap, sheenCubeMap) {
    const storage = this.BH();
    this.CH(engine, material, diffuseCubeMap, specularCubeMap, sheenCubeMap);
    const bindings = this.hH;
    let textureLayoutKey = "texture:";
    let samplerLayoutKey = "sampler:";
    let textureResourceKey = "";
    let samplerResourceKey = "";
    for (let i = 0; i < bindings.count; i++) {
      textureLayoutKey += `${bindings.slots[i]}/${bindings.dimensions[i]}/${bindings.visibilities[i]},`;
      samplerLayoutKey += `${bindings.slots[i]}/${bindings.visibilities[i]},`;
      textureResourceKey += `${this.xH(bindings.views[i])},`;
      samplerResourceKey += `${this.xH(bindings.samplers[i])},`;
    }
    const textureBindGroupKey = `${textureLayoutKey}|${textureResourceKey}`;
    let texture = this.lH.get(textureBindGroupKey);
    const textureLayout = this.DH(textureLayoutKey);
    if (texture == null) {
      const entries = [];
      for (let i = 0; i < bindings.count; i++) {
        entries.push({ binding: bindings.slots[i], resource: bindings.views[i] });
      }
      texture = this.PG.gpuDevice.createBindGroup({ layout: textureLayout, entries });
      this.lH.set(textureBindGroupKey, texture);
    }
    const samplerBindGroupKey = `${samplerLayoutKey}|${samplerResourceKey}`;
    let sampler = this.mH.get(samplerBindGroupKey);
    const samplerLayout = this.EH(samplerLayoutKey);
    if (sampler == null) {
      const entries = [];
      for (let i = 0; i < bindings.count; i++) {
        entries.push({ binding: bindings.slots[i], resource: bindings.samplers[i] });
      }
      sampler = this.PG.gpuDevice.createBindGroup({ layout: samplerLayout, entries });
      this.mH.set(samplerBindGroupKey, sampler);
    }
    const pipelineLayoutKey = `${this.qH}#${textureLayoutKey}#${samplerLayoutKey}`;
    let pipelineLayout = this.tH.get(pipelineLayoutKey);
    if (pipelineLayout == null) {
      pipelineLayout = this.PG.gpuDevice.createPipelineLayout({
        bindGroupLayouts: [
          this.pH,
          textureLayout,
          samplerLayout,
          this.zH.getBindGroupLayout()
        ]
      });
      this.tH.set(pipelineLayoutKey, pipelineLayout);
    }
    let result = this.wH;
    if (result == null) {
      result = { storage, texture, sampler, pipelineLayout, pipelineLayoutKey };
      this.wH = result;
    } else {
      result.storage = storage;
      result.texture = texture;
      result.sampler = sampler;
      result.pipelineLayout = pipelineLayout;
      result.pipelineLayoutKey = pipelineLayoutKey;
    }
    return result;
  }
  DH(layoutKey) {
    const cached = this.iH.get(layoutKey);
    if (cached != null) {
      return cached;
    }
    const bindings = this.hH;
    const entries = [];
    for (let i = 0; i < bindings.count; i++) {
      entries.push({
        binding: bindings.slots[i],
        texture: { viewDimension: bindings.dimensions[i] },
        visibility: bindings.visibilities[i]
      });
    }
    return this.oH(layoutKey, entries);
  }
  EH(layoutKey) {
    const cached = this.iH.get(layoutKey);
    if (cached != null) {
      return cached;
    }
    const bindings = this.hH;
    const entries = [];
    for (let i = 0; i < bindings.count; i++) {
      entries.push({
        binding: bindings.slots[i],
        sampler: { type: "filtering" },
        visibility: bindings.visibilities[i]
      });
    }
    return this.oH(layoutKey, entries);
  }
};
export {
  WebGpuBindGroups
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdwdS9kcmF3L1dlYkdwdUJpbmRHcm91cHMudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7IENvbXBvc2l0aW9uVHlwZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvQ29tcG9zaXRpb25UeXBlJztcbmltcG9ydCB7IFNoYWRlclNlbWFudGljcyB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvU2hhZGVyU2VtYW50aWNzJztcbmltcG9ydCB0eXBlIHsgTWF0ZXJpYWwgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL21hdGVyaWFscy9jb3JlL01hdGVyaWFsJztcbmltcG9ydCB7IElzIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9taXNjL0lzJztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB0eXBlIHsgQWJzdHJhY3RUZXh0dXJlIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi90ZXh0dXJlcy9BYnN0cmFjdFRleHR1cmUnO1xuaW1wb3J0IHsgQ3ViZVRleHR1cmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3RleHR1cmVzL0N1YmVUZXh0dXJlJztcbmltcG9ydCB7IFJlbmRlclRhcmdldFRleHR1cmUyREFycmF5IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi90ZXh0dXJlcy9SZW5kZXJUYXJnZXRUZXh0dXJlMkRBcnJheSc7XG5pbXBvcnQgeyBSZW5kZXJUYXJnZXRUZXh0dXJlQ3ViZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vdGV4dHVyZXMvUmVuZGVyVGFyZ2V0VGV4dHVyZUN1YmUnO1xuaW1wb3J0IHR5cGUgeyBTYW1wbGVyIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi90ZXh0dXJlcy9TYW1wbGVyJztcbmltcG9ydCB7IFRleHR1cmVBcnJheSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vdGV4dHVyZXMvVGV4dHVyZUFycmF5JztcbmltcG9ydCB0eXBlIHsgV2ViR1BVUmVzb3VyY2VIYW5kbGUgfSBmcm9tICcuLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgdHlwZSB7IFdlYkdwdVN0b3JhZ2VCdWZmZXJzIH0gZnJvbSAnLi4vYnVmZmVycy9XZWJHcHVTdG9yYWdlQnVmZmVycyc7XG5pbXBvcnQgdHlwZSB7IFdlYkdwdURldmljZVdyYXBwZXIgfSBmcm9tICcuLi9jb250ZXh0L1dlYkdwdURldmljZVdyYXBwZXInO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVHcHVDdWxsaW5nIH0gZnJvbSAnLi4vZ3B1RHJpdmVuL1dlYkdwdUdwdUN1bGxpbmcnO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVSZXNvdXJjZSB9IGZyb20gJy4uL3Jlc291cmNlcy9XZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnknO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVEcmF3UGFyYW1ldGVycyB9IGZyb20gJy4vV2ViR3B1RHJhd1BhcmFtZXRlcnMnO1xuXG4vKiogQmluZGluZ3MgY29sbGVjdGVkIGZvciB0aGUgdGV4dHVyZSAoZ3JvdXAgMSkgYW5kIHNhbXBsZXIgKGdyb3VwIDIpIGJpbmQgZ3JvdXBzIG9mIGEgZHJhdy4gKi9cbnR5cGUgVGV4dHVyZVNhbXBsZXJCaW5kaW5ncyA9IHtcbiAgY291bnQ6IG51bWJlcjtcbiAgc2xvdHM6IG51bWJlcltdO1xuICBkaW1lbnNpb25zOiBHUFVUZXh0dXJlVmlld0RpbWVuc2lvbltdO1xuICB2aXNpYmlsaXRpZXM6IG51bWJlcltdO1xuICB2aWV3czogR1BVVGV4dHVyZVZpZXdbXTtcbiAgc2FtcGxlcnM6IEdQVVNhbXBsZXJbXTtcbn07XG5cbi8qKiBCaW5kIGdyb3VwcyBhbmQgdGhlaXIgbGF5b3V0cyB1c2VkIGJ5IGEgZHJhdywgc2hhcmVkIGJ5IGV2ZXJ5IGRyYXcgd2l0aCB0aGUgc2FtZSBjb250ZW50LiAqL1xuZXhwb3J0IHR5cGUgRHJhd0JpbmRHcm91cHMgPSB7XG4gIHN0b3JhZ2U6IEdQVUJpbmRHcm91cDtcbiAgdGV4dHVyZTogR1BVQmluZEdyb3VwO1xuICBzYW1wbGVyOiBHUFVCaW5kR3JvdXA7XG4gIHBpcGVsaW5lTGF5b3V0OiBHUFVQaXBlbGluZUxheW91dDtcbiAgcGlwZWxpbmVMYXlvdXRLZXk6IHN0cmluZztcbn07XG5cbi8qKlxuICogV2hhdCBgV2ViR3B1QmluZEdyb3Vwc2AgbmVlZHMgZnJvbSB0aGUgcmVzb3VyY2UgcmVwb3NpdG9yeSB0aGF0IG93bnMgaXQuXG4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgV2ViR3B1QmluZEdyb3VwUmVzb3VyY2VzIHtcbiAgLyoqIFRoZSBkZXZpY2Ugd3JhcHBlciwgd2hpY2ggaXMgc2V0IHdoZW4gdGhlIHJlcG9zaXRvcnkgaXMgZ2l2ZW4gYSBkZXZpY2UuICovXG4gIGdldERldmljZVdyYXBwZXIoKTogV2ViR3B1RGV2aWNlV3JhcHBlciB8IHVuZGVmaW5lZDtcbiAgLyoqIFJldHVybnMgdGhlIFdlYkdQVSBvYmplY3Qgb2YgYSByZXNvdXJjZSBoYW5kbGUuICovXG4gIGdldFJlc291cmNlKGhhbmRsZTogV2ViR1BVUmVzb3VyY2VIYW5kbGUpOiBXZWJHcHVSZXNvdXJjZSB8IHVuZGVmaW5lZDtcbiAgLyoqIFRoZSBHUFUgY3VsbGluZyBjb21wdXRlIHBhc3MsIHdob3NlIGRlZm9ybWVkIHZlcnRleCBidWZmZXIgaXMgYm91bmQgYXQgZ3JvdXAgMCB3aGlsZSBpdCBydW5zLiAqL1xuICBnZXRHcHVDdWxsaW5nKCk6IFdlYkdwdUdwdUN1bGxpbmcgfCB1bmRlZmluZWQ7XG4gIC8qKiBUaGUgc3RvcmFnZSBhbmQgbW9ycGggYnVmZmVycyBib3VuZCBhdCBncm91cCAwLiAqL1xuICBnZXRTdG9yYWdlQnVmZmVycygpOiBXZWJHcHVTdG9yYWdlQnVmZmVycztcbiAgLyoqIFRoZSBkcmF3IHBhcmFtZXRlcnMgYmluZCBncm91cCBsYXlvdXQgdXNlZCBieSB0aGUgcGlwZWxpbmUgbGF5b3V0cy4gKi9cbiAgZ2V0RHJhd1BhcmFtZXRlcnMoKTogV2ViR3B1RHJhd1BhcmFtZXRlcnM7XG4gIC8qKiBEcm9wcyB0aGUgcmVjb3JkZWQgcmVuZGVyIGJ1bmRsZXMsIHdoaWNoIGJpbmQgYmluZCBncm91cHMgdGhhdCBtYXkgaGF2ZSBiZWVuIHJlcGxhY2VkLiAqL1xuICBjbGVhclJlbmRlckJ1bmRsZUNhY2hlKCk6IHZvaWQ7XG59XG5cbi8qKlxuICogQnVpbGRzIHRoZSBiaW5kIGdyb3VwcyBvZiBhIGRyYXc6IHRoZSBzdG9yYWdlIGJ1ZmZlcnMgKGdyb3VwIDApLCB0aGUgdGV4dHVyZXMgKGdyb3VwIDEpLCB0aGUgc2FtcGxlcnNcbiAqIChncm91cCAyKSBhbmQsIHdpdGggdGhlaXIgbGF5b3V0cywgdGhlIHBpcGVsaW5lIGxheW91dCBvZiB0aGUgZHJhdy5cbiAqXG4gKiBCaW5kIGdyb3VwcyBhbmQgcGlwZWxpbmVzIGFyZSBjYWNoZWQgaW5kZXBlbmRlbnRseSBvZiBlYWNoIG90aGVyOlxuICogLSBCaW5kIGdyb3VwIGxheW91dHMgYW5kIHBpcGVsaW5lIGxheW91dHMgYXJlIGtleWVkIGJ5IHRoZWlyIGRlc2NyaXB0b3JzLCBzbyBldmVyeSBwaXBlbGluZSBhbmQgYmluZCBncm91cFxuICogICB3aXRoIHRoZSBzYW1lIGxheW91dCBzaGFyZXMgb25lIG9iamVjdC5cbiAqIC0gQmluZCBncm91cHMgYXJlIGtleWVkIGJ5IHRoZWlyIGxheW91dCBhbmQgdGhlIHJlc291cmNlcyB0aGV5IGJpbmQsIHNvIGRyYXdzIGJpbmRpbmcgdGhlIHNhbWUgcmVzb3VyY2VzXG4gKiAgIHNoYXJlIG9uZSBiaW5kIGdyb3VwIHJlZ2FyZGxlc3Mgb2YgdGhlIHBpcGVsaW5lLCBtYXRlcmlhbCBvciByZW5kZXIgcGFzcy4gU2hhcmluZyBsZXRzIGRyYXcoKSBza2lwIGFcbiAqICAgc2V0QmluZEdyb3VwKCkgdGhhdCB3b3VsZCByZWJpbmQgdGhlIHNhbWUgZ3JvdXAsIHdoaWNoIGlzIG90aGVyd2lzZSByZXBsYXllZCBieSB0aGUgYnJvd3NlcidzIEdQVSBwcm9jZXNzXG4gKiAgIGZvciBldmVyeSBkcmF3IG9mIGEgcmVuZGVyIGJ1bmRsZSBvbiBldmVyeSBmcmFtZS5cbiAqXG4gKiBPd25lZCBieSBgV2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5YCwgd2hpY2ggZXhwb3NlcyBnZXREcmF3QmluZEdyb3VwcyB0aHJvdWdoIGl0cyBwdWJsaWMgbWV0aG9kcy5cbiAqL1xuZXhwb3J0IGNsYXNzIFdlYkdwdUJpbmRHcm91cHMge1xuICBwcml2YXRlIF9fcmVzb3VyY2VzOiBXZWJHcHVCaW5kR3JvdXBSZXNvdXJjZXM7XG4gIC8qKiBHcm91cCAwOiB0aGUgc3RvcmFnZSBidWZmZXIsIHRoZSBibGVuZCBzaGFwZSBidWZmZXIgYW5kIHRoZSBtb3JwaCB1bmlmb3JtIGJ1ZmZlcnMuICovXG4gIHByaXZhdGUgX19iaW5kR3JvdXBTdG9yYWdlQnVmZmVyPzogR1BVQmluZEdyb3VwO1xuICBwcml2YXRlIF9fYmluZEdyb3VwTGF5b3V0U3RvcmFnZUJ1ZmZlcj86IEdQVUJpbmRHcm91cExheW91dDtcbiAgcHJpdmF0ZSBfX2JpbmRHcm91cExheW91dEtleVN0b3JhZ2VCdWZmZXIgPSAnJztcbiAgLyoqIFRoZSBidWZmZXJzIGJvdW5kIGJ5IGBfX2JpbmRHcm91cFN0b3JhZ2VCdWZmZXJgLCB1c2VkIHRvIGRldGVjdCB3aGVuIGl0IG11c3QgYmUgcmVjcmVhdGVkLiAqL1xuICBwcml2YXRlIF9fc3RvcmFnZUJpbmRHcm91cEJ1ZmZlcnM6IChHUFVCdWZmZXIgfCB1bmRlZmluZWQpW10gPSBbXTtcbiAgLyoqIEJvdW5kIHRvIHRoZSBibGVuZCBzaGFwZSBzbG90IG9mIGdyb3VwIDAgd2hlbiB0aGVyZSBpcyBubyBibGVuZCBzaGFwZSBidWZmZXIuICovXG4gIHByaXZhdGUgX19kdW1teUJsZW5kU2hhcGVCdWZmZXI/OiBHUFVCdWZmZXI7XG4gIC8qKiBCb3VuZCBhdCBncm91cCAwLCBiaW5kaW5nIDQgd2hpbGUgdGhlIEdQVSBjdWxsaW5nIChhbmQgaXRzIGRlZm9ybWVkIHZlcnRleCBidWZmZXIpIGRvZXMgbm90IGV4aXN0LiAqL1xuICBwcml2YXRlIF9fZHVtbXlEZWZvcm1lZFZlcnRpY2VzQnVmZmVyPzogR1BVQnVmZmVyO1xuICBwcml2YXRlIF9fYmluZEdyb3VwTGF5b3V0Q2FjaGU6IE1hcDxzdHJpbmcsIEdQVUJpbmRHcm91cExheW91dD4gPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgX19waXBlbGluZUxheW91dENhY2hlOiBNYXA8c3RyaW5nLCBHUFVQaXBlbGluZUxheW91dD4gPSBuZXcgTWFwKCk7XG4gIC8qKiBHcm91cCAxICh0ZXh0dXJlcyksIGtleWVkIGJ5IGxheW91dCBhbmQgYm91bmQgdGV4dHVyZSB2aWV3cy4gKi9cbiAgcHJpdmF0ZSBfX3RleHR1cmVCaW5kR3JvdXBDYWNoZTogTWFwPHN0cmluZywgR1BVQmluZEdyb3VwPiA9IG5ldyBNYXAoKTtcbiAgLyoqIEdyb3VwIDIgKHNhbXBsZXJzKSwga2V5ZWQgYnkgbGF5b3V0IGFuZCBib3VuZCBzYW1wbGVycy4gKi9cbiAgcHJpdmF0ZSBfX3NhbXBsZXJCaW5kR3JvdXBDYWNoZTogTWFwPHN0cmluZywgR1BVQmluZEdyb3VwPiA9IG5ldyBNYXAoKTtcbiAgLyoqIFZpZXdzIGNyZWF0ZWQgZm9yIGR1bW15IHRleHR1cmVzIHdoZW4gYSB0ZXh0dXJlIGhhcyBubyB2aWV3IHlldCwgYnkgdGV4dHVyZSBhbmQgZGltZW5zaW9uLiAqL1xuICBwcml2YXRlIF9fZHVtbXlUZXh0dXJlVmlld3M6IFdlYWtNYXA8R1BVVGV4dHVyZSwgTWFwPEdQVVRleHR1cmVWaWV3RGltZW5zaW9uLCBHUFVUZXh0dXJlVmlldz4+ID0gbmV3IFdlYWtNYXAoKTtcbiAgLyoqIElkZW50aWZpZXJzIG9mIEdQVSBvYmplY3RzIHVzZWQgdG8gYnVpbGQgY2FjaGUga2V5cy4gKi9cbiAgcHJpdmF0ZSBfX2dwdU9iamVjdElkczogV2Vha01hcDxvYmplY3QsIG51bWJlcj4gPSBuZXcgV2Vha01hcCgpO1xuICBwcml2YXRlIF9fZ3B1T2JqZWN0SWRDb3VudCA9IDA7XG4gIHByaXZhdGUgX190ZXh0dXJlU2FtcGxlckJpbmRpbmdzOiBUZXh0dXJlU2FtcGxlckJpbmRpbmdzID0ge1xuICAgIGNvdW50OiAwLFxuICAgIHNsb3RzOiBbXSxcbiAgICBkaW1lbnNpb25zOiBbXSxcbiAgICB2aXNpYmlsaXRpZXM6IFtdLFxuICAgIHZpZXdzOiBbXSxcbiAgICBzYW1wbGVyczogW10sXG4gIH07XG4gIHByaXZhdGUgX19kcmF3QmluZEdyb3VwczogRHJhd0JpbmRHcm91cHMgfCB1bmRlZmluZWQ7XG5cbiAgY29uc3RydWN0b3IocmVzb3VyY2VzOiBXZWJHcHVCaW5kR3JvdXBSZXNvdXJjZXMpIHtcbiAgICB0aGlzLl9fcmVzb3VyY2VzID0gcmVzb3VyY2VzO1xuICB9XG5cbiAgcHJpdmF0ZSBnZXQgX193ZWJHcHVEZXZpY2VXcmFwcGVyKCk6IFdlYkdwdURldmljZVdyYXBwZXIgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fcmVzb3VyY2VzLmdldERldmljZVdyYXBwZXIoKTtcbiAgfVxuXG4gIHByaXZhdGUgX19nZXRSZXNvdXJjZShoYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlKTogV2ViR3B1UmVzb3VyY2UgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fcmVzb3VyY2VzLmdldFJlc291cmNlKGhhbmRsZSk7XG4gIH1cblxuICBwcml2YXRlIGdldCBfX3N0b3JhZ2VCdWZmZXJzKCk6IFdlYkdwdVN0b3JhZ2VCdWZmZXJzIHtcbiAgICByZXR1cm4gdGhpcy5fX3Jlc291cmNlcy5nZXRTdG9yYWdlQnVmZmVycygpO1xuICB9XG5cbiAgcHJpdmF0ZSBnZXQgX19kcmF3UGFyYW1ldGVycygpOiBXZWJHcHVEcmF3UGFyYW1ldGVycyB7XG4gICAgcmV0dXJuIHRoaXMuX19yZXNvdXJjZXMuZ2V0RHJhd1BhcmFtZXRlcnMoKTtcbiAgfVxuXG4gIHByaXZhdGUgX19jbGVhclJlbmRlckJ1bmRsZUNhY2hlKCk6IHZvaWQge1xuICAgIHRoaXMuX19yZXNvdXJjZXMuY2xlYXJSZW5kZXJCdW5kbGVDYWNoZSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIENsZWFycyB0aGUgYmluZCBncm91cHMgY2FjaGVkIGZvciB0aGUgZGVsZXRlZCB0ZXh0dXJlcyBhbmQgdGhlIGdyb3VwIDAgYmluZCBncm91cC5cbiAgICovXG4gIGNsZWFyQ2FjaGUoKTogdm9pZCB7XG4gICAgdGhpcy5fX3RleHR1cmVCaW5kR3JvdXBDYWNoZS5jbGVhcigpO1xuICAgIHRoaXMuX19zYW1wbGVyQmluZEdyb3VwQ2FjaGUuY2xlYXIoKTtcbiAgICB0aGlzLl9fYmluZEdyb3VwU3RvcmFnZUJ1ZmZlciA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fc3RvcmFnZUJpbmRHcm91cEJ1ZmZlcnMubGVuZ3RoID0gMDtcbiAgfVxuXG4gIC8qKlxuICAgKiBXaGV0aGVyIHRoZSBncm91cCAwIGJpbmQgZ3JvdXAgYmluZHMgb3RoZXIgYnVmZmVycyB0aGFuIHRoZSBjdXJyZW50IHN0b3JhZ2UgYW5kIG1vcnBoIGJ1ZmZlcnNcbiAgICogKGZvciBleGFtcGxlIGFmdGVyIFdlYkdwdVN0b3JhZ2VCdWZmZXJzIHJlcGxhY2VkIG9uZSBvZiB0aGVtKS5cbiAgICovXG4gIGlzU3RvcmFnZUJpbmRHcm91cFN0YWxlKCk6IGJvb2xlYW4ge1xuICAgIGNvbnN0IGJ1ZmZlcnMgPSB0aGlzLl9fc3RvcmFnZUJpbmRHcm91cEJ1ZmZlcnM7XG4gICAgcmV0dXJuIChcbiAgICAgIHRoaXMuX19iaW5kR3JvdXBTdG9yYWdlQnVmZmVyICE9IG51bGwgJiZcbiAgICAgIChidWZmZXJzWzBdICE9PSB0aGlzLl9fc3RvcmFnZUJ1ZmZlcnMuZ2V0U3RvcmFnZUJ1ZmZlcigpIHx8XG4gICAgICAgIGJ1ZmZlcnNbMV0gIT09IHRoaXMuX19zdG9yYWdlQnVmZmVycy5nZXRTdG9yYWdlQmxlbmRTaGFwZUJ1ZmZlcigpIHx8XG4gICAgICAgIGJ1ZmZlcnNbMl0gIT09IHRoaXMuX19zdG9yYWdlQnVmZmVycy5nZXRVbmlmb3JtTW9ycGhPZmZzZXRzQnVmZmVyKCkgfHxcbiAgICAgICAgYnVmZmVyc1szXSAhPT0gdGhpcy5fX3N0b3JhZ2VCdWZmZXJzLmdldFVuaWZvcm1Nb3JwaFdlaWdodHNCdWZmZXIoKSB8fFxuICAgICAgICBidWZmZXJzWzRdICE9PSB0aGlzLl9fZ2V0RGVmb3JtZWRWZXJ0aWNlc0J1ZmZlcigpKVxuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogUmV0dXJucyBhIHN0YWJsZSBpZGVudGlmaWVyIG9mIGEgR1BVIG9iamVjdCBmb3IgY2FjaGUga2V5cy5cbiAgICovXG4gIHByaXZhdGUgX19nZXRHcHVPYmplY3RJZChvYmo6IG9iamVjdCk6IG51bWJlciB7XG4gICAgbGV0IGlkID0gdGhpcy5fX2dwdU9iamVjdElkcy5nZXQob2JqKTtcbiAgICBpZiAoaWQgPT09IHVuZGVmaW5lZCkge1xuICAgICAgaWQgPSArK3RoaXMuX19ncHVPYmplY3RJZENvdW50O1xuICAgICAgdGhpcy5fX2dwdU9iamVjdElkcy5zZXQob2JqLCBpZCk7XG4gICAgfVxuICAgIHJldHVybiBpZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHRoZSBiaW5kIGdyb3VwIGxheW91dCBmb3IgdGhlIGdpdmVuIGRlc2NyaXB0b3IsIHNoYXJlZCBieSBldmVyeSBiaW5kIGdyb3VwIGFuZCBwaXBlbGluZVxuICAgKiBsYXlvdXQgd2l0aCB0aGUgc2FtZSBkZXNjcmlwdG9yLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldE9yQ3JlYXRlQmluZEdyb3VwTGF5b3V0KGtleTogc3RyaW5nLCBlbnRyaWVzOiBHUFVCaW5kR3JvdXBMYXlvdXRFbnRyeVtdKTogR1BVQmluZEdyb3VwTGF5b3V0IHtcbiAgICBsZXQgbGF5b3V0ID0gdGhpcy5fX2JpbmRHcm91cExheW91dENhY2hlLmdldChrZXkpO1xuICAgIGlmIChsYXlvdXQgPT0gbnVsbCkge1xuICAgICAgbGF5b3V0ID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZS5jcmVhdGVCaW5kR3JvdXBMYXlvdXQoeyBlbnRyaWVzIH0pO1xuICAgICAgdGhpcy5fX2JpbmRHcm91cExheW91dENhY2hlLnNldChrZXksIGxheW91dCk7XG4gICAgfVxuICAgIHJldHVybiBsYXlvdXQ7XG4gIH1cblxuICAvKipcbiAgICogUmV0dXJucyB0aGUgdmlldyBvZiBhIGR1bW15IHRleHR1cmUgd2l0aCB0aGUgZ2l2ZW4gZGltZW5zaW9uLiBUaGUgdmlldyBpcyBjcmVhdGVkIG9uY2UgcGVyIHRleHR1cmUuXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0RHVtbXlUZXh0dXJlVmlldyhncHVUZXh0dXJlOiBHUFVUZXh0dXJlLCBkaW1lbnNpb246IEdQVVRleHR1cmVWaWV3RGltZW5zaW9uKTogR1BVVGV4dHVyZVZpZXcge1xuICAgIGxldCB2aWV3cyA9IHRoaXMuX19kdW1teVRleHR1cmVWaWV3cy5nZXQoZ3B1VGV4dHVyZSk7XG4gICAgaWYgKHZpZXdzID09IG51bGwpIHtcbiAgICAgIHZpZXdzID0gbmV3IE1hcCgpO1xuICAgICAgdGhpcy5fX2R1bW15VGV4dHVyZVZpZXdzLnNldChncHVUZXh0dXJlLCB2aWV3cyk7XG4gICAgfVxuICAgIGxldCB2aWV3ID0gdmlld3MuZ2V0KGRpbWVuc2lvbik7XG4gICAgaWYgKHZpZXcgPT0gbnVsbCkge1xuICAgICAgdmlldyA9IGRpbWVuc2lvbiA9PT0gJzJkJyA/IGdwdVRleHR1cmUuY3JlYXRlVmlldygpIDogZ3B1VGV4dHVyZS5jcmVhdGVWaWV3KHsgZGltZW5zaW9uIH0pO1xuICAgICAgdmlld3Muc2V0KGRpbWVuc2lvbiwgdmlldyk7XG4gICAgfVxuICAgIHJldHVybiB2aWV3O1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBidWZmZXIgYm91bmQgYXQgZ3JvdXAgMCwgYmluZGluZyA0OiB0aGUgdmVydGljZXMgZGVmb3JtZWQgYnkgdGhlIEdQVSBjdWxsaW5nLCBvciBhIGR1bW15IGJ1ZmZlciB3aXRob3V0IGl0LlxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldERlZm9ybWVkVmVydGljZXNCdWZmZXIoKTogR1BVQnVmZmVyIHtcbiAgICBjb25zdCBkZWZvcm1lZFZlcnRpY2VzQnVmZmVyID0gdGhpcy5fX3Jlc291cmNlcy5nZXRHcHVDdWxsaW5nKCk/LmRlZm9ybWVkVmVydGljZXNCdWZmZXI7XG4gICAgaWYgKGRlZm9ybWVkVmVydGljZXNCdWZmZXIgIT0gbnVsbCkge1xuICAgICAgcmV0dXJuIGRlZm9ybWVkVmVydGljZXNCdWZmZXI7XG4gICAgfVxuICAgIHRoaXMuX19kdW1teURlZm9ybWVkVmVydGljZXNCdWZmZXIgPz89IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5ncHVEZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgIHNpemU6IDMyLFxuICAgICAgdXNhZ2U6IEdQVUJ1ZmZlclVzYWdlLlNUT1JBR0UsXG4gICAgfSk7XG4gICAgcmV0dXJuIHRoaXMuX19kdW1teURlZm9ybWVkVmVydGljZXNCdWZmZXI7XG4gIH1cblxuICAvKipcbiAgICogUmV0dXJucyB0aGUgZ3JvdXAgMCBiaW5kIGdyb3VwIChzdG9yYWdlIGJ1ZmZlciwgYmxlbmQgc2hhcGUgYnVmZmVyLCBtb3JwaCB1bmlmb3JtIGJ1ZmZlcnMsIGRlZm9ybWVkIHZlcnRpY2VzKS5cbiAgICogSXQgaXMgcmVjcmVhdGVkIG9ubHkgd2hlbiBvbmUgb2YgdGhvc2UgYnVmZmVycyBpcyByZXBsYWNlZC5cbiAgICovXG4gIHByaXZhdGUgX19nZXRTdG9yYWdlQmluZEdyb3VwKCk6IEdQVUJpbmRHcm91cCB7XG4gICAgY29uc3QgYnVmZmVycyA9IHRoaXMuX19zdG9yYWdlQmluZEdyb3VwQnVmZmVycztcbiAgICBpZiAoXG4gICAgICB0aGlzLl9fYmluZEdyb3VwU3RvcmFnZUJ1ZmZlciAhPSBudWxsICYmXG4gICAgICBidWZmZXJzWzBdID09PSB0aGlzLl9fc3RvcmFnZUJ1ZmZlcnMuZ2V0U3RvcmFnZUJ1ZmZlcigpICYmXG4gICAgICBidWZmZXJzWzFdID09PSB0aGlzLl9fc3RvcmFnZUJ1ZmZlcnMuZ2V0U3RvcmFnZUJsZW5kU2hhcGVCdWZmZXIoKSAmJlxuICAgICAgYnVmZmVyc1syXSA9PT0gdGhpcy5fX3N0b3JhZ2VCdWZmZXJzLmdldFVuaWZvcm1Nb3JwaE9mZnNldHNCdWZmZXIoKSAmJlxuICAgICAgYnVmZmVyc1szXSA9PT0gdGhpcy5fX3N0b3JhZ2VCdWZmZXJzLmdldFVuaWZvcm1Nb3JwaFdlaWdodHNCdWZmZXIoKSAmJlxuICAgICAgYnVmZmVyc1s0XSA9PT0gdGhpcy5fX2dldERlZm9ybWVkVmVydGljZXNCdWZmZXIoKVxuICAgICkge1xuICAgICAgcmV0dXJuIHRoaXMuX19iaW5kR3JvdXBTdG9yYWdlQnVmZmVyO1xuICAgIH1cbiAgICBidWZmZXJzWzBdID0gdGhpcy5fX3N0b3JhZ2VCdWZmZXJzLmdldFN0b3JhZ2VCdWZmZXIoKTtcbiAgICBidWZmZXJzWzFdID0gdGhpcy5fX3N0b3JhZ2VCdWZmZXJzLmdldFN0b3JhZ2VCbGVuZFNoYXBlQnVmZmVyKCk7XG4gICAgYnVmZmVyc1syXSA9IHRoaXMuX19zdG9yYWdlQnVmZmVycy5nZXRVbmlmb3JtTW9ycGhPZmZzZXRzQnVmZmVyKCk7XG4gICAgYnVmZmVyc1szXSA9IHRoaXMuX19zdG9yYWdlQnVmZmVycy5nZXRVbmlmb3JtTW9ycGhXZWlnaHRzQnVmZmVyKCk7XG4gICAgYnVmZmVyc1s0XSA9IHRoaXMuX19nZXREZWZvcm1lZFZlcnRpY2VzQnVmZmVyKCk7XG5cbiAgICBjb25zdCBncHVEZXZpY2UgPSB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlciEuZ3B1RGV2aWNlO1xuICAgIGNvbnN0IHZpc2liaWxpdHkgPSBHUFVTaGFkZXJTdGFnZS5WRVJURVggfCBHUFVTaGFkZXJTdGFnZS5GUkFHTUVOVDtcbiAgICBjb25zdCBlbnRyaWVzOiBHUFVCaW5kR3JvdXBFbnRyeVtdID0gW107XG4gICAgY29uc3QgbGF5b3V0RW50cmllczogR1BVQmluZEdyb3VwTGF5b3V0RW50cnlbXSA9IFtdO1xuICAgIGxldCBsYXlvdXRLZXkgPSAnJztcbiAgICBjb25zdCBzdG9yYWdlQnVmZmVyID0gdGhpcy5fX3N0b3JhZ2VCdWZmZXJzLmdldFN0b3JhZ2VCdWZmZXIoKTtcbiAgICBpZiAoc3RvcmFnZUJ1ZmZlciAhPSBudWxsKSB7XG4gICAgICBlbnRyaWVzLnB1c2goeyBiaW5kaW5nOiAwLCByZXNvdXJjZTogeyBidWZmZXI6IHN0b3JhZ2VCdWZmZXIgfSB9KTtcbiAgICAgIGxheW91dEVudHJpZXMucHVzaCh7IGJpbmRpbmc6IDAsIGJ1ZmZlcjogeyB0eXBlOiAncmVhZC1vbmx5LXN0b3JhZ2UnIH0sIHZpc2liaWxpdHkgfSk7XG4gICAgICBsYXlvdXRLZXkgKz0gJ3MnO1xuICAgIH1cbiAgICBsZXQgYmxlbmRTaGFwZUJ1ZmZlciA9IHRoaXMuX19zdG9yYWdlQnVmZmVycy5nZXRTdG9yYWdlQmxlbmRTaGFwZUJ1ZmZlcigpO1xuICAgIGlmIChibGVuZFNoYXBlQnVmZmVyID09IG51bGwpIHtcbiAgICAgIHRoaXMuX19kdW1teUJsZW5kU2hhcGVCdWZmZXIgPz89IGdwdURldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgICBzaXplOiAxNixcbiAgICAgICAgdXNhZ2U6IEdQVUJ1ZmZlclVzYWdlLkNPUFlfRFNUIHwgR1BVQnVmZmVyVXNhZ2UuU1RPUkFHRSxcbiAgICAgIH0pO1xuICAgICAgYmxlbmRTaGFwZUJ1ZmZlciA9IHRoaXMuX19kdW1teUJsZW5kU2hhcGVCdWZmZXI7XG4gICAgfVxuICAgIGVudHJpZXMucHVzaCh7IGJpbmRpbmc6IDEsIHJlc291cmNlOiB7IGJ1ZmZlcjogYmxlbmRTaGFwZUJ1ZmZlciB9IH0pO1xuICAgIGxheW91dEVudHJpZXMucHVzaCh7IGJpbmRpbmc6IDEsIGJ1ZmZlcjogeyB0eXBlOiAncmVhZC1vbmx5LXN0b3JhZ2UnIH0sIHZpc2liaWxpdHkgfSk7XG4gICAgbGF5b3V0S2V5ICs9ICdiJztcbiAgICBjb25zdCBtb3JwaE9mZnNldHNCdWZmZXIgPSB0aGlzLl9fc3RvcmFnZUJ1ZmZlcnMuZ2V0VW5pZm9ybU1vcnBoT2Zmc2V0c0J1ZmZlcigpO1xuICAgIGlmIChtb3JwaE9mZnNldHNCdWZmZXIgIT0gbnVsbCkge1xuICAgICAgZW50cmllcy5wdXNoKHsgYmluZGluZzogMiwgcmVzb3VyY2U6IHsgYnVmZmVyOiBtb3JwaE9mZnNldHNCdWZmZXIgfSB9KTtcbiAgICAgIGxheW91dEVudHJpZXMucHVzaCh7IGJpbmRpbmc6IDIsIGJ1ZmZlcjogeyB0eXBlOiAndW5pZm9ybScgfSwgdmlzaWJpbGl0eSB9KTtcbiAgICAgIGxheW91dEtleSArPSAnbyc7XG4gICAgfVxuICAgIGNvbnN0IG1vcnBoV2VpZ2h0c0J1ZmZlciA9IHRoaXMuX19zdG9yYWdlQnVmZmVycy5nZXRVbmlmb3JtTW9ycGhXZWlnaHRzQnVmZmVyKCk7XG4gICAgaWYgKG1vcnBoV2VpZ2h0c0J1ZmZlciAhPSBudWxsKSB7XG4gICAgICBlbnRyaWVzLnB1c2goeyBiaW5kaW5nOiAzLCByZXNvdXJjZTogeyBidWZmZXI6IG1vcnBoV2VpZ2h0c0J1ZmZlciB9IH0pO1xuICAgICAgbGF5b3V0RW50cmllcy5wdXNoKHsgYmluZGluZzogMywgYnVmZmVyOiB7IHR5cGU6ICd1bmlmb3JtJyB9LCB2aXNpYmlsaXR5IH0pO1xuICAgICAgbGF5b3V0S2V5ICs9ICd3JztcbiAgICB9XG4gICAgLy8gVGhlIHZlcnRpY2VzIGRlZm9ybWVkIGJ5IHRoZSBHUFUgY3VsbGluZydzIGNvbXB1dGUgc2hhZGVyIChyZWFkIGJ5IHByb2Nlc3NHZW9tZXRyeSBpbiB0aGUgdmVydGV4IHNoYWRlcnMpLlxuICAgIGVudHJpZXMucHVzaCh7IGJpbmRpbmc6IDQsIHJlc291cmNlOiB7IGJ1ZmZlcjogYnVmZmVyc1s0XSEgfSB9KTtcbiAgICBsYXlvdXRFbnRyaWVzLnB1c2goeyBiaW5kaW5nOiA0LCBidWZmZXI6IHsgdHlwZTogJ3JlYWQtb25seS1zdG9yYWdlJyB9LCB2aXNpYmlsaXR5OiBHUFVTaGFkZXJTdGFnZS5WRVJURVggfSk7XG4gICAgbGF5b3V0S2V5ICs9ICdkJztcbiAgICBsYXlvdXRLZXkgPSBgc3RvcmFnZToke2xheW91dEtleX1gO1xuXG4gICAgY29uc3QgbGF5b3V0ID0gdGhpcy5fX2dldE9yQ3JlYXRlQmluZEdyb3VwTGF5b3V0KGxheW91dEtleSwgbGF5b3V0RW50cmllcyk7XG4gICAgdGhpcy5fX2JpbmRHcm91cFN0b3JhZ2VCdWZmZXIgPSBncHVEZXZpY2UuY3JlYXRlQmluZEdyb3VwKHsgbGF5b3V0LCBlbnRyaWVzIH0pO1xuICAgIHRoaXMuX19iaW5kR3JvdXBMYXlvdXRTdG9yYWdlQnVmZmVyID0gbGF5b3V0O1xuICAgIHRoaXMuX19iaW5kR3JvdXBMYXlvdXRLZXlTdG9yYWdlQnVmZmVyID0gbGF5b3V0S2V5O1xuICAgIC8vIFJlbmRlciBidW5kbGVzIHJlY29yZGVkIGJlZm9yZSBiaW5kIHRoZSBwcmV2aW91cyBncm91cCAwLCB3aG9zZSBidWZmZXJzIG1heSBoYXZlIGJlZW4gZGVzdHJveWVkLlxuICAgIHRoaXMuX19jbGVhclJlbmRlckJ1bmRsZUNhY2hlKCk7XG4gICAgcmV0dXJuIHRoaXMuX19iaW5kR3JvdXBTdG9yYWdlQnVmZmVyO1xuICB9XG5cbiAgLyoqXG4gICAqIEFwcGVuZHMgYSB0ZXh0dXJlIGJpbmRpbmcgYW5kIGl0cyBzYW1wbGVyIHRvIGBfX3RleHR1cmVTYW1wbGVyQmluZGluZ3NgLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3B1c2hUZXh0dXJlU2FtcGxlckJpbmRpbmcoXG4gICAgc2xvdDogbnVtYmVyLFxuICAgIGRpbWVuc2lvbjogR1BVVGV4dHVyZVZpZXdEaW1lbnNpb24sXG4gICAgdmlzaWJpbGl0eTogbnVtYmVyLFxuICAgIHZpZXc6IEdQVVRleHR1cmVWaWV3LFxuICAgIHNhbXBsZXI6IEdQVVNhbXBsZXJcbiAgKSB7XG4gICAgY29uc3QgYmluZGluZ3MgPSB0aGlzLl9fdGV4dHVyZVNhbXBsZXJCaW5kaW5ncztcbiAgICBjb25zdCBpID0gYmluZGluZ3MuY291bnQrKztcbiAgICBiaW5kaW5ncy5zbG90c1tpXSA9IHNsb3Q7XG4gICAgYmluZGluZ3MuZGltZW5zaW9uc1tpXSA9IGRpbWVuc2lvbjtcbiAgICBiaW5kaW5ncy52aXNpYmlsaXRpZXNbaV0gPSB2aXNpYmlsaXR5O1xuICAgIGJpbmRpbmdzLnZpZXdzW2ldID0gdmlldztcbiAgICBiaW5kaW5ncy5zYW1wbGVyc1tpXSA9IHNhbXBsZXI7XG4gIH1cblxuICAvKipcbiAgICogQ29sbGVjdHMgdGhlIHRleHR1cmVzIGFuZCBzYW1wbGVycyBib3VuZCBieSBhIG1hdGVyaWFsIGludG8gYF9fdGV4dHVyZVNhbXBsZXJCaW5kaW5nc2AuXG4gICAqIFRoZSBJQkwgY3ViZSBtYXBzIGNvbWUgZnJvbSB0aGUgbWVzaCByZW5kZXJlciBjb21wb25lbnQsIG5vdCBmcm9tIHRoZSBtYXRlcmlhbC5cbiAgICovXG4gIHByaXZhdGUgX19jb2xsZWN0VGV4dHVyZVNhbXBsZXJCaW5kaW5ncyhcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBtYXRlcmlhbDogTWF0ZXJpYWwsXG4gICAgZGlmZnVzZUN1YmVNYXA/OiBDdWJlVGV4dHVyZSB8IFJlbmRlclRhcmdldFRleHR1cmVDdWJlLFxuICAgIHNwZWN1bGFyQ3ViZU1hcD86IEN1YmVUZXh0dXJlIHwgUmVuZGVyVGFyZ2V0VGV4dHVyZUN1YmUsXG4gICAgc2hlZW5DdWJlTWFwPzogQ3ViZVRleHR1cmUgfCBSZW5kZXJUYXJnZXRUZXh0dXJlQ3ViZVxuICApIHtcbiAgICB0aGlzLl9fdGV4dHVyZVNhbXBsZXJCaW5kaW5ncy5jb3VudCA9IDA7XG4gICAgY29uc3QgcmVzb3VyY2VzID0geyBnZXQ6IChoYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlKSA9PiB0aGlzLl9fZ2V0UmVzb3VyY2UoaGFuZGxlKSB9O1xuICAgIGNvbnN0IHZpc2liaWxpdHkgPSBHUFVTaGFkZXJTdGFnZS5WRVJURVggfCBHUFVTaGFkZXJTdGFnZS5GUkFHTUVOVDtcbiAgICBjb25zdCBkdW1teVRleHR1cmVzID0gZW5naW5lLmR1bW15VGV4dHVyZXM7XG5cbiAgICBmb3IgKGNvbnN0IHZhbHVlIG9mIG1hdGVyaWFsLl9hdXRvVGV4dHVyZUZpZWxkVmFyaWFibGVzT25seS52YWx1ZXMoKSkge1xuICAgICAgY29uc3QgaW5mbyA9IHZhbHVlLmluZm87XG4gICAgICBpZiAoXG4gICAgICAgIGluZm8uc2VtYW50aWMgPT09ICdkaWZmdXNlRW52VGV4dHVyZScgfHxcbiAgICAgICAgaW5mby5zZW1hbnRpYyA9PT0gJ3NwZWN1bGFyRW52VGV4dHVyZScgfHxcbiAgICAgICAgaW5mby5zZW1hbnRpYyA9PT0gJ3NoZWVuRW52VGV4dHVyZSdcbiAgICAgICkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGlmICghQ29tcG9zaXRpb25UeXBlLmlzVGV4dHVyZShpbmZvLmNvbXBvc2l0aW9uVHlwZSkpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBzbG90ID0gdmFsdWUudmFsdWVbMF07XG4gICAgICBjb25zdCB0ZXh0dXJlID0gdmFsdWUudmFsdWVbMV0gYXMgQWJzdHJhY3RUZXh0dXJlO1xuICAgICAgY29uc3Qgc2FtcGxlciA9IHZhbHVlLnZhbHVlWzJdIGFzIFNhbXBsZXI7XG5cbiAgICAgIGxldCBkaW1lbnNpb246IEdQVVRleHR1cmVWaWV3RGltZW5zaW9uID0gJzJkJztcbiAgICAgIGlmICh0ZXh0dXJlIGluc3RhbmNlb2YgQ3ViZVRleHR1cmUgfHwgdGV4dHVyZSBpbnN0YW5jZW9mIFJlbmRlclRhcmdldFRleHR1cmVDdWJlKSB7XG4gICAgICAgIGRpbWVuc2lvbiA9ICdjdWJlJztcbiAgICAgIH0gZWxzZSBpZiAodGV4dHVyZSBpbnN0YW5jZW9mIFRleHR1cmVBcnJheSB8fCB0ZXh0dXJlIGluc3RhbmNlb2YgUmVuZGVyVGFyZ2V0VGV4dHVyZTJEQXJyYXkpIHtcbiAgICAgICAgZGltZW5zaW9uID0gJzJkLWFycmF5JztcbiAgICAgIH1cblxuICAgICAgbGV0IGdwdVRleHR1cmVWaWV3ID0gcmVzb3VyY2VzLmdldCh0ZXh0dXJlLl90ZXh0dXJlVmlld1Jlc291cmNlVWlkKSBhcyBHUFVUZXh0dXJlVmlldyB8IHVuZGVmaW5lZDtcbiAgICAgIGlmIChncHVUZXh0dXJlVmlldyA9PSBudWxsKSB7XG4gICAgICAgIGNvbnN0IGR1bW15VGV4dHVyZSA9XG4gICAgICAgICAgZGltZW5zaW9uID09PSAnY3ViZScgPyBkdW1teVRleHR1cmVzLmR1bW15QmxhY2tDdWJlVGV4dHVyZSA6IGR1bW15VGV4dHVyZXMuZHVtbXlXaGl0ZVRleHR1cmU7XG4gICAgICAgIGNvbnN0IGdwdVRleHR1cmUgPSByZXNvdXJjZXMuZ2V0KGR1bW15VGV4dHVyZS5fdGV4dHVyZVJlc291cmNlVWlkKSBhcyBHUFVUZXh0dXJlO1xuICAgICAgICBncHVUZXh0dXJlVmlldyA9IHRoaXMuX19nZXREdW1teVRleHR1cmVWaWV3KGdwdVRleHR1cmUsIGRpbWVuc2lvbik7XG4gICAgICB9XG5cbiAgICAgIGlmICghc2FtcGxlci5jcmVhdGVkKSB7XG4gICAgICAgIHNhbXBsZXIuY3JlYXRlKCk7XG4gICAgICB9XG4gICAgICBjb25zdCBncHVTYW1wbGVyID0gcmVzb3VyY2VzLmdldChzYW1wbGVyLl9zYW1wbGVyUmVzb3VyY2VVaWQpIGFzIEdQVVNhbXBsZXI7XG4gICAgICB0aGlzLl9fcHVzaFRleHR1cmVTYW1wbGVyQmluZGluZyhzbG90LCBkaW1lbnNpb24sIHZpc2liaWxpdHksIGdwdVRleHR1cmVWaWV3LCBncHVTYW1wbGVyKTtcbiAgICB9XG5cbiAgICBjb25zdCBkdW1teUN1YmVUZXh0dXJlID0gZHVtbXlUZXh0dXJlcy5kdW1teUJsYWNrQ3ViZVRleHR1cmU7XG4gICAgY29uc3QgZHVtbXlDdWJlVGV4dHVyZVZpZXcgPSAoKTogR1BVVGV4dHVyZVZpZXcgPT5cbiAgICAgIHJlc291cmNlcy5nZXQoZHVtbXlDdWJlVGV4dHVyZS5fdGV4dHVyZVZpZXdSZXNvdXJjZVVpZCkgYXMgR1BVVGV4dHVyZVZpZXc7XG4gICAgY29uc3QgZHVtbXlDdWJlU2FtcGxlciA9ICgpOiBHUFVTYW1wbGVyID0+IHJlc291cmNlcy5nZXQoZHVtbXlDdWJlVGV4dHVyZS5fc2FtcGxlclJlc291cmNlVWlkKSBhcyBHUFVTYW1wbGVyO1xuXG4gICAgLy8gRGlmZnVzZSBJQkxcbiAgICBjb25zdCBkaWZmdXNlRW52VmFsdWUgPSBtYXRlcmlhbC5nZXRUZXh0dXJlUGFyYW1ldGVyKFNoYWRlclNlbWFudGljcy5EaWZmdXNlRW52VGV4dHVyZS5zdHIpO1xuICAgIGlmIChJcy5leGlzdChkaWZmdXNlRW52VmFsdWUpKSB7XG4gICAgICBjb25zdCB2aWV3ID0gcmVzb3VyY2VzLmdldChJcy5leGlzdChkaWZmdXNlQ3ViZU1hcCkgPyBkaWZmdXNlQ3ViZU1hcC5fdGV4dHVyZVZpZXdSZXNvdXJjZVVpZCA6IC0xKSBhc1xuICAgICAgICB8IEdQVVRleHR1cmVWaWV3XG4gICAgICAgIHwgdW5kZWZpbmVkO1xuICAgICAgY29uc3Qgc2FtcGxlciA9IHJlc291cmNlcy5nZXQoSXMuZXhpc3QoZGlmZnVzZUN1YmVNYXApID8gZGlmZnVzZUN1YmVNYXAuX3NhbXBsZXJSZXNvdXJjZVVpZCA6IC0xKSBhc1xuICAgICAgICB8IEdQVVNhbXBsZXJcbiAgICAgICAgfCB1bmRlZmluZWQ7XG4gICAgICB0aGlzLl9fcHVzaFRleHR1cmVTYW1wbGVyQmluZGluZyhcbiAgICAgICAgZGlmZnVzZUVudlZhbHVlWzBdLFxuICAgICAgICAnY3ViZScsXG4gICAgICAgIHZpc2liaWxpdHksXG4gICAgICAgIHZpZXcgPz8gZHVtbXlDdWJlVGV4dHVyZVZpZXcoKSxcbiAgICAgICAgc2FtcGxlciA/PyBkdW1teUN1YmVTYW1wbGVyKClcbiAgICAgICk7XG4gICAgfVxuXG4gICAgLy8gU3BlY3VsYXIgSUJMXG4gICAgY29uc3Qgc3BlY3VsYXJFbnZWYWx1ZSA9IG1hdGVyaWFsLmdldFRleHR1cmVQYXJhbWV0ZXIoU2hhZGVyU2VtYW50aWNzLlNwZWN1bGFyRW52VGV4dHVyZS5zdHIpO1xuICAgIGlmIChJcy5leGlzdChzcGVjdWxhckVudlZhbHVlKSkge1xuICAgICAgY29uc3QgdmlldyA9IHJlc291cmNlcy5nZXQoSXMuZXhpc3Qoc3BlY3VsYXJDdWJlTWFwKSA/IHNwZWN1bGFyQ3ViZU1hcC5fdGV4dHVyZVZpZXdSZXNvdXJjZVVpZCA6IC0xKSBhc1xuICAgICAgICB8IEdQVVRleHR1cmVWaWV3XG4gICAgICAgIHwgdW5kZWZpbmVkO1xuICAgICAgY29uc3Qgc2FtcGxlciA9IHJlc291cmNlcy5nZXQoSXMuZXhpc3Qoc3BlY3VsYXJDdWJlTWFwKSA/IHNwZWN1bGFyQ3ViZU1hcC5fc2FtcGxlclJlc291cmNlVWlkIDogLTEpIGFzXG4gICAgICAgIHwgR1BVU2FtcGxlclxuICAgICAgICB8IHVuZGVmaW5lZDtcbiAgICAgIHRoaXMuX19wdXNoVGV4dHVyZVNhbXBsZXJCaW5kaW5nKFxuICAgICAgICBzcGVjdWxhckVudlZhbHVlWzBdLFxuICAgICAgICAnY3ViZScsXG4gICAgICAgIHZpc2liaWxpdHksXG4gICAgICAgIHZpZXcgPz8gZHVtbXlDdWJlVGV4dHVyZVZpZXcoKSxcbiAgICAgICAgc2FtcGxlciA/PyBkdW1teUN1YmVTYW1wbGVyKClcbiAgICAgICk7XG4gICAgfVxuXG4gICAgLy8gU2hlZW4gSUJMICh0aGUgc3BlY3VsYXIgY3ViZSBtYXAgaXMgdXNlZCB3aGVuIHRoZXJlIGlzIG5vIHNoZWVuIGN1YmUgbWFwKVxuICAgIGNvbnN0IHNoZWVuRW52VmFsdWUgPSBtYXRlcmlhbC5nZXRUZXh0dXJlUGFyYW1ldGVyKFNoYWRlclNlbWFudGljcy5TaGVlbkVudlRleHR1cmUuc3RyKTtcbiAgICBpZiAoSXMuZXhpc3Qoc2hlZW5FbnZWYWx1ZSkpIHtcbiAgICAgIGNvbnN0IHNoZWVuU291cmNlID0gSXMuZXhpc3Qoc2hlZW5DdWJlTWFwKSA/IHNoZWVuQ3ViZU1hcCA6IHNwZWN1bGFyQ3ViZU1hcDtcbiAgICAgIGNvbnN0IHZpZXcgPSBJcy5leGlzdChzaGVlblNvdXJjZSlcbiAgICAgICAgPyAocmVzb3VyY2VzLmdldChzaGVlblNvdXJjZS5fdGV4dHVyZVZpZXdSZXNvdXJjZVVpZCkgYXMgR1BVVGV4dHVyZVZpZXcgfCB1bmRlZmluZWQpXG4gICAgICAgIDogdW5kZWZpbmVkO1xuICAgICAgY29uc3Qgc2FtcGxlciA9IElzLmV4aXN0KHNoZWVuU291cmNlKVxuICAgICAgICA/IChyZXNvdXJjZXMuZ2V0KHNoZWVuU291cmNlLl9zYW1wbGVyUmVzb3VyY2VVaWQpIGFzIEdQVVNhbXBsZXIgfCB1bmRlZmluZWQpXG4gICAgICAgIDogdW5kZWZpbmVkO1xuICAgICAgdGhpcy5fX3B1c2hUZXh0dXJlU2FtcGxlckJpbmRpbmcoXG4gICAgICAgIHNoZWVuRW52VmFsdWVbMF0sXG4gICAgICAgICdjdWJlJyxcbiAgICAgICAgR1BVU2hhZGVyU3RhZ2UuRlJBR01FTlQsXG4gICAgICAgIHZpZXcgPz8gZHVtbXlDdWJlVGV4dHVyZVZpZXcoKSxcbiAgICAgICAgc2FtcGxlciA/PyBkdW1teUN1YmVTYW1wbGVyKClcbiAgICAgICk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFJldHVybnMgdGhlIGJpbmQgZ3JvdXBzIGFuZCB0aGUgcGlwZWxpbmUgbGF5b3V0IGZvciBkcmF3aW5nIHdpdGggYSBtYXRlcmlhbC5cbiAgICpcbiAgICogVGhlIHRleHR1cmUgKGdyb3VwIDEpIGFuZCBzYW1wbGVyIChncm91cCAyKSBiaW5kIGdyb3VwcyBhcmUgbG9va2VkIHVwIGJ5IHRoZSByZXNvdXJjZXMgdGhleSBiaW5kLFxuICAgKiBzbyBtYXRlcmlhbHMgYmluZGluZyB0aGUgc2FtZSB0ZXh0dXJlcyBhbmQgc2FtcGxlcnMgc2hhcmUgdGhlbS4gVGhleSBkbyBub3QgZGVwZW5kIG9uIHRoZSByZW5kZXJcbiAgICogcGlwZWxpbmUsIHNvIGEgcGlwZWxpbmUgY2FuIGJlIHJlY3JlYXRlZCB3aXRob3V0IHJlY3JlYXRpbmcgYmluZCBncm91cHMgYW5kIHZpY2UgdmVyc2EuXG4gICAqL1xuICBnZXREcmF3QmluZEdyb3VwcyhcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBtYXRlcmlhbDogTWF0ZXJpYWwsXG4gICAgZGlmZnVzZUN1YmVNYXA/OiBDdWJlVGV4dHVyZSB8IFJlbmRlclRhcmdldFRleHR1cmVDdWJlLFxuICAgIHNwZWN1bGFyQ3ViZU1hcD86IEN1YmVUZXh0dXJlIHwgUmVuZGVyVGFyZ2V0VGV4dHVyZUN1YmUsXG4gICAgc2hlZW5DdWJlTWFwPzogQ3ViZVRleHR1cmUgfCBSZW5kZXJUYXJnZXRUZXh0dXJlQ3ViZVxuICApOiBEcmF3QmluZEdyb3VwcyB7XG4gICAgY29uc3Qgc3RvcmFnZSA9IHRoaXMuX19nZXRTdG9yYWdlQmluZEdyb3VwKCk7XG4gICAgdGhpcy5fX2NvbGxlY3RUZXh0dXJlU2FtcGxlckJpbmRpbmdzKGVuZ2luZSwgbWF0ZXJpYWwsIGRpZmZ1c2VDdWJlTWFwLCBzcGVjdWxhckN1YmVNYXAsIHNoZWVuQ3ViZU1hcCk7XG5cbiAgICBjb25zdCBiaW5kaW5ncyA9IHRoaXMuX190ZXh0dXJlU2FtcGxlckJpbmRpbmdzO1xuICAgIGxldCB0ZXh0dXJlTGF5b3V0S2V5ID0gJ3RleHR1cmU6JztcbiAgICBsZXQgc2FtcGxlckxheW91dEtleSA9ICdzYW1wbGVyOic7XG4gICAgbGV0IHRleHR1cmVSZXNvdXJjZUtleSA9ICcnO1xuICAgIGxldCBzYW1wbGVyUmVzb3VyY2VLZXkgPSAnJztcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGJpbmRpbmdzLmNvdW50OyBpKyspIHtcbiAgICAgIHRleHR1cmVMYXlvdXRLZXkgKz0gYCR7YmluZGluZ3Muc2xvdHNbaV19LyR7YmluZGluZ3MuZGltZW5zaW9uc1tpXX0vJHtiaW5kaW5ncy52aXNpYmlsaXRpZXNbaV19LGA7XG4gICAgICBzYW1wbGVyTGF5b3V0S2V5ICs9IGAke2JpbmRpbmdzLnNsb3RzW2ldfS8ke2JpbmRpbmdzLnZpc2liaWxpdGllc1tpXX0sYDtcbiAgICAgIHRleHR1cmVSZXNvdXJjZUtleSArPSBgJHt0aGlzLl9fZ2V0R3B1T2JqZWN0SWQoYmluZGluZ3Mudmlld3NbaV0pfSxgO1xuICAgICAgc2FtcGxlclJlc291cmNlS2V5ICs9IGAke3RoaXMuX19nZXRHcHVPYmplY3RJZChiaW5kaW5ncy5zYW1wbGVyc1tpXSl9LGA7XG4gICAgfVxuXG4gICAgY29uc3QgdGV4dHVyZUJpbmRHcm91cEtleSA9IGAke3RleHR1cmVMYXlvdXRLZXl9fCR7dGV4dHVyZVJlc291cmNlS2V5fWA7XG4gICAgbGV0IHRleHR1cmUgPSB0aGlzLl9fdGV4dHVyZUJpbmRHcm91cENhY2hlLmdldCh0ZXh0dXJlQmluZEdyb3VwS2V5KTtcbiAgICBjb25zdCB0ZXh0dXJlTGF5b3V0ID0gdGhpcy5fX2dldFRleHR1cmVCaW5kR3JvdXBMYXlvdXQodGV4dHVyZUxheW91dEtleSk7XG4gICAgaWYgKHRleHR1cmUgPT0gbnVsbCkge1xuICAgICAgY29uc3QgZW50cmllczogR1BVQmluZEdyb3VwRW50cnlbXSA9IFtdO1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBiaW5kaW5ncy5jb3VudDsgaSsrKSB7XG4gICAgICAgIGVudHJpZXMucHVzaCh7IGJpbmRpbmc6IGJpbmRpbmdzLnNsb3RzW2ldLCByZXNvdXJjZTogYmluZGluZ3Mudmlld3NbaV0gfSk7XG4gICAgICB9XG4gICAgICB0ZXh0dXJlID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZS5jcmVhdGVCaW5kR3JvdXAoeyBsYXlvdXQ6IHRleHR1cmVMYXlvdXQsIGVudHJpZXMgfSk7XG4gICAgICB0aGlzLl9fdGV4dHVyZUJpbmRHcm91cENhY2hlLnNldCh0ZXh0dXJlQmluZEdyb3VwS2V5LCB0ZXh0dXJlKTtcbiAgICB9XG5cbiAgICBjb25zdCBzYW1wbGVyQmluZEdyb3VwS2V5ID0gYCR7c2FtcGxlckxheW91dEtleX18JHtzYW1wbGVyUmVzb3VyY2VLZXl9YDtcbiAgICBsZXQgc2FtcGxlciA9IHRoaXMuX19zYW1wbGVyQmluZEdyb3VwQ2FjaGUuZ2V0KHNhbXBsZXJCaW5kR3JvdXBLZXkpO1xuICAgIGNvbnN0IHNhbXBsZXJMYXlvdXQgPSB0aGlzLl9fZ2V0U2FtcGxlckJpbmRHcm91cExheW91dChzYW1wbGVyTGF5b3V0S2V5KTtcbiAgICBpZiAoc2FtcGxlciA9PSBudWxsKSB7XG4gICAgICBjb25zdCBlbnRyaWVzOiBHUFVCaW5kR3JvdXBFbnRyeVtdID0gW107XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IGJpbmRpbmdzLmNvdW50OyBpKyspIHtcbiAgICAgICAgZW50cmllcy5wdXNoKHsgYmluZGluZzogYmluZGluZ3Muc2xvdHNbaV0sIHJlc291cmNlOiBiaW5kaW5ncy5zYW1wbGVyc1tpXSB9KTtcbiAgICAgIH1cbiAgICAgIHNhbXBsZXIgPSB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlciEuZ3B1RGV2aWNlLmNyZWF0ZUJpbmRHcm91cCh7IGxheW91dDogc2FtcGxlckxheW91dCwgZW50cmllcyB9KTtcbiAgICAgIHRoaXMuX19zYW1wbGVyQmluZEdyb3VwQ2FjaGUuc2V0KHNhbXBsZXJCaW5kR3JvdXBLZXksIHNhbXBsZXIpO1xuICAgIH1cblxuICAgIGNvbnN0IHBpcGVsaW5lTGF5b3V0S2V5ID0gYCR7dGhpcy5fX2JpbmRHcm91cExheW91dEtleVN0b3JhZ2VCdWZmZXJ9IyR7dGV4dHVyZUxheW91dEtleX0jJHtzYW1wbGVyTGF5b3V0S2V5fWA7XG4gICAgbGV0IHBpcGVsaW5lTGF5b3V0ID0gdGhpcy5fX3BpcGVsaW5lTGF5b3V0Q2FjaGUuZ2V0KHBpcGVsaW5lTGF5b3V0S2V5KTtcbiAgICBpZiAocGlwZWxpbmVMYXlvdXQgPT0gbnVsbCkge1xuICAgICAgcGlwZWxpbmVMYXlvdXQgPSB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlciEuZ3B1RGV2aWNlLmNyZWF0ZVBpcGVsaW5lTGF5b3V0KHtcbiAgICAgICAgYmluZEdyb3VwTGF5b3V0czogW1xuICAgICAgICAgIHRoaXMuX19iaW5kR3JvdXBMYXlvdXRTdG9yYWdlQnVmZmVyISxcbiAgICAgICAgICB0ZXh0dXJlTGF5b3V0LFxuICAgICAgICAgIHNhbXBsZXJMYXlvdXQsXG4gICAgICAgICAgdGhpcy5fX2RyYXdQYXJhbWV0ZXJzLmdldEJpbmRHcm91cExheW91dCgpISxcbiAgICAgICAgXSxcbiAgICAgIH0pO1xuICAgICAgdGhpcy5fX3BpcGVsaW5lTGF5b3V0Q2FjaGUuc2V0KHBpcGVsaW5lTGF5b3V0S2V5LCBwaXBlbGluZUxheW91dCk7XG4gICAgfVxuXG4gICAgbGV0IHJlc3VsdCA9IHRoaXMuX19kcmF3QmluZEdyb3VwcztcbiAgICBpZiAocmVzdWx0ID09IG51bGwpIHtcbiAgICAgIHJlc3VsdCA9IHsgc3RvcmFnZSwgdGV4dHVyZSwgc2FtcGxlciwgcGlwZWxpbmVMYXlvdXQsIHBpcGVsaW5lTGF5b3V0S2V5IH07XG4gICAgICB0aGlzLl9fZHJhd0JpbmRHcm91cHMgPSByZXN1bHQ7XG4gICAgfSBlbHNlIHtcbiAgICAgIHJlc3VsdC5zdG9yYWdlID0gc3RvcmFnZTtcbiAgICAgIHJlc3VsdC50ZXh0dXJlID0gdGV4dHVyZTtcbiAgICAgIHJlc3VsdC5zYW1wbGVyID0gc2FtcGxlcjtcbiAgICAgIHJlc3VsdC5waXBlbGluZUxheW91dCA9IHBpcGVsaW5lTGF5b3V0O1xuICAgICAgcmVzdWx0LnBpcGVsaW5lTGF5b3V0S2V5ID0gcGlwZWxpbmVMYXlvdXRLZXk7XG4gICAgfVxuICAgIHJldHVybiByZXN1bHQ7XG4gIH1cblxuICBwcml2YXRlIF9fZ2V0VGV4dHVyZUJpbmRHcm91cExheW91dChsYXlvdXRLZXk6IHN0cmluZyk6IEdQVUJpbmRHcm91cExheW91dCB7XG4gICAgY29uc3QgY2FjaGVkID0gdGhpcy5fX2JpbmRHcm91cExheW91dENhY2hlLmdldChsYXlvdXRLZXkpO1xuICAgIGlmIChjYWNoZWQgIT0gbnVsbCkge1xuICAgICAgcmV0dXJuIGNhY2hlZDtcbiAgICB9XG4gICAgY29uc3QgYmluZGluZ3MgPSB0aGlzLl9fdGV4dHVyZVNhbXBsZXJCaW5kaW5ncztcbiAgICBjb25zdCBlbnRyaWVzOiBHUFVCaW5kR3JvdXBMYXlvdXRFbnRyeVtdID0gW107XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBiaW5kaW5ncy5jb3VudDsgaSsrKSB7XG4gICAgICBlbnRyaWVzLnB1c2goe1xuICAgICAgICBiaW5kaW5nOiBiaW5kaW5ncy5zbG90c1tpXSxcbiAgICAgICAgdGV4dHVyZTogeyB2aWV3RGltZW5zaW9uOiBiaW5kaW5ncy5kaW1lbnNpb25zW2ldIH0sXG4gICAgICAgIHZpc2liaWxpdHk6IGJpbmRpbmdzLnZpc2liaWxpdGllc1tpXSxcbiAgICAgIH0pO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX2dldE9yQ3JlYXRlQmluZEdyb3VwTGF5b3V0KGxheW91dEtleSwgZW50cmllcyk7XG4gIH1cblxuICBwcml2YXRlIF9fZ2V0U2FtcGxlckJpbmRHcm91cExheW91dChsYXlvdXRLZXk6IHN0cmluZyk6IEdQVUJpbmRHcm91cExheW91dCB7XG4gICAgY29uc3QgY2FjaGVkID0gdGhpcy5fX2JpbmRHcm91cExheW91dENhY2hlLmdldChsYXlvdXRLZXkpO1xuICAgIGlmIChjYWNoZWQgIT0gbnVsbCkge1xuICAgICAgcmV0dXJuIGNhY2hlZDtcbiAgICB9XG4gICAgY29uc3QgYmluZGluZ3MgPSB0aGlzLl9fdGV4dHVyZVNhbXBsZXJCaW5kaW5ncztcbiAgICBjb25zdCBlbnRyaWVzOiBHUFVCaW5kR3JvdXBMYXlvdXRFbnRyeVtdID0gW107XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBiaW5kaW5ncy5jb3VudDsgaSsrKSB7XG4gICAgICBlbnRyaWVzLnB1c2goe1xuICAgICAgICBiaW5kaW5nOiBiaW5kaW5ncy5zbG90c1tpXSxcbiAgICAgICAgc2FtcGxlcjogeyB0eXBlOiAnZmlsdGVyaW5nJyB9LFxuICAgICAgICB2aXNpYmlsaXR5OiBiaW5kaW5ncy52aXNpYmlsaXRpZXNbaV0sXG4gICAgICB9KTtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX19nZXRPckNyZWF0ZUJpbmRHcm91cExheW91dChsYXlvdXRLZXksIGVudHJpZXMpO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUEsU0FBUyx1QkFBdUI7QUFDaEMsU0FBUyx1QkFBdUI7QUFFaEMsU0FBUyxVQUFVO0FBR25CLFNBQVMsbUJBQW1CO0FBQzVCLFNBQVMsa0NBQWtDO0FBQzNDLFNBQVMsK0JBQStCO0FBRXhDLFNBQVMsb0JBQW9CO0FBMkR0QixJQUFNLG1CQUFOLE1BQXVCO0FBQUEsRUFpQzVCLFlBQVksV0FBcUM7QUE1QmpELFNBQVFBLEtBQW9DO0FBRTVDO0FBQUEsU0FBUUMsS0FBdUQsQ0FBQztBQUtoRSxTQUFRQyxLQUEwRCxvQkFBSSxJQUFJO0FBQzFFLFNBQVFDLEtBQXdELG9CQUFJLElBQUk7QUFFeEU7QUFBQSxTQUFRQyxLQUFxRCxvQkFBSSxJQUFJO0FBRXJFO0FBQUEsU0FBUUMsS0FBcUQsb0JBQUksSUFBSTtBQUVyRTtBQUFBLFNBQVFDLEtBQXlGLG9CQUFJLFFBQVE7QUFFN0c7QUFBQSxTQUFRQyxLQUEwQyxvQkFBSSxRQUFRO0FBQzlELFNBQVFDLEtBQXFCO0FBQzdCLFNBQVFDLEtBQW1EO0FBQUEsTUFDekQsT0FBTztBQUFBLE1BQ1AsT0FBTyxDQUFDO0FBQUEsTUFDUixZQUFZLENBQUM7QUFBQSxNQUNiLGNBQWMsQ0FBQztBQUFBLE1BQ2YsT0FBTyxDQUFDO0FBQUEsTUFDUixVQUFVLENBQUM7QUFBQSxJQUNiO0FBSUUsU0FBS0MsS0FBYztBQUFBLEVBQ3JCO0FBQUEsRUFFQSxJQUFZQyxLQUF5RDtBQUNuRSxXQUFPLEtBQUtELEdBQVksaUJBQWlCO0FBQUEsRUFDM0M7QUFBQSxFQUVRRSxHQUFjLFFBQTBEO0FBQzlFLFdBQU8sS0FBS0YsR0FBWSxZQUFZLE1BQU07QUFBQSxFQUM1QztBQUFBLEVBRUEsSUFBWUcsS0FBeUM7QUFDbkQsV0FBTyxLQUFLSCxHQUFZLGtCQUFrQjtBQUFBLEVBQzVDO0FBQUEsRUFFQSxJQUFZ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RUFFUVMsR0FBNEIsV0FBdUM7QUFDekUsVUFBTSxTQUFTLEtBQUsxQixHQUF1QixJQUFJLFNBQVM7QUFDeEQsUUFBSSxVQUFVLE1BQU07QUFDbEIsYUFBTztBQUFBLElBQ1Q7QUFDQSxVQUFNLFdBQVcsS0FBS087QUFDdEIsVUFBTSxVQUFxQyxDQUFDO0FBQzVDLGFBQVMsSUFBSSxHQUFHLElBQUksU0FBUyxPQUFPLEtBQUs7QUFDdkMsY0FBUSxLQUFLO0FBQUEsUUFDWCxTQUFTLFNBQVMsTUFBTSxDQUFDO0FBQUEsUUFDekIsU0FBUyxFQUFFLE1BQU0sWUFBWTtBQUFBLFFBQzdCLFlBQVksU0FBUyxhQUFhLENBQUM7QUFBQSxNQUNyQyxDQUFDO0FBQUEsSUFDSDtBQUNBLFdBQU8sS0FBS1UsR0FBNkIsV0FBVyxPQUFPO0FBQUEsRUFDN0Q7QUFDRjsiLAogICJuYW1lcyI6IFsiX19iaW5kR3JvdXBMYXlvdXRLZXlTdG9yYWdlQnVmZmVyIiwgIl9fc3RvcmFnZUJpbmRHcm91cEJ1ZmZlcnMiLCAiX19iaW5kR3JvdXBMYXlvdXRDYWNoZSIsICJfX3BpcGVsaW5lTGF5b3V0Q2FjaGUiLCAiX190ZXh0dXJlQmluZEdyb3VwQ2FjaGUiLCAiX19zYW1wbGVyQmluZEdyb3VwQ2FjaGUiLCAiX19kdW1teVRleHR1cmVWaWV3cyIsICJfX2dwdU9iamVjdElkcyIsICJfX2dwdU9iamVjdElkQ291bnQiLCAiX190ZXh0dXJlU2FtcGxlckJpbmRpbmdzIiwgIl9fcmVzb3VyY2VzIiwgIl9fd2ViR3B1RGV2aWNlV3JhcHBlciIsICJfX2dldFJlc291cmNlIiwgIl9fc3RvcmFnZUJ1ZmZlcnMiLCAiX19kcmF3UGFyYW1ldGVycyIsICJfX2NsZWFyUmVuZGVyQnVuZGxlQ2FjaGUiLCAiX19iaW5kR3JvdXBTdG9yYWdlQnVmZmVyIiwgIl9fZ2V0RGVmb3JtZWRWZXJ0aWNlc0J1ZmZlciIsICJfX2dldEdwdU9iamVjdElkIiwgIl9fZ2V0T3JDcmVhdGVCaW5kR3JvdXBMYXlvdXQiLCAiX19nZXREdW1teVRleHR1cmVWaWV3IiwgIl9fZHVtbXlEZWZvcm1lZFZlcnRpY2VzQnVmZmVyIiwgIl9fZ2V0U3RvcmFnZUJpbmRHcm91cCIsICJfX2R1bW15QmxlbmRTaGFwZUJ1ZmZlciIsICJfX2JpbmRHcm91cExheW91dFN0b3JhZ2VCdWZmZXIiLCAiX19wdXNoVGV4dHVyZVNhbXBsZXJCaW5kaW5nIiwgIl9fY29sbGVjdFRleHR1cmVTYW1wbGVyQmluZGluZ3MiLCAiX19nZXRUZXh0dXJlQmluZEdyb3VwTGF5b3V0IiwgIl9fZ2V0U2FtcGxlckJpbmRHcm91cExheW91dCIsICJfX2RyYXdCaW5kR3JvdXBzIl0KfQo=
