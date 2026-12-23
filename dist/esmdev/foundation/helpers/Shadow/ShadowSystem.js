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
    this.Zo = [];
    this._o = [];
    this.$o = [];
    this.fp = false;
    /** Incremented whenever the content of the depth bias matrices changes. */
    this.ap = 0;
    /** `__depthBiasPVVersion` last written to each material, indexed by material UID. */
    this.np = [];
    this.bp = false;
    /** Last shadow state, so a material assigned later (e.g. the raymarching material) can receive it. */
    this.cp = [];
    /** Far plane of the paraboloid shadow map of each shadow slot (indexed by slot). */
    this.So = [];
    this.c = engine;
    this.Vo = new ShadowDirectionalAutoFit(engine);
    this.To = new ShadowMap(engine);
    this.Ro = new PointShadowMap(engine);
    this.Yo = new GaussianBlur(engine);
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
    this.jp = raymarchingShadowPassProvider;
    if (this.c.config.maxLightNumber <= 0) {
      return [];
    }
    this.Vo.update(entities);
    this.kp(entities);
    const shadowCasters = entities.filter(isShadowCaster);
    const expressions = [];
    const depthTextureIndexList = new Array(this.c.config.maxLightNumber).fill(-1);
    const pointLightFarPlaneList = new Array(this.c.config.maxLightNumber).fill(1e3);
    let depthTextureCount = 0;
    let pointDepthTextureCount = 0;
    const lightComponents = this.c.componentRepository.getComponentsWithType(LightComponent);
    this.Uo.length = lightComponents.length;
    this.Zo.length = lightComponents.length;
    this._o.length = lightComponents.length;
    this.$o.length = lightComponents.length;
    this.op(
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
      this.Zo[i] = lightComponent.enable;
      this._o[i] = lightComponent.castShadow;
      this.$o[i] = lightComponent.componentSID;
      const shadowSlot = lightComponent._shadowSlot;
      if (shadowSlot < 0) {
        continue;
      }
      if (lightComponent.type === LightType.Point) {
        const farPlane = this.lp(lightComponent, entities);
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
        } = this.Yo.createGaussianBlurExpression({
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
        this.pp(blurredRenderTargetPointLight, entities, additionalMaterials);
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
        } = this.Yo.createGaussianBlurExpression({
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
        this.qp(blurredRenderTargetSpotLight, entities, additionalMaterials);
        expressions.push(blurExpressionSpotLight);
        depthTextureIndexList[shadowSlot] = depthTextureCount;
        depthTextureCount++;
      }
    }
    this.cp = depthTextureIndexList;
    this.rp(entities, depthTextureIndexList, additionalMaterials);
    this.So = pointLightFarPlaneList;
    this.mp(entities, pointLightFarPlaneList, additionalMaterials);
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
  op(lightComponents, hasShadowCasters) {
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
          setParamByName(primitive.material, "depthTexture", { texture: blurredRenderTarget, sampler });
        }
      }
    }
    for (const material of additionalMaterials) {
      setParamByName(material, "depthTexture", { texture: blurredRenderTarget, sampler });
    }
    this.Wo = { texture: blurredRenderTarget, sampler };
  }
  /**
   * Sets the blurred paraboloid shadow map texture for point lights on all entity materials.
   * Creates a linear sampler and assigns the shadow map texture to the 'paraboloidDepthTexture' parameter.
   * Also sets the UV scale parameter for point light shadow mapping.
   * @param blurredRenderTarget - The blurred paraboloid shadow map render target texture
   * @param entities - Array of scene graph entities to apply the shadow map to
   * @private
   */
  pp(blurredRenderTarget, entities, additionalMaterials = []) {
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
    this.Xo = { texture: blurredRenderTarget, sampler };
  }
  /**
   * Sets the depth texture index list parameter on all entity materials.
   * This parameter maps each light to its corresponding shadow map texture index.
   * @param entities - Array of scene graph entities to apply the index list to
   * @param depthTextureIndexList - Array of indices mapping lights to shadow map textures (-1 for no shadow)
   * @private
   */
  rp(entities, depthTextureIndexList, additionalMaterials = []) {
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
  lp(lightComponent, entities) {
    const explicitFarPlane = lightComponent.pointLightShadowFarPlane;
    if (explicitFarPlane > 0) {
      return explicitFarPlane;
    }
    if (lightComponent.range > 0) {
      return lightComponent.range;
    }
    const sceneFarPlane = this.sp(lightComponent, entities);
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
  sp(lightComponent, entities) {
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
      newList[lightComponent._shadowSlot] = this.lp(lightComponent, entities);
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
      (_b = (_a = this.jp) == null ? void 0 : _a.updatePointLightFarPlane) == null ? void 0 : _b.call(_a, shadowSlot, newList[shadowSlot]);
    }
    this.So = newList;
    this.mp(entities, newList, additionalMaterials);
  }
  /**
   * Sets the per-shadow-slot far planes of the paraboloid shadow maps on all entity materials.
   * @param entities - Array of scene graph entities to apply the far planes to
   * @param pointLightFarPlaneList - Far plane of each shadow slot (1000 for slots without a point light)
   * @private
   */
  mp(entities, pointLightFarPlaneList, additionalMaterials = []) {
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
  kp(entities) {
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
    this.Vo.update(entities);
    this.kp(entities);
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
      this.ap++;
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
        this.ap++;
        break;
      }
    }
    const version = this.ap;
    const versionOfMaterials = this.np;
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
          setParamByName(material, "depthBiasPV", depthBiasPV);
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
      setParamByName(material, "depthBiasPV", depthBiasPV);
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
      if (this.Wo != null) {
        setParamByName(material, "depthTexture", {
          texture: this.Wo.texture,
          sampler: this.Wo.sampler
        });
      }
      if (this.Xo != null) {
        setParamByName(material, "paraboloidDepthTexture", {
          texture: this.Xo.texture,
          sampler: this.Xo.sampler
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
    this.Vo.invalidate();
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
      if (this.Uo[i] !== lightComponent.type || this.Zo[i] !== lightComponent.enable || this._o[i] !== lightComponent.castShadow || this.$o[i] !== lightComponent.componentSID) {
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
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vaGVscGVycy9TaGFkb3cvU2hhZG93U3lzdGVtLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgdHlwZSB7IElDYW1lcmFFbnRpdHlNZXRob2RzIH0gZnJvbSAnLi4vLi4vY29tcG9uZW50cy9DYW1lcmEvSUNhbWVyYUVudGl0eSc7XG5pbXBvcnQgdHlwZSB7IElMaWdodEVudGl0eU1ldGhvZHMgfSBmcm9tICcuLi8uLi9jb21wb25lbnRzL0xpZ2h0L0lMaWdodEVudGl0eSc7XG5pbXBvcnQgeyBMaWdodENvbXBvbmVudCB9IGZyb20gJy4uLy4uL2NvbXBvbmVudHMvTGlnaHQvTGlnaHRDb21wb25lbnQnO1xuaW1wb3J0IHsgUmF5bWFyY2hpbmdDb21wb25lbnQgfSBmcm9tICcuLi8uLi9jb21wb25lbnRzL1JheW1hcmNoaW5nL1JheW1hcmNoaW5nQ29tcG9uZW50JztcbmltcG9ydCB7IENvbXBvbmVudFR5cGUgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9Db21wb25lbnRUeXBlJztcbmltcG9ydCB7IExpZ2h0VHlwZSwgdHlwZSBMaWdodFR5cGVFbnVtIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvTGlnaHRUeXBlJztcbmltcG9ydCB7IFBpeGVsRm9ybWF0IH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvUGl4ZWxGb3JtYXQnO1xuaW1wb3J0IHsgVGV4dHVyZUZvcm1hdCB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1RleHR1cmVGb3JtYXQnO1xuaW1wb3J0IHsgVGV4dHVyZVBhcmFtZXRlciB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1RleHR1cmVQYXJhbWV0ZXInO1xuaW1wb3J0IHR5cGUgeyBNYXRlcmlhbCB9IGZyb20gJy4uLy4uL21hdGVyaWFscy9jb3JlL01hdGVyaWFsJztcbmltcG9ydCB7IHNldFBhcmFtQnlOYW1lIH0gZnJvbSAnLi4vLi4vbWF0ZXJpYWxzL3NjaGVtYS9kZWZpbmVNYXRlcmlhbFR5cGUnO1xuaW1wb3J0IHsgVmVjdG9yTiB9IGZyb20gJy4uLy4uL21hdGgvVmVjdG9yTic7XG5pbXBvcnQgeyBMb2dnZXIgfSBmcm9tICcuLi8uLi9taXNjL0xvZ2dlcic7XG5pbXBvcnQgeyBFeHByZXNzaW9uIH0gZnJvbSAnLi4vLi4vcmVuZGVyZXIvRXhwcmVzc2lvbic7XG5pbXBvcnQgdHlwZSB7IEZyYW1lQnVmZmVyIH0gZnJvbSAnLi4vLi4vcmVuZGVyZXIvRnJhbWVCdWZmZXInO1xuaW1wb3J0IHR5cGUgeyBSZW5kZXJQYXNzIH0gZnJvbSAnLi4vLi4vcmVuZGVyZXIvUmVuZGVyUGFzcyc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uLy4uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHR5cGUgeyBSZW5kZXJUYXJnZXRUZXh0dXJlIH0gZnJvbSAnLi4vLi4vdGV4dHVyZXMvUmVuZGVyVGFyZ2V0VGV4dHVyZSc7XG5pbXBvcnQgeyBTYW1wbGVyIH0gZnJvbSAnLi4vLi4vdGV4dHVyZXMvU2FtcGxlcic7XG5pbXBvcnQgeyBhdHRhY2hMaWdodFNoYWRvd0NhbWVyYSwgdHlwZSBJTGlnaHRFbnRpdHksIHR5cGUgSVNjZW5lR3JhcGhFbnRpdHkgfSBmcm9tICcuLi9FbnRpdHlIZWxwZXInO1xuaW1wb3J0IHsgR2F1c3NpYW5CbHVyIH0gZnJvbSAnLi4vR2F1c3NpYW5CbHVySGVscGVyJztcbmltcG9ydCB7IFJlbmRlcmFibGVIZWxwZXIgfSBmcm9tICcuLi9SZW5kZXJhYmxlSGVscGVyJztcbmltcG9ydCB7IFBvaW50U2hhZG93TWFwIH0gZnJvbSAnLi9Qb2ludFNoYWRvd01hcCc7XG5pbXBvcnQgeyBpc0xpZ2h0RW50aXR5LCBpc1NoYWRvd0Nhc3RlciB9IGZyb20gJy4vU2hhZG93Q2FzdGVyRmlsdGVyJztcbmltcG9ydCB7IFNoYWRvd0RpcmVjdGlvbmFsQXV0b0ZpdCB9IGZyb20gJy4vU2hhZG93RGlyZWN0aW9uYWxBdXRvRml0JztcbmltcG9ydCB7IFNoYWRvd01hcCB9IGZyb20gJy4vU2hhZG93TWFwJztcbmltcG9ydCB7IHVwZGF0ZVNwb3RMaWdodFNoYWRvd1pOZWFyIH0gZnJvbSAnLi9TaGFkb3dTcG90TGlnaHRaTmVhcic7XG5cbi8qKlxuICogUHJvdmlkZXIgb2YgdGhlIHJheW1hcmNoaW5nIChTREYpIHNoYWRvdyBjYXN0ZXIgcGFzc2VzLlxuICpcbiAqIFRoZSBwaXBlbGluZSBvd25zIHRoZSBzaGFkb3cgY2FzdGVyIG1hdGVyaWFscyAodGhleSBhcmUgYnVpbHQgZnJvbSB0aGUgbWVyZ2VkIFNERlxuICogZ3JhcGgpIGFuZCBzdXBwbGllcyBhIGJ1ZmZlci1sZXNzIGZ1bGwtc2NyZWVuIHBhc3MgZm9yIGVhY2ggc2hhZG93IG1hcCB2YXJpYW50LiBUaGVcbiAqIFNoYWRvd1N5c3RlbSBpbnNlcnRzIHRoZXNlIHBhc3NlcyBhZnRlciB0aGUgbWVzaCBjYXN0ZXIgcGFzc2VzIG9mIHRoZSBzYW1lIGxpZ2h0LCBzb1xuICogdGhlIG1vbWVudCBtYXAgZW5kcyB1cCB3aXRoIHRoZSBuZWFyZXN0IHN1cmZhY2Ugb2YgdGhlIHR3by5cbiAqL1xuLyoqXG4gKiBQYXJhbWV0ZXJzIG9mIG9uZSBTREYgc2hhZG93IGNhc3RlciBwYXNzIHJlcXVlc3QuXG4gKi9cbmV4cG9ydCB0eXBlIFJheW1hcmNoaW5nU2hhZG93UGFzc1BhcmFtcyA9IHtcbiAgbGlnaHRDb21wb25lbnQ6IExpZ2h0Q29tcG9uZW50O1xuICBsaWdodEVudGl0eTogSVNjZW5lR3JhcGhFbnRpdHkgJiBJTGlnaHRFbnRpdHlNZXRob2RzO1xuICBmcmFtZWJ1ZmZlcjogRnJhbWVCdWZmZXI7XG4gIGtpbmQ6ICdyZWd1bGFyJyB8ICdwYXJhYm9sb2lkRnJvbnQnIHwgJ3BhcmFib2xvaWRCYWNrJztcbiAgLyoqIFRoZSBzaGFkb3cgc2xvdCBvZiB0aGUgbGlnaHQgKGluZGV4IGludG8gdGhlIHBlci1tYXRlcmlhbCBwYXJhbWV0ZXIgYXJyYXlzKS4gKi9cbiAgc2hhZG93U2xvdDogbnVtYmVyO1xuICBmYXJQbGFuZT86IG51bWJlcjtcbn07XG5cbmV4cG9ydCBpbnRlcmZhY2UgUmF5bWFyY2hpbmdTaGFkb3dQYXNzUHJvdmlkZXIge1xuICAvKiogV2hldGhlciBhbnkgcmF5bWFyY2hpbmcgY29tcG9uZW50IGNhc3RzIHNoYWRvd3MuICovXG4gIGhhc0Nhc3RlcigpOiBib29sZWFuO1xuICAvKiogQ3JlYXRlcyB0aGUgU0RGIGNhc3RlciBwYXNzKGVzKSBmb3Igb25lIHNoYWRvdyBtYXAgdmFyaWFudC4gKi9cbiAgY3JlYXRlUGFzc2VzKHBhcmFtczogUmF5bWFyY2hpbmdTaGFkb3dQYXNzUGFyYW1zKTogUmVuZGVyUGFzc1tdO1xuICAvKiogVXBkYXRlcyB0aGUgcG9pbnQgbGlnaHQgZmFyIHBsYW5lIG9mIGFuIGV4aXN0aW5nIHBlci1zbG90IGNhc3RlciBtYXRlcmlhbCBwYWlyLiAqL1xuICB1cGRhdGVQb2ludExpZ2h0RmFyUGxhbmU/KHNoYWRvd1Nsb3Q6IG51bWJlciwgZmFyUGxhbmU6IG51bWJlcik6IHZvaWQ7XG59XG5cbi8qKlxuICogQSBzeXN0ZW0gZm9yIG1hbmFnaW5nIHNoYWRvdyBtYXBwaW5nIG9wZXJhdGlvbnMgaW4gdGhlIHJlbmRlcmluZyBwaXBlbGluZS5cbiAqIEhhbmRsZXMgYm90aCBkaXJlY3Rpb25hbC9zcG90IGxpZ2h0IHNoYWRvd3MgYW5kIHBvaW50IGxpZ2h0IHNoYWRvd3Mgd2l0aCBHYXVzc2lhbiBibHVyIHBvc3QtcHJvY2Vzc2luZy5cbiAqL1xuZXhwb3J0IGNsYXNzIFNoYWRvd1N5c3RlbSB7XG4gIHByaXZhdGUgX19lbmdpbmU6IEVuZ2luZTtcbiAgcHJpdmF0ZSBfX3NoYWRvd01hcDogU2hhZG93TWFwO1xuICBwcml2YXRlIF9fcG9pbnRTaGFkb3dNYXA6IFBvaW50U2hhZG93TWFwO1xuICBwcml2YXRlIF9fZ2F1c3NpYW5CbHVyOiBHYXVzc2lhbkJsdXI7XG4gIHByaXZhdGUgX19zaGFkb3dNYXBBcnJheUZyYW1lYnVmZmVyOiBGcmFtZUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX3BvaW50U2hhZG93TWFwQXJyYXlGcmFtZWJ1ZmZlcjogRnJhbWVCdWZmZXI7XG4gIHByaXZhdGUgX19saWdodFR5cGVzOiBMaWdodFR5cGVFbnVtW10gPSBbXTtcbiAgcHJpdmF0ZSBfX2xpZ2h0RW5hYmxlczogYm9vbGVhbltdID0gW107XG4gIHByaXZhdGUgX19saWdodENhc3RTaGFkb3dzOiBib29sZWFuW10gPSBbXTtcbiAgcHJpdmF0ZSBfX2xpZ2h0U2lkczogbnVtYmVyW10gPSBbXTtcbiAgcHJpdmF0ZSBfX2lzU2hhZG93U2xvdFNob3J0YWdlV2FybmVkID0gZmFsc2U7XG4gIC8qKiBSZXVzZWQgYnkgc2V0RGVwdGhCaWFzUFYoKSBvbiBldmVyeSBmcmFtZS4gKi9cbiAgcHJpdmF0ZSBfX2RlcHRoQmlhc1BWQXJyYXk/OiBGbG9hdDMyQXJyYXk7XG4gIHByaXZhdGUgX19kZXB0aEJpYXNQVj86IFZlY3Rvck47XG4gIC8qKiBTY3JhdGNoIGJ1ZmZlciB1c2VkIHRvIGRldGVjdCB3aGV0aGVyIHRoZSBiaWFzIG1hdHJpY2VzIGNoYW5nZWQgc2luY2UgdGhlIGxhc3QgZnJhbWUuICovXG4gIHByaXZhdGUgX19kZXB0aEJpYXNQVlNjcmF0Y2g/OiBGbG9hdDMyQXJyYXk7XG4gIC8qKiBJbmNyZW1lbnRlZCB3aGVuZXZlciB0aGUgY29udGVudCBvZiB0aGUgZGVwdGggYmlhcyBtYXRyaWNlcyBjaGFuZ2VzLiAqL1xuICBwcml2YXRlIF9fZGVwdGhCaWFzUFZWZXJzaW9uID0gMDtcbiAgLyoqIGBfX2RlcHRoQmlhc1BWVmVyc2lvbmAgbGFzdCB3cml0dGVuIHRvIGVhY2ggbWF0ZXJpYWwsIGluZGV4ZWQgYnkgbWF0ZXJpYWwgVUlELiAqL1xuICBwcml2YXRlIF9fZGVwdGhCaWFzUFZWZXJzaW9uT2ZNYXRlcmlhbHM6IG51bWJlcltdID0gW107XG4gIHByaXZhdGUgX19kaXJlY3Rpb25hbEF1dG9GaXQ6IFNoYWRvd0RpcmVjdGlvbmFsQXV0b0ZpdDtcbiAgcHJpdmF0ZSBfX25lZWRzUmVmcmVzaCA9IGZhbHNlO1xuICBwcml2YXRlIF9fcmF5bWFyY2hpbmdTaGFkb3dQYXNzUHJvdmlkZXI/OiBSYXltYXJjaGluZ1NoYWRvd1Bhc3NQcm92aWRlcjtcbiAgLyoqIExhc3Qgc2hhZG93IHN0YXRlLCBzbyBhIG1hdGVyaWFsIGFzc2lnbmVkIGxhdGVyIChlLmcuIHRoZSByYXltYXJjaGluZyBtYXRlcmlhbCkgY2FuIHJlY2VpdmUgaXQuICovXG4gIHByaXZhdGUgX19kZXB0aFRleHR1cmVJbmRleExpc3Q6IG51bWJlcltdID0gW107XG4gIC8qKiBGYXIgcGxhbmUgb2YgdGhlIHBhcmFib2xvaWQgc2hhZG93IG1hcCBvZiBlYWNoIHNoYWRvdyBzbG90IChpbmRleGVkIGJ5IHNsb3QpLiAqL1xuICBwcml2YXRlIF9fcG9pbnRMaWdodEZhclBsYW5lTGlzdDogbnVtYmVyW10gPSBbXTtcbiAgcHJpdmF0ZSBfX2RpcmVjdGlvbmFsU2hhZG93TWFwPzogeyB0ZXh0dXJlOiBSZW5kZXJUYXJnZXRUZXh0dXJlOyBzYW1wbGVyOiBTYW1wbGVyIH07XG4gIHByaXZhdGUgX19wYXJhYm9sb2lkU2hhZG93TWFwPzogeyB0ZXh0dXJlOiBSZW5kZXJUYXJnZXRUZXh0dXJlOyBzYW1wbGVyOiBTYW1wbGVyIH07XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBuZXcgU2hhZG93U3lzdGVtIGluc3RhbmNlIHdpdGggdGhlIHNwZWNpZmllZCBzaGFkb3cgbWFwIHJlc29sdXRpb24uXG4gICAqIEluaXRpYWxpemVzIHNoYWRvdyBtYXAgYW5kIHBvaW50IHNoYWRvdyBtYXAgc3lzdGVtcywgYWxvbmcgd2l0aCBmcmFtZWJ1ZmZlcnMgZm9yIHRleHR1cmUgYXJyYXlzLlxuICAgKiBAcGFyYW0gc2hhZG93TWFwU2l6ZSAtIFRoZSByZXNvbHV0aW9uICh3aWR0aCBhbmQgaGVpZ2h0KSBvZiBzaGFkb3cgbWFwcyBpbiBwaXhlbHNcbiAgICovXG4gIGNvbnN0cnVjdG9yKGVuZ2luZTogRW5naW5lLCBzaGFkb3dNYXBTaXplOiBudW1iZXIpIHtcbiAgICB0aGlzLl9fZW5naW5lID0gZW5naW5lO1xuICAgIHRoaXMuX19kaXJlY3Rpb25hbEF1dG9GaXQgPSBuZXcgU2hhZG93RGlyZWN0aW9uYWxBdXRvRml0KGVuZ2luZSk7XG4gICAgdGhpcy5fX3NoYWRvd01hcCA9IG5ldyBTaGFkb3dNYXAoZW5naW5lKTtcbiAgICB0aGlzLl9fcG9pbnRTaGFkb3dNYXAgPSBuZXcgUG9pbnRTaGFkb3dNYXAoZW5naW5lKTtcbiAgICB0aGlzLl9fZ2F1c3NpYW5CbHVyID0gbmV3IEdhdXNzaWFuQmx1cihlbmdpbmUpO1xuXG4gICAgY29uc3QgW3NoYWRvd01hcEFycmF5RnJhbWVidWZmZXIsIF9zaGFkb3dNYXBBcnJheVJlbmRlclRhcmdldFRleHR1cmVdID1cbiAgICAgIFJlbmRlcmFibGVIZWxwZXIuY3JlYXRlRnJhbWVCdWZmZXJUZXh0dXJlQXJyYXkoZW5naW5lLCB7XG4gICAgICAgIHdpZHRoOiBzaGFkb3dNYXBTaXplLFxuICAgICAgICBoZWlnaHQ6IHNoYWRvd01hcFNpemUsXG4gICAgICAgIGFycmF5TGVuZ3RoOiBlbmdpbmUuY29uZmlnLm1heExpZ2h0TnVtYmVyT3JPbmUsXG4gICAgICAgIGxldmVsOiAwLFxuICAgICAgICBpbnRlcm5hbEZvcm1hdDogVGV4dHVyZUZvcm1hdC5SRzE2RixcbiAgICAgICAgZm9ybWF0OiBQaXhlbEZvcm1hdC5SRyxcbiAgICAgICAgdHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICAgIH0pO1xuICAgIHRoaXMuX19zaGFkb3dNYXBBcnJheUZyYW1lYnVmZmVyID0gc2hhZG93TWFwQXJyYXlGcmFtZWJ1ZmZlcjtcblxuICAgIGNvbnN0IFtwb2ludFNoYWRvd01hcEFycmF5RnJhbWVidWZmZXIsIF9wb2ludFNoYWRvd01hcEFycmF5UmVuZGVyVGFyZ2V0VGV4dHVyZV0gPVxuICAgICAgUmVuZGVyYWJsZUhlbHBlci5jcmVhdGVGcmFtZUJ1ZmZlclRleHR1cmVBcnJheShlbmdpbmUsIHtcbiAgICAgICAgd2lkdGg6IHNoYWRvd01hcFNpemUsXG4gICAgICAgIGhlaWdodDogc2hhZG93TWFwU2l6ZSxcbiAgICAgICAgYXJyYXlMZW5ndGg6IGVuZ2luZS5jb25maWcubWF4TGlnaHROdW1iZXJPck9uZSxcbiAgICAgICAgbGV2ZWw6IDAsXG4gICAgICAgIGludGVybmFsRm9ybWF0OiBUZXh0dXJlRm9ybWF0LlJHQkExNkYsXG4gICAgICAgIGZvcm1hdDogUGl4ZWxGb3JtYXQuUkdCQSxcbiAgICAgICAgdHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICAgIH0pO1xuICAgIHRoaXMuX19wb2ludFNoYWRvd01hcEFycmF5RnJhbWVidWZmZXIgPSBwb2ludFNoYWRvd01hcEFycmF5RnJhbWVidWZmZXI7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIHJlbmRlcmluZyBleHByZXNzaW9ucyBmb3Igc2hhZG93IG1hcHBpbmcgYmFzZWQgb24gdGhlIHByb3ZpZGVkIGVudGl0aWVzIGFuZCBhY3RpdmUgbGlnaHRzLlxuICAgKiBDcmVhdGVzIHNoYWRvdyBtYXAgcmVuZGVyIHBhc3NlcyBmb3IgZWFjaCBzaGFkb3ctY2FzdGluZyBsaWdodCBhbmQgYXBwbGllcyBHYXVzc2lhbiBibHVyIHBvc3QtcHJvY2Vzc2luZy5cbiAgICogQHBhcmFtIGVudGl0aWVzIC0gQXJyYXkgb2Ygc2NlbmUgZ3JhcGggZW50aXRpZXMgdG8gYmUgcmVuZGVyZWQgZm9yIHNoYWRvdyBtYXBwaW5nXG4gICAqIEByZXR1cm5zIEFycmF5IG9mIEV4cHJlc3Npb24gb2JqZWN0cyBjb250YWluaW5nIHRoZSBzaGFkb3cgbWFwcGluZyByZW5kZXIgcGFzc2VzXG4gICAqL1xuICBwdWJsaWMgZ2V0RXhwcmVzc2lvbnMoXG4gICAgZW50aXRpZXM6IElTY2VuZUdyYXBoRW50aXR5W10sXG4gICAgYWRkaXRpb25hbE1hdGVyaWFsczogcmVhZG9ubHkgTWF0ZXJpYWxbXSA9IFtdLFxuICAgIHJheW1hcmNoaW5nU2hhZG93UGFzc1Byb3ZpZGVyPzogUmF5bWFyY2hpbmdTaGFkb3dQYXNzUHJvdmlkZXJcbiAgKSB7XG4gICAgdGhpcy5fX3JheW1hcmNoaW5nU2hhZG93UGFzc1Byb3ZpZGVyID0gcmF5bWFyY2hpbmdTaGFkb3dQYXNzUHJvdmlkZXI7XG4gICAgLy8gV2l0aCBubyBzaGFkb3cgc2xvdHMgdGhlcmUgaXMgbm90aGluZyB0byByZW5kZXIgaW50byB0aGUgc2hhZG93IG1hcHMsIGFuZCB0aGUgbWF0ZXJpYWxzIGhhdmUgbm9cbiAgICAvLyBzaGFkb3cgcGFyYW1ldGVycyAoQ29uZmlnLm1heExpZ2h0TnVtYmVyID0gMCBjb21waWxlcyB0aGUgc2hhZG93IGNvZGUgb3V0KS5cbiAgICBpZiAodGhpcy5fX2VuZ2luZS5jb25maWcubWF4TGlnaHROdW1iZXIgPD0gMCkge1xuICAgICAgcmV0dXJuIFtdO1xuICAgIH1cblxuICAgIC8vIEF1dG8tZml0IERpcmVjdGlvbmFsTGlnaHQgc2hhZG93IGNhbWVyYSB2b2x1bWUgYmVmb3JlIHNldHRpbmcgdXAgc2hhZG93IG1hcCByZW5kZXIgcGFzc2VzLlxuICAgIC8vIFRoaXMgZW5zdXJlcyB0aGUgc2hhZG93IGNhbWVyYSBjb3ZlcnMgdGhlIGVudGlyZSBzY2VuZSB3aGVuIHJlbmRlcmluZyB0aGUgc2hhZG93IG1hcC5cbiAgICB0aGlzLl9fZGlyZWN0aW9uYWxBdXRvRml0LnVwZGF0ZShlbnRpdGllcyk7XG4gICAgdGhpcy5fX3VwZGF0ZVNwb3RMaWdodFNoYWRvd1pOZWFyKGVudGl0aWVzKTtcblxuICAgIC8vIE9ubHkgdGhlc2UgZW50aXRpZXMgYXJlIHJlbmRlcmVkIGludG8gdGhlIHNoYWRvdyBtYXBzLiBFdmVyeSBlbnRpdHkgc3RpbGwgcmVjZWl2ZXMgc2hhZG93cyxcbiAgICAvLyBzbyBgZW50aXRpZXNgIGtlZXBzIGJlaW5nIHVzZWQgZm9yIHRoZSBtYXRlcmlhbCBzZXR1cCBiZWxvdy5cbiAgICBjb25zdCBzaGFkb3dDYXN0ZXJzID0gZW50aXRpZXMuZmlsdGVyKGlzU2hhZG93Q2FzdGVyKTtcblxuICAgIGNvbnN0IGV4cHJlc3Npb25zID0gW107XG4gICAgLy8gVGhlIHNoYWRvdyBkYXRhIG9mIGEgbGlnaHQgaXMgc3RvcmVkIGF0IGl0cyBzaGFkb3cgc2xvdCwgc28gdGhlIGxpc3QgaXMgaW5kZXhlZCBieSB0aGUgc2xvdC5cbiAgICBjb25zdCBkZXB0aFRleHR1cmVJbmRleExpc3Q6IG51bWJlcltdID0gbmV3IEFycmF5KHRoaXMuX19lbmdpbmUuY29uZmlnLm1heExpZ2h0TnVtYmVyKS5maWxsKC0xKTtcbiAgICBjb25zdCBwb2ludExpZ2h0RmFyUGxhbmVMaXN0OiBudW1iZXJbXSA9IG5ldyBBcnJheSh0aGlzLl9fZW5naW5lLmNvbmZpZy5tYXhMaWdodE51bWJlcikuZmlsbCgxMDAwKTtcblxuICAgIGxldCBkZXB0aFRleHR1cmVDb3VudCA9IDA7XG4gICAgbGV0IHBvaW50RGVwdGhUZXh0dXJlQ291bnQgPSAwO1xuICAgIGNvbnN0IGxpZ2h0Q29tcG9uZW50cyA9IHRoaXMuX19lbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnRzV2l0aFR5cGUoTGlnaHRDb21wb25lbnQpIGFzIExpZ2h0Q29tcG9uZW50W107XG4gICAgdGhpcy5fX2xpZ2h0VHlwZXMubGVuZ3RoID0gbGlnaHRDb21wb25lbnRzLmxlbmd0aDtcbiAgICB0aGlzLl9fbGlnaHRFbmFibGVzLmxlbmd0aCA9IGxpZ2h0Q29tcG9uZW50cy5sZW5ndGg7XG4gICAgdGhpcy5fX2xpZ2h0Q2FzdFNoYWRvd3MubGVuZ3RoID0gbGlnaHRDb21wb25lbnRzLmxlbmd0aDtcbiAgICB0aGlzLl9fbGlnaHRTaWRzLmxlbmd0aCA9IGxpZ2h0Q29tcG9uZW50cy5sZW5ndGg7XG4gICAgdGhpcy5fX2Fzc2lnblNoYWRvd1Nsb3RzKFxuICAgICAgbGlnaHRDb21wb25lbnRzLFxuICAgICAgc2hhZG93Q2FzdGVycy5sZW5ndGggPiAwIHx8IChyYXltYXJjaGluZ1NoYWRvd1Bhc3NQcm92aWRlcj8uaGFzQ2FzdGVyKCkgPz8gZmFsc2UpXG4gICAgKTtcbiAgICAvLyBBIHNwb3Qgb3IgZGlyZWN0aW9uYWwgbGlnaHQgcmVuZGVycyBpdHMgc2hhZG93IG1hcCBmcm9tIGEgY2FtZXJhIHN5bmNocm9uaXplZCB0byBpdC4gSW1wb3J0ZWQgbGlnaHRzIG9ubHlcbiAgICAvLyBnZXQgb25lIHdoZW4gdGhleSBjYXN0IHNoYWRvd3MgKE1vZGVsQ29udmVydGVyKSwgc28gYXR0YWNoIGl0IGhlcmUgZm9yIHRoZSBsaWdodHMgdGhhdCBzdGFydGVkIGNhc3RpbmdcbiAgICAvLyBzaGFkb3dzIGxhdGVyIChlLmcuIGVuYWJsZWQgaW4gdGhlIGVkaXRvcikuXG4gICAgZm9yIChjb25zdCBsaWdodENvbXBvbmVudCBvZiBsaWdodENvbXBvbmVudHMpIHtcbiAgICAgIGlmIChsaWdodENvbXBvbmVudC5fc2hhZG93U2xvdCA+PSAwKSB7XG4gICAgICAgIGF0dGFjaExpZ2h0U2hhZG93Q2FtZXJhKHRoaXMuX19lbmdpbmUsIGxpZ2h0Q29tcG9uZW50LmVudGl0eSBhcyBJTGlnaHRFbnRpdHkpO1xuICAgICAgfVxuICAgIH1cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGxpZ2h0Q29tcG9uZW50cy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgbGlnaHRDb21wb25lbnQgPSBsaWdodENvbXBvbmVudHNbaV07XG4gICAgICB0aGlzLl9fbGlnaHRUeXBlc1tpXSA9IGxpZ2h0Q29tcG9uZW50LnR5cGU7XG4gICAgICB0aGlzLl9fbGlnaHRFbmFibGVzW2ldID0gbGlnaHRDb21wb25lbnQuZW5hYmxlO1xuICAgICAgdGhpcy5fX2xpZ2h0Q2FzdFNoYWRvd3NbaV0gPSBsaWdodENvbXBvbmVudC5jYXN0U2hhZG93O1xuICAgICAgdGhpcy5fX2xpZ2h0U2lkc1tpXSA9IGxpZ2h0Q29tcG9uZW50LmNvbXBvbmVudFNJRDtcblxuICAgICAgY29uc3Qgc2hhZG93U2xvdCA9IGxpZ2h0Q29tcG9uZW50Ll9zaGFkb3dTbG90O1xuICAgICAgaWYgKHNoYWRvd1Nsb3QgPCAwKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuXG4gICAgICBpZiAobGlnaHRDb21wb25lbnQudHlwZSA9PT0gTGlnaHRUeXBlLlBvaW50KSB7XG4gICAgICAgIGNvbnN0IGZhclBsYW5lID0gdGhpcy5fX2dldFBvaW50TGlnaHRGYXJQbGFuZShsaWdodENvbXBvbmVudCwgZW50aXRpZXMpO1xuICAgICAgICBjb25zdCBzaGFkb3dNYXBFeHByZXNzaW9uID0gbmV3IEV4cHJlc3Npb24oKTtcbiAgICAgICAgY29uc3QgcG9pbnRTaGFkb3dNYXBSZW5kZXJQYXNzZXMgPSB0aGlzLl9fcG9pbnRTaGFkb3dNYXAuZ2V0UmVuZGVyUGFzc2VzKFxuICAgICAgICAgIHNoYWRvd0Nhc3RlcnMsXG4gICAgICAgICAgbGlnaHRDb21wb25lbnQuZW50aXR5IGFzIElTY2VuZUdyYXBoRW50aXR5ICYgSUxpZ2h0RW50aXR5TWV0aG9kcyxcbiAgICAgICAgICBzaGFkb3dTbG90LFxuICAgICAgICAgIGZhclBsYW5lXG4gICAgICAgICk7XG4gICAgICAgIC8vIFRoZSBTREYgY2FzdGVyIHBhc3NlcyBtdXN0IGJlIGluc2VydGVkIGJldHdlZW4gdGhlIGZyb250IGFuZCBiYWNrIG1lc2ggcGFzc2VzLFxuICAgICAgICAvLyBiZWNhdXNlIHRoZSBiYWNrIG1lc2ggcGFzcyBjbGVhcnMgdGhlIGRlcHRoIGJ1ZmZlciBhZ2Fpbi4gVGhlIFNERiBwYXNzIHdyaXRlc1xuICAgICAgICAvLyBkZXB0aC10ZXN0aW5nIG1vbWVudHMgc28gdGhlIG5lYXJlc3Qgb2YgdGhlIG1lc2ggYW5kIFNERiBzdXJmYWNlcyBpcyBrZXB0LlxuICAgICAgICBjb25zdCBmcm9udENhc3RlclBhc3NlcyA9XG4gICAgICAgICAgcmF5bWFyY2hpbmdTaGFkb3dQYXNzUHJvdmlkZXI/LmNyZWF0ZVBhc3Nlcyh7XG4gICAgICAgICAgICBsaWdodENvbXBvbmVudCxcbiAgICAgICAgICAgIGxpZ2h0RW50aXR5OiBsaWdodENvbXBvbmVudC5lbnRpdHkgYXMgSVNjZW5lR3JhcGhFbnRpdHkgJiBJTGlnaHRFbnRpdHlNZXRob2RzLFxuICAgICAgICAgICAgZnJhbWVidWZmZXI6IHRoaXMuX19wb2ludFNoYWRvd01hcC5nZXRTaGFkb3dNb21lbnRGcmFtZWJ1ZmZlcigpLFxuICAgICAgICAgICAga2luZDogJ3BhcmFib2xvaWRGcm9udCcsXG4gICAgICAgICAgICBzaGFkb3dTbG90LFxuICAgICAgICAgICAgZmFyUGxhbmUsXG4gICAgICAgICAgfSkgPz8gW107XG4gICAgICAgIGNvbnN0IGJhY2tDYXN0ZXJQYXNzZXMgPVxuICAgICAgICAgIHJheW1hcmNoaW5nU2hhZG93UGFzc1Byb3ZpZGVyPy5jcmVhdGVQYXNzZXMoe1xuICAgICAgICAgICAgbGlnaHRDb21wb25lbnQsXG4gICAgICAgICAgICBsaWdodEVudGl0eTogbGlnaHRDb21wb25lbnQuZW50aXR5IGFzIElTY2VuZUdyYXBoRW50aXR5ICYgSUxpZ2h0RW50aXR5TWV0aG9kcyxcbiAgICAgICAgICAgIGZyYW1lYnVmZmVyOiB0aGlzLl9fcG9pbnRTaGFkb3dNYXAuZ2V0U2hhZG93TW9tZW50RnJhbWVidWZmZXIoKSxcbiAgICAgICAgICAgIGtpbmQ6ICdwYXJhYm9sb2lkQmFjaycsXG4gICAgICAgICAgICBzaGFkb3dTbG90LFxuICAgICAgICAgICAgZmFyUGxhbmUsXG4gICAgICAgICAgfSkgPz8gW107XG4gICAgICAgIHNoYWRvd01hcEV4cHJlc3Npb24uYWRkUmVuZGVyUGFzc2VzKFtcbiAgICAgICAgICBwb2ludFNoYWRvd01hcFJlbmRlclBhc3Nlc1swXSxcbiAgICAgICAgICAuLi5mcm9udENhc3RlclBhc3NlcyxcbiAgICAgICAgICBwb2ludFNoYWRvd01hcFJlbmRlclBhc3Nlc1sxXSxcbiAgICAgICAgICAuLi5iYWNrQ2FzdGVyUGFzc2VzLFxuICAgICAgICBdKTtcbiAgICAgICAgZXhwcmVzc2lvbnMucHVzaChzaGFkb3dNYXBFeHByZXNzaW9uKTtcbiAgICAgICAgY29uc3Qge1xuICAgICAgICAgIGJsdXJFeHByZXNzaW9uOiBibHVyRXhwcmVzc2lvblBvaW50TGlnaHQsXG4gICAgICAgICAgYmx1cnJlZFJlbmRlclRhcmdldDogYmx1cnJlZFJlbmRlclRhcmdldFBvaW50TGlnaHQsXG4gICAgICAgICAgcmVuZGVyUGFzc2VzQmx1cnJlZDogX3JlbmRlclBhc3Nlc0JsdXJyZWRQb2ludExpZ2h0LFxuICAgICAgICB9ID0gdGhpcy5fX2dhdXNzaWFuQmx1ci5jcmVhdGVHYXVzc2lhbkJsdXJFeHByZXNzaW9uKHtcbiAgICAgICAgICB0ZXh0dXJlVG9CbHVyOiB0aGlzLl9fcG9pbnRTaGFkb3dNYXAuZ2V0U2hhZG93TW9tZW50RnJhbWVidWZmZXIoKS5nZXRDb2xvckF0dGFjaGVkUmVuZGVyVGFyZ2V0VGV4dHVyZSgwKSEsXG4gICAgICAgICAgcGFyYW1ldGVyczoge1xuICAgICAgICAgICAgYmx1clBhc3NMZXZlbDogMyxcbiAgICAgICAgICAgIGdhdXNzaWFuS2VybmVsU2l6ZTogNSxcbiAgICAgICAgICAgIGdhdXNzaWFuVmFyaWFuY2U6IDUsXG4gICAgICAgICAgICBzeW50aGVzaXplQ29lZmZpY2llbnQ6IFsxLjAgLyA0LCAxLjAgLyA0LCAxLjAgLyA0LCAxLjAgLyA0LCAxLjAgLyA0LCAxLjAgLyA0XSxcbiAgICAgICAgICAgIGlzUmVkdWNlQnVmZmVyOiB0cnVlLFxuICAgICAgICAgICAgdGV4dHVyZUZvcm1hdDogVGV4dHVyZUZvcm1hdC5SR0JBMTZGLFxuICAgICAgICAgICAgb3V0cHV0RnJhbWVCdWZmZXI6IHRoaXMuX19wb2ludFNoYWRvd01hcEFycmF5RnJhbWVidWZmZXIsXG4gICAgICAgICAgICBvdXRwdXRGcmFtZUJ1ZmZlckxheWVySW5kZXg6IHBvaW50RGVwdGhUZXh0dXJlQ291bnQsXG4gICAgICAgICAgfSxcbiAgICAgICAgfSk7XG4gICAgICAgIHRoaXMuX19zZXRQYXJhYm9sb2lkQmx1cnJlZFNoYWRvd01hcChibHVycmVkUmVuZGVyVGFyZ2V0UG9pbnRMaWdodCwgZW50aXRpZXMsIGFkZGl0aW9uYWxNYXRlcmlhbHMpO1xuICAgICAgICBleHByZXNzaW9ucy5wdXNoKGJsdXJFeHByZXNzaW9uUG9pbnRMaWdodCk7XG4gICAgICAgIGRlcHRoVGV4dHVyZUluZGV4TGlzdFtzaGFkb3dTbG90XSA9IHBvaW50RGVwdGhUZXh0dXJlQ291bnQ7XG4gICAgICAgIHBvaW50TGlnaHRGYXJQbGFuZUxpc3Rbc2hhZG93U2xvdF0gPSBmYXJQbGFuZTtcbiAgICAgICAgcG9pbnREZXB0aFRleHR1cmVDb3VudCsrO1xuICAgICAgfSBlbHNlIGlmIChsaWdodENvbXBvbmVudC50eXBlID09PSBMaWdodFR5cGUuU3BvdCB8fCBsaWdodENvbXBvbmVudC50eXBlID09PSBMaWdodFR5cGUuRGlyZWN0aW9uYWwpIHtcbiAgICAgICAgY29uc3Qgc2hhZG93TWFwRXhwcmVzc2lvbiA9IG5ldyBFeHByZXNzaW9uKCk7XG4gICAgICAgIGNvbnN0IHNoYWRvd01hcFJlbmRlclBhc3NlcyA9IHRoaXMuX19zaGFkb3dNYXAuZ2V0UmVuZGVyUGFzc2VzKFxuICAgICAgICAgIHNoYWRvd0Nhc3RlcnMsXG4gICAgICAgICAgbGlnaHRDb21wb25lbnQuZW50aXR5IGFzIElTY2VuZUdyYXBoRW50aXR5ICYgSUxpZ2h0RW50aXR5TWV0aG9kcyAmIElDYW1lcmFFbnRpdHlNZXRob2RzXG4gICAgICAgICk7XG4gICAgICAgIC8vIFRoZSBTREYgY2FzdGVyIHBhc3MgcnVucyBhZnRlciB0aGUgbWVzaCBjYXN0ZXIgcGFzcyBhbmQgZGVwdGgtdGVzdHMgYWdhaW5zdCB0aGVcbiAgICAgICAgLy8gbWVzaCBkZXB0aCwgc28gdGhlIG1vbWVudCBtYXAga2VlcHMgdGhlIG5lYXJlc3Qgb2YgdGhlIHR3byBzdXJmYWNlcy5cbiAgICAgICAgY29uc3QgY2FzdGVyUGFzc2VzID1cbiAgICAgICAgICByYXltYXJjaGluZ1NoYWRvd1Bhc3NQcm92aWRlcj8uY3JlYXRlUGFzc2VzKHtcbiAgICAgICAgICAgIGxpZ2h0Q29tcG9uZW50LFxuICAgICAgICAgICAgbGlnaHRFbnRpdHk6IGxpZ2h0Q29tcG9uZW50LmVudGl0eSBhcyBJU2NlbmVHcmFwaEVudGl0eSAmIElMaWdodEVudGl0eU1ldGhvZHMsXG4gICAgICAgICAgICBmcmFtZWJ1ZmZlcjogdGhpcy5fX3NoYWRvd01hcC5nZXRTaGFkb3dNb21lbnRGcmFtZWJ1ZmZlcigpLFxuICAgICAgICAgICAga2luZDogJ3JlZ3VsYXInLFxuICAgICAgICAgICAgc2hhZG93U2xvdCxcbiAgICAgICAgICB9KSA/PyBbXTtcbiAgICAgICAgc2hhZG93TWFwRXhwcmVzc2lvbi5hZGRSZW5kZXJQYXNzZXMoWy4uLnNoYWRvd01hcFJlbmRlclBhc3NlcywgLi4uY2FzdGVyUGFzc2VzXSk7XG4gICAgICAgIGV4cHJlc3Npb25zLnB1c2goc2hhZG93TWFwRXhwcmVzc2lvbik7XG4gICAgICAgIGNvbnN0IHtcbiAgICAgICAgICBibHVyRXhwcmVzc2lvbjogYmx1ckV4cHJlc3Npb25TcG90TGlnaHQsXG4gICAgICAgICAgYmx1cnJlZFJlbmRlclRhcmdldDogYmx1cnJlZFJlbmRlclRhcmdldFNwb3RMaWdodCxcbiAgICAgICAgICByZW5kZXJQYXNzZXNCbHVycmVkOiBfcmVuZGVyUGFzc2VzQmx1cnJlZFNwb3RMaWdodCxcbiAgICAgICAgfSA9IHRoaXMuX19nYXVzc2lhbkJsdXIuY3JlYXRlR2F1c3NpYW5CbHVyRXhwcmVzc2lvbih7XG4gICAgICAgICAgdGV4dHVyZVRvQmx1cjogdGhpcy5fX3NoYWRvd01hcC5nZXRTaGFkb3dNb21lbnRGcmFtZWJ1ZmZlcigpLmdldENvbG9yQXR0YWNoZWRSZW5kZXJUYXJnZXRUZXh0dXJlKDApISxcbiAgICAgICAgICBwYXJhbWV0ZXJzOiB7XG4gICAgICAgICAgICBibHVyUGFzc0xldmVsOiAzLFxuICAgICAgICAgICAgZ2F1c3NpYW5LZXJuZWxTaXplOiA1LFxuICAgICAgICAgICAgZ2F1c3NpYW5WYXJpYW5jZTogNSxcbiAgICAgICAgICAgIHN5bnRoZXNpemVDb2VmZmljaWVudDogWzEuMCAvIDQsIDEuMCAvIDQsIDEuMCAvIDQsIDEuMCAvIDQsIDEuMCAvIDQsIDEuMCAvIDRdLFxuICAgICAgICAgICAgaXNSZWR1Y2VCdWZmZXI6IHRydWUsXG4gICAgICAgICAgICB0ZXh0dXJlRm9ybWF0OiBUZXh0dXJlRm9ybWF0LlJHMTZGLFxuICAgICAgICAgICAgb3V0cHV0RnJhbWVCdWZmZXI6IHRoaXMuX19zaGFkb3dNYXBBcnJheUZyYW1lYnVmZmVyLFxuICAgICAgICAgICAgb3V0cHV0RnJhbWVCdWZmZXJMYXllckluZGV4OiBkZXB0aFRleHR1cmVDb3VudCxcbiAgICAgICAgICB9LFxuICAgICAgICB9KTtcbiAgICAgICAgdGhpcy5fX3NldEJsdXJyZWRTaGFkb3dNYXAoYmx1cnJlZFJlbmRlclRhcmdldFNwb3RMaWdodCwgZW50aXRpZXMsIGFkZGl0aW9uYWxNYXRlcmlhbHMpO1xuICAgICAgICBleHByZXNzaW9ucy5wdXNoKGJsdXJFeHByZXNzaW9uU3BvdExpZ2h0KTtcbiAgICAgICAgZGVwdGhUZXh0dXJlSW5kZXhMaXN0W3NoYWRvd1Nsb3RdID0gZGVwdGhUZXh0dXJlQ291bnQ7XG4gICAgICAgIGRlcHRoVGV4dHVyZUNvdW50Kys7XG4gICAgICB9XG4gICAgfVxuXG4gICAgdGhpcy5fX2RlcHRoVGV4dHVyZUluZGV4TGlzdCA9IGRlcHRoVGV4dHVyZUluZGV4TGlzdDtcbiAgICB0aGlzLl9fc2V0RGVwdGhUZXh0dXJlSW5kZXhMaXN0KGVudGl0aWVzLCBkZXB0aFRleHR1cmVJbmRleExpc3QsIGFkZGl0aW9uYWxNYXRlcmlhbHMpO1xuICAgIHRoaXMuX19wb2ludExpZ2h0RmFyUGxhbmVMaXN0ID0gcG9pbnRMaWdodEZhclBsYW5lTGlzdDtcbiAgICB0aGlzLl9fc2V0UG9pbnRMaWdodEZhclBsYW5lTGlzdChlbnRpdGllcywgcG9pbnRMaWdodEZhclBsYW5lTGlzdCwgYWRkaXRpb25hbE1hdGVyaWFscyk7XG5cbiAgICByZXR1cm4gZXhwcmVzc2lvbnM7XG4gIH1cblxuICAvKipcbiAgICogQXNzaWducyB0aGUgc2hhZG93IHNsb3RzICh0aGUgaW5kaWNlcyBvZiB0aGUgcGVyLW1hdGVyaWFsIHNoYWRvdyBhcnJheXMpIHRvIHRoZSBsaWdodHMuXG4gICAqXG4gICAqIEEgc2hhZG93IGNhc3RpbmcgbGlnaHQga2VlcHMgdGhlIHNsb3QgZXF1YWwgdG8gaXRzIGNvbXBvbmVudCBTSUQgd2hlbiB0aGUgU0lEIGlzIGJlbG93XG4gICAqIGBDb25maWcubWF4TGlnaHROdW1iZXJgICh0aGUgY29udmVudGlvbiBvZiBtYW51YWwgc2hhZG93IG1hcCBzZXR1cHMpLCBhbmQgdGhlIG90aGVyIHNoYWRvdyBjYXN0aW5nIGxpZ2h0c1xuICAgKiB1c2UgdGhlIGZyZWUgc2xvdHMuIExpZ2h0cyB0aGF0IGRvIG5vdCBjYXN0IHNoYWRvd3MgZ2V0IG5vIHNsb3QuXG4gICAqXG4gICAqIEBwYXJhbSBsaWdodENvbXBvbmVudHMgLSBUaGUgbGl2ZSBsaWdodCBjb21wb25lbnRzXG4gICAqIEBwYXJhbSBoYXNTaGFkb3dDYXN0ZXJzIC0gV2hldGhlciBhbnkgZW50aXR5IGlzIHJlbmRlcmVkIHRvIHRoZSBzaGFkb3cgbWFwc1xuICAgKi9cbiAgcHJpdmF0ZSBfX2Fzc2lnblNoYWRvd1Nsb3RzKGxpZ2h0Q29tcG9uZW50czogTGlnaHRDb21wb25lbnRbXSwgaGFzU2hhZG93Q2FzdGVyczogYm9vbGVhbikge1xuICAgIGNvbnN0IG1heExpZ2h0TnVtYmVyID0gdGhpcy5fX2VuZ2luZS5jb25maWcubWF4TGlnaHROdW1iZXI7XG4gICAgY29uc3QgaXNTbG90VXNlZDogYm9vbGVhbltdID0gbmV3IEFycmF5KG1heExpZ2h0TnVtYmVyKS5maWxsKGZhbHNlKTtcbiAgICBjb25zdCBjYXN0c1NoYWRvdyA9IChsaWdodENvbXBvbmVudDogTGlnaHRDb21wb25lbnQpID0+XG4gICAgICAvLyBXaXRob3V0IGFueSBzaGFkb3cgY2FzdGVyIHRoZSBzaGFkb3cgbWFwIHdvdWxkIHN0YXkgZW1wdHksIHNvIHRoZSBzaGFkb3cgbWFwIGFuZCBibHVyXG4gICAgICAvLyBwYXNzZXMgYXJlIG5vdCBjcmVhdGVkIGF0IGFsbCBhbmQgdGhlIGxpZ2h0IGlzIHRyZWF0ZWQgYXMgbm90IGNhc3Rpbmcgc2hhZG93cy5cbiAgICAgIGhhc1NoYWRvd0Nhc3RlcnMgJiZcbiAgICAgIGxpZ2h0Q29tcG9uZW50LmVuYWJsZSAmJlxuICAgICAgbGlnaHRDb21wb25lbnQuY2FzdFNoYWRvdyAmJlxuICAgICAgKGxpZ2h0Q29tcG9uZW50LnR5cGUgPT09IExpZ2h0VHlwZS5Qb2ludCB8fFxuICAgICAgICBsaWdodENvbXBvbmVudC50eXBlID09PSBMaWdodFR5cGUuU3BvdCB8fFxuICAgICAgICBsaWdodENvbXBvbmVudC50eXBlID09PSBMaWdodFR5cGUuRGlyZWN0aW9uYWwpO1xuXG4gICAgZm9yIChjb25zdCBsaWdodENvbXBvbmVudCBvZiBsaWdodENvbXBvbmVudHMpIHtcbiAgICAgIGNvbnN0IHNpZCA9IGxpZ2h0Q29tcG9uZW50LmNvbXBvbmVudFNJRDtcbiAgICAgIGlmIChjYXN0c1NoYWRvdyhsaWdodENvbXBvbmVudCkgJiYgc2lkIDwgbWF4TGlnaHROdW1iZXIpIHtcbiAgICAgICAgbGlnaHRDb21wb25lbnQuX3NoYWRvd1Nsb3QgPSBzaWQ7XG4gICAgICAgIGlzU2xvdFVzZWRbc2lkXSA9IHRydWU7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBsaWdodENvbXBvbmVudC5fc2hhZG93U2xvdCA9IC0xO1xuICAgICAgfVxuICAgIH1cbiAgICBmb3IgKGNvbnN0IGxpZ2h0Q29tcG9uZW50IG9mIGxpZ2h0Q29tcG9uZW50cykge1xuICAgICAgaWYgKCFjYXN0c1NoYWRvdyhsaWdodENvbXBvbmVudCkgfHwgbGlnaHRDb21wb25lbnQuY29tcG9uZW50U0lEIDwgbWF4TGlnaHROdW1iZXIpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBmcmVlU2xvdCA9IGlzU2xvdFVzZWQuaW5kZXhPZihmYWxzZSk7XG4gICAgICBpZiAoZnJlZVNsb3QgPCAwKSB7XG4gICAgICAgIGlmICghdGhpcy5fX2lzU2hhZG93U2xvdFNob3J0YWdlV2FybmVkKSB7XG4gICAgICAgICAgTG9nZ2VyLmRlZmF1bHQud2FybihcbiAgICAgICAgICAgIGBTaGFkb3dTeXN0ZW06IE1vcmUgdGhhbiBDb25maWcubWF4TGlnaHROdW1iZXIgKCR7bWF4TGlnaHROdW1iZXJ9KSBsaWdodHMgY2FzdCBzaGFkb3dzLiBUaGUgb3RoZXIgbGlnaHRzIGRvIG5vdCBjYXN0IHNoYWRvd3MuYFxuICAgICAgICAgICk7XG4gICAgICAgICAgdGhpcy5fX2lzU2hhZG93U2xvdFNob3J0YWdlV2FybmVkID0gdHJ1ZTtcbiAgICAgICAgfVxuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGxpZ2h0Q29tcG9uZW50Ll9zaGFkb3dTbG90ID0gZnJlZVNsb3Q7XG4gICAgICBpc1Nsb3RVc2VkW2ZyZWVTbG90XSA9IHRydWU7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGJsdXJyZWQgc2hhZG93IG1hcCB0ZXh0dXJlIGZvciBkaXJlY3Rpb25hbCBhbmQgc3BvdCBsaWdodHMgb24gYWxsIGVudGl0eSBtYXRlcmlhbHMuXG4gICAqIENyZWF0ZXMgYSBsaW5lYXIgc2FtcGxlciBhbmQgYXNzaWducyB0aGUgc2hhZG93IG1hcCB0ZXh0dXJlIHRvIHRoZSAnZGVwdGhUZXh0dXJlJyBwYXJhbWV0ZXIuXG4gICAqIEBwYXJhbSBibHVycmVkUmVuZGVyVGFyZ2V0IC0gVGhlIGJsdXJyZWQgc2hhZG93IG1hcCByZW5kZXIgdGFyZ2V0IHRleHR1cmVcbiAgICogQHBhcmFtIGVudGl0aWVzIC0gQXJyYXkgb2Ygc2NlbmUgZ3JhcGggZW50aXRpZXMgdG8gYXBwbHkgdGhlIHNoYWRvdyBtYXAgdG9cbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19zZXRCbHVycmVkU2hhZG93TWFwKFxuICAgIGJsdXJyZWRSZW5kZXJUYXJnZXQ6IFJlbmRlclRhcmdldFRleHR1cmUsXG4gICAgZW50aXRpZXM6IElTY2VuZUdyYXBoRW50aXR5W10sXG4gICAgYWRkaXRpb25hbE1hdGVyaWFsczogcmVhZG9ubHkgTWF0ZXJpYWxbXSA9IFtdXG4gICkge1xuICAgIGNvbnN0IHNhbXBsZXIgPSBuZXcgU2FtcGxlcih0aGlzLl9fZW5naW5lLCB7XG4gICAgICBtaW5GaWx0ZXI6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyLFxuICAgICAgbWFnRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcixcbiAgICAgIHdyYXBTOiBUZXh0dXJlUGFyYW1ldGVyLkNsYW1wVG9FZGdlLFxuICAgICAgd3JhcFQ6IFRleHR1cmVQYXJhbWV0ZXIuQ2xhbXBUb0VkZ2UsXG4gICAgfSk7XG4gICAgc2FtcGxlci5jcmVhdGUoKTtcblxuICAgIGZvciAoY29uc3QgZW50aXR5IG9mIGVudGl0aWVzKSB7XG4gICAgICBjb25zdCBtZXNoQ29tcG9uZW50ID0gZW50aXR5LnRyeVRvR2V0TWVzaCgpO1xuICAgICAgaWYgKG1lc2hDb21wb25lbnQgIT0gbnVsbCAmJiBtZXNoQ29tcG9uZW50Lm1lc2ggIT0gbnVsbCkge1xuICAgICAgICBmb3IgKGxldCBpID0gMDsgaSA8IG1lc2hDb21wb25lbnQubWVzaC5nZXRQcmltaXRpdmVOdW1iZXIoKTsgaSsrKSB7XG4gICAgICAgICAgY29uc3QgcHJpbWl0aXZlID0gbWVzaENvbXBvbmVudC5tZXNoLmdldFByaW1pdGl2ZUF0KGkpO1xuICAgICAgICAgIHNldFBhcmFtQnlOYW1lKHByaW1pdGl2ZS5tYXRlcmlhbCwgJ2RlcHRoVGV4dHVyZScsIHsgdGV4dHVyZTogYmx1cnJlZFJlbmRlclRhcmdldCwgc2FtcGxlcjogc2FtcGxlciB9KTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgICBmb3IgKGNvbnN0IG1hdGVyaWFsIG9mIGFkZGl0aW9uYWxNYXRlcmlhbHMpIHtcbiAgICAgIHNldFBhcmFtQnlOYW1lKG1hdGVyaWFsLCAnZGVwdGhUZXh0dXJlJywgeyB0ZXh0dXJlOiBibHVycmVkUmVuZGVyVGFyZ2V0LCBzYW1wbGVyOiBzYW1wbGVyIH0pO1xuICAgIH1cbiAgICB0aGlzLl9fZGlyZWN0aW9uYWxTaGFkb3dNYXAgPSB7IHRleHR1cmU6IGJsdXJyZWRSZW5kZXJUYXJnZXQsIHNhbXBsZXIgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBibHVycmVkIHBhcmFib2xvaWQgc2hhZG93IG1hcCB0ZXh0dXJlIGZvciBwb2ludCBsaWdodHMgb24gYWxsIGVudGl0eSBtYXRlcmlhbHMuXG4gICAqIENyZWF0ZXMgYSBsaW5lYXIgc2FtcGxlciBhbmQgYXNzaWducyB0aGUgc2hhZG93IG1hcCB0ZXh0dXJlIHRvIHRoZSAncGFyYWJvbG9pZERlcHRoVGV4dHVyZScgcGFyYW1ldGVyLlxuICAgKiBBbHNvIHNldHMgdGhlIFVWIHNjYWxlIHBhcmFtZXRlciBmb3IgcG9pbnQgbGlnaHQgc2hhZG93IG1hcHBpbmcuXG4gICAqIEBwYXJhbSBibHVycmVkUmVuZGVyVGFyZ2V0IC0gVGhlIGJsdXJyZWQgcGFyYWJvbG9pZCBzaGFkb3cgbWFwIHJlbmRlciB0YXJnZXQgdGV4dHVyZVxuICAgKiBAcGFyYW0gZW50aXRpZXMgLSBBcnJheSBvZiBzY2VuZSBncmFwaCBlbnRpdGllcyB0byBhcHBseSB0aGUgc2hhZG93IG1hcCB0b1xuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX3NldFBhcmFib2xvaWRCbHVycmVkU2hhZG93TWFwKFxuICAgIGJsdXJyZWRSZW5kZXJUYXJnZXQ6IFJlbmRlclRhcmdldFRleHR1cmUsXG4gICAgZW50aXRpZXM6IElTY2VuZUdyYXBoRW50aXR5W10sXG4gICAgYWRkaXRpb25hbE1hdGVyaWFsczogcmVhZG9ubHkgTWF0ZXJpYWxbXSA9IFtdXG4gICkge1xuICAgIGNvbnN0IHNhbXBsZXIgPSBuZXcgU2FtcGxlcih0aGlzLl9fZW5naW5lLCB7XG4gICAgICBtaW5GaWx0ZXI6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyLFxuICAgICAgbWFnRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcixcbiAgICAgIHdyYXBTOiBUZXh0dXJlUGFyYW1ldGVyLkNsYW1wVG9FZGdlLFxuICAgICAgd3JhcFQ6IFRleHR1cmVQYXJhbWV0ZXIuQ2xhbXBUb0VkZ2UsXG4gICAgfSk7XG4gICAgc2FtcGxlci5jcmVhdGUoKTtcblxuICAgIGZvciAoY29uc3QgZW50aXR5IG9mIGVudGl0aWVzKSB7XG4gICAgICBjb25zdCBtZXNoQ29tcG9uZW50ID0gZW50aXR5LnRyeVRvR2V0TWVzaCgpO1xuICAgICAgaWYgKG1lc2hDb21wb25lbnQgIT0gbnVsbCAmJiBtZXNoQ29tcG9uZW50Lm1lc2ggIT0gbnVsbCkge1xuICAgICAgICBmb3IgKGxldCBpID0gMDsgaSA8IG1lc2hDb21wb25lbnQubWVzaC5nZXRQcmltaXRpdmVOdW1iZXIoKTsgaSsrKSB7XG4gICAgICAgICAgY29uc3QgcHJpbWl0aXZlID0gbWVzaENvbXBvbmVudC5tZXNoLmdldFByaW1pdGl2ZUF0KGkpO1xuICAgICAgICAgIHNldFBhcmFtQnlOYW1lKHByaW1pdGl2ZS5tYXRlcmlhbCwgJ3BhcmFib2xvaWREZXB0aFRleHR1cmUnLCB7XG4gICAgICAgICAgICB0ZXh0dXJlOiBibHVycmVkUmVuZGVyVGFyZ2V0LFxuICAgICAgICAgICAgc2FtcGxlcjogc2FtcGxlcixcbiAgICAgICAgICB9KTtcbiAgICAgICAgICBzZXRQYXJhbUJ5TmFtZShwcmltaXRpdmUubWF0ZXJpYWwsICdwb2ludExpZ2h0U2hhZG93TWFwVXZTY2FsZScsIDAuOTMpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICAgIGZvciAoY29uc3QgbWF0ZXJpYWwgb2YgYWRkaXRpb25hbE1hdGVyaWFscykge1xuICAgICAgc2V0UGFyYW1CeU5hbWUobWF0ZXJpYWwsICdwYXJhYm9sb2lkRGVwdGhUZXh0dXJlJywgeyB0ZXh0dXJlOiBibHVycmVkUmVuZGVyVGFyZ2V0LCBzYW1wbGVyOiBzYW1wbGVyIH0pO1xuICAgICAgc2V0UGFyYW1CeU5hbWUobWF0ZXJpYWwsICdwb2ludExpZ2h0U2hhZG93TWFwVXZTY2FsZScsIDAuOTMpO1xuICAgIH1cbiAgICB0aGlzLl9fcGFyYWJvbG9pZFNoYWRvd01hcCA9IHsgdGV4dHVyZTogYmx1cnJlZFJlbmRlclRhcmdldCwgc2FtcGxlciB9O1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGRlcHRoIHRleHR1cmUgaW5kZXggbGlzdCBwYXJhbWV0ZXIgb24gYWxsIGVudGl0eSBtYXRlcmlhbHMuXG4gICAqIFRoaXMgcGFyYW1ldGVyIG1hcHMgZWFjaCBsaWdodCB0byBpdHMgY29ycmVzcG9uZGluZyBzaGFkb3cgbWFwIHRleHR1cmUgaW5kZXguXG4gICAqIEBwYXJhbSBlbnRpdGllcyAtIEFycmF5IG9mIHNjZW5lIGdyYXBoIGVudGl0aWVzIHRvIGFwcGx5IHRoZSBpbmRleCBsaXN0IHRvXG4gICAqIEBwYXJhbSBkZXB0aFRleHR1cmVJbmRleExpc3QgLSBBcnJheSBvZiBpbmRpY2VzIG1hcHBpbmcgbGlnaHRzIHRvIHNoYWRvdyBtYXAgdGV4dHVyZXMgKC0xIGZvciBubyBzaGFkb3cpXG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIF9fc2V0RGVwdGhUZXh0dXJlSW5kZXhMaXN0KFxuICAgIGVudGl0aWVzOiBJU2NlbmVHcmFwaEVudGl0eVtdLFxuICAgIGRlcHRoVGV4dHVyZUluZGV4TGlzdDogbnVtYmVyW10sXG4gICAgYWRkaXRpb25hbE1hdGVyaWFsczogcmVhZG9ubHkgTWF0ZXJpYWxbXSA9IFtdXG4gICkge1xuICAgIC8vIHNldFBhcmFtZXRlcigpIGNvcGllcyB0aGUgdmFsdWVzIGludG8gZWFjaCBtYXRlcmlhbCwgc28gb25lIFZlY3Rvck4gY2FuIGJlIHNoYXJlZC5cbiAgICBjb25zdCBpbmRleExpc3QgPSBuZXcgVmVjdG9yTihuZXcgSW50MzJBcnJheShkZXB0aFRleHR1cmVJbmRleExpc3QpKTtcbiAgICBmb3IgKGNvbnN0IGVudGl0eSBvZiBlbnRpdGllcykge1xuICAgICAgY29uc3QgbWVzaENvbXBvbmVudCA9IGVudGl0eS50cnlUb0dldE1lc2goKTtcbiAgICAgIGlmIChtZXNoQ29tcG9uZW50ICE9IG51bGwgJiYgbWVzaENvbXBvbmVudC5tZXNoICE9IG51bGwpIHtcbiAgICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBtZXNoQ29tcG9uZW50Lm1lc2guZ2V0UHJpbWl0aXZlTnVtYmVyKCk7IGkrKykge1xuICAgICAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IG1lc2hDb21wb25lbnQubWVzaC5nZXRQcmltaXRpdmVBdChpKTtcbiAgICAgICAgICBzZXRQYXJhbUJ5TmFtZShwcmltaXRpdmUubWF0ZXJpYWwsICdkZXB0aFRleHR1cmVJbmRleExpc3QnLCBpbmRleExpc3QpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICAgIGZvciAoY29uc3QgbWF0ZXJpYWwgb2YgYWRkaXRpb25hbE1hdGVyaWFscykge1xuICAgICAgc2V0UGFyYW1CeU5hbWUobWF0ZXJpYWwsICdkZXB0aFRleHR1cmVJbmRleExpc3QnLCBpbmRleExpc3QpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHRoZSBmYXIgcGxhbmUgdXNlZCB0byBub3JtYWxpemUgdGhlIHBhcmFib2xvaWQgc2hhZG93IG1hcCBvZiBhIHBvaW50IGxpZ2h0LlxuICAgKlxuICAgKiBUaGUgcHJpb3JpdHkgaXMgdGhlIGV4cGxpY2l0IGBwb2ludExpZ2h0U2hhZG93RmFyUGxhbmVgLCB0aGUgZWZmZWN0aXZlIHJhbmdlIG9mIHRoZVxuICAgKiBsaWdodCwgaXRzIGF1dG9tYXRpYyByYW5nZSwgYW5kIGZpbmFsbHkgdGhlIGZhcnRoZXN0IHNoYWRvdyByZWNlaXZlciBpbiB0aGUgc2NlbmUuXG4gICAqIEEgZmluaXRlIGZhciBwbGFuZSBrZWVwcyB0aGUgY2xlYXJlZCBiYWNrZ3JvdW5kIGRlcHRoIGNsb3NlIHRvIHRoZSBjYXN0ZXJzOyB3aXRoIHRoZVxuICAgKiBsZWdhY3kgdW5saW1pdGVkIGZhciBwbGFuZSBvZiAxMDAwIHRoZSBHYXVzc2lhbiBibHVyIG1peGVzIHRoZSBmYXIgYmFja2dyb3VuZCBpbnRvIHRoZVxuICAgKiBtb21lbnRzIGFuZCB0aGUgc2hhZG93cyBvZiBzY2VuZXMgbXVjaCBzbWFsbGVyIHRoYW4gMTAwMCB1bml0cyBkaXNhcHBlYXIuXG4gICAqXG4gICAqIEBwYXJhbSBsaWdodENvbXBvbmVudCAtIFRoZSBwb2ludCBsaWdodCBjb21wb25lbnRcbiAgICogQHBhcmFtIGVudGl0aWVzIC0gVGhlIGVudGl0aWVzIGluIHRoZSBzY2VuZSAodXNlZCBmb3IgdGhlIGF1dG9tYXRpYyBmYXIgcGxhbmUpXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0UG9pbnRMaWdodEZhclBsYW5lKGxpZ2h0Q29tcG9uZW50OiBMaWdodENvbXBvbmVudCwgZW50aXRpZXM6IElTY2VuZUdyYXBoRW50aXR5W10pIHtcbiAgICBjb25zdCBleHBsaWNpdEZhclBsYW5lID0gbGlnaHRDb21wb25lbnQucG9pbnRMaWdodFNoYWRvd0ZhclBsYW5lO1xuICAgIGlmIChleHBsaWNpdEZhclBsYW5lID4gMCkge1xuICAgICAgcmV0dXJuIGV4cGxpY2l0RmFyUGxhbmU7XG4gICAgfVxuICAgIGlmIChsaWdodENvbXBvbmVudC5yYW5nZSA+IDApIHtcbiAgICAgIHJldHVybiBsaWdodENvbXBvbmVudC5yYW5nZTtcbiAgICB9XG4gICAgLy8gVGhlIGVmZmVjdGl2ZSByYW5nZSBpbmNsdWRlcyB0aGUgYXV0b21hdGljIHJhbmdlIChDb25maWcubGlnaHRBdXRvUmFuZ2VUaHJlc2hvbGQpIGFuZFxuICAgIC8vIENvbmZpZy5saWdodFJhbmdlU2NhbGUuIFRoYXQgcmFuZ2UgaXMgYSBsaWdodC1jdWxsaW5nL3NoYWRpbmcgYm91bmQsIG5vdCBhIHNjZW5lIGJvdW5kOiB3aXRoXG4gICAgLy8gdGhlIGVkaXRvcidzIHRocmVzaG9sZCBvZiAwLjAxIGFuIGludGVuc2l0eS0yMCBsaWdodCBnZXRzIGEgcmFuZ2Ugb2YgNDQuNyBldmVuIGluIGEgc2NlbmVcbiAgICAvLyBvbmx5IGEgZmV3IHVuaXRzIGxhcmdlLiBGaXQgdGhlIGZhciBwbGFuZSB0byB0aGUgcmVjZWl2ZXJzIGluc3RlYWQgYW5kIHVzZSB0aGUgZWZmZWN0aXZlXG4gICAgLy8gcmFuZ2Ugb25seSBhcyBhbiB1cHBlciBib3VuZCAocmVjZWl2ZXJzIGJleW9uZCBpdCBhcmUgdW5saXQgYW55d2F5KS5cbiAgICBjb25zdCBzY2VuZUZhclBsYW5lID0gdGhpcy5fX2dldFNjZW5lRmFyUGxhbmVGb3JQb2ludExpZ2h0KGxpZ2h0Q29tcG9uZW50LCBlbnRpdGllcyk7XG4gICAgY29uc3QgZWZmZWN0aXZlUmFuZ2UgPSBsaWdodENvbXBvbmVudC5fbGlnaHRQcm9wZXJ0eUZvckdwdS5fdlsxXTtcbiAgICBpZiAoZWZmZWN0aXZlUmFuZ2UgPiAwKSB7XG4gICAgICByZXR1cm4gTWF0aC5taW4oc2NlbmVGYXJQbGFuZSwgZWZmZWN0aXZlUmFuZ2UpO1xuICAgIH1cbiAgICByZXR1cm4gc2NlbmVGYXJQbGFuZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIGEgZmFyIHBsYW5lIHRoYXQgY292ZXJzIGV2ZXJ5IHNoYWRvdyByZWNlaXZlciBvZiBhbiB1bmxpbWl0ZWQgcG9pbnQgbGlnaHQuXG4gICAqXG4gICAqIFRoZSBmYXJ0aGVzdCBjb3JuZXIgb2YgdGhlIG1lcmdlZCBBQUJCcyBpcyB1c2VkIHNvIHRoYXQgcmVjZWl2ZXJzIGF0IHRoZSBmYXIgc2lkZSBvZlxuICAgKiBhbiBvYmplY3QgYXJlIHN0aWxsIGluc2lkZSB0aGUgc2hhZG93IG1hcC4gQmFja2dyb3VuZCBhc3NldHMgYW5kIGxpZ2h0IGdpem1vcyBhcmVcbiAgICogaWdub3JlZC4gV2hlbiB0aGUgc2NlbmUgaGFzIG5vIHJlY2VpdmVyLCB0aGUgbGVnYWN5IHZhbHVlIGlzIGtlcHQuXG4gICAqXG4gICAqIEBwYXJhbSBsaWdodENvbXBvbmVudCAtIFRoZSBwb2ludCBsaWdodCBjb21wb25lbnRcbiAgICogQHBhcmFtIGVudGl0aWVzIC0gVGhlIGVudGl0aWVzIGluIHRoZSBzY2VuZVxuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldFNjZW5lRmFyUGxhbmVGb3JQb2ludExpZ2h0KGxpZ2h0Q29tcG9uZW50OiBMaWdodENvbXBvbmVudCwgZW50aXRpZXM6IElTY2VuZUdyYXBoRW50aXR5W10pOiBudW1iZXIge1xuICAgIGNvbnN0IGxpZ2h0UG9zaXRpb25BcnJheSA9IGxpZ2h0Q29tcG9uZW50Ll9saWdodFBvc2l0aW9uRm9yR3B1Ll92O1xuICAgIGNvbnN0IGxpZ2h0UG9zaXRpb24gPSB7XG4gICAgICB4OiBsaWdodFBvc2l0aW9uQXJyYXlbMF0sXG4gICAgICB5OiBsaWdodFBvc2l0aW9uQXJyYXlbMV0sXG4gICAgICB6OiBsaWdodFBvc2l0aW9uQXJyYXlbMl0sXG4gICAgfTtcbiAgICBsZXQgZmFydGhlc3REaXN0YW5jZVNxdWFyZWQgPSAwO1xuICAgIGNvbnN0IHJlY2VpdmVycyA9IGVudGl0aWVzLmZpbHRlcihlbnRpdHkgPT4gaXNTaGFkb3dDYXN0ZXIoZW50aXR5KSAmJiAhaXNMaWdodEVudGl0eShlbnRpdHkpKTtcbiAgICBmb3IgKGNvbnN0IGVudGl0eSBvZiByZWNlaXZlcnMpIHtcbiAgICAgIGNvbnN0IHNjZW5lR3JhcGggPSBlbnRpdHkuZ2V0U2NlbmVHcmFwaCgpO1xuICAgICAgaWYgKCFzY2VuZUdyYXBoLmlzVmlzaWJsZSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IGFhYmIgPSBzY2VuZUdyYXBoLndvcmxkTWVyZ2VkQUFCQjtcbiAgICAgIGlmIChhYWJiICE9IG51bGwgJiYgIWFhYmIuaXNWYW5pbGxhKCkpIHtcbiAgICAgICAgY29uc3QgbWluID0gYWFiYi5taW5Qb2ludDtcbiAgICAgICAgY29uc3QgbWF4ID0gYWFiYi5tYXhQb2ludDtcbiAgICAgICAgY29uc3QgZHggPSBNYXRoLm1heChNYXRoLmFicyhsaWdodFBvc2l0aW9uLnggLSBtaW4ueCksIE1hdGguYWJzKGxpZ2h0UG9zaXRpb24ueCAtIG1heC54KSk7XG4gICAgICAgIGNvbnN0IGR5ID0gTWF0aC5tYXgoTWF0aC5hYnMobGlnaHRQb3NpdGlvbi55IC0gbWluLnkpLCBNYXRoLmFicyhsaWdodFBvc2l0aW9uLnkgLSBtYXgueSkpO1xuICAgICAgICBjb25zdCBkeiA9IE1hdGgubWF4KE1hdGguYWJzKGxpZ2h0UG9zaXRpb24ueiAtIG1pbi56KSwgTWF0aC5hYnMobGlnaHRQb3NpdGlvbi56IC0gbWF4LnopKTtcbiAgICAgICAgZmFydGhlc3REaXN0YW5jZVNxdWFyZWQgPSBNYXRoLm1heChmYXJ0aGVzdERpc3RhbmNlU3F1YXJlZCwgZHggKiBkeCArIGR5ICogZHkgKyBkeiAqIGR6KTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGNvbnN0IHBvc2l0aW9uID0gc2NlbmVHcmFwaC53b3JsZFBvc2l0aW9uO1xuICAgICAgICBjb25zdCBkeCA9IHBvc2l0aW9uLnggLSBsaWdodFBvc2l0aW9uLng7XG4gICAgICAgIGNvbnN0IGR5ID0gcG9zaXRpb24ueSAtIGxpZ2h0UG9zaXRpb24ueTtcbiAgICAgICAgY29uc3QgZHogPSBwb3NpdGlvbi56IC0gbGlnaHRQb3NpdGlvbi56O1xuICAgICAgICBmYXJ0aGVzdERpc3RhbmNlU3F1YXJlZCA9IE1hdGgubWF4KGZhcnRoZXN0RGlzdGFuY2VTcXVhcmVkLCBkeCAqIGR4ICsgZHkgKiBkeSArIGR6ICogZHopO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIFJheW1hcmNoaW5nIHJlY2VpdmVycyBhcmUgbm90IGluIHRoZSByZW5kZXIgZXhwcmVzc2lvbnMnIGVudGl0eSBsaXN0LlxuICAgIGNvbnN0IHJheW1hcmNoaW5nQ29tcG9uZW50cyA9IHRoaXMuX19lbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnRzV2l0aFR5cGUoXG4gICAgICBSYXltYXJjaGluZ0NvbXBvbmVudFxuICAgICkgYXMgUmF5bWFyY2hpbmdDb21wb25lbnRbXTtcbiAgICBmb3IgKGNvbnN0IHJheW1hcmNoaW5nQ29tcG9uZW50IG9mIHJheW1hcmNoaW5nQ29tcG9uZW50cykge1xuICAgICAgY29uc3QgcmF5bWFyY2hpbmdTY2VuZUdyYXBoID0gcmF5bWFyY2hpbmdDb21wb25lbnQuZW50aXR5LnRyeVRvR2V0U2NlbmVHcmFwaCgpO1xuICAgICAgaWYgKHJheW1hcmNoaW5nU2NlbmVHcmFwaCA9PSBudWxsIHx8ICFyYXltYXJjaGluZ1NjZW5lR3JhcGguaXNWaXNpYmxlKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgYWFiYiA9IHJheW1hcmNoaW5nQ29tcG9uZW50LmNhbGNXb3JsZEFBQkIoKTtcbiAgICAgIGlmIChhYWJiID09IG51bGwgfHwgYWFiYi5pc1ZhbmlsbGEoKSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IG1pbiA9IGFhYmIubWluUG9pbnQ7XG4gICAgICBjb25zdCBtYXggPSBhYWJiLm1heFBvaW50O1xuICAgICAgY29uc3QgZHggPSBNYXRoLm1heChNYXRoLmFicyhsaWdodFBvc2l0aW9uLnggLSBtaW4ueCksIE1hdGguYWJzKGxpZ2h0UG9zaXRpb24ueCAtIG1heC54KSk7XG4gICAgICBjb25zdCBkeSA9IE1hdGgubWF4KE1hdGguYWJzKGxpZ2h0UG9zaXRpb24ueSAtIG1pbi55KSwgTWF0aC5hYnMobGlnaHRQb3NpdGlvbi55IC0gbWF4LnkpKTtcbiAgICAgIGNvbnN0IGR6ID0gTWF0aC5tYXgoTWF0aC5hYnMobGlnaHRQb3NpdGlvbi56IC0gbWluLnopLCBNYXRoLmFicyhsaWdodFBvc2l0aW9uLnogLSBtYXgueikpO1xuICAgICAgZmFydGhlc3REaXN0YW5jZVNxdWFyZWQgPSBNYXRoLm1heChmYXJ0aGVzdERpc3RhbmNlU3F1YXJlZCwgZHggKiBkeCArIGR5ICogZHkgKyBkeiAqIGR6KTtcbiAgICB9XG5cbiAgICBpZiAoZmFydGhlc3REaXN0YW5jZVNxdWFyZWQgPD0gMCkge1xuICAgICAgcmV0dXJuIDEwMDA7XG4gICAgfVxuICAgIC8vIEEgc21hbGwgbWFyZ2luIGtlZXBzIHRoZSBmYXJ0aGVzdCByZWNlaXZlciBpbnNpZGUgdGhlIHNoYWRvdyBtYXAuXG4gICAgcmV0dXJuIE1hdGguc3FydChmYXJ0aGVzdERpc3RhbmNlU3F1YXJlZCkgKiAxLjA1ICsgMC4xO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZXMgdGhlIHBlci1zbG90IGZhciBwbGFuZXMgb2YgdGhlIHBvaW50IGxpZ2h0IHNoYWRvdyBtYXBzIHdoZW4gdGhleSBjaGFuZ2UuXG4gICAqIENhbGxpbmcgdGhpcyBldmVyeSBmcmFtZSBrZWVwcyB0aGUgYXV0b21hdGljIGZhciBwbGFuZSBpbiBzeW5jIHdpdGggbW92aW5nIGxpZ2h0cyxcbiAgICogY2FzdGVycyBhbmQgcmVjZWl2ZXJzIHdpdGhvdXQgcmVidWlsZGluZyB0aGUgc2hhZG93IGV4cHJlc3Npb25zLlxuICAgKlxuICAgKiBAcGFyYW0gZW50aXRpZXMgLSBUaGUgZW50aXRpZXMgaW4gdGhlIHNjZW5lXG4gICAqIEBwYXJhbSBhZGRpdGlvbmFsTWF0ZXJpYWxzIC0gTWF0ZXJpYWxzIHRoYXQgYXJlIG5vdCByZWFjaGVkIHRocm91Z2ggdGhlIGVudGl0aWVzXG4gICAqICAgKGZvciBleGFtcGxlIHRoZSByYXltYXJjaGluZyBtYXRlcmlhbClcbiAgICovXG4gIHB1YmxpYyB1cGRhdGVQb2ludExpZ2h0RmFyUGxhbmVzKGVudGl0aWVzOiBJU2NlbmVHcmFwaEVudGl0eVtdLCBhZGRpdGlvbmFsTWF0ZXJpYWxzOiByZWFkb25seSBNYXRlcmlhbFtdID0gW10pIHtcbiAgICBpZiAodGhpcy5fX2VuZ2luZS5jb25maWcubWF4TGlnaHROdW1iZXIgPD0gMCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCBsaWdodENvbXBvbmVudHMgPSB0aGlzLl9fZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50c1dpdGhUeXBlKExpZ2h0Q29tcG9uZW50KSBhcyBMaWdodENvbXBvbmVudFtdO1xuICAgIGNvbnN0IHBvaW50TGlnaHRzID0gbGlnaHRDb21wb25lbnRzLmZpbHRlcihcbiAgICAgIGxpZ2h0Q29tcG9uZW50ID0+XG4gICAgICAgIGxpZ2h0Q29tcG9uZW50LnR5cGUgPT09IExpZ2h0VHlwZS5Qb2ludCAmJlxuICAgICAgICBsaWdodENvbXBvbmVudC5lbmFibGUgJiZcbiAgICAgICAgbGlnaHRDb21wb25lbnQuY2FzdFNoYWRvdyAmJlxuICAgICAgICBsaWdodENvbXBvbmVudC5fc2hhZG93U2xvdCA+PSAwXG4gICAgKTtcbiAgICBpZiAocG9pbnRMaWdodHMubGVuZ3RoID09PSAwKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgbWF4TGlnaHROdW1iZXIgPSB0aGlzLl9fZW5naW5lLmNvbmZpZy5tYXhMaWdodE51bWJlcjtcbiAgICBjb25zdCBuZXdMaXN0OiBudW1iZXJbXSA9IG5ldyBBcnJheShtYXhMaWdodE51bWJlcikuZmlsbCgxMDAwKTtcbiAgICBmb3IgKGNvbnN0IGxpZ2h0Q29tcG9uZW50IG9mIHBvaW50TGlnaHRzKSB7XG4gICAgICBuZXdMaXN0W2xpZ2h0Q29tcG9uZW50Ll9zaGFkb3dTbG90XSA9IHRoaXMuX19nZXRQb2ludExpZ2h0RmFyUGxhbmUobGlnaHRDb21wb25lbnQsIGVudGl0aWVzKTtcbiAgICB9XG5cbiAgICBsZXQgY2hhbmdlZCA9IHRoaXMuX19wb2ludExpZ2h0RmFyUGxhbmVMaXN0Lmxlbmd0aCAhPT0gbWF4TGlnaHROdW1iZXI7XG4gICAgaWYgKCFjaGFuZ2VkKSB7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IG1heExpZ2h0TnVtYmVyOyBpKyspIHtcbiAgICAgICAgaWYgKE1hdGguYWJzKG5ld0xpc3RbaV0gLSB0aGlzLl9fcG9pbnRMaWdodEZhclBsYW5lTGlzdFtpXSkgPiAxZS00KSB7XG4gICAgICAgICAgY2hhbmdlZCA9IHRydWU7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgaWYgKCFjaGFuZ2VkKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgZm9yIChjb25zdCBsaWdodENvbXBvbmVudCBvZiBwb2ludExpZ2h0cykge1xuICAgICAgY29uc3Qgc2hhZG93U2xvdCA9IGxpZ2h0Q29tcG9uZW50Ll9zaGFkb3dTbG90O1xuICAgICAgdGhpcy5fX3BvaW50U2hhZG93TWFwLnNldEZhclBsYW5lKHNoYWRvd1Nsb3QsIG5ld0xpc3Rbc2hhZG93U2xvdF0pO1xuICAgICAgLy8gVGhlIFNERiBjYXN0ZXIgbWF0ZXJpYWxzIGhvbGQgdGhlIGZhciBwbGFuZSBwZXIgc2xvdCBhcyBhIG1hdGVyaWFsIHBhcmFtZXRlci5cbiAgICAgIHRoaXMuX19yYXltYXJjaGluZ1NoYWRvd1Bhc3NQcm92aWRlcj8udXBkYXRlUG9pbnRMaWdodEZhclBsYW5lPy4oc2hhZG93U2xvdCwgbmV3TGlzdFtzaGFkb3dTbG90XSk7XG4gICAgfVxuICAgIHRoaXMuX19wb2ludExpZ2h0RmFyUGxhbmVMaXN0ID0gbmV3TGlzdDtcbiAgICB0aGlzLl9fc2V0UG9pbnRMaWdodEZhclBsYW5lTGlzdChlbnRpdGllcywgbmV3TGlzdCwgYWRkaXRpb25hbE1hdGVyaWFscyk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgcGVyLXNoYWRvdy1zbG90IGZhciBwbGFuZXMgb2YgdGhlIHBhcmFib2xvaWQgc2hhZG93IG1hcHMgb24gYWxsIGVudGl0eSBtYXRlcmlhbHMuXG4gICAqIEBwYXJhbSBlbnRpdGllcyAtIEFycmF5IG9mIHNjZW5lIGdyYXBoIGVudGl0aWVzIHRvIGFwcGx5IHRoZSBmYXIgcGxhbmVzIHRvXG4gICAqIEBwYXJhbSBwb2ludExpZ2h0RmFyUGxhbmVMaXN0IC0gRmFyIHBsYW5lIG9mIGVhY2ggc2hhZG93IHNsb3QgKDEwMDAgZm9yIHNsb3RzIHdpdGhvdXQgYSBwb2ludCBsaWdodClcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19zZXRQb2ludExpZ2h0RmFyUGxhbmVMaXN0KFxuICAgIGVudGl0aWVzOiBJU2NlbmVHcmFwaEVudGl0eVtdLFxuICAgIHBvaW50TGlnaHRGYXJQbGFuZUxpc3Q6IG51bWJlcltdLFxuICAgIGFkZGl0aW9uYWxNYXRlcmlhbHM6IHJlYWRvbmx5IE1hdGVyaWFsW10gPSBbXVxuICApIHtcbiAgICAvLyBzZXRQYXJhbWV0ZXIoKSBjb3BpZXMgdGhlIHZhbHVlcyBpbnRvIGVhY2ggbWF0ZXJpYWwsIHNvIG9uZSBWZWN0b3JOIGNhbiBiZSBzaGFyZWQuXG4gICAgY29uc3QgZmFyUGxhbmVMaXN0ID0gbmV3IFZlY3Rvck4obmV3IEZsb2F0MzJBcnJheShwb2ludExpZ2h0RmFyUGxhbmVMaXN0KSk7XG4gICAgZm9yIChjb25zdCBlbnRpdHkgb2YgZW50aXRpZXMpIHtcbiAgICAgIGNvbnN0IG1lc2hDb21wb25lbnQgPSBlbnRpdHkudHJ5VG9HZXRNZXNoKCk7XG4gICAgICBpZiAobWVzaENvbXBvbmVudCAhPSBudWxsICYmIG1lc2hDb21wb25lbnQubWVzaCAhPSBudWxsKSB7XG4gICAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbWVzaENvbXBvbmVudC5tZXNoLmdldFByaW1pdGl2ZU51bWJlcigpOyBpKyspIHtcbiAgICAgICAgICBjb25zdCBwcmltaXRpdmUgPSBtZXNoQ29tcG9uZW50Lm1lc2guZ2V0UHJpbWl0aXZlQXQoaSk7XG4gICAgICAgICAgc2V0UGFyYW1CeU5hbWUocHJpbWl0aXZlLm1hdGVyaWFsLCAncG9pbnRMaWdodEZhclBsYW5lJywgZmFyUGxhbmVMaXN0KTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgICBmb3IgKGNvbnN0IG1hdGVyaWFsIG9mIGFkZGl0aW9uYWxNYXRlcmlhbHMpIHtcbiAgICAgIHNldFBhcmFtQnlOYW1lKG1hdGVyaWFsLCAncG9pbnRMaWdodEZhclBsYW5lJywgZmFyUGxhbmVMaXN0KTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogRml0cyB0aGUgek5lYXIgb2YgdGhlIHNwb3QgbGlnaHQgc2hhZG93IGNhbWVyYXMgdG8gdGhlIHNjZW5lLlxuICAgKlxuICAgKiBBIHBlcnNwZWN0aXZlIHNoYWRvdyBtYXAgc3BlbmRzIG1vc3Qgb2YgaXRzIGRlcHRoIHJhbmdlIG5lYXIgdGhlIGZhciBwbGFuZSwgd2hpY2ggbWFrZXNcbiAgICogdmFyaWFuY2Ugc2hhZG93IG1hcHMgc2hhbGxvdy4gU2V0dGluZyB6TmVhciBiZWxvdyB0aGUgbmVhcmVzdCBjYXN0ZXIgbWFrZXMgdGhlIGRlcHRoXG4gICAqIGRpc3RyaWJ1dGlvbiBtb3JlIGxpbmVhci4gVGhlIHZhbHVlIGlzIGxpbWl0ZWQgdG8gNSUgb2YgdGhlIGxpZ2h0IHJhbmdlIGFuZCB0byAxLjAgc29cbiAgICogdGhhdCBpdCBzdGF5cyBjb25zZXJ2YXRpdmUuXG4gICAqXG4gICAqIEBwYXJhbSBlbnRpdGllcyAtIFRoZSBlbnRpdGllcyBpbiB0aGUgc2NlbmVcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX191cGRhdGVTcG90TGlnaHRTaGFkb3daTmVhcihlbnRpdGllczogSVNjZW5lR3JhcGhFbnRpdHlbXSkge1xuICAgIHVwZGF0ZVNwb3RMaWdodFNoYWRvd1pOZWFyKHRoaXMuX19lbmdpbmUsIGVudGl0aWVzKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBkZXB0aCBiaWFzIHByb2plY3Rpb24tdmlldyBtYXRyaWNlcyBmb3Igc2hhZG93IG1hcHBpbmcgb24gYWxsIFBCUiBtYXRlcmlhbHMuXG4gICAqIENhbGN1bGF0ZXMgYW5kIGFwcGxpZXMgYmlhcyBtYXRyaWNlcyBmb3IgZGlyZWN0aW9uYWwgYW5kIHNwb3QgbGlnaHRzIHRvIHJlZHVjZSBzaGFkb3cgYWNuZS5cbiAgICogQHBhcmFtIGVudGl0aWVzIC0gQXJyYXkgb2Ygc2NlbmUgZ3JhcGggZW50aXRpZXMgdG8gYXBwbHkgdGhlIGJpYXMgbWF0cmljZXMgdG9cbiAgICovXG4gIHB1YmxpYyBzZXREZXB0aEJpYXNQVihlbnRpdGllczogSVNjZW5lR3JhcGhFbnRpdHlbXSwgYWRkaXRpb25hbE1hdGVyaWFsczogcmVhZG9ubHkgTWF0ZXJpYWxbXSA9IFtdKSB7XG4gICAgLy8gVGhlIG1hdGVyaWFscyBoYXZlIG5vIGRlcHRoQmlhc1BWIHBhcmFtZXRlciB3aGVuIHRoZXJlIGFyZSBubyBzaGFkb3cgc2xvdHMuXG4gICAgaWYgKHRoaXMuX19lbmdpbmUuY29uZmlnLm1heExpZ2h0TnVtYmVyIDw9IDApIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICAvLyBBdXRvLWZpdCBEaXJlY3Rpb25hbExpZ2h0IHNoYWRvdyBjYW1lcmEgdm9sdW1lIHRvIGNvdmVyIHRoZSB3aG9sZSBzY2VuZS5cbiAgICAvLyBOb3RlOiBUaGlzIGRvZXMgbm90IG1vdmUgdGhlIGxpZ2h0OyBpdCBvbmx5IGFkanVzdHMgc2hhZG93QXJlYVNpemVGb3JEaXJlY3Rpb25hbExpZ2h0IGFuZCByYW5nZS5cbiAgICB0aGlzLl9fZGlyZWN0aW9uYWxBdXRvRml0LnVwZGF0ZShlbnRpdGllcyk7XG4gICAgdGhpcy5fX3VwZGF0ZVNwb3RMaWdodFNoYWRvd1pOZWFyKGVudGl0aWVzKTtcbiAgICB0aGlzLnVwZGF0ZVBvaW50TGlnaHRGYXJQbGFuZXMoZW50aXRpZXMsIGFkZGl0aW9uYWxNYXRlcmlhbHMpO1xuXG4gICAgLy8gVGhpcyBydW5zIGV2ZXJ5IGZyYW1lLCBzbyB0aGUgYXJyYXlzIGFuZCB0aGUgVmVjdG9yTiBhcmUgcmV1c2VkLiBzZXRQYXJhbWV0ZXIoKSBjb3BpZXMgdGhlXG4gICAgLy8gdmFsdWVzIGludG8gdGhlIG1hdGVyaWFsJ3Mgb3duIHZhcmlhYmxlLCBzbyBzaGFyaW5nIG9uZSBWZWN0b3JOIGJldHdlZW4gbWF0ZXJpYWxzIGlzIHNhZmUuXG4gICAgLy8gVGhlIG1hdHJpY2VzIGFyZSBjb21wdXRlZCBpbnRvIGEgc2NyYXRjaCBidWZmZXIgZmlyc3Qgc28gdGhhdCBhIGNoYW5nZSBjYW4gYmUgZGV0ZWN0ZWQuXG4gICAgY29uc3QgYXJyYXlMZW5ndGggPSB0aGlzLl9fZW5naW5lLmNvbmZpZy5tYXhMaWdodE51bWJlciAqIDE2O1xuICAgIGxldCBmbG9hdDMyQXJyYXkgPSB0aGlzLl9fZGVwdGhCaWFzUFZBcnJheTtcbiAgICBsZXQgZGVwdGhCaWFzUFYgPSB0aGlzLl9fZGVwdGhCaWFzUFY7XG4gICAgbGV0IHNjcmF0Y2ggPSB0aGlzLl9fZGVwdGhCaWFzUFZTY3JhdGNoO1xuICAgIGlmIChmbG9hdDMyQXJyYXkgPT0gbnVsbCB8fCBkZXB0aEJpYXNQViA9PSBudWxsIHx8IHNjcmF0Y2ggPT0gbnVsbCB8fCBmbG9hdDMyQXJyYXkubGVuZ3RoICE9PSBhcnJheUxlbmd0aCkge1xuICAgICAgZmxvYXQzMkFycmF5ID0gbmV3IEZsb2F0MzJBcnJheShhcnJheUxlbmd0aCk7XG4gICAgICBkZXB0aEJpYXNQViA9IG5ldyBWZWN0b3JOKGZsb2F0MzJBcnJheSk7XG4gICAgICBzY3JhdGNoID0gbmV3IEZsb2F0MzJBcnJheShhcnJheUxlbmd0aCk7XG4gICAgICB0aGlzLl9fZGVwdGhCaWFzUFZBcnJheSA9IGZsb2F0MzJBcnJheTtcbiAgICAgIHRoaXMuX19kZXB0aEJpYXNQViA9IGRlcHRoQmlhc1BWO1xuICAgICAgdGhpcy5fX2RlcHRoQmlhc1BWU2NyYXRjaCA9IHNjcmF0Y2g7XG4gICAgICB0aGlzLl9fZGVwdGhCaWFzUFZWZXJzaW9uKys7XG4gICAgfSBlbHNlIHtcbiAgICAgIHNjcmF0Y2guZmlsbCgwKTtcbiAgICB9XG5cbiAgICAvLyBJdGVyYXRlIHRoZSBpbnRlcm5hbCBjb21wb25lbnQgYXJyYXkgaW5zdGVhZCBvZiBnZXRDb21wb25lbnRzV2l0aFR5cGUoKSwgd2hpY2ggYWxsb2NhdGVzIGFcbiAgICAvLyBmaWx0ZXJlZCBjb3B5LiBUaGUgbWF0cml4IG9mIGEgbGlnaHQgaXMgc3RvcmVkIGF0IGl0cyBzaGFkb3cgc2xvdC5cbiAgICBjb25zdCBsaWdodENvbXBvbmVudHMgPSB0aGlzLl9fZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuX2dldENvbXBvbmVudHMoTGlnaHRDb21wb25lbnQpIGFzXG4gICAgICB8IChMaWdodENvbXBvbmVudCB8IHVuZGVmaW5lZClbXVxuICAgICAgfCB1bmRlZmluZWQ7XG4gICAgaWYgKGxpZ2h0Q29tcG9uZW50cyAhPSBudWxsKSB7XG4gICAgICBjb25zdCBtYXhMaWdodE51bWJlciA9IHRoaXMuX19lbmdpbmUuY29uZmlnLm1heExpZ2h0TnVtYmVyO1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBsaWdodENvbXBvbmVudHMubGVuZ3RoOyBpKyspIHtcbiAgICAgICAgY29uc3QgbGlnaHRDb21wb25lbnQgPSBsaWdodENvbXBvbmVudHNbaV07XG4gICAgICAgIGlmIChsaWdodENvbXBvbmVudCA9PSBudWxsKSB7XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cbiAgICAgICAgY29uc3Qgc2hhZG93U2xvdCA9IGxpZ2h0Q29tcG9uZW50Ll9zaGFkb3dTbG90O1xuICAgICAgICBpZiAoc2hhZG93U2xvdCA8IDAgfHwgc2hhZG93U2xvdCA+PSBtYXhMaWdodE51bWJlcikge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIGlmIChsaWdodENvbXBvbmVudC50eXBlID09PSBMaWdodFR5cGUuRGlyZWN0aW9uYWwgfHwgbGlnaHRDb21wb25lbnQudHlwZSA9PT0gTGlnaHRUeXBlLlNwb3QpIHtcbiAgICAgICAgICBjb25zdCBsaWdodEVudGl0eSA9IGxpZ2h0Q29tcG9uZW50LmVudGl0eSBhcyBJU2NlbmVHcmFwaEVudGl0eSAmIElMaWdodEVudGl0eU1ldGhvZHMgJiBJQ2FtZXJhRW50aXR5TWV0aG9kcztcbiAgICAgICAgICBjb25zdCBjYW1lcmFDb21wb25lbnQgPSBsaWdodEVudGl0eS50cnlUb0dldENhbWVyYSgpO1xuICAgICAgICAgIGlmIChjYW1lcmFDb21wb25lbnQgIT0gbnVsbCkge1xuICAgICAgICAgICAgY29uc3QgYmlhc1ZpZXdQcm9qZWN0aW9uTWF0cml4ID0gY2FtZXJhQ29tcG9uZW50LmJpYXNWaWV3UHJvamVjdGlvbk1hdHJpeDtcbiAgICAgICAgICAgIHNjcmF0Y2guc2V0KGJpYXNWaWV3UHJvamVjdGlvbk1hdHJpeC5fdiwgc2hhZG93U2xvdCAqIDE2KTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG5cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGFycmF5TGVuZ3RoOyBpKyspIHtcbiAgICAgIGlmIChzY3JhdGNoW2ldICE9PSBmbG9hdDMyQXJyYXlbaV0pIHtcbiAgICAgICAgZmxvYXQzMkFycmF5LnNldChzY3JhdGNoKTtcbiAgICAgICAgdGhpcy5fX2RlcHRoQmlhc1BWVmVyc2lvbisrO1xuICAgICAgICBicmVhaztcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBXcml0aW5nIHRoZSBwYXJhbWV0ZXIgY29zdHMgYSBjb21wYXJpc29uIG9mIG1heExpZ2h0TnVtYmVyICogMTYgZmxvYXRzIHBlciBtYXRlcmlhbCwgd2hpY2hcbiAgICAvLyBkb21pbmF0ZXMgdGhlIGZyYW1lIGluIHNjZW5lcyB3aXRoIHRob3VzYW5kcyBvZiBtYXRlcmlhbHMuIEVhY2ggbWF0ZXJpYWwgaXMgd3JpdHRlbiBvbmx5XG4gICAgLy8gd2hlbiB0aGUgbWF0cmljZXMgY2hhbmdlZCBvciB3aGVuIHRoZSBtYXRlcmlhbCBoYXMgbm90IHJlY2VpdmVkIHRoZSBjdXJyZW50IHZhbHVlcyB5ZXRcbiAgICAvLyAoZS5nLiBhIG5ld2x5IGNyZWF0ZWQgb3IgbmV3bHkgYXNzaWduZWQgbWF0ZXJpYWwpLlxuICAgIGNvbnN0IHZlcnNpb24gPSB0aGlzLl9fZGVwdGhCaWFzUFZWZXJzaW9uO1xuICAgIGNvbnN0IHZlcnNpb25PZk1hdGVyaWFscyA9IHRoaXMuX19kZXB0aEJpYXNQVlZlcnNpb25PZk1hdGVyaWFscztcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGVudGl0aWVzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBtZXNoQ29tcG9uZW50ID0gZW50aXRpZXNbaV0udHJ5VG9HZXRNZXNoKCk7XG4gICAgICBjb25zdCBtZXNoID0gbWVzaENvbXBvbmVudD8ubWVzaDtcbiAgICAgIGlmIChtZXNoICE9IG51bGwpIHtcbiAgICAgICAgY29uc3QgcHJpbWl0aXZlTnVtYmVyID0gbWVzaC5nZXRQcmltaXRpdmVOdW1iZXIoKTtcbiAgICAgICAgZm9yIChsZXQgaiA9IDA7IGogPCBwcmltaXRpdmVOdW1iZXI7IGorKykge1xuICAgICAgICAgIGNvbnN0IG1hdGVyaWFsOiBNYXRlcmlhbCA9IG1lc2guZ2V0UHJpbWl0aXZlQXQoaikubWF0ZXJpYWw7XG4gICAgICAgICAgY29uc3QgbWF0ZXJpYWxVaWQgPSBtYXRlcmlhbC5tYXRlcmlhbFVJRDtcbiAgICAgICAgICBpZiAodmVyc2lvbk9mTWF0ZXJpYWxzW21hdGVyaWFsVWlkXSA9PT0gdmVyc2lvbikge1xuICAgICAgICAgICAgY29udGludWU7XG4gICAgICAgICAgfVxuICAgICAgICAgIHNldFBhcmFtQnlOYW1lKG1hdGVyaWFsLCAnZGVwdGhCaWFzUFYnLCBkZXB0aEJpYXNQVik7XG4gICAgICAgICAgLy8gTWF0ZXJpYWxzIHdpdGhvdXQgdGhlIHBhcmFtZXRlciBhcmUgbGVmdCB1bm1hcmtlZDogbWF0ZXJpYWwgZmllbGRzIGFyZSBmaXhlZCBhdFxuICAgICAgICAgIC8vIGNyZWF0aW9uLCBzbyB0aGlzIG9ubHkgcmUtY2hlY2tzIGEgY2hlYXAgbWFwIGxvb2t1cCBmb3IgdGhlbS5cbiAgICAgICAgICBpZiAobWF0ZXJpYWwuX2FsbEZpZWxkc0luZm8uaGFzKCdkZXB0aEJpYXNQVicpKSB7XG4gICAgICAgICAgICB2ZXJzaW9uT2ZNYXRlcmlhbHNbbWF0ZXJpYWxVaWRdID0gdmVyc2lvbjtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgZm9yIChjb25zdCBtYXRlcmlhbCBvZiBhZGRpdGlvbmFsTWF0ZXJpYWxzKSB7XG4gICAgICBjb25zdCBtYXRlcmlhbFVpZCA9IG1hdGVyaWFsLm1hdGVyaWFsVUlEO1xuICAgICAgaWYgKHZlcnNpb25PZk1hdGVyaWFsc1ttYXRlcmlhbFVpZF0gPT09IHZlcnNpb24pIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBzZXRQYXJhbUJ5TmFtZShtYXRlcmlhbCwgJ2RlcHRoQmlhc1BWJywgZGVwdGhCaWFzUFYpO1xuICAgICAgaWYgKG1hdGVyaWFsLl9hbGxGaWVsZHNJbmZvLmhhcygnZGVwdGhCaWFzUFYnKSkge1xuICAgICAgICB2ZXJzaW9uT2ZNYXRlcmlhbHNbbWF0ZXJpYWxVaWRdID0gdmVyc2lvbjtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQXBwbGllcyB0aGUgbGFzdCBjb21wdXRlZCBzaGFkb3cgc3RhdGUgKHNoYWRvdyBtYXBzLCBpbmRleCBsaXN0IGFuZCBiaWFzIG1hdHJpY2VzKVxuICAgKiB0byBtYXRlcmlhbHMgdGhhdCBhcmUgYXNzaWduZWQgYWZ0ZXIgZ2V0RXhwcmVzc2lvbnMoKSByYW4sIGZvciBleGFtcGxlIHRoZVxuICAgKiByYXltYXJjaGluZyBtYXRlcmlhbCBvZiB0aGUgYnVmZmVyLWxlc3MgZnVsbC1zY3JlZW4gcGFzcy5cbiAgICovXG4gIHB1YmxpYyBhcHBseVNoYWRvd1BhcmFtZXRlcnNUb01hdGVyaWFscyhtYXRlcmlhbHM6IHJlYWRvbmx5IE1hdGVyaWFsW10pIHtcbiAgICBpZiAodGhpcy5fX2VuZ2luZS5jb25maWcubWF4TGlnaHROdW1iZXIgPD0gMCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCBpbmRleExpc3QgPSBuZXcgVmVjdG9yTihcbiAgICAgIG5ldyBJbnQzMkFycmF5KFxuICAgICAgICB0aGlzLl9fZGVwdGhUZXh0dXJlSW5kZXhMaXN0Lmxlbmd0aCA+IDBcbiAgICAgICAgICA/IHRoaXMuX19kZXB0aFRleHR1cmVJbmRleExpc3RcbiAgICAgICAgICA6IG5ldyBBcnJheSh0aGlzLl9fZW5naW5lLmNvbmZpZy5tYXhMaWdodE51bWJlcikuZmlsbCgtMSlcbiAgICAgIClcbiAgICApO1xuICAgIGNvbnN0IGZhclBsYW5lTGlzdCA9IG5ldyBWZWN0b3JOKFxuICAgICAgbmV3IEZsb2F0MzJBcnJheShcbiAgICAgICAgdGhpcy5fX3BvaW50TGlnaHRGYXJQbGFuZUxpc3QubGVuZ3RoID4gMFxuICAgICAgICAgID8gdGhpcy5fX3BvaW50TGlnaHRGYXJQbGFuZUxpc3RcbiAgICAgICAgICA6IG5ldyBBcnJheSh0aGlzLl9fZW5naW5lLmNvbmZpZy5tYXhMaWdodE51bWJlcikuZmlsbCgxMDAwKVxuICAgICAgKVxuICAgICk7XG4gICAgZm9yIChjb25zdCBtYXRlcmlhbCBvZiBtYXRlcmlhbHMpIHtcbiAgICAgIHNldFBhcmFtQnlOYW1lKG1hdGVyaWFsLCAnZGVwdGhUZXh0dXJlSW5kZXhMaXN0JywgaW5kZXhMaXN0KTtcbiAgICAgIHNldFBhcmFtQnlOYW1lKG1hdGVyaWFsLCAncG9pbnRMaWdodEZhclBsYW5lJywgZmFyUGxhbmVMaXN0KTtcbiAgICAgIGlmICh0aGlzLl9fZGlyZWN0aW9uYWxTaGFkb3dNYXAgIT0gbnVsbCkge1xuICAgICAgICBzZXRQYXJhbUJ5TmFtZShtYXRlcmlhbCwgJ2RlcHRoVGV4dHVyZScsIHtcbiAgICAgICAgICB0ZXh0dXJlOiB0aGlzLl9fZGlyZWN0aW9uYWxTaGFkb3dNYXAudGV4dHVyZSxcbiAgICAgICAgICBzYW1wbGVyOiB0aGlzLl9fZGlyZWN0aW9uYWxTaGFkb3dNYXAuc2FtcGxlcixcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgICBpZiAodGhpcy5fX3BhcmFib2xvaWRTaGFkb3dNYXAgIT0gbnVsbCkge1xuICAgICAgICBzZXRQYXJhbUJ5TmFtZShtYXRlcmlhbCwgJ3BhcmFib2xvaWREZXB0aFRleHR1cmUnLCB7XG4gICAgICAgICAgdGV4dHVyZTogdGhpcy5fX3BhcmFib2xvaWRTaGFkb3dNYXAudGV4dHVyZSxcbiAgICAgICAgICBzYW1wbGVyOiB0aGlzLl9fcGFyYWJvbG9pZFNoYWRvd01hcC5zYW1wbGVyLFxuICAgICAgICB9KTtcbiAgICAgICAgc2V0UGFyYW1CeU5hbWUobWF0ZXJpYWwsICdwb2ludExpZ2h0U2hhZG93TWFwVXZTY2FsZScsIDAuOTMpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBSZXNldHMgdGhlIGRpcmVjdGlvbmFsL3Nwb3Qgc2hhZG93IHZvbHVtZSBmaXR0aW5nIGNhY2hlLCBzbyB0aGUgbmV4dCBmcmFtZSByZWNvbXB1dGVzXG4gICAqIHRoZSB2b2x1bWUgKGluY2x1ZGluZyB0aGUgU0RGIGJvdW5kcykuXG4gICAqL1xuICBwdWJsaWMgaW52YWxpZGF0ZVNoYWRvd1ZvbHVtZUZpdHRpbmcoKSB7XG4gICAgdGhpcy5fX2RpcmVjdGlvbmFsQXV0b0ZpdC5pbnZhbGlkYXRlKCk7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIHRoZSBsaWdodCBjb25maWd1cmF0aW9uIGhhcyBjaGFuZ2VkIHNpbmNlIHRoZSBsYXN0IHVwZGF0ZS5cbiAgICogQ29tcGFyZXMgdGhlIGN1cnJlbnQgbGlnaHQgdHlwZXMsIGVuYWJsZSBzdGF0ZXMsIGFuZCBzaGFkb3cgY2FzdGluZyBzdGF0ZXMgd2l0aCBjYWNoZWQgdmFsdWVzLlxuICAgKiBBbHNvIHJldHVybnMgdHJ1ZSBpZiBhIG1hbnVhbCByZWZyZXNoIHdhcyByZXF1ZXN0ZWQgdmlhIHNldE5lZWRzUmVmcmVzaCgpLlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIGFueSBsaWdodCBoYXMgY2hhbmdlZCBpdHMgdHlwZSwgZW5hYmxlIHN0YXRlLCBvciBzaGFkb3cgY2FzdGluZyBzdGF0ZTsgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBwdWJsaWMgaXNMaWdodENoYW5nZWQoKSB7XG4gICAgaWYgKHRoaXMuX19uZWVkc1JlZnJlc2gpIHtcbiAgICAgIHRoaXMuX19uZWVkc1JlZnJlc2ggPSBmYWxzZTtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cblxuICAgIGNvbnN0IGxpZ2h0Q29tcG9uZW50cyA9IHRoaXMuX19lbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnRzV2l0aFR5cGUoTGlnaHRDb21wb25lbnQpIGFzIExpZ2h0Q29tcG9uZW50W107XG5cbiAgICBpZiAodGhpcy5fX2xpZ2h0VHlwZXMubGVuZ3RoICE9PSBsaWdodENvbXBvbmVudHMubGVuZ3RoKSB7XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG5cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGxpZ2h0Q29tcG9uZW50cy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgbGlnaHRDb21wb25lbnQgPSBsaWdodENvbXBvbmVudHNbaV07XG4gICAgICBpZiAoXG4gICAgICAgIHRoaXMuX19saWdodFR5cGVzW2ldICE9PSBsaWdodENvbXBvbmVudC50eXBlIHx8XG4gICAgICAgIHRoaXMuX19saWdodEVuYWJsZXNbaV0gIT09IGxpZ2h0Q29tcG9uZW50LmVuYWJsZSB8fFxuICAgICAgICB0aGlzLl9fbGlnaHRDYXN0U2hhZG93c1tpXSAhPT0gbGlnaHRDb21wb25lbnQuY2FzdFNoYWRvdyB8fFxuICAgICAgICB0aGlzLl9fbGlnaHRTaWRzW2ldICE9PSBsaWdodENvbXBvbmVudC5jb21wb25lbnRTSURcbiAgICAgICkge1xuICAgICAgICByZXR1cm4gdHJ1ZTtcbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlcXVlc3RzIGEgcmVmcmVzaCBvZiBzaGFkb3cgZXhwcmVzc2lvbnMgb24gdGhlIG5leHQgZnJhbWUuXG4gICAqIFRoaXMgaXMgdXNlZnVsIHdoZW4gbWF0ZXJpYWxzIHdpdGggc2hhZG93IHN1cHBvcnQgaGF2ZSBiZWVuIGNoYW5nZWQgb3IgYWRkZWQuXG4gICAqL1xuICBwdWJsaWMgc2V0TmVlZHNSZWZyZXNoKCkge1xuICAgIHRoaXMuX19uZWVkc1JlZnJlc2ggPSB0cnVlO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBRUEsU0FBUyxzQkFBc0I7QUFDL0IsU0FBUyw0QkFBNEI7QUFDckMsU0FBUyxxQkFBcUI7QUFDOUIsU0FBUyxpQkFBcUM7QUFDOUMsU0FBUyxtQkFBbUI7QUFDNUIsU0FBUyxxQkFBcUI7QUFDOUIsU0FBUyx3QkFBd0I7QUFFakMsU0FBUyxzQkFBc0I7QUFDL0IsU0FBUyxlQUFlO0FBQ3hCLFNBQVMsY0FBYztBQUN2QixTQUFTLGtCQUFrQjtBQUszQixTQUFTLGVBQWU7QUFDeEIsU0FBUywrQkFBMEU7QUFDbkYsU0FBUyxvQkFBb0I7QUFDN0IsU0FBUyx3QkFBd0I7QUFDakMsU0FBUyxzQkFBc0I7QUFDL0IsU0FBUyxlQUFlLHNCQUFzQjtBQUM5QyxTQUFTLGdDQUFnQztBQUN6QyxTQUFTLGlCQUFpQjtBQUMxQixTQUFTLGtDQUFrQztBQW9DcEMsSUFBTSxlQUFOLE1BQW1CO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBb0N4QixZQUFZLFFBQWdCLGVBQXVCO0FBN0JuRCxTQUFRQSxLQUFnQyxDQUFDO0FBQ3pDLFNBQVFDLEtBQTRCLENBQUM7QUFDckMsU0FBUUMsS0FBZ0MsQ0FBQztBQUN6QyxTQUFRQyxLQUF3QixDQUFDO0FBQ2pDLFNBQVFDLEtBQStCO0FBT3ZDO0FBQUEsU0FBUUMsS0FBdUI7QUFFL0I7QUFBQSxTQUFRQyxLQUE0QyxDQUFDO0FBRXJELFNBQVFDLEtBQWlCO0FBR3pCO0FBQUEsU0FBUUMsS0FBb0MsQ0FBQztBQUU3QztBQUFBLFNBQVFDLEtBQXFDLENBQUM7QUFVNUMsU0FBS0MsSUFBVztBQUNoQixTQUFLQyxLQUF1QixJQUFJLHlCQUF5QixNQUFNO0FBQy9ELFNBQUtDLEtBQWMsSUFBSSxVQUFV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QUtBLEdBQXNCO0FBQUEsUUFDdEMsQ0FBQztBQUNELHVCQUFlLFVBQVUsOEJBQThCLElBQUk7QUFBQSxNQUM3RDtBQUFBLElBQ0Y7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1PLGdDQUFnQztBQUNyQyxTQUFLZixHQUFxQixXQUFXO0FBQUEsRUFDdkM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFPLGlCQUFpQjtBQUN0QixRQUFJLEtBQUtKLElBQWdCO0FBQ3ZCLFdBQUtBLEtBQWlCO0FBQ3RCLGFBQU87QUFBQSxJQUNUO0FBRUEsVUFBTSxrQkFBa0IsS0FBS0csRUFBUyxvQkFBb0Isc0JBQXNCLGNBQWM7QUFFOUYsUUFBSSxLQUFLVixHQUFhLFdBQVcsZ0JBQWdCLFFBQVE7QUFDdkQsYUFBTztBQUFBLElBQ1Q7QUFFQSxhQUFTLElBQUksR0FBRyxJQUFJLGdCQUFnQixRQUFRLEtBQUs7QUFDL0MsWUFBTSxpQkFBaUIsZ0JBQWdCLENBQUM7QUFDeEMsVUFDRSxLQUFLQSxHQUFhLENBQUMsTUFBTSxlQUFlLFFBQ3hDLEtBQUtDLEdBQWUsQ0FBQyxNQUFNLGVBQWUsVUFDMUMsS0FBS0MsR0FBbUIsQ0FBQyxNQUFNLGVBQWUsY0FDOUMsS0FBS0MsR0FBWSxDQUFDLE1BQU0sZUFBZSxjQUN2QztBQUNBLGVBQU87QUFBQSxNQUNUO0FBQUEsSUFDRjtBQUNBLFdBQU87QUFBQSxFQUNUO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1PLGtCQUFrQjtBQUN2QixTQUFLSSxLQUFpQjtBQUFBLEVBQ3hCO0FBQ0Y7IiwKICAibmFtZXMiOiBbIl9fbGlnaHRUeXBlcyIsICJfX2xpZ2h0RW5hYmxlcyIsICJfX2xpZ2h0Q2FzdFNoYWRvd3MiLCAiX19saWdodFNpZHMiLCAiX19pc1NoYWRvd1Nsb3RTaG9ydGFnZVdhcm5lZCIsICJfX2RlcHRoQmlhc1BWVmVyc2lvbiIsICJfX2RlcHRoQmlhc1BWVmVyc2lvbk9mTWF0ZXJpYWxzIiwgIl9fbmVlZHNSZWZyZXNoIiwgIl9fZGVwdGhUZXh0dXJlSW5kZXhMaXN0IiwgIl9fcG9pbnRMaWdodEZhclBsYW5lTGlzdCIsICJfX2VuZ2luZSIsICJfX2RpcmVjdGlvbmFsQXV0b0ZpdCIsICJfX3NoYWRvd01hcCIsICJfX3BvaW50U2hhZG93TWFwIiwgIl9fZ2F1c3NpYW5CbHVyIiwgIl9fc2hhZG93TWFwQXJyYXlGcmFtZWJ1ZmZlciIsICJfX3BvaW50U2hhZG93TWFwQXJyYXlGcmFtZWJ1ZmZlciIsICJfX3JheW1hcmNoaW5nU2hhZG93UGFzc1Byb3ZpZGVyIiwgIl9fdXBkYXRlU3BvdExpZ2h0U2hhZG93Wk5lYXIiLCAiX19hc3NpZ25TaGFkb3dTbG90cyIsICJfX2dldFBvaW50TGlnaHRGYXJQbGFuZSIsICJfX3NldFBhcmFib2xvaWRCbHVycmVkU2hhZG93TWFwIiwgIl9fc2V0Qmx1cnJlZFNoYWRvd01hcCIsICJfX3NldERlcHRoVGV4dHVyZUluZGV4TGlzdCIsICJfX3NldFBvaW50TGlnaHRGYXJQbGFuZUxpc3QiLCAiX19kaXJlY3Rpb25hbFNoYWRvd01hcCIsICJfX3BhcmFib2xvaWRTaGFkb3dNYXAiLCAiX19nZXRTY2VuZUZhclBsYW5lRm9yUG9pbnRMaWdodCIsICJfX2RlcHRoQmlhc1BWQXJyYXkiLCAiX19kZXB0aEJpYXNQViIsICJfX2RlcHRoQmlhc1BWU2NyYXRjaCJdCn0K
