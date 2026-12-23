import { MeshRendererComponent } from '../../foundation/components/MeshRenderer/MeshRendererComponent';
import type { Mesh } from '../../foundation/geometry/Mesh';
import type { Primitive } from '../../foundation/geometry/Primitive';
import type { Material } from '../../foundation/materials/core/Material';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import type { WebGPUResourceHandle } from '../../types/CommonTypes';
import type { WebGpuVertexBuffers } from '../buffers/WebGpuVertexBuffers';
import type { GpuCulledDraw, WebGpuGpuCulling } from '../gpuDriven/WebGpuGpuCulling';
import type { WebGpuRenderPipelines } from '../pipelines/WebGpuRenderPipelines';
import type { WebGpuBindGroups } from './WebGpuBindGroups';
import type { WebGpuDrawParameters } from './WebGpuDrawParameters';
import type { WebGpuRenderBundles } from './WebGpuRenderBundles';

/**
 * What `WebGpuDraw` needs from the resource repository that owns it.
 */
export interface WebGpuDrawResources {
  /** The bind groups of the draw. */
  getBindGroups(): WebGpuBindGroups;
  /** The pipelines of the draw. */
  getRenderPipelines(): WebGpuRenderPipelines;
  /** The render bundle that records the draw commands. */
  getRenderBundles(): WebGpuRenderBundles;
  /** The draw parameters (group 3) of the draw. */
  getDrawParameters(): WebGpuDrawParameters;
  /** The vertex and index buffers of the primitives. */
  getVertexBuffers(): WebGpuVertexBuffers;
  /** The GPU frustum culling of the instances, when it was created. */
  getGpuCulling(): WebGpuGpuCulling | undefined;
}

/**
 * Records the draw of a primitive: the bind groups, the pipeline and the vertex and index buffers of
 * the primitive, and the draw command itself (direct, indexed, or indirect for the GPU-culled draws).
 *
 * Owned by `WebGpuResourceRepository`, which exposes draw through its public methods.
 */
export class WebGpuDraw {
  private __resources: WebGpuDrawResources;

  constructor(resources: WebGpuDrawResources) {
    this.__resources = resources;
  }

  /**
   * Executes a draw call for rendering a primitive with the specified material and render pass.
   * This is the core rendering method that sets up the render pipeline, bind groups,
   * and executes the actual GPU draw commands.
   *
   * @param primitive - The geometric primitive to render (vertices, indices, attributes)
   * @param material - The material containing shaders and rendering properties
   * @param renderPass - The render pass defining render targets and clear operations
   * @param cameraId - Identifier for the camera used for rendering
   * @param zWrite - Whether to enable depth writing during rendering
   * @param options - `depthOnly` draws the primitive with a depth-only pipeline (the depth prepass);
   * `allowEqualDepth` lets the color pass pass the depth written by the prepass
   */
  draw(
    engine: Engine,
    primitive: Primitive,
    material: Material,
    renderPass: RenderPass,
    cameraId: number,
    zWrite: boolean,
    _displayIdx: number,
    options: { depthOnly?: boolean; allowEqualDepth?: boolean } = {}
  ) {
    const isBufferLessRendering = renderPass.isBufferLessRenderingMode();
    const VertexHandles = primitive._vertexHandles;
    if (!isBufferLessRendering && VertexHandles == null) {
      return;
    }

    if (!isBufferLessRendering) {
      const mesh = primitive.mesh as Mesh;
      const entity = mesh.meshEntitiesInner[0]; // get base mesh for instancing draw
      material._materialContent._setInternalSettingParametersToGpuWebGpu({
        engine,
        material: material,
        args: {
          cameraComponentSid: cameraId,
          entity,
        },
      });
    }

    // The IBL cube maps come from the environment of the render pass, so every material of the pass reads the
    // same environment and the draws of a shared material keep one bind group.
    const environment = renderPass._getEffectiveEnvironment();

    // The material parts of the key (the shader program and the render state key) are added by the pipeline cache. The
    // attachment state (formats and sample count) is that of the bundle encoder the draw is recorded into: a render pass
    // retargeted to attachments of other formats needs other pipelines.
    const attachmentStateKey = this.__resources.getRenderBundles().getRenderBundleEncoderAttachmentStateKey();
    const renderPipelineId = `${primitive._getFingerPrint()} ${renderPass.renderPassUID} ${zWrite} ${attachmentStateKey}`;

    const bindGroups = this.__resources
      .getBindGroups()
      .getDrawBindGroups(
        engine,
        material,
        environment.diffuseCubeMap,
        environment.specularCubeMap,
        environment.sheenCubeMap
      );

    const [pipeline, _recreated] = this.__resources
      .getRenderPipelines()
      .getOrCreateRenderPipeline(
        renderPipelineId,
        bindGroups.pipelineLayoutKey,
        bindGroups.pipelineLayout,
        primitive,
        material,
        renderPass,
        zWrite,
        options
      );

    const renderBundles = this.__resources.getRenderBundles();
    renderBundles.setBindGroup(0, bindGroups.storage);
    renderBundles.setPipeline(pipeline);
    renderBundles.setBindGroup(1, bindGroups.texture);
    renderBundles.setBindGroup(2, bindGroups.sampler);
    // With GPU culling, the instance vertex buffer is the range of the visible instances written by the culling
    // compute pass (same layout as the variation VBO), and the instance count comes from an indirect buffer.
    const culledDraw = isBufferLessRendering
      ? undefined
      : this.__registerGpuCulledDraw(engine, primitive, primitive.mesh as Mesh, renderPass, cameraId);
    if (culledDraw?.deformedVertexOffset !== undefined) {
      // The vertex shader reads the vertices deformed by the compute shader at this offset (processGeometry).
      this.__resources.getDrawParameters().selectDeformedVertexOffset(culledDraw.deformedVertexOffset);
    }
    renderBundles.setBindGroup(3, this.__resources.getDrawParameters().getCurrentDrawParametersBindGroup()!);
    if (isBufferLessRendering) {
      renderBundles.draw(renderPass._drawVertexNumberForBufferLessRendering);
    } else {
      const mesh = primitive.mesh as Mesh;
      // Vertex and index data are ranges of a few shared buffers (see WebGpuBufferArena).
      const getVertexBufferRange = (handle: WebGPUResourceHandle) =>
        this.__resources.getVertexBuffers()._getVertexBufferRange(handle);
      const instanceBuffer = culledDraw?.instanceVertexBuffer ?? getVertexBufferRange(mesh._variationVBOUid)!;
      renderBundles.setVertexBuffer(0, instanceBuffer);
      const vboHandles = VertexHandles!.vboHandles;
      for (let i = 0; i < vboHandles.length; i++) {
        renderBundles.setVertexBuffer(i + 1, getVertexBufferRange(vboHandles[i])!);
      }

      if (primitive.hasIndices()) {
        const indicesBuffer = getVertexBufferRange(VertexHandles!.iboHandle!)!;
        renderBundles.setIndexBuffer(indicesBuffer, primitive.getIndexBitSize());
        if (culledDraw != null) {
          renderBundles.drawIndexedIndirect(culledDraw.indirectBuffer, culledDraw.indirectOffset);
        } else {
          const indicesAccessor = primitive.indicesAccessor!;
          // The instance count has to match the variation data, not the entities that share the
          // mesh: an entity that joined it after the last Load stage is not in the data yet.
          renderBundles.drawIndexed(indicesAccessor.elementCount, mesh._variationInstanceCount);
        }
      } else if (culledDraw != null) {
        renderBundles.drawIndirect(culledDraw.indirectBuffer, culledDraw.indirectOffset);
      } else {
        const vertexCount = primitive.attributeAccessors[0].elementCount;
        renderBundles.draw(vertexCount, mesh._variationInstanceCount);
      }
    }
  }

  /**
   * Registers the draw of a primitive for GPU culling when it applies, so that it is recorded as an indirect draw.
   * The condition must match the one of the CPU culling (MeshRendererComponent.__cullingWithViewFrustum), which
   * keeps the primitives of such meshes in the render list regardless of their visibility.
   *
   * @returns The indirect draw, or undefined to draw every instance directly (GPU culling disabled, not applicable,
   *   or its tables are full for this frame)
   */
  private __registerGpuCulledDraw(
    engine: Engine,
    primitive: Primitive,
    mesh: Mesh,
    renderPass: RenderPass,
    cameraId: number
  ): GpuCulledDraw | undefined {
    const gpuCulling = this.__resources.getGpuCulling();
    if (
      gpuCulling == null ||
      !gpuCulling.isRecording ||
      !mesh._isGpuCullable ||
      !MeshRendererComponent._isGpuCullingActive(engine, renderPass)
    ) {
      return undefined;
    }
    const elementCount = primitive.hasIndices()
      ? primitive.indicesAccessor!.elementCount
      : primitive.attributeAccessors[0].elementCount;
    return gpuCulling.registerDraw(engine, mesh, primitive, cameraId, elementCount);
  }
}
