import type { WebGPUResourceHandle } from '../types/CommonTypes';
import { alignBytesPerRow, removeRowPadding } from './removeRowPadding';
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
  /** Whether the texture was created as a render target, which the engine renders into with row 0 at the top. */
  isRenderTarget(texture: GPUTexture): boolean;
}

/** Bytes per texel of the rgba8unorm data that every readback returns. */
const RGBA8_BYTES_PER_TEXEL = 4;

/** How `copyRgba8TextureToCpu` reads the rows. */
export interface RowReadOptions {
  /** The first texel row to read (row 0 is the first row of the texture). */
  originY?: number;
  /** Return the last row read first. */
  bottomRowFirst?: boolean;
}

/**
 * Copies `height` rows of an rgba8unorm (or rgba8unorm-srgb) texture, starting at row `originY`, into a mapped
 * buffer and returns them tightly packed.
 *
 * The rows are copied at the 256-byte aligned `bytesPerRow` WebGPU requires, and the padding is removed afterwards.
 * The texture needs COPY_SRC usage. The commands recorded in `commandEncoder` are submitted with the copy.
 *
 * @param gpuDevice - The device
 * @param commandEncoder - The encoder to record the copy into; it is finished and submitted here
 * @param texture - The texture to read
 * @param width - Width of the region to read
 * @param height - Height of the region to read
 * @param options - The first row to read and the order of the returned rows
 * @returns The texels, `width * 4` bytes per row
 */
export async function copyRgba8TextureToCpu(
  gpuDevice: GPUDevice,
  commandEncoder: GPUCommandEncoder,
  texture: GPUTexture,
  width: number,
  height: number,
  { originY = 0, bottomRowFirst = false }: RowReadOptions = {}
): Promise<Uint8Array> {
  const rowByteLength = width * RGBA8_BYTES_PER_TEXEL;
  const bytesPerRow = alignBytesPerRow(rowByteLength);
  const buffer = gpuDevice.createBuffer({
    size: bytesPerRow * height,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  commandEncoder.copyTextureToBuffer(
    { texture, origin: { x: 0, y: originY } },
    { buffer, bytesPerRow },
    { width, height, depthOrArrayLayers: 1 }
  );
  gpuDevice.queue.submit([commandEncoder.finish()]);

  try {
    await buffer.mapAsync(GPUMapMode.READ);
    const data = removeRowPadding(
      new Uint8Array(buffer.getMappedRange()),
      rowByteLength,
      height,
      bytesPerRow,
      bottomRowFirst
    );
    buffer.unmap();
    return data;
  } finally {
    buffer.destroy();
  }
}

/**
 * Draws a full-screen triangle strip into a temporary rgba8unorm texture and reads the texture back.
 *
 * `shaderCode` must have the entry points `vertexMain` (drawn with 4 vertices as a triangle strip) and
 * `fragmentMain` (one rgba8unorm target), and its bind group 0 gets `bindGroupEntries`. Reading a texture through a
 * draw works for textures without COPY_SRC usage, and converts any color format into rgba8unorm.
 *
 * @param gpuDevice - The device
 * @param shaderCode - WGSL of the vertex and fragment shader
 * @param width - Width of the image to draw and read
 * @param height - Height of the image to draw and read
 * @param bindGroupEntries - The entries of bind group 0
 * @param bottomRowFirst - Return the last row of the drawn image (the bottom of the framebuffer) first
 * @returns The drawn texels, `width * 4` bytes per row
 */
export async function drawRgba8AndReadBack(
  gpuDevice: GPUDevice,
  shaderCode: string,
  width: number,
  height: number,
  bindGroupEntries: GPUBindGroupEntry[],
  bottomRowFirst = false
): Promise<Uint8Array> {
  const shaderModule = gpuDevice.createShaderModule({ code: shaderCode });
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

  const renderTexture = gpuDevice.createTexture({
    size: [width, height],
    format: 'rgba8unorm',
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });

  try {
    const bindGroup = gpuDevice.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: bindGroupEntries,
    });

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

    return await copyRgba8TextureToCpu(gpuDevice, commandEncoder, renderTexture, width, height, { bottomRowFirst });
  } finally {
    renderTexture.destroy();
  }
}

/** Whether a texture of this format can be bound as `texture_2d<f32>`. */
function isFloatSampleable(format: GPUTextureFormat): boolean {
  return !(
    format.startsWith('depth') ||
    format.startsWith('stencil') ||
    format.includes('uint') ||
    format.includes('sint')
  );
}

/**
 * Copies a region of a 2D texture into an rgba8unorm image, texel by texel. Texels outside the texture are zero.
 */
const COPY_REGION_SHADER = /* wgsl */ `
  @group(0) @binding(0) var inputTexture: texture_2d<f32>;
  @group(0) @binding(1) var<uniform> origin: vec2i;

  @vertex
  fn vertexMain(@builtin(vertex_index) vertexIndex: u32) -> @builtin(position) vec4f {
    var pos = array<vec2f, 4>(
      vec2f(-1.0, -1.0),
      vec2f( 1.0, -1.0),
      vec2f(-1.0,  1.0),
      vec2f( 1.0,  1.0)
    );
    return vec4f(pos[vertexIndex], 0.0, 1.0);
  }

  @fragment
  fn fragmentMain(@builtin(position) position: vec4f) -> @location(0) vec4f {
    // Row 0 of the output (the top of the framebuffer) is row origin.y of the texture.
    let texel = vec2i(floor(position.xy)) + origin;
    let size = vec2i(textureDimensions(inputTexture));
    if (any(texel < vec2i(0)) || any(texel >= size)) {
      return vec4f(0.0);
    }
    return textureLoad(inputTexture, texel, 0);
  }
`;

/**
 * Reads the pixels of 2D textures of the WebGPU backend back to the CPU.
 *
 * The rows come back in the order of the WebGL backend. The engine renders into a WebGPU render target with row 0 at
 * the top of the image, and into a WebGL one with row 0 at the bottom (readPixels returns the bottom row first). So
 * a render target is read bottom row first, and `y` counts from its bottom row. Other textures are read from texel
 * row 0 (the first row of the uploaded image or data), as on WebGL.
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
   * Converts a region given in the row order of the WebGL backend into texel rows of the texture.
   *
   * @param texture - The texture to read
   * @param y - Y offset of the region: from the bottom row of a render target, from texel row 0 otherwise
   * @param height - Height of the region
   * @returns The first texel row to read and whether the rows must be returned in reverse order
   */
  private __rowsToRead(texture: GPUTexture, y: number, height: number): Required<RowReadOptions> {
    if (this.__resources.isRenderTarget(texture)) {
      return { originY: texture.height - y - height, bottomRowFirst: true };
    }
    return { originY: y, bottomRowFirst: false };
  }

  /**
   * Reads the pixels of a texture (typically a render target) as RGBA8.
   *
   * rgba8unorm and rgba8unorm-srgb textures with COPY_SRC usage are copied as they are stored. Other color formats
   * are converted to rgba8unorm through a draw, so floating-point values are clamped to [0, 1]. Reads the region at
   * (0, 0) in the row order of the WebGL backend (see the class description).
   *
   * @param textureHandle - Handle to the texture resource
   * @param width - Width of the texture region to read
   * @param height - Height of the texture region to read
   * @param _frameBufferUid - Not used by WebGPU
   * @param _colorAttachmentIndex - Not used by WebGPU
   * @returns Promise that resolves to the pixel data, `width * 4` bytes per row, starting from the bottom row for a
   * render target
   */
  async getTexturePixelData(
    textureHandle: WebGPUResourceHandle,
    width: number,
    height: number,
    _frameBufferUid: WebGPUResourceHandle,
    _colorAttachmentIndex: number
  ): Promise<Uint8Array> {
    const gpuTexture = this.__getResource(textureHandle) as GPUTexture | undefined;
    if (!gpuTexture || width <= 0 || height <= 0) {
      return new Uint8Array(0);
    }
    const isRgba8 = gpuTexture.format === 'rgba8unorm' || gpuTexture.format === 'rgba8unorm-srgb';
    const rows = this.__rowsToRead(gpuTexture, 0, height);
    if (!isRgba8 || (gpuTexture.usage & GPUTextureUsage.COPY_SRC) === 0 || rows.originY < 0) {
      return this.getPixelDataFromTextureAsync(textureHandle, 0, 0, width, height);
    }
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    return copyRgba8TextureToCpu(gpuDevice, gpuDevice.createCommandEncoder(), gpuTexture, width, height, rows);
  }

  /**
   * Reads a region of mip level 0 of a 2D texture as RGBA8.
   *
   * The texels are copied through a draw into a temporary rgba8unorm texture, so the source texture does not need
   * COPY_SRC usage and any color format can be read; floating-point values are clamped to [0, 1]. Texels outside the
   * texture are returned as zero. The rows come in the order of the WebGL backend (see the class description).
   *
   * @param textureHandle - Handle to the texture to read from
   * @param x - X offset of the region, in texels from the left
   * @param y - Y offset of the region, in texels from the bottom row of a render target, or from texel row 0 of
   * another texture
   * @param width - Width of the region to read
   * @param height - Height of the region to read
   * @returns Promise resolving to the pixel data, `width * 4` bytes per row, starting from the bottom row for a
   * render target
   */
  async getPixelDataFromTextureAsync(
    textureHandle: WebGPUResourceHandle,
    x: number,
    y: number,
    width: number,
    height: number
  ): Promise<Uint8Array> {
    const gpuTexture = this.__getResource(textureHandle) as GPUTexture | undefined;
    if (!gpuTexture || width <= 0 || height <= 0) {
      return new Uint8Array(0);
    }
    if (!isFloatSampleable(gpuTexture.format)) {
      throw new Error(`WebGpuTextureReadback: cannot read back a texture of the ${gpuTexture.format} format.`);
    }

    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const originBuffer = gpuDevice.createBuffer({
      size: 8,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const { originY, bottomRowFirst } = this.__rowsToRead(gpuTexture, y, height);
    gpuDevice.queue.writeBuffer(originBuffer, 0, new Int32Array([x, originY]));
    try {
      return await drawRgba8AndReadBack(
        gpuDevice,
        COPY_REGION_SHADER,
        width,
        height,
        [
          { binding: 0, resource: gpuTexture.createView({ dimension: '2d', baseMipLevel: 0, mipLevelCount: 1 }) },
          { binding: 1, resource: { buffer: originBuffer } },
        ],
        bottomRowFirst
      );
    } finally {
      originBuffer.destroy();
    }
  }
}
