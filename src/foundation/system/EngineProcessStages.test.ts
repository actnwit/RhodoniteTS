import { describe, expect, test, vi } from 'vitest';
import { WebGLFrameRenderer } from '../../webgl/frame/WebGLFrameRenderer';
import { WebGpuFrameRenderer } from '../../webgpu/frame/WebGpuFrameRenderer';
import { createCameraEntity } from '../components/Camera/createCameraEntity';
import { TransformComponent } from '../components/Transform/TransformComponent';
import { ProcessStage } from '../definitions/ProcessStage';
import { RenderBackend } from '../definitions/RenderBackend';
import { Vector3 } from '../math/Vector3';
import { Expression } from '../renderer/Expression';
import { Frame } from '../renderer/Frame';
import type { FrameRenderer } from '../renderer/FrameRenderer';
import { Engine } from './Engine';

/** Records the frames it renders; each frame advances the tick count by 3. */
class FakeFrameRenderer implements FrameRenderer {
  requiresNonRenderStages = false;
  renders: { expressions: Expression[]; renderPassTickCount: number }[] = [];
  isGpuTimerSupported = true;
  lastGpuTimeMilliseconds = 1.5;
  lastPassGpuTimesMilliseconds = new Map([['pass', 1.5]]);
  beginGpuTimer = vi.fn();
  endGpuTimer = vi.fn();
  destroy = vi.fn();

  render(expressions: Expression[], renderPassTickCount: number): number {
    this.renders.push({ expressions, renderPassTickCount });
    return renderPassTickCount + 3;
  }
}

/**
 * Creates an engine without a backend and gives it the fake frame renderer, which the backends would create in
 * Engine.init. The engine has a camera so that process() does not create one.
 */
async function createEngine(frameRenderer?: FrameRenderer) {
  const engine = await Engine.init({
    backend: RenderBackend.None,
    canvas: document.createElement('canvas'),
    notToDisplayRnInfoAtInit: true,
  });
  createCameraEntity(engine, true);
  (engine as unknown as { __frameRenderer?: FrameRenderer }).__frameRenderer = frameRenderer;
  return engine;
}

/** Counts how many times each stage ran for the TransformComponent. */
function spyOnStages() {
  const spy = vi.spyOn(TransformComponent, 'process');
  const countRuns = (stage: typeof ProcessStage.Logic) => spy.mock.calls.filter(call => call[2] === stage).length;
  return {
    countRuns,
    reset: () => spy.mockClear(),
    restore: () => spy.mockRestore(),
  };
}

describe('Engine.process stages', () => {
  test('hands the Render stage to the frame renderer with the running tick count', async () => {
    const frameRenderer = new FakeFrameRenderer();
    const engine = await createEngine(frameRenderer);
    const expressions = [new Expression()];
    const frame = new Frame();
    frame.addExpression(expressions[0]);

    engine.process(expressions);
    engine.process(frame);

    expect(frameRenderer.renders).toEqual([
      { expressions, renderPassTickCount: 0 },
      { expressions: frame.expressions, renderPassTickCount: 3 },
    ]);
  });

  test('skips the Load and Logic stages until a component changes', async () => {
    const engine = await createEngine(new FakeFrameRenderer());
    const stages = spyOnStages();
    try {
      engine.process([]);
      expect(stages.countRuns(ProcessStage.Load)).toBe(1);
      expect(stages.countRuns(ProcessStage.Logic)).toBe(1);

      stages.reset();
      engine.process([]);
      expect(stages.countRuns(ProcessStage.Load)).toBe(0);
      expect(stages.countRuns(ProcessStage.Logic)).toBe(0);

      engine.entityRepository._getEntities()[0].tryToGetTransform()!.localPosition = Vector3.fromCopy3(1, 2, 3);
      engine.process([]);
      expect(stages.countRuns(ProcessStage.Load)).toBe(1);
      expect(stages.countRuns(ProcessStage.Logic)).toBe(1);
    } finally {
      stages.restore();
    }
  });

  test('runs the Load and Logic stages on every frame while the frame renderer requires them', async () => {
    const frameRenderer = new FakeFrameRenderer();
    frameRenderer.requiresNonRenderStages = true;
    const engine = await createEngine(frameRenderer);
    const stages = spyOnStages();
    try {
      engine.process([]);
      engine.process([]);
      expect(stages.countRuns(ProcessStage.Logic)).toBe(2);
    } finally {
      stages.restore();
    }
  });

  test('renders nothing without a frame renderer (RenderBackend.None)', async () => {
    const engine = await createEngine(undefined);
    const stages = spyOnStages();
    try {
      engine.process([new Expression()]);
      expect(stages.countRuns(ProcessStage.Logic)).toBe(1);
      expect(stages.countRuns(ProcessStage.Render)).toBe(0);
    } finally {
      stages.restore();
    }
  });
});

describe('Engine GPU timer', () => {
  test('measures through the frame renderer only while it is enabled', async () => {
    const frameRenderer = new FakeFrameRenderer();
    const engine = await createEngine(frameRenderer);

    engine.process([]);
    expect(frameRenderer.beginGpuTimer).not.toHaveBeenCalled();
    expect(engine.gpuTimeMilliseconds).toBeUndefined();
    expect(engine.gpuPassTimesMilliseconds).toBeUndefined();
    expect(engine.isGpuTimerSupported).toBe(true);

    engine.gpuTimerEnabled = true;
    engine.process([]);
    expect(frameRenderer.beginGpuTimer).toHaveBeenCalledTimes(1);
    expect(frameRenderer.endGpuTimer).toHaveBeenCalledTimes(1);
    expect(engine.gpuTimeMilliseconds).toBe(1.5);
    expect(engine.gpuPassTimesMilliseconds).toBe(frameRenderer.lastPassGpuTimesMilliseconds);
  });

  test('is unsupported without a frame renderer', async () => {
    const engine = await createEngine(undefined);
    engine.gpuTimerEnabled = true;
    expect(engine.isGpuTimerSupported).toBe(false);
    expect(engine.gpuTimeMilliseconds).toBeUndefined();
  });
});

describe('backend frame renderers', () => {
  test('WebGPU requires the Load and Logic stages until the render bundles can be reused', () => {
    const engineState = { webgpuRenderBundleMode: false };
    const frameRenderer = new WebGpuFrameRenderer({ engineState } as unknown as Engine);
    expect(frameRenderer.requiresNonRenderStages).toBe(true);
    engineState.webgpuRenderBundleMode = true;
    expect(frameRenderer.requiresNonRenderStages).toBe(false);
  });

  test('WebGL2 never requires them', () => {
    expect(new WebGLFrameRenderer({} as Engine).requiresNonRenderStages).toBe(false);
  });
});
