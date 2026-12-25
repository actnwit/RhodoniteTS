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
    this.qG = -1;
    this.rG = -1;
    this.Mc = -1;
    this.sG = -1;
    this.Lc = -1;
    this.tG = -1;
    this.TB = -1;
    this.Nc = -1;
    this.wD = -1;
    this.xD = -1;
    this.AD = -1;
    /** The materials (type and sampler assignment) whose sampler count over the device limit was reported. */
    this.UL = /* @__PURE__ */ new Set();
    /**
     * Whether a material of the pass being recorded was skipped for its sampler count. Binding fewer distinct samplers
     * makes it drawable again, so such a pass stays armed even when it drew nothing.
     */
    this.TL = false;
    this.c = engine;
    this.SL = new WebGpuStrategyStorage(engine);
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
    this.SL.initMorphUniformBuffers();
  }
  /**
   * Sets up shader programs for all primitives in the given mesh component.
   * Iterates through all primitives and ensures their materials have proper shader programs.
   *
   * @param meshComponent - The mesh component containing primitives to setup
   */
  _L(meshComponent) {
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
    if (this.WL(material)) {
      this.TL = true;
      return false;
    }
    return true;
  }
  /**
   * Returns whether the material binds more distinct samplers than a shader stage can read, and logs an error, once
   * per material type and sampler assignment, when it does. Its bind group layout would be invalid, which invalidates
   * the command buffer that draws it.
   */
  WL(material) {
    var _a, _b;
    const assignment = material._getSamplerAssignment();
    const max = this.c.webGpuResourceRepository.getMaxSamplersPerShaderStage();
    if (assignment.count <= max) {
      return false;
    }
    const typeName = (_b = (_a = material._materialType) == null ? void 0 : _a.name) != null ? _b : material.materialTypeName;
    const key = `${material.materialTypeName}|${assignment.key}`;
    if (!this.UL.has(key)) {
      this.UL.add(key);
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
    if (AnimationComponent.getIsAnimating(this.c) || TransformComponent.getUpdateCount(this.c) !== this.Lc || SceneGraphComponent.getUpdateCount(this.c) !== this.tG || CameraComponent.getCurrentCameraUpdateCount(this.c) !== this.TB || _getCameraControllerUpdateCount(this.c) !== this.Nc || this.c.materialRepository.stateVersion !== this.qG || this.c.lightClusterSystem.dataVersion !== this.rG || LightComponent.getUpdateCount(this.c) !== this.Mc || this.c._gpuInstanceDataVersion !== this.sG) {
      const isStorageBufferRecreated = this.SL.createAndUpdateStorageBuffer();
      this.c.webGpuResourceRepository._markGpuCullingInputsDirty();
      const lightClusterDataVersion = this.c.lightClusterSystem.dataVersion;
      this.SL.updateLightClusters(lightClusterDataVersion, isStorageBufferRecreated);
      this.Lc = TransformComponent.getUpdateCount(this.c);
      this.tG = SceneGraphComponent.getUpdateCount(this.c);
      this.TB = CameraComponent.getCurrentCameraUpdateCount(this.c);
      this.Nc = _getCameraControllerUpdateCount(this.c);
      this.qG = this.c.materialRepository.stateVersion;
      this.rG = this.c.lightClusterSystem.dataVersion;
      this.Mc = LightComponent.getUpdateCount(this.c);
      this.sG = this.c._gpuInstanceDataVersion;
    }
    const morphMaxIndex = Primitive.getPrimitiveCountHasMorph();
    if (morphMaxIndex !== this.xD) {
      this.SL.createOrUpdateStorageBlendShapeBuffer();
      this.xD = morphMaxIndex;
      this.c.webGpuResourceRepository._markGpuCullingInputsDirty();
    }
    if (BlendShapeComponent.updateCount !== this.wD || BlendShapeComponent.getCountOfBlendShapeComponents(this.c) !== this.AD) {
      this.SL.updateMorphWeightsUniformBuffer();
      this.c.webGpuResourceRepository._markGpuCullingInputsDirty();
      this.wD = BlendShapeComponent.updateCount;
      this.AD = BlendShapeComponent.getCountOfBlendShapeComponents(this.c);
      this.c.materialRepository._makeShaderInvalidateToMorphMaterials();
    } else {
      this.SL.settlePreviousMorphWeights();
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
   * @param part - The part of the render pass to render. When omitted, the whole pass is rendered
   * @returns True if any primitives were successfully rendered
   */
  common_$render(primitiveUids, renderPass, _renderPassTickCount, displayIdx, part) {
    if (renderPass.isBufferLessRenderingMode()) {
      this.XL(renderPass, displayIdx);
      return true;
    }
    this.TL = false;
    let renderedSomething = false;
    const isZWrite = renderPass.isDepthTest && renderPass.depthWriteMask;
    const isOpaquePartRendered = part !== "blend";
    const isBlendPartRendered = part !== "opaque";
    const useDepthPrepass = isOpaquePartRendered && this.YL(primitiveUids, renderPass);
    if (useDepthPrepass) {
      for (let i = renderPass._lastOpaqueIndex; i >= 0; i--) {
        this.renderInner(primitiveUids[i], renderPass, true, displayIdx, { depthOnly: true });
      }
    }
    if (isOpaquePartRendered && renderPass._toRenderOpaquePrimitives) {
      for (let i = renderPass._lastOpaqueIndex; i >= 0; i--) {
        const primitiveUid = primitiveUids[i];
        const rendered = this.renderInner(primitiveUid, renderPass, isZWrite, displayIdx, {
          allowEqualDepth: useDepthPrepass
        });
        renderedSomething || (renderedSomething = rendered);
      }
    }
    if (isOpaquePartRendered && renderPass._toRenderTranslucentPrimitives) {
      for (let i = renderPass._lastOpaqueIndex + 1; i <= renderPass._lastTranslucentIndex; i++) {
        const primitiveUid = primitiveUids[i];
        const rendered = this.renderInner(primitiveUid, renderPass, isZWrite, displayIdx);
        renderedSomething || (renderedSomething = rendered);
      }
    }
    if (isBlendPartRendered && renderPass._toRenderBlendWithZWritePrimitives) {
      for (let i = renderPass._lastTranslucentIndex + 1; i <= renderPass._lastBlendWithZWriteIndex; i++) {
        const primitiveUid = primitiveUids[i];
        const rendered = this.renderInner(primitiveUid, renderPass, isZWrite, displayIdx);
        renderedSomething || (renderedSomething = rendered);
      }
    }
    if (isBlendPartRendered && renderPass._toRenderBlendWithoutZWritePrimitives) {
      for (let i = renderPass._lastBlendWithZWriteIndex + 1; i <= renderPass._lastBlendWithoutZWriteIndex; i++) {
        const primitiveUid = primitiveUids[i];
        const rendered = this.renderInner(primitiveUid, renderPass, false, displayIdx);
        renderedSomething || (renderedSomething = rendered);
      }
    }
    return renderedSomething || this.TL;
  }
  /**
   * Renders primitives without using vertex/index buffers.
   * This is used for special rendering modes like full-screen effects or procedural geometry.
   *
   * @param renderPass - The render pass containing the material and rendering configuration
   * @param displayIdx - The index of the display to render to (the eye in stereo VR)
   * @returns False when the material cannot be drawn (see `isSkipDrawing`) and no draw was recorded
   */
  XL(renderPass, displayIdx) {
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
    const cameraSID = this.VL(renderPass, displayIdx, isVRMainPass);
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
  YL(primitiveUids, renderPass) {
    const framebuffer = renderPass.getFramebuffer();
    return this.c.config.isDepthPrepassEnabled && renderPass.material == null && renderPass.isDepthTest && renderPass.depthWriteMask && (framebuffer == null || framebuffer.depthAttachment != null) && renderPass._toRenderOpaquePrimitives && renderPass._lastOpaqueIndex >= 0 && !this.ZL(primitiveUids, renderPass);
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
  ZL(primitiveUids, renderPass) {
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
    const cameraSID = this.VL(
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
  VL(renderPass, displayIdx, isVRMainPass) {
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
    this.SL.destroy();
    this.c.webGpuResourceRepository._destroyGpuCulling();
  }
};
export {
  WebGpuStrategyBasic,
  _isDepthPrepassCompatible,
  _isDrawnInDepthPrepass
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdwdS9zdHJhdGVneS9XZWJHcHVTdHJhdGVneUJhc2ljLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgeyBBbmltYXRpb25Db21wb25lbnQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvQW5pbWF0aW9uL0FuaW1hdGlvbkNvbXBvbmVudCc7XG5pbXBvcnQgeyBCbGVuZFNoYXBlQ29tcG9uZW50IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL0JsZW5kU2hhcGUvQmxlbmRTaGFwZUNvbXBvbmVudCc7XG5pbXBvcnQgeyBDYW1lcmFDb21wb25lbnQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvQ2FtZXJhL0NhbWVyYUNvbXBvbmVudCc7XG5pbXBvcnQgeyBfZ2V0Q2FtZXJhQ29udHJvbGxlclVwZGF0ZUNvdW50IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL0NhbWVyYUNvbnRyb2xsZXIvQ2FtZXJhQ29udHJvbGxlclVwZGF0ZUNvdW50JztcbmltcG9ydCB7IExpZ2h0Q29tcG9uZW50IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL0xpZ2h0L0xpZ2h0Q29tcG9uZW50JztcbmltcG9ydCB7IE1lc2hDb21wb25lbnQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvTWVzaC9NZXNoQ29tcG9uZW50JztcbmltcG9ydCB7IFNjZW5lR3JhcGhDb21wb25lbnQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvU2NlbmVHcmFwaC9TY2VuZUdyYXBoQ29tcG9uZW50JztcbmltcG9ydCB7IFRyYW5zZm9ybUNvbXBvbmVudCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9UcmFuc2Zvcm0vVHJhbnNmb3JtQ29tcG9uZW50JztcbmltcG9ydCB7IEFscGhhTW9kZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvQWxwaGFNb2RlJztcbmltcG9ydCB0eXBlIHtcbiAgZ2V0U2hhZGVyUHJvcGVydHlGdW5jT2ZHbG9iYWxEYXRhUmVwb3NpdG9yeSxcbiAgZ2V0U2hhZGVyUHJvcGVydHlGdW5jT2ZNYXRlcmlhbCxcbn0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9TaGFkZXJTZW1hbnRpY3MnO1xuaW1wb3J0IHsgU2hhZGVyVHlwZSwgdHlwZSBTaGFkZXJUeXBlRW51bSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvU2hhZGVyVHlwZSc7XG5pbXBvcnQgeyBQcmltaXRpdmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgdHlwZSB7IE1hdGVyaWFsIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9tYXRlcmlhbHMvY29yZS9NYXRlcmlhbCc7XG5pbXBvcnQge1xuICBfaXNDb2xvcldyaXRlTWFza0Z1bGwsXG4gIF9pc0RyYXdPcmRlckluZGVwZW5kZW50LFxuICB0eXBlIE1hdGVyaWFsUmVuZGVyU3RhdGUsXG59IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWxSZW5kZXJTdGF0ZSc7XG5pbXBvcnQgeyBMb2dnZXIgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL21pc2MvTG9nZ2VyJztcbmltcG9ydCB0eXBlIHsgQ0dBUElTdHJhdGVneSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvQ0dBUElTdHJhdGVneSc7XG5pbXBvcnQgeyBpc1NraXBEcmF3aW5nIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9yZW5kZXJlci9SZW5kZXJpbmdDb21tb25NZXRob2RzJztcbmltcG9ydCB0eXBlIHsgUmVuZGVyUGFzcyB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvUmVuZGVyUGFzcyc7XG5pbXBvcnQgdHlwZSB7IFJlbmRlclBhc3NQYXJ0IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9yZW5kZXJlci9SZW5kZXJQYXNzUGFydCc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgdHlwZSB7IENvdW50LCBJbmRleCwgUHJpbWl0aXZlVUlEIH0gZnJvbSAnLi4vLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHsgZ2V0V2dzbEdsb2JhbFByb3BlcnR5QWNjZXNzb3IsIGdldFdnc2xNYXRlcmlhbFByb3BlcnR5QWNjZXNzb3IgfSBmcm9tICcuLi9idWZmZXJzL1NoYWRlclByb3BlcnR5QWNjZXNzb3JXR1NMJztcbmltcG9ydCB7IF9jcmVhdGVXZWJHcHVTaGFkZXJQcm9ncmFtIH0gZnJvbSAnLi4vcGlwZWxpbmVzL1dlYkdwdVNoYWRlclByb2dyYW1CdWlsZGVyJztcbmltcG9ydCB7XG4gIGdldE1vcnBoZWRQb3NpdGlvbkdldHRlcixcbiAgZ2V0VmVydGV4U2hhZGVyTWV0aG9kRGVmaW5pdGlvbnNfc3RvcmFnZUJ1ZmZlcixcbn0gZnJvbSAnLi4vcGlwZWxpbmVzL1dlYkdwdVZlcnRleFNoYWRlckRlZmluaXRpb25zJztcbmltcG9ydCB7IFdlYkdwdVN0cmF0ZWd5U3RvcmFnZSB9IGZyb20gJy4vV2ViR3B1U3RyYXRlZ3lTdG9yYWdlJztcblxuLyoqXG4gKiBCYXNpYyBXZWJHUFUgcmVuZGVyaW5nIHN0cmF0ZWd5IGltcGxlbWVudGF0aW9uIHRoYXQgaGFuZGxlcyBtZXNoIHJlbmRlcmluZyxcbiAqIHN0b3JhZ2UgYnVmZmVyIG1hbmFnZW1lbnQsIGFuZCBzaGFkZXIgcHJvZ3JhbSBzZXR1cCBmb3IgV2ViR1BVLWJhc2VkIHJlbmRlcmluZyBwaXBlbGluZS5cbiAqXG4gKiBUaGlzIGNsYXNzIHByb3ZpZGVzIGEgY29tcGxldGUgcmVuZGVyaW5nIHNvbHV0aW9uIHVzaW5nIFdlYkdQVSBBUEksIGluY2x1ZGluZzpcbiAqIC0gU3RvcmFnZSBidWZmZXIgbWFuYWdlbWVudCBmb3IgZWZmaWNpZW50IEdQVSBkYXRhIHRyYW5zZmVyXG4gKiAtIFNoYWRlciBwcm9ncmFtIGNvbXBpbGF0aW9uIGFuZCBzZXR1cFxuICogLSBNb3JwaCB0YXJnZXQgYW5kIGJsZW5kIHNoYXBlIGhhbmRsaW5nXG4gKiAtIENhbWVyYSBhbmQgdHJhbnNmb3JtIG1hdHJpeCB1cGRhdGVzXG4gKiAtIFJlbmRlciBwYXNzIGV4ZWN1dGlvbiB3aXRoIHByb3BlciBwcmltaXRpdmUgc29ydGluZ1xuICpcbiAqIEBleGFtcGxlXG4gKiBgYGB0eXBlc2NyaXB0XG4gKiBjb25zdCBzdHJhdGVneSA9IFdlYkdwdVN0cmF0ZWd5QmFzaWMuZ2V0SW5zdGFuY2UoKTtcbiAqIHN0cmF0ZWd5LnByZXJlbmRlcigpO1xuICogc3RyYXRlZ3kuY29tbW9uXyRyZW5kZXIocHJpbWl0aXZlVWlkcywgcmVuZGVyUGFzcywgdGlja0NvdW50KTtcbiAqIGBgYFxuICovXG4vKipcbiAqIFdoZXRoZXIgYSBtYXRlcmlhbCdzIHN0YXRlIGlzIG9uZSB0aGUgZGVwdGggcHJlcGFzcyBkcmF3czogaXQgd3JpdGVzIGRlcHRoLCBjb21wYXJlcyB3aXRoIGAnbGVzcydgIG9yXG4gKiBgJ2xlc3MtZXF1YWwnYCwgdXNlcyBubyBzdGVuY2lsICh0aGUgcHJlcGFzcyB3b3VsZCB3cml0ZSBkZXB0aCB3aGVyZSB0aGUgc3RlbmNpbCB0ZXN0IGZhaWxzKSwgYW5kIHdyaXRlcyBldmVyeSBjb2xvclxuICogY2hhbm5lbC4gQSByZW5kZXIgcGFzcyB3aXRoIGFuIG9wYXF1ZSBkcmF3IHRoYXQgdXNlcyB0aGUgc3RlbmNpbCBvciBkb2VzIG5vdCB3cml0ZSBldmVyeSBjaGFubmVsIHJ1bnMgbm8gcHJlcGFzcyBhdFxuICogYWxsIChgX19oYXNPcGFxdWVPcmRlckRlcGVuZGVudERyYXdgKS5cbiAqXG4gKiBUaGUgb3RoZXIgb3BhcXVlIGRyYXdzIChvdGhlciBkZXB0aCBjb21wYXJlcywgbm8gZGVwdGggd3JpdGVzLCBkaXNjYXJkcykga2VlcCB0aGVpciBvd24gZGVwdGggc3RhdGUgaW4gdGhlIGNvbG9yXG4gKiBwYXNzIGFuZCBzZWUgdGhlIHByZXBhc3MgZGVwdGggb2YgdGhlIGRyYXdzIGFmdGVyIHRoZW0gdG9vLCBzbyB0aGV5IG1heSBwYXNzIG9yIGZhaWwgZGlmZmVyZW50bHkgdGhhbiB3aXRob3V0IHRoZVxuICogcHJlcGFzcy4gQXMgZXZlcnkgb3BhcXVlIGRyYXcgb2YgdGhlIHBhc3Mgd3JpdGVzIGV2ZXJ5IGNoYW5uZWwsIHRoYXQgY2hhbmdlcyBubyBjb2xvcjogd2hlcmV2ZXIgdGhlIHByZXBhc3MgZGVwdGggb2ZcbiAqIGEgbGF0ZXIgZHJhdyBkZWNpZGVzLCB0aGF0IGRyYXcgaXMgbmVhcmVyIGFuZCB3cml0ZXMgZXZlcnkgY2hhbm5lbCBvdmVyIHRoZW0gbGF0ZXIgKHRoZSBvcGFxdWUgcXVldWUgZG9lcyBub3QgYmxlbmQpLlxuICogQGludGVybmFsIEV4cG9ydGVkIGZvciB0aGUgdGVzdHNcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIF9pc0RlcHRoUHJlcGFzc0NvbXBhdGlibGUocmVuZGVyU3RhdGU6IE1hdGVyaWFsUmVuZGVyU3RhdGUpOiBib29sZWFuIHtcbiAgcmV0dXJuIF9pc0RyYXdPcmRlckluZGVwZW5kZW50KHJlbmRlclN0YXRlKSAmJiBfaXNDb2xvcldyaXRlTWFza0Z1bGwocmVuZGVyU3RhdGUpO1xufVxuXG4vKipcbiAqIFdoZXRoZXIgYSBtYXRlcmlhbCBpcyBkcmF3biBpbiB0aGUgZGVwdGggcHJlcGFzcy4gTWFza2VkLCBhbHBoYS10by1jb3ZlcmFnZSBhbmQgd2lyZWZyYW1lIG1hdGVyaWFscyBkaXNjYXJkXG4gKiBmcmFnbWVudHMgKG9yIGFwcGx5IGEgcGVyLXNhbXBsZSBjb3ZlcmFnZSksIHdoaWNoIHRoZSBwcmVwYXNzIGNhbm5vdCwgYW5kIG1hdGVyaWFscyB3aG9zZSBkZXB0aCBzdGF0ZSBpcyBub3QgdGhlXG4gKiBwcmVwYXNzJ3Mga2VlcCB0aGVpciBvd24uIE9ubHkgdGhlc2UgbWF0ZXJpYWxzIGNvbXBhcmUgd2l0aCBgJ2xlc3MtZXF1YWwnYCBpbiB0aGUgY29sb3IgcGFzcyBhZnRlciB0aGUgcHJlcGFzcy5cbiAqIEBpbnRlcm5hbCBFeHBvcnRlZCBmb3IgdGhlIHRlc3RzXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBfaXNEcmF3bkluRGVwdGhQcmVwYXNzKG1hdGVyaWFsOiBNYXRlcmlhbCk6IGJvb2xlYW4ge1xuICByZXR1cm4gKFxuICAgIG1hdGVyaWFsLmFscGhhTW9kZSAhPT0gQWxwaGFNb2RlLk1hc2sgJiZcbiAgICAhbWF0ZXJpYWwucmVuZGVyU3RhdGUuYWxwaGFUb0NvdmVyYWdlICYmXG4gICAgIW1hdGVyaWFsLmlzU2hhZGVyRGVmaW5lKCdSTl9VU0VfV0lSRUZSQU1FJykgJiZcbiAgICBfaXNEZXB0aFByZXBhc3NDb21wYXRpYmxlKG1hdGVyaWFsLnJlbmRlclN0YXRlKVxuICApO1xufVxuXG4vKiogVGhlIGRyYXcgb3B0aW9ucyBvZiBhIGNvbG9yIHBhc3MgZHJhdyB0aGF0IGtlZXBzIHRoZSBtYXRlcmlhbCdzIGRlcHRoIGNvbXBhcmUuICovXG5jb25zdCBLRUVQX0RFUFRIX0NPTVBBUkU6IHsgZGVwdGhPbmx5PzogYm9vbGVhbjsgYWxsb3dFcXVhbERlcHRoPzogYm9vbGVhbiB9ID0ge307XG5cbmV4cG9ydCBjbGFzcyBXZWJHcHVTdHJhdGVneUJhc2ljIGltcGxlbWVudHMgQ0dBUElTdHJhdGVneSB7XG4gIHByaXZhdGUgX19lbmdpbmU6IEVuZ2luZTtcblxuICBwcml2YXRlIF9fbGFzdE1hdGVyaWFsc1VwZGF0ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19sYXN0TGlnaHRDbHVzdGVyRGF0YVZlcnNpb24gPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RMaWdodENvbXBvbmVudHNVcGRhdGVDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fbGFzdEdwdUluc3RhbmNlRGF0YVZlcnNpb24gPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RTY2VuZUdyYXBoQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19sYXN0Q2FtZXJhQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gIHByaXZhdGUgX19sYXN0Q2FtZXJhQ29udHJvbGxlckNvbXBvbmVudHNVcGRhdGVDb3VudCA9IC0xO1xuXG4gIHByaXZhdGUgX19sYXN0QmxlbmRTaGFwZUNvbXBvbmVudHNVcGRhdGVDb3VudEZvcldlaWdodHMgPSAtMTtcbiAgcHJpdmF0ZSBfX2xhc3RNb3JwaE1heEluZGV4ID0gLTE7XG4gIHByaXZhdGUgX19jb3VudE9mQmxlbmRTaGFwZUNvbXBvbmVudHMgPSAtMTtcblxuICBwcml2YXRlIF9fc3RvcmFnZTogV2ViR3B1U3RyYXRlZ3lTdG9yYWdlO1xuICAvKiogVGhlIG1hdGVyaWFscyAodHlwZSBhbmQgc2FtcGxlciBhc3NpZ25tZW50KSB3aG9zZSBzYW1wbGVyIGNvdW50IG92ZXIgdGhlIGRldmljZSBsaW1pdCB3YXMgcmVwb3J0ZWQuICovXG4gIHByaXZhdGUgX19yZXBvcnRlZFNhbXBsZXJMaW1pdE1hdGVyaWFscyA9IG5ldyBTZXQ8c3RyaW5nPigpO1xuICAvKipcbiAgICogV2hldGhlciBhIG1hdGVyaWFsIG9mIHRoZSBwYXNzIGJlaW5nIHJlY29yZGVkIHdhcyBza2lwcGVkIGZvciBpdHMgc2FtcGxlciBjb3VudC4gQmluZGluZyBmZXdlciBkaXN0aW5jdCBzYW1wbGVyc1xuICAgKiBtYWtlcyBpdCBkcmF3YWJsZSBhZ2Fpbiwgc28gc3VjaCBhIHBhc3Mgc3RheXMgYXJtZWQgZXZlbiB3aGVuIGl0IGRyZXcgbm90aGluZy5cbiAgICovXG4gIHByaXZhdGUgX19pc1NhbXBsZXJMaW1pdFNraXBJblBhc3MgPSBmYWxzZTtcblxuICBwcml2YXRlIGNvbnN0cnVjdG9yKGVuZ2luZTogRW5naW5lKSB7XG4gICAgdGhpcy5fX2VuZ2luZSA9IGVuZ2luZTtcbiAgICB0aGlzLl9fc3RvcmFnZSA9IG5ldyBXZWJHcHVTdHJhdGVneVN0b3JhZ2UoZW5naW5lKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBzaW5nbGV0b24gaW5zdGFuY2Ugb2YgV2ViR3B1U3RyYXRlZ3lCYXNpYy5cbiAgICogQ3JlYXRlcyBhIG5ldyBpbnN0YW5jZSBpZiBub25lIGV4aXN0cy5cbiAgICpcbiAgICogQHJldHVybnMgVGhlIHNpbmdsZXRvbiBpbnN0YW5jZSBvZiBXZWJHcHVTdHJhdGVneUJhc2ljXG4gICAqL1xuICBzdGF0aWMgaW5pdChlbmdpbmU6IEVuZ2luZSkge1xuICAgIHJldHVybiBuZXcgV2ViR3B1U3RyYXRlZ3lCYXNpYyhlbmdpbmUpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlcyB2ZXJ0ZXggc2hhZGVyIG1ldGhvZCBkZWZpbml0aW9ucyBmb3Igc3RvcmFnZSBidWZmZXIgYWNjZXNzLlxuICAgKiBUaGVzZSBtZXRob2RzIHByb3ZpZGUgc3RhbmRhcmRpemVkIGFjY2VzcyB0byB0cmFuc2Zvcm0gbWF0cmljZXMsIHZpc2liaWxpdHkgZmxhZ3MsXG4gICAqIGFuZCBtb3JwaGluZyBmdW5jdGlvbmFsaXR5IGluIHZlcnRleCBzaGFkZXJzLlxuICAgKlxuICAgKiBAcmV0dXJucyBXR1NMIHNoYWRlciBjb2RlIGNvbnRhaW5pbmcgaGVscGVyIGZ1bmN0aW9ucyBmb3Igc3RvcmFnZSBidWZmZXIgYWNjZXNzXG4gICAqL1xuICBzdGF0aWMgZ2V0VmVydGV4U2hhZGVyTWV0aG9kRGVmaW5pdGlvbnNfc3RvcmFnZUJ1ZmZlcihlbmdpbmU6IEVuZ2luZSwgc2hhZGVyVHlwZTogU2hhZGVyVHlwZUVudW0pIHtcbiAgICByZXR1cm4gZ2V0VmVydGV4U2hhZGVyTWV0aG9kRGVmaW5pdGlvbnNfc3RvcmFnZUJ1ZmZlcihlbmdpbmUsIHNoYWRlclR5cGUpO1xuICB9XG5cbiAgLyoqXG4gICAqIExvYWRzIGFuZCBwcmVwYXJlcyBhIG1lc2ggY29tcG9uZW50IGZvciByZW5kZXJpbmcuXG4gICAqIFNldHMgdXAgdmVydGV4IGJ1ZmZlciBvYmplY3RzIChWQk8pIGFuZCB2ZXJ0ZXggYXJyYXkgb2JqZWN0cyAoVkFPKSBpZiBub3QgYWxyZWFkeSBkb25lLlxuICAgKlxuICAgKiBAcGFyYW0gbWVzaENvbXBvbmVudCAtIFRoZSBtZXNoIGNvbXBvbmVudCB0byBsb2FkXG4gICAqIEByZXR1cm5zIFRydWUgaWYgdGhlIG1lc2ggd2FzIHN1Y2Nlc3NmdWxseSBsb2FkZWQsIGZhbHNlIGlmIHRoZSBtZXNoIGlzIG51bGxcbiAgICovXG4gICRsb2FkKG1lc2hDb21wb25lbnQ6IE1lc2hDb21wb25lbnQpOiBib29sZWFuIHtcbiAgICBjb25zdCBtZXNoID0gbWVzaENvbXBvbmVudC5tZXNoO1xuICAgIGlmIChtZXNoID09IG51bGwpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG5cbiAgICAvLyBzZXR1cCBWQk8gYW5kIFZBT1xuICAgIGlmICghbWVzaC5pc1NldFVwRG9uZSgpKSB7XG4gICAgICBtZXNoLl91cGRhdGVWQk9BbmRWQU8oKTtcbiAgICB9XG5cbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBQZXJmb3JtcyBjb21tb24gbG9hZGluZyBvcGVyYXRpb25zIHJlcXVpcmVkIGZvciB0aGUgV2ViR1BVIHN0cmF0ZWd5LlxuICAgKiBJbml0aWFsaXplcyBtb3JwaCB0YXJnZXQgYXJyYXlzIGFuZCB1cGRhdGVzIGJsZW5kIHNoYXBlIHN0b3JhZ2UgYnVmZmVycyB3aGVuIG5lZWRlZC5cbiAgICovXG4gIGNvbW1vbl8kbG9hZCgpOiB2b2lkIHtcbiAgICB0aGlzLl9fc3RvcmFnZS5pbml0TW9ycGhVbmlmb3JtQnVmZmVycygpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdXAgc2hhZGVyIHByb2dyYW1zIGZvciBhbGwgcHJpbWl0aXZlcyBpbiB0aGUgZ2l2ZW4gbWVzaCBjb21wb25lbnQuXG4gICAqIEl0ZXJhdGVzIHRocm91Z2ggYWxsIHByaW1pdGl2ZXMgYW5kIGVuc3VyZXMgdGhlaXIgbWF0ZXJpYWxzIGhhdmUgcHJvcGVyIHNoYWRlciBwcm9ncmFtcy5cbiAgICpcbiAgICogQHBhcmFtIG1lc2hDb21wb25lbnQgLSBUaGUgbWVzaCBjb21wb25lbnQgY29udGFpbmluZyBwcmltaXRpdmVzIHRvIHNldHVwXG4gICAqL1xuICBwcml2YXRlIF9fc2V0dXBTaGFkZXJQcm9ncmFtRm9yTWVzaENvbXBvbmVudChtZXNoQ29tcG9uZW50OiBNZXNoQ29tcG9uZW50KSB7XG4gICAgaWYgKG1lc2hDb21wb25lbnQubWVzaCA9PSBudWxsKSB7XG4gICAgICBNZXNoQ29tcG9uZW50LmFsZXJ0Tm9NZXNoU2V0KG1lc2hDb21wb25lbnQpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IHByaW1pdGl2ZU51bSA9IG1lc2hDb21wb25lbnQubWVzaC5nZXRQcmltaXRpdmVOdW1iZXIoKTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHByaW1pdGl2ZU51bTsgaSsrKSB7XG4gICAgICBjb25zdCBwcmltaXRpdmUgPSBtZXNoQ29tcG9uZW50Lm1lc2guZ2V0UHJpbWl0aXZlQXQoaSk7XG4gICAgICBjb25zdCBtYXRlcmlhbCA9IHByaW1pdGl2ZS5tYXRlcmlhbDtcbiAgICAgIHRoaXMuX3NldHVwU2hhZGVyUHJvZ3JhbShtYXRlcmlhbCwgcHJpbWl0aXZlKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB1cCBhIHNoYWRlciBwcm9ncmFtIGZvciBhIHNwZWNpZmljIG1hdGVyaWFsIGFuZCBwcmltaXRpdmUgY29tYmluYXRpb24uXG4gICAqIEhhbmRsZXMgc2hhZGVyIGNvbXBpbGF0aW9uIGVycm9ycyBieSBmYWxsaW5nIGJhY2sgdG8gYmFja3VwIG1hdGVyaWFscyB3aGVuIG5lY2Vzc2FyeS5cbiAgICpcbiAgICogQHBhcmFtIG1hdGVyaWFsIC0gVGhlIG1hdGVyaWFsIHRvIHNldHVwIHRoZSBzaGFkZXIgZm9yXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIHRoYXQgd2lsbCB1c2UgdGhpcyBtYXRlcmlhbFxuICAgKi9cbiAgcHJpdmF0ZSBfc2V0dXBTaGFkZXJQcm9ncmFtKG1hdGVyaWFsOiBNYXRlcmlhbCwgcHJpbWl0aXZlOiBQcmltaXRpdmUpIHtcbiAgICBpZiAobWF0ZXJpYWwgPT0gbnVsbCB8fCAhdGhpcy5fbmVlZHNTaGFkZXJQcm9ncmFtU2V0dXAobWF0ZXJpYWwsIHByaW1pdGl2ZSkpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICB0cnkge1xuICAgICAgdGhpcy5zZXR1cFNoYWRlckZvck1hdGVyaWFsKFxuICAgICAgICBtYXRlcmlhbCxcbiAgICAgICAgcHJpbWl0aXZlLFxuICAgICAgICBnZXRWZXJ0ZXhTaGFkZXJNZXRob2REZWZpbml0aW9uc19zdG9yYWdlQnVmZmVyKHRoaXMuX19lbmdpbmUsIFNoYWRlclR5cGUuVmVydGV4U2hhZGVyKSxcbiAgICAgICAgZ2V0VmVydGV4U2hhZGVyTWV0aG9kRGVmaW5pdGlvbnNfc3RvcmFnZUJ1ZmZlcih0aGlzLl9fZW5naW5lLCBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyKSxcbiAgICAgICAgZ2V0V2dzbEdsb2JhbFByb3BlcnR5QWNjZXNzb3IsXG4gICAgICAgIGdldFdnc2xNYXRlcmlhbFByb3BlcnR5QWNjZXNzb3IsXG4gICAgICAgIGdldE1vcnBoZWRQb3NpdGlvbkdldHRlcih0aGlzLl9fZW5naW5lKVxuICAgICAgKTtcbiAgICAgIHByaW1pdGl2ZS5fYmFja3VwTWF0ZXJpYWwoKTtcbiAgICB9IGNhdGNoIChlKSB7XG4gICAgICBMb2dnZXIuZGVmYXVsdC5lcnJvcihlIGFzIHN0cmluZyk7XG4gICAgICBwcmltaXRpdmUuX3Jlc3RvcmVNYXRlcmlhbCgpO1xuICAgICAgLy8gVGhlIHJlc3RvcmVkIG1hdGVyaWFsIG1heSBoYXZlIGJlZW4gcmVib3VuZCBzaW5jZSBpdCB3YXMgc2V0IHVwLCBzbyBpdCBnb2VzIHRocm91Z2ggdGhlIHNhbWUgY2hlY2tzOiBpdHNcbiAgICAgIC8vIHByb2dyYW1zIGJ1aWx0IHdpdGggYW5vdGhlciBzYW1wbGVyIGFzc2lnbm1lbnQgYXJlIGRyb3BwZWQsIGFuZCBpdCBpcyBza2lwcGVkIG92ZXIgdGhlIHNhbXBsZXIgbGltaXQuXG4gICAgICBjb25zdCByZXN0b3JlZE1hdGVyaWFsID0gcHJpbWl0aXZlLm1hdGVyaWFsO1xuICAgICAgaWYgKCF0aGlzLl9uZWVkc1NoYWRlclByb2dyYW1TZXR1cChyZXN0b3JlZE1hdGVyaWFsLCBwcmltaXRpdmUpKSB7XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cbiAgICAgIHRoaXMuc2V0dXBTaGFkZXJGb3JNYXRlcmlhbChcbiAgICAgICAgcmVzdG9yZWRNYXRlcmlhbCxcbiAgICAgICAgcHJpbWl0aXZlLFxuICAgICAgICBnZXRWZXJ0ZXhTaGFkZXJNZXRob2REZWZpbml0aW9uc19zdG9yYWdlQnVmZmVyKHRoaXMuX19lbmdpbmUsIFNoYWRlclR5cGUuVmVydGV4U2hhZGVyKSxcbiAgICAgICAgZ2V0VmVydGV4U2hhZGVyTWV0aG9kRGVmaW5pdGlvbnNfc3RvcmFnZUJ1ZmZlcih0aGlzLl9fZW5naW5lLCBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyKSxcbiAgICAgICAgZ2V0V2dzbEdsb2JhbFByb3BlcnR5QWNjZXNzb3IsXG4gICAgICAgIGdldFdnc2xNYXRlcmlhbFByb3BlcnR5QWNjZXNzb3IsXG4gICAgICAgIGdldE1vcnBoZWRQb3NpdGlvbkdldHRlcih0aGlzLl9fZW5naW5lKVxuICAgICAgKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUmV0dXJucyB3aGV0aGVyIHRoZSBzaGFkZXIgcHJvZ3JhbSBvZiB0aGUgbWF0ZXJpYWwgbXVzdCBiZSBzZXQgdXAgZm9yIHRoZSBwcmltaXRpdmU6IGl0IGhhcyBub25lLCBvciB0aGUgYm91bmRcbiAgICogc2FtcGxlcnMgY2hhbmdlZCB3aGljaCB0ZXh0dXJlcyBzaGFyZSBhIHNhbXBsZXIgYmluZGluZyAodGhlIFdHU0wgZGVjbGFyZXMgdGhlbSksIHVubGVzcyB0aGUgbWF0ZXJpYWwgYmluZHMgbW9yZVxuICAgKiBzYW1wbGVycyB0aGFuIHRoZSBkZXZpY2UgYWxsb3dzLiBObyBwcm9ncmFtIGlzIHRoZW4gc2V0IHVwLCBzbyB0aGUgbWF0ZXJpYWwgaXMgbm90IGRyYXduIChgaXNTa2lwRHJhd2luZ2ApLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9uZWVkc1NoYWRlclByb2dyYW1TZXR1cChtYXRlcmlhbDogTWF0ZXJpYWwsIHByaW1pdGl2ZTogUHJpbWl0aXZlKTogYm9vbGVhbiB7XG4gICAgLy8gQ2hlY2tlZCBiZWZvcmUgdGhlIHJlYWRpbmVzcyBvZiB0aGUgcHJpbWl0aXZlOiB0aGUga2V5IGlzIHRoZSBtYXRlcmlhbCdzLCBzbyB0aGUgcHJvZ3JhbXMgb2YgZXZlcnkgcHJpbWl0aXZlXG4gICAgLy8gYnVpbHQgd2l0aCB0aGUgcHJldmlvdXMgYXNzaWdubWVudCBhcmUgZHJvcHBlZCBiZWZvcmUgYSBwcm9ncmFtIGJ1aWx0IHdpdGggdGhlIG5ldyBvbmUgcmVjb3JkcyBpdC5cbiAgICBjb25zdCBidWlsdEtleSA9IG1hdGVyaWFsLl9zaGFkZXJTYW1wbGVyQXNzaWdubWVudEtleTtcbiAgICBpZiAoYnVpbHRLZXkgIT09IHVuZGVmaW5lZCAmJiBidWlsdEtleSAhPT0gbWF0ZXJpYWwuX2dldFNhbXBsZXJBc3NpZ25tZW50KCkua2V5KSB7XG4gICAgICBtYXRlcmlhbC5tYWtlU2hhZGVyc0ludmFsaWRhdGUoKTtcbiAgICAgIG1hdGVyaWFsLl9zaGFkZXJTYW1wbGVyQXNzaWdubWVudEtleSA9IHVuZGVmaW5lZDtcbiAgICB9XG4gICAgaWYgKG1hdGVyaWFsLmlzU2hhZGVyUHJvZ3JhbVJlYWR5KHByaW1pdGl2ZSkpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgaWYgKHRoaXMuX19pc092ZXJTYW1wbGVyTGltaXQobWF0ZXJpYWwpKSB7XG4gICAgICB0aGlzLl9faXNTYW1wbGVyTGltaXRTa2lwSW5QYXNzID0gdHJ1ZTtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogUmV0dXJucyB3aGV0aGVyIHRoZSBtYXRlcmlhbCBiaW5kcyBtb3JlIGRpc3RpbmN0IHNhbXBsZXJzIHRoYW4gYSBzaGFkZXIgc3RhZ2UgY2FuIHJlYWQsIGFuZCBsb2dzIGFuIGVycm9yLCBvbmNlXG4gICAqIHBlciBtYXRlcmlhbCB0eXBlIGFuZCBzYW1wbGVyIGFzc2lnbm1lbnQsIHdoZW4gaXQgZG9lcy4gSXRzIGJpbmQgZ3JvdXAgbGF5b3V0IHdvdWxkIGJlIGludmFsaWQsIHdoaWNoIGludmFsaWRhdGVzXG4gICAqIHRoZSBjb21tYW5kIGJ1ZmZlciB0aGF0IGRyYXdzIGl0LlxuICAgKi9cbiAgcHJpdmF0ZSBfX2lzT3ZlclNhbXBsZXJMaW1pdChtYXRlcmlhbDogTWF0ZXJpYWwpOiBib29sZWFuIHtcbiAgICBjb25zdCBhc3NpZ25tZW50ID0gbWF0ZXJpYWwuX2dldFNhbXBsZXJBc3NpZ25tZW50KCk7XG4gICAgY29uc3QgbWF4ID0gdGhpcy5fX2VuZ2luZS53ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0TWF4U2FtcGxlcnNQZXJTaGFkZXJTdGFnZSgpO1xuICAgIGlmIChhc3NpZ25tZW50LmNvdW50IDw9IG1heCkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICAvLyBUaGUgdmFyaWFudCBuYW1lIChtYXRlcmlhbFR5cGVOYW1lKSBpbmNsdWRlcyBldmVyeSBwYXJhbWV0ZXI7IHRoZSBzY2hlbWEgbmFtZSBpcyB0aGUgb25lIHVzZXJzIGtub3cuXG4gICAgY29uc3QgdHlwZU5hbWUgPSBtYXRlcmlhbC5fbWF0ZXJpYWxUeXBlPy5uYW1lID8/IG1hdGVyaWFsLm1hdGVyaWFsVHlwZU5hbWU7XG4gICAgY29uc3Qga2V5ID0gYCR7bWF0ZXJpYWwubWF0ZXJpYWxUeXBlTmFtZX18JHthc3NpZ25tZW50LmtleX1gO1xuICAgIGlmICghdGhpcy5fX3JlcG9ydGVkU2FtcGxlckxpbWl0TWF0ZXJpYWxzLmhhcyhrZXkpKSB7XG4gICAgICB0aGlzLl9fcmVwb3J0ZWRTYW1wbGVyTGltaXRNYXRlcmlhbHMuYWRkKGtleSk7XG4gICAgICB0aGlzLl9fZW5naW5lLmxvZ2dlci5lcnJvcihcbiAgICAgICAgYE1hdGVyaWFsIHR5cGUgJyR7dHlwZU5hbWV9JzogdGhlIHRleHR1cmVzIG9mIGEgbWF0ZXJpYWwgYXJlIGJvdW5kIHdpdGggJHthc3NpZ25tZW50LmNvdW50fSBkaXN0aW5jdCBzYW1wbGVycyAodGV4dHVyZXMgd2hvc2Ugc2FtcGxlcnMgc2FtcGxlIGlkZW50aWNhbGx5IHNoYXJlIG9uZSksIGJ1dCB0aGlzIGRldmljZSBhbGxvd3MgJHttYXh9IGluIGEgc2hhZGVyIHN0YWdlLiBUaGUgbWF0ZXJpYWwgd2lsbCBub3QgYmUgZHJhd247IGJpbmQgaXRzIHRleHR1cmVzIHdpdGggZmV3ZXIgZGlzdGluY3Qgc2FtcGxlcnMuYFxuICAgICAgKTtcbiAgICB9XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB1cCBzaGFkZXIgcHJvZ3JhbXMgZm9yIG1hdGVyaWFscyB1c2luZyB0aGUgV2ViR1BVIHJlbmRlcmluZyBzdHJhdGVneS5cbiAgICogVGhpcyBtZXRob2Qgb3JjaGVzdHJhdGVzIHRoZSBzaGFkZXIgY29tcGlsYXRpb24gcHJvY2VzcyBieSBwcm92aWRpbmcgdGhlIG5lY2Vzc2FyeVxuICAgKiBtZXRob2QgZGVmaW5pdGlvbnMgYW5kIHByb3BlcnR5IHNldHRlcnMuXG4gICAqXG4gICAqIEBwYXJhbSBtYXRlcmlhbCAtIFRoZSBtYXRlcmlhbCB0byBjcmVhdGUgc2hhZGVyIHByb2dyYW1zIGZvclxuICAgKiBAcGFyYW0gcHJpbWl0aXZlIC0gVGhlIHByaW1pdGl2ZSBnZW9tZXRyeSB0aGF0IHdpbGwgdXNlIHRoaXMgbWF0ZXJpYWxcbiAgICogQHBhcmFtIHZlcnRleFNoYWRlck1ldGhvZERlZmluaXRpb25zRm9yVmVydGV4U2hhZGVyIC0gV0dTTCBjb2RlIGNvbnRhaW5pbmcgdmVydGV4IHNoYWRlciBoZWxwZXIgbWV0aG9kc1xuICAgKiBAcGFyYW0gdmVydGV4U2hhZGVyTWV0aG9kRGVmaW5pdGlvbnNGb3JQaXhlbFNoYWRlciAtIFdHU0wgY29kZSBjb250YWluaW5nIHBpeGVsIHNoYWRlciBoZWxwZXIgbWV0aG9kc1xuICAgKiBAcGFyYW0gcHJvcGVydHlTZXR0ZXIgLSBGdW5jdGlvbiB0byBnZW5lcmF0ZSBwcm9wZXJ0eSBhY2Nlc3NvciBtZXRob2RzXG4gICAqL1xuICBwdWJsaWMgc2V0dXBTaGFkZXJGb3JNYXRlcmlhbChcbiAgICBtYXRlcmlhbDogTWF0ZXJpYWwsXG4gICAgcHJpbWl0aXZlOiBQcmltaXRpdmUsXG4gICAgdmVydGV4U2hhZGVyTWV0aG9kRGVmaW5pdGlvbnNGb3JWZXJ0ZXhTaGFkZXI6IHN0cmluZyxcbiAgICB2ZXJ0ZXhTaGFkZXJNZXRob2REZWZpbml0aW9uc0ZvclBpeGVsU2hhZGVyOiBzdHJpbmcsXG4gICAgcHJvcGVydHlTZXR0ZXJPZkdsb2JhbERhdGFSZXBvc2l0b3J5OiBnZXRTaGFkZXJQcm9wZXJ0eUZ1bmNPZkdsb2JhbERhdGFSZXBvc2l0b3J5LFxuICAgIHByb3BlcnR5U2V0dGVyT2ZNYXRlcmlhbDogZ2V0U2hhZGVyUHJvcGVydHlGdW5jT2ZNYXRlcmlhbCxcbiAgICBtb3JwaGVkUG9zaXRpb25HZXR0ZXI6IHN0cmluZ1xuICApOiB2b2lkIHtcbiAgICBjb25zdCBwcm9ncmFtVWlkID0gX2NyZWF0ZVdlYkdwdVNoYWRlclByb2dyYW0oXG4gICAgICB0aGlzLl9fZW5naW5lLFxuICAgICAgbWF0ZXJpYWwsXG4gICAgICBwcmltaXRpdmUsXG4gICAgICB2ZXJ0ZXhTaGFkZXJNZXRob2REZWZpbml0aW9uc0ZvclZlcnRleFNoYWRlcixcbiAgICAgIHZlcnRleFNoYWRlck1ldGhvZERlZmluaXRpb25zRm9yUGl4ZWxTaGFkZXIsXG4gICAgICBwcm9wZXJ0eVNldHRlck9mR2xvYmFsRGF0YVJlcG9zaXRvcnksXG4gICAgICBwcm9wZXJ0eVNldHRlck9mTWF0ZXJpYWwsXG4gICAgICBtb3JwaGVkUG9zaXRpb25HZXR0ZXJcbiAgICApO1xuICAgIG1hdGVyaWFsLl9yZWdpc3RlclNoYWRlclByb2dyYW0ocHJpbWl0aXZlLCBwcm9ncmFtVWlkKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBQZXJmb3JtcyBwcmUtcmVuZGVyaW5nIG9wZXJhdGlvbnMgcmVxdWlyZWQgYmVmb3JlIGRyYXdpbmcuXG4gICAqIFVwZGF0ZXMgc3RvcmFnZSBidWZmZXJzIHdoZW4gY29tcG9uZW50cyBoYXZlIGJlZW4gbW9kaWZpZWQgYW5kIGhhbmRsZXMgbW9ycGggdGFyZ2V0IHVwZGF0ZXMuXG4gICAqIFRoaXMgbWV0aG9kIHNob3VsZCBiZSBjYWxsZWQgb25jZSBwZXIgZnJhbWUgYmVmb3JlIGFueSByZW5kZXJpbmcgb3BlcmF0aW9ucy5cbiAgICovXG4gIHByZXJlbmRlcigpOiB2b2lkIHtcbiAgICAvLyBSZS11cGxvYWQgdGhlIEdQVSBpbnN0YW5jZSBkYXRhIHdoZW4gYW55IG9mIGl0cyBzb3VyY2VzIGNoYW5nZWQuIFRoZSBsaWdodCBjbHVzdGVyIHN5c3RlbSB3cml0ZXMgdGhlXG4gICAgLy8gYWxsLWxpZ2h0IGxpc3QgYW5kIHRoZSBjbHVzdGVyIHRhYmxlcyBpbnRvIHRoZSBzYW1lIHN0b3JhZ2UgYnVmZmVyLCBzbyBpdHMgYGRhdGFWZXJzaW9uYCBpcyBjb21wYXJlZCBoZXJlXG4gICAgLy8gbGlrZSB0aGUgY29tcG9uZW50IHVwZGF0ZSBjb3VudHMuXG4gICAgaWYgKFxuICAgICAgQW5pbWF0aW9uQ29tcG9uZW50LmdldElzQW5pbWF0aW5nKHRoaXMuX19lbmdpbmUpIHx8XG4gICAgICBUcmFuc2Zvcm1Db21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSkgIT09IHRoaXMuX19sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50IHx8XG4gICAgICBTY2VuZUdyYXBoQ29tcG9uZW50LmdldFVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpICE9PSB0aGlzLl9fbGFzdFNjZW5lR3JhcGhDb21wb25lbnRzVXBkYXRlQ291bnQgfHxcbiAgICAgIENhbWVyYUNvbXBvbmVudC5nZXRDdXJyZW50Q2FtZXJhVXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSkgIT09IHRoaXMuX19sYXN0Q2FtZXJhQ29tcG9uZW50c1VwZGF0ZUNvdW50IHx8XG4gICAgICBfZ2V0Q2FtZXJhQ29udHJvbGxlclVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpICE9PSB0aGlzLl9fbGFzdENhbWVyYUNvbnRyb2xsZXJDb21wb25lbnRzVXBkYXRlQ291bnQgfHxcbiAgICAgIHRoaXMuX19lbmdpbmUubWF0ZXJpYWxSZXBvc2l0b3J5LnN0YXRlVmVyc2lvbiAhPT0gdGhpcy5fX2xhc3RNYXRlcmlhbHNVcGRhdGVDb3VudCB8fFxuICAgICAgdGhpcy5fX2VuZ2luZS5saWdodENsdXN0ZXJTeXN0ZW0uZGF0YVZlcnNpb24gIT09IHRoaXMuX19sYXN0TGlnaHRDbHVzdGVyRGF0YVZlcnNpb24gfHxcbiAgICAgIExpZ2h0Q29tcG9uZW50LmdldFVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpICE9PSB0aGlzLl9fbGFzdExpZ2h0Q29tcG9uZW50c1VwZGF0ZUNvdW50IHx8XG4gICAgICB0aGlzLl9fZW5naW5lLl9ncHVJbnN0YW5jZURhdGFWZXJzaW9uICE9PSB0aGlzLl9fbGFzdEdwdUluc3RhbmNlRGF0YVZlcnNpb25cbiAgICApIHtcbiAgICAgIGNvbnN0IGlzU3RvcmFnZUJ1ZmZlclJlY3JlYXRlZCA9IHRoaXMuX19zdG9yYWdlLmNyZWF0ZUFuZFVwZGF0ZVN0b3JhZ2VCdWZmZXIoKTtcbiAgICAgIC8vIFRoZSBHUFUgY3VsbGluZyByZWFkcyB0aGUgdHJhbnNmb3JtcyBhbmQgdGhlIHZpc2liaWxpdHkgb2YgdGhlIGluc3RhbmNlcyBmcm9tIHRoZSBHUFUgaW5zdGFuY2UgZGF0YS5cbiAgICAgIHRoaXMuX19lbmdpbmUud2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5Ll9tYXJrR3B1Q3VsbGluZ0lucHV0c0RpcnR5KCk7XG4gICAgICAvLyBUaGUgY29tcHV0ZSBzaGFkZXJzIHJlYnVpbGQgdGhlIGxpZ2h0IGNsdXN0ZXJzIHdoZW4gdGhlaXIgaW5wdXRzIGNoYW5nZWQsIGFuZCBhZnRlciBhIG5ldyBzdG9yYWdlIGJ1ZmZlciB3YXNcbiAgICAgIC8vIGNyZWF0ZWQgZnJvbSB0aGUgQ1BVIGRhdGEgKHdoaWNoIGRvZXMgbm90IGNvbnRhaW4gdGhlIGNsdXN0ZXJzIGJ1aWx0IG9uIHRoZSBHUFUpLlxuICAgICAgLy8gVGhlIG9yZGVyIG1hdHRlcnM6IHRoZSBidWlsZCBkaXNwYXRjaGVzIG11c3QgYmUgcmVjb3JkZWQgYWZ0ZXIgdGhlIHVwbG9hZHMsIHNvIHRoYXQgdGhleSBvdmVyd3JpdGUgdGhlXG4gICAgICAvLyAoc3RhbGUgb3IgemVyb2VkKSBjbHVzdGVyIHJlZ2lvbnMgb2YgdGhlIENQVSBkYXRhLlxuICAgICAgY29uc3QgbGlnaHRDbHVzdGVyRGF0YVZlcnNpb24gPSB0aGlzLl9fZW5naW5lLmxpZ2h0Q2x1c3RlclN5c3RlbS5kYXRhVmVyc2lvbjtcbiAgICAgIHRoaXMuX19zdG9yYWdlLnVwZGF0ZUxpZ2h0Q2x1c3RlcnMobGlnaHRDbHVzdGVyRGF0YVZlcnNpb24sIGlzU3RvcmFnZUJ1ZmZlclJlY3JlYXRlZCk7XG4gICAgICB0aGlzLl9fbGFzdFRyYW5zZm9ybUNvbXBvbmVudHNVcGRhdGVDb3VudCA9IFRyYW5zZm9ybUNvbXBvbmVudC5nZXRVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKTtcbiAgICAgIHRoaXMuX19sYXN0U2NlbmVHcmFwaENvbXBvbmVudHNVcGRhdGVDb3VudCA9IFNjZW5lR3JhcGhDb21wb25lbnQuZ2V0VXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSk7XG4gICAgICB0aGlzLl9fbGFzdENhbWVyYUNvbXBvbmVudHNVcGRhdGVDb3VudCA9IENhbWVyYUNvbXBvbmVudC5nZXRDdXJyZW50Q2FtZXJhVXBkYXRlQ291bnQodGhpcy5fX2VuZ2luZSk7XG4gICAgICB0aGlzLl9fbGFzdENhbWVyYUNvbnRyb2xsZXJDb21wb25lbnRzVXBkYXRlQ291bnQgPSBfZ2V0Q2FtZXJhQ29udHJvbGxlclVwZGF0ZUNvdW50KHRoaXMuX19lbmdpbmUpO1xuICAgICAgdGhpcy5fX2xhc3RNYXRlcmlhbHNVcGRhdGVDb3VudCA9IHRoaXMuX19lbmdpbmUubWF0ZXJpYWxSZXBvc2l0b3J5LnN0YXRlVmVyc2lvbjtcbiAgICAgIHRoaXMuX19sYXN0TGlnaHRDbHVzdGVyRGF0YVZlcnNpb24gPSB0aGlzLl9fZW5naW5lLmxpZ2h0Q2x1c3RlclN5c3RlbS5kYXRhVmVyc2lvbjtcbiAgICAgIHRoaXMuX19sYXN0TGlnaHRDb21wb25lbnRzVXBkYXRlQ291bnQgPSBMaWdodENvbXBvbmVudC5nZXRVcGRhdGVDb3VudCh0aGlzLl9fZW5naW5lKTtcbiAgICAgIHRoaXMuX19sYXN0R3B1SW5zdGFuY2VEYXRhVmVyc2lvbiA9IHRoaXMuX19lbmdpbmUuX2dwdUluc3RhbmNlRGF0YVZlcnNpb247XG4gICAgfVxuXG4gICAgY29uc3QgbW9ycGhNYXhJbmRleCA9IFByaW1pdGl2ZS5nZXRQcmltaXRpdmVDb3VudEhhc01vcnBoKCk7XG4gICAgaWYgKG1vcnBoTWF4SW5kZXggIT09IHRoaXMuX19sYXN0TW9ycGhNYXhJbmRleCkge1xuICAgICAgdGhpcy5fX3N0b3JhZ2UuY3JlYXRlT3JVcGRhdGVTdG9yYWdlQmxlbmRTaGFwZUJ1ZmZlcigpO1xuICAgICAgdGhpcy5fX2xhc3RNb3JwaE1heEluZGV4ID0gbW9ycGhNYXhJbmRleDtcbiAgICAgIC8vIFRoZSB2ZXJ0ZXggZGVmb3JtYXRpb24gb2YgdGhlIEdQVSBjdWxsaW5nIHJlYWRzIHRoZSBtb3JwaCB0YXJnZXRzLlxuICAgICAgdGhpcy5fX2VuZ2luZS53ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuX21hcmtHcHVDdWxsaW5nSW5wdXRzRGlydHkoKTtcbiAgICB9XG5cbiAgICBpZiAoXG4gICAgICBCbGVuZFNoYXBlQ29tcG9uZW50LnVwZGF0ZUNvdW50ICE9PSB0aGlzLl9fbGFzdEJsZW5kU2hhcGVDb21wb25lbnRzVXBkYXRlQ291bnRGb3JXZWlnaHRzIHx8XG4gICAgICBCbGVuZFNoYXBlQ29tcG9uZW50LmdldENvdW50T2ZCbGVuZFNoYXBlQ29tcG9uZW50cyh0aGlzLl9fZW5naW5lKSAhPT0gdGhpcy5fX2NvdW50T2ZCbGVuZFNoYXBlQ29tcG9uZW50c1xuICAgICkge1xuICAgICAgdGhpcy5fX3N0b3JhZ2UudXBkYXRlTW9ycGhXZWlnaHRzVW5pZm9ybUJ1ZmZlcigpO1xuICAgICAgLy8gVGhlIHZlcnRleCBkZWZvcm1hdGlvbiBvZiB0aGUgR1BVIGN1bGxpbmcgcmVhZHMgdGhlIGJsZW5kIHNoYXBlIHdlaWdodHMuXG4gICAgICB0aGlzLl9fZW5naW5lLndlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5fbWFya0dwdUN1bGxpbmdJbnB1dHNEaXJ0eSgpO1xuICAgICAgdGhpcy5fX2xhc3RCbGVuZFNoYXBlQ29tcG9uZW50c1VwZGF0ZUNvdW50Rm9yV2VpZ2h0cyA9IEJsZW5kU2hhcGVDb21wb25lbnQudXBkYXRlQ291bnQ7XG4gICAgICB0aGlzLl9fY291bnRPZkJsZW5kU2hhcGVDb21wb25lbnRzID0gQmxlbmRTaGFwZUNvbXBvbmVudC5nZXRDb3VudE9mQmxlbmRTaGFwZUNvbXBvbmVudHModGhpcy5fX2VuZ2luZSk7XG4gICAgICB0aGlzLl9fZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5fbWFrZVNoYWRlckludmFsaWRhdGVUb01vcnBoTWF0ZXJpYWxzKCk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuX19zdG9yYWdlLnNldHRsZVByZXZpb3VzTW9ycGhXZWlnaHRzKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIE1haW4gcmVuZGVyaW5nIG1ldGhvZCB0aGF0IGRyYXdzIGFsbCBwcmltaXRpdmVzIGluIHRoZSBzcGVjaWZpZWQgcmVuZGVyIHBhc3MuXG4gICAqIEhhbmRsZXMgZGlmZmVyZW50IHByaW1pdGl2ZSB0eXBlcyAob3BhcXVlLCB0cmFuc2x1Y2VudCwgYmxlbmQpIHdpdGggYXBwcm9wcmlhdGUgZGVwdGggd3JpdGluZyBzZXR0aW5ncy5cbiAgICpcbiAgICogQHBhcmFtIHByaW1pdGl2ZVVpZHMgLSBBcnJheSBvZiBwcmltaXRpdmUgVUlEcyB0byByZW5kZXIsIHNvcnRlZCBieSByZW5kZXJpbmcgb3JkZXJcbiAgICogQHBhcmFtIHJlbmRlclBhc3MgLSBUaGUgcmVuZGVyIHBhc3MgY29uZmlndXJhdGlvbiBjb250YWluaW5nIHJlbmRlcmluZyBzZXR0aW5nc1xuICAgKiBAcGFyYW0gcmVuZGVyUGFzc1RpY2tDb3VudCAtIEN1cnJlbnQgdGljayBjb3VudCBmb3IgYW5pbWF0aW9uIGFuZCB0aW1pbmcgcHVycG9zZXNcbiAgICogQHBhcmFtIGRpc3BsYXlJZHggLSBUaGUgaW5kZXggb2YgdGhlIGRpc3BsYXkgdG8gcmVuZGVyIHRvXG4gICAqIEBwYXJhbSBwYXJ0IC0gVGhlIHBhcnQgb2YgdGhlIHJlbmRlciBwYXNzIHRvIHJlbmRlci4gV2hlbiBvbWl0dGVkLCB0aGUgd2hvbGUgcGFzcyBpcyByZW5kZXJlZFxuICAgKiBAcmV0dXJucyBUcnVlIGlmIGFueSBwcmltaXRpdmVzIHdlcmUgc3VjY2Vzc2Z1bGx5IHJlbmRlcmVkXG4gICAqL1xuICBjb21tb25fJHJlbmRlcihcbiAgICBwcmltaXRpdmVVaWRzOiBQcmltaXRpdmVVSURbXSxcbiAgICByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLFxuICAgIF9yZW5kZXJQYXNzVGlja0NvdW50OiBDb3VudCxcbiAgICBkaXNwbGF5SWR4OiBJbmRleCxcbiAgICBwYXJ0PzogUmVuZGVyUGFzc1BhcnRcbiAgKTogYm9vbGVhbiB7XG4gICAgaWYgKHJlbmRlclBhc3MuaXNCdWZmZXJMZXNzUmVuZGVyaW5nTW9kZSgpKSB7XG4gICAgICAvLyBSZXBvcnRlZCBhcyByZW5kZXJlZCBldmVuIHdoZW4gdGhlIG1hdGVyaWFsIGNhbm5vdCBiZSBkcmF3bjogdGhlIHBhc3Mgc3RpbGwgb3BlbnMgaXRzIGF0dGFjaG1lbnRzIChjbGVhcixcbiAgICAgIC8vIE1TQUEgcmVzb2x2ZSkgd2hlbiBpdHMgYnVuZGxlIGlzIGZpbmlzaGVkLCBhbmQgc3RheXMgYXJtZWQgZm9yIGEgbWF0ZXJpYWwgc2V0IGxhdGVyIHdpdGggc2V0TWF0ZXJpYWwuXG4gICAgICB0aGlzLl9fcmVuZGVyV2l0aG91dEJ1ZmZlcnMocmVuZGVyUGFzcywgZGlzcGxheUlkeCk7XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG5cbiAgICB0aGlzLl9faXNTYW1wbGVyTGltaXRTa2lwSW5QYXNzID0gZmFsc2U7XG4gICAgbGV0IHJlbmRlcmVkU29tZXRoaW5nID0gZmFsc2U7XG4gICAgY29uc3QgaXNaV3JpdGUgPSByZW5kZXJQYXNzLmlzRGVwdGhUZXN0ICYmIHJlbmRlclBhc3MuZGVwdGhXcml0ZU1hc2s7XG4gICAgY29uc3QgaXNPcGFxdWVQYXJ0UmVuZGVyZWQgPSBwYXJ0ICE9PSAnYmxlbmQnO1xuICAgIGNvbnN0IGlzQmxlbmRQYXJ0UmVuZGVyZWQgPSBwYXJ0ICE9PSAnb3BhcXVlJztcbiAgICBjb25zdCB1c2VEZXB0aFByZXBhc3MgPSBpc09wYXF1ZVBhcnRSZW5kZXJlZCAmJiB0aGlzLl9faXNEZXB0aFByZXBhc3NBdmFpbGFibGUocHJpbWl0aXZlVWlkcywgcmVuZGVyUGFzcyk7XG4gICAgLy8gRHJhdyB0aGUgb3BhcXVlIHByaW1pdGl2ZXMgZGVwdGgtb25seSBmaXJzdCwgc28gdGhlIGNvbG9yIHBhc3MgY2FuIHJlamVjdCBoaWRkZW4gZnJhZ21lbnRzIGJlZm9yZSBzaGFkaW5nLlxuICAgIGlmICh1c2VEZXB0aFByZXBhc3MpIHtcbiAgICAgIGZvciAobGV0IGkgPSByZW5kZXJQYXNzLl9sYXN0T3BhcXVlSW5kZXg7IGkgPj0gMDsgaS0tKSB7XG4gICAgICAgIHRoaXMucmVuZGVySW5uZXIocHJpbWl0aXZlVWlkc1tpXSwgcmVuZGVyUGFzcywgdHJ1ZSwgZGlzcGxheUlkeCwgeyBkZXB0aE9ubHk6IHRydWUgfSk7XG4gICAgICB9XG4gICAgfVxuICAgIC8vIEZvciBvcGFxdWUgcHJpbWl0aXZlc1xuICAgIGlmIChpc09wYXF1ZVBhcnRSZW5kZXJlZCAmJiByZW5kZXJQYXNzLl90b1JlbmRlck9wYXF1ZVByaW1pdGl2ZXMpIHtcbiAgICAgIGZvciAobGV0IGkgPSByZW5kZXJQYXNzLl9sYXN0T3BhcXVlSW5kZXg7IGkgPj0gMDsgaS0tKSB7XG4gICAgICAgIC8vIERyYXdpbmcgZnJvbSB0aGUgbmVhcmVzdCBvYmplY3RcbiAgICAgICAgY29uc3QgcHJpbWl0aXZlVWlkID0gcHJpbWl0aXZlVWlkc1tpXTtcbiAgICAgICAgY29uc3QgcmVuZGVyZWQgPSB0aGlzLnJlbmRlcklubmVyKHByaW1pdGl2ZVVpZCwgcmVuZGVyUGFzcywgaXNaV3JpdGUsIGRpc3BsYXlJZHgsIHtcbiAgICAgICAgICBhbGxvd0VxdWFsRGVwdGg6IHVzZURlcHRoUHJlcGFzcyxcbiAgICAgICAgfSk7XG4gICAgICAgIHJlbmRlcmVkU29tZXRoaW5nIHx8PSByZW5kZXJlZDtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBGb3IgdHJhbnNsdWNlbnQgcHJpbWl0aXZlc1xuICAgIGlmIChpc09wYXF1ZVBhcnRSZW5kZXJlZCAmJiByZW5kZXJQYXNzLl90b1JlbmRlclRyYW5zbHVjZW50UHJpbWl0aXZlcykge1xuICAgICAgLy8gRHJhdyBUcmFuc2x1Y2VudCBwcmltaXRpdmVzXG4gICAgICBmb3IgKGxldCBpID0gcmVuZGVyUGFzcy5fbGFzdE9wYXF1ZUluZGV4ICsgMTsgaSA8PSByZW5kZXJQYXNzLl9sYXN0VHJhbnNsdWNlbnRJbmRleDsgaSsrKSB7XG4gICAgICAgIGNvbnN0IHByaW1pdGl2ZVVpZCA9IHByaW1pdGl2ZVVpZHNbaV07XG4gICAgICAgIGNvbnN0IHJlbmRlcmVkID0gdGhpcy5yZW5kZXJJbm5lcihwcmltaXRpdmVVaWQsIHJlbmRlclBhc3MsIGlzWldyaXRlLCBkaXNwbGF5SWR4KTtcbiAgICAgICAgcmVuZGVyZWRTb21ldGhpbmcgfHw9IHJlbmRlcmVkO1xuICAgICAgfVxuICAgIH1cblxuICAgIGlmIChpc0JsZW5kUGFydFJlbmRlcmVkICYmIHJlbmRlclBhc3MuX3RvUmVuZGVyQmxlbmRXaXRoWldyaXRlUHJpbWl0aXZlcykge1xuICAgICAgLy8gRHJhdyBCbGVuZCBwcmltaXRpdmVzIHdpdGggWldyaXRlXG4gICAgICBmb3IgKGxldCBpID0gcmVuZGVyUGFzcy5fbGFzdFRyYW5zbHVjZW50SW5kZXggKyAxOyBpIDw9IHJlbmRlclBhc3MuX2xhc3RCbGVuZFdpdGhaV3JpdGVJbmRleDsgaSsrKSB7XG4gICAgICAgIGNvbnN0IHByaW1pdGl2ZVVpZCA9IHByaW1pdGl2ZVVpZHNbaV07XG4gICAgICAgIGNvbnN0IHJlbmRlcmVkID0gdGhpcy5yZW5kZXJJbm5lcihwcmltaXRpdmVVaWQsIHJlbmRlclBhc3MsIGlzWldyaXRlLCBkaXNwbGF5SWR4KTtcbiAgICAgICAgcmVuZGVyZWRTb21ldGhpbmcgfHw9IHJlbmRlcmVkO1xuICAgICAgfVxuICAgIH1cblxuICAgIGlmIChpc0JsZW5kUGFydFJlbmRlcmVkICYmIHJlbmRlclBhc3MuX3RvUmVuZGVyQmxlbmRXaXRob3V0WldyaXRlUHJpbWl0aXZlcykge1xuICAgICAgLy8gRHJhdyBCbGVuZCBwcmltaXRpdmVzIHdpdGhvdXQgWldyaXRlXG4gICAgICBmb3IgKGxldCBpID0gcmVuZGVyUGFzcy5fbGFzdEJsZW5kV2l0aFpXcml0ZUluZGV4ICsgMTsgaSA8PSByZW5kZXJQYXNzLl9sYXN0QmxlbmRXaXRob3V0WldyaXRlSW5kZXg7IGkrKykge1xuICAgICAgICBjb25zdCBwcmltaXRpdmVVaWQgPSBwcmltaXRpdmVVaWRzW2ldO1xuICAgICAgICBjb25zdCByZW5kZXJlZCA9IHRoaXMucmVuZGVySW5uZXIocHJpbWl0aXZlVWlkLCByZW5kZXJQYXNzLCBmYWxzZSwgZGlzcGxheUlkeCk7XG4gICAgICAgIHJlbmRlcmVkU29tZXRoaW5nIHx8PSByZW5kZXJlZDtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBBIHBhc3MgdGhhdCByZXBvcnRzIG5vdGhpbmcgaXMgbm90IHJlY29yZGVkIGFnYWluIChXZWJHcHVGcmFtZVJlbmRlcmVyKSwgc28gYSBwYXNzIHdob3NlIG1hdGVyaWFscyB3ZXJlIHNraXBwZWRcbiAgICAvLyBmb3IgdGhlaXIgc2FtcGxlciBjb3VudCBzdGF5cyBhcm1lZDogYSB0ZXh0dXJlIGJpbmRpbmcgY2hhbmdlIHJlLXJlY29yZHMgaXQuXG4gICAgcmV0dXJuIHJlbmRlcmVkU29tZXRoaW5nIHx8IHRoaXMuX19pc1NhbXBsZXJMaW1pdFNraXBJblBhc3M7XG4gIH1cblxuICAvKipcbiAgICogUmVuZGVycyBwcmltaXRpdmVzIHdpdGhvdXQgdXNpbmcgdmVydGV4L2luZGV4IGJ1ZmZlcnMuXG4gICAqIFRoaXMgaXMgdXNlZCBmb3Igc3BlY2lhbCByZW5kZXJpbmcgbW9kZXMgbGlrZSBmdWxsLXNjcmVlbiBlZmZlY3RzIG9yIHByb2NlZHVyYWwgZ2VvbWV0cnkuXG4gICAqXG4gICAqIEBwYXJhbSByZW5kZXJQYXNzIC0gVGhlIHJlbmRlciBwYXNzIGNvbnRhaW5pbmcgdGhlIG1hdGVyaWFsIGFuZCByZW5kZXJpbmcgY29uZmlndXJhdGlvblxuICAgKiBAcGFyYW0gZGlzcGxheUlkeCAtIFRoZSBpbmRleCBvZiB0aGUgZGlzcGxheSB0byByZW5kZXIgdG8gKHRoZSBleWUgaW4gc3RlcmVvIFZSKVxuICAgKiBAcmV0dXJucyBGYWxzZSB3aGVuIHRoZSBtYXRlcmlhbCBjYW5ub3QgYmUgZHJhd24gKHNlZSBgaXNTa2lwRHJhd2luZ2ApIGFuZCBubyBkcmF3IHdhcyByZWNvcmRlZFxuICAgKi9cbiAgcHJpdmF0ZSBfX3JlbmRlcldpdGhvdXRCdWZmZXJzKHJlbmRlclBhc3M6IFJlbmRlclBhc3MsIGRpc3BsYXlJZHg6IEluZGV4KTogYm9vbGVhbiB7XG4gICAgY29uc3QgbWF0ZXJpYWwgPSByZW5kZXJQYXNzLm1hdGVyaWFsITtcbiAgICBjb25zdCBwcmltaXRpdmUgPSByZW5kZXJQYXNzLl9kdW1teVByaW1pdGl2ZUZvckJ1ZmZlckxlc3NSZW5kZXJpbmc7XG4gICAgdGhpcy5fc2V0dXBTaGFkZXJQcm9ncmFtKG1hdGVyaWFsLCBwcmltaXRpdmUpO1xuICAgIGlmIChpc1NraXBEcmF3aW5nKG1hdGVyaWFsLCBwcmltaXRpdmUpKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuXG4gICAgY29uc3Qgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS53ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgY29uc3Qgd2VieHJTeXN0ZW0gPSB0aGlzLl9fZW5naW5lLl93ZWJYUlN5c3RlbUlmRW5hYmxlZDtcbiAgICAvLyBUaGUgcGFzcyBpcyByZWNvcmRlZCBpbnRvIHRoZSByZW5kZXIgYnVuZGxlIG9mIHRoaXMgZGlzcGxheSwgc28gYSBzdGVyZW8gVlIgcGFzcyBoYXMgdG9cbiAgICAvLyByZWFkIHRoZSBjYW1lcmEgb2YgdGhlIHNhbWUgZXllLiBVc2luZyBkaXNwbGF5IDAgZm9yIGV2ZXJ5IGV5ZSBkcmV3IHRoZSBiYWNrZ3JvdW5kIChhbmRcbiAgICAvLyB0aGUgcmF5bWFyY2hpbmcgU0RGKSBvZiB0aGUgbGVmdCBleWUgaW50byB0aGUgcmlnaHQgZXllIGFzIHdlbGwuXG4gICAgY29uc3QgaXNWUk1haW5QYXNzID0gKHdlYnhyU3lzdGVtPy5pc1dlYlhSTW9kZSA/PyBmYWxzZSkgJiYgcmVuZGVyUGFzcy5pc1ZyUmVuZGVyaW5nO1xuICAgIGNvbnN0IGNhbWVyYVNJRCA9IHRoaXMuX19nZXRBcHByb3ByaWF0ZUNhbWVyYUNvbXBvbmVudFNJRChyZW5kZXJQYXNzLCBkaXNwbGF5SWR4IGFzIDAgfCAxLCBpc1ZSTWFpblBhc3MpO1xuICAgIHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5zZXREcmF3UGFyYW1ldGVycyhcbiAgICAgIG1hdGVyaWFsLm1hdGVyaWFsU0lELFxuICAgICAgY2FtZXJhU0lELFxuICAgICAgcmVuZGVyUGFzcy5fZ2V0RWZmZWN0aXZlRW52aXJvbm1lbnQoKS5lbnZpcm9ubWVudFNJRCxcbiAgICAgIDAsXG4gICAgICAwXG4gICAgKTtcbiAgICAvLyBBIGJ1ZmZlci1sZXNzIGRyYXcgaGFzIG5vIHJlbmRlciBxdWV1ZSwgc28gaXQgYXBwbGllcyB0aGUgYmxlbmQgb3B0LWluIG9mIGRlcHRoIHdyaXRlcyBpdHNlbGYuXG4gICAgY29uc3QgaXNaV3JpdGUgPSByZW5kZXJQYXNzLmlzRGVwdGhUZXN0ICYmIHJlbmRlclBhc3MuZGVwdGhXcml0ZU1hc2sgJiYgbWF0ZXJpYWwuX2lzUXVldWVEZXB0aFdyaXRhYmxlKCk7XG4gICAgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LmRyYXcodGhpcy5fX2VuZ2luZSwgcHJpbWl0aXZlLCBtYXRlcmlhbCwgcmVuZGVyUGFzcywgY2FtZXJhU0lELCBpc1pXcml0ZSwgZGlzcGxheUlkeCk7XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciB0aGUgZGVwdGggcHJlcGFzcyBjYW4gcnVuIGZvciB0aGUgcmVuZGVyIHBhc3M6IGl0IG11c3QgYmUgZW5hYmxlZCwgZHJhdyB0aGUgc2NlbmUgaXRzZWxmIChyZW5kZXIgcGFzc2VzXG4gICAqIHdpdGggYSBtYXRlcmlhbCBvdmVycmlkZSBzdWNoIGFzIHNoYWRvdyBtYXBzIGFuZCBwb3N0IGVmZmVjdHMgYXJlIGV4Y2x1ZGVkKSwgd3JpdGUgZGVwdGgsIGFuZCBkcmF3IG5vIG9wYXF1ZVxuICAgKiBwcmltaXRpdmUgdGhhdCB1c2VzIHRoZSBzdGVuY2lsIG9yIGRvZXMgbm90IHdyaXRlIGV2ZXJ5IGNvbG9yIGNoYW5uZWwuXG4gICAqL1xuICBwcml2YXRlIF9faXNEZXB0aFByZXBhc3NBdmFpbGFibGUocHJpbWl0aXZlVWlkczogUHJpbWl0aXZlVUlEW10sIHJlbmRlclBhc3M6IFJlbmRlclBhc3MpIHtcbiAgICBjb25zdCBmcmFtZWJ1ZmZlciA9IHJlbmRlclBhc3MuZ2V0RnJhbWVidWZmZXIoKTtcbiAgICByZXR1cm4gKFxuICAgICAgdGhpcy5fX2VuZ2luZS5jb25maWcuaXNEZXB0aFByZXBhc3NFbmFibGVkICYmXG4gICAgICByZW5kZXJQYXNzLm1hdGVyaWFsID09IG51bGwgJiZcbiAgICAgIHJlbmRlclBhc3MuaXNEZXB0aFRlc3QgJiZcbiAgICAgIHJlbmRlclBhc3MuZGVwdGhXcml0ZU1hc2sgJiZcbiAgICAgIChmcmFtZWJ1ZmZlciA9PSBudWxsIHx8IGZyYW1lYnVmZmVyLmRlcHRoQXR0YWNobWVudCAhPSBudWxsKSAmJlxuICAgICAgcmVuZGVyUGFzcy5fdG9SZW5kZXJPcGFxdWVQcmltaXRpdmVzICYmXG4gICAgICByZW5kZXJQYXNzLl9sYXN0T3BhcXVlSW5kZXggPj0gMCAmJlxuICAgICAgIXRoaXMuX19oYXNPcGFxdWVPcmRlckRlcGVuZGVudERyYXcocHJpbWl0aXZlVWlkcywgcmVuZGVyUGFzcylcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIFdoZXRoZXIgYW4gb3BhcXVlIHByaW1pdGl2ZSBvZiB0aGUgcmVuZGVyIHBhc3MgdXNlcyB0aGUgc3RlbmNpbCBvciBkb2VzIG5vdCB3cml0ZSBldmVyeSBjb2xvciBjaGFubmVsLiBUaGVcbiAgICogcHJlcGFzcyB3cml0ZXMgdGhlIGRlcHRoIG9mIGV2ZXJ5IG90aGVyIG9wYXF1ZSBkcmF3IGZpcnN0LCB3aGljaCB3b3VsZCBjaGFuZ2Ugd2hhdCBzdWNoIGEgZHJhdyBsZWF2ZXM6XG4gICAqIC0gSXRzIHN0ZW5jaWwgb3BzIGRlcGVuZCBvbiB0aGUgZGVwdGggb2YgdGhlIGRyYXdzIGJlZm9yZSBpdCAoYSBkZXB0aC1mYWlsIG9wLCBvciBhIHBhc3Mgb3AgdGhhdCBydW5zIG9ubHkgd2hlcmVcbiAgICogICB0aGUgZGVwdGggdGVzdCBwYXNzZXMpLlxuICAgKiAtIFRoZSBjaGFubmVscyBpdCBkb2VzIG5vdCB3cml0ZSBrZWVwIHRoZSBjb2xvciBvZiBhIGZhcnRoZXIgZHJhdyBiZWZvcmUgaXQgb25seSB3aGVyZSB0aGF0IGRyYXcgcGFzc2VkLCB3aGljaFxuICAgKiAgIHRoZSBwcmVwYXNzIGRlcHRoIG9mIGEgZHJhdyBhZnRlciBpdCwgYmV0d2VlbiB0aGUgdHdvLCB3b3VsZCBwcmV2ZW50LlxuICAgKlxuICAgKiBUaGUgdHJhbnNsdWNlbnQgYW5kIGJsZW5kZWQgZHJhd3MgY29tZSBhZnRlciBldmVyeSBvcGFxdWUgb25lIGFueXdheS5cbiAgICovXG4gIHByaXZhdGUgX19oYXNPcGFxdWVPcmRlckRlcGVuZGVudERyYXcocHJpbWl0aXZlVWlkczogUHJpbWl0aXZlVUlEW10sIHJlbmRlclBhc3M6IFJlbmRlclBhc3MpOiBib29sZWFuIHtcbiAgICBmb3IgKGxldCBpID0gcmVuZGVyUGFzcy5fbGFzdE9wYXF1ZUluZGV4OyBpID49IDA7IGktLSkge1xuICAgICAgY29uc3QgcHJpbWl0aXZlVWlkID0gcHJpbWl0aXZlVWlkc1tpXTtcbiAgICAgIGlmIChwcmltaXRpdmVVaWQgPT09IC0xKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgcHJpbWl0aXZlID0gUHJpbWl0aXZlLmdldFByaW1pdGl2ZShwcmltaXRpdmVVaWQpO1xuICAgICAgaWYgKHByaW1pdGl2ZSA9PSBudWxsKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgbWF0ZXJpYWwgPSByZW5kZXJQYXNzLmdldEFwcHJvcHJpYXRlTWF0ZXJpYWwocHJpbWl0aXZlKTtcbiAgICAgIGlmIChtYXRlcmlhbC5fc3RlbmNpbEtleUlkICE9PSAwIHx8ICFfaXNDb2xvcldyaXRlTWFza0Z1bGwobWF0ZXJpYWwucmVuZGVyU3RhdGUpKSB7XG4gICAgICAgIHJldHVybiB0cnVlO1xuICAgICAgfVxuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICAvKipcbiAgICogUmVuZGVycyBhIHNpbmdsZSBwcmltaXRpdmUgd2l0aCB0aGUgc3BlY2lmaWVkIG1hdGVyaWFsIGFuZCByZW5kZXIgc2V0dGluZ3MuXG4gICAqIEhhbmRsZXMgc2hhZGVyIHNldHVwLCB1bmlmb3JtIGJ1ZmZlciB1cGRhdGVzLCBhbmQgdGhlIGFjdHVhbCBkcmF3IGNhbGwuXG4gICAqXG4gICAqIEBwYXJhbSBwcmltaXRpdmVVaWQgLSBVbmlxdWUgaWRlbnRpZmllciBvZiB0aGUgcHJpbWl0aXZlIHRvIHJlbmRlclxuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFJlbmRlciBwYXNzIGNvbnRhaW5pbmcgcmVuZGVyaW5nIGNvbmZpZ3VyYXRpb25cbiAgICogQHBhcmFtIHpXcml0ZSAtIFdoZXRoZXIgdG8gZW5hYmxlIGRlcHRoIGJ1ZmZlciB3cml0aW5nXG4gICAqIEBwYXJhbSBkaXNwbGF5SWR4IC0gVGhlIGluZGV4IG9mIHRoZSBkaXNwbGF5IHRvIHJlbmRlciB0b1xuICAgKiBAcmV0dXJucyBUcnVlIGlmIHRoZSBwcmltaXRpdmUgd2FzIHN1Y2Nlc3NmdWxseSByZW5kZXJlZFxuICAgKi9cbiAgcmVuZGVySW5uZXIoXG4gICAgcHJpbWl0aXZlVWlkOiBQcmltaXRpdmVVSUQsXG4gICAgcmVuZGVyUGFzczogUmVuZGVyUGFzcyxcbiAgICB6V3JpdGU6IGJvb2xlYW4sXG4gICAgZGlzcGxheUlkeDogSW5kZXgsXG4gICAgb3B0aW9uczogeyBkZXB0aE9ubHk/OiBib29sZWFuOyBhbGxvd0VxdWFsRGVwdGg/OiBib29sZWFuIH0gPSB7fVxuICApIHtcbiAgICBpZiAocHJpbWl0aXZlVWlkID09PSAtMSkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBjb25zdCBwcmltaXRpdmUgPSBQcmltaXRpdmUuZ2V0UHJpbWl0aXZlKHByaW1pdGl2ZVVpZCk7XG4gICAgaWYgKHByaW1pdGl2ZSA9PSBudWxsKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGNvbnN0IG1hdGVyaWFsOiBNYXRlcmlhbCA9IHJlbmRlclBhc3MuZ2V0QXBwcm9wcmlhdGVNYXRlcmlhbChwcmltaXRpdmUpO1xuICAgIHRoaXMuX3NldHVwU2hhZGVyUHJvZ3JhbShtYXRlcmlhbCwgcHJpbWl0aXZlKTtcbiAgICBpZiAoaXNTa2lwRHJhd2luZyhtYXRlcmlhbCwgcHJpbWl0aXZlKSkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBjb25zdCBpc0RyYXduSW5EZXB0aFByZXBhc3MgPSBfaXNEcmF3bkluRGVwdGhQcmVwYXNzKG1hdGVyaWFsKTtcbiAgICBpZiAob3B0aW9ucy5kZXB0aE9ubHkgJiYgIWlzRHJhd25JbkRlcHRoUHJlcGFzcykge1xuICAgICAgLy8gVGhlIHByZXBhc3MgY2Fubm90IGRpc2NhcmQgKG9yIGFwcGx5IGEgcGVyLXNhbXBsZSBjb3ZlcmFnZSksIHNvIHRob3NlIHByaW1pdGl2ZXMga2VlcCB0aGVpciBub3JtYWwgZHJhd1xuICAgICAgLy8gYW5kIGRlcHRoIHdyaXRlLiBJbmNsdWRpbmcgdGhlbSB3b3VsZCBvY2NsdWRlIHRoZSBzdXJmYWNlcyBiZWhpbmQgdGhlIGRpc2NhcmRlZCBmcmFnbWVudHMuIE5vciBkb2VzIGl0XG4gICAgICAvLyBhcHBseSBhIG1hdGVyaWFsJ3MgZGVwdGggY29tcGFyZSBvciBhIGRpc2FibGVkIGRlcHRoIHdyaXRlOiB0aGUgcHJlcGFzcyB3cml0ZXMgZGVwdGggd2l0aCAnbGVzcy1lcXVhbCcuXG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGlmIChvcHRpb25zLmFsbG93RXF1YWxEZXB0aCAmJiAhaXNEcmF3bkluRGVwdGhQcmVwYXNzKSB7XG4gICAgICAvLyBObyBwcmVwYXNzIGRlcHRoIG9mIHRoaXMgcHJpbWl0aXZlIHRvIHBhc3M6IGl0IGtlZXBzIGl0cyBvd24gY29tcGFyZSwgYXMgd2l0aG91dCB0aGUgcHJlcGFzcy5cbiAgICAgIG9wdGlvbnMgPSBLRUVQX0RFUFRIX0NPTVBBUkU7XG4gICAgfVxuXG4gICAgY29uc3Qgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS53ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgY29uc3Qgd2VieHJTeXN0ZW0gPSB0aGlzLl9fZW5naW5lLl93ZWJYUlN5c3RlbUlmRW5hYmxlZDtcbiAgICBjb25zdCBjYW1lcmFTSUQgPSB0aGlzLl9fZ2V0QXBwcm9wcmlhdGVDYW1lcmFDb21wb25lbnRTSUQoXG4gICAgICByZW5kZXJQYXNzLFxuICAgICAgZGlzcGxheUlkeCBhcyAwIHwgMSxcbiAgICAgICh3ZWJ4clN5c3RlbT8uaXNXZWJYUk1vZGUgPz8gZmFsc2UpICYmIHJlbmRlclBhc3MuaXNWclJlbmRlcmluZ1xuICAgICk7XG5cbiAgICBjb25zdCBwcmltaXRpdmVJZHhIYXNNb3JwaCA9IFByaW1pdGl2ZS5nZXRQcmltaXRpdmVJZHhIYXNNb3JwaChwcmltaXRpdmUucHJpbWl0aXZlVWlkKSA/PyAwO1xuICAgIHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5zZXREcmF3UGFyYW1ldGVycyhcbiAgICAgIG1hdGVyaWFsLm1hdGVyaWFsU0lELFxuICAgICAgY2FtZXJhU0lELFxuICAgICAgcmVuZGVyUGFzcy5fZ2V0RWZmZWN0aXZlRW52aXJvbm1lbnQoKS5lbnZpcm9ubWVudFNJRCxcbiAgICAgIHByaW1pdGl2ZUlkeEhhc01vcnBoLFxuICAgICAgcHJpbWl0aXZlLnRhcmdldHMubGVuZ3RoXG4gICAgKTtcbiAgICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuZHJhdyhcbiAgICAgIHRoaXMuX19lbmdpbmUsXG4gICAgICBwcmltaXRpdmUsXG4gICAgICBtYXRlcmlhbCxcbiAgICAgIHJlbmRlclBhc3MsXG4gICAgICBjYW1lcmFTSUQsXG4gICAgICB6V3JpdGUsXG4gICAgICBkaXNwbGF5SWR4LFxuICAgICAgb3B0aW9uc1xuICAgICk7XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogRGV0ZXJtaW5lcyB0aGUgYXBwcm9wcmlhdGUgY2FtZXJhIGNvbXBvbmVudCBTSUQgZm9yIHRoZSBjdXJyZW50IHJlbmRlcmluZyBjb250ZXh0LlxuICAgKiBIYW5kbGVzIGJvdGggVlIgYW5kIG5vbi1WUiByZW5kZXJpbmcgc2NlbmFyaW9zLCBpbmNsdWRpbmcgbXVsdGktdmlldyBzdGVyZW8gcmVuZGVyaW5nLlxuICAgKlxuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFRoZSBjdXJyZW50IHJlbmRlciBwYXNzXG4gICAqIEBwYXJhbSBkaXNwbGF5SWR4IC0gRGlzcGxheSBpbmRleCBmb3Igc3RlcmVvIHJlbmRlcmluZyAoMCBmb3IgbGVmdCBleWUsIDEgZm9yIHJpZ2h0IGV5ZSlcbiAgICogQHBhcmFtIGlzVlJNYWluUGFzcyAtIFdoZXRoZXIgdGhpcyBpcyBhIFZSIG1haW4gcmVuZGVyaW5nIHBhc3NcbiAgICogQHJldHVybnMgVGhlIGNvbXBvbmVudCBTSUQgb2YgdGhlIGFwcHJvcHJpYXRlIGNhbWVyYSwgb3IgLTEgaWYgbm8gY2FtZXJhIGlzIGF2YWlsYWJsZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldEFwcHJvcHJpYXRlQ2FtZXJhQ29tcG9uZW50U0lEKHJlbmRlclBhc3M6IFJlbmRlclBhc3MsIGRpc3BsYXlJZHg6IDAgfCAxLCBpc1ZSTWFpblBhc3M6IGJvb2xlYW4pOiBudW1iZXIge1xuICAgIGlmIChpc1ZSTWFpblBhc3MpIHtcbiAgICAgIGNvbnN0IHdlYnhyU3lzdGVtID0gdGhpcy5fX2VuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ7XG4gICAgICBsZXQgY2FtZXJhQ29tcG9uZW50U2lkID0gLTE7XG4gICAgICBpZiAod2VieHJTeXN0ZW0/LmlzV2ViWFJNb2RlKSB7XG4gICAgICAgIGlmICh3ZWJ4clN5c3RlbS5pc011bHRpVmlldygpKSB7XG4gICAgICAgICAgY2FtZXJhQ29tcG9uZW50U2lkID0gd2VieHJTeXN0ZW0uX2dldENhbWVyYUNvbXBvbmVudFNJREF0KDApO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIGNhbWVyYUNvbXBvbmVudFNpZCA9IHdlYnhyU3lzdGVtLl9nZXRDYW1lcmFDb21wb25lbnRTSURBdChkaXNwbGF5SWR4KTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgcmV0dXJuIGNhbWVyYUNvbXBvbmVudFNpZDtcbiAgICB9XG4gICAgLy8gTm9uLVZSIFJlbmRlcmluZ1xuICAgIGxldCBjYW1lcmFDb21wb25lbnQgPSByZW5kZXJQYXNzLmNhbWVyYUNvbXBvbmVudDtcbiAgICBpZiAoY2FtZXJhQ29tcG9uZW50ID09IG51bGwpIHtcbiAgICAgIC8vIGlmIHRoZSByZW5kZXJQYXNzIGhhcyBubyBjYW1lcmFDb21wb25lbnQsIHRyeSB0byBnZXQgdGhlIGN1cnJlbnQgY2FtZXJhQ29tcG9uZW50XG4gICAgICBjYW1lcmFDb21wb25lbnQgPSB0aGlzLl9fZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50KFxuICAgICAgICBDYW1lcmFDb21wb25lbnQsXG4gICAgICAgIENhbWVyYUNvbXBvbmVudC5nZXRDdXJyZW50KHRoaXMuX19lbmdpbmUpXG4gICAgICApIGFzIENhbWVyYUNvbXBvbmVudDtcbiAgICB9XG4gICAgaWYgKGNhbWVyYUNvbXBvbmVudCkge1xuICAgICAgcmV0dXJuIGNhbWVyYUNvbXBvbmVudC5jb21wb25lbnRTSUQ7XG4gICAgfVxuICAgIHJldHVybiAtMTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZXN0cm95cyBhbGwgR1BVIHJlc291cmNlcyBoZWxkIGJ5IHRoaXMgc3RyYXRlZ3kuXG4gICAqIFNob3VsZCBiZSBjYWxsZWQgd2hlbiB0aGUgZW5naW5lIGlzIGJlaW5nIGRlc3Ryb3llZC5cbiAgICovXG4gIGRlc3Ryb3koKTogdm9pZCB7XG4gICAgdGhpcy5fX3N0b3JhZ2UuZGVzdHJveSgpO1xuICAgIHRoaXMuX19lbmdpbmUud2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5Ll9kZXN0cm95R3B1Q3VsbGluZygpO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUEsU0FBUywwQkFBMEI7QUFDbkMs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QUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVdRTSxHQUFtQyxZQUF3QixZQUFtQixjQUErQjtBQUNuSCxRQUFJLGNBQWM7QUFDaEIsWUFBTSxjQUFjLEtBQUtOLEVBQVM7QUFDbEMsVUFBSSxxQkFBcUI7QUFDekIsVUFBSSwyQ0FBYSxhQUFhO0FBQzVCLFlBQUksWUFBWSxZQUFZLEdBQUc7QUFDN0IsK0JBQXFCLFlBQVkseUJBQXlCLENBQUM7QUFBQSxRQUM3RCxPQUFPO0FBQ0wsK0JBQXFCLFlBQVkseUJBQXlCLFVBQVU7QUFBQSxRQUN0RTtBQUFBLE1BQ0Y7QUFDQSxhQUFPO0FBQUEsSUFDVDtBQUVBLFFBQUksa0JBQWtCLFdBQVc7QUFDakMsUUFBSSxtQkFBbUIsTUFBTTtBQUUzQix3QkFBa0IsS0FBS0EsRUFBUyxvQkFBb0I7QUFBQSxRQUNsRDtBQUFBLFFBQ0EsZ0JBQWdCLFdBQVcsS0FBS0EsQ0FBUTtBQUFBLE1BQzFDO0FBQUEsSUFDRjtBQUNBLFFBQUksaUJBQWlCO0FBQ25CLGFBQU8sZ0JBQWdCO0FBQUEsSUFDekI7QUFDQSxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxVQUFnQjtBQUNkLFNBQUtDLEdBQVUsUUFBUTtBQUN2QixTQUFLRCxFQUFTLHlCQUF5QixtQkFBbUI7QUFBQSxFQUM1RDtBQUNGOyIsCiAgIm5hbWVzIjogWyJfX2xhc3RNYXRlcmlhbHNVcGRhdGVDb3VudCIsICJfX2xhc3RMaWdodENsdXN0ZXJEYXRhVmVyc2lvbiIsICJfX2xhc3RMaWdodENvbXBvbmVudHNVcGRhdGVDb3VudCIsICJfX2xhc3RHcHVJbnN0YW5jZURhdGFWZXJzaW9uIiwgIl9fbGFzdFRyYW5zZm9ybUNvbXBvbmVudHNVcGRhdGVDb3VudCIsICJfX2xhc3RTY2VuZUdyYXBoQ29tcG9uZW50c1VwZGF0ZUNvdW50IiwgIl9fbGFzdENhbWVyYUNvbXBvbmVudHNVcGRhdGVDb3VudCIsICJfX2xhc3RDYW1lcmFDb250cm9sbGVyQ29tcG9uZW50c1VwZGF0ZUNvdW50IiwgIl9fbGFzdEJsZW5kU2hhcGVDb21wb25lbnRzVXBkYXRlQ291bnRGb3JXZWlnaHRzIiwgIl9fbGFzdE1vcnBoTWF4SW5kZXgiLCAiX19jb3VudE9mQmxlbmRTaGFwZUNvbXBvbmVudHMiLCAiX19yZXBvcnRlZFNhbXBsZXJMaW1pdE1hdGVyaWFscyIsICJfX2lzU2FtcGxlckxpbWl0U2tpcEluUGFzcyIsICJfX2VuZ2luZSIsICJfX3N0b3JhZ2UiLCAiX19zZXR1cFNoYWRlclByb2dyYW1Gb3JNZXNoQ29tcG9uZW50IiwgIl9faXNPdmVyU2FtcGxlckxpbWl0IiwgIl9fcmVuZGVyV2l0aG91dEJ1ZmZlcnMiLCAiX19pc0RlcHRoUHJlcGFzc0F2YWlsYWJsZSIsICJfX2dldEFwcHJvcHJpYXRlQ2FtZXJhQ29tcG9uZW50U0lEIiwgIl9faGFzT3BhcXVlT3JkZXJEZXBlbmRlbnREcmF3Il0KfQo=
