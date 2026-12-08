import type { Config } from '../../foundation/core/Config';
import type { Primitive } from '../../foundation/geometry/Primitive';
import type { Material } from '../../foundation/materials/core/Material';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import type { WebGPUResourceHandle } from '../../types/CommonTypes';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import type { WebGpuResource } from '../resources/WebGpuResourceRepository';
/**
 * What `WebGpuRenderPipelines` needs from the resource repository that owns it.
 */
export interface WebGpuRenderPipelineResources {
    /** The device wrapper, which is set when the repository is given a device. */
    getDeviceWrapper(): WebGpuDeviceWrapper | undefined;
    /** Registers a WebGPU object and returns its resource handle. */
    registerResource(obj: WebGpuResource): WebGPUResourceHandle;
    /** Returns the WebGPU object of a resource handle. */
    getResource(handle: WebGPUResourceHandle): WebGpuResource | undefined;
}
/**
 * Compiles the WGSL shader modules of the materials and creates (and caches) the render pipelines of the
 * draws. A pipeline is keyed by its render state, its pipeline layout and the material state version, so
 * recreating a pipeline does not recreate bind groups and vice versa.
 *
 * Owned by `WebGpuResourceRepository`, which exposes these operations through its public methods.
 */
export declare class WebGpuRenderPipelines {
    private __resources;
    private __webGpuRenderPipelineMap;
    private __materialStateVersionMap;
    private __depthOnlyFragmentModule?;
    constructor(resources: WebGpuRenderPipelineResources);
    private get __webGpuDeviceWrapper();
    private __registerResource;
    private __getResource;
    /**
     * Clears the cached render pipelines and their material state versions.
     */
    clearCache(): void;
    /**
     * Creates shader modules (vertex and fragment) from shader source code.
     * This method compiles both vertex and fragment shaders and returns their handles.
     *
     * @param params - Configuration object for shader creation
     * @param params.engine - The engine instance for logging
     * @param params.material - The material that will use these shaders
     * @param params.vertexShaderStr - WGSL vertex shader source code
     * @param params.fragmentShaderStr - WGSL fragment shader source code
     * @returns Handle to the shader program containing both modules
     */
    createShaderProgram({ config, engine, material, vertexShaderStr, fragmentShaderStr, }: {
        config: Config;
        engine: Engine;
        material: Material;
        vertexShaderStr: string;
        fragmentShaderStr: string;
    }): number;
    /**
     * Checks and logs shader compilation status and error messages.
     * This method provides detailed debugging information when shader compilation fails.
     *
     * @param engine - The engine instance for logging
     * @param materialTypeName - Name of the material type for debugging
     * @param shaderText - The shader source code that was compiled
     * @param info - WebGPU compilation info containing messages and errors
     * @returns True if compilation was successful, false otherwise
     */
    private __checkShaderCompileStatus;
    getOrCreateRenderPipeline(renderPipelineId: string, pipelineLayoutKey: string, pipelineLayout: GPUPipelineLayout, primitive: Primitive, material: Material, renderPass: RenderPass, zWrite: boolean, options?: {
        depthOnly?: boolean;
        allowEqualDepth?: boolean;
    }): [GPURenderPipeline, boolean];
    private __getDepthOnlyFragmentModule;
    setColorWriteMask(material: Material): GPUColorWriteFlags;
}
