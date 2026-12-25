// src/foundation/renderer/pipelines/RaymarchingRenderer.ts
import { CameraComponent } from "../../components/Camera/CameraComponent.js";
import { RaymarchingComponent } from "../../components/Raymarching/RaymarchingComponent.js";
import { CompositionType } from "../../definitions/index.js";
import { ShaderSemantics } from "../../definitions/ShaderSemantics.js";
import {
  collectRrnJson,
  createNodeBasedRaymarchingComponentShadowMaterial,
  createNodeBasedRaymarchingShadowMaterial,
  RAYMARCHING_COMPONENT_WORLD_MATRIX_SEMANTIC
} from "../../helpers/materials/createNodeBasedRaymarchingMaterials.js";
import { getParamByName, setParamByName } from "../../materials/schema/defineMaterialType.js";
import { Scalar } from "../../math/Scalar.js";
import { Vector3 } from "../../math/Vector3.js";
import { Vector4 } from "../../math/Vector4.js";
import { Expression } from "../Expression.js";
import { RenderPass } from "../RenderPass.js";
var RAYMARCHING_UNBOUNDED_AABB_MIN = Object.freeze(Vector3.fromCopy3(-1e20, -1e20, -1e20));
var RAYMARCHING_UNBOUNDED_AABB_MAX = Object.freeze(Vector3.fromCopy3(1e20, 1e20, 1e20));
function copyParameter(source, sourceName, target, targetName, info) {
  const value = getParamByName(source, sourceName);
  if (value == null) {
    return;
  }
  if (CompositionType.isTexture(info.compositionType)) {
    const binding = value;
    if (binding.texture != null) {
      setParamByName(target, targetName, { texture: binding.texture, sampler: binding.sampler });
    }
  } else {
    setParamByName(target, targetName, value);
  }
}
var RaymarchingRenderer = class {
  constructor(engine, host) {
    /** Per-component raymarching materials and their buffer-less full-screen passes. */
    this.YA = /* @__PURE__ */ new Map();
    this.aB = /* @__PURE__ */ new Map();
    /** SID of the first per-component pass (it applies the per-frame shared material setup). */
    this.kB = -1;
    /** Cached world AABBs of the SDFs, used for ray interval clipping and scissors. */
    this.gB = /* @__PURE__ */ new Map();
    /** Point light paraboloid shadow materials, one front/back pair per shadow slot. */
    this.dB = /* @__PURE__ */ new Map();
    /** Whether the SDF shadow casters are split per component (mirrors the visible materials). */
    this.eB = false;
    /** Per-component regular (spot / directional) SDF shadow caster materials. */
    this.$A = /* @__PURE__ */ new Map();
    /** Per shadow slot, per component paraboloid front/back SDF shadow caster materials. */
    this.fB = /* @__PURE__ */ new Map();
    this.c = engine;
    this.ZA = host;
  }
  /**
   * Drops the passes and shadow caster materials that reference the pipeline's render targets
   * and shadow maps, when the pipeline destroys its resources. The visible materials are kept:
   * the component materials stay assigned, and the pipeline reassigns the legacy material.
   */
  resetResources() {
    this.Vy = void 0;
    this.cB = void 0;
    this._A = void 0;
    this.dB.clear();
    this.eB = false;
    this.$A.clear();
    this.fB.clear();
    this.aB.clear();
    this.gB.clear();
  }
  /**
   * Creates the legacy merged raymarching pass for the pipeline's current render targets.
   * The new pass has no material: the pipeline reassigns it with {@link setLegacyMaterial}
   * after a resize.
   */
  setupLegacyPass() {
    const expression = new Expression();
    expression.tryToSetUniqueName("Raymarching", true);
    const renderPass = new RenderPass(this.c);
    renderPass.toClearDepthBuffer = false;
    renderPass.isDepthTest = true;
    renderPass.environment = this.ZA.getEnvironment();
    this.ZA.configurePassTargets(renderPass);
    renderPass.setPreRenderFunction(() => this.mB(renderPass));
    expression.addRenderPasses([renderPass]);
    renderPass.tryToSetUniqueName("Raymarching", true);
    this.Vy = expression;
    this.bB = renderPass;
  }
  /**
   * Per-frame setup of the legacy merged raymarching pass.
   *
   * The merged material evaluates every component's graph in one distance function,
   * so the object id and world matrix uniforms are postfixed with the component SID,
   * and the march is clipped to the union of all component AABBs.
   *
   * @param renderPass - The legacy raymarching pass
   */
  mB(renderPass) {
    this.hB();
    const material = renderPass.material;
    if (material == null) {
      return;
    }
    const raymarchingComponents = this.c.componentRepository.getComponentsWithType(
      RaymarchingComponent
    );
    let unionMinX = Number.POSITIVE_INFINITY;
    let unionMinY = Number.POSITIVE_INFINITY;
    let unionMinZ = Number.POSITIVE_INFINITY;
    let unionMaxX = Number.NEGATIVE_INFINITY;
    let unionMaxY = Number.NEGATIVE_INFINITY;
    let unionMaxZ = Number.NEGATIVE_INFINITY;
    let unionable = raymarchingComponents.length > 0;
    for (const raymarchingComponent of raymarchingComponents) {
      const sceneGraph = raymarchingComponent.entity.tryToGetSceneGraph();
      if (sceneGraph != null) {
        setParamByName(material, `worldMatrix_${raymarchingComponent.componentSID}`, sceneGraph.matrixInner);
        setParamByName(
          material,
          `raymarchObjectId_${raymarchingComponent.componentSID}`,
          Scalar.fromCopyNumber(raymarchingComponent.componentSID)
        );
      }
      const aabb = this._getCachedAabb(raymarchingComponent);
      if (aabb == null) {
        unionable = false;
        continue;
      }
      unionMinX = Math.min(unionMinX, aabb.min.x);
      unionMinY = Math.min(unionMinY, aabb.min.y);
      unionMinZ = Math.min(unionMinZ, aabb.min.z);
      unionMaxX = Math.max(unionMaxX, aabb.max.x);
      unionMaxY = Math.max(unionMaxY, aabb.max.y);
      unionMaxZ = Math.max(unionMaxZ, aabb.max.z);
    }
    if (unionable) {
      setParamByName(material, "raymarchAabbMin", Vector3.fromCopy3(unionMinX, unionMinY, unionMinZ));
      setParamByName(material, "raymarchAabbMax", Vector3.fromCopy3(unionMaxX, unionMaxY, unionMaxZ));
    } else {
      setParamByName(material, "raymarchAabbMin", RAYMARCHING_UNBOUNDED_AABB_MIN);
      setParamByName(material, "raymarchAabbMax", RAYMARCHING_UNBOUNDED_AABB_MAX);
    }
  }
  /** Implements {@link ForwardRenderPipeline.setRaymarchingMaterial}. */
  setLegacyMaterial(material) {
    var _a, _b;
    (_a = this.bB) == null ? void 0 : _a.setBufferLessFullScreenRendering(material);
    this.hB();
    (_b = this.ZA.getShadowSystem()) == null ? void 0 : _b.applyShadowParametersToMaterials([material]);
    this.refreshShadowMaterials();
    this.ZA.requestExpressionRebuild();
  }
  /** Implements {@link ForwardRenderPipeline.getRaymarchingMaterial}. */
  getLegacyMaterial() {
    var _a;
    return (_a = this.bB) == null ? void 0 : _a.material;
  }
  /** Implements {@link ForwardRenderPipeline.setRaymarchingComponentMaterial}. */
  setComponentMaterial(component, material) {
    var _a;
    this.YA.set(component.componentSID, material);
    this.hB();
    (_a = this.ZA.getShadowSystem()) == null ? void 0 : _a.applyShadowParametersToMaterials([material]);
    this.refreshShadowMaterials();
    this.ZA.requestExpressionRebuild();
  }
  /** Implements {@link ForwardRenderPipeline.getRaymarchingComponentMaterial}. */
  getComponentMaterial(component) {
    return this.YA.get(component.componentSID);
  }
  /** Implements {@link ForwardRenderPipeline.removeRaymarchingComponentMaterial}. */
  removeComponentMaterial(component) {
    if (this.YA.delete(component.componentSID)) {
      this.refreshShadowMaterials();
      this.ZA.requestExpressionRebuild();
    }
  }
  /** All raymarching materials the pipeline manages (legacy or per component). */
  getAllMaterials() {
    const materials = [];
    for (const material of this.YA.values()) {
      materials.push(material);
    }
    const legacyMaterial = this.getLegacyMaterial();
    if (legacyMaterial != null) {
      materials.push(legacyMaterial);
    }
    return materials;
  }
  /**
   * Whether a raymarching material shades with transmission, which means it
   * samples the scene color behind the SDF.
   *
   * Only then does the raymarching expression have to run after the opaque
   * expressions. Without transmission it keeps its legacy position before them,
   * so blended meshes that are drawn in the opaque expression (the pipeline may be
   * configured with isTransmission: false) keep blending over the SDF.
   */
  isTransmissionEnabled() {
    return this.getAllMaterials().some((material) => material.isShaderDefine("RN_USE_TRANSMISSION"));
  }
  /**
   * Builds the raymarching expression from the current materials.
   *
   * With per-component materials, the expression contains one buffer-less pass per
   * component (component SID order), composited by the depth test. Otherwise the
   * legacy merged pass is used. The expression is empty while no raymarching material
   * is assigned.
   */
  buildExpression() {
    const expression = new Expression();
    expression.tryToSetUniqueName("Raymarching", true);
    const componentPasses = this.nB();
    if (componentPasses.length > 0) {
      expression.addRenderPasses(componentPasses);
    } else if (this.bB != null && this.bB.material != null) {
      expression.addRenderPasses([this.bB]);
    }
    this.Vy = expression;
    return expression;
  }
  /**
   * Creates or updates the buffer-less render pass of each component that owns a
   * raymarching material, in component SID order. Components without a material are
   * skipped, and stale passes are dropped.
   */
  nB() {
    const passes = [];
    const existingComponentSids = /* @__PURE__ */ new Set();
    this.kB = -1;
    if (this.YA.size > 0) {
      for (const component of this.iB()) {
        const componentSID = component.componentSID;
        const material = this.YA.get(componentSID);
        if (material == null) {
          continue;
        }
        existingComponentSids.add(componentSID);
        let renderPass = this.aB.get(componentSID);
        if (renderPass == null) {
          renderPass = new RenderPass(this.c);
          renderPass.toClearDepthBuffer = false;
          renderPass.isDepthTest = true;
          renderPass.environment = this.ZA.getEnvironment();
          renderPass.setPreRenderFunction(() => this.oB(componentSID));
          renderPass.tryToSetUniqueName(`Raymarching_${componentSID}`, true);
          this.aB.set(componentSID, renderPass);
        }
        renderPass.setBufferLessFullScreenRendering(material);
        this.ZA.configurePassTargets(renderPass);
        if (passes.length === 0) {
          this.kB = componentSID;
        }
        passes.push(renderPass);
      }
    }
    for (const componentSID of [...this.aB.keys()]) {
      if (!existingComponentSids.has(componentSID)) {
        this.aB.delete(componentSID);
      }
    }
    for (const componentSID of [...this.YA.keys()]) {
      if (!existingComponentSids.has(componentSID) && this.c.componentRepository.getComponent(RaymarchingComponent, componentSID) == null) {
        this.YA.delete(componentSID);
      }
    }
    return passes;
  }
  /**
   * Per-frame setup of one component's raymarching pass: its world matrix, the world
   * AABB used for ray interval clipping, and the scissor rectangle on the screen.
   *
   * The world matrix and the AABB are sampled together so the clip interval matches
   * the transform the shader uses, including on backends that upload material values
   * one frame later.
   *
   * @param componentSID - The SID of the component rendered by the pass
   */
  oB(componentSID) {
    var _a, _b, _c;
    if (componentSID === this.kB) {
      this.hB();
    }
    const material = this.YA.get(componentSID);
    const component = this.c.componentRepository.getComponent(RaymarchingComponent, componentSID);
    const sceneGraph = component == null ? void 0 : component.entity.tryToGetSceneGraph();
    if (material == null || component == null || sceneGraph == null) {
      return;
    }
    setParamByName(material, RAYMARCHING_COMPONENT_WORLD_MATRIX_SEMANTIC, sceneGraph.matrixInner);
    const aabb = this._getCachedAabb(component);
    setParamByName(material, "raymarchAabbMin", (_a = aabb == null ? void 0 : aabb.min) != null ? _a : RAYMARCHING_UNBOUNDED_AABB_MIN);
    setParamByName(material, "raymarchAabbMax", (_b = aabb == null ? void 0 : aabb.max) != null ? _b : RAYMARCHING_UNBOUNDED_AABB_MAX);
    (_c = this.aB.get(componentSID)) == null ? void 0 : _c.setScissorRect(this._calcScissorRect(aabb));
  }
  /**
   * Returns the conservative world AABB of a component's SDF, caching it until the
   * component's AABB version or world matrix changes.
   *
   * @param component - The SDF component
   *
   * @internal
   */
  _getCachedAabb(component) {
    const sceneGraph = component.entity.tryToGetSceneGraph();
    if (sceneGraph == null) {
      return null;
    }
    const matrix = sceneGraph.matrixInner;
    const elements = [
      matrix.m00,
      matrix.m01,
      matrix.m02,
      matrix.m03,
      matrix.m10,
      matrix.m11,
      matrix.m12,
      matrix.m13,
      matrix.m20,
      matrix.m21,
      matrix.m22,
      matrix.m23,
      matrix.m30,
      matrix.m31,
      matrix.m32,
      matrix.m33
    ];
    const aabbVersion = RaymarchingComponent.getAABBVersion(this.c);
    const cacheKey = component.componentSID;
    const cached = this.gB.get(cacheKey);
    if (cached != null && cached.aabbVersion === aabbVersion && cached.matrix.length === elements.length && cached.matrix.every((value, index) => value === elements[index])) {
      return cached.aabb;
    }
    const aabb = component.calcWorldAABB();
    if (aabb == null) {
      this.gB.delete(cacheKey);
      return null;
    }
    const result = {
      min: Vector3.fromCopy3(aabb.minPoint.x, aabb.minPoint.y, aabb.minPoint.z),
      max: Vector3.fromCopy3(aabb.maxPoint.x, aabb.maxPoint.y, aabb.maxPoint.z)
    };
    this.gB.set(cacheKey, { aabbVersion, matrix: elements, aabb: result });
    return result;
  }
  /**
   * Projects a world AABB to a screen-space scissor rectangle.
   *
   * Returns undefined (render the whole target) when the bounds are unbounded or
   * when any corner is behind the camera, where a naive projection is invalid.
   *
   * @param aabb - The world AABB of the SDF
   *
   * @internal
   */
  _calcScissorRect(aabb) {
    const { width: targetWidth, height: targetHeight } = this.ZA.getRenderTargetSize();
    if (aabb == null || targetWidth <= 0 || targetHeight <= 0) {
      return void 0;
    }
    const camera = this.c.componentRepository.getComponent(
      CameraComponent,
      CameraComponent.getCurrent(this.c)
    );
    if (camera == null) {
      return void 0;
    }
    const viewProjection = camera.viewProjectionMatrix;
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (let corner = 0; corner < 8; corner++) {
      const x2 = (corner & 1) === 0 ? aabb.min.x : aabb.max.x;
      const y2 = (corner & 2) === 0 ? aabb.min.y : aabb.max.y;
      const z = (corner & 4) === 0 ? aabb.min.z : aabb.max.z;
      const clip = viewProjection.multiplyVector(Vector4.fromCopy4(x2, y2, z, 1));
      if (clip.w <= 0) {
        return void 0;
      }
      const ndcX = clip.x / clip.w;
      const ndcY = clip.y / clip.w;
      const pixelX = (ndcX * 0.5 + 0.5) * targetWidth;
      const pixelY = (-ndcY * 0.5 + 0.5) * targetHeight;
      minX = Math.min(minX, pixelX);
      minY = Math.min(minY, pixelY);
      maxX = Math.max(maxX, pixelX);
      maxY = Math.max(maxY, pixelY);
    }
    const margin = 2;
    const x = Math.max(0, Math.floor(minX) - margin);
    const y = Math.max(0, Math.floor(minY) - margin);
    const right = Math.min(targetWidth, Math.ceil(maxX) + margin);
    const bottom = Math.min(targetHeight, Math.ceil(maxY) + margin);
    const width = right - x;
    const height = bottom - y;
    if (width <= 0 || height <= 0) {
      return { x: 0, y: 0, width: 1, height: 1 };
    }
    if (x === 0 && y === 0 && width === targetWidth && height === targetHeight) {
      return void 0;
    }
    return { x, y, width, height };
  }
  /**
   * The raymarching components in a deterministic (component SID) order.
   */
  iB() {
    const components = this.c.componentRepository.getComponentsWithType(RaymarchingComponent).slice();
    components.sort((a, b) => a.componentSID - b.componentSID);
    return components;
  }
  /**
   * Binds the resolved scene color to every raymarching material for transmission.
   *
   * This is the same reference texture the transmission materials of the transparent
   * pass sample. The raymarching expression is rendered after the opaque expressions,
   * so the texture holds the current frame. Materials without the semantic ignore the
   * call, and an identical binding is a no-op, so this is safe to run every frame.
   */
  hB() {
    const backBuffer = this.ZA.getBackBuffer();
    if (backBuffer == null) {
      return;
    }
    for (const material of this.getAllMaterials()) {
      setParamByName(material, ShaderSemantics.BackBufferTexture.str, {
        texture: backBuffer.texture,
        sampler: backBuffer.sampler
      });
    }
  }
  /** Implements {@link ForwardRenderPipeline.refreshRaymarchingShadowMaterial}. */
  refreshShadowMaterials() {
    const previousRegular = this._A;
    const previousComponentRegular = new Map(this.$A);
    this.cB = void 0;
    this._A = void 0;
    this.dB.clear();
    this.$A.clear();
    this.fB.clear();
    this.eB = this.YA.size > 0;
    const shadowSystem = this.ZA.getShadowSystem();
    if (shadowSystem == null || this.c.config.maxLightNumber <= 0) {
      return;
    }
    if (this.eB) {
      for (const component of this.iB()) {
        const componentSID = component.componentSID;
        if (!component.castShadow || !this.YA.has(componentSID)) {
          continue;
        }
        const material = createNodeBasedRaymarchingComponentShadowMaterial(
          this.c,
          component,
          "regular",
          previousComponentRegular.get(componentSID)
        );
        if (material != null) {
          this.$A.set(componentSID, material);
        }
      }
    } else {
      const castShadowJson = collectRrnJson(this.c, { castShadowOnly: true });
      if (castShadowJson.nodes.length > 0) {
        const json = castShadowJson;
        this.cB = json;
        this._A = createNodeBasedRaymarchingShadowMaterial(
          this.c,
          json,
          "regular",
          previousRegular
        );
      }
    }
    shadowSystem.invalidateShadowVolumeFitting();
    shadowSystem.setNeedsRefresh();
  }
  /** Implements {@link ForwardRenderPipeline.getRaymarchingShadowMaterial}. */
  getShadowMaterial() {
    return this._A;
  }
  /** Implements {@link ForwardRenderPipeline.getRaymarchingComponentShadowMaterial}. */
  getComponentShadowMaterial(component) {
    return this.$A.get(component.componentSID);
  }
  /**
   * Provider of the SDF shadow caster passes handed to the ShadowSystem.
   */
  getShadowPassProvider() {
    return {
      hasCaster: () => this.eB ? this.$A.size > 0 : this.cB != null && this._A != null,
      createPasses: (params) => this.pB(params),
      updatePointLightFarPlane: (shadowSlot, farPlane) => this.qB(shadowSlot, farPlane)
    };
  }
  /**
   * Returns the paraboloid shadow caster material pair for a shadow slot, creating it on
   * first use. A pair per slot is needed because the light index and the far plane are
   * material parameters, which WebGPU uploads once per frame.
   */
  rB(shadowSlot, lightComponentSID, farPlane) {
    let pair = this.dB.get(shadowSlot);
    if (pair == null) {
      const json = this.cB;
      if (json == null) {
        return void 0;
      }
      const front = createNodeBasedRaymarchingShadowMaterial(this.c, json, "paraboloidFront");
      const back = createNodeBasedRaymarchingShadowMaterial(this.c, json, "paraboloidBack");
      if (front == null || back == null) {
        return void 0;
      }
      pair = { front, back };
      this.dB.set(shadowSlot, pair);
    }
    const lightIndex = Scalar.fromCopyNumber(lightComponentSID);
    setParamByName(pair.front, "lightIndex", lightIndex);
    setParamByName(pair.back, "lightIndex", lightIndex);
    this.jB(pair, farPlane);
    return pair;
  }
  jB(pair, farPlane) {
    const value = Scalar.fromCopyNumber(farPlane);
    setParamByName(pair.front, "shadowFarPlane", value);
    setParamByName(pair.back, "shadowFarPlane", value);
  }
  /**
   * Returns the paraboloid caster material pair of one component for a shadow slot,
   * creating it on first use.
   *
   * @param shadowSlot - The shadow slot of the point light
   * @param lightComponentSID - The light component SID stored as `lightIndex`
   * @param farPlane - The far plane of the point light shadow
   * @param component - The SDF component rendered into the shadow map
   */
  sB(shadowSlot, lightComponentSID, farPlane, component) {
    let slotPairs = this.fB.get(shadowSlot);
    if (slotPairs == null) {
      slotPairs = /* @__PURE__ */ new Map();
      this.fB.set(shadowSlot, slotPairs);
    }
    let pair = slotPairs.get(component.componentSID);
    if (pair == null) {
      const front = createNodeBasedRaymarchingComponentShadowMaterial(this.c, component, "paraboloidFront");
      const back = createNodeBasedRaymarchingComponentShadowMaterial(this.c, component, "paraboloidBack");
      if (front == null || back == null) {
        return void 0;
      }
      pair = { front, back };
      slotPairs.set(component.componentSID, pair);
    }
    const lightIndex = Scalar.fromCopyNumber(lightComponentSID);
    setParamByName(pair.front, "lightIndex", lightIndex);
    setParamByName(pair.back, "lightIndex", lightIndex);
    this.jB(pair, farPlane);
    return pair;
  }
  qB(shadowSlot, farPlane) {
    const pair = this.dB.get(shadowSlot);
    if (pair != null) {
      this.jB(pair, farPlane);
    }
    const componentPairs = this.fB.get(shadowSlot);
    if (componentPairs != null) {
      for (const componentPair of componentPairs.values()) {
        this.jB(componentPair, farPlane);
      }
    }
  }
  pB(params) {
    const { lightComponent, kind, shadowSlot, farPlane } = params;
    if (this.eB) {
      const passes = [];
      for (const component of this.iB()) {
        const componentSID = component.componentSID;
        if (!component.castShadow || !this.YA.has(componentSID)) {
          continue;
        }
        let material2;
        if (kind === "regular") {
          material2 = this.$A.get(componentSID);
        } else {
          const pair = this.sB(
            shadowSlot,
            lightComponent.componentSID,
            farPlane != null ? farPlane : 1e3,
            component
          );
          material2 = kind === "paraboloidFront" ? pair == null ? void 0 : pair.front : pair == null ? void 0 : pair.back;
        }
        if (material2 == null) {
          continue;
        }
        passes.push(this.lB(material2, params));
      }
      return passes;
    }
    let material;
    if (kind === "regular") {
      material = this._A;
    } else {
      const pair = this.rB(shadowSlot, lightComponent.componentSID, farPlane != null ? farPlane : 1e3);
      material = kind === "paraboloidFront" ? pair == null ? void 0 : pair.front : pair == null ? void 0 : pair.back;
    }
    if (material == null) {
      return [];
    }
    return [this.lB(material, params)];
  }
  /**
   * Creates one buffer-less SDF shadow caster pass with the given material.
   *
   * @param material - The component's (or merged) shadow caster material
   * @param params - The shadow map variant request
   */
  lB(material, { lightEntity, framebuffer, kind }) {
    const renderPass = new RenderPass(this.c);
    renderPass.isVrRendering = false;
    renderPass.setBufferLessFullScreenRendering(material);
    renderPass.setFramebuffer(framebuffer);
    renderPass.toClearColorBuffer = false;
    renderPass.toClearDepthBuffer = false;
    renderPass.isDepthTest = true;
    renderPass.depthWriteMask = true;
    if (kind === "regular") {
      renderPass.cameraComponent = lightEntity.getCamera();
    }
    renderPass.tryToSetUniqueName(`RaymarchingShadow_${kind}`, true);
    return renderPass;
  }
  /**
   * Copies the graph parameters (uniform values, textures) and the current transforms
   * from the visible raymarching materials to the SDF shadow caster materials.
   *
   * With per-component visible materials, each component's caster materials are its
   * own (same semantic names, no postfixing): their uniforms/textures are copied from
   * that component's visible material and the component's world matrix is set on them.
   * Otherwise the legacy merged casters are fed from the merged visible material.
   *
   * This runs once per frame BEFORE Engine.process: WebGPU uploads material values in the
   * prerender stage, so updating them only in a render pass hook would leave the shadow
   * passes one frame behind. setParamByName does not mark a material changed for identical
   * values, so the copy is cheap.
   */
  syncShadowMaterialParameters() {
    if (this.eB) {
      this.tB();
      return;
    }
    if (this.cB == null) {
      return;
    }
    const materials = [];
    if (this._A != null) {
      materials.push(this._A);
    }
    for (const pair of this.dB.values()) {
      materials.push(pair.front, pair.back);
    }
    const componentMaterials = this.YA;
    const legacyMaterial = this.getLegacyMaterial();
    const firstMaterial = componentMaterials.size > 0 ? componentMaterials.values().next().value : legacyMaterial;
    const copySharedParameter = (material, semantic, info) => {
      if (firstMaterial != null) {
        copyParameter(firstMaterial, semantic, material, semantic, info);
      }
    };
    const raymarchingComponents = this.c.componentRepository.getComponentsWithType(
      RaymarchingComponent
    );
    let unionMinX = Number.POSITIVE_INFINITY;
    let unionMinY = Number.POSITIVE_INFINITY;
    let unionMinZ = Number.POSITIVE_INFINITY;
    let unionMaxX = Number.NEGATIVE_INFINITY;
    let unionMaxY = Number.NEGATIVE_INFINITY;
    let unionMaxZ = Number.NEGATIVE_INFINITY;
    let unionable = false;
    for (const raymarchingComponent of raymarchingComponents) {
      if (!raymarchingComponent.castShadow) {
        continue;
      }
      unionable = true;
      const aabb = this._getCachedAabb(raymarchingComponent);
      if (aabb == null) {
        unionable = false;
        break;
      }
      unionMinX = Math.min(unionMinX, aabb.min.x);
      unionMinY = Math.min(unionMinY, aabb.min.y);
      unionMinZ = Math.min(unionMinZ, aabb.min.z);
      unionMaxX = Math.max(unionMaxX, aabb.max.x);
      unionMaxY = Math.max(unionMaxY, aabb.max.y);
      unionMaxZ = Math.max(unionMaxZ, aabb.max.z);
    }
    const shadowAabbMin = unionable ? Vector3.fromCopy3(unionMinX, unionMinY, unionMinZ) : RAYMARCHING_UNBOUNDED_AABB_MIN;
    const shadowAabbMax = unionable ? Vector3.fromCopy3(unionMaxX, unionMaxY, unionMaxZ) : RAYMARCHING_UNBOUNDED_AABB_MAX;
    for (const material of materials) {
      setParamByName(material, "raymarchAabbMin", shadowAabbMin);
      setParamByName(material, "raymarchAabbMax", shadowAabbMax);
      for (const info of material.fieldsInfoArray) {
        const semantic = info.semantic;
        if (semantic.startsWith("worldMatrix_") || semantic.startsWith("raymarchObjectId_") || semantic === "raymarchAabbMin" || semantic === "raymarchAabbMax" || semantic === "lightIndex" || semantic === "shadowFarPlane") {
          continue;
        }
        const suffixed = /^(.*)_(\d+)$/.exec(semantic);
        const componentMaterial = suffixed != null ? componentMaterials.get(Number(suffixed[2])) : void 0;
        if (componentMaterial != null) {
          copyParameter(componentMaterial, suffixed[1], material, semantic, info);
        } else {
          copySharedParameter(material, semantic, info);
        }
      }
      for (const raymarchingComponent of raymarchingComponents) {
        if (!raymarchingComponent.castShadow) {
          continue;
        }
        const sceneGraph = raymarchingComponent.entity.tryToGetSceneGraph();
        if (sceneGraph != null) {
          setParamByName(material, `worldMatrix_${raymarchingComponent.componentSID}`, sceneGraph.matrixInner);
        }
        setParamByName(
          material,
          `raymarchObjectId_${raymarchingComponent.componentSID}`,
          Scalar.fromCopyNumber(raymarchingComponent.componentSID)
        );
      }
    }
  }
  /**
   * Per-component variant of the shadow caster parameter sync: copies each component's
   * visible uniforms/textures to its own caster materials (their names match) and sets
   * the component's world matrix and world AABB, which the shadow shader uses for the
   * distance scale and the ray interval.
   */
  tB() {
    var _a, _b;
    for (const component of this.iB()) {
      const componentSID = component.componentSID;
      if (!component.castShadow) {
        continue;
      }
      const visibleMaterial = this.YA.get(componentSID);
      if (visibleMaterial == null) {
        continue;
      }
      const shadowMaterials = [];
      const regular = this.$A.get(componentSID);
      if (regular != null) {
        shadowMaterials.push(regular);
      }
      for (const slotPairs of this.fB.values()) {
        const pair = slotPairs.get(componentSID);
        if (pair != null) {
          shadowMaterials.push(pair.front, pair.back);
        }
      }
      if (shadowMaterials.length === 0) {
        continue;
      }
      const sceneGraph = component.entity.tryToGetSceneGraph();
      const worldMatrix = sceneGraph == null ? void 0 : sceneGraph.matrixInner;
      const aabb = this._getCachedAabb(component);
      const aabbMin = (_a = aabb == null ? void 0 : aabb.min) != null ? _a : RAYMARCHING_UNBOUNDED_AABB_MIN;
      const aabbMax = (_b = aabb == null ? void 0 : aabb.max) != null ? _b : RAYMARCHING_UNBOUNDED_AABB_MAX;
      for (const shadowMaterial of shadowMaterials) {
        if (worldMatrix != null) {
          setParamByName(shadowMaterial, RAYMARCHING_COMPONENT_WORLD_MATRIX_SEMANTIC, worldMatrix);
        }
        setParamByName(shadowMaterial, "raymarchAabbMin", aabbMin);
        setParamByName(shadowMaterial, "raymarchAabbMax", aabbMax);
        for (const info of shadowMaterial.fieldsInfoArray) {
          const semantic = info.semantic;
          if (semantic === RAYMARCHING_COMPONENT_WORLD_MATRIX_SEMANTIC || semantic === "raymarchAabbMin" || semantic === "raymarchAabbMax" || semantic === "lightIndex" || semantic === "shadowFarPlane") {
            continue;
          }
          copyParameter(visibleMaterial, semantic, shadowMaterial, semantic, info);
        }
      }
    }
  }
};
export {
  RaymarchingRenderer
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vcmVuZGVyZXIvcGlwZWxpbmVzL1JheW1hcmNoaW5nUmVuZGVyZXIudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB0eXBlIHsgU2hhZGVyTm9kZUpzb24gfSBmcm9tICcuLi8uLi8uLi90eXBlcy9TaGFkZXJOb2RlSnNvbic7XG5pbXBvcnQgeyBDYW1lcmFDb21wb25lbnQgfSBmcm9tICcuLi8uLi9jb21wb25lbnRzL0NhbWVyYS9DYW1lcmFDb21wb25lbnQnO1xuaW1wb3J0IHsgUmF5bWFyY2hpbmdDb21wb25lbnQgfSBmcm9tICcuLi8uLi9jb21wb25lbnRzL1JheW1hcmNoaW5nL1JheW1hcmNoaW5nQ29tcG9uZW50JztcbmltcG9ydCB7IENvbXBvc2l0aW9uVHlwZSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zJztcbmltcG9ydCB7IFNoYWRlclNlbWFudGljcyB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1NoYWRlclNlbWFudGljcyc7XG5pbXBvcnQgdHlwZSB7IFNoYWRlclNlbWFudGljc0luZm8gfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9TaGFkZXJTZW1hbnRpY3NJbmZvJztcbmltcG9ydCB7XG4gIGNvbGxlY3RScm5Kc29uLFxuICBjcmVhdGVOb2RlQmFzZWRSYXltYXJjaGluZ0NvbXBvbmVudFNoYWRvd01hdGVyaWFsLFxuICBjcmVhdGVOb2RlQmFzZWRSYXltYXJjaGluZ1NoYWRvd01hdGVyaWFsLFxuICBSQVlNQVJDSElOR19DT01QT05FTlRfV09STERfTUFUUklYX1NFTUFOVElDLFxufSBmcm9tICcuLi8uLi9oZWxwZXJzL21hdGVyaWFscy9jcmVhdGVOb2RlQmFzZWRSYXltYXJjaGluZ01hdGVyaWFscyc7XG5pbXBvcnQgdHlwZSB7XG4gIFJheW1hcmNoaW5nU2hhZG93UGFzc1BhcmFtcyxcbiAgUmF5bWFyY2hpbmdTaGFkb3dQYXNzUHJvdmlkZXIsXG4gIFNoYWRvd1N5c3RlbSxcbn0gZnJvbSAnLi4vLi4vaGVscGVycy9TaGFkb3cvU2hhZG93U3lzdGVtJztcbmltcG9ydCB0eXBlIHsgTWF0ZXJpYWwgfSBmcm9tICcuLi8uLi9tYXRlcmlhbHMvY29yZS9NYXRlcmlhbCc7XG5pbXBvcnQgeyBnZXRQYXJhbUJ5TmFtZSwgc2V0UGFyYW1CeU5hbWUgfSBmcm9tICcuLi8uLi9tYXRlcmlhbHMvc2NoZW1hL2RlZmluZU1hdGVyaWFsVHlwZSc7XG5pbXBvcnQgeyBTY2FsYXIgfSBmcm9tICcuLi8uLi9tYXRoL1NjYWxhcic7XG5pbXBvcnQgeyBWZWN0b3IzIH0gZnJvbSAnLi4vLi4vbWF0aC9WZWN0b3IzJztcbmltcG9ydCB7IFZlY3RvcjQgfSBmcm9tICcuLi8uLi9tYXRoL1ZlY3RvcjQnO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB0eXBlIHsgQWJzdHJhY3RUZXh0dXJlIH0gZnJvbSAnLi4vLi4vdGV4dHVyZXMvQWJzdHJhY3RUZXh0dXJlJztcbmltcG9ydCB0eXBlIHsgU2FtcGxlciB9IGZyb20gJy4uLy4uL3RleHR1cmVzL1NhbXBsZXInO1xuaW1wb3J0IHR5cGUgeyBFbnZpcm9ubWVudCB9IGZyb20gJy4uL0Vudmlyb25tZW50JztcbmltcG9ydCB7IEV4cHJlc3Npb24gfSBmcm9tICcuLi9FeHByZXNzaW9uJztcbmltcG9ydCB7IFJlbmRlclBhc3MgfSBmcm9tICcuLi9SZW5kZXJQYXNzJztcblxuLyoqIEJvdW5kcyB0aGF0IGRvIG5vdCBjbGlwIGEgcmF5OiB1c2VkIHdoZW4gYW4gU0RGIGhhcyBubyBmaW5pdGUgd29ybGQgQUFCQi4gKi9cbmNvbnN0IFJBWU1BUkNISU5HX1VOQk9VTkRFRF9BQUJCX01JTiA9IE9iamVjdC5mcmVlemUoVmVjdG9yMy5mcm9tQ29weTMoLTFlMjAsIC0xZTIwLCAtMWUyMCkpO1xuY29uc3QgUkFZTUFSQ0hJTkdfVU5CT1VOREVEX0FBQkJfTUFYID0gT2JqZWN0LmZyZWV6ZShWZWN0b3IzLmZyb21Db3B5MygxZTIwLCAxZTIwLCAxZTIwKSk7XG5cbi8qKiBDYWNoZWQgd29ybGQgQUFCQiBvZiBvbmUgU0RGIGNvbXBvbmVudCAoaW52YWxpZGF0ZWQgYnkgdmVyc2lvbiBvciB3b3JsZCBtYXRyaXgpLiAqL1xuZXhwb3J0IHR5cGUgUmF5bWFyY2hpbmdBYWJiID0ge1xuICBtaW46IFZlY3RvcjM7XG4gIG1heDogVmVjdG9yMztcbn07XG5cbi8qKlxuICogVGhlIHBpcGVsaW5lIHN0YXRlIHRoYXQgdGhlIHJheW1hcmNoaW5nIHJlbmRlcmVyIHJlYWRzLiB7QGxpbmsgRm9yd2FyZFJlbmRlclBpcGVsaW5lfSBpbXBsZW1lbnRzIGl0LlxuICovXG5leHBvcnQgaW50ZXJmYWNlIFJheW1hcmNoaW5nUmVuZGVyZXJIb3N0IHtcbiAgLyoqIFNpemUgb2YgdGhlIG1haW4gcmVuZGVyIHRhcmdldCBpbiBwaXhlbHMsIHVzZWQgZm9yIHRoZSBzY2lzc29yIHJlY3RhbmdsZXMgb2YgdGhlIFNERnMuICovXG4gIGdldFJlbmRlclRhcmdldFNpemUoKTogeyB3aWR0aDogbnVtYmVyOyBoZWlnaHQ6IG51bWJlciB9O1xuICAvKiogVGhlIHNoYWRvdyBzeXN0ZW0sIGlmIHNoYWRvd3MgYXJlIGVuYWJsZWQuICovXG4gIGdldFNoYWRvd1N5c3RlbSgpOiBTaGFkb3dTeXN0ZW0gfCB1bmRlZmluZWQ7XG4gIC8qKiBQb2ludHMgYSBidWZmZXItbGVzcyBmdWxsLXNjcmVlbiBwYXNzIGF0IHRoZSBwaXBlbGluZSdzIG1haW4gcmVuZGVyIHRhcmdldHMuICovXG4gIGNvbmZpZ3VyZVBhc3NUYXJnZXRzKHJlbmRlclBhc3M6IFJlbmRlclBhc3MpOiB2b2lkO1xuICAvKiogVGhlIGltYWdlLWJhc2VkIGxpZ2h0aW5nIGVudmlyb25tZW50IG9mIHRoZSByYXltYXJjaGluZyBwYXNzZXMuICovXG4gIGdldEVudmlyb25tZW50KCk6IEVudmlyb25tZW50O1xuICAvKiogVGhlIHJlc29sdmVkIHNjZW5lIGNvbG9yIHRoYXQgdHJhbnNtaXNzaW9uIHNhbXBsZXMsIG9yIHVuZGVmaW5lZCBpZiB0aGVyZSBpcyBub25lLiAqL1xuICBnZXRCYWNrQnVmZmVyKCk6IHsgdGV4dHVyZTogQWJzdHJhY3RUZXh0dXJlOyBzYW1wbGVyOiBTYW1wbGVyIH0gfCB1bmRlZmluZWQ7XG4gIC8qKiBSZWJ1aWxkcyB0aGUgZnJhbWUncyBleHByZXNzaW9uIG9yZGVyLCBpZiB0aGUgcGlwZWxpbmUgaXMgc2V0IHVwLiAqL1xuICByZXF1ZXN0RXhwcmVzc2lvblJlYnVpbGQoKTogdm9pZDtcbn1cblxuLyoqXG4gKiBSZW5kZXJzIHRoZSByYXltYXJjaGluZyAoU0RGKSBvYmplY3RzIGZvciB7QGxpbmsgRm9yd2FyZFJlbmRlclBpcGVsaW5lfS5cbiAqXG4gKiBJdCBvd25zIHRoZSByYXltYXJjaGluZyBtYXRlcmlhbHMgKG9uZSBwZXIgY29tcG9uZW50LCBvciB0aGUgbGVnYWN5IG1lcmdlZCBtYXRlcmlhbCksXG4gKiB0aGVpciBidWZmZXItbGVzcyBmdWxsLXNjcmVlbiBwYXNzZXMsIHRoZSBTREYgc2hhZG93IGNhc3RlciBtYXRlcmlhbHMgYW5kIHBhc3NlcyB0aGF0XG4gKiB0aGUgU2hhZG93U3lzdGVtIHJlbmRlcnMsIGFuZCB0aGUgcGVyLWZyYW1lIHVwZGF0ZXMgb2YgYWxsIG9mIHRoZW0gKHdvcmxkIG1hdHJpY2VzLFxuICogQUFCQiBjbGlwcGluZywgc2Npc3NvciByZWN0YW5nbGVzLCBiYWNrIGJ1ZmZlciBiaW5kaW5ncywgc2hhZG93IHBhcmFtZXRlcnMpLiBUaGUgSUJMIGNvbWVzIGZyb20gdGhlXG4gKiBlbnZpcm9ubWVudCBvZiB0aGUgcGFzc2VzLlxuICogVGhlIHBpcGVsaW5lIGRlY2lkZXMgd2hlcmUgaXRzIGV4cHJlc3Npb24gcnVucyBpbiB0aGUgZnJhbWUuXG4gKi9cbi8qKlxuICogQ29waWVzIGEgcGFyYW1ldGVyIHZhbHVlIGZyb20gb25lIG1hdGVyaWFsIHRvIGFub3RoZXIsIGEgdGV4dHVyZSB3aXRoIGl0cyBzYW1wbGVyLiBCaW5kaW5nIGEgdGV4dHVyZSBkb2VzIG5vdFxuICogY2hhbmdlIHRoZSB0YXJnZXQncyBhbHBoYSBtb2RlLlxuICovXG5mdW5jdGlvbiBjb3B5UGFyYW1ldGVyKFxuICBzb3VyY2U6IE1hdGVyaWFsLFxuICBzb3VyY2VOYW1lOiBzdHJpbmcsXG4gIHRhcmdldDogTWF0ZXJpYWwsXG4gIHRhcmdldE5hbWU6IHN0cmluZyxcbiAgaW5mbzogU2hhZGVyU2VtYW50aWNzSW5mb1xuKSB7XG4gIGNvbnN0IHZhbHVlID0gZ2V0UGFyYW1CeU5hbWUoc291cmNlLCBzb3VyY2VOYW1lKTtcbiAgaWYgKHZhbHVlID09IG51bGwpIHtcbiAgICByZXR1cm47XG4gIH1cbiAgaWYgKENvbXBvc2l0aW9uVHlwZS5pc1RleHR1cmUoaW5mby5jb21wb3NpdGlvblR5cGUpKSB7XG4gICAgY29uc3QgYmluZGluZyA9IHZhbHVlIGFzIHsgcmVhZG9ubHkgdGV4dHVyZT86IEFic3RyYWN0VGV4dHVyZTsgcmVhZG9ubHkgc2FtcGxlcj86IFNhbXBsZXIgfTtcbiAgICBpZiAoYmluZGluZy50ZXh0dXJlICE9IG51bGwpIHtcbiAgICAgIHNldFBhcmFtQnlOYW1lKHRhcmdldCwgdGFyZ2V0TmFtZSwgeyB0ZXh0dXJlOiBiaW5kaW5nLnRleHR1cmUsIHNhbXBsZXI6IGJpbmRpbmcuc2FtcGxlciB9KTtcbiAgICB9XG4gIH0gZWxzZSB7XG4gICAgc2V0UGFyYW1CeU5hbWUodGFyZ2V0LCB0YXJnZXROYW1lLCB2YWx1ZSk7XG4gIH1cbn1cblxuZXhwb3J0IGNsYXNzIFJheW1hcmNoaW5nUmVuZGVyZXIge1xuICBwcml2YXRlIF9fZW5naW5lOiBFbmdpbmU7XG4gIHByaXZhdGUgX19ob3N0OiBSYXltYXJjaGluZ1JlbmRlcmVySG9zdDtcbiAgLyoqIFBlci1jb21wb25lbnQgcmF5bWFyY2hpbmcgbWF0ZXJpYWxzIGFuZCB0aGVpciBidWZmZXItbGVzcyBmdWxsLXNjcmVlbiBwYXNzZXMuICovXG4gIHByaXZhdGUgX19jb21wb25lbnRNYXRlcmlhbHMgPSBuZXcgTWFwPG51bWJlciwgTWF0ZXJpYWw+KCk7XG4gIHByaXZhdGUgX19jb21wb25lbnRQYXNzZXMgPSBuZXcgTWFwPG51bWJlciwgUmVuZGVyUGFzcz4oKTtcbiAgLyoqIFNJRCBvZiB0aGUgZmlyc3QgcGVyLWNvbXBvbmVudCBwYXNzIChpdCBhcHBsaWVzIHRoZSBwZXItZnJhbWUgc2hhcmVkIG1hdGVyaWFsIHNldHVwKS4gKi9cbiAgcHJpdmF0ZSBfX2ZpcnN0Q29tcG9uZW50UGFzc1NJRCA9IC0xO1xuICAvKiogQ2FjaGVkIHdvcmxkIEFBQkJzIG9mIHRoZSBTREZzLCB1c2VkIGZvciByYXkgaW50ZXJ2YWwgY2xpcHBpbmcgYW5kIHNjaXNzb3JzLiAqL1xuICBwcml2YXRlIF9fYWFiYkNhY2hlID0gbmV3IE1hcDxudW1iZXIsIHsgYWFiYlZlcnNpb246IG51bWJlcjsgbWF0cml4OiBudW1iZXJbXTsgYWFiYjogUmF5bWFyY2hpbmdBYWJiIH0+KCk7XG4gIHByaXZhdGUgX19leHByZXNzaW9uPzogRXhwcmVzc2lvbjtcbiAgLyoqIFRoZSBwYXNzIG9mIHRoZSBsZWdhY3kgbWVyZ2VkIG1hdGVyaWFsLiAqL1xuICBwcml2YXRlIF9fbGVnYWN5UmVuZGVyUGFzcz86IFJlbmRlclBhc3M7XG4gIC8qKiBUaGUgbWVyZ2VkIFNERiBncmFwaCBvZiB0aGUgc2hhZG93LWNhc3RpbmcgY29tcG9uZW50cy4gKi9cbiAgcHJpdmF0ZSBfX3NoYWRvd0pzb24/OiBTaGFkZXJOb2RlSnNvbjtcbiAgcHJpdmF0ZSBfX3NoYWRvd1JlZ3VsYXJNYXRlcmlhbD86IE1hdGVyaWFsO1xuICAvKiogUG9pbnQgbGlnaHQgcGFyYWJvbG9pZCBzaGFkb3cgbWF0ZXJpYWxzLCBvbmUgZnJvbnQvYmFjayBwYWlyIHBlciBzaGFkb3cgc2xvdC4gKi9cbiAgcHJpdmF0ZSBfX3NoYWRvd1BvaW50U2xvdHMgPSBuZXcgTWFwPG51bWJlciwgeyBmcm9udDogTWF0ZXJpYWw7IGJhY2s6IE1hdGVyaWFsIH0+KCk7XG4gIC8qKiBXaGV0aGVyIHRoZSBTREYgc2hhZG93IGNhc3RlcnMgYXJlIHNwbGl0IHBlciBjb21wb25lbnQgKG1pcnJvcnMgdGhlIHZpc2libGUgbWF0ZXJpYWxzKS4gKi9cbiAgcHJpdmF0ZSBfX2lzQ29tcG9uZW50U2hhZG93TW9kZSA9IGZhbHNlO1xuICAvKiogUGVyLWNvbXBvbmVudCByZWd1bGFyIChzcG90IC8gZGlyZWN0aW9uYWwpIFNERiBzaGFkb3cgY2FzdGVyIG1hdGVyaWFscy4gKi9cbiAgcHJpdmF0ZSBfX2NvbXBvbmVudFNoYWRvd1JlZ3VsYXJNYXRlcmlhbHMgPSBuZXcgTWFwPG51bWJlciwgTWF0ZXJpYWw+KCk7XG4gIC8qKiBQZXIgc2hhZG93IHNsb3QsIHBlciBjb21wb25lbnQgcGFyYWJvbG9pZCBmcm9udC9iYWNrIFNERiBzaGFkb3cgY2FzdGVyIG1hdGVyaWFscy4gKi9cbiAgcHJpdmF0ZSBfX2NvbXBvbmVudFNoYWRvd1BvaW50U2xvdHMgPSBuZXcgTWFwPG51bWJlciwgTWFwPG51bWJlciwgeyBmcm9udDogTWF0ZXJpYWw7IGJhY2s6IE1hdGVyaWFsIH0+PigpO1xuXG4gIGNvbnN0cnVjdG9yKGVuZ2luZTogRW5naW5lLCBob3N0OiBSYXltYXJjaGluZ1JlbmRlcmVySG9zdCkge1xuICAgIHRoaXMuX19lbmdpbmUgPSBlbmdpbmU7XG4gICAgdGhpcy5fX2hvc3QgPSBob3N0O1xuICB9XG5cbiAgLyoqXG4gICAqIERyb3BzIHRoZSBwYXNzZXMgYW5kIHNoYWRvdyBjYXN0ZXIgbWF0ZXJpYWxzIHRoYXQgcmVmZXJlbmNlIHRoZSBwaXBlbGluZSdzIHJlbmRlciB0YXJnZXRzXG4gICAqIGFuZCBzaGFkb3cgbWFwcywgd2hlbiB0aGUgcGlwZWxpbmUgZGVzdHJveXMgaXRzIHJlc291cmNlcy4gVGhlIHZpc2libGUgbWF0ZXJpYWxzIGFyZSBrZXB0OlxuICAgKiB0aGUgY29tcG9uZW50IG1hdGVyaWFscyBzdGF5IGFzc2lnbmVkLCBhbmQgdGhlIHBpcGVsaW5lIHJlYXNzaWducyB0aGUgbGVnYWN5IG1hdGVyaWFsLlxuICAgKi9cbiAgcmVzZXRSZXNvdXJjZXMoKSB7XG4gICAgdGhpcy5fX2V4cHJlc3Npb24gPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX3NoYWRvd0pzb24gPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX3NoYWRvd1JlZ3VsYXJNYXRlcmlhbCA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fc2hhZG93UG9pbnRTbG90cy5jbGVhcigpO1xuICAgIHRoaXMuX19pc0NvbXBvbmVudFNoYWRvd01vZGUgPSBmYWxzZTtcbiAgICB0aGlzLl9fY29tcG9uZW50U2hhZG93UmVndWxhck1hdGVyaWFscy5jbGVhcigpO1xuICAgIHRoaXMuX19jb21wb25lbnRTaGFkb3dQb2ludFNsb3RzLmNsZWFyKCk7XG4gICAgLy8gVGhlIHBhc3NlcyByZWZlcmVuY2UgdGhlIGRlc3Ryb3llZCBmcmFtZSBidWZmZXJzOyB0aGV5IGFyZSByZWNyZWF0ZWQgb24gc2V0dXAuXG4gICAgdGhpcy5fX2NvbXBvbmVudFBhc3Nlcy5jbGVhcigpO1xuICAgIHRoaXMuX19hYWJiQ2FjaGUuY2xlYXIoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIHRoZSBsZWdhY3kgbWVyZ2VkIHJheW1hcmNoaW5nIHBhc3MgZm9yIHRoZSBwaXBlbGluZSdzIGN1cnJlbnQgcmVuZGVyIHRhcmdldHMuXG4gICAqIFRoZSBuZXcgcGFzcyBoYXMgbm8gbWF0ZXJpYWw6IHRoZSBwaXBlbGluZSByZWFzc2lnbnMgaXQgd2l0aCB7QGxpbmsgc2V0TGVnYWN5TWF0ZXJpYWx9XG4gICAqIGFmdGVyIGEgcmVzaXplLlxuICAgKi9cbiAgc2V0dXBMZWdhY3lQYXNzKCkge1xuICAgIGNvbnN0IGV4cHJlc3Npb24gPSBuZXcgRXhwcmVzc2lvbigpO1xuICAgIGV4cHJlc3Npb24udHJ5VG9TZXRVbmlxdWVOYW1lKCdSYXltYXJjaGluZycsIHRydWUpO1xuICAgIGNvbnN0IHJlbmRlclBhc3MgPSBuZXcgUmVuZGVyUGFzcyh0aGlzLl9fZW5naW5lKTtcbiAgICByZW5kZXJQYXNzLnRvQ2xlYXJEZXB0aEJ1ZmZlciA9IGZhbHNlO1xuICAgIHJlbmRlclBhc3MuaXNEZXB0aFRlc3QgPSB0cnVlO1xuICAgIHJlbmRlclBhc3MuZW52aXJvbm1lbnQgPSB0aGlzLl9faG9zdC5nZXRFbnZpcm9ubWVudCgpO1xuICAgIHRoaXMuX19ob3N0LmNvbmZpZ3VyZVBhc3NUYXJnZXRzKHJlbmRlclBhc3MpO1xuICAgIHJlbmRlclBhc3Muc2V0UHJlUmVuZGVyRnVuY3Rpb24oKCkgPT4gdGhpcy5fX3ByZXBhcmVMZWdhY3lQYXNzKHJlbmRlclBhc3MpKTtcblxuICAgIGV4cHJlc3Npb24uYWRkUmVuZGVyUGFzc2VzKFtyZW5kZXJQYXNzXSk7XG4gICAgcmVuZGVyUGFzcy50cnlUb1NldFVuaXF1ZU5hbWUoJ1JheW1hcmNoaW5nJywgdHJ1ZSk7XG5cbiAgICB0aGlzLl9fZXhwcmVzc2lvbiA9IGV4cHJlc3Npb247XG4gICAgdGhpcy5fX2xlZ2FjeVJlbmRlclBhc3MgPSByZW5kZXJQYXNzO1xuICB9XG5cbiAgLyoqXG4gICAqIFBlci1mcmFtZSBzZXR1cCBvZiB0aGUgbGVnYWN5IG1lcmdlZCByYXltYXJjaGluZyBwYXNzLlxuICAgKlxuICAgKiBUaGUgbWVyZ2VkIG1hdGVyaWFsIGV2YWx1YXRlcyBldmVyeSBjb21wb25lbnQncyBncmFwaCBpbiBvbmUgZGlzdGFuY2UgZnVuY3Rpb24sXG4gICAqIHNvIHRoZSBvYmplY3QgaWQgYW5kIHdvcmxkIG1hdHJpeCB1bmlmb3JtcyBhcmUgcG9zdGZpeGVkIHdpdGggdGhlIGNvbXBvbmVudCBTSUQsXG4gICAqIGFuZCB0aGUgbWFyY2ggaXMgY2xpcHBlZCB0byB0aGUgdW5pb24gb2YgYWxsIGNvbXBvbmVudCBBQUJCcy5cbiAgICpcbiAgICogQHBhcmFtIHJlbmRlclBhc3MgLSBUaGUgbGVnYWN5IHJheW1hcmNoaW5nIHBhc3NcbiAgICovXG4gIHByaXZhdGUgX19wcmVwYXJlTGVnYWN5UGFzcyhyZW5kZXJQYXNzOiBSZW5kZXJQYXNzKSB7XG4gICAgdGhpcy5fX2FwcGx5QmFja0J1ZmZlclRleHR1cmUoKTtcbiAgICBjb25zdCBtYXRlcmlhbCA9IHJlbmRlclBhc3MubWF0ZXJpYWw7XG4gICAgaWYgKG1hdGVyaWFsID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgcmF5bWFyY2hpbmdDb21wb25lbnRzID0gdGhpcy5fX2VuZ2luZS5jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudHNXaXRoVHlwZShcbiAgICAgIFJheW1hcmNoaW5nQ29tcG9uZW50XG4gICAgKSBhcyBSYXltYXJjaGluZ0NvbXBvbmVudFtdO1xuICAgIGxldCB1bmlvbk1pblggPSBOdW1iZXIuUE9TSVRJVkVfSU5GSU5JVFk7XG4gICAgbGV0IHVuaW9uTWluWSA9IE51bWJlci5QT1NJVElWRV9JTkZJTklUWTtcbiAgICBsZXQgdW5pb25NaW5aID0gTnVtYmVyLlBPU0lUSVZFX0lORklOSVRZO1xuICAgIGxldCB1bmlvbk1heFggPSBOdW1iZXIuTkVHQVRJVkVfSU5GSU5JVFk7XG4gICAgbGV0IHVuaW9uTWF4WSA9IE51bWJlci5ORUdBVElWRV9JTkZJTklUWTtcbiAgICBsZXQgdW5pb25NYXhaID0gTnVtYmVyLk5FR0FUSVZFX0lORklOSVRZO1xuICAgIGxldCB1bmlvbmFibGUgPSByYXltYXJjaGluZ0NvbXBvbmVudHMubGVuZ3RoID4gMDtcbiAgICBmb3IgKGNvbnN0IHJheW1hcmNoaW5nQ29tcG9uZW50IG9mIHJheW1hcmNoaW5nQ29tcG9uZW50cykge1xuICAgICAgY29uc3Qgc2NlbmVHcmFwaCA9IHJheW1hcmNoaW5nQ29tcG9uZW50LmVudGl0eS50cnlUb0dldFNjZW5lR3JhcGgoKTtcbiAgICAgIGlmIChzY2VuZUdyYXBoICE9IG51bGwpIHtcbiAgICAgICAgc2V0UGFyYW1CeU5hbWUobWF0ZXJpYWwsIGB3b3JsZE1hdHJpeF8ke3JheW1hcmNoaW5nQ29tcG9uZW50LmNvbXBvbmVudFNJRH1gLCBzY2VuZUdyYXBoLm1hdHJpeElubmVyKTtcbiAgICAgICAgLy8gVGhlIG9iamVjdCBpZCBpcyB0aGUgc3RhYmxlIGNvbXBvbmVudCBTSUQsIG1hdGNoaW5nIHRoZSBub2RlIGlkIHByZWZpeFxuICAgICAgICAvLyB1c2VkIHdoZW4gdGhlIGdyYXBocyBhcmUgbWVyZ2VkIChjb2xsZWN0UnJuSnNvbikuXG4gICAgICAgIHNldFBhcmFtQnlOYW1lKFxuICAgICAgICAgIG1hdGVyaWFsLFxuICAgICAgICAgIGByYXltYXJjaE9iamVjdElkXyR7cmF5bWFyY2hpbmdDb21wb25lbnQuY29tcG9uZW50U0lEfWAsXG4gICAgICAgICAgU2NhbGFyLmZyb21Db3B5TnVtYmVyKHJheW1hcmNoaW5nQ29tcG9uZW50LmNvbXBvbmVudFNJRClcbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IGFhYmIgPSB0aGlzLl9nZXRDYWNoZWRBYWJiKHJheW1hcmNoaW5nQ29tcG9uZW50KTtcbiAgICAgIGlmIChhYWJiID09IG51bGwpIHtcbiAgICAgICAgdW5pb25hYmxlID0gZmFsc2U7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgdW5pb25NaW5YID0gTWF0aC5taW4odW5pb25NaW5YLCBhYWJiLm1pbi54KTtcbiAgICAgIHVuaW9uTWluWSA9IE1hdGgubWluKHVuaW9uTWluWSwgYWFiYi5taW4ueSk7XG4gICAgICB1bmlvbk1pblogPSBNYXRoLm1pbih1bmlvbk1pblosIGFhYmIubWluLnopO1xuICAgICAgdW5pb25NYXhYID0gTWF0aC5tYXgodW5pb25NYXhYLCBhYWJiLm1heC54KTtcbiAgICAgIHVuaW9uTWF4WSA9IE1hdGgubWF4KHVuaW9uTWF4WSwgYWFiYi5tYXgueSk7XG4gICAgICB1bmlvbk1heFogPSBNYXRoLm1heCh1bmlvbk1heFosIGFhYmIubWF4LnopO1xuICAgIH1cbiAgICBpZiAodW5pb25hYmxlKSB7XG4gICAgICBzZXRQYXJhbUJ5TmFtZShtYXRlcmlhbCwgJ3JheW1hcmNoQWFiYk1pbicsIFZlY3RvcjMuZnJvbUNvcHkzKHVuaW9uTWluWCwgdW5pb25NaW5ZLCB1bmlvbk1pblopKTtcbiAgICAgIHNldFBhcmFtQnlOYW1lKG1hdGVyaWFsLCAncmF5bWFyY2hBYWJiTWF4JywgVmVjdG9yMy5mcm9tQ29weTModW5pb25NYXhYLCB1bmlvbk1heFksIHVuaW9uTWF4WikpO1xuICAgIH0gZWxzZSB7XG4gICAgICBzZXRQYXJhbUJ5TmFtZShtYXRlcmlhbCwgJ3JheW1hcmNoQWFiYk1pbicsIFJBWU1BUkNISU5HX1VOQk9VTkRFRF9BQUJCX01JTik7XG4gICAgICBzZXRQYXJhbUJ5TmFtZShtYXRlcmlhbCwgJ3JheW1hcmNoQWFiYk1heCcsIFJBWU1BUkNISU5HX1VOQk9VTkRFRF9BQUJCX01BWCk7XG4gICAgfVxuICB9XG5cbiAgLyoqIEltcGxlbWVudHMge0BsaW5rIEZvcndhcmRSZW5kZXJQaXBlbGluZS5zZXRSYXltYXJjaGluZ01hdGVyaWFsfS4gKi9cbiAgc2V0TGVnYWN5TWF0ZXJpYWwobWF0ZXJpYWw6IE1hdGVyaWFsKSB7XG4gICAgdGhpcy5fX2xlZ2FjeVJlbmRlclBhc3M/LnNldEJ1ZmZlckxlc3NGdWxsU2NyZWVuUmVuZGVyaW5nKG1hdGVyaWFsKTtcbiAgICB0aGlzLl9fYXBwbHlCYWNrQnVmZmVyVGV4dHVyZSgpO1xuICAgIC8vIFRoZSByYXltYXJjaGluZyBtYXRlcmlhbCBpcyBub3QgcGFydCBvZiBhbnkgbWVzaCBwcmltaXRpdmUsIHNvIHRoZSBzaGFkb3dcbiAgICAvLyBwYXJhbWV0ZXJzIG9mIHRoZSBsYXN0IHNoYWRvdyBwYXNzIHNldHVwIGhhdmUgdG8gYmUgYXBwbGllZCBleHBsaWNpdGx5LlxuICAgIHRoaXMuX19ob3N0LmdldFNoYWRvd1N5c3RlbSgpPy5hcHBseVNoYWRvd1BhcmFtZXRlcnNUb01hdGVyaWFscyhbbWF0ZXJpYWxdKTtcbiAgICAvLyBUaGUgU0RGIGdyYXBoIG1heSBoYXZlIGNoYW5nZWQsIHNvIHRoZSBzaGFkb3cgY2FzdGVyIG1hdGVyaWFscyBhcmUgcmVidWlsdCBmcm9tIGl0LlxuICAgIHRoaXMucmVmcmVzaFNoYWRvd01hdGVyaWFscygpO1xuICAgIC8vIEEgdHJhbnNtaXNzaW9uIG1hdGVyaWFsIHNhbXBsZXMgdGhlIHNjZW5lIGNvbG9yIGJlaGluZCB0aGUgU0RGLCBzbyB0aGUgcGFzcyBoYXNcbiAgICAvLyB0byBydW4gYWZ0ZXIgdGhlIG9wYXF1ZSBleHByZXNzaW9ucy4gUmVidWlsZCB0aGUgZnJhbWUgZXhwcmVzc2lvbiBvcmRlci5cbiAgICB0aGlzLl9faG9zdC5yZXF1ZXN0RXhwcmVzc2lvblJlYnVpbGQoKTtcbiAgfVxuXG4gIC8qKiBJbXBsZW1lbnRzIHtAbGluayBGb3J3YXJkUmVuZGVyUGlwZWxpbmUuZ2V0UmF5bWFyY2hpbmdNYXRlcmlhbH0uICovXG4gIGdldExlZ2FjeU1hdGVyaWFsKCk6IE1hdGVyaWFsIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX2xlZ2FjeVJlbmRlclBhc3M/Lm1hdGVyaWFsO1xuICB9XG5cbiAgLyoqIEltcGxlbWVudHMge0BsaW5rIEZvcndhcmRSZW5kZXJQaXBlbGluZS5zZXRSYXltYXJjaGluZ0NvbXBvbmVudE1hdGVyaWFsfS4gKi9cbiAgc2V0Q29tcG9uZW50TWF0ZXJpYWwoY29tcG9uZW50OiBSYXltYXJjaGluZ0NvbXBvbmVudCwgbWF0ZXJpYWw6IE1hdGVyaWFsKSB7XG4gICAgdGhpcy5fX2NvbXBvbmVudE1hdGVyaWFscy5zZXQoY29tcG9uZW50LmNvbXBvbmVudFNJRCwgbWF0ZXJpYWwpO1xuICAgIHRoaXMuX19hcHBseUJhY2tCdWZmZXJUZXh0dXJlKCk7XG4gICAgLy8gVGhlIHJheW1hcmNoaW5nIG1hdGVyaWFsIGlzIG5vdCBwYXJ0IG9mIGFueSBtZXNoIHByaW1pdGl2ZSwgc28gdGhlIHNoYWRvd1xuICAgIC8vIHBhcmFtZXRlcnMgb2YgdGhlIGxhc3Qgc2hhZG93IHBhc3Mgc2V0dXAgaGF2ZSB0byBiZSBhcHBsaWVkIGV4cGxpY2l0bHkuXG4gICAgdGhpcy5fX2hvc3QuZ2V0U2hhZG93U3lzdGVtKCk/LmFwcGx5U2hhZG93UGFyYW1ldGVyc1RvTWF0ZXJpYWxzKFttYXRlcmlhbF0pO1xuICAgIC8vIFRoZSBTREYgZ3JhcGggbWF5IGhhdmUgY2hhbmdlZCwgc28gdGhlIHNoYWRvdyBjYXN0ZXIgbWF0ZXJpYWxzIGFyZSByZWJ1aWx0IGZyb20gaXQuXG4gICAgdGhpcy5yZWZyZXNoU2hhZG93TWF0ZXJpYWxzKCk7XG4gICAgdGhpcy5fX2hvc3QucmVxdWVzdEV4cHJlc3Npb25SZWJ1aWxkKCk7XG4gIH1cblxuICAvKiogSW1wbGVtZW50cyB7QGxpbmsgRm9yd2FyZFJlbmRlclBpcGVsaW5lLmdldFJheW1hcmNoaW5nQ29tcG9uZW50TWF0ZXJpYWx9LiAqL1xuICBnZXRDb21wb25lbnRNYXRlcmlhbChjb21wb25lbnQ6IFJheW1hcmNoaW5nQ29tcG9uZW50KTogTWF0ZXJpYWwgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fY29tcG9uZW50TWF0ZXJpYWxzLmdldChjb21wb25lbnQuY29tcG9uZW50U0lEKTtcbiAgfVxuXG4gIC8qKiBJbXBsZW1lbnRzIHtAbGluayBGb3J3YXJkUmVuZGVyUGlwZWxpbmUucmVtb3ZlUmF5bWFyY2hpbmdDb21wb25lbnRNYXRlcmlhbH0uICovXG4gIHJlbW92ZUNvbXBvbmVudE1hdGVyaWFsKGNvbXBvbmVudDogUmF5bWFyY2hpbmdDb21wb25lbnQpIHtcbiAgICBpZiAodGhpcy5fX2NvbXBvbmVudE1hdGVyaWFscy5kZWxldGUoY29tcG9uZW50LmNvbXBvbmVudFNJRCkpIHtcbiAgICAgIHRoaXMucmVmcmVzaFNoYWRvd01hdGVyaWFscygpO1xuICAgICAgdGhpcy5fX2hvc3QucmVxdWVzdEV4cHJlc3Npb25SZWJ1aWxkKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqIEFsbCByYXltYXJjaGluZyBtYXRlcmlhbHMgdGhlIHBpcGVsaW5lIG1hbmFnZXMgKGxlZ2FjeSBvciBwZXIgY29tcG9uZW50KS4gKi9cbiAgZ2V0QWxsTWF0ZXJpYWxzKCk6IE1hdGVyaWFsW10ge1xuICAgIGNvbnN0IG1hdGVyaWFsczogTWF0ZXJpYWxbXSA9IFtdO1xuICAgIGZvciAoY29uc3QgbWF0ZXJpYWwgb2YgdGhpcy5fX2NvbXBvbmVudE1hdGVyaWFscy52YWx1ZXMoKSkge1xuICAgICAgbWF0ZXJpYWxzLnB1c2gobWF0ZXJpYWwpO1xuICAgIH1cbiAgICBjb25zdCBsZWdhY3lNYXRlcmlhbCA9IHRoaXMuZ2V0TGVnYWN5TWF0ZXJpYWwoKTtcbiAgICBpZiAobGVnYWN5TWF0ZXJpYWwgIT0gbnVsbCkge1xuICAgICAgbWF0ZXJpYWxzLnB1c2gobGVnYWN5TWF0ZXJpYWwpO1xuICAgIH1cbiAgICByZXR1cm4gbWF0ZXJpYWxzO1xuICB9XG5cbiAgLyoqXG4gICAqIFdoZXRoZXIgYSByYXltYXJjaGluZyBtYXRlcmlhbCBzaGFkZXMgd2l0aCB0cmFuc21pc3Npb24sIHdoaWNoIG1lYW5zIGl0XG4gICAqIHNhbXBsZXMgdGhlIHNjZW5lIGNvbG9yIGJlaGluZCB0aGUgU0RGLlxuICAgKlxuICAgKiBPbmx5IHRoZW4gZG9lcyB0aGUgcmF5bWFyY2hpbmcgZXhwcmVzc2lvbiBoYXZlIHRvIHJ1biBhZnRlciB0aGUgb3BhcXVlXG4gICAqIGV4cHJlc3Npb25zLiBXaXRob3V0IHRyYW5zbWlzc2lvbiBpdCBrZWVwcyBpdHMgbGVnYWN5IHBvc2l0aW9uIGJlZm9yZSB0aGVtLFxuICAgKiBzbyBibGVuZGVkIG1lc2hlcyB0aGF0IGFyZSBkcmF3biBpbiB0aGUgb3BhcXVlIGV4cHJlc3Npb24gKHRoZSBwaXBlbGluZSBtYXkgYmVcbiAgICogY29uZmlndXJlZCB3aXRoIGlzVHJhbnNtaXNzaW9uOiBmYWxzZSkga2VlcCBibGVuZGluZyBvdmVyIHRoZSBTREYuXG4gICAqL1xuICBpc1RyYW5zbWlzc2lvbkVuYWJsZWQoKSB7XG4gICAgcmV0dXJuIHRoaXMuZ2V0QWxsTWF0ZXJpYWxzKCkuc29tZShtYXRlcmlhbCA9PiBtYXRlcmlhbC5pc1NoYWRlckRlZmluZSgnUk5fVVNFX1RSQU5TTUlTU0lPTicpKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBCdWlsZHMgdGhlIHJheW1hcmNoaW5nIGV4cHJlc3Npb24gZnJvbSB0aGUgY3VycmVudCBtYXRlcmlhbHMuXG4gICAqXG4gICAqIFdpdGggcGVyLWNvbXBvbmVudCBtYXRlcmlhbHMsIHRoZSBleHByZXNzaW9uIGNvbnRhaW5zIG9uZSBidWZmZXItbGVzcyBwYXNzIHBlclxuICAgKiBjb21wb25lbnQgKGNvbXBvbmVudCBTSUQgb3JkZXIpLCBjb21wb3NpdGVkIGJ5IHRoZSBkZXB0aCB0ZXN0LiBPdGhlcndpc2UgdGhlXG4gICAqIGxlZ2FjeSBtZXJnZWQgcGFzcyBpcyB1c2VkLiBUaGUgZXhwcmVzc2lvbiBpcyBlbXB0eSB3aGlsZSBubyByYXltYXJjaGluZyBtYXRlcmlhbFxuICAgKiBpcyBhc3NpZ25lZC5cbiAgICovXG4gIGJ1aWxkRXhwcmVzc2lvbigpOiBFeHByZXNzaW9uIHtcbiAgICBjb25zdCBleHByZXNzaW9uID0gbmV3IEV4cHJlc3Npb24oKTtcbiAgICBleHByZXNzaW9uLnRyeVRvU2V0VW5pcXVlTmFtZSgnUmF5bWFyY2hpbmcnLCB0cnVlKTtcbiAgICBjb25zdCBjb21wb25lbnRQYXNzZXMgPSB0aGlzLl9fZ2V0Q29tcG9uZW50UGFzc2VzKCk7XG4gICAgaWYgKGNvbXBvbmVudFBhc3Nlcy5sZW5ndGggPiAwKSB7XG4gICAgICBleHByZXNzaW9uLmFkZFJlbmRlclBhc3Nlcyhjb21wb25lbnRQYXNzZXMpO1xuICAgIH0gZWxzZSBpZiAodGhpcy5fX2xlZ2FjeVJlbmRlclBhc3MgIT0gbnVsbCAmJiB0aGlzLl9fbGVnYWN5UmVuZGVyUGFzcy5tYXRlcmlhbCAhPSBudWxsKSB7XG4gICAgICBleHByZXNzaW9uLmFkZFJlbmRlclBhc3NlcyhbdGhpcy5fX2xlZ2FjeVJlbmRlclBhc3NdKTtcbiAgICB9XG4gICAgdGhpcy5fX2V4cHJlc3Npb24gPSBleHByZXNzaW9uO1xuICAgIHJldHVybiBleHByZXNzaW9uO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgb3IgdXBkYXRlcyB0aGUgYnVmZmVyLWxlc3MgcmVuZGVyIHBhc3Mgb2YgZWFjaCBjb21wb25lbnQgdGhhdCBvd25zIGFcbiAgICogcmF5bWFyY2hpbmcgbWF0ZXJpYWwsIGluIGNvbXBvbmVudCBTSUQgb3JkZXIuIENvbXBvbmVudHMgd2l0aG91dCBhIG1hdGVyaWFsIGFyZVxuICAgKiBza2lwcGVkLCBhbmQgc3RhbGUgcGFzc2VzIGFyZSBkcm9wcGVkLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldENvbXBvbmVudFBhc3NlcygpOiBSZW5kZXJQYXNzW10ge1xuICAgIGNvbnN0IHBhc3NlczogUmVuZGVyUGFzc1tdID0gW107XG4gICAgY29uc3QgZXhpc3RpbmdDb21wb25lbnRTaWRzID0gbmV3IFNldDxudW1iZXI+KCk7XG4gICAgdGhpcy5fX2ZpcnN0Q29tcG9uZW50UGFzc1NJRCA9IC0xO1xuICAgIGlmICh0aGlzLl9fY29tcG9uZW50TWF0ZXJpYWxzLnNpemUgPiAwKSB7XG4gICAgICBmb3IgKGNvbnN0IGNvbXBvbmVudCBvZiB0aGlzLl9fZ2V0U29ydGVkQ29tcG9uZW50cygpKSB7XG4gICAgICAgIGNvbnN0IGNvbXBvbmVudFNJRCA9IGNvbXBvbmVudC5jb21wb25lbnRTSUQ7XG4gICAgICAgIGNvbnN0IG1hdGVyaWFsID0gdGhpcy5fX2NvbXBvbmVudE1hdGVyaWFscy5nZXQoY29tcG9uZW50U0lEKTtcbiAgICAgICAgaWYgKG1hdGVyaWFsID09IG51bGwpIHtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgICBleGlzdGluZ0NvbXBvbmVudFNpZHMuYWRkKGNvbXBvbmVudFNJRCk7XG4gICAgICAgIGxldCByZW5kZXJQYXNzID0gdGhpcy5fX2NvbXBvbmVudFBhc3Nlcy5nZXQoY29tcG9uZW50U0lEKTtcbiAgICAgICAgaWYgKHJlbmRlclBhc3MgPT0gbnVsbCkge1xuICAgICAgICAgIHJlbmRlclBhc3MgPSBuZXcgUmVuZGVyUGFzcyh0aGlzLl9fZW5naW5lKTtcbiAgICAgICAgICByZW5kZXJQYXNzLnRvQ2xlYXJEZXB0aEJ1ZmZlciA9IGZhbHNlO1xuICAgICAgICAgIHJlbmRlclBhc3MuaXNEZXB0aFRlc3QgPSB0cnVlO1xuICAgICAgICAgIHJlbmRlclBhc3MuZW52aXJvbm1lbnQgPSB0aGlzLl9faG9zdC5nZXRFbnZpcm9ubWVudCgpO1xuICAgICAgICAgIHJlbmRlclBhc3Muc2V0UHJlUmVuZGVyRnVuY3Rpb24oKCkgPT4gdGhpcy5fX3ByZXBhcmVDb21wb25lbnRQYXNzKGNvbXBvbmVudFNJRCkpO1xuICAgICAgICAgIHJlbmRlclBhc3MudHJ5VG9TZXRVbmlxdWVOYW1lKGBSYXltYXJjaGluZ18ke2NvbXBvbmVudFNJRH1gLCB0cnVlKTtcbiAgICAgICAgICB0aGlzLl9fY29tcG9uZW50UGFzc2VzLnNldChjb21wb25lbnRTSUQsIHJlbmRlclBhc3MpO1xuICAgICAgICB9XG4gICAgICAgIHJlbmRlclBhc3Muc2V0QnVmZmVyTGVzc0Z1bGxTY3JlZW5SZW5kZXJpbmcobWF0ZXJpYWwpO1xuICAgICAgICB0aGlzLl9faG9zdC5jb25maWd1cmVQYXNzVGFyZ2V0cyhyZW5kZXJQYXNzKTtcbiAgICAgICAgaWYgKHBhc3Nlcy5sZW5ndGggPT09IDApIHtcbiAgICAgICAgICB0aGlzLl9fZmlyc3RDb21wb25lbnRQYXNzU0lEID0gY29tcG9uZW50U0lEO1xuICAgICAgICB9XG4gICAgICAgIHBhc3Nlcy5wdXNoKHJlbmRlclBhc3MpO1xuICAgICAgfVxuICAgIH1cbiAgICBmb3IgKGNvbnN0IGNvbXBvbmVudFNJRCBvZiBbLi4udGhpcy5fX2NvbXBvbmVudFBhc3Nlcy5rZXlzKCldKSB7XG4gICAgICBpZiAoIWV4aXN0aW5nQ29tcG9uZW50U2lkcy5oYXMoY29tcG9uZW50U0lEKSkge1xuICAgICAgICB0aGlzLl9fY29tcG9uZW50UGFzc2VzLmRlbGV0ZShjb21wb25lbnRTSUQpO1xuICAgICAgfVxuICAgIH1cbiAgICAvLyBEcm9wIG1hdGVyaWFscyB3aG9zZSBjb21wb25lbnRzIHdlcmUgcmVtb3ZlZCBzbyB0aGV5IG5laXRoZXIgcmVuZGVyIG5vciByZWNlaXZlXG4gICAgLy8gcGVyLWZyYW1lIHVwZGF0ZXMgdGhyb3VnaCB0aGUgc2hhcmVkIG1hdGVyaWFsIGhlbHBlcnMuXG4gICAgZm9yIChjb25zdCBjb21wb25lbnRTSUQgb2YgWy4uLnRoaXMuX19jb21wb25lbnRNYXRlcmlhbHMua2V5cygpXSkge1xuICAgICAgaWYgKFxuICAgICAgICAhZXhpc3RpbmdDb21wb25lbnRTaWRzLmhhcyhjb21wb25lbnRTSUQpICYmXG4gICAgICAgIHRoaXMuX19lbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnQoUmF5bWFyY2hpbmdDb21wb25lbnQsIGNvbXBvbmVudFNJRCkgPT0gbnVsbFxuICAgICAgKSB7XG4gICAgICAgIHRoaXMuX19jb21wb25lbnRNYXRlcmlhbHMuZGVsZXRlKGNvbXBvbmVudFNJRCk7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiBwYXNzZXM7XG4gIH1cblxuICAvKipcbiAgICogUGVyLWZyYW1lIHNldHVwIG9mIG9uZSBjb21wb25lbnQncyByYXltYXJjaGluZyBwYXNzOiBpdHMgd29ybGQgbWF0cml4LCB0aGUgd29ybGRcbiAgICogQUFCQiB1c2VkIGZvciByYXkgaW50ZXJ2YWwgY2xpcHBpbmcsIGFuZCB0aGUgc2Npc3NvciByZWN0YW5nbGUgb24gdGhlIHNjcmVlbi5cbiAgICpcbiAgICogVGhlIHdvcmxkIG1hdHJpeCBhbmQgdGhlIEFBQkIgYXJlIHNhbXBsZWQgdG9nZXRoZXIgc28gdGhlIGNsaXAgaW50ZXJ2YWwgbWF0Y2hlc1xuICAgKiB0aGUgdHJhbnNmb3JtIHRoZSBzaGFkZXIgdXNlcywgaW5jbHVkaW5nIG9uIGJhY2tlbmRzIHRoYXQgdXBsb2FkIG1hdGVyaWFsIHZhbHVlc1xuICAgKiBvbmUgZnJhbWUgbGF0ZXIuXG4gICAqXG4gICAqIEBwYXJhbSBjb21wb25lbnRTSUQgLSBUaGUgU0lEIG9mIHRoZSBjb21wb25lbnQgcmVuZGVyZWQgYnkgdGhlIHBhc3NcbiAgICovXG4gIHByaXZhdGUgX19wcmVwYXJlQ29tcG9uZW50UGFzcyhjb21wb25lbnRTSUQ6IG51bWJlcikge1xuICAgIGlmIChjb21wb25lbnRTSUQgPT09IHRoaXMuX19maXJzdENvbXBvbmVudFBhc3NTSUQpIHtcbiAgICAgIC8vIFRoZSBzaGFyZWQgbWF0ZXJpYWwgc2V0dXAgKGJhY2sgYnVmZmVyIGJpbmRpbmcpIG9ubHkgaGFzIHRvIHJ1biBvbmNlIHBlclxuICAgICAgLy8gZnJhbWUsIGJlZm9yZSB0aGUgZmlyc3QgcmF5bWFyY2hpbmcgcGFzcy4gVGhlIElCTCBjb21lcyBmcm9tIHRoZSBlbnZpcm9ubWVudCBvZiB0aGUgcGFzcy5cbiAgICAgIHRoaXMuX19hcHBseUJhY2tCdWZmZXJUZXh0dXJlKCk7XG4gICAgfVxuICAgIGNvbnN0IG1hdGVyaWFsID0gdGhpcy5fX2NvbXBvbmVudE1hdGVyaWFscy5nZXQoY29tcG9uZW50U0lEKTtcbiAgICBjb25zdCBjb21wb25lbnQgPSB0aGlzLl9fZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50KFJheW1hcmNoaW5nQ29tcG9uZW50LCBjb21wb25lbnRTSUQpIGFzXG4gICAgICB8IFJheW1hcmNoaW5nQ29tcG9uZW50XG4gICAgICB8IHVuZGVmaW5lZDtcbiAgICBjb25zdCBzY2VuZUdyYXBoID0gY29tcG9uZW50Py5lbnRpdHkudHJ5VG9HZXRTY2VuZUdyYXBoKCk7XG4gICAgaWYgKG1hdGVyaWFsID09IG51bGwgfHwgY29tcG9uZW50ID09IG51bGwgfHwgc2NlbmVHcmFwaCA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHNldFBhcmFtQnlOYW1lKG1hdGVyaWFsLCBSQVlNQVJDSElOR19DT01QT05FTlRfV09STERfTUFUUklYX1NFTUFOVElDLCBzY2VuZUdyYXBoLm1hdHJpeElubmVyKTtcbiAgICBjb25zdCBhYWJiID0gdGhpcy5fZ2V0Q2FjaGVkQWFiYihjb21wb25lbnQpO1xuICAgIHNldFBhcmFtQnlOYW1lKG1hdGVyaWFsLCAncmF5bWFyY2hBYWJiTWluJywgYWFiYj8ubWluID8/IFJBWU1BUkNISU5HX1VOQk9VTkRFRF9BQUJCX01JTik7XG4gICAgc2V0UGFyYW1CeU5hbWUobWF0ZXJpYWwsICdyYXltYXJjaEFhYmJNYXgnLCBhYWJiPy5tYXggPz8gUkFZTUFSQ0hJTkdfVU5CT1VOREVEX0FBQkJfTUFYKTtcbiAgICB0aGlzLl9fY29tcG9uZW50UGFzc2VzLmdldChjb21wb25lbnRTSUQpPy5zZXRTY2lzc29yUmVjdCh0aGlzLl9jYWxjU2Npc3NvclJlY3QoYWFiYikpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJldHVybnMgdGhlIGNvbnNlcnZhdGl2ZSB3b3JsZCBBQUJCIG9mIGEgY29tcG9uZW50J3MgU0RGLCBjYWNoaW5nIGl0IHVudGlsIHRoZVxuICAgKiBjb21wb25lbnQncyBBQUJCIHZlcnNpb24gb3Igd29ybGQgbWF0cml4IGNoYW5nZXMuXG4gICAqXG4gICAqIEBwYXJhbSBjb21wb25lbnQgLSBUaGUgU0RGIGNvbXBvbmVudFxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9nZXRDYWNoZWRBYWJiKGNvbXBvbmVudDogUmF5bWFyY2hpbmdDb21wb25lbnQpOiBSYXltYXJjaGluZ0FhYmIgfCBudWxsIHtcbiAgICBjb25zdCBzY2VuZUdyYXBoID0gY29tcG9uZW50LmVudGl0eS50cnlUb0dldFNjZW5lR3JhcGgoKTtcbiAgICBpZiAoc2NlbmVHcmFwaCA9PSBudWxsKSB7XG4gICAgICByZXR1cm4gbnVsbDtcbiAgICB9XG4gICAgY29uc3QgbWF0cml4ID0gc2NlbmVHcmFwaC5tYXRyaXhJbm5lcjtcbiAgICBjb25zdCBlbGVtZW50cyA9IFtcbiAgICAgIG1hdHJpeC5tMDAsXG4gICAgICBtYXRyaXgubTAxLFxuICAgICAgbWF0cml4Lm0wMixcbiAgICAgIG1hdHJpeC5tMDMsXG4gICAgICBtYXRyaXgubTEwLFxuICAgICAgbWF0cml4Lm0xMSxcbiAgICAgIG1hdHJpeC5tMTIsXG4gICAgICBtYXRyaXgubTEzLFxuICAgICAgbWF0cml4Lm0yMCxcbiAgICAgIG1hdHJpeC5tMjEsXG4gICAgICBtYXRyaXgubTIyLFxuICAgICAgbWF0cml4Lm0yMyxcbiAgICAgIG1hdHJpeC5tMzAsXG4gICAgICBtYXRyaXgubTMxLFxuICAgICAgbWF0cml4Lm0zMixcbiAgICAgIG1hdHJpeC5tMzMsXG4gICAgXTtcbiAgICBjb25zdCBhYWJiVmVyc2lvbiA9IFJheW1hcmNoaW5nQ29tcG9uZW50LmdldEFBQkJWZXJzaW9uKHRoaXMuX19lbmdpbmUpO1xuICAgIGNvbnN0IGNhY2hlS2V5ID0gY29tcG9uZW50LmNvbXBvbmVudFNJRDtcbiAgICBjb25zdCBjYWNoZWQgPSB0aGlzLl9fYWFiYkNhY2hlLmdldChjYWNoZUtleSk7XG4gICAgaWYgKFxuICAgICAgY2FjaGVkICE9IG51bGwgJiZcbiAgICAgIGNhY2hlZC5hYWJiVmVyc2lvbiA9PT0gYWFiYlZlcnNpb24gJiZcbiAgICAgIGNhY2hlZC5tYXRyaXgubGVuZ3RoID09PSBlbGVtZW50cy5sZW5ndGggJiZcbiAgICAgIGNhY2hlZC5tYXRyaXguZXZlcnkoKHZhbHVlLCBpbmRleCkgPT4gdmFsdWUgPT09IGVsZW1lbnRzW2luZGV4XSlcbiAgICApIHtcbiAgICAgIHJldHVybiBjYWNoZWQuYWFiYjtcbiAgICB9XG5cbiAgICBjb25zdCBhYWJiID0gY29tcG9uZW50LmNhbGNXb3JsZEFBQkIoKTtcbiAgICBpZiAoYWFiYiA9PSBudWxsKSB7XG4gICAgICB0aGlzLl9fYWFiYkNhY2hlLmRlbGV0ZShjYWNoZUtleSk7XG4gICAgICByZXR1cm4gbnVsbDtcbiAgICB9XG4gICAgY29uc3QgcmVzdWx0ID0ge1xuICAgICAgbWluOiBWZWN0b3IzLmZyb21Db3B5MyhhYWJiLm1pblBvaW50LngsIGFhYmIubWluUG9pbnQueSwgYWFiYi5taW5Qb2ludC56KSxcbiAgICAgIG1heDogVmVjdG9yMy5mcm9tQ29weTMoYWFiYi5tYXhQb2ludC54LCBhYWJiLm1heFBvaW50LnksIGFhYmIubWF4UG9pbnQueiksXG4gICAgfTtcbiAgICB0aGlzLl9fYWFiYkNhY2hlLnNldChjYWNoZUtleSwgeyBhYWJiVmVyc2lvbiwgbWF0cml4OiBlbGVtZW50cywgYWFiYjogcmVzdWx0IH0pO1xuICAgIHJldHVybiByZXN1bHQ7XG4gIH1cblxuICAvKipcbiAgICogUHJvamVjdHMgYSB3b3JsZCBBQUJCIHRvIGEgc2NyZWVuLXNwYWNlIHNjaXNzb3IgcmVjdGFuZ2xlLlxuICAgKlxuICAgKiBSZXR1cm5zIHVuZGVmaW5lZCAocmVuZGVyIHRoZSB3aG9sZSB0YXJnZXQpIHdoZW4gdGhlIGJvdW5kcyBhcmUgdW5ib3VuZGVkIG9yXG4gICAqIHdoZW4gYW55IGNvcm5lciBpcyBiZWhpbmQgdGhlIGNhbWVyYSwgd2hlcmUgYSBuYWl2ZSBwcm9qZWN0aW9uIGlzIGludmFsaWQuXG4gICAqXG4gICAqIEBwYXJhbSBhYWJiIC0gVGhlIHdvcmxkIEFBQkIgb2YgdGhlIFNERlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9jYWxjU2Npc3NvclJlY3QoYWFiYjogUmF5bWFyY2hpbmdBYWJiIHwgbnVsbCkge1xuICAgIGNvbnN0IHsgd2lkdGg6IHRhcmdldFdpZHRoLCBoZWlnaHQ6IHRhcmdldEhlaWdodCB9ID0gdGhpcy5fX2hvc3QuZ2V0UmVuZGVyVGFyZ2V0U2l6ZSgpO1xuICAgIGlmIChhYWJiID09IG51bGwgfHwgdGFyZ2V0V2lkdGggPD0gMCB8fCB0YXJnZXRIZWlnaHQgPD0gMCkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgY29uc3QgY2FtZXJhID0gdGhpcy5fX2VuZ2luZS5jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudChcbiAgICAgIENhbWVyYUNvbXBvbmVudCxcbiAgICAgIENhbWVyYUNvbXBvbmVudC5nZXRDdXJyZW50KHRoaXMuX19lbmdpbmUpXG4gICAgKSBhcyBDYW1lcmFDb21wb25lbnQgfCB1bmRlZmluZWQ7XG4gICAgaWYgKGNhbWVyYSA9PSBudWxsKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICBjb25zdCB2aWV3UHJvamVjdGlvbiA9IGNhbWVyYS52aWV3UHJvamVjdGlvbk1hdHJpeDtcbiAgICBsZXQgbWluWCA9IE51bWJlci5QT1NJVElWRV9JTkZJTklUWTtcbiAgICBsZXQgbWluWSA9IE51bWJlci5QT1NJVElWRV9JTkZJTklUWTtcbiAgICBsZXQgbWF4WCA9IE51bWJlci5ORUdBVElWRV9JTkZJTklUWTtcbiAgICBsZXQgbWF4WSA9IE51bWJlci5ORUdBVElWRV9JTkZJTklUWTtcbiAgICBmb3IgKGxldCBjb3JuZXIgPSAwOyBjb3JuZXIgPCA4OyBjb3JuZXIrKykge1xuICAgICAgY29uc3QgeCA9IChjb3JuZXIgJiAxKSA9PT0gMCA/IGFhYmIubWluLnggOiBhYWJiLm1heC54O1xuICAgICAgY29uc3QgeSA9IChjb3JuZXIgJiAyKSA9PT0gMCA/IGFhYmIubWluLnkgOiBhYWJiLm1heC55O1xuICAgICAgY29uc3QgeiA9IChjb3JuZXIgJiA0KSA9PT0gMCA/IGFhYmIubWluLnogOiBhYWJiLm1heC56O1xuICAgICAgY29uc3QgY2xpcCA9IHZpZXdQcm9qZWN0aW9uLm11bHRpcGx5VmVjdG9yKFZlY3RvcjQuZnJvbUNvcHk0KHgsIHksIHosIDEpKTtcbiAgICAgIGlmIChjbGlwLncgPD0gMCkge1xuICAgICAgICAvLyBBbnkgY29ybmVyIGJlaGluZCB0aGUgY2FtZXJhIG1ha2VzIHRoZSBzY3JlZW4gcHJvamVjdGlvbiB1bnJlbGlhYmxlLlxuICAgICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgICAgfVxuICAgICAgY29uc3QgbmRjWCA9IGNsaXAueCAvIGNsaXAudztcbiAgICAgIGNvbnN0IG5kY1kgPSBjbGlwLnkgLyBjbGlwLnc7XG4gICAgICBjb25zdCBwaXhlbFggPSAobmRjWCAqIDAuNSArIDAuNSkgKiB0YXJnZXRXaWR0aDtcbiAgICAgIGNvbnN0IHBpeGVsWSA9ICgtbmRjWSAqIDAuNSArIDAuNSkgKiB0YXJnZXRIZWlnaHQ7XG4gICAgICBtaW5YID0gTWF0aC5taW4obWluWCwgcGl4ZWxYKTtcbiAgICAgIG1pblkgPSBNYXRoLm1pbihtaW5ZLCBwaXhlbFkpO1xuICAgICAgbWF4WCA9IE1hdGgubWF4KG1heFgsIHBpeGVsWCk7XG4gICAgICBtYXhZID0gTWF0aC5tYXgobWF4WSwgcGl4ZWxZKTtcbiAgICB9XG4gICAgLy8gQSBzbWFsbCBtYXJnaW4gY292ZXJzIGZsb2F0aW5nIHBvaW50IGVycm9yIGF0IHRoZSBTREYncyBzaWxob3VldHRlLlxuICAgIGNvbnN0IG1hcmdpbiA9IDI7XG4gICAgY29uc3QgeCA9IE1hdGgubWF4KDAsIE1hdGguZmxvb3IobWluWCkgLSBtYXJnaW4pO1xuICAgIGNvbnN0IHkgPSBNYXRoLm1heCgwLCBNYXRoLmZsb29yKG1pblkpIC0gbWFyZ2luKTtcbiAgICBjb25zdCByaWdodCA9IE1hdGgubWluKHRhcmdldFdpZHRoLCBNYXRoLmNlaWwobWF4WCkgKyBtYXJnaW4pO1xuICAgIGNvbnN0IGJvdHRvbSA9IE1hdGgubWluKHRhcmdldEhlaWdodCwgTWF0aC5jZWlsKG1heFkpICsgbWFyZ2luKTtcbiAgICBjb25zdCB3aWR0aCA9IHJpZ2h0IC0geDtcbiAgICBjb25zdCBoZWlnaHQgPSBib3R0b20gLSB5O1xuICAgIGlmICh3aWR0aCA8PSAwIHx8IGhlaWdodCA8PSAwKSB7XG4gICAgICAvLyBUaGUgU0RGIGlzIG9mZi1zY3JlZW46IGtlZXAgYSAxeDEgc2Npc3NvciBzbyB0aGUgcGFzcyBzaGFkZXMgb25lIHBpeGVsLlxuICAgICAgcmV0dXJuIHsgeDogMCwgeTogMCwgd2lkdGg6IDEsIGhlaWdodDogMSB9O1xuICAgIH1cbiAgICBpZiAoeCA9PT0gMCAmJiB5ID09PSAwICYmIHdpZHRoID09PSB0YXJnZXRXaWR0aCAmJiBoZWlnaHQgPT09IHRhcmdldEhlaWdodCkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgcmV0dXJuIHsgeCwgeSwgd2lkdGgsIGhlaWdodCB9O1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSByYXltYXJjaGluZyBjb21wb25lbnRzIGluIGEgZGV0ZXJtaW5pc3RpYyAoY29tcG9uZW50IFNJRCkgb3JkZXIuXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0U29ydGVkQ29tcG9uZW50cygpOiBSYXltYXJjaGluZ0NvbXBvbmVudFtdIHtcbiAgICBjb25zdCBjb21wb25lbnRzID0gKFxuICAgICAgdGhpcy5fX2VuZ2luZS5jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudHNXaXRoVHlwZShSYXltYXJjaGluZ0NvbXBvbmVudCkgYXMgUmF5bWFyY2hpbmdDb21wb25lbnRbXVxuICAgICkuc2xpY2UoKTtcbiAgICBjb21wb25lbnRzLnNvcnQoKGEsIGIpID0+IGEuY29tcG9uZW50U0lEIC0gYi5jb21wb25lbnRTSUQpO1xuICAgIHJldHVybiBjb21wb25lbnRzO1xuICB9XG5cbiAgLyoqXG4gICAqIEJpbmRzIHRoZSByZXNvbHZlZCBzY2VuZSBjb2xvciB0byBldmVyeSByYXltYXJjaGluZyBtYXRlcmlhbCBmb3IgdHJhbnNtaXNzaW9uLlxuICAgKlxuICAgKiBUaGlzIGlzIHRoZSBzYW1lIHJlZmVyZW5jZSB0ZXh0dXJlIHRoZSB0cmFuc21pc3Npb24gbWF0ZXJpYWxzIG9mIHRoZSB0cmFuc3BhcmVudFxuICAgKiBwYXNzIHNhbXBsZS4gVGhlIHJheW1hcmNoaW5nIGV4cHJlc3Npb24gaXMgcmVuZGVyZWQgYWZ0ZXIgdGhlIG9wYXF1ZSBleHByZXNzaW9ucyxcbiAgICogc28gdGhlIHRleHR1cmUgaG9sZHMgdGhlIGN1cnJlbnQgZnJhbWUuIE1hdGVyaWFscyB3aXRob3V0IHRoZSBzZW1hbnRpYyBpZ25vcmUgdGhlXG4gICAqIGNhbGwsIGFuZCBhbiBpZGVudGljYWwgYmluZGluZyBpcyBhIG5vLW9wLCBzbyB0aGlzIGlzIHNhZmUgdG8gcnVuIGV2ZXJ5IGZyYW1lLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2FwcGx5QmFja0J1ZmZlclRleHR1cmUoKSB7XG4gICAgY29uc3QgYmFja0J1ZmZlciA9IHRoaXMuX19ob3N0LmdldEJhY2tCdWZmZXIoKTtcbiAgICBpZiAoYmFja0J1ZmZlciA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGZvciAoY29uc3QgbWF0ZXJpYWwgb2YgdGhpcy5nZXRBbGxNYXRlcmlhbHMoKSkge1xuICAgICAgc2V0UGFyYW1CeU5hbWUobWF0ZXJpYWwsIFNoYWRlclNlbWFudGljcy5CYWNrQnVmZmVyVGV4dHVyZS5zdHIsIHtcbiAgICAgICAgdGV4dHVyZTogYmFja0J1ZmZlci50ZXh0dXJlLFxuICAgICAgICBzYW1wbGVyOiBiYWNrQnVmZmVyLnNhbXBsZXIsXG4gICAgICB9KTtcbiAgICB9XG4gIH1cblxuICAvKiogSW1wbGVtZW50cyB7QGxpbmsgRm9yd2FyZFJlbmRlclBpcGVsaW5lLnJlZnJlc2hSYXltYXJjaGluZ1NoYWRvd01hdGVyaWFsfS4gKi9cbiAgcmVmcmVzaFNoYWRvd01hdGVyaWFscygpIHtcbiAgICBjb25zdCBwcmV2aW91c1JlZ3VsYXIgPSB0aGlzLl9fc2hhZG93UmVndWxhck1hdGVyaWFsO1xuICAgIGNvbnN0IHByZXZpb3VzQ29tcG9uZW50UmVndWxhciA9IG5ldyBNYXAodGhpcy5fX2NvbXBvbmVudFNoYWRvd1JlZ3VsYXJNYXRlcmlhbHMpO1xuICAgIHRoaXMuX19zaGFkb3dKc29uID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19zaGFkb3dSZWd1bGFyTWF0ZXJpYWwgPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX3NoYWRvd1BvaW50U2xvdHMuY2xlYXIoKTtcbiAgICB0aGlzLl9fY29tcG9uZW50U2hhZG93UmVndWxhck1hdGVyaWFscy5jbGVhcigpO1xuICAgIHRoaXMuX19jb21wb25lbnRTaGFkb3dQb2ludFNsb3RzLmNsZWFyKCk7XG4gICAgdGhpcy5fX2lzQ29tcG9uZW50U2hhZG93TW9kZSA9IHRoaXMuX19jb21wb25lbnRNYXRlcmlhbHMuc2l6ZSA+IDA7XG5cbiAgICBjb25zdCBzaGFkb3dTeXN0ZW0gPSB0aGlzLl9faG9zdC5nZXRTaGFkb3dTeXN0ZW0oKTtcbiAgICBpZiAoc2hhZG93U3lzdGVtID09IG51bGwgfHwgdGhpcy5fX2VuZ2luZS5jb25maWcubWF4TGlnaHROdW1iZXIgPD0gMCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGlmICh0aGlzLl9faXNDb21wb25lbnRTaGFkb3dNb2RlKSB7XG4gICAgICAvLyBPbmUgcmVndWxhciBjYXN0ZXIgbWF0ZXJpYWwgcGVyIGNhc3RTaGFkb3cgY29tcG9uZW50IHRoYXQgaGFzIGEgdmlzaWJsZVxuICAgICAgLy8gbWF0ZXJpYWwuIFBhcmFib2xvaWQgcGFpcnMgYXJlIGNyZWF0ZWQgbGF6aWx5IHBlciBzaGFkb3cgc2xvdC5cbiAgICAgIGZvciAoY29uc3QgY29tcG9uZW50IG9mIHRoaXMuX19nZXRTb3J0ZWRDb21wb25lbnRzKCkpIHtcbiAgICAgICAgY29uc3QgY29tcG9uZW50U0lEID0gY29tcG9uZW50LmNvbXBvbmVudFNJRDtcbiAgICAgICAgaWYgKCFjb21wb25lbnQuY2FzdFNoYWRvdyB8fCAhdGhpcy5fX2NvbXBvbmVudE1hdGVyaWFscy5oYXMoY29tcG9uZW50U0lEKSkge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IG1hdGVyaWFsID0gY3JlYXRlTm9kZUJhc2VkUmF5bWFyY2hpbmdDb21wb25lbnRTaGFkb3dNYXRlcmlhbChcbiAgICAgICAgICB0aGlzLl9fZW5naW5lLFxuICAgICAgICAgIGNvbXBvbmVudCxcbiAgICAgICAgICAncmVndWxhcicsXG4gICAgICAgICAgcHJldmlvdXNDb21wb25lbnRSZWd1bGFyLmdldChjb21wb25lbnRTSUQpXG4gICAgICAgICk7XG4gICAgICAgIGlmIChtYXRlcmlhbCAhPSBudWxsKSB7XG4gICAgICAgICAgdGhpcy5fX2NvbXBvbmVudFNoYWRvd1JlZ3VsYXJNYXRlcmlhbHMuc2V0KGNvbXBvbmVudFNJRCwgbWF0ZXJpYWwpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfSBlbHNlIHtcbiAgICAgIGNvbnN0IGNhc3RTaGFkb3dKc29uID0gY29sbGVjdFJybkpzb24odGhpcy5fX2VuZ2luZSwgeyBjYXN0U2hhZG93T25seTogdHJ1ZSB9KTtcbiAgICAgIGlmIChjYXN0U2hhZG93SnNvbi5ub2Rlcy5sZW5ndGggPiAwKSB7XG4gICAgICAgIGNvbnN0IGpzb24gPSBjYXN0U2hhZG93SnNvbiBhcyB1bmtub3duIGFzIFNoYWRlck5vZGVKc29uO1xuICAgICAgICB0aGlzLl9fc2hhZG93SnNvbiA9IGpzb247XG4gICAgICAgIHRoaXMuX19zaGFkb3dSZWd1bGFyTWF0ZXJpYWwgPSBjcmVhdGVOb2RlQmFzZWRSYXltYXJjaGluZ1NoYWRvd01hdGVyaWFsKFxuICAgICAgICAgIHRoaXMuX19lbmdpbmUsXG4gICAgICAgICAganNvbixcbiAgICAgICAgICAncmVndWxhcicsXG4gICAgICAgICAgcHJldmlvdXNSZWd1bGFyXG4gICAgICAgICk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgc2hhZG93U3lzdGVtLmludmFsaWRhdGVTaGFkb3dWb2x1bWVGaXR0aW5nKCk7XG4gICAgc2hhZG93U3lzdGVtLnNldE5lZWRzUmVmcmVzaCgpO1xuICB9XG5cbiAgLyoqIEltcGxlbWVudHMge0BsaW5rIEZvcndhcmRSZW5kZXJQaXBlbGluZS5nZXRSYXltYXJjaGluZ1NoYWRvd01hdGVyaWFsfS4gKi9cbiAgZ2V0U2hhZG93TWF0ZXJpYWwoKTogTWF0ZXJpYWwgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fc2hhZG93UmVndWxhck1hdGVyaWFsO1xuICB9XG5cbiAgLyoqIEltcGxlbWVudHMge0BsaW5rIEZvcndhcmRSZW5kZXJQaXBlbGluZS5nZXRSYXltYXJjaGluZ0NvbXBvbmVudFNoYWRvd01hdGVyaWFsfS4gKi9cbiAgZ2V0Q29tcG9uZW50U2hhZG93TWF0ZXJpYWwoY29tcG9uZW50OiBSYXltYXJjaGluZ0NvbXBvbmVudCk6IE1hdGVyaWFsIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX2NvbXBvbmVudFNoYWRvd1JlZ3VsYXJNYXRlcmlhbHMuZ2V0KGNvbXBvbmVudC5jb21wb25lbnRTSUQpO1xuICB9XG5cbiAgLyoqXG4gICAqIFByb3ZpZGVyIG9mIHRoZSBTREYgc2hhZG93IGNhc3RlciBwYXNzZXMgaGFuZGVkIHRvIHRoZSBTaGFkb3dTeXN0ZW0uXG4gICAqL1xuICBnZXRTaGFkb3dQYXNzUHJvdmlkZXIoKTogUmF5bWFyY2hpbmdTaGFkb3dQYXNzUHJvdmlkZXIge1xuICAgIHJldHVybiB7XG4gICAgICBoYXNDYXN0ZXI6ICgpID0+XG4gICAgICAgIHRoaXMuX19pc0NvbXBvbmVudFNoYWRvd01vZGVcbiAgICAgICAgICA/IHRoaXMuX19jb21wb25lbnRTaGFkb3dSZWd1bGFyTWF0ZXJpYWxzLnNpemUgPiAwXG4gICAgICAgICAgOiB0aGlzLl9fc2hhZG93SnNvbiAhPSBudWxsICYmIHRoaXMuX19zaGFkb3dSZWd1bGFyTWF0ZXJpYWwgIT0gbnVsbCxcbiAgICAgIGNyZWF0ZVBhc3NlczogcGFyYW1zID0+IHRoaXMuX19jcmVhdGVTaGFkb3dQYXNzZXMocGFyYW1zKSxcbiAgICAgIHVwZGF0ZVBvaW50TGlnaHRGYXJQbGFuZTogKHNoYWRvd1Nsb3QsIGZhclBsYW5lKSA9PiB0aGlzLl9fdXBkYXRlU2hhZG93UG9pbnRGYXJQbGFuZShzaGFkb3dTbG90LCBmYXJQbGFuZSksXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHRoZSBwYXJhYm9sb2lkIHNoYWRvdyBjYXN0ZXIgbWF0ZXJpYWwgcGFpciBmb3IgYSBzaGFkb3cgc2xvdCwgY3JlYXRpbmcgaXQgb25cbiAgICogZmlyc3QgdXNlLiBBIHBhaXIgcGVyIHNsb3QgaXMgbmVlZGVkIGJlY2F1c2UgdGhlIGxpZ2h0IGluZGV4IGFuZCB0aGUgZmFyIHBsYW5lIGFyZVxuICAgKiBtYXRlcmlhbCBwYXJhbWV0ZXJzLCB3aGljaCBXZWJHUFUgdXBsb2FkcyBvbmNlIHBlciBmcmFtZS5cbiAgICovXG4gIHByaXZhdGUgX19nZXRTaGFkb3dQb2ludE1hdGVyaWFscyhcbiAgICBzaGFkb3dTbG90OiBudW1iZXIsXG4gICAgbGlnaHRDb21wb25lbnRTSUQ6IG51bWJlcixcbiAgICBmYXJQbGFuZTogbnVtYmVyXG4gICk6IHsgZnJvbnQ6IE1hdGVyaWFsOyBiYWNrOiBNYXRlcmlhbCB9IHwgdW5kZWZpbmVkIHtcbiAgICBsZXQgcGFpciA9IHRoaXMuX19zaGFkb3dQb2ludFNsb3RzLmdldChzaGFkb3dTbG90KTtcbiAgICBpZiAocGFpciA9PSBudWxsKSB7XG4gICAgICBjb25zdCBqc29uID0gdGhpcy5fX3NoYWRvd0pzb247XG4gICAgICBpZiAoanNvbiA9PSBudWxsKSB7XG4gICAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgICB9XG4gICAgICBjb25zdCBmcm9udCA9IGNyZWF0ZU5vZGVCYXNlZFJheW1hcmNoaW5nU2hhZG93TWF0ZXJpYWwodGhpcy5fX2VuZ2luZSwganNvbiwgJ3BhcmFib2xvaWRGcm9udCcpO1xuICAgICAgY29uc3QgYmFjayA9IGNyZWF0ZU5vZGVCYXNlZFJheW1hcmNoaW5nU2hhZG93TWF0ZXJpYWwodGhpcy5fX2VuZ2luZSwganNvbiwgJ3BhcmFib2xvaWRCYWNrJyk7XG4gICAgICBpZiAoZnJvbnQgPT0gbnVsbCB8fCBiYWNrID09IG51bGwpIHtcbiAgICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICAgIH1cbiAgICAgIHBhaXIgPSB7IGZyb250LCBiYWNrIH07XG4gICAgICB0aGlzLl9fc2hhZG93UG9pbnRTbG90cy5zZXQoc2hhZG93U2xvdCwgcGFpcik7XG4gICAgfVxuXG4gICAgLy8gQSBzbG90IGNhbiBiZSByZWFzc2lnbmVkIHRvIGFub3RoZXIgbGlnaHQsIHNvIGtlZXAgdGhlIGxpZ2h0IGluZGV4IGN1cnJlbnQuXG4gICAgY29uc3QgbGlnaHRJbmRleCA9IFNjYWxhci5mcm9tQ29weU51bWJlcihsaWdodENvbXBvbmVudFNJRCk7XG4gICAgc2V0UGFyYW1CeU5hbWUocGFpci5mcm9udCwgJ2xpZ2h0SW5kZXgnLCBsaWdodEluZGV4KTtcbiAgICBzZXRQYXJhbUJ5TmFtZShwYWlyLmJhY2ssICdsaWdodEluZGV4JywgbGlnaHRJbmRleCk7XG4gICAgdGhpcy5fX3NldFNoYWRvd1BvaW50RmFyUGxhbmUocGFpciwgZmFyUGxhbmUpO1xuICAgIHJldHVybiBwYWlyO1xuICB9XG5cbiAgcHJpdmF0ZSBfX3NldFNoYWRvd1BvaW50RmFyUGxhbmUocGFpcjogeyBmcm9udDogTWF0ZXJpYWw7IGJhY2s6IE1hdGVyaWFsIH0sIGZhclBsYW5lOiBudW1iZXIpIHtcbiAgICBjb25zdCB2YWx1ZSA9IFNjYWxhci5mcm9tQ29weU51bWJlcihmYXJQbGFuZSk7XG4gICAgc2V0UGFyYW1CeU5hbWUocGFpci5mcm9udCwgJ3NoYWRvd0ZhclBsYW5lJywgdmFsdWUpO1xuICAgIHNldFBhcmFtQnlOYW1lKHBhaXIuYmFjaywgJ3NoYWRvd0ZhclBsYW5lJywgdmFsdWUpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJldHVybnMgdGhlIHBhcmFib2xvaWQgY2FzdGVyIG1hdGVyaWFsIHBhaXIgb2Ygb25lIGNvbXBvbmVudCBmb3IgYSBzaGFkb3cgc2xvdCxcbiAgICogY3JlYXRpbmcgaXQgb24gZmlyc3QgdXNlLlxuICAgKlxuICAgKiBAcGFyYW0gc2hhZG93U2xvdCAtIFRoZSBzaGFkb3cgc2xvdCBvZiB0aGUgcG9pbnQgbGlnaHRcbiAgICogQHBhcmFtIGxpZ2h0Q29tcG9uZW50U0lEIC0gVGhlIGxpZ2h0IGNvbXBvbmVudCBTSUQgc3RvcmVkIGFzIGBsaWdodEluZGV4YFxuICAgKiBAcGFyYW0gZmFyUGxhbmUgLSBUaGUgZmFyIHBsYW5lIG9mIHRoZSBwb2ludCBsaWdodCBzaGFkb3dcbiAgICogQHBhcmFtIGNvbXBvbmVudCAtIFRoZSBTREYgY29tcG9uZW50IHJlbmRlcmVkIGludG8gdGhlIHNoYWRvdyBtYXBcbiAgICovXG4gIHByaXZhdGUgX19nZXRDb21wb25lbnRTaGFkb3dQb2ludE1hdGVyaWFscyhcbiAgICBzaGFkb3dTbG90OiBudW1iZXIsXG4gICAgbGlnaHRDb21wb25lbnRTSUQ6IG51bWJlcixcbiAgICBmYXJQbGFuZTogbnVtYmVyLFxuICAgIGNvbXBvbmVudDogUmF5bWFyY2hpbmdDb21wb25lbnRcbiAgKTogeyBmcm9udDogTWF0ZXJpYWw7IGJhY2s6IE1hdGVyaWFsIH0gfCB1bmRlZmluZWQge1xuICAgIGxldCBzbG90UGFpcnMgPSB0aGlzLl9fY29tcG9uZW50U2hhZG93UG9pbnRTbG90cy5nZXQoc2hhZG93U2xvdCk7XG4gICAgaWYgKHNsb3RQYWlycyA9PSBudWxsKSB7XG4gICAgICBzbG90UGFpcnMgPSBuZXcgTWFwKCk7XG4gICAgICB0aGlzLl9fY29tcG9uZW50U2hhZG93UG9pbnRTbG90cy5zZXQoc2hhZG93U2xvdCwgc2xvdFBhaXJzKTtcbiAgICB9XG4gICAgbGV0IHBhaXIgPSBzbG90UGFpcnMuZ2V0KGNvbXBvbmVudC5jb21wb25lbnRTSUQpO1xuICAgIGlmIChwYWlyID09IG51bGwpIHtcbiAgICAgIGNvbnN0IGZyb250ID0gY3JlYXRlTm9kZUJhc2VkUmF5bWFyY2hpbmdDb21wb25lbnRTaGFkb3dNYXRlcmlhbCh0aGlzLl9fZW5naW5lLCBjb21wb25lbnQsICdwYXJhYm9sb2lkRnJvbnQnKTtcbiAgICAgIGNvbnN0IGJhY2sgPSBjcmVhdGVOb2RlQmFzZWRSYXltYXJjaGluZ0NvbXBvbmVudFNoYWRvd01hdGVyaWFsKHRoaXMuX19lbmdpbmUsIGNvbXBvbmVudCwgJ3BhcmFib2xvaWRCYWNrJyk7XG4gICAgICBpZiAoZnJvbnQgPT0gbnVsbCB8fCBiYWNrID09IG51bGwpIHtcbiAgICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICAgIH1cbiAgICAgIHBhaXIgPSB7IGZyb250LCBiYWNrIH07XG4gICAgICBzbG90UGFpcnMuc2V0KGNvbXBvbmVudC5jb21wb25lbnRTSUQsIHBhaXIpO1xuICAgIH1cblxuICAgIC8vIEEgc2xvdCBjYW4gYmUgcmVhc3NpZ25lZCB0byBhbm90aGVyIGxpZ2h0LCBzbyBrZWVwIHRoZSBsaWdodCBpbmRleCBjdXJyZW50LlxuICAgIGNvbnN0IGxpZ2h0SW5kZXggPSBTY2FsYXIuZnJvbUNvcHlOdW1iZXIobGlnaHRDb21wb25lbnRTSUQpO1xuICAgIHNldFBhcmFtQnlOYW1lKHBhaXIuZnJvbnQsICdsaWdodEluZGV4JywgbGlnaHRJbmRleCk7XG4gICAgc2V0UGFyYW1CeU5hbWUocGFpci5iYWNrLCAnbGlnaHRJbmRleCcsIGxpZ2h0SW5kZXgpO1xuICAgIHRoaXMuX19zZXRTaGFkb3dQb2ludEZhclBsYW5lKHBhaXIsIGZhclBsYW5lKTtcbiAgICByZXR1cm4gcGFpcjtcbiAgfVxuXG4gIHByaXZhdGUgX191cGRhdGVTaGFkb3dQb2ludEZhclBsYW5lKHNoYWRvd1Nsb3Q6IG51bWJlciwgZmFyUGxhbmU6IG51bWJlcikge1xuICAgIGNvbnN0IHBhaXIgPSB0aGlzLl9fc2hhZG93UG9pbnRTbG90cy5nZXQoc2hhZG93U2xvdCk7XG4gICAgaWYgKHBhaXIgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX3NldFNoYWRvd1BvaW50RmFyUGxhbmUocGFpciwgZmFyUGxhbmUpO1xuICAgIH1cbiAgICBjb25zdCBjb21wb25lbnRQYWlycyA9IHRoaXMuX19jb21wb25lbnRTaGFkb3dQb2ludFNsb3RzLmdldChzaGFkb3dTbG90KTtcbiAgICBpZiAoY29tcG9uZW50UGFpcnMgIT0gbnVsbCkge1xuICAgICAgZm9yIChjb25zdCBjb21wb25lbnRQYWlyIG9mIGNvbXBvbmVudFBhaXJzLnZhbHVlcygpKSB7XG4gICAgICAgIHRoaXMuX19zZXRTaGFkb3dQb2ludEZhclBsYW5lKGNvbXBvbmVudFBhaXIsIGZhclBsYW5lKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICBwcml2YXRlIF9fY3JlYXRlU2hhZG93UGFzc2VzKHBhcmFtczogUmF5bWFyY2hpbmdTaGFkb3dQYXNzUGFyYW1zKTogUmVuZGVyUGFzc1tdIHtcbiAgICBjb25zdCB7IGxpZ2h0Q29tcG9uZW50LCBraW5kLCBzaGFkb3dTbG90LCBmYXJQbGFuZSB9ID0gcGFyYW1zO1xuXG4gICAgaWYgKHRoaXMuX19pc0NvbXBvbmVudFNoYWRvd01vZGUpIHtcbiAgICAgIC8vIE9uZSBkZXB0aC10ZXN0ZWQgY2FzdGVyIHBhc3MgcGVyIGNhc3RTaGFkb3cgY29tcG9uZW50OiBlYWNoIGtlZXBzIGl0cyBvd25cbiAgICAgIC8vIHRleHR1cmVzIGFuZCB1bmlmb3JtcyBpbiB0aGUgc2hhZG93IG1hcC5cbiAgICAgIGNvbnN0IHBhc3NlczogUmVuZGVyUGFzc1tdID0gW107XG4gICAgICBmb3IgKGNvbnN0IGNvbXBvbmVudCBvZiB0aGlzLl9fZ2V0U29ydGVkQ29tcG9uZW50cygpKSB7XG4gICAgICAgIGNvbnN0IGNvbXBvbmVudFNJRCA9IGNvbXBvbmVudC5jb21wb25lbnRTSUQ7XG4gICAgICAgIGlmICghY29tcG9uZW50LmNhc3RTaGFkb3cgfHwgIXRoaXMuX19jb21wb25lbnRNYXRlcmlhbHMuaGFzKGNvbXBvbmVudFNJRCkpIHtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgICBsZXQgbWF0ZXJpYWw6IE1hdGVyaWFsIHwgdW5kZWZpbmVkO1xuICAgICAgICBpZiAoa2luZCA9PT0gJ3JlZ3VsYXInKSB7XG4gICAgICAgICAgbWF0ZXJpYWwgPSB0aGlzLl9fY29tcG9uZW50U2hhZG93UmVndWxhck1hdGVyaWFscy5nZXQoY29tcG9uZW50U0lEKTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBjb25zdCBwYWlyID0gdGhpcy5fX2dldENvbXBvbmVudFNoYWRvd1BvaW50TWF0ZXJpYWxzKFxuICAgICAgICAgICAgc2hhZG93U2xvdCxcbiAgICAgICAgICAgIGxpZ2h0Q29tcG9uZW50LmNvbXBvbmVudFNJRCxcbiAgICAgICAgICAgIGZhclBsYW5lID8/IDEwMDAsXG4gICAgICAgICAgICBjb21wb25lbnRcbiAgICAgICAgICApO1xuICAgICAgICAgIG1hdGVyaWFsID0ga2luZCA9PT0gJ3BhcmFib2xvaWRGcm9udCcgPyBwYWlyPy5mcm9udCA6IHBhaXI/LmJhY2s7XG4gICAgICAgIH1cbiAgICAgICAgaWYgKG1hdGVyaWFsID09IG51bGwpIHtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgICBwYXNzZXMucHVzaCh0aGlzLl9fY3JlYXRlU2hhZG93UGFzcyhtYXRlcmlhbCwgcGFyYW1zKSk7XG4gICAgICB9XG4gICAgICByZXR1cm4gcGFzc2VzO1xuICAgIH1cblxuICAgIGxldCBtYXRlcmlhbDogTWF0ZXJpYWwgfCB1bmRlZmluZWQ7XG4gICAgaWYgKGtpbmQgPT09ICdyZWd1bGFyJykge1xuICAgICAgbWF0ZXJpYWwgPSB0aGlzLl9fc2hhZG93UmVndWxhck1hdGVyaWFsO1xuICAgIH0gZWxzZSB7XG4gICAgICBjb25zdCBwYWlyID0gdGhpcy5fX2dldFNoYWRvd1BvaW50TWF0ZXJpYWxzKHNoYWRvd1Nsb3QsIGxpZ2h0Q29tcG9uZW50LmNvbXBvbmVudFNJRCwgZmFyUGxhbmUgPz8gMTAwMCk7XG4gICAgICBtYXRlcmlhbCA9IGtpbmQgPT09ICdwYXJhYm9sb2lkRnJvbnQnID8gcGFpcj8uZnJvbnQgOiBwYWlyPy5iYWNrO1xuICAgIH1cbiAgICBpZiAobWF0ZXJpYWwgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIFtdO1xuICAgIH1cbiAgICByZXR1cm4gW3RoaXMuX19jcmVhdGVTaGFkb3dQYXNzKG1hdGVyaWFsLCBwYXJhbXMpXTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIG9uZSBidWZmZXItbGVzcyBTREYgc2hhZG93IGNhc3RlciBwYXNzIHdpdGggdGhlIGdpdmVuIG1hdGVyaWFsLlxuICAgKlxuICAgKiBAcGFyYW0gbWF0ZXJpYWwgLSBUaGUgY29tcG9uZW50J3MgKG9yIG1lcmdlZCkgc2hhZG93IGNhc3RlciBtYXRlcmlhbFxuICAgKiBAcGFyYW0gcGFyYW1zIC0gVGhlIHNoYWRvdyBtYXAgdmFyaWFudCByZXF1ZXN0XG4gICAqL1xuICBwcml2YXRlIF9fY3JlYXRlU2hhZG93UGFzcyhcbiAgICBtYXRlcmlhbDogTWF0ZXJpYWwsXG4gICAgeyBsaWdodEVudGl0eSwgZnJhbWVidWZmZXIsIGtpbmQgfTogUmF5bWFyY2hpbmdTaGFkb3dQYXNzUGFyYW1zXG4gICk6IFJlbmRlclBhc3Mge1xuICAgIGNvbnN0IHJlbmRlclBhc3MgPSBuZXcgUmVuZGVyUGFzcyh0aGlzLl9fZW5naW5lKTtcbiAgICAvLyBTaGFkb3cgcGFzc2VzIGFyZSBub3QgWFIgbWFpbiBwYXNzZXM6IHRoZXkgdXNlIHRoZSBsaWdodCBjYW1lcmEgYW5kIHJ1biBvbmNlLlxuICAgIHJlbmRlclBhc3MuaXNWclJlbmRlcmluZyA9IGZhbHNlO1xuICAgIHJlbmRlclBhc3Muc2V0QnVmZmVyTGVzc0Z1bGxTY3JlZW5SZW5kZXJpbmcobWF0ZXJpYWwpO1xuICAgIHJlbmRlclBhc3Muc2V0RnJhbWVidWZmZXIoZnJhbWVidWZmZXIpO1xuICAgIC8vIFRoZSBtZXNoIGNhc3RlciBwYXNzIG9mIHRoZSBzYW1lIGxpZ2h0IGhhcyBhbHJlYWR5IGNsZWFyZWQgdGhlIG1vbWVudCBtYXAgYW5kXG4gICAgLy8gd3JpdHRlbiBpdHMgZGVwdGgsIHNvIHRoaXMgcGFzcyBrZWVwcyBib3RoIGFuZCBvbmx5IHdyaXRlcyB3aGVyZSB0aGUgU0RGIGlzIG5lYXJlci5cbiAgICByZW5kZXJQYXNzLnRvQ2xlYXJDb2xvckJ1ZmZlciA9IGZhbHNlO1xuICAgIHJlbmRlclBhc3MudG9DbGVhckRlcHRoQnVmZmVyID0gZmFsc2U7XG4gICAgcmVuZGVyUGFzcy5pc0RlcHRoVGVzdCA9IHRydWU7XG4gICAgcmVuZGVyUGFzcy5kZXB0aFdyaXRlTWFzayA9IHRydWU7XG4gICAgaWYgKGtpbmQgPT09ICdyZWd1bGFyJykge1xuICAgICAgLy8gVGhlIHNoYWRvdyBjYW1lcmEgbXVzdCBkcml2ZSBnZXRfdmlld01hdHJpeCAvIGdldF9wcm9qZWN0aW9uTWF0cml4IGluIHRoZSBzaGFkZXIuXG4gICAgICByZW5kZXJQYXNzLmNhbWVyYUNvbXBvbmVudCA9IChsaWdodEVudGl0eSBhcyB1bmtub3duIGFzIHsgZ2V0Q2FtZXJhKCk6IENhbWVyYUNvbXBvbmVudCB9KS5nZXRDYW1lcmEoKTtcbiAgICB9XG4gICAgcmVuZGVyUGFzcy50cnlUb1NldFVuaXF1ZU5hbWUoYFJheW1hcmNoaW5nU2hhZG93XyR7a2luZH1gLCB0cnVlKTtcbiAgICByZXR1cm4gcmVuZGVyUGFzcztcbiAgfVxuXG4gIC8qKlxuICAgKiBDb3BpZXMgdGhlIGdyYXBoIHBhcmFtZXRlcnMgKHVuaWZvcm0gdmFsdWVzLCB0ZXh0dXJlcykgYW5kIHRoZSBjdXJyZW50IHRyYW5zZm9ybXNcbiAgICogZnJvbSB0aGUgdmlzaWJsZSByYXltYXJjaGluZyBtYXRlcmlhbHMgdG8gdGhlIFNERiBzaGFkb3cgY2FzdGVyIG1hdGVyaWFscy5cbiAgICpcbiAgICogV2l0aCBwZXItY29tcG9uZW50IHZpc2libGUgbWF0ZXJpYWxzLCBlYWNoIGNvbXBvbmVudCdzIGNhc3RlciBtYXRlcmlhbHMgYXJlIGl0c1xuICAgKiBvd24gKHNhbWUgc2VtYW50aWMgbmFtZXMsIG5vIHBvc3RmaXhpbmcpOiB0aGVpciB1bmlmb3Jtcy90ZXh0dXJlcyBhcmUgY29waWVkIGZyb21cbiAgICogdGhhdCBjb21wb25lbnQncyB2aXNpYmxlIG1hdGVyaWFsIGFuZCB0aGUgY29tcG9uZW50J3Mgd29ybGQgbWF0cml4IGlzIHNldCBvbiB0aGVtLlxuICAgKiBPdGhlcndpc2UgdGhlIGxlZ2FjeSBtZXJnZWQgY2FzdGVycyBhcmUgZmVkIGZyb20gdGhlIG1lcmdlZCB2aXNpYmxlIG1hdGVyaWFsLlxuICAgKlxuICAgKiBUaGlzIHJ1bnMgb25jZSBwZXIgZnJhbWUgQkVGT1JFIEVuZ2luZS5wcm9jZXNzOiBXZWJHUFUgdXBsb2FkcyBtYXRlcmlhbCB2YWx1ZXMgaW4gdGhlXG4gICAqIHByZXJlbmRlciBzdGFnZSwgc28gdXBkYXRpbmcgdGhlbSBvbmx5IGluIGEgcmVuZGVyIHBhc3MgaG9vayB3b3VsZCBsZWF2ZSB0aGUgc2hhZG93XG4gICAqIHBhc3NlcyBvbmUgZnJhbWUgYmVoaW5kLiBzZXRQYXJhbUJ5TmFtZSBkb2VzIG5vdCBtYXJrIGEgbWF0ZXJpYWwgY2hhbmdlZCBmb3IgaWRlbnRpY2FsXG4gICAqIHZhbHVlcywgc28gdGhlIGNvcHkgaXMgY2hlYXAuXG4gICAqL1xuICBzeW5jU2hhZG93TWF0ZXJpYWxQYXJhbWV0ZXJzKCkge1xuICAgIGlmICh0aGlzLl9faXNDb21wb25lbnRTaGFkb3dNb2RlKSB7XG4gICAgICB0aGlzLl9fc3luY0NvbXBvbmVudFNoYWRvd01hdGVyaWFsUGFyYW1ldGVycygpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBpZiAodGhpcy5fX3NoYWRvd0pzb24gPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IG1hdGVyaWFsczogTWF0ZXJpYWxbXSA9IFtdO1xuICAgIGlmICh0aGlzLl9fc2hhZG93UmVndWxhck1hdGVyaWFsICE9IG51bGwpIHtcbiAgICAgIG1hdGVyaWFscy5wdXNoKHRoaXMuX19zaGFkb3dSZWd1bGFyTWF0ZXJpYWwpO1xuICAgIH1cbiAgICBmb3IgKGNvbnN0IHBhaXIgb2YgdGhpcy5fX3NoYWRvd1BvaW50U2xvdHMudmFsdWVzKCkpIHtcbiAgICAgIG1hdGVyaWFscy5wdXNoKHBhaXIuZnJvbnQsIHBhaXIuYmFjayk7XG4gICAgfVxuXG4gICAgY29uc3QgY29tcG9uZW50TWF0ZXJpYWxzID0gdGhpcy5fX2NvbXBvbmVudE1hdGVyaWFscztcbiAgICBjb25zdCBsZWdhY3lNYXRlcmlhbCA9IHRoaXMuZ2V0TGVnYWN5TWF0ZXJpYWwoKTtcbiAgICBjb25zdCBmaXJzdE1hdGVyaWFsID1cbiAgICAgIGNvbXBvbmVudE1hdGVyaWFscy5zaXplID4gMCA/IChjb21wb25lbnRNYXRlcmlhbHMudmFsdWVzKCkubmV4dCgpLnZhbHVlIGFzIE1hdGVyaWFsKSA6IGxlZ2FjeU1hdGVyaWFsO1xuICAgIGNvbnN0IGNvcHlTaGFyZWRQYXJhbWV0ZXIgPSAobWF0ZXJpYWw6IE1hdGVyaWFsLCBzZW1hbnRpYzogc3RyaW5nLCBpbmZvOiBTaGFkZXJTZW1hbnRpY3NJbmZvKSA9PiB7XG4gICAgICBpZiAoZmlyc3RNYXRlcmlhbCAhPSBudWxsKSB7XG4gICAgICAgIGNvcHlQYXJhbWV0ZXIoZmlyc3RNYXRlcmlhbCwgc2VtYW50aWMsIG1hdGVyaWFsLCBzZW1hbnRpYywgaW5mbyk7XG4gICAgICB9XG4gICAgfTtcbiAgICBjb25zdCByYXltYXJjaGluZ0NvbXBvbmVudHMgPSB0aGlzLl9fZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50c1dpdGhUeXBlKFxuICAgICAgUmF5bWFyY2hpbmdDb21wb25lbnRcbiAgICApIGFzIFJheW1hcmNoaW5nQ29tcG9uZW50W107XG5cbiAgICAvLyBUaGUgbWVyZ2VkIGNhc3RlciBncmFwaCBjb250YWlucyBldmVyeSBjYXN0U2hhZG93IGNvbXBvbmVudCwgc28gaXRzIG1hcmNoIGlzXG4gICAgLy8gY2xpcHBlZCB0byB0aGUgdW5pb24gb2YgdGhlaXIgd29ybGQgQUFCQnMuXG4gICAgbGV0IHVuaW9uTWluWCA9IE51bWJlci5QT1NJVElWRV9JTkZJTklUWTtcbiAgICBsZXQgdW5pb25NaW5ZID0gTnVtYmVyLlBPU0lUSVZFX0lORklOSVRZO1xuICAgIGxldCB1bmlvbk1pblogPSBOdW1iZXIuUE9TSVRJVkVfSU5GSU5JVFk7XG4gICAgbGV0IHVuaW9uTWF4WCA9IE51bWJlci5ORUdBVElWRV9JTkZJTklUWTtcbiAgICBsZXQgdW5pb25NYXhZID0gTnVtYmVyLk5FR0FUSVZFX0lORklOSVRZO1xuICAgIGxldCB1bmlvbk1heFogPSBOdW1iZXIuTkVHQVRJVkVfSU5GSU5JVFk7XG4gICAgbGV0IHVuaW9uYWJsZSA9IGZhbHNlO1xuICAgIGZvciAoY29uc3QgcmF5bWFyY2hpbmdDb21wb25lbnQgb2YgcmF5bWFyY2hpbmdDb21wb25lbnRzKSB7XG4gICAgICBpZiAoIXJheW1hcmNoaW5nQ29tcG9uZW50LmNhc3RTaGFkb3cpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICB1bmlvbmFibGUgPSB0cnVlO1xuICAgICAgY29uc3QgYWFiYiA9IHRoaXMuX2dldENhY2hlZEFhYmIocmF5bWFyY2hpbmdDb21wb25lbnQpO1xuICAgICAgaWYgKGFhYmIgPT0gbnVsbCkge1xuICAgICAgICB1bmlvbmFibGUgPSBmYWxzZTtcbiAgICAgICAgYnJlYWs7XG4gICAgICB9XG4gICAgICB1bmlvbk1pblggPSBNYXRoLm1pbih1bmlvbk1pblgsIGFhYmIubWluLngpO1xuICAgICAgdW5pb25NaW5ZID0gTWF0aC5taW4odW5pb25NaW5ZLCBhYWJiLm1pbi55KTtcbiAgICAgIHVuaW9uTWluWiA9IE1hdGgubWluKHVuaW9uTWluWiwgYWFiYi5taW4ueik7XG4gICAgICB1bmlvbk1heFggPSBNYXRoLm1heCh1bmlvbk1heFgsIGFhYmIubWF4LngpO1xuICAgICAgdW5pb25NYXhZID0gTWF0aC5tYXgodW5pb25NYXhZLCBhYWJiLm1heC55KTtcbiAgICAgIHVuaW9uTWF4WiA9IE1hdGgubWF4KHVuaW9uTWF4WiwgYWFiYi5tYXgueik7XG4gICAgfVxuICAgIGNvbnN0IHNoYWRvd0FhYmJNaW4gPSB1bmlvbmFibGVcbiAgICAgID8gVmVjdG9yMy5mcm9tQ29weTModW5pb25NaW5YLCB1bmlvbk1pblksIHVuaW9uTWluWilcbiAgICAgIDogUkFZTUFSQ0hJTkdfVU5CT1VOREVEX0FBQkJfTUlOO1xuICAgIGNvbnN0IHNoYWRvd0FhYmJNYXggPSB1bmlvbmFibGVcbiAgICAgID8gVmVjdG9yMy5mcm9tQ29weTModW5pb25NYXhYLCB1bmlvbk1heFksIHVuaW9uTWF4WilcbiAgICAgIDogUkFZTUFSQ0hJTkdfVU5CT1VOREVEX0FBQkJfTUFYO1xuXG4gICAgZm9yIChjb25zdCBtYXRlcmlhbCBvZiBtYXRlcmlhbHMpIHtcbiAgICAgIHNldFBhcmFtQnlOYW1lKG1hdGVyaWFsLCAncmF5bWFyY2hBYWJiTWluJywgc2hhZG93QWFiYk1pbik7XG4gICAgICBzZXRQYXJhbUJ5TmFtZShtYXRlcmlhbCwgJ3JheW1hcmNoQWFiYk1heCcsIHNoYWRvd0FhYmJNYXgpO1xuICAgICAgZm9yIChjb25zdCBpbmZvIG9mIG1hdGVyaWFsLmZpZWxkc0luZm9BcnJheSkge1xuICAgICAgICBjb25zdCBzZW1hbnRpYyA9IGluZm8uc2VtYW50aWM7XG4gICAgICAgIGlmIChcbiAgICAgICAgICBzZW1hbnRpYy5zdGFydHNXaXRoKCd3b3JsZE1hdHJpeF8nKSB8fFxuICAgICAgICAgIHNlbWFudGljLnN0YXJ0c1dpdGgoJ3JheW1hcmNoT2JqZWN0SWRfJykgfHxcbiAgICAgICAgICBzZW1hbnRpYyA9PT0gJ3JheW1hcmNoQWFiYk1pbicgfHxcbiAgICAgICAgICBzZW1hbnRpYyA9PT0gJ3JheW1hcmNoQWFiYk1heCcgfHxcbiAgICAgICAgICBzZW1hbnRpYyA9PT0gJ2xpZ2h0SW5kZXgnIHx8XG4gICAgICAgICAgc2VtYW50aWMgPT09ICdzaGFkb3dGYXJQbGFuZSdcbiAgICAgICAgKSB7XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cbiAgICAgICAgLy8gUGVyLWNvbXBvbmVudCB1bmlmb3JtIG5hbWVzIGFyZSBgbmFtZV88Y29tcG9uZW50U0lEPmAgaW4gdGhlIG1lcmdlZCBzaGFkb3dcbiAgICAgICAgLy8gZ3JhcGguIFJlYWQgdGhlIHZhbHVlIGZyb20gdGhhdCBjb21wb25lbnQncyBvd24gbWF0ZXJpYWwuXG4gICAgICAgIGNvbnN0IHN1ZmZpeGVkID0gL14oLiopXyhcXGQrKSQvLmV4ZWMoc2VtYW50aWMpO1xuICAgICAgICBjb25zdCBjb21wb25lbnRNYXRlcmlhbCA9IHN1ZmZpeGVkICE9IG51bGwgPyBjb21wb25lbnRNYXRlcmlhbHMuZ2V0KE51bWJlcihzdWZmaXhlZFsyXSkpIDogdW5kZWZpbmVkO1xuICAgICAgICBpZiAoY29tcG9uZW50TWF0ZXJpYWwgIT0gbnVsbCkge1xuICAgICAgICAgIGNvcHlQYXJhbWV0ZXIoY29tcG9uZW50TWF0ZXJpYWwsIHN1ZmZpeGVkIVsxXSwgbWF0ZXJpYWwsIHNlbWFudGljLCBpbmZvKTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBjb3B5U2hhcmVkUGFyYW1ldGVyKG1hdGVyaWFsLCBzZW1hbnRpYywgaW5mbyk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgLy8gQ3VycmVudCB0cmFuc2Zvcm1zL29iamVjdCBpZHMgKHRoZSB2aXNpYmxlIG1hdGVyaWFsIGlzIHVwZGF0ZWQgbGF0ZXIgaW4gdGhlIGZyYW1lKS5cbiAgICAgIGZvciAoY29uc3QgcmF5bWFyY2hpbmdDb21wb25lbnQgb2YgcmF5bWFyY2hpbmdDb21wb25lbnRzKSB7XG4gICAgICAgIGlmICghcmF5bWFyY2hpbmdDb21wb25lbnQuY2FzdFNoYWRvdykge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IHNjZW5lR3JhcGggPSByYXltYXJjaGluZ0NvbXBvbmVudC5lbnRpdHkudHJ5VG9HZXRTY2VuZUdyYXBoKCk7XG4gICAgICAgIGlmIChzY2VuZUdyYXBoICE9IG51bGwpIHtcbiAgICAgICAgICBzZXRQYXJhbUJ5TmFtZShtYXRlcmlhbCwgYHdvcmxkTWF0cml4XyR7cmF5bWFyY2hpbmdDb21wb25lbnQuY29tcG9uZW50U0lEfWAsIHNjZW5lR3JhcGgubWF0cml4SW5uZXIpO1xuICAgICAgICB9XG4gICAgICAgIHNldFBhcmFtQnlOYW1lKFxuICAgICAgICAgIG1hdGVyaWFsLFxuICAgICAgICAgIGByYXltYXJjaE9iamVjdElkXyR7cmF5bWFyY2hpbmdDb21wb25lbnQuY29tcG9uZW50U0lEfWAsXG4gICAgICAgICAgU2NhbGFyLmZyb21Db3B5TnVtYmVyKHJheW1hcmNoaW5nQ29tcG9uZW50LmNvbXBvbmVudFNJRClcbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUGVyLWNvbXBvbmVudCB2YXJpYW50IG9mIHRoZSBzaGFkb3cgY2FzdGVyIHBhcmFtZXRlciBzeW5jOiBjb3BpZXMgZWFjaCBjb21wb25lbnQnc1xuICAgKiB2aXNpYmxlIHVuaWZvcm1zL3RleHR1cmVzIHRvIGl0cyBvd24gY2FzdGVyIG1hdGVyaWFscyAodGhlaXIgbmFtZXMgbWF0Y2gpIGFuZCBzZXRzXG4gICAqIHRoZSBjb21wb25lbnQncyB3b3JsZCBtYXRyaXggYW5kIHdvcmxkIEFBQkIsIHdoaWNoIHRoZSBzaGFkb3cgc2hhZGVyIHVzZXMgZm9yIHRoZVxuICAgKiBkaXN0YW5jZSBzY2FsZSBhbmQgdGhlIHJheSBpbnRlcnZhbC5cbiAgICovXG4gIHByaXZhdGUgX19zeW5jQ29tcG9uZW50U2hhZG93TWF0ZXJpYWxQYXJhbWV0ZXJzKCkge1xuICAgIGZvciAoY29uc3QgY29tcG9uZW50IG9mIHRoaXMuX19nZXRTb3J0ZWRDb21wb25lbnRzKCkpIHtcbiAgICAgIGNvbnN0IGNvbXBvbmVudFNJRCA9IGNvbXBvbmVudC5jb21wb25lbnRTSUQ7XG4gICAgICBpZiAoIWNvbXBvbmVudC5jYXN0U2hhZG93KSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgdmlzaWJsZU1hdGVyaWFsID0gdGhpcy5fX2NvbXBvbmVudE1hdGVyaWFscy5nZXQoY29tcG9uZW50U0lEKTtcbiAgICAgIGlmICh2aXNpYmxlTWF0ZXJpYWwgPT0gbnVsbCkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IHNoYWRvd01hdGVyaWFsczogTWF0ZXJpYWxbXSA9IFtdO1xuICAgICAgY29uc3QgcmVndWxhciA9IHRoaXMuX19jb21wb25lbnRTaGFkb3dSZWd1bGFyTWF0ZXJpYWxzLmdldChjb21wb25lbnRTSUQpO1xuICAgICAgaWYgKHJlZ3VsYXIgIT0gbnVsbCkge1xuICAgICAgICBzaGFkb3dNYXRlcmlhbHMucHVzaChyZWd1bGFyKTtcbiAgICAgIH1cbiAgICAgIGZvciAoY29uc3Qgc2xvdFBhaXJzIG9mIHRoaXMuX19jb21wb25lbnRTaGFkb3dQb2ludFNsb3RzLnZhbHVlcygpKSB7XG4gICAgICAgIGNvbnN0IHBhaXIgPSBzbG90UGFpcnMuZ2V0KGNvbXBvbmVudFNJRCk7XG4gICAgICAgIGlmIChwYWlyICE9IG51bGwpIHtcbiAgICAgICAgICBzaGFkb3dNYXRlcmlhbHMucHVzaChwYWlyLmZyb250LCBwYWlyLmJhY2spO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBpZiAoc2hhZG93TWF0ZXJpYWxzLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cblxuICAgICAgY29uc3Qgc2NlbmVHcmFwaCA9IGNvbXBvbmVudC5lbnRpdHkudHJ5VG9HZXRTY2VuZUdyYXBoKCk7XG4gICAgICBjb25zdCB3b3JsZE1hdHJpeCA9IHNjZW5lR3JhcGg/Lm1hdHJpeElubmVyO1xuICAgICAgY29uc3QgYWFiYiA9IHRoaXMuX2dldENhY2hlZEFhYmIoY29tcG9uZW50KTtcbiAgICAgIGNvbnN0IGFhYmJNaW4gPSBhYWJiPy5taW4gPz8gUkFZTUFSQ0hJTkdfVU5CT1VOREVEX0FBQkJfTUlOO1xuICAgICAgY29uc3QgYWFiYk1heCA9IGFhYmI/Lm1heCA/PyBSQVlNQVJDSElOR19VTkJPVU5ERURfQUFCQl9NQVg7XG4gICAgICBmb3IgKGNvbnN0IHNoYWRvd01hdGVyaWFsIG9mIHNoYWRvd01hdGVyaWFscykge1xuICAgICAgICBpZiAod29ybGRNYXRyaXggIT0gbnVsbCkge1xuICAgICAgICAgIHNldFBhcmFtQnlOYW1lKHNoYWRvd01hdGVyaWFsLCBSQVlNQVJDSElOR19DT01QT05FTlRfV09STERfTUFUUklYX1NFTUFOVElDLCB3b3JsZE1hdHJpeCk7XG4gICAgICAgIH1cbiAgICAgICAgc2V0UGFyYW1CeU5hbWUoc2hhZG93TWF0ZXJpYWwsICdyYXltYXJjaEFhYmJNaW4nLCBhYWJiTWluKTtcbiAgICAgICAgc2V0UGFyYW1CeU5hbWUoc2hhZG93TWF0ZXJpYWwsICdyYXltYXJjaEFhYmJNYXgnLCBhYWJiTWF4KTtcbiAgICAgICAgZm9yIChjb25zdCBpbmZvIG9mIHNoYWRvd01hdGVyaWFsLmZpZWxkc0luZm9BcnJheSkge1xuICAgICAgICAgIGNvbnN0IHNlbWFudGljID0gaW5mby5zZW1hbnRpYztcbiAgICAgICAgICBpZiAoXG4gICAgICAgICAgICBzZW1hbnRpYyA9PT0gUkFZTUFSQ0hJTkdfQ09NUE9ORU5UX1dPUkxEX01BVFJJWF9TRU1BTlRJQyB8fFxuICAgICAgICAgICAgc2VtYW50aWMgPT09ICdyYXltYXJjaEFhYmJNaW4nIHx8XG4gICAgICAgICAgICBzZW1hbnRpYyA9PT0gJ3JheW1hcmNoQWFiYk1heCcgfHxcbiAgICAgICAgICAgIHNlbWFudGljID09PSAnbGlnaHRJbmRleCcgfHxcbiAgICAgICAgICAgIHNlbWFudGljID09PSAnc2hhZG93RmFyUGxhbmUnXG4gICAgICAgICAgKSB7XG4gICAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgICB9XG4gICAgICAgICAgY29weVBhcmFtZXRlcih2aXNpYmxlTWF0ZXJpYWwsIHNlbWFudGljLCBzaGFkb3dNYXRlcmlhbCwgc2VtYW50aWMsIGluZm8pO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQ0EsU0FBUyx1QkFBdUI7QUFDaEMsU0FBUyw0QkFBNEI7QUFDckMsU0FBUyx1QkFBdUI7QUFDaEMsU0FBUyx1QkFBdUI7QUFFaEM7QUFBQSxFQUNFO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEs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VUFBSSxnQkFBZ0IsV0FBVyxHQUFHO0FBQ2hDO0FBQUEsTUFDRjtBQUVBLFlBQU0sYUFBYSxVQUFVLE9BQU8sbUJBQW1CO0FBQ3ZELFlBQU0sY0FBYyx5Q0FBWTtBQUNoQyxZQUFNLE9BQU8sS0FBSyxlQUFlLFNBQVM7QUFDMUMsWUFBTSxXQUFVLGtDQUFNLFFBQU4sWUFBYTtBQUM3QixZQUFNLFdBQVUsa0NBQU0sUUFBTixZQUFhO0FBQzdCLGlCQUFXLGtCQUFrQixpQkFBaUI7QUFDNUMsWUFBSSxlQUFlLE1BQU07QUFDdkIseUJBQWUsZ0JBQWdCLDZDQUE2QyxXQUFXO0FBQUEsUUFDekY7QUFDQSx1QkFBZSxnQkFBZ0IsbUJBQW1CLE9BQU87QUFDekQsdUJBQWUsZ0JBQWdCLG1CQUFtQixPQUFPO0FBQ3pELG1CQUFXLFFBQVEsZUFBZSxpQkFBaUI7QUFDakQsZ0JBQU0sV0FBVyxLQUFLO0FBQ3RCLGNBQ0UsYUFBYSwrQ0FDYixhQUFhLHFCQUNiLGFBQWEscUJBQ2IsYUFBYSxnQkFDYixhQUFhLGtCQUNiO0FBQ0E7QUFBQSxVQUNGO0FBQ0Esd0JBQWMsaUJBQWlCLFVBQVUsZ0JBQWdCLFVBQVUsSUFBSTtBQUFBLFFBQ3pFO0FBQUEsTUFDRjtBQUFBLElBQ0Y7QUFBQSxFQUNGO0FBQ0Y7IiwKICAibmFtZXMiOiBbIl9fY29tcG9uZW50TWF0ZXJpYWxzIiwgIl9fY29tcG9uZW50UGFzc2VzIiwgIl9fZmlyc3RDb21wb25lbnRQYXNzU0lEIiwgIl9fYWFiYkNhY2hlIiwgIl9fc2hhZG93UG9pbnRTbG90cyIsICJfX2lzQ29tcG9uZW50U2hhZG93TW9kZSIsICJfX2NvbXBvbmVudFNoYWRvd1JlZ3VsYXJNYXRlcmlhbHMiLCAiX19jb21wb25lbnRTaGFkb3dQb2ludFNsb3RzIiwgIl9fZW5naW5lIiwgIl9faG9zdCIsICJfX2V4cHJlc3Npb24iLCAiX19zaGFkb3dKc29uIiwgIl9fc2hhZG93UmVndWxhck1hdGVyaWFsIiwgIl9fcHJlcGFyZUxlZ2FjeVBhc3MiLCAiX19sZWdhY3lSZW5kZXJQYXNzIiwgIl9fYXBwbHlCYWNrQnVmZmVyVGV4dHVyZSIsICJfX2dldENvbXBvbmVudFBhc3NlcyIsICJfX2dldFNvcnRlZENvbXBvbmVudHMiLCAiX19wcmVwYXJlQ29tcG9uZW50UGFzcyIsICJ4IiwgInkiLCAiX19jcmVhdGVTaGFkb3dQYXNzZXMiLCAiX191cGRhdGVTaGFkb3dQb2ludEZhclBsYW5lIiwgIl9fZ2V0U2hhZG93UG9pbnRNYXRlcmlhbHMiLCAiX19zZXRTaGFkb3dQb2ludEZhclBsYW5lIiwgIl9fZ2V0Q29tcG9uZW50U2hhZG93UG9pbnRNYXRlcmlhbHMiLCAibWF0ZXJpYWwiLCAiX19jcmVhdGVTaGFkb3dQYXNzIiwgIl9fc3luY0NvbXBvbmVudFNoYWRvd01hdGVyaWFsUGFyYW1ldGVycyJdCn0K
