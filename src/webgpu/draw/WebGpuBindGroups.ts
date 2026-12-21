import { CompositionType } from '../../foundation/definitions/CompositionType';
import { ShaderSemantics } from '../../foundation/definitions/ShaderSemantics';
import type { Material } from '../../foundation/materials/core/Material';
import { Is } from '../../foundation/misc/Is';
import type { Engine } from '../../foundation/system/Engine';
import type { AbstractTexture } from '../../foundation/textures/AbstractTexture';
import { CubeTexture } from '../../foundation/textures/CubeTexture';
import { RenderTargetTexture2DArray } from '../../foundation/textures/RenderTargetTexture2DArray';
import { RenderTargetTextureCube } from '../../foundation/textures/RenderTargetTextureCube';
import type { Sampler } from '../../foundation/textures/Sampler';
import { TextureArray } from '../../foundation/textures/TextureArray';
import type { WebGPUResourceHandle } from '../../types/CommonTypes';
import type { WebGpuStorageBuffers } from '../buffers/WebGpuStorageBuffers';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import type { WebGpuGpuCulling } from '../gpuDriven/WebGpuGpuCulling';
import type { WebGpuResource } from '../resources/WebGpuResourceRepository';
import type { WebGpuDrawParameters } from './WebGpuDrawParameters';

/**
 * Bindings collected for the texture (group 1) and sampler (group 2) bind groups of a draw. The textures are bound at
 * their slots; the samplers at the bindings of the material's sampler assignment (`Material._getSamplerAssignment`),
 * where textures whose samplers sample identically share one.
 */
type TextureSamplerBindings = {
  count: number;
  slots: number[];
  dimensions: GPUTextureViewDimension[];
  visibilities: number[];
  views: GPUTextureView[];
  samplerCount: number;
  /** By sampler binding; undefined until a texture using the binding is collected. */
  samplers: (GPUSampler | undefined)[];
  /** By sampler binding: the stages of the textures that use it. */
  samplerVisibilities: number[];
};

/** Bind groups and their layouts used by a draw, shared by every draw with the same content. */
export type DrawBindGroups = {
  storage: GPUBindGroup;
  texture: GPUBindGroup;
  sampler: GPUBindGroup;
  pipelineLayout: GPUPipelineLayout;
  pipelineLayoutKey: string;
};

/**
 * What `WebGpuBindGroups` needs from the resource repository that owns it.
 */
export interface WebGpuBindGroupResources {
  /** The device wrapper, which is set when the repository is given a device. */
  getDeviceWrapper(): WebGpuDeviceWrapper | undefined;
  /** Returns the WebGPU object of a resource handle. */
  getResource(handle: WebGPUResourceHandle): WebGpuResource | undefined;
  /** The GPU culling compute pass, whose deformed vertex buffer is bound at group 0 while it runs. */
  getGpuCulling(): WebGpuGpuCulling | undefined;
  /** The storage and morph buffers bound at group 0. */
  getStorageBuffers(): WebGpuStorageBuffers;
  /** The draw parameters bind group layout used by the pipeline layouts. */
  getDrawParameters(): WebGpuDrawParameters;
  /** Drops the recorded render bundles, which bind bind groups that may have been replaced. */
  clearRenderBundleCache(): void;
}

/**
 * Builds the bind groups of a draw: the storage buffers (group 0), the textures (group 1), the samplers
 * (group 2) and, with their layouts, the pipeline layout of the draw.
 *
 * Bind groups and pipelines are cached independently of each other:
 * - Bind group layouts and pipeline layouts are keyed by their descriptors, so every pipeline and bind group
 *   with the same layout shares one object.
 * - Bind groups are keyed by their layout and the resources they bind, so draws binding the same resources
 *   share one bind group regardless of the pipeline, material or render pass. Sharing lets draw() skip a
 *   setBindGroup() that would rebind the same group, which is otherwise replayed by the browser's GPU process
 *   for every draw of a render bundle on every frame.
 *
 * Owned by `WebGpuResourceRepository`, which exposes getDrawBindGroups through its public methods.
 */
export class WebGpuBindGroups {
  private __resources: WebGpuBindGroupResources;
  /** Group 0: the storage buffer, the blend shape buffer and the morph uniform buffers. */
  private __bindGroupStorageBuffer?: GPUBindGroup;
  private __bindGroupLayoutStorageBuffer?: GPUBindGroupLayout;
  private __bindGroupLayoutKeyStorageBuffer = '';
  /** The buffers bound by `__bindGroupStorageBuffer`, used to detect when it must be recreated. */
  private __storageBindGroupBuffers: (GPUBuffer | undefined)[] = [];
  /** Bound to the blend shape slot of group 0 when there is no blend shape buffer. */
  private __dummyBlendShapeBuffer?: GPUBuffer;
  /** Bound at group 0, binding 4 while the GPU culling (and its deformed vertex buffer) does not exist. */
  private __dummyDeformedVerticesBuffer?: GPUBuffer;
  private __bindGroupLayoutCache: Map<string, GPUBindGroupLayout> = new Map();
  private __pipelineLayoutCache: Map<string, GPUPipelineLayout> = new Map();
  /** Group 1 (textures), keyed by layout and bound texture views. */
  private __textureBindGroupCache: Map<string, GPUBindGroup> = new Map();
  /** Group 2 (samplers), keyed by layout and bound samplers. */
  private __samplerBindGroupCache: Map<string, GPUBindGroup> = new Map();
  /** Views created for dummy textures when a texture has no view yet, by texture and dimension. */
  private __dummyTextureViews: WeakMap<GPUTexture, Map<GPUTextureViewDimension, GPUTextureView>> = new WeakMap();
  /** Identifiers of GPU objects used to build cache keys. */
  private __gpuObjectIds: WeakMap<object, number> = new WeakMap();
  private __gpuObjectIdCount = 0;
  private __textureSamplerBindings: TextureSamplerBindings = {
    count: 0,
    slots: [],
    dimensions: [],
    visibilities: [],
    views: [],
    samplerCount: 0,
    samplers: [],
    samplerVisibilities: [],
  };
  private __drawBindGroups: DrawBindGroups | undefined;

  constructor(resources: WebGpuBindGroupResources) {
    this.__resources = resources;
  }

  private get __webGpuDeviceWrapper(): WebGpuDeviceWrapper | undefined {
    return this.__resources.getDeviceWrapper();
  }

  private __getResource(handle: WebGPUResourceHandle): WebGpuResource | undefined {
    return this.__resources.getResource(handle);
  }

  private get __storageBuffers(): WebGpuStorageBuffers {
    return this.__resources.getStorageBuffers();
  }

  private get __drawParameters(): WebGpuDrawParameters {
    return this.__resources.getDrawParameters();
  }

  private __clearRenderBundleCache(): void {
    this.__resources.clearRenderBundleCache();
  }

  /**
   * Clears the bind groups cached for the deleted textures and the group 0 bind group.
   */
  clearCache(): void {
    this.__textureBindGroupCache.clear();
    this.__samplerBindGroupCache.clear();
    this.__bindGroupStorageBuffer = undefined;
    this.__storageBindGroupBuffers.length = 0;
  }

  /**
   * Whether the group 0 bind group binds other buffers than the current storage and morph buffers
   * (for example after WebGpuStorageBuffers replaced one of them).
   */
  isStorageBindGroupStale(): boolean {
    const buffers = this.__storageBindGroupBuffers;
    return (
      this.__bindGroupStorageBuffer != null &&
      (buffers[0] !== this.__storageBuffers.getStorageBuffer() ||
        buffers[1] !== this.__storageBuffers.getStorageBlendShapeBuffer() ||
        buffers[2] !== this.__storageBuffers.getUniformMorphOffsetsBuffer() ||
        buffers[3] !== this.__storageBuffers.getUniformMorphWeightsBuffer() ||
        buffers[4] !== this.__getDeformedVerticesBuffer())
    );
  }

  /**
   * Returns a stable identifier of a GPU object for cache keys.
   */
  private __getGpuObjectId(obj: object): number {
    let id = this.__gpuObjectIds.get(obj);
    if (id === undefined) {
      id = ++this.__gpuObjectIdCount;
      this.__gpuObjectIds.set(obj, id);
    }
    return id;
  }

  /**
   * Returns the bind group layout for the given descriptor, shared by every bind group and pipeline
   * layout with the same descriptor.
   */
  private __getOrCreateBindGroupLayout(key: string, entries: GPUBindGroupLayoutEntry[]): GPUBindGroupLayout {
    let layout = this.__bindGroupLayoutCache.get(key);
    if (layout == null) {
      layout = this.__webGpuDeviceWrapper!.gpuDevice.createBindGroupLayout({ entries });
      this.__bindGroupLayoutCache.set(key, layout);
    }
    return layout;
  }

  /**
   * Returns the view of a dummy texture with the given dimension. The view is created once per texture.
   */
  private __getDummyTextureView(gpuTexture: GPUTexture, dimension: GPUTextureViewDimension): GPUTextureView {
    let views = this.__dummyTextureViews.get(gpuTexture);
    if (views == null) {
      views = new Map();
      this.__dummyTextureViews.set(gpuTexture, views);
    }
    let view = views.get(dimension);
    if (view == null) {
      view = dimension === '2d' ? gpuTexture.createView() : gpuTexture.createView({ dimension });
      views.set(dimension, view);
    }
    return view;
  }

  /**
   * The buffer bound at group 0, binding 4: the vertices deformed by the GPU culling, or a dummy buffer without it.
   */
  private __getDeformedVerticesBuffer(): GPUBuffer {
    const deformedVerticesBuffer = this.__resources.getGpuCulling()?.deformedVerticesBuffer;
    if (deformedVerticesBuffer != null) {
      return deformedVerticesBuffer;
    }
    this.__dummyDeformedVerticesBuffer ??= this.__webGpuDeviceWrapper!.gpuDevice.createBuffer({
      size: 32,
      usage: GPUBufferUsage.STORAGE,
    });
    return this.__dummyDeformedVerticesBuffer;
  }

  /**
   * Returns the group 0 bind group (storage buffer, blend shape buffer, morph uniform buffers, deformed vertices).
   * It is recreated only when one of those buffers is replaced.
   */
  private __getStorageBindGroup(): GPUBindGroup {
    const buffers = this.__storageBindGroupBuffers;
    if (
      this.__bindGroupStorageBuffer != null &&
      buffers[0] === this.__storageBuffers.getStorageBuffer() &&
      buffers[1] === this.__storageBuffers.getStorageBlendShapeBuffer() &&
      buffers[2] === this.__storageBuffers.getUniformMorphOffsetsBuffer() &&
      buffers[3] === this.__storageBuffers.getUniformMorphWeightsBuffer() &&
      buffers[4] === this.__getDeformedVerticesBuffer()
    ) {
      return this.__bindGroupStorageBuffer;
    }
    buffers[0] = this.__storageBuffers.getStorageBuffer();
    buffers[1] = this.__storageBuffers.getStorageBlendShapeBuffer();
    buffers[2] = this.__storageBuffers.getUniformMorphOffsetsBuffer();
    buffers[3] = this.__storageBuffers.getUniformMorphWeightsBuffer();
    buffers[4] = this.__getDeformedVerticesBuffer();

    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const visibility = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
    const entries: GPUBindGroupEntry[] = [];
    const layoutEntries: GPUBindGroupLayoutEntry[] = [];
    let layoutKey = '';
    const storageBuffer = this.__storageBuffers.getStorageBuffer();
    if (storageBuffer != null) {
      entries.push({ binding: 0, resource: { buffer: storageBuffer } });
      layoutEntries.push({ binding: 0, buffer: { type: 'read-only-storage' }, visibility });
      layoutKey += 's';
    }
    let blendShapeBuffer = this.__storageBuffers.getStorageBlendShapeBuffer();
    if (blendShapeBuffer == null) {
      this.__dummyBlendShapeBuffer ??= gpuDevice.createBuffer({
        size: 16,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.STORAGE,
      });
      blendShapeBuffer = this.__dummyBlendShapeBuffer;
    }
    entries.push({ binding: 1, resource: { buffer: blendShapeBuffer } });
    layoutEntries.push({ binding: 1, buffer: { type: 'read-only-storage' }, visibility });
    layoutKey += 'b';
    const morphOffsetsBuffer = this.__storageBuffers.getUniformMorphOffsetsBuffer();
    if (morphOffsetsBuffer != null) {
      entries.push({ binding: 2, resource: { buffer: morphOffsetsBuffer } });
      layoutEntries.push({ binding: 2, buffer: { type: 'uniform' }, visibility });
      layoutKey += 'o';
    }
    const morphWeightsBuffer = this.__storageBuffers.getUniformMorphWeightsBuffer();
    if (morphWeightsBuffer != null) {
      entries.push({ binding: 3, resource: { buffer: morphWeightsBuffer } });
      layoutEntries.push({ binding: 3, buffer: { type: 'uniform' }, visibility });
      layoutKey += 'w';
    }
    // The vertices deformed by the GPU culling's compute shader (read by processGeometry in the vertex shaders).
    entries.push({ binding: 4, resource: { buffer: buffers[4]! } });
    layoutEntries.push({ binding: 4, buffer: { type: 'read-only-storage' }, visibility: GPUShaderStage.VERTEX });
    layoutKey += 'd';
    layoutKey = `storage:${layoutKey}`;

    const layout = this.__getOrCreateBindGroupLayout(layoutKey, layoutEntries);
    this.__bindGroupStorageBuffer = gpuDevice.createBindGroup({ layout, entries });
    this.__bindGroupLayoutStorageBuffer = layout;
    this.__bindGroupLayoutKeyStorageBuffer = layoutKey;
    // Render bundles recorded before bind the previous group 0, whose buffers may have been destroyed.
    this.__clearRenderBundleCache();
    return this.__bindGroupStorageBuffer;
  }

  /**
   * Appends a texture binding to `__textureSamplerBindings` and binds its sampler at its sampler binding, unless
   * another texture sharing the binding bound one already (they sample identically).
   */
  private __pushTextureSamplerBinding(
    slot: number,
    dimension: GPUTextureViewDimension,
    visibility: number,
    view: GPUTextureView,
    samplerBinding: number,
    sampler: GPUSampler
  ) {
    const bindings = this.__textureSamplerBindings;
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
  private __collectTextureSamplerBindings(
    engine: Engine,
    material: Material,
    diffuseCubeMap?: CubeTexture | RenderTargetTextureCube,
    specularCubeMap?: CubeTexture | RenderTargetTextureCube,
    sheenCubeMap?: CubeTexture | RenderTargetTextureCube
  ) {
    const bindings = this.__textureSamplerBindings;
    const samplerAssignment = material._getSamplerAssignment();
    bindings.count = 0;
    bindings.samplerCount = samplerAssignment.count;
    for (let i = 0; i < samplerAssignment.count; i++) {
      bindings.samplers[i] = undefined;
      bindings.samplerVisibilities[i] = 0;
    }
    const samplerBindings = samplerAssignment.bindings;
    const resources = { get: (handle: WebGPUResourceHandle) => this.__getResource(handle) };
    const visibility = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
    const dummyTextures = engine.dummyTextures;

    for (const value of material._autoTextureFieldVariablesOnly.values()) {
      const info = value.info;
      if (
        info.semantic === 'diffuseEnvTexture' ||
        info.semantic === 'specularEnvTexture' ||
        info.semantic === 'sheenEnvTexture'
      ) {
        continue;
      }
      if (!CompositionType.isTexture(info.compositionType)) {
        continue;
      }
      const slot = value.value[0];
      const texture = value.value[1] as AbstractTexture;
      const sampler = value.value[2] as Sampler;

      let dimension: GPUTextureViewDimension = '2d';
      if (texture instanceof CubeTexture || texture instanceof RenderTargetTextureCube) {
        dimension = 'cube';
      } else if (texture instanceof TextureArray || texture instanceof RenderTargetTexture2DArray) {
        dimension = '2d-array';
      }

      let gpuTextureView = resources.get(texture._textureViewResourceUid) as GPUTextureView | undefined;
      if (gpuTextureView == null) {
        const dummyTexture =
          dimension === 'cube' ? dummyTextures.dummyBlackCubeTexture : dummyTextures.dummyWhiteTexture;
        const gpuTexture = resources.get(dummyTexture._textureResourceUid) as GPUTexture;
        gpuTextureView = this.__getDummyTextureView(gpuTexture, dimension);
      }

      if (!sampler.created) {
        sampler.create();
      }
      const gpuSampler = resources.get(sampler._samplerResourceUid) as GPUSampler;
      this.__pushTextureSamplerBinding(
        slot,
        dimension,
        visibility,
        gpuTextureView,
        samplerBindings.get(info.semantic)!,
        gpuSampler
      );
    }

    const dummyCubeTexture = dummyTextures.dummyBlackCubeTexture;
    const dummyCubeTextureView = (): GPUTextureView =>
      resources.get(dummyCubeTexture._textureViewResourceUid) as GPUTextureView;
    const dummyCubeSampler = (): GPUSampler => resources.get(dummyCubeTexture._samplerResourceUid) as GPUSampler;

    // Diffuse IBL
    const diffuseEnvValue = material._getTextureBinding(ShaderSemantics.DiffuseEnvTexture.str);
    if (Is.exist(diffuseEnvValue)) {
      const view = resources.get(Is.exist(diffuseCubeMap) ? diffuseCubeMap._textureViewResourceUid : -1) as
        | GPUTextureView
        | undefined;
      const sampler = resources.get(Is.exist(diffuseCubeMap) ? diffuseCubeMap._samplerResourceUid : -1) as
        | GPUSampler
        | undefined;
      this.__pushTextureSamplerBinding(
        diffuseEnvValue[0],
        'cube',
        visibility,
        view ?? dummyCubeTextureView(),
        samplerBindings.get(ShaderSemantics.DiffuseEnvTexture.str)!,
        sampler ?? dummyCubeSampler()
      );
    }

    // Specular IBL
    const specularEnvValue = material._getTextureBinding(ShaderSemantics.SpecularEnvTexture.str);
    if (Is.exist(specularEnvValue)) {
      const view = resources.get(Is.exist(specularCubeMap) ? specularCubeMap._textureViewResourceUid : -1) as
        | GPUTextureView
        | undefined;
      const sampler = resources.get(Is.exist(specularCubeMap) ? specularCubeMap._samplerResourceUid : -1) as
        | GPUSampler
        | undefined;
      this.__pushTextureSamplerBinding(
        specularEnvValue[0],
        'cube',
        visibility,
        view ?? dummyCubeTextureView(),
        samplerBindings.get(ShaderSemantics.SpecularEnvTexture.str)!,
        sampler ?? dummyCubeSampler()
      );
    }

    // Sheen IBL (the specular cube map is used when there is no sheen cube map)
    const sheenEnvValue = material._getTextureBinding(ShaderSemantics.SheenEnvTexture.str);
    if (Is.exist(sheenEnvValue)) {
      const sheenSource = Is.exist(sheenCubeMap) ? sheenCubeMap : specularCubeMap;
      const view = Is.exist(sheenSource)
        ? (resources.get(sheenSource._textureViewResourceUid) as GPUTextureView | undefined)
        : undefined;
      const sampler = Is.exist(sheenSource)
        ? (resources.get(sheenSource._samplerResourceUid) as GPUSampler | undefined)
        : undefined;
      this.__pushTextureSamplerBinding(
        sheenEnvValue[0],
        'cube',
        GPUShaderStage.FRAGMENT,
        view ?? dummyCubeTextureView(),
        samplerBindings.get(ShaderSemantics.SheenEnvTexture.str)!,
        sampler ?? dummyCubeSampler()
      );
    }

    // A sampler binding that no collected texture uses (its textures are declared but not bound) still needs a
    // sampler, since the WGSL declares every binding.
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
  getDrawBindGroups(
    engine: Engine,
    material: Material,
    diffuseCubeMap?: CubeTexture | RenderTargetTextureCube,
    specularCubeMap?: CubeTexture | RenderTargetTextureCube,
    sheenCubeMap?: CubeTexture | RenderTargetTextureCube
  ): DrawBindGroups {
    const storage = this.__getStorageBindGroup();
    this.__collectTextureSamplerBindings(engine, material, diffuseCubeMap, specularCubeMap, sheenCubeMap);

    const bindings = this.__textureSamplerBindings;
    let textureLayoutKey = 'texture:';
    let samplerLayoutKey = 'sampler:';
    let textureResourceKey = '';
    let samplerResourceKey = '';
    for (let i = 0; i < bindings.count; i++) {
      textureLayoutKey += `${bindings.slots[i]}/${bindings.dimensions[i]}/${bindings.visibilities[i]},`;
      textureResourceKey += `${this.__getGpuObjectId(bindings.views[i])},`;
    }
    for (let i = 0; i < bindings.samplerCount; i++) {
      samplerLayoutKey += `${bindings.samplerVisibilities[i]},`;
      samplerResourceKey += `${this.__getGpuObjectId(bindings.samplers[i]!)},`;
    }

    const textureBindGroupKey = `${textureLayoutKey}|${textureResourceKey}`;
    let texture = this.__textureBindGroupCache.get(textureBindGroupKey);
    const textureLayout = this.__getTextureBindGroupLayout(textureLayoutKey);
    if (texture == null) {
      const entries: GPUBindGroupEntry[] = [];
      for (let i = 0; i < bindings.count; i++) {
        entries.push({ binding: bindings.slots[i], resource: bindings.views[i] });
      }
      texture = this.__webGpuDeviceWrapper!.gpuDevice.createBindGroup({ layout: textureLayout, entries });
      this.__textureBindGroupCache.set(textureBindGroupKey, texture);
    }

    const samplerBindGroupKey = `${samplerLayoutKey}|${samplerResourceKey}`;
    let sampler = this.__samplerBindGroupCache.get(samplerBindGroupKey);
    const samplerLayout = this.__getSamplerBindGroupLayout(samplerLayoutKey);
    if (sampler == null) {
      const entries: GPUBindGroupEntry[] = [];
      for (let i = 0; i < bindings.samplerCount; i++) {
        entries.push({ binding: i, resource: bindings.samplers[i]! });
      }
      sampler = this.__webGpuDeviceWrapper!.gpuDevice.createBindGroup({ layout: samplerLayout, entries });
      this.__samplerBindGroupCache.set(samplerBindGroupKey, sampler);
    }

    const pipelineLayoutKey = `${this.__bindGroupLayoutKeyStorageBuffer}#${textureLayoutKey}#${samplerLayoutKey}`;
    let pipelineLayout = this.__pipelineLayoutCache.get(pipelineLayoutKey);
    if (pipelineLayout == null) {
      pipelineLayout = this.__webGpuDeviceWrapper!.gpuDevice.createPipelineLayout({
        bindGroupLayouts: [
          this.__bindGroupLayoutStorageBuffer!,
          textureLayout,
          samplerLayout,
          this.__drawParameters.getBindGroupLayout()!,
        ],
      });
      this.__pipelineLayoutCache.set(pipelineLayoutKey, pipelineLayout);
    }

    let result = this.__drawBindGroups;
    if (result == null) {
      result = { storage, texture, sampler, pipelineLayout, pipelineLayoutKey };
      this.__drawBindGroups = result;
    } else {
      result.storage = storage;
      result.texture = texture;
      result.sampler = sampler;
      result.pipelineLayout = pipelineLayout;
      result.pipelineLayoutKey = pipelineLayoutKey;
    }
    return result;
  }

  private __getTextureBindGroupLayout(layoutKey: string): GPUBindGroupLayout {
    const cached = this.__bindGroupLayoutCache.get(layoutKey);
    if (cached != null) {
      return cached;
    }
    const bindings = this.__textureSamplerBindings;
    const entries: GPUBindGroupLayoutEntry[] = [];
    for (let i = 0; i < bindings.count; i++) {
      entries.push({
        binding: bindings.slots[i],
        texture: { viewDimension: bindings.dimensions[i] },
        visibility: bindings.visibilities[i],
      });
    }
    return this.__getOrCreateBindGroupLayout(layoutKey, entries);
  }

  private __getSamplerBindGroupLayout(layoutKey: string): GPUBindGroupLayout {
    const cached = this.__bindGroupLayoutCache.get(layoutKey);
    if (cached != null) {
      return cached;
    }
    const bindings = this.__textureSamplerBindings;
    const entries: GPUBindGroupLayoutEntry[] = [];
    for (let i = 0; i < bindings.samplerCount; i++) {
      entries.push({
        binding: i,
        sampler: { type: 'filtering' },
        visibility: bindings.samplerVisibilities[i],
      });
    }
    return this.__getOrCreateBindGroupLayout(layoutKey, entries);
  }
}
