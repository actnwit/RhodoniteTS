// src/webgl/strategy/WebGLStrategyMeshDrawer.ts
import { MeshRendererComponent } from "../../foundation/components/MeshRenderer/MeshRendererComponent.js";
import { VertexAttribute } from "../../foundation/definitions/VertexAttribute.js";
import { Primitive } from "../../foundation/geometry/Primitive.js";
import { CGAPIResourceRepository } from "../../foundation/renderer/CGAPIResourceRepository.js";
import { isSkipDrawing } from "../../foundation/renderer/RenderingCommonMethods.js";
import { bindEnvironmentTexturesWebGL } from "../draw/WebGLEnvironmentTextures.js";
import {
  _setMaterialParametersToGpuWebGL,
  _setMaterialParametersToGpuWebGLWithoutInternalSetting
} from "../programs/WebGLMaterialParameters.js";
import WebGLStrategyCommonMethod from "./WebGLStrategyCommonMethod.js";
var WebGLStrategyMeshDrawer = class {
  constructor(engine, uploader, resources) {
    this.fG = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    this.jG = -1;
    /**
     * The environment whose IBL cube maps are bound to the texture units of the current program, with the binding
     * version of the environment table at that time (see __bindEnvironmentTextures).
     */
    this.gG = "";
    this.c = engine;
    this.dG = uploader;
    this.lD = resources;
  }
  /** Drops the cached shader program so that the next draw binds it and the data texture again. */
  invalidateShaderCache() {
    this.fG = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    this.gG = "";
  }
  /**
   * Binds the IBL cube maps of the render pass's environment to the program's environment texture units, unless
   * they are already bound. Texture units are context state, so they are bound again after a program change (the
   * units may hold the textures of another program), and when the environment or its cube maps changed.
   */
  kG(material, shaderProgram, renderPass, isProgramChanged) {
    const environment = renderPass._getEffectiveEnvironment();
    const key = `${environment.environmentSID}:${this.c.environmentRepository.bindingVersion}`;
    if (!isProgramChanged && key === this.gG) {
      return;
    }
    bindEnvironmentTexturesWebGL(this.c, material, shaderProgram, environment);
    this.gG = key;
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
  renderWithoutBuffers(gl, renderPass, isVRMainPass) {
    const material = renderPass.material;
    const primitive = renderPass._dummyPrimitiveForBufferLessRendering;
    this.lD.setupShaderProgram(material, primitive);
    if (isSkipDrawing(material, primitive)) {
      return false;
    }
    const shaderProgramUid = material.getShaderProgramUid(primitive);
    const shaderProgram = this.c.webglResourceRepository.getWebGLResource(shaderProgramUid);
    gl.useProgram(shaderProgram);
    this.fG = shaderProgramUid;
    this.dG.bindDataTexture(gl, shaderProgram);
    this.dG.setCurrentComponentSIDsForEachPrimitive(gl, material, shaderProgram);
    const displayCount = WebGLStrategyCommonMethod.getDisplayCount(isVRMainPass, this.c._webXRSystemIfEnabled);
    WebGLStrategyCommonMethod.setWebGLParameters(this.c, material, gl);
    _setMaterialParametersToGpuWebGLWithoutInternalSetting(this.c, material, shaderProgram, true);
    this.kG(material, shaderProgram, renderPass, true);
    WebGLStrategyCommonMethod.setDepthWriteAllowed(
      this.c,
      renderPass.depthWriteMask && material._isQueueDepthWritable()
    );
    WebGLStrategyCommonMethod.setDepthState(this.c, material, gl);
    WebGLStrategyCommonMethod.setStencilReference(this.c, renderPass.stencilReference);
    WebGLStrategyCommonMethod.setStencilState(this.c, material, gl);
    const glw = this.c.webglResourceRepository.currentWebGLContextWrapper;
    if (glw != null && this.hG(glw)) {
      gl.bindVertexArray(null);
      gl.vertexAttribI4ui(VertexAttribute.MaterialSid.getAttributeSlot(), material.materialSID, 0, 0, 0);
      gl.vertexAttribI4ui(VertexAttribute.Instance.getAttributeSlot(), 0, 0, 0, 0);
      this.dG.setInstanceRemapIdentity(gl, shaderProgram);
      this.dG.setInstanceSidDataTextureIndices(gl, shaderProgram);
    }
    for (let displayIdx = 0; displayIdx < displayCount; displayIdx++) {
      if (isVRMainPass) {
        WebGLStrategyCommonMethod.setVRViewport(this.c, renderPass, displayIdx);
      } else {
        this.c.webglResourceRepository.setViewport(this.c, renderPass.getViewport());
      }
      this.dG.setCurrentComponentSIDsForEachDisplayIdx(renderPass, displayIdx, isVRMainPass);
      this.dG.uploadCurrentComponentSIDs(gl, shaderProgram);
      this.dG.uploadLightClusterView(gl, shaderProgram);
      if (shaderProgram.vrState != null && isVRMainPass) {
        const vrState = this.c.globalDataRepository.getValue("vrState", 0);
        vrState._v[0] = 1;
        vrState._v[1] = displayCount > 1 ? displayIdx : 0;
        shaderProgram._gl.uniform2iv(shaderProgram.vrState, vrState._v);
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
  hG(glw) {
    return this.c.config.isMultiDrawEnabled && glw.webgl2ExtMD != null && this.c.webglResourceRepository.instanceSidTable.isSupported;
  }
  /**
   * Binds the VAO variant matching the effective material and sets the generic
   * materialSID when the per-vertex materialSID buffer must not be used
   * (non-grouped primitives and render-pass material overrides).
   */
  lG(primitive, material, glw) {
    const slot = VertexAttribute.MaterialSid.getAttributeSlot();
    const group = primitive._multiDrawGroup;
    const gl = glw.getRawContextAsWebGL2();
    if (group == null || group.vertexHandles == null) {
      gl.vertexAttribI4ui(slot, material.materialSID, 0, 0, 0);
      return;
    }
    const isPerVertexMaterial = material === primitive.material;
    const vaoHandle = isPerVertexMaterial ? group.vertexHandles.vaoHandle : group.genericMaterialSidVaoHandle;
    if (vaoHandle != null) {
      const vao = this.c.webglResourceRepository.getWebGLResource(vaoHandle);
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
  renderInner(primitiveUid, glw, renderPass, isVRMainPass, displayCount, deferredDraw, primitiveArg) {
    var _a, _b, _c, _d;
    const gl = glw.getRawContextAsWebGL2();
    const primitive = primitiveArg != null ? primitiveArg : Primitive.getPrimitive(primitiveUid);
    if (primitive == null) {
      return false;
    }
    const mesh = primitive.mesh;
    const entity = mesh.meshEntitiesInner[0];
    const material = renderPass.getAppropriateMaterial(primitive);
    this.lD.setupShaderProgram(material, primitive);
    const instanceCullingState = MeshRendererComponent._getInstanceCullingState(renderPass);
    const instanceCount = mesh._webglResources.packVisibleInstancesToVariationVBO(
      instanceCullingState == null ? void 0 : instanceCullingState.culledEntityStamp,
      (_a = instanceCullingState == null ? void 0 : instanceCullingState.cullTick) != null ? _a : 0
    );
    if (instanceCount === 0) {
      return false;
    }
    const primitiveIndex = mesh.getPrimitiveIndexInMesh(primitive);
    this.lD.attachVertexDataInner(mesh, primitive, primitiveIndex, glw, mesh._variationVBOUid);
    if (this.hG(glw)) {
      this.lG(primitive, material, glw);
    }
    let firstTimeForShaderProgram = false;
    let firstTimeForMaterial = false;
    const shaderProgramUid = material.getShaderProgramUid(primitive);
    if (isSkipDrawing(material, primitive)) {
      this.lD.dettachVertexData(glw);
      return false;
    }
    if (shaderProgramUid !== this.fG || gl.IE) {
      const shaderProgram = this.c.webglResourceRepository.getWebGLResource(shaderProgramUid);
      gl.useProgram(shaderProgram);
      gl.IE = false;
      this.dG.bindDataTexture(gl, shaderProgram);
      this.eG = shaderProgram;
      firstTimeForShaderProgram = true;
      firstTimeForMaterial = true;
    }
    if (((_b = this.iG) == null ? void 0 : _b.deref()) !== material) {
      firstTimeForMaterial = true;
      this.iG = new WeakRef(material);
    }
    if (this.jG !== material.stateVersion) {
      firstTimeForMaterial = true;
      this.jG = material.stateVersion;
    }
    if (this.hG(glw) && this.eG != null) {
      this.dG.setInstanceRemapIdentity(gl, this.eG);
      this.dG.setInstanceSidDataTextureIndices(gl, this.eG);
    }
    const renderingArg = {
      glw,
      entity,
      worldMatrix: entity.getSceneGraph().matrixInner,
      normalMatrix: entity.getSceneGraph().normalMatrixInner,
      isBillboard: entity.getSceneGraph().isBillboard,
      isVisible: entity.getSceneGraph().isVisible,
      lightComponents: this.lD.getLightComponents(),
      renderPass,
      primitive,
      isVr: isVRMainPass,
      displayIdx: -1
    };
    if (firstTimeForShaderProgram) {
      material._materialContent._setInternalSettingParametersToGpuWebGLPerShaderProgram({
        engine: this.c,
        material,
        shaderProgram: this.eG,
        firstTime: firstTimeForShaderProgram,
        args: renderingArg
      });
    }
    this.kG(material, this.eG, renderPass, firstTimeForShaderProgram);
    if (firstTimeForMaterial) {
      this.dG.setCurrentComponentSIDsForEachPrimitive(gl, material, this.eG);
      WebGLStrategyCommonMethod.setWebGLParameters(this.c, material, gl);
      _setMaterialParametersToGpuWebGL({
        engine: this.c,
        material,
        shaderProgram: this.eG,
        firstTime: firstTimeForMaterial,
        args: renderingArg
      });
    }
    material._materialContent._setInternalSettingParametersToGpuWebGLPerPrimitive({
      engine: this.c,
      material,
      shaderProgram: this.eG,
      firstTime: firstTimeForMaterial,
      args: renderingArg
    });
    WebGLStrategyCommonMethod.setDepthState(this.c, material, gl);
    WebGLStrategyCommonMethod.setStencilState(this.c, material, gl);
    for (let displayIdx = 0; displayIdx < displayCount; displayIdx++) {
      if (isVRMainPass) {
        WebGLStrategyCommonMethod.setVRViewport(this.c, renderPass, displayIdx);
      }
      this.dG.setCurrentComponentSIDsForEachDisplayIdx(renderPass, displayIdx, isVRMainPass);
      this.dG.uploadCurrentComponentSIDs(gl, this.eG);
      this.dG.uploadLightClusterView(gl, this.eG);
      if (this.eG.vrState != null && isVRMainPass && displayCount > 1) {
        const vrState = this.c.globalDataRepository.getValue("vrState", 0);
        vrState._v[0] = isVRMainPass ? 1 : 0;
        vrState._v[1] = displayIdx;
        this.eG._gl.uniform2iv(this.eG.vrState, vrState._v);
      }
      const useInstanceSidTexture = this.c.config.isMultiDrawEnabled && glw.webgl2ExtMD != null && this.c.webglResourceRepository.instanceSidTable.isSupported;
      if (useInstanceSidTexture && primitive._multiDrawGroup == null) {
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
      const indexType = indexBitSize === "uint32" ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
      const multiDrawEntry = primitive._multiDrawEntry;
      const indexByteOffset = (_c = multiDrawEntry == null ? void 0 : multiDrawEntry.indexByteOffset) != null ? _c : 0;
      const firstVertex = (_d = multiDrawEntry == null ? void 0 : multiDrawEntry.vertexOffset) != null ? _d : 0;
      if (deferredDraw != null) {
        deferredDraw.primitive = primitive;
        deferredDraw.mesh = mesh;
        deferredDraw.indexed = indexed;
        deferredDraw.mode = primitive.primitiveMode.index;
        deferredDraw.indexBitSize = indexBitSize;
        deferredDraw.count = indexed ? indicesAccessor.elementCount : primitive.getVertexCountAsVerticesBased();
        deferredDraw.offset = indexed ? indexByteOffset : firstVertex;
        deferredDraw.instanceCount = instanceCount;
      } else if (indexed) {
        gl.drawElementsInstanced(
          primitive.primitiveMode.index,
          indicesAccessor.elementCount,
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
    this.fG = shaderProgramUid;
    return true;
  }
};
export {
  WebGLStrategyMeshDrawer
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdsL3N0cmF0ZWd5L1dlYkdMU3RyYXRlZ3lNZXNoRHJhd2VyLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgdHlwZSB7IExpZ2h0Q29tcG9uZW50IH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9jb21wb25lbnRzL0xpZ2h0L0xpZ2h0Q29tcG9uZW50JztcbmltcG9ydCB7IE1lc2hSZW5kZXJlckNvbXBvbmVudCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9NZXNoUmVuZGVyZXIvTWVzaFJlbmRlcmVyQ29tcG9uZW50JztcbmltcG9ydCB7IFZlcnRleEF0dHJpYnV0ZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvVmVydGV4QXR0cmlidXRlJztcbmltcG9ydCB0eXBlIHsgTWVzaCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZ2VvbWV0cnkvTWVzaCc7XG5pbXBvcnQgeyBQcmltaXRpdmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgdHlwZSB7IE1hdGVyaWFsIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9tYXRlcmlhbHMvY29yZS9NYXRlcmlhbCc7XG5pbXBvcnQgdHlwZSB7IFZlY3RvcjIgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL21hdGgvVmVjdG9yMic7XG5pbXBvcnQgeyBDR0FQSVJlc291cmNlUmVwb3NpdG9yeSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnknO1xuaW1wb3J0IHsgaXNTa2lwRHJhd2luZyB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvUmVuZGVyaW5nQ29tbW9uTWV0aG9kcyc7XG5pbXBvcnQgdHlwZSB7IFJlbmRlclBhc3MgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3JlbmRlcmVyL1JlbmRlclBhc3MnO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHR5cGUgeyBDR0FQSVJlc291cmNlSGFuZGxlLCBJbmRleCwgUHJpbWl0aXZlVUlELCBXZWJHTFJlc291cmNlSGFuZGxlIH0gZnJvbSAnLi4vLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHR5cGUgeyBXZWJHTENvbnRleHRXcmFwcGVyIH0gZnJvbSAnLi4vY29udGV4dC9XZWJHTENvbnRleHRXcmFwcGVyJztcbmltcG9ydCB0eXBlIHsgRGVmZXJyZWRNdWx0aURyYXcgfSBmcm9tICcuLi9kcmF3L011bHRpRHJhdyc7XG5pbXBvcnQgeyBiaW5kRW52aXJvbm1lbnRUZXh0dXJlc1dlYkdMIH0gZnJvbSAnLi4vZHJhdy9XZWJHTEVudmlyb25tZW50VGV4dHVyZXMnO1xuaW1wb3J0IHtcbiAgX3NldE1hdGVyaWFsUGFyYW1ldGVyc1RvR3B1V2ViR0wsXG4gIF9zZXRNYXRlcmlhbFBhcmFtZXRlcnNUb0dwdVdlYkdMV2l0aG91dEludGVybmFsU2V0dGluZyxcbn0gZnJvbSAnLi4vcHJvZ3JhbXMvV2ViR0xNYXRlcmlhbFBhcmFtZXRlcnMnO1xuaW1wb3J0IHR5cGUgeyBSZW5kZXJpbmdBcmdXZWJHTCB9IGZyb20gJy4uL3R5cGVzL0NvbW1vblR5cGVzJztcbmltcG9ydCBXZWJHTFN0cmF0ZWd5Q29tbW9uTWV0aG9kIGZyb20gJy4vV2ViR0xTdHJhdGVneUNvbW1vbk1ldGhvZCc7XG5pbXBvcnQgdHlwZSB7IFdlYkdMU3RyYXRlZ3lEYXRhVXBsb2FkZXIgfSBmcm9tICcuL1dlYkdMU3RyYXRlZ3lEYXRhVXBsb2FkZXInO1xuXG4vKipcbiAqIFdoYXQgYFdlYkdMU3RyYXRlZ3lNZXNoRHJhd2VyYCBuZWVkcyBmcm9tIHRoZSBzdHJhdGVneSB0aGF0IG93bnMgaXQuXG4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgV2ViR0xNZXNoRHJhd2VyUmVzb3VyY2VzIHtcbiAgLyoqIFJlZ2lzdGVycyB0aGUgc2hhZGVyIHByb2dyYW0gb2YgYSBtYXRlcmlhbCBhbmQgcHJpbWl0aXZlICh0aGUgc3RyYXRlZ3kncyBzZXR1cFNoYWRlckZvck1hdGVyaWFsKS4gKi9cbiAgc2V0dXBTaGFkZXJQcm9ncmFtKG1hdGVyaWFsOiBNYXRlcmlhbCwgcHJpbWl0aXZlOiBQcmltaXRpdmUpOiB2b2lkO1xuICAvKiogQmluZHMgdGhlIFZBTyAob3IgdGhlIGF0dHJpYnV0ZSBwb2ludGVycykgb2YgYSBwcmltaXRpdmUuICovXG4gIGF0dGFjaFZlcnRleERhdGFJbm5lcihcbiAgICBtZXNoOiBNZXNoLFxuICAgIHByaW1pdGl2ZTogUHJpbWl0aXZlLFxuICAgIHByaW1pdGl2ZUluZGV4OiBJbmRleCxcbiAgICBnbHc6IFdlYkdMQ29udGV4dFdyYXBwZXIsXG4gICAgaW5zdGFuY2VJREJ1ZmZlclVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZVxuICApOiB2b2lkO1xuICAvKiogVW5iaW5kcyB0aGUgVkFPIGFuZCB0aGUgYnVmZmVycyBhZnRlciBhIGRyYXcgKHRoZSBzdHJhdGVneSdzIGRldHRhY2hWZXJ0ZXhEYXRhKS4gKi9cbiAgZGV0dGFjaFZlcnRleERhdGEoZ2x3OiBXZWJHTENvbnRleHRXcmFwcGVyKTogdm9pZDtcbiAgLyoqIFRoZSBsaWdodCBjb21wb25lbnRzIGNvbGxlY3RlZCBieSB0aGUgc3RyYXRlZ3kncyBwcmVyZW5kZXIoKS4gKi9cbiAgZ2V0TGlnaHRDb21wb25lbnRzKCk6IExpZ2h0Q29tcG9uZW50W10gfCB1bmRlZmluZWQ7XG59XG5cbi8qKlxuICogRHJhd3Mgc2luZ2xlIHByaW1pdGl2ZXMgZm9yIHRoZSBXZWJHTCBzdHJhdGVneTogdGhlIG5vcm1hbCBkcmF3IHBhdGggKHNoYWRlciBwcm9ncmFtIGFuZCBtYXRlcmlhbCBjYWNoaW5nLFxuICogcGVyLWRpc3BsYXkgVlIgc3RhdGUsIGluc3RhbmNlZCBkcmF3IGNhbGxzKSBhbmQgdGhlIGJ1ZmZlci1sZXNzIGRyYXcgcGF0aC5cbiAqXG4gKiBPd25lZCBieSBgV2ViR0xTdHJhdGVneVdlYkdMMmAsIHdoaWNoIGNhbGxzIHJlbmRlcklubmVyIGZyb20gdGhlIGJhdGNoIHJlbmRlcmVyIGFuZCByZW5kZXJXaXRob3V0QnVmZmVyc1xuICogZnJvbSBjb21tb25fJHJlbmRlci5cbiAqL1xuZXhwb3J0IGNsYXNzIFdlYkdMU3RyYXRlZ3lNZXNoRHJhd2VyIHtcbiAgcHJpdmF0ZSBfX2VuZ2luZTogRW5naW5lO1xuICBwcml2YXRlIF9fdXBsb2FkZXI6IFdlYkdMU3RyYXRlZ3lEYXRhVXBsb2FkZXI7XG4gIHByaXZhdGUgX19yZXNvdXJjZXM6IFdlYkdMTWVzaERyYXdlclJlc291cmNlcztcbiAgcHJpdmF0ZSBfX2xhc3RTaGFkZXI6IENHQVBJUmVzb3VyY2VIYW5kbGUgPSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZDtcbiAgcHJpdmF0ZSBfX2xhc3RNYXRlcmlhbD86IFdlYWtSZWY8TWF0ZXJpYWw+O1xuICBwcml2YXRlIF9fbGFzdE1hdGVyaWFsU3RhdGVWZXJzaW9uID0gLTE7XG4gIHByaXZhdGUgX19zaGFkZXJQcm9ncmFtPzogV2ViR0xQcm9ncmFtO1xuICAvKipcbiAgICogVGhlIGVudmlyb25tZW50IHdob3NlIElCTCBjdWJlIG1hcHMgYXJlIGJvdW5kIHRvIHRoZSB0ZXh0dXJlIHVuaXRzIG9mIHRoZSBjdXJyZW50IHByb2dyYW0sIHdpdGggdGhlIGJpbmRpbmdcbiAgICogdmVyc2lvbiBvZiB0aGUgZW52aXJvbm1lbnQgdGFibGUgYXQgdGhhdCB0aW1lIChzZWUgX19iaW5kRW52aXJvbm1lbnRUZXh0dXJlcykuXG4gICAqL1xuICBwcml2YXRlIF9fYm91bmRFbnZpcm9ubWVudEtleSA9ICcnO1xuXG4gIGNvbnN0cnVjdG9yKGVuZ2luZTogRW5naW5lLCB1cGxvYWRlcjogV2ViR0xTdHJhdGVneURhdGFVcGxvYWRlciwgcmVzb3VyY2VzOiBXZWJHTE1lc2hEcmF3ZXJSZXNvdXJjZXMpIHtcbiAgICB0aGlzLl9fZW5naW5lID0gZW5naW5lO1xuICAgIHRoaXMuX191cGxvYWRlciA9IHVwbG9hZGVyO1xuICAgIHRoaXMuX19yZXNvdXJjZXMgPSByZXNvdXJjZXM7XG4gIH1cblxuICAvKiogRHJvcHMgdGhlIGNhY2hlZCBzaGFkZXIgcHJvZ3JhbSBzbyB0aGF0IHRoZSBuZXh0IGRyYXcgYmluZHMgaXQgYW5kIHRoZSBkYXRhIHRleHR1cmUgYWdhaW4uICovXG4gIGludmFsaWRhdGVTaGFkZXJDYWNoZSgpOiB2b2lkIHtcbiAgICB0aGlzLl9fbGFzdFNoYWRlciA9IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkO1xuICAgIHRoaXMuX19ib3VuZEVudmlyb25tZW50S2V5ID0gJyc7XG4gIH1cblxuICAvKipcbiAgICogQmluZHMgdGhlIElCTCBjdWJlIG1hcHMgb2YgdGhlIHJlbmRlciBwYXNzJ3MgZW52aXJvbm1lbnQgdG8gdGhlIHByb2dyYW0ncyBlbnZpcm9ubWVudCB0ZXh0dXJlIHVuaXRzLCB1bmxlc3NcbiAgICogdGhleSBhcmUgYWxyZWFkeSBib3VuZC4gVGV4dHVyZSB1bml0cyBhcmUgY29udGV4dCBzdGF0ZSwgc28gdGhleSBhcmUgYm91bmQgYWdhaW4gYWZ0ZXIgYSBwcm9ncmFtIGNoYW5nZSAodGhlXG4gICAqIHVuaXRzIG1heSBob2xkIHRoZSB0ZXh0dXJlcyBvZiBhbm90aGVyIHByb2dyYW0pLCBhbmQgd2hlbiB0aGUgZW52aXJvbm1lbnQgb3IgaXRzIGN1YmUgbWFwcyBjaGFuZ2VkLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2JpbmRFbnZpcm9ubWVudFRleHR1cmVzKFxuICAgIG1hdGVyaWFsOiBNYXRlcmlhbCxcbiAgICBzaGFkZXJQcm9ncmFtOiBXZWJHTFByb2dyYW0sXG4gICAgcmVuZGVyUGFzczogUmVuZGVyUGFzcyxcbiAgICBpc1Byb2dyYW1DaGFuZ2VkOiBib29sZWFuXG4gICkge1xuICAgIGNvbnN0IGVudmlyb25tZW50ID0gcmVuZGVyUGFzcy5fZ2V0RWZmZWN0aXZlRW52aXJvbm1lbnQoKTtcbiAgICBjb25zdCBrZXkgPSBgJHtlbnZpcm9ubWVudC5lbnZpcm9ubWVudFNJRH06JHt0aGlzLl9fZW5naW5lLmVudmlyb25tZW50UmVwb3NpdG9yeS5iaW5kaW5nVmVyc2lvbn1gO1xuICAgIGlmICghaXNQcm9ncmFtQ2hhbmdlZCAmJiBrZXkgPT09IHRoaXMuX19ib3VuZEVudmlyb25tZW50S2V5KSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGJpbmRFbnZpcm9ubWVudFRleHR1cmVzV2ViR0wodGhpcy5fX2VuZ2luZSwgbWF0ZXJpYWwsIHNoYWRlclByb2dyYW0sIGVudmlyb25tZW50KTtcbiAgICB0aGlzLl9fYm91bmRFbnZpcm9ubWVudEtleSA9IGtleTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZW5kZXJzIHByaW1pdGl2ZXMgd2l0aG91dCB1c2luZyB2ZXJ0ZXgvaW5kZXggYnVmZmVycy5cbiAgICogVGhpcyBzcGVjaWFsaXplZCByZW5kZXJpbmcgbW9kZSBpcyB1c2VkIGZvciBjZXJ0YWluIHR5cGVzIG9mIHByb2NlZHVyYWxcbiAgICogb3Igc2hhZGVyLWdlbmVyYXRlZCBnZW9tZXRyeS5cbiAgICpcbiAgICogQHBhcmFtIGdsIC0gVGhlIFdlYkdMIDIuMCByZW5kZXJpbmcgY29udGV4dFxuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFRoZSByZW5kZXIgcGFzcyBjb25maWd1cmF0aW9uXG4gICAqIEBwYXJhbSBpc1ZSTWFpblBhc3MgLSBXaGV0aGVyIHRoaXMgaXMgYSBWUiBtYWluIHJlbmRlcmluZyBwYXNzXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIGhhbmRsZXMgYnVmZmVyLWxlc3MgcmVuZGVyaW5nIGJ5OlxuICAgKiAtIFNldHRpbmcgdXAgdGhlIHNoYWRlciBwcm9ncmFtIGFuZCBkYXRhIHRleHR1cmUgYmluZGluZ1xuICAgKiAtIENvbmZpZ3VyaW5nIGNvbXBvbmVudCBTSURzIGFuZCBWUiBzdGF0ZVxuICAgKiAtIFNldHRpbmcgbWF0ZXJpYWwgcGFyYW1ldGVycyBkaXJlY3RseVxuICAgKiAtIFVzaW5nIGRyYXdBcnJheXMgd2l0aCB0aGUgc3BlY2lmaWVkIHByaW1pdGl2ZSBtb2RlIGFuZCB2ZXJ0ZXggY291bnRcbiAgICpcbiAgICogQHJldHVybnMgRmFsc2Ugd2hlbiB0aGUgbWF0ZXJpYWwgY2Fubm90IGJlIGRyYXduIChzZWUgYGlzU2tpcERyYXdpbmdgKSwgdHJ1ZSB3aGVuIGl0IHdhcyBkcmF3blxuICAgKi9cbiAgcmVuZGVyV2l0aG91dEJ1ZmZlcnMoZ2w6IFdlYkdMMlJlbmRlcmluZ0NvbnRleHQsIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsIGlzVlJNYWluUGFzczogYm9vbGVhbik6IGJvb2xlYW4ge1xuICAgIC8vIHNldHVwIHNoYWRlciBwcm9ncmFtXG4gICAgY29uc3QgbWF0ZXJpYWw6IE1hdGVyaWFsID0gcmVuZGVyUGFzcy5tYXRlcmlhbCE7XG4gICAgY29uc3QgcHJpbWl0aXZlOiBQcmltaXRpdmUgPSByZW5kZXJQYXNzLl9kdW1teVByaW1pdGl2ZUZvckJ1ZmZlckxlc3NSZW5kZXJpbmc7XG4gICAgdGhpcy5fX3Jlc291cmNlcy5zZXR1cFNoYWRlclByb2dyYW0obWF0ZXJpYWwsIHByaW1pdGl2ZSk7XG4gICAgaWYgKGlzU2tpcERyYXdpbmcobWF0ZXJpYWwsIHByaW1pdGl2ZSkpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG5cbiAgICBjb25zdCBzaGFkZXJQcm9ncmFtVWlkID0gbWF0ZXJpYWwuZ2V0U2hhZGVyUHJvZ3JhbVVpZChwcmltaXRpdmUpO1xuICAgIGNvbnN0IHNoYWRlclByb2dyYW0gPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmdldFdlYkdMUmVzb3VyY2Uoc2hhZGVyUHJvZ3JhbVVpZCkhIGFzIFdlYkdMUHJvZ3JhbTtcbiAgICBnbC51c2VQcm9ncmFtKHNoYWRlclByb2dyYW0pO1xuICAgIHRoaXMuX19sYXN0U2hhZGVyID0gc2hhZGVyUHJvZ3JhbVVpZDtcblxuICAgIC8vIEJpbmQgRGF0YVRleHR1cmVcbiAgICB0aGlzLl9fdXBsb2FkZXIuYmluZERhdGFUZXh0dXJlKGdsLCBzaGFkZXJQcm9ncmFtKTtcblxuICAgIHRoaXMuX191cGxvYWRlci5zZXRDdXJyZW50Q29tcG9uZW50U0lEc0ZvckVhY2hQcmltaXRpdmUoZ2wsIG1hdGVyaWFsLCBzaGFkZXJQcm9ncmFtKTtcblxuICAgIC8vIFRoZSByZWd1bGFyIGRyYXdzIGxvb3Agb3ZlciB0aGUgZXllcyBvZiBhIHN0ZXJlbyBWUiBwYXNzIHRoZW1zZWx2ZXMgKHRoZSBlbmdpbmUgZG9lcyBub3RcbiAgICAvLyBzcGxpdCB0aGUgcGFzcyBmb3IgV2ViR0wpLiBUaGUgYnVmZmVyLWxlc3MgcGFzcyBoYXMgdG8gZG8gdGhlIHNhbWU6IGRyYXdpbmcgb25jZSB3aXRoIHRoZVxuICAgIC8vIGNhbWVyYSBvZiBkaXNwbGF5IDAgZ2F2ZSB0aGUgcmlnaHQgZXllIHRoZSBsZWZ0IGV5ZSdzIGJhY2tncm91bmQgKG9yIG5vbmUgYXQgYWxsKS5cbiAgICBjb25zdCBkaXNwbGF5Q291bnQgPSBXZWJHTFN0cmF0ZWd5Q29tbW9uTWV0aG9kLmdldERpc3BsYXlDb3VudChpc1ZSTWFpblBhc3MsIHRoaXMuX19lbmdpbmUuX3dlYlhSU3lzdGVtSWZFbmFibGVkKTtcblxuICAgIFdlYkdMU3RyYXRlZ3lDb21tb25NZXRob2Quc2V0V2ViR0xQYXJhbWV0ZXJzKHRoaXMuX19lbmdpbmUsIG1hdGVyaWFsLCBnbCk7XG5cbiAgICBfc2V0TWF0ZXJpYWxQYXJhbWV0ZXJzVG9HcHVXZWJHTFdpdGhvdXRJbnRlcm5hbFNldHRpbmcodGhpcy5fX2VuZ2luZSwgbWF0ZXJpYWwsIHNoYWRlclByb2dyYW0sIHRydWUpO1xuICAgIHRoaXMuX19iaW5kRW52aXJvbm1lbnRUZXh0dXJlcyhtYXRlcmlhbCwgc2hhZGVyUHJvZ3JhbSwgcmVuZGVyUGFzcywgdHJ1ZSk7XG5cbiAgICAvLyBBIGJ1ZmZlci1sZXNzIGRyYXcgaGFzIG5vIHJlbmRlciBxdWV1ZSwgc28gaXQgYXBwbGllcyB0aGUgYmxlbmQgb3B0LWluIG9mIGRlcHRoIHdyaXRlcyBpdHNlbGYuXG4gICAgV2ViR0xTdHJhdGVneUNvbW1vbk1ldGhvZC5zZXREZXB0aFdyaXRlQWxsb3dlZChcbiAgICAgIHRoaXMuX19lbmdpbmUsXG4gICAgICByZW5kZXJQYXNzLmRlcHRoV3JpdGVNYXNrICYmIG1hdGVyaWFsLl9pc1F1ZXVlRGVwdGhXcml0YWJsZSgpXG4gICAgKTtcbiAgICBXZWJHTFN0cmF0ZWd5Q29tbW9uTWV0aG9kLnNldERlcHRoU3RhdGUodGhpcy5fX2VuZ2luZSwgbWF0ZXJpYWwsIGdsKTtcbiAgICBXZWJHTFN0cmF0ZWd5Q29tbW9uTWV0aG9kLnNldFN0ZW5jaWxSZWZlcmVuY2UodGhpcy5fX2VuZ2luZSwgcmVuZGVyUGFzcy5zdGVuY2lsUmVmZXJlbmNlKTtcbiAgICBXZWJHTFN0cmF0ZWd5Q29tbW9uTWV0aG9kLnNldFN0ZW5jaWxTdGF0ZSh0aGlzLl9fZW5naW5lLCBtYXRlcmlhbCwgZ2wpO1xuXG4gICAgLy8gQSBidWZmZXItbGVzcyBkcmF3IGJpbmRzIG5vIHZlcnRleCBidWZmZXIsIHNvIHRoZSBzaGFkZXIgcmVhZHMgdGhlIGdlbmVyaWMgdmFsdWUgb2YgdGhlXG4gICAgLy8gbWF0ZXJpYWxTSUQgYXR0cmlidXRlLiBGdWxsLXNjcmVlbiBzaGFkZXJzIChibHVyLCBsdW1pbmFuY2UgZGV0ZWN0aW9uLCB0b25lIG1hcHBpbmcsIC4uLilcbiAgICAvLyBsb29rIHVwIHRoZWlyIHBhcmFtZXRlcnMgaW4gdGhlIGRhdGEgdGV4dHVyZSBieSBtYXRlcmlhbFNJRCwgc28gaXQgbXVzdCBiZSBzZXQgZm9yIHRoaXNcbiAgICAvLyBkcmF3OyBvdGhlcndpc2UgdGhleSByZWFkIGFub3RoZXIgbWF0ZXJpYWwncyByb3cgKG9yIGFuIHVuZGVmaW5lZCB2YWx1ZSkuIFRoZSBpbnN0YW5jZSBTSURcbiAgICAvLyBsb29rdXAgaXMgdW51c2VkIGJ5IHRoZXNlIHNoYWRlcnMsIGJ1dCBwcmVyZXF1aXNpdGVzIHN0aWxsIGRlY2xhcmVzIGl0cyB1bmlmb3Jtcywgc28ga2VlcFxuICAgIC8vIHRoZW0gZGVmaW5lZCBhcyB3ZWxsLlxuICAgIGNvbnN0IGdsdyA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuY3VycmVudFdlYkdMQ29udGV4dFdyYXBwZXI7XG4gICAgaWYgKGdsdyAhPSBudWxsICYmIHRoaXMuX191c2VNYXRlcmlhbFNpZEF0dHJpYnV0ZShnbHcpKSB7XG4gICAgICAvLyBUaGUgZGVmYXVsdCBWQU8gaGFzIG5vIGVuYWJsZWQgYXR0cmlidXRlIGFycmF5cywgc28gdGhlIGdlbmVyaWMgdmFsdWVzIGFyZSB1c2VkLlxuICAgICAgZ2wuYmluZFZlcnRleEFycmF5KG51bGwpO1xuICAgICAgZ2wudmVydGV4QXR0cmliSTR1aShWZXJ0ZXhBdHRyaWJ1dGUuTWF0ZXJpYWxTaWQuZ2V0QXR0cmlidXRlU2xvdCgpLCBtYXRlcmlhbC5tYXRlcmlhbFNJRCwgMCwgMCwgMCk7XG4gICAgICBnbC52ZXJ0ZXhBdHRyaWJJNHVpKFZlcnRleEF0dHJpYnV0ZS5JbnN0YW5jZS5nZXRBdHRyaWJ1dGVTbG90KCksIDAsIDAsIDAsIDApO1xuICAgICAgdGhpcy5fX3VwbG9hZGVyLnNldEluc3RhbmNlUmVtYXBJZGVudGl0eShnbCwgc2hhZGVyUHJvZ3JhbSk7XG4gICAgICB0aGlzLl9fdXBsb2FkZXIuc2V0SW5zdGFuY2VTaWREYXRhVGV4dHVyZUluZGljZXMoZ2wsIHNoYWRlclByb2dyYW0pO1xuICAgIH1cblxuICAgIGZvciAobGV0IGRpc3BsYXlJZHggPSAwOyBkaXNwbGF5SWR4IDwgZGlzcGxheUNvdW50OyBkaXNwbGF5SWR4KyspIHtcbiAgICAgIGlmIChpc1ZSTWFpblBhc3MpIHtcbiAgICAgICAgV2ViR0xTdHJhdGVneUNvbW1vbk1ldGhvZC5zZXRWUlZpZXdwb3J0KHRoaXMuX19lbmdpbmUsIHJlbmRlclBhc3MsIGRpc3BsYXlJZHgpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5zZXRWaWV3cG9ydCh0aGlzLl9fZW5naW5lLCByZW5kZXJQYXNzLmdldFZpZXdwb3J0KCkpO1xuICAgICAgfVxuICAgICAgdGhpcy5fX3VwbG9hZGVyLnNldEN1cnJlbnRDb21wb25lbnRTSURzRm9yRWFjaERpc3BsYXlJZHgocmVuZGVyUGFzcywgZGlzcGxheUlkeCBhcyAwIHwgMSwgaXNWUk1haW5QYXNzKTtcblxuICAgICAgdGhpcy5fX3VwbG9hZGVyLnVwbG9hZEN1cnJlbnRDb21wb25lbnRTSURzKGdsLCBzaGFkZXJQcm9ncmFtKTtcbiAgICAgIHRoaXMuX191cGxvYWRlci51cGxvYWRMaWdodENsdXN0ZXJWaWV3KGdsLCBzaGFkZXJQcm9ncmFtKTtcblxuICAgICAgaWYgKChzaGFkZXJQcm9ncmFtIGFzIGFueSkudnJTdGF0ZSAhPSBudWxsICYmIGlzVlJNYWluUGFzcykge1xuICAgICAgICBjb25zdCB2clN0YXRlID0gdGhpcy5fX2VuZ2luZS5nbG9iYWxEYXRhUmVwb3NpdG9yeS5nZXRWYWx1ZSgndnJTdGF0ZScsIDApIGFzIFZlY3RvcjI7XG4gICAgICAgIHZyU3RhdGUuX3ZbMF0gPSAxO1xuICAgICAgICB2clN0YXRlLl92WzFdID0gZGlzcGxheUNvdW50ID4gMSA/IGRpc3BsYXlJZHggOiAwO1xuICAgICAgICAoc2hhZGVyUHJvZ3JhbSBhcyBhbnkpLl9nbC51bmlmb3JtMml2KChzaGFkZXJQcm9ncmFtIGFzIGFueSkudnJTdGF0ZSwgdnJTdGF0ZS5fdik7XG4gICAgICB9XG5cbiAgICAgIGdsLmRyYXdBcnJheXMoXG4gICAgICAgIHJlbmRlclBhc3MuX3ByaW1pdGl2ZU1vZGVGb3JCdWZmZXJMZXNzUmVuZGVyaW5nLmluZGV4LFxuICAgICAgICAwLFxuICAgICAgICByZW5kZXJQYXNzLl9kcmF3VmVydGV4TnVtYmVyRm9yQnVmZmVyTGVzc1JlbmRlcmluZ1xuICAgICAgKTtcbiAgICB9XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKiogV2hldGhlciB0aGUgcGVyLXZlcnRleCBtYXRlcmlhbFNJRCAvIGluc3RhbmNlQmFzZSBhdHRyaWJ1dGUgcGF0aCBpcyBhY3RpdmUuICovXG4gIHByaXZhdGUgX191c2VNYXRlcmlhbFNpZEF0dHJpYnV0ZShnbHc6IFdlYkdMQ29udGV4dFdyYXBwZXIpOiBib29sZWFuIHtcbiAgICByZXR1cm4gKFxuICAgICAgdGhpcy5fX2VuZ2luZS5jb25maWcuaXNNdWx0aURyYXdFbmFibGVkICYmXG4gICAgICBnbHcud2ViZ2wyRXh0TUQgIT0gbnVsbCAmJlxuICAgICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5pbnN0YW5jZVNpZFRhYmxlLmlzU3VwcG9ydGVkXG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBCaW5kcyB0aGUgVkFPIHZhcmlhbnQgbWF0Y2hpbmcgdGhlIGVmZmVjdGl2ZSBtYXRlcmlhbCBhbmQgc2V0cyB0aGUgZ2VuZXJpY1xuICAgKiBtYXRlcmlhbFNJRCB3aGVuIHRoZSBwZXItdmVydGV4IG1hdGVyaWFsU0lEIGJ1ZmZlciBtdXN0IG5vdCBiZSB1c2VkXG4gICAqIChub24tZ3JvdXBlZCBwcmltaXRpdmVzIGFuZCByZW5kZXItcGFzcyBtYXRlcmlhbCBvdmVycmlkZXMpLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2JpbmRNdWx0aURyYXdWZXJ0ZXhEYXRhRm9yTWF0ZXJpYWwoXG4gICAgcHJpbWl0aXZlOiBQcmltaXRpdmUsXG4gICAgbWF0ZXJpYWw6IE1hdGVyaWFsLFxuICAgIGdsdzogV2ViR0xDb250ZXh0V3JhcHBlclxuICApOiB2b2lkIHtcbiAgICBjb25zdCBzbG90ID0gVmVydGV4QXR0cmlidXRlLk1hdGVyaWFsU2lkLmdldEF0dHJpYnV0ZVNsb3QoKTtcbiAgICBjb25zdCBncm91cCA9IHByaW1pdGl2ZS5fbXVsdGlEcmF3R3JvdXA7XG4gICAgY29uc3QgZ2wgPSBnbHcuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG4gICAgaWYgKGdyb3VwID09IG51bGwgfHwgZ3JvdXAudmVydGV4SGFuZGxlcyA9PSBudWxsKSB7XG4gICAgICAvLyBMZWdhY3kgVkFPOiB0aGUgYXR0cmlidXRlIGlzIGRpc2FibGVkIGFuZCByZWFkcyB0aGUgZ2VuZXJpYyB2YWx1ZS5cbiAgICAgIGdsLnZlcnRleEF0dHJpYkk0dWkoc2xvdCwgbWF0ZXJpYWwubWF0ZXJpYWxTSUQsIDAsIDAsIDApO1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCBpc1BlclZlcnRleE1hdGVyaWFsID0gbWF0ZXJpYWwgPT09IHByaW1pdGl2ZS5tYXRlcmlhbDtcbiAgICBjb25zdCB2YW9IYW5kbGUgPSBpc1BlclZlcnRleE1hdGVyaWFsID8gZ3JvdXAudmVydGV4SGFuZGxlcy52YW9IYW5kbGUgOiBncm91cC5nZW5lcmljTWF0ZXJpYWxTaWRWYW9IYW5kbGU7XG4gICAgaWYgKHZhb0hhbmRsZSAhPSBudWxsKSB7XG4gICAgICBjb25zdCB2YW8gPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmdldFdlYkdMUmVzb3VyY2UodmFvSGFuZGxlKSBhcyBXZWJHTFZlcnRleEFycmF5T2JqZWN0T0VTO1xuICAgICAgaWYgKHZhbyAhPSBudWxsKSB7XG4gICAgICAgIGdsdy5iaW5kVmVydGV4QXJyYXkodmFvKTtcbiAgICAgIH1cbiAgICB9XG4gICAgaWYgKCFpc1BlclZlcnRleE1hdGVyaWFsKSB7XG4gICAgICBnbC52ZXJ0ZXhBdHRyaWJJNHVpKHNsb3QsIG1hdGVyaWFsLm1hdGVyaWFsU0lELCAwLCAwLCAwKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogSW50ZXJuYWwgcmVuZGVyaW5nIGltcGxlbWVudGF0aW9uIGZvciBpbmRpdmlkdWFsIHByaW1pdGl2ZXMuXG4gICAqIFRoaXMgbWV0aG9kIGhhbmRsZXMgdGhlIGNvbXBsZXRlIHJlbmRlcmluZyBwaXBlbGluZSBmb3IgYSBzaW5nbGUgcHJpbWl0aXZlLFxuICAgKiBpbmNsdWRpbmcgc2hhZGVyIHNldHVwLCBtYXRlcmlhbCBjb25maWd1cmF0aW9uLCBhbmQgZHJhdyBjYWxscy5cbiAgICpcbiAgICogQHBhcmFtIHByaW1pdGl2ZVVpZCAtIFVuaXF1ZSBpZGVudGlmaWVyIG9mIHRoZSBwcmltaXRpdmUgdG8gcmVuZGVyXG4gICAqIEBwYXJhbSBnbHcgLSBUaGUgV2ViR0wgY29udGV4dCB3cmFwcGVyXG4gICAqIEBwYXJhbSByZW5kZXJQYXNzIC0gVGhlIGN1cnJlbnQgcmVuZGVyIHBhc3MgY29uZmlndXJhdGlvblxuICAgKiBAcGFyYW0gaXNWUk1haW5QYXNzIC0gV2hldGhlciB0aGlzIGlzIGEgVlIgbWFpbiByZW5kZXJpbmcgcGFzc1xuICAgKiBAcGFyYW0gZGlzcGxheUNvdW50IC0gTnVtYmVyIG9mIGRpc3BsYXlzIHRvIHJlbmRlciB0byAoMSBmb3Igbm9ybWFsLCAyIGZvciBzdGVyZW8gVlIpXG4gICAqIEByZXR1cm5zIHRydWUgaWYgdGhlIHByaW1pdGl2ZSB3YXMgc3VjY2Vzc2Z1bGx5IHJlbmRlcmVkLCBmYWxzZSBvdGhlcndpc2VcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgcGVyZm9ybXMgdGhlIGZvbGxvd2luZyBvcGVyYXRpb25zOlxuICAgKiAtIFZhbGlkYXRlcyB0aGUgcHJpbWl0aXZlIGFuZCByZXRyaWV2ZXMgYXNzb2NpYXRlZCBtZXNoIGFuZCBtYXRlcmlhbFxuICAgKiAtIFNldHMgdXAgc2hhZGVyIHByb2dyYW0gaWYgbmVlZGVkICh3aXRoIGNhY2hpbmcgZm9yIHBlcmZvcm1hbmNlKVxuICAgKiAtIENvbmZpZ3VyZXMgdmVydGV4IGRhdGEgYW5kIFZBTy9WQk8gYmluZGluZ3NcbiAgICogLSBTZXRzIG1hdGVyaWFsIHBhcmFtZXRlcnMgYW5kIHVuaWZvcm1zXG4gICAqIC0gSGFuZGxlcyBwZXItZGlzcGxheSByZW5kZXJpbmcgZm9yIFZSIHN0ZXJlb1xuICAgKiAtIEV4ZWN1dGVzIGRyYXcgY2FsbHMgKGluc3RhbmNlZCByZW5kZXJpbmcgZm9yIG11bHRpcGxlIG1lc2ggZW50aXRpZXMpXG4gICAqXG4gICAqIFRoZSBtZXRob2Qgb3B0aW1pemVzIHBlcmZvcm1hbmNlIGJ5IGNhY2hpbmcgc2hhZGVyIHByb2dyYW1zIGFuZCBtYXRlcmlhbHNcbiAgICogYmV0d2VlbiBkcmF3IGNhbGxzIGFuZCBvbmx5IHVwZGF0aW5nIEdQVSBzdGF0ZSB3aGVuIG5lY2Vzc2FyeS5cbiAgICovXG4gIHJlbmRlcklubmVyKFxuICAgIHByaW1pdGl2ZVVpZDogUHJpbWl0aXZlVUlELFxuICAgIGdsdzogV2ViR0xDb250ZXh0V3JhcHBlcixcbiAgICByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLFxuICAgIGlzVlJNYWluUGFzczogYm9vbGVhbixcbiAgICBkaXNwbGF5Q291bnQ6IG51bWJlcixcbiAgICBkZWZlcnJlZERyYXc/OiBEZWZlcnJlZE11bHRpRHJhdyxcbiAgICBwcmltaXRpdmVBcmc/OiBQcmltaXRpdmVcbiAgKSB7XG4gICAgY29uc3QgZ2wgPSBnbHcuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG4gICAgY29uc3QgcHJpbWl0aXZlID0gcHJpbWl0aXZlQXJnID8/IFByaW1pdGl2ZS5nZXRQcmltaXRpdmUocHJpbWl0aXZlVWlkKTtcbiAgICBpZiAocHJpbWl0aXZlID09IG51bGwpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgY29uc3QgbWVzaCA9IHByaW1pdGl2ZS5tZXNoIGFzIE1lc2g7XG4gICAgY29uc3QgZW50aXR5ID0gbWVzaC5tZXNoRW50aXRpZXNJbm5lclswXTsgLy8gZ2V0IGJhc2UgbWVzaCBmb3IgaW5zdGFuY2luZyBkcmF3XG4gICAgLy8gc2V0dXAgc2hhZGVyIHByb2dyYW1cbiAgICBjb25zdCBtYXRlcmlhbDogTWF0ZXJpYWwgPSByZW5kZXJQYXNzLmdldEFwcHJvcHJpYXRlTWF0ZXJpYWwocHJpbWl0aXZlKTtcbiAgICB0aGlzLl9fcmVzb3VyY2VzLnNldHVwU2hhZGVyUHJvZ3JhbShtYXRlcmlhbCwgcHJpbWl0aXZlKTtcblxuICAgIC8vIFBlci1pbnN0YW5jZSBjdWxsaW5nOiBkcmF3IG9ubHkgdGhlIGluc3RhbmNlcyB0aGF0IHdlcmUgbm90IGN1bGxlZCBpbiB0aGlzIHJlbmRlciBwYXNzLlxuICAgIC8vIFdpdGhvdXQgdGhpcywgZXZlcnkgaW5zdGFuY2Ugc2hhcmluZyB0aGUgbWVzaCBpcyBza2lubmVkIGFuZCByYXN0ZXJpemVkIGV2ZW4gd2hlbiBpdCBpc1xuICAgIC8vIG91dHNpZGUgdGhlIHZpZXcgZnJ1c3R1bSwgd2hpY2ggZG9taW5hdGVzIHRoZSBHUFUgdGltZSBvZiBjcm93ZCBzY2VuZXMuXG4gICAgY29uc3QgaW5zdGFuY2VDdWxsaW5nU3RhdGUgPSBNZXNoUmVuZGVyZXJDb21wb25lbnQuX2dldEluc3RhbmNlQ3VsbGluZ1N0YXRlKHJlbmRlclBhc3MpO1xuICAgIGNvbnN0IGluc3RhbmNlQ291bnQgPSBtZXNoLl93ZWJnbFJlc291cmNlcy5wYWNrVmlzaWJsZUluc3RhbmNlc1RvVmFyaWF0aW9uVkJPKFxuICAgICAgaW5zdGFuY2VDdWxsaW5nU3RhdGU/LmN1bGxlZEVudGl0eVN0YW1wLFxuICAgICAgaW5zdGFuY2VDdWxsaW5nU3RhdGU/LmN1bGxUaWNrID8/IDBcbiAgICApO1xuICAgIGlmIChpbnN0YW5jZUNvdW50ID09PSAwKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuXG4gICAgY29uc3QgcHJpbWl0aXZlSW5kZXggPSBtZXNoLmdldFByaW1pdGl2ZUluZGV4SW5NZXNoKHByaW1pdGl2ZSk7XG4gICAgdGhpcy5fX3Jlc291cmNlcy5hdHRhY2hWZXJ0ZXhEYXRhSW5uZXIobWVzaCwgcHJpbWl0aXZlLCBwcmltaXRpdmVJbmRleCwgZ2x3LCBtZXNoLl92YXJpYXRpb25WQk9VaWQpO1xuICAgIGlmICh0aGlzLl9fdXNlTWF0ZXJpYWxTaWRBdHRyaWJ1dGUoZ2x3KSkge1xuICAgICAgdGhpcy5fX2JpbmRNdWx0aURyYXdWZXJ0ZXhEYXRhRm9yTWF0ZXJpYWwocHJpbWl0aXZlLCBtYXRlcmlhbCwgZ2x3KTtcbiAgICB9XG5cbiAgICBsZXQgZmlyc3RUaW1lRm9yU2hhZGVyUHJvZ3JhbSA9IGZhbHNlO1xuICAgIGxldCBmaXJzdFRpbWVGb3JNYXRlcmlhbCA9IGZhbHNlO1xuICAgIGNvbnN0IHNoYWRlclByb2dyYW1VaWQgPSBtYXRlcmlhbC5nZXRTaGFkZXJQcm9ncmFtVWlkKHByaW1pdGl2ZSk7XG4gICAgLy8gQ2hlY2tlZCBmb3IgZXZlcnkgcHJpbWl0aXZlOiBhIHByb2dyYW0gdGhhdCBmYWlsZWQgaGFzIHRoZSBpbnZhbGlkIHVpZCwgd2hpY2ggaXMgYWxzbyB0aGUgaW5pdGlhbCB2YWx1ZSBvZiB0aGVcbiAgICAvLyBsYXN0IHNoYWRlciwgc28gYSBjaGVjayBpbnNpZGUgdGhlIHByb2dyYW0gY2hhbmdlIGJlbG93IHdvdWxkIGxldCBpdCB0aHJvdWdoLlxuICAgIGlmIChpc1NraXBEcmF3aW5nKG1hdGVyaWFsLCBwcmltaXRpdmUpKSB7XG4gICAgICB0aGlzLl9fcmVzb3VyY2VzLmRldHRhY2hWZXJ0ZXhEYXRhKGdsdyk7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGlmIChzaGFkZXJQcm9ncmFtVWlkICE9PSB0aGlzLl9fbGFzdFNoYWRlciB8fCAoZ2wgYXMgYW55KS5fX2NoYW5nZWRQcm9ncmFtKSB7XG4gICAgICBjb25zdCBzaGFkZXJQcm9ncmFtID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5nZXRXZWJHTFJlc291cmNlKHNoYWRlclByb2dyYW1VaWQpISBhcyBXZWJHTFByb2dyYW07XG4gICAgICBnbC51c2VQcm9ncmFtKHNoYWRlclByb2dyYW0pO1xuICAgICAgKGdsIGFzIGFueSkuX19jaGFuZ2VkUHJvZ3JhbSA9IGZhbHNlO1xuICAgICAgLy8gQmluZCBEYXRhVGV4dHVyZVxuICAgICAgdGhpcy5fX3VwbG9hZGVyLmJpbmREYXRhVGV4dHVyZShnbCwgc2hhZGVyUHJvZ3JhbSk7XG5cbiAgICAgIC8vIGdsLnVuaWZvcm0xaSgoc2hhZGVyUHJvZ3JhbSBhcyBhbnkpLmlzTWFpblZyLCBpc1ZSTWFpblBhc3MgPyAxIDogMCk7IC8vIFZSIE11bHRpVmlldyBpcyBub3Qgc3VwcG9ydGVkIHlldFxuXG4gICAgICB0aGlzLl9fc2hhZGVyUHJvZ3JhbSA9IHNoYWRlclByb2dyYW07XG4gICAgICBmaXJzdFRpbWVGb3JTaGFkZXJQcm9ncmFtID0gdHJ1ZTtcbiAgICAgIGZpcnN0VGltZUZvck1hdGVyaWFsID0gdHJ1ZTtcbiAgICB9XG4gICAgaWYgKHRoaXMuX19sYXN0TWF0ZXJpYWw/LmRlcmVmKCkgIT09IG1hdGVyaWFsKSB7XG4gICAgICBmaXJzdFRpbWVGb3JNYXRlcmlhbCA9IHRydWU7XG4gICAgICB0aGlzLl9fbGFzdE1hdGVyaWFsID0gbmV3IFdlYWtSZWYobWF0ZXJpYWwpO1xuICAgIH1cbiAgICBpZiAodGhpcy5fX2xhc3RNYXRlcmlhbFN0YXRlVmVyc2lvbiAhPT0gbWF0ZXJpYWwuc3RhdGVWZXJzaW9uKSB7XG4gICAgICBmaXJzdFRpbWVGb3JNYXRlcmlhbCA9IHRydWU7XG4gICAgICB0aGlzLl9fbGFzdE1hdGVyaWFsU3RhdGVWZXJzaW9uID0gbWF0ZXJpYWwuc3RhdGVWZXJzaW9uO1xuICAgIH1cblxuICAgIGlmICh0aGlzLl9fdXNlTWF0ZXJpYWxTaWRBdHRyaWJ1dGUoZ2x3KSAmJiB0aGlzLl9fc2hhZGVyUHJvZ3JhbSAhPSBudWxsKSB7XG4gICAgICB0aGlzLl9fdXBsb2FkZXIuc2V0SW5zdGFuY2VSZW1hcElkZW50aXR5KGdsLCB0aGlzLl9fc2hhZGVyUHJvZ3JhbSk7XG4gICAgICB0aGlzLl9fdXBsb2FkZXIuc2V0SW5zdGFuY2VTaWREYXRhVGV4dHVyZUluZGljZXMoZ2wsIHRoaXMuX19zaGFkZXJQcm9ncmFtKTtcbiAgICB9XG5cbiAgICBjb25zdCByZW5kZXJpbmdBcmc6IFJlbmRlcmluZ0FyZ1dlYkdMID0ge1xuICAgICAgZ2x3OiBnbHcsXG4gICAgICBlbnRpdHk6IGVudGl0eSxcbiAgICAgIHdvcmxkTWF0cml4OiBlbnRpdHkuZ2V0U2NlbmVHcmFwaCgpIS5tYXRyaXhJbm5lcixcbiAgICAgIG5vcm1hbE1hdHJpeDogZW50aXR5LmdldFNjZW5lR3JhcGgoKSEubm9ybWFsTWF0cml4SW5uZXIsXG4gICAgICBpc0JpbGxib2FyZDogZW50aXR5LmdldFNjZW5lR3JhcGgoKS5pc0JpbGxib2FyZCxcbiAgICAgIGlzVmlzaWJsZTogZW50aXR5LmdldFNjZW5lR3JhcGgoKS5pc1Zpc2libGUsXG4gICAgICBsaWdodENvbXBvbmVudHM6IHRoaXMuX19yZXNvdXJjZXMuZ2V0TGlnaHRDb21wb25lbnRzKCkhLFxuICAgICAgcmVuZGVyUGFzczogcmVuZGVyUGFzcyxcbiAgICAgIHByaW1pdGl2ZTogcHJpbWl0aXZlLFxuICAgICAgaXNWcjogaXNWUk1haW5QYXNzLFxuICAgICAgZGlzcGxheUlkeDogLTEsXG4gICAgfTtcblxuICAgIGlmIChmaXJzdFRpbWVGb3JTaGFkZXJQcm9ncmFtKSB7XG4gICAgICBtYXRlcmlhbC5fbWF0ZXJpYWxDb250ZW50Ll9zZXRJbnRlcm5hbFNldHRpbmdQYXJhbWV0ZXJzVG9HcHVXZWJHTFBlclNoYWRlclByb2dyYW0oe1xuICAgICAgICBlbmdpbmU6IHRoaXMuX19lbmdpbmUsXG4gICAgICAgIG1hdGVyaWFsLFxuICAgICAgICBzaGFkZXJQcm9ncmFtOiB0aGlzLl9fc2hhZGVyUHJvZ3JhbSEsXG4gICAgICAgIGZpcnN0VGltZTogZmlyc3RUaW1lRm9yU2hhZGVyUHJvZ3JhbSxcbiAgICAgICAgYXJnczogcmVuZGVyaW5nQXJnLFxuICAgICAgfSk7XG4gICAgfVxuICAgIHRoaXMuX19iaW5kRW52aXJvbm1lbnRUZXh0dXJlcyhtYXRlcmlhbCwgdGhpcy5fX3NoYWRlclByb2dyYW0hLCByZW5kZXJQYXNzLCBmaXJzdFRpbWVGb3JTaGFkZXJQcm9ncmFtKTtcblxuICAgIGlmIChmaXJzdFRpbWVGb3JNYXRlcmlhbCkge1xuICAgICAgdGhpcy5fX3VwbG9hZGVyLnNldEN1cnJlbnRDb21wb25lbnRTSURzRm9yRWFjaFByaW1pdGl2ZShnbCwgbWF0ZXJpYWwsIHRoaXMuX19zaGFkZXJQcm9ncmFtISk7XG5cbiAgICAgIFdlYkdMU3RyYXRlZ3lDb21tb25NZXRob2Quc2V0V2ViR0xQYXJhbWV0ZXJzKHRoaXMuX19lbmdpbmUsIG1hdGVyaWFsLCBnbCk7XG5cbiAgICAgIF9zZXRNYXRlcmlhbFBhcmFtZXRlcnNUb0dwdVdlYkdMKHtcbiAgICAgICAgZW5naW5lOiB0aGlzLl9fZW5naW5lLFxuICAgICAgICBtYXRlcmlhbDogbWF0ZXJpYWwsXG4gICAgICAgIHNoYWRlclByb2dyYW06IHRoaXMuX19zaGFkZXJQcm9ncmFtISxcbiAgICAgICAgZmlyc3RUaW1lOiBmaXJzdFRpbWVGb3JNYXRlcmlhbCxcbiAgICAgICAgYXJnczogcmVuZGVyaW5nQXJnLFxuICAgICAgfSk7XG4gICAgfVxuICAgIG1hdGVyaWFsLl9tYXRlcmlhbENvbnRlbnQuX3NldEludGVybmFsU2V0dGluZ1BhcmFtZXRlcnNUb0dwdVdlYkdMUGVyUHJpbWl0aXZlKHtcbiAgICAgIGVuZ2luZTogdGhpcy5fX2VuZ2luZSxcbiAgICAgIG1hdGVyaWFsOiBtYXRlcmlhbCxcbiAgICAgIHNoYWRlclByb2dyYW06IHRoaXMuX19zaGFkZXJQcm9ncmFtISxcbiAgICAgIGZpcnN0VGltZTogZmlyc3RUaW1lRm9yTWF0ZXJpYWwsXG4gICAgICBhcmdzOiByZW5kZXJpbmdBcmcsXG4gICAgfSk7XG5cbiAgICAvLyBFdmVyeSBkcmF3OiB0aGUgZGVwdGggd3JpdGVzIGEgcmVuZGVyIHBhc3MgYWxsb3dzIGNoYW5nZSBiZXR3ZWVuIGl0cyBxdWV1ZXMuXG4gICAgV2ViR0xTdHJhdGVneUNvbW1vbk1ldGhvZC5zZXREZXB0aFN0YXRlKHRoaXMuX19lbmdpbmUsIG1hdGVyaWFsLCBnbCk7XG4gICAgV2ViR0xTdHJhdGVneUNvbW1vbk1ldGhvZC5zZXRTdGVuY2lsU3RhdGUodGhpcy5fX2VuZ2luZSwgbWF0ZXJpYWwsIGdsKTtcblxuICAgIGZvciAobGV0IGRpc3BsYXlJZHggPSAwOyBkaXNwbGF5SWR4IDwgZGlzcGxheUNvdW50OyBkaXNwbGF5SWR4KyspIHtcbiAgICAgIGlmIChpc1ZSTWFpblBhc3MpIHtcbiAgICAgICAgV2ViR0xTdHJhdGVneUNvbW1vbk1ldGhvZC5zZXRWUlZpZXdwb3J0KHRoaXMuX19lbmdpbmUsIHJlbmRlclBhc3MsIGRpc3BsYXlJZHgpO1xuICAgICAgfVxuICAgICAgdGhpcy5fX3VwbG9hZGVyLnNldEN1cnJlbnRDb21wb25lbnRTSURzRm9yRWFjaERpc3BsYXlJZHgocmVuZGVyUGFzcywgZGlzcGxheUlkeCBhcyAwIHwgMSwgaXNWUk1haW5QYXNzKTtcblxuICAgICAgdGhpcy5fX3VwbG9hZGVyLnVwbG9hZEN1cnJlbnRDb21wb25lbnRTSURzKGdsLCB0aGlzLl9fc2hhZGVyUHJvZ3JhbSEpO1xuICAgICAgdGhpcy5fX3VwbG9hZGVyLnVwbG9hZExpZ2h0Q2x1c3RlclZpZXcoZ2wsIHRoaXMuX19zaGFkZXJQcm9ncmFtISk7XG5cbiAgICAgIGlmICgodGhpcy5fX3NoYWRlclByb2dyYW0gYXMgYW55KS52clN0YXRlICE9IG51bGwgJiYgaXNWUk1haW5QYXNzICYmIGRpc3BsYXlDb3VudCA+IDEpIHtcbiAgICAgICAgY29uc3QgdnJTdGF0ZSA9IHRoaXMuX19lbmdpbmUuZ2xvYmFsRGF0YVJlcG9zaXRvcnkuZ2V0VmFsdWUoJ3ZyU3RhdGUnLCAwKSBhcyBWZWN0b3IyO1xuICAgICAgICB2clN0YXRlLl92WzBdID0gaXNWUk1haW5QYXNzID8gMSA6IDA7XG4gICAgICAgIHZyU3RhdGUuX3ZbMV0gPSBkaXNwbGF5SWR4O1xuICAgICAgICAodGhpcy5fX3NoYWRlclByb2dyYW0gYXMgYW55KS5fZ2wudW5pZm9ybTJpdigodGhpcy5fX3NoYWRlclByb2dyYW0gYXMgYW55KS52clN0YXRlLCB2clN0YXRlLl92KTtcbiAgICAgIH1cblxuICAgICAgY29uc3QgdXNlSW5zdGFuY2VTaWRUZXh0dXJlID1cbiAgICAgICAgdGhpcy5fX2VuZ2luZS5jb25maWcuaXNNdWx0aURyYXdFbmFibGVkICYmXG4gICAgICAgIGdsdy53ZWJnbDJFeHRNRCAhPSBudWxsICYmXG4gICAgICAgIHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuaW5zdGFuY2VTaWRUYWJsZS5pc1N1cHBvcnRlZDtcbiAgICAgIGlmICh1c2VJbnN0YW5jZVNpZFRleHR1cmUgJiYgcHJpbWl0aXZlLl9tdWx0aURyYXdHcm91cCA9PSBudWxsKSB7XG4gICAgICAgIC8vIEEgZ3JvdXBlZCBwcmltaXRpdmUgZHJhd3Mgd2l0aCB0aGUgbXVsdGktZHJhdyBncm91cCBWQU8sIHdoaWNoIGVuYWJsZXMgdGhlXG4gICAgICAgIC8vIHBlci12ZXJ0ZXggaW5zdGFuY2VCYXNlIGF0dHJpYnV0ZSwgc28gdGhlIGdlbmVyaWMgdmFsdWUgd291bGQgYmUgaWdub3JlZC5cbiAgICAgICAgLy8gT25seSB0aGUgbGVnYWN5IFZBTyBuZWVkcyBpdCAoaXRzIGluc3RhbmNlIGF0dHJpYnV0ZSBpcyBkaXNhYmxlZCkuXG4gICAgICAgIC8vIFRoZSBzaGFkZXIgYWRkcyBnbF9JbnN0YW5jZUlEIGFuZCByZXNvbHZlcyB0aGUgdmlzaWJsZSBpbnN0YW5jZSB0aHJvdWdoIHRoZSByZW1hcCB0YWJsZS5cbiAgICAgICAgZ2wudmVydGV4QXR0cmliSTR1aShcbiAgICAgICAgICBWZXJ0ZXhBdHRyaWJ1dGUuSW5zdGFuY2UuZ2V0QXR0cmlidXRlU2xvdCgpLFxuICAgICAgICAgIE1hdGgubWF4KDAsIG1lc2guX3dlYmdsUmVzb3VyY2VzLmluc3RhbmNlU2lkQmFzZSksXG4gICAgICAgICAgMCxcbiAgICAgICAgICAwLFxuICAgICAgICAgIDBcbiAgICAgICAgKTtcbiAgICAgIH1cblxuICAgICAgY29uc3QgaW5kaWNlc0FjY2Vzc29yID0gcHJpbWl0aXZlLmluZGljZXNBY2Nlc3NvcjtcbiAgICAgIGNvbnN0IGluZGV4ZWQgPSBpbmRpY2VzQWNjZXNzb3IgIT0gbnVsbDtcbiAgICAgIGNvbnN0IGluZGV4Qml0U2l6ZSA9IHByaW1pdGl2ZS5nZXRSZW5kZXJJbmRleEJpdFNpemUoKTtcbiAgICAgIGNvbnN0IGluZGV4VHlwZSA9IGluZGV4Qml0U2l6ZSA9PT0gJ3VpbnQzMicgPyBnbC5VTlNJR05FRF9JTlQgOiBnbC5VTlNJR05FRF9TSE9SVDtcbiAgICAgIGNvbnN0IG11bHRpRHJhd0VudHJ5ID0gcHJpbWl0aXZlLl9tdWx0aURyYXdFbnRyeTtcbiAgICAgIGNvbnN0IGluZGV4Qnl0ZU9mZnNldCA9IG11bHRpRHJhd0VudHJ5Py5pbmRleEJ5dGVPZmZzZXQgPz8gMDtcbiAgICAgIGNvbnN0IGZpcnN0VmVydGV4ID0gbXVsdGlEcmF3RW50cnk/LnZlcnRleE9mZnNldCA/PyAwO1xuXG4gICAgICBpZiAoZGVmZXJyZWREcmF3ICE9IG51bGwpIHtcbiAgICAgICAgZGVmZXJyZWREcmF3LnByaW1pdGl2ZSA9IHByaW1pdGl2ZTtcbiAgICAgICAgZGVmZXJyZWREcmF3Lm1lc2ggPSBtZXNoO1xuICAgICAgICBkZWZlcnJlZERyYXcuaW5kZXhlZCA9IGluZGV4ZWQ7XG4gICAgICAgIGRlZmVycmVkRHJhdy5tb2RlID0gcHJpbWl0aXZlLnByaW1pdGl2ZU1vZGUuaW5kZXg7XG4gICAgICAgIGRlZmVycmVkRHJhdy5pbmRleEJpdFNpemUgPSBpbmRleEJpdFNpemU7XG4gICAgICAgIGRlZmVycmVkRHJhdy5jb3VudCA9IGluZGV4ZWQgPyBpbmRpY2VzQWNjZXNzb3IhLmVsZW1lbnRDb3VudCA6IHByaW1pdGl2ZS5nZXRWZXJ0ZXhDb3VudEFzVmVydGljZXNCYXNlZCgpO1xuICAgICAgICBkZWZlcnJlZERyYXcub2Zmc2V0ID0gaW5kZXhlZCA/IGluZGV4Qnl0ZU9mZnNldCA6IGZpcnN0VmVydGV4O1xuICAgICAgICBkZWZlcnJlZERyYXcuaW5zdGFuY2VDb3VudCA9IGluc3RhbmNlQ291bnQ7XG4gICAgICB9IGVsc2UgaWYgKGluZGV4ZWQpIHtcbiAgICAgICAgZ2wuZHJhd0VsZW1lbnRzSW5zdGFuY2VkKFxuICAgICAgICAgIHByaW1pdGl2ZS5wcmltaXRpdmVNb2RlLmluZGV4LFxuICAgICAgICAgIGluZGljZXNBY2Nlc3NvciEuZWxlbWVudENvdW50LFxuICAgICAgICAgIGluZGV4VHlwZSxcbiAgICAgICAgICBpbmRleEJ5dGVPZmZzZXQsXG4gICAgICAgICAgaW5zdGFuY2VDb3VudFxuICAgICAgICApO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgZ2wuZHJhd0FycmF5c0luc3RhbmNlZChcbiAgICAgICAgICBwcmltaXRpdmUucHJpbWl0aXZlTW9kZS5pbmRleCxcbiAgICAgICAgICBmaXJzdFZlcnRleCxcbiAgICAgICAgICBwcmltaXRpdmUuZ2V0VmVydGV4Q291bnRBc1ZlcnRpY2VzQmFzZWQoKSxcbiAgICAgICAgICBpbnN0YW5jZUNvdW50XG4gICAgICAgICk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgdGhpcy5fX2xhc3RTaGFkZXIgPSBzaGFkZXJQcm9ncmFtVWlkO1xuICAgIC8vIFRoZSBWQU8gaXMgbGVmdCBib3VuZCBvbiBwdXJwb3NlOiB1bmJpbmRpbmcgaXQgYWZ0ZXIgZXZlcnkgZHJhdyBpc3N1ZWQgdGhyZWUgZXh0cmEgR0wgY2FsbHNcbiAgICAvLyBwZXIgZHJhdy4gVGhlIG5leHQgZHJhdyBiaW5kcyBpdHMgb3duIFZBTywgYW5kIGNvbW1vbl8kcmVuZGVyKCkgZGV0YWNoZXMgb25jZSBhdCB0aGUgZW5kLlxuXG4gICAgcmV0dXJuIHRydWU7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFDQSxTQUFTLDZCQUE2QjtBQUN0QyxTQUFTLHVCQUF1QjtBQUVoQyxTQUFTLGlCQUFpQjtBQUcxQixTQUFTLCtCQUErQjtBQUN4QyxTQUFTLHFCQUFxQjtBQU05QixTQUFTLG9DQUFvQztBQUM3QztBQUFBLEVBQ0U7QUFBQSxFQUNBO0FBQUEsT0FDSztBQUVQLE9BQU8sK0JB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VSw4QkFBOEI7QUFDdkcscUJBQWEsU0FBUyxVQUFVLGtCQUFrQjtBQUNsRCxxQkFBYSxnQkFBZ0I7QUFBQSxNQUMvQixXQUFXLFNBQVM7QUFDbEIsV0FBRztBQUFBLFVBQ0QsVUFBVSxjQUFjO0FBQUEsVUFDeEIsZ0JBQWlCO0FBQUEsVUFDakI7QUFBQSxVQUNBO0FBQUEsVUFDQTtBQUFBLFFBQ0Y7QUFBQSxNQUNGLE9BQU87QUFDTCxXQUFHO0FBQUEsVUFDRCxVQUFVLGNBQWM7QUFBQSxVQUN4QjtBQUFBLFVBQ0EsVUFBVSw4QkFBOEI7QUFBQSxVQUN4QztBQUFBLFFBQ0Y7QUFBQSxNQUNGO0FBQUEsSUFDRjtBQUVBLFNBQUtILEtBQWU7QUFJcEIsV0FBTztBQUFBLEVBQ1Q7QUFDRjsiLAogICJuYW1lcyI6IFsiX19sYXN0U2hhZGVyIiwgIl9fbGFzdE1hdGVyaWFsU3RhdGVWZXJzaW9uIiwgIl9fYm91bmRFbnZpcm9ubWVudEtleSIsICJfX2VuZ2luZSIsICJfX3VwbG9hZGVyIiwgIl9fcmVzb3VyY2VzIiwgIl9fYmluZEVudmlyb25tZW50VGV4dHVyZXMiLCAiX191c2VNYXRlcmlhbFNpZEF0dHJpYnV0ZSIsICJfX2JpbmRNdWx0aURyYXdWZXJ0ZXhEYXRhRm9yTWF0ZXJpYWwiLCAiX19jaGFuZ2VkUHJvZ3JhbSIsICJfX3NoYWRlclByb2dyYW0iLCAiX19sYXN0TWF0ZXJpYWwiXQp9Cg==
