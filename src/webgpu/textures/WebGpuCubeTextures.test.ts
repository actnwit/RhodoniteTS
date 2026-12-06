import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { HdriFormat } from '../../foundation/definitions/HdriFormat';
import { TextureParameter } from '../../foundation/definitions/TextureParameter';
import type { DirectTextureData } from '../../foundation/renderer/CGAPIResourceRepository';
import type { Engine } from '../../foundation/system/Engine';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import { WebGpuCubeTextures } from './WebGpuCubeTextures';

const mocks = vi.hoisted(() => ({
  createHdrImage: undefined as undefined | (() => unknown),
  pngs: new Map<string, { width: number; height: number; data: Uint8Array }>(),
}));

vi.mock('../../../vendor/hdrpng.js', () => ({
  default: function HDRImage() {
    return mocks.createHdrImage!();
  },
}));

vi.mock('../../foundation/misc/PngDecoder', async importOriginal => ({
  ...(await importOriginal<typeof import('../../foundation/misc/PngDecoder')>()),
  // The fake fetch returns the URL as the body, so the decoded PNG is looked up by URL.
  decodePngToRgba8: async (bytes: Uint8Array) => mocks.pngs.get(new TextDecoder().decode(bytes))!,
}));

const GPU_TEXTURE_USAGE = { COPY_SRC: 1, COPY_DST: 2, TEXTURE_BINDING: 4, STORAGE_BINDING: 8, RENDER_ATTACHMENT: 16 };
const GPU_BUFFER_USAGE = { MAP_READ: 1, MAP_WRITE: 2, COPY_SRC: 4, COPY_DST: 8, UNIFORM: 64 };
const GPU_MAP_MODE = { READ: 1, WRITE: 2 };

type Call = [string, ...any[]];

class FakeImageBitmap {
  side?: string;
  constructor(
    public width: number,
    public height: number,
    public name: string
  ) {}
}

/**
 * A GPUDevice that records every call. Textures and buffers are plain objects with an `id`; a buffer created for
 * MAP_READ is filled with `i % 251` so that a readback can be checked.
 */
function createDevice({ float32Filterable = true } = {}) {
  const calls: Call[] = [];
  const buffers: any[] = [];
  let next = 0;
  const record = (...call: Call) => calls.push(call);
  const device = {
    features: new Set(float32Filterable ? ['float32-filterable'] : []),
    createTexture: (desc: any) => {
      const texture = {
        id: `texture#${++next}`,
        desc,
        format: desc.format,
        createView: (viewDesc?: any) => {
          record('createView', texture.id, viewDesc);
          return { view: texture.id };
        },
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
        range,
        getMappedRange: () => range,
        mapAsync: async (mode: number) => record('mapAsync', buffer.id, mode),
        unmap: () => record('unmap', buffer.id),
        destroy: () => record('destroy', buffer.id),
      };
      buffers.push(buffer);
      record('createBuffer', desc);
      return buffer;
    },
    createShaderModule: (desc: any) => {
      record('createShaderModule');
      return { id: 'shaderModule', desc };
    },
    createRenderPipeline: (desc: any) => {
      record('createRenderPipeline', desc);
      return { id: 'pipeline', getBindGroupLayout: (index: number) => `layout:${index}` };
    },
    createSampler: (desc: any) => {
      record('createSampler', desc);
      return { id: 'sampler' };
    },
    createBindGroup: (desc: any) => {
      record('createBindGroup', desc);
      return { id: 'bindGroup' };
    },
    createCommandEncoder: () => ({
      copyBufferToTexture: (...args: any[]) => record('copyBufferToTexture', ...args),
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
      writeTexture: (...args: any[]) => record('writeTexture', ...args),
      copyExternalImageToTexture: (...args: any[]) => record('copyExternalImageToTexture', ...args),
      writeBuffer: (...args: any[]) => record('writeBuffer', ...args),
      submit: (commandBuffers: unknown[]) => record('submit', commandBuffers),
    },
  };
  return { device, calls, buffers };
}

function setup(options: Parameters<typeof createDevice>[0] = {}) {
  const { device, calls, buffers } = createDevice(options);
  const registered: any[] = [];
  const resources = new Map<number, unknown>();
  const cubeTextures = new WebGpuCubeTextures({
    getDeviceWrapper: () => ({ gpuDevice: device }) as unknown as WebGpuDeviceWrapper,
    registerResource: obj => {
      registered.push(obj);
      return 40 + registered.length;
    },
    getResource: handle => resources.get(handle) as any,
  });
  const engine = { cgApiResourceRepository: { createTextureSampler: () => 99 } } as unknown as Engine;
  return { cubeTextures, device, calls, buffers, registered, resources, engine };
}

const FACES = ['posX', 'negX', 'posY', 'negY', 'posZ', 'negZ'] as const;

function level(make: (face: string) => unknown) {
  return Object.fromEntries(FACES.map(face => [face, make(face)])) as Record<(typeof FACES)[number], DirectTextureData>;
}

function hdrCanvas(width: number, height: number, dataFloat: number[]) {
  const canvas = document.createElement('canvas') as any;
  Object.defineProperty(canvas, 'width', { value: width });
  Object.defineProperty(canvas, 'height', { value: height });
  canvas.hdriFormat = HdriFormat.HDR_LINEAR;
  canvas.dataFloat = new Float32Array(dataFloat);
  return canvas;
}

const callsNamed = (calls: Call[], name: string) => calls.filter(call => call[0] === name);

beforeEach(() => {
  vi.stubGlobal('GPUTextureUsage', GPU_TEXTURE_USAGE);
  vi.stubGlobal('GPUBufferUsage', GPU_BUFFER_USAGE);
  vi.stubGlobal('GPUMapMode', GPU_MAP_MODE);
  vi.stubGlobal('ImageBitmap', FakeImageBitmap);
});

afterEach(() => {
  vi.unstubAllGlobals();
  mocks.createHdrImage = undefined;
  mocks.pngs.clear();
});

describe('WebGpuCubeTextures.createCubeTexture', () => {
  test('copies the six faces of every level to their layers and creates a repeating sampler', () => {
    const { cubeTextures, calls, registered, engine } = setup();
    const images = [
      level(face => new FakeImageBitmap(4, 4, `${face}0`)),
      level(face => new FakeImageBitmap(2, 2, `${face}1`)),
    ];

    const [handle, sampler] = cubeTextures.createCubeTexture(engine, 2, images, 4, 4);

    expect(callsNamed(calls, 'createTexture')).toEqual([
      [
        'createTexture',
        { dimension: '2d', size: [4, 4, 6], format: 'rgba8unorm', mipLevelCount: 2, usage: 4 | 2 | 16 },
      ],
    ]);
    const copies = callsNamed(calls, 'copyExternalImageToTexture').map(([, source, destination, size]) => [
      source.source.name,
      destination.origin,
      destination.mipLevel,
      size,
    ]);
    expect(copies).toEqual([
      ...FACES.map((face, layer) => [`${face}0`, [0, 0, layer], 0, [4, 4, 1]]),
      ...FACES.map((face, layer) => [`${face}1`, [0, 0, layer], 1, [2, 2, 1]]),
    ]);
    expect(callsNamed(calls, 'copyExternalImageToTexture').every(call => call[2].texture === registered[0])).toBe(true);
    expect(handle).toBe(41);
    expect(registered.map(texture => texture.id)).toEqual(['texture#1']);
    expect(sampler.minFilter).toBe(TextureParameter.LinearMipmapLinear);
    expect(sampler.magFilter).toBe(TextureParameter.Linear);
    expect(sampler.wrapS).toBe(TextureParameter.Repeat);
    expect(sampler.wrapT).toBe(TextureParameter.Repeat);
    expect(sampler.created).toBe(true);
  });

  test('uses a linear min filter when there is a single level', () => {
    const { cubeTextures, engine } = setup();

    const [, sampler] = cubeTextures.createCubeTexture(
      engine,
      1,
      [level(face => new FakeImageBitmap(1, 1, face))],
      1,
      1
    );

    expect(sampler.minFilter).toBe(TextureParameter.Linear);
  });

  test('uploads linear HDR canvases as rgba32float rows padded to 256 bytes', () => {
    const { cubeTextures, calls, buffers, engine } = setup({ float32Filterable: true });
    // 2x3 texels: (1, 2, 3), (4, 5, 6) / (7, 8, 9), (10, 11, 12) / 0, 0
    const data = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 0, 0, 0, 0, 0, 0];
    const images = [level(() => hdrCanvas(2, 3, data))];

    cubeTextures.createCubeTexture(engine, 1, images, 2, 3);

    expect(callsNamed(calls, 'createTexture')[0][1].format).toBe('rgba32float');
    expect(callsNamed(calls, 'copyExternalImageToTexture')).toEqual([]);
    expect(buffers).toHaveLength(6);
    expect(buffers[0].desc).toEqual({ size: 768, usage: 4, mappedAtCreation: true });
    const floats = new Float32Array(buffers[0].range);
    expect(Array.from(floats.subarray(0, 8))).toEqual([1, 2, 3, 1, 4, 5, 6, 1]);
    expect(Array.from(floats.subarray(64, 72))).toEqual([7, 8, 9, 1, 10, 11, 12, 1]);
    const copies = callsNamed(calls, 'copyBufferToTexture');
    expect(
      copies.map(([, source, destination, size]) => [source, destination.origin, destination.mipLevel, size])
    ).toEqual(
      buffers.map((buffer, layer) => [{ buffer, bytesPerRow: 256, rowsPerImage: 3 }, [0, 0, layer], 0, [2, 3, 1]])
    );
    expect(callsNamed(calls, 'unmap')).toHaveLength(6);
    expect(callsNamed(calls, 'submit')).toHaveLength(6);
  });

  test('falls back to rgba16float when 32-bit float textures cannot be filtered', () => {
    const { cubeTextures, calls, buffers, engine } = setup({ float32Filterable: false });
    const images = [level(() => hdrCanvas(1, 1, [1, 0.5, 2]))];

    cubeTextures.createCubeTexture(engine, 1, images, 1, 1);

    expect(callsNamed(calls, 'createTexture')[0][1].format).toBe('rgba16float');
    expect(buffers[0].desc.size).toBe(256);
    expect(Array.from(new Uint16Array(buffers[0].range).subarray(0, 4))).toEqual([0x3c00, 0x3800, 0x4000, 0x3c00]);
    expect(callsNamed(calls, 'copyBufferToTexture')[0][1].bytesPerRow).toBe(256);
  });
});

describe('WebGpuCubeTextures.createCubeTextureFromFiles', () => {
  const loaded: string[] = [];
  let failuresLeft = 0;
  let created = 0;

  function finishLoading(image: any, uri: string) {
    loaded.push(uri);
    // Load the faces in reverse order of creation, so that the side mapping is exercised.
    setTimeout(
      () => {
        if (failuresLeft > 0) {
          failuresLeft--;
          image.onerror();
        } else {
          image.onload();
        }
      },
      6 - (created++ % 6)
    );
  }

  function FakeImage() {
    let width = 4;
    const image: any = {
      decode: vi.fn(async () => {}),
      get width() {
        return width;
      },
      get height() {
        return width;
      },
      set src(uri: string) {
        width = uri.includes('_1') ? 2 : 4;
        finishLoading(image, uri);
      },
    };
    return image;
  }

  beforeEach(() => {
    loaded.length = 0;
    failuresLeft = 0;
    created = 0;
    vi.stubGlobal('Image', FakeImage);
    vi.stubGlobal('createImageBitmap', async (image: any) => {
      expect(image.decode).toHaveBeenCalled();
      return new FakeImageBitmap(image.width, image.height, image.uri);
    });
  });

  test('loads every face of every level, decodes it and uploads it to the layer of its side', async () => {
    const { cubeTextures, calls, engine } = setup();

    const [handle, sampler, width, height] = await cubeTextures.createCubeTextureFromFiles(
      engine,
      'env/cube',
      2,
      false,
      HdriFormat.LDR_SRGB
    );

    expect(loaded).toEqual(
      [0, 1].flatMap(i => ['right', 'left', 'top', 'bottom', 'front', 'back'].map(face => `env/cube_${face}_${i}.jpg`))
    );
    expect([handle, width, height]).toEqual([41, 4, 4]);
    expect(sampler.minFilter).toBe(TextureParameter.LinearMipmapLinear);
    expect(callsNamed(calls, 'createTexture')[0][1]).toMatchObject({ size: [4, 4, 6], mipLevelCount: 2 });
    const copies = callsNamed(calls, 'copyExternalImageToTexture').map(([, source, destination, size]) => [
      source.source.name,
      destination.origin[2],
      destination.mipLevel,
      size,
    ]);
    expect(copies).toEqual(
      [0, 1].flatMap(i =>
        ['right', 'left', 'top', 'bottom', 'front', 'back'].map((face, layer) => [
          `env/cube_${face}_${i}.jpg`,
          layer,
          i,
          i === 0 ? [4, 4, 1] : [2, 2, 1],
        ])
      )
    );
  });

  test('uses the pos/neg face names and the RGBE PNG extension', async () => {
    const { cubeTextures, engine } = setup();

    await cubeTextures.createCubeTextureFromFiles(engine, 'env/cube', 1, true, HdriFormat.RGBE_PNG);

    expect(loaded).toEqual(['posx', 'negx', 'posy', 'negy', 'posz', 'negz'].map(face => `env/cube_${face}_0.RGBE.PNG`));
  });

  test('retries a level once after a face fails to load', async () => {
    failuresLeft = 1;
    const { cubeTextures, calls, engine } = setup();

    const [handle] = await cubeTextures.createCubeTextureFromFiles(engine, 'env/cube', 1, false, HdriFormat.LDR_SRGB);

    expect(loaded).toHaveLength(12);
    expect(loaded.slice(6)).toEqual(loaded.slice(0, 6));
    expect(handle).toBe(41);
    expect(callsNamed(calls, 'copyExternalImageToTexture')).toHaveLength(6);
  });

  test('loads linear HDR faces with HDRImage and uploads them without decoding', async () => {
    mocks.createHdrImage = () => {
      const canvas = hdrCanvas(1, 1, [1, 2, 3]);
      Object.defineProperty(canvas, 'src', { set: (uri: string) => finishLoading(canvas, uri) });
      return canvas;
    };
    vi.stubGlobal('createImageBitmap', () => {
      throw new Error('HDR faces must not be converted to ImageBitmaps');
    });
    const { cubeTextures, calls, engine } = setup();

    const [, , width, height] = await cubeTextures.createCubeTextureFromFiles(
      engine,
      'env/cube',
      1,
      false,
      HdriFormat.HDR_LINEAR
    );

    expect(loaded).toEqual(['right', 'left', 'top', 'bottom', 'front', 'back'].map(face => `env/cube_${face}_0.hdr`));
    expect([width, height]).toEqual([1, 1]);
    expect(callsNamed(calls, 'createTexture')[0][1].format).toBe('rgba32float');
    expect(callsNamed(calls, 'copyBufferToTexture')).toHaveLength(6);
  });
});

describe('WebGpuCubeTextures.createCubeTextureFromFiles (RGB9_E5 PNG)', () => {
  const fetched: string[] = [];

  beforeEach(() => {
    fetched.length = 0;
    vi.stubGlobal('fetch', async (url: string) => {
      fetched.push(url);
      return {
        ok: mocks.pngs.has(url),
        status: 404,
        arrayBuffer: async () => new TextEncoder().encode(url).buffer,
      };
    });
  });

  // hdrpng.js packs R[31:23], G[22:14], B[13:5], E[4:0]: R = 300, G = 200, B = 100, E = 17.
  const word = ((300 << 23) | (200 << 14) | (100 << 5) | 17) >>> 0;
  const native = ((17 << 27) + (100 << 18) + (200 << 9) + 300) >>> 0;

  function addPngs(baseUri: string, faces: string[], sizes: [number, number][]) {
    sizes.forEach(([width, height], i) => {
      for (const face of faces) {
        const data = new Uint8Array(width * height * 4);
        new DataView(data.buffer).setUint32(0, word, true);
        mocks.pngs.set(`${baseUri}_${face}_${i}.RGB9_E5.PNG`, { width, height, data });
      }
    });
  }

  test('uploads every face of every level to a native rgb9e5ufloat texture', async () => {
    const faces = ['right', 'left', 'top', 'bottom', 'front', 'back'];
    addPngs('env/cube', faces, [
      [2, 4],
      [1, 2],
      [1, 1],
    ]);
    const { cubeTextures, calls, registered, engine } = setup();

    const [handle, sampler, width, height] = await cubeTextures.createCubeTextureFromFiles(
      engine,
      'env/cube',
      3,
      false,
      HdriFormat.RGB9_E5_PNG
    );

    expect(fetched).toEqual([0, 1, 2].flatMap(i => faces.map(face => `env/cube_${face}_${i}.RGB9_E5.PNG`)));
    expect(callsNamed(calls, 'createTexture')).toEqual([
      ['createTexture', { dimension: '2d', size: [2, 4, 6], format: 'rgb9e5ufloat', mipLevelCount: 3, usage: 4 | 2 }],
    ]);
    const writes = callsNamed(calls, 'writeTexture');
    expect(
      writes.map(([, destination, , layout, size]) => [destination.mipLevel, destination.origin, layout, size])
    ).toEqual(
      [
        [0, 2, 4],
        [1, 1, 2],
        [2, 1, 1],
      ].flatMap(([mipLevel, w, h]) =>
        [0, 1, 2, 3, 4, 5].map(face => [
          mipLevel,
          [0, 0, face],
          { bytesPerRow: w * 4, rowsPerImage: h },
          { width: w, height: h, depthOrArrayLayers: 1 },
        ])
      )
    );
    expect(writes.every(call => call[1].texture === registered[0])).toBe(true);
    expect(Array.from(writes[0][2] as Uint32Array)).toEqual([native, 0, 0, 0, 0, 0, 0, 0]);
    expect([handle, width, height]).toEqual([41, 2, 4]);
    expect(sampler.minFilter).toBe(TextureParameter.LinearMipmapLinear);
    expect(sampler.magFilter).toBe(TextureParameter.Linear);
    expect(sampler.wrapS).toBe(TextureParameter.Repeat);
    expect(sampler.wrapT).toBe(TextureParameter.Repeat);
  });

  test('uses the pos/neg face names and a linear min filter for a single level', async () => {
    const faces = ['posx', 'negx', 'posy', 'negy', 'posz', 'negz'];
    addPngs('env/cube', faces, [[1, 1]]);
    const { cubeTextures, engine } = setup();

    const [, sampler] = await cubeTextures.createCubeTextureFromFiles(
      engine,
      'env/cube',
      1,
      true,
      HdriFormat.RGB9_E5_PNG
    );

    expect(fetched).toEqual(faces.map(face => `env/cube_${face}_0.RGB9_E5.PNG`));
    expect(sampler.minFilter).toBe(TextureParameter.Linear);
  });

  test('rejects when a face cannot be fetched', async () => {
    const { cubeTextures, calls, engine } = setup();

    await expect(
      cubeTextures.createCubeTextureFromFiles(engine, 'env/missing', 1, false, HdriFormat.RGB9_E5_PNG)
    ).rejects.toThrow('Failed to load env/missing_right_0.RGB9_E5.PNG: 404');
    expect(callsNamed(calls, 'createTexture')).toEqual([]);
  });
});

describe('WebGpuCubeTextures.getCubeTexturePixelData', () => {
  function setupWithCube(format: string) {
    const context = setup();
    const cube = {
      format,
      createView: (desc: any) => {
        context.calls.push(['createView', 'cube', desc]);
        return { view: 'cube' };
      },
      destroy: () => context.calls.push(['destroy', 'cube']),
    };
    context.resources.set(7, cube);
    return context;
  }

  test('renders the face into an rgba8unorm texture and returns its rows without the row padding', async () => {
    const { cubeTextures, calls, buffers } = setupWithCube('rgba8unorm');

    const data = await cubeTextures.getCubeTexturePixelData(7, 3, 2, 4);

    const [uniformBuffer, readbackBuffer] = buffers;
    // The ids count textures and buffers together: the uniform buffer is #1, the render texture #2.
    const renderTextureId = 'texture#2';
    expect(uniformBuffer.desc).toEqual({ size: 16, usage: 64 | 8 });
    expect(callsNamed(calls, 'writeBuffer')).toEqual([['writeBuffer', uniformBuffer, 0, new Int32Array([4, 0])]]);
    expect(callsNamed(calls, 'createView')[0]).toEqual(['createView', 'cube', { dimension: 'cube' }]);
    expect(callsNamed(calls, 'createTexture')).toEqual([
      ['createTexture', { size: [3, 2], format: 'rgba8unorm', usage: 16 | 1 }],
    ]);
    const pipeline = callsNamed(calls, 'createRenderPipeline')[0][1];
    expect(pipeline.fragment.targets).toEqual([{ format: 'rgba8unorm' }]);
    expect(pipeline.primitive.topology).toBe('triangle-strip');
    const bindGroup = callsNamed(calls, 'createBindGroup')[0][1];
    expect(bindGroup.layout).toBe('layout:0');
    expect(bindGroup.entries).toEqual([
      { binding: 0, resource: { view: 'cube' } },
      { binding: 1, resource: { id: 'sampler' } },
      { binding: 2, resource: { buffer: uniformBuffer } },
    ]);
    const pass = callsNamed(calls, 'beginRenderPass')[0][1];
    expect(pass.colorAttachments[0]).toMatchObject({ loadOp: 'clear', storeOp: 'store' });
    expect(calls.filter(call => ['setPipeline', 'setBindGroup', 'draw', 'end'].includes(call[0]))).toEqual([
      ['setPipeline', 'pipeline'],
      ['setBindGroup', 0, 'bindGroup'],
      ['draw', 4],
      ['end'],
    ]);
    expect(readbackBuffer.desc).toEqual({ size: 512, usage: 8 | 1 });
    expect(callsNamed(calls, 'copyTextureToBuffer')[0].slice(1)).toEqual([
      { texture: expect.objectContaining({ id: renderTextureId }), origin: { x: 0, y: 0 } },
      { buffer: readbackBuffer, bytesPerRow: 256 },
      { width: 3, height: 2, depthOrArrayLayers: 1 },
    ]);
    expect(callsNamed(calls, 'mapAsync')).toEqual([['mapAsync', readbackBuffer.id, 1]]);

    const row = (offset: number) => Array.from({ length: 12 }, (_, i) => (offset + i) % 251);
    expect(Array.from(data)).toEqual([...row(0), ...row(256)]);

    expect(callsNamed(calls, 'destroy').map(call => call[1])).toEqual([
      readbackBuffer.id,
      renderTextureId,
      uniformBuffer.id,
    ]);
  });

  test.each([
    ['rgba16float', 1],
    ['rg11b10ufloat', 1],
    ['rgba32float', 1],
    ['rgb10a2unorm', 1],
    ['rgba16uint', 0],
    ['rgba8unorm-srgb', 0],
  ])('passes the HDR flag for %s', async (format, isHdr) => {
    const { cubeTextures, calls } = setupWithCube(format);

    await cubeTextures.getCubeTexturePixelData(7, 1, 1, 2);

    expect(callsNamed(calls, 'writeBuffer')[0][3]).toEqual(new Int32Array([2, isHdr]));
  });
});
