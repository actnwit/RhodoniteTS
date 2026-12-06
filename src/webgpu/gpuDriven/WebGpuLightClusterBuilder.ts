import type { LightClusterGpuBuildParams } from '../../foundation/renderer/lightCluster/LightClusterSystem';
import type { WebGpuGpuTimer } from '../frame/WebGpuGpuTimer';
import { lightClusterBuildWgsl } from './WebGpuLightClusterShaders';

/** The byte length of the WGSL `Params` struct (8 u32). */
const ParamsByteLength = 32;
/** The invocation count of a workgroup, as declared by `@workgroup_size(64)` in the WGSL. */
const BuildWorkgroupSize = 64;

/**
 * Builds the light cluster tables of Clustered Forward rendering with compute shaders.
 * The tables are written into the storage buffer of the GPU instance data, where the CPU build would write them.
 *
 * The sorted light input of the views (spheres, entries and Z slice ranges) is uploaded to a separate storage buffer,
 * because it is small (some tens of KiB) and reused for all views.
 */
export class WebGpuLightClusterBuilder {
  private __device: GPUDevice;
  private __bindGroupLayout: GPUBindGroupLayout;
  private __pipeline: GPUComputePipeline;
  private __paramsBuffer?: GPUBuffer;
  private __paramsStride: number;
  private __paramsCapacity = 0;
  private __paramsArray = new Uint32Array(ParamsByteLength / 4);
  private __buildDataBuffer?: GPUBuffer;
  private __buildDataCapacity = 0;
  private __bindGroup?: GPUBindGroup;
  private __bindGroupStorageBuffer?: GPUBuffer;

  constructor(device: GPUDevice) {
    this.__device = device;
    // One uniform element per view. The stride is aligned to minUniformBufferOffsetAlignment, which is required
    // for the dynamic offset of the bind group (the alignment can be larger than ParamsByteLength).
    this.__paramsStride = Math.max(device.limits.minUniformBufferOffsetAlignment, ParamsByteLength);
    this.__bindGroupLayout = device.createBindGroupLayout({
      label: 'LightClusterBuild',
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
        {
          binding: 1,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: ParamsByteLength },
        },
        { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
      ],
    });
    const layout = device.createPipelineLayout({ bindGroupLayouts: [this.__bindGroupLayout] });
    const module = device.createShaderModule({ label: 'LightClusterBuild', code: lightClusterBuildWgsl });
    this.__pipeline = device.createComputePipeline({
      label: 'LightClusterBuild.buildClusters',
      layout,
      compute: { module, entryPoint: 'buildClusters' },
    });
  }

  /**
   * Builds the clusters of the views and submits the work immediately, so that it runs after the upload of the
   * GPU instance data (queue.writeBuffer) and before the render commands of the frame.
   *
   * @param storageBuffer - The storage buffer of the GPU instance data
   * @param params - The views to build and their sorted light input
   * @param gpuTimer - When set (and a frame is being measured), measures the build as the
   *   'LightClusterBuild' pass
   */
  build(storageBuffer: GPUBuffer, params: LightClusterGpuBuildParams, gpuTimer?: WebGpuGpuTimer) {
    const viewCount = params.views.length;
    if (viewCount === 0) {
      return;
    }
    const device = this.__device;
    // The uniform buffer grows in blocks of 4 views and the build data buffer in powers of two: recreating them
    // invalidates the bind group, so growth should be rare (a camera being added must not recreate them each
    // frame).
    if (this.__paramsBuffer == null || this.__paramsCapacity < viewCount) {
      this.__paramsBuffer?.destroy();
      this.__paramsCapacity = Math.max(viewCount, 4);
      this.__paramsBuffer = device.createBuffer({
        label: 'LightClusterBuild.params',
        size: this.__paramsStride * this.__paramsCapacity,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      });
      this.__bindGroup = undefined;
    }

    let dataLength = 0;
    for (const view of params.views) {
      dataLength = Math.max(dataLength, view.dataOffset + params.dataStride);
    }
    if (this.__buildDataBuffer == null || this.__buildDataCapacity < dataLength) {
      this.__buildDataBuffer?.destroy();
      // Grow in powers of two to avoid recreating the buffer every time a view is added.
      let capacity = 1;
      while (capacity < dataLength) {
        capacity *= 2;
      }
      this.__buildDataCapacity = capacity;
      this.__buildDataBuffer = device.createBuffer({
        label: 'LightClusterBuild.buildData',
        size: capacity * 4,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
      });
      this.__bindGroup = undefined;
    }
    // Upload every view's input in one write. `dataLength` ends at the last used view, so the unused tail of the
    // buffer is not uploaded.
    device.queue.writeBuffer(this.__buildDataBuffer!, 0, params.data.subarray(0, dataLength));

    // The bind group also depends on the storage buffer of the GPU instance data, which is recreated when the
    // memory layout changes (a new buffer view, a new storage buffer, ...). A bind group must be rebuilt then,
    // but not when only the view inputs changed.
    if (this.__bindGroup == null || this.__bindGroupStorageBuffer !== storageBuffer) {
      this.__bindGroup = device.createBindGroup({
        label: 'LightClusterBuild',
        layout: this.__bindGroupLayout,
        entries: [
          { binding: 0, resource: { buffer: storageBuffer } },
          { binding: 1, resource: { buffer: this.__paramsBuffer!, size: ParamsByteLength } },
          { binding: 2, resource: { buffer: this.__buildDataBuffer! } },
        ],
      });
      this.__bindGroupStorageBuffer = storageBuffer;
    }

    const layout = params.layout;
    const capacity = layout.clusterLightCapacity;
    // Each cluster owns a fixed number of vec4s, so the shader can write its list without atomics.
    const entriesPerCluster = Math.ceil(capacity / 4);
    const p = this.__paramsArray;
    for (let i = 0; i < viewCount; i++) {
      const view = params.views[i];
      // The order of the fields matches the WGSL struct Params. The build data of a view is laid out as
      // [spheres (localCapacity * 4 floats)][entries (localCapacity floats)][slice ranges (gridZ * 2 floats)],
      // so the offsets are derived from the view's base offset in the shared build data buffer.
      p[0] = view.viewVec4Base;
      p[1] = view.dataOffset;
      p[2] = view.dataOffset + params.localCapacity * 4;
      p[3] = view.dataOffset + params.localCapacity * 5;
      p[4] = view.localCount;
      p[5] = layout.clusterCount;
      p[6] = entriesPerCluster;
      p[7] = capacity;
      device.queue.writeBuffer(this.__paramsBuffer!, i * this.__paramsStride, p);
    }

    const encoder = device.createCommandEncoder({ label: 'LightClusterBuild' });
    const passDescriptor: GPUComputePassDescriptor = { label: 'LightClusterBuild' };
    const timestampWrites = gpuTimer?.getTimestampWrites('LightClusterBuild');
    if (timestampWrites != null) {
      passDescriptor.timestampWrites = timestampWrites;
    }
    const pass = encoder.beginComputePass(passDescriptor);
    // One dispatch per view, with the view selected by the dynamic offset of the uniform buffer. The dispatches
    // write disjoint regions of the storage buffer, so they could be recorded in any order.
    const workgroupCount = Math.ceil(layout.clusterCount / BuildWorkgroupSize);
    for (let i = 0; i < viewCount; i++) {
      pass.setBindGroup(0, this.__bindGroup, [i * this.__paramsStride]);
      pass.setPipeline(this.__pipeline);
      pass.dispatchWorkgroups(workgroupCount);
    }
    pass.end();
    if (timestampWrites != null) {
      gpuTimer!.encodeResolve(encoder);
    }
    device.queue.submit([encoder.finish()]);
    if (timestampWrites != null) {
      gpuTimer!.afterSubmit();
    }
  }

  /**
   * Releases the GPU resources.
   */
  destroy() {
    this.__paramsBuffer?.destroy();
    this.__paramsBuffer = undefined;
    this.__buildDataBuffer?.destroy();
    this.__buildDataBuffer = undefined;
    this.__bindGroup = undefined;
    this.__bindGroupStorageBuffer = undefined;
  }
}
