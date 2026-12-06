import { MeshRendererComponent } from '../../foundation/components/MeshRenderer/MeshRendererComponent';
import type { Mesh } from '../../foundation/geometry/Mesh';
import { Primitive } from '../../foundation/geometry/Primitive';
import type { Material } from '../../foundation/materials/core/Material';
import { isSkipDrawing } from '../../foundation/renderer/RenderingCommonMethods';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import type { PrimitiveUID } from '../../types/CommonTypes';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import {
  type DeferredMultiDraw,
  getMultiDrawStateKeyId,
  getPrimitiveMeshRendererFingerPrintId,
  type MultiDrawRunPlan,
  planMultiDrawRunsInto,
} from '../draw/MultiDraw';

/**
 * What `WebGLStrategyMeshBatchRenderer` needs from the strategy that owns it.
 */
export interface WebGLMeshBatchRendererResources {
  /** Draws one primitive (the strategy's __renderInner). */
  renderInner(
    primitiveUid: PrimitiveUID,
    glw: WebGLContextWrapper,
    renderPass: RenderPass,
    isVRMainPass: boolean,
    displayCount: number,
    deferred?: DeferredMultiDraw,
    primitive?: Primitive
  ): boolean;
  /** Registers the shared shader program of a cross-material batch. */
  setupShaderProgram(material: Material, primitive: Primitive): void;
}

/**
 * Renders a bucket range of primitives: consecutive primitives that share a multi-draw group, material and
 * shader program are batched into one WEBGL_multi_draw call, the others are drawn individually.
 *
 * Owned by `WebGLStrategyWebGL2`, which calls renderBucket from its render loop.
 */
export class WebGLStrategyMeshBatchRenderer {
  private __engine: Engine;
  private __resources: WebGLMeshBatchRendererResources;
  /** Reused numeric run plan of the current bucket (no per-frame allocation). */
  private __runPlan: MultiDrawRunPlan = {
    starts: new Int32Array(0),
    counts: new Int32Array(0),
    keys: new Int32Array(0),
    count: 0,
  };

  constructor(engine: Engine, resources: WebGLMeshBatchRendererResources) {
    this.__engine = engine;
    this.__resources = resources;
  }

  /**
   * Renders a bucket range, batching consecutive primitives that share a multi-draw
   * group, material and shader program into one WEBGL_multi_draw call.
   */
  renderBucket(
    primitiveUids: PrimitiveUID[],
    primitives: Primitive[] | null,
    start: number,
    end: number,
    step: 1 | -1,
    glw: WebGLContextWrapper,
    renderPass: RenderPass,
    isVRMainPass: boolean,
    displayCount: number
  ): boolean {
    const useMultiDraw =
      !isVRMainPass &&
      displayCount === 1 &&
      this.__engine.config.isMultiDrawEnabled &&
      glw.webgl2ExtMD != null &&
      this.__engine.webglResourceRepository.isInstanceSidTextureCapable;

    let renderedSomething = false;
    if (!useMultiDraw) {
      for (let i = start; step > 0 ? i <= end : i >= end; i += step) {
        renderedSomething =
          this.__resources.renderInner(
            primitiveUids[i],
            glw,
            renderPass,
            isVRMainPass,
            displayCount,
            undefined,
            primitives?.[i]
          ) || renderedSomething;
      }
      return renderedSomething;
    }

    const getRunKey = (index: number): number | null => {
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

    const plan = planMultiDrawRunsInto(start, end, step, getRunKey, this.__runPlan);
    for (let r = 0; r < plan.count; r++) {
      const runStart = plan.starts[r];
      const runCount = plan.counts[r];
      if (plan.keys[r] === -1 || runCount < 2) {
        for (let k = 0; k < runCount; k++) {
          const index = runStart + k * step;
          renderedSomething =
            this.__resources.renderInner(
              primitiveUids[index],
              glw,
              renderPass,
              isVRMainPass,
              displayCount,
              undefined,
              primitives?.[index]
            ) || renderedSomething;
        }
      } else {
        renderedSomething =
          this.__renderMultiDrawBatch(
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
  private __renderMultiDrawBatch(
    primitiveUids: PrimitiveUID[],
    primitives: Primitive[] | null,
    firstIndex: number,
    runCount: number,
    step: 1 | -1,
    glw: WebGLContextWrapper,
    renderPass: RenderPass,
    displayCount: number
  ): boolean {
    const firstPrimitive =
      primitives != null ? primitives[firstIndex] : Primitive.getPrimitive(primitiveUids[firstIndex]);
    if (firstPrimitive == null || firstPrimitive._multiDrawGroup == null) {
      return false;
    }
    const firstMesh = firstPrimitive.mesh as Mesh;

    const deferred: DeferredMultiDraw = {
      primitive: firstPrimitive,
      mesh: firstMesh,
      indexed: firstPrimitive.hasIndices(),
      mode: firstPrimitive.primitiveMode.index,
      indexBitSize: firstPrimitive.getRenderIndexBitSize(),
      count: 0,
      offset: 0,
      instanceCount: 0,
    };

    const renderedFirst = this.__resources.renderInner(
      primitiveUids[firstIndex],
      glw,
      renderPass,
      false,
      displayCount,
      deferred,
      firstPrimitive
    );
    if (!renderedFirst) {
      // The first primitive was skipped (hidden or no visible instance). Draw the rest individually.
      let rendered = false;
      for (let k = 1; k < runCount; k++) {
        const index = firstIndex + k * step;
        rendered =
          this.__resources.renderInner(
            primitiveUids[index],
            glw,
            renderPass,
            false,
            displayCount,
            undefined,
            primitives?.[index]
          ) || rendered;
      }
      return rendered;
    }

    const group = firstPrimitive._multiDrawGroup;
    const counts = group.counts!;
    const offsets = group.offsets!;
    const instanceCounts = group.instanceCounts!;
    const firsts = group.firsts!;
    const vertexCounts = group.vertexCounts!;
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
    const culledEntityStamp = cullingState?.culledEntityStamp;
    const cullTick = cullingState?.cullTick ?? 0;

    for (let k = 1; k < runCount; k++) {
      const index = firstIndex + k * step;
      const primitive = primitives != null ? primitives[index] : Primitive.getPrimitive(primitiveUids[index]);
      if (primitive == null || primitive._multiDrawGroup !== group) {
        continue;
      }
      const material = renderPass.getAppropriateMaterial(primitive);
      // A cross-material batch contains materials whose shader program has not been
      // registered yet (the first primitive's __renderInner only registers its own
      // material). Register the shared program before the draw; otherwise
      // isSkipDrawing() would skip every other material.
      if (material.getShaderProgramUid(primitive) === -1) {
        this.__resources.setupShaderProgram(material, primitive);
      }
      if (isSkipDrawing(material, primitive)) {
        continue;
      }
      const mesh = primitive.mesh as Mesh;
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
}
