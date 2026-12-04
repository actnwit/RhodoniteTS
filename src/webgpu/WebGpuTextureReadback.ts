import type { WebGPUResourceHandle } from '../types/CommonTypes';
import type { WebGpuDeviceWrapper } from './WebGpuDeviceWrapper';
import type { WebGpuResource } from './WebGpuResourceRepository';

/**
 * What `WebGpuTextureReadback` needs from the resource repository that owns it.
 */
export interface WebGpuTextureReadbackResources {
  /** The device wrapper, which is set when the repository is given a device. */
  getDeviceWrapper(): WebGpuDeviceWrapper | undefined;
  /** Returns the WebGPU object of a resource handle. */
  getResource(handle: WebGPUResourceHandle): WebGpuResource | undefined;
}

/**
 * Reads the pixels of 2D textures of the WebGPU backend back to the CPU.
 *
 * Owned by `WebGpuResourceRepository`, which exposes these operations through its public methods.
 */
export class WebGpuTextureReadback {
  private __resources: WebGpuTextureReadbackResources;

  constructor(resources: WebGpuTextureReadbackResources) {
    this.__resources = resources;
  }

  private get __webGpuDeviceWrapper(): WebGpuDeviceWrapper | undefined {
    return this.__resources.getDeviceWrapper();
  }

  private __getResource(handle: WebGPUResourceHandle): WebGpuResource | undefined {
    return this.__resources.getResource(handle);
  }

  /**
   * Reads pixel data from a texture and returns it as a Uint8Array.
   * This method is useful for debugging or post-processing texture data.
   *
   * @param textureHandle - Handle to the texture resource
   * @param width - Width of the texture region to read
   * @param height - Height of the texture region to read
   * @param frameBufferUid - Handle to the framebuffer (if applicable)
   * @param colorAttachmentIndex - Index of the color attachment to read from
   * @returns Promise that resolves to the pixel data as Uint8Array
   */
  async getTexturePixelData(
    textureHandle: WebGPUResourceHandle,
    width: number,
    height: number,
    _frameBufferUid: WebGPUResourceHandle,
    _colorAttachmentIndex: number
  ): Promise<Uint8Array> {
    const gpuTexture = this.__getResource(textureHandle) as GPUTexture;
    const textureData = new Uint8Array(width * height * 4);
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const commandEncoder = gpuDevice.createCommandEncoder();
    const buffer = gpuDevice.createBuffer({
      size: width * height * 4,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    commandEncoder.copyTextureToBuffer(
      { texture: gpuTexture },
      { buffer, bytesPerRow: width * 4 },
      { width, height, depthOrArrayLayers: 1 }
    );
    gpuDevice.queue.submit([commandEncoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const arrayBuffer = buffer.getMappedRange();
    textureData.set(new Uint8Array(arrayBuffer));
    buffer.unmap();
    return textureData;
  }

  /**
   * Reads pixel data directly from a 2D texture asynchronously.
   * This method uses a render-based approach to avoid requiring COPY_SRC usage on the source texture.
   * It renders the texture to a temporary render target with COPY_SRC, then reads from that.
   *
   * @param textureHandle - Handle to the texture to read from
   * @param x - X offset to start reading from (currently ignored, reads from 0)
   * @param y - Y offset to start reading from (currently ignored, reads from 0)
   * @param width - Width of the region to read
   * @param height - Height of the region to read
   * @returns Promise resolving to the pixel data as a Uint8Array in RGBA format
   */
  async getPixelDataFromTextureAsync(
    textureHandle: WebGPUResourceHandle,
    _x: number,
    _y: number,
    width: number,
    height: number
  ): Promise<Uint8Array> {
    const gpuTexture = this.__getResource(textureHandle) as GPUTexture;
    if (!gpuTexture) {
      return new Uint8Array(0);
    }

    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;

    // Create shader module for sampling 2D texture
    const shaderModule = gpuDevice.createShaderModule({
      code: /* wgsl */ `
        struct VertexOutput {
          @builtin(position) position: vec4f,
          @location(0) texCoord: vec2f,
        };

        @vertex
        fn vertexMain(@builtin(vertex_index) vertexIndex: u32) -> VertexOutput {
          var pos = array<vec2f, 4>(
            vec2f(-1.0, -1.0),
            vec2f( 1.0, -1.0),
            vec2f(-1.0,  1.0),
            vec2f( 1.0,  1.0)
          );

          var output: VertexOutput;
          output.position = vec4f(pos[vertexIndex], 0.0, 1.0);
          // Flip Y for correct orientation
          output.texCoord = vec2f(pos[vertexIndex].x * 0.5 + 0.5, 0.5 - pos[vertexIndex].y * 0.5);
          return output;
        }

        @group(0) @binding(0) var inputTexture: texture_2d<f32>;
        @group(0) @binding(1) var inputSampler: sampler;

        @fragment
        fn fragmentMain(input: VertexOutput) -> @location(0) vec4f {
          return textureSample(inputTexture, inputSampler, input.texCoord);
        }
      `,
    });

    // Create render pipeline
    const pipeline = gpuDevice.createRenderPipeline({
      layout: 'auto',
      vertex: {
        module: shaderModule,
        entryPoint: 'vertexMain',
      },
      fragment: {
        module: shaderModule,
        entryPoint: 'fragmentMain',
        targets: [{ format: 'rgba8unorm' }],
      },
      primitive: {
        topology: 'triangle-strip',
      },
    });

    // Create render target texture with CopySrc usage
    const renderTexture = gpuDevice.createTexture({
      size: [width, height],
      format: 'rgba8unorm',
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
    });

    // Create sampler
    const sampler = gpuDevice.createSampler({
      magFilter: 'linear',
      minFilter: 'linear',
    });

    // Create texture view for the input texture
    const textureView = gpuTexture.createView();

    // Create bind group
    const bindGroup = gpuDevice.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: textureView },
        { binding: 1, resource: sampler },
      ],
    });

    // Render
    const commandEncoder = gpuDevice.createCommandEncoder();
    const renderPass = commandEncoder.beginRenderPass({
      colorAttachments: [
        {
          view: renderTexture.createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
    });

    renderPass.setPipeline(pipeline);
    renderPass.setBindGroup(0, bindGroup);
    renderPass.draw(4);
    renderPass.end();

    // Copy render texture to buffer
    const bytesPerRow = Math.ceil((width * 4) / 256) * 256;
    const buffer = gpuDevice.createBuffer({
      size: bytesPerRow * height,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });

    commandEncoder.copyTextureToBuffer({ texture: renderTexture }, { buffer, bytesPerRow }, { width, height });

    gpuDevice.queue.submit([commandEncoder.finish()]);

    // Read back data
    await buffer.mapAsync(GPUMapMode.READ);
    const arrayBuffer = buffer.getMappedRange();

    const textureData = new Uint8Array(width * height * 4);
    const srcArray = new Uint8Array(arrayBuffer);
    for (let y = 0; y < height; y++) {
      const srcOffset = y * bytesPerRow;
      const dstOffset = y * width * 4;
      textureData.set(srcArray.slice(srcOffset, srcOffset + width * 4), dstOffset);
    }

    buffer.unmap();

    // Cleanup
    buffer.destroy();
    renderTexture.destroy();

    return textureData;
  }
}
