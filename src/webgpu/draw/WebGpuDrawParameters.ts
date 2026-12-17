import type { Count, Index } from '../../types/CommonTypes';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';

/**
 * What `WebGpuDrawParameters` needs from the resource repository that owns it.
 */
export interface WebGpuDrawParameterResources {
  /** The device wrapper, which is set when the repository is given a device. */
  getDeviceWrapper(): WebGpuDeviceWrapper | undefined;
}

/**
 * Selects the draw parameters (group 3) for the next draw().
 *
 * The parameters are stored in immutable uniform buffers shared by every draw with the same values, so
 * consecutive draws of the same material and camera keep the same bind group. Each buffer holds many entries
 * at the uniform offset alignment: the browser's GPU process and the driver track every distinct buffer
 * referenced by a frame, so one small buffer per entry costs much more than offsets into a few large buffers.
 *
 * Owned by `WebGpuResourceRepository`, which exposes setDrawParameters through its public methods.
 */
export class WebGpuDrawParameters {
  private __resources: WebGpuDrawParameterResources;
  /** Group 3 (draw parameters), keyed by the parameter values. The uniform buffers are immutable. */
  private __drawParametersBindGroupCache: Map<string, GPUBindGroup> = new Map();
  /** The uniform buffers that hold the draw parameters. */
  private __drawParametersBuffers: GPUBuffer[] = [];
  private __drawParametersEntryCountInLastBuffer = 0;
  private static readonly __drawParametersEntriesPerBuffer = 1024;
  /** The byte size of UniformDrawParameters (prerequisites.wgsl). */
  private static readonly __drawParametersByteSize = 32;
  private static __drawParametersValues = new Uint32Array(WebGpuDrawParameters.__drawParametersByteSize / 4);
  /** The arguments of the last setDrawParameters() call (without the deformed vertex offset). */
  private __lastDrawParameters = [0, 0, 0, 0, 0];
  private __bindGroupLayoutUniformDrawParameters?: GPUBindGroupLayout;
  /** The group 3 bind group selected by setDrawParameters() for the next draw(). */
  private __currentDrawParametersBindGroup?: GPUBindGroup;

  constructor(resources: WebGpuDrawParameterResources) {
    this.__resources = resources;
  }

  private get __webGpuDeviceWrapper(): WebGpuDeviceWrapper | undefined {
    return this.__resources.getDeviceWrapper();
  }

  /** The group 3 bind group selected by setDrawParameters() for the next draw(). */
  getCurrentDrawParametersBindGroup(): GPUBindGroup | undefined {
    return this.__currentDrawParametersBindGroup;
  }

  /** The bind group layout of the draw parameters (group 3). */
  getBindGroupLayout(): GPUBindGroupLayout | undefined {
    return this.__bindGroupLayoutUniformDrawParameters;
  }

  createBindGroupLayoutForDrawParameters() {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    {
      const bindGroupLayoutDesc: GPUBindGroupLayoutDescriptor = {
        entries: [
          {
            binding: 0,
            buffer: {
              type: 'uniform',
            },
            visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          },
        ],
      };
      const bindGroupLayout = gpuDevice.createBindGroupLayout(bindGroupLayoutDesc);
      this.__bindGroupLayoutUniformDrawParameters = bindGroupLayout;
    }
  }

  /**
   * Selects the draw parameters (group 3) for the next draw().
   *
   * The parameters are stored in an immutable uniform buffer shared by every draw with the same values,
   * so consecutive draws of the same material and camera keep the same bind group.
   *
   * @param materialSid - The material SID
   * @param cameraSID - The camera component SID
   * @param environmentSID - The slot of the environment table of the render pass (see `Environment`)
   * @param currentPrimitiveIdx - The index of the primitive among the primitives with morph targets
   * @param morphTargetNumber - The number of morph targets of the primitive
   * @param deformedVertexOffset - The offset of the primitive in the deformed vertices of its mesh instance (see
   *   processGeometry), for a draw of the vertices deformed by the GPU culling's compute shader
   */
  setDrawParameters(
    materialSid: Index,
    cameraSID: Index,
    environmentSID: Index,
    currentPrimitiveIdx: Index,
    morphTargetNumber: Count,
    deformedVertexOffset: Index = 0
  ) {
    const lastDrawParameters = this.__lastDrawParameters;
    lastDrawParameters[0] = materialSid;
    lastDrawParameters[1] = cameraSID;
    lastDrawParameters[2] = environmentSID;
    lastDrawParameters[3] = currentPrimitiveIdx;
    lastDrawParameters[4] = morphTargetNumber;
    const key = `${materialSid},${cameraSID},${environmentSID},${currentPrimitiveIdx},${morphTargetNumber},${deformedVertexOffset}`;
    let bindGroup = this.__drawParametersBindGroupCache.get(key);
    if (bindGroup == null) {
      const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
      const entriesPerBuffer = WebGpuDrawParameters.__drawParametersEntriesPerBuffer;
      const stride = Math.max(
        gpuDevice.limits.minUniformBufferOffsetAlignment,
        WebGpuDrawParameters.__drawParametersByteSize
      );
      let uniformBuffer = this.__drawParametersBuffers[this.__drawParametersBuffers.length - 1];
      if (uniformBuffer == null || this.__drawParametersEntryCountInLastBuffer >= entriesPerBuffer) {
        uniformBuffer = gpuDevice.createBuffer({
          size: stride * entriesPerBuffer,
          usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.UNIFORM,
        });
        this.__drawParametersBuffers.push(uniformBuffer);
        this.__drawParametersEntryCountInLastBuffer = 0;
      }
      const offset = stride * this.__drawParametersEntryCountInLastBuffer++;
      const values = WebGpuDrawParameters.__drawParametersValues;
      values[0] = materialSid;
      values[1] = cameraSID;
      values[2] = currentPrimitiveIdx;
      values[3] = morphTargetNumber;
      values[4] = deformedVertexOffset;
      values[5] = environmentSID;
      gpuDevice.queue.writeBuffer(uniformBuffer, offset, values);

      bindGroup = gpuDevice.createBindGroup({
        layout: this.__bindGroupLayoutUniformDrawParameters!,
        entries: [
          {
            binding: 0,
            resource: {
              buffer: uniformBuffer,
              offset,
              size: WebGpuDrawParameters.__drawParametersByteSize,
            },
          },
        ],
      });
      this.__drawParametersBindGroupCache.set(key, bindGroup);
    }
    this.__currentDrawParametersBindGroup = bindGroup;
  }

  /**
   * Selects the draw parameters of the last setDrawParameters() call with another deformed vertex offset.
   */
  selectDeformedVertexOffset(deformedVertexOffset: Index) {
    const p = this.__lastDrawParameters;
    this.setDrawParameters(p[0], p[1], p[2], p[3], p[4], deformedVertexOffset);
  }
}
