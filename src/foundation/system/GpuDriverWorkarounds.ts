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
export const computeDeformationBrokenGpuPatterns: readonly RegExp[] = [/adreno[\s\S]*\b740\b/i];

/**
 * The identification strings of a GPU, most specific first.
 */
export function getGpuIdentityStrings(identity: GpuIdentity): string[] {
  return [
    identity.adapterDescription,
    identity.adapterDevice,
    identity.adapterArchitecture,
    identity.adapterVendor,
    identity.webglRenderer,
    identity.webglVendor,
  ].filter(str => str !== '');
}

/**
 * Returns the GPU string that matches a known compute deformation failure, or undefined when the GPU is
 * not on the list.
 */
export function findComputeDeformationBrokenGpu(identity: GpuIdentity | undefined): string | undefined {
  if (identity == null) {
    return undefined;
  }
  for (const str of getGpuIdentityStrings(identity)) {
    for (const pattern of computeDeformationBrokenGpuPatterns) {
      if (pattern.test(str)) {
        return str;
      }
    }
  }
  return undefined;
}

function readAdapterInfo(adapter: GPUAdapter | null | undefined) {
  const info = { adapterVendor: '', adapterArchitecture: '', adapterDevice: '', adapterDescription: '' };
  if (adapter == null) {
    return info;
  }
  // `adapter.info` is recent (older Chrome exposes `requestAdapterInfo()` only), and its fields are
  // empty strings when the browser masks them. Read it defensively.
  try {
    const adapterInfo = (adapter as { info?: GPUAdapterInfo }).info;
    if (adapterInfo != null) {
      info.adapterVendor = adapterInfo.vendor ?? '';
      info.adapterArchitecture = adapterInfo.architecture ?? '';
      info.adapterDevice = adapterInfo.device ?? '';
      info.adapterDescription = adapterInfo.description ?? '';
    }
  } catch (_e) {
    // An adapter without a readable info object is identified by the WebGL probe only.
  }
  return info;
}

/**
 * Reads the unmasked renderer of the device with a throwaway WebGL context. Chrome for Android and the
 * Meta Quest browser return the driver's own string (e.g. `Adreno (TM) 740`), which is the only GPU name
 * a WebGPU application can rely on there.
 */
function readWebGlIdentity() {
  const info = { webglRenderer: '', webglVendor: '' };
  if (typeof document === 'undefined') {
    return info;
  }
  let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    gl = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) as
      | WebGLRenderingContext
      | WebGL2RenderingContext
      | null;
  } catch (_e) {
    return info;
  }
  if (gl == null) {
    return info;
  }
  try {
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = debugInfo != null ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : '';
    const vendor = debugInfo != null ? gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) : '';
    info.webglRenderer = typeof renderer === 'string' ? renderer : '';
    info.webglVendor = typeof vendor === 'string' ? vendor : '';
    if (info.webglRenderer === '') {
      const plainRenderer = gl.getParameter(gl.RENDERER);
      info.webglRenderer = typeof plainRenderer === 'string' ? plainRenderer : '';
    }
  } catch (_e) {
    // Keep the empty strings.
  } finally {
    try {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    } catch (_e) {
      // The context is dropped with the canvas anyway.
    }
  }
  return info;
}

/**
 * Detects the GPU of the device from the WebGPU adapter (when available) and a throwaway WebGL context.
 * Never throws: an unavailable part is returned as empty strings.
 */
export function detectGpuIdentity(adapter?: GPUAdapter | null): GpuIdentity {
  return {
    ...readAdapterInfo(adapter),
    ...readWebGlIdentity(),
  };
}
