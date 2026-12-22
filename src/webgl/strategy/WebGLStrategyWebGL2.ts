import { AnimationComponent } from '../../foundation/components/Animation/AnimationComponent';
import { CameraComponent } from '../../foundation/components/Camera/CameraComponent';
import { _getCameraControllerUpdateCount } from '../../foundation/components/CameraController/CameraControllerUpdateCount';
import { LightComponent } from '../../foundation/components/Light/LightComponent';
import { MeshComponent } from '../../foundation/components/Mesh/MeshComponent';
import { SceneGraphComponent } from '../../foundation/components/SceneGraph/SceneGraphComponent';
import { TransformComponent } from '../../foundation/components/Transform/TransformComponent';
import { ShaderType } from '../../foundation/definitions/ShaderType';
import type { Mesh } from '../../foundation/geometry/Mesh';
import type { Primitive } from '../../foundation/geometry/Primitive';
import type { Material } from '../../foundation/materials/core/Material';
import { CGAPIResourceRepository } from '../../foundation/renderer/CGAPIResourceRepository';
import type { CGAPIStrategy } from '../../foundation/renderer/CGAPIStrategy';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import type { CGAPIResourceHandle, Count, Index, PrimitiveUID, WebGLResourceHandle } from '../../types/CommonTypes';
import { getGlslComponentDataAccessors } from '../buffers/ComponentDataAccessorGLSL';
import { getGlslGlobalPropertyAccessor, getGlslMaterialPropertyAccessor } from '../buffers/ShaderPropertyAccessorGLSL';
import { WebGLMorphUniformBuffers } from '../buffers/WebGLMorphUniformBuffers';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import { _setupMaterialUniformLocations } from '../programs/WebGLMaterialParameters';
import { _createWebGLShaderProgram, _createWebGLShaderProgramFromSources } from '../programs/WebGLShaderProgramBuilder';
import type { ShaderSources, WebGLStrategy } from './WebGLStrategy';
import WebGLStrategyCommonMethod, { setupShaderProgram } from './WebGLStrategyCommonMethod';
import { WebGLStrategyDataUploader } from './WebGLStrategyDataUploader';
import { WebGLStrategyMeshBatchRenderer } from './WebGLStrategyMeshBatchRenderer';
import { WebGLStrategyMeshDrawer } from './WebGLStrategyMeshDrawer';

declare const spector: any;

/**
 * WebGL rendering strategy implementation that uses data textures for storing shader data.
 * This strategy stores uniform data in textures rather than traditional uniform variables,
 * enabling support for larger amounts of instance data and more efficient batch rendering.
 *
 * @remarks
 * This class implements both CGAPIStrategy and WebGLStrategy interfaces, providing
 * a complete rendering pipeline for WebGL with data texture optimization.
 * The strategy is particularly useful for rendering many instances with unique properties.
 */
export class WebGLStrategyWebGL2 implements CGAPIStrategy, WebGLStrategy {
  private __engine: Engine;
  private __uploader: WebGLStrategyDataUploader;
  private __batchRenderer: WebGLStrategyMeshBatchRenderer;
  private __drawer: WebGLStrategyMeshDrawer;
  private __morphUniformBuffers: WebGLMorphUniformBuffers;
  private __lastRenderPassTickCount = -1;
  private __lightComponents?: LightComponent[];
  public _totalSizeOfGPUShaderDataStorageExceptMorphData = 0;

  private __lastMaterialsUpdateCount = -1;
  private __lastLightClusterDataVersion = -1;
  private __lastLightComponentsUpdateCount = -1;
  private __lastGpuInstanceDataVersion = -1;
  private __lastTransformComponentsUpdateCount = -1;
  private __lastSceneGraphComponentsUpdateCount = -1;
  private __lastCameraComponentsUpdateCount = -1;
  private __lastCameraControllerComponentsUpdateCount = -1;

  /**
   * Private constructor to enforce singleton pattern.
   * Creates the data uploader, which initializes the current component SIDs from the engine's
   * GlobalDataRepository to avoid null reference errors during rendering.
   */
  private constructor(engine: Engine) {
    this.__engine = engine;
    this.__morphUniformBuffers = new WebGLMorphUniformBuffers(engine);
    this.__uploader = new WebGLStrategyDataUploader(engine, () => {
      // The old texture object is gone, so the next draw must bind the program and the
      // data texture again even if the same shader program is still current.
      this.__drawer.invalidateShaderCache();
    });
    this.__drawer = new WebGLStrategyMeshDrawer(engine, this.__uploader, {
      setupShaderProgram: (material, primitive) => setupShaderProgram(material, primitive, this),
      attachVertexDataInner: (mesh, primitive, primitiveIndex, glw, instanceIDBufferUid) =>
        this.attachVertexDataInner(mesh, primitive, primitiveIndex, glw, instanceIDBufferUid),
      dettachVertexData: glw => this.dettachVertexData(glw),
      getLightComponents: () => this.__lightComponents,
    });
    this.__batchRenderer = new WebGLStrategyMeshBatchRenderer(engine, {
      renderInner: (primitiveUid, glw, renderPass, isVRMainPass, displayCount, deferred, primitive) =>
        this.__drawer.renderInner(primitiveUid, glw, renderPass, isVRMainPass, displayCount, deferred, primitive),
      setupShaderProgram: (material, primitive) => setupShaderProgram(material, primitive, this),
    });
  }

  /**
   * Sets up a shader program for the specified material and primitive.
   * This method creates and configures the complete shader program including
   * uniform locations and data texture-specific shader definitions.
   *
   * @param material - The material that requires shader setup
   * @param primitive - The primitive geometry that will use this shader
   * @returns The resource handle of the created or retrieved shader program
   *
   * @remarks
   * This method handles:
   * - Creating the WebGL shader program with data texture method definitions
   * - Setting up basic uniform locations for the material
   * - Configuring material node uniform locations
   * - Setting up additional uniform locations for point sprites
   * - Configuring data texture-specific uniform locations
   */
  public setupShaderForMaterial(material: Material, primitive: Primitive): CGAPIResourceHandle {
    const webglResourceRepository = this.__engine.webglResourceRepository;
    const _glw = webglResourceRepository.currentWebGLContextWrapper!;

    const [programUid, newOne] = _createWebGLShaderProgram(
      this.__engine,
      material,
      getGlslComponentDataAccessors(this.__engine, ShaderType.VertexShader),
      getGlslComponentDataAccessors(this.__engine, ShaderType.PixelShader),
      getGlslGlobalPropertyAccessor,
      getGlslMaterialPropertyAccessor,
      WebGLMorphUniformBuffers.getMorphedPositionGetter(this.__engine),
      primitive
    );
    material._registerShaderProgram(primitive, programUid);

    if (newOne) {
      _setupMaterialUniformLocations(this.__engine, material, programUid);

      this.__engine.globalDataRepository._setUniformLocationsForWebGL2ModeOnly(material.getShaderProgramUid(primitive));

      webglResourceRepository.setUniformBlockBindingForMorphOffsetsAndWeights(
        programUid,
        this.__morphUniformBuffers.morphOffsetsUniformBufferUid,
        this.__morphUniformBuffers.morphWeightsUniformBufferUid
      );
    }

    return programUid;
  }

  /**
   * Re-establishes a shader program for a material using updated shader sources.
   * This method is typically called by debugging tools like Spector.js when
   * shader sources are modified at runtime for inspection or debugging.
   *
   * @param material - The material whose shader needs to be re-setup
   * @param primitive - The primitive geometry associated with the shader
   * @param updatedShaderSources - The modified shader source code
   * @param onError - Callback function to handle compilation or linking errors
   * @returns The resource handle of the updated shader program, or InvalidCGAPIResourceUid on failure
   *
   * @remarks
   * This method performs the same setup as setupShaderForMaterial but uses
   * externally provided shader sources instead of generating them. It's primarily
   * used for debugging workflows where shaders are modified at runtime.
   */
  public _reSetupShaderForMaterialBySpector(
    material: Material,
    primitive: Primitive,
    updatedShaderSources: ShaderSources,
    onError: (message: string) => void
  ): CGAPIResourceHandle {
    const [programUid, newOne] = _createWebGLShaderProgramFromSources(
      this.__engine,
      material,
      primitive,
      updatedShaderSources,
      onError
    );
    material._registerShaderProgram(primitive, programUid);
    if (programUid === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      return programUid;
    }

    if (newOne) {
      _setupMaterialUniformLocations(this.__engine, material, programUid);
    }

    this.__engine.globalDataRepository._setUniformLocationsForWebGL2ModeOnly(material.getShaderProgramUid(primitive));

    return programUid;
  }

  /**
   * Loads and prepares a mesh component for rendering with the data texture strategy.
   * This method validates the mesh, updates current component SIDs, and ensures
   * the mesh's VBO and VAO are properly set up.
   *
   * @param meshComponent - The mesh component to load and prepare for rendering
   * @returns true if the mesh was successfully loaded, false if there was an error
   *
   * @remarks
   * This method performs several important tasks:
   * - Validates that the mesh component has a valid mesh
   * - Updates the current component SIDs for data texture access
   * - Triggers VBO/VAO setup if the mesh hasn't been set up yet
   * - Recreates the data texture only when the setup added morph target data
   */
  $load(meshComponent: MeshComponent) {
    const mesh = meshComponent.mesh as Mesh;
    if (mesh == null) {
      MeshComponent.alertNoMeshSet(meshComponent);
      return false;
    }

    this.__uploader.resetCurrentComponentSIDs();

    // update VBO and VAO
    if (!mesh.isSetUpDone()) {
      mesh._updateVBOAndVAO();
      this.__uploader.recreateIfMorphDataGrew();
    }

    return true;
  }

  common_$load(): void {
    this.__morphUniformBuffers.load();
  }

  /**
   * Deletes the current data texture and frees associated GPU resources.
   * This method should be called when the data texture needs to be recreated
   * or when cleaning up resources.
   *
   * @remarks
   * After calling this method, the data texture UID is reset to an invalid state,
   * and a new data texture will be created on the next rendering cycle.
   */
  deleteDataTexture(): void {
    this.__uploader.deleteDataTexture();
  }

  /**
   * Prepares the rendering pipeline before actual rendering begins.
   * This method updates GPU storage (data texture and UBO) based on component
   * update states and manages light components for the current frame.
   *
   * @remarks
   * This method performs conditional updates based on what has changed:
   * - Full update: When animation, transforms, scene graph, or materials change
   * - Camera-only update: When only camera or camera controller data changes
   * - Also retrieves current light components for the rendering pass
   *
   * The method tracks update counts to avoid unnecessary GPU uploads and
   * provides optimal performance by updating only what has changed.
   */
  prerender(): void {
    // The instance SID / remap regions are appended to the data texture. Recreate it
    // when the number of stable instance slots outgrows the currently reserved rows.
    this.__uploader.recreateIfInstanceSidCapacityExceeded();

    // Re-upload the GPU instance data when any of its sources changed. The light cluster system is one of them:
    // it writes the all-light list and the cluster tables into the same data, so its `dataVersion` has to be
    // compared like the component update counts. (The cluster tables themselves are uploaded as dirty ranges by
    // WebGLDataTexture.update.)
    if (
      AnimationComponent.getIsAnimating(this.__engine) ||
      TransformComponent.getUpdateCount(this.__engine) !== this.__lastTransformComponentsUpdateCount ||
      SceneGraphComponent.getUpdateCount(this.__engine) !== this.__lastSceneGraphComponentsUpdateCount ||
      CameraComponent.getCurrentCameraUpdateCount(this.__engine) !== this.__lastCameraComponentsUpdateCount ||
      _getCameraControllerUpdateCount(this.__engine) !== this.__lastCameraControllerComponentsUpdateCount ||
      this.__engine.materialRepository.stateVersion !== this.__lastMaterialsUpdateCount ||
      this.__engine.lightClusterSystem.dataVersion !== this.__lastLightClusterDataVersion ||
      LightComponent.getUpdateCount(this.__engine) !== this.__lastLightComponentsUpdateCount ||
      this.__engine._gpuInstanceDataVersion !== this.__lastGpuInstanceDataVersion ||
      this.__uploader.isDataTextureInvalid()
    ) {
      // Setup GPU Storage (Data Texture & UBO)
      this.__uploader.updateDataTexture();
      this.__uploader.createAndUpdateUBO();
      this.__lastTransformComponentsUpdateCount = TransformComponent.getUpdateCount(this.__engine);
      this.__lastSceneGraphComponentsUpdateCount = SceneGraphComponent.getUpdateCount(this.__engine);
      this.__lastCameraComponentsUpdateCount = CameraComponent.getCurrentCameraUpdateCount(this.__engine);
      this.__lastCameraControllerComponentsUpdateCount = _getCameraControllerUpdateCount(this.__engine);
      this.__lastMaterialsUpdateCount = this.__engine.materialRepository.stateVersion;
      this.__lastLightClusterDataVersion = this.__engine.lightClusterSystem.dataVersion;
      this.__lastLightComponentsUpdateCount = LightComponent.getUpdateCount(this.__engine);
      this.__lastGpuInstanceDataVersion = this.__engine._gpuInstanceDataVersion;
    }

    this.__morphUniformBuffers.prerender();

    this.__lightComponents = this.__engine.componentRepository.getComponentsWithType(LightComponent) as
      | LightComponent[]
      | undefined;
  }

  /**
   * Attaches GPU data for a primitive (placeholder implementation).
   * This method is part of the CGAPIStrategy interface but is not used
   * in the data texture strategy since data is handled through textures.
   *
   * @param primitive - The primitive to attach GPU data for
   */
  attachGPUData(_primitive: Primitive): void {}

  /**
   * Internal GPU data attachment (placeholder implementation).
   * This method is part of the interface but not actively used in data texture strategy.
   *
   * @param gl - The WebGL rendering context
   * @param shaderProgram - The shader program to attach data to
   */
  attachGPUDataInner(_gl: WebGLRenderingContext, _shaderProgram: WebGLProgram) {}

  /**
   * Attaches vertex data for a primitive (placeholder implementation).
   * This method is part of the interface but delegates to attachVertexDataInner.
   *
   * @param i - Index parameter (unused in this implementation)
   * @param primitive - The primitive to attach vertex data for
   * @param glw - The WebGL context wrapper
   * @param instanceIDBufferUid - The instance ID buffer resource handle
   */
  attachVertexData(
    _i: number,
    _primitive: Primitive,
    _glw: WebGLContextWrapper,
    _instanceIDBufferUid: WebGLResourceHandle
  ): void {}

  /**
   * Internal implementation for attaching vertex data to the rendering pipeline.
   * This method binds the appropriate Vertex Array Object (VAO) or sets up
   * vertex attribute pointers and element buffer bindings.
   *
   * @param mesh - The mesh containing the vertex data
   * @param primitive - The specific primitive within the mesh
   * @param primitiveIndex - Index of the primitive within the mesh
   * @param glw - The WebGL context wrapper for WebGL operations
   * @param instanceIDBufferUid - Resource handle for instance ID buffer
   *
   * @remarks
   * This method handles two scenarios:
   * - If a VAO exists, it simply binds the VAO (most efficient)
   * - If no VAO exists, it manually sets up vertex attributes and index buffer
   */
  attachVertexDataInner(
    mesh: Mesh,
    primitive: Primitive,
    primitiveIndex: Index,
    glw: WebGLContextWrapper,
    _instanceIDBufferUid: WebGLResourceHandle
  ): void {
    // bind
    const vao = this.__engine.webglResourceRepository.getWebGLResource(
      mesh._webglResources.getVaoUid(primitiveIndex)
    ) as WebGLVertexArrayObjectOES;
    if (vao != null) {
      glw.bindVertexArray(vao);
    } else {
      // The previous draw may have left its VAO bound. Unbind it so that the attribute setup below
      // goes to the default vertex array instead of overwriting that VAO.
      glw.bindVertexArray(null);
      const vertexHandles = primitive.vertexHandles!;
      this.__engine.webglResourceRepository.setVertexDataToPipeline(vertexHandles, primitive, mesh._variationVBOUid);
      const ibo = this.__engine.webglResourceRepository.getWebGLResource(vertexHandles.iboHandle!) as WebGLBuffer;
      const gl = glw.getRawContext();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    }
  }

  /**
   * Detaches vertex data after rendering to keep VAO state isolated from external renderers.
   *
   * @param glw - The WebGL context wrapper for WebGL operations
   */
  dettachVertexData(glw: WebGLContextWrapper): void {
    const gl = glw.getRawContext();
    glw.bindVertexArray(null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  /**
   * Gets the singleton instance of WebGLStrategyWebGL2.
   * Creates the instance if it doesn't exist and initializes the WebXR system reference.
   *
   * @returns The singleton instance of WebGLStrategyWebGL2
   *
   * @remarks
   * This method ensures only one instance of the strategy exists throughout the application
   * and properly initializes the WebXR system for VR/AR rendering capabilities.
   */
  static init(engine: Engine) {
    return new WebGLStrategyWebGL2(engine);
  }

  /**
   * Main rendering method that processes all primitives in a render pass.
   * This method handles different primitive types (opaque, translucent, blend)
   * and manages VR/non-VR rendering modes.
   *
   * @param primitiveUids - Array of primitive UIDs to render
   * @param renderPass - The render pass configuration
   * @param renderPassTickCount - Current tick count for the render pass
   * @param displayIdx - The index of the display to render to
   * @returns true if any primitives were successfully rendered, false otherwise
   *
   * @remarks
   * This method processes primitives in the following order:
   * 1. Opaque primitives (back-to-front for depth optimization)
   * 2. Translucent primitives (front-to-back for proper blending)
   * 3. Blend primitives with Z-write enabled
   * 4. Blend primitives without Z-write
   *
   * The method also handles buffer-less rendering mode for special cases
   * and manages depth mask settings for different primitive types.
   */
  common_$render(
    primitiveUids: PrimitiveUID[],
    renderPass: RenderPass,
    renderPassTickCount: Count,
    _displayIdx: Index
  ) {
    if (typeof spector !== 'undefined') {
      spector.setMarker('|  |  WebGL2:common_$render#');
    }
    const glw = this.__engine.webglResourceRepository.currentWebGLContextWrapper!;
    const gl = glw.getRawContextAsWebGL2();

    const isVRMainPass = WebGLStrategyCommonMethod.isVrMainPass(this.__engine, renderPass);
    const displayCount = WebGLStrategyCommonMethod.getDisplayCount(isVRMainPass, this.__engine._webXRSystemIfEnabled);
    // The sort publishes the primitives in the same order as their uids, so the hot loops can
    // skip a repository lookup per primitive. The check keeps this valid for callers that pass
    // another array (e.g. a cloned render pass).
    const primitives = renderPass._lastPrimitiveUids === primitiveUids ? renderPass._lastPrimitives : null;

    if (renderPass.isBufferLessRenderingMode()) {
      // Reported as rendered even when the material cannot be drawn, so that the pass stays armed for a material set
      // later with setMaterial.
      this.__drawer.renderWithoutBuffers(gl, renderPass, isVRMainPass);
      WebGLStrategyCommonMethod.resetDepthState(this.__engine, gl);
      WebGLStrategyCommonMethod.resetStencilState(this.__engine, gl);
      return true;
    }

    this.__uploader.uploadInstanceTables(primitiveUids, renderPass, primitives);

    let renderedSomething = false;
    // The draws combine the depth writes allowed here with their material's (WebGLStrategyCommonMethod.setDepthState).
    // The pass's depth write mask holds for every queue, also when the opaque queue is not drawn.
    WebGLStrategyCommonMethod.setDepthWriteAllowed(this.__engine, renderPass.depthWriteMask);
    // The draws test their material's stencil state against the pass's reference.
    WebGLStrategyCommonMethod.setStencilReference(this.__engine, renderPass.stencilReference);

    // For opaque primitives
    if (renderPass._toRenderOpaquePrimitives) {
      // Drawing from the nearest object
      renderedSomething =
        this.__batchRenderer.renderBucket(
          primitiveUids,
          primitives,
          renderPass._lastOpaqueIndex,
          0,
          -1,
          glw,
          renderPass,
          isVRMainPass,
          displayCount
        ) || renderedSomething;
    }

    if (renderPass._toRenderTranslucentPrimitives) {
      // Draw Translucent primitives
      renderedSomething =
        this.__batchRenderer.renderBucket(
          primitiveUids,
          primitives,
          renderPass._lastOpaqueIndex + 1,
          renderPass._lastTranslucentIndex,
          1,
          glw,
          renderPass,
          isVRMainPass,
          displayCount
        ) || renderedSomething;
    }

    if (renderPass._toRenderBlendWithZWritePrimitives) {
      // Draw Blend primitives with ZWrite
      renderedSomething =
        this.__batchRenderer.renderBucket(
          primitiveUids,
          primitives,
          renderPass._lastTranslucentIndex + 1,
          renderPass._lastBlendWithZWriteIndex,
          1,
          glw,
          renderPass,
          isVRMainPass,
          displayCount
        ) || renderedSomething;
    }

    if (renderPass._toRenderBlendWithoutZWritePrimitives) {
      // disable depth write for blend primitives
      WebGLStrategyCommonMethod.setDepthWriteAllowed(this.__engine, false);

      // Draw Blend primitives without ZWrite
      renderedSomething =
        this.__batchRenderer.renderBucket(
          primitiveUids,
          primitives,
          renderPass._lastBlendWithZWriteIndex + 1,
          renderPass._lastBlendWithoutZWriteIndex,
          1,
          glw,
          renderPass,
          isVRMainPass,
          displayCount
        ) || renderedSomething;
    }

    WebGLStrategyCommonMethod.resetDepthState(this.__engine, gl);
    WebGLStrategyCommonMethod.resetStencilState(this.__engine, gl);

    // Draws leave their VAO bound (see WebGLStrategyMeshDrawer.renderInner), so detach once per pass to keep the VAO state
    // isolated from external renderers (e.g. Effekseer) and from other passes.
    this.dettachVertexData(glw);

    this.__lastRenderPassTickCount = renderPassTickCount;

    // this.__webglResourceRepository.unbindTextureSamplers();

    return renderedSomething;
  }

  /**
   * Destroys all GPU resources held by this strategy.
   * Should be called when the engine is being destroyed.
   */
  destroy(): void {
    this.__uploader.destroy();
    this.__morphUniformBuffers.destroy();
  }

  // $render(): void {}
}
