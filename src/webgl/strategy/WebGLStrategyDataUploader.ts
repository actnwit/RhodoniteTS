import { CameraComponent } from '../../foundation/components/Camera/CameraComponent';
import { MeshRendererComponent } from '../../foundation/components/MeshRenderer/MeshRendererComponent';
import { WellKnownComponentTIDs } from '../../foundation/components/WellKnownComponentTIDs';
import { CURRENT_ENVIRONMENT_SID_INDEX } from '../../foundation/core/GlobalDataRepository';
import { BufferUse } from '../../foundation/definitions/BufferUse';
import type { Mesh } from '../../foundation/geometry/Mesh';
import { Primitive } from '../../foundation/geometry/Primitive';
import type { Material } from '../../foundation/materials/core/Material';
import type { VectorN } from '../../foundation/math/VectorN';
import type { Buffer } from '../../foundation/memory/Buffer';
import { CGAPIResourceRepository } from '../../foundation/renderer/CGAPIResourceRepository';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import type { CGAPIResourceHandle, PrimitiveUID } from '../../types/CommonTypes';
import { WebGLDataTexture } from '../textures/WebGLDataTexture';

/**
 * Uploads the per-frame data of the WebGL strategy to the GPU: the data texture, the uniform buffer (when UBOs
 * are enabled), the instance SID / remap tables, the light cluster view and the current component SIDs.
 *
 * Owned by `WebGLStrategyWebGL2`, which calls it from $load, prerender, the draw loop and destroy.
 */
export class WebGLStrategyDataUploader {
  private __engine: Engine;
  private __dataTexture: WebGLDataTexture;
  private __dataUBOUid: CGAPIResourceHandle = CGAPIResourceRepository.InvalidCGAPIResourceUid;
  private __currentComponentSIDs?: VectorN;
  private __lastComponentSIDsProgram?: WebGLProgram;
  private __lastUploadedComponentSIDs?: Float32Array;
  /**
   * 1 when every mesh drawn in the current pass shows all of its instances, which lets the
   * vertex shader skip the remap texture fetch and read the SID texel directly.
   */
  private __instanceRemapIdentity = 1;

  constructor(engine: Engine, onDataTextureRecreated: () => void) {
    this.__engine = engine;
    this.__dataTexture = new WebGLDataTexture(engine, onDataTextureRecreated);
    this.__currentComponentSIDs = this.__engine.globalDataRepository.getValue('currentComponentSIDs', 0);
  }

  /** Drops the data texture and the uniform buffer of the uploader. */
  destroy(): void {
    const webglResourceRepository = this.__engine.webglResourceRepository;
    this.__dataTexture.destroy();
    if (this.__dataUBOUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      webglResourceRepository.deleteUniformBuffer(this.__dataUBOUid);
      this.__dataUBOUid = CGAPIResourceRepository.InvalidCGAPIResourceUid;
    }
  }

  /** Deletes the data texture; a new one is created on the next frame. */
  deleteDataTexture(): void {
    this.__dataTexture.delete();
  }

  /** Recreates the data texture after a mesh setup added morph target data. */
  recreateIfMorphDataGrew(): void {
    this.__dataTexture.recreateIfMorphDataGrew();
  }

  /** Recreates the data texture when the instance SID / remap rows no longer fit. */
  recreateIfInstanceSidCapacityExceeded(): void {
    this.__dataTexture.recreateIfInstanceSidCapacityExceeded();
  }

  /** Whether the data texture has to be recreated (none has been created yet). */
  isDataTextureInvalid(): boolean {
    return this.__dataTexture.textureUid === CGAPIResourceRepository.InvalidCGAPIResourceUid;
  }

  /** Uploads the GPU instance data (and the dirty light cluster ranges) into the data texture. */
  updateDataTexture(): void {
    this.__dataTexture.update();
  }

  /** Re-binds the current component SIDs of the engine after GlobalDataRepository re-initialized them. */
  resetCurrentComponentSIDs(): void {
    this.__currentComponentSIDs = this.__engine.globalDataRepository.getValue('currentComponentSIDs', 0);
  }

  /**
   * Packs the visible instances of every mesh drawn in this pass into the engine-wide
   * remap table and uploads the instance SID / remap textures once before drawing.
   * This must happen before any draw so that a multi-draw batch spanning several meshes
   * sees the remap entries of all its meshes.
   */
  uploadInstanceTables(primitiveUids: PrimitiveUID[], renderPass: RenderPass, primitives: Primitive[] | null): void {
    if (!this.__engine.config.isMultiDrawEnabled) {
      return;
    }
    const webglResourceRepository = this.__engine.webglResourceRepository;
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
    // Every mesh shows all of its instances: the remap table is the identity, so the
    // vertex shader can index the SID texel directly and skip a dependent fetch.
    this.__instanceRemapIdentity = anyCulled ? 0 : 1;
    if (!anyCulled) {
      // Remap entries are unused and every drawn mesh's SID records are already written,
      // so nothing has to be packed for this pass.
      this.__dataTexture.uploadInstanceSidTables(table, this.__instanceRemapIdentity);
      return;
    }

    const culledEntityStamp = cullingState!.culledEntityStamp;
    const cullTick = cullingState!.cullTick;
    const cullingId = cullingState!.cullingId;
    for (let i = 0; i < primitiveUids.length; i++) {
      const primitiveUid = primitiveUids[i];
      if (primitiveUid === -1) {
        continue;
      }
      const primitive = primitives != null ? primitives[i] : Primitive.getPrimitive(primitiveUid);
      if (primitive == null) {
        continue;
      }
      const mesh = primitive.mesh as Mesh;
      if (mesh == null || mesh._webglResources.remapPrepassId === cullingId) {
        continue;
      }
      mesh._webglResources.remapPrepassId = cullingId;
      mesh._webglResources.packVisibleInstancesToVariationVBO(culledEntityStamp, cullTick);
    }
    this.__dataTexture.uploadInstanceSidTables(table, this.__instanceRemapIdentity);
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
  setCurrentComponentSIDsForEachDisplayIdx(renderPass: RenderPass, displayIdx: 0 | 1, isVRMainPass: boolean) {
    this.__currentComponentSIDs!._v[CURRENT_ENVIRONMENT_SID_INDEX] =
      renderPass._getEffectiveEnvironment().environmentSID;
    if (isVRMainPass) {
      let cameraComponentSid = -1;
      const webxrSystem = this.__engine._webXRSystemIfEnabled;
      if (webxrSystem?.isWebXRMode) {
        if (webxrSystem.isMultiView()) {
          cameraComponentSid = webxrSystem._getCameraComponentSIDAt(0);
        } else {
          cameraComponentSid = webxrSystem._getCameraComponentSIDAt(displayIdx);
        }
      }
      this.__currentComponentSIDs!._v[WellKnownComponentTIDs.CameraComponentTID] = cameraComponentSid;
    } else {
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
        this.__currentComponentSIDs!._v[WellKnownComponentTIDs.CameraComponentTID] = cameraComponent.componentSID;
      } else {
        this.__currentComponentSIDs!._v[WellKnownComponentTIDs.CameraComponentTID] = -1;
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
  setCurrentComponentSIDsForEachPrimitive(
    _gl: WebGLRenderingContext,
    material: Material,
    _shaderProgram: WebGLProgram
  ) {
    if (this.__currentComponentSIDs == null) {
      this.__currentComponentSIDs = this.__engine.globalDataRepository.getValue('currentComponentSIDs', 0);
    }

    this.__currentComponentSIDs!._v[0] = material.materialSID;
  }

  /**
   * Uploads the light cluster view of the camera of the draw (`u_lightClusterView`) when the program uses it and
   * the camera or the light cluster data changed since the last upload to the program.
   *
   * The 7 vec4 are [header (6 vec4)][(view vec4 index, 0, 0, 0)], or a view index of -1 when the camera has no
   * clusters. Uniform values persist in the program object, so consecutive draws of the same camera skip the
   * upload; the check keeps the per-draw cost to a comparison in the common case.
   */
  uploadLightClusterView(gl: WebGLRenderingContext | WebGL2RenderingContext, shaderProgram: WebGLProgram) {
    const program = shaderProgram as any;
    const location = program.lightClusterView as WebGLUniformLocation | null | undefined;
    if (location == null) {
      return;
    }
    const cameraSid = this.__currentComponentSIDs!._v[WellKnownComponentTIDs.CameraComponentTID];
    const lightClusterSystem = this.__engine.lightClusterSystem;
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
  uploadCurrentComponentSIDs(gl: WebGLRenderingContext | WebGL2RenderingContext, shaderProgram: WebGLProgram) {
    const values = this.__currentComponentSIDs!._v as Float32Array;
    let lastValues = this.__lastUploadedComponentSIDs;
    if (
      this.__lastComponentSIDsProgram === shaderProgram &&
      lastValues != null &&
      lastValues.length === values.length
    ) {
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
    gl.uniform1fv((shaderProgram as any).currentComponentSIDs, values);
    if (lastValues == null || lastValues.length !== values.length) {
      lastValues = new Float32Array(values.length);
      this.__lastUploadedComponentSIDs = lastValues;
    }
    lastValues.set(values);
    this.__lastComponentSIDsProgram = shaderProgram;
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
  bindDataTexture(gl: WebGLRenderingContext | WebGL2RenderingContext, shaderProgram: WebGLProgram) {
    gl.uniform1i((shaderProgram as any).dataTexture, 0);
    this.__engine.webglResourceRepository.bindTexture2D(0, this.__dataTexture.textureUid);
    const samplerUid = this.__engine.webglResourceRepository.createOrGetTextureSamplerRepeatNearest();
    this.__engine.webglResourceRepository.bindTextureSampler(0, samplerUid);
    this.bindInstanceSidTextures(gl, shaderProgram);
  }

  /**
   * Binds the engine-wide instance SID / remap textures used by multi-draw rendering.
   * The textures are declared in the common vertex shader include and are only used
   * when RN_USE_INSTANCE_SID_TEXTURE is defined.
   */
  bindInstanceSidTextures(gl: WebGLRenderingContext | WebGL2RenderingContext, shaderProgram: WebGLProgram): void {
    const webglResourceRepository = this.__engine.webglResourceRepository;
    const glw = webglResourceRepository.currentWebGLContextWrapper;
    if (glw == null || glw.webgl2ExtMD == null || !this.__engine.config.isMultiDrawEnabled) {
      return;
    }
    const table = webglResourceRepository.instanceSidTable;
    if (!table.isSupported) {
      return;
    }

    const program = shaderProgram as any;
    if (program.__instanceSidTextureLocation === undefined) {
      program.__instanceSidDataTextureIndexLocation = gl.getUniformLocation(
        shaderProgram,
        'u_instanceSidDataTextureIndex'
      );
      program.__instanceRemapDataTextureIndexLocation = gl.getUniformLocation(
        shaderProgram,
        'u_instanceRemapDataTextureIndex'
      );
      program.__instanceRemapIdentityLocation = gl.getUniformLocation(shaderProgram, 'u_instanceRemapIdentity');
      // Keep the old property name defined so the one-time location lookup is not repeated.
      program.__instanceSidTextureLocation = null;
    }
    if (program.__instanceSidDataTextureIndexLocation != null) {
      gl.uniform1i(program.__instanceSidDataTextureIndexLocation, this.__dataTexture.instanceSidBaseVec4);
      program.__instanceSidDataTextureIndexValue = this.__dataTexture.instanceSidBaseVec4;
    }
    if (program.__instanceRemapDataTextureIndexLocation != null) {
      gl.uniform1i(program.__instanceRemapDataTextureIndexLocation, this.__dataTexture.instanceRemapBaseVec4);
      program.__instanceRemapDataTextureIndexValue = this.__dataTexture.instanceRemapBaseVec4;
    }
    if (program.__instanceRemapIdentityLocation != null) {
      gl.uniform1i(program.__instanceRemapIdentityLocation, this.__instanceRemapIdentity);
      program.__instanceRemapIdentityValue = this.__instanceRemapIdentity;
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
    if (this.__isUboUse()) {
      const glw = this.__engine.webglResourceRepository.currentWebGLContextWrapper;
      const alignedMaxUniformBlockSize = glw!.getAlignedMaxUniformBlockSize();
      const maxConventionBlocks = glw!.getMaxConventionUniformBlocks();
      const memoryManager = this.__engine.memoryManager;
      const buffer: Buffer | undefined = memoryManager.getBuffer(BufferUse.GPUInstanceData);
      if (this.__dataUBOUid === CGAPIResourceRepository.InvalidCGAPIResourceUid) {
        this.__dataUBOUid = this.__engine.webglResourceRepository.setupUniformBufferDataArea(
          new Float32Array(buffer!.getArrayBuffer())
        );
      } else {
        const array = new Float32Array(buffer!.getArrayBuffer());
        this.__engine.webglResourceRepository.updateUniformBuffer(
          this.__dataUBOUid,
          array,
          0,
          (alignedMaxUniformBlockSize * maxConventionBlocks) / 4 // (4 bytes unit)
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
  private __isUboUse() {
    return (
      this.__engine.webglResourceRepository.currentWebGLContextWrapper!.isWebGL2 && this.__engine.config.isUboEnabled
    );
  }

  /**
   * Keeps the data-texture base indices of the instance tables in sync with the
   * current texture layout. The indices change when the data texture is recreated
   * (e.g. the instance slot capacity grew) while the same program stays bound.
   */
  setInstanceSidDataTextureIndices(gl: WebGL2RenderingContext, shaderProgram: WebGLProgram): void {
    const program = shaderProgram as any;
    if (program.__instanceSidDataTextureIndexLocation == null) {
      return;
    }
    const sidBase = this.__dataTexture.instanceSidBaseVec4;
    if (program.__instanceSidDataTextureIndexValue !== sidBase) {
      gl.uniform1i(program.__instanceSidDataTextureIndexLocation, sidBase);
      program.__instanceSidDataTextureIndexValue = sidBase;
    }
    const remapBase = this.__dataTexture.instanceRemapBaseVec4;
    if (program.__instanceRemapDataTextureIndexValue !== remapBase) {
      gl.uniform1i(program.__instanceRemapDataTextureIndexLocation, remapBase);
      program.__instanceRemapDataTextureIndexValue = remapBase;
    }
  }

  /**
   * Keeps the remap-identity uniform in sync with the current render pass. The culling
   * state can change between passes while the same shader program stays bound, so this
   * is checked before every draw (a cheap property comparison when unchanged).
   */
  setInstanceRemapIdentity(gl: WebGL2RenderingContext, shaderProgram: WebGLProgram): void {
    const program = shaderProgram as any;
    if (program.__instanceRemapIdentityLocation == null) {
      return;
    }
    const identity = this.__instanceRemapIdentity;
    if (program.__instanceRemapIdentityValue === identity) {
      return;
    }
    gl.uniform1i(program.__instanceRemapIdentityLocation, identity);
    program.__instanceRemapIdentityValue = identity;
  }
}
