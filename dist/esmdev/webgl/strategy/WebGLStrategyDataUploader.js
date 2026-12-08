// src/webgl/strategy/WebGLStrategyDataUploader.ts
import { CameraComponent } from "../../foundation/components/Camera/CameraComponent.js";
import { MeshRendererComponent } from "../../foundation/components/MeshRenderer/MeshRendererComponent.js";
import { WellKnownComponentTIDs } from "../../foundation/components/WellKnownComponentTIDs.js";
import { BufferUse } from "../../foundation/definitions/BufferUse.js";
import { Primitive } from "../../foundation/geometry/Primitive.js";
import { CGAPIResourceRepository } from "../../foundation/renderer/CGAPIResourceRepository.js";
import { WebGLDataTexture } from "../textures/WebGLDataTexture.js";
var WebGLStrategyDataUploader = class {
  constructor(engine, onDataTextureRecreated) {
    this.AF = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    /**
     * 1 when every mesh drawn in the current pass shows all of its instances, which lets the
     * vertex shader skip the remap texture fetch and read the SID texel directly.
     */
    this.BF = 1;
    this.c = engine;
    this.yF = new WebGLDataTexture(engine, onDataTextureRecreated);
    this.zF = this.c.globalDataRepository.getValue("currentComponentSIDs", 0);
  }
  /** Drops the data texture and the uniform buffer of the uploader. */
  destroy() {
    const webglResourceRepository = this.c.webglResourceRepository;
    this.yF.destroy();
    if (this.AF !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      webglResourceRepository.deleteUniformBuffer(this.AF);
      this.AF = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
  }
  /** Deletes the data texture; a new one is created on the next frame. */
  deleteDataTexture() {
    this.yF.delete();
  }
  /** Recreates the data texture after a mesh setup added morph target data. */
  recreateIfMorphDataGrew() {
    this.yF.recreateIfMorphDataGrew();
  }
  /** Recreates the data texture when the instance SID / remap rows no longer fit. */
  recreateIfInstanceSidCapacityExceeded() {
    this.yF.recreateIfInstanceSidCapacityExceeded();
  }
  /** Whether the data texture has to be recreated (none has been created yet). */
  isDataTextureInvalid() {
    return this.yF.textureUid === CGAPIResourceRepository.InvalidCGAPIResourceUid;
  }
  /** Uploads the GPU instance data (and the dirty light cluster ranges) into the data texture. */
  updateDataTexture() {
    this.yF.update();
  }
  /** Re-binds the current component SIDs of the engine after GlobalDataRepository re-initialized them. */
  resetCurrentComponentSIDs() {
    this.zF = this.c.globalDataRepository.getValue("currentComponentSIDs", 0);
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
    this.BF = anyCulled ? 0 : 1;
    if (!anyCulled) {
      this.yF.uploadInstanceSidTables(table, this.BF);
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
    this.yF.uploadInstanceSidTables(table, this.BF);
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
      this.zF._v[WellKnownComponentTIDs.CameraComponentTID] = cameraComponentSid;
    } else {
      let cameraComponent = renderPass.cameraComponent;
      if (cameraComponent == null) {
        cameraComponent = this.c.componentRepository.getComponent(
          CameraComponent,
          CameraComponent.getCurrent(this.c)
        );
      }
      if (cameraComponent) {
        this.zF._v[WellKnownComponentTIDs.CameraComponentTID] = cameraComponent.componentSID;
      } else {
        this.zF._v[WellKnownComponentTIDs.CameraComponentTID] = -1;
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
    if (this.zF == null) {
      this.zF = this.c.globalDataRepository.getValue("currentComponentSIDs", 0);
    }
    this.zF._v[0] = material.materialSID;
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
    const cameraSid = this.zF._v[WellKnownComponentTIDs.CameraComponentTID];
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
    const values = this.zF._v;
    let lastValues = this.GF;
    if (this.FF === shaderProgram && lastValues != null && lastValues.length === values.length) {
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
      this.GF = lastValues;
    }
    lastValues.set(values);
    this.FF = shaderProgram;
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
    this.c.webglResourceRepository.bindTexture2D(0, this.yF.textureUid);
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
    if (program.KF === void 0) {
      program.CF = gl.getUniformLocation(
        shaderProgram,
        "u_instanceSidDataTextureIndex"
      );
      program.EF = gl.getUniformLocation(
        shaderProgram,
        "u_instanceRemapDataTextureIndex"
      );
      program.DF = gl.getUniformLocation(shaderProgram, "u_instanceRemapIdentity");
      program.KF = null;
    }
    if (program.CF != null) {
      gl.uniform1i(program.CF, this.yF.instanceSidBaseVec4);
      program.HF = this.yF.instanceSidBaseVec4;
    }
    if (program.EF != null) {
      gl.uniform1i(program.EF, this.yF.instanceRemapBaseVec4);
      program.IF = this.yF.instanceRemapBaseVec4;
    }
    if (program.DF != null) {
      gl.uniform1i(program.DF, this.BF);
      program.JF = this.BF;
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
    if (this.LF()) {
      const glw = this.c.webglResourceRepository.currentWebGLContextWrapper;
      const alignedMaxUniformBlockSize = glw.getAlignedMaxUniformBlockSize();
      const maxConventionBlocks = glw.getMaxConventionUniformBlocks();
      const memoryManager = this.c.memoryManager;
      const buffer = memoryManager.getBuffer(BufferUse.GPUInstanceData);
      if (this.AF === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        this.AF = this.c.webglResourceRepository.setupUniformBufferDataArea(
          new Float32Array(buffer.getArrayBuffer())
        );
      } else {
        const array = new Float32Array(buffer.getArrayBuffer());
        this.c.webglResourceRepository.updateUniformBuffer(
          this.AF,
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
  LF() {
    return this.c.webglResourceRepository.currentWebGLContextWrapper.isWebGL2 && this.c.config.isUboEnabled;
  }
  /**
   * Keeps the data-texture base indices of the instance tables in sync with the
   * current texture layout. The indices change when the data texture is recreated
   * (e.g. the instance slot capacity grew) while the same program stays bound.
   */
  setInstanceSidDataTextureIndices(gl, shaderProgram) {
    const program = shaderProgram;
    if (program.CF == null) {
      return;
    }
    const sidBase = this.yF.instanceSidBaseVec4;
    if (program.HF !== sidBase) {
      gl.uniform1i(program.CF, sidBase);
      program.HF = sidBase;
    }
    const remapBase = this.yF.instanceRemapBaseVec4;
    if (program.IF !== remapBase) {
      gl.uniform1i(program.EF, remapBase);
      program.IF = remapBase;
    }
  }
  /**
   * Keeps the remap-identity uniform in sync with the current render pass. The culling
   * state can change between passes while the same shader program stays bound, so this
   * is checked before every draw (a cheap property comparison when unchanged).
   */
  setInstanceRemapIdentity(gl, shaderProgram) {
    const program = shaderProgram;
    if (program.DF == null) {
      return;
    }
    const identity = this.BF;
    if (program.JF === identity) {
      return;
    }
    gl.uniform1i(program.DF, identity);
    program.JF = identity;
  }
};
export {
  WebGLStrategyDataUploader
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdsL3N0cmF0ZWd5L1dlYkdMU3RyYXRlZ3lEYXRhVXBsb2FkZXIudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7IENhbWVyYUNvbXBvbmVudCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9DYW1lcmEvQ2FtZXJhQ29tcG9uZW50JztcbmltcG9ydCB7IE1lc2hSZW5kZXJlckNvbXBvbmVudCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29tcG9uZW50cy9NZXNoUmVuZGVyZXIvTWVzaFJlbmRlcmVyQ29tcG9uZW50JztcbmltcG9ydCB7IFdlbGxLbm93bkNvbXBvbmVudFRJRHMgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvbXBvbmVudHMvV2VsbEtub3duQ29tcG9uZW50VElEcyc7XG5pbXBvcnQgeyBCdWZmZXJVc2UgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL0J1ZmZlclVzZSc7XG5pbXBvcnQgdHlwZSB7IE1lc2ggfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2dlb21ldHJ5L01lc2gnO1xuaW1wb3J0IHsgUHJpbWl0aXZlIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9nZW9tZXRyeS9QcmltaXRpdmUnO1xuaW1wb3J0IHR5cGUgeyBNYXRlcmlhbCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWwnO1xuaW1wb3J0IHR5cGUgeyBWZWN0b3JOIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9tYXRoL1ZlY3Rvck4nO1xuaW1wb3J0IHR5cGUgeyBCdWZmZXIgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL21lbW9yeS9CdWZmZXInO1xuaW1wb3J0IHsgQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3JlbmRlcmVyL0NHQVBJUmVzb3VyY2VSZXBvc2l0b3J5JztcbmltcG9ydCB0eXBlIHsgUmVuZGVyUGFzcyB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvUmVuZGVyUGFzcyc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgdHlwZSB7IENHQVBJUmVzb3VyY2VIYW5kbGUsIFByaW1pdGl2ZVVJRCB9IGZyb20gJy4uLy4uL3R5cGVzL0NvbW1vblR5cGVzJztcbmltcG9ydCB7IFdlYkdMRGF0YVRleHR1cmUgfSBmcm9tICcuLi90ZXh0dXJlcy9XZWJHTERhdGFUZXh0dXJlJztcblxuLyoqXG4gKiBVcGxvYWRzIHRoZSBwZXItZnJhbWUgZGF0YSBvZiB0aGUgV2ViR0wgc3RyYXRlZ3kgdG8gdGhlIEdQVTogdGhlIGRhdGEgdGV4dHVyZSwgdGhlIHVuaWZvcm0gYnVmZmVyICh3aGVuIFVCT3NcbiAqIGFyZSBlbmFibGVkKSwgdGhlIGluc3RhbmNlIFNJRCAvIHJlbWFwIHRhYmxlcywgdGhlIGxpZ2h0IGNsdXN0ZXIgdmlldyBhbmQgdGhlIGN1cnJlbnQgY29tcG9uZW50IFNJRHMuXG4gKlxuICogT3duZWQgYnkgYFdlYkdMU3RyYXRlZ3lXZWJHTDJgLCB3aGljaCBjYWxscyBpdCBmcm9tICRsb2FkLCBwcmVyZW5kZXIsIHRoZSBkcmF3IGxvb3AgYW5kIGRlc3Ryb3kuXG4gKi9cbmV4cG9ydCBjbGFzcyBXZWJHTFN0cmF0ZWd5RGF0YVVwbG9hZGVyIHtcbiAgcHJpdmF0ZSBfX2VuZ2luZTogRW5naW5lO1xuICBwcml2YXRlIF9fZGF0YVRleHR1cmU6IFdlYkdMRGF0YVRleHR1cmU7XG4gIHByaXZhdGUgX19kYXRhVUJPVWlkOiBDR0FQSVJlc291cmNlSGFuZGxlID0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gIHByaXZhdGUgX19jdXJyZW50Q29tcG9uZW50U0lEcz86IFZlY3Rvck47XG4gIHByaXZhdGUgX19sYXN0Q29tcG9uZW50U0lEc1Byb2dyYW0/OiBXZWJHTFByb2dyYW07XG4gIHByaXZhdGUgX19sYXN0VXBsb2FkZWRDb21wb25lbnRTSURzPzogRmxvYXQzMkFycmF5O1xuICAvKipcbiAgICogMSB3aGVuIGV2ZXJ5IG1lc2ggZHJhd24gaW4gdGhlIGN1cnJlbnQgcGFzcyBzaG93cyBhbGwgb2YgaXRzIGluc3RhbmNlcywgd2hpY2ggbGV0cyB0aGVcbiAgICogdmVydGV4IHNoYWRlciBza2lwIHRoZSByZW1hcCB0ZXh0dXJlIGZldGNoIGFuZCByZWFkIHRoZSBTSUQgdGV4ZWwgZGlyZWN0bHkuXG4gICAqL1xuICBwcml2YXRlIF9faW5zdGFuY2VSZW1hcElkZW50aXR5ID0gMTtcblxuICBjb25zdHJ1Y3RvcihlbmdpbmU6IEVuZ2luZSwgb25EYXRhVGV4dHVyZVJlY3JlYXRlZDogKCkgPT4gdm9pZCkge1xuICAgIHRoaXMuX19lbmdpbmUgPSBlbmdpbmU7XG4gICAgdGhpcy5fX2RhdGFUZXh0dXJlID0gbmV3IFdlYkdMRGF0YVRleHR1cmUoZW5naW5lLCBvbkRhdGFUZXh0dXJlUmVjcmVhdGVkKTtcbiAgICB0aGlzLl9fY3VycmVudENvbXBvbmVudFNJRHMgPSB0aGlzLl9fZW5naW5lLmdsb2JhbERhdGFSZXBvc2l0b3J5LmdldFZhbHVlKCdjdXJyZW50Q29tcG9uZW50U0lEcycsIDApO1xuICB9XG5cbiAgLyoqIERyb3BzIHRoZSBkYXRhIHRleHR1cmUgYW5kIHRoZSB1bmlmb3JtIGJ1ZmZlciBvZiB0aGUgdXBsb2FkZXIuICovXG4gIGRlc3Ryb3koKTogdm9pZCB7XG4gICAgY29uc3Qgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIHRoaXMuX19kYXRhVGV4dHVyZS5kZXN0cm95KCk7XG4gICAgaWYgKHRoaXMuX19kYXRhVUJPVWlkICE9PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCkge1xuICAgICAgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuZGVsZXRlVW5pZm9ybUJ1ZmZlcih0aGlzLl9fZGF0YVVCT1VpZCk7XG4gICAgICB0aGlzLl9fZGF0YVVCT1VpZCA9IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkO1xuICAgIH1cbiAgfVxuXG4gIC8qKiBEZWxldGVzIHRoZSBkYXRhIHRleHR1cmU7IGEgbmV3IG9uZSBpcyBjcmVhdGVkIG9uIHRoZSBuZXh0IGZyYW1lLiAqL1xuICBkZWxldGVEYXRhVGV4dHVyZSgpOiB2b2lkIHtcbiAgICB0aGlzLl9fZGF0YVRleHR1cmUuZGVsZXRlKCk7XG4gIH1cblxuICAvKiogUmVjcmVhdGVzIHRoZSBkYXRhIHRleHR1cmUgYWZ0ZXIgYSBtZXNoIHNldHVwIGFkZGVkIG1vcnBoIHRhcmdldCBkYXRhLiAqL1xuICByZWNyZWF0ZUlmTW9ycGhEYXRhR3JldygpOiB2b2lkIHtcbiAgICB0aGlzLl9fZGF0YVRleHR1cmUucmVjcmVhdGVJZk1vcnBoRGF0YUdyZXcoKTtcbiAgfVxuXG4gIC8qKiBSZWNyZWF0ZXMgdGhlIGRhdGEgdGV4dHVyZSB3aGVuIHRoZSBpbnN0YW5jZSBTSUQgLyByZW1hcCByb3dzIG5vIGxvbmdlciBmaXQuICovXG4gIHJlY3JlYXRlSWZJbnN0YW5jZVNpZENhcGFjaXR5RXhjZWVkZWQoKTogdm9pZCB7XG4gICAgdGhpcy5fX2RhdGFUZXh0dXJlLnJlY3JlYXRlSWZJbnN0YW5jZVNpZENhcGFjaXR5RXhjZWVkZWQoKTtcbiAgfVxuXG4gIC8qKiBXaGV0aGVyIHRoZSBkYXRhIHRleHR1cmUgaGFzIHRvIGJlIHJlY3JlYXRlZCAobm9uZSBoYXMgYmVlbiBjcmVhdGVkIHlldCkuICovXG4gIGlzRGF0YVRleHR1cmVJbnZhbGlkKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9fZGF0YVRleHR1cmUudGV4dHVyZVVpZCA9PT0gQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnkuSW52YWxpZENHQVBJUmVzb3VyY2VVaWQ7XG4gIH1cblxuICAvKiogVXBsb2FkcyB0aGUgR1BVIGluc3RhbmNlIGRhdGEgKGFuZCB0aGUgZGlydHkgbGlnaHQgY2x1c3RlciByYW5nZXMpIGludG8gdGhlIGRhdGEgdGV4dHVyZS4gKi9cbiAgdXBkYXRlRGF0YVRleHR1cmUoKTogdm9pZCB7XG4gICAgdGhpcy5fX2RhdGFUZXh0dXJlLnVwZGF0ZSgpO1xuICB9XG5cbiAgLyoqIFJlLWJpbmRzIHRoZSBjdXJyZW50IGNvbXBvbmVudCBTSURzIG9mIHRoZSBlbmdpbmUgYWZ0ZXIgR2xvYmFsRGF0YVJlcG9zaXRvcnkgcmUtaW5pdGlhbGl6ZWQgdGhlbS4gKi9cbiAgcmVzZXRDdXJyZW50Q29tcG9uZW50U0lEcygpOiB2b2lkIHtcbiAgICB0aGlzLl9fY3VycmVudENvbXBvbmVudFNJRHMgPSB0aGlzLl9fZW5naW5lLmdsb2JhbERhdGFSZXBvc2l0b3J5LmdldFZhbHVlKCdjdXJyZW50Q29tcG9uZW50U0lEcycsIDApO1xuICB9XG5cbiAgLyoqXG4gICAqIFBhY2tzIHRoZSB2aXNpYmxlIGluc3RhbmNlcyBvZiBldmVyeSBtZXNoIGRyYXduIGluIHRoaXMgcGFzcyBpbnRvIHRoZSBlbmdpbmUtd2lkZVxuICAgKiByZW1hcCB0YWJsZSBhbmQgdXBsb2FkcyB0aGUgaW5zdGFuY2UgU0lEIC8gcmVtYXAgdGV4dHVyZXMgb25jZSBiZWZvcmUgZHJhd2luZy5cbiAgICogVGhpcyBtdXN0IGhhcHBlbiBiZWZvcmUgYW55IGRyYXcgc28gdGhhdCBhIG11bHRpLWRyYXcgYmF0Y2ggc3Bhbm5pbmcgc2V2ZXJhbCBtZXNoZXNcbiAgICogc2VlcyB0aGUgcmVtYXAgZW50cmllcyBvZiBhbGwgaXRzIG1lc2hlcy5cbiAgICovXG4gIHVwbG9hZEluc3RhbmNlVGFibGVzKHByaW1pdGl2ZVVpZHM6IFByaW1pdGl2ZVVJRFtdLCByZW5kZXJQYXNzOiBSZW5kZXJQYXNzLCBwcmltaXRpdmVzOiBQcmltaXRpdmVbXSB8IG51bGwpOiB2b2lkIHtcbiAgICBpZiAoIXRoaXMuX19lbmdpbmUuY29uZmlnLmlzTXVsdGlEcmF3RW5hYmxlZCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgY29uc3QgZ2x3ID0gd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuY3VycmVudFdlYkdMQ29udGV4dFdyYXBwZXI7XG4gICAgaWYgKGdsdyA9PSBudWxsIHx8IGdsdy53ZWJnbDJFeHRNRCA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IHRhYmxlID0gd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuaW5zdGFuY2VTaWRUYWJsZTtcbiAgICBpZiAoIXRhYmxlLmlzU3VwcG9ydGVkKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgY3VsbGluZ1N0YXRlID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9nZXRJbnN0YW5jZUN1bGxpbmdTdGF0ZShyZW5kZXJQYXNzKTtcbiAgICBjb25zdCBhbnlDdWxsZWQgPSBjdWxsaW5nU3RhdGUgIT0gbnVsbCAmJiBjdWxsaW5nU3RhdGUuY3VsbGVkRW50aXR5Q291bnQgPiAwO1xuICAgIC8vIEV2ZXJ5IG1lc2ggc2hvd3MgYWxsIG9mIGl0cyBpbnN0YW5jZXM6IHRoZSByZW1hcCB0YWJsZSBpcyB0aGUgaWRlbnRpdHksIHNvIHRoZVxuICAgIC8vIHZlcnRleCBzaGFkZXIgY2FuIGluZGV4IHRoZSBTSUQgdGV4ZWwgZGlyZWN0bHkgYW5kIHNraXAgYSBkZXBlbmRlbnQgZmV0Y2guXG4gICAgdGhpcy5fX2luc3RhbmNlUmVtYXBJZGVudGl0eSA9IGFueUN1bGxlZCA/IDAgOiAxO1xuICAgIGlmICghYW55Q3VsbGVkKSB7XG4gICAgICAvLyBSZW1hcCBlbnRyaWVzIGFyZSB1bnVzZWQgYW5kIGV2ZXJ5IGRyYXduIG1lc2gncyBTSUQgcmVjb3JkcyBhcmUgYWxyZWFkeSB3cml0dGVuLFxuICAgICAgLy8gc28gbm90aGluZyBoYXMgdG8gYmUgcGFja2VkIGZvciB0aGlzIHBhc3MuXG4gICAgICB0aGlzLl9fZGF0YVRleHR1cmUudXBsb2FkSW5zdGFuY2VTaWRUYWJsZXModGFibGUsIHRoaXMuX19pbnN0YW5jZVJlbWFwSWRlbnRpdHkpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IGN1bGxlZEVudGl0eVN0YW1wID0gY3VsbGluZ1N0YXRlIS5jdWxsZWRFbnRpdHlTdGFtcDtcbiAgICBjb25zdCBjdWxsVGljayA9IGN1bGxpbmdTdGF0ZSEuY3VsbFRpY2s7XG4gICAgY29uc3QgY3VsbGluZ0lkID0gY3VsbGluZ1N0YXRlIS5jdWxsaW5nSWQ7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBwcmltaXRpdmVVaWRzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBwcmltaXRpdmVVaWQgPSBwcmltaXRpdmVVaWRzW2ldO1xuICAgICAgaWYgKHByaW1pdGl2ZVVpZCA9PT0gLTEpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBwcmltaXRpdmUgPSBwcmltaXRpdmVzICE9IG51bGwgPyBwcmltaXRpdmVzW2ldIDogUHJpbWl0aXZlLmdldFByaW1pdGl2ZShwcmltaXRpdmVVaWQpO1xuICAgICAgaWYgKHByaW1pdGl2ZSA9PSBudWxsKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgbWVzaCA9IHByaW1pdGl2ZS5tZXNoIGFzIE1lc2g7XG4gICAgICBpZiAobWVzaCA9PSBudWxsIHx8IG1lc2guX3dlYmdsUmVzb3VyY2VzLnJlbWFwUHJlcGFzc0lkID09PSBjdWxsaW5nSWQpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBtZXNoLl93ZWJnbFJlc291cmNlcy5yZW1hcFByZXBhc3NJZCA9IGN1bGxpbmdJZDtcbiAgICAgIG1lc2guX3dlYmdsUmVzb3VyY2VzLnBhY2tWaXNpYmxlSW5zdGFuY2VzVG9WYXJpYXRpb25WQk8oY3VsbGVkRW50aXR5U3RhbXAsIGN1bGxUaWNrKTtcbiAgICB9XG4gICAgdGhpcy5fX2RhdGFUZXh0dXJlLnVwbG9hZEluc3RhbmNlU2lkVGFibGVzKHRhYmxlLCB0aGlzLl9faW5zdGFuY2VSZW1hcElkZW50aXR5KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBjdXJyZW50IGNvbXBvbmVudCBTSURzIGZvciBlYWNoIGRpc3BsYXkgaW5kZXggaW4gVlIvbm9uLVZSIHJlbmRlcmluZy5cbiAgICogVGhpcyBtZXRob2QgY29uZmlndXJlcyBjYW1lcmEgY29tcG9uZW50IFNJRHMgYmFzZWQgb24gdGhlIHJlbmRlcmluZyBtb2RlXG4gICAqIGFuZCBkaXNwbGF5IGNvbmZpZ3VyYXRpb24uXG4gICAqXG4gICAqIEBwYXJhbSByZW5kZXJQYXNzIC0gVGhlIGN1cnJlbnQgcmVuZGVyIHBhc3MgYmVpbmcgcHJvY2Vzc2VkXG4gICAqIEBwYXJhbSBkaXNwbGF5SWR4IC0gVGhlIGRpc3BsYXkgaW5kZXggKDAgb3IgMSBmb3Igc3RlcmVvIHJlbmRlcmluZylcbiAgICogQHBhcmFtIGlzVlJNYWluUGFzcyAtIFdoZXRoZXIgdGhpcyBpcyBhIFZSIG1haW4gcmVuZGVyaW5nIHBhc3NcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogRm9yIFZSIHJlbmRlcmluZzpcbiAgICogLSBVc2VzIFdlYlhSIHN5c3RlbSB0byBnZXQgYXBwcm9wcmlhdGUgY2FtZXJhIGNvbXBvbmVudCBTSURcbiAgICogLSBIYW5kbGVzIGJvdGggbXVsdGl2aWV3IGFuZCBzZXBhcmF0ZSBleWUgcmVuZGVyaW5nXG4gICAqIEZvciBub24tVlIgcmVuZGVyaW5nOlxuICAgKiAtIFVzZXMgdGhlIHJlbmRlciBwYXNzIGNhbWVyYSBvciBmYWxscyBiYWNrIHRvIGN1cnJlbnQgY2FtZXJhXG4gICAqIC0gU2V0cyBjYW1lcmEgY29tcG9uZW50IFNJRCB0byAtMSBpZiBubyBjYW1lcmEgaXMgYXZhaWxhYmxlXG4gICAqL1xuICBzZXRDdXJyZW50Q29tcG9uZW50U0lEc0ZvckVhY2hEaXNwbGF5SWR4KHJlbmRlclBhc3M6IFJlbmRlclBhc3MsIGRpc3BsYXlJZHg6IDAgfCAxLCBpc1ZSTWFpblBhc3M6IGJvb2xlYW4pIHtcbiAgICBpZiAoaXNWUk1haW5QYXNzKSB7XG4gICAgICBsZXQgY2FtZXJhQ29tcG9uZW50U2lkID0gLTE7XG4gICAgICBjb25zdCB3ZWJ4clN5c3RlbSA9IHRoaXMuX19lbmdpbmUuX3dlYlhSU3lzdGVtSWZFbmFibGVkO1xuICAgICAgaWYgKHdlYnhyU3lzdGVtPy5pc1dlYlhSTW9kZSkge1xuICAgICAgICBpZiAod2VieHJTeXN0ZW0uaXNNdWx0aVZpZXcoKSkge1xuICAgICAgICAgIGNhbWVyYUNvbXBvbmVudFNpZCA9IHdlYnhyU3lzdGVtLl9nZXRDYW1lcmFDb21wb25lbnRTSURBdCgwKTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBjYW1lcmFDb21wb25lbnRTaWQgPSB3ZWJ4clN5c3RlbS5fZ2V0Q2FtZXJhQ29tcG9uZW50U0lEQXQoZGlzcGxheUlkeCk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIHRoaXMuX19jdXJyZW50Q29tcG9uZW50U0lEcyEuX3ZbV2VsbEtub3duQ29tcG9uZW50VElEcy5DYW1lcmFDb21wb25lbnRUSURdID0gY2FtZXJhQ29tcG9uZW50U2lkO1xuICAgIH0gZWxzZSB7XG4gICAgICAvLyBOb24tVlIgUmVuZGVyaW5nXG4gICAgICBsZXQgY2FtZXJhQ29tcG9uZW50ID0gcmVuZGVyUGFzcy5jYW1lcmFDb21wb25lbnQ7XG4gICAgICBpZiAoY2FtZXJhQ29tcG9uZW50ID09IG51bGwpIHtcbiAgICAgICAgLy8gaWYgdGhlIHJlbmRlclBhc3MgaGFzIG5vIGNhbWVyYUNvbXBvbmVudCwgdHJ5IHRvIGdldCB0aGUgY3VycmVudCBjYW1lcmFDb21wb25lbnRcbiAgICAgICAgY2FtZXJhQ29tcG9uZW50ID0gdGhpcy5fX2VuZ2luZS5jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudChcbiAgICAgICAgICBDYW1lcmFDb21wb25lbnQsXG4gICAgICAgICAgQ2FtZXJhQ29tcG9uZW50LmdldEN1cnJlbnQodGhpcy5fX2VuZ2luZSlcbiAgICAgICAgKSBhcyBDYW1lcmFDb21wb25lbnQ7XG4gICAgICB9XG4gICAgICBpZiAoY2FtZXJhQ29tcG9uZW50KSB7XG4gICAgICAgIHRoaXMuX19jdXJyZW50Q29tcG9uZW50U0lEcyEuX3ZbV2VsbEtub3duQ29tcG9uZW50VElEcy5DYW1lcmFDb21wb25lbnRUSURdID0gY2FtZXJhQ29tcG9uZW50LmNvbXBvbmVudFNJRDtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHRoaXMuX19jdXJyZW50Q29tcG9uZW50U0lEcyEuX3ZbV2VsbEtub3duQ29tcG9uZW50VElEcy5DYW1lcmFDb21wb25lbnRUSURdID0gLTE7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGN1cnJlbnQgY29tcG9uZW50IFNJRHMgZm9yIGVhY2ggcHJpbWl0aXZlIGJlaW5nIHJlbmRlcmVkLlxuICAgKiBUaGlzIG1ldGhvZCB1cGRhdGVzIHRoZSBnbG9iYWwgY29tcG9uZW50IFNJRCBhcnJheSB3aXRoIG1hdGVyaWFsLXNwZWNpZmljIGluZm9ybWF0aW9uLlxuICAgKlxuICAgKiBAcGFyYW0gZ2wgLSBUaGUgV2ViR0wgcmVuZGVyaW5nIGNvbnRleHRcbiAgICogQHBhcmFtIG1hdGVyaWFsIC0gVGhlIG1hdGVyaWFsIGJlaW5nIHVzZWQgZm9yIHJlbmRlcmluZ1xuICAgKiBAcGFyYW0gc2hhZGVyUHJvZ3JhbSAtIFRoZSBhY3RpdmUgc2hhZGVyIHByb2dyYW1cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVGhpcyBtZXRob2QgZW5zdXJlcyB0aGUgc2hhZGVyIGhhcyBhY2Nlc3MgdG8gdGhlIGNvcnJlY3QgbWF0ZXJpYWwgU0lEXG4gICAqIGFuZCBpbml0aWFsaXplcyB0aGUgY29tcG9uZW50IFNJRCBhcnJheSBpZiBpdCBoYXNuJ3QgYmVlbiBzZXQgdXAgeWV0LlxuICAgKiBUaGUgbWF0ZXJpYWwgU0lEIGlzIHN0b3JlZCBhdCBpbmRleCAwIG9mIHRoZSBjb21wb25lbnQgU0lEIGFycmF5LlxuICAgKi9cbiAgc2V0Q3VycmVudENvbXBvbmVudFNJRHNGb3JFYWNoUHJpbWl0aXZlKFxuICAgIF9nbDogV2ViR0xSZW5kZXJpbmdDb250ZXh0LFxuICAgIG1hdGVyaWFsOiBNYXRlcmlhbCxcbiAgICBfc2hhZGVyUHJvZ3JhbTogV2ViR0xQcm9ncmFtXG4gICkge1xuICAgIGlmICh0aGlzLl9fY3VycmVudENvbXBvbmVudFNJRHMgPT0gbnVsbCkge1xuICAgICAgdGhpcy5fX2N1cnJlbnRDb21wb25lbnRTSURzID0gdGhpcy5fX2VuZ2luZS5nbG9iYWxEYXRhUmVwb3NpdG9yeS5nZXRWYWx1ZSgnY3VycmVudENvbXBvbmVudFNJRHMnLCAwKTtcbiAgICB9XG5cbiAgICB0aGlzLl9fY3VycmVudENvbXBvbmVudFNJRHMhLl92WzBdID0gbWF0ZXJpYWwubWF0ZXJpYWxTSUQ7XG4gIH1cblxuICAvKipcbiAgICogVXBsb2FkcyB0aGUgbGlnaHQgY2x1c3RlciB2aWV3IG9mIHRoZSBjYW1lcmEgb2YgdGhlIGRyYXcgKGB1X2xpZ2h0Q2x1c3RlclZpZXdgKSB3aGVuIHRoZSBwcm9ncmFtIHVzZXMgaXQgYW5kXG4gICAqIHRoZSBjYW1lcmEgb3IgdGhlIGxpZ2h0IGNsdXN0ZXIgZGF0YSBjaGFuZ2VkIHNpbmNlIHRoZSBsYXN0IHVwbG9hZCB0byB0aGUgcHJvZ3JhbS5cbiAgICpcbiAgICogVGhlIDcgdmVjNCBhcmUgW2hlYWRlciAoNiB2ZWM0KV1bKHZpZXcgdmVjNCBpbmRleCwgMCwgMCwgMCldLCBvciBhIHZpZXcgaW5kZXggb2YgLTEgd2hlbiB0aGUgY2FtZXJhIGhhcyBub1xuICAgKiBjbHVzdGVycy4gVW5pZm9ybSB2YWx1ZXMgcGVyc2lzdCBpbiB0aGUgcHJvZ3JhbSBvYmplY3QsIHNvIGNvbnNlY3V0aXZlIGRyYXdzIG9mIHRoZSBzYW1lIGNhbWVyYSBza2lwIHRoZVxuICAgKiB1cGxvYWQ7IHRoZSBjaGVjayBrZWVwcyB0aGUgcGVyLWRyYXcgY29zdCB0byBhIGNvbXBhcmlzb24gaW4gdGhlIGNvbW1vbiBjYXNlLlxuICAgKi9cbiAgdXBsb2FkTGlnaHRDbHVzdGVyVmlldyhnbDogV2ViR0xSZW5kZXJpbmdDb250ZXh0IHwgV2ViR0wyUmVuZGVyaW5nQ29udGV4dCwgc2hhZGVyUHJvZ3JhbTogV2ViR0xQcm9ncmFtKSB7XG4gICAgY29uc3QgcHJvZ3JhbSA9IHNoYWRlclByb2dyYW0gYXMgYW55O1xuICAgIGNvbnN0IGxvY2F0aW9uID0gcHJvZ3JhbS5saWdodENsdXN0ZXJWaWV3IGFzIFdlYkdMVW5pZm9ybUxvY2F0aW9uIHwgbnVsbCB8IHVuZGVmaW5lZDtcbiAgICBpZiAobG9jYXRpb24gPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCBjYW1lcmFTaWQgPSB0aGlzLl9fY3VycmVudENvbXBvbmVudFNJRHMhLl92W1dlbGxLbm93bkNvbXBvbmVudFRJRHMuQ2FtZXJhQ29tcG9uZW50VElEXTtcbiAgICBjb25zdCBsaWdodENsdXN0ZXJTeXN0ZW0gPSB0aGlzLl9fZW5naW5lLmxpZ2h0Q2x1c3RlclN5c3RlbTtcbiAgICBjb25zdCB2ZXJzaW9uID0gbGlnaHRDbHVzdGVyU3lzdGVtLmRhdGFWZXJzaW9uO1xuICAgIGlmIChwcm9ncmFtLl9saWdodENsdXN0ZXJWaWV3Q2FtZXJhU2lkID09PSBjYW1lcmFTaWQgJiYgcHJvZ3JhbS5fbGlnaHRDbHVzdGVyVmlld1ZlcnNpb24gPT09IHZlcnNpb24pIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgZ2wudW5pZm9ybTRmdihsb2NhdGlvbiwgbGlnaHRDbHVzdGVyU3lzdGVtLl9nZXRWaWV3VW5pZm9ybURhdGEoY2FtZXJhU2lkKSk7XG4gICAgcHJvZ3JhbS5fbGlnaHRDbHVzdGVyVmlld0NhbWVyYVNpZCA9IGNhbWVyYVNpZDtcbiAgICBwcm9ncmFtLl9saWdodENsdXN0ZXJWaWV3VmVyc2lvbiA9IHZlcnNpb247XG4gIH1cblxuICAvKipcbiAgICogVXBsb2FkcyB0aGUgY3VycmVudENvbXBvbmVudFNJRHMgdW5pZm9ybSB1bmxlc3MgdGhlIHNhbWUgdmFsdWVzIHdlcmUgYWxyZWFkeSB1cGxvYWRlZCB0byB0aGVcbiAgICogc2FtZSBwcm9ncmFtIGJ5IHRoZSBwcmV2aW91cyB1cGxvYWQuIFVuaWZvcm0gdmFsdWVzIHBlcnNpc3QgaW4gdGhlIHByb2dyYW0gb2JqZWN0LCBzb1xuICAgKiBjb25zZWN1dGl2ZSBkcmF3cyBvZiB0aGUgc2FtZSBtYXRlcmlhbCAoZS5nLiBhIHNoYWRvdyBwYXNzKSBkbyBub3QgbmVlZCB0byB1cGxvYWQgYWdhaW4uXG4gICAqL1xuICB1cGxvYWRDdXJyZW50Q29tcG9uZW50U0lEcyhnbDogV2ViR0xSZW5kZXJpbmdDb250ZXh0IHwgV2ViR0wyUmVuZGVyaW5nQ29udGV4dCwgc2hhZGVyUHJvZ3JhbTogV2ViR0xQcm9ncmFtKSB7XG4gICAgY29uc3QgdmFsdWVzID0gdGhpcy5fX2N1cnJlbnRDb21wb25lbnRTSURzIS5fdiBhcyBGbG9hdDMyQXJyYXk7XG4gICAgbGV0IGxhc3RWYWx1ZXMgPSB0aGlzLl9fbGFzdFVwbG9hZGVkQ29tcG9uZW50U0lEcztcbiAgICBpZiAoXG4gICAgICB0aGlzLl9fbGFzdENvbXBvbmVudFNJRHNQcm9ncmFtID09PSBzaGFkZXJQcm9ncmFtICYmXG4gICAgICBsYXN0VmFsdWVzICE9IG51bGwgJiZcbiAgICAgIGxhc3RWYWx1ZXMubGVuZ3RoID09PSB2YWx1ZXMubGVuZ3RoXG4gICAgKSB7XG4gICAgICBsZXQgaXNTYW1lID0gdHJ1ZTtcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgdmFsdWVzLmxlbmd0aDsgaSsrKSB7XG4gICAgICAgIGlmIChsYXN0VmFsdWVzW2ldICE9PSB2YWx1ZXNbaV0pIHtcbiAgICAgICAgICBpc1NhbWUgPSBmYWxzZTtcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgaWYgKGlzU2FtZSkge1xuICAgICAgICByZXR1cm47XG4gICAgICB9XG4gICAgfVxuICAgIGdsLnVuaWZvcm0xZnYoKHNoYWRlclByb2dyYW0gYXMgYW55KS5jdXJyZW50Q29tcG9uZW50U0lEcywgdmFsdWVzKTtcbiAgICBpZiAobGFzdFZhbHVlcyA9PSBudWxsIHx8IGxhc3RWYWx1ZXMubGVuZ3RoICE9PSB2YWx1ZXMubGVuZ3RoKSB7XG4gICAgICBsYXN0VmFsdWVzID0gbmV3IEZsb2F0MzJBcnJheSh2YWx1ZXMubGVuZ3RoKTtcbiAgICAgIHRoaXMuX19sYXN0VXBsb2FkZWRDb21wb25lbnRTSURzID0gbGFzdFZhbHVlcztcbiAgICB9XG4gICAgbGFzdFZhbHVlcy5zZXQodmFsdWVzKTtcbiAgICB0aGlzLl9fbGFzdENvbXBvbmVudFNJRHNQcm9ncmFtID0gc2hhZGVyUHJvZ3JhbTtcbiAgfVxuXG4gIC8qKlxuICAgKiBCaW5kcyB0aGUgZGF0YSB0ZXh0dXJlIHRvIHRoZSBXZWJHTCBjb250ZXh0IGZvciBzaGFkZXIgYWNjZXNzLlxuICAgKiBUaGlzIG1ldGhvZCBzZXRzIHVwIHRoZSB0ZXh0dXJlIGJpbmRpbmcgYW5kIHNhbXBsZXIgY29uZmlndXJhdGlvblxuICAgKiB0aGF0IGFsbG93cyBzaGFkZXJzIHRvIGFjY2VzcyB0aGUgZGF0YSB0ZXh0dXJlLlxuICAgKlxuICAgKiBAcGFyYW0gZ2wgLSBUaGUgV2ViR0wgcmVuZGVyaW5nIGNvbnRleHRcbiAgICogQHBhcmFtIHNoYWRlclByb2dyYW0gLSBUaGUgc2hhZGVyIHByb2dyYW0gdGhhdCB3aWxsIGFjY2VzcyB0aGUgZGF0YSB0ZXh0dXJlXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoaXMgbWV0aG9kIHBlcmZvcm1zIHRoZSBmb2xsb3dpbmcgb3BlcmF0aW9uczpcbiAgICogLSBTZXRzIHRoZSBkYXRhIHRleHR1cmUgdW5pZm9ybSB0byB0ZXh0dXJlIHVuaXQgMFxuICAgKiAtIEJpbmRzIHRoZSBkYXRhIHRleHR1cmUgdG8gdGV4dHVyZSB1bml0IDBcbiAgICogLSBDcmVhdGVzIGFuZCBiaW5kcyBhIHJlcGVhdC9uZWFyZXN0IHNhbXBsZXIgZm9yIG9wdGltYWwgZGF0YSB0ZXh0dXJlIGFjY2Vzc1xuICAgKlxuICAgKiBUZXh0dXJlIHVuaXQgMCBpcyB1c2VkIGFzIGEgZGVkaWNhdGVkIHNsb3QgZm9yIGRhdGEgdGV4dHVyZSBhY2Nlc3MuXG4gICAqIE90aGVyIG1hdGVyaWFsIHRleHR1cmVzIHNob3VsZCBzdGFydCBmcm9tIHRleHR1cmUgdW5pdCAxLlxuICAgKi9cbiAgYmluZERhdGFUZXh0dXJlKGdsOiBXZWJHTFJlbmRlcmluZ0NvbnRleHQgfCBXZWJHTDJSZW5kZXJpbmdDb250ZXh0LCBzaGFkZXJQcm9ncmFtOiBXZWJHTFByb2dyYW0pIHtcbiAgICBnbC51bmlmb3JtMWkoKHNoYWRlclByb2dyYW0gYXMgYW55KS5kYXRhVGV4dHVyZSwgMCk7XG4gICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5iaW5kVGV4dHVyZTJEKDAsIHRoaXMuX19kYXRhVGV4dHVyZS50ZXh0dXJlVWlkKTtcbiAgICBjb25zdCBzYW1wbGVyVWlkID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5jcmVhdGVPckdldFRleHR1cmVTYW1wbGVyUmVwZWF0TmVhcmVzdCgpO1xuICAgIHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuYmluZFRleHR1cmVTYW1wbGVyKDAsIHNhbXBsZXJVaWQpO1xuICAgIHRoaXMuYmluZEluc3RhbmNlU2lkVGV4dHVyZXMoZ2wsIHNoYWRlclByb2dyYW0pO1xuICB9XG5cbiAgLyoqXG4gICAqIEJpbmRzIHRoZSBlbmdpbmUtd2lkZSBpbnN0YW5jZSBTSUQgLyByZW1hcCB0ZXh0dXJlcyB1c2VkIGJ5IG11bHRpLWRyYXcgcmVuZGVyaW5nLlxuICAgKiBUaGUgdGV4dHVyZXMgYXJlIGRlY2xhcmVkIGluIHRoZSBjb21tb24gdmVydGV4IHNoYWRlciBpbmNsdWRlIGFuZCBhcmUgb25seSB1c2VkXG4gICAqIHdoZW4gUk5fVVNFX0lOU1RBTkNFX1NJRF9URVhUVVJFIGlzIGRlZmluZWQuXG4gICAqL1xuICBiaW5kSW5zdGFuY2VTaWRUZXh0dXJlcyhnbDogV2ViR0xSZW5kZXJpbmdDb250ZXh0IHwgV2ViR0wyUmVuZGVyaW5nQ29udGV4dCwgc2hhZGVyUHJvZ3JhbTogV2ViR0xQcm9ncmFtKTogdm9pZCB7XG4gICAgY29uc3Qgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGNvbnN0IGdsdyA9IHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyO1xuICAgIGlmIChnbHcgPT0gbnVsbCB8fCBnbHcud2ViZ2wyRXh0TUQgPT0gbnVsbCB8fCAhdGhpcy5fX2VuZ2luZS5jb25maWcuaXNNdWx0aURyYXdFbmFibGVkKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IHRhYmxlID0gd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuaW5zdGFuY2VTaWRUYWJsZTtcbiAgICBpZiAoIXRhYmxlLmlzU3VwcG9ydGVkKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgcHJvZ3JhbSA9IHNoYWRlclByb2dyYW0gYXMgYW55O1xuICAgIGlmIChwcm9ncmFtLl9faW5zdGFuY2VTaWRUZXh0dXJlTG9jYXRpb24gPT09IHVuZGVmaW5lZCkge1xuICAgICAgcHJvZ3JhbS5fX2luc3RhbmNlU2lkRGF0YVRleHR1cmVJbmRleExvY2F0aW9uID0gZ2wuZ2V0VW5pZm9ybUxvY2F0aW9uKFxuICAgICAgICBzaGFkZXJQcm9ncmFtLFxuICAgICAgICAndV9pbnN0YW5jZVNpZERhdGFUZXh0dXJlSW5kZXgnXG4gICAgICApO1xuICAgICAgcHJvZ3JhbS5fX2luc3RhbmNlUmVtYXBEYXRhVGV4dHVyZUluZGV4TG9jYXRpb24gPSBnbC5nZXRVbmlmb3JtTG9jYXRpb24oXG4gICAgICAgIHNoYWRlclByb2dyYW0sXG4gICAgICAgICd1X2luc3RhbmNlUmVtYXBEYXRhVGV4dHVyZUluZGV4J1xuICAgICAgKTtcbiAgICAgIHByb2dyYW0uX19pbnN0YW5jZVJlbWFwSWRlbnRpdHlMb2NhdGlvbiA9IGdsLmdldFVuaWZvcm1Mb2NhdGlvbihzaGFkZXJQcm9ncmFtLCAndV9pbnN0YW5jZVJlbWFwSWRlbnRpdHknKTtcbiAgICAgIC8vIEtlZXAgdGhlIG9sZCBwcm9wZXJ0eSBuYW1lIGRlZmluZWQgc28gdGhlIG9uZS10aW1lIGxvY2F0aW9uIGxvb2t1cCBpcyBub3QgcmVwZWF0ZWQuXG4gICAgICBwcm9ncmFtLl9faW5zdGFuY2VTaWRUZXh0dXJlTG9jYXRpb24gPSBudWxsO1xuICAgIH1cbiAgICBpZiAocHJvZ3JhbS5fX2luc3RhbmNlU2lkRGF0YVRleHR1cmVJbmRleExvY2F0aW9uICE9IG51bGwpIHtcbiAgICAgIGdsLnVuaWZvcm0xaShwcm9ncmFtLl9faW5zdGFuY2VTaWREYXRhVGV4dHVyZUluZGV4TG9jYXRpb24sIHRoaXMuX19kYXRhVGV4dHVyZS5pbnN0YW5jZVNpZEJhc2VWZWM0KTtcbiAgICAgIHByb2dyYW0uX19pbnN0YW5jZVNpZERhdGFUZXh0dXJlSW5kZXhWYWx1ZSA9IHRoaXMuX19kYXRhVGV4dHVyZS5pbnN0YW5jZVNpZEJhc2VWZWM0O1xuICAgIH1cbiAgICBpZiAocHJvZ3JhbS5fX2luc3RhbmNlUmVtYXBEYXRhVGV4dHVyZUluZGV4TG9jYXRpb24gIT0gbnVsbCkge1xuICAgICAgZ2wudW5pZm9ybTFpKHByb2dyYW0uX19pbnN0YW5jZVJlbWFwRGF0YVRleHR1cmVJbmRleExvY2F0aW9uLCB0aGlzLl9fZGF0YVRleHR1cmUuaW5zdGFuY2VSZW1hcEJhc2VWZWM0KTtcbiAgICAgIHByb2dyYW0uX19pbnN0YW5jZVJlbWFwRGF0YVRleHR1cmVJbmRleFZhbHVlID0gdGhpcy5fX2RhdGFUZXh0dXJlLmluc3RhbmNlUmVtYXBCYXNlVmVjNDtcbiAgICB9XG4gICAgaWYgKHByb2dyYW0uX19pbnN0YW5jZVJlbWFwSWRlbnRpdHlMb2NhdGlvbiAhPSBudWxsKSB7XG4gICAgICBnbC51bmlmb3JtMWkocHJvZ3JhbS5fX2luc3RhbmNlUmVtYXBJZGVudGl0eUxvY2F0aW9uLCB0aGlzLl9faW5zdGFuY2VSZW1hcElkZW50aXR5KTtcbiAgICAgIHByb2dyYW0uX19pbnN0YW5jZVJlbWFwSWRlbnRpdHlWYWx1ZSA9IHRoaXMuX19pbnN0YW5jZVJlbWFwSWRlbnRpdHk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYW5kIHVwZGF0ZXMgdGhlIFVuaWZvcm0gQnVmZmVyIE9iamVjdCAoVUJPKSB3aXRoIGN1cnJlbnQgc2hhZGVyIGRhdGEuXG4gICAqIFRoaXMgbWV0aG9kIGlzIG9ubHkgYWN0aXZlIHdoZW4gVUJPIHVzYWdlIGlzIGVuYWJsZWQgYW5kIFdlYkdMIDIuMCBpcyBhdmFpbGFibGUuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIFRoZSBVQk8gc3RvcmVzIHRoZSBzYW1lIGRhdGEgYXMgdGhlIGRhdGEgdGV4dHVyZSBidXQgaW4gYSBkaWZmZXJlbnQgZm9ybWF0XG4gICAqIG9wdGltaXplZCBmb3IgdW5pZm9ybSBidWZmZXIgYWNjZXNzLiBUaGlzIG1ldGhvZCBoYW5kbGVzOlxuICAgKiAtIEluaXRpYWwgVUJPIGNyZWF0aW9uIHdpdGggcHJvcGVyIHNpemUgYWxsb2NhdGlvblxuICAgKiAtIFVwZGF0aW5nIGV4aXN0aW5nIFVCTyB3aXRoIG5ldyBkYXRhIGZyb20gR1BVIGluc3RhbmNlIGJ1ZmZlclxuICAgKiAtIFJlc3BlY3RpbmcgYWxpZ25tZW50IHJlcXVpcmVtZW50cyBmb3IgdW5pZm9ybSBidWZmZXIgbGF5b3V0c1xuICAgKi9cbiAgY3JlYXRlQW5kVXBkYXRlVUJPKCkge1xuICAgIGlmICh0aGlzLl9faXNVYm9Vc2UoKSkge1xuICAgICAgY29uc3QgZ2x3ID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlcjtcbiAgICAgIGNvbnN0IGFsaWduZWRNYXhVbmlmb3JtQmxvY2tTaXplID0gZ2x3IS5nZXRBbGlnbmVkTWF4VW5pZm9ybUJsb2NrU2l6ZSgpO1xuICAgICAgY29uc3QgbWF4Q29udmVudGlvbkJsb2NrcyA9IGdsdyEuZ2V0TWF4Q29udmVudGlvblVuaWZvcm1CbG9ja3MoKTtcbiAgICAgIGNvbnN0IG1lbW9yeU1hbmFnZXIgPSB0aGlzLl9fZW5naW5lLm1lbW9yeU1hbmFnZXI7XG4gICAgICBjb25zdCBidWZmZXI6IEJ1ZmZlciB8IHVuZGVmaW5lZCA9IG1lbW9yeU1hbmFnZXIuZ2V0QnVmZmVyKEJ1ZmZlclVzZS5HUFVJbnN0YW5jZURhdGEpO1xuICAgICAgaWYgKHRoaXMuX19kYXRhVUJPVWlkID09PSBDR0FQSVJlc291cmNlUmVwb3NpdG9yeS5JbnZhbGlkQ0dBUElSZXNvdXJjZVVpZCkge1xuICAgICAgICB0aGlzLl9fZGF0YVVCT1VpZCA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuc2V0dXBVbmlmb3JtQnVmZmVyRGF0YUFyZWEoXG4gICAgICAgICAgbmV3IEZsb2F0MzJBcnJheShidWZmZXIhLmdldEFycmF5QnVmZmVyKCkpXG4gICAgICAgICk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBjb25zdCBhcnJheSA9IG5ldyBGbG9hdDMyQXJyYXkoYnVmZmVyIS5nZXRBcnJheUJ1ZmZlcigpKTtcbiAgICAgICAgdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS51cGRhdGVVbmlmb3JtQnVmZmVyKFxuICAgICAgICAgIHRoaXMuX19kYXRhVUJPVWlkLFxuICAgICAgICAgIGFycmF5LFxuICAgICAgICAgIDAsXG4gICAgICAgICAgKGFsaWduZWRNYXhVbmlmb3JtQmxvY2tTaXplICogbWF4Q29udmVudGlvbkJsb2NrcykgLyA0IC8vICg0IGJ5dGVzIHVuaXQpXG4gICAgICAgICk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIERldGVybWluZXMgd2hldGhlciBVbmlmb3JtIEJ1ZmZlciBPYmplY3RzIChVQk8pIHNob3VsZCBiZSB1c2VkIGZvciBkYXRhIHN0b3JhZ2UuXG4gICAqIFVCT3MgYXJlIG9ubHkgdXNlZCB3aGVuIGJvdGggV2ViR0wgMi4wIGlzIGF2YWlsYWJsZSBhbmQgVUJPIHVzYWdlIGlzIGVuYWJsZWQgaW4gY29uZmlndXJhdGlvbi5cbiAgICpcbiAgICogQHJldHVybnMgdHJ1ZSBpZiBVQk9zIHNob3VsZCBiZSB1c2VkLCBmYWxzZSBvdGhlcndpc2VcbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogVUJPcyBwcm92aWRlIG1vcmUgZWZmaWNpZW50IHVuaWZvcm0gZGF0YSB0cmFuc2ZlciBmb3IgV2ViR0wgMi4wIGNvbnRleHRzXG4gICAqIGFuZCBjYW4gc3RvcmUgbGFyZ2VyIGFtb3VudHMgb2YgdW5pZm9ybSBkYXRhIGNvbXBhcmVkIHRvIGluZGl2aWR1YWwgdW5pZm9ybXMuXG4gICAqL1xuICBwcml2YXRlIF9faXNVYm9Vc2UoKSB7XG4gICAgcmV0dXJuIChcbiAgICAgIHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuY3VycmVudFdlYkdMQ29udGV4dFdyYXBwZXIhLmlzV2ViR0wyICYmIHRoaXMuX19lbmdpbmUuY29uZmlnLmlzVWJvRW5hYmxlZFxuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogS2VlcHMgdGhlIGRhdGEtdGV4dHVyZSBiYXNlIGluZGljZXMgb2YgdGhlIGluc3RhbmNlIHRhYmxlcyBpbiBzeW5jIHdpdGggdGhlXG4gICAqIGN1cnJlbnQgdGV4dHVyZSBsYXlvdXQuIFRoZSBpbmRpY2VzIGNoYW5nZSB3aGVuIHRoZSBkYXRhIHRleHR1cmUgaXMgcmVjcmVhdGVkXG4gICAqIChlLmcuIHRoZSBpbnN0YW5jZSBzbG90IGNhcGFjaXR5IGdyZXcpIHdoaWxlIHRoZSBzYW1lIHByb2dyYW0gc3RheXMgYm91bmQuXG4gICAqL1xuICBzZXRJbnN0YW5jZVNpZERhdGFUZXh0dXJlSW5kaWNlcyhnbDogV2ViR0wyUmVuZGVyaW5nQ29udGV4dCwgc2hhZGVyUHJvZ3JhbTogV2ViR0xQcm9ncmFtKTogdm9pZCB7XG4gICAgY29uc3QgcHJvZ3JhbSA9IHNoYWRlclByb2dyYW0gYXMgYW55O1xuICAgIGlmIChwcm9ncmFtLl9faW5zdGFuY2VTaWREYXRhVGV4dHVyZUluZGV4TG9jYXRpb24gPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCBzaWRCYXNlID0gdGhpcy5fX2RhdGFUZXh0dXJlLmluc3RhbmNlU2lkQmFzZVZlYzQ7XG4gICAgaWYgKHByb2dyYW0uX19pbnN0YW5jZVNpZERhdGFUZXh0dXJlSW5kZXhWYWx1ZSAhPT0gc2lkQmFzZSkge1xuICAgICAgZ2wudW5pZm9ybTFpKHByb2dyYW0uX19pbnN0YW5jZVNpZERhdGFUZXh0dXJlSW5kZXhMb2NhdGlvbiwgc2lkQmFzZSk7XG4gICAgICBwcm9ncmFtLl9faW5zdGFuY2VTaWREYXRhVGV4dHVyZUluZGV4VmFsdWUgPSBzaWRCYXNlO1xuICAgIH1cbiAgICBjb25zdCByZW1hcEJhc2UgPSB0aGlzLl9fZGF0YVRleHR1cmUuaW5zdGFuY2VSZW1hcEJhc2VWZWM0O1xuICAgIGlmIChwcm9ncmFtLl9faW5zdGFuY2VSZW1hcERhdGFUZXh0dXJlSW5kZXhWYWx1ZSAhPT0gcmVtYXBCYXNlKSB7XG4gICAgICBnbC51bmlmb3JtMWkocHJvZ3JhbS5fX2luc3RhbmNlUmVtYXBEYXRhVGV4dHVyZUluZGV4TG9jYXRpb24sIHJlbWFwQmFzZSk7XG4gICAgICBwcm9ncmFtLl9faW5zdGFuY2VSZW1hcERhdGFUZXh0dXJlSW5kZXhWYWx1ZSA9IHJlbWFwQmFzZTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogS2VlcHMgdGhlIHJlbWFwLWlkZW50aXR5IHVuaWZvcm0gaW4gc3luYyB3aXRoIHRoZSBjdXJyZW50IHJlbmRlciBwYXNzLiBUaGUgY3VsbGluZ1xuICAgKiBzdGF0ZSBjYW4gY2hhbmdlIGJldHdlZW4gcGFzc2VzIHdoaWxlIHRoZSBzYW1lIHNoYWRlciBwcm9ncmFtIHN0YXlzIGJvdW5kLCBzbyB0aGlzXG4gICAqIGlzIGNoZWNrZWQgYmVmb3JlIGV2ZXJ5IGRyYXcgKGEgY2hlYXAgcHJvcGVydHkgY29tcGFyaXNvbiB3aGVuIHVuY2hhbmdlZCkuXG4gICAqL1xuICBzZXRJbnN0YW5jZVJlbWFwSWRlbnRpdHkoZ2w6IFdlYkdMMlJlbmRlcmluZ0NvbnRleHQsIHNoYWRlclByb2dyYW06IFdlYkdMUHJvZ3JhbSk6IHZvaWQge1xuICAgIGNvbnN0IHByb2dyYW0gPSBzaGFkZXJQcm9ncmFtIGFzIGFueTtcbiAgICBpZiAocHJvZ3JhbS5fX2luc3RhbmNlUmVtYXBJZGVudGl0eUxvY2F0aW9uID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgaWRlbnRpdHkgPSB0aGlzLl9faW5zdGFuY2VSZW1hcElkZW50aXR5O1xuICAgIGlmIChwcm9ncmFtLl9faW5zdGFuY2VSZW1hcElkZW50aXR5VmFsdWUgPT09IGlkZW50aXR5KSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGdsLnVuaWZvcm0xaShwcm9ncmFtLl9faW5zdGFuY2VSZW1hcElkZW50aXR5TG9jYXRpb24sIGlkZW50aXR5KTtcbiAgICBwcm9ncmFtLl9faW5zdGFuY2VSZW1hcElkZW50aXR5VmFsdWUgPSBpZGVudGl0eTtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUFBLFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMsNkJBQTZCO0FBQ3RDLFNBQVMsOEJBQThCO0FBQ3ZDLFNBQVMsaUJBQWlCO0FBRTFCLFNBQVMsaUJBQWlCO0FBSTFCLFNBQVMsK0JBQStCO0FBSXhDLFNBQVMsd0JBQXdCO0FBUTFCLElBQU0sNEJBQU4sTUFBZ0M7QUFBQSxFQWFyQyxZQUFZLFFBQWdCLHdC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TSxVQUFVO0FBQ2hCLFFBQUksUUFBUU0sTUFBeUMsTUFBTTtBQUN6RDtBQUFBLElBQ0Y7QUFDQSxVQUFNLFVBQVUsS0FBS0wsR0FBYztBQUNuQyxRQUFJLFFBQVFRLE9BQXVDLFNBQVM7QUFDMUQsU0FBRyxVQUFVLFFBQVFILElBQXVDLE9BQU87QUFDbkUsY0FBUUcsS0FBcUM7QUFBQSxJQUMvQztBQUNBLFVBQU0sWUFBWSxLQUFLUixHQUFjO0FBQ3JDLFFBQUksUUFBUVMsT0FBeUMsV0FBVztBQUM5RCxTQUFHLFVBQVUsUUFBUUgsSUFBeUMsU0FBUztBQUN2RSxjQUFRRyxLQUF1QztBQUFBLElBQ2pEO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9BLHlCQUF5QixJQUE0QixlQUFtQztBQUN0RixVQUFNLFVBQVU7QUFDaEIsUUFBSSxRQUFRRixNQUFtQyxNQUFNO0FBQ25EO0FBQUEsSUFDRjtBQUNBLFVBQU0sV0FBVyxLQUFLVDtBQUN0QixRQUFJLFFBQVFZLE9BQWlDLFVBQVU7QUFDckQ7QUFBQSxJQUNGO0FBQ0EsT0FBRyxVQUFVLFFBQVFILElBQWlDLFFBQVE7QUFDOUQsWUFBUUcsS0FBK0I7QUFBQSxFQUN6QztBQUNGOyIsCiAgIm5hbWVzIjogWyJfX2RhdGFVQk9VaWQiLCAiX19pbnN0YW5jZVJlbWFwSWRlbnRpdHkiLCAiX19lbmdpbmUiLCAiX19kYXRhVGV4dHVyZSIsICJfX2N1cnJlbnRDb21wb25lbnRTSURzIiwgIl9fbGFzdFVwbG9hZGVkQ29tcG9uZW50U0lEcyIsICJfX2xhc3RDb21wb25lbnRTSURzUHJvZ3JhbSIsICJfX2luc3RhbmNlU2lkVGV4dHVyZUxvY2F0aW9uIiwgIl9faW5zdGFuY2VTaWREYXRhVGV4dHVyZUluZGV4TG9jYXRpb24iLCAiX19pbnN0YW5jZVJlbWFwRGF0YVRleHR1cmVJbmRleExvY2F0aW9uIiwgIl9faW5zdGFuY2VSZW1hcElkZW50aXR5TG9jYXRpb24iLCAiX19pbnN0YW5jZVNpZERhdGFUZXh0dXJlSW5kZXhWYWx1ZSIsICJfX2luc3RhbmNlUmVtYXBEYXRhVGV4dHVyZUluZGV4VmFsdWUiLCAiX19pbnN0YW5jZVJlbWFwSWRlbnRpdHlWYWx1ZSIsICJfX2lzVWJvVXNlIl0KfQo=
