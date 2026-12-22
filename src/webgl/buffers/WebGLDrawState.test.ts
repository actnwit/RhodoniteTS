import { afterEach, describe, expect, test, vi } from 'vitest';
import { Vector4 } from '../../foundation/math/Vector4';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import type { WebGLResource } from '../resources/WebGLResourceRepository';
import { WebGLDrawState } from './WebGLDrawState';

const GL = {
  TRANSFORM_FEEDBACK: 0x8e22,
  SCISSOR_TEST: 0x0c11,
  DEPTH_TEST: 0x0b71,
  COLOR_BUFFER_BIT: 0x4000,
  DEPTH_BUFFER_BIT: 0x0100,
  STENCIL_BUFFER_BIT: 0x0400,
  LESS: 0x0201,
};

/** Creates the module over a fake WebGL2 context that records its calls. */
function setup({ contextAttributes = { depth: true, stencil: false } as any } = {}) {
  const calls: { method: string; args: unknown[] }[] = [];
  let nextObject = 0;
  const gl = new Proxy(
    {
      ...GL,
      createTransformFeedback: () => ({ id: `transformFeedback#${++nextObject}` }),
      getContextAttributes: () => {
        calls.push({ method: 'getContextAttributes', args: [] });
        return contextAttributes;
      },
    } as Record<string, unknown>,
    {
      get: (target, property: string) =>
        property in target
          ? target[property]
          : (...args: unknown[]) => {
              calls.push({ method: property, args });
            },
    }
  );
  const canvas = { width: 300, height: 150 };
  const glw = {
    getRawContext: () => gl,
    getRawContextAsWebGL2: () => gl,
    width: 300,
    height: 150,
    canvas,
    setViewport: vi.fn((...args: unknown[]) => calls.push({ method: 'setViewport', args })),
    setViewportAsVector4: vi.fn((...args: unknown[]) => calls.push({ method: 'setViewportAsVector4', args })),
    bindTexture2D: vi.fn((...args: unknown[]) => calls.push({ method: 'bindTexture2D', args })),
    bindTextureSampler: vi.fn((...args: unknown[]) => calls.push({ method: 'bindTextureSampler', args })),
    bindTextureCube: vi.fn((...args: unknown[]) => calls.push({ method: 'bindTextureCube', args })),
    bindTexture2DArray: vi.fn((...args: unknown[]) => calls.push({ method: 'bindTexture2DArray', args })),
  } as unknown as WebGLContextWrapper;

  const resources = new Map<number, WebGLResource>();
  let nextHandle = 0;
  const deleteWebGLResource = vi.fn((handle: number) => resources.delete(handle));
  const drawState = new WebGLDrawState({
    getContextWrapper: () => glw,
    registerResource: obj => {
      resources.set(++nextHandle, obj);
      return nextHandle;
    },
    getWebGLResource: handle => resources.get(handle) ?? null,
    deleteWebGLResource,
  });
  const engine = { objectUID: -1, engineState: { viewportAspectRatio: 1 } } as any;
  const methods = (name: string) => calls.filter(call => call.method === name);
  return { drawState, glw, engine, methods, resources, deleteWebGLResource };
}

const renderPass = (overrides: Record<string, unknown> = {}) =>
  ({
    getFramebuffer: () => null,
    getScissorRect: () => undefined,
    toClearColorBuffer: true,
    toClearDepthBuffer: true,
    toClearStencilBuffer: false,
    clearColor: { x: 0.1, y: 0.2, z: 0.3, w: 0.4 },
    clearDepth: 0.5,
    clearStencil: 2,
    isOutputForVr: false,
    ...overrides,
  }) as any;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('WebGLDrawState viewport and scissor', () => {
  test('setViewport uses the explicit viewport or the canvas size', () => {
    const { drawState, glw, engine, methods } = setup();

    drawState.setViewport(engine, Vector4.fromCopyArray([10, 20, 30, 60]));
    expect(methods('setViewportAsVector4')).toHaveLength(1);
    expect(engine.engineState.viewportAspectRatio).toBe(20 / 40);

    drawState.setViewport(engine);
    expect(glw.setViewport).toHaveBeenCalledWith(0, 0, 300, 150);
    expect(engine.engineState.viewportAspectRatio).toBe(2);
  });

  test('setScissorRect flips the top-left origin against the target height', () => {
    const { drawState, methods } = setup();

    drawState.setScissorRect(renderPass());
    expect(methods('disable')).toEqual([{ method: 'disable', args: [GL.SCISSOR_TEST] }]);

    // Without a framebuffer the canvas height (150) is the target height.
    drawState.setScissorRect(renderPass({ getScissorRect: () => ({ x: 10, y: 20, width: 30, height: 40 }) }));
    expect(methods('enable')).toEqual([{ method: 'enable', args: [GL.SCISSOR_TEST] }]);
    expect(methods('scissor')).toEqual([{ method: 'scissor', args: [10, 150 - (20 + 40), 30, 40] }]);

    // A framebuffer overrides the target height.
    drawState.setScissorRect(
      renderPass({
        getFramebuffer: () => ({ height: 100 }),
        getScissorRect: () => ({ x: 0, y: 0, width: 10, height: 10 }),
      })
    );
    expect(methods('scissor').at(-1)!.args).toEqual([0, 90, 10, 10]);
  });
});

describe('WebGLDrawState.clearFrameBuffer', () => {
  test('clears the color and depth buffers of a framebuffer target', () => {
    const { drawState, engine, methods } = setup();

    drawState.clearFrameBuffer(engine, renderPass({ getFramebuffer: () => ({ height: 100 }) }));

    expect(methods('clearColor')).toEqual([{ method: 'clearColor', args: [0.1, 0.2, 0.3, 0.4] }]);
    expect(methods('clearDepth')).toEqual([{ method: 'clearDepth', args: [0.5] }]);
    expect(methods('clear')).toEqual([{ method: 'clear', args: [GL.COLOR_BUFFER_BIT | GL.DEPTH_BUFFER_BIT] }]);
  });

  test('enables depth writes before clearing the depth buffer', () => {
    const { drawState, engine, methods } = setup();

    drawState.clearFrameBuffer(engine, renderPass({ getFramebuffer: () => ({ height: 100 }) }));

    // A draw that threw may have left the depth mask off, which would mask the clear.
    expect(methods('depthMask')).toEqual([{ method: 'depthMask', args: [true] }]);
    expect(methods('depthFunc')).toEqual([{ method: 'depthFunc', args: [GL.LESS] }]);
  });

  test('skips the depth bit for a canvas without a depth buffer and caches the attributes', () => {
    const { drawState, engine, methods } = setup({ contextAttributes: { depth: false, stencil: false } });

    drawState.clearFrameBuffer(engine, renderPass());
    drawState.clearFrameBuffer(engine, renderPass());

    // The canvas attributes are read once and reused.
    expect(methods('getContextAttributes')).toHaveLength(1);
    expect(methods('clear')).toEqual([
      { method: 'clear', args: [GL.COLOR_BUFFER_BIT] },
      { method: 'clear', args: [GL.COLOR_BUFFER_BIT] },
    ]);
  });
});

describe('WebGLDrawState other state', () => {
  test('creates and deletes the transform feedback objects', () => {
    const { drawState, methods, resources, deleteWebGLResource } = setup();

    const handle = drawState.createTransformFeedback();
    const transformFeedback = resources.get(handle);
    expect(methods('bindTransformFeedback')).toEqual([
      { method: 'bindTransformFeedback', args: [GL.TRANSFORM_FEEDBACK, transformFeedback] },
    ]);

    drawState.deleteTransformFeedback(handle);
    expect(methods('deleteTransformFeedback')).toEqual([
      { method: 'deleteTransformFeedback', args: [transformFeedback] },
    ]);
    expect(deleteWebGLResource).toHaveBeenCalledWith(handle);
  });

  test('resizeCanvas updates the wrapper and the canvas and sets the viewport', () => {
    const { drawState, glw } = setup();

    drawState.resizeCanvas(640, 480);

    expect(glw.width).toBe(640);
    expect(glw.height).toBe(480);
    expect(glw.canvas.width).toBe(640);
    expect(glw.canvas.height).toBe(480);
    expect(glw.setViewportAsVector4).toHaveBeenCalledTimes(1);
  });

  test('switchDepthTest enables and disables the depth test', () => {
    const { drawState, methods } = setup();

    drawState.switchDepthTest(true);
    drawState.switchDepthTest(false);

    expect(methods('enable')).toEqual([{ method: 'enable', args: [GL.DEPTH_TEST] }]);
    expect(methods('disable')).toEqual([{ method: 'disable', args: [GL.DEPTH_TEST] }]);
  });
});

describe('WebGLDrawState texture bindings', () => {
  test('binds the textures, the samplers and the arrays of the resource map', () => {
    const { drawState, methods, resources } = setup();
    const texture = { id: 'texture' };
    const cube = { id: 'cube' };
    const array = { id: 'array' };
    const sampler = { id: 'sampler' };
    resources.set(1, texture as WebGLResource);
    resources.set(2, cube as WebGLResource);
    resources.set(3, array as WebGLResource);
    resources.set(4, sampler as WebGLResource);

    drawState.bindTexture2D(0, 1);
    drawState.bindTextureSampler(1, 4);
    drawState.bindTextureCube(2, 2);
    drawState.bindTexture2DArray(3, 3);

    expect(methods('bindTexture2D')).toEqual([{ method: 'bindTexture2D', args: [0, texture] }]);
    expect(methods('bindTextureSampler')).toEqual([{ method: 'bindTextureSampler', args: [1, sampler] }]);
    expect(methods('bindTextureCube')).toEqual([{ method: 'bindTextureCube', args: [2, cube] }]);
    expect(methods('bindTexture2DArray')).toEqual([{ method: 'bindTexture2DArray', args: [3, array] }]);
  });

  test('unbinds the sampler with a null sampler for the -1 handle', () => {
    const { drawState, methods } = setup();

    drawState.bindTextureSampler(2, -1);

    expect(methods('bindTextureSampler')).toEqual([{ method: 'bindTextureSampler', args: [2, null] }]);
  });
});
