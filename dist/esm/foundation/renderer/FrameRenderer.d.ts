import type { Expression } from './Expression';
/**
 * Runs the Render stage of `Engine.process` for one graphics backend, and measures its GPU time.
 *
 * @remarks
 * `Engine.process` runs the Load and Logic stages itself, the same way for every backend, and hands the
 * Render stage to the frame renderer of the backend it was initialized with (`WebGLFrameRenderer` or
 * `WebGpuFrameRenderer`, provided by the backend modules). An engine without a backend
 * (`RenderBackend.None`) has no frame renderer and renders nothing.
 *
 * @internal
 */
export interface FrameRenderer {
    /**
     * Whether the Load and Logic stages must run in this frame even when no component changed.
     * WebGPU needs them until its render bundles can be reused (see `EngineState.webgpuRenderBundleMode`).
     */
    readonly requiresNonRenderStages: boolean;
    /**
     * Renders the render passes of the expressions.
     *
     * @param expressions - The expressions to render, in order
     * @param renderPassTickCount - The tick count of the first render pass of this frame
     * @returns The tick count after the last render pass of this frame
     */
    render(expressions: Expression[], renderPassTickCount: number): number;
    /** Whether the GPU time can be measured in this environment. */
    readonly isGpuTimerSupported: boolean;
    /** The GPU time of the latest measured frame, in milliseconds. See `Engine.gpuTimeMilliseconds`. */
    readonly lastGpuTimeMilliseconds: number | undefined;
    /**
     * The GPU time of each pass of the latest measured frame, in milliseconds.
     * See `Engine.gpuPassTimesMilliseconds`.
     */
    readonly lastPassGpuTimesMilliseconds: ReadonlyMap<string, number> | undefined;
    /** Starts measuring the GPU time of a frame. */
    beginGpuTimer(): void;
    /** Stops measuring the GPU time of a frame. */
    endGpuTimer(): void;
    /** Releases the resources of the frame renderer. */
    destroy(): void;
}
