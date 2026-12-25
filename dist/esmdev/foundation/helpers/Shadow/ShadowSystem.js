// src/foundation/helpers/Shadow/ShadowSystem.ts
import { LightComponent } from "../../components/Light/LightComponent.js";
import { RaymarchingComponent } from "../../components/Raymarching/RaymarchingComponent.js";
import { ComponentType } from "../../definitions/ComponentType.js";
import { LightType } from "../../definitions/LightType.js";
import { PixelFormat } from "../../definitions/PixelFormat.js";
import { TextureFormat } from "../../definitions/TextureFormat.js";
import { TextureParameter } from "../../definitions/TextureParameter.js";
import { setParamByName } from "../../materials/schema/defineMaterialType.js";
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
    this.Uo = [];
    this._o = [];
    this.$o = [];
    this.ap = [];
    this.fp = false;
    /** Incremented whenever the content of the depth bias matrices changes. */
    this.Vo = 0;
    /** `__depthBiasPVVersion` last written to each material, indexed by material UID. */
    this.jp = [];
    this.bp = false;
    /** Last shadow state, so a material assigned later (e.g. the raymarching material) can receive it. */
    this.cp = [];
    /** Far plane of the paraboloid shadow map of each shadow slot (indexed by slot). */
    this.So = [];
    this.c = engine;
    this.Wo = new ShadowDirectionalAutoFit(engine);
    this.To = new ShadowMap(engine);
    this.Ro = new PointShadowMap(engine);
    this.Zo = new GaussianBlur(engine);
    const [shadowMapArrayFramebuffer, _shadowMapArrayRenderTargetTexture] = RenderableHelper.createFrameBufferTextureArray(engine, {
      width: shadowMapSize,
      height: shadowMapSize,
      arrayLength: engine.config.maxLightNumberOrOne,
      level: 0,
      internalFormat: TextureFormat.RG16F,
      format: PixelFormat.RG,
      type: ComponentType.Float
    });
    this.dp = shadowMapArrayFramebuffer;
    const [pointShadowMapArrayFramebuffer, _pointShadowMapArrayRenderTargetTexture] = RenderableHelper.createFrameBufferTextureArray(engine, {
      width: shadowMapSize,
      height: shadowMapSize,
      arrayLength: engine.config.maxLightNumberOrOne,
      level: 0,
      internalFormat: TextureFormat.RGBA16F,
      format: PixelFormat.RGBA,
      type: ComponentType.Float
    });
    this.ep = pointShadowMapArrayFramebuffer;
  }
  /**
   * Generates rendering expressions for shadow mapping based on the provided entities and active lights.
   * Creates shadow map render passes for each shadow-casting light and applies Gaussian blur post-processing.
   * @param entities - Array of scene graph entities to be rendered for shadow mapping
   * @returns Array of Expression objects containing the shadow mapping render passes
   */
  getExpressions(entities, additionalMaterials = [], raymarchingShadowPassProvider) {
    var _a, _b, _c, _d;
    this.kp = raymarchingShadowPassProvider;
    if (this.c.config.maxLightNumber <= 0) {
      return [];
    }
    this.Wo.update(entities);
    this.lp(entities);
    const shadowCasters = entities.filter(isShadowCaster);
    const expressions = [];
    const depthTextureIndexList = new Array(this.c.config.maxLightNumber).fill(-1);
    const pointLightFarPlaneList = new Array(this.c.config.maxLightNumber).fill(1e3);
    let depthTextureCount = 0;
    let pointDepthTextureCount = 0;
    const lightComponents = this.c.componentRepository.getComponentsWithType(LightComponent);
    this.Uo.length = lightComponents.length;
    this._o.length = lightComponents.length;
    this.$o.length = lightComponents.length;
    this.ap.length = lightComponents.length;
    this.pp(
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
      this.Uo[i] = lightComponent.type;
      this._o[i] = lightComponent.enable;
      this.$o[i] = lightComponent.castShadow;
      this.ap[i] = lightComponent.componentSID;
      const shadowSlot = lightComponent._shadowSlot;
      if (shadowSlot < 0) {
        continue;
      }
      if (lightComponent.type === LightType.Point) {
        const farPlane = this.mp(lightComponent, entities);
        const shadowMapExpression = new Expression();
        const pointShadowMapRenderPasses = this.Ro.getRenderPasses(
          shadowCasters,
          lightComponent.entity,
          shadowSlot,
          farPlane
        );
        const frontCasterPasses = (_b = raymarchingShadowPassProvider == null ? void 0 : raymarchingShadowPassProvider.createPasses({
          lightComponent,
          lightEntity: lightComponent.entity,
          framebuffer: this.Ro.getShadowMomentFramebuffer(),
          kind: "paraboloidFront",
          shadowSlot,
          farPlane
        })) != null ? _b : [];
        const backCasterPasses = (_c = raymarchingShadowPassProvider == null ? void 0 : raymarchingShadowPassProvider.createPasses({
          lightComponent,
          lightEntity: lightComponent.entity,
          framebuffer: this.Ro.getShadowMomentFramebuffer(),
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
        } = this.Zo.createGaussianBlurExpression({
          textureToBlur: this.Ro.getShadowMomentFramebuffer().getColorAttachedRenderTargetTexture(0),
          parameters: {
            blurPassLevel: 3,
            gaussianKernelSize: 5,
            gaussianVariance: 5,
            synthesizeCoefficient: [1 / 4, 1 / 4, 1 / 4, 1 / 4, 1 / 4, 1 / 4],
            isReduceBuffer: true,
            textureFormat: TextureFormat.RGBA16F,
            outputFrameBuffer: this.ep,
            outputFrameBufferLayerIndex: pointDepthTextureCount
          }
        });
        this.qp(blurredRenderTargetPointLight, entities, additionalMaterials);
        expressions.push(blurExpressionPointLight);
        depthTextureIndexList[shadowSlot] = pointDepthTextureCount;
        pointLightFarPlaneList[shadowSlot] = farPlane;
        pointDepthTextureCount++;
      } else if (lightComponent.type === LightType.Spot || lightComponent.type === LightType.Directional) {
        const shadowMapExpression = new Expression();
        const shadowMapRenderPasses = this.To.getRenderPasses(
          shadowCasters,
          lightComponent.entity
        );
        const casterPasses = (_d = raymarchingShadowPassProvider == null ? void 0 : raymarchingShadowPassProvider.createPasses({
          lightComponent,
          lightEntity: lightComponent.entity,
          framebuffer: this.To.getShadowMomentFramebuffer(),
          kind: "regular",
          shadowSlot
        })) != null ? _d : [];
        shadowMapExpression.addRenderPasses([...shadowMapRenderPasses, ...casterPasses]);
        expressions.push(shadowMapExpression);
        const {
          blurExpression: blurExpressionSpotLight,
          blurredRenderTarget: blurredRenderTargetSpotLight,
          renderPassesBlurred: _renderPassesBlurredSpotLight
        } = this.Zo.createGaussianBlurExpression({
          textureToBlur: this.To.getShadowMomentFramebuffer().getColorAttachedRenderTargetTexture(0),
          parameters: {
            blurPassLevel: 3,
            gaussianKernelSize: 5,
            gaussianVariance: 5,
            synthesizeCoefficient: [1 / 4, 1 / 4, 1 / 4, 1 / 4, 1 / 4, 1 / 4],
            isReduceBuffer: true,
            textureFormat: TextureFormat.RG16F,
            outputFrameBuffer: this.dp,
            outputFrameBufferLayerIndex: depthTextureCount
          }
        });
        this.rp(blurredRenderTargetSpotLight, entities, additionalMaterials);
        expressions.push(blurExpressionSpotLight);
        depthTextureIndexList[shadowSlot] = depthTextureCount;
        depthTextureCount++;
      }
    }
    this.cp = depthTextureIndexList;
    this.sp(entities, depthTextureIndexList, additionalMaterials);
    this.So = pointLightFarPlaneList;
    this.np(entities, pointLightFarPlaneList, additionalMaterials);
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
  pp(lightComponents, hasShadowCasters) {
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
        if (!this.fp) {
          Logger.default.warn(
            `ShadowSystem: More than Config.maxLightNumber (${maxLightNumber}) lights cast shadows. The other lights do not cast shadows.`
          );
          this.fp = true;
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
  rp(blurredRenderTarget, entities, additionalMaterials = []) {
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
          setParamByName(primitive.material, "depthTexture", { texture: blurredRenderTarget, sampler });
        }
      }
    }
    for (const material of additionalMaterials) {
      setParamByName(material, "depthTexture", { texture: blurredRenderTarget, sampler });
    }
    this.Xo = { texture: blurredRenderTarget, sampler };
  }
  /**
   * Sets the blurred paraboloid shadow map texture for point lights on all entity materials.
   * Creates a linear sampler and assigns the shadow map texture to the 'paraboloidDepthTexture' parameter.
   * Also sets the UV scale parameter for point light shadow mapping.
   * @param blurredRenderTarget - The blurred paraboloid shadow map render target texture
   * @param entities - Array of scene graph entities to apply the shadow map to
   * @private
   */
  qp(blurredRenderTarget, entities, additionalMaterials = []) {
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
          setParamByName(primitive.material, "paraboloidDepthTexture", {
            texture: blurredRenderTarget,
            sampler
          });
          setParamByName(primitive.material, "pointLightShadowMapUvScale", 0.93);
        }
      }
    }
    for (const material of additionalMaterials) {
      setParamByName(material, "paraboloidDepthTexture", { texture: blurredRenderTarget, sampler });
      setParamByName(material, "pointLightShadowMapUvScale", 0.93);
    }
    this.Yo = { texture: blurredRenderTarget, sampler };
  }
  /**
   * Sets the depth texture index list parameter on all entity materials.
   * This parameter maps each light to its corresponding shadow map texture index.
   * @param entities - Array of scene graph entities to apply the index list to
   * @param depthTextureIndexList - Array of indices mapping lights to shadow map textures (-1 for no shadow)
   * @private
   */
  sp(entities, depthTextureIndexList, additionalMaterials = []) {
    const indexList = new VectorN(new Int32Array(depthTextureIndexList));
    for (const entity of entities) {
      const meshComponent = entity.tryToGetMesh();
      if (meshComponent != null && meshComponent.mesh != null) {
        for (let i = 0; i < meshComponent.mesh.getPrimitiveNumber(); i++) {
          const primitive = meshComponent.mesh.getPrimitiveAt(i);
          setParamByName(primitive.material, "depthTextureIndexList", indexList);
        }
      }
    }
    for (const material of additionalMaterials) {
      setParamByName(material, "depthTextureIndexList", indexList);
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
  mp(lightComponent, entities) {
    const explicitFarPlane = lightComponent.pointLightShadowFarPlane;
    if (explicitFarPlane > 0) {
      return explicitFarPlane;
    }
    if (lightComponent.range > 0) {
      return lightComponent.range;
    }
    const sceneFarPlane = this.tp(lightComponent, entities);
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
  tp(lightComponent, entities) {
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
      newList[lightComponent._shadowSlot] = this.mp(lightComponent, entities);
    }
    let changed = this.So.length !== maxLightNumber;
    if (!changed) {
      for (let i = 0; i < maxLightNumber; i++) {
        if (Math.abs(newList[i] - this.So[i]) > 1e-4) {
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
      this.Ro.setFarPlane(shadowSlot, newList[shadowSlot]);
      (_b = (_a = this.kp) == null ? void 0 : _a.updatePointLightFarPlane) == null ? void 0 : _b.call(_a, shadowSlot, newList[shadowSlot]);
    }
    this.So = newList;
    this.np(entities, newList, additionalMaterials);
  }
  /**
   * Sets the per-shadow-slot far planes of the paraboloid shadow maps on all entity materials.
   * @param entities - Array of scene graph entities to apply the far planes to
   * @param pointLightFarPlaneList - Far plane of each shadow slot (1000 for slots without a point light)
   * @private
   */
  np(entities, pointLightFarPlaneList, additionalMaterials = []) {
    const farPlaneList = new VectorN(new Float32Array(pointLightFarPlaneList));
    for (const entity of entities) {
      const meshComponent = entity.tryToGetMesh();
      if (meshComponent != null && meshComponent.mesh != null) {
        for (let i = 0; i < meshComponent.mesh.getPrimitiveNumber(); i++) {
          const primitive = meshComponent.mesh.getPrimitiveAt(i);
          setParamByName(primitive.material, "pointLightFarPlane", farPlaneList);
        }
      }
    }
    for (const material of additionalMaterials) {
      setParamByName(material, "pointLightFarPlane", farPlaneList);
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
  lp(entities) {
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
    this.Wo.update(entities);
    this.lp(entities);
    this.updatePointLightFarPlanes(entities, additionalMaterials);
    const arrayLength = this.c.config.maxLightNumber * 16;
    let float32Array = this.gp;
    let depthBiasPV = this.hp;
    let scratch = this.ip;
    if (float32Array == null || depthBiasPV == null || scratch == null || float32Array.length !== arrayLength) {
      float32Array = new Float32Array(arrayLength);
      depthBiasPV = new VectorN(float32Array);
      scratch = new Float32Array(arrayLength);
      this.gp = float32Array;
      this.hp = depthBiasPV;
      this.ip = scratch;
      this.Vo++;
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
        this.Vo++;
        break;
      }
    }
    for (let i = 0; i < entities.length; i++) {
      const meshComponent = entities[i].tryToGetMesh();
      const mesh = meshComponent == null ? void 0 : meshComponent.mesh;
      if (mesh != null) {
        const primitiveNumber = mesh.getPrimitiveNumber();
        for (let j = 0; j < primitiveNumber; j++) {
          this.op(mesh.getPrimitiveAt(j).material, depthBiasPV);
        }
      }
    }
    for (const material of additionalMaterials) {
      this.op(material, depthBiasPV);
    }
  }
  /**
   * Sets the current bias matrices on a material that has not received them yet.
   *
   * This runs for every material on every frame, so materials without the parameter are skipped with a map lookup.
   * Leaving them to setParamByName() is expensive: it reports the missing parameter with an error object, which
   * captures a stack trace.
   */
  op(material, depthBiasPV) {
    const materialUid = material.materialUID;
    if (this.jp[materialUid] === this.Vo || !material._allFieldsInfo.has("depthBiasPV")) {
      return;
    }
    setParamByName(material, "depthBiasPV", depthBiasPV);
    this.jp[materialUid] = this.Vo;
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
        this.cp.length > 0 ? this.cp : new Array(this.c.config.maxLightNumber).fill(-1)
      )
    );
    const farPlaneList = new VectorN(
      new Float32Array(
        this.So.length > 0 ? this.So : new Array(this.c.config.maxLightNumber).fill(1e3)
      )
    );
    for (const material of materials) {
      setParamByName(material, "depthTextureIndexList", indexList);
      setParamByName(material, "pointLightFarPlane", farPlaneList);
      if (this.Xo != null) {
        setParamByName(material, "depthTexture", {
          texture: this.Xo.texture,
          sampler: this.Xo.sampler
        });
      }
      if (this.Yo != null) {
        setParamByName(material, "paraboloidDepthTexture", {
          texture: this.Yo.texture,
          sampler: this.Yo.sampler
        });
        setParamByName(material, "pointLightShadowMapUvScale", 0.93);
      }
    }
  }
  /**
   * Resets the directional/spot shadow volume fitting cache, so the next frame recomputes
   * the volume (including the SDF bounds).
   */
  invalidateShadowVolumeFitting() {
    this.Wo.invalidate();
  }
  /**
   * Checks if the light configuration has changed since the last update.
   * Compares the current light types, enable states, and shadow casting states with cached values.
   * Also returns true if a manual refresh was requested via setNeedsRefresh().
   * @returns True if any light has changed its type, enable state, or shadow casting state; false otherwise
   */
  isLightChanged() {
    if (this.bp) {
      this.bp = false;
      return true;
    }
    const lightComponents = this.c.componentRepository.getComponentsWithType(LightComponent);
    if (this.Uo.length !== lightComponents.length) {
      return true;
    }
    for (let i = 0; i < lightComponents.length; i++) {
      const lightComponent = lightComponents[i];
      if (this.Uo[i] !== lightComponent.type || this._o[i] !== lightComponent.enable || this.$o[i] !== lightComponent.castShadow || this.ap[i] !== lightComponent.componentSID) {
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
    this.bp = true;
  }
};
export {
  ShadowSystem
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vaGVscGVycy9TaGFkb3cvU2hhZG93U3lzdGVtLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgdHlwZSB7IElDYW1lcmFFbnRpdHlNZXRob2RzIH0gZnJvbSAnLi4vLi4vY29tcG9uZW50cy9DYW1lcmEvSUNhbWVyYUVudGl0eSc7XG5pbXBvcnQgdHlwZSB7IElMaWdodEVudGl0eU1ldGhvZHMgfSBmcm9tICcuLi8uLi9jb21wb25lbnRzL0xpZ2h0L0lMaWdodEVudGl0eSc7XG5pbXBvcnQgeyBMaWdodENvbXBvbmVudCB9IGZyb20gJy4uLy4uL2NvbXBvbmVudHMvTGlnaHQvTGlnaHRDb21wb25lbnQnO1xuaW1wb3J0IHsgUmF5bWFyY2hpbmdDb21wb25lbnQgfSBmcm9tICcuLi8uLi9jb21wb25lbnRzL1JheW1hcmNoaW5nL1JheW1hcmNoaW5nQ29tcG9uZW50JztcbmltcG9ydCB7IENvbXBvbmVudFR5cGUgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9Db21wb25lbnRUeXBlJztcbmltcG9ydCB7IExpZ2h0VHlwZSwgdHlwZSBMaWdodFR5cGVFbnVtIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvTGlnaHRUeXBlJztcbmltcG9ydCB7IFBpeGVsRm9ybWF0IH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvUGl4ZWxGb3JtYXQnO1xuaW1wb3J0IHsgVGV4dHVyZUZvcm1hdCB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1RleHR1cmVGb3JtYXQnO1xuaW1wb3J0IHsgVGV4dHVyZVBhcmFtZXRlciB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1RleHR1cmVQYXJhbWV0ZXInO1xuaW1wb3J0IHR5cGUgeyBNYXRlcmlhbCB9IGZyb20gJy4uLy4uL21hdGVyaWFscy9jb3JlL01hdGVyaWFsJztcbmltcG9ydCB7IHNldFBhcmFtQnlOYW1lIH0gZnJvbSAnLi4vLi4vbWF0ZXJpYWxzL3NjaGVtYS9kZWZpbmVNYXRlcmlhbFR5cGUnO1xuaW1wb3J0IHsgVmVjdG9yTiB9IGZyb20gJy4uLy4uL21hdGgvVmVjdG9yTic7XG5pbXBvcnQgeyBMb2dnZXIgfSBmcm9tICcuLi8uLi9taXNjL0xvZ2dlcic7XG5pbXBvcnQgeyBFeHByZXNzaW9uIH0gZnJvbSAnLi4vLi4vcmVuZGVyZXIvRXhwcmVzc2lvbic7XG5pbXBvcnQgdHlwZSB7IEZyYW1lQnVmZmVyIH0gZnJvbSAnLi4vLi4vcmVuZGVyZXIvRnJhbWVCdWZmZXInO1xuaW1wb3J0IHR5cGUgeyBSZW5kZXJQYXNzIH0gZnJvbSAnLi4vLi4vcmVuZGVyZXIvUmVuZGVyUGFzcyc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uLy4uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHR5cGUgeyBSZW5kZXJUYXJnZXRUZXh0dXJlIH0gZnJvbSAnLi4vLi4vdGV4dHVyZXMvUmVuZGVyVGFyZ2V0VGV4dHVyZSc7XG5pbXBvcnQgeyBTYW1wbGVyIH0gZnJvbSAnLi4vLi4vdGV4dHVyZXMvU2FtcGxlcic7XG5pbXBvcnQgeyBhdHRhY2hMaWdodFNoYWRvd0NhbWVyYSwgdHlwZSBJTGlnaHRFbnRpdHksIHR5cGUgSVNjZW5lR3JhcGhFbnRpdHkgfSBmcm9tICcuLi9FbnRpdHlIZWxwZXInO1xuaW1wb3J0IHsgR2F1c3NpYW5CbHVyIH0gZnJvbSAnLi4vR2F1c3NpYW5CbHVySGVscGVyJztcbmltcG9ydCB7IFJlbmRlcmFibGVIZWxwZXIgfSBmcm9tICcuLi9SZW5kZXJhYmxlSGVscGVyJztcbmltcG9ydCB7IFBvaW50U2hhZG93TWFwIH0gZnJvbSAnLi9Qb2ludFNoYWRvd01hcCc7XG5pbXBvcnQgeyBpc0xpZ2h0RW50aXR5LCBpc1NoYWRvd0Nhc3RlciB9IGZyb20gJy4vU2hhZG93Q2FzdGVyRmlsdGVyJztcbmltcG9ydCB7IFNoYWRvd0RpcmVjdGlvbmFsQXV0b0ZpdCB9IGZyb20gJy4vU2hhZG93RGlyZWN0aW9uYWxBdXRvRml0JztcbmltcG9ydCB7IFNoYWRvd01hcCB9IGZyb20gJy4vU2hhZG93TWFwJztcbmltcG9ydCB7IHVwZGF0ZVNwb3RMaWdodFNoYWRvd1pOZWFyIH0gZnJvbSAnLi9TaGFkb3dTcG90TGlnaHRaTmVhcic7XG5cbi8qKlxuICogUHJvdmlkZXIgb2YgdGhlIHJheW1hcmNoaW5nIChTREYpIHNoYWRvdyBjYXN0ZXIgcGFzc2VzLlxuICpcbiAqIFRoZSBwaXBlbGluZSBvd25zIHRoZSBzaGFkb3cgY2FzdGVyIG1hdGVyaWFscyAodGhleSBhcmUgYnVpbHQgZnJvbSB0aGUgbWVyZ2VkIFNERlxuICogZ3JhcGgpIGFuZCBzdXBwbGllcyBhIGJ1ZmZlci1sZXNzIGZ1bGwtc2NyZWVuIHBhc3MgZm9yIGVhY2ggc2hhZG93IG1hcCB2YXJpYW50LiBUaGVcbiAqIFNoYWRvd1N5c3RlbSBpbnNlcnRzIHRoZXNlIHBhc3NlcyBhZnRlciB0aGUgbWVzaCBjYXN0ZXIgcGFzc2VzIG9mIHRoZSBzYW1lIGxpZ2h0LCBzb1xuICogdGhlIG1vbWVudCBtYXAgZW5kcyB1cCB3aXRoIHRoZSBuZWFyZXN0IHN1cmZhY2Ugb2YgdGhlIHR3by5cbiAqL1xuLyoqXG4gKiBQYXJhbWV0ZXJzIG9mIG9uZSBTREYgc2hhZG93IGNhc3RlciBwYXNzIHJlcXVlc3QuXG4gKi9cbmV4cG9ydCB0eXBlIFJheW1hcmNoaW5nU2hhZG93UGFzc1BhcmFtcyA9IHtcbiAgbGlnaHRDb21wb25lbnQ6IExpZ2h0Q29tcG9uZW50O1xuICBsaWdodEVudGl0eTogSVNjZW5lR3JhcGhFbnRpdHkgJiBJTGlnaHRFbnRpdHlNZXRob2RzO1xuICBmcmFtZWJ1ZmZlcjogRnJhbWVCdWZmZXI7XG4gIGtpbmQ6ICdyZWd1bGFyJyB8ICdwYXJhYm9sb2lkRnJvbnQnIHwgJ3BhcmFib2xvaWRCYWNrJztcbiAgLyoqIFRoZSBzaGFkb3cgc2xvdCBvZiB0aGUgbGlnaHQgKGluZGV4IGludG8gdGhlIHBlci1tYXRlcmlhbCBwYXJhbWV0ZXIgYXJyYXlzKS4gKi9cbiAgc2hhZG93U2xvdDogbnVtYmVyO1xuICBmYXJQbGFuZT86IG51bWJlcjtcbn07XG5cbmV4cG9ydCBpbnRlcmZhY2UgUmF5bWFyY2hpbmdTaGFkb3dQYXNzUHJvdmlkZXIge1xuICAvKiogV2hldGhlciBhbnkgcmF5bWFyY2hpbmcgY29tcG9uZW50IGNhc3RzIHNoYWRvd3MuICovXG4gIGhhc0Nhc3RlcigpOiBib29sZWFuO1xuICAvKiogQ3JlYXRlcyB0aGUgU0RGIGNhc3RlciBwYXNzKGVzKSBmb3Igb25lIHNoYWRvdyBtYXAgdmFyaWFudC4gKi9cbiAgY3JlYXRlUGFzc2VzKHBhcmFtczogUmF5bWFyY2hpbmdTaGFkb3dQYXNzUGFyYW1zKTogUmVuZGVyUGFzc1tdO1xuICAvKiogVXBkYXRlcyB0aGUgcG9pbnQgbGlnaHQgZmFyIHBsYW5lIG9mIGFuIGV4aXN0aW5nIHBlci1zbG90IGNhc3RlciBtYXRlcmlhbCBwYWlyLiAqL1xuICB1cGRhdGVQb2ludExpZ2h0RmFyUGxhbmU/KHNoYWRvd1Nsb3Q6IG51bWJlciwgZmFyUGxhbmU6IG51bWJlcik6IHZvaWQ7XG59XG5cbi8qKlxuICogQSBzeXN0ZW0gZm9yIG1hbmFnaW5nIHNoYWRvdyBtYXBwaW5nIG9wZXJhdGlvbnMgaW4gdGhlIHJlbmRlcmluZyBwaXBlbGluZS5cbiAqIEhhbmRsZXMgYm90aCBkaXJlY3Rpb25hbC9zcG90IGxpZ2h0IHNoYWRvd3MgYW5kIHBvaW50IGxpZ2h0IHNoYWRvd3Mgd2l0aCBHYXVzc2lhbiBibHVyIHBvc3QtcHJvY2Vzc2luZy5cbiAqL1xuZXhwb3J0IGNsYXNzIFNoYWRvd1N5c3RlbSB7XG4gIHByaXZhdGUgX19lbmdpbmU6IEVuZ2luZTtcbiAgcHJpdmF0ZSBfX3NoYWRvd01hcDogU2hhZG93TWFwO1xuICBwcml2YXRlIF9fcG9pbnRTaGFkb3dNYXA6IFBvaW50U2hhZG93TWFwO1xuICBwcml2YXRlIF9fZ2F1c3NpYW5CbHVyOiBHYXVzc2lhbkJsdXI7XG4gIHByaXZhdGUgX19zaGFkb3dNYXBBcnJheUZyYW1lYnVmZmVyOiBGcmFtZUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX3BvaW50U2hhZG93TWFwQXJyYXlGcmFtZWJ1ZmZlcjogRnJhbWVCdWZmZXI7XG4gIHByaXZhdGUgX19saWdodFR5cGVzOiBMaWdodFR5cGVFbnVtW10gPSBbXTtcbiAgcHJpdmF0ZSBfX2xpZ2h0RW5hYmxlczogYm9vbGVhbltdID0gW107XG4gIHByaXZhdGUgX19saWdodENhc3RTaGFkb3dzOiBib29sZWFuW10gPSBbXTtcbiAgcHJpdmF0ZSBfX2xpZ2h0U2lkczogbnVtYmVyW10gPSBbXTtcbiAgcHJpdmF0ZSBfX2lzU2hhZG93U2xvdFNob3J0YWdlV2FybmVkID0gZmFsc2U7XG4gIC8qKiBSZXVzZWQgYnkgc2V0RGVwdGhCaWFzUFYoKSBvbiBldmVyeSBmcmFtZS4gKi9cbiAgcHJpdmF0ZSBfX2RlcHRoQmlhc1BWQXJyYXk/OiBGbG9hdDMyQXJyYXk7XG4gIHByaXZhdGUgX19kZXB0aEJpYXNQVj86IFZlY3Rvck47XG4gIC8qKiBTY3JhdGNoIGJ1ZmZlciB1c2VkIHRvIGRldGVjdCB3aGV0aGVyIHRoZSBiaWFzIG1hdHJpY2VzIGNoYW5nZWQgc2luY2UgdGhlIGxhc3QgZnJhbWUuICovXG4gIHByaXZhdGUgX19kZXB0aEJpYXNQVlNjcmF0Y2g/OiBGbG9hdDMyQXJyYXk7XG4gIC8qKiBJbmNyZW1lbnRlZCB3aGVuZXZlciB0aGUgY29udGVudCBvZiB0aGUgZGVwdGggYmlhcyBtYXRyaWNlcyBjaGFuZ2VzLiAqL1xuICBwcml2YXRlIF9fZGVwdGhCaWFzUFZWZXJzaW9uID0gMDtcbiAgLyoqIGBfX2RlcHRoQmlhc1BWVmVyc2lvbmAgbGFzdCB3cml0dGVuIHRvIGVhY2ggbWF0ZXJpYWwsIGluZGV4ZWQgYnkgbWF0ZXJpYWwgVUlELiAqL1xuICBwcml2YXRlIF9fZGVwdGhCaWFzUFZWZXJzaW9uT2ZNYXRlcmlhbHM6IG51bWJlcltdID0gW107XG4gIHByaXZhdGUgX19kaXJlY3Rpb25hbEF1dG9GaXQ6IFNoYWRvd0RpcmVjdGlvbmFsQXV0b0ZpdDtcbiAgcHJpdmF0ZSBfX25lZWRzUmVmcmVzaCA9IGZhbHNlO1xuICBwcml2YXRlIF9fcmF5bWFyY2hpbmdTaGFkb3dQYXNzUHJvdmlkZXI/OiBSYXltYXJjaGluZ1NoYWRvd1Bhc3NQcm92aWRlcjtcbiAgLyoqIExhc3Qgc2hhZG93IHN0YXRlLCBzbyBhIG1hdGVyaWFsIGFzc2lnbmVkIGxhdGVyIChlLmcuIHRoZSByYXltYXJjaGluZyBtYXRlcmlhbCkgY2FuIHJlY2VpdmUgaXQuICovXG4gIHByaXZhdGUgX19kZXB0aFRleHR1cmVJbmRleExpc3Q6IG51bWJlcltdID0gW107XG4gIC8qKiBGYXIgcGxhbmUgb2YgdGhlIHBhcmFib2xvaWQgc2hhZG93IG1hcCBvZiBlYWNoIHNoYWRvdyBzbG90IChpbmRleGVkIGJ5IHNsb3QpLiAqL1xuICBwcml2YXRlIF9fcG9pbnRMaWdodEZhclBsYW5lTGlzdDogbnVtYmVyW10gPSBbXTtcbiAgcHJpdmF0ZSBfX2RpcmVjdGlvbmFsU2hhZG93TWFwPzogeyB0ZXh0dXJlOiBSZW5kZXJUYXJnZXRUZXh0dXJlOyBzYW1wbGVyOiBTYW1wbGVyIH07XG4gIHByaXZhdGUgX19wYXJhYm9sb2lkU2hhZG93TWFwPzogeyB0ZXh0dXJlOiBSZW5kZXJUYXJnZXRUZXh0dXJlOyBzYW1wbGVyOiBTYW1wbGVyIH07XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBuZXcgU2hhZG93U3lzdGVtIGluc3RhbmNlIHdpdGggdGhlIHNwZWNpZmllZCBzaGFkb3cgbWFwIHJlc29sdXRpb24uXG4gICAqIEluaXRpYWxpemVzIHNoYWRvdyBtYXAgYW5kIHBvaW50IHNoYWRvdyBtYXAgc3lzdGVtcywgYWxvbmcgd2l0aCBmcmFtZWJ1ZmZlcnMgZm9yIHRleHR1cmUgYXJyYXlzLlxuICAgKiBAcGFyYW0gc2hhZG93TWFwU2l6ZSAtIFRoZSByZXNvbHV0aW9uICh3aWR0aCBhbmQgaGVpZ2h0KSBvZiBzaGFkb3cgbWFwcyBpbiBwaXhlbHNcbiAgICovXG4gIGNvbnN0cnVjdG9yKGVuZ2luZTogRW5naW5lLCBzaGFkb3dNYXBTaXplOiBudW1iZXIpIHtcbiAgICB0aGlzLl9fZW5naW5lID0gZW5naW5lO1xuICAgIHRoaXMuX19kaXJlY3Rpb25hbEF1dG9GaXQgPSBuZXcgU2hhZG93RGlyZWN0aW9uYWxBdXRvRml0KGVuZ2luZSk7XG4gICAgdGhpcy5fX3NoYWRvd01hcCA9IG5ldyBTaGFkb3dNYXAoZW5naW5lKTtcbiAgICB0aGlzLl9fcG9pbnRTaGFkb3dNYXAgPSBuZXcgUG9pbnRTaGFkb3dNYXAoZW5naW5lKTtcbiAgICB0aGlzLl9fZ2F1c3NpYW5CbHVyID0gbmV3IEdhdXNzaWFuQmx1cihlbmdpbmUpO1xuXG4gICAgY29uc3QgW3NoYWRvd01hcEFycmF5RnJhbWVidWZmZXIsIF9zaGFkb3dNYXBBcnJheVJlbmRlclRhcmdldFRleHR1cmVdID1cbiAgICAgIFJlbmRlcmFibGVIZWxwZXIuY3JlYXRlRnJhbWVCdWZmZXJUZXh0dXJlQXJyYXkoZW5naW5lLCB7XG4gICAgICAgIHdpZHRoOiBzaGFkb3dNYXBTaXplLFxuICAgICAgICBoZWlnaHQ6IHNoYWRvd01hcFNpemUsXG4gICAgICAgIGFycmF5TGVuZ3RoOiBlbmdpbmUuY29uZmlnLm1heExpZ2h0TnVtYmVyT3JPbmUsXG4gICAgICAgIGxldmVsOiAwLFxuICAgICAgICBpbnRlcm5hbEZvcm1hdDogVGV4dHVyZUZvcm1hdC5SRzE2RixcbiAgICAgICAgZm9ybWF0OiBQaXhlbEZvcm1hdC5SRyxcbiAgICAgICAgdHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICAgIH0pO1xuICAgIHRoaXMuX19zaGFkb3dNYXBBcnJheUZyYW1lYnVmZmVyID0gc2hhZG93TWFwQXJyYXlGcmFtZWJ1ZmZlcjtcblxuICAgIGNvbnN0IFtwb2ludFNoYWRvd01hcEFycmF5RnJhbWVidWZmZXIsIF9wb2ludFNoYWRvd01hcEFycmF5UmVuZGVyVGFyZ2V0VGV4dHVyZV0gPVxuICAgICAgUmVuZGVyYWJsZUhlbHBlci5jcmVhdGVGcmFtZUJ1ZmZlclRleHR1cmVBcnJheShlbmdpbmUsIHtcbiAgICAgICAgd2lkdGg6IHNoYWRvd01hcFNpemUsXG4gICAgICAgIGhlaWdodDogc2hhZG93TWFwU2l6ZSxcbiAgICAgICAgYXJyYXlMZW5ndGg6IGVuZ2luZS5jb25maWcubWF4TGlnaHROdW1iZXJPck9uZSxcbiAgICAgICAgbGV2ZWw6IDAsXG4gICAgICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlRm9ybWF0LlJHQkExNkYsXG4gICAgICAgIGZvcm1hdDogUGl4ZWxGb3JtYXQuUkdCQSxcbiAgICAgICAgdHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICAgIH0pO1xuICAgIHRoaXMuX19wb2ludFNoYWRvd01hcEFycmF5RnJhbWVidWZmZXIgPSBwb2ludFNoYWRvd01hcEFycmF5RnJhbWVidWZmZXI7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIHJlbmRlcmluZyBleHByZXNzaW9ucyBmb3Igc2hhZG93IG1hcHBpbmcgYmFzZWQgb24gdGhlIHByb3ZpZGVkIGVudGl0aWVzIGFuZCBhY3RpdmUgbGlnaHRzLlxuICAgKiBDcmVhdGVzIHNoYWRvdyBtYXAgcmVuZGVyIHBhc3NlcyBmb3IgZWFjaCBzaGFkb3ctY2FzdGluZyBsaWdodCBhbmQgYXBwbGllcyBHYXVzc2lhbiBibHVyIHBvc3QtcHJvY2Vzc2luZy5cbiAgICogQHBhcmFtIGVudGl0aWVzIC0gQXJyYXkgb2Ygc2NlbmUgZ3JhcGggZW50aXRpZXMgdG8gYmUgcmVuZGVyZWQgZm9yIHNoYWRvdyBtYXBwaW5nXG4gICAqIEByZXR1cm5zIEFycmF5IG9mIEV4cHJlc3Npb24gb2JqZWN0cyBjb250YWluaW5nIHRoZSBzaGFkb3cgbWFwcGluZyByZW5kZXIgcGFzc2VzXG4gICAqL1xuICBwdWJsaWMgZ2V0RXhwcmVzc2lvbnMoXG4gICAgZW50aXRpZXM6IElTY2VuZUdyYXBoRW50aXR5W10sXG4gICAgYWRkaXRpb25hbE1hdGVyaWFsczogcmVhZG9ubHkgTWF0ZXJpYWxbXSA9IFtdLFxuICAgIHJheW1hcmNoaW5nU2hhZG93UGFzc1Byb3ZpZGVyPzogUmF5bWFyY2hpbmdTaGFkb3dQYXNzUHJvdmlkZXJcbiAgKSB7XG4gICAgdGhpcy5fX3JheW1hcmNoaW5nU2hhZG93UGFzc1Byb3ZpZGVyID0gcmF5bWFyY2hpbmdTaGFkb3dQYXNzUHJvdmlkZXI7XG4gICAgLy8gV2l0aCBubyBzaGFkb3cgc2xvdHMgdGhlcmUgaXMgbm90aGluZyB0byByZW5kZXIgaW50byB0aGUgc2hhZG93IG1hcHMsIGFuZCB0aGUgbWF0ZXJpYWxzIGhhdmUgbm9cbiAgICAvLyBzaGFkb3cgcGFyYW1ldGVycyAoQ29uZmlnLm1heExpZ2h0TnVtYmVyID0gMCBjb21waWxlcyB0aGUgc2hhZG93IGNvZGUgb3V0KS5cbiAgICBpZiAodGhpcy5fX2VuZ2luZS5jb25maWcubWF4TGlnaHROdW1iZXIgPD0gMCkge1xuICAgICAgcmV0dXJuIFtdO1xuICAgIH1cblxuICAgIC8vIEF1dG8tZml0IERpcmVjdGlvbmFsTGlnaHQgc2hhZG93IGNhbWVyYSB2b2x1bWUgYmVmb3JlIHNldHRpbmcgdXAgc2hhZG93IG1hcCByZW5kZXIgcGFzc2VzLlxuICAgIC8vIFRoaXMgZW5zdXJlcyB0aGUgc2hhZG93IGNhbWVyYSBjb3ZlcnMgdGhlIGVudGlyZSBzY2VuZSB3aGVuIHJlbmRlcmluZyB0aGUgc2hhZG93IG1hcC5cbiAgICB0aGlzLl9fZGlyZWN0aW9uYWxBdXRvRml0LnVwZGF0ZShlbnRpdGllcyk7XG4gICAgdGhpcy5fX3VwZGF0ZVNwb3RMaWdodFNoYWRvd1pOZWFyKGVudGl0aWVzKTtcblxuICAgIC8vIE9ubHkgdGhlc2UgZW50aXRpZXMgYXJlIHJlbmRlcmVkIGludG8gdGhlIHNoYWRvdyBtYXBzLiBFdmVyeSBlbnRpdHkgc3RpbGwgcmVjZWl2ZXMgc2hhZG93cyxcbiAgICAvLyBzbyBgZW50aXRpZXNgIGtlZXBzIGJlaW5nIHVzZWQgZm9yIHRoZSBtYXRlcmlhbCBzZXR1cCBiZWxvdy5cbiAgICBjb25zdCBzaGFkb3dDYXN0ZXJzID0gZW50aXRpZXMuZmlsdGVyKGlzU2hhZG93Q2FzdGVyKTtcblxuICAgIGNvbnN0IGV4cHJlc3Npb25zID0gW107XG4gICAgLy8gVGhlIHNoYWRvdyBkYXRhIG9mIGEgbGlnaHQgaXMgc3RvcmVkIGF0IGl0cyBzaGFkb3cgc2xvdCwgc28gdGhlIGxpc3QgaXMgaW5kZXhlZCBieSB0aGUgc2xvdC5cbiAgICBjb25zdCBkZXB0aFRleHR1cmVJbmRleExpc3Q6IG51bWJlcltdID0gbmV3IEFycmF5KHRoaXMuX19lbmdpbmUuY29uZmlnLm1heExpZ2h0TnVtYmVyKS5maWxsKC0xKTtcbiAgICBjb25zdCBwb2ludExpZ2h0RmFyUGxhbmVMaXN0OiBudW1iZXJbXSA9IG5ldyBBcnJheSh0aGlzLl9fZW5naW5lLmNvbmZpZy5tYXhMaWdodE51bWJlcikuZmlsbCgxMDAwKTtcblxuICAgIGxldCBkZXB0aFRleHR1cmVDb3VudCA9IDA7XG4gICAgbGV0IHBvaW50RGVwdGhUZXh0dXJlQ291bnQgPSAwO1xuICAgIGNvbnN0IGxpZ2h0Q29tcG9uZW50cyA9IHRoaXMuX19lbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnRzV2l0aFR5cGUoTGlnaHRDb21wb25lbnQpIGFzIExpZ2h0Q29tcG9uZW50W107XG4gICAgdGhpcy5fX2xpZ2h0VHlwZXMubGVuZ3RoID0gbGlnaHRDb21wb25lbnRzLmxlbmd0aDtcbiAgICB0aGlzLl9fbGlnaHRFbmFibGVzLmxlbmd0aCA9IGxpZ2h0Q29tcG9uZW50cy5sZW5ndGg7XG4gICAgdGhpcy5fX2xpZ2h0Q2FzdFNoYWRvd3MubGVuZ3RoID0gbGlnaHRDb21wb25lbnRzLmxlbmd0aDtcbiAgICB0aGlzLl9fbGlnaHRTaWRzLmxlbmd0aCA9IGxpZ2h0Q29tcG9uZW50cy5sZW5ndGg7XG4gICAgdGhpcy5fX2Fzc2lnblNoYWRvd1Nsb3RzKFxuICAgICAgbGlnaHRDb21wb25lbnRzLFxuICAgICAgc2hhZG93Q2FzdGVycy5sZW5ndGggPiAwIHx8IChyYXltYXJjaGluZ1NoYWRvd1Bhc3NQcm92aWRlcj8uaGFzQ2FzdGVyKCkgPz8gZmFsc2UpXG4gICAgKTtcbiAgICAvLyBBIHNwb3Qgb3IgZGlyZWN0aW9uYWwgbGlnaHQgcmVuZGVycyBpdHMgc2hhZG93IG1hcCBmcm9tIGEgY2FtZXJhIHN5bmNocm9uaXplZCB0byBpdC4gSW1wb3J0ZWQgbGlnaHRzIG9ubHlcbiAgICAvLyBnZXQgb25lIHdoZW4gdGhleSBjYXN0IHNoYWRvd3MgKE1vZGVsQ29udmVydGVyKSwgc28gYXR0YWNoIGl0IGhlcmUgZm9yIHRoZSBsaWdodHMgdGhhdCBzdGFydGVkIGNhc3RpbmdcbiAgICAvLyBzaGFkb3dzIGxhdGVyIChlLmcuIGVuYWJsZWQgaW4gdGhlIGVkaXRvcikuXG4gICAgZm9yIChjb25zdCBsaWdodENvbXBvbmVudCBvZiBsaWdodENvbXBvbmVudHMpIHtcbiAgICAgIGlmIChsaWdodENvbXBvbmVudC5fc2hhZG93U2xvdCA+PSAwKSB7XG4gICAgICAgIGF0dGFjaExpZ2h0U2hhZG93Q2FtZXJhKHRoaXMuX19lbmdpbmUsIGxpZ2h0Q29tcG9uZW50LmVudGl0eSBhcyBJTGlnaHRFbnRpdHkpO1xuICAgICAgfVxuICAgIH1cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGxpZ2h0Q29tcG9uZW50cy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgbGlnaHRDb21wb25lbnQgPSBsaWdodENvbXBvbmVudHNbaV07XG4gICAgICB0aGlzLl9fbGlnaHRUeXBlc1tpXSA9IGxpZ2h0Q29tcG9uZW50LnR5cGU7XG4gICAgICB0aGlzLl9fbGlnaHRFbmFibGVzW2ldID0gbGlnaHRDb21wb25lbnQuZW5hYmxlO1xuICAgICAgdGhpcy5fX2xpZ2h0Q2FzdFNoYWRvd3NbaV0gPSBsaWdodENvbXBvbmVudC5jYXN0U2hhZG93O1xuICAgICAgdGhpcy5fX2xpZ2h0U2lkc1tpXSA9IGxpZ2h0Q29tcG9uZW50LmNvbXBvbmVudFNJRDtcblxuICAgICAgY29uc3Qgc2hhZG93U2xvdCA9IGxpZ2h0Q29tcG9uZW50Ll9zaGFkb3dTbG90O1xuICAgICAgaWYgKHNoYWRvd1Nsb3QgPCAwKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuXG4gICAgICBpZiAobGlnaHRDb21wb25lbnQudHlwZSA9PT0gTGlnaHRUeXBlLlBvaW50KSB7XG4gICAgICAgIGNvbnN0IGZhclBsYW5lID0gdGhpcy5fX2dldFBvaW50TGlnaHRGYXJQbGFuZShsaWdodENvbXBvbmVudCwgZW50aXRpZXMpO1xuICAgICAgICBjb25zdCBzaGFkb3dNYXBFeHByZXNzaW9uID0gbmV3IEV4cHJlc3Npb24oKTtcbiAgICAgICAgY29uc3QgcG9pbnRTaGFkb3dNYXBSZW5kZXJQYXNzZXMgPSB0aGlzLl9fcG9pbnRTaGFkb3dNYXAuZ2V0UmVuZGVyUGFzc2VzKFxuICAgICAgICAgIHNoYWRvd0Nhc3RlcnMsXG4gICAgICAgICAgbGlnaHRDb21wb25lbnQuZW50aXR5IGFzIElTY2VuZUdyYXBoRW50aXR5ICYgSUxpZ2h0RW50aXR5TWV0aG9kcyxcbiAgICAgICAgICBzaGFkb3dTbG90LFxuICAgICAgICAgIGZhclBsYW5lXG4gICAgICAgICk7XG4gICAgICAgIC8vIFRoZSBTREYgY2FzdGVyIHBhc3NlcyBtdXN0IGJlIGluc2VydGVkIGJldHdlZW4gdGhlIGZyb250IGFuZCBiYWNrIG1lc2ggcGFzc2VzLFxuICAgICAgICAvLyBiZWNhdXNlIHRoZSBiYWNrIG1lc2ggcGFzcyBjbGVhcnMgdGhlIGRlcHRoIGJ1ZmZlciBhZ2Fpbi4gVGhlIFNERiBwYXNzIHdyaXRlc1xuICAgICAgICAvLyBkZXB0aC10ZXN0aW5nIG1vbWVudHMgc28gdGhlIG5lYXJlc3Qgb2YgdGhlIG1lc2ggYW5kIFNERiBzdXJmYWNlcyBpcyBrZXB0LlxuICAgICAgICBjb25zdCBmcm9udENhc3RlclBhc3NlcyA9XG4gICAgICAgICAgcmF5bWFyY2hpbmdTaGFkb3dQYXNzUHJvdmlkZXI/LmNyZWF0ZVBhc3Nlcyh7XG4gICAgICAgICAgICBsaWdodENvbXBvbmVudCxcbiAgICAgICAgICAgIGxpZ2h0RW50aXR5OiBsaWdodENvbXBvbmVudC5lbnRpdHkgYXMgSVNjZW5lR3JhcGhFbnRpdHkgJiBJTGlnaHRFbnRpdHlNZXRob2RzLFxuICAgICAgICAgICAgZnJhbWVidWZmZXI6IHRoaXMuX19wb2ludFNoYWRvd01hcC5nZXRTaGFkb3dNb21lbnRGcmFtZWJ1ZmZlcigpLFxuICAgICAgICAgICAga2luZDogJ3BhcmFib2xvaWRGcm9udCcsXG4gICAgICAgICAgICBzaGFkb3dTbG90LFxuICAgICAgICAgICAgZmFyUGxhbmUsXG4gICAgICAgICAgfSkgPz8gW107XG4gICAgICAgIGNvbnN0IGJhY2tDYXN0ZXJQYXNzZXMgPVxuICAgICAgICAgIHJheW1hcmNoaW5nU2hhZG93UGFzc1Byb3ZpZGVyPy5jcmVhdGVQYXNzZXMoe1xuICAgICAgICAgICAgbGlnaHRDb21wb25lbnQsXG4gICAgICAgICAgICBsaWdodEVudGl0eTogbGlnaHRDb21wb25lbnQuZW50aXR5IGFzIElTY2VuZUdyYXBoRW50aXR5ICYgSUxpZ2h0RW50aXR5TWV0aG9kcyxcbiAgICAgICAgICAgIGZyYW1lYnVmZmVyOiB0aGlzLl9fcG9pbnRTaGFkb3dNYXAuZ2V0U2hhZG93TW9tZW50RnJhbWVidWZmZXIoKSxcbiAgICAgICAgICAgIGtpbmQ6ICdwYXJhYm9sb2lkQmFjaycsXG4gICAgICAgICAgICBzaGFkb3dTbG90LFxuICAgICAgICAgICAgZmFyUGxhbmUsXG4gICAgICAgICAgfSkgPz8gW107XG4gICAgICAgIHNoYWRvd01hcEV4cHJlc3Npb24uYWRkUmVuZGVyUGFzc2VzKFtcbiAgICAgICAgICBwb2ludFNoYWRvd01hcFJlbmRlclBhc3Nlc1swXSxcbiAgICAgICAgICAuLi5mcm9udENhc3RlclBhc3NlcyxcbiAgICAgICAgICBwb2ludFNoYWRvd01hcFJlbmRlclBhc3Nlc1sxXSxcbiAgICAgICAgICAuLi5iYWNrQ2FzdGVyUGFzc2VzLFxuICAgICAgICBdKTtcbiAgICAgICAgZXhwcmVzc2lvbnMucHVzaChzaGFkb3dNYXBFeHByZXNzaW9uKTtcbiAgICAgICAgY29uc3Qge1xuICAgICAgICAgIGJsdXJFeHByZXNzaW9uOiBibHVyRXhwcmVzc2lvblBvaW50TGlnaHQsXG4gICAgICAgICAgYmx1cnJlZFJlbmRlclRhcmdldDogYmx1cnJlZFJlbmRlclRhcmdldFBvaW50TGlnaHQsXG4gICAgICAgICAgcmVuZGVyUGFzc2VzQmx1cnJlZDogX3JlbmRlclBhc3Nlc0JsdXJyZWRQb2ludExpZ2h0LFxuICAgICAgICB9ID0gdGhpcy5fX2dhdXNzaWFuQmx1ci5jcmVhdGVHYXVzc2lhbkJsdXJFeHByZXNzaW9uKHtcbiAgICAgICAgICB0ZXh0dXJlVG9CbHVyOiB0aGlzLl9fcG9pbnRTaGFkb3dNYXAuZ2V0U2hhZG93TW9tZW50RnJhbWVidWZmZXIoKS5nZXRDb2xvckF0dGFjaGVkUmVuZGVyVGFyZ2V0VGV4dHVyZSgwKSEsXG4gICAgICAgICAgcGFyYW1ldGVyczoge1xuICAgICAgICAgICAgYmx1clBhc3NMZXZlbDogMyxcbiAgICAgICAgICAgIGdhdXNzaWFuS2VybmVsU2l6ZTogNSxcbiAgICAgICAgICAgIGdhdXNzaWFuVmFyaWFuY2U6IDUsXG4gICAgICAgICAgICBzeW50aGVzaXplQ29lZmZpY2llbnQ6IFsxLjAgLyA0LCAxLjAgLyA0LCAxLjAgLyA0LCAxLjAgLyA0LCAxLjAgLyA0LCAxLjAgLyA0XSxcbiAgICAgICAgICAgIGlzUmVkdWNlQnVmZmVyOiB0cnVlLFxuICAgICAgICAgICAgdGV4dHVyZUZvcm1hdDogVGV4dHVyZUZvcm1hdC5SR0JBMTZGLFxuICAgICAgICAgICAgb3V0cHV0RnJhbWVCdWZmZXI6IHRoaXMuX19wb2ludFNoYWRvd01hcEFycmF5RnJhbWVidWZmZXIsXG4gICAgICAgICAgICBvdXRwdXRGcmFtZUJ1ZmZlckxheWVySW5kZXg6IHBvaW50RGVwdGhUZXh0dXJlQ291bnQsXG4gICAgICAgICAgfSxcbiAgICAgICAgfSk7XG4gICAgICAgIHRoaXMuX19zZXRQYXJhYm9sb2lkQmx1cnJlZFNoYWRvd01hcChibHVycmVkUmVuZGVyVGFyZ2V0UG9pbnRMaWdodCwgZW50aXRpZXMsIGFkZGl0aW9uYWxNYXRlcmlhbHMpO1xuICAgICAgICBleHByZXNzaW9ucy5wdXNoKGJsdXJFeHByZXNzaW9uUG9pbnRMaWdodCk7XG4gICAgICAgIGRlcHRoVGV4dHVyZUluZGV4TGlzdFtzaGFkb3dTbG90XSA9IHBvaW50RGVwdGhUZXh0dXJlQ291bnQ7XG4gICAgICAgIHBvaW50TGlnaHRGYXJQbGFuZUxpc3Rbc2hhZG93U2xvdF0gPSBmYXJQbGFuZTtcbiAgICAgICAgcG9pbnREZXB0aFRleHR1cmVDb3VudCsrO1xuICAgICAgfSBlbHNlIGlmIChsaWdodENvbXBvbmVudC50eXBlID09PSBMaWdodFR5cGUuU3BvdCB8fCBsaWdodENvbXBvbmVudC50eXBlID09PSBMaWdodFR5cGUuRGlyZWN0aW9uYWwpIHtcbiAgICAgICAgY29uc3Qgc2hhZG93TWFwRXhwcmVzc2lvbiA9IG5ldyBFeHByZXNzaW9uKCk7XG4gICAgICAgIGNvbnN0IHNoYWRvd01hcFJlbmRlclBhc3NlcyA9IHRoaXMuX19zaGFkb3dNYXAuZ2V0UmVuZGVyUGFzc2VzKFxuICAgICAgICAgIHNoYWRvd0Nhc3RlcnMsXG4gICAgICAgICAgbGlnaHRDb21wb25lbnQuZW50aXR5IGFzIElTY2VuZUdyYXBoRW50aXR5ICYgSUxpZ2h0RW50aXR5TWV0aG9kcyAmIElDYW1lcmFFbnRpdHlNZXRob2RzXG4gICAgICAgICk7XG4gICAgICAgIC8vIFRoZSBTREYgY2FzdGVyIHBhc3MgcnVucyBhZnRlciB0aGUgbWVzaCBjYXN0ZXIgcGFzcyBhbmQgZGVwdGgtdGVzdHMgYWdhaW5zdCB0aGVcbiAgICAgICAgLy8gbWVzaCBkZXB0aCwgc28gdGhlIG1vbWVudCBtYXAga2VlcHMgdGhlIG5lYXJlc3Qgb2YgdGhlIHR3byBzdXJmYWNlcy5cbiAgICAgICAgY29uc3QgY2FzdGVyUGFzc2VzID1cbiAgICAgICAgICByYXltYXJjaGluZ1NoYWRvd1Bhc3NQcm92aWRlcj8uY3JlYXRlUGFzc2VzKHtcbiAgICAgICAgICAgIGxpZ2h0Q29tcG9uZW50LFxuICAgICAgICAgICAgbGlnaHRFbnRpdHk6IGxpZ2h0Q29tcG9uZW50LmVudGl0eSBhcyBJU2NlbmVHcmFwaEVudGl0eSAmIElMaWdodEVudGl0eU1ldGhvZHMsXG4gICAgICAgICAgICBmcmFtZWJ1ZmZlcjogdGhpcy5fX3NoYWRvd01hcC5nZXRTaGFkb3dNb21lbnRGcmFtZWJ1ZmZlcigpLFxuICAgICAgICAgICAga2luZDogJ3JlZ3VsYXInLFxuICAgICAgICAgICAgc2hhZG93U2xvdCxcbiAgICAgICAgICB9KSA/PyBbXTtcbiAgICAgICAgc2hhZG93TWFwRXhwcmVzc2lvbi5hZGRSZW5kZXJQYXNzZXMoWy4uLnNoYWRvd01hcFJlbmRlclBhc3NlcywgLi4uY2FzdGVyUGFzc2VzXSk7XG4gICAgICAgIGV4cHJlc3Npb25zLnB1c2goc2hhZG93TWFwRXhwcmVzc2lvbik7XG4gICAgICAgIGNvbnN0IHtcbiAgICAgICAgICBibHVyRXhwcmVzc2lvbjogYmx1ckV4cHJlc3Npb25TcG90TGlnaHQsXG4gICAgICAgICAgYmx1cnJlZFJlbmRlclRhcmdldDogYmx1cnJlZFJlbmRlclRhcmdldFNwb3RMaWdodCxcbiAgICAgICAgICByZW5kZXJQYXNzZXNCbHVycmVkOiBfcmVuZGVyUGFzc2VzQmx1cnJlZFNwb3RMaWdodCxcbiAgICAgICAgfSA9IHRoaXMuX19nYXVzc2lhbkJsdXIuY3JlYXRlR2F1c3NpYW5CbHVyRXhwcmVzc2lvbih7XG4gICAgICAgICAgdGV4dHVyZVRvQmx1cjogdGhpcy5fX3NoYWRvd01hcC5nZXRTaGFkb3dNb21lbnRGcmFtZWJ1ZmZlcigpLmdldENvbG9yQXR0YWNoZWRSZW5kZXJUYXJnZXRUZXh0dXJlKDApISxcbiAgICAgICAgICBwYXJhbWV0ZXJzOiB7XG4gICAgICAgICAgICBibHVyUGFzc0xldmVsOiAzLFxuICAgICAgICAgICAgZ2F1c3NpYW5LZXJuZWxTaXplOiA1LFxuICAgICAgICAgICAgZ2F1c3NpYW5WYXJpYW5jZTogNSxcbiAgICAgICAgICAgIHN5bnRoZXNpemVDb2VmZmljaWVudDogWzEuMCAvIDQsIDEuMCAvIDQsIDEuMCAvIDQsIDEuMCAvIDQsIDEuMCAvIDQsIDEuMCAvIDRdLFxuICAgICAgICAgICAgaXNSZWR1Y2VCdWZmZXI6IHRydWUsXG4gICAgICAgICAgICB0ZXh0dXJlRm9ybWF0OiBUZXh0dXJlRm9ybWF0LlJHMTZGLFxuICAgICAgICAgICAgb3V0cHV0RnJhbWVCdWZmZXI6IHRoaXMuX19zaGFkb3dNYXBBcnJheUZyYW1lYnVmZmVyLFxuICAgICAgICAgICAgb3V0cHV0RnJhbWVCdWZmZXJMYXllckluZGV4OiBkZXB0aFRleHR1cmVDb3VudCxcbiAgICAgICAgICB9LFxuICAgICAgICB9KTtcbiAgICAgICAgdGhpcy5fX3NldEJsdXJyZWRTaGFkb3dNYXAoYmx1cnJlZFJlbmRlclRhcmdldFNwb3RMaWdodCwgZW50aXRpZXMsIGFkZGl0aW9uYWxNYXRlcmlhbHMpO1xuICAgICAgICBleHByZXNzaW9ucy5wdXNoKGJsdXJFeHByZXNzaW9uU3BvdExpZ2h0KTtcbiAgICAgICAgZGVwdGhUZXh0dXJlSW5kZXhMaXN0W3NoYWRvd1Nsb3RdID0gZGVwdGhUZXh0dXJlQ291bnQ7XG4gICAgICAgIGRlcHRoVGV4dHVyZUNvdW50Kys7XG4gICAgICB9XG4gICAgfVxuXG4gICAgdGhpcy5fX2RlcHRoVGV4dHVyZUluZGV4TGlzdCA9IGRlcHRoVGV4dHVyZUluZGV4TGlzdDtcbiAgICB0aGlzLl9fc2V0RGVwdGhUZXh0dXJlSW5kZXhMaXN0KGVudGl0aWVzLCBkZXB0aFRleHR1cmVJbmRleExpc3QsIGFkZGl0aW9uYWxNYXRlcmlhbHMpO1xuICAgIHRoaXMuX19wb2ludExpZ2h0RmFyUGxhbmVMaXN0ID0gcG9pbnRMaWdodEZhclBsYW5lTGlzdDtcbiAgICB0aGlzLl9fc2V0UG9pbnRMaWdodEZhclBsYW5lTGlzdChlbnRpdGllcywgcG9pbnRMaWdodEZhclBsYW5lTGlzdCwgYWRkaXRpb25hbE1hdGVyaWFscyk7XG5cbiAgICByZXR1cm4gZXhwcmVzc2lvbnM7XG4gIH1cblxuICAvKipcbiAgICogQXNzaWducyB0aGUgc2hhZG93IHNsb3RzICh0aGUgaW5kaWNlcyBvZiB0aGUgcGVyLW1hdGVyaWFsIHNoYWRvdyBhcnJheXMpIHRvIHRoZSBsaWdodHMuXG4gICAqXG4gICAqIEEgc2hhZG93IGNhc3RpbmcgbGlnaHQga2VlcHMgdGhlIHNsb3QgZXF1YWwgdG8gaXRzIGNvbXBvbmVudCBTSUQgd2hlbiB0aGUgU0lEIGlzIGJlbG93XG4gICAqIGBDb25maWcubWF4TGlnaHROdW1iZXJgICh0aGUgY29udmVudGlvbiBvZiBtYW51YWwgc2hhZG93IG1hcCBzZXR1cHMpLCBhbmQgdGhlIG90aGVyIHNoYWRvdyBjYXN0aW5nIGxpZ2h0c1xuICAgKiB1c2UgdGhlIGZyZWUgc2xvdHMuIExpZ2h0cyB0aGF0IGRvIG5vdCBjYXN0IHNoYWRvd3MgZ2V0IG5vIHNsb3QuXG4gICAqXG4gICAqIEBwYXJhbSBsaWdodENvbXBvbmVudHMgLSBUaGUgbGl2ZSBsaWdodCBjb21wb25lbnRzXG4gICAqIEBwYXJhbSBoYXNTaGFkb3dDYXN0ZXJzIC0gV2hldGhlciBhbnkgZW50aXR5IGlzIHJlbmRlcmVkIHRvIHRoZSBzaGFkb3cgbWFwc1xuICAgKi9cbiAgcHJpdmF0ZSBfX2Fzc2lnblNoYWRvd1Nsb3RzKGxpZ2h0Q29tcG9uZW50czogTGlnaHRDb21wb25lbnRbXSwgaGFzU2hhZG93Q2FzdGVyczogYm9vbGVhbikge1xuICAgIGNvbnN0IG1heExpZ2h0TnVtYmVyID0gdGhpcy5fX2VuZ2luZS5jb25maWcubWF4TGlnaHROdW1iZXI7XG4gICAgY29uc3QgaXNTbG90VXNlZDogYm9vbGVhbltdID0gbmV3IEFycmF5KG1heExpZ2h0TnVtYmVyKS5maWxsKGZhbHNlKTtcbiAgICBjb25zdCBjYXN0c1NoYWRvdyA9IChsaWdodENvbXBvbmVudDogTGlnaHRDb21wb25lbnQpID0+XG4gICAgICAvLyBXaXRob3V0IGFueSBzaGFkb3cgY2FzdGVyIHRoZSBzaGFkb3cgbWFwIHdvdWxkIHN0YXkgZW1wdHksIHNvIHRoZSBzaGFkb3cgbWFwIGFuZCBibHVyXG4gICAgICAvLyBwYXNzZXMgYXJlIG5vdCBjcmVhdGVkIGF0IGFsbCBhbmQgdGhlIGxpZ2h0IGlzIHRyZWF0ZWQgYXMgbm90IGNhc3Rpbmcgc2hhZG93cy5cbiAgICAgIGhhc1NoYWRvd0Nhc3RlcnMgJiZcbiAgICAgIGxpZ2h0Q29tcG9uZW50LmVuYWJsZSAmJlxuICAgICAgbGlnaHRDb21wb25lbnQuY2FzdFNoYWRvdyAmJlxuICAgICAgKGxpZ2h0Q29tcG9uZW50LnR5cGUgPT09IExpZ2h0VHlwZS5Qb2ludCB8fFxuICAgICAgICBsaWdodENvbXBvbmVudC50eXBlID09PSBMaWdodFR5cGUuU3BvdCB8fFxuICAgICAgICBsaWdodENvbXBvbmVudC50eXBlID09PSBMaWdodFR5cGUuRGlyZWN0aW9uYWwpO1xuXG4gICAgZm9yIChjb25zdCBsaWdodENvbXBvbmVudCBvZiBsaWdodENvbXBvbmVudHMpIHtcbiAgICAgIGNvbnN0IHNpZCA9IGxpZ2h0Q29tcG9uZW50LmNvbXBvbmVudFNJRDtcbiAgICAgIGlmIChjYXN0c1NoYWRvdyhsaWdodENvbXBvbmVudCkgJiYgc2lkIDwgbWF4TGlnaHROdW1iZXIpIHtcbiAgICAgICAgbGlnaHRDb21wb25lbnQuX3NoYWRvd1Nsb3QgPSBzaWQ7XG4gICAgICAgIGlzU2xvdFVzZWRbc2lkXSA9IHRydWU7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBsaWdodENvbXBvbmVudC5fc2hhZG93U2xvdCA9IC0xO1xuICAgICAgfVxuICAgIH1cbiAgICBmb3IgKGNvbnN0IGxpZ2h0Q29tcG9uZW50IG9mIGxpZ2h0Q29tcG9uZW50cykge1xuICAgICAgaWYgKCFjYXN0c1NoYWRvdyhsaWdodENvbXBvbmVudCkgfHwgbGlnaHRDb21wb25lbnQuY29tcG9uZW50U0lEIDwgbWF4TGlnaHROdW1iZXIpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBmcmVlU2xvdCA9IGlzU2xvdFVzZWQuaW5kZXhPZihmYWxzZSk7XG4gICAgICBpZiAoZnJlZVNsb3QgPCAwKSB7XG4gICAgICAgIGlmICghdGhpcy5fX2lzU2hhZG93U2xvdFNob3J0YWdlV2FybmVkKSB7XG4gICAgICAgICAgTG9nZ2VyLmRlZmF1bHQud2FybihcbiAgICAgICAgICAgIGBTaGFkb3dTeXN0ZW06IE1vcmUgdGhhbiBDb25maWcubWF4TGlnaHROdW1iZXIgKCR7bWF4TGlnaHROdW1iZXJ9KSBsaWdodHMgY2FzdCBzaGFkb3dzLiBUaGUgb3RoZXIgbGlnaHRzIGRvIG5vdCBjYXN0IHNoYWRvd3MuYFxuICAgICAgICAgICk7XG4gICAgICAgICAgdGhpcy5fX2lzU2hhZG93U2xvdFNob3J0YWdlV2FybmVkID0gdHJ1ZTtcbiAgICAgICAgfVxuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGxpZ2h0Q29tcG9uZW50Ll9zaGFkb3dTbG90ID0gZnJlZVNsb3Q7XG4gICAgICBpc1Nsb3RVc2VkW2ZyZWVTbG90XSA9IHRydWU7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGJsdXJyZWQgc2hhZG93IG1hcCB0ZXh0dXJlIGZvciBkaXJlY3Rpb25hbCBhbmQgc3BvdCBsaWdodHMgb24gYWxsIGVudGl0eSBtYXRlcmlhbHMuXG4gICAqIENyZWF0ZXMgYSBsaW5lYXIgc2FtcGxlciBhbmQgYXNzaWducyB0aGUgc2hhZG93IG1hcCB0ZXh0dXJlIHRvIHRoZSAnZGVwdGhUZXh0dXJlJyBwYXJhbWV0ZXIuXG4gICAqIEBwYXJhbSBibHVycmVkUmVuZGVyVGFyZ2V0IC0gVGhlIGJsdXJyZWQgc2hhZG93IG1hcCByZW5kZXIgdGFyZ2V0IHRleHR1cmVcbiAgICogQHBhcmFtIGVudGl0aWVzIC0gQXJyYXkgb2Ygc2NlbmUgZ3JhcGggZW50aXRpZXMgdG8gYXBwbHkgdGhlIHNoYWRvdyBtYXAgdG9cbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19zZXRCbHVycmVkU2hhZG93TWFwKFxuICAgIGJsdXJyZWRSZW5kZXJUYXJnZXQ6IFJlbmRlclRhcmdldFRleHR1cmUsXG4gICAgZW50aXRpZXM6IElTY2VuZUdyYXBoRW50aXR5W10sXG4gICAgYWRkaXRpb25hbE1hdGVyaWFsczogcmVhZG9ubHkgTWF0ZXJpYWxbXSA9IFtdXG4gICkge1xuICAgIGNvbnN0IHNhbXBsZXIgPSBuZXcgU2FtcGxlcih0aGlzLl9fZW5naW5lLCB7XG4gICAgICBtaW5GaWx0ZXI6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyLFxuICAgICAgbWFnRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcixcbiAgICAgIHdyYXBTOiBUZXh0dXJlUGFyYW1ldGVyLkNsYW1wVG9FZGdlLFxuICAgICAgd3JhcFQ6IFRleHR1cmVQYXJhbWV0ZXIuQ2xhbXBUb0VkZ2UsXG4gICAgfSk7XG4gICAgc2FtcGxlci5jcmVhdGUoKTtcblxuICAgIGZvciAoY29uc3QgZW50aXR5IG9mIGVudGl0aWVzKSB7XG4gICAgICBjb25zdCBtZXNoQ29tcG9uZW50ID0gZW50aXR5LnRyeVRvR2V0TWVzaCgpO1xuICAgICAgaWYgKG1lc2hDb21wb25lbnQgIT0gbnVsbCAmJiBtZXNoQ29tcG9uZW50Lm1lc2ggIT0gbnVsbCkge1xuICAgICAgICBmb3IgKGxldCBpID0gMDsgaSA8IG1lc2hDb21wb25lbnQubWVzaC5nZXRQcmltaXRpdmVOdW1iZXIoKTsgaSsrKSB7XG4gICAgICAgICAgY29uc3QgcHJpbWl0aXZlID0gbWVzaENvbXBvbmVudC5tZXNoLmdldFByaW1pdGl2ZUF0KGkpO1xuICAgICAgICAgIHNldFBhcmFtQnlOYW1lKHByaW1pdGl2ZS5tYXRlcmlhbCwgJ2RlcHRoVGV4dHVyZScsIHsgdGV4dHVyZTogYmx1cnJlZFJlbmRlclRhcmdldCwgc2FtcGxlcjogc2FtcGxlciB9KTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgICBmb3IgKGNvbnN0IG1hdGVyaWFsIG9mIGFkZGl0aW9uYWxNYXRlcmlhbHMpIHtcbiAgICAgIHNldFBhcmFtQnlOYW1lKG1hdGVyaWFsLCAnZGVwdGhUZXh0dXJlJywgeyB0ZXh0dXJlOiBibHVycmVkUmVuZGVyVGFyZ2V0LCBzYW1wbGVyOiBzYW1wbGVyIH0pO1xuICAgIH1cbiAgICB0aGlzLl9fZGlyZWN0aW9uYWxTaGFkb3dNYXAgPSB7IHRleHR1cmU6IGJsdXJyZWRSZW5kZXJUYXJnZXQsIHNhbXBsZXIgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBibHVycmVkIHBhcmFib2xvaWQgc2hhZG93IG1hcCB0ZXh0dXJlIGZvciBwb2ludCBsaWdodHMgb24gYWxsIGVudGl0eSBtYXRlcmlhbHMuXG4gICAqIENyZWF0ZXMgYSBsaW5lYXIgc2FtcGxlciBhbmQgYXNzaWducyB0aGUgc2hhZG93IG1hcCB0ZXh0dXJlIHRvIHRoZSAncGFyYWJvbG9pZERlcHRoVGV4dHVyZScgcGFyYW1ldGVyLlxuICAgKiBBbHNvIHNldHMgdGhlIFVWIHNjYWxlIHBhcmFtZXRlciBmb3IgcG9pbnQgbGlnaHQgc2hhZG93IG1hcHBpbmcuXG4gICAqIEBwYXJhbSBibHVycmVkUmVuZGVyVGFyZ2V0IC0gVGhlIGJsdXJyZWQgcGFyYWJvbG9pZCBzaGFkb3cgbWFwIHJlbmRlciB0YXJnZXQgdGV4dHVyZVxuICAgKiBAcGFyYW0gZW50aXRpZXMgLSBBcnJheSBvZiBzY2VuZSBncmFwaCBlbnRpdGllcyB0byBhcHBseSB0aGUgc2hhZG93IG1hcCB0b1xuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX3NldFBhcmFib2xvaWRCbHVycmVkU2hhZG93TWFwKFxuICAgIGJsdXJyZWRSZW5kZXJUYXJnZXQ6IFJlbmRlclRhcmdldFRleHR1cmUsXG4gICAgZW50aXRpZXM6IElTY2VuZUdyYXBoRW50aXR5W10sXG4gICAgYWRkaXRpb25hbE1hdGVyaWFsczogcmVhZG9ubHkgTWF0ZXJpYWxbXSA9IFtdXG4gICkge1xuICAgIGNvbnN0IHNhbXBsZXIgPSBuZXcgU2FtcGxlcih0aGlzLl9fZW5naW5lLCB7XG4gICAgICBtaW5GaWx0ZXI6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyLFxuICAgICAgbWFnRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcixcbiAgICAgIHdyYXBTOiBUZXh0dXJlUGFyYW1ldGVyLkNsYW1wVG9FZGdlLFxuICAgICAgd3JhcFQ6IFRleHR1cmVQYXJhbWV0ZXIuQ2xhbXBUb0VkZ2UsXG4gICAgfSk7XG4gICAgc2FtcGxlci5jcmVhdGUoKTtcblxuICAgIGZvciAoY29uc3QgZW50aXR5IG9mIGVudGl0aWVzKSB7XG4gICAgICBjb25zdCBtZXNoQ29tcG9uZW50ID0gZW50aXR5LnRyeVRvR2V0TWVzaCgpO1xuICAgICAgaWYgKG1lc2hDb21wb25lbnQgIT0gbnVsbCAmJiBtZXNoQ29tcG9uZW50Lm1lc2ggIT0gbnVsbCkge1xuICAgICAgICBmb3IgKGxldCBpID0gMDsgaSA8IG1lc2hDb21wb25lbnQubWVzaC5nZXRQcmltaXRpdmVOdW1iZXIoKTsgaSsrKSB7XG4gICAgICAgICAgY29uc3QgcHJpbWl0aXZlID0gbWVzaENvbXBvbmVudC5tZXNoLmdldFByaW1pdGl2ZUF0KGkpO1xuICAgICAgICAgIHNldFBhcmFtQnlOYW1lKHByaW1pdGl2ZS5tYXRlcmlhbCwgJ3BhcmFib2xvaWREZXB0aFRleHR1cmUnLCB7XG4gICAgICAgICAgICB0ZXh0dXJlOiBibHVycmVkUmVuZGVyVGFyZ2V0LFxuICAgICAgICAgICAgc2FtcGxlcjogc2FtcGxlcixcbiAgICAgICAgICB9KTtcbiAgICAgICAgICBzZXRQYXJhbUJ5TmFtZShwcmltaXRpdmUubWF0ZXJpYWwsICdwb2ludExpZ2h0U2hhZG93TWFwVXZTY2FsZScsIDAuOTMpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICAgIGZvciAoY29uc3QgbWF0ZXJpYWwgb2YgYWRkaXRpb25hbE1hdGVyaWFscykge1xuICAgICAgc2V0UGFyYW1CeU5hbWUobWF0ZXJpYWwsICdwYXJhYm9sb2lkRGVwdGhUZXh0dXJlJywgeyB0ZXh0dXJlOiBibHVycmVkUmVuZGVyVGFyZ2V0LCBzYW1wbGVyOiBzYW1wbGVyIH0pO1xuICAgICAgc2V0UGFyYW1CeU5hbWUobWF0ZXJpYWwsICdwb2ludExpZ2h0U2hhZG93TWFwVXZTY2FsZScsIDAuOTMpO1xuICAgIH1cbiAgICB0aGlzLl9fcGFyYWJvbG9pZFNoYWRvd01hcCA9IHsgdGV4dHVyZTogYmx1cnJlZFJlbmRlclRhcmdldCwgc2FtcGxlciB9O1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGRlcHRoIHRleHR1cmUgaW5kZXggbGlzdCBwYXJhbWV0ZXIgb24gYWxsIGVudGl0eSBtYXRlcmlhbHMuXG4gICAqIFRoaXMgcGFyYW1ldGVyIG1hcHMgZWFjaCBsaWdodCB0byBpdHMgY29ycmVzcG9uZGluZyBzaGFkb3cgbWFwIHRleHR1cmUgaW5kZXguXG4gICAqIEBwYXJhbSBlbnRpdGllcyAtIEFycmF5IG9mIHNjZW5lIGdyYXBoIGVudGl0aWVzIHRvIGFwcGx5IHRoZSBpbmRleCBsaXN0IHRvXG4gICAqIEBwYXJhbSBkZXB0aFRleHR1cmVJbmRleExpc3QgLSBBcnJheSBvZiBpbmRpY2VzIG1hcHBpbmcgbGlnaHRzIHRvIHNoYWRvdyBtYXAgdGV4dHVyZXMgKC0xIGZvciBubyBzaGFkb3cpXG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIF9fc2V0RGVwdGhUZXh0dXJlSW5kZXhMaXN0KFxuICAgIGVudGl0aWVzOiBJU2NlbmVHcmFwaEVudGl0eVtdLFxuICAgIGRlcHRoVGV4dHVyZUluZGV4TGlzdDogbnVtYmVyW10sXG4gICAgYWRkaXRpb25hbE1hdGVyaWFsczogcmVhZG9ubHkgTWF0ZXJpYWxbXSA9IFtdXG4gICkge1xuICAgIC8vIHNldFBhcmFtZXRlcigpIGNvcGllcyB0aGUgdmFsdWVzIGludG8gZWFjaCBtYXRlcmlhbCwgc28gb25lIFZlY3Rvck4gY2FuIGJlIHNoYXJlZC5cbiAgICBjb25zdCBpbmRleExpc3QgPSBuZXcgVmVjdG9yTihuZXcgSW50MzJBcnJheShkZXB0aFRleHR1cmVJbmRleExpc3QpKTtcbiAgICBmb3IgKGNvbnN0IGVudGl0eSBvZiBlbnRpdGllcykge1xuICAgICAgY29uc3QgbWVzaENvbXBvbmVudCA9IGVudGl0eS50cnlUb0dldE1lc2goKTtcbiAgICAgIGlmIChtZXNoQ29tcG9uZW50ICE9IG51bGwgJiYgbWVzaENvbXBvbmVudC5tZXNoICE9IG51bGwpIHtcbiAgICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBtZXNoQ29tcG9uZW50Lm1lc2guZ2V0UHJpbWl0aXZlTnVtYmVyKCk7IGkrKykge1xuICAgICAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IG1lc2hDb21wb25lbnQubWVzaC5nZXRQcmltaXRpdmVBdChpKTtcbiAgICAgICAgICBzZXRQYXJhbUJ5TmFtZShwcmltaXRpdmUubWF0ZXJpYWwsICdkZXB0aFRleHR1cmVJbmRleExpc3QnLCBpbmRleExpc3QpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICAgIGZvciAoY29uc3QgbWF0ZXJpYWwgb2YgYWRkaXRpb25hbE1hdGVyaWFscykge1xuICAgICAgc2V0UGFyYW1CeU5hbWUobWF0ZXJpYWwsICdkZXB0aFRleHR1cmVJbmRleExpc3QnLCBpbmRleExpc3QpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHRoZSBmYXIgcGxhbmUgdXNlZCB0byBub3JtYWxpemUgdGhlIHBhcmFib2xvaWQgc2hhZG93IG1hcCBvZiBhIHBvaW50IGxpZ2h0LlxuICAgKlxuICAgKiBUaGUgcHJpb3JpdHkgaXMgdGhlIGV4cGxpY2l0IGBwb2ludExpZ2h0U2hhZG93RmFyUGxhbmVgLCB0aGUgZWZmZWN0aXZlIHJhbmdlIG9mIHRoZVxuICAgKiBsaWdodCwgaXRzIGF1dG9tYXRpYyByYW5nZSwgYW5kIGZpbmFsbHkgdGhlIGZhcnRoZXN0IHNoYWRvdyByZWNlaXZlciBpbiB0aGUgc2NlbmUuXG4gICAqIEEgZmluaXRlIGZhciBwbGFuZSBrZWVwcyB0aGUgY2xlYXJlZCBiYWNrZ3JvdW5kIGRlcHRoIGNsb3NlIHRvIHRoZSBjYXN0ZXJzOyB3aXRoIHRoZVxuICAgKiBsZWdhY3kgdW5saW1pdGVkIGZhciBwbGFuZSBvZiAxMDAwIHRoZSBHYXVzc2lhbiBibHVyIG1peGVzIHRoZSBmYXIgYmFja2dyb3VuZCBpbnRvIHRoZVxuICAgKiBtb21lbnRzIGFuZCB0aGUgc2hhZG93cyBvZiBzY2VuZXMgbXVjaCBzbWFsbGVyIHRoYW4gMTAwMCB1bml0cyBkaXNhcHBlYXIuXG4gICAqXG4gICAqIEBwYXJhbSBsaWdodENvbXBvbmVudCAtIFRoZSBwb2ludCBsaWdodCBjb21wb25lbnRcbiAgICogQHBhcmFtIGVudGl0aWVzIC0gVGhlIGVudGl0aWVzIGluIHRoZSBzY2VuZSAodXNlZCBmb3IgdGhlIGF1dG9tYXRpYyBmYXIgcGxhbmUpXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0UG9pbnRMaWdodEZhclBsYW5lKGxpZ2h0Q29tcG9uZW50OiBMaWdodENvbXBvbmVudCwgZW50aXRpZXM6IElTY2VuZUdyYXBoRW50aXR5W10pIHtcbiAgICBjb25zdCBleHBsaWNpdEZhclBsYW5lID0gbGlnaHRDb21wb25lbnQucG9pbnRMaWdodFNoYWRvd0ZhclBsYW5lO1xuICAgIGlmIChleHBsaWNpdEZhclBsYW5lID4gMCkge1xuICAgICAgcmV0dXJuIGV4cGxpY2l0RmFyUGxhbmU7XG4gICAgfVxuICAgIGlmIChsaWdodENvbXBvbmVudC5yYW5nZSA+IDApIHtcbiAgICAgIHJldHVybiBsaWdodENvbXBvbmVudC5yYW5nZTtcbiAgICB9XG4gICAgLy8gVGhlIGVmZmVjdGl2ZSByYW5nZSBpbmNsdWRlcyB0aGUgYXV0b21hdGljIHJhbmdlIChDb25maWcubGlnaHRBdXRvUmFuZ2VUaHJlc2hvbGQpIGFuZFxuICAgIC8vIENvbmZpZy5saWdodFJhbmdlU2NhbGUuIFRoYXQgcmFuZ2UgaXMgYSBsaWdodC1jdWxsaW5nL3NoYWRpbmcgYm91bmQsIG5vdCBhIHNjZW5lIGJvdW5kOiB3aXRoXG4gICAgLy8gdGhlIGVkaXRvcidzIHRocmVzaG9sZCBvZiAwLjAxIGFuIGludGVuc2l0eS0yMCBsaWdodCBnZXRzIGEgcmFuZ2Ugb2YgNDQuNyBldmVuIGluIGEgc2NlbmVcbiAgICAvLyBvbmx5IGEgZmV3IHVuaXRzIGxhcmdlLiBGaXQgdGhlIGZhciBwbGFuZSB0byB0aGUgcmVjZWl2ZXJzIGluc3RlYWQgYW5kIHVzZSB0aGUgZWZmZWN0aXZlXG4gICAgLy8gcmFuZ2Ugb25seSBhcyBhbiB1cHBlciBib3VuZCAocmVjZWl2ZXJzIGJleW9uZCBpdCBhcmUgdW5saXQgYW55d2F5KS5cbiAgICBjb25zdCBzY2VuZUZhclBsYW5lID0gdGhpcy5fX2dldFNjZW5lRmFyUGxhbmVGb3JQb2ludExpZ2h0KGxpZ2h0Q29tcG9uZW50LCBlbnRpdGllcyk7XG4gICAgY29uc3QgZWZmZWN0aXZlUmFuZ2UgPSBsaWdodENvbXBvbmVudC5fbGlnaHRQcm9wZXJ0eUZvckdwdS5fdlsxXTtcbiAgICBpZiAoZWZmZWN0aXZlUmFuZ2UgPiAwKSB7XG4gICAgICByZXR1cm4gTWF0aC5taW4oc2NlbmVGYXJQbGFuZSwgZWZmZWN0aXZlUmFuZ2UpO1xuICAgIH1cbiAgICByZXR1cm4gc2NlbmVGYXJQbGFuZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIGEgZmFyIHBsYW5lIHRoYXQgY292ZXJzIGV2ZXJ5IHNoYWRvdyByZWNlaXZlciBvZiBhbiB1bmxpbWl0ZWQgcG9pbnQgbGlnaHQuXG4gICAqXG4gICAqIFRoZSBmYXJ0aGVzdCBjb3JuZXIgb2YgdGhlIG1lcmdlZCBBQUJCcyBpcyB1c2VkIHNvIHRoYXQgcmVjZWl2ZXJzIGF0IHRoZSBmYXIgc2lkZSBvZlxuICAgKiBhbiBvYmplY3QgYXJlIHN0aWxsIGluc2lkZSB0aGUgc2hhZG93IG1hcC4gQmFja2dyb3VuZCBhc3NldHMgYW5kIGxpZ2h0IGdpem1vcyBhcmVcbiAgICogaWdub3JlZC4gV2hlbiB0aGUgc2NlbmUgaGFzIG5vIHJlY2VpdmVyLCB0aGUgbGVnYWN5IHZhbHVlIGlzIGtlcHQuXG4gICAqXG4gICAqIEBwYXJhbSBsaWdodENvbXBvbmVudCAtIFRoZSBwb2ludCBsaWdodCBjb21wb25lbnRcbiAgICogQHBhcmFtIGVudGl0aWVzIC0gVGhlIGVudGl0aWVzIGluIHRoZSBzY2VuZVxuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldFNjZW5lRmFyUGxhbmVGb3JQb2ludExpZ2h0KGxpZ2h0Q29tcG9uZW50OiBMaWdodENvbXBvbmVudCwgZW50aXRpZXM6IElTY2VuZUdyYXBoRW50aXR5W10pOiBudW1iZXIge1xuICAgIGNvbnN0IGxpZ2h0UG9zaXRpb25BcnJheSA9IGxpZ2h0Q29tcG9uZW50Ll9saWdodFBvc2l0aW9uRm9yR3B1Ll92O1xuICAgIGNvbnN0IGxpZ2h0UG9zaXRpb24gPSB7XG4gICAgICB4OiBsaWdodFBvc2l0aW9uQXJyYXlbMF0sXG4gICAgICB5OiBsaWdodFBvc2l0aW9uQXJyYXlbMV0sXG4gICAgICB6OiBsaWdodFBvc2l0aW9uQXJyYXlbMl0sXG4gICAgfTtcbiAgICBsZXQgZmFydGhlc3REaXN0YW5jZVNxdWFyZWQgPSAwO1xuICAgIGNvbnN0IHJlY2VpdmVycyA9IGVudGl0aWVzLmZpbHRlcihlbnRpdHkgPT4gaXNTaGFkb3dDYXN0ZXIoZW50aXR5KSAmJiAhaXNMaWdodEVudGl0eShlbnRpdHkpKTtcbiAgICBmb3IgKGNvbnN0IGVudGl0eSBvZiByZWNlaXZlcnMpIHtcbiAgICAgIGNvbnN0IHNjZW5lR3JhcGggPSBlbnRpdHkuZ2V0U2NlbmVHcmFwaCgpO1xuICAgICAgaWYgKCFzY2VuZUdyYXBoLmlzVmlzaWJsZSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IGFhYmIgPSBzY2VuZUdyYXBoLndvcmxkTWVyZ2VkQUFCQjtcbiAgICAgIGlmIChhYWJiICE9IG51bGwgJiYgIWFhYmIuaXNWYW5pbGxhKCkpIHtcbiAgICAgICAgY29uc3QgbWluID0gYWFiYi5taW5Qb2ludDtcbiAgICAgICAgY29uc3QgbWF4ID0gYWFiYi5tYXhQb2ludDtcbiAgICAgICAgY29uc3QgZHggPSBNYXRoLm1heChNYXRoLmFicyhsaWdodFBvc2l0aW9uLnggLSBtaW4ueCksIE1hdGguYWJzKGxpZ2h0UG9zaXRpb24ueCAtIG1heC54KSk7XG4gICAgICAgIGNvbnN0IGR5ID0gTWF0aC5tYXgoTWF0aC5hYnMobGlnaHRQb3NpdGlvbi55IC0gbWluLnkpLCBNYXRoLmFicyhsaWdodFBvc2l0aW9uLnkgLSBtYXgueSkpO1xuICAgICAgICBjb25zdCBkeiA9IE1hdGgubWF4KE1hdGguYWJzKGxpZ2h0UG9zaXRpb24ueiAtIG1pbi56KSwgTWF0aC5hYnMobGlnaHRQb3NpdGlvbi56IC0gbWF4LnopKTtcbiAgICAgICAgZmFydGhlc3REaXN0YW5jZVNxdWFyZWQgPSBNYXRoLm1heChmYXJ0aGVzdERpc3RhbmNlU3F1YXJlZCwgZHggKiBkeCArIGR5ICogZHkgKyBkeiAqIGR6KTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGNvbnN0IHBvc2l0aW9uID0gc2NlbmVHcmFwaC53b3JsZFBvc2l0aW9uO1xuICAgICAgICBjb25zdCBkeCA9IHBvc2l0aW9uLnggLSBsaWdodFBvc2l0aW9uLng7XG4gICAgICAgIGNvbnN0IGR5ID0gcG9zaXRpb24ueSAtIGxpZ2h0UG9zaXRpb24ueTtcbiAgICAgICAgY29uc3QgZHogPSBwb3NpdGlvbi56IC0gbGlnaHRQb3NpdGlvbi56O1xuICAgICAgICBmYXJ0aGVzdERpc3RhbmNlU3F1YXJlZCA9IE1hdGgubWF4KGZhcnRoZXN0RGlzdGFuY2VTcXVhcmVkLCBkeCAqIGR4ICsgZHkgKiBkeSArIGR6ICogZHopO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIFJheW1hcmNoaW5nIHJlY2VpdmVycyBhcmUgbm90IGluIHRoZSByZW5kZXIgZXhwcmVzc2lvbnMnIGVudGl0eSBsaXN0LlxuICAgIGNvbnN0IHJheW1hcmNoaW5nQ29tcG9uZW50cyA9IHRoaXMuX19lbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnRzV2l0aFR5cGUoXG4gICAgICBSYXltYXJjaGluZ0NvbXBvbmVudFxuICAgICkgYXMgUmF5bWFyY2hpbmdDb21wb25lbnRbXTtcbiAgICBmb3IgKGNvbnN0IHJheW1hcmNoaW5nQ29tcG9uZW50IG9mIHJheW1hcmNoaW5nQ29tcG9uZW50cykge1xuICAgICAgY29uc3QgcmF5bWFyY2hpbmdTY2VuZUdyYXBoID0gcmF5bWFyY2hpbmdDb21wb25lbnQuZW50aXR5LnRyeVRvR2V0U2NlbmVHcmFwaCgpO1xuICAgICAgaWYgKHJheW1hcmNoaW5nU2NlbmVHcmFwaCA9PSBudWxsIHx8ICFyYXltYXJjaGluZ1NjZW5lR3JhcGguaXNWaXNpYmxlKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgYWFiYiA9IHJheW1hcmNoaW5nQ29tcG9uZW50LmNhbGNXb3JsZEFBQkIoKTtcbiAgICAgIGlmIChhYWJiID09IG51bGwgfHwgYWFiYi5pc1ZhbmlsbGEoKSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IG1pbiA9IGFhYmIubWluUG9pbnQ7XG4gICAgICBjb25zdCBtYXggPSBhYWJiLm1heFBvaW50O1xuICAgICAgY29uc3QgZHggPSBNYXRoLm1heChNYXRoLmFicyhsaWdodFBvc2l0aW9uLnggLSBtaW4ueCksIE1hdGguYWJzKGxpZ2h0UG9zaXRpb24ueCAtIG1heC54KSk7XG4gICAgICBjb25zdCBkeSA9IE1hdGgubWF4KE1hdGguYWJzKGxpZ2h0UG9zaXRpb24ueSAtIG1pbi55KSwgTWF0aC5hYnMobGlnaHRQb3NpdGlvbi55IC0gbWF4LnkpKTtcbiAgICAgIGNvbnN0IGR6ID0gTWF0aC5tYXgoTWF0aC5hYnMobGlnaHRQb3NpdGlvbi56IC0gbWluLnopLCBNYXRoLmFicyhsaWdodFBvc2l0aW9uLnogLSBtYXgueikpO1xuICAgICAgZmFydGhlc3REaXN0YW5jZVNxdWFyZWQgPSBNYXRoLm1heChmYXJ0aGVzdERpc3RhbmNlU3F1YXJlZCwgZHggKiBkeCArIGR5ICogZHkgKyBkeiAqIGR6KTtcbiAgICB9XG5cbiAgICBpZiAoZmFydGhlc3REaXN0YW5jZVNxdWFyZWQgPD0gMCkge1xuICAgICAgcmV0dXJuIDEwMDA7XG4gICAgfVxuICAgIC8vIEEgc21hbGwgbWFyZ2luIGtlZXBzIHRoZSBmYXJ0aGVzdCByZWNlaXZlciBpbnNpZGUgdGhlIHNoYWRvdyBtYXAuXG4gICAgcmV0dXJuIE1hdGguc3FydChmYXJ0aGVzdERpc3RhbmNlU3F1YXJlZCkgKiAxLjA1ICsgMC4xO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZXMgdGhlIHBlci1zbG90IGZhciBwbGFuZXMgb2YgdGhlIHBvaW50IGxpZ2h0IHNoYWRvdyBtYXBzIHdoZW4gdGhleSBjaGFuZ2UuXG4gICAqIENhbGxpbmcgdGhpcyBldmVyeSBmcmFtZSBrZWVwcyB0aGUgYXV0b21hdGljIGZhciBwbGFuZSBpbiBzeW5jIHdpdGggbW92aW5nIGxpZ2h0cyxcbiAgICogY2FzdGVycyBhbmQgcmVjZWl2ZXJzIHdpdGhvdXQgcmVidWlsZGluZyB0aGUgc2hhZG93IGV4cHJlc3Npb25zLlxuICAgKlxuICAgKiBAcGFyYW0gZW50aXRpZXMgLSBUaGUgZW50aXRpZXMgaW4gdGhlIHNjZW5lXG4gICAqIEBwYXJhbSBhZGRpdGlvbmFsTWF0ZXJpYWxzIC0gTWF0ZXJpYWxzIHRoYXQgYXJlIG5vdCByZWFjaGVkIHRocm91Z2ggdGhlIGVudGl0aWVzXG4gICAqICAgKGZvciBleGFtcGxlIHRoZSByYXltYXJjaGluZyBtYXRlcmlhbClcbiAgICovXG4gIHB1YmxpYyB1cGRhdGVQb2ludExpZ2h0RmFyUGxhbmVzKGVudGl0aWVzOiBJU2NlbmVHcmFwaEVudGl0eVtdLCBhZGRpdGlvbmFsTWF0ZXJpYWxzOiByZWFkb25seSBNYXRlcmlhbFtdID0gW10pIHtcbiAgICBpZiAodGhpcy5fX2VuZ2luZS5jb25maWcubWF4TGlnaHROdW1iZXIgPD0gMCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCBsaWdodENvbXBvbmVudHMgPSB0aGlzLl9fZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50c1dpdGhUeXBlKExpZ2h0Q29tcG9uZW50KSBhcyBMaWdodENvbXBvbmVudFtdO1xuICAgIGNvbnN0IHBvaW50TGlnaHRzID0gbGlnaHRDb21wb25lbnRzLmZpbHRlcihcbiAgICAgIGxpZ2h0Q29tcG9uZW50ID0+XG4gICAgICAgIGxpZ2h0Q29tcG9uZW50LnR5cGUgPT09IExpZ2h0VHlwZS5Qb2ludCAmJlxuICAgICAgICBsaWdodENvbXBvbmVudC5lbmFibGUgJiZcbiAgICAgICAgbGlnaHRDb21wb25lbnQuY2FzdFNoYWRvdyAmJlxuICAgICAgICBsaWdodENvbXBvbmVudC5fc2hhZG93U2xvdCA+PSAwXG4gICAgKTtcbiAgICBpZiAocG9pbnRMaWdodHMubGVuZ3RoID09PSAwKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgbWF4TGlnaHROdW1iZXIgPSB0aGlzLl9fZW5naW5lLmNvbmZpZy5tYXhMaWdodE51bWJlcjtcbiAgICBjb25zdCBuZXdMaXN0OiBudW1iZXJbXSA9IG5ldyBBcnJheShtYXhMaWdodE51bWJlcikuZmlsbCgxMDAwKTtcbiAgICBmb3IgKGNvbnN0IGxpZ2h0Q29tcG9uZW50IG9mIHBvaW50TGlnaHRzKSB7XG4gICAgICBuZXdMaXN0W2xpZ2h0Q29tcG9uZW50Ll9zaGFkb3dTbG90XSA9IHRoaXMuX19nZXRQb2ludExpZ2h0RmFyUGxhbmUobGlnaHRDb21wb25lbnQsIGVudGl0aWVzKTtcbiAgICB9XG5cbiAgICBsZXQgY2hhbmdlZCA9IHRoaXMuX19wb2ludExpZ2h0RmFyUGxhbmVMaXN0Lmxlbmd0aCAhPT0gbWF4TGlnaHROdW1iZXI7XG4gICAgaWYgKCFjaGFuZ2VkKSB7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IG1heExpZ2h0TnVtYmVyOyBpKyspIHtcbiAgICAgICAgaWYgKE1hdGguYWJzKG5ld0xpc3RbaV0gLSB0aGlzLl9fcG9pbnRMaWdodEZhclBsYW5lTGlzdFtpXSkgPiAxZS00KSB7XG4gICAgICAgICAgY2hhbmdlZCA9IHRydWU7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgaWYgKCFjaGFuZ2VkKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgZm9yIChjb25zdCBsaWdodENvbXBvbmVudCBvZiBwb2ludExpZ2h0cykge1xuICAgICAgY29uc3Qgc2hhZG93U2xvdCA9IGxpZ2h0Q29tcG9uZW50Ll9zaGFkb3dTbG90O1xuICAgICAgdGhpcy5fX3BvaW50U2hhZG93TWFwLnNldEZhclBsYW5lKHNoYWRvd1Nsb3QsIG5ld0xpc3Rbc2hhZG93U2xvdF0pO1xuICAgICAgLy8gVGhlIFNERiBjYXN0ZXIgbWF0ZXJpYWxzIGhvbGQgdGhlIGZhciBwbGFuZSBwZXIgc2xvdCBhcyBhIG1hdGVyaWFsIHBhcmFtZXRlci5cbiAgICAgIHRoaXMuX19yYXltYXJjaGluZ1NoYWRvd1Bhc3NQcm92aWRlcj8udXBkYXRlUG9pbnRMaWdodEZhclBsYW5lPy4oc2hhZG93U2xvdCwgbmV3TGlzdFtzaGFkb3dTbG90XSk7XG4gICAgfVxuICAgIHRoaXMuX19wb2ludExpZ2h0RmFyUGxhbmVMaXN0ID0gbmV3TGlzdDtcbiAgICB0aGlzLl9fc2V0UG9pbnRMaWdodEZhclBsYW5lTGlzdChlbnRpdGllcywgbmV3TGlzdCwgYWRkaXRpb25hbE1hdGVyaWFscyk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgcGVyLXNoYWRvdy1zbG90IGZhciBwbGFuZXMgb2YgdGhlIHBhcmFib2xvaWQgc2hhZG93IG1hcHMgb24gYWxsIGVudGl0eSBtYXRlcmlhbHMuXG4gICAqIEBwYXJhbSBlbnRpdGllcyAtIEFycmF5IG9mIHNjZW5lIGdyYXBoIGVudGl0aWVzIHRvIGFwcGx5IHRoZSBmYXIgcGxhbmVzIHRvXG4gICAqIEBwYXJhbSBwb2ludExpZ2h0RmFyUGxhbmVMaXN0IC0gRmFyIHBsYW5lIG9mIGVhY2ggc2hhZG93IHNsb3QgKDEwMDAgZm9yIHNsb3RzIHdpdGhvdXQgYSBwb2ludCBsaWdodClcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19zZXRQb2ludExpZ2h0RmFyUGxhbmVMaXN0KFxuICAgIGVudGl0aWVzOiBJU2NlbmVHcmFwaEVudGl0eVtdLFxuICAgIHBvaW50TGlnaHRGYXJQbGFuZUxpc3Q6IG51bWJlcltdLFxuICAgIGFkZGl0aW9uYWxNYXRlcmlhbHM6IHJlYWRvbmx5IE1hdGVyaWFsW10gPSBbXVxuICApIHtcbiAgICAvLyBzZXRQYXJhbWV0ZXIoKSBjb3BpZXMgdGhlIHZhbHVlcyBpbnRvIGVhY2ggbWF0ZXJpYWwsIHNvIG9uZSBWZWN0b3JOIGNhbiBiZSBzaGFyZWQuXG4gICAgY29uc3QgZmFyUGxhbmVMaXN0ID0gbmV3IFZlY3Rvck4obmV3IEZsb2F0MzJBcnJheShwb2ludExpZ2h0RmFyUGxhbmVMaXN0KSk7XG4gICAgZm9yIChjb25zdCBlbnRpdHkgb2YgZW50aXRpZXMpIHtcbiAgICAgIGNvbnN0IG1lc2hDb21wb25lbnQgPSBlbnRpdHkudHJ5VG9HZXRNZXNoKCk7XG4gICAgICBpZiAobWVzaENvbXBvbmVudCAhPSBudWxsICYmIG1lc2hDb21wb25lbnQubWVzaCAhPSBudWxsKSB7XG4gICAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbWVzaENvbXBvbmVudC5tZXNoLmdldFByaW1pdGl2ZU51bWJlcigpOyBpKyspIHtcbiAgICAgICAgICBjb25zdCBwcmltaXRpdmUgPSBtZXNoQ29tcG9uZW50Lm1lc2guZ2V0UHJpbWl0aXZlQXQoaSk7XG4gICAgICAgICAgc2V0UGFyYW1CeU5hbWUocHJpbWl0aXZlLm1hdGVyaWFsLCAncG9pbnRMaWdodEZhclBsYW5lJywgZmFyUGxhbmVMaXN0KTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgICBmb3IgKGNvbnN0IG1hdGVyaWFsIG9mIGFkZGl0aW9uYWxNYXRlcmlhbHMpIHtcbiAgICAgIHNldFBhcmFtQnlOYW1lKG1hdGVyaWFsLCAncG9pbnRMaWdodEZhclBsYW5lJywgZmFyUGxhbmVMaXN0KTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogRml0cyB0aGUgek5lYXIgb2YgdGhlIHNwb3QgbGlnaHQgc2hhZG93IGNhbWVyYXMgdG8gdGhlIHNjZW5lLlxuICAgKlxuICAgKiBBIHBlcnNwZWN0aXZlIHNoYWRvdyBtYXAgc3BlbmRzIG1vc3Qgb2YgaXRzIGRlcHRoIHJhbmdlIG5lYXIgdGhlIGZhciBwbGFuZSwgd2hpY2ggbWFrZXNcbiAgICogdmFyaWFuY2Ugc2hhZG93IG1hcHMgc2hhbGxvdy4gU2V0dGluZyB6TmVhciBiZWxvdyB0aGUgbmVhcmVzdCBjYXN0ZXIgbWFrZXMgdGhlIGRlcHRoXG4gICAqIGRpc3RyaWJ1dGlvbiBtb3JlIGxpbmVhci4gVGhlIHZhbHVlIGlzIGxpbWl0ZWQgdG8gNSUgb2YgdGhlIGxpZ2h0IHJhbmdlIGFuZCB0byAxLjAgc29cbiAgICogdGhhdCBpdCBzdGF5cyBjb25zZXJ2YXRpdmUuXG4gICAqXG4gICAqIEBwYXJhbSBlbnRpdGllcyAtIFRoZSBlbnRpdGllcyBpbiB0aGUgc2NlbmVcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX191cGRhdGVTcG90TGlnaHRTaGFkb3daTmVhcihlbnRpdGllczogSVNjZW5lR3JhcGhFbnRpdHlbXSkge1xuICAgIHVwZGF0ZVNwb3RMaWdodFNoYWRvd1pOZWFyKHRoaXMuX19lbmdpbmUsIGVudGl0aWVzKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBkZXB0aCBiaWFzIHByb2plY3Rpb24tdmlldyBtYXRyaWNlcyBmb3Igc2hhZG93IG1hcHBpbmcgb24gYWxsIFBCUiBtYXRlcmlhbHMuXG4gICAqIENhbGN1bGF0ZXMgYW5kIGFwcGxpZXMgYmlhcyBtYXRyaWNlcyBmb3IgZGlyZWN0aW9uYWwgYW5kIHNwb3QgbGlnaHRzIHRvIHJlZHVjZSBzaGFkb3cgYWNuZS5cbiAgICogQHBhcmFtIGVudGl0aWVzIC0gQXJyYXkgb2Ygc2NlbmUgZ3JhcGggZW50aXRpZXMgdG8gYXBwbHkgdGhlIGJpYXMgbWF0cmljZXMgdG9cbiAgICovXG4gIHB1YmxpYyBzZXREZXB0aEJpYXNQVihlbnRpdGllczogSVNjZW5lR3JhcGhFbnRpdHlbXSwgYWRkaXRpb25hbE1hdGVyaWFsczogcmVhZG9ubHkgTWF0ZXJpYWxbXSA9IFtdKSB7XG4gICAgLy8gVGhlIG1hdGVyaWFscyBoYXZlIG5vIGRlcHRoQmlhc1BWIHBhcmFtZXRlciB3aGVuIHRoZXJlIGFyZSBubyBzaGFkb3cgc2xvdHMuXG4gICAgaWYgKHRoaXMuX19lbmdpbmUuY29uZmlnLm1heExpZ2h0TnVtYmVyIDw9IDApIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICAvLyBBdXRvLWZpdCBEaXJlY3Rpb25hbExpZ2h0IHNoYWRvdyBjYW1lcmEgdm9sdW1lIHRvIGNvdmVyIHRoZSB3aG9sZSBzY2VuZS5cbiAgICAvLyBOb3RlOiBUaGlzIGRvZXMgbm90IG1vdmUgdGhlIGxpZ2h0OyBpdCBvbmx5IGFkanVzdHMgc2hhZG93QXJlYVNpemVGb3JEaXJlY3Rpb25hbExpZ2h0IGFuZCByYW5nZS5cbiAgICB0aGlzLl9fZGlyZWN0aW9uYWxBdXRvRml0LnVwZGF0ZShlbnRpdGllcyk7XG4gICAgdGhpcy5fX3VwZGF0ZVNwb3RMaWdodFNoYWRvd1pOZWFyKGVudGl0aWVzKTtcbiAgICB0aGlzLnVwZGF0ZVBvaW50TGlnaHRGYXJQbGFuZXMoZW50aXRpZXMsIGFkZGl0aW9uYWxNYXRlcmlhbHMpO1xuXG4gICAgLy8gVGhpcyBydW5zIGV2ZXJ5IGZyYW1lLCBzbyB0aGUgYXJyYXlzIGFuZCB0aGUgVmVjdG9yTiBhcmUgcmV1c2VkLiBzZXRQYXJhbWV0ZXIoKSBjb3BpZXMgdGhlXG4gICAgLy8gdmFsdWVzIGludG8gdGhlIG1hdGVyaWFsJ3Mgb3duIHZhcmlhYmxlLCBzbyBzaGFyaW5nIG9uZSBWZWN0b3JOIGJldHdlZW4gbWF0ZXJpYWxzIGlzIHNhZmUuXG4gICAgLy8gVGhlIG1hdHJpY2VzIGFyZSBjb21wdXRlZCBpbnRvIGEgc2NyYXRjaCBidWZmZXIgZmlyc3Qgc28gdGhhdCBhIGNoYW5nZSBjYW4gYmUgZGV0ZWN0ZWQuXG4gICAgY29uc3QgYXJyYXlMZW5ndGggPSB0aGlzLl9fZW5naW5lLmNvbmZpZy5tYXhMaWdodE51bWJlciAqIDE2O1xuICAgIGxldCBmbG9hdDMyQXJyYXkgPSB0aGlzLl9fZGVwdGhCaWFzUFZBcnJheTtcbiAgICBsZXQgZGVwdGhCaWFzUFYgPSB0aGlzLl9fZGVwdGhCaWFzUFY7XG4gICAgbGV0IHNjcmF0Y2ggPSB0aGlzLl9fZGVwdGhCaWFzUFZTY3JhdGNoO1xuICAgIGlmIChmbG9hdDMyQXJyYXkgPT0gbnVsbCB8fCBkZXB0aEJpYXNQViA9PSBudWxsIHx8IHNjcmF0Y2ggPT0gbnVsbCB8fCBmbG9hdDMyQXJyYXkubGVuZ3RoICE9PSBhcnJheUxlbmd0aCkge1xuICAgICAgZmxvYXQzMkFycmF5ID0gbmV3IEZsb2F0MzJBcnJheShhcnJheUxlbmd0aCk7XG4gICAgICBkZXB0aEJpYXNQViA9IG5ldyBWZWN0b3JOKGZsb2F0MzJBcnJheSk7XG4gICAgICBzY3JhdGNoID0gbmV3IEZsb2F0MzJBcnJheShhcnJheUxlbmd0aCk7XG4gICAgICB0aGlzLl9fZGVwdGhCaWFzUFZBcnJheSA9IGZsb2F0MzJBcnJheTtcbiAgICAgIHRoaXMuX19kZXB0aEJpYXNQViA9IGRlcHRoQmlhc1BWO1xuICAgICAgdGhpcy5fX2RlcHRoQmlhc1BWU2NyYXRjaCA9IHNjcmF0Y2g7XG4gICAgICB0aGlzLl9fZGVwdGhCaWFzUFZWZXJzaW9uKys7XG4gICAgfSBlbHNlIHtcbiAgICAgIHNjcmF0Y2guZmlsbCgwKTtcbiAgICB9XG5cbiAgICAvLyBJdGVyYXRlIHRoZSBpbnRlcm5hbCBjb21wb25lbnQgYXJyYXkgaW5zdGVhZCBvZiBnZXRDb21wb25lbnRzV2l0aFR5cGUoKSwgd2hpY2ggYWxsb2NhdGVzIGFcbiAgICAvLyBmaWx0ZXJlZCBjb3B5LiBUaGUgbWF0cml4IG9mIGEgbGlnaHQgaXMgc3RvcmVkIGF0IGl0cyBzaGFkb3cgc2xvdC5cbiAgICBjb25zdCBsaWdodENvbXBvbmVudHMgPSB0aGlzLl9fZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuX2dldENvbXBvbmVudHMoTGlnaHRDb21wb25lbnQpIGFzXG4gICAgICB8IChMaWdodENvbXBvbmVudCB8IHVuZGVmaW5lZClbXVxuICAgICAgfCB1bmRlZmluZWQ7XG4gICAgaWYgKGxpZ2h0Q29tcG9uZW50cyAhPSBudWxsKSB7XG4gICAgICBjb25zdCBtYXhMaWdodE51bWJlciA9IHRoaXMuX19lbmdpbmUuY29uZmlnLm1heExpZ2h0TnVtYmVyO1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBsaWdodENvbXBvbmVudHMubGVuZ3RoOyBpKyspIHtcbiAgICAgICAgY29uc3QgbGlnaHRDb21wb25lbnQgPSBsaWdodENvbXBvbmVudHNbaV07XG4gICAgICAgIGlmIChsaWdodENvbXBvbmVudCA9PSBudWxsKSB7XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cbiAgICAgICAgY29uc3Qgc2hhZG93U2xvdCA9IGxpZ2h0Q29tcG9uZW50Ll9zaGFkb3dTbG90O1xuICAgICAgICBpZiAoc2hhZG93U2xvdCA8IDAgfHwgc2hhZG93U2xvdCA+PSBtYXhMaWdodE51bWJlcikge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIGlmIChsaWdodENvbXBvbmVudC50eXBlID09PSBMaWdodFR5cGUuRGlyZWN0aW9uYWwgfHwgbGlnaHRDb21wb25lbnQudHlwZSA9PT0gTGlnaHRUeXBlLlNwb3QpIHtcbiAgICAgICAgICBjb25zdCBsaWdodEVudGl0eSA9IGxpZ2h0Q29tcG9uZW50LmVudGl0eSBhcyBJU2NlbmVHcmFwaEVudGl0eSAmIElMaWdodEVudGl0eU1ldGhvZHMgJiBJQ2FtZXJhRW50aXR5TWV0aG9kcztcbiAgICAgICAgICBjb25zdCBjYW1lcmFDb21wb25lbnQgPSBsaWdodEVudGl0eS50cnlUb0dldENhbWVyYSgpO1xuICAgICAgICAgIGlmIChjYW1lcmFDb21wb25lbnQgIT0gbnVsbCkge1xuICAgICAgICAgICAgY29uc3QgYmlhc1ZpZXdQcm9qZWN0aW9uTWF0cml4ID0gY2FtZXJhQ29tcG9uZW50LmJpYXNWaWV3UHJvamVjdGlvbk1hdHJpeDtcbiAgICAgICAgICAgIHNjcmF0Y2guc2V0KGJpYXNWaWV3UHJvamVjdGlvbk1hdHJpeC5fdiwgc2hhZG93U2xvdCAqIDE2KTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG5cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGFycmF5TGVuZ3RoOyBpKyspIHtcbiAgICAgIGlmIChzY3JhdGNoW2ldICE9PSBmbG9hdDMyQXJyYXlbaV0pIHtcbiAgICAgICAgZmxvYXQzMkFycmF5LnNldChzY3JhdGNoKTtcbiAgICAgICAgdGhpcy5fX2RlcHRoQmlhc1BWVmVyc2lvbisrO1xuICAgICAgICBicmVhaztcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBXcml0aW5nIHRoZSBwYXJhbWV0ZXIgY29zdHMgYSBjb21wYXJpc29uIG9mIG1heExpZ2h0TnVtYmVyICogMTYgZmxvYXRzIHBlciBtYXRlcmlhbCwgd2hpY2hcbiAgICAvLyBkb21pbmF0ZXMgdGhlIGZyYW1lIGluIHNjZW5lcyB3aXRoIHRob3VzYW5kcyBvZiBtYXRlcmlhbHMuIEVhY2ggbWF0ZXJpYWwgaXMgd3JpdHRlbiBvbmx5XG4gICAgLy8gd2hlbiB0aGUgbWF0cmljZXMgY2hhbmdlZCBvciB3aGVuIHRoZSBtYXRlcmlhbCBoYXMgbm90IHJlY2VpdmVkIHRoZSBjdXJyZW50IHZhbHVlcyB5ZXRcbiAgICAvLyAoZS5nLiBhIG5ld2x5IGNyZWF0ZWQgb3IgbmV3bHkgYXNzaWduZWQgbWF0ZXJpYWwpLlxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgZW50aXRpZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IG1lc2hDb21wb25lbnQgPSBlbnRpdGllc1tpXS50cnlUb0dldE1lc2goKTtcbiAgICAgIGNvbnN0IG1lc2ggPSBtZXNoQ29tcG9uZW50Py5tZXNoO1xuICAgICAgaWYgKG1lc2ggIT0gbnVsbCkge1xuICAgICAgICBjb25zdCBwcmltaXRpdmVOdW1iZXIgPSBtZXNoLmdldFByaW1pdGl2ZU51bWJlcigpO1xuICAgICAgICBmb3IgKGxldCBqID0gMDsgaiA8IHByaW1pdGl2ZU51bWJlcjsgaisrKSB7XG4gICAgICAgICAgdGhpcy5fX3VwZGF0ZURlcHRoQmlhc1BWT2ZNYXRlcmlhbChtZXNoLmdldFByaW1pdGl2ZUF0KGopLm1hdGVyaWFsLCBkZXB0aEJpYXNQVik7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgZm9yIChjb25zdCBtYXRlcmlhbCBvZiBhZGRpdGlvbmFsTWF0ZXJpYWxzKSB7XG4gICAgICB0aGlzLl9fdXBkYXRlRGVwdGhCaWFzUFZPZk1hdGVyaWFsKG1hdGVyaWFsLCBkZXB0aEJpYXNQVik7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGN1cnJlbnQgYmlhcyBtYXRyaWNlcyBvbiBhIG1hdGVyaWFsIHRoYXQgaGFzIG5vdCByZWNlaXZlZCB0aGVtIHlldC5cbiAgICpcbiAgICogVGhpcyBydW5zIGZvciBldmVyeSBtYXRlcmlhbCBvbiBldmVyeSBmcmFtZSwgc28gbWF0ZXJpYWxzIHdpdGhvdXQgdGhlIHBhcmFtZXRlciBhcmUgc2tpcHBlZCB3aXRoIGEgbWFwIGxvb2t1cC5cbiAgICogTGVhdmluZyB0aGVtIHRvIHNldFBhcmFtQnlOYW1lKCkgaXMgZXhwZW5zaXZlOiBpdCByZXBvcnRzIHRoZSBtaXNzaW5nIHBhcmFtZXRlciB3aXRoIGFuIGVycm9yIG9iamVjdCwgd2hpY2hcbiAgICogY2FwdHVyZXMgYSBzdGFjayB0cmFjZS5cbiAgICovXG4gIHByaXZhdGUgX191cGRhdGVEZXB0aEJpYXNQVk9mTWF0ZXJpYWwobWF0ZXJpYWw6IE1hdGVyaWFsLCBkZXB0aEJpYXNQVjogVmVjdG9yTikge1xuICAgIGNvbnN0IG1hdGVyaWFsVWlkID0gbWF0ZXJpYWwubWF0ZXJpYWxVSUQ7XG4gICAgaWYgKFxuICAgICAgdGhpcy5fX2RlcHRoQmlhc1BWVmVyc2lvbk9mTWF0ZXJpYWxzW21hdGVyaWFsVWlkXSA9PT0gdGhpcy5fX2RlcHRoQmlhc1BWVmVyc2lvbiB8fFxuICAgICAgIW1hdGVyaWFsLl9hbGxGaWVsZHNJbmZvLmhhcygnZGVwdGhCaWFzUFYnKVxuICAgICkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBzZXRQYXJhbUJ5TmFtZShtYXRlcmlhbCwgJ2RlcHRoQmlhc1BWJywgZGVwdGhCaWFzUFYpO1xuICAgIHRoaXMuX19kZXB0aEJpYXNQVlZlcnNpb25PZk1hdGVyaWFsc1ttYXRlcmlhbFVpZF0gPSB0aGlzLl9fZGVwdGhCaWFzUFZWZXJzaW9uO1xuICB9XG5cbiAgLyoqXG4gICAqIEFwcGxpZXMgdGhlIGxhc3QgY29tcHV0ZWQgc2hhZG93IHN0YXRlIChzaGFkb3cgbWFwcywgaW5kZXggbGlzdCBhbmQgYmlhcyBtYXRyaWNlcylcbiAgICogdG8gbWF0ZXJpYWxzIHRoYXQgYXJlIGFzc2lnbmVkIGFmdGVyIGdldEV4cHJlc3Npb25zKCkgcmFuLCBmb3IgZXhhbXBsZSB0aGVcbiAgICogcmF5bWFyY2hpbmcgbWF0ZXJpYWwgb2YgdGhlIGJ1ZmZlci1sZXNzIGZ1bGwtc2NyZWVuIHBhc3MuXG4gICAqL1xuICBwdWJsaWMgYXBwbHlTaGFkb3dQYXJhbWV0ZXJzVG9NYXRlcmlhbHMobWF0ZXJpYWxzOiByZWFkb25seSBNYXRlcmlhbFtdKSB7XG4gICAgaWYgKHRoaXMuX19lbmdpbmUuY29uZmlnLm1heExpZ2h0TnVtYmVyIDw9IDApIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgaW5kZXhMaXN0ID0gbmV3IFZlY3Rvck4oXG4gICAgICBuZXcgSW50MzJBcnJheShcbiAgICAgICAgdGhpcy5fX2RlcHRoVGV4dHVyZUluZGV4TGlzdC5sZW5ndGggPiAwXG4gICAgICAgICAgPyB0aGlzLl9fZGVwdGhUZXh0dXJlSW5kZXhMaXN0XG4gICAgICAgICAgOiBuZXcgQXJyYXkodGhpcy5fX2VuZ2luZS5jb25maWcubWF4TGlnaHROdW1iZXIpLmZpbGwoLTEpXG4gICAgICApXG4gICAgKTtcbiAgICBjb25zdCBmYXJQbGFuZUxpc3QgPSBuZXcgVmVjdG9yTihcbiAgICAgIG5ldyBGbG9hdDMyQXJyYXkoXG4gICAgICAgIHRoaXMuX19wb2ludExpZ2h0RmFyUGxhbmVMaXN0Lmxlbmd0aCA+IDBcbiAgICAgICAgICA/IHRoaXMuX19wb2ludExpZ2h0RmFyUGxhbmVMaXN0XG4gICAgICAgICAgOiBuZXcgQXJyYXkodGhpcy5fX2VuZ2luZS5jb25maWcubWF4TGlnaHROdW1iZXIpLmZpbGwoMTAwMClcbiAgICAgIClcbiAgICApO1xuICAgIGZvciAoY29uc3QgbWF0ZXJpYWwgb2YgbWF0ZXJpYWxzKSB7XG4gICAgICBzZXRQYXJhbUJ5TmFtZShtYXRlcmlhbCwgJ2RlcHRoVGV4dHVyZUluZGV4TGlzdCcsIGluZGV4TGlzdCk7XG4gICAgICBzZXRQYXJhbUJ5TmFtZShtYXRlcmlhbCwgJ3BvaW50TGlnaHRGYXJQbGFuZScsIGZhclBsYW5lTGlzdCk7XG4gICAgICBpZiAodGhpcy5fX2RpcmVjdGlvbmFsU2hhZG93TWFwICE9IG51bGwpIHtcbiAgICAgICAgc2V0UGFyYW1CeU5hbWUobWF0ZXJpYWwsICdkZXB0aFRleHR1cmUnLCB7XG4gICAgICAgICAgdGV4dHVyZTogdGhpcy5fX2RpcmVjdGlvbmFsU2hhZG93TWFwLnRleHR1cmUsXG4gICAgICAgICAgc2FtcGxlcjogdGhpcy5fX2RpcmVjdGlvbmFsU2hhZG93TWFwLnNhbXBsZXIsXG4gICAgICAgIH0pO1xuICAgICAgfVxuICAgICAgaWYgKHRoaXMuX19wYXJhYm9sb2lkU2hhZG93TWFwICE9IG51bGwpIHtcbiAgICAgICAgc2V0UGFyYW1CeU5hbWUobWF0ZXJpYWwsICdwYXJhYm9sb2lkRGVwdGhUZXh0dXJlJywge1xuICAgICAgICAgIHRleHR1cmU6IHRoaXMuX19wYXJhYm9sb2lkU2hhZG93TWFwLnRleHR1cmUsXG4gICAgICAgICAgc2FtcGxlcjogdGhpcy5fX3BhcmFib2xvaWRTaGFkb3dNYXAuc2FtcGxlcixcbiAgICAgICAgfSk7XG4gICAgICAgIHNldFBhcmFtQnlOYW1lKG1hdGVyaWFsLCAncG9pbnRMaWdodFNoYWRvd01hcFV2U2NhbGUnLCAwLjkzKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUmVzZXRzIHRoZSBkaXJlY3Rpb25hbC9zcG90IHNoYWRvdyB2b2x1bWUgZml0dGluZyBjYWNoZSwgc28gdGhlIG5leHQgZnJhbWUgcmVjb21wdXRlc1xuICAgKiB0aGUgdm9sdW1lIChpbmNsdWRpbmcgdGhlIFNERiBib3VuZHMpLlxuICAgKi9cbiAgcHVibGljIGludmFsaWRhdGVTaGFkb3dWb2x1bWVGaXR0aW5nKCkge1xuICAgIHRoaXMuX19kaXJlY3Rpb25hbEF1dG9GaXQuaW52YWxpZGF0ZSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiB0aGUgbGlnaHQgY29uZmlndXJhdGlvbiBoYXMgY2hhbmdlZCBzaW5jZSB0aGUgbGFzdCB1cGRhdGUuXG4gICAqIENvbXBhcmVzIHRoZSBjdXJyZW50IGxpZ2h0IHR5cGVzLCBlbmFibGUgc3RhdGVzLCBhbmQgc2hhZG93IGNhc3Rpbmcgc3RhdGVzIHdpdGggY2FjaGVkIHZhbHVlcy5cbiAgICogQWxzbyByZXR1cm5zIHRydWUgaWYgYSBtYW51YWwgcmVmcmVzaCB3YXMgcmVxdWVzdGVkIHZpYSBzZXROZWVkc1JlZnJlc2goKS5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiBhbnkgbGlnaHQgaGFzIGNoYW5nZWQgaXRzIHR5cGUsIGVuYWJsZSBzdGF0ZSwgb3Igc2hhZG93IGNhc3Rpbmcgc3RhdGU7IGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgcHVibGljIGlzTGlnaHRDaGFuZ2VkKCkge1xuICAgIGlmICh0aGlzLl9fbmVlZHNSZWZyZXNoKSB7XG4gICAgICB0aGlzLl9fbmVlZHNSZWZyZXNoID0gZmFsc2U7XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG5cbiAgICBjb25zdCBsaWdodENvbXBvbmVudHMgPSB0aGlzLl9fZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50c1dpdGhUeXBlKExpZ2h0Q29tcG9uZW50KSBhcyBMaWdodENvbXBvbmVudFtdO1xuXG4gICAgaWYgKHRoaXMuX19saWdodFR5cGVzLmxlbmd0aCAhPT0gbGlnaHRDb21wb25lbnRzLmxlbmd0aCkge1xuICAgICAgcmV0dXJuIHRydWU7XG4gICAgfVxuXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBsaWdodENvbXBvbmVudHMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IGxpZ2h0Q29tcG9uZW50ID0gbGlnaHRDb21wb25lbnRzW2ldO1xuICAgICAgaWYgKFxuICAgICAgICB0aGlzLl9fbGlnaHRUeXBlc1tpXSAhPT0gbGlnaHRDb21wb25lbnQudHlwZSB8fFxuICAgICAgICB0aGlzLl9fbGlnaHRFbmFibGVzW2ldICE9PSBsaWdodENvbXBvbmVudC5lbmFibGUgfHxcbiAgICAgICAgdGhpcy5fX2xpZ2h0Q2FzdFNoYWRvd3NbaV0gIT09IGxpZ2h0Q29tcG9uZW50LmNhc3RTaGFkb3cgfHxcbiAgICAgICAgdGhpcy5fX2xpZ2h0U2lkc1tpXSAhPT0gbGlnaHRDb21wb25lbnQuY29tcG9uZW50U0lEXG4gICAgICApIHtcbiAgICAgICAgcmV0dXJuIHRydWU7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXF1ZXN0cyBhIHJlZnJlc2ggb2Ygc2hhZG93IGV4cHJlc3Npb25zIG9uIHRoZSBuZXh0IGZyYW1lLlxuICAgKiBUaGlzIGlzIHVzZWZ1bCB3aGVuIG1hdGVyaWFscyB3aXRoIHNoYWRvdyBzdXBwb3J0IGhhdmUgYmVlbiBjaGFuZ2VkIG9yIGFkZGVkLlxuICAgKi9cbiAgcHVibGljIHNldE5lZWRzUmVmcmVzaCgpIHtcbiAgICB0aGlzLl9fbmVlZHNSZWZyZXNoID0gdHJ1ZTtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUVBLFNBQVMsc0JBQXNCO0FBQy9CLFNBQVMsNEJBQTRCO0FBQ3JDLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsaUJBQXFDO0FBQzlDLFNBQVMsbUJBQW1CO0FBQzVCLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsd0JBQXdCO0FBRWpDLFNBQVMsc0JBQXNCO0FBQy9CLFNBQVMsZUFBZTtBQUN4QixTQUFTLGNBQWM7QUFDdkIsU0FBUyxrQkFBa0I7QUFLM0IsU0FBUyxlQUFlO0FBQ3hCLFNBQVMsK0JBQTBFO0FBQ25GLFNBQVMsb0JBQW9CO0FBQzdCLFNBQVMsd0JBQXdCO0FBQ2pDLFNBQVMsc0JBQXNCO0FBQy9CLFNBQVMsZUFBZSxzQkFBc0I7QUFDOUMsU0FBUyxnQ0FBZ0M7QUFDekMsU0FBUyxpQkFBaUI7QUFDMUIsU0FBUyxrQ0FBa0M7QUFvQ3BDLElBQU0sZUFBTixNQUFtQjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQW9DeEIsWUFBWSxRQUFnQixlQUF1QjtBQTdCbkQsU0FBUUEsS0FBZ0MsQ0FBQztBQUN6QyxTQUFRQyxLQUE0QixDQUFDO0FBQ3JDLFNBQVFDLEtBQWdDLENBQUM7QUFDekMsU0FBUUMsS0FBd0IsQ0FBQztBQUNqQyxTQUFRQyxLQUErQjtBQU92QztBQUFBLFNBQVFDLEtBQXVCO0FBRS9CO0FBQUEsU0FBUUMsS0FBNEMsQ0FBQztBQUVyRCxTQUFRQyxLQUFpQjtBQUd6QjtBQUFBLFNBQVFDLEtBQW9DLENBQUM7QUFFN0M7QUFBQSxTQUFRQyxLQUFxQyxDQUFDO0FBVTVDLFNBQUtDLElBQVc7QUFDaEIsU0FBS0MsS0FBdUIsSUFBSSx5QkFBeUIsTUFBTTtBQUMvRCxTQUFLQyxLQUFjLElBQUksVUFBVSxNQUFNO0FBQ3ZDLFNBQUtDLEtBQW1CLElBQUksZUFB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QUFDckMsU0FBS2YsR0FBcUIsV0FBVztBQUFBLEVBQ3ZDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRTyxpQkFBaUI7QUFDdEIsUUFBSSxLQUFLSixJQUFnQjtBQUN2QixXQUFLQSxLQUFpQjtBQUN0QixhQUFPO0FBQUEsSUFDVDtBQUVBLFVBQU0sa0JBQWtCLEtBQUtHLEVBQVMsb0JBQW9CLHNCQUFzQixjQUFjO0FBRTlGLFFBQUksS0FBS1YsR0FBYSxXQUFXLGdCQUFnQixRQUFRO0FBQ3ZELGFBQU87QUFBQSxJQUNUO0FBRUEsYUFBUyxJQUFJLEdBQUcsSUFBSSxnQkFBZ0IsUUFBUSxLQUFLO0FBQy9DLFlBQU0saUJBQWlCLGdCQUFnQixDQUFDO0FBQ3hDLFVBQ0UsS0FBS0EsR0FBYSxDQUFDLE1BQU0sZUFBZSxRQUN4QyxLQUFLQyxHQUFlLENBQUMsTUFBTSxlQUFlLFVBQzFDLEtBQUtDLEdBQW1CLENBQUMsTUFBTSxlQUFlLGNBQzlDLEtBQUtDLEdBQVksQ0FBQyxNQUFNLGVBQWUsY0FDdkM7QUFDQSxlQUFPO0FBQUEsTUFDVDtBQUFBLElBQ0Y7QUFDQSxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNTyxrQkFBa0I7QUFDdkIsU0FBS0ksS0FBaUI7QUFBQSxFQUN4QjtBQUNGOyIsCiAgIm5hbWVzIjogWyJfX2xpZ2h0VHlwZXMiLCAiX19saWdodEVuYWJsZXMiLCAiX19saWdodENhc3RTaGFkb3dzIiwgIl9fbGlnaHRTaWRzIiwgIl9faXNTaGFkb3dTbG90U2hvcnRhZ2VXYXJuZWQiLCAiX19kZXB0aEJpYXNQVlZlcnNpb24iLCAiX19kZXB0aEJpYXNQVlZlcnNpb25PZk1hdGVyaWFscyIsICJfX25lZWRzUmVmcmVzaCIsICJfX2RlcHRoVGV4dHVyZUluZGV4TGlzdCIsICJfX3BvaW50TGlnaHRGYXJQbGFuZUxpc3QiLCAiX19lbmdpbmUiLCAiX19kaXJlY3Rpb25hbEF1dG9GaXQiLCAiX19zaGFkb3dNYXAiLCAiX19wb2ludFNoYWRvd01hcCIsICJfX2dhdXNzaWFuQmx1ciIsICJfX3NoYWRvd01hcEFycmF5RnJhbWVidWZmZXIiLCAiX19wb2ludFNoYWRvd01hcEFycmF5RnJhbWVidWZmZXIiLCAiX19yYXltYXJjaGluZ1NoYWRvd1Bhc3NQcm92aWRlciIsICJfX3VwZGF0ZVNwb3RMaWdodFNoYWRvd1pOZWFyIiwgIl9fYXNzaWduU2hhZG93U2xvdHMiLCAiX19nZXRQb2ludExpZ2h0RmFyUGxhbmUiLCAiX19zZXRQYXJhYm9sb2lkQmx1cnJlZFNoYWRvd01hcCIsICJfX3NldEJsdXJyZWRTaGFkb3dNYXAiLCAiX19zZXREZXB0aFRleHR1cmVJbmRleExpc3QiLCAiX19zZXRQb2ludExpZ2h0RmFyUGxhbmVMaXN0IiwgIl9fZGlyZWN0aW9uYWxTaGFkb3dNYXAiLCAiX19wYXJhYm9sb2lkU2hhZG93TWFwIiwgIl9fZ2V0U2NlbmVGYXJQbGFuZUZvclBvaW50TGlnaHQiLCAiX19kZXB0aEJpYXNQVkFycmF5IiwgIl9fZGVwdGhCaWFzUFYiLCAiX19kZXB0aEJpYXNQVlNjcmF0Y2giLCAiX191cGRhdGVEZXB0aEJpYXNQVk9mTWF0ZXJpYWwiXQp9Cg==
