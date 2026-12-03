import type { ShaderNodeJson } from '../../../types/ShaderNodeJson';
import { CameraComponent } from '../../components/Camera/CameraComponent';
import { RaymarchingComponent } from '../../components/Raymarching/RaymarchingComponent';
import { CompositionType } from '../../definitions';
import { ShaderSemantics } from '../../definitions/ShaderSemantics';
import type { ShaderSemanticsInfo } from '../../definitions/ShaderSemanticsInfo';
import {
  collectRrnJson,
  createNodeBasedRaymarchingComponentShadowMaterial,
  createNodeBasedRaymarchingShadowMaterial,
  RAYMARCHING_COMPONENT_WORLD_MATRIX_SEMANTIC,
} from '../../helpers/materials/createNodeBasedRaymarchingMaterials';
import type {
  RaymarchingShadowPassParams,
  RaymarchingShadowPassProvider,
  ShadowSystem,
} from '../../helpers/Shadow/ShadowSystem';
import type { Material } from '../../materials/core/Material';
import { Scalar } from '../../math/Scalar';
import { Vector2 } from '../../math/Vector2';
import { Vector3 } from '../../math/Vector3';
import { Vector4 } from '../../math/Vector4';
import type { Engine } from '../../system/Engine';
import type { AbstractTexture } from '../../textures/AbstractTexture';
import type { CubeTexture } from '../../textures/CubeTexture';
import type { Sampler } from '../../textures/Sampler';
import { Expression } from '../Expression';
import { RenderPass } from '../RenderPass';

/** Bounds that do not clip a ray: used when an SDF has no finite world AABB. */
const RAYMARCHING_UNBOUNDED_AABB_MIN = Object.freeze(Vector3.fromCopy3(-1e20, -1e20, -1e20));
const RAYMARCHING_UNBOUNDED_AABB_MAX = Object.freeze(Vector3.fromCopy3(1e20, 1e20, 1e20));

/** Cached world AABB of one SDF component (invalidated by version or world matrix). */
export type RaymarchingAabb = {
  min: Vector3;
  max: Vector3;
};

/** The IBL environment of the pipeline, applied to the raymarching PBR materials. */
export type RaymarchingIblEnvironment = {
  diffuse?: CubeTexture;
  specular?: CubeTexture;
  sheen?: CubeTexture;
  rotation: number;
  diffuseContribution: number;
  specularContribution: number;
};

/**
 * The pipeline state that the raymarching renderer reads. {@link ForwardRenderPipeline} implements it.
 */
export interface RaymarchingRendererHost {
  /** Size of the main render target in pixels, used for the scissor rectangles of the SDFs. */
  getRenderTargetSize(): { width: number; height: number };
  /** The shadow system, if shadows are enabled. */
  getShadowSystem(): ShadowSystem | undefined;
  /** Points a buffer-less full-screen pass at the pipeline's main render targets. */
  configurePassTargets(renderPass: RenderPass): void;
  /** The current IBL environment. */
  getIblEnvironment(): RaymarchingIblEnvironment;
  /** The resolved scene color that transmission samples, or undefined if there is none. */
  getBackBuffer(): { texture: AbstractTexture; sampler: Sampler } | undefined;
  /** Rebuilds the frame's expression order, if the pipeline is set up. */
  requestExpressionRebuild(): void;
}

/**
 * Renders the raymarching (SDF) objects for {@link ForwardRenderPipeline}.
 *
 * It owns the raymarching materials (one per component, or the legacy merged material),
 * their buffer-less full-screen passes, the SDF shadow caster materials and passes that
 * the ShadowSystem renders, and the per-frame updates of all of them (world matrices,
 * AABB clipping, scissor rectangles, IBL and back buffer bindings, shadow parameters).
 * The pipeline decides where its expression runs in the frame.
 */
export class RaymarchingRenderer {
  private __engine: Engine;
  private __host: RaymarchingRendererHost;
  /** IBL state already applied to each material (by material object UID). */
  private __iblStates = new Map<number, string>();
  /** Per-component raymarching materials and their buffer-less full-screen passes. */
  private __componentMaterials = new Map<number, Material>();
  private __componentPasses = new Map<number, RenderPass>();
  /** SID of the first per-component pass (it applies the per-frame shared material setup). */
  private __firstComponentPassSID = -1;
  /** Cached world AABBs of the SDFs, used for ray interval clipping and scissors. */
  private __aabbCache = new Map<number, { aabbVersion: number; matrix: number[]; aabb: RaymarchingAabb }>();
  private __expression?: Expression;
  /** The pass of the legacy merged material. */
  private __legacyRenderPass?: RenderPass;
  /** The merged SDF graph of the shadow-casting components. */
  private __shadowJson?: ShaderNodeJson;
  private __shadowRegularMaterial?: Material;
  /** Point light paraboloid shadow materials, one front/back pair per shadow slot. */
  private __shadowPointSlots = new Map<number, { front: Material; back: Material }>();
  /** Whether the SDF shadow casters are split per component (mirrors the visible materials). */
  private __isComponentShadowMode = false;
  /** Per-component regular (spot / directional) SDF shadow caster materials. */
  private __componentShadowRegularMaterials = new Map<number, Material>();
  /** Per shadow slot, per component paraboloid front/back SDF shadow caster materials. */
  private __componentShadowPointSlots = new Map<number, Map<number, { front: Material; back: Material }>>();

  constructor(engine: Engine, host: RaymarchingRendererHost) {
    this.__engine = engine;
    this.__host = host;
  }

  /**
   * Drops the passes and shadow caster materials that reference the pipeline's render targets
   * and shadow maps, when the pipeline destroys its resources. The visible materials are kept:
   * the component materials stay assigned, and the pipeline reassigns the legacy material.
   */
  resetResources() {
    this.__expression = undefined;
    this.__shadowJson = undefined;
    this.__shadowRegularMaterial = undefined;
    this.__shadowPointSlots.clear();
    this.__isComponentShadowMode = false;
    this.__componentShadowRegularMaterials.clear();
    this.__componentShadowPointSlots.clear();
    // The passes reference the destroyed frame buffers; they are recreated on setup.
    this.__componentPasses.clear();
    this.__aabbCache.clear();
    this.__iblStates.clear();
  }

  /**
   * Creates the legacy merged raymarching pass for the pipeline's current render targets.
   * The new pass has no material: the pipeline reassigns it with {@link setLegacyMaterial}
   * after a resize.
   */
  setupLegacyPass() {
    const expression = new Expression();
    expression.tryToSetUniqueName('Raymarching', true);
    const renderPass = new RenderPass(this.__engine);
    renderPass.toClearDepthBuffer = false;
    renderPass.isDepthTest = true;
    this.__host.configurePassTargets(renderPass);
    renderPass.setPreRenderFunction(() => this.__prepareLegacyPass(renderPass));

    expression.addRenderPasses([renderPass]);
    renderPass.tryToSetUniqueName('Raymarching', true);

    this.__expression = expression;
    this.__legacyRenderPass = renderPass;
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
  private __prepareLegacyPass(renderPass: RenderPass) {
    this.applyIbl();
    this.__applyBackBufferTexture();
    const material = renderPass.material;
    if (material == null) {
      return;
    }
    const raymarchingComponents = this.__engine.componentRepository.getComponentsWithType(
      RaymarchingComponent
    ) as RaymarchingComponent[];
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
        // The object id is the stable component SID, matching the node id prefix
        // used when the graphs are merged (collectRrnJson).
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
      material.setParameter('raymarchAabbMin', Vector3.fromCopy3(unionMinX, unionMinY, unionMinZ));
      material.setParameter('raymarchAabbMax', Vector3.fromCopy3(unionMaxX, unionMaxY, unionMaxZ));
    } else {
      material.setParameter('raymarchAabbMin', RAYMARCHING_UNBOUNDED_AABB_MIN);
      material.setParameter('raymarchAabbMax', RAYMARCHING_UNBOUNDED_AABB_MAX);
    }
  }

  /** Implements {@link ForwardRenderPipeline.setRaymarchingMaterial}. */
  setLegacyMaterial(material: Material) {
    this.__legacyRenderPass?.setBufferLessFullScreenRendering(material);
    this.applyIbl();
    this.__applyBackBufferTexture();
    // The raymarching material is not part of any mesh primitive, so the shadow
    // parameters of the last shadow pass setup have to be applied explicitly.
    this.__host.getShadowSystem()?.applyShadowParametersToMaterials([material]);
    // The SDF graph may have changed, so the shadow caster materials are rebuilt from it.
    this.refreshShadowMaterials();
    // A transmission material samples the scene color behind the SDF, so the pass has
    // to run after the opaque expressions. Rebuild the frame expression order.
    this.__host.requestExpressionRebuild();
  }

  /** Implements {@link ForwardRenderPipeline.getRaymarchingMaterial}. */
  getLegacyMaterial(): Material | undefined {
    return this.__legacyRenderPass?.material;
  }

  /** Implements {@link ForwardRenderPipeline.setRaymarchingComponentMaterial}. */
  setComponentMaterial(component: RaymarchingComponent, material: Material) {
    this.__componentMaterials.set(component.componentSID, material);
    this.applyIbl();
    this.__applyBackBufferTexture();
    // The raymarching material is not part of any mesh primitive, so the shadow
    // parameters of the last shadow pass setup have to be applied explicitly.
    this.__host.getShadowSystem()?.applyShadowParametersToMaterials([material]);
    // The SDF graph may have changed, so the shadow caster materials are rebuilt from it.
    this.refreshShadowMaterials();
    this.__host.requestExpressionRebuild();
  }

  /** Implements {@link ForwardRenderPipeline.getRaymarchingComponentMaterial}. */
  getComponentMaterial(component: RaymarchingComponent): Material | undefined {
    return this.__componentMaterials.get(component.componentSID);
  }

  /** Implements {@link ForwardRenderPipeline.removeRaymarchingComponentMaterial}. */
  removeComponentMaterial(component: RaymarchingComponent) {
    if (this.__componentMaterials.delete(component.componentSID)) {
      this.refreshShadowMaterials();
      this.__host.requestExpressionRebuild();
    }
  }

  /** All raymarching materials the pipeline manages (legacy or per component). */
  getAllMaterials(): Material[] {
    const materials: Material[] = [];
    for (const material of this.__componentMaterials.values()) {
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
    return this.getAllMaterials().some(material => material.isShaderDefine('RN_USE_TRANSMISSION'));
  }

  /**
   * Builds the raymarching expression from the current materials.
   *
   * With per-component materials, the expression contains one buffer-less pass per
   * component (component SID order), composited by the depth test. Otherwise the
   * legacy merged pass is used. The expression is empty while no raymarching material
   * is assigned.
   */
  buildExpression(): Expression {
    const expression = new Expression();
    expression.tryToSetUniqueName('Raymarching', true);
    const componentPasses = this.__getComponentPasses();
    if (componentPasses.length > 0) {
      expression.addRenderPasses(componentPasses);
    } else if (this.__legacyRenderPass != null && this.__legacyRenderPass.material != null) {
      expression.addRenderPasses([this.__legacyRenderPass]);
    }
    this.__expression = expression;
    return expression;
  }

  /**
   * Creates or updates the buffer-less render pass of each component that owns a
   * raymarching material, in component SID order. Components without a material are
   * skipped, and stale passes are dropped.
   */
  private __getComponentPasses(): RenderPass[] {
    const passes: RenderPass[] = [];
    const existingComponentSids = new Set<number>();
    this.__firstComponentPassSID = -1;
    if (this.__componentMaterials.size > 0) {
      for (const component of this.__getSortedComponents()) {
        const componentSID = component.componentSID;
        const material = this.__componentMaterials.get(componentSID);
        if (material == null) {
          continue;
        }
        existingComponentSids.add(componentSID);
        let renderPass = this.__componentPasses.get(componentSID);
        if (renderPass == null) {
          renderPass = new RenderPass(this.__engine);
          renderPass.toClearDepthBuffer = false;
          renderPass.isDepthTest = true;
          renderPass.setPreRenderFunction(() => this.__prepareComponentPass(componentSID));
          renderPass.tryToSetUniqueName(`Raymarching_${componentSID}`, true);
          this.__componentPasses.set(componentSID, renderPass);
        }
        renderPass.setBufferLessFullScreenRendering(material);
        this.__host.configurePassTargets(renderPass);
        if (passes.length === 0) {
          this.__firstComponentPassSID = componentSID;
        }
        passes.push(renderPass);
      }
    }
    for (const componentSID of [...this.__componentPasses.keys()]) {
      if (!existingComponentSids.has(componentSID)) {
        this.__componentPasses.delete(componentSID);
      }
    }
    // Drop materials whose components were removed so they neither render nor receive
    // per-frame updates through the shared material helpers.
    for (const componentSID of [...this.__componentMaterials.keys()]) {
      if (
        !existingComponentSids.has(componentSID) &&
        this.__engine.componentRepository.getComponent(RaymarchingComponent, componentSID) == null
      ) {
        this.__componentMaterials.delete(componentSID);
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
  private __prepareComponentPass(componentSID: number) {
    if (componentSID === this.__firstComponentPassSID) {
      // The shared material setup (IBL/back buffer bindings) only has to run once per
      // frame, before the first raymarching pass.
      this.applyIbl();
      this.__applyBackBufferTexture();
    }
    const material = this.__componentMaterials.get(componentSID);
    const component = this.__engine.componentRepository.getComponent(RaymarchingComponent, componentSID) as
      | RaymarchingComponent
      | undefined;
    const sceneGraph = component?.entity.tryToGetSceneGraph();
    if (material == null || component == null || sceneGraph == null) {
      return;
    }
    material.setParameter(RAYMARCHING_COMPONENT_WORLD_MATRIX_SEMANTIC, sceneGraph.matrixInner);
    const aabb = this._getCachedAabb(component);
    material.setParameter('raymarchAabbMin', aabb?.min ?? RAYMARCHING_UNBOUNDED_AABB_MIN);
    material.setParameter('raymarchAabbMax', aabb?.max ?? RAYMARCHING_UNBOUNDED_AABB_MAX);
    this.__componentPasses.get(componentSID)?.setScissorRect(this._calcScissorRect(aabb));
  }

  /**
   * Returns the conservative world AABB of a component's SDF, caching it until the
   * component's AABB version or world matrix changes.
   *
   * @param component - The SDF component
   *
   * @internal
   */
  _getCachedAabb(component: RaymarchingComponent): RaymarchingAabb | null {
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
      matrix.m33,
    ];
    const aabbVersion = RaymarchingComponent.getAABBVersion(this.__engine);
    const cacheKey = component.componentSID;
    const cached = this.__aabbCache.get(cacheKey);
    if (
      cached != null &&
      cached.aabbVersion === aabbVersion &&
      cached.matrix.length === elements.length &&
      cached.matrix.every((value, index) => value === elements[index])
    ) {
      return cached.aabb;
    }

    const aabb = component.calcWorldAABB();
    if (aabb == null) {
      this.__aabbCache.delete(cacheKey);
      return null;
    }
    const result = {
      min: Vector3.fromCopy3(aabb.minPoint.x, aabb.minPoint.y, aabb.minPoint.z),
      max: Vector3.fromCopy3(aabb.maxPoint.x, aabb.maxPoint.y, aabb.maxPoint.z),
    };
    this.__aabbCache.set(cacheKey, { aabbVersion, matrix: elements, aabb: result });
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
  _calcScissorRect(aabb: RaymarchingAabb | null) {
    const { width: targetWidth, height: targetHeight } = this.__host.getRenderTargetSize();
    if (aabb == null || targetWidth <= 0 || targetHeight <= 0) {
      return undefined;
    }
    const camera = this.__engine.componentRepository.getComponent(
      CameraComponent,
      CameraComponent.getCurrent(this.__engine)
    ) as CameraComponent | undefined;
    if (camera == null) {
      return undefined;
    }
    const viewProjection = camera.viewProjectionMatrix;
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (let corner = 0; corner < 8; corner++) {
      const x = (corner & 1) === 0 ? aabb.min.x : aabb.max.x;
      const y = (corner & 2) === 0 ? aabb.min.y : aabb.max.y;
      const z = (corner & 4) === 0 ? aabb.min.z : aabb.max.z;
      const clip = viewProjection.multiplyVector(Vector4.fromCopy4(x, y, z, 1));
      if (clip.w <= 0) {
        // Any corner behind the camera makes the screen projection unreliable.
        return undefined;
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
    // A small margin covers floating point error at the SDF's silhouette.
    const margin = 2;
    const x = Math.max(0, Math.floor(minX) - margin);
    const y = Math.max(0, Math.floor(minY) - margin);
    const right = Math.min(targetWidth, Math.ceil(maxX) + margin);
    const bottom = Math.min(targetHeight, Math.ceil(maxY) + margin);
    const width = right - x;
    const height = bottom - y;
    if (width <= 0 || height <= 0) {
      // The SDF is off-screen: keep a 1x1 scissor so the pass shades one pixel.
      return { x: 0, y: 0, width: 1, height: 1 };
    }
    if (x === 0 && y === 0 && width === targetWidth && height === targetHeight) {
      return undefined;
    }
    return { x, y, width, height };
  }

  /**
   * The raymarching components in a deterministic (component SID) order.
   */
  private __getSortedComponents(): RaymarchingComponent[] {
    const components = (
      this.__engine.componentRepository.getComponentsWithType(RaymarchingComponent) as RaymarchingComponent[]
    ).slice();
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
      this.__applyIblToMaterial(material);
    }
  }

  /**
   * Applies the pipeline's IBL environment to one raymarching material.
   * @param material - The raymarching material
   */
  private __applyIblToMaterial(material: Material) {
    const diffuseEnvValue = material.getTextureParameter(ShaderSemantics.DiffuseEnvTexture.str);
    const specularEnvValue = material.getTextureParameter(ShaderSemantics.SpecularEnvTexture.str);
    if (diffuseEnvValue == null || specularEnvValue == null) {
      // The raymarching material is not using PBR shading.
      return;
    }
    // Present only when the shading graph uses sheen.
    const sheenEnvValue = material.getTextureParameter(ShaderSemantics.SheenEnvTexture.str);
    const ibl = this.__host.getIblEnvironment();
    const diffuse = ibl.diffuse;
    const specular = ibl.specular;
    if (diffuse == null || specular == null) {
      return;
    }

    // The textures may become ready after this is called, so re-apply when anything changed.
    const state = `${diffuse.objectUID}:${diffuse.isTextureReady}:${specular.objectUID}:${
      specular.isTextureReady
    }:${ibl.sheen?.objectUID ?? -1}:${ibl.sheen?.isTextureReady ?? false}:${
      ibl.rotation
    }:${ibl.diffuseContribution}:${ibl.specularContribution}:${specular.iblMipLevelSkip}`;
    if (state === this.__iblStates.get(material.objectUID)) {
      return;
    }
    this.__iblStates.set(material.objectUID, state);

    // Reuse the shared cube sampler created for the material's env texture semantics.
    const sampler = diffuseEnvValue[2] as Sampler;
    if (diffuse.isTextureReady) {
      material.setTextureParameter(ShaderSemantics.DiffuseEnvTexture.str, diffuse, sampler);
    }
    if (specular.isTextureReady) {
      material.setTextureParameter(ShaderSemantics.SpecularEnvTexture.str, specular, sampler);
      if (sheenEnvValue != null) {
        const sheen = ibl.sheen?.isTextureReady ? ibl.sheen : specular;
        const sheenSampler = (sheenEnvValue[2] as Sampler | undefined) ?? sampler;
        material.setTextureParameter(ShaderSemantics.SheenEnvTexture.str, sheen, sheenSampler);
      }
    }
    material.setParameter(
      'iblParameter',
      Vector4.fromCopy4(specular.mipmapLevelNumber, ibl.diffuseContribution, ibl.specularContribution, ibl.rotation)
    );
    material.setParameter('iblMipLevelSkip', specular.iblMipLevelSkip);
    material.setParameter('hdriFormat', Vector2.fromCopy2(diffuse.hdriFormat.index, specular.hdriFormat.index));
  }

  /**
   * Binds the resolved scene color to every raymarching material for transmission.
   *
   * This is the same reference texture the transmission materials of the transparent
   * pass sample. The raymarching expression is rendered after the opaque expressions,
   * so the texture holds the current frame. Materials without the semantic ignore the
   * call, and an identical binding is a no-op, so this is safe to run every frame.
   */
  private __applyBackBufferTexture() {
    const backBuffer = this.__host.getBackBuffer();
    if (backBuffer == null) {
      return;
    }
    for (const material of this.getAllMaterials()) {
      material.setTextureParameter(ShaderSemantics.BackBufferTexture.str, backBuffer.texture, backBuffer.sampler);
    }
  }

  /** Implements {@link ForwardRenderPipeline.refreshRaymarchingShadowMaterial}. */
  refreshShadowMaterials() {
    const previousRegular = this.__shadowRegularMaterial;
    const previousComponentRegular = new Map(this.__componentShadowRegularMaterials);
    this.__shadowJson = undefined;
    this.__shadowRegularMaterial = undefined;
    this.__shadowPointSlots.clear();
    this.__componentShadowRegularMaterials.clear();
    this.__componentShadowPointSlots.clear();
    this.__isComponentShadowMode = this.__componentMaterials.size > 0;

    const shadowSystem = this.__host.getShadowSystem();
    if (shadowSystem == null || this.__engine.config.maxLightNumber <= 0) {
      return;
    }

    if (this.__isComponentShadowMode) {
      // One regular caster material per castShadow component that has a visible
      // material. Paraboloid pairs are created lazily per shadow slot.
      for (const component of this.__getSortedComponents()) {
        const componentSID = component.componentSID;
        if (!component.castShadow || !this.__componentMaterials.has(componentSID)) {
          continue;
        }
        const material = createNodeBasedRaymarchingComponentShadowMaterial(
          this.__engine,
          component,
          'regular',
          previousComponentRegular.get(componentSID)
        );
        if (material != null) {
          this.__componentShadowRegularMaterials.set(componentSID, material);
        }
      }
    } else {
      const castShadowJson = collectRrnJson(this.__engine, { castShadowOnly: true });
      if (castShadowJson.nodes.length > 0) {
        const json = castShadowJson as unknown as ShaderNodeJson;
        this.__shadowJson = json;
        this.__shadowRegularMaterial = createNodeBasedRaymarchingShadowMaterial(
          this.__engine,
          json,
          'regular',
          previousRegular
        );
      }
    }

    shadowSystem.invalidateShadowVolumeFitting();
    shadowSystem.setNeedsRefresh();
  }

  /** Implements {@link ForwardRenderPipeline.getRaymarchingShadowMaterial}. */
  getShadowMaterial(): Material | undefined {
    return this.__shadowRegularMaterial;
  }

  /** Implements {@link ForwardRenderPipeline.getRaymarchingComponentShadowMaterial}. */
  getComponentShadowMaterial(component: RaymarchingComponent): Material | undefined {
    return this.__componentShadowRegularMaterials.get(component.componentSID);
  }

  /**
   * Provider of the SDF shadow caster passes handed to the ShadowSystem.
   */
  getShadowPassProvider(): RaymarchingShadowPassProvider {
    return {
      hasCaster: () =>
        this.__isComponentShadowMode
          ? this.__componentShadowRegularMaterials.size > 0
          : this.__shadowJson != null && this.__shadowRegularMaterial != null,
      createPasses: params => this.__createShadowPasses(params),
      updatePointLightFarPlane: (shadowSlot, farPlane) => this.__updateShadowPointFarPlane(shadowSlot, farPlane),
    };
  }

  /**
   * Returns the paraboloid shadow caster material pair for a shadow slot, creating it on
   * first use. A pair per slot is needed because the light index and the far plane are
   * material parameters, which WebGPU uploads once per frame.
   */
  private __getShadowPointMaterials(
    shadowSlot: number,
    lightComponentSID: number,
    farPlane: number
  ): { front: Material; back: Material } | undefined {
    let pair = this.__shadowPointSlots.get(shadowSlot);
    if (pair == null) {
      const json = this.__shadowJson;
      if (json == null) {
        return undefined;
      }
      const front = createNodeBasedRaymarchingShadowMaterial(this.__engine, json, 'paraboloidFront');
      const back = createNodeBasedRaymarchingShadowMaterial(this.__engine, json, 'paraboloidBack');
      if (front == null || back == null) {
        return undefined;
      }
      pair = { front, back };
      this.__shadowPointSlots.set(shadowSlot, pair);
    }

    // A slot can be reassigned to another light, so keep the light index current.
    const lightIndex = Scalar.fromCopyNumber(lightComponentSID);
    pair.front.setParameter('lightIndex', lightIndex);
    pair.back.setParameter('lightIndex', lightIndex);
    this.__setShadowPointFarPlane(pair, farPlane);
    return pair;
  }

  private __setShadowPointFarPlane(pair: { front: Material; back: Material }, farPlane: number) {
    const value = Scalar.fromCopyNumber(farPlane);
    pair.front.setParameter('shadowFarPlane', value);
    pair.back.setParameter('shadowFarPlane', value);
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
  private __getComponentShadowPointMaterials(
    shadowSlot: number,
    lightComponentSID: number,
    farPlane: number,
    component: RaymarchingComponent
  ): { front: Material; back: Material } | undefined {
    let slotPairs = this.__componentShadowPointSlots.get(shadowSlot);
    if (slotPairs == null) {
      slotPairs = new Map();
      this.__componentShadowPointSlots.set(shadowSlot, slotPairs);
    }
    let pair = slotPairs.get(component.componentSID);
    if (pair == null) {
      const front = createNodeBasedRaymarchingComponentShadowMaterial(this.__engine, component, 'paraboloidFront');
      const back = createNodeBasedRaymarchingComponentShadowMaterial(this.__engine, component, 'paraboloidBack');
      if (front == null || back == null) {
        return undefined;
      }
      pair = { front, back };
      slotPairs.set(component.componentSID, pair);
    }

    // A slot can be reassigned to another light, so keep the light index current.
    const lightIndex = Scalar.fromCopyNumber(lightComponentSID);
    pair.front.setParameter('lightIndex', lightIndex);
    pair.back.setParameter('lightIndex', lightIndex);
    this.__setShadowPointFarPlane(pair, farPlane);
    return pair;
  }

  private __updateShadowPointFarPlane(shadowSlot: number, farPlane: number) {
    const pair = this.__shadowPointSlots.get(shadowSlot);
    if (pair != null) {
      this.__setShadowPointFarPlane(pair, farPlane);
    }
    const componentPairs = this.__componentShadowPointSlots.get(shadowSlot);
    if (componentPairs != null) {
      for (const componentPair of componentPairs.values()) {
        this.__setShadowPointFarPlane(componentPair, farPlane);
      }
    }
  }

  private __createShadowPasses(params: RaymarchingShadowPassParams): RenderPass[] {
    const { lightComponent, kind, shadowSlot, farPlane } = params;

    if (this.__isComponentShadowMode) {
      // One depth-tested caster pass per castShadow component: each keeps its own
      // textures and uniforms in the shadow map.
      const passes: RenderPass[] = [];
      for (const component of this.__getSortedComponents()) {
        const componentSID = component.componentSID;
        if (!component.castShadow || !this.__componentMaterials.has(componentSID)) {
          continue;
        }
        let material: Material | undefined;
        if (kind === 'regular') {
          material = this.__componentShadowRegularMaterials.get(componentSID);
        } else {
          const pair = this.__getComponentShadowPointMaterials(
            shadowSlot,
            lightComponent.componentSID,
            farPlane ?? 1000,
            component
          );
          material = kind === 'paraboloidFront' ? pair?.front : pair?.back;
        }
        if (material == null) {
          continue;
        }
        passes.push(this.__createShadowPass(material, params));
      }
      return passes;
    }

    let material: Material | undefined;
    if (kind === 'regular') {
      material = this.__shadowRegularMaterial;
    } else {
      const pair = this.__getShadowPointMaterials(shadowSlot, lightComponent.componentSID, farPlane ?? 1000);
      material = kind === 'paraboloidFront' ? pair?.front : pair?.back;
    }
    if (material == null) {
      return [];
    }
    return [this.__createShadowPass(material, params)];
  }

  /**
   * Creates one buffer-less SDF shadow caster pass with the given material.
   *
   * @param material - The component's (or merged) shadow caster material
   * @param params - The shadow map variant request
   */
  private __createShadowPass(
    material: Material,
    { lightEntity, framebuffer, kind }: RaymarchingShadowPassParams
  ): RenderPass {
    const renderPass = new RenderPass(this.__engine);
    // Shadow passes are not XR main passes: they use the light camera and run once.
    renderPass.isVrRendering = false;
    renderPass.setBufferLessFullScreenRendering(material);
    renderPass.setFramebuffer(framebuffer);
    // The mesh caster pass of the same light has already cleared the moment map and
    // written its depth, so this pass keeps both and only writes where the SDF is nearer.
    renderPass.toClearColorBuffer = false;
    renderPass.toClearDepthBuffer = false;
    renderPass.isDepthTest = true;
    renderPass.depthWriteMask = true;
    if (kind === 'regular') {
      // The shadow camera must drive get_viewMatrix / get_projectionMatrix in the shader.
      renderPass.cameraComponent = (lightEntity as unknown as { getCamera(): CameraComponent }).getCamera();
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
    if (this.__isComponentShadowMode) {
      this.__syncComponentShadowMaterialParameters();
      return;
    }
    if (this.__shadowJson == null) {
      return;
    }

    const materials: Material[] = [];
    if (this.__shadowRegularMaterial != null) {
      materials.push(this.__shadowRegularMaterial);
    }
    for (const pair of this.__shadowPointSlots.values()) {
      materials.push(pair.front, pair.back);
    }

    const componentMaterials = this.__componentMaterials;
    const legacyMaterial = this.getLegacyMaterial();
    const firstMaterial =
      componentMaterials.size > 0 ? (componentMaterials.values().next().value as Material) : legacyMaterial;
    const copySharedParameter = (material: Material, semantic: string, info: ShaderSemanticsInfo) => {
      if (firstMaterial == null) {
        return;
      }
      if (CompositionType.isTexture(info.compositionType)) {
        const textureParameter = firstMaterial.getTextureParameter(semantic as never);
        if (textureParameter != null) {
          material.setTextureParameter(semantic as never, textureParameter[1], textureParameter[2]);
        }
      } else {
        const value = firstMaterial.getParameter(semantic as never);
        if (value != null) {
          material.setParameter(semantic as never, value);
        }
      }
    };
    const raymarchingComponents = this.__engine.componentRepository.getComponentsWithType(
      RaymarchingComponent
    ) as RaymarchingComponent[];

    // The merged caster graph contains every castShadow component, so its march is
    // clipped to the union of their world AABBs.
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
    const shadowAabbMin = unionable
      ? Vector3.fromCopy3(unionMinX, unionMinY, unionMinZ)
      : RAYMARCHING_UNBOUNDED_AABB_MIN;
    const shadowAabbMax = unionable
      ? Vector3.fromCopy3(unionMaxX, unionMaxY, unionMaxZ)
      : RAYMARCHING_UNBOUNDED_AABB_MAX;

    for (const material of materials) {
      material.setParameter('raymarchAabbMin', shadowAabbMin);
      material.setParameter('raymarchAabbMax', shadowAabbMax);
      for (const info of material.fieldsInfoArray) {
        const semantic = info.semantic;
        if (
          semantic.startsWith('worldMatrix_') ||
          semantic.startsWith('raymarchObjectId_') ||
          semantic === 'raymarchAabbMin' ||
          semantic === 'raymarchAabbMax' ||
          semantic === 'lightIndex' ||
          semantic === 'shadowFarPlane'
        ) {
          continue;
        }
        // Per-component uniform names are `name_<componentSID>` in the merged shadow
        // graph. Read the value from that component's own material.
        const suffixed = /^(.*)_(\d+)$/.exec(semantic);
        const componentMaterial = suffixed != null ? componentMaterials.get(Number(suffixed[2])) : undefined;
        if (componentMaterial != null) {
          const baseSemantic = suffixed![1];
          if (CompositionType.isTexture(info.compositionType)) {
            const textureParameter = componentMaterial.getTextureParameter(baseSemantic as never);
            if (textureParameter != null) {
              material.setTextureParameter(semantic, textureParameter[1], textureParameter[2]);
            }
          } else {
            const value = componentMaterial.getParameter(baseSemantic as never);
            if (value != null) {
              material.setParameter(semantic, value);
            }
          }
        } else {
          copySharedParameter(material, semantic, info);
        }
      }

      // Current transforms/object ids (the visible material is updated later in the frame).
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
  private __syncComponentShadowMaterialParameters() {
    for (const component of this.__getSortedComponents()) {
      const componentSID = component.componentSID;
      if (!component.castShadow) {
        continue;
      }
      const visibleMaterial = this.__componentMaterials.get(componentSID);
      if (visibleMaterial == null) {
        continue;
      }
      const shadowMaterials: Material[] = [];
      const regular = this.__componentShadowRegularMaterials.get(componentSID);
      if (regular != null) {
        shadowMaterials.push(regular);
      }
      for (const slotPairs of this.__componentShadowPointSlots.values()) {
        const pair = slotPairs.get(componentSID);
        if (pair != null) {
          shadowMaterials.push(pair.front, pair.back);
        }
      }
      if (shadowMaterials.length === 0) {
        continue;
      }

      const sceneGraph = component.entity.tryToGetSceneGraph();
      const worldMatrix = sceneGraph?.matrixInner;
      const aabb = this._getCachedAabb(component);
      const aabbMin = aabb?.min ?? RAYMARCHING_UNBOUNDED_AABB_MIN;
      const aabbMax = aabb?.max ?? RAYMARCHING_UNBOUNDED_AABB_MAX;
      for (const shadowMaterial of shadowMaterials) {
        if (worldMatrix != null) {
          shadowMaterial.setParameter(RAYMARCHING_COMPONENT_WORLD_MATRIX_SEMANTIC, worldMatrix);
        }
        shadowMaterial.setParameter('raymarchAabbMin', aabbMin);
        shadowMaterial.setParameter('raymarchAabbMax', aabbMax);
        for (const info of shadowMaterial.fieldsInfoArray) {
          const semantic = info.semantic;
          if (
            semantic === RAYMARCHING_COMPONENT_WORLD_MATRIX_SEMANTIC ||
            semantic === 'raymarchAabbMin' ||
            semantic === 'raymarchAabbMax' ||
            semantic === 'lightIndex' ||
            semantic === 'shadowFarPlane'
          ) {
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
}
