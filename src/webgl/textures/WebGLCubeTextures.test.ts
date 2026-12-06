import { afterEach, describe, expect, test, vi } from 'vitest';
import { HdriFormat } from '../../foundation/definitions/HdriFormat';
import { TextureParameter } from '../../foundation/definitions/TextureParameter';
import type { DirectTextureData } from '../../foundation/renderer/CGAPIResourceRepository';
import type { Engine } from '../../foundation/system/Engine';
import type { BasisFile } from '../../types/BasisTexture';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import { WebGLCubeTextures } from './WebGLCubeTextures';

/** Face targets need real numbers (the code adds the face index to POSITIVE_X). */
const NUMERIC_CONSTANTS: Record<string, number> = {
  TEXTURE_CUBE_MAP_POSITIVE_X: 100,
  TEXTURE_CUBE_MAP_NEGATIVE_X: 101,
  TEXTURE_CUBE_MAP_POSITIVE_Y: 102,
  TEXTURE_CUBE_MAP_NEGATIVE_Y: 103,
  TEXTURE_CUBE_MAP_POSITIVE_Z: 104,
  TEXTURE_CUBE_MAP_NEGATIVE_Z: 105,
  FRAMEBUFFER_COMPLETE: 1,
};

type Call = [string, ...unknown[]];

/**
 * A WebGL2 context that records every call. Constants are their own names (except the face targets),
 * `create*` returns `name#n`, `getParameter(X)` returns `prev:X`, and `readPixels` fills the destination with
 * `pixelBytes`.
 */
function createGl({ framebufferStatus = 1, extensions = [] as string[], pixelBytes = [7, 7, 7, 7] } = {}) {
  const calls: Call[] = [];
  let next = 0;
  const handlers: Record<string, (...args: any[]) => unknown> = {
    getParameter: (name: string) => (name === 'VIEWPORT' ? [1, 2, 3, 4] : `prev:${name}`),
    checkFramebufferStatus: () => framebufferStatus,
    getExtension: (name: string) =>
      extensions.includes(name) ? new Proxy({}, { get: (_, constant) => `${name}.${String(constant)}` }) : null,
    getAttribLocation: () => 0,
    getUniformLocation: (_program: unknown, name: string) => `loc:${name}`,
    readPixels: (_x: number, _y: number, _w: number, _h: number, _f: unknown, _t: unknown, data: Uint8Array) => {
      for (let i = 0; i < data.length; i++) {
        data[i] = pixelBytes[i % pixelBytes.length];
      }
    },
  };
  const gl = new Proxy(
    {},
    {
      get: (_, prop: string) => {
        if (prop in NUMERIC_CONSTANTS) {
          return NUMERIC_CONSTANTS[prop];
        }
        if (/^[A-Z0-9_]+$/.test(prop)) {
          return prop;
        }
        return (...args: unknown[]) => {
          calls.push([prop, ...args]);
          if (prop in handlers) {
            return handlers[prop](...args);
          }
          return prop.startsWith('create') ? `${prop}#${++next}` : undefined;
        };
      },
    }
  );
  return { gl, calls };
}

function setup(
  options: Parameters<typeof createGl>[0] & { floatLinearUnsupported?: boolean; isMobile?: boolean } = {}
) {
  const { gl, calls } = createGl(options);
  const glw = {
    getRawContext: () => gl,
    getRawContextAsWebGL2: () => gl,
    bindTextureCube: (index: number, texture: unknown) => calls.push(['glw.bindTextureCube', index, texture]),
    unbindTextureCube: (index: number) => calls.push(['glw.unbindTextureCube', index]),
    isNotSupportWebGL1Extension: () => options.floatLinearUnsupported ?? false,
    isWebGL2: true,
  } as unknown as WebGLContextWrapper;
  const registered: unknown[] = [];
  const cubeTextures = new WebGLCubeTextures({
    getContextWrapper: () => glw,
    registerResource: obj => {
      registered.push(obj);
      return 40 + registered.length;
    },
    getWebGLResource: handle => `resource:${handle}` as unknown as WebGLTexture,
  });
  const engine = {
    config: { isMobile: options.isMobile ?? false },
    cgApiResourceRepository: { createTextureSampler: () => 99 },
  } as unknown as Engine;
  return { cubeTextures, calls, registered, engine };
}

const FACES = ['posX', 'negX', 'posY', 'negY', 'posZ', 'negZ'] as const;

function level(make: (face: string) => unknown) {
  return Object.fromEntries(FACES.map(face => [face, make(face)])) as Record<(typeof FACES)[number], DirectTextureData>;
}

const uploads = (calls: Call[]) => calls.filter(call => call[0] === 'texImage2D');

describe('WebGLCubeTextures.createCubeTexture', () => {
  test('uploads the six faces of every level to their targets and caps the level range', () => {
    const { cubeTextures, calls, registered, engine } = setup();
    const images = [level(face => new Uint8Array(16).fill(face.length)), level(() => new Uint8Array(4))];

    const [handle, sampler] = cubeTextures.createCubeTexture(engine, 2, images, 2, 2);

    expect(handle).toBe(41);
    expect(registered).toEqual(['createTexture#1']);
    expect(calls[1]).toEqual(['glw.bindTextureCube', 15, 'createTexture#1']);
    const targetsAndSizes = uploads(calls).map(call => [call[1], call[2], call[4], call[5]]);
    expect(targetsAndSizes).toEqual([
      [100, 0, 2, 2],
      [101, 0, 2, 2],
      [102, 0, 2, 2],
      [103, 0, 2, 2],
      [104, 0, 2, 2],
      [105, 0, 2, 2],
      [100, 1, 1, 1],
      [101, 1, 1, 1],
      [102, 1, 1, 1],
      [103, 1, 1, 1],
      [104, 1, 1, 1],
      [105, 1, 1, 1],
    ]);
    expect(uploads(calls)[0].slice(3, 9)).toEqual(['RGBA', 2, 2, 0, 'RGBA', 'UNSIGNED_BYTE']);
    expect(calls.slice(-2)).toEqual([
      ['texParameteri', 'TEXTURE_CUBE_MAP', 'TEXTURE_MAX_LEVEL', 1],
      ['glw.unbindTextureCube', 15],
    ]);
    expect(sampler.minFilter).toBe(TextureParameter.LinearMipmapLinear);
    expect(sampler.magFilter).toBe(TextureParameter.Linear);
    expect(sampler.wrapS).toBe(TextureParameter.ClampToEdge);
  });

  test('uploads linear HDR as float RGB, with nearest filters when float textures cannot be filtered', () => {
    const { cubeTextures, calls, engine } = setup({ floatLinearUnsupported: true, isMobile: true });
    const dataFloat = new Float32Array(3);
    const images = [level(() => ({ hdriFormat: HdriFormat.HDR_LINEAR, width: 1, height: 1, dataFloat }))];

    const [, sampler] = cubeTextures.createCubeTexture(engine, 1, images, 1, 1);

    expect(uploads(calls)[0].slice(1)).toEqual([100, 0, 'RGB16F', 1, 1, 0, 'RGB', 'FLOAT', dataFloat]);
    expect(sampler.minFilter).toBe(TextureParameter.Nearest);
    expect(sampler.magFilter).toBe(TextureParameter.Nearest);
  });

  test('uses a nearest mipmap filter for mipmapped linear HDR when float textures cannot be filtered', () => {
    const { cubeTextures, engine } = setup({ floatLinearUnsupported: true });
    const dataFloat = new Float32Array(3);
    const hdr = () => ({ hdriFormat: HdriFormat.HDR_LINEAR, width: 1, height: 1, dataFloat });
    const images = [level(hdr), level(hdr)];

    const [, sampler] = cubeTextures.createCubeTexture(engine, 2, images, 2, 2);

    expect(sampler.minFilter).toBe(TextureParameter.NearestMipmapNearest);
    expect(sampler.magFilter).toBe(TextureParameter.Nearest);
  });

  test('uploads RGB9_E5 data in the native shared-exponent format', () => {
    const { cubeTextures, calls, engine } = setup();
    const rgb9e5 = new Uint32Array(1);
    const images = [level(() => ({ hdriFormat: HdriFormat.RGB9_E5_PNG, width: 1, height: 1, rgb9e5 }))];

    const [, sampler] = cubeTextures.createCubeTexture(engine, 1, images, 1, 1);

    expect(uploads(calls)[0].slice(1)).toEqual([100, 0, 'RGB9_E5', 1, 1, 0, 'RGB', 'UNSIGNED_INT_5_9_9_9_REV', rgb9e5]);
    expect(sampler.minFilter).toBe(TextureParameter.Linear);
  });
});

describe('WebGLCubeTextures.createCubeTextureFromFiles', () => {
  const loaded: string[] = [];
  let failuresLeft = 0;

  /** A real image element (so it takes the HTMLImageElement upload path) that loads instantly as 2x2. */
  function FakeImage() {
    const image = document.createElement('img');
    Object.defineProperty(image, 'width', { value: 2 });
    Object.defineProperty(image, 'height', { value: 2 });
    Object.defineProperty(image, 'src', {
      set(uri: string) {
        loaded.push(uri);
        queueMicrotask(() => {
          if (failuresLeft > 0) {
            failuresLeft--;
            image.onerror!(new Event('error'));
          } else {
            image.onload!(new Event('load'));
          }
        });
      },
    });
    return image;
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    loaded.length = 0;
    failuresLeft = 0;
  });

  test('loads the six faces of every level with the naming scheme and extension of the format', async () => {
    vi.stubGlobal('Image', FakeImage);
    const { cubeTextures, calls, engine } = setup();

    const [handle, , width, height] = await cubeTextures.createCubeTextureFromFiles(
      engine,
      'env',
      2,
      true,
      HdriFormat.RGBE_PNG
    );

    expect(loaded).toEqual([
      'env_posx_0.RGBE.PNG',
      'env_negx_0.RGBE.PNG',
      'env_posy_0.RGBE.PNG',
      'env_negy_0.RGBE.PNG',
      'env_posz_0.RGBE.PNG',
      'env_negz_0.RGBE.PNG',
      'env_posx_1.RGBE.PNG',
      'env_negx_1.RGBE.PNG',
      'env_posy_1.RGBE.PNG',
      'env_negy_1.RGBE.PNG',
      'env_posz_1.RGBE.PNG',
      'env_negz_1.RGBE.PNG',
    ]);
    expect([handle, width, height]).toEqual([41, 2, 2]);
    // Each image is uploaded to the face it was loaded for.
    const faceUploads = uploads(calls).map(call => [
      call[1],
      call[2],
      call.slice(3, 6),
      (call[6] as { uri: string }).uri,
    ]);
    expect(faceUploads[0]).toEqual([100, 0, ['RGBA', 'RGBA', 'UNSIGNED_BYTE'], 'env_posx_0.RGBE.PNG']);
    expect(faceUploads[5]).toEqual([105, 0, ['RGBA', 'RGBA', 'UNSIGNED_BYTE'], 'env_negz_0.RGBE.PNG']);
    expect(faceUploads[11]).toEqual([105, 1, ['RGBA', 'RGBA', 'UNSIGNED_BYTE'], 'env_negz_1.RGBE.PNG']);
  });

  test('retries a level once when an image fails to load', async () => {
    vi.stubGlobal('Image', FakeImage);
    failuresLeft = 1;
    const { cubeTextures, engine } = setup();

    await cubeTextures.createCubeTextureFromFiles(engine, 'env', 1, false, HdriFormat.LDR_SRGB);

    expect(loaded.slice(0, 6)).toEqual([
      'env_right_0.jpg',
      'env_left_0.jpg',
      'env_top_0.jpg',
      'env_bottom_0.jpg',
      'env_front_0.jpg',
      'env_back_0.jpg',
    ]);
    expect(loaded).toHaveLength(12);
  });

  test('decodes RGB9_E5 PNG images to the native bit layout and deletes the decode resources', async () => {
    vi.stubGlobal('Image', FakeImage);
    // hdrpng.js packs R[31:23], G[22:14], B[13:5], E[4:0]: R = 300, G = 200, B = 100, E = 17.
    const word = ((300 << 23) | (200 << 14) | (100 << 5) | 17) >>> 0;
    const pixelBytes = [word & 255, (word >>> 8) & 255, (word >>> 16) & 255, word >>> 24];
    const { cubeTextures, calls, engine } = setup({ pixelBytes });

    await cubeTextures.createCubeTextureFromFiles(engine, 'env', 1, true, HdriFormat.RGB9_E5_PNG);

    const faceUpload = uploads(calls).find(call => call[1] === 100)!;
    expect(faceUpload.slice(3, 8)).toEqual(['RGB9_E5', 2, 2, 0, 'RGB']);
    // The native layout is E[31:27], B[26:18], G[17:9], R[8:0].
    expect(Array.from(faceUpload[9] as Uint32Array)).toEqual(
      new Array(4).fill(17 * 2 ** 27 + 100 * 2 ** 18 + 200 * 2 ** 9 + 300)
    );
    expect(calls.filter(call => call[0] === 'readPixels')).toHaveLength(6);
    expect(calls.filter(call => call[0] === 'deleteTexture' || call[0] === 'deleteFramebuffer')).toEqual([
      ['deleteTexture', 'createTexture#1'],
      ['deleteFramebuffer', 'createFramebuffer#2'],
    ]);
  });
});

describe('WebGLCubeTextures.createCubeTextureFromBasis', () => {
  function createBasisFile(levels: number) {
    return {
      getNumImages: () => 6,
      getNumLevels: () => levels,
      getImageWidth: (_image: number, level: number) => 8 >> level,
      getImageHeight: (_image: number, level: number) => 4 >> level,
      getImageTranscodedSizeInBytes: () => 16,
      transcodeImage: () => true,
    } as unknown as BasisFile;
  }

  test('transcodes every face and level to the last supported compression format', () => {
    const { cubeTextures, calls } = setup({
      extensions: ['WEBGL_compressed_texture_s3tc', 'WEBGL_compressed_texture_astc'],
    });

    const result = cubeTextures.createCubeTextureFromBasis(createBasisFile(2), {});

    expect(result).toEqual({ resourceHandle: 41, width: 8, height: 4 });
    const compressed = calls.filter(call => call[0] === 'compressedTexImage2D');
    expect(compressed.map(call => call.slice(1, 6))).toEqual(
      [0, 1].flatMap(level =>
        [0, 1, 2, 3, 4, 5].map(face => [
          100 + face,
          level,
          'WEBGL_compressed_texture_astc.COMPRESSED_RGBA_ASTC_4x4_KHR',
          8 >> level,
          4 >> level,
        ])
      )
    );
    expect(calls).toContainEqual([
      'texParameteri',
      'TEXTURE_CUBE_MAP',
      'TEXTURE_MIN_FILTER',
      TextureParameter.LinearMipmapLinear.index,
    ]);
    expect(calls.at(-1)).toEqual(['glw.unbindTextureCube', 15]);
  });

  test('uses a non-mipmap min filter when the file has a single level', () => {
    const { cubeTextures, calls } = setup({ extensions: ['WEBGL_compressed_texture_etc'] });

    cubeTextures.createCubeTextureFromBasis(createBasisFile(1), {});

    expect(calls).toContainEqual([
      'texParameteri',
      'TEXTURE_CUBE_MAP',
      'TEXTURE_MIN_FILTER',
      TextureParameter.Linear.index,
    ]);
    expect(calls).toContainEqual([
      'texParameteri',
      'TEXTURE_CUBE_MAP',
      'TEXTURE_WRAP_S',
      TextureParameter.Repeat.index,
    ]);
  });
});

describe('WebGLCubeTextures.getCubeTexturePixelData', () => {
  test('reads an attachable face directly', async () => {
    const { cubeTextures, calls } = setup();

    const data = await cubeTextures.getCubeTexturePixelData(5, 2, 1, 3);

    expect(data).toEqual(new Uint8Array(8).fill(7));
    expect(calls).toContainEqual(['framebufferTexture2D', 'FRAMEBUFFER', 'COLOR_ATTACHMENT0', 103, 'resource:5', 0]);
    expect(calls.slice(-2)).toEqual([
      ['bindFramebuffer', 'FRAMEBUFFER', null],
      ['deleteFramebuffer', 'createFramebuffer#1'],
    ]);
    expect(calls.some(call => call[0] === 'drawArrays')).toBe(false);
  });

  test('renders a face that cannot be attached with a tone-mapping shader and restores the GL state', async () => {
    const { cubeTextures, calls } = setup({ framebufferStatus: 0 });

    const data = await cubeTextures.getCubeTexturePixelData(5, 2, 1, 4);

    expect(data).toEqual(new Uint8Array(8).fill(7));
    expect(calls).toContainEqual(['uniform1i', 'loc:u_faceIndex', 4]);
    expect(calls).toContainEqual(['uniform1i', 'loc:u_isHdr', 1]);
    expect(calls).toContainEqual(['bindTexture', 'TEXTURE_CUBE_MAP', 'resource:5']);
    expect(calls).toContainEqual(['drawArrays', 'TRIANGLE_STRIP', 0, 4]);
    // Every temporary object is deleted.
    const created = calls.filter(call => call[0].startsWith('create')).map(call => call[0]);
    const deleted = calls.filter(call => call[0].startsWith('delete')).map(call => call[0]);
    expect(deleted.sort()).toEqual(created.map(name => name.replace('create', 'delete')).sort());
    // The state saved at the start is restored at the end.
    expect(calls.slice(-8)).toEqual([
      ['bindVertexArray', 'prev:VERTEX_ARRAY_BINDING'],
      ['bindBuffer', 'ARRAY_BUFFER', 'prev:ARRAY_BUFFER_BINDING'],
      ['bindFramebuffer', 'FRAMEBUFFER', 'prev:FRAMEBUFFER_BINDING'],
      ['activeTexture', 'prev:ACTIVE_TEXTURE'],
      ['bindTexture', 'TEXTURE_CUBE_MAP', 'prev:TEXTURE_BINDING_CUBE_MAP'],
      ['bindTexture', 'TEXTURE_2D', 'prev:TEXTURE_BINDING_2D'],
      ['useProgram', 'prev:CURRENT_PROGRAM'],
      ['viewport', 1, 2, 3, 4],
    ]);
  });
});
