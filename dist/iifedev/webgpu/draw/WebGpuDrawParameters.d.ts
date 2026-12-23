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
export declare class WebGpuDrawParameters {
    private __resources;
    /** Group 3 (draw parameters), keyed by the parameter values. The uniform buffers are immutable. */
    private __drawParametersBindGroupCache;
    /** The uniform buffers that hold the draw parameters. */
    private __drawParametersBuffers;
    private __drawParametersEntryCountInLastBuffer;
    private static readonly __drawParametersEntriesPerBuffer;
    /** The byte size of UniformDrawParameters (prerequisites.wgsl). */
    private static readonly __drawParametersByteSize;
    private static __drawParametersValues;
    /** The arguments of the last setDrawParameters() call (without the deformed vertex offset). */
    private __lastDrawParameters;
    private __bindGroupLayoutUniformDrawParameters?;
    /** The group 3 bind group selected by setDrawParameters() for the next draw(). */
    private __currentDrawParametersBindGroup?;
    constructor(resources: WebGpuDrawParameterResources);
    private get __webGpuDeviceWrapper();
    /** The group 3 bind group selected by setDrawParameters() for the next draw(). */
    getCurrentDrawParametersBindGroup(): GPUBindGroup | undefined;
    /** The bind group layout of the draw parameters (group 3). */
    getBindGroupLayout(): GPUBindGroupLayout | undefined;
    createBindGroupLayoutForDrawParameters(): void;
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
    setDrawParameters(materialSid: Index, cameraSID: Index, environmentSID: Index, currentPrimitiveIdx: Index, morphTargetNumber: Count, deformedVertexOffset?: Index): void;
    /**
     * Selects the draw parameters of the last setDrawParameters() call with another deformed vertex offset.
     */
    selectDeformedVertexOffset(deformedVertexOffset: Index): void;
}
