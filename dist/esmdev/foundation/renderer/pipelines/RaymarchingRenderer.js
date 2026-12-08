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
import { Scalar } from "../../math/Scalar.js";
import { Vector2 } from "../../math/Vector2.js";
import { Vector3 } from "../../math/Vector3.js";
import { Vector4 } from "../../math/Vector4.js";
import { Expression } from "../Expression.js";
import { RenderPass } from "../RenderPass.js";
var RAYMARCHING_UNBOUNDED_AABB_MIN = Object.freeze(Vector3.fromCopy3(-1e20, -1e20, -1e20));
var RAYMARCHING_UNBOUNDED_AABB_MAX = Object.freeze(Vector3.fromCopy3(1e20, 1e20, 1e20));
var RaymarchingRenderer = class {
  constructor(engine, host) {
    /** IBL state already applied to each material (by material object UID). */
    this.WA = /* @__PURE__ */ new Map();
    /** Per-component raymarching materials and their buffer-less full-screen passes. */
    this.IA = /* @__PURE__ */ new Map();
    this.MA = /* @__PURE__ */ new Map();
    /** SID of the first per-component pass (it applies the per-frame shared material setup). */
    this.XA = -1;
    /** Cached world AABBs of the SDFs, used for ray interval clipping and scissors. */
    this.SA = /* @__PURE__ */ new Map();
    /** Point light paraboloid shadow materials, one front/back pair per shadow slot. */
    this.PA = /* @__PURE__ */ new Map();
    /** Whether the SDF shadow casters are split per component (mirrors the visible materials). */
    this.QA = false;
    /** Per-component regular (spot / directional) SDF shadow caster materials. */
    this.LA = /* @__PURE__ */ new Map();
    /** Per shadow slot, per component paraboloid front/back SDF shadow caster materials. */
    this.RA = /* @__PURE__ */ new Map();
    this.c = engine;
    this.JA = host;
  }
  /**
   * Drops the passes and shadow caster materials that reference the pipeline's render targets
   * and shadow maps, when the pipeline destroys its resources. The visible materials are kept:
   * the component materials stay assigned, and the pipeline reassigns the legacy material.
   */
  resetResources() {
    this.yy = void 0;
    this.OA = void 0;
    this.KA = void 0;
    this.PA.clear();
    this.QA = false;
    this.LA.clear();
    this.RA.clear();
    this.MA.clear();
    this.SA.clear();
    this.WA.clear();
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
    this.JA.configurePassTargets(renderPass);
    renderPass.setPreRenderFunction(() => this.ZA(renderPass));
    expression.addRenderPasses([renderPass]);
    renderPass.tryToSetUniqueName("Raymarching", true);
    this.yy = expression;
    this.NA = renderPass;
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
  ZA(renderPass) {
    this.applyIbl();
    this.TA();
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
        material.setParameter(`worldMatrix_${raymarchingComponent.componentSID}`, sceneGraph.matrixInner);
        material.setParameter(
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
      material.setParameter("raymarchAabbMin", Vector3.fromCopy3(unionMinX, unionMinY, unionMinZ));
      material.setParameter("raymarchAabbMax", Vector3.fromCopy3(unionMaxX, unionMaxY, unionMaxZ));
    } else {
      material.setParameter("raymarchAabbMin", RAYMARCHING_UNBOUNDED_AABB_MIN);
      material.setParameter("raymarchAabbMax", RAYMARCHING_UNBOUNDED_AABB_MAX);
    }
  }
  /** Implements {@link ForwardRenderPipeline.setRaymarchingMaterial}. */
  setLegacyMaterial(material) {
    var _a, _b;
    (_a = this.NA) == null ? void 0 : _a.setBufferLessFullScreenRendering(material);
    this.applyIbl();
    this.TA();
    (_b = this.JA.getShadowSystem()) == null ? void 0 : _b.applyShadowParametersToMaterials([material]);
    this.refreshShadowMaterials();
    this.JA.requestExpressionRebuild();
  }
  /** Implements {@link ForwardRenderPipeline.getRaymarchingMaterial}. */
  getLegacyMaterial() {
    var _a;
    return (_a = this.NA) == null ? void 0 : _a.material;
  }
  /** Implements {@link ForwardRenderPipeline.setRaymarchingComponentMaterial}. */
  setComponentMaterial(component, material) {
    var _a;
    this.IA.set(component.componentSID, material);
    this.applyIbl();
    this.TA();
    (_a = this.JA.getShadowSystem()) == null ? void 0 : _a.applyShadowParametersToMaterials([material]);
    this.refreshShadowMaterials();
    this.JA.requestExpressionRebuild();
  }
  /** Implements {@link ForwardRenderPipeline.getRaymarchingComponentMaterial}. */
  getComponentMaterial(component) {
    return this.IA.get(component.componentSID);
  }
  /** Implements {@link ForwardRenderPipeline.removeRaymarchingComponentMaterial}. */
  removeComponentMaterial(component) {
    if (this.IA.delete(component.componentSID)) {
      this.refreshShadowMaterials();
      this.JA.requestExpressionRebuild();
    }
  }
  /** All raymarching materials the pipeline manages (legacy or per component). */
  getAllMaterials() {
    const materials = [];
    for (const material of this.IA.values()) {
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
    const componentPasses = this._A();
    if (componentPasses.length > 0) {
      expression.addRenderPasses(componentPasses);
    } else if (this.NA != null && this.NA.material != null) {
      expression.addRenderPasses([this.NA]);
    }
    this.yy = expression;
    return expression;
  }
  /**
   * Creates or updates the buffer-less render pass of each component that owns a
   * raymarching material, in component SID order. Components without a material are
   * skipped, and stale passes are dropped.
   */
  _A() {
    const passes = [];
    const existingComponentSids = /* @__PURE__ */ new Set();
    this.XA = -1;
    if (this.IA.size > 0) {
      for (const component of this.UA()) {
        const componentSID = component.componentSID;
        const material = this.IA.get(componentSID);
        if (material == null) {
          continue;
        }
        existingComponentSids.add(componentSID);
        let renderPass = this.MA.get(componentSID);
        if (renderPass == null) {
          renderPass = new RenderPass(this.c);
          renderPass.toClearDepthBuffer = false;
          renderPass.isDepthTest = true;
          renderPass.setPreRenderFunction(() => this.$A(componentSID));
          renderPass.tryToSetUniqueName(`Raymarching_${componentSID}`, true);
          this.MA.set(componentSID, renderPass);
        }
        renderPass.setBufferLessFullScreenRendering(material);
        this.JA.configurePassTargets(renderPass);
        if (passes.length === 0) {
          this.XA = componentSID;
        }
        passes.push(renderPass);
      }
    }
    for (const componentSID of [...this.MA.keys()]) {
      if (!existingComponentSids.has(componentSID)) {
        this.MA.delete(componentSID);
      }
    }
    for (const componentSID of [...this.IA.keys()]) {
      if (!existingComponentSids.has(componentSID) && this.c.componentRepository.getComponent(RaymarchingComponent, componentSID) == null) {
        this.IA.delete(componentSID);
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
  $A(componentSID) {
    var _a, _b, _c;
    if (componentSID === this.XA) {
      this.applyIbl();
      this.TA();
    }
    const material = this.IA.get(componentSID);
    const component = this.c.componentRepository.getComponent(RaymarchingComponent, componentSID);
    const sceneGraph = component == null ? void 0 : component.entity.tryToGetSceneGraph();
    if (material == null || component == null || sceneGraph == null) {
      return;
    }
    material.setParameter(RAYMARCHING_COMPONENT_WORLD_MATRIX_SEMANTIC, sceneGraph.matrixInner);
    const aabb = this._getCachedAabb(component);
    material.setParameter("raymarchAabbMin", (_a = aabb == null ? void 0 : aabb.min) != null ? _a : RAYMARCHING_UNBOUNDED_AABB_MIN);
    material.setParameter("raymarchAabbMax", (_b = aabb == null ? void 0 : aabb.max) != null ? _b : RAYMARCHING_UNBOUNDED_AABB_MAX);
    (_c = this.MA.get(componentSID)) == null ? void 0 : _c.setScissorRect(this._calcScissorRect(aabb));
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
    const cached = this.SA.get(cacheKey);
    if (cached != null && cached.aabbVersion === aabbVersion && cached.matrix.length === elements.length && cached.matrix.every((value, index) => value === elements[index])) {
      return cached.aabb;
    }
    const aabb = component.calcWorldAABB();
    if (aabb == null) {
      this.SA.delete(cacheKey);
      return null;
    }
    const result = {
      min: Vector3.fromCopy3(aabb.minPoint.x, aabb.minPoint.y, aabb.minPoint.z),
      max: Vector3.fromCopy3(aabb.maxPoint.x, aabb.maxPoint.y, aabb.maxPoint.z)
    };
    this.SA.set(cacheKey, { aabbVersion, matrix: elements, aabb: result });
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
    const { width: targetWidth, height: targetHeight } = this.JA.getRenderTargetSize();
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
  UA() {
    const components = this.c.componentRepository.getComponentsWithType(RaymarchingComponent).slice();
    components.sort((a, b) => a.componentSID - b.componentSID);
    return components;
  }
  /**
   * Applies the pipeline's IBL environment to every raymarching PBR material.
   *
   * The raymarching draw is buffer-less and has no mesh renderer component, so
   * the IBL parameters that material contents normally read from the mesh
   * renderer are set on the material here instead.
   */
  applyIbl() {
    for (const material of this.getAllMaterials()) {
      this.aB(material);
    }
  }
  /**
   * Applies the pipeline's IBL environment to one raymarching material.
   * @param material - The raymarching material
   */
  aB(material) {
    var _a, _b, _c, _d, _e, _f;
    const diffuseEnvValue = material.getTextureParameter(ShaderSemantics.DiffuseEnvTexture.str);
    const specularEnvValue = material.getTextureParameter(ShaderSemantics.SpecularEnvTexture.str);
    if (diffuseEnvValue == null || specularEnvValue == null) {
      return;
    }
    const sheenEnvValue = material.getTextureParameter(ShaderSemantics.SheenEnvTexture.str);
    const ibl = this.JA.getIblEnvironment();
    const diffuse = ibl.diffuse;
    const specular = ibl.specular;
    if (diffuse == null || specular == null) {
      return;
    }
    const state = `${diffuse.objectUID}:${diffuse.isTextureReady}:${specular.objectUID}:${specular.isTextureReady}:${(_b = (_a = ibl.sheen) == null ? void 0 : _a.objectUID) != null ? _b : -1}:${(_d = (_c = ibl.sheen) == null ? void 0 : _c.isTextureReady) != null ? _d : false}:${ibl.rotation}:${ibl.diffuseContribution}:${ibl.specularContribution}:${specular.iblMipLevelSkip}`;
    if (state === this.WA.get(material.objectUID)) {
      return;
    }
    this.WA.set(material.objectUID, state);
    const sampler = diffuseEnvValue[2];
    if (diffuse.isTextureReady) {
      material.setTextureParameter(ShaderSemantics.DiffuseEnvTexture.str, diffuse, sampler);
    }
    if (specular.isTextureReady) {
      material.setTextureParameter(ShaderSemantics.SpecularEnvTexture.str, specular, sampler);
      if (sheenEnvValue != null) {
        const sheen = ((_e = ibl.sheen) == null ? void 0 : _e.isTextureReady) ? ibl.sheen : specular;
        const sheenSampler = (_f = sheenEnvValue[2]) != null ? _f : sampler;
        material.setTextureParameter(ShaderSemantics.SheenEnvTexture.str, sheen, sheenSampler);
      }
    }
    material.setParameter(
      "iblParameter",
      Vector4.fromCopy4(specular.mipmapLevelNumber, ibl.diffuseContribution, ibl.specularContribution, ibl.rotation)
    );
    material.setParameter("iblMipLevelSkip", specular.iblMipLevelSkip);
    material.setParameter("hdriFormat", Vector2.fromCopy2(diffuse.hdriFormat.index, specular.hdriFormat.index));
  }
  /**
   * Binds the resolved scene color to every raymarching material for transmission.
   *
   * This is the same reference texture the transmission materials of the transparent
   * pass sample. The raymarching expression is rendered after the opaque expressions,
   * so the texture holds the current frame. Materials without the semantic ignore the
   * call, and an identical binding is a no-op, so this is safe to run every frame.
   */
  TA() {
    const backBuffer = this.JA.getBackBuffer();
    if (backBuffer == null) {
      return;
    }
    for (const material of this.getAllMaterials()) {
      material.setTextureParameter(ShaderSemantics.BackBufferTexture.str, backBuffer.texture, backBuffer.sampler);
    }
  }
  /** Implements {@link ForwardRenderPipeline.refreshRaymarchingShadowMaterial}. */
  refreshShadowMaterials() {
    const previousRegular = this.KA;
    const previousComponentRegular = new Map(this.LA);
    this.OA = void 0;
    this.KA = void 0;
    this.PA.clear();
    this.LA.clear();
    this.RA.clear();
    this.QA = this.IA.size > 0;
    const shadowSystem = this.JA.getShadowSystem();
    if (shadowSystem == null || this.c.config.maxLightNumber <= 0) {
      return;
    }
    if (this.QA) {
      for (const component of this.UA()) {
        const componentSID = component.componentSID;
        if (!component.castShadow || !this.IA.has(componentSID)) {
          continue;
        }
        const material = createNodeBasedRaymarchingComponentShadowMaterial(
          this.c,
          component,
          "regular",
          previousComponentRegular.get(componentSID)
        );
        if (material != null) {
          this.LA.set(componentSID, material);
        }
      }
    } else {
      const castShadowJson = collectRrnJson(this.c, { castShadowOnly: true });
      if (castShadowJson.nodes.length > 0) {
        const json = castShadowJson;
        this.OA = json;
        this.KA = createNodeBasedRaymarchingShadowMaterial(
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
    return this.KA;
  }
  /** Implements {@link ForwardRenderPipeline.getRaymarchingComponentShadowMaterial}. */
  getComponentShadowMaterial(component) {
    return this.LA.get(component.componentSID);
  }
  /**
   * Provider of the SDF shadow caster passes handed to the ShadowSystem.
   */
  getShadowPassProvider() {
    return {
      hasCaster: () => this.QA ? this.LA.size > 0 : this.OA != null && this.KA != null,
      createPasses: (params) => this.bB(params),
      updatePointLightFarPlane: (shadowSlot, farPlane) => this.cB(shadowSlot, farPlane)
    };
  }
  /**
   * Returns the paraboloid shadow caster material pair for a shadow slot, creating it on
   * first use. A pair per slot is needed because the light index and the far plane are
   * material parameters, which WebGPU uploads once per frame.
   */
  dB(shadowSlot, lightComponentSID, farPlane) {
    let pair = this.PA.get(shadowSlot);
    if (pair == null) {
      const json = this.OA;
      if (json == null) {
        return void 0;
      }
      const front = createNodeBasedRaymarchingShadowMaterial(this.c, json, "paraboloidFront");
      const back = createNodeBasedRaymarchingShadowMaterial(this.c, json, "paraboloidBack");
      if (front == null || back == null) {
        return void 0;
      }
      pair = { front, back };
      this.PA.set(shadowSlot, pair);
    }
    const lightIndex = Scalar.fromCopyNumber(lightComponentSID);
    pair.front.setParameter("lightIndex", lightIndex);
    pair.back.setParameter("lightIndex", lightIndex);
    this.VA(pair, farPlane);
    return pair;
  }
  VA(pair, farPlane) {
    const value = Scalar.fromCopyNumber(farPlane);
    pair.front.setParameter("shadowFarPlane", value);
    pair.back.setParameter("shadowFarPlane", value);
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
  eB(shadowSlot, lightComponentSID, farPlane, component) {
    let slotPairs = this.RA.get(shadowSlot);
    if (slotPairs == null) {
      slotPairs = /* @__PURE__ */ new Map();
      this.RA.set(shadowSlot, slotPairs);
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
    pair.front.setParameter("lightIndex", lightIndex);
    pair.back.setParameter("lightIndex", lightIndex);
    this.VA(pair, farPlane);
    return pair;
  }
  cB(shadowSlot, farPlane) {
    const pair = this.PA.get(shadowSlot);
    if (pair != null) {
      this.VA(pair, farPlane);
    }
    const componentPairs = this.RA.get(shadowSlot);
    if (componentPairs != null) {
      for (const componentPair of componentPairs.values()) {
        this.VA(componentPair, farPlane);
      }
    }
  }
  bB(params) {
    const { lightComponent, kind, shadowSlot, farPlane } = params;
    if (this.QA) {
      const passes = [];
      for (const component of this.UA()) {
        const componentSID = component.componentSID;
        if (!component.castShadow || !this.IA.has(componentSID)) {
          continue;
        }
        let material2;
        if (kind === "regular") {
          material2 = this.LA.get(componentSID);
        } else {
          const pair = this.eB(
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
        passes.push(this.YA(material2, params));
      }
      return passes;
    }
    let material;
    if (kind === "regular") {
      material = this.KA;
    } else {
      const pair = this.dB(shadowSlot, lightComponent.componentSID, farPlane != null ? farPlane : 1e3);
      material = kind === "paraboloidFront" ? pair == null ? void 0 : pair.front : pair == null ? void 0 : pair.back;
    }
    if (material == null) {
      return [];
    }
    return [this.YA(material, params)];
  }
  /**
   * Creates one buffer-less SDF shadow caster pass with the given material.
   *
   * @param material - The component's (or merged) shadow caster material
   * @param params - The shadow map variant request
   */
  YA(material, { lightEntity, framebuffer, kind }) {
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
   * passes one frame behind. setParameter / setTextureParameter return early for identical
   * values, so the copy is cheap.
   */
  syncShadowMaterialParameters() {
    if (this.QA) {
      this.fB();
      return;
    }
    if (this.OA == null) {
      return;
    }
    const materials = [];
    if (this.KA != null) {
      materials.push(this.KA);
    }
    for (const pair of this.PA.values()) {
      materials.push(pair.front, pair.back);
    }
    const componentMaterials = this.IA;
    const legacyMaterial = this.getLegacyMaterial();
    const firstMaterial = componentMaterials.size > 0 ? componentMaterials.values().next().value : legacyMaterial;
    const copySharedParameter = (material, semantic, info) => {
      if (firstMaterial == null) {
        return;
      }
      if (CompositionType.isTexture(info.compositionType)) {
        const textureParameter = firstMaterial.getTextureParameter(semantic);
        if (textureParameter != null) {
          material.setTextureParameter(semantic, textureParameter[1], textureParameter[2]);
        }
      } else {
        const value = firstMaterial.getParameter(semantic);
        if (value != null) {
          material.setParameter(semantic, value);
        }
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
      material.setParameter("raymarchAabbMin", shadowAabbMin);
      material.setParameter("raymarchAabbMax", shadowAabbMax);
      for (const info of material.fieldsInfoArray) {
        const semantic = info.semantic;
        if (semantic.startsWith("worldMatrix_") || semantic.startsWith("raymarchObjectId_") || semantic === "raymarchAabbMin" || semantic === "raymarchAabbMax" || semantic === "lightIndex" || semantic === "shadowFarPlane") {
          continue;
        }
        const suffixed = /^(.*)_(\d+)$/.exec(semantic);
        const componentMaterial = suffixed != null ? componentMaterials.get(Number(suffixed[2])) : void 0;
        if (componentMaterial != null) {
          const baseSemantic = suffixed[1];
          if (CompositionType.isTexture(info.compositionType)) {
            const textureParameter = componentMaterial.getTextureParameter(baseSemantic);
            if (textureParameter != null) {
              material.setTextureParameter(semantic, textureParameter[1], textureParameter[2]);
            }
          } else {
            const value = componentMaterial.getParameter(baseSemantic);
            if (value != null) {
              material.setParameter(semantic, value);
            }
          }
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
          material.setParameter(`worldMatrix_${raymarchingComponent.componentSID}`, sceneGraph.matrixInner);
        }
        material.setParameter(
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
  fB() {
    var _a, _b;
    for (const component of this.UA()) {
      const componentSID = component.componentSID;
      if (!component.castShadow) {
        continue;
      }
      const visibleMaterial = this.IA.get(componentSID);
      if (visibleMaterial == null) {
        continue;
      }
      const shadowMaterials = [];
      const regular = this.LA.get(componentSID);
      if (regular != null) {
        shadowMaterials.push(regular);
      }
      for (const slotPairs of this.RA.values()) {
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
          shadowMaterial.setParameter(RAYMARCHING_COMPONENT_WORLD_MATRIX_SEMANTIC, worldMatrix);
        }
        shadowMaterial.setParameter("raymarchAabbMin", aabbMin);
        shadowMaterial.setParameter("raymarchAabbMax", aabbMax);
        for (const info of shadowMaterial.fieldsInfoArray) {
          const semantic = info.semantic;
          if (semantic === RAYMARCHING_COMPONENT_WORLD_MATRIX_SEMANTIC || semantic === "raymarchAabbMin" || semantic === "raymarchAabbMax" || semantic === "lightIndex" || semantic === "shadowFarPlane") {
            continue;
          }
          if (CompositionType.isTexture(info.compositionType)) {
            const textureParameter = visibleMaterial.getTextureParameter(semantic);
            if (textureParameter != null) {
              shadowMaterial.setTextureParameter(semantic, textureParameter[1], textureParameter[2]);
            }
          } else {
            const value = visibleMaterial.getParameter(semantic);
            if (value != null) {
              shadowMaterial.setParameter(semantic, value);
            }
          }
        }
      }
    }
  }
};
export {
  RaymarchingRenderer
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vcmVuZGVyZXIvcGlwZWxpbmVzL1JheW1hcmNoaW5nUmVuZGVyZXIudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB0eXBlIHsgU2hhZGVyTm9kZUpzb24gfSBmcm9tICcuLi8uLi8uLi90eXBlcy9TaGFkZXJOb2RlSnNvbic7XG5pbXBvcnQgeyBDYW1lcmFDb21wb25lbnQgfSBmcm9tICcuLi8uLi9jb21wb25lbnRzL0NhbWVyYS9DYW1lcmFDb21wb25lbnQnO1xuaW1wb3J0IHsgUmF5bWFyY2hpbmdDb21wb25lbnQgfSBmcm9tICcuLi8uLi9jb21wb25lbnRzL1JheW1hcmNoaW5nL1JheW1hcmNoaW5nQ29tcG9uZW50JztcbmltcG9ydCB7IENvbXBvc2l0aW9uVHlwZSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zJztcbmltcG9ydCB7IFNoYWRlclNlbWFudGljcyB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1NoYWRlclNlbWFudGljcyc7XG5pbXBvcnQgdHlwZSB7IFNoYWRlclNlbWFudGljc0luZm8gfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9TaGFkZXJTZW1hbnRpY3NJbmZvJztcbmltcG9ydCB7XG4gIGNvbGxlY3RScm5Kc29uLFxuICBjcmVhdGVOb2RlQmFzZWRSYXltYXJjaGluZ0NvbXBvbmVudFNoYWRvd01hdGVyaWFsLFxuICBjcmVhdGVOb2RlQmFzZWRSYXltYXJjaGluZ1NoYWRvd01hdGVyaWFsLFxuICBSQVlNQVJDSElOR19DT01QT05FTlRfV09STERfTUFUUklYX1NFTUFOVElDLFxufSBmcm9tICcuLi8uLi9oZWxwZXJzL21hdGVyaWFscy9jcmVhdGVOb2RlQmFzZWRSYXltYXJjaGluZ01hdGVyaWFscyc7XG5pbXBvcnQgdHlwZSB7XG4gIFJheW1hcmNoaW5nU2hhZG93UGFzc1BhcmFtcyxcbiAgUmF5bWFyY2hpbmdTaGFkb3dQYXNzUHJvdmlkZXIsXG4gIFNoYWRvd1N5c3RlbSxcbn0gZnJvbSAnLi4vLi4vaGVscGVycy9TaGFkb3cvU2hhZG93U3lzdGVtJztcbmltcG9ydCB0eXBlIHsgTWF0ZXJpYWwgfSBmcm9tICcuLi8uLi9tYXRlcmlhbHMvY29yZS9NYXRlcmlhbCc7XG5pbXBvcnQgeyBTY2FsYXIgfSBmcm9tICcuLi8uLi9tYXRoL1NjYWxhcic7XG5pbXBvcnQgeyBWZWN0b3IyIH0gZnJvbSAnLi4vLi4vbWF0aC9WZWN0b3IyJztcbmltcG9ydCB7IFZlY3RvcjMgfSBmcm9tICcuLi8uLi9tYXRoL1ZlY3RvcjMnO1xuaW1wb3J0IHsgVmVjdG9yNCB9IGZyb20gJy4uLy4uL21hdGgvVmVjdG9yNCc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uLy4uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHR5cGUgeyBBYnN0cmFjdFRleHR1cmUgfSBmcm9tICcuLi8uLi90ZXh0dXJlcy9BYnN0cmFjdFRleHR1cmUnO1xuaW1wb3J0IHR5cGUgeyBDdWJlVGV4dHVyZSB9IGZyb20gJy4uLy4uL3RleHR1cmVzL0N1YmVUZXh0dXJlJztcbmltcG9ydCB0eXBlIHsgU2FtcGxlciB9IGZyb20gJy4uLy4uL3RleHR1cmVzL1NhbXBsZXInO1xuaW1wb3J0IHsgRXhwcmVzc2lvbiB9IGZyb20gJy4uL0V4cHJlc3Npb24nO1xuaW1wb3J0IHsgUmVuZGVyUGFzcyB9IGZyb20gJy4uL1JlbmRlclBhc3MnO1xuXG4vKiogQm91bmRzIHRoYXQgZG8gbm90IGNsaXAgYSByYXk6IHVzZWQgd2hlbiBhbiBTREYgaGFzIG5vIGZpbml0ZSB3b3JsZCBBQUJCLiAqL1xuY29uc3QgUkFZTUFSQ0hJTkdfVU5CT1VOREVEX0FBQkJfTUlOID0gT2JqZWN0LmZyZWV6ZShWZWN0b3IzLmZyb21Db3B5MygtMWUyMCwgLTFlMjAsIC0xZTIwKSk7XG5jb25zdCBSQVlNQVJDSElOR19VTkJPVU5ERURfQUFCQl9NQVggPSBPYmplY3QuZnJlZXplKFZlY3RvcjMuZnJvbUNvcHkzKDFlMjAsIDFlMjAsIDFlMjApKTtcblxuLyoqIENhY2hlZCB3b3JsZCBBQUJCIG9mIG9uZSBTREYgY29tcG9uZW50IChpbnZhbGlkYXRlZCBieSB2ZXJzaW9uIG9yIHdvcmxkIG1hdHJpeCkuICovXG5leHBvcnQgdHlwZSBSYXltYXJjaGluZ0FhYmIgPSB7XG4gIG1pbjogVmVjdG9yMztcbiAgbWF4OiBWZWN0b3IzO1xufTtcblxuLyoqIFRoZSBJQkwgZW52aXJvbm1lbnQgb2YgdGhlIHBpcGVsaW5lLCBhcHBsaWVkIHRvIHRoZSByYXltYXJjaGluZyBQQlIgbWF0ZXJpYWxzLiAqL1xuZXhwb3J0IHR5cGUgUmF5bWFyY2hpbmdJYmxFbnZpcm9ubWVudCA9IHtcbiAgZGlmZnVzZT86IEN1YmVUZXh0dXJlO1xuICBzcGVjdWxhcj86IEN1YmVUZXh0dXJlO1xuICBzaGVlbj86IEN1YmVUZXh0dXJlO1xuICByb3RhdGlvbjogbnVtYmVyO1xuICBkaWZmdXNlQ29udHJpYnV0aW9uOiBudW1iZXI7XG4gIHNwZWN1bGFyQ29udHJpYnV0aW9uOiBudW1iZXI7XG59O1xuXG4vKipcbiAqIFRoZSBwaXBlbGluZSBzdGF0ZSB0aGF0IHRoZSByYXltYXJjaGluZyByZW5kZXJlciByZWFkcy4ge0BsaW5rIEZvcndhcmRSZW5kZXJQaXBlbGluZX0gaW1wbGVtZW50cyBpdC5cbiAqL1xuZXhwb3J0IGludGVyZmFjZSBSYXltYXJjaGluZ1JlbmRlcmVySG9zdCB7XG4gIC8qKiBTaXplIG9mIHRoZSBtYWluIHJlbmRlciB0YXJnZXQgaW4gcGl4ZWxzLCB1c2VkIGZvciB0aGUgc2Npc3NvciByZWN0YW5nbGVzIG9mIHRoZSBTREZzLiAqL1xuICBnZXRSZW5kZXJUYXJnZXRTaXplKCk6IHsgd2lkdGg6IG51bWJlcjsgaGVpZ2h0OiBudW1iZXIgfTtcbiAgLyoqIFRoZSBzaGFkb3cgc3lzdGVtLCBpZiBzaGFkb3dzIGFyZSBlbmFibGVkLiAqL1xuICBnZXRTaGFkb3dTeXN0ZW0oKTogU2hhZG93U3lzdGVtIHwgdW5kZWZpbmVkO1xuICAvKiogUG9pbnRzIGEgYnVmZmVyLWxlc3MgZnVsbC1zY3JlZW4gcGFzcyBhdCB0aGUgcGlwZWxpbmUncyBtYWluIHJlbmRlciB0YXJnZXRzLiAqL1xuICBjb25maWd1cmVQYXNzVGFyZ2V0cyhyZW5kZXJQYXNzOiBSZW5kZXJQYXNzKTogdm9pZDtcbiAgLyoqIFRoZSBjdXJyZW50IElCTCBlbnZpcm9ubWVudC4gKi9cbiAgZ2V0SWJsRW52aXJvbm1lbnQoKTogUmF5bWFyY2hpbmdJYmxFbnZpcm9ubWVudDtcbiAgLyoqIFRoZSByZXNvbHZlZCBzY2VuZSBjb2xvciB0aGF0IHRyYW5zbWlzc2lvbiBzYW1wbGVzLCBvciB1bmRlZmluZWQgaWYgdGhlcmUgaXMgbm9uZS4gKi9cbiAgZ2V0QmFja0J1ZmZlcigpOiB7IHRleHR1cmU6IEFic3RyYWN0VGV4dHVyZTsgc2FtcGxlcjogU2FtcGxlciB9IHwgdW5kZWZpbmVkO1xuICAvKiogUmVidWlsZHMgdGhlIGZyYW1lJ3MgZXhwcmVzc2lvbiBvcmRlciwgaWYgdGhlIHBpcGVsaW5lIGlzIHNldCB1cC4gKi9cbiAgcmVxdWVzdEV4cHJlc3Npb25SZWJ1aWxkKCk6IHZvaWQ7XG59XG5cbi8qKlxuICogUmVuZGVycyB0aGUgcmF5bWFyY2hpbmcgKFNERikgb2JqZWN0cyBmb3Ige0BsaW5rIEZvcndhcmRSZW5kZXJQaXBlbGluZX0uXG4gKlxuICogSXQgb3ducyB0aGUgcmF5bWFyY2hpbmcgbWF0ZXJpYWxzIChvbmUgcGVyIGNvbXBvbmVudCwgb3IgdGhlIGxlZ2FjeSBtZXJnZWQgbWF0ZXJpYWwpLFxuICogdGhlaXIgYnVmZmVyLWxlc3MgZnVsbC1zY3JlZW4gcGFzc2VzLCB0aGUgU0RGIHNoYWRvdyBjYXN0ZXIgbWF0ZXJpYWxzIGFuZCBwYXNzZXMgdGhhdFxuICogdGhlIFNoYWRvd1N5c3RlbSByZW5kZXJzLCBhbmQgdGhlIHBlci1mcmFtZSB1cGRhdGVzIG9mIGFsbCBvZiB0aGVtICh3b3JsZCBtYXRyaWNlcyxcbiAqIEFBQkIgY2xpcHBpbmcsIHNjaXNzb3IgcmVjdGFuZ2xlcywgSUJMIGFuZCBiYWNrIGJ1ZmZlciBiaW5kaW5ncywgc2hhZG93IHBhcmFtZXRlcnMpLlxuICogVGhlIHBpcGVsaW5lIGRlY2lkZXMgd2hlcmUgaXRzIGV4cHJlc3Npb24gcnVucyBpbiB0aGUgZnJhbWUuXG4gKi9cbmV4cG9ydCBjbGFzcyBSYXltYXJjaGluZ1JlbmRlcmVyIHtcbiAgcHJpdmF0ZSBfX2VuZ2luZTogRW5naW5lO1xuICBwcml2YXRlIF9faG9zdDogUmF5bWFyY2hpbmdSZW5kZXJlckhvc3Q7XG4gIC8qKiBJQkwgc3RhdGUgYWxyZWFkeSBhcHBsaWVkIHRvIGVhY2ggbWF0ZXJpYWwgKGJ5IG1hdGVyaWFsIG9iamVjdCBVSUQpLiAqL1xuICBwcml2YXRlIF9faWJsU3RhdGVzID0gbmV3IE1hcDxudW1iZXIsIHN0cmluZz4oKTtcbiAgLyoqIFBlci1jb21wb25lbnQgcmF5bWFyY2hpbmcgbWF0ZXJpYWxzIGFuZCB0aGVpciBidWZmZXItbGVzcyBmdWxsLXNjcmVlbiBwYXNzZXMuICovXG4gIHByaXZhdGUgX19jb21wb25lbnRNYXRlcmlhbHMgPSBuZXcgTWFwPG51bWJlciwgTWF0ZXJpYWw+KCk7XG4gIHByaXZhdGUgX19jb21wb25lbnRQYXNzZXMgPSBuZXcgTWFwPG51bWJlciwgUmVuZGVyUGFzcz4oKTtcbiAgLyoqIFNJRCBvZiB0aGUgZmlyc3QgcGVyLWNvbXBvbmVudCBwYXNzIChpdCBhcHBsaWVzIHRoZSBwZXItZnJhbWUgc2hhcmVkIG1hdGVyaWFsIHNldHVwKS4gKi9cbiAgcHJpdmF0ZSBfX2ZpcnN0Q29tcG9uZW50UGFzc1NJRCA9IC0xO1xuICAvKiogQ2FjaGVkIHdvcmxkIEFBQkJzIG9mIHRoZSBTREZzLCB1c2VkIGZvciByYXkgaW50ZXJ2YWwgY2xpcHBpbmcgYW5kIHNjaXNzb3JzLiAqL1xuICBwcml2YXRlIF9fYWFiYkNhY2hlID0gbmV3IE1hcDxudW1iZXIsIHsgYWFiYlZlcnNpb246IG51bWJlcjsgbWF0cml4OiBudW1iZXJbXTsgYWFiYjogUmF5bWFyY2hpbmdBYWJiIH0+KCk7XG4gIHByaXZhdGUgX19leHByZXNzaW9uPzogRXhwcmVzc2lvbjtcbiAgLyoqIFRoZSBwYXNzIG9mIHRoZSBsZWdhY3kgbWVyZ2VkIG1hdGVyaWFsLiAqL1xuICBwcml2YXRlIF9fbGVnYWN5UmVuZGVyUGFzcz86IFJlbmRlclBhc3M7XG4gIC8qKiBUaGUgbWVyZ2VkIFNERiBncmFwaCBvZiB0aGUgc2hhZG93LWNhc3RpbmcgY29tcG9uZW50cy4gKi9cbiAgcHJpdmF0ZSBfX3NoYWRvd0pzb24/OiBTaGFkZXJOb2RlSnNvbjtcbiAgcHJpdmF0ZSBfX3NoYWRvd1JlZ3VsYXJNYXRlcmlhbD86IE1hdGVyaWFsO1xuICAvKiogUG9pbnQgbGlnaHQgcGFyYWJvbG9pZCBzaGFkb3cgbWF0ZXJpYWxzLCBvbmUgZnJvbnQvYmFjayBwYWlyIHBlciBzaGFkb3cgc2xvdC4gKi9cbiAgcHJpdmF0ZSBfX3NoYWRvd1BvaW50U2xvdHMgPSBuZXcgTWFwPG51bWJlciwgeyBmcm9udDogTWF0ZXJpYWw7IGJhY2s6IE1hdGVyaWFsIH0+KCk7XG4gIC8qKiBXaGV0aGVyIHRoZSBTREYgc2hhZG93IGNhc3RlcnMgYXJlIHNwbGl0IHBlciBjb21wb25lbnQgKG1pcnJvcnMgdGhlIHZpc2libGUgbWF0ZXJpYWxzKS4gKi9cbiAgcHJpdmF0ZSBfX2lzQ29tcG9uZW50U2hhZG93TW9kZSA9IGZhbHNlO1xuICAvKiogUGVyLWNvbXBvbmVudCByZWd1bGFyIChzcG90IC8gZGlyZWN0aW9uYWwpIFNERiBzaGFkb3cgY2FzdGVyIG1hdGVyaWFscy4gKi9cbiAgcHJpdmF0ZSBfX2NvbXBvbmVudFNoYWRvd1JlZ3VsYXJNYXRlcmlhbHMgPSBuZXcgTWFwPG51bWJlciwgTWF0ZXJpYWw+KCk7XG4gIC8qKiBQZXIgc2hhZG93IHNsb3QsIHBlciBjb21wb25lbnQgcGFyYWJvbG9pZCBmcm9udC9iYWNrIFNERiBzaGFkb3cgY2FzdGVyIG1hdGVyaWFscy4gKi9cbiAgcHJpdmF0ZSBfX2NvbXBvbmVudFNoYWRvd1BvaW50U2xvdHMgPSBuZXcgTWFwPG51bWJlciwgTWFwPG51bWJlciwgeyBmcm9udDogTWF0ZXJpYWw7IGJhY2s6IE1hdGVyaWFsIH0+PigpO1xuXG4gIGNvbnN0cnVjdG9yKGVuZ2luZTogRW5naW5lLCBob3N0OiBSYXltYXJjaGluZ1JlbmRlcmVySG9zdCkge1xuICAgIHRoaXMuX19lbmdpbmUgPSBlbmdpbmU7XG4gICAgdGhpcy5fX2hvc3QgPSBob3N0O1xuICB9XG5cbiAgLyoqXG4gICAqIERyb3BzIHRoZSBwYXNzZXMgYW5kIHNoYWRvdyBjYXN0ZXIgbWF0ZXJpYWxzIHRoYXQgcmVmZXJlbmNlIHRoZSBwaXBlbGluZSdzIHJlbmRlciB0YXJnZXRzXG4gICAqIGFuZCBzaGFkb3cgbWFwcywgd2hlbiB0aGUgcGlwZWxpbmUgZGVzdHJveXMgaXRzIHJlc291cmNlcy4gVGhlIHZpc2libGUgbWF0ZXJpYWxzIGFyZSBrZXB0OlxuICAgKiB0aGUgY29tcG9uZW50IG1hdGVyaWFscyBzdGF5IGFzc2lnbmVkLCBhbmQgdGhlIHBpcGVsaW5lIHJlYXNzaWducyB0aGUgbGVnYWN5IG1hdGVyaWFsLlxuICAgKi9cbiAgcmVzZXRSZXNvdXJjZXMoKSB7XG4gICAgdGhpcy5fX2V4cHJlc3Npb24gPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX3NoYWRvd0pzb24gPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX3NoYWRvd1JlZ3VsYXJNYXRlcmlhbCA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fc2hhZG93UG9pbnRTbG90cy5jbGVhcigpO1xuICAgIHRoaXMuX19pc0NvbXBvbmVudFNoYWRvd01vZGUgPSBmYWxzZTtcbiAgICB0aGlzLl9fY29tcG9uZW50U2hhZG93UmVndWxhck1hdGVyaWFscy5jbGVhcigpO1xuICAgIHRoaXMuX19jb21wb25lbnRTaGFkb3dQb2ludFNsb3RzLmNsZWFyKCk7XG4gICAgLy8gVGhlIHBhc3NlcyByZWZlcmVuY2UgdGhlIGRlc3Ryb3llZCBmcmFtZSBidWZmZXJzOyB0aGV5IGFyZSByZWNyZWF0ZWQgb24gc2V0dXAuXG4gICAgdGhpcy5fX2NvbXBvbmVudFBhc3Nlcy5jbGVhcigpO1xuICAgIHRoaXMuX19hYWJiQ2FjaGUuY2xlYXIoKTtcbiAgICB0aGlzLl9faWJsU3RhdGVzLmNsZWFyKCk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyB0aGUgbGVnYWN5IG1lcmdlZCByYXltYXJjaGluZyBwYXNzIGZvciB0aGUgcGlwZWxpbmUncyBjdXJyZW50IHJlbmRlciB0YXJnZXRzLlxuICAgKiBUaGUgbmV3IHBhc3MgaGFzIG5vIG1hdGVyaWFsOiB0aGUgcGlwZWxpbmUgcmVhc3NpZ25zIGl0IHdpdGgge0BsaW5rIHNldExlZ2FjeU1hdGVyaWFsfVxuICAgKiBhZnRlciBhIHJlc2l6ZS5cbiAgICovXG4gIHNldHVwTGVnYWN5UGFzcygpIHtcbiAgICBjb25zdCBleHByZXNzaW9uID0gbmV3IEV4cHJlc3Npb24oKTtcbiAgICBleHByZXNzaW9uLnRyeVRvU2V0VW5pcXVlTmFtZSgnUmF5bWFyY2hpbmcnLCB0cnVlKTtcbiAgICBjb25zdCByZW5kZXJQYXNzID0gbmV3IFJlbmRlclBhc3ModGhpcy5fX2VuZ2luZSk7XG4gICAgcmVuZGVyUGFzcy50b0NsZWFyRGVwdGhCdWZmZXIgPSBmYWxzZTtcbiAgICByZW5kZXJQYXNzLmlzRGVwdGhUZXN0ID0gdHJ1ZTtcbiAgICB0aGlzLl9faG9zdC5jb25maWd1cmVQYXNzVGFyZ2V0cyhyZW5kZXJQYXNzKTtcbiAgICByZW5kZXJQYXNzLnNldFByZVJlbmRlckZ1bmN0aW9uKCgpID0+IHRoaXMuX19wcmVwYXJlTGVnYWN5UGFzcyhyZW5kZXJQYXNzKSk7XG5cbiAgICBleHByZXNzaW9uLmFkZFJlbmRlclBhc3NlcyhbcmVuZGVyUGFzc10pO1xuICAgIHJlbmRlclBhc3MudHJ5VG9TZXRVbmlxdWVOYW1lKCdSYXltYXJjaGluZycsIHRydWUpO1xuXG4gICAgdGhpcy5fX2V4cHJlc3Npb24gPSBleHByZXNzaW9uO1xuICAgIHRoaXMuX19sZWdhY3lSZW5kZXJQYXNzID0gcmVuZGVyUGFzcztcbiAgfVxuXG4gIC8qKlxuICAgKiBQZXItZnJhbWUgc2V0dXAgb2YgdGhlIGxlZ2FjeSBtZXJnZWQgcmF5bWFyY2hpbmcgcGFzcy5cbiAgICpcbiAgICogVGhlIG1lcmdlZCBtYXRlcmlhbCBldmFsdWF0ZXMgZXZlcnkgY29tcG9uZW50J3MgZ3JhcGggaW4gb25lIGRpc3RhbmNlIGZ1bmN0aW9uLFxuICAgKiBzbyB0aGUgb2JqZWN0IGlkIGFuZCB3b3JsZCBtYXRyaXggdW5pZm9ybXMgYXJlIHBvc3RmaXhlZCB3aXRoIHRoZSBjb21wb25lbnQgU0lELFxuICAgKiBhbmQgdGhlIG1hcmNoIGlzIGNsaXBwZWQgdG8gdGhlIHVuaW9uIG9mIGFsbCBjb21wb25lbnQgQUFCQnMuXG4gICAqXG4gICAqIEBwYXJhbSByZW5kZXJQYXNzIC0gVGhlIGxlZ2FjeSByYXltYXJjaGluZyBwYXNzXG4gICAqL1xuICBwcml2YXRlIF9fcHJlcGFyZUxlZ2FjeVBhc3MocmVuZGVyUGFzczogUmVuZGVyUGFzcykge1xuICAgIHRoaXMuYXBwbHlJYmwoKTtcbiAgICB0aGlzLl9fYXBwbHlCYWNrQnVmZmVyVGV4dHVyZSgpO1xuICAgIGNvbnN0IG1hdGVyaWFsID0gcmVuZGVyUGFzcy5tYXRlcmlhbDtcbiAgICBpZiAobWF0ZXJpYWwgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCByYXltYXJjaGluZ0NvbXBvbmVudHMgPSB0aGlzLl9fZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50c1dpdGhUeXBlKFxuICAgICAgUmF5bWFyY2hpbmdDb21wb25lbnRcbiAgICApIGFzIFJheW1hcmNoaW5nQ29tcG9uZW50W107XG4gICAgbGV0IHVuaW9uTWluWCA9IE51bWJlci5QT1NJVElWRV9JTkZJTklUWTtcbiAgICBsZXQgdW5pb25NaW5ZID0gTnVtYmVyLlBPU0lUSVZFX0lORklOSVRZO1xuICAgIGxldCB1bmlvbk1pblogPSBOdW1iZXIuUE9TSVRJVkVfSU5GSU5JVFk7XG4gICAgbGV0IHVuaW9uTWF4WCA9IE51bWJlci5ORUdBVElWRV9JTkZJTklUWTtcbiAgICBsZXQgdW5pb25NYXhZID0gTnVtYmVyLk5FR0FUSVZFX0lORklOSVRZO1xuICAgIGxldCB1bmlvbk1heFogPSBOdW1iZXIuTkVHQVRJVkVfSU5GSU5JVFk7XG4gICAgbGV0IHVuaW9uYWJsZSA9IHJheW1hcmNoaW5nQ29tcG9uZW50cy5sZW5ndGggPiAwO1xuICAgIGZvciAoY29uc3QgcmF5bWFyY2hpbmdDb21wb25lbnQgb2YgcmF5bWFyY2hpbmdDb21wb25lbnRzKSB7XG4gICAgICBjb25zdCBzY2VuZUdyYXBoID0gcmF5bWFyY2hpbmdDb21wb25lbnQuZW50aXR5LnRyeVRvR2V0U2NlbmVHcmFwaCgpO1xuICAgICAgaWYgKHNjZW5lR3JhcGggIT0gbnVsbCkge1xuICAgICAgICBtYXRlcmlhbC5zZXRQYXJhbWV0ZXIoYHdvcmxkTWF0cml4XyR7cmF5bWFyY2hpbmdDb21wb25lbnQuY29tcG9uZW50U0lEfWAsIHNjZW5lR3JhcGgubWF0cml4SW5uZXIpO1xuICAgICAgICAvLyBUaGUgb2JqZWN0IGlkIGlzIHRoZSBzdGFibGUgY29tcG9uZW50IFNJRCwgbWF0Y2hpbmcgdGhlIG5vZGUgaWQgcHJlZml4XG4gICAgICAgIC8vIHVzZWQgd2hlbiB0aGUgZ3JhcGhzIGFyZSBtZXJnZWQgKGNvbGxlY3RScm5Kc29uKS5cbiAgICAgICAgbWF0ZXJpYWwuc2V0UGFyYW1ldGVyKFxuICAgICAgICAgIGByYXltYXJjaE9iamVjdElkXyR7cmF5bWFyY2hpbmdDb21wb25lbnQuY29tcG9uZW50U0lEfWAsXG4gICAgICAgICAgU2NhbGFyLmZyb21Db3B5TnVtYmVyKHJheW1hcmNoaW5nQ29tcG9uZW50LmNvbXBvbmVudFNJRClcbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IGFhYmIgPSB0aGlzLl9nZXRDYWNoZWRBYWJiKHJheW1hcmNoaW5nQ29tcG9uZW50KTtcbiAgICAgIGlmIChhYWJiID09IG51bGwpIHtcbiAgICAgICAgdW5pb25hYmxlID0gZmFsc2U7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgdW5pb25NaW5YID0gTWF0aC5taW4odW5pb25NaW5YLCBhYWJiLm1pbi54KTtcbiAgICAgIHVuaW9uTWluWSA9IE1hdGgubWluKHVuaW9uTWluWSwgYWFiYi5taW4ueSk7XG4gICAgICB1bmlvbk1pblogPSBNYXRoLm1pbih1bmlvbk1pblosIGFhYmIubWluLnopO1xuICAgICAgdW5pb25NYXhYID0gTWF0aC5tYXgodW5pb25NYXhYLCBhYWJiLm1heC54KTtcbiAgICAgIHVuaW9uTWF4WSA9IE1hdGgubWF4KHVuaW9uTWF4WSwgYWFiYi5tYXgueSk7XG4gICAgICB1bmlvbk1heFogPSBNYXRoLm1heCh1bmlvbk1heFosIGFhYmIubWF4LnopO1xuICAgIH1cbiAgICBpZiAodW5pb25hYmxlKSB7XG4gICAgICBtYXRlcmlhbC5zZXRQYXJhbWV0ZXIoJ3JheW1hcmNoQWFiYk1pbicsIFZlY3RvcjMuZnJvbUNvcHkzKHVuaW9uTWluWCwgdW5pb25NaW5ZLCB1bmlvbk1pblopKTtcbiAgICAgIG1hdGVyaWFsLnNldFBhcmFtZXRlcigncmF5bWFyY2hBYWJiTWF4JywgVmVjdG9yMy5mcm9tQ29weTModW5pb25NYXhYLCB1bmlvbk1heFksIHVuaW9uTWF4WikpO1xuICAgIH0gZWxzZSB7XG4gICAgICBtYXRlcmlhbC5zZXRQYXJhbWV0ZXIoJ3JheW1hcmNoQWFiYk1pbicsIFJBWU1BUkNISU5HX1VOQk9VTkRFRF9BQUJCX01JTik7XG4gICAgICBtYXRlcmlhbC5zZXRQYXJhbWV0ZXIoJ3JheW1hcmNoQWFiYk1heCcsIFJBWU1BUkNISU5HX1VOQk9VTkRFRF9BQUJCX01BWCk7XG4gICAgfVxuICB9XG5cbiAgLyoqIEltcGxlbWVudHMge0BsaW5rIEZvcndhcmRSZW5kZXJQaXBlbGluZS5zZXRSYXltYXJjaGluZ01hdGVyaWFsfS4gKi9cbiAgc2V0TGVnYWN5TWF0ZXJpYWwobWF0ZXJpYWw6IE1hdGVyaWFsKSB7XG4gICAgdGhpcy5fX2xlZ2FjeVJlbmRlclBhc3M/LnNldEJ1ZmZlckxlc3NGdWxsU2NyZWVuUmVuZGVyaW5nKG1hdGVyaWFsKTtcbiAgICB0aGlzLmFwcGx5SWJsKCk7XG4gICAgdGhpcy5fX2FwcGx5QmFja0J1ZmZlclRleHR1cmUoKTtcbiAgICAvLyBUaGUgcmF5bWFyY2hpbmcgbWF0ZXJpYWwgaXMgbm90IHBhcnQgb2YgYW55IG1lc2ggcHJpbWl0aXZlLCBzbyB0aGUgc2hhZG93XG4gICAgLy8gcGFyYW1ldGVycyBvZiB0aGUgbGFzdCBzaGFkb3cgcGFzcyBzZXR1cCBoYXZlIHRvIGJlIGFwcGxpZWQgZXhwbGljaXRseS5cbiAgICB0aGlzLl9faG9zdC5nZXRTaGFkb3dTeXN0ZW0oKT8uYXBwbHlTaGFkb3dQYXJhbWV0ZXJzVG9NYXRlcmlhbHMoW21hdGVyaWFsXSk7XG4gICAgLy8gVGhlIFNERiBncmFwaCBtYXkgaGF2ZSBjaGFuZ2VkLCBzbyB0aGUgc2hhZG93IGNhc3RlciBtYXRlcmlhbHMgYXJlIHJlYnVpbHQgZnJvbSBpdC5cbiAgICB0aGlzLnJlZnJlc2hTaGFkb3dNYXRlcmlhbHMoKTtcbiAgICAvLyBBIHRyYW5zbWlzc2lvbiBtYXRlcmlhbCBzYW1wbGVzIHRoZSBzY2VuZSBjb2xvciBiZWhpbmQgdGhlIFNERiwgc28gdGhlIHBhc3MgaGFzXG4gICAgLy8gdG8gcnVuIGFmdGVyIHRoZSBvcGFxdWUgZXhwcmVzc2lvbnMuIFJlYnVpbGQgdGhlIGZyYW1lIGV4cHJlc3Npb24gb3JkZXIuXG4gICAgdGhpcy5fX2hvc3QucmVxdWVzdEV4cHJlc3Npb25SZWJ1aWxkKCk7XG4gIH1cblxuICAvKiogSW1wbGVtZW50cyB7QGxpbmsgRm9yd2FyZFJlbmRlclBpcGVsaW5lLmdldFJheW1hcmNoaW5nTWF0ZXJpYWx9LiAqL1xuICBnZXRMZWdhY3lNYXRlcmlhbCgpOiBNYXRlcmlhbCB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19sZWdhY3lSZW5kZXJQYXNzPy5tYXRlcmlhbDtcbiAgfVxuXG4gIC8qKiBJbXBsZW1lbnRzIHtAbGluayBGb3J3YXJkUmVuZGVyUGlwZWxpbmUuc2V0UmF5bWFyY2hpbmdDb21wb25lbnRNYXRlcmlhbH0uICovXG4gIHNldENvbXBvbmVudE1hdGVyaWFsKGNvbXBvbmVudDogUmF5bWFyY2hpbmdDb21wb25lbnQsIG1hdGVyaWFsOiBNYXRlcmlhbCkge1xuICAgIHRoaXMuX19jb21wb25lbnRNYXRlcmlhbHMuc2V0KGNvbXBvbmVudC5jb21wb25lbnRTSUQsIG1hdGVyaWFsKTtcbiAgICB0aGlzLmFwcGx5SWJsKCk7XG4gICAgdGhpcy5fX2FwcGx5QmFja0J1ZmZlclRleHR1cmUoKTtcbiAgICAvLyBUaGUgcmF5bWFyY2hpbmcgbWF0ZXJpYWwgaXMgbm90IHBhcnQgb2YgYW55IG1lc2ggcHJpbWl0aXZlLCBzbyB0aGUgc2hhZG93XG4gICAgLy8gcGFyYW1ldGVycyBvZiB0aGUgbGFzdCBzaGFkb3cgcGFzcyBzZXR1cCBoYXZlIHRvIGJlIGFwcGxpZWQgZXhwbGljaXRseS5cbiAgICB0aGlzLl9faG9zdC5nZXRTaGFkb3dTeXN0ZW0oKT8uYXBwbHlTaGFkb3dQYXJhbWV0ZXJzVG9NYXRlcmlhbHMoW21hdGVyaWFsXSk7XG4gICAgLy8gVGhlIFNERiBncmFwaCBtYXkgaGF2ZSBjaGFuZ2VkLCBzbyB0aGUgc2hhZG93IGNhc3RlciBtYXRlcmlhbHMgYXJlIHJlYnVpbHQgZnJvbSBpdC5cbiAgICB0aGlzLnJlZnJlc2hTaGFkb3dNYXRlcmlhbHMoKTtcbiAgICB0aGlzLl9faG9zdC5yZXF1ZXN0RXhwcmVzc2lvblJlYnVpbGQoKTtcbiAgfVxuXG4gIC8qKiBJbXBsZW1lbnRzIHtAbGluayBGb3J3YXJkUmVuZGVyUGlwZWxpbmUuZ2V0UmF5bWFyY2hpbmdDb21wb25lbnRNYXRlcmlhbH0uICovXG4gIGdldENvbXBvbmVudE1hdGVyaWFsKGNvbXBvbmVudDogUmF5bWFyY2hpbmdDb21wb25lbnQpOiBNYXRlcmlhbCB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19jb21wb25lbnRNYXRlcmlhbHMuZ2V0KGNvbXBvbmVudC5jb21wb25lbnRTSUQpO1xuICB9XG5cbiAgLyoqIEltcGxlbWVudHMge0BsaW5rIEZvcndhcmRSZW5kZXJQaXBlbGluZS5yZW1vdmVSYXltYXJjaGluZ0NvbXBvbmVudE1hdGVyaWFsfS4gKi9cbiAgcmVtb3ZlQ29tcG9uZW50TWF0ZXJpYWwoY29tcG9uZW50OiBSYXltYXJjaGluZ0NvbXBvbmVudCkge1xuICAgIGlmICh0aGlzLl9fY29tcG9uZW50TWF0ZXJpYWxzLmRlbGV0ZShjb21wb25lbnQuY29tcG9uZW50U0lEKSkge1xuICAgICAgdGhpcy5yZWZyZXNoU2hhZG93TWF0ZXJpYWxzKCk7XG4gICAgICB0aGlzLl9faG9zdC5yZXF1ZXN0RXhwcmVzc2lvblJlYnVpbGQoKTtcbiAgICB9XG4gIH1cblxuICAvKiogQWxsIHJheW1hcmNoaW5nIG1hdGVyaWFscyB0aGUgcGlwZWxpbmUgbWFuYWdlcyAobGVnYWN5IG9yIHBlciBjb21wb25lbnQpLiAqL1xuICBnZXRBbGxNYXRlcmlhbHMoKTogTWF0ZXJpYWxbXSB7XG4gICAgY29uc3QgbWF0ZXJpYWxzOiBNYXRlcmlhbFtdID0gW107XG4gICAgZm9yIChjb25zdCBtYXRlcmlhbCBvZiB0aGlzLl9fY29tcG9uZW50TWF0ZXJpYWxzLnZhbHVlcygpKSB7XG4gICAgICBtYXRlcmlhbHMucHVzaChtYXRlcmlhbCk7XG4gICAgfVxuICAgIGNvbnN0IGxlZ2FjeU1hdGVyaWFsID0gdGhpcy5nZXRMZWdhY3lNYXRlcmlhbCgpO1xuICAgIGlmIChsZWdhY3lNYXRlcmlhbCAhPSBudWxsKSB7XG4gICAgICBtYXRlcmlhbHMucHVzaChsZWdhY3lNYXRlcmlhbCk7XG4gICAgfVxuICAgIHJldHVybiBtYXRlcmlhbHM7XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciBhIHJheW1hcmNoaW5nIG1hdGVyaWFsIHNoYWRlcyB3aXRoIHRyYW5zbWlzc2lvbiwgd2hpY2ggbWVhbnMgaXRcbiAgICogc2FtcGxlcyB0aGUgc2NlbmUgY29sb3IgYmVoaW5kIHRoZSBTREYuXG4gICAqXG4gICAqIE9ubHkgdGhlbiBkb2VzIHRoZSByYXltYXJjaGluZyBleHByZXNzaW9uIGhhdmUgdG8gcnVuIGFmdGVyIHRoZSBvcGFxdWVcbiAgICogZXhwcmVzc2lvbnMuIFdpdGhvdXQgdHJhbnNtaXNzaW9uIGl0IGtlZXBzIGl0cyBsZWdhY3kgcG9zaXRpb24gYmVmb3JlIHRoZW0sXG4gICAqIHNvIGJsZW5kZWQgbWVzaGVzIHRoYXQgYXJlIGRyYXduIGluIHRoZSBvcGFxdWUgZXhwcmVzc2lvbiAodGhlIHBpcGVsaW5lIG1heSBiZVxuICAgKiBjb25maWd1cmVkIHdpdGggaXNUcmFuc21pc3Npb246IGZhbHNlKSBrZWVwIGJsZW5kaW5nIG92ZXIgdGhlIFNERi5cbiAgICovXG4gIGlzVHJhbnNtaXNzaW9uRW5hYmxlZCgpIHtcbiAgICByZXR1cm4gdGhpcy5nZXRBbGxNYXRlcmlhbHMoKS5zb21lKG1hdGVyaWFsID0+IG1hdGVyaWFsLmlzU2hhZGVyRGVmaW5lKCdSTl9VU0VfVFJBTlNNSVNTSU9OJykpO1xuICB9XG5cbiAgLyoqXG4gICAqIEJ1aWxkcyB0aGUgcmF5bWFyY2hpbmcgZXhwcmVzc2lvbiBmcm9tIHRoZSBjdXJyZW50IG1hdGVyaWFscy5cbiAgICpcbiAgICogV2l0aCBwZXItY29tcG9uZW50IG1hdGVyaWFscywgdGhlIGV4cHJlc3Npb24gY29udGFpbnMgb25lIGJ1ZmZlci1sZXNzIHBhc3MgcGVyXG4gICAqIGNvbXBvbmVudCAoY29tcG9uZW50IFNJRCBvcmRlciksIGNvbXBvc2l0ZWQgYnkgdGhlIGRlcHRoIHRlc3QuIE90aGVyd2lzZSB0aGVcbiAgICogbGVnYWN5IG1lcmdlZCBwYXNzIGlzIHVzZWQuIFRoZSBleHByZXNzaW9uIGlzIGVtcHR5IHdoaWxlIG5vIHJheW1hcmNoaW5nIG1hdGVyaWFsXG4gICAqIGlzIGFzc2lnbmVkLlxuICAgKi9cbiAgYnVpbGRFeHByZXNzaW9uKCk6IEV4cHJlc3Npb24ge1xuICAgIGNvbnN0IGV4cHJlc3Npb24gPSBuZXcgRXhwcmVzc2lvbigpO1xuICAgIGV4cHJlc3Npb24udHJ5VG9TZXRVbmlxdWVOYW1lKCdSYXltYXJjaGluZycsIHRydWUpO1xuICAgIGNvbnN0IGNvbXBvbmVudFBhc3NlcyA9IHRoaXMuX19nZXRDb21wb25lbnRQYXNzZXMoKTtcbiAgICBpZiAoY29tcG9uZW50UGFzc2VzLmxlbmd0aCA+IDApIHtcbiAgICAgIGV4cHJlc3Npb24uYWRkUmVuZGVyUGFzc2VzKGNvbXBvbmVudFBhc3Nlcyk7XG4gICAgfSBlbHNlIGlmICh0aGlzLl9fbGVnYWN5UmVuZGVyUGFzcyAhPSBudWxsICYmIHRoaXMuX19sZWdhY3lSZW5kZXJQYXNzLm1hdGVyaWFsICE9IG51bGwpIHtcbiAgICAgIGV4cHJlc3Npb24uYWRkUmVuZGVyUGFzc2VzKFt0aGlzLl9fbGVnYWN5UmVuZGVyUGFzc10pO1xuICAgIH1cbiAgICB0aGlzLl9fZXhwcmVzc2lvbiA9IGV4cHJlc3Npb247XG4gICAgcmV0dXJuIGV4cHJlc3Npb247XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBvciB1cGRhdGVzIHRoZSBidWZmZXItbGVzcyByZW5kZXIgcGFzcyBvZiBlYWNoIGNvbXBvbmVudCB0aGF0IG93bnMgYVxuICAgKiByYXltYXJjaGluZyBtYXRlcmlhbCwgaW4gY29tcG9uZW50IFNJRCBvcmRlci4gQ29tcG9uZW50cyB3aXRob3V0IGEgbWF0ZXJpYWwgYXJlXG4gICAqIHNraXBwZWQsIGFuZCBzdGFsZSBwYXNzZXMgYXJlIGRyb3BwZWQuXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0Q29tcG9uZW50UGFzc2VzKCk6IFJlbmRlclBhc3NbXSB7XG4gICAgY29uc3QgcGFzc2VzOiBSZW5kZXJQYXNzW10gPSBbXTtcbiAgICBjb25zdCBleGlzdGluZ0NvbXBvbmVudFNpZHMgPSBuZXcgU2V0PG51bWJlcj4oKTtcbiAgICB0aGlzLl9fZmlyc3RDb21wb25lbnRQYXNzU0lEID0gLTE7XG4gICAgaWYgKHRoaXMuX19jb21wb25lbnRNYXRlcmlhbHMuc2l6ZSA+IDApIHtcbiAgICAgIGZvciAoY29uc3QgY29tcG9uZW50IG9mIHRoaXMuX19nZXRTb3J0ZWRDb21wb25lbnRzKCkpIHtcbiAgICAgICAgY29uc3QgY29tcG9uZW50U0lEID0gY29tcG9uZW50LmNvbXBvbmVudFNJRDtcbiAgICAgICAgY29uc3QgbWF0ZXJpYWwgPSB0aGlzLl9fY29tcG9uZW50TWF0ZXJpYWxzLmdldChjb21wb25lbnRTSUQpO1xuICAgICAgICBpZiAobWF0ZXJpYWwgPT0gbnVsbCkge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIGV4aXN0aW5nQ29tcG9uZW50U2lkcy5hZGQoY29tcG9uZW50U0lEKTtcbiAgICAgICAgbGV0IHJlbmRlclBhc3MgPSB0aGlzLl9fY29tcG9uZW50UGFzc2VzLmdldChjb21wb25lbnRTSUQpO1xuICAgICAgICBpZiAocmVuZGVyUGFzcyA9PSBudWxsKSB7XG4gICAgICAgICAgcmVuZGVyUGFzcyA9IG5ldyBSZW5kZXJQYXNzKHRoaXMuX19lbmdpbmUpO1xuICAgICAgICAgIHJlbmRlclBhc3MudG9DbGVhckRlcHRoQnVmZmVyID0gZmFsc2U7XG4gICAgICAgICAgcmVuZGVyUGFzcy5pc0RlcHRoVGVzdCA9IHRydWU7XG4gICAgICAgICAgcmVuZGVyUGFzcy5zZXRQcmVSZW5kZXJGdW5jdGlvbigoKSA9PiB0aGlzLl9fcHJlcGFyZUNvbXBvbmVudFBhc3MoY29tcG9uZW50U0lEKSk7XG4gICAgICAgICAgcmVuZGVyUGFzcy50cnlUb1NldFVuaXF1ZU5hbWUoYFJheW1hcmNoaW5nXyR7Y29tcG9uZW50U0lEfWAsIHRydWUpO1xuICAgICAgICAgIHRoaXMuX19jb21wb25lbnRQYXNzZXMuc2V0KGNvbXBvbmVudFNJRCwgcmVuZGVyUGFzcyk7XG4gICAgICAgIH1cbiAgICAgICAgcmVuZGVyUGFzcy5zZXRCdWZmZXJMZXNzRnVsbFNjcmVlblJlbmRlcmluZyhtYXRlcmlhbCk7XG4gICAgICAgIHRoaXMuX19ob3N0LmNvbmZpZ3VyZVBhc3NUYXJnZXRzKHJlbmRlclBhc3MpO1xuICAgICAgICBpZiAocGFzc2VzLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICAgIHRoaXMuX19maXJzdENvbXBvbmVudFBhc3NTSUQgPSBjb21wb25lbnRTSUQ7XG4gICAgICAgIH1cbiAgICAgICAgcGFzc2VzLnB1c2gocmVuZGVyUGFzcyk7XG4gICAgICB9XG4gICAgfVxuICAgIGZvciAoY29uc3QgY29tcG9uZW50U0lEIG9mIFsuLi50aGlzLl9fY29tcG9uZW50UGFzc2VzLmtleXMoKV0pIHtcbiAgICAgIGlmICghZXhpc3RpbmdDb21wb25lbnRTaWRzLmhhcyhjb21wb25lbnRTSUQpKSB7XG4gICAgICAgIHRoaXMuX19jb21wb25lbnRQYXNzZXMuZGVsZXRlKGNvbXBvbmVudFNJRCk7XG4gICAgICB9XG4gICAgfVxuICAgIC8vIERyb3AgbWF0ZXJpYWxzIHdob3NlIGNvbXBvbmVudHMgd2VyZSByZW1vdmVkIHNvIHRoZXkgbmVpdGhlciByZW5kZXIgbm9yIHJlY2VpdmVcbiAgICAvLyBwZXItZnJhbWUgdXBkYXRlcyB0aHJvdWdoIHRoZSBzaGFyZWQgbWF0ZXJpYWwgaGVscGVycy5cbiAgICBmb3IgKGNvbnN0IGNvbXBvbmVudFNJRCBvZiBbLi4udGhpcy5fX2NvbXBvbmVudE1hdGVyaWFscy5rZXlzKCldKSB7XG4gICAgICBpZiAoXG4gICAgICAgICFleGlzdGluZ0NvbXBvbmVudFNpZHMuaGFzKGNvbXBvbmVudFNJRCkgJiZcbiAgICAgICAgdGhpcy5fX2VuZ2luZS5jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudChSYXltYXJjaGluZ0NvbXBvbmVudCwgY29tcG9uZW50U0lEKSA9PSBudWxsXG4gICAgICApIHtcbiAgICAgICAgdGhpcy5fX2NvbXBvbmVudE1hdGVyaWFscy5kZWxldGUoY29tcG9uZW50U0lEKTtcbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIHBhc3NlcztcbiAgfVxuXG4gIC8qKlxuICAgKiBQZXItZnJhbWUgc2V0dXAgb2Ygb25lIGNvbXBvbmVudCdzIHJheW1hcmNoaW5nIHBhc3M6IGl0cyB3b3JsZCBtYXRyaXgsIHRoZSB3b3JsZFxuICAgKiBBQUJCIHVzZWQgZm9yIHJheSBpbnRlcnZhbCBjbGlwcGluZywgYW5kIHRoZSBzY2lzc29yIHJlY3RhbmdsZSBvbiB0aGUgc2NyZWVuLlxuICAgKlxuICAgKiBUaGUgd29ybGQgbWF0cml4IGFuZCB0aGUgQUFCQiBhcmUgc2FtcGxlZCB0b2dldGhlciBzbyB0aGUgY2xpcCBpbnRlcnZhbCBtYXRjaGVzXG4gICAqIHRoZSB0cmFuc2Zvcm0gdGhlIHNoYWRlciB1c2VzLCBpbmNsdWRpbmcgb24gYmFja2VuZHMgdGhhdCB1cGxvYWQgbWF0ZXJpYWwgdmFsdWVzXG4gICAqIG9uZSBmcmFtZSBsYXRlci5cbiAgICpcbiAgICogQHBhcmFtIGNvbXBvbmVudFNJRCAtIFRoZSBTSUQgb2YgdGhlIGNvbXBvbmVudCByZW5kZXJlZCBieSB0aGUgcGFzc1xuICAgKi9cbiAgcHJpdmF0ZSBfX3ByZXBhcmVDb21wb25lbnRQYXNzKGNvbXBvbmVudFNJRDogbnVtYmVyKSB7XG4gICAgaWYgKGNvbXBvbmVudFNJRCA9PT0gdGhpcy5fX2ZpcnN0Q29tcG9uZW50UGFzc1NJRCkge1xuICAgICAgLy8gVGhlIHNoYXJlZCBtYXRlcmlhbCBzZXR1cCAoSUJML2JhY2sgYnVmZmVyIGJpbmRpbmdzKSBvbmx5IGhhcyB0byBydW4gb25jZSBwZXJcbiAgICAgIC8vIGZyYW1lLCBiZWZvcmUgdGhlIGZpcnN0IHJheW1hcmNoaW5nIHBhc3MuXG4gICAgICB0aGlzLmFwcGx5SWJsKCk7XG4gICAgICB0aGlzLl9fYXBwbHlCYWNrQnVmZmVyVGV4dHVyZSgpO1xuICAgIH1cbiAgICBjb25zdCBtYXRlcmlhbCA9IHRoaXMuX19jb21wb25lbnRNYXRlcmlhbHMuZ2V0KGNvbXBvbmVudFNJRCk7XG4gICAgY29uc3QgY29tcG9uZW50ID0gdGhpcy5fX2VuZ2luZS5jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudChSYXltYXJjaGluZ0NvbXBvbmVudCwgY29tcG9uZW50U0lEKSBhc1xuICAgICAgfCBSYXltYXJjaGluZ0NvbXBvbmVudFxuICAgICAgfCB1bmRlZmluZWQ7XG4gICAgY29uc3Qgc2NlbmVHcmFwaCA9IGNvbXBvbmVudD8uZW50aXR5LnRyeVRvR2V0U2NlbmVHcmFwaCgpO1xuICAgIGlmIChtYXRlcmlhbCA9PSBudWxsIHx8IGNvbXBvbmVudCA9PSBudWxsIHx8IHNjZW5lR3JhcGggPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBtYXRlcmlhbC5zZXRQYXJhbWV0ZXIoUkFZTUFSQ0hJTkdfQ09NUE9ORU5UX1dPUkxEX01BVFJJWF9TRU1BTlRJQywgc2NlbmVHcmFwaC5tYXRyaXhJbm5lcik7XG4gICAgY29uc3QgYWFiYiA9IHRoaXMuX2dldENhY2hlZEFhYmIoY29tcG9uZW50KTtcbiAgICBtYXRlcmlhbC5zZXRQYXJhbWV0ZXIoJ3JheW1hcmNoQWFiYk1pbicsIGFhYmI/Lm1pbiA/PyBSQVlNQVJDSElOR19VTkJPVU5ERURfQUFCQl9NSU4pO1xuICAgIG1hdGVyaWFsLnNldFBhcmFtZXRlcigncmF5bWFyY2hBYWJiTWF4JywgYWFiYj8ubWF4ID8/IFJBWU1BUkNISU5HX1VOQk9VTkRFRF9BQUJCX01BWCk7XG4gICAgdGhpcy5fX2NvbXBvbmVudFBhc3Nlcy5nZXQoY29tcG9uZW50U0lEKT8uc2V0U2Npc3NvclJlY3QodGhpcy5fY2FsY1NjaXNzb3JSZWN0KGFhYmIpKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHRoZSBjb25zZXJ2YXRpdmUgd29ybGQgQUFCQiBvZiBhIGNvbXBvbmVudCdzIFNERiwgY2FjaGluZyBpdCB1bnRpbCB0aGVcbiAgICogY29tcG9uZW50J3MgQUFCQiB2ZXJzaW9uIG9yIHdvcmxkIG1hdHJpeCBjaGFuZ2VzLlxuICAgKlxuICAgKiBAcGFyYW0gY29tcG9uZW50IC0gVGhlIFNERiBjb21wb25lbnRcbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBfZ2V0Q2FjaGVkQWFiYihjb21wb25lbnQ6IFJheW1hcmNoaW5nQ29tcG9uZW50KTogUmF5bWFyY2hpbmdBYWJiIHwgbnVsbCB7XG4gICAgY29uc3Qgc2NlbmVHcmFwaCA9IGNvbXBvbmVudC5lbnRpdHkudHJ5VG9HZXRTY2VuZUdyYXBoKCk7XG4gICAgaWYgKHNjZW5lR3JhcGggPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIG51bGw7XG4gICAgfVxuICAgIGNvbnN0IG1hdHJpeCA9IHNjZW5lR3JhcGgubWF0cml4SW5uZXI7XG4gICAgY29uc3QgZWxlbWVudHMgPSBbXG4gICAgICBtYXRyaXgubTAwLFxuICAgICAgbWF0cml4Lm0wMSxcbiAgICAgIG1hdHJpeC5tMDIsXG4gICAgICBtYXRyaXgubTAzLFxuICAgICAgbWF0cml4Lm0xMCxcbiAgICAgIG1hdHJpeC5tMTEsXG4gICAgICBtYXRyaXgubTEyLFxuICAgICAgbWF0cml4Lm0xMyxcbiAgICAgIG1hdHJpeC5tMjAsXG4gICAgICBtYXRyaXgubTIxLFxuICAgICAgbWF0cml4Lm0yMixcbiAgICAgIG1hdHJpeC5tMjMsXG4gICAgICBtYXRyaXgubTMwLFxuICAgICAgbWF0cml4Lm0zMSxcbiAgICAgIG1hdHJpeC5tMzIsXG4gICAgICBtYXRyaXgubTMzLFxuICAgIF07XG4gICAgY29uc3QgYWFiYlZlcnNpb24gPSBSYXltYXJjaGluZ0NvbXBvbmVudC5nZXRBQUJCVmVyc2lvbih0aGlzLl9fZW5naW5lKTtcbiAgICBjb25zdCBjYWNoZUtleSA9IGNvbXBvbmVudC5jb21wb25lbnRTSUQ7XG4gICAgY29uc3QgY2FjaGVkID0gdGhpcy5fX2FhYmJDYWNoZS5nZXQoY2FjaGVLZXkpO1xuICAgIGlmIChcbiAgICAgIGNhY2hlZCAhPSBudWxsICYmXG4gICAgICBjYWNoZWQuYWFiYlZlcnNpb24gPT09IGFhYmJWZXJzaW9uICYmXG4gICAgICBjYWNoZWQubWF0cml4Lmxlbmd0aCA9PT0gZWxlbWVudHMubGVuZ3RoICYmXG4gICAgICBjYWNoZWQubWF0cml4LmV2ZXJ5KCh2YWx1ZSwgaW5kZXgpID0+IHZhbHVlID09PSBlbGVtZW50c1tpbmRleF0pXG4gICAgKSB7XG4gICAgICByZXR1cm4gY2FjaGVkLmFhYmI7XG4gICAgfVxuXG4gICAgY29uc3QgYWFiYiA9IGNvbXBvbmVudC5jYWxjV29ybGRBQUJCKCk7XG4gICAgaWYgKGFhYmIgPT0gbnVsbCkge1xuICAgICAgdGhpcy5fX2FhYmJDYWNoZS5kZWxldGUoY2FjaGVLZXkpO1xuICAgICAgcmV0dXJuIG51bGw7XG4gICAgfVxuICAgIGNvbnN0IHJlc3VsdCA9IHtcbiAgICAgIG1pbjogVmVjdG9yMy5mcm9tQ29weTMoYWFiYi5taW5Qb2ludC54LCBhYWJiLm1pblBvaW50LnksIGFhYmIubWluUG9pbnQueiksXG4gICAgICBtYXg6IFZlY3RvcjMuZnJvbUNvcHkzKGFhYmIubWF4UG9pbnQueCwgYWFiYi5tYXhQb2ludC55LCBhYWJiLm1heFBvaW50LnopLFxuICAgIH07XG4gICAgdGhpcy5fX2FhYmJDYWNoZS5zZXQoY2FjaGVLZXksIHsgYWFiYlZlcnNpb24sIG1hdHJpeDogZWxlbWVudHMsIGFhYmI6IHJlc3VsdCB9KTtcbiAgICByZXR1cm4gcmVzdWx0O1xuICB9XG5cbiAgLyoqXG4gICAqIFByb2plY3RzIGEgd29ybGQgQUFCQiB0byBhIHNjcmVlbi1zcGFjZSBzY2lzc29yIHJlY3RhbmdsZS5cbiAgICpcbiAgICogUmV0dXJucyB1bmRlZmluZWQgKHJlbmRlciB0aGUgd2hvbGUgdGFyZ2V0KSB3aGVuIHRoZSBib3VuZHMgYXJlIHVuYm91bmRlZCBvclxuICAgKiB3aGVuIGFueSBjb3JuZXIgaXMgYmVoaW5kIHRoZSBjYW1lcmEsIHdoZXJlIGEgbmFpdmUgcHJvamVjdGlvbiBpcyBpbnZhbGlkLlxuICAgKlxuICAgKiBAcGFyYW0gYWFiYiAtIFRoZSB3b3JsZCBBQUJCIG9mIHRoZSBTREZcbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBfY2FsY1NjaXNzb3JSZWN0KGFhYmI6IFJheW1hcmNoaW5nQWFiYiB8IG51bGwpIHtcbiAgICBjb25zdCB7IHdpZHRoOiB0YXJnZXRXaWR0aCwgaGVpZ2h0OiB0YXJnZXRIZWlnaHQgfSA9IHRoaXMuX19ob3N0LmdldFJlbmRlclRhcmdldFNpemUoKTtcbiAgICBpZiAoYWFiYiA9PSBudWxsIHx8IHRhcmdldFdpZHRoIDw9IDAgfHwgdGFyZ2V0SGVpZ2h0IDw9IDApIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIGNvbnN0IGNhbWVyYSA9IHRoaXMuX19lbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnQoXG4gICAgICBDYW1lcmFDb21wb25lbnQsXG4gICAgICBDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudCh0aGlzLl9fZW5naW5lKVxuICAgICkgYXMgQ2FtZXJhQ29tcG9uZW50IHwgdW5kZWZpbmVkO1xuICAgIGlmIChjYW1lcmEgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgY29uc3Qgdmlld1Byb2plY3Rpb24gPSBjYW1lcmEudmlld1Byb2plY3Rpb25NYXRyaXg7XG4gICAgbGV0IG1pblggPSBOdW1iZXIuUE9TSVRJVkVfSU5GSU5JVFk7XG4gICAgbGV0IG1pblkgPSBOdW1iZXIuUE9TSVRJVkVfSU5GSU5JVFk7XG4gICAgbGV0IG1heFggPSBOdW1iZXIuTkVHQVRJVkVfSU5GSU5JVFk7XG4gICAgbGV0IG1heFkgPSBOdW1iZXIuTkVHQVRJVkVfSU5GSU5JVFk7XG4gICAgZm9yIChsZXQgY29ybmVyID0gMDsgY29ybmVyIDwgODsgY29ybmVyKyspIHtcbiAgICAgIGNvbnN0IHggPSAoY29ybmVyICYgMSkgPT09IDAgPyBhYWJiLm1pbi54IDogYWFiYi5tYXgueDtcbiAgICAgIGNvbnN0IHkgPSAoY29ybmVyICYgMikgPT09IDAgPyBhYWJiLm1pbi55IDogYWFiYi5tYXgueTtcbiAgICAgIGNvbnN0IHogPSAoY29ybmVyICYgNCkgPT09IDAgPyBhYWJiLm1pbi56IDogYWFiYi5tYXguejtcbiAgICAgIGNvbnN0IGNsaXAgPSB2aWV3UHJvamVjdGlvbi5tdWx0aXBseVZlY3RvcihWZWN0b3I0LmZyb21Db3B5NCh4LCB5LCB6LCAxKSk7XG4gICAgICBpZiAoY2xpcC53IDw9IDApIHtcbiAgICAgICAgLy8gQW55IGNvcm5lciBiZWhpbmQgdGhlIGNhbWVyYSBtYWtlcyB0aGUgc2NyZWVuIHByb2plY3Rpb24gdW5yZWxpYWJsZS5cbiAgICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICAgIH1cbiAgICAgIGNvbnN0IG5kY1ggPSBjbGlwLnggLyBjbGlwLnc7XG4gICAgICBjb25zdCBuZGNZID0gY2xpcC55IC8gY2xpcC53O1xuICAgICAgY29uc3QgcGl4ZWxYID0gKG5kY1ggKiAwLjUgKyAwLjUpICogdGFyZ2V0V2lkdGg7XG4gICAgICBjb25zdCBwaXhlbFkgPSAoLW5kY1kgKiAwLjUgKyAwLjUpICogdGFyZ2V0SGVpZ2h0O1xuICAgICAgbWluWCA9IE1hdGgubWluKG1pblgsIHBpeGVsWCk7XG4gICAgICBtaW5ZID0gTWF0aC5taW4obWluWSwgcGl4ZWxZKTtcbiAgICAgIG1heFggPSBNYXRoLm1heChtYXhYLCBwaXhlbFgpO1xuICAgICAgbWF4WSA9IE1hdGgubWF4KG1heFksIHBpeGVsWSk7XG4gICAgfVxuICAgIC8vIEEgc21hbGwgbWFyZ2luIGNvdmVycyBmbG9hdGluZyBwb2ludCBlcnJvciBhdCB0aGUgU0RGJ3Mgc2lsaG91ZXR0ZS5cbiAgICBjb25zdCBtYXJnaW4gPSAyO1xuICAgIGNvbnN0IHggPSBNYXRoLm1heCgwLCBNYXRoLmZsb29yKG1pblgpIC0gbWFyZ2luKTtcbiAgICBjb25zdCB5ID0gTWF0aC5tYXgoMCwgTWF0aC5mbG9vcihtaW5ZKSAtIG1hcmdpbik7XG4gICAgY29uc3QgcmlnaHQgPSBNYXRoLm1pbih0YXJnZXRXaWR0aCwgTWF0aC5jZWlsKG1heFgpICsgbWFyZ2luKTtcbiAgICBjb25zdCBib3R0b20gPSBNYXRoLm1pbih0YXJnZXRIZWlnaHQsIE1hdGguY2VpbChtYXhZKSArIG1hcmdpbik7XG4gICAgY29uc3Qgd2lkdGggPSByaWdodCAtIHg7XG4gICAgY29uc3QgaGVpZ2h0ID0gYm90dG9tIC0geTtcbiAgICBpZiAod2lkdGggPD0gMCB8fCBoZWlnaHQgPD0gMCkge1xuICAgICAgLy8gVGhlIFNERiBpcyBvZmYtc2NyZWVuOiBrZWVwIGEgMXgxIHNjaXNzb3Igc28gdGhlIHBhc3Mgc2hhZGVzIG9uZSBwaXhlbC5cbiAgICAgIHJldHVybiB7IHg6IDAsIHk6IDAsIHdpZHRoOiAxLCBoZWlnaHQ6IDEgfTtcbiAgICB9XG4gICAgaWYgKHggPT09IDAgJiYgeSA9PT0gMCAmJiB3aWR0aCA9PT0gdGFyZ2V0V2lkdGggJiYgaGVpZ2h0ID09PSB0YXJnZXRIZWlnaHQpIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIHJldHVybiB7IHgsIHksIHdpZHRoLCBoZWlnaHQgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUaGUgcmF5bWFyY2hpbmcgY29tcG9uZW50cyBpbiBhIGRldGVybWluaXN0aWMgKGNvbXBvbmVudCBTSUQpIG9yZGVyLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldFNvcnRlZENvbXBvbmVudHMoKTogUmF5bWFyY2hpbmdDb21wb25lbnRbXSB7XG4gICAgY29uc3QgY29tcG9uZW50cyA9IChcbiAgICAgIHRoaXMuX19lbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnRzV2l0aFR5cGUoUmF5bWFyY2hpbmdDb21wb25lbnQpIGFzIFJheW1hcmNoaW5nQ29tcG9uZW50W11cbiAgICApLnNsaWNlKCk7XG4gICAgY29tcG9uZW50cy5zb3J0KChhLCBiKSA9PiBhLmNvbXBvbmVudFNJRCAtIGIuY29tcG9uZW50U0lEKTtcbiAgICByZXR1cm4gY29tcG9uZW50cztcbiAgfVxuXG4gIC8qKlxuICAgKiBBcHBsaWVzIHRoZSBwaXBlbGluZSdzIElCTCBlbnZpcm9ubWVudCB0byBldmVyeSByYXltYXJjaGluZyBQQlIgbWF0ZXJpYWwuXG4gICAqXG4gICAqIFRoZSByYXltYXJjaGluZyBkcmF3IGlzIGJ1ZmZlci1sZXNzIGFuZCBoYXMgbm8gbWVzaCByZW5kZXJlciBjb21wb25lbnQsIHNvXG4gICAqIHRoZSBJQkwgcGFyYW1ldGVycyB0aGF0IG1hdGVyaWFsIGNvbnRlbnRzIG5vcm1hbGx5IHJlYWQgZnJvbSB0aGUgbWVzaFxuICAgKiByZW5kZXJlciBhcmUgc2V0IG9uIHRoZSBtYXRlcmlhbCBoZXJlIGluc3RlYWQuXG4gICAqL1xuICBhcHBseUlibCgpIHtcbiAgICBmb3IgKGNvbnN0IG1hdGVyaWFsIG9mIHRoaXMuZ2V0QWxsTWF0ZXJpYWxzKCkpIHtcbiAgICAgIHRoaXMuX19hcHBseUlibFRvTWF0ZXJpYWwobWF0ZXJpYWwpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBBcHBsaWVzIHRoZSBwaXBlbGluZSdzIElCTCBlbnZpcm9ubWVudCB0byBvbmUgcmF5bWFyY2hpbmcgbWF0ZXJpYWwuXG4gICAqIEBwYXJhbSBtYXRlcmlhbCAtIFRoZSByYXltYXJjaGluZyBtYXRlcmlhbFxuICAgKi9cbiAgcHJpdmF0ZSBfX2FwcGx5SWJsVG9NYXRlcmlhbChtYXRlcmlhbDogTWF0ZXJpYWwpIHtcbiAgICBjb25zdCBkaWZmdXNlRW52VmFsdWUgPSBtYXRlcmlhbC5nZXRUZXh0dXJlUGFyYW1ldGVyKFNoYWRlclNlbWFudGljcy5EaWZmdXNlRW52VGV4dHVyZS5zdHIpO1xuICAgIGNvbnN0IHNwZWN1bGFyRW52VmFsdWUgPSBtYXRlcmlhbC5nZXRUZXh0dXJlUGFyYW1ldGVyKFNoYWRlclNlbWFudGljcy5TcGVjdWxhckVudlRleHR1cmUuc3RyKTtcbiAgICBpZiAoZGlmZnVzZUVudlZhbHVlID09IG51bGwgfHwgc3BlY3VsYXJFbnZWYWx1ZSA9PSBudWxsKSB7XG4gICAgICAvLyBUaGUgcmF5bWFyY2hpbmcgbWF0ZXJpYWwgaXMgbm90IHVzaW5nIFBCUiBzaGFkaW5nLlxuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICAvLyBQcmVzZW50IG9ubHkgd2hlbiB0aGUgc2hhZGluZyBncmFwaCB1c2VzIHNoZWVuLlxuICAgIGNvbnN0IHNoZWVuRW52VmFsdWUgPSBtYXRlcmlhbC5nZXRUZXh0dXJlUGFyYW1ldGVyKFNoYWRlclNlbWFudGljcy5TaGVlbkVudlRleHR1cmUuc3RyKTtcbiAgICBjb25zdCBpYmwgPSB0aGlzLl9faG9zdC5nZXRJYmxFbnZpcm9ubWVudCgpO1xuICAgIGNvbnN0IGRpZmZ1c2UgPSBpYmwuZGlmZnVzZTtcbiAgICBjb25zdCBzcGVjdWxhciA9IGlibC5zcGVjdWxhcjtcbiAgICBpZiAoZGlmZnVzZSA9PSBudWxsIHx8IHNwZWN1bGFyID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICAvLyBUaGUgdGV4dHVyZXMgbWF5IGJlY29tZSByZWFkeSBhZnRlciB0aGlzIGlzIGNhbGxlZCwgc28gcmUtYXBwbHkgd2hlbiBhbnl0aGluZyBjaGFuZ2VkLlxuICAgIGNvbnN0IHN0YXRlID0gYCR7ZGlmZnVzZS5vYmplY3RVSUR9OiR7ZGlmZnVzZS5pc1RleHR1cmVSZWFkeX06JHtzcGVjdWxhci5vYmplY3RVSUR9OiR7XG4gICAgICBzcGVjdWxhci5pc1RleHR1cmVSZWFkeVxuICAgIH06JHtpYmwuc2hlZW4/Lm9iamVjdFVJRCA/PyAtMX06JHtpYmwuc2hlZW4/LmlzVGV4dHVyZVJlYWR5ID8/IGZhbHNlfToke1xuICAgICAgaWJsLnJvdGF0aW9uXG4gICAgfToke2libC5kaWZmdXNlQ29udHJpYnV0aW9ufToke2libC5zcGVjdWxhckNvbnRyaWJ1dGlvbn06JHtzcGVjdWxhci5pYmxNaXBMZXZlbFNraXB9YDtcbiAgICBpZiAoc3RhdGUgPT09IHRoaXMuX19pYmxTdGF0ZXMuZ2V0KG1hdGVyaWFsLm9iamVjdFVJRCkpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgdGhpcy5fX2libFN0YXRlcy5zZXQobWF0ZXJpYWwub2JqZWN0VUlELCBzdGF0ZSk7XG5cbiAgICAvLyBSZXVzZSB0aGUgc2hhcmVkIGN1YmUgc2FtcGxlciBjcmVhdGVkIGZvciB0aGUgbWF0ZXJpYWwncyBlbnYgdGV4dHVyZSBzZW1hbnRpY3MuXG4gICAgY29uc3Qgc2FtcGxlciA9IGRpZmZ1c2VFbnZWYWx1ZVsyXSBhcyBTYW1wbGVyO1xuICAgIGlmIChkaWZmdXNlLmlzVGV4dHVyZVJlYWR5KSB7XG4gICAgICBtYXRlcmlhbC5zZXRUZXh0dXJlUGFyYW1ldGVyKFNoYWRlclNlbWFudGljcy5EaWZmdXNlRW52VGV4dHVyZS5zdHIsIGRpZmZ1c2UsIHNhbXBsZXIpO1xuICAgIH1cbiAgICBpZiAoc3BlY3VsYXIuaXNUZXh0dXJlUmVhZHkpIHtcbiAgICAgIG1hdGVyaWFsLnNldFRleHR1cmVQYXJhbWV0ZXIoU2hhZGVyU2VtYW50aWNzLlNwZWN1bGFyRW52VGV4dHVyZS5zdHIsIHNwZWN1bGFyLCBzYW1wbGVyKTtcbiAgICAgIGlmIChzaGVlbkVudlZhbHVlICE9IG51bGwpIHtcbiAgICAgICAgY29uc3Qgc2hlZW4gPSBpYmwuc2hlZW4/LmlzVGV4dHVyZVJlYWR5ID8gaWJsLnNoZWVuIDogc3BlY3VsYXI7XG4gICAgICAgIGNvbnN0IHNoZWVuU2FtcGxlciA9IChzaGVlbkVudlZhbHVlWzJdIGFzIFNhbXBsZXIgfCB1bmRlZmluZWQpID8/IHNhbXBsZXI7XG4gICAgICAgIG1hdGVyaWFsLnNldFRleHR1cmVQYXJhbWV0ZXIoU2hhZGVyU2VtYW50aWNzLlNoZWVuRW52VGV4dHVyZS5zdHIsIHNoZWVuLCBzaGVlblNhbXBsZXIpO1xuICAgICAgfVxuICAgIH1cbiAgICBtYXRlcmlhbC5zZXRQYXJhbWV0ZXIoXG4gICAgICAnaWJsUGFyYW1ldGVyJyxcbiAgICAgIFZlY3RvcjQuZnJvbUNvcHk0KHNwZWN1bGFyLm1pcG1hcExldmVsTnVtYmVyLCBpYmwuZGlmZnVzZUNvbnRyaWJ1dGlvbiwgaWJsLnNwZWN1bGFyQ29udHJpYnV0aW9uLCBpYmwucm90YXRpb24pXG4gICAgKTtcbiAgICBtYXRlcmlhbC5zZXRQYXJhbWV0ZXIoJ2libE1pcExldmVsU2tpcCcsIHNwZWN1bGFyLmlibE1pcExldmVsU2tpcCk7XG4gICAgbWF0ZXJpYWwuc2V0UGFyYW1ldGVyKCdoZHJpRm9ybWF0JywgVmVjdG9yMi5mcm9tQ29weTIoZGlmZnVzZS5oZHJpRm9ybWF0LmluZGV4LCBzcGVjdWxhci5oZHJpRm9ybWF0LmluZGV4KSk7XG4gIH1cblxuICAvKipcbiAgICogQmluZHMgdGhlIHJlc29sdmVkIHNjZW5lIGNvbG9yIHRvIGV2ZXJ5IHJheW1hcmNoaW5nIG1hdGVyaWFsIGZvciB0cmFuc21pc3Npb24uXG4gICAqXG4gICAqIFRoaXMgaXMgdGhlIHNhbWUgcmVmZXJlbmNlIHRleHR1cmUgdGhlIHRyYW5zbWlzc2lvbiBtYXRlcmlhbHMgb2YgdGhlIHRyYW5zcGFyZW50XG4gICAqIHBhc3Mgc2FtcGxlLiBUaGUgcmF5bWFyY2hpbmcgZXhwcmVzc2lvbiBpcyByZW5kZXJlZCBhZnRlciB0aGUgb3BhcXVlIGV4cHJlc3Npb25zLFxuICAgKiBzbyB0aGUgdGV4dHVyZSBob2xkcyB0aGUgY3VycmVudCBmcmFtZS4gTWF0ZXJpYWxzIHdpdGhvdXQgdGhlIHNlbWFudGljIGlnbm9yZSB0aGVcbiAgICogY2FsbCwgYW5kIGFuIGlkZW50aWNhbCBiaW5kaW5nIGlzIGEgbm8tb3AsIHNvIHRoaXMgaXMgc2FmZSB0byBydW4gZXZlcnkgZnJhbWUuXG4gICAqL1xuICBwcml2YXRlIF9fYXBwbHlCYWNrQnVmZmVyVGV4dHVyZSgpIHtcbiAgICBjb25zdCBiYWNrQnVmZmVyID0gdGhpcy5fX2hvc3QuZ2V0QmFja0J1ZmZlcigpO1xuICAgIGlmIChiYWNrQnVmZmVyID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgZm9yIChjb25zdCBtYXRlcmlhbCBvZiB0aGlzLmdldEFsbE1hdGVyaWFscygpKSB7XG4gICAgICBtYXRlcmlhbC5zZXRUZXh0dXJlUGFyYW1ldGVyKFNoYWRlclNlbWFudGljcy5CYWNrQnVmZmVyVGV4dHVyZS5zdHIsIGJhY2tCdWZmZXIudGV4dHVyZSwgYmFja0J1ZmZlci5zYW1wbGVyKTtcbiAgICB9XG4gIH1cblxuICAvKiogSW1wbGVtZW50cyB7QGxpbmsgRm9yd2FyZFJlbmRlclBpcGVsaW5lLnJlZnJlc2hSYXltYXJjaGluZ1NoYWRvd01hdGVyaWFsfS4gKi9cbiAgcmVmcmVzaFNoYWRvd01hdGVyaWFscygpIHtcbiAgICBjb25zdCBwcmV2aW91c1JlZ3VsYXIgPSB0aGlzLl9fc2hhZG93UmVndWxhck1hdGVyaWFsO1xuICAgIGNvbnN0IHByZXZpb3VzQ29tcG9uZW50UmVndWxhciA9IG5ldyBNYXAodGhpcy5fX2NvbXBvbmVudFNoYWRvd1JlZ3VsYXJNYXRlcmlhbHMpO1xuICAgIHRoaXMuX19zaGFkb3dKc29uID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuX19zaGFkb3dSZWd1bGFyTWF0ZXJpYWwgPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX3NoYWRvd1BvaW50U2xvdHMuY2xlYXIoKTtcbiAgICB0aGlzLl9fY29tcG9uZW50U2hhZG93UmVndWxhck1hdGVyaWFscy5jbGVhcigpO1xuICAgIHRoaXMuX19jb21wb25lbnRTaGFkb3dQb2ludFNsb3RzLmNsZWFyKCk7XG4gICAgdGhpcy5fX2lzQ29tcG9uZW50U2hhZG93TW9kZSA9IHRoaXMuX19jb21wb25lbnRNYXRlcmlhbHMuc2l6ZSA+IDA7XG5cbiAgICBjb25zdCBzaGFkb3dTeXN0ZW0gPSB0aGlzLl9faG9zdC5nZXRTaGFkb3dTeXN0ZW0oKTtcbiAgICBpZiAoc2hhZG93U3lzdGVtID09IG51bGwgfHwgdGhpcy5fX2VuZ2luZS5jb25maWcubWF4TGlnaHROdW1iZXIgPD0gMCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGlmICh0aGlzLl9faXNDb21wb25lbnRTaGFkb3dNb2RlKSB7XG4gICAgICAvLyBPbmUgcmVndWxhciBjYXN0ZXIgbWF0ZXJpYWwgcGVyIGNhc3RTaGFkb3cgY29tcG9uZW50IHRoYXQgaGFzIGEgdmlzaWJsZVxuICAgICAgLy8gbWF0ZXJpYWwuIFBhcmFib2xvaWQgcGFpcnMgYXJlIGNyZWF0ZWQgbGF6aWx5IHBlciBzaGFkb3cgc2xvdC5cbiAgICAgIGZvciAoY29uc3QgY29tcG9uZW50IG9mIHRoaXMuX19nZXRTb3J0ZWRDb21wb25lbnRzKCkpIHtcbiAgICAgICAgY29uc3QgY29tcG9uZW50U0lEID0gY29tcG9uZW50LmNvbXBvbmVudFNJRDtcbiAgICAgICAgaWYgKCFjb21wb25lbnQuY2FzdFNoYWRvdyB8fCAhdGhpcy5fX2NvbXBvbmVudE1hdGVyaWFscy5oYXMoY29tcG9uZW50U0lEKSkge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IG1hdGVyaWFsID0gY3JlYXRlTm9kZUJhc2VkUmF5bWFyY2hpbmdDb21wb25lbnRTaGFkb3dNYXRlcmlhbChcbiAgICAgICAgICB0aGlzLl9fZW5naW5lLFxuICAgICAgICAgIGNvbXBvbmVudCxcbiAgICAgICAgICAncmVndWxhcicsXG4gICAgICAgICAgcHJldmlvdXNDb21wb25lbnRSZWd1bGFyLmdldChjb21wb25lbnRTSUQpXG4gICAgICAgICk7XG4gICAgICAgIGlmIChtYXRlcmlhbCAhPSBudWxsKSB7XG4gICAgICAgICAgdGhpcy5fX2NvbXBvbmVudFNoYWRvd1JlZ3VsYXJNYXRlcmlhbHMuc2V0KGNvbXBvbmVudFNJRCwgbWF0ZXJpYWwpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfSBlbHNlIHtcbiAgICAgIGNvbnN0IGNhc3RTaGFkb3dKc29uID0gY29sbGVjdFJybkpzb24odGhpcy5fX2VuZ2luZSwgeyBjYXN0U2hhZG93T25seTogdHJ1ZSB9KTtcbiAgICAgIGlmIChjYXN0U2hhZG93SnNvbi5ub2Rlcy5sZW5ndGggPiAwKSB7XG4gICAgICAgIGNvbnN0IGpzb24gPSBjYXN0U2hhZG93SnNvbiBhcyB1bmtub3duIGFzIFNoYWRlck5vZGVKc29uO1xuICAgICAgICB0aGlzLl9fc2hhZG93SnNvbiA9IGpzb247XG4gICAgICAgIHRoaXMuX19zaGFkb3dSZWd1bGFyTWF0ZXJpYWwgPSBjcmVhdGVOb2RlQmFzZWRSYXltYXJjaGluZ1NoYWRvd01hdGVyaWFsKFxuICAgICAgICAgIHRoaXMuX19lbmdpbmUsXG4gICAgICAgICAganNvbixcbiAgICAgICAgICAncmVndWxhcicsXG4gICAgICAgICAgcHJldmlvdXNSZWd1bGFyXG4gICAgICAgICk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgc2hhZG93U3lzdGVtLmludmFsaWRhdGVTaGFkb3dWb2x1bWVGaXR0aW5nKCk7XG4gICAgc2hhZG93U3lzdGVtLnNldE5lZWRzUmVmcmVzaCgpO1xuICB9XG5cbiAgLyoqIEltcGxlbWVudHMge0BsaW5rIEZvcndhcmRSZW5kZXJQaXBlbGluZS5nZXRSYXltYXJjaGluZ1NoYWRvd01hdGVyaWFsfS4gKi9cbiAgZ2V0U2hhZG93TWF0ZXJpYWwoKTogTWF0ZXJpYWwgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fc2hhZG93UmVndWxhck1hdGVyaWFsO1xuICB9XG5cbiAgLyoqIEltcGxlbWVudHMge0BsaW5rIEZvcndhcmRSZW5kZXJQaXBlbGluZS5nZXRSYXltYXJjaGluZ0NvbXBvbmVudFNoYWRvd01hdGVyaWFsfS4gKi9cbiAgZ2V0Q29tcG9uZW50U2hhZG93TWF0ZXJpYWwoY29tcG9uZW50OiBSYXltYXJjaGluZ0NvbXBvbmVudCk6IE1hdGVyaWFsIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX2NvbXBvbmVudFNoYWRvd1JlZ3VsYXJNYXRlcmlhbHMuZ2V0KGNvbXBvbmVudC5jb21wb25lbnRTSUQpO1xuICB9XG5cbiAgLyoqXG4gICAqIFByb3ZpZGVyIG9mIHRoZSBTREYgc2hhZG93IGNhc3RlciBwYXNzZXMgaGFuZGVkIHRvIHRoZSBTaGFkb3dTeXN0ZW0uXG4gICAqL1xuICBnZXRTaGFkb3dQYXNzUHJvdmlkZXIoKTogUmF5bWFyY2hpbmdTaGFkb3dQYXNzUHJvdmlkZXIge1xuICAgIHJldHVybiB7XG4gICAgICBoYXNDYXN0ZXI6ICgpID0+XG4gICAgICAgIHRoaXMuX19pc0NvbXBvbmVudFNoYWRvd01vZGVcbiAgICAgICAgICA/IHRoaXMuX19jb21wb25lbnRTaGFkb3dSZWd1bGFyTWF0ZXJpYWxzLnNpemUgPiAwXG4gICAgICAgICAgOiB0aGlzLl9fc2hhZG93SnNvbiAhPSBudWxsICYmIHRoaXMuX19zaGFkb3dSZWd1bGFyTWF0ZXJpYWwgIT0gbnVsbCxcbiAgICAgIGNyZWF0ZVBhc3NlczogcGFyYW1zID0+IHRoaXMuX19jcmVhdGVTaGFkb3dQYXNzZXMocGFyYW1zKSxcbiAgICAgIHVwZGF0ZVBvaW50TGlnaHRGYXJQbGFuZTogKHNoYWRvd1Nsb3QsIGZhclBsYW5lKSA9PiB0aGlzLl9fdXBkYXRlU2hhZG93UG9pbnRGYXJQbGFuZShzaGFkb3dTbG90LCBmYXJQbGFuZSksXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHRoZSBwYXJhYm9sb2lkIHNoYWRvdyBjYXN0ZXIgbWF0ZXJpYWwgcGFpciBmb3IgYSBzaGFkb3cgc2xvdCwgY3JlYXRpbmcgaXQgb25cbiAgICogZmlyc3QgdXNlLiBBIHBhaXIgcGVyIHNsb3QgaXMgbmVlZGVkIGJlY2F1c2UgdGhlIGxpZ2h0IGluZGV4IGFuZCB0aGUgZmFyIHBsYW5lIGFyZVxuICAgKiBtYXRlcmlhbCBwYXJhbWV0ZXJzLCB3aGljaCBXZWJHUFUgdXBsb2FkcyBvbmNlIHBlciBmcmFtZS5cbiAgICovXG4gIHByaXZhdGUgX19nZXRTaGFkb3dQb2ludE1hdGVyaWFscyhcbiAgICBzaGFkb3dTbG90OiBudW1iZXIsXG4gICAgbGlnaHRDb21wb25lbnRTSUQ6IG51bWJlcixcbiAgICBmYXJQbGFuZTogbnVtYmVyXG4gICk6IHsgZnJvbnQ6IE1hdGVyaWFsOyBiYWNrOiBNYXRlcmlhbCB9IHwgdW5kZWZpbmVkIHtcbiAgICBsZXQgcGFpciA9IHRoaXMuX19zaGFkb3dQb2ludFNsb3RzLmdldChzaGFkb3dTbG90KTtcbiAgICBpZiAocGFpciA9PSBudWxsKSB7XG4gICAgICBjb25zdCBqc29uID0gdGhpcy5fX3NoYWRvd0pzb247XG4gICAgICBpZiAoanNvbiA9PSBudWxsKSB7XG4gICAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgICB9XG4gICAgICBjb25zdCBmcm9udCA9IGNyZWF0ZU5vZGVCYXNlZFJheW1hcmNoaW5nU2hhZG93TWF0ZXJpYWwodGhpcy5fX2VuZ2luZSwganNvbiwgJ3BhcmFib2xvaWRGcm9udCcpO1xuICAgICAgY29uc3QgYmFjayA9IGNyZWF0ZU5vZGVCYXNlZFJheW1hcmNoaW5nU2hhZG93TWF0ZXJpYWwodGhpcy5fX2VuZ2luZSwganNvbiwgJ3BhcmFib2xvaWRCYWNrJyk7XG4gICAgICBpZiAoZnJvbnQgPT0gbnVsbCB8fCBiYWNrID09IG51bGwpIHtcbiAgICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICAgIH1cbiAgICAgIHBhaXIgPSB7IGZyb250LCBiYWNrIH07XG4gICAgICB0aGlzLl9fc2hhZG93UG9pbnRTbG90cy5zZXQoc2hhZG93U2xvdCwgcGFpcik7XG4gICAgfVxuXG4gICAgLy8gQSBzbG90IGNhbiBiZSByZWFzc2lnbmVkIHRvIGFub3RoZXIgbGlnaHQsIHNvIGtlZXAgdGhlIGxpZ2h0IGluZGV4IGN1cnJlbnQuXG4gICAgY29uc3QgbGlnaHRJbmRleCA9IFNjYWxhci5mcm9tQ29weU51bWJlcihsaWdodENvbXBvbmVudFNJRCk7XG4gICAgcGFpci5mcm9udC5zZXRQYXJhbWV0ZXIoJ2xpZ2h0SW5kZXgnLCBsaWdodEluZGV4KTtcbiAgICBwYWlyLmJhY2suc2V0UGFyYW1ldGVyKCdsaWdodEluZGV4JywgbGlnaHRJbmRleCk7XG4gICAgdGhpcy5fX3NldFNoYWRvd1BvaW50RmFyUGxhbmUocGFpciwgZmFyUGxhbmUpO1xuICAgIHJldHVybiBwYWlyO1xuICB9XG5cbiAgcHJpdmF0ZSBfX3NldFNoYWRvd1BvaW50RmFyUGxhbmUocGFpcjogeyBmcm9udDogTWF0ZXJpYWw7IGJhY2s6IE1hdGVyaWFsIH0sIGZhclBsYW5lOiBudW1iZXIpIHtcbiAgICBjb25zdCB2YWx1ZSA9IFNjYWxhci5mcm9tQ29weU51bWJlcihmYXJQbGFuZSk7XG4gICAgcGFpci5mcm9udC5zZXRQYXJhbWV0ZXIoJ3NoYWRvd0ZhclBsYW5lJywgdmFsdWUpO1xuICAgIHBhaXIuYmFjay5zZXRQYXJhbWV0ZXIoJ3NoYWRvd0ZhclBsYW5lJywgdmFsdWUpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJldHVybnMgdGhlIHBhcmFib2xvaWQgY2FzdGVyIG1hdGVyaWFsIHBhaXIgb2Ygb25lIGNvbXBvbmVudCBmb3IgYSBzaGFkb3cgc2xvdCxcbiAgICogY3JlYXRpbmcgaXQgb24gZmlyc3QgdXNlLlxuICAgKlxuICAgKiBAcGFyYW0gc2hhZG93U2xvdCAtIFRoZSBzaGFkb3cgc2xvdCBvZiB0aGUgcG9pbnQgbGlnaHRcbiAgICogQHBhcmFtIGxpZ2h0Q29tcG9uZW50U0lEIC0gVGhlIGxpZ2h0IGNvbXBvbmVudCBTSUQgc3RvcmVkIGFzIGBsaWdodEluZGV4YFxuICAgKiBAcGFyYW0gZmFyUGxhbmUgLSBUaGUgZmFyIHBsYW5lIG9mIHRoZSBwb2ludCBsaWdodCBzaGFkb3dcbiAgICogQHBhcmFtIGNvbXBvbmVudCAtIFRoZSBTREYgY29tcG9uZW50IHJlbmRlcmVkIGludG8gdGhlIHNoYWRvdyBtYXBcbiAgICovXG4gIHByaXZhdGUgX19nZXRDb21wb25lbnRTaGFkb3dQb2ludE1hdGVyaWFscyhcbiAgICBzaGFkb3dTbG90OiBudW1iZXIsXG4gICAgbGlnaHRDb21wb25lbnRTSUQ6IG51bWJlcixcbiAgICBmYXJQbGFuZTogbnVtYmVyLFxuICAgIGNvbXBvbmVudDogUmF5bWFyY2hpbmdDb21wb25lbnRcbiAgKTogeyBmcm9udDogTWF0ZXJpYWw7IGJhY2s6IE1hdGVyaWFsIH0gfCB1bmRlZmluZWQge1xuICAgIGxldCBzbG90UGFpcnMgPSB0aGlzLl9fY29tcG9uZW50U2hhZG93UG9pbnRTbG90cy5nZXQoc2hhZG93U2xvdCk7XG4gICAgaWYgKHNsb3RQYWlycyA9PSBudWxsKSB7XG4gICAgICBzbG90UGFpcnMgPSBuZXcgTWFwKCk7XG4gICAgICB0aGlzLl9fY29tcG9uZW50U2hhZG93UG9pbnRTbG90cy5zZXQoc2hhZG93U2xvdCwgc2xvdFBhaXJzKTtcbiAgICB9XG4gICAgbGV0IHBhaXIgPSBzbG90UGFpcnMuZ2V0KGNvbXBvbmVudC5jb21wb25lbnRTSUQpO1xuICAgIGlmIChwYWlyID09IG51bGwpIHtcbiAgICAgIGNvbnN0IGZyb250ID0gY3JlYXRlTm9kZUJhc2VkUmF5bWFyY2hpbmdDb21wb25lbnRTaGFkb3dNYXRlcmlhbCh0aGlzLl9fZW5naW5lLCBjb21wb25lbnQsICdwYXJhYm9sb2lkRnJvbnQnKTtcbiAgICAgIGNvbnN0IGJhY2sgPSBjcmVhdGVOb2RlQmFzZWRSYXltYXJjaGluZ0NvbXBvbmVudFNoYWRvd01hdGVyaWFsKHRoaXMuX19lbmdpbmUsIGNvbXBvbmVudCwgJ3BhcmFib2xvaWRCYWNrJyk7XG4gICAgICBpZiAoZnJvbnQgPT0gbnVsbCB8fCBiYWNrID09IG51bGwpIHtcbiAgICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICAgIH1cbiAgICAgIHBhaXIgPSB7IGZyb250LCBiYWNrIH07XG4gICAgICBzbG90UGFpcnMuc2V0KGNvbXBvbmVudC5jb21wb25lbnRTSUQsIHBhaXIpO1xuICAgIH1cblxuICAgIC8vIEEgc2xvdCBjYW4gYmUgcmVhc3NpZ25lZCB0byBhbm90aGVyIGxpZ2h0LCBzbyBrZWVwIHRoZSBsaWdodCBpbmRleCBjdXJyZW50LlxuICAgIGNvbnN0IGxpZ2h0SW5kZXggPSBTY2FsYXIuZnJvbUNvcHlOdW1iZXIobGlnaHRDb21wb25lbnRTSUQpO1xuICAgIHBhaXIuZnJvbnQuc2V0UGFyYW1ldGVyKCdsaWdodEluZGV4JywgbGlnaHRJbmRleCk7XG4gICAgcGFpci5iYWNrLnNldFBhcmFtZXRlcignbGlnaHRJbmRleCcsIGxpZ2h0SW5kZXgpO1xuICAgIHRoaXMuX19zZXRTaGFkb3dQb2ludEZhclBsYW5lKHBhaXIsIGZhclBsYW5lKTtcbiAgICByZXR1cm4gcGFpcjtcbiAgfVxuXG4gIHByaXZhdGUgX191cGRhdGVTaGFkb3dQb2ludEZhclBsYW5lKHNoYWRvd1Nsb3Q6IG51bWJlciwgZmFyUGxhbmU6IG51bWJlcikge1xuICAgIGNvbnN0IHBhaXIgPSB0aGlzLl9fc2hhZG93UG9pbnRTbG90cy5nZXQoc2hhZG93U2xvdCk7XG4gICAgaWYgKHBhaXIgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX3NldFNoYWRvd1BvaW50RmFyUGxhbmUocGFpciwgZmFyUGxhbmUpO1xuICAgIH1cbiAgICBjb25zdCBjb21wb25lbnRQYWlycyA9IHRoaXMuX19jb21wb25lbnRTaGFkb3dQb2ludFNsb3RzLmdldChzaGFkb3dTbG90KTtcbiAgICBpZiAoY29tcG9uZW50UGFpcnMgIT0gbnVsbCkge1xuICAgICAgZm9yIChjb25zdCBjb21wb25lbnRQYWlyIG9mIGNvbXBvbmVudFBhaXJzLnZhbHVlcygpKSB7XG4gICAgICAgIHRoaXMuX19zZXRTaGFkb3dQb2ludEZhclBsYW5lKGNvbXBvbmVudFBhaXIsIGZhclBsYW5lKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICBwcml2YXRlIF9fY3JlYXRlU2hhZG93UGFzc2VzKHBhcmFtczogUmF5bWFyY2hpbmdTaGFkb3dQYXNzUGFyYW1zKTogUmVuZGVyUGFzc1tdIHtcbiAgICBjb25zdCB7IGxpZ2h0Q29tcG9uZW50LCBraW5kLCBzaGFkb3dTbG90LCBmYXJQbGFuZSB9ID0gcGFyYW1zO1xuXG4gICAgaWYgKHRoaXMuX19pc0NvbXBvbmVudFNoYWRvd01vZGUpIHtcbiAgICAgIC8vIE9uZSBkZXB0aC10ZXN0ZWQgY2FzdGVyIHBhc3MgcGVyIGNhc3RTaGFkb3cgY29tcG9uZW50OiBlYWNoIGtlZXBzIGl0cyBvd25cbiAgICAgIC8vIHRleHR1cmVzIGFuZCB1bmlmb3JtcyBpbiB0aGUgc2hhZG93IG1hcC5cbiAgICAgIGNvbnN0IHBhc3NlczogUmVuZGVyUGFzc1tdID0gW107XG4gICAgICBmb3IgKGNvbnN0IGNvbXBvbmVudCBvZiB0aGlzLl9fZ2V0U29ydGVkQ29tcG9uZW50cygpKSB7XG4gICAgICAgIGNvbnN0IGNvbXBvbmVudFNJRCA9IGNvbXBvbmVudC5jb21wb25lbnRTSUQ7XG4gICAgICAgIGlmICghY29tcG9uZW50LmNhc3RTaGFkb3cgfHwgIXRoaXMuX19jb21wb25lbnRNYXRlcmlhbHMuaGFzKGNvbXBvbmVudFNJRCkpIHtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgICBsZXQgbWF0ZXJpYWw6IE1hdGVyaWFsIHwgdW5kZWZpbmVkO1xuICAgICAgICBpZiAoa2luZCA9PT0gJ3JlZ3VsYXInKSB7XG4gICAgICAgICAgbWF0ZXJpYWwgPSB0aGlzLl9fY29tcG9uZW50U2hhZG93UmVndWxhck1hdGVyaWFscy5nZXQoY29tcG9uZW50U0lEKTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBjb25zdCBwYWlyID0gdGhpcy5fX2dldENvbXBvbmVudFNoYWRvd1BvaW50TWF0ZXJpYWxzKFxuICAgICAgICAgICAgc2hhZG93U2xvdCxcbiAgICAgICAgICAgIGxpZ2h0Q29tcG9uZW50LmNvbXBvbmVudFNJRCxcbiAgICAgICAgICAgIGZhclBsYW5lID8/IDEwMDAsXG4gICAgICAgICAgICBjb21wb25lbnRcbiAgICAgICAgICApO1xuICAgICAgICAgIG1hdGVyaWFsID0ga2luZCA9PT0gJ3BhcmFib2xvaWRGcm9udCcgPyBwYWlyPy5mcm9udCA6IHBhaXI/LmJhY2s7XG4gICAgICAgIH1cbiAgICAgICAgaWYgKG1hdGVyaWFsID09IG51bGwpIHtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgICBwYXNzZXMucHVzaCh0aGlzLl9fY3JlYXRlU2hhZG93UGFzcyhtYXRlcmlhbCwgcGFyYW1zKSk7XG4gICAgICB9XG4gICAgICByZXR1cm4gcGFzc2VzO1xuICAgIH1cblxuICAgIGxldCBtYXRlcmlhbDogTWF0ZXJpYWwgfCB1bmRlZmluZWQ7XG4gICAgaWYgKGtpbmQgPT09ICdyZWd1bGFyJykge1xuICAgICAgbWF0ZXJpYWwgPSB0aGlzLl9fc2hhZG93UmVndWxhck1hdGVyaWFsO1xuICAgIH0gZWxzZSB7XG4gICAgICBjb25zdCBwYWlyID0gdGhpcy5fX2dldFNoYWRvd1BvaW50TWF0ZXJpYWxzKHNoYWRvd1Nsb3QsIGxpZ2h0Q29tcG9uZW50LmNvbXBvbmVudFNJRCwgZmFyUGxhbmUgPz8gMTAwMCk7XG4gICAgICBtYXRlcmlhbCA9IGtpbmQgPT09ICdwYXJhYm9sb2lkRnJvbnQnID8gcGFpcj8uZnJvbnQgOiBwYWlyPy5iYWNrO1xuICAgIH1cbiAgICBpZiAobWF0ZXJpYWwgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIFtdO1xuICAgIH1cbiAgICByZXR1cm4gW3RoaXMuX19jcmVhdGVTaGFkb3dQYXNzKG1hdGVyaWFsLCBwYXJhbXMpXTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIG9uZSBidWZmZXItbGVzcyBTREYgc2hhZG93IGNhc3RlciBwYXNzIHdpdGggdGhlIGdpdmVuIG1hdGVyaWFsLlxuICAgKlxuICAgKiBAcGFyYW0gbWF0ZXJpYWwgLSBUaGUgY29tcG9uZW50J3MgKG9yIG1lcmdlZCkgc2hhZG93IGNhc3RlciBtYXRlcmlhbFxuICAgKiBAcGFyYW0gcGFyYW1zIC0gVGhlIHNoYWRvdyBtYXAgdmFyaWFudCByZXF1ZXN0XG4gICAqL1xuICBwcml2YXRlIF9fY3JlYXRlU2hhZG93UGFzcyhcbiAgICBtYXRlcmlhbDogTWF0ZXJpYWwsXG4gICAgeyBsaWdodEVudGl0eSwgZnJhbWVidWZmZXIsIGtpbmQgfTogUmF5bWFyY2hpbmdTaGFkb3dQYXNzUGFyYW1zXG4gICk6IFJlbmRlclBhc3Mge1xuICAgIGNvbnN0IHJlbmRlclBhc3MgPSBuZXcgUmVuZGVyUGFzcyh0aGlzLl9fZW5naW5lKTtcbiAgICAvLyBTaGFkb3cgcGFzc2VzIGFyZSBub3QgWFIgbWFpbiBwYXNzZXM6IHRoZXkgdXNlIHRoZSBsaWdodCBjYW1lcmEgYW5kIHJ1biBvbmNlLlxuICAgIHJlbmRlclBhc3MuaXNWclJlbmRlcmluZyA9IGZhbHNlO1xuICAgIHJlbmRlclBhc3Muc2V0QnVmZmVyTGVzc0Z1bGxTY3JlZW5SZW5kZXJpbmcobWF0ZXJpYWwpO1xuICAgIHJlbmRlclBhc3Muc2V0RnJhbWVidWZmZXIoZnJhbWVidWZmZXIpO1xuICAgIC8vIFRoZSBtZXNoIGNhc3RlciBwYXNzIG9mIHRoZSBzYW1lIGxpZ2h0IGhhcyBhbHJlYWR5IGNsZWFyZWQgdGhlIG1vbWVudCBtYXAgYW5kXG4gICAgLy8gd3JpdHRlbiBpdHMgZGVwdGgsIHNvIHRoaXMgcGFzcyBrZWVwcyBib3RoIGFuZCBvbmx5IHdyaXRlcyB3aGVyZSB0aGUgU0RGIGlzIG5lYXJlci5cbiAgICByZW5kZXJQYXNzLnRvQ2xlYXJDb2xvckJ1ZmZlciA9IGZhbHNlO1xuICAgIHJlbmRlclBhc3MudG9DbGVhckRlcHRoQnVmZmVyID0gZmFsc2U7XG4gICAgcmVuZGVyUGFzcy5pc0RlcHRoVGVzdCA9IHRydWU7XG4gICAgcmVuZGVyUGFzcy5kZXB0aFdyaXRlTWFzayA9IHRydWU7XG4gICAgaWYgKGtpbmQgPT09ICdyZWd1bGFyJykge1xuICAgICAgLy8gVGhlIHNoYWRvdyBjYW1lcmEgbXVzdCBkcml2ZSBnZXRfdmlld01hdHJpeCAvIGdldF9wcm9qZWN0aW9uTWF0cml4IGluIHRoZSBzaGFkZXIuXG4gICAgICByZW5kZXJQYXNzLmNhbWVyYUNvbXBvbmVudCA9IChsaWdodEVudGl0eSBhcyB1bmtub3duIGFzIHsgZ2V0Q2FtZXJhKCk6IENhbWVyYUNvbXBvbmVudCB9KS5nZXRDYW1lcmEoKTtcbiAgICB9XG4gICAgcmVuZGVyUGFzcy50cnlUb1NldFVuaXF1ZU5hbWUoYFJheW1hcmNoaW5nU2hhZG93XyR7a2luZH1gLCB0cnVlKTtcbiAgICByZXR1cm4gcmVuZGVyUGFzcztcbiAgfVxuXG4gIC8qKlxuICAgKiBDb3BpZXMgdGhlIGdyYXBoIHBhcmFtZXRlcnMgKHVuaWZvcm0gdmFsdWVzLCB0ZXh0dXJlcykgYW5kIHRoZSBjdXJyZW50IHRyYW5zZm9ybXNcbiAgICogZnJvbSB0aGUgdmlzaWJsZSByYXltYXJjaGluZyBtYXRlcmlhbHMgdG8gdGhlIFNERiBzaGFkb3cgY2FzdGVyIG1hdGVyaWFscy5cbiAgICpcbiAgICogV2l0aCBwZXItY29tcG9uZW50IHZpc2libGUgbWF0ZXJpYWxzLCBlYWNoIGNvbXBvbmVudCdzIGNhc3RlciBtYXRlcmlhbHMgYXJlIGl0c1xuICAgKiBvd24gKHNhbWUgc2VtYW50aWMgbmFtZXMsIG5vIHBvc3RmaXhpbmcpOiB0aGVpciB1bmlmb3Jtcy90ZXh0dXJlcyBhcmUgY29waWVkIGZyb21cbiAgICogdGhhdCBjb21wb25lbnQncyB2aXNpYmxlIG1hdGVyaWFsIGFuZCB0aGUgY29tcG9uZW50J3Mgd29ybGQgbWF0cml4IGlzIHNldCBvbiB0aGVtLlxuICAgKiBPdGhlcndpc2UgdGhlIGxlZ2FjeSBtZXJnZWQgY2FzdGVycyBhcmUgZmVkIGZyb20gdGhlIG1lcmdlZCB2aXNpYmxlIG1hdGVyaWFsLlxuICAgKlxuICAgKiBUaGlzIHJ1bnMgb25jZSBwZXIgZnJhbWUgQkVGT1JFIEVuZ2luZS5wcm9jZXNzOiBXZWJHUFUgdXBsb2FkcyBtYXRlcmlhbCB2YWx1ZXMgaW4gdGhlXG4gICAqIHByZXJlbmRlciBzdGFnZSwgc28gdXBkYXRpbmcgdGhlbSBvbmx5IGluIGEgcmVuZGVyIHBhc3MgaG9vayB3b3VsZCBsZWF2ZSB0aGUgc2hhZG93XG4gICAqIHBhc3NlcyBvbmUgZnJhbWUgYmVoaW5kLiBzZXRQYXJhbWV0ZXIgLyBzZXRUZXh0dXJlUGFyYW1ldGVyIHJldHVybiBlYXJseSBmb3IgaWRlbnRpY2FsXG4gICAqIHZhbHVlcywgc28gdGhlIGNvcHkgaXMgY2hlYXAuXG4gICAqL1xuICBzeW5jU2hhZG93TWF0ZXJpYWxQYXJhbWV0ZXJzKCkge1xuICAgIGlmICh0aGlzLl9faXNDb21wb25lbnRTaGFkb3dNb2RlKSB7XG4gICAgICB0aGlzLl9fc3luY0NvbXBvbmVudFNoYWRvd01hdGVyaWFsUGFyYW1ldGVycygpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBpZiAodGhpcy5fX3NoYWRvd0pzb24gPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IG1hdGVyaWFsczogTWF0ZXJpYWxbXSA9IFtdO1xuICAgIGlmICh0aGlzLl9fc2hhZG93UmVndWxhck1hdGVyaWFsICE9IG51bGwpIHtcbiAgICAgIG1hdGVyaWFscy5wdXNoKHRoaXMuX19zaGFkb3dSZWd1bGFyTWF0ZXJpYWwpO1xuICAgIH1cbiAgICBmb3IgKGNvbnN0IHBhaXIgb2YgdGhpcy5fX3NoYWRvd1BvaW50U2xvdHMudmFsdWVzKCkpIHtcbiAgICAgIG1hdGVyaWFscy5wdXNoKHBhaXIuZnJvbnQsIHBhaXIuYmFjayk7XG4gICAgfVxuXG4gICAgY29uc3QgY29tcG9uZW50TWF0ZXJpYWxzID0gdGhpcy5fX2NvbXBvbmVudE1hdGVyaWFscztcbiAgICBjb25zdCBsZWdhY3lNYXRlcmlhbCA9IHRoaXMuZ2V0TGVnYWN5TWF0ZXJpYWwoKTtcbiAgICBjb25zdCBmaXJzdE1hdGVyaWFsID1cbiAgICAgIGNvbXBvbmVudE1hdGVyaWFscy5zaXplID4gMCA/IChjb21wb25lbnRNYXRlcmlhbHMudmFsdWVzKCkubmV4dCgpLnZhbHVlIGFzIE1hdGVyaWFsKSA6IGxlZ2FjeU1hdGVyaWFsO1xuICAgIGNvbnN0IGNvcHlTaGFyZWRQYXJhbWV0ZXIgPSAobWF0ZXJpYWw6IE1hdGVyaWFsLCBzZW1hbnRpYzogc3RyaW5nLCBpbmZvOiBTaGFkZXJTZW1hbnRpY3NJbmZvKSA9PiB7XG4gICAgICBpZiAoZmlyc3RNYXRlcmlhbCA9PSBudWxsKSB7XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cbiAgICAgIGlmIChDb21wb3NpdGlvblR5cGUuaXNUZXh0dXJlKGluZm8uY29tcG9zaXRpb25UeXBlKSkge1xuICAgICAgICBjb25zdCB0ZXh0dXJlUGFyYW1ldGVyID0gZmlyc3RNYXRlcmlhbC5nZXRUZXh0dXJlUGFyYW1ldGVyKHNlbWFudGljIGFzIG5ldmVyKTtcbiAgICAgICAgaWYgKHRleHR1cmVQYXJhbWV0ZXIgIT0gbnVsbCkge1xuICAgICAgICAgIG1hdGVyaWFsLnNldFRleHR1cmVQYXJhbWV0ZXIoc2VtYW50aWMgYXMgbmV2ZXIsIHRleHR1cmVQYXJhbWV0ZXJbMV0sIHRleHR1cmVQYXJhbWV0ZXJbMl0pO1xuICAgICAgICB9XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBjb25zdCB2YWx1ZSA9IGZpcnN0TWF0ZXJpYWwuZ2V0UGFyYW1ldGVyKHNlbWFudGljIGFzIG5ldmVyKTtcbiAgICAgICAgaWYgKHZhbHVlICE9IG51bGwpIHtcbiAgICAgICAgICBtYXRlcmlhbC5zZXRQYXJhbWV0ZXIoc2VtYW50aWMgYXMgbmV2ZXIsIHZhbHVlKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH07XG4gICAgY29uc3QgcmF5bWFyY2hpbmdDb21wb25lbnRzID0gdGhpcy5fX2VuZ2luZS5jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudHNXaXRoVHlwZShcbiAgICAgIFJheW1hcmNoaW5nQ29tcG9uZW50XG4gICAgKSBhcyBSYXltYXJjaGluZ0NvbXBvbmVudFtdO1xuXG4gICAgLy8gVGhlIG1lcmdlZCBjYXN0ZXIgZ3JhcGggY29udGFpbnMgZXZlcnkgY2FzdFNoYWRvdyBjb21wb25lbnQsIHNvIGl0cyBtYXJjaCBpc1xuICAgIC8vIGNsaXBwZWQgdG8gdGhlIHVuaW9uIG9mIHRoZWlyIHdvcmxkIEFBQkJzLlxuICAgIGxldCB1bmlvbk1pblggPSBOdW1iZXIuUE9TSVRJVkVfSU5GSU5JVFk7XG4gICAgbGV0IHVuaW9uTWluWSA9IE51bWJlci5QT1NJVElWRV9JTkZJTklUWTtcbiAgICBsZXQgdW5pb25NaW5aID0gTnVtYmVyLlBPU0lUSVZFX0lORklOSVRZO1xuICAgIGxldCB1bmlvbk1heFggPSBOdW1iZXIuTkVHQVRJVkVfSU5GSU5JVFk7XG4gICAgbGV0IHVuaW9uTWF4WSA9IE51bWJlci5ORUdBVElWRV9JTkZJTklUWTtcbiAgICBsZXQgdW5pb25NYXhaID0gTnVtYmVyLk5FR0FUSVZFX0lORklOSVRZO1xuICAgIGxldCB1bmlvbmFibGUgPSBmYWxzZTtcbiAgICBmb3IgKGNvbnN0IHJheW1hcmNoaW5nQ29tcG9uZW50IG9mIHJheW1hcmNoaW5nQ29tcG9uZW50cykge1xuICAgICAgaWYgKCFyYXltYXJjaGluZ0NvbXBvbmVudC5jYXN0U2hhZG93KSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgdW5pb25hYmxlID0gdHJ1ZTtcbiAgICAgIGNvbnN0IGFhYmIgPSB0aGlzLl9nZXRDYWNoZWRBYWJiKHJheW1hcmNoaW5nQ29tcG9uZW50KTtcbiAgICAgIGlmIChhYWJiID09IG51bGwpIHtcbiAgICAgICAgdW5pb25hYmxlID0gZmFsc2U7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgICAgdW5pb25NaW5YID0gTWF0aC5taW4odW5pb25NaW5YLCBhYWJiLm1pbi54KTtcbiAgICAgIHVuaW9uTWluWSA9IE1hdGgubWluKHVuaW9uTWluWSwgYWFiYi5taW4ueSk7XG4gICAgICB1bmlvbk1pblogPSBNYXRoLm1pbih1bmlvbk1pblosIGFhYmIubWluLnopO1xuICAgICAgdW5pb25NYXhYID0gTWF0aC5tYXgodW5pb25NYXhYLCBhYWJiLm1heC54KTtcbiAgICAgIHVuaW9uTWF4WSA9IE1hdGgubWF4KHVuaW9uTWF4WSwgYWFiYi5tYXgueSk7XG4gICAgICB1bmlvbk1heFogPSBNYXRoLm1heCh1bmlvbk1heFosIGFhYmIubWF4LnopO1xuICAgIH1cbiAgICBjb25zdCBzaGFkb3dBYWJiTWluID0gdW5pb25hYmxlXG4gICAgICA/IFZlY3RvcjMuZnJvbUNvcHkzKHVuaW9uTWluWCwgdW5pb25NaW5ZLCB1bmlvbk1pblopXG4gICAgICA6IFJBWU1BUkNISU5HX1VOQk9VTkRFRF9BQUJCX01JTjtcbiAgICBjb25zdCBzaGFkb3dBYWJiTWF4ID0gdW5pb25hYmxlXG4gICAgICA/IFZlY3RvcjMuZnJvbUNvcHkzKHVuaW9uTWF4WCwgdW5pb25NYXhZLCB1bmlvbk1heFopXG4gICAgICA6IFJBWU1BUkNISU5HX1VOQk9VTkRFRF9BQUJCX01BWDtcblxuICAgIGZvciAoY29uc3QgbWF0ZXJpYWwgb2YgbWF0ZXJpYWxzKSB7XG4gICAgICBtYXRlcmlhbC5zZXRQYXJhbWV0ZXIoJ3JheW1hcmNoQWFiYk1pbicsIHNoYWRvd0FhYmJNaW4pO1xuICAgICAgbWF0ZXJpYWwuc2V0UGFyYW1ldGVyKCdyYXltYXJjaEFhYmJNYXgnLCBzaGFkb3dBYWJiTWF4KTtcbiAgICAgIGZvciAoY29uc3QgaW5mbyBvZiBtYXRlcmlhbC5maWVsZHNJbmZvQXJyYXkpIHtcbiAgICAgICAgY29uc3Qgc2VtYW50aWMgPSBpbmZvLnNlbWFudGljO1xuICAgICAgICBpZiAoXG4gICAgICAgICAgc2VtYW50aWMuc3RhcnRzV2l0aCgnd29ybGRNYXRyaXhfJykgfHxcbiAgICAgICAgICBzZW1hbnRpYy5zdGFydHNXaXRoKCdyYXltYXJjaE9iamVjdElkXycpIHx8XG4gICAgICAgICAgc2VtYW50aWMgPT09ICdyYXltYXJjaEFhYmJNaW4nIHx8XG4gICAgICAgICAgc2VtYW50aWMgPT09ICdyYXltYXJjaEFhYmJNYXgnIHx8XG4gICAgICAgICAgc2VtYW50aWMgPT09ICdsaWdodEluZGV4JyB8fFxuICAgICAgICAgIHNlbWFudGljID09PSAnc2hhZG93RmFyUGxhbmUnXG4gICAgICAgICkge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIC8vIFBlci1jb21wb25lbnQgdW5pZm9ybSBuYW1lcyBhcmUgYG5hbWVfPGNvbXBvbmVudFNJRD5gIGluIHRoZSBtZXJnZWQgc2hhZG93XG4gICAgICAgIC8vIGdyYXBoLiBSZWFkIHRoZSB2YWx1ZSBmcm9tIHRoYXQgY29tcG9uZW50J3Mgb3duIG1hdGVyaWFsLlxuICAgICAgICBjb25zdCBzdWZmaXhlZCA9IC9eKC4qKV8oXFxkKykkLy5leGVjKHNlbWFudGljKTtcbiAgICAgICAgY29uc3QgY29tcG9uZW50TWF0ZXJpYWwgPSBzdWZmaXhlZCAhPSBudWxsID8gY29tcG9uZW50TWF0ZXJpYWxzLmdldChOdW1iZXIoc3VmZml4ZWRbMl0pKSA6IHVuZGVmaW5lZDtcbiAgICAgICAgaWYgKGNvbXBvbmVudE1hdGVyaWFsICE9IG51bGwpIHtcbiAgICAgICAgICBjb25zdCBiYXNlU2VtYW50aWMgPSBzdWZmaXhlZCFbMV07XG4gICAgICAgICAgaWYgKENvbXBvc2l0aW9uVHlwZS5pc1RleHR1cmUoaW5mby5jb21wb3NpdGlvblR5cGUpKSB7XG4gICAgICAgICAgICBjb25zdCB0ZXh0dXJlUGFyYW1ldGVyID0gY29tcG9uZW50TWF0ZXJpYWwuZ2V0VGV4dHVyZVBhcmFtZXRlcihiYXNlU2VtYW50aWMgYXMgbmV2ZXIpO1xuICAgICAgICAgICAgaWYgKHRleHR1cmVQYXJhbWV0ZXIgIT0gbnVsbCkge1xuICAgICAgICAgICAgICBtYXRlcmlhbC5zZXRUZXh0dXJlUGFyYW1ldGVyKHNlbWFudGljLCB0ZXh0dXJlUGFyYW1ldGVyWzFdLCB0ZXh0dXJlUGFyYW1ldGVyWzJdKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgY29uc3QgdmFsdWUgPSBjb21wb25lbnRNYXRlcmlhbC5nZXRQYXJhbWV0ZXIoYmFzZVNlbWFudGljIGFzIG5ldmVyKTtcbiAgICAgICAgICAgIGlmICh2YWx1ZSAhPSBudWxsKSB7XG4gICAgICAgICAgICAgIG1hdGVyaWFsLnNldFBhcmFtZXRlcihzZW1hbnRpYywgdmFsdWUpO1xuICAgICAgICAgICAgfVxuICAgICAgICAgIH1cbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBjb3B5U2hhcmVkUGFyYW1ldGVyKG1hdGVyaWFsLCBzZW1hbnRpYywgaW5mbyk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgLy8gQ3VycmVudCB0cmFuc2Zvcm1zL29iamVjdCBpZHMgKHRoZSB2aXNpYmxlIG1hdGVyaWFsIGlzIHVwZGF0ZWQgbGF0ZXIgaW4gdGhlIGZyYW1lKS5cbiAgICAgIGZvciAoY29uc3QgcmF5bWFyY2hpbmdDb21wb25lbnQgb2YgcmF5bWFyY2hpbmdDb21wb25lbnRzKSB7XG4gICAgICAgIGlmICghcmF5bWFyY2hpbmdDb21wb25lbnQuY2FzdFNoYWRvdykge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IHNjZW5lR3JhcGggPSByYXltYXJjaGluZ0NvbXBvbmVudC5lbnRpdHkudHJ5VG9HZXRTY2VuZUdyYXBoKCk7XG4gICAgICAgIGlmIChzY2VuZUdyYXBoICE9IG51bGwpIHtcbiAgICAgICAgICBtYXRlcmlhbC5zZXRQYXJhbWV0ZXIoYHdvcmxkTWF0cml4XyR7cmF5bWFyY2hpbmdDb21wb25lbnQuY29tcG9uZW50U0lEfWAsIHNjZW5lR3JhcGgubWF0cml4SW5uZXIpO1xuICAgICAgICB9XG4gICAgICAgIG1hdGVyaWFsLnNldFBhcmFtZXRlcihcbiAgICAgICAgICBgcmF5bWFyY2hPYmplY3RJZF8ke3JheW1hcmNoaW5nQ29tcG9uZW50LmNvbXBvbmVudFNJRH1gLFxuICAgICAgICAgIFNjYWxhci5mcm9tQ29weU51bWJlcihyYXltYXJjaGluZ0NvbXBvbmVudC5jb21wb25lbnRTSUQpXG4gICAgICAgICk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFBlci1jb21wb25lbnQgdmFyaWFudCBvZiB0aGUgc2hhZG93IGNhc3RlciBwYXJhbWV0ZXIgc3luYzogY29waWVzIGVhY2ggY29tcG9uZW50J3NcbiAgICogdmlzaWJsZSB1bmlmb3Jtcy90ZXh0dXJlcyB0byBpdHMgb3duIGNhc3RlciBtYXRlcmlhbHMgKHRoZWlyIG5hbWVzIG1hdGNoKSBhbmQgc2V0c1xuICAgKiB0aGUgY29tcG9uZW50J3Mgd29ybGQgbWF0cml4IGFuZCB3b3JsZCBBQUJCLCB3aGljaCB0aGUgc2hhZG93IHNoYWRlciB1c2VzIGZvciB0aGVcbiAgICogZGlzdGFuY2Ugc2NhbGUgYW5kIHRoZSByYXkgaW50ZXJ2YWwuXG4gICAqL1xuICBwcml2YXRlIF9fc3luY0NvbXBvbmVudFNoYWRvd01hdGVyaWFsUGFyYW1ldGVycygpIHtcbiAgICBmb3IgKGNvbnN0IGNvbXBvbmVudCBvZiB0aGlzLl9fZ2V0U29ydGVkQ29tcG9uZW50cygpKSB7XG4gICAgICBjb25zdCBjb21wb25lbnRTSUQgPSBjb21wb25lbnQuY29tcG9uZW50U0lEO1xuICAgICAgaWYgKCFjb21wb25lbnQuY2FzdFNoYWRvdykge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IHZpc2libGVNYXRlcmlhbCA9IHRoaXMuX19jb21wb25lbnRNYXRlcmlhbHMuZ2V0KGNvbXBvbmVudFNJRCk7XG4gICAgICBpZiAodmlzaWJsZU1hdGVyaWFsID09IG51bGwpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBzaGFkb3dNYXRlcmlhbHM6IE1hdGVyaWFsW10gPSBbXTtcbiAgICAgIGNvbnN0IHJlZ3VsYXIgPSB0aGlzLl9fY29tcG9uZW50U2hhZG93UmVndWxhck1hdGVyaWFscy5nZXQoY29tcG9uZW50U0lEKTtcbiAgICAgIGlmIChyZWd1bGFyICE9IG51bGwpIHtcbiAgICAgICAgc2hhZG93TWF0ZXJpYWxzLnB1c2gocmVndWxhcik7XG4gICAgICB9XG4gICAgICBmb3IgKGNvbnN0IHNsb3RQYWlycyBvZiB0aGlzLl9fY29tcG9uZW50U2hhZG93UG9pbnRTbG90cy52YWx1ZXMoKSkge1xuICAgICAgICBjb25zdCBwYWlyID0gc2xvdFBhaXJzLmdldChjb21wb25lbnRTSUQpO1xuICAgICAgICBpZiAocGFpciAhPSBudWxsKSB7XG4gICAgICAgICAgc2hhZG93TWF0ZXJpYWxzLnB1c2gocGFpci5mcm9udCwgcGFpci5iYWNrKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgaWYgKHNoYWRvd01hdGVyaWFscy5sZW5ndGggPT09IDApIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IHNjZW5lR3JhcGggPSBjb21wb25lbnQuZW50aXR5LnRyeVRvR2V0U2NlbmVHcmFwaCgpO1xuICAgICAgY29uc3Qgd29ybGRNYXRyaXggPSBzY2VuZUdyYXBoPy5tYXRyaXhJbm5lcjtcbiAgICAgIGNvbnN0IGFhYmIgPSB0aGlzLl9nZXRDYWNoZWRBYWJiKGNvbXBvbmVudCk7XG4gICAgICBjb25zdCBhYWJiTWluID0gYWFiYj8ubWluID8/IFJBWU1BUkNISU5HX1VOQk9VTkRFRF9BQUJCX01JTjtcbiAgICAgIGNvbnN0IGFhYmJNYXggPSBhYWJiPy5tYXggPz8gUkFZTUFSQ0hJTkdfVU5CT1VOREVEX0FBQkJfTUFYO1xuICAgICAgZm9yIChjb25zdCBzaGFkb3dNYXRlcmlhbCBvZiBzaGFkb3dNYXRlcmlhbHMpIHtcbiAgICAgICAgaWYgKHdvcmxkTWF0cml4ICE9IG51bGwpIHtcbiAgICAgICAgICBzaGFkb3dNYXRlcmlhbC5zZXRQYXJhbWV0ZXIoUkFZTUFSQ0hJTkdfQ09NUE9ORU5UX1dPUkxEX01BVFJJWF9TRU1BTlRJQywgd29ybGRNYXRyaXgpO1xuICAgICAgICB9XG4gICAgICAgIHNoYWRvd01hdGVyaWFsLnNldFBhcmFtZXRlcigncmF5bWFyY2hBYWJiTWluJywgYWFiYk1pbik7XG4gICAgICAgIHNoYWRvd01hdGVyaWFsLnNldFBhcmFtZXRlcigncmF5bWFyY2hBYWJiTWF4JywgYWFiYk1heCk7XG4gICAgICAgIGZvciAoY29uc3QgaW5mbyBvZiBzaGFkb3dNYXRlcmlhbC5maWVsZHNJbmZvQXJyYXkpIHtcbiAgICAgICAgICBjb25zdCBzZW1hbnRpYyA9IGluZm8uc2VtYW50aWM7XG4gICAgICAgICAgaWYgKFxuICAgICAgICAgICAgc2VtYW50aWMgPT09IFJBWU1BUkNISU5HX0NPTVBPTkVOVF9XT1JMRF9NQVRSSVhfU0VNQU5USUMgfHxcbiAgICAgICAgICAgIHNlbWFudGljID09PSAncmF5bWFyY2hBYWJiTWluJyB8fFxuICAgICAgICAgICAgc2VtYW50aWMgPT09ICdyYXltYXJjaEFhYmJNYXgnIHx8XG4gICAgICAgICAgICBzZW1hbnRpYyA9PT0gJ2xpZ2h0SW5kZXgnIHx8XG4gICAgICAgICAgICBzZW1hbnRpYyA9PT0gJ3NoYWRvd0ZhclBsYW5lJ1xuICAgICAgICAgICkge1xuICAgICAgICAgICAgY29udGludWU7XG4gICAgICAgICAgfVxuICAgICAgICAgIGlmIChDb21wb3NpdGlvblR5cGUuaXNUZXh0dXJlKGluZm8uY29tcG9zaXRpb25UeXBlKSkge1xuICAgICAgICAgICAgY29uc3QgdGV4dHVyZVBhcmFtZXRlciA9IHZpc2libGVNYXRlcmlhbC5nZXRUZXh0dXJlUGFyYW1ldGVyKHNlbWFudGljKTtcbiAgICAgICAgICAgIGlmICh0ZXh0dXJlUGFyYW1ldGVyICE9IG51bGwpIHtcbiAgICAgICAgICAgICAgc2hhZG93TWF0ZXJpYWwuc2V0VGV4dHVyZVBhcmFtZXRlcihzZW1hbnRpYywgdGV4dHVyZVBhcmFtZXRlclsxXSwgdGV4dHVyZVBhcmFtZXRlclsyXSk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIGNvbnN0IHZhbHVlID0gdmlzaWJsZU1hdGVyaWFsLmdldFBhcmFtZXRlcihzZW1hbnRpYyk7XG4gICAgICAgICAgICBpZiAodmFsdWUgIT0gbnVsbCkge1xuICAgICAgICAgICAgICBzaGFkb3dNYXRlcmlhbC5zZXRQYXJhbWV0ZXIoc2VtYW50aWMsIHZhbHVlKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFDQSxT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O0FBQzFDLFlBQU0sV0FBVSxrQ0FBTSxRQUFOLFlBQWE7QUFDN0IsWUFBTSxXQUFVLGtDQUFNLFFBQU4sWUFBYTtBQUM3QixpQkFBVyxrQkFBa0IsaUJBQWlCO0FBQzVDLFlBQUksZUFBZSxNQUFNO0FBQ3ZCLHlCQUFlLGFBQWEsNkNBQTZDLFdBQVc7QUFBQSxRQUN0RjtBQUNBLHVCQUFlLGFBQWEsbUJBQW1CLE9BQU87QUFDdEQsdUJBQWUsYUFBYSxtQkFBbUIsT0FBTztBQUN0RCxtQkFBVyxRQUFRLGVBQWUsaUJBQWlCO0FBQ2pELGdCQUFNLFdBQVcsS0FBSztBQUN0QixjQUNFLGFBQWEsK0NBQ2IsYUFBYSxxQkFDYixhQUFhLHFCQUNiLGFBQWEsZ0JBQ2IsYUFBYSxrQkFDYjtBQUNBO0FBQUEsVUFDRjtBQUNBLGNBQUksZ0JBQWdCLFVBQVUsS0FBSyxlQUFlLEdBQUc7QUFDbkQsa0JBQU0sbUJBQW1CLGdCQUFnQixvQkFBb0IsUUFBUTtBQUNyRSxnQkFBSSxvQkFBb0IsTUFBTTtBQUM1Qiw2QkFBZSxvQkFBb0IsVUFBVSxpQkFBaUIsQ0FBQyxHQUFHLGlCQUFpQixDQUFDLENBQUM7QUFBQSxZQUN2RjtBQUFBLFVBQ0YsT0FBTztBQUNMLGtCQUFNLFFBQVEsZ0JBQWdCLGFBQWEsUUFBUTtBQUNuRCxnQkFBSSxTQUFTLE1BQU07QUFDakIsNkJBQWUsYUFBYSxVQUFVLEtBQUs7QUFBQSxZQUM3QztBQUFBLFVBQ0Y7QUFBQSxRQUNGO0FBQUEsTUFDRjtBQUFBLElBQ0Y7QUFBQSxFQUNGO0FBQ0Y7IiwKICAibmFtZXMiOiBbIl9faWJsU3RhdGVzIiwgIl9fY29tcG9uZW50TWF0ZXJpYWxzIiwgIl9fY29tcG9uZW50UGFzc2VzIiwgIl9fZmlyc3RDb21wb25lbnRQYXNzU0lEIiwgIl9fYWFiYkNhY2hlIiwgIl9fc2hhZG93UG9pbnRTbG90cyIsICJfX2lzQ29tcG9uZW50U2hhZG93TW9kZSIsICJfX2NvbXBvbmVudFNoYWRvd1JlZ3VsYXJNYXRlcmlhbHMiLCAiX19jb21wb25lbnRTaGFkb3dQb2ludFNsb3RzIiwgIl9fZW5naW5lIiwgIl9faG9zdCIsICJfX2V4cHJlc3Npb24iLCAiX19zaGFkb3dKc29uIiwgIl9fc2hhZG93UmVndWxhck1hdGVyaWFsIiwgIl9fcHJlcGFyZUxlZ2FjeVBhc3MiLCAiX19sZWdhY3lSZW5kZXJQYXNzIiwgIl9fYXBwbHlCYWNrQnVmZmVyVGV4dHVyZSIsICJfX2dldENvbXBvbmVudFBhc3NlcyIsICJfX2dldFNvcnRlZENvbXBvbmVudHMiLCAiX19wcmVwYXJlQ29tcG9uZW50UGFzcyIsICJ4IiwgInkiLCAiX19hcHBseUlibFRvTWF0ZXJpYWwiLCAiX19jcmVhdGVTaGFkb3dQYXNzZXMiLCAiX191cGRhdGVTaGFkb3dQb2ludEZhclBsYW5lIiwgIl9fZ2V0U2hhZG93UG9pbnRNYXRlcmlhbHMiLCAiX19zZXRTaGFkb3dQb2ludEZhclBsYW5lIiwgIl9fZ2V0Q29tcG9uZW50U2hhZG93UG9pbnRNYXRlcmlhbHMiLCAibWF0ZXJpYWwiLCAiX19jcmVhdGVTaGFkb3dQYXNzIiwgIl9fc3luY0NvbXBvbmVudFNoYWRvd01hdGVyaWFsUGFyYW1ldGVycyJdCn0K
