// src/webgl/strategy/WebGLStrategyWebGL2.ts
import { AnimationComponent } from "../../foundation/components/Animation/AnimationComponent.js";
import { CameraComponent } from "../../foundation/components/Camera/CameraComponent.js";
import { _getCameraControllerUpdateCount } from "../../foundation/components/CameraController/CameraControllerUpdateCount.js";
import { LightComponent } from "../../foundation/components/Light/LightComponent.js";
import { MeshComponent } from "../../foundation/components/Mesh/MeshComponent.js";
import { SceneGraphComponent } from "../../foundation/components/SceneGraph/SceneGraphComponent.js";
import { TransformComponent } from "../../foundation/components/Transform/TransformComponent.js";
import { ShaderType } from "../../foundation/definitions/ShaderType.js";
import { CGAPIResourceRepository } from "../../foundation/renderer/CGAPIResourceRepository.js";
import { getGlslComponentDataAccessors } from "../buffers/ComponentDataAccessorGLSL.js";
import { getGlslGlobalPropertyAccessor, getGlslMaterialPropertyAccessor } from "../buffers/ShaderPropertyAccessorGLSL.js";
import { WebGLMorphUniformBuffers } from "../buffers/WebGLMorphUniformBuffers.js";
import { _setupMaterialUniformLocations } from "../programs/WebGLMaterialParameters.js";
import { _createWebGLShaderProgram, _createWebGLShaderProgramFromSources } from "../programs/WebGLShaderProgramBuilder.js";
import WebGLStrategyCommonMethod, { setupShaderProgram } from "./WebGLStrategyCommonMethod.js";
import { WebGLStrategyDataUploader } from "./WebGLStrategyDataUploader.js";
import { WebGLStrategyMeshBatchRenderer } from "./WebGLStrategyMeshBatchRenderer.js";
import { WebGLStrategyMeshDrawer } from "./WebGLStrategyMeshDrawer.js";
var WebGLStrategyWebGL2 = class _WebGLStrategyWebGL2 {
  /**
   * Private constructor to enforce singleton pattern.
   * Creates the data uploader, which initializes the current component SIDs from the engine's
   * GlobalDataRepository to avoid null reference errors during rendering.
   */
  constructor(engine) {
    this.tG = -1;
    this._totalSizeOfGPUShaderDataStorageExceptMorphData = 0;
    this.pG = -1;
    this.qG = -1;
    this.Mc = -1;
    this.rG = -1;
    this.Lc = -1;
    this.sG = -1;
    this.SB = -1;
    this.Nc = -1;
    this.c = engine;
    this.lG = new WebGLMorphUniformBuffers(engine);
    this.cG = new WebGLStrategyDataUploader(engine, () => {
      this.nG.invalidateShaderCache();
    });
    this.nG = new WebGLStrategyMeshDrawer(engine, this.cG, {
      setupShaderProgram: (material, primitive) => setupShaderProgram(material, primitive, this),
      attachVertexDataInner: (mesh, primitive, primitiveIndex, glw, instanceIDBufferUid) => this.attachVertexDataInner(mesh, primitive, primitiveIndex, glw, instanceIDBufferUid),
      dettachVertexData: (glw) => this.dettachVertexData(glw),
      getLightComponents: () => this.oG
    });
    this.mG = new WebGLStrategyMeshBatchRenderer(engine, {
      renderInner: (primitiveUid, glw, renderPass, isVRMainPass, displayCount, deferred, primitive) => this.nG.renderInner(primitiveUid, glw, renderPass, isVRMainPass, displayCount, deferred, primitive),
      setupShaderProgram: (material, primitive) => setupShaderProgram(material, primitive, this)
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
  setupShaderForMaterial(material, primitive) {
    const webglResourceRepository = this.c.webglResourceRepository;
    const _glw = webglResourceRepository.currentWebGLContextWrapper;
    const [programUid, newOne] = _createWebGLShaderProgram(
      this.c,
      material,
      getGlslComponentDataAccessors(this.c, ShaderType.VertexShader),
      getGlslComponentDataAccessors(this.c, ShaderType.PixelShader),
      getGlslGlobalPropertyAccessor,
      getGlslMaterialPropertyAccessor,
      WebGLMorphUniformBuffers.getMorphedPositionGetter(this.c),
      primitive
    );
    material._registerShaderProgram(primitive, programUid);
    if (newOne) {
      _setupMaterialUniformLocations(this.c, material, programUid);
      this.c.globalDataRepository._setUniformLocationsForWebGL2ModeOnly(material.getShaderProgramUid(primitive));
      webglResourceRepository.setUniformBlockBindingForMorphOffsetsAndWeights(
        programUid,
        this.lG.morphOffsetsUniformBufferUid,
        this.lG.morphWeightsUniformBufferUid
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
  _reSetupShaderForMaterialBySpector(material, primitive, updatedShaderSources, onError) {
    const [programUid, newOne] = _createWebGLShaderProgramFromSources(
      this.c,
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
      _setupMaterialUniformLocations(this.c, material, programUid);
    }
    this.c.globalDataRepository._setUniformLocationsForWebGL2ModeOnly(material.getShaderProgramUid(primitive));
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
  $load(meshComponent) {
    const mesh = meshComponent.mesh;
    if (mesh == null) {
      MeshComponent.alertNoMeshSet(meshComponent);
      return false;
    }
    this.cG.resetCurrentComponentSIDs();
    if (!mesh.isSetUpDone()) {
      mesh._updateVBOAndVAO();
      this.cG.recreateIfMorphDataGrew();
    }
    return true;
  }
  common_$load() {
    this.lG.load();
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
  deleteDataTexture() {
    this.cG.deleteDataTexture();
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
  prerender() {
    this.cG.recreateIfInstanceSidCapacityExceeded();
    if (AnimationComponent.getIsAnimating(this.c) || TransformComponent.getUpdateCount(this.c) !== this.Lc || SceneGraphComponent.getUpdateCount(this.c) !== this.sG || CameraComponent.getCurrentCameraUpdateCount(this.c) !== this.SB || _getCameraControllerUpdateCount(this.c) !== this.Nc || this.c.materialRepository.stateVersion !== this.pG || this.c.lightClusterSystem.dataVersion !== this.qG || LightComponent.getUpdateCount(this.c) !== this.Mc || this.c._gpuInstanceDataVersion !== this.rG || this.cG.isDataTextureInvalid()) {
      this.cG.updateDataTexture();
      this.cG.createAndUpdateUBO();
      this.Lc = TransformComponent.getUpdateCount(this.c);
      this.sG = SceneGraphComponent.getUpdateCount(this.c);
      this.SB = CameraComponent.getCurrentCameraUpdateCount(this.c);
      this.Nc = _getCameraControllerUpdateCount(this.c);
      this.pG = this.c.materialRepository.stateVersion;
      this.qG = this.c.lightClusterSystem.dataVersion;
      this.Mc = LightComponent.getUpdateCount(this.c);
      this.rG = this.c._gpuInstanceDataVersion;
    }
    this.lG.prerender();
    this.oG = this.c.componentRepository.getComponentsWithType(LightComponent);
  }
  /**
   * Attaches GPU data for a primitive (placeholder implementation).
   * This method is part of the CGAPIStrategy interface but is not used
   * in the data texture strategy since data is handled through textures.
   *
   * @param primitive - The primitive to attach GPU data for
   */
  attachGPUData(_primitive) {
  }
  /**
   * Internal GPU data attachment (placeholder implementation).
   * This method is part of the interface but not actively used in data texture strategy.
   *
   * @param gl - The WebGL rendering context
   * @param shaderProgram - The shader program to attach data to
   */
  attachGPUDataInner(_gl, _shaderProgram) {
  }
  /**
   * Attaches vertex data for a primitive (placeholder implementation).
   * This method is part of the interface but delegates to attachVertexDataInner.
   *
   * @param i - Index parameter (unused in this implementation)
   * @param primitive - The primitive to attach vertex data for
   * @param glw - The WebGL context wrapper
   * @param instanceIDBufferUid - The instance ID buffer resource handle
   */
  attachVertexData(_i, _primitive, _glw, _instanceIDBufferUid) {
  }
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
  attachVertexDataInner(mesh, primitive, primitiveIndex, glw, _instanceIDBufferUid) {
    const vao = this.c.webglResourceRepository.getWebGLResource(
      mesh._webglResources.getVaoUid(primitiveIndex)
    );
    if (vao != null) {
      glw.bindVertexArray(vao);
    } else {
      glw.bindVertexArray(null);
      const vertexHandles = primitive.vertexHandles;
      this.c.webglResourceRepository.setVertexDataToPipeline(vertexHandles, primitive, mesh._variationVBOUid);
      const ibo = this.c.webglResourceRepository.getWebGLResource(vertexHandles.iboHandle);
      const gl = glw.getRawContext();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    }
  }
  /**
   * Detaches vertex data after rendering to keep VAO state isolated from external renderers.
   *
   * @param glw - The WebGL context wrapper for WebGL operations
   */
  dettachVertexData(glw) {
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
  static init(engine) {
    return new _WebGLStrategyWebGL2(engine);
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
  common_$render(primitiveUids, renderPass, renderPassTickCount, _displayIdx) {
    if (typeof spector !== "undefined") {
      spector.setMarker("|  |  WebGL2:common_$render#");
    }
    const glw = this.c.webglResourceRepository.currentWebGLContextWrapper;
    const gl = glw.getRawContextAsWebGL2();
    const isVRMainPass = WebGLStrategyCommonMethod.isVrMainPass(this.c, renderPass);
    const displayCount = WebGLStrategyCommonMethod.getDisplayCount(isVRMainPass, this.c._webXRSystemIfEnabled);
    const primitives = renderPass._lastPrimitiveUids === primitiveUids ? renderPass._lastPrimitives : null;
    if (renderPass.isBufferLessRenderingMode()) {
      this.nG.renderWithoutBuffers(gl, renderPass, isVRMainPass);
      WebGLStrategyCommonMethod.resetDepthState(this.c, gl);
      WebGLStrategyCommonMethod.resetStencilState(this.c, gl);
      return true;
    }
    this.cG.uploadInstanceTables(primitiveUids, renderPass, primitives);
    let renderedSomething = false;
    WebGLStrategyCommonMethod.setDepthWriteAllowed(this.c, renderPass.depthWriteMask);
    WebGLStrategyCommonMethod.setStencilReference(this.c, renderPass.stencilReference);
    if (renderPass._toRenderOpaquePrimitives) {
      renderedSomething = this.mG.renderBucket(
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
      renderedSomething = this.mG.renderBucket(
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
      renderedSomething = this.mG.renderBucket(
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
      WebGLStrategyCommonMethod.setDepthWriteAllowed(this.c, false);
      renderedSomething = this.mG.renderBucket(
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
    WebGLStrategyCommonMethod.resetDepthState(this.c, gl);
    WebGLStrategyCommonMethod.resetStencilState(this.c, gl);
    this.dettachVertexData(glw);
    this.tG = renderPassTickCount;
    return renderedSomething;
  }
  /**
   * Destroys all GPU resources held by this strategy.
   * Should be called when the engine is being destroyed.
   */
  destroy() {
    this.cG.destroy();
    this.lG.destroy();
  }
  // $render(): void {}
};
export {
  WebGLStrategyWebGL2
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdsL3N0cmF0ZWd5L1dlYkdMU3RyYXRlZ3lXZWJHTDIudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7IEFuaW1hdGlvbkNvbXBvbmVudCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9BbmltYXRpb24vQW5pbWF0aW9uQ29tcG9uZW50JztcbmltcG9ydCB7IENhbWVyYUNvbXBvbmVudCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9DYW1lcmEvQ2FtZXJhQ29tcG9uZW50JztcbmltcG9ydCB7IF9nZXRDYW1lcmFDb250cm9sbGVyVXBkYXRlQ291bnQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvQ2FtZXJhQ29udHJvbGxlci9DYW1lcmFDb250cm9sbGVyVXBkYXRlQ291bnQnO1xuaW1wb3J0IHsgTGlnaHRDb21wb25lbnQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvTGlnaHQvTGlnaHRDb21wb25lbnQnO1xuaW1wb3J0IHsgTWVzaENvbXBvbmVudCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9NZXNoL01lc2hDb21wb25lbnQnO1xuaW1wb3J0IHsgU2NlbmVHcmFwaENvbXBvbmVudCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9TY2VuZUdyYXBoL1NjZW5lR3JhcGhDb21wb25lbnQnO1xuaW1wb3J0IHsgVHJhbnNmb3JtQ29tcG9uZW50IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL1RyYW5zZm9ybS9UcmFuc2Zvcm1Db21wb25lbnQnO1xuaW1wb3J0IHsgU2hhZGVyVHlwZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvU2hhZGVyVHlwZSc7XG5pbXBvcnQgdHlwZSB7IE1lc2ggfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2dlb21ldHJ5L01lc2gnO1xuaW1wb3J0IHR5cGUgeyBQcmltaXRpdmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgdHlwZSB7IE1hdGVyaWFsIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9tYXRlcmlhbHMvY29yZS9NYXRlcmlhbCc7XG5pbXBvcnQgeyBDR0FQSVJlc291cmNlUmVwb3NpdG9yeSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnknO1xuaW1wb3J0IHR5cGUgeyBDR0FQSVN0cmF0ZWd5IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9yZW5kZXJlci9DR0FQSVN0cmF0ZWd5JztcbmltcG9ydCB0eXBlIHsgUmVuZGVyUGFzcyB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvUmVuZGVyUGFzcyc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgdHlwZSB7IENHQVBJUmVzb3VyY2VIYW5kbGUsIENvdW50LCBJbmRleCwgUHJpbWl0aXZlVUlELCBXZWJHTFJlc291cmNlSGFuZGxlIH0gZnJvbSAnLi4vLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHsgZ2V0R2xzbENvbXBvbmVudERhdGFBY2Nlc3NvcnMgfSBmcm9tICcuLi9idWZmZXJzL0NvbXBvbmVudERhdGFBY2Nlc3NvckdMU0wnO1xuaW1wb3J0IHsgZ2V0R2xzbEdsb2JhbFByb3BlcnR5QWNjZXNzb3IsIGdldEdsc2xNYXRlcmlhbFByb3BlcnR5QWNjZXNzb3IgfSBmcm9tICcuLi9idWZmZXJzL1NoYWRlclByb3BlcnR5QWNjZXNzb3JHTFNMJztcbmltcG9ydCB7IFdlYkdMTW9ycGhVbmlmb3JtQnVmZmVycyB9IGZyb20gJy4uL2J1ZmZlcnMvV2ViR0xNb3JwaFVuaWZvcm1CdWZmZXJzJztcbmltcG9ydCB0eXBlIHsgV2ViR0xDb250ZXh0V3JhcHBlciB9IGZyb20gJy4uL2NvbnRleHQvV2ViR0xDb250ZXh0V3JhcHBlcic7XG5pbXBvcnQgeyBfc2V0dXBNYXRlcmlhbFVuaWZvcm1Mb2NhdGlvbnMgfSBmcm9tICcuLi9wcm9ncmFtcy9XZWJHTE1hdGVyaWFsUGFyYW1ldGVycyc7XG5pbXBvcnQgeyBfY3JlYXRlV2ViR0xTaGFkZXJQcm9ncmFtLCBfY3JlYXRlV2ViR0xTaGFkZXJQcm9ncmFtRnJvbVNvdXJjZXMgfSBmcm9tICcuLi9wcm9ncmFtcy9XZWJHTFNoYWRlclByb2dyYW1CdWlsZGVyJztcbmltcG9ydCB0eXBlIHsgU2hhZGVyU291cmNlcywgV2ViR0xTdHJhdGVneSB9IGZyb20gJy4vV2ViR0xTdHJhdGVneSc7XG5pbXBvcnQgV2ViR0xTdHJhdGVneUNvbW1vbk1ldGhvZCwgeyBzZXR1cFNoYWRlclByb2dyYW0gfSBmcm9tICcuL1dlYkdMU3RyYXRlZ3lDb21tb25NZXRob2QnO1xuaW1wb3J0IHsgV2ViR0xTdHJhdGVneURhdGFVcGxvYWRlciB9IGZyb20gJy4vV2ViR0xTdHJhdGVneURhdGFVcGxvYWRlcic7XG5pbXBvcnQgeyBXZWJHTFN0cmF0ZWd5TWVzaEJhdGNoUmVuZGVyZXIgfSBmcm9tICcuL1dlYkdMU3RyYXRlZ3lNZXNoQmF0Y2hSZW5kZXJlcic7XG5pbXBvcnQgeyBXZWJHTFN0cmF0ZWd5TWVzaERyYXdlciB9IGZyb20gJy4vV2ViR0xTdHJhdGVneU1lc2hEcmF3ZXInO1xuXG5kZWNsYXJlIGNvbnN0IHNwZWN0b3I6IGFueTtcblxuLyoqXG4gKiBXZWJHTCByZW5kZXJpbmcgc3RyYXRlZ3kgaW1wbGVtZW50YXRpb24gdGhhdCB1c2VzIGRhdGEgdGV4dHVyZXMgZm9yIHN0b3Jpbmcgc2hhZGVyIGRhdGEuXG4gKiBUaGlzIHN0cmF0ZWd5IHN0b3JlcyB1bmlmb3JtIGRhdGEgaW4gdGV4dHVyZXMgcmF0aGVyIHRoYW4gdHJhZGl0aW9uYWwgdW5pZm9ybSB2YXJpYWJsZXMsXG4gKiBlbmFibGluZyBzdXBwb3J0IGZvciBsYXJnZXIgYW1vdW50cyBvZiBpbnN0YW5jZSBkYXRhIGFuZCBtb3JlIGVmZmljaWVudCBiYXRjaCByZW5kZXJpbmcuXG4gKlxuICogQHJlbWFya3NcbiAqIFRoaXMgY2xhc3MgaW1wbGVtZW50cyBib3RoIENHQVBJU3RyYXRlZ3kgYW5kIFdlYkdMU3RyYXRlZ3kgaW50ZXJmYWNlcywgcHJvdmlkaW5nXG4gKiBhIGNvbXBsZXRlIHJlbmRlcmluZyBwaXBlbGluZSBmb3IgV2ViR0wgd2l0aCBkYXRhIHRleHR1cmUgb3B0aW1pemF0aW9uLlxuICogVGhlIHN0cmF0ZWd5IGlzIHBhcnRpY3VsYXJseSB1c2VmdWwgZm9yIHJlbmRlcmluZyBtYW55IGluc3RhbmNlcyB3aXRoIHVuaXF1ZSBwcm9wZXJ0aWVzLlxuICovXG5leHBvcnQgY2xhc3MgV2ViR0xTdHJhdGVneVdlYkdMMiBpbXBsZW1lbnRzIENHQVBJU3RyYXRlZ3ksIFdlYkdMU3RyYXRlZ3kge1xuICBwcml2YXRlIF9fZW5naW5lOiBFbmdpbmU7XG4gIHByaXZhdGUgX191cGxvYWRlcjogV2ViR0xTdHJhdGVneURhdGFVcGxvYWRlcjtcbiAgcHJpdmF0ZSBfX2JhdGNoUmVuZGVyZXI6IFdlYkdMU3RyYXRlZ3lNZXNoQmF0Y2hSZW5kZXJlcjtcbiAgcHJpdmF0ZSBfX2RyYXdlcjogV2ViR0xTdHJhdGVneU1lc2hEcmF3ZXI7XG4gIHByaXZhdGUgX19tb3JwaFVuaWZvcm1CdWZmZXJzOiBXZWJHTE1vcnBoVW5pZm9ybUJ1ZmZlcnM7XG4gIHByaXZhdGUgX19sYXN0UmVuZGVyUGFzc1RpY2tDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fbGlnaHRDb21wb25lbnRzPzogTGlnaHRDb21wb25lbnRbXTtcbiAgcHVibGljIF90b3RhbFNpemVPZkdQVVNoYWRlckRhdGFTdG9yYWdlRXhjZXB0TW9ycGhEYXRhID0gMDtcblxuICBwcml2YXRlIF9fbGFzdE1hdGVyaWFsc1VwZGF0ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19sYXN0TGlnaHRDbHVzdGVyRGF0YVZlcnNpb24gPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RMaWdodENvbXBvbmVudHNVcGRhdGVDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fbGFzdEdwdUluc3RhbmNlRGF0YVZlcnNpb24gPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RTY2VuZUdyYXBoQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19sYXN0Q2FtZXJhQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19sYXN0Q2FtZXJhQ29udHJvbGxlckNvbXBvbmVudHNVcGRhdGVDb3VudCA9IC0xO1xuXG4gIC8qKlxuICAgKiBQcml2YXRlIGNvbnN0cnVjdG9yIHRvIGVuZm9yY2Ugc2luZ2xldG9uIHBhdHRlcm4uXG4gICAqIENyZWF0ZXMgdGhlIGRhdGEgdXBsb2FkZXIsIHdoaWNoIGluaXRpYWxpemVzIHRoZSBjdXJyZW50IGNvbXBvbmVudCBTSURzIGZyb20gdGhlIGVuZ2luZSdzXG4gICAqIEdsb2JhbERhdGFSZXBvc2l0b3J5IHRvIGF2b2lkIG51bGwgcmVmZXJlbmNlIGVycm9ycyBkdXJpbmcgcmVuZGVyaW5nLlxuICAgKi9cbiAgcHJpdmF0ZSBjb25zdHJ1Y3RvcihlbmdpbmU6IEVuZ2luZSkge1xuICAgIHRoaXMuX19lbmdpbmUgPSBlbmdpbmU7XG4gICAgdGhpcy5fX21vcnBoVW5pZm9ybUJ1ZmZlcnMgPSBuZXcgV2ViR0xNb3JwaFVuaWZvcm1CdWZmZXJzKGVuZ2luZSk7XG4gICAgdGhpcy5fX3VwbG9hZGVyID0gbmV3IFdlYkdMU3RyYXRlZ3lEYXRhVXBsb2FkZXIoZW5naW5lLCAoKSA9PiB7XG4gICAgICAvLyBUaGUgb2xkIHRleHR1cmUgb2JqZWN0IGlzIGdvbmUsIHNvIHRoZSBuZXh0IGRyYXcgbXVzdCBiaW5kIHRoZSBwcm9ncmFtIGFuZCB0aGVcbiAgICAgIC8vIGRhdGEgdGV4dHVyZSBhZ2FpbiBldmVuIGlmIHRoZSBzYW1lIHNoYWRlciBwcm9ncmFtIGlzIHN0aWxsIGN1cnJlbnQuXG4gICAgICB0aGlzLl9fZHJhd2VyLmludmFsaWRhdGVTaGFkZXJDYWNoZSgpO1xuICAgIH0pO1xuICAgIHRoaXMuX19kcmF3ZXIgPSBuZXcgV2ViR0xTdHJhdGVneU1lc2hEcmF3ZXIoZW5naW5lLCB0aGlzLl9fdXBsb2FkZXIsIHtcbiAgICAgIHNldHVwU2hhZGVyUHJvZ3JhbTogKG1hdGVyaWFsLCBwcmltaXRpdmUpID0+IHNldHVwU2hhZGVyUHJvZ3JhbShtYXRlcmlhbCwgcHJpbWl0aXZlLCB0aGlzKSxcbiAgICAgIGF0dGFjaFZlcnRleERhdGFJbm5lcjogKG1lc2gsIHByaW1pdGl2ZSwgcHJpbWl0aXZlSW5kZXgsIGdsdywgaW5zdGFuY2VJREJ1ZmZlclVpZCkgPT5cbiAgICAgICAgdGhpcy5hdHRhY2hWZXJ0ZXhEYXRhSW5uZXIobWVzaCwgcHJpbWl0aXZlLCBwcmltaXRpdmVJbmRleCwgZ2x3LCBpbnN0YW5jZUlEQnVmZmVyVWlkKSxcbiAgICAgIGRldHRhY2hWZXJ0ZXhEYXRhOiBnbHcgPT4gdGhpcy5kZXR0YWNoVmVydGV4RGF0YShnbHcpLFxuICAgICAgZ2V0TGlnaHRDb21wb25lbnRzOiAoKSA9PiB0aGlzLl9fbGlnaHRDb21wb25lbnRzLFxuICAgIH0pO1xuICAgIHRoaXMuX19iYXRjaFJlbmRlcmVyID0gbmV3IFdlYkdMU3RyYXRlZ3lNZXNoQmF0Y2hSZW5kZXJlcihlbmdpbmUsIHtcbiAgICAgIHJlbmRlcklubmVyOiAocHJpbWl0aXZlVWlkLCBnbHcsIHJlbmRlclBhc3MsIGlzVlJNYWluUGFzcywgZGlzcGxheUNvdW50LCBkZWZlcnJlZCwgcHJpbWl0aXZlKSA9PlxuICAgICAgICB0aGlzLl9fZHJhd2VyLnJlbmRlcklubmVyKHByaW1pdGl2ZVVpZCwgZ2x3LCByZW5kZXJQYXNzLCBpc1ZSTWFpblBhc3MsIGRpc3BsYXlDb3VudCwgZGVmZXJyZWQsIHByaW1pdGl2ZSksXG4gICAgICBzZXR1cFNoYWRlclByb2dyYW06IChtYXRlcmlhbCwgcHJpbWl0aXZlKSA9PiBzZXR1cFNoYWRlclByb2dyYW0obWF0ZXJpYWwsIHByaW1pdGl2ZSwgdGhpcyksXG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB1cCBhIHNoYWRlciBwcm9ncmFtIGZvciB0aGUgc3BlY2lmaWVkIG1hdGVyaWFsIGFuZCBwcmltaXRpdmUuXG4gICAqIFRoaXMgbWV0aG9kIGNyZWF0ZXMgYW5kIGNvbmZpZ3VyZXMgdGhlIGNvbXBsZXRlIHNoYWRlciBwcm9ncmFtIGluY2x1ZGluZ1xuICAgKiB1bmlmb3JtIGxvY2F0aW9ucyBhbmQgZGF0YSB0ZXh0dXJlLXNwZWNpZmljIHNoYWRlciBkZWZpbml0aW9ucy5cbiAgICpcbiAgICogQHBhcmFtIG1hdGVyaWFsIC0gVGhlIG1hdGVyaWFsIHRoYXQgcmVxdWlyZXMgc2hhZGVyIHNldHVwXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIGdlb21ldHJ5IHRoYXQgd2lsbCB1c2UgdGhpcyBzaGFkZXJcbiAgICogQHJldHVybnMgVGhlIHJlc291cmNlIGhhbmRsZSBvZiB0aGUgY3JlYXRlZCBvciByZXRyaWV2ZWQgc2hhZGVyIHByb2dyYW1cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgaGFuZGxlczpcbiAgICogLSBDcmVhdGluZyB0aGUgV2ViR0wgc2hhZGVyIHByb2dyYW0gd2l0aCBkYXRhIHRleHR1cmUgbWV0aG9kIGRlZmluaXRpb25zXG4gICAqIC0gU2V0dGluZyB1cCBiYXNpYyB1bmlmb3JtIGxvY2F0aW9ucyBmb3IgdGhlIG1hdGVyaWFsXG4gICAqIC0gQ29uZmlndXJpbmcgbWF0ZXJpYWwgbm9kZSB1bmlmb3JtIGxvY2F0aW9uc1xuICAgKiAtIFNldHRpbmcgdXAgYWRkaXRpb25hbCB1bmlmb3JtIGxvY2F0aW9ucyBmb3IgcG9pbnQgc3ByaXRlc1xuICAgKiAtIENvbmZpZ3VyaW5nIGRhdGEgdGV4dHVyZS1zcGVjaWZpYyB1bmlmb3JtIGxvY2F0aW9uc1xuICAgKi9cbiAgcHVibGljIHNldHVwU2hhZGVyRm9yTWF0ZXJpYWwobWF0ZXJpYWw6IE1hdGVyaWFsLCBwcmltaXRpdmU6IFByaW1pdGl2ZSk6IENHQVBJUmVzb3VyY2VIYW5kbGUge1xuICAgIGNvbnN0IHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjb25zdCBfZ2x3ID0gd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuY3VycmVudFdlYkdMQ29udGV4dFdyYXBwZXIhO1xuXG4gICAgY29uc3QgW3Byb2dyYW1VaWQsIG5ld09uZV0gPSBfY3JlYXRlV2ViR0xTaGFkZXJQcm9ncmFtKFxuICAgICAgdGhpcy5fX2VuZ2luZSxcbiAgICAgIG1hdGVyaWFsLFxuICAgICAgZ2V0R2xzbENvbXBvbmVudERhdGFBY2Nlc3NvcnModGhpcy5fX2VuZ2luZSwgU2hhZGVyVHlwZS5WZXJ0ZXhTaGFkZXIpLFxuICAgICAgZ2V0R2xzbENvbXBvbmVudERhdGFBY2Nlc3NvcnModGhpcy5fX2VuZ2luZSwgU2hhZGVyVHlwZS5QaXhlbFNoYWRlciksXG4gICAgICBnZXRHbHNsR2xvYmFsUHJvcGVydHlBY2Nlc3NvcixcbiAgICAgIGdldEdsc2xNYXRlcmlhbFByb3BlcnR5QWNjZXNzb3IsXG4gICAgICBXZWJHTE1vcnBoVW5pZm9ybUJ1ZmZlcnMuZ2V0TW9ycGhlZFBvc2l0aW9uR2V0dGVyKHRoaXMuX19lbmdpbmUpLFxuICAgICAgcHJpbWl0aXZlXG4gICAgKTtcbiAgICBtYXRlcmlhbC5fcmVnaXN0ZXJTaGFkZXJQcm9ncmFtKHByaW1pdGl2ZSwgcHJvZ3JhbVVpZCk7XG5cbiAgICBpZiAobmV3T25lKSB7XG4gICAgICBfc2V0dXBNYXRlcmlhbFVuaWZvcm1Mb2NhdGlvbnModGhpcy5fX2VuZ2luZSwgbWF0ZXJpYWwsIHByb2dyYW1VaWQpO1xuXG4gICAgICB0aGlzLl9fZW5naW5lLmdsb2JhbERhdGFSZXBvc2l0b3J5Ll9zZXRVbmlmb3JtTG9jYXRpb25zRm9yV2ViR0wyTW9kZU9ubHkobWF0ZXJpYWwuZ2V0U2hhZGVyUHJvZ3JhbVVpZChwcmltaXRpdmUpKTtcblxuICAgICAgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuc2V0VW5pZm9ybUJsb2NrQmluZGluZ0Zvck1vcnBoT2Zmc2V0c0FuZFdlaWdodHMoXG4gICAgICAgIHByb2dyYW1VaWQsXG4gICAgICAgIHRoaXMuX19tb3JwaFVuaWZvcm1CdWZmZXJzLm1vcnBoT2Zmc2V0c1VuaWZvcm1CdWZmZXJVaWQsXG4gICAgICAgIHRoaXMuX19tb3JwaFVuaWZvcm1CdWZmZXJzLm1vcnBoV2VpZ2h0c1VuaWZvcm1CdWZmZXJVaWRcbiAgICAgICk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHByb2dyYW1VaWQ7XG4gIH1cblxuICAvKipcbiAgICogUmUtZXN0YWJsaXNoZXMgYSBzaGFkZXIgcHJvZ3JhbSBmb3IgYSBtYXRlcmlhbCB1c2luZyB1cGRhdGVkIHNoYWRlciBzb3VyY2VzLlxuICAgKiBUaGlzIG1ldGhvZCBpcyB0eXBpY2FsbHkgY2FsbGVkIGJ5IGRlYnVnZ2luZyB0b29scyBsaWtlIFNwZWN0b3IuanMgd2hlblxuICAgKiBzaGFkZXIgc291cmNlcyBhcmUgbW9kaWZpZWQgYXQgcnVudGltZSBmb3IgaW5zcGVjdGlvbiBvciBkZWJ1Z2dpbmcuXG4gICAqXG4gICAqIEBwYXJhbSBtYXRlcmlhbCAtIFRoZSBtYXRlcmlhbCB3aG9zZSBzaGFkZXIgbmVlZHMgdG8gYmUgcmUtc2V0dXBcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBwcmltaXRpdmUgZ2VvbWV0cnkgYXNzb2NpYXRlZCB3aXRoIHRoZSBzaGFkZXJcbiAgICogQHBhcmFtIHVwZGF0ZWRTaGFkZXJTb3VyY2VzIC0gVGhlIG1vZGlmaWVkIHNoYWRlciBzb3VyY2UgY29kZVxuICAgKiBAcGFyYW0gb25FcnJvciAtIENhbGxiYWNrIGZ1bmN0aW9uIHRvIGhhbmRsZSBjb21waWxhdGlvbiBvciBsaW5raW5nIGVycm9yc1xuICAgKiBAcmV0dXJucyBUaGUgcmVzb3VyY2UgaGFuZGxlIG9mIHRoZSB1cGRhdGVkIHNoYWRlciBwcm9ncmFtLCBvciBJbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCBvbiBmYWlsdXJlXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIHBlcmZvcm1zIHRoZSBzYW1lIHNldHVwIGFzIHNldHVwU2hhZGVyRm9yTWF0ZXJpYWwgYnV0IHVzZXNcbiAgICogZXh0ZXJuYWxseSBwcm92aWRlZCBzaGFkZXIgc291cmNlcyBpbnN0ZWFkIG9mIGdlbmVyYXRpbmcgdGhlbS4gSXQncyBwcmltYXJpbHlcbiAgICogdXNlZCBmb3IgZGVidWdnaW5nIHdvcmtmbG93cyB3aGVyZSBzaGFkZXJzIGFyZSBtb2RpZmllZCBhdCBydW50aW1lLlxuICAgKi9cbiAgcHVibGljIF9yZVNldHVwU2hhZGVyRm9yTWF0ZXJpYWxCeVNwZWN0b3IoXG4gICAgbWF0ZXJpYWw6IE1hdGVyaWFsLFxuICAgIHByaW1pdGl2ZTogUHJpbWl0aXZlLFxuICAgIHVwZGF0ZWRTaGFkZXJTb3VyY2VzOiBTaGFkZXJTb3VyY2VzLFxuICAgIG9uRXJyb3I6IChtZXNzYWdlOiBzdHJpbmcpID0+IHZvaWRcbiAgKTogQ0dBUElSZXNvdXJjZUhhbmRsZSB7XG4gICAgY29uc3QgW3Byb2dyYW1VaWQsIG5ld09uZV0gPSBfY3JlYXRlV2ViR0xTaGFkZXJQcm9ncmFtRnJvbVNvdXJjZXMoXG4gICAgICB0aGlzLl9fZW5naW5lLFxuICAgICAgbWF0ZXJpYWwsXG4gICAgICBwcmltaXRpdmUsXG4gICAgICB1cGRhdGVkU2hhZGVyU291cmNlcyxcbiAgICAgIG9uRXJyb3JcbiAgICApO1xuICAgIG1hdGVyaWFsLl9yZWdpc3RlclNoYWRlclByb2dyYW0ocHJpbWl0aXZlLCBwcm9ncmFtVWlkKTtcbiAgICBpZiAocHJvZ3JhbVVpZCA9PT0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQpIHtcbiAgICAgIHJldHVybiBwcm9ncmFtVWlkO1xuICAgIH1cblxuICAgIGlmIChuZXdPbmUpIHtcbiAgICAgIF9zZXR1cE1hdGVyaWFsVW5pZm9ybUxvY2F0aW9ucyh0aGlzLl9fZW5naW5lLCBtYXRlcmlhbCwgcHJvZ3JhbVVpZCk7XG4gICAgfVxuXG4gICAgdGhpcy5fX2VuZ2luZS5nbG9iYWxEYXRhUmVwb3NpdG9yeS5fc2V0VW5pZm9ybUxvY2F0aW9uc0ZvcldlYkdMMk1vZGVPbmx5KG1hdGVyaWFsLmdldFNoYWRlclByb2dyYW1VaWQocHJpbWl0aXZlKSk7XG5cbiAgICByZXR1cm4gcHJvZ3JhbVVpZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBMb2FkcyBhbmQgcHJlcGFyZXMgYSBtZXNoIGNvbXBvbmVudCBmb3IgcmVuZGVyaW5nIHdpdGggdGhlIGRhdGEgdGV4dHVyZSBzdHJhdGVneS5cbiAgICogVGhpcyBtZXRob2QgdmFsaWRhdGVzIHRoZSBtZXNoLCB1cGRhdGVzIGN1cnJlbnQgY29tcG9uZW50IFNJRHMsIGFuZCBlbnN1cmVzXG4gICAqIHRoZSBtZXNoJ3MgVkJPIGFuZCBWQU8gYXJlIHByb3Blcmx5IHNldCB1cC5cbiAgICpcbiAgICogQHBhcmFtIG1lc2hDb21wb25lbnQgLSBUaGUgbWVzaCBjb21wb25lbnQgdG8gbG9hZCBhbmQgcHJlcGFyZSBmb3IgcmVuZGVyaW5nXG4gICAqIEByZXR1cm5zIHRydWUgaWYgdGhlIG1lc2ggd2FzIHN1Y2Nlc3NmdWxseSBsb2FkZWQsIGZhbHNlIGlmIHRoZXJlIHdhcyBhbiBlcnJvclxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBwZXJmb3JtcyBzZXZlcmFsIGltcG9ydGFudCB0YXNrczpcbiAgICogLSBWYWxpZGF0ZXMgdGhhdCB0aGUgbWVzaCBjb21wb25lbnQgaGFzIGEgdmFsaWQgbWVzaFxuICAgKiAtIFVwZGF0ZXMgdGhlIGN1cnJlbnQgY29tcG9uZW50IFNJRHMgZm9yIGRhdGEgdGV4dHVyZSBhY2Nlc3NcbiAgICogLSBUcmlnZ2VycyBWQk8vVkFPIHNldHVwIGlmIHRoZSBtZXNoIGhhc24ndCBiZWVuIHNldCB1cCB5ZXRcbiAgICogLSBSZWNyZWF0ZXMgdGhlIGRhdGEgdGV4dHVyZSBvbmx5IHdoZW4gdGhlIHNldHVwIGFkZGVkIG1vcnBoIHRhcmdldCBkYXRhXG4gICAqL1xuICAkbG9hZChtZXNoQ29tcG9uZW50OiBNZXNoQ29tcG9uZW50KSB7XG4gICAgY29uc3QgbWVzaCA9IG1lc2hDb21wb25lbnQubWVzaCBhcyBNZXNoO1xuICAgIGlmIChtZXNoID09IG51bGwpIHtcbiAgICAgIE1lc2hDb21wb25lbnQuYWxlcnROb01lc2hTZXQobWVzaENvbXBvbmVudCk7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuXG4gICAgdGhpcy5fX3VwbG9hZGVyLnJlc2V0Q3VycmVudENvbXBvbmVudFNJRHMoKTtcblxuICAgIC8vIHVwZGF0ZSBWQk8gYW5kIFZBT1xuICAgIGlmICghbWVzaC5pc1NldFVwRG9uZSgpKSB7XG4gICAgICBtZXNoLl91cGRhdGVWQk9BbmRWQU8oKTtcbiAgICAgIHRoaXMuX191cGxvYWRlci5yZWNyZWF0ZUlmTW9ycGhEYXRhR3JldygpO1xuICAgIH1cblxuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgY29tbW9uXyRsb2FkKCk6IHZvaWQge1xuICAgIHRoaXMuX19tb3JwaFVuaWZvcm1CdWZmZXJzLmxvYWQoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZWxldGVzIHRoZSBjdXJyZW50IGRhdGEgdGV4dHVyZSBhbmQgZnJlZXMgYXNzb2NpYXRlZCBHUFUgcmVzb3VyY2VzLlxuICAgKiBUaGlzIG1ldGhvZCBzaG91bGQgYmUgY2FsbGVkIHdoZW4gdGhlIGRhdGEgdGV4dHVyZSBuZWVkcyB0byBiZSByZWNyZWF0ZWRcbiAgICogb3Igd2hlbiBjbGVhbmluZyB1cCByZXNvdXJjZXMuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIEFmdGVyIGNhbGxpbmcgdGhpcyBtZXRob2QsIHRoZSBkYXRhIHRleHR1cmUgVUlEIGlzIHJlc2V0IHRvIGFuIGludmFsaWQgc3RhdGUsXG4gICAqIGFuZCBhIG5ldyBkYXRhIHRleHR1cmUgd2lsbCBiZSBjcmVhdGVkIG9uIHRoZSBuZXh0IHJlbmRlcmluZyBjeWNsZS5cbiAgICovXG4gIGRlbGV0ZURhdGFUZXh0dXJlKCk6IHZvaWQge1xuICAgIHRoaXMuX191cGxvYWRlci5kZWxldGVEYXRhVGV4dHVyZSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFByZXBhcmVzIHRoZSByZW5kZXJpbmcgcGlwZWxpbmUgYmVmb3JlIGFjdHVhbCByZW5kZXJpbmcgYmVnaW5zLlxuICAgKiBUaGlzIG1ldGhvZCB1cGRhdGVzIEdQVSBzdG9yYWdlIChkYXRhIHRleHR1cmUgYW5kIFVCTykgYmFzZWQgb24gY29tcG9uZW50XG4gICAqIHVwZGF0ZSBzdGF0ZXMgYW5kIG1hbmFnZXMgbGlnaHQgY29tcG9uZW50cyBmb3IgdGhlIGN1cnJlbnQgZnJhbWUuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIHBlcmZvcm1zIGNvbmRpdGlvbmFsIHVwZGF0ZXMgYmFzZWQgb24gd2hhdCBoYXMgY2hhbmdlZDpcbiAgICogLSBGdWxsIHVwZGF0ZTogV2hlbiBhbmltYXRpb24sIHRyYW5zZm9ybXMsIHNjZW5lIGdyYXBoLCBvciBtYXRlcmlhbHMgY2hhbmdlXG4gICAqIC0gQ2FtZXJhLW9ubHkgdXBkYXRlOiBXaGVuIG9ubHkgY2FtZXJhIG9yIGNhbWVyYSBjb250cm9sbGVyIGRhdGEgY2hhbmdlc1xuICAgKiAtIEFsc28gcmV0cmlldmVzIGN1cnJlbnQgbGlnaHQgY29tcG9uZW50cyBmb3IgdGhlIHJlbmRlcmluZyBwYXNzXG4gICAqXG4gICAqIFRoZSBtZXRob2QgdHJhY2tzIHVwZGF0ZSBjb3VudHMgdG8gYXZvaWQgdW5uZWNlc3NhcnkgR1BVIHVwbG9hZHMgYW5kXG4gICAqIHByb3ZpZGVzIG9wdGltYWwgcGVyZm9ybWFuY2UgYnkgdXBkYXRpbmcgb25seSB3aGF0IGhhcyBjaGFuZ2VkLlxuICAgKi9cbiAgcHJlcmVuZGVyKCk6IHZvaWQge1xuICAgIC8vIFRoZSBpbnN0YW5jZSBTSUQgLyByZW1hcCByZWdpb25zIGFyZSBhcHBlbmRlZCB0byB0aGUgZGF0YSB0ZXh0dXJlLiBSZWNyZWF0ZSBpdFxuICAgIC8vIHdoZW4gdGhlIG51bWJlciBvZiBzdGFibGUgaW5zdGFuY2Ugc2xvdHMgb3V0Z3Jvd3MgdGhlIGN1cnJlbnRseSByZXNlcnZlZCByb3dzLlxuICAgIHRoaXMuX191cGxvYWRlci5yZWNyZWF0ZUlmSW5zdGFuY2VTaWRDYXBhY2l0eUV4Y2VlZGVkKCk7XG5cbiAgICAvLyBSZS11cGxvYWQgdGhlIEdQVSBpbnN0YW5jZSBkYXRhIHdoZW4gYW55IG9mIGl0cyBzb3VyY2VzIGNoYW5nZWQuIFRoZSBsaWdodCBjbHVzdGVyIHN5c3RlbSBpcyBvbmUgb2YgdGhlbTpcbiAgICAvLyBpdCB3cml0ZXMgdGhlIGFsbC1saWdodCBsaXN0IGFuZCB0aGUgY2x1c3RlciB0YWJsZXMgaW50byB0aGUgc2FtZSBkYXRhLCBzbyBpdHMgYGRhdGFWZXJzaW9uYCBoYXMgdG8gYmVcbiAgICAvLyBjb21wYXJlZCBsaWtlIHRoZSBjb21wb25lbnQgdXBkYXRlIGNvdW50cy4gKFRoZSBjbHVzdGVyIHRhYmxlcyB0aGVtc2VsdmVzIGFyZSB1cGxvYWRlZCBhcyBkaXJ0eSByYW5nZXMgYnlcbiAgICAvLyBXZWJHTERhdGFUZXh0dXJlLnVwZGF0ZS4pXG4gICAgaWYgKFxuICAgICAgQW5pbWF0aW9uQ29tcG9uZW50LmdldElzQW5pbWF0aW5nKHRoaXMuX19lbmdpbmUpIHx8XG4gICAgICBUcmFuc2Zvcm1Db21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSkgIT09IHRoaXMuX19sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50IHx8XG4gICAgICBTY2VuZUdyYXBoQ29tcG9uZW50LmdldFVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpICE9PSB0aGlzLl9fbGFzdFNjZW5lR3JhcGhDb21wb25lbnRzVXBkYXRlQ291bnQgfHxcbiAgICAgIENhbWVyYUNvbXBvbmVudC5nZXRDdXJyZW50Q2FtZXJhVXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSkgIT09IHRoaXMuX19sYXN0Q2FtZXJhQ29tcG9uZW50c1VwZGF0ZUNvdW50IHx8XG4gICAgICBfZ2V0Q2FtZXJhQ29udHJvbGxlclVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpICE9PSB0aGlzLl9fbGFzdENhbWVyYUNvbnRyb2xsZXJDb21wb25lbnRzVXBkYXRlQ291bnQgfHxcbiAgICAgIHRoaXMuX19lbmdpbmUubWF0ZXJpYWxSZXBvc2l0b3J5LnN0YXRlVmVyc2lvbiAhPT0gdGhpcy5fX2xhc3RNYXRlcmlhbHNVcGRhdGVDb3VudCB8fFxuICAgICAgdGhpcy5fX2VuZ2luZS5saWdodENsdXN0ZXJTeXN0ZW0uZGF0YVZlcnNpb24gIT09IHRoaXMuX19sYXN0TGlnaHRDbHVzdGVyRGF0YVZlcnNpb24gfHxcbiAgICAgIExpZ2h0Q29tcG9uZW50LmdldFVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpICE9PSB0aGlzLl9fbGFzdExpZ2h0Q29tcG9uZW50c1VwZGF0ZUNvdW50IHx8XG4gICAgICB0aGlzLl9fZW5naW5lLl9ncHVJbnN0YW5jZURhdGFWZXJzaW9uICE9PSB0aGlzLl9fbGFzdEdwdUluc3RhbmNlRGF0YVZlcnNpb24gfHxcbiAgICAgIHRoaXMuX191cGxvYWRlci5pc0RhdGFUZXh0dXJlSW52YWxpZCgpXG4gICAgKSB7XG4gICAgICAvLyBTZXR1cCBHUFUgU3RvcmFnZSAoRGF0YSBUZXh0dXJlICYgVUJPKVxuICAgICAgdGhpcy5fX3VwbG9hZGVyLnVwZGF0ZURhdGFUZXh0dXJlKCk7XG4gICAgICB0aGlzLl9fdXBsb2FkZXIuY3JlYXRlQW5kVXBkYXRlVUJPKCk7XG4gICAgICB0aGlzLl9fbGFzdFRyYW5zZm9ybUNvbXBvbmVudHNVcGRhdGVDb3VudCA9IFRyYW5zZm9ybUNvbXBvbmVudC5nZXRVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKTtcbiAgICAgIHRoaXMuX19sYXN0U2NlbmVHcmFwaENvbXBvbmVudHNVcGRhdGVDb3VudCA9IFNjZW5lR3JhcGhDb21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSk7XG4gICAgICB0aGlzLl9fbGFzdENhbWVyYUNvbXBvbmVudHNVcGRhdGVDb3VudCA9IENhbWVyYUNvbXBvbmVudC5nZXRDdXJyZW50Q2FtZXJhVXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSk7XG4gICAgICB0aGlzLl9fbGFzdENhbWVyYUNvbnRyb2xsZXJDb21wb25lbnRzVXBkYXRlQ291bnQgPSBfZ2V0Q2FtZXJhQ29udHJvbGxlclVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpO1xuICAgICAgdGhpcy5fX2xhc3RNYXRlcmlhbHNVcGRhdGVDb3VudCA9IHRoaXMuX19lbmdpbmUubWF0ZXJpYWxSZXBvc2l0b3J5LnN0YXRlVmVyc2lvbjtcbiAgICAgIHRoaXMuX19sYXN0TGlnaHRDbHVzdGVyRGF0YVZlcnNpb24gPSB0aGlzLl9fZW5naW5lLmxpZ2h0Q2x1c3RlclN5c3RlbS5kYXRhVmVyc2lvbjtcbiAgICAgIHRoaXMuX19sYXN0TGlnaHRDb21wb25lbnRzVXBkYXRlQ291bnQgPSBMaWdodENvbXBvbmVudC5nZXRVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKTtcbiAgICAgIHRoaXMuX19sYXN0R3B1SW5zdGFuY2VEYXRhVmVyc2lvbiA9IHRoaXMuX19lbmdpbmUuX2dwdUluc3RhbmNlRGF0YVZlcnNpb247XG4gICAgfVxuXG4gICAgdGhpcy5fX21vcnBoVW5pZm9ybUJ1ZmZlcnMucHJlcmVuZGVyKCk7XG5cbiAgICB0aGlzLl9fbGlnaHRDb21wb25lbnRzID0gdGhpcy5fX2VuZ2luZS5jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudHNXaXRoVHlwZShMaWdodENvbXBvbmVudCkgYXNcbiAgICAgIHwgTGlnaHRDb21wb25lbnRbXVxuICAgICAgfCB1bmRlZmluZWQ7XG4gIH1cblxuICAvKipcbiAgICogQXR0YWNoZXMgR1BVIGRhdGEgZm9yIGEgcHJpbWl0aXZlIChwbGFjZWhvbGRlciBpbXBsZW1lbnRhdGlvbikuXG4gICAqIFRoaXMgbWV0aG9kIGlzIHBhcnQgb2YgdGhlIENHQVBJU3RyYXRlZ3kgaW50ZXJmYWNlIGJ1dCBpcyBub3QgdXNlZFxuICAgKiBpbiB0aGUgZGF0YSB0ZXh0dXJlIHN0cmF0ZWd5IHNpbmNlIGRhdGEgaXMgaGFuZGxlZCB0aHJvdWdoIHRleHR1cmVzLlxuICAgKlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlIC0gVGhlIHByaW1pdGl2ZSB0byBhdHRhY2ggR1BVIGRhdGEgZm9yXG4gICAqL1xuICBhdHRhY2hHUFVEYXRhKF9wcmltaXRpdmU6IFByaW1pdGl2ZSk6IHZvaWQge31cblxuICAvKipcbiAgICogSW50ZXJuYWwgR1BVIGRhdGEgYXR0YWNobWVudCAocGxhY2Vob2xkZXIgaW1wbGVtZW50YXRpb24pLlxuICAgKiBUaGlzIG1ldGhvZCBpcyBwYXJ0IG9mIHRoZSBpbnRlcmZhY2UgYnV0IG5vdCBhY3RpdmVseSB1c2VkIGluIGRhdGEgdGV4dHVyZSBzdHJhdGVneS5cbiAgICpcbiAgICogQHBhcmFtIGdsIC0gVGhlIFdlYkdMIHJlbmRlcmluZyBjb250ZXh0XG4gICAqIEBwYXJhbSBzaGFkZXJQcm9ncmFtIC0gVGhlIHNoYWRlciBwcm9ncmFtIHRvIGF0dGFjaCBkYXRhIHRvXG4gICAqL1xuICBhdHRhY2hHUFVEYXRhSW5uZXIoX2dsOiBXZWJHTFJlbmRlcmluZ0NvbnRleHQsIF9zaGFkZXJQcm9ncmFtOiBXZWJHTFByb2dyYW0pIHt9XG5cbiAgLyoqXG4gICAqIEF0dGFjaGVzIHZlcnRleCBkYXRhIGZvciBhIHByaW1pdGl2ZSAocGxhY2Vob2xkZXIgaW1wbGVtZW50YXRpb24pLlxuICAgKiBUaGlzIG1ldGhvZCBpcyBwYXJ0IG9mIHRoZSBpbnRlcmZhY2UgYnV0IGRlbGVnYXRlcyB0byBhdHRhY2hWZXJ0ZXhEYXRhSW5uZXIuXG4gICAqXG4gICAqIEBwYXJhbSBpIC0gSW5kZXggcGFyYW1ldGVyICh1bnVzZWQgaW4gdGhpcyBpbXBsZW1lbnRhdGlvbilcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBwcmltaXRpdmUgdG8gYXR0YWNoIHZlcnRleCBkYXRhIGZvclxuICAgKiBAcGFyYW0gZ2x3IC0gVGhlIFdlYkdMIGNvbnRleHQgd3JhcHBlclxuICAgKiBAcGFyYW0gaW5zdGFuY2VJREJ1ZmZlclVpZCAtIFRoZSBpbnN0YW5jZSBJRCBidWZmZXIgcmVzb3VyY2UgaGFuZGxlXG4gICAqL1xuICBhdHRhY2hWZXJ0ZXhEYXRhKFxuICAgIF9pOiBudW1iZXIsXG4gICAgX3ByaW1pdGl2ZTogUHJpbWl0aXZlLFxuICAgIF9nbHc6IFdlYkdMQ29udGV4dFdyYXBwZXIsXG4gICAgX2luc3RhbmNlSURCdWZmZXJVaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGVcbiAgKTogdm9pZCB7fVxuXG4gIC8qKlxuICAgKiBJbnRlcm5hbCBpbXBsZW1lbnRhdGlvbiBmb3IgYXR0YWNoaW5nIHZlcnRleCBkYXRhIHRvIHRoZSByZW5kZXJpbmcgcGlwZWxpbmUuXG4gICAqIFRoaXMgbWV0aG9kIGJpbmRzIHRoZSBhcHByb3ByaWF0ZSBWZXJ0ZXggQXJyYXkgT2JqZWN0IChWQU8pIG9yIHNldHMgdXBcbiAgICogdmVydGV4IGF0dHJpYnV0ZSBwb2ludGVycyBhbmQgZWxlbWVudCBidWZmZXIgYmluZGluZ3MuXG4gICAqXG4gICAqIEBwYXJhbSBtZXNoIC0gVGhlIG1lc2ggY29udGFpbmluZyB0aGUgdmVydGV4IGRhdGFcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBzcGVjaWZpYyBwcmltaXRpdmUgd2l0aGluIHRoZSBtZXNoXG4gICAqIEBwYXJhbSBwcmltaXRpdmVJbmRleCAtIEluZGV4IG9mIHRoZSBwcmltaXRpdmUgd2l0aGluIHRoZSBtZXNoXG4gICAqIEBwYXJhbSBnbHcgLSBUaGUgV2ViR0wgY29udGV4dCB3cmFwcGVyIGZvciBXZWJHTCBvcGVyYXRpb25zXG4gICAqIEBwYXJhbSBpbnN0YW5jZUlEQnVmZmVyVWlkIC0gUmVzb3VyY2UgaGFuZGxlIGZvciBpbnN0YW5jZSBJRCBidWZmZXJcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgaGFuZGxlcyB0d28gc2NlbmFyaW9zOlxuICAgKiAtIElmIGEgVkFPIGV4aXN0cywgaXQgc2ltcGx5IGJpbmRzIHRoZSBWQU8gKG1vc3QgZWZmaWNpZW50KVxuICAgKiAtIElmIG5vIFZBTyBleGlzdHMsIGl0IG1hbnVhbGx5IHNldHMgdXAgdmVydGV4IGF0dHJpYnV0ZXMgYW5kIGluZGV4IGJ1ZmZlclxuICAgKi9cbiAgYXR0YWNoVmVydGV4RGF0YUlubmVyKFxuICAgIG1lc2g6IE1lc2gsXG4gICAgcHJpbWl0aXZlOiBQcmltaXRpdmUsXG4gICAgcHJpbWl0aXZlSW5kZXg6IEluZGV4LFxuICAgIGdsdzogV2ViR0xDb250ZXh0V3JhcHBlcixcbiAgICBfaW5zdGFuY2VJREJ1ZmZlclVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZVxuICApOiB2b2lkIHtcbiAgICAvLyBiaW5kXG4gICAgY29uc3QgdmFvID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5nZXRXZWJHTFJlc291cmNlKFxuICAgICAgbWVzaC5fd2ViZ2xSZXNvdXJjZXMuZ2V0VmFvVWlkKHByaW1pdGl2ZUluZGV4KVxuICAgICkgYXMgV2ViR0xWZXJ0ZXhBcnJheU9iamVjdE9FUztcbiAgICBpZiAodmFvICE9IG51bGwpIHtcbiAgICAgIGdsdy5iaW5kVmVydGV4QXJyYXkodmFvKTtcbiAgICB9IGVsc2Uge1xuICAgICAgLy8gVGhlIHByZXZpb3VzIGRyYXcgbWF5IGhhdmUgbGVmdCBpdHMgVkFPIGJvdW5kLiBVbmJpbmQgaXQgc28gdGhhdCB0aGUgYXR0cmlidXRlIHNldHVwIGJlbG93XG4gICAgICAvLyBnb2VzIHRvIHRoZSBkZWZhdWx0IHZlcnRleCBhcnJheSBpbnN0ZWFkIG9mIG92ZXJ3cml0aW5nIHRoYXQgVkFPLlxuICAgICAgZ2x3LmJpbmRWZXJ0ZXhBcnJheShudWxsKTtcbiAgICAgIGNvbnN0IHZlcnRleEhhbmRsZXMgPSBwcmltaXRpdmUudmVydGV4SGFuZGxlcyE7XG4gICAgICB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LnNldFZlcnRleERhdGFUb1BpcGVsaW5lKHZlcnRleEhhbmRsZXMsIHByaW1pdGl2ZSwgbWVzaC5fdmFyaWF0aW9uVkJPVWlkKTtcbiAgICAgIGNvbnN0IGlibyA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0V2ViR0xSZXNvdXJjZSh2ZXJ0ZXhIYW5kbGVzLmlib0hhbmRsZSEpIGFzIFdlYkdMQnVmZmVyO1xuICAgICAgY29uc3QgZ2wgPSBnbHcuZ2V0UmF3Q29udGV4dCgpO1xuICAgICAgZ2wuYmluZEJ1ZmZlcihnbC5FTEVNRU5UX0FSUkFZX0JVRkZFUiwgaWJvKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogRGV0YWNoZXMgdmVydGV4IGRhdGEgYWZ0ZXIgcmVuZGVyaW5nIHRvIGtlZXAgVkFPIHN0YXRlIGlzb2xhdGVkIGZyb20gZXh0ZXJuYWwgcmVuZGVyZXJzLlxuICAgKlxuICAgKiBAcGFyYW0gZ2x3IC0gVGhlIFdlYkdMIGNvbnRleHQgd3JhcHBlciBmb3IgV2ViR0wgb3BlcmF0aW9uc1xuICAgKi9cbiAgZGV0dGFjaFZlcnRleERhdGEoZ2x3OiBXZWJHTENvbnRleHRXcmFwcGVyKTogdm9pZCB7XG4gICAgY29uc3QgZ2wgPSBnbHcuZ2V0UmF3Q29udGV4dCgpO1xuICAgIGdsdy5iaW5kVmVydGV4QXJyYXkobnVsbCk7XG4gICAgZ2wuYmluZEJ1ZmZlcihnbC5FTEVNRU5UX0FSUkFZX0JVRkZFUiwgbnVsbCk7XG4gICAgZ2wuYmluZEJ1ZmZlcihnbC5BUlJBWV9CVUZGRVIsIG51bGwpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHNpbmdsZXRvbiBpbnN0YW5jZSBvZiBXZWJHTFN0cmF0ZWd5V2ViR0wyLlxuICAgKiBDcmVhdGVzIHRoZSBpbnN0YW5jZSBpZiBpdCBkb2Vzbid0IGV4aXN0IGFuZCBpbml0aWFsaXplcyB0aGUgV2ViWFIgc3lzdGVtIHJlZmVyZW5jZS5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIHNpbmdsZXRvbiBpbnN0YW5jZSBvZiBXZWJHTFN0cmF0ZWd5V2ViR0wyXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIGVuc3VyZXMgb25seSBvbmUgaW5zdGFuY2Ugb2YgdGhlIHN0cmF0ZWd5IGV4aXN0cyB0aHJvdWdob3V0IHRoZSBhcHBsaWNhdGlvblxuICAgKiBhbmQgcHJvcGVybHkgaW5pdGlhbGl6ZXMgdGhlIFdlYlhSIHN5c3RlbSBmb3IgVlIvQVIgcmVuZGVyaW5nIGNhcGFiaWxpdGllcy5cbiAgICovXG4gIHN0YXRpYyBpbml0KGVuZ2luZTogRW5naW5lKSB7XG4gICAgcmV0dXJuIG5ldyBXZWJHTFN0cmF0ZWd5V2ViR0wyKGVuZ2luZSk7XG4gIH1cblxuICAvKipcbiAgICogTWFpbiByZW5kZXJpbmcgbWV0aG9kIHRoYXQgcHJvY2Vzc2VzIGFsbCBwcmltaXRpdmVzIGluIGEgcmVuZGVyIHBhc3MuXG4gICAqIFRoaXMgbWV0aG9kIGhhbmRsZXMgZGlmZmVyZW50IHByaW1pdGl2ZSB0eXBlcyAob3BhcXVlLCB0cmFuc2x1Y2VudCwgYmxlbmQpXG4gICAqIGFuZCBtYW5hZ2VzIFZSL25vbi1WUiByZW5kZXJpbmcgbW9kZXMuXG4gICAqXG4gICAqIEBwYXJhbSBwcmltaXRpdmVVaWRzIC0gQXJyYXkgb2YgcHJpbWl0aXZlIFVJRHMgdG8gcmVuZGVyXG4gICAqIEBwYXJhbSByZW5kZXJQYXNzIC0gVGhlIHJlbmRlciBwYXNzIGNvbmZpZ3VyYXRpb25cbiAgICogQHBhcmFtIHJlbmRlclBhc3NUaWNrQ291bnQgLSBDdXJyZW50IHRpY2sgY291bnQgZm9yIHRoZSByZW5kZXIgcGFzc1xuICAgKiBAcGFyYW0gZGlzcGxheUlkeCAtIFRoZSBpbmRleCBvZiB0aGUgZGlzcGxheSB0byByZW5kZXIgdG9cbiAgICogQHJldHVybnMgdHJ1ZSBpZiBhbnkgcHJpbWl0aXZlcyB3ZXJlIHN1Y2Nlc3NmdWxseSByZW5kZXJlZCwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIHByb2Nlc3NlcyBwcmltaXRpdmVzIGluIHRoZSBmb2xsb3dpbmcgb3JkZXI6XG4gICAqIDEuIE9wYXF1ZSBwcmltaXRpdmVzIChiYWNrLXRvLWZyb250IGZvciBkZXB0aCBvcHRpbWl6YXRpb24pXG4gICAqIDIuIFRyYW5zbHVjZW50IHByaW1pdGl2ZXMgKGZyb250LXRvLWJhY2sgZm9yIHByb3BlciBibGVuZGluZylcbiAgICogMy4gQmxlbmQgcHJpbWl0aXZlcyB3aXRoIFotd3JpdGUgZW5hYmxlZFxuICAgKiA0LiBCbGVuZCBwcmltaXRpdmVzIHdpdGhvdXQgWi13cml0ZVxuICAgKlxuICAgKiBUaGUgbWV0aG9kIGFsc28gaGFuZGxlcyBidWZmZXItbGVzcyByZW5kZXJpbmcgbW9kZSBmb3Igc3BlY2lhbCBjYXNlc1xuICAgKiBhbmQgbWFuYWdlcyBkZXB0aCBtYXNrIHNldHRpbmdzIGZvciBkaWZmZXJlbnQgcHJpbWl0aXZlIHR5cGVzLlxuICAgKi9cbiAgY29tbW9uXyRyZW5kZXIoXG4gICAgcHJpbWl0aXZlVWlkczogUHJpbWl0aXZlVUlEW10sXG4gICAgcmVuZGVyUGFzczogUmVuZGVyUGFzcyxcbiAgICByZW5kZXJQYXNzVGlja0NvdW50OiBDb3VudCxcbiAgICBfZGlzcGxheUlkeDogSW5kZXhcbiAgKSB7XG4gICAgaWYgKHR5cGVvZiBzcGVjdG9yICE9PSAndW5kZWZpbmVkJykge1xuICAgICAgc3BlY3Rvci5zZXRNYXJrZXIoJ3wgIHwgIFdlYkdMMjpjb21tb25fJHJlbmRlciMnKTtcbiAgICB9XG4gICAgY29uc3QgZ2x3ID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlciE7XG4gICAgY29uc3QgZ2wgPSBnbHcuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG5cbiAgICBjb25zdCBpc1ZSTWFpblBhc3MgPSBXZWJHTFN0cmF0ZWd5Q29tbW9uTWV0aG9kLmlzVnJNYWluUGFzcyh0aGlzLl9fZW5naW5lLCByZW5kZXJQYXNzKTtcbiAgICBjb25zdCBkaXNwbGF5Q291bnQgPSBXZWJHTFN0cmF0ZWd5Q29tbW9uTWV0aG9kLmdldERpc3BsYXlDb3VudChpc1ZSTWFpblBhc3MsIHRoaXMuX19lbmdpbmUuX3dlYlhSU3lzdGVtSWZFbmFibGVkKTtcbiAgICAvLyBUaGUgc29ydCBwdWJsaXNoZXMgdGhlIHByaW1pdGl2ZXMgaW4gdGhlIHNhbWUgb3JkZXIgYXMgdGhlaXIgdWlkcywgc28gdGhlIGhvdCBsb29wcyBjYW5cbiAgICAvLyBza2lwIGEgcmVwb3NpdG9yeSBsb29rdXAgcGVyIHByaW1pdGl2ZS4gVGhlIGNoZWNrIGtlZXBzIHRoaXMgdmFsaWQgZm9yIGNhbGxlcnMgdGhhdCBwYXNzXG4gICAgLy8gYW5vdGhlciBhcnJheSAoZS5nLiBhIGNsb25lZCByZW5kZXIgcGFzcykuXG4gICAgY29uc3QgcHJpbWl0aXZlcyA9IHJlbmRlclBhc3MuX2xhc3RQcmltaXRpdmVVaWRzID09PSBwcmltaXRpdmVVaWRzID8gcmVuZGVyUGFzcy5fbGFzdFByaW1pdGl2ZXMgOiBudWxsO1xuXG4gICAgaWYgKHJlbmRlclBhc3MuaXNCdWZmZXJMZXNzUmVuZGVyaW5nTW9kZSgpKSB7XG4gICAgICAvLyBSZXBvcnRlZCBhcyByZW5kZXJlZCBldmVuIHdoZW4gdGhlIG1hdGVyaWFsIGNhbm5vdCBiZSBkcmF3biwgc28gdGhhdCB0aGUgcGFzcyBzdGF5cyBhcm1lZCBmb3IgYSBtYXRlcmlhbCBzZXRcbiAgICAgIC8vIGxhdGVyIHdpdGggc2V0TWF0ZXJpYWwuXG4gICAgICB0aGlzLl9fZHJhd2VyLnJlbmRlcldpdGhvdXRCdWZmZXJzKGdsLCByZW5kZXJQYXNzLCBpc1ZSTWFpblBhc3MpO1xuICAgICAgV2ViR0xTdHJhdGVneUNvbW1vbk1ldGhvZC5yZXNldERlcHRoU3RhdGUodGhpcy5fX2VuZ2luZSwgZ2wpO1xuICAgICAgV2ViR0xTdHJhdGVneUNvbW1vbk1ldGhvZC5yZXNldFN0ZW5jaWxTdGF0ZSh0aGlzLl9fZW5naW5lLCBnbCk7XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG5cbiAgICB0aGlzLl9fdXBsb2FkZXIudXBsb2FkSW5zdGFuY2VUYWJsZXMocHJpbWl0aXZlVWlkcywgcmVuZGVyUGFzcywgcHJpbWl0aXZlcyk7XG5cbiAgICBsZXQgcmVuZGVyZWRTb21ldGhpbmcgPSBmYWxzZTtcbiAgICAvLyBUaGUgZHJhd3MgY29tYmluZSB0aGUgZGVwdGggd3JpdGVzIGFsbG93ZWQgaGVyZSB3aXRoIHRoZWlyIG1hdGVyaWFsJ3MgKFdlYkdMU3RyYXRlZ3lDb21tb25NZXRob2Quc2V0RGVwdGhTdGF0ZSkuXG4gICAgLy8gVGhlIHBhc3MncyBkZXB0aCB3cml0ZSBtYXNrIGhvbGRzIGZvciBldmVyeSBxdWV1ZSwgYWxzbyB3aGVuIHRoZSBvcGFxdWUgcXVldWUgaXMgbm90IGRyYXduLlxuICAgIFdlYkdMU3RyYXRlZ3lDb21tb25NZXRob2Quc2V0RGVwdGhXcml0ZUFsbG93ZWQodGhpcy5fX2VuZ2luZSwgcmVuZGVyUGFzcy5kZXB0aFdyaXRlTWFzayk7XG4gICAgLy8gVGhlIGRyYXdzIHRlc3QgdGhlaXIgbWF0ZXJpYWwncyBzdGVuY2lsIHN0YXRlIGFnYWluc3QgdGhlIHBhc3MncyByZWZlcmVuY2UuXG4gICAgV2ViR0xTdHJhdGVneUNvbW1vbk1ldGhvZC5zZXRTdGVuY2lsUmVmZXJlbmNlKHRoaXMuX19lbmdpbmUsIHJlbmRlclBhc3Muc3RlbmNpbFJlZmVyZW5jZSk7XG5cbiAgICAvLyBGb3Igb3BhcXVlIHByaW1pdGl2ZXNcbiAgICBpZiAocmVuZGVyUGFzcy5fdG9SZW5kZXJPcGFxdWVQcmltaXRpdmVzKSB7XG4gICAgICAvLyBEcmF3aW5nIGZyb20gdGhlIG5lYXJlc3Qgb2JqZWN0XG4gICAgICByZW5kZXJlZFNvbWV0aGluZyA9XG4gICAgICAgIHRoaXMuX19iYXRjaFJlbmRlcmVyLnJlbmRlckJ1Y2tldChcbiAgICAgICAgICBwcmltaXRpdmVVaWRzLFxuICAgICAgICAgIHByaW1pdGl2ZXMsXG4gICAgICAgICAgcmVuZGVyUGFzcy5fbGFzdE9wYXF1ZUluZGV4LFxuICAgICAgICAgIDAsXG4gICAgICAgICAgLTEsXG4gICAgICAgICAgZ2x3LFxuICAgICAgICAgIHJlbmRlclBhc3MsXG4gICAgICAgICAgaXNWUk1haW5QYXNzLFxuICAgICAgICAgIGRpc3BsYXlDb3VudFxuICAgICAgICApIHx8IHJlbmRlcmVkU29tZXRoaW5nO1xuICAgIH1cblxuICAgIGlmIChyZW5kZXJQYXNzLl90b1JlbmRlclRyYW5zbHVjZW50UHJpbWl0aXZlcykge1xuICAgICAgLy8gRHJhdyBUcmFuc2x1Y2VudCBwcmltaXRpdmVzXG4gICAgICByZW5kZXJlZFNvbWV0aGluZyA9XG4gICAgICAgIHRoaXMuX19iYXRjaFJlbmRlcmVyLnJlbmRlckJ1Y2tldChcbiAgICAgICAgICBwcmltaXRpdmVVaWRzLFxuICAgICAgICAgIHByaW1pdGl2ZXMsXG4gICAgICAgICAgcmVuZGVyUGFzcy5fbGFzdE9wYXF1ZUluZGV4ICsgMSxcbiAgICAgICAgICByZW5kZXJQYXNzLl9sYXN0VHJhbnNsdWNlbnRJbmRleCxcbiAgICAgICAgICAxLFxuICAgICAgICAgIGdsdyxcbiAgICAgICAgICByZW5kZXJQYXNzLFxuICAgICAgICAgIGlzVlJNYWluUGFzcyxcbiAgICAgICAgICBkaXNwbGF5Q291bnRcbiAgICAgICAgKSB8fCByZW5kZXJlZFNvbWV0aGluZztcbiAgICB9XG5cbiAgICBpZiAocmVuZGVyUGFzcy5fdG9SZW5kZXJCbGVuZFdpdGhaV3JpdGVQcmltaXRpdmVzKSB7XG4gICAgICAvLyBEcmF3IEJsZW5kIHByaW1pdGl2ZXMgd2l0aCBaV3JpdGVcbiAgICAgIHJlbmRlcmVkU29tZXRoaW5nID1cbiAgICAgICAgdGhpcy5fX2JhdGNoUmVuZGVyZXIucmVuZGVyQnVja2V0KFxuICAgICAgICAgIHByaW1pdGl2ZVVpZHMsXG4gICAgICAgICAgcHJpbWl0aXZlcyxcbiAgICAgICAgICByZW5kZXJQYXNzLl9sYXN0VHJhbnNsdWNlbnRJbmRleCArIDEsXG4gICAgICAgICAgcmVuZGVyUGFzcy5fbGFzdEJsZW5kV2l0aFpXcml0ZUluZGV4LFxuICAgICAgICAgIDEsXG4gICAgICAgICAgZ2x3LFxuICAgICAgICAgIHJlbmRlclBhc3MsXG4gICAgICAgICAgaXNWUk1haW5QYXNzLFxuICAgICAgICAgIGRpc3BsYXlDb3VudFxuICAgICAgICApIHx8IHJlbmRlcmVkU29tZXRoaW5nO1xuICAgIH1cblxuICAgIGlmIChyZW5kZXJQYXNzLl90b1JlbmRlckJsZW5kV2l0aG91dFpXcml0ZVByaW1pdGl2ZXMpIHtcbiAgICAgIC8vIGRpc2FibGUgZGVwdGggd3JpdGUgZm9yIGJsZW5kIHByaW1pdGl2ZXNcbiAgICAgIFdlYkdMU3RyYXRlZ3lDb21tb25NZXRob2Quc2V0RGVwdGhXcml0ZUFsbG93ZWQodGhpcy5fX2VuZ2luZSwgZmFsc2UpO1xuXG4gICAgICAvLyBEcmF3IEJsZW5kIHByaW1pdGl2ZXMgd2l0aG91dCBaV3JpdGVcbiAgICAgIHJlbmRlcmVkU29tZXRoaW5nID1cbiAgICAgICAgdGhpcy5fX2JhdGNoUmVuZGVyZXIucmVuZGVyQnVja2V0KFxuICAgICAgICAgIHByaW1pdGl2ZVVpZHMsXG4gICAgICAgICAgcHJpbWl0aXZlcyxcbiAgICAgICAgICByZW5kZXJQYXNzLl9sYXN0QmxlbmRXaXRoWldyaXRlSW5kZXggKyAxLFxuICAgICAgICAgIHJlbmRlclBhc3MuX2xhc3RCbGVuZFdpdGhvdXRaV3JpdGVJbmRleCxcbiAgICAgICAgICAxLFxuICAgICAgICAgIGdsdyxcbiAgICAgICAgICByZW5kZXJQYXNzLFxuICAgICAgICAgIGlzVlJNYWluUGFzcyxcbiAgICAgICAgICBkaXNwbGF5Q291bnRcbiAgICAgICAgKSB8fCByZW5kZXJlZFNvbWV0aGluZztcbiAgICB9XG5cbiAgICBXZWJHTFN0cmF0ZWd5Q29tbW9uTWV0aG9kLnJlc2V0RGVwdGhTdGF0ZSh0aGlzLl9fZW5naW5lLCBnbCk7XG4gICAgV2ViR0xTdHJhdGVneUNvbW1vbk1ldGhvZC5yZXNldFN0ZW5jaWxTdGF0ZSh0aGlzLl9fZW5naW5lLCBnbCk7XG5cbiAgICAvLyBEcmF3cyBsZWF2ZSB0aGVpciBWQU8gYm91bmQgKHNlZSBXZWJHTFN0cmF0ZWd5TWVzaERyYXdlci5yZW5kZXJJbm5lciksIHNvIGRldGFjaCBvbmNlIHBlciBwYXNzIHRvIGtlZXAgdGhlIFZBTyBzdGF0ZVxuICAgIC8vIGlzb2xhdGVkIGZyb20gZXh0ZXJuYWwgcmVuZGVyZXJzIChlLmcuIEVmZmVrc2VlcikgYW5kIGZyb20gb3RoZXIgcGFzc2VzLlxuICAgIHRoaXMuZGV0dGFjaFZlcnRleERhdGEoZ2x3KTtcblxuICAgIHRoaXMuX19sYXN0UmVuZGVyUGFzc1RpY2tDb3VudCA9IHJlbmRlclBhc3NUaWNrQ291bnQ7XG5cbiAgICAvLyB0aGlzLl9fd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkudW5iaW5kVGV4dHVyZVNhbXBsZXJzKCk7XG5cbiAgICByZXR1cm4gcmVuZGVyZWRTb21ldGhpbmc7XG4gIH1cblxuICAvKipcbiAgICogRGVzdHJveXMgYWxsIEdQVSByZXNvdXJjZXMgaGVsZCBieSB0aGlzIHN0cmF0ZWd5LlxuICAgKiBTaG91bGQgYmUgY2FsbGVkIHdoZW4gdGhlIGVuZ2luZSBpcyBiZWluZyBkZXN0cm95ZWQuXG4gICAqL1xuICBkZXN0cm95KCk6IHZvaWQge1xuICAgIHRoaXMuX191cGxvYWRlci5kZXN0cm95KCk7XG4gICAgdGhpcy5fX21vcnBoVW5pZm9ybUJ1ZmZlcnMuZGVzdHJveSgpO1xuICB9XG5cbiAgLy8gJHJlbmRlcigpOiB2b2lkIHt9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUEsU0FBUywwQkFBMEI7QUFDbkMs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QUEsRUFDckM7QUFBQTtBQUdGOyIsCiAgIm5hbWVzIjogWyJfX2xhc3RSZW5kZXJQYXNzVGlja0NvdW50IiwgIl9fbGFzdE1hdGVyaWFsc1VwZGF0ZUNvdW50IiwgIl9fbGFzdExpZ2h0Q2x1c3RlckRhdGFWZXJzaW9uIiwgIl9fbGFzdExpZ2h0Q29tcG9uZW50c1VwZGF0ZUNvdW50IiwgIl9fbGFzdEdwdUluc3RhbmNlRGF0YVZlcnNpb24iLCAiX19sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50IiwgIl9fbGFzdFNjZW5lR3JhcGhDb21wb25lbnRzVXBkYXRlQ291bnQiLCAiX19sYXN0Q2FtZXJhQ29tcG9uZW50c1VwZGF0ZUNvdW50IiwgIl9fbGFzdENhbWVyYUNvbnRyb2xsZXJDb21wb25lbnRzVXBkYXRlQ291bnQiLCAiX19lbmdpbmUiLCAiX19tb3JwaFVuaWZvcm1CdWZmZXJzIiwgIl9fdXBsb2FkZXIiLCAiX19kcmF3ZXIiLCAiX19saWdodENvbXBvbmVudHMiLCAiX19iYXRjaFJlbmRlcmVyIl0KfQo=
