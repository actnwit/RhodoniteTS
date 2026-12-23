// src/webgl/strategy/WebGLStrategyMeshBatchRenderer.ts
import { MeshRendererComponent } from "../../foundation/components/MeshRenderer/MeshRendererComponent.js";
import { Primitive } from "../../foundation/geometry/Primitive.js";
import { isSkipDrawing } from "../../foundation/renderer/RenderingCommonMethods.js";
import {
  getMultiDrawStateKeyId,
  planMultiDrawRunsInto
} from "../draw/MultiDraw.js";
var WebGLStrategyMeshBatchRenderer = class {
  constructor(engine, resources) {
    /** Reused numeric run plan of the current bucket (no per-frame allocation). */
    this.aG = {
      starts: new Int32Array(0),
      counts: new Int32Array(0),
      keys: new Int32Array(0),
      count: 0
    };
    this.c = engine;
    this.kD = resources;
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
        renderedSomething = this.kD.renderInner(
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
      return getMultiDrawStateKeyId(primitive, material);
    };
    const plan = planMultiDrawRunsInto(start, end, step, getRunKey, this.aG);
    for (let r = 0; r < plan.count; r++) {
      const runStart = plan.starts[r];
      const runCount = plan.counts[r];
      if (plan.keys[r] === -1 || runCount < 2) {
        for (let k = 0; k < runCount; k++) {
          const index = runStart + k * step;
          renderedSomething = this.kD.renderInner(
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
        renderedSomething = this.bG(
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
  bG(primitiveUids, primitives, firstIndex, runCount, step, glw, renderPass, displayCount) {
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
    const renderedFirst = this.kD.renderInner(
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
        rendered = this.kD.renderInner(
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
        this.kD.setupShaderProgram(material, primitive);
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
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdsL3N0cmF0ZWd5L1dlYkdMU3RyYXRlZ3lNZXNoQmF0Y2hSZW5kZXJlci50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHsgTWVzaFJlbmRlcmVyQ29tcG9uZW50IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL01lc2hSZW5kZXJlci9NZXNoUmVuZGVyZXJDb21wb25lbnQnO1xuaW1wb3J0IHR5cGUgeyBNZXNoIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9nZW9tZXRyeS9NZXNoJztcbmltcG9ydCB7IFByaW1pdGl2ZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZ2VvbWV0cnkvUHJpbWl0aXZlJztcbmltcG9ydCB0eXBlIHsgTWF0ZXJpYWwgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL21hdGVyaWFscy9jb3JlL01hdGVyaWFsJztcbmltcG9ydCB7IGlzU2tpcERyYXdpbmcgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3JlbmRlcmVyL1JlbmRlcmluZ0NvbW1vbk1ldGhvZHMnO1xuaW1wb3J0IHR5cGUgeyBSZW5kZXJQYXNzIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9yZW5kZXJlci9SZW5kZXJQYXNzJztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB0eXBlIHsgUHJpbWl0aXZlVUlEIH0gZnJvbSAnLi4vLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHR5cGUgeyBXZWJHTENvbnRleHRXcmFwcGVyIH0gZnJvbSAnLi4vY29udGV4dC9XZWJHTENvbnRleHRXcmFwcGVyJztcbmltcG9ydCB7XG4gIHR5cGUgRGVmZXJyZWRNdWx0aURyYXcsXG4gIGdldE11bHRpRHJhd1N0YXRlS2V5SWQsXG4gIHR5cGUgTXVsdGlEcmF3UnVuUGxhbixcbiAgcGxhbk11bHRpRHJhd1J1bnNJbnRvLFxufSBmcm9tICcuLi9kcmF3L011bHRpRHJhdyc7XG5cbi8qKlxuICogV2hhdCBgV2ViR0xTdHJhdGVneU1lc2hCYXRjaFJlbmRlcmVyYCBuZWVkcyBmcm9tIHRoZSBzdHJhdGVneSB0aGF0IG93bnMgaXQuXG4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgV2ViR0xNZXNoQmF0Y2hSZW5kZXJlclJlc291cmNlcyB7XG4gIC8qKiBEcmF3cyBvbmUgcHJpbWl0aXZlICh0aGUgc3RyYXRlZ3kncyBfX3JlbmRlcklubmVyKS4gKi9cbiAgcmVuZGVySW5uZXIoXG4gICAgcHJpbWl0aXZlVWlkOiBQcmltaXRpdmVVSUQsXG4gICAgZ2x3OiBXZWJHTENvbnRleHRXcmFwcGVyLFxuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsXG4gICAgaXNWUk1haW5QYXNzOiBib29sZWFuLFxuICAgIGRpc3BsYXlDb3VudDogbnVtYmVyLFxuICAgIGRlZmVycmVkPzogRGVmZXJyZWRNdWx0aURyYXcsXG4gICAgcHJpbWl0aXZlPzogUHJpbWl0aXZlXG4gICk6IGJvb2xlYW47XG4gIC8qKiBSZWdpc3RlcnMgdGhlIHNoYXJlZCBzaGFkZXIgcHJvZ3JhbSBvZiBhIGNyb3NzLW1hdGVyaWFsIGJhdGNoLiAqL1xuICBzZXR1cFNoYWRlclByb2dyYW0obWF0ZXJpYWw6IE1hdGVyaWFsLCBwcmltaXRpdmU6IFByaW1pdGl2ZSk6IHZvaWQ7XG59XG5cbi8qKlxuICogUmVuZGVycyBhIGJ1Y2tldCByYW5nZSBvZiBwcmltaXRpdmVzOiBjb25zZWN1dGl2ZSBwcmltaXRpdmVzIHRoYXQgc2hhcmUgYSBtdWx0aS1kcmF3IGdyb3VwLCBtYXRlcmlhbCBhbmRcbiAqIHNoYWRlciBwcm9ncmFtIGFyZSBiYXRjaGVkIGludG8gb25lIFdFQkdMX211bHRpX2RyYXcgY2FsbCwgdGhlIG90aGVycyBhcmUgZHJhd24gaW5kaXZpZHVhbGx5LlxuICpcbiAqIE93bmVkIGJ5IGBXZWJHTFN0cmF0ZWd5V2ViR0wyYCwgd2hpY2ggY2FsbHMgcmVuZGVyQnVja2V0IGZyb20gaXRzIHJlbmRlciBsb29wLlxuICovXG5leHBvcnQgY2xhc3MgV2ViR0xTdHJhdGVneU1lc2hCYXRjaFJlbmRlcmVyIHtcbiAgcHJpdmF0ZSBfX2VuZ2luZTogRW5naW5lO1xuICBwcml2YXRlIF9fcmVzb3VyY2VzOiBXZWJHTE1lc2hCYXRjaFJlbmRlcmVyUmVzb3VyY2VzO1xuICAvKiogUmV1c2VkIG51bWVyaWMgcnVuIHBsYW4gb2YgdGhlIGN1cnJlbnQgYnVja2V0IChubyBwZXItZnJhbWUgYWxsb2NhdGlvbikuICovXG4gIHByaXZhdGUgX19ydW5QbGFuOiBNdWx0aURyYXdSdW5QbGFuID0ge1xuICAgIHN0YXJ0czogbmV3IEludDMyQXJyYXkoMCksXG4gICAgY291bnRzOiBuZXcgSW50MzJBcnJheSgwKSxcbiAgICBrZXlzOiBuZXcgSW50MzJBcnJheSgwKSxcbiAgICBjb3VudDogMCxcbiAgfTtcblxuICBjb25zdHJ1Y3RvcihlbmdpbmU6IEVuZ2luZSwgcmVzb3VyY2VzOiBXZWJHTE1lc2hCYXRjaFJlbmRlcmVyUmVzb3VyY2VzKSB7XG4gICAgdGhpcy5fX2VuZ2luZSA9IGVuZ2luZTtcbiAgICB0aGlzLl9fcmVzb3VyY2VzID0gcmVzb3VyY2VzO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlbmRlcnMgYSBidWNrZXQgcmFuZ2UsIGJhdGNoaW5nIGNvbnNlY3V0aXZlIHByaW1pdGl2ZXMgdGhhdCBzaGFyZSBhIG11bHRpLWRyYXdcbiAgICogZ3JvdXAsIG1hdGVyaWFsIGFuZCBzaGFkZXIgcHJvZ3JhbSBpbnRvIG9uZSBXRUJHTF9tdWx0aV9kcmF3IGNhbGwuXG4gICAqL1xuICByZW5kZXJCdWNrZXQoXG4gICAgcHJpbWl0aXZlVWlkczogUHJpbWl0aXZlVUlEW10sXG4gICAgcHJpbWl0aXZlczogUHJpbWl0aXZlW10gfCBudWxsLFxuICAgIHN0YXJ0OiBudW1iZXIsXG4gICAgZW5kOiBudW1iZXIsXG4gICAgc3RlcDogMSB8IC0xLFxuICAgIGdsdzogV2ViR0xDb250ZXh0V3JhcHBlcixcbiAgICByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLFxuICAgIGlzVlJNYWluUGFzczogYm9vbGVhbixcbiAgICBkaXNwbGF5Q291bnQ6IG51bWJlclxuICApOiBib29sZWFuIHtcbiAgICBjb25zdCB1c2VNdWx0aURyYXcgPVxuICAgICAgIWlzVlJNYWluUGFzcyAmJlxuICAgICAgZGlzcGxheUNvdW50ID09PSAxICYmXG4gICAgICB0aGlzLl9fZW5naW5lLmNvbmZpZy5pc011bHRpRHJhd0VuYWJsZWQgJiZcbiAgICAgIGdsdy53ZWJnbDJFeHRNRCAhPSBudWxsICYmXG4gICAgICB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmlzSW5zdGFuY2VTaWRUZXh0dXJlQ2FwYWJsZTtcblxuICAgIGxldCByZW5kZXJlZFNvbWV0aGluZyA9IGZhbHNlO1xuICAgIGlmICghdXNlTXVsdGlEcmF3KSB7XG4gICAgICBmb3IgKGxldCBpID0gc3RhcnQ7IHN0ZXAgPiAwID8gaSA8PSBlbmQgOiBpID49IGVuZDsgaSArPSBzdGVwKSB7XG4gICAgICAgIHJlbmRlcmVkU29tZXRoaW5nID1cbiAgICAgICAgICB0aGlzLl9fcmVzb3VyY2VzLnJlbmRlcklubmVyKFxuICAgICAgICAgICAgcHJpbWl0aXZlVWlkc1tpXSxcbiAgICAgICAgICAgIGdsdyxcbiAgICAgICAgICAgIHJlbmRlclBhc3MsXG4gICAgICAgICAgICBpc1ZSTWFpblBhc3MsXG4gICAgICAgICAgICBkaXNwbGF5Q291bnQsXG4gICAgICAgICAgICB1bmRlZmluZWQsXG4gICAgICAgICAgICBwcmltaXRpdmVzPy5baV1cbiAgICAgICAgICApIHx8IHJlbmRlcmVkU29tZXRoaW5nO1xuICAgICAgfVxuICAgICAgcmV0dXJuIHJlbmRlcmVkU29tZXRoaW5nO1xuICAgIH1cblxuICAgIGNvbnN0IGdldFJ1bktleSA9IChpbmRleDogbnVtYmVyKTogbnVtYmVyIHwgbnVsbCA9PiB7XG4gICAgICBjb25zdCBwcmltaXRpdmVVaWQgPSBwcmltaXRpdmVVaWRzW2luZGV4XTtcbiAgICAgIGlmIChwcmltaXRpdmVVaWQgPT09IC0xKSB7XG4gICAgICAgIHJldHVybiBudWxsO1xuICAgICAgfVxuICAgICAgY29uc3QgcHJpbWl0aXZlID0gcHJpbWl0aXZlcyAhPSBudWxsID8gcHJpbWl0aXZlc1tpbmRleF0gOiBQcmltaXRpdmUuZ2V0UHJpbWl0aXZlKHByaW1pdGl2ZVVpZCk7XG4gICAgICBpZiAocHJpbWl0aXZlID09IG51bGwgfHwgcHJpbWl0aXZlLl9tdWx0aURyYXdHcm91cCA9PSBudWxsKSB7XG4gICAgICAgIHJldHVybiBudWxsO1xuICAgICAgfVxuICAgICAgY29uc3QgbWF0ZXJpYWwgPSByZW5kZXJQYXNzLmdldEFwcHJvcHJpYXRlTWF0ZXJpYWwocHJpbWl0aXZlKTtcbiAgICAgIGlmICghbWF0ZXJpYWwuX21hdGVyaWFsQ29udGVudC5pc011bHRpRHJhd0NvbXBhdGlibGUpIHtcbiAgICAgICAgcmV0dXJuIG51bGw7XG4gICAgICB9XG4gICAgICByZXR1cm4gZ2V0TXVsdGlEcmF3U3RhdGVLZXlJZChwcmltaXRpdmUsIG1hdGVyaWFsKTtcbiAgICB9O1xuXG4gICAgY29uc3QgcGxhbiA9IHBsYW5NdWx0aURyYXdSdW5zSW50byhzdGFydCwgZW5kLCBzdGVwLCBnZXRSdW5LZXksIHRoaXMuX19ydW5QbGFuKTtcbiAgICBmb3IgKGxldCByID0gMDsgciA8IHBsYW4uY291bnQ7IHIrKykge1xuICAgICAgY29uc3QgcnVuU3RhcnQgPSBwbGFuLnN0YXJ0c1tyXTtcbiAgICAgIGNvbnN0IHJ1bkNvdW50ID0gcGxhbi5jb3VudHNbcl07XG4gICAgICBpZiAocGxhbi5rZXlzW3JdID09PSAtMSB8fCBydW5Db3VudCA8IDIpIHtcbiAgICAgICAgZm9yIChsZXQgayA9IDA7IGsgPCBydW5Db3VudDsgaysrKSB7XG4gICAgICAgICAgY29uc3QgaW5kZXggPSBydW5TdGFydCArIGsgKiBzdGVwO1xuICAgICAgICAgIHJlbmRlcmVkU29tZXRoaW5nID1cbiAgICAgICAgICAgIHRoaXMuX19yZXNvdXJjZXMucmVuZGVySW5uZXIoXG4gICAgICAgICAgICAgIHByaW1pdGl2ZVVpZHNbaW5kZXhdLFxuICAgICAgICAgICAgICBnbHcsXG4gICAgICAgICAgICAgIHJlbmRlclBhc3MsXG4gICAgICAgICAgICAgIGlzVlJNYWluUGFzcyxcbiAgICAgICAgICAgICAgZGlzcGxheUNvdW50LFxuICAgICAgICAgICAgICB1bmRlZmluZWQsXG4gICAgICAgICAgICAgIHByaW1pdGl2ZXM/LltpbmRleF1cbiAgICAgICAgICAgICkgfHwgcmVuZGVyZWRTb21ldGhpbmc7XG4gICAgICAgIH1cbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHJlbmRlcmVkU29tZXRoaW5nID1cbiAgICAgICAgICB0aGlzLl9fcmVuZGVyTXVsdGlEcmF3QmF0Y2goXG4gICAgICAgICAgICBwcmltaXRpdmVVaWRzLFxuICAgICAgICAgICAgcHJpbWl0aXZlcyxcbiAgICAgICAgICAgIHJ1blN0YXJ0LFxuICAgICAgICAgICAgcnVuQ291bnQsXG4gICAgICAgICAgICBzdGVwLFxuICAgICAgICAgICAgZ2x3LFxuICAgICAgICAgICAgcmVuZGVyUGFzcyxcbiAgICAgICAgICAgIGRpc3BsYXlDb3VudFxuICAgICAgICAgICkgfHwgcmVuZGVyZWRTb21ldGhpbmc7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiByZW5kZXJlZFNvbWV0aGluZztcbiAgfVxuXG4gIC8qKlxuICAgKiBEcmF3cyBhIHJ1biBvZiBncm91cGVkIHByaW1pdGl2ZXMgd2l0aCBvbmUgbXVsdGktZHJhdyBjYWxsLiBUaGUgcmVuZGVyIHN0YXRlXG4gICAqIChzaGFkZXIgcHJvZ3JhbSwgbWF0ZXJpYWwsIFZBTywgdGV4dHVyZXMpIGlzIHByZXBhcmVkIGJ5IHJlbmRlcmluZyB0aGUgZmlyc3RcbiAgICogcHJpbWl0aXZlIHdpdGggYSBkZWZlcnJlZCBkcmF3LlxuICAgKi9cbiAgcHJpdmF0ZSBfX3JlbmRlck11bHRpRHJhd0JhdGNoKFxuICAgIHByaW1pdGl2ZVVpZHM6IFByaW1pdGl2ZVVJRFtdLFxuICAgIHByaW1pdGl2ZXM6IFByaW1pdGl2ZVtdIHwgbnVsbCxcbiAgICBmaXJzdEluZGV4OiBudW1iZXIsXG4gICAgcnVuQ291bnQ6IG51bWJlcixcbiAgICBzdGVwOiAxIHwgLTEsXG4gICAgZ2x3OiBXZWJHTENvbnRleHRXcmFwcGVyLFxuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsXG4gICAgZGlzcGxheUNvdW50OiBudW1iZXJcbiAgKTogYm9vbGVhbiB7XG4gICAgY29uc3QgZmlyc3RQcmltaXRpdmUgPVxuICAgICAgcHJpbWl0aXZlcyAhPSBudWxsID8gcHJpbWl0aXZlc1tmaXJzdEluZGV4XSA6IFByaW1pdGl2ZS5nZXRQcmltaXRpdmUocHJpbWl0aXZlVWlkc1tmaXJzdEluZGV4XSk7XG4gICAgaWYgKGZpcnN0UHJpbWl0aXZlID09IG51bGwgfHwgZmlyc3RQcmltaXRpdmUuX211bHRpRHJhd0dyb3VwID09IG51bGwpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgY29uc3QgZmlyc3RNZXNoID0gZmlyc3RQcmltaXRpdmUubWVzaCBhcyBNZXNoO1xuXG4gICAgY29uc3QgZGVmZXJyZWQ6IERlZmVycmVkTXVsdGlEcmF3ID0ge1xuICAgICAgcHJpbWl0aXZlOiBmaXJzdFByaW1pdGl2ZSxcbiAgICAgIG1lc2g6IGZpcnN0TWVzaCxcbiAgICAgIGluZGV4ZWQ6IGZpcnN0UHJpbWl0aXZlLmhhc0luZGljZXMoKSxcbiAgICAgIG1vZGU6IGZpcnN0UHJpbWl0aXZlLnByaW1pdGl2ZU1vZGUuaW5kZXgsXG4gICAgICBpbmRleEJpdFNpemU6IGZpcnN0UHJpbWl0aXZlLmdldFJlbmRlckluZGV4Qml0U2l6ZSgpLFxuICAgICAgY291bnQ6IDAsXG4gICAgICBvZmZzZXQ6IDAsXG4gICAgICBpbnN0YW5jZUNvdW50OiAwLFxuICAgIH07XG5cbiAgICBjb25zdCByZW5kZXJlZEZpcnN0ID0gdGhpcy5fX3Jlc291cmNlcy5yZW5kZXJJbm5lcihcbiAgICAgIHByaW1pdGl2ZVVpZHNbZmlyc3RJbmRleF0sXG4gICAgICBnbHcsXG4gICAgICByZW5kZXJQYXNzLFxuICAgICAgZmFsc2UsXG4gICAgICBkaXNwbGF5Q291bnQsXG4gICAgICBkZWZlcnJlZCxcbiAgICAgIGZpcnN0UHJpbWl0aXZlXG4gICAgKTtcbiAgICBpZiAoIXJlbmRlcmVkRmlyc3QpIHtcbiAgICAgIC8vIFRoZSBmaXJzdCBwcmltaXRpdmUgd2FzIHNraXBwZWQgKGhpZGRlbiBvciBubyB2aXNpYmxlIGluc3RhbmNlKS4gRHJhdyB0aGUgcmVzdCBpbmRpdmlkdWFsbHkuXG4gICAgICBsZXQgcmVuZGVyZWQgPSBmYWxzZTtcbiAgICAgIGZvciAobGV0IGsgPSAxOyBrIDwgcnVuQ291bnQ7IGsrKykge1xuICAgICAgICBjb25zdCBpbmRleCA9IGZpcnN0SW5kZXggKyBrICogc3RlcDtcbiAgICAgICAgcmVuZGVyZWQgPVxuICAgICAgICAgIHRoaXMuX19yZXNvdXJjZXMucmVuZGVySW5uZXIoXG4gICAgICAgICAgICBwcmltaXRpdmVVaWRzW2luZGV4XSxcbiAgICAgICAgICAgIGdsdyxcbiAgICAgICAgICAgIHJlbmRlclBhc3MsXG4gICAgICAgICAgICBmYWxzZSxcbiAgICAgICAgICAgIGRpc3BsYXlDb3VudCxcbiAgICAgICAgICAgIHVuZGVmaW5lZCxcbiAgICAgICAgICAgIHByaW1pdGl2ZXM/LltpbmRleF1cbiAgICAgICAgICApIHx8IHJlbmRlcmVkO1xuICAgICAgfVxuICAgICAgcmV0dXJuIHJlbmRlcmVkO1xuICAgIH1cblxuICAgIGNvbnN0IGdyb3VwID0gZmlyc3RQcmltaXRpdmUuX211bHRpRHJhd0dyb3VwO1xuICAgIGNvbnN0IGNvdW50cyA9IGdyb3VwLmNvdW50cyE7XG4gICAgY29uc3Qgb2Zmc2V0cyA9IGdyb3VwLm9mZnNldHMhO1xuICAgIGNvbnN0IGluc3RhbmNlQ291bnRzID0gZ3JvdXAuaW5zdGFuY2VDb3VudHMhO1xuICAgIGNvbnN0IGZpcnN0cyA9IGdyb3VwLmZpcnN0cyE7XG4gICAgY29uc3QgdmVydGV4Q291bnRzID0gZ3JvdXAudmVydGV4Q291bnRzITtcbiAgICBjb25zdCBpbmRleGVkID0gZGVmZXJyZWQuaW5kZXhlZDtcbiAgICBjb25zdCBnbCA9IGdsdy5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcblxuICAgIGxldCBkcmF3Q291bnQgPSAwO1xuICAgIGNvdW50c1tkcmF3Q291bnRdID0gZGVmZXJyZWQuY291bnQ7XG4gICAgb2Zmc2V0c1tkcmF3Q291bnRdID0gZGVmZXJyZWQub2Zmc2V0O1xuICAgIGZpcnN0c1tkcmF3Q291bnRdID0gZGVmZXJyZWQub2Zmc2V0O1xuICAgIHZlcnRleENvdW50c1tkcmF3Q291bnRdID0gZGVmZXJyZWQuY291bnQ7XG4gICAgaW5zdGFuY2VDb3VudHNbZHJhd0NvdW50XSA9IGRlZmVycmVkLmluc3RhbmNlQ291bnQ7XG4gICAgZHJhd0NvdW50Kys7XG5cbiAgICBjb25zdCBjdWxsaW5nU3RhdGUgPSBNZXNoUmVuZGVyZXJDb21wb25lbnQuX2dldEluc3RhbmNlQ3VsbGluZ1N0YXRlKHJlbmRlclBhc3MpO1xuICAgIGNvbnN0IGN1bGxlZEVudGl0eVN0YW1wID0gY3VsbGluZ1N0YXRlPy5jdWxsZWRFbnRpdHlTdGFtcDtcbiAgICBjb25zdCBjdWxsVGljayA9IGN1bGxpbmdTdGF0ZT8uY3VsbFRpY2sgPz8gMDtcblxuICAgIGZvciAobGV0IGsgPSAxOyBrIDwgcnVuQ291bnQ7IGsrKykge1xuICAgICAgY29uc3QgaW5kZXggPSBmaXJzdEluZGV4ICsgayAqIHN0ZXA7XG4gICAgICBjb25zdCBwcmltaXRpdmUgPSBwcmltaXRpdmVzICE9IG51bGwgPyBwcmltaXRpdmVzW2luZGV4XSA6IFByaW1pdGl2ZS5nZXRQcmltaXRpdmUocHJpbWl0aXZlVWlkc1tpbmRleF0pO1xuICAgICAgaWYgKHByaW1pdGl2ZSA9PSBudWxsIHx8IHByaW1pdGl2ZS5fbXVsdGlEcmF3R3JvdXAgIT09IGdyb3VwKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgbWF0ZXJpYWwgPSByZW5kZXJQYXNzLmdldEFwcHJvcHJpYXRlTWF0ZXJpYWwocHJpbWl0aXZlKTtcbiAgICAgIC8vIEEgY3Jvc3MtbWF0ZXJpYWwgYmF0Y2ggY29udGFpbnMgbWF0ZXJpYWxzIHdob3NlIHNoYWRlciBwcm9ncmFtIGhhcyBub3QgYmVlblxuICAgICAgLy8gcmVnaXN0ZXJlZCB5ZXQgKHRoZSBmaXJzdCBwcmltaXRpdmUncyBfX3JlbmRlcklubmVyIG9ubHkgcmVnaXN0ZXJzIGl0cyBvd25cbiAgICAgIC8vIG1hdGVyaWFsKS4gUmVnaXN0ZXIgdGhlIHNoYXJlZCBwcm9ncmFtIGJlZm9yZSB0aGUgZHJhdzsgb3RoZXJ3aXNlXG4gICAgICAvLyBpc1NraXBEcmF3aW5nKCkgd291bGQgc2tpcCBldmVyeSBvdGhlciBtYXRlcmlhbC5cbiAgICAgIGlmIChtYXRlcmlhbC5nZXRTaGFkZXJQcm9ncmFtVWlkKHByaW1pdGl2ZSkgPT09IC0xKSB7XG4gICAgICAgIHRoaXMuX19yZXNvdXJjZXMuc2V0dXBTaGFkZXJQcm9ncmFtKG1hdGVyaWFsLCBwcmltaXRpdmUpO1xuICAgICAgfVxuICAgICAgaWYgKGlzU2tpcERyYXdpbmcobWF0ZXJpYWwsIHByaW1pdGl2ZSkpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBtZXNoID0gcHJpbWl0aXZlLm1lc2ggYXMgTWVzaDtcbiAgICAgIGNvbnN0IGluc3RhbmNlQ291bnQgPSBtZXNoLl93ZWJnbFJlc291cmNlcy5wYWNrVmlzaWJsZUluc3RhbmNlc1RvVmFyaWF0aW9uVkJPKGN1bGxlZEVudGl0eVN0YW1wLCBjdWxsVGljayk7XG4gICAgICBpZiAoaW5zdGFuY2VDb3VudCA9PT0gMCkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IGVudHJ5ID0gcHJpbWl0aXZlLl9tdWx0aURyYXdFbnRyeTtcbiAgICAgIGlmIChlbnRyeSA9PSBudWxsKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY291bnRzW2RyYXdDb3VudF0gPSBlbnRyeS5pbmRleENvdW50O1xuICAgICAgb2Zmc2V0c1tkcmF3Q291bnRdID0gZW50cnkuaW5kZXhCeXRlT2Zmc2V0O1xuICAgICAgZmlyc3RzW2RyYXdDb3VudF0gPSBlbnRyeS52ZXJ0ZXhPZmZzZXQ7XG4gICAgICB2ZXJ0ZXhDb3VudHNbZHJhd0NvdW50XSA9IGVudHJ5LnZlcnRleENvdW50O1xuICAgICAgaW5zdGFuY2VDb3VudHNbZHJhd0NvdW50XSA9IGluc3RhbmNlQ291bnQ7XG4gICAgICBkcmF3Q291bnQrKztcbiAgICB9XG5cbiAgICBpZiAoZHJhd0NvdW50ID49IDIpIHtcbiAgICAgIGlmIChpbmRleGVkKSB7XG4gICAgICAgIGdsdy5tdWx0aURyYXdFbGVtZW50c0luc3RhbmNlZChcbiAgICAgICAgICBkZWZlcnJlZC5tb2RlLFxuICAgICAgICAgIGNvdW50cyxcbiAgICAgICAgICAwLFxuICAgICAgICAgIGdsLlVOU0lHTkVEX0lOVCxcbiAgICAgICAgICBvZmZzZXRzLFxuICAgICAgICAgIDAsXG4gICAgICAgICAgaW5zdGFuY2VDb3VudHMsXG4gICAgICAgICAgMCxcbiAgICAgICAgICBkcmF3Q291bnRcbiAgICAgICAgKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGdsdy5tdWx0aURyYXdBcnJheXNJbnN0YW5jZWQoZGVmZXJyZWQubW9kZSwgZmlyc3RzLCAwLCB2ZXJ0ZXhDb3VudHMsIDAsIGluc3RhbmNlQ291bnRzLCAwLCBkcmF3Q291bnQpO1xuICAgICAgfVxuICAgIH0gZWxzZSBpZiAoZHJhd0NvdW50ID09PSAxKSB7XG4gICAgICBpZiAoaW5kZXhlZCkge1xuICAgICAgICBnbC5kcmF3RWxlbWVudHNJbnN0YW5jZWQoZGVmZXJyZWQubW9kZSwgY291bnRzWzBdLCBnbC5VTlNJR05FRF9JTlQsIG9mZnNldHNbMF0sIGluc3RhbmNlQ291bnRzWzBdKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGdsLmRyYXdBcnJheXNJbnN0YW5jZWQoZGVmZXJyZWQubW9kZSwgZmlyc3RzWzBdLCB2ZXJ0ZXhDb3VudHNbMF0sIGluc3RhbmNlQ291bnRzWzBdKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUFBLFNBQVMsNkJBQTZCO0FBRXRDLFNBQVMsaUJBQWlCO0FBRTFCLFNBQVMscUJBQXFCO0FBSzlCO0FBQUEsRUFFRTtBQUFBLEVBRUE7QUFBQSxPQUNLO0FBMEJBLElBQU0saUNBQU4sTUFBcUM7QUFBQSxFQVcxQyxZQUFZLFFBQWdCLFdBQTRDO0FBUHhFO0FBQUEsU0FBUUEsS0FBOEI7QUFBQSxNQUNwQyxRQUFRLElBQUksV0FBVyxDQUFDO0FBQUEsTUFDeEIsUUFBUSxJQUFJLFdBQVcsQ0FBQztBQUFBLE1BQ3hCLE1BQU0sSUFBSSxXQUFXLENBQUM7QUFBQSxNQUN0QixPQUFPO0FBQUEsSUFDVDtBQUdFLFNBQUtDLElBQVc7QUFDaEIsU0FBS0MsS0FBYztBQUFBLEVBQ3JCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLGFBQ0UsZUFDQSxZQUNBLE9BQ0EsS0FDQSxNQUNBLEtBQ0EsWUFDQSxjQUNBLGNBQ1M7QUFDVCxVQUFNLGVBQ0osQ0FBQyxnQkFDRCxpQkFBaUIsS0FDakIsS0FBS0QsRUFBUyxPQUFPLHNCQUNyQixJQUFJLGVBQWUsUUFDbkIsS0FBS0EsRUFBUyx3QkFBd0I7QUFFeEMsUUFBSSxvQkFBb0I7QUFDeEIsUUFBSSxDQUFDLGNBQWM7QUFDakIsZUFBUyxJQUFJLE9BQU8sT0FBTyxJQUFJLEtBQUssTUFBTSxLQUFLLEtBQUssS0FBSyxNQUFNO0FBQzdELDRCQUNFLEtBQUtDLEdBQVk7QUFBQSxVQUNmLGNBQWMsQ0FBQztBQUFBLFVBQ2Y7QUFBQSxVQUNBO0FBQUEsVUFDQTtBQUFBLFVBQ0E7QUFBQSxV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QUFTLElBQUksTUFBTTtBQUMxQixjQUFRLFNBQVMsSUFBSSxNQUFNO0FBQzNCLGFBQU8sU0FBUyxJQUFJLE1BQU07QUFDMUIsbUJBQWEsU0FBUyxJQUFJLE1BQU07QUFDaEMscUJBQWUsU0FBUyxJQUFJO0FBQzVCO0FBQUEsSUFDRjtBQUVBLFFBQUksYUFBYSxHQUFHO0FBQ2xCLFVBQUksU0FBUztBQUNYLFlBQUk7QUFBQSxVQUNGLFNBQVM7QUFBQSxVQUNUO0FBQUEsVUFDQTtBQUFBLFVBQ0EsR0FBRztBQUFBLFVBQ0g7QUFBQSxVQUNBO0FBQUEsVUFDQTtBQUFBLFVBQ0E7QUFBQSxVQUNBO0FBQUEsUUFDRjtBQUFBLE1BQ0YsT0FBTztBQUNMLFlBQUkseUJBQXlCLFNBQVMsTUFBTSxRQUFRLEdBQUcsY0FBYyxHQUFHLGdCQUFnQixHQUFHLFNBQVM7QUFBQSxNQUN0RztBQUFBLElBQ0YsV0FBVyxjQUFjLEdBQUc7QUFDMUIsVUFBSSxTQUFTO0FBQ1gsV0FBRyxzQkFBc0IsU0FBUyxNQUFNLE9BQU8sQ0FBQyxHQUFHLEdBQUcsY0FBYyxRQUFRLENBQUMsR0FBRyxlQUFlLENBQUMsQ0FBQztBQUFBLE1BQ25HLE9BQU87QUFDTCxXQUFHLG9CQUFvQixTQUFTLE1BQU0sT0FBTyxDQUFDLEdBQUcsYUFBYSxDQUFDLEdBQUcsZUFBZSxDQUFDLENBQUM7QUFBQSxNQUNyRjtBQUFBLElBQ0Y7QUFFQSxXQUFPO0FBQUEsRUFDVDtBQUNGOyIsCiAgIm5hbWVzIjogWyJfX3J1blBsYW4iLCAiX19lbmdpbmUiLCAiX19yZXNvdXJjZXMiLCAiX19yZW5kZXJNdWx0aURyYXdCYXRjaCJdCn0K
