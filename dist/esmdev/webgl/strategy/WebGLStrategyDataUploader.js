// src/webgl/strategy/WebGLStrategyDataUploader.ts
import { CameraComponent } from "../../foundation/components/Camera/CameraComponent.js";
import { MeshRendererComponent } from "../../foundation/components/MeshRenderer/MeshRendererComponent.js";
import { WellKnownComponentTIDs } from "../../foundation/components/WellKnownComponentTIDs.js";
import { CURRENT_ENVIRONMENT_SID_INDEX } from "../../foundation/core/GlobalDataRepository.js";
import { BufferUse } from "../../foundation/definitions/BufferUse.js";
import { Primitive } from "../../foundation/geometry/Primitive.js";
import { CGAPIResourceRepository } from "../../foundation/renderer/CGAPIResourceRepository.js";
import { WebGLDataTexture } from "../textures/WebGLDataTexture.js";
var WebGLStrategyDataUploader = class {
  constructor(engine, onDataTextureRecreated) {
    this.RF = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    /**
     * 1 when every mesh drawn in the current pass shows all of its instances, which lets the
     * vertex shader skip the remap texture fetch and read the SID texel directly.
     */
    this.SF = 1;
    this.c = engine;
    this.PF = new WebGLDataTexture(engine, onDataTextureRecreated);
    this.QF = this.c.globalDataRepository.getValue("currentComponentSIDs", 0);
  }
  /** Drops the data texture and the uniform buffer of the uploader. */
  destroy() {
    const webglResourceRepository = this.c.webglResourceRepository;
    this.PF.destroy();
    if (this.RF !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      webglResourceRepository.deleteUniformBuffer(this.RF);
      this.RF = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
  }
  /** Deletes the data texture; a new one is created on the next frame. */
  deleteDataTexture() {
    this.PF.delete();
  }
  /** Recreates the data texture after a mesh setup added morph target data. */
  recreateIfMorphDataGrew() {
    this.PF.recreateIfMorphDataGrew();
  }
  /** Recreates the data texture when the instance SID / remap rows no longer fit. */
  recreateIfInstanceSidCapacityExceeded() {
    this.PF.recreateIfInstanceSidCapacityExceeded();
  }
  /** Whether the data texture has to be recreated (none has been created yet). */
  isDataTextureInvalid() {
    return this.PF.textureUid === CGAPIResourceRepository.InvalidCGAPIResourceUid;
  }
  /** Uploads the GPU instance data (and the dirty light cluster ranges) into the data texture. */
  updateDataTexture() {
    this.PF.update();
  }
  /** Re-binds the current component SIDs of the engine after GlobalDataRepository re-initialized them. */
  resetCurrentComponentSIDs() {
    this.QF = this.c.globalDataRepository.getValue("currentComponentSIDs", 0);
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
    this.SF = anyCulled ? 0 : 1;
    if (!anyCulled) {
      this.PF.uploadInstanceSidTables(table, this.SF);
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
    this.PF.uploadInstanceSidTables(table, this.SF);
  }
  /**
   * Sets the current component SIDs for each display index in VR/non-VR rendering.
   * This method configures camera component SIDs based on the rendering mode
   * and display configuration, and the environment SID of the render pass.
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
    this.QF._v[CURRENT_ENVIRONMENT_SID_INDEX] = renderPass._getEffectiveEnvironment().environmentSID;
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
      this.QF._v[WellKnownComponentTIDs.CameraComponentTID] = cameraComponentSid;
    } else {
      let cameraComponent = renderPass.cameraComponent;
      if (cameraComponent == null) {
        cameraComponent = this.c.componentRepository.getComponent(
          CameraComponent,
          CameraComponent.getCurrent(this.c)
        );
      }
      if (cameraComponent) {
        this.QF._v[WellKnownComponentTIDs.CameraComponentTID] = cameraComponent.componentSID;
      } else {
        this.QF._v[WellKnownComponentTIDs.CameraComponentTID] = -1;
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
    if (this.QF == null) {
      this.QF = this.c.globalDataRepository.getValue("currentComponentSIDs", 0);
    }
    this.QF._v[0] = material.materialSID;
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
    const cameraSid = this.QF._v[WellKnownComponentTIDs.CameraComponentTID];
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
    const values = this.QF._v;
    let lastValues = this.XF;
    if (this.WF === shaderProgram && lastValues != null && lastValues.length === values.length) {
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
      this.XF = lastValues;
    }
    lastValues.set(values);
    this.WF = shaderProgram;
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
    this.c.webglResourceRepository.bindTexture2D(0, this.PF.textureUid);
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
    if (program.$F === void 0) {
      program.TF = gl.getUniformLocation(
        shaderProgram,
        "u_instanceSidDataTextureIndex"
      );
      program.VF = gl.getUniformLocation(
        shaderProgram,
        "u_instanceRemapDataTextureIndex"
      );
      program.UF = gl.getUniformLocation(shaderProgram, "u_instanceRemapIdentity");
      program.$F = null;
    }
    if (program.TF != null) {
      gl.uniform1i(program.TF, this.PF.instanceSidBaseVec4);
      program.YF = this.PF.instanceSidBaseVec4;
    }
    if (program.VF != null) {
      gl.uniform1i(program.VF, this.PF.instanceRemapBaseVec4);
      program.ZF = this.PF.instanceRemapBaseVec4;
    }
    if (program.UF != null) {
      gl.uniform1i(program.UF, this.SF);
      program._F = this.SF;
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
    if (this.aG()) {
      const glw = this.c.webglResourceRepository.currentWebGLContextWrapper;
      const alignedMaxUniformBlockSize = glw.getAlignedMaxUniformBlockSize();
      const maxConventionBlocks = glw.getMaxConventionUniformBlocks();
      const memoryManager = this.c.memoryManager;
      const buffer = memoryManager.getBuffer(BufferUse.GPUInstanceData);
      if (this.RF === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        this.RF = this.c.webglResourceRepository.setupUniformBufferDataArea(
          new Float32Array(buffer.getArrayBuffer())
        );
      } else {
        const array = new Float32Array(buffer.getArrayBuffer());
        this.c.webglResourceRepository.updateUniformBuffer(
          this.RF,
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
  aG() {
    return this.c.webglResourceRepository.currentWebGLContextWrapper.isWebGL2 && this.c.config.isUboEnabled;
  }
  /**
   * Keeps the data-texture base indices of the instance tables in sync with the
   * current texture layout. The indices change when the data texture is recreated
   * (e.g. the instance slot capacity grew) while the same program stays bound.
   */
  setInstanceSidDataTextureIndices(gl, shaderProgram) {
    const program = shaderProgram;
    if (program.TF == null) {
      return;
    }
    const sidBase = this.PF.instanceSidBaseVec4;
    if (program.YF !== sidBase) {
      gl.uniform1i(program.TF, sidBase);
      program.YF = sidBase;
    }
    const remapBase = this.PF.instanceRemapBaseVec4;
    if (program.ZF !== remapBase) {
      gl.uniform1i(program.VF, remapBase);
      program.ZF = remapBase;
    }
  }
  /**
   * Keeps the remap-identity uniform in sync with the current render pass. The culling
   * state can change between passes while the same shader program stays bound, so this
   * is checked before every draw (a cheap property comparison when unchanged).
   */
  setInstanceRemapIdentity(gl, shaderProgram) {
    const program = shaderProgram;
    if (program.UF == null) {
      return;
    }
    const identity = this.SF;
    if (program._F === identity) {
      return;
    }
    gl.uniform1i(program.UF, identity);
    program._F = identity;
  }
};
export {
  WebGLStrategyDataUploader
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdsL3N0cmF0ZWd5L1dlYkdMU3RyYXRlZ3lEYXRhVXBsb2FkZXIudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7IENhbWVyYUNvbXBvbmVudCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9DYW1lcmEvQ2FtZXJhQ29tcG9uZW50JztcbmltcG9ydCB7IE1lc2hSZW5kZXJlckNvbXBvbmVudCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9NZXNoUmVuZGVyZXIvTWVzaFJlbmRlcmVyQ29tcG9uZW50JztcbmltcG9ydCB7IFdlbGxLbm93bkNvbXBvbmVudFRJRHMgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvV2VsbEtub3duQ29tcG9uZW50VElEcyc7XG5pbXBvcnQgeyBDVVJSRU5UX0VOVklST05NRU5UX1NJRF9JTkRFWCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29yZS9HbG9iYWxEYXRhUmVwb3NpdG9yeSc7XG5pbXBvcnQgeyBCdWZmZXJVc2UgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL0J1ZmZlclVzZSc7XG5pbXBvcnQgdHlwZSB7IE1lc2ggfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2dlb21ldHJ5L01lc2gnO1xuaW1wb3J0IHsgUHJpbWl0aXZlIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9nZW9tZXRyeS9QcmltaXRpdmUnO1xuaW1wb3J0IHR5cGUgeyBNYXRlcmlhbCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWwnO1xuaW1wb3J0IHR5cGUgeyBWZWN0b3JOIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9tYXRoL1ZlY3Rvck4nO1xuaW1wb3J0IHR5cGUgeyBCdWZmZXIgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL21lbW9yeS9CdWZmZXInO1xuaW1wb3J0IHsgQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3JlbmRlcmVyL0NHQVBJUmVzb3VyY2VSZXBvc2l0b3J5JztcbmltcG9ydCB0eXBlIHsgUmVuZGVyUGFzcyB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvUmVuZGVyUGFzcyc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgdHlwZSB7IENHQVBJUmVzb3VyY2VIYW5kbGUsIFByaW1pdGl2ZVVJRCB9IGZyb20gJy4uLy4uL3R5cGVzL0NvbW1vblR5cGVzJztcbmltcG9ydCB7IFdlYkdMRGF0YVRleHR1cmUgfSBmcm9tICcuLi90ZXh0dXJlcy9XZWJHTERhdGFUZXh0dXJlJztcblxuLyoqXG4gKiBVcGxvYWRzIHRoZSBwZXItZnJhbWUgZGF0YSBvZiB0aGUgV2ViR0wgc3RyYXRlZ3kgdG8gdGhlIEdQVTogdGhlIGRhdGEgdGV4dHVyZSwgdGhlIHVuaWZvcm0gYnVmZmVyICh3aGVuIFVCT3NcbiAqIGFyZSBlbmFibGVkKSwgdGhlIGluc3RhbmNlIFNJRCAvIHJlbWFwIHRhYmxlcywgdGhlIGxpZ2h0IGNsdXN0ZXIgdmlldyBhbmQgdGhlIGN1cnJlbnQgY29tcG9uZW50IFNJRHMuXG4gKlxuICogT3duZWQgYnkgYFdlYkdMU3RyYXRlZ3lXZWJHTDJgLCB3aGljaCBjYWxscyBpdCBmcm9tICRsb2FkLCBwcmVyZW5kZXIsIHRoZSBkcmF3IGxvb3AgYW5kIGRlc3Ryb3kuXG4gKi9cbmV4cG9ydCBjbGFzcyBXZWJHTFN0cmF0ZWd5RGF0YVVwbG9hZGVyIHtcbiAgcHJpdmF0ZSBfX2VuZ2luZTogRW5naW5lO1xuICBwcml2YXRlIF9fZGF0YVRleHR1cmU6IFdlYkdMRGF0YVRleHR1cmU7XG4gIHByaXZhdGUgX19kYXRhVUJPVWlkOiBDR0FQSVJlc291cmNlSGFuZGxlID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gIHByaXZhdGUgX19jdXJyZW50Q29tcG9uZW50U0lEcz86IFZlY3Rvck47XG4gIHByaXZhdGUgX19sYXN0Q29tcG9uZW50U0lEc1Byb2dyYW0/OiBXZWJHTFByb2dyYW07XG4gIHByaXZhdGUgX19sYXN0VXBsb2FkZWRDb21wb25lbnRTSURzPzogRmxvYXQzMkFycmF5O1xuICAvKipcbiAgICogMSB3aGVuIGV2ZXJ5IG1lc2ggZHJhd24gaW4gdGhlIGN1cnJlbnQgcGFzcyBzaG93cyBhbGwgb2YgaXRzIGluc3RhbmNlcywgd2hpY2ggbGV0cyB0aGVcbiAgICogdmVydGV4IHNoYWRlciBza2lwIHRoZSByZW1hcCB0ZXh0dXJlIGZldGNoIGFuZCByZWFkIHRoZSBTSUQgdGV4ZWwgZGlyZWN0bHkuXG4gICAqL1xuICBwcml2YXRlIF9faW5zdGFuY2VSZW1hcElkZW50aXR5ID0gMTtcblxuICBjb25zdHJ1Y3RvcihlbmdpbmU6IEVuZ2luZSwgb25EYXRhVGV4dHVyZVJlY3JlYXRlZDogKCkgPT4gdm9pZCkge1xuICAgIHRoaXMuX19lbmdpbmUgPSBlbmdpbmU7XG4gICAgdGhpcy5fX2RhdGFUZXh0dXJlID0gbmV3IFdlYkdMRGF0YVRleHR1cmUoZW5naW5lLCBvbkRhdGFUZXh0dXJlUmVjcmVhdGVkKTtcbiAgICB0aGlzLl9fY3VycmVudENvbXBvbmVudFNJRHMgPSB0aGlzLl9fZW5naW5lLmdsb2JhbERhdGFSZXBvc2l0b3J5LmdldFZhbHVlKCdjdXJyZW50Q29tcG9uZW50U0lEcycsIDApO1xuICB9XG5cbiAgLyoqIERyb3BzIHRoZSBkYXRhIHRleHR1cmUgYW5kIHRoZSB1bmlmb3JtIGJ1ZmZlciBvZiB0aGUgdXBsb2FkZXIuICovXG4gIGRlc3Ryb3koKTogdm9pZCB7XG4gICAgY29uc3Qgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIHRoaXMuX19kYXRhVGV4dHVyZS5kZXN0cm95KCk7XG4gICAgaWYgKHRoaXMuX19kYXRhVUJPVWlkICE9PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCkge1xuICAgICAgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuZGVsZXRlVW5pZm9ybUJ1ZmZlcih0aGlzLl9fZGF0YVVCT1VpZCk7XG4gICAgICB0aGlzLl9fZGF0YVVCT1VpZCA9IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkO1xuICAgIH1cbiAgfVxuXG4gIC8qKiBEZWxldGVzIHRoZSBkYXRhIHRleHR1cmU7IGEgbmV3IG9uZSBpcyBjcmVhdGVkIG9uIHRoZSBuZXh0IGZyYW1lLiAqL1xuICBkZWxldGVEYXRhVGV4dHVyZSgpOiB2b2lkIHtcbiAgICB0aGlzLl9fZGF0YVRleHR1cmUuZGVsZXRlKCk7XG4gIH1cblxuICAvKiogUmVjcmVhdGVzIHRoZSBkYXRhIHRleHR1cmUgYWZ0ZXIgYSBtZXNoIHNldHVwIGFkZGVkIG1vcnBoIHRhcmdldCBkYXRhLiAqL1xuICByZWNyZWF0ZUlmTW9ycGhEYXRhR3JldygpOiB2b2lkIHtcbiAgICB0aGlzLl9fZGF0YVRleHR1cmUucmVjcmVhdGVJZk1vcnBoRGF0YUdyZXcoKTtcbiAgfVxuXG4gIC8qKiBSZWNyZWF0ZXMgdGhlIGRhdGEgdGV4dHVyZSB3aGVuIHRoZSBpbnN0YW5jZSBTSUQgLyByZW1hcCByb3dzIG5vIGxvbmdlciBmaXQuICovXG4gIHJlY3JlYXRlSWZJbnN0YW5jZVNpZENhcGFjaXR5RXhjZWVkZWQoKTogdm9pZCB7XG4gICAgdGhpcy5fX2RhdGFUZXh0dXJlLnJlY3JlYXRlSWZJbnN0YW5jZVNpZENhcGFjaXR5RXhjZWVkZWQoKTtcbiAgfVxuXG4gIC8qKiBXaGV0aGVyIHRoZSBkYXRhIHRleHR1cmUgaGFzIHRvIGJlIHJlY3JlYXRlZCAobm9uZSBoYXMgYmVlbiBjcmVhdGVkIHlldCkuICovXG4gIGlzRGF0YVRleHR1cmVJbnZhbGlkKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9fZGF0YVRleHR1cmUudGV4dHVyZVVpZCA9PT0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gIH1cblxuICAvKiogVXBsb2FkcyB0aGUgR1BVIGluc3RhbmNlIGRhdGEgKGFuZCB0aGUgZGlydHkgbGlnaHQgY2x1c3RlciByYW5nZXMpIGludG8gdGhlIGRhdGEgdGV4dHVyZS4gKi9cbiAgdXBkYXRlRGF0YVRleHR1cmUoKTogdm9pZCB7XG4gICAgdGhpcy5fX2RhdGFUZXh0dXJlLnVwZGF0ZSgpO1xuICB9XG5cbiAgLyoqIFJlLWJpbmRzIHRoZSBjdXJyZW50IGNvbXBvbmVudCBTSURzIG9mIHRoZSBlbmdpbmUgYWZ0ZXIgR2xvYmFsRGF0YVJlcG9zaXRvcnkgcmUtaW5pdGlhbGl6ZWQgdGhlbS4gKi9cbiAgcmVzZXRDdXJyZW50Q29tcG9uZW50U0lEcygpOiB2b2lkIHtcbiAgICB0aGlzLl9fY3VycmVudENvbXBvbmVudFNJRHMgPSB0aGlzLl9fZW5naW5lLmdsb2JhbERhdGFSZXBvc2l0b3J5LmdldFZhbHVlKCdjdXJyZW50Q29tcG9uZW50U0lEcycsIDApO1xuICB9XG5cbiAgLyoqXG4gICAqIFBhY2tzIHRoZSB2aXNpYmxlIGluc3RhbmNlcyBvZiBldmVyeSBtZXNoIGRyYXduIGluIHRoaXMgcGFzcyBpbnRvIHRoZSBlbmdpbmUtd2lkZVxuICAgKiByZW1hcCB0YWJsZSBhbmQgdXBsb2FkcyB0aGUgaW5zdGFuY2UgU0lEIC8gcmVtYXAgdGV4dHVyZXMgb25jZSBiZWZvcmUgZHJhd2luZy5cbiAgICogVGhpcyBtdXN0IGhhcHBlbiBiZWZvcmUgYW55IGRyYXcgc28gdGhhdCBhIG11bHRpLWRyYXcgYmF0Y2ggc3Bhbm5pbmcgc2V2ZXJhbCBtZXNoZXNcbiAgICogc2VlcyB0aGUgcmVtYXAgZW50cmllcyBvZiBhbGwgaXRzIG1lc2hlcy5cbiAgICovXG4gIHVwbG9hZEluc3RhbmNlVGFibGVzKHByaW1pdGl2ZVVpZHM6IFByaW1pdGl2ZVVJRFtdLCByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLCBwcmltaXRpdmVzOiBQcmltaXRpdmVbXSB8IG51bGwpOiB2b2lkIHtcbiAgICBpZiAoIXRoaXMuX19lbmdpbmUuY29uZmlnLmlzTXVsdGlEcmF3RW5hYmxlZCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgY29uc3QgZ2x3ID0gd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuY3VycmVudFdlYkdMQ29udGV4dFdyYXBwZXI7XG4gICAgaWYgKGdsdyA9PSBudWxsIHx8IGdsdy53ZWJnbDJFeHRNRCA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IHRhYmxlID0gd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuaW5zdGFuY2VTaWRUYWJsZTtcbiAgICBpZiAoIXRhYmxlLmlzU3VwcG9ydGVkKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgY3VsbGluZ1N0YXRlID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9nZXRJbnN0YW5jZUN1bGxpbmdTdGF0ZShyZW5kZXJQYXNzKTtcbiAgICBjb25zdCBhbnlDdWxsZWQgPSBjdWxsaW5nU3RhdGUgIT0gbnVsbCAmJiBjdWxsaW5nU3RhdGUuY3VsbGVkRW50aXR5Q291bnQgPiAwO1xuICAgIC8vIEV2ZXJ5IG1lc2ggc2hvd3MgYWxsIG9mIGl0cyBpbnN0YW5jZXM6IHRoZSByZW1hcCB0YWJsZSBpcyB0aGUgaWRlbnRpdHksIHNvIHRoZVxuICAgIC8vIHZlcnRleCBzaGFkZXIgY2FuIGluZGV4IHRoZSBTSUQgdGV4ZWwgZGlyZWN0bHkgYW5kIHNraXAgYSBkZXBlbmRlbnQgZmV0Y2guXG4gICAgdGhpcy5fX2luc3RhbmNlUmVtYXBJZGVudGl0eSA9IGFueUN1bGxlZCA/IDAgOiAxO1xuICAgIGlmICghYW55Q3VsbGVkKSB7XG4gICAgICAvLyBSZW1hcCBlbnRyaWVzIGFyZSB1bnVzZWQgYW5kIGV2ZXJ5IGRyYXduIG1lc2gncyBTSUQgcmVjb3JkcyBhcmUgYWxyZWFkeSB3cml0dGVuLFxuICAgICAgLy8gc28gbm90aGluZyBoYXMgdG8gYmUgcGFja2VkIGZvciB0aGlzIHBhc3MuXG4gICAgICB0aGlzLl9fZGF0YVRleHR1cmUudXBsb2FkSW5zdGFuY2VTaWRUYWJsZXModGFibGUsIHRoaXMuX19pbnN0YW5jZVJlbWFwSWRlbnRpdHkpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IGN1bGxlZEVudGl0eVN0YW1wID0gY3VsbGluZ1N0YXRlIS5jdWxsZWRFbnRpdHlTdGFtcDtcbiAgICBjb25zdCBjdWxsVGljayA9IGN1bGxpbmdTdGF0ZSEuY3VsbFRpY2s7XG4gICAgY29uc3QgY3VsbGluZ0lkID0gY3VsbGluZ1N0YXRlIS5jdWxsaW5nSWQ7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBwcmltaXRpdmVVaWRzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBwcmltaXRpdmVVaWQgPSBwcmltaXRpdmVVaWRzW2ldO1xuICAgICAgaWYgKHByaW1pdGl2ZVVpZCA9PT0gLTEpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBwcmltaXRpdmUgPSBwcmltaXRpdmVzICE9IG51bGwgPyBwcmltaXRpdmVzW2ldIDogUHJpbWl0aXZlLmdldFByaW1pdGl2ZShwcmltaXRpdmVVaWQpO1xuICAgICAgaWYgKHByaW1pdGl2ZSA9PSBudWxsKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgbWVzaCA9IHByaW1pdGl2ZS5tZXNoIGFzIE1lc2g7XG4gICAgICBpZiAobWVzaCA9PSBudWxsIHx8IG1lc2guX3dlYmdsUmVzb3VyY2VzLnJlbWFwUHJlcGFzc0lkID09PSBjdWxsaW5nSWQpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBtZXNoLl93ZWJnbFJlc291cmNlcy5yZW1hcFByZXBhc3NJZCA9IGN1bGxpbmdJZDtcbiAgICAgIG1lc2guX3dlYmdsUmVzb3VyY2VzLnBhY2tWaXNpYmxlSW5zdGFuY2VzVG9WYXJpYXRpb25WQk8oY3VsbGVkRW50aXR5U3RhbXAsIGN1bGxUaWNrKTtcbiAgICB9XG4gICAgdGhpcy5fX2RhdGFUZXh0dXJlLnVwbG9hZEluc3RhbmNlU2lkVGFibGVzKHRhYmxlLCB0aGlzLl9faW5zdGFuY2VSZW1hcElkZW50aXR5KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBjdXJyZW50IGNvbXBvbmVudCBTSURzIGZvciBlYWNoIGRpc3BsYXkgaW5kZXggaW4gVlIvbm9uLVZSIHJlbmRlcmluZy5cbiAgICogVGhpcyBtZXRob2QgY29uZmlndXJlcyBjYW1lcmEgY29tcG9uZW50IFNJRHMgYmFzZWQgb24gdGhlIHJlbmRlcmluZyBtb2RlXG4gICAqIGFuZCBkaXNwbGF5IGNvbmZpZ3VyYXRpb24sIGFuZCB0aGUgZW52aXJvbm1lbnQgU0lEIG9mIHRoZSByZW5kZXIgcGFzcy5cbiAgICpcbiAgICogQHBhcmFtIHJlbmRlclBhc3MgLSBUaGUgY3VycmVudCByZW5kZXIgcGFzcyBiZWluZyBwcm9jZXNzZWRcbiAgICogQHBhcmFtIGRpc3BsYXlJZHggLSBUaGUgZGlzcGxheSBpbmRleCAoMCBvciAxIGZvciBzdGVyZW8gcmVuZGVyaW5nKVxuICAgKiBAcGFyYW0gaXNWUk1haW5QYXNzIC0gV2hldGhlciB0aGlzIGlzIGEgVlIgbWFpbiByZW5kZXJpbmcgcGFzc1xuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBGb3IgVlIgcmVuZGVyaW5nOlxuICAgKiAtIFVzZXMgV2ViWFIgc3lzdGVtIHRvIGdldCBhcHByb3ByaWF0ZSBjYW1lcmEgY29tcG9uZW50IFNJRFxuICAgKiAtIEhhbmRsZXMgYm90aCBtdWx0aXZpZXcgYW5kIHNlcGFyYXRlIGV5ZSByZW5kZXJpbmdcbiAgICogRm9yIG5vbi1WUiByZW5kZXJpbmc6XG4gICAqIC0gVXNlcyB0aGUgcmVuZGVyIHBhc3MgY2FtZXJhIG9yIGZhbGxzIGJhY2sgdG8gY3VycmVudCBjYW1lcmFcbiAgICogLSBTZXRzIGNhbWVyYSBjb21wb25lbnQgU0lEIHRvIC0xIGlmIG5vIGNhbWVyYSBpcyBhdmFpbGFibGVcbiAgICovXG4gIHNldEN1cnJlbnRDb21wb25lbnRTSURzRm9yRWFjaERpc3BsYXlJZHgocmVuZGVyUGFzczogUmVuZGVyUGFzcywgZGlzcGxheUlkeDogMCB8IDEsIGlzVlJNYWluUGFzczogYm9vbGVhbikge1xuICAgIHRoaXMuX19jdXJyZW50Q29tcG9uZW50U0lEcyEuX3ZbQ1VSUkVOVF9FTlZJUk9OTUVOVF9TSURfSU5ERVhdID1cbiAgICAgIHJlbmRlclBhc3MuX2dldEVmZmVjdGl2ZUVudmlyb25tZW50KCkuZW52aXJvbm1lbnRTSUQ7XG4gICAgaWYgKGlzVlJNYWluUGFzcykge1xuICAgICAgbGV0IGNhbWVyYUNvbXBvbmVudFNpZCA9IC0xO1xuICAgICAgY29uc3Qgd2VieHJTeXN0ZW0gPSB0aGlzLl9fZW5naW5lLl93ZWJYUlN5c3RlbUlmRW5hYmxlZDtcbiAgICAgIGlmICh3ZWJ4clN5c3RlbT8uaXNXZWJYUk1vZGUpIHtcbiAgICAgICAgaWYgKHdlYnhyU3lzdGVtLmlzTXVsdGlWaWV3KCkpIHtcbiAgICAgICAgICBjYW1lcmFDb21wb25lbnRTaWQgPSB3ZWJ4clN5c3RlbS5fZ2V0Q2FtZXJhQ29tcG9uZW50U0lEQXQoMCk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgY2FtZXJhQ29tcG9uZW50U2lkID0gd2VieHJTeXN0ZW0uX2dldENhbWVyYUNvbXBvbmVudFNJREF0KGRpc3BsYXlJZHgpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICB0aGlzLl9fY3VycmVudENvbXBvbmVudFNJRHMhLl92W1dlbGxLbm93bkNvbXBvbmVudFRJRHMuQ2FtZXJhQ29tcG9uZW50VElEXSA9IGNhbWVyYUNvbXBvbmVudFNpZDtcbiAgICB9IGVsc2Uge1xuICAgICAgLy8gTm9uLVZSIFJlbmRlcmluZ1xuICAgICAgbGV0IGNhbWVyYUNvbXBvbmVudCA9IHJlbmRlclBhc3MuY2FtZXJhQ29tcG9uZW50O1xuICAgICAgaWYgKGNhbWVyYUNvbXBvbmVudCA9PSBudWxsKSB7XG4gICAgICAgIC8vIGlmIHRoZSByZW5kZXJQYXNzIGhhcyBubyBjYW1lcmFDb21wb25lbnQsIHRyeSB0byBnZXQgdGhlIGN1cnJlbnQgY2FtZXJhQ29tcG9uZW50XG4gICAgICAgIGNhbWVyYUNvbXBvbmVudCA9IHRoaXMuX19lbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnQoXG4gICAgICAgICAgQ2FtZXJhQ29tcG9uZW50LFxuICAgICAgICAgIENhbWVyYUNvbXBvbmVudC5nZXRDdXJyZW50KHRoaXMuX19lbmdpbmUpXG4gICAgICAgICkgYXMgQ2FtZXJhQ29tcG9uZW50O1xuICAgICAgfVxuICAgICAgaWYgKGNhbWVyYUNvbXBvbmVudCkge1xuICAgICAgICB0aGlzLl9fY3VycmVudENvbXBvbmVudFNJRHMhLl92W1dlbGxLbm93bkNvbXBvbmVudFRJRHMuQ2FtZXJhQ29tcG9uZW50VElEXSA9IGNhbWVyYUNvbXBvbmVudC5jb21wb25lbnRTSUQ7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICB0aGlzLl9fY3VycmVudENvbXBvbmVudFNJRHMhLl92W1dlbGxLbm93bkNvbXBvbmVudFRJRHMuQ2FtZXJhQ29tcG9uZW50VElEXSA9IC0xO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBjdXJyZW50IGNvbXBvbmVudCBTSURzIGZvciBlYWNoIHByaW1pdGl2ZSBiZWluZyByZW5kZXJlZC5cbiAgICogVGhpcyBtZXRob2QgdXBkYXRlcyB0aGUgZ2xvYmFsIGNvbXBvbmVudCBTSUQgYXJyYXkgd2l0aCBtYXRlcmlhbC1zcGVjaWZpYyBpbmZvcm1hdGlvbi5cbiAgICpcbiAgICogQHBhcmFtIGdsIC0gVGhlIFdlYkdMIHJlbmRlcmluZyBjb250ZXh0XG4gICAqIEBwYXJhbSBtYXRlcmlhbCAtIFRoZSBtYXRlcmlhbCBiZWluZyB1c2VkIGZvciByZW5kZXJpbmdcbiAgICogQHBhcmFtIHNoYWRlclByb2dyYW0gLSBUaGUgYWN0aXZlIHNoYWRlciBwcm9ncmFtXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIGVuc3VyZXMgdGhlIHNoYWRlciBoYXMgYWNjZXNzIHRvIHRoZSBjb3JyZWN0IG1hdGVyaWFsIFNJRFxuICAgKiBhbmQgaW5pdGlhbGl6ZXMgdGhlIGNvbXBvbmVudCBTSUQgYXJyYXkgaWYgaXQgaGFzbid0IGJlZW4gc2V0IHVwIHlldC5cbiAgICogVGhlIG1hdGVyaWFsIFNJRCBpcyBzdG9yZWQgYXQgaW5kZXggMCBvZiB0aGUgY29tcG9uZW50IFNJRCBhcnJheS5cbiAgICovXG4gIHNldEN1cnJlbnRDb21wb25lbnRTSURzRm9yRWFjaFByaW1pdGl2ZShcbiAgICBfZ2w6IFdlYkdMUmVuZGVyaW5nQ29udGV4dCxcbiAgICBtYXRlcmlhbDogTWF0ZXJpYWwsXG4gICAgX3NoYWRlclByb2dyYW06IFdlYkdMUHJvZ3JhbVxuICApIHtcbiAgICBpZiAodGhpcy5fX2N1cnJlbnRDb21wb25lbnRTSURzID09IG51bGwpIHtcbiAgICAgIHRoaXMuX19jdXJyZW50Q29tcG9uZW50U0lEcyA9IHRoaXMuX19lbmdpbmUuZ2xvYmFsRGF0YVJlcG9zaXRvcnkuZ2V0VmFsdWUoJ2N1cnJlbnRDb21wb25lbnRTSURzJywgMCk7XG4gICAgfVxuXG4gICAgdGhpcy5fX2N1cnJlbnRDb21wb25lbnRTSURzIS5fdlswXSA9IG1hdGVyaWFsLm1hdGVyaWFsU0lEO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwbG9hZHMgdGhlIGxpZ2h0IGNsdXN0ZXIgdmlldyBvZiB0aGUgY2FtZXJhIG9mIHRoZSBkcmF3IChgdV9saWdodENsdXN0ZXJWaWV3YCkgd2hlbiB0aGUgcHJvZ3JhbSB1c2VzIGl0IGFuZFxuICAgKiB0aGUgY2FtZXJhIG9yIHRoZSBsaWdodCBjbHVzdGVyIGRhdGEgY2hhbmdlZCBzaW5jZSB0aGUgbGFzdCB1cGxvYWQgdG8gdGhlIHByb2dyYW0uXG4gICAqXG4gICAqIFRoZSA3IHZlYzQgYXJlIFtoZWFkZXIgKDYgdmVjNCldWyh2aWV3IHZlYzQgaW5kZXgsIDAsIDAsIDApXSwgb3IgYSB2aWV3IGluZGV4IG9mIC0xIHdoZW4gdGhlIGNhbWVyYSBoYXMgbm9cbiAgICogY2x1c3RlcnMuIFVuaWZvcm0gdmFsdWVzIHBlcnNpc3QgaW4gdGhlIHByb2dyYW0gb2JqZWN0LCBzbyBjb25zZWN1dGl2ZSBkcmF3cyBvZiB0aGUgc2FtZSBjYW1lcmEgc2tpcCB0aGVcbiAgICogdXBsb2FkOyB0aGUgY2hlY2sga2VlcHMgdGhlIHBlci1kcmF3IGNvc3QgdG8gYSBjb21wYXJpc29uIGluIHRoZSBjb21tb24gY2FzZS5cbiAgICovXG4gIHVwbG9hZExpZ2h0Q2x1c3RlclZpZXcoZ2w6IFdlYkdMUmVuZGVyaW5nQ29udGV4dCB8IFdlYkdMMlJlbmRlcmluZ0NvbnRleHQsIHNoYWRlclByb2dyYW06IFdlYkdMUHJvZ3JhbSkge1xuICAgIGNvbnN0IHByb2dyYW0gPSBzaGFkZXJQcm9ncmFtIGFzIGFueTtcbiAgICBjb25zdCBsb2NhdGlvbiA9IHByb2dyYW0ubGlnaHRDbHVzdGVyVmlldyBhcyBXZWJHTFVuaWZvcm1Mb2NhdGlvbiB8IG51bGwgfCB1bmRlZmluZWQ7XG4gICAgaWYgKGxvY2F0aW9uID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgY2FtZXJhU2lkID0gdGhpcy5fX2N1cnJlbnRDb21wb25lbnRTSURzIS5fdltXZWxsS25vd25Db21wb25lbnRUSURzLkNhbWVyYUNvbXBvbmVudFRJRF07XG4gICAgY29uc3QgbGlnaHRDbHVzdGVyU3lzdGVtID0gdGhpcy5fX2VuZ2luZS5saWdodENsdXN0ZXJTeXN0ZW07XG4gICAgY29uc3QgdmVyc2lvbiA9IGxpZ2h0Q2x1c3RlclN5c3RlbS5kYXRhVmVyc2lvbjtcbiAgICBpZiAocHJvZ3JhbS5fbGlnaHRDbHVzdGVyVmlld0NhbWVyYVNpZCA9PT0gY2FtZXJhU2lkICYmIHByb2dyYW0uX2xpZ2h0Q2x1c3RlclZpZXdWZXJzaW9uID09PSB2ZXJzaW9uKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGdsLnVuaWZvcm00ZnYobG9jYXRpb24sIGxpZ2h0Q2x1c3RlclN5c3RlbS5fZ2V0Vmlld1VuaWZvcm1EYXRhKGNhbWVyYVNpZCkpO1xuICAgIHByb2dyYW0uX2xpZ2h0Q2x1c3RlclZpZXdDYW1lcmFTaWQgPSBjYW1lcmFTaWQ7XG4gICAgcHJvZ3JhbS5fbGlnaHRDbHVzdGVyVmlld1ZlcnNpb24gPSB2ZXJzaW9uO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwbG9hZHMgdGhlIGN1cnJlbnRDb21wb25lbnRTSURzIHVuaWZvcm0gdW5sZXNzIHRoZSBzYW1lIHZhbHVlcyB3ZXJlIGFscmVhZHkgdXBsb2FkZWQgdG8gdGhlXG4gICAqIHNhbWUgcHJvZ3JhbSBieSB0aGUgcHJldmlvdXMgdXBsb2FkLiBVbmlmb3JtIHZhbHVlcyBwZXJzaXN0IGluIHRoZSBwcm9ncmFtIG9iamVjdCwgc29cbiAgICogY29uc2VjdXRpdmUgZHJhd3Mgb2YgdGhlIHNhbWUgbWF0ZXJpYWwgKGUuZy4gYSBzaGFkb3cgcGFzcykgZG8gbm90IG5lZWQgdG8gdXBsb2FkIGFnYWluLlxuICAgKi9cbiAgdXBsb2FkQ3VycmVudENvbXBvbmVudFNJRHMoZ2w6IFdlYkdMUmVuZGVyaW5nQ29udGV4dCB8IFdlYkdMMlJlbmRlcmluZ0NvbnRleHQsIHNoYWRlclByb2dyYW06IFdlYkdMUHJvZ3JhbSkge1xuICAgIGNvbnN0IHZhbHVlcyA9IHRoaXMuX19jdXJyZW50Q29tcG9uZW50U0lEcyEuX3YgYXMgRmxvYXQzMkFycmF5O1xuICAgIGxldCBsYXN0VmFsdWVzID0gdGhpcy5fX2xhc3RVcGxvYWRlZENvbXBvbmVudFNJRHM7XG4gICAgaWYgKFxuICAgICAgdGhpcy5fX2xhc3RDb21wb25lbnRTSURzUHJvZ3JhbSA9PT0gc2hhZGVyUHJvZ3JhbSAmJlxuICAgICAgbGFzdFZhbHVlcyAhPSBudWxsICYmXG4gICAgICBsYXN0VmFsdWVzLmxlbmd0aCA9PT0gdmFsdWVzLmxlbmd0aFxuICAgICkge1xuICAgICAgbGV0IGlzU2FtZSA9IHRydWU7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IHZhbHVlcy5sZW5ndGg7IGkrKykge1xuICAgICAgICBpZiAobGFzdFZhbHVlc1tpXSAhPT0gdmFsdWVzW2ldKSB7XG4gICAgICAgICAgaXNTYW1lID0gZmFsc2U7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGlmIChpc1NhbWUpIHtcbiAgICAgICAgcmV0dXJuO1xuICAgICAgfVxuICAgIH1cbiAgICBnbC51bmlmb3JtMWZ2KChzaGFkZXJQcm9ncmFtIGFzIGFueSkuY3VycmVudENvbXBvbmVudFNJRHMsIHZhbHVlcyk7XG4gICAgaWYgKGxhc3RWYWx1ZXMgPT0gbnVsbCB8fCBsYXN0VmFsdWVzLmxlbmd0aCAhPT0gdmFsdWVzLmxlbmd0aCkge1xuICAgICAgbGFzdFZhbHVlcyA9IG5ldyBGbG9hdDMyQXJyYXkodmFsdWVzLmxlbmd0aCk7XG4gICAgICB0aGlzLl9fbGFzdFVwbG9hZGVkQ29tcG9uZW50U0lEcyA9IGxhc3RWYWx1ZXM7XG4gICAgfVxuICAgIGxhc3RWYWx1ZXMuc2V0KHZhbHVlcyk7XG4gICAgdGhpcy5fX2xhc3RDb21wb25lbnRTSURzUHJvZ3JhbSA9IHNoYWRlclByb2dyYW07XG4gIH1cblxuICAvKipcbiAgICogQmluZHMgdGhlIGRhdGEgdGV4dHVyZSB0byB0aGUgV2ViR0wgY29udGV4dCBmb3Igc2hhZGVyIGFjY2Vzcy5cbiAgICogVGhpcyBtZXRob2Qgc2V0cyB1cCB0aGUgdGV4dHVyZSBiaW5kaW5nIGFuZCBzYW1wbGVyIGNvbmZpZ3VyYXRpb25cbiAgICogdGhhdCBhbGxvd3Mgc2hhZGVycyB0byBhY2Nlc3MgdGhlIGRhdGEgdGV4dHVyZS5cbiAgICpcbiAgICogQHBhcmFtIGdsIC0gVGhlIFdlYkdMIHJlbmRlcmluZyBjb250ZXh0XG4gICAqIEBwYXJhbSBzaGFkZXJQcm9ncmFtIC0gVGhlIHNoYWRlciBwcm9ncmFtIHRoYXQgd2lsbCBhY2Nlc3MgdGhlIGRhdGEgdGV4dHVyZVxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGlzIG1ldGhvZCBwZXJmb3JtcyB0aGUgZm9sbG93aW5nIG9wZXJhdGlvbnM6XG4gICAqIC0gU2V0cyB0aGUgZGF0YSB0ZXh0dXJlIHVuaWZvcm0gdG8gdGV4dHVyZSB1bml0IDBcbiAgICogLSBCaW5kcyB0aGUgZGF0YSB0ZXh0dXJlIHRvIHRleHR1cmUgdW5pdCAwXG4gICAqIC0gQ3JlYXRlcyBhbmQgYmluZHMgYSByZXBlYXQvbmVhcmVzdCBzYW1wbGVyIGZvciBvcHRpbWFsIGRhdGEgdGV4dHVyZSBhY2Nlc3NcbiAgICpcbiAgICogVGV4dHVyZSB1bml0IDAgaXMgdXNlZCBhcyBhIGRlZGljYXRlZCBzbG90IGZvciBkYXRhIHRleHR1cmUgYWNjZXNzLlxuICAgKiBPdGhlciBtYXRlcmlhbCB0ZXh0dXJlcyBzaG91bGQgc3RhcnQgZnJvbSB0ZXh0dXJlIHVuaXQgMS5cbiAgICovXG4gIGJpbmREYXRhVGV4dHVyZShnbDogV2ViR0xSZW5kZXJpbmdDb250ZXh0IHwgV2ViR0wyUmVuZGVyaW5nQ29udGV4dCwgc2hhZGVyUHJvZ3JhbTogV2ViR0xQcm9ncmFtKSB7XG4gICAgZ2wudW5pZm9ybTFpKChzaGFkZXJQcm9ncmFtIGFzIGFueSkuZGF0YVRleHR1cmUsIDApO1xuICAgIHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuYmluZFRleHR1cmUyRCgwLCB0aGlzLl9fZGF0YVRleHR1cmUudGV4dHVyZVVpZCk7XG4gICAgY29uc3Qgc2FtcGxlclVpZCA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuY3JlYXRlT3JHZXRUZXh0dXJlU2FtcGxlclJlcGVhdE5lYXJlc3QoKTtcbiAgICB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmJpbmRUZXh0dXJlU2FtcGxlcigwLCBzYW1wbGVyVWlkKTtcbiAgICB0aGlzLmJpbmRJbnN0YW5jZVNpZFRleHR1cmVzKGdsLCBzaGFkZXJQcm9ncmFtKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBCaW5kcyB0aGUgZW5naW5lLXdpZGUgaW5zdGFuY2UgU0lEIC8gcmVtYXAgdGV4dHVyZXMgdXNlZCBieSBtdWx0aS1kcmF3IHJlbmRlcmluZy5cbiAgICogVGhlIHRleHR1cmVzIGFyZSBkZWNsYXJlZCBpbiB0aGUgY29tbW9uIHZlcnRleCBzaGFkZXIgaW5jbHVkZSBhbmQgYXJlIG9ubHkgdXNlZFxuICAgKiB3aGVuIFJOX1VTRV9JTlNUQU5DRV9TSURfVEVYVFVSRSBpcyBkZWZpbmVkLlxuICAgKi9cbiAgYmluZEluc3RhbmNlU2lkVGV4dHVyZXMoZ2w6IFdlYkdMUmVuZGVyaW5nQ29udGV4dCB8IFdlYkdMMlJlbmRlcmluZ0NvbnRleHQsIHNoYWRlclByb2dyYW06IFdlYkdMUHJvZ3JhbSk6IHZvaWQge1xuICAgIGNvbnN0IHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjb25zdCBnbHcgPSB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlcjtcbiAgICBpZiAoZ2x3ID09IG51bGwgfHwgZ2x3LndlYmdsMkV4dE1EID09IG51bGwgfHwgIXRoaXMuX19lbmdpbmUuY29uZmlnLmlzTXVsdGlEcmF3RW5hYmxlZCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCB0YWJsZSA9IHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5Lmluc3RhbmNlU2lkVGFibGU7XG4gICAgaWYgKCF0YWJsZS5pc1N1cHBvcnRlZCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IHByb2dyYW0gPSBzaGFkZXJQcm9ncmFtIGFzIGFueTtcbiAgICBpZiAocHJvZ3JhbS5fX2luc3RhbmNlU2lkVGV4dHVyZUxvY2F0aW9uID09PSB1bmRlZmluZWQpIHtcbiAgICAgIHByb2dyYW0uX19pbnN0YW5jZVNpZERhdGFUZXh0dXJlSW5kZXhMb2NhdGlvbiA9IGdsLmdldFVuaWZvcm1Mb2NhdGlvbihcbiAgICAgICAgc2hhZGVyUHJvZ3JhbSxcbiAgICAgICAgJ3VfaW5zdGFuY2VTaWREYXRhVGV4dHVyZUluZGV4J1xuICAgICAgKTtcbiAgICAgIHByb2dyYW0uX19pbnN0YW5jZVJlbWFwRGF0YVRleHR1cmVJbmRleExvY2F0aW9uID0gZ2wuZ2V0VW5pZm9ybUxvY2F0aW9uKFxuICAgICAgICBzaGFkZXJQcm9ncmFtLFxuICAgICAgICAndV9pbnN0YW5jZVJlbWFwRGF0YVRleHR1cmVJbmRleCdcbiAgICAgICk7XG4gICAgICBwcm9ncmFtLl9faW5zdGFuY2VSZW1hcElkZW50aXR5TG9jYXRpb24gPSBnbC5nZXRVbmlmb3JtTG9jYXRpb24oc2hhZGVyUHJvZ3JhbSwgJ3VfaW5zdGFuY2VSZW1hcElkZW50aXR5Jyk7XG4gICAgICAvLyBLZWVwIHRoZSBvbGQgcHJvcGVydHkgbmFtZSBkZWZpbmVkIHNvIHRoZSBvbmUtdGltZSBsb2NhdGlvbiBsb29rdXAgaXMgbm90IHJlcGVhdGVkLlxuICAgICAgcHJvZ3JhbS5fX2luc3RhbmNlU2lkVGV4dHVyZUxvY2F0aW9uID0gbnVsbDtcbiAgICB9XG4gICAgaWYgKHByb2dyYW0uX19pbnN0YW5jZVNpZERhdGFUZXh0dXJlSW5kZXhMb2NhdGlvbiAhPSBudWxsKSB7XG4gICAgICBnbC51bmlmb3JtMWkocHJvZ3JhbS5fX2luc3RhbmNlU2lkRGF0YVRleHR1cmVJbmRleExvY2F0aW9uLCB0aGlzLl9fZGF0YVRleHR1cmUuaW5zdGFuY2VTaWRCYXNlVmVjNCk7XG4gICAgICBwcm9ncmFtLl9faW5zdGFuY2VTaWREYXRhVGV4dHVyZUluZGV4VmFsdWUgPSB0aGlzLl9fZGF0YVRleHR1cmUuaW5zdGFuY2VTaWRCYXNlVmVjNDtcbiAgICB9XG4gICAgaWYgKHByb2dyYW0uX19pbnN0YW5jZVJlbWFwRGF0YVRleHR1cmVJbmRleExvY2F0aW9uICE9IG51bGwpIHtcbiAgICAgIGdsLnVuaWZvcm0xaShwcm9ncmFtLl9faW5zdGFuY2VSZW1hcERhdGFUZXh0dXJlSW5kZXhMb2NhdGlvbiwgdGhpcy5fX2RhdGFUZXh0dXJlLmluc3RhbmNlUmVtYXBCYXNlVmVjNCk7XG4gICAgICBwcm9ncmFtLl9faW5zdGFuY2VSZW1hcERhdGFUZXh0dXJlSW5kZXhWYWx1ZSA9IHRoaXMuX19kYXRhVGV4dHVyZS5pbnN0YW5jZVJlbWFwQmFzZVZlYzQ7XG4gICAgfVxuICAgIGlmIChwcm9ncmFtLl9faW5zdGFuY2VSZW1hcElkZW50aXR5TG9jYXRpb24gIT0gbnVsbCkge1xuICAgICAgZ2wudW5pZm9ybTFpKHByb2dyYW0uX19pbnN0YW5jZVJlbWFwSWRlbnRpdHlMb2NhdGlvbiwgdGhpcy5fX2luc3RhbmNlUmVtYXBJZGVudGl0eSk7XG4gICAgICBwcm9ncmFtLl9faW5zdGFuY2VSZW1hcElkZW50aXR5VmFsdWUgPSB0aGlzLl9faW5zdGFuY2VSZW1hcElkZW50aXR5O1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGFuZCB1cGRhdGVzIHRoZSBVbmlmb3JtIEJ1ZmZlciBPYmplY3QgKFVCTykgd2l0aCBjdXJyZW50IHNoYWRlciBkYXRhLlxuICAgKiBUaGlzIG1ldGhvZCBpcyBvbmx5IGFjdGl2ZSB3aGVuIFVCTyB1c2FnZSBpcyBlbmFibGVkIGFuZCBXZWJHTCAyLjAgaXMgYXZhaWxhYmxlLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBUaGUgVUJPIHN0b3JlcyB0aGUgc2FtZSBkYXRhIGFzIHRoZSBkYXRhIHRleHR1cmUgYnV0IGluIGEgZGlmZmVyZW50IGZvcm1hdFxuICAgKiBvcHRpbWl6ZWQgZm9yIHVuaWZvcm0gYnVmZmVyIGFjY2Vzcy4gVGhpcyBtZXRob2QgaGFuZGxlczpcbiAgICogLSBJbml0aWFsIFVCTyBjcmVhdGlvbiB3aXRoIHByb3BlciBzaXplIGFsbG9jYXRpb25cbiAgICogLSBVcGRhdGluZyBleGlzdGluZyBVQk8gd2l0aCBuZXcgZGF0YSBmcm9tIEdQVSBpbnN0YW5jZSBidWZmZXJcbiAgICogLSBSZXNwZWN0aW5nIGFsaWdubWVudCByZXF1aXJlbWVudHMgZm9yIHVuaWZvcm0gYnVmZmVyIGxheW91dHNcbiAgICovXG4gIGNyZWF0ZUFuZFVwZGF0ZVVCTygpIHtcbiAgICBpZiAodGhpcy5fX2lzVWJvVXNlKCkpIHtcbiAgICAgIGNvbnN0IGdsdyA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuY3VycmVudFdlYkdMQ29udGV4dFdyYXBwZXI7XG4gICAgICBjb25zdCBhbGlnbmVkTWF4VW5pZm9ybUJsb2NrU2l6ZSA9IGdsdyEuZ2V0QWxpZ25lZE1heFVuaWZvcm1CbG9ja1NpemUoKTtcbiAgICAgIGNvbnN0IG1heENvbnZlbnRpb25CbG9ja3MgPSBnbHchLmdldE1heENvbnZlbnRpb25Vbmlmb3JtQmxvY2tzKCk7XG4gICAgICBjb25zdCBtZW1vcnlNYW5hZ2VyID0gdGhpcy5fX2VuZ2luZS5tZW1vcnlNYW5hZ2VyO1xuICAgICAgY29uc3QgYnVmZmVyOiBCdWZmZXIgfCB1bmRlZmluZWQgPSBtZW1vcnlNYW5hZ2VyLmdldEJ1ZmZlcihCdWZmZXJVc2UuR1BVSW5zdGFuY2VEYXRhKTtcbiAgICAgIGlmICh0aGlzLl9fZGF0YVVCT1VpZCA9PT0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQpIHtcbiAgICAgICAgdGhpcy5fX2RhdGFVQk9VaWQgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LnNldHVwVW5pZm9ybUJ1ZmZlckRhdGFBcmVhKFxuICAgICAgICAgIG5ldyBGbG9hdDMyQXJyYXkoYnVmZmVyIS5nZXRBcnJheUJ1ZmZlcigpKVxuICAgICAgICApO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgY29uc3QgYXJyYXkgPSBuZXcgRmxvYXQzMkFycmF5KGJ1ZmZlciEuZ2V0QXJyYXlCdWZmZXIoKSk7XG4gICAgICAgIHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkudXBkYXRlVW5pZm9ybUJ1ZmZlcihcbiAgICAgICAgICB0aGlzLl9fZGF0YVVCT1VpZCxcbiAgICAgICAgICBhcnJheSxcbiAgICAgICAgICAwLFxuICAgICAgICAgIChhbGlnbmVkTWF4VW5pZm9ybUJsb2NrU2l6ZSAqIG1heENvbnZlbnRpb25CbG9ja3MpIC8gNCAvLyAoNCBieXRlcyB1bml0KVxuICAgICAgICApO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBEZXRlcm1pbmVzIHdoZXRoZXIgVW5pZm9ybSBCdWZmZXIgT2JqZWN0cyAoVUJPKSBzaG91bGQgYmUgdXNlZCBmb3IgZGF0YSBzdG9yYWdlLlxuICAgKiBVQk9zIGFyZSBvbmx5IHVzZWQgd2hlbiBib3RoIFdlYkdMIDIuMCBpcyBhdmFpbGFibGUgYW5kIFVCTyB1c2FnZSBpcyBlbmFibGVkIGluIGNvbmZpZ3VyYXRpb24uXG4gICAqXG4gICAqIEByZXR1cm5zIHRydWUgaWYgVUJPcyBzaG91bGQgYmUgdXNlZCwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFVCT3MgcHJvdmlkZSBtb3JlIGVmZmljaWVudCB1bmlmb3JtIGRhdGEgdHJhbnNmZXIgZm9yIFdlYkdMIDIuMCBjb250ZXh0c1xuICAgKiBhbmQgY2FuIHN0b3JlIGxhcmdlciBhbW91bnRzIG9mIHVuaWZvcm0gZGF0YSBjb21wYXJlZCB0byBpbmRpdmlkdWFsIHVuaWZvcm1zLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2lzVWJvVXNlKCkge1xuICAgIHJldHVybiAoXG4gICAgICB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyIS5pc1dlYkdMMiAmJiB0aGlzLl9fZW5naW5lLmNvbmZpZy5pc1Vib0VuYWJsZWRcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIEtlZXBzIHRoZSBkYXRhLXRleHR1cmUgYmFzZSBpbmRpY2VzIG9mIHRoZSBpbnN0YW5jZSB0YWJsZXMgaW4gc3luYyB3aXRoIHRoZVxuICAgKiBjdXJyZW50IHRleHR1cmUgbGF5b3V0LiBUaGUgaW5kaWNlcyBjaGFuZ2Ugd2hlbiB0aGUgZGF0YSB0ZXh0dXJlIGlzIHJlY3JlYXRlZFxuICAgKiAoZS5nLiB0aGUgaW5zdGFuY2Ugc2xvdCBjYXBhY2l0eSBncmV3KSB3aGlsZSB0aGUgc2FtZSBwcm9ncmFtIHN0YXlzIGJvdW5kLlxuICAgKi9cbiAgc2V0SW5zdGFuY2VTaWREYXRhVGV4dHVyZUluZGljZXMoZ2w6IFdlYkdMMlJlbmRlcmluZ0NvbnRleHQsIHNoYWRlclByb2dyYW06IFdlYkdMUHJvZ3JhbSk6IHZvaWQge1xuICAgIGNvbnN0IHByb2dyYW0gPSBzaGFkZXJQcm9ncmFtIGFzIGFueTtcbiAgICBpZiAocHJvZ3JhbS5fX2luc3RhbmNlU2lkRGF0YVRleHR1cmVJbmRleExvY2F0aW9uID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3Qgc2lkQmFzZSA9IHRoaXMuX19kYXRhVGV4dHVyZS5pbnN0YW5jZVNpZEJhc2VWZWM0O1xuICAgIGlmIChwcm9ncmFtLl9faW5zdGFuY2VTaWREYXRhVGV4dHVyZUluZGV4VmFsdWUgIT09IHNpZEJhc2UpIHtcbiAgICAgIGdsLnVuaWZvcm0xaShwcm9ncmFtLl9faW5zdGFuY2VTaWREYXRhVGV4dHVyZUluZGV4TG9jYXRpb24sIHNpZEJhc2UpO1xuICAgICAgcHJvZ3JhbS5fX2luc3RhbmNlU2lkRGF0YVRleHR1cmVJbmRleFZhbHVlID0gc2lkQmFzZTtcbiAgICB9XG4gICAgY29uc3QgcmVtYXBCYXNlID0gdGhpcy5fX2RhdGFUZXh0dXJlLmluc3RhbmNlUmVtYXBCYXNlVmVjNDtcbiAgICBpZiAocHJvZ3JhbS5fX2luc3RhbmNlUmVtYXBEYXRhVGV4dHVyZUluZGV4VmFsdWUgIT09IHJlbWFwQmFzZSkge1xuICAgICAgZ2wudW5pZm9ybTFpKHByb2dyYW0uX19pbnN0YW5jZVJlbWFwRGF0YVRleHR1cmVJbmRleExvY2F0aW9uLCByZW1hcEJhc2UpO1xuICAgICAgcHJvZ3JhbS5fX2luc3RhbmNlUmVtYXBEYXRhVGV4dHVyZUluZGV4VmFsdWUgPSByZW1hcEJhc2U7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEtlZXBzIHRoZSByZW1hcC1pZGVudGl0eSB1bmlmb3JtIGluIHN5bmMgd2l0aCB0aGUgY3VycmVudCByZW5kZXIgcGFzcy4gVGhlIGN1bGxpbmdcbiAgICogc3RhdGUgY2FuIGNoYW5nZSBiZXR3ZWVuIHBhc3NlcyB3aGlsZSB0aGUgc2FtZSBzaGFkZXIgcHJvZ3JhbSBzdGF5cyBib3VuZCwgc28gdGhpc1xuICAgKiBpcyBjaGVja2VkIGJlZm9yZSBldmVyeSBkcmF3IChhIGNoZWFwIHByb3BlcnR5IGNvbXBhcmlzb24gd2hlbiB1bmNoYW5nZWQpLlxuICAgKi9cbiAgc2V0SW5zdGFuY2VSZW1hcElkZW50aXR5KGdsOiBXZWJHTDJSZW5kZXJpbmdDb250ZXh0LCBzaGFkZXJQcm9ncmFtOiBXZWJHTFByb2dyYW0pOiB2b2lkIHtcbiAgICBjb25zdCBwcm9ncmFtID0gc2hhZGVyUHJvZ3JhbSBhcyBhbnk7XG4gICAgaWYgKHByb2dyYW0uX19pbnN0YW5jZVJlbWFwSWRlbnRpdHlMb2NhdGlvbiA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IGlkZW50aXR5ID0gdGhpcy5fX2luc3RhbmNlUmVtYXBJZGVudGl0eTtcbiAgICBpZiAocHJvZ3JhbS5fX2luc3RhbmNlUmVtYXBJZGVudGl0eVZhbHVlID09PSBpZGVudGl0eSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBnbC51bmlmb3JtMWkocHJvZ3JhbS5fX2luc3RhbmNlUmVtYXBJZGVudGl0eUxvY2F0aW9uLCBpZGVudGl0eSk7XG4gICAgcHJvZ3JhbS5fX2luc3RhbmNlUmVtYXBJZGVudGl0eVZhbHVlID0gaWRlbnRpdHk7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBQSxTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLDZCQUE2QjtBQUN0QyxTQUFTLDhCQUE4QjtBQUN2QyxTQUFTLHFDQUFxQztBQUM5QyxTQUFTLGlCQUFpQjtBQUUxQixTQUFTLGlCQUFpQjtBQUkxQixTQUFTLCtCQUErQjtBQUl4QyxTQUFTLHdCQUF3QjtBQVExQixJQUFNLDRCQUFOLE1BQWdDO0FBQUEsRUFhckMsWUFBWSxRQUFnQix3QkFBb0M7QUFWaEUsU0FBUUEsS0FBb0Msd0JBQXdCO0FBUXBFO0FBQUE7QUFBQTtBQUFBO0FBQUEsU0FBUUMsS0FBMEI7QUFHaEMsU0FBS0MsSUFBVztBQUNoQixTQUFLQyxLQUFnQixJQUFJLGlCQUFpQixRQUFRLHNCQUFzQjtBQUN4RSxTQUFLQyxLQUF5QixLQUFLRixFQUFTLHFCQUFxQixTQUFTLHdCQUF3QixDQUFDO0FBQUEsRUFDckc7QUFBQTtBQUFBLEVBR0EsVUFBZ0I7QUFDZCxVQUFNLDBCQUEwQixLQUFLQSxFQUFTO0FBQzlDLFNBQUtDLEdBQWMsUUFBUTtBQUMzQixRQUFJLEtBQUtILE9BQWlCLHdCQUF3Qix5QkFBeUI7QUFDekUsOEJBQXdCLG9CQUFvQixLQUFLQSxFQUFZO0FBQzdELFdBQUtBLEtBQWUsd0JBQXdCO0FBQUEsSUFDOUM7QUFBQSxFQUNGO0FBQUE7QUFBQSxFQUdBLG9CQUEwQjtBQUN4QixTQUFLRyxHQUFjLE9BQU87QUFBQSxFQUM1QjtBQUFBO0FBQUEsRUFHQSwwQkFBZ0M7QUFDOUIsU0FBS0EsR0FBYyx3QkFBd0I7QUFBQSxFQUM3QztBQUFBO0FBQUEsRUFHQSx3Q0FBOEM7QUFDNUMsU0FBS0EsR0FBYyxzQ0FBc0M7QUFBQSxFQUMzRDtBQUFBO0FBQUEsRUFHQSx1QkFBZ0M7QUFDOUIsV0FBTyxLQUFLQSxHQUFjLGVBQWUsd0JBQXdCO0FBQUEsRUFDbkU7QUFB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LGVBQWUsQ0FBQztBQUN2RCxhQUFLQSxFQUFTLHdCQUF3QjtBQUFBLFVBQ3BDLEtBQUtGO0FBQUEsVUFDTDtBQUFBLFVBQ0E7QUFBQSxVQUNDLDZCQUE2QixzQkFBdUI7QUFBQTtBQUFBLFFBQ3ZEO0FBQUEsTUFDRjtBQUFBLElBQ0Y7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVlRYyxLQUFhO0FBQ25CLFdBQ0UsS0FBS1osRUFBUyx3QkFBd0IsMkJBQTRCLFlBQVksS0FBS0EsRUFBUyxPQUFPO0FBQUEsRUFFdkc7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPQSxpQ0FBaUMsSUFBNEIsZUFBbUM7QUFDOUYsVUFBTSxVQUFVO0FBQ2hCLFFBQUksUUFBUU0sTUFBeUMsTUFBTTtBQUN6RDtBQUFBLElBQ0Y7QUFDQSxVQUFNLFVBQVUsS0FBS0wsR0FBYztBQUNuQyxRQUFJLFFBQVFRLE9BQXVDLFNBQVM7QUFDMUQsU0FBRyxVQUFVLFFBQVFILElBQXVDLE9BQU87QUFDbkUsY0FBUUcsS0FBcUM7QUFBQSxJQUMvQztBQUNBLFVBQU0sWUFBWSxLQUFLUixHQUFjO0FBQ3JDLFFBQUksUUFBUVMsT0FBeUMsV0FBVztBQUM5RCxTQUFHLFVBQVUsUUFBUUgsSUFBeUMsU0FBUztBQUN2RSxjQUFRRyxLQUF1QztBQUFBLElBQ2pEO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9BLHlCQUF5QixJQUE0QixlQUFtQztBQUN0RixVQUFNLFVBQVU7QUFDaEIsUUFBSSxRQUFRRixNQUFtQyxNQUFNO0FBQ25EO0FBQUEsSUFDRjtBQUNBLFVBQU0sV0FBVyxLQUFLVDtBQUN0QixRQUFJLFFBQVFZLE9BQWlDLFVBQVU7QUFDckQ7QUFBQSxJQUNGO0FBQ0EsT0FBRyxVQUFVLFFBQVFILElBQWlDLFFBQVE7QUFDOUQsWUFBUUcsS0FBK0I7QUFBQSxFQUN6QztBQUNGOyIsCiAgIm5hbWVzIjogWyJfX2RhdGFVQk9VaWQiLCAiX19pbnN0YW5jZVJlbWFwSWRlbnRpdHkiLCAiX19lbmdpbmUiLCAiX19kYXRhVGV4dHVyZSIsICJfX2N1cnJlbnRDb21wb25lbnRTSURzIiwgIl9fbGFzdFVwbG9hZGVkQ29tcG9uZW50U0lEcyIsICJfX2xhc3RDb21wb25lbnRTSURzUHJvZ3JhbSIsICJfX2luc3RhbmNlU2lkVGV4dHVyZUxvY2F0aW9uIiwgIl9faW5zdGFuY2VTaWREYXRhVGV4dHVyZUluZGV4TG9jYXRpb24iLCAiX19pbnN0YW5jZVJlbWFwRGF0YVRleHR1cmVJbmRleExvY2F0aW9uIiwgIl9faW5zdGFuY2VSZW1hcElkZW50aXR5TG9jYXRpb24iLCAiX19pbnN0YW5jZVNpZERhdGFUZXh0dXJlSW5kZXhWYWx1ZSIsICJfX2luc3RhbmNlUmVtYXBEYXRhVGV4dHVyZUluZGV4VmFsdWUiLCAiX19pbnN0YW5jZVJlbWFwSWRlbnRpdHlWYWx1ZSIsICJfX2lzVWJvVXNlIl0KfQo=
