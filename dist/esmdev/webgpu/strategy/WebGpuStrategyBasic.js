// src/webgpu/strategy/WebGpuStrategyBasic.ts
import { AnimationComponent } from "../../foundation/components/Animation/AnimationComponent.js";
import { BlendShapeComponent } from "../../foundation/components/BlendShape/BlendShapeComponent.js";
import { CameraComponent } from "../../foundation/components/Camera/CameraComponent.js";
import { _getCameraControllerUpdateCount } from "../../foundation/components/CameraController/CameraControllerUpdateCount.js";
import { LightComponent } from "../../foundation/components/Light/LightComponent.js";
import { MeshComponent } from "../../foundation/components/Mesh/MeshComponent.js";
import { SceneGraphComponent } from "../../foundation/components/SceneGraph/SceneGraphComponent.js";
import { TransformComponent } from "../../foundation/components/Transform/TransformComponent.js";
import { AlphaMode } from "../../foundation/definitions/AlphaMode.js";
import { ShaderType } from "../../foundation/definitions/ShaderType.js";
import { Primitive } from "../../foundation/geometry/Primitive.js";
import { Logger } from "../../foundation/misc/Logger.js";
import { isSkipDrawing } from "../../foundation/renderer/RenderingCommonMethods.js";
import { getWgslGlobalPropertyAccessor, getWgslMaterialPropertyAccessor } from "../buffers/ShaderPropertyAccessorWGSL.js";
import { _createWebGpuShaderProgram } from "../pipelines/WebGpuShaderProgramBuilder.js";
import {
  getMorphedPositionGetter,
  getVertexShaderMethodDefinitions_storageBuffer
} from "../pipelines/WebGpuVertexShaderDefinitions.js";
import { WebGpuStrategyStorage } from "./WebGpuStrategyStorage.js";
var WebGpuStrategyBasic = class _WebGpuStrategyBasic {
  constructor(engine) {
    this.YF = -1;
    this.ZF = -1;
    this.Mc = -1;
    this._F = -1;
    this.Lc = -1;
    this.$F = -1;
    this.DB = -1;
    this.Nc = -1;
    this.eD = -1;
    this.fD = -1;
    this.iD = -1;
    this.c = engine;
    this.gL = new WebGpuStrategyStorage(engine);
  }
  /**
   * Gets the singleton instance of WebGpuStrategyBasic.
   * Creates a new instance if none exists.
   *
   * @returns The singleton instance of WebGpuStrategyBasic
   */
  static init(engine) {
    return new _WebGpuStrategyBasic(engine);
  }
  /**
   * Generates vertex shader method definitions for storage buffer access.
   * These methods provide standardized access to transform matrices, visibility flags,
   * and morphing functionality in vertex shaders.
   *
   * @returns WGSL shader code containing helper functions for storage buffer access
   */
  static getVertexShaderMethodDefinitions_storageBuffer(engine, shaderType) {
    return getVertexShaderMethodDefinitions_storageBuffer(engine, shaderType);
  }
  /**
   * Loads and prepares a mesh component for rendering.
   * Sets up vertex buffer objects (VBO) and vertex array objects (VAO) if not already done.
   *
   * @param meshComponent - The mesh component to load
   * @returns True if the mesh was successfully loaded, false if the mesh is null
   */
  $load(meshComponent) {
    const mesh = meshComponent.mesh;
    if (mesh == null) {
      return false;
    }
    if (!mesh.isSetUpDone()) {
      mesh._updateVBOAndVAO();
    }
    return true;
  }
  /**
   * Performs common loading operations required for the WebGPU strategy.
   * Initializes morph target arrays and updates blend shape storage buffers when needed.
   */
  common_$load() {
    this.gL.initMorphUniformBuffers();
  }
  /**
   * Sets up shader programs for all primitives in the given mesh component.
   * Iterates through all primitives and ensures their materials have proper shader programs.
   *
   * @param meshComponent - The mesh component containing primitives to setup
   */
  kL(meshComponent) {
    if (meshComponent.mesh == null) {
      MeshComponent.alertNoMeshSet(meshComponent);
      return;
    }
    const primitiveNum = meshComponent.mesh.getPrimitiveNumber();
    for (let i = 0; i < primitiveNum; i++) {
      const primitive = meshComponent.mesh.getPrimitiveAt(i);
      const material = primitive.material;
      this._setupShaderProgram(material, primitive);
    }
  }
  /**
   * Sets up a shader program for a specific material and primitive combination.
   * Handles shader compilation errors by falling back to backup materials when necessary.
   *
   * @param material - The material to setup the shader for
   * @param primitive - The primitive that will use this material
   */
  _setupShaderProgram(material, primitive) {
    if (material == null) {
      return;
    }
    if (material.isShaderProgramReady(primitive)) {
      return;
    }
    try {
      this.setupShaderForMaterial(
        material,
        primitive,
        getVertexShaderMethodDefinitions_storageBuffer(this.c, ShaderType.VertexShader),
        getVertexShaderMethodDefinitions_storageBuffer(this.c, ShaderType.PixelShader),
        getWgslGlobalPropertyAccessor,
        getWgslMaterialPropertyAccessor,
        getMorphedPositionGetter(this.c)
      );
      primitive._backupMaterial();
    } catch (e) {
      Logger.default.error(e);
      primitive._restoreMaterial();
      this.setupShaderForMaterial(
        primitive.material,
        primitive,
        getVertexShaderMethodDefinitions_storageBuffer(this.c, ShaderType.VertexShader),
        getVertexShaderMethodDefinitions_storageBuffer(this.c, ShaderType.PixelShader),
        getWgslGlobalPropertyAccessor,
        getWgslMaterialPropertyAccessor,
        getMorphedPositionGetter(this.c)
      );
    }
  }
  /**
   * Sets up shader programs for materials using the WebGPU rendering strategy.
   * This method orchestrates the shader compilation process by providing the necessary
   * method definitions and property setters.
   *
   * @param material - The material to create shader programs for
   * @param primitive - The primitive geometry that will use this material
   * @param vertexShaderMethodDefinitionsForVertexShader - WGSL code containing vertex shader helper methods
   * @param vertexShaderMethodDefinitionsForPixelShader - WGSL code containing pixel shader helper methods
   * @param propertySetter - Function to generate property accessor methods
   */
  setupShaderForMaterial(material, primitive, vertexShaderMethodDefinitionsForVertexShader, vertexShaderMethodDefinitionsForPixelShader, propertySetterOfGlobalDataRepository, propertySetterOfMaterial, morphedPositionGetter) {
    const programUid = _createWebGpuShaderProgram(
      this.c,
      material,
      primitive,
      vertexShaderMethodDefinitionsForVertexShader,
      vertexShaderMethodDefinitionsForPixelShader,
      propertySetterOfGlobalDataRepository,
      propertySetterOfMaterial,
      morphedPositionGetter
    );
    material._registerShaderProgram(primitive, programUid);
  }
  /**
   * Performs pre-rendering operations required before drawing.
   * Updates storage buffers when components have been modified and handles morph target updates.
   * This method should be called once per frame before any rendering operations.
   */
  prerender() {
    if (AnimationComponent.getIsAnimating(this.c) || TransformComponent.getUpdateCount(this.c) !== this.Lc || SceneGraphComponent.getUpdateCount(this.c) !== this.$F || CameraComponent.getCurrentCameraUpdateCount(this.c) !== this.DB || _getCameraControllerUpdateCount(this.c) !== this.Nc || this.c.materialRepository.stateVersion !== this.YF || this.c.lightClusterSystem.dataVersion !== this.ZF || LightComponent.getUpdateCount(this.c) !== this.Mc || this.c._gpuInstanceDataVersion !== this._F) {
      const isStorageBufferRecreated = this.gL.createAndUpdateStorageBuffer();
      this.c.webGpuResourceRepository._markGpuCullingInputsDirty();
      const lightClusterDataVersion = this.c.lightClusterSystem.dataVersion;
      this.gL.updateLightClusters(lightClusterDataVersion, isStorageBufferRecreated);
      this.Lc = TransformComponent.getUpdateCount(this.c);
      this.$F = SceneGraphComponent.getUpdateCount(this.c);
      this.DB = CameraComponent.getCurrentCameraUpdateCount(this.c);
      this.Nc = _getCameraControllerUpdateCount(this.c);
      this.YF = this.c.materialRepository.stateVersion;
      this.ZF = this.c.lightClusterSystem.dataVersion;
      this.Mc = LightComponent.getUpdateCount(this.c);
      this._F = this.c._gpuInstanceDataVersion;
    }
    const morphMaxIndex = Primitive.getPrimitiveCountHasMorph();
    if (morphMaxIndex !== this.fD) {
      this.gL.createOrUpdateStorageBlendShapeBuffer();
      this.fD = morphMaxIndex;
      this.c.webGpuResourceRepository._markGpuCullingInputsDirty();
    }
    if (BlendShapeComponent.updateCount !== this.eD || BlendShapeComponent.getCountOfBlendShapeComponents(this.c) !== this.iD) {
      this.gL.updateMorphWeightsUniformBuffer();
      this.c.webGpuResourceRepository._markGpuCullingInputsDirty();
      this.eD = BlendShapeComponent.updateCount;
      this.iD = BlendShapeComponent.getCountOfBlendShapeComponents(this.c);
      this.c.materialRepository._makeShaderInvalidateToMorphMaterials();
    } else {
      this.gL.settlePreviousMorphWeights();
    }
  }
  /**
   * Main rendering method that draws all primitives in the specified render pass.
   * Handles different primitive types (opaque, translucent, blend) with appropriate depth writing settings.
   *
   * @param primitiveUids - Array of primitive UIDs to render, sorted by rendering order
   * @param renderPass - The render pass configuration containing rendering settings
   * @param renderPassTickCount - Current tick count for animation and timing purposes
   * @param displayIdx - The index of the display to render to
   * @returns True if any primitives were successfully rendered
   */
  common_$render(primitiveUids, renderPass, _renderPassTickCount, displayIdx) {
    if (renderPass.isBufferLessRenderingMode()) {
      this.iL(renderPass, displayIdx);
      return true;
    }
    let renderedSomething = false;
    const isZWrite = renderPass.isDepthTest && renderPass.depthWriteMask;
    const useDepthPrepass = this.jL(renderPass);
    if (useDepthPrepass) {
      for (let i = renderPass._lastOpaqueIndex; i >= 0; i--) {
        this.renderInner(primitiveUids[i], renderPass, true, displayIdx, { depthOnly: true });
      }
    }
    if (renderPass._toRenderOpaquePrimitives) {
      for (let i = renderPass._lastOpaqueIndex; i >= 0; i--) {
        const primitiveUid = primitiveUids[i];
        const rendered = this.renderInner(primitiveUid, renderPass, isZWrite, displayIdx, {
          allowEqualDepth: useDepthPrepass
        });
        renderedSomething || (renderedSomething = rendered);
      }
    }
    if (renderPass._toRenderTranslucentPrimitives) {
      for (let i = renderPass._lastOpaqueIndex + 1; i <= renderPass._lastTranslucentIndex; i++) {
        const primitiveUid = primitiveUids[i];
        const rendered = this.renderInner(primitiveUid, renderPass, isZWrite, displayIdx);
        renderedSomething || (renderedSomething = rendered);
      }
    }
    if (renderPass._toRenderBlendWithZWritePrimitives) {
      for (let i = renderPass._lastTranslucentIndex + 1; i <= renderPass._lastBlendWithZWriteIndex; i++) {
        const primitiveUid = primitiveUids[i];
        const rendered = this.renderInner(primitiveUid, renderPass, isZWrite, displayIdx);
        renderedSomething || (renderedSomething = rendered);
      }
    }
    if (renderPass._toRenderBlendWithoutZWritePrimitives) {
      for (let i = renderPass._lastBlendWithZWriteIndex + 1; i <= renderPass._lastBlendWithoutZWriteIndex; i++) {
        const primitiveUid = primitiveUids[i];
        const rendered = this.renderInner(primitiveUid, renderPass, false, displayIdx);
        renderedSomething || (renderedSomething = rendered);
      }
    }
    return renderedSomething;
  }
  /**
   * Renders primitives without using vertex/index buffers.
   * This is used for special rendering modes like full-screen effects or procedural geometry.
   *
   * @param renderPass - The render pass containing the material and rendering configuration
   * @param displayIdx - The index of the display to render to (the eye in stereo VR)
   */
  iL(renderPass, displayIdx) {
    var _a;
    const material = renderPass.material;
    const primitive = renderPass._dummyPrimitiveForBufferLessRendering;
    this._setupShaderProgram(material, primitive);
    const webGpuResourceRepository = this.c.webGpuResourceRepository;
    const webxrSystem = this.c._webXRSystemIfEnabled;
    const isVRMainPass = ((_a = webxrSystem == null ? void 0 : webxrSystem.isWebXRMode) != null ? _a : false) && renderPass.isVrRendering;
    const cameraSID = this.hL(renderPass, displayIdx, isVRMainPass);
    webGpuResourceRepository.setDrawParameters(material.materialSID, cameraSID, 0, 0);
    const isZWrite = renderPass.isDepthTest && renderPass.depthWriteMask;
    webGpuResourceRepository.draw(this.c, primitive, material, renderPass, cameraSID, isZWrite, displayIdx);
  }
  /**
   * Whether the depth prepass can run for the render pass: it must be enabled, draw the scene itself (render passes
   * with a material override such as shadow maps and post effects are excluded), and write depth.
   */
  jL(renderPass) {
    const framebuffer = renderPass.getFramebuffer();
    return this.c.config.isDepthPrepassEnabled && renderPass.material == null && renderPass.isDepthTest && renderPass.depthWriteMask && (framebuffer == null || framebuffer.depthAttachment != null) && renderPass._toRenderOpaquePrimitives && renderPass._lastOpaqueIndex >= 0;
  }
  /**
   * Renders a single primitive with the specified material and render settings.
   * Handles shader setup, uniform buffer updates, and the actual draw call.
   *
   * @param primitiveUid - Unique identifier of the primitive to render
   * @param renderPass - Render pass containing rendering configuration
   * @param zWrite - Whether to enable depth buffer writing
   * @param displayIdx - The index of the display to render to
   * @returns True if the primitive was successfully rendered
   */
  renderInner(primitiveUid, renderPass, zWrite, displayIdx, options = {}) {
    var _a, _b;
    if (primitiveUid === -1) {
      return false;
    }
    const primitive = Primitive.getPrimitive(primitiveUid);
    if (primitive == null) {
      return false;
    }
    const material = renderPass.getAppropriateMaterial(primitive);
    this._setupShaderProgram(material, primitive);
    if (isSkipDrawing(material, primitive)) {
      return false;
    }
    if (options.depthOnly && (material.alphaMode === AlphaMode.Mask || material.alphaToCoverage || material.isShaderDefine("RN_USE_WIREFRAME"))) {
      return false;
    }
    const webGpuResourceRepository = this.c.webGpuResourceRepository;
    const webxrSystem = this.c._webXRSystemIfEnabled;
    const cameraSID = this.hL(
      renderPass,
      displayIdx,
      ((_a = webxrSystem == null ? void 0 : webxrSystem.isWebXRMode) != null ? _a : false) && renderPass.isVrRendering
    );
    const primitiveIdxHasMorph = (_b = Primitive.getPrimitiveIdxHasMorph(primitive.primitiveUid)) != null ? _b : 0;
    webGpuResourceRepository.setDrawParameters(
      material.materialSID,
      cameraSID,
      primitiveIdxHasMorph,
      primitive.targets.length
    );
    webGpuResourceRepository.draw(
      this.c,
      primitive,
      material,
      renderPass,
      cameraSID,
      zWrite,
      displayIdx,
      options
    );
    return true;
  }
  /**
   * Determines the appropriate camera component SID for the current rendering context.
   * Handles both VR and non-VR rendering scenarios, including multi-view stereo rendering.
   *
   * @param renderPass - The current render pass
   * @param displayIdx - Display index for stereo rendering (0 for left eye, 1 for right eye)
   * @param isVRMainPass - Whether this is a VR main rendering pass
   * @returns The component SID of the appropriate camera, or -1 if no camera is available
   */
  hL(renderPass, displayIdx, isVRMainPass) {
    if (isVRMainPass) {
      const webxrSystem = this.c._webXRSystemIfEnabled;
      let cameraComponentSid = -1;
      if (webxrSystem == null ? void 0 : webxrSystem.isWebXRMode) {
        if (webxrSystem.isMultiView()) {
          cameraComponentSid = webxrSystem._getCameraComponentSIDAt(0);
        } else {
          cameraComponentSid = webxrSystem._getCameraComponentSIDAt(displayIdx);
        }
      }
      return cameraComponentSid;
    }
    let cameraComponent = renderPass.cameraComponent;
    if (cameraComponent == null) {
      cameraComponent = this.c.componentRepository.getComponent(
        CameraComponent,
        CameraComponent.getCurrent(this.c)
      );
    }
    if (cameraComponent) {
      return cameraComponent.componentSID;
    }
    return -1;
  }
  /**
   * Destroys all GPU resources held by this strategy.
   * Should be called when the engine is being destroyed.
   */
  destroy() {
    this.gL.destroy();
    this.c.webGpuResourceRepository._destroyGpuCulling();
  }
};
export {
  WebGpuStrategyBasic
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdwdS9zdHJhdGVneS9XZWJHcHVTdHJhdGVneUJhc2ljLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgeyBBbmltYXRpb25Db21wb25lbnQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvQW5pbWF0aW9uL0FuaW1hdGlvbkNvbXBvbmVudCc7XG5pbXBvcnQgeyBCbGVuZFNoYXBlQ29tcG9uZW50IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL0JsZW5kU2hhcGUvQmxlbmRTaGFwZUNvbXBvbmVudCc7XG5pbXBvcnQgeyBDYW1lcmFDb21wb25lbnQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvQ2FtZXJhL0NhbWVyYUNvbXBvbmVudCc7XG5pbXBvcnQgeyBfZ2V0Q2FtZXJhQ29udHJvbGxlclVwZGF0ZUNvdW50IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL0NhbWVyYUNvbnRyb2xsZXIvQ2FtZXJhQ29udHJvbGxlclVwZGF0ZUNvdW50JztcbmltcG9ydCB7IExpZ2h0Q29tcG9uZW50IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL0xpZ2h0L0xpZ2h0Q29tcG9uZW50JztcbmltcG9ydCB7IE1lc2hDb21wb25lbnQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvTWVzaC9NZXNoQ29tcG9uZW50JztcbmltcG9ydCB7IFNjZW5lR3JhcGhDb21wb25lbnQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvU2NlbmVHcmFwaC9TY2VuZUdyYXBoQ29tcG9uZW50JztcbmltcG9ydCB7IFRyYW5zZm9ybUNvbXBvbmVudCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9UcmFuc2Zvcm0vVHJhbnNmb3JtQ29tcG9uZW50JztcbmltcG9ydCB7IEFscGhhTW9kZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvQWxwaGFNb2RlJztcbmltcG9ydCB0eXBlIHtcbiAgZ2V0U2hhZGVyUHJvcGVydHlGdW5jT2ZHbG9iYWxEYXRhUmVwb3NpdG9yeSxcbiAgZ2V0U2hhZGVyUHJvcGVydHlGdW5jT2ZNYXRlcmlhbCxcbn0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9TaGFkZXJTZW1hbnRpY3MnO1xuaW1wb3J0IHsgU2hhZGVyVHlwZSwgdHlwZSBTaGFkZXJUeXBlRW51bSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvU2hhZGVyVHlwZSc7XG5pbXBvcnQgeyBQcmltaXRpdmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgdHlwZSB7IE1hdGVyaWFsIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9tYXRlcmlhbHMvY29yZS9NYXRlcmlhbCc7XG5pbXBvcnQgeyBMb2dnZXIgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL21pc2MvTG9nZ2VyJztcbmltcG9ydCB0eXBlIHsgQ0dBUElTdHJhdGVneSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvQ0dBUElTdHJhdGVneSc7XG5pbXBvcnQgeyBpc1NraXBEcmF3aW5nIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9yZW5kZXJlci9SZW5kZXJpbmdDb21tb25NZXRob2RzJztcbmltcG9ydCB0eXBlIHsgUmVuZGVyUGFzcyB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvUmVuZGVyUGFzcyc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgdHlwZSB7IENvdW50LCBJbmRleCwgUHJpbWl0aXZlVUlEIH0gZnJvbSAnLi4vLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHsgZ2V0V2dzbEdsb2JhbFByb3BlcnR5QWNjZXNzb3IsIGdldFdnc2xNYXRlcmlhbFByb3BlcnR5QWNjZXNzb3IgfSBmcm9tICcuLi9idWZmZXJzL1NoYWRlclByb3BlcnR5QWNjZXNzb3JXR1NMJztcbmltcG9ydCB7IF9jcmVhdGVXZWJHcHVTaGFkZXJQcm9ncmFtIH0gZnJvbSAnLi4vcGlwZWxpbmVzL1dlYkdwdVNoYWRlclByb2dyYW1CdWlsZGVyJztcbmltcG9ydCB7XG4gIGdldE1vcnBoZWRQb3NpdGlvbkdldHRlcixcbiAgZ2V0VmVydGV4U2hhZGVyTWV0aG9kRGVmaW5pdGlvbnNfc3RvcmFnZUJ1ZmZlcixcbn0gZnJvbSAnLi4vcGlwZWxpbmVzL1dlYkdwdVZlcnRleFNoYWRlckRlZmluaXRpb25zJztcbmltcG9ydCB7IFdlYkdwdVN0cmF0ZWd5U3RvcmFnZSB9IGZyb20gJy4vV2ViR3B1U3RyYXRlZ3lTdG9yYWdlJztcblxuLyoqXG4gKiBCYXNpYyBXZWJHUFUgcmVuZGVyaW5nIHN0cmF0ZWd5IGltcGxlbWVudGF0aW9uIHRoYXQgaGFuZGxlcyBtZXNoIHJlbmRlcmluZyxcbiAqIHN0b3JhZ2UgYnVmZmVyIG1hbmFnZW1lbnQsIGFuZCBzaGFkZXIgcHJvZ3JhbSBzZXR1cCBmb3IgV2ViR1BVLWJhc2VkIHJlbmRlcmluZyBwaXBlbGluZS5cbiAqXG4gKiBUaGlzIGNsYXNzIHByb3ZpZGVzIGEgY29tcGxldGUgcmVuZGVyaW5nIHNvbHV0aW9uIHVzaW5nIFdlYkdQVSBBUEksIGluY2x1ZGluZzpcbiAqIC0gU3RvcmFnZSBidWZmZXIgbWFuYWdlbWVudCBmb3IgZWZmaWNpZW50IEdQVSBkYXRhIHRyYW5zZmVyXG4gKiAtIFNoYWRlciBwcm9ncmFtIGNvbXBpbGF0aW9uIGFuZCBzZXR1cFxuICogLSBNb3JwaCB0YXJnZXQgYW5kIGJsZW5kIHNoYXBlIGhhbmRsaW5nXG4gKiAtIENhbWVyYSBhbmQgdHJhbnNmb3JtIG1hdHJpeCB1cGRhdGVzXG4gKiAtIFJlbmRlciBwYXNzIGV4ZWN1dGlvbiB3aXRoIHByb3BlciBwcmltaXRpdmUgc29ydGluZ1xuICpcbiAqIEBleGFtcGxlXG4gKiBgYGB0eXBlc2NyaXB0XG4gKiBjb25zdCBzdHJhdGVneSA9IFdlYkdwdVN0cmF0ZWd5QmFzaWMuZ2V0SW5zdGFuY2UoKTtcbiAqIHN0cmF0ZWd5LnByZXJlbmRlcigpO1xuICogc3RyYXRlZ3kuY29tbW9uXyRyZW5kZXIocHJpbWl0aXZlVWlkcywgcmVuZGVyUGFzcywgdGlja0NvdW50KTtcbiAqIGBgYFxuICovXG5leHBvcnQgY2xhc3MgV2ViR3B1U3RyYXRlZ3lCYXNpYyBpbXBsZW1lbnRzIENHQVBJU3RyYXRlZ3kge1xuICBwcml2YXRlIF9fZW5naW5lOiBFbmdpbmU7XG5cbiAgcHJpdmF0ZSBfX2xhc3RNYXRlcmlhbHNVcGRhdGVDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fbGFzdExpZ2h0Q2x1c3RlckRhdGFWZXJzaW9uID0gLTE7XG4gIHByaXZhdGUgX19sYXN0TGlnaHRDb21wb25lbnRzVXBkYXRlQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RHcHVJbnN0YW5jZURhdGFWZXJzaW9uID0gLTE7XG4gIHByaXZhdGUgX19sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19sYXN0U2NlbmVHcmFwaENvbXBvbmVudHNVcGRhdGVDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fbGFzdENhbWVyYUNvbXBvbmVudHNVcGRhdGVDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fbGFzdENhbWVyYUNvbnRyb2xsZXJDb21wb25lbnRzVXBkYXRlQ291bnQgPSAtMTtcblxuICBwcml2YXRlIF9fbGFzdEJsZW5kU2hhcGVDb21wb25lbnRzVXBkYXRlQ291bnRGb3JXZWlnaHRzID0gLTE7XG4gIHByaXZhdGUgX19sYXN0TW9ycGhNYXhJbmRleCA9IC0xO1xuICBwcml2YXRlIF9fY291bnRPZkJsZW5kU2hhcGVDb21wb25lbnRzID0gLTE7XG5cbiAgcHJpdmF0ZSBfX3N0b3JhZ2U6IFdlYkdwdVN0cmF0ZWd5U3RvcmFnZTtcblxuICBwcml2YXRlIGNvbnN0cnVjdG9yKGVuZ2luZTogRW5naW5lKSB7XG4gICAgdGhpcy5fX2VuZ2luZSA9IGVuZ2luZTtcbiAgICB0aGlzLl9fc3RvcmFnZSA9IG5ldyBXZWJHcHVTdHJhdGVneVN0b3JhZ2UoZW5naW5lKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBzaW5nbGV0b24gaW5zdGFuY2Ugb2YgV2ViR3B1U3RyYXRlZ3lCYXNpYy5cbiAgICogQ3JlYXRlcyBhIG5ldyBpbnN0YW5jZSBpZiBub25lIGV4aXN0cy5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIHNpbmdsZXRvbiBpbnN0YW5jZSBvZiBXZWJHcHVTdHJhdGVneUJhc2ljXG4gICAqL1xuICBzdGF0aWMgaW5pdChlbmdpbmU6IEVuZ2luZSkge1xuICAgIHJldHVybiBuZXcgV2ViR3B1U3RyYXRlZ3lCYXNpYyhlbmdpbmUpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlcyB2ZXJ0ZXggc2hhZGVyIG1ldGhvZCBkZWZpbml0aW9ucyBmb3Igc3RvcmFnZSBidWZmZXIgYWNjZXNzLlxuICAgKiBUaGVzZSBtZXRob2RzIHByb3ZpZGUgc3RhbmRhcmRpemVkIGFjY2VzcyB0byB0cmFuc2Zvcm0gbWF0cmljZXMsIHZpc2liaWxpdHkgZmxhZ3MsXG4gICAqIGFuZCBtb3JwaGluZyBmdW5jdGlvbmFsaXR5IGluIHZlcnRleCBzaGFkZXJzLlxuICAgKlxuICAgKiBAcmV0dXJucyBXR1NMIHNoYWRlciBjb2RlIGNvbnRhaW5pbmcgaGVscGVyIGZ1bmN0aW9ucyBmb3Igc3RvcmFnZSBidWZmZXIgYWNjZXNzXG4gICAqL1xuICBzdGF0aWMgZ2V0VmVydGV4U2hhZGVyTWV0aG9kRGVmaW5pdGlvbnNfc3RvcmFnZUJ1ZmZlcihlbmdpbmU6IEVuZ2luZSwgc2hhZGVyVHlwZTogU2hhZGVyVHlwZUVudW0pIHtcbiAgICByZXR1cm4gZ2V0VmVydGV4U2hhZGVyTWV0aG9kRGVmaW5pdGlvbnNfc3RvcmFnZUJ1ZmZlcihlbmdpbmUsIHNoYWRlclR5cGUpO1xuICB9XG5cbiAgLyoqXG4gICAqIExvYWRzIGFuZCBwcmVwYXJlcyBhIG1lc2ggY29tcG9uZW50IGZvciByZW5kZXJpbmcuXG4gICAqIFNldHMgdXAgdmVydGV4IGJ1ZmZlciBvYmplY3RzIChWQk8pIGFuZCB2ZXJ0ZXggYXJyYXkgb2JqZWN0cyAoVkFPKSBpZiBub3QgYWxyZWFkeSBkb25lLlxuICAgKlxuICAgKiBAcGFyYW0gbWVzaENvbXBvbmVudCAtIFRoZSBtZXNoIGNvbXBvbmVudCB0byBsb2FkXG4gICAqIEByZXR1cm5zIFRydWUgaWYgdGhlIG1lc2ggd2FzIHN1Y2Nlc3NmdWxseSBsb2FkZWQsIGZhbHNlIGlmIHRoZSBtZXNoIGlzIG51bGxcbiAgICovXG4gICRsb2FkKG1lc2hDb21wb25lbnQ6IE1lc2hDb21wb25lbnQpOiBib29sZWFuIHtcbiAgICBjb25zdCBtZXNoID0gbWVzaENvbXBvbmVudC5tZXNoO1xuICAgIGlmIChtZXNoID09IG51bGwpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG5cbiAgICAvLyBzZXR1cCBWQk8gYW5kIFZBT1xuICAgIGlmICghbWVzaC5pc1NldFVwRG9uZSgpKSB7XG4gICAgICBtZXNoLl91cGRhdGVWQk9BbmRWQU8oKTtcbiAgICB9XG5cbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBQZXJmb3JtcyBjb21tb24gbG9hZGluZyBvcGVyYXRpb25zIHJlcXVpcmVkIGZvciB0aGUgV2ViR1BVIHN0cmF0ZWd5LlxuICAgKiBJbml0aWFsaXplcyBtb3JwaCB0YXJnZXQgYXJyYXlzIGFuZCB1cGRhdGVzIGJsZW5kIHNoYXBlIHN0b3JhZ2UgYnVmZmVycyB3aGVuIG5lZWRlZC5cbiAgICovXG4gIGNvbW1vbl8kbG9hZCgpOiB2b2lkIHtcbiAgICB0aGlzLl9fc3RvcmFnZS5pbml0TW9ycGhVbmlmb3JtQnVmZmVycygpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdXAgc2hhZGVyIHByb2dyYW1zIGZvciBhbGwgcHJpbWl0aXZlcyBpbiB0aGUgZ2l2ZW4gbWVzaCBjb21wb25lbnQuXG4gICAqIEl0ZXJhdGVzIHRocm91Z2ggYWxsIHByaW1pdGl2ZXMgYW5kIGVuc3VyZXMgdGhlaXIgbWF0ZXJpYWxzIGhhdmUgcHJvcGVyIHNoYWRlciBwcm9ncmFtcy5cbiAgICpcbiAgICogQHBhcmFtIG1lc2hDb21wb25lbnQgLSBUaGUgbWVzaCBjb21wb25lbnQgY29udGFpbmluZyBwcmltaXRpdmVzIHRvIHNldHVwXG4gICAqL1xuICBwcml2YXRlIF9fc2V0dXBTaGFkZXJQcm9ncmFtRm9yTWVzaENvbXBvbmVudChtZXNoQ29tcG9uZW50OiBNZXNoQ29tcG9uZW50KSB7XG4gICAgaWYgKG1lc2hDb21wb25lbnQubWVzaCA9PSBudWxsKSB7XG4gICAgICBNZXNoQ29tcG9uZW50LmFsZXJ0Tm9NZXNoU2V0KG1lc2hDb21wb25lbnQpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IHByaW1pdGl2ZU51bSA9IG1lc2hDb21wb25lbnQubWVzaC5nZXRQcmltaXRpdmVOdW1iZXIoKTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHByaW1pdGl2ZU51bTsgaSsrKSB7XG4gICAgICBjb25zdCBwcmltaXRpdmUgPSBtZXNoQ29tcG9uZW50Lm1lc2guZ2V0UHJpbWl0aXZlQXQoaSk7XG4gICAgICBjb25zdCBtYXRlcmlhbCA9IHByaW1pdGl2ZS5tYXRlcmlhbDtcbiAgICAgIHRoaXMuX3NldHVwU2hhZGVyUHJvZ3JhbShtYXRlcmlhbCwgcHJpbWl0aXZlKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB1cCBhIHNoYWRlciBwcm9ncmFtIGZvciBhIHNwZWNpZmljIG1hdGVyaWFsIGFuZCBwcmltaXRpdmUgY29tYmluYXRpb24uXG4gICAqIEhhbmRsZXMgc2hhZGVyIGNvbXBpbGF0aW9uIGVycm9ycyBieSBmYWxsaW5nIGJhY2sgdG8gYmFja3VwIG1hdGVyaWFscyB3aGVuIG5lY2Vzc2FyeS5cbiAgICpcbiAgICogQHBhcmFtIG1hdGVyaWFsIC0gVGhlIG1hdGVyaWFsIHRvIHNldHVwIHRoZSBzaGFkZXIgZm9yXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIHRoYXQgd2lsbCB1c2UgdGhpcyBtYXRlcmlhbFxuICAgKi9cbiAgcHJpdmF0ZSBfc2V0dXBTaGFkZXJQcm9ncmFtKG1hdGVyaWFsOiBNYXRlcmlhbCwgcHJpbWl0aXZlOiBQcmltaXRpdmUpIHtcbiAgICBpZiAobWF0ZXJpYWwgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGlmIChtYXRlcmlhbC5pc1NoYWRlclByb2dyYW1SZWFkeShwcmltaXRpdmUpKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgdHJ5IHtcbiAgICAgIHRoaXMuc2V0dXBTaGFkZXJGb3JNYXRlcmlhbChcbiAgICAgICAgbWF0ZXJpYWwsXG4gICAgICAgIHByaW1pdGl2ZSxcbiAgICAgICAgZ2V0VmVydGV4U2hhZGVyTWV0aG9kRGVmaW5pdGlvbnNfc3RvcmFnZUJ1ZmZlcih0aGlzLl9fZW5naW5lLCBTaGFkZXJUeXBlLlZlcnRleFNoYWRlciksXG4gICAgICAgIGdldFZlcnRleFNoYWRlck1ldGhvZERlZmluaXRpb25zX3N0b3JhZ2VCdWZmZXIodGhpcy5fX2VuZ2luZSwgU2hhZGVyVHlwZS5QaXhlbFNoYWRlciksXG4gICAgICAgIGdldFdnc2xHbG9iYWxQcm9wZXJ0eUFjY2Vzc29yLFxuICAgICAgICBnZXRXZ3NsTWF0ZXJpYWxQcm9wZXJ0eUFjY2Vzc29yLFxuICAgICAgICBnZXRNb3JwaGVkUG9zaXRpb25HZXR0ZXIodGhpcy5fX2VuZ2luZSlcbiAgICAgICk7XG4gICAgICBwcmltaXRpdmUuX2JhY2t1cE1hdGVyaWFsKCk7XG4gICAgfSBjYXRjaCAoZSkge1xuICAgICAgTG9nZ2VyLmRlZmF1bHQuZXJyb3IoZSBhcyBzdHJpbmcpO1xuICAgICAgcHJpbWl0aXZlLl9yZXN0b3JlTWF0ZXJpYWwoKTtcbiAgICAgIHRoaXMuc2V0dXBTaGFkZXJGb3JNYXRlcmlhbChcbiAgICAgICAgcHJpbWl0aXZlLm1hdGVyaWFsLFxuICAgICAgICBwcmltaXRpdmUsXG4gICAgICAgIGdldFZlcnRleFNoYWRlck1ldGhvZERlZmluaXRpb25zX3N0b3JhZ2VCdWZmZXIodGhpcy5fX2VuZ2luZSwgU2hhZGVyVHlwZS5WZXJ0ZXhTaGFkZXIpLFxuICAgICAgICBnZXRWZXJ0ZXhTaGFkZXJNZXRob2REZWZpbml0aW9uc19zdG9yYWdlQnVmZmVyKHRoaXMuX19lbmdpbmUsIFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIpLFxuICAgICAgICBnZXRXZ3NsR2xvYmFsUHJvcGVydHlBY2Nlc3NvcixcbiAgICAgICAgZ2V0V2dzbE1hdGVyaWFsUHJvcGVydHlBY2Nlc3NvcixcbiAgICAgICAgZ2V0TW9ycGhlZFBvc2l0aW9uR2V0dGVyKHRoaXMuX19lbmdpbmUpXG4gICAgICApO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHVwIHNoYWRlciBwcm9ncmFtcyBmb3IgbWF0ZXJpYWxzIHVzaW5nIHRoZSBXZWJHUFUgcmVuZGVyaW5nIHN0cmF0ZWd5LlxuICAgKiBUaGlzIG1ldGhvZCBvcmNoZXN0cmF0ZXMgdGhlIHNoYWRlciBjb21waWxhdGlvbiBwcm9jZXNzIGJ5IHByb3ZpZGluZyB0aGUgbmVjZXNzYXJ5XG4gICAqIG1ldGhvZCBkZWZpbml0aW9ucyBhbmQgcHJvcGVydHkgc2V0dGVycy5cbiAgICpcbiAgICogQHBhcmFtIG1hdGVyaWFsIC0gVGhlIG1hdGVyaWFsIHRvIGNyZWF0ZSBzaGFkZXIgcHJvZ3JhbXMgZm9yXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIGdlb21ldHJ5IHRoYXQgd2lsbCB1c2UgdGhpcyBtYXRlcmlhbFxuICAgKiBAcGFyYW0gdmVydGV4U2hhZGVyTWV0aG9kRGVmaW5pdGlvbnNGb3JWZXJ0ZXhTaGFkZXIgLSBXR1NMIGNvZGUgY29udGFpbmluZyB2ZXJ0ZXggc2hhZGVyIGhlbHBlciBtZXRob2RzXG4gICAqIEBwYXJhbSB2ZXJ0ZXhTaGFkZXJNZXRob2REZWZpbml0aW9uc0ZvclBpeGVsU2hhZGVyIC0gV0dTTCBjb2RlIGNvbnRhaW5pbmcgcGl4ZWwgc2hhZGVyIGhlbHBlciBtZXRob2RzXG4gICAqIEBwYXJhbSBwcm9wZXJ0eVNldHRlciAtIEZ1bmN0aW9uIHRvIGdlbmVyYXRlIHByb3BlcnR5IGFjY2Vzc29yIG1ldGhvZHNcbiAgICovXG4gIHB1YmxpYyBzZXR1cFNoYWRlckZvck1hdGVyaWFsKFxuICAgIG1hdGVyaWFsOiBNYXRlcmlhbCxcbiAgICBwcmltaXRpdmU6IFByaW1pdGl2ZSxcbiAgICB2ZXJ0ZXhTaGFkZXJNZXRob2REZWZpbml0aW9uc0ZvclZlcnRleFNoYWRlcjogc3RyaW5nLFxuICAgIHZlcnRleFNoYWRlck1ldGhvZERlZmluaXRpb25zRm9yUGl4ZWxTaGFkZXI6IHN0cmluZyxcbiAgICBwcm9wZXJ0eVNldHRlck9mR2xvYmFsRGF0YVJlcG9zaXRvcnk6IGdldFNoYWRlclByb3BlcnR5RnVuY09mR2xvYmFsRGF0YVJlcG9zaXRvcnksXG4gICAgcHJvcGVydHlTZXR0ZXJPZk1hdGVyaWFsOiBnZXRTaGFkZXJQcm9wZXJ0eUZ1bmNPZk1hdGVyaWFsLFxuICAgIG1vcnBoZWRQb3NpdGlvbkdldHRlcjogc3RyaW5nXG4gICk6IHZvaWQge1xuICAgIGNvbnN0IHByb2dyYW1VaWQgPSBfY3JlYXRlV2ViR3B1U2hhZGVyUHJvZ3JhbShcbiAgICAgIHRoaXMuX19lbmdpbmUsXG4gICAgICBtYXRlcmlhbCxcbiAgICAgIHByaW1pdGl2ZSxcbiAgICAgIHZlcnRleFNoYWRlck1ldGhvZERlZmluaXRpb25zRm9yVmVydGV4U2hhZGVyLFxuICAgICAgdmVydGV4U2hhZGVyTWV0aG9kRGVmaW5pdGlvbnNGb3JQaXhlbFNoYWRlcixcbiAgICAgIHByb3BlcnR5U2V0dGVyT2ZHbG9iYWxEYXRhUmVwb3NpdG9yeSxcbiAgICAgIHByb3BlcnR5U2V0dGVyT2ZNYXRlcmlhbCxcbiAgICAgIG1vcnBoZWRQb3NpdGlvbkdldHRlclxuICAgICk7XG4gICAgbWF0ZXJpYWwuX3JlZ2lzdGVyU2hhZGVyUHJvZ3JhbShwcmltaXRpdmUsIHByb2dyYW1VaWQpO1xuICB9XG5cbiAgLyoqXG4gICAqIFBlcmZvcm1zIHByZS1yZW5kZXJpbmcgb3BlcmF0aW9ucyByZXF1aXJlZCBiZWZvcmUgZHJhd2luZy5cbiAgICogVXBkYXRlcyBzdG9yYWdlIGJ1ZmZlcnMgd2hlbiBjb21wb25lbnRzIGhhdmUgYmVlbiBtb2RpZmllZCBhbmQgaGFuZGxlcyBtb3JwaCB0YXJnZXQgdXBkYXRlcy5cbiAgICogVGhpcyBtZXRob2Qgc2hvdWxkIGJlIGNhbGxlZCBvbmNlIHBlciBmcmFtZSBiZWZvcmUgYW55IHJlbmRlcmluZyBvcGVyYXRpb25zLlxuICAgKi9cbiAgcHJlcmVuZGVyKCk6IHZvaWQge1xuICAgIC8vIFJlLXVwbG9hZCB0aGUgR1BVIGluc3RhbmNlIGRhdGEgd2hlbiBhbnkgb2YgaXRzIHNvdXJjZXMgY2hhbmdlZC4gVGhlIGxpZ2h0IGNsdXN0ZXIgc3lzdGVtIHdyaXRlcyB0aGVcbiAgICAvLyBhbGwtbGlnaHQgbGlzdCBhbmQgdGhlIGNsdXN0ZXIgdGFibGVzIGludG8gdGhlIHNhbWUgc3RvcmFnZSBidWZmZXIsIHNvIGl0cyBgZGF0YVZlcnNpb25gIGlzIGNvbXBhcmVkIGhlcmVcbiAgICAvLyBsaWtlIHRoZSBjb21wb25lbnQgdXBkYXRlIGNvdW50cy5cbiAgICBpZiAoXG4gICAgICBBbmltYXRpb25Db21wb25lbnQuZ2V0SXNBbmltYXRpbmcodGhpcy5fX2VuZ2luZSkgfHxcbiAgICAgIFRyYW5zZm9ybUNvbXBvbmVudC5nZXRVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKSAhPT0gdGhpcy5fX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgfHxcbiAgICAgIFNjZW5lR3JhcGhDb21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSkgIT09IHRoaXMuX19sYXN0U2NlbmVHcmFwaENvbXBvbmVudHNVcGRhdGVDb3VudCB8fFxuICAgICAgQ2FtZXJhQ29tcG9uZW50LmdldEN1cnJlbnRDYW1lcmFVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKSAhPT0gdGhpcy5fX2xhc3RDYW1lcmFDb21wb25lbnRzVXBkYXRlQ291bnQgfHxcbiAgICAgIF9nZXRDYW1lcmFDb250cm9sbGVyVXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSkgIT09IHRoaXMuX19sYXN0Q2FtZXJhQ29udHJvbGxlckNvbXBvbmVudHNVcGRhdGVDb3VudCB8fFxuICAgICAgdGhpcy5fX2VuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuc3RhdGVWZXJzaW9uICE9PSB0aGlzLl9fbGFzdE1hdGVyaWFsc1VwZGF0ZUNvdW50IHx8XG4gICAgICB0aGlzLl9fZW5naW5lLmxpZ2h0Q2x1c3RlclN5c3RlbS5kYXRhVmVyc2lvbiAhPT0gdGhpcy5fX2xhc3RMaWdodENsdXN0ZXJEYXRhVmVyc2lvbiB8fFxuICAgICAgTGlnaHRDb21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSkgIT09IHRoaXMuX19sYXN0TGlnaHRDb21wb25lbnRzVXBkYXRlQ291bnQgfHxcbiAgICAgIHRoaXMuX19lbmdpbmUuX2dwdUluc3RhbmNlRGF0YVZlcnNpb24gIT09IHRoaXMuX19sYXN0R3B1SW5zdGFuY2VEYXRhVmVyc2lvblxuICAgICkge1xuICAgICAgY29uc3QgaXNTdG9yYWdlQnVmZmVyUmVjcmVhdGVkID0gdGhpcy5fX3N0b3JhZ2UuY3JlYXRlQW5kVXBkYXRlU3RvcmFnZUJ1ZmZlcigpO1xuICAgICAgLy8gVGhlIEdQVSBjdWxsaW5nIHJlYWRzIHRoZSB0cmFuc2Zvcm1zIGFuZCB0aGUgdmlzaWJpbGl0eSBvZiB0aGUgaW5zdGFuY2VzIGZyb20gdGhlIEdQVSBpbnN0YW5jZSBkYXRhLlxuICAgICAgdGhpcy5fX2VuZ2luZS53ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuX21hcmtHcHVDdWxsaW5nSW5wdXRzRGlydHkoKTtcbiAgICAgIC8vIFRoZSBjb21wdXRlIHNoYWRlcnMgcmVidWlsZCB0aGUgbGlnaHQgY2x1c3RlcnMgd2hlbiB0aGVpciBpbnB1dHMgY2hhbmdlZCwgYW5kIGFmdGVyIGEgbmV3IHN0b3JhZ2UgYnVmZmVyIHdhc1xuICAgICAgLy8gY3JlYXRlZCBmcm9tIHRoZSBDUFUgZGF0YSAod2hpY2ggZG9lcyBub3QgY29udGFpbiB0aGUgY2x1c3RlcnMgYnVpbHQgb24gdGhlIEdQVSkuXG4gICAgICAvLyBUaGUgb3JkZXIgbWF0dGVyczogdGhlIGJ1aWxkIGRpc3BhdGNoZXMgbXVzdCBiZSByZWNvcmRlZCBhZnRlciB0aGUgdXBsb2Fkcywgc28gdGhhdCB0aGV5IG92ZXJ3cml0ZSB0aGVcbiAgICAgIC8vIChzdGFsZSBvciB6ZXJvZWQpIGNsdXN0ZXIgcmVnaW9ucyBvZiB0aGUgQ1BVIGRhdGEuXG4gICAgICBjb25zdCBsaWdodENsdXN0ZXJEYXRhVmVyc2lvbiA9IHRoaXMuX19lbmdpbmUubGlnaHRDbHVzdGVyU3lzdGVtLmRhdGFWZXJzaW9uO1xuICAgICAgdGhpcy5fX3N0b3JhZ2UudXBkYXRlTGlnaHRDbHVzdGVycyhsaWdodENsdXN0ZXJEYXRhVmVyc2lvbiwgaXNTdG9yYWdlQnVmZmVyUmVjcmVhdGVkKTtcbiAgICAgIHRoaXMuX19sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gVHJhbnNmb3JtQ29tcG9uZW50LmdldFVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpO1xuICAgICAgdGhpcy5fX2xhc3RTY2VuZUdyYXBoQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gU2NlbmVHcmFwaENvbXBvbmVudC5nZXRVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKTtcbiAgICAgIHRoaXMuX19sYXN0Q2FtZXJhQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gQ2FtZXJhQ29tcG9uZW50LmdldEN1cnJlbnRDYW1lcmFVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKTtcbiAgICAgIHRoaXMuX19sYXN0Q2FtZXJhQ29udHJvbGxlckNvbXBvbmVudHNVcGRhdGVDb3VudCA9IF9nZXRDYW1lcmFDb250cm9sbGVyVXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSk7XG4gICAgICB0aGlzLl9fbGFzdE1hdGVyaWFsc1VwZGF0ZUNvdW50ID0gdGhpcy5fX2VuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuc3RhdGVWZXJzaW9uO1xuICAgICAgdGhpcy5fX2xhc3RMaWdodENsdXN0ZXJEYXRhVmVyc2lvbiA9IHRoaXMuX19lbmdpbmUubGlnaHRDbHVzdGVyU3lzdGVtLmRhdGFWZXJzaW9uO1xuICAgICAgdGhpcy5fX2xhc3RMaWdodENvbXBvbmVudHNVcGRhdGVDb3VudCA9IExpZ2h0Q29tcG9uZW50LmdldFVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpO1xuICAgICAgdGhpcy5fX2xhc3RHcHVJbnN0YW5jZURhdGFWZXJzaW9uID0gdGhpcy5fX2VuZ2luZS5fZ3B1SW5zdGFuY2VEYXRhVmVyc2lvbjtcbiAgICB9XG5cbiAgICBjb25zdCBtb3JwaE1heEluZGV4ID0gUHJpbWl0aXZlLmdldFByaW1pdGl2ZUNvdW50SGFzTW9ycGgoKTtcbiAgICBpZiAobW9ycGhNYXhJbmRleCAhPT0gdGhpcy5fX2xhc3RNb3JwaE1heEluZGV4KSB7XG4gICAgICB0aGlzLl9fc3RvcmFnZS5jcmVhdGVPclVwZGF0ZVN0b3JhZ2VCbGVuZFNoYXBlQnVmZmVyKCk7XG4gICAgICB0aGlzLl9fbGFzdE1vcnBoTWF4SW5kZXggPSBtb3JwaE1heEluZGV4O1xuICAgICAgLy8gVGhlIHZlcnRleCBkZWZvcm1hdGlvbiBvZiB0aGUgR1BVIGN1bGxpbmcgcmVhZHMgdGhlIG1vcnBoIHRhcmdldHMuXG4gICAgICB0aGlzLl9fZW5naW5lLndlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5fbWFya0dwdUN1bGxpbmdJbnB1dHNEaXJ0eSgpO1xuICAgIH1cblxuICAgIGlmIChcbiAgICAgIEJsZW5kU2hhcGVDb21wb25lbnQudXBkYXRlQ291bnQgIT09IHRoaXMuX19sYXN0QmxlbmRTaGFwZUNvbXBvbmVudHNVcGRhdGVDb3VudEZvcldlaWdodHMgfHxcbiAgICAgIEJsZW5kU2hhcGVDb21wb25lbnQuZ2V0Q291bnRPZkJsZW5kU2hhcGVDb21wb25lbnRzKHRoaXMuX19lbmdpbmUpICE9PSB0aGlzLl9fY291bnRPZkJsZW5kU2hhcGVDb21wb25lbnRzXG4gICAgKSB7XG4gICAgICB0aGlzLl9fc3RvcmFnZS51cGRhdGVNb3JwaFdlaWdodHNVbmlmb3JtQnVmZmVyKCk7XG4gICAgICAvLyBUaGUgdmVydGV4IGRlZm9ybWF0aW9uIG9mIHRoZSBHUFUgY3VsbGluZyByZWFkcyB0aGUgYmxlbmQgc2hhcGUgd2VpZ2h0cy5cbiAgICAgIHRoaXMuX19lbmdpbmUud2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5Ll9tYXJrR3B1Q3VsbGluZ0lucHV0c0RpcnR5KCk7XG4gICAgICB0aGlzLl9fbGFzdEJsZW5kU2hhcGVDb21wb25lbnRzVXBkYXRlQ291bnRGb3JXZWlnaHRzID0gQmxlbmRTaGFwZUNvbXBvbmVudC51cGRhdGVDb3VudDtcbiAgICAgIHRoaXMuX19jb3VudE9mQmxlbmRTaGFwZUNvbXBvbmVudHMgPSBCbGVuZFNoYXBlQ29tcG9uZW50LmdldENvdW50T2ZCbGVuZFNoYXBlQ29tcG9uZW50cyh0aGlzLl9fZW5naW5lKTtcbiAgICAgIHRoaXMuX19lbmdpbmUubWF0ZXJpYWxSZXBvc2l0b3J5Ll9tYWtlU2hhZGVySW52YWxpZGF0ZVRvTW9ycGhNYXRlcmlhbHMoKTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5fX3N0b3JhZ2Uuc2V0dGxlUHJldmlvdXNNb3JwaFdlaWdodHMoKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogTWFpbiByZW5kZXJpbmcgbWV0aG9kIHRoYXQgZHJhd3MgYWxsIHByaW1pdGl2ZXMgaW4gdGhlIHNwZWNpZmllZCByZW5kZXIgcGFzcy5cbiAgICogSGFuZGxlcyBkaWZmZXJlbnQgcHJpbWl0aXZlIHR5cGVzIChvcGFxdWUsIHRyYW5zbHVjZW50LCBibGVuZCkgd2l0aCBhcHByb3ByaWF0ZSBkZXB0aCB3cml0aW5nIHNldHRpbmdzLlxuICAgKlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlVWlkcyAtIEFycmF5IG9mIHByaW1pdGl2ZSBVSURzIHRvIHJlbmRlciwgc29ydGVkIGJ5IHJlbmRlcmluZyBvcmRlclxuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFRoZSByZW5kZXIgcGFzcyBjb25maWd1cmF0aW9uIGNvbnRhaW5pbmcgcmVuZGVyaW5nIHNldHRpbmdzXG4gICAqIEBwYXJhbSByZW5kZXJQYXNzVGlja0NvdW50IC0gQ3VycmVudCB0aWNrIGNvdW50IGZvciBhbmltYXRpb24gYW5kIHRpbWluZyBwdXJwb3Nlc1xuICAgKiBAcGFyYW0gZGlzcGxheUlkeCAtIFRoZSBpbmRleCBvZiB0aGUgZGlzcGxheSB0byByZW5kZXIgdG9cbiAgICogQHJldHVybnMgVHJ1ZSBpZiBhbnkgcHJpbWl0aXZlcyB3ZXJlIHN1Y2Nlc3NmdWxseSByZW5kZXJlZFxuICAgKi9cbiAgY29tbW9uXyRyZW5kZXIoXG4gICAgcHJpbWl0aXZlVWlkczogUHJpbWl0aXZlVUlEW10sXG4gICAgcmVuZGVyUGFzczogUmVuZGVyUGFzcyxcbiAgICBfcmVuZGVyUGFzc1RpY2tDb3VudDogQ291bnQsXG4gICAgZGlzcGxheUlkeDogSW5kZXhcbiAgKTogYm9vbGVhbiB7XG4gICAgaWYgKHJlbmRlclBhc3MuaXNCdWZmZXJMZXNzUmVuZGVyaW5nTW9kZSgpKSB7XG4gICAgICB0aGlzLl9fcmVuZGVyV2l0aG91dEJ1ZmZlcnMocmVuZGVyUGFzcywgZGlzcGxheUlkeCk7XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG5cbiAgICBsZXQgcmVuZGVyZWRTb21ldGhpbmcgPSBmYWxzZTtcbiAgICBjb25zdCBpc1pXcml0ZSA9IHJlbmRlclBhc3MuaXNEZXB0aFRlc3QgJiYgcmVuZGVyUGFzcy5kZXB0aFdyaXRlTWFzaztcbiAgICBjb25zdCB1c2VEZXB0aFByZXBhc3MgPSB0aGlzLl9faXNEZXB0aFByZXBhc3NBdmFpbGFibGUocmVuZGVyUGFzcyk7XG4gICAgLy8gRHJhdyB0aGUgb3BhcXVlIHByaW1pdGl2ZXMgZGVwdGgtb25seSBmaXJzdCwgc28gdGhlIGNvbG9yIHBhc3MgY2FuIHJlamVjdCBoaWRkZW4gZnJhZ21lbnRzIGJlZm9yZSBzaGFkaW5nLlxuICAgIGlmICh1c2VEZXB0aFByZXBhc3MpIHtcbiAgICAgIGZvciAobGV0IGkgPSByZW5kZXJQYXNzLl9sYXN0T3BhcXVlSW5kZXg7IGkgPj0gMDsgaS0tKSB7XG4gICAgICAgIHRoaXMucmVuZGVySW5uZXIocHJpbWl0aXZlVWlkc1tpXSwgcmVuZGVyUGFzcywgdHJ1ZSwgZGlzcGxheUlkeCwgeyBkZXB0aE9ubHk6IHRydWUgfSk7XG4gICAgICB9XG4gICAgfVxuICAgIC8vIEZvciBvcGFxdWUgcHJpbWl0aXZlc1xuICAgIGlmIChyZW5kZXJQYXNzLl90b1JlbmRlck9wYXF1ZVByaW1pdGl2ZXMpIHtcbiAgICAgIGZvciAobGV0IGkgPSByZW5kZXJQYXNzLl9sYXN0T3BhcXVlSW5kZXg7IGkgPj0gMDsgaS0tKSB7XG4gICAgICAgIC8vIERyYXdpbmcgZnJvbSB0aGUgbmVhcmVzdCBvYmplY3RcbiAgICAgICAgY29uc3QgcHJpbWl0aXZlVWlkID0gcHJpbWl0aXZlVWlkc1tpXTtcbiAgICAgICAgY29uc3QgcmVuZGVyZWQgPSB0aGlzLnJlbmRlcklubmVyKHByaW1pdGl2ZVVpZCwgcmVuZGVyUGFzcywgaXNaV3JpdGUsIGRpc3BsYXlJZHgsIHtcbiAgICAgICAgICBhbGxvd0VxdWFsRGVwdGg6IHVzZURlcHRoUHJlcGFzcyxcbiAgICAgICAgfSk7XG4gICAgICAgIHJlbmRlcmVkU29tZXRoaW5nIHx8PSByZW5kZXJlZDtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBGb3IgdHJhbnNsdWNlbnQgcHJpbWl0aXZlc1xuICAgIGlmIChyZW5kZXJQYXNzLl90b1JlbmRlclRyYW5zbHVjZW50UHJpbWl0aXZlcykge1xuICAgICAgLy8gRHJhdyBUcmFuc2x1Y2VudCBwcmltaXRpdmVzXG4gICAgICBmb3IgKGxldCBpID0gcmVuZGVyUGFzcy5fbGFzdE9wYXF1ZUluZGV4ICsgMTsgaSA8PSByZW5kZXJQYXNzLl9sYXN0VHJhbnNsdWNlbnRJbmRleDsgaSsrKSB7XG4gICAgICAgIGNvbnN0IHByaW1pdGl2ZVVpZCA9IHByaW1pdGl2ZVVpZHNbaV07XG4gICAgICAgIGNvbnN0IHJlbmRlcmVkID0gdGhpcy5yZW5kZXJJbm5lcihwcmltaXRpdmVVaWQsIHJlbmRlclBhc3MsIGlzWldyaXRlLCBkaXNwbGF5SWR4KTtcbiAgICAgICAgcmVuZGVyZWRTb21ldGhpbmcgfHw9IHJlbmRlcmVkO1xuICAgICAgfVxuICAgIH1cblxuICAgIGlmIChyZW5kZXJQYXNzLl90b1JlbmRlckJsZW5kV2l0aFpXcml0ZVByaW1pdGl2ZXMpIHtcbiAgICAgIC8vIERyYXcgQmxlbmQgcHJpbWl0aXZlcyB3aXRoIFpXcml0ZVxuICAgICAgZm9yIChsZXQgaSA9IHJlbmRlclBhc3MuX2xhc3RUcmFuc2x1Y2VudEluZGV4ICsgMTsgaSA8PSByZW5kZXJQYXNzLl9sYXN0QmxlbmRXaXRoWldyaXRlSW5kZXg7IGkrKykge1xuICAgICAgICBjb25zdCBwcmltaXRpdmVVaWQgPSBwcmltaXRpdmVVaWRzW2ldO1xuICAgICAgICBjb25zdCByZW5kZXJlZCA9IHRoaXMucmVuZGVySW5uZXIocHJpbWl0aXZlVWlkLCByZW5kZXJQYXNzLCBpc1pXcml0ZSwgZGlzcGxheUlkeCk7XG4gICAgICAgIHJlbmRlcmVkU29tZXRoaW5nIHx8PSByZW5kZXJlZDtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBpZiAocmVuZGVyUGFzcy5fdG9SZW5kZXJCbGVuZFdpdGhvdXRaV3JpdGVQcmltaXRpdmVzKSB7XG4gICAgICAvLyBEcmF3IEJsZW5kIHByaW1pdGl2ZXMgd2l0aG91dCBaV3JpdGVcbiAgICAgIGZvciAobGV0IGkgPSByZW5kZXJQYXNzLl9sYXN0QmxlbmRXaXRoWldyaXRlSW5kZXggKyAxOyBpIDw9IHJlbmRlclBhc3MuX2xhc3RCbGVuZFdpdGhvdXRaV3JpdGVJbmRleDsgaSsrKSB7XG4gICAgICAgIGNvbnN0IHByaW1pdGl2ZVVpZCA9IHByaW1pdGl2ZVVpZHNbaV07XG4gICAgICAgIGNvbnN0IHJlbmRlcmVkID0gdGhpcy5yZW5kZXJJbm5lcihwcmltaXRpdmVVaWQsIHJlbmRlclBhc3MsIGZhbHNlLCBkaXNwbGF5SWR4KTtcbiAgICAgICAgcmVuZGVyZWRTb21ldGhpbmcgfHw9IHJlbmRlcmVkO1xuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiByZW5kZXJlZFNvbWV0aGluZztcbiAgfVxuXG4gIC8qKlxuICAgKiBSZW5kZXJzIHByaW1pdGl2ZXMgd2l0aG91dCB1c2luZyB2ZXJ0ZXgvaW5kZXggYnVmZmVycy5cbiAgICogVGhpcyBpcyB1c2VkIGZvciBzcGVjaWFsIHJlbmRlcmluZyBtb2RlcyBsaWtlIGZ1bGwtc2NyZWVuIGVmZmVjdHMgb3IgcHJvY2VkdXJhbCBnZW9tZXRyeS5cbiAgICpcbiAgICogQHBhcmFtIHJlbmRlclBhc3MgLSBUaGUgcmVuZGVyIHBhc3MgY29udGFpbmluZyB0aGUgbWF0ZXJpYWwgYW5kIHJlbmRlcmluZyBjb25maWd1cmF0aW9uXG4gICAqIEBwYXJhbSBkaXNwbGF5SWR4IC0gVGhlIGluZGV4IG9mIHRoZSBkaXNwbGF5IHRvIHJlbmRlciB0byAodGhlIGV5ZSBpbiBzdGVyZW8gVlIpXG4gICAqL1xuICBwcml2YXRlIF9fcmVuZGVyV2l0aG91dEJ1ZmZlcnMocmVuZGVyUGFzczogUmVuZGVyUGFzcywgZGlzcGxheUlkeDogSW5kZXgpIHtcbiAgICBjb25zdCBtYXRlcmlhbCA9IHJlbmRlclBhc3MubWF0ZXJpYWwhO1xuICAgIGNvbnN0IHByaW1pdGl2ZSA9IHJlbmRlclBhc3MuX2R1bW15UHJpbWl0aXZlRm9yQnVmZmVyTGVzc1JlbmRlcmluZztcbiAgICB0aGlzLl9zZXR1cFNoYWRlclByb2dyYW0obWF0ZXJpYWwsIHByaW1pdGl2ZSk7XG5cbiAgICBjb25zdCB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLndlYkdwdVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjb25zdCB3ZWJ4clN5c3RlbSA9IHRoaXMuX19lbmdpbmUuX3dlYlhSU3lzdGVtSWZFbmFibGVkO1xuICAgIC8vIFRoZSBwYXNzIGlzIHJlY29yZGVkIGludG8gdGhlIHJlbmRlciBidW5kbGUgb2YgdGhpcyBkaXNwbGF5LCBzbyBhIHN0ZXJlbyBWUiBwYXNzIGhhcyB0b1xuICAgIC8vIHJlYWQgdGhlIGNhbWVyYSBvZiB0aGUgc2FtZSBleWUuIFVzaW5nIGRpc3BsYXkgMCBmb3IgZXZlcnkgZXllIGRyZXcgdGhlIGJhY2tncm91bmQgKGFuZFxuICAgIC8vIHRoZSByYXltYXJjaGluZyBTREYpIG9mIHRoZSBsZWZ0IGV5ZSBpbnRvIHRoZSByaWdodCBleWUgYXMgd2VsbC5cbiAgICBjb25zdCBpc1ZSTWFpblBhc3MgPSAod2VieHJTeXN0ZW0/LmlzV2ViWFJNb2RlID8/IGZhbHNlKSAmJiByZW5kZXJQYXNzLmlzVnJSZW5kZXJpbmc7XG4gICAgY29uc3QgY2FtZXJhU0lEID0gdGhpcy5fX2dldEFwcHJvcHJpYXRlQ2FtZXJhQ29tcG9uZW50U0lEKHJlbmRlclBhc3MsIGRpc3BsYXlJZHggYXMgMCB8IDEsIGlzVlJNYWluUGFzcyk7XG4gICAgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LnNldERyYXdQYXJhbWV0ZXJzKG1hdGVyaWFsLm1hdGVyaWFsU0lELCBjYW1lcmFTSUQsIDAsIDApO1xuICAgIGNvbnN0IGlzWldyaXRlID0gcmVuZGVyUGFzcy5pc0RlcHRoVGVzdCAmJiByZW5kZXJQYXNzLmRlcHRoV3JpdGVNYXNrO1xuICAgIHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5kcmF3KHRoaXMuX19lbmdpbmUsIHByaW1pdGl2ZSwgbWF0ZXJpYWwsIHJlbmRlclBhc3MsIGNhbWVyYVNJRCwgaXNaV3JpdGUsIGRpc3BsYXlJZHgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFdoZXRoZXIgdGhlIGRlcHRoIHByZXBhc3MgY2FuIHJ1biBmb3IgdGhlIHJlbmRlciBwYXNzOiBpdCBtdXN0IGJlIGVuYWJsZWQsIGRyYXcgdGhlIHNjZW5lIGl0c2VsZiAocmVuZGVyIHBhc3Nlc1xuICAgKiB3aXRoIGEgbWF0ZXJpYWwgb3ZlcnJpZGUgc3VjaCBhcyBzaGFkb3cgbWFwcyBhbmQgcG9zdCBlZmZlY3RzIGFyZSBleGNsdWRlZCksIGFuZCB3cml0ZSBkZXB0aC5cbiAgICovXG4gIHByaXZhdGUgX19pc0RlcHRoUHJlcGFzc0F2YWlsYWJsZShyZW5kZXJQYXNzOiBSZW5kZXJQYXNzKSB7XG4gICAgY29uc3QgZnJhbWVidWZmZXIgPSByZW5kZXJQYXNzLmdldEZyYW1lYnVmZmVyKCk7XG4gICAgcmV0dXJuIChcbiAgICAgIHRoaXMuX19lbmdpbmUuY29uZmlnLmlzRGVwdGhQcmVwYXNzRW5hYmxlZCAmJlxuICAgICAgcmVuZGVyUGFzcy5tYXRlcmlhbCA9PSBudWxsICYmXG4gICAgICByZW5kZXJQYXNzLmlzRGVwdGhUZXN0ICYmXG4gICAgICByZW5kZXJQYXNzLmRlcHRoV3JpdGVNYXNrICYmXG4gICAgICAoZnJhbWVidWZmZXIgPT0gbnVsbCB8fCBmcmFtZWJ1ZmZlci5kZXB0aEF0dGFjaG1lbnQgIT0gbnVsbCkgJiZcbiAgICAgIHJlbmRlclBhc3MuX3RvUmVuZGVyT3BhcXVlUHJpbWl0aXZlcyAmJlxuICAgICAgcmVuZGVyUGFzcy5fbGFzdE9wYXF1ZUluZGV4ID49IDBcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlbmRlcnMgYSBzaW5nbGUgcHJpbWl0aXZlIHdpdGggdGhlIHNwZWNpZmllZCBtYXRlcmlhbCBhbmQgcmVuZGVyIHNldHRpbmdzLlxuICAgKiBIYW5kbGVzIHNoYWRlciBzZXR1cCwgdW5pZm9ybSBidWZmZXIgdXBkYXRlcywgYW5kIHRoZSBhY3R1YWwgZHJhdyBjYWxsLlxuICAgKlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlVWlkIC0gVW5pcXVlIGlkZW50aWZpZXIgb2YgdGhlIHByaW1pdGl2ZSB0byByZW5kZXJcbiAgICogQHBhcmFtIHJlbmRlclBhc3MgLSBSZW5kZXIgcGFzcyBjb250YWluaW5nIHJlbmRlcmluZyBjb25maWd1cmF0aW9uXG4gICAqIEBwYXJhbSB6V3JpdGUgLSBXaGV0aGVyIHRvIGVuYWJsZSBkZXB0aCBidWZmZXIgd3JpdGluZ1xuICAgKiBAcGFyYW0gZGlzcGxheUlkeCAtIFRoZSBpbmRleCBvZiB0aGUgZGlzcGxheSB0byByZW5kZXIgdG9cbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgcHJpbWl0aXZlIHdhcyBzdWNjZXNzZnVsbHkgcmVuZGVyZWRcbiAgICovXG4gIHJlbmRlcklubmVyKFxuICAgIHByaW1pdGl2ZVVpZDogUHJpbWl0aXZlVUlELFxuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsXG4gICAgeldyaXRlOiBib29sZWFuLFxuICAgIGRpc3BsYXlJZHg6IEluZGV4LFxuICAgIG9wdGlvbnM6IHsgZGVwdGhPbmx5PzogYm9vbGVhbjsgYWxsb3dFcXVhbERlcHRoPzogYm9vbGVhbiB9ID0ge31cbiAgKSB7XG4gICAgaWYgKHByaW1pdGl2ZVVpZCA9PT0gLTEpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgY29uc3QgcHJpbWl0aXZlID0gUHJpbWl0aXZlLmdldFByaW1pdGl2ZShwcmltaXRpdmVVaWQpO1xuICAgIGlmIChwcmltaXRpdmUgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBjb25zdCBtYXRlcmlhbDogTWF0ZXJpYWwgPSByZW5kZXJQYXNzLmdldEFwcHJvcHJpYXRlTWF0ZXJpYWwocHJpbWl0aXZlKTtcbiAgICB0aGlzLl9zZXR1cFNoYWRlclByb2dyYW0obWF0ZXJpYWwsIHByaW1pdGl2ZSk7XG4gICAgaWYgKGlzU2tpcERyYXdpbmcobWF0ZXJpYWwsIHByaW1pdGl2ZSkpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgaWYgKFxuICAgICAgb3B0aW9ucy5kZXB0aE9ubHkgJiZcbiAgICAgIChtYXRlcmlhbC5hbHBoYU1vZGUgPT09IEFscGhhTW9kZS5NYXNrIHx8IG1hdGVyaWFsLmFscGhhVG9Db3ZlcmFnZSB8fCBtYXRlcmlhbC5pc1NoYWRlckRlZmluZSgnUk5fVVNFX1dJUkVGUkFNRScpKVxuICAgICkge1xuICAgICAgLy8gVGhlIHByZXBhc3MgY2Fubm90IGRpc2NhcmQgKG9yIGFwcGx5IGEgcGVyLXNhbXBsZSBjb3ZlcmFnZSksIHNvIHRob3NlIHByaW1pdGl2ZXMga2VlcCB0aGVpciBub3JtYWwgZHJhd1xuICAgICAgLy8gYW5kIGRlcHRoIHdyaXRlLiBJbmNsdWRpbmcgdGhlbSB3b3VsZCBvY2NsdWRlIHRoZSBzdXJmYWNlcyBiZWhpbmQgdGhlIGRpc2NhcmRlZCBmcmFnbWVudHMuXG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuXG4gICAgY29uc3Qgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS53ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgY29uc3Qgd2VieHJTeXN0ZW0gPSB0aGlzLl9fZW5naW5lLl93ZWJYUlN5c3RlbUlmRW5hYmxlZDtcbiAgICBjb25zdCBjYW1lcmFTSUQgPSB0aGlzLl9fZ2V0QXBwcm9wcmlhdGVDYW1lcmFDb21wb25lbnRTSUQoXG4gICAgICByZW5kZXJQYXNzLFxuICAgICAgZGlzcGxheUlkeCBhcyAwIHwgMSxcbiAgICAgICh3ZWJ4clN5c3RlbT8uaXNXZWJYUk1vZGUgPz8gZmFsc2UpICYmIHJlbmRlclBhc3MuaXNWclJlbmRlcmluZ1xuICAgICk7XG5cbiAgICBjb25zdCBwcmltaXRpdmVJZHhIYXNNb3JwaCA9IFByaW1pdGl2ZS5nZXRQcmltaXRpdmVJZHhIYXNNb3JwaChwcmltaXRpdmUucHJpbWl0aXZlVWlkKSA/PyAwO1xuICAgIHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5zZXREcmF3UGFyYW1ldGVycyhcbiAgICAgIG1hdGVyaWFsLm1hdGVyaWFsU0lELFxuICAgICAgY2FtZXJhU0lELFxuICAgICAgcHJpbWl0aXZlSWR4SGFzTW9ycGgsXG4gICAgICBwcmltaXRpdmUudGFyZ2V0cy5sZW5ndGhcbiAgICApO1xuICAgIHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5kcmF3KFxuICAgICAgdGhpcy5fX2VuZ2luZSxcbiAgICAgIHByaW1pdGl2ZSxcbiAgICAgIG1hdGVyaWFsLFxuICAgICAgcmVuZGVyUGFzcyxcbiAgICAgIGNhbWVyYVNJRCxcbiAgICAgIHpXcml0ZSxcbiAgICAgIGRpc3BsYXlJZHgsXG4gICAgICBvcHRpb25zXG4gICAgKTtcbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZXRlcm1pbmVzIHRoZSBhcHByb3ByaWF0ZSBjYW1lcmEgY29tcG9uZW50IFNJRCBmb3IgdGhlIGN1cnJlbnQgcmVuZGVyaW5nIGNvbnRleHQuXG4gICAqIEhhbmRsZXMgYm90aCBWUiBhbmQgbm9uLVZSIHJlbmRlcmluZyBzY2VuYXJpb3MsIGluY2x1ZGluZyBtdWx0aS12aWV3IHN0ZXJlbyByZW5kZXJpbmcuXG4gICAqXG4gICAqIEBwYXJhbSByZW5kZXJQYXNzIC0gVGhlIGN1cnJlbnQgcmVuZGVyIHBhc3NcbiAgICogQHBhcmFtIGRpc3BsYXlJZHggLSBEaXNwbGF5IGluZGV4IGZvciBzdGVyZW8gcmVuZGVyaW5nICgwIGZvciBsZWZ0IGV5ZSwgMSBmb3IgcmlnaHQgZXllKVxuICAgKiBAcGFyYW0gaXNWUk1haW5QYXNzIC0gV2hldGhlciB0aGlzIGlzIGEgVlIgbWFpbiByZW5kZXJpbmcgcGFzc1xuICAgKiBAcmV0dXJucyBUaGUgY29tcG9uZW50IFNJRCBvZiB0aGUgYXBwcm9wcmlhdGUgY2FtZXJhLCBvciAtMSBpZiBubyBjYW1lcmEgaXMgYXZhaWxhYmxlXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0QXBwcm9wcmlhdGVDYW1lcmFDb21wb25lbnRTSUQocmVuZGVyUGFzczogUmVuZGVyUGFzcywgZGlzcGxheUlkeDogMCB8IDEsIGlzVlJNYWluUGFzczogYm9vbGVhbik6IG51bWJlciB7XG4gICAgaWYgKGlzVlJNYWluUGFzcykge1xuICAgICAgY29uc3Qgd2VieHJTeXN0ZW0gPSB0aGlzLl9fZW5naW5lLl93ZWJYUlN5c3RlbUlmRW5hYmxlZDtcbiAgICAgIGxldCBjYW1lcmFDb21wb25lbnRTaWQgPSAtMTtcbiAgICAgIGlmICh3ZWJ4clN5c3RlbT8uaXNXZWJYUk1vZGUpIHtcbiAgICAgICAgaWYgKHdlYnhyU3lzdGVtLmlzTXVsdGlWaWV3KCkpIHtcbiAgICAgICAgICBjYW1lcmFDb21wb25lbnRTaWQgPSB3ZWJ4clN5c3RlbS5fZ2V0Q2FtZXJhQ29tcG9uZW50U0lEQXQoMCk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgY2FtZXJhQ29tcG9uZW50U2lkID0gd2VieHJTeXN0ZW0uX2dldENhbWVyYUNvbXBvbmVudFNJREF0KGRpc3BsYXlJZHgpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICByZXR1cm4gY2FtZXJhQ29tcG9uZW50U2lkO1xuICAgIH1cbiAgICAvLyBOb24tVlIgUmVuZGVyaW5nXG4gICAgbGV0IGNhbWVyYUNvbXBvbmVudCA9IHJlbmRlclBhc3MuY2FtZXJhQ29tcG9uZW50O1xuICAgIGlmIChjYW1lcmFDb21wb25lbnQgPT0gbnVsbCkge1xuICAgICAgLy8gaWYgdGhlIHJlbmRlclBhc3MgaGFzIG5vIGNhbWVyYUNvbXBvbmVudCwgdHJ5IHRvIGdldCB0aGUgY3VycmVudCBjYW1lcmFDb21wb25lbnRcbiAgICAgIGNhbWVyYUNvbXBvbmVudCA9IHRoaXMuX19lbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnQoXG4gICAgICAgIENhbWVyYUNvbXBvbmVudCxcbiAgICAgICAgQ2FtZXJhQ29tcG9uZW50LmdldEN1cnJlbnQodGhpcy5fX2VuZ2luZSlcbiAgICAgICkgYXMgQ2FtZXJhQ29tcG9uZW50O1xuICAgIH1cbiAgICBpZiAoY2FtZXJhQ29tcG9uZW50KSB7XG4gICAgICByZXR1cm4gY2FtZXJhQ29tcG9uZW50LmNvbXBvbmVudFNJRDtcbiAgICB9XG4gICAgcmV0dXJuIC0xO1xuICB9XG5cbiAgLyoqXG4gICAqIERlc3Ryb3lzIGFsbCBHUFUgcmVzb3VyY2VzIGhlbGQgYnkgdGhpcyBzdHJhdGVneS5cbiAgICogU2hvdWxkIGJlIGNhbGxlZCB3aGVuIHRoZSBlbmdpbmUgaXMgYmVpbmcgZGVzdHJveWVkLlxuICAgKi9cbiAgZGVzdHJveSgpOiB2b2lkIHtcbiAgICB0aGlzLl9fc3RvcmFnZS5kZXN0cm95KCk7XG4gICAgdGhpcy5fX2VuZ2luZS53ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuX2Rlc3Ryb3lHcHVDdWxsaW5nKCk7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBQSxTQUFTLDBCQUEwQjtBQUNuQyxTQUFTLDJCQUEyQjtBQUNwQyxTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLHVDQUF1QztBQUNoRCxTQUFTLHNCQUFzQjtBQUMvQixTQUFTLHFCQUFxQjtBQUM5QixTQUFTLDJCQUEyQjtBQUNwQyxTQUFTLDBCQUEwQjtBQUNuQyxTQUFTLGlCQUFpQjtBQUsxQixTQUFTLGtCQUF1QztBQUNoRCxTQUFTLGlCQUFpQjtBQUUxQixTQUFTLGNBQWM7QUFFdkIsU0FBUyxxQkFBcUI7QUFJOUIsU0FBUywrQkFBK0IsdUNBQXVDO0FBQy9FLFNBQVMsa0NBQWtDO0FBQzNDO0FBQUEsRUFDRTtBQUFBLEVBQ0E7QUFBQSxPQUNLO0FBQ1AsU0FBUyw2QkFBNkI7QUFvQi9CLElBQU0sc0JBQU4sTUFBTSxxQkFBNkM7QUFBQSxFQWtCaEQsWUFBWSxRQUFnQjtBQWZwQyxTQUFRQSxLQUE2QjtBQUNyQyxTQUFRQyxLQUFnQztBQUN4QyxTQUFRQyxLQUFtQztBQUMzQyxTQUFRQyxLQUErQjtBQUN2QyxTQUFRQyxLQUF1QztBQUMvQyxTQUFRQyxLQUF3QztBQUNoRCxTQUFRQyxLQUFvQztBQUM1QyxTQUFRQyxLQUE4QztBQUV0RCxTQUFRQyxLQUFrRDtBQUMxRCxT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dGVyRGF0YVZlcnNpb24iLCAiX19sYXN0TGlnaHRDb21wb25lbnRzVXBkYXRlQ291bnQiLCAiX19sYXN0R3B1SW5zdGFuY2VEYXRhVmVyc2lvbiIsICJfX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQiLCAiX19sYXN0U2NlbmVHcmFwaENvbXBvbmVudHNVcGRhdGVDb3VudCIsICJfX2xhc3RDYW1lcmFDb21wb25lbnRzVXBkYXRlQ291bnQiLCAiX19sYXN0Q2FtZXJhQ29udHJvbGxlckNvbXBvbmVudHNVcGRhdGVDb3VudCIsICJfX2xhc3RCbGVuZFNoYXBlQ29tcG9uZW50c1VwZGF0ZUNvdW50Rm9yV2VpZ2h0cyIsICJfX2xhc3RNb3JwaE1heEluZGV4IiwgIl9fY291bnRPZkJsZW5kU2hhcGVDb21wb25lbnRzIiwgIl9fZW5naW5lIiwgIl9fc3RvcmFnZSIsICJfX3NldHVwU2hhZGVyUHJvZ3JhbUZvck1lc2hDb21wb25lbnQiLCAiX19yZW5kZXJXaXRob3V0QnVmZmVycyIsICJfX2lzRGVwdGhQcmVwYXNzQXZhaWxhYmxlIiwgIl9fZ2V0QXBwcm9wcmlhdGVDYW1lcmFDb21wb25lbnRTSUQiXQp9Cg==
