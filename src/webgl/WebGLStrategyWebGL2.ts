import { AnimationComponent } from '../foundation/components/Animation/AnimationComponent';
import { CameraComponent } from '../foundation/components/Camera/CameraComponent';
import { _getCameraControllerUpdateCount } from '../foundation/components/CameraController/CameraControllerUpdateCount';
import { LightComponent } from '../foundation/components/Light/LightComponent';
import { MeshComponent } from '../foundation/components/Mesh/MeshComponent';
import { MeshRendererComponent } from '../foundation/components/MeshRenderer/MeshRendererComponent';
import { SceneGraphComponent } from '../foundation/components/SceneGraph/SceneGraphComponent';
import { TransformComponent } from '../foundation/components/Transform/TransformComponent';
import { ShaderType } from '../foundation/definitions/ShaderType';
import { VertexAttribute } from '../foundation/definitions/VertexAttribute';
import type { Mesh } from '../foundation/geometry/Mesh';
import { Primitive } from '../foundation/geometry/Primitive';
import type { Material } from '../foundation/materials/core/Material';
import type { Vector2 } from '../foundation/math/Vector2';
import { CGAPIResourceRepository } from '../foundation/renderer/CGAPIResourceRepository';
import type { CGAPIStrategy } from '../foundation/renderer/CGAPIStrategy';
import { isSkipDrawing } from '../foundation/renderer/RenderingCommonMethods';
import type { RenderPass } from '../foundation/renderer/RenderPass';
import type { Engine } from '../foundation/system/Engine';
import type { CGAPIResourceHandle, Count, Index, PrimitiveUID, WebGLResourceHandle } from '../types/CommonTypes';
import { getGlslComponentDataAccessors } from './ComponentDataAccessorGLSL';
import {
  type DeferredMultiDraw,
  getMultiDrawStateKeyId,
  getPrimitiveMeshRendererFingerPrintId,
  type MultiDrawRunPlan,
  planMultiDrawRunsInto,
} from './MultiDraw';
import { getGlslGlobalPropertyAccessor, getGlslMaterialPropertyAccessor } from './ShaderPropertyAccessorGLSL';
import type { RenderingArgWebGL } from './types/CommonTypes';
import type { WebGLContextWrapper } from './WebGLContextWrapper';
import {
  _setMaterialParametersToGpuWebGL,
  _setMaterialParametersToGpuWebGLWithoutInternalSetting,
  _setupMaterialUniformLocations,
} from './WebGLMaterialParameters';
import { WebGLMorphUniformBuffers } from './WebGLMorphUniformBuffers';
import { _createWebGLShaderProgram, _createWebGLShaderProgramFromSources } from './WebGLShaderProgramBuilder';
import type { ShaderSources, WebGLStrategy } from './WebGLStrategy';
import WebGLStrategyCommonMethod, { setupShaderProgram } from './WebGLStrategyCommonMethod';
import { WebGLStrategyDataUploader } from './WebGLStrategyDataUploader';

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
  private __morphUniformBuffers: WebGLMorphUniformBuffers;
  private __lastShader: CGAPIResourceHandle = CGAPIResourceRepository.InvalidCGAPIResourceUid;
  private __lastMaterial?: WeakRef<Material>;
  private __lastMaterialStateVersion = -1;
  private __shaderProgram?: WebGLProgram;
  private __lastRenderPassTickCount = -1;
  /** Reused numeric run plan of the current bucket (no per-frame allocation). */
  private __runPlan: MultiDrawRunPlan = {
    starts: new Int32Array(0),
    counts: new Int32Array(0),
    keys: new Int32Array(0),
    count: 0,
  };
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
      this.__lastShader = CGAPIResourceRepository.InvalidCGAPIResourceUid;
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
      this.__renderWithoutBuffers(gl, renderPass, isVRMainPass);
      gl.depthMask(true);
      return true;
    }

    this.__uploader.uploadInstanceTables(primitiveUids, renderPass, primitives);

    let renderedSomething = false;

    // For opaque primitives
    if (renderPass._toRenderOpaquePrimitives) {
      if (!renderPass.depthWriteMask) {
        gl.depthMask(false);
      }
      // Drawing from the nearest object
      renderedSomething =
        this.__renderBucket(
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
        this.__renderBucket(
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
        this.__renderBucket(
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
      gl.depthMask(false);

      // Draw Blend primitives without ZWrite
      renderedSomething =
        this.__renderBucket(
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

    // Draws leave their VAO bound (see __renderInner), so detach once per pass to keep the VAO state
    // isolated from external renderers (e.g. Effekseer) and from other passes.
    this.dettachVertexData(glw);

    this.__lastRenderPassTickCount = renderPassTickCount;

    // this.__webglResourceRepository.unbindTextureSamplers();

    return renderedSomething;
  }

  /**
   * Renders primitives without using vertex/index buffers.
   * This specialized rendering mode is used for certain types of procedural
   * or shader-generated geometry.
   *
   * @param gl - The WebGL 2.0 rendering context
   * @param renderPass - The render pass configuration
   * @param isVRMainPass - Whether this is a VR main rendering pass
   *
   * @remarks
   * This method handles buffer-less rendering by:
   * - Setting up the shader program and data texture binding
   * - Configuring component SIDs and VR state
   * - Setting material parameters directly
   * - Using drawArrays with the specified primitive mode and vertex count
   */
  private __renderWithoutBuffers(gl: WebGL2RenderingContext, renderPass: RenderPass, isVRMainPass: boolean) {
    // setup shader program
    const material: Material = renderPass.material!;
    const primitive: Primitive = renderPass._dummyPrimitiveForBufferLessRendering;
    setupShaderProgram(material, primitive, this);

    const shaderProgramUid = material.getShaderProgramUid(primitive);
    const shaderProgram = this.__engine.webglResourceRepository.getWebGLResource(shaderProgramUid)! as WebGLProgram;
    gl.useProgram(shaderProgram);
    this.__lastShader = shaderProgramUid;

    // Bind DataTexture
    this.__uploader.bindDataTexture(gl, shaderProgram);

    this.__uploader.setCurrentComponentSIDsForEachPrimitive(gl, material, shaderProgram);

    // The regular draws loop over the eyes of a stereo VR pass themselves (the engine does not
    // split the pass for WebGL). The buffer-less pass has to do the same: drawing once with the
    // camera of display 0 gave the right eye the left eye's background (or none at all).
    const displayCount = WebGLStrategyCommonMethod.getDisplayCount(isVRMainPass, this.__engine._webXRSystemIfEnabled);

    WebGLStrategyCommonMethod.setWebGLParameters(this.__engine, material, gl);

    _setMaterialParametersToGpuWebGLWithoutInternalSetting(this.__engine, material, shaderProgram, true);

    if (renderPass.depthWriteMask) {
      gl.depthMask(true);
    } else {
      gl.depthMask(false);
    }

    // A buffer-less draw binds no vertex buffer, so the shader reads the generic value of the
    // materialSID attribute. Full-screen shaders (blur, luminance detection, tone mapping, ...)
    // look up their parameters in the data texture by materialSID, so it must be set for this
    // draw; otherwise they read another material's row (or an undefined value). The instance SID
    // lookup is unused by these shaders, but prerequisites still declares its uniforms, so keep
    // them defined as well.
    const glw = this.__engine.webglResourceRepository.currentWebGLContextWrapper;
    if (glw != null && this.__useMaterialSidAttribute(glw)) {
      // The default VAO has no enabled attribute arrays, so the generic values are used.
      gl.bindVertexArray(null);
      gl.vertexAttribI4ui(VertexAttribute.MaterialSid.getAttributeSlot(), material.materialSID, 0, 0, 0);
      gl.vertexAttribI4ui(VertexAttribute.Instance.getAttributeSlot(), 0, 0, 0, 0);
      this.__uploader.setInstanceRemapIdentity(gl, shaderProgram);
      this.__uploader.setInstanceSidDataTextureIndices(gl, shaderProgram);
    }

    for (let displayIdx = 0; displayIdx < displayCount; displayIdx++) {
      if (isVRMainPass) {
        WebGLStrategyCommonMethod.setVRViewport(this.__engine, renderPass, displayIdx);
      } else {
        this.__engine.webglResourceRepository.setViewport(this.__engine, renderPass.getViewport());
      }
      this.__uploader.setCurrentComponentSIDsForEachDisplayIdx(renderPass, displayIdx as 0 | 1, isVRMainPass);

      this.__uploader.uploadCurrentComponentSIDs(gl, shaderProgram);
      this.__uploader.uploadLightClusterView(gl, shaderProgram);

      if ((shaderProgram as any).vrState != null && isVRMainPass) {
        const vrState = this.__engine.globalDataRepository.getValue('vrState', 0) as Vector2;
        vrState._v[0] = 1;
        vrState._v[1] = displayCount > 1 ? displayIdx : 0;
        (shaderProgram as any)._gl.uniform2iv((shaderProgram as any).vrState, vrState._v);
      }

      gl.drawArrays(
        renderPass._primitiveModeForBufferLessRendering.index,
        0,
        renderPass._drawVertexNumberForBufferLessRendering
      );
    }
  }

  /** Whether the per-vertex materialSID / instanceBase attribute path is active. */
  private __useMaterialSidAttribute(glw: WebGLContextWrapper): boolean {
    return (
      this.__engine.config.isMultiDrawEnabled &&
      glw.webgl2ExtMD != null &&
      this.__engine.webglResourceRepository.instanceSidTable.isSupported
    );
  }

  /**
   * Binds the VAO variant matching the effective material and sets the generic
   * materialSID when the per-vertex materialSID buffer must not be used
   * (non-grouped primitives and render-pass material overrides).
   */
  private __bindMultiDrawVertexDataForMaterial(
    primitive: Primitive,
    material: Material,
    glw: WebGLContextWrapper
  ): void {
    const slot = VertexAttribute.MaterialSid.getAttributeSlot();
    const group = primitive._multiDrawGroup;
    const gl = glw.getRawContextAsWebGL2();
    if (group == null || group.vertexHandles == null) {
      // Legacy VAO: the attribute is disabled and reads the generic value.
      gl.vertexAttribI4ui(slot, material.materialSID, 0, 0, 0);
      return;
    }
    const isPerVertexMaterial = material === primitive.material;
    const vaoHandle = isPerVertexMaterial ? group.vertexHandles.vaoHandle : group.genericMaterialSidVaoHandle;
    if (vaoHandle != null) {
      const vao = this.__engine.webglResourceRepository.getWebGLResource(vaoHandle) as WebGLVertexArrayObjectOES;
      if (vao != null) {
        glw.bindVertexArray(vao);
      }
    }
    if (!isPerVertexMaterial) {
      gl.vertexAttribI4ui(slot, material.materialSID, 0, 0, 0);
    }
  }

  /**
   * Renders a bucket range, batching consecutive primitives that share a multi-draw
   * group, material and shader program into one WEBGL_multi_draw call.
   */
  private __renderBucket(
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
          this.__renderInner(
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
            this.__renderInner(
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

    const renderedFirst = this.__renderInner(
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
          this.__renderInner(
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
        setupShaderProgram(material, primitive, this);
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

  /**
   * Internal rendering implementation for individual primitives.
   * This method handles the complete rendering pipeline for a single primitive,
   * including shader setup, material configuration, and draw calls.
   *
   * @param primitiveUid - Unique identifier of the primitive to render
   * @param glw - The WebGL context wrapper
   * @param renderPass - The current render pass configuration
   * @param isVRMainPass - Whether this is a VR main rendering pass
   * @param displayCount - Number of displays to render to (1 for normal, 2 for stereo VR)
   * @returns true if the primitive was successfully rendered, false otherwise
   *
   * @remarks
   * This method performs the following operations:
   * - Validates the primitive and retrieves associated mesh and material
   * - Sets up shader program if needed (with caching for performance)
   * - Configures vertex data and VAO/VBO bindings
   * - Sets material parameters and uniforms
   * - Handles per-display rendering for VR stereo
   * - Executes draw calls (instanced rendering for multiple mesh entities)
   *
   * The method optimizes performance by caching shader programs and materials
   * between draw calls and only updating GPU state when necessary.
   */
  private __renderInner(
    primitiveUid: PrimitiveUID,
    glw: WebGLContextWrapper,
    renderPass: RenderPass,
    isVRMainPass: boolean,
    displayCount: number,
    deferredDraw?: DeferredMultiDraw,
    primitiveArg?: Primitive
  ) {
    const gl = glw.getRawContextAsWebGL2();
    const primitive = primitiveArg ?? Primitive.getPrimitive(primitiveUid);
    if (primitive == null) {
      return false;
    }
    const mesh = primitive.mesh as Mesh;
    const entity = mesh.meshEntitiesInner[0]; // get base mesh for instancing draw
    // setup shader program
    const material: Material = renderPass.getAppropriateMaterial(primitive);
    setupShaderProgram(material, primitive, this);

    const meshRendererComponent = entity.getMeshRenderer()!;

    // Per-instance culling: draw only the instances that were not culled in this render pass.
    // Without this, every instance sharing the mesh is skinned and rasterized even when it is
    // outside the view frustum, which dominates the GPU time of crowd scenes.
    const instanceCullingState = MeshRendererComponent._getInstanceCullingState(renderPass);
    const instanceCount = mesh._webglResources.packVisibleInstancesToVariationVBO(
      instanceCullingState?.culledEntityStamp,
      instanceCullingState?.cullTick ?? 0
    );
    if (instanceCount === 0) {
      return false;
    }

    const primitiveIndex = mesh.getPrimitiveIndexInMesh(primitive);
    this.attachVertexDataInner(mesh, primitive, primitiveIndex, glw, mesh._variationVBOUid);
    if (this.__useMaterialSidAttribute(glw)) {
      this.__bindMultiDrawVertexDataForMaterial(primitive, material, glw);
    }

    let firstTimeForShaderProgram = false;
    let firstTimeForMaterial = false;
    const shaderProgramUid = material.getShaderProgramUid(primitive);
    if (shaderProgramUid !== this.__lastShader || (gl as any).__changedProgram) {
      if (isSkipDrawing(material, primitive)) {
        this.dettachVertexData(glw);
        return false;
      }

      const shaderProgram = this.__engine.webglResourceRepository.getWebGLResource(shaderProgramUid)! as WebGLProgram;
      gl.useProgram(shaderProgram);
      (gl as any).__changedProgram = false;
      // Bind DataTexture
      this.__uploader.bindDataTexture(gl, shaderProgram);

      // gl.uniform1i((shaderProgram as any).isMainVr, isVRMainPass ? 1 : 0); // VR MultiView is not supported yet

      this.__shaderProgram = shaderProgram;
      firstTimeForShaderProgram = true;
      firstTimeForMaterial = true;
    }
    if (this.__lastMaterial?.deref() !== material) {
      firstTimeForMaterial = true;
      this.__lastMaterial = new WeakRef(material);
    }
    if (this.__lastMaterialStateVersion !== material.stateVersion) {
      firstTimeForMaterial = true;
      this.__lastMaterialStateVersion = material.stateVersion;
    }

    if (this.__useMaterialSidAttribute(glw) && this.__shaderProgram != null) {
      this.__uploader.setInstanceRemapIdentity(gl, this.__shaderProgram);
      this.__uploader.setInstanceSidDataTextureIndices(gl, this.__shaderProgram);
    }

    const renderingArg: RenderingArgWebGL = {
      glw: glw,
      entity: entity,
      worldMatrix: entity.getSceneGraph()!.matrixInner,
      normalMatrix: entity.getSceneGraph()!.normalMatrixInner,
      isBillboard: entity.getSceneGraph().isBillboard,
      isVisible: entity.getSceneGraph().isVisible,
      lightComponents: this.__lightComponents!,
      renderPass: renderPass,
      primitive: primitive,
      diffuseCube: meshRendererComponent.diffuseCubeMap,
      specularCube: meshRendererComponent.specularCubeMap!,
      sheenCube: meshRendererComponent.sheenCubeMap,
      isVr: isVRMainPass,
      displayIdx: -1,
    };

    if (firstTimeForShaderProgram) {
      material._materialContent._setInternalSettingParametersToGpuWebGLPerShaderProgram({
        engine: this.__engine,
        material,
        shaderProgram: this.__shaderProgram!,
        firstTime: firstTimeForShaderProgram,
        args: renderingArg,
      });
    }

    if (firstTimeForMaterial) {
      this.__uploader.setCurrentComponentSIDsForEachPrimitive(gl, material, this.__shaderProgram!);

      WebGLStrategyCommonMethod.setWebGLParameters(this.__engine, material, gl);

      _setMaterialParametersToGpuWebGL({
        engine: this.__engine,
        material: material,
        shaderProgram: this.__shaderProgram!,
        firstTime: firstTimeForMaterial,
        args: renderingArg,
      });
    }
    material._materialContent._setInternalSettingParametersToGpuWebGLPerPrimitive({
      engine: this.__engine,
      material: material,
      shaderProgram: this.__shaderProgram!,
      firstTime: firstTimeForMaterial,
      args: renderingArg,
    });

    for (let displayIdx = 0; displayIdx < displayCount; displayIdx++) {
      if (isVRMainPass) {
        WebGLStrategyCommonMethod.setVRViewport(this.__engine, renderPass, displayIdx);
      }
      this.__uploader.setCurrentComponentSIDsForEachDisplayIdx(renderPass, displayIdx as 0 | 1, isVRMainPass);

      this.__uploader.uploadCurrentComponentSIDs(gl, this.__shaderProgram!);
      this.__uploader.uploadLightClusterView(gl, this.__shaderProgram!);

      if ((this.__shaderProgram as any).vrState != null && isVRMainPass && displayCount > 1) {
        const vrState = this.__engine.globalDataRepository.getValue('vrState', 0) as Vector2;
        vrState._v[0] = isVRMainPass ? 1 : 0;
        vrState._v[1] = displayIdx;
        (this.__shaderProgram as any)._gl.uniform2iv((this.__shaderProgram as any).vrState, vrState._v);
      }

      const useInstanceSidTexture =
        this.__engine.config.isMultiDrawEnabled &&
        glw.webgl2ExtMD != null &&
        this.__engine.webglResourceRepository.instanceSidTable.isSupported;
      if (useInstanceSidTexture && primitive._multiDrawGroup == null) {
        // A grouped primitive draws with the multi-draw group VAO, which enables the
        // per-vertex instanceBase attribute, so the generic value would be ignored.
        // Only the legacy VAO needs it (its instance attribute is disabled).
        // The shader adds gl_InstanceID and resolves the visible instance through the remap table.
        gl.vertexAttribI4ui(
          VertexAttribute.Instance.getAttributeSlot(),
          Math.max(0, mesh._webglResources.instanceSidBase),
          0,
          0,
          0
        );
      }

      const indicesAccessor = primitive.indicesAccessor;
      const indexed = indicesAccessor != null;
      const indexBitSize = primitive.getRenderIndexBitSize();
      const indexType = indexBitSize === 'uint32' ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
      const multiDrawEntry = primitive._multiDrawEntry;
      const indexByteOffset = multiDrawEntry?.indexByteOffset ?? 0;
      const firstVertex = multiDrawEntry?.vertexOffset ?? 0;

      if (deferredDraw != null) {
        deferredDraw.primitive = primitive;
        deferredDraw.mesh = mesh;
        deferredDraw.indexed = indexed;
        deferredDraw.mode = primitive.primitiveMode.index;
        deferredDraw.indexBitSize = indexBitSize;
        deferredDraw.count = indexed ? indicesAccessor!.elementCount : primitive.getVertexCountAsVerticesBased();
        deferredDraw.offset = indexed ? indexByteOffset : firstVertex;
        deferredDraw.instanceCount = instanceCount;
      } else if (indexed) {
        gl.drawElementsInstanced(
          primitive.primitiveMode.index,
          indicesAccessor!.elementCount,
          indexType,
          indexByteOffset,
          instanceCount
        );
      } else {
        gl.drawArraysInstanced(
          primitive.primitiveMode.index,
          firstVertex,
          primitive.getVertexCountAsVerticesBased(),
          instanceCount
        );
      }
    }

    this.__lastShader = shaderProgramUid;
    // The VAO is left bound on purpose: unbinding it after every draw issued three extra GL calls
    // per draw. The next draw binds its own VAO, and common_$render() detaches once at the end.

    return true;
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
