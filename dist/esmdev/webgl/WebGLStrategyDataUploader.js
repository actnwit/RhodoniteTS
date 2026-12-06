// src/webgl/WebGLStrategyDataUploader.ts
import { CameraComponent } from "../foundation/components/Camera/CameraComponent.js";
import { MeshRendererComponent } from "../foundation/components/MeshRenderer/MeshRendererComponent.js";
import { WellKnownComponentTIDs } from "../foundation/components/WellKnownComponentTIDs.js";
import { BufferUse } from "../foundation/definitions/BufferUse.js";
import { Primitive } from "../foundation/geometry/Primitive.js";
import { CGAPIResourceRepository } from "../foundation/renderer/CGAPIResourceRepository.js";
import { WebGLDataTexture } from "./WebGLDataTexture.js";
var WebGLStrategyDataUploader = class {
  constructor(engine, onDataTextureRecreated) {
    this.qF = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    /**
     * 1 when every mesh drawn in the current pass shows all of its instances, which lets the
     * vertex shader skip the remap texture fetch and read the SID texel directly.
     */
    this.rF = 1;
    this.c = engine;
    this.oF = new WebGLDataTexture(engine, onDataTextureRecreated);
    this.pF = this.c.globalDataRepository.getValue("currentComponentSIDs", 0);
  }
  /** Drops the data texture and the uniform buffer of the uploader. */
  destroy() {
    const webglResourceRepository = this.c.webglResourceRepository;
    this.oF.destroy();
    if (this.qF !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      webglResourceRepository.deleteUniformBuffer(this.qF);
      this.qF = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
  }
  /** Deletes the data texture; a new one is created on the next frame. */
  deleteDataTexture() {
    this.oF.delete();
  }
  /** Recreates the data texture after a mesh setup added morph target data. */
  recreateIfMorphDataGrew() {
    this.oF.recreateIfMorphDataGrew();
  }
  /** Recreates the data texture when the instance SID / remap rows no longer fit. */
  recreateIfInstanceSidCapacityExceeded() {
    this.oF.recreateIfInstanceSidCapacityExceeded();
  }
  /** Whether the data texture has to be recreated (none has been created yet). */
  isDataTextureInvalid() {
    return this.oF.textureUid === CGAPIResourceRepository.InvalidCGAPIResourceUid;
  }
  /** Uploads the GPU instance data (and the dirty light cluster ranges) into the data texture. */
  updateDataTexture() {
    this.oF.update();
  }
  /** Re-binds the current component SIDs of the engine after GlobalDataRepository re-initialized them. */
  resetCurrentComponentSIDs() {
    this.pF = this.c.globalDataRepository.getValue("currentComponentSIDs", 0);
  }
  /**
   * Packs the visible instances of every mesh drawn in this pass into the engine-wide
   * remap table and uploads the instance SID / remap textures once before drawing.
   * This must happen before any draw so that a multi-draw batch spanning several meshes
   * sees the remap entries of all its meshes.
   */
  uploadInstanceTables(primitiveUids, renderPass, primitives) {
    if (!this.c.config.isMultiDrawEnabled) {
      return;
    }
    const webglResourceRepository = this.c.webglResourceRepository;
    const glw = webglResourceRepository.currentWebGLContextWrapper;
    if (glw == null || glw.webgl2ExtMD == null) {
      return;
    }
    const table = webglResourceRepository.instanceSidTable;
    if (!table.isSupported) {
      return;
    }
    const cullingState = MeshRendererComponent._getInstanceCullingState(renderPass);
    const anyCulled = cullingState != null && cullingState.culledEntityCount > 0;
    this.rF = anyCulled ? 0 : 1;
    if (!anyCulled) {
      this.oF.uploadInstanceSidTables(table, this.rF);
      return;
    }
    const culledEntityStamp = cullingState.culledEntityStamp;
    const cullTick = cullingState.cullTick;
    const cullingId = cullingState.cullingId;
    for (let i = 0; i < primitiveUids.length; i++) {
      const primitiveUid = primitiveUids[i];
      if (primitiveUid === -1) {
        continue;
      }
      const primitive = primitives != null ? primitives[i] : Primitive.getPrimitive(primitiveUid);
      if (primitive == null) {
        continue;
      }
      const mesh = primitive.mesh;
      if (mesh == null || mesh._webglResources.remapPrepassId === cullingId) {
        continue;
      }
      mesh._webglResources.remapPrepassId = cullingId;
      mesh._webglResources.packVisibleInstancesToVariationVBO(culledEntityStamp, cullTick);
    }
    this.oF.uploadInstanceSidTables(table, this.rF);
  }
  /**
   * Sets the current component SIDs for each display index in VR/non-VR rendering.
   * This method configures camera component SIDs based on the rendering mode
   * and display configuration.
   *
   * @param renderPass - The current render pass being processed
   * @param displayIdx - The display index (0 or 1 for stereo rendering)
   * @param isVRMainPass - Whether this is a VR main rendering pass
   *
   * @remarks
   * For VR rendering:
   * - Uses WebXR system to get appropriate camera component SID
   * - Handles both multiview and separate eye rendering
   * For non-VR rendering:
   * - Uses the render pass camera or falls back to current camera
   * - Sets camera component SID to -1 if no camera is available
   */
  setCurrentComponentSIDsForEachDisplayIdx(renderPass, displayIdx, isVRMainPass) {
    if (isVRMainPass) {
      let cameraComponentSid = -1;
      const webxrSystem = this.c._webXRSystemIfEnabled;
      if (webxrSystem == null ? void 0 : webxrSystem.isWebXRMode) {
        if (webxrSystem.isMultiView()) {
          cameraComponentSid = webxrSystem._getCameraComponentSIDAt(0);
        } else {
          cameraComponentSid = webxrSystem._getCameraComponentSIDAt(displayIdx);
        }
      }
      this.pF._v[WellKnownComponentTIDs.CameraComponentTID] = cameraComponentSid;
    } else {
      let cameraComponent = renderPass.cameraComponent;
      if (cameraComponent == null) {
        cameraComponent = this.c.componentRepository.getComponent(
          CameraComponent,
          CameraComponent.getCurrent(this.c)
        );
      }
      if (cameraComponent) {
        this.pF._v[WellKnownComponentTIDs.CameraComponentTID] = cameraComponent.componentSID;
      } else {
        this.pF._v[WellKnownComponentTIDs.CameraComponentTID] = -1;
      }
    }
  }
  /**
   * Sets the current component SIDs for each primitive being rendered.
   * This method updates the global component SID array with material-specific information.
   *
   * @param gl - The WebGL rendering context
   * @param material - The material being used for rendering
   * @param shaderProgram - The active shader program
   *
   * @remarks
   * This method ensures the shader has access to the correct material SID
   * and initializes the component SID array if it hasn't been set up yet.
   * The material SID is stored at index 0 of the component SID array.
   */
  setCurrentComponentSIDsForEachPrimitive(_gl, material, _shaderProgram) {
    if (this.pF == null) {
      this.pF = this.c.globalDataRepository.getValue("currentComponentSIDs", 0);
    }
    this.pF._v[0] = material.materialSID;
  }
  /**
   * Uploads the light cluster view of the camera of the draw (`u_lightClusterView`) when the program uses it and
   * the camera or the light cluster data changed since the last upload to the program.
   *
   * The 7 vec4 are [header (6 vec4)][(view vec4 index, 0, 0, 0)], or a view index of -1 when the camera has no
   * clusters. Uniform values persist in the program object, so consecutive draws of the same camera skip the
   * upload; the check keeps the per-draw cost to a comparison in the common case.
   */
  uploadLightClusterView(gl, shaderProgram) {
    const program = shaderProgram;
    const location = program.lightClusterView;
    if (location == null) {
      return;
    }
    const cameraSid = this.pF._v[WellKnownComponentTIDs.CameraComponentTID];
    const lightClusterSystem = this.c.lightClusterSystem;
    const version = lightClusterSystem.dataVersion;
    if (program._lightClusterViewCameraSid === cameraSid && program._lightClusterViewVersion === version) {
      return;
    }
    gl.uniform4fv(location, lightClusterSystem._getViewUniformData(cameraSid));
    program._lightClusterViewCameraSid = cameraSid;
    program._lightClusterViewVersion = version;
  }
  /**
   * Uploads the currentComponentSIDs uniform unless the same values were already uploaded to the
   * same program by the previous upload. Uniform values persist in the program object, so
   * consecutive draws of the same material (e.g. a shadow pass) do not need to upload again.
   */
  uploadCurrentComponentSIDs(gl, shaderProgram) {
    const values = this.pF._v;
    let lastValues = this.wF;
    if (this.vF === shaderProgram && lastValues != null && lastValues.length === values.length) {
      let isSame = true;
      for (let i = 0; i < values.length; i++) {
        if (lastValues[i] !== values[i]) {
          isSame = false;
          break;
        }
      }
      if (isSame) {
        return;
      }
    }
    gl.uniform1fv(shaderProgram.currentComponentSIDs, values);
    if (lastValues == null || lastValues.length !== values.length) {
      lastValues = new Float32Array(values.length);
      this.wF = lastValues;
    }
    lastValues.set(values);
    this.vF = shaderProgram;
  }
  /**
   * Binds the data texture to the WebGL context for shader access.
   * This method sets up the texture binding and sampler configuration
   * that allows shaders to access the data texture.
   *
   * @param gl - The WebGL rendering context
   * @param shaderProgram - The shader program that will access the data texture
   *
   * @remarks
   * This method performs the following operations:
   * - Sets the data texture uniform to texture unit 0
   * - Binds the data texture to texture unit 0
   * - Creates and binds a repeat/nearest sampler for optimal data texture access
   *
   * Texture unit 0 is used as a dedicated slot for data texture access.
   * Other material textures should start from texture unit 1.
   */
  bindDataTexture(gl, shaderProgram) {
    gl.uniform1i(shaderProgram.dataTexture, 0);
    this.c.webglResourceRepository.bindTexture2D(0, this.oF.textureUid);
    const samplerUid = this.c.webglResourceRepository.createOrGetTextureSamplerRepeatNearest();
    this.c.webglResourceRepository.bindTextureSampler(0, samplerUid);
    this.bindInstanceSidTextures(gl, shaderProgram);
  }
  /**
   * Binds the engine-wide instance SID / remap textures used by multi-draw rendering.
   * The textures are declared in the common vertex shader include and are only used
   * when RN_USE_INSTANCE_SID_TEXTURE is defined.
   */
  bindInstanceSidTextures(gl, shaderProgram) {
    const webglResourceRepository = this.c.webglResourceRepository;
    const glw = webglResourceRepository.currentWebGLContextWrapper;
    if (glw == null || glw.webgl2ExtMD == null || !this.c.config.isMultiDrawEnabled) {
      return;
    }
    const table = webglResourceRepository.instanceSidTable;
    if (!table.isSupported) {
      return;
    }
    const program = shaderProgram;
    if (program.AF === void 0) {
      program.sF = gl.getUniformLocation(
        shaderProgram,
        "u_instanceSidDataTextureIndex"
      );
      program.uF = gl.getUniformLocation(
        shaderProgram,
        "u_instanceRemapDataTextureIndex"
      );
      program.tF = gl.getUniformLocation(shaderProgram, "u_instanceRemapIdentity");
      program.AF = null;
    }
    if (program.sF != null) {
      gl.uniform1i(program.sF, this.oF.instanceSidBaseVec4);
      program.xF = this.oF.instanceSidBaseVec4;
    }
    if (program.uF != null) {
      gl.uniform1i(program.uF, this.oF.instanceRemapBaseVec4);
      program.yF = this.oF.instanceRemapBaseVec4;
    }
    if (program.tF != null) {
      gl.uniform1i(program.tF, this.rF);
      program.zF = this.rF;
    }
  }
  /**
   * Creates and updates the Uniform Buffer Object (UBO) with current shader data.
   * This method is only active when UBO usage is enabled and WebGL 2.0 is available.
   *
   * @remarks
   * The UBO stores the same data as the data texture but in a different format
   * optimized for uniform buffer access. This method handles:
   * - Initial UBO creation with proper size allocation
   * - Updating existing UBO with new data from GPU instance buffer
   * - Respecting alignment requirements for uniform buffer layouts
   */
  createAndUpdateUBO() {
    if (this.BF()) {
      const glw = this.c.webglResourceRepository.currentWebGLContextWrapper;
      const alignedMaxUniformBlockSize = glw.getAlignedMaxUniformBlockSize();
      const maxConventionBlocks = glw.getMaxConventionUniformBlocks();
      const memoryManager = this.c.memoryManager;
      const buffer = memoryManager.getBuffer(BufferUse.GPUInstanceData);
      if (this.qF === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        this.qF = this.c.webglResourceRepository.setupUniformBufferDataArea(
          new Float32Array(buffer.getArrayBuffer())
        );
      } else {
        const array = new Float32Array(buffer.getArrayBuffer());
        this.c.webglResourceRepository.updateUniformBuffer(
          this.qF,
          array,
          0,
          alignedMaxUniformBlockSize * maxConventionBlocks / 4
          // (4 bytes unit)
        );
      }
    }
  }
  /**
   * Determines whether Uniform Buffer Objects (UBO) should be used for data storage.
   * UBOs are only used when both WebGL 2.0 is available and UBO usage is enabled in configuration.
   *
   * @returns true if UBOs should be used, false otherwise
   *
   * @remarks
   * UBOs provide more efficient uniform data transfer for WebGL 2.0 contexts
   * and can store larger amounts of uniform data compared to individual uniforms.
   */
  BF() {
    return this.c.webglResourceRepository.currentWebGLContextWrapper.isWebGL2 && this.c.config.isUboEnabled;
  }
  /**
   * Keeps the data-texture base indices of the instance tables in sync with the
   * current texture layout. The indices change when the data texture is recreated
   * (e.g. the instance slot capacity grew) while the same program stays bound.
   */
  setInstanceSidDataTextureIndices(gl, shaderProgram) {
    const program = shaderProgram;
    if (program.sF == null) {
      return;
    }
    const sidBase = this.oF.instanceSidBaseVec4;
    if (program.xF !== sidBase) {
      gl.uniform1i(program.sF, sidBase);
      program.xF = sidBase;
    }
    const remapBase = this.oF.instanceRemapBaseVec4;
    if (program.yF !== remapBase) {
      gl.uniform1i(program.uF, remapBase);
      program.yF = remapBase;
    }
  }
  /**
   * Keeps the remap-identity uniform in sync with the current render pass. The culling
   * state can change between passes while the same shader program stays bound, so this
   * is checked before every draw (a cheap property comparison when unchanged).
   */
  setInstanceRemapIdentity(gl, shaderProgram) {
    const program = shaderProgram;
    if (program.tF == null) {
      return;
    }
    const identity = this.rF;
    if (program.zF === identity) {
      return;
    }
    gl.uniform1i(program.tF, identity);
    program.zF = identity;
  }
};
export {
  WebGLStrategyDataUploader
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vc3JjL3dlYmdsL1dlYkdMU3RyYXRlZ3lEYXRhVXBsb2FkZXIudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7IENhbWVyYUNvbXBvbmVudCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9DYW1lcmEvQ2FtZXJhQ29tcG9uZW50JztcbmltcG9ydCB7IE1lc2hSZW5kZXJlckNvbXBvbmVudCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9NZXNoUmVuZGVyZXIvTWVzaFJlbmRlcmVyQ29tcG9uZW50JztcbmltcG9ydCB7IFdlbGxLbm93bkNvbXBvbmVudFRJRHMgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvV2VsbEtub3duQ29tcG9uZW50VElEcyc7XG5pbXBvcnQgeyBCdWZmZXJVc2UgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL0J1ZmZlclVzZSc7XG5pbXBvcnQgdHlwZSB7IE1lc2ggfSBmcm9tICcuLi9mb3VuZGF0aW9uL2dlb21ldHJ5L01lc2gnO1xuaW1wb3J0IHsgUHJpbWl0aXZlIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9nZW9tZXRyeS9QcmltaXRpdmUnO1xuaW1wb3J0IHR5cGUgeyBNYXRlcmlhbCB9IGZyb20gJy4uL2ZvdW5kYXRpb24vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWwnO1xuaW1wb3J0IHR5cGUgeyBWZWN0b3JOIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9tYXRoL1ZlY3Rvck4nO1xuaW1wb3J0IHR5cGUgeyBCdWZmZXIgfSBmcm9tICcuLi9mb3VuZGF0aW9uL21lbW9yeS9CdWZmZXInO1xuaW1wb3J0IHsgQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkgfSBmcm9tICcuLi9mb3VuZGF0aW9uL3JlbmRlcmVyL0NHQVBJUmVzb3VyY2VSZXBvc2l0b3J5JztcbmltcG9ydCB0eXBlIHsgUmVuZGVyUGFzcyB9IGZyb20gJy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvUmVuZGVyUGFzcyc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgdHlwZSB7IENHQVBJUmVzb3VyY2VIYW5kbGUsIFByaW1pdGl2ZVVJRCB9IGZyb20gJy4uL3R5cGVzL0NvbW1vblR5cGVzJztcbmltcG9ydCB7IFdlYkdMRGF0YVRleHR1cmUgfSBmcm9tICcuL1dlYkdMRGF0YVRleHR1cmUnO1xuXG4vKipcbiAqIFVwbG9hZHMgdGhlIHBlci1mcmFtZSBkYXRhIG9mIHRoZSBXZWJHTCBzdHJhdGVneSB0byB0aGUgR1BVOiB0aGUgZGF0YSB0ZXh0dXJlLCB0aGUgdW5pZm9ybSBidWZmZXIgKHdoZW4gVUJPc1xuICogYXJlIGVuYWJsZWQpLCB0aGUgaW5zdGFuY2UgU0lEIC8gcmVtYXAgdGFibGVzLCB0aGUgbGlnaHQgY2x1c3RlciB2aWV3IGFuZCB0aGUgY3VycmVudCBjb21wb25lbnQgU0lEcy5cbiAqXG4gKiBPd25lZCBieSBgV2ViR0xTdHJhdGVneVdlYkdMMmAsIHdoaWNoIGNhbGxzIGl0IGZyb20gJGxvYWQsIHByZXJlbmRlciwgdGhlIGRyYXcgbG9vcCBhbmQgZGVzdHJveS5cbiAqL1xuZXhwb3J0IGNsYXNzIFdlYkdMU3RyYXRlZ3lEYXRhVXBsb2FkZXIge1xuICBwcml2YXRlIF9fZW5naW5lOiBFbmdpbmU7XG4gIHByaXZhdGUgX19kYXRhVGV4dHVyZTogV2ViR0xEYXRhVGV4dHVyZTtcbiAgcHJpdmF0ZSBfX2RhdGFVQk9VaWQ6IENHQVBJUmVzb3VyY2VIYW5kbGUgPSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZDtcbiAgcHJpdmF0ZSBfX2N1cnJlbnRDb21wb25lbnRTSURzPzogVmVjdG9yTjtcbiAgcHJpdmF0ZSBfX2xhc3RDb21wb25lbnRTSURzUHJvZ3JhbT86IFdlYkdMUHJvZ3JhbTtcbiAgcHJpdmF0ZSBfX2xhc3RVcGxvYWRlZENvbXBvbmVudFNJRHM/OiBGbG9hdDMyQXJyYXk7XG4gIC8qKlxuICAgKiAxIHdoZW4gZXZlcnkgbWVzaCBkcmF3biBpbiB0aGUgY3VycmVudCBwYXNzIHNob3dzIGFsbCBvZiBpdHMgaW5zdGFuY2VzLCB3aGljaCBsZXRzIHRoZVxuICAgKiB2ZXJ0ZXggc2hhZGVyIHNraXAgdGhlIHJlbWFwIHRleHR1cmUgZmV0Y2ggYW5kIHJlYWQgdGhlIFNJRCB0ZXhlbCBkaXJlY3RseS5cbiAgICovXG4gIHByaXZhdGUgX19pbnN0YW5jZVJlbWFwSWRlbnRpdHkgPSAxO1xuXG4gIGNvbnN0cnVjdG9yKGVuZ2luZTogRW5naW5lLCBvbkRhdGFUZXh0dXJlUmVjcmVhdGVkOiAoKSA9PiB2b2lkKSB7XG4gICAgdGhpcy5fX2VuZ2luZSA9IGVuZ2luZTtcbiAgICB0aGlzLl9fZGF0YVRleHR1cmUgPSBuZXcgV2ViR0xEYXRhVGV4dHVyZShlbmdpbmUsIG9uRGF0YVRleHR1cmVSZWNyZWF0ZWQpO1xuICAgIHRoaXMuX19jdXJyZW50Q29tcG9uZW50U0lEcyA9IHRoaXMuX19lbmdpbmUuZ2xvYmFsRGF0YVJlcG9zaXRvcnkuZ2V0VmFsdWUoJ2N1cnJlbnRDb21wb25lbnRTSURzJywgMCk7XG4gIH1cblxuICAvKiogRHJvcHMgdGhlIGRhdGEgdGV4dHVyZSBhbmQgdGhlIHVuaWZvcm0gYnVmZmVyIG9mIHRoZSB1cGxvYWRlci4gKi9cbiAgZGVzdHJveSgpOiB2b2lkIHtcbiAgICBjb25zdCB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgdGhpcy5fX2RhdGFUZXh0dXJlLmRlc3Ryb3koKTtcbiAgICBpZiAodGhpcy5fX2RhdGFVQk9VaWQgIT09IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkKSB7XG4gICAgICB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5kZWxldGVVbmlmb3JtQnVmZmVyKHRoaXMuX19kYXRhVUJPVWlkKTtcbiAgICAgIHRoaXMuX19kYXRhVUJPVWlkID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gICAgfVxuICB9XG5cbiAgLyoqIERlbGV0ZXMgdGhlIGRhdGEgdGV4dHVyZTsgYSBuZXcgb25lIGlzIGNyZWF0ZWQgb24gdGhlIG5leHQgZnJhbWUuICovXG4gIGRlbGV0ZURhdGFUZXh0dXJlKCk6IHZvaWQge1xuICAgIHRoaXMuX19kYXRhVGV4dHVyZS5kZWxldGUoKTtcbiAgfVxuXG4gIC8qKiBSZWNyZWF0ZXMgdGhlIGRhdGEgdGV4dHVyZSBhZnRlciBhIG1lc2ggc2V0dXAgYWRkZWQgbW9ycGggdGFyZ2V0IGRhdGEuICovXG4gIHJlY3JlYXRlSWZNb3JwaERhdGFHcmV3KCk6IHZvaWQge1xuICAgIHRoaXMuX19kYXRhVGV4dHVyZS5yZWNyZWF0ZUlmTW9ycGhEYXRhR3JldygpO1xuICB9XG5cbiAgLyoqIFJlY3JlYXRlcyB0aGUgZGF0YSB0ZXh0dXJlIHdoZW4gdGhlIGluc3RhbmNlIFNJRCAvIHJlbWFwIHJvd3Mgbm8gbG9uZ2VyIGZpdC4gKi9cbiAgcmVjcmVhdGVJZkluc3RhbmNlU2lkQ2FwYWNpdHlFeGNlZWRlZCgpOiB2b2lkIHtcbiAgICB0aGlzLl9fZGF0YVRleHR1cmUucmVjcmVhdGVJZkluc3RhbmNlU2lkQ2FwYWNpdHlFeGNlZWRlZCgpO1xuICB9XG5cbiAgLyoqIFdoZXRoZXIgdGhlIGRhdGEgdGV4dHVyZSBoYXMgdG8gYmUgcmVjcmVhdGVkIChub25lIGhhcyBiZWVuIGNyZWF0ZWQgeWV0KS4gKi9cbiAgaXNEYXRhVGV4dHVyZUludmFsaWQoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX19kYXRhVGV4dHVyZS50ZXh0dXJlVWlkID09PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZDtcbiAgfVxuXG4gIC8qKiBVcGxvYWRzIHRoZSBHUFUgaW5zdGFuY2UgZGF0YSAoYW5kIHRoZSBkaXJ0eSBsaWdodCBjbHVzdGVyIHJhbmdlcykgaW50byB0aGUgZGF0YSB0ZXh0dXJlLiAqL1xuICB1cGRhdGVEYXRhVGV4dHVyZSgpOiB2b2lkIHtcbiAgICB0aGlzLl9fZGF0YVRleHR1cmUudXBkYXRlKCk7XG4gIH1cblxuICAvKiogUmUtYmluZHMgdGhlIGN1cnJlbnQgY29tcG9uZW50IFNJRHMgb2YgdGhlIGVuZ2luZSBhZnRlciBHbG9iYWxEYXRhUmVwb3NpdG9yeSByZS1pbml0aWFsaXplZCB0aGVtLiAqL1xuICByZXNldEN1cnJlbnRDb21wb25lbnRTSURzKCk6IHZvaWQge1xuICAgIHRoaXMuX19jdXJyZW50Q29tcG9uZW50U0lEcyA9IHRoaXMuX19lbmdpbmUuZ2xvYmFsRGF0YVJlcG9zaXRvcnkuZ2V0VmFsdWUoJ2N1cnJlbnRDb21wb25lbnRTSURzJywgMCk7XG4gIH1cblxuICAvKipcbiAgICogUGFja3MgdGhlIHZpc2libGUgaW5zdGFuY2VzIG9mIGV2ZXJ5IG1lc2ggZHJhd24gaW4gdGhpcyBwYXNzIGludG8gdGhlIGVuZ2luZS13aWRlXG4gICAqIHJlbWFwIHRhYmxlIGFuZCB1cGxvYWRzIHRoZSBpbnN0YW5jZSBTSUQgLyByZW1hcCB0ZXh0dXJlcyBvbmNlIGJlZm9yZSBkcmF3aW5nLlxuICAgKiBUaGlzIG11c3QgaGFwcGVuIGJlZm9yZSBhbnkgZHJhdyBzbyB0aGF0IGEgbXVsdGktZHJhdyBiYXRjaCBzcGFubmluZyBzZXZlcmFsIG1lc2hlc1xuICAgKiBzZWVzIHRoZSByZW1hcCBlbnRyaWVzIG9mIGFsbCBpdHMgbWVzaGVzLlxuICAgKi9cbiAgdXBsb2FkSW5zdGFuY2VUYWJsZXMocHJpbWl0aXZlVWlkczogUHJpbWl0aXZlVUlEW10sIHJlbmRlclBhc3M6IFJlbmRlclBhc3MsIHByaW1pdGl2ZXM6IFByaW1pdGl2ZVtdIHwgbnVsbCk6IHZvaWQge1xuICAgIGlmICghdGhpcy5fX2VuZ2luZS5jb25maWcuaXNNdWx0aURyYXdFbmFibGVkKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjb25zdCBnbHcgPSB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlcjtcbiAgICBpZiAoZ2x3ID09IG51bGwgfHwgZ2x3LndlYmdsMkV4dE1EID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgdGFibGUgPSB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5pbnN0YW5jZVNpZFRhYmxlO1xuICAgIGlmICghdGFibGUuaXNTdXBwb3J0ZWQpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCBjdWxsaW5nU3RhdGUgPSBNZXNoUmVuZGVyZXJDb21wb25lbnQuX2dldEluc3RhbmNlQ3VsbGluZ1N0YXRlKHJlbmRlclBhc3MpO1xuICAgIGNvbnN0IGFueUN1bGxlZCA9IGN1bGxpbmdTdGF0ZSAhPSBudWxsICYmIGN1bGxpbmdTdGF0ZS5jdWxsZWRFbnRpdHlDb3VudCA+IDA7XG4gICAgLy8gRXZlcnkgbWVzaCBzaG93cyBhbGwgb2YgaXRzIGluc3RhbmNlczogdGhlIHJlbWFwIHRhYmxlIGlzIHRoZSBpZGVudGl0eSwgc28gdGhlXG4gICAgLy8gdmVydGV4IHNoYWRlciBjYW4gaW5kZXggdGhlIFNJRCB0ZXhlbCBkaXJlY3RseSBhbmQgc2tpcCBhIGRlcGVuZGVudCBmZXRjaC5cbiAgICB0aGlzLl9faW5zdGFuY2VSZW1hcElkZW50aXR5ID0gYW55Q3VsbGVkID8gMCA6IDE7XG4gICAgaWYgKCFhbnlDdWxsZWQpIHtcbiAgICAgIC8vIFJlbWFwIGVudHJpZXMgYXJlIHVudXNlZCBhbmQgZXZlcnkgZHJhd24gbWVzaCdzIFNJRCByZWNvcmRzIGFyZSBhbHJlYWR5IHdyaXR0ZW4sXG4gICAgICAvLyBzbyBub3RoaW5nIGhhcyB0byBiZSBwYWNrZWQgZm9yIHRoaXMgcGFzcy5cbiAgICAgIHRoaXMuX19kYXRhVGV4dHVyZS51cGxvYWRJbnN0YW5jZVNpZFRhYmxlcyh0YWJsZSwgdGhpcy5fX2luc3RhbmNlUmVtYXBJZGVudGl0eSk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgY3VsbGVkRW50aXR5U3RhbXAgPSBjdWxsaW5nU3RhdGUhLmN1bGxlZEVudGl0eVN0YW1wO1xuICAgIGNvbnN0IGN1bGxUaWNrID0gY3VsbGluZ1N0YXRlIS5jdWxsVGljaztcbiAgICBjb25zdCBjdWxsaW5nSWQgPSBjdWxsaW5nU3RhdGUhLmN1bGxpbmdJZDtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHByaW1pdGl2ZVVpZHMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZVVpZCA9IHByaW1pdGl2ZVVpZHNbaV07XG4gICAgICBpZiAocHJpbWl0aXZlVWlkID09PSAtMSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IHByaW1pdGl2ZXMgIT0gbnVsbCA/IHByaW1pdGl2ZXNbaV0gOiBQcmltaXRpdmUuZ2V0UHJpbWl0aXZlKHByaW1pdGl2ZVVpZCk7XG4gICAgICBpZiAocHJpbWl0aXZlID09IG51bGwpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBtZXNoID0gcHJpbWl0aXZlLm1lc2ggYXMgTWVzaDtcbiAgICAgIGlmIChtZXNoID09IG51bGwgfHwgbWVzaC5fd2ViZ2xSZXNvdXJjZXMucmVtYXBQcmVwYXNzSWQgPT09IGN1bGxpbmdJZCkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIG1lc2guX3dlYmdsUmVzb3VyY2VzLnJlbWFwUHJlcGFzc0lkID0gY3VsbGluZ0lkO1xuICAgICAgbWVzaC5fd2ViZ2xSZXNvdXJjZXMucGFja1Zpc2libGVJbnN0YW5jZXNUb1ZhcmlhdGlvblZCTyhjdWxsZWRFbnRpdHlTdGFtcCwgY3VsbFRpY2spO1xuICAgIH1cbiAgICB0aGlzLl9fZGF0YVRleHR1cmUudXBsb2FkSW5zdGFuY2VTaWRUYWJsZXModGFibGUsIHRoaXMuX19pbnN0YW5jZVJlbWFwSWRlbnRpdHkpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGN1cnJlbnQgY29tcG9uZW50IFNJRHMgZm9yIGVhY2ggZGlzcGxheSBpbmRleCBpbiBWUi9ub24tVlIgcmVuZGVyaW5nLlxuICAgKiBUaGlzIG1ldGhvZCBjb25maWd1cmVzIGNhbWVyYSBjb21wb25lbnQgU0lEcyBiYXNlZCBvbiB0aGUgcmVuZGVyaW5nIG1vZGVcbiAgICogYW5kIGRpc3BsYXkgY29uZmlndXJhdGlvbi5cbiAgICpcbiAgICogQHBhcmFtIHJlbmRlclBhc3MgLSBUaGUgY3VycmVudCByZW5kZXIgcGFzcyBiZWluZyBwcm9jZXNzZWRcbiAgICogQHBhcmFtIGRpc3BsYXlJZHggLSBUaGUgZGlzcGxheSBpbmRleCAoMCBvciAxIGZvciBzdGVyZW8gcmVuZGVyaW5nKVxuICAgKiBAcGFyYW0gaXNWUk1haW5QYXNzIC0gV2hldGhlciB0aGlzIGlzIGEgVlIgbWFpbiByZW5kZXJpbmcgcGFzc1xuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBGb3IgVlIgcmVuZGVyaW5nOlxuICAgKiAtIFVzZXMgV2ViWFIgc3lzdGVtIHRvIGdldCBhcHByb3ByaWF0ZSBjYW1lcmEgY29tcG9uZW50IFNJRFxuICAgKiAtIEhhbmRsZXMgYm90aCBtdWx0aXZpZXcgYW5kIHNlcGFyYXRlIGV5ZSByZW5kZXJpbmdcbiAgICogRm9yIG5vbi1WUiByZW5kZXJpbmc6XG4gICAqIC0gVXNlcyB0aGUgcmVuZGVyIHBhc3MgY2FtZXJhIG9yIGZhbGxzIGJhY2sgdG8gY3VycmVudCBjYW1lcmFcbiAgICogLSBTZXRzIGNhbWVyYSBjb21wb25lbnQgU0lEIHRvIC0xIGlmIG5vIGNhbWVyYSBpcyBhdmFpbGFibGVcbiAgICovXG4gIHNldEN1cnJlbnRDb21wb25lbnRTSURzRm9yRWFjaERpc3BsYXlJZHgocmVuZGVyUGFzczogUmVuZGVyUGFzcywgZGlzcGxheUlkeDogMCB8IDEsIGlzVlJNYWluUGFzczogYm9vbGVhbikge1xuICAgIGlmIChpc1ZSTWFpblBhc3MpIHtcbiAgICAgIGxldCBjYW1lcmFDb21wb25lbnRTaWQgPSAtMTtcbiAgICAgIGNvbnN0IHdlYnhyU3lzdGVtID0gdGhpcy5fX2VuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ7XG4gICAgICBpZiAod2VieHJTeXN0ZW0/LmlzV2ViWFJNb2RlKSB7XG4gICAgICAgIGlmICh3ZWJ4clN5c3RlbS5pc011bHRpVmlldygpKSB7XG4gICAgICAgICAgY2FtZXJhQ29tcG9uZW50U2lkID0gd2VieHJTeXN0ZW0uX2dldENhbWVyYUNvbXBvbmVudFNJREF0KDApO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIGNhbWVyYUNvbXBvbmVudFNpZCA9IHdlYnhyU3lzdGVtLl9nZXRDYW1lcmFDb21wb25lbnRTSURBdChkaXNwbGF5SWR4KTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgdGhpcy5fX2N1cnJlbnRDb21wb25lbnRTSURzIS5fdltXZWxsS25vd25Db21wb25lbnRUSURzLkNhbWVyYUNvbXBvbmVudFRJRF0gPSBjYW1lcmFDb21wb25lbnRTaWQ7XG4gICAgfSBlbHNlIHtcbiAgICAgIC8vIE5vbi1WUiBSZW5kZXJpbmdcbiAgICAgIGxldCBjYW1lcmFDb21wb25lbnQgPSByZW5kZXJQYXNzLmNhbWVyYUNvbXBvbmVudDtcbiAgICAgIGlmIChjYW1lcmFDb21wb25lbnQgPT0gbnVsbCkge1xuICAgICAgICAvLyBpZiB0aGUgcmVuZGVyUGFzcyBoYXMgbm8gY2FtZXJhQ29tcG9uZW50LCB0cnkgdG8gZ2V0IHRoZSBjdXJyZW50IGNhbWVyYUNvbXBvbmVudFxuICAgICAgICBjYW1lcmFDb21wb25lbnQgPSB0aGlzLl9fZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50KFxuICAgICAgICAgIENhbWVyYUNvbXBvbmVudCxcbiAgICAgICAgICBDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudCh0aGlzLl9fZW5naW5lKVxuICAgICAgICApIGFzIENhbWVyYUNvbXBvbmVudDtcbiAgICAgIH1cbiAgICAgIGlmIChjYW1lcmFDb21wb25lbnQpIHtcbiAgICAgICAgdGhpcy5fX2N1cnJlbnRDb21wb25lbnRTSURzIS5fdltXZWxsS25vd25Db21wb25lbnRUSURzLkNhbWVyYUNvbXBvbmVudFRJRF0gPSBjYW1lcmFDb21wb25lbnQuY29tcG9uZW50U0lEO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdGhpcy5fX2N1cnJlbnRDb21wb25lbnRTSURzIS5fdltXZWxsS25vd25Db21wb25lbnRUSURzLkNhbWVyYUNvbXBvbmVudFRJRF0gPSAtMTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgY3VycmVudCBjb21wb25lbnQgU0lEcyBmb3IgZWFjaCBwcmltaXRpdmUgYmVpbmcgcmVuZGVyZWQuXG4gICAqIFRoaXMgbWV0aG9kIHVwZGF0ZXMgdGhlIGdsb2JhbCBjb21wb25lbnQgU0lEIGFycmF5IHdpdGggbWF0ZXJpYWwtc3BlY2lmaWMgaW5mb3JtYXRpb24uXG4gICAqXG4gICAqIEBwYXJhbSBnbCAtIFRoZSBXZWJHTCByZW5kZXJpbmcgY29udGV4dFxuICAgKiBAcGFyYW0gbWF0ZXJpYWwgLSBUaGUgbWF0ZXJpYWwgYmVpbmcgdXNlZCBmb3IgcmVuZGVyaW5nXG4gICAqIEBwYXJhbSBzaGFkZXJQcm9ncmFtIC0gVGhlIGFjdGl2ZSBzaGFkZXIgcHJvZ3JhbVxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBlbnN1cmVzIHRoZSBzaGFkZXIgaGFzIGFjY2VzcyB0byB0aGUgY29ycmVjdCBtYXRlcmlhbCBTSURcbiAgICogYW5kIGluaXRpYWxpemVzIHRoZSBjb21wb25lbnQgU0lEIGFycmF5IGlmIGl0IGhhc24ndCBiZWVuIHNldCB1cCB5ZXQuXG4gICAqIFRoZSBtYXRlcmlhbCBTSUQgaXMgc3RvcmVkIGF0IGluZGV4IDAgb2YgdGhlIGNvbXBvbmVudCBTSUQgYXJyYXkuXG4gICAqL1xuICBzZXRDdXJyZW50Q29tcG9uZW50U0lEc0ZvckVhY2hQcmltaXRpdmUoXG4gICAgX2dsOiBXZWJHTFJlbmRlcmluZ0NvbnRleHQsXG4gICAgbWF0ZXJpYWw6IE1hdGVyaWFsLFxuICAgIF9zaGFkZXJQcm9ncmFtOiBXZWJHTFByb2dyYW1cbiAgKSB7XG4gICAgaWYgKHRoaXMuX19jdXJyZW50Q29tcG9uZW50U0lEcyA9PSBudWxsKSB7XG4gICAgICB0aGlzLl9fY3VycmVudENvbXBvbmVudFNJRHMgPSB0aGlzLl9fZW5naW5lLmdsb2JhbERhdGFSZXBvc2l0b3J5LmdldFZhbHVlKCdjdXJyZW50Q29tcG9uZW50U0lEcycsIDApO1xuICAgIH1cblxuICAgIHRoaXMuX19jdXJyZW50Q29tcG9uZW50U0lEcyEuX3ZbMF0gPSBtYXRlcmlhbC5tYXRlcmlhbFNJRDtcbiAgfVxuXG4gIC8qKlxuICAgKiBVcGxvYWRzIHRoZSBsaWdodCBjbHVzdGVyIHZpZXcgb2YgdGhlIGNhbWVyYSBvZiB0aGUgZHJhdyAoYHVfbGlnaHRDbHVzdGVyVmlld2ApIHdoZW4gdGhlIHByb2dyYW0gdXNlcyBpdCBhbmRcbiAgICogdGhlIGNhbWVyYSBvciB0aGUgbGlnaHQgY2x1c3RlciBkYXRhIGNoYW5nZWQgc2luY2UgdGhlIGxhc3QgdXBsb2FkIHRvIHRoZSBwcm9ncmFtLlxuICAgKlxuICAgKiBUaGUgNyB2ZWM0IGFyZSBbaGVhZGVyICg2IHZlYzQpXVsodmlldyB2ZWM0IGluZGV4LCAwLCAwLCAwKV0sIG9yIGEgdmlldyBpbmRleCBvZiAtMSB3aGVuIHRoZSBjYW1lcmEgaGFzIG5vXG4gICAqIGNsdXN0ZXJzLiBVbmlmb3JtIHZhbHVlcyBwZXJzaXN0IGluIHRoZSBwcm9ncmFtIG9iamVjdCwgc28gY29uc2VjdXRpdmUgZHJhd3Mgb2YgdGhlIHNhbWUgY2FtZXJhIHNraXAgdGhlXG4gICAqIHVwbG9hZDsgdGhlIGNoZWNrIGtlZXBzIHRoZSBwZXItZHJhdyBjb3N0IHRvIGEgY29tcGFyaXNvbiBpbiB0aGUgY29tbW9uIGNhc2UuXG4gICAqL1xuICB1cGxvYWRMaWdodENsdXN0ZXJWaWV3KGdsOiBXZWJHTFJlbmRlcmluZ0NvbnRleHQgfCBXZWJHTDJSZW5kZXJpbmdDb250ZXh0LCBzaGFkZXJQcm9ncmFtOiBXZWJHTFByb2dyYW0pIHtcbiAgICBjb25zdCBwcm9ncmFtID0gc2hhZGVyUHJvZ3JhbSBhcyBhbnk7XG4gICAgY29uc3QgbG9jYXRpb24gPSBwcm9ncmFtLmxpZ2h0Q2x1c3RlclZpZXcgYXMgV2ViR0xVbmlmb3JtTG9jYXRpb24gfCBudWxsIHwgdW5kZWZpbmVkO1xuICAgIGlmIChsb2NhdGlvbiA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IGNhbWVyYVNpZCA9IHRoaXMuX19jdXJyZW50Q29tcG9uZW50U0lEcyEuX3ZbV2VsbEtub3duQ29tcG9uZW50VElEcy5DYW1lcmFDb21wb25lbnRUSURdO1xuICAgIGNvbnN0IGxpZ2h0Q2x1c3RlclN5c3RlbSA9IHRoaXMuX19lbmdpbmUubGlnaHRDbHVzdGVyU3lzdGVtO1xuICAgIGNvbnN0IHZlcnNpb24gPSBsaWdodENsdXN0ZXJTeXN0ZW0uZGF0YVZlcnNpb247XG4gICAgaWYgKHByb2dyYW0uX2xpZ2h0Q2x1c3RlclZpZXdDYW1lcmFTaWQgPT09IGNhbWVyYVNpZCAmJiBwcm9ncmFtLl9saWdodENsdXN0ZXJWaWV3VmVyc2lvbiA9PT0gdmVyc2lvbikge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBnbC51bmlmb3JtNGZ2KGxvY2F0aW9uLCBsaWdodENsdXN0ZXJTeXN0ZW0uX2dldFZpZXdVbmlmb3JtRGF0YShjYW1lcmFTaWQpKTtcbiAgICBwcm9ncmFtLl9saWdodENsdXN0ZXJWaWV3Q2FtZXJhU2lkID0gY2FtZXJhU2lkO1xuICAgIHByb2dyYW0uX2xpZ2h0Q2x1c3RlclZpZXdWZXJzaW9uID0gdmVyc2lvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBVcGxvYWRzIHRoZSBjdXJyZW50Q29tcG9uZW50U0lEcyB1bmlmb3JtIHVubGVzcyB0aGUgc2FtZSB2YWx1ZXMgd2VyZSBhbHJlYWR5IHVwbG9hZGVkIHRvIHRoZVxuICAgKiBzYW1lIHByb2dyYW0gYnkgdGhlIHByZXZpb3VzIHVwbG9hZC4gVW5pZm9ybSB2YWx1ZXMgcGVyc2lzdCBpbiB0aGUgcHJvZ3JhbSBvYmplY3QsIHNvXG4gICAqIGNvbnNlY3V0aXZlIGRyYXdzIG9mIHRoZSBzYW1lIG1hdGVyaWFsIChlLmcuIGEgc2hhZG93IHBhc3MpIGRvIG5vdCBuZWVkIHRvIHVwbG9hZCBhZ2Fpbi5cbiAgICovXG4gIHVwbG9hZEN1cnJlbnRDb21wb25lbnRTSURzKGdsOiBXZWJHTFJlbmRlcmluZ0NvbnRleHQgfCBXZWJHTDJSZW5kZXJpbmdDb250ZXh0LCBzaGFkZXJQcm9ncmFtOiBXZWJHTFByb2dyYW0pIHtcbiAgICBjb25zdCB2YWx1ZXMgPSB0aGlzLl9fY3VycmVudENvbXBvbmVudFNJRHMhLl92IGFzIEZsb2F0MzJBcnJheTtcbiAgICBsZXQgbGFzdFZhbHVlcyA9IHRoaXMuX19sYXN0VXBsb2FkZWRDb21wb25lbnRTSURzO1xuICAgIGlmIChcbiAgICAgIHRoaXMuX19sYXN0Q29tcG9uZW50U0lEc1Byb2dyYW0gPT09IHNoYWRlclByb2dyYW0gJiZcbiAgICAgIGxhc3RWYWx1ZXMgIT0gbnVsbCAmJlxuICAgICAgbGFzdFZhbHVlcy5sZW5ndGggPT09IHZhbHVlcy5sZW5ndGhcbiAgICApIHtcbiAgICAgIGxldCBpc1NhbWUgPSB0cnVlO1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCB2YWx1ZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgICAgaWYgKGxhc3RWYWx1ZXNbaV0gIT09IHZhbHVlc1tpXSkge1xuICAgICAgICAgIGlzU2FtZSA9IGZhbHNlO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBpZiAoaXNTYW1lKSB7XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cbiAgICB9XG4gICAgZ2wudW5pZm9ybTFmdigoc2hhZGVyUHJvZ3JhbSBhcyBhbnkpLmN1cnJlbnRDb21wb25lbnRTSURzLCB2YWx1ZXMpO1xuICAgIGlmIChsYXN0VmFsdWVzID09IG51bGwgfHwgbGFzdFZhbHVlcy5sZW5ndGggIT09IHZhbHVlcy5sZW5ndGgpIHtcbiAgICAgIGxhc3RWYWx1ZXMgPSBuZXcgRmxvYXQzMkFycmF5KHZhbHVlcy5sZW5ndGgpO1xuICAgICAgdGhpcy5fX2xhc3RVcGxvYWRlZENvbXBvbmVudFNJRHMgPSBsYXN0VmFsdWVzO1xuICAgIH1cbiAgICBsYXN0VmFsdWVzLnNldCh2YWx1ZXMpO1xuICAgIHRoaXMuX19sYXN0Q29tcG9uZW50U0lEc1Byb2dyYW0gPSBzaGFkZXJQcm9ncmFtO1xuICB9XG5cbiAgLyoqXG4gICAqIEJpbmRzIHRoZSBkYXRhIHRleHR1cmUgdG8gdGhlIFdlYkdMIGNvbnRleHQgZm9yIHNoYWRlciBhY2Nlc3MuXG4gICAqIFRoaXMgbWV0aG9kIHNldHMgdXAgdGhlIHRleHR1cmUgYmluZGluZyBhbmQgc2FtcGxlciBjb25maWd1cmF0aW9uXG4gICAqIHRoYXQgYWxsb3dzIHNoYWRlcnMgdG8gYWNjZXNzIHRoZSBkYXRhIHRleHR1cmUuXG4gICAqXG4gICAqIEBwYXJhbSBnbCAtIFRoZSBXZWJHTCByZW5kZXJpbmcgY29udGV4dFxuICAgKiBAcGFyYW0gc2hhZGVyUHJvZ3JhbSAtIFRoZSBzaGFkZXIgcHJvZ3JhbSB0aGF0IHdpbGwgYWNjZXNzIHRoZSBkYXRhIHRleHR1cmVcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgcGVyZm9ybXMgdGhlIGZvbGxvd2luZyBvcGVyYXRpb25zOlxuICAgKiAtIFNldHMgdGhlIGRhdGEgdGV4dHVyZSB1bmlmb3JtIHRvIHRleHR1cmUgdW5pdCAwXG4gICAqIC0gQmluZHMgdGhlIGRhdGEgdGV4dHVyZSB0byB0ZXh0dXJlIHVuaXQgMFxuICAgKiAtIENyZWF0ZXMgYW5kIGJpbmRzIGEgcmVwZWF0L25lYXJlc3Qgc2FtcGxlciBmb3Igb3B0aW1hbCBkYXRhIHRleHR1cmUgYWNjZXNzXG4gICAqXG4gICAqIFRleHR1cmUgdW5pdCAwIGlzIHVzZWQgYXMgYSBkZWRpY2F0ZWQgc2xvdCBmb3IgZGF0YSB0ZXh0dXJlIGFjY2Vzcy5cbiAgICogT3RoZXIgbWF0ZXJpYWwgdGV4dHVyZXMgc2hvdWxkIHN0YXJ0IGZyb20gdGV4dHVyZSB1bml0IDEuXG4gICAqL1xuICBiaW5kRGF0YVRleHR1cmUoZ2w6IFdlYkdMUmVuZGVyaW5nQ29udGV4dCB8IFdlYkdMMlJlbmRlcmluZ0NvbnRleHQsIHNoYWRlclByb2dyYW06IFdlYkdMUHJvZ3JhbSkge1xuICAgIGdsLnVuaWZvcm0xaSgoc2hhZGVyUHJvZ3JhbSBhcyBhbnkpLmRhdGFUZXh0dXJlLCAwKTtcbiAgICB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmJpbmRUZXh0dXJlMkQoMCwgdGhpcy5fX2RhdGFUZXh0dXJlLnRleHR1cmVVaWQpO1xuICAgIGNvbnN0IHNhbXBsZXJVaWQgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmNyZWF0ZU9yR2V0VGV4dHVyZVNhbXBsZXJSZXBlYXROZWFyZXN0KCk7XG4gICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5iaW5kVGV4dHVyZVNhbXBsZXIoMCwgc2FtcGxlclVpZCk7XG4gICAgdGhpcy5iaW5kSW5zdGFuY2VTaWRUZXh0dXJlcyhnbCwgc2hhZGVyUHJvZ3JhbSk7XG4gIH1cblxuICAvKipcbiAgICogQmluZHMgdGhlIGVuZ2luZS13aWRlIGluc3RhbmNlIFNJRCAvIHJlbWFwIHRleHR1cmVzIHVzZWQgYnkgbXVsdGktZHJhdyByZW5kZXJpbmcuXG4gICAqIFRoZSB0ZXh0dXJlcyBhcmUgZGVjbGFyZWQgaW4gdGhlIGNvbW1vbiB2ZXJ0ZXggc2hhZGVyIGluY2x1ZGUgYW5kIGFyZSBvbmx5IHVzZWRcbiAgICogd2hlbiBSTl9VU0VfSU5TVEFOQ0VfU0lEX1RFWFRVUkUgaXMgZGVmaW5lZC5cbiAgICovXG4gIGJpbmRJbnN0YW5jZVNpZFRleHR1cmVzKGdsOiBXZWJHTFJlbmRlcmluZ0NvbnRleHQgfCBXZWJHTDJSZW5kZXJpbmdDb250ZXh0LCBzaGFkZXJQcm9ncmFtOiBXZWJHTFByb2dyYW0pOiB2b2lkIHtcbiAgICBjb25zdCB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgY29uc3QgZ2x3ID0gd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuY3VycmVudFdlYkdMQ29udGV4dFdyYXBwZXI7XG4gICAgaWYgKGdsdyA9PSBudWxsIHx8IGdsdy53ZWJnbDJFeHRNRCA9PSBudWxsIHx8ICF0aGlzLl9fZW5naW5lLmNvbmZpZy5pc011bHRpRHJhd0VuYWJsZWQpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgdGFibGUgPSB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5pbnN0YW5jZVNpZFRhYmxlO1xuICAgIGlmICghdGFibGUuaXNTdXBwb3J0ZWQpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCBwcm9ncmFtID0gc2hhZGVyUHJvZ3JhbSBhcyBhbnk7XG4gICAgaWYgKHByb2dyYW0uX19pbnN0YW5jZVNpZFRleHR1cmVMb2NhdGlvbiA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICBwcm9ncmFtLl9faW5zdGFuY2VTaWREYXRhVGV4dHVyZUluZGV4TG9jYXRpb24gPSBnbC5nZXRVbmlmb3JtTG9jYXRpb24oXG4gICAgICAgIHNoYWRlclByb2dyYW0sXG4gICAgICAgICd1X2luc3RhbmNlU2lkRGF0YVRleHR1cmVJbmRleCdcbiAgICAgICk7XG4gICAgICBwcm9ncmFtLl9faW5zdGFuY2VSZW1hcERhdGFUZXh0dXJlSW5kZXhMb2NhdGlvbiA9IGdsLmdldFVuaWZvcm1Mb2NhdGlvbihcbiAgICAgICAgc2hhZGVyUHJvZ3JhbSxcbiAgICAgICAgJ3VfaW5zdGFuY2VSZW1hcERhdGFUZXh0dXJlSW5kZXgnXG4gICAgICApO1xuICAgICAgcHJvZ3JhbS5fX2luc3RhbmNlUmVtYXBJZGVudGl0eUxvY2F0aW9uID0gZ2wuZ2V0VW5pZm9ybUxvY2F0aW9uKHNoYWRlclByb2dyYW0sICd1X2luc3RhbmNlUmVtYXBJZGVudGl0eScpO1xuICAgICAgLy8gS2VlcCB0aGUgb2xkIHByb3BlcnR5IG5hbWUgZGVmaW5lZCBzbyB0aGUgb25lLXRpbWUgbG9jYXRpb24gbG9va3VwIGlzIG5vdCByZXBlYXRlZC5cbiAgICAgIHByb2dyYW0uX19pbnN0YW5jZVNpZFRleHR1cmVMb2NhdGlvbiA9IG51bGw7XG4gICAgfVxuICAgIGlmIChwcm9ncmFtLl9faW5zdGFuY2VTaWREYXRhVGV4dHVyZUluZGV4TG9jYXRpb24gIT0gbnVsbCkge1xuICAgICAgZ2wudW5pZm9ybTFpKHByb2dyYW0uX19pbnN0YW5jZVNpZERhdGFUZXh0dXJlSW5kZXhMb2NhdGlvbiwgdGhpcy5fX2RhdGFUZXh0dXJlLmluc3RhbmNlU2lkQmFzZVZlYzQpO1xuICAgICAgcHJvZ3JhbS5fX2luc3RhbmNlU2lkRGF0YVRleHR1cmVJbmRleFZhbHVlID0gdGhpcy5fX2RhdGFUZXh0dXJlLmluc3RhbmNlU2lkQmFzZVZlYzQ7XG4gICAgfVxuICAgIGlmIChwcm9ncmFtLl9faW5zdGFuY2VSZW1hcERhdGFUZXh0dXJlSW5kZXhMb2NhdGlvbiAhPSBudWxsKSB7XG4gICAgICBnbC51bmlmb3JtMWkocHJvZ3JhbS5fX2luc3RhbmNlUmVtYXBEYXRhVGV4dHVyZUluZGV4TG9jYXRpb24sIHRoaXMuX19kYXRhVGV4dHVyZS5pbnN0YW5jZVJlbWFwQmFzZVZlYzQpO1xuICAgICAgcHJvZ3JhbS5fX2luc3RhbmNlUmVtYXBEYXRhVGV4dHVyZUluZGV4VmFsdWUgPSB0aGlzLl9fZGF0YVRleHR1cmUuaW5zdGFuY2VSZW1hcEJhc2VWZWM0O1xuICAgIH1cbiAgICBpZiAocHJvZ3JhbS5fX2luc3RhbmNlUmVtYXBJZGVudGl0eUxvY2F0aW9uICE9IG51bGwpIHtcbiAgICAgIGdsLnVuaWZvcm0xaShwcm9ncmFtLl9faW5zdGFuY2VSZW1hcElkZW50aXR5TG9jYXRpb24sIHRoaXMuX19pbnN0YW5jZVJlbWFwSWRlbnRpdHkpO1xuICAgICAgcHJvZ3JhbS5fX2luc3RhbmNlUmVtYXBJZGVudGl0eVZhbHVlID0gdGhpcy5fX2luc3RhbmNlUmVtYXBJZGVudGl0eTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhbmQgdXBkYXRlcyB0aGUgVW5pZm9ybSBCdWZmZXIgT2JqZWN0IChVQk8pIHdpdGggY3VycmVudCBzaGFkZXIgZGF0YS5cbiAgICogVGhpcyBtZXRob2QgaXMgb25seSBhY3RpdmUgd2hlbiBVQk8gdXNhZ2UgaXMgZW5hYmxlZCBhbmQgV2ViR0wgMi4wIGlzIGF2YWlsYWJsZS5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhlIFVCTyBzdG9yZXMgdGhlIHNhbWUgZGF0YSBhcyB0aGUgZGF0YSB0ZXh0dXJlIGJ1dCBpbiBhIGRpZmZlcmVudCBmb3JtYXRcbiAgICogb3B0aW1pemVkIGZvciB1bmlmb3JtIGJ1ZmZlciBhY2Nlc3MuIFRoaXMgbWV0aG9kIGhhbmRsZXM6XG4gICAqIC0gSW5pdGlhbCBVQk8gY3JlYXRpb24gd2l0aCBwcm9wZXIgc2l6ZSBhbGxvY2F0aW9uXG4gICAqIC0gVXBkYXRpbmcgZXhpc3RpbmcgVUJPIHdpdGggbmV3IGRhdGEgZnJvbSBHUFUgaW5zdGFuY2UgYnVmZmVyXG4gICAqIC0gUmVzcGVjdGluZyBhbGlnbm1lbnQgcmVxdWlyZW1lbnRzIGZvciB1bmlmb3JtIGJ1ZmZlciBsYXlvdXRzXG4gICAqL1xuICBjcmVhdGVBbmRVcGRhdGVVQk8oKSB7XG4gICAgaWYgKHRoaXMuX19pc1Vib1VzZSgpKSB7XG4gICAgICBjb25zdCBnbHcgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyO1xuICAgICAgY29uc3QgYWxpZ25lZE1heFVuaWZvcm1CbG9ja1NpemUgPSBnbHchLmdldEFsaWduZWRNYXhVbmlmb3JtQmxvY2tTaXplKCk7XG4gICAgICBjb25zdCBtYXhDb252ZW50aW9uQmxvY2tzID0gZ2x3IS5nZXRNYXhDb252ZW50aW9uVW5pZm9ybUJsb2NrcygpO1xuICAgICAgY29uc3QgbWVtb3J5TWFuYWdlciA9IHRoaXMuX19lbmdpbmUubWVtb3J5TWFuYWdlcjtcbiAgICAgIGNvbnN0IGJ1ZmZlcjogQnVmZmVyIHwgdW5kZWZpbmVkID0gbWVtb3J5TWFuYWdlci5nZXRCdWZmZXIoQnVmZmVyVXNlLkdQVUluc3RhbmNlRGF0YSk7XG4gICAgICBpZiAodGhpcy5fX2RhdGFVQk9VaWQgPT09IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkKSB7XG4gICAgICAgIHRoaXMuX19kYXRhVUJPVWlkID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5zZXR1cFVuaWZvcm1CdWZmZXJEYXRhQXJlYShcbiAgICAgICAgICBuZXcgRmxvYXQzMkFycmF5KGJ1ZmZlciEuZ2V0QXJyYXlCdWZmZXIoKSlcbiAgICAgICAgKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGNvbnN0IGFycmF5ID0gbmV3IEZsb2F0MzJBcnJheShidWZmZXIhLmdldEFycmF5QnVmZmVyKCkpO1xuICAgICAgICB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LnVwZGF0ZVVuaWZvcm1CdWZmZXIoXG4gICAgICAgICAgdGhpcy5fX2RhdGFVQk9VaWQsXG4gICAgICAgICAgYXJyYXksXG4gICAgICAgICAgMCxcbiAgICAgICAgICAoYWxpZ25lZE1heFVuaWZvcm1CbG9ja1NpemUgKiBtYXhDb252ZW50aW9uQmxvY2tzKSAvIDQgLy8gKDQgYnl0ZXMgdW5pdClcbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogRGV0ZXJtaW5lcyB3aGV0aGVyIFVuaWZvcm0gQnVmZmVyIE9iamVjdHMgKFVCTykgc2hvdWxkIGJlIHVzZWQgZm9yIGRhdGEgc3RvcmFnZS5cbiAgICogVUJPcyBhcmUgb25seSB1c2VkIHdoZW4gYm90aCBXZWJHTCAyLjAgaXMgYXZhaWxhYmxlIGFuZCBVQk8gdXNhZ2UgaXMgZW5hYmxlZCBpbiBjb25maWd1cmF0aW9uLlxuICAgKlxuICAgKiBAcmV0dXJucyB0cnVlIGlmIFVCT3Mgc2hvdWxkIGJlIHVzZWQsIGZhbHNlIG90aGVyd2lzZVxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBVQk9zIHByb3ZpZGUgbW9yZSBlZmZpY2llbnQgdW5pZm9ybSBkYXRhIHRyYW5zZmVyIGZvciBXZWJHTCAyLjAgY29udGV4dHNcbiAgICogYW5kIGNhbiBzdG9yZSBsYXJnZXIgYW1vdW50cyBvZiB1bmlmb3JtIGRhdGEgY29tcGFyZWQgdG8gaW5kaXZpZHVhbCB1bmlmb3Jtcy5cbiAgICovXG4gIHByaXZhdGUgX19pc1Vib1VzZSgpIHtcbiAgICByZXR1cm4gKFxuICAgICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlciEuaXNXZWJHTDIgJiYgdGhpcy5fX2VuZ2luZS5jb25maWcuaXNVYm9FbmFibGVkXG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBLZWVwcyB0aGUgZGF0YS10ZXh0dXJlIGJhc2UgaW5kaWNlcyBvZiB0aGUgaW5zdGFuY2UgdGFibGVzIGluIHN5bmMgd2l0aCB0aGVcbiAgICogY3VycmVudCB0ZXh0dXJlIGxheW91dC4gVGhlIGluZGljZXMgY2hhbmdlIHdoZW4gdGhlIGRhdGEgdGV4dHVyZSBpcyByZWNyZWF0ZWRcbiAgICogKGUuZy4gdGhlIGluc3RhbmNlIHNsb3QgY2FwYWNpdHkgZ3Jldykgd2hpbGUgdGhlIHNhbWUgcHJvZ3JhbSBzdGF5cyBib3VuZC5cbiAgICovXG4gIHNldEluc3RhbmNlU2lkRGF0YVRleHR1cmVJbmRpY2VzKGdsOiBXZWJHTDJSZW5kZXJpbmdDb250ZXh0LCBzaGFkZXJQcm9ncmFtOiBXZWJHTFByb2dyYW0pOiB2b2lkIHtcbiAgICBjb25zdCBwcm9ncmFtID0gc2hhZGVyUHJvZ3JhbSBhcyBhbnk7XG4gICAgaWYgKHByb2dyYW0uX19pbnN0YW5jZVNpZERhdGFUZXh0dXJlSW5kZXhMb2NhdGlvbiA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IHNpZEJhc2UgPSB0aGlzLl9fZGF0YVRleHR1cmUuaW5zdGFuY2VTaWRCYXNlVmVjNDtcbiAgICBpZiAocHJvZ3JhbS5fX2luc3RhbmNlU2lkRGF0YVRleHR1cmVJbmRleFZhbHVlICE9PSBzaWRCYXNlKSB7XG4gICAgICBnbC51bmlmb3JtMWkocHJvZ3JhbS5fX2luc3RhbmNlU2lkRGF0YVRleHR1cmVJbmRleExvY2F0aW9uLCBzaWRCYXNlKTtcbiAgICAgIHByb2dyYW0uX19pbnN0YW5jZVNpZERhdGFUZXh0dXJlSW5kZXhWYWx1ZSA9IHNpZEJhc2U7XG4gICAgfVxuICAgIGNvbnN0IHJlbWFwQmFzZSA9IHRoaXMuX19kYXRhVGV4dHVyZS5pbnN0YW5jZVJlbWFwQmFzZVZlYzQ7XG4gICAgaWYgKHByb2dyYW0uX19pbnN0YW5jZVJlbWFwRGF0YVRleHR1cmVJbmRleFZhbHVlICE9PSByZW1hcEJhc2UpIHtcbiAgICAgIGdsLnVuaWZvcm0xaShwcm9ncmFtLl9faW5zdGFuY2VSZW1hcERhdGFUZXh0dXJlSW5kZXhMb2NhdGlvbiwgcmVtYXBCYXNlKTtcbiAgICAgIHByb2dyYW0uX19pbnN0YW5jZVJlbWFwRGF0YVRleHR1cmVJbmRleFZhbHVlID0gcmVtYXBCYXNlO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBLZWVwcyB0aGUgcmVtYXAtaWRlbnRpdHkgdW5pZm9ybSBpbiBzeW5jIHdpdGggdGhlIGN1cnJlbnQgcmVuZGVyIHBhc3MuIFRoZSBjdWxsaW5nXG4gICAqIHN0YXRlIGNhbiBjaGFuZ2UgYmV0d2VlbiBwYXNzZXMgd2hpbGUgdGhlIHNhbWUgc2hhZGVyIHByb2dyYW0gc3RheXMgYm91bmQsIHNvIHRoaXNcbiAgICogaXMgY2hlY2tlZCBiZWZvcmUgZXZlcnkgZHJhdyAoYSBjaGVhcCBwcm9wZXJ0eSBjb21wYXJpc29uIHdoZW4gdW5jaGFuZ2VkKS5cbiAgICovXG4gIHNldEluc3RhbmNlUmVtYXBJZGVudGl0eShnbDogV2ViR0wyUmVuZGVyaW5nQ29udGV4dCwgc2hhZGVyUHJvZ3JhbTogV2ViR0xQcm9ncmFtKTogdm9pZCB7XG4gICAgY29uc3QgcHJvZ3JhbSA9IHNoYWRlclByb2dyYW0gYXMgYW55O1xuICAgIGlmIChwcm9ncmFtLl9faW5zdGFuY2VSZW1hcElkZW50aXR5TG9jYXRpb24gPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCBpZGVudGl0eSA9IHRoaXMuX19pbnN0YW5jZVJlbWFwSWRlbnRpdHk7XG4gICAgaWYgKHByb2dyYW0uX19pbnN0YW5jZVJlbWFwSWRlbnRpdHlWYWx1ZSA9PT0gaWRlbnRpdHkpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgZ2wudW5pZm9ybTFpKHByb2dyYW0uX19pbnN0YW5jZVJlbWFwSWRlbnRpdHlMb2NhdGlvbiwgaWRlbnRpdHkpO1xuICAgIHByb2dyYW0uX19pbnN0YW5jZVJlbWFwSWRlbnRpdHlWYWx1ZSA9IGlkZW50aXR5O1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUEsU0FBUyx1QkFBdUI7QUFDaEMsU0FBUyw2QkFBNkI7QUFDdEMsU0FBUyw4QkFBOEI7QUFDdkMsU0FBUyxpQkFBaUI7QUFFMUIsU0FBUyxpQkFBaUI7QUFJMUIsU0FBUywrQkFBK0I7QUFJeEMsU0FBUyx3QkFBd0I7QUFRMUIsSUFBTSw0QkFBTixNQUFnQztBQUFBLEVBYXJDLFlBQVksUUFBZ0Isd0JBQW9DO0FBVmhFLFNBQVFBLEtBQW9DLHdCQUF3QjtBQVFwRTtBQUFBO0FBQUE7QUFBQTtBQUFBLFNBQVFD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VUFBVSxLQUFLTCxHQUFjO0FBQ25DLFFBQUksUUFBUVEsT0FBdUMsU0FBUztBQUMxRCxTQUFHLFVBQVUsUUFBUUgsSUFBdUMsT0FBTztBQUNuRSxjQUFRRyxLQUFxQztBQUFBLElBQy9DO0FBQ0EsVUFBTSxZQUFZLEtBQUtSLEdBQWM7QUFDckMsUUFBSSxRQUFRUyxPQUF5QyxXQUFXO0FBQzlELFNBQUcsVUFBVSxRQUFRSCxJQUF5QyxTQUFTO0FBQ3ZFLGNBQVFHLEtBQXVDO0FBQUEsSUFDakQ7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT0EseUJBQXlCLElBQTRCLGVBQW1DO0FBQ3RGLFVBQU0sVUFBVTtBQUNoQixRQUFJLFFBQVFGLE1BQW1DLE1BQU07QUFDbkQ7QUFBQSxJQUNGO0FBQ0EsVUFBTSxXQUFXLEtBQUtUO0FBQ3RCLFFBQUksUUFBUVksT0FBaUMsVUFBVTtBQUNyRDtBQUFBLElBQ0Y7QUFDQSxPQUFHLFVBQVUsUUFBUUgsSUFBaUMsUUFBUTtBQUM5RCxZQUFRRyxLQUErQjtBQUFBLEVBQ3pDO0FBQ0Y7IiwKICAibmFtZXMiOiBbIl9fZGF0YVVCT1VpZCIsICJfX2luc3RhbmNlUmVtYXBJZGVudGl0eSIsICJfX2VuZ2luZSIsICJfX2RhdGFUZXh0dXJlIiwgIl9fY3VycmVudENvbXBvbmVudFNJRHMiLCAiX19sYXN0VXBsb2FkZWRDb21wb25lbnRTSURzIiwgIl9fbGFzdENvbXBvbmVudFNJRHNQcm9ncmFtIiwgIl9faW5zdGFuY2VTaWRUZXh0dXJlTG9jYXRpb24iLCAiX19pbnN0YW5jZVNpZERhdGFUZXh0dXJlSW5kZXhMb2NhdGlvbiIsICJfX2luc3RhbmNlUmVtYXBEYXRhVGV4dHVyZUluZGV4TG9jYXRpb24iLCAiX19pbnN0YW5jZVJlbWFwSWRlbnRpdHlMb2NhdGlvbiIsICJfX2luc3RhbmNlU2lkRGF0YVRleHR1cmVJbmRleFZhbHVlIiwgIl9faW5zdGFuY2VSZW1hcERhdGFUZXh0dXJlSW5kZXhWYWx1ZSIsICJfX2luc3RhbmNlUmVtYXBJZGVudGl0eVZhbHVlIiwgIl9faXNVYm9Vc2UiXQp9Cg==
