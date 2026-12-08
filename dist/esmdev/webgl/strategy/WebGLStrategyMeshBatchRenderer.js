// src/webgl/strategy/WebGLStrategyMeshBatchRenderer.ts
import { MeshRendererComponent } from "../../foundation/components/MeshRenderer/MeshRendererComponent.js";
import { Primitive } from "../../foundation/geometry/Primitive.js";
import { isSkipDrawing } from "../../foundation/renderer/RenderingCommonMethods.js";
import {
  getMultiDrawStateKeyId,
  getPrimitiveMeshRendererFingerPrintId,
  planMultiDrawRunsInto
} from "../draw/MultiDraw.js";
var WebGLStrategyMeshBatchRenderer = class {
  constructor(engine, resources) {
    /** Reused numeric run plan of the current bucket (no per-frame allocation). */
    this.MF = {
      starts: new Int32Array(0),
      counts: new Int32Array(0),
      keys: new Int32Array(0),
      count: 0
    };
    this.c = engine;
    this.WC = resources;
  }
  /**
   * Renders a bucket range, batching consecutive primitives that share a multi-draw
   * group, material and shader program into one WEBGL_multi_draw call.
   */
  renderBucket(primitiveUids, primitives, start, end, step, glw, renderPass, isVRMainPass, displayCount) {
    const useMultiDraw = !isVRMainPass && displayCount === 1 && this.c.config.isMultiDrawEnabled && glw.webgl2ExtMD != null && this.c.webglResourceRepository.isInstanceSidTextureCapable;
    let renderedSomething = false;
    if (!useMultiDraw) {
      for (let i = start; step > 0 ? i <= end : i >= end; i += step) {
        renderedSomething = this.WC.renderInner(
          primitiveUids[i],
          glw,
          renderPass,
          isVRMainPass,
          displayCount,
          void 0,
          primitives == null ? void 0 : primitives[i]
        ) || renderedSomething;
      }
      return renderedSomething;
    }
    const getRunKey = (index) => {
      const primitiveUid = primitiveUids[index];
      if (primitiveUid === -1) {
        return null;
      }
      const primitive = primitives != null ? primitives[index] : Primitive.getPrimitive(primitiveUid);
      if (primitive == null || primitive._multiDrawGroup == null) {
        return null;
      }
      const material = renderPass.getAppropriateMaterial(primitive);
      if (!material._materialContent.isMultiDrawCompatible) {
        return null;
      }
      return getMultiDrawStateKeyId(primitive, material, getPrimitiveMeshRendererFingerPrintId(primitive));
    };
    const plan = planMultiDrawRunsInto(start, end, step, getRunKey, this.MF);
    for (let r = 0; r < plan.count; r++) {
      const runStart = plan.starts[r];
      const runCount = plan.counts[r];
      if (plan.keys[r] === -1 || runCount < 2) {
        for (let k = 0; k < runCount; k++) {
          const index = runStart + k * step;
          renderedSomething = this.WC.renderInner(
            primitiveUids[index],
            glw,
            renderPass,
            isVRMainPass,
            displayCount,
            void 0,
            primitives == null ? void 0 : primitives[index]
          ) || renderedSomething;
        }
      } else {
        renderedSomething = this.NF(
          primitiveUids,
          primitives,
          runStart,
          runCount,
          step,
          glw,
          renderPass,
          displayCount
        ) || renderedSomething;
      }
    }
    return renderedSomething;
  }
  /**
   * Draws a run of grouped primitives with one multi-draw call. The render state
   * (shader program, material, VAO, textures) is prepared by rendering the first
   * primitive with a deferred draw.
   */
  NF(primitiveUids, primitives, firstIndex, runCount, step, glw, renderPass, displayCount) {
    var _a;
    const firstPrimitive = primitives != null ? primitives[firstIndex] : Primitive.getPrimitive(primitiveUids[firstIndex]);
    if (firstPrimitive == null || firstPrimitive._multiDrawGroup == null) {
      return false;
    }
    const firstMesh = firstPrimitive.mesh;
    const deferred = {
      primitive: firstPrimitive,
      mesh: firstMesh,
      indexed: firstPrimitive.hasIndices(),
      mode: firstPrimitive.primitiveMode.index,
      indexBitSize: firstPrimitive.getRenderIndexBitSize(),
      count: 0,
      offset: 0,
      instanceCount: 0
    };
    const renderedFirst = this.WC.renderInner(
      primitiveUids[firstIndex],
      glw,
      renderPass,
      false,
      displayCount,
      deferred,
      firstPrimitive
    );
    if (!renderedFirst) {
      let rendered = false;
      for (let k = 1; k < runCount; k++) {
        const index = firstIndex + k * step;
        rendered = this.WC.renderInner(
          primitiveUids[index],
          glw,
          renderPass,
          false,
          displayCount,
          void 0,
          primitives == null ? void 0 : primitives[index]
        ) || rendered;
      }
      return rendered;
    }
    const group = firstPrimitive._multiDrawGroup;
    const counts = group.counts;
    const offsets = group.offsets;
    const instanceCounts = group.instanceCounts;
    const firsts = group.firsts;
    const vertexCounts = group.vertexCounts;
    const indexed = deferred.indexed;
    const gl = glw.getRawContextAsWebGL2();
    let drawCount = 0;
    counts[drawCount] = deferred.count;
    offsets[drawCount] = deferred.offset;
    firsts[drawCount] = deferred.offset;
    vertexCounts[drawCount] = deferred.count;
    instanceCounts[drawCount] = deferred.instanceCount;
    drawCount++;
    const cullingState = MeshRendererComponent._getInstanceCullingState(renderPass);
    const culledEntityStamp = cullingState == null ? void 0 : cullingState.culledEntityStamp;
    const cullTick = (_a = cullingState == null ? void 0 : cullingState.cullTick) != null ? _a : 0;
    for (let k = 1; k < runCount; k++) {
      const index = firstIndex + k * step;
      const primitive = primitives != null ? primitives[index] : Primitive.getPrimitive(primitiveUids[index]);
      if (primitive == null || primitive._multiDrawGroup !== group) {
        continue;
      }
      const material = renderPass.getAppropriateMaterial(primitive);
      if (material.getShaderProgramUid(primitive) === -1) {
        this.WC.setupShaderProgram(material, primitive);
      }
      if (isSkipDrawing(material, primitive)) {
        continue;
      }
      const mesh = primitive.mesh;
      const instanceCount = mesh._webglResources.packVisibleInstancesToVariationVBO(culledEntityStamp, cullTick);
      if (instanceCount === 0) {
        continue;
      }
      const entry = primitive._multiDrawEntry;
      if (entry == null) {
        continue;
      }
      counts[drawCount] = entry.indexCount;
      offsets[drawCount] = entry.indexByteOffset;
      firsts[drawCount] = entry.vertexOffset;
      vertexCounts[drawCount] = entry.vertexCount;
      instanceCounts[drawCount] = instanceCount;
      drawCount++;
    }
    if (drawCount >= 2) {
      if (indexed) {
        glw.multiDrawElementsInstanced(
          deferred.mode,
          counts,
          0,
          gl.UNSIGNED_INT,
          offsets,
          0,
          instanceCounts,
          0,
          drawCount
        );
      } else {
        glw.multiDrawArraysInstanced(deferred.mode, firsts, 0, vertexCounts, 0, instanceCounts, 0, drawCount);
      }
    } else if (drawCount === 1) {
      if (indexed) {
        gl.drawElementsInstanced(deferred.mode, counts[0], gl.UNSIGNED_INT, offsets[0], instanceCounts[0]);
      } else {
        gl.drawArraysInstanced(deferred.mode, firsts[0], vertexCounts[0], instanceCounts[0]);
      }
    }
    return true;
  }
};
export {
  WebGLStrategyMeshBatchRenderer
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdsL3N0cmF0ZWd5L1dlYkdMU3RyYXRlZ3lNZXNoQmF0Y2hSZW5kZXJlci50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHsgTWVzaFJlbmRlcmVyQ29tcG9uZW50IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL01lc2hSZW5kZXJlci9NZXNoUmVuZGVyZXJDb21wb25lbnQnO1xuaW1wb3J0IHR5cGUgeyBNZXNoIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9nZW9tZXRyeS9NZXNoJztcbmltcG9ydCB7IFByaW1pdGl2ZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZ2VvbWV0cnkvUHJpbWl0aXZlJztcbmltcG9ydCB0eXBlIHsgTWF0ZXJpYWwgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL21hdGVyaWFscy9jb3JlL01hdGVyaWFsJztcbmltcG9ydCB7IGlzU2tpcERyYXdpbmcgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3JlbmRlcmVyL1JlbmRlcmluZ0NvbW1vbk1ldGhvZHMnO1xuaW1wb3J0IHR5cGUgeyBSZW5kZXJQYXNzIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9yZW5kZXJlci9SZW5kZXJQYXNzJztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB0eXBlIHsgUHJpbWl0aXZlVUlEIH0gZnJvbSAnLi4vLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHR5cGUgeyBXZWJHTENvbnRleHRXcmFwcGVyIH0gZnJvbSAnLi4vY29udGV4dC9XZWJHTENvbnRleHRXcmFwcGVyJztcbmltcG9ydCB7XG4gIHR5cGUgRGVmZXJyZWRNdWx0aURyYXcsXG4gIGdldE11bHRpRHJhd1N0YXRlS2V5SWQsXG4gIGdldFByaW1pdGl2ZU1lc2hSZW5kZXJlckZpbmdlclByaW50SWQsXG4gIHR5cGUgTXVsdGlEcmF3UnVuUGxhbixcbiAgcGxhbk11bHRpRHJhd1J1bnNJbnRvLFxufSBmcm9tICcuLi9kcmF3L011bHRpRHJhdyc7XG5cbi8qKlxuICogV2hhdCBgV2ViR0xTdHJhdGVneU1lc2hCYXRjaFJlbmRlcmVyYCBuZWVkcyBmcm9tIHRoZSBzdHJhdGVneSB0aGF0IG93bnMgaXQuXG4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgV2ViR0xNZXNoQmF0Y2hSZW5kZXJlclJlc291cmNlcyB7XG4gIC8qKiBEcmF3cyBvbmUgcHJpbWl0aXZlICh0aGUgc3RyYXRlZ3kncyBfX3JlbmRlcklubmVyKS4gKi9cbiAgcmVuZGVySW5uZXIoXG4gICAgcHJpbWl0aXZlVWlkOiBQcmltaXRpdmVVSUQsXG4gICAgZ2x3OiBXZWJHTENvbnRleHRXcmFwcGVyLFxuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsXG4gICAgaXNWUk1haW5QYXNzOiBib29sZWFuLFxuICAgIGRpc3BsYXlDb3VudDogbnVtYmVyLFxuICAgIGRlZmVycmVkPzogRGVmZXJyZWRNdWx0aURyYXcsXG4gICAgcHJpbWl0aXZlPzogUHJpbWl0aXZlXG4gICk6IGJvb2xlYW47XG4gIC8qKiBSZWdpc3RlcnMgdGhlIHNoYXJlZCBzaGFkZXIgcHJvZ3JhbSBvZiBhIGNyb3NzLW1hdGVyaWFsIGJhdGNoLiAqL1xuICBzZXR1cFNoYWRlclByb2dyYW0obWF0ZXJpYWw6IE1hdGVyaWFsLCBwcmltaXRpdmU6IFByaW1pdGl2ZSk6IHZvaWQ7XG59XG5cbi8qKlxuICogUmVuZGVycyBhIGJ1Y2tldCByYW5nZSBvZiBwcmltaXRpdmVzOiBjb25zZWN1dGl2ZSBwcmltaXRpdmVzIHRoYXQgc2hhcmUgYSBtdWx0aS1kcmF3IGdyb3VwLCBtYXRlcmlhbCBhbmRcbiAqIHNoYWRlciBwcm9ncmFtIGFyZSBiYXRjaGVkIGludG8gb25lIFdFQkdMX211bHRpX2RyYXcgY2FsbCwgdGhlIG90aGVycyBhcmUgZHJhd24gaW5kaXZpZHVhbGx5LlxuICpcbiAqIE93bmVkIGJ5IGBXZWJHTFN0cmF0ZWd5V2ViR0wyYCwgd2hpY2ggY2FsbHMgcmVuZGVyQnVja2V0IGZyb20gaXRzIHJlbmRlciBsb29wLlxuICovXG5leHBvcnQgY2xhc3MgV2ViR0xTdHJhdGVneU1lc2hCYXRjaFJlbmRlcmVyIHtcbiAgcHJpdmF0ZSBfX2VuZ2luZTogRW5naW5lO1xuICBwcml2YXRlIF9fcmVzb3VyY2VzOiBXZWJHTE1lc2hCYXRjaFJlbmRlcmVyUmVzb3VyY2VzO1xuICAvKiogUmV1c2VkIG51bWVyaWMgcnVuIHBsYW4gb2YgdGhlIGN1cnJlbnQgYnVja2V0IChubyBwZXItZnJhbWUgYWxsb2NhdGlvbikuICovXG4gIHByaXZhdGUgX19ydW5QbGFuOiBNdWx0aURyYXdSdW5QbGFuID0ge1xuICAgIHN0YXJ0czogbmV3IEludDMyQXJyYXkoMCksXG4gICAgY291bnRzOiBuZXcgSW50MzJBcnJheSgwKSxcbiAgICBrZXlzOiBuZXcgSW50MzJBcnJheSgwKSxcbiAgICBjb3VudDogMCxcbiAgfTtcblxuICBjb25zdHJ1Y3RvcihlbmdpbmU6IEVuZ2luZSwgcmVzb3VyY2VzOiBXZWJHTE1lc2hCYXRjaFJlbmRlcmVyUmVzb3VyY2VzKSB7XG4gICAgdGhpcy5fX2VuZ2luZSA9IGVuZ2luZTtcbiAgICB0aGlzLl9fcmVzb3VyY2VzID0gcmVzb3VyY2VzO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlbmRlcnMgYSBidWNrZXQgcmFuZ2UsIGJhdGNoaW5nIGNvbnNlY3V0aXZlIHByaW1pdGl2ZXMgdGhhdCBzaGFyZSBhIG11bHRpLWRyYXdcbiAgICogZ3JvdXAsIG1hdGVyaWFsIGFuZCBzaGFkZXIgcHJvZ3JhbSBpbnRvIG9uZSBXRUJHTF9tdWx0aV9kcmF3IGNhbGwuXG4gICAqL1xuICByZW5kZXJCdWNrZXQoXG4gICAgcHJpbWl0aXZlVWlkczogUHJpbWl0aXZlVUlEW10sXG4gICAgcHJpbWl0aXZlczogUHJpbWl0aXZlW10gfCBudWxsLFxuICAgIHN0YXJ0OiBudW1iZXIsXG4gICAgZW5kOiBudW1iZXIsXG4gICAgc3RlcDogMSB8IC0xLFxuICAgIGdsdzogV2ViR0xDb250ZXh0V3JhcHBlcixcbiAgICByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLFxuICAgIGlzVlJNYWluUGFzczogYm9vbGVhbixcbiAgICBkaXNwbGF5Q291bnQ6IG51bWJlclxuICApOiBib29sZWFuIHtcbiAgICBjb25zdCB1c2VNdWx0aURyYXcgPVxuICAgICAgIWlzVlJNYWluUGFzcyAmJlxuICAgICAgZGlzcGxheUNvdW50ID09PSAxICYmXG4gICAgICB0aGlzLl9fZW5naW5lLmNvbmZpZy5pc011bHRpRHJhd0VuYWJsZWQgJiZcbiAgICAgIGdsdy53ZWJnbDJFeHRNRCAhPSBudWxsICYmXG4gICAgICB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmlzSW5zdGFuY2VTaWRUZXh0dXJlQ2FwYWJsZTtcblxuICAgIGxldCByZW5kZXJlZFNvbWV0aGluZyA9IGZhbHNlO1xuICAgIGlmICghdXNlTXVsdGlEcmF3KSB7XG4gICAgICBmb3IgKGxldCBpID0gc3RhcnQ7IHN0ZXAgPiAwID8gaSA8PSBlbmQgOiBpID49IGVuZDsgaSArPSBzdGVwKSB7XG4gICAgICAgIHJlbmRlcmVkU29tZXRoaW5nID1cbiAgICAgICAgICB0aGlzLl9fcmVzb3VyY2VzLnJlbmRlcklubmVyKFxuICAgICAgICAgICAgcHJpbWl0aXZlVWlkc1tpXSxcbiAgICAgICAgICAgIGdsdyxcbiAgICAgICAgICAgIHJlbmRlclBhc3MsXG4gICAgICAgICAgICBpc1ZSTWFpblBhc3MsXG4gICAgICAgICAgICBkaXNwbGF5Q291bnQsXG4gICAgICAgICAgICB1bmRlZmluZWQsXG4gICAgICAgICAgICBwcmltaXRpdmVzPy5baV1cbiAgICAgICAgICApIHx8IHJlbmRlcmVkU29tZXRoaW5nO1xuICAgICAgfVxuICAgICAgcmV0dXJuIHJlbmRlcmVkU29tZXRoaW5nO1xuICAgIH1cblxuICAgIGNvbnN0IGdldFJ1bktleSA9IChpbmRleDogbnVtYmVyKTogbnVtYmVyIHwgbnVsbCA9PiB7XG4gICAgICBjb25zdCBwcmltaXRpdmVVaWQgPSBwcmltaXRpdmVVaWRzW2luZGV4XTtcbiAgICAgIGlmIChwcmltaXRpdmVVaWQgPT09IC0xKSB7XG4gICAgICAgIHJldHVybiBudWxsO1xuICAgICAgfVxuICAgICAgY29uc3QgcHJpbWl0aXZlID0gcHJpbWl0aXZlcyAhPSBudWxsID8gcHJpbWl0aXZlc1tpbmRleF0gOiBQcmltaXRpdmUuZ2V0UHJpbWl0aXZlKHByaW1pdGl2ZVVpZCk7XG4gICAgICBpZiAocHJpbWl0aXZlID09IG51bGwgfHwgcHJpbWl0aXZlLl9tdWx0aURyYXdHcm91cCA9PSBudWxsKSB7XG4gICAgICAgIHJldHVybiBudWxsO1xuICAgICAgfVxuICAgICAgY29uc3QgbWF0ZXJpYWwgPSByZW5kZXJQYXNzLmdldEFwcHJvcHJpYXRlTWF0ZXJpYWwocHJpbWl0aXZlKTtcbiAgICAgIGlmICghbWF0ZXJpYWwuX21hdGVyaWFsQ29udGVudC5pc011bHRpRHJhd0NvbXBhdGlibGUpIHtcbiAgICAgICAgcmV0dXJuIG51bGw7XG4gICAgICB9XG4gICAgICByZXR1cm4gZ2V0TXVsdGlEcmF3U3RhdGVLZXlJZChwcmltaXRpdmUsIG1hdGVyaWFsLCBnZXRQcmltaXRpdmVNZXNoUmVuZGVyZXJGaW5nZXJQcmludElkKHByaW1pdGl2ZSkpO1xuICAgIH07XG5cbiAgICBjb25zdCBwbGFuID0gcGxhbk11bHRpRHJhd1J1bnNJbnRvKHN0YXJ0LCBlbmQsIHN0ZXAsIGdldFJ1bktleSwgdGhpcy5fX3J1blBsYW4pO1xuICAgIGZvciAobGV0IHIgPSAwOyByIDwgcGxhbi5jb3VudDsgcisrKSB7XG4gICAgICBjb25zdCBydW5TdGFydCA9IHBsYW4uc3RhcnRzW3JdO1xuICAgICAgY29uc3QgcnVuQ291bnQgPSBwbGFuLmNvdW50c1tyXTtcbiAgICAgIGlmIChwbGFuLmtleXNbcl0gPT09IC0xIHx8IHJ1bkNvdW50IDwgMikge1xuICAgICAgICBmb3IgKGxldCBrID0gMDsgayA8IHJ1bkNvdW50OyBrKyspIHtcbiAgICAgICAgICBjb25zdCBpbmRleCA9IHJ1blN0YXJ0ICsgayAqIHN0ZXA7XG4gICAgICAgICAgcmVuZGVyZWRTb21ldGhpbmcgPVxuICAgICAgICAgICAgdGhpcy5fX3Jlc291cmNlcy5yZW5kZXJJbm5lcihcbiAgICAgICAgICAgICAgcHJpbWl0aXZlVWlkc1tpbmRleF0sXG4gICAgICAgICAgICAgIGdsdyxcbiAgICAgICAgICAgICAgcmVuZGVyUGFzcyxcbiAgICAgICAgICAgICAgaXNWUk1haW5QYXNzLFxuICAgICAgICAgICAgICBkaXNwbGF5Q291bnQsXG4gICAgICAgICAgICAgIHVuZGVmaW5lZCxcbiAgICAgICAgICAgICAgcHJpbWl0aXZlcz8uW2luZGV4XVxuICAgICAgICAgICAgKSB8fCByZW5kZXJlZFNvbWV0aGluZztcbiAgICAgICAgfVxuICAgICAgfSBlbHNlIHtcbiAgICAgICAgcmVuZGVyZWRTb21ldGhpbmcgPVxuICAgICAgICAgIHRoaXMuX19yZW5kZXJNdWx0aURyYXdCYXRjaChcbiAgICAgICAgICAgIHByaW1pdGl2ZVVpZHMsXG4gICAgICAgICAgICBwcmltaXRpdmVzLFxuICAgICAgICAgICAgcnVuU3RhcnQsXG4gICAgICAgICAgICBydW5Db3VudCxcbiAgICAgICAgICAgIHN0ZXAsXG4gICAgICAgICAgICBnbHcsXG4gICAgICAgICAgICByZW5kZXJQYXNzLFxuICAgICAgICAgICAgZGlzcGxheUNvdW50XG4gICAgICAgICAgKSB8fCByZW5kZXJlZFNvbWV0aGluZztcbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIHJlbmRlcmVkU29tZXRoaW5nO1xuICB9XG5cbiAgLyoqXG4gICAqIERyYXdzIGEgcnVuIG9mIGdyb3VwZWQgcHJpbWl0aXZlcyB3aXRoIG9uZSBtdWx0aS1kcmF3IGNhbGwuIFRoZSByZW5kZXIgc3RhdGVcbiAgICogKHNoYWRlciBwcm9ncmFtLCBtYXRlcmlhbCwgVkFPLCB0ZXh0dXJlcykgaXMgcHJlcGFyZWQgYnkgcmVuZGVyaW5nIHRoZSBmaXJzdFxuICAgKiBwcmltaXRpdmUgd2l0aCBhIGRlZmVycmVkIGRyYXcuXG4gICAqL1xuICBwcml2YXRlIF9fcmVuZGVyTXVsdGlEcmF3QmF0Y2goXG4gICAgcHJpbWl0aXZlVWlkczogUHJpbWl0aXZlVUlEW10sXG4gICAgcHJpbWl0aXZlczogUHJpbWl0aXZlW10gfCBudWxsLFxuICAgIGZpcnN0SW5kZXg6IG51bWJlcixcbiAgICBydW5Db3VudDogbnVtYmVyLFxuICAgIHN0ZXA6IDEgfCAtMSxcbiAgICBnbHc6IFdlYkdMQ29udGV4dFdyYXBwZXIsXG4gICAgcmVuZGVyUGFzczogUmVuZGVyUGFzcyxcbiAgICBkaXNwbGF5Q291bnQ6IG51bWJlclxuICApOiBib29sZWFuIHtcbiAgICBjb25zdCBmaXJzdFByaW1pdGl2ZSA9XG4gICAgICBwcmltaXRpdmVzICE9IG51bGwgPyBwcmltaXRpdmVzW2ZpcnN0SW5kZXhdIDogUHJpbWl0aXZlLmdldFByaW1pdGl2ZShwcmltaXRpdmVVaWRzW2ZpcnN0SW5kZXhdKTtcbiAgICBpZiAoZmlyc3RQcmltaXRpdmUgPT0gbnVsbCB8fCBmaXJzdFByaW1pdGl2ZS5fbXVsdGlEcmF3R3JvdXAgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBjb25zdCBmaXJzdE1lc2ggPSBmaXJzdFByaW1pdGl2ZS5tZXNoIGFzIE1lc2g7XG5cbiAgICBjb25zdCBkZWZlcnJlZDogRGVmZXJyZWRNdWx0aURyYXcgPSB7XG4gICAgICBwcmltaXRpdmU6IGZpcnN0UHJpbWl0aXZlLFxuICAgICAgbWVzaDogZmlyc3RNZXNoLFxuICAgICAgaW5kZXhlZDogZmlyc3RQcmltaXRpdmUuaGFzSW5kaWNlcygpLFxuICAgICAgbW9kZTogZmlyc3RQcmltaXRpdmUucHJpbWl0aXZlTW9kZS5pbmRleCxcbiAgICAgIGluZGV4Qml0U2l6ZTogZmlyc3RQcmltaXRpdmUuZ2V0UmVuZGVySW5kZXhCaXRTaXplKCksXG4gICAgICBjb3VudDogMCxcbiAgICAgIG9mZnNldDogMCxcbiAgICAgIGluc3RhbmNlQ291bnQ6IDAsXG4gICAgfTtcblxuICAgIGNvbnN0IHJlbmRlcmVkRmlyc3QgPSB0aGlzLl9fcmVzb3VyY2VzLnJlbmRlcklubmVyKFxuICAgICAgcHJpbWl0aXZlVWlkc1tmaXJzdEluZGV4XSxcbiAgICAgIGdsdyxcbiAgICAgIHJlbmRlclBhc3MsXG4gICAgICBmYWxzZSxcbiAgICAgIGRpc3BsYXlDb3VudCxcbiAgICAgIGRlZmVycmVkLFxuICAgICAgZmlyc3RQcmltaXRpdmVcbiAgICApO1xuICAgIGlmICghcmVuZGVyZWRGaXJzdCkge1xuICAgICAgLy8gVGhlIGZpcnN0IHByaW1pdGl2ZSB3YXMgc2tpcHBlZCAoaGlkZGVuIG9yIG5vIHZpc2libGUgaW5zdGFuY2UpLiBEcmF3IHRoZSByZXN0IGluZGl2aWR1YWxseS5cbiAgICAgIGxldCByZW5kZXJlZCA9IGZhbHNlO1xuICAgICAgZm9yIChsZXQgayA9IDE7IGsgPCBydW5Db3VudDsgaysrKSB7XG4gICAgICAgIGNvbnN0IGluZGV4ID0gZmlyc3RJbmRleCArIGsgKiBzdGVwO1xuICAgICAgICByZW5kZXJlZCA9XG4gICAgICAgICAgdGhpcy5fX3Jlc291cmNlcy5yZW5kZXJJbm5lcihcbiAgICAgICAgICAgIHByaW1pdGl2ZVVpZHNbaW5kZXhdLFxuICAgICAgICAgICAgZ2x3LFxuICAgICAgICAgICAgcmVuZGVyUGFzcyxcbiAgICAgICAgICAgIGZhbHNlLFxuICAgICAgICAgICAgZGlzcGxheUNvdW50LFxuICAgICAgICAgICAgdW5kZWZpbmVkLFxuICAgICAgICAgICAgcHJpbWl0aXZlcz8uW2luZGV4XVxuICAgICAgICAgICkgfHwgcmVuZGVyZWQ7XG4gICAgICB9XG4gICAgICByZXR1cm4gcmVuZGVyZWQ7XG4gICAgfVxuXG4gICAgY29uc3QgZ3JvdXAgPSBmaXJzdFByaW1pdGl2ZS5fbXVsdGlEcmF3R3JvdXA7XG4gICAgY29uc3QgY291bnRzID0gZ3JvdXAuY291bnRzITtcbiAgICBjb25zdCBvZmZzZXRzID0gZ3JvdXAub2Zmc2V0cyE7XG4gICAgY29uc3QgaW5zdGFuY2VDb3VudHMgPSBncm91cC5pbnN0YW5jZUNvdW50cyE7XG4gICAgY29uc3QgZmlyc3RzID0gZ3JvdXAuZmlyc3RzITtcbiAgICBjb25zdCB2ZXJ0ZXhDb3VudHMgPSBncm91cC52ZXJ0ZXhDb3VudHMhO1xuICAgIGNvbnN0IGluZGV4ZWQgPSBkZWZlcnJlZC5pbmRleGVkO1xuICAgIGNvbnN0IGdsID0gZ2x3LmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuXG4gICAgbGV0IGRyYXdDb3VudCA9IDA7XG4gICAgY291bnRzW2RyYXdDb3VudF0gPSBkZWZlcnJlZC5jb3VudDtcbiAgICBvZmZzZXRzW2RyYXdDb3VudF0gPSBkZWZlcnJlZC5vZmZzZXQ7XG4gICAgZmlyc3RzW2RyYXdDb3VudF0gPSBkZWZlcnJlZC5vZmZzZXQ7XG4gICAgdmVydGV4Q291bnRzW2RyYXdDb3VudF0gPSBkZWZlcnJlZC5jb3VudDtcbiAgICBpbnN0YW5jZUNvdW50c1tkcmF3Q291bnRdID0gZGVmZXJyZWQuaW5zdGFuY2VDb3VudDtcbiAgICBkcmF3Q291bnQrKztcblxuICAgIGNvbnN0IGN1bGxpbmdTdGF0ZSA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5fZ2V0SW5zdGFuY2VDdWxsaW5nU3RhdGUocmVuZGVyUGFzcyk7XG4gICAgY29uc3QgY3VsbGVkRW50aXR5U3RhbXAgPSBjdWxsaW5nU3RhdGU/LmN1bGxlZEVudGl0eVN0YW1wO1xuICAgIGNvbnN0IGN1bGxUaWNrID0gY3VsbGluZ1N0YXRlPy5jdWxsVGljayA/PyAwO1xuXG4gICAgZm9yIChsZXQgayA9IDE7IGsgPCBydW5Db3VudDsgaysrKSB7XG4gICAgICBjb25zdCBpbmRleCA9IGZpcnN0SW5kZXggKyBrICogc3RlcDtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IHByaW1pdGl2ZXMgIT0gbnVsbCA/IHByaW1pdGl2ZXNbaW5kZXhdIDogUHJpbWl0aXZlLmdldFByaW1pdGl2ZShwcmltaXRpdmVVaWRzW2luZGV4XSk7XG4gICAgICBpZiAocHJpbWl0aXZlID09IG51bGwgfHwgcHJpbWl0aXZlLl9tdWx0aURyYXdHcm91cCAhPT0gZ3JvdXApIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBtYXRlcmlhbCA9IHJlbmRlclBhc3MuZ2V0QXBwcm9wcmlhdGVNYXRlcmlhbChwcmltaXRpdmUpO1xuICAgICAgLy8gQSBjcm9zcy1tYXRlcmlhbCBiYXRjaCBjb250YWlucyBtYXRlcmlhbHMgd2hvc2Ugc2hhZGVyIHByb2dyYW0gaGFzIG5vdCBiZWVuXG4gICAgICAvLyByZWdpc3RlcmVkIHlldCAodGhlIGZpcnN0IHByaW1pdGl2ZSdzIF9fcmVuZGVySW5uZXIgb25seSByZWdpc3RlcnMgaXRzIG93blxuICAgICAgLy8gbWF0ZXJpYWwpLiBSZWdpc3RlciB0aGUgc2hhcmVkIHByb2dyYW0gYmVmb3JlIHRoZSBkcmF3OyBvdGhlcndpc2VcbiAgICAgIC8vIGlzU2tpcERyYXdpbmcoKSB3b3VsZCBza2lwIGV2ZXJ5IG90aGVyIG1hdGVyaWFsLlxuICAgICAgaWYgKG1hdGVyaWFsLmdldFNoYWRlclByb2dyYW1VaWQocHJpbWl0aXZlKSA9PT0gLTEpIHtcbiAgICAgICAgdGhpcy5fX3Jlc291cmNlcy5zZXR1cFNoYWRlclByb2dyYW0obWF0ZXJpYWwsIHByaW1pdGl2ZSk7XG4gICAgICB9XG4gICAgICBpZiAoaXNTa2lwRHJhd2luZyhtYXRlcmlhbCwgcHJpbWl0aXZlKSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IG1lc2ggPSBwcmltaXRpdmUubWVzaCBhcyBNZXNoO1xuICAgICAgY29uc3QgaW5zdGFuY2VDb3VudCA9IG1lc2guX3dlYmdsUmVzb3VyY2VzLnBhY2tWaXNpYmxlSW5zdGFuY2VzVG9WYXJpYXRpb25WQk8oY3VsbGVkRW50aXR5U3RhbXAsIGN1bGxUaWNrKTtcbiAgICAgIGlmIChpbnN0YW5jZUNvdW50ID09PSAwKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgZW50cnkgPSBwcmltaXRpdmUuX211bHRpRHJhd0VudHJ5O1xuICAgICAgaWYgKGVudHJ5ID09IG51bGwpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb3VudHNbZHJhd0NvdW50XSA9IGVudHJ5LmluZGV4Q291bnQ7XG4gICAgICBvZmZzZXRzW2RyYXdDb3VudF0gPSBlbnRyeS5pbmRleEJ5dGVPZmZzZXQ7XG4gICAgICBmaXJzdHNbZHJhd0NvdW50XSA9IGVudHJ5LnZlcnRleE9mZnNldDtcbiAgICAgIHZlcnRleENvdW50c1tkcmF3Q291bnRdID0gZW50cnkudmVydGV4Q291bnQ7XG4gICAgICBpbnN0YW5jZUNvdW50c1tkcmF3Q291bnRdID0gaW5zdGFuY2VDb3VudDtcbiAgICAgIGRyYXdDb3VudCsrO1xuICAgIH1cblxuICAgIGlmIChkcmF3Q291bnQgPj0gMikge1xuICAgICAgaWYgKGluZGV4ZWQpIHtcbiAgICAgICAgZ2x3Lm11bHRpRHJhd0VsZW1lbnRzSW5zdGFuY2VkKFxuICAgICAgICAgIGRlZmVycmVkLm1vZGUsXG4gICAgICAgICAgY291bnRzLFxuICAgICAgICAgIDAsXG4gICAgICAgICAgZ2wuVU5TSUdORURfSU5ULFxuICAgICAgICAgIG9mZnNldHMsXG4gICAgICAgICAgMCxcbiAgICAgICAgICBpbnN0YW5jZUNvdW50cyxcbiAgICAgICAgICAwLFxuICAgICAgICAgIGRyYXdDb3VudFxuICAgICAgICApO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgZ2x3Lm11bHRpRHJhd0FycmF5c0luc3RhbmNlZChkZWZlcnJlZC5tb2RlLCBmaXJzdHMsIDAsIHZlcnRleENvdW50cywgMCwgaW5zdGFuY2VDb3VudHMsIDAsIGRyYXdDb3VudCk7XG4gICAgICB9XG4gICAgfSBlbHNlIGlmIChkcmF3Q291bnQgPT09IDEpIHtcbiAgICAgIGlmIChpbmRleGVkKSB7XG4gICAgICAgIGdsLmRyYXdFbGVtZW50c0luc3RhbmNlZChkZWZlcnJlZC5tb2RlLCBjb3VudHNbMF0sIGdsLlVOU0lHTkVEX0lOVCwgb2Zmc2V0c1swXSwgaW5zdGFuY2VDb3VudHNbMF0pO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgZ2wuZHJhd0FycmF5c0luc3RhbmNlZChkZWZlcnJlZC5tb2RlLCBmaXJzdHNbMF0sIHZlcnRleENvdW50c1swXSwgaW5zdGFuY2VDb3VudHNbMF0pO1xuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiB0cnVlO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUEsU0FBUyw2QkFBNkI7QUFFdEMsU0FBUyxpQkFBaUI7QUFFMUIsU0FBUyxxQkFBcUI7QUFLOUI7QUFBQSxFQUVFO0FBQUEsRUFDQTtBQUFBLEVBRUE7QUFBQSxPQUNLO0FBMEJBLElBQU0saUNBQU4sTUFBcUM7QUFBQSxFQVcxQyxZQUFZLFFBQWdCLFdBQTRDO0FBUHhFO0FBQUEsU0FBUUEsS0FBOEI7QUFBQSxNQUNwQyxRQUFRLElBQUksV0FBVyxDQUFDO0FBQUEsTUFDeEIsUUFBUSxJQUFJLFdBQVcsQ0FBQztBQUFBLE1BQ3hCLE1BQU0sSUFBSSxXQUFXLENBQUM7QUFBQSxNQUN0QixPQUFPO0FBQUEsSUFDVDtBQUdFLFNBQUtDLElBQVc7QUFDaEIsU0FBS0MsS0FBYztBQUFBLEVBQ3JCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLGFBQ0UsZUFDQSxZQUNBLE9BQ0EsS0FDQSxNQUNBLEtBQ0EsWUFDQSxjQUNBLGNBQ1M7QUFDVCxVQUFNLGVBQ0osQ0FBQyxnQkFDRCxpQkFBaUIsS0FDakIsS0FBS0QsRUFBUyxPQUFPLHNCQUNyQixJQUFJLGVBQWUsUUFDbkIsS0FBS0EsRUFBUyx3QkFBd0I7QUFFeEMsUUFBSSxvQkFBb0I7QUFDeEIsUUFBSSxDQUFDLGNBQWM7QUFDakIsZUFBUyxJQUFJLE9BQU8sT0FBTyxJQUFJLEtBQUssTUFBTSxLQUFLLEtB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bUJBQW1CLFFBQVE7QUFDekcsVUFBSSxrQkFBa0IsR0FBRztBQUN2QjtBQUFBLE1BQ0Y7QUFDQSxZQUFNLFFBQVEsVUFBVTtBQUN4QixVQUFJLFNBQVMsTUFBTTtBQUNqQjtBQUFBLE1BQ0Y7QUFDQSxhQUFPLFNBQVMsSUFBSSxNQUFNO0FBQzFCLGNBQVEsU0FBUyxJQUFJLE1BQU07QUFDM0IsYUFBTyxTQUFTLElBQUksTUFBTTtBQUMxQixtQkFBYSxTQUFTLElBQUksTUFBTTtBQUNoQyxxQkFBZSxTQUFTLElBQUk7QUFDNUI7QUFBQSxJQUNGO0FBRUEsUUFBSSxhQUFhLEdBQUc7QUFDbEIsVUFBSSxTQUFTO0FBQ1gsWUFBSTtBQUFBLFVBQ0YsU0FBUztBQUFBLFVBQ1Q7QUFBQSxVQUNBO0FBQUEsVUFDQSxHQUFHO0FBQUEsVUFDSDtBQUFBLFVBQ0E7QUFBQSxVQUNBO0FBQUEsVUFDQTtBQUFBLFVBQ0E7QUFBQSxRQUNGO0FBQUEsTUFDRixPQUFPO0FBQ0wsWUFBSSx5QkFBeUIsU0FBUyxNQUFNLFFBQVEsR0FBRyxjQUFjLEdBQUcsZ0JBQWdCLEdBQUcsU0FBUztBQUFBLE1BQ3RHO0FBQUEsSUFDRixXQUFXLGNBQWMsR0FBRztBQUMxQixVQUFJLFNBQVM7QUFDWCxXQUFHLHNCQUFzQixTQUFTLE1BQU0sT0FBTyxDQUFDLEdBQUcsR0FBRyxjQUFjLFFBQVEsQ0FBQyxHQUFHLGVBQWUsQ0FBQyxDQUFDO0FBQUEsTUFDbkcsT0FBTztBQUNMLFdBQUcsb0JBQW9CLFNBQVMsTUFBTSxPQUFPLENBQUMsR0FBRyxhQUFhLENBQUMsR0FBRyxlQUFlLENBQUMsQ0FBQztBQUFBLE1BQ3JGO0FBQUEsSUFDRjtBQUVBLFdBQU87QUFBQSxFQUNUO0FBQ0Y7IiwKICAibmFtZXMiOiBbIl9fcnVuUGxhbiIsICJfX2VuZ2luZSIsICJfX3Jlc291cmNlcyIsICJfX3JlbmRlck11bHRpRHJhd0JhdGNoIl0KfQo=
