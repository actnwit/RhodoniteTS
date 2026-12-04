import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { WebGpuDeviceWrapper } from './WebGpuDeviceWrapper';
import { WebGpuTextureReadback } from './WebGpuTextureReadback';

const GPU_TEXTURE_USAGE = { COPY_SRC: 1, COPY_DST: 2, TEXTURE_BINDING: 4, STORAGE_BINDING: 8, RENDER_ATTACHMENT: 16 };
const GPU_BUFFER_USAGE = { MAP_READ: 1, MAP_WRITE: 2, COPY_SRC: 4, COPY_DST: 8, UNIFORM: 64 };
const GPU_MAP_MODE = { READ: 1, WRITE: 2 };

type Call = [string, ...any[]];

/**
 * A GPUDevice that records every call. Textures and buffers are plain objects with an `id`; a buffer created for
 * MAP_READ is filled with `i % 251` so that a readback can be checked.
 */
function createDevice({ failMapAsync = false } = {}) {
  const calls: Call[] = [];
  const buffers: any[] = [];
  let next = 0;
  const record = (...call: Call) => calls.push(call);
  const device = {
    createTexture: (desc: any) => {
      const texture = {
        id: `texture#${++next}`,
        desc,
        createView: (viewDesc?: any) => ({ view: texture.id, viewDesc }),
        destroy: () => record('destroy', texture.id),
      };
      record('createTexture', desc);
      return texture;
    },
    createBuffer: (desc: any) => {
      const range = new ArrayBuffer(desc.size);
      if (desc.usage & GPU_BUFFER_USAGE.MAP_READ) {
        const bytes = new Uint8Array(range);
        for (let i = 0; i < bytes.length; i++) {
          bytes[i] = i % 251;
        }
      }
      const buffer = {
        id: `buffer#${++next}`,
        desc,
        getMappedRange: () => range,
        mapAsync: async (mode: number) => {
          record('mapAsync', buffer.id, mode);
          if (failMapAsync) {
            throw new Error('mapAsync failed');
          }
        },
        unmap: () => record('unmap', buffer.id),
        destroy: () => record('destroy', buffer.id),
      };
      buffers.push(buffer);
      record('createBuffer', desc);
      return buffer;
    },
    createShaderModule: (desc: any) => {
      record('createShaderModule', desc.code);
      return { id: 'shaderModule' };
    },
    createRenderPipeline: (desc: any) => {
      record('createRenderPipeline', desc);
      return { id: 'pipeline', getBindGroupLayout: (index: number) => `layout:${index}` };
    },
    createBindGroup: (desc: any) => {
      record('createBindGroup', desc);
      return { id: 'bindGroup' };
    },
    createCommandEncoder: () => ({
      copyTextureToBuffer: (...args: any[]) => record('copyTextureToBuffer', ...args),
      beginRenderPass: (desc: any) => {
        record('beginRenderPass', desc);
        return {
          setPipeline: (pipeline: any) => record('setPipeline', pipeline.id),
          setBindGroup: (index: number, bindGroup: any) => record('setBindGroup', index, bindGroup.id),
          draw: (count: number) => record('draw', count),
          end: () => record('end'),
        };
      },
      finish: () => 'commandBuffer',
    }),
    queue: {
      writeBuffer: (...args: any[]) => record('writeBuffer', ...args),
      submit: (commandBuffers: unknown[]) => record('submit', commandBuffers),
    },
  };
  return { device, calls, buffers };
}

function setup(options: Parameters<typeof createDevice>[0] = {}) {
  const { device, calls, buffers } = createDevice(options);
  const resources = new Map<number, unknown>();
  const readback = new WebGpuTextureReadback({
    getDeviceWrapper: () => ({ gpuDevice: device }) as unknown as WebGpuDeviceWrapper,
    getResource: handle => resources.get(handle) as any,
  });
  const addTexture = (handle: number, format: string, usage: number) => {
    const texture = {
      id: `source#${handle}`,
      format,
      usage,
      createView: (viewDesc?: any) => ({ view: `source#${handle}`, viewDesc }),
    };
    resources.set(handle, texture);
    return texture;
  };
  return { readback, calls, buffers, addTexture };
}

const callsNamed = (calls: Call[], name: string) => calls.filter(call => call[0] === name);

/** The bytes of `rows` rows of `rowByteLength` bytes that a MAP_READ buffer of the fake device holds at `stride`. */
const expectedRows = (rowByteLength: number, rows: number, stride: number) =>
  Array.from({ length: rows }, (_, row) =>
    Array.from({ length: rowByteLength }, (_, i) => (row * stride + i) % 251)
  ).flat();

const RENDER_TARGET_USAGE =
  GPU_TEXTURE_USAGE.TEXTURE_BINDING |
  GPU_TEXTURE_USAGE.COPY_SRC |
  GPU_TEXTURE_USAGE.COPY_DST |
  GPU_TEXTURE_USAGE.RENDER_ATTACHMENT;

beforeEach(() => {
  vi.stubGlobal('GPUTextureUsage', GPU_TEXTURE_USAGE);
  vi.stubGlobal('GPUBufferUsage', GPU_BUFFER_USAGE);
  vi.stubGlobal('GPUMapMode', GPU_MAP_MODE);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('WebGpuTextureReadback.getTexturePixelData', () => {
  test.each(['rgba8unorm', 'rgba8unorm-srgb'])(
    'copies a %s render target at a 256-byte aligned bytesPerRow and removes the padding',
    async format => {
      const { readback, calls, buffers, addTexture } = setup();
      const texture = addTexture(3, format, RENDER_TARGET_USAGE);

      // 100 texels are 400 bytes per row, which WebGPU does not accept as bytesPerRow.
      const data = await readback.getTexturePixelData(3, 100, 3, 1, 0);

      const [buffer] = buffers;
      expect(buffer.desc).toEqual({ size: 512 * 3, usage: GPU_BUFFER_USAGE.COPY_DST | GPU_BUFFER_USAGE.MAP_READ });
      expect(callsNamed(calls, 'copyTextureToBuffer')).toEqual([
        [
          'copyTextureToBuffer',
          { texture },
          { buffer, bytesPerRow: 512 },
          { width: 100, height: 3, depthOrArrayLayers: 1 },
        ],
      ]);
      expect(callsNamed(calls, 'createRenderPipeline')).toEqual([]);
      expect(Array.from(data)).toEqual(expectedRows(400, 3, 512));
      expect(calls.filter(call => ['unmap', 'destroy'].includes(call[0]))).toEqual([
        ['unmap', buffer.id],
        ['destroy', buffer.id],
      ]);
    }
  );

  test.each([
    ['an rgba16float render target', 'rgba16float', RENDER_TARGET_USAGE],
    ['a bgra8unorm render target', 'bgra8unorm', RENDER_TARGET_USAGE],
    ['an rgba8unorm texture without COPY_SRC usage', 'rgba8unorm', GPU_TEXTURE_USAGE.TEXTURE_BINDING],
  ])('converts %s to rgba8unorm through a draw', async (_name, format, usage) => {
    const { readback, calls, addTexture } = setup();
    addTexture(3, format, usage);

    const data = await readback.getTexturePixelData(3, 5, 2, 1, 0);

    expect(callsNamed(calls, 'createRenderPipeline')).toHaveLength(1);
    expect(callsNamed(calls, 'writeBuffer')[0][3]).toEqual(new Int32Array([0, 0]));
    expect(callsNamed(calls, 'copyTextureToBuffer')[0][1].texture.id).toBe('texture#2');
    expect(Array.from(data)).toEqual(expectedRows(20, 2, 256));
  });

  test('returns an empty array for a missing texture or an empty region', async () => {
    const { readback, calls, addTexture } = setup();
    addTexture(3, 'rgba8unorm', RENDER_TARGET_USAGE);

    expect(await readback.getTexturePixelData(9, 4, 4, 1, 0)).toEqual(new Uint8Array(0));
    expect(await readback.getTexturePixelData(3, 0, 4, 1, 0)).toEqual(new Uint8Array(0));
    expect(calls).toEqual([]);
  });

  test('destroys the readback buffer when mapping fails', async () => {
    const { readback, calls, buffers, addTexture } = setup({ failMapAsync: true });
    addTexture(3, 'rgba8unorm', RENDER_TARGET_USAGE);

    await expect(readback.getTexturePixelData(3, 4, 4, 1, 0)).rejects.toThrow('mapAsync failed');

    expect(callsNamed(calls, 'destroy')).toEqual([['destroy', buffers[0].id]]);
  });
});

describe('WebGpuTextureReadback.getPixelDataFromTextureAsync', () => {
  test('draws the region at (x, y) into an rgba8unorm texture and returns its rows without the row padding', async () => {
    const { readback, calls, buffers, addTexture } = setup();
    addTexture(5, 'rgba16float', GPU_TEXTURE_USAGE.TEXTURE_BINDING);

    const data = await readback.getPixelDataFromTextureAsync(5, 7, 2, 70, 3);

    const [originBuffer, readbackBuffer] = buffers;
    expect(originBuffer.desc).toEqual({ size: 8, usage: GPU_BUFFER_USAGE.UNIFORM | GPU_BUFFER_USAGE.COPY_DST });
    expect(callsNamed(calls, 'writeBuffer')).toEqual([['writeBuffer', originBuffer, 0, new Int32Array([7, 2])]]);

    const shaderCode = callsNamed(calls, 'createShaderModule')[0][1] as string;
    expect(shaderCode).toContain('textureLoad(inputTexture, texel, 0)');
    const pipeline = callsNamed(calls, 'createRenderPipeline')[0][1];
    expect(pipeline.layout).toBe('auto');
    expect(pipeline.fragment.targets).toEqual([{ format: 'rgba8unorm' }]);
    expect(pipeline.primitive.topology).toBe('triangle-strip');
    expect(callsNamed(calls, 'createTexture')).toEqual([
      [
        'createTexture',
        {
          size: [70, 3],
          format: 'rgba8unorm',
          usage: GPU_TEXTURE_USAGE.RENDER_ATTACHMENT | GPU_TEXTURE_USAGE.COPY_SRC,
        },
      ],
    ]);
    expect(callsNamed(calls, 'createBindGroup')[0][1]).toEqual({
      layout: 'layout:0',
      entries: [
        {
          binding: 0,
          resource: { view: 'source#5', viewDesc: { dimension: '2d', baseMipLevel: 0, mipLevelCount: 1 } },
        },
        { binding: 1, resource: { buffer: originBuffer } },
      ],
    });
    expect(calls.filter(call => ['setPipeline', 'setBindGroup', 'draw', 'end'].includes(call[0]))).toEqual([
      ['setPipeline', 'pipeline'],
      ['setBindGroup', 0, 'bindGroup'],
      ['draw', 4],
      ['end'],
    ]);
    // 70 texels are 280 bytes per row, copied at 512.
    expect(readbackBuffer.desc.size).toBe(512 * 3);
    expect(callsNamed(calls, 'copyTextureToBuffer')[0].slice(2)).toEqual([
      { buffer: readbackBuffer, bytesPerRow: 512 },
      { width: 70, height: 3, depthOrArrayLayers: 1 },
    ]);
    expect(callsNamed(calls, 'submit')).toHaveLength(1);
    expect(Array.from(data)).toEqual(expectedRows(280, 3, 512));
    expect(callsNamed(calls, 'destroy').map(call => call[1])).toEqual([
      readbackBuffer.id,
      'texture#2',
      originBuffer.id,
    ]);
  });

  test.each(['depth24plus', 'depth32float', 'stencil8', 'rgba8uint', 'r32sint'])(
    'rejects a %s texture without creating anything',
    async format => {
      const { readback, calls, addTexture } = setup();
      addTexture(5, format, GPU_TEXTURE_USAGE.TEXTURE_BINDING);

      await expect(readback.getPixelDataFromTextureAsync(5, 0, 0, 4, 4)).rejects.toThrow(
        `cannot read back a texture of the ${format} format`
      );
      expect(calls).toEqual([]);
    }
  );

  test('returns an empty array for a missing texture', async () => {
    const { readback, calls } = setup();

    expect(await readback.getPixelDataFromTextureAsync(9, 0, 0, 4, 4)).toEqual(new Uint8Array(0));
    expect(calls).toEqual([]);
  });

  test('destroys every temporary object when mapping fails', async () => {
    const { readback, calls, buffers, addTexture } = setup({ failMapAsync: true });
    addTexture(5, 'rgba8unorm', GPU_TEXTURE_USAGE.TEXTURE_BINDING);

    await expect(readback.getPixelDataFromTextureAsync(5, 0, 0, 4, 4)).rejects.toThrow('mapAsync failed');

    const [originBuffer, readbackBuffer] = buffers;
    expect(callsNamed(calls, 'destroy').map(call => call[1])).toEqual([
      readbackBuffer.id,
      'texture#2',
      originBuffer.id,
    ]);
  });
});
