/**
 * Driver workarounds keyed on the GPU identity.
 *
 * The browser does not expose the GPU driver version, so the workarounds are keyed on the GPU names it
 * does reveal: the fields of `GPUAdapter.info` when the browser fills them, and otherwise the unmasked
 * renderer of a throwaway WebGL context (e.g. `Adreno (TM) 740` on Chrome for Android and the Meta Quest
 * browser). Keep the lists narrow: an entry is added only for a GPU whose failure was observed, so that
 * the workaround does not take a feature away from devices that render correctly.
 */
/** The GPU identification strings the browser exposes for the device. */
export interface GpuIdentity {
    /** `GPUAdapter.info.vendor` (empty when the browser masks it). */
    adapterVendor: string;
    /** `GPUAdapter.info.architecture` (empty when the browser masks it). */
    adapterArchitecture: string;
    /** `GPUAdapter.info.device` (empty when the browser masks it). */
    adapterDevice: string;
    /** `GPUAdapter.info.description` (empty when the browser masks it). */
    adapterDescription: string;
    /** The unmasked WebGL renderer, e.g. `Adreno (TM) 740` (empty when unavailable). */
    webglRenderer: string;
    /** The unmasked WebGL vendor, e.g. `Qualcomm` (empty when unavailable). */
    webglVendor: string;
}
/**
 * The GPUs whose driver misrenders the compute deformation of the WebGPU GPU culling
 * (`WebGpuVertexDeformer`): the skinned and morphing meshes fed by the deformed vertex storage buffer
 * are not drawn (a hole where they are), while the same meshes render correctly when they keep the
 * vertex shader deformation (`Config.isComputeSkinningEnabled = false`).
 *
 * Evidence: Meta Quest 3 / Quest 3S (Snapdragon XR2 Gen 2, Adreno 740) with the built-in browser and
 * `project_polly.glb`, where one of the two morphing eye meshes disappeared. The bone data type
 * (`Config.boneDataType`) and the WebGL2 backend are unaffected. Add a pattern only for a GPU whose
 * failure was observed.
 */
export declare const computeDeformationBrokenGpuPatterns: readonly RegExp[];
/**
 * The identification strings of a GPU, most specific first.
 */
export declare function getGpuIdentityStrings(identity: GpuIdentity): string[];
/**
 * Returns the GPU string that matches a known compute deformation failure, or undefined when the GPU is
 * not on the list.
 */
export declare function findComputeDeformationBrokenGpu(identity: GpuIdentity | undefined): string | undefined;
/**
 * Detects the GPU of the device from the WebGPU adapter (when available) and a throwaway WebGL context.
 * Never throws: an unavailable part is returned as empty strings.
 */
export declare function detectGpuIdentity(adapter?: GPUAdapter | null): GpuIdentity;
