// src/foundation/renderer/lightCluster/LightClusterSystem.ts
import { CameraComponent } from "../../components/Camera/CameraComponent.js";
import { LightComponent } from "../../components/Light/LightComponent.js";
import { BufferUse } from "../../definitions/BufferUse.js";
import { ProcessApproach } from "../../definitions/ProcessApproach.js";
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
    this.jz = 0;
    this.vz = -1;
    /** The ambient sum of the current frame, collected by __collectLights(). */
    this.lz = new Float64Array(3);
    this.Oy = 0;
    // The light lists of the current and the previous frame (for change detection)
    this._y = new Float64Array(0);
    this.$y = new Float64Array(0);
    this.Xy = new Float64Array(0);
    this.az = new Float64Array(0);
    this.bz = new Float64Array(0);
    this.cz = 0;
    this.mz = 0;
    this.Ry = 0;
    /** The number of local lights that emit light (counted for Config.clusteredForwardMinLocalLightNumber). */
    this.nz = 0;
    this.oz = -1;
    this.pz = -1;
    this.Gz = -1;
    this.Sy = [];
    /** The camera component SID of each view slot (-1: free). */
    this.Py = [];
    /** Whether each view slot holds valid clusters for its camera, the current lights and the matrices below. */
    this.Ty = [];
    /** The view and projection matrices each view slot was built with. */
    this.qz = new Float32Array(0);
    /** The cameras whose `lightClusterViewInfo` currently points to a view region. */
    this.Yy = /* @__PURE__ */ new Set();
    this.rz = false;
    this.sz = false;
    /** The order of the local lights of the view being built, sorted by view depth when the number of lights is large. */
    this.wz = [];
    this.tz = new Float64Array(0);
    this.dz = new Float64Array(0);
    this.ez = new Float64Array(0);
    this.uz = new Uint32Array(0);
    /** The GPU build inputs (sorted spheres, entries and slice ranges) of the views, stored per view slot. */
    this.fz = new Float32Array(0);
    this.Uy = 0;
    this.Vy = [];
    /** The number of local lights of the view built in each slot. */
    this.gz = [];
    /**
     * The byte ranges (in the GPU instance data) of the cluster tables and light index lists of the views. They are
     * large and written by this system or the compute shaders, so the generic upload of the GPU instance data skips them.
     */
    this.hz = [];
    /** The byte ranges built on the CPU since the last upload, which the rendering strategy uploads separately. */
    this.iz = [];
    /** The data of `u_lightClusterView` of the WebGL2 shaders (7 vec4). */
    this.xz = new Float32Array(LightClusterLayout.viewHeaderVec4Count * 4 + 4);
    this.c = engine;
  }
  /**
   * Incremented whenever this system writes to the GPU instance data.
   */
  get dataVersion() {
    return this.jz;
  }
  /**
   * Whether the cluster tables are built by WebGPU compute shaders instead of the CPU.
   */
  get isGpuBuild() {
    return this.c.config.clusteredForwardBuildMode === "auto" && this.c.engineState.currentProcessApproach === ProcessApproach.WebGPU;
  }
  /**
   * The parameters of the views to build on the GPU, or undefined when nothing has to be built on the GPU.
   *
   * @internal
   */
  _getGpuBuildParams() {
    if (!this.isGpuBuild || this.Vy.length === 0 || this.Qy == null) {
      return void 0;
    }
    return {
      views: this.Vy,
      data: this.fz,
      dataStride: this.Uy,
      localCapacity: this.Oy,
      layout: this.Qy
    };
  }
  /**
   * The byte ranges of the GPU instance data that the generic upload must skip, sorted by the start.
   * The ranges are uploaded by `_takeDirtyByteRanges` (CPU build) or written by the compute shaders (GPU build).
   *
   * @internal
   */
  _getExcludedByteRanges() {
    return this.hz;
  }
  /**
   * Returns the byte ranges of the GPU instance data built on the CPU since the last call, and clears them.
   * The rendering strategy uploads them after the generic upload.
   *
   * @internal
   */
  _takeDirtyByteRanges() {
    const ranges = this.iz;
    this.iz = [];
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
    const data = this.xz;
    const headerLength = LightClusterLayout.viewHeaderVec4Count * 4;
    const slot = cameraSid >= 0 ? this.Py.indexOf(cameraSid) : -1;
    const region = slot >= 0 ? this.Sy[slot] : void 0;
    if (region == null || !this.Yy.has(cameraSid)) {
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
    if (!this.yz()) {
      return;
    }
    let isChanged = this.zz();
    const isLightsChanged = isChanged;
    const isAmbientChanged = this.Az();
    const config = this.c.config;
    const isGpuBuild = this.isGpuBuild;
    const maxViewNumber = Math.max(0, Math.floor(config.clusteredForwardMaxViewNumber));
    const minLocalLightNumber = Math.max(1, Math.floor(config.clusteredForwardMinLocalLightNumber));
    const cameraSids = config.isClusteredForwardEnabled && this.nz >= minLocalLightNumber && maxViewNumber > 0 && !this.rz ? this.Bz(expressions) : [];
    if (isLightsChanged) {
      this.Cz();
      isChanged = true;
    }
    this.Vy.length = 0;
    isChanged = this.Dz(cameraSids, maxViewNumber, isLightsChanged, isGpuBuild) || isChanged;
    if (isChanged || isAmbientChanged) {
      this.jz++;
    }
  }
  yz() {
    if (this.Wy != null) {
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
    this.Wy = value._v;
    this.kz = ambientValue._v;
    this.vz = engine.globalDataRepository.getLocationOffsetOfProperty("clusteredLightData");
    const config = engine.config;
    this.Oy = Math.min(
      getLightListCapacity(config.maxLightListLength),
      (this.Wy.length / 4 - LightClusterLayout.globalHeaderVec4Count) * 4
    );
    this._y = new Float64Array(this.Oy);
    this.$y = new Float64Array(this.Oy);
    this.Xy = new Float64Array(this.Oy * 4);
    this.az = new Float64Array(this.Oy * 4);
    this.bz = new Float64Array(this.Oy);
    this.Qy = getLightClusterViewLayout(
      config.clusteredForwardGridSize,
      config.clusteredForwardLightCapacityPerCluster
    );
    this.tz = new Float64Array(this.Oy);
    this.dz = new Float64Array(this.Oy * 4);
    this.ez = new Float64Array(this.Oy);
    this.uz = new Uint32Array(this.Qy.gridZ * 2);
    const maxViewNumber = Math.max(0, Math.floor(config.clusteredForwardMaxViewNumber));
    this.Uy = this.Oy * 5 + this.Qy.gridZ * 2;
    this.fz = new Float32Array(maxViewNumber * this.Uy);
    this.Py = new Array(maxViewNumber).fill(-1);
    this.Ty = new Array(maxViewNumber).fill(false);
    this.gz = new Array(maxViewNumber).fill(0);
    this.qz = new Float32Array(maxViewNumber * 32);
    this.Sy = new Array(maxViewNumber).fill(void 0);
    return true;
  }
  /**
   * Collects the enabled lights into the all-light list and the local light spheres.
   * @returns true if the lists changed since the previous frame
   */
  zz() {
    const lightComponents = this.c.componentRepository._getComponents(LightComponent);
    const capacity = this.Oy;
    const entries = this._y;
    const spheres = this.Xy;
    const localEntries = this.bz;
    const maxShadowSlot = Math.min(this.c.config.maxLightNumber - 1, MaxPackableShadowSlot);
    let globalCount = 0;
    let localCount = 0;
    let emittingLocalCount = 0;
    let isCapacityExceeded = false;
    const ambientSum = this.lz;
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
    if (isCapacityExceeded && !this.sz) {
      Logger.default.warn(
        `LightClusterSystem: The number of enabled lights exceeds Config.maxLightListLength (${capacity}). The other lights are ignored.`
      );
      this.sz = true;
    }
    entries.set(localEntries.subarray(0, localCount), globalCount);
    const allCount = globalCount + localCount;
    this.cz = allCount;
    this.mz = globalCount;
    this.Ry = localCount;
    this.nz = emittingLocalCount;
    let isChanged = allCount !== this.oz || globalCount !== this.pz;
    if (!isChanged) {
      for (let i = 0; i < allCount; i++) {
        if (entries[i] !== this.$y[i]) {
          isChanged = true;
          break;
        }
      }
    }
    if (!isChanged) {
      for (let i = 0; i < localCount * 4; i++) {
        if (spheres[i] !== this.az[i]) {
          isChanged = true;
          break;
        }
      }
    }
    if (isChanged) {
      this.$y.set(entries.subarray(0, allCount));
      this.az.set(spheres.subarray(0, localCount * 4));
      this.oz = allCount;
      this.pz = globalCount;
    }
    return isChanged;
  }
  /**
   * Writes the sum of the ambient lights (collected by __collectLights) into the `ambientLightIntensity` global
   * property.
   * @returns true if the value changed
   */
  Az() {
    const data = this.kz;
    const sum = this.lz;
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
  Cz() {
    const data = this.Wy;
    data[0] = this.cz;
    data[1] = this.mz;
    data[2] = this.Ry;
    data[3] = -1;
    const offset = LightClusterLayout.globalHeaderVec4Count * 4;
    data.set(this._y.subarray(0, this.cz), offset);
  }
  /**
   * Lists the cameras of the render passes that may draw lit materials, in the order of the render passes.
   * The rules are the same as the camera selection of the rendering strategies.
   */
  Bz(expressions) {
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
  Dz(cameraSids, maxViewNumber, isLightsChanged, isGpuBuild) {
    var _a, _b;
    const engine = this.c;
    const layout = this.Qy;
    let isChanged = false;
    const newSlotCameraSids = new Array(maxViewNumber).fill(-1);
    for (const sid of cameraSids) {
      const slot = this.Py.indexOf(sid);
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
    for (const sid of Array.from(this.Yy)) {
      if (!newSlotCameraSids.includes(sid)) {
        const camera = engine.componentRepository.getComponent(CameraComponent, sid);
        if (camera != null && camera._lightClusterViewInfoForGpu._v[0] !== -1) {
          camera._lightClusterViewInfoForGpu._v[0] = -1;
          isChanged = true;
        }
        this.Yy.delete(sid);
      }
    }
    for (let slot = 0; slot < maxViewNumber; slot++) {
      const sid = newSlotCameraSids[slot];
      if (sid !== this.Py[slot]) {
        this.Py[slot] = sid;
        this.Ty[slot] = false;
      }
      if (sid < 0) {
        continue;
      }
      const camera = engine.componentRepository.getComponent(CameraComponent, sid);
      if (camera == null) {
        this.Py[slot] = -1;
        continue;
      }
      let region = this.Sy[slot];
      if (region == null) {
        region = this.Ez(layout.viewVec4Count);
        if (region == null) {
          this.Py[slot] = -1;
          continue;
        }
        this.Sy[slot] = region;
        const start = (region.vec4Base + LightClusterLayout.viewHeaderVec4Count) * 16;
        this.hz.push([start, (region.vec4Base + layout.viewVec4Count) * 16]);
        this.hz.sort((a, b) => a[0] - b[0]);
      }
      const viewMatrix = camera.viewMatrix._v;
      const projectionMatrix = camera._projectionMatrixForGpu._v;
      const matrices = this.qz;
      const matrixOffset = slot * 32;
      let isMatrixChanged = false;
      for (let i = 0; i < 16; i++) {
        if (matrices[matrixOffset + i] !== viewMatrix[i] || matrices[matrixOffset + 16 + i] !== projectionMatrix[i]) {
          isMatrixChanged = true;
          break;
        }
      }
      if (isLightsChanged || isMatrixChanged || !this.Ty[slot]) {
        matrices.set(viewMatrix, matrixOffset);
        matrices.set(projectionMatrix, matrixOffset + 16);
        writeLightClusterViewHeader(
          region.array,
          0,
          viewMatrix,
          projectionMatrix,
          this.Xy,
          this.Ry,
          layout,
          camera.zNear,
          camera.zFar
        );
        this.Fz(region.array, slot, isGpuBuild, layout);
        this.gz[slot] = this.Ry;
        if (!isGpuBuild) {
          (_b = this[_a = "Zy"]) != null ? _b : this[_a] = createLightClusterBuildScratch(layout);
          buildLightClustersOnCpu(
            region.array,
            0,
            layout,
            this.dz,
            this.ez,
            this.Ry,
            this.Zy
          );
          const start = (region.vec4Base + LightClusterLayout.viewHeaderVec4Count) * 16;
          const usedVec4Count = layout.tableVec4Count + this.Zy.usedIndexVec4Count;
          this.iz.push([start, start + usedVec4Count * 16]);
        }
        this.Ty[slot] = true;
        isChanged = true;
      }
      const viewInfo = camera._lightClusterViewInfoForGpu._v;
      if (viewInfo[0] !== region.vec4Base) {
        viewInfo[0] = region.vec4Base;
        isChanged = true;
      }
      this.Yy.add(sid);
    }
    this.Vy.length = 0;
    if (isGpuBuild) {
      for (let slot = 0; slot < maxViewNumber; slot++) {
        const region = this.Sy[slot];
        if (this.Ty[slot] && region != null && this.Py[slot] >= 0) {
          this.Vy.push({
            viewVec4Base: region.vec4Base,
            localCount: this.gz[slot],
            dataOffset: slot * this.Uy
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
  Fz(header, slot, isGpuBuild, layout) {
    const localCount = this.Ry;
    const capacity = layout.clusterLightCapacity;
    const gridZ = layout.gridZ;
    const spheres = this.Xy;
    const localEntries = this.bz;
    const sortedSpheres = this.dz;
    const sortedEntries = this.ez;
    const ranges = this.uz;
    if (localCount <= capacity) {
      sortedSpheres.set(spheres.subarray(0, localCount * 4));
      sortedEntries.set(localEntries.subarray(0, localCount));
      for (let z = 0; z < gridZ; z++) {
        ranges[z * 2] = 0;
        ranges[z * 2 + 1] = localCount;
      }
    } else {
      const depths = this.tz;
      const order = this.wz;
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
      const dataOffset = slot * this.Uy;
      const localCapacity = this.Oy;
      const data = this.fz;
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
  Ez(vec4Count) {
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
    this.rz = true;
    return void 0;
  }
};
export {
  LightClusterSystem
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vcmVuZGVyZXIvbGlnaHRDbHVzdGVyL0xpZ2h0Q2x1c3RlclN5c3RlbS50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHsgQ2FtZXJhQ29tcG9uZW50IH0gZnJvbSAnLi4vLi4vY29tcG9uZW50cy9DYW1lcmEvQ2FtZXJhQ29tcG9uZW50JztcbmltcG9ydCB7IExpZ2h0Q29tcG9uZW50IH0gZnJvbSAnLi4vLi4vY29tcG9uZW50cy9MaWdodC9MaWdodENvbXBvbmVudCc7XG5pbXBvcnQgeyBCdWZmZXJVc2UgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9CdWZmZXJVc2UnO1xuaW1wb3J0IHsgUHJvY2Vzc0FwcHJvYWNoIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvUHJvY2Vzc0FwcHJvYWNoJztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uLy4uL21pc2MvTG9nZ2VyJztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vLi4vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgdHlwZSB7IEV4cHJlc3Npb24gfSBmcm9tICcuLi9FeHByZXNzaW9uJztcbmltcG9ydCB7XG4gIGJ1aWxkTGlnaHRDbHVzdGVyc09uQ3B1LFxuICBjb21wdXRlTGlnaHRCb3VuZGluZ1NwaGVyZSxcbiAgY3JlYXRlTGlnaHRDbHVzdGVyQnVpbGRTY3JhdGNoLFxuICB0eXBlIExpZ2h0Q2x1c3RlckJ1aWxkU2NyYXRjaCxcbiAgd3JpdGVMaWdodENsdXN0ZXJWaWV3SGVhZGVyLFxufSBmcm9tICcuL0xpZ2h0Q2x1c3RlckJ1aWxkZXInO1xuaW1wb3J0IHtcbiAgZ2V0TGlnaHRDbHVzdGVyVmlld0xheW91dCxcbiAgZ2V0TGlnaHRMaXN0Q2FwYWNpdHksXG4gIExpZ2h0Q2x1c3RlckxheW91dCxcbiAgdHlwZSBMaWdodENsdXN0ZXJWaWV3TGF5b3V0LFxuICBwYWNrTGlnaHRFbnRyeSxcbn0gZnJvbSAnLi9MaWdodENsdXN0ZXJMYXlvdXQnO1xuXG4vKiogQSByZWdpb24gb2YgdGhlIEdQVSBpbnN0YW5jZSBkYXRhIG93bmVkIGJ5IHRoZSBsaWdodCBjbHVzdGVyIHN5c3RlbS4gKi9cbnR5cGUgR3B1RGF0YVJlZ2lvbiA9IHtcbiAgLyoqIFRoZSBDUFUgbWVtb3J5IG9mIHRoZSByZWdpb24gKHVwbG9hZGVkIHRvIHRoZSBHUFUgd2l0aCB0aGUgb3RoZXIgR1BVIGluc3RhbmNlIGRhdGEpLiAqL1xuICBhcnJheTogRmxvYXQzMkFycmF5O1xuICAvKiogVGhlIHZlYzQgaW5kZXggb2YgdGhlIHJlZ2lvbiBpbiB0aGUgR1BVIGluc3RhbmNlIGRhdGEuICovXG4gIHZlYzRCYXNlOiBudW1iZXI7XG59O1xuXG4vKipcbiAqIFRoZSBwYXJhbWV0ZXJzIG9mIHRoZSBsaWdodCBjbHVzdGVyIGJ1aWxkIG9uIHRoZSBHUFUgKFdlYkdQVSBjb21wdXRlIHNoYWRlcnMpLlxuICpcbiAqIEBpbnRlcm5hbFxuICovXG5leHBvcnQgdHlwZSBMaWdodENsdXN0ZXJHcHVCdWlsZFZpZXcgPSB7XG4gIC8qKiBUaGUgdmVjNCBpbmRleCBvZiB0aGUgdmlldyByZWdpb24gdG8gYnVpbGQuICovXG4gIHZpZXdWZWM0QmFzZTogbnVtYmVyO1xuICAvKiogVGhlIG51bWJlciBvZiBsb2NhbCBsaWdodHMgb2YgdGhlIHZpZXcuICovXG4gIGxvY2FsQ291bnQ6IG51bWJlcjtcbiAgLyoqIFRoZSBmbG9hdCBvZmZzZXQgb2YgdGhlIHZpZXcgaW4gYGRhdGFgLiAqL1xuICBkYXRhT2Zmc2V0OiBudW1iZXI7XG59O1xuXG5leHBvcnQgdHlwZSBMaWdodENsdXN0ZXJHcHVCdWlsZFBhcmFtcyA9IHtcbiAgdmlld3M6IHJlYWRvbmx5IExpZ2h0Q2x1c3RlckdwdUJ1aWxkVmlld1tdO1xuICAvKiogVGhlIHNvcnRlZCBsaWdodCBzcGhlcmVzLCBlbnRyaWVzIGFuZCBaIHNsaWNlIHJhbmdlcyBvZiB0aGUgdmlld3MsIGBkYXRhU3RyaWRlYCBmbG9hdHMgcGVyIHZpZXcuICovXG4gIGRhdGE6IEZsb2F0MzJBcnJheTtcbiAgZGF0YVN0cmlkZTogbnVtYmVyO1xuICAvKiogVGhlIG1heGltdW0gbnVtYmVyIG9mIGxvY2FsIGxpZ2h0cyBzdG9yZWQgaW4gdGhlIGJ1aWxkIGRhdGEgb2YgYSB2aWV3LiAqL1xuICBsb2NhbENhcGFjaXR5OiBudW1iZXI7XG4gIGxheW91dDogTGlnaHRDbHVzdGVyVmlld0xheW91dDtcbn07XG5cbi8qKiBUaGUgbWF4aW11bSBzaGFkb3cgc2xvdCB0aGF0IGNhbiBiZSBwYWNrZWQgaW50byBhIGxpZ2h0IGVudHJ5IGV4YWN0bHkgKGVudHJpZXMgbXVzdCBzdGF5IGJlbG93IDJeMjQpLiAqL1xuY29uc3QgTWF4UGFja2FibGVTaGFkb3dTbG90ID0gMjU0O1xuXG4vKipcbiAqIEJ1aWxkcyB0aGUgbGlnaHQgbGlzdHMgb2YgQ2x1c3RlcmVkIEZvcndhcmQgcmVuZGVyaW5nIG9uY2UgcGVyIGZyYW1lLlxuICpcbiAqIC0gRXZlcnkgZW5hYmxlZCBsaWdodCBpcyB3cml0dGVuIHRvIHRoZSBhbGwtbGlnaHQgbGlzdCBvZiB0aGUgYGNsdXN0ZXJlZExpZ2h0RGF0YWAgZ2xvYmFsIHByb3BlcnR5XG4gKiAgIChsaWdodHMgdGhhdCBjYW4gbm90IGJlIGN1bGxlZCBmaXJzdCwgdGhlbiB0aGUgbG9jYWwgbGlnaHRzLCBlYWNoIHNvcnRlZCBieSB0aGUgY29tcG9uZW50IFNJRCkuXG4gKiAgIEFtYmllbnQgbGlnaHRzIGFyZSB0aGUgZXhjZXB0aW9uOiB0aGVpciAoY29sb3IgKiBpbnRlbnNpdHkpIGlzIHN1bW1lZCBpbnRvIHRoZSBgYW1iaWVudExpZ2h0SW50ZW5zaXR5YFxuICogICBnbG9iYWwgcHJvcGVydHksIHdoaWNoIHRoZSBzaGFkZXJzIGFkZCBvbmNlIHBlciBmcmFnbWVudC5cbiAqIC0gRm9yIGVhY2ggY2FtZXJhIHVzZWQgYnkgdGhlIHJlbmRlciBwYXNzZXMgb2YgdGhlIGZyYW1lICh1cCB0byBgQ29uZmlnLmNsdXN0ZXJlZEZvcndhcmRNYXhWaWV3TnVtYmVyYCksXG4gKiAgIGEgdmlldyByZWdpb24gd2l0aCB0aGUgY2x1c3RlciBncmlkIGlzIGJ1aWx0IHdoZW4gdGhlcmUgYXJlIGxvY2FsIGxpZ2h0cywgYW5kIHRoZSBjYW1lcmEnc1xuICogICBgbGlnaHRDbHVzdGVyVmlld0luZm9gIHBvaW50cyB0byBpdC4gT3RoZXIgY2FtZXJhcyB1c2UgdGhlIGFsbC1saWdodCBsaXN0LlxuICpcbiAqIFRoZSBsaWdodCBkYXRhIGlzIHJlYWQgZnJvbSB0aGUgR1BVIGluc3RhbmNlIGRhdGEgb2YgdGhlIGxpZ2h0IGNvbXBvbmVudHMgKHRoZSB2YWx1ZXMgdGhlIHNoYWRlcnMgc2VlKSxcbiAqIHNvIHRoZSBjbHVzdGVycyBhbHdheXMgbWF0Y2ggdGhlIGxpZ2h0cyB0aGUgc2hhZGVycyBldmFsdWF0ZS5cbiAqXG4gKiBUaGUgZGF0YSBsaXZlcyBpbiB0aGUgR1BVIGluc3RhbmNlIGRhdGEsIHNvIGl0IGlzIHVwbG9hZGVkIGJ5IHRoZSByZW5kZXJpbmcgc3RyYXRlZ3kuIGBkYXRhVmVyc2lvbmAgY2hhbmdlc1xuICogd2hlbmV2ZXIgdGhpcyBzeXN0ZW0gd3JpdGVzIHRoZSBkYXRhLCBhbmQgdGhlIHN0cmF0ZWdpZXMgdXBsb2FkIHRoZSBkYXRhIHdoZW4gaXQgY2hhbmdlcy5cbiAqXG4gKiAjIyBSZWFkaW5nIGd1aWRlICh0aGUgb3JkZXIgb2YgdGhlIGNvZGUgYmVsb3cpXG4gKiAxLiBgdXBkYXRlKClgIGlzIHRoZSBmcmFtZSBlbnRyeSBwb2ludCwgY2FsbGVkIGJ5IGBFbmdpbmVgIGFmdGVyIHRoZSBMb2dpYyBzdGFnZS5cbiAqIDIuIGBfX2NvbGxlY3RMaWdodHMoKWAgdHVybnMgdGhlIGxpZ2h0IGNvbXBvbmVudHMgaW50byB0aGUgYWxsLWxpZ2h0IGxpc3QgKGBfX2VudHJpZXNgKSBhbmQgdGhlIGxpZ2h0IHNwaGVyZXNcbiAqICAgIChgX19zcGhlcmVzYCksIGFuZCBkZXRlY3RzIHdoZXRoZXIgYW55dGhpbmcgY2hhbmdlZCBzaW5jZSB0aGUgcHJldmlvdXMgZnJhbWUuXG4gKiAzLiBgX193cml0ZUdsb2JhbERhdGEoKWAgcHVibGlzaGVzIHRoZSBhbGwtbGlnaHQgbGlzdCBpbiB0aGUgYGNsdXN0ZXJlZExpZ2h0RGF0YWAgZ2xvYmFsIHByb3BlcnR5LlxuICogNC4gYF9fY29sbGVjdENhbWVyYXMoKWAgLyBgX19hc3NpZ25WaWV3cygpYCBjaG9vc2UgdGhlIGNhbWVyYXMgd2hvc2UgZnJhZ21lbnRzIHVzZSBjbHVzdGVycywgYWxsb2NhdGUgdGhlaXJcbiAqICAgIHZpZXcgcmVnaW9ucyAoaGVhZGVyICsgY2x1c3RlciB0YWJsZSArIGxpZ2h0IGluZGV4IGxpc3QpIGFuZCBidWlsZCB0aGVtIChgTGlnaHRDbHVzdGVyQnVpbGRlci50c2Agb24gdGhlIENQVSxcbiAqICAgIGBXZWJHcHVMaWdodENsdXN0ZXJCdWlsZGVyLnRzYCBvbiB0aGUgR1BVKS5cbiAqIDUuIFRoZSBmcmFnbWVudCBzaGFkZXJzIChgb3B0aWNhbERlZmluaXRpb24uZ2xzbGAgLyBgLndnc2xgLCBgZ2V0TGlnaHRMaXN0YCkgbG9vayB1cCB0aGUgY2x1c3RlciBvZiBhIGZyYWdtZW50XG4gKiAgICBhbmQgcmVhZCBpdHMgbGlnaHQgbGlzdC4gVGhlIGxheW91dCBvZiBib3RoIHRoZSBsaXN0IGFuZCB0aGUgdmlldyByZWdpb24gaXMgaW4gYExpZ2h0Q2x1c3RlckxheW91dC50c2AuXG4gKi9cbmV4cG9ydCBjbGFzcyBMaWdodENsdXN0ZXJTeXN0ZW0ge1xuICBwcml2YXRlIF9fZW5naW5lOiBFbmdpbmU7XG4gIHByaXZhdGUgX19kYXRhVmVyc2lvbiA9IDA7XG5cbiAgcHJpdmF0ZSBfX2dsb2JhbERhdGE/OiBGbG9hdDMyQXJyYXk7XG4gIHByaXZhdGUgX19nbG9iYWxEYXRhVmVjNEJhc2UgPSAtMTtcbiAgLyoqIFRoZSBgYW1iaWVudExpZ2h0SW50ZW5zaXR5YCBnbG9iYWwgcHJvcGVydHk6IHRoZSBzdW0gb2YgKGNvbG9yICogaW50ZW5zaXR5KSBvZiB0aGUgZW5hYmxlZCBhbWJpZW50IGxpZ2h0cy4gKi9cbiAgcHJpdmF0ZSBfX2FtYmllbnREYXRhPzogRmxvYXQzMkFycmF5O1xuICAvKiogVGhlIGFtYmllbnQgc3VtIG9mIHRoZSBjdXJyZW50IGZyYW1lLCBjb2xsZWN0ZWQgYnkgX19jb2xsZWN0TGlnaHRzKCkuICovXG4gIHByaXZhdGUgX19hbWJpZW50U3VtID0gbmV3IEZsb2F0NjRBcnJheSgzKTtcbiAgcHJpdmF0ZSBfX2NhcGFjaXR5ID0gMDtcbiAgcHJpdmF0ZSBfX2xheW91dD86IExpZ2h0Q2x1c3RlclZpZXdMYXlvdXQ7XG4gIHByaXZhdGUgX19zY3JhdGNoPzogTGlnaHRDbHVzdGVyQnVpbGRTY3JhdGNoO1xuXG4gIC8vIFRoZSBsaWdodCBsaXN0cyBvZiB0aGUgY3VycmVudCBhbmQgdGhlIHByZXZpb3VzIGZyYW1lIChmb3IgY2hhbmdlIGRldGVjdGlvbilcbiAgcHJpdmF0ZSBfX2VudHJpZXMgPSBuZXcgRmxvYXQ2NEFycmF5KDApO1xuICBwcml2YXRlIF9fcHJldkVudHJpZXMgPSBuZXcgRmxvYXQ2NEFycmF5KDApO1xuICBwcml2YXRlIF9fc3BoZXJlcyA9IG5ldyBGbG9hdDY0QXJyYXkoMCk7XG4gIHByaXZhdGUgX19wcmV2U3BoZXJlcyA9IG5ldyBGbG9hdDY0QXJyYXkoMCk7XG4gIHByaXZhdGUgX19sb2NhbEVudHJpZXMgPSBuZXcgRmxvYXQ2NEFycmF5KDApO1xuICBwcml2YXRlIF9fYWxsQ291bnQgPSAwO1xuICBwcml2YXRlIF9fZ2xvYmFsQ291bnQgPSAwO1xuICBwcml2YXRlIF9fbG9jYWxDb3VudCA9IDA7XG4gIC8qKiBUaGUgbnVtYmVyIG9mIGxvY2FsIGxpZ2h0cyB0aGF0IGVtaXQgbGlnaHQgKGNvdW50ZWQgZm9yIENvbmZpZy5jbHVzdGVyZWRGb3J3YXJkTWluTG9jYWxMaWdodE51bWJlcikuICovXG4gIHByaXZhdGUgX19lbWl0dGluZ0xvY2FsQ291bnQgPSAwO1xuICBwcml2YXRlIF9fcHJldkFsbENvdW50ID0gLTE7XG4gIHByaXZhdGUgX19wcmV2R2xvYmFsQ291bnQgPSAtMTtcbiAgcHJpdmF0ZSBfX3ByZXZTcGhlcmVWZWM0QmFzZSA9IC0xO1xuXG4gIHByaXZhdGUgX192aWV3UmVnaW9uczogKEdwdURhdGFSZWdpb24gfCB1bmRlZmluZWQpW10gPSBbXTtcbiAgLyoqIFRoZSBjYW1lcmEgY29tcG9uZW50IFNJRCBvZiBlYWNoIHZpZXcgc2xvdCAoLTE6IGZyZWUpLiAqL1xuICBwcml2YXRlIF9fc2xvdENhbWVyYVNpZHM6IG51bWJlcltdID0gW107XG4gIC8qKiBXaGV0aGVyIGVhY2ggdmlldyBzbG90IGhvbGRzIHZhbGlkIGNsdXN0ZXJzIGZvciBpdHMgY2FtZXJhLCB0aGUgY3VycmVudCBsaWdodHMgYW5kIHRoZSBtYXRyaWNlcyBiZWxvdy4gKi9cbiAgcHJpdmF0ZSBfX3Nsb3RWYWxpZDogYm9vbGVhbltdID0gW107XG4gIC8qKiBUaGUgdmlldyBhbmQgcHJvamVjdGlvbiBtYXRyaWNlcyBlYWNoIHZpZXcgc2xvdCB3YXMgYnVpbHQgd2l0aC4gKi9cbiAgcHJpdmF0ZSBfX3Nsb3RNYXRyaWNlcyA9IG5ldyBGbG9hdDMyQXJyYXkoMCk7XG4gIC8qKiBUaGUgY2FtZXJhcyB3aG9zZSBgbGlnaHRDbHVzdGVyVmlld0luZm9gIGN1cnJlbnRseSBwb2ludHMgdG8gYSB2aWV3IHJlZ2lvbi4gKi9cbiAgcHJpdmF0ZSBfX2NhbWVyYXNXaXRoVmlldzogU2V0PG51bWJlcj4gPSBuZXcgU2V0KCk7XG4gIHByaXZhdGUgX19pc0FsbG9jYXRpb25GYWlsZWQgPSBmYWxzZTtcbiAgcHJpdmF0ZSBfX2lzQ2FwYWNpdHlXYXJuZWQgPSBmYWxzZTtcblxuICAvKiogVGhlIG9yZGVyIG9mIHRoZSBsb2NhbCBsaWdodHMgb2YgdGhlIHZpZXcgYmVpbmcgYnVpbHQsIHNvcnRlZCBieSB2aWV3IGRlcHRoIHdoZW4gdGhlIG51bWJlciBvZiBsaWdodHMgaXMgbGFyZ2UuICovXG4gIHByaXZhdGUgX19zb3J0T3JkZXI6IG51bWJlcltdID0gW107XG4gIHByaXZhdGUgX19zb3J0RGVwdGhzID0gbmV3IEZsb2F0NjRBcnJheSgwKTtcbiAgcHJpdmF0ZSBfX3NvcnRlZFNwaGVyZXMgPSBuZXcgRmxvYXQ2NEFycmF5KDApO1xuICBwcml2YXRlIF9fc29ydGVkRW50cmllcyA9IG5ldyBGbG9hdDY0QXJyYXkoMCk7XG4gIHByaXZhdGUgX19zbGljZVJhbmdlcyA9IG5ldyBVaW50MzJBcnJheSgwKTtcblxuICAvKiogVGhlIEdQVSBidWlsZCBpbnB1dHMgKHNvcnRlZCBzcGhlcmVzLCBlbnRyaWVzIGFuZCBzbGljZSByYW5nZXMpIG9mIHRoZSB2aWV3cywgc3RvcmVkIHBlciB2aWV3IHNsb3QuICovXG4gIHByaXZhdGUgX19ncHVCdWlsZERhdGEgPSBuZXcgRmxvYXQzMkFycmF5KDApO1xuICBwcml2YXRlIF9fZ3B1QnVpbGRTdHJpZGUgPSAwO1xuICBwcml2YXRlIF9fZ3B1QnVpbGRWaWV3czogTGlnaHRDbHVzdGVyR3B1QnVpbGRWaWV3W10gPSBbXTtcbiAgLyoqIFRoZSBudW1iZXIgb2YgbG9jYWwgbGlnaHRzIG9mIHRoZSB2aWV3IGJ1aWx0IGluIGVhY2ggc2xvdC4gKi9cbiAgcHJpdmF0ZSBfX3Nsb3RMb2NhbENvdW50czogbnVtYmVyW10gPSBbXTtcbiAgLyoqXG4gICAqIFRoZSBieXRlIHJhbmdlcyAoaW4gdGhlIEdQVSBpbnN0YW5jZSBkYXRhKSBvZiB0aGUgY2x1c3RlciB0YWJsZXMgYW5kIGxpZ2h0IGluZGV4IGxpc3RzIG9mIHRoZSB2aWV3cy4gVGhleSBhcmVcbiAgICogbGFyZ2UgYW5kIHdyaXR0ZW4gYnkgdGhpcyBzeXN0ZW0gb3IgdGhlIGNvbXB1dGUgc2hhZGVycywgc28gdGhlIGdlbmVyaWMgdXBsb2FkIG9mIHRoZSBHUFUgaW5zdGFuY2UgZGF0YSBza2lwcyB0aGVtLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2V4Y2x1ZGVkQnl0ZVJhbmdlczogW251bWJlciwgbnVtYmVyXVtdID0gW107XG4gIC8qKiBUaGUgYnl0ZSByYW5nZXMgYnVpbHQgb24gdGhlIENQVSBzaW5jZSB0aGUgbGFzdCB1cGxvYWQsIHdoaWNoIHRoZSByZW5kZXJpbmcgc3RyYXRlZ3kgdXBsb2FkcyBzZXBhcmF0ZWx5LiAqL1xuICBwcml2YXRlIF9fZGlydHlCeXRlUmFuZ2VzOiBbbnVtYmVyLCBudW1iZXJdW10gPSBbXTtcbiAgLyoqIFRoZSBkYXRhIG9mIGB1X2xpZ2h0Q2x1c3RlclZpZXdgIG9mIHRoZSBXZWJHTDIgc2hhZGVycyAoNyB2ZWM0KS4gKi9cbiAgcHJpdmF0ZSBfX3ZpZXdVbmlmb3JtRGF0YSA9IG5ldyBGbG9hdDMyQXJyYXkoTGlnaHRDbHVzdGVyTGF5b3V0LnZpZXdIZWFkZXJWZWM0Q291bnQgKiA0ICsgNCk7XG5cbiAgY29uc3RydWN0b3IoZW5naW5lOiBFbmdpbmUpIHtcbiAgICB0aGlzLl9fZW5naW5lID0gZW5naW5lO1xuICB9XG5cbiAgLyoqXG4gICAqIEluY3JlbWVudGVkIHdoZW5ldmVyIHRoaXMgc3lzdGVtIHdyaXRlcyB0byB0aGUgR1BVIGluc3RhbmNlIGRhdGEuXG4gICAqL1xuICBnZXQgZGF0YVZlcnNpb24oKSB7XG4gICAgcmV0dXJuIHRoaXMuX19kYXRhVmVyc2lvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBXaGV0aGVyIHRoZSBjbHVzdGVyIHRhYmxlcyBhcmUgYnVpbHQgYnkgV2ViR1BVIGNvbXB1dGUgc2hhZGVycyBpbnN0ZWFkIG9mIHRoZSBDUFUuXG4gICAqL1xuICBnZXQgaXNHcHVCdWlsZCgpIHtcbiAgICByZXR1cm4gKFxuICAgICAgdGhpcy5fX2VuZ2luZS5jb25maWcuY2x1c3RlcmVkRm9yd2FyZEJ1aWxkTW9kZSA9PT0gJ2F1dG8nICYmXG4gICAgICB0aGlzLl9fZW5naW5lLmVuZ2luZVN0YXRlLmN1cnJlbnRQcm9jZXNzQXBwcm9hY2ggPT09IFByb2Nlc3NBcHByb2FjaC5XZWJHUFVcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBwYXJhbWV0ZXJzIG9mIHRoZSB2aWV3cyB0byBidWlsZCBvbiB0aGUgR1BVLCBvciB1bmRlZmluZWQgd2hlbiBub3RoaW5nIGhhcyB0byBiZSBidWlsdCBvbiB0aGUgR1BVLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9nZXRHcHVCdWlsZFBhcmFtcygpOiBMaWdodENsdXN0ZXJHcHVCdWlsZFBhcmFtcyB8IHVuZGVmaW5lZCB7XG4gICAgaWYgKCF0aGlzLmlzR3B1QnVpbGQgfHwgdGhpcy5fX2dwdUJ1aWxkVmlld3MubGVuZ3RoID09PSAwIHx8IHRoaXMuX19sYXlvdXQgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgcmV0dXJuIHtcbiAgICAgIHZpZXdzOiB0aGlzLl9fZ3B1QnVpbGRWaWV3cyxcbiAgICAgIGRhdGE6IHRoaXMuX19ncHVCdWlsZERhdGEsXG4gICAgICBkYXRhU3RyaWRlOiB0aGlzLl9fZ3B1QnVpbGRTdHJpZGUsXG4gICAgICBsb2NhbENhcGFjaXR5OiB0aGlzLl9fY2FwYWNpdHksXG4gICAgICBsYXlvdXQ6IHRoaXMuX19sYXlvdXQsXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgYnl0ZSByYW5nZXMgb2YgdGhlIEdQVSBpbnN0YW5jZSBkYXRhIHRoYXQgdGhlIGdlbmVyaWMgdXBsb2FkIG11c3Qgc2tpcCwgc29ydGVkIGJ5IHRoZSBzdGFydC5cbiAgICogVGhlIHJhbmdlcyBhcmUgdXBsb2FkZWQgYnkgYF90YWtlRGlydHlCeXRlUmFuZ2VzYCAoQ1BVIGJ1aWxkKSBvciB3cml0dGVuIGJ5IHRoZSBjb21wdXRlIHNoYWRlcnMgKEdQVSBidWlsZCkuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2dldEV4Y2x1ZGVkQnl0ZVJhbmdlcygpOiByZWFkb25seSBbbnVtYmVyLCBudW1iZXJdW10ge1xuICAgIHJldHVybiB0aGlzLl9fZXhjbHVkZWRCeXRlUmFuZ2VzO1xuICB9XG5cbiAgLyoqXG4gICAqIFJldHVybnMgdGhlIGJ5dGUgcmFuZ2VzIG9mIHRoZSBHUFUgaW5zdGFuY2UgZGF0YSBidWlsdCBvbiB0aGUgQ1BVIHNpbmNlIHRoZSBsYXN0IGNhbGwsIGFuZCBjbGVhcnMgdGhlbS5cbiAgICogVGhlIHJlbmRlcmluZyBzdHJhdGVneSB1cGxvYWRzIHRoZW0gYWZ0ZXIgdGhlIGdlbmVyaWMgdXBsb2FkLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF90YWtlRGlydHlCeXRlUmFuZ2VzKCk6IFtudW1iZXIsIG51bWJlcl1bXSB7XG4gICAgY29uc3QgcmFuZ2VzID0gdGhpcy5fX2RpcnR5Qnl0ZVJhbmdlcztcbiAgICB0aGlzLl9fZGlydHlCeXRlUmFuZ2VzID0gW107XG4gICAgcmV0dXJuIHJhbmdlcztcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHRoZSBkYXRhIG9mIHRoZSBgdV9saWdodENsdXN0ZXJWaWV3YCB1bmlmb3JtIG9mIHRoZSBXZWJHTDIgc2hhZGVycyBmb3IgYSBjYW1lcmE6IHRoZSB2aWV3IGhlYWRlclxuICAgKiAoNiB2ZWM0KSBhbmQgKHZlYzQgaW5kZXggb2YgdGhlIHZpZXcsIDAsIDAsIDApLCBvciBhIHZpZXcgaW5kZXggb2YgLTEgd2hlbiB0aGUgY2FtZXJhIGhhcyBubyBsaWdodCBjbHVzdGVycy5cbiAgICogVGhlIHJldHVybmVkIGFycmF5IGlzIHJldXNlZC5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBfZ2V0Vmlld1VuaWZvcm1EYXRhKGNhbWVyYVNpZDogbnVtYmVyKTogRmxvYXQzMkFycmF5IHtcbiAgICBjb25zdCBkYXRhID0gdGhpcy5fX3ZpZXdVbmlmb3JtRGF0YTtcbiAgICBjb25zdCBoZWFkZXJMZW5ndGggPSBMaWdodENsdXN0ZXJMYXlvdXQudmlld0hlYWRlclZlYzRDb3VudCAqIDQ7XG4gICAgLy8gVGhlIHNsb3QgaXMgcmVzb2x2ZWQgZnJvbSB0aGUgY2FtZXJhIFNJRCwgYmVjYXVzZSBhIHNsb3QgbWF5IGhvbGQgYW5vdGhlciBjYW1lcmEncyByZWdpb24gYWZ0ZXIgYSBzd2FwLlxuICAgIGNvbnN0IHNsb3QgPSBjYW1lcmFTaWQgPj0gMCA/IHRoaXMuX19zbG90Q2FtZXJhU2lkcy5pbmRleE9mKGNhbWVyYVNpZCkgOiAtMTtcbiAgICBjb25zdCByZWdpb24gPSBzbG90ID49IDAgPyB0aGlzLl9fdmlld1JlZ2lvbnNbc2xvdF0gOiB1bmRlZmluZWQ7XG4gICAgaWYgKHJlZ2lvbiA9PSBudWxsIHx8ICF0aGlzLl9fY2FtZXJhc1dpdGhWaWV3LmhhcyhjYW1lcmFTaWQpKSB7XG4gICAgICAvLyBObyBjbHVzdGVycyBmb3IgdGhpcyBjYW1lcmE6IHRoZSBzaGFkZXIgcmVhZHMgdGhlIHZpZXcgaW5kZXggLTEgYW5kIHVzZXMgdGhlIGFsbC1saWdodCBsaXN0LlxuICAgICAgZGF0YS5maWxsKDApO1xuICAgICAgZGF0YVtoZWFkZXJMZW5ndGhdID0gLTE7XG4gICAgICByZXR1cm4gZGF0YTtcbiAgICB9XG4gICAgLy8gVGhlIGhlYWRlciBpcyBjb3BpZWQgZnJvbSB0aGUgcmVnaW9uICh0aGUgc2hhZGVyIHdvdWxkIG90aGVyd2lzZSBmZXRjaCA2IHZlYzRzIGZyb20gdGhlIGRhdGEgdGV4dHVyZSksXG4gICAgLy8gYW5kIHRoZSBsYXN0IHZlYzQgY2FycmllcyB0aGUgdmVjNCBpbmRleCBvZiB0aGUgcmVnaW9uLCB3aGVyZSB0aGUgdGFibGUgYW5kIHRoZSBpbmRleCBsaXN0IGxpdmUuXG4gICAgZGF0YS5zZXQocmVnaW9uLmFycmF5LnN1YmFycmF5KDAsIGhlYWRlckxlbmd0aCkpO1xuICAgIGRhdGFbaGVhZGVyTGVuZ3RoXSA9IHJlZ2lvbi52ZWM0QmFzZTtcbiAgICByZXR1cm4gZGF0YTtcbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGVzIHRoZSBsaWdodCBsaXN0cyBmb3IgdGhlIHJlbmRlciBwYXNzZXMgb2YgdGhpcyBmcmFtZS5cbiAgICogVGhpcyBtdXN0IGJlIGNhbGxlZCBhZnRlciB0aGUgTG9naWMgc3RhZ2UgKHRoZSBsaWdodCBhbmQgY2FtZXJhIGRhdGEgYXJlIGZpbmFsKSBhbmQgYmVmb3JlIHRoZSBzdHJhdGVneVxuICAgKiB1cGxvYWRzIHRoZSBHUFUgaW5zdGFuY2UgZGF0YS5cbiAgICpcbiAgICogQHBhcmFtIGV4cHJlc3Npb25zIC0gVGhlIGV4cHJlc3Npb25zIHJlbmRlcmVkIGluIHRoaXMgZnJhbWVcbiAgICovXG4gIHVwZGF0ZShleHByZXNzaW9uczogcmVhZG9ubHkgRXhwcmVzc2lvbltdKSB7XG4gICAgaWYgKCF0aGlzLl9faW5pdGlhbGl6ZSgpKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIC8vIDEuIEdhdGhlciB0aGUgZW5hYmxlZCBsaWdodHMgaW50byB0aGUgYWxsLWxpZ2h0IGxpc3QgYW5kIHRoZSBsb2NhbCBsaWdodCBzcGhlcmVzLCBhbmQgZGV0ZWN0IHdoZXRoZXIgdGhlXG4gICAgLy8gICAgaW5wdXQgY2hhbmdlZCBzaW5jZSB0aGUgcHJldmlvdXMgZnJhbWUgKHRoZSByZXN0IG9mIHRoZSB1cGRhdGUgaXMgc2tpcHBlZCB3aGVuIG5vdGhpbmcgY2hhbmdlZCkuXG4gICAgbGV0IGlzQ2hhbmdlZCA9IHRoaXMuX19jb2xsZWN0TGlnaHRzKCk7XG4gICAgY29uc3QgaXNMaWdodHNDaGFuZ2VkID0gaXNDaGFuZ2VkO1xuICAgIC8vIFRoZSBhbWJpZW50IGxpZ2h0cyBhcmUgbm90IGluIHRoZSBsaXN0cywgc28gYSBjaGFuZ2Ugb2YgdGhlbSBkb2VzIG5vdCByZWJ1aWxkIHRoZSBjbHVzdGVycy5cbiAgICBjb25zdCBpc0FtYmllbnRDaGFuZ2VkID0gdGhpcy5fX3dyaXRlQW1iaWVudERhdGEoKTtcblxuICAgIGNvbnN0IGNvbmZpZyA9IHRoaXMuX19lbmdpbmUuY29uZmlnO1xuICAgIGNvbnN0IGlzR3B1QnVpbGQgPSB0aGlzLmlzR3B1QnVpbGQ7XG4gICAgY29uc3QgbWF4Vmlld051bWJlciA9IE1hdGgubWF4KDAsIE1hdGguZmxvb3IoY29uZmlnLmNsdXN0ZXJlZEZvcndhcmRNYXhWaWV3TnVtYmVyKSk7XG4gICAgLy8gMi4gRGVjaWRlIHdoZXRoZXIgY2x1c3RlcmluZyBpcyB3b3J0aHdoaWxlLiBXaXRoIGZldyBsaWdodHMsIHBsYWluIGZvcndhcmQgcmVuZGVyaW5nICh0aGUgYWxsLWxpZ2h0IGxpc3QpXG4gICAgLy8gICAgY2FuIGJlIGNoZWFwZXIgdGhhbiB0aGUgY2x1c3RlciBsb29rdXAsIHNvIHRoZSBjYW1lcmFzIGdldCBubyB2aWV3IGFuZCB0aGUgc2hhZGVycyB1c2UgdGhlIGFsbC1saWdodCBsaXN0LlxuICAgIGNvbnN0IG1pbkxvY2FsTGlnaHROdW1iZXIgPSBNYXRoLm1heCgxLCBNYXRoLmZsb29yKGNvbmZpZy5jbHVzdGVyZWRGb3J3YXJkTWluTG9jYWxMaWdodE51bWJlcikpO1xuICAgIGNvbnN0IGNhbWVyYVNpZHMgPVxuICAgICAgY29uZmlnLmlzQ2x1c3RlcmVkRm9yd2FyZEVuYWJsZWQgJiZcbiAgICAgIHRoaXMuX19lbWl0dGluZ0xvY2FsQ291bnQgPj0gbWluTG9jYWxMaWdodE51bWJlciAmJlxuICAgICAgbWF4Vmlld051bWJlciA+IDAgJiZcbiAgICAgICF0aGlzLl9faXNBbGxvY2F0aW9uRmFpbGVkXG4gICAgICAgID8gdGhpcy5fX2NvbGxlY3RDYW1lcmFzKGV4cHJlc3Npb25zKVxuICAgICAgICA6IFtdO1xuXG4gICAgLy8gMy4gUHVibGlzaCB0aGUgYWxsLWxpZ2h0IGxpc3QgaW4gdGhlIGdsb2JhbCBkYXRhICh0aGUgc2hhZGVycyByZWFkIGl0IGZvciB0aGUgY2FtZXJhcyBhbmQgZnJhZ21lbnRzIHdpdGhvdXRcbiAgICAvLyAgICBhIGNsdXN0ZXIpLlxuICAgIGlmIChpc0xpZ2h0c0NoYW5nZWQpIHtcbiAgICAgIHRoaXMuX193cml0ZUdsb2JhbERhdGEoKTtcbiAgICAgIGlzQ2hhbmdlZCA9IHRydWU7XG4gICAgfVxuXG4gICAgLy8gVGhlIEdQVSBidWlsZCBpbnB1dHMgb2YgdGhlIHZpZXdzIGJ1aWx0IGluIHRoaXMgZnJhbWUuXG4gICAgdGhpcy5fX2dwdUJ1aWxkVmlld3MubGVuZ3RoID0gMDtcblxuICAgIC8vIDQuIEdpdmUgdGhlIGNhbWVyYXMgdmlldyBzbG90cywgcmVidWlsZCB0aGUgdmlld3Mgd2hvc2UgaW5wdXRzIGNoYW5nZWQgYW5kIHBvaW50IHRoZSBjYW1lcmFzIGF0IHRoZW0uXG4gICAgaXNDaGFuZ2VkID0gdGhpcy5fX2Fzc2lnblZpZXdzKGNhbWVyYVNpZHMsIG1heFZpZXdOdW1iZXIsIGlzTGlnaHRzQ2hhbmdlZCwgaXNHcHVCdWlsZCkgfHwgaXNDaGFuZ2VkO1xuXG4gICAgaWYgKGlzQ2hhbmdlZCB8fCBpc0FtYmllbnRDaGFuZ2VkKSB7XG4gICAgICB0aGlzLl9fZGF0YVZlcnNpb24rKztcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIF9faW5pdGlhbGl6ZSgpIHtcbiAgICBpZiAodGhpcy5fX2dsb2JhbERhdGEgIT0gbnVsbCkge1xuICAgICAgcmV0dXJuIHRydWU7XG4gICAgfVxuICAgIGNvbnN0IGVuZ2luZSA9IHRoaXMuX19lbmdpbmU7XG4gICAgY29uc3QgdmFsdWUgPSBlbmdpbmUuZ2xvYmFsRGF0YVJlcG9zaXRvcnkuZ2V0VmFsdWUoJ2NsdXN0ZXJlZExpZ2h0RGF0YScsIDApO1xuICAgIGlmICh2YWx1ZSA9PSBudWxsKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGNvbnN0IGFtYmllbnRWYWx1ZSA9IGVuZ2luZS5nbG9iYWxEYXRhUmVwb3NpdG9yeS5nZXRWYWx1ZSgnYW1iaWVudExpZ2h0SW50ZW5zaXR5JywgMCk7XG4gICAgaWYgKGFtYmllbnRWYWx1ZSA9PSBudWxsKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIHRoaXMuX19nbG9iYWxEYXRhID0gdmFsdWUuX3YgYXMgRmxvYXQzMkFycmF5O1xuICAgIHRoaXMuX19hbWJpZW50RGF0YSA9IGFtYmllbnRWYWx1ZS5fdiBhcyBGbG9hdDMyQXJyYXk7XG4gICAgdGhpcy5fX2dsb2JhbERhdGFWZWM0QmFzZSA9IGVuZ2luZS5nbG9iYWxEYXRhUmVwb3NpdG9yeS5nZXRMb2NhdGlvbk9mZnNldE9mUHJvcGVydHkoJ2NsdXN0ZXJlZExpZ2h0RGF0YScpO1xuICAgIGNvbnN0IGNvbmZpZyA9IGVuZ2luZS5jb25maWc7XG4gICAgLy8gVGhlIGNhcGFjaXR5IGlzIGxpbWl0ZWQgYnkgYm90aCB0aGUgY29uZmlndXJlZCBsaXN0IGxlbmd0aCBhbmQgdGhlIHNpemUgb2YgdGhlIGdsb2JhbCBwcm9wZXJ0eSwgc28gdGhlXG4gICAgLy8gYWxsLWxpZ2h0IGxpc3QgY2FuIG5ldmVyIHdyaXRlIG91dHNpZGUgdGhlIHByb3BlcnR5LlxuICAgIHRoaXMuX19jYXBhY2l0eSA9IE1hdGgubWluKFxuICAgICAgZ2V0TGlnaHRMaXN0Q2FwYWNpdHkoY29uZmlnLm1heExpZ2h0TGlzdExlbmd0aCksXG4gICAgICAodGhpcy5fX2dsb2JhbERhdGEubGVuZ3RoIC8gNCAtIExpZ2h0Q2x1c3RlckxheW91dC5nbG9iYWxIZWFkZXJWZWM0Q291bnQpICogNFxuICAgICk7XG4gICAgLy8gVGhlIHBlci1mcmFtZSBzY3JhdGNoLiBGbG9hdDY0QXJyYXkgaXMgdXNlZCBiZWNhdXNlIHRoZXNlIGJ1ZmZlcnMgYXJlIENQVS1vbmx5IHdvcmtpbmcgbWVtb3J5OiB0aGUgdmFsdWVzXG4gICAgLy8gdGhhdCByZWFjaCB0aGUgR1BVIGFyZSBjb3BpZWQgdG8gRmxvYXQzMkFycmF5IHN0b3JhZ2UsIGFuZCB0aGUgY2hhbmdlIGRldGVjdGlvbiBhYm92ZSBjb21wYXJlcyB0aGVzZVxuICAgIC8vIGJ1ZmZlcnMgYml0LWV4YWN0bHksIHNvIGl0IG11c3Qgbm90IGxvc2UgcHJlY2lzaW9uIG9mIHRoZSB2YWx1ZXMgY29tcHV0ZWQgZnJvbSB0aGUgbGlnaHQgcHJvcGVydGllcy5cbiAgICB0aGlzLl9fZW50cmllcyA9IG5ldyBGbG9hdDY0QXJyYXkodGhpcy5fX2NhcGFjaXR5KTtcbiAgICB0aGlzLl9fcHJldkVudHJpZXMgPSBuZXcgRmxvYXQ2NEFycmF5KHRoaXMuX19jYXBhY2l0eSk7XG4gICAgdGhpcy5fX3NwaGVyZXMgPSBuZXcgRmxvYXQ2NEFycmF5KHRoaXMuX19jYXBhY2l0eSAqIDQpO1xuICAgIHRoaXMuX19wcmV2U3BoZXJlcyA9IG5ldyBGbG9hdDY0QXJyYXkodGhpcy5fX2NhcGFjaXR5ICogNCk7XG4gICAgdGhpcy5fX2xvY2FsRW50cmllcyA9IG5ldyBGbG9hdDY0QXJyYXkodGhpcy5fX2NhcGFjaXR5KTtcbiAgICB0aGlzLl9fbGF5b3V0ID0gZ2V0TGlnaHRDbHVzdGVyVmlld0xheW91dChcbiAgICAgIGNvbmZpZy5jbHVzdGVyZWRGb3J3YXJkR3JpZFNpemUsXG4gICAgICBjb25maWcuY2x1c3RlcmVkRm9yd2FyZExpZ2h0Q2FwYWNpdHlQZXJDbHVzdGVyXG4gICAgKTtcbiAgICB0aGlzLl9fc29ydERlcHRocyA9IG5ldyBGbG9hdDY0QXJyYXkodGhpcy5fX2NhcGFjaXR5KTtcbiAgICB0aGlzLl9fc29ydGVkU3BoZXJlcyA9IG5ldyBGbG9hdDY0QXJyYXkodGhpcy5fX2NhcGFjaXR5ICogNCk7XG4gICAgdGhpcy5fX3NvcnRlZEVudHJpZXMgPSBuZXcgRmxvYXQ2NEFycmF5KHRoaXMuX19jYXBhY2l0eSk7XG4gICAgdGhpcy5fX3NsaWNlUmFuZ2VzID0gbmV3IFVpbnQzMkFycmF5KHRoaXMuX19sYXlvdXQuZ3JpZFogKiAyKTtcbiAgICBjb25zdCBtYXhWaWV3TnVtYmVyID0gTWF0aC5tYXgoMCwgTWF0aC5mbG9vcihjb25maWcuY2x1c3RlcmVkRm9yd2FyZE1heFZpZXdOdW1iZXIpKTtcbiAgICB0aGlzLl9fZ3B1QnVpbGRTdHJpZGUgPSB0aGlzLl9fY2FwYWNpdHkgKiA1ICsgdGhpcy5fX2xheW91dC5ncmlkWiAqIDI7XG4gICAgdGhpcy5fX2dwdUJ1aWxkRGF0YSA9IG5ldyBGbG9hdDMyQXJyYXkobWF4Vmlld051bWJlciAqIHRoaXMuX19ncHVCdWlsZFN0cmlkZSk7XG4gICAgdGhpcy5fX3Nsb3RDYW1lcmFTaWRzID0gbmV3IEFycmF5KG1heFZpZXdOdW1iZXIpLmZpbGwoLTEpO1xuICAgIHRoaXMuX19zbG90VmFsaWQgPSBuZXcgQXJyYXkobWF4Vmlld051bWJlcikuZmlsbChmYWxzZSk7XG4gICAgdGhpcy5fX3Nsb3RMb2NhbENvdW50cyA9IG5ldyBBcnJheShtYXhWaWV3TnVtYmVyKS5maWxsKDApO1xuICAgIHRoaXMuX19zbG90TWF0cmljZXMgPSBuZXcgRmxvYXQzMkFycmF5KG1heFZpZXdOdW1iZXIgKiAzMik7XG4gICAgdGhpcy5fX3ZpZXdSZWdpb25zID0gbmV3IEFycmF5KG1heFZpZXdOdW1iZXIpLmZpbGwodW5kZWZpbmVkKTtcbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb2xsZWN0cyB0aGUgZW5hYmxlZCBsaWdodHMgaW50byB0aGUgYWxsLWxpZ2h0IGxpc3QgYW5kIHRoZSBsb2NhbCBsaWdodCBzcGhlcmVzLlxuICAgKiBAcmV0dXJucyB0cnVlIGlmIHRoZSBsaXN0cyBjaGFuZ2VkIHNpbmNlIHRoZSBwcmV2aW91cyBmcmFtZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2NvbGxlY3RMaWdodHMoKSB7XG4gICAgLy8gSXRlcmF0ZSB0aGUgY29tcG9uZW50cyBieSBTSUQ6IHRoZSBsaWdodCBsaXN0IG9yZGVyIChhbmQgdGhlcmVmb3JlIHRoZSBnZW5lcmF0ZWQgc2hhZGVyIGxvb3BzKSBmb2xsb3dzIHRoZVxuICAgIC8vIGNvbXBvbmVudCBvcmRlciwgd2hpY2gga2VlcHMgdGhlIGFsbC1saWdodCBsaXN0IHN0YWJsZSBhY3Jvc3MgZnJhbWVzIGFzIGxvbmcgYXMgdGhlIGxpZ2h0cyBkbyBub3QgY2hhbmdlLlxuICAgIGNvbnN0IGxpZ2h0Q29tcG9uZW50cyA9IHRoaXMuX19lbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5fZ2V0Q29tcG9uZW50cyhMaWdodENvbXBvbmVudCkgYXNcbiAgICAgIHwgKExpZ2h0Q29tcG9uZW50IHwgdW5kZWZpbmVkKVtdXG4gICAgICB8IHVuZGVmaW5lZDtcbiAgICBjb25zdCBjYXBhY2l0eSA9IHRoaXMuX19jYXBhY2l0eTtcbiAgICAvLyBlbnRyaWVzOiB0aGUgYWxsLWxpZ2h0IGxpc3QgKFtnbG9iYWwgbGlnaHRzLi4uLCBsb2NhbCBsaWdodHMuLi5dKTsgbG9jYWxFbnRyaWVzOiB0aGUgbG9jYWwgbGlnaHRzIG9ubHk7XG4gICAgLy8gc3BoZXJlczogKGN4LCBjeSwgY3osIHIpIHBlciBsb2NhbCBsaWdodCwgcGFyYWxsZWwgdG8gbG9jYWxFbnRyaWVzLlxuICAgIGNvbnN0IGVudHJpZXMgPSB0aGlzLl9fZW50cmllcztcbiAgICBjb25zdCBzcGhlcmVzID0gdGhpcy5fX3NwaGVyZXM7XG4gICAgY29uc3QgbG9jYWxFbnRyaWVzID0gdGhpcy5fX2xvY2FsRW50cmllcztcbiAgICAvLyBBIHNoYWRvdyBzbG90IHRoYXQgZG9lcyBub3QgZml0IGludG8gdGhlIHBhY2tlZCBlbnRyeSAob3IgaXMgYWJvdmUgQ29uZmlnLm1heExpZ2h0TnVtYmVyKSBpcyBzdG9yZWQgYXMgLTE6XG4gICAgLy8gdGhlIGxpZ2h0IGlzIHRoZW4gc2hhZGVkIHdpdGhvdXQgaXRzIHNoYWRvdyBtYXAgcmF0aGVyIHRoYW4gY29ycnVwdGluZyBhbm90aGVyIGxpZ2h0J3Mgc2xvdC5cbiAgICBjb25zdCBtYXhTaGFkb3dTbG90ID0gTWF0aC5taW4odGhpcy5fX2VuZ2luZS5jb25maWcubWF4TGlnaHROdW1iZXIgLSAxLCBNYXhQYWNrYWJsZVNoYWRvd1Nsb3QpO1xuICAgIGxldCBnbG9iYWxDb3VudCA9IDA7XG4gICAgbGV0IGxvY2FsQ291bnQgPSAwO1xuICAgIGxldCBlbWl0dGluZ0xvY2FsQ291bnQgPSAwO1xuICAgIGxldCBpc0NhcGFjaXR5RXhjZWVkZWQgPSBmYWxzZTtcbiAgICBjb25zdCBhbWJpZW50U3VtID0gdGhpcy5fX2FtYmllbnRTdW07XG4gICAgYW1iaWVudFN1bVswXSA9IDA7XG4gICAgYW1iaWVudFN1bVsxXSA9IDA7XG4gICAgYW1iaWVudFN1bVsyXSA9IDA7XG5cbiAgICBpZiAobGlnaHRDb21wb25lbnRzICE9IG51bGwpIHtcbiAgICAgIGZvciAobGV0IHNpZCA9IDA7IHNpZCA8IGxpZ2h0Q29tcG9uZW50cy5sZW5ndGg7IHNpZCsrKSB7XG4gICAgICAgIGNvbnN0IGxpZ2h0ID0gbGlnaHRDb21wb25lbnRzW3NpZF07XG4gICAgICAgIGlmIChsaWdodCA9PSBudWxsIHx8ICFsaWdodC5faXNBbGl2ZSkge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIC8vIFRoZSB2YWx1ZXMgYXJlIHJlYWQgZnJvbSB0aGUgZGF0YSB1cGxvYWRlZCB0byB0aGUgR1BVLCBzbyB0aGUgY2x1c3RlcnMgYWx3YXlzIG1hdGNoIHdoYXQgdGhlIHNoYWRlcnNcbiAgICAgICAgLy8gZXZhbHVhdGUgKGluY2x1ZGluZyBhbnkgY2xhbXBpbmcgYXBwbGllZCBieSB0aGUgbGlnaHQgY29tcG9uZW50KS5cbiAgICAgICAgY29uc3QgcHJvcGVydHkgPSBsaWdodC5fbGlnaHRQcm9wZXJ0eUZvckdwdS5fdjtcbiAgICAgICAgY29uc3QgdHlwZVZhbHVlID0gcHJvcGVydHlbMF07XG4gICAgICAgIGlmICh0eXBlVmFsdWUgPCAtMC41KSB7XG4gICAgICAgICAgY29udGludWU7IC8vIGRpc2FibGVkXG4gICAgICAgIH1cbiAgICAgICAgaWYgKHR5cGVWYWx1ZSA+IDIuNSkge1xuICAgICAgICAgIC8vIEFuIGFtYmllbnQgbGlnaHQgKExpZ2h0VHlwZS5BbWJpZW50LCBpbmRleCAzKSBsaWdodHMgZXZlcnkgZnJhZ21lbnQgdW5pZm9ybWx5LCBzbyBpdCBpcyBub3QgaW4gdGhlXG4gICAgICAgICAgLy8gbGlzdHM6IHRoZSBzaGFkZXJzIGFkZCB0aGUgc3VtIG9mIHRoZSBhbWJpZW50IGxpZ2h0cyBvbmNlLCBvdXRzaWRlIHRoZSBsaWdodCBsb29wLlxuICAgICAgICAgIGNvbnN0IGludGVuc2l0eSA9IGxpZ2h0Ll9saWdodEludGVuc2l0eUZvckdwdS5fdjtcbiAgICAgICAgICBhbWJpZW50U3VtWzBdICs9IGludGVuc2l0eVswXTtcbiAgICAgICAgICBhbWJpZW50U3VtWzFdICs9IGludGVuc2l0eVsxXTtcbiAgICAgICAgICBhbWJpZW50U3VtWzJdICs9IGludGVuc2l0eVsyXTtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgICAvLyBUaGUgZW50cnkgcGFja2luZyBsaW1pdHMgdGhlIFNJRCB0byAxNiBiaXRzLCBhbmQgdGhlIGxpc3QgaGFzIGEgZml4ZWQgY2FwYWNpdHk7IHRoZSBsaWdodHMgYmV5b25kIGl0IGFyZVxuICAgICAgICAvLyBpZ25vcmVkIChhIHdhcm5pbmcgaXMgbG9nZ2VkIG9uY2UgYmVsb3cpIGluc3RlYWQgb2Ygb3ZlcmZsb3dpbmcgdGhlIGJ1ZmZlcnMuXG4gICAgICAgIGlmIChnbG9iYWxDb3VudCArIGxvY2FsQ291bnQgPj0gY2FwYWNpdHkgfHwgbGlnaHQuY29tcG9uZW50U0lEID49IExpZ2h0Q2x1c3RlckxheW91dC5lbnRyeVJhZGl4KSB7XG4gICAgICAgICAgaXNDYXBhY2l0eUV4Y2VlZGVkID0gdHJ1ZTtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgICBjb25zdCBzaGFkb3dTbG90ID0gbGlnaHQuX3NoYWRvd1Nsb3Q7XG4gICAgICAgIGNvbnN0IGVudHJ5ID0gcGFja0xpZ2h0RW50cnkoXG4gICAgICAgICAgbGlnaHQuY29tcG9uZW50U0lELFxuICAgICAgICAgIHNoYWRvd1Nsb3QgPj0gMCAmJiBzaGFkb3dTbG90IDw9IG1heFNoYWRvd1Nsb3QgPyBzaGFkb3dTbG90IDogLTFcbiAgICAgICAgKTtcbiAgICAgICAgY29uc3QgcmFkaXVzID0gY29tcHV0ZUxpZ2h0Qm91bmRpbmdTcGhlcmUoXG4gICAgICAgICAgdHlwZVZhbHVlLFxuICAgICAgICAgIGxpZ2h0Ll9saWdodFBvc2l0aW9uRm9yR3B1Ll92LFxuICAgICAgICAgIGxpZ2h0Ll9saWdodERpcmVjdGlvbkZvckdwdS5fdixcbiAgICAgICAgICBwcm9wZXJ0eVsxXSxcbiAgICAgICAgICBwcm9wZXJ0eVszXSxcbiAgICAgICAgICBzcGhlcmVzLFxuICAgICAgICAgIGxvY2FsQ291bnQgKiA0XG4gICAgICAgICk7XG4gICAgICAgIC8vIHJhZGl1cyA8IDA6IGRpcmVjdGlvbmFsIGxpZ2h0IG9yIGEgbGlnaHQgd2l0aG91dCBhIHJhbmdlLCB3aGljaCBjYW5ub3QgYmUgY3VsbGVkIGJ5IGEgY2x1c3Rlci5cbiAgICAgICAgLy8gT3RoZXJ3aXNlIHRoZSBsaWdodCBpcyBsb2NhbCBhbmQgaXRzIHNwaGVyZSB3YXMgd3JpdHRlbiBhdCBzcGhlcmVzW2xvY2FsQ291bnQgKiA0XS5cbiAgICAgICAgaWYgKHJhZGl1cyA8IDApIHtcbiAgICAgICAgICBlbnRyaWVzW2dsb2JhbENvdW50KytdID0gZW50cnk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgbG9jYWxFbnRyaWVzW2xvY2FsQ291bnQrK10gPSBlbnRyeTtcbiAgICAgICAgICAvLyBBIGxpZ2h0IHdpdGhvdXQgaW50ZW5zaXR5IGxpZ2h0cyBub3RoaW5nLCBzbyBpdCBkb2VzIG5vdCBtYWtlIGNsdXN0ZXJpbmcgd29ydGh3aGlsZS5cbiAgICAgICAgICBjb25zdCBpbnRlbnNpdHkgPSBsaWdodC5fbGlnaHRJbnRlbnNpdHlGb3JHcHUuX3Y7XG4gICAgICAgICAgaWYgKGludGVuc2l0eVswXSA+IDAgfHwgaW50ZW5zaXR5WzFdID4gMCB8fCBpbnRlbnNpdHlbMl0gPiAwKSB7XG4gICAgICAgICAgICBlbWl0dGluZ0xvY2FsQ291bnQrKztcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgaWYgKGlzQ2FwYWNpdHlFeGNlZWRlZCAmJiAhdGhpcy5fX2lzQ2FwYWNpdHlXYXJuZWQpIHtcbiAgICAgIExvZ2dlci5kZWZhdWx0Lndhcm4oXG4gICAgICAgIGBMaWdodENsdXN0ZXJTeXN0ZW06IFRoZSBudW1iZXIgb2YgZW5hYmxlZCBsaWdodHMgZXhjZWVkcyBDb25maWcubWF4TGlnaHRMaXN0TGVuZ3RoICgke2NhcGFjaXR5fSkuIFRoZSBvdGhlciBsaWdodHMgYXJlIGlnbm9yZWQuYFxuICAgICAgKTtcbiAgICAgIHRoaXMuX19pc0NhcGFjaXR5V2FybmVkID0gdHJ1ZTtcbiAgICB9XG4gICAgLy8gYWxsLWxpZ2h0IGxpc3QgPSBbbGlnaHRzIHRoYXQgY2FuIG5vdCBiZSBjdWxsZWQuLi4sIGxvY2FsIGxpZ2h0cy4uLl1cbiAgICAvLyBUaGUgbG9jYWwgZW50cmllcyBhcmUgY29sbGVjdGVkIGluIGEgc2VwYXJhdGUgYXJyYXkgZmlyc3QsIGJlY2F1c2UgdGhleSBnbyBpbnRvIGJvdGggbGlzdHMuXG4gICAgZW50cmllcy5zZXQobG9jYWxFbnRyaWVzLnN1YmFycmF5KDAsIGxvY2FsQ291bnQpLCBnbG9iYWxDb3VudCk7XG4gICAgY29uc3QgYWxsQ291bnQgPSBnbG9iYWxDb3VudCArIGxvY2FsQ291bnQ7XG4gICAgdGhpcy5fX2FsbENvdW50ID0gYWxsQ291bnQ7XG4gICAgdGhpcy5fX2dsb2JhbENvdW50ID0gZ2xvYmFsQ291bnQ7XG4gICAgdGhpcy5fX2xvY2FsQ291bnQgPSBsb2NhbENvdW50O1xuICAgIHRoaXMuX19lbWl0dGluZ0xvY2FsQ291bnQgPSBlbWl0dGluZ0xvY2FsQ291bnQ7XG5cbiAgICAvLyBDaGFuZ2UgZGV0ZWN0aW9uIGFnYWluc3QgdGhlIHByZXZpb3VzIGZyYW1lOiBpZiBuZWl0aGVyIHRoZSBlbnRyaWVzIG5vciB0aGUgc3BoZXJlcyBjaGFuZ2VkLCB0aGUgY2x1c3RlclxuICAgIC8vIHRhYmxlcyBidWlsdCBpbiB0aGUgcHJldmlvdXMgZnJhbWUgYXJlIHN0aWxsIHZhbGlkLCBzbyB0aGUgQ1BVIGJ1aWxkIGFuZCB0aGUgR1BVIGRpc3BhdGNoIGFyZSBza2lwcGVkLlxuICAgIC8vIFRoZSBjb3VudHMgYXJlIGNvbXBhcmVkIGZpcnN0IChjaGVhcCksIHRoZW4gdGhlIGVsZW1lbnRzIG9mIHRoZSB1c2VkIHBhcnQgb25seS5cbiAgICBsZXQgaXNDaGFuZ2VkID0gYWxsQ291bnQgIT09IHRoaXMuX19wcmV2QWxsQ291bnQgfHwgZ2xvYmFsQ291bnQgIT09IHRoaXMuX19wcmV2R2xvYmFsQ291bnQ7XG4gICAgaWYgKCFpc0NoYW5nZWQpIHtcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgYWxsQ291bnQ7IGkrKykge1xuICAgICAgICBpZiAoZW50cmllc1tpXSAhPT0gdGhpcy5fX3ByZXZFbnRyaWVzW2ldKSB7XG4gICAgICAgICAgaXNDaGFuZ2VkID0gdHJ1ZTtcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgICBpZiAoIWlzQ2hhbmdlZCkge1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBsb2NhbENvdW50ICogNDsgaSsrKSB7XG4gICAgICAgIGlmIChzcGhlcmVzW2ldICE9PSB0aGlzLl9fcHJldlNwaGVyZXNbaV0pIHtcbiAgICAgICAgICBpc0NoYW5nZWQgPSB0cnVlO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICAgIGlmIChpc0NoYW5nZWQpIHtcbiAgICAgIHRoaXMuX19wcmV2RW50cmllcy5zZXQoZW50cmllcy5zdWJhcnJheSgwLCBhbGxDb3VudCkpO1xuICAgICAgdGhpcy5fX3ByZXZTcGhlcmVzLnNldChzcGhlcmVzLnN1YmFycmF5KDAsIGxvY2FsQ291bnQgKiA0KSk7XG4gICAgICB0aGlzLl9fcHJldkFsbENvdW50ID0gYWxsQ291bnQ7XG4gICAgICB0aGlzLl9fcHJldkdsb2JhbENvdW50ID0gZ2xvYmFsQ291bnQ7XG4gICAgfVxuICAgIHJldHVybiBpc0NoYW5nZWQ7XG4gIH1cblxuICAvKipcbiAgICogV3JpdGVzIHRoZSBzdW0gb2YgdGhlIGFtYmllbnQgbGlnaHRzIChjb2xsZWN0ZWQgYnkgX19jb2xsZWN0TGlnaHRzKSBpbnRvIHRoZSBgYW1iaWVudExpZ2h0SW50ZW5zaXR5YCBnbG9iYWxcbiAgICogcHJvcGVydHkuXG4gICAqIEByZXR1cm5zIHRydWUgaWYgdGhlIHZhbHVlIGNoYW5nZWRcbiAgICovXG4gIHByaXZhdGUgX193cml0ZUFtYmllbnREYXRhKCkge1xuICAgIGNvbnN0IGRhdGEgPSB0aGlzLl9fYW1iaWVudERhdGEhO1xuICAgIGNvbnN0IHN1bSA9IHRoaXMuX19hbWJpZW50U3VtO1xuICAgIC8vIENvbXBhcmUgd2l0aCB0aGUgc3RvcmVkIEZsb2F0MzIgdmFsdWVzLCBzbyBhIHN1bSB0aGF0IHJvdW5kcyB0byB0aGUgc2FtZSB2YWx1ZSBpcyBub3QgYSBjaGFuZ2UuXG4gICAgY29uc3QgciA9IE1hdGguZnJvdW5kKHN1bVswXSk7XG4gICAgY29uc3QgZyA9IE1hdGguZnJvdW5kKHN1bVsxXSk7XG4gICAgY29uc3QgYiA9IE1hdGguZnJvdW5kKHN1bVsyXSk7XG4gICAgaWYgKGRhdGFbMF0gPT09IHIgJiYgZGF0YVsxXSA9PT0gZyAmJiBkYXRhWzJdID09PSBiKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGRhdGFbMF0gPSByO1xuICAgIGRhdGFbMV0gPSBnO1xuICAgIGRhdGFbMl0gPSBiO1xuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIFdyaXRlcyB0aGUgYWxsLWxpZ2h0IGxpc3QgaW50byB0aGUgYGNsdXN0ZXJlZExpZ2h0RGF0YWAgZ2xvYmFsIHByb3BlcnR5LlxuICAgKlxuICAgKiBUaGUgbGF5b3V0IGlzIGRvY3VtZW50ZWQgaW4gTGlnaHRDbHVzdGVyTGF5b3V0LnRzOiAoYWxsQ291bnQsIGdsb2JhbENvdW50LCBsb2NhbENvdW50LCBzcGhlcmVCYXNlKSBmb2xsb3dlZCBieVxuICAgKiB0aGUgZW50cmllcywgNCBwZXIgdmVjNC4gVGhlIHNoYWRlcnMgcmVhZCB0aGUgY291bnRzIGZyb20gdGhlIGhlYWRlcjogYGdsb2JhbENvdW50YCBpcyBob3cgbWFueSBlbnRyaWVzIHRoZXlcbiAgICogcmVhZCBmcm9tIHRoZSBhbGwtbGlnaHQgbGlzdCwgYW5kIHRoZSByZXN0IG9mIHRoZSBsaXN0IG9mIGEgY2x1c3RlcmVkIGZyYWdtZW50IGNvbWVzIGZyb20gdGhlIHZpZXcgcmVnaW9uLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3dyaXRlR2xvYmFsRGF0YSgpIHtcbiAgICBjb25zdCBkYXRhID0gdGhpcy5fX2dsb2JhbERhdGEhO1xuICAgIGRhdGFbMF0gPSB0aGlzLl9fYWxsQ291bnQ7XG4gICAgZGF0YVsxXSA9IHRoaXMuX19nbG9iYWxDb3VudDtcbiAgICBkYXRhWzJdID0gdGhpcy5fX2xvY2FsQ291bnQ7XG4gICAgLy8gVGhlIHNwaGVyZSByZWdpb24gaXMgbm8gbG9uZ2VyIHN0b3JlZCBpbiB0aGUgR1BVIGluc3RhbmNlIGRhdGEgKHRoZSBHUFUgYnVpbGQgcmVjZWl2ZXMgaXRzIG93biBzb3J0ZWQgaW5wdXQpLlxuICAgIGRhdGFbM10gPSAtMTtcbiAgICBjb25zdCBvZmZzZXQgPSBMaWdodENsdXN0ZXJMYXlvdXQuZ2xvYmFsSGVhZGVyVmVjNENvdW50ICogNDtcbiAgICAvLyBPbmx5IHRoZSB1c2VkIHBhcnQgaXMgY29waWVkOiB0aGUgcmVzdCBvZiB0aGUgbGlzdCBpcyBuZXZlciByZWFkICh0aGUgY291bnRzIGJvdW5kIHRoZSBzaGFkZXIgbG9vcHMpLCBhbmRcbiAgICAvLyBsZWF2aW5nIGl0IHVudG91Y2hlZCBhdm9pZHMgdXBsb2FkaW5nIGxhcmdlIHJhbmdlcyB3aGVuIHRoZSBzY2VuZSBoYXMgZmV3IGxpZ2h0cy5cbiAgICBkYXRhLnNldCh0aGlzLl9fZW50cmllcy5zdWJhcnJheSgwLCB0aGlzLl9fYWxsQ291bnQpLCBvZmZzZXQpO1xuICB9XG5cbiAgLyoqXG4gICAqIExpc3RzIHRoZSBjYW1lcmFzIG9mIHRoZSByZW5kZXIgcGFzc2VzIHRoYXQgbWF5IGRyYXcgbGl0IG1hdGVyaWFscywgaW4gdGhlIG9yZGVyIG9mIHRoZSByZW5kZXIgcGFzc2VzLlxuICAgKiBUaGUgcnVsZXMgYXJlIHRoZSBzYW1lIGFzIHRoZSBjYW1lcmEgc2VsZWN0aW9uIG9mIHRoZSByZW5kZXJpbmcgc3RyYXRlZ2llcy5cbiAgICovXG4gIHByaXZhdGUgX19jb2xsZWN0Q2FtZXJhcyhleHByZXNzaW9uczogcmVhZG9ubHkgRXhwcmVzc2lvbltdKSB7XG4gICAgY29uc3QgZW5naW5lID0gdGhpcy5fX2VuZ2luZTtcbiAgICBjb25zdCB3ZWJYUlN5c3RlbSA9IGVuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ7XG4gICAgY29uc3QgY2FtZXJhU2lkczogbnVtYmVyW10gPSBbXTtcbiAgICBjb25zdCBhZGQgPSAoc2lkOiBudW1iZXIpID0+IHtcbiAgICAgIGlmIChzaWQgPj0gMCAmJiAhY2FtZXJhU2lkcy5pbmNsdWRlcyhzaWQpKSB7XG4gICAgICAgIGNhbWVyYVNpZHMucHVzaChzaWQpO1xuICAgICAgfVxuICAgIH07XG4gICAgZm9yIChjb25zdCBleHByZXNzaW9uIG9mIGV4cHJlc3Npb25zKSB7XG4gICAgICBmb3IgKGNvbnN0IHJlbmRlclBhc3Mgb2YgZXhwcmVzc2lvbi5yZW5kZXJQYXNzZXMpIHtcbiAgICAgICAgLy8gU2NyZWVuLXNwYWNlIHBhc3NlcyBhbmQgcGFzc2VzIG92ZXJyaWRpbmcgdGhlIG1hdGVyaWFsIChzaGFkb3cgbWFwcywgYmx1ciwgLi4uKSBoYXZlIG5vIGxpdCBtYXRlcmlhbHMuXG4gICAgICAgIC8vIFRoZXkgdXNlIG5laXRoZXIgdGhlIGFsbC1saWdodCBsaXN0IG5vciB0aGUgY2x1c3RlcnMsIHNvIHRoZWlyIGNhbWVyYXMgZG8gbm90IG5lZWQgYSB2aWV3LlxuICAgICAgICBpZiAocmVuZGVyUGFzcy5pc0J1ZmZlckxlc3NSZW5kZXJpbmdNb2RlKCkgfHwgcmVuZGVyUGFzcy5tYXRlcmlhbCAhPSBudWxsKSB7XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cbiAgICAgICAgaWYgKHdlYlhSU3lzdGVtPy5pc1dlYlhSTW9kZSAmJiByZW5kZXJQYXNzLmlzVnJSZW5kZXJpbmcpIHtcbiAgICAgICAgICAvLyBXaXRoIHNlcGFyYXRlIHBlci1leWUgcGFzc2VzLCBlYWNoIGV5ZSBoYXMgaXRzIG93biBjYW1lcmEgY29tcG9uZW50IGFuZCBwYXNzLCBzbyBlYWNoIGV5ZSBnZXRzIGl0c1xuICAgICAgICAgIC8vIG93biB2aWV3IHJlZ2lvbiAodHdvIHZpZXdzIGluIHRoZSB3b3JzdCBjYXNlKS5cbiAgICAgICAgICAvLyBJbiBtdWx0aXZpZXcgcmVuZGVyaW5nIG9uZSBwYXNzIGRyYXdzIGJvdGggZXllcyBhbmQgdGhlIGZyYWdtZW50IHNoYWRlcnMgY2FuIG5vdCB0ZWxsIHdoaWNoIGV5ZSB0aGV5XG4gICAgICAgICAgLy8gcmVuZGVyLCBzbyBhIHNpbmdsZSB2aWV3IHJlZ2lvbiBjb3VsZCBub3QgYmUgY29ycmVjdCBmb3IgYm90aCBleWVzOiBubyB2aWV3IGlzIGNyZWF0ZWQgYW5kIGJvdGggZXllc1xuICAgICAgICAgIC8vIHVzZSB0aGUgYWxsLWxpZ2h0IGxpc3QuXG4gICAgICAgICAgaWYgKCF3ZWJYUlN5c3RlbS5pc011bHRpVmlldygpKSB7XG4gICAgICAgICAgICBhZGQod2ViWFJTeXN0ZW0uX2dldENhbWVyYUNvbXBvbmVudFNJREF0KDApKTtcbiAgICAgICAgICAgIGFkZCh3ZWJYUlN5c3RlbS5fZ2V0Q2FtZXJhQ29tcG9uZW50U0lEQXQoMSkpO1xuICAgICAgICAgIH1cbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgICAvLyBBIHBhc3Mgd2l0aG91dCBhIGNhbWVyYSB1c2VzIHRoZSBjdXJyZW50IGNhbWVyYSwgdGhlIHNhbWUgZmFsbGJhY2sgdGhlIHN0cmF0ZWdpZXMgdXNlIGZvciB0aGUgZHJhdy5cbiAgICAgICAgbGV0IGNhbWVyYUNvbXBvbmVudCA9IHJlbmRlclBhc3MuY2FtZXJhQ29tcG9uZW50O1xuICAgICAgICBpZiAoY2FtZXJhQ29tcG9uZW50ID09IG51bGwpIHtcbiAgICAgICAgICBjYW1lcmFDb21wb25lbnQgPSBlbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnQoXG4gICAgICAgICAgICBDYW1lcmFDb21wb25lbnQsXG4gICAgICAgICAgICBDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudChlbmdpbmUpXG4gICAgICAgICAgKSBhcyBDYW1lcmFDb21wb25lbnQgfCB1bmRlZmluZWQ7XG4gICAgICAgIH1cbiAgICAgICAgLy8gQSBjYW1lcmEgc3luY2VkIHRvIHRoZSBzdW4gbGlnaHQgaGFzIG5vIG1lYW5pbmdmdWwgdmlldyBvZiB0aGUgc2NlbmUgKHNoYWRvdyBtYXAgY2FtZXJhcykuXG4gICAgICAgIGlmIChjYW1lcmFDb21wb25lbnQgPT0gbnVsbCB8fCBjYW1lcmFDb21wb25lbnQuaXNTeW5jVG9MaWdodCkge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIGFkZChjYW1lcmFDb21wb25lbnQuY29tcG9uZW50U0lEKTtcbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIGNhbWVyYVNpZHM7XG4gIH1cblxuICAvKipcbiAgICogQXNzaWducyB0aGUgdmlldyBzbG90cyB0byB0aGUgY2FtZXJhcywgYnVpbGRzIHRoZSB2aWV3cyB3aG9zZSBpbnB1dHMgY2hhbmdlZCBhbmQgdXBkYXRlcyB0aGVcbiAgICogYGxpZ2h0Q2x1c3RlclZpZXdJbmZvYCBvZiB0aGUgY2FtZXJhcy5cbiAgICogQHJldHVybnMgdHJ1ZSBpZiBhbnl0aGluZyB3YXMgd3JpdHRlblxuICAgKi9cbiAgcHJpdmF0ZSBfX2Fzc2lnblZpZXdzKGNhbWVyYVNpZHM6IG51bWJlcltdLCBtYXhWaWV3TnVtYmVyOiBudW1iZXIsIGlzTGlnaHRzQ2hhbmdlZDogYm9vbGVhbiwgaXNHcHVCdWlsZDogYm9vbGVhbikge1xuICAgIGNvbnN0IGVuZ2luZSA9IHRoaXMuX19lbmdpbmU7XG4gICAgY29uc3QgbGF5b3V0ID0gdGhpcy5fX2xheW91dCE7XG4gICAgbGV0IGlzQ2hhbmdlZCA9IGZhbHNlO1xuXG4gICAgLy8gU2xvdHMgYXJlIHN0aWNreTogYSBjYW1lcmEga2VlcHMgdGhlIHNsb3QgaXQgaGFkIGluIHRoZSBwcmV2aW91cyBmcmFtZS4gVGhlIHJlZ2lvbiBtZW1vcnksIHRoZSBleGNsdWRlZCBieXRlXG4gICAgLy8gcmFuZ2VzIGFuZCB0aGUgcGVyLXNsb3QgbWF0cmljZXMgdGhlbiBzdGF5IGFzc29jaWF0ZWQgd2l0aCB0aGUgc2FtZSBjYW1lcmEsIHNvIGEgc3RhdGljIHNjZW5lIGRvZXMgbm90XG4gICAgLy8gcmVidWlsZCBhbnl0aGluZywgYW5kIHRoZSBjYW1lcmFzIHRoYXQgYXBwZWFyIGxhdGVyIGZpbGwgdGhlIGZyZWUgc2xvdHMgaW4gdGhlIG9yZGVyIG9mIHRoZSByZW5kZXIgcGFzc2VzLlxuICAgIC8vIE1vcmUgY2FtZXJhcyB0aGFuIHNsb3RzIGlzIGFsbG93ZWQ6IHRoZSBleHRyYSBvbmVzIHVzZSB0aGUgYWxsLWxpZ2h0IGxpc3QuXG4gICAgY29uc3QgbmV3U2xvdENhbWVyYVNpZHM6IG51bWJlcltdID0gbmV3IEFycmF5KG1heFZpZXdOdW1iZXIpLmZpbGwoLTEpO1xuICAgIGZvciAoY29uc3Qgc2lkIG9mIGNhbWVyYVNpZHMpIHtcbiAgICAgIGNvbnN0IHNsb3QgPSB0aGlzLl9fc2xvdENhbWVyYVNpZHMuaW5kZXhPZihzaWQpO1xuICAgICAgaWYgKHNsb3QgPj0gMCkge1xuICAgICAgICBuZXdTbG90Q2FtZXJhU2lkc1tzbG90XSA9IHNpZDtcbiAgICAgIH1cbiAgICB9XG4gICAgZm9yIChjb25zdCBzaWQgb2YgY2FtZXJhU2lkcykge1xuICAgICAgaWYgKG5ld1Nsb3RDYW1lcmFTaWRzLmluY2x1ZGVzKHNpZCkpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBzbG90ID0gbmV3U2xvdENhbWVyYVNpZHMuaW5kZXhPZigtMSk7XG4gICAgICBpZiAoc2xvdCA8IDApIHtcbiAgICAgICAgYnJlYWs7XG4gICAgICB9XG4gICAgICBuZXdTbG90Q2FtZXJhU2lkc1tzbG90XSA9IHNpZDtcbiAgICB9XG5cbiAgICAvLyBDYW1lcmFzIHRoYXQgbG9zdCB0aGVpciB2aWV3IHVzZSB0aGUgYWxsLWxpZ2h0IGxpc3QuXG4gICAgZm9yIChjb25zdCBzaWQgb2YgQXJyYXkuZnJvbSh0aGlzLl9fY2FtZXJhc1dpdGhWaWV3KSkge1xuICAgICAgaWYgKCFuZXdTbG90Q2FtZXJhU2lkcy5pbmNsdWRlcyhzaWQpKSB7XG4gICAgICAgIGNvbnN0IGNhbWVyYSA9IGVuZ2luZS5jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudChDYW1lcmFDb21wb25lbnQsIHNpZCkgYXMgQ2FtZXJhQ29tcG9uZW50IHwgdW5kZWZpbmVkO1xuICAgICAgICBpZiAoY2FtZXJhICE9IG51bGwgJiYgY2FtZXJhLl9saWdodENsdXN0ZXJWaWV3SW5mb0ZvckdwdS5fdlswXSAhPT0gLTEpIHtcbiAgICAgICAgICBjYW1lcmEuX2xpZ2h0Q2x1c3RlclZpZXdJbmZvRm9yR3B1Ll92WzBdID0gLTE7XG4gICAgICAgICAgaXNDaGFuZ2VkID0gdHJ1ZTtcbiAgICAgICAgfVxuICAgICAgICB0aGlzLl9fY2FtZXJhc1dpdGhWaWV3LmRlbGV0ZShzaWQpO1xuICAgICAgfVxuICAgIH1cblxuICAgIGZvciAobGV0IHNsb3QgPSAwOyBzbG90IDwgbWF4Vmlld051bWJlcjsgc2xvdCsrKSB7XG4gICAgICBjb25zdCBzaWQgPSBuZXdTbG90Q2FtZXJhU2lkc1tzbG90XTtcbiAgICAgIGlmIChzaWQgIT09IHRoaXMuX19zbG90Q2FtZXJhU2lkc1tzbG90XSkge1xuICAgICAgICB0aGlzLl9fc2xvdENhbWVyYVNpZHNbc2xvdF0gPSBzaWQ7XG4gICAgICAgIHRoaXMuX19zbG90VmFsaWRbc2xvdF0gPSBmYWxzZTtcbiAgICAgIH1cbiAgICAgIGlmIChzaWQgPCAwKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgY2FtZXJhID0gZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50KENhbWVyYUNvbXBvbmVudCwgc2lkKSBhcyBDYW1lcmFDb21wb25lbnQgfCB1bmRlZmluZWQ7XG4gICAgICBpZiAoY2FtZXJhID09IG51bGwpIHtcbiAgICAgICAgdGhpcy5fX3Nsb3RDYW1lcmFTaWRzW3Nsb3RdID0gLTE7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgbGV0IHJlZ2lvbiA9IHRoaXMuX192aWV3UmVnaW9uc1tzbG90XTtcbiAgICAgIGlmIChyZWdpb24gPT0gbnVsbCkge1xuICAgICAgICByZWdpb24gPSB0aGlzLl9fYWxsb2NhdGUobGF5b3V0LnZpZXdWZWM0Q291bnQpO1xuICAgICAgICBpZiAocmVnaW9uID09IG51bGwpIHtcbiAgICAgICAgICB0aGlzLl9fc2xvdENhbWVyYVNpZHNbc2xvdF0gPSAtMTtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgICB0aGlzLl9fdmlld1JlZ2lvbnNbc2xvdF0gPSByZWdpb247XG4gICAgICAgIC8vIEV2ZXJ5dGhpbmcgYWZ0ZXIgdGhlIGhlYWRlciAodGhlIGNsdXN0ZXIgdGFibGUgYW5kIHRoZSBsaWdodCBpbmRleCBsaXN0KSBpcyB1cGxvYWRlZCBzZXBhcmF0ZWx5LlxuICAgICAgICBjb25zdCBzdGFydCA9IChyZWdpb24udmVjNEJhc2UgKyBMaWdodENsdXN0ZXJMYXlvdXQudmlld0hlYWRlclZlYzRDb3VudCkgKiAxNjtcbiAgICAgICAgdGhpcy5fX2V4Y2x1ZGVkQnl0ZVJhbmdlcy5wdXNoKFtzdGFydCwgKHJlZ2lvbi52ZWM0QmFzZSArIGxheW91dC52aWV3VmVjNENvdW50KSAqIDE2XSk7XG4gICAgICAgIHRoaXMuX19leGNsdWRlZEJ5dGVSYW5nZXMuc29ydCgoYSwgYikgPT4gYVswXSAtIGJbMF0pO1xuICAgICAgfVxuXG4gICAgICBjb25zdCB2aWV3TWF0cml4ID0gY2FtZXJhLnZpZXdNYXRyaXguX3Y7XG4gICAgICBjb25zdCBwcm9qZWN0aW9uTWF0cml4ID0gY2FtZXJhLl9wcm9qZWN0aW9uTWF0cml4Rm9yR3B1Ll92O1xuICAgICAgY29uc3QgbWF0cmljZXMgPSB0aGlzLl9fc2xvdE1hdHJpY2VzO1xuICAgICAgY29uc3QgbWF0cml4T2Zmc2V0ID0gc2xvdCAqIDMyO1xuICAgICAgLy8gVGhlIHByZXZpb3VzIG1hdHJpY2VzIGFyZSBrZXB0IHBlciBzbG90LCBzbyBhIHZpZXcgaXMgcmVidWlsdCBvbmx5IHdoZW4gaXRzIGlucHV0cyBjaGFuZ2VkOiB0aGUgbGlnaHRzLCB0aGVcbiAgICAgIC8vIGNhbWVyYSBtYXRyaWNlcywgb3IgdGhlIHNsb3QgaXRzZWxmIChhIG5ldyBjYW1lcmEsIG9yIGEgcmVidWlsZCBmb3JjZWQgYnkgdGhlIEdQVSBidWlsZCkuXG4gICAgICBsZXQgaXNNYXRyaXhDaGFuZ2VkID0gZmFsc2U7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IDE2OyBpKyspIHtcbiAgICAgICAgaWYgKG1hdHJpY2VzW21hdHJpeE9mZnNldCArIGldICE9PSB2aWV3TWF0cml4W2ldIHx8IG1hdHJpY2VzW21hdHJpeE9mZnNldCArIDE2ICsgaV0gIT09IHByb2plY3Rpb25NYXRyaXhbaV0pIHtcbiAgICAgICAgICBpc01hdHJpeENoYW5nZWQgPSB0cnVlO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBpZiAoaXNMaWdodHNDaGFuZ2VkIHx8IGlzTWF0cml4Q2hhbmdlZCB8fCAhdGhpcy5fX3Nsb3RWYWxpZFtzbG90XSkge1xuICAgICAgICBtYXRyaWNlcy5zZXQodmlld01hdHJpeCwgbWF0cml4T2Zmc2V0KTtcbiAgICAgICAgbWF0cmljZXMuc2V0KHByb2plY3Rpb25NYXRyaXgsIG1hdHJpeE9mZnNldCArIDE2KTtcbiAgICAgICAgLy8gVGhlIGhlYWRlciBob2xkcyB0aGUgY2xpcCByb3dzLCB0aGUgZGVwdGggcm93LCB0aGUgZ3JpZCBzaXplIGFuZCB0aGUgc2xpY2UgcmFuZ2UgKHNlZSBMaWdodENsdXN0ZXJMYXlvdXQpLlxuICAgICAgICB3cml0ZUxpZ2h0Q2x1c3RlclZpZXdIZWFkZXIoXG4gICAgICAgICAgcmVnaW9uLmFycmF5LFxuICAgICAgICAgIDAsXG4gICAgICAgICAgdmlld01hdHJpeCxcbiAgICAgICAgICBwcm9qZWN0aW9uTWF0cml4LFxuICAgICAgICAgIHRoaXMuX19zcGhlcmVzLFxuICAgICAgICAgIHRoaXMuX19sb2NhbENvdW50LFxuICAgICAgICAgIGxheW91dCxcbiAgICAgICAgICBjYW1lcmEuek5lYXIsXG4gICAgICAgICAgY2FtZXJhLnpGYXJcbiAgICAgICAgKTtcbiAgICAgICAgLy8gVGhlIGxpZ2h0IG9yZGVyIGFuZCB0aGUgcGVyLXNsaWNlIGxpZ2h0IHJhbmdlcyBmb3IgdGhlIGJ1aWxkZXJzIChhbmQgdGhlIEdQVSBidWlsZCBpbnB1dCBvZiB0aGUgc2xvdCkuXG4gICAgICAgIHRoaXMuX19wcmVwYXJlVmlld0J1aWxkKHJlZ2lvbi5hcnJheSwgc2xvdCwgaXNHcHVCdWlsZCwgbGF5b3V0KTtcbiAgICAgICAgdGhpcy5fX3Nsb3RMb2NhbENvdW50c1tzbG90XSA9IHRoaXMuX19sb2NhbENvdW50O1xuICAgICAgICBpZiAoIWlzR3B1QnVpbGQpIHtcbiAgICAgICAgICAvLyBDUFUgYnVpbGQ6IHdyaXRlIHRoZSB0YWJsZSBhbmQgdGhlIGluZGV4IGxpc3QgZGlyZWN0bHkgaW50byB0aGUgcmVnaW9uIG1lbW9yeS4gVGhlIGNvbXB1dGUgc2hhZGVyXG4gICAgICAgICAgLy8gd3JpdGVzIHRoZSBzYW1lIGJ5dGVzIGludG8gdGhlIHNhbWUgcmVnaW9uLCB3aGljaCBpcyB3aHkgdGhlIHNoYWRlcnMgYW5kIHRoZSBzdHJhdGVneSBkbyBub3QgY2FyZVxuICAgICAgICAgIC8vIHdoaWNoIGJhY2tlbmQgYnVpbHQgdGhlIHZpZXcuXG4gICAgICAgICAgdGhpcy5fX3NjcmF0Y2ggPz89IGNyZWF0ZUxpZ2h0Q2x1c3RlckJ1aWxkU2NyYXRjaChsYXlvdXQpO1xuICAgICAgICAgIGJ1aWxkTGlnaHRDbHVzdGVyc09uQ3B1KFxuICAgICAgICAgICAgcmVnaW9uLmFycmF5LFxuICAgICAgICAgICAgMCxcbiAgICAgICAgICAgIGxheW91dCxcbiAgICAgICAgICAgIHRoaXMuX19zb3J0ZWRTcGhlcmVzLFxuICAgICAgICAgICAgdGhpcy5fX3NvcnRlZEVudHJpZXMsXG4gICAgICAgICAgICB0aGlzLl9fbG9jYWxDb3VudCxcbiAgICAgICAgICAgIHRoaXMuX19zY3JhdGNoXG4gICAgICAgICAgKTtcbiAgICAgICAgICAvLyBPbmx5IHRoZSB0YWJsZSBhbmQgdGhlIHVzZWQgcGFydCBvZiB0aGUgbGlnaHQgaW5kZXggbGlzdCBoYXZlIHRvIHJlYWNoIHRoZSBHUFUuXG4gICAgICAgICAgY29uc3Qgc3RhcnQgPSAocmVnaW9uLnZlYzRCYXNlICsgTGlnaHRDbHVzdGVyTGF5b3V0LnZpZXdIZWFkZXJWZWM0Q291bnQpICogMTY7XG4gICAgICAgICAgY29uc3QgdXNlZFZlYzRDb3VudCA9IGxheW91dC50YWJsZVZlYzRDb3VudCArIHRoaXMuX19zY3JhdGNoLnVzZWRJbmRleFZlYzRDb3VudDtcbiAgICAgICAgICB0aGlzLl9fZGlydHlCeXRlUmFuZ2VzLnB1c2goW3N0YXJ0LCBzdGFydCArIHVzZWRWZWM0Q291bnQgKiAxNl0pO1xuICAgICAgICB9XG4gICAgICAgIHRoaXMuX19zbG90VmFsaWRbc2xvdF0gPSB0cnVlO1xuICAgICAgICBpc0NoYW5nZWQgPSB0cnVlO1xuICAgICAgfVxuXG4gICAgICAvLyBQdWJsaXNoIHRoZSByZWdpb24gdG8gdGhlIGNhbWVyYS4gVGhlIHNoYWRlcnMgcmVhZCB0aGlzIHZhbHVlIGFzIHRoZSB2aWV3IGluZGV4IChgdmlld0Jhc2VgKSwgc28gLTEgKHNldFxuICAgICAgLy8gYWJvdmUgd2hlbiB0aGUgY2FtZXJhIGxvc3QgaXRzIHZpZXcpIG1ha2VzIHRoZW0gdXNlIHRoZSBhbGwtbGlnaHQgbGlzdC5cbiAgICAgIGNvbnN0IHZpZXdJbmZvID0gY2FtZXJhLl9saWdodENsdXN0ZXJWaWV3SW5mb0ZvckdwdS5fdjtcbiAgICAgIGlmICh2aWV3SW5mb1swXSAhPT0gcmVnaW9uLnZlYzRCYXNlKSB7XG4gICAgICAgIHZpZXdJbmZvWzBdID0gcmVnaW9uLnZlYzRCYXNlO1xuICAgICAgICBpc0NoYW5nZWQgPSB0cnVlO1xuICAgICAgfVxuICAgICAgdGhpcy5fX2NhbWVyYXNXaXRoVmlldy5hZGQoc2lkKTtcbiAgICB9XG5cbiAgICAvLyBUaGUgR1BVIGJ1aWxkIG5lZWRzIHRoZSBpbnB1dCBvZiBldmVyeSB2YWxpZCB2aWV3ICh0byByZWJ1aWxkIHRoZW0gYWZ0ZXIgdGhlIHN0b3JhZ2UgYnVmZmVyIGlzIHJlY3JlYXRlZCksXG4gICAgLy8gYW5kIHRoZSBpbnB1dCBvZiBlYWNoIHZpZXcgaXMga2VwdCBpbiB0aGUgYnVpbGQgZGF0YSBvZiBpdHMgc2xvdC5cbiAgICB0aGlzLl9fZ3B1QnVpbGRWaWV3cy5sZW5ndGggPSAwO1xuICAgIGlmIChpc0dwdUJ1aWxkKSB7XG4gICAgICBmb3IgKGxldCBzbG90ID0gMDsgc2xvdCA8IG1heFZpZXdOdW1iZXI7IHNsb3QrKykge1xuICAgICAgICBjb25zdCByZWdpb24gPSB0aGlzLl9fdmlld1JlZ2lvbnNbc2xvdF07XG4gICAgICAgIGlmICh0aGlzLl9fc2xvdFZhbGlkW3Nsb3RdICYmIHJlZ2lvbiAhPSBudWxsICYmIHRoaXMuX19zbG90Q2FtZXJhU2lkc1tzbG90XSA+PSAwKSB7XG4gICAgICAgICAgdGhpcy5fX2dwdUJ1aWxkVmlld3MucHVzaCh7XG4gICAgICAgICAgICB2aWV3VmVjNEJhc2U6IHJlZ2lvbi52ZWM0QmFzZSxcbiAgICAgICAgICAgIGxvY2FsQ291bnQ6IHRoaXMuX19zbG90TG9jYWxDb3VudHNbc2xvdF0sXG4gICAgICAgICAgICBkYXRhT2Zmc2V0OiBzbG90ICogdGhpcy5fX2dwdUJ1aWxkU3RyaWRlLFxuICAgICAgICAgIH0pO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiBpc0NoYW5nZWQ7XG4gIH1cblxuICAvKipcbiAgICogUHJlcGFyZXMgdGhlIGxpZ2h0IG9yZGVyIGFuZCB0aGUgWiBzbGljZSByYW5nZXMgb2YgYSB2aWV3IGZvciB0aGUgYnVpbGRlcnMuXG4gICAqXG4gICAqIFRoZSBsaWdodHMgYXJlIHNvcnRlZCBieSB0aGVpciB2aWV3IGRlcHRoIHdoZW4gdGhlcmUgYXJlIG1vcmUgbG9jYWwgbGlnaHRzIHRoYW4gdGhlIGNhcGFjaXR5IG9mIGEgY2x1c3Rlciwgc29cbiAgICogdGhhdCBhIGNsdXN0ZXIgd2hpY2ggaXMgZnVsbCBrZWVwcyBpdHMgbmVhcmVzdCBsaWdodHMuIE90aGVyd2lzZSB0aGUgbGlnaHQgY29tcG9uZW50IFNJRCBvcmRlciBpcyBrZXB0IChub1xuICAgKiBjbHVzdGVyIGNhbiBiZSBmdWxsKSwgd2hpY2gga2VlcHMgdGhlIHJlc3VsdCBpZGVudGljYWwgdG8gYSBidWlsZCB3aXRob3V0IGEgY2FwYWNpdHkuXG4gICAqXG4gICAqIEZvciB0aGUgR1BVIGJ1aWxkLCB0aGUgc29ydGVkIHNwaGVyZXMsIGVudHJpZXMgYW5kIHJhbmdlcyBhcmUgY29waWVkIHRvIHRoZSBHUFUgYnVpbGQgZGF0YSBvZiB0aGUgdmlldy5cbiAgICovXG4gIHByaXZhdGUgX19wcmVwYXJlVmlld0J1aWxkKGhlYWRlcjogRmxvYXQzMkFycmF5LCBzbG90OiBudW1iZXIsIGlzR3B1QnVpbGQ6IGJvb2xlYW4sIGxheW91dDogTGlnaHRDbHVzdGVyVmlld0xheW91dCkge1xuICAgIGNvbnN0IGxvY2FsQ291bnQgPSB0aGlzLl9fbG9jYWxDb3VudDtcbiAgICBjb25zdCBjYXBhY2l0eSA9IGxheW91dC5jbHVzdGVyTGlnaHRDYXBhY2l0eTtcbiAgICBjb25zdCBncmlkWiA9IGxheW91dC5ncmlkWjtcbiAgICBjb25zdCBzcGhlcmVzID0gdGhpcy5fX3NwaGVyZXM7XG4gICAgY29uc3QgbG9jYWxFbnRyaWVzID0gdGhpcy5fX2xvY2FsRW50cmllcztcbiAgICBjb25zdCBzb3J0ZWRTcGhlcmVzID0gdGhpcy5fX3NvcnRlZFNwaGVyZXM7XG4gICAgY29uc3Qgc29ydGVkRW50cmllcyA9IHRoaXMuX19zb3J0ZWRFbnRyaWVzO1xuICAgIGNvbnN0IHJhbmdlcyA9IHRoaXMuX19zbGljZVJhbmdlcztcblxuICAgIGlmIChsb2NhbENvdW50IDw9IGNhcGFjaXR5KSB7XG4gICAgICAvLyBObyBjbHVzdGVyIGNhbiBiZSBmdWxsLCBzbyBrZWVwIHRoZSBTSUQgb3JkZXIgYW5kIGxldCBldmVyeSBzbGljZSBzY2FuIGFsbCBsaWdodHMuXG4gICAgICAvLyBFdmVyeSBzbGljZSByYW5nZSBpcyB0aGUgd2hvbGUgbGlzdDogMCA9IG5vIHNvcnRpbmcgd29yayBhbmQgYSBidWlsZCBpZGVudGljYWwgdG8gdGhlIHVuc29ydGVkIG9yZGVyLlxuICAgICAgc29ydGVkU3BoZXJlcy5zZXQoc3BoZXJlcy5zdWJhcnJheSgwLCBsb2NhbENvdW50ICogNCkpO1xuICAgICAgc29ydGVkRW50cmllcy5zZXQobG9jYWxFbnRyaWVzLnN1YmFycmF5KDAsIGxvY2FsQ291bnQpKTtcbiAgICAgIGZvciAobGV0IHogPSAwOyB6IDwgZ3JpZFo7IHorKykge1xuICAgICAgICByYW5nZXNbeiAqIDJdID0gMDtcbiAgICAgICAgcmFuZ2VzW3ogKiAyICsgMV0gPSBsb2NhbENvdW50O1xuICAgICAgfVxuICAgIH0gZWxzZSB7XG4gICAgICAvLyBTb3J0IHRoZSBsaWdodHMgYnkgdmlldyBkZXB0aCAobmVhcmVzdCBmaXJzdCkuIFRoZSBkZXB0aCByb3cgb2YgdGhlIHZpZXcgaGVhZGVyICgxMi4uMTUpIGlzIGFscmVhZHlcbiAgICAgIC8vIG5vcm1hbGl6ZWQsIHNvIHRoZSBkZXB0aCBpcyBhIGRpc3RhbmNlIGluIHdvcmxkIHVuaXRzIGFuZCBjYW4gYmUgY29tcGFyZWQgZGlyZWN0bHkuXG4gICAgICBjb25zdCBkZXB0aHMgPSB0aGlzLl9fc29ydERlcHRocztcbiAgICAgIGNvbnN0IG9yZGVyID0gdGhpcy5fX3NvcnRPcmRlcjtcbiAgICAgIG9yZGVyLmxlbmd0aCA9IGxvY2FsQ291bnQ7XG4gICAgICBjb25zdCBkeCA9IGhlYWRlclsxMl07XG4gICAgICBjb25zdCBkeSA9IGhlYWRlclsxM107XG4gICAgICBjb25zdCBkeiA9IGhlYWRlclsxNF07XG4gICAgICBjb25zdCBkdyA9IGhlYWRlclsxNV07XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IGxvY2FsQ291bnQ7IGkrKykge1xuICAgICAgICBkZXB0aHNbaV0gPSBkeCAqIHNwaGVyZXNbaSAqIDRdICsgZHkgKiBzcGhlcmVzW2kgKiA0ICsgMV0gKyBkeiAqIHNwaGVyZXNbaSAqIDQgKyAyXSArIGR3O1xuICAgICAgICBvcmRlcltpXSA9IGk7XG4gICAgICB9XG4gICAgICBvcmRlci5zb3J0KChhLCBiKSA9PiBkZXB0aHNbYV0gLSBkZXB0aHNbYl0pO1xuICAgICAgLy8gQXBwbHkgdGhlIG9yZGVyIG9uY2U6IGJvdGggdGhlIHNwaGVyZXMgYW5kIHRoZSBlbnRyaWVzIGFyZSBwYXNzZWQgdG8gdGhlIGJ1aWxkZXJzIGluIHRoaXMgb3JkZXIsIHNvIGFcbiAgICAgIC8vIGNsdXN0ZXIgdGhhdCByZWFjaGVzIGl0cyBjYXBhY2l0eSBrZWVwcyB0aGUgbmVhcmVzdCBsaWdodHMgKHRoZSBidWlsZGVycyBzdG9yZSB0aGUgZmlyc3QgbGlnaHRzIHRoZXkgc2VlKS5cbiAgICAgIGZvciAobGV0IGsgPSAwOyBrIDwgbG9jYWxDb3VudDsgaysrKSB7XG4gICAgICAgIGNvbnN0IHNyYyA9IG9yZGVyW2tdO1xuICAgICAgICBzb3J0ZWRTcGhlcmVzW2sgKiA0XSA9IHNwaGVyZXNbc3JjICogNF07XG4gICAgICAgIHNvcnRlZFNwaGVyZXNbayAqIDQgKyAxXSA9IHNwaGVyZXNbc3JjICogNCArIDFdO1xuICAgICAgICBzb3J0ZWRTcGhlcmVzW2sgKiA0ICsgMl0gPSBzcGhlcmVzW3NyYyAqIDQgKyAyXTtcbiAgICAgICAgc29ydGVkU3BoZXJlc1trICogNCArIDNdID0gc3BoZXJlc1tzcmMgKiA0ICsgM107XG4gICAgICAgIHNvcnRlZEVudHJpZXNba10gPSBsb2NhbEVudHJpZXNbc3JjXTtcbiAgICAgIH1cblxuICAgICAgLy8gVGhlIHJhbmdlIG9mIHRoZSBzb3J0ZWQgbGlnaHRzIHdob3NlIHNwaGVyZSBvdmVybGFwcyB0aGUgZGVwdGggcmFuZ2Ugb2YgZWFjaCBzbGljZS4gVGhlIEdQVSBidWlsZCB0ZXN0c1xuICAgICAgLy8gb25seSB0aGUgbGlnaHRzIG9mIHRoZSByYW5nZSBvZiB0aGUgY2x1c3RlcidzIHNsaWNlIGluc3RlYWQgb2YgYWxsIGxpZ2h0cy5cbiAgICAgIC8vIFRoZSByYW5nZXMgYXJlIGNvbnNlcnZhdGl2ZSAodGhleSBjYW4gaW5jbHVkZSBsaWdodHMgdGhhdCBkbyBub3Qgb3ZlcmxhcCksIHdoaWNoIG9ubHkgY29zdHMgYSBmZXcgdGVzdHMuXG4gICAgICAvLyBUaGUgZmlyc3QgYW5kIGxhc3Qgc2xpY2VzIGV4dGVuZCB0byBpbmZpbml0eSwgbGlrZSB0aGUgY2x1c3RlcnMgYXQgdGhlIGJvcmRlciBvZiB0aGUgZ3JpZC5cbiAgICAgIGNvbnN0IHNsaWNlU2NhbGUgPSBoZWFkZXJbMjBdO1xuICAgICAgY29uc3Qgc2xpY2VCaWFzID0gaGVhZGVyWzIxXTtcbiAgICAgIGZvciAobGV0IHogPSAwOyB6IDwgZ3JpZFo7IHorKykge1xuICAgICAgICBjb25zdCBzbGljZU5lYXIgPSB6ID09PSAwID8gTnVtYmVyLk5FR0FUSVZFX0lORklOSVRZIDogTWF0aC5leHAoKHogLSBzbGljZUJpYXMpIC8gc2xpY2VTY2FsZSk7XG4gICAgICAgIGNvbnN0IHNsaWNlRmFyID0geiA9PT0gZ3JpZFogLSAxID8gTnVtYmVyLlBPU0lUSVZFX0lORklOSVRZIDogTWF0aC5leHAoKHogKyAxIC0gc2xpY2VCaWFzKSAvIHNsaWNlU2NhbGUpO1xuICAgICAgICBsZXQgc3RhcnQgPSBsb2NhbENvdW50O1xuICAgICAgICBsZXQgZW5kID0gMDtcbiAgICAgICAgZm9yIChsZXQgayA9IDA7IGsgPCBsb2NhbENvdW50OyBrKyspIHtcbiAgICAgICAgICBjb25zdCBzcmMgPSBvcmRlcltrXTtcbiAgICAgICAgICBjb25zdCBkID0gZGVwdGhzW3NyY107XG4gICAgICAgICAgY29uc3QgciA9IHNwaGVyZXNbc3JjICogNCArIDNdO1xuICAgICAgICAgIGlmIChkICsgciA+PSBzbGljZU5lYXIgJiYgZCAtIHIgPD0gc2xpY2VGYXIpIHtcbiAgICAgICAgICAgIGlmIChrIDwgc3RhcnQpIHN0YXJ0ID0gaztcbiAgICAgICAgICAgIGlmIChrICsgMSA+IGVuZCkgZW5kID0gayArIDE7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICAgIGlmIChzdGFydCA+PSBlbmQpIHtcbiAgICAgICAgICBzdGFydCA9IDA7XG4gICAgICAgICAgZW5kID0gMDtcbiAgICAgICAgfVxuICAgICAgICByYW5nZXNbeiAqIDJdID0gc3RhcnQ7XG4gICAgICAgIHJhbmdlc1t6ICogMiArIDFdID0gZW5kO1xuICAgICAgfVxuICAgIH1cblxuICAgIGlmIChpc0dwdUJ1aWxkKSB7XG4gICAgICAvLyBDb3B5IHRoZSBpbnB1dHMgaW50byB0aGUgcGVyLXNsb3QgYnVpbGQgZGF0YSBvZiBXZWJHcHVMaWdodENsdXN0ZXJCdWlsZGVyLiBUaGUgc2xvdCBzdHJpZGUgcmVzZXJ2ZXMgdGhlXG4gICAgICAvLyBmdWxsIGNhcGFjaXR5IGZvciBldmVyeSB2aWV3IChzcGhlcmVzLCB0aGVuIGVudHJpZXMsIHRoZW4gdGhlIHBlci1zbGljZSByYW5nZXMpLCBzbyBhIHZpZXcgd2hvc2UgbGlnaHRcbiAgICAgIC8vIGNvdW50IHNocmlua3MgZG9lcyBub3QgbW92ZSB0aGUgZGF0YSBvZiB0aGUgb3RoZXIgdmlld3MsIGFuZCB0aGUgc3RvcmFnZSBidWZmZXIgb2Zmc2V0cyBzdGF5IHZhbGlkLlxuICAgICAgY29uc3QgZGF0YU9mZnNldCA9IHNsb3QgKiB0aGlzLl9fZ3B1QnVpbGRTdHJpZGU7XG4gICAgICBjb25zdCBsb2NhbENhcGFjaXR5ID0gdGhpcy5fX2NhcGFjaXR5O1xuICAgICAgY29uc3QgZGF0YSA9IHRoaXMuX19ncHVCdWlsZERhdGE7XG4gICAgICBkYXRhLnNldChzb3J0ZWRTcGhlcmVzLnN1YmFycmF5KDAsIGxvY2FsQ291bnQgKiA0KSwgZGF0YU9mZnNldCk7XG4gICAgICBkYXRhLnNldChzb3J0ZWRFbnRyaWVzLnN1YmFycmF5KDAsIGxvY2FsQ291bnQpLCBkYXRhT2Zmc2V0ICsgbG9jYWxDYXBhY2l0eSAqIDQpO1xuICAgICAgY29uc3QgcmFuZ2VCYXNlID0gZGF0YU9mZnNldCArIGxvY2FsQ2FwYWNpdHkgKiA1O1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBncmlkWiAqIDI7IGkrKykge1xuICAgICAgICBkYXRhW3JhbmdlQmFzZSArIGldID0gcmFuZ2VzW2ldO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBBbGxvY2F0ZXMgYSByZWdpb24gaW4gdGhlIEdQVSBpbnN0YW5jZSBkYXRhLiBSZXR1cm5zIHVuZGVmaW5lZCAoYW5kIGRpc2FibGVzIHRoZSBjbHVzdGVycykgd2hlbiBpdCBmYWlscy5cbiAgICpcbiAgICogVGhlIHJlZ2lvbiBpcyBvcmRpbmFyeSBHUFUgaW5zdGFuY2UgZGF0YTogdGhlIFdlYkdMMiBkYXRhIHRleHR1cmUgLyB0aGUgV2ViR1BVIHN0b3JhZ2UgYnVmZmVyLiBUaGF0IGlzIHdoeSB0aGVcbiAgICogc2hhZGVycyBjYW4gcmVhZCB0aGUgdGFibGUgd2l0aCB0aGUgc2FtZSBgZmV0Y2hFbGVtZW50YCAvIGBnZXRfY2x1c3RlcmVkTGlnaHREYXRhYCBhY2Nlc3NvciBhcyBhbnkgb3RoZXIgZGF0YSxcbiAgICogYW5kIHdoeSB0aGUgc3RyYXRlZ2llcyBoYXZlIHRvIHNraXAgaXQgaW4gdGhlIGdlbmVyaWMgdXBsb2FkIChzZWUgYF9nZXRFeGNsdWRlZEJ5dGVSYW5nZXNgKS5cbiAgICovXG4gIHByaXZhdGUgX19hbGxvY2F0ZSh2ZWM0Q291bnQ6IG51bWJlcik6IEdwdURhdGFSZWdpb24gfCB1bmRlZmluZWQge1xuICAgIGNvbnN0IG1lbW9yeU1hbmFnZXIgPSB0aGlzLl9fZW5naW5lLm1lbW9yeU1hbmFnZXI7XG4gICAgY29uc3QgYnl0ZUxlbmd0aCA9IHZlYzRDb3VudCAqIDE2O1xuICAgIC8vIFRoZSBHUFUgaW5zdGFuY2UgZGF0YSBjYW4gYmUgc3BsaXQgb3ZlciBzZXZlcmFsIGJ1ZmZlcnMgKEJ1ZmZlclVzZSBsYXllcnMpOyB0aGUgZmlyc3Qgb25lIHdpdGggcm9vbSB3aW5zLlxuICAgIGNvbnN0IGxheWVyQ291bnQgPSB0aGlzLl9fZW5naW5lLmNvbmZpZy5idWZmZXJTaXplRGl2aXNpb25SYXRpb3NGb3JHUFVJbnN0YW5jZURhdGFVc2FnZS5sZW5ndGg7XG4gICAgZm9yIChsZXQgbGF5ZXIgPSAwOyBsYXllciA8IGxheWVyQ291bnQ7IGxheWVyKyspIHtcbiAgICAgIGNvbnN0IGJ1ZmZlciA9IG1lbW9yeU1hbmFnZXIuY3JlYXRlT3JHZXRCdWZmZXIoQnVmZmVyVXNlLkdQVUluc3RhbmNlRGF0YSwgbGF5ZXIpO1xuICAgICAgaWYgKGJ1ZmZlci5ieXRlTGVuZ3RoIC0gYnVmZmVyLnRha2VuU2l6ZUluQnl0ZSA8IGJ5dGVMZW5ndGgpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBidWZmZXJWaWV3UmVzdWx0ID0gYnVmZmVyLnRha2VCdWZmZXJWaWV3KHsgYnl0ZUxlbmd0aFRvTmVlZDogYnl0ZUxlbmd0aCwgYnl0ZVN0cmlkZTogMCB9KTtcbiAgICAgIGlmIChidWZmZXJWaWV3UmVzdWx0LmlzRXJyKCkpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBidWZmZXJWaWV3ID0gYnVmZmVyVmlld1Jlc3VsdC5nZXQoKTtcbiAgICAgIC8vIFRoZSBiYXNlIG9mZnNldCBpbiB0aGUgd2hvbGUgaW5zdGFuY2UgZGF0YSAoYWxsIGxheWVycyksIHNvIGB2ZWM0QmFzZWAgaXMgZGlyZWN0bHkgdXNhYmxlIGFzIGEgc2hhZGVyIGluZGV4LlxuICAgICAgY29uc3QgYnl0ZU9mZnNldCA9XG4gICAgICAgIG1lbW9yeU1hbmFnZXIuZ2V0Qnl0ZU9mZnNldE9mRXhpc3RpbmdCdWZmZXJzKEJ1ZmZlclVzZS5HUFVJbnN0YW5jZURhdGEsIGJ1ZmZlci5pbmRleE9mVGhlQnVmZmVyVXNhZ2UpICtcbiAgICAgICAgYnVmZmVyVmlldy5ieXRlT2Zmc2V0SW5CdWZmZXI7XG4gICAgICBjb25zdCBhcnJheSA9IG5ldyBGbG9hdDMyQXJyYXkoXG4gICAgICAgIGJ1ZmZlci5nZXRBcnJheUJ1ZmZlcigpLFxuICAgICAgICBidWZmZXJWaWV3LmJ5dGVPZmZzZXRJblJhd0FycmF5QnVmZmVyT2ZCdWZmZXIsXG4gICAgICAgIHZlYzRDb3VudCAqIDRcbiAgICAgICk7XG4gICAgICAvLyBaZXJvIHRoZSByZWdpb246IHN0YWxlIGRhdGEgZnJvbSBhIHByZXZpb3VzIGFsbG9jYXRpb24gY291bGQgYmUgcmVhZCBiZWZvcmUgdGhlIGZpcnN0IGJ1aWxkIHdyaXRlcyBpdFxuICAgICAgLy8gKHRoZSBHUFUgYnVpbGQgYWZ0ZXIgYSBzdG9yYWdlIGJ1ZmZlciByZWNyZWF0aW9uIGluIHBhcnRpY3VsYXIpLlxuICAgICAgYXJyYXkuZmlsbCgwKTtcbiAgICAgIHJldHVybiB7IGFycmF5LCB2ZWM0QmFzZTogYnl0ZU9mZnNldCAvIDE2IH07XG4gICAgfVxuICAgIExvZ2dlci5kZWZhdWx0Lndhcm4oJ0xpZ2h0Q2x1c3RlclN5c3RlbTogRmFpbGVkIHRvIGFsbG9jYXRlIHRoZSBsaWdodCBjbHVzdGVyIGRhdGEuIEFsbCBsaWdodHMgYXJlIGV2YWx1YXRlZC4nKTtcbiAgICB0aGlzLl9faXNBbGxvY2F0aW9uRmFpbGVkID0gdHJ1ZTtcbiAgICByZXR1cm4gdW5kZWZpbmVkO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUEsU0FBUyx1QkFBdUI7QUFDaEMsU0FBUyxzQkFBc0I7QUFDL0IsU0FBUyxpQkFBaUI7QUFDMUIsU0FBUyx1QkFBdUI7QUFDaEMsU0FBUyxjQUFjO0FBR3ZCO0FBQUEsRUFDRTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFFQTtBQUFBLE9BQ0s7QUFDUDtBQUFBLEVBQ0U7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBRUE7QUFBQSxPQUNLO0FBbUNQLElBQU0sd0JBQXdCO0FBOEJ2QixJQUFNLHFCQUFOLE1BQXlCO0FBQUEsRUFnRTlCLFlBQVksUUFBZ0I7QUE5RDVCLFNBQVFBLEtBQWdCO0FBR3hCLFNBQVFDLEtBQXVCO0FBSS9CO0FBQUEsU0FBUUMsS0FBZSxJQUFJLGFBQWEsQ0FBQztBQUN6QyxTQUFRQyxLQUFhO0FBS3JCO0FBQUEsU0FBUUMsS0FBWSxJQUFJLGFBQWEsQ0FBQztBQUN0QyxTQUFRQyxLQUFnQixJQUFJLGFBQWEsQ0FBQztBQUMxQyxTQUFRQyxLQUFZLElBQUksYUFBYSxDQUFDO0FBQ3RDLFNBQVFDLEtBQWdCLElBQUksYUFBYSxDQUFDO0FBQzFDLFNBQVFDLEtBQWlCLElBQUksYUFBYSxDQUFDO0FBQzNDLFNBQVFDLEtBQWE7QUFDckIsU0FBUUMsS0FBZ0I7QUFDeEIsU0FBUUMsS0FBZTtBQUV2QjtBQUFBLFNBQVFDLEtBQXVCO0FBQy9CLFNBQVFDLEtBQWlCO0FBQ3pCLFNBQVFDLEtBQW9CO0FBQzVCLFNBQVFDLEtBQXVCO0FBRS9CLFNBQVFDLEtBQStDLENBQUM7QUFFeEQ7QUFBQSxTQUFRQyxLQUE2QixDQUFDO0FBRXRDO0FBQUEsU0FBUUMsS0FBeUIsQ0FBQztBQUVsQztBQUFBLFNBQVFDLEtBQWlCLElBQUksYUFBYSxDQUFDO0FBRTNDO0FBQUEsU0FBUUMsS0FBaUMsb0JBQUksSUFBSTtBQUNqRCxTQUFRQyxLQUF1QjtBQUMvQixTQUFRQyxLQUFxQjtBQUc3QjtBQUFBLFNBQVFDLEtBQXdCLENBQUM7QUFDakMsU0FBUUMsS0FBZSxJQUFJLGFBQWEsQ0FBQztBQUN6QyxTQUFRQyxLQUFrQixJQUFJLGFBQWEsQ0FBQztBQUM1QyxTQUFRQyxLQUFrQixJQUFJLGFBQWEsQ0FBQztBQUM1QyxTQUFRQyxLQUFnQixJQUFJLFlBQVksQ0FBQztBQUd6QztBQUFBLFNBQVFDLEtBQWlCLElBQUksYUFBYSxDQUFDO0FBQzNDLFNBQVFDLEtBQW1CO0FBQzNCLFNBQVFDLEtBQThDLENBQUM7QUFFdkQ7QUFBQSxTQUFRQyxLQUE4QixDQUFDO0FBS3ZDO0FBQUE7QUFBQTtBQUFBO0FBQUEsU0FBUUMsS0FBMkMsQ0FBQztBQUVwRDtBQUFBLFNBQVFDLEtBQXdDLENBQUM7QUFFakQ7QUFBQSxTQUFRQyxLQUFvQixJQUFJLGFBQWEsbUJBQW1CLHNCQUFzQixJQUFJLENBQUM7QUFHekYsU0FBS0MsSUFBVztBQUFBLEVBQ2xCO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFLQSxJQUFJLGNBQWM7QUFDaEIsV0FBTyxLQUFLbkM7QUFBQSxFQUNkO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFLQSxJQUFJLGFBQWE7QUFDZixXQUNFLEtBQUttQyxFQUFTLE9BQU8sOEJBQThCLFVBQ25ELEtBQUtBLEVBQVMsWUFBWSwyQkFBMkIsZ0JBQWdCO0FBQUEsRUFFekU7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPQSxxQkFBNkQ7QUFDM0QsUUFBSSxDQUFDLEtBQUssY0FBYyxLQUFLTCxHQUFnQixXQUFXLEtBQUssS0FBS00sTUFBWSxNQUFNO0FBQ2xGLGFBQU87QUFBQSxJQUNUO0FBQ0EsV0FBTztBQUFBLE1BQ0wsT0FBTyxLQUFLTjtBQUFBLE1BQ1osTUFBTSxLQUFLRjtBQUFBLE1BQ1gsWUFBWSxLQUFLQztBQUFBLE1BQ2pCLGVBQWUsS0FBSzFCO0FBQUEsTUFDcEIsUUFBUSxLQUFLaUM7QUFBQSxJQUNmO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUUEseUJBQXNEO0FBQ3BELFdBQU8sS0FBS0o7QUFBQSxFQUNkO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRQSx1QkFBMkM7QUFDekMsVUFBTSxTQUFTLEtBQUtDO0FBQ3BCLFNBQUtBLEtBQW9CLENBQUM7QUFDMUIsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBU0Esb0JBQW9CLFdBQWlDO0FBQ25ELFVBQU0sT0FBTyxLQUFLQztBQUNsQixVQUFNLGVBQWUsbUJBQW1CLHNCQUFzQjtBQUU5RCxVQUFNLE9BQU8sYUFBYSxJQUFJLEtBQUtqQixHQUFpQixRQUFRLFNBQVMsSUFBSTtBQUN6RSxVQUFNLFNBQVMsUUFBUSxJQUFJLEtBQUtELEdBQWMsSUFBSSxJQUFJO0FBQ3RELFFBQUksVUFBVSxRQUFRLENBQUMsS0FBS0ksR0FBa0IsSUFBSSxTQUFTLEdBQUc7QUFFNUQsV0FBSyxLQUFLLENBQUM7QUFDWCxXQUFLLFlBQVksSUFBSTtBQUNyQixhQUFPO0FBQUEsSUFDVDtBQUdBLFNBQUssSUFBSSxPQUFPLE1BQU0sU0FBUyxHQUFHLFlBQVksQ0FBQztBQUMvQyxTQUFLLFlBQVksSUFBSSxPQUFPO0FBQzVCLFdBQU87QUFBQSxFQUNUO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVNBLE9BQU8sYUFBb0M7QUFDekMsUUFBSSxDQUFDLEtBQUtpQixHQUFhLEdBQUc7QUFDeEI7QUFBQSxJQUNGO0FBR0EsUUFBSSxZQUFZLEtBQUtDLEdBQWdCO0FBQ3JDLFVBQU0sa0JBQWtCO0FBRXhCLFVBQU0sbUJBQW1CLEtBQUtDLEdBQW1CO0FBRWpELFVBQU0sU0FBUyxLQUFLSixFQUFTO0FBQzdCLFVBQU0sYUFBYSxLQUFLO0FBQ3hCLFVBQU0sZ0JBQWdCLEtBQUssSUFBSSxHQUFHLEtBQUssTUFBTSxPQUFPLDZCQUE2QixDQUFDO0FBR2xGLFVBQU0sc0JBQXNCLEtBQUssSUFBSSxHQUFHLEtBQUssTUFBTSxPQUFPLG1DQUFtQyxDQUFDO0FBQzlGLFVBQU0sYUFDSixPQUFPLDZCQUNQLEtBQUt2QixNQUF3Qix1QkFDN0IsZ0JBQWdCLEtBQ2hCLENBQUMsS0FBS1MsS0FDRixLQUFLbUIsR0FBaUIsV0FBVyxJQUNqQyxDQUFDO0FBSVAsUUFBSSxpQkFBaUI7QUFDbkIsV0FBS0MsR0FBa0I7QUFDdkIsa0JBQVk7QUFBQSxJQUNkO0FBR0EsU0FBS1gsR0FBZ0IsU0FBUztBQUc5QixnQkFBWSxLQUFLWSxHQUFjLFlBQVksZUFBZSxpQkFBaUIsVUFBVSxLQUFLO0FBRTFGLFFBQUksYUFBYSxrQkFBa0I7QUFDakMsV0FBSzFDO0FBQUEsSUFDUDtBQUFBLEVBQ0Y7QUFBQSxFQUVRcUMsS0FBZTtBQUNyQixRQUFJLEtBQUtNLE1BQWdCLE1BQU07QUFDN0IsYUFBTztBQUFBLElBQ1Q7QUFDQSxVQUFNLFNBQVMsS0FBS1I7QUFDcEIsVUFBTSxRQUFRLE9BQU8scUJBQXFCLFNBQVMsc0JBQXNCLENBQUM7QUFDMUUsUUFBSSxTQUFTLE1BQU07QUFDakIsYUFBTztBQUFBLElBQ1Q7QUFDQSxVQUFNLGVBQWUsT0FBTyxxQkFBcUIsU0FBUyx5QkFBeUIsQ0FBQztBQUNwRixRQUFJLGdCQUFnQixNQUFNO0FBQ3hCLGFBQU87QUFBQSxJQUNUO0FBQ0EsU0FBS1EsS0FBZSxNQUFNO0FBQzFCLFNBQUtDLEtBQWdCLGFBQWE7QUFDbEMsU0FBSzNDLEtBQXVCLE9BQU8scUJBQXFCLDRCQUE0QixvQkFBb0I7QUFDeEcsVUFBTSxTQUFTLE9BQU87QUFHdEIsU0FBS0UsS0FBYSxLQUFLO0FBQUEsTUFDckIscUJBQXFCLE9BQU8sa0JBQWtCO0FBQUEsT0FDN0MsS0FBS3dDLEdBQWEsU0FBUyxJQUFJLG1CQUFtQix5QkFBeUI7QUFBQSxJQUM5RTtBQUlBLFNBQUt2QyxLQUFZLElBQUksYUFBYSxLQUFLRCxFQUFVO0FBQ2pELFNBQUtFLEtBQWdCLElBQUksYUFBYSxLQUFLRixFQUFVO0FBQ3JELFNBQUtHLEtBQVksSUFBSSxhQUFhLEtBQUtILEtBQWEsQ0FBQztBQUNyRCxTQUFLSSxLQUFnQixJQUFJLGFBQWEsS0FBS0osS0FBYSxDQUFDO0FBQ3pELFNBQUtLLEtBQWlCLElBQUksYUFBYSxLQUFLTCxFQUFVO0FBQ3RELFNBQUtpQyxLQUFXO0FBQUEsTUFDZCxPQUFPO0FBQUEsTUFDUCxPQUFPO0FBQUEsSUFDVDtBQUNBLFNBQUtaLEtBQWUsSUFBSSxhQUFhLEtBQUtyQixFQUFVO0FBQ3BELFNBQUtzQixLQUFrQixJQUFJLGFBQWEsS0FBS3RCLEtBQWEsQ0FBQztBQUMzRCxTQUFLdUIsS0FBa0IsSUFBSSxhQUFhLEtBQUt2QixFQUFVO0FBQ3ZELFNBQUt3QixLQUFnQixJQUFJLFlBQVksS0FBS1MsR0FBUyxRQUFRLENBQUM7QUFDNUQsVUFBTSxnQkFBZ0IsS0FBSyxJQUFJLEdBQUcsS0FBSyxNQUFNLE9BQU8sNkJBQTZCLENBQUM7QUFDbEYsU0FBS1AsS0FBbUIsS0FBSzFCLEtBQWEsSUFBSSxLQUFLaUMsR0FBUyxRQUFRO0FBQ3BFLFNBQUtSLEtBQWlCLElBQUksYUFBYSxnQkFBZ0IsS0FBS0MsRUFBZ0I7QUFDNUUsU0FBS1osS0FBbUIsSUFBSSxNQUFNLGFBQWEsRUFBRSxLQUFLLEVBQUU7QUFDeEQsU0FBS0MsS0FBYyxJQUFJLE1BQU0sYUFBYSxFQUFFLEtBQUssS0FBSztBQUN0RCxTQUFLYSxLQUFvQixJQUFJLE1BQU0sYUFBYSxFQUFFLEtBQUssQ0FBQztBQUN4RCxTQUFLWixLQUFpQixJQUFJLGFBQWEsZ0JBQWdCLEVBQUU7QUFDekQsU0FBS0gsS0FBZ0IsSUFBSSxNQUFNLGFBQWEsRUFBRSxLQUFLLE1BQVM7QUFDNUQsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTVFzQixLQUFrQjtBQUd4QixVQUFNLGtCQUFrQixLQUFLSCxFQUFTLG9CQUFvQixlQUFlLGNBQWM7QUFHdkYsVUFBTSxXQUFXLEtBQUtoQztBQUd0QixVQUFNLFVBQVUsS0FBS0M7QUFDckIsVUFBTSxVQUFVLEtBQUtFO0FBQ3JCLFVBQU0sZUFBZSxLQUFLRTtBQUcxQixVQUFNLGdCQUFnQixLQUFLLElBQUksS0FBSzJCLEVBQVMsT0FBTyxpQkFBaUIsR0FBRyxxQkFBcUI7QUFDN0YsUUFBSSxjQUFjO0FBQ2xCLFFBQUksYUFBYTtBQUNqQixRQUFJLHFCQUFxQjtBQUN6QixRQUFJLHFCQUFxQjtBQUN6QixVQUFNLGFBQWEsS0FBS2pDO0FBQ3hCLGVBQVcsQ0FBQyxJQUFJO0FBQ2hCLGVBQVcsQ0FBQyxJQUFJO0FBQ2hCLGVBQVcsQ0FBQyxJQUFJO0FBRWhCLFFBQUksbUJBQW1CLE1BQU07QUFDM0IsZUFBUyxNQUFNLEdBQUcsTUFBTSxnQkFBZ0IsUUFBUSxPQUFPO0FBQ3JELGNBQU0sUUFBUSxnQkFBZ0IsR0FBRztBQUNqQyxZQUFJLFNBQVMsUUFBUSxDQUFDLE1BQU0sVUFBVTtBQUNwQztBQUFBLFFBQ0Y7QUFHQSxjQUFNLFdBQVcsTUFBTSxxQkFBcUI7QUFDNUMsY0FBTSxZQUFZLFNBQVMsQ0FBQztBQUM1QixZQUFJLFlBQVksTUFBTTtBQUNwQjtBQUFBLFFBQ0Y7QUFDQSxZQUFJLFlBQVksS0FBSztBQUduQixnQkFBTSxZQUFZLE1BQU0sc0JBQXNCO0FBQzlDLHFCQUFXLENBQUMsS0FBSyxVQUFVLENBQUM7QUFDNUIscUJBQVcsQ0FBQyxLQUFLLFVBQVUsQ0FBQztBQUM1QixxQkFBVyxDQUFDLEtBQUssVUFBVSxDQUFDO0FBQzVCO0FBQUEsUUFDRjtBQUdBLFlBQUksY0FBYyxjQUFjLFlBQVksTUFBTSxnQkFBZ0IsbUJBQW1CLFlBQVk7QUFDL0YsK0JBQXFCO0FBQ3JCO0FBQUEsUUFDRjtBQUNBLGNBQU0sYUFBYSxNQUFNO0FBQ3pCLGNBQU0sUUFBUTtBQUFBLFVBQ1osTUFBTTtBQUFBLFVBQ04sY0FBYyxLQUFLLGNBQWMsZ0JBQWdCLGFBQWE7QUFBQSxRQUNoRTtBQUNBLGNBQU0sU0FBUztBQUFBLFVBQ2I7QUFBQSxVQUNBLE1BQU0scUJBQXFCO0FBQUEsVUFDM0IsTUFBTSxzQkFBc0I7QUFBQSxVQUM1QixTQUFTLENBQUM7QUFBQSxVQUNWLFNBQVMsQ0FBQztBQUFBLFVBQ1Y7QUFBQSxVQUNBLGFBQWE7QUFBQSxRQUNmO0FBR0EsWUFBSSxTQUFTLEdBQUc7QUFDZCxrQkFBUSxhQUFhLElBQUk7QUFBQSxRQUMzQixPQUFPO0FBQ0wsdUJBQWEsWUFBWSxJQUFJO0FBRTdCLGdCQUFNLFlBQVksTUFBTSxzQkFBc0I7QUFDOUMsY0FBSSxVQUFVLENBQUMsSUFBSSxLQUFLLFVBQVUsQ0FBQyxJQUFJLEtBQUssVUFBVSxDQUFDLElBQUksR0FBRztBQUM1RDtBQUFBLFVBQ0Y7QUFBQSxRQUNGO0FBQUEsTUFDRjtBQUFBLElBQ0Y7QUFDQSxRQUFJLHNCQUFzQixDQUFDLEtBQUtvQixJQUFvQjtBQUNsRCxhQUFPLFFBQVE7QUFBQSxRQUNiLHVGQUF1RixRQUFRO0FBQUEsTUFDakc7QUFDQSxXQUFLQSxLQUFxQjtBQUFBLElBQzVCO0FBR0EsWUFBUSxJQUFJLGFBQWEsU0FBUyxHQUFHLFVBQVUsR0FBRyxXQUFXO0FBQzdELFVBQU0sV0FBVyxjQUFjO0FBQy9CLFNBQUtiLEtBQWE7QUFDbEIsU0FBS0MsS0FBZ0I7QUFDckIsU0FBS0MsS0FBZTtBQUNwQixTQUFLQyxLQUF1QjtBQUs1QixRQUFJLFlBQVksYUFBYSxLQUFLQyxNQUFrQixnQkFBZ0IsS0FBS0M7QUFDekUsUUFBSSxDQUFDLFdBQVc7QUFDZCxlQUFTLElBQUksR0FBRyxJQUFJLFVBQVUsS0FBSztBQUNqQyxZQUFJLFFBQVEsQ0FBQyxNQUFNLEtBQUtULEdBQWMsQ0FBQyxHQUFHO0FBQ3hDLHNCQUFZO0FBQ1o7QUFBQSxRQUNGO0FBQUEsTUFDRjtBQUFBLElBQ0Y7QUFDQSxRQUFJLENBQUMsV0FBVztBQUNkLGVBQVMsSUFBSSxHQUFHLElBQUksYUFBYSxHQUFHLEtBQUs7QUFDdkMsWUFBSSxRQUFRLENBQUMsTUFBTSxLQUFLRSxHQUFjLENBQUMsR0FBRztBQUN4QyxzQkFBWTtBQUNaO0FBQUEsUUFDRjtBQUFBLE1BQ0Y7QUFBQSxJQUNGO0FBQ0EsUUFBSSxXQUFXO0FBQ2IsV0FBS0YsR0FBYyxJQUFJLFFBQVEsU0FBUyxHQUFHLFFBQVEsQ0FBQztBQUNwRCxXQUFLRSxHQUFjLElBQUksUUFBUSxTQUFTLEdBQUcsYUFBYSxDQUFDLENBQUM7QUFDMUQsV0FBS00sS0FBaUI7QUFDdEIsV0FBS0MsS0FBb0I7QUFBQSxJQUMzQjtBQUNBLFdBQU87QUFBQSxFQUNUO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT1F5QixLQUFxQjtBQUMzQixVQUFNLE9BQU8sS0FBS0s7QUFDbEIsVUFBTSxNQUFNLEtBQUsxQztBQUVqQixVQUFNLElBQUksS0FBSyxPQUFPLElBQUksQ0FBQyxDQUFDO0FBQzVCLFVBQU0sSUFBSSxLQUFLLE9BQU8sSUFBSSxDQUFDLENBQUM7QUFDNUIsVUFBTSxJQUFJLEtBQUssT0FBTyxJQUFJLENBQUMsQ0FBQztBQUM1QixRQUFJLEtBQUssQ0FBQyxNQUFNLEtBQUssS0FBSyxDQUFDLE1BQU0sS0FBSyxLQUFLLENBQUMsTUFBTSxHQUFHO0FBQ25ELGFBQU87QUFBQSxJQUNUO0FBQ0EsU0FBSyxDQUFDLElBQUk7QUFDVixTQUFLLENBQUMsSUFBSTtBQUNWLFNBQUssQ0FBQyxJQUFJO0FBQ1YsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBU1F1QyxLQUFvQjtBQUMxQixVQUFNLE9BQU8sS0FBS0U7QUFDbEIsU0FBSyxDQUFDLElBQUksS0FBS2xDO0FBQ2YsU0FBSyxDQUFDLElBQUksS0FBS0M7QUFDZixTQUFLLENBQUMsSUFBSSxLQUFLQztBQUVmLFNBQUssQ0FBQyxJQUFJO0FBQ1YsVUFBTSxTQUFTLG1CQUFtQix3QkFBd0I7QUFHMUQsU0FBSyxJQUFJLEtBQUtQLEdBQVUsU0FBUyxHQUFHLEtBQUtLLEVBQVUsR0FBRyxNQUFNO0FBQUEsRUFDOUQ7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTVErQixHQUFpQixhQUFvQztBQUMzRCxVQUFNLFNBQVMsS0FBS0w7QUFDcEIsVUFBTSxjQUFjLE9BQU87QUFDM0IsVUFBTSxhQUF1QixDQUFDO0FBQzlCLFVBQU0sTUFBTSxDQUFDLFFBQWdCO0FBQzNCLFVBQUksT0FBTyxLQUFLLENBQUMsV0FBVyxTQUFTLEdBQUcsR0FBRztBQUN6QyxtQkFBVyxLQUFLLEdBQUc7QUFBQSxNQUNyQjtBQUFBLElBQ0Y7QUFDQSxlQUFXLGNBQWMsYUFBYTtBQUNwQyxpQkFBVyxjQUFjLFdBQVcsY0FBYztBQUdoRCxZQUFJLFdBQVcsMEJBQTBCLEtBQUssV0FBVyxZQUFZLE1BQU07QUFDekU7QUFBQSxRQUNGO0FBQ0EsYUFBSSwyQ0FBYSxnQkFBZSxXQUFXLGVBQWU7QUFNeEQsY0FBSSxDQUFDLFlBQVksWUFBWSxHQUFHO0FBQzlCLGdCQUFJLFlBQVkseUJBQXlCLENBQUMsQ0FBQztBQUMzQyxnQkFBSSxZQUFZLHlCQUF5QixDQUFDLENBQUM7QUFBQSxVQUM3QztBQUNBO0FBQUEsUUFDRjtBQUVBLFlBQUksa0JBQWtCLFdBQVc7QUFDakMsWUFBSSxtQkFBbUIsTUFBTTtBQUMzQiw0QkFBa0IsT0FBTyxvQkFBb0I7QUFBQSxZQUMzQztBQUFBLFlBQ0EsZ0JBQWdCLFdBQVcsTUFBTTtBQUFBLFVBQ25DO0FBQUEsUUFDRjtBQUVBLFlBQUksbUJBQW1CLFFBQVEsZ0JBQWdCLGVBQWU7QUFDNUQ7QUFBQSxRQUNGO0FBQ0EsWUFBSSxnQkFBZ0IsWUFBWTtBQUFBLE1BQ2xDO0FBQUEsSUFDRjtBQUNBLFdBQU87QUFBQSxFQUNUO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT1FPLEdBQWMsWUFBc0IsZUFBdUIsaUJBQTBCLFlBQXFCO0FBaGpCcEg7QUFpakJJLFVBQU0sU0FBUyxLQUFLUDtBQUNwQixVQUFNLFNBQVMsS0FBS0M7QUFDcEIsUUFBSSxZQUFZO0FBTWhCLFVBQU0sb0JBQThCLElBQUksTUFBTSxhQUFhLEVBQUUsS0FBSyxFQUFFO0FBQ3BFLGVBQVcsT0FBTyxZQUFZO0FBQzVCLFlBQU0sT0FBTyxLQUFLbkIsR0FBaUIsUUFBUSxHQUFHO0FBQzlDLFVBQUksUUFBUSxHQUFHO0FBQ2IsMEJBQWtCLElBQUksSUFBSTtBQUFBLE1BQzVCO0FBQUEsSUFDRjtBQUNBLGVBQVcsT0FBTyxZQUFZO0FBQzVCLFVBQUksa0JBQWtCLFNBQVMsR0FBRyxHQUFHO0FBQ25DO0FBQUEsTUFDRjtBQUNBLFlBQU0sT0FBTyxrQkFBa0IsUUFBUSxFQUFFO0FBQ3pDLFVBQUksT0FBTyxHQUFHO0FBQ1o7QUFBQSxNQUNGO0FBQ0Esd0JBQWtCLElBQUksSUFBSTtBQUFBLElBQzVCO0FBR0EsZUFBVyxPQUFPLE1BQU0sS0FBSyxLQUFLRyxFQUFpQixHQUFHO0FBQ3BELFVBQUksQ0FBQyxrQkFBa0IsU0FBUyxHQUFHLEdBQUc7QUFDcEMsY0FBTSxTQUFTLE9BQU8sb0JBQW9CLGFBQWEsaUJBQWlCLEdBQUc7QUFDM0UsWUFBSSxVQUFVLFFBQVEsT0FBTyw0QkFBNEIsR0FBRyxDQUFDLE1BQU0sSUFBSTtBQUNyRSxpQkFBTyw0QkFBNEIsR0FBRyxDQUFDLElBQUk7QUFDM0Msc0JBQVk7QUFBQSxRQUNkO0FBQ0EsYUFBS0EsR0FBa0IsT0FBTyxHQUFHO0FBQUEsTUFDbkM7QUFBQSxJQUNGO0FBRUEsYUFBUyxPQUFPLEdBQUcsT0FBTyxlQUFlLFFBQVE7QUFDL0MsWUFBTSxNQUFNLGtCQUFrQixJQUFJO0FBQ2xDLFVBQUksUUFBUSxLQUFLSCxHQUFpQixJQUFJLEdBQUc7QUFDdkMsYUFBS0EsR0FBaUIsSUFBSSxJQUFJO0FBQzlCLGFBQUtDLEdBQVksSUFBSSxJQUFJO0FBQUEsTUFDM0I7QUFDQSxVQUFJLE1BQU0sR0FBRztBQUNYO0FBQUEsTUFDRjtBQUNBLFlBQU0sU0FBUyxPQUFPLG9CQUFvQixhQUFhLGlCQUFpQixHQUFHO0FBQzNFLFVBQUksVUFBVSxNQUFNO0FBQ2xCLGFBQUtELEdBQWlCLElBQUksSUFBSTtBQUM5QjtBQUFBLE1BQ0Y7QUFDQSxVQUFJLFNBQVMsS0FBS0QsR0FBYyxJQUFJO0FBQ3BDLFVBQUksVUFBVSxNQUFNO0FBQ2xCLGlCQUFTLEtBQUs2QixHQUFXLE9BQU8sYUFBYTtBQUM3QyxZQUFJLFVBQVUsTUFBTTtBQUNsQixlQUFLNUIsR0FBaUIsSUFBSSxJQUFJO0FBQzlCO0FBQUEsUUFDRjtBQUNBLGFBQUtELEdBQWMsSUFBSSxJQUFJO0FBRTNCLGNBQU0sU0FBUyxPQUFPLFdBQVcsbUJBQW1CLHVCQUF1QjtBQUMzRSxhQUFLZ0IsR0FBcUIsS0FBSyxDQUFDLFFBQVEsT0FBTyxXQUFXLE9BQU8saUJBQWlCLEVBQUUsQ0FBQztBQUNyRixhQUFLQSxHQUFxQixLQUFLLENBQUMsR0FBRyxNQUFNLEVBQUUsQ0FBQyxJQUFJLEVBQUUsQ0FBQyxDQUFDO0FBQUEsTUFDdEQ7QUFFQSxZQUFNLGFBQWEsT0FBTyxXQUFXO0FBQ3JDLFlBQU0sbUJBQW1CLE9BQU8sd0JBQXdCO0FBQ3hELFlBQU0sV0FBVyxLQUFLYjtBQUN0QixZQUFNLGVBQWUsT0FBTztBQUc1QixVQUFJLGtCQUFrQjtBQUN0QixlQUFTLElBQUksR0FBRyxJQUFJLElBQUksS0FBSztBQUMzQixZQUFJLFNBQVMsZUFBZSxDQUFDLE1BQU0sV0FBVyxDQUFDLEtBQUssU0FBUyxlQUFlLEtBQUssQ0FBQyxNQUFNLGlCQUFpQixDQUFDLEdBQUc7QUFDM0csNEJBQWtCO0FBQ2xCO0FBQUEsUUFDRjtBQUFBLE1BQ0Y7QUFDQSxVQUFJLG1CQUFtQixtQkFBbUIsQ0FBQyxLQUFLRCxHQUFZLElBQUksR0FBRztBQUNqRSxpQkFBUyxJQUFJLFlBQVksWUFBWTtBQUNyQyxpQkFBUyxJQUFJLGtCQUFrQixlQUFlLEVBQUU7QUFFaEQ7QUFBQSxVQUNFLE9BQU87QUFBQSxVQUNQO0FBQUEsVUFDQTtBQUFBLFVBQ0E7QUFBQSxVQUNBLEtBQUtaO0FBQUEsVUFDTCxLQUFLSztBQUFBLFVBQ0w7QUFBQSxVQUNBLE9BQU87QUFBQSxVQUNQLE9BQU87QUFBQSxRQUNUO0FBRUEsYUFBS21DLEdBQW1CLE9BQU8sT0FBTyxNQUFNLFlBQVksTUFBTTtBQUM5RCxhQUFLZixHQUFrQixJQUFJLElBQUksS0FBS3BCO0FBQ3BDLFlBQUksQ0FBQyxZQUFZO0FBSWYsMEJBQUtvQyxVQUFMLHVCQUFtQiwrQkFBK0IsTUFBTTtBQUN4RDtBQUFBLFlBQ0UsT0FBTztBQUFBLFlBQ1A7QUFBQSxZQUNBO0FBQUEsWUFDQSxLQUFLdEI7QUFBQSxZQUNMLEtBQUtDO0FBQUEsWUFDTCxLQUFLZjtBQUFBLFlBQ0wsS0FBS29DO0FBQUEsVUFDUDtBQUVBLGdCQUFNLFNBQVMsT0FBTyxXQUFXLG1CQUFtQix1QkFBdUI7QUFDM0UsZ0JBQU0sZ0JBQWdCLE9BQU8saUJBQWlCLEtBQUtBLEdBQVU7QUFDN0QsZUFBS2QsR0FBa0IsS0FBSyxDQUFDLE9BQU8sUUFBUSxnQkFBZ0IsRUFBRSxDQUFDO0FBQUEsUUFDakU7QUFDQSxhQUFLZixHQUFZLElBQUksSUFBSTtBQUN6QixvQkFBWTtBQUFBLE1BQ2Q7QUFJQSxZQUFNLFdBQVcsT0FBTyw0QkFBNEI7QUFDcEQsVUFBSSxTQUFTLENBQUMsTUFBTSxPQUFPLFVBQVU7QUFDbkMsaUJBQVMsQ0FBQyxJQUFJLE9BQU87QUFDckIsb0JBQVk7QUFBQSxNQUNkO0FBQ0EsV0FBS0UsR0FBa0IsSUFBSSxHQUFHO0FBQUEsSUFDaEM7QUFJQSxTQUFLVSxHQUFnQixTQUFTO0FBQzlCLFFBQUksWUFBWTtBQUNkLGVBQVMsT0FBTyxHQUFHLE9BQU8sZUFBZSxRQUFRO0FBQy9DLGNBQU0sU0FBUyxLQUFLZCxHQUFjLElBQUk7QUFDdEMsWUFBSSxLQUFLRSxHQUFZLElBQUksS0FBSyxVQUFVLFFBQVEsS0FBS0QsR0FBaUIsSUFBSSxLQUFLLEdBQUc7QUFDaEYsZUFBS2EsR0FBZ0IsS0FBSztBQUFBLFlBQ3hCLGNBQWMsT0FBTztBQUFBLFlBQ3JCLFlBQVksS0FBS0MsR0FBa0IsSUFBSTtBQUFBLFlBQ3ZDLFlBQVksT0FBTyxLQUFLRjtBQUFBLFVBQzFCLENBQUM7QUFBQSxRQUNIO0FBQUEsTUFDRjtBQUFBLElBQ0Y7QUFDQSxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBV1FpQixHQUFtQixRQUFzQixNQUFjLFlBQXFCLFFBQWdDO0FBQ2xILFVBQU0sYUFBYSxLQUFLbkM7QUFDeEIsVUFBTSxXQUFXLE9BQU87QUFDeEIsVUFBTSxRQUFRLE9BQU87QUFDckIsVUFBTSxVQUFVLEtBQUtMO0FBQ3JCLFVBQU0sZUFBZSxLQUFLRTtBQUMxQixVQUFNLGdCQUFnQixLQUFLaUI7QUFDM0IsVUFBTSxnQkFBZ0IsS0FBS0M7QUFDM0IsVUFBTSxTQUFTLEtBQUtDO0FBRXBCLFFBQUksY0FBYyxVQUFVO0FBRzFCLG9CQUFjLElBQUksUUFBUSxTQUFTLEdBQUcsYUFBYSxDQUFDLENBQUM7QUFDckQsb0JBQWMsSUFBSSxhQUFhLFNBQVMsR0FBRyxVQUFVLENBQUM7QUFDdEQsZUFBUyxJQUFJLEdBQUcsSUFBSSxPQUFPLEtBQUs7QUFDOUIsZUFBTyxJQUFJLENBQUMsSUFBSTtBQUNoQixlQUFPLElBQUksSUFBSSxDQUFDLElBQUk7QUFBQSxNQUN0QjtBQUFBLElBQ0YsT0FBTztBQUdMLFlBQU0sU0FBUyxLQUFLSDtBQUNwQixZQUFNLFFBQVEsS0FBS0Q7QUFDbkIsWUFBTSxTQUFTO0FBQ2YsWUFBTSxLQUFLLE9BQU8sRUFBRTtBQUNwQixZQUFNLEtBQUssT0FBTyxFQUFFO0FBQ3BCLFlBQU0sS0FBSyxPQUFPLEVBQUU7QUFDcEIsWUFBTSxLQUFLLE9BQU8sRUFBRTtBQUNwQixlQUFTLElBQUksR0FBRyxJQUFJLFlBQVksS0FBSztBQUNuQyxlQUFPLENBQUMsSUFBSSxLQUFLLFFBQVEsSUFBSSxDQUFDLElBQUksS0FBSyxRQUFRLElBQUksSUFBSSxDQUFDLElBQUksS0FBSyxRQUFRLElBQUksSUFBSSxDQUFDLElBQUk7QUFDdEYsY0FBTSxDQUFDLElBQUk7QUFBQSxNQUNiO0FBQ0EsWUFBTSxLQUFLLENBQUMsR0FBRyxNQUFNLE9BQU8sQ0FBQyxJQUFJLE9BQU8sQ0FBQyxDQUFDO0FBRzFDLGVBQVMsSUFBSSxHQUFHLElBQUksWUFBWSxLQUFLO0FBQ25DLGNBQU0sTUFBTSxNQUFNLENBQUM7QUFDbkIsc0JBQWMsSUFBSSxDQUFDLElBQUksUUFBUSxNQUFNLENBQUM7QUFDdEMsc0JBQWMsSUFBSSxJQUFJLENBQUMsSUFBSSxRQUFRLE1BQU0sSUFBSSxDQUFDO0FBQzlDLHNCQUFjLElBQUksSUFBSSxDQUFDLElBQUksUUFBUSxNQUFNLElBQUksQ0FBQztBQUM5QyxzQkFBYyxJQUFJLElBQUksQ0FBQyxJQUFJLFFBQVEsTUFBTSxJQUFJLENBQUM7QUFDOUMsc0JBQWMsQ0FBQyxJQUFJLGFBQWEsR0FBRztBQUFBLE1BQ3JDO0FBTUEsWUFBTSxhQUFhLE9BQU8sRUFBRTtBQUM1QixZQUFNLFlBQVksT0FBTyxFQUFFO0FBQzNCLGVBQVMsSUFBSSxHQUFHLElBQUksT0FBTyxLQUFLO0FBQzlCLGNBQU0sWUFBWSxNQUFNLElBQUksT0FBTyxvQkFBb0IsS0FBSyxLQUFLLElBQUksYUFBYSxVQUFVO0FBQzVGLGNBQU0sV0FBVyxNQUFNLFFBQVEsSUFBSSxPQUFPLG9CQUFvQixLQUFLLEtBQUssSUFBSSxJQUFJLGFBQWEsVUFBVTtBQUN2RyxZQUFJLFFBQVE7QUFDWixZQUFJLE1BQU07QUFDVixpQkFBUyxJQUFJLEdBQUcsSUFBSSxZQUFZLEtBQUs7QUFDbkMsZ0JBQU0sTUFBTSxNQUFNLENBQUM7QUFDbkIsZ0JBQU0sSUFBSSxPQUFPLEdBQUc7QUFDcEIsZ0JBQU0sSUFBSSxRQUFRLE1BQU0sSUFBSSxDQUFDO0FBQzdCLGNBQUksSUFBSSxLQUFLLGFBQWEsSUFBSSxLQUFLLFVBQVU7QUFDM0MsZ0JBQUksSUFBSSxNQUFPLFNBQVE7QUFDdkIsZ0JBQUksSUFBSSxJQUFJLElBQUssT0FBTSxJQUFJO0FBQUEsVUFDN0I7QUFBQSxRQUNGO0FBQ0EsWUFBSSxTQUFTLEtBQUs7QUFDaEIsa0JBQVE7QUFDUixnQkFBTTtBQUFBLFFBQ1I7QUFDQSxlQUFPLElBQUksQ0FBQyxJQUFJO0FBQ2hCLGVBQU8sSUFBSSxJQUFJLENBQUMsSUFBSTtBQUFBLE1BQ3RCO0FBQUEsSUFDRjtBQUVBLFFBQUksWUFBWTtBQUlkLFlBQU0sYUFBYSxPQUFPLEtBQUtNO0FBQy9CLFlBQU0sZ0JBQWdCLEtBQUsxQjtBQUMzQixZQUFNLE9BQU8sS0FBS3lCO0FBQ2xCLFdBQUssSUFBSSxjQUFjLFNBQVMsR0FBRyxhQUFhLENBQUMsR0FBRyxVQUFVO0FBQzlELFdBQUssSUFBSSxjQUFjLFNBQVMsR0FBRyxVQUFVLEdBQUcsYUFBYSxnQkFBZ0IsQ0FBQztBQUM5RSxZQUFNLFlBQVksYUFBYSxnQkFBZ0I7QUFDL0MsZUFBUyxJQUFJLEdBQUcsSUFBSSxRQUFRLEdBQUcsS0FBSztBQUNsQyxhQUFLLFlBQVksQ0FBQyxJQUFJLE9BQU8sQ0FBQztBQUFBLE1BQ2hDO0FBQUEsSUFDRjtBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBU1FpQixHQUFXLFdBQThDO0FBQy9ELFVBQU0sZ0JBQWdCLEtBQUtWLEVBQVM7QUFDcEMsVUFBTSxhQUFhLFlBQVk7QUFFL0IsVUFBTSxhQUFhLEtBQUtBLEVBQVMsT0FBTyxnREFBZ0Q7QUFDeEYsYUFBUyxRQUFRLEdBQUcsUUFBUSxZQUFZLFNBQVM7QUFDL0MsWUFBTSxTQUFTLGNBQWMsa0JBQWtCLFVBQVUsaUJBQWlCLEtBQUs7QUFDL0UsVUFBSSxPQUFPLGFBQWEsT0FBTyxrQkFBa0IsWUFBWTtBQUMzRDtBQUFBLE1BQ0Y7QUFDQSxZQUFNLG1CQUFtQixPQUFPLGVBQWUsRUFBRSxrQkFBa0IsWUFBWSxZQUFZLEVBQUUsQ0FBQztBQUM5RixVQUFJLGlCQUFpQixNQUFNLEdBQUc7QUFDNUI7QUFBQSxNQUNGO0FBQ0EsWUFBTSxhQUFhLGlCQUFpQixJQUFJO0FBRXhDLFlBQU0sYUFDSixjQUFjLCtCQUErQixVQUFVLGlCQUFpQixPQUFPLHFCQUFxQixJQUNwRyxXQUFXO0FBQ2IsWUFBTSxRQUFRLElBQUk7QUFBQSxRQUNoQixPQUFPLGVBQWU7QUFBQSxRQUN0QixXQUFXO0FBQUEsUUFDWCxZQUFZO0FBQUEsTUFDZDtBQUdBLFlBQU0sS0FBSyxDQUFDO0FBQ1osYUFBTyxFQUFFLE9BQU8sVUFBVSxhQUFhLEdBQUc7QUFBQSxJQUM1QztBQUNBLFdBQU8sUUFBUSxLQUFLLDBGQUEwRjtBQUM5RyxTQUFLZCxLQUF1QjtBQUM1QixXQUFPO0FBQUEsRUFDVDtBQUNGOyIsCiAgIm5hbWVzIjogWyJfX2RhdGFWZXJzaW9uIiwgIl9fZ2xvYmFsRGF0YVZlYzRCYXNlIiwgIl9fYW1iaWVudFN1bSIsICJfX2NhcGFjaXR5IiwgIl9fZW50cmllcyIsICJfX3ByZXZFbnRyaWVzIiwgIl9fc3BoZXJlcyIsICJfX3ByZXZTcGhlcmVzIiwgIl9fbG9jYWxFbnRyaWVzIiwgIl9fYWxsQ291bnQiLCAiX19nbG9iYWxDb3VudCIsICJfX2xvY2FsQ291bnQiLCAiX19lbWl0dGluZ0xvY2FsQ291bnQiLCAiX19wcmV2QWxsQ291bnQiLCAiX19wcmV2R2xvYmFsQ291bnQiLCAiX19wcmV2U3BoZXJlVmVjNEJhc2UiLCAiX192aWV3UmVnaW9ucyIsICJfX3Nsb3RDYW1lcmFTaWRzIiwgIl9fc2xvdFZhbGlkIiwgIl9fc2xvdE1hdHJpY2VzIiwgIl9fY2FtZXJhc1dpdGhWaWV3IiwgIl9faXNBbGxvY2F0aW9uRmFpbGVkIiwgIl9faXNDYXBhY2l0eVdhcm5lZCIsICJfX3NvcnRPcmRlciIsICJfX3NvcnREZXB0aHMiLCAiX19zb3J0ZWRTcGhlcmVzIiwgIl9fc29ydGVkRW50cmllcyIsICJfX3NsaWNlUmFuZ2VzIiwgIl9fZ3B1QnVpbGREYXRhIiwgIl9fZ3B1QnVpbGRTdHJpZGUiLCAiX19ncHVCdWlsZFZpZXdzIiwgIl9fc2xvdExvY2FsQ291bnRzIiwgIl9fZXhjbHVkZWRCeXRlUmFuZ2VzIiwgIl9fZGlydHlCeXRlUmFuZ2VzIiwgIl9fdmlld1VuaWZvcm1EYXRhIiwgIl9fZW5naW5lIiwgIl9fbGF5b3V0IiwgIl9faW5pdGlhbGl6ZSIsICJfX2NvbGxlY3RMaWdodHMiLCAiX193cml0ZUFtYmllbnREYXRhIiwgIl9fY29sbGVjdENhbWVyYXMiLCAiX193cml0ZUdsb2JhbERhdGEiLCAiX19hc3NpZ25WaWV3cyIsICJfX2dsb2JhbERhdGEiLCAiX19hbWJpZW50RGF0YSIsICJfX2FsbG9jYXRlIiwgIl9fcHJlcGFyZVZpZXdCdWlsZCIsICJfX3NjcmF0Y2giXQp9Cg==
