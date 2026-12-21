import { TextureParameter, type TextureParameterEnum } from '../../foundation/definitions/TextureParameter';
import type { WebGPUResourceHandle } from '../../types/CommonTypes';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import type { WebGpuResource } from '../resources/WebGpuResourceRepository';

/**
 * What `WebGpuSamplers` needs from the textures module that owns it.
 */
export interface WebGpuSamplerResources {
  /** The device wrapper, which is set when the repository is given a device. */
  getDeviceWrapper(): WebGpuDeviceWrapper | undefined;
  /** Registers a WebGPU object and returns its resource handle. */
  registerResource(obj: WebGpuResource): WebGPUResourceHandle;
}

/**
 * Creates the texture samplers of the WebGPU backend.
 *
 * Owned by `WebGpuTextures`, which exposes these operations through its public methods.
 */
export class WebGpuSamplers {
  private __resources: WebGpuSamplerResources;
  /**
   * The handles of the samplers created on each device, by descriptor. GPU samplers are immutable and never deleted,
   * so samplers with the same descriptor share one: bind groups binding equal samplers are then the same bind group.
   */
  private __samplerHandles = new WeakMap<GPUDevice, Map<string, WebGPUResourceHandle>>();

  constructor(resources: WebGpuSamplerResources) {
    this.__resources = resources;
  }

  private get __webGpuDeviceWrapper(): WebGpuDeviceWrapper | undefined {
    return this.__resources.getDeviceWrapper();
  }

  private __registerResource(obj: WebGpuResource): WebGPUResourceHandle {
    return this.__resources.registerResource(obj);
  }

  /**
   * Creates a texture sampler with the specified filtering and wrapping parameters.
   * The sampler defines how textures are filtered and wrapped when accessed in shaders.
   *
   * @param params - Configuration object for the sampler
   * @param params.magFilter - Magnification filter mode
   * @param params.minFilter - Minification filter mode
   * @param params.wrapS - Wrapping mode for S (U) texture coordinate
   * @param params.wrapT - Wrapping mode for T (V) texture coordinate
   * @param params.wrapR - Wrapping mode for R (W) texture coordinate
   * @param params.anisotropy - Whether to enable anisotropic filtering
   * @returns Handle to the sampler resource, shared by every call with the same descriptor
   */
  createTextureSampler({
    magFilter,
    minFilter,
    wrapS,
    wrapT,
    wrapR,
    anisotropy,
  }: {
    magFilter: TextureParameterEnum;
    minFilter: TextureParameterEnum;
    wrapS: TextureParameterEnum;
    wrapT: TextureParameterEnum;
    wrapR: TextureParameterEnum;
    anisotropy: boolean;
  }): WebGPUResourceHandle {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const maxAnisotropy = anisotropy ? 4 : 1;

    const desc = {
      magFilter: magFilter.webgpu as GPUFilterMode,
      minFilter: minFilter.webgpu as GPUFilterMode,
      mipmapFilter:
        minFilter === TextureParameter.LinearMipmapLinear || minFilter === TextureParameter.NearestMipmapLinear
          ? 'linear'
          : 'nearest',
      addressModeU: wrapS.webgpu as GPUAddressMode,
      addressModeV: wrapT.webgpu as GPUAddressMode,
      addressModeW: wrapR.webgpu as GPUAddressMode,
      // lodMinClamp: 0,
      // lodMaxClamp: 32,
      maxAnisotropy,
    } as GPUSamplerDescriptor;

    if (desc.magFilter === 'nearest' || desc.minFilter === 'nearest' || desc.mipmapFilter === 'nearest') {
      desc.maxAnisotropy = 1;
    }

    let handles = this.__samplerHandles.get(gpuDevice);
    if (handles == null) {
      handles = new Map();
      this.__samplerHandles.set(gpuDevice, handles);
    }
    const key = `${desc.magFilter},${desc.minFilter},${desc.mipmapFilter},${desc.addressModeU},${desc.addressModeV},${desc.addressModeW},${desc.maxAnisotropy}`;
    let samplerHandle = handles.get(key);
    if (samplerHandle == null) {
      samplerHandle = this.__registerResource(gpuDevice.createSampler(desc));
      handles.set(key, samplerHandle);
    }
    return samplerHandle;
  }
}
