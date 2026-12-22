import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import { WebGLStrategyWebGL2 } from './WebGLStrategyWebGL2';

const commonMethodMocks = vi.hoisted(() => ({
  setDepthWriteAllowed: vi.fn(),
  resetDepthState: vi.fn(),
  setStencilReference: vi.fn(),
  resetStencilState: vi.fn(),
  isVrMainPass: vi.fn(() => false),
  getDisplayCount: vi.fn(() => 1),
}));

vi.mock('./WebGLStrategyCommonMethod', () => ({ default: commonMethodMocks, setupShaderProgram: vi.fn() }));

/**
 * A strategy over a fake engine whose batch renderer records, for each queue it draws, the depth writes allowed by the
 * latest `setDepthWriteAllowed`.
 */
function setup() {
  const allowedPerQueue: boolean[] = [];
  const strategy = Object.create(WebGLStrategyWebGL2.prototype) as any;
  strategy.__engine = {
    webglResourceRepository: { currentWebGLContextWrapper: { getRawContextAsWebGL2: () => ({}) } },
    _webXRSystemIfEnabled: undefined,
  };
  strategy.__uploader = { uploadInstanceTables: vi.fn() };
  strategy.__batchRenderer = {
    renderBucket: vi.fn(() => {
      const calls = commonMethodMocks.setDepthWriteAllowed.mock.calls;
      allowedPerQueue.push(calls[calls.length - 1][1]);
      return true;
    }),
  };
  strategy.dettachVertexData = vi.fn();
  return { strategy: strategy as WebGLStrategyWebGL2, allowedPerQueue };
}

function renderPass(depthWriteMask: boolean, toRenderOpaque: boolean) {
  return {
    isBufferLessRenderingMode: () => false,
    _lastPrimitiveUids: [],
    _lastPrimitives: [],
    depthWriteMask,
    stencilReference: 0,
    _toRenderOpaquePrimitives: toRenderOpaque,
    _toRenderTranslucentPrimitives: true,
    _toRenderBlendWithZWritePrimitives: true,
    _toRenderBlendWithoutZWritePrimitives: true,
    _lastOpaqueIndex: -1,
    _lastTranslucentIndex: -1,
    _lastBlendWithZWriteIndex: -1,
    _lastBlendWithoutZWriteIndex: -1,
  } as unknown as RenderPass;
}

describe('WebGLStrategyWebGL2.common_$render', () => {
  beforeEach(() => {
    commonMethodMocks.setDepthWriteAllowed.mockClear();
  });

  test('allows depth writes in the queues before the blend queue without depth writes', () => {
    const { strategy, allowedPerQueue } = setup();
    strategy.common_$render([], renderPass(true, true), 0, 0);
    // Opaque, translucent, blend with depth writes, blend without depth writes.
    expect(allowedPerQueue).toEqual([true, true, true, false]);
  });

  test('denies depth writes in every queue of a pass without a depth write mask', () => {
    for (const toRenderOpaque of [true, false]) {
      const { strategy, allowedPerQueue } = setup();
      strategy.common_$render([], renderPass(false, toRenderOpaque), 0, 0);
      expect(allowedPerQueue).toEqual(toRenderOpaque ? [false, false, false, false] : [false, false, false]);
    }
  });
});
