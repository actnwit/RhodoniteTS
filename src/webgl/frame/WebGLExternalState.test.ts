import { afterEach, describe, expect, test, vi } from 'vitest';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import { WebGLExternalState } from './WebGLExternalState';

const GL = {
  TEXTURE0: 0x84c0,
  TEXTURE_2D: 0x0de1,
  MAX_COMBINED_TEXTURE_IMAGE_UNITS: 0x8b4d,
  TEXTURE_BINDING_2D: 0x8069,
  SAMPLER_BINDING: 0x8919,
  ACTIVE_TEXTURE: 0x84e0,
  VERTEX_ARRAY_BINDING: 0x85b5,
  ARRAY_BUFFER_BINDING: 0x8894,
  ELEMENT_ARRAY_BUFFER_BINDING: 0x8895,
  CURRENT_PROGRAM: 0x8b8d,
  ARRAY_BUFFER: 0x8892,
  ELEMENT_ARRAY_BUFFER: 0x8893,
};

/** Creates the module over a fake WebGL2 context with two texture units. */
function setup() {
  const calls: { method: string; args: unknown[] }[] = [];
  let activeUnit = 0;
  const textures = [{ id: 'texture0' }, { id: 'texture1' }];
  const samplers = [{ id: 'sampler0' }, { id: 'sampler1' }];
  const vao = { id: 'vao' };
  const arrayBuffer = { id: 'arrayBuffer' };
  const elementArrayBuffer = { id: 'elementArrayBuffer' };
  const program = { id: 'program' };

  const getParameter = (parameter: number) => {
    switch (parameter) {
      case GL.MAX_COMBINED_TEXTURE_IMAGE_UNITS:
        return 2;
      case GL.TEXTURE_BINDING_2D:
        return textures[activeUnit];
      case GL.SAMPLER_BINDING:
        return samplers[activeUnit];
      case GL.ACTIVE_TEXTURE:
        return GL.TEXTURE0 + activeUnit;
      case GL.VERTEX_ARRAY_BINDING:
        return vao;
      case GL.ARRAY_BUFFER_BINDING:
        return arrayBuffer;
      case GL.ELEMENT_ARRAY_BUFFER_BINDING:
        return elementArrayBuffer;
      case GL.CURRENT_PROGRAM:
        return program;
      default:
        return null;
    }
  };
  const gl = new Proxy(
    {
      ...GL,
      getParameter,
      activeTexture: (unit: number) => {
        activeUnit = unit - GL.TEXTURE0;
        calls.push({ method: 'activeTexture', args: [unit] });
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
  const glw = { getRawContextAsWebGL2: () => gl } as unknown as WebGLContextWrapper;
  const externalState = new WebGLExternalState({ getContextWrapper: () => glw });
  const methods = (name: string) => calls.filter(call => call.method === name);
  return { externalState, gl, methods, textures, samplers, vao, arrayBuffer, elementArrayBuffer, program };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('WebGLExternalState', () => {
  test('reads back the texture bindings, the buffers and the program of every texture unit', () => {
    const { externalState, textures, samplers, vao, arrayBuffer, elementArrayBuffer, program } = setup();

    const state = externalState.getCurrentTexture2DBindingsForEffekseer();

    expect(state.textureBindings).toEqual([
      { texture2D: textures[0], sampler: samplers[0] },
      { texture2D: textures[1], sampler: samplers[1] },
    ]);
    expect(state.activeTexture).toBe(GL.TEXTURE0 + 1);
    expect(state.vertexArray).toBe(vao);
    expect(state.arrayBuffer).toBe(arrayBuffer);
    expect(state.elementArrayBuffer).toBe(elementArrayBuffer);
    expect(state.currentProgram).toBe(program);
  });

  test('restores the saved state and marks the program as changed', () => {
    const { externalState, gl, methods, textures, samplers, vao, arrayBuffer, elementArrayBuffer, program } = setup();

    externalState.restoreTexture2DBindingsForEffekseer({
      textureBindings: [
        { texture2D: textures[0], sampler: samplers[0] },
        { texture2D: textures[1], sampler: samplers[1] },
      ],
      activeTexture: GL.TEXTURE0,
      vertexArray: vao,
      arrayBuffer,
      elementArrayBuffer,
      currentProgram: program,
    });

    expect(methods('activeTexture').map(call => call.args[0])).toEqual([GL.TEXTURE0, GL.TEXTURE0 + 1, GL.TEXTURE0]);
    expect(methods('bindTexture').map(call => call.args)).toEqual([
      [GL.TEXTURE_2D, textures[0]],
      [GL.TEXTURE_2D, textures[1]],
    ]);
    expect(methods('bindSampler').map(call => call.args)).toEqual([
      [0, samplers[0]],
      [1, samplers[1]],
    ]);
    expect(methods('bindVertexArray')).toEqual([{ method: 'bindVertexArray', args: [vao] }]);
    expect(methods('bindBuffer').map(call => call.args)).toEqual([
      [GL.ARRAY_BUFFER, arrayBuffer],
      [GL.ELEMENT_ARRAY_BUFFER, elementArrayBuffer],
    ]);
    expect(methods('useProgram')).toEqual([{ method: 'useProgram', args: [program] }]);
    expect((gl as any).__changedProgram).toBe(true);
  });

  test('setWebGLStateToDefaultForEffekseer does not touch the raw state', () => {
    const { externalState, methods } = setup();

    externalState.setWebGLStateToDefaultForEffekseer();

    expect(methods('bindTexture')).toHaveLength(0);
    expect(methods('bindSampler')).toHaveLength(0);
    expect(methods('useProgram')).toHaveLength(0);
  });

  test('unbindTextureSamplers clears the sampler of every texture unit', () => {
    const { externalState, methods } = setup();

    externalState.unbindTextureSamplers();

    expect(methods('bindSampler').map(call => call.args)).toEqual([
      [0, null],
      [1, null],
    ]);
  });
});
