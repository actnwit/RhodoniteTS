// src/webgpu/WebGpuStrategyBasic.ts
import { AnimationComponent } from "../foundation/components/Animation/AnimationComponent.js";
import { BlendShapeComponent } from "../foundation/components/BlendShape/BlendShapeComponent.js";
import { CameraComponent } from "../foundation/components/Camera/CameraComponent.js";
import { _getCameraControllerUpdateCount } from "../foundation/components/CameraController/CameraControllerUpdateCount.js";
import { LightComponent } from "../foundation/components/Light/LightComponent.js";
import { MeshComponent } from "../foundation/components/Mesh/MeshComponent.js";
import { SceneGraphComponent } from "../foundation/components/SceneGraph/SceneGraphComponent.js";
import { TransformComponent } from "../foundation/components/Transform/TransformComponent.js";
import { AlphaMode } from "../foundation/definitions/AlphaMode.js";
import { ShaderType } from "../foundation/definitions/ShaderType.js";
import { Primitive } from "../foundation/geometry/Primitive.js";
import { Logger } from "../foundation/misc/Logger.js";
import { isSkipDrawing } from "../foundation/renderer/RenderingCommonMethods.js";
import { getWgslGlobalPropertyAccessor, getWgslMaterialPropertyAccessor } from "./ShaderPropertyAccessorWGSL.js";
import { _createWebGpuShaderProgram } from "./WebGpuShaderProgramBuilder.js";
import { WebGpuStrategyStorage } from "./WebGpuStrategyStorage.js";
import {
  getMorphedPositionGetter,
  getVertexShaderMethodDefinitions_storageBuffer
} from "./WebGpuVertexShaderDefinitions.js";
var WebGpuStrategyBasic = class _WebGpuStrategyBasic {
  constructor(engine) {
    this.PF = -1;
    this.QF = -1;
    this.Mc = -1;
    this.RF = -1;
    this.Lc = -1;
    this.SF = -1;
    this.zB = -1;
    this.Nc = -1;
    this.DE = -1;
    this.EE = -1;
    this.HE = -1;
    this.c = engine;
    this.SK = new WebGpuStrategyStorage(engine);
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
    this.SK.initMorphUniformBuffers();
  }
  /**
   * Sets up shader programs for all primitives in the given mesh component.
   * Iterates through all primitives and ensures their materials have proper shader programs.
   *
   * @param meshComponent - The mesh component containing primitives to setup
   */
  WK(meshComponent) {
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
    if (AnimationComponent.getIsAnimating(this.c) || TransformComponent.getUpdateCount(this.c) !== this.Lc || SceneGraphComponent.getUpdateCount(this.c) !== this.SF || CameraComponent.getCurrentCameraUpdateCount(this.c) !== this.zB || _getCameraControllerUpdateCount(this.c) !== this.Nc || this.c.materialRepository.stateVersion !== this.PF || this.c.lightClusterSystem.dataVersion !== this.QF || LightComponent.getUpdateCount(this.c) !== this.Mc || this.c._gpuInstanceDataVersion !== this.RF) {
      const isStorageBufferRecreated = this.SK.createAndUpdateStorageBuffer();
      this.c.webGpuResourceRepository._markGpuCullingInputsDirty();
      const lightClusterDataVersion = this.c.lightClusterSystem.dataVersion;
      this.SK.updateLightClusters(lightClusterDataVersion, isStorageBufferRecreated);
      this.Lc = TransformComponent.getUpdateCount(this.c);
      this.SF = SceneGraphComponent.getUpdateCount(this.c);
      this.zB = CameraComponent.getCurrentCameraUpdateCount(this.c);
      this.Nc = _getCameraControllerUpdateCount(this.c);
      this.PF = this.c.materialRepository.stateVersion;
      this.QF = this.c.lightClusterSystem.dataVersion;
      this.Mc = LightComponent.getUpdateCount(this.c);
      this.RF = this.c._gpuInstanceDataVersion;
    }
    const morphMaxIndex = Primitive.getPrimitiveCountHasMorph();
    if (morphMaxIndex !== this.EE) {
      this.SK.createOrUpdateStorageBlendShapeBuffer();
      this.EE = morphMaxIndex;
      this.c.webGpuResourceRepository._markGpuCullingInputsDirty();
    }
    if (BlendShapeComponent.updateCount !== this.DE || BlendShapeComponent.getCountOfBlendShapeComponents(this.c) !== this.HE) {
      this.SK.updateMorphWeightsUniformBuffer();
      this.c.webGpuResourceRepository._markGpuCullingInputsDirty();
      this.DE = BlendShapeComponent.updateCount;
      this.HE = BlendShapeComponent.getCountOfBlendShapeComponents(this.c);
      this.c.materialRepository._makeShaderInvalidateToMorphMaterials();
    } else {
      this.SK.settlePreviousMorphWeights();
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
      this.UK(renderPass, displayIdx);
      return true;
    }
    let renderedSomething = false;
    const isZWrite = renderPass.isDepthTest && renderPass.depthWriteMask;
    const useDepthPrepass = this.VK(renderPass);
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
  UK(renderPass, displayIdx) {
    var _a;
    const material = renderPass.material;
    const primitive = renderPass._dummyPrimitiveForBufferLessRendering;
    this._setupShaderProgram(material, primitive);
    const webGpuResourceRepository = this.c.webGpuResourceRepository;
    const webxrSystem = this.c._webXRSystemIfEnabled;
    const isVRMainPass = ((_a = webxrSystem == null ? void 0 : webxrSystem.isWebXRMode) != null ? _a : false) && renderPass.isVrRendering;
    const cameraSID = this.TK(renderPass, displayIdx, isVRMainPass);
    webGpuResourceRepository.setDrawParameters(material.materialSID, cameraSID, 0, 0);
    const isZWrite = renderPass.isDepthTest && renderPass.depthWriteMask;
    webGpuResourceRepository.draw(this.c, primitive, material, renderPass, cameraSID, isZWrite, displayIdx);
  }
  /**
   * Whether the depth prepass can run for the render pass: it must be enabled, draw the scene itself (render passes
   * with a material override such as shadow maps and post effects are excluded), and write depth.
   */
  VK(renderPass) {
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
    const cameraSID = this.TK(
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
  TK(renderPass, displayIdx, isVRMainPass) {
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
    this.SK.destroy();
    this.c.webGpuResourceRepository._destroyGpuCulling();
  }
};
export {
  WebGpuStrategyBasic
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vc3JjL3dlYmdwdS9XZWJHcHVTdHJhdGVneUJhc2ljLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgeyBBbmltYXRpb25Db21wb25lbnQgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvQW5pbWF0aW9uL0FuaW1hdGlvbkNvbXBvbmVudCc7XG5pbXBvcnQgeyBCbGVuZFNoYXBlQ29tcG9uZW50IH0gZnJvbSAnLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL0JsZW5kU2hhcGUvQmxlbmRTaGFwZUNvbXBvbmVudCc7XG5pbXBvcnQgeyBDYW1lcmFDb21wb25lbnQgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvQ2FtZXJhL0NhbWVyYUNvbXBvbmVudCc7XG5pbXBvcnQgeyBfZ2V0Q2FtZXJhQ29udHJvbGxlclVwZGF0ZUNvdW50IH0gZnJvbSAnLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL0NhbWVyYUNvbnRyb2xsZXIvQ2FtZXJhQ29udHJvbGxlclVwZGF0ZUNvdW50JztcbmltcG9ydCB7IExpZ2h0Q29tcG9uZW50IH0gZnJvbSAnLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL0xpZ2h0L0xpZ2h0Q29tcG9uZW50JztcbmltcG9ydCB7IE1lc2hDb21wb25lbnQgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvTWVzaC9NZXNoQ29tcG9uZW50JztcbmltcG9ydCB7IFNjZW5lR3JhcGhDb21wb25lbnQgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvU2NlbmVHcmFwaC9TY2VuZUdyYXBoQ29tcG9uZW50JztcbmltcG9ydCB7IFRyYW5zZm9ybUNvbXBvbmVudCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9UcmFuc2Zvcm0vVHJhbnNmb3JtQ29tcG9uZW50JztcbmltcG9ydCB7IEFscGhhTW9kZSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvQWxwaGFNb2RlJztcbmltcG9ydCB0eXBlIHtcbiAgZ2V0U2hhZGVyUHJvcGVydHlGdW5jT2ZHbG9iYWxEYXRhUmVwb3NpdG9yeSxcbiAgZ2V0U2hhZGVyUHJvcGVydHlGdW5jT2ZNYXRlcmlhbCxcbn0gZnJvbSAnLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9TaGFkZXJTZW1hbnRpY3MnO1xuaW1wb3J0IHsgU2hhZGVyVHlwZSwgdHlwZSBTaGFkZXJUeXBlRW51bSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvU2hhZGVyVHlwZSc7XG5pbXBvcnQgeyBQcmltaXRpdmUgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgdHlwZSB7IE1hdGVyaWFsIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9tYXRlcmlhbHMvY29yZS9NYXRlcmlhbCc7XG5pbXBvcnQgeyBMb2dnZXIgfSBmcm9tICcuLi9mb3VuZGF0aW9uL21pc2MvTG9nZ2VyJztcbmltcG9ydCB0eXBlIHsgQ0dBUElTdHJhdGVneSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvQ0dBUElTdHJhdGVneSc7XG5pbXBvcnQgeyBpc1NraXBEcmF3aW5nIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9yZW5kZXJlci9SZW5kZXJpbmdDb21tb25NZXRob2RzJztcbmltcG9ydCB0eXBlIHsgUmVuZGVyUGFzcyB9IGZyb20gJy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvUmVuZGVyUGFzcyc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgdHlwZSB7IENvdW50LCBJbmRleCwgUHJpbWl0aXZlVUlEIH0gZnJvbSAnLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHsgZ2V0V2dzbEdsb2JhbFByb3BlcnR5QWNjZXNzb3IsIGdldFdnc2xNYXRlcmlhbFByb3BlcnR5QWNjZXNzb3IgfSBmcm9tICcuL1NoYWRlclByb3BlcnR5QWNjZXNzb3JXR1NMJztcbmltcG9ydCB7IF9jcmVhdGVXZWJHcHVTaGFkZXJQcm9ncmFtIH0gZnJvbSAnLi9XZWJHcHVTaGFkZXJQcm9ncmFtQnVpbGRlcic7XG5pbXBvcnQgeyBXZWJHcHVTdHJhdGVneVN0b3JhZ2UgfSBmcm9tICcuL1dlYkdwdVN0cmF0ZWd5U3RvcmFnZSc7XG5pbXBvcnQge1xuICBnZXRNb3JwaGVkUG9zaXRpb25HZXR0ZXIsXG4gIGdldFZlcnRleFNoYWRlck1ldGhvZERlZmluaXRpb25zX3N0b3JhZ2VCdWZmZXIsXG59IGZyb20gJy4vV2ViR3B1VmVydGV4U2hhZGVyRGVmaW5pdGlvbnMnO1xuXG4vKipcbiAqIEJhc2ljIFdlYkdQVSByZW5kZXJpbmcgc3RyYXRlZ3kgaW1wbGVtZW50YXRpb24gdGhhdCBoYW5kbGVzIG1lc2ggcmVuZGVyaW5nLFxuICogc3RvcmFnZSBidWZmZXIgbWFuYWdlbWVudCwgYW5kIHNoYWRlciBwcm9ncmFtIHNldHVwIGZvciBXZWJHUFUtYmFzZWQgcmVuZGVyaW5nIHBpcGVsaW5lLlxuICpcbiAqIFRoaXMgY2xhc3MgcHJvdmlkZXMgYSBjb21wbGV0ZSByZW5kZXJpbmcgc29sdXRpb24gdXNpbmcgV2ViR1BVIEFQSSwgaW5jbHVkaW5nOlxuICogLSBTdG9yYWdlIGJ1ZmZlciBtYW5hZ2VtZW50IGZvciBlZmZpY2llbnQgR1BVIGRhdGEgdHJhbnNmZXJcbiAqIC0gU2hhZGVyIHByb2dyYW0gY29tcGlsYXRpb24gYW5kIHNldHVwXG4gKiAtIE1vcnBoIHRhcmdldCBhbmQgYmxlbmQgc2hhcGUgaGFuZGxpbmdcbiAqIC0gQ2FtZXJhIGFuZCB0cmFuc2Zvcm0gbWF0cml4IHVwZGF0ZXNcbiAqIC0gUmVuZGVyIHBhc3MgZXhlY3V0aW9uIHdpdGggcHJvcGVyIHByaW1pdGl2ZSBzb3J0aW5nXG4gKlxuICogQGV4YW1wbGVcbiAqIGBgYHR5cGVzY3JpcHRcbiAqIGNvbnN0IHN0cmF0ZWd5ID0gV2ViR3B1U3RyYXRlZ3lCYXNpYy5nZXRJbnN0YW5jZSgpO1xuICogc3RyYXRlZ3kucHJlcmVuZGVyKCk7XG4gKiBzdHJhdGVneS5jb21tb25fJHJlbmRlcihwcmltaXRpdmVVaWRzLCByZW5kZXJQYXNzLCB0aWNrQ291bnQpO1xuICogYGBgXG4gKi9cbmV4cG9ydCBjbGFzcyBXZWJHcHVTdHJhdGVneUJhc2ljIGltcGxlbWVudHMgQ0dBUElTdHJhdGVneSB7XG4gIHByaXZhdGUgX19lbmdpbmU6IEVuZ2luZTtcblxuICBwcml2YXRlIF9fbGFzdE1hdGVyaWFsc1VwZGF0ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19sYXN0TGlnaHRDbHVzdGVyRGF0YVZlcnNpb24gPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RMaWdodENvbXBvbmVudHNVcGRhdGVDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fbGFzdEdwdUluc3RhbmNlRGF0YVZlcnNpb24gPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RTY2VuZUdyYXBoQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19sYXN0Q2FtZXJhQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19sYXN0Q2FtZXJhQ29udHJvbGxlckNvbXBvbmVudHNVcGRhdGVDb3VudCA9IC0xO1xuXG4gIHByaXZhdGUgX19sYXN0QmxlbmRTaGFwZUNvbXBvbmVudHNVcGRhdGVDb3VudEZvcldlaWdodHMgPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RNb3JwaE1heEluZGV4ID0gLTE7XG4gIHByaXZhdGUgX19jb3VudE9mQmxlbmRTaGFwZUNvbXBvbmVudHMgPSAtMTtcblxuICBwcml2YXRlIF9fc3RvcmFnZTogV2ViR3B1U3RyYXRlZ3lTdG9yYWdlO1xuXG4gIHByaXZhdGUgY29uc3RydWN0b3IoZW5naW5lOiBFbmdpbmUpIHtcbiAgICB0aGlzLl9fZW5naW5lID0gZW5naW5lO1xuICAgIHRoaXMuX19zdG9yYWdlID0gbmV3IFdlYkdwdVN0cmF0ZWd5U3RvcmFnZShlbmdpbmUpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHNpbmdsZXRvbiBpbnN0YW5jZSBvZiBXZWJHcHVTdHJhdGVneUJhc2ljLlxuICAgKiBDcmVhdGVzIGEgbmV3IGluc3RhbmNlIGlmIG5vbmUgZXhpc3RzLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgc2luZ2xldG9uIGluc3RhbmNlIG9mIFdlYkdwdVN0cmF0ZWd5QmFzaWNcbiAgICovXG4gIHN0YXRpYyBpbml0KGVuZ2luZTogRW5naW5lKSB7XG4gICAgcmV0dXJuIG5ldyBXZWJHcHVTdHJhdGVneUJhc2ljKGVuZ2luZSk7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIHZlcnRleCBzaGFkZXIgbWV0aG9kIGRlZmluaXRpb25zIGZvciBzdG9yYWdlIGJ1ZmZlciBhY2Nlc3MuXG4gICAqIFRoZXNlIG1ldGhvZHMgcHJvdmlkZSBzdGFuZGFyZGl6ZWQgYWNjZXNzIHRvIHRyYW5zZm9ybSBtYXRyaWNlcywgdmlzaWJpbGl0eSBmbGFncyxcbiAgICogYW5kIG1vcnBoaW5nIGZ1bmN0aW9uYWxpdHkgaW4gdmVydGV4IHNoYWRlcnMuXG4gICAqXG4gICAqIEByZXR1cm5zIFdHU0wgc2hhZGVyIGNvZGUgY29udGFpbmluZyBoZWxwZXIgZnVuY3Rpb25zIGZvciBzdG9yYWdlIGJ1ZmZlciBhY2Nlc3NcbiAgICovXG4gIHN0YXRpYyBnZXRWZXJ0ZXhTaGFkZXJNZXRob2REZWZpbml0aW9uc19zdG9yYWdlQnVmZmVyKGVuZ2luZTogRW5naW5lLCBzaGFkZXJUeXBlOiBTaGFkZXJUeXBlRW51bSkge1xuICAgIHJldHVybiBnZXRWZXJ0ZXhTaGFkZXJNZXRob2REZWZpbml0aW9uc19zdG9yYWdlQnVmZmVyKGVuZ2luZSwgc2hhZGVyVHlwZSk7XG4gIH1cblxuICAvKipcbiAgICogTG9hZHMgYW5kIHByZXBhcmVzIGEgbWVzaCBjb21wb25lbnQgZm9yIHJlbmRlcmluZy5cbiAgICogU2V0cyB1cCB2ZXJ0ZXggYnVmZmVyIG9iamVjdHMgKFZCTykgYW5kIHZlcnRleCBhcnJheSBvYmplY3RzIChWQU8pIGlmIG5vdCBhbHJlYWR5IGRvbmUuXG4gICAqXG4gICAqIEBwYXJhbSBtZXNoQ29tcG9uZW50IC0gVGhlIG1lc2ggY29tcG9uZW50IHRvIGxvYWRcbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgbWVzaCB3YXMgc3VjY2Vzc2Z1bGx5IGxvYWRlZCwgZmFsc2UgaWYgdGhlIG1lc2ggaXMgbnVsbFxuICAgKi9cbiAgJGxvYWQobWVzaENvbXBvbmVudDogTWVzaENvbXBvbmVudCk6IGJvb2xlYW4ge1xuICAgIGNvbnN0IG1lc2ggPSBtZXNoQ29tcG9uZW50Lm1lc2g7XG4gICAgaWYgKG1lc2ggPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cblxuICAgIC8vIHNldHVwIFZCTyBhbmQgVkFPXG4gICAgaWYgKCFtZXNoLmlzU2V0VXBEb25lKCkpIHtcbiAgICAgIG1lc2guX3VwZGF0ZVZCT0FuZFZBTygpO1xuICAgIH1cblxuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIFBlcmZvcm1zIGNvbW1vbiBsb2FkaW5nIG9wZXJhdGlvbnMgcmVxdWlyZWQgZm9yIHRoZSBXZWJHUFUgc3RyYXRlZ3kuXG4gICAqIEluaXRpYWxpemVzIG1vcnBoIHRhcmdldCBhcnJheXMgYW5kIHVwZGF0ZXMgYmxlbmQgc2hhcGUgc3RvcmFnZSBidWZmZXJzIHdoZW4gbmVlZGVkLlxuICAgKi9cbiAgY29tbW9uXyRsb2FkKCk6IHZvaWQge1xuICAgIHRoaXMuX19zdG9yYWdlLmluaXRNb3JwaFVuaWZvcm1CdWZmZXJzKCk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB1cCBzaGFkZXIgcHJvZ3JhbXMgZm9yIGFsbCBwcmltaXRpdmVzIGluIHRoZSBnaXZlbiBtZXNoIGNvbXBvbmVudC5cbiAgICogSXRlcmF0ZXMgdGhyb3VnaCBhbGwgcHJpbWl0aXZlcyBhbmQgZW5zdXJlcyB0aGVpciBtYXRlcmlhbHMgaGF2ZSBwcm9wZXIgc2hhZGVyIHByb2dyYW1zLlxuICAgKlxuICAgKiBAcGFyYW0gbWVzaENvbXBvbmVudCAtIFRoZSBtZXNoIGNvbXBvbmVudCBjb250YWluaW5nIHByaW1pdGl2ZXMgdG8gc2V0dXBcbiAgICovXG4gIHByaXZhdGUgX19zZXR1cFNoYWRlclByb2dyYW1Gb3JNZXNoQ29tcG9uZW50KG1lc2hDb21wb25lbnQ6IE1lc2hDb21wb25lbnQpIHtcbiAgICBpZiAobWVzaENvbXBvbmVudC5tZXNoID09IG51bGwpIHtcbiAgICAgIE1lc2hDb21wb25lbnQuYWxlcnROb01lc2hTZXQobWVzaENvbXBvbmVudCk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgcHJpbWl0aXZlTnVtID0gbWVzaENvbXBvbmVudC5tZXNoLmdldFByaW1pdGl2ZU51bWJlcigpO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgcHJpbWl0aXZlTnVtOyBpKyspIHtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IG1lc2hDb21wb25lbnQubWVzaC5nZXRQcmltaXRpdmVBdChpKTtcbiAgICAgIGNvbnN0IG1hdGVyaWFsID0gcHJpbWl0aXZlLm1hdGVyaWFsO1xuICAgICAgdGhpcy5fc2V0dXBTaGFkZXJQcm9ncmFtKG1hdGVyaWFsLCBwcmltaXRpdmUpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHVwIGEgc2hhZGVyIHByb2dyYW0gZm9yIGEgc3BlY2lmaWMgbWF0ZXJpYWwgYW5kIHByaW1pdGl2ZSBjb21iaW5hdGlvbi5cbiAgICogSGFuZGxlcyBzaGFkZXIgY29tcGlsYXRpb24gZXJyb3JzIGJ5IGZhbGxpbmcgYmFjayB0byBiYWNrdXAgbWF0ZXJpYWxzIHdoZW4gbmVjZXNzYXJ5LlxuICAgKlxuICAgKiBAcGFyYW0gbWF0ZXJpYWwgLSBUaGUgbWF0ZXJpYWwgdG8gc2V0dXAgdGhlIHNoYWRlciBmb3JcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBwcmltaXRpdmUgdGhhdCB3aWxsIHVzZSB0aGlzIG1hdGVyaWFsXG4gICAqL1xuICBwcml2YXRlIF9zZXR1cFNoYWRlclByb2dyYW0obWF0ZXJpYWw6IE1hdGVyaWFsLCBwcmltaXRpdmU6IFByaW1pdGl2ZSkge1xuICAgIGlmIChtYXRlcmlhbCA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgaWYgKG1hdGVyaWFsLmlzU2hhZGVyUHJvZ3JhbVJlYWR5KHByaW1pdGl2ZSkpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICB0cnkge1xuICAgICAgdGhpcy5zZXR1cFNoYWRlckZvck1hdGVyaWFsKFxuICAgICAgICBtYXRlcmlhbCxcbiAgICAgICAgcHJpbWl0aXZlLFxuICAgICAgICBnZXRWZXJ0ZXhTaGFkZXJNZXRob2REZWZpbml0aW9uc19zdG9yYWdlQnVmZmVyKHRoaXMuX19lbmdpbmUsIFNoYWRlclR5cGUuVmVydGV4U2hhZGVyKSxcbiAgICAgICAgZ2V0VmVydGV4U2hhZGVyTWV0aG9kRGVmaW5pdGlvbnNfc3RvcmFnZUJ1ZmZlcih0aGlzLl9fZW5naW5lLCBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyKSxcbiAgICAgICAgZ2V0V2dzbEdsb2JhbFByb3BlcnR5QWNjZXNzb3IsXG4gICAgICAgIGdldFdnc2xNYXRlcmlhbFByb3BlcnR5QWNjZXNzb3IsXG4gICAgICAgIGdldE1vcnBoZWRQb3NpdGlvbkdldHRlcih0aGlzLl9fZW5naW5lKVxuICAgICAgKTtcbiAgICAgIHByaW1pdGl2ZS5fYmFja3VwTWF0ZXJpYWwoKTtcbiAgICB9IGNhdGNoIChlKSB7XG4gICAgICBMb2dnZXIuZGVmYXVsdC5lcnJvcihlIGFzIHN0cmluZyk7XG4gICAgICBwcmltaXRpdmUuX3Jlc3RvcmVNYXRlcmlhbCgpO1xuICAgICAgdGhpcy5zZXR1cFNoYWRlckZvck1hdGVyaWFsKFxuICAgICAgICBwcmltaXRpdmUubWF0ZXJpYWwsXG4gICAgICAgIHByaW1pdGl2ZSxcbiAgICAgICAgZ2V0VmVydGV4U2hhZGVyTWV0aG9kRGVmaW5pdGlvbnNfc3RvcmFnZUJ1ZmZlcih0aGlzLl9fZW5naW5lLCBTaGFkZXJUeXBlLlZlcnRleFNoYWRlciksXG4gICAgICAgIGdldFZlcnRleFNoYWRlck1ldGhvZERlZmluaXRpb25zX3N0b3JhZ2VCdWZmZXIodGhpcy5fX2VuZ2luZSwgU2hhZGVyVHlwZS5QaXhlbFNoYWRlciksXG4gICAgICAgIGdldFdnc2xHbG9iYWxQcm9wZXJ0eUFjY2Vzc29yLFxuICAgICAgICBnZXRXZ3NsTWF0ZXJpYWxQcm9wZXJ0eUFjY2Vzc29yLFxuICAgICAgICBnZXRNb3JwaGVkUG9zaXRpb25HZXR0ZXIodGhpcy5fX2VuZ2luZSlcbiAgICAgICk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdXAgc2hhZGVyIHByb2dyYW1zIGZvciBtYXRlcmlhbHMgdXNpbmcgdGhlIFdlYkdQVSByZW5kZXJpbmcgc3RyYXRlZ3kuXG4gICAqIFRoaXMgbWV0aG9kIG9yY2hlc3RyYXRlcyB0aGUgc2hhZGVyIGNvbXBpbGF0aW9uIHByb2Nlc3MgYnkgcHJvdmlkaW5nIHRoZSBuZWNlc3NhcnlcbiAgICogbWV0aG9kIGRlZmluaXRpb25zIGFuZCBwcm9wZXJ0eSBzZXR0ZXJzLlxuICAgKlxuICAgKiBAcGFyYW0gbWF0ZXJpYWwgLSBUaGUgbWF0ZXJpYWwgdG8gY3JlYXRlIHNoYWRlciBwcm9ncmFtcyBmb3JcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBwcmltaXRpdmUgZ2VvbWV0cnkgdGhhdCB3aWxsIHVzZSB0aGlzIG1hdGVyaWFsXG4gICAqIEBwYXJhbSB2ZXJ0ZXhTaGFkZXJNZXRob2REZWZpbml0aW9uc0ZvclZlcnRleFNoYWRlciAtIFdHU0wgY29kZSBjb250YWluaW5nIHZlcnRleCBzaGFkZXIgaGVscGVyIG1ldGhvZHNcbiAgICogQHBhcmFtIHZlcnRleFNoYWRlck1ldGhvZERlZmluaXRpb25zRm9yUGl4ZWxTaGFkZXIgLSBXR1NMIGNvZGUgY29udGFpbmluZyBwaXhlbCBzaGFkZXIgaGVscGVyIG1ldGhvZHNcbiAgICogQHBhcmFtIHByb3BlcnR5U2V0dGVyIC0gRnVuY3Rpb24gdG8gZ2VuZXJhdGUgcHJvcGVydHkgYWNjZXNzb3IgbWV0aG9kc1xuICAgKi9cbiAgcHVibGljIHNldHVwU2hhZGVyRm9yTWF0ZXJpYWwoXG4gICAgbWF0ZXJpYWw6IE1hdGVyaWFsLFxuICAgIHByaW1pdGl2ZTogUHJpbWl0aXZlLFxuICAgIHZlcnRleFNoYWRlck1ldGhvZERlZmluaXRpb25zRm9yVmVydGV4U2hhZGVyOiBzdHJpbmcsXG4gICAgdmVydGV4U2hhZGVyTWV0aG9kRGVmaW5pdGlvbnNGb3JQaXhlbFNoYWRlcjogc3RyaW5nLFxuICAgIHByb3BlcnR5U2V0dGVyT2ZHbG9iYWxEYXRhUmVwb3NpdG9yeTogZ2V0U2hhZGVyUHJvcGVydHlGdW5jT2ZHbG9iYWxEYXRhUmVwb3NpdG9yeSxcbiAgICBwcm9wZXJ0eVNldHRlck9mTWF0ZXJpYWw6IGdldFNoYWRlclByb3BlcnR5RnVuY09mTWF0ZXJpYWwsXG4gICAgbW9ycGhlZFBvc2l0aW9uR2V0dGVyOiBzdHJpbmdcbiAgKTogdm9pZCB7XG4gICAgY29uc3QgcHJvZ3JhbVVpZCA9IF9jcmVhdGVXZWJHcHVTaGFkZXJQcm9ncmFtKFxuICAgICAgdGhpcy5fX2VuZ2luZSxcbiAgICAgIG1hdGVyaWFsLFxuICAgICAgcHJpbWl0aXZlLFxuICAgICAgdmVydGV4U2hhZGVyTWV0aG9kRGVmaW5pdGlvbnNGb3JWZXJ0ZXhTaGFkZXIsXG4gICAgICB2ZXJ0ZXhTaGFkZXJNZXRob2REZWZpbml0aW9uc0ZvclBpeGVsU2hhZGVyLFxuICAgICAgcHJvcGVydHlTZXR0ZXJPZkdsb2JhbERhdGFSZXBvc2l0b3J5LFxuICAgICAgcHJvcGVydHlTZXR0ZXJPZk1hdGVyaWFsLFxuICAgICAgbW9ycGhlZFBvc2l0aW9uR2V0dGVyXG4gICAgKTtcbiAgICBtYXRlcmlhbC5fcmVnaXN0ZXJTaGFkZXJQcm9ncmFtKHByaW1pdGl2ZSwgcHJvZ3JhbVVpZCk7XG4gIH1cblxuICAvKipcbiAgICogUGVyZm9ybXMgcHJlLXJlbmRlcmluZyBvcGVyYXRpb25zIHJlcXVpcmVkIGJlZm9yZSBkcmF3aW5nLlxuICAgKiBVcGRhdGVzIHN0b3JhZ2UgYnVmZmVycyB3aGVuIGNvbXBvbmVudHMgaGF2ZSBiZWVuIG1vZGlmaWVkIGFuZCBoYW5kbGVzIG1vcnBoIHRhcmdldCB1cGRhdGVzLlxuICAgKiBUaGlzIG1ldGhvZCBzaG91bGQgYmUgY2FsbGVkIG9uY2UgcGVyIGZyYW1lIGJlZm9yZSBhbnkgcmVuZGVyaW5nIG9wZXJhdGlvbnMuXG4gICAqL1xuICBwcmVyZW5kZXIoKTogdm9pZCB7XG4gICAgLy8gUmUtdXBsb2FkIHRoZSBHUFUgaW5zdGFuY2UgZGF0YSB3aGVuIGFueSBvZiBpdHMgc291cmNlcyBjaGFuZ2VkLiBUaGUgbGlnaHQgY2x1c3RlciBzeXN0ZW0gd3JpdGVzIHRoZVxuICAgIC8vIGFsbC1saWdodCBsaXN0IGFuZCB0aGUgY2x1c3RlciB0YWJsZXMgaW50byB0aGUgc2FtZSBzdG9yYWdlIGJ1ZmZlciwgc28gaXRzIGBkYXRhVmVyc2lvbmAgaXMgY29tcGFyZWQgaGVyZVxuICAgIC8vIGxpa2UgdGhlIGNvbXBvbmVudCB1cGRhdGUgY291bnRzLlxuICAgIGlmIChcbiAgICAgIEFuaW1hdGlvbkNvbXBvbmVudC5nZXRJc0FuaW1hdGluZyh0aGlzLl9fZW5naW5lKSB8fFxuICAgICAgVHJhbnNmb3JtQ29tcG9uZW50LmdldFVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpICE9PSB0aGlzLl9fbGFzdFRyYW5zZm9ybUNvbXBvbmVudHNVcGRhdGVDb3VudCB8fFxuICAgICAgU2NlbmVHcmFwaENvbXBvbmVudC5nZXRVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKSAhPT0gdGhpcy5fX2xhc3RTY2VuZUdyYXBoQ29tcG9uZW50c1VwZGF0ZUNvdW50IHx8XG4gICAgICBDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudENhbWVyYVVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpICE9PSB0aGlzLl9fbGFzdENhbWVyYUNvbXBvbmVudHNVcGRhdGVDb3VudCB8fFxuICAgICAgX2dldENhbWVyYUNvbnRyb2xsZXJVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKSAhPT0gdGhpcy5fX2xhc3RDYW1lcmFDb250cm9sbGVyQ29tcG9uZW50c1VwZGF0ZUNvdW50IHx8XG4gICAgICB0aGlzLl9fZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5zdGF0ZVZlcnNpb24gIT09IHRoaXMuX19sYXN0TWF0ZXJpYWxzVXBkYXRlQ291bnQgfHxcbiAgICAgIHRoaXMuX19lbmdpbmUubGlnaHRDbHVzdGVyU3lzdGVtLmRhdGFWZXJzaW9uICE9PSB0aGlzLl9fbGFzdExpZ2h0Q2x1c3RlckRhdGFWZXJzaW9uIHx8XG4gICAgICBMaWdodENvbXBvbmVudC5nZXRVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKSAhPT0gdGhpcy5fX2xhc3RMaWdodENvbXBvbmVudHNVcGRhdGVDb3VudCB8fFxuICAgICAgdGhpcy5fX2VuZ2luZS5fZ3B1SW5zdGFuY2VEYXRhVmVyc2lvbiAhPT0gdGhpcy5fX2xhc3RHcHVJbnN0YW5jZURhdGFWZXJzaW9uXG4gICAgKSB7XG4gICAgICBjb25zdCBpc1N0b3JhZ2VCdWZmZXJSZWNyZWF0ZWQgPSB0aGlzLl9fc3RvcmFnZS5jcmVhdGVBbmRVcGRhdGVTdG9yYWdlQnVmZmVyKCk7XG4gICAgICAvLyBUaGUgR1BVIGN1bGxpbmcgcmVhZHMgdGhlIHRyYW5zZm9ybXMgYW5kIHRoZSB2aXNpYmlsaXR5IG9mIHRoZSBpbnN0YW5jZXMgZnJvbSB0aGUgR1BVIGluc3RhbmNlIGRhdGEuXG4gICAgICB0aGlzLl9fZW5naW5lLndlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5fbWFya0dwdUN1bGxpbmdJbnB1dHNEaXJ0eSgpO1xuICAgICAgLy8gVGhlIGNvbXB1dGUgc2hhZGVycyByZWJ1aWxkIHRoZSBsaWdodCBjbHVzdGVycyB3aGVuIHRoZWlyIGlucHV0cyBjaGFuZ2VkLCBhbmQgYWZ0ZXIgYSBuZXcgc3RvcmFnZSBidWZmZXIgd2FzXG4gICAgICAvLyBjcmVhdGVkIGZyb20gdGhlIENQVSBkYXRhICh3aGljaCBkb2VzIG5vdCBjb250YWluIHRoZSBjbHVzdGVycyBidWlsdCBvbiB0aGUgR1BVKS5cbiAgICAgIC8vIFRoZSBvcmRlciBtYXR0ZXJzOiB0aGUgYnVpbGQgZGlzcGF0Y2hlcyBtdXN0IGJlIHJlY29yZGVkIGFmdGVyIHRoZSB1cGxvYWRzLCBzbyB0aGF0IHRoZXkgb3ZlcndyaXRlIHRoZVxuICAgICAgLy8gKHN0YWxlIG9yIHplcm9lZCkgY2x1c3RlciByZWdpb25zIG9mIHRoZSBDUFUgZGF0YS5cbiAgICAgIGNvbnN0IGxpZ2h0Q2x1c3RlckRhdGFWZXJzaW9uID0gdGhpcy5fX2VuZ2luZS5saWdodENsdXN0ZXJTeXN0ZW0uZGF0YVZlcnNpb247XG4gICAgICB0aGlzLl9fc3RvcmFnZS51cGRhdGVMaWdodENsdXN0ZXJzKGxpZ2h0Q2x1c3RlckRhdGFWZXJzaW9uLCBpc1N0b3JhZ2VCdWZmZXJSZWNyZWF0ZWQpO1xuICAgICAgdGhpcy5fX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgPSBUcmFuc2Zvcm1Db21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSk7XG4gICAgICB0aGlzLl9fbGFzdFNjZW5lR3JhcGhDb21wb25lbnRzVXBkYXRlQ291bnQgPSBTY2VuZUdyYXBoQ29tcG9uZW50LmdldFVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpO1xuICAgICAgdGhpcy5fX2xhc3RDYW1lcmFDb21wb25lbnRzVXBkYXRlQ291bnQgPSBDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudENhbWVyYVVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpO1xuICAgICAgdGhpcy5fX2xhc3RDYW1lcmFDb250cm9sbGVyQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gX2dldENhbWVyYUNvbnRyb2xsZXJVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKTtcbiAgICAgIHRoaXMuX19sYXN0TWF0ZXJpYWxzVXBkYXRlQ291bnQgPSB0aGlzLl9fZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5zdGF0ZVZlcnNpb247XG4gICAgICB0aGlzLl9fbGFzdExpZ2h0Q2x1c3RlckRhdGFWZXJzaW9uID0gdGhpcy5fX2VuZ2luZS5saWdodENsdXN0ZXJTeXN0ZW0uZGF0YVZlcnNpb247XG4gICAgICB0aGlzLl9fbGFzdExpZ2h0Q29tcG9uZW50c1VwZGF0ZUNvdW50ID0gTGlnaHRDb21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSk7XG4gICAgICB0aGlzLl9fbGFzdEdwdUluc3RhbmNlRGF0YVZlcnNpb24gPSB0aGlzLl9fZW5naW5lLl9ncHVJbnN0YW5jZURhdGFWZXJzaW9uO1xuICAgIH1cblxuICAgIGNvbnN0IG1vcnBoTWF4SW5kZXggPSBQcmltaXRpdmUuZ2V0UHJpbWl0aXZlQ291bnRIYXNNb3JwaCgpO1xuICAgIGlmIChtb3JwaE1heEluZGV4ICE9PSB0aGlzLl9fbGFzdE1vcnBoTWF4SW5kZXgpIHtcbiAgICAgIHRoaXMuX19zdG9yYWdlLmNyZWF0ZU9yVXBkYXRlU3RvcmFnZUJsZW5kU2hhcGVCdWZmZXIoKTtcbiAgICAgIHRoaXMuX19sYXN0TW9ycGhNYXhJbmRleCA9IG1vcnBoTWF4SW5kZXg7XG4gICAgICAvLyBUaGUgdmVydGV4IGRlZm9ybWF0aW9uIG9mIHRoZSBHUFUgY3VsbGluZyByZWFkcyB0aGUgbW9ycGggdGFyZ2V0cy5cbiAgICAgIHRoaXMuX19lbmdpbmUud2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5Ll9tYXJrR3B1Q3VsbGluZ0lucHV0c0RpcnR5KCk7XG4gICAgfVxuXG4gICAgaWYgKFxuICAgICAgQmxlbmRTaGFwZUNvbXBvbmVudC51cGRhdGVDb3VudCAhPT0gdGhpcy5fX2xhc3RCbGVuZFNoYXBlQ29tcG9uZW50c1VwZGF0ZUNvdW50Rm9yV2VpZ2h0cyB8fFxuICAgICAgQmxlbmRTaGFwZUNvbXBvbmVudC5nZXRDb3VudE9mQmxlbmRTaGFwZUNvbXBvbmVudHModGhpcy5fX2VuZ2luZSkgIT09IHRoaXMuX19jb3VudE9mQmxlbmRTaGFwZUNvbXBvbmVudHNcbiAgICApIHtcbiAgICAgIHRoaXMuX19zdG9yYWdlLnVwZGF0ZU1vcnBoV2VpZ2h0c1VuaWZvcm1CdWZmZXIoKTtcbiAgICAgIC8vIFRoZSB2ZXJ0ZXggZGVmb3JtYXRpb24gb2YgdGhlIEdQVSBjdWxsaW5nIHJlYWRzIHRoZSBibGVuZCBzaGFwZSB3ZWlnaHRzLlxuICAgICAgdGhpcy5fX2VuZ2luZS53ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuX21hcmtHcHVDdWxsaW5nSW5wdXRzRGlydHkoKTtcbiAgICAgIHRoaXMuX19sYXN0QmxlbmRTaGFwZUNvbXBvbmVudHNVcGRhdGVDb3VudEZvcldlaWdodHMgPSBCbGVuZFNoYXBlQ29tcG9uZW50LnVwZGF0ZUNvdW50O1xuICAgICAgdGhpcy5fX2NvdW50T2ZCbGVuZFNoYXBlQ29tcG9uZW50cyA9IEJsZW5kU2hhcGVDb21wb25lbnQuZ2V0Q291bnRPZkJsZW5kU2hhcGVDb21wb25lbnRzKHRoaXMuX19lbmdpbmUpO1xuICAgICAgdGhpcy5fX2VuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuX21ha2VTaGFkZXJJbnZhbGlkYXRlVG9Nb3JwaE1hdGVyaWFscygpO1xuICAgIH0gZWxzZSB7XG4gICAgICB0aGlzLl9fc3RvcmFnZS5zZXR0bGVQcmV2aW91c01vcnBoV2VpZ2h0cygpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBNYWluIHJlbmRlcmluZyBtZXRob2QgdGhhdCBkcmF3cyBhbGwgcHJpbWl0aXZlcyBpbiB0aGUgc3BlY2lmaWVkIHJlbmRlciBwYXNzLlxuICAgKiBIYW5kbGVzIGRpZmZlcmVudCBwcmltaXRpdmUgdHlwZXMgKG9wYXF1ZSwgdHJhbnNsdWNlbnQsIGJsZW5kKSB3aXRoIGFwcHJvcHJpYXRlIGRlcHRoIHdyaXRpbmcgc2V0dGluZ3MuXG4gICAqXG4gICAqIEBwYXJhbSBwcmltaXRpdmVVaWRzIC0gQXJyYXkgb2YgcHJpbWl0aXZlIFVJRHMgdG8gcmVuZGVyLCBzb3J0ZWQgYnkgcmVuZGVyaW5nIG9yZGVyXG4gICAqIEBwYXJhbSByZW5kZXJQYXNzIC0gVGhlIHJlbmRlciBwYXNzIGNvbmZpZ3VyYXRpb24gY29udGFpbmluZyByZW5kZXJpbmcgc2V0dGluZ3NcbiAgICogQHBhcmFtIHJlbmRlclBhc3NUaWNrQ291bnQgLSBDdXJyZW50IHRpY2sgY291bnQgZm9yIGFuaW1hdGlvbiBhbmQgdGltaW5nIHB1cnBvc2VzXG4gICAqIEBwYXJhbSBkaXNwbGF5SWR4IC0gVGhlIGluZGV4IG9mIHRoZSBkaXNwbGF5IHRvIHJlbmRlciB0b1xuICAgKiBAcmV0dXJucyBUcnVlIGlmIGFueSBwcmltaXRpdmVzIHdlcmUgc3VjY2Vzc2Z1bGx5IHJlbmRlcmVkXG4gICAqL1xuICBjb21tb25fJHJlbmRlcihcbiAgICBwcmltaXRpdmVVaWRzOiBQcmltaXRpdmVVSURbXSxcbiAgICByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLFxuICAgIF9yZW5kZXJQYXNzVGlja0NvdW50OiBDb3VudCxcbiAgICBkaXNwbGF5SWR4OiBJbmRleFxuICApOiBib29sZWFuIHtcbiAgICBpZiAocmVuZGVyUGFzcy5pc0J1ZmZlckxlc3NSZW5kZXJpbmdNb2RlKCkpIHtcbiAgICAgIHRoaXMuX19yZW5kZXJXaXRob3V0QnVmZmVycyhyZW5kZXJQYXNzLCBkaXNwbGF5SWR4KTtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cblxuICAgIGxldCByZW5kZXJlZFNvbWV0aGluZyA9IGZhbHNlO1xuICAgIGNvbnN0IGlzWldyaXRlID0gcmVuZGVyUGFzcy5pc0RlcHRoVGVzdCAmJiByZW5kZXJQYXNzLmRlcHRoV3JpdGVNYXNrO1xuICAgIGNvbnN0IHVzZURlcHRoUHJlcGFzcyA9IHRoaXMuX19pc0RlcHRoUHJlcGFzc0F2YWlsYWJsZShyZW5kZXJQYXNzKTtcbiAgICAvLyBEcmF3IHRoZSBvcGFxdWUgcHJpbWl0aXZlcyBkZXB0aC1vbmx5IGZpcnN0LCBzbyB0aGUgY29sb3IgcGFzcyBjYW4gcmVqZWN0IGhpZGRlbiBmcmFnbWVudHMgYmVmb3JlIHNoYWRpbmcuXG4gICAgaWYgKHVzZURlcHRoUHJlcGFzcykge1xuICAgICAgZm9yIChsZXQgaSA9IHJlbmRlclBhc3MuX2xhc3RPcGFxdWVJbmRleDsgaSA+PSAwOyBpLS0pIHtcbiAgICAgICAgdGhpcy5yZW5kZXJJbm5lcihwcmltaXRpdmVVaWRzW2ldLCByZW5kZXJQYXNzLCB0cnVlLCBkaXNwbGF5SWR4LCB7IGRlcHRoT25seTogdHJ1ZSB9KTtcbiAgICAgIH1cbiAgICB9XG4gICAgLy8gRm9yIG9wYXF1ZSBwcmltaXRpdmVzXG4gICAgaWYgKHJlbmRlclBhc3MuX3RvUmVuZGVyT3BhcXVlUHJpbWl0aXZlcykge1xuICAgICAgZm9yIChsZXQgaSA9IHJlbmRlclBhc3MuX2xhc3RPcGFxdWVJbmRleDsgaSA+PSAwOyBpLS0pIHtcbiAgICAgICAgLy8gRHJhd2luZyBmcm9tIHRoZSBuZWFyZXN0IG9iamVjdFxuICAgICAgICBjb25zdCBwcmltaXRpdmVVaWQgPSBwcmltaXRpdmVVaWRzW2ldO1xuICAgICAgICBjb25zdCByZW5kZXJlZCA9IHRoaXMucmVuZGVySW5uZXIocHJpbWl0aXZlVWlkLCByZW5kZXJQYXNzLCBpc1pXcml0ZSwgZGlzcGxheUlkeCwge1xuICAgICAgICAgIGFsbG93RXF1YWxEZXB0aDogdXNlRGVwdGhQcmVwYXNzLFxuICAgICAgICB9KTtcbiAgICAgICAgcmVuZGVyZWRTb21ldGhpbmcgfHw9IHJlbmRlcmVkO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIEZvciB0cmFuc2x1Y2VudCBwcmltaXRpdmVzXG4gICAgaWYgKHJlbmRlclBhc3MuX3RvUmVuZGVyVHJhbnNsdWNlbnRQcmltaXRpdmVzKSB7XG4gICAgICAvLyBEcmF3IFRyYW5zbHVjZW50IHByaW1pdGl2ZXNcbiAgICAgIGZvciAobGV0IGkgPSByZW5kZXJQYXNzLl9sYXN0T3BhcXVlSW5kZXggKyAxOyBpIDw9IHJlbmRlclBhc3MuX2xhc3RUcmFuc2x1Y2VudEluZGV4OyBpKyspIHtcbiAgICAgICAgY29uc3QgcHJpbWl0aXZlVWlkID0gcHJpbWl0aXZlVWlkc1tpXTtcbiAgICAgICAgY29uc3QgcmVuZGVyZWQgPSB0aGlzLnJlbmRlcklubmVyKHByaW1pdGl2ZVVpZCwgcmVuZGVyUGFzcywgaXNaV3JpdGUsIGRpc3BsYXlJZHgpO1xuICAgICAgICByZW5kZXJlZFNvbWV0aGluZyB8fD0gcmVuZGVyZWQ7XG4gICAgICB9XG4gICAgfVxuXG4gICAgaWYgKHJlbmRlclBhc3MuX3RvUmVuZGVyQmxlbmRXaXRoWldyaXRlUHJpbWl0aXZlcykge1xuICAgICAgLy8gRHJhdyBCbGVuZCBwcmltaXRpdmVzIHdpdGggWldyaXRlXG4gICAgICBmb3IgKGxldCBpID0gcmVuZGVyUGFzcy5fbGFzdFRyYW5zbHVjZW50SW5kZXggKyAxOyBpIDw9IHJlbmRlclBhc3MuX2xhc3RCbGVuZFdpdGhaV3JpdGVJbmRleDsgaSsrKSB7XG4gICAgICAgIGNvbnN0IHByaW1pdGl2ZVVpZCA9IHByaW1pdGl2ZVVpZHNbaV07XG4gICAgICAgIGNvbnN0IHJlbmRlcmVkID0gdGhpcy5yZW5kZXJJbm5lcihwcmltaXRpdmVVaWQsIHJlbmRlclBhc3MsIGlzWldyaXRlLCBkaXNwbGF5SWR4KTtcbiAgICAgICAgcmVuZGVyZWRTb21ldGhpbmcgfHw9IHJlbmRlcmVkO1xuICAgICAgfVxuICAgIH1cblxuICAgIGlmIChyZW5kZXJQYXNzLl90b1JlbmRlckJsZW5kV2l0aG91dFpXcml0ZVByaW1pdGl2ZXMpIHtcbiAgICAgIC8vIERyYXcgQmxlbmQgcHJpbWl0aXZlcyB3aXRob3V0IFpXcml0ZVxuICAgICAgZm9yIChsZXQgaSA9IHJlbmRlclBhc3MuX2xhc3RCbGVuZFdpdGhaV3JpdGVJbmRleCArIDE7IGkgPD0gcmVuZGVyUGFzcy5fbGFzdEJsZW5kV2l0aG91dFpXcml0ZUluZGV4OyBpKyspIHtcbiAgICAgICAgY29uc3QgcHJpbWl0aXZlVWlkID0gcHJpbWl0aXZlVWlkc1tpXTtcbiAgICAgICAgY29uc3QgcmVuZGVyZWQgPSB0aGlzLnJlbmRlcklubmVyKHByaW1pdGl2ZVVpZCwgcmVuZGVyUGFzcywgZmFsc2UsIGRpc3BsYXlJZHgpO1xuICAgICAgICByZW5kZXJlZFNvbWV0aGluZyB8fD0gcmVuZGVyZWQ7XG4gICAgICB9XG4gICAgfVxuXG4gICAgcmV0dXJuIHJlbmRlcmVkU29tZXRoaW5nO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlbmRlcnMgcHJpbWl0aXZlcyB3aXRob3V0IHVzaW5nIHZlcnRleC9pbmRleCBidWZmZXJzLlxuICAgKiBUaGlzIGlzIHVzZWQgZm9yIHNwZWNpYWwgcmVuZGVyaW5nIG1vZGVzIGxpa2UgZnVsbC1zY3JlZW4gZWZmZWN0cyBvciBwcm9jZWR1cmFsIGdlb21ldHJ5LlxuICAgKlxuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFRoZSByZW5kZXIgcGFzcyBjb250YWluaW5nIHRoZSBtYXRlcmlhbCBhbmQgcmVuZGVyaW5nIGNvbmZpZ3VyYXRpb25cbiAgICogQHBhcmFtIGRpc3BsYXlJZHggLSBUaGUgaW5kZXggb2YgdGhlIGRpc3BsYXkgdG8gcmVuZGVyIHRvICh0aGUgZXllIGluIHN0ZXJlbyBWUilcbiAgICovXG4gIHByaXZhdGUgX19yZW5kZXJXaXRob3V0QnVmZmVycyhyZW5kZXJQYXNzOiBSZW5kZXJQYXNzLCBkaXNwbGF5SWR4OiBJbmRleCkge1xuICAgIGNvbnN0IG1hdGVyaWFsID0gcmVuZGVyUGFzcy5tYXRlcmlhbCE7XG4gICAgY29uc3QgcHJpbWl0aXZlID0gcmVuZGVyUGFzcy5fZHVtbXlQcmltaXRpdmVGb3JCdWZmZXJMZXNzUmVuZGVyaW5nO1xuICAgIHRoaXMuX3NldHVwU2hhZGVyUHJvZ3JhbShtYXRlcmlhbCwgcHJpbWl0aXZlKTtcblxuICAgIGNvbnN0IHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUud2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGNvbnN0IHdlYnhyU3lzdGVtID0gdGhpcy5fX2VuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ7XG4gICAgLy8gVGhlIHBhc3MgaXMgcmVjb3JkZWQgaW50byB0aGUgcmVuZGVyIGJ1bmRsZSBvZiB0aGlzIGRpc3BsYXksIHNvIGEgc3RlcmVvIFZSIHBhc3MgaGFzIHRvXG4gICAgLy8gcmVhZCB0aGUgY2FtZXJhIG9mIHRoZSBzYW1lIGV5ZS4gVXNpbmcgZGlzcGxheSAwIGZvciBldmVyeSBleWUgZHJldyB0aGUgYmFja2dyb3VuZCAoYW5kXG4gICAgLy8gdGhlIHJheW1hcmNoaW5nIFNERikgb2YgdGhlIGxlZnQgZXllIGludG8gdGhlIHJpZ2h0IGV5ZSBhcyB3ZWxsLlxuICAgIGNvbnN0IGlzVlJNYWluUGFzcyA9ICh3ZWJ4clN5c3RlbT8uaXNXZWJYUk1vZGUgPz8gZmFsc2UpICYmIHJlbmRlclBhc3MuaXNWclJlbmRlcmluZztcbiAgICBjb25zdCBjYW1lcmFTSUQgPSB0aGlzLl9fZ2V0QXBwcm9wcmlhdGVDYW1lcmFDb21wb25lbnRTSUQocmVuZGVyUGFzcywgZGlzcGxheUlkeCBhcyAwIHwgMSwgaXNWUk1haW5QYXNzKTtcbiAgICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuc2V0RHJhd1BhcmFtZXRlcnMobWF0ZXJpYWwubWF0ZXJpYWxTSUQsIGNhbWVyYVNJRCwgMCwgMCk7XG4gICAgY29uc3QgaXNaV3JpdGUgPSByZW5kZXJQYXNzLmlzRGVwdGhUZXN0ICYmIHJlbmRlclBhc3MuZGVwdGhXcml0ZU1hc2s7XG4gICAgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LmRyYXcodGhpcy5fX2VuZ2luZSwgcHJpbWl0aXZlLCBtYXRlcmlhbCwgcmVuZGVyUGFzcywgY2FtZXJhU0lELCBpc1pXcml0ZSwgZGlzcGxheUlkeCk7XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciB0aGUgZGVwdGggcHJlcGFzcyBjYW4gcnVuIGZvciB0aGUgcmVuZGVyIHBhc3M6IGl0IG11c3QgYmUgZW5hYmxlZCwgZHJhdyB0aGUgc2NlbmUgaXRzZWxmIChyZW5kZXIgcGFzc2VzXG4gICAqIHdpdGggYSBtYXRlcmlhbCBvdmVycmlkZSBzdWNoIGFzIHNoYWRvdyBtYXBzIGFuZCBwb3N0IGVmZmVjdHMgYXJlIGV4Y2x1ZGVkKSwgYW5kIHdyaXRlIGRlcHRoLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2lzRGVwdGhQcmVwYXNzQXZhaWxhYmxlKHJlbmRlclBhc3M6IFJlbmRlclBhc3MpIHtcbiAgICBjb25zdCBmcmFtZWJ1ZmZlciA9IHJlbmRlclBhc3MuZ2V0RnJhbWVidWZmZXIoKTtcbiAgICByZXR1cm4gKFxuICAgICAgdGhpcy5fX2VuZ2luZS5jb25maWcuaXNEZXB0aFByZXBhc3NFbmFibGVkICYmXG4gICAgICByZW5kZXJQYXNzLm1hdGVyaWFsID09IG51bGwgJiZcbiAgICAgIHJlbmRlclBhc3MuaXNEZXB0aFRlc3QgJiZcbiAgICAgIHJlbmRlclBhc3MuZGVwdGhXcml0ZU1hc2sgJiZcbiAgICAgIChmcmFtZWJ1ZmZlciA9PSBudWxsIHx8IGZyYW1lYnVmZmVyLmRlcHRoQXR0YWNobWVudCAhPSBudWxsKSAmJlxuICAgICAgcmVuZGVyUGFzcy5fdG9SZW5kZXJPcGFxdWVQcmltaXRpdmVzICYmXG4gICAgICByZW5kZXJQYXNzLl9sYXN0T3BhcXVlSW5kZXggPj0gMFxuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogUmVuZGVycyBhIHNpbmdsZSBwcmltaXRpdmUgd2l0aCB0aGUgc3BlY2lmaWVkIG1hdGVyaWFsIGFuZCByZW5kZXIgc2V0dGluZ3MuXG4gICAqIEhhbmRsZXMgc2hhZGVyIHNldHVwLCB1bmlmb3JtIGJ1ZmZlciB1cGRhdGVzLCBhbmQgdGhlIGFjdHVhbCBkcmF3IGNhbGwuXG4gICAqXG4gICAqIEBwYXJhbSBwcmltaXRpdmVVaWQgLSBVbmlxdWUgaWRlbnRpZmllciBvZiB0aGUgcHJpbWl0aXZlIHRvIHJlbmRlclxuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFJlbmRlciBwYXNzIGNvbnRhaW5pbmcgcmVuZGVyaW5nIGNvbmZpZ3VyYXRpb25cbiAgICogQHBhcmFtIHpXcml0ZSAtIFdoZXRoZXIgdG8gZW5hYmxlIGRlcHRoIGJ1ZmZlciB3cml0aW5nXG4gICAqIEBwYXJhbSBkaXNwbGF5SWR4IC0gVGhlIGluZGV4IG9mIHRoZSBkaXNwbGF5IHRvIHJlbmRlciB0b1xuICAgKiBAcmV0dXJucyBUcnVlIGlmIHRoZSBwcmltaXRpdmUgd2FzIHN1Y2Nlc3NmdWxseSByZW5kZXJlZFxuICAgKi9cbiAgcmVuZGVySW5uZXIoXG4gICAgcHJpbWl0aXZlVWlkOiBQcmltaXRpdmVVSUQsXG4gICAgcmVuZGVyUGFzczogUmVuZGVyUGFzcyxcbiAgICB6V3JpdGU6IGJvb2xlYW4sXG4gICAgZGlzcGxheUlkeDogSW5kZXgsXG4gICAgb3B0aW9uczogeyBkZXB0aE9ubHk/OiBib29sZWFuOyBhbGxvd0VxdWFsRGVwdGg/OiBib29sZWFuIH0gPSB7fVxuICApIHtcbiAgICBpZiAocHJpbWl0aXZlVWlkID09PSAtMSkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBjb25zdCBwcmltaXRpdmUgPSBQcmltaXRpdmUuZ2V0UHJpbWl0aXZlKHByaW1pdGl2ZVVpZCk7XG4gICAgaWYgKHByaW1pdGl2ZSA9PSBudWxsKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGNvbnN0IG1hdGVyaWFsOiBNYXRlcmlhbCA9IHJlbmRlclBhc3MuZ2V0QXBwcm9wcmlhdGVNYXRlcmlhbChwcmltaXRpdmUpO1xuICAgIHRoaXMuX3NldHVwU2hhZGVyUHJvZ3JhbShtYXRlcmlhbCwgcHJpbWl0aXZlKTtcbiAgICBpZiAoaXNTa2lwRHJhd2luZyhtYXRlcmlhbCwgcHJpbWl0aXZlKSkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBpZiAoXG4gICAgICBvcHRpb25zLmRlcHRoT25seSAmJlxuICAgICAgKG1hdGVyaWFsLmFscGhhTW9kZSA9PT0gQWxwaGFNb2RlLk1hc2sgfHwgbWF0ZXJpYWwuYWxwaGFUb0NvdmVyYWdlIHx8IG1hdGVyaWFsLmlzU2hhZGVyRGVmaW5lKCdSTl9VU0VfV0lSRUZSQU1FJykpXG4gICAgKSB7XG4gICAgICAvLyBUaGUgcHJlcGFzcyBjYW5ub3QgZGlzY2FyZCAob3IgYXBwbHkgYSBwZXItc2FtcGxlIGNvdmVyYWdlKSwgc28gdGhvc2UgcHJpbWl0aXZlcyBrZWVwIHRoZWlyIG5vcm1hbCBkcmF3XG4gICAgICAvLyBhbmQgZGVwdGggd3JpdGUuIEluY2x1ZGluZyB0aGVtIHdvdWxkIG9jY2x1ZGUgdGhlIHN1cmZhY2VzIGJlaGluZCB0aGUgZGlzY2FyZGVkIGZyYWdtZW50cy5cbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG5cbiAgICBjb25zdCB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLndlYkdwdVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjb25zdCB3ZWJ4clN5c3RlbSA9IHRoaXMuX19lbmdpbmUuX3dlYlhSU3lzdGVtSWZFbmFibGVkO1xuICAgIGNvbnN0IGNhbWVyYVNJRCA9IHRoaXMuX19nZXRBcHByb3ByaWF0ZUNhbWVyYUNvbXBvbmVudFNJRChcbiAgICAgIHJlbmRlclBhc3MsXG4gICAgICBkaXNwbGF5SWR4IGFzIDAgfCAxLFxuICAgICAgKHdlYnhyU3lzdGVtPy5pc1dlYlhSTW9kZSA/PyBmYWxzZSkgJiYgcmVuZGVyUGFzcy5pc1ZyUmVuZGVyaW5nXG4gICAgKTtcblxuICAgIGNvbnN0IHByaW1pdGl2ZUlkeEhhc01vcnBoID0gUHJpbWl0aXZlLmdldFByaW1pdGl2ZUlkeEhhc01vcnBoKHByaW1pdGl2ZS5wcmltaXRpdmVVaWQpID8/IDA7XG4gICAgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LnNldERyYXdQYXJhbWV0ZXJzKFxuICAgICAgbWF0ZXJpYWwubWF0ZXJpYWxTSUQsXG4gICAgICBjYW1lcmFTSUQsXG4gICAgICBwcmltaXRpdmVJZHhIYXNNb3JwaCxcbiAgICAgIHByaW1pdGl2ZS50YXJnZXRzLmxlbmd0aFxuICAgICk7XG4gICAgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LmRyYXcoXG4gICAgICB0aGlzLl9fZW5naW5lLFxuICAgICAgcHJpbWl0aXZlLFxuICAgICAgbWF0ZXJpYWwsXG4gICAgICByZW5kZXJQYXNzLFxuICAgICAgY2FtZXJhU0lELFxuICAgICAgeldyaXRlLFxuICAgICAgZGlzcGxheUlkeCxcbiAgICAgIG9wdGlvbnNcbiAgICApO1xuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIERldGVybWluZXMgdGhlIGFwcHJvcHJpYXRlIGNhbWVyYSBjb21wb25lbnQgU0lEIGZvciB0aGUgY3VycmVudCByZW5kZXJpbmcgY29udGV4dC5cbiAgICogSGFuZGxlcyBib3RoIFZSIGFuZCBub24tVlIgcmVuZGVyaW5nIHNjZW5hcmlvcywgaW5jbHVkaW5nIG11bHRpLXZpZXcgc3RlcmVvIHJlbmRlcmluZy5cbiAgICpcbiAgICogQHBhcmFtIHJlbmRlclBhc3MgLSBUaGUgY3VycmVudCByZW5kZXIgcGFzc1xuICAgKiBAcGFyYW0gZGlzcGxheUlkeCAtIERpc3BsYXkgaW5kZXggZm9yIHN0ZXJlbyByZW5kZXJpbmcgKDAgZm9yIGxlZnQgZXllLCAxIGZvciByaWdodCBleWUpXG4gICAqIEBwYXJhbSBpc1ZSTWFpblBhc3MgLSBXaGV0aGVyIHRoaXMgaXMgYSBWUiBtYWluIHJlbmRlcmluZyBwYXNzXG4gICAqIEByZXR1cm5zIFRoZSBjb21wb25lbnQgU0lEIG9mIHRoZSBhcHByb3ByaWF0ZSBjYW1lcmEsIG9yIC0xIGlmIG5vIGNhbWVyYSBpcyBhdmFpbGFibGVcbiAgICovXG4gIHByaXZhdGUgX19nZXRBcHByb3ByaWF0ZUNhbWVyYUNvbXBvbmVudFNJRChyZW5kZXJQYXNzOiBSZW5kZXJQYXNzLCBkaXNwbGF5SWR4OiAwIHwgMSwgaXNWUk1haW5QYXNzOiBib29sZWFuKTogbnVtYmVyIHtcbiAgICBpZiAoaXNWUk1haW5QYXNzKSB7XG4gICAgICBjb25zdCB3ZWJ4clN5c3RlbSA9IHRoaXMuX19lbmdpbmUuX3dlYlhSU3lzdGVtSWZFbmFibGVkO1xuICAgICAgbGV0IGNhbWVyYUNvbXBvbmVudFNpZCA9IC0xO1xuICAgICAgaWYgKHdlYnhyU3lzdGVtPy5pc1dlYlhSTW9kZSkge1xuICAgICAgICBpZiAod2VieHJTeXN0ZW0uaXNNdWx0aVZpZXcoKSkge1xuICAgICAgICAgIGNhbWVyYUNvbXBvbmVudFNpZCA9IHdlYnhyU3lzdGVtLl9nZXRDYW1lcmFDb21wb25lbnRTSURBdCgwKTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBjYW1lcmFDb21wb25lbnRTaWQgPSB3ZWJ4clN5c3RlbS5fZ2V0Q2FtZXJhQ29tcG9uZW50U0lEQXQoZGlzcGxheUlkeCk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIHJldHVybiBjYW1lcmFDb21wb25lbnRTaWQ7XG4gICAgfVxuICAgIC8vIE5vbi1WUiBSZW5kZXJpbmdcbiAgICBsZXQgY2FtZXJhQ29tcG9uZW50ID0gcmVuZGVyUGFzcy5jYW1lcmFDb21wb25lbnQ7XG4gICAgaWYgKGNhbWVyYUNvbXBvbmVudCA9PSBudWxsKSB7XG4gICAgICAvLyBpZiB0aGUgcmVuZGVyUGFzcyBoYXMgbm8gY2FtZXJhQ29tcG9uZW50LCB0cnkgdG8gZ2V0IHRoZSBjdXJyZW50IGNhbWVyYUNvbXBvbmVudFxuICAgICAgY2FtZXJhQ29tcG9uZW50ID0gdGhpcy5fX2VuZ2luZS5jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudChcbiAgICAgICAgQ2FtZXJhQ29tcG9uZW50LFxuICAgICAgICBDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudCh0aGlzLl9fZW5naW5lKVxuICAgICAgKSBhcyBDYW1lcmFDb21wb25lbnQ7XG4gICAgfVxuICAgIGlmIChjYW1lcmFDb21wb25lbnQpIHtcbiAgICAgIHJldHVybiBjYW1lcmFDb21wb25lbnQuY29tcG9uZW50U0lEO1xuICAgIH1cbiAgICByZXR1cm4gLTE7XG4gIH1cblxuICAvKipcbiAgICogRGVzdHJveXMgYWxsIEdQVSByZXNvdXJjZXMgaGVsZCBieSB0aGlzIHN0cmF0ZWd5LlxuICAgKiBTaG91bGQgYmUgY2FsbGVkIHdoZW4gdGhlIGVuZ2luZSBpcyBiZWluZyBkZXN0cm95ZWQuXG4gICAqL1xuICBkZXN0cm95KCk6IHZvaWQge1xuICAgIHRoaXMuX19zdG9yYWdlLmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fZW5naW5lLndlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5fZGVzdHJveUdwdUN1bGxpbmcoKTtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUFBLFNBQVMsMEJBQTBCO0FBQ25DLFNBQVMsMkJBQTJCO0FBQ3BDLFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMsdUNBQXVDO0FBQ2hELFNBQVMsc0JBQXNCO0FBQy9CLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsMkJBQTJCO0FBQ3BDLFNBQVMsMEJBQTBCO0FBQ25DLFNBQVMsaUJBQWlCO0FBSzFCLFNBQVMsa0JBQXVDO0FBQ2hELFNBQVMsaUJBQWlCO0FBRTFCLFNBQVMsY0FBYztBQUV2QixTQUFTLHFCQUFxQjtBQUk5QixTQUFTLCtCQUErQix1Q0FBdUM7QUFDL0UsU0FBUyxrQ0FBa0M7QUFDM0MsU0FBUyw2QkFBNkI7QUFDdEM7QUFBQSxFQUNFO0FBQUEsRUFDQTtBQUFBLE9BQ0s7QUFvQkEsSUFBTSxzQkFBTixNQUFNLHFCQUE2QztBQUFBLEVBa0JoRCxZQUFZLFFBQWdCO0FBZnBDLFNBQVFBLEtBQTZCO0FBQ3JDLFNBQVFDLEtBQWdDO0FBQ3hDLFNBQVFDLEtBQW1DO0FBQzNDLFNBQVFDLEtBQStCO0FBQ3ZDLFNBQVFDLEtBQXVDO0FBQy9DLFNBQVFDLEtBQXdDO0FBQ2hELFNBQVFDLEtBQW9DO0FBQzVDLFNBQVFDLEtBQThDO0FBRXRELFNBQVFDLEtBQWtEO0FBQzFELFNBQVFDLEtBQXNCO0FBQzlCLFNBQVFDLEtBQWdDO0FBS3RDLFNBQUtDLElBQVc7QUFDaEIsU0FBS0MsS0FBWSxJQUFJLHNCQUFzQixNQUFNO0FBQUEsRUFDbkQ7QUFBQTtBQUFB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QkFBeUI7QUFBQSxNQUN2QixLQUFLTDtBQUFBLE1BQ0w7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLE1BQ0E7QUFBQSxJQUNGO0FBQ0EsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVdRSyxHQUFtQyxZQUF3QixZQUFtQixjQUErQjtBQUNuSCxRQUFJLGNBQWM7QUFDaEIsWUFBTSxjQUFjLEtBQUtMLEVBQVM7QUFDbEMsVUFBSSxxQkFBcUI7QUFDekIsVUFBSSwyQ0FBYSxhQUFhO0FBQzVCLFlBQUksWUFBWSxZQUFZLEdBQUc7QUFDN0IsK0JBQXFCLFlBQVkseUJBQXlCLENBQUM7QUFBQSxRQUM3RCxPQUFPO0FBQ0wsK0JBQXFCLFlBQVkseUJBQXlCLFVBQVU7QUFBQSxRQUN0RTtBQUFBLE1BQ0Y7QUFDQSxhQUFPO0FBQUEsSUFDVDtBQUVBLFFBQUksa0JBQWtCLFdBQVc7QUFDakMsUUFBSSxtQkFBbUIsTUFBTTtBQUUzQix3QkFBa0IsS0FBS0EsRUFBUyxvQkFBb0I7QUFBQSxRQUNsRDtBQUFBLFFBQ0EsZ0JBQWdCLFdBQVcsS0FBS0EsQ0FBUTtBQUFBLE1BQzFDO0FBQUEsSUFDRjtBQUNBLFFBQUksaUJBQWlCO0FBQ25CLGFBQU8sZ0JBQWdCO0FBQUEsSUFDekI7QUFDQSxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxVQUFnQjtBQUNkLFNBQUtDLEdBQVUsUUFBUTtBQUN2QixTQUFLRCxFQUFTLHlCQUF5QixtQkFBbUI7QUFBQSxFQUM1RDtBQUNGOyIsCiAgIm5hbWVzIjogWyJfX2xhc3RNYXRlcmlhbHNVcGRhdGVDb3VudCIsICJfX2xhc3RMaWdodENsdXN0ZXJEYXRhVmVyc2lvbiIsICJfX2xhc3RMaWdodENvbXBvbmVudHNVcGRhdGVDb3VudCIsICJfX2xhc3RHcHVJbnN0YW5jZURhdGFWZXJzaW9uIiwgIl9fbGFzdFRyYW5zZm9ybUNvbXBvbmVudHNVcGRhdGVDb3VudCIsICJfX2xhc3RTY2VuZUdyYXBoQ29tcG9uZW50c1VwZGF0ZUNvdW50IiwgIl9fbGFzdENhbWVyYUNvbXBvbmVudHNVcGRhdGVDb3VudCIsICJfX2xhc3RDYW1lcmFDb250cm9sbGVyQ29tcG9uZW50c1VwZGF0ZUNvdW50IiwgIl9fbGFzdEJsZW5kU2hhcGVDb21wb25lbnRzVXBkYXRlQ291bnRGb3JXZWlnaHRzIiwgIl9fbGFzdE1vcnBoTWF4SW5kZXgiLCAiX19jb3VudE9mQmxlbmRTaGFwZUNvbXBvbmVudHMiLCAiX19lbmdpbmUiLCAiX19zdG9yYWdlIiwgIl9fc2V0dXBTaGFkZXJQcm9ncmFtRm9yTWVzaENvbXBvbmVudCIsICJfX3JlbmRlcldpdGhvdXRCdWZmZXJzIiwgIl9faXNEZXB0aFByZXBhc3NBdmFpbGFibGUiLCAiX19nZXRBcHByb3ByaWF0ZUNhbWVyYUNvbXBvbmVudFNJRCJdCn0K
