import { MeshRendererComponent } from '../../foundation/components/MeshRenderer/MeshRendererComponent';
import { WellKnownComponentTIDs } from '../../foundation/components/WellKnownComponentTIDs';
import type { Component } from '../../foundation/core/Component';
import { ComponentRepository } from '../../foundation/core/ComponentRepository';
import { ProcessStage } from '../../foundation/definitions/ProcessStage';
import type { Expression } from '../../foundation/renderer/Expression';
import type { FrameRenderer } from '../../foundation/renderer/FrameRenderer';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import { WebGLGpuTimer } from './WebGLGpuTimer';

declare const spector: any;

/**
 * Runs the Render stage of `Engine.process` with WebGL2.
 *
 * @internal
 */
export class WebGLFrameRenderer implements FrameRenderer {
  private __engine: Engine;
  private __gpuTimer?: WebGLGpuTimer;

  constructor(engine: Engine) {
    this.__engine = engine;
  }

  get requiresNonRenderStages(): boolean {
    return false;
  }

  render(expressions: Expression[], renderPassTickCount: number): number {
    const engine = this.__engine;
    const repo = engine.webglResourceRepository;
    const renderingComponentTids = engine.componentRepository.getRenderingComponentTIDs();
    const stage = ProcessStage.Render;
    const commonMethodName = `common_${stage.methodName}`;
    let tickCount = renderPassTickCount;

    // Coalesce the GPU setup of meshes added while loading into one multi-draw rebuild.
    repo.getMultiDrawRepository(engine).rebuildDirtyGroups();
    // The light lists must be written before the strategy uploads the GPU instance data in prerender.
    engine.lightClusterSystem.update(expressions);
    MeshRendererComponent.common_$prerender(engine);
    for (const exp of expressions) {
      for (const componentTid of renderingComponentTids) {
        const componentClass: typeof Component = ComponentRepository.getComponentClass(componentTid)!;
        for (const renderPass of exp.renderPasses) {
          if (typeof spector !== 'undefined') {
            spector.setMarker(`| ${exp.uniqueName}: ${renderPass.uniqueName}#`);
          }
          renderPass.doPreRender();

          repo.switchDepthTest(renderPass.isDepthTest);

          // bind Framebuffer
          this.__bindFramebuffer(renderPass);

          // set Viewport for Normal (Not WebXR)
          this.__setViewportForNormalRendering(renderPass);
          // scissor hints (e.g. the screen bounds of an SDF pass) for normal rendering
          this.__setScissorForNormalRendering(renderPass);

          if (componentTid === WellKnownComponentTIDs.MeshRendererComponentTID) {
            // clear Framebuffer
            repo.clearFrameBuffer(engine, renderPass);
          }

          renderPass._isChangedSortRenderResult = false;
          const primitiveUids = MeshRendererComponent.sort_$render(engine, renderPass);
          let doRender = renderPass._renderedSomethingBefore;
          if (doRender) {
            const componentClass_commonMethod = (componentClass as any)[commonMethodName];
            if (componentClass_commonMethod) {
              const renderedSomething = componentClass_commonMethod({
                renderBackend: engine.renderBackend,
                renderPass: renderPass,
                processStage: stage,
                renderPassTickCount: tickCount,
                primitiveUids,
                displayIdx: 0,
                engine,
              });
              renderPass._renderedSomethingBefore = renderedSomething;
            }
          }
          if (componentTid === WellKnownComponentTIDs.EffekseerComponentTID && renderPass.entities.length > 0) {
            const currentTexture2DBindings = repo.getCurrentTexture2DBindingsForEffekseer();
            repo.setWebGLStateToDefaultForEffekseer();
            for (const entity of renderPass.entities) {
              const effekseerComponent = entity.tryToGetEffekseer();
              if (effekseerComponent != null) {
                effekseerComponent.$render();
              }
            }
            repo.restoreTexture2DBindingsForEffekseer(currentTexture2DBindings);
          }
          tickCount++;

          renderPass._copyFramebufferToResolveFramebuffersWebGL();

          renderPass.doPostRender();
        }
      }
    }
    return tickCount;
  }

  private __setViewportForNormalRendering(renderPass: RenderPass) {
    const webXRSystem = this.__engine._webXRSystemIfEnabled;
    const webARSystem = this.__engine._webARSystemIfEnabled;
    if ((!webXRSystem?.isWebXRMode || !renderPass.isVrRendering) && !webARSystem?.isWebARMode) {
      this.__engine.webglResourceRepository.setViewport(this.__engine, renderPass.getViewport());
    }
  }

  /**
   * Applies the pass's scissor rectangle for normal (non-XR) rendering.
   *
   * The scissor is a culling hint; XR/AR passes use their own viewports, so they
   * run without one.
   */
  private __setScissorForNormalRendering(renderPass: RenderPass) {
    const webXRSystem = this.__engine._webXRSystemIfEnabled;
    const webARSystem = this.__engine._webARSystemIfEnabled;
    const repository = this.__engine.webglResourceRepository;
    if ((!webXRSystem?.isWebXRMode || !renderPass.isVrRendering) && !webARSystem?.isWebARMode) {
      repository.setScissorRect(renderPass);
    } else {
      repository.setScissorRect(undefined);
    }
  }

  private __bindFramebuffer(renderPass: RenderPass) {
    const webXRSystem = this.__engine._webXRSystemIfEnabled;
    const webARSystem = this.__engine._webARSystemIfEnabled;
    const repository = this.__engine.webglResourceRepository;
    if (webXRSystem?.isWebXRMode && renderPass.isOutputForVr) {
      const glw = repository.currentWebGLContextWrapper!;
      const gl = glw.getRawContext();
      gl.bindFramebuffer(gl.FRAMEBUFFER, webXRSystem.framebuffer!);
    } else if (webARSystem?.isWebARMode) {
      const glw = repository.currentWebGLContextWrapper!;
      const gl = glw.getRawContext();
      gl.bindFramebuffer(gl.FRAMEBUFFER, webARSystem.framebuffer!);
    } else {
      repository.bindFramebuffer(renderPass.getFramebuffer());
      repository.setDrawTargets(renderPass);
    }
  }

  get isGpuTimerSupported(): boolean {
    return this.__getGpuTimer()?.isSupported ?? false;
  }

  get lastGpuTimeMilliseconds(): number | undefined {
    return this.__gpuTimer?.lastGpuTimeMilliseconds;
  }

  /** WebGL2 measures the whole frame only. */
  get lastPassGpuTimesMilliseconds(): undefined {
    return undefined;
  }

  beginGpuTimer(): void {
    this.__getGpuTimer()?.begin();
  }

  endGpuTimer(): void {
    this.__gpuTimer?.end();
  }

  destroy(): void {
    this.__gpuTimer?.destroy();
    this.__gpuTimer = undefined;
  }

  private __getGpuTimer(): WebGLGpuTimer | undefined {
    if (this.__gpuTimer == null) {
      const glw = this.__engine.webglResourceRepository.currentWebGLContextWrapper;
      if (glw == null) {
        return undefined;
      }
      this.__gpuTimer = new WebGLGpuTimer(glw.getRawContextAsWebGL2());
    }
    return this.__gpuTimer;
  }
}
