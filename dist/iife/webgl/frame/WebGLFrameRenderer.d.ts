import type { Expression } from '../../foundation/renderer/Expression';
import type { FrameRenderer } from '../../foundation/renderer/FrameRenderer';
import type { Engine } from '../../foundation/system/Engine';
/**
 * Runs the Render stage of `Engine.process` with WebGL2.
 *
 * @internal
 */
export declare class WebGLFrameRenderer implements FrameRenderer {
    private __engine;
    private __gpuTimer?;
    constructor(engine: Engine);
    get requiresNonRenderStages(): boolean;
    render(expressions: Expression[], renderPassTickCount: number): number;
    private __setViewportForNormalRendering;
    /**
     * Applies the pass's scissor rectangle for normal (non-XR) rendering.
     *
     * The scissor is a culling hint; XR/AR passes use their own viewports, so they
     * run without one.
     */
    private __setScissorForNormalRendering;
    private __bindFramebuffer;
    get isGpuTimerSupported(): boolean;
    get lastGpuTimeMilliseconds(): number | undefined;
    /** WebGL2 measures the whole frame only. */
    get lastPassGpuTimesMilliseconds(): undefined;
    beginGpuTimer(): void;
    endGpuTimer(): void;
    destroy(): void;
    private __getGpuTimer;
}
