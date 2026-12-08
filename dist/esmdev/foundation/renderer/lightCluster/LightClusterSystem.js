// src/foundation/renderer/lightCluster/LightClusterSystem.ts
import { CameraComponent } from "../../components/Camera/CameraComponent.js";
import { LightComponent } from "../../components/Light/LightComponent.js";
import { BufferUse } from "../../definitions/BufferUse.js";
import { RenderBackend } from "../../definitions/RenderBackend.js";
import { Logger } from "../../misc/Logger.js";
import {
  buildLightClustersOnCpu,
  computeLightBoundingSphere,
  createLightClusterBuildScratch,
  writeLightClusterViewHeader
} from "./LightClusterBuilder.js";
import {
  getLightClusterViewLayout,
  getLightListCapacity,
  LightClusterLayout,
  packLightEntry
} from "./LightClusterLayout.js";
var MaxPackableShadowSlot = 254;
var LightClusterSystem = class {
  constructor(engine) {
    this.az = 0;
    this.mz = -1;
    /** The ambient sum of the current frame, collected by __collectLights(). */
    this.cz = new Float64Array(3);
    this.Fy = 0;
    // The light lists of the current and the previous frame (for change detection)
    this.Ry = new Float64Array(0);
    this.Sy = new Float64Array(0);
    this.Oy = new Float64Array(0);
    this.Ty = new Float64Array(0);
    this.Uy = new Float64Array(0);
    this.Vy = 0;
    this.dz = 0;
    this.Iy = 0;
    /** The number of local lights that emit light (counted for Config.clusteredForwardMinLocalLightNumber). */
    this.ez = 0;
    this.fz = -1;
    this.gz = -1;
    this.xz = -1;
    this.Jy = [];
    /** The camera component SID of each view slot (-1: free). */
    this.Gy = [];
    /** Whether each view slot holds valid clusters for its camera, the current lights and the matrices below. */
    this.Ky = [];
    /** The view and projection matrices each view slot was built with. */
    this.hz = new Float32Array(0);
    /** The cameras whose `lightClusterViewInfo` currently points to a view region. */
    this.Py = /* @__PURE__ */ new Set();
    this.iz = false;
    this.jz = false;
    /** The order of the local lights of the view being built, sorted by view depth when the number of lights is large. */
    this.nz = [];
    this.kz = new Float64Array(0);
    this.Wy = new Float64Array(0);
    this.Xy = new Float64Array(0);
    this.lz = new Uint32Array(0);
    /** The GPU build inputs (sorted spheres, entries and slice ranges) of the views, stored per view slot. */
    this.Yy = new Float32Array(0);
    this.Ly = 0;
    this.My = [];
    /** The number of local lights of the view built in each slot. */
    this.Zy = [];
    /**
     * The byte ranges (in the GPU instance data) of the cluster tables and light index lists of the views. They are
     * large and written by this system or the compute shaders, so the generic upload of the GPU instance data skips them.
     */
    this._y = [];
    /** The byte ranges built on the CPU since the last upload, which the rendering strategy uploads separately. */
    this.$y = [];
    /** The data of `u_lightClusterView` of the WebGL2 shaders (7 vec4). */
    this.oz = new Float32Array(LightClusterLayout.viewHeaderVec4Count * 4 + 4);
    this.c = engine;
  }
  /**
   * Incremented whenever this system writes to the GPU instance data.
   */
  get dataVersion() {
    return this.az;
  }
  /**
   * Whether the cluster tables are built by WebGPU compute shaders instead of the CPU.
   */
  get isGpuBuild() {
    return this.c.config.clusteredForwardBuildMode === "auto" && this.c.engineState.currentRenderBackend === RenderBackend.WebGPU;
  }
  /**
   * The parameters of the views to build on the GPU, or undefined when nothing has to be built on the GPU.
   *
   * @internal
   */
  _getGpuBuildParams() {
    if (!this.isGpuBuild || this.My.length === 0 || this.Hy == null) {
      return void 0;
    }
    return {
      views: this.My,
      data: this.Yy,
      dataStride: this.Ly,
      localCapacity: this.Fy,
      layout: this.Hy
    };
  }
  /**
   * The byte ranges of the GPU instance data that the generic upload must skip, sorted by the start.
   * The ranges are uploaded by `_takeDirtyByteRanges` (CPU build) or written by the compute shaders (GPU build).
   *
   * @internal
   */
  _getExcludedByteRanges() {
    return this._y;
  }
  /**
   * Returns the byte ranges of the GPU instance data built on the CPU since the last call, and clears them.
   * The rendering strategy uploads them after the generic upload.
   *
   * @internal
   */
  _takeDirtyByteRanges() {
    const ranges = this.$y;
    this.$y = [];
    return ranges;
  }
  /**
   * Returns the data of the `u_lightClusterView` uniform of the WebGL2 shaders for a camera: the view header
   * (6 vec4) and (vec4 index of the view, 0, 0, 0), or a view index of -1 when the camera has no light clusters.
   * The returned array is reused.
   *
   * @internal
   */
  _getViewUniformData(cameraSid) {
    const data = this.oz;
    const headerLength = LightClusterLayout.viewHeaderVec4Count * 4;
    const slot = cameraSid >= 0 ? this.Gy.indexOf(cameraSid) : -1;
    const region = slot >= 0 ? this.Jy[slot] : void 0;
    if (region == null || !this.Py.has(cameraSid)) {
      data.fill(0);
      data[headerLength] = -1;
      return data;
    }
    data.set(region.array.subarray(0, headerLength));
    data[headerLength] = region.vec4Base;
    return data;
  }
  /**
   * Updates the light lists for the render passes of this frame.
   * This must be called after the Logic stage (the light and camera data are final) and before the strategy
   * uploads the GPU instance data.
   *
   * @param expressions - The expressions rendered in this frame
   */
  update(expressions) {
    if (!this.pz()) {
      return;
    }
    let isChanged = this.qz();
    const isLightsChanged = isChanged;
    const isAmbientChanged = this.rz();
    const config = this.c.config;
    const isGpuBuild = this.isGpuBuild;
    const maxViewNumber = Math.max(0, Math.floor(config.clusteredForwardMaxViewNumber));
    const minLocalLightNumber = Math.max(1, Math.floor(config.clusteredForwardMinLocalLightNumber));
    const cameraSids = config.isClusteredForwardEnabled && this.ez >= minLocalLightNumber && maxViewNumber > 0 && !this.iz ? this.sz(expressions) : [];
    if (isLightsChanged) {
      this.tz();
      isChanged = true;
    }
    this.My.length = 0;
    isChanged = this.uz(cameraSids, maxViewNumber, isLightsChanged, isGpuBuild) || isChanged;
    if (isChanged || isAmbientChanged) {
      this.az++;
    }
  }
  pz() {
    if (this.Ny != null) {
      return true;
    }
    const engine = this.c;
    const value = engine.globalDataRepository.getValue("clusteredLightData", 0);
    if (value == null) {
      return false;
    }
    const ambientValue = engine.globalDataRepository.getValue("ambientLightIntensity", 0);
    if (ambientValue == null) {
      return false;
    }
    this.Ny = value._v;
    this.bz = ambientValue._v;
    this.mz = engine.globalDataRepository.getLocationOffsetOfProperty("clusteredLightData");
    const config = engine.config;
    this.Fy = Math.min(
      getLightListCapacity(config.maxLightListLength),
      (this.Ny.length / 4 - LightClusterLayout.globalHeaderVec4Count) * 4
    );
    this.Ry = new Float64Array(this.Fy);
    this.Sy = new Float64Array(this.Fy);
    this.Oy = new Float64Array(this.Fy * 4);
    this.Ty = new Float64Array(this.Fy * 4);
    this.Uy = new Float64Array(this.Fy);
    this.Hy = getLightClusterViewLayout(
      config.clusteredForwardGridSize,
      config.clusteredForwardLightCapacityPerCluster
    );
    this.kz = new Float64Array(this.Fy);
    this.Wy = new Float64Array(this.Fy * 4);
    this.Xy = new Float64Array(this.Fy);
    this.lz = new Uint32Array(this.Hy.gridZ * 2);
    const maxViewNumber = Math.max(0, Math.floor(config.clusteredForwardMaxViewNumber));
    this.Ly = this.Fy * 5 + this.Hy.gridZ * 2;
    this.Yy = new Float32Array(maxViewNumber * this.Ly);
    this.Gy = new Array(maxViewNumber).fill(-1);
    this.Ky = new Array(maxViewNumber).fill(false);
    this.Zy = new Array(maxViewNumber).fill(0);
    this.hz = new Float32Array(maxViewNumber * 32);
    this.Jy = new Array(maxViewNumber).fill(void 0);
    return true;
  }
  /**
   * Collects the enabled lights into the all-light list and the local light spheres.
   * @returns true if the lists changed since the previous frame
   */
  qz() {
    const lightComponents = this.c.componentRepository._getComponents(LightComponent);
    const capacity = this.Fy;
    const entries = this.Ry;
    const spheres = this.Oy;
    const localEntries = this.Uy;
    const maxShadowSlot = Math.min(this.c.config.maxLightNumber - 1, MaxPackableShadowSlot);
    let globalCount = 0;
    let localCount = 0;
    let emittingLocalCount = 0;
    let isCapacityExceeded = false;
    const ambientSum = this.cz;
    ambientSum[0] = 0;
    ambientSum[1] = 0;
    ambientSum[2] = 0;
    if (lightComponents != null) {
      for (let sid = 0; sid < lightComponents.length; sid++) {
        const light = lightComponents[sid];
        if (light == null || !light._isAlive) {
          continue;
        }
        const property = light._lightPropertyForGpu._v;
        const typeValue = property[0];
        if (typeValue < -0.5) {
          continue;
        }
        if (typeValue > 2.5) {
          const intensity = light._lightIntensityForGpu._v;
          ambientSum[0] += intensity[0];
          ambientSum[1] += intensity[1];
          ambientSum[2] += intensity[2];
          continue;
        }
        if (globalCount + localCount >= capacity || light.componentSID >= LightClusterLayout.entryRadix) {
          isCapacityExceeded = true;
          continue;
        }
        const shadowSlot = light._shadowSlot;
        const entry = packLightEntry(
          light.componentSID,
          shadowSlot >= 0 && shadowSlot <= maxShadowSlot ? shadowSlot : -1
        );
        const radius = computeLightBoundingSphere(
          typeValue,
          light._lightPositionForGpu._v,
          light._lightDirectionForGpu._v,
          property[1],
          property[3],
          spheres,
          localCount * 4
        );
        if (radius < 0) {
          entries[globalCount++] = entry;
        } else {
          localEntries[localCount++] = entry;
          const intensity = light._lightIntensityForGpu._v;
          if (intensity[0] > 0 || intensity[1] > 0 || intensity[2] > 0) {
            emittingLocalCount++;
          }
        }
      }
    }
    if (isCapacityExceeded && !this.jz) {
      Logger.default.warn(
        `LightClusterSystem: The number of enabled lights exceeds Config.maxLightListLength (${capacity}). The other lights are ignored.`
      );
      this.jz = true;
    }
    entries.set(localEntries.subarray(0, localCount), globalCount);
    const allCount = globalCount + localCount;
    this.Vy = allCount;
    this.dz = globalCount;
    this.Iy = localCount;
    this.ez = emittingLocalCount;
    let isChanged = allCount !== this.fz || globalCount !== this.gz;
    if (!isChanged) {
      for (let i = 0; i < allCount; i++) {
        if (entries[i] !== this.Sy[i]) {
          isChanged = true;
          break;
        }
      }
    }
    if (!isChanged) {
      for (let i = 0; i < localCount * 4; i++) {
        if (spheres[i] !== this.Ty[i]) {
          isChanged = true;
          break;
        }
      }
    }
    if (isChanged) {
      this.Sy.set(entries.subarray(0, allCount));
      this.Ty.set(spheres.subarray(0, localCount * 4));
      this.fz = allCount;
      this.gz = globalCount;
    }
    return isChanged;
  }
  /**
   * Writes the sum of the ambient lights (collected by __collectLights) into the `ambientLightIntensity` global
   * property.
   * @returns true if the value changed
   */
  rz() {
    const data = this.bz;
    const sum = this.cz;
    const r = Math.fround(sum[0]);
    const g = Math.fround(sum[1]);
    const b = Math.fround(sum[2]);
    if (data[0] === r && data[1] === g && data[2] === b) {
      return false;
    }
    data[0] = r;
    data[1] = g;
    data[2] = b;
    return true;
  }
  /**
   * Writes the all-light list into the `clusteredLightData` global property.
   *
   * The layout is documented in LightClusterLayout.ts: (allCount, globalCount, localCount, sphereBase) followed by
   * the entries, 4 per vec4. The shaders read the counts from the header: `globalCount` is how many entries they
   * read from the all-light list, and the rest of the list of a clustered fragment comes from the view region.
   */
  tz() {
    const data = this.Ny;
    data[0] = this.Vy;
    data[1] = this.dz;
    data[2] = this.Iy;
    data[3] = -1;
    const offset = LightClusterLayout.globalHeaderVec4Count * 4;
    data.set(this.Ry.subarray(0, this.Vy), offset);
  }
  /**
   * Lists the cameras of the render passes that may draw lit materials, in the order of the render passes.
   * The rules are the same as the camera selection of the rendering strategies.
   */
  sz(expressions) {
    const engine = this.c;
    const webXRSystem = engine._webXRSystemIfEnabled;
    const cameraSids = [];
    const add = (sid) => {
      if (sid >= 0 && !cameraSids.includes(sid)) {
        cameraSids.push(sid);
      }
    };
    for (const expression of expressions) {
      for (const renderPass of expression.renderPasses) {
        if (renderPass.isBufferLessRenderingMode() || renderPass.material != null) {
          continue;
        }
        if ((webXRSystem == null ? void 0 : webXRSystem.isWebXRMode) && renderPass.isVrRendering) {
          if (!webXRSystem.isMultiView()) {
            add(webXRSystem._getCameraComponentSIDAt(0));
            add(webXRSystem._getCameraComponentSIDAt(1));
          }
          continue;
        }
        let cameraComponent = renderPass.cameraComponent;
        if (cameraComponent == null) {
          cameraComponent = engine.componentRepository.getComponent(
            CameraComponent,
            CameraComponent.getCurrent(engine)
          );
        }
        if (cameraComponent == null || cameraComponent.isSyncToLight) {
          continue;
        }
        add(cameraComponent.componentSID);
      }
    }
    return cameraSids;
  }
  /**
   * Assigns the view slots to the cameras, builds the views whose inputs changed and updates the
   * `lightClusterViewInfo` of the cameras.
   * @returns true if anything was written
   */
  uz(cameraSids, maxViewNumber, isLightsChanged, isGpuBuild) {
    var _a, _b;
    const engine = this.c;
    const layout = this.Hy;
    let isChanged = false;
    const newSlotCameraSids = new Array(maxViewNumber).fill(-1);
    for (const sid of cameraSids) {
      const slot = this.Gy.indexOf(sid);
      if (slot >= 0) {
        newSlotCameraSids[slot] = sid;
      }
    }
    for (const sid of cameraSids) {
      if (newSlotCameraSids.includes(sid)) {
        continue;
      }
      const slot = newSlotCameraSids.indexOf(-1);
      if (slot < 0) {
        break;
      }
      newSlotCameraSids[slot] = sid;
    }
    for (const sid of Array.from(this.Py)) {
      if (!newSlotCameraSids.includes(sid)) {
        const camera = engine.componentRepository.getComponent(CameraComponent, sid);
        if (camera != null && camera._lightClusterViewInfoForGpu._v[0] !== -1) {
          camera._lightClusterViewInfoForGpu._v[0] = -1;
          isChanged = true;
        }
        this.Py.delete(sid);
      }
    }
    for (let slot = 0; slot < maxViewNumber; slot++) {
      const sid = newSlotCameraSids[slot];
      if (sid !== this.Gy[slot]) {
        this.Gy[slot] = sid;
        this.Ky[slot] = false;
      }
      if (sid < 0) {
        continue;
      }
      const camera = engine.componentRepository.getComponent(CameraComponent, sid);
      if (camera == null) {
        this.Gy[slot] = -1;
        continue;
      }
      let region = this.Jy[slot];
      if (region == null) {
        region = this.vz(layout.viewVec4Count);
        if (region == null) {
          this.Gy[slot] = -1;
          continue;
        }
        this.Jy[slot] = region;
        const start = (region.vec4Base + LightClusterLayout.viewHeaderVec4Count) * 16;
        this._y.push([start, (region.vec4Base + layout.viewVec4Count) * 16]);
        this._y.sort((a, b) => a[0] - b[0]);
      }
      const viewMatrix = camera.viewMatrix._v;
      const projectionMatrix = camera._projectionMatrixForGpu._v;
      const matrices = this.hz;
      const matrixOffset = slot * 32;
      let isMatrixChanged = false;
      for (let i = 0; i < 16; i++) {
        if (matrices[matrixOffset + i] !== viewMatrix[i] || matrices[matrixOffset + 16 + i] !== projectionMatrix[i]) {
          isMatrixChanged = true;
          break;
        }
      }
      if (isLightsChanged || isMatrixChanged || !this.Ky[slot]) {
        matrices.set(viewMatrix, matrixOffset);
        matrices.set(projectionMatrix, matrixOffset + 16);
        writeLightClusterViewHeader(
          region.array,
          0,
          viewMatrix,
          projectionMatrix,
          this.Oy,
          this.Iy,
          layout,
          camera.zNear,
          camera.zFar
        );
        this.wz(region.array, slot, isGpuBuild, layout);
        this.Zy[slot] = this.Iy;
        if (!isGpuBuild) {
          (_b = this[_a = "Qy"]) != null ? _b : this[_a] = createLightClusterBuildScratch(layout);
          buildLightClustersOnCpu(
            region.array,
            0,
            layout,
            this.Wy,
            this.Xy,
            this.Iy,
            this.Qy
          );
          const start = (region.vec4Base + LightClusterLayout.viewHeaderVec4Count) * 16;
          const usedVec4Count = layout.tableVec4Count + this.Qy.usedIndexVec4Count;
          this.$y.push([start, start + usedVec4Count * 16]);
        }
        this.Ky[slot] = true;
        isChanged = true;
      }
      const viewInfo = camera._lightClusterViewInfoForGpu._v;
      if (viewInfo[0] !== region.vec4Base) {
        viewInfo[0] = region.vec4Base;
        isChanged = true;
      }
      this.Py.add(sid);
    }
    this.My.length = 0;
    if (isGpuBuild) {
      for (let slot = 0; slot < maxViewNumber; slot++) {
        const region = this.Jy[slot];
        if (this.Ky[slot] && region != null && this.Gy[slot] >= 0) {
          this.My.push({
            viewVec4Base: region.vec4Base,
            localCount: this.Zy[slot],
            dataOffset: slot * this.Ly
          });
        }
      }
    }
    return isChanged;
  }
  /**
   * Prepares the light order and the Z slice ranges of a view for the builders.
   *
   * The lights are sorted by their view depth when there are more local lights than the capacity of a cluster, so
   * that a cluster which is full keeps its nearest lights. Otherwise the light component SID order is kept (no
   * cluster can be full), which keeps the result identical to a build without a capacity.
   *
   * For the GPU build, the sorted spheres, entries and ranges are copied to the GPU build data of the view.
   */
  wz(header, slot, isGpuBuild, layout) {
    const localCount = this.Iy;
    const capacity = layout.clusterLightCapacity;
    const gridZ = layout.gridZ;
    const spheres = this.Oy;
    const localEntries = this.Uy;
    const sortedSpheres = this.Wy;
    const sortedEntries = this.Xy;
    const ranges = this.lz;
    if (localCount <= capacity) {
      sortedSpheres.set(spheres.subarray(0, localCount * 4));
      sortedEntries.set(localEntries.subarray(0, localCount));
      for (let z = 0; z < gridZ; z++) {
        ranges[z * 2] = 0;
        ranges[z * 2 + 1] = localCount;
      }
    } else {
      const depths = this.kz;
      const order = this.nz;
      order.length = localCount;
      const dx = header[12];
      const dy = header[13];
      const dz = header[14];
      const dw = header[15];
      for (let i = 0; i < localCount; i++) {
        depths[i] = dx * spheres[i * 4] + dy * spheres[i * 4 + 1] + dz * spheres[i * 4 + 2] + dw;
        order[i] = i;
      }
      order.sort((a, b) => depths[a] - depths[b]);
      for (let k = 0; k < localCount; k++) {
        const src = order[k];
        sortedSpheres[k * 4] = spheres[src * 4];
        sortedSpheres[k * 4 + 1] = spheres[src * 4 + 1];
        sortedSpheres[k * 4 + 2] = spheres[src * 4 + 2];
        sortedSpheres[k * 4 + 3] = spheres[src * 4 + 3];
        sortedEntries[k] = localEntries[src];
      }
      const sliceScale = header[20];
      const sliceBias = header[21];
      for (let z = 0; z < gridZ; z++) {
        const sliceNear = z === 0 ? Number.NEGATIVE_INFINITY : Math.exp((z - sliceBias) / sliceScale);
        const sliceFar = z === gridZ - 1 ? Number.POSITIVE_INFINITY : Math.exp((z + 1 - sliceBias) / sliceScale);
        let start = localCount;
        let end = 0;
        for (let k = 0; k < localCount; k++) {
          const src = order[k];
          const d = depths[src];
          const r = spheres[src * 4 + 3];
          if (d + r >= sliceNear && d - r <= sliceFar) {
            if (k < start) start = k;
            if (k + 1 > end) end = k + 1;
          }
        }
        if (start >= end) {
          start = 0;
          end = 0;
        }
        ranges[z * 2] = start;
        ranges[z * 2 + 1] = end;
      }
    }
    if (isGpuBuild) {
      const dataOffset = slot * this.Ly;
      const localCapacity = this.Fy;
      const data = this.Yy;
      data.set(sortedSpheres.subarray(0, localCount * 4), dataOffset);
      data.set(sortedEntries.subarray(0, localCount), dataOffset + localCapacity * 4);
      const rangeBase = dataOffset + localCapacity * 5;
      for (let i = 0; i < gridZ * 2; i++) {
        data[rangeBase + i] = ranges[i];
      }
    }
  }
  /**
   * Allocates a region in the GPU instance data. Returns undefined (and disables the clusters) when it fails.
   *
   * The region is ordinary GPU instance data: the WebGL2 data texture / the WebGPU storage buffer. That is why the
   * shaders can read the table with the same `fetchElement` / `get_clusteredLightData` accessor as any other data,
   * and why the strategies have to skip it in the generic upload (see `_getExcludedByteRanges`).
   */
  vz(vec4Count) {
    const memoryManager = this.c.memoryManager;
    const byteLength = vec4Count * 16;
    const layerCount = this.c.config.bufferSizeDivisionRatiosForGPUInstanceDataUsage.length;
    for (let layer = 0; layer < layerCount; layer++) {
      const buffer = memoryManager.createOrGetBuffer(BufferUse.GPUInstanceData, layer);
      if (buffer.byteLength - buffer.takenSizeInByte < byteLength) {
        continue;
      }
      const bufferViewResult = buffer.takeBufferView({ byteLengthToNeed: byteLength, byteStride: 0 });
      if (bufferViewResult.isErr()) {
        continue;
      }
      const bufferView = bufferViewResult.get();
      const byteOffset = memoryManager.getByteOffsetOfExistingBuffers(BufferUse.GPUInstanceData, buffer.indexOfTheBufferUsage) + bufferView.byteOffsetInBuffer;
      const array = new Float32Array(
        buffer.getArrayBuffer(),
        bufferView.byteOffsetInRawArrayBufferOfBuffer,
        vec4Count * 4
      );
      array.fill(0);
      return { array, vec4Base: byteOffset / 16 };
    }
    Logger.default.warn("LightClusterSystem: Failed to allocate the light cluster data. All lights are evaluated.");
    this.iz = true;
    return void 0;
  }
};
export {
  LightClusterSystem
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vcmVuZGVyZXIvbGlnaHRDbHVzdGVyL0xpZ2h0Q2x1c3RlclN5c3RlbS50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHsgQ2FtZXJhQ29tcG9uZW50IH0gZnJvbSAnLi4vLi4vY29tcG9uZW50cy9DYW1lcmEvQ2FtZXJhQ29tcG9uZW50JztcbmltcG9ydCB7IExpZ2h0Q29tcG9uZW50IH0gZnJvbSAnLi4vLi4vY29tcG9uZW50cy9MaWdodC9MaWdodENvbXBvbmVudCc7XG5pbXBvcnQgeyBCdWZmZXJVc2UgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9CdWZmZXJVc2UnO1xuaW1wb3J0IHsgUmVuZGVyQmFja2VuZCB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1JlbmRlckJhY2tlbmQnO1xuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vLi4vbWlzYy9Mb2dnZXInO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB0eXBlIHsgRXhwcmVzc2lvbiB9IGZyb20gJy4uL0V4cHJlc3Npb24nO1xuaW1wb3J0IHtcbiAgYnVpbGRMaWdodENsdXN0ZXJzT25DcHUsXG4gIGNvbXB1dGVMaWdodEJvdW5kaW5nU3BoZXJlLFxuICBjcmVhdGVMaWdodENsdXN0ZXJCdWlsZFNjcmF0Y2gsXG4gIHR5cGUgTGlnaHRDbHVzdGVyQnVpbGRTY3JhdGNoLFxuICB3cml0ZUxpZ2h0Q2x1c3RlclZpZXdIZWFkZXIsXG59IGZyb20gJy4vTGlnaHRDbHVzdGVyQnVpbGRlcic7XG5pbXBvcnQge1xuICBnZXRMaWdodENsdXN0ZXJWaWV3TGF5b3V0LFxuICBnZXRMaWdodExpc3RDYXBhY2l0eSxcbiAgTGlnaHRDbHVzdGVyTGF5b3V0LFxuICB0eXBlIExpZ2h0Q2x1c3RlclZpZXdMYXlvdXQsXG4gIHBhY2tMaWdodEVudHJ5LFxufSBmcm9tICcuL0xpZ2h0Q2x1c3RlckxheW91dCc7XG5cbi8qKiBBIHJlZ2lvbiBvZiB0aGUgR1BVIGluc3RhbmNlIGRhdGEgb3duZWQgYnkgdGhlIGxpZ2h0IGNsdXN0ZXIgc3lzdGVtLiAqL1xudHlwZSBHcHVEYXRhUmVnaW9uID0ge1xuICAvKiogVGhlIENQVSBtZW1vcnkgb2YgdGhlIHJlZ2lvbiAodXBsb2FkZWQgdG8gdGhlIEdQVSB3aXRoIHRoZSBvdGhlciBHUFUgaW5zdGFuY2UgZGF0YSkuICovXG4gIGFycmF5OiBGbG9hdDMyQXJyYXk7XG4gIC8qKiBUaGUgdmVjNCBpbmRleCBvZiB0aGUgcmVnaW9uIGluIHRoZSBHUFUgaW5zdGFuY2UgZGF0YS4gKi9cbiAgdmVjNEJhc2U6IG51bWJlcjtcbn07XG5cbi8qKlxuICogVGhlIHBhcmFtZXRlcnMgb2YgdGhlIGxpZ2h0IGNsdXN0ZXIgYnVpbGQgb24gdGhlIEdQVSAoV2ViR1BVIGNvbXB1dGUgc2hhZGVycykuXG4gKlxuICogQGludGVybmFsXG4gKi9cbmV4cG9ydCB0eXBlIExpZ2h0Q2x1c3RlckdwdUJ1aWxkVmlldyA9IHtcbiAgLyoqIFRoZSB2ZWM0IGluZGV4IG9mIHRoZSB2aWV3IHJlZ2lvbiB0byBidWlsZC4gKi9cbiAgdmlld1ZlYzRCYXNlOiBudW1iZXI7XG4gIC8qKiBUaGUgbnVtYmVyIG9mIGxvY2FsIGxpZ2h0cyBvZiB0aGUgdmlldy4gKi9cbiAgbG9jYWxDb3VudDogbnVtYmVyO1xuICAvKiogVGhlIGZsb2F0IG9mZnNldCBvZiB0aGUgdmlldyBpbiBgZGF0YWAuICovXG4gIGRhdGFPZmZzZXQ6IG51bWJlcjtcbn07XG5cbmV4cG9ydCB0eXBlIExpZ2h0Q2x1c3RlckdwdUJ1aWxkUGFyYW1zID0ge1xuICB2aWV3czogcmVhZG9ubHkgTGlnaHRDbHVzdGVyR3B1QnVpbGRWaWV3W107XG4gIC8qKiBUaGUgc29ydGVkIGxpZ2h0IHNwaGVyZXMsIGVudHJpZXMgYW5kIFogc2xpY2UgcmFuZ2VzIG9mIHRoZSB2aWV3cywgYGRhdGFTdHJpZGVgIGZsb2F0cyBwZXIgdmlldy4gKi9cbiAgZGF0YTogRmxvYXQzMkFycmF5O1xuICBkYXRhU3RyaWRlOiBudW1iZXI7XG4gIC8qKiBUaGUgbWF4aW11bSBudW1iZXIgb2YgbG9jYWwgbGlnaHRzIHN0b3JlZCBpbiB0aGUgYnVpbGQgZGF0YSBvZiBhIHZpZXcuICovXG4gIGxvY2FsQ2FwYWNpdHk6IG51bWJlcjtcbiAgbGF5b3V0OiBMaWdodENsdXN0ZXJWaWV3TGF5b3V0O1xufTtcblxuLyoqIFRoZSBtYXhpbXVtIHNoYWRvdyBzbG90IHRoYXQgY2FuIGJlIHBhY2tlZCBpbnRvIGEgbGlnaHQgZW50cnkgZXhhY3RseSAoZW50cmllcyBtdXN0IHN0YXkgYmVsb3cgMl4yNCkuICovXG5jb25zdCBNYXhQYWNrYWJsZVNoYWRvd1Nsb3QgPSAyNTQ7XG5cbi8qKlxuICogQnVpbGRzIHRoZSBsaWdodCBsaXN0cyBvZiBDbHVzdGVyZWQgRm9yd2FyZCByZW5kZXJpbmcgb25jZSBwZXIgZnJhbWUuXG4gKlxuICogLSBFdmVyeSBlbmFibGVkIGxpZ2h0IGlzIHdyaXR0ZW4gdG8gdGhlIGFsbC1saWdodCBsaXN0IG9mIHRoZSBgY2x1c3RlcmVkTGlnaHREYXRhYCBnbG9iYWwgcHJvcGVydHlcbiAqICAgKGxpZ2h0cyB0aGF0IGNhbiBub3QgYmUgY3VsbGVkIGZpcnN0LCB0aGVuIHRoZSBsb2NhbCBsaWdodHMsIGVhY2ggc29ydGVkIGJ5IHRoZSBjb21wb25lbnQgU0lEKS5cbiAqICAgQW1iaWVudCBsaWdodHMgYXJlIHRoZSBleGNlcHRpb246IHRoZWlyIChjb2xvciAqIGludGVuc2l0eSkgaXMgc3VtbWVkIGludG8gdGhlIGBhbWJpZW50TGlnaHRJbnRlbnNpdHlgXG4gKiAgIGdsb2JhbCBwcm9wZXJ0eSwgd2hpY2ggdGhlIHNoYWRlcnMgYWRkIG9uY2UgcGVyIGZyYWdtZW50LlxuICogLSBGb3IgZWFjaCBjYW1lcmEgdXNlZCBieSB0aGUgcmVuZGVyIHBhc3NlcyBvZiB0aGUgZnJhbWUgKHVwIHRvIGBDb25maWcuY2x1c3RlcmVkRm9yd2FyZE1heFZpZXdOdW1iZXJgKSxcbiAqICAgYSB2aWV3IHJlZ2lvbiB3aXRoIHRoZSBjbHVzdGVyIGdyaWQgaXMgYnVpbHQgd2hlbiB0aGVyZSBhcmUgbG9jYWwgbGlnaHRzLCBhbmQgdGhlIGNhbWVyYSdzXG4gKiAgIGBsaWdodENsdXN0ZXJWaWV3SW5mb2AgcG9pbnRzIHRvIGl0LiBPdGhlciBjYW1lcmFzIHVzZSB0aGUgYWxsLWxpZ2h0IGxpc3QuXG4gKlxuICogVGhlIGxpZ2h0IGRhdGEgaXMgcmVhZCBmcm9tIHRoZSBHUFUgaW5zdGFuY2UgZGF0YSBvZiB0aGUgbGlnaHQgY29tcG9uZW50cyAodGhlIHZhbHVlcyB0aGUgc2hhZGVycyBzZWUpLFxuICogc28gdGhlIGNsdXN0ZXJzIGFsd2F5cyBtYXRjaCB0aGUgbGlnaHRzIHRoZSBzaGFkZXJzIGV2YWx1YXRlLlxuICpcbiAqIFRoZSBkYXRhIGxpdmVzIGluIHRoZSBHUFUgaW5zdGFuY2UgZGF0YSwgc28gaXQgaXMgdXBsb2FkZWQgYnkgdGhlIHJlbmRlcmluZyBzdHJhdGVneS4gYGRhdGFWZXJzaW9uYCBjaGFuZ2VzXG4gKiB3aGVuZXZlciB0aGlzIHN5c3RlbSB3cml0ZXMgdGhlIGRhdGEsIGFuZCB0aGUgc3RyYXRlZ2llcyB1cGxvYWQgdGhlIGRhdGEgd2hlbiBpdCBjaGFuZ2VzLlxuICpcbiAqICMjIFJlYWRpbmcgZ3VpZGUgKHRoZSBvcmRlciBvZiB0aGUgY29kZSBiZWxvdylcbiAqIDEuIGB1cGRhdGUoKWAgaXMgdGhlIGZyYW1lIGVudHJ5IHBvaW50LCBjYWxsZWQgYnkgYEVuZ2luZWAgYWZ0ZXIgdGhlIExvZ2ljIHN0YWdlLlxuICogMi4gYF9fY29sbGVjdExpZ2h0cygpYCB0dXJucyB0aGUgbGlnaHQgY29tcG9uZW50cyBpbnRvIHRoZSBhbGwtbGlnaHQgbGlzdCAoYF9fZW50cmllc2ApIGFuZCB0aGUgbGlnaHQgc3BoZXJlc1xuICogICAgKGBfX3NwaGVyZXNgKSwgYW5kIGRldGVjdHMgd2hldGhlciBhbnl0aGluZyBjaGFuZ2VkIHNpbmNlIHRoZSBwcmV2aW91cyBmcmFtZS5cbiAqIDMuIGBfX3dyaXRlR2xvYmFsRGF0YSgpYCBwdWJsaXNoZXMgdGhlIGFsbC1saWdodCBsaXN0IGluIHRoZSBgY2x1c3RlcmVkTGlnaHREYXRhYCBnbG9iYWwgcHJvcGVydHkuXG4gKiA0LiBgX19jb2xsZWN0Q2FtZXJhcygpYCAvIGBfX2Fzc2lnblZpZXdzKClgIGNob29zZSB0aGUgY2FtZXJhcyB3aG9zZSBmcmFnbWVudHMgdXNlIGNsdXN0ZXJzLCBhbGxvY2F0ZSB0aGVpclxuICogICAgdmlldyByZWdpb25zIChoZWFkZXIgKyBjbHVzdGVyIHRhYmxlICsgbGlnaHQgaW5kZXggbGlzdCkgYW5kIGJ1aWxkIHRoZW0gKGBMaWdodENsdXN0ZXJCdWlsZGVyLnRzYCBvbiB0aGUgQ1BVLFxuICogICAgYFdlYkdwdUxpZ2h0Q2x1c3RlckJ1aWxkZXIudHNgIG9uIHRoZSBHUFUpLlxuICogNS4gVGhlIGZyYWdtZW50IHNoYWRlcnMgKGBvcHRpY2FsRGVmaW5pdGlvbi5nbHNsYCAvIGAud2dzbGAsIGBnZXRMaWdodExpc3RgKSBsb29rIHVwIHRoZSBjbHVzdGVyIG9mIGEgZnJhZ21lbnRcbiAqICAgIGFuZCByZWFkIGl0cyBsaWdodCBsaXN0LiBUaGUgbGF5b3V0IG9mIGJvdGggdGhlIGxpc3QgYW5kIHRoZSB2aWV3IHJlZ2lvbiBpcyBpbiBgTGlnaHRDbHVzdGVyTGF5b3V0LnRzYC5cbiAqL1xuZXhwb3J0IGNsYXNzIExpZ2h0Q2x1c3RlclN5c3RlbSB7XG4gIHByaXZhdGUgX19lbmdpbmU6IEVuZ2luZTtcbiAgcHJpdmF0ZSBfX2RhdGFWZXJzaW9uID0gMDtcblxuICBwcml2YXRlIF9fZ2xvYmFsRGF0YT86IEZsb2F0MzJBcnJheTtcbiAgcHJpdmF0ZSBfX2dsb2JhbERhdGFWZWM0QmFzZSA9IC0xO1xuICAvKiogVGhlIGBhbWJpZW50TGlnaHRJbnRlbnNpdHlgIGdsb2JhbCBwcm9wZXJ0eTogdGhlIHN1bSBvZiAoY29sb3IgKiBpbnRlbnNpdHkpIG9mIHRoZSBlbmFibGVkIGFtYmllbnQgbGlnaHRzLiAqL1xuICBwcml2YXRlIF9fYW1iaWVudERhdGE/OiBGbG9hdDMyQXJyYXk7XG4gIC8qKiBUaGUgYW1iaWVudCBzdW0gb2YgdGhlIGN1cnJlbnQgZnJhbWUsIGNvbGxlY3RlZCBieSBfX2NvbGxlY3RMaWdodHMoKS4gKi9cbiAgcHJpdmF0ZSBfX2FtYmllbnRTdW0gPSBuZXcgRmxvYXQ2NEFycmF5KDMpO1xuICBwcml2YXRlIF9fY2FwYWNpdHkgPSAwO1xuICBwcml2YXRlIF9fbGF5b3V0PzogTGlnaHRDbHVzdGVyVmlld0xheW91dDtcbiAgcHJpdmF0ZSBfX3NjcmF0Y2g/OiBMaWdodENsdXN0ZXJCdWlsZFNjcmF0Y2g7XG5cbiAgLy8gVGhlIGxpZ2h0IGxpc3RzIG9mIHRoZSBjdXJyZW50IGFuZCB0aGUgcHJldmlvdXMgZnJhbWUgKGZvciBjaGFuZ2UgZGV0ZWN0aW9uKVxuICBwcml2YXRlIF9fZW50cmllcyA9IG5ldyBGbG9hdDY0QXJyYXkoMCk7XG4gIHByaXZhdGUgX19wcmV2RW50cmllcyA9IG5ldyBGbG9hdDY0QXJyYXkoMCk7XG4gIHByaXZhdGUgX19zcGhlcmVzID0gbmV3IEZsb2F0NjRBcnJheSgwKTtcbiAgcHJpdmF0ZSBfX3ByZXZTcGhlcmVzID0gbmV3IEZsb2F0NjRBcnJheSgwKTtcbiAgcHJpdmF0ZSBfX2xvY2FsRW50cmllcyA9IG5ldyBGbG9hdDY0QXJyYXkoMCk7XG4gIHByaXZhdGUgX19hbGxDb3VudCA9IDA7XG4gIHByaXZhdGUgX19nbG9iYWxDb3VudCA9IDA7XG4gIHByaXZhdGUgX19sb2NhbENvdW50ID0gMDtcbiAgLyoqIFRoZSBudW1iZXIgb2YgbG9jYWwgbGlnaHRzIHRoYXQgZW1pdCBsaWdodCAoY291bnRlZCBmb3IgQ29uZmlnLmNsdXN0ZXJlZEZvcndhcmRNaW5Mb2NhbExpZ2h0TnVtYmVyKS4gKi9cbiAgcHJpdmF0ZSBfX2VtaXR0aW5nTG9jYWxDb3VudCA9IDA7XG4gIHByaXZhdGUgX19wcmV2QWxsQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX3ByZXZHbG9iYWxDb3VudCA9IC0xO1xuICBwcml2YXRlIF9fcHJldlNwaGVyZVZlYzRCYXNlID0gLTE7XG5cbiAgcHJpdmF0ZSBfX3ZpZXdSZWdpb25zOiAoR3B1RGF0YVJlZ2lvbiB8IHVuZGVmaW5lZClbXSA9IFtdO1xuICAvKiogVGhlIGNhbWVyYSBjb21wb25lbnQgU0lEIG9mIGVhY2ggdmlldyBzbG90ICgtMTogZnJlZSkuICovXG4gIHByaXZhdGUgX19zbG90Q2FtZXJhU2lkczogbnVtYmVyW10gPSBbXTtcbiAgLyoqIFdoZXRoZXIgZWFjaCB2aWV3IHNsb3QgaG9sZHMgdmFsaWQgY2x1c3RlcnMgZm9yIGl0cyBjYW1lcmEsIHRoZSBjdXJyZW50IGxpZ2h0cyBhbmQgdGhlIG1hdHJpY2VzIGJlbG93LiAqL1xuICBwcml2YXRlIF9fc2xvdFZhbGlkOiBib29sZWFuW10gPSBbXTtcbiAgLyoqIFRoZSB2aWV3IGFuZCBwcm9qZWN0aW9uIG1hdHJpY2VzIGVhY2ggdmlldyBzbG90IHdhcyBidWlsdCB3aXRoLiAqL1xuICBwcml2YXRlIF9fc2xvdE1hdHJpY2VzID0gbmV3IEZsb2F0MzJBcnJheSgwKTtcbiAgLyoqIFRoZSBjYW1lcmFzIHdob3NlIGBsaWdodENsdXN0ZXJWaWV3SW5mb2AgY3VycmVudGx5IHBvaW50cyB0byBhIHZpZXcgcmVnaW9uLiAqL1xuICBwcml2YXRlIF9fY2FtZXJhc1dpdGhWaWV3OiBTZXQ8bnVtYmVyPiA9IG5ldyBTZXQoKTtcbiAgcHJpdmF0ZSBfX2lzQWxsb2NhdGlvbkZhaWxlZCA9IGZhbHNlO1xuICBwcml2YXRlIF9faXNDYXBhY2l0eVdhcm5lZCA9IGZhbHNlO1xuXG4gIC8qKiBUaGUgb3JkZXIgb2YgdGhlIGxvY2FsIGxpZ2h0cyBvZiB0aGUgdmlldyBiZWluZyBidWlsdCwgc29ydGVkIGJ5IHZpZXcgZGVwdGggd2hlbiB0aGUgbnVtYmVyIG9mIGxpZ2h0cyBpcyBsYXJnZS4gKi9cbiAgcHJpdmF0ZSBfX3NvcnRPcmRlcjogbnVtYmVyW10gPSBbXTtcbiAgcHJpdmF0ZSBfX3NvcnREZXB0aHMgPSBuZXcgRmxvYXQ2NEFycmF5KDApO1xuICBwcml2YXRlIF9fc29ydGVkU3BoZXJlcyA9IG5ldyBGbG9hdDY0QXJyYXkoMCk7XG4gIHByaXZhdGUgX19zb3J0ZWRFbnRyaWVzID0gbmV3IEZsb2F0NjRBcnJheSgwKTtcbiAgcHJpdmF0ZSBfX3NsaWNlUmFuZ2VzID0gbmV3IFVpbnQzMkFycmF5KDApO1xuXG4gIC8qKiBUaGUgR1BVIGJ1aWxkIGlucHV0cyAoc29ydGVkIHNwaGVyZXMsIGVudHJpZXMgYW5kIHNsaWNlIHJhbmdlcykgb2YgdGhlIHZpZXdzLCBzdG9yZWQgcGVyIHZpZXcgc2xvdC4gKi9cbiAgcHJpdmF0ZSBfX2dwdUJ1aWxkRGF0YSA9IG5ldyBGbG9hdDMyQXJyYXkoMCk7XG4gIHByaXZhdGUgX19ncHVCdWlsZFN0cmlkZSA9IDA7XG4gIHByaXZhdGUgX19ncHVCdWlsZFZpZXdzOiBMaWdodENsdXN0ZXJHcHVCdWlsZFZpZXdbXSA9IFtdO1xuICAvKiogVGhlIG51bWJlciBvZiBsb2NhbCBsaWdodHMgb2YgdGhlIHZpZXcgYnVpbHQgaW4gZWFjaCBzbG90LiAqL1xuICBwcml2YXRlIF9fc2xvdExvY2FsQ291bnRzOiBudW1iZXJbXSA9IFtdO1xuICAvKipcbiAgICogVGhlIGJ5dGUgcmFuZ2VzIChpbiB0aGUgR1BVIGluc3RhbmNlIGRhdGEpIG9mIHRoZSBjbHVzdGVyIHRhYmxlcyBhbmQgbGlnaHQgaW5kZXggbGlzdHMgb2YgdGhlIHZpZXdzLiBUaGV5IGFyZVxuICAgKiBsYXJnZSBhbmQgd3JpdHRlbiBieSB0aGlzIHN5c3RlbSBvciB0aGUgY29tcHV0ZSBzaGFkZXJzLCBzbyB0aGUgZ2VuZXJpYyB1cGxvYWQgb2YgdGhlIEdQVSBpbnN0YW5jZSBkYXRhIHNraXBzIHRoZW0uXG4gICAqL1xuICBwcml2YXRlIF9fZXhjbHVkZWRCeXRlUmFuZ2VzOiBbbnVtYmVyLCBudW1iZXJdW10gPSBbXTtcbiAgLyoqIFRoZSBieXRlIHJhbmdlcyBidWlsdCBvbiB0aGUgQ1BVIHNpbmNlIHRoZSBsYXN0IHVwbG9hZCwgd2hpY2ggdGhlIHJlbmRlcmluZyBzdHJhdGVneSB1cGxvYWRzIHNlcGFyYXRlbHkuICovXG4gIHByaXZhdGUgX19kaXJ0eUJ5dGVSYW5nZXM6IFtudW1iZXIsIG51bWJlcl1bXSA9IFtdO1xuICAvKiogVGhlIGRhdGEgb2YgYHVfbGlnaHRDbHVzdGVyVmlld2Agb2YgdGhlIFdlYkdMMiBzaGFkZXJzICg3IHZlYzQpLiAqL1xuICBwcml2YXRlIF9fdmlld1VuaWZvcm1EYXRhID0gbmV3IEZsb2F0MzJBcnJheShMaWdodENsdXN0ZXJMYXlvdXQudmlld0hlYWRlclZlYzRDb3VudCAqIDQgKyA0KTtcblxuICBjb25zdHJ1Y3RvcihlbmdpbmU6IEVuZ2luZSkge1xuICAgIHRoaXMuX19lbmdpbmUgPSBlbmdpbmU7XG4gIH1cblxuICAvKipcbiAgICogSW5jcmVtZW50ZWQgd2hlbmV2ZXIgdGhpcyBzeXN0ZW0gd3JpdGVzIHRvIHRoZSBHUFUgaW5zdGFuY2UgZGF0YS5cbiAgICovXG4gIGdldCBkYXRhVmVyc2lvbigpIHtcbiAgICByZXR1cm4gdGhpcy5fX2RhdGFWZXJzaW9uO1xuICB9XG5cbiAgLyoqXG4gICAqIFdoZXRoZXIgdGhlIGNsdXN0ZXIgdGFibGVzIGFyZSBidWlsdCBieSBXZWJHUFUgY29tcHV0ZSBzaGFkZXJzIGluc3RlYWQgb2YgdGhlIENQVS5cbiAgICovXG4gIGdldCBpc0dwdUJ1aWxkKCkge1xuICAgIHJldHVybiAoXG4gICAgICB0aGlzLl9fZW5naW5lLmNvbmZpZy5jbHVzdGVyZWRGb3J3YXJkQnVpbGRNb2RlID09PSAnYXV0bycgJiZcbiAgICAgIHRoaXMuX19lbmdpbmUuZW5naW5lU3RhdGUuY3VycmVudFJlbmRlckJhY2tlbmQgPT09IFJlbmRlckJhY2tlbmQuV2ViR1BVXG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgcGFyYW1ldGVycyBvZiB0aGUgdmlld3MgdG8gYnVpbGQgb24gdGhlIEdQVSwgb3IgdW5kZWZpbmVkIHdoZW4gbm90aGluZyBoYXMgdG8gYmUgYnVpbHQgb24gdGhlIEdQVS5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBfZ2V0R3B1QnVpbGRQYXJhbXMoKTogTGlnaHRDbHVzdGVyR3B1QnVpbGRQYXJhbXMgfCB1bmRlZmluZWQge1xuICAgIGlmICghdGhpcy5pc0dwdUJ1aWxkIHx8IHRoaXMuX19ncHVCdWlsZFZpZXdzLmxlbmd0aCA9PT0gMCB8fCB0aGlzLl9fbGF5b3V0ID09IG51bGwpIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIHJldHVybiB7XG4gICAgICB2aWV3czogdGhpcy5fX2dwdUJ1aWxkVmlld3MsXG4gICAgICBkYXRhOiB0aGlzLl9fZ3B1QnVpbGREYXRhLFxuICAgICAgZGF0YVN0cmlkZTogdGhpcy5fX2dwdUJ1aWxkU3RyaWRlLFxuICAgICAgbG9jYWxDYXBhY2l0eTogdGhpcy5fX2NhcGFjaXR5LFxuICAgICAgbGF5b3V0OiB0aGlzLl9fbGF5b3V0LFxuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogVGhlIGJ5dGUgcmFuZ2VzIG9mIHRoZSBHUFUgaW5zdGFuY2UgZGF0YSB0aGF0IHRoZSBnZW5lcmljIHVwbG9hZCBtdXN0IHNraXAsIHNvcnRlZCBieSB0aGUgc3RhcnQuXG4gICAqIFRoZSByYW5nZXMgYXJlIHVwbG9hZGVkIGJ5IGBfdGFrZURpcnR5Qnl0ZVJhbmdlc2AgKENQVSBidWlsZCkgb3Igd3JpdHRlbiBieSB0aGUgY29tcHV0ZSBzaGFkZXJzIChHUFUgYnVpbGQpLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9nZXRFeGNsdWRlZEJ5dGVSYW5nZXMoKTogcmVhZG9ubHkgW251bWJlciwgbnVtYmVyXVtdIHtcbiAgICByZXR1cm4gdGhpcy5fX2V4Y2x1ZGVkQnl0ZVJhbmdlcztcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHRoZSBieXRlIHJhbmdlcyBvZiB0aGUgR1BVIGluc3RhbmNlIGRhdGEgYnVpbHQgb24gdGhlIENQVSBzaW5jZSB0aGUgbGFzdCBjYWxsLCBhbmQgY2xlYXJzIHRoZW0uXG4gICAqIFRoZSByZW5kZXJpbmcgc3RyYXRlZ3kgdXBsb2FkcyB0aGVtIGFmdGVyIHRoZSBnZW5lcmljIHVwbG9hZC5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBfdGFrZURpcnR5Qnl0ZVJhbmdlcygpOiBbbnVtYmVyLCBudW1iZXJdW10ge1xuICAgIGNvbnN0IHJhbmdlcyA9IHRoaXMuX19kaXJ0eUJ5dGVSYW5nZXM7XG4gICAgdGhpcy5fX2RpcnR5Qnl0ZVJhbmdlcyA9IFtdO1xuICAgIHJldHVybiByYW5nZXM7XG4gIH1cblxuICAvKipcbiAgICogUmV0dXJucyB0aGUgZGF0YSBvZiB0aGUgYHVfbGlnaHRDbHVzdGVyVmlld2AgdW5pZm9ybSBvZiB0aGUgV2ViR0wyIHNoYWRlcnMgZm9yIGEgY2FtZXJhOiB0aGUgdmlldyBoZWFkZXJcbiAgICogKDYgdmVjNCkgYW5kICh2ZWM0IGluZGV4IG9mIHRoZSB2aWV3LCAwLCAwLCAwKSwgb3IgYSB2aWV3IGluZGV4IG9mIC0xIHdoZW4gdGhlIGNhbWVyYSBoYXMgbm8gbGlnaHQgY2x1c3RlcnMuXG4gICAqIFRoZSByZXR1cm5lZCBhcnJheSBpcyByZXVzZWQuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2dldFZpZXdVbmlmb3JtRGF0YShjYW1lcmFTaWQ6IG51bWJlcik6IEZsb2F0MzJBcnJheSB7XG4gICAgY29uc3QgZGF0YSA9IHRoaXMuX192aWV3VW5pZm9ybURhdGE7XG4gICAgY29uc3QgaGVhZGVyTGVuZ3RoID0gTGlnaHRDbHVzdGVyTGF5b3V0LnZpZXdIZWFkZXJWZWM0Q291bnQgKiA0O1xuICAgIC8vIFRoZSBzbG90IGlzIHJlc29sdmVkIGZyb20gdGhlIGNhbWVyYSBTSUQsIGJlY2F1c2UgYSBzbG90IG1heSBob2xkIGFub3RoZXIgY2FtZXJhJ3MgcmVnaW9uIGFmdGVyIGEgc3dhcC5cbiAgICBjb25zdCBzbG90ID0gY2FtZXJhU2lkID49IDAgPyB0aGlzLl9fc2xvdENhbWVyYVNpZHMuaW5kZXhPZihjYW1lcmFTaWQpIDogLTE7XG4gICAgY29uc3QgcmVnaW9uID0gc2xvdCA+PSAwID8gdGhpcy5fX3ZpZXdSZWdpb25zW3Nsb3RdIDogdW5kZWZpbmVkO1xuICAgIGlmIChyZWdpb24gPT0gbnVsbCB8fCAhdGhpcy5fX2NhbWVyYXNXaXRoVmlldy5oYXMoY2FtZXJhU2lkKSkge1xuICAgICAgLy8gTm8gY2x1c3RlcnMgZm9yIHRoaXMgY2FtZXJhOiB0aGUgc2hhZGVyIHJlYWRzIHRoZSB2aWV3IGluZGV4IC0xIGFuZCB1c2VzIHRoZSBhbGwtbGlnaHQgbGlzdC5cbiAgICAgIGRhdGEuZmlsbCgwKTtcbiAgICAgIGRhdGFbaGVhZGVyTGVuZ3RoXSA9IC0xO1xuICAgICAgcmV0dXJuIGRhdGE7XG4gICAgfVxuICAgIC8vIFRoZSBoZWFkZXIgaXMgY29waWVkIGZyb20gdGhlIHJlZ2lvbiAodGhlIHNoYWRlciB3b3VsZCBvdGhlcndpc2UgZmV0Y2ggNiB2ZWM0cyBmcm9tIHRoZSBkYXRhIHRleHR1cmUpLFxuICAgIC8vIGFuZCB0aGUgbGFzdCB2ZWM0IGNhcnJpZXMgdGhlIHZlYzQgaW5kZXggb2YgdGhlIHJlZ2lvbiwgd2hlcmUgdGhlIHRhYmxlIGFuZCB0aGUgaW5kZXggbGlzdCBsaXZlLlxuICAgIGRhdGEuc2V0KHJlZ2lvbi5hcnJheS5zdWJhcnJheSgwLCBoZWFkZXJMZW5ndGgpKTtcbiAgICBkYXRhW2hlYWRlckxlbmd0aF0gPSByZWdpb24udmVjNEJhc2U7XG4gICAgcmV0dXJuIGRhdGE7XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlcyB0aGUgbGlnaHQgbGlzdHMgZm9yIHRoZSByZW5kZXIgcGFzc2VzIG9mIHRoaXMgZnJhbWUuXG4gICAqIFRoaXMgbXVzdCBiZSBjYWxsZWQgYWZ0ZXIgdGhlIExvZ2ljIHN0YWdlICh0aGUgbGlnaHQgYW5kIGNhbWVyYSBkYXRhIGFyZSBmaW5hbCkgYW5kIGJlZm9yZSB0aGUgc3RyYXRlZ3lcbiAgICogdXBsb2FkcyB0aGUgR1BVIGluc3RhbmNlIGRhdGEuXG4gICAqXG4gICAqIEBwYXJhbSBleHByZXNzaW9ucyAtIFRoZSBleHByZXNzaW9ucyByZW5kZXJlZCBpbiB0aGlzIGZyYW1lXG4gICAqL1xuICB1cGRhdGUoZXhwcmVzc2lvbnM6IHJlYWRvbmx5IEV4cHJlc3Npb25bXSkge1xuICAgIGlmICghdGhpcy5fX2luaXRpYWxpemUoKSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICAvLyAxLiBHYXRoZXIgdGhlIGVuYWJsZWQgbGlnaHRzIGludG8gdGhlIGFsbC1saWdodCBsaXN0IGFuZCB0aGUgbG9jYWwgbGlnaHQgc3BoZXJlcywgYW5kIGRldGVjdCB3aGV0aGVyIHRoZVxuICAgIC8vICAgIGlucHV0IGNoYW5nZWQgc2luY2UgdGhlIHByZXZpb3VzIGZyYW1lICh0aGUgcmVzdCBvZiB0aGUgdXBkYXRlIGlzIHNraXBwZWQgd2hlbiBub3RoaW5nIGNoYW5nZWQpLlxuICAgIGxldCBpc0NoYW5nZWQgPSB0aGlzLl9fY29sbGVjdExpZ2h0cygpO1xuICAgIGNvbnN0IGlzTGlnaHRzQ2hhbmdlZCA9IGlzQ2hhbmdlZDtcbiAgICAvLyBUaGUgYW1iaWVudCBsaWdodHMgYXJlIG5vdCBpbiB0aGUgbGlzdHMsIHNvIGEgY2hhbmdlIG9mIHRoZW0gZG9lcyBub3QgcmVidWlsZCB0aGUgY2x1c3RlcnMuXG4gICAgY29uc3QgaXNBbWJpZW50Q2hhbmdlZCA9IHRoaXMuX193cml0ZUFtYmllbnREYXRhKCk7XG5cbiAgICBjb25zdCBjb25maWcgPSB0aGlzLl9fZW5naW5lLmNvbmZpZztcbiAgICBjb25zdCBpc0dwdUJ1aWxkID0gdGhpcy5pc0dwdUJ1aWxkO1xuICAgIGNvbnN0IG1heFZpZXdOdW1iZXIgPSBNYXRoLm1heCgwLCBNYXRoLmZsb29yKGNvbmZpZy5jbHVzdGVyZWRGb3J3YXJkTWF4Vmlld051bWJlcikpO1xuICAgIC8vIDIuIERlY2lkZSB3aGV0aGVyIGNsdXN0ZXJpbmcgaXMgd29ydGh3aGlsZS4gV2l0aCBmZXcgbGlnaHRzLCBwbGFpbiBmb3J3YXJkIHJlbmRlcmluZyAodGhlIGFsbC1saWdodCBsaXN0KVxuICAgIC8vICAgIGNhbiBiZSBjaGVhcGVyIHRoYW4gdGhlIGNsdXN0ZXIgbG9va3VwLCBzbyB0aGUgY2FtZXJhcyBnZXQgbm8gdmlldyBhbmQgdGhlIHNoYWRlcnMgdXNlIHRoZSBhbGwtbGlnaHQgbGlzdC5cbiAgICBjb25zdCBtaW5Mb2NhbExpZ2h0TnVtYmVyID0gTWF0aC5tYXgoMSwgTWF0aC5mbG9vcihjb25maWcuY2x1c3RlcmVkRm9yd2FyZE1pbkxvY2FsTGlnaHROdW1iZXIpKTtcbiAgICBjb25zdCBjYW1lcmFTaWRzID1cbiAgICAgIGNvbmZpZy5pc0NsdXN0ZXJlZEZvcndhcmRFbmFibGVkICYmXG4gICAgICB0aGlzLl9fZW1pdHRpbmdMb2NhbENvdW50ID49IG1pbkxvY2FsTGlnaHROdW1iZXIgJiZcbiAgICAgIG1heFZpZXdOdW1iZXIgPiAwICYmXG4gICAgICAhdGhpcy5fX2lzQWxsb2NhdGlvbkZhaWxlZFxuICAgICAgICA/IHRoaXMuX19jb2xsZWN0Q2FtZXJhcyhleHByZXNzaW9ucylcbiAgICAgICAgOiBbXTtcblxuICAgIC8vIDMuIFB1Ymxpc2ggdGhlIGFsbC1saWdodCBsaXN0IGluIHRoZSBnbG9iYWwgZGF0YSAodGhlIHNoYWRlcnMgcmVhZCBpdCBmb3IgdGhlIGNhbWVyYXMgYW5kIGZyYWdtZW50cyB3aXRob3V0XG4gICAgLy8gICAgYSBjbHVzdGVyKS5cbiAgICBpZiAoaXNMaWdodHNDaGFuZ2VkKSB7XG4gICAgICB0aGlzLl9fd3JpdGVHbG9iYWxEYXRhKCk7XG4gICAgICBpc0NoYW5nZWQgPSB0cnVlO1xuICAgIH1cblxuICAgIC8vIFRoZSBHUFUgYnVpbGQgaW5wdXRzIG9mIHRoZSB2aWV3cyBidWlsdCBpbiB0aGlzIGZyYW1lLlxuICAgIHRoaXMuX19ncHVCdWlsZFZpZXdzLmxlbmd0aCA9IDA7XG5cbiAgICAvLyA0LiBHaXZlIHRoZSBjYW1lcmFzIHZpZXcgc2xvdHMsIHJlYnVpbGQgdGhlIHZpZXdzIHdob3NlIGlucHV0cyBjaGFuZ2VkIGFuZCBwb2ludCB0aGUgY2FtZXJhcyBhdCB0aGVtLlxuICAgIGlzQ2hhbmdlZCA9IHRoaXMuX19hc3NpZ25WaWV3cyhjYW1lcmFTaWRzLCBtYXhWaWV3TnVtYmVyLCBpc0xpZ2h0c0NoYW5nZWQsIGlzR3B1QnVpbGQpIHx8IGlzQ2hhbmdlZDtcblxuICAgIGlmIChpc0NoYW5nZWQgfHwgaXNBbWJpZW50Q2hhbmdlZCkge1xuICAgICAgdGhpcy5fX2RhdGFWZXJzaW9uKys7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBfX2luaXRpYWxpemUoKSB7XG4gICAgaWYgKHRoaXMuX19nbG9iYWxEYXRhICE9IG51bGwpIHtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cbiAgICBjb25zdCBlbmdpbmUgPSB0aGlzLl9fZW5naW5lO1xuICAgIGNvbnN0IHZhbHVlID0gZW5naW5lLmdsb2JhbERhdGFSZXBvc2l0b3J5LmdldFZhbHVlKCdjbHVzdGVyZWRMaWdodERhdGEnLCAwKTtcbiAgICBpZiAodmFsdWUgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBjb25zdCBhbWJpZW50VmFsdWUgPSBlbmdpbmUuZ2xvYmFsRGF0YVJlcG9zaXRvcnkuZ2V0VmFsdWUoJ2FtYmllbnRMaWdodEludGVuc2l0eScsIDApO1xuICAgIGlmIChhbWJpZW50VmFsdWUgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICB0aGlzLl9fZ2xvYmFsRGF0YSA9IHZhbHVlLl92IGFzIEZsb2F0MzJBcnJheTtcbiAgICB0aGlzLl9fYW1iaWVudERhdGEgPSBhbWJpZW50VmFsdWUuX3YgYXMgRmxvYXQzMkFycmF5O1xuICAgIHRoaXMuX19nbG9iYWxEYXRhVmVjNEJhc2UgPSBlbmdpbmUuZ2xvYmFsRGF0YVJlcG9zaXRvcnkuZ2V0TG9jYXRpb25PZmZzZXRPZlByb3BlcnR5KCdjbHVzdGVyZWRMaWdodERhdGEnKTtcbiAgICBjb25zdCBjb25maWcgPSBlbmdpbmUuY29uZmlnO1xuICAgIC8vIFRoZSBjYXBhY2l0eSBpcyBsaW1pdGVkIGJ5IGJvdGggdGhlIGNvbmZpZ3VyZWQgbGlzdCBsZW5ndGggYW5kIHRoZSBzaXplIG9mIHRoZSBnbG9iYWwgcHJvcGVydHksIHNvIHRoZVxuICAgIC8vIGFsbC1saWdodCBsaXN0IGNhbiBuZXZlciB3cml0ZSBvdXRzaWRlIHRoZSBwcm9wZXJ0eS5cbiAgICB0aGlzLl9fY2FwYWNpdHkgPSBNYXRoLm1pbihcbiAgICAgIGdldExpZ2h0TGlzdENhcGFjaXR5KGNvbmZpZy5tYXhMaWdodExpc3RMZW5ndGgpLFxuICAgICAgKHRoaXMuX19nbG9iYWxEYXRhLmxlbmd0aCAvIDQgLSBMaWdodENsdXN0ZXJMYXlvdXQuZ2xvYmFsSGVhZGVyVmVjNENvdW50KSAqIDRcbiAgICApO1xuICAgIC8vIFRoZSBwZXItZnJhbWUgc2NyYXRjaC4gRmxvYXQ2NEFycmF5IGlzIHVzZWQgYmVjYXVzZSB0aGVzZSBidWZmZXJzIGFyZSBDUFUtb25seSB3b3JraW5nIG1lbW9yeTogdGhlIHZhbHVlc1xuICAgIC8vIHRoYXQgcmVhY2ggdGhlIEdQVSBhcmUgY29waWVkIHRvIEZsb2F0MzJBcnJheSBzdG9yYWdlLCBhbmQgdGhlIGNoYW5nZSBkZXRlY3Rpb24gYWJvdmUgY29tcGFyZXMgdGhlc2VcbiAgICAvLyBidWZmZXJzIGJpdC1leGFjdGx5LCBzbyBpdCBtdXN0IG5vdCBsb3NlIHByZWNpc2lvbiBvZiB0aGUgdmFsdWVzIGNvbXB1dGVkIGZyb20gdGhlIGxpZ2h0IHByb3BlcnRpZXMuXG4gICAgdGhpcy5fX2VudHJpZXMgPSBuZXcgRmxvYXQ2NEFycmF5KHRoaXMuX19jYXBhY2l0eSk7XG4gICAgdGhpcy5fX3ByZXZFbnRyaWVzID0gbmV3IEZsb2F0NjRBcnJheSh0aGlzLl9fY2FwYWNpdHkpO1xuICAgIHRoaXMuX19zcGhlcmVzID0gbmV3IEZsb2F0NjRBcnJheSh0aGlzLl9fY2FwYWNpdHkgKiA0KTtcbiAgICB0aGlzLl9fcHJldlNwaGVyZXMgPSBuZXcgRmxvYXQ2NEFycmF5KHRoaXMuX19jYXBhY2l0eSAqIDQpO1xuICAgIHRoaXMuX19sb2NhbEVudHJpZXMgPSBuZXcgRmxvYXQ2NEFycmF5KHRoaXMuX19jYXBhY2l0eSk7XG4gICAgdGhpcy5fX2xheW91dCA9IGdldExpZ2h0Q2x1c3RlclZpZXdMYXlvdXQoXG4gICAgICBjb25maWcuY2x1c3RlcmVkRm9yd2FyZEdyaWRTaXplLFxuICAgICAgY29uZmlnLmNsdXN0ZXJlZEZvcndhcmRMaWdodENhcGFjaXR5UGVyQ2x1c3RlclxuICAgICk7XG4gICAgdGhpcy5fX3NvcnREZXB0aHMgPSBuZXcgRmxvYXQ2NEFycmF5KHRoaXMuX19jYXBhY2l0eSk7XG4gICAgdGhpcy5fX3NvcnRlZFNwaGVyZXMgPSBuZXcgRmxvYXQ2NEFycmF5KHRoaXMuX19jYXBhY2l0eSAqIDQpO1xuICAgIHRoaXMuX19zb3J0ZWRFbnRyaWVzID0gbmV3IEZsb2F0NjRBcnJheSh0aGlzLl9fY2FwYWNpdHkpO1xuICAgIHRoaXMuX19zbGljZVJhbmdlcyA9IG5ldyBVaW50MzJBcnJheSh0aGlzLl9fbGF5b3V0LmdyaWRaICogMik7XG4gICAgY29uc3QgbWF4Vmlld051bWJlciA9IE1hdGgubWF4KDAsIE1hdGguZmxvb3IoY29uZmlnLmNsdXN0ZXJlZEZvcndhcmRNYXhWaWV3TnVtYmVyKSk7XG4gICAgdGhpcy5fX2dwdUJ1aWxkU3RyaWRlID0gdGhpcy5fX2NhcGFjaXR5ICogNSArIHRoaXMuX19sYXlvdXQuZ3JpZFogKiAyO1xuICAgIHRoaXMuX19ncHVCdWlsZERhdGEgPSBuZXcgRmxvYXQzMkFycmF5KG1heFZpZXdOdW1iZXIgKiB0aGlzLl9fZ3B1QnVpbGRTdHJpZGUpO1xuICAgIHRoaXMuX19zbG90Q2FtZXJhU2lkcyA9IG5ldyBBcnJheShtYXhWaWV3TnVtYmVyKS5maWxsKC0xKTtcbiAgICB0aGlzLl9fc2xvdFZhbGlkID0gbmV3IEFycmF5KG1heFZpZXdOdW1iZXIpLmZpbGwoZmFsc2UpO1xuICAgIHRoaXMuX19zbG90TG9jYWxDb3VudHMgPSBuZXcgQXJyYXkobWF4Vmlld051bWJlcikuZmlsbCgwKTtcbiAgICB0aGlzLl9fc2xvdE1hdHJpY2VzID0gbmV3IEZsb2F0MzJBcnJheShtYXhWaWV3TnVtYmVyICogMzIpO1xuICAgIHRoaXMuX192aWV3UmVnaW9ucyA9IG5ldyBBcnJheShtYXhWaWV3TnVtYmVyKS5maWxsKHVuZGVmaW5lZCk7XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogQ29sbGVjdHMgdGhlIGVuYWJsZWQgbGlnaHRzIGludG8gdGhlIGFsbC1saWdodCBsaXN0IGFuZCB0aGUgbG9jYWwgbGlnaHQgc3BoZXJlcy5cbiAgICogQHJldHVybnMgdHJ1ZSBpZiB0aGUgbGlzdHMgY2hhbmdlZCBzaW5jZSB0aGUgcHJldmlvdXMgZnJhbWVcbiAgICovXG4gIHByaXZhdGUgX19jb2xsZWN0TGlnaHRzKCkge1xuICAgIC8vIEl0ZXJhdGUgdGhlIGNvbXBvbmVudHMgYnkgU0lEOiB0aGUgbGlnaHQgbGlzdCBvcmRlciAoYW5kIHRoZXJlZm9yZSB0aGUgZ2VuZXJhdGVkIHNoYWRlciBsb29wcykgZm9sbG93cyB0aGVcbiAgICAvLyBjb21wb25lbnQgb3JkZXIsIHdoaWNoIGtlZXBzIHRoZSBhbGwtbGlnaHQgbGlzdCBzdGFibGUgYWNyb3NzIGZyYW1lcyBhcyBsb25nIGFzIHRoZSBsaWdodHMgZG8gbm90IGNoYW5nZS5cbiAgICBjb25zdCBsaWdodENvbXBvbmVudHMgPSB0aGlzLl9fZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuX2dldENvbXBvbmVudHMoTGlnaHRDb21wb25lbnQpIGFzXG4gICAgICB8IChMaWdodENvbXBvbmVudCB8IHVuZGVmaW5lZClbXVxuICAgICAgfCB1bmRlZmluZWQ7XG4gICAgY29uc3QgY2FwYWNpdHkgPSB0aGlzLl9fY2FwYWNpdHk7XG4gICAgLy8gZW50cmllczogdGhlIGFsbC1saWdodCBsaXN0IChbZ2xvYmFsIGxpZ2h0cy4uLiwgbG9jYWwgbGlnaHRzLi4uXSk7IGxvY2FsRW50cmllczogdGhlIGxvY2FsIGxpZ2h0cyBvbmx5O1xuICAgIC8vIHNwaGVyZXM6IChjeCwgY3ksIGN6LCByKSBwZXIgbG9jYWwgbGlnaHQsIHBhcmFsbGVsIHRvIGxvY2FsRW50cmllcy5cbiAgICBjb25zdCBlbnRyaWVzID0gdGhpcy5fX2VudHJpZXM7XG4gICAgY29uc3Qgc3BoZXJlcyA9IHRoaXMuX19zcGhlcmVzO1xuICAgIGNvbnN0IGxvY2FsRW50cmllcyA9IHRoaXMuX19sb2NhbEVudHJpZXM7XG4gICAgLy8gQSBzaGFkb3cgc2xvdCB0aGF0IGRvZXMgbm90IGZpdCBpbnRvIHRoZSBwYWNrZWQgZW50cnkgKG9yIGlzIGFib3ZlIENvbmZpZy5tYXhMaWdodE51bWJlcikgaXMgc3RvcmVkIGFzIC0xOlxuICAgIC8vIHRoZSBsaWdodCBpcyB0aGVuIHNoYWRlZCB3aXRob3V0IGl0cyBzaGFkb3cgbWFwIHJhdGhlciB0aGFuIGNvcnJ1cHRpbmcgYW5vdGhlciBsaWdodCdzIHNsb3QuXG4gICAgY29uc3QgbWF4U2hhZG93U2xvdCA9IE1hdGgubWluKHRoaXMuX19lbmdpbmUuY29uZmlnLm1heExpZ2h0TnVtYmVyIC0gMSwgTWF4UGFja2FibGVTaGFkb3dTbG90KTtcbiAgICBsZXQgZ2xvYmFsQ291bnQgPSAwO1xuICAgIGxldCBsb2NhbENvdW50ID0gMDtcbiAgICBsZXQgZW1pdHRpbmdMb2NhbENvdW50ID0gMDtcbiAgICBsZXQgaXNDYXBhY2l0eUV4Y2VlZGVkID0gZmFsc2U7XG4gICAgY29uc3QgYW1iaWVudFN1bSA9IHRoaXMuX19hbWJpZW50U3VtO1xuICAgIGFtYmllbnRTdW1bMF0gPSAwO1xuICAgIGFtYmllbnRTdW1bMV0gPSAwO1xuICAgIGFtYmllbnRTdW1bMl0gPSAwO1xuXG4gICAgaWYgKGxpZ2h0Q29tcG9uZW50cyAhPSBudWxsKSB7XG4gICAgICBmb3IgKGxldCBzaWQgPSAwOyBzaWQgPCBsaWdodENvbXBvbmVudHMubGVuZ3RoOyBzaWQrKykge1xuICAgICAgICBjb25zdCBsaWdodCA9IGxpZ2h0Q29tcG9uZW50c1tzaWRdO1xuICAgICAgICBpZiAobGlnaHQgPT0gbnVsbCB8fCAhbGlnaHQuX2lzQWxpdmUpIHtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgICAvLyBUaGUgdmFsdWVzIGFyZSByZWFkIGZyb20gdGhlIGRhdGEgdXBsb2FkZWQgdG8gdGhlIEdQVSwgc28gdGhlIGNsdXN0ZXJzIGFsd2F5cyBtYXRjaCB3aGF0IHRoZSBzaGFkZXJzXG4gICAgICAgIC8vIGV2YWx1YXRlIChpbmNsdWRpbmcgYW55IGNsYW1waW5nIGFwcGxpZWQgYnkgdGhlIGxpZ2h0IGNvbXBvbmVudCkuXG4gICAgICAgIGNvbnN0IHByb3BlcnR5ID0gbGlnaHQuX2xpZ2h0UHJvcGVydHlGb3JHcHUuX3Y7XG4gICAgICAgIGNvbnN0IHR5cGVWYWx1ZSA9IHByb3BlcnR5WzBdO1xuICAgICAgICBpZiAodHlwZVZhbHVlIDwgLTAuNSkge1xuICAgICAgICAgIGNvbnRpbnVlOyAvLyBkaXNhYmxlZFxuICAgICAgICB9XG4gICAgICAgIGlmICh0eXBlVmFsdWUgPiAyLjUpIHtcbiAgICAgICAgICAvLyBBbiBhbWJpZW50IGxpZ2h0IChMaWdodFR5cGUuQW1iaWVudCwgaW5kZXggMykgbGlnaHRzIGV2ZXJ5IGZyYWdtZW50IHVuaWZvcm1seSwgc28gaXQgaXMgbm90IGluIHRoZVxuICAgICAgICAgIC8vIGxpc3RzOiB0aGUgc2hhZGVycyBhZGQgdGhlIHN1bSBvZiB0aGUgYW1iaWVudCBsaWdodHMgb25jZSwgb3V0c2lkZSB0aGUgbGlnaHQgbG9vcC5cbiAgICAgICAgICBjb25zdCBpbnRlbnNpdHkgPSBsaWdodC5fbGlnaHRJbnRlbnNpdHlGb3JHcHUuX3Y7XG4gICAgICAgICAgYW1iaWVudFN1bVswXSArPSBpbnRlbnNpdHlbMF07XG4gICAgICAgICAgYW1iaWVudFN1bVsxXSArPSBpbnRlbnNpdHlbMV07XG4gICAgICAgICAgYW1iaWVudFN1bVsyXSArPSBpbnRlbnNpdHlbMl07XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cbiAgICAgICAgLy8gVGhlIGVudHJ5IHBhY2tpbmcgbGltaXRzIHRoZSBTSUQgdG8gMTYgYml0cywgYW5kIHRoZSBsaXN0IGhhcyBhIGZpeGVkIGNhcGFjaXR5OyB0aGUgbGlnaHRzIGJleW9uZCBpdCBhcmVcbiAgICAgICAgLy8gaWdub3JlZCAoYSB3YXJuaW5nIGlzIGxvZ2dlZCBvbmNlIGJlbG93KSBpbnN0ZWFkIG9mIG92ZXJmbG93aW5nIHRoZSBidWZmZXJzLlxuICAgICAgICBpZiAoZ2xvYmFsQ291bnQgKyBsb2NhbENvdW50ID49IGNhcGFjaXR5IHx8IGxpZ2h0LmNvbXBvbmVudFNJRCA+PSBMaWdodENsdXN0ZXJMYXlvdXQuZW50cnlSYWRpeCkge1xuICAgICAgICAgIGlzQ2FwYWNpdHlFeGNlZWRlZCA9IHRydWU7XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cbiAgICAgICAgY29uc3Qgc2hhZG93U2xvdCA9IGxpZ2h0Ll9zaGFkb3dTbG90O1xuICAgICAgICBjb25zdCBlbnRyeSA9IHBhY2tMaWdodEVudHJ5KFxuICAgICAgICAgIGxpZ2h0LmNvbXBvbmVudFNJRCxcbiAgICAgICAgICBzaGFkb3dTbG90ID49IDAgJiYgc2hhZG93U2xvdCA8PSBtYXhTaGFkb3dTbG90ID8gc2hhZG93U2xvdCA6IC0xXG4gICAgICAgICk7XG4gICAgICAgIGNvbnN0IHJhZGl1cyA9IGNvbXB1dGVMaWdodEJvdW5kaW5nU3BoZXJlKFxuICAgICAgICAgIHR5cGVWYWx1ZSxcbiAgICAgICAgICBsaWdodC5fbGlnaHRQb3NpdGlvbkZvckdwdS5fdixcbiAgICAgICAgICBsaWdodC5fbGlnaHREaXJlY3Rpb25Gb3JHcHUuX3YsXG4gICAgICAgICAgcHJvcGVydHlbMV0sXG4gICAgICAgICAgcHJvcGVydHlbM10sXG4gICAgICAgICAgc3BoZXJlcyxcbiAgICAgICAgICBsb2NhbENvdW50ICogNFxuICAgICAgICApO1xuICAgICAgICAvLyByYWRpdXMgPCAwOiBkaXJlY3Rpb25hbCBsaWdodCBvciBhIGxpZ2h0IHdpdGhvdXQgYSByYW5nZSwgd2hpY2ggY2Fubm90IGJlIGN1bGxlZCBieSBhIGNsdXN0ZXIuXG4gICAgICAgIC8vIE90aGVyd2lzZSB0aGUgbGlnaHQgaXMgbG9jYWwgYW5kIGl0cyBzcGhlcmUgd2FzIHdyaXR0ZW4gYXQgc3BoZXJlc1tsb2NhbENvdW50ICogNF0uXG4gICAgICAgIGlmIChyYWRpdXMgPCAwKSB7XG4gICAgICAgICAgZW50cmllc1tnbG9iYWxDb3VudCsrXSA9IGVudHJ5O1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIGxvY2FsRW50cmllc1tsb2NhbENvdW50KytdID0gZW50cnk7XG4gICAgICAgICAgLy8gQSBsaWdodCB3aXRob3V0IGludGVuc2l0eSBsaWdodHMgbm90aGluZywgc28gaXQgZG9lcyBub3QgbWFrZSBjbHVzdGVyaW5nIHdvcnRod2hpbGUuXG4gICAgICAgICAgY29uc3QgaW50ZW5zaXR5ID0gbGlnaHQuX2xpZ2h0SW50ZW5zaXR5Rm9yR3B1Ll92O1xuICAgICAgICAgIGlmIChpbnRlbnNpdHlbMF0gPiAwIHx8IGludGVuc2l0eVsxXSA+IDAgfHwgaW50ZW5zaXR5WzJdID4gMCkge1xuICAgICAgICAgICAgZW1pdHRpbmdMb2NhbENvdW50Kys7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICAgIGlmIChpc0NhcGFjaXR5RXhjZWVkZWQgJiYgIXRoaXMuX19pc0NhcGFjaXR5V2FybmVkKSB7XG4gICAgICBMb2dnZXIuZGVmYXVsdC53YXJuKFxuICAgICAgICBgTGlnaHRDbHVzdGVyU3lzdGVtOiBUaGUgbnVtYmVyIG9mIGVuYWJsZWQgbGlnaHRzIGV4Y2VlZHMgQ29uZmlnLm1heExpZ2h0TGlzdExlbmd0aCAoJHtjYXBhY2l0eX0pLiBUaGUgb3RoZXIgbGlnaHRzIGFyZSBpZ25vcmVkLmBcbiAgICAgICk7XG4gICAgICB0aGlzLl9faXNDYXBhY2l0eVdhcm5lZCA9IHRydWU7XG4gICAgfVxuICAgIC8vIGFsbC1saWdodCBsaXN0ID0gW2xpZ2h0cyB0aGF0IGNhbiBub3QgYmUgY3VsbGVkLi4uLCBsb2NhbCBsaWdodHMuLi5dXG4gICAgLy8gVGhlIGxvY2FsIGVudHJpZXMgYXJlIGNvbGxlY3RlZCBpbiBhIHNlcGFyYXRlIGFycmF5IGZpcnN0LCBiZWNhdXNlIHRoZXkgZ28gaW50byBib3RoIGxpc3RzLlxuICAgIGVudHJpZXMuc2V0KGxvY2FsRW50cmllcy5zdWJhcnJheSgwLCBsb2NhbENvdW50KSwgZ2xvYmFsQ291bnQpO1xuICAgIGNvbnN0IGFsbENvdW50ID0gZ2xvYmFsQ291bnQgKyBsb2NhbENvdW50O1xuICAgIHRoaXMuX19hbGxDb3VudCA9IGFsbENvdW50O1xuICAgIHRoaXMuX19nbG9iYWxDb3VudCA9IGdsb2JhbENvdW50O1xuICAgIHRoaXMuX19sb2NhbENvdW50ID0gbG9jYWxDb3VudDtcbiAgICB0aGlzLl9fZW1pdHRpbmdMb2NhbENvdW50ID0gZW1pdHRpbmdMb2NhbENvdW50O1xuXG4gICAgLy8gQ2hhbmdlIGRldGVjdGlvbiBhZ2FpbnN0IHRoZSBwcmV2aW91cyBmcmFtZTogaWYgbmVpdGhlciB0aGUgZW50cmllcyBub3IgdGhlIHNwaGVyZXMgY2hhbmdlZCwgdGhlIGNsdXN0ZXJcbiAgICAvLyB0YWJsZXMgYnVpbHQgaW4gdGhlIHByZXZpb3VzIGZyYW1lIGFyZSBzdGlsbCB2YWxpZCwgc28gdGhlIENQVSBidWlsZCBhbmQgdGhlIEdQVSBkaXNwYXRjaCBhcmUgc2tpcHBlZC5cbiAgICAvLyBUaGUgY291bnRzIGFyZSBjb21wYXJlZCBmaXJzdCAoY2hlYXApLCB0aGVuIHRoZSBlbGVtZW50cyBvZiB0aGUgdXNlZCBwYXJ0IG9ubHkuXG4gICAgbGV0IGlzQ2hhbmdlZCA9IGFsbENvdW50ICE9PSB0aGlzLl9fcHJldkFsbENvdW50IHx8IGdsb2JhbENvdW50ICE9PSB0aGlzLl9fcHJldkdsb2JhbENvdW50O1xuICAgIGlmICghaXNDaGFuZ2VkKSB7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IGFsbENvdW50OyBpKyspIHtcbiAgICAgICAgaWYgKGVudHJpZXNbaV0gIT09IHRoaXMuX19wcmV2RW50cmllc1tpXSkge1xuICAgICAgICAgIGlzQ2hhbmdlZCA9IHRydWU7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgaWYgKCFpc0NoYW5nZWQpIHtcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbG9jYWxDb3VudCAqIDQ7IGkrKykge1xuICAgICAgICBpZiAoc3BoZXJlc1tpXSAhPT0gdGhpcy5fX3ByZXZTcGhlcmVzW2ldKSB7XG4gICAgICAgICAgaXNDaGFuZ2VkID0gdHJ1ZTtcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgICBpZiAoaXNDaGFuZ2VkKSB7XG4gICAgICB0aGlzLl9fcHJldkVudHJpZXMuc2V0KGVudHJpZXMuc3ViYXJyYXkoMCwgYWxsQ291bnQpKTtcbiAgICAgIHRoaXMuX19wcmV2U3BoZXJlcy5zZXQoc3BoZXJlcy5zdWJhcnJheSgwLCBsb2NhbENvdW50ICogNCkpO1xuICAgICAgdGhpcy5fX3ByZXZBbGxDb3VudCA9IGFsbENvdW50O1xuICAgICAgdGhpcy5fX3ByZXZHbG9iYWxDb3VudCA9IGdsb2JhbENvdW50O1xuICAgIH1cbiAgICByZXR1cm4gaXNDaGFuZ2VkO1xuICB9XG5cbiAgLyoqXG4gICAqIFdyaXRlcyB0aGUgc3VtIG9mIHRoZSBhbWJpZW50IGxpZ2h0cyAoY29sbGVjdGVkIGJ5IF9fY29sbGVjdExpZ2h0cykgaW50byB0aGUgYGFtYmllbnRMaWdodEludGVuc2l0eWAgZ2xvYmFsXG4gICAqIHByb3BlcnR5LlxuICAgKiBAcmV0dXJucyB0cnVlIGlmIHRoZSB2YWx1ZSBjaGFuZ2VkXG4gICAqL1xuICBwcml2YXRlIF9fd3JpdGVBbWJpZW50RGF0YSgpIHtcbiAgICBjb25zdCBkYXRhID0gdGhpcy5fX2FtYmllbnREYXRhITtcbiAgICBjb25zdCBzdW0gPSB0aGlzLl9fYW1iaWVudFN1bTtcbiAgICAvLyBDb21wYXJlIHdpdGggdGhlIHN0b3JlZCBGbG9hdDMyIHZhbHVlcywgc28gYSBzdW0gdGhhdCByb3VuZHMgdG8gdGhlIHNhbWUgdmFsdWUgaXMgbm90IGEgY2hhbmdlLlxuICAgIGNvbnN0IHIgPSBNYXRoLmZyb3VuZChzdW1bMF0pO1xuICAgIGNvbnN0IGcgPSBNYXRoLmZyb3VuZChzdW1bMV0pO1xuICAgIGNvbnN0IGIgPSBNYXRoLmZyb3VuZChzdW1bMl0pO1xuICAgIGlmIChkYXRhWzBdID09PSByICYmIGRhdGFbMV0gPT09IGcgJiYgZGF0YVsyXSA9PT0gYikge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBkYXRhWzBdID0gcjtcbiAgICBkYXRhWzFdID0gZztcbiAgICBkYXRhWzJdID0gYjtcbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXcml0ZXMgdGhlIGFsbC1saWdodCBsaXN0IGludG8gdGhlIGBjbHVzdGVyZWRMaWdodERhdGFgIGdsb2JhbCBwcm9wZXJ0eS5cbiAgICpcbiAgICogVGhlIGxheW91dCBpcyBkb2N1bWVudGVkIGluIExpZ2h0Q2x1c3RlckxheW91dC50czogKGFsbENvdW50LCBnbG9iYWxDb3VudCwgbG9jYWxDb3VudCwgc3BoZXJlQmFzZSkgZm9sbG93ZWQgYnlcbiAgICogdGhlIGVudHJpZXMsIDQgcGVyIHZlYzQuIFRoZSBzaGFkZXJzIHJlYWQgdGhlIGNvdW50cyBmcm9tIHRoZSBoZWFkZXI6IGBnbG9iYWxDb3VudGAgaXMgaG93IG1hbnkgZW50cmllcyB0aGV5XG4gICAqIHJlYWQgZnJvbSB0aGUgYWxsLWxpZ2h0IGxpc3QsIGFuZCB0aGUgcmVzdCBvZiB0aGUgbGlzdCBvZiBhIGNsdXN0ZXJlZCBmcmFnbWVudCBjb21lcyBmcm9tIHRoZSB2aWV3IHJlZ2lvbi5cbiAgICovXG4gIHByaXZhdGUgX193cml0ZUdsb2JhbERhdGEoKSB7XG4gICAgY29uc3QgZGF0YSA9IHRoaXMuX19nbG9iYWxEYXRhITtcbiAgICBkYXRhWzBdID0gdGhpcy5fX2FsbENvdW50O1xuICAgIGRhdGFbMV0gPSB0aGlzLl9fZ2xvYmFsQ291bnQ7XG4gICAgZGF0YVsyXSA9IHRoaXMuX19sb2NhbENvdW50O1xuICAgIC8vIFRoZSBzcGhlcmUgcmVnaW9uIGlzIG5vIGxvbmdlciBzdG9yZWQgaW4gdGhlIEdQVSBpbnN0YW5jZSBkYXRhICh0aGUgR1BVIGJ1aWxkIHJlY2VpdmVzIGl0cyBvd24gc29ydGVkIGlucHV0KS5cbiAgICBkYXRhWzNdID0gLTE7XG4gICAgY29uc3Qgb2Zmc2V0ID0gTGlnaHRDbHVzdGVyTGF5b3V0Lmdsb2JhbEhlYWRlclZlYzRDb3VudCAqIDQ7XG4gICAgLy8gT25seSB0aGUgdXNlZCBwYXJ0IGlzIGNvcGllZDogdGhlIHJlc3Qgb2YgdGhlIGxpc3QgaXMgbmV2ZXIgcmVhZCAodGhlIGNvdW50cyBib3VuZCB0aGUgc2hhZGVyIGxvb3BzKSwgYW5kXG4gICAgLy8gbGVhdmluZyBpdCB1bnRvdWNoZWQgYXZvaWRzIHVwbG9hZGluZyBsYXJnZSByYW5nZXMgd2hlbiB0aGUgc2NlbmUgaGFzIGZldyBsaWdodHMuXG4gICAgZGF0YS5zZXQodGhpcy5fX2VudHJpZXMuc3ViYXJyYXkoMCwgdGhpcy5fX2FsbENvdW50KSwgb2Zmc2V0KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBMaXN0cyB0aGUgY2FtZXJhcyBvZiB0aGUgcmVuZGVyIHBhc3NlcyB0aGF0IG1heSBkcmF3IGxpdCBtYXRlcmlhbHMsIGluIHRoZSBvcmRlciBvZiB0aGUgcmVuZGVyIHBhc3Nlcy5cbiAgICogVGhlIHJ1bGVzIGFyZSB0aGUgc2FtZSBhcyB0aGUgY2FtZXJhIHNlbGVjdGlvbiBvZiB0aGUgcmVuZGVyaW5nIHN0cmF0ZWdpZXMuXG4gICAqL1xuICBwcml2YXRlIF9fY29sbGVjdENhbWVyYXMoZXhwcmVzc2lvbnM6IHJlYWRvbmx5IEV4cHJlc3Npb25bXSkge1xuICAgIGNvbnN0IGVuZ2luZSA9IHRoaXMuX19lbmdpbmU7XG4gICAgY29uc3Qgd2ViWFJTeXN0ZW0gPSBlbmdpbmUuX3dlYlhSU3lzdGVtSWZFbmFibGVkO1xuICAgIGNvbnN0IGNhbWVyYVNpZHM6IG51bWJlcltdID0gW107XG4gICAgY29uc3QgYWRkID0gKHNpZDogbnVtYmVyKSA9PiB7XG4gICAgICBpZiAoc2lkID49IDAgJiYgIWNhbWVyYVNpZHMuaW5jbHVkZXMoc2lkKSkge1xuICAgICAgICBjYW1lcmFTaWRzLnB1c2goc2lkKTtcbiAgICAgIH1cbiAgICB9O1xuICAgIGZvciAoY29uc3QgZXhwcmVzc2lvbiBvZiBleHByZXNzaW9ucykge1xuICAgICAgZm9yIChjb25zdCByZW5kZXJQYXNzIG9mIGV4cHJlc3Npb24ucmVuZGVyUGFzc2VzKSB7XG4gICAgICAgIC8vIFNjcmVlbi1zcGFjZSBwYXNzZXMgYW5kIHBhc3NlcyBvdmVycmlkaW5nIHRoZSBtYXRlcmlhbCAoc2hhZG93IG1hcHMsIGJsdXIsIC4uLikgaGF2ZSBubyBsaXQgbWF0ZXJpYWxzLlxuICAgICAgICAvLyBUaGV5IHVzZSBuZWl0aGVyIHRoZSBhbGwtbGlnaHQgbGlzdCBub3IgdGhlIGNsdXN0ZXJzLCBzbyB0aGVpciBjYW1lcmFzIGRvIG5vdCBuZWVkIGEgdmlldy5cbiAgICAgICAgaWYgKHJlbmRlclBhc3MuaXNCdWZmZXJMZXNzUmVuZGVyaW5nTW9kZSgpIHx8IHJlbmRlclBhc3MubWF0ZXJpYWwgIT0gbnVsbCkge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIGlmICh3ZWJYUlN5c3RlbT8uaXNXZWJYUk1vZGUgJiYgcmVuZGVyUGFzcy5pc1ZyUmVuZGVyaW5nKSB7XG4gICAgICAgICAgLy8gV2l0aCBzZXBhcmF0ZSBwZXItZXllIHBhc3NlcywgZWFjaCBleWUgaGFzIGl0cyBvd24gY2FtZXJhIGNvbXBvbmVudCBhbmQgcGFzcywgc28gZWFjaCBleWUgZ2V0cyBpdHNcbiAgICAgICAgICAvLyBvd24gdmlldyByZWdpb24gKHR3byB2aWV3cyBpbiB0aGUgd29yc3QgY2FzZSkuXG4gICAgICAgICAgLy8gSW4gbXVsdGl2aWV3IHJlbmRlcmluZyBvbmUgcGFzcyBkcmF3cyBib3RoIGV5ZXMgYW5kIHRoZSBmcmFnbWVudCBzaGFkZXJzIGNhbiBub3QgdGVsbCB3aGljaCBleWUgdGhleVxuICAgICAgICAgIC8vIHJlbmRlciwgc28gYSBzaW5nbGUgdmlldyByZWdpb24gY291bGQgbm90IGJlIGNvcnJlY3QgZm9yIGJvdGggZXllczogbm8gdmlldyBpcyBjcmVhdGVkIGFuZCBib3RoIGV5ZXNcbiAgICAgICAgICAvLyB1c2UgdGhlIGFsbC1saWdodCBsaXN0LlxuICAgICAgICAgIGlmICghd2ViWFJTeXN0ZW0uaXNNdWx0aVZpZXcoKSkge1xuICAgICAgICAgICAgYWRkKHdlYlhSU3lzdGVtLl9nZXRDYW1lcmFDb21wb25lbnRTSURBdCgwKSk7XG4gICAgICAgICAgICBhZGQod2ViWFJTeXN0ZW0uX2dldENhbWVyYUNvbXBvbmVudFNJREF0KDEpKTtcbiAgICAgICAgICB9XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cbiAgICAgICAgLy8gQSBwYXNzIHdpdGhvdXQgYSBjYW1lcmEgdXNlcyB0aGUgY3VycmVudCBjYW1lcmEsIHRoZSBzYW1lIGZhbGxiYWNrIHRoZSBzdHJhdGVnaWVzIHVzZSBmb3IgdGhlIGRyYXcuXG4gICAgICAgIGxldCBjYW1lcmFDb21wb25lbnQgPSByZW5kZXJQYXNzLmNhbWVyYUNvbXBvbmVudDtcbiAgICAgICAgaWYgKGNhbWVyYUNvbXBvbmVudCA9PSBudWxsKSB7XG4gICAgICAgICAgY2FtZXJhQ29tcG9uZW50ID0gZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50KFxuICAgICAgICAgICAgQ2FtZXJhQ29tcG9uZW50LFxuICAgICAgICAgICAgQ2FtZXJhQ29tcG9uZW50LmdldEN1cnJlbnQoZW5naW5lKVxuICAgICAgICAgICkgYXMgQ2FtZXJhQ29tcG9uZW50IHwgdW5kZWZpbmVkO1xuICAgICAgICB9XG4gICAgICAgIC8vIEEgY2FtZXJhIHN5bmNlZCB0byB0aGUgc3VuIGxpZ2h0IGhhcyBubyBtZWFuaW5nZnVsIHZpZXcgb2YgdGhlIHNjZW5lIChzaGFkb3cgbWFwIGNhbWVyYXMpLlxuICAgICAgICBpZiAoY2FtZXJhQ29tcG9uZW50ID09IG51bGwgfHwgY2FtZXJhQ29tcG9uZW50LmlzU3luY1RvTGlnaHQpIHtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgICBhZGQoY2FtZXJhQ29tcG9uZW50LmNvbXBvbmVudFNJRCk7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiBjYW1lcmFTaWRzO1xuICB9XG5cbiAgLyoqXG4gICAqIEFzc2lnbnMgdGhlIHZpZXcgc2xvdHMgdG8gdGhlIGNhbWVyYXMsIGJ1aWxkcyB0aGUgdmlld3Mgd2hvc2UgaW5wdXRzIGNoYW5nZWQgYW5kIHVwZGF0ZXMgdGhlXG4gICAqIGBsaWdodENsdXN0ZXJWaWV3SW5mb2Agb2YgdGhlIGNhbWVyYXMuXG4gICAqIEByZXR1cm5zIHRydWUgaWYgYW55dGhpbmcgd2FzIHdyaXR0ZW5cbiAgICovXG4gIHByaXZhdGUgX19hc3NpZ25WaWV3cyhjYW1lcmFTaWRzOiBudW1iZXJbXSwgbWF4Vmlld051bWJlcjogbnVtYmVyLCBpc0xpZ2h0c0NoYW5nZWQ6IGJvb2xlYW4sIGlzR3B1QnVpbGQ6IGJvb2xlYW4pIHtcbiAgICBjb25zdCBlbmdpbmUgPSB0aGlzLl9fZW5naW5lO1xuICAgIGNvbnN0IGxheW91dCA9IHRoaXMuX19sYXlvdXQhO1xuICAgIGxldCBpc0NoYW5nZWQgPSBmYWxzZTtcblxuICAgIC8vIFNsb3RzIGFyZSBzdGlja3k6IGEgY2FtZXJhIGtlZXBzIHRoZSBzbG90IGl0IGhhZCBpbiB0aGUgcHJldmlvdXMgZnJhbWUuIFRoZSByZWdpb24gbWVtb3J5LCB0aGUgZXhjbHVkZWQgYnl0ZVxuICAgIC8vIHJhbmdlcyBhbmQgdGhlIHBlci1zbG90IG1hdHJpY2VzIHRoZW4gc3RheSBhc3NvY2lhdGVkIHdpdGggdGhlIHNhbWUgY2FtZXJhLCBzbyBhIHN0YXRpYyBzY2VuZSBkb2VzIG5vdFxuICAgIC8vIHJlYnVpbGQgYW55dGhpbmcsIGFuZCB0aGUgY2FtZXJhcyB0aGF0IGFwcGVhciBsYXRlciBmaWxsIHRoZSBmcmVlIHNsb3RzIGluIHRoZSBvcmRlciBvZiB0aGUgcmVuZGVyIHBhc3Nlcy5cbiAgICAvLyBNb3JlIGNhbWVyYXMgdGhhbiBzbG90cyBpcyBhbGxvd2VkOiB0aGUgZXh0cmEgb25lcyB1c2UgdGhlIGFsbC1saWdodCBsaXN0LlxuICAgIGNvbnN0IG5ld1Nsb3RDYW1lcmFTaWRzOiBudW1iZXJbXSA9IG5ldyBBcnJheShtYXhWaWV3TnVtYmVyKS5maWxsKC0xKTtcbiAgICBmb3IgKGNvbnN0IHNpZCBvZiBjYW1lcmFTaWRzKSB7XG4gICAgICBjb25zdCBzbG90ID0gdGhpcy5fX3Nsb3RDYW1lcmFTaWRzLmluZGV4T2Yoc2lkKTtcbiAgICAgIGlmIChzbG90ID49IDApIHtcbiAgICAgICAgbmV3U2xvdENhbWVyYVNpZHNbc2xvdF0gPSBzaWQ7XG4gICAgICB9XG4gICAgfVxuICAgIGZvciAoY29uc3Qgc2lkIG9mIGNhbWVyYVNpZHMpIHtcbiAgICAgIGlmIChuZXdTbG90Q2FtZXJhU2lkcy5pbmNsdWRlcyhzaWQpKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3Qgc2xvdCA9IG5ld1Nsb3RDYW1lcmFTaWRzLmluZGV4T2YoLTEpO1xuICAgICAgaWYgKHNsb3QgPCAwKSB7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgICAgbmV3U2xvdENhbWVyYVNpZHNbc2xvdF0gPSBzaWQ7XG4gICAgfVxuXG4gICAgLy8gQ2FtZXJhcyB0aGF0IGxvc3QgdGhlaXIgdmlldyB1c2UgdGhlIGFsbC1saWdodCBsaXN0LlxuICAgIGZvciAoY29uc3Qgc2lkIG9mIEFycmF5LmZyb20odGhpcy5fX2NhbWVyYXNXaXRoVmlldykpIHtcbiAgICAgIGlmICghbmV3U2xvdENhbWVyYVNpZHMuaW5jbHVkZXMoc2lkKSkge1xuICAgICAgICBjb25zdCBjYW1lcmEgPSBlbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnQoQ2FtZXJhQ29tcG9uZW50LCBzaWQpIGFzIENhbWVyYUNvbXBvbmVudCB8IHVuZGVmaW5lZDtcbiAgICAgICAgaWYgKGNhbWVyYSAhPSBudWxsICYmIGNhbWVyYS5fbGlnaHRDbHVzdGVyVmlld0luZm9Gb3JHcHUuX3ZbMF0gIT09IC0xKSB7XG4gICAgICAgICAgY2FtZXJhLl9saWdodENsdXN0ZXJWaWV3SW5mb0ZvckdwdS5fdlswXSA9IC0xO1xuICAgICAgICAgIGlzQ2hhbmdlZCA9IHRydWU7XG4gICAgICAgIH1cbiAgICAgICAgdGhpcy5fX2NhbWVyYXNXaXRoVmlldy5kZWxldGUoc2lkKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBmb3IgKGxldCBzbG90ID0gMDsgc2xvdCA8IG1heFZpZXdOdW1iZXI7IHNsb3QrKykge1xuICAgICAgY29uc3Qgc2lkID0gbmV3U2xvdENhbWVyYVNpZHNbc2xvdF07XG4gICAgICBpZiAoc2lkICE9PSB0aGlzLl9fc2xvdENhbWVyYVNpZHNbc2xvdF0pIHtcbiAgICAgICAgdGhpcy5fX3Nsb3RDYW1lcmFTaWRzW3Nsb3RdID0gc2lkO1xuICAgICAgICB0aGlzLl9fc2xvdFZhbGlkW3Nsb3RdID0gZmFsc2U7XG4gICAgICB9XG4gICAgICBpZiAoc2lkIDwgMCkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IGNhbWVyYSA9IGVuZ2luZS5jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudChDYW1lcmFDb21wb25lbnQsIHNpZCkgYXMgQ2FtZXJhQ29tcG9uZW50IHwgdW5kZWZpbmVkO1xuICAgICAgaWYgKGNhbWVyYSA9PSBudWxsKSB7XG4gICAgICAgIHRoaXMuX19zbG90Q2FtZXJhU2lkc1tzbG90XSA9IC0xO1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGxldCByZWdpb24gPSB0aGlzLl9fdmlld1JlZ2lvbnNbc2xvdF07XG4gICAgICBpZiAocmVnaW9uID09IG51bGwpIHtcbiAgICAgICAgcmVnaW9uID0gdGhpcy5fX2FsbG9jYXRlKGxheW91dC52aWV3VmVjNENvdW50KTtcbiAgICAgICAgaWYgKHJlZ2lvbiA9PSBudWxsKSB7XG4gICAgICAgICAgdGhpcy5fX3Nsb3RDYW1lcmFTaWRzW3Nsb3RdID0gLTE7XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cbiAgICAgICAgdGhpcy5fX3ZpZXdSZWdpb25zW3Nsb3RdID0gcmVnaW9uO1xuICAgICAgICAvLyBFdmVyeXRoaW5nIGFmdGVyIHRoZSBoZWFkZXIgKHRoZSBjbHVzdGVyIHRhYmxlIGFuZCB0aGUgbGlnaHQgaW5kZXggbGlzdCkgaXMgdXBsb2FkZWQgc2VwYXJhdGVseS5cbiAgICAgICAgY29uc3Qgc3RhcnQgPSAocmVnaW9uLnZlYzRCYXNlICsgTGlnaHRDbHVzdGVyTGF5b3V0LnZpZXdIZWFkZXJWZWM0Q291bnQpICogMTY7XG4gICAgICAgIHRoaXMuX19leGNsdWRlZEJ5dGVSYW5nZXMucHVzaChbc3RhcnQsIChyZWdpb24udmVjNEJhc2UgKyBsYXlvdXQudmlld1ZlYzRDb3VudCkgKiAxNl0pO1xuICAgICAgICB0aGlzLl9fZXhjbHVkZWRCeXRlUmFuZ2VzLnNvcnQoKGEsIGIpID0+IGFbMF0gLSBiWzBdKTtcbiAgICAgIH1cblxuICAgICAgY29uc3Qgdmlld01hdHJpeCA9IGNhbWVyYS52aWV3TWF0cml4Ll92O1xuICAgICAgY29uc3QgcHJvamVjdGlvbk1hdHJpeCA9IGNhbWVyYS5fcHJvamVjdGlvbk1hdHJpeEZvckdwdS5fdjtcbiAgICAgIGNvbnN0IG1hdHJpY2VzID0gdGhpcy5fX3Nsb3RNYXRyaWNlcztcbiAgICAgIGNvbnN0IG1hdHJpeE9mZnNldCA9IHNsb3QgKiAzMjtcbiAgICAgIC8vIFRoZSBwcmV2aW91cyBtYXRyaWNlcyBhcmUga2VwdCBwZXIgc2xvdCwgc28gYSB2aWV3IGlzIHJlYnVpbHQgb25seSB3aGVuIGl0cyBpbnB1dHMgY2hhbmdlZDogdGhlIGxpZ2h0cywgdGhlXG4gICAgICAvLyBjYW1lcmEgbWF0cmljZXMsIG9yIHRoZSBzbG90IGl0c2VsZiAoYSBuZXcgY2FtZXJhLCBvciBhIHJlYnVpbGQgZm9yY2VkIGJ5IHRoZSBHUFUgYnVpbGQpLlxuICAgICAgbGV0IGlzTWF0cml4Q2hhbmdlZCA9IGZhbHNlO1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCAxNjsgaSsrKSB7XG4gICAgICAgIGlmIChtYXRyaWNlc1ttYXRyaXhPZmZzZXQgKyBpXSAhPT0gdmlld01hdHJpeFtpXSB8fCBtYXRyaWNlc1ttYXRyaXhPZmZzZXQgKyAxNiArIGldICE9PSBwcm9qZWN0aW9uTWF0cml4W2ldKSB7XG4gICAgICAgICAgaXNNYXRyaXhDaGFuZ2VkID0gdHJ1ZTtcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgaWYgKGlzTGlnaHRzQ2hhbmdlZCB8fCBpc01hdHJpeENoYW5nZWQgfHwgIXRoaXMuX19zbG90VmFsaWRbc2xvdF0pIHtcbiAgICAgICAgbWF0cmljZXMuc2V0KHZpZXdNYXRyaXgsIG1hdHJpeE9mZnNldCk7XG4gICAgICAgIG1hdHJpY2VzLnNldChwcm9qZWN0aW9uTWF0cml4LCBtYXRyaXhPZmZzZXQgKyAxNik7XG4gICAgICAgIC8vIFRoZSBoZWFkZXIgaG9sZHMgdGhlIGNsaXAgcm93cywgdGhlIGRlcHRoIHJvdywgdGhlIGdyaWQgc2l6ZSBhbmQgdGhlIHNsaWNlIHJhbmdlIChzZWUgTGlnaHRDbHVzdGVyTGF5b3V0KS5cbiAgICAgICAgd3JpdGVMaWdodENsdXN0ZXJWaWV3SGVhZGVyKFxuICAgICAgICAgIHJlZ2lvbi5hcnJheSxcbiAgICAgICAgICAwLFxuICAgICAgICAgIHZpZXdNYXRyaXgsXG4gICAgICAgICAgcHJvamVjdGlvbk1hdHJpeCxcbiAgICAgICAgICB0aGlzLl9fc3BoZXJlcyxcbiAgICAgICAgICB0aGlzLl9fbG9jYWxDb3VudCxcbiAgICAgICAgICBsYXlvdXQsXG4gICAgICAgICAgY2FtZXJhLnpOZWFyLFxuICAgICAgICAgIGNhbWVyYS56RmFyXG4gICAgICAgICk7XG4gICAgICAgIC8vIFRoZSBsaWdodCBvcmRlciBhbmQgdGhlIHBlci1zbGljZSBsaWdodCByYW5nZXMgZm9yIHRoZSBidWlsZGVycyAoYW5kIHRoZSBHUFUgYnVpbGQgaW5wdXQgb2YgdGhlIHNsb3QpLlxuICAgICAgICB0aGlzLl9fcHJlcGFyZVZpZXdCdWlsZChyZWdpb24uYXJyYXksIHNsb3QsIGlzR3B1QnVpbGQsIGxheW91dCk7XG4gICAgICAgIHRoaXMuX19zbG90TG9jYWxDb3VudHNbc2xvdF0gPSB0aGlzLl9fbG9jYWxDb3VudDtcbiAgICAgICAgaWYgKCFpc0dwdUJ1aWxkKSB7XG4gICAgICAgICAgLy8gQ1BVIGJ1aWxkOiB3cml0ZSB0aGUgdGFibGUgYW5kIHRoZSBpbmRleCBsaXN0IGRpcmVjdGx5IGludG8gdGhlIHJlZ2lvbiBtZW1vcnkuIFRoZSBjb21wdXRlIHNoYWRlclxuICAgICAgICAgIC8vIHdyaXRlcyB0aGUgc2FtZSBieXRlcyBpbnRvIHRoZSBzYW1lIHJlZ2lvbiwgd2hpY2ggaXMgd2h5IHRoZSBzaGFkZXJzIGFuZCB0aGUgc3RyYXRlZ3kgZG8gbm90IGNhcmVcbiAgICAgICAgICAvLyB3aGljaCBiYWNrZW5kIGJ1aWx0IHRoZSB2aWV3LlxuICAgICAgICAgIHRoaXMuX19zY3JhdGNoID8/PSBjcmVhdGVMaWdodENsdXN0ZXJCdWlsZFNjcmF0Y2gobGF5b3V0KTtcbiAgICAgICAgICBidWlsZExpZ2h0Q2x1c3RlcnNPbkNwdShcbiAgICAgICAgICAgIHJlZ2lvbi5hcnJheSxcbiAgICAgICAgICAgIDAsXG4gICAgICAgICAgICBsYXlvdXQsXG4gICAgICAgICAgICB0aGlzLl9fc29ydGVkU3BoZXJlcyxcbiAgICAgICAgICAgIHRoaXMuX19zb3J0ZWRFbnRyaWVzLFxuICAgICAgICAgICAgdGhpcy5fX2xvY2FsQ291bnQsXG4gICAgICAgICAgICB0aGlzLl9fc2NyYXRjaFxuICAgICAgICAgICk7XG4gICAgICAgICAgLy8gT25seSB0aGUgdGFibGUgYW5kIHRoZSB1c2VkIHBhcnQgb2YgdGhlIGxpZ2h0IGluZGV4IGxpc3QgaGF2ZSB0byByZWFjaCB0aGUgR1BVLlxuICAgICAgICAgIGNvbnN0IHN0YXJ0ID0gKHJlZ2lvbi52ZWM0QmFzZSArIExpZ2h0Q2x1c3RlckxheW91dC52aWV3SGVhZGVyVmVjNENvdW50KSAqIDE2O1xuICAgICAgICAgIGNvbnN0IHVzZWRWZWM0Q291bnQgPSBsYXlvdXQudGFibGVWZWM0Q291bnQgKyB0aGlzLl9fc2NyYXRjaC51c2VkSW5kZXhWZWM0Q291bnQ7XG4gICAgICAgICAgdGhpcy5fX2RpcnR5Qnl0ZVJhbmdlcy5wdXNoKFtzdGFydCwgc3RhcnQgKyB1c2VkVmVjNENvdW50ICogMTZdKTtcbiAgICAgICAgfVxuICAgICAgICB0aGlzLl9fc2xvdFZhbGlkW3Nsb3RdID0gdHJ1ZTtcbiAgICAgICAgaXNDaGFuZ2VkID0gdHJ1ZTtcbiAgICAgIH1cblxuICAgICAgLy8gUHVibGlzaCB0aGUgcmVnaW9uIHRvIHRoZSBjYW1lcmEuIFRoZSBzaGFkZXJzIHJlYWQgdGhpcyB2YWx1ZSBhcyB0aGUgdmlldyBpbmRleCAoYHZpZXdCYXNlYCksIHNvIC0xIChzZXRcbiAgICAgIC8vIGFib3ZlIHdoZW4gdGhlIGNhbWVyYSBsb3N0IGl0cyB2aWV3KSBtYWtlcyB0aGVtIHVzZSB0aGUgYWxsLWxpZ2h0IGxpc3QuXG4gICAgICBjb25zdCB2aWV3SW5mbyA9IGNhbWVyYS5fbGlnaHRDbHVzdGVyVmlld0luZm9Gb3JHcHUuX3Y7XG4gICAgICBpZiAodmlld0luZm9bMF0gIT09IHJlZ2lvbi52ZWM0QmFzZSkge1xuICAgICAgICB2aWV3SW5mb1swXSA9IHJlZ2lvbi52ZWM0QmFzZTtcbiAgICAgICAgaXNDaGFuZ2VkID0gdHJ1ZTtcbiAgICAgIH1cbiAgICAgIHRoaXMuX19jYW1lcmFzV2l0aFZpZXcuYWRkKHNpZCk7XG4gICAgfVxuXG4gICAgLy8gVGhlIEdQVSBidWlsZCBuZWVkcyB0aGUgaW5wdXQgb2YgZXZlcnkgdmFsaWQgdmlldyAodG8gcmVidWlsZCB0aGVtIGFmdGVyIHRoZSBzdG9yYWdlIGJ1ZmZlciBpcyByZWNyZWF0ZWQpLFxuICAgIC8vIGFuZCB0aGUgaW5wdXQgb2YgZWFjaCB2aWV3IGlzIGtlcHQgaW4gdGhlIGJ1aWxkIGRhdGEgb2YgaXRzIHNsb3QuXG4gICAgdGhpcy5fX2dwdUJ1aWxkVmlld3MubGVuZ3RoID0gMDtcbiAgICBpZiAoaXNHcHVCdWlsZCkge1xuICAgICAgZm9yIChsZXQgc2xvdCA9IDA7IHNsb3QgPCBtYXhWaWV3TnVtYmVyOyBzbG90KyspIHtcbiAgICAgICAgY29uc3QgcmVnaW9uID0gdGhpcy5fX3ZpZXdSZWdpb25zW3Nsb3RdO1xuICAgICAgICBpZiAodGhpcy5fX3Nsb3RWYWxpZFtzbG90XSAmJiByZWdpb24gIT0gbnVsbCAmJiB0aGlzLl9fc2xvdENhbWVyYVNpZHNbc2xvdF0gPj0gMCkge1xuICAgICAgICAgIHRoaXMuX19ncHVCdWlsZFZpZXdzLnB1c2goe1xuICAgICAgICAgICAgdmlld1ZlYzRCYXNlOiByZWdpb24udmVjNEJhc2UsXG4gICAgICAgICAgICBsb2NhbENvdW50OiB0aGlzLl9fc2xvdExvY2FsQ291bnRzW3Nsb3RdLFxuICAgICAgICAgICAgZGF0YU9mZnNldDogc2xvdCAqIHRoaXMuX19ncHVCdWlsZFN0cmlkZSxcbiAgICAgICAgICB9KTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgICByZXR1cm4gaXNDaGFuZ2VkO1xuICB9XG5cbiAgLyoqXG4gICAqIFByZXBhcmVzIHRoZSBsaWdodCBvcmRlciBhbmQgdGhlIFogc2xpY2UgcmFuZ2VzIG9mIGEgdmlldyBmb3IgdGhlIGJ1aWxkZXJzLlxuICAgKlxuICAgKiBUaGUgbGlnaHRzIGFyZSBzb3J0ZWQgYnkgdGhlaXIgdmlldyBkZXB0aCB3aGVuIHRoZXJlIGFyZSBtb3JlIGxvY2FsIGxpZ2h0cyB0aGFuIHRoZSBjYXBhY2l0eSBvZiBhIGNsdXN0ZXIsIHNvXG4gICAqIHRoYXQgYSBjbHVzdGVyIHdoaWNoIGlzIGZ1bGwga2VlcHMgaXRzIG5lYXJlc3QgbGlnaHRzLiBPdGhlcndpc2UgdGhlIGxpZ2h0IGNvbXBvbmVudCBTSUQgb3JkZXIgaXMga2VwdCAobm9cbiAgICogY2x1c3RlciBjYW4gYmUgZnVsbCksIHdoaWNoIGtlZXBzIHRoZSByZXN1bHQgaWRlbnRpY2FsIHRvIGEgYnVpbGQgd2l0aG91dCBhIGNhcGFjaXR5LlxuICAgKlxuICAgKiBGb3IgdGhlIEdQVSBidWlsZCwgdGhlIHNvcnRlZCBzcGhlcmVzLCBlbnRyaWVzIGFuZCByYW5nZXMgYXJlIGNvcGllZCB0byB0aGUgR1BVIGJ1aWxkIGRhdGEgb2YgdGhlIHZpZXcuXG4gICAqL1xuICBwcml2YXRlIF9fcHJlcGFyZVZpZXdCdWlsZChoZWFkZXI6IEZsb2F0MzJBcnJheSwgc2xvdDogbnVtYmVyLCBpc0dwdUJ1aWxkOiBib29sZWFuLCBsYXlvdXQ6IExpZ2h0Q2x1c3RlclZpZXdMYXlvdXQpIHtcbiAgICBjb25zdCBsb2NhbENvdW50ID0gdGhpcy5fX2xvY2FsQ291bnQ7XG4gICAgY29uc3QgY2FwYWNpdHkgPSBsYXlvdXQuY2x1c3RlckxpZ2h0Q2FwYWNpdHk7XG4gICAgY29uc3QgZ3JpZFogPSBsYXlvdXQuZ3JpZFo7XG4gICAgY29uc3Qgc3BoZXJlcyA9IHRoaXMuX19zcGhlcmVzO1xuICAgIGNvbnN0IGxvY2FsRW50cmllcyA9IHRoaXMuX19sb2NhbEVudHJpZXM7XG4gICAgY29uc3Qgc29ydGVkU3BoZXJlcyA9IHRoaXMuX19zb3J0ZWRTcGhlcmVzO1xuICAgIGNvbnN0IHNvcnRlZEVudHJpZXMgPSB0aGlzLl9fc29ydGVkRW50cmllcztcbiAgICBjb25zdCByYW5nZXMgPSB0aGlzLl9fc2xpY2VSYW5nZXM7XG5cbiAgICBpZiAobG9jYWxDb3VudCA8PSBjYXBhY2l0eSkge1xuICAgICAgLy8gTm8gY2x1c3RlciBjYW4gYmUgZnVsbCwgc28ga2VlcCB0aGUgU0lEIG9yZGVyIGFuZCBsZXQgZXZlcnkgc2xpY2Ugc2NhbiBhbGwgbGlnaHRzLlxuICAgICAgLy8gRXZlcnkgc2xpY2UgcmFuZ2UgaXMgdGhlIHdob2xlIGxpc3Q6IDAgPSBubyBzb3J0aW5nIHdvcmsgYW5kIGEgYnVpbGQgaWRlbnRpY2FsIHRvIHRoZSB1bnNvcnRlZCBvcmRlci5cbiAgICAgIHNvcnRlZFNwaGVyZXMuc2V0KHNwaGVyZXMuc3ViYXJyYXkoMCwgbG9jYWxDb3VudCAqIDQpKTtcbiAgICAgIHNvcnRlZEVudHJpZXMuc2V0KGxvY2FsRW50cmllcy5zdWJhcnJheSgwLCBsb2NhbENvdW50KSk7XG4gICAgICBmb3IgKGxldCB6ID0gMDsgeiA8IGdyaWRaOyB6KyspIHtcbiAgICAgICAgcmFuZ2VzW3ogKiAyXSA9IDA7XG4gICAgICAgIHJhbmdlc1t6ICogMiArIDFdID0gbG9jYWxDb3VudDtcbiAgICAgIH1cbiAgICB9IGVsc2Uge1xuICAgICAgLy8gU29ydCB0aGUgbGlnaHRzIGJ5IHZpZXcgZGVwdGggKG5lYXJlc3QgZmlyc3QpLiBUaGUgZGVwdGggcm93IG9mIHRoZSB2aWV3IGhlYWRlciAoMTIuLjE1KSBpcyBhbHJlYWR5XG4gICAgICAvLyBub3JtYWxpemVkLCBzbyB0aGUgZGVwdGggaXMgYSBkaXN0YW5jZSBpbiB3b3JsZCB1bml0cyBhbmQgY2FuIGJlIGNvbXBhcmVkIGRpcmVjdGx5LlxuICAgICAgY29uc3QgZGVwdGhzID0gdGhpcy5fX3NvcnREZXB0aHM7XG4gICAgICBjb25zdCBvcmRlciA9IHRoaXMuX19zb3J0T3JkZXI7XG4gICAgICBvcmRlci5sZW5ndGggPSBsb2NhbENvdW50O1xuICAgICAgY29uc3QgZHggPSBoZWFkZXJbMTJdO1xuICAgICAgY29uc3QgZHkgPSBoZWFkZXJbMTNdO1xuICAgICAgY29uc3QgZHogPSBoZWFkZXJbMTRdO1xuICAgICAgY29uc3QgZHcgPSBoZWFkZXJbMTVdO1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBsb2NhbENvdW50OyBpKyspIHtcbiAgICAgICAgZGVwdGhzW2ldID0gZHggKiBzcGhlcmVzW2kgKiA0XSArIGR5ICogc3BoZXJlc1tpICogNCArIDFdICsgZHogKiBzcGhlcmVzW2kgKiA0ICsgMl0gKyBkdztcbiAgICAgICAgb3JkZXJbaV0gPSBpO1xuICAgICAgfVxuICAgICAgb3JkZXIuc29ydCgoYSwgYikgPT4gZGVwdGhzW2FdIC0gZGVwdGhzW2JdKTtcbiAgICAgIC8vIEFwcGx5IHRoZSBvcmRlciBvbmNlOiBib3RoIHRoZSBzcGhlcmVzIGFuZCB0aGUgZW50cmllcyBhcmUgcGFzc2VkIHRvIHRoZSBidWlsZGVycyBpbiB0aGlzIG9yZGVyLCBzbyBhXG4gICAgICAvLyBjbHVzdGVyIHRoYXQgcmVhY2hlcyBpdHMgY2FwYWNpdHkga2VlcHMgdGhlIG5lYXJlc3QgbGlnaHRzICh0aGUgYnVpbGRlcnMgc3RvcmUgdGhlIGZpcnN0IGxpZ2h0cyB0aGV5IHNlZSkuXG4gICAgICBmb3IgKGxldCBrID0gMDsgayA8IGxvY2FsQ291bnQ7IGsrKykge1xuICAgICAgICBjb25zdCBzcmMgPSBvcmRlcltrXTtcbiAgICAgICAgc29ydGVkU3BoZXJlc1trICogNF0gPSBzcGhlcmVzW3NyYyAqIDRdO1xuICAgICAgICBzb3J0ZWRTcGhlcmVzW2sgKiA0ICsgMV0gPSBzcGhlcmVzW3NyYyAqIDQgKyAxXTtcbiAgICAgICAgc29ydGVkU3BoZXJlc1trICogNCArIDJdID0gc3BoZXJlc1tzcmMgKiA0ICsgMl07XG4gICAgICAgIHNvcnRlZFNwaGVyZXNbayAqIDQgKyAzXSA9IHNwaGVyZXNbc3JjICogNCArIDNdO1xuICAgICAgICBzb3J0ZWRFbnRyaWVzW2tdID0gbG9jYWxFbnRyaWVzW3NyY107XG4gICAgICB9XG5cbiAgICAgIC8vIFRoZSByYW5nZSBvZiB0aGUgc29ydGVkIGxpZ2h0cyB3aG9zZSBzcGhlcmUgb3ZlcmxhcHMgdGhlIGRlcHRoIHJhbmdlIG9mIGVhY2ggc2xpY2UuIFRoZSBHUFUgYnVpbGQgdGVzdHNcbiAgICAgIC8vIG9ubHkgdGhlIGxpZ2h0cyBvZiB0aGUgcmFuZ2Ugb2YgdGhlIGNsdXN0ZXIncyBzbGljZSBpbnN0ZWFkIG9mIGFsbCBsaWdodHMuXG4gICAgICAvLyBUaGUgcmFuZ2VzIGFyZSBjb25zZXJ2YXRpdmUgKHRoZXkgY2FuIGluY2x1ZGUgbGlnaHRzIHRoYXQgZG8gbm90IG92ZXJsYXApLCB3aGljaCBvbmx5IGNvc3RzIGEgZmV3IHRlc3RzLlxuICAgICAgLy8gVGhlIGZpcnN0IGFuZCBsYXN0IHNsaWNlcyBleHRlbmQgdG8gaW5maW5pdHksIGxpa2UgdGhlIGNsdXN0ZXJzIGF0IHRoZSBib3JkZXIgb2YgdGhlIGdyaWQuXG4gICAgICBjb25zdCBzbGljZVNjYWxlID0gaGVhZGVyWzIwXTtcbiAgICAgIGNvbnN0IHNsaWNlQmlhcyA9IGhlYWRlclsyMV07XG4gICAgICBmb3IgKGxldCB6ID0gMDsgeiA8IGdyaWRaOyB6KyspIHtcbiAgICAgICAgY29uc3Qgc2xpY2VOZWFyID0geiA9PT0gMCA/IE51bWJlci5ORUdBVElWRV9JTkZJTklUWSA6IE1hdGguZXhwKCh6IC0gc2xpY2VCaWFzKSAvIHNsaWNlU2NhbGUpO1xuICAgICAgICBjb25zdCBzbGljZUZhciA9IHogPT09IGdyaWRaIC0gMSA/IE51bWJlci5QT1NJVElWRV9JTkZJTklUWSA6IE1hdGguZXhwKCh6ICsgMSAtIHNsaWNlQmlhcykgLyBzbGljZVNjYWxlKTtcbiAgICAgICAgbGV0IHN0YXJ0ID0gbG9jYWxDb3VudDtcbiAgICAgICAgbGV0IGVuZCA9IDA7XG4gICAgICAgIGZvciAobGV0IGsgPSAwOyBrIDwgbG9jYWxDb3VudDsgaysrKSB7XG4gICAgICAgICAgY29uc3Qgc3JjID0gb3JkZXJba107XG4gICAgICAgICAgY29uc3QgZCA9IGRlcHRoc1tzcmNdO1xuICAgICAgICAgIGNvbnN0IHIgPSBzcGhlcmVzW3NyYyAqIDQgKyAzXTtcbiAgICAgICAgICBpZiAoZCArIHIgPj0gc2xpY2VOZWFyICYmIGQgLSByIDw9IHNsaWNlRmFyKSB7XG4gICAgICAgICAgICBpZiAoayA8IHN0YXJ0KSBzdGFydCA9IGs7XG4gICAgICAgICAgICBpZiAoayArIDEgPiBlbmQpIGVuZCA9IGsgKyAxO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgICBpZiAoc3RhcnQgPj0gZW5kKSB7XG4gICAgICAgICAgc3RhcnQgPSAwO1xuICAgICAgICAgIGVuZCA9IDA7XG4gICAgICAgIH1cbiAgICAgICAgcmFuZ2VzW3ogKiAyXSA9IHN0YXJ0O1xuICAgICAgICByYW5nZXNbeiAqIDIgKyAxXSA9IGVuZDtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBpZiAoaXNHcHVCdWlsZCkge1xuICAgICAgLy8gQ29weSB0aGUgaW5wdXRzIGludG8gdGhlIHBlci1zbG90IGJ1aWxkIGRhdGEgb2YgV2ViR3B1TGlnaHRDbHVzdGVyQnVpbGRlci4gVGhlIHNsb3Qgc3RyaWRlIHJlc2VydmVzIHRoZVxuICAgICAgLy8gZnVsbCBjYXBhY2l0eSBmb3IgZXZlcnkgdmlldyAoc3BoZXJlcywgdGhlbiBlbnRyaWVzLCB0aGVuIHRoZSBwZXItc2xpY2UgcmFuZ2VzKSwgc28gYSB2aWV3IHdob3NlIGxpZ2h0XG4gICAgICAvLyBjb3VudCBzaHJpbmtzIGRvZXMgbm90IG1vdmUgdGhlIGRhdGEgb2YgdGhlIG90aGVyIHZpZXdzLCBhbmQgdGhlIHN0b3JhZ2UgYnVmZmVyIG9mZnNldHMgc3RheSB2YWxpZC5cbiAgICAgIGNvbnN0IGRhdGFPZmZzZXQgPSBzbG90ICogdGhpcy5fX2dwdUJ1aWxkU3RyaWRlO1xuICAgICAgY29uc3QgbG9jYWxDYXBhY2l0eSA9IHRoaXMuX19jYXBhY2l0eTtcbiAgICAgIGNvbnN0IGRhdGEgPSB0aGlzLl9fZ3B1QnVpbGREYXRhO1xuICAgICAgZGF0YS5zZXQoc29ydGVkU3BoZXJlcy5zdWJhcnJheSgwLCBsb2NhbENvdW50ICogNCksIGRhdGFPZmZzZXQpO1xuICAgICAgZGF0YS5zZXQoc29ydGVkRW50cmllcy5zdWJhcnJheSgwLCBsb2NhbENvdW50KSwgZGF0YU9mZnNldCArIGxvY2FsQ2FwYWNpdHkgKiA0KTtcbiAgICAgIGNvbnN0IHJhbmdlQmFzZSA9IGRhdGFPZmZzZXQgKyBsb2NhbENhcGFjaXR5ICogNTtcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgZ3JpZFogKiAyOyBpKyspIHtcbiAgICAgICAgZGF0YVtyYW5nZUJhc2UgKyBpXSA9IHJhbmdlc1tpXTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQWxsb2NhdGVzIGEgcmVnaW9uIGluIHRoZSBHUFUgaW5zdGFuY2UgZGF0YS4gUmV0dXJucyB1bmRlZmluZWQgKGFuZCBkaXNhYmxlcyB0aGUgY2x1c3RlcnMpIHdoZW4gaXQgZmFpbHMuXG4gICAqXG4gICAqIFRoZSByZWdpb24gaXMgb3JkaW5hcnkgR1BVIGluc3RhbmNlIGRhdGE6IHRoZSBXZWJHTDIgZGF0YSB0ZXh0dXJlIC8gdGhlIFdlYkdQVSBzdG9yYWdlIGJ1ZmZlci4gVGhhdCBpcyB3aHkgdGhlXG4gICAqIHNoYWRlcnMgY2FuIHJlYWQgdGhlIHRhYmxlIHdpdGggdGhlIHNhbWUgYGZldGNoRWxlbWVudGAgLyBgZ2V0X2NsdXN0ZXJlZExpZ2h0RGF0YWAgYWNjZXNzb3IgYXMgYW55IG90aGVyIGRhdGEsXG4gICAqIGFuZCB3aHkgdGhlIHN0cmF0ZWdpZXMgaGF2ZSB0byBza2lwIGl0IGluIHRoZSBnZW5lcmljIHVwbG9hZCAoc2VlIGBfZ2V0RXhjbHVkZWRCeXRlUmFuZ2VzYCkuXG4gICAqL1xuICBwcml2YXRlIF9fYWxsb2NhdGUodmVjNENvdW50OiBudW1iZXIpOiBHcHVEYXRhUmVnaW9uIHwgdW5kZWZpbmVkIHtcbiAgICBjb25zdCBtZW1vcnlNYW5hZ2VyID0gdGhpcy5fX2VuZ2luZS5tZW1vcnlNYW5hZ2VyO1xuICAgIGNvbnN0IGJ5dGVMZW5ndGggPSB2ZWM0Q291bnQgKiAxNjtcbiAgICAvLyBUaGUgR1BVIGluc3RhbmNlIGRhdGEgY2FuIGJlIHNwbGl0IG92ZXIgc2V2ZXJhbCBidWZmZXJzIChCdWZmZXJVc2UgbGF5ZXJzKTsgdGhlIGZpcnN0IG9uZSB3aXRoIHJvb20gd2lucy5cbiAgICBjb25zdCBsYXllckNvdW50ID0gdGhpcy5fX2VuZ2luZS5jb25maWcuYnVmZmVyU2l6ZURpdmlzaW9uUmF0aW9zRm9yR1BVSW5zdGFuY2VEYXRhVXNhZ2UubGVuZ3RoO1xuICAgIGZvciAobGV0IGxheWVyID0gMDsgbGF5ZXIgPCBsYXllckNvdW50OyBsYXllcisrKSB7XG4gICAgICBjb25zdCBidWZmZXIgPSBtZW1vcnlNYW5hZ2VyLmNyZWF0ZU9yR2V0QnVmZmVyKEJ1ZmZlclVzZS5HUFVJbnN0YW5jZURhdGEsIGxheWVyKTtcbiAgICAgIGlmIChidWZmZXIuYnl0ZUxlbmd0aCAtIGJ1ZmZlci50YWtlblNpemVJbkJ5dGUgPCBieXRlTGVuZ3RoKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgYnVmZmVyVmlld1Jlc3VsdCA9IGJ1ZmZlci50YWtlQnVmZmVyVmlldyh7IGJ5dGVMZW5ndGhUb05lZWQ6IGJ5dGVMZW5ndGgsIGJ5dGVTdHJpZGU6IDAgfSk7XG4gICAgICBpZiAoYnVmZmVyVmlld1Jlc3VsdC5pc0VycigpKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgYnVmZmVyVmlldyA9IGJ1ZmZlclZpZXdSZXN1bHQuZ2V0KCk7XG4gICAgICAvLyBUaGUgYmFzZSBvZmZzZXQgaW4gdGhlIHdob2xlIGluc3RhbmNlIGRhdGEgKGFsbCBsYXllcnMpLCBzbyBgdmVjNEJhc2VgIGlzIGRpcmVjdGx5IHVzYWJsZSBhcyBhIHNoYWRlciBpbmRleC5cbiAgICAgIGNvbnN0IGJ5dGVPZmZzZXQgPVxuICAgICAgICBtZW1vcnlNYW5hZ2VyLmdldEJ5dGVPZmZzZXRPZkV4aXN0aW5nQnVmZmVycyhCdWZmZXJVc2UuR1BVSW5zdGFuY2VEYXRhLCBidWZmZXIuaW5kZXhPZlRoZUJ1ZmZlclVzYWdlKSArXG4gICAgICAgIGJ1ZmZlclZpZXcuYnl0ZU9mZnNldEluQnVmZmVyO1xuICAgICAgY29uc3QgYXJyYXkgPSBuZXcgRmxvYXQzMkFycmF5KFxuICAgICAgICBidWZmZXIuZ2V0QXJyYXlCdWZmZXIoKSxcbiAgICAgICAgYnVmZmVyVmlldy5ieXRlT2Zmc2V0SW5SYXdBcnJheUJ1ZmZlck9mQnVmZmVyLFxuICAgICAgICB2ZWM0Q291bnQgKiA0XG4gICAgICApO1xuICAgICAgLy8gWmVybyB0aGUgcmVnaW9uOiBzdGFsZSBkYXRhIGZyb20gYSBwcmV2aW91cyBhbGxvY2F0aW9uIGNvdWxkIGJlIHJlYWQgYmVmb3JlIHRoZSBmaXJzdCBidWlsZCB3cml0ZXMgaXRcbiAgICAgIC8vICh0aGUgR1BVIGJ1aWxkIGFmdGVyIGEgc3RvcmFnZSBidWZmZXIgcmVjcmVhdGlvbiBpbiBwYXJ0aWN1bGFyKS5cbiAgICAgIGFycmF5LmZpbGwoMCk7XG4gICAgICByZXR1cm4geyBhcnJheSwgdmVjNEJhc2U6IGJ5dGVPZmZzZXQgLyAxNiB9O1xuICAgIH1cbiAgICBMb2dnZXIuZGVmYXVsdC53YXJuKCdMaWdodENsdXN0ZXJTeXN0ZW06IEZhaWxlZCB0byBhbGxvY2F0ZSB0aGUgbGlnaHQgY2x1c3RlciBkYXRhLiBBbGwgbGlnaHRzIGFyZSBldmFsdWF0ZWQuJyk7XG4gICAgdGhpcy5fX2lzQWxsb2NhdGlvbkZhaWxlZCA9IHRydWU7XG4gICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUFBLFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMsc0JBQXNCO0FBQy9CLFNBQVMsaUJBQWlCO0FBQzFCLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsY0FBYztBQUd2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bWJpZW50U3VtIiwgIl9fY2FwYWNpdHkiLCAiX19lbnRyaWVzIiwgIl9fcHJldkVudHJpZXMiLCAiX19zcGhlcmVzIiwgIl9fcHJldlNwaGVyZXMiLCAiX19sb2NhbEVudHJpZXMiLCAiX19hbGxDb3VudCIsICJfX2dsb2JhbENvdW50IiwgIl9fbG9jYWxDb3VudCIsICJfX2VtaXR0aW5nTG9jYWxDb3VudCIsICJfX3ByZXZBbGxDb3VudCIsICJfX3ByZXZHbG9iYWxDb3VudCIsICJfX3ByZXZTcGhlcmVWZWM0QmFzZSIsICJfX3ZpZXdSZWdpb25zIiwgIl9fc2xvdENhbWVyYVNpZHMiLCAiX19zbG90VmFsaWQiLCAiX19zbG90TWF0cmljZXMiLCAiX19jYW1lcmFzV2l0aFZpZXciLCAiX19pc0FsbG9jYXRpb25GYWlsZWQiLCAiX19pc0NhcGFjaXR5V2FybmVkIiwgIl9fc29ydE9yZGVyIiwgIl9fc29ydERlcHRocyIsICJfX3NvcnRlZFNwaGVyZXMiLCAiX19zb3J0ZWRFbnRyaWVzIiwgIl9fc2xpY2VSYW5nZXMiLCAiX19ncHVCdWlsZERhdGEiLCAiX19ncHVCdWlsZFN0cmlkZSIsICJfX2dwdUJ1aWxkVmlld3MiLCAiX19zbG90TG9jYWxDb3VudHMiLCAiX19leGNsdWRlZEJ5dGVSYW5nZXMiLCAiX19kaXJ0eUJ5dGVSYW5nZXMiLCAiX192aWV3VW5pZm9ybURhdGEiLCAiX19lbmdpbmUiLCAiX19sYXlvdXQiLCAiX19pbml0aWFsaXplIiwgIl9fY29sbGVjdExpZ2h0cyIsICJfX3dyaXRlQW1iaWVudERhdGEiLCAiX19jb2xsZWN0Q2FtZXJhcyIsICJfX3dyaXRlR2xvYmFsRGF0YSIsICJfX2Fzc2lnblZpZXdzIiwgIl9fZ2xvYmFsRGF0YSIsICJfX2FtYmllbnREYXRhIiwgIl9fYWxsb2NhdGUiLCAiX19wcmVwYXJlVmlld0J1aWxkIiwgIl9fc2NyYXRjaCJdCn0K
