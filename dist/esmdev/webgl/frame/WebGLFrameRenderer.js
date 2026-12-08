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
          this.tE(renderPass);
          this.uE(renderPass);
          this.vE(renderPass);
          if (componentTid === WellKnownComponentTIDs.MeshRendererComponentTID) {
            repo.clearFrameBuffer(engine, renderPass);
          }
          renderPass._isChangedSortRenderResult = false;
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
  uE(renderPass) {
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
  vE(renderPass) {
    const webXRSystem = this.c._webXRSystemIfEnabled;
    const webARSystem = this.c._webARSystemIfEnabled;
    const repository = this.c.webglResourceRepository;
    if ((!(webXRSystem == null ? void 0 : webXRSystem.isWebXRMode) || !renderPass.isVrRendering) && !(webARSystem == null ? void 0 : webARSystem.isWebARMode)) {
      repository.setScissorRect(renderPass);
    } else {
      repository.setScissorRect(void 0);
    }
  }
  tE(renderPass) {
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
    return (_b = (_a = this.sE()) == null ? void 0 : _a.isSupported) != null ? _b : false;
  }
  get lastGpuTimeMilliseconds() {
    var _a;
    return (_a = this.rE) == null ? void 0 : _a.lastGpuTimeMilliseconds;
  }
  /** WebGL2 measures the whole frame only. */
  get lastPassGpuTimesMilliseconds() {
    return void 0;
  }
  beginGpuTimer() {
    var _a;
    (_a = this.sE()) == null ? void 0 : _a.begin();
  }
  endGpuTimer() {
    var _a;
    (_a = this.rE) == null ? void 0 : _a.end();
  }
  destroy() {
    var _a;
    (_a = this.rE) == null ? void 0 : _a.destroy();
    this.rE = void 0;
  }
  sE() {
    if (this.rE == null) {
      const glw = this.c.webglResourceRepository.currentWebGLContextWrapper;
      if (glw == null) {
        return void 0;
      }
      this.rE = new WebGLGpuTimer(glw.getRawContextAsWebGL2());
    }
    return this.rE;
  }
};
export {
  WebGLFrameRenderer
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdsL2ZyYW1lL1dlYkdMRnJhbWVSZW5kZXJlci50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHsgTWVzaFJlbmRlcmVyQ29tcG9uZW50IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL01lc2hSZW5kZXJlci9NZXNoUmVuZGVyZXJDb21wb25lbnQnO1xuaW1wb3J0IHsgV2VsbEtub3duQ29tcG9uZW50VElEcyB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9XZWxsS25vd25Db21wb25lbnRUSURzJztcbmltcG9ydCB0eXBlIHsgQ29tcG9uZW50IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb3JlL0NvbXBvbmVudCc7XG5pbXBvcnQgeyBDb21wb25lbnRSZXBvc2l0b3J5IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb3JlL0NvbXBvbmVudFJlcG9zaXRvcnknO1xuaW1wb3J0IHsgUHJvY2Vzc1N0YWdlIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9Qcm9jZXNzU3RhZ2UnO1xuaW1wb3J0IHR5cGUgeyBFeHByZXNzaW9uIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9yZW5kZXJlci9FeHByZXNzaW9uJztcbmltcG9ydCB0eXBlIHsgRnJhbWVSZW5kZXJlciB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvRnJhbWVSZW5kZXJlcic7XG5pbXBvcnQgdHlwZSB7IFJlbmRlclBhc3MgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3JlbmRlcmVyL1JlbmRlclBhc3MnO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHsgV2ViR0xHcHVUaW1lciB9IGZyb20gJy4vV2ViR0xHcHVUaW1lcic7XG5cbmRlY2xhcmUgY29uc3Qgc3BlY3RvcjogYW55O1xuXG4vKipcbiAqIFJ1bnMgdGhlIFJlbmRlciBzdGFnZSBvZiBgRW5naW5lLnByb2Nlc3NgIHdpdGggV2ViR0wyLlxuICpcbiAqIEBpbnRlcm5hbFxuICovXG5leHBvcnQgY2xhc3MgV2ViR0xGcmFtZVJlbmRlcmVyIGltcGxlbWVudHMgRnJhbWVSZW5kZXJlciB7XG4gIHByaXZhdGUgX19lbmdpbmU6IEVuZ2luZTtcbiAgcHJpdmF0ZSBfX2dwdVRpbWVyPzogV2ViR0xHcHVUaW1lcjtcblxuICBjb25zdHJ1Y3RvcihlbmdpbmU6IEVuZ2luZSkge1xuICAgIHRoaXMuX19lbmdpbmUgPSBlbmdpbmU7XG4gIH1cblxuICBnZXQgcmVxdWlyZXNOb25SZW5kZXJTdGFnZXMoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG5cbiAgcmVuZGVyKGV4cHJlc3Npb25zOiBFeHByZXNzaW9uW10sIHJlbmRlclBhc3NUaWNrQ291bnQ6IG51bWJlcik6IG51bWJlciB7XG4gICAgY29uc3QgZW5naW5lID0gdGhpcy5fX2VuZ2luZTtcbiAgICBjb25zdCByZXBvID0gZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGNvbnN0IHJlbmRlcmluZ0NvbXBvbmVudFRpZHMgPSBlbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRSZW5kZXJpbmdDb21wb25lbnRUSURzKCk7XG4gICAgY29uc3Qgc3RhZ2UgPSBQcm9jZXNzU3RhZ2UuUmVuZGVyO1xuICAgIGNvbnN0IGNvbW1vbk1ldGhvZE5hbWUgPSBgY29tbW9uXyR7c3RhZ2UubWV0aG9kTmFtZX1gO1xuICAgIGxldCB0aWNrQ291bnQgPSByZW5kZXJQYXNzVGlja0NvdW50O1xuXG4gICAgLy8gQ29hbGVzY2UgdGhlIEdQVSBzZXR1cCBvZiBtZXNoZXMgYWRkZWQgd2hpbGUgbG9hZGluZyBpbnRvIG9uZSBtdWx0aS1kcmF3IHJlYnVpbGQuXG4gICAgcmVwby5nZXRNdWx0aURyYXdSZXBvc2l0b3J5KGVuZ2luZSkucmVidWlsZERpcnR5R3JvdXBzKCk7XG4gICAgLy8gVGhlIGxpZ2h0IGxpc3RzIG11c3QgYmUgd3JpdHRlbiBiZWZvcmUgdGhlIHN0cmF0ZWd5IHVwbG9hZHMgdGhlIEdQVSBpbnN0YW5jZSBkYXRhIGluIHByZXJlbmRlci5cbiAgICBlbmdpbmUubGlnaHRDbHVzdGVyU3lzdGVtLnVwZGF0ZShleHByZXNzaW9ucyk7XG4gICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50LmNvbW1vbl8kcHJlcmVuZGVyKGVuZ2luZSk7XG4gICAgZm9yIChjb25zdCBleHAgb2YgZXhwcmVzc2lvbnMpIHtcbiAgICAgIGZvciAoY29uc3QgY29tcG9uZW50VGlkIG9mIHJlbmRlcmluZ0NvbXBvbmVudFRpZHMpIHtcbiAgICAgICAgY29uc3QgY29tcG9uZW50Q2xhc3M6IHR5cGVvZiBDb21wb25lbnQgPSBDb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudENsYXNzKGNvbXBvbmVudFRpZCkhO1xuICAgICAgICBmb3IgKGNvbnN0IHJlbmRlclBhc3Mgb2YgZXhwLnJlbmRlclBhc3Nlcykge1xuICAgICAgICAgIGlmICh0eXBlb2Ygc3BlY3RvciAhPT0gJ3VuZGVmaW5lZCcpIHtcbiAgICAgICAgICAgIHNwZWN0b3Iuc2V0TWFya2VyKGB8ICR7ZXhwLnVuaXF1ZU5hbWV9OiAke3JlbmRlclBhc3MudW5pcXVlTmFtZX0jYCk7XG4gICAgICAgICAgfVxuICAgICAgICAgIHJlbmRlclBhc3MuZG9QcmVSZW5kZXIoKTtcblxuICAgICAgICAgIHJlcG8uc3dpdGNoRGVwdGhUZXN0KHJlbmRlclBhc3MuaXNEZXB0aFRlc3QpO1xuXG4gICAgICAgICAgLy8gYmluZCBGcmFtZWJ1ZmZlclxuICAgICAgICAgIHRoaXMuX19iaW5kRnJhbWVidWZmZXIocmVuZGVyUGFzcyk7XG5cbiAgICAgICAgICAvLyBzZXQgVmlld3BvcnQgZm9yIE5vcm1hbCAoTm90IFdlYlhSKVxuICAgICAgICAgIHRoaXMuX19zZXRWaWV3cG9ydEZvck5vcm1hbFJlbmRlcmluZyhyZW5kZXJQYXNzKTtcbiAgICAgICAgICAvLyBzY2lzc29yIGhpbnRzIChlLmcuIHRoZSBzY3JlZW4gYm91bmRzIG9mIGFuIFNERiBwYXNzKSBmb3Igbm9ybWFsIHJlbmRlcmluZ1xuICAgICAgICAgIHRoaXMuX19zZXRTY2lzc29yRm9yTm9ybWFsUmVuZGVyaW5nKHJlbmRlclBhc3MpO1xuXG4gICAgICAgICAgaWYgKGNvbXBvbmVudFRpZCA9PT0gV2VsbEtub3duQ29tcG9uZW50VElEcy5NZXNoUmVuZGVyZXJDb21wb25lbnRUSUQpIHtcbiAgICAgICAgICAgIC8vIGNsZWFyIEZyYW1lYnVmZmVyXG4gICAgICAgICAgICByZXBvLmNsZWFyRnJhbWVCdWZmZXIoZW5naW5lLCByZW5kZXJQYXNzKTtcbiAgICAgICAgICB9XG5cbiAgICAgICAgICByZW5kZXJQYXNzLl9pc0NoYW5nZWRTb3J0UmVuZGVyUmVzdWx0ID0gZmFsc2U7XG4gICAgICAgICAgY29uc3QgcHJpbWl0aXZlVWlkcyA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5zb3J0XyRyZW5kZXIoZW5naW5lLCByZW5kZXJQYXNzKTtcbiAgICAgICAgICBsZXQgZG9SZW5kZXIgPSByZW5kZXJQYXNzLl9yZW5kZXJlZFNvbWV0aGluZ0JlZm9yZTtcbiAgICAgICAgICBpZiAoZG9SZW5kZXIpIHtcbiAgICAgICAgICAgIGNvbnN0IGNvbXBvbmVudENsYXNzX2NvbW1vbk1ldGhvZCA9IChjb21wb25lbnRDbGFzcyBhcyBhbnkpW2NvbW1vbk1ldGhvZE5hbWVdO1xuICAgICAgICAgICAgaWYgKGNvbXBvbmVudENsYXNzX2NvbW1vbk1ldGhvZCkge1xuICAgICAgICAgICAgICBjb25zdCByZW5kZXJlZFNvbWV0aGluZyA9IGNvbXBvbmVudENsYXNzX2NvbW1vbk1ldGhvZCh7XG4gICAgICAgICAgICAgICAgcmVuZGVyQmFja2VuZDogZW5naW5lLnJlbmRlckJhY2tlbmQsXG4gICAgICAgICAgICAgICAgcmVuZGVyUGFzczogcmVuZGVyUGFzcyxcbiAgICAgICAgICAgICAgICBwcm9jZXNzU3RhZ2U6IHN0YWdlLFxuICAgICAgICAgICAgICAgIHJlbmRlclBhc3NUaWNrQ291bnQ6IHRpY2tDb3VudCxcbiAgICAgICAgICAgICAgICBwcmltaXRpdmVVaWRzLFxuICAgICAgICAgICAgICAgIGRpc3BsYXlJZHg6IDAsXG4gICAgICAgICAgICAgICAgZW5naW5lLFxuICAgICAgICAgICAgICB9KTtcbiAgICAgICAgICAgICAgcmVuZGVyUGFzcy5fcmVuZGVyZWRTb21ldGhpbmdCZWZvcmUgPSByZW5kZXJlZFNvbWV0aGluZztcbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9XG4gICAgICAgICAgaWYgKGNvbXBvbmVudFRpZCA9PT0gV2VsbEtub3duQ29tcG9uZW50VElEcy5FZmZla3NlZXJDb21wb25lbnRUSUQgJiYgcmVuZGVyUGFzcy5lbnRpdGllcy5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgICBjb25zdCBjdXJyZW50VGV4dHVyZTJEQmluZGluZ3MgPSByZXBvLmdldEN1cnJlbnRUZXh0dXJlMkRCaW5kaW5nc0ZvckVmZmVrc2VlcigpO1xuICAgICAgICAgICAgcmVwby5zZXRXZWJHTFN0YXRlVG9EZWZhdWx0Rm9yRWZmZWtzZWVyKCk7XG4gICAgICAgICAgICBmb3IgKGNvbnN0IGVudGl0eSBvZiByZW5kZXJQYXNzLmVudGl0aWVzKSB7XG4gICAgICAgICAgICAgIGNvbnN0IGVmZmVrc2VlckNvbXBvbmVudCA9IGVudGl0eS50cnlUb0dldEVmZmVrc2VlcigpO1xuICAgICAgICAgICAgICBpZiAoZWZmZWtzZWVyQ29tcG9uZW50ICE9IG51bGwpIHtcbiAgICAgICAgICAgICAgICBlZmZla3NlZXJDb21wb25lbnQuJHJlbmRlcigpO1xuICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICByZXBvLnJlc3RvcmVUZXh0dXJlMkRCaW5kaW5nc0ZvckVmZmVrc2VlcihjdXJyZW50VGV4dHVyZTJEQmluZGluZ3MpO1xuICAgICAgICAgIH1cbiAgICAgICAgICB0aWNrQ291bnQrKztcblxuICAgICAgICAgIHJlbmRlclBhc3MuX2NvcHlGcmFtZWJ1ZmZlclRvUmVzb2x2ZUZyYW1lYnVmZmVyc1dlYkdMKCk7XG5cbiAgICAgICAgICByZW5kZXJQYXNzLmRvUG9zdFJlbmRlcigpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiB0aWNrQ291bnQ7XG4gIH1cblxuICBwcml2YXRlIF9fc2V0Vmlld3BvcnRGb3JOb3JtYWxSZW5kZXJpbmcocmVuZGVyUGFzczogUmVuZGVyUGFzcykge1xuICAgIGNvbnN0IHdlYlhSU3lzdGVtID0gdGhpcy5fX2VuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ7XG4gICAgY29uc3Qgd2ViQVJTeXN0ZW0gPSB0aGlzLl9fZW5naW5lLl93ZWJBUlN5c3RlbUlmRW5hYmxlZDtcbiAgICBpZiAoKCF3ZWJYUlN5c3RlbT8uaXNXZWJYUk1vZGUgfHwgIXJlbmRlclBhc3MuaXNWclJlbmRlcmluZykgJiYgIXdlYkFSU3lzdGVtPy5pc1dlYkFSTW9kZSkge1xuICAgICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5zZXRWaWV3cG9ydCh0aGlzLl9fZW5naW5lLCByZW5kZXJQYXNzLmdldFZpZXdwb3J0KCkpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBBcHBsaWVzIHRoZSBwYXNzJ3Mgc2Npc3NvciByZWN0YW5nbGUgZm9yIG5vcm1hbCAobm9uLVhSKSByZW5kZXJpbmcuXG4gICAqXG4gICAqIFRoZSBzY2lzc29yIGlzIGEgY3VsbGluZyBoaW50OyBYUi9BUiBwYXNzZXMgdXNlIHRoZWlyIG93biB2aWV3cG9ydHMsIHNvIHRoZXlcbiAgICogcnVuIHdpdGhvdXQgb25lLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3NldFNjaXNzb3JGb3JOb3JtYWxSZW5kZXJpbmcocmVuZGVyUGFzczogUmVuZGVyUGFzcykge1xuICAgIGNvbnN0IHdlYlhSU3lzdGVtID0gdGhpcy5fX2VuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ7XG4gICAgY29uc3Qgd2ViQVJTeXN0ZW0gPSB0aGlzLl9fZW5naW5lLl93ZWJBUlN5c3RlbUlmRW5hYmxlZDtcbiAgICBjb25zdCByZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBpZiAoKCF3ZWJYUlN5c3RlbT8uaXNXZWJYUk1vZGUgfHwgIXJlbmRlclBhc3MuaXNWclJlbmRlcmluZykgJiYgIXdlYkFSU3lzdGVtPy5pc1dlYkFSTW9kZSkge1xuICAgICAgcmVwb3NpdG9yeS5zZXRTY2lzc29yUmVjdChyZW5kZXJQYXNzKTtcbiAgICB9IGVsc2Uge1xuICAgICAgcmVwb3NpdG9yeS5zZXRTY2lzc29yUmVjdCh1bmRlZmluZWQpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgX19iaW5kRnJhbWVidWZmZXIocmVuZGVyUGFzczogUmVuZGVyUGFzcykge1xuICAgIGNvbnN0IHdlYlhSU3lzdGVtID0gdGhpcy5fX2VuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ7XG4gICAgY29uc3Qgd2ViQVJTeXN0ZW0gPSB0aGlzLl9fZW5naW5lLl93ZWJBUlN5c3RlbUlmRW5hYmxlZDtcbiAgICBjb25zdCByZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBpZiAod2ViWFJTeXN0ZW0/LmlzV2ViWFJNb2RlICYmIHJlbmRlclBhc3MuaXNPdXRwdXRGb3JWcikge1xuICAgICAgY29uc3QgZ2x3ID0gcmVwb3NpdG9yeS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlciE7XG4gICAgICBjb25zdCBnbCA9IGdsdy5nZXRSYXdDb250ZXh0KCk7XG4gICAgICBnbC5iaW5kRnJhbWVidWZmZXIoZ2wuRlJBTUVCVUZGRVIsIHdlYlhSU3lzdGVtLmZyYW1lYnVmZmVyISk7XG4gICAgfSBlbHNlIGlmICh3ZWJBUlN5c3RlbT8uaXNXZWJBUk1vZGUpIHtcbiAgICAgIGNvbnN0IGdsdyA9IHJlcG9zaXRvcnkuY3VycmVudFdlYkdMQ29udGV4dFdyYXBwZXIhO1xuICAgICAgY29uc3QgZ2wgPSBnbHcuZ2V0UmF3Q29udGV4dCgpO1xuICAgICAgZ2wuYmluZEZyYW1lYnVmZmVyKGdsLkZSQU1FQlVGRkVSLCB3ZWJBUlN5c3RlbS5mcmFtZWJ1ZmZlciEpO1xuICAgIH0gZWxzZSB7XG4gICAgICByZXBvc2l0b3J5LmJpbmRGcmFtZWJ1ZmZlcihyZW5kZXJQYXNzLmdldEZyYW1lYnVmZmVyKCkpO1xuICAgICAgcmVwb3NpdG9yeS5zZXREcmF3VGFyZ2V0cyhyZW5kZXJQYXNzKTtcbiAgICB9XG4gIH1cblxuICBnZXQgaXNHcHVUaW1lclN1cHBvcnRlZCgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5fX2dldEdwdVRpbWVyKCk/LmlzU3VwcG9ydGVkID8/IGZhbHNlO1xuICB9XG5cbiAgZ2V0IGxhc3RHcHVUaW1lTWlsbGlzZWNvbmRzKCk6IG51bWJlciB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19ncHVUaW1lcj8ubGFzdEdwdVRpbWVNaWxsaXNlY29uZHM7XG4gIH1cblxuICAvKiogV2ViR0wyIG1lYXN1cmVzIHRoZSB3aG9sZSBmcmFtZSBvbmx5LiAqL1xuICBnZXQgbGFzdFBhc3NHcHVUaW1lc01pbGxpc2Vjb25kcygpOiB1bmRlZmluZWQge1xuICAgIHJldHVybiB1bmRlZmluZWQ7XG4gIH1cblxuICBiZWdpbkdwdVRpbWVyKCk6IHZvaWQge1xuICAgIHRoaXMuX19nZXRHcHVUaW1lcigpPy5iZWdpbigpO1xuICB9XG5cbiAgZW5kR3B1VGltZXIoKTogdm9pZCB7XG4gICAgdGhpcy5fX2dwdVRpbWVyPy5lbmQoKTtcbiAgfVxuXG4gIGRlc3Ryb3koKTogdm9pZCB7XG4gICAgdGhpcy5fX2dwdVRpbWVyPy5kZXN0cm95KCk7XG4gICAgdGhpcy5fX2dwdVRpbWVyID0gdW5kZWZpbmVkO1xuICB9XG5cbiAgcHJpdmF0ZSBfX2dldEdwdVRpbWVyKCk6IFdlYkdMR3B1VGltZXIgfCB1bmRlZmluZWQge1xuICAgIGlmICh0aGlzLl9fZ3B1VGltZXIgPT0gbnVsbCkge1xuICAgICAgY29uc3QgZ2x3ID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlcjtcbiAgICAgIGlmIChnbHcgPT0gbnVsbCkge1xuICAgICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgICAgfVxuICAgICAgdGhpcy5fX2dwdVRpbWVyID0gbmV3IFdlYkdMR3B1VGltZXIoZ2x3LmdldFJhd0NvbnRleHRBc1dlYkdMMigpKTtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX19ncHVUaW1lcjtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUFBLFNBQVMsNkJBQTZCO0FBQ3RDLFNBQVMsOEJBQThCO0FBRXZDLFNBQVMsMkJBQTJCO0FBQ3BDLFNBQVMsb0JBQW9CO0FBSzdCLFNBQVMscUJBQXFCO0FBU3ZCLElBQU0scUJBQU4sTUFBa0Q7QUFBQSxFQUl2RCxZQUFZLFFBQWdCO0FBQzFCLFNBQUtBLElBQVc7QUFBQSxFQUNsQjtBQUFBLEVBRUEsSUFBSSwwQkFBbUM7QUFDckMsV0FBTztBQUFBLEVBQ1Q7QUFBQSxFQUVBLE9BQU8sYUFBMkIscUJBQXFDO0FBQ3JFLFVBQU0sU0FBUyxLQUFLQTtBQUNwQixVQUFNLE9BQU8sT0FBTztBQUNwQixVQUFNLHlCQUF5QixPQUFPLG9CQUFvQiwwQkFBMEI7QUFDcEYsVUFBTSxRQUFRLGFBQWE7QUFDM0IsVUFBTSxtQkFBbUIsVUFBVSxNQUFNLFVBQVU7QUFDbkQsUUFBSSxZQUFZO0FBR2hCLFNBQUssdUJBQXVCLE1BQU0sRUFBRSxtQkFBbUI7QUFFdkQsV0FBTyxtQkFBbUIsT0FBTyxXQUFXO0FBQzVDLDBCQUFzQixrQkFBa0IsTUFBTTtBQUM5QyxlQUFXLE9BQU8sYUFBYTtBQUM3QixpQkFBVyxnQkFBZ0Isd0JBQXdCO0FBQ2pELGNBQU0saUJBQW1DLG9CQUFvQixrQkFBa0IsWUFBWTtBQUMzRixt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QUFBLElBQzdELE9BQU87QUFDTCxpQkFBVyxnQkFBZ0IsV0FBVyxlQUFlLENBQUM7QUFDdEQsaUJBQVcsZUFBZSxVQUFVO0FBQUEsSUFDdEM7QUFBQSxFQUNGO0FBQUEsRUFFQSxJQUFJLHNCQUErQjtBQXRKckM7QUF1SkksWUFBTyxnQkFBS0ksR0FBYyxNQUFuQixtQkFBc0IsZ0JBQXRCLFlBQXFDO0FBQUEsRUFDOUM7QUFBQSxFQUVBLElBQUksMEJBQThDO0FBMUpwRDtBQTJKSSxZQUFPLFVBQUtDLE9BQUwsbUJBQWlCO0FBQUEsRUFDMUI7QUFBQTtBQUFBLEVBR0EsSUFBSSwrQkFBMEM7QUFDNUMsV0FBTztBQUFBLEVBQ1Q7QUFBQSxFQUVBLGdCQUFzQjtBQW5LeEI7QUFvS0ksZUFBS0QsR0FBYyxNQUFuQixtQkFBc0I7QUFBQSxFQUN4QjtBQUFBLEVBRUEsY0FBb0I7QUF2S3RCO0FBd0tJLGVBQUtDLE9BQUwsbUJBQWlCO0FBQUEsRUFDbkI7QUFBQSxFQUVBLFVBQWdCO0FBM0tsQjtBQTRLSSxlQUFLQSxPQUFMLG1CQUFpQjtBQUNqQixTQUFLQSxLQUFhO0FBQUEsRUFDcEI7QUFBQSxFQUVRRCxLQUEyQztBQUNqRCxRQUFJLEtBQUtDLE1BQWMsTUFBTTtBQUMzQixZQUFNLE1BQU0sS0FBS0wsRUFBUyx3QkFBd0I7QUFDbEQsVUFBSSxPQUFPLE1BQU07QUFDZixlQUFPO0FBQUEsTUFDVDtBQUNBLFdBQUtLLEtBQWEsSUFBSSxjQUFjLElBQUksc0JBQXNCLENBQUM7QUFBQSxJQUNqRTtBQUNBLFdBQU8sS0FBS0E7QUFBQSxFQUNkO0FBQ0Y7IiwKICAibmFtZXMiOiBbIl9fZW5naW5lIiwgIl9fYmluZEZyYW1lYnVmZmVyIiwgIl9fc2V0Vmlld3BvcnRGb3JOb3JtYWxSZW5kZXJpbmciLCAiX19zZXRTY2lzc29yRm9yTm9ybWFsUmVuZGVyaW5nIiwgIl9fZ2V0R3B1VGltZXIiLCAiX19ncHVUaW1lciJdCn0K
