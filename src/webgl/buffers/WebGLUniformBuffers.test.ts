import { afterEach, describe, expect, test, vi } from 'vitest';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import type { WebGLResource } from '../resources/WebGLResourceRepository';
import { WebGLUniformBuffers } from './WebGLUniformBuffers';

const GL = { UNIFORM_BUFFER: 0x8a11, DYNAMIC_DRAW: 0x88e8 };

/** Creates the module over a fake WebGL2 context that records its calls. */
function setup() {
  const calls: { method: string; args: unknown[] }[] = [];
  let nextBuffer = 0;
  const gl = new Proxy(
    {
      ...GL,
      createBuffer: () => ({ id: `buffer#${++nextBuffer}` }),
      getUniformBlockIndex: (_program: unknown, name: string) => (name === 'UniformMorphOffsets' ? 0 : 1),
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
  const glw = {
    getRawContext: () => gl,
    getRawContextAsWebGL2: () => gl,
    getMaxConventionUniformBlocks: () => 2,
    getAlignedMaxUniformBlockSize: () => 16,
  } as unknown as WebGLContextWrapper;

  const resources = new Map<number, WebGLResource>();
  let nextHandle = 0;
  const deleteWebGLResource = vi.fn((handle: number) => resources.delete(handle));
  const uniformBuffers = new WebGLUniformBuffers({
    getContextWrapper: () => glw,
    registerResource: obj => {
      resources.set(++nextHandle, obj);
      return nextHandle;
    },
    getWebGLResource: handle => resources.get(handle) ?? null,
    deleteWebGLResource,
  });
  const methods = (name: string) => calls.filter(call => call.method === name);
  return { uniformBuffers, methods, resources, deleteWebGLResource };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('WebGLUniformBuffers', () => {
  test('createUniformBufferWithBufferView creates the buffer and registers it', () => {
    const { uniformBuffers, methods, resources } = setup();
    const data = new Float32Array([1, 2, 3, 4]);

    const handle = uniformBuffers.createUniformBufferWithBufferView(data);

    expect(handle).toBe(1);
    const buffer = resources.get(1)!;
    expect(methods('bindBuffer')).toEqual([
      { method: 'bindBuffer', args: [GL.UNIFORM_BUFFER, buffer] },
      { method: 'bindBuffer', args: [GL.UNIFORM_BUFFER, null] },
    ]);
    expect(methods('bufferData')).toEqual([{ method: 'bufferData', args: [GL.UNIFORM_BUFFER, data, GL.DYNAMIC_DRAW] }]);
  });

  test('updateUniformBuffer uploads the sub data of the bound buffer', () => {
    const { uniformBuffers, methods, resources } = setup();
    const handle = uniformBuffers.createUniformBufferWithBufferView(new Float32Array(4));
    const data = new Float32Array([5, 6]);

    uniformBuffers.updateUniformBuffer(handle, data, 2, 2);

    expect(methods('bufferSubData')).toEqual([{ method: 'bufferSubData', args: [GL.UNIFORM_BUFFER, 0, data, 2, 2] }]);
    const buffer = resources.get(handle);
    expect(methods('bindBuffer').map(call => call.args[1])).toEqual([buffer, null, buffer, null]);
  });

  test('deleteUniformBuffer deletes the buffer and forgets the handle', () => {
    const { uniformBuffers, methods, resources, deleteWebGLResource } = setup();
    const handle = uniformBuffers.createUniformBufferWithBufferView(new Float32Array(4));
    const buffer = resources.get(handle);

    uniformBuffers.deleteUniformBuffer(handle);

    expect(methods('deleteBuffer')).toEqual([{ method: 'deleteBuffer', args: [buffer] }]);
    expect(deleteWebGLResource).toHaveBeenCalledWith(handle);
  });

  test('setupUniformBufferDataArea allocates the shared block area and binds every block', () => {
    const { uniformBuffers, methods } = setup();
    const initial = new Float32Array([1, 2, 3, 4]);

    const handle = uniformBuffers.setupUniformBufferDataArea(initial);

    expect(handle).toBe(1);
    // 2 convention blocks of 16 bytes: a Float32Array of 8 elements.
    const uploaded = methods('bufferData')[0].args[1] as Float32Array;
    expect(Array.from(uploaded)).toEqual([1, 2, 3, 4, 0, 0, 0, 0]);
    expect(methods('bindBufferRange').map(call => call.args)).toEqual([
      [GL.UNIFORM_BUFFER, 0, expect.anything(), 0, 16],
      [GL.UNIFORM_BUFFER, 1, expect.anything(), 16, 16],
    ]);
  });

  test('binds the morph buffers to the convention blocks, with or without the shader program', () => {
    const { uniformBuffers, methods, resources } = setup();
    const programUid = 1;
    resources.set(programUid, { id: 'program' });
    const offsets = uniformBuffers.createUniformBufferWithBufferView(new Float32Array(4));
    const weights = uniformBuffers.createUniformBufferWithBufferView(new Float32Array(4));

    uniformBuffers.setUniformBlockBindingForMorphOffsetsAndWeights(programUid, offsets, weights);

    const program = resources.get(programUid);
    expect(methods('uniformBlockBinding').map(call => call.args)).toEqual([
      [program, 0, 0],
      [program, 1, 1],
    ]);
    expect(methods('bindBufferBase').map(call => call.args)).toEqual([
      [GL.UNIFORM_BUFFER, 0, resources.get(offsets)],
      [GL.UNIFORM_BUFFER, 1, resources.get(weights)],
    ]);

    const bindingsBefore = methods('bindBufferBase').length;
    uniformBuffers.setUniformBlockBindingForMorphOffsetsAndWeightsWithoutShaderProgram(offsets, weights);
    expect(methods('bindBufferBase')).toHaveLength(bindingsBefore + 2);
  });
});
