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
import {
  _isColorWriteMaskFull,
  _isDrawOrderIndependent
} from "../../foundation/materials/core/MaterialRenderState.js";
import { Logger } from "../../foundation/misc/Logger.js";
import { isSkipDrawing } from "../../foundation/renderer/RenderingCommonMethods.js";
import { getWgslGlobalPropertyAccessor, getWgslMaterialPropertyAccessor } from "../buffers/ShaderPropertyAccessorWGSL.js";
import { _createWebGpuShaderProgram } from "../pipelines/WebGpuShaderProgramBuilder.js";
import {
  getMorphedPositionGetter,
  getVertexShaderMethodDefinitions_storageBuffer
} from "../pipelines/WebGpuVertexShaderDefinitions.js";
import { WebGpuStrategyStorage } from "./WebGpuStrategyStorage.js";
function _isDepthPrepassCompatible(renderState) {
  return _isDrawOrderIndependent(renderState) && _isColorWriteMaskFull(renderState);
}
function _isDrawnInDepthPrepass(material) {
  return material.alphaMode !== AlphaMode.Mask && !material.renderState.alphaToCoverage && !material.isShaderDefine("RN_USE_WIREFRAME") && _isDepthPrepassCompatible(material.renderState);
}
var KEEP_DEPTH_COMPARE = {};
var WebGpuStrategyBasic = class _WebGpuStrategyBasic {
  constructor(engine) {
    this.pG = -1;
    this.qG = -1;
    this.Mc = -1;
    this.rG = -1;
    this.Lc = -1;
    this.sG = -1;
    this.SB = -1;
    this.Nc = -1;
    this.vD = -1;
    this.wD = -1;
    this.zD = -1;
    /** The materials (type and sampler assignment) whose sampler count over the device limit was reported. */
    this.RL = /* @__PURE__ */ new Set();
    /**
     * Whether a material of the pass being recorded was skipped for its sampler count. Binding fewer distinct samplers
     * makes it drawable again, so such a pass stays armed even when it drew nothing.
     */
    this.QL = false;
    this.c = engine;
    this.PL = new WebGpuStrategyStorage(engine);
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
    this.PL.initMorphUniformBuffers();
  }
  /**
   * Sets up shader programs for all primitives in the given mesh component.
   * Iterates through all primitives and ensures their materials have proper shader programs.
   *
   * @param meshComponent - The mesh component containing primitives to setup
   */
  XL(meshComponent) {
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
    if (material == null || !this._needsShaderProgramSetup(material, primitive)) {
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
      const restoredMaterial = primitive.material;
      if (!this._needsShaderProgramSetup(restoredMaterial, primitive)) {
        return;
      }
      this.setupShaderForMaterial(
        restoredMaterial,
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
   * Returns whether the shader program of the material must be set up for the primitive: it has none, or the bound
   * samplers changed which textures share a sampler binding (the WGSL declares them), unless the material binds more
   * samplers than the device allows. No program is then set up, so the material is not drawn (`isSkipDrawing`).
   * @internal
   */
  _needsShaderProgramSetup(material, primitive) {
    const builtKey = material._shaderSamplerAssignmentKey;
    if (builtKey !== void 0 && builtKey !== material._getSamplerAssignment().key) {
      material.makeShadersInvalidate();
      material._shaderSamplerAssignmentKey = void 0;
    }
    if (material.isShaderProgramReady(primitive)) {
      return false;
    }
    if (this.TL(material)) {
      this.QL = true;
      return false;
    }
    return true;
  }
  /**
   * Returns whether the material binds more distinct samplers than a shader stage can read, and logs an error, once
   * per material type and sampler assignment, when it does. Its bind group layout would be invalid, which invalidates
   * the command buffer that draws it.
   */
  TL(material) {
    var _a, _b;
    const assignment = material._getSamplerAssignment();
    const max = this.c.webGpuResourceRepository.getMaxSamplersPerShaderStage();
    if (assignment.count <= max) {
      return false;
    }
    const typeName = (_b = (_a = material._materialType) == null ? void 0 : _a.name) != null ? _b : material.materialTypeName;
    const key = `${material.materialTypeName}|${assignment.key}`;
    if (!this.RL.has(key)) {
      this.RL.add(key);
      this.c.logger.error(
        `Material type '${typeName}': the textures of a material are bound with ${assignment.count} distinct samplers (textures whose samplers sample identically share one), but this device allows ${max} in a shader stage. The material will not be drawn; bind its textures with fewer distinct samplers.`
      );
    }
    return true;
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
    if (AnimationComponent.getIsAnimating(this.c) || TransformComponent.getUpdateCount(this.c) !== this.Lc || SceneGraphComponent.getUpdateCount(this.c) !== this.sG || CameraComponent.getCurrentCameraUpdateCount(this.c) !== this.SB || _getCameraControllerUpdateCount(this.c) !== this.Nc || this.c.materialRepository.stateVersion !== this.pG || this.c.lightClusterSystem.dataVersion !== this.qG || LightComponent.getUpdateCount(this.c) !== this.Mc || this.c._gpuInstanceDataVersion !== this.rG) {
      const isStorageBufferRecreated = this.PL.createAndUpdateStorageBuffer();
      this.c.webGpuResourceRepository._markGpuCullingInputsDirty();
      const lightClusterDataVersion = this.c.lightClusterSystem.dataVersion;
      this.PL.updateLightClusters(lightClusterDataVersion, isStorageBufferRecreated);
      this.Lc = TransformComponent.getUpdateCount(this.c);
      this.sG = SceneGraphComponent.getUpdateCount(this.c);
      this.SB = CameraComponent.getCurrentCameraUpdateCount(this.c);
      this.Nc = _getCameraControllerUpdateCount(this.c);
      this.pG = this.c.materialRepository.stateVersion;
      this.qG = this.c.lightClusterSystem.dataVersion;
      this.Mc = LightComponent.getUpdateCount(this.c);
      this.rG = this.c._gpuInstanceDataVersion;
    }
    const morphMaxIndex = Primitive.getPrimitiveCountHasMorph();
    if (morphMaxIndex !== this.wD) {
      this.PL.createOrUpdateStorageBlendShapeBuffer();
      this.wD = morphMaxIndex;
      this.c.webGpuResourceRepository._markGpuCullingInputsDirty();
    }
    if (BlendShapeComponent.updateCount !== this.vD || BlendShapeComponent.getCountOfBlendShapeComponents(this.c) !== this.zD) {
      this.PL.updateMorphWeightsUniformBuffer();
      this.c.webGpuResourceRepository._markGpuCullingInputsDirty();
      this.vD = BlendShapeComponent.updateCount;
      this.zD = BlendShapeComponent.getCountOfBlendShapeComponents(this.c);
      this.c.materialRepository._makeShaderInvalidateToMorphMaterials();
    } else {
      this.PL.settlePreviousMorphWeights();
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
      this.UL(renderPass, displayIdx);
      return true;
    }
    this.QL = false;
    let renderedSomething = false;
    const isZWrite = renderPass.isDepthTest && renderPass.depthWriteMask;
    const useDepthPrepass = this.VL(primitiveUids, renderPass);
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
    return renderedSomething || this.QL;
  }
  /**
   * Renders primitives without using vertex/index buffers.
   * This is used for special rendering modes like full-screen effects or procedural geometry.
   *
   * @param renderPass - The render pass containing the material and rendering configuration
   * @param displayIdx - The index of the display to render to (the eye in stereo VR)
   * @returns False when the material cannot be drawn (see `isSkipDrawing`) and no draw was recorded
   */
  UL(renderPass, displayIdx) {
    var _a;
    const material = renderPass.material;
    const primitive = renderPass._dummyPrimitiveForBufferLessRendering;
    this._setupShaderProgram(material, primitive);
    if (isSkipDrawing(material, primitive)) {
      return false;
    }
    const webGpuResourceRepository = this.c.webGpuResourceRepository;
    const webxrSystem = this.c._webXRSystemIfEnabled;
    const isVRMainPass = ((_a = webxrSystem == null ? void 0 : webxrSystem.isWebXRMode) != null ? _a : false) && renderPass.isVrRendering;
    const cameraSID = this.SL(renderPass, displayIdx, isVRMainPass);
    webGpuResourceRepository.setDrawParameters(
      material.materialSID,
      cameraSID,
      renderPass._getEffectiveEnvironment().environmentSID,
      0,
      0
    );
    const isZWrite = renderPass.isDepthTest && renderPass.depthWriteMask && material._isQueueDepthWritable();
    webGpuResourceRepository.draw(this.c, primitive, material, renderPass, cameraSID, isZWrite, displayIdx);
    return true;
  }
  /**
   * Whether the depth prepass can run for the render pass: it must be enabled, draw the scene itself (render passes
   * with a material override such as shadow maps and post effects are excluded), write depth, and draw no opaque
   * primitive that uses the stencil or does not write every color channel.
   */
  VL(primitiveUids, renderPass) {
    const framebuffer = renderPass.getFramebuffer();
    return this.c.config.isDepthPrepassEnabled && renderPass.material == null && renderPass.isDepthTest && renderPass.depthWriteMask && (framebuffer == null || framebuffer.depthAttachment != null) && renderPass._toRenderOpaquePrimitives && renderPass._lastOpaqueIndex >= 0 && !this.WL(primitiveUids, renderPass);
  }
  /**
   * Whether an opaque primitive of the render pass uses the stencil or does not write every color channel. The
   * prepass writes the depth of every other opaque draw first, which would change what such a draw leaves:
   * - Its stencil ops depend on the depth of the draws before it (a depth-fail op, or a pass op that runs only where
   *   the depth test passes).
   * - The channels it does not write keep the color of a farther draw before it only where that draw passed, which
   *   the prepass depth of a draw after it, between the two, would prevent.
   *
   * The translucent and blended draws come after every opaque one anyway.
   */
  WL(primitiveUids, renderPass) {
    for (let i = renderPass._lastOpaqueIndex; i >= 0; i--) {
      const primitiveUid = primitiveUids[i];
      if (primitiveUid === -1) {
        continue;
      }
      const primitive = Primitive.getPrimitive(primitiveUid);
      if (primitive == null) {
        continue;
      }
      const material = renderPass.getAppropriateMaterial(primitive);
      if (material._stencilKeyId !== 0 || !_isColorWriteMaskFull(material.renderState)) {
        return true;
      }
    }
    return false;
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
    const isDrawnInDepthPrepass = _isDrawnInDepthPrepass(material);
    if (options.depthOnly && !isDrawnInDepthPrepass) {
      return false;
    }
    if (options.allowEqualDepth && !isDrawnInDepthPrepass) {
      options = KEEP_DEPTH_COMPARE;
    }
    const webGpuResourceRepository = this.c.webGpuResourceRepository;
    const webxrSystem = this.c._webXRSystemIfEnabled;
    const cameraSID = this.SL(
      renderPass,
      displayIdx,
      ((_a = webxrSystem == null ? void 0 : webxrSystem.isWebXRMode) != null ? _a : false) && renderPass.isVrRendering
    );
    const primitiveIdxHasMorph = (_b = Primitive.getPrimitiveIdxHasMorph(primitive.primitiveUid)) != null ? _b : 0;
    webGpuResourceRepository.setDrawParameters(
      material.materialSID,
      cameraSID,
      renderPass._getEffectiveEnvironment().environmentSID,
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
  SL(renderPass, displayIdx, isVRMainPass) {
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
    this.PL.destroy();
    this.c.webGpuResourceRepository._destroyGpuCulling();
  }
};
export {
  WebGpuStrategyBasic,
  _isDepthPrepassCompatible,
  _isDrawnInDepthPrepass
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdwdS9zdHJhdGVneS9XZWJHcHVTdHJhdGVneUJhc2ljLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgeyBBbmltYXRpb25Db21wb25lbnQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvQW5pbWF0aW9uL0FuaW1hdGlvbkNvbXBvbmVudCc7XG5pbXBvcnQgeyBCbGVuZFNoYXBlQ29tcG9uZW50IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL0JsZW5kU2hhcGUvQmxlbmRTaGFwZUNvbXBvbmVudCc7XG5pbXBvcnQgeyBDYW1lcmFDb21wb25lbnQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvQ2FtZXJhL0NhbWVyYUNvbXBvbmVudCc7XG5pbXBvcnQgeyBfZ2V0Q2FtZXJhQ29udHJvbGxlclVwZGF0ZUNvdW50IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL0NhbWVyYUNvbnRyb2xsZXIvQ2FtZXJhQ29udHJvbGxlclVwZGF0ZUNvdW50JztcbmltcG9ydCB7IExpZ2h0Q29tcG9uZW50IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL0xpZ2h0L0xpZ2h0Q29tcG9uZW50JztcbmltcG9ydCB7IE1lc2hDb21wb25lbnQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvTWVzaC9NZXNoQ29tcG9uZW50JztcbmltcG9ydCB7IFNjZW5lR3JhcGhDb21wb25lbnQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvU2NlbmVHcmFwaC9TY2VuZUdyYXBoQ29tcG9uZW50JztcbmltcG9ydCB7IFRyYW5zZm9ybUNvbXBvbmVudCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9UcmFuc2Zvcm0vVHJhbnNmb3JtQ29tcG9uZW50JztcbmltcG9ydCB7IEFscGhhTW9kZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvQWxwaGFNb2RlJztcbmltcG9ydCB0eXBlIHtcbiAgZ2V0U2hhZGVyUHJvcGVydHlGdW5jT2ZHbG9iYWxEYXRhUmVwb3NpdG9yeSxcbiAgZ2V0U2hhZGVyUHJvcGVydHlGdW5jT2ZNYXRlcmlhbCxcbn0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9TaGFkZXJTZW1hbnRpY3MnO1xuaW1wb3J0IHsgU2hhZGVyVHlwZSwgdHlwZSBTaGFkZXJUeXBlRW51bSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvU2hhZGVyVHlwZSc7XG5pbXBvcnQgeyBQcmltaXRpdmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgdHlwZSB7IE1hdGVyaWFsIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9tYXRlcmlhbHMvY29yZS9NYXRlcmlhbCc7XG5pbXBvcnQge1xuICBfaXNDb2xvcldyaXRlTWFza0Z1bGwsXG4gIF9pc0RyYXdPcmRlckluZGVwZW5kZW50LFxuICB0eXBlIE1hdGVyaWFsUmVuZGVyU3RhdGUsXG59IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWxSZW5kZXJTdGF0ZSc7XG5pbXBvcnQgeyBMb2dnZXIgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL21pc2MvTG9nZ2VyJztcbmltcG9ydCB0eXBlIHsgQ0dBUElTdHJhdGVneSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvQ0dBUElTdHJhdGVneSc7XG5pbXBvcnQgeyBpc1NraXBEcmF3aW5nIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9yZW5kZXJlci9SZW5kZXJpbmdDb21tb25NZXRob2RzJztcbmltcG9ydCB0eXBlIHsgUmVuZGVyUGFzcyB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvUmVuZGVyUGFzcyc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgdHlwZSB7IENvdW50LCBJbmRleCwgUHJpbWl0aXZlVUlEIH0gZnJvbSAnLi4vLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHsgZ2V0V2dzbEdsb2JhbFByb3BlcnR5QWNjZXNzb3IsIGdldFdnc2xNYXRlcmlhbFByb3BlcnR5QWNjZXNzb3IgfSBmcm9tICcuLi9idWZmZXJzL1NoYWRlclByb3BlcnR5QWNjZXNzb3JXR1NMJztcbmltcG9ydCB7IF9jcmVhdGVXZWJHcHVTaGFkZXJQcm9ncmFtIH0gZnJvbSAnLi4vcGlwZWxpbmVzL1dlYkdwdVNoYWRlclByb2dyYW1CdWlsZGVyJztcbmltcG9ydCB7XG4gIGdldE1vcnBoZWRQb3NpdGlvbkdldHRlcixcbiAgZ2V0VmVydGV4U2hhZGVyTWV0aG9kRGVmaW5pdGlvbnNfc3RvcmFnZUJ1ZmZlcixcbn0gZnJvbSAnLi4vcGlwZWxpbmVzL1dlYkdwdVZlcnRleFNoYWRlckRlZmluaXRpb25zJztcbmltcG9ydCB7IFdlYkdwdVN0cmF0ZWd5U3RvcmFnZSB9IGZyb20gJy4vV2ViR3B1U3RyYXRlZ3lTdG9yYWdlJztcblxuLyoqXG4gKiBCYXNpYyBXZWJHUFUgcmVuZGVyaW5nIHN0cmF0ZWd5IGltcGxlbWVudGF0aW9uIHRoYXQgaGFuZGxlcyBtZXNoIHJlbmRlcmluZyxcbiAqIHN0b3JhZ2UgYnVmZmVyIG1hbmFnZW1lbnQsIGFuZCBzaGFkZXIgcHJvZ3JhbSBzZXR1cCBmb3IgV2ViR1BVLWJhc2VkIHJlbmRlcmluZyBwaXBlbGluZS5cbiAqXG4gKiBUaGlzIGNsYXNzIHByb3ZpZGVzIGEgY29tcGxldGUgcmVuZGVyaW5nIHNvbHV0aW9uIHVzaW5nIFdlYkdQVSBBUEksIGluY2x1ZGluZzpcbiAqIC0gU3RvcmFnZSBidWZmZXIgbWFuYWdlbWVudCBmb3IgZWZmaWNpZW50IEdQVSBkYXRhIHRyYW5zZmVyXG4gKiAtIFNoYWRlciBwcm9ncmFtIGNvbXBpbGF0aW9uIGFuZCBzZXR1cFxuICogLSBNb3JwaCB0YXJnZXQgYW5kIGJsZW5kIHNoYXBlIGhhbmRsaW5nXG4gKiAtIENhbWVyYSBhbmQgdHJhbnNmb3JtIG1hdHJpeCB1cGRhdGVzXG4gKiAtIFJlbmRlciBwYXNzIGV4ZWN1dGlvbiB3aXRoIHByb3BlciBwcmltaXRpdmUgc29ydGluZ1xuICpcbiAqIEBleGFtcGxlXG4gKiBgYGB0eXBlc2NyaXB0XG4gKiBjb25zdCBzdHJhdGVneSA9IFdlYkdwdVN0cmF0ZWd5QmFzaWMuZ2V0SW5zdGFuY2UoKTtcbiAqIHN0cmF0ZWd5LnByZXJlbmRlcigpO1xuICogc3RyYXRlZ3kuY29tbW9uXyRyZW5kZXIocHJpbWl0aXZlVWlkcywgcmVuZGVyUGFzcywgdGlja0NvdW50KTtcbiAqIGBgYFxuICovXG4vKipcbiAqIFdoZXRoZXIgYSBtYXRlcmlhbCdzIHN0YXRlIGlzIG9uZSB0aGUgZGVwdGggcHJlcGFzcyBkcmF3czogaXQgd3JpdGVzIGRlcHRoLCBjb21wYXJlcyB3aXRoIGAnbGVzcydgIG9yXG4gKiBgJ2xlc3MtZXF1YWwnYCwgdXNlcyBubyBzdGVuY2lsICh0aGUgcHJlcGFzcyB3b3VsZCB3cml0ZSBkZXB0aCB3aGVyZSB0aGUgc3RlbmNpbCB0ZXN0IGZhaWxzKSwgYW5kIHdyaXRlcyBldmVyeSBjb2xvclxuICogY2hhbm5lbC4gQSByZW5kZXIgcGFzcyB3aXRoIGFuIG9wYXF1ZSBkcmF3IHRoYXQgdXNlcyB0aGUgc3RlbmNpbCBvciBkb2VzIG5vdCB3cml0ZSBldmVyeSBjaGFubmVsIHJ1bnMgbm8gcHJlcGFzcyBhdFxuICogYWxsIChgX19oYXNPcGFxdWVPcmRlckRlcGVuZGVudERyYXdgKS5cbiAqXG4gKiBUaGUgb3RoZXIgb3BhcXVlIGRyYXdzIChvdGhlciBkZXB0aCBjb21wYXJlcywgbm8gZGVwdGggd3JpdGVzLCBkaXNjYXJkcykga2VlcCB0aGVpciBvd24gZGVwdGggc3RhdGUgaW4gdGhlIGNvbG9yXG4gKiBwYXNzIGFuZCBzZWUgdGhlIHByZXBhc3MgZGVwdGggb2YgdGhlIGRyYXdzIGFmdGVyIHRoZW0gdG9vLCBzbyB0aGV5IG1heSBwYXNzIG9yIGZhaWwgZGlmZmVyZW50bHkgdGhhbiB3aXRob3V0IHRoZVxuICogcHJlcGFzcy4gQXMgZXZlcnkgb3BhcXVlIGRyYXcgb2YgdGhlIHBhc3Mgd3JpdGVzIGV2ZXJ5IGNoYW5uZWwsIHRoYXQgY2hhbmdlcyBubyBjb2xvcjogd2hlcmV2ZXIgdGhlIHByZXBhc3MgZGVwdGggb2ZcbiAqIGEgbGF0ZXIgZHJhdyBkZWNpZGVzLCB0aGF0IGRyYXcgaXMgbmVhcmVyIGFuZCB3cml0ZXMgZXZlcnkgY2hhbm5lbCBvdmVyIHRoZW0gbGF0ZXIgKHRoZSBvcGFxdWUgcXVldWUgZG9lcyBub3QgYmxlbmQpLlxuICogQGludGVybmFsIEV4cG9ydGVkIGZvciB0aGUgdGVzdHNcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIF9pc0RlcHRoUHJlcGFzc0NvbXBhdGlibGUocmVuZGVyU3RhdGU6IE1hdGVyaWFsUmVuZGVyU3RhdGUpOiBib29sZWFuIHtcbiAgcmV0dXJuIF9pc0RyYXdPcmRlckluZGVwZW5kZW50KHJlbmRlclN0YXRlKSAmJiBfaXNDb2xvcldyaXRlTWFza0Z1bGwocmVuZGVyU3RhdGUpO1xufVxuXG4vKipcbiAqIFdoZXRoZXIgYSBtYXRlcmlhbCBpcyBkcmF3biBpbiB0aGUgZGVwdGggcHJlcGFzcy4gTWFza2VkLCBhbHBoYS10by1jb3ZlcmFnZSBhbmQgd2lyZWZyYW1lIG1hdGVyaWFscyBkaXNjYXJkXG4gKiBmcmFnbWVudHMgKG9yIGFwcGx5IGEgcGVyLXNhbXBsZSBjb3ZlcmFnZSksIHdoaWNoIHRoZSBwcmVwYXNzIGNhbm5vdCwgYW5kIG1hdGVyaWFscyB3aG9zZSBkZXB0aCBzdGF0ZSBpcyBub3QgdGhlXG4gKiBwcmVwYXNzJ3Mga2VlcCB0aGVpciBvd24uIE9ubHkgdGhlc2UgbWF0ZXJpYWxzIGNvbXBhcmUgd2l0aCBgJ2xlc3MtZXF1YWwnYCBpbiB0aGUgY29sb3IgcGFzcyBhZnRlciB0aGUgcHJlcGFzcy5cbiAqIEBpbnRlcm5hbCBFeHBvcnRlZCBmb3IgdGhlIHRlc3RzXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBfaXNEcmF3bkluRGVwdGhQcmVwYXNzKG1hdGVyaWFsOiBNYXRlcmlhbCk6IGJvb2xlYW4ge1xuICByZXR1cm4gKFxuICAgIG1hdGVyaWFsLmFscGhhTW9kZSAhPT0gQWxwaGFNb2RlLk1hc2sgJiZcbiAgICAhbWF0ZXJpYWwucmVuZGVyU3RhdGUuYWxwaGFUb0NvdmVyYWdlICYmXG4gICAgIW1hdGVyaWFsLmlzU2hhZGVyRGVmaW5lKCdSTl9VU0VfV0lSRUZSQU1FJykgJiZcbiAgICBfaXNEZXB0aFByZXBhc3NDb21wYXRpYmxlKG1hdGVyaWFsLnJlbmRlclN0YXRlKVxuICApO1xufVxuXG4vKiogVGhlIGRyYXcgb3B0aW9ucyBvZiBhIGNvbG9yIHBhc3MgZHJhdyB0aGF0IGtlZXBzIHRoZSBtYXRlcmlhbCdzIGRlcHRoIGNvbXBhcmUuICovXG5jb25zdCBLRUVQX0RFUFRIX0NPTVBBUkU6IHsgZGVwdGhPbmx5PzogYm9vbGVhbjsgYWxsb3dFcXVhbERlcHRoPzogYm9vbGVhbiB9ID0ge307XG5cbmV4cG9ydCBjbGFzcyBXZWJHcHVTdHJhdGVneUJhc2ljIGltcGxlbWVudHMgQ0dBUElTdHJhdGVneSB7XG4gIHByaXZhdGUgX19lbmdpbmU6IEVuZ2luZTtcblxuICBwcml2YXRlIF9fbGFzdE1hdGVyaWFsc1VwZGF0ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19sYXN0TGlnaHRDbHVzdGVyRGF0YVZlcnNpb24gPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RMaWdodENvbXBvbmVudHNVcGRhdGVDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fbGFzdEdwdUluc3RhbmNlRGF0YVZlcnNpb24gPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RTY2VuZUdyYXBoQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19sYXN0Q2FtZXJhQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19sYXN0Q2FtZXJhQ29udHJvbGxlckNvbXBvbmVudHNVcGRhdGVDb3VudCA9IC0xO1xuXG4gIHByaXZhdGUgX19sYXN0QmxlbmRTaGFwZUNvbXBvbmVudHNVcGRhdGVDb3VudEZvcldlaWdodHMgPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RNb3JwaE1heEluZGV4ID0gLTE7XG4gIHByaXZhdGUgX19jb3VudE9mQmxlbmRTaGFwZUNvbXBvbmVudHMgPSAtMTtcblxuICBwcml2YXRlIF9fc3RvcmFnZTogV2ViR3B1U3RyYXRlZ3lTdG9yYWdlO1xuICAvKiogVGhlIG1hdGVyaWFscyAodHlwZSBhbmQgc2FtcGxlciBhc3NpZ25tZW50KSB3aG9zZSBzYW1wbGVyIGNvdW50IG92ZXIgdGhlIGRldmljZSBsaW1pdCB3YXMgcmVwb3J0ZWQuICovXG4gIHByaXZhdGUgX19yZXBvcnRlZFNhbXBsZXJMaW1pdE1hdGVyaWFscyA9IG5ldyBTZXQ8c3RyaW5nPigpO1xuICAvKipcbiAgICogV2hldGhlciBhIG1hdGVyaWFsIG9mIHRoZSBwYXNzIGJlaW5nIHJlY29yZGVkIHdhcyBza2lwcGVkIGZvciBpdHMgc2FtcGxlciBjb3VudC4gQmluZGluZyBmZXdlciBkaXN0aW5jdCBzYW1wbGVyc1xuICAgKiBtYWtlcyBpdCBkcmF3YWJsZSBhZ2Fpbiwgc28gc3VjaCBhIHBhc3Mgc3RheXMgYXJtZWQgZXZlbiB3aGVuIGl0IGRyZXcgbm90aGluZy5cbiAgICovXG4gIHByaXZhdGUgX19pc1NhbXBsZXJMaW1pdFNraXBJblBhc3MgPSBmYWxzZTtcblxuICBwcml2YXRlIGNvbnN0cnVjdG9yKGVuZ2luZTogRW5naW5lKSB7XG4gICAgdGhpcy5fX2VuZ2luZSA9IGVuZ2luZTtcbiAgICB0aGlzLl9fc3RvcmFnZSA9IG5ldyBXZWJHcHVTdHJhdGVneVN0b3JhZ2UoZW5naW5lKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBzaW5nbGV0b24gaW5zdGFuY2Ugb2YgV2ViR3B1U3RyYXRlZ3lCYXNpYy5cbiAgICogQ3JlYXRlcyBhIG5ldyBpbnN0YW5jZSBpZiBub25lIGV4aXN0cy5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIHNpbmdsZXRvbiBpbnN0YW5jZSBvZiBXZWJHcHVTdHJhdGVneUJhc2ljXG4gICAqL1xuICBzdGF0aWMgaW5pdChlbmdpbmU6IEVuZ2luZSkge1xuICAgIHJldHVybiBuZXcgV2ViR3B1U3RyYXRlZ3lCYXNpYyhlbmdpbmUpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlcyB2ZXJ0ZXggc2hhZGVyIG1ldGhvZCBkZWZpbml0aW9ucyBmb3Igc3RvcmFnZSBidWZmZXIgYWNjZXNzLlxuICAgKiBUaGVzZSBtZXRob2RzIHByb3ZpZGUgc3RhbmRhcmRpemVkIGFjY2VzcyB0byB0cmFuc2Zvcm0gbWF0cmljZXMsIHZpc2liaWxpdHkgZmxhZ3MsXG4gICAqIGFuZCBtb3JwaGluZyBmdW5jdGlvbmFsaXR5IGluIHZlcnRleCBzaGFkZXJzLlxuICAgKlxuICAgKiBAcmV0dXJucyBXR1NMIHNoYWRlciBjb2RlIGNvbnRhaW5pbmcgaGVscGVyIGZ1bmN0aW9ucyBmb3Igc3RvcmFnZSBidWZmZXIgYWNjZXNzXG4gICAqL1xuICBzdGF0aWMgZ2V0VmVydGV4U2hhZGVyTWV0aG9kRGVmaW5pdGlvbnNfc3RvcmFnZUJ1ZmZlcihlbmdpbmU6IEVuZ2luZSwgc2hhZGVyVHlwZTogU2hhZGVyVHlwZUVudW0pIHtcbiAgICByZXR1cm4gZ2V0VmVydGV4U2hhZGVyTWV0aG9kRGVmaW5pdGlvbnNfc3RvcmFnZUJ1ZmZlcihlbmdpbmUsIHNoYWRlclR5cGUpO1xuICB9XG5cbiAgLyoqXG4gICAqIExvYWRzIGFuZCBwcmVwYXJlcyBhIG1lc2ggY29tcG9uZW50IGZvciByZW5kZXJpbmcuXG4gICAqIFNldHMgdXAgdmVydGV4IGJ1ZmZlciBvYmplY3RzIChWQk8pIGFuZCB2ZXJ0ZXggYXJyYXkgb2JqZWN0cyAoVkFPKSBpZiBub3QgYWxyZWFkeSBkb25lLlxuICAgKlxuICAgKiBAcGFyYW0gbWVzaENvbXBvbmVudCAtIFRoZSBtZXNoIGNvbXBvbmVudCB0byBsb2FkXG4gICAqIEByZXR1cm5zIFRydWUgaWYgdGhlIG1lc2ggd2FzIHN1Y2Nlc3NmdWxseSBsb2FkZWQsIGZhbHNlIGlmIHRoZSBtZXNoIGlzIG51bGxcbiAgICovXG4gICRsb2FkKG1lc2hDb21wb25lbnQ6IE1lc2hDb21wb25lbnQpOiBib29sZWFuIHtcbiAgICBjb25zdCBtZXNoID0gbWVzaENvbXBvbmVudC5tZXNoO1xuICAgIGlmIChtZXNoID09IG51bGwpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG5cbiAgICAvLyBzZXR1cCBWQk8gYW5kIFZBT1xuICAgIGlmICghbWVzaC5pc1NldFVwRG9uZSgpKSB7XG4gICAgICBtZXNoLl91cGRhdGVWQk9BbmRWQU8oKTtcbiAgICB9XG5cbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBQZXJmb3JtcyBjb21tb24gbG9hZGluZyBvcGVyYXRpb25zIHJlcXVpcmVkIGZvciB0aGUgV2ViR1BVIHN0cmF0ZWd5LlxuICAgKiBJbml0aWFsaXplcyBtb3JwaCB0YXJnZXQgYXJyYXlzIGFuZCB1cGRhdGVzIGJsZW5kIHNoYXBlIHN0b3JhZ2UgYnVmZmVycyB3aGVuIG5lZWRlZC5cbiAgICovXG4gIGNvbW1vbl8kbG9hZCgpOiB2b2lkIHtcbiAgICB0aGlzLl9fc3RvcmFnZS5pbml0TW9ycGhVbmlmb3JtQnVmZmVycygpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdXAgc2hhZGVyIHByb2dyYW1zIGZvciBhbGwgcHJpbWl0aXZlcyBpbiB0aGUgZ2l2ZW4gbWVzaCBjb21wb25lbnQuXG4gICAqIEl0ZXJhdGVzIHRocm91Z2ggYWxsIHByaW1pdGl2ZXMgYW5kIGVuc3VyZXMgdGhlaXIgbWF0ZXJpYWxzIGhhdmUgcHJvcGVyIHNoYWRlciBwcm9ncmFtcy5cbiAgICpcbiAgICogQHBhcmFtIG1lc2hDb21wb25lbnQgLSBUaGUgbWVzaCBjb21wb25lbnQgY29udGFpbmluZyBwcmltaXRpdmVzIHRvIHNldHVwXG4gICAqL1xuICBwcml2YXRlIF9fc2V0dXBTaGFkZXJQcm9ncmFtRm9yTWVzaENvbXBvbmVudChtZXNoQ29tcG9uZW50OiBNZXNoQ29tcG9uZW50KSB7XG4gICAgaWYgKG1lc2hDb21wb25lbnQubWVzaCA9PSBudWxsKSB7XG4gICAgICBNZXNoQ29tcG9uZW50LmFsZXJ0Tm9NZXNoU2V0KG1lc2hDb21wb25lbnQpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IHByaW1pdGl2ZU51bSA9IG1lc2hDb21wb25lbnQubWVzaC5nZXRQcmltaXRpdmVOdW1iZXIoKTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHByaW1pdGl2ZU51bTsgaSsrKSB7XG4gICAgICBjb25zdCBwcmltaXRpdmUgPSBtZXNoQ29tcG9uZW50Lm1lc2guZ2V0UHJpbWl0aXZlQXQoaSk7XG4gICAgICBjb25zdCBtYXRlcmlhbCA9IHByaW1pdGl2ZS5tYXRlcmlhbDtcbiAgICAgIHRoaXMuX3NldHVwU2hhZGVyUHJvZ3JhbShtYXRlcmlhbCwgcHJpbWl0aXZlKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB1cCBhIHNoYWRlciBwcm9ncmFtIGZvciBhIHNwZWNpZmljIG1hdGVyaWFsIGFuZCBwcmltaXRpdmUgY29tYmluYXRpb24uXG4gICAqIEhhbmRsZXMgc2hhZGVyIGNvbXBpbGF0aW9uIGVycm9ycyBieSBmYWxsaW5nIGJhY2sgdG8gYmFja3VwIG1hdGVyaWFscyB3aGVuIG5lY2Vzc2FyeS5cbiAgICpcbiAgICogQHBhcmFtIG1hdGVyaWFsIC0gVGhlIG1hdGVyaWFsIHRvIHNldHVwIHRoZSBzaGFkZXIgZm9yXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIHRoYXQgd2lsbCB1c2UgdGhpcyBtYXRlcmlhbFxuICAgKi9cbiAgcHJpdmF0ZSBfc2V0dXBTaGFkZXJQcm9ncmFtKG1hdGVyaWFsOiBNYXRlcmlhbCwgcHJpbWl0aXZlOiBQcmltaXRpdmUpIHtcbiAgICBpZiAobWF0ZXJpYWwgPT0gbnVsbCB8fCAhdGhpcy5fbmVlZHNTaGFkZXJQcm9ncmFtU2V0dXAobWF0ZXJpYWwsIHByaW1pdGl2ZSkpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICB0cnkge1xuICAgICAgdGhpcy5zZXR1cFNoYWRlckZvck1hdGVyaWFsKFxuICAgICAgICBtYXRlcmlhbCxcbiAgICAgICAgcHJpbWl0aXZlLFxuICAgICAgICBnZXRWZXJ0ZXhTaGFkZXJNZXRob2REZWZpbml0aW9uc19zdG9yYWdlQnVmZmVyKHRoaXMuX19lbmdpbmUsIFNoYWRlclR5cGUuVmVydGV4U2hhZGVyKSxcbiAgICAgICAgZ2V0VmVydGV4U2hhZGVyTWV0aG9kRGVmaW5pdGlvbnNfc3RvcmFnZUJ1ZmZlcih0aGlzLl9fZW5naW5lLCBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyKSxcbiAgICAgICAgZ2V0V2dzbEdsb2JhbFByb3BlcnR5QWNjZXNzb3IsXG4gICAgICAgIGdldFdnc2xNYXRlcmlhbFByb3BlcnR5QWNjZXNzb3IsXG4gICAgICAgIGdldE1vcnBoZWRQb3NpdGlvbkdldHRlcih0aGlzLl9fZW5naW5lKVxuICAgICAgKTtcbiAgICAgIHByaW1pdGl2ZS5fYmFja3VwTWF0ZXJpYWwoKTtcbiAgICB9IGNhdGNoIChlKSB7XG4gICAgICBMb2dnZXIuZGVmYXVsdC5lcnJvcihlIGFzIHN0cmluZyk7XG4gICAgICBwcmltaXRpdmUuX3Jlc3RvcmVNYXRlcmlhbCgpO1xuICAgICAgLy8gVGhlIHJlc3RvcmVkIG1hdGVyaWFsIG1heSBoYXZlIGJlZW4gcmVib3VuZCBzaW5jZSBpdCB3YXMgc2V0IHVwLCBzbyBpdCBnb2VzIHRocm91Z2ggdGhlIHNhbWUgY2hlY2tzOiBpdHNcbiAgICAgIC8vIHByb2dyYW1zIGJ1aWx0IHdpdGggYW5vdGhlciBzYW1wbGVyIGFzc2lnbm1lbnQgYXJlIGRyb3BwZWQsIGFuZCBpdCBpcyBza2lwcGVkIG92ZXIgdGhlIHNhbXBsZXIgbGltaXQuXG4gICAgICBjb25zdCByZXN0b3JlZE1hdGVyaWFsID0gcHJpbWl0aXZlLm1hdGVyaWFsO1xuICAgICAgaWYgKCF0aGlzLl9uZWVkc1NoYWRlclByb2dyYW1TZXR1cChyZXN0b3JlZE1hdGVyaWFsLCBwcmltaXRpdmUpKSB7XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cbiAgICAgIHRoaXMuc2V0dXBTaGFkZXJGb3JNYXRlcmlhbChcbiAgICAgICAgcmVzdG9yZWRNYXRlcmlhbCxcbiAgICAgICAgcHJpbWl0aXZlLFxuICAgICAgICBnZXRWZXJ0ZXhTaGFkZXJNZXRob2REZWZpbml0aW9uc19zdG9yYWdlQnVmZmVyKHRoaXMuX19lbmdpbmUsIFNoYWRlclR5cGUuVmVydGV4U2hhZGVyKSxcbiAgICAgICAgZ2V0VmVydGV4U2hhZGVyTWV0aG9kRGVmaW5pdGlvbnNfc3RvcmFnZUJ1ZmZlcih0aGlzLl9fZW5naW5lLCBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyKSxcbiAgICAgICAgZ2V0V2dzbEdsb2JhbFByb3BlcnR5QWNjZXNzb3IsXG4gICAgICAgIGdldFdnc2xNYXRlcmlhbFByb3BlcnR5QWNjZXNzb3IsXG4gICAgICAgIGdldE1vcnBoZWRQb3NpdGlvbkdldHRlcih0aGlzLl9fZW5naW5lKVxuICAgICAgKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUmV0dXJucyB3aGV0aGVyIHRoZSBzaGFkZXIgcHJvZ3JhbSBvZiB0aGUgbWF0ZXJpYWwgbXVzdCBiZSBzZXQgdXAgZm9yIHRoZSBwcmltaXRpdmU6IGl0IGhhcyBub25lLCBvciB0aGUgYm91bmRcbiAgICogc2FtcGxlcnMgY2hhbmdlZCB3aGljaCB0ZXh0dXJlcyBzaGFyZSBhIHNhbXBsZXIgYmluZGluZyAodGhlIFdHU0wgZGVjbGFyZXMgdGhlbSksIHVubGVzcyB0aGUgbWF0ZXJpYWwgYmluZHMgbW9yZVxuICAgKiBzYW1wbGVycyB0aGFuIHRoZSBkZXZpY2UgYWxsb3dzLiBObyBwcm9ncmFtIGlzIHRoZW4gc2V0IHVwLCBzbyB0aGUgbWF0ZXJpYWwgaXMgbm90IGRyYXduIChgaXNTa2lwRHJhd2luZ2ApLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9uZWVkc1NoYWRlclByb2dyYW1TZXR1cChtYXRlcmlhbDogTWF0ZXJpYWwsIHByaW1pdGl2ZTogUHJpbWl0aXZlKTogYm9vbGVhbiB7XG4gICAgLy8gQ2hlY2tlZCBiZWZvcmUgdGhlIHJlYWRpbmVzcyBvZiB0aGUgcHJpbWl0aXZlOiB0aGUga2V5IGlzIHRoZSBtYXRlcmlhbCdzLCBzbyB0aGUgcHJvZ3JhbXMgb2YgZXZlcnkgcHJpbWl0aXZlXG4gICAgLy8gYnVpbHQgd2l0aCB0aGUgcHJldmlvdXMgYXNzaWdubWVudCBhcmUgZHJvcHBlZCBiZWZvcmUgYSBwcm9ncmFtIGJ1aWx0IHdpdGggdGhlIG5ldyBvbmUgcmVjb3JkcyBpdC5cbiAgICBjb25zdCBidWlsdEtleSA9IG1hdGVyaWFsLl9zaGFkZXJTYW1wbGVyQXNzaWdubWVudEtleTtcbiAgICBpZiAoYnVpbHRLZXkgIT09IHVuZGVmaW5lZCAmJiBidWlsdEtleSAhPT0gbWF0ZXJpYWwuX2dldFNhbXBsZXJBc3NpZ25tZW50KCkua2V5KSB7XG4gICAgICBtYXRlcmlhbC5tYWtlU2hhZGVyc0ludmFsaWRhdGUoKTtcbiAgICAgIG1hdGVyaWFsLl9zaGFkZXJTYW1wbGVyQXNzaWdubWVudEtleSA9IHVuZGVmaW5lZDtcbiAgICB9XG4gICAgaWYgKG1hdGVyaWFsLmlzU2hhZGVyUHJvZ3JhbVJlYWR5KHByaW1pdGl2ZSkpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgaWYgKHRoaXMuX19pc092ZXJTYW1wbGVyTGltaXQobWF0ZXJpYWwpKSB7XG4gICAgICB0aGlzLl9faXNTYW1wbGVyTGltaXRTa2lwSW5QYXNzID0gdHJ1ZTtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogUmV0dXJucyB3aGV0aGVyIHRoZSBtYXRlcmlhbCBiaW5kcyBtb3JlIGRpc3RpbmN0IHNhbXBsZXJzIHRoYW4gYSBzaGFkZXIgc3RhZ2UgY2FuIHJlYWQsIGFuZCBsb2dzIGFuIGVycm9yLCBvbmNlXG4gICAqIHBlciBtYXRlcmlhbCB0eXBlIGFuZCBzYW1wbGVyIGFzc2lnbm1lbnQsIHdoZW4gaXQgZG9lcy4gSXRzIGJpbmQgZ3JvdXAgbGF5b3V0IHdvdWxkIGJlIGludmFsaWQsIHdoaWNoIGludmFsaWRhdGVzXG4gICAqIHRoZSBjb21tYW5kIGJ1ZmZlciB0aGF0IGRyYXdzIGl0LlxuICAgKi9cbiAgcHJpdmF0ZSBfX2lzT3ZlclNhbXBsZXJMaW1pdChtYXRlcmlhbDogTWF0ZXJpYWwpOiBib29sZWFuIHtcbiAgICBjb25zdCBhc3NpZ25tZW50ID0gbWF0ZXJpYWwuX2dldFNhbXBsZXJBc3NpZ25tZW50KCk7XG4gICAgY29uc3QgbWF4ID0gdGhpcy5fX2VuZ2luZS53ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0TWF4U2FtcGxlcnNQZXJTaGFkZXJTdGFnZSgpO1xuICAgIGlmIChhc3NpZ25tZW50LmNvdW50IDw9IG1heCkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICAvLyBUaGUgdmFyaWFudCBuYW1lIChtYXRlcmlhbFR5cGVOYW1lKSBpbmNsdWRlcyBldmVyeSBwYXJhbWV0ZXI7IHRoZSBzY2hlbWEgbmFtZSBpcyB0aGUgb25lIHVzZXJzIGtub3cuXG4gICAgY29uc3QgdHlwZU5hbWUgPSBtYXRlcmlhbC5fbWF0ZXJpYWxUeXBlPy5uYW1lID8/IG1hdGVyaWFsLm1hdGVyaWFsVHlwZU5hbWU7XG4gICAgY29uc3Qga2V5ID0gYCR7bWF0ZXJpYWwubWF0ZXJpYWxUeXBlTmFtZX18JHthc3NpZ25tZW50LmtleX1gO1xuICAgIGlmICghdGhpcy5fX3JlcG9ydGVkU2FtcGxlckxpbWl0TWF0ZXJpYWxzLmhhcyhrZXkpKSB7XG4gICAgICB0aGlzLl9fcmVwb3J0ZWRTYW1wbGVyTGltaXRNYXRlcmlhbHMuYWRkKGtleSk7XG4gICAgICB0aGlzLl9fZW5naW5lLmxvZ2dlci5lcnJvcihcbiAgICAgICAgYE1hdGVyaWFsIHR5cGUgJyR7dHlwZU5hbWV9JzogdGhlIHRleHR1cmVzIG9mIGEgbWF0ZXJpYWwgYXJlIGJvdW5kIHdpdGggJHthc3NpZ25tZW50LmNvdW50fSBkaXN0aW5jdCBzYW1wbGVycyAodGV4dHVyZXMgd2hvc2Ugc2FtcGxlcnMgc2FtcGxlIGlkZW50aWNhbGx5IHNoYXJlIG9uZSksIGJ1dCB0aGlzIGRldmljZSBhbGxvd3MgJHttYXh9IGluIGEgc2hhZGVyIHN0YWdlLiBUaGUgbWF0ZXJpYWwgd2lsbCBub3QgYmUgZHJhd247IGJpbmQgaXRzIHRleHR1cmVzIHdpdGggZmV3ZXIgZGlzdGluY3Qgc2FtcGxlcnMuYFxuICAgICAgKTtcbiAgICB9XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB1cCBzaGFkZXIgcHJvZ3JhbXMgZm9yIG1hdGVyaWFscyB1c2luZyB0aGUgV2ViR1BVIHJlbmRlcmluZyBzdHJhdGVneS5cbiAgICogVGhpcyBtZXRob2Qgb3JjaGVzdHJhdGVzIHRoZSBzaGFkZXIgY29tcGlsYXRpb24gcHJvY2VzcyBieSBwcm92aWRpbmcgdGhlIG5lY2Vzc2FyeVxuICAgKiBtZXRob2QgZGVmaW5pdGlvbnMgYW5kIHByb3BlcnR5IHNldHRlcnMuXG4gICAqXG4gICAqIEBwYXJhbSBtYXRlcmlhbCAtIFRoZSBtYXRlcmlhbCB0byBjcmVhdGUgc2hhZGVyIHByb2dyYW1zIGZvclxuICAgKiBAcGFyYW0gcHJpbWl0aXZlIC0gVGhlIHByaW1pdGl2ZSBnZW9tZXRyeSB0aGF0IHdpbGwgdXNlIHRoaXMgbWF0ZXJpYWxcbiAgICogQHBhcmFtIHZlcnRleFNoYWRlck1ldGhvZERlZmluaXRpb25zRm9yVmVydGV4U2hhZGVyIC0gV0dTTCBjb2RlIGNvbnRhaW5pbmcgdmVydGV4IHNoYWRlciBoZWxwZXIgbWV0aG9kc1xuICAgKiBAcGFyYW0gdmVydGV4U2hhZGVyTWV0aG9kRGVmaW5pdGlvbnNGb3JQaXhlbFNoYWRlciAtIFdHU0wgY29kZSBjb250YWluaW5nIHBpeGVsIHNoYWRlciBoZWxwZXIgbWV0aG9kc1xuICAgKiBAcGFyYW0gcHJvcGVydHlTZXR0ZXIgLSBGdW5jdGlvbiB0byBnZW5lcmF0ZSBwcm9wZXJ0eSBhY2Nlc3NvciBtZXRob2RzXG4gICAqL1xuICBwdWJsaWMgc2V0dXBTaGFkZXJGb3JNYXRlcmlhbChcbiAgICBtYXRlcmlhbDogTWF0ZXJpYWwsXG4gICAgcHJpbWl0aXZlOiBQcmltaXRpdmUsXG4gICAgdmVydGV4U2hhZGVyTWV0aG9kRGVmaW5pdGlvbnNGb3JWZXJ0ZXhTaGFkZXI6IHN0cmluZyxcbiAgICB2ZXJ0ZXhTaGFkZXJNZXRob2REZWZpbml0aW9uc0ZvclBpeGVsU2hhZGVyOiBzdHJpbmcsXG4gICAgcHJvcGVydHlTZXR0ZXJPZkdsb2JhbERhdGFSZXBvc2l0b3J5OiBnZXRTaGFkZXJQcm9wZXJ0eUZ1bmNPZkdsb2JhbERhdGFSZXBvc2l0b3J5LFxuICAgIHByb3BlcnR5U2V0dGVyT2ZNYXRlcmlhbDogZ2V0U2hhZGVyUHJvcGVydHlGdW5jT2ZNYXRlcmlhbCxcbiAgICBtb3JwaGVkUG9zaXRpb25HZXR0ZXI6IHN0cmluZ1xuICApOiB2b2lkIHtcbiAgICBjb25zdCBwcm9ncmFtVWlkID0gX2NyZWF0ZVdlYkdwdVNoYWRlclByb2dyYW0oXG4gICAgICB0aGlzLl9fZW5naW5lLFxuICAgICAgbWF0ZXJpYWwsXG4gICAgICBwcmltaXRpdmUsXG4gICAgICB2ZXJ0ZXhTaGFkZXJNZXRob2REZWZpbml0aW9uc0ZvclZlcnRleFNoYWRlcixcbiAgICAgIHZlcnRleFNoYWRlck1ldGhvZERlZmluaXRpb25zRm9yUGl4ZWxTaGFkZXIsXG4gICAgICBwcm9wZXJ0eVNldHRlck9mR2xvYmFsRGF0YVJlcG9zaXRvcnksXG4gICAgICBwcm9wZXJ0eVNldHRlck9mTWF0ZXJpYWwsXG4gICAgICBtb3JwaGVkUG9zaXRpb25HZXR0ZXJcbiAgICApO1xuICAgIG1hdGVyaWFsLl9yZWdpc3RlclNoYWRlclByb2dyYW0ocHJpbWl0aXZlLCBwcm9ncmFtVWlkKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBQZXJmb3JtcyBwcmUtcmVuZGVyaW5nIG9wZXJhdGlvbnMgcmVxdWlyZWQgYmVmb3JlIGRyYXdpbmcuXG4gICAqIFVwZGF0ZXMgc3RvcmFnZSBidWZmZXJzIHdoZW4gY29tcG9uZW50cyBoYXZlIGJlZW4gbW9kaWZpZWQgYW5kIGhhbmRsZXMgbW9ycGggdGFyZ2V0IHVwZGF0ZXMuXG4gICAqIFRoaXMgbWV0aG9kIHNob3VsZCBiZSBjYWxsZWQgb25jZSBwZXIgZnJhbWUgYmVmb3JlIGFueSByZW5kZXJpbmcgb3BlcmF0aW9ucy5cbiAgICovXG4gIHByZXJlbmRlcigpOiB2b2lkIHtcbiAgICAvLyBSZS11cGxvYWQgdGhlIEdQVSBpbnN0YW5jZSBkYXRhIHdoZW4gYW55IG9mIGl0cyBzb3VyY2VzIGNoYW5nZWQuIFRoZSBsaWdodCBjbHVzdGVyIHN5c3RlbSB3cml0ZXMgdGhlXG4gICAgLy8gYWxsLWxpZ2h0IGxpc3QgYW5kIHRoZSBjbHVzdGVyIHRhYmxlcyBpbnRvIHRoZSBzYW1lIHN0b3JhZ2UgYnVmZmVyLCBzbyBpdHMgYGRhdGFWZXJzaW9uYCBpcyBjb21wYXJlZCBoZXJlXG4gICAgLy8gbGlrZSB0aGUgY29tcG9uZW50IHVwZGF0ZSBjb3VudHMuXG4gICAgaWYgKFxuICAgICAgQW5pbWF0aW9uQ29tcG9uZW50LmdldElzQW5pbWF0aW5nKHRoaXMuX19lbmdpbmUpIHx8XG4gICAgICBUcmFuc2Zvcm1Db21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSkgIT09IHRoaXMuX19sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50IHx8XG4gICAgICBTY2VuZUdyYXBoQ29tcG9uZW50LmdldFVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpICE9PSB0aGlzLl9fbGFzdFNjZW5lR3JhcGhDb21wb25lbnRzVXBkYXRlQ291bnQgfHxcbiAgICAgIENhbWVyYUNvbXBvbmVudC5nZXRDdXJyZW50Q2FtZXJhVXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSkgIT09IHRoaXMuX19sYXN0Q2FtZXJhQ29tcG9uZW50c1VwZGF0ZUNvdW50IHx8XG4gICAgICBfZ2V0Q2FtZXJhQ29udHJvbGxlclVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpICE9PSB0aGlzLl9fbGFzdENhbWVyYUNvbnRyb2xsZXJDb21wb25lbnRzVXBkYXRlQ291bnQgfHxcbiAgICAgIHRoaXMuX19lbmdpbmUubWF0ZXJpYWxSZXBvc2l0b3J5LnN0YXRlVmVyc2lvbiAhPT0gdGhpcy5fX2xhc3RNYXRlcmlhbHNVcGRhdGVDb3VudCB8fFxuICAgICAgdGhpcy5fX2VuZ2luZS5saWdodENsdXN0ZXJTeXN0ZW0uZGF0YVZlcnNpb24gIT09IHRoaXMuX19sYXN0TGlnaHRDbHVzdGVyRGF0YVZlcnNpb24gfHxcbiAgICAgIExpZ2h0Q29tcG9uZW50LmdldFVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpICE9PSB0aGlzLl9fbGFzdExpZ2h0Q29tcG9uZW50c1VwZGF0ZUNvdW50IHx8XG4gICAgICB0aGlzLl9fZW5naW5lLl9ncHVJbnN0YW5jZURhdGFWZXJzaW9uICE9PSB0aGlzLl9fbGFzdEdwdUluc3RhbmNlRGF0YVZlcnNpb25cbiAgICApIHtcbiAgICAgIGNvbnN0IGlzU3RvcmFnZUJ1ZmZlclJlY3JlYXRlZCA9IHRoaXMuX19zdG9yYWdlLmNyZWF0ZUFuZFVwZGF0ZVN0b3JhZ2VCdWZmZXIoKTtcbiAgICAgIC8vIFRoZSBHUFUgY3VsbGluZyByZWFkcyB0aGUgdHJhbnNmb3JtcyBhbmQgdGhlIHZpc2liaWxpdHkgb2YgdGhlIGluc3RhbmNlcyBmcm9tIHRoZSBHUFUgaW5zdGFuY2UgZGF0YS5cbiAgICAgIHRoaXMuX19lbmdpbmUud2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5Ll9tYXJrR3B1Q3VsbGluZ0lucHV0c0RpcnR5KCk7XG4gICAgICAvLyBUaGUgY29tcHV0ZSBzaGFkZXJzIHJlYnVpbGQgdGhlIGxpZ2h0IGNsdXN0ZXJzIHdoZW4gdGhlaXIgaW5wdXRzIGNoYW5nZWQsIGFuZCBhZnRlciBhIG5ldyBzdG9yYWdlIGJ1ZmZlciB3YXNcbiAgICAgIC8vIGNyZWF0ZWQgZnJvbSB0aGUgQ1BVIGRhdGEgKHdoaWNoIGRvZXMgbm90IGNvbnRhaW4gdGhlIGNsdXN0ZXJzIGJ1aWx0IG9uIHRoZSBHUFUpLlxuICAgICAgLy8gVGhlIG9yZGVyIG1hdHRlcnM6IHRoZSBidWlsZCBkaXNwYXRjaGVzIG11c3QgYmUgcmVjb3JkZWQgYWZ0ZXIgdGhlIHVwbG9hZHMsIHNvIHRoYXQgdGhleSBvdmVyd3JpdGUgdGhlXG4gICAgICAvLyAoc3RhbGUgb3IgemVyb2VkKSBjbHVzdGVyIHJlZ2lvbnMgb2YgdGhlIENQVSBkYXRhLlxuICAgICAgY29uc3QgbGlnaHRDbHVzdGVyRGF0YVZlcnNpb24gPSB0aGlzLl9fZW5naW5lLmxpZ2h0Q2x1c3RlclN5c3RlbS5kYXRhVmVyc2lvbjtcbiAgICAgIHRoaXMuX19zdG9yYWdlLnVwZGF0ZUxpZ2h0Q2x1c3RlcnMobGlnaHRDbHVzdGVyRGF0YVZlcnNpb24sIGlzU3RvcmFnZUJ1ZmZlclJlY3JlYXRlZCk7XG4gICAgICB0aGlzLl9fbGFzdFRyYW5zZm9ybUNvbXBvbmVudHNVcGRhdGVDb3VudCA9IFRyYW5zZm9ybUNvbXBvbmVudC5nZXRVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKTtcbiAgICAgIHRoaXMuX19sYXN0U2NlbmVHcmFwaENvbXBvbmVudHNVcGRhdGVDb3VudCA9IFNjZW5lR3JhcGhDb21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSk7XG4gICAgICB0aGlzLl9fbGFzdENhbWVyYUNvbXBvbmVudHNVcGRhdGVDb3VudCA9IENhbWVyYUNvbXBvbmVudC5nZXRDdXJyZW50Q2FtZXJhVXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSk7XG4gICAgICB0aGlzLl9fbGFzdENhbWVyYUNvbnRyb2xsZXJDb21wb25lbnRzVXBkYXRlQ291bnQgPSBfZ2V0Q2FtZXJhQ29udHJvbGxlclVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpO1xuICAgICAgdGhpcy5fX2xhc3RNYXRlcmlhbHNVcGRhdGVDb3VudCA9IHRoaXMuX19lbmdpbmUubWF0ZXJpYWxSZXBvc2l0b3J5LnN0YXRlVmVyc2lvbjtcbiAgICAgIHRoaXMuX19sYXN0TGlnaHRDbHVzdGVyRGF0YVZlcnNpb24gPSB0aGlzLl9fZW5naW5lLmxpZ2h0Q2x1c3RlclN5c3RlbS5kYXRhVmVyc2lvbjtcbiAgICAgIHRoaXMuX19sYXN0TGlnaHRDb21wb25lbnRzVXBkYXRlQ291bnQgPSBMaWdodENvbXBvbmVudC5nZXRVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKTtcbiAgICAgIHRoaXMuX19sYXN0R3B1SW5zdGFuY2VEYXRhVmVyc2lvbiA9IHRoaXMuX19lbmdpbmUuX2dwdUluc3RhbmNlRGF0YVZlcnNpb247XG4gICAgfVxuXG4gICAgY29uc3QgbW9ycGhNYXhJbmRleCA9IFByaW1pdGl2ZS5nZXRQcmltaXRpdmVDb3VudEhhc01vcnBoKCk7XG4gICAgaWYgKG1vcnBoTWF4SW5kZXggIT09IHRoaXMuX19sYXN0TW9ycGhNYXhJbmRleCkge1xuICAgICAgdGhpcy5fX3N0b3JhZ2UuY3JlYXRlT3JVcGRhdGVTdG9yYWdlQmxlbmRTaGFwZUJ1ZmZlcigpO1xuICAgICAgdGhpcy5fX2xhc3RNb3JwaE1heEluZGV4ID0gbW9ycGhNYXhJbmRleDtcbiAgICAgIC8vIFRoZSB2ZXJ0ZXggZGVmb3JtYXRpb24gb2YgdGhlIEdQVSBjdWxsaW5nIHJlYWRzIHRoZSBtb3JwaCB0YXJnZXRzLlxuICAgICAgdGhpcy5fX2VuZ2luZS53ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuX21hcmtHcHVDdWxsaW5nSW5wdXRzRGlydHkoKTtcbiAgICB9XG5cbiAgICBpZiAoXG4gICAgICBCbGVuZFNoYXBlQ29tcG9uZW50LnVwZGF0ZUNvdW50ICE9PSB0aGlzLl9fbGFzdEJsZW5kU2hhcGVDb21wb25lbnRzVXBkYXRlQ291bnRGb3JXZWlnaHRzIHx8XG4gICAgICBCbGVuZFNoYXBlQ29tcG9uZW50LmdldENvdW50T2ZCbGVuZFNoYXBlQ29tcG9uZW50cyh0aGlzLl9fZW5naW5lKSAhPT0gdGhpcy5fX2NvdW50T2ZCbGVuZFNoYXBlQ29tcG9uZW50c1xuICAgICkge1xuICAgICAgdGhpcy5fX3N0b3JhZ2UudXBkYXRlTW9ycGhXZWlnaHRzVW5pZm9ybUJ1ZmZlcigpO1xuICAgICAgLy8gVGhlIHZlcnRleCBkZWZvcm1hdGlvbiBvZiB0aGUgR1BVIGN1bGxpbmcgcmVhZHMgdGhlIGJsZW5kIHNoYXBlIHdlaWdodHMuXG4gICAgICB0aGlzLl9fZW5naW5lLndlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5fbWFya0dwdUN1bGxpbmdJbnB1dHNEaXJ0eSgpO1xuICAgICAgdGhpcy5fX2xhc3RCbGVuZFNoYXBlQ29tcG9uZW50c1VwZGF0ZUNvdW50Rm9yV2VpZ2h0cyA9IEJsZW5kU2hhcGVDb21wb25lbnQudXBkYXRlQ291bnQ7XG4gICAgICB0aGlzLl9fY291bnRPZkJsZW5kU2hhcGVDb21wb25lbnRzID0gQmxlbmRTaGFwZUNvbXBvbmVudC5nZXRDb3VudE9mQmxlbmRTaGFwZUNvbXBvbmVudHModGhpcy5fX2VuZ2luZSk7XG4gICAgICB0aGlzLl9fZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5fbWFrZVNoYWRlckludmFsaWRhdGVUb01vcnBoTWF0ZXJpYWxzKCk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuX19zdG9yYWdlLnNldHRsZVByZXZpb3VzTW9ycGhXZWlnaHRzKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIE1haW4gcmVuZGVyaW5nIG1ldGhvZCB0aGF0IGRyYXdzIGFsbCBwcmltaXRpdmVzIGluIHRoZSBzcGVjaWZpZWQgcmVuZGVyIHBhc3MuXG4gICAqIEhhbmRsZXMgZGlmZmVyZW50IHByaW1pdGl2ZSB0eXBlcyAob3BhcXVlLCB0cmFuc2x1Y2VudCwgYmxlbmQpIHdpdGggYXBwcm9wcmlhdGUgZGVwdGggd3JpdGluZyBzZXR0aW5ncy5cbiAgICpcbiAgICogQHBhcmFtIHByaW1pdGl2ZVVpZHMgLSBBcnJheSBvZiBwcmltaXRpdmUgVUlEcyB0byByZW5kZXIsIHNvcnRlZCBieSByZW5kZXJpbmcgb3JkZXJcbiAgICogQHBhcmFtIHJlbmRlclBhc3MgLSBUaGUgcmVuZGVyIHBhc3MgY29uZmlndXJhdGlvbiBjb250YWluaW5nIHJlbmRlcmluZyBzZXR0aW5nc1xuICAgKiBAcGFyYW0gcmVuZGVyUGFzc1RpY2tDb3VudCAtIEN1cnJlbnQgdGljayBjb3VudCBmb3IgYW5pbWF0aW9uIGFuZCB0aW1pbmcgcHVycG9zZXNcbiAgICogQHBhcmFtIGRpc3BsYXlJZHggLSBUaGUgaW5kZXggb2YgdGhlIGRpc3BsYXkgdG8gcmVuZGVyIHRvXG4gICAqIEByZXR1cm5zIFRydWUgaWYgYW55IHByaW1pdGl2ZXMgd2VyZSBzdWNjZXNzZnVsbHkgcmVuZGVyZWRcbiAgICovXG4gIGNvbW1vbl8kcmVuZGVyKFxuICAgIHByaW1pdGl2ZVVpZHM6IFByaW1pdGl2ZVVJRFtdLFxuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsXG4gICAgX3JlbmRlclBhc3NUaWNrQ291bnQ6IENvdW50LFxuICAgIGRpc3BsYXlJZHg6IEluZGV4XG4gICk6IGJvb2xlYW4ge1xuICAgIGlmIChyZW5kZXJQYXNzLmlzQnVmZmVyTGVzc1JlbmRlcmluZ01vZGUoKSkge1xuICAgICAgLy8gUmVwb3J0ZWQgYXMgcmVuZGVyZWQgZXZlbiB3aGVuIHRoZSBtYXRlcmlhbCBjYW5ub3QgYmUgZHJhd246IHRoZSBwYXNzIHN0aWxsIG9wZW5zIGl0cyBhdHRhY2htZW50cyAoY2xlYXIsXG4gICAgICAvLyBNU0FBIHJlc29sdmUpIHdoZW4gaXRzIGJ1bmRsZSBpcyBmaW5pc2hlZCwgYW5kIHN0YXlzIGFybWVkIGZvciBhIG1hdGVyaWFsIHNldCBsYXRlciB3aXRoIHNldE1hdGVyaWFsLlxuICAgICAgdGhpcy5fX3JlbmRlcldpdGhvdXRCdWZmZXJzKHJlbmRlclBhc3MsIGRpc3BsYXlJZHgpO1xuICAgICAgcmV0dXJuIHRydWU7XG4gICAgfVxuXG4gICAgdGhpcy5fX2lzU2FtcGxlckxpbWl0U2tpcEluUGFzcyA9IGZhbHNlO1xuICAgIGxldCByZW5kZXJlZFNvbWV0aGluZyA9IGZhbHNlO1xuICAgIGNvbnN0IGlzWldyaXRlID0gcmVuZGVyUGFzcy5pc0RlcHRoVGVzdCAmJiByZW5kZXJQYXNzLmRlcHRoV3JpdGVNYXNrO1xuICAgIGNvbnN0IHVzZURlcHRoUHJlcGFzcyA9IHRoaXMuX19pc0RlcHRoUHJlcGFzc0F2YWlsYWJsZShwcmltaXRpdmVVaWRzLCByZW5kZXJQYXNzKTtcbiAgICAvLyBEcmF3IHRoZSBvcGFxdWUgcHJpbWl0aXZlcyBkZXB0aC1vbmx5IGZpcnN0LCBzbyB0aGUgY29sb3IgcGFzcyBjYW4gcmVqZWN0IGhpZGRlbiBmcmFnbWVudHMgYmVmb3JlIHNoYWRpbmcuXG4gICAgaWYgKHVzZURlcHRoUHJlcGFzcykge1xuICAgICAgZm9yIChsZXQgaSA9IHJlbmRlclBhc3MuX2xhc3RPcGFxdWVJbmRleDsgaSA+PSAwOyBpLS0pIHtcbiAgICAgICAgdGhpcy5yZW5kZXJJbm5lcihwcmltaXRpdmVVaWRzW2ldLCByZW5kZXJQYXNzLCB0cnVlLCBkaXNwbGF5SWR4LCB7IGRlcHRoT25seTogdHJ1ZSB9KTtcbiAgICAgIH1cbiAgICB9XG4gICAgLy8gRm9yIG9wYXF1ZSBwcmltaXRpdmVzXG4gICAgaWYgKHJlbmRlclBhc3MuX3RvUmVuZGVyT3BhcXVlUHJpbWl0aXZlcykge1xuICAgICAgZm9yIChsZXQgaSA9IHJlbmRlclBhc3MuX2xhc3RPcGFxdWVJbmRleDsgaSA+PSAwOyBpLS0pIHtcbiAgICAgICAgLy8gRHJhd2luZyBmcm9tIHRoZSBuZWFyZXN0IG9iamVjdFxuICAgICAgICBjb25zdCBwcmltaXRpdmVVaWQgPSBwcmltaXRpdmVVaWRzW2ldO1xuICAgICAgICBjb25zdCByZW5kZXJlZCA9IHRoaXMucmVuZGVySW5uZXIocHJpbWl0aXZlVWlkLCByZW5kZXJQYXNzLCBpc1pXcml0ZSwgZGlzcGxheUlkeCwge1xuICAgICAgICAgIGFsbG93RXF1YWxEZXB0aDogdXNlRGVwdGhQcmVwYXNzLFxuICAgICAgICB9KTtcbiAgICAgICAgcmVuZGVyZWRTb21ldGhpbmcgfHw9IHJlbmRlcmVkO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIEZvciB0cmFuc2x1Y2VudCBwcmltaXRpdmVzXG4gICAgaWYgKHJlbmRlclBhc3MuX3RvUmVuZGVyVHJhbnNsdWNlbnRQcmltaXRpdmVzKSB7XG4gICAgICAvLyBEcmF3IFRyYW5zbHVjZW50IHByaW1pdGl2ZXNcbiAgICAgIGZvciAobGV0IGkgPSByZW5kZXJQYXNzLl9sYXN0T3BhcXVlSW5kZXggKyAxOyBpIDw9IHJlbmRlclBhc3MuX2xhc3RUcmFuc2x1Y2VudEluZGV4OyBpKyspIHtcbiAgICAgICAgY29uc3QgcHJpbWl0aXZlVWlkID0gcHJpbWl0aXZlVWlkc1tpXTtcbiAgICAgICAgY29uc3QgcmVuZGVyZWQgPSB0aGlzLnJlbmRlcklubmVyKHByaW1pdGl2ZVVpZCwgcmVuZGVyUGFzcywgaXNaV3JpdGUsIGRpc3BsYXlJZHgpO1xuICAgICAgICByZW5kZXJlZFNvbWV0aGluZyB8fD0gcmVuZGVyZWQ7XG4gICAgICB9XG4gICAgfVxuXG4gICAgaWYgKHJlbmRlclBhc3MuX3RvUmVuZGVyQmxlbmRXaXRoWldyaXRlUHJpbWl0aXZlcykge1xuICAgICAgLy8gRHJhdyBCbGVuZCBwcmltaXRpdmVzIHdpdGggWldyaXRlXG4gICAgICBmb3IgKGxldCBpID0gcmVuZGVyUGFzcy5fbGFzdFRyYW5zbHVjZW50SW5kZXggKyAxOyBpIDw9IHJlbmRlclBhc3MuX2xhc3RCbGVuZFdpdGhaV3JpdGVJbmRleDsgaSsrKSB7XG4gICAgICAgIGNvbnN0IHByaW1pdGl2ZVVpZCA9IHByaW1pdGl2ZVVpZHNbaV07XG4gICAgICAgIGNvbnN0IHJlbmRlcmVkID0gdGhpcy5yZW5kZXJJbm5lcihwcmltaXRpdmVVaWQsIHJlbmRlclBhc3MsIGlzWldyaXRlLCBkaXNwbGF5SWR4KTtcbiAgICAgICAgcmVuZGVyZWRTb21ldGhpbmcgfHw9IHJlbmRlcmVkO1xuICAgICAgfVxuICAgIH1cblxuICAgIGlmIChyZW5kZXJQYXNzLl90b1JlbmRlckJsZW5kV2l0aG91dFpXcml0ZVByaW1pdGl2ZXMpIHtcbiAgICAgIC8vIERyYXcgQmxlbmQgcHJpbWl0aXZlcyB3aXRob3V0IFpXcml0ZVxuICAgICAgZm9yIChsZXQgaSA9IHJlbmRlclBhc3MuX2xhc3RCbGVuZFdpdGhaV3JpdGVJbmRleCArIDE7IGkgPD0gcmVuZGVyUGFzcy5fbGFzdEJsZW5kV2l0aG91dFpXcml0ZUluZGV4OyBpKyspIHtcbiAgICAgICAgY29uc3QgcHJpbWl0aXZlVWlkID0gcHJpbWl0aXZlVWlkc1tpXTtcbiAgICAgICAgY29uc3QgcmVuZGVyZWQgPSB0aGlzLnJlbmRlcklubmVyKHByaW1pdGl2ZVVpZCwgcmVuZGVyUGFzcywgZmFsc2UsIGRpc3BsYXlJZHgpO1xuICAgICAgICByZW5kZXJlZFNvbWV0aGluZyB8fD0gcmVuZGVyZWQ7XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gQSBwYXNzIHRoYXQgcmVwb3J0cyBub3RoaW5nIGlzIG5vdCByZWNvcmRlZCBhZ2FpbiAoV2ViR3B1RnJhbWVSZW5kZXJlciksIHNvIGEgcGFzcyB3aG9zZSBtYXRlcmlhbHMgd2VyZSBza2lwcGVkXG4gICAgLy8gZm9yIHRoZWlyIHNhbXBsZXIgY291bnQgc3RheXMgYXJtZWQ6IGEgdGV4dHVyZSBiaW5kaW5nIGNoYW5nZSByZS1yZWNvcmRzIGl0LlxuICAgIHJldHVybiByZW5kZXJlZFNvbWV0aGluZyB8fCB0aGlzLl9faXNTYW1wbGVyTGltaXRTa2lwSW5QYXNzO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlbmRlcnMgcHJpbWl0aXZlcyB3aXRob3V0IHVzaW5nIHZlcnRleC9pbmRleCBidWZmZXJzLlxuICAgKiBUaGlzIGlzIHVzZWQgZm9yIHNwZWNpYWwgcmVuZGVyaW5nIG1vZGVzIGxpa2UgZnVsbC1zY3JlZW4gZWZmZWN0cyBvciBwcm9jZWR1cmFsIGdlb21ldHJ5LlxuICAgKlxuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFRoZSByZW5kZXIgcGFzcyBjb250YWluaW5nIHRoZSBtYXRlcmlhbCBhbmQgcmVuZGVyaW5nIGNvbmZpZ3VyYXRpb25cbiAgICogQHBhcmFtIGRpc3BsYXlJZHggLSBUaGUgaW5kZXggb2YgdGhlIGRpc3BsYXkgdG8gcmVuZGVyIHRvICh0aGUgZXllIGluIHN0ZXJlbyBWUilcbiAgICogQHJldHVybnMgRmFsc2Ugd2hlbiB0aGUgbWF0ZXJpYWwgY2Fubm90IGJlIGRyYXduIChzZWUgYGlzU2tpcERyYXdpbmdgKSBhbmQgbm8gZHJhdyB3YXMgcmVjb3JkZWRcbiAgICovXG4gIHByaXZhdGUgX19yZW5kZXJXaXRob3V0QnVmZmVycyhyZW5kZXJQYXNzOiBSZW5kZXJQYXNzLCBkaXNwbGF5SWR4OiBJbmRleCk6IGJvb2xlYW4ge1xuICAgIGNvbnN0IG1hdGVyaWFsID0gcmVuZGVyUGFzcy5tYXRlcmlhbCE7XG4gICAgY29uc3QgcHJpbWl0aXZlID0gcmVuZGVyUGFzcy5fZHVtbXlQcmltaXRpdmVGb3JCdWZmZXJMZXNzUmVuZGVyaW5nO1xuICAgIHRoaXMuX3NldHVwU2hhZGVyUHJvZ3JhbShtYXRlcmlhbCwgcHJpbWl0aXZlKTtcbiAgICBpZiAoaXNTa2lwRHJhd2luZyhtYXRlcmlhbCwgcHJpbWl0aXZlKSkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cblxuICAgIGNvbnN0IHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUud2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGNvbnN0IHdlYnhyU3lzdGVtID0gdGhpcy5fX2VuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ7XG4gICAgLy8gVGhlIHBhc3MgaXMgcmVjb3JkZWQgaW50byB0aGUgcmVuZGVyIGJ1bmRsZSBvZiB0aGlzIGRpc3BsYXksIHNvIGEgc3RlcmVvIFZSIHBhc3MgaGFzIHRvXG4gICAgLy8gcmVhZCB0aGUgY2FtZXJhIG9mIHRoZSBzYW1lIGV5ZS4gVXNpbmcgZGlzcGxheSAwIGZvciBldmVyeSBleWUgZHJldyB0aGUgYmFja2dyb3VuZCAoYW5kXG4gICAgLy8gdGhlIHJheW1hcmNoaW5nIFNERikgb2YgdGhlIGxlZnQgZXllIGludG8gdGhlIHJpZ2h0IGV5ZSBhcyB3ZWxsLlxuICAgIGNvbnN0IGlzVlJNYWluUGFzcyA9ICh3ZWJ4clN5c3RlbT8uaXNXZWJYUk1vZGUgPz8gZmFsc2UpICYmIHJlbmRlclBhc3MuaXNWclJlbmRlcmluZztcbiAgICBjb25zdCBjYW1lcmFTSUQgPSB0aGlzLl9fZ2V0QXBwcm9wcmlhdGVDYW1lcmFDb21wb25lbnRTSUQocmVuZGVyUGFzcywgZGlzcGxheUlkeCBhcyAwIHwgMSwgaXNWUk1haW5QYXNzKTtcbiAgICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuc2V0RHJhd1BhcmFtZXRlcnMoXG4gICAgICBtYXRlcmlhbC5tYXRlcmlhbFNJRCxcbiAgICAgIGNhbWVyYVNJRCxcbiAgICAgIHJlbmRlclBhc3MuX2dldEVmZmVjdGl2ZUVudmlyb25tZW50KCkuZW52aXJvbm1lbnRTSUQsXG4gICAgICAwLFxuICAgICAgMFxuICAgICk7XG4gICAgLy8gQSBidWZmZXItbGVzcyBkcmF3IGhhcyBubyByZW5kZXIgcXVldWUsIHNvIGl0IGFwcGxpZXMgdGhlIGJsZW5kIG9wdC1pbiBvZiBkZXB0aCB3cml0ZXMgaXRzZWxmLlxuICAgIGNvbnN0IGlzWldyaXRlID0gcmVuZGVyUGFzcy5pc0RlcHRoVGVzdCAmJiByZW5kZXJQYXNzLmRlcHRoV3JpdGVNYXNrICYmIG1hdGVyaWFsLl9pc1F1ZXVlRGVwdGhXcml0YWJsZSgpO1xuICAgIHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5kcmF3KHRoaXMuX19lbmdpbmUsIHByaW1pdGl2ZSwgbWF0ZXJpYWwsIHJlbmRlclBhc3MsIGNhbWVyYVNJRCwgaXNaV3JpdGUsIGRpc3BsYXlJZHgpO1xuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIFdoZXRoZXIgdGhlIGRlcHRoIHByZXBhc3MgY2FuIHJ1biBmb3IgdGhlIHJlbmRlciBwYXNzOiBpdCBtdXN0IGJlIGVuYWJsZWQsIGRyYXcgdGhlIHNjZW5lIGl0c2VsZiAocmVuZGVyIHBhc3Nlc1xuICAgKiB3aXRoIGEgbWF0ZXJpYWwgb3ZlcnJpZGUgc3VjaCBhcyBzaGFkb3cgbWFwcyBhbmQgcG9zdCBlZmZlY3RzIGFyZSBleGNsdWRlZCksIHdyaXRlIGRlcHRoLCBhbmQgZHJhdyBubyBvcGFxdWVcbiAgICogcHJpbWl0aXZlIHRoYXQgdXNlcyB0aGUgc3RlbmNpbCBvciBkb2VzIG5vdCB3cml0ZSBldmVyeSBjb2xvciBjaGFubmVsLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2lzRGVwdGhQcmVwYXNzQXZhaWxhYmxlKHByaW1pdGl2ZVVpZHM6IFByaW1pdGl2ZVVJRFtdLCByZW5kZXJQYXNzOiBSZW5kZXJQYXNzKSB7XG4gICAgY29uc3QgZnJhbWVidWZmZXIgPSByZW5kZXJQYXNzLmdldEZyYW1lYnVmZmVyKCk7XG4gICAgcmV0dXJuIChcbiAgICAgIHRoaXMuX19lbmdpbmUuY29uZmlnLmlzRGVwdGhQcmVwYXNzRW5hYmxlZCAmJlxuICAgICAgcmVuZGVyUGFzcy5tYXRlcmlhbCA9PSBudWxsICYmXG4gICAgICByZW5kZXJQYXNzLmlzRGVwdGhUZXN0ICYmXG4gICAgICByZW5kZXJQYXNzLmRlcHRoV3JpdGVNYXNrICYmXG4gICAgICAoZnJhbWVidWZmZXIgPT0gbnVsbCB8fCBmcmFtZWJ1ZmZlci5kZXB0aEF0dGFjaG1lbnQgIT0gbnVsbCkgJiZcbiAgICAgIHJlbmRlclBhc3MuX3RvUmVuZGVyT3BhcXVlUHJpbWl0aXZlcyAmJlxuICAgICAgcmVuZGVyUGFzcy5fbGFzdE9wYXF1ZUluZGV4ID49IDAgJiZcbiAgICAgICF0aGlzLl9faGFzT3BhcXVlT3JkZXJEZXBlbmRlbnREcmF3KHByaW1pdGl2ZVVpZHMsIHJlbmRlclBhc3MpXG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXaGV0aGVyIGFuIG9wYXF1ZSBwcmltaXRpdmUgb2YgdGhlIHJlbmRlciBwYXNzIHVzZXMgdGhlIHN0ZW5jaWwgb3IgZG9lcyBub3Qgd3JpdGUgZXZlcnkgY29sb3IgY2hhbm5lbC4gVGhlXG4gICAqIHByZXBhc3Mgd3JpdGVzIHRoZSBkZXB0aCBvZiBldmVyeSBvdGhlciBvcGFxdWUgZHJhdyBmaXJzdCwgd2hpY2ggd291bGQgY2hhbmdlIHdoYXQgc3VjaCBhIGRyYXcgbGVhdmVzOlxuICAgKiAtIEl0cyBzdGVuY2lsIG9wcyBkZXBlbmQgb24gdGhlIGRlcHRoIG9mIHRoZSBkcmF3cyBiZWZvcmUgaXQgKGEgZGVwdGgtZmFpbCBvcCwgb3IgYSBwYXNzIG9wIHRoYXQgcnVucyBvbmx5IHdoZXJlXG4gICAqICAgdGhlIGRlcHRoIHRlc3QgcGFzc2VzKS5cbiAgICogLSBUaGUgY2hhbm5lbHMgaXQgZG9lcyBub3Qgd3JpdGUga2VlcCB0aGUgY29sb3Igb2YgYSBmYXJ0aGVyIGRyYXcgYmVmb3JlIGl0IG9ubHkgd2hlcmUgdGhhdCBkcmF3IHBhc3NlZCwgd2hpY2hcbiAgICogICB0aGUgcHJlcGFzcyBkZXB0aCBvZiBhIGRyYXcgYWZ0ZXIgaXQsIGJldHdlZW4gdGhlIHR3bywgd291bGQgcHJldmVudC5cbiAgICpcbiAgICogVGhlIHRyYW5zbHVjZW50IGFuZCBibGVuZGVkIGRyYXdzIGNvbWUgYWZ0ZXIgZXZlcnkgb3BhcXVlIG9uZSBhbnl3YXkuXG4gICAqL1xuICBwcml2YXRlIF9faGFzT3BhcXVlT3JkZXJEZXBlbmRlbnREcmF3KHByaW1pdGl2ZVVpZHM6IFByaW1pdGl2ZVVJRFtdLCByZW5kZXJQYXNzOiBSZW5kZXJQYXNzKTogYm9vbGVhbiB7XG4gICAgZm9yIChsZXQgaSA9IHJlbmRlclBhc3MuX2xhc3RPcGFxdWVJbmRleDsgaSA+PSAwOyBpLS0pIHtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZVVpZCA9IHByaW1pdGl2ZVVpZHNbaV07XG4gICAgICBpZiAocHJpbWl0aXZlVWlkID09PSAtMSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IFByaW1pdGl2ZS5nZXRQcmltaXRpdmUocHJpbWl0aXZlVWlkKTtcbiAgICAgIGlmIChwcmltaXRpdmUgPT0gbnVsbCkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IG1hdGVyaWFsID0gcmVuZGVyUGFzcy5nZXRBcHByb3ByaWF0ZU1hdGVyaWFsKHByaW1pdGl2ZSk7XG4gICAgICBpZiAobWF0ZXJpYWwuX3N0ZW5jaWxLZXlJZCAhPT0gMCB8fCAhX2lzQ29sb3JXcml0ZU1hc2tGdWxsKG1hdGVyaWFsLnJlbmRlclN0YXRlKSkge1xuICAgICAgICByZXR1cm4gdHJ1ZTtcbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlbmRlcnMgYSBzaW5nbGUgcHJpbWl0aXZlIHdpdGggdGhlIHNwZWNpZmllZCBtYXRlcmlhbCBhbmQgcmVuZGVyIHNldHRpbmdzLlxuICAgKiBIYW5kbGVzIHNoYWRlciBzZXR1cCwgdW5pZm9ybSBidWZmZXIgdXBkYXRlcywgYW5kIHRoZSBhY3R1YWwgZHJhdyBjYWxsLlxuICAgKlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlVWlkIC0gVW5pcXVlIGlkZW50aWZpZXIgb2YgdGhlIHByaW1pdGl2ZSB0byByZW5kZXJcbiAgICogQHBhcmFtIHJlbmRlclBhc3MgLSBSZW5kZXIgcGFzcyBjb250YWluaW5nIHJlbmRlcmluZyBjb25maWd1cmF0aW9uXG4gICAqIEBwYXJhbSB6V3JpdGUgLSBXaGV0aGVyIHRvIGVuYWJsZSBkZXB0aCBidWZmZXIgd3JpdGluZ1xuICAgKiBAcGFyYW0gZGlzcGxheUlkeCAtIFRoZSBpbmRleCBvZiB0aGUgZGlzcGxheSB0byByZW5kZXIgdG9cbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgcHJpbWl0aXZlIHdhcyBzdWNjZXNzZnVsbHkgcmVuZGVyZWRcbiAgICovXG4gIHJlbmRlcklubmVyKFxuICAgIHByaW1pdGl2ZVVpZDogUHJpbWl0aXZlVUlELFxuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsXG4gICAgeldyaXRlOiBib29sZWFuLFxuICAgIGRpc3BsYXlJZHg6IEluZGV4LFxuICAgIG9wdGlvbnM6IHsgZGVwdGhPbmx5PzogYm9vbGVhbjsgYWxsb3dFcXVhbERlcHRoPzogYm9vbGVhbiB9ID0ge31cbiAgKSB7XG4gICAgaWYgKHByaW1pdGl2ZVVpZCA9PT0gLTEpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgY29uc3QgcHJpbWl0aXZlID0gUHJpbWl0aXZlLmdldFByaW1pdGl2ZShwcmltaXRpdmVVaWQpO1xuICAgIGlmIChwcmltaXRpdmUgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBjb25zdCBtYXRlcmlhbDogTWF0ZXJpYWwgPSByZW5kZXJQYXNzLmdldEFwcHJvcHJpYXRlTWF0ZXJpYWwocHJpbWl0aXZlKTtcbiAgICB0aGlzLl9zZXR1cFNoYWRlclByb2dyYW0obWF0ZXJpYWwsIHByaW1pdGl2ZSk7XG4gICAgaWYgKGlzU2tpcERyYXdpbmcobWF0ZXJpYWwsIHByaW1pdGl2ZSkpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgY29uc3QgaXNEcmF3bkluRGVwdGhQcmVwYXNzID0gX2lzRHJhd25JbkRlcHRoUHJlcGFzcyhtYXRlcmlhbCk7XG4gICAgaWYgKG9wdGlvbnMuZGVwdGhPbmx5ICYmICFpc0RyYXduSW5EZXB0aFByZXBhc3MpIHtcbiAgICAgIC8vIFRoZSBwcmVwYXNzIGNhbm5vdCBkaXNjYXJkIChvciBhcHBseSBhIHBlci1zYW1wbGUgY292ZXJhZ2UpLCBzbyB0aG9zZSBwcmltaXRpdmVzIGtlZXAgdGhlaXIgbm9ybWFsIGRyYXdcbiAgICAgIC8vIGFuZCBkZXB0aCB3cml0ZS4gSW5jbHVkaW5nIHRoZW0gd291bGQgb2NjbHVkZSB0aGUgc3VyZmFjZXMgYmVoaW5kIHRoZSBkaXNjYXJkZWQgZnJhZ21lbnRzLiBOb3IgZG9lcyBpdFxuICAgICAgLy8gYXBwbHkgYSBtYXRlcmlhbCdzIGRlcHRoIGNvbXBhcmUgb3IgYSBkaXNhYmxlZCBkZXB0aCB3cml0ZTogdGhlIHByZXBhc3Mgd3JpdGVzIGRlcHRoIHdpdGggJ2xlc3MtZXF1YWwnLlxuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBpZiAob3B0aW9ucy5hbGxvd0VxdWFsRGVwdGggJiYgIWlzRHJhd25JbkRlcHRoUHJlcGFzcykge1xuICAgICAgLy8gTm8gcHJlcGFzcyBkZXB0aCBvZiB0aGlzIHByaW1pdGl2ZSB0byBwYXNzOiBpdCBrZWVwcyBpdHMgb3duIGNvbXBhcmUsIGFzIHdpdGhvdXQgdGhlIHByZXBhc3MuXG4gICAgICBvcHRpb25zID0gS0VFUF9ERVBUSF9DT01QQVJFO1xuICAgIH1cblxuICAgIGNvbnN0IHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUud2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGNvbnN0IHdlYnhyU3lzdGVtID0gdGhpcy5fX2VuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ7XG4gICAgY29uc3QgY2FtZXJhU0lEID0gdGhpcy5fX2dldEFwcHJvcHJpYXRlQ2FtZXJhQ29tcG9uZW50U0lEKFxuICAgICAgcmVuZGVyUGFzcyxcbiAgICAgIGRpc3BsYXlJZHggYXMgMCB8IDEsXG4gICAgICAod2VieHJTeXN0ZW0/LmlzV2ViWFJNb2RlID8/IGZhbHNlKSAmJiByZW5kZXJQYXNzLmlzVnJSZW5kZXJpbmdcbiAgICApO1xuXG4gICAgY29uc3QgcHJpbWl0aXZlSWR4SGFzTW9ycGggPSBQcmltaXRpdmUuZ2V0UHJpbWl0aXZlSWR4SGFzTW9ycGgocHJpbWl0aXZlLnByaW1pdGl2ZVVpZCkgPz8gMDtcbiAgICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuc2V0RHJhd1BhcmFtZXRlcnMoXG4gICAgICBtYXRlcmlhbC5tYXRlcmlhbFNJRCxcbiAgICAgIGNhbWVyYVNJRCxcbiAgICAgIHJlbmRlclBhc3MuX2dldEVmZmVjdGl2ZUVudmlyb25tZW50KCkuZW52aXJvbm1lbnRTSUQsXG4gICAgICBwcmltaXRpdmVJZHhIYXNNb3JwaCxcbiAgICAgIHByaW1pdGl2ZS50YXJnZXRzLmxlbmd0aFxuICAgICk7XG4gICAgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LmRyYXcoXG4gICAgICB0aGlzLl9fZW5naW5lLFxuICAgICAgcHJpbWl0aXZlLFxuICAgICAgbWF0ZXJpYWwsXG4gICAgICByZW5kZXJQYXNzLFxuICAgICAgY2FtZXJhU0lELFxuICAgICAgeldyaXRlLFxuICAgICAgZGlzcGxheUlkeCxcbiAgICAgIG9wdGlvbnNcbiAgICApO1xuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIERldGVybWluZXMgdGhlIGFwcHJvcHJpYXRlIGNhbWVyYSBjb21wb25lbnQgU0lEIGZvciB0aGUgY3VycmVudCByZW5kZXJpbmcgY29udGV4dC5cbiAgICogSGFuZGxlcyBib3RoIFZSIGFuZCBub24tVlIgcmVuZGVyaW5nIHNjZW5hcmlvcywgaW5jbHVkaW5nIG11bHRpLXZpZXcgc3RlcmVvIHJlbmRlcmluZy5cbiAgICpcbiAgICogQHBhcmFtIHJlbmRlclBhc3MgLSBUaGUgY3VycmVudCByZW5kZXIgcGFzc1xuICAgKiBAcGFyYW0gZGlzcGxheUlkeCAtIERpc3BsYXkgaW5kZXggZm9yIHN0ZXJlbyByZW5kZXJpbmcgKDAgZm9yIGxlZnQgZXllLCAxIGZvciByaWdodCBleWUpXG4gICAqIEBwYXJhbSBpc1ZSTWFpblBhc3MgLSBXaGV0aGVyIHRoaXMgaXMgYSBWUiBtYWluIHJlbmRlcmluZyBwYXNzXG4gICAqIEByZXR1cm5zIFRoZSBjb21wb25lbnQgU0lEIG9mIHRoZSBhcHByb3ByaWF0ZSBjYW1lcmEsIG9yIC0xIGlmIG5vIGNhbWVyYSBpcyBhdmFpbGFibGVcbiAgICovXG4gIHByaXZhdGUgX19nZXRBcHByb3ByaWF0ZUNhbWVyYUNvbXBvbmVudFNJRChyZW5kZXJQYXNzOiBSZW5kZXJQYXNzLCBkaXNwbGF5SWR4OiAwIHwgMSwgaXNWUk1haW5QYXNzOiBib29sZWFuKTogbnVtYmVyIHtcbiAgICBpZiAoaXNWUk1haW5QYXNzKSB7XG4gICAgICBjb25zdCB3ZWJ4clN5c3RlbSA9IHRoaXMuX19lbmdpbmUuX3dlYlhSU3lzdGVtSWZFbmFibGVkO1xuICAgICAgbGV0IGNhbWVyYUNvbXBvbmVudFNpZCA9IC0xO1xuICAgICAgaWYgKHdlYnhyU3lzdGVtPy5pc1dlYlhSTW9kZSkge1xuICAgICAgICBpZiAod2VieHJTeXN0ZW0uaXNNdWx0aVZpZXcoKSkge1xuICAgICAgICAgIGNhbWVyYUNvbXBvbmVudFNpZCA9IHdlYnhyU3lzdGVtLl9nZXRDYW1lcmFDb21wb25lbnRTSURBdCgwKTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBjYW1lcmFDb21wb25lbnRTaWQgPSB3ZWJ4clN5c3RlbS5fZ2V0Q2FtZXJhQ29tcG9uZW50U0lEQXQoZGlzcGxheUlkeCk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIHJldHVybiBjYW1lcmFDb21wb25lbnRTaWQ7XG4gICAgfVxuICAgIC8vIE5vbi1WUiBSZW5kZXJpbmdcbiAgICBsZXQgY2FtZXJhQ29tcG9uZW50ID0gcmVuZGVyUGFzcy5jYW1lcmFDb21wb25lbnQ7XG4gICAgaWYgKGNhbWVyYUNvbXBvbmVudCA9PSBudWxsKSB7XG4gICAgICAvLyBpZiB0aGUgcmVuZGVyUGFzcyBoYXMgbm8gY2FtZXJhQ29tcG9uZW50LCB0cnkgdG8gZ2V0IHRoZSBjdXJyZW50IGNhbWVyYUNvbXBvbmVudFxuICAgICAgY2FtZXJhQ29tcG9uZW50ID0gdGhpcy5fX2VuZ2luZS5jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudChcbiAgICAgICAgQ2FtZXJhQ29tcG9uZW50LFxuICAgICAgICBDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudCh0aGlzLl9fZW5naW5lKVxuICAgICAgKSBhcyBDYW1lcmFDb21wb25lbnQ7XG4gICAgfVxuICAgIGlmIChjYW1lcmFDb21wb25lbnQpIHtcbiAgICAgIHJldHVybiBjYW1lcmFDb21wb25lbnQuY29tcG9uZW50U0lEO1xuICAgIH1cbiAgICByZXR1cm4gLTE7XG4gIH1cblxuICAvKipcbiAgICogRGVzdHJveXMgYWxsIEdQVSByZXNvdXJjZXMgaGVsZCBieSB0aGlzIHN0cmF0ZWd5LlxuICAgKiBTaG91bGQgYmUgY2FsbGVkIHdoZW4gdGhlIGVuZ2luZSBpcyBiZWluZyBkZXN0cm95ZWQuXG4gICAqL1xuICBkZXN0cm95KCk6IHZvaWQge1xuICAgIHRoaXMuX19zdG9yYWdlLmRlc3Ryb3koKTtcbiAgICB0aGlzLl9fZW5naW5lLndlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5fZGVzdHJveUdwdUN1bGxpbmcoKTtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUFBLFNBQVMsMEJBQTBCO0FBQ25DLFNBQVMsMkJBQTJCO0FBQ3BDLFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMsdUNBQXVDO0FBQ2hELFNBQVMsc0JBQXNCO0FBQy9CLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsMkJBQTJCO0FBQ3BDLFNBQVMsMEJBQTBCO0FBQ25DLFNBQVMsaUJBQWlCO0FBSzFCLFNBQVMsa0JBQXVDO0FBQ2hELFNBQVMsaUJBQWlCO0FBRTFCO0FBQUEsRUFDRTtBQUFBLEVBQ0E7QUFBQSxPQUVLO0FBQ1AsU0FBUyxjQUFjO0FBRXZCLFNBQVMscUJBQXFCO0FBSTlCLFNBQVMsK0JBQStCLHVDQUF1QztBQUMvRSxTQUFTLGtDQUFrQztBQUMzQztBQUFBLEVBQ0U7QUFBQSxFQUNBO0FBQUEsT0FDSztBQUNQLFNBQVMsNkJBQTZCO0FBZ0MvQixTQUFTLDBCQUEwQixhQUEyQztBQUNuRixTQUFPLHdCQUF3QixXQUFXLEtBQUssc0JBQXNCLFdBQVc7QUFDbEY7QUFRTyxTQUFTLHVCQUF1QixVQUE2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QUEsRUFNQSxVQUFnQjtBQUNkLFNBQUtDLEdBQVUsUUFBUTtBQUN2QixTQUFLRCxFQUFTLHlCQUF5QixtQkFBbUI7QUFBQSxFQUM1RDtBQUNGOyIsCiAgIm5hbWVzIjogWyJfX2xhc3RNYXRlcmlhbHNVcGRhdGVDb3VudCIsICJfX2xhc3RMaWdodENsdXN0ZXJEYXRhVmVyc2lvbiIsICJfX2xhc3RMaWdodENvbXBvbmVudHNVcGRhdGVDb3VudCIsICJfX2xhc3RHcHVJbnN0YW5jZURhdGFWZXJzaW9uIiwgIl9fbGFzdFRyYW5zZm9ybUNvbXBvbmVudHNVcGRhdGVDb3VudCIsICJfX2xhc3RTY2VuZUdyYXBoQ29tcG9uZW50c1VwZGF0ZUNvdW50IiwgIl9fbGFzdENhbWVyYUNvbXBvbmVudHNVcGRhdGVDb3VudCIsICJfX2xhc3RDYW1lcmFDb250cm9sbGVyQ29tcG9uZW50c1VwZGF0ZUNvdW50IiwgIl9fbGFzdEJsZW5kU2hhcGVDb21wb25lbnRzVXBkYXRlQ291bnRGb3JXZWlnaHRzIiwgIl9fbGFzdE1vcnBoTWF4SW5kZXgiLCAiX19jb3VudE9mQmxlbmRTaGFwZUNvbXBvbmVudHMiLCAiX19yZXBvcnRlZFNhbXBsZXJMaW1pdE1hdGVyaWFscyIsICJfX2lzU2FtcGxlckxpbWl0U2tpcEluUGFzcyIsICJfX2VuZ2luZSIsICJfX3N0b3JhZ2UiLCAiX19zZXR1cFNoYWRlclByb2dyYW1Gb3JNZXNoQ29tcG9uZW50IiwgIl9faXNPdmVyU2FtcGxlckxpbWl0IiwgIl9fcmVuZGVyV2l0aG91dEJ1ZmZlcnMiLCAiX19pc0RlcHRoUHJlcGFzc0F2YWlsYWJsZSIsICJfX2dldEFwcHJvcHJpYXRlQ2FtZXJhQ29tcG9uZW50U0lEIiwgIl9faGFzT3BhcXVlT3JkZXJEZXBlbmRlbnREcmF3Il0KfQo=
