// src/foundation/helpers/Shadow/ShadowSystem.ts
import { LightComponent } from "../../components/Light/LightComponent.js";
import { RaymarchingComponent } from "../../components/Raymarching/RaymarchingComponent.js";
import { ComponentType } from "../../definitions/ComponentType.js";
import { LightType } from "../../definitions/LightType.js";
import { PixelFormat } from "../../definitions/PixelFormat.js";
import { TextureFormat } from "../../definitions/TextureFormat.js";
import { TextureParameter } from "../../definitions/TextureParameter.js";
import { VectorN } from "../../math/VectorN.js";
import { Logger } from "../../misc/Logger.js";
import { Expression } from "../../renderer/Expression.js";
import { Sampler } from "../../textures/Sampler.js";
import { attachLightShadowCamera } from "../EntityHelper.js";
import { GaussianBlur } from "../GaussianBlurHelper.js";
import { RenderableHelper } from "../RenderableHelper.js";
import { PointShadowMap } from "./PointShadowMap.js";
import { isLightEntity, isShadowCaster } from "./ShadowCasterFilter.js";
import { ShadowDirectionalAutoFit } from "./ShadowDirectionalAutoFit.js";
import { ShadowMap } from "./ShadowMap.js";
import { updateSpotLightShadowZNear } from "./ShadowSpotLightZNear.js";
var ShadowSystem = class {
  /**
   * Creates a new ShadowSystem instance with the specified shadow map resolution.
   * Initializes shadow map and point shadow map systems, along with framebuffers for texture arrays.
   * @param shadowMapSize - The resolution (width and height) of shadow maps in pixels
   */
  constructor(engine, shadowMapSize) {
    this.$o = [];
    this.ep = [];
    this.fp = [];
    this.gp = [];
    this.mp = false;
    /** Incremented whenever the content of the depth bias matrices changes. */
    this.hp = 0;
    /** `__depthBiasPVVersion` last written to each material, indexed by material UID. */
    this.up = [];
    this.ip = false;
    /** Last shadow state, so a material assigned later (e.g. the raymarching material) can receive it. */
    this.jp = [];
    /** Far plane of the paraboloid shadow map of each shadow slot (indexed by slot). */
    this.Zo = [];
    this.c = engine;
    this.ap = new ShadowDirectionalAutoFit(engine);
    this._o = new ShadowMap(engine);
    this.Yo = new PointShadowMap(engine);
    this.dp = new GaussianBlur(engine);
    const [shadowMapArrayFramebuffer, _shadowMapArrayRenderTargetTexture] = RenderableHelper.createFrameBufferTextureArray(engine, {
      width: shadowMapSize,
      height: shadowMapSize,
      arrayLength: engine.config.maxLightNumberOrOne,
      level: 0,
      internalFormat: TextureFormat.RG16F,
      format: PixelFormat.RG,
      type: ComponentType.Float
    });
    this.kp = shadowMapArrayFramebuffer;
    const [pointShadowMapArrayFramebuffer, _pointShadowMapArrayRenderTargetTexture] = RenderableHelper.createFrameBufferTextureArray(engine, {
      width: shadowMapSize,
      height: shadowMapSize,
      arrayLength: engine.config.maxLightNumberOrOne,
      level: 0,
      internalFormat: TextureFormat.RGBA16F,
      format: PixelFormat.RGBA,
      type: ComponentType.Float
    });
    this.lp = pointShadowMapArrayFramebuffer;
  }
  /**
   * Generates rendering expressions for shadow mapping based on the provided entities and active lights.
   * Creates shadow map render passes for each shadow-casting light and applies Gaussian blur post-processing.
   * @param entities - Array of scene graph entities to be rendered for shadow mapping
   * @returns Array of Expression objects containing the shadow mapping render passes
   */
  getExpressions(entities, additionalMaterials = [], raymarchingShadowPassProvider) {
    var _a, _b, _c, _d;
    this.qp = raymarchingShadowPassProvider;
    if (this.c.config.maxLightNumber <= 0) {
      return [];
    }
    this.ap.update(entities);
    this.rp(entities);
    const shadowCasters = entities.filter(isShadowCaster);
    const expressions = [];
    const depthTextureIndexList = new Array(this.c.config.maxLightNumber).fill(-1);
    const pointLightFarPlaneList = new Array(this.c.config.maxLightNumber).fill(1e3);
    let depthTextureCount = 0;
    let pointDepthTextureCount = 0;
    const lightComponents = this.c.componentRepository.getComponentsWithType(LightComponent);
    this.$o.length = lightComponents.length;
    this.ep.length = lightComponents.length;
    this.fp.length = lightComponents.length;
    this.gp.length = lightComponents.length;
    this.vp(
      lightComponents,
      shadowCasters.length > 0 || ((_a = raymarchingShadowPassProvider == null ? void 0 : raymarchingShadowPassProvider.hasCaster()) != null ? _a : false)
    );
    for (const lightComponent of lightComponents) {
      if (lightComponent._shadowSlot >= 0) {
        attachLightShadowCamera(this.c, lightComponent.entity);
      }
    }
    for (let i = 0; i < lightComponents.length; i++) {
      const lightComponent = lightComponents[i];
      this.$o[i] = lightComponent.type;
      this.ep[i] = lightComponent.enable;
      this.fp[i] = lightComponent.castShadow;
      this.gp[i] = lightComponent.componentSID;
      const shadowSlot = lightComponent._shadowSlot;
      if (shadowSlot < 0) {
        continue;
      }
      if (lightComponent.type === LightType.Point) {
        const farPlane = this.sp(lightComponent, entities);
        const shadowMapExpression = new Expression();
        const pointShadowMapRenderPasses = this.Yo.getRenderPasses(
          shadowCasters,
          lightComponent.entity,
          shadowSlot,
          farPlane
        );
        const frontCasterPasses = (_b = raymarchingShadowPassProvider == null ? void 0 : raymarchingShadowPassProvider.createPasses({
          lightComponent,
          lightEntity: lightComponent.entity,
          framebuffer: this.Yo.getShadowMomentFramebuffer(),
          kind: "paraboloidFront",
          shadowSlot,
          farPlane
        })) != null ? _b : [];
        const backCasterPasses = (_c = raymarchingShadowPassProvider == null ? void 0 : raymarchingShadowPassProvider.createPasses({
          lightComponent,
          lightEntity: lightComponent.entity,
          framebuffer: this.Yo.getShadowMomentFramebuffer(),
          kind: "paraboloidBack",
          shadowSlot,
          farPlane
        })) != null ? _c : [];
        shadowMapExpression.addRenderPasses([
          pointShadowMapRenderPasses[0],
          ...frontCasterPasses,
          pointShadowMapRenderPasses[1],
          ...backCasterPasses
        ]);
        expressions.push(shadowMapExpression);
        const {
          blurExpression: blurExpressionPointLight,
          blurredRenderTarget: blurredRenderTargetPointLight,
          renderPassesBlurred: _renderPassesBlurredPointLight
        } = this.dp.createGaussianBlurExpression({
          textureToBlur: this.Yo.getShadowMomentFramebuffer().getColorAttachedRenderTargetTexture(0),
          parameters: {
            blurPassLevel: 3,
            gaussianKernelSize: 5,
            gaussianVariance: 5,
            synthesizeCoefficient: [1 / 4, 1 / 4, 1 / 4, 1 / 4, 1 / 4, 1 / 4],
            isReduceBuffer: true,
            textureFormat: TextureFormat.RGBA16F,
            outputFrameBuffer: this.lp,
            outputFrameBufferLayerIndex: pointDepthTextureCount
          }
        });
        this.wp(blurredRenderTargetPointLight, entities, additionalMaterials);
        expressions.push(blurExpressionPointLight);
        depthTextureIndexList[shadowSlot] = pointDepthTextureCount;
        pointLightFarPlaneList[shadowSlot] = farPlane;
        pointDepthTextureCount++;
      } else if (lightComponent.type === LightType.Spot || lightComponent.type === LightType.Directional) {
        const shadowMapExpression = new Expression();
        const shadowMapRenderPasses = this._o.getRenderPasses(
          shadowCasters,
          lightComponent.entity
        );
        const casterPasses = (_d = raymarchingShadowPassProvider == null ? void 0 : raymarchingShadowPassProvider.createPasses({
          lightComponent,
          lightEntity: lightComponent.entity,
          framebuffer: this._o.getShadowMomentFramebuffer(),
          kind: "regular",
          shadowSlot
        })) != null ? _d : [];
        shadowMapExpression.addRenderPasses([...shadowMapRenderPasses, ...casterPasses]);
        expressions.push(shadowMapExpression);
        const {
          blurExpression: blurExpressionSpotLight,
          blurredRenderTarget: blurredRenderTargetSpotLight,
          renderPassesBlurred: _renderPassesBlurredSpotLight
        } = this.dp.createGaussianBlurExpression({
          textureToBlur: this._o.getShadowMomentFramebuffer().getColorAttachedRenderTargetTexture(0),
          parameters: {
            blurPassLevel: 3,
            gaussianKernelSize: 5,
            gaussianVariance: 5,
            synthesizeCoefficient: [1 / 4, 1 / 4, 1 / 4, 1 / 4, 1 / 4, 1 / 4],
            isReduceBuffer: true,
            textureFormat: TextureFormat.RG16F,
            outputFrameBuffer: this.kp,
            outputFrameBufferLayerIndex: depthTextureCount
          }
        });
        this.xp(blurredRenderTargetSpotLight, entities, additionalMaterials);
        expressions.push(blurExpressionSpotLight);
        depthTextureIndexList[shadowSlot] = depthTextureCount;
        depthTextureCount++;
      }
    }
    this.jp = depthTextureIndexList;
    this.yp(entities, depthTextureIndexList, additionalMaterials);
    this.Zo = pointLightFarPlaneList;
    this.tp(entities, pointLightFarPlaneList, additionalMaterials);
    return expressions;
  }
  /**
   * Assigns the shadow slots (the indices of the per-material shadow arrays) to the lights.
   *
   * A shadow casting light keeps the slot equal to its component SID when the SID is below
   * `Config.maxLightNumber` (the convention of manual shadow map setups), and the other shadow casting lights
   * use the free slots. Lights that do not cast shadows get no slot.
   *
   * @param lightComponents - The live light components
   * @param hasShadowCasters - Whether any entity is rendered to the shadow maps
   */
  vp(lightComponents, hasShadowCasters) {
    const maxLightNumber = this.c.config.maxLightNumber;
    const isSlotUsed = new Array(maxLightNumber).fill(false);
    const castsShadow = (lightComponent) => (
      // Without any shadow caster the shadow map would stay empty, so the shadow map and blur
      // passes are not created at all and the light is treated as not casting shadows.
      hasShadowCasters && lightComponent.enable && lightComponent.castShadow && (lightComponent.type === LightType.Point || lightComponent.type === LightType.Spot || lightComponent.type === LightType.Directional)
    );
    for (const lightComponent of lightComponents) {
      const sid = lightComponent.componentSID;
      if (castsShadow(lightComponent) && sid < maxLightNumber) {
        lightComponent._shadowSlot = sid;
        isSlotUsed[sid] = true;
      } else {
        lightComponent._shadowSlot = -1;
      }
    }
    for (const lightComponent of lightComponents) {
      if (!castsShadow(lightComponent) || lightComponent.componentSID < maxLightNumber) {
        continue;
      }
      const freeSlot = isSlotUsed.indexOf(false);
      if (freeSlot < 0) {
        if (!this.mp) {
          Logger.default.warn(
            `ShadowSystem: More than Config.maxLightNumber (${maxLightNumber}) lights cast shadows. The other lights do not cast shadows.`
          );
          this.mp = true;
        }
        continue;
      }
      lightComponent._shadowSlot = freeSlot;
      isSlotUsed[freeSlot] = true;
    }
  }
  /**
   * Sets the blurred shadow map texture for directional and spot lights on all entity materials.
   * Creates a linear sampler and assigns the shadow map texture to the 'depthTexture' parameter.
   * @param blurredRenderTarget - The blurred shadow map render target texture
   * @param entities - Array of scene graph entities to apply the shadow map to
   * @private
   */
  xp(blurredRenderTarget, entities, additionalMaterials = []) {
    const sampler = new Sampler(this.c, {
      minFilter: TextureParameter.Linear,
      magFilter: TextureParameter.Linear,
      wrapS: TextureParameter.ClampToEdge,
      wrapT: TextureParameter.ClampToEdge
    });
    sampler.create();
    for (const entity of entities) {
      const meshComponent = entity.tryToGetMesh();
      if (meshComponent != null && meshComponent.mesh != null) {
        for (let i = 0; i < meshComponent.mesh.getPrimitiveNumber(); i++) {
          const primitive = meshComponent.mesh.getPrimitiveAt(i);
          primitive.material.setTextureParameter("depthTexture", blurredRenderTarget, sampler);
        }
      }
    }
    for (const material of additionalMaterials) {
      material.setTextureParameter("depthTexture", blurredRenderTarget, sampler);
    }
    this.bp = { texture: blurredRenderTarget, sampler };
  }
  /**
   * Sets the blurred paraboloid shadow map texture for point lights on all entity materials.
   * Creates a linear sampler and assigns the shadow map texture to the 'paraboloidDepthTexture' parameter.
   * Also sets the UV scale parameter for point light shadow mapping.
   * @param blurredRenderTarget - The blurred paraboloid shadow map render target texture
   * @param entities - Array of scene graph entities to apply the shadow map to
   * @private
   */
  wp(blurredRenderTarget, entities, additionalMaterials = []) {
    const sampler = new Sampler(this.c, {
      minFilter: TextureParameter.Linear,
      magFilter: TextureParameter.Linear,
      wrapS: TextureParameter.ClampToEdge,
      wrapT: TextureParameter.ClampToEdge
    });
    sampler.create();
    for (const entity of entities) {
      const meshComponent = entity.tryToGetMesh();
      if (meshComponent != null && meshComponent.mesh != null) {
        for (let i = 0; i < meshComponent.mesh.getPrimitiveNumber(); i++) {
          const primitive = meshComponent.mesh.getPrimitiveAt(i);
          primitive.material.setTextureParameter("paraboloidDepthTexture", blurredRenderTarget, sampler);
          primitive.material.setParameter("pointLightShadowMapUvScale", 0.93);
        }
      }
    }
    for (const material of additionalMaterials) {
      material.setTextureParameter("paraboloidDepthTexture", blurredRenderTarget, sampler);
      material.setParameter("pointLightShadowMapUvScale", 0.93);
    }
    this.cp = { texture: blurredRenderTarget, sampler };
  }
  /**
   * Sets the depth texture index list parameter on all entity materials.
   * This parameter maps each light to its corresponding shadow map texture index.
   * @param entities - Array of scene graph entities to apply the index list to
   * @param depthTextureIndexList - Array of indices mapping lights to shadow map textures (-1 for no shadow)
   * @private
   */
  yp(entities, depthTextureIndexList, additionalMaterials = []) {
    const indexList = new VectorN(new Int32Array(depthTextureIndexList));
    for (const entity of entities) {
      const meshComponent = entity.tryToGetMesh();
      if (meshComponent != null && meshComponent.mesh != null) {
        for (let i = 0; i < meshComponent.mesh.getPrimitiveNumber(); i++) {
          const primitive = meshComponent.mesh.getPrimitiveAt(i);
          primitive.material.setParameter("depthTextureIndexList", indexList);
        }
      }
    }
    for (const material of additionalMaterials) {
      material.setParameter("depthTextureIndexList", indexList);
    }
  }
  /**
   * Returns the far plane used to normalize the paraboloid shadow map of a point light.
   *
   * The priority is the explicit `pointLightShadowFarPlane`, the effective range of the
   * light, its automatic range, and finally the farthest shadow receiver in the scene.
   * A finite far plane keeps the cleared background depth close to the casters; with the
   * legacy unlimited far plane of 1000 the Gaussian blur mixes the far background into the
   * moments and the shadows of scenes much smaller than 1000 units disappear.
   *
   * @param lightComponent - The point light component
   * @param entities - The entities in the scene (used for the automatic far plane)
   */
  sp(lightComponent, entities) {
    const explicitFarPlane = lightComponent.pointLightShadowFarPlane;
    if (explicitFarPlane > 0) {
      return explicitFarPlane;
    }
    if (lightComponent.range > 0) {
      return lightComponent.range;
    }
    const sceneFarPlane = this.zp(lightComponent, entities);
    const effectiveRange = lightComponent._lightPropertyForGpu._v[1];
    if (effectiveRange > 0) {
      return Math.min(sceneFarPlane, effectiveRange);
    }
    return sceneFarPlane;
  }
  /**
   * Returns a far plane that covers every shadow receiver of an unlimited point light.
   *
   * The farthest corner of the merged AABBs is used so that receivers at the far side of
   * an object are still inside the shadow map. Background assets and light gizmos are
   * ignored. When the scene has no receiver, the legacy value is kept.
   *
   * @param lightComponent - The point light component
   * @param entities - The entities in the scene
   * @private
   */
  zp(lightComponent, entities) {
    const lightPositionArray = lightComponent._lightPositionForGpu._v;
    const lightPosition = {
      x: lightPositionArray[0],
      y: lightPositionArray[1],
      z: lightPositionArray[2]
    };
    let farthestDistanceSquared = 0;
    const receivers = entities.filter((entity) => isShadowCaster(entity) && !isLightEntity(entity));
    for (const entity of receivers) {
      const sceneGraph = entity.getSceneGraph();
      if (!sceneGraph.isVisible) {
        continue;
      }
      const aabb = sceneGraph.worldMergedAABB;
      if (aabb != null && !aabb.isVanilla()) {
        const min = aabb.minPoint;
        const max = aabb.maxPoint;
        const dx = Math.max(Math.abs(lightPosition.x - min.x), Math.abs(lightPosition.x - max.x));
        const dy = Math.max(Math.abs(lightPosition.y - min.y), Math.abs(lightPosition.y - max.y));
        const dz = Math.max(Math.abs(lightPosition.z - min.z), Math.abs(lightPosition.z - max.z));
        farthestDistanceSquared = Math.max(farthestDistanceSquared, dx * dx + dy * dy + dz * dz);
      } else {
        const position = sceneGraph.worldPosition;
        const dx = position.x - lightPosition.x;
        const dy = position.y - lightPosition.y;
        const dz = position.z - lightPosition.z;
        farthestDistanceSquared = Math.max(farthestDistanceSquared, dx * dx + dy * dy + dz * dz);
      }
    }
    const raymarchingComponents = this.c.componentRepository.getComponentsWithType(
      RaymarchingComponent
    );
    for (const raymarchingComponent of raymarchingComponents) {
      const raymarchingSceneGraph = raymarchingComponent.entity.tryToGetSceneGraph();
      if (raymarchingSceneGraph == null || !raymarchingSceneGraph.isVisible) {
        continue;
      }
      const aabb = raymarchingComponent.calcWorldAABB();
      if (aabb == null || aabb.isVanilla()) {
        continue;
      }
      const min = aabb.minPoint;
      const max = aabb.maxPoint;
      const dx = Math.max(Math.abs(lightPosition.x - min.x), Math.abs(lightPosition.x - max.x));
      const dy = Math.max(Math.abs(lightPosition.y - min.y), Math.abs(lightPosition.y - max.y));
      const dz = Math.max(Math.abs(lightPosition.z - min.z), Math.abs(lightPosition.z - max.z));
      farthestDistanceSquared = Math.max(farthestDistanceSquared, dx * dx + dy * dy + dz * dz);
    }
    if (farthestDistanceSquared <= 0) {
      return 1e3;
    }
    return Math.sqrt(farthestDistanceSquared) * 1.05 + 0.1;
  }
  /**
   * Updates the per-slot far planes of the point light shadow maps when they change.
   * Calling this every frame keeps the automatic far plane in sync with moving lights,
   * casters and receivers without rebuilding the shadow expressions.
   *
   * @param entities - The entities in the scene
   * @param additionalMaterials - Materials that are not reached through the entities
   *   (for example the raymarching material)
   */
  updatePointLightFarPlanes(entities, additionalMaterials = []) {
    var _a, _b;
    if (this.c.config.maxLightNumber <= 0) {
      return;
    }
    const lightComponents = this.c.componentRepository.getComponentsWithType(LightComponent);
    const pointLights = lightComponents.filter(
      (lightComponent) => lightComponent.type === LightType.Point && lightComponent.enable && lightComponent.castShadow && lightComponent._shadowSlot >= 0
    );
    if (pointLights.length === 0) {
      return;
    }
    const maxLightNumber = this.c.config.maxLightNumber;
    const newList = new Array(maxLightNumber).fill(1e3);
    for (const lightComponent of pointLights) {
      newList[lightComponent._shadowSlot] = this.sp(lightComponent, entities);
    }
    let changed = this.Zo.length !== maxLightNumber;
    if (!changed) {
      for (let i = 0; i < maxLightNumber; i++) {
        if (Math.abs(newList[i] - this.Zo[i]) > 1e-4) {
          changed = true;
          break;
        }
      }
    }
    if (!changed) {
      return;
    }
    for (const lightComponent of pointLights) {
      const shadowSlot = lightComponent._shadowSlot;
      this.Yo.setFarPlane(shadowSlot, newList[shadowSlot]);
      (_b = (_a = this.qp) == null ? void 0 : _a.updatePointLightFarPlane) == null ? void 0 : _b.call(_a, shadowSlot, newList[shadowSlot]);
    }
    this.Zo = newList;
    this.tp(entities, newList, additionalMaterials);
  }
  /**
   * Sets the per-shadow-slot far planes of the paraboloid shadow maps on all entity materials.
   * @param entities - Array of scene graph entities to apply the far planes to
   * @param pointLightFarPlaneList - Far plane of each shadow slot (1000 for slots without a point light)
   * @private
   */
  tp(entities, pointLightFarPlaneList, additionalMaterials = []) {
    const farPlaneList = new VectorN(new Float32Array(pointLightFarPlaneList));
    for (const entity of entities) {
      const meshComponent = entity.tryToGetMesh();
      if (meshComponent != null && meshComponent.mesh != null) {
        for (let i = 0; i < meshComponent.mesh.getPrimitiveNumber(); i++) {
          const primitive = meshComponent.mesh.getPrimitiveAt(i);
          primitive.material.setParameter("pointLightFarPlane", farPlaneList);
        }
      }
    }
    for (const material of additionalMaterials) {
      material.setParameter("pointLightFarPlane", farPlaneList);
    }
  }
  /**
   * Fits the zNear of the spot light shadow cameras to the scene.
   *
   * A perspective shadow map spends most of its depth range near the far plane, which makes
   * variance shadow maps shallow. Setting zNear below the nearest caster makes the depth
   * distribution more linear. The value is limited to 5% of the light range and to 1.0 so
   * that it stays conservative.
   *
   * @param entities - The entities in the scene
   * @private
   */
  rp(entities) {
    updateSpotLightShadowZNear(this.c, entities);
  }
  /**
   * Sets the depth bias projection-view matrices for shadow mapping on all PBR materials.
   * Calculates and applies bias matrices for directional and spot lights to reduce shadow acne.
   * @param entities - Array of scene graph entities to apply the bias matrices to
   */
  setDepthBiasPV(entities, additionalMaterials = []) {
    if (this.c.config.maxLightNumber <= 0) {
      return;
    }
    this.ap.update(entities);
    this.rp(entities);
    this.updatePointLightFarPlanes(entities, additionalMaterials);
    const arrayLength = this.c.config.maxLightNumber * 16;
    let float32Array = this.np;
    let depthBiasPV = this.op;
    let scratch = this.pp;
    if (float32Array == null || depthBiasPV == null || scratch == null || float32Array.length !== arrayLength) {
      float32Array = new Float32Array(arrayLength);
      depthBiasPV = new VectorN(float32Array);
      scratch = new Float32Array(arrayLength);
      this.np = float32Array;
      this.op = depthBiasPV;
      this.pp = scratch;
      this.hp++;
    } else {
      scratch.fill(0);
    }
    const lightComponents = this.c.componentRepository._getComponents(LightComponent);
    if (lightComponents != null) {
      const maxLightNumber = this.c.config.maxLightNumber;
      for (let i = 0; i < lightComponents.length; i++) {
        const lightComponent = lightComponents[i];
        if (lightComponent == null) {
          continue;
        }
        const shadowSlot = lightComponent._shadowSlot;
        if (shadowSlot < 0 || shadowSlot >= maxLightNumber) {
          continue;
        }
        if (lightComponent.type === LightType.Directional || lightComponent.type === LightType.Spot) {
          const lightEntity = lightComponent.entity;
          const cameraComponent = lightEntity.tryToGetCamera();
          if (cameraComponent != null) {
            const biasViewProjectionMatrix = cameraComponent.biasViewProjectionMatrix;
            scratch.set(biasViewProjectionMatrix._v, shadowSlot * 16);
          }
        }
      }
    }
    for (let i = 0; i < arrayLength; i++) {
      if (scratch[i] !== float32Array[i]) {
        float32Array.set(scratch);
        this.hp++;
        break;
      }
    }
    const version = this.hp;
    const versionOfMaterials = this.up;
    for (let i = 0; i < entities.length; i++) {
      const meshComponent = entities[i].tryToGetMesh();
      const mesh = meshComponent == null ? void 0 : meshComponent.mesh;
      if (mesh != null) {
        const primitiveNumber = mesh.getPrimitiveNumber();
        for (let j = 0; j < primitiveNumber; j++) {
          const material = mesh.getPrimitiveAt(j).material;
          const materialUid = material.materialUID;
          if (versionOfMaterials[materialUid] === version) {
            continue;
          }
          material.setParameter("depthBiasPV", depthBiasPV);
          if (material._allFieldsInfo.has("depthBiasPV")) {
            versionOfMaterials[materialUid] = version;
          }
        }
      }
    }
    for (const material of additionalMaterials) {
      const materialUid = material.materialUID;
      if (versionOfMaterials[materialUid] === version) {
        continue;
      }
      material.setParameter("depthBiasPV", depthBiasPV);
      if (material._allFieldsInfo.has("depthBiasPV")) {
        versionOfMaterials[materialUid] = version;
      }
    }
  }
  /**
   * Applies the last computed shadow state (shadow maps, index list and bias matrices)
   * to materials that are assigned after getExpressions() ran, for example the
   * raymarching material of the buffer-less full-screen pass.
   */
  applyShadowParametersToMaterials(materials) {
    if (this.c.config.maxLightNumber <= 0) {
      return;
    }
    const indexList = new VectorN(
      new Int32Array(
        this.jp.length > 0 ? this.jp : new Array(this.c.config.maxLightNumber).fill(-1)
      )
    );
    const farPlaneList = new VectorN(
      new Float32Array(
        this.Zo.length > 0 ? this.Zo : new Array(this.c.config.maxLightNumber).fill(1e3)
      )
    );
    for (const material of materials) {
      material.setParameter("depthTextureIndexList", indexList);
      material.setParameter("pointLightFarPlane", farPlaneList);
      if (this.bp != null) {
        material.setTextureParameter(
          "depthTexture",
          this.bp.texture,
          this.bp.sampler
        );
      }
      if (this.cp != null) {
        material.setTextureParameter(
          "paraboloidDepthTexture",
          this.cp.texture,
          this.cp.sampler
        );
        material.setParameter("pointLightShadowMapUvScale", 0.93);
      }
    }
  }
  /**
   * Resets the directional/spot shadow volume fitting cache, so the next frame recomputes
   * the volume (including the SDF bounds).
   */
  invalidateShadowVolumeFitting() {
    this.ap.invalidate();
  }
  /**
   * Checks if the light configuration has changed since the last update.
   * Compares the current light types, enable states, and shadow casting states with cached values.
   * Also returns true if a manual refresh was requested via setNeedsRefresh().
   * @returns True if any light has changed its type, enable state, or shadow casting state; false otherwise
   */
  isLightChanged() {
    if (this.ip) {
      this.ip = false;
      return true;
    }
    const lightComponents = this.c.componentRepository.getComponentsWithType(LightComponent);
    if (this.$o.length !== lightComponents.length) {
      return true;
    }
    for (let i = 0; i < lightComponents.length; i++) {
      const lightComponent = lightComponents[i];
      if (this.$o[i] !== lightComponent.type || this.ep[i] !== lightComponent.enable || this.fp[i] !== lightComponent.castShadow || this.gp[i] !== lightComponent.componentSID) {
        return true;
      }
    }
    return false;
  }
  /**
   * Requests a refresh of shadow expressions on the next frame.
   * This is useful when materials with shadow support have been changed or added.
   */
  setNeedsRefresh() {
    this.ip = true;
  }
};
export {
  ShadowSystem
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vaGVscGVycy9TaGFkb3cvU2hhZG93U3lzdGVtLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgdHlwZSB7IElDYW1lcmFFbnRpdHlNZXRob2RzIH0gZnJvbSAnLi4vLi4vY29tcG9uZW50cy9DYW1lcmEvSUNhbWVyYUVudGl0eSc7XG5pbXBvcnQgdHlwZSB7IElMaWdodEVudGl0eU1ldGhvZHMgfSBmcm9tICcuLi8uLi9jb21wb25lbnRzL0xpZ2h0L0lMaWdodEVudGl0eSc7XG5pbXBvcnQgeyBMaWdodENvbXBvbmVudCB9IGZyb20gJy4uLy4uL2NvbXBvbmVudHMvTGlnaHQvTGlnaHRDb21wb25lbnQnO1xuaW1wb3J0IHsgUmF5bWFyY2hpbmdDb21wb25lbnQgfSBmcm9tICcuLi8uLi9jb21wb25lbnRzL1JheW1hcmNoaW5nL1JheW1hcmNoaW5nQ29tcG9uZW50JztcbmltcG9ydCB7IENvbXBvbmVudFR5cGUgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9Db21wb25lbnRUeXBlJztcbmltcG9ydCB7IExpZ2h0VHlwZSwgdHlwZSBMaWdodFR5cGVFbnVtIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvTGlnaHRUeXBlJztcbmltcG9ydCB7IFBpeGVsRm9ybWF0IH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvUGl4ZWxGb3JtYXQnO1xuaW1wb3J0IHsgVGV4dHVyZUZvcm1hdCB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1RleHR1cmVGb3JtYXQnO1xuaW1wb3J0IHsgVGV4dHVyZVBhcmFtZXRlciB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1RleHR1cmVQYXJhbWV0ZXInO1xuaW1wb3J0IHR5cGUgeyBNYXRlcmlhbCB9IGZyb20gJy4uLy4uL21hdGVyaWFscy9jb3JlL01hdGVyaWFsJztcbmltcG9ydCB7IFZlY3Rvck4gfSBmcm9tICcuLi8uLi9tYXRoL1ZlY3Rvck4nO1xuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vLi4vbWlzYy9Mb2dnZXInO1xuaW1wb3J0IHsgRXhwcmVzc2lvbiB9IGZyb20gJy4uLy4uL3JlbmRlcmVyL0V4cHJlc3Npb24nO1xuaW1wb3J0IHR5cGUgeyBGcmFtZUJ1ZmZlciB9IGZyb20gJy4uLy4uL3JlbmRlcmVyL0ZyYW1lQnVmZmVyJztcbmltcG9ydCB0eXBlIHsgUmVuZGVyUGFzcyB9IGZyb20gJy4uLy4uL3JlbmRlcmVyL1JlbmRlclBhc3MnO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB0eXBlIHsgUmVuZGVyVGFyZ2V0VGV4dHVyZSB9IGZyb20gJy4uLy4uL3RleHR1cmVzL1JlbmRlclRhcmdldFRleHR1cmUnO1xuaW1wb3J0IHsgU2FtcGxlciB9IGZyb20gJy4uLy4uL3RleHR1cmVzL1NhbXBsZXInO1xuaW1wb3J0IHsgYXR0YWNoTGlnaHRTaGFkb3dDYW1lcmEsIHR5cGUgSUxpZ2h0RW50aXR5LCB0eXBlIElTY2VuZUdyYXBoRW50aXR5IH0gZnJvbSAnLi4vRW50aXR5SGVscGVyJztcbmltcG9ydCB7IEdhdXNzaWFuQmx1ciB9IGZyb20gJy4uL0dhdXNzaWFuQmx1ckhlbHBlcic7XG5pbXBvcnQgeyBSZW5kZXJhYmxlSGVscGVyIH0gZnJvbSAnLi4vUmVuZGVyYWJsZUhlbHBlcic7XG5pbXBvcnQgeyBQb2ludFNoYWRvd01hcCB9IGZyb20gJy4vUG9pbnRTaGFkb3dNYXAnO1xuaW1wb3J0IHsgaXNMaWdodEVudGl0eSwgaXNTaGFkb3dDYXN0ZXIgfSBmcm9tICcuL1NoYWRvd0Nhc3RlckZpbHRlcic7XG5pbXBvcnQgeyBTaGFkb3dEaXJlY3Rpb25hbEF1dG9GaXQgfSBmcm9tICcuL1NoYWRvd0RpcmVjdGlvbmFsQXV0b0ZpdCc7XG5pbXBvcnQgeyBTaGFkb3dNYXAgfSBmcm9tICcuL1NoYWRvd01hcCc7XG5pbXBvcnQgeyB1cGRhdGVTcG90TGlnaHRTaGFkb3daTmVhciB9IGZyb20gJy4vU2hhZG93U3BvdExpZ2h0Wk5lYXInO1xuXG4vKipcbiAqIFByb3ZpZGVyIG9mIHRoZSByYXltYXJjaGluZyAoU0RGKSBzaGFkb3cgY2FzdGVyIHBhc3Nlcy5cbiAqXG4gKiBUaGUgcGlwZWxpbmUgb3ducyB0aGUgc2hhZG93IGNhc3RlciBtYXRlcmlhbHMgKHRoZXkgYXJlIGJ1aWx0IGZyb20gdGhlIG1lcmdlZCBTREZcbiAqIGdyYXBoKSBhbmQgc3VwcGxpZXMgYSBidWZmZXItbGVzcyBmdWxsLXNjcmVlbiBwYXNzIGZvciBlYWNoIHNoYWRvdyBtYXAgdmFyaWFudC4gVGhlXG4gKiBTaGFkb3dTeXN0ZW0gaW5zZXJ0cyB0aGVzZSBwYXNzZXMgYWZ0ZXIgdGhlIG1lc2ggY2FzdGVyIHBhc3NlcyBvZiB0aGUgc2FtZSBsaWdodCwgc29cbiAqIHRoZSBtb21lbnQgbWFwIGVuZHMgdXAgd2l0aCB0aGUgbmVhcmVzdCBzdXJmYWNlIG9mIHRoZSB0d28uXG4gKi9cbi8qKlxuICogUGFyYW1ldGVycyBvZiBvbmUgU0RGIHNoYWRvdyBjYXN0ZXIgcGFzcyByZXF1ZXN0LlxuICovXG5leHBvcnQgdHlwZSBSYXltYXJjaGluZ1NoYWRvd1Bhc3NQYXJhbXMgPSB7XG4gIGxpZ2h0Q29tcG9uZW50OiBMaWdodENvbXBvbmVudDtcbiAgbGlnaHRFbnRpdHk6IElTY2VuZUdyYXBoRW50aXR5ICYgSUxpZ2h0RW50aXR5TWV0aG9kcztcbiAgZnJhbWVidWZmZXI6IEZyYW1lQnVmZmVyO1xuICBraW5kOiAncmVndWxhcicgfCAncGFyYWJvbG9pZEZyb250JyB8ICdwYXJhYm9sb2lkQmFjayc7XG4gIC8qKiBUaGUgc2hhZG93IHNsb3Qgb2YgdGhlIGxpZ2h0IChpbmRleCBpbnRvIHRoZSBwZXItbWF0ZXJpYWwgcGFyYW1ldGVyIGFycmF5cykuICovXG4gIHNoYWRvd1Nsb3Q6IG51bWJlcjtcbiAgZmFyUGxhbmU/OiBudW1iZXI7XG59O1xuXG5leHBvcnQgaW50ZXJmYWNlIFJheW1hcmNoaW5nU2hhZG93UGFzc1Byb3ZpZGVyIHtcbiAgLyoqIFdoZXRoZXIgYW55IHJheW1hcmNoaW5nIGNvbXBvbmVudCBjYXN0cyBzaGFkb3dzLiAqL1xuICBoYXNDYXN0ZXIoKTogYm9vbGVhbjtcbiAgLyoqIENyZWF0ZXMgdGhlIFNERiBjYXN0ZXIgcGFzcyhlcykgZm9yIG9uZSBzaGFkb3cgbWFwIHZhcmlhbnQuICovXG4gIGNyZWF0ZVBhc3NlcyhwYXJhbXM6IFJheW1hcmNoaW5nU2hhZG93UGFzc1BhcmFtcyk6IFJlbmRlclBhc3NbXTtcbiAgLyoqIFVwZGF0ZXMgdGhlIHBvaW50IGxpZ2h0IGZhciBwbGFuZSBvZiBhbiBleGlzdGluZyBwZXItc2xvdCBjYXN0ZXIgbWF0ZXJpYWwgcGFpci4gKi9cbiAgdXBkYXRlUG9pbnRMaWdodEZhclBsYW5lPyhzaGFkb3dTbG90OiBudW1iZXIsIGZhclBsYW5lOiBudW1iZXIpOiB2b2lkO1xufVxuXG4vKipcbiAqIEEgc3lzdGVtIGZvciBtYW5hZ2luZyBzaGFkb3cgbWFwcGluZyBvcGVyYXRpb25zIGluIHRoZSByZW5kZXJpbmcgcGlwZWxpbmUuXG4gKiBIYW5kbGVzIGJvdGggZGlyZWN0aW9uYWwvc3BvdCBsaWdodCBzaGFkb3dzIGFuZCBwb2ludCBsaWdodCBzaGFkb3dzIHdpdGggR2F1c3NpYW4gYmx1ciBwb3N0LXByb2Nlc3NpbmcuXG4gKi9cbmV4cG9ydCBjbGFzcyBTaGFkb3dTeXN0ZW0ge1xuICBwcml2YXRlIF9fZW5naW5lOiBFbmdpbmU7XG4gIHByaXZhdGUgX19zaGFkb3dNYXA6IFNoYWRvd01hcDtcbiAgcHJpdmF0ZSBfX3BvaW50U2hhZG93TWFwOiBQb2ludFNoYWRvd01hcDtcbiAgcHJpdmF0ZSBfX2dhdXNzaWFuQmx1cjogR2F1c3NpYW5CbHVyO1xuICBwcml2YXRlIF9fc2hhZG93TWFwQXJyYXlGcmFtZWJ1ZmZlcjogRnJhbWVCdWZmZXI7XG4gIHByaXZhdGUgX19wb2ludFNoYWRvd01hcEFycmF5RnJhbWVidWZmZXI6IEZyYW1lQnVmZmVyO1xuICBwcml2YXRlIF9fbGlnaHRUeXBlczogTGlnaHRUeXBlRW51bVtdID0gW107XG4gIHByaXZhdGUgX19saWdodEVuYWJsZXM6IGJvb2xlYW5bXSA9IFtdO1xuICBwcml2YXRlIF9fbGlnaHRDYXN0U2hhZG93czogYm9vbGVhbltdID0gW107XG4gIHByaXZhdGUgX19saWdodFNpZHM6IG51bWJlcltdID0gW107XG4gIHByaXZhdGUgX19pc1NoYWRvd1Nsb3RTaG9ydGFnZVdhcm5lZCA9IGZhbHNlO1xuICAvKiogUmV1c2VkIGJ5IHNldERlcHRoQmlhc1BWKCkgb24gZXZlcnkgZnJhbWUuICovXG4gIHByaXZhdGUgX19kZXB0aEJpYXNQVkFycmF5PzogRmxvYXQzMkFycmF5O1xuICBwcml2YXRlIF9fZGVwdGhCaWFzUFY/OiBWZWN0b3JOO1xuICAvKiogU2NyYXRjaCBidWZmZXIgdXNlZCB0byBkZXRlY3Qgd2hldGhlciB0aGUgYmlhcyBtYXRyaWNlcyBjaGFuZ2VkIHNpbmNlIHRoZSBsYXN0IGZyYW1lLiAqL1xuICBwcml2YXRlIF9fZGVwdGhCaWFzUFZTY3JhdGNoPzogRmxvYXQzMkFycmF5O1xuICAvKiogSW5jcmVtZW50ZWQgd2hlbmV2ZXIgdGhlIGNvbnRlbnQgb2YgdGhlIGRlcHRoIGJpYXMgbWF0cmljZXMgY2hhbmdlcy4gKi9cbiAgcHJpdmF0ZSBfX2RlcHRoQmlhc1BWVmVyc2lvbiA9IDA7XG4gIC8qKiBgX19kZXB0aEJpYXNQVlZlcnNpb25gIGxhc3Qgd3JpdHRlbiB0byBlYWNoIG1hdGVyaWFsLCBpbmRleGVkIGJ5IG1hdGVyaWFsIFVJRC4gKi9cbiAgcHJpdmF0ZSBfX2RlcHRoQmlhc1BWVmVyc2lvbk9mTWF0ZXJpYWxzOiBudW1iZXJbXSA9IFtdO1xuICBwcml2YXRlIF9fZGlyZWN0aW9uYWxBdXRvRml0OiBTaGFkb3dEaXJlY3Rpb25hbEF1dG9GaXQ7XG4gIHByaXZhdGUgX19uZWVkc1JlZnJlc2ggPSBmYWxzZTtcbiAgcHJpdmF0ZSBfX3JheW1hcmNoaW5nU2hhZG93UGFzc1Byb3ZpZGVyPzogUmF5bWFyY2hpbmdTaGFkb3dQYXNzUHJvdmlkZXI7XG4gIC8qKiBMYXN0IHNoYWRvdyBzdGF0ZSwgc28gYSBtYXRlcmlhbCBhc3NpZ25lZCBsYXRlciAoZS5nLiB0aGUgcmF5bWFyY2hpbmcgbWF0ZXJpYWwpIGNhbiByZWNlaXZlIGl0LiAqL1xuICBwcml2YXRlIF9fZGVwdGhUZXh0dXJlSW5kZXhMaXN0OiBudW1iZXJbXSA9IFtdO1xuICAvKiogRmFyIHBsYW5lIG9mIHRoZSBwYXJhYm9sb2lkIHNoYWRvdyBtYXAgb2YgZWFjaCBzaGFkb3cgc2xvdCAoaW5kZXhlZCBieSBzbG90KS4gKi9cbiAgcHJpdmF0ZSBfX3BvaW50TGlnaHRGYXJQbGFuZUxpc3Q6IG51bWJlcltdID0gW107XG4gIHByaXZhdGUgX19kaXJlY3Rpb25hbFNoYWRvd01hcD86IHsgdGV4dHVyZTogUmVuZGVyVGFyZ2V0VGV4dHVyZTsgc2FtcGxlcjogU2FtcGxlciB9O1xuICBwcml2YXRlIF9fcGFyYWJvbG9pZFNoYWRvd01hcD86IHsgdGV4dHVyZTogUmVuZGVyVGFyZ2V0VGV4dHVyZTsgc2FtcGxlcjogU2FtcGxlciB9O1xuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgbmV3IFNoYWRvd1N5c3RlbSBpbnN0YW5jZSB3aXRoIHRoZSBzcGVjaWZpZWQgc2hhZG93IG1hcCByZXNvbHV0aW9uLlxuICAgKiBJbml0aWFsaXplcyBzaGFkb3cgbWFwIGFuZCBwb2ludCBzaGFkb3cgbWFwIHN5c3RlbXMsIGFsb25nIHdpdGggZnJhbWVidWZmZXJzIGZvciB0ZXh0dXJlIGFycmF5cy5cbiAgICogQHBhcmFtIHNoYWRvd01hcFNpemUgLSBUaGUgcmVzb2x1dGlvbiAod2lkdGggYW5kIGhlaWdodCkgb2Ygc2hhZG93IG1hcHMgaW4gcGl4ZWxzXG4gICAqL1xuICBjb25zdHJ1Y3RvcihlbmdpbmU6IEVuZ2luZSwgc2hhZG93TWFwU2l6ZTogbnVtYmVyKSB7XG4gICAgdGhpcy5fX2VuZ2luZSA9IGVuZ2luZTtcbiAgICB0aGlzLl9fZGlyZWN0aW9uYWxBdXRvRml0ID0gbmV3IFNoYWRvd0RpcmVjdGlvbmFsQXV0b0ZpdChlbmdpbmUpO1xuICAgIHRoaXMuX19zaGFkb3dNYXAgPSBuZXcgU2hhZG93TWFwKGVuZ2luZSk7XG4gICAgdGhpcy5fX3BvaW50U2hhZG93TWFwID0gbmV3IFBvaW50U2hhZG93TWFwKGVuZ2luZSk7XG4gICAgdGhpcy5fX2dhdXNzaWFuQmx1ciA9IG5ldyBHYXVzc2lhbkJsdXIoZW5naW5lKTtcblxuICAgIGNvbnN0IFtzaGFkb3dNYXBBcnJheUZyYW1lYnVmZmVyLCBfc2hhZG93TWFwQXJyYXlSZW5kZXJUYXJnZXRUZXh0dXJlXSA9XG4gICAgICBSZW5kZXJhYmxlSGVscGVyLmNyZWF0ZUZyYW1lQnVmZmVyVGV4dHVyZUFycmF5KGVuZ2luZSwge1xuICAgICAgICB3aWR0aDogc2hhZG93TWFwU2l6ZSxcbiAgICAgICAgaGVpZ2h0OiBzaGFkb3dNYXBTaXplLFxuICAgICAgICBhcnJheUxlbmd0aDogZW5naW5lLmNvbmZpZy5tYXhMaWdodE51bWJlck9yT25lLFxuICAgICAgICBsZXZlbDogMCxcbiAgICAgICAgaW50ZXJuYWxGb3JtYXQ6IFRleHR1cmVGb3JtYXQuUkcxNkYsXG4gICAgICAgIGZvcm1hdDogUGl4ZWxGb3JtYXQuUkcsXG4gICAgICAgIHR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICB9KTtcbiAgICB0aGlzLl9fc2hhZG93TWFwQXJyYXlGcmFtZWJ1ZmZlciA9IHNoYWRvd01hcEFycmF5RnJhbWVidWZmZXI7XG5cbiAgICBjb25zdCBbcG9pbnRTaGFkb3dNYXBBcnJheUZyYW1lYnVmZmVyLCBfcG9pbnRTaGFkb3dNYXBBcnJheVJlbmRlclRhcmdldFRleHR1cmVdID1cbiAgICAgIFJlbmRlcmFibGVIZWxwZXIuY3JlYXRlRnJhbWVCdWZmZXJUZXh0dXJlQXJyYXkoZW5naW5lLCB7XG4gICAgICAgIHdpZHRoOiBzaGFkb3dNYXBTaXplLFxuICAgICAgICBoZWlnaHQ6IHNoYWRvd01hcFNpemUsXG4gICAgICAgIGFycmF5TGVuZ3RoOiBlbmdpbmUuY29uZmlnLm1heExpZ2h0TnVtYmVyT3JPbmUsXG4gICAgICAgIGxldmVsOiAwLFxuICAgICAgICBpbnRlcm5hbEZvcm1hdDogVGV4dHVyZUZvcm1hdC5SR0JBMTZGLFxuICAgICAgICBmb3JtYXQ6IFBpeGVsRm9ybWF0LlJHQkEsXG4gICAgICAgIHR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICB9KTtcbiAgICB0aGlzLl9fcG9pbnRTaGFkb3dNYXBBcnJheUZyYW1lYnVmZmVyID0gcG9pbnRTaGFkb3dNYXBBcnJheUZyYW1lYnVmZmVyO1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlcyByZW5kZXJpbmcgZXhwcmVzc2lvbnMgZm9yIHNoYWRvdyBtYXBwaW5nIGJhc2VkIG9uIHRoZSBwcm92aWRlZCBlbnRpdGllcyBhbmQgYWN0aXZlIGxpZ2h0cy5cbiAgICogQ3JlYXRlcyBzaGFkb3cgbWFwIHJlbmRlciBwYXNzZXMgZm9yIGVhY2ggc2hhZG93LWNhc3RpbmcgbGlnaHQgYW5kIGFwcGxpZXMgR2F1c3NpYW4gYmx1ciBwb3N0LXByb2Nlc3NpbmcuXG4gICAqIEBwYXJhbSBlbnRpdGllcyAtIEFycmF5IG9mIHNjZW5lIGdyYXBoIGVudGl0aWVzIHRvIGJlIHJlbmRlcmVkIGZvciBzaGFkb3cgbWFwcGluZ1xuICAgKiBAcmV0dXJucyBBcnJheSBvZiBFeHByZXNzaW9uIG9iamVjdHMgY29udGFpbmluZyB0aGUgc2hhZG93IG1hcHBpbmcgcmVuZGVyIHBhc3Nlc1xuICAgKi9cbiAgcHVibGljIGdldEV4cHJlc3Npb25zKFxuICAgIGVudGl0aWVzOiBJU2NlbmVHcmFwaEVudGl0eVtdLFxuICAgIGFkZGl0aW9uYWxNYXRlcmlhbHM6IHJlYWRvbmx5IE1hdGVyaWFsW10gPSBbXSxcbiAgICByYXltYXJjaGluZ1NoYWRvd1Bhc3NQcm92aWRlcj86IFJheW1hcmNoaW5nU2hhZG93UGFzc1Byb3ZpZGVyXG4gICkge1xuICAgIHRoaXMuX19yYXltYXJjaGluZ1NoYWRvd1Bhc3NQcm92aWRlciA9IHJheW1hcmNoaW5nU2hhZG93UGFzc1Byb3ZpZGVyO1xuICAgIC8vIFdpdGggbm8gc2hhZG93IHNsb3RzIHRoZXJlIGlzIG5vdGhpbmcgdG8gcmVuZGVyIGludG8gdGhlIHNoYWRvdyBtYXBzLCBhbmQgdGhlIG1hdGVyaWFscyBoYXZlIG5vXG4gICAgLy8gc2hhZG93IHBhcmFtZXRlcnMgKENvbmZpZy5tYXhMaWdodE51bWJlciA9IDAgY29tcGlsZXMgdGhlIHNoYWRvdyBjb2RlIG91dCkuXG4gICAgaWYgKHRoaXMuX19lbmdpbmUuY29uZmlnLm1heExpZ2h0TnVtYmVyIDw9IDApIHtcbiAgICAgIHJldHVybiBbXTtcbiAgICB9XG5cbiAgICAvLyBBdXRvLWZpdCBEaXJlY3Rpb25hbExpZ2h0IHNoYWRvdyBjYW1lcmEgdm9sdW1lIGJlZm9yZSBzZXR0aW5nIHVwIHNoYWRvdyBtYXAgcmVuZGVyIHBhc3Nlcy5cbiAgICAvLyBUaGlzIGVuc3VyZXMgdGhlIHNoYWRvdyBjYW1lcmEgY292ZXJzIHRoZSBlbnRpcmUgc2NlbmUgd2hlbiByZW5kZXJpbmcgdGhlIHNoYWRvdyBtYXAuXG4gICAgdGhpcy5fX2RpcmVjdGlvbmFsQXV0b0ZpdC51cGRhdGUoZW50aXRpZXMpO1xuICAgIHRoaXMuX191cGRhdGVTcG90TGlnaHRTaGFkb3daTmVhcihlbnRpdGllcyk7XG5cbiAgICAvLyBPbmx5IHRoZXNlIGVudGl0aWVzIGFyZSByZW5kZXJlZCBpbnRvIHRoZSBzaGFkb3cgbWFwcy4gRXZlcnkgZW50aXR5IHN0aWxsIHJlY2VpdmVzIHNoYWRvd3MsXG4gICAgLy8gc28gYGVudGl0aWVzYCBrZWVwcyBiZWluZyB1c2VkIGZvciB0aGUgbWF0ZXJpYWwgc2V0dXAgYmVsb3cuXG4gICAgY29uc3Qgc2hhZG93Q2FzdGVycyA9IGVudGl0aWVzLmZpbHRlcihpc1NoYWRvd0Nhc3Rlcik7XG5cbiAgICBjb25zdCBleHByZXNzaW9ucyA9IFtdO1xuICAgIC8vIFRoZSBzaGFkb3cgZGF0YSBvZiBhIGxpZ2h0IGlzIHN0b3JlZCBhdCBpdHMgc2hhZG93IHNsb3QsIHNvIHRoZSBsaXN0IGlzIGluZGV4ZWQgYnkgdGhlIHNsb3QuXG4gICAgY29uc3QgZGVwdGhUZXh0dXJlSW5kZXhMaXN0OiBudW1iZXJbXSA9IG5ldyBBcnJheSh0aGlzLl9fZW5naW5lLmNvbmZpZy5tYXhMaWdodE51bWJlcikuZmlsbCgtMSk7XG4gICAgY29uc3QgcG9pbnRMaWdodEZhclBsYW5lTGlzdDogbnVtYmVyW10gPSBuZXcgQXJyYXkodGhpcy5fX2VuZ2luZS5jb25maWcubWF4TGlnaHROdW1iZXIpLmZpbGwoMTAwMCk7XG5cbiAgICBsZXQgZGVwdGhUZXh0dXJlQ291bnQgPSAwO1xuICAgIGxldCBwb2ludERlcHRoVGV4dHVyZUNvdW50ID0gMDtcbiAgICBjb25zdCBsaWdodENvbXBvbmVudHMgPSB0aGlzLl9fZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50c1dpdGhUeXBlKExpZ2h0Q29tcG9uZW50KSBhcyBMaWdodENvbXBvbmVudFtdO1xuICAgIHRoaXMuX19saWdodFR5cGVzLmxlbmd0aCA9IGxpZ2h0Q29tcG9uZW50cy5sZW5ndGg7XG4gICAgdGhpcy5fX2xpZ2h0RW5hYmxlcy5sZW5ndGggPSBsaWdodENvbXBvbmVudHMubGVuZ3RoO1xuICAgIHRoaXMuX19saWdodENhc3RTaGFkb3dzLmxlbmd0aCA9IGxpZ2h0Q29tcG9uZW50cy5sZW5ndGg7XG4gICAgdGhpcy5fX2xpZ2h0U2lkcy5sZW5ndGggPSBsaWdodENvbXBvbmVudHMubGVuZ3RoO1xuICAgIHRoaXMuX19hc3NpZ25TaGFkb3dTbG90cyhcbiAgICAgIGxpZ2h0Q29tcG9uZW50cyxcbiAgICAgIHNoYWRvd0Nhc3RlcnMubGVuZ3RoID4gMCB8fCAocmF5bWFyY2hpbmdTaGFkb3dQYXNzUHJvdmlkZXI/Lmhhc0Nhc3RlcigpID8/IGZhbHNlKVxuICAgICk7XG4gICAgLy8gQSBzcG90IG9yIGRpcmVjdGlvbmFsIGxpZ2h0IHJlbmRlcnMgaXRzIHNoYWRvdyBtYXAgZnJvbSBhIGNhbWVyYSBzeW5jaHJvbml6ZWQgdG8gaXQuIEltcG9ydGVkIGxpZ2h0cyBvbmx5XG4gICAgLy8gZ2V0IG9uZSB3aGVuIHRoZXkgY2FzdCBzaGFkb3dzIChNb2RlbENvbnZlcnRlciksIHNvIGF0dGFjaCBpdCBoZXJlIGZvciB0aGUgbGlnaHRzIHRoYXQgc3RhcnRlZCBjYXN0aW5nXG4gICAgLy8gc2hhZG93cyBsYXRlciAoZS5nLiBlbmFibGVkIGluIHRoZSBlZGl0b3IpLlxuICAgIGZvciAoY29uc3QgbGlnaHRDb21wb25lbnQgb2YgbGlnaHRDb21wb25lbnRzKSB7XG4gICAgICBpZiAobGlnaHRDb21wb25lbnQuX3NoYWRvd1Nsb3QgPj0gMCkge1xuICAgICAgICBhdHRhY2hMaWdodFNoYWRvd0NhbWVyYSh0aGlzLl9fZW5naW5lLCBsaWdodENvbXBvbmVudC5lbnRpdHkgYXMgSUxpZ2h0RW50aXR5KTtcbiAgICAgIH1cbiAgICB9XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBsaWdodENvbXBvbmVudHMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IGxpZ2h0Q29tcG9uZW50ID0gbGlnaHRDb21wb25lbnRzW2ldO1xuICAgICAgdGhpcy5fX2xpZ2h0VHlwZXNbaV0gPSBsaWdodENvbXBvbmVudC50eXBlO1xuICAgICAgdGhpcy5fX2xpZ2h0RW5hYmxlc1tpXSA9IGxpZ2h0Q29tcG9uZW50LmVuYWJsZTtcbiAgICAgIHRoaXMuX19saWdodENhc3RTaGFkb3dzW2ldID0gbGlnaHRDb21wb25lbnQuY2FzdFNoYWRvdztcbiAgICAgIHRoaXMuX19saWdodFNpZHNbaV0gPSBsaWdodENvbXBvbmVudC5jb21wb25lbnRTSUQ7XG5cbiAgICAgIGNvbnN0IHNoYWRvd1Nsb3QgPSBsaWdodENvbXBvbmVudC5fc2hhZG93U2xvdDtcbiAgICAgIGlmIChzaGFkb3dTbG90IDwgMCkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cblxuICAgICAgaWYgKGxpZ2h0Q29tcG9uZW50LnR5cGUgPT09IExpZ2h0VHlwZS5Qb2ludCkge1xuICAgICAgICBjb25zdCBmYXJQbGFuZSA9IHRoaXMuX19nZXRQb2ludExpZ2h0RmFyUGxhbmUobGlnaHRDb21wb25lbnQsIGVudGl0aWVzKTtcbiAgICAgICAgY29uc3Qgc2hhZG93TWFwRXhwcmVzc2lvbiA9IG5ldyBFeHByZXNzaW9uKCk7XG4gICAgICAgIGNvbnN0IHBvaW50U2hhZG93TWFwUmVuZGVyUGFzc2VzID0gdGhpcy5fX3BvaW50U2hhZG93TWFwLmdldFJlbmRlclBhc3NlcyhcbiAgICAgICAgICBzaGFkb3dDYXN0ZXJzLFxuICAgICAgICAgIGxpZ2h0Q29tcG9uZW50LmVudGl0eSBhcyBJU2NlbmVHcmFwaEVudGl0eSAmIElMaWdodEVudGl0eU1ldGhvZHMsXG4gICAgICAgICAgc2hhZG93U2xvdCxcbiAgICAgICAgICBmYXJQbGFuZVxuICAgICAgICApO1xuICAgICAgICAvLyBUaGUgU0RGIGNhc3RlciBwYXNzZXMgbXVzdCBiZSBpbnNlcnRlZCBiZXR3ZWVuIHRoZSBmcm9udCBhbmQgYmFjayBtZXNoIHBhc3NlcyxcbiAgICAgICAgLy8gYmVjYXVzZSB0aGUgYmFjayBtZXNoIHBhc3MgY2xlYXJzIHRoZSBkZXB0aCBidWZmZXIgYWdhaW4uIFRoZSBTREYgcGFzcyB3cml0ZXNcbiAgICAgICAgLy8gZGVwdGgtdGVzdGluZyBtb21lbnRzIHNvIHRoZSBuZWFyZXN0IG9mIHRoZSBtZXNoIGFuZCBTREYgc3VyZmFjZXMgaXMga2VwdC5cbiAgICAgICAgY29uc3QgZnJvbnRDYXN0ZXJQYXNzZXMgPVxuICAgICAgICAgIHJheW1hcmNoaW5nU2hhZG93UGFzc1Byb3ZpZGVyPy5jcmVhdGVQYXNzZXMoe1xuICAgICAgICAgICAgbGlnaHRDb21wb25lbnQsXG4gICAgICAgICAgICBsaWdodEVudGl0eTogbGlnaHRDb21wb25lbnQuZW50aXR5IGFzIElTY2VuZUdyYXBoRW50aXR5ICYgSUxpZ2h0RW50aXR5TWV0aG9kcyxcbiAgICAgICAgICAgIGZyYW1lYnVmZmVyOiB0aGlzLl9fcG9pbnRTaGFkb3dNYXAuZ2V0U2hhZG93TW9tZW50RnJhbWVidWZmZXIoKSxcbiAgICAgICAgICAgIGtpbmQ6ICdwYXJhYm9sb2lkRnJvbnQnLFxuICAgICAgICAgICAgc2hhZG93U2xvdCxcbiAgICAgICAgICAgIGZhclBsYW5lLFxuICAgICAgICAgIH0pID8/IFtdO1xuICAgICAgICBjb25zdCBiYWNrQ2FzdGVyUGFzc2VzID1cbiAgICAgICAgICByYXltYXJjaGluZ1NoYWRvd1Bhc3NQcm92aWRlcj8uY3JlYXRlUGFzc2VzKHtcbiAgICAgICAgICAgIGxpZ2h0Q29tcG9uZW50LFxuICAgICAgICAgICAgbGlnaHRFbnRpdHk6IGxpZ2h0Q29tcG9uZW50LmVudGl0eSBhcyBJU2NlbmVHcmFwaEVudGl0eSAmIElMaWdodEVudGl0eU1ldGhvZHMsXG4gICAgICAgICAgICBmcmFtZWJ1ZmZlcjogdGhpcy5fX3BvaW50U2hhZG93TWFwLmdldFNoYWRvd01vbWVudEZyYW1lYnVmZmVyKCksXG4gICAgICAgICAgICBraW5kOiAncGFyYWJvbG9pZEJhY2snLFxuICAgICAgICAgICAgc2hhZG93U2xvdCxcbiAgICAgICAgICAgIGZhclBsYW5lLFxuICAgICAgICAgIH0pID8/IFtdO1xuICAgICAgICBzaGFkb3dNYXBFeHByZXNzaW9uLmFkZFJlbmRlclBhc3NlcyhbXG4gICAgICAgICAgcG9pbnRTaGFkb3dNYXBSZW5kZXJQYXNzZXNbMF0sXG4gICAgICAgICAgLi4uZnJvbnRDYXN0ZXJQYXNzZXMsXG4gICAgICAgICAgcG9pbnRTaGFkb3dNYXBSZW5kZXJQYXNzZXNbMV0sXG4gICAgICAgICAgLi4uYmFja0Nhc3RlclBhc3NlcyxcbiAgICAgICAgXSk7XG4gICAgICAgIGV4cHJlc3Npb25zLnB1c2goc2hhZG93TWFwRXhwcmVzc2lvbik7XG4gICAgICAgIGNvbnN0IHtcbiAgICAgICAgICBibHVyRXhwcmVzc2lvbjogYmx1ckV4cHJlc3Npb25Qb2ludExpZ2h0LFxuICAgICAgICAgIGJsdXJyZWRSZW5kZXJUYXJnZXQ6IGJsdXJyZWRSZW5kZXJUYXJnZXRQb2ludExpZ2h0LFxuICAgICAgICAgIHJlbmRlclBhc3Nlc0JsdXJyZWQ6IF9yZW5kZXJQYXNzZXNCbHVycmVkUG9pbnRMaWdodCxcbiAgICAgICAgfSA9IHRoaXMuX19nYXVzc2lhbkJsdXIuY3JlYXRlR2F1c3NpYW5CbHVyRXhwcmVzc2lvbih7XG4gICAgICAgICAgdGV4dHVyZVRvQmx1cjogdGhpcy5fX3BvaW50U2hhZG93TWFwLmdldFNoYWRvd01vbWVudEZyYW1lYnVmZmVyKCkuZ2V0Q29sb3JBdHRhY2hlZFJlbmRlclRhcmdldFRleHR1cmUoMCkhLFxuICAgICAgICAgIHBhcmFtZXRlcnM6IHtcbiAgICAgICAgICAgIGJsdXJQYXNzTGV2ZWw6IDMsXG4gICAgICAgICAgICBnYXVzc2lhbktlcm5lbFNpemU6IDUsXG4gICAgICAgICAgICBnYXVzc2lhblZhcmlhbmNlOiA1LFxuICAgICAgICAgICAgc3ludGhlc2l6ZUNvZWZmaWNpZW50OiBbMS4wIC8gNCwgMS4wIC8gNCwgMS4wIC8gNCwgMS4wIC8gNCwgMS4wIC8gNCwgMS4wIC8gNF0sXG4gICAgICAgICAgICBpc1JlZHVjZUJ1ZmZlcjogdHJ1ZSxcbiAgICAgICAgICAgIHRleHR1cmVGb3JtYXQ6IFRleHR1cmVGb3JtYXQuUkdCQTE2RixcbiAgICAgICAgICAgIG91dHB1dEZyYW1lQnVmZmVyOiB0aGlzLl9fcG9pbnRTaGFkb3dNYXBBcnJheUZyYW1lYnVmZmVyLFxuICAgICAgICAgICAgb3V0cHV0RnJhbWVCdWZmZXJMYXllckluZGV4OiBwb2ludERlcHRoVGV4dHVyZUNvdW50LFxuICAgICAgICAgIH0sXG4gICAgICAgIH0pO1xuICAgICAgICB0aGlzLl9fc2V0UGFyYWJvbG9pZEJsdXJyZWRTaGFkb3dNYXAoYmx1cnJlZFJlbmRlclRhcmdldFBvaW50TGlnaHQsIGVudGl0aWVzLCBhZGRpdGlvbmFsTWF0ZXJpYWxzKTtcbiAgICAgICAgZXhwcmVzc2lvbnMucHVzaChibHVyRXhwcmVzc2lvblBvaW50TGlnaHQpO1xuICAgICAgICBkZXB0aFRleHR1cmVJbmRleExpc3Rbc2hhZG93U2xvdF0gPSBwb2ludERlcHRoVGV4dHVyZUNvdW50O1xuICAgICAgICBwb2ludExpZ2h0RmFyUGxhbmVMaXN0W3NoYWRvd1Nsb3RdID0gZmFyUGxhbmU7XG4gICAgICAgIHBvaW50RGVwdGhUZXh0dXJlQ291bnQrKztcbiAgICAgIH0gZWxzZSBpZiAobGlnaHRDb21wb25lbnQudHlwZSA9PT0gTGlnaHRUeXBlLlNwb3QgfHwgbGlnaHRDb21wb25lbnQudHlwZSA9PT0gTGlnaHRUeXBlLkRpcmVjdGlvbmFsKSB7XG4gICAgICAgIGNvbnN0IHNoYWRvd01hcEV4cHJlc3Npb24gPSBuZXcgRXhwcmVzc2lvbigpO1xuICAgICAgICBjb25zdCBzaGFkb3dNYXBSZW5kZXJQYXNzZXMgPSB0aGlzLl9fc2hhZG93TWFwLmdldFJlbmRlclBhc3NlcyhcbiAgICAgICAgICBzaGFkb3dDYXN0ZXJzLFxuICAgICAgICAgIGxpZ2h0Q29tcG9uZW50LmVudGl0eSBhcyBJU2NlbmVHcmFwaEVudGl0eSAmIElMaWdodEVudGl0eU1ldGhvZHMgJiBJQ2FtZXJhRW50aXR5TWV0aG9kc1xuICAgICAgICApO1xuICAgICAgICAvLyBUaGUgU0RGIGNhc3RlciBwYXNzIHJ1bnMgYWZ0ZXIgdGhlIG1lc2ggY2FzdGVyIHBhc3MgYW5kIGRlcHRoLXRlc3RzIGFnYWluc3QgdGhlXG4gICAgICAgIC8vIG1lc2ggZGVwdGgsIHNvIHRoZSBtb21lbnQgbWFwIGtlZXBzIHRoZSBuZWFyZXN0IG9mIHRoZSB0d28gc3VyZmFjZXMuXG4gICAgICAgIGNvbnN0IGNhc3RlclBhc3NlcyA9XG4gICAgICAgICAgcmF5bWFyY2hpbmdTaGFkb3dQYXNzUHJvdmlkZXI/LmNyZWF0ZVBhc3Nlcyh7XG4gICAgICAgICAgICBsaWdodENvbXBvbmVudCxcbiAgICAgICAgICAgIGxpZ2h0RW50aXR5OiBsaWdodENvbXBvbmVudC5lbnRpdHkgYXMgSVNjZW5lR3JhcGhFbnRpdHkgJiBJTGlnaHRFbnRpdHlNZXRob2RzLFxuICAgICAgICAgICAgZnJhbWVidWZmZXI6IHRoaXMuX19zaGFkb3dNYXAuZ2V0U2hhZG93TW9tZW50RnJhbWVidWZmZXIoKSxcbiAgICAgICAgICAgIGtpbmQ6ICdyZWd1bGFyJyxcbiAgICAgICAgICAgIHNoYWRvd1Nsb3QsXG4gICAgICAgICAgfSkgPz8gW107XG4gICAgICAgIHNoYWRvd01hcEV4cHJlc3Npb24uYWRkUmVuZGVyUGFzc2VzKFsuLi5zaGFkb3dNYXBSZW5kZXJQYXNzZXMsIC4uLmNhc3RlclBhc3Nlc10pO1xuICAgICAgICBleHByZXNzaW9ucy5wdXNoKHNoYWRvd01hcEV4cHJlc3Npb24pO1xuICAgICAgICBjb25zdCB7XG4gICAgICAgICAgYmx1ckV4cHJlc3Npb246IGJsdXJFeHByZXNzaW9uU3BvdExpZ2h0LFxuICAgICAgICAgIGJsdXJyZWRSZW5kZXJUYXJnZXQ6IGJsdXJyZWRSZW5kZXJUYXJnZXRTcG90TGlnaHQsXG4gICAgICAgICAgcmVuZGVyUGFzc2VzQmx1cnJlZDogX3JlbmRlclBhc3Nlc0JsdXJyZWRTcG90TGlnaHQsXG4gICAgICAgIH0gPSB0aGlzLl9fZ2F1c3NpYW5CbHVyLmNyZWF0ZUdhdXNzaWFuQmx1ckV4cHJlc3Npb24oe1xuICAgICAgICAgIHRleHR1cmVUb0JsdXI6IHRoaXMuX19zaGFkb3dNYXAuZ2V0U2hhZG93TW9tZW50RnJhbWVidWZmZXIoKS5nZXRDb2xvckF0dGFjaGVkUmVuZGVyVGFyZ2V0VGV4dHVyZSgwKSEsXG4gICAgICAgICAgcGFyYW1ldGVyczoge1xuICAgICAgICAgICAgYmx1clBhc3NMZXZlbDogMyxcbiAgICAgICAgICAgIGdhdXNzaWFuS2VybmVsU2l6ZTogNSxcbiAgICAgICAgICAgIGdhdXNzaWFuVmFyaWFuY2U6IDUsXG4gICAgICAgICAgICBzeW50aGVzaXplQ29lZmZpY2llbnQ6IFsxLjAgLyA0LCAxLjAgLyA0LCAxLjAgLyA0LCAxLjAgLyA0LCAxLjAgLyA0LCAxLjAgLyA0XSxcbiAgICAgICAgICAgIGlzUmVkdWNlQnVmZmVyOiB0cnVlLFxuICAgICAgICAgICAgdGV4dHVyZUZvcm1hdDogVGV4dHVyZUZvcm1hdC5SRzE2RixcbiAgICAgICAgICAgIG91dHB1dEZyYW1lQnVmZmVyOiB0aGlzLl9fc2hhZG93TWFwQXJyYXlGcmFtZWJ1ZmZlcixcbiAgICAgICAgICAgIG91dHB1dEZyYW1lQnVmZmVyTGF5ZXJJbmRleDogZGVwdGhUZXh0dXJlQ291bnQsXG4gICAgICAgICAgfSxcbiAgICAgICAgfSk7XG4gICAgICAgIHRoaXMuX19zZXRCbHVycmVkU2hhZG93TWFwKGJsdXJyZWRSZW5kZXJUYXJnZXRTcG90TGlnaHQsIGVudGl0aWVzLCBhZGRpdGlvbmFsTWF0ZXJpYWxzKTtcbiAgICAgICAgZXhwcmVzc2lvbnMucHVzaChibHVyRXhwcmVzc2lvblNwb3RMaWdodCk7XG4gICAgICAgIGRlcHRoVGV4dHVyZUluZGV4TGlzdFtzaGFkb3dTbG90XSA9IGRlcHRoVGV4dHVyZUNvdW50O1xuICAgICAgICBkZXB0aFRleHR1cmVDb3VudCsrO1xuICAgICAgfVxuICAgIH1cblxuICAgIHRoaXMuX19kZXB0aFRleHR1cmVJbmRleExpc3QgPSBkZXB0aFRleHR1cmVJbmRleExpc3Q7XG4gICAgdGhpcy5fX3NldERlcHRoVGV4dHVyZUluZGV4TGlzdChlbnRpdGllcywgZGVwdGhUZXh0dXJlSW5kZXhMaXN0LCBhZGRpdGlvbmFsTWF0ZXJpYWxzKTtcbiAgICB0aGlzLl9fcG9pbnRMaWdodEZhclBsYW5lTGlzdCA9IHBvaW50TGlnaHRGYXJQbGFuZUxpc3Q7XG4gICAgdGhpcy5fX3NldFBvaW50TGlnaHRGYXJQbGFuZUxpc3QoZW50aXRpZXMsIHBvaW50TGlnaHRGYXJQbGFuZUxpc3QsIGFkZGl0aW9uYWxNYXRlcmlhbHMpO1xuXG4gICAgcmV0dXJuIGV4cHJlc3Npb25zO1xuICB9XG5cbiAgLyoqXG4gICAqIEFzc2lnbnMgdGhlIHNoYWRvdyBzbG90cyAodGhlIGluZGljZXMgb2YgdGhlIHBlci1tYXRlcmlhbCBzaGFkb3cgYXJyYXlzKSB0byB0aGUgbGlnaHRzLlxuICAgKlxuICAgKiBBIHNoYWRvdyBjYXN0aW5nIGxpZ2h0IGtlZXBzIHRoZSBzbG90IGVxdWFsIHRvIGl0cyBjb21wb25lbnQgU0lEIHdoZW4gdGhlIFNJRCBpcyBiZWxvd1xuICAgKiBgQ29uZmlnLm1heExpZ2h0TnVtYmVyYCAodGhlIGNvbnZlbnRpb24gb2YgbWFudWFsIHNoYWRvdyBtYXAgc2V0dXBzKSwgYW5kIHRoZSBvdGhlciBzaGFkb3cgY2FzdGluZyBsaWdodHNcbiAgICogdXNlIHRoZSBmcmVlIHNsb3RzLiBMaWdodHMgdGhhdCBkbyBub3QgY2FzdCBzaGFkb3dzIGdldCBubyBzbG90LlxuICAgKlxuICAgKiBAcGFyYW0gbGlnaHRDb21wb25lbnRzIC0gVGhlIGxpdmUgbGlnaHQgY29tcG9uZW50c1xuICAgKiBAcGFyYW0gaGFzU2hhZG93Q2FzdGVycyAtIFdoZXRoZXIgYW55IGVudGl0eSBpcyByZW5kZXJlZCB0byB0aGUgc2hhZG93IG1hcHNcbiAgICovXG4gIHByaXZhdGUgX19hc3NpZ25TaGFkb3dTbG90cyhsaWdodENvbXBvbmVudHM6IExpZ2h0Q29tcG9uZW50W10sIGhhc1NoYWRvd0Nhc3RlcnM6IGJvb2xlYW4pIHtcbiAgICBjb25zdCBtYXhMaWdodE51bWJlciA9IHRoaXMuX19lbmdpbmUuY29uZmlnLm1heExpZ2h0TnVtYmVyO1xuICAgIGNvbnN0IGlzU2xvdFVzZWQ6IGJvb2xlYW5bXSA9IG5ldyBBcnJheShtYXhMaWdodE51bWJlcikuZmlsbChmYWxzZSk7XG4gICAgY29uc3QgY2FzdHNTaGFkb3cgPSAobGlnaHRDb21wb25lbnQ6IExpZ2h0Q29tcG9uZW50KSA9PlxuICAgICAgLy8gV2l0aG91dCBhbnkgc2hhZG93IGNhc3RlciB0aGUgc2hhZG93IG1hcCB3b3VsZCBzdGF5IGVtcHR5LCBzbyB0aGUgc2hhZG93IG1hcCBhbmQgYmx1clxuICAgICAgLy8gcGFzc2VzIGFyZSBub3QgY3JlYXRlZCBhdCBhbGwgYW5kIHRoZSBsaWdodCBpcyB0cmVhdGVkIGFzIG5vdCBjYXN0aW5nIHNoYWRvd3MuXG4gICAgICBoYXNTaGFkb3dDYXN0ZXJzICYmXG4gICAgICBsaWdodENvbXBvbmVudC5lbmFibGUgJiZcbiAgICAgIGxpZ2h0Q29tcG9uZW50LmNhc3RTaGFkb3cgJiZcbiAgICAgIChsaWdodENvbXBvbmVudC50eXBlID09PSBMaWdodFR5cGUuUG9pbnQgfHxcbiAgICAgICAgbGlnaHRDb21wb25lbnQudHlwZSA9PT0gTGlnaHRUeXBlLlNwb3QgfHxcbiAgICAgICAgbGlnaHRDb21wb25lbnQudHlwZSA9PT0gTGlnaHRUeXBlLkRpcmVjdGlvbmFsKTtcblxuICAgIGZvciAoY29uc3QgbGlnaHRDb21wb25lbnQgb2YgbGlnaHRDb21wb25lbnRzKSB7XG4gICAgICBjb25zdCBzaWQgPSBsaWdodENvbXBvbmVudC5jb21wb25lbnRTSUQ7XG4gICAgICBpZiAoY2FzdHNTaGFkb3cobGlnaHRDb21wb25lbnQpICYmIHNpZCA8IG1heExpZ2h0TnVtYmVyKSB7XG4gICAgICAgIGxpZ2h0Q29tcG9uZW50Ll9zaGFkb3dTbG90ID0gc2lkO1xuICAgICAgICBpc1Nsb3RVc2VkW3NpZF0gPSB0cnVlO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgbGlnaHRDb21wb25lbnQuX3NoYWRvd1Nsb3QgPSAtMTtcbiAgICAgIH1cbiAgICB9XG4gICAgZm9yIChjb25zdCBsaWdodENvbXBvbmVudCBvZiBsaWdodENvbXBvbmVudHMpIHtcbiAgICAgIGlmICghY2FzdHNTaGFkb3cobGlnaHRDb21wb25lbnQpIHx8IGxpZ2h0Q29tcG9uZW50LmNvbXBvbmVudFNJRCA8IG1heExpZ2h0TnVtYmVyKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgZnJlZVNsb3QgPSBpc1Nsb3RVc2VkLmluZGV4T2YoZmFsc2UpO1xuICAgICAgaWYgKGZyZWVTbG90IDwgMCkge1xuICAgICAgICBpZiAoIXRoaXMuX19pc1NoYWRvd1Nsb3RTaG9ydGFnZVdhcm5lZCkge1xuICAgICAgICAgIExvZ2dlci5kZWZhdWx0Lndhcm4oXG4gICAgICAgICAgICBgU2hhZG93U3lzdGVtOiBNb3JlIHRoYW4gQ29uZmlnLm1heExpZ2h0TnVtYmVyICgke21heExpZ2h0TnVtYmVyfSkgbGlnaHRzIGNhc3Qgc2hhZG93cy4gVGhlIG90aGVyIGxpZ2h0cyBkbyBub3QgY2FzdCBzaGFkb3dzLmBcbiAgICAgICAgICApO1xuICAgICAgICAgIHRoaXMuX19pc1NoYWRvd1Nsb3RTaG9ydGFnZVdhcm5lZCA9IHRydWU7XG4gICAgICAgIH1cbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBsaWdodENvbXBvbmVudC5fc2hhZG93U2xvdCA9IGZyZWVTbG90O1xuICAgICAgaXNTbG90VXNlZFtmcmVlU2xvdF0gPSB0cnVlO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBibHVycmVkIHNoYWRvdyBtYXAgdGV4dHVyZSBmb3IgZGlyZWN0aW9uYWwgYW5kIHNwb3QgbGlnaHRzIG9uIGFsbCBlbnRpdHkgbWF0ZXJpYWxzLlxuICAgKiBDcmVhdGVzIGEgbGluZWFyIHNhbXBsZXIgYW5kIGFzc2lnbnMgdGhlIHNoYWRvdyBtYXAgdGV4dHVyZSB0byB0aGUgJ2RlcHRoVGV4dHVyZScgcGFyYW1ldGVyLlxuICAgKiBAcGFyYW0gYmx1cnJlZFJlbmRlclRhcmdldCAtIFRoZSBibHVycmVkIHNoYWRvdyBtYXAgcmVuZGVyIHRhcmdldCB0ZXh0dXJlXG4gICAqIEBwYXJhbSBlbnRpdGllcyAtIEFycmF5IG9mIHNjZW5lIGdyYXBoIGVudGl0aWVzIHRvIGFwcGx5IHRoZSBzaGFkb3cgbWFwIHRvXG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIF9fc2V0Qmx1cnJlZFNoYWRvd01hcChcbiAgICBibHVycmVkUmVuZGVyVGFyZ2V0OiBSZW5kZXJUYXJnZXRUZXh0dXJlLFxuICAgIGVudGl0aWVzOiBJU2NlbmVHcmFwaEVudGl0eVtdLFxuICAgIGFkZGl0aW9uYWxNYXRlcmlhbHM6IHJlYWRvbmx5IE1hdGVyaWFsW10gPSBbXVxuICApIHtcbiAgICBjb25zdCBzYW1wbGVyID0gbmV3IFNhbXBsZXIodGhpcy5fX2VuZ2luZSwge1xuICAgICAgbWluRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcixcbiAgICAgIG1hZ0ZpbHRlcjogVGV4dHVyZVBhcmFtZXRlci5MaW5lYXIsXG4gICAgICB3cmFwUzogVGV4dHVyZVBhcmFtZXRlci5DbGFtcFRvRWRnZSxcbiAgICAgIHdyYXBUOiBUZXh0dXJlUGFyYW1ldGVyLkNsYW1wVG9FZGdlLFxuICAgIH0pO1xuICAgIHNhbXBsZXIuY3JlYXRlKCk7XG5cbiAgICBmb3IgKGNvbnN0IGVudGl0eSBvZiBlbnRpdGllcykge1xuICAgICAgY29uc3QgbWVzaENvbXBvbmVudCA9IGVudGl0eS50cnlUb0dldE1lc2goKTtcbiAgICAgIGlmIChtZXNoQ29tcG9uZW50ICE9IG51bGwgJiYgbWVzaENvbXBvbmVudC5tZXNoICE9IG51bGwpIHtcbiAgICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBtZXNoQ29tcG9uZW50Lm1lc2guZ2V0UHJpbWl0aXZlTnVtYmVyKCk7IGkrKykge1xuICAgICAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IG1lc2hDb21wb25lbnQubWVzaC5nZXRQcmltaXRpdmVBdChpKTtcbiAgICAgICAgICBwcmltaXRpdmUubWF0ZXJpYWwuc2V0VGV4dHVyZVBhcmFtZXRlcignZGVwdGhUZXh0dXJlJywgYmx1cnJlZFJlbmRlclRhcmdldCwgc2FtcGxlcik7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgZm9yIChjb25zdCBtYXRlcmlhbCBvZiBhZGRpdGlvbmFsTWF0ZXJpYWxzKSB7XG4gICAgICBtYXRlcmlhbC5zZXRUZXh0dXJlUGFyYW1ldGVyKCdkZXB0aFRleHR1cmUnLCBibHVycmVkUmVuZGVyVGFyZ2V0LCBzYW1wbGVyKTtcbiAgICB9XG4gICAgdGhpcy5fX2RpcmVjdGlvbmFsU2hhZG93TWFwID0geyB0ZXh0dXJlOiBibHVycmVkUmVuZGVyVGFyZ2V0LCBzYW1wbGVyIH07XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgYmx1cnJlZCBwYXJhYm9sb2lkIHNoYWRvdyBtYXAgdGV4dHVyZSBmb3IgcG9pbnQgbGlnaHRzIG9uIGFsbCBlbnRpdHkgbWF0ZXJpYWxzLlxuICAgKiBDcmVhdGVzIGEgbGluZWFyIHNhbXBsZXIgYW5kIGFzc2lnbnMgdGhlIHNoYWRvdyBtYXAgdGV4dHVyZSB0byB0aGUgJ3BhcmFib2xvaWREZXB0aFRleHR1cmUnIHBhcmFtZXRlci5cbiAgICogQWxzbyBzZXRzIHRoZSBVViBzY2FsZSBwYXJhbWV0ZXIgZm9yIHBvaW50IGxpZ2h0IHNoYWRvdyBtYXBwaW5nLlxuICAgKiBAcGFyYW0gYmx1cnJlZFJlbmRlclRhcmdldCAtIFRoZSBibHVycmVkIHBhcmFib2xvaWQgc2hhZG93IG1hcCByZW5kZXIgdGFyZ2V0IHRleHR1cmVcbiAgICogQHBhcmFtIGVudGl0aWVzIC0gQXJyYXkgb2Ygc2NlbmUgZ3JhcGggZW50aXRpZXMgdG8gYXBwbHkgdGhlIHNoYWRvdyBtYXAgdG9cbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19zZXRQYXJhYm9sb2lkQmx1cnJlZFNoYWRvd01hcChcbiAgICBibHVycmVkUmVuZGVyVGFyZ2V0OiBSZW5kZXJUYXJnZXRUZXh0dXJlLFxuICAgIGVudGl0aWVzOiBJU2NlbmVHcmFwaEVudGl0eVtdLFxuICAgIGFkZGl0aW9uYWxNYXRlcmlhbHM6IHJlYWRvbmx5IE1hdGVyaWFsW10gPSBbXVxuICApIHtcbiAgICBjb25zdCBzYW1wbGVyID0gbmV3IFNhbXBsZXIodGhpcy5fX2VuZ2luZSwge1xuICAgICAgbWluRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcixcbiAgICAgIG1hZ0ZpbHRlcjogVGV4dHVyZVBhcmFtZXRlci5MaW5lYXIsXG4gICAgICB3cmFwUzogVGV4dHVyZVBhcmFtZXRlci5DbGFtcFRvRWRnZSxcbiAgICAgIHdyYXBUOiBUZXh0dXJlUGFyYW1ldGVyLkNsYW1wVG9FZGdlLFxuICAgIH0pO1xuICAgIHNhbXBsZXIuY3JlYXRlKCk7XG5cbiAgICBmb3IgKGNvbnN0IGVudGl0eSBvZiBlbnRpdGllcykge1xuICAgICAgY29uc3QgbWVzaENvbXBvbmVudCA9IGVudGl0eS50cnlUb0dldE1lc2goKTtcbiAgICAgIGlmIChtZXNoQ29tcG9uZW50ICE9IG51bGwgJiYgbWVzaENvbXBvbmVudC5tZXNoICE9IG51bGwpIHtcbiAgICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBtZXNoQ29tcG9uZW50Lm1lc2guZ2V0UHJpbWl0aXZlTnVtYmVyKCk7IGkrKykge1xuICAgICAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IG1lc2hDb21wb25lbnQubWVzaC5nZXRQcmltaXRpdmVBdChpKTtcbiAgICAgICAgICBwcmltaXRpdmUubWF0ZXJpYWwuc2V0VGV4dHVyZVBhcmFtZXRlcigncGFyYWJvbG9pZERlcHRoVGV4dHVyZScsIGJsdXJyZWRSZW5kZXJUYXJnZXQsIHNhbXBsZXIpO1xuICAgICAgICAgIHByaW1pdGl2ZS5tYXRlcmlhbC5zZXRQYXJhbWV0ZXIoJ3BvaW50TGlnaHRTaGFkb3dNYXBVdlNjYWxlJywgMC45Myk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgZm9yIChjb25zdCBtYXRlcmlhbCBvZiBhZGRpdGlvbmFsTWF0ZXJpYWxzKSB7XG4gICAgICBtYXRlcmlhbC5zZXRUZXh0dXJlUGFyYW1ldGVyKCdwYXJhYm9sb2lkRGVwdGhUZXh0dXJlJywgYmx1cnJlZFJlbmRlclRhcmdldCwgc2FtcGxlcik7XG4gICAgICBtYXRlcmlhbC5zZXRQYXJhbWV0ZXIoJ3BvaW50TGlnaHRTaGFkb3dNYXBVdlNjYWxlJywgMC45Myk7XG4gICAgfVxuICAgIHRoaXMuX19wYXJhYm9sb2lkU2hhZG93TWFwID0geyB0ZXh0dXJlOiBibHVycmVkUmVuZGVyVGFyZ2V0LCBzYW1wbGVyIH07XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgZGVwdGggdGV4dHVyZSBpbmRleCBsaXN0IHBhcmFtZXRlciBvbiBhbGwgZW50aXR5IG1hdGVyaWFscy5cbiAgICogVGhpcyBwYXJhbWV0ZXIgbWFwcyBlYWNoIGxpZ2h0IHRvIGl0cyBjb3JyZXNwb25kaW5nIHNoYWRvdyBtYXAgdGV4dHVyZSBpbmRleC5cbiAgICogQHBhcmFtIGVudGl0aWVzIC0gQXJyYXkgb2Ygc2NlbmUgZ3JhcGggZW50aXRpZXMgdG8gYXBwbHkgdGhlIGluZGV4IGxpc3QgdG9cbiAgICogQHBhcmFtIGRlcHRoVGV4dHVyZUluZGV4TGlzdCAtIEFycmF5IG9mIGluZGljZXMgbWFwcGluZyBsaWdodHMgdG8gc2hhZG93IG1hcCB0ZXh0dXJlcyAoLTEgZm9yIG5vIHNoYWRvdylcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19zZXREZXB0aFRleHR1cmVJbmRleExpc3QoXG4gICAgZW50aXRpZXM6IElTY2VuZUdyYXBoRW50aXR5W10sXG4gICAgZGVwdGhUZXh0dXJlSW5kZXhMaXN0OiBudW1iZXJbXSxcbiAgICBhZGRpdGlvbmFsTWF0ZXJpYWxzOiByZWFkb25seSBNYXRlcmlhbFtdID0gW11cbiAgKSB7XG4gICAgLy8gc2V0UGFyYW1ldGVyKCkgY29waWVzIHRoZSB2YWx1ZXMgaW50byBlYWNoIG1hdGVyaWFsLCBzbyBvbmUgVmVjdG9yTiBjYW4gYmUgc2hhcmVkLlxuICAgIGNvbnN0IGluZGV4TGlzdCA9IG5ldyBWZWN0b3JOKG5ldyBJbnQzMkFycmF5KGRlcHRoVGV4dHVyZUluZGV4TGlzdCkpO1xuICAgIGZvciAoY29uc3QgZW50aXR5IG9mIGVudGl0aWVzKSB7XG4gICAgICBjb25zdCBtZXNoQ29tcG9uZW50ID0gZW50aXR5LnRyeVRvR2V0TWVzaCgpO1xuICAgICAgaWYgKG1lc2hDb21wb25lbnQgIT0gbnVsbCAmJiBtZXNoQ29tcG9uZW50Lm1lc2ggIT0gbnVsbCkge1xuICAgICAgICBmb3IgKGxldCBpID0gMDsgaSA8IG1lc2hDb21wb25lbnQubWVzaC5nZXRQcmltaXRpdmVOdW1iZXIoKTsgaSsrKSB7XG4gICAgICAgICAgY29uc3QgcHJpbWl0aXZlID0gbWVzaENvbXBvbmVudC5tZXNoLmdldFByaW1pdGl2ZUF0KGkpO1xuICAgICAgICAgIHByaW1pdGl2ZS5tYXRlcmlhbC5zZXRQYXJhbWV0ZXIoJ2RlcHRoVGV4dHVyZUluZGV4TGlzdCcsIGluZGV4TGlzdCk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgZm9yIChjb25zdCBtYXRlcmlhbCBvZiBhZGRpdGlvbmFsTWF0ZXJpYWxzKSB7XG4gICAgICBtYXRlcmlhbC5zZXRQYXJhbWV0ZXIoJ2RlcHRoVGV4dHVyZUluZGV4TGlzdCcsIGluZGV4TGlzdCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFJldHVybnMgdGhlIGZhciBwbGFuZSB1c2VkIHRvIG5vcm1hbGl6ZSB0aGUgcGFyYWJvbG9pZCBzaGFkb3cgbWFwIG9mIGEgcG9pbnQgbGlnaHQuXG4gICAqXG4gICAqIFRoZSBwcmlvcml0eSBpcyB0aGUgZXhwbGljaXQgYHBvaW50TGlnaHRTaGFkb3dGYXJQbGFuZWAsIHRoZSBlZmZlY3RpdmUgcmFuZ2Ugb2YgdGhlXG4gICAqIGxpZ2h0LCBpdHMgYXV0b21hdGljIHJhbmdlLCBhbmQgZmluYWxseSB0aGUgZmFydGhlc3Qgc2hhZG93IHJlY2VpdmVyIGluIHRoZSBzY2VuZS5cbiAgICogQSBmaW5pdGUgZmFyIHBsYW5lIGtlZXBzIHRoZSBjbGVhcmVkIGJhY2tncm91bmQgZGVwdGggY2xvc2UgdG8gdGhlIGNhc3RlcnM7IHdpdGggdGhlXG4gICAqIGxlZ2FjeSB1bmxpbWl0ZWQgZmFyIHBsYW5lIG9mIDEwMDAgdGhlIEdhdXNzaWFuIGJsdXIgbWl4ZXMgdGhlIGZhciBiYWNrZ3JvdW5kIGludG8gdGhlXG4gICAqIG1vbWVudHMgYW5kIHRoZSBzaGFkb3dzIG9mIHNjZW5lcyBtdWNoIHNtYWxsZXIgdGhhbiAxMDAwIHVuaXRzIGRpc2FwcGVhci5cbiAgICpcbiAgICogQHBhcmFtIGxpZ2h0Q29tcG9uZW50IC0gVGhlIHBvaW50IGxpZ2h0IGNvbXBvbmVudFxuICAgKiBAcGFyYW0gZW50aXRpZXMgLSBUaGUgZW50aXRpZXMgaW4gdGhlIHNjZW5lICh1c2VkIGZvciB0aGUgYXV0b21hdGljIGZhciBwbGFuZSlcbiAgICovXG4gIHByaXZhdGUgX19nZXRQb2ludExpZ2h0RmFyUGxhbmUobGlnaHRDb21wb25lbnQ6IExpZ2h0Q29tcG9uZW50LCBlbnRpdGllczogSVNjZW5lR3JhcGhFbnRpdHlbXSkge1xuICAgIGNvbnN0IGV4cGxpY2l0RmFyUGxhbmUgPSBsaWdodENvbXBvbmVudC5wb2ludExpZ2h0U2hhZG93RmFyUGxhbmU7XG4gICAgaWYgKGV4cGxpY2l0RmFyUGxhbmUgPiAwKSB7XG4gICAgICByZXR1cm4gZXhwbGljaXRGYXJQbGFuZTtcbiAgICB9XG4gICAgaWYgKGxpZ2h0Q29tcG9uZW50LnJhbmdlID4gMCkge1xuICAgICAgcmV0dXJuIGxpZ2h0Q29tcG9uZW50LnJhbmdlO1xuICAgIH1cbiAgICAvLyBUaGUgZWZmZWN0aXZlIHJhbmdlIGluY2x1ZGVzIHRoZSBhdXRvbWF0aWMgcmFuZ2UgKENvbmZpZy5saWdodEF1dG9SYW5nZVRocmVzaG9sZCkgYW5kXG4gICAgLy8gQ29uZmlnLmxpZ2h0UmFuZ2VTY2FsZS4gVGhhdCByYW5nZSBpcyBhIGxpZ2h0LWN1bGxpbmcvc2hhZGluZyBib3VuZCwgbm90IGEgc2NlbmUgYm91bmQ6IHdpdGhcbiAgICAvLyB0aGUgZWRpdG9yJ3MgdGhyZXNob2xkIG9mIDAuMDEgYW4gaW50ZW5zaXR5LTIwIGxpZ2h0IGdldHMgYSByYW5nZSBvZiA0NC43IGV2ZW4gaW4gYSBzY2VuZVxuICAgIC8vIG9ubHkgYSBmZXcgdW5pdHMgbGFyZ2UuIEZpdCB0aGUgZmFyIHBsYW5lIHRvIHRoZSByZWNlaXZlcnMgaW5zdGVhZCBhbmQgdXNlIHRoZSBlZmZlY3RpdmVcbiAgICAvLyByYW5nZSBvbmx5IGFzIGFuIHVwcGVyIGJvdW5kIChyZWNlaXZlcnMgYmV5b25kIGl0IGFyZSB1bmxpdCBhbnl3YXkpLlxuICAgIGNvbnN0IHNjZW5lRmFyUGxhbmUgPSB0aGlzLl9fZ2V0U2NlbmVGYXJQbGFuZUZvclBvaW50TGlnaHQobGlnaHRDb21wb25lbnQsIGVudGl0aWVzKTtcbiAgICBjb25zdCBlZmZlY3RpdmVSYW5nZSA9IGxpZ2h0Q29tcG9uZW50Ll9saWdodFByb3BlcnR5Rm9yR3B1Ll92WzFdO1xuICAgIGlmIChlZmZlY3RpdmVSYW5nZSA+IDApIHtcbiAgICAgIHJldHVybiBNYXRoLm1pbihzY2VuZUZhclBsYW5lLCBlZmZlY3RpdmVSYW5nZSk7XG4gICAgfVxuICAgIHJldHVybiBzY2VuZUZhclBsYW5lO1xuICB9XG5cbiAgLyoqXG4gICAqIFJldHVybnMgYSBmYXIgcGxhbmUgdGhhdCBjb3ZlcnMgZXZlcnkgc2hhZG93IHJlY2VpdmVyIG9mIGFuIHVubGltaXRlZCBwb2ludCBsaWdodC5cbiAgICpcbiAgICogVGhlIGZhcnRoZXN0IGNvcm5lciBvZiB0aGUgbWVyZ2VkIEFBQkJzIGlzIHVzZWQgc28gdGhhdCByZWNlaXZlcnMgYXQgdGhlIGZhciBzaWRlIG9mXG4gICAqIGFuIG9iamVjdCBhcmUgc3RpbGwgaW5zaWRlIHRoZSBzaGFkb3cgbWFwLiBCYWNrZ3JvdW5kIGFzc2V0cyBhbmQgbGlnaHQgZ2l6bW9zIGFyZVxuICAgKiBpZ25vcmVkLiBXaGVuIHRoZSBzY2VuZSBoYXMgbm8gcmVjZWl2ZXIsIHRoZSBsZWdhY3kgdmFsdWUgaXMga2VwdC5cbiAgICpcbiAgICogQHBhcmFtIGxpZ2h0Q29tcG9uZW50IC0gVGhlIHBvaW50IGxpZ2h0IGNvbXBvbmVudFxuICAgKiBAcGFyYW0gZW50aXRpZXMgLSBUaGUgZW50aXRpZXMgaW4gdGhlIHNjZW5lXG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0U2NlbmVGYXJQbGFuZUZvclBvaW50TGlnaHQobGlnaHRDb21wb25lbnQ6IExpZ2h0Q29tcG9uZW50LCBlbnRpdGllczogSVNjZW5lR3JhcGhFbnRpdHlbXSk6IG51bWJlciB7XG4gICAgY29uc3QgbGlnaHRQb3NpdGlvbkFycmF5ID0gbGlnaHRDb21wb25lbnQuX2xpZ2h0UG9zaXRpb25Gb3JHcHUuX3Y7XG4gICAgY29uc3QgbGlnaHRQb3NpdGlvbiA9IHtcbiAgICAgIHg6IGxpZ2h0UG9zaXRpb25BcnJheVswXSxcbiAgICAgIHk6IGxpZ2h0UG9zaXRpb25BcnJheVsxXSxcbiAgICAgIHo6IGxpZ2h0UG9zaXRpb25BcnJheVsyXSxcbiAgICB9O1xuICAgIGxldCBmYXJ0aGVzdERpc3RhbmNlU3F1YXJlZCA9IDA7XG4gICAgY29uc3QgcmVjZWl2ZXJzID0gZW50aXRpZXMuZmlsdGVyKGVudGl0eSA9PiBpc1NoYWRvd0Nhc3RlcihlbnRpdHkpICYmICFpc0xpZ2h0RW50aXR5KGVudGl0eSkpO1xuICAgIGZvciAoY29uc3QgZW50aXR5IG9mIHJlY2VpdmVycykge1xuICAgICAgY29uc3Qgc2NlbmVHcmFwaCA9IGVudGl0eS5nZXRTY2VuZUdyYXBoKCk7XG4gICAgICBpZiAoIXNjZW5lR3JhcGguaXNWaXNpYmxlKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgYWFiYiA9IHNjZW5lR3JhcGgud29ybGRNZXJnZWRBQUJCO1xuICAgICAgaWYgKGFhYmIgIT0gbnVsbCAmJiAhYWFiYi5pc1ZhbmlsbGEoKSkge1xuICAgICAgICBjb25zdCBtaW4gPSBhYWJiLm1pblBvaW50O1xuICAgICAgICBjb25zdCBtYXggPSBhYWJiLm1heFBvaW50O1xuICAgICAgICBjb25zdCBkeCA9IE1hdGgubWF4KE1hdGguYWJzKGxpZ2h0UG9zaXRpb24ueCAtIG1pbi54KSwgTWF0aC5hYnMobGlnaHRQb3NpdGlvbi54IC0gbWF4LngpKTtcbiAgICAgICAgY29uc3QgZHkgPSBNYXRoLm1heChNYXRoLmFicyhsaWdodFBvc2l0aW9uLnkgLSBtaW4ueSksIE1hdGguYWJzKGxpZ2h0UG9zaXRpb24ueSAtIG1heC55KSk7XG4gICAgICAgIGNvbnN0IGR6ID0gTWF0aC5tYXgoTWF0aC5hYnMobGlnaHRQb3NpdGlvbi56IC0gbWluLnopLCBNYXRoLmFicyhsaWdodFBvc2l0aW9uLnogLSBtYXgueikpO1xuICAgICAgICBmYXJ0aGVzdERpc3RhbmNlU3F1YXJlZCA9IE1hdGgubWF4KGZhcnRoZXN0RGlzdGFuY2VTcXVhcmVkLCBkeCAqIGR4ICsgZHkgKiBkeSArIGR6ICogZHopO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgY29uc3QgcG9zaXRpb24gPSBzY2VuZUdyYXBoLndvcmxkUG9zaXRpb247XG4gICAgICAgIGNvbnN0IGR4ID0gcG9zaXRpb24ueCAtIGxpZ2h0UG9zaXRpb24ueDtcbiAgICAgICAgY29uc3QgZHkgPSBwb3NpdGlvbi55IC0gbGlnaHRQb3NpdGlvbi55O1xuICAgICAgICBjb25zdCBkeiA9IHBvc2l0aW9uLnogLSBsaWdodFBvc2l0aW9uLno7XG4gICAgICAgIGZhcnRoZXN0RGlzdGFuY2VTcXVhcmVkID0gTWF0aC5tYXgoZmFydGhlc3REaXN0YW5jZVNxdWFyZWQsIGR4ICogZHggKyBkeSAqIGR5ICsgZHogKiBkeik7XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gUmF5bWFyY2hpbmcgcmVjZWl2ZXJzIGFyZSBub3QgaW4gdGhlIHJlbmRlciBleHByZXNzaW9ucycgZW50aXR5IGxpc3QuXG4gICAgY29uc3QgcmF5bWFyY2hpbmdDb21wb25lbnRzID0gdGhpcy5fX2VuZ2luZS5jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudHNXaXRoVHlwZShcbiAgICAgIFJheW1hcmNoaW5nQ29tcG9uZW50XG4gICAgKSBhcyBSYXltYXJjaGluZ0NvbXBvbmVudFtdO1xuICAgIGZvciAoY29uc3QgcmF5bWFyY2hpbmdDb21wb25lbnQgb2YgcmF5bWFyY2hpbmdDb21wb25lbnRzKSB7XG4gICAgICBjb25zdCByYXltYXJjaGluZ1NjZW5lR3JhcGggPSByYXltYXJjaGluZ0NvbXBvbmVudC5lbnRpdHkudHJ5VG9HZXRTY2VuZUdyYXBoKCk7XG4gICAgICBpZiAocmF5bWFyY2hpbmdTY2VuZUdyYXBoID09IG51bGwgfHwgIXJheW1hcmNoaW5nU2NlbmVHcmFwaC5pc1Zpc2libGUpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBhYWJiID0gcmF5bWFyY2hpbmdDb21wb25lbnQuY2FsY1dvcmxkQUFCQigpO1xuICAgICAgaWYgKGFhYmIgPT0gbnVsbCB8fCBhYWJiLmlzVmFuaWxsYSgpKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgbWluID0gYWFiYi5taW5Qb2ludDtcbiAgICAgIGNvbnN0IG1heCA9IGFhYmIubWF4UG9pbnQ7XG4gICAgICBjb25zdCBkeCA9IE1hdGgubWF4KE1hdGguYWJzKGxpZ2h0UG9zaXRpb24ueCAtIG1pbi54KSwgTWF0aC5hYnMobGlnaHRQb3NpdGlvbi54IC0gbWF4LngpKTtcbiAgICAgIGNvbnN0IGR5ID0gTWF0aC5tYXgoTWF0aC5hYnMobGlnaHRQb3NpdGlvbi55IC0gbWluLnkpLCBNYXRoLmFicyhsaWdodFBvc2l0aW9uLnkgLSBtYXgueSkpO1xuICAgICAgY29uc3QgZHogPSBNYXRoLm1heChNYXRoLmFicyhsaWdodFBvc2l0aW9uLnogLSBtaW4ueiksIE1hdGguYWJzKGxpZ2h0UG9zaXRpb24ueiAtIG1heC56KSk7XG4gICAgICBmYXJ0aGVzdERpc3RhbmNlU3F1YXJlZCA9IE1hdGgubWF4KGZhcnRoZXN0RGlzdGFuY2VTcXVhcmVkLCBkeCAqIGR4ICsgZHkgKiBkeSArIGR6ICogZHopO1xuICAgIH1cblxuICAgIGlmIChmYXJ0aGVzdERpc3RhbmNlU3F1YXJlZCA8PSAwKSB7XG4gICAgICByZXR1cm4gMTAwMDtcbiAgICB9XG4gICAgLy8gQSBzbWFsbCBtYXJnaW4ga2VlcHMgdGhlIGZhcnRoZXN0IHJlY2VpdmVyIGluc2lkZSB0aGUgc2hhZG93IG1hcC5cbiAgICByZXR1cm4gTWF0aC5zcXJ0KGZhcnRoZXN0RGlzdGFuY2VTcXVhcmVkKSAqIDEuMDUgKyAwLjE7XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlcyB0aGUgcGVyLXNsb3QgZmFyIHBsYW5lcyBvZiB0aGUgcG9pbnQgbGlnaHQgc2hhZG93IG1hcHMgd2hlbiB0aGV5IGNoYW5nZS5cbiAgICogQ2FsbGluZyB0aGlzIGV2ZXJ5IGZyYW1lIGtlZXBzIHRoZSBhdXRvbWF0aWMgZmFyIHBsYW5lIGluIHN5bmMgd2l0aCBtb3ZpbmcgbGlnaHRzLFxuICAgKiBjYXN0ZXJzIGFuZCByZWNlaXZlcnMgd2l0aG91dCByZWJ1aWxkaW5nIHRoZSBzaGFkb3cgZXhwcmVzc2lvbnMuXG4gICAqXG4gICAqIEBwYXJhbSBlbnRpdGllcyAtIFRoZSBlbnRpdGllcyBpbiB0aGUgc2NlbmVcbiAgICogQHBhcmFtIGFkZGl0aW9uYWxNYXRlcmlhbHMgLSBNYXRlcmlhbHMgdGhhdCBhcmUgbm90IHJlYWNoZWQgdGhyb3VnaCB0aGUgZW50aXRpZXNcbiAgICogICAoZm9yIGV4YW1wbGUgdGhlIHJheW1hcmNoaW5nIG1hdGVyaWFsKVxuICAgKi9cbiAgcHVibGljIHVwZGF0ZVBvaW50TGlnaHRGYXJQbGFuZXMoZW50aXRpZXM6IElTY2VuZUdyYXBoRW50aXR5W10sIGFkZGl0aW9uYWxNYXRlcmlhbHM6IHJlYWRvbmx5IE1hdGVyaWFsW10gPSBbXSkge1xuICAgIGlmICh0aGlzLl9fZW5naW5lLmNvbmZpZy5tYXhMaWdodE51bWJlciA8PSAwKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IGxpZ2h0Q29tcG9uZW50cyA9IHRoaXMuX19lbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnRzV2l0aFR5cGUoTGlnaHRDb21wb25lbnQpIGFzIExpZ2h0Q29tcG9uZW50W107XG4gICAgY29uc3QgcG9pbnRMaWdodHMgPSBsaWdodENvbXBvbmVudHMuZmlsdGVyKFxuICAgICAgbGlnaHRDb21wb25lbnQgPT5cbiAgICAgICAgbGlnaHRDb21wb25lbnQudHlwZSA9PT0gTGlnaHRUeXBlLlBvaW50ICYmXG4gICAgICAgIGxpZ2h0Q29tcG9uZW50LmVuYWJsZSAmJlxuICAgICAgICBsaWdodENvbXBvbmVudC5jYXN0U2hhZG93ICYmXG4gICAgICAgIGxpZ2h0Q29tcG9uZW50Ll9zaGFkb3dTbG90ID49IDBcbiAgICApO1xuICAgIGlmIChwb2ludExpZ2h0cy5sZW5ndGggPT09IDApIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCBtYXhMaWdodE51bWJlciA9IHRoaXMuX19lbmdpbmUuY29uZmlnLm1heExpZ2h0TnVtYmVyO1xuICAgIGNvbnN0IG5ld0xpc3Q6IG51bWJlcltdID0gbmV3IEFycmF5KG1heExpZ2h0TnVtYmVyKS5maWxsKDEwMDApO1xuICAgIGZvciAoY29uc3QgbGlnaHRDb21wb25lbnQgb2YgcG9pbnRMaWdodHMpIHtcbiAgICAgIG5ld0xpc3RbbGlnaHRDb21wb25lbnQuX3NoYWRvd1Nsb3RdID0gdGhpcy5fX2dldFBvaW50TGlnaHRGYXJQbGFuZShsaWdodENvbXBvbmVudCwgZW50aXRpZXMpO1xuICAgIH1cblxuICAgIGxldCBjaGFuZ2VkID0gdGhpcy5fX3BvaW50TGlnaHRGYXJQbGFuZUxpc3QubGVuZ3RoICE9PSBtYXhMaWdodE51bWJlcjtcbiAgICBpZiAoIWNoYW5nZWQpIHtcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbWF4TGlnaHROdW1iZXI7IGkrKykge1xuICAgICAgICBpZiAoTWF0aC5hYnMobmV3TGlzdFtpXSAtIHRoaXMuX19wb2ludExpZ2h0RmFyUGxhbmVMaXN0W2ldKSA+IDFlLTQpIHtcbiAgICAgICAgICBjaGFuZ2VkID0gdHJ1ZTtcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgICBpZiAoIWNoYW5nZWQpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBmb3IgKGNvbnN0IGxpZ2h0Q29tcG9uZW50IG9mIHBvaW50TGlnaHRzKSB7XG4gICAgICBjb25zdCBzaGFkb3dTbG90ID0gbGlnaHRDb21wb25lbnQuX3NoYWRvd1Nsb3Q7XG4gICAgICB0aGlzLl9fcG9pbnRTaGFkb3dNYXAuc2V0RmFyUGxhbmUoc2hhZG93U2xvdCwgbmV3TGlzdFtzaGFkb3dTbG90XSk7XG4gICAgICAvLyBUaGUgU0RGIGNhc3RlciBtYXRlcmlhbHMgaG9sZCB0aGUgZmFyIHBsYW5lIHBlciBzbG90IGFzIGEgbWF0ZXJpYWwgcGFyYW1ldGVyLlxuICAgICAgdGhpcy5fX3JheW1hcmNoaW5nU2hhZG93UGFzc1Byb3ZpZGVyPy51cGRhdGVQb2ludExpZ2h0RmFyUGxhbmU/LihzaGFkb3dTbG90LCBuZXdMaXN0W3NoYWRvd1Nsb3RdKTtcbiAgICB9XG4gICAgdGhpcy5fX3BvaW50TGlnaHRGYXJQbGFuZUxpc3QgPSBuZXdMaXN0O1xuICAgIHRoaXMuX19zZXRQb2ludExpZ2h0RmFyUGxhbmVMaXN0KGVudGl0aWVzLCBuZXdMaXN0LCBhZGRpdGlvbmFsTWF0ZXJpYWxzKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBwZXItc2hhZG93LXNsb3QgZmFyIHBsYW5lcyBvZiB0aGUgcGFyYWJvbG9pZCBzaGFkb3cgbWFwcyBvbiBhbGwgZW50aXR5IG1hdGVyaWFscy5cbiAgICogQHBhcmFtIGVudGl0aWVzIC0gQXJyYXkgb2Ygc2NlbmUgZ3JhcGggZW50aXRpZXMgdG8gYXBwbHkgdGhlIGZhciBwbGFuZXMgdG9cbiAgICogQHBhcmFtIHBvaW50TGlnaHRGYXJQbGFuZUxpc3QgLSBGYXIgcGxhbmUgb2YgZWFjaCBzaGFkb3cgc2xvdCAoMTAwMCBmb3Igc2xvdHMgd2l0aG91dCBhIHBvaW50IGxpZ2h0KVxuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX3NldFBvaW50TGlnaHRGYXJQbGFuZUxpc3QoXG4gICAgZW50aXRpZXM6IElTY2VuZUdyYXBoRW50aXR5W10sXG4gICAgcG9pbnRMaWdodEZhclBsYW5lTGlzdDogbnVtYmVyW10sXG4gICAgYWRkaXRpb25hbE1hdGVyaWFsczogcmVhZG9ubHkgTWF0ZXJpYWxbXSA9IFtdXG4gICkge1xuICAgIC8vIHNldFBhcmFtZXRlcigpIGNvcGllcyB0aGUgdmFsdWVzIGludG8gZWFjaCBtYXRlcmlhbCwgc28gb25lIFZlY3Rvck4gY2FuIGJlIHNoYXJlZC5cbiAgICBjb25zdCBmYXJQbGFuZUxpc3QgPSBuZXcgVmVjdG9yTihuZXcgRmxvYXQzMkFycmF5KHBvaW50TGlnaHRGYXJQbGFuZUxpc3QpKTtcbiAgICBmb3IgKGNvbnN0IGVudGl0eSBvZiBlbnRpdGllcykge1xuICAgICAgY29uc3QgbWVzaENvbXBvbmVudCA9IGVudGl0eS50cnlUb0dldE1lc2goKTtcbiAgICAgIGlmIChtZXNoQ29tcG9uZW50ICE9IG51bGwgJiYgbWVzaENvbXBvbmVudC5tZXNoICE9IG51bGwpIHtcbiAgICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBtZXNoQ29tcG9uZW50Lm1lc2guZ2V0UHJpbWl0aXZlTnVtYmVyKCk7IGkrKykge1xuICAgICAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IG1lc2hDb21wb25lbnQubWVzaC5nZXRQcmltaXRpdmVBdChpKTtcbiAgICAgICAgICBwcmltaXRpdmUubWF0ZXJpYWwuc2V0UGFyYW1ldGVyKCdwb2ludExpZ2h0RmFyUGxhbmUnLCBmYXJQbGFuZUxpc3QpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICAgIGZvciAoY29uc3QgbWF0ZXJpYWwgb2YgYWRkaXRpb25hbE1hdGVyaWFscykge1xuICAgICAgbWF0ZXJpYWwuc2V0UGFyYW1ldGVyKCdwb2ludExpZ2h0RmFyUGxhbmUnLCBmYXJQbGFuZUxpc3QpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBGaXRzIHRoZSB6TmVhciBvZiB0aGUgc3BvdCBsaWdodCBzaGFkb3cgY2FtZXJhcyB0byB0aGUgc2NlbmUuXG4gICAqXG4gICAqIEEgcGVyc3BlY3RpdmUgc2hhZG93IG1hcCBzcGVuZHMgbW9zdCBvZiBpdHMgZGVwdGggcmFuZ2UgbmVhciB0aGUgZmFyIHBsYW5lLCB3aGljaCBtYWtlc1xuICAgKiB2YXJpYW5jZSBzaGFkb3cgbWFwcyBzaGFsbG93LiBTZXR0aW5nIHpOZWFyIGJlbG93IHRoZSBuZWFyZXN0IGNhc3RlciBtYWtlcyB0aGUgZGVwdGhcbiAgICogZGlzdHJpYnV0aW9uIG1vcmUgbGluZWFyLiBUaGUgdmFsdWUgaXMgbGltaXRlZCB0byA1JSBvZiB0aGUgbGlnaHQgcmFuZ2UgYW5kIHRvIDEuMCBzb1xuICAgKiB0aGF0IGl0IHN0YXlzIGNvbnNlcnZhdGl2ZS5cbiAgICpcbiAgICogQHBhcmFtIGVudGl0aWVzIC0gVGhlIGVudGl0aWVzIGluIHRoZSBzY2VuZVxuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX3VwZGF0ZVNwb3RMaWdodFNoYWRvd1pOZWFyKGVudGl0aWVzOiBJU2NlbmVHcmFwaEVudGl0eVtdKSB7XG4gICAgdXBkYXRlU3BvdExpZ2h0U2hhZG93Wk5lYXIodGhpcy5fX2VuZ2luZSwgZW50aXRpZXMpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGRlcHRoIGJpYXMgcHJvamVjdGlvbi12aWV3IG1hdHJpY2VzIGZvciBzaGFkb3cgbWFwcGluZyBvbiBhbGwgUEJSIG1hdGVyaWFscy5cbiAgICogQ2FsY3VsYXRlcyBhbmQgYXBwbGllcyBiaWFzIG1hdHJpY2VzIGZvciBkaXJlY3Rpb25hbCBhbmQgc3BvdCBsaWdodHMgdG8gcmVkdWNlIHNoYWRvdyBhY25lLlxuICAgKiBAcGFyYW0gZW50aXRpZXMgLSBBcnJheSBvZiBzY2VuZSBncmFwaCBlbnRpdGllcyB0byBhcHBseSB0aGUgYmlhcyBtYXRyaWNlcyB0b1xuICAgKi9cbiAgcHVibGljIHNldERlcHRoQmlhc1BWKGVudGl0aWVzOiBJU2NlbmVHcmFwaEVudGl0eVtdLCBhZGRpdGlvbmFsTWF0ZXJpYWxzOiByZWFkb25seSBNYXRlcmlhbFtdID0gW10pIHtcbiAgICAvLyBUaGUgbWF0ZXJpYWxzIGhhdmUgbm8gZGVwdGhCaWFzUFYgcGFyYW1ldGVyIHdoZW4gdGhlcmUgYXJlIG5vIHNoYWRvdyBzbG90cy5cbiAgICBpZiAodGhpcy5fX2VuZ2luZS5jb25maWcubWF4TGlnaHROdW1iZXIgPD0gMCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIC8vIEF1dG8tZml0IERpcmVjdGlvbmFsTGlnaHQgc2hhZG93IGNhbWVyYSB2b2x1bWUgdG8gY292ZXIgdGhlIHdob2xlIHNjZW5lLlxuICAgIC8vIE5vdGU6IFRoaXMgZG9lcyBub3QgbW92ZSB0aGUgbGlnaHQ7IGl0IG9ubHkgYWRqdXN0cyBzaGFkb3dBcmVhU2l6ZUZvckRpcmVjdGlvbmFsTGlnaHQgYW5kIHJhbmdlLlxuICAgIHRoaXMuX19kaXJlY3Rpb25hbEF1dG9GaXQudXBkYXRlKGVudGl0aWVzKTtcbiAgICB0aGlzLl9fdXBkYXRlU3BvdExpZ2h0U2hhZG93Wk5lYXIoZW50aXRpZXMpO1xuICAgIHRoaXMudXBkYXRlUG9pbnRMaWdodEZhclBsYW5lcyhlbnRpdGllcywgYWRkaXRpb25hbE1hdGVyaWFscyk7XG5cbiAgICAvLyBUaGlzIHJ1bnMgZXZlcnkgZnJhbWUsIHNvIHRoZSBhcnJheXMgYW5kIHRoZSBWZWN0b3JOIGFyZSByZXVzZWQuIHNldFBhcmFtZXRlcigpIGNvcGllcyB0aGVcbiAgICAvLyB2YWx1ZXMgaW50byB0aGUgbWF0ZXJpYWwncyBvd24gdmFyaWFibGUsIHNvIHNoYXJpbmcgb25lIFZlY3Rvck4gYmV0d2VlbiBtYXRlcmlhbHMgaXMgc2FmZS5cbiAgICAvLyBUaGUgbWF0cmljZXMgYXJlIGNvbXB1dGVkIGludG8gYSBzY3JhdGNoIGJ1ZmZlciBmaXJzdCBzbyB0aGF0IGEgY2hhbmdlIGNhbiBiZSBkZXRlY3RlZC5cbiAgICBjb25zdCBhcnJheUxlbmd0aCA9IHRoaXMuX19lbmdpbmUuY29uZmlnLm1heExpZ2h0TnVtYmVyICogMTY7XG4gICAgbGV0IGZsb2F0MzJBcnJheSA9IHRoaXMuX19kZXB0aEJpYXNQVkFycmF5O1xuICAgIGxldCBkZXB0aEJpYXNQViA9IHRoaXMuX19kZXB0aEJpYXNQVjtcbiAgICBsZXQgc2NyYXRjaCA9IHRoaXMuX19kZXB0aEJpYXNQVlNjcmF0Y2g7XG4gICAgaWYgKGZsb2F0MzJBcnJheSA9PSBudWxsIHx8IGRlcHRoQmlhc1BWID09IG51bGwgfHwgc2NyYXRjaCA9PSBudWxsIHx8IGZsb2F0MzJBcnJheS5sZW5ndGggIT09IGFycmF5TGVuZ3RoKSB7XG4gICAgICBmbG9hdDMyQXJyYXkgPSBuZXcgRmxvYXQzMkFycmF5KGFycmF5TGVuZ3RoKTtcbiAgICAgIGRlcHRoQmlhc1BWID0gbmV3IFZlY3Rvck4oZmxvYXQzMkFycmF5KTtcbiAgICAgIHNjcmF0Y2ggPSBuZXcgRmxvYXQzMkFycmF5KGFycmF5TGVuZ3RoKTtcbiAgICAgIHRoaXMuX19kZXB0aEJpYXNQVkFycmF5ID0gZmxvYXQzMkFycmF5O1xuICAgICAgdGhpcy5fX2RlcHRoQmlhc1BWID0gZGVwdGhCaWFzUFY7XG4gICAgICB0aGlzLl9fZGVwdGhCaWFzUFZTY3JhdGNoID0gc2NyYXRjaDtcbiAgICAgIHRoaXMuX19kZXB0aEJpYXNQVlZlcnNpb24rKztcbiAgICB9IGVsc2Uge1xuICAgICAgc2NyYXRjaC5maWxsKDApO1xuICAgIH1cblxuICAgIC8vIEl0ZXJhdGUgdGhlIGludGVybmFsIGNvbXBvbmVudCBhcnJheSBpbnN0ZWFkIG9mIGdldENvbXBvbmVudHNXaXRoVHlwZSgpLCB3aGljaCBhbGxvY2F0ZXMgYVxuICAgIC8vIGZpbHRlcmVkIGNvcHkuIFRoZSBtYXRyaXggb2YgYSBsaWdodCBpcyBzdG9yZWQgYXQgaXRzIHNoYWRvdyBzbG90LlxuICAgIGNvbnN0IGxpZ2h0Q29tcG9uZW50cyA9IHRoaXMuX19lbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5fZ2V0Q29tcG9uZW50cyhMaWdodENvbXBvbmVudCkgYXNcbiAgICAgIHwgKExpZ2h0Q29tcG9uZW50IHwgdW5kZWZpbmVkKVtdXG4gICAgICB8IHVuZGVmaW5lZDtcbiAgICBpZiAobGlnaHRDb21wb25lbnRzICE9IG51bGwpIHtcbiAgICAgIGNvbnN0IG1heExpZ2h0TnVtYmVyID0gdGhpcy5fX2VuZ2luZS5jb25maWcubWF4TGlnaHROdW1iZXI7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IGxpZ2h0Q29tcG9uZW50cy5sZW5ndGg7IGkrKykge1xuICAgICAgICBjb25zdCBsaWdodENvbXBvbmVudCA9IGxpZ2h0Q29tcG9uZW50c1tpXTtcbiAgICAgICAgaWYgKGxpZ2h0Q29tcG9uZW50ID09IG51bGwpIHtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgICBjb25zdCBzaGFkb3dTbG90ID0gbGlnaHRDb21wb25lbnQuX3NoYWRvd1Nsb3Q7XG4gICAgICAgIGlmIChzaGFkb3dTbG90IDwgMCB8fCBzaGFkb3dTbG90ID49IG1heExpZ2h0TnVtYmVyKSB7XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cbiAgICAgICAgaWYgKGxpZ2h0Q29tcG9uZW50LnR5cGUgPT09IExpZ2h0VHlwZS5EaXJlY3Rpb25hbCB8fCBsaWdodENvbXBvbmVudC50eXBlID09PSBMaWdodFR5cGUuU3BvdCkge1xuICAgICAgICAgIGNvbnN0IGxpZ2h0RW50aXR5ID0gbGlnaHRDb21wb25lbnQuZW50aXR5IGFzIElTY2VuZUdyYXBoRW50aXR5ICYgSUxpZ2h0RW50aXR5TWV0aG9kcyAmIElDYW1lcmFFbnRpdHlNZXRob2RzO1xuICAgICAgICAgIGNvbnN0IGNhbWVyYUNvbXBvbmVudCA9IGxpZ2h0RW50aXR5LnRyeVRvR2V0Q2FtZXJhKCk7XG4gICAgICAgICAgaWYgKGNhbWVyYUNvbXBvbmVudCAhPSBudWxsKSB7XG4gICAgICAgICAgICBjb25zdCBiaWFzVmlld1Byb2plY3Rpb25NYXRyaXggPSBjYW1lcmFDb21wb25lbnQuYmlhc1ZpZXdQcm9qZWN0aW9uTWF0cml4O1xuICAgICAgICAgICAgc2NyYXRjaC5zZXQoYmlhc1ZpZXdQcm9qZWN0aW9uTWF0cml4Ll92LCBzaGFkb3dTbG90ICogMTYpO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cblxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgYXJyYXlMZW5ndGg7IGkrKykge1xuICAgICAgaWYgKHNjcmF0Y2hbaV0gIT09IGZsb2F0MzJBcnJheVtpXSkge1xuICAgICAgICBmbG9hdDMyQXJyYXkuc2V0KHNjcmF0Y2gpO1xuICAgICAgICB0aGlzLl9fZGVwdGhCaWFzUFZWZXJzaW9uKys7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIFdyaXRpbmcgdGhlIHBhcmFtZXRlciBjb3N0cyBhIGNvbXBhcmlzb24gb2YgbWF4TGlnaHROdW1iZXIgKiAxNiBmbG9hdHMgcGVyIG1hdGVyaWFsLCB3aGljaFxuICAgIC8vIGRvbWluYXRlcyB0aGUgZnJhbWUgaW4gc2NlbmVzIHdpdGggdGhvdXNhbmRzIG9mIG1hdGVyaWFscy4gRWFjaCBtYXRlcmlhbCBpcyB3cml0dGVuIG9ubHlcbiAgICAvLyB3aGVuIHRoZSBtYXRyaWNlcyBjaGFuZ2VkIG9yIHdoZW4gdGhlIG1hdGVyaWFsIGhhcyBub3QgcmVjZWl2ZWQgdGhlIGN1cnJlbnQgdmFsdWVzIHlldFxuICAgIC8vIChlLmcuIGEgbmV3bHkgY3JlYXRlZCBvciBuZXdseSBhc3NpZ25lZCBtYXRlcmlhbCkuXG4gICAgY29uc3QgdmVyc2lvbiA9IHRoaXMuX19kZXB0aEJpYXNQVlZlcnNpb247XG4gICAgY29uc3QgdmVyc2lvbk9mTWF0ZXJpYWxzID0gdGhpcy5fX2RlcHRoQmlhc1BWVmVyc2lvbk9mTWF0ZXJpYWxzO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgZW50aXRpZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IG1lc2hDb21wb25lbnQgPSBlbnRpdGllc1tpXS50cnlUb0dldE1lc2goKTtcbiAgICAgIGNvbnN0IG1lc2ggPSBtZXNoQ29tcG9uZW50Py5tZXNoO1xuICAgICAgaWYgKG1lc2ggIT0gbnVsbCkge1xuICAgICAgICBjb25zdCBwcmltaXRpdmVOdW1iZXIgPSBtZXNoLmdldFByaW1pdGl2ZU51bWJlcigpO1xuICAgICAgICBmb3IgKGxldCBqID0gMDsgaiA8IHByaW1pdGl2ZU51bWJlcjsgaisrKSB7XG4gICAgICAgICAgY29uc3QgbWF0ZXJpYWw6IE1hdGVyaWFsID0gbWVzaC5nZXRQcmltaXRpdmVBdChqKS5tYXRlcmlhbDtcbiAgICAgICAgICBjb25zdCBtYXRlcmlhbFVpZCA9IG1hdGVyaWFsLm1hdGVyaWFsVUlEO1xuICAgICAgICAgIGlmICh2ZXJzaW9uT2ZNYXRlcmlhbHNbbWF0ZXJpYWxVaWRdID09PSB2ZXJzaW9uKSB7XG4gICAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgICB9XG4gICAgICAgICAgbWF0ZXJpYWwuc2V0UGFyYW1ldGVyKCdkZXB0aEJpYXNQVicsIGRlcHRoQmlhc1BWKTtcbiAgICAgICAgICAvLyBNYXRlcmlhbHMgd2l0aG91dCB0aGUgcGFyYW1ldGVyIGFyZSBsZWZ0IHVubWFya2VkOiBtYXRlcmlhbCBmaWVsZHMgYXJlIGZpeGVkIGF0XG4gICAgICAgICAgLy8gY3JlYXRpb24sIHNvIHRoaXMgb25seSByZS1jaGVja3MgYSBjaGVhcCBtYXAgbG9va3VwIGZvciB0aGVtLlxuICAgICAgICAgIGlmIChtYXRlcmlhbC5fYWxsRmllbGRzSW5mby5oYXMoJ2RlcHRoQmlhc1BWJykpIHtcbiAgICAgICAgICAgIHZlcnNpb25PZk1hdGVyaWFsc1ttYXRlcmlhbFVpZF0gPSB2ZXJzaW9uO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgICBmb3IgKGNvbnN0IG1hdGVyaWFsIG9mIGFkZGl0aW9uYWxNYXRlcmlhbHMpIHtcbiAgICAgIGNvbnN0IG1hdGVyaWFsVWlkID0gbWF0ZXJpYWwubWF0ZXJpYWxVSUQ7XG4gICAgICBpZiAodmVyc2lvbk9mTWF0ZXJpYWxzW21hdGVyaWFsVWlkXSA9PT0gdmVyc2lvbikge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIG1hdGVyaWFsLnNldFBhcmFtZXRlcignZGVwdGhCaWFzUFYnLCBkZXB0aEJpYXNQVik7XG4gICAgICBpZiAobWF0ZXJpYWwuX2FsbEZpZWxkc0luZm8uaGFzKCdkZXB0aEJpYXNQVicpKSB7XG4gICAgICAgIHZlcnNpb25PZk1hdGVyaWFsc1ttYXRlcmlhbFVpZF0gPSB2ZXJzaW9uO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBBcHBsaWVzIHRoZSBsYXN0IGNvbXB1dGVkIHNoYWRvdyBzdGF0ZSAoc2hhZG93IG1hcHMsIGluZGV4IGxpc3QgYW5kIGJpYXMgbWF0cmljZXMpXG4gICAqIHRvIG1hdGVyaWFscyB0aGF0IGFyZSBhc3NpZ25lZCBhZnRlciBnZXRFeHByZXNzaW9ucygpIHJhbiwgZm9yIGV4YW1wbGUgdGhlXG4gICAqIHJheW1hcmNoaW5nIG1hdGVyaWFsIG9mIHRoZSBidWZmZXItbGVzcyBmdWxsLXNjcmVlbiBwYXNzLlxuICAgKi9cbiAgcHVibGljIGFwcGx5U2hhZG93UGFyYW1ldGVyc1RvTWF0ZXJpYWxzKG1hdGVyaWFsczogcmVhZG9ubHkgTWF0ZXJpYWxbXSkge1xuICAgIGlmICh0aGlzLl9fZW5naW5lLmNvbmZpZy5tYXhMaWdodE51bWJlciA8PSAwKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IGluZGV4TGlzdCA9IG5ldyBWZWN0b3JOKFxuICAgICAgbmV3IEludDMyQXJyYXkoXG4gICAgICAgIHRoaXMuX19kZXB0aFRleHR1cmVJbmRleExpc3QubGVuZ3RoID4gMFxuICAgICAgICAgID8gdGhpcy5fX2RlcHRoVGV4dHVyZUluZGV4TGlzdFxuICAgICAgICAgIDogbmV3IEFycmF5KHRoaXMuX19lbmdpbmUuY29uZmlnLm1heExpZ2h0TnVtYmVyKS5maWxsKC0xKVxuICAgICAgKVxuICAgICk7XG4gICAgY29uc3QgZmFyUGxhbmVMaXN0ID0gbmV3IFZlY3Rvck4oXG4gICAgICBuZXcgRmxvYXQzMkFycmF5KFxuICAgICAgICB0aGlzLl9fcG9pbnRMaWdodEZhclBsYW5lTGlzdC5sZW5ndGggPiAwXG4gICAgICAgICAgPyB0aGlzLl9fcG9pbnRMaWdodEZhclBsYW5lTGlzdFxuICAgICAgICAgIDogbmV3IEFycmF5KHRoaXMuX19lbmdpbmUuY29uZmlnLm1heExpZ2h0TnVtYmVyKS5maWxsKDEwMDApXG4gICAgICApXG4gICAgKTtcbiAgICBmb3IgKGNvbnN0IG1hdGVyaWFsIG9mIG1hdGVyaWFscykge1xuICAgICAgbWF0ZXJpYWwuc2V0UGFyYW1ldGVyKCdkZXB0aFRleHR1cmVJbmRleExpc3QnLCBpbmRleExpc3QpO1xuICAgICAgbWF0ZXJpYWwuc2V0UGFyYW1ldGVyKCdwb2ludExpZ2h0RmFyUGxhbmUnLCBmYXJQbGFuZUxpc3QpO1xuICAgICAgaWYgKHRoaXMuX19kaXJlY3Rpb25hbFNoYWRvd01hcCAhPSBudWxsKSB7XG4gICAgICAgIG1hdGVyaWFsLnNldFRleHR1cmVQYXJhbWV0ZXIoXG4gICAgICAgICAgJ2RlcHRoVGV4dHVyZScsXG4gICAgICAgICAgdGhpcy5fX2RpcmVjdGlvbmFsU2hhZG93TWFwLnRleHR1cmUsXG4gICAgICAgICAgdGhpcy5fX2RpcmVjdGlvbmFsU2hhZG93TWFwLnNhbXBsZXJcbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICAgIGlmICh0aGlzLl9fcGFyYWJvbG9pZFNoYWRvd01hcCAhPSBudWxsKSB7XG4gICAgICAgIG1hdGVyaWFsLnNldFRleHR1cmVQYXJhbWV0ZXIoXG4gICAgICAgICAgJ3BhcmFib2xvaWREZXB0aFRleHR1cmUnLFxuICAgICAgICAgIHRoaXMuX19wYXJhYm9sb2lkU2hhZG93TWFwLnRleHR1cmUsXG4gICAgICAgICAgdGhpcy5fX3BhcmFib2xvaWRTaGFkb3dNYXAuc2FtcGxlclxuICAgICAgICApO1xuICAgICAgICBtYXRlcmlhbC5zZXRQYXJhbWV0ZXIoJ3BvaW50TGlnaHRTaGFkb3dNYXBVdlNjYWxlJywgMC45Myk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFJlc2V0cyB0aGUgZGlyZWN0aW9uYWwvc3BvdCBzaGFkb3cgdm9sdW1lIGZpdHRpbmcgY2FjaGUsIHNvIHRoZSBuZXh0IGZyYW1lIHJlY29tcHV0ZXNcbiAgICogdGhlIHZvbHVtZSAoaW5jbHVkaW5nIHRoZSBTREYgYm91bmRzKS5cbiAgICovXG4gIHB1YmxpYyBpbnZhbGlkYXRlU2hhZG93Vm9sdW1lRml0dGluZygpIHtcbiAgICB0aGlzLl9fZGlyZWN0aW9uYWxBdXRvRml0LmludmFsaWRhdGUoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhlIGxpZ2h0IGNvbmZpZ3VyYXRpb24gaGFzIGNoYW5nZWQgc2luY2UgdGhlIGxhc3QgdXBkYXRlLlxuICAgKiBDb21wYXJlcyB0aGUgY3VycmVudCBsaWdodCB0eXBlcywgZW5hYmxlIHN0YXRlcywgYW5kIHNoYWRvdyBjYXN0aW5nIHN0YXRlcyB3aXRoIGNhY2hlZCB2YWx1ZXMuXG4gICAqIEFsc28gcmV0dXJucyB0cnVlIGlmIGEgbWFudWFsIHJlZnJlc2ggd2FzIHJlcXVlc3RlZCB2aWEgc2V0TmVlZHNSZWZyZXNoKCkuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgYW55IGxpZ2h0IGhhcyBjaGFuZ2VkIGl0cyB0eXBlLCBlbmFibGUgc3RhdGUsIG9yIHNoYWRvdyBjYXN0aW5nIHN0YXRlOyBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIHB1YmxpYyBpc0xpZ2h0Q2hhbmdlZCgpIHtcbiAgICBpZiAodGhpcy5fX25lZWRzUmVmcmVzaCkge1xuICAgICAgdGhpcy5fX25lZWRzUmVmcmVzaCA9IGZhbHNlO1xuICAgICAgcmV0dXJuIHRydWU7XG4gICAgfVxuXG4gICAgY29uc3QgbGlnaHRDb21wb25lbnRzID0gdGhpcy5fX2VuZ2luZS5jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudHNXaXRoVHlwZShMaWdodENvbXBvbmVudCkgYXMgTGlnaHRDb21wb25lbnRbXTtcblxuICAgIGlmICh0aGlzLl9fbGlnaHRUeXBlcy5sZW5ndGggIT09IGxpZ2h0Q29tcG9uZW50cy5sZW5ndGgpIHtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cblxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbGlnaHRDb21wb25lbnRzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBsaWdodENvbXBvbmVudCA9IGxpZ2h0Q29tcG9uZW50c1tpXTtcbiAgICAgIGlmIChcbiAgICAgICAgdGhpcy5fX2xpZ2h0VHlwZXNbaV0gIT09IGxpZ2h0Q29tcG9uZW50LnR5cGUgfHxcbiAgICAgICAgdGhpcy5fX2xpZ2h0RW5hYmxlc1tpXSAhPT0gbGlnaHRDb21wb25lbnQuZW5hYmxlIHx8XG4gICAgICAgIHRoaXMuX19saWdodENhc3RTaGFkb3dzW2ldICE9PSBsaWdodENvbXBvbmVudC5jYXN0U2hhZG93IHx8XG4gICAgICAgIHRoaXMuX19saWdodFNpZHNbaV0gIT09IGxpZ2h0Q29tcG9uZW50LmNvbXBvbmVudFNJRFxuICAgICAgKSB7XG4gICAgICAgIHJldHVybiB0cnVlO1xuICAgICAgfVxuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICAvKipcbiAgICogUmVxdWVzdHMgYSByZWZyZXNoIG9mIHNoYWRvdyBleHByZXNzaW9ucyBvbiB0aGUgbmV4dCBmcmFtZS5cbiAgICogVGhpcyBpcyB1c2VmdWwgd2hlbiBtYXRlcmlhbHMgd2l0aCBzaGFkb3cgc3VwcG9ydCBoYXZlIGJlZW4gY2hhbmdlZCBvciBhZGRlZC5cbiAgICovXG4gIHB1YmxpYyBzZXROZWVkc1JlZnJlc2goKSB7XG4gICAgdGhpcy5fX25lZWRzUmVmcmVzaCA9IHRydWU7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFFQSxTQUFTLHNCQUFzQjtBQUMvQixTQUFTLDRCQUE0QjtBQUNyQyxTQUFTLHFCQUFxQjtBQUM5QixTQUFTLGlCQUFxQztBQUM5QyxTQUFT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QUFBQSxJQUNUO0FBRUEsYUFBUyxJQUFJLEdBQUcsSUFBSSxnQkFBZ0IsUUFBUSxLQUFLO0FBQy9DLFlBQU0saUJBQWlCLGdCQUFnQixDQUFDO0FBQ3hDLFVBQ0UsS0FBS0EsR0FBYSxDQUFDLE1BQU0sZUFBZSxRQUN4QyxLQUFLQyxHQUFlLENBQUMsTUFBTSxlQUFlLFVBQzFDLEtBQUtDLEdBQW1CLENBQUMsTUFBTSxlQUFlLGNBQzlDLEtBQUtDLEdBQVksQ0FBQyxNQUFNLGVBQWUsY0FDdkM7QUFDQSxlQUFPO0FBQUEsTUFDVDtBQUFBLElBQ0Y7QUFDQSxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNTyxrQkFBa0I7QUFDdkIsU0FBS0ksS0FBaUI7QUFBQSxFQUN4QjtBQUNGOyIsCiAgIm5hbWVzIjogWyJfX2xpZ2h0VHlwZXMiLCAiX19saWdodEVuYWJsZXMiLCAiX19saWdodENhc3RTaGFkb3dzIiwgIl9fbGlnaHRTaWRzIiwgIl9faXNTaGFkb3dTbG90U2hvcnRhZ2VXYXJuZWQiLCAiX19kZXB0aEJpYXNQVlZlcnNpb24iLCAiX19kZXB0aEJpYXNQVlZlcnNpb25PZk1hdGVyaWFscyIsICJfX25lZWRzUmVmcmVzaCIsICJfX2RlcHRoVGV4dHVyZUluZGV4TGlzdCIsICJfX3BvaW50TGlnaHRGYXJQbGFuZUxpc3QiLCAiX19lbmdpbmUiLCAiX19kaXJlY3Rpb25hbEF1dG9GaXQiLCAiX19zaGFkb3dNYXAiLCAiX19wb2ludFNoYWRvd01hcCIsICJfX2dhdXNzaWFuQmx1ciIsICJfX3NoYWRvd01hcEFycmF5RnJhbWVidWZmZXIiLCAiX19wb2ludFNoYWRvd01hcEFycmF5RnJhbWVidWZmZXIiLCAiX19yYXltYXJjaGluZ1NoYWRvd1Bhc3NQcm92aWRlciIsICJfX3VwZGF0ZVNwb3RMaWdodFNoYWRvd1pOZWFyIiwgIl9fYXNzaWduU2hhZG93U2xvdHMiLCAiX19nZXRQb2ludExpZ2h0RmFyUGxhbmUiLCAiX19zZXRQYXJhYm9sb2lkQmx1cnJlZFNoYWRvd01hcCIsICJfX3NldEJsdXJyZWRTaGFkb3dNYXAiLCAiX19zZXREZXB0aFRleHR1cmVJbmRleExpc3QiLCAiX19zZXRQb2ludExpZ2h0RmFyUGxhbmVMaXN0IiwgIl9fZGlyZWN0aW9uYWxTaGFkb3dNYXAiLCAiX19wYXJhYm9sb2lkU2hhZG93TWFwIiwgIl9fZ2V0U2NlbmVGYXJQbGFuZUZvclBvaW50TGlnaHQiLCAiX19kZXB0aEJpYXNQVkFycmF5IiwgIl9fZGVwdGhCaWFzUFYiLCAiX19kZXB0aEJpYXNQVlNjcmF0Y2giXQp9Cg==
