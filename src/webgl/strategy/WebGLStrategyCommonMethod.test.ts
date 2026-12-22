import { describe, expect, test, vi } from 'vitest';
import type { Material } from '../../foundation/materials/core/Material';
import type { DepthCompare } from '../../foundation/materials/core/MaterialRenderState';
import type { Engine } from '../../foundation/system/Engine';
import { GL_ALWAYS, GL_GREATER, GL_LESS } from '../../types/WebGLConstants';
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
