// src/webgl/frame/WebGLFrameRenderer.ts
import { MeshRendererComponent } from "../../foundation/components/MeshRenderer/MeshRendererComponent.js";
import { WellKnownComponentTIDs } from "../../foundation/components/WellKnownComponentTIDs.js";
import { ComponentRepository } from "../../foundation/core/ComponentRepository.js";
import { ProcessStage } from "../../foundation/definitions/ProcessStage.js";
import { WebGLGpuTimer } from "./WebGLGpuTimer.js";
var WebGLFrameRenderer = class {
  constructor(engine) {
    this.c = engine;
  }
  get requiresNonRenderStages() {
    return false;
  }
  render(expressions, renderPassTickCount) {
    const engine = this.c;
    const repo = engine.webglResourceRepository;
    const renderingComponentTids = engine.componentRepository.getRenderingComponentTIDs();
    const stage = ProcessStage.Render;
    const commonMethodName = `common_${stage.methodName}`;
    let tickCount = renderPassTickCount;
    repo.getMultiDrawRepository(engine).rebuildDirtyGroups();
    engine.lightClusterSystem.update(expressions);
    MeshRendererComponent.common_$prerender(engine);
    for (const exp of expressions) {
      for (const componentTid of renderingComponentTids) {
        const componentClass = ComponentRepository.getComponentClass(componentTid);
        for (const renderPass of exp.renderPasses) {
          if (typeof spector !== "undefined") {
            spector.setMarker(`| ${exp.uniqueName}: ${renderPass.uniqueName}#`);
          }
          renderPass.doPreRender();
          repo.switchDepthTest(renderPass.isDepthTest);
          this.LE(renderPass);
          this.ME(renderPass);
          this.NE(renderPass);
          if (componentTid === WellKnownComponentTIDs.MeshRendererComponentTID) {
            repo.clearFrameBuffer(engine, renderPass);
          }
          const primitiveUids = MeshRendererComponent.sort_$render(engine, renderPass);
          let doRender = renderPass._renderedSomethingBefore;
          if (doRender) {
            const componentClass_commonMethod = componentClass[commonMethodName];
            if (componentClass_commonMethod) {
              const renderedSomething = componentClass_commonMethod({
                renderBackend: engine.renderBackend,
                renderPass,
                processStage: stage,
                renderPassTickCount: tickCount,
                primitiveUids,
                displayIdx: 0,
                engine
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
  ME(renderPass) {
    const webXRSystem = this.c._webXRSystemIfEnabled;
    const webARSystem = this.c._webARSystemIfEnabled;
    if ((!(webXRSystem == null ? void 0 : webXRSystem.isWebXRMode) || !renderPass.isVrRendering) && !(webARSystem == null ? void 0 : webARSystem.isWebARMode)) {
      this.c.webglResourceRepository.setViewport(this.c, renderPass.getViewport());
    }
  }
  /**
   * Applies the pass's scissor rectangle for normal (non-XR) rendering.
   *
   * The scissor is a culling hint; XR/AR passes use their own viewports, so they
   * run without one.
   */
  NE(renderPass) {
    const webXRSystem = this.c._webXRSystemIfEnabled;
    const webARSystem = this.c._webARSystemIfEnabled;
    const repository = this.c.webglResourceRepository;
    if ((!(webXRSystem == null ? void 0 : webXRSystem.isWebXRMode) || !renderPass.isVrRendering) && !(webARSystem == null ? void 0 : webARSystem.isWebARMode)) {
      repository.setScissorRect(renderPass);
    } else {
      repository.setScissorRect(void 0);
    }
  }
  LE(renderPass) {
    const webXRSystem = this.c._webXRSystemIfEnabled;
    const webARSystem = this.c._webARSystemIfEnabled;
    const repository = this.c.webglResourceRepository;
    if ((webXRSystem == null ? void 0 : webXRSystem.isWebXRMode) && renderPass.isOutputForVr) {
      const glw = repository.currentWebGLContextWrapper;
      const gl = glw.getRawContext();
      gl.bindFramebuffer(gl.FRAMEBUFFER, webXRSystem.framebuffer);
    } else if (webARSystem == null ? void 0 : webARSystem.isWebARMode) {
      const glw = repository.currentWebGLContextWrapper;
      const gl = glw.getRawContext();
      gl.bindFramebuffer(gl.FRAMEBUFFER, webARSystem.framebuffer);
    } else {
      repository.bindFramebuffer(renderPass.getFramebuffer());
      repository.setDrawTargets(renderPass);
    }
  }
  get isGpuTimerSupported() {
    var _a, _b;
    return (_b = (_a = this.KE()) == null ? void 0 : _a.isSupported) != null ? _b : false;
  }
  get lastGpuTimeMilliseconds() {
    var _a;
    return (_a = this.JE) == null ? void 0 : _a.lastGpuTimeMilliseconds;
  }
  /** WebGL2 measures the whole frame only. */
  get lastPassGpuTimesMilliseconds() {
    return void 0;
  }
  beginGpuTimer() {
    var _a;
    (_a = this.KE()) == null ? void 0 : _a.begin();
  }
  endGpuTimer() {
    var _a;
    (_a = this.JE) == null ? void 0 : _a.end();
  }
  destroy() {
    var _a;
    (_a = this.JE) == null ? void 0 : _a.destroy();
    this.JE = void 0;
  }
  KE() {
    if (this.JE == null) {
      const glw = this.c.webglResourceRepository.currentWebGLContextWrapper;
      if (glw == null) {
        return void 0;
      }
      this.JE = new WebGLGpuTimer(glw.getRawContextAsWebGL2());
    }
    return this.JE;
  }
};
export {
  WebGLFrameRenderer
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdsL2ZyYW1lL1dlYkdMRnJhbWVSZW5kZXJlci50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHsgTWVzaFJlbmRlcmVyQ29tcG9uZW50IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL01lc2hSZW5kZXJlci9NZXNoUmVuZGVyZXJDb21wb25lbnQnO1xuaW1wb3J0IHsgV2VsbEtub3duQ29tcG9uZW50VElEcyB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9XZWxsS25vd25Db21wb25lbnRUSURzJztcbmltcG9ydCB0eXBlIHsgQ29tcG9uZW50IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb3JlL0NvbXBvbmVudCc7XG5pbXBvcnQgeyBDb21wb25lbnRSZXBvc2l0b3J5IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb3JlL0NvbXBvbmVudFJlcG9zaXRvcnknO1xuaW1wb3J0IHsgUHJvY2Vzc1N0YWdlIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9Qcm9jZXNzU3RhZ2UnO1xuaW1wb3J0IHR5cGUgeyBFeHByZXNzaW9uIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9yZW5kZXJlci9FeHByZXNzaW9uJztcbmltcG9ydCB0eXBlIHsgRnJhbWVSZW5kZXJlciB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvRnJhbWVSZW5kZXJlcic7XG5pbXBvcnQgdHlwZSB7IFJlbmRlclBhc3MgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3JlbmRlcmVyL1JlbmRlclBhc3MnO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHsgV2ViR0xHcHVUaW1lciB9IGZyb20gJy4vV2ViR0xHcHVUaW1lcic7XG5cbmRlY2xhcmUgY29uc3Qgc3BlY3RvcjogYW55O1xuXG4vKipcbiAqIFJ1bnMgdGhlIFJlbmRlciBzdGFnZSBvZiBgRW5naW5lLnByb2Nlc3NgIHdpdGggV2ViR0wyLlxuICpcbiAqIEBpbnRlcm5hbFxuICovXG5leHBvcnQgY2xhc3MgV2ViR0xGcmFtZVJlbmRlcmVyIGltcGxlbWVudHMgRnJhbWVSZW5kZXJlciB7XG4gIHByaXZhdGUgX19lbmdpbmU6IEVuZ2luZTtcbiAgcHJpdmF0ZSBfX2dwdVRpbWVyPzogV2ViR0xHcHVUaW1lcjtcblxuICBjb25zdHJ1Y3RvcihlbmdpbmU6IEVuZ2luZSkge1xuICAgIHRoaXMuX19lbmdpbmUgPSBlbmdpbmU7XG4gIH1cblxuICBnZXQgcmVxdWlyZXNOb25SZW5kZXJTdGFnZXMoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG5cbiAgcmVuZGVyKGV4cHJlc3Npb25zOiBFeHByZXNzaW9uW10sIHJlbmRlclBhc3NUaWNrQ291bnQ6IG51bWJlcik6IG51bWJlciB7XG4gICAgY29uc3QgZW5naW5lID0gdGhpcy5fX2VuZ2luZTtcbiAgICBjb25zdCByZXBvID0gZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGNvbnN0IHJlbmRlcmluZ0NvbXBvbmVudFRpZHMgPSBlbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRSZW5kZXJpbmdDb21wb25lbnRUSURzKCk7XG4gICAgY29uc3Qgc3RhZ2UgPSBQcm9jZXNzU3RhZ2UuUmVuZGVyO1xuICAgIGNvbnN0IGNvbW1vbk1ldGhvZE5hbWUgPSBgY29tbW9uXyR7c3RhZ2UubWV0aG9kTmFtZX1gO1xuICAgIGxldCB0aWNrQ291bnQgPSByZW5kZXJQYXNzVGlja0NvdW50O1xuXG4gICAgLy8gQ29hbGVzY2UgdGhlIEdQVSBzZXR1cCBvZiBtZXNoZXMgYWRkZWQgd2hpbGUgbG9hZGluZyBpbnRvIG9uZSBtdWx0aS1kcmF3IHJlYnVpbGQuXG4gICAgcmVwby5nZXRNdWx0aURyYXdSZXBvc2l0b3J5KGVuZ2luZSkucmVidWlsZERpcnR5R3JvdXBzKCk7XG4gICAgLy8gVGhlIGxpZ2h0IGxpc3RzIG11c3QgYmUgd3JpdHRlbiBiZWZvcmUgdGhlIHN0cmF0ZWd5IHVwbG9hZHMgdGhlIEdQVSBpbnN0YW5jZSBkYXRhIGluIHByZXJlbmRlci5cbiAgICBlbmdpbmUubGlnaHRDbHVzdGVyU3lzdGVtLnVwZGF0ZShleHByZXNzaW9ucyk7XG4gICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50LmNvbW1vbl8kcHJlcmVuZGVyKGVuZ2luZSk7XG4gICAgZm9yIChjb25zdCBleHAgb2YgZXhwcmVzc2lvbnMpIHtcbiAgICAgIGZvciAoY29uc3QgY29tcG9uZW50VGlkIG9mIHJlbmRlcmluZ0NvbXBvbmVudFRpZHMpIHtcbiAgICAgICAgY29uc3QgY29tcG9uZW50Q2xhc3M6IHR5cGVvZiBDb21wb25lbnQgPSBDb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudENsYXNzKGNvbXBvbmVudFRpZCkhO1xuICAgICAgICBmb3IgKGNvbnN0IHJlbmRlclBhc3Mgb2YgZXhwLnJlbmRlclBhc3Nlcykge1xuICAgICAgICAgIGlmICh0eXBlb2Ygc3BlY3RvciAhPT0gJ3VuZGVmaW5lZCcpIHtcbiAgICAgICAgICAgIHNwZWN0b3Iuc2V0TWFya2VyKGB8ICR7ZXhwLnVuaXF1ZU5hbWV9OiAke3JlbmRlclBhc3MudW5pcXVlTmFtZX0jYCk7XG4gICAgICAgICAgfVxuICAgICAgICAgIHJlbmRlclBhc3MuZG9QcmVSZW5kZXIoKTtcblxuICAgICAgICAgIHJlcG8uc3dpdGNoRGVwdGhUZXN0KHJlbmRlclBhc3MuaXNEZXB0aFRlc3QpO1xuXG4gICAgICAgICAgLy8gYmluZCBGcmFtZWJ1ZmZlclxuICAgICAgICAgIHRoaXMuX19iaW5kRnJhbWVidWZmZXIocmVuZGVyUGFzcyk7XG5cbiAgICAgICAgICAvLyBzZXQgVmlld3BvcnQgZm9yIE5vcm1hbCAoTm90IFdlYlhSKVxuICAgICAgICAgIHRoaXMuX19zZXRWaWV3cG9ydEZvck5vcm1hbFJlbmRlcmluZyhyZW5kZXJQYXNzKTtcbiAgICAgICAgICAvLyBzY2lzc29yIGhpbnRzIChlLmcuIHRoZSBzY3JlZW4gYm91bmRzIG9mIGFuIFNERiBwYXNzKSBmb3Igbm9ybWFsIHJlbmRlcmluZ1xuICAgICAgICAgIHRoaXMuX19zZXRTY2lzc29yRm9yTm9ybWFsUmVuZGVyaW5nKHJlbmRlclBhc3MpO1xuXG4gICAgICAgICAgaWYgKGNvbXBvbmVudFRpZCA9PT0gV2VsbEtub3duQ29tcG9uZW50VElEcy5NZXNoUmVuZGVyZXJDb21wb25lbnRUSUQpIHtcbiAgICAgICAgICAgIC8vIGNsZWFyIEZyYW1lYnVmZmVyXG4gICAgICAgICAgICByZXBvLmNsZWFyRnJhbWVCdWZmZXIoZW5naW5lLCByZW5kZXJQYXNzKTtcbiAgICAgICAgICB9XG5cbiAgICAgICAgICBjb25zdCBwcmltaXRpdmVVaWRzID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50LnNvcnRfJHJlbmRlcihlbmdpbmUsIHJlbmRlclBhc3MpO1xuICAgICAgICAgIGxldCBkb1JlbmRlciA9IHJlbmRlclBhc3MuX3JlbmRlcmVkU29tZXRoaW5nQmVmb3JlO1xuICAgICAgICAgIGlmIChkb1JlbmRlcikge1xuICAgICAgICAgICAgY29uc3QgY29tcG9uZW50Q2xhc3NfY29tbW9uTWV0aG9kID0gKGNvbXBvbmVudENsYXNzIGFzIGFueSlbY29tbW9uTWV0aG9kTmFtZV07XG4gICAgICAgICAgICBpZiAoY29tcG9uZW50Q2xhc3NfY29tbW9uTWV0aG9kKSB7XG4gICAgICAgICAgICAgIGNvbnN0IHJlbmRlcmVkU29tZXRoaW5nID0gY29tcG9uZW50Q2xhc3NfY29tbW9uTWV0aG9kKHtcbiAgICAgICAgICAgICAgICByZW5kZXJCYWNrZW5kOiBlbmdpbmUucmVuZGVyQmFja2VuZCxcbiAgICAgICAgICAgICAgICByZW5kZXJQYXNzOiByZW5kZXJQYXNzLFxuICAgICAgICAgICAgICAgIHByb2Nlc3NTdGFnZTogc3RhZ2UsXG4gICAgICAgICAgICAgICAgcmVuZGVyUGFzc1RpY2tDb3VudDogdGlja0NvdW50LFxuICAgICAgICAgICAgICAgIHByaW1pdGl2ZVVpZHMsXG4gICAgICAgICAgICAgICAgZGlzcGxheUlkeDogMCxcbiAgICAgICAgICAgICAgICBlbmdpbmUsXG4gICAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgICByZW5kZXJQYXNzLl9yZW5kZXJlZFNvbWV0aGluZ0JlZm9yZSA9IHJlbmRlcmVkU29tZXRoaW5nO1xuICAgICAgICAgICAgfVxuICAgICAgICAgIH1cbiAgICAgICAgICBpZiAoY29tcG9uZW50VGlkID09PSBXZWxsS25vd25Db21wb25lbnRUSURzLkVmZmVrc2VlckNvbXBvbmVudFRJRCAmJiByZW5kZXJQYXNzLmVudGl0aWVzLmxlbmd0aCA+IDApIHtcbiAgICAgICAgICAgIGNvbnN0IGN1cnJlbnRUZXh0dXJlMkRCaW5kaW5ncyA9IHJlcG8uZ2V0Q3VycmVudFRleHR1cmUyREJpbmRpbmdzRm9yRWZmZWtzZWVyKCk7XG4gICAgICAgICAgICByZXBvLnNldFdlYkdMU3RhdGVUb0RlZmF1bHRGb3JFZmZla3NlZXIoKTtcbiAgICAgICAgICAgIGZvciAoY29uc3QgZW50aXR5IG9mIHJlbmRlclBhc3MuZW50aXRpZXMpIHtcbiAgICAgICAgICAgICAgY29uc3QgZWZmZWtzZWVyQ29tcG9uZW50ID0gZW50aXR5LnRyeVRvR2V0RWZmZWtzZWVyKCk7XG4gICAgICAgICAgICAgIGlmIChlZmZla3NlZXJDb21wb25lbnQgIT0gbnVsbCkge1xuICAgICAgICAgICAgICAgIGVmZmVrc2VlckNvbXBvbmVudC4kcmVuZGVyKCk7XG4gICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIHJlcG8ucmVzdG9yZVRleHR1cmUyREJpbmRpbmdzRm9yRWZmZWtzZWVyKGN1cnJlbnRUZXh0dXJlMkRCaW5kaW5ncyk7XG4gICAgICAgICAgfVxuICAgICAgICAgIHRpY2tDb3VudCsrO1xuXG4gICAgICAgICAgcmVuZGVyUGFzcy5fY29weUZyYW1lYnVmZmVyVG9SZXNvbHZlRnJhbWVidWZmZXJzV2ViR0woKTtcblxuICAgICAgICAgIHJlbmRlclBhc3MuZG9Qb3N0UmVuZGVyKCk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIHRpY2tDb3VudDtcbiAgfVxuXG4gIHByaXZhdGUgX19zZXRWaWV3cG9ydEZvck5vcm1hbFJlbmRlcmluZyhyZW5kZXJQYXNzOiBSZW5kZXJQYXNzKSB7XG4gICAgY29uc3Qgd2ViWFJTeXN0ZW0gPSB0aGlzLl9fZW5naW5lLl93ZWJYUlN5c3RlbUlmRW5hYmxlZDtcbiAgICBjb25zdCB3ZWJBUlN5c3RlbSA9IHRoaXMuX19lbmdpbmUuX3dlYkFSU3lzdGVtSWZFbmFibGVkO1xuICAgIGlmICgoIXdlYlhSU3lzdGVtPy5pc1dlYlhSTW9kZSB8fCAhcmVuZGVyUGFzcy5pc1ZyUmVuZGVyaW5nKSAmJiAhd2ViQVJTeXN0ZW0/LmlzV2ViQVJNb2RlKSB7XG4gICAgICB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LnNldFZpZXdwb3J0KHRoaXMuX19lbmdpbmUsIHJlbmRlclBhc3MuZ2V0Vmlld3BvcnQoKSk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEFwcGxpZXMgdGhlIHBhc3MncyBzY2lzc29yIHJlY3RhbmdsZSBmb3Igbm9ybWFsIChub24tWFIpIHJlbmRlcmluZy5cbiAgICpcbiAgICogVGhlIHNjaXNzb3IgaXMgYSBjdWxsaW5nIGhpbnQ7IFhSL0FSIHBhc3NlcyB1c2UgdGhlaXIgb3duIHZpZXdwb3J0cywgc28gdGhleVxuICAgKiBydW4gd2l0aG91dCBvbmUuXG4gICAqL1xuICBwcml2YXRlIF9fc2V0U2Npc3NvckZvck5vcm1hbFJlbmRlcmluZyhyZW5kZXJQYXNzOiBSZW5kZXJQYXNzKSB7XG4gICAgY29uc3Qgd2ViWFJTeXN0ZW0gPSB0aGlzLl9fZW5naW5lLl93ZWJYUlN5c3RlbUlmRW5hYmxlZDtcbiAgICBjb25zdCB3ZWJBUlN5c3RlbSA9IHRoaXMuX19lbmdpbmUuX3dlYkFSU3lzdGVtSWZFbmFibGVkO1xuICAgIGNvbnN0IHJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGlmICgoIXdlYlhSU3lzdGVtPy5pc1dlYlhSTW9kZSB8fCAhcmVuZGVyUGFzcy5pc1ZyUmVuZGVyaW5nKSAmJiAhd2ViQVJTeXN0ZW0/LmlzV2ViQVJNb2RlKSB7XG4gICAgICByZXBvc2l0b3J5LnNldFNjaXNzb3JSZWN0KHJlbmRlclBhc3MpO1xuICAgIH0gZWxzZSB7XG4gICAgICByZXBvc2l0b3J5LnNldFNjaXNzb3JSZWN0KHVuZGVmaW5lZCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBfX2JpbmRGcmFtZWJ1ZmZlcihyZW5kZXJQYXNzOiBSZW5kZXJQYXNzKSB7XG4gICAgY29uc3Qgd2ViWFJTeXN0ZW0gPSB0aGlzLl9fZW5naW5lLl93ZWJYUlN5c3RlbUlmRW5hYmxlZDtcbiAgICBjb25zdCB3ZWJBUlN5c3RlbSA9IHRoaXMuX19lbmdpbmUuX3dlYkFSU3lzdGVtSWZFbmFibGVkO1xuICAgIGNvbnN0IHJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGlmICh3ZWJYUlN5c3RlbT8uaXNXZWJYUk1vZGUgJiYgcmVuZGVyUGFzcy5pc091dHB1dEZvclZyKSB7XG4gICAgICBjb25zdCBnbHcgPSByZXBvc2l0b3J5LmN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyITtcbiAgICAgIGNvbnN0IGdsID0gZ2x3LmdldFJhd0NvbnRleHQoKTtcbiAgICAgIGdsLmJpbmRGcmFtZWJ1ZmZlcihnbC5GUkFNRUJVRkZFUiwgd2ViWFJTeXN0ZW0uZnJhbWVidWZmZXIhKTtcbiAgICB9IGVsc2UgaWYgKHdlYkFSU3lzdGVtPy5pc1dlYkFSTW9kZSkge1xuICAgICAgY29uc3QgZ2x3ID0gcmVwb3NpdG9yeS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlciE7XG4gICAgICBjb25zdCBnbCA9IGdsdy5nZXRSYXdDb250ZXh0KCk7XG4gICAgICBnbC5iaW5kRnJhbWVidWZmZXIoZ2wuRlJBTUVCVUZGRVIsIHdlYkFSU3lzdGVtLmZyYW1lYnVmZmVyISk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHJlcG9zaXRvcnkuYmluZEZyYW1lYnVmZmVyKHJlbmRlclBhc3MuZ2V0RnJhbWVidWZmZXIoKSk7XG4gICAgICByZXBvc2l0b3J5LnNldERyYXdUYXJnZXRzKHJlbmRlclBhc3MpO1xuICAgIH1cbiAgfVxuXG4gIGdldCBpc0dwdVRpbWVyU3VwcG9ydGVkKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9fZ2V0R3B1VGltZXIoKT8uaXNTdXBwb3J0ZWQgPz8gZmFsc2U7XG4gIH1cblxuICBnZXQgbGFzdEdwdVRpbWVNaWxsaXNlY29uZHMoKTogbnVtYmVyIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX2dwdVRpbWVyPy5sYXN0R3B1VGltZU1pbGxpc2Vjb25kcztcbiAgfVxuXG4gIC8qKiBXZWJHTDIgbWVhc3VyZXMgdGhlIHdob2xlIGZyYW1lIG9ubHkuICovXG4gIGdldCBsYXN0UGFzc0dwdVRpbWVzTWlsbGlzZWNvbmRzKCk6IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgfVxuXG4gIGJlZ2luR3B1VGltZXIoKTogdm9pZCB7XG4gICAgdGhpcy5fX2dldEdwdVRpbWVyKCk/LmJlZ2luKCk7XG4gIH1cblxuICBlbmRHcHVUaW1lcigpOiB2b2lkIHtcbiAgICB0aGlzLl9fZ3B1VGltZXI/LmVuZCgpO1xuICB9XG5cbiAgZGVzdHJveSgpOiB2b2lkIHtcbiAgICB0aGlzLl9fZ3B1VGltZXI/LmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fZ3B1VGltZXIgPSB1bmRlZmluZWQ7XG4gIH1cblxuICBwcml2YXRlIF9fZ2V0R3B1VGltZXIoKTogV2ViR0xHcHVUaW1lciB8IHVuZGVmaW5lZCB7XG4gICAgaWYgKHRoaXMuX19ncHVUaW1lciA9PSBudWxsKSB7XG4gICAgICBjb25zdCBnbHcgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyO1xuICAgICAgaWYgKGdsdyA9PSBudWxsKSB7XG4gICAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgICB9XG4gICAgICB0aGlzLl9fZ3B1VGltZXIgPSBuZXcgV2ViR0xHcHVUaW1lcihnbHcuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCkpO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX2dwdVRpbWVyO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUEsU0FBUyw2QkFBNkI7QUFDdEMsU0FBUyw4QkFBOEI7QUFFdkMsU0FBUywyQkFBMkI7QUFDcEMsU0FBUyxvQkFBb0I7QUFLN0IsU0FBUyxxQkFBcUI7QUFTdkIsSUFBTSxxQkFBTixNQUFrRDtBQUFBLEVBSXZELFlBQVksUUFBZ0I7QUFDMUIsU0FBS0EsSUFBVztBQUFBLEVBQ2xCO0FBQUEsRUFFQSxJQUFJLDBCQUFtQztBQUNyQyxXQUFPO0FBQUEsRUFDVDtBQUFBLEVBRUEsT0FBTyxhQUEyQixxQkFBcUM7QUFDckUsVUFBTSxTQUFTLEtBQUtBO0FBQ3BCLFVBQU0sT0FBTyxPQUFPO0FBQ3BCLFVBQU0seUJBQXlCLE9BQU8sb0JBQW9CLDBCQUEwQjtBQUNwRixVQUFNLFFBQVEsYUFBYTtBQUMzQixVQUFNLG1CQUFtQixVQUFVLE1BQU0sVUFBVTtBQUNuRCxRQUFJLFlBQVk7QUFHaEIsU0FBSyx1QkFBdUIsTUFBTSxFQUFFLG1CQUFtQjtBQUV2RCxXQUFPLG1CQUFtQixPQUFPLFdBQVc7QUFDNUMsMEJBQXNCLGtCQUFrQixNQUFNO0FBQzlDLGVBQVcsT0FBTyxhQUFhO0FBQzdCLGlCQUFXLGdCQUFnQix3QkFBd0I7QUFDakQsY0FBTSxpQkFBbUMsb0JBQW9CLGtCQUFrQixZQUFZO0FBQzNGLG1CQUFXLGNBQWMsSUFBSSxjQUFjO0FBQ3pDLGNBQUksT0FBTyxZQUFZLGFBQWE7QUFDbEMsb0JBQVEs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Q3RDO0FBQUEsRUFDRjtBQUFBLEVBRUEsSUFBSSxzQkFBK0I7QUFySnJDO0FBc0pJLFlBQU8sZ0JBQUtJLEdBQWMsTUFBbkIsbUJBQXNCLGdCQUF0QixZQUFxQztBQUFBLEVBQzlDO0FBQUEsRUFFQSxJQUFJLDBCQUE4QztBQXpKcEQ7QUEwSkksWUFBTyxVQUFLQyxPQUFMLG1CQUFpQjtBQUFBLEVBQzFCO0FBQUE7QUFBQSxFQUdBLElBQUksK0JBQTBDO0FBQzVDLFdBQU87QUFBQSxFQUNUO0FBQUEsRUFFQSxnQkFBc0I7QUFsS3hCO0FBbUtJLGVBQUtELEdBQWMsTUFBbkIsbUJBQXNCO0FBQUEsRUFDeEI7QUFBQSxFQUVBLGNBQW9CO0FBdEt0QjtBQXVLSSxlQUFLQyxPQUFMLG1CQUFpQjtBQUFBLEVBQ25CO0FBQUEsRUFFQSxVQUFnQjtBQTFLbEI7QUEyS0ksZUFBS0EsT0FBTCxtQkFBaUI7QUFDakIsU0FBS0EsS0FBYTtBQUFBLEVBQ3BCO0FBQUEsRUFFUUQsS0FBMkM7QUFDakQsUUFBSSxLQUFLQyxNQUFjLE1BQU07QUFDM0IsWUFBTSxNQUFNLEtBQUtMLEVBQVMsd0JBQXdCO0FBQ2xELFVBQUksT0FBTyxNQUFNO0FBQ2YsZUFBTztBQUFBLE1BQ1Q7QUFDQSxXQUFLSyxLQUFhLElBQUksY0FBYyxJQUFJLHNCQUFzQixDQUFDO0FBQUEsSUFDakU7QUFDQSxXQUFPLEtBQUtBO0FBQUEsRUFDZDtBQUNGOyIsCiAgIm5hbWVzIjogWyJfX2VuZ2luZSIsICJfX2JpbmRGcmFtZWJ1ZmZlciIsICJfX3NldFZpZXdwb3J0Rm9yTm9ybWFsUmVuZGVyaW5nIiwgIl9fc2V0U2Npc3NvckZvck5vcm1hbFJlbmRlcmluZyIsICJfX2dldEdwdVRpbWVyIiwgIl9fZ3B1VGltZXIiXQp9Cg==
