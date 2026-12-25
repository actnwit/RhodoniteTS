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
    this.NH = "";
    /** The buffers bound by `__bindGroupStorageBuffer`, used to detect when it must be recreated. */
    this.HH = [];
    this.FH = /* @__PURE__ */ new Map();
    this.QH = /* @__PURE__ */ new Map();
    /** Group 1 (textures), keyed by layout and bound texture views. */
    this.IH = /* @__PURE__ */ new Map();
    /** Group 2 (samplers), keyed by layout and bound samplers. */
    this.JH = /* @__PURE__ */ new Map();
    /** Views created for dummy textures when a texture has no view yet, by texture and dimension. */
    this.RH = /* @__PURE__ */ new WeakMap();
    /** Identifiers of GPU objects used to build cache keys. */
    this.SH = /* @__PURE__ */ new WeakMap();
    this.VH = 0;
    this.EH = {
      count: 0,
      slots: [],
      dimensions: [],
      visibilities: [],
      views: [],
      samplerCount: 0,
      samplers: [],
      samplerVisibilities: []
    };
    this.lD = resources;
  }
  get jH() {
    return this.lD.getDeviceWrapper();
  }
  kH(handle) {
    return this.lD.getResource(handle);
  }
  get CH() {
    return this.lD.getStorageBuffers();
  }
  get WH() {
    return this.lD.getDrawParameters();
  }
  wH() {
    this.lD.clearRenderBundleCache();
  }
  /**
   * Clears the bind groups cached for the deleted textures and the group 0 bind group.
   */
  clearCache() {
    this.IH.clear();
    this.JH.clear();
    this.DH = void 0;
    this.HH.length = 0;
  }
  /**
   * Whether the group 0 bind group binds other buffers than the current storage and morph buffers
   * (for example after WebGpuStorageBuffers replaced one of them).
   */
  isStorageBindGroupStale() {
    const buffers = this.HH;
    return this.DH != null && (buffers[0] !== this.CH.getStorageBuffer() || buffers[1] !== this.CH.getStorageBlendShapeBuffer() || buffers[2] !== this.CH.getUniformMorphOffsetsBuffer() || buffers[3] !== this.CH.getUniformMorphWeightsBuffer() || buffers[4] !== this.KH());
  }
  /**
   * Returns a stable identifier of a GPU object for cache keys.
   */
  UH(obj) {
    let id = this.SH.get(obj);
    if (id === void 0) {
      id = ++this.VH;
      this.SH.set(obj, id);
    }
    return id;
  }
  /**
   * Returns the bind group layout for the given descriptor, shared by every bind group and pipeline
   * layout with the same descriptor.
   */
  LH(key, entries) {
    let layout = this.FH.get(key);
    if (layout == null) {
      layout = this.jH.gpuDevice.createBindGroupLayout({ entries });
      this.FH.set(key, layout);
    }
    return layout;
  }
  /**
   * Returns the view of a dummy texture with the given dimension. The view is created once per texture.
   */
  XH(gpuTexture, dimension) {
    let views = this.RH.get(gpuTexture);
    if (views == null) {
      views = /* @__PURE__ */ new Map();
      this.RH.set(gpuTexture, views);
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
  KH() {
    var _a, _b, _c;
    const deformedVerticesBuffer = (_a = this.lD.getGpuCulling()) == null ? void 0 : _a.deformedVerticesBuffer;
    if (deformedVerticesBuffer != null) {
      return deformedVerticesBuffer;
    }
    (_c = this[_b = "PH"]) != null ? _c : this[_b] = this.jH.gpuDevice.createBuffer({
      size: 32,
      usage: GPUBufferUsage.STORAGE
    });
    return this.PH;
  }
  /**
   * Returns the group 0 bind group (storage buffer, blend shape buffer, morph uniform buffers, deformed vertices).
   * It is recreated only when one of those buffers is replaced.
   */
  YH() {
    var _a, _b;
    const buffers = this.HH;
    if (this.DH != null && buffers[0] === this.CH.getStorageBuffer() && buffers[1] === this.CH.getStorageBlendShapeBuffer() && buffers[2] === this.CH.getUniformMorphOffsetsBuffer() && buffers[3] === this.CH.getUniformMorphWeightsBuffer() && buffers[4] === this.KH()) {
      return this.DH;
    }
    buffers[0] = this.CH.getStorageBuffer();
    buffers[1] = this.CH.getStorageBlendShapeBuffer();
    buffers[2] = this.CH.getUniformMorphOffsetsBuffer();
    buffers[3] = this.CH.getUniformMorphWeightsBuffer();
    buffers[4] = this.KH();
    const gpuDevice = this.jH.gpuDevice;
    const visibility = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
    const entries = [];
    const layoutEntries = [];
    let layoutKey = "";
    const storageBuffer = this.CH.getStorageBuffer();
    if (storageBuffer != null) {
      entries.push({ binding: 0, resource: { buffer: storageBuffer } });
      layoutEntries.push({ binding: 0, buffer: { type: "read-only-storage" }, visibility });
      layoutKey += "s";
    }
    let blendShapeBuffer = this.CH.getStorageBlendShapeBuffer();
    if (blendShapeBuffer == null) {
      (_b = this[_a = "OH"]) != null ? _b : this[_a] = gpuDevice.createBuffer({
        size: 16,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.STORAGE
      });
      blendShapeBuffer = this.OH;
    }
    entries.push({ binding: 1, resource: { buffer: blendShapeBuffer } });
    layoutEntries.push({ binding: 1, buffer: { type: "read-only-storage" }, visibility });
    layoutKey += "b";
    const morphOffsetsBuffer = this.CH.getUniformMorphOffsetsBuffer();
    if (morphOffsetsBuffer != null) {
      entries.push({ binding: 2, resource: { buffer: morphOffsetsBuffer } });
      layoutEntries.push({ binding: 2, buffer: { type: "uniform" }, visibility });
      layoutKey += "o";
    }
    const morphWeightsBuffer = this.CH.getUniformMorphWeightsBuffer();
    if (morphWeightsBuffer != null) {
      entries.push({ binding: 3, resource: { buffer: morphWeightsBuffer } });
      layoutEntries.push({ binding: 3, buffer: { type: "uniform" }, visibility });
      layoutKey += "w";
    }
    entries.push({ binding: 4, resource: { buffer: buffers[4] } });
    layoutEntries.push({ binding: 4, buffer: { type: "read-only-storage" }, visibility: GPUShaderStage.VERTEX });
    layoutKey += "d";
    layoutKey = `storage:${layoutKey}`;
    const layout = this.LH(layoutKey, layoutEntries);
    this.DH = gpuDevice.createBindGroup({ layout, entries });
    this.MH = layout;
    this.NH = layoutKey;
    this.wH();
    return this.DH;
  }
  /**
   * Appends a texture binding to `__textureSamplerBindings` and binds its sampler at its sampler binding, unless
   * another texture sharing the binding bound one already (they sample identically).
   */
  GH(slot, dimension, visibility, view, samplerBinding, sampler) {
    const bindings = this.EH;
    const i = bindings.count++;
    bindings.slots[i] = slot;
    bindings.dimensions[i] = dimension;
    bindings.visibilities[i] = visibility;
    bindings.views[i] = view;
    if (bindings.samplers[samplerBinding] == null) {
      bindings.samplers[samplerBinding] = sampler;
    }
    bindings.samplerVisibilities[samplerBinding] |= visibility;
  }
  /**
   * Collects the textures and samplers bound by a material into `__textureSamplerBindings`.
   * The IBL cube maps come from the environment of the render pass, not from the material.
   */
  ZH(engine, material, diffuseCubeMap, specularCubeMap, sheenCubeMap) {
    const bindings = this.EH;
    const samplerAssignment = material._getSamplerAssignment();
    bindings.count = 0;
    bindings.samplerCount = samplerAssignment.count;
    for (let i = 0; i < samplerAssignment.count; i++) {
      bindings.samplers[i] = void 0;
      bindings.samplerVisibilities[i] = 0;
    }
    const samplerBindings = samplerAssignment.bindings;
    const resources = { get: (handle) => this.kH(handle) };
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
        gpuTextureView = this.XH(gpuTexture, dimension);
      }
      if (!sampler.created) {
        sampler.create();
      }
      const gpuSampler = resources.get(sampler._samplerResourceUid);
      this.GH(
        slot,
        dimension,
        visibility,
        gpuTextureView,
        samplerBindings.get(info.semantic),
        gpuSampler
      );
    }
    const dummyCubeTexture = dummyTextures.dummyBlackCubeTexture;
    const dummyCubeTextureView = () => resources.get(dummyCubeTexture._textureViewResourceUid);
    const dummyCubeSampler = () => resources.get(dummyCubeTexture._samplerResourceUid);
    const diffuseEnvValue = material._getTextureBinding(ShaderSemantics.DiffuseEnvTexture.str);
    if (Is.exist(diffuseEnvValue)) {
      const view = resources.get(Is.exist(diffuseCubeMap) ? diffuseCubeMap._textureViewResourceUid : -1);
      const sampler = resources.get(Is.exist(diffuseCubeMap) ? diffuseCubeMap._samplerResourceUid : -1);
      this.GH(
        diffuseEnvValue[0],
        "cube",
        visibility,
        view != null ? view : dummyCubeTextureView(),
        samplerBindings.get(ShaderSemantics.DiffuseEnvTexture.str),
        sampler != null ? sampler : dummyCubeSampler()
      );
    }
    const specularEnvValue = material._getTextureBinding(ShaderSemantics.SpecularEnvTexture.str);
    if (Is.exist(specularEnvValue)) {
      const view = resources.get(Is.exist(specularCubeMap) ? specularCubeMap._textureViewResourceUid : -1);
      const sampler = resources.get(Is.exist(specularCubeMap) ? specularCubeMap._samplerResourceUid : -1);
      this.GH(
        specularEnvValue[0],
        "cube",
        visibility,
        view != null ? view : dummyCubeTextureView(),
        samplerBindings.get(ShaderSemantics.SpecularEnvTexture.str),
        sampler != null ? sampler : dummyCubeSampler()
      );
    }
    const sheenEnvValue = material._getTextureBinding(ShaderSemantics.SheenEnvTexture.str);
    if (Is.exist(sheenEnvValue)) {
      const sheenSource = Is.exist(sheenCubeMap) ? sheenCubeMap : specularCubeMap;
      const view = Is.exist(sheenSource) ? resources.get(sheenSource._textureViewResourceUid) : void 0;
      const sampler = Is.exist(sheenSource) ? resources.get(sheenSource._samplerResourceUid) : void 0;
      this.GH(
        sheenEnvValue[0],
        "cube",
        GPUShaderStage.FRAGMENT,
        view != null ? view : dummyCubeTextureView(),
        samplerBindings.get(ShaderSemantics.SheenEnvTexture.str),
        sampler != null ? sampler : dummyCubeSampler()
      );
    }
    for (let i = 0; i < bindings.samplerCount; i++) {
      if (bindings.samplers[i] == null) {
        bindings.samplers[i] = dummyCubeSampler();
        bindings.samplerVisibilities[i] = visibility;
      }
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
    const storage = this.YH();
    this.ZH(engine, material, diffuseCubeMap, specularCubeMap, sheenCubeMap);
    const bindings = this.EH;
    let textureLayoutKey = "texture:";
    let samplerLayoutKey = "sampler:";
    let textureResourceKey = "";
    let samplerResourceKey = "";
    for (let i = 0; i < bindings.count; i++) {
      textureLayoutKey += `${bindings.slots[i]}/${bindings.dimensions[i]}/${bindings.visibilities[i]},`;
      textureResourceKey += `${this.UH(bindings.views[i])},`;
    }
    for (let i = 0; i < bindings.samplerCount; i++) {
      samplerLayoutKey += `${bindings.samplerVisibilities[i]},`;
      samplerResourceKey += `${this.UH(bindings.samplers[i])},`;
    }
    const textureBindGroupKey = `${textureLayoutKey}|${textureResourceKey}`;
    let texture = this.IH.get(textureBindGroupKey);
    const textureLayout = this._H(textureLayoutKey);
    if (texture == null) {
      const entries = [];
      for (let i = 0; i < bindings.count; i++) {
        entries.push({ binding: bindings.slots[i], resource: bindings.views[i] });
      }
      texture = this.jH.gpuDevice.createBindGroup({ layout: textureLayout, entries });
      this.IH.set(textureBindGroupKey, texture);
    }
    const samplerBindGroupKey = `${samplerLayoutKey}|${samplerResourceKey}`;
    let sampler = this.JH.get(samplerBindGroupKey);
    const samplerLayout = this.$H(samplerLayoutKey);
    if (sampler == null) {
      const entries = [];
      for (let i = 0; i < bindings.samplerCount; i++) {
        entries.push({ binding: i, resource: bindings.samplers[i] });
      }
      sampler = this.jH.gpuDevice.createBindGroup({ layout: samplerLayout, entries });
      this.JH.set(samplerBindGroupKey, sampler);
    }
    const pipelineLayoutKey = `${this.NH}#${textureLayoutKey}#${samplerLayoutKey}`;
    let pipelineLayout = this.QH.get(pipelineLayoutKey);
    if (pipelineLayout == null) {
      pipelineLayout = this.jH.gpuDevice.createPipelineLayout({
        bindGroupLayouts: [
          this.MH,
          textureLayout,
          samplerLayout,
          this.WH.getBindGroupLayout()
        ]
      });
      this.QH.set(pipelineLayoutKey, pipelineLayout);
    }
    let result = this.TH;
    if (result == null) {
      result = { storage, texture, sampler, pipelineLayout, pipelineLayoutKey };
      this.TH = result;
    } else {
      result.storage = storage;
      result.texture = texture;
      result.sampler = sampler;
      result.pipelineLayout = pipelineLayout;
      result.pipelineLayoutKey = pipelineLayoutKey;
    }
    return result;
  }
  _H(layoutKey) {
    const cached = this.FH.get(layoutKey);
    if (cached != null) {
      return cached;
    }
    const bindings = this.EH;
    const entries = [];
    for (let i = 0; i < bindings.count; i++) {
      entries.push({
        binding: bindings.slots[i],
        texture: { viewDimension: bindings.dimensions[i] },
        visibility: bindings.visibilities[i]
      });
    }
    return this.LH(layoutKey, entries);
  }
  $H(layoutKey) {
    const cached = this.FH.get(layoutKey);
    if (cached != null) {
      return cached;
    }
    const bindings = this.EH;
    const entries = [];
    for (let i = 0; i < bindings.samplerCount; i++) {
      entries.push({
        binding: i,
        sampler: { type: "filtering" },
        visibility: bindings.samplerVisibilities[i]
      });
    }
    return this.LH(layoutKey, entries);
  }
};
export {
  WebGpuBindGroups
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdwdS9kcmF3L1dlYkdwdUJpbmRHcm91cHMudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7IENvbXBvc2l0aW9uVHlwZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvQ29tcG9zaXRpb25UeXBlJztcbmltcG9ydCB7IFNoYWRlclNlbWFudGljcyB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvU2hhZGVyU2VtYW50aWNzJztcbmltcG9ydCB0eXBlIHsgTWF0ZXJpYWwgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL21hdGVyaWFscy9jb3JlL01hdGVyaWFsJztcbmltcG9ydCB7IElzIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9taXNjL0lzJztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB0eXBlIHsgQWJzdHJhY3RUZXh0dXJlIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi90ZXh0dXJlcy9BYnN0cmFjdFRleHR1cmUnO1xuaW1wb3J0IHsgQ3ViZVRleHR1cmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3RleHR1cmVzL0N1YmVUZXh0dXJlJztcbmltcG9ydCB7IFJlbmRlclRhcmdldFRleHR1cmUyREFycmF5IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi90ZXh0dXJlcy9SZW5kZXJUYXJnZXRUZXh0dXJlMkRBcnJheSc7XG5pbXBvcnQgeyBSZW5kZXJUYXJnZXRUZXh0dXJlQ3ViZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vdGV4dHVyZXMvUmVuZGVyVGFyZ2V0VGV4dHVyZUN1YmUnO1xuaW1wb3J0IHR5cGUgeyBTYW1wbGVyIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi90ZXh0dXJlcy9TYW1wbGVyJztcbmltcG9ydCB7IFRleHR1cmVBcnJheSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vdGV4dHVyZXMvVGV4dHVyZUFycmF5JztcbmltcG9ydCB0eXBlIHsgV2ViR1BVUmVzb3VyY2VIYW5kbGUgfSBmcm9tICcuLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgdHlwZSB7IFdlYkdwdVN0b3JhZ2VCdWZmZXJzIH0gZnJvbSAnLi4vYnVmZmVycy9XZWJHcHVTdG9yYWdlQnVmZmVycyc7XG5pbXBvcnQgdHlwZSB7IFdlYkdwdURldmljZVdyYXBwZXIgfSBmcm9tICcuLi9jb250ZXh0L1dlYkdwdURldmljZVdyYXBwZXInO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVHcHVDdWxsaW5nIH0gZnJvbSAnLi4vZ3B1RHJpdmVuL1dlYkdwdUdwdUN1bGxpbmcnO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVSZXNvdXJjZSB9IGZyb20gJy4uL3Jlc291cmNlcy9XZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnknO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVEcmF3UGFyYW1ldGVycyB9IGZyb20gJy4vV2ViR3B1RHJhd1BhcmFtZXRlcnMnO1xuXG4vKipcbiAqIEJpbmRpbmdzIGNvbGxlY3RlZCBmb3IgdGhlIHRleHR1cmUgKGdyb3VwIDEpIGFuZCBzYW1wbGVyIChncm91cCAyKSBiaW5kIGdyb3VwcyBvZiBhIGRyYXcuIFRoZSB0ZXh0dXJlcyBhcmUgYm91bmQgYXRcbiAqIHRoZWlyIHNsb3RzOyB0aGUgc2FtcGxlcnMgYXQgdGhlIGJpbmRpbmdzIG9mIHRoZSBtYXRlcmlhbCdzIHNhbXBsZXIgYXNzaWdubWVudCAoYE1hdGVyaWFsLl9nZXRTYW1wbGVyQXNzaWdubWVudGApLFxuICogd2hlcmUgdGV4dHVyZXMgd2hvc2Ugc2FtcGxlcnMgc2FtcGxlIGlkZW50aWNhbGx5IHNoYXJlIG9uZS5cbiAqL1xudHlwZSBUZXh0dXJlU2FtcGxlckJpbmRpbmdzID0ge1xuICBjb3VudDogbnVtYmVyO1xuICBzbG90czogbnVtYmVyW107XG4gIGRpbWVuc2lvbnM6IEdQVVRleHR1cmVWaWV3RGltZW5zaW9uW107XG4gIHZpc2liaWxpdGllczogbnVtYmVyW107XG4gIHZpZXdzOiBHUFVUZXh0dXJlVmlld1tdO1xuICBzYW1wbGVyQ291bnQ6IG51bWJlcjtcbiAgLyoqIEJ5IHNhbXBsZXIgYmluZGluZzsgdW5kZWZpbmVkIHVudGlsIGEgdGV4dHVyZSB1c2luZyB0aGUgYmluZGluZyBpcyBjb2xsZWN0ZWQuICovXG4gIHNhbXBsZXJzOiAoR1BVU2FtcGxlciB8IHVuZGVmaW5lZClbXTtcbiAgLyoqIEJ5IHNhbXBsZXIgYmluZGluZzogdGhlIHN0YWdlcyBvZiB0aGUgdGV4dHVyZXMgdGhhdCB1c2UgaXQuICovXG4gIHNhbXBsZXJWaXNpYmlsaXRpZXM6IG51bWJlcltdO1xufTtcblxuLyoqIEJpbmQgZ3JvdXBzIGFuZCB0aGVpciBsYXlvdXRzIHVzZWQgYnkgYSBkcmF3LCBzaGFyZWQgYnkgZXZlcnkgZHJhdyB3aXRoIHRoZSBzYW1lIGNvbnRlbnQuICovXG5leHBvcnQgdHlwZSBEcmF3QmluZEdyb3VwcyA9IHtcbiAgc3RvcmFnZTogR1BVQmluZEdyb3VwO1xuICB0ZXh0dXJlOiBHUFVCaW5kR3JvdXA7XG4gIHNhbXBsZXI6IEdQVUJpbmRHcm91cDtcbiAgcGlwZWxpbmVMYXlvdXQ6IEdQVVBpcGVsaW5lTGF5b3V0O1xuICBwaXBlbGluZUxheW91dEtleTogc3RyaW5nO1xufTtcblxuLyoqXG4gKiBXaGF0IGBXZWJHcHVCaW5kR3JvdXBzYCBuZWVkcyBmcm9tIHRoZSByZXNvdXJjZSByZXBvc2l0b3J5IHRoYXQgb3ducyBpdC5cbiAqL1xuZXhwb3J0IGludGVyZmFjZSBXZWJHcHVCaW5kR3JvdXBSZXNvdXJjZXMge1xuICAvKiogVGhlIGRldmljZSB3cmFwcGVyLCB3aGljaCBpcyBzZXQgd2hlbiB0aGUgcmVwb3NpdG9yeSBpcyBnaXZlbiBhIGRldmljZS4gKi9cbiAgZ2V0RGV2aWNlV3JhcHBlcigpOiBXZWJHcHVEZXZpY2VXcmFwcGVyIHwgdW5kZWZpbmVkO1xuICAvKiogUmV0dXJucyB0aGUgV2ViR1BVIG9iamVjdCBvZiBhIHJlc291cmNlIGhhbmRsZS4gKi9cbiAgZ2V0UmVzb3VyY2UoaGFuZGxlOiBXZWJHUFVSZXNvdXJjZUhhbmRsZSk6IFdlYkdwdVJlc291cmNlIHwgdW5kZWZpbmVkO1xuICAvKiogVGhlIEdQVSBjdWxsaW5nIGNvbXB1dGUgcGFzcywgd2hvc2UgZGVmb3JtZWQgdmVydGV4IGJ1ZmZlciBpcyBib3VuZCBhdCBncm91cCAwIHdoaWxlIGl0IHJ1bnMuICovXG4gIGdldEdwdUN1bGxpbmcoKTogV2ViR3B1R3B1Q3VsbGluZyB8IHVuZGVmaW5lZDtcbiAgLyoqIFRoZSBzdG9yYWdlIGFuZCBtb3JwaCBidWZmZXJzIGJvdW5kIGF0IGdyb3VwIDAuICovXG4gIGdldFN0b3JhZ2VCdWZmZXJzKCk6IFdlYkdwdVN0b3JhZ2VCdWZmZXJzO1xuICAvKiogVGhlIGRyYXcgcGFyYW1ldGVycyBiaW5kIGdyb3VwIGxheW91dCB1c2VkIGJ5IHRoZSBwaXBlbGluZSBsYXlvdXRzLiAqL1xuICBnZXREcmF3UGFyYW1ldGVycygpOiBXZWJHcHVEcmF3UGFyYW1ldGVycztcbiAgLyoqIERyb3BzIHRoZSByZWNvcmRlZCByZW5kZXIgYnVuZGxlcywgd2hpY2ggYmluZCBiaW5kIGdyb3VwcyB0aGF0IG1heSBoYXZlIGJlZW4gcmVwbGFjZWQuICovXG4gIGNsZWFyUmVuZGVyQnVuZGxlQ2FjaGUoKTogdm9pZDtcbn1cblxuLyoqXG4gKiBCdWlsZHMgdGhlIGJpbmQgZ3JvdXBzIG9mIGEgZHJhdzogdGhlIHN0b3JhZ2UgYnVmZmVycyAoZ3JvdXAgMCksIHRoZSB0ZXh0dXJlcyAoZ3JvdXAgMSksIHRoZSBzYW1wbGVyc1xuICogKGdyb3VwIDIpIGFuZCwgd2l0aCB0aGVpciBsYXlvdXRzLCB0aGUgcGlwZWxpbmUgbGF5b3V0IG9mIHRoZSBkcmF3LlxuICpcbiAqIEJpbmQgZ3JvdXBzIGFuZCBwaXBlbGluZXMgYXJlIGNhY2hlZCBpbmRlcGVuZGVudGx5IG9mIGVhY2ggb3RoZXI6XG4gKiAtIEJpbmQgZ3JvdXAgbGF5b3V0cyBhbmQgcGlwZWxpbmUgbGF5b3V0cyBhcmUga2V5ZWQgYnkgdGhlaXIgZGVzY3JpcHRvcnMsIHNvIGV2ZXJ5IHBpcGVsaW5lIGFuZCBiaW5kIGdyb3VwXG4gKiAgIHdpdGggdGhlIHNhbWUgbGF5b3V0IHNoYXJlcyBvbmUgb2JqZWN0LlxuICogLSBCaW5kIGdyb3VwcyBhcmUga2V5ZWQgYnkgdGhlaXIgbGF5b3V0IGFuZCB0aGUgcmVzb3VyY2VzIHRoZXkgYmluZCwgc28gZHJhd3MgYmluZGluZyB0aGUgc2FtZSByZXNvdXJjZXNcbiAqICAgc2hhcmUgb25lIGJpbmQgZ3JvdXAgcmVnYXJkbGVzcyBvZiB0aGUgcGlwZWxpbmUsIG1hdGVyaWFsIG9yIHJlbmRlciBwYXNzLiBTaGFyaW5nIGxldHMgZHJhdygpIHNraXAgYVxuICogICBzZXRCaW5kR3JvdXAoKSB0aGF0IHdvdWxkIHJlYmluZCB0aGUgc2FtZSBncm91cCwgd2hpY2ggaXMgb3RoZXJ3aXNlIHJlcGxheWVkIGJ5IHRoZSBicm93c2VyJ3MgR1BVIHByb2Nlc3NcbiAqICAgZm9yIGV2ZXJ5IGRyYXcgb2YgYSByZW5kZXIgYnVuZGxlIG9uIGV2ZXJ5IGZyYW1lLlxuICpcbiAqIE93bmVkIGJ5IGBXZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnlgLCB3aGljaCBleHBvc2VzIGdldERyYXdCaW5kR3JvdXBzIHRocm91Z2ggaXRzIHB1YmxpYyBtZXRob2RzLlxuICovXG5leHBvcnQgY2xhc3MgV2ViR3B1QmluZEdyb3VwcyB7XG4gIHByaXZhdGUgX19yZXNvdXJjZXM6IFdlYkdwdUJpbmRHcm91cFJlc291cmNlcztcbiAgLyoqIEdyb3VwIDA6IHRoZSBzdG9yYWdlIGJ1ZmZlciwgdGhlIGJsZW5kIHNoYXBlIGJ1ZmZlciBhbmQgdGhlIG1vcnBoIHVuaWZvcm0gYnVmZmVycy4gKi9cbiAgcHJpdmF0ZSBfX2JpbmRHcm91cFN0b3JhZ2VCdWZmZXI/OiBHUFVCaW5kR3JvdXA7XG4gIHByaXZhdGUgX19iaW5kR3JvdXBMYXlvdXRTdG9yYWdlQnVmZmVyPzogR1BVQmluZEdyb3VwTGF5b3V0O1xuICBwcml2YXRlIF9fYmluZEdyb3VwTGF5b3V0S2V5U3RvcmFnZUJ1ZmZlciA9ICcnO1xuICAvKiogVGhlIGJ1ZmZlcnMgYm91bmQgYnkgYF9fYmluZEdyb3VwU3RvcmFnZUJ1ZmZlcmAsIHVzZWQgdG8gZGV0ZWN0IHdoZW4gaXQgbXVzdCBiZSByZWNyZWF0ZWQuICovXG4gIHByaXZhdGUgX19zdG9yYWdlQmluZEdyb3VwQnVmZmVyczogKEdQVUJ1ZmZlciB8IHVuZGVmaW5lZClbXSA9IFtdO1xuICAvKiogQm91bmQgdG8gdGhlIGJsZW5kIHNoYXBlIHNsb3Qgb2YgZ3JvdXAgMCB3aGVuIHRoZXJlIGlzIG5vIGJsZW5kIHNoYXBlIGJ1ZmZlci4gKi9cbiAgcHJpdmF0ZSBfX2R1bW15QmxlbmRTaGFwZUJ1ZmZlcj86IEdQVUJ1ZmZlcjtcbiAgLyoqIEJvdW5kIGF0IGdyb3VwIDAsIGJpbmRpbmcgNCB3aGlsZSB0aGUgR1BVIGN1bGxpbmcgKGFuZCBpdHMgZGVmb3JtZWQgdmVydGV4IGJ1ZmZlcikgZG9lcyBub3QgZXhpc3QuICovXG4gIHByaXZhdGUgX19kdW1teURlZm9ybWVkVmVydGljZXNCdWZmZXI/OiBHUFVCdWZmZXI7XG4gIHByaXZhdGUgX19iaW5kR3JvdXBMYXlvdXRDYWNoZTogTWFwPHN0cmluZywgR1BVQmluZEdyb3VwTGF5b3V0PiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBfX3BpcGVsaW5lTGF5b3V0Q2FjaGU6IE1hcDxzdHJpbmcsIEdQVVBpcGVsaW5lTGF5b3V0PiA9IG5ldyBNYXAoKTtcbiAgLyoqIEdyb3VwIDEgKHRleHR1cmVzKSwga2V5ZWQgYnkgbGF5b3V0IGFuZCBib3VuZCB0ZXh0dXJlIHZpZXdzLiAqL1xuICBwcml2YXRlIF9fdGV4dHVyZUJpbmRHcm91cENhY2hlOiBNYXA8c3RyaW5nLCBHUFVCaW5kR3JvdXA+ID0gbmV3IE1hcCgpO1xuICAvKiogR3JvdXAgMiAoc2FtcGxlcnMpLCBrZXllZCBieSBsYXlvdXQgYW5kIGJvdW5kIHNhbXBsZXJzLiAqL1xuICBwcml2YXRlIF9fc2FtcGxlckJpbmRHcm91cENhY2hlOiBNYXA8c3RyaW5nLCBHUFVCaW5kR3JvdXA+ID0gbmV3IE1hcCgpO1xuICAvKiogVmlld3MgY3JlYXRlZCBmb3IgZHVtbXkgdGV4dHVyZXMgd2hlbiBhIHRleHR1cmUgaGFzIG5vIHZpZXcgeWV0LCBieSB0ZXh0dXJlIGFuZCBkaW1lbnNpb24uICovXG4gIHByaXZhdGUgX19kdW1teVRleHR1cmVWaWV3czogV2Vha01hcDxHUFVUZXh0dXJlLCBNYXA8R1BVVGV4dHVyZVZpZXdEaW1lbnNpb24sIEdQVVRleHR1cmVWaWV3Pj4gPSBuZXcgV2Vha01hcCgpO1xuICAvKiogSWRlbnRpZmllcnMgb2YgR1BVIG9iamVjdHMgdXNlZCB0byBidWlsZCBjYWNoZSBrZXlzLiAqL1xuICBwcml2YXRlIF9fZ3B1T2JqZWN0SWRzOiBXZWFrTWFwPG9iamVjdCwgbnVtYmVyPiA9IG5ldyBXZWFrTWFwKCk7XG4gIHByaXZhdGUgX19ncHVPYmplY3RJZENvdW50ID0gMDtcbiAgcHJpdmF0ZSBfX3RleHR1cmVTYW1wbGVyQmluZGluZ3M6IFRleHR1cmVTYW1wbGVyQmluZGluZ3MgPSB7XG4gICAgY291bnQ6IDAsXG4gICAgc2xvdHM6IFtdLFxuICAgIGRpbWVuc2lvbnM6IFtdLFxuICAgIHZpc2liaWxpdGllczogW10sXG4gICAgdmlld3M6IFtdLFxuICAgIHNhbXBsZXJDb3VudDogMCxcbiAgICBzYW1wbGVyczogW10sXG4gICAgc2FtcGxlclZpc2liaWxpdGllczogW10sXG4gIH07XG4gIHByaXZhdGUgX19kcmF3QmluZEdyb3VwczogRHJhd0JpbmRHcm91cHMgfCB1bmRlZmluZWQ7XG5cbiAgY29uc3RydWN0b3IocmVzb3VyY2VzOiBXZWJHcHVCaW5kR3JvdXBSZXNvdXJjZXMpIHtcbiAgICB0aGlzLl9fcmVzb3VyY2VzID0gcmVzb3VyY2VzO1xuICB9XG5cbiAgcHJpdmF0ZSBnZXQgX193ZWJHcHVEZXZpY2VXcmFwcGVyKCk6IFdlYkdwdURldmljZVdyYXBwZXIgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fcmVzb3VyY2VzLmdldERldmljZVdyYXBwZXIoKTtcbiAgfVxuXG4gIHByaXZhdGUgX19nZXRSZXNvdXJjZShoYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlKTogV2ViR3B1UmVzb3VyY2UgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fcmVzb3VyY2VzLmdldFJlc291cmNlKGhhbmRsZSk7XG4gIH1cblxuICBwcml2YXRlIGdldCBfX3N0b3JhZ2VCdWZmZXJzKCk6IFdlYkdwdVN0b3JhZ2VCdWZmZXJzIHtcbiAgICByZXR1cm4gdGhpcy5fX3Jlc291cmNlcy5nZXRTdG9yYWdlQnVmZmVycygpO1xuICB9XG5cbiAgcHJpdmF0ZSBnZXQgX19kcmF3UGFyYW1ldGVycygpOiBXZWJHcHVEcmF3UGFyYW1ldGVycyB7XG4gICAgcmV0dXJuIHRoaXMuX19yZXNvdXJjZXMuZ2V0RHJhd1BhcmFtZXRlcnMoKTtcbiAgfVxuXG4gIHByaXZhdGUgX19jbGVhclJlbmRlckJ1bmRsZUNhY2hlKCk6IHZvaWQge1xuICAgIHRoaXMuX19yZXNvdXJjZXMuY2xlYXJSZW5kZXJCdW5kbGVDYWNoZSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIENsZWFycyB0aGUgYmluZCBncm91cHMgY2FjaGVkIGZvciB0aGUgZGVsZXRlZCB0ZXh0dXJlcyBhbmQgdGhlIGdyb3VwIDAgYmluZCBncm91cC5cbiAgICovXG4gIGNsZWFyQ2FjaGUoKTogdm9pZCB7XG4gICAgdGhpcy5fX3RleHR1cmVCaW5kR3JvdXBDYWNoZS5jbGVhcigpO1xuICAgIHRoaXMuX19zYW1wbGVyQmluZEdyb3VwQ2FjaGUuY2xlYXIoKTtcbiAgICB0aGlzLl9fYmluZEdyb3VwU3RvcmFnZUJ1ZmZlciA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fc3RvcmFnZUJpbmRHcm91cEJ1ZmZlcnMubGVuZ3RoID0gMDtcbiAgfVxuXG4gIC8qKlxuICAgKiBXaGV0aGVyIHRoZSBncm91cCAwIGJpbmQgZ3JvdXAgYmluZHMgb3RoZXIgYnVmZmVycyB0aGFuIHRoZSBjdXJyZW50IHN0b3JhZ2UgYW5kIG1vcnBoIGJ1ZmZlcnNcbiAgICogKGZvciBleGFtcGxlIGFmdGVyIFdlYkdwdVN0b3JhZ2VCdWZmZXJzIHJlcGxhY2VkIG9uZSBvZiB0aGVtKS5cbiAgICovXG4gIGlzU3RvcmFnZUJpbmRHcm91cFN0YWxlKCk6IGJvb2xlYW4ge1xuICAgIGNvbnN0IGJ1ZmZlcnMgPSB0aGlzLl9fc3RvcmFnZUJpbmRHcm91cEJ1ZmZlcnM7XG4gICAgcmV0dXJuIChcbiAgICAgIHRoaXMuX19iaW5kR3JvdXBTdG9yYWdlQnVmZmVyICE9IG51bGwgJiZcbiAgICAgIChidWZmZXJzWzBdICE9PSB0aGlzLl9fc3RvcmFnZUJ1ZmZlcnMuZ2V0U3RvcmFnZUJ1ZmZlcigpIHx8XG4gICAgICAgIGJ1ZmZlcnNbMV0gIT09IHRoaXMuX19zdG9yYWdlQnVmZmVycy5nZXRTdG9yYWdlQmxlbmRTaGFwZUJ1ZmZlcigpIHx8XG4gICAgICAgIGJ1ZmZlcnNbMl0gIT09IHRoaXMuX19zdG9yYWdlQnVmZmVycy5nZXRVbmlmb3JtTW9ycGhPZmZzZXRzQnVmZmVyKCkgfHxcbiAgICAgICAgYnVmZmVyc1szXSAhPT0gdGhpcy5fX3N0b3JhZ2VCdWZmZXJzLmdldFVuaWZvcm1Nb3JwaFdlaWdodHNCdWZmZXIoKSB8fFxuICAgICAgICBidWZmZXJzWzRdICE9PSB0aGlzLl9fZ2V0RGVmb3JtZWRWZXJ0aWNlc0J1ZmZlcigpKVxuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogUmV0dXJucyBhIHN0YWJsZSBpZGVudGlmaWVyIG9mIGEgR1BVIG9iamVjdCBmb3IgY2FjaGUga2V5cy5cbiAgICovXG4gIHByaXZhdGUgX19nZXRHcHVPYmplY3RJZChvYmo6IG9iamVjdCk6IG51bWJlciB7XG4gICAgbGV0IGlkID0gdGhpcy5fX2dwdU9iamVjdElkcy5nZXQob2JqKTtcbiAgICBpZiAoaWQgPT09IHVuZGVmaW5lZCkge1xuICAgICAgaWQgPSArK3RoaXMuX19ncHVPYmplY3RJZENvdW50O1xuICAgICAgdGhpcy5fX2dwdU9iamVjdElkcy5zZXQob2JqLCBpZCk7XG4gICAgfVxuICAgIHJldHVybiBpZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHRoZSBiaW5kIGdyb3VwIGxheW91dCBmb3IgdGhlIGdpdmVuIGRlc2NyaXB0b3IsIHNoYXJlZCBieSBldmVyeSBiaW5kIGdyb3VwIGFuZCBwaXBlbGluZVxuICAgKiBsYXlvdXQgd2l0aCB0aGUgc2FtZSBkZXNjcmlwdG9yLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldE9yQ3JlYXRlQmluZEdyb3VwTGF5b3V0KGtleTogc3RyaW5nLCBlbnRyaWVzOiBHUFVCaW5kR3JvdXBMYXlvdXRFbnRyeVtdKTogR1BVQmluZEdyb3VwTGF5b3V0IHtcbiAgICBsZXQgbGF5b3V0ID0gdGhpcy5fX2JpbmRHcm91cExheW91dENhY2hlLmdldChrZXkpO1xuICAgIGlmIChsYXlvdXQgPT0gbnVsbCkge1xuICAgICAgbGF5b3V0ID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZS5jcmVhdGVCaW5kR3JvdXBMYXlvdXQoeyBlbnRyaWVzIH0pO1xuICAgICAgdGhpcy5fX2JpbmRHcm91cExheW91dENhY2hlLnNldChrZXksIGxheW91dCk7XG4gICAgfVxuICAgIHJldHVybiBsYXlvdXQ7XG4gIH1cblxuICAvKipcbiAgICogUmV0dXJucyB0aGUgdmlldyBvZiBhIGR1bW15IHRleHR1cmUgd2l0aCB0aGUgZ2l2ZW4gZGltZW5zaW9uLiBUaGUgdmlldyBpcyBjcmVhdGVkIG9uY2UgcGVyIHRleHR1cmUuXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0RHVtbXlUZXh0dXJlVmlldyhncHVUZXh0dXJlOiBHUFVUZXh0dXJlLCBkaW1lbnNpb246IEdQVVRleHR1cmVWaWV3RGltZW5zaW9uKTogR1BVVGV4dHVyZVZpZXcge1xuICAgIGxldCB2aWV3cyA9IHRoaXMuX19kdW1teVRleHR1cmVWaWV3cy5nZXQoZ3B1VGV4dHVyZSk7XG4gICAgaWYgKHZpZXdzID09IG51bGwpIHtcbiAgICAgIHZpZXdzID0gbmV3IE1hcCgpO1xuICAgICAgdGhpcy5fX2R1bW15VGV4dHVyZVZpZXdzLnNldChncHVUZXh0dXJlLCB2aWV3cyk7XG4gICAgfVxuICAgIGxldCB2aWV3ID0gdmlld3MuZ2V0KGRpbWVuc2lvbik7XG4gICAgaWYgKHZpZXcgPT0gbnVsbCkge1xuICAgICAgdmlldyA9IGRpbWVuc2lvbiA9PT0gJzJkJyA/IGdwdVRleHR1cmUuY3JlYXRlVmlldygpIDogZ3B1VGV4dHVyZS5jcmVhdGVWaWV3KHsgZGltZW5zaW9uIH0pO1xuICAgICAgdmlld3Muc2V0KGRpbWVuc2lvbiwgdmlldyk7XG4gICAgfVxuICAgIHJldHVybiB2aWV3O1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBidWZmZXIgYm91bmQgYXQgZ3JvdXAgMCwgYmluZGluZyA0OiB0aGUgdmVydGljZXMgZGVmb3JtZWQgYnkgdGhlIEdQVSBjdWxsaW5nLCBvciBhIGR1bW15IGJ1ZmZlciB3aXRob3V0IGl0LlxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldERlZm9ybWVkVmVydGljZXNCdWZmZXIoKTogR1BVQnVmZmVyIHtcbiAgICBjb25zdCBkZWZvcm1lZFZlcnRpY2VzQnVmZmVyID0gdGhpcy5fX3Jlc291cmNlcy5nZXRHcHVDdWxsaW5nKCk/LmRlZm9ybWVkVmVydGljZXNCdWZmZXI7XG4gICAgaWYgKGRlZm9ybWVkVmVydGljZXNCdWZmZXIgIT0gbnVsbCkge1xuICAgICAgcmV0dXJuIGRlZm9ybWVkVmVydGljZXNCdWZmZXI7XG4gICAgfVxuICAgIHRoaXMuX19kdW1teURlZm9ybWVkVmVydGljZXNCdWZmZXIgPz89IHRoaXMuX193ZWJHcHVEZXZpY2VXcmFwcGVyIS5ncHVEZXZpY2UuY3JlYXRlQnVmZmVyKHtcbiAgICAgIHNpemU6IDMyLFxuICAgICAgdXNhZ2U6IEdQVUJ1ZmZlclVzYWdlLlNUT1JBR0UsXG4gICAgfSk7XG4gICAgcmV0dXJuIHRoaXMuX19kdW1teURlZm9ybWVkVmVydGljZXNCdWZmZXI7XG4gIH1cblxuICAvKipcbiAgICogUmV0dXJucyB0aGUgZ3JvdXAgMCBiaW5kIGdyb3VwIChzdG9yYWdlIGJ1ZmZlciwgYmxlbmQgc2hhcGUgYnVmZmVyLCBtb3JwaCB1bmlmb3JtIGJ1ZmZlcnMsIGRlZm9ybWVkIHZlcnRpY2VzKS5cbiAgICogSXQgaXMgcmVjcmVhdGVkIG9ubHkgd2hlbiBvbmUgb2YgdGhvc2UgYnVmZmVycyBpcyByZXBsYWNlZC5cbiAgICovXG4gIHByaXZhdGUgX19nZXRTdG9yYWdlQmluZEdyb3VwKCk6IEdQVUJpbmRHcm91cCB7XG4gICAgY29uc3QgYnVmZmVycyA9IHRoaXMuX19zdG9yYWdlQmluZEdyb3VwQnVmZmVycztcbiAgICBpZiAoXG4gICAgICB0aGlzLl9fYmluZEdyb3VwU3RvcmFnZUJ1ZmZlciAhPSBudWxsICYmXG4gICAgICBidWZmZXJzWzBdID09PSB0aGlzLl9fc3RvcmFnZUJ1ZmZlcnMuZ2V0U3RvcmFnZUJ1ZmZlcigpICYmXG4gICAgICBidWZmZXJzWzFdID09PSB0aGlzLl9fc3RvcmFnZUJ1ZmZlcnMuZ2V0U3RvcmFnZUJsZW5kU2hhcGVCdWZmZXIoKSAmJlxuICAgICAgYnVmZmVyc1syXSA9PT0gdGhpcy5fX3N0b3JhZ2VCdWZmZXJzLmdldFVuaWZvcm1Nb3JwaE9mZnNldHNCdWZmZXIoKSAmJlxuICAgICAgYnVmZmVyc1szXSA9PT0gdGhpcy5fX3N0b3JhZ2VCdWZmZXJzLmdldFVuaWZvcm1Nb3JwaFdlaWdodHNCdWZmZXIoKSAmJlxuICAgICAgYnVmZmVyc1s0XSA9PT0gdGhpcy5fX2dldERlZm9ybWVkVmVydGljZXNCdWZmZXIoKVxuICAgICkge1xuICAgICAgcmV0dXJuIHRoaXMuX19iaW5kR3JvdXBTdG9yYWdlQnVmZmVyO1xuICAgIH1cbiAgICBidWZmZXJzWzBdID0gdGhpcy5fX3N0b3JhZ2VCdWZmZXJzLmdldFN0b3JhZ2VCdWZmZXIoKTtcbiAgICBidWZmZXJzWzFdID0gdGhpcy5fX3N0b3JhZ2VCdWZmZXJzLmdldFN0b3JhZ2VCbGVuZFNoYXBlQnVmZmVyKCk7XG4gICAgYnVmZmVyc1syXSA9IHRoaXMuX19zdG9yYWdlQnVmZmVycy5nZXRVbmlmb3JtTW9ycGhPZmZzZXRzQnVmZmVyKCk7XG4gICAgYnVmZmVyc1szXSA9IHRoaXMuX19zdG9yYWdlQnVmZmVycy5nZXRVbmlmb3JtTW9ycGhXZWlnaHRzQnVmZmVyKCk7XG4gICAgYnVmZmVyc1s0XSA9IHRoaXMuX19nZXREZWZvcm1lZFZlcnRpY2VzQnVmZmVyKCk7XG5cbiAgICBjb25zdCBncHVEZXZpY2UgPSB0aGlzLl9fd2ViR3B1RGV2aWNlV3JhcHBlciEuZ3B1RGV2aWNlO1xuICAgIGNvbnN0IHZpc2liaWxpdHkgPSBHUFVTaGFkZXJTdGFnZS5WRVJURVggfCBHUFVTaGFkZXJTdGFnZS5GUkFHTUVOVDtcbiAgICBjb25zdCBlbnRyaWVzOiBHUFVCaW5kR3JvdXBFbnRyeVtdID0gW107XG4gICAgY29uc3QgbGF5b3V0RW50cmllczogR1BVQmluZEdyb3VwTGF5b3V0RW50cnlbXSA9IFtdO1xuICAgIGxldCBsYXlvdXRLZXkgPSAnJztcbiAgICBjb25zdCBzdG9yYWdlQnVmZmVyID0gdGhpcy5fX3N0b3JhZ2VCdWZmZXJzLmdldFN0b3JhZ2VCdWZmZXIoKTtcbiAgICBpZiAoc3RvcmFnZUJ1ZmZlciAhPSBudWxsKSB7XG4gICAgICBlbnRyaWVzLnB1c2goeyBiaW5kaW5nOiAwLCByZXNvdXJjZTogeyBidWZmZXI6IHN0b3JhZ2VCdWZmZXIgfSB9KTtcbiAgICAgIGxheW91dEVudHJpZXMucHVzaCh7IGJpbmRpbmc6IDAsIGJ1ZmZlcjogeyB0eXBlOiAncmVhZC1vbmx5LXN0b3JhZ2UnIH0sIHZpc2liaWxpdHkgfSk7XG4gICAgICBsYXlvdXRLZXkgKz0gJ3MnO1xuICAgIH1cbiAgICBsZXQgYmxlbmRTaGFwZUJ1ZmZlciA9IHRoaXMuX19zdG9yYWdlQnVmZmVycy5nZXRTdG9yYWdlQmxlbmRTaGFwZUJ1ZmZlcigpO1xuICAgIGlmIChibGVuZFNoYXBlQnVmZmVyID09IG51bGwpIHtcbiAgICAgIHRoaXMuX19kdW1teUJsZW5kU2hhcGVCdWZmZXIgPz89IGdwdURldmljZS5jcmVhdGVCdWZmZXIoe1xuICAgICAgICBzaXplOiAxNixcbiAgICAgICAgdXNhZ2U6IEdQVUJ1ZmZlclVzYWdlLkNPUFlfRFNUIHwgR1BVQnVmZmVyVXNhZ2UuU1RPUkFHRSxcbiAgICAgIH0pO1xuICAgICAgYmxlbmRTaGFwZUJ1ZmZlciA9IHRoaXMuX19kdW1teUJsZW5kU2hhcGVCdWZmZXI7XG4gICAgfVxuICAgIGVudHJpZXMucHVzaCh7IGJpbmRpbmc6IDEsIHJlc291cmNlOiB7IGJ1ZmZlcjogYmxlbmRTaGFwZUJ1ZmZlciB9IH0pO1xuICAgIGxheW91dEVudHJpZXMucHVzaCh7IGJpbmRpbmc6IDEsIGJ1ZmZlcjogeyB0eXBlOiAncmVhZC1vbmx5LXN0b3JhZ2UnIH0sIHZpc2liaWxpdHkgfSk7XG4gICAgbGF5b3V0S2V5ICs9ICdiJztcbiAgICBjb25zdCBtb3JwaE9mZnNldHNCdWZmZXIgPSB0aGlzLl9fc3RvcmFnZUJ1ZmZlcnMuZ2V0VW5pZm9ybU1vcnBoT2Zmc2V0c0J1ZmZlcigpO1xuICAgIGlmIChtb3JwaE9mZnNldHNCdWZmZXIgIT0gbnVsbCkge1xuICAgICAgZW50cmllcy5wdXNoKHsgYmluZGluZzogMiwgcmVzb3VyY2U6IHsgYnVmZmVyOiBtb3JwaE9mZnNldHNCdWZmZXIgfSB9KTtcbiAgICAgIGxheW91dEVudHJpZXMucHVzaCh7IGJpbmRpbmc6IDIsIGJ1ZmZlcjogeyB0eXBlOiAndW5pZm9ybScgfSwgdmlzaWJpbGl0eSB9KTtcbiAgICAgIGxheW91dEtleSArPSAnbyc7XG4gICAgfVxuICAgIGNvbnN0IG1vcnBoV2VpZ2h0c0J1ZmZlciA9IHRoaXMuX19zdG9yYWdlQnVmZmVycy5nZXRVbmlmb3JtTW9ycGhXZWlnaHRzQnVmZmVyKCk7XG4gICAgaWYgKG1vcnBoV2VpZ2h0c0J1ZmZlciAhPSBudWxsKSB7XG4gICAgICBlbnRyaWVzLnB1c2goeyBiaW5kaW5nOiAzLCByZXNvdXJjZTogeyBidWZmZXI6IG1vcnBoV2VpZ2h0c0J1ZmZlciB9IH0pO1xuICAgICAgbGF5b3V0RW50cmllcy5wdXNoKHsgYmluZGluZzogMywgYnVmZmVyOiB7IHR5cGU6ICd1bmlmb3JtJyB9LCB2aXNpYmlsaXR5IH0pO1xuICAgICAgbGF5b3V0S2V5ICs9ICd3JztcbiAgICB9XG4gICAgLy8gVGhlIHZlcnRpY2VzIGRlZm9ybWVkIGJ5IHRoZSBHUFUgY3VsbGluZydzIGNvbXB1dGUgc2hhZGVyIChyZWFkIGJ5IHByb2Nlc3NHZW9tZXRyeSBpbiB0aGUgdmVydGV4IHNoYWRlcnMpLlxuICAgIGVudHJpZXMucHVzaCh7IGJpbmRpbmc6IDQsIHJlc291cmNlOiB7IGJ1ZmZlcjogYnVmZmVyc1s0XSEgfSB9KTtcbiAgICBsYXlvdXRFbnRyaWVzLnB1c2goeyBiaW5kaW5nOiA0LCBidWZmZXI6IHsgdHlwZTogJ3JlYWQtb25seS1zdG9yYWdlJyB9LCB2aXNpYmlsaXR5OiBHUFVTaGFkZXJTdGFnZS5WRVJURVggfSk7XG4gICAgbGF5b3V0S2V5ICs9ICdkJztcbiAgICBsYXlvdXRLZXkgPSBgc3RvcmFnZToke2xheW91dEtleX1gO1xuXG4gICAgY29uc3QgbGF5b3V0ID0gdGhpcy5fX2dldE9yQ3JlYXRlQmluZEdyb3VwTGF5b3V0KGxheW91dEtleSwgbGF5b3V0RW50cmllcyk7XG4gICAgdGhpcy5fX2JpbmRHcm91cFN0b3JhZ2VCdWZmZXIgPSBncHVEZXZpY2UuY3JlYXRlQmluZEdyb3VwKHsgbGF5b3V0LCBlbnRyaWVzIH0pO1xuICAgIHRoaXMuX19iaW5kR3JvdXBMYXlvdXRTdG9yYWdlQnVmZmVyID0gbGF5b3V0O1xuICAgIHRoaXMuX19iaW5kR3JvdXBMYXlvdXRLZXlTdG9yYWdlQnVmZmVyID0gbGF5b3V0S2V5O1xuICAgIC8vIFJlbmRlciBidW5kbGVzIHJlY29yZGVkIGJlZm9yZSBiaW5kIHRoZSBwcmV2aW91cyBncm91cCAwLCB3aG9zZSBidWZmZXJzIG1heSBoYXZlIGJlZW4gZGVzdHJveWVkLlxuICAgIHRoaXMuX19jbGVhclJlbmRlckJ1bmRsZUNhY2hlKCk7XG4gICAgcmV0dXJuIHRoaXMuX19iaW5kR3JvdXBTdG9yYWdlQnVmZmVyO1xuICB9XG5cbiAgLyoqXG4gICAqIEFwcGVuZHMgYSB0ZXh0dXJlIGJpbmRpbmcgdG8gYF9fdGV4dHVyZVNhbXBsZXJCaW5kaW5nc2AgYW5kIGJpbmRzIGl0cyBzYW1wbGVyIGF0IGl0cyBzYW1wbGVyIGJpbmRpbmcsIHVubGVzc1xuICAgKiBhbm90aGVyIHRleHR1cmUgc2hhcmluZyB0aGUgYmluZGluZyBib3VuZCBvbmUgYWxyZWFkeSAodGhleSBzYW1wbGUgaWRlbnRpY2FsbHkpLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3B1c2hUZXh0dXJlU2FtcGxlckJpbmRpbmcoXG4gICAgc2xvdDogbnVtYmVyLFxuICAgIGRpbWVuc2lvbjogR1BVVGV4dHVyZVZpZXdEaW1lbnNpb24sXG4gICAgdmlzaWJpbGl0eTogbnVtYmVyLFxuICAgIHZpZXc6IEdQVVRleHR1cmVWaWV3LFxuICAgIHNhbXBsZXJCaW5kaW5nOiBudW1iZXIsXG4gICAgc2FtcGxlcjogR1BVU2FtcGxlclxuICApIHtcbiAgICBjb25zdCBiaW5kaW5ncyA9IHRoaXMuX190ZXh0dXJlU2FtcGxlckJpbmRpbmdzO1xuICAgIGNvbnN0IGkgPSBiaW5kaW5ncy5jb3VudCsrO1xuICAgIGJpbmRpbmdzLnNsb3RzW2ldID0gc2xvdDtcbiAgICBiaW5kaW5ncy5kaW1lbnNpb25zW2ldID0gZGltZW5zaW9uO1xuICAgIGJpbmRpbmdzLnZpc2liaWxpdGllc1tpXSA9IHZpc2liaWxpdHk7XG4gICAgYmluZGluZ3Mudmlld3NbaV0gPSB2aWV3O1xuICAgIGlmIChiaW5kaW5ncy5zYW1wbGVyc1tzYW1wbGVyQmluZGluZ10gPT0gbnVsbCkge1xuICAgICAgYmluZGluZ3Muc2FtcGxlcnNbc2FtcGxlckJpbmRpbmddID0gc2FtcGxlcjtcbiAgICB9XG4gICAgYmluZGluZ3Muc2FtcGxlclZpc2liaWxpdGllc1tzYW1wbGVyQmluZGluZ10gfD0gdmlzaWJpbGl0eTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb2xsZWN0cyB0aGUgdGV4dHVyZXMgYW5kIHNhbXBsZXJzIGJvdW5kIGJ5IGEgbWF0ZXJpYWwgaW50byBgX190ZXh0dXJlU2FtcGxlckJpbmRpbmdzYC5cbiAgICogVGhlIElCTCBjdWJlIG1hcHMgY29tZSBmcm9tIHRoZSBlbnZpcm9ubWVudCBvZiB0aGUgcmVuZGVyIHBhc3MsIG5vdCBmcm9tIHRoZSBtYXRlcmlhbC5cbiAgICovXG4gIHByaXZhdGUgX19jb2xsZWN0VGV4dHVyZVNhbXBsZXJCaW5kaW5ncyhcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBtYXRlcmlhbDogTWF0ZXJpYWwsXG4gICAgZGlmZnVzZUN1YmVNYXA/OiBDdWJlVGV4dHVyZSB8IFJlbmRlclRhcmdldFRleHR1cmVDdWJlLFxuICAgIHNwZWN1bGFyQ3ViZU1hcD86IEN1YmVUZXh0dXJlIHwgUmVuZGVyVGFyZ2V0VGV4dHVyZUN1YmUsXG4gICAgc2hlZW5DdWJlTWFwPzogQ3ViZVRleHR1cmUgfCBSZW5kZXJUYXJnZXRUZXh0dXJlQ3ViZVxuICApIHtcbiAgICBjb25zdCBiaW5kaW5ncyA9IHRoaXMuX190ZXh0dXJlU2FtcGxlckJpbmRpbmdzO1xuICAgIGNvbnN0IHNhbXBsZXJBc3NpZ25tZW50ID0gbWF0ZXJpYWwuX2dldFNhbXBsZXJBc3NpZ25tZW50KCk7XG4gICAgYmluZGluZ3MuY291bnQgPSAwO1xuICAgIGJpbmRpbmdzLnNhbXBsZXJDb3VudCA9IHNhbXBsZXJBc3NpZ25tZW50LmNvdW50O1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgc2FtcGxlckFzc2lnbm1lbnQuY291bnQ7IGkrKykge1xuICAgICAgYmluZGluZ3Muc2FtcGxlcnNbaV0gPSB1bmRlZmluZWQ7XG4gICAgICBiaW5kaW5ncy5zYW1wbGVyVmlzaWJpbGl0aWVzW2ldID0gMDtcbiAgICB9XG4gICAgY29uc3Qgc2FtcGxlckJpbmRpbmdzID0gc2FtcGxlckFzc2lnbm1lbnQuYmluZGluZ3M7XG4gICAgY29uc3QgcmVzb3VyY2VzID0geyBnZXQ6IChoYW5kbGU6IFdlYkdQVVJlc291cmNlSGFuZGxlKSA9PiB0aGlzLl9fZ2V0UmVzb3VyY2UoaGFuZGxlKSB9O1xuICAgIGNvbnN0IHZpc2liaWxpdHkgPSBHUFVTaGFkZXJTdGFnZS5WRVJURVggfCBHUFVTaGFkZXJTdGFnZS5GUkFHTUVOVDtcbiAgICBjb25zdCBkdW1teVRleHR1cmVzID0gZW5naW5lLmR1bW15VGV4dHVyZXM7XG5cbiAgICBmb3IgKGNvbnN0IHZhbHVlIG9mIG1hdGVyaWFsLl9hdXRvVGV4dHVyZUZpZWxkVmFyaWFibGVzT25seS52YWx1ZXMoKSkge1xuICAgICAgY29uc3QgaW5mbyA9IHZhbHVlLmluZm87XG4gICAgICBpZiAoXG4gICAgICAgIGluZm8uc2VtYW50aWMgPT09ICdkaWZmdXNlRW52VGV4dHVyZScgfHxcbiAgICAgICAgaW5mby5zZW1hbnRpYyA9PT0gJ3NwZWN1bGFyRW52VGV4dHVyZScgfHxcbiAgICAgICAgaW5mby5zZW1hbnRpYyA9PT0gJ3NoZWVuRW52VGV4dHVyZSdcbiAgICAgICkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGlmICghQ29tcG9zaXRpb25UeXBlLmlzVGV4dHVyZShpbmZvLmNvbXBvc2l0aW9uVHlwZSkpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBzbG90ID0gdmFsdWUudmFsdWVbMF07XG4gICAgICBjb25zdCB0ZXh0dXJlID0gdmFsdWUudmFsdWVbMV0gYXMgQWJzdHJhY3RUZXh0dXJlO1xuICAgICAgY29uc3Qgc2FtcGxlciA9IHZhbHVlLnZhbHVlWzJdIGFzIFNhbXBsZXI7XG5cbiAgICAgIGxldCBkaW1lbnNpb246IEdQVVRleHR1cmVWaWV3RGltZW5zaW9uID0gJzJkJztcbiAgICAgIGlmICh0ZXh0dXJlIGluc3RhbmNlb2YgQ3ViZVRleHR1cmUgfHwgdGV4dHVyZSBpbnN0YW5jZW9mIFJlbmRlclRhcmdldFRleHR1cmVDdWJlKSB7XG4gICAgICAgIGRpbWVuc2lvbiA9ICdjdWJlJztcbiAgICAgIH0gZWxzZSBpZiAodGV4dHVyZSBpbnN0YW5jZW9mIFRleHR1cmVBcnJheSB8fCB0ZXh0dXJlIGluc3RhbmNlb2YgUmVuZGVyVGFyZ2V0VGV4dHVyZTJEQXJyYXkpIHtcbiAgICAgICAgZGltZW5zaW9uID0gJzJkLWFycmF5JztcbiAgICAgIH1cblxuICAgICAgbGV0IGdwdVRleHR1cmVWaWV3ID0gcmVzb3VyY2VzLmdldCh0ZXh0dXJlLl90ZXh0dXJlVmlld1Jlc291cmNlVWlkKSBhcyBHUFVUZXh0dXJlVmlldyB8IHVuZGVmaW5lZDtcbiAgICAgIGlmIChncHVUZXh0dXJlVmlldyA9PSBudWxsKSB7XG4gICAgICAgIGNvbnN0IGR1bW15VGV4dHVyZSA9XG4gICAgICAgICAgZGltZW5zaW9uID09PSAnY3ViZScgPyBkdW1teVRleHR1cmVzLmR1bW15QmxhY2tDdWJlVGV4dHVyZSA6IGR1bW15VGV4dHVyZXMuZHVtbXlXaGl0ZVRleHR1cmU7XG4gICAgICAgIGNvbnN0IGdwdVRleHR1cmUgPSByZXNvdXJjZXMuZ2V0KGR1bW15VGV4dHVyZS5fdGV4dHVyZVJlc291cmNlVWlkKSBhcyBHUFVUZXh0dXJlO1xuICAgICAgICBncHVUZXh0dXJlVmlldyA9IHRoaXMuX19nZXREdW1teVRleHR1cmVWaWV3KGdwdVRleHR1cmUsIGRpbWVuc2lvbik7XG4gICAgICB9XG5cbiAgICAgIGlmICghc2FtcGxlci5jcmVhdGVkKSB7XG4gICAgICAgIHNhbXBsZXIuY3JlYXRlKCk7XG4gICAgICB9XG4gICAgICBjb25zdCBncHVTYW1wbGVyID0gcmVzb3VyY2VzLmdldChzYW1wbGVyLl9zYW1wbGVyUmVzb3VyY2VVaWQpIGFzIEdQVVNhbXBsZXI7XG4gICAgICB0aGlzLl9fcHVzaFRleHR1cmVTYW1wbGVyQmluZGluZyhcbiAgICAgICAgc2xvdCxcbiAgICAgICAgZGltZW5zaW9uLFxuICAgICAgICB2aXNpYmlsaXR5LFxuICAgICAgICBncHVUZXh0dXJlVmlldyxcbiAgICAgICAgc2FtcGxlckJpbmRpbmdzLmdldChpbmZvLnNlbWFudGljKSEsXG4gICAgICAgIGdwdVNhbXBsZXJcbiAgICAgICk7XG4gICAgfVxuXG4gICAgY29uc3QgZHVtbXlDdWJlVGV4dHVyZSA9IGR1bW15VGV4dHVyZXMuZHVtbXlCbGFja0N1YmVUZXh0dXJlO1xuICAgIGNvbnN0IGR1bW15Q3ViZVRleHR1cmVWaWV3ID0gKCk6IEdQVVRleHR1cmVWaWV3ID0+XG4gICAgICByZXNvdXJjZXMuZ2V0KGR1bW15Q3ViZVRleHR1cmUuX3RleHR1cmVWaWV3UmVzb3VyY2VVaWQpIGFzIEdQVVRleHR1cmVWaWV3O1xuICAgIGNvbnN0IGR1bW15Q3ViZVNhbXBsZXIgPSAoKTogR1BVU2FtcGxlciA9PiByZXNvdXJjZXMuZ2V0KGR1bW15Q3ViZVRleHR1cmUuX3NhbXBsZXJSZXNvdXJjZVVpZCkgYXMgR1BVU2FtcGxlcjtcblxuICAgIC8vIERpZmZ1c2UgSUJMXG4gICAgY29uc3QgZGlmZnVzZUVudlZhbHVlID0gbWF0ZXJpYWwuX2dldFRleHR1cmVCaW5kaW5nKFNoYWRlclNlbWFudGljcy5EaWZmdXNlRW52VGV4dHVyZS5zdHIpO1xuICAgIGlmIChJcy5leGlzdChkaWZmdXNlRW52VmFsdWUpKSB7XG4gICAgICBjb25zdCB2aWV3ID0gcmVzb3VyY2VzLmdldChJcy5leGlzdChkaWZmdXNlQ3ViZU1hcCkgPyBkaWZmdXNlQ3ViZU1hcC5fdGV4dHVyZVZpZXdSZXNvdXJjZVVpZCA6IC0xKSBhc1xuICAgICAgICB8IEdQVVRleHR1cmVWaWV3XG4gICAgICAgIHwgdW5kZWZpbmVkO1xuICAgICAgY29uc3Qgc2FtcGxlciA9IHJlc291cmNlcy5nZXQoSXMuZXhpc3QoZGlmZnVzZUN1YmVNYXApID8gZGlmZnVzZUN1YmVNYXAuX3NhbXBsZXJSZXNvdXJjZVVpZCA6IC0xKSBhc1xuICAgICAgICB8IEdQVVNhbXBsZXJcbiAgICAgICAgfCB1bmRlZmluZWQ7XG4gICAgICB0aGlzLl9fcHVzaFRleHR1cmVTYW1wbGVyQmluZGluZyhcbiAgICAgICAgZGlmZnVzZUVudlZhbHVlWzBdLFxuICAgICAgICAnY3ViZScsXG4gICAgICAgIHZpc2liaWxpdHksXG4gICAgICAgIHZpZXcgPz8gZHVtbXlDdWJlVGV4dHVyZVZpZXcoKSxcbiAgICAgICAgc2FtcGxlckJpbmRpbmdzLmdldChTaGFkZXJTZW1hbnRpY3MuRGlmZnVzZUVudlRleHR1cmUuc3RyKSEsXG4gICAgICAgIHNhbXBsZXIgPz8gZHVtbXlDdWJlU2FtcGxlcigpXG4gICAgICApO1xuICAgIH1cblxuICAgIC8vIFNwZWN1bGFyIElCTFxuICAgIGNvbnN0IHNwZWN1bGFyRW52VmFsdWUgPSBtYXRlcmlhbC5fZ2V0VGV4dHVyZUJpbmRpbmcoU2hhZGVyU2VtYW50aWNzLlNwZWN1bGFyRW52VGV4dHVyZS5zdHIpO1xuICAgIGlmIChJcy5leGlzdChzcGVjdWxhckVudlZhbHVlKSkge1xuICAgICAgY29uc3QgdmlldyA9IHJlc291cmNlcy5nZXQoSXMuZXhpc3Qoc3BlY3VsYXJDdWJlTWFwKSA/IHNwZWN1bGFyQ3ViZU1hcC5fdGV4dHVyZVZpZXdSZXNvdXJjZVVpZCA6IC0xKSBhc1xuICAgICAgICB8IEdQVVRleHR1cmVWaWV3XG4gICAgICAgIHwgdW5kZWZpbmVkO1xuICAgICAgY29uc3Qgc2FtcGxlciA9IHJlc291cmNlcy5nZXQoSXMuZXhpc3Qoc3BlY3VsYXJDdWJlTWFwKSA/IHNwZWN1bGFyQ3ViZU1hcC5fc2FtcGxlclJlc291cmNlVWlkIDogLTEpIGFzXG4gICAgICAgIHwgR1BVU2FtcGxlclxuICAgICAgICB8IHVuZGVmaW5lZDtcbiAgICAgIHRoaXMuX19wdXNoVGV4dHVyZVNhbXBsZXJCaW5kaW5nKFxuICAgICAgICBzcGVjdWxhckVudlZhbHVlWzBdLFxuICAgICAgICAnY3ViZScsXG4gICAgICAgIHZpc2liaWxpdHksXG4gICAgICAgIHZpZXcgPz8gZHVtbXlDdWJlVGV4dHVyZVZpZXcoKSxcbiAgICAgICAgc2FtcGxlckJpbmRpbmdzLmdldChTaGFkZXJTZW1hbnRpY3MuU3BlY3VsYXJFbnZUZXh0dXJlLnN0cikhLFxuICAgICAgICBzYW1wbGVyID8/IGR1bW15Q3ViZVNhbXBsZXIoKVxuICAgICAgKTtcbiAgICB9XG5cbiAgICAvLyBTaGVlbiBJQkwgKHRoZSBzcGVjdWxhciBjdWJlIG1hcCBpcyB1c2VkIHdoZW4gdGhlcmUgaXMgbm8gc2hlZW4gY3ViZSBtYXApXG4gICAgY29uc3Qgc2hlZW5FbnZWYWx1ZSA9IG1hdGVyaWFsLl9nZXRUZXh0dXJlQmluZGluZyhTaGFkZXJTZW1hbnRpY3MuU2hlZW5FbnZUZXh0dXJlLnN0cik7XG4gICAgaWYgKElzLmV4aXN0KHNoZWVuRW52VmFsdWUpKSB7XG4gICAgICBjb25zdCBzaGVlblNvdXJjZSA9IElzLmV4aXN0KHNoZWVuQ3ViZU1hcCkgPyBzaGVlbkN1YmVNYXAgOiBzcGVjdWxhckN1YmVNYXA7XG4gICAgICBjb25zdCB2aWV3ID0gSXMuZXhpc3Qoc2hlZW5Tb3VyY2UpXG4gICAgICAgID8gKHJlc291cmNlcy5nZXQoc2hlZW5Tb3VyY2UuX3RleHR1cmVWaWV3UmVzb3VyY2VVaWQpIGFzIEdQVVRleHR1cmVWaWV3IHwgdW5kZWZpbmVkKVxuICAgICAgICA6IHVuZGVmaW5lZDtcbiAgICAgIGNvbnN0IHNhbXBsZXIgPSBJcy5leGlzdChzaGVlblNvdXJjZSlcbiAgICAgICAgPyAocmVzb3VyY2VzLmdldChzaGVlblNvdXJjZS5fc2FtcGxlclJlc291cmNlVWlkKSBhcyBHUFVTYW1wbGVyIHwgdW5kZWZpbmVkKVxuICAgICAgICA6IHVuZGVmaW5lZDtcbiAgICAgIHRoaXMuX19wdXNoVGV4dHVyZVNhbXBsZXJCaW5kaW5nKFxuICAgICAgICBzaGVlbkVudlZhbHVlWzBdLFxuICAgICAgICAnY3ViZScsXG4gICAgICAgIEdQVVNoYWRlclN0YWdlLkZSQUdNRU5ULFxuICAgICAgICB2aWV3ID8/IGR1bW15Q3ViZVRleHR1cmVWaWV3KCksXG4gICAgICAgIHNhbXBsZXJCaW5kaW5ncy5nZXQoU2hhZGVyU2VtYW50aWNzLlNoZWVuRW52VGV4dHVyZS5zdHIpISxcbiAgICAgICAgc2FtcGxlciA/PyBkdW1teUN1YmVTYW1wbGVyKClcbiAgICAgICk7XG4gICAgfVxuXG4gICAgLy8gQSBzYW1wbGVyIGJpbmRpbmcgdGhhdCBubyBjb2xsZWN0ZWQgdGV4dHVyZSB1c2VzIChpdHMgdGV4dHVyZXMgYXJlIGRlY2xhcmVkIGJ1dCBub3QgYm91bmQpIHN0aWxsIG5lZWRzIGFcbiAgICAvLyBzYW1wbGVyLCBzaW5jZSB0aGUgV0dTTCBkZWNsYXJlcyBldmVyeSBiaW5kaW5nLlxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgYmluZGluZ3Muc2FtcGxlckNvdW50OyBpKyspIHtcbiAgICAgIGlmIChiaW5kaW5ncy5zYW1wbGVyc1tpXSA9PSBudWxsKSB7XG4gICAgICAgIGJpbmRpbmdzLnNhbXBsZXJzW2ldID0gZHVtbXlDdWJlU2FtcGxlcigpO1xuICAgICAgICBiaW5kaW5ncy5zYW1wbGVyVmlzaWJpbGl0aWVzW2ldID0gdmlzaWJpbGl0eTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUmV0dXJucyB0aGUgYmluZCBncm91cHMgYW5kIHRoZSBwaXBlbGluZSBsYXlvdXQgZm9yIGRyYXdpbmcgd2l0aCBhIG1hdGVyaWFsLlxuICAgKlxuICAgKiBUaGUgdGV4dHVyZSAoZ3JvdXAgMSkgYW5kIHNhbXBsZXIgKGdyb3VwIDIpIGJpbmQgZ3JvdXBzIGFyZSBsb29rZWQgdXAgYnkgdGhlIHJlc291cmNlcyB0aGV5IGJpbmQsXG4gICAqIHNvIG1hdGVyaWFscyBiaW5kaW5nIHRoZSBzYW1lIHRleHR1cmVzIGFuZCBzYW1wbGVycyBzaGFyZSB0aGVtLiBUaGV5IGRvIG5vdCBkZXBlbmQgb24gdGhlIHJlbmRlclxuICAgKiBwaXBlbGluZSwgc28gYSBwaXBlbGluZSBjYW4gYmUgcmVjcmVhdGVkIHdpdGhvdXQgcmVjcmVhdGluZyBiaW5kIGdyb3VwcyBhbmQgdmljZSB2ZXJzYS5cbiAgICovXG4gIGdldERyYXdCaW5kR3JvdXBzKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIG1hdGVyaWFsOiBNYXRlcmlhbCxcbiAgICBkaWZmdXNlQ3ViZU1hcD86IEN1YmVUZXh0dXJlIHwgUmVuZGVyVGFyZ2V0VGV4dHVyZUN1YmUsXG4gICAgc3BlY3VsYXJDdWJlTWFwPzogQ3ViZVRleHR1cmUgfCBSZW5kZXJUYXJnZXRUZXh0dXJlQ3ViZSxcbiAgICBzaGVlbkN1YmVNYXA/OiBDdWJlVGV4dHVyZSB8IFJlbmRlclRhcmdldFRleHR1cmVDdWJlXG4gICk6IERyYXdCaW5kR3JvdXBzIHtcbiAgICBjb25zdCBzdG9yYWdlID0gdGhpcy5fX2dldFN0b3JhZ2VCaW5kR3JvdXAoKTtcbiAgICB0aGlzLl9fY29sbGVjdFRleHR1cmVTYW1wbGVyQmluZGluZ3MoZW5naW5lLCBtYXRlcmlhbCwgZGlmZnVzZUN1YmVNYXAsIHNwZWN1bGFyQ3ViZU1hcCwgc2hlZW5DdWJlTWFwKTtcblxuICAgIGNvbnN0IGJpbmRpbmdzID0gdGhpcy5fX3RleHR1cmVTYW1wbGVyQmluZGluZ3M7XG4gICAgbGV0IHRleHR1cmVMYXlvdXRLZXkgPSAndGV4dHVyZTonO1xuICAgIGxldCBzYW1wbGVyTGF5b3V0S2V5ID0gJ3NhbXBsZXI6JztcbiAgICBsZXQgdGV4dHVyZVJlc291cmNlS2V5ID0gJyc7XG4gICAgbGV0IHNhbXBsZXJSZXNvdXJjZUtleSA9ICcnO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgYmluZGluZ3MuY291bnQ7IGkrKykge1xuICAgICAgdGV4dHVyZUxheW91dEtleSArPSBgJHtiaW5kaW5ncy5zbG90c1tpXX0vJHtiaW5kaW5ncy5kaW1lbnNpb25zW2ldfS8ke2JpbmRpbmdzLnZpc2liaWxpdGllc1tpXX0sYDtcbiAgICAgIHRleHR1cmVSZXNvdXJjZUtleSArPSBgJHt0aGlzLl9fZ2V0R3B1T2JqZWN0SWQoYmluZGluZ3Mudmlld3NbaV0pfSxgO1xuICAgIH1cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGJpbmRpbmdzLnNhbXBsZXJDb3VudDsgaSsrKSB7XG4gICAgICBzYW1wbGVyTGF5b3V0S2V5ICs9IGAke2JpbmRpbmdzLnNhbXBsZXJWaXNpYmlsaXRpZXNbaV19LGA7XG4gICAgICBzYW1wbGVyUmVzb3VyY2VLZXkgKz0gYCR7dGhpcy5fX2dldEdwdU9iamVjdElkKGJpbmRpbmdzLnNhbXBsZXJzW2ldISl9LGA7XG4gICAgfVxuXG4gICAgY29uc3QgdGV4dHVyZUJpbmRHcm91cEtleSA9IGAke3RleHR1cmVMYXlvdXRLZXl9fCR7dGV4dHVyZVJlc291cmNlS2V5fWA7XG4gICAgbGV0IHRleHR1cmUgPSB0aGlzLl9fdGV4dHVyZUJpbmRHcm91cENhY2hlLmdldCh0ZXh0dXJlQmluZEdyb3VwS2V5KTtcbiAgICBjb25zdCB0ZXh0dXJlTGF5b3V0ID0gdGhpcy5fX2dldFRleHR1cmVCaW5kR3JvdXBMYXlvdXQodGV4dHVyZUxheW91dEtleSk7XG4gICAgaWYgKHRleHR1cmUgPT0gbnVsbCkge1xuICAgICAgY29uc3QgZW50cmllczogR1BVQmluZEdyb3VwRW50cnlbXSA9IFtdO1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBiaW5kaW5ncy5jb3VudDsgaSsrKSB7XG4gICAgICAgIGVudHJpZXMucHVzaCh7IGJpbmRpbmc6IGJpbmRpbmdzLnNsb3RzW2ldLCByZXNvdXJjZTogYmluZGluZ3Mudmlld3NbaV0gfSk7XG4gICAgICB9XG4gICAgICB0ZXh0dXJlID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZS5jcmVhdGVCaW5kR3JvdXAoeyBsYXlvdXQ6IHRleHR1cmVMYXlvdXQsIGVudHJpZXMgfSk7XG4gICAgICB0aGlzLl9fdGV4dHVyZUJpbmRHcm91cENhY2hlLnNldCh0ZXh0dXJlQmluZEdyb3VwS2V5LCB0ZXh0dXJlKTtcbiAgICB9XG5cbiAgICBjb25zdCBzYW1wbGVyQmluZEdyb3VwS2V5ID0gYCR7c2FtcGxlckxheW91dEtleX18JHtzYW1wbGVyUmVzb3VyY2VLZXl9YDtcbiAgICBsZXQgc2FtcGxlciA9IHRoaXMuX19zYW1wbGVyQmluZEdyb3VwQ2FjaGUuZ2V0KHNhbXBsZXJCaW5kR3JvdXBLZXkpO1xuICAgIGNvbnN0IHNhbXBsZXJMYXlvdXQgPSB0aGlzLl9fZ2V0U2FtcGxlckJpbmRHcm91cExheW91dChzYW1wbGVyTGF5b3V0S2V5KTtcbiAgICBpZiAoc2FtcGxlciA9PSBudWxsKSB7XG4gICAgICBjb25zdCBlbnRyaWVzOiBHUFVCaW5kR3JvdXBFbnRyeVtdID0gW107XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IGJpbmRpbmdzLnNhbXBsZXJDb3VudDsgaSsrKSB7XG4gICAgICAgIGVudHJpZXMucHVzaCh7IGJpbmRpbmc6IGksIHJlc291cmNlOiBiaW5kaW5ncy5zYW1wbGVyc1tpXSEgfSk7XG4gICAgICB9XG4gICAgICBzYW1wbGVyID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZS5jcmVhdGVCaW5kR3JvdXAoeyBsYXlvdXQ6IHNhbXBsZXJMYXlvdXQsIGVudHJpZXMgfSk7XG4gICAgICB0aGlzLl9fc2FtcGxlckJpbmRHcm91cENhY2hlLnNldChzYW1wbGVyQmluZEdyb3VwS2V5LCBzYW1wbGVyKTtcbiAgICB9XG5cbiAgICBjb25zdCBwaXBlbGluZUxheW91dEtleSA9IGAke3RoaXMuX19iaW5kR3JvdXBMYXlvdXRLZXlTdG9yYWdlQnVmZmVyfSMke3RleHR1cmVMYXlvdXRLZXl9IyR7c2FtcGxlckxheW91dEtleX1gO1xuICAgIGxldCBwaXBlbGluZUxheW91dCA9IHRoaXMuX19waXBlbGluZUxheW91dENhY2hlLmdldChwaXBlbGluZUxheW91dEtleSk7XG4gICAgaWYgKHBpcGVsaW5lTGF5b3V0ID09IG51bGwpIHtcbiAgICAgIHBpcGVsaW5lTGF5b3V0ID0gdGhpcy5fX3dlYkdwdURldmljZVdyYXBwZXIhLmdwdURldmljZS5jcmVhdGVQaXBlbGluZUxheW91dCh7XG4gICAgICAgIGJpbmRHcm91cExheW91dHM6IFtcbiAgICAgICAgICB0aGlzLl9fYmluZEdyb3VwTGF5b3V0U3RvcmFnZUJ1ZmZlciEsXG4gICAgICAgICAgdGV4dHVyZUxheW91dCxcbiAgICAgICAgICBzYW1wbGVyTGF5b3V0LFxuICAgICAgICAgIHRoaXMuX19kcmF3UGFyYW1ldGVycy5nZXRCaW5kR3JvdXBMYXlvdXQoKSEsXG4gICAgICAgIF0sXG4gICAgICB9KTtcbiAgICAgIHRoaXMuX19waXBlbGluZUxheW91dENhY2hlLnNldChwaXBlbGluZUxheW91dEtleSwgcGlwZWxpbmVMYXlvdXQpO1xuICAgIH1cblxuICAgIGxldCByZXN1bHQgPSB0aGlzLl9fZHJhd0JpbmRHcm91cHM7XG4gICAgaWYgKHJlc3VsdCA9PSBudWxsKSB7XG4gICAgICByZXN1bHQgPSB7IHN0b3JhZ2UsIHRleHR1cmUsIHNhbXBsZXIsIHBpcGVsaW5lTGF5b3V0LCBwaXBlbGluZUxheW91dEtleSB9O1xuICAgICAgdGhpcy5fX2RyYXdCaW5kR3JvdXBzID0gcmVzdWx0O1xuICAgIH0gZWxzZSB7XG4gICAgICByZXN1bHQuc3RvcmFnZSA9IHN0b3JhZ2U7XG4gICAgICByZXN1bHQudGV4dHVyZSA9IHRleHR1cmU7XG4gICAgICByZXN1bHQuc2FtcGxlciA9IHNhbXBsZXI7XG4gICAgICByZXN1bHQucGlwZWxpbmVMYXlvdXQgPSBwaXBlbGluZUxheW91dDtcbiAgICAgIHJlc3VsdC5waXBlbGluZUxheW91dEtleSA9IHBpcGVsaW5lTGF5b3V0S2V5O1xuICAgIH1cbiAgICByZXR1cm4gcmVzdWx0O1xuICB9XG5cbiAgcHJpdmF0ZSBfX2dldFRleHR1cmVCaW5kR3JvdXBMYXlvdXQobGF5b3V0S2V5OiBzdHJpbmcpOiBHUFVCaW5kR3JvdXBMYXlvdXQge1xuICAgIGNvbnN0IGNhY2hlZCA9IHRoaXMuX19iaW5kR3JvdXBMYXlvdXRDYWNoZS5nZXQobGF5b3V0S2V5KTtcbiAgICBpZiAoY2FjaGVkICE9IG51bGwpIHtcbiAgICAgIHJldHVybiBjYWNoZWQ7XG4gICAgfVxuICAgIGNvbnN0IGJpbmRpbmdzID0gdGhpcy5fX3RleHR1cmVTYW1wbGVyQmluZGluZ3M7XG4gICAgY29uc3QgZW50cmllczogR1BVQmluZEdyb3VwTGF5b3V0RW50cnlbXSA9IFtdO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgYmluZGluZ3MuY291bnQ7IGkrKykge1xuICAgICAgZW50cmllcy5wdXNoKHtcbiAgICAgICAgYmluZGluZzogYmluZGluZ3Muc2xvdHNbaV0sXG4gICAgICAgIHRleHR1cmU6IHsgdmlld0RpbWVuc2lvbjogYmluZGluZ3MuZGltZW5zaW9uc1tpXSB9LFxuICAgICAgICB2aXNpYmlsaXR5OiBiaW5kaW5ncy52aXNpYmlsaXRpZXNbaV0sXG4gICAgICB9KTtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX19nZXRPckNyZWF0ZUJpbmRHcm91cExheW91dChsYXlvdXRLZXksIGVudHJpZXMpO1xuICB9XG5cbiAgcHJpdmF0ZSBfX2dldFNhbXBsZXJCaW5kR3JvdXBMYXlvdXQobGF5b3V0S2V5OiBzdHJpbmcpOiBHUFVCaW5kR3JvdXBMYXlvdXQge1xuICAgIGNvbnN0IGNhY2hlZCA9IHRoaXMuX19iaW5kR3JvdXBMYXlvdXRDYWNoZS5nZXQobGF5b3V0S2V5KTtcbiAgICBpZiAoY2FjaGVkICE9IG51bGwpIHtcbiAgICAgIHJldHVybiBjYWNoZWQ7XG4gICAgfVxuICAgIGNvbnN0IGJpbmRpbmdzID0gdGhpcy5fX3RleHR1cmVTYW1wbGVyQmluZGluZ3M7XG4gICAgY29uc3QgZW50cmllczogR1BVQmluZEdyb3VwTGF5b3V0RW50cnlbXSA9IFtdO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgYmluZGluZ3Muc2FtcGxlckNvdW50OyBpKyspIHtcbiAgICAgIGVudHJpZXMucHVzaCh7XG4gICAgICAgIGJpbmRpbmc6IGksXG4gICAgICAgIHNhbXBsZXI6IHsgdHlwZTogJ2ZpbHRlcmluZycgfSxcbiAgICAgICAgdmlzaWJpbGl0eTogYmluZGluZ3Muc2FtcGxlclZpc2liaWxpdGllc1tpXSxcbiAgICAgIH0pO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX2dldE9yQ3JlYXRlQmluZEdyb3VwTGF5b3V0KGxheW91dEtleSwgZW50cmllcyk7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBQSxTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLHVCQUF1QjtBQUVoQyxTQUFTLFVBQVU7QUFHbkIsU0FBUyxtQkFBbUI7QUFDNUIsU0FBUyxrQ0FBa0M7QUFDM0MsU0FBUywrQkFBK0I7QUFFeEMsU0FBUyxvQkFBb0I7QUFtRXRCLElBQU0sbUJBQU4sTUFBdUI7QUFBQSxFQW1DNUIsWUFBWSxXQUFxQztBQTlCakQsU0FBUUEsS0FBb0M7QUFFNUM7QUFBQSxTQUFRQyxLQUF1RCxDQUFDO0FBS2hFLFNBQVFDLEtBQTBELG9CQUFJLElBQUk7QUFDMUUsU0FBUUMsS0FBd0Qsb0JBQUksSUFBSTtBQUV4RTtBQUFBLFNBQVFDLEtBQXFELG9CQUFJLElBQUk7QUFFckU7QUFBQSxTQUFRQyxLQUFxRCxvQkFBSSxJQUFJO0FBRXJFO0FBQUEsU0FBUUMsS0FBeUYsb0JBQUksUUFBUTtBQUU3RztBQUFBLFNBQVFDLEtBQTBDLG9CQUFJLFFBQVE7QUFDOUQsU0FBUUMsS0FBcUI7QUFDN0IsU0FBUUMsS0FBbUQ7QUFBQSxNQUN6RCxPQUFPO0FBQUEsTUFDUCxPQUFPLENBQUM7QUFBQSxNQUNSLFlBQVksQ0FBQztBQUFBLE1BQ2IsY0FBYyxDQUFDO0FBQUEsTUFDZixPQUFPLENBQUM7QUFBQSxNQUNSLGNBQWM7QUFBQSxNQUNkLFVBQVUsQ0FBQztBQUFBLE1BQ1gscUJBQXFCLENBQUM7QUFBQSxJQUN4QjtBQUlFLFNBQUtDLEtBQWM7QUFBQSxFQUNyQjtBQUFBLEVBRUEsSUFBWUMsS0FBeUQ7QUFDbkUsV0FBTyxLQUFLRCxHQUFZLGlCQUFpQjtBQUFBLEVBQzNDO0FBQUEsRUFFUUUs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QUFNLFVBQXFDLENBQUM7QUFDNUMsYUFBUyxJQUFJLEdBQUcsSUFBSSxTQUFTLGNBQWMsS0FBSztBQUM5QyxjQUFRLEtBQUs7QUFBQSxRQUNYLFNBQVM7QUFBQSxRQUNULFNBQVMsRUFBRSxNQUFNLFlBQVk7QUFBQSxRQUM3QixZQUFZLFNBQVMsb0JBQW9CLENBQUM7QUFBQSxNQUM1QyxDQUFDO0FBQUEsSUFDSDtBQUNBLFdBQU8sS0FBS1UsR0FBNkIsV0FBVyxPQUFPO0FBQUEsRUFDN0Q7QUFDRjsiLAogICJuYW1lcyI6IFsiX19iaW5kR3JvdXBMYXlvdXRLZXlTdG9yYWdlQnVmZmVyIiwgIl9fc3RvcmFnZUJpbmRHcm91cEJ1ZmZlcnMiLCAiX19iaW5kR3JvdXBMYXlvdXRDYWNoZSIsICJfX3BpcGVsaW5lTGF5b3V0Q2FjaGUiLCAiX190ZXh0dXJlQmluZEdyb3VwQ2FjaGUiLCAiX19zYW1wbGVyQmluZEdyb3VwQ2FjaGUiLCAiX19kdW1teVRleHR1cmVWaWV3cyIsICJfX2dwdU9iamVjdElkcyIsICJfX2dwdU9iamVjdElkQ291bnQiLCAiX190ZXh0dXJlU2FtcGxlckJpbmRpbmdzIiwgIl9fcmVzb3VyY2VzIiwgIl9fd2ViR3B1RGV2aWNlV3JhcHBlciIsICJfX2dldFJlc291cmNlIiwgIl9fc3RvcmFnZUJ1ZmZlcnMiLCAiX19kcmF3UGFyYW1ldGVycyIsICJfX2NsZWFyUmVuZGVyQnVuZGxlQ2FjaGUiLCAiX19iaW5kR3JvdXBTdG9yYWdlQnVmZmVyIiwgIl9fZ2V0RGVmb3JtZWRWZXJ0aWNlc0J1ZmZlciIsICJfX2dldEdwdU9iamVjdElkIiwgIl9fZ2V0T3JDcmVhdGVCaW5kR3JvdXBMYXlvdXQiLCAiX19nZXREdW1teVRleHR1cmVWaWV3IiwgIl9fZHVtbXlEZWZvcm1lZFZlcnRpY2VzQnVmZmVyIiwgIl9fZ2V0U3RvcmFnZUJpbmRHcm91cCIsICJfX2R1bW15QmxlbmRTaGFwZUJ1ZmZlciIsICJfX2JpbmRHcm91cExheW91dFN0b3JhZ2VCdWZmZXIiLCAiX19wdXNoVGV4dHVyZVNhbXBsZXJCaW5kaW5nIiwgIl9fY29sbGVjdFRleHR1cmVTYW1wbGVyQmluZGluZ3MiLCAiX19nZXRUZXh0dXJlQmluZEdyb3VwTGF5b3V0IiwgIl9fZ2V0U2FtcGxlckJpbmRHcm91cExheW91dCIsICJfX2RyYXdCaW5kR3JvdXBzIl0KfQo=
