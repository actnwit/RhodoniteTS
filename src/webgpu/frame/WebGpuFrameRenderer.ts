import type { EffekseerComponent } from '../../effekseer/EffekseerComponent';
import { MeshRendererComponent } from '../../foundation/components/MeshRenderer/MeshRendererComponent';
import { WellKnownComponentTIDs } from '../../foundation/components/WellKnownComponentTIDs';
import type { Expression } from '../../foundation/renderer/Expression';
import type { FrameRenderer } from '../../foundation/renderer/FrameRenderer';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import type { PrimitiveUID } from '../../types/CommonTypes';
import type { WebGpuResourceRepository } from '../resources/WebGpuResourceRepository';

type WebGPUExternalRenderPassOptions = { colorFormat?: GPUTextureFormat; depthFormat?: GPUTextureFormat };

type DeferredEffekseerWebGPURenderJob = {
  renderPass: RenderPass;
  displayIdx: number;
  renderPassOptions?: WebGPUExternalRenderPassOptions;
  effekseerComponents: EffekseerComponent[];
};

/**
 * Runs the Render stage of `Engine.process` with WebGPU.
 *
 * @internal
 */
export class WebGpuFrameRenderer implements FrameRenderer {
  private __engine: Engine;

  constructor(engine: Engine) {
    this.__engine = engine;
  }

  /** The Load and Logic stages run on every frame until the render bundles can be reused. */
  get requiresNonRenderStages(): boolean {
    return !this.__engine.engineState.webgpuRenderBundleMode;
  }

  render(expressions: Expression[], renderPassTickCount: number): number {
    const engine = this.__engine;
    const webGpuResourceRepository = engine.webGpuResourceRepository;
    const webxrSystem = engine._webXRSystemIfEnabled;
    let tickCount = renderPassTickCount;

    // The light lists must be written before the strategy uploads the GPU instance data in prerender.
    engine.lightClusterSystem.update(expressions);
    MeshRendererComponent.common_$prerender(engine);
    const isWebXRMode = webxrSystem?.isWebXRMode ?? false;
    const isMultiView = webxrSystem?.isMultiView() ?? false;
    const xrPose = engine.engineState.xrPoseWebGPU;
    const displayCount = isWebXRMode && !isMultiView && xrPose != null ? xrPose.views.length : 1;
    // Effekseer is rarely used. Detect it once per frame so the per-pass
    // code can skip entity scans, job arrays and the deferred-render call.
    const hasAnyEffekseerComponents = engine.componentRepository.hasAnyComponent(
      WellKnownComponentTIDs.EffekseerComponentTID
    );
    // The maps only exist to share sorting work between the eyes in stereo
    // rendering. Allocating them for the common single-display case costs
    // two Map allocations on every frame.
    const isMultiDisplay = displayCount > 1;
    const renderPassTickCountMap = isMultiDisplay ? new Map<number, number>() : undefined;
    const primitiveUidsMap = isMultiDisplay ? new Map<number, PrimitiveUID[]>() : undefined;

    for (let displayIdx = 0; displayIdx < displayCount; displayIdx++) {
      const deferredEffekseerRenderJobs: DeferredEffekseerWebGPURenderJob[] | undefined = hasAnyEffekseerComponents
        ? []
        : undefined;
      let renderedEffekseerEffectsInDisplay = false;
      for (const exp of expressions) {
        for (const renderPass of exp.renderPasses) {
          const renderPassUid = renderPass.renderPassUID;
          let renderPassTickCount = renderPassTickCountMap?.get(renderPassUid);
          let primitiveUids: PrimitiveUID[];
          if (renderPassTickCount === undefined) {
            renderPassTickCount = tickCount;
            renderPass._isChangedSortRenderResult = false;
            primitiveUids = MeshRendererComponent.sort_$render(engine, renderPass);
            if (renderPassTickCountMap != null) {
              renderPassTickCountMap.set(renderPassUid, renderPassTickCount);
              primitiveUidsMap!.set(renderPassUid, primitiveUids);
            }
          } else {
            primitiveUids = primitiveUidsMap!.get(renderPassUid)!;
          }

          const renderedEffekseerEffects = this.__processRenderPass({
            webGpuResourceRepository,
            renderPass,
            renderPassTickCount,
            primitiveUids,
            displayIdx,
            hasAnyEffekseerComponents,
            deferredEffekseerRenderJobs,
          });
          renderedEffekseerEffectsInDisplay ||= renderedEffekseerEffects;
          if (deferredEffekseerRenderJobs != null && deferredEffekseerRenderJobs.length > 0) {
            this.__renderDeferredEffekseerEffectsAfterResolve({
              webGpuResourceRepository,
              currentRenderPass: renderPass,
              deferredEffekseerRenderJobs,
              displayIdx,
            });
          }

          // advance tick count only after the final display has been processed
          if (displayIdx === displayCount - 1) {
            renderPassTickCountMap?.delete(renderPassUid);
            primitiveUidsMap?.delete(renderPassUid);
            tickCount++;
          }
        }
      }
      if (displayIdx < displayCount - 1 && renderedEffekseerEffectsInDisplay) {
        // Effekseer WebGPU updates camera matrices in backend GPU state while Rhodonite is still recording commands.
        // Submitting per eye prevents the right-eye update from being observed by left-eye draw commands.
        webGpuResourceRepository.flush();
      }
    }
    webGpuResourceRepository.flush();
    return tickCount;
  }

  private __processRenderPass({
    webGpuResourceRepository,
    renderPass,
    renderPassTickCount,
    primitiveUids,
    displayIdx,
    hasAnyEffekseerComponents,
    deferredEffekseerRenderJobs,
  }: {
    webGpuResourceRepository: WebGpuResourceRepository;
    renderPass: RenderPass;
    renderPassTickCount: number;
    primitiveUids: PrimitiveUID[];
    displayIdx: number;
    hasAnyEffekseerComponents: boolean;
    deferredEffekseerRenderJobs?: DeferredEffekseerWebGPURenderJob[];
  }): boolean {
    const engine = this.__engine;
    // Run pre-render hook per-eye (ensures per-view framebuffer adjustments)
    renderPass.doPreRender();

    // Scanning every entity for an EffekseerComponent costs a component lookup
    // per entity plus two array allocations per render pass (and per eye). Only
    // do it when this pass actually renders Effekseer effects and at least one
    // EffekseerComponent exists in the engine.
    let effekseerComponents: EffekseerComponent[] | undefined;
    if (hasAnyEffekseerComponents && renderPass.toRenderEffekseerEffects) {
      effekseerComponents = [];
      const entities = renderPass.entities;
      for (let i = 0; i < entities.length; i++) {
        const effekseerComponent = entities[i].tryToGetEffekseer();
        if (effekseerComponent != null) {
          effekseerComponents.push(effekseerComponent);
        }
      }
      if (effekseerComponents.length === 0) {
        effekseerComponents = undefined;
      }
    }
    const hasEffekseerEffects = effekseerComponents != null;
    const effekseerRenderPassOptions = hasEffekseerEffects
      ? webGpuResourceRepository.getEffekseerRenderPassOptions(engine, renderPass, displayIdx)
      : undefined;
    const shouldRenderEffekseerEffects = renderPass.toRenderEffekseerEffects && hasEffekseerEffects;
    const shouldDeferEffekseerEffects =
      shouldRenderEffekseerEffects && renderPass.getResolveFramebuffer() != null && deferredEffekseerRenderJobs != null;
    if (shouldRenderEffekseerEffects && effekseerRenderPassOptions != null) {
      for (const effekseerComponent of effekseerComponents!) {
        effekseerComponent.prepareWebGPURendering(effekseerRenderPassOptions);
      }
    }
    if (shouldDeferEffekseerEffects) {
      deferredEffekseerRenderJobs!.push({
        renderPass,
        displayIdx,
        renderPassOptions: effekseerRenderPassOptions,
        effekseerComponents: effekseerComponents!,
      });
    }

    // clear Framebuffer
    webGpuResourceRepository.clearFrameBuffer(engine, renderPass, displayIdx);

    this.__renderMeshes({
      webGpuResourceRepository,
      renderPass,
      renderPassTickCount,
      primitiveUids,
      displayIdx,
      shouldKeepRenderPassForEffekseer: shouldRenderEffekseerEffects && !shouldDeferEffekseerEffects,
    });

    if (shouldRenderEffekseerEffects && !shouldDeferEffekseerEffects) {
      const renderPassEncoder = webGpuResourceRepository.getOrCreateRenderPassEncoderForEffekseerExternalRendering(
        engine,
        renderPass,
        displayIdx
      );

      if (renderPassEncoder != null) {
        for (const effekseerComponent of effekseerComponents!) {
          effekseerComponent.$renderWebGPU(renderPassEncoder, effekseerRenderPassOptions, displayIdx);
        }
      }
      webGpuResourceRepository.endRenderPassEncoderForExternalRendering();
    }

    renderPass._copyResolve1ToResolve2WebGpu();
    renderPass.doPostRender();

    return shouldRenderEffekseerEffects;
  }

  private __renderDeferredEffekseerEffectsAfterResolve({
    webGpuResourceRepository,
    currentRenderPass,
    deferredEffekseerRenderJobs,
    displayIdx,
  }: {
    webGpuResourceRepository: WebGpuResourceRepository;
    currentRenderPass: RenderPass;
    deferredEffekseerRenderJobs: DeferredEffekseerWebGPURenderJob[];
    displayIdx: number;
  }) {
    if (deferredEffekseerRenderJobs.length === 0) {
      return;
    }

    const currentResolveFramebuffer = currentRenderPass.getResolveFramebuffer();
    if (currentResolveFramebuffer == null) {
      return;
    }

    for (const job of deferredEffekseerRenderJobs) {
      if (job.displayIdx !== displayIdx || job.renderPass.getResolveFramebuffer() !== currentResolveFramebuffer) {
        continue;
      }

      const renderPassEncoder = webGpuResourceRepository.getOrCreateRenderPassEncoderForEffekseerExternalRendering(
        this.__engine,
        job.renderPass,
        displayIdx
      );

      if (renderPassEncoder != null) {
        for (const effekseerComponent of job.effekseerComponents) {
          effekseerComponent.$renderWebGPU(renderPassEncoder, job.renderPassOptions, displayIdx);
        }
      }
      webGpuResourceRepository.endRenderPassEncoderForExternalRendering();
      job.renderPass._copyResolve1ToResolve2WebGpu();
    }
  }

  private __renderMeshes({
    webGpuResourceRepository,
    renderPass,
    renderPassTickCount,
    primitiveUids,
    displayIdx,
    shouldKeepRenderPassForEffekseer,
  }: {
    webGpuResourceRepository: WebGpuResourceRepository;
    renderPass: RenderPass;
    renderPassTickCount: number;
    primitiveUids: PrimitiveUID[];
    displayIdx: number;
    shouldKeepRenderPassForEffekseer: boolean;
  }): GPURenderPassEncoder | undefined {
    const engine = this.__engine;
    let renderPassEncoderForEffekseer: GPURenderPassEncoder | undefined;
    let doRender = renderPass._renderedSomethingBefore;
    if (doRender) {
      if (shouldKeepRenderPassForEffekseer) {
        renderPassEncoderForEffekseer = webGpuResourceRepository.renderWithRenderBundleAndKeepRenderPass(
          engine,
          renderPass,
          displayIdx
        );
        doRender = renderPassEncoderForEffekseer == null;
      } else {
        doRender = !webGpuResourceRepository.renderWithRenderBundle(engine, renderPass, displayIdx);
      }
      engine.engineState.webgpuRenderBundleMode ||= doRender;
    }

    if (!doRender) {
      return renderPassEncoderForEffekseer;
    }

    // The render bundle could not be reused (first frame, cache invalidation,
    // or changed sort order), so record fresh commands. Creating the bundle
    // encoder only here avoids descriptor computation and GPU encoder
    // allocation on every frame where a cached bundle is executed.
    webGpuResourceRepository.createRenderBundleEncoder(engine, renderPass, displayIdx);

    const renderedSomething = MeshRendererComponent.common_$render({
      renderPass: renderPass,
      renderPassTickCount,
      primitiveUids,
      displayIdx,
      engine,
    });
    renderPass._renderedSomethingBefore = renderedSomething;
    if (!renderedSomething) {
      return renderPassEncoderForEffekseer;
    }

    if (shouldKeepRenderPassForEffekseer) {
      return webGpuResourceRepository.finishRenderBundleEncoderAndKeepRenderPass(engine, renderPass, displayIdx);
    }

    webGpuResourceRepository.finishRenderBundleEncoder(engine, renderPass, displayIdx);
    return undefined;
  }

  get isGpuTimerSupported(): boolean {
    return this.__engine.webGpuResourceRepository._getGpuTimer().isSupported;
  }

  get lastGpuTimeMilliseconds(): number | undefined {
    return this.__engine.webGpuResourceRepository._getGpuTimer().lastGpuTimeMilliseconds;
  }

  get lastPassGpuTimesMilliseconds(): ReadonlyMap<string, number> | undefined {
    return this.__engine.webGpuResourceRepository._getGpuTimer().lastPassGpuTimesMilliseconds;
  }

  beginGpuTimer(): void {
    this.__engine.webGpuResourceRepository._getGpuTimer().beginFrame();
  }

  endGpuTimer(): void {
    this.__engine.webGpuResourceRepository._getGpuTimer().endFrame();
  }

  /** The GPU timer belongs to the resource repository, which the engine cleans up. */
  destroy(): void {}
}
