import type { LightComponent } from '../../foundation/components/Light/LightComponent';
import { MeshRendererComponent } from '../../foundation/components/MeshRenderer/MeshRendererComponent';
import { VertexAttribute } from '../../foundation/definitions/VertexAttribute';
import type { Mesh } from '../../foundation/geometry/Mesh';
import { Primitive } from '../../foundation/geometry/Primitive';
import type { Material } from '../../foundation/materials/core/Material';
import type { Vector2 } from '../../foundation/math/Vector2';
import { CGAPIResourceRepository } from '../../foundation/renderer/CGAPIResourceRepository';
import { isSkipDrawing } from '../../foundation/renderer/RenderingCommonMethods';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import type { CGAPIResourceHandle, Index, PrimitiveUID, WebGLResourceHandle } from '../../types/CommonTypes';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import type { DeferredMultiDraw } from '../draw/MultiDraw';
import { bindEnvironmentTexturesWebGL } from '../draw/WebGLEnvironmentTextures';
import {
  _setMaterialParametersToGpuWebGL,
  _setMaterialParametersToGpuWebGLWithoutInternalSetting,
} from '../programs/WebGLMaterialParameters';
import type { RenderingArgWebGL } from '../types/CommonTypes';
import WebGLStrategyCommonMethod from './WebGLStrategyCommonMethod';
import type { WebGLStrategyDataUploader } from './WebGLStrategyDataUploader';

/**
 * What `WebGLStrategyMeshDrawer` needs from the strategy that owns it.
 */
export interface WebGLMeshDrawerResources {
  /** Registers the shader program of a material and primitive (the strategy's setupShaderForMaterial). */
  setupShaderProgram(material: Material, primitive: Primitive): void;
  /** Binds the VAO (or the attribute pointers) of a primitive. */
  attachVertexDataInner(
    mesh: Mesh,
    primitive: Primitive,
    primitiveIndex: Index,
    glw: WebGLContextWrapper,
    instanceIDBufferUid: WebGLResourceHandle
  ): void;
  /** Unbinds the VAO and the buffers after a draw (the strategy's dettachVertexData). */
  dettachVertexData(glw: WebGLContextWrapper): void;
  /** The light components collected by the strategy's prerender(). */
  getLightComponents(): LightComponent[] | undefined;
}

/**
 * Draws single primitives for the WebGL strategy: the normal draw path (shader program and material caching,
 * per-display VR state, instanced draw calls) and the buffer-less draw path.
 *
 * Owned by `WebGLStrategyWebGL2`, which calls renderInner from the batch renderer and renderWithoutBuffers
 * from common_$render.
 */
export class WebGLStrategyMeshDrawer {
  private __engine: Engine;
  private __uploader: WebGLStrategyDataUploader;
  private __resources: WebGLMeshDrawerResources;
  private __lastShader: CGAPIResourceHandle = CGAPIResourceRepository.InvalidCGAPIResourceUid;
  private __lastMaterial?: WeakRef<Material>;
  private __lastMaterialStateVersion = -1;
  private __shaderProgram?: WebGLProgram;
  /**
   * The environment whose IBL cube maps are bound to the texture units of the current program, with the binding
   * version of the environment table at that time (see __bindEnvironmentTextures).
   */
  private __boundEnvironmentKey = '';

  constructor(engine: Engine, uploader: WebGLStrategyDataUploader, resources: WebGLMeshDrawerResources) {
    this.__engine = engine;
    this.__uploader = uploader;
    this.__resources = resources;
  }

  /** Drops the cached shader program so that the next draw binds it and the data texture again. */
  invalidateShaderCache(): void {
    this.__lastShader = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    this.__boundEnvironmentKey = '';
  }

  /**
   * Binds the IBL cube maps of the render pass's environment to the program's environment texture units, unless
   * they are already bound. Texture units are context state, so they are bound again after a program change (the
   * units may hold the textures of another program), and when the environment or its cube maps changed.
   */
  private __bindEnvironmentTextures(
    material: Material,
    shaderProgram: WebGLProgram,
    renderPass: RenderPass,
    isProgramChanged: boolean
  ) {
    const environment = renderPass._getEffectiveEnvironment();
    const key = `${environment.environmentSID}:${this.__engine.environmentRepository.bindingVersion}`;
    if (!isProgramChanged && key === this.__boundEnvironmentKey) {
      return;
    }
    bindEnvironmentTexturesWebGL(this.__engine, material, shaderProgram, environment);
    this.__boundEnvironmentKey = key;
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
   *
   * @returns False when the material cannot be drawn (see `isSkipDrawing`), true when it was drawn
   */
  renderWithoutBuffers(gl: WebGL2RenderingContext, renderPass: RenderPass, isVRMainPass: boolean): boolean {
    // setup shader program
    const material: Material = renderPass.material!;
    const primitive: Primitive = renderPass._dummyPrimitiveForBufferLessRendering;
    this.__resources.setupShaderProgram(material, primitive);
    if (isSkipDrawing(material, primitive)) {
      return false;
    }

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
    this.__bindEnvironmentTextures(material, shaderProgram, renderPass, true);

    // A buffer-less draw has no render queue, so it applies the blend opt-in of depth writes itself.
    WebGLStrategyCommonMethod.setDepthWriteAllowed(
      this.__engine,
      renderPass.depthWriteMask && material._isQueueDepthWritable()
    );
    WebGLStrategyCommonMethod.setDepthState(this.__engine, material, gl);
    WebGLStrategyCommonMethod.setStencilReference(this.__engine, renderPass.stencilReference);
    WebGLStrategyCommonMethod.setStencilState(this.__engine, material, gl);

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
    return true;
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
  renderInner(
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
    this.__resources.setupShaderProgram(material, primitive);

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
    this.__resources.attachVertexDataInner(mesh, primitive, primitiveIndex, glw, mesh._variationVBOUid);
    if (this.__useMaterialSidAttribute(glw)) {
      this.__bindMultiDrawVertexDataForMaterial(primitive, material, glw);
    }

    let firstTimeForShaderProgram = false;
    let firstTimeForMaterial = false;
    const shaderProgramUid = material.getShaderProgramUid(primitive);
    // Checked for every primitive: a program that failed has the invalid uid, which is also the initial value of the
    // last shader, so a check inside the program change below would let it through.
    if (isSkipDrawing(material, primitive)) {
      this.__resources.dettachVertexData(glw);
      return false;
    }
    if (shaderProgramUid !== this.__lastShader || (gl as any).__changedProgram) {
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
      lightComponents: this.__resources.getLightComponents()!,
      renderPass: renderPass,
      primitive: primitive,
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
    this.__bindEnvironmentTextures(material, this.__shaderProgram!, renderPass, firstTimeForShaderProgram);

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

    // Every draw: the depth writes a render pass allows change between its queues.
    WebGLStrategyCommonMethod.setDepthState(this.__engine, material, gl);
    WebGLStrategyCommonMethod.setStencilState(this.__engine, material, gl);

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
}
