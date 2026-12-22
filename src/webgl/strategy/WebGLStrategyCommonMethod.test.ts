import { describe, expect, test, vi } from 'vitest';
import type { Material } from '../../foundation/materials/core/Material';
import {
  type DepthCompare,
  MaterialRenderState,
  type StencilState,
} from '../../foundation/materials/core/MaterialRenderState';
import type { Engine } from '../../foundation/system/Engine';
import {
  GL_ALWAYS,
  GL_EQUAL,
  GL_GREATER,
  GL_KEEP,
  GL_LESS,
  GL_REPLACE,
  GL_STENCIL_TEST,
} from '../../types/WebGLConstants';
import WebGLStrategyCommonMethod, { _cleanupWebGLStatesCacheForEngine } from './WebGLStrategyCommonMethod';

let nextEngineUid = 1000;

/** A fake engine (only its uid keys the state cache) and a WebGL context that records the depth calls. */
function setup() {
  const engine = { objectUID: nextEngineUid++ } as unknown as Engine;
  const gl = { LESS: GL_LESS, depthMask: vi.fn(), depthFunc: vi.fn() } as unknown as WebGLRenderingContext & {
    depthMask: ReturnType<typeof vi.fn>;
    depthFunc: ReturnType<typeof vi.fn>;
  };
  return { engine, gl };
}

const materialWith = (depthCompare: DepthCompare, depthWrite: boolean) =>
  ({ renderState: { depthCompare, depthWrite } }) as unknown as Material;

describe('WebGLStrategyCommonMethod depth state', () => {
  test("combines the depth writes a pass allows with the material's, and applies only changes", () => {
    const { engine, gl } = setup();
    const writing = materialWith('less', true);
    const notWriting = materialWith('less', false);

    WebGLStrategyCommonMethod.setDepthWriteAllowed(engine, true);
    WebGLStrategyCommonMethod.setDepthState(engine, writing, gl);
    WebGLStrategyCommonMethod.setDepthState(engine, writing, gl);
    WebGLStrategyCommonMethod.setDepthState(engine, notWriting, gl);
    expect(gl.depthMask.mock.calls).toEqual([[true], [false]]);
    expect(gl.depthFunc.mock.calls).toEqual([[GL_LESS]]);

    // A queue that writes no depth (the blend queue, or a pass with depthWriteMask = false) wins.
    gl.depthMask.mockClear();
    WebGLStrategyCommonMethod.setDepthWriteAllowed(engine, false);
    WebGLStrategyCommonMethod.setDepthState(engine, writing, gl);
    expect(gl.depthMask.mock.calls).toEqual([[false]]);
    _cleanupWebGLStatesCacheForEngine(engine);
  });

  test("applies the material's depth function", () => {
    const { engine, gl } = setup();
    WebGLStrategyCommonMethod.setDepthWriteAllowed(engine, true);
    WebGLStrategyCommonMethod.setDepthState(engine, materialWith('always', true), gl);
    WebGLStrategyCommonMethod.setDepthState(engine, materialWith('greater', true), gl);
    WebGLStrategyCommonMethod.setDepthState(engine, materialWith('greater', true), gl);
    expect(gl.depthFunc.mock.calls).toEqual([[GL_ALWAYS], [GL_GREATER]]);
    _cleanupWebGLStatesCacheForEngine(engine);
  });

  test('applies the state again after a queue change, and restores the defaults at the end of a pass', () => {
    const { engine, gl } = setup();
    const material = materialWith('greater', false);
    WebGLStrategyCommonMethod.setDepthWriteAllowed(engine, true);
    WebGLStrategyCommonMethod.setDepthState(engine, material, gl);
    // Other code may have changed the context in between: the next draw applies its state again.
    WebGLStrategyCommonMethod.setDepthWriteAllowed(engine, true);
    WebGLStrategyCommonMethod.setDepthState(engine, material, gl);
    expect(gl.depthMask.mock.calls).toEqual([[false], [false]]);
    expect(gl.depthFunc.mock.calls).toEqual([[GL_GREATER], [GL_GREATER]]);

    WebGLStrategyCommonMethod.resetDepthState(engine, gl);
    expect(gl.depthMask).toHaveBeenLastCalledWith(true);
    expect(gl.depthFunc).toHaveBeenLastCalledWith(GL_LESS);
    WebGLStrategyCommonMethod.setDepthState(engine, material, gl);
    expect(gl.depthMask).toHaveBeenLastCalledWith(false);
    expect(gl.depthFunc).toHaveBeenLastCalledWith(GL_GREATER);
    _cleanupWebGLStatesCacheForEngine(engine);
  });
});

describe('WebGLStrategyCommonMethod stencil state', () => {
  /** A WebGL context that records the stencil calls. */
  function stencilGl() {
    const calls: unknown[][] = [];
    const record =
      (name: string) =>
      (...args: unknown[]) =>
        calls.push([name, ...args]);
    const gl = {
      STENCIL_TEST: GL_STENCIL_TEST,
      enable: record('enable'),
      disable: record('disable'),
      stencilFunc: record('stencilFunc'),
      stencilOp: record('stencilOp'),
      stencilMask: record('stencilMask'),
    } as unknown as WebGLRenderingContext;
    return { gl, calls };
  }

  /** A material with the given stencil (its key id is what the state cache compares). */
  function materialWithStencil(stencil: Partial<StencilState>) {
    const renderState = new MaterialRenderState({ _onRenderStateChanged() {} });
    renderState.stencil = stencil;
    return { renderState } as unknown as Material;
  }

  test("applies a material's stencil with the pass's reference, and only when it changes", () => {
    const { engine } = setup();
    const { gl, calls } = stencilGl();
    const mask = materialWithStencil({ passOp: 'replace', writeMask: 0x0f });
    const masked = materialWithStencil({ compare: 'equal', readMask: 0x03 });
    WebGLStrategyCommonMethod.setStencilReference(engine, 2);
    WebGLStrategyCommonMethod.setStencilState(engine, mask, gl);
    WebGLStrategyCommonMethod.setStencilState(engine, mask, gl);
    expect(calls).toEqual([
      ['enable', GL_STENCIL_TEST],
      ['stencilFunc', GL_ALWAYS, 2, 0xff],
      ['stencilOp', GL_KEEP, GL_KEEP, GL_REPLACE],
      ['stencilMask', 0x0f],
    ]);
    calls.length = 0;
    WebGLStrategyCommonMethod.setStencilState(engine, masked, gl);
    expect(calls).toEqual([
      ['enable', GL_STENCIL_TEST],
      ['stencilFunc', GL_EQUAL, 2, 0x03],
      ['stencilOp', GL_KEEP, GL_KEEP, GL_KEEP],
      ['stencilMask', 0xff],
    ]);
    calls.length = 0;
    // A new reference applies the state again.
    WebGLStrategyCommonMethod.setStencilReference(engine, 5);
    WebGLStrategyCommonMethod.setStencilState(engine, masked, gl);
    expect(calls[1]).toEqual(['stencilFunc', GL_EQUAL, 5, 0x03]);
    _cleanupWebGLStatesCacheForEngine(engine);
  });

  test('disables the stencil test for a material without stencil and restores the defaults at the end of a pass', () => {
    const { engine } = setup();
    const { gl, calls } = stencilGl();
    const plain = materialWithStencil({});
    const mask = materialWithStencil({ passOp: 'invert', writeMask: 1 });
    WebGLStrategyCommonMethod.setStencilState(engine, mask, gl);
    calls.length = 0;
    WebGLStrategyCommonMethod.setStencilState(engine, plain, gl);
    WebGLStrategyCommonMethod.setStencilState(engine, plain, gl);
    expect(calls).toEqual([
      ['disable', GL_STENCIL_TEST],
      ['stencilMask', 0xff],
    ]);
    WebGLStrategyCommonMethod.setStencilReference(engine, 3);
    WebGLStrategyCommonMethod.setStencilState(engine, mask, gl);
    calls.length = 0;
    // The reset disables the test, lets a clear write every bit, and goes back to the reference 0.
    WebGLStrategyCommonMethod.resetStencilState(engine, gl);
    WebGLStrategyCommonMethod.resetStencilState(engine, gl);
    expect(calls).toEqual([
      ['disable', GL_STENCIL_TEST],
      ['stencilMask', 0xff],
    ]);
    calls.length = 0;
    WebGLStrategyCommonMethod.setStencilState(engine, mask, gl);
    expect(calls[1]).toEqual(['stencilFunc', GL_ALWAYS, 0, 0xff]);
    _cleanupWebGLStatesCacheForEngine(engine);
  });
});
