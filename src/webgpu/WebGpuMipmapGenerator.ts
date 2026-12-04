import type { WebGpuDeviceWrapper } from './WebGpuDeviceWrapper';

/**
 * What `WebGpuMipmapGenerator` needs from the resource repository that owns it.
 */
export interface WebGpuMipmapGeneratorResources {
  /** The device wrapper, which is set when the repository is given a device. */
  getDeviceWrapper(): WebGpuDeviceWrapper | undefined;
  /** Ends the open render pass and encodes a pending clear, so that passes can be recorded on the encoder. */
  flushRenderPassWork(): void;
  /** The command encoder of the current frame, on which the mipmap passes are recorded. */
  getCommandEncoder(): GPUCommandEncoder | undefined;
}

/**
 * Generates the mip levels of 2D and cube textures with render passes, and caches the pipeline, the per-texture
 * views and the bind groups that it uses.
 *
 * Owned by `WebGpuResourceRepository`, which exposes this through its public methods and calls `forgetTexture`
 * when a texture is deleted.
 */
export class WebGpuMipmapGenerator {
  private __resources: WebGpuMipmapGeneratorResources;
  private __generateMipmapsShaderModule?: GPUShaderModule;
  /** One pipeline per render target format. They share the bind group layout and the pipeline layout. */
  private __generateMipmapsPipelines: Map<GPUTextureFormat, GPURenderPipeline> = new Map();
  private __generateMipmapsSampler?: GPUSampler;
  private __generateMipmapsBindGroupLayout?: GPUBindGroupLayout;
  private __generateMipmapsPipelineLayout?: GPUPipelineLayout;

  private __srcTextureViewsForGeneratingMipmaps: Map<GPUTexture, Array<GPUTextureView>> = new Map();
  private __dstTextureViewsForGeneratingMipmaps: Map<GPUTexture, Array<Array<GPUTextureView>>> = new Map();
  private __bindGroupsForGeneratingMipmaps: Map<GPUTexture, Array<Array<GPUBindGroup>>> = new Map();

  constructor(resources: WebGpuMipmapGeneratorResources) {
    this.__resources = resources;
  }

  private get __webGpuDeviceWrapper(): WebGpuDeviceWrapper | undefined {
    return this.__resources.getDeviceWrapper();
  }

  private get __commandEncoder(): GPUCommandEncoder | undefined {
    return this.__resources.getCommandEncoder();
  }

  private __flushRenderPassWork(): void {
    this.__resources.flushRenderPassWork();
  }

  /**
   * Generates mipmaps for a texture using render passes (including CubeMap support).
   * This is an optimized method adapted from WebGPU best practices that uses
   * a custom shader to generate each mipmap level from the previous one.
   *
   * @remarks
   * Adapted from: https://toji.dev/webgpu-best-practices/img-textures#generating-mipmaps
   *
   * The levels and the format are those of the texture itself, so a texture allocated with a single level is left
   * unchanged (as `gl.generateMipmap` does in WebGL), instead of creating views of levels it does not have.
   *
   * @param texture - The GPU texture to generate mipmaps for
   */
  generateMipmaps(texture: GPUTexture) {
    const mipLevelCount = texture.mipLevelCount;
    if (mipLevelCount <= 1) {
      return;
    }
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;

    if (this.__generateMipmapsShaderModule == null) {
      this.__generateMipmapsShaderModule = gpuDevice.createShaderModule({
        code: /* wgsl */ `
          var<private> pos : array<vec2f, 4> = array<vec2f, 4>(
            vec2f(-1, 1), vec2f(1, 1),
            vec2f(-1, -1), vec2f(1, -1));

          struct VertexOutput {
            @builtin(position) position : vec4f,
            @location(0) texCoord : vec2f,
          };

          @vertex
          fn vertexMain(@builtin(vertex_index) vertexIndex : u32) -> VertexOutput {
            var output : VertexOutput;
            output.texCoord = pos[vertexIndex] * vec2f(0.5, -0.5) + vec2f(0.5);
            output.position = vec4f(pos[vertexIndex], 0, 1);
            return output;
          }

          @group(0) @binding(0) var imgSampler : sampler;
          @group(0) @binding(1) var img : texture_2d<f32>;

          @fragment
          fn fragmentMain(@location(0) texCoord : vec2f) -> @location(0) vec4f {
            return textureSample(img, imgSampler, texCoord);
          }
        `,
      });
    }

    if (this.__generateMipmapsBindGroupLayout == null) {
      this.__generateMipmapsBindGroupLayout = gpuDevice.createBindGroupLayout({
        entries: [
          {
            binding: 0,
            visibility: GPUShaderStage.FRAGMENT,
            sampler: {
              type: 'filtering',
            },
          },
          {
            binding: 1,
            visibility: GPUShaderStage.FRAGMENT,
            texture: {
              viewDimension: '2d',
            },
          },
        ],
      });
      this.__generateMipmapsPipelineLayout = gpuDevice.createPipelineLayout({
        bindGroupLayouts: [this.__generateMipmapsBindGroupLayout],
      });
    }
    let pipeline = this.__generateMipmapsPipelines.get(texture.format);
    if (pipeline == null) {
      pipeline = gpuDevice.createRenderPipeline({
        layout: this.__generateMipmapsPipelineLayout!,
        vertex: {
          module: this.__generateMipmapsShaderModule,
          entryPoint: 'vertexMain',
        },
        fragment: {
          module: this.__generateMipmapsShaderModule,
          entryPoint: 'fragmentMain',
          targets: [
            {
              format: texture.format,
            },
          ],
        },
        primitive: {
          topology: 'triangle-strip',
          stripIndexFormat: 'uint32',
        },
      });
      this.__generateMipmapsPipelines.set(texture.format, pipeline);
    }

    if (this.__generateMipmapsSampler == null) {
      this.__generateMipmapsSampler = gpuDevice.createSampler({ minFilter: 'linear' });
    }

    this.__flushRenderPassWork();
    const isCubemap = texture.dimension === '2d' && texture.depthOrArrayLayers === 6;
    const layerCount = isCubemap ? 6 : 1;

    for (let layer = 0; layer < layerCount; ++layer) {
      const srcTextureViewsMap = this.__srcTextureViewsForGeneratingMipmaps.get(texture);
      if (srcTextureViewsMap == null || srcTextureViewsMap[layer] == null) {
        const srcView = texture.createView({
          dimension: '2d',
          baseMipLevel: 0,
          mipLevelCount: 1,
          baseArrayLayer: layer,
          arrayLayerCount: 1,
        });
        if (srcTextureViewsMap == null) {
          this.__srcTextureViewsForGeneratingMipmaps.set(texture, []);
        }
        this.__srcTextureViewsForGeneratingMipmaps.get(texture)![layer] = srcView;
      }
      let srcView = this.__srcTextureViewsForGeneratingMipmaps.get(texture)![layer];

      for (let i = 1; i < mipLevelCount; ++i) {
        const dstTextureViewsMap = this.__dstTextureViewsForGeneratingMipmaps.get(texture);
        if (dstTextureViewsMap == null || dstTextureViewsMap[layer] == null || dstTextureViewsMap[layer][i] == null) {
          const dstView = texture.createView({
            dimension: '2d',
            baseMipLevel: i,
            mipLevelCount: 1,
            baseArrayLayer: layer,
            arrayLayerCount: 1,
          });

          if (dstTextureViewsMap == null) {
            this.__dstTextureViewsForGeneratingMipmaps.set(texture, []);
          }
          if (this.__dstTextureViewsForGeneratingMipmaps.get(texture)![layer] == null) {
            this.__dstTextureViewsForGeneratingMipmaps.get(texture)![layer] = [];
          }
          this.__dstTextureViewsForGeneratingMipmaps.get(texture)![layer][i] = dstView;
        }
        const dstView = this.__dstTextureViewsForGeneratingMipmaps.get(texture)![layer][i];

        const passEncoder = this.__commandEncoder!.beginRenderPass({
          colorAttachments: [
            {
              view: dstView,
              loadOp: 'load',
              storeOp: 'store',
            },
          ],
        });

        const bindGroupsMap = this.__bindGroupsForGeneratingMipmaps.get(texture);
        if (bindGroupsMap == null || bindGroupsMap[layer] == null || bindGroupsMap[layer][i] == null) {
          const bindGroup = gpuDevice.createBindGroup({
            layout: this.__generateMipmapsBindGroupLayout!,
            entries: [
              {
                binding: 0,
                resource: this.__generateMipmapsSampler,
              },
              {
                binding: 1,
                resource: srcView,
              },
            ],
          });

          if (bindGroupsMap == null) {
            this.__bindGroupsForGeneratingMipmaps.set(texture, []);
          }
          if (this.__bindGroupsForGeneratingMipmaps.get(texture)![layer] == null) {
            this.__bindGroupsForGeneratingMipmaps.get(texture)![layer] = [];
          }
          this.__bindGroupsForGeneratingMipmaps.get(texture)![layer][i] = bindGroup;
        }
        const bindGroup = this.__bindGroupsForGeneratingMipmaps.get(texture)![layer][i];
        // Render
        passEncoder.setPipeline(pipeline);
        passEncoder.setBindGroup(0, bindGroup);
        passEncoder.draw(4);
        passEncoder.end();

        srcView = dstView;
      }
    }
  }

  /**
   * Drops the views and bind groups cached for a texture. Called when the texture is deleted.
   * @param texture - The deleted texture
   */
  forgetTexture(texture: GPUTexture): void {
    this.__srcTextureViewsForGeneratingMipmaps.delete(texture);
    this.__dstTextureViewsForGeneratingMipmaps.delete(texture);
    this.__bindGroupsForGeneratingMipmaps.delete(texture);
  }
}
