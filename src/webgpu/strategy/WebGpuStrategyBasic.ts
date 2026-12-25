import { AnimationComponent } from '../../foundation/components/Animation/AnimationComponent';
import { BlendShapeComponent } from '../../foundation/components/BlendShape/BlendShapeComponent';
import { CameraComponent } from '../../foundation/components/Camera/CameraComponent';
import { _getCameraControllerUpdateCount } from '../../foundation/components/CameraController/CameraControllerUpdateCount';
import { LightComponent } from '../../foundation/components/Light/LightComponent';
import { MeshComponent } from '../../foundation/components/Mesh/MeshComponent';
import { SceneGraphComponent } from '../../foundation/components/SceneGraph/SceneGraphComponent';
import { TransformComponent } from '../../foundation/components/Transform/TransformComponent';
import { AlphaMode } from '../../foundation/definitions/AlphaMode';
import type {
  getShaderPropertyFuncOfGlobalDataRepository,
  getShaderPropertyFuncOfMaterial,
} from '../../foundation/definitions/ShaderSemantics';
import { ShaderType, type ShaderTypeEnum } from '../../foundation/definitions/ShaderType';
import { Primitive } from '../../foundation/geometry/Primitive';
import type { Material } from '../../foundation/materials/core/Material';
import {
  _isColorWriteMaskFull,
  _isDrawOrderIndependent,
  type MaterialRenderState,
} from '../../foundation/materials/core/MaterialRenderState';
import { Logger } from '../../foundation/misc/Logger';
import type { CGAPIStrategy } from '../../foundation/renderer/CGAPIStrategy';
import { isSkipDrawing } from '../../foundation/renderer/RenderingCommonMethods';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { RenderPassPart } from '../../foundation/renderer/RenderPassPart';
import type { Engine } from '../../foundation/system/Engine';
import type { Count, Index, PrimitiveUID } from '../../types/CommonTypes';
import { getWgslGlobalPropertyAccessor, getWgslMaterialPropertyAccessor } from '../buffers/ShaderPropertyAccessorWGSL';
import { _createWebGpuShaderProgram } from '../pipelines/WebGpuShaderProgramBuilder';
import {
  getMorphedPositionGetter,
  getVertexShaderMethodDefinitions_storageBuffer,
} from '../pipelines/WebGpuVertexShaderDefinitions';
import { WebGpuStrategyStorage } from './WebGpuStrategyStorage';

/**
 * Basic WebGPU rendering strategy implementation that handles mesh rendering,
 * storage buffer management, and shader program setup for WebGPU-based rendering pipeline.
 *
 * This class provides a complete rendering solution using WebGPU API, including:
 * - Storage buffer management for efficient GPU data transfer
 * - Shader program compilation and setup
 * - Morph target and blend shape handling
 * - Camera and transform matrix updates
 * - Render pass execution with proper primitive sorting
 *
 * @example
 * ```typescript
 * const strategy = WebGpuStrategyBasic.getInstance();
 * strategy.prerender();
 * strategy.common_$render(primitiveUids, renderPass, tickCount);
 * ```
 */
/**
 * Whether a material's state is one the depth prepass draws: it writes depth, compares with `'less'` or
 * `'less-equal'`, uses no stencil (the prepass would write depth where the stencil test fails), and writes every color
 * channel. A render pass with an opaque draw that uses the stencil or does not write every channel runs no prepass at
 * all (`__hasOpaqueOrderDependentDraw`).
 *
 * The other opaque draws (other depth compares, no depth writes, discards) keep their own depth state in the color
 * pass and see the prepass depth of the draws after them too, so they may pass or fail differently than without the
 * prepass. As every opaque draw of the pass writes every channel, that changes no color: wherever the prepass depth of
 * a later draw decides, that draw is nearer and writes every channel over them later (the opaque queue does not blend).
 * @internal Exported for the tests
 */
export function _isDepthPrepassCompatible(renderState: MaterialRenderState): boolean {
  return _isDrawOrderIndependent(renderState) && _isColorWriteMaskFull(renderState);
}

/**
 * Whether a material is drawn in the depth prepass. Masked, alpha-to-coverage and wireframe materials discard
 * fragments (or apply a per-sample coverage), which the prepass cannot, and materials whose depth state is not the
 * prepass's keep their own. Only these materials compare with `'less-equal'` in the color pass after the prepass.
 * @internal Exported for the tests
 */
export function _isDrawnInDepthPrepass(material: Material): boolean {
  return (
    material.alphaMode !== AlphaMode.Mask &&
    !material.renderState.alphaToCoverage &&
    !material.isShaderDefine('RN_USE_WIREFRAME') &&
    _isDepthPrepassCompatible(material.renderState)
  );
}

/** The draw options of a color pass draw that keeps the material's depth compare. */
const KEEP_DEPTH_COMPARE: { depthOnly?: boolean; allowEqualDepth?: boolean } = {};

export class WebGpuStrategyBasic implements CGAPIStrategy {
  private __engine: Engine;

  private __lastMaterialsUpdateCount = -1;
  private __lastLightClusterDataVersion = -1;
  private __lastLightComponentsUpdateCount = -1;
  private __lastGpuInstanceDataVersion = -1;
  private __lastTransformComponentsUpdateCount = -1;
  private __lastSceneGraphComponentsUpdateCount = -1;
  private __lastCameraComponentsUpdateCount = -1;
  private __lastCameraControllerComponentsUpdateCount = -1;

  private __lastBlendShapeComponentsUpdateCountForWeights = -1;
  private __lastMorphMaxIndex = -1;
  private __countOfBlendShapeComponents = -1;

  private __storage: WebGpuStrategyStorage;
  /** The materials (type and sampler assignment) whose sampler count over the device limit was reported. */
  private __reportedSamplerLimitMaterials = new Set<string>();
  /**
   * Whether a material of the pass being recorded was skipped for its sampler count. Binding fewer distinct samplers
   * makes it drawable again, so such a pass stays armed even when it drew nothing.
   */
  private __isSamplerLimitSkipInPass = false;

  private constructor(engine: Engine) {
    this.__engine = engine;
    this.__storage = new WebGpuStrategyStorage(engine);
  }

  /**
   * Gets the singleton instance of WebGpuStrategyBasic.
   * Creates a new instance if none exists.
   *
   * @returns The singleton instance of WebGpuStrategyBasic
   */
  static init(engine: Engine) {
    return new WebGpuStrategyBasic(engine);
  }

  /**
   * Generates vertex shader method definitions for storage buffer access.
   * These methods provide standardized access to transform matrices, visibility flags,
   * and morphing functionality in vertex shaders.
   *
   * @returns WGSL shader code containing helper functions for storage buffer access
   */
  static getVertexShaderMethodDefinitions_storageBuffer(engine: Engine, shaderType: ShaderTypeEnum) {
    return getVertexShaderMethodDefinitions_storageBuffer(engine, shaderType);
  }

  /**
   * Loads and prepares a mesh component for rendering.
   * Sets up vertex buffer objects (VBO) and vertex array objects (VAO) if not already done.
   *
   * @param meshComponent - The mesh component to load
   * @returns True if the mesh was successfully loaded, false if the mesh is null
   */
  $load(meshComponent: MeshComponent): boolean {
    const mesh = meshComponent.mesh;
    if (mesh == null) {
      return false;
    }

    // setup VBO and VAO
    if (!mesh.isSetUpDone()) {
      mesh._updateVBOAndVAO();
    }

    return true;
  }

  /**
   * Performs common loading operations required for the WebGPU strategy.
   * Initializes morph target arrays and updates blend shape storage buffers when needed.
   */
  common_$load(): void {
    this.__storage.initMorphUniformBuffers();
  }

  /**
   * Sets up shader programs for all primitives in the given mesh component.
   * Iterates through all primitives and ensures their materials have proper shader programs.
   *
   * @param meshComponent - The mesh component containing primitives to setup
   */
  private __setupShaderProgramForMeshComponent(meshComponent: MeshComponent) {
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
  private _setupShaderProgram(material: Material, primitive: Primitive) {
    if (material == null || !this._needsShaderProgramSetup(material, primitive)) {
      return;
    }

    try {
      this.setupShaderForMaterial(
        material,
        primitive,
        getVertexShaderMethodDefinitions_storageBuffer(this.__engine, ShaderType.VertexShader),
        getVertexShaderMethodDefinitions_storageBuffer(this.__engine, ShaderType.PixelShader),
        getWgslGlobalPropertyAccessor,
        getWgslMaterialPropertyAccessor,
        getMorphedPositionGetter(this.__engine)
      );
      primitive._backupMaterial();
    } catch (e) {
      Logger.default.error(e as string);
      primitive._restoreMaterial();
      // The restored material may have been rebound since it was set up, so it goes through the same checks: its
      // programs built with another sampler assignment are dropped, and it is skipped over the sampler limit.
      const restoredMaterial = primitive.material;
      if (!this._needsShaderProgramSetup(restoredMaterial, primitive)) {
        return;
      }
      this.setupShaderForMaterial(
        restoredMaterial,
        primitive,
        getVertexShaderMethodDefinitions_storageBuffer(this.__engine, ShaderType.VertexShader),
        getVertexShaderMethodDefinitions_storageBuffer(this.__engine, ShaderType.PixelShader),
        getWgslGlobalPropertyAccessor,
        getWgslMaterialPropertyAccessor,
        getMorphedPositionGetter(this.__engine)
      );
    }
  }

  /**
   * Returns whether the shader program of the material must be set up for the primitive: it has none, or the bound
   * samplers changed which textures share a sampler binding (the WGSL declares them), unless the material binds more
   * samplers than the device allows. No program is then set up, so the material is not drawn (`isSkipDrawing`).
   * @internal
   */
  _needsShaderProgramSetup(material: Material, primitive: Primitive): boolean {
    // Checked before the readiness of the primitive: the key is the material's, so the programs of every primitive
    // built with the previous assignment are dropped before a program built with the new one records it.
    const builtKey = material._shaderSamplerAssignmentKey;
    if (builtKey !== undefined && builtKey !== material._getSamplerAssignment().key) {
      material.makeShadersInvalidate();
      material._shaderSamplerAssignmentKey = undefined;
    }
    if (material.isShaderProgramReady(primitive)) {
      return false;
    }
    if (this.__isOverSamplerLimit(material)) {
      this.__isSamplerLimitSkipInPass = true;
      return false;
    }
    return true;
  }

  /**
   * Returns whether the material binds more distinct samplers than a shader stage can read, and logs an error, once
   * per material type and sampler assignment, when it does. Its bind group layout would be invalid, which invalidates
   * the command buffer that draws it.
   */
  private __isOverSamplerLimit(material: Material): boolean {
    const assignment = material._getSamplerAssignment();
    const max = this.__engine.webGpuResourceRepository.getMaxSamplersPerShaderStage();
    if (assignment.count <= max) {
      return false;
    }
    // The variant name (materialTypeName) includes every parameter; the schema name is the one users know.
    const typeName = material._materialType?.name ?? material.materialTypeName;
    const key = `${material.materialTypeName}|${assignment.key}`;
    if (!this.__reportedSamplerLimitMaterials.has(key)) {
      this.__reportedSamplerLimitMaterials.add(key);
      this.__engine.logger.error(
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
  public setupShaderForMaterial(
    material: Material,
    primitive: Primitive,
    vertexShaderMethodDefinitionsForVertexShader: string,
    vertexShaderMethodDefinitionsForPixelShader: string,
    propertySetterOfGlobalDataRepository: getShaderPropertyFuncOfGlobalDataRepository,
    propertySetterOfMaterial: getShaderPropertyFuncOfMaterial,
    morphedPositionGetter: string
  ): void {
    const programUid = _createWebGpuShaderProgram(
      this.__engine,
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
  prerender(): void {
    // Re-upload the GPU instance data when any of its sources changed. The light cluster system writes the
    // all-light list and the cluster tables into the same storage buffer, so its `dataVersion` is compared here
    // like the component update counts.
    if (
      AnimationComponent.getIsAnimating(this.__engine) ||
      TransformComponent.getUpdateCount(this.__engine) !== this.__lastTransformComponentsUpdateCount ||
      SceneGraphComponent.getUpdateCount(this.__engine) !== this.__lastSceneGraphComponentsUpdateCount ||
      CameraComponent.getCurrentCameraUpdateCount(this.__engine) !== this.__lastCameraComponentsUpdateCount ||
      _getCameraControllerUpdateCount(this.__engine) !== this.__lastCameraControllerComponentsUpdateCount ||
      this.__engine.materialRepository.stateVersion !== this.__lastMaterialsUpdateCount ||
      this.__engine.lightClusterSystem.dataVersion !== this.__lastLightClusterDataVersion ||
      LightComponent.getUpdateCount(this.__engine) !== this.__lastLightComponentsUpdateCount ||
      this.__engine._gpuInstanceDataVersion !== this.__lastGpuInstanceDataVersion
    ) {
      const isStorageBufferRecreated = this.__storage.createAndUpdateStorageBuffer();
      // The GPU culling reads the transforms and the visibility of the instances from the GPU instance data.
      this.__engine.webGpuResourceRepository._markGpuCullingInputsDirty();
      // The compute shaders rebuild the light clusters when their inputs changed, and after a new storage buffer was
      // created from the CPU data (which does not contain the clusters built on the GPU).
      // The order matters: the build dispatches must be recorded after the uploads, so that they overwrite the
      // (stale or zeroed) cluster regions of the CPU data.
      const lightClusterDataVersion = this.__engine.lightClusterSystem.dataVersion;
      this.__storage.updateLightClusters(lightClusterDataVersion, isStorageBufferRecreated);
      this.__lastTransformComponentsUpdateCount = TransformComponent.getUpdateCount(this.__engine);
      this.__lastSceneGraphComponentsUpdateCount = SceneGraphComponent.getUpdateCount(this.__engine);
      this.__lastCameraComponentsUpdateCount = CameraComponent.getCurrentCameraUpdateCount(this.__engine);
      this.__lastCameraControllerComponentsUpdateCount = _getCameraControllerUpdateCount(this.__engine);
      this.__lastMaterialsUpdateCount = this.__engine.materialRepository.stateVersion;
      this.__lastLightClusterDataVersion = this.__engine.lightClusterSystem.dataVersion;
      this.__lastLightComponentsUpdateCount = LightComponent.getUpdateCount(this.__engine);
      this.__lastGpuInstanceDataVersion = this.__engine._gpuInstanceDataVersion;
    }

    const morphMaxIndex = Primitive.getPrimitiveCountHasMorph();
    if (morphMaxIndex !== this.__lastMorphMaxIndex) {
      this.__storage.createOrUpdateStorageBlendShapeBuffer();
      this.__lastMorphMaxIndex = morphMaxIndex;
      // The vertex deformation of the GPU culling reads the morph targets.
      this.__engine.webGpuResourceRepository._markGpuCullingInputsDirty();
    }

    if (
      BlendShapeComponent.updateCount !== this.__lastBlendShapeComponentsUpdateCountForWeights ||
      BlendShapeComponent.getCountOfBlendShapeComponents(this.__engine) !== this.__countOfBlendShapeComponents
    ) {
      this.__storage.updateMorphWeightsUniformBuffer();
      // The vertex deformation of the GPU culling reads the blend shape weights.
      this.__engine.webGpuResourceRepository._markGpuCullingInputsDirty();
      this.__lastBlendShapeComponentsUpdateCountForWeights = BlendShapeComponent.updateCount;
      this.__countOfBlendShapeComponents = BlendShapeComponent.getCountOfBlendShapeComponents(this.__engine);
      this.__engine.materialRepository._makeShaderInvalidateToMorphMaterials();
    } else {
      this.__storage.settlePreviousMorphWeights();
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
  common_$render(
    primitiveUids: PrimitiveUID[],
    renderPass: RenderPass,
    _renderPassTickCount: Count,
    displayIdx: Index,
    part?: RenderPassPart
  ): boolean {
    if (renderPass.isBufferLessRenderingMode()) {
      // Reported as rendered even when the material cannot be drawn: the pass still opens its attachments (clear,
      // MSAA resolve) when its bundle is finished, and stays armed for a material set later with setMaterial.
      this.__renderWithoutBuffers(renderPass, displayIdx);
      return true;
    }

    this.__isSamplerLimitSkipInPass = false;
    let renderedSomething = false;
    const isZWrite = renderPass.isDepthTest && renderPass.depthWriteMask;
    const isOpaquePartRendered = part !== 'blend';
    const isBlendPartRendered = part !== 'opaque';
    const useDepthPrepass = isOpaquePartRendered && this.__isDepthPrepassAvailable(primitiveUids, renderPass);
    // Draw the opaque primitives depth-only first, so the color pass can reject hidden fragments before shading.
    if (useDepthPrepass) {
      for (let i = renderPass._lastOpaqueIndex; i >= 0; i--) {
        this.renderInner(primitiveUids[i], renderPass, true, displayIdx, { depthOnly: true });
      }
    }
    // For opaque primitives
    if (isOpaquePartRendered && renderPass._toRenderOpaquePrimitives) {
      for (let i = renderPass._lastOpaqueIndex; i >= 0; i--) {
        // Drawing from the nearest object
        const primitiveUid = primitiveUids[i];
        const rendered = this.renderInner(primitiveUid, renderPass, isZWrite, displayIdx, {
          allowEqualDepth: useDepthPrepass,
        });
        renderedSomething ||= rendered;
      }
    }

    // For translucent primitives
    if (isOpaquePartRendered && renderPass._toRenderTranslucentPrimitives) {
      // Draw Translucent primitives
      for (let i = renderPass._lastOpaqueIndex + 1; i <= renderPass._lastTranslucentIndex; i++) {
        const primitiveUid = primitiveUids[i];
        const rendered = this.renderInner(primitiveUid, renderPass, isZWrite, displayIdx);
        renderedSomething ||= rendered;
      }
    }

    if (isBlendPartRendered && renderPass._toRenderBlendWithZWritePrimitives) {
      // Draw Blend primitives with ZWrite
      for (let i = renderPass._lastTranslucentIndex + 1; i <= renderPass._lastBlendWithZWriteIndex; i++) {
        const primitiveUid = primitiveUids[i];
        const rendered = this.renderInner(primitiveUid, renderPass, isZWrite, displayIdx);
        renderedSomething ||= rendered;
      }
    }

    if (isBlendPartRendered && renderPass._toRenderBlendWithoutZWritePrimitives) {
      // Draw Blend primitives without ZWrite
      for (let i = renderPass._lastBlendWithZWriteIndex + 1; i <= renderPass._lastBlendWithoutZWriteIndex; i++) {
        const primitiveUid = primitiveUids[i];
        const rendered = this.renderInner(primitiveUid, renderPass, false, displayIdx);
        renderedSomething ||= rendered;
      }
    }

    // A pass that reports nothing is not recorded again (WebGpuFrameRenderer), so a pass whose materials were skipped
    // for their sampler count stays armed: a texture binding change re-records it.
    return renderedSomething || this.__isSamplerLimitSkipInPass;
  }

  /**
   * Renders primitives without using vertex/index buffers.
   * This is used for special rendering modes like full-screen effects or procedural geometry.
   *
   * @param renderPass - The render pass containing the material and rendering configuration
   * @param displayIdx - The index of the display to render to (the eye in stereo VR)
   * @returns False when the material cannot be drawn (see `isSkipDrawing`) and no draw was recorded
   */
  private __renderWithoutBuffers(renderPass: RenderPass, displayIdx: Index): boolean {
    const material = renderPass.material!;
    const primitive = renderPass._dummyPrimitiveForBufferLessRendering;
    this._setupShaderProgram(material, primitive);
    if (isSkipDrawing(material, primitive)) {
      return false;
    }

    const webGpuResourceRepository = this.__engine.webGpuResourceRepository;
    const webxrSystem = this.__engine._webXRSystemIfEnabled;
    // The pass is recorded into the render bundle of this display, so a stereo VR pass has to
    // read the camera of the same eye. Using display 0 for every eye drew the background (and
    // the raymarching SDF) of the left eye into the right eye as well.
    const isVRMainPass = (webxrSystem?.isWebXRMode ?? false) && renderPass.isVrRendering;
    const cameraSID = this.__getAppropriateCameraComponentSID(renderPass, displayIdx as 0 | 1, isVRMainPass);
    webGpuResourceRepository.setDrawParameters(
      material.materialSID,
      cameraSID,
      renderPass._getEffectiveEnvironment().environmentSID,
      0,
      0
    );
    // A buffer-less draw has no render queue, so it applies the blend opt-in of depth writes itself.
    const isZWrite = renderPass.isDepthTest && renderPass.depthWriteMask && material._isQueueDepthWritable();
    webGpuResourceRepository.draw(this.__engine, primitive, material, renderPass, cameraSID, isZWrite, displayIdx);
    return true;
  }

  /**
   * Whether the depth prepass can run for the render pass: it must be enabled, draw the scene itself (render passes
   * with a material override such as shadow maps and post effects are excluded), write depth, and draw no opaque
   * primitive that uses the stencil or does not write every color channel.
   */
  private __isDepthPrepassAvailable(primitiveUids: PrimitiveUID[], renderPass: RenderPass) {
    const framebuffer = renderPass.getFramebuffer();
    return (
      this.__engine.config.isDepthPrepassEnabled &&
      renderPass.material == null &&
      renderPass.isDepthTest &&
      renderPass.depthWriteMask &&
      (framebuffer == null || framebuffer.depthAttachment != null) &&
      renderPass._toRenderOpaquePrimitives &&
      renderPass._lastOpaqueIndex >= 0 &&
      !this.__hasOpaqueOrderDependentDraw(primitiveUids, renderPass)
    );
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
  private __hasOpaqueOrderDependentDraw(primitiveUids: PrimitiveUID[], renderPass: RenderPass): boolean {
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
  renderInner(
    primitiveUid: PrimitiveUID,
    renderPass: RenderPass,
    zWrite: boolean,
    displayIdx: Index,
    options: { depthOnly?: boolean; allowEqualDepth?: boolean } = {}
  ) {
    if (primitiveUid === -1) {
      return false;
    }
    const primitive = Primitive.getPrimitive(primitiveUid);
    if (primitive == null) {
      return false;
    }
    const material: Material = renderPass.getAppropriateMaterial(primitive);
    this._setupShaderProgram(material, primitive);
    if (isSkipDrawing(material, primitive)) {
      return false;
    }
    const isDrawnInDepthPrepass = _isDrawnInDepthPrepass(material);
    if (options.depthOnly && !isDrawnInDepthPrepass) {
      // The prepass cannot discard (or apply a per-sample coverage), so those primitives keep their normal draw
      // and depth write. Including them would occlude the surfaces behind the discarded fragments. Nor does it
      // apply a material's depth compare or a disabled depth write: the prepass writes depth with 'less-equal'.
      return false;
    }
    if (options.allowEqualDepth && !isDrawnInDepthPrepass) {
      // No prepass depth of this primitive to pass: it keeps its own compare, as without the prepass.
      options = KEEP_DEPTH_COMPARE;
    }

    const webGpuResourceRepository = this.__engine.webGpuResourceRepository;
    const webxrSystem = this.__engine._webXRSystemIfEnabled;
    const cameraSID = this.__getAppropriateCameraComponentSID(
      renderPass,
      displayIdx as 0 | 1,
      (webxrSystem?.isWebXRMode ?? false) && renderPass.isVrRendering
    );

    const primitiveIdxHasMorph = Primitive.getPrimitiveIdxHasMorph(primitive.primitiveUid) ?? 0;
    webGpuResourceRepository.setDrawParameters(
      material.materialSID,
      cameraSID,
      renderPass._getEffectiveEnvironment().environmentSID,
      primitiveIdxHasMorph,
      primitive.targets.length
    );
    webGpuResourceRepository.draw(
      this.__engine,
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
  private __getAppropriateCameraComponentSID(renderPass: RenderPass, displayIdx: 0 | 1, isVRMainPass: boolean): number {
    if (isVRMainPass) {
      const webxrSystem = this.__engine._webXRSystemIfEnabled;
      let cameraComponentSid = -1;
      if (webxrSystem?.isWebXRMode) {
        if (webxrSystem.isMultiView()) {
          cameraComponentSid = webxrSystem._getCameraComponentSIDAt(0);
        } else {
          cameraComponentSid = webxrSystem._getCameraComponentSIDAt(displayIdx);
        }
      }
      return cameraComponentSid;
    }
    // Non-VR Rendering
    let cameraComponent = renderPass.cameraComponent;
    if (cameraComponent == null) {
      // if the renderPass has no cameraComponent, try to get the current cameraComponent
      cameraComponent = this.__engine.componentRepository.getComponent(
        CameraComponent,
        CameraComponent.getCurrent(this.__engine)
      ) as CameraComponent;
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
  destroy(): void {
    this.__storage.destroy();
    this.__engine.webGpuResourceRepository._destroyGpuCulling();
  }
}
