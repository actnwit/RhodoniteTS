import type { Expression } from '../../foundation/renderer/Expression';
import type { FrameRenderer } from '../../foundation/renderer/FrameRenderer';
import type { Engine } from '../../foundation/system/Engine';
/**
 * Runs the Render stage of `Engine.process` with WebGPU.
 *
 * @internal
 */
export declare class WebGpuFrameRenderer implements FrameRenderer {
    private __engine;
    constructor(engine: Engine);
    /** The Load and Logic stages run on every frame until the render bundles can be reused. */
    get requiresNonRenderStages(): boolean;
    render(expressions: Expression[], renderPassTickCount: number): number;
    private __processRenderPass;
    private __renderDeferredEffekseerEffectsAfterResolve;
    private __renderMeshes;
    get isGpuTimerSupported(): boolean;
    get lastGpuTimeMilliseconds(): number | undefined;
    get lastPassGpuTimesMilliseconds(): ReadonlyMap<string, number> | undefined;
    beginGpuTimer(): void;
    endGpuTimer(): void;
    /** The GPU timer belongs to the resource repository, which the engine cleans up. */
    destroy(): void;
}
