// src/webgl/WebGLStrategyWebGL2.ts
import { AnimationComponent } from "../foundation/components/Animation/AnimationComponent.js";
import { CameraComponent } from "../foundation/components/Camera/CameraComponent.js";
import { _getCameraControllerUpdateCount } from "../foundation/components/CameraController/CameraControllerUpdateCount.js";
import { LightComponent } from "../foundation/components/Light/LightComponent.js";
import { MeshComponent } from "../foundation/components/Mesh/MeshComponent.js";
import { SceneGraphComponent } from "../foundation/components/SceneGraph/SceneGraphComponent.js";
import { TransformComponent } from "../foundation/components/Transform/TransformComponent.js";
import { ShaderType } from "../foundation/definitions/ShaderType.js";
import { CGAPIResourceRepository } from "../foundation/renderer/CGAPIResourceRepository.js";
import { getGlslComponentDataAccessors } from "./ComponentDataAccessorGLSL.js";
import { getGlslGlobalPropertyAccessor, getGlslMaterialPropertyAccessor } from "./ShaderPropertyAccessorGLSL.js";
import { _setupMaterialUniformLocations } from "./WebGLMaterialParameters.js";
import { WebGLMorphUniformBuffers } from "./WebGLMorphUniformBuffers.js";
import { _createWebGLShaderProgram, _createWebGLShaderProgramFromSources } from "./WebGLShaderProgramBuilder.js";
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
    this.TF = -1;
    this._totalSizeOfGPUShaderDataStorageExceptMorphData = 0;
    this.PF = -1;
    this.QF = -1;
    this.Mc = -1;
    this.RF = -1;
    this.Lc = -1;
    this.SF = -1;
    this.zB = -1;
    this.Nc = -1;
    this.c = engine;
    this.LF = new WebGLMorphUniformBuffers(engine);
    this.EF = new WebGLStrategyDataUploader(engine, () => {
      this.NF.invalidateShaderCache();
    });
    this.NF = new WebGLStrategyMeshDrawer(engine, this.EF, {
      setupShaderProgram: (material, primitive) => setupShaderProgram(material, primitive, this),
      attachVertexDataInner: (mesh, primitive, primitiveIndex, glw, instanceIDBufferUid) => this.attachVertexDataInner(mesh, primitive, primitiveIndex, glw, instanceIDBufferUid),
      dettachVertexData: (glw) => this.dettachVertexData(glw),
      getLightComponents: () => this.OF
    });
    this.MF = new WebGLStrategyMeshBatchRenderer(engine, {
      renderInner: (primitiveUid, glw, renderPass, isVRMainPass, displayCount, deferred, primitive) => this.NF.renderInner(primitiveUid, glw, renderPass, isVRMainPass, displayCount, deferred, primitive),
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
        this.LF.morphOffsetsUniformBufferUid,
        this.LF.morphWeightsUniformBufferUid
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
    this.EF.resetCurrentComponentSIDs();
    if (!mesh.isSetUpDone()) {
      mesh._updateVBOAndVAO();
      this.EF.recreateIfMorphDataGrew();
    }
    return true;
  }
  common_$load() {
    this.LF.load();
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
    this.EF.deleteDataTexture();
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
    this.EF.recreateIfInstanceSidCapacityExceeded();
    if (AnimationComponent.getIsAnimating(this.c) || TransformComponent.getUpdateCount(this.c) !== this.Lc || SceneGraphComponent.getUpdateCount(this.c) !== this.SF || CameraComponent.getCurrentCameraUpdateCount(this.c) !== this.zB || _getCameraControllerUpdateCount(this.c) !== this.Nc || this.c.materialRepository.stateVersion !== this.PF || this.c.lightClusterSystem.dataVersion !== this.QF || LightComponent.getUpdateCount(this.c) !== this.Mc || this.c._gpuInstanceDataVersion !== this.RF || this.EF.isDataTextureInvalid()) {
      this.EF.updateDataTexture();
      this.EF.createAndUpdateUBO();
      this.Lc = TransformComponent.getUpdateCount(this.c);
      this.SF = SceneGraphComponent.getUpdateCount(this.c);
      this.zB = CameraComponent.getCurrentCameraUpdateCount(this.c);
      this.Nc = _getCameraControllerUpdateCount(this.c);
      this.PF = this.c.materialRepository.stateVersion;
      this.QF = this.c.lightClusterSystem.dataVersion;
      this.Mc = LightComponent.getUpdateCount(this.c);
      this.RF = this.c._gpuInstanceDataVersion;
    }
    this.LF.prerender();
    this.OF = this.c.componentRepository.getComponentsWithType(LightComponent);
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
      this.NF.renderWithoutBuffers(gl, renderPass, isVRMainPass);
      gl.depthMask(true);
      return true;
    }
    this.EF.uploadInstanceTables(primitiveUids, renderPass, primitives);
    let renderedSomething = false;
    if (renderPass._toRenderOpaquePrimitives) {
      if (!renderPass.depthWriteMask) {
        gl.depthMask(false);
      }
      renderedSomething = this.MF.renderBucket(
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
      renderedSomething = this.MF.renderBucket(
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
      renderedSomething = this.MF.renderBucket(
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
      gl.depthMask(false);
      renderedSomething = this.MF.renderBucket(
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
    gl.depthMask(true);
    this.dettachVertexData(glw);
    this.TF = renderPassTickCount;
    return renderedSomething;
  }
  /**
   * Destroys all GPU resources held by this strategy.
   * Should be called when the engine is being destroyed.
   */
  destroy() {
    this.EF.destroy();
    this.LF.destroy();
  }
  // $render(): void {}
};
export {
  WebGLStrategyWebGL2
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vc3JjL3dlYmdsL1dlYkdMU3RyYXRlZ3lXZWJHTDIudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7IEFuaW1hdGlvbkNvbXBvbmVudCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9BbmltYXRpb24vQW5pbWF0aW9uQ29tcG9uZW50JztcbmltcG9ydCB7IENhbWVyYUNvbXBvbmVudCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9DYW1lcmEvQ2FtZXJhQ29tcG9uZW50JztcbmltcG9ydCB7IF9nZXRDYW1lcmFDb250cm9sbGVyVXBkYXRlQ291bnQgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvQ2FtZXJhQ29udHJvbGxlci9DYW1lcmFDb250cm9sbGVyVXBkYXRlQ291bnQnO1xuaW1wb3J0IHsgTGlnaHRDb21wb25lbnQgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvTGlnaHQvTGlnaHRDb21wb25lbnQnO1xuaW1wb3J0IHsgTWVzaENvbXBvbmVudCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9NZXNoL01lc2hDb21wb25lbnQnO1xuaW1wb3J0IHsgU2NlbmVHcmFwaENvbXBvbmVudCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9TY2VuZUdyYXBoL1NjZW5lR3JhcGhDb21wb25lbnQnO1xuaW1wb3J0IHsgVHJhbnNmb3JtQ29tcG9uZW50IH0gZnJvbSAnLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL1RyYW5zZm9ybS9UcmFuc2Zvcm1Db21wb25lbnQnO1xuaW1wb3J0IHsgU2hhZGVyVHlwZSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvU2hhZGVyVHlwZSc7XG5pbXBvcnQgdHlwZSB7IE1lc2ggfSBmcm9tICcuLi9mb3VuZGF0aW9uL2dlb21ldHJ5L01lc2gnO1xuaW1wb3J0IHR5cGUgeyBQcmltaXRpdmUgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgdHlwZSB7IE1hdGVyaWFsIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9tYXRlcmlhbHMvY29yZS9NYXRlcmlhbCc7XG5pbXBvcnQgeyBDR0FQSVJlc291cmNlUmVwb3NpdG9yeSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnknO1xuaW1wb3J0IHR5cGUgeyBDR0FQSVN0cmF0ZWd5IH0gZnJvbSAnLi4vZm91bmRhdGlvbi9yZW5kZXJlci9DR0FQSVN0cmF0ZWd5JztcbmltcG9ydCB0eXBlIHsgUmVuZGVyUGFzcyB9IGZyb20gJy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvUmVuZGVyUGFzcyc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgdHlwZSB7IENHQVBJUmVzb3VyY2VIYW5kbGUsIENvdW50LCBJbmRleCwgUHJpbWl0aXZlVUlELCBXZWJHTFJlc291cmNlSGFuZGxlIH0gZnJvbSAnLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHsgZ2V0R2xzbENvbXBvbmVudERhdGFBY2Nlc3NvcnMgfSBmcm9tICcuL0NvbXBvbmVudERhdGFBY2Nlc3NvckdMU0wnO1xuaW1wb3J0IHsgZ2V0R2xzbEdsb2JhbFByb3BlcnR5QWNjZXNzb3IsIGdldEdsc2xNYXRlcmlhbFByb3BlcnR5QWNjZXNzb3IgfSBmcm9tICcuL1NoYWRlclByb3BlcnR5QWNjZXNzb3JHTFNMJztcbmltcG9ydCB0eXBlIHsgV2ViR0xDb250ZXh0V3JhcHBlciB9IGZyb20gJy4vV2ViR0xDb250ZXh0V3JhcHBlcic7XG5pbXBvcnQgeyBfc2V0dXBNYXRlcmlhbFVuaWZvcm1Mb2NhdGlvbnMgfSBmcm9tICcuL1dlYkdMTWF0ZXJpYWxQYXJhbWV0ZXJzJztcbmltcG9ydCB7IFdlYkdMTW9ycGhVbmlmb3JtQnVmZmVycyB9IGZyb20gJy4vV2ViR0xNb3JwaFVuaWZvcm1CdWZmZXJzJztcbmltcG9ydCB7IF9jcmVhdGVXZWJHTFNoYWRlclByb2dyYW0sIF9jcmVhdGVXZWJHTFNoYWRlclByb2dyYW1Gcm9tU291cmNlcyB9IGZyb20gJy4vV2ViR0xTaGFkZXJQcm9ncmFtQnVpbGRlcic7XG5pbXBvcnQgdHlwZSB7IFNoYWRlclNvdXJjZXMsIFdlYkdMU3RyYXRlZ3kgfSBmcm9tICcuL1dlYkdMU3RyYXRlZ3knO1xuaW1wb3J0IFdlYkdMU3RyYXRlZ3lDb21tb25NZXRob2QsIHsgc2V0dXBTaGFkZXJQcm9ncmFtIH0gZnJvbSAnLi9XZWJHTFN0cmF0ZWd5Q29tbW9uTWV0aG9kJztcbmltcG9ydCB7IFdlYkdMU3RyYXRlZ3lEYXRhVXBsb2FkZXIgfSBmcm9tICcuL1dlYkdMU3RyYXRlZ3lEYXRhVXBsb2FkZXInO1xuaW1wb3J0IHsgV2ViR0xTdHJhdGVneU1lc2hCYXRjaFJlbmRlcmVyIH0gZnJvbSAnLi9XZWJHTFN0cmF0ZWd5TWVzaEJhdGNoUmVuZGVyZXInO1xuaW1wb3J0IHsgV2ViR0xTdHJhdGVneU1lc2hEcmF3ZXIgfSBmcm9tICcuL1dlYkdMU3RyYXRlZ3lNZXNoRHJhd2VyJztcblxuZGVjbGFyZSBjb25zdCBzcGVjdG9yOiBhbnk7XG5cbi8qKlxuICogV2ViR0wgcmVuZGVyaW5nIHN0cmF0ZWd5IGltcGxlbWVudGF0aW9uIHRoYXQgdXNlcyBkYXRhIHRleHR1cmVzIGZvciBzdG9yaW5nIHNoYWRlciBkYXRhLlxuICogVGhpcyBzdHJhdGVneSBzdG9yZXMgdW5pZm9ybSBkYXRhIGluIHRleHR1cmVzIHJhdGhlciB0aGFuIHRyYWRpdGlvbmFsIHVuaWZvcm0gdmFyaWFibGVzLFxuICogZW5hYmxpbmcgc3VwcG9ydCBmb3IgbGFyZ2VyIGFtb3VudHMgb2YgaW5zdGFuY2UgZGF0YSBhbmQgbW9yZSBlZmZpY2llbnQgYmF0Y2ggcmVuZGVyaW5nLlxuICpcbiAqIEByZW1hcmtzXG4gKiBUaGlzIGNsYXNzIGltcGxlbWVudHMgYm90aCBDR0FQSVN0cmF0ZWd5IGFuZCBXZWJHTFN0cmF0ZWd5IGludGVyZmFjZXMsIHByb3ZpZGluZ1xuICogYSBjb21wbGV0ZSByZW5kZXJpbmcgcGlwZWxpbmUgZm9yIFdlYkdMIHdpdGggZGF0YSB0ZXh0dXJlIG9wdGltaXphdGlvbi5cbiAqIFRoZSBzdHJhdGVneSBpcyBwYXJ0aWN1bGFybHkgdXNlZnVsIGZvciByZW5kZXJpbmcgbWFueSBpbnN0YW5jZXMgd2l0aCB1bmlxdWUgcHJvcGVydGllcy5cbiAqL1xuZXhwb3J0IGNsYXNzIFdlYkdMU3RyYXRlZ3lXZWJHTDIgaW1wbGVtZW50cyBDR0FQSVN0cmF0ZWd5LCBXZWJHTFN0cmF0ZWd5IHtcbiAgcHJpdmF0ZSBfX2VuZ2luZTogRW5naW5lO1xuICBwcml2YXRlIF9fdXBsb2FkZXI6IFdlYkdMU3RyYXRlZ3lEYXRhVXBsb2FkZXI7XG4gIHByaXZhdGUgX19iYXRjaFJlbmRlcmVyOiBXZWJHTFN0cmF0ZWd5TWVzaEJhdGNoUmVuZGVyZXI7XG4gIHByaXZhdGUgX19kcmF3ZXI6IFdlYkdMU3RyYXRlZ3lNZXNoRHJhd2VyO1xuICBwcml2YXRlIF9fbW9ycGhVbmlmb3JtQnVmZmVyczogV2ViR0xNb3JwaFVuaWZvcm1CdWZmZXJzO1xuICBwcml2YXRlIF9fbGFzdFJlbmRlclBhc3NUaWNrQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX2xpZ2h0Q29tcG9uZW50cz86IExpZ2h0Q29tcG9uZW50W107XG4gIHB1YmxpYyBfdG90YWxTaXplT2ZHUFVTaGFkZXJEYXRhU3RvcmFnZUV4Y2VwdE1vcnBoRGF0YSA9IDA7XG5cbiAgcHJpdmF0ZSBfX2xhc3RNYXRlcmlhbHNVcGRhdGVDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fbGFzdExpZ2h0Q2x1c3RlckRhdGFWZXJzaW9uID0gLTE7XG4gIHByaXZhdGUgX19sYXN0TGlnaHRDb21wb25lbnRzVXBkYXRlQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RHcHVJbnN0YW5jZURhdGFWZXJzaW9uID0gLTE7XG4gIHByaXZhdGUgX19sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19sYXN0U2NlbmVHcmFwaENvbXBvbmVudHNVcGRhdGVDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fbGFzdENhbWVyYUNvbXBvbmVudHNVcGRhdGVDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fbGFzdENhbWVyYUNvbnRyb2xsZXJDb21wb25lbnRzVXBkYXRlQ291bnQgPSAtMTtcblxuICAvKipcbiAgICogUHJpdmF0ZSBjb25zdHJ1Y3RvciB0byBlbmZvcmNlIHNpbmdsZXRvbiBwYXR0ZXJuLlxuICAgKiBDcmVhdGVzIHRoZSBkYXRhIHVwbG9hZGVyLCB3aGljaCBpbml0aWFsaXplcyB0aGUgY3VycmVudCBjb21wb25lbnQgU0lEcyBmcm9tIHRoZSBlbmdpbmUnc1xuICAgKiBHbG9iYWxEYXRhUmVwb3NpdG9yeSB0byBhdm9pZCBudWxsIHJlZmVyZW5jZSBlcnJvcnMgZHVyaW5nIHJlbmRlcmluZy5cbiAgICovXG4gIHByaXZhdGUgY29uc3RydWN0b3IoZW5naW5lOiBFbmdpbmUpIHtcbiAgICB0aGlzLl9fZW5naW5lID0gZW5naW5lO1xuICAgIHRoaXMuX19tb3JwaFVuaWZvcm1CdWZmZXJzID0gbmV3IFdlYkdMTW9ycGhVbmlmb3JtQnVmZmVycyhlbmdpbmUpO1xuICAgIHRoaXMuX191cGxvYWRlciA9IG5ldyBXZWJHTFN0cmF0ZWd5RGF0YVVwbG9hZGVyKGVuZ2luZSwgKCkgPT4ge1xuICAgICAgLy8gVGhlIG9sZCB0ZXh0dXJlIG9iamVjdCBpcyBnb25lLCBzbyB0aGUgbmV4dCBkcmF3IG11c3QgYmluZCB0aGUgcHJvZ3JhbSBhbmQgdGhlXG4gICAgICAvLyBkYXRhIHRleHR1cmUgYWdhaW4gZXZlbiBpZiB0aGUgc2FtZSBzaGFkZXIgcHJvZ3JhbSBpcyBzdGlsbCBjdXJyZW50LlxuICAgICAgdGhpcy5fX2RyYXdlci5pbnZhbGlkYXRlU2hhZGVyQ2FjaGUoKTtcbiAgICB9KTtcbiAgICB0aGlzLl9fZHJhd2VyID0gbmV3IFdlYkdMU3RyYXRlZ3lNZXNoRHJhd2VyKGVuZ2luZSwgdGhpcy5fX3VwbG9hZGVyLCB7XG4gICAgICBzZXR1cFNoYWRlclByb2dyYW06IChtYXRlcmlhbCwgcHJpbWl0aXZlKSA9PiBzZXR1cFNoYWRlclByb2dyYW0obWF0ZXJpYWwsIHByaW1pdGl2ZSwgdGhpcyksXG4gICAgICBhdHRhY2hWZXJ0ZXhEYXRhSW5uZXI6IChtZXNoLCBwcmltaXRpdmUsIHByaW1pdGl2ZUluZGV4LCBnbHcsIGluc3RhbmNlSURCdWZmZXJVaWQpID0+XG4gICAgICAgIHRoaXMuYXR0YWNoVmVydGV4RGF0YUlubmVyKG1lc2gsIHByaW1pdGl2ZSwgcHJpbWl0aXZlSW5kZXgsIGdsdywgaW5zdGFuY2VJREJ1ZmZlclVpZCksXG4gICAgICBkZXR0YWNoVmVydGV4RGF0YTogZ2x3ID0+IHRoaXMuZGV0dGFjaFZlcnRleERhdGEoZ2x3KSxcbiAgICAgIGdldExpZ2h0Q29tcG9uZW50czogKCkgPT4gdGhpcy5fX2xpZ2h0Q29tcG9uZW50cyxcbiAgICB9KTtcbiAgICB0aGlzLl9fYmF0Y2hSZW5kZXJlciA9IG5ldyBXZWJHTFN0cmF0ZWd5TWVzaEJhdGNoUmVuZGVyZXIoZW5naW5lLCB7XG4gICAgICByZW5kZXJJbm5lcjogKHByaW1pdGl2ZVVpZCwgZ2x3LCByZW5kZXJQYXNzLCBpc1ZSTWFpblBhc3MsIGRpc3BsYXlDb3VudCwgZGVmZXJyZWQsIHByaW1pdGl2ZSkgPT5cbiAgICAgICAgdGhpcy5fX2RyYXdlci5yZW5kZXJJbm5lcihwcmltaXRpdmVVaWQsIGdsdywgcmVuZGVyUGFzcywgaXNWUk1haW5QYXNzLCBkaXNwbGF5Q291bnQsIGRlZmVycmVkLCBwcmltaXRpdmUpLFxuICAgICAgc2V0dXBTaGFkZXJQcm9ncmFtOiAobWF0ZXJpYWwsIHByaW1pdGl2ZSkgPT4gc2V0dXBTaGFkZXJQcm9ncmFtKG1hdGVyaWFsLCBwcmltaXRpdmUsIHRoaXMpLFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdXAgYSBzaGFkZXIgcHJvZ3JhbSBmb3IgdGhlIHNwZWNpZmllZCBtYXRlcmlhbCBhbmQgcHJpbWl0aXZlLlxuICAgKiBUaGlzIG1ldGhvZCBjcmVhdGVzIGFuZCBjb25maWd1cmVzIHRoZSBjb21wbGV0ZSBzaGFkZXIgcHJvZ3JhbSBpbmNsdWRpbmdcbiAgICogdW5pZm9ybSBsb2NhdGlvbnMgYW5kIGRhdGEgdGV4dHVyZS1zcGVjaWZpYyBzaGFkZXIgZGVmaW5pdGlvbnMuXG4gICAqXG4gICAqIEBwYXJhbSBtYXRlcmlhbCAtIFRoZSBtYXRlcmlhbCB0aGF0IHJlcXVpcmVzIHNoYWRlciBzZXR1cFxuICAgKiBAcGFyYW0gcHJpbWl0aXZlIC0gVGhlIHByaW1pdGl2ZSBnZW9tZXRyeSB0aGF0IHdpbGwgdXNlIHRoaXMgc2hhZGVyXG4gICAqIEByZXR1cm5zIFRoZSByZXNvdXJjZSBoYW5kbGUgb2YgdGhlIGNyZWF0ZWQgb3IgcmV0cmlldmVkIHNoYWRlciBwcm9ncmFtXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIGhhbmRsZXM6XG4gICAqIC0gQ3JlYXRpbmcgdGhlIFdlYkdMIHNoYWRlciBwcm9ncmFtIHdpdGggZGF0YSB0ZXh0dXJlIG1ldGhvZCBkZWZpbml0aW9uc1xuICAgKiAtIFNldHRpbmcgdXAgYmFzaWMgdW5pZm9ybSBsb2NhdGlvbnMgZm9yIHRoZSBtYXRlcmlhbFxuICAgKiAtIENvbmZpZ3VyaW5nIG1hdGVyaWFsIG5vZGUgdW5pZm9ybSBsb2NhdGlvbnNcbiAgICogLSBTZXR0aW5nIHVwIGFkZGl0aW9uYWwgdW5pZm9ybSBsb2NhdGlvbnMgZm9yIHBvaW50IHNwcml0ZXNcbiAgICogLSBDb25maWd1cmluZyBkYXRhIHRleHR1cmUtc3BlY2lmaWMgdW5pZm9ybSBsb2NhdGlvbnNcbiAgICovXG4gIHB1YmxpYyBzZXR1cFNoYWRlckZvck1hdGVyaWFsKG1hdGVyaWFsOiBNYXRlcmlhbCwgcHJpbWl0aXZlOiBQcmltaXRpdmUpOiBDR0FQSVJlc291cmNlSGFuZGxlIHtcbiAgICBjb25zdCB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgY29uc3QgX2dsdyA9IHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyITtcblxuICAgIGNvbnN0IFtwcm9ncmFtVWlkLCBuZXdPbmVdID0gX2NyZWF0ZVdlYkdMU2hhZGVyUHJvZ3JhbShcbiAgICAgIHRoaXMuX19lbmdpbmUsXG4gICAgICBtYXRlcmlhbCxcbiAgICAgIGdldEdsc2xDb21wb25lbnREYXRhQWNjZXNzb3JzKHRoaXMuX19lbmdpbmUsIFNoYWRlclR5cGUuVmVydGV4U2hhZGVyKSxcbiAgICAgIGdldEdsc2xDb21wb25lbnREYXRhQWNjZXNzb3JzKHRoaXMuX19lbmdpbmUsIFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIpLFxuICAgICAgZ2V0R2xzbEdsb2JhbFByb3BlcnR5QWNjZXNzb3IsXG4gICAgICBnZXRHbHNsTWF0ZXJpYWxQcm9wZXJ0eUFjY2Vzc29yLFxuICAgICAgV2ViR0xNb3JwaFVuaWZvcm1CdWZmZXJzLmdldE1vcnBoZWRQb3NpdGlvbkdldHRlcih0aGlzLl9fZW5naW5lKSxcbiAgICAgIHByaW1pdGl2ZVxuICAgICk7XG4gICAgbWF0ZXJpYWwuX3JlZ2lzdGVyU2hhZGVyUHJvZ3JhbShwcmltaXRpdmUsIHByb2dyYW1VaWQpO1xuXG4gICAgaWYgKG5ld09uZSkge1xuICAgICAgX3NldHVwTWF0ZXJpYWxVbmlmb3JtTG9jYXRpb25zKHRoaXMuX19lbmdpbmUsIG1hdGVyaWFsLCBwcm9ncmFtVWlkKTtcblxuICAgICAgdGhpcy5fX2VuZ2luZS5nbG9iYWxEYXRhUmVwb3NpdG9yeS5fc2V0VW5pZm9ybUxvY2F0aW9uc0ZvcldlYkdMMk1vZGVPbmx5KG1hdGVyaWFsLmdldFNoYWRlclByb2dyYW1VaWQocHJpbWl0aXZlKSk7XG5cbiAgICAgIHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LnNldFVuaWZvcm1CbG9ja0JpbmRpbmdGb3JNb3JwaE9mZnNldHNBbmRXZWlnaHRzKFxuICAgICAgICBwcm9ncmFtVWlkLFxuICAgICAgICB0aGlzLl9fbW9ycGhVbmlmb3JtQnVmZmVycy5tb3JwaE9mZnNldHNVbmlmb3JtQnVmZmVyVWlkLFxuICAgICAgICB0aGlzLl9fbW9ycGhVbmlmb3JtQnVmZmVycy5tb3JwaFdlaWdodHNVbmlmb3JtQnVmZmVyVWlkXG4gICAgICApO1xuICAgIH1cblxuICAgIHJldHVybiBwcm9ncmFtVWlkO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlLWVzdGFibGlzaGVzIGEgc2hhZGVyIHByb2dyYW0gZm9yIGEgbWF0ZXJpYWwgdXNpbmcgdXBkYXRlZCBzaGFkZXIgc291cmNlcy5cbiAgICogVGhpcyBtZXRob2QgaXMgdHlwaWNhbGx5IGNhbGxlZCBieSBkZWJ1Z2dpbmcgdG9vbHMgbGlrZSBTcGVjdG9yLmpzIHdoZW5cbiAgICogc2hhZGVyIHNvdXJjZXMgYXJlIG1vZGlmaWVkIGF0IHJ1bnRpbWUgZm9yIGluc3BlY3Rpb24gb3IgZGVidWdnaW5nLlxuICAgKlxuICAgKiBAcGFyYW0gbWF0ZXJpYWwgLSBUaGUgbWF0ZXJpYWwgd2hvc2Ugc2hhZGVyIG5lZWRzIHRvIGJlIHJlLXNldHVwXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIGdlb21ldHJ5IGFzc29jaWF0ZWQgd2l0aCB0aGUgc2hhZGVyXG4gICAqIEBwYXJhbSB1cGRhdGVkU2hhZGVyU291cmNlcyAtIFRoZSBtb2RpZmllZCBzaGFkZXIgc291cmNlIGNvZGVcbiAgICogQHBhcmFtIG9uRXJyb3IgLSBDYWxsYmFjayBmdW5jdGlvbiB0byBoYW5kbGUgY29tcGlsYXRpb24gb3IgbGlua2luZyBlcnJvcnNcbiAgICogQHJldHVybnMgVGhlIHJlc291cmNlIGhhbmRsZSBvZiB0aGUgdXBkYXRlZCBzaGFkZXIgcHJvZ3JhbSwgb3IgSW52YWxpZENHQVBJUmVzb3VyY2VVaWQgb24gZmFpbHVyZVxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBwZXJmb3JtcyB0aGUgc2FtZSBzZXR1cCBhcyBzZXR1cFNoYWRlckZvck1hdGVyaWFsIGJ1dCB1c2VzXG4gICAqIGV4dGVybmFsbHkgcHJvdmlkZWQgc2hhZGVyIHNvdXJjZXMgaW5zdGVhZCBvZiBnZW5lcmF0aW5nIHRoZW0uIEl0J3MgcHJpbWFyaWx5XG4gICAqIHVzZWQgZm9yIGRlYnVnZ2luZyB3b3JrZmxvd3Mgd2hlcmUgc2hhZGVycyBhcmUgbW9kaWZpZWQgYXQgcnVudGltZS5cbiAgICovXG4gIHB1YmxpYyBfcmVTZXR1cFNoYWRlckZvck1hdGVyaWFsQnlTcGVjdG9yKFxuICAgIG1hdGVyaWFsOiBNYXRlcmlhbCxcbiAgICBwcmltaXRpdmU6IFByaW1pdGl2ZSxcbiAgICB1cGRhdGVkU2hhZGVyU291cmNlczogU2hhZGVyU291cmNlcyxcbiAgICBvbkVycm9yOiAobWVzc2FnZTogc3RyaW5nKSA9PiB2b2lkXG4gICk6IENHQVBJUmVzb3VyY2VIYW5kbGUge1xuICAgIGNvbnN0IFtwcm9ncmFtVWlkLCBuZXdPbmVdID0gX2NyZWF0ZVdlYkdMU2hhZGVyUHJvZ3JhbUZyb21Tb3VyY2VzKFxuICAgICAgdGhpcy5fX2VuZ2luZSxcbiAgICAgIG1hdGVyaWFsLFxuICAgICAgcHJpbWl0aXZlLFxuICAgICAgdXBkYXRlZFNoYWRlclNvdXJjZXMsXG4gICAgICBvbkVycm9yXG4gICAgKTtcbiAgICBtYXRlcmlhbC5fcmVnaXN0ZXJTaGFkZXJQcm9ncmFtKHByaW1pdGl2ZSwgcHJvZ3JhbVVpZCk7XG4gICAgaWYgKHByb2dyYW1VaWQgPT09IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkKSB7XG4gICAgICByZXR1cm4gcHJvZ3JhbVVpZDtcbiAgICB9XG5cbiAgICBpZiAobmV3T25lKSB7XG4gICAgICBfc2V0dXBNYXRlcmlhbFVuaWZvcm1Mb2NhdGlvbnModGhpcy5fX2VuZ2luZSwgbWF0ZXJpYWwsIHByb2dyYW1VaWQpO1xuICAgIH1cblxuICAgIHRoaXMuX19lbmdpbmUuZ2xvYmFsRGF0YVJlcG9zaXRvcnkuX3NldFVuaWZvcm1Mb2NhdGlvbnNGb3JXZWJHTDJNb2RlT25seShtYXRlcmlhbC5nZXRTaGFkZXJQcm9ncmFtVWlkKHByaW1pdGl2ZSkpO1xuXG4gICAgcmV0dXJuIHByb2dyYW1VaWQ7XG4gIH1cblxuICAvKipcbiAgICogTG9hZHMgYW5kIHByZXBhcmVzIGEgbWVzaCBjb21wb25lbnQgZm9yIHJlbmRlcmluZyB3aXRoIHRoZSBkYXRhIHRleHR1cmUgc3RyYXRlZ3kuXG4gICAqIFRoaXMgbWV0aG9kIHZhbGlkYXRlcyB0aGUgbWVzaCwgdXBkYXRlcyBjdXJyZW50IGNvbXBvbmVudCBTSURzLCBhbmQgZW5zdXJlc1xuICAgKiB0aGUgbWVzaCdzIFZCTyBhbmQgVkFPIGFyZSBwcm9wZXJseSBzZXQgdXAuXG4gICAqXG4gICAqIEBwYXJhbSBtZXNoQ29tcG9uZW50IC0gVGhlIG1lc2ggY29tcG9uZW50IHRvIGxvYWQgYW5kIHByZXBhcmUgZm9yIHJlbmRlcmluZ1xuICAgKiBAcmV0dXJucyB0cnVlIGlmIHRoZSBtZXNoIHdhcyBzdWNjZXNzZnVsbHkgbG9hZGVkLCBmYWxzZSBpZiB0aGVyZSB3YXMgYW4gZXJyb3JcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgcGVyZm9ybXMgc2V2ZXJhbCBpbXBvcnRhbnQgdGFza3M6XG4gICAqIC0gVmFsaWRhdGVzIHRoYXQgdGhlIG1lc2ggY29tcG9uZW50IGhhcyBhIHZhbGlkIG1lc2hcbiAgICogLSBVcGRhdGVzIHRoZSBjdXJyZW50IGNvbXBvbmVudCBTSURzIGZvciBkYXRhIHRleHR1cmUgYWNjZXNzXG4gICAqIC0gVHJpZ2dlcnMgVkJPL1ZBTyBzZXR1cCBpZiB0aGUgbWVzaCBoYXNuJ3QgYmVlbiBzZXQgdXAgeWV0XG4gICAqIC0gUmVjcmVhdGVzIHRoZSBkYXRhIHRleHR1cmUgb25seSB3aGVuIHRoZSBzZXR1cCBhZGRlZCBtb3JwaCB0YXJnZXQgZGF0YVxuICAgKi9cbiAgJGxvYWQobWVzaENvbXBvbmVudDogTWVzaENvbXBvbmVudCkge1xuICAgIGNvbnN0IG1lc2ggPSBtZXNoQ29tcG9uZW50Lm1lc2ggYXMgTWVzaDtcbiAgICBpZiAobWVzaCA9PSBudWxsKSB7XG4gICAgICBNZXNoQ29tcG9uZW50LmFsZXJ0Tm9NZXNoU2V0KG1lc2hDb21wb25lbnQpO1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cblxuICAgIHRoaXMuX191cGxvYWRlci5yZXNldEN1cnJlbnRDb21wb25lbnRTSURzKCk7XG5cbiAgICAvLyB1cGRhdGUgVkJPIGFuZCBWQU9cbiAgICBpZiAoIW1lc2guaXNTZXRVcERvbmUoKSkge1xuICAgICAgbWVzaC5fdXBkYXRlVkJPQW5kVkFPKCk7XG4gICAgICB0aGlzLl9fdXBsb2FkZXIucmVjcmVhdGVJZk1vcnBoRGF0YUdyZXcoKTtcbiAgICB9XG5cbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIGNvbW1vbl8kbG9hZCgpOiB2b2lkIHtcbiAgICB0aGlzLl9fbW9ycGhVbmlmb3JtQnVmZmVycy5sb2FkKCk7XG4gIH1cblxuICAvKipcbiAgICogRGVsZXRlcyB0aGUgY3VycmVudCBkYXRhIHRleHR1cmUgYW5kIGZyZWVzIGFzc29jaWF0ZWQgR1BVIHJlc291cmNlcy5cbiAgICogVGhpcyBtZXRob2Qgc2hvdWxkIGJlIGNhbGxlZCB3aGVuIHRoZSBkYXRhIHRleHR1cmUgbmVlZHMgdG8gYmUgcmVjcmVhdGVkXG4gICAqIG9yIHdoZW4gY2xlYW5pbmcgdXAgcmVzb3VyY2VzLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBBZnRlciBjYWxsaW5nIHRoaXMgbWV0aG9kLCB0aGUgZGF0YSB0ZXh0dXJlIFVJRCBpcyByZXNldCB0byBhbiBpbnZhbGlkIHN0YXRlLFxuICAgKiBhbmQgYSBuZXcgZGF0YSB0ZXh0dXJlIHdpbGwgYmUgY3JlYXRlZCBvbiB0aGUgbmV4dCByZW5kZXJpbmcgY3ljbGUuXG4gICAqL1xuICBkZWxldGVEYXRhVGV4dHVyZSgpOiB2b2lkIHtcbiAgICB0aGlzLl9fdXBsb2FkZXIuZGVsZXRlRGF0YVRleHR1cmUoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBQcmVwYXJlcyB0aGUgcmVuZGVyaW5nIHBpcGVsaW5lIGJlZm9yZSBhY3R1YWwgcmVuZGVyaW5nIGJlZ2lucy5cbiAgICogVGhpcyBtZXRob2QgdXBkYXRlcyBHUFUgc3RvcmFnZSAoZGF0YSB0ZXh0dXJlIGFuZCBVQk8pIGJhc2VkIG9uIGNvbXBvbmVudFxuICAgKiB1cGRhdGUgc3RhdGVzIGFuZCBtYW5hZ2VzIGxpZ2h0IGNvbXBvbmVudHMgZm9yIHRoZSBjdXJyZW50IGZyYW1lLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBwZXJmb3JtcyBjb25kaXRpb25hbCB1cGRhdGVzIGJhc2VkIG9uIHdoYXQgaGFzIGNoYW5nZWQ6XG4gICAqIC0gRnVsbCB1cGRhdGU6IFdoZW4gYW5pbWF0aW9uLCB0cmFuc2Zvcm1zLCBzY2VuZSBncmFwaCwgb3IgbWF0ZXJpYWxzIGNoYW5nZVxuICAgKiAtIENhbWVyYS1vbmx5IHVwZGF0ZTogV2hlbiBvbmx5IGNhbWVyYSBvciBjYW1lcmEgY29udHJvbGxlciBkYXRhIGNoYW5nZXNcbiAgICogLSBBbHNvIHJldHJpZXZlcyBjdXJyZW50IGxpZ2h0IGNvbXBvbmVudHMgZm9yIHRoZSByZW5kZXJpbmcgcGFzc1xuICAgKlxuICAgKiBUaGUgbWV0aG9kIHRyYWNrcyB1cGRhdGUgY291bnRzIHRvIGF2b2lkIHVubmVjZXNzYXJ5IEdQVSB1cGxvYWRzIGFuZFxuICAgKiBwcm92aWRlcyBvcHRpbWFsIHBlcmZvcm1hbmNlIGJ5IHVwZGF0aW5nIG9ubHkgd2hhdCBoYXMgY2hhbmdlZC5cbiAgICovXG4gIHByZXJlbmRlcigpOiB2b2lkIHtcbiAgICAvLyBUaGUgaW5zdGFuY2UgU0lEIC8gcmVtYXAgcmVnaW9ucyBhcmUgYXBwZW5kZWQgdG8gdGhlIGRhdGEgdGV4dHVyZS4gUmVjcmVhdGUgaXRcbiAgICAvLyB3aGVuIHRoZSBudW1iZXIgb2Ygc3RhYmxlIGluc3RhbmNlIHNsb3RzIG91dGdyb3dzIHRoZSBjdXJyZW50bHkgcmVzZXJ2ZWQgcm93cy5cbiAgICB0aGlzLl9fdXBsb2FkZXIucmVjcmVhdGVJZkluc3RhbmNlU2lkQ2FwYWNpdHlFeGNlZWRlZCgpO1xuXG4gICAgLy8gUmUtdXBsb2FkIHRoZSBHUFUgaW5zdGFuY2UgZGF0YSB3aGVuIGFueSBvZiBpdHMgc291cmNlcyBjaGFuZ2VkLiBUaGUgbGlnaHQgY2x1c3RlciBzeXN0ZW0gaXMgb25lIG9mIHRoZW06XG4gICAgLy8gaXQgd3JpdGVzIHRoZSBhbGwtbGlnaHQgbGlzdCBhbmQgdGhlIGNsdXN0ZXIgdGFibGVzIGludG8gdGhlIHNhbWUgZGF0YSwgc28gaXRzIGBkYXRhVmVyc2lvbmAgaGFzIHRvIGJlXG4gICAgLy8gY29tcGFyZWQgbGlrZSB0aGUgY29tcG9uZW50IHVwZGF0ZSBjb3VudHMuIChUaGUgY2x1c3RlciB0YWJsZXMgdGhlbXNlbHZlcyBhcmUgdXBsb2FkZWQgYXMgZGlydHkgcmFuZ2VzIGJ5XG4gICAgLy8gV2ViR0xEYXRhVGV4dHVyZS51cGRhdGUuKVxuICAgIGlmIChcbiAgICAgIEFuaW1hdGlvbkNvbXBvbmVudC5nZXRJc0FuaW1hdGluZyh0aGlzLl9fZW5naW5lKSB8fFxuICAgICAgVHJhbnNmb3JtQ29tcG9uZW50LmdldFVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpICE9PSB0aGlzLl9fbGFzdFRyYW5zZm9ybUNvbXBvbmVudHNVcGRhdGVDb3VudCB8fFxuICAgICAgU2NlbmVHcmFwaENvbXBvbmVudC5nZXRVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKSAhPT0gdGhpcy5fX2xhc3RTY2VuZUdyYXBoQ29tcG9uZW50c1VwZGF0ZUNvdW50IHx8XG4gICAgICBDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudENhbWVyYVVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpICE9PSB0aGlzLl9fbGFzdENhbWVyYUNvbXBvbmVudHNVcGRhdGVDb3VudCB8fFxuICAgICAgX2dldENhbWVyYUNvbnRyb2xsZXJVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKSAhPT0gdGhpcy5fX2xhc3RDYW1lcmFDb250cm9sbGVyQ29tcG9uZW50c1VwZGF0ZUNvdW50IHx8XG4gICAgICB0aGlzLl9fZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5zdGF0ZVZlcnNpb24gIT09IHRoaXMuX19sYXN0TWF0ZXJpYWxzVXBkYXRlQ291bnQgfHxcbiAgICAgIHRoaXMuX19lbmdpbmUubGlnaHRDbHVzdGVyU3lzdGVtLmRhdGFWZXJzaW9uICE9PSB0aGlzLl9fbGFzdExpZ2h0Q2x1c3RlckRhdGFWZXJzaW9uIHx8XG4gICAgICBMaWdodENvbXBvbmVudC5nZXRVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKSAhPT0gdGhpcy5fX2xhc3RMaWdodENvbXBvbmVudHNVcGRhdGVDb3VudCB8fFxuICAgICAgdGhpcy5fX2VuZ2luZS5fZ3B1SW5zdGFuY2VEYXRhVmVyc2lvbiAhPT0gdGhpcy5fX2xhc3RHcHVJbnN0YW5jZURhdGFWZXJzaW9uIHx8XG4gICAgICB0aGlzLl9fdXBsb2FkZXIuaXNEYXRhVGV4dHVyZUludmFsaWQoKVxuICAgICkge1xuICAgICAgLy8gU2V0dXAgR1BVIFN0b3JhZ2UgKERhdGEgVGV4dHVyZSAmIFVCTylcbiAgICAgIHRoaXMuX191cGxvYWRlci51cGRhdGVEYXRhVGV4dHVyZSgpO1xuICAgICAgdGhpcy5fX3VwbG9hZGVyLmNyZWF0ZUFuZFVwZGF0ZVVCTygpO1xuICAgICAgdGhpcy5fX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgPSBUcmFuc2Zvcm1Db21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSk7XG4gICAgICB0aGlzLl9fbGFzdFNjZW5lR3JhcGhDb21wb25lbnRzVXBkYXRlQ291bnQgPSBTY2VuZUdyYXBoQ29tcG9uZW50LmdldFVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpO1xuICAgICAgdGhpcy5fX2xhc3RDYW1lcmFDb21wb25lbnRzVXBkYXRlQ291bnQgPSBDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudENhbWVyYVVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpO1xuICAgICAgdGhpcy5fX2xhc3RDYW1lcmFDb250cm9sbGVyQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gX2dldENhbWVyYUNvbnRyb2xsZXJVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKTtcbiAgICAgIHRoaXMuX19sYXN0TWF0ZXJpYWxzVXBkYXRlQ291bnQgPSB0aGlzLl9fZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5zdGF0ZVZlcnNpb247XG4gICAgICB0aGlzLl9fbGFzdExpZ2h0Q2x1c3RlckRhdGFWZXJzaW9uID0gdGhpcy5fX2VuZ2luZS5saWdodENsdXN0ZXJTeXN0ZW0uZGF0YVZlcnNpb247XG4gICAgICB0aGlzLl9fbGFzdExpZ2h0Q29tcG9uZW50c1VwZGF0ZUNvdW50ID0gTGlnaHRDb21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSk7XG4gICAgICB0aGlzLl9fbGFzdEdwdUluc3RhbmNlRGF0YVZlcnNpb24gPSB0aGlzLl9fZW5naW5lLl9ncHVJbnN0YW5jZURhdGFWZXJzaW9uO1xuICAgIH1cblxuICAgIHRoaXMuX19tb3JwaFVuaWZvcm1CdWZmZXJzLnByZXJlbmRlcigpO1xuXG4gICAgdGhpcy5fX2xpZ2h0Q29tcG9uZW50cyA9IHRoaXMuX19lbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnRzV2l0aFR5cGUoTGlnaHRDb21wb25lbnQpIGFzXG4gICAgICB8IExpZ2h0Q29tcG9uZW50W11cbiAgICAgIHwgdW5kZWZpbmVkO1xuICB9XG5cbiAgLyoqXG4gICAqIEF0dGFjaGVzIEdQVSBkYXRhIGZvciBhIHByaW1pdGl2ZSAocGxhY2Vob2xkZXIgaW1wbGVtZW50YXRpb24pLlxuICAgKiBUaGlzIG1ldGhvZCBpcyBwYXJ0IG9mIHRoZSBDR0FQSVN0cmF0ZWd5IGludGVyZmFjZSBidXQgaXMgbm90IHVzZWRcbiAgICogaW4gdGhlIGRhdGEgdGV4dHVyZSBzdHJhdGVneSBzaW5jZSBkYXRhIGlzIGhhbmRsZWQgdGhyb3VnaCB0ZXh0dXJlcy5cbiAgICpcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBwcmltaXRpdmUgdG8gYXR0YWNoIEdQVSBkYXRhIGZvclxuICAgKi9cbiAgYXR0YWNoR1BVRGF0YShfcHJpbWl0aXZlOiBQcmltaXRpdmUpOiB2b2lkIHt9XG5cbiAgLyoqXG4gICAqIEludGVybmFsIEdQVSBkYXRhIGF0dGFjaG1lbnQgKHBsYWNlaG9sZGVyIGltcGxlbWVudGF0aW9uKS5cbiAgICogVGhpcyBtZXRob2QgaXMgcGFydCBvZiB0aGUgaW50ZXJmYWNlIGJ1dCBub3QgYWN0aXZlbHkgdXNlZCBpbiBkYXRhIHRleHR1cmUgc3RyYXRlZ3kuXG4gICAqXG4gICAqIEBwYXJhbSBnbCAtIFRoZSBXZWJHTCByZW5kZXJpbmcgY29udGV4dFxuICAgKiBAcGFyYW0gc2hhZGVyUHJvZ3JhbSAtIFRoZSBzaGFkZXIgcHJvZ3JhbSB0byBhdHRhY2ggZGF0YSB0b1xuICAgKi9cbiAgYXR0YWNoR1BVRGF0YUlubmVyKF9nbDogV2ViR0xSZW5kZXJpbmdDb250ZXh0LCBfc2hhZGVyUHJvZ3JhbTogV2ViR0xQcm9ncmFtKSB7fVxuXG4gIC8qKlxuICAgKiBBdHRhY2hlcyB2ZXJ0ZXggZGF0YSBmb3IgYSBwcmltaXRpdmUgKHBsYWNlaG9sZGVyIGltcGxlbWVudGF0aW9uKS5cbiAgICogVGhpcyBtZXRob2QgaXMgcGFydCBvZiB0aGUgaW50ZXJmYWNlIGJ1dCBkZWxlZ2F0ZXMgdG8gYXR0YWNoVmVydGV4RGF0YUlubmVyLlxuICAgKlxuICAgKiBAcGFyYW0gaSAtIEluZGV4IHBhcmFtZXRlciAodW51c2VkIGluIHRoaXMgaW1wbGVtZW50YXRpb24pXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIHRvIGF0dGFjaCB2ZXJ0ZXggZGF0YSBmb3JcbiAgICogQHBhcmFtIGdsdyAtIFRoZSBXZWJHTCBjb250ZXh0IHdyYXBwZXJcbiAgICogQHBhcmFtIGluc3RhbmNlSURCdWZmZXJVaWQgLSBUaGUgaW5zdGFuY2UgSUQgYnVmZmVyIHJlc291cmNlIGhhbmRsZVxuICAgKi9cbiAgYXR0YWNoVmVydGV4RGF0YShcbiAgICBfaTogbnVtYmVyLFxuICAgIF9wcmltaXRpdmU6IFByaW1pdGl2ZSxcbiAgICBfZ2x3OiBXZWJHTENvbnRleHRXcmFwcGVyLFxuICAgIF9pbnN0YW5jZUlEQnVmZmVyVWlkOiBXZWJHTFJlc291cmNlSGFuZGxlXG4gICk6IHZvaWQge31cblxuICAvKipcbiAgICogSW50ZXJuYWwgaW1wbGVtZW50YXRpb24gZm9yIGF0dGFjaGluZyB2ZXJ0ZXggZGF0YSB0byB0aGUgcmVuZGVyaW5nIHBpcGVsaW5lLlxuICAgKiBUaGlzIG1ldGhvZCBiaW5kcyB0aGUgYXBwcm9wcmlhdGUgVmVydGV4IEFycmF5IE9iamVjdCAoVkFPKSBvciBzZXRzIHVwXG4gICAqIHZlcnRleCBhdHRyaWJ1dGUgcG9pbnRlcnMgYW5kIGVsZW1lbnQgYnVmZmVyIGJpbmRpbmdzLlxuICAgKlxuICAgKiBAcGFyYW0gbWVzaCAtIFRoZSBtZXNoIGNvbnRhaW5pbmcgdGhlIHZlcnRleCBkYXRhXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgc3BlY2lmaWMgcHJpbWl0aXZlIHdpdGhpbiB0aGUgbWVzaFxuICAgKiBAcGFyYW0gcHJpbWl0aXZlSW5kZXggLSBJbmRleCBvZiB0aGUgcHJpbWl0aXZlIHdpdGhpbiB0aGUgbWVzaFxuICAgKiBAcGFyYW0gZ2x3IC0gVGhlIFdlYkdMIGNvbnRleHQgd3JhcHBlciBmb3IgV2ViR0wgb3BlcmF0aW9uc1xuICAgKiBAcGFyYW0gaW5zdGFuY2VJREJ1ZmZlclVpZCAtIFJlc291cmNlIGhhbmRsZSBmb3IgaW5zdGFuY2UgSUQgYnVmZmVyXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIGhhbmRsZXMgdHdvIHNjZW5hcmlvczpcbiAgICogLSBJZiBhIFZBTyBleGlzdHMsIGl0IHNpbXBseSBiaW5kcyB0aGUgVkFPIChtb3N0IGVmZmljaWVudClcbiAgICogLSBJZiBubyBWQU8gZXhpc3RzLCBpdCBtYW51YWxseSBzZXRzIHVwIHZlcnRleCBhdHRyaWJ1dGVzIGFuZCBpbmRleCBidWZmZXJcbiAgICovXG4gIGF0dGFjaFZlcnRleERhdGFJbm5lcihcbiAgICBtZXNoOiBNZXNoLFxuICAgIHByaW1pdGl2ZTogUHJpbWl0aXZlLFxuICAgIHByaW1pdGl2ZUluZGV4OiBJbmRleCxcbiAgICBnbHc6IFdlYkdMQ29udGV4dFdyYXBwZXIsXG4gICAgX2luc3RhbmNlSURCdWZmZXJVaWQ6IFdlYkdMUmVzb3VyY2VIYW5kbGVcbiAgKTogdm9pZCB7XG4gICAgLy8gYmluZFxuICAgIGNvbnN0IHZhbyA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0V2ViR0xSZXNvdXJjZShcbiAgICAgIG1lc2guX3dlYmdsUmVzb3VyY2VzLmdldFZhb1VpZChwcmltaXRpdmVJbmRleClcbiAgICApIGFzIFdlYkdMVmVydGV4QXJyYXlPYmplY3RPRVM7XG4gICAgaWYgKHZhbyAhPSBudWxsKSB7XG4gICAgICBnbHcuYmluZFZlcnRleEFycmF5KHZhbyk7XG4gICAgfSBlbHNlIHtcbiAgICAgIC8vIFRoZSBwcmV2aW91cyBkcmF3IG1heSBoYXZlIGxlZnQgaXRzIFZBTyBib3VuZC4gVW5iaW5kIGl0IHNvIHRoYXQgdGhlIGF0dHJpYnV0ZSBzZXR1cCBiZWxvd1xuICAgICAgLy8gZ29lcyB0byB0aGUgZGVmYXVsdCB2ZXJ0ZXggYXJyYXkgaW5zdGVhZCBvZiBvdmVyd3JpdGluZyB0aGF0IFZBTy5cbiAgICAgIGdsdy5iaW5kVmVydGV4QXJyYXkobnVsbCk7XG4gICAgICBjb25zdCB2ZXJ0ZXhIYW5kbGVzID0gcHJpbWl0aXZlLnZlcnRleEhhbmRsZXMhO1xuICAgICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5zZXRWZXJ0ZXhEYXRhVG9QaXBlbGluZSh2ZXJ0ZXhIYW5kbGVzLCBwcmltaXRpdmUsIG1lc2guX3ZhcmlhdGlvblZCT1VpZCk7XG4gICAgICBjb25zdCBpYm8gPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmdldFdlYkdMUmVzb3VyY2UodmVydGV4SGFuZGxlcy5pYm9IYW5kbGUhKSBhcyBXZWJHTEJ1ZmZlcjtcbiAgICAgIGNvbnN0IGdsID0gZ2x3LmdldFJhd0NvbnRleHQoKTtcbiAgICAgIGdsLmJpbmRCdWZmZXIoZ2wuRUxFTUVOVF9BUlJBWV9CVUZGRVIsIGlibyk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIERldGFjaGVzIHZlcnRleCBkYXRhIGFmdGVyIHJlbmRlcmluZyB0byBrZWVwIFZBTyBzdGF0ZSBpc29sYXRlZCBmcm9tIGV4dGVybmFsIHJlbmRlcmVycy5cbiAgICpcbiAgICogQHBhcmFtIGdsdyAtIFRoZSBXZWJHTCBjb250ZXh0IHdyYXBwZXIgZm9yIFdlYkdMIG9wZXJhdGlvbnNcbiAgICovXG4gIGRldHRhY2hWZXJ0ZXhEYXRhKGdsdzogV2ViR0xDb250ZXh0V3JhcHBlcik6IHZvaWQge1xuICAgIGNvbnN0IGdsID0gZ2x3LmdldFJhd0NvbnRleHQoKTtcbiAgICBnbHcuYmluZFZlcnRleEFycmF5KG51bGwpO1xuICAgIGdsLmJpbmRCdWZmZXIoZ2wuRUxFTUVOVF9BUlJBWV9CVUZGRVIsIG51bGwpO1xuICAgIGdsLmJpbmRCdWZmZXIoZ2wuQVJSQVlfQlVGRkVSLCBudWxsKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBzaW5nbGV0b24gaW5zdGFuY2Ugb2YgV2ViR0xTdHJhdGVneVdlYkdMMi5cbiAgICogQ3JlYXRlcyB0aGUgaW5zdGFuY2UgaWYgaXQgZG9lc24ndCBleGlzdCBhbmQgaW5pdGlhbGl6ZXMgdGhlIFdlYlhSIHN5c3RlbSByZWZlcmVuY2UuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBzaW5nbGV0b24gaW5zdGFuY2Ugb2YgV2ViR0xTdHJhdGVneVdlYkdMMlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBlbnN1cmVzIG9ubHkgb25lIGluc3RhbmNlIG9mIHRoZSBzdHJhdGVneSBleGlzdHMgdGhyb3VnaG91dCB0aGUgYXBwbGljYXRpb25cbiAgICogYW5kIHByb3Blcmx5IGluaXRpYWxpemVzIHRoZSBXZWJYUiBzeXN0ZW0gZm9yIFZSL0FSIHJlbmRlcmluZyBjYXBhYmlsaXRpZXMuXG4gICAqL1xuICBzdGF0aWMgaW5pdChlbmdpbmU6IEVuZ2luZSkge1xuICAgIHJldHVybiBuZXcgV2ViR0xTdHJhdGVneVdlYkdMMihlbmdpbmUpO1xuICB9XG5cbiAgLyoqXG4gICAqIE1haW4gcmVuZGVyaW5nIG1ldGhvZCB0aGF0IHByb2Nlc3NlcyBhbGwgcHJpbWl0aXZlcyBpbiBhIHJlbmRlciBwYXNzLlxuICAgKiBUaGlzIG1ldGhvZCBoYW5kbGVzIGRpZmZlcmVudCBwcmltaXRpdmUgdHlwZXMgKG9wYXF1ZSwgdHJhbnNsdWNlbnQsIGJsZW5kKVxuICAgKiBhbmQgbWFuYWdlcyBWUi9ub24tVlIgcmVuZGVyaW5nIG1vZGVzLlxuICAgKlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlVWlkcyAtIEFycmF5IG9mIHByaW1pdGl2ZSBVSURzIHRvIHJlbmRlclxuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFRoZSByZW5kZXIgcGFzcyBjb25maWd1cmF0aW9uXG4gICAqIEBwYXJhbSByZW5kZXJQYXNzVGlja0NvdW50IC0gQ3VycmVudCB0aWNrIGNvdW50IGZvciB0aGUgcmVuZGVyIHBhc3NcbiAgICogQHBhcmFtIGRpc3BsYXlJZHggLSBUaGUgaW5kZXggb2YgdGhlIGRpc3BsYXkgdG8gcmVuZGVyIHRvXG4gICAqIEByZXR1cm5zIHRydWUgaWYgYW55IHByaW1pdGl2ZXMgd2VyZSBzdWNjZXNzZnVsbHkgcmVuZGVyZWQsIGZhbHNlIG90aGVyd2lzZVxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBwcm9jZXNzZXMgcHJpbWl0aXZlcyBpbiB0aGUgZm9sbG93aW5nIG9yZGVyOlxuICAgKiAxLiBPcGFxdWUgcHJpbWl0aXZlcyAoYmFjay10by1mcm9udCBmb3IgZGVwdGggb3B0aW1pemF0aW9uKVxuICAgKiAyLiBUcmFuc2x1Y2VudCBwcmltaXRpdmVzIChmcm9udC10by1iYWNrIGZvciBwcm9wZXIgYmxlbmRpbmcpXG4gICAqIDMuIEJsZW5kIHByaW1pdGl2ZXMgd2l0aCBaLXdyaXRlIGVuYWJsZWRcbiAgICogNC4gQmxlbmQgcHJpbWl0aXZlcyB3aXRob3V0IFotd3JpdGVcbiAgICpcbiAgICogVGhlIG1ldGhvZCBhbHNvIGhhbmRsZXMgYnVmZmVyLWxlc3MgcmVuZGVyaW5nIG1vZGUgZm9yIHNwZWNpYWwgY2FzZXNcbiAgICogYW5kIG1hbmFnZXMgZGVwdGggbWFzayBzZXR0aW5ncyBmb3IgZGlmZmVyZW50IHByaW1pdGl2ZSB0eXBlcy5cbiAgICovXG4gIGNvbW1vbl8kcmVuZGVyKFxuICAgIHByaW1pdGl2ZVVpZHM6IFByaW1pdGl2ZVVJRFtdLFxuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsXG4gICAgcmVuZGVyUGFzc1RpY2tDb3VudDogQ291bnQsXG4gICAgX2Rpc3BsYXlJZHg6IEluZGV4XG4gICkge1xuICAgIGlmICh0eXBlb2Ygc3BlY3RvciAhPT0gJ3VuZGVmaW5lZCcpIHtcbiAgICAgIHNwZWN0b3Iuc2V0TWFya2VyKCd8ICB8ICBXZWJHTDI6Y29tbW9uXyRyZW5kZXIjJyk7XG4gICAgfVxuICAgIGNvbnN0IGdsdyA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuY3VycmVudFdlYkdMQ29udGV4dFdyYXBwZXIhO1xuICAgIGNvbnN0IGdsID0gZ2x3LmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuXG4gICAgY29uc3QgaXNWUk1haW5QYXNzID0gV2ViR0xTdHJhdGVneUNvbW1vbk1ldGhvZC5pc1ZyTWFpblBhc3ModGhpcy5fX2VuZ2luZSwgcmVuZGVyUGFzcyk7XG4gICAgY29uc3QgZGlzcGxheUNvdW50ID0gV2ViR0xTdHJhdGVneUNvbW1vbk1ldGhvZC5nZXREaXNwbGF5Q291bnQoaXNWUk1haW5QYXNzLCB0aGlzLl9fZW5naW5lLl93ZWJYUlN5c3RlbUlmRW5hYmxlZCk7XG4gICAgLy8gVGhlIHNvcnQgcHVibGlzaGVzIHRoZSBwcmltaXRpdmVzIGluIHRoZSBzYW1lIG9yZGVyIGFzIHRoZWlyIHVpZHMsIHNvIHRoZSBob3QgbG9vcHMgY2FuXG4gICAgLy8gc2tpcCBhIHJlcG9zaXRvcnkgbG9va3VwIHBlciBwcmltaXRpdmUuIFRoZSBjaGVjayBrZWVwcyB0aGlzIHZhbGlkIGZvciBjYWxsZXJzIHRoYXQgcGFzc1xuICAgIC8vIGFub3RoZXIgYXJyYXkgKGUuZy4gYSBjbG9uZWQgcmVuZGVyIHBhc3MpLlxuICAgIGNvbnN0IHByaW1pdGl2ZXMgPSByZW5kZXJQYXNzLl9sYXN0UHJpbWl0aXZlVWlkcyA9PT0gcHJpbWl0aXZlVWlkcyA/IHJlbmRlclBhc3MuX2xhc3RQcmltaXRpdmVzIDogbnVsbDtcblxuICAgIGlmIChyZW5kZXJQYXNzLmlzQnVmZmVyTGVzc1JlbmRlcmluZ01vZGUoKSkge1xuICAgICAgdGhpcy5fX2RyYXdlci5yZW5kZXJXaXRob3V0QnVmZmVycyhnbCwgcmVuZGVyUGFzcywgaXNWUk1haW5QYXNzKTtcbiAgICAgIGdsLmRlcHRoTWFzayh0cnVlKTtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cblxuICAgIHRoaXMuX191cGxvYWRlci51cGxvYWRJbnN0YW5jZVRhYmxlcyhwcmltaXRpdmVVaWRzLCByZW5kZXJQYXNzLCBwcmltaXRpdmVzKTtcblxuICAgIGxldCByZW5kZXJlZFNvbWV0aGluZyA9IGZhbHNlO1xuXG4gICAgLy8gRm9yIG9wYXF1ZSBwcmltaXRpdmVzXG4gICAgaWYgKHJlbmRlclBhc3MuX3RvUmVuZGVyT3BhcXVlUHJpbWl0aXZlcykge1xuICAgICAgaWYgKCFyZW5kZXJQYXNzLmRlcHRoV3JpdGVNYXNrKSB7XG4gICAgICAgIGdsLmRlcHRoTWFzayhmYWxzZSk7XG4gICAgICB9XG4gICAgICAvLyBEcmF3aW5nIGZyb20gdGhlIG5lYXJlc3Qgb2JqZWN0XG4gICAgICByZW5kZXJlZFNvbWV0aGluZyA9XG4gICAgICAgIHRoaXMuX19iYXRjaFJlbmRlcmVyLnJlbmRlckJ1Y2tldChcbiAgICAgICAgICBwcmltaXRpdmVVaWRzLFxuICAgICAgICAgIHByaW1pdGl2ZXMsXG4gICAgICAgICAgcmVuZGVyUGFzcy5fbGFzdE9wYXF1ZUluZGV4LFxuICAgICAgICAgIDAsXG4gICAgICAgICAgLTEsXG4gICAgICAgICAgZ2x3LFxuICAgICAgICAgIHJlbmRlclBhc3MsXG4gICAgICAgICAgaXNWUk1haW5QYXNzLFxuICAgICAgICAgIGRpc3BsYXlDb3VudFxuICAgICAgICApIHx8IHJlbmRlcmVkU29tZXRoaW5nO1xuICAgIH1cblxuICAgIGlmIChyZW5kZXJQYXNzLl90b1JlbmRlclRyYW5zbHVjZW50UHJpbWl0aXZlcykge1xuICAgICAgLy8gRHJhdyBUcmFuc2x1Y2VudCBwcmltaXRpdmVzXG4gICAgICByZW5kZXJlZFNvbWV0aGluZyA9XG4gICAgICAgIHRoaXMuX19iYXRjaFJlbmRlcmVyLnJlbmRlckJ1Y2tldChcbiAgICAgICAgICBwcmltaXRpdmVVaWRzLFxuICAgICAgICAgIHByaW1pdGl2ZXMsXG4gICAgICAgICAgcmVuZGVyUGFzcy5fbGFzdE9wYXF1ZUluZGV4ICsgMSxcbiAgICAgICAgICByZW5kZXJQYXNzLl9sYXN0VHJhbnNsdWNlbnRJbmRleCxcbiAgICAgICAgICAxLFxuICAgICAgICAgIGdsdyxcbiAgICAgICAgICByZW5kZXJQYXNzLFxuICAgICAgICAgIGlzVlJNYWluUGFzcyxcbiAgICAgICAgICBkaXNwbGF5Q291bnRcbiAgICAgICAgKSB8fCByZW5kZXJlZFNvbWV0aGluZztcbiAgICB9XG5cbiAgICBpZiAocmVuZGVyUGFzcy5fdG9SZW5kZXJCbGVuZFdpdGhaV3JpdGVQcmltaXRpdmVzKSB7XG4gICAgICAvLyBEcmF3IEJsZW5kIHByaW1pdGl2ZXMgd2l0aCBaV3JpdGVcbiAgICAgIHJlbmRlcmVkU29tZXRoaW5nID1cbiAgICAgICAgdGhpcy5fX2JhdGNoUmVuZGVyZXIucmVuZGVyQnVja2V0KFxuICAgICAgICAgIHByaW1pdGl2ZVVpZHMsXG4gICAgICAgICAgcHJpbWl0aXZlcyxcbiAgICAgICAgICByZW5kZXJQYXNzLl9sYXN0VHJhbnNsdWNlbnRJbmRleCArIDEsXG4gICAgICAgICAgcmVuZGVyUGFzcy5fbGFzdEJsZW5kV2l0aFpXcml0ZUluZGV4LFxuICAgICAgICAgIDEsXG4gICAgICAgICAgZ2x3LFxuICAgICAgICAgIHJlbmRlclBhc3MsXG4gICAgICAgICAgaXNWUk1haW5QYXNzLFxuICAgICAgICAgIGRpc3BsYXlDb3VudFxuICAgICAgICApIHx8IHJlbmRlcmVkU29tZXRoaW5nO1xuICAgIH1cblxuICAgIGlmIChyZW5kZXJQYXNzLl90b1JlbmRlckJsZW5kV2l0aG91dFpXcml0ZVByaW1pdGl2ZXMpIHtcbiAgICAgIC8vIGRpc2FibGUgZGVwdGggd3JpdGUgZm9yIGJsZW5kIHByaW1pdGl2ZXNcbiAgICAgIGdsLmRlcHRoTWFzayhmYWxzZSk7XG5cbiAgICAgIC8vIERyYXcgQmxlbmQgcHJpbWl0aXZlcyB3aXRob3V0IFpXcml0ZVxuICAgICAgcmVuZGVyZWRTb21ldGhpbmcgPVxuICAgICAgICB0aGlzLl9fYmF0Y2hSZW5kZXJlci5yZW5kZXJCdWNrZXQoXG4gICAgICAgICAgcHJpbWl0aXZlVWlkcyxcbiAgICAgICAgICBwcmltaXRpdmVzLFxuICAgICAgICAgIHJlbmRlclBhc3MuX2xhc3RCbGVuZFdpdGhaV3JpdGVJbmRleCArIDEsXG4gICAgICAgICAgcmVuZGVyUGFzcy5fbGFzdEJsZW5kV2l0aG91dFpXcml0ZUluZGV4LFxuICAgICAgICAgIDEsXG4gICAgICAgICAgZ2x3LFxuICAgICAgICAgIHJlbmRlclBhc3MsXG4gICAgICAgICAgaXNWUk1haW5QYXNzLFxuICAgICAgICAgIGRpc3BsYXlDb3VudFxuICAgICAgICApIHx8IHJlbmRlcmVkU29tZXRoaW5nO1xuICAgIH1cblxuICAgIGdsLmRlcHRoTWFzayh0cnVlKTtcblxuICAgIC8vIERyYXdzIGxlYXZlIHRoZWlyIFZBTyBib3VuZCAoc2VlIFdlYkdMU3RyYXRlZ3lNZXNoRHJhd2VyLnJlbmRlcklubmVyKSwgc28gZGV0YWNoIG9uY2UgcGVyIHBhc3MgdG8ga2VlcCB0aGUgVkFPIHN0YXRlXG4gICAgLy8gaXNvbGF0ZWQgZnJvbSBleHRlcm5hbCByZW5kZXJlcnMgKGUuZy4gRWZmZWtzZWVyKSBhbmQgZnJvbSBvdGhlciBwYXNzZXMuXG4gICAgdGhpcy5kZXR0YWNoVmVydGV4RGF0YShnbHcpO1xuXG4gICAgdGhpcy5fX2xhc3RSZW5kZXJQYXNzVGlja0NvdW50ID0gcmVuZGVyUGFzc1RpY2tDb3VudDtcblxuICAgIC8vIHRoaXMuX193ZWJnbFJlc291cmNlUmVwb3NpdG9yeS51bmJpbmRUZXh0dXJlU2FtcGxlcnMoKTtcblxuICAgIHJldHVybiByZW5kZXJlZFNvbWV0aGluZztcbiAgfVxuXG4gIC8qKlxuICAgKiBEZXN0cm95cyBhbGwgR1BVIHJlc291cmNlcyBoZWxkIGJ5IHRoaXMgc3RyYXRlZ3kuXG4gICAqIFNob3VsZCBiZSBjYWxsZWQgd2hlbiB0aGUgZW5naW5lIGlzIGJlaW5nIGRlc3Ryb3llZC5cbiAgICovXG4gIGRlc3Ryb3koKTogdm9pZCB7XG4gICAgdGhpcy5fX3VwbG9hZGVyLmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fbW9ycGhVbmlmb3JtQnVmZmVycy5kZXN0cm95KCk7XG4gIH1cblxuICAvLyAkcmVuZGVyKCk6IHZvaWQge31cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBQSxTQUFTLDBCQUEwQjtBQUNuQyxTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLHVDQUF1QztBQUNoRCxTQUFTLHNCQUFzQjtBQUMvQixTQUFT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N0MsMEJBQ0UsS0FBS0EsR0FBZ0I7QUFBQSxRQUNuQjtBQUFBLFFBQ0E7QUFBQSxRQUNBLFdBQVcsbUJBQW1CO0FBQUEsUUFDOUIsV0FBVztBQUFBLFFBQ1g7QUFBQSxRQUNBO0FBQUEsUUFDQTtBQUFBLFFBQ0E7QUFBQSxRQUNBO0FBQUEsTUFDRixLQUFLO0FBQUEsSUFDVDtBQUVBLFFBQUksV0FBVyxvQ0FBb0M7QUFFakQsMEJBQ0UsS0FBS0EsR0FBZ0I7QUFBQSxRQUNuQjtBQUFBLFFBQ0E7QUFBQSxRQUNBLFdBQVcsd0JBQXdCO0FBQUEsUUFDbkMsV0FBVztBQUFBLFFBQ1g7QUFBQSxRQUNBO0FBQUEsUUFDQTtBQUFBLFFBQ0E7QUFBQSxRQUNBO0FBQUEsTUFDRixLQUFLO0FBQUEsSUFDVDtBQUVBLFFBQUksV0FBVyx1Q0FBdUM7QUFFcEQsU0FBRyxVQUFVLEtBQUs7QUFHbEIsMEJBQ0UsS0FBS0EsR0FBZ0I7QUFBQSxRQUNuQjtBQUFBLFFBQ0E7QUFBQSxRQUNBLFdBQVcsNEJBQTRCO0FBQUEsUUFDdkMsV0FBVztBQUFBLFFBQ1g7QUFBQSxRQUNBO0FBQUEsUUFDQTtBQUFBLFFBQ0E7QUFBQSxRQUNBO0FBQUEsTUFDRixLQUFLO0FBQUEsSUFDVDtBQUVBLE9BQUcsVUFBVSxJQUFJO0FBSWpCLFNBQUssa0JBQWtCLEdBQUc7QUFFMUIsU0FBS2QsS0FBNEI7QUFJakMsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsVUFBZ0I7QUFDZCxTQUFLVyxHQUFXLFFBQVE7QUFDeEIsU0FBS0QsR0FBc0IsUUFBUTtBQUFBLEVBQ3JDO0FBQUE7QUFHRjsiLAogICJuYW1lcyI6IFsiX19sYXN0UmVuZGVyUGFzc1RpY2tDb3VudCIsICJfX2xhc3RNYXRlcmlhbHNVcGRhdGVDb3VudCIsICJfX2xhc3RMaWdodENsdXN0ZXJEYXRhVmVyc2lvbiIsICJfX2xhc3RMaWdodENvbXBvbmVudHNVcGRhdGVDb3VudCIsICJfX2xhc3RHcHVJbnN0YW5jZURhdGFWZXJzaW9uIiwgIl9fbGFzdFRyYW5zZm9ybUNvbXBvbmVudHNVcGRhdGVDb3VudCIsICJfX2xhc3RTY2VuZUdyYXBoQ29tcG9uZW50c1VwZGF0ZUNvdW50IiwgIl9fbGFzdENhbWVyYUNvbXBvbmVudHNVcGRhdGVDb3VudCIsICJfX2xhc3RDYW1lcmFDb250cm9sbGVyQ29tcG9uZW50c1VwZGF0ZUNvdW50IiwgIl9fZW5naW5lIiwgIl9fbW9ycGhVbmlmb3JtQnVmZmVycyIsICJfX3VwbG9hZGVyIiwgIl9fZHJhd2VyIiwgIl9fbGlnaHRDb21wb25lbnRzIiwgIl9fYmF0Y2hSZW5kZXJlciJdCn0K
