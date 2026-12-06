import { describe, expect, test } from 'vitest';
import { WebGLResourceRepository } from '../resources/WebGLResourceRepository';
import { convertFloatsToUnorm8, readColorAttachmentAsRgba8, withReadFramebuffer } from './readColorAttachmentAsRgba8';

const GL = {
  FRAMEBUFFER: 0x8d40,
  READ_FRAMEBUFFER: 0x8ca8,
  DRAW_FRAMEBUFFER: 0x8ca9,
  READ_FRAMEBUFFER_BINDING: 0x8caa,
  READ_BUFFER: 0x0c02,
  COLOR_ATTACHMENT0: 0x8ce0,
  FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE: 0x8211,
  UNSIGNED_NORMALIZED: 0x8c17,
  FLOAT: 0x1406,
  UNSIGNED_INT: 0x1405,
  INT: 0x1404,
  RGBA: 0x1908,
  UNSIGNED_BYTE: 0x1401,
  TEXTURE_2D: 0x0de1,
  FRAMEBUFFER_COMPLETE: 0x8cd5,
  FRAMEBUFFER_INCOMPLETE_ATTACHMENT: 0x8cd6,
};

type FakeFramebuffer = {
  id: string;
  readBuffer: number;
  componentTypes: Map<number, number>;
  status?: number;
};

type FakeTexture = { id: string; componentType: number; colorRenderable: boolean };

/**
 * A WebGL2 context that keeps the READ_FRAMEBUFFER binding and the read buffer of every framebuffer, and records
 * the calls that matter for a readback. readPixels fills the destination with `i % 251` (bytes) or `i / 8 - 1`
 * (floats), so that a conversion can be checked.
 */
function createGl() {
  const calls: unknown[][] = [];
  const defaultFramebuffer: FakeFramebuffer = { id: 'default', readBuffer: 0x0405, componentTypes: new Map() };
  let readFramebuffer: FakeFramebuffer | null = null;
  let drawFramebuffer: FakeFramebuffer | null = null;
  let next = 0;
  const current = () => readFramebuffer ?? defaultFramebuffer;
  const gl = {
    ...GL,
    getParameter: (name: number) => {
      if (name === GL.READ_FRAMEBUFFER_BINDING) {
        return readFramebuffer;
      }
      if (name === GL.READ_BUFFER) {
        return current().readBuffer;
      }
      throw new Error(`unexpected getParameter 0x${name.toString(16)}`);
    },
    bindFramebuffer: (target: number, framebuffer: FakeFramebuffer | null) => {
      calls.push(['bindFramebuffer', target, framebuffer?.id ?? null]);
      if (target === GL.READ_FRAMEBUFFER || target === GL.FRAMEBUFFER) {
        readFramebuffer = framebuffer;
      }
      if (target === GL.DRAW_FRAMEBUFFER || target === GL.FRAMEBUFFER) {
        drawFramebuffer = framebuffer;
      }
    },
    readBuffer: (attachment: number) => {
      calls.push(['readBuffer', current().id, attachment]);
      current().readBuffer = attachment;
    },
    getFramebufferAttachmentParameter: (target: number, attachment: number, name: number) => {
      expect(target).toBe(GL.READ_FRAMEBUFFER);
      expect(name).toBe(GL.FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE);
      return current().componentTypes.get(attachment);
    },
    readPixels: (
      x: number,
      y: number,
      width: number,
      height: number,
      format: number,
      type: number,
      data: Uint8Array | Float32Array
    ) => {
      calls.push(['readPixels', current().id, current().readBuffer, x, y, width, height, format, type, data.length]);
      for (let i = 0; i < data.length; i++) {
        data[i] = data instanceof Float32Array ? i / 8 - 1 : i % 251;
      }
    },
    createFramebuffer: (): FakeFramebuffer => {
      const framebuffer = { id: `fbo#${++next}`, readBuffer: GL.COLOR_ATTACHMENT0, componentTypes: new Map() };
      calls.push(['createFramebuffer', framebuffer.id]);
      return framebuffer;
    },
    deleteFramebuffer: (framebuffer: FakeFramebuffer) => calls.push(['deleteFramebuffer', framebuffer.id]),
    framebufferTexture2D: (target: number, attachment: number, texTarget: number, texture: FakeTexture) => {
      calls.push(['framebufferTexture2D', target, attachment, texTarget, texture.id]);
      expect(target).toBe(GL.READ_FRAMEBUFFER);
      current().componentTypes.set(attachment, texture.componentType);
      current().status = texture.colorRenderable ? GL.FRAMEBUFFER_COMPLETE : GL.FRAMEBUFFER_INCOMPLETE_ATTACHMENT;
    },
    checkFramebufferStatus: (target: number) => {
      expect(target).toBe(GL.READ_FRAMEBUFFER);
      return current().status ?? GL.FRAMEBUFFER_COMPLETE;
    },
  };
  return {
    gl: gl as unknown as WebGL2RenderingContext,
    calls,
    state: () => ({ readFramebuffer: readFramebuffer?.id ?? null, drawFramebuffer: drawFramebuffer?.id ?? null }),
    framebuffer: (id: string, componentTypes: [number, number][]): FakeFramebuffer => ({
      id,
      readBuffer: GL.COLOR_ATTACHMENT0,
      componentTypes: new Map(componentTypes),
    }),
    setBound: (read: FakeFramebuffer | null, draw: FakeFramebuffer | null) => {
      readFramebuffer = read;
      drawFramebuffer = draw;
    },
  };
}

const called = (calls: unknown[][], name: string) => calls.filter(call => call[0] === name);

/** The bytes the fake readPixels writes into an RGBA8 destination of `length` bytes. */
const fakeBytes = (length: number) => Array.from({ length }, (_, i) => i % 251);

describe('convertFloatsToUnorm8', () => {
  test('clamps to [0, 1] and rounds to the nearest of 256 levels', () => {
    const floats = new Float32Array([-1, 0, 0.25, 0.5, 0.75, 1, 2, Number.NaN, 1 / 510, 1.5 / 255, Infinity]);

    expect(Array.from(convertFloatsToUnorm8(floats))).toEqual([0, 0, 64, 128, 191, 255, 255, 0, 1, 2, 255]);
  });
});

describe('readColorAttachmentAsRgba8', () => {
  test('reads a normalized fixed-point buffer as RGBA / UNSIGNED_BYTE', () => {
    const { gl, calls, framebuffer, setBound } = createGl();
    setBound(framebuffer('rt', [[GL.COLOR_ATTACHMENT0 + 1, GL.UNSIGNED_NORMALIZED]]), null);

    const data = readColorAttachmentAsRgba8(gl, GL.COLOR_ATTACHMENT0 + 1, 3, 4, 5, 2);

    expect(called(calls, 'readPixels')).toEqual([
      ['readPixels', 'rt', GL.COLOR_ATTACHMENT0, 3, 4, 5, 2, GL.RGBA, GL.UNSIGNED_BYTE, 40],
    ]);
    expect(Array.from(data)).toEqual(fakeBytes(40));
  });

  test('reads a floating-point buffer as RGBA / FLOAT and converts it to 8 bits', () => {
    const { gl, calls, framebuffer, setBound } = createGl();
    setBound(framebuffer('rt', [[GL.COLOR_ATTACHMENT0, GL.FLOAT]]), null);

    const data = readColorAttachmentAsRgba8(gl, GL.COLOR_ATTACHMENT0, 0, 0, 4, 1);

    expect(called(calls, 'readPixels')).toEqual([
      ['readPixels', 'rt', GL.COLOR_ATTACHMENT0, 0, 0, 4, 1, GL.RGBA, GL.FLOAT, 16],
    ]);
    const floats = Float32Array.from({ length: 16 }, (_, i) => i / 8 - 1);
    expect(data).toEqual(convertFloatsToUnorm8(floats));
    expect(data).toBeInstanceOf(Uint8Array);
  });

  test.each([
    ['an unsigned integer', GL.UNSIGNED_INT],
    ['a signed integer', GL.INT],
  ])('throws for %s buffer without reading', (_name, componentType) => {
    const { gl, calls, framebuffer, setBound } = createGl();
    setBound(framebuffer('rt', [[GL.COLOR_ATTACHMENT0, componentType]]), null);

    expect(() => readColorAttachmentAsRgba8(gl, GL.COLOR_ATTACHMENT0, 0, 0, 1, 1)).toThrow(
      `component type is 0x${componentType.toString(16)}`
    );
    expect(called(calls, 'readPixels')).toEqual([]);
  });
});

describe('withReadFramebuffer', () => {
  test('binds the framebuffer for reading only and restores the binding and its read buffer', () => {
    const { gl, calls, state, framebuffer, setBound } = createGl();
    const previous = framebuffer('previous', []);
    const rt = framebuffer('rt', []);
    rt.readBuffer = GL.COLOR_ATTACHMENT0 + 2;
    setBound(previous, previous);

    const result = withReadFramebuffer(gl, rt as unknown as WebGLFramebuffer, GL.COLOR_ATTACHMENT0 + 1, () => {
      expect(state()).toEqual({ readFramebuffer: 'rt', drawFramebuffer: 'previous' });
      expect(rt.readBuffer).toBe(GL.COLOR_ATTACHMENT0 + 1);
      return 'read';
    });

    expect(result).toBe('read');
    expect(state()).toEqual({ readFramebuffer: 'previous', drawFramebuffer: 'previous' });
    expect(rt.readBuffer).toBe(GL.COLOR_ATTACHMENT0 + 2);
    expect(called(calls, 'bindFramebuffer').every(call => call[1] === GL.READ_FRAMEBUFFER)).toBe(true);
  });

  test('restores the state when the read throws', () => {
    const { gl, state, framebuffer, setBound } = createGl();
    const rt = framebuffer('rt', []);
    setBound(null, null);

    expect(() =>
      withReadFramebuffer(gl, rt as unknown as WebGLFramebuffer, GL.COLOR_ATTACHMENT0 + 1, () => {
        throw new Error('read failed');
      })
    ).toThrow('read failed');

    expect(state()).toEqual({ readFramebuffer: null, drawFramebuffer: null });
    expect(rt.readBuffer).toBe(GL.COLOR_ATTACHMENT0);
  });
});

/** A repository whose context is the fake context and which holds the given WebGL objects. */
function createRepository(gl: WebGL2RenderingContext, resources: [number, unknown][]) {
  const repository = WebGLResourceRepository.init();
  const internals = repository as unknown as {
    __glw: unknown;
    __webglResources: Map<number, unknown>;
  };
  internals.__glw = { getRawContextAsWebGL2: () => gl };
  for (const [handle, resource] of resources) {
    internals.__webglResources.set(handle, resource);
  }
  return repository;
}

describe('WebGLResourceRepository.getTexturePixelData', () => {
  test('reads the color attachment of the frame buffer object and leaves the bindings as they were', async () => {
    const { gl, calls, state, framebuffer, setBound } = createGl();
    const rt = framebuffer('rt', [[GL.COLOR_ATTACHMENT0 + 1, GL.UNSIGNED_NORMALIZED]]);
    const drawing = framebuffer('drawing', []);
    setBound(drawing, drawing);
    const repository = createRepository(gl, [[7, rt]]);

    const data = await repository.getTexturePixelData(3, 6, 2, 7, 1);

    expect(called(calls, 'readPixels')).toEqual([
      ['readPixels', 'rt', GL.COLOR_ATTACHMENT0 + 1, 0, 0, 6, 2, GL.RGBA, GL.UNSIGNED_BYTE, 48],
    ]);
    expect(Array.from(data)).toEqual(fakeBytes(48));
    expect(state()).toEqual({ readFramebuffer: 'drawing', drawFramebuffer: 'drawing' });
    expect(rt.readBuffer).toBe(GL.COLOR_ATTACHMENT0);
  });

  test('converts a floating-point render target to RGBA8', async () => {
    const { gl, calls, framebuffer } = createGl();
    const repository = createRepository(gl, [[7, framebuffer('rt', [[GL.COLOR_ATTACHMENT0, GL.FLOAT]])]]);

    const data = await repository.getTexturePixelData(3, 2, 1, 7, 0);

    expect(called(calls, 'readPixels')[0][8]).toBe(GL.FLOAT);
    expect(data).toEqual(convertFloatsToUnorm8(Float32Array.from({ length: 8 }, (_, i) => i / 8 - 1)));
  });

  test('throws for a texture that is not a color attachment or has no frame buffer object', async () => {
    const { gl, calls, framebuffer } = createGl();
    const repository = createRepository(gl, [[7, framebuffer('rt', [])]]);

    await expect(repository.getTexturePixelData(3, 2, 2, 7, -1)).rejects.toThrow('only a color attachment');
    await expect(repository.getTexturePixelData(3, 2, 2, -1, -1)).rejects.toThrow('not attached to a frame buffer');
    expect(calls).toEqual([]);
  });
});

describe('WebGLResourceRepository.getPixelDataFromTexture', () => {
  test('reads the width x height region at (x, y) through a temporary frame buffer object', () => {
    const { gl, calls, state, framebuffer, setBound } = createGl();
    const drawing = framebuffer('drawing', []);
    setBound(drawing, drawing);
    const texture: FakeTexture = { id: 'texture', componentType: GL.UNSIGNED_NORMALIZED, colorRenderable: true };
    const repository = createRepository(gl, [[5, texture]]);

    const data = repository.getPixelDataFromTexture(5, 3, 1, 10, 2);

    // The whole region is read, not (width - x) x (height - y).
    expect(data.length).toBe(10 * 2 * 4);
    expect(Array.from(data)).toEqual(fakeBytes(80));
    expect(calls).toEqual([
      ['createFramebuffer', 'fbo#1'],
      ['bindFramebuffer', GL.READ_FRAMEBUFFER, 'fbo#1'],
      ['readBuffer', 'fbo#1', GL.COLOR_ATTACHMENT0],
      ['framebufferTexture2D', GL.READ_FRAMEBUFFER, GL.COLOR_ATTACHMENT0, GL.TEXTURE_2D, 'texture'],
      ['readPixels', 'fbo#1', GL.COLOR_ATTACHMENT0, 3, 1, 10, 2, GL.RGBA, GL.UNSIGNED_BYTE, 80],
      ['readBuffer', 'fbo#1', GL.COLOR_ATTACHMENT0],
      ['bindFramebuffer', GL.READ_FRAMEBUFFER, 'drawing'],
      ['deleteFramebuffer', 'fbo#1'],
    ]);
    expect(state()).toEqual({ readFramebuffer: 'drawing', drawFramebuffer: 'drawing' });
  });

  test('converts a floating-point texture to RGBA8', () => {
    const { gl, calls } = createGl();
    const texture: FakeTexture = { id: 'texture', componentType: GL.FLOAT, colorRenderable: true };
    const repository = createRepository(gl, [[5, texture]]);

    const data = repository.getPixelDataFromTexture(5, 0, 0, 1, 1);

    expect(called(calls, 'readPixels')[0][8]).toBe(GL.FLOAT);
    expect(Array.from(data)).toEqual([0, 0, 0, 0]);
  });

  test('throws for a texture that cannot be attached as a color buffer, and still cleans up', () => {
    const { gl, calls, state } = createGl();
    const texture: FakeTexture = { id: 'texture', componentType: GL.FLOAT, colorRenderable: false };
    const repository = createRepository(gl, [[5, texture]]);

    expect(() => repository.getPixelDataFromTexture(5, 0, 0, 4, 4)).toThrow(
      `framebuffer status 0x${GL.FRAMEBUFFER_INCOMPLETE_ATTACHMENT.toString(16)}`
    );
    expect(called(calls, 'readPixels')).toEqual([]);
    expect(called(calls, 'deleteFramebuffer')).toEqual([['deleteFramebuffer', 'fbo#1']]);
    expect(state()).toEqual({ readFramebuffer: null, drawFramebuffer: null });
  });

  test('returns an empty array for a missing texture or an empty region', () => {
    const { gl, calls } = createGl();
    const texture: FakeTexture = { id: 'texture', componentType: GL.UNSIGNED_NORMALIZED, colorRenderable: true };
    const repository = createRepository(gl, [[5, texture]]);

    expect(repository.getPixelDataFromTexture(9, 0, 0, 4, 4)).toEqual(new Uint8Array(0));
    expect(repository.getPixelDataFromTexture(5, 0, 0, 0, 4)).toEqual(new Uint8Array(0));
    expect(calls).toEqual([]);
  });
});
