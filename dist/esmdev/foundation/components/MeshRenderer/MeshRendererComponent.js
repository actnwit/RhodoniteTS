// src/foundation/components/MeshRenderer/MeshRendererComponent.ts
import { getMultiDrawStateKeyId, getPrimitiveMeshRendererFingerPrintId } from "../../../webgl/MultiDraw.js";
import { Component } from "../../core/Component.js";
import { applyMixins } from "../../core/EntityRepository.js";
import { ProcessStage } from "../../definitions/ProcessStage.js";
import { RenderBackend } from "../../definitions/RenderBackend.js";
import { isBlend, isBlendWithoutZWrite, isBlendWithZWrite, isTranslucent } from "../../geometry/types/GeometryTypes.js";
import { ModuleManager } from "../../system/ModuleManager.js";
import { CameraComponent } from "../Camera/CameraComponent.js";
import { _getCameraControllerUpdateCount } from "../CameraController/CameraControllerUpdateCount.js";
import { SceneGraphComponent } from "../SceneGraph/SceneGraphComponent.js";
import { TransformComponent } from "../Transform/TransformComponent.js";
import { WellKnownComponentTIDs } from "../WellKnownComponentTIDs.js";
var _MeshRendererComponent = class _MeshRendererComponent extends Component {
  /**
   * Creates a new MeshRendererComponent instance.
   * @param engine - The engine instance
   * @param entityUid - The unique identifier of the entity this component belongs to
   * @param componentSid - The component's system identifier
   * @param entityRepository - The repository managing entities
   * @param isReUse - Whether this component is being reused from a pool
   */
  constructor(engine, entityUid, componentSid, entityRepository, isReUse) {
    super(engine, entityUid, componentSid, entityRepository, isReUse);
    this.he = 1;
    this.ie = 1;
    this.je = 0;
    this.ia = 0;
    this.ae = "";
    this.ke = 0;
    this.calcFingerPrint();
  }
  /**
   * Gets the component type ID for MeshRendererComponent.
   * @returns The component type ID
   */
  static get componentTID() {
    return WellKnownComponentTIDs.MeshRendererComponentTID;
  }
  /**
   * Gets the component type ID for this instance.
   * @returns The component type ID
   */
  get componentTID() {
    return WellKnownComponentTIDs.MeshRendererComponentTID;
  }
  /**
   * Gets the diffuse cube map used for IBL lighting.
   * @returns The diffuse cube map texture or undefined if not set
   */
  get diffuseCubeMap() {
    return this.Yd;
  }
  /**
   * Gets the specular cube map used for IBL lighting.
   * @returns The specular cube map texture or undefined if not set
   */
  get specularCubeMap() {
    return this.Zd;
  }
  /**
   * Gets the sheen cube map used for IBL lighting.
   * @returns The sheen cube map texture or undefined if not set
   */
  get sheenCubeMap() {
    return this._d;
  }
  /**
   * Gets the update count for this component instance.
   * @returns The current update count
   */
  get updateCount() {
    return this.ia;
  }
  /**
   * Gets the global update count for all MeshRendererComponent instances.
   * @returns The global update count
   */
  static get updateCount() {
    return _MeshRendererComponent.ia;
  }
  /**
   * Whether any mesh renderer still has to visit the Load stage.
   *
   * The Engine skips the Load and Logic stages while nothing changed. A mesh assigned or replaced
   * after its renderer was loaded (`MeshComponent.setMesh`) still needs the Load stage to create
   * its GPU vertex data, so the Engine includes this state in its stage gate. A counter is not
   * enough for this: the Engine records its counters at the end of a frame, which would swallow a
   * change made later in that same frame (for example from the Logic stage).
   *
   * @returns True while at least one renderer is waiting for the Load stage
   */
  static get hasPendingLoad() {
    return _MeshRendererComponent.be.size > 0;
  }
  /**
   * Marks this renderer as needing the Load stage because its mesh was assigned, replaced or its
   * vertex data changed. The renderer is processed by the next Load stage, which also runs while
   * the scene is otherwise static (see `hasPendingLoad`).
   */
  markNeedsLoad() {
    this.ia++;
    _MeshRendererComponent.ia++;
    _MeshRendererComponent.be.add(this);
    this.moveStageTo(ProcessStage.Load);
  }
  /**
   * Removes this renderer from the set that keeps the Load stage running.
   */
  ee() {
    _MeshRendererComponent.be.delete(this);
  }
  /**
   * Gets the contribution factor for the diffuse cube map in IBL calculations.
   * @returns The diffuse cube map contribution factor (0.0 to 1.0)
   */
  get diffuseCubeMapContribution() {
    return this.he;
  }
  /**
   * Sets the contribution factor for the diffuse cube map in IBL calculations.
   * @param contribution - The contribution factor (0.0 to 1.0)
   */
  set diffuseCubeMapContribution(contribution) {
    this.he = contribution;
    this.ia++;
    _MeshRendererComponent.ia++;
  }
  /**
   * Gets the contribution factor for the specular cube map in IBL calculations.
   * @returns The specular cube map contribution factor (0.0 to 1.0)
   */
  get specularCubeMapContribution() {
    return this.ie;
  }
  /**
   * Sets the contribution factor for the specular cube map in IBL calculations.
   * @param contribution - The contribution factor (0.0 to 1.0)
   */
  set specularCubeMapContribution(contribution) {
    this.ie = contribution;
    this.ia++;
    _MeshRendererComponent.ia++;
  }
  /**
   * Gets the rotation angle of the cube map in radians.
   * @returns The rotation angle in radians
   */
  get rotationOfCubeMap() {
    return this.je;
  }
  /**
   * Sets the rotation angle of the cube map in radians.
   * @param rotation - The rotation angle in radians
   */
  set rotationOfCubeMap(rotation) {
    this.je = rotation;
    this.ia++;
    _MeshRendererComponent.ia++;
  }
  /**
   * Calculates and updates the fingerprint for this component based on current cube map settings.
   * The fingerprint is used for caching and optimization purposes.
   */
  calcFingerPrint() {
    this.ae = `${this.Yd != null ? this.Yd.textureUID : -1} ${this.Zd != null ? this.Zd.textureUID : -1} ${this._d != null ? this._d.textureUID : -1}`;
    this.ke = _MeshRendererComponent.re(this.ae);
  }
  static re(fingerPrint) {
    let id = _MeshRendererComponent.le.get(fingerPrint);
    if (id == null) {
      id = ++_MeshRendererComponent.qe;
      _MeshRendererComponent.le.set(fingerPrint, id);
    }
    return id;
  }
  /**
   * Gets the current fingerprint of this component.
   * @returns The fingerprint string
   */
  getFingerPrint() {
    return this.ae;
  }
  /**
   * Gets the interned numeric id of the fingerprint. Numeric ids keep the per-frame
   * multi-draw state keys cheap to compare.
   * @returns The fingerprint id
   */
  getFingerPrintId() {
    return this.ke;
  }
  /**
   * Sets the IBL (Image-Based Lighting) cube maps for this mesh renderer.
   * @param diffuseCubeTexture - The diffuse cube map texture for IBL
   * @param specularCubeTexture - The specular cube map texture for IBL
   * @param sheenCubeTexture - Optional sheen cube map texture for IBL
   */
  setIBLCubeMap(diffuseCubeTexture, specularCubeTexture, sheenCubeTexture) {
    if (diffuseCubeTexture == null || specularCubeTexture == null) {
      return;
    }
    this.Yd = diffuseCubeTexture;
    this.Zd = specularCubeTexture;
    this._d = sheenCubeTexture;
    this.calcFingerPrint();
    this.ia++;
    _MeshRendererComponent.ia++;
  }
  /**
   * Common loading method that initializes the rendering strategy based on the render backend.
   * This method sets up either WebGPU or WebGL rendering strategies.
   * @param renderBackend - The render backend to use (WebGPU or WebGL)
   */
  static common_$load({ renderBackend, engine }) {
    const moduleManager = ModuleManager.getInstance();
    const engineUid = engine.objectUID;
    if (renderBackend === RenderBackend.WebGPU) {
      const moduleName = "webgpu";
      const webgpuModule = moduleManager.getModule(moduleName);
      if (!_MeshRendererComponent.Xd.has(engineUid)) {
        _MeshRendererComponent.Xd.set(engineUid, webgpuModule.WebGpuStrategyBasic.init(engine));
      }
      _MeshRendererComponent.Xd.get(engineUid).common_$load();
    } else {
      const moduleName = "webgl";
      const webglModule = moduleManager.getModule(moduleName);
      if (!_MeshRendererComponent.Xd.has(engineUid)) {
        _MeshRendererComponent.Xd.set(
          engineUid,
          webglModule.getRenderingStrategy(engine, renderBackend)
        );
      }
      _MeshRendererComponent.Xd.get(engineUid).common_$load();
    }
  }
  /**
   * Loads and initializes this mesh renderer component.
   * Sets up the component for rendering by loading the associated mesh.
   */
  $load() {
    const meshComponent = this.entity.tryToGetMesh();
    if ((meshComponent == null ? void 0 : meshComponent.mesh) == null) {
      this.ee();
      return;
    }
    const strategy = _MeshRendererComponent.Xd.get(this.c.objectUID);
    if (strategy == null) {
      return;
    }
    const ready = strategy.$load(meshComponent);
    if (!ready) {
      return;
    }
    this.ia++;
    _MeshRendererComponent.ia++;
    this.ee();
    this.moveStageTo(ProcessStage.Unknown);
  }
  /**
   * Sorts and filters mesh components for rendering based on camera frustum and material properties.
   * Performs frustum culling and sorts primitives by render order and depth.
   * @param engine - The engine instance
   * @param renderPass - The render pass containing mesh components and rendering context
   * @returns Array of primitive UIDs sorted for optimal rendering
   */
  static sort_$render(engine, renderPass) {
    var _a;
    const webglResourceRepository = engine.webglResourceRepository;
    const multiDrawGroupVersion = webglResourceRepository != null ? webglResourceRepository.getMultiDrawRepository(engine).version : 0;
    const scratch = _MeshRendererComponent.se(renderPass);
    const isGpuCullingActive = _MeshRendererComponent._isGpuCullingActive(engine, renderPass);
    if (TransformComponent.getUpdateCount(engine) === renderPass._lastTransformComponentsUpdateCount && _getCameraControllerUpdateCount(engine) === renderPass._lastCameraControllerComponentsUpdateCount && SceneGraphComponent.getUpdateCount(engine) === renderPass._lastSceneGraphComponentsUpdateCount && multiDrawGroupVersion === renderPass._lastMultiDrawGroupVersion && isGpuCullingActive === scratch.isGpuCullingActive && engine.config.isComputeSkinningEnabled === scratch.isComputeSkinningEnabled) {
      return renderPass._lastPrimitiveUids;
    }
    scratch.isGpuCullingActive = isGpuCullingActive;
    scratch.isComputeSkinningEnabled = engine.config.isComputeSkinningEnabled;
    let cameraComponent = renderPass.cameraComponent;
    if (cameraComponent == null) {
      cameraComponent = engine.componentRepository.getComponent(
        CameraComponent,
        CameraComponent.getCurrent(engine)
      );
    }
    if (cameraComponent == null) {
      const cameraComponents = engine.componentRepository.getComponentsWithType(CameraComponent);
      cameraComponent = cameraComponents.find((c) => c == null ? void 0 : c._isAlive);
      CameraComponent.setCurrent(engine, cameraComponent.componentSID);
    }
    if (renderPass.isVrRendering) {
      const webxrSystem = engine._webXRSystemIfEnabled;
      if (webxrSystem == null ? void 0 : webxrSystem.isWebXRMode) {
        cameraComponent = webxrSystem._getCameraComponentAt(0);
      }
    }
    const primitives = _MeshRendererComponent.te(
      cameraComponent,
      renderPass._optimizedMeshComponents,
      scratch.primitives,
      scratch,
      isGpuCullingActive
    );
    _MeshRendererComponent.ue(primitives, scratch);
    if (primitives.length > 1) {
      primitives.sort(_MeshRendererComponent.ve);
    }
    let _lastOpaqueIndex = primitives.length - 1;
    let _lastTranslucentIndex = primitives.length - 1;
    let _lastBlendWithZWriteIndex = primitives.length - 1;
    let _lastBlendWithoutZWriteIndex = primitives.length - 1;
    for (let i = 0; i < primitives.length; i++) {
      const primitive = primitives[i];
      const translucency = isTranslucent(primitive);
      if (translucency) {
        _lastOpaqueIndex = i - 1;
        break;
      }
      const blendWithZWrite = isBlendWithZWrite(primitive);
      if (blendWithZWrite) {
        _lastOpaqueIndex = i - 1;
        break;
      }
      const blendWithoutZWrite = isBlendWithoutZWrite(primitive);
      if (blendWithoutZWrite) {
        _lastOpaqueIndex = i - 1;
        break;
      }
    }
    for (let i = _lastOpaqueIndex + 1; i < primitives.length; i++) {
      const primitive = primitives[i];
      const blendWithZWrite = isBlendWithZWrite(primitive);
      if (blendWithZWrite) {
        _lastTranslucentIndex = i - 1;
        break;
      }
      const blendWithoutZWrite = isBlendWithoutZWrite(primitive);
      if (blendWithoutZWrite) {
        _lastTranslucentIndex = i - 1;
        break;
      }
    }
    for (let i = _lastTranslucentIndex + 1; i < primitives.length; i++) {
      const primitive = primitives[i];
      const blendWithoutZWrite = isBlendWithoutZWrite(primitive);
      if (blendWithoutZWrite) {
        _lastBlendWithZWriteIndex = i - 1;
        break;
      }
    }
    if (_lastOpaqueIndex > 0 && engine.config.isMultiDrawEnabled && RenderBackend.isWebGL2Backend(engine.engineState.currentRenderBackend)) {
      const opaqueCount = _lastOpaqueIndex + 1;
      const keyed = scratch.keyedPrimitives;
      if (keyed.length < opaqueCount) {
        for (let i = keyed.length; i < opaqueCount; i++) {
          keyed.push({ primitive: null, keyId: 0, index: 0 });
        }
      } else {
        keyed.length = opaqueCount;
      }
      for (let i = 0; i < opaqueCount; i++) {
        const primitive = primitives[i];
        const material = renderPass.getAppropriateMaterial(primitive);
        const entry = keyed[i];
        entry.primitive = primitive;
        entry.index = i;
        entry.keyId = (_a = getMultiDrawStateKeyId(primitive, material, getPrimitiveMeshRendererFingerPrintId(primitive))) != null ? _a : -(material.materialUID + 1);
      }
      keyed.sort((a, b) => a.keyId - b.keyId || a.index - b.index);
      for (let i = 0; i < opaqueCount; i++) {
        primitives[i] = keyed[i].primitive;
      }
    }
    const primitiveUids = _MeshRendererComponent.we(primitives);
    let resultChanged = false;
    if (_lastOpaqueIndex !== renderPass._lastOpaqueIndex) {
      renderPass._lastOpaqueIndex = _lastOpaqueIndex;
      resultChanged || (resultChanged = true);
    }
    if (_lastTranslucentIndex !== renderPass._lastTranslucentIndex) {
      renderPass._lastTranslucentIndex = _lastTranslucentIndex;
      resultChanged || (resultChanged = true);
    }
    if (_lastBlendWithZWriteIndex !== renderPass._lastBlendWithZWriteIndex) {
      renderPass._lastBlendWithZWriteIndex = _lastBlendWithZWriteIndex;
      resultChanged || (resultChanged = true);
    }
    if (_lastBlendWithoutZWriteIndex !== renderPass._lastBlendWithoutZWriteIndex) {
      renderPass._lastBlendWithoutZWriteIndex = _lastBlendWithoutZWriteIndex;
      resultChanged || (resultChanged = true);
    }
    if (primitiveUids.length !== renderPass._lastPrimitiveUids.length) {
      resultChanged || (resultChanged = true);
    } else {
      const lastPrimitiveUids = renderPass._lastPrimitiveUids;
      for (let i = 0; i < primitiveUids.length; i++) {
        if (primitiveUids[i] !== lastPrimitiveUids[i]) {
          resultChanged || (resultChanged = true);
          break;
        }
      }
    }
    renderPass._isChangedSortRenderResult = resultChanged;
    renderPass._lastPrimitiveUids = primitiveUids;
    renderPass._lastPrimitives = primitives;
    renderPass._lastTransformComponentsUpdateCount = TransformComponent.getUpdateCount(engine);
    renderPass._lastCameraControllerComponentsUpdateCount = _getCameraControllerUpdateCount(engine);
    renderPass._lastSceneGraphComponentsUpdateCount = SceneGraphComponent.getUpdateCount(engine);
    renderPass._lastMultiDrawGroupVersion = multiDrawGroupVersion;
    if (resultChanged) {
      renderPass._renderedSomethingBefore = true;
    }
    return primitiveUids;
  }
  /**
   * Performs frustum culling on mesh components using the camera's view frustum.
   * Filters out mesh components that are not visible from the camera's perspective.
   * @param cameraComponent - The camera component used for frustum culling
   * @param meshComponents - Array of mesh components to be culled
   * @param outPrimitives - Reusable output array. It is cleared and filled with the primitives that passed culling
   * @param scratch - The scratch of the render pass. The entities culled in this pass are stamped into it
   *                  so that instanced draw calls can skip their instances
   * @param isGpuCullingActive - Whether the render pass culls on the GPU (see `_isGpuCullingActive`). The primitives
   *                  of the meshes culled on the GPU are kept regardless of their visibility, so that the render
   *                  list (and the WebGPU render bundles) does not change when the camera moves
   * @returns The `outPrimitives` array (same reference) for convenience
   */
  static te(cameraComponent, meshComponents, outPrimitives, scratch, isGpuCullingActive) {
    var _a;
    outPrimitives.length = 0;
    let cullTick = scratch.cullTick + 1;
    if (cullTick === 4294967295) {
      scratch.culledEntityStamp.fill(0);
      scratch.handledEntityStamp.fill(0);
      scratch.meshCullTick = /* @__PURE__ */ new WeakMap();
      scratch.meshAppendTick = /* @__PURE__ */ new WeakMap();
      cullTick = 1;
    }
    scratch.cullTick = cullTick;
    scratch.culledEntityCount = 0;
    const culledInstancedMeshComponents = scratch.culledInstancedMeshComponents;
    culledInstancedMeshComponents.length = 0;
    scratch.cullingId = ++_MeshRendererComponent.pe;
    const isFrustumCullingEnabled = cameraComponent != null && _MeshRendererComponent._isFrustumCullingEnabled;
    let frustum;
    if (isFrustumCullingEnabled) {
      cameraComponent.updateFrustum();
      frustum = cameraComponent.frustum;
    }
    for (let i = 0; i < meshComponents.length; i++) {
      const meshComponent = meshComponents[i];
      if (!meshComponent._isAlive) {
        continue;
      }
      const entity = meshComponent.entity;
      if (entity == null) {
        continue;
      }
      const sceneGraph = entity.getSceneGraph();
      scratch.handledEntityStamp = _MeshRendererComponent.me(
        scratch.handledEntityStamp,
        meshComponent.entityUID,
        cullTick
      );
      if (isGpuCullingActive && ((_a = meshComponent.mesh) == null ? void 0 : _a._isGpuCullable) === true) {
        sceneGraph._isCulled = false;
        const skeletal = meshComponent.entity.tryToGetSkeletal();
        if (skeletal !== void 0) {
          let visible = sceneGraph.isVisible;
          if (visible && frustum != null && meshComponent.entity.getTagValue("type") !== "background-assets") {
            visible = frustum.culling(meshComponent);
          }
          skeletal._isCulled = !visible;
        }
        _MeshRendererComponent.fe(meshComponent, cameraComponent, outPrimitives);
        _MeshRendererComponent.ne(meshComponent, scratch, cullTick);
        continue;
      }
      if (!sceneGraph.isVisible) {
        _MeshRendererComponent.ge(scratch, meshComponent.entityUID, cullTick);
        _MeshRendererComponent.oe(meshComponent, scratch);
        continue;
      }
      if (frustum != null) {
        const isBackgroundAsset = meshComponent.entity.getTagValue("type") === "background-assets";
        const visible = isBackgroundAsset ? true : frustum.culling(meshComponent);
        sceneGraph._isCulled = !visible;
        const skeletal = meshComponent.entity.tryToGetSkeletal();
        if (skeletal !== void 0) {
          skeletal._isCulled = !visible;
        }
        if (!visible) {
          _MeshRendererComponent.ge(scratch, meshComponent.entityUID, cullTick);
          _MeshRendererComponent.oe(meshComponent, scratch);
          continue;
        }
      }
      _MeshRendererComponent.fe(meshComponent, cameraComponent, outPrimitives);
      _MeshRendererComponent.ne(meshComponent, scratch, cullTick);
    }
    _MeshRendererComponent.xe(meshComponents, frustum, scratch, cullTick, isGpuCullingActive);
    _MeshRendererComponent.ye(cameraComponent, outPrimitives, scratch, cullTick);
    return outPrimitives;
  }
  /**
   * Culls the instances that share a mesh with the mesh components of the render pass but are not
   * registered in the render pass themselves.
   *
   * Instanced draw calls render every entity sharing a mesh. For example, the VRM outline pass only holds
   * the original model, while its shallow copies are drawn through instancing. Such sibling instances are
   * culled with the camera of this render pass as well, once per mesh. Their visibility flags are left
   * untouched because they belong to the render passes the entities are registered in.
   *
   * The meshes culled on the GPU (`isGpuCullingActive` and `Mesh._isGpuCullable`) are skipped: their instances,
   * siblings included, are culled per instance by the culling compute pass, so testing them here would only cost
   * CPU time.
   */
  static xe(meshComponents, frustum, scratch, cullTick, isGpuCullingActive) {
    for (let i = 0; i < meshComponents.length; i++) {
      const meshComponent = meshComponents[i];
      if (!meshComponent._isAlive) {
        continue;
      }
      const mesh = meshComponent.mesh;
      if (mesh === void 0) {
        continue;
      }
      if (isGpuCullingActive && mesh._isGpuCullable) {
        continue;
      }
      const siblings = mesh.meshEntitiesInner;
      if (siblings.length <= 1 || scratch.meshCullTick.get(mesh) === cullTick) {
        continue;
      }
      scratch.meshCullTick.set(mesh, cullTick);
      for (let j = 0; j < siblings.length; j++) {
        const sibling = siblings[j];
        const entityUID = sibling.entityUID;
        if (entityUID < scratch.handledEntityStamp.length && scratch.handledEntityStamp[entityUID] === cullTick) {
          continue;
        }
        let visible = sibling.getSceneGraph().isVisible;
        if (visible && frustum != null && sibling.getTagValue("type") !== "background-assets") {
          visible = frustum.culling(sibling.getMesh());
        }
        if (!visible) {
          _MeshRendererComponent.ge(scratch, entityUID, cullTick);
        }
      }
    }
  }
  /**
   * Remembers a culled mesh component whose mesh is shared by other instances: an instanced draw call renders
   * every instance of the mesh, so the mesh must still be drawn when another instance is visible.
   */
  static oe(meshComponent, scratch) {
    const mesh = meshComponent.mesh;
    if (mesh !== void 0 && mesh.meshEntitiesInner.length > 1) {
      scratch.culledInstancedMeshComponents.push(meshComponent);
    }
  }
  static ne(meshComponent, scratch, cullTick) {
    const mesh = meshComponent.mesh;
    if (mesh !== void 0) {
      scratch.meshAppendTick.set(mesh, cullTick);
    }
  }
  /**
   * Appends the primitives of the instanced meshes whose registered instances were all culled but which have
   * another instance that was not culled.
   *
   * The culling is decided per entity registered in the render pass, while an instanced draw call renders every
   * entity sharing the mesh (e.g. a template entity registered in the render pass and its shallow copies). Dropping
   * the mesh because its registered entity is outside of the view would also drop its visible copies. The culled
   * entities stay stamped in `culledEntityStamp`, so the per-instance culling of the WebGL strategy does not draw
   * them; the WebGPU strategy without GPU culling draws every instance (the hidden ones are collapsed by the vertex
   * shader and the culled ones are outside of the view).
   *
   * Must run after `__cullSiblingInstances`, which stamps the culled instances that are not registered in the pass.
   */
  static ye(cameraComponent, outPrimitives, scratch, cullTick) {
    const meshComponents = scratch.culledInstancedMeshComponents;
    const culledEntityStamp = scratch.culledEntityStamp;
    for (let i = 0; i < meshComponents.length; i++) {
      const meshComponent = meshComponents[i];
      const mesh = meshComponent.mesh;
      if (mesh === void 0 || scratch.meshAppendTick.get(mesh) === cullTick) {
        continue;
      }
      scratch.meshAppendTick.set(mesh, cullTick);
      const instances = mesh.meshEntitiesInner;
      let hasVisibleInstance = false;
      for (let j = 0; j < instances.length; j++) {
        const entityUID = instances[j].entityUID;
        if (entityUID >= culledEntityStamp.length || culledEntityStamp[entityUID] !== cullTick) {
          hasVisibleInstance = true;
          break;
        }
      }
      if (hasVisibleInstance) {
        _MeshRendererComponent.fe(meshComponent, cameraComponent, outPrimitives);
      }
    }
    meshComponents.length = 0;
  }
  static ge(scratch, entityUID, cullTick) {
    scratch.culledEntityStamp = _MeshRendererComponent.me(scratch.culledEntityStamp, entityUID, cullTick);
    scratch.culledEntityCount++;
  }
  /**
   * Writes `cullTick` into `stamp[entityUID]`, growing the array up to the largest EntityUID seen so far.
   * @returns The stamp array, which is a new array when it has grown
   */
  static me(stamp, entityUID, cullTick) {
    let result = stamp;
    if (entityUID >= stamp.length) {
      result = new Uint32Array(Math.max(entityUID + 1, stamp.length * 2, 64));
      result.set(stamp);
    }
    result[entityUID] = cullTick;
    return result;
  }
  /**
   * Whether the meshes of a render pass are frustum culled on the GPU (WebGPU, `Config.isGpuCullingEnabled`).
   * The CPU culling and the WebGPU draw recording both use this, so that a mesh the CPU keeps for the GPU is
   * recorded as a culled indirect draw. Meshes whose `Mesh._isGpuCullable` is false keep the CPU culling.
   * @internal
   */
  static _isGpuCullingActive(engine, renderPass) {
    if (!engine.config.isGpuCullingEnabled || !_MeshRendererComponent._isFrustumCullingEnabled || !RenderBackend.isWebGpuBackend(engine.engineState.currentRenderBackend) || renderPass.isBufferLessRenderingMode()) {
      return false;
    }
    const webxrSystem = engine._webXRSystemIfEnabled;
    if (renderPass.isVrRendering && (webxrSystem == null ? void 0 : webxrSystem.isWebXRMode) && webxrSystem.isMultiView()) {
      return false;
    }
    return true;
  }
  /**
   * Gets the latest culling result of a render pass for per-instance culling of instanced draw calls.
   * The result stays valid while `sort_$render` reuses its cached primitive list for the render pass.
   * @param renderPass - The render pass
   * @returns The culling state, or undefined if no culling has run for the render pass
   * @internal
   */
  static _getInstanceCullingState(renderPass) {
    const scratch = _MeshRendererComponent.ce.get(renderPass);
    if (scratch === void 0 || scratch.cullTick === 0) {
      return void 0;
    }
    return scratch;
  }
  /**
   * Appends the primitives of a mesh component to `outPrimitives` and computes the
   * view depth for blended primitives.
   */
  static fe(meshComponent, cameraComponent, outPrimitives) {
    const mesh = meshComponent.mesh;
    if (mesh === void 0) {
      return;
    }
    const meshPrimitives = mesh.primitives;
    const primitiveCount = meshPrimitives.length;
    let isBlendExist = false;
    for (let i = 0; i < primitiveCount; i++) {
      const primitive = meshPrimitives[i];
      outPrimitives.push(primitive);
      if (!isBlendExist && isBlend(primitive)) {
        isBlendExist = true;
      }
    }
    if (isBlendExist) {
      const viewDepth = meshComponent.calcViewDepth(cameraComponent);
      for (let i = 0; i < primitiveCount; i++) {
        meshPrimitives[i]._viewDepth = viewDepth;
      }
    }
  }
  /**
   * Removes duplicated primitives in place without allocating a `Set` or a new array.
   * A primitive UID is unique, so a stamp array indexed by the UID is enough to detect
   * duplicates. `primitives.length` is updated to the deduplicated length.
   */
  static ue(primitives, scratch) {
    const length = primitives.length;
    if (length <= 1) {
      return;
    }
    let stamp = scratch.stamp;
    let stampTick = scratch.stampTick + 1;
    if (stampTick === 4294967295) {
      stamp.fill(0);
      stampTick = 1;
    }
    scratch.stampTick = stampTick;
    let uniqueLength = 0;
    for (let i = 0; i < length; i++) {
      const primitive = primitives[i];
      const primitiveUid = primitive.primitiveUid;
      if (primitiveUid < 0) {
        primitives[uniqueLength++] = primitive;
        continue;
      }
      if (primitiveUid >= stamp.length) {
        const newStamp = new Uint32Array(Math.max(primitiveUid + 1, stamp.length * 2, 64));
        newStamp.set(stamp);
        scratch.stamp = newStamp;
        stamp = newStamp;
      }
      if (stamp[primitiveUid] === stampTick) {
        continue;
      }
      stamp[primitiveUid] = stampTick;
      primitives[uniqueLength++] = primitive;
    }
    primitives.length = uniqueLength;
  }
  /** Sort comparator shared by every render pass (avoids allocating a closure per frame). */
  static ve(a, b) {
    const delta = a._sortkey - b._sortkey;
    if (delta !== 0) {
      return delta;
    }
    return a._viewDepth - b._viewDepth;
  }
  /**
   * Builds the primitive UID list used for drawing. The trailing `-1` is the sentinel
   * that terminates the list.
   */
  static we(primitives) {
    const primitiveCount = primitives.length;
    const primitiveUids = new Array(primitiveCount + 1);
    for (let i = 0; i < primitiveCount; i++) {
      primitiveUids[i] = primitives[i].primitiveUid;
    }
    primitiveUids[primitiveCount] = -1;
    return primitiveUids;
  }
  /** Returns (and lazily creates) the reusable scratch buffers of a render pass. */
  static se(renderPass) {
    let scratch = _MeshRendererComponent.ce.get(renderPass);
    if (scratch === void 0) {
      scratch = {
        primitives: [],
        stamp: new Uint32Array(64),
        stampTick: 0,
        culledEntityStamp: new Uint32Array(64),
        handledEntityStamp: new Uint32Array(64),
        meshCullTick: /* @__PURE__ */ new WeakMap(),
        cullTick: 0,
        culledEntityCount: 0,
        cullingId: 0,
        keyedPrimitives: [],
        isGpuCullingActive: void 0,
        isComputeSkinningEnabled: void 0,
        culledInstancedMeshComponents: [],
        meshAppendTick: /* @__PURE__ */ new WeakMap()
      };
      _MeshRendererComponent.ce.set(renderPass, scratch);
    }
    return scratch;
  }
  /**
   * Common pre-rendering setup method that prepares the rendering strategy.
   * Initializes the rendering strategy if not already set and calls its prerender method.
   */
  static common_$prerender(engine) {
    const engineUid = engine.objectUID;
    let strategy = _MeshRendererComponent.de;
    if (strategy === void 0 || _MeshRendererComponent.$d !== engineUid) {
      strategy = _MeshRendererComponent.Xd.get(engineUid);
      if (strategy === void 0) {
        const renderBackend = engine.engineState.currentRenderBackend;
        this.common_$load({ renderBackend, engine });
        strategy = _MeshRendererComponent.Xd.get(engineUid);
        if (strategy === void 0) {
          return;
        }
      }
      _MeshRendererComponent.$d = engineUid;
      _MeshRendererComponent.de = strategy;
    }
    strategy.prerender();
  }
  /**
   * Common rendering method that executes the actual rendering of primitives.
   * Delegates to the appropriate rendering strategy (WebGL or WebGPU).
   * @param renderPass - The render pass context
   * @param renderPassTickCount - The tick count for this render pass
   * @param primitiveUids - Array of primitive UIDs to render
   * @param displayIdx - The index of the display to render to
   * @param engine - The engine instance
   * @returns True if rendering was successful, false otherwise
   */
  static common_$render({
    renderPass,
    renderPassTickCount,
    primitiveUids,
    displayIdx,
    engine
  }) {
    return _MeshRendererComponent.Xd.get(engine.objectUID).common_$render(primitiveUids, renderPass, renderPassTickCount, displayIdx);
  }
  /**
   * Instance-specific render method for this mesh renderer component.
   * Currently empty as rendering is handled by the static common_$render method.
   * @param i - The index of this component in the render queue
   * @param renderPass - The render pass context
   * @param renderPassTickCount - The tick count for this render pass
   */
  $render() {
  }
  /**
   * Performs a shallow copy of properties from another MeshRendererComponent.
   * Copies cube map settings and contributions without deep cloning the textures.
   * @param component_ - The source component to copy from
   */
  _shallowCopyFrom(component_) {
    const component = component_;
    this.Yd = component.Yd;
    this.Zd = component.Zd;
    this.diffuseCubeMapContribution = component.diffuseCubeMapContribution;
    this.specularCubeMapContribution = component.specularCubeMapContribution;
    this.rotationOfCubeMap = component.rotationOfCubeMap;
  }
  /**
   * Destroys this component and cleans up its resources.
   * Clears cube map references and calls the parent destroy method.
   */
  _destroy() {
    super._destroy();
    this.ee();
    this.Yd = void 0;
    this.Zd = void 0;
  }
  /**
   * Adds the MeshRenderer component functionality to an entity class.
   * This method extends the entity base class with mesh renderer specific methods.
   * @param base - The target entity base class
   * @param _componentClass - The component class to add (unused parameter for type safety)
   * @returns The enhanced entity class with mesh renderer methods
   */
  addThisComponentToEntity(base, _componentClass) {
    class MeshRendererEntity extends base.constructor {
      getMeshRenderer() {
        return this.getComponentByComponentTID(
          WellKnownComponentTIDs.MeshRendererComponentTID
        );
      }
    }
    applyMixins(base, MeshRendererEntity);
    return base;
  }
  /**
   * Cleans up static resources associated with the specified engine.
   * @param engine - The engine instance to clean up resources for
   * @internal
   */
  static _cleanupForEngine(engine) {
    const strategy = _MeshRendererComponent.Xd.get(engine.objectUID);
    if (strategy != null) {
      strategy.destroy();
    }
    _MeshRendererComponent.Xd.delete(engine.objectUID);
    if (_MeshRendererComponent.$d === engine.objectUID) {
      _MeshRendererComponent.$d = -1;
      _MeshRendererComponent.de = void 0;
    }
  }
};
_MeshRendererComponent.Xd = /* @__PURE__ */ new Map();
_MeshRendererComponent.ze = /* @__PURE__ */ new Map();
_MeshRendererComponent.ia = 0;
_MeshRendererComponent._isFrustumCullingEnabled = true;
/** Monotonic id of the latest culling pass, used as a per-mesh visit stamp. */
_MeshRendererComponent.pe = 0;
/**
 * Interned ids of mesh renderer fingerprints. The fingerprint changes only when the IBL cube
 * maps change, and two mesh renderers with the same cube maps must share a multi-draw batch,
 * so the id is interned by value instead of being unique per component.
 */
_MeshRendererComponent.le = /* @__PURE__ */ new Map();
_MeshRendererComponent.qe = 0;
/**
 * Renderers whose mesh was assigned, replaced or whose vertex data changed and that still
 * have to visit the Load stage. Reported to the Engine so that the Load stage runs even while
 * the scene is otherwise static (see `hasPendingLoad`).
 */
_MeshRendererComponent.be = /* @__PURE__ */ new Set();
/** Per-render-pass scratch buffers reused by sort_$render to avoid per-frame allocations. */
_MeshRendererComponent.ce = /* @__PURE__ */ new WeakMap();
/** Memoized rendering strategy for common_$prerender (the hot path runs once per frame). */
_MeshRendererComponent.$d = -1;
var MeshRendererComponent = _MeshRendererComponent;
export {
  MeshRendererComponent
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vY29tcG9uZW50cy9NZXNoUmVuZGVyZXIvTWVzaFJlbmRlcmVyQ29tcG9uZW50LnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgdHlwZSB7XG4gIENHQVBJUmVzb3VyY2VIYW5kbGUsXG4gIENvbXBvbmVudFNJRCxcbiAgQ29tcG9uZW50VElELFxuICBDb3VudCxcbiAgRW50aXR5VUlELFxuICBJbmRleCxcbiAgT2JqZWN0VUlELFxuICBQcmltaXRpdmVVSUQsXG59IGZyb20gJy4uLy4uLy4uL3R5cGVzL0NvbW1vblR5cGVzJztcbmltcG9ydCB7IGdldE11bHRpRHJhd1N0YXRlS2V5SWQsIGdldFByaW1pdGl2ZU1lc2hSZW5kZXJlckZpbmdlclByaW50SWQgfSBmcm9tICcuLi8uLi8uLi93ZWJnbC9NdWx0aURyYXcnO1xuaW1wb3J0IHR5cGUgeyBSbldlYkdMLCBXZWJHTFN0cmF0ZWd5IH0gZnJvbSAnLi4vLi4vLi4vd2ViZ2wvbWFpbic7XG5pbXBvcnQgdHlwZSB7IFJuV2ViR3B1IH0gZnJvbSAnLi4vLi4vLi4vd2ViZ3B1L21haW4nO1xuaW1wb3J0IHR5cGUgeyBXZWJHcHVTdHJhdGVneUJhc2ljIH0gZnJvbSAnLi4vLi4vLi4vd2ViZ3B1L1dlYkdwdVN0cmF0ZWd5QmFzaWMnO1xuaW1wb3J0IHsgQ29tcG9uZW50IH0gZnJvbSAnLi4vLi4vY29yZS9Db21wb25lbnQnO1xuaW1wb3J0IHR5cGUgeyBJRW50aXR5IH0gZnJvbSAnLi4vLi4vY29yZS9FbnRpdHknO1xuaW1wb3J0IHsgYXBwbHlNaXhpbnMsIHR5cGUgRW50aXR5UmVwb3NpdG9yeSB9IGZyb20gJy4uLy4uL2NvcmUvRW50aXR5UmVwb3NpdG9yeSc7XG5pbXBvcnQgeyBQcm9jZXNzU3RhZ2UgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9Qcm9jZXNzU3RhZ2UnO1xuaW1wb3J0IHsgUmVuZGVyQmFja2VuZCwgdHlwZSBSZW5kZXJCYWNrZW5kRW51bSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1JlbmRlckJhY2tlbmQnO1xuaW1wb3J0IHR5cGUgeyBQcmltaXRpdmUgfSBmcm9tICcuLi8uLi9nZW9tZXRyeS9QcmltaXRpdmUnO1xuaW1wb3J0IHsgaXNCbGVuZCwgaXNCbGVuZFdpdGhvdXRaV3JpdGUsIGlzQmxlbmRXaXRoWldyaXRlLCBpc1RyYW5zbHVjZW50IH0gZnJvbSAnLi4vLi4vZ2VvbWV0cnkvdHlwZXMvR2VvbWV0cnlUeXBlcyc7XG5pbXBvcnQgdHlwZSB7IENHQVBJU3RyYXRlZ3kgfSBmcm9tICcuLi8uLi9yZW5kZXJlci9DR0FQSVN0cmF0ZWd5JztcbmltcG9ydCB0eXBlIHsgUmVuZGVyUGFzcyB9IGZyb20gJy4uLy4uL3JlbmRlcmVyL1JlbmRlclBhc3MnO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB7IE1vZHVsZU1hbmFnZXIgfSBmcm9tICcuLi8uLi9zeXN0ZW0vTW9kdWxlTWFuYWdlcic7XG5pbXBvcnQgdHlwZSB7IEN1YmVUZXh0dXJlIH0gZnJvbSAnLi4vLi4vdGV4dHVyZXMvQ3ViZVRleHR1cmUnO1xuaW1wb3J0IHR5cGUgeyBSZW5kZXJUYXJnZXRUZXh0dXJlQ3ViZSB9IGZyb20gJy4uLy4uL3RleHR1cmVzL1JlbmRlclRhcmdldFRleHR1cmVDdWJlJztcbmltcG9ydCB7IENhbWVyYUNvbXBvbmVudCB9IGZyb20gJy4uL0NhbWVyYS9DYW1lcmFDb21wb25lbnQnO1xuaW1wb3J0IHsgX2dldENhbWVyYUNvbnRyb2xsZXJVcGRhdGVDb3VudCB9IGZyb20gJy4uL0NhbWVyYUNvbnRyb2xsZXIvQ2FtZXJhQ29udHJvbGxlclVwZGF0ZUNvdW50JztcbmltcG9ydCB0eXBlIHsgQ29tcG9uZW50VG9Db21wb25lbnRNZXRob2RzIH0gZnJvbSAnLi4vQ29tcG9uZW50VHlwZXMnO1xuaW1wb3J0IHR5cGUgeyBNZXNoQ29tcG9uZW50IH0gZnJvbSAnLi4vTWVzaC9NZXNoQ29tcG9uZW50JztcbmltcG9ydCB7IFNjZW5lR3JhcGhDb21wb25lbnQgfSBmcm9tICcuLi9TY2VuZUdyYXBoL1NjZW5lR3JhcGhDb21wb25lbnQnO1xuaW1wb3J0IHsgVHJhbnNmb3JtQ29tcG9uZW50IH0gZnJvbSAnLi4vVHJhbnNmb3JtL1RyYW5zZm9ybUNvbXBvbmVudCc7XG5pbXBvcnQgeyBXZWxsS25vd25Db21wb25lbnRUSURzIH0gZnJvbSAnLi4vV2VsbEtub3duQ29tcG9uZW50VElEcyc7XG5cbi8qKlxuICogUmV1c2FibGUgd29ya2luZyBidWZmZXJzIGZvciBvbmUgcmVuZGVyIHBhc3MuXG4gKlxuICogYHNvcnRfJHJlbmRlcmAgcnVucyBldmVyeSBmcmFtZSBhbmQgdXNlZCB0byBhbGxvY2F0ZSBhIGZpbHRlcmVkIG1lc2ggY29tcG9uZW50XG4gKiBhcnJheSwgYSBgU2V0YCwgYSBtYXBwZWQgYXJyYXkgYW5kIHNldmVyYWwgY2xvc3VyZXMgcGVyIGNhbGwuIEFsbCBvZiB0aGVtIGFyZVxuICogcmVwbGFjZWQgYnkgdGhlc2UgcGVyLXJlbmRlci1wYXNzIHNjcmF0Y2ggYnVmZmVycy5cbiAqL1xudHlwZSBNZXNoUmVuZGVyZXJTb3J0U2NyYXRjaCA9IHtcbiAgLyoqIFByaW1pdGl2ZXMgY29sbGVjdGVkIGJ5IHRoZSBjdWxsaW5nIHBhc3MuICovXG4gIHByaW1pdGl2ZXM6IFByaW1pdGl2ZVtdO1xuICAvKiogUGVyLXByaW1pdGl2ZSBzdGFtcCB1c2VkIHRvIHJlbW92ZSBkdXBsaWNhdGVzIHdpdGhvdXQgYSBgU2V0YC4gKi9cbiAgc3RhbXA6IFVpbnQzMkFycmF5O1xuICAvKiogQ3VycmVudCBzdGFtcCB2YWx1ZTsgYSBwcmltaXRpdmUgaXMgYSBkdXBsaWNhdGUgd2hpbGUgYHN0YW1wW3VpZF0gPT09IHN0YW1wVGlja2AuICovXG4gIHN0YW1wVGljazogbnVtYmVyO1xuICAvKiogUGVyLUVudGl0eVVJRCBzdGFtcDsgYW4gZW50aXR5IHdhcyBjdWxsZWQgYnkgdGhlIGxhdGVzdCBjdWxsaW5nIHdoaWxlIGBjdWxsZWRFbnRpdHlTdGFtcFt1aWRdID09PSBjdWxsVGlja2AuICovXG4gIGN1bGxlZEVudGl0eVN0YW1wOiBVaW50MzJBcnJheTtcbiAgLyoqIFBlci1FbnRpdHlVSUQgc3RhbXA7IGFuIGVudGl0eSB3YXMgaGFuZGxlZCBieSB0aGUgbGF0ZXN0IGN1bGxpbmcgd2hpbGUgYGhhbmRsZWRFbnRpdHlTdGFtcFt1aWRdID09PSBjdWxsVGlja2AuICovXG4gIGhhbmRsZWRFbnRpdHlTdGFtcDogVWludDMyQXJyYXk7XG4gIC8qKiBQZXItbWVzaCBzdGFtcDsgdGhlIGluc3RhbmNlcyBzaGFyaW5nIGEgbWVzaCB3ZXJlIGN1bGxlZCBieSB0aGUgbGF0ZXN0IGN1bGxpbmcgd2hpbGUgaXQgZXF1YWxzIGBjdWxsVGlja2AuICovXG4gIG1lc2hDdWxsVGljazogV2Vha01hcDxvYmplY3QsIG51bWJlcj47XG4gIC8qKiBTdGFtcCB2YWx1ZSBvZiB0aGUgbGF0ZXN0IGN1bGxpbmcgb2YgdGhpcyByZW5kZXIgcGFzcyAoMCBtZWFucyBubyBjdWxsaW5nIGhhcyBydW4geWV0KS4gKi9cbiAgY3VsbFRpY2s6IG51bWJlcjtcbiAgLyoqIE51bWJlciBvZiBlbnRpdGllcyBjdWxsZWQgYnkgdGhlIGxhdGVzdCBjdWxsaW5nLiAwIG1lYW5zIGV2ZXJ5IGluc3RhbmNlIHN0YXlzIHZpc2libGUuICovXG4gIGN1bGxlZEVudGl0eUNvdW50OiBudW1iZXI7XG4gIC8qKiBHbG9iYWxseSB1bmlxdWUgaWQgb2YgdGhlIGxhdGVzdCBjdWxsaW5nLCB1c2VkIHRvIHZpc2l0IGVhY2ggbWVzaCBvbmNlIGluIHRoZSBpbnN0YW5jZSBwcmVwYXNzLiAqL1xuICBjdWxsaW5nSWQ6IG51bWJlcjtcbiAgLyoqIFJldXNlZCBvYmplY3RzIG9mIHRoZSBvcGFxdWUgbXVsdGktZHJhdyByZW9yZGVyLCBzbyBhIHNvcnQgZG9lcyBub3QgYWxsb2NhdGUgcGVyIHByaW1pdGl2ZS4gKi9cbiAga2V5ZWRQcmltaXRpdmVzOiB7IHByaW1pdGl2ZTogUHJpbWl0aXZlIHwgbnVsbDsga2V5SWQ6IG51bWJlcjsgaW5kZXg6IG51bWJlciB9W107XG4gIC8qKiBXaGV0aGVyIHRoZSBsYXRlc3Qgc29ydCByYW4gd2l0aCBHUFUgY3VsbGluZyBhY3RpdmUgKHNlZSBgX2lzR3B1Q3VsbGluZ0FjdGl2ZWApOyB1bmRlZmluZWQgYmVmb3JlIHRoZSBmaXJzdC4gKi9cbiAgaXNHcHVDdWxsaW5nQWN0aXZlOiBib29sZWFuIHwgdW5kZWZpbmVkO1xuICAvKiogYENvbmZpZy5pc0NvbXB1dGVTa2lubmluZ0VuYWJsZWRgIG9mIHRoZSBsYXRlc3Qgc29ydDsgdW5kZWZpbmVkIGJlZm9yZSB0aGUgZmlyc3QuICovXG4gIGlzQ29tcHV0ZVNraW5uaW5nRW5hYmxlZDogYm9vbGVhbiB8IHVuZGVmaW5lZDtcbiAgLyoqXG4gICAqIFRoZSBjdWxsZWQgbWVzaCBjb21wb25lbnRzIG9mIHRoZSBsYXRlc3QgY3VsbGluZyB3aG9zZSBtZXNoIGlzIHNoYXJlZCBieSBvdGhlciBpbnN0YW5jZXMuIFRoZWlyIHByaW1pdGl2ZXMgYXJlXG4gICAqIHN0aWxsIGRyYXduIHdoZW4gYW5vdGhlciBpbnN0YW5jZSBvZiB0aGUgbWVzaCBpcyB2aXNpYmxlIChzZWUgYF9fYXBwZW5kUHJpbWl0aXZlc09mQ3VsbGVkSW5zdGFuY2VkTWVzaGVzYCkuXG4gICAqL1xuICBjdWxsZWRJbnN0YW5jZWRNZXNoQ29tcG9uZW50czogTWVzaENvbXBvbmVudFtdO1xuICAvKiogUGVyLW1lc2ggc3RhbXA7IHRoZSBwcmltaXRpdmVzIG9mIHRoZSBtZXNoIHdlcmUgYXBwZW5kZWQgYnkgdGhlIGxhdGVzdCBjdWxsaW5nIHdoaWxlIGl0IGVxdWFscyBgY3VsbFRpY2tgLiAqL1xuICBtZXNoQXBwZW5kVGljazogV2Vha01hcDxvYmplY3QsIG51bWJlcj47XG59O1xuXG4vKipcbiAqIEN1bGxpbmcgcmVzdWx0IG9mIGEgcmVuZGVyIHBhc3MgZm9yIHBlci1pbnN0YW5jZSBjdWxsaW5nIG9mIGluc3RhbmNlZCBkcmF3IGNhbGxzLlxuICogQW4gZW50aXR5IHdhcyBjdWxsZWQgaW4gdGhlIHJlbmRlciBwYXNzIHdoaWxlIGBjdWxsZWRFbnRpdHlTdGFtcFtlbnRpdHlVSURdID09PSBjdWxsVGlja2AuXG4gKi9cbmV4cG9ydCB0eXBlIEluc3RhbmNlQ3VsbGluZ1N0YXRlID0ge1xuICByZWFkb25seSBjdWxsZWRFbnRpdHlTdGFtcDogVWludDMyQXJyYXk7XG4gIHJlYWRvbmx5IGN1bGxUaWNrOiBudW1iZXI7XG4gIC8qKiBOdW1iZXIgb2YgZW50aXRpZXMgY3VsbGVkIGJ5IHRoZSBsYXRlc3QgY3VsbGluZy4gMCBtZWFucyBldmVyeSBpbnN0YW5jZSBzdGF5cyB2aXNpYmxlLiAqL1xuICByZWFkb25seSBjdWxsZWRFbnRpdHlDb3VudDogbnVtYmVyO1xuICAvKiogR2xvYmFsbHkgdW5pcXVlIGlkIG9mIHRoZSBsYXRlc3QgY3VsbGluZy4gKi9cbiAgcmVhZG9ubHkgY3VsbGluZ0lkOiBudW1iZXI7XG59O1xuXG4vKipcbiAqIE1lc2hSZW5kZXJlckNvbXBvbmVudCBpcyBhIGNvbXBvbmVudCB0aGF0IG1hbmFnZXMgdGhlIHJlbmRlcmluZyBvZiBhIG1lc2ggZW50aXR5LlxuICogSXQgaGFuZGxlcyBtZXNoIHJlbmRlcmluZyBwaXBlbGluZSwgSUJMIChJbWFnZS1CYXNlZCBMaWdodGluZykgY3ViZSBtYXBzLCBmcnVzdHVtIGN1bGxpbmcsXG4gKiBhbmQgcmVuZGVyaW5nIG9wdGltaXphdGlvbiB0aHJvdWdoIHZhcmlvdXMgc3RyYXRlZ2llcy5cbiAqL1xuZXhwb3J0IGNsYXNzIE1lc2hSZW5kZXJlckNvbXBvbmVudCBleHRlbmRzIENvbXBvbmVudCB7XG4gIHByaXZhdGUgX19kaWZmdXNlQ3ViZU1hcD86IEN1YmVUZXh0dXJlIHwgUmVuZGVyVGFyZ2V0VGV4dHVyZUN1YmU7XG4gIHByaXZhdGUgX19zcGVjdWxhckN1YmVNYXA/OiBDdWJlVGV4dHVyZSB8IFJlbmRlclRhcmdldFRleHR1cmVDdWJlO1xuICBwcml2YXRlIF9fc2hlZW5DdWJlTWFwPzogQ3ViZVRleHR1cmUgfCBSZW5kZXJUYXJnZXRUZXh0dXJlQ3ViZTtcbiAgcHJpdmF0ZSBfX2RpZmZ1c2VDdWJlTWFwQ29udHJpYnV0aW9uID0gMS4wO1xuICBwcml2YXRlIF9fc3BlY3VsYXJDdWJlTWFwQ29udHJpYnV0aW9uID0gMS4wO1xuICBwcml2YXRlIF9fcm90YXRpb25PZkN1YmVNYXAgPSAwO1xuXG4gIHByaXZhdGUgc3RhdGljIF9fY2dBcGlSZW5kZXJpbmdTdHJhdGVneU1hcDogTWFwPE9iamVjdFVJRCwgQ0dBUElTdHJhdGVneT4gPSBuZXcgTWFwKCk7XG4gIHN0YXRpYyBfX3NoYWRlclByb2dyYW1IYW5kbGVPZlByaW1pdGl2ZU9iamVjdFVpZHM6IE1hcDxPYmplY3RVSUQsIENHQVBJUmVzb3VyY2VIYW5kbGU+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIF9fdXBkYXRlQ291bnQgPSAwO1xuICBwcml2YXRlIHN0YXRpYyBfX3VwZGF0ZUNvdW50ID0gMDtcbiAgcHVibGljIHN0YXRpYyBfaXNGcnVzdHVtQ3VsbGluZ0VuYWJsZWQgPSB0cnVlO1xuICAvKiogTW9ub3RvbmljIGlkIG9mIHRoZSBsYXRlc3QgY3VsbGluZyBwYXNzLCB1c2VkIGFzIGEgcGVyLW1lc2ggdmlzaXQgc3RhbXAuICovXG4gIHByaXZhdGUgc3RhdGljIF9fY3VsbGluZ0lkQ291bnRlciA9IDA7XG5cbiAgcHJpdmF0ZSBfX2ZpbmdlclByaW50ID0gJyc7XG4gIHByaXZhdGUgX19maW5nZXJQcmludElkID0gMDtcbiAgLyoqXG4gICAqIEludGVybmVkIGlkcyBvZiBtZXNoIHJlbmRlcmVyIGZpbmdlcnByaW50cy4gVGhlIGZpbmdlcnByaW50IGNoYW5nZXMgb25seSB3aGVuIHRoZSBJQkwgY3ViZVxuICAgKiBtYXBzIGNoYW5nZSwgYW5kIHR3byBtZXNoIHJlbmRlcmVycyB3aXRoIHRoZSBzYW1lIGN1YmUgbWFwcyBtdXN0IHNoYXJlIGEgbXVsdGktZHJhdyBiYXRjaCxcbiAgICogc28gdGhlIGlkIGlzIGludGVybmVkIGJ5IHZhbHVlIGluc3RlYWQgb2YgYmVpbmcgdW5pcXVlIHBlciBjb21wb25lbnQuXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2ZpbmdlclByaW50SWRzID0gbmV3IE1hcDxzdHJpbmcsIG51bWJlcj4oKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX19uZXh0RmluZ2VyUHJpbnRJZCA9IDA7XG5cbiAgLyoqXG4gICAqIFJlbmRlcmVycyB3aG9zZSBtZXNoIHdhcyBhc3NpZ25lZCwgcmVwbGFjZWQgb3Igd2hvc2UgdmVydGV4IGRhdGEgY2hhbmdlZCBhbmQgdGhhdCBzdGlsbFxuICAgKiBoYXZlIHRvIHZpc2l0IHRoZSBMb2FkIHN0YWdlLiBSZXBvcnRlZCB0byB0aGUgRW5naW5lIHNvIHRoYXQgdGhlIExvYWQgc3RhZ2UgcnVucyBldmVuIHdoaWxlXG4gICAqIHRoZSBzY2VuZSBpcyBvdGhlcndpc2Ugc3RhdGljIChzZWUgYGhhc1BlbmRpbmdMb2FkYCkuXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX3BlbmRpbmdMb2FkU2V0OiBTZXQ8TWVzaFJlbmRlcmVyQ29tcG9uZW50PiA9IG5ldyBTZXQoKTtcblxuICAvKiogUGVyLXJlbmRlci1wYXNzIHNjcmF0Y2ggYnVmZmVycyByZXVzZWQgYnkgc29ydF8kcmVuZGVyIHRvIGF2b2lkIHBlci1mcmFtZSBhbGxvY2F0aW9ucy4gKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19zb3J0U2NyYXRjaE1hcDogV2Vha01hcDxSZW5kZXJQYXNzLCBNZXNoUmVuZGVyZXJTb3J0U2NyYXRjaD4gPSBuZXcgV2Vha01hcCgpO1xuXG4gIC8qKiBNZW1vaXplZCByZW5kZXJpbmcgc3RyYXRlZ3kgZm9yIGNvbW1vbl8kcHJlcmVuZGVyICh0aGUgaG90IHBhdGggcnVucyBvbmNlIHBlciBmcmFtZSkuICovXG4gIHByaXZhdGUgc3RhdGljIF9fcHJlcmVuZGVyU3RyYXRlZ3lFbmdpbmVVaWQ6IE9iamVjdFVJRCA9IC0xO1xuICBwcml2YXRlIHN0YXRpYyBfX3ByZXJlbmRlclN0cmF0ZWd5OiBDR0FQSVN0cmF0ZWd5IHwgdW5kZWZpbmVkO1xuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgbmV3IE1lc2hSZW5kZXJlckNvbXBvbmVudCBpbnN0YW5jZS5cbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAgICogQHBhcmFtIGVudGl0eVVpZCAtIFRoZSB1bmlxdWUgaWRlbnRpZmllciBvZiB0aGUgZW50aXR5IHRoaXMgY29tcG9uZW50IGJlbG9uZ3MgdG9cbiAgICogQHBhcmFtIGNvbXBvbmVudFNpZCAtIFRoZSBjb21wb25lbnQncyBzeXN0ZW0gaWRlbnRpZmllclxuICAgKiBAcGFyYW0gZW50aXR5UmVwb3NpdG9yeSAtIFRoZSByZXBvc2l0b3J5IG1hbmFnaW5nIGVudGl0aWVzXG4gICAqIEBwYXJhbSBpc1JlVXNlIC0gV2hldGhlciB0aGlzIGNvbXBvbmVudCBpcyBiZWluZyByZXVzZWQgZnJvbSBhIHBvb2xcbiAgICovXG4gIGNvbnN0cnVjdG9yKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIGVudGl0eVVpZDogRW50aXR5VUlELFxuICAgIGNvbXBvbmVudFNpZDogQ29tcG9uZW50U0lELFxuICAgIGVudGl0eVJlcG9zaXRvcnk6IEVudGl0eVJlcG9zaXRvcnksXG4gICAgaXNSZVVzZTogYm9vbGVhblxuICApIHtcbiAgICBzdXBlcihlbmdpbmUsIGVudGl0eVVpZCwgY29tcG9uZW50U2lkLCBlbnRpdHlSZXBvc2l0b3J5LCBpc1JlVXNlKTtcbiAgICB0aGlzLmNhbGNGaW5nZXJQcmludCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGNvbXBvbmVudCB0eXBlIElEIGZvciBNZXNoUmVuZGVyZXJDb21wb25lbnQuXG4gICAqIEByZXR1cm5zIFRoZSBjb21wb25lbnQgdHlwZSBJRFxuICAgKi9cbiAgc3RhdGljIGdldCBjb21wb25lbnRUSUQoKSB7XG4gICAgcmV0dXJuIFdlbGxLbm93bkNvbXBvbmVudFRJRHMuTWVzaFJlbmRlcmVyQ29tcG9uZW50VElEO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGNvbXBvbmVudCB0eXBlIElEIGZvciB0aGlzIGluc3RhbmNlLlxuICAgKiBAcmV0dXJucyBUaGUgY29tcG9uZW50IHR5cGUgSURcbiAgICovXG4gIGdldCBjb21wb25lbnRUSUQoKTogQ29tcG9uZW50VElEIHtcbiAgICByZXR1cm4gV2VsbEtub3duQ29tcG9uZW50VElEcy5NZXNoUmVuZGVyZXJDb21wb25lbnRUSUQ7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgZGlmZnVzZSBjdWJlIG1hcCB1c2VkIGZvciBJQkwgbGlnaHRpbmcuXG4gICAqIEByZXR1cm5zIFRoZSBkaWZmdXNlIGN1YmUgbWFwIHRleHR1cmUgb3IgdW5kZWZpbmVkIGlmIG5vdCBzZXRcbiAgICovXG4gIGdldCBkaWZmdXNlQ3ViZU1hcCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX2RpZmZ1c2VDdWJlTWFwO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHNwZWN1bGFyIGN1YmUgbWFwIHVzZWQgZm9yIElCTCBsaWdodGluZy5cbiAgICogQHJldHVybnMgVGhlIHNwZWN1bGFyIGN1YmUgbWFwIHRleHR1cmUgb3IgdW5kZWZpbmVkIGlmIG5vdCBzZXRcbiAgICovXG4gIGdldCBzcGVjdWxhckN1YmVNYXAoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19zcGVjdWxhckN1YmVNYXA7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgc2hlZW4gY3ViZSBtYXAgdXNlZCBmb3IgSUJMIGxpZ2h0aW5nLlxuICAgKiBAcmV0dXJucyBUaGUgc2hlZW4gY3ViZSBtYXAgdGV4dHVyZSBvciB1bmRlZmluZWQgaWYgbm90IHNldFxuICAgKi9cbiAgZ2V0IHNoZWVuQ3ViZU1hcCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3NoZWVuQ3ViZU1hcDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB1cGRhdGUgY291bnQgZm9yIHRoaXMgY29tcG9uZW50IGluc3RhbmNlLlxuICAgKiBAcmV0dXJucyBUaGUgY3VycmVudCB1cGRhdGUgY291bnRcbiAgICovXG4gIGdldCB1cGRhdGVDb3VudCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3VwZGF0ZUNvdW50O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGdsb2JhbCB1cGRhdGUgY291bnQgZm9yIGFsbCBNZXNoUmVuZGVyZXJDb21wb25lbnQgaW5zdGFuY2VzLlxuICAgKiBAcmV0dXJucyBUaGUgZ2xvYmFsIHVwZGF0ZSBjb3VudFxuICAgKi9cbiAgc3RhdGljIGdldCB1cGRhdGVDb3VudCgpIHtcbiAgICByZXR1cm4gTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fdXBkYXRlQ291bnQ7XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciBhbnkgbWVzaCByZW5kZXJlciBzdGlsbCBoYXMgdG8gdmlzaXQgdGhlIExvYWQgc3RhZ2UuXG4gICAqXG4gICAqIFRoZSBFbmdpbmUgc2tpcHMgdGhlIExvYWQgYW5kIExvZ2ljIHN0YWdlcyB3aGlsZSBub3RoaW5nIGNoYW5nZWQuIEEgbWVzaCBhc3NpZ25lZCBvciByZXBsYWNlZFxuICAgKiBhZnRlciBpdHMgcmVuZGVyZXIgd2FzIGxvYWRlZCAoYE1lc2hDb21wb25lbnQuc2V0TWVzaGApIHN0aWxsIG5lZWRzIHRoZSBMb2FkIHN0YWdlIHRvIGNyZWF0ZVxuICAgKiBpdHMgR1BVIHZlcnRleCBkYXRhLCBzbyB0aGUgRW5naW5lIGluY2x1ZGVzIHRoaXMgc3RhdGUgaW4gaXRzIHN0YWdlIGdhdGUuIEEgY291bnRlciBpcyBub3RcbiAgICogZW5vdWdoIGZvciB0aGlzOiB0aGUgRW5naW5lIHJlY29yZHMgaXRzIGNvdW50ZXJzIGF0IHRoZSBlbmQgb2YgYSBmcmFtZSwgd2hpY2ggd291bGQgc3dhbGxvdyBhXG4gICAqIGNoYW5nZSBtYWRlIGxhdGVyIGluIHRoYXQgc2FtZSBmcmFtZSAoZm9yIGV4YW1wbGUgZnJvbSB0aGUgTG9naWMgc3RhZ2UpLlxuICAgKlxuICAgKiBAcmV0dXJucyBUcnVlIHdoaWxlIGF0IGxlYXN0IG9uZSByZW5kZXJlciBpcyB3YWl0aW5nIGZvciB0aGUgTG9hZCBzdGFnZVxuICAgKi9cbiAgc3RhdGljIGdldCBoYXNQZW5kaW5nTG9hZCgpIHtcbiAgICByZXR1cm4gTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fcGVuZGluZ0xvYWRTZXQuc2l6ZSA+IDA7XG4gIH1cblxuICAvKipcbiAgICogTWFya3MgdGhpcyByZW5kZXJlciBhcyBuZWVkaW5nIHRoZSBMb2FkIHN0YWdlIGJlY2F1c2UgaXRzIG1lc2ggd2FzIGFzc2lnbmVkLCByZXBsYWNlZCBvciBpdHNcbiAgICogdmVydGV4IGRhdGEgY2hhbmdlZC4gVGhlIHJlbmRlcmVyIGlzIHByb2Nlc3NlZCBieSB0aGUgbmV4dCBMb2FkIHN0YWdlLCB3aGljaCBhbHNvIHJ1bnMgd2hpbGVcbiAgICogdGhlIHNjZW5lIGlzIG90aGVyd2lzZSBzdGF0aWMgKHNlZSBgaGFzUGVuZGluZ0xvYWRgKS5cbiAgICovXG4gIG1hcmtOZWVkc0xvYWQoKTogdm9pZCB7XG4gICAgdGhpcy5fX3VwZGF0ZUNvdW50Kys7XG4gICAgLy8gUmVuZGVyIGJ1bmRsZXMgcmVjb3JkZWQgYmVmb3JlIHRoaXMgcG9pbnQgbWF5IG9taXQgdGhlIG1lc2ggKGl0IGhhZCBubyB2ZXJ0ZXggZGF0YSB5ZXQpIG9yXG4gICAgLy8gZHJhdyB0aGUgcHJldmlvdXMgbWVzaCwgc28gdGhleSBoYXZlIHRvIGJlIHJlY29yZGVkIGFnYWluIGFmdGVyIHRoZSBMb2FkIHN0YWdlIGZpbmlzaGVkLlxuICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX3VwZGF0ZUNvdW50Kys7XG4gICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fcGVuZGluZ0xvYWRTZXQuYWRkKHRoaXMpO1xuICAgIHRoaXMubW92ZVN0YWdlVG8oUHJvY2Vzc1N0YWdlLkxvYWQpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlbW92ZXMgdGhpcyByZW5kZXJlciBmcm9tIHRoZSBzZXQgdGhhdCBrZWVwcyB0aGUgTG9hZCBzdGFnZSBydW5uaW5nLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2NsZWFyUGVuZGluZ0xvYWQoKTogdm9pZCB7XG4gICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fcGVuZGluZ0xvYWRTZXQuZGVsZXRlKHRoaXMpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGNvbnRyaWJ1dGlvbiBmYWN0b3IgZm9yIHRoZSBkaWZmdXNlIGN1YmUgbWFwIGluIElCTCBjYWxjdWxhdGlvbnMuXG4gICAqIEByZXR1cm5zIFRoZSBkaWZmdXNlIGN1YmUgbWFwIGNvbnRyaWJ1dGlvbiBmYWN0b3IgKDAuMCB0byAxLjApXG4gICAqL1xuICBnZXQgZGlmZnVzZUN1YmVNYXBDb250cmlidXRpb24oKSB7XG4gICAgcmV0dXJuIHRoaXMuX19kaWZmdXNlQ3ViZU1hcENvbnRyaWJ1dGlvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBjb250cmlidXRpb24gZmFjdG9yIGZvciB0aGUgZGlmZnVzZSBjdWJlIG1hcCBpbiBJQkwgY2FsY3VsYXRpb25zLlxuICAgKiBAcGFyYW0gY29udHJpYnV0aW9uIC0gVGhlIGNvbnRyaWJ1dGlvbiBmYWN0b3IgKDAuMCB0byAxLjApXG4gICAqL1xuICBzZXQgZGlmZnVzZUN1YmVNYXBDb250cmlidXRpb24oY29udHJpYnV0aW9uOiBudW1iZXIpIHtcbiAgICB0aGlzLl9fZGlmZnVzZUN1YmVNYXBDb250cmlidXRpb24gPSBjb250cmlidXRpb247XG4gICAgdGhpcy5fX3VwZGF0ZUNvdW50Kys7XG4gICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fdXBkYXRlQ291bnQrKztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjb250cmlidXRpb24gZmFjdG9yIGZvciB0aGUgc3BlY3VsYXIgY3ViZSBtYXAgaW4gSUJMIGNhbGN1bGF0aW9ucy5cbiAgICogQHJldHVybnMgVGhlIHNwZWN1bGFyIGN1YmUgbWFwIGNvbnRyaWJ1dGlvbiBmYWN0b3IgKDAuMCB0byAxLjApXG4gICAqL1xuICBnZXQgc3BlY3VsYXJDdWJlTWFwQ29udHJpYnV0aW9uKCkge1xuICAgIHJldHVybiB0aGlzLl9fc3BlY3VsYXJDdWJlTWFwQ29udHJpYnV0aW9uO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGNvbnRyaWJ1dGlvbiBmYWN0b3IgZm9yIHRoZSBzcGVjdWxhciBjdWJlIG1hcCBpbiBJQkwgY2FsY3VsYXRpb25zLlxuICAgKiBAcGFyYW0gY29udHJpYnV0aW9uIC0gVGhlIGNvbnRyaWJ1dGlvbiBmYWN0b3IgKDAuMCB0byAxLjApXG4gICAqL1xuICBzZXQgc3BlY3VsYXJDdWJlTWFwQ29udHJpYnV0aW9uKGNvbnRyaWJ1dGlvbjogbnVtYmVyKSB7XG4gICAgdGhpcy5fX3NwZWN1bGFyQ3ViZU1hcENvbnRyaWJ1dGlvbiA9IGNvbnRyaWJ1dGlvbjtcbiAgICB0aGlzLl9fdXBkYXRlQ291bnQrKztcbiAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX191cGRhdGVDb3VudCsrO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHJvdGF0aW9uIGFuZ2xlIG9mIHRoZSBjdWJlIG1hcCBpbiByYWRpYW5zLlxuICAgKiBAcmV0dXJucyBUaGUgcm90YXRpb24gYW5nbGUgaW4gcmFkaWFuc1xuICAgKi9cbiAgZ2V0IHJvdGF0aW9uT2ZDdWJlTWFwKCkge1xuICAgIHJldHVybiB0aGlzLl9fcm90YXRpb25PZkN1YmVNYXA7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgcm90YXRpb24gYW5nbGUgb2YgdGhlIGN1YmUgbWFwIGluIHJhZGlhbnMuXG4gICAqIEBwYXJhbSByb3RhdGlvbiAtIFRoZSByb3RhdGlvbiBhbmdsZSBpbiByYWRpYW5zXG4gICAqL1xuICBzZXQgcm90YXRpb25PZkN1YmVNYXAocm90YXRpb246IG51bWJlcikge1xuICAgIHRoaXMuX19yb3RhdGlvbk9mQ3ViZU1hcCA9IHJvdGF0aW9uO1xuICAgIHRoaXMuX191cGRhdGVDb3VudCsrO1xuICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX3VwZGF0ZUNvdW50Kys7XG4gIH1cblxuICAvKipcbiAgICogQ2FsY3VsYXRlcyBhbmQgdXBkYXRlcyB0aGUgZmluZ2VycHJpbnQgZm9yIHRoaXMgY29tcG9uZW50IGJhc2VkIG9uIGN1cnJlbnQgY3ViZSBtYXAgc2V0dGluZ3MuXG4gICAqIFRoZSBmaW5nZXJwcmludCBpcyB1c2VkIGZvciBjYWNoaW5nIGFuZCBvcHRpbWl6YXRpb24gcHVycG9zZXMuXG4gICAqL1xuICBjYWxjRmluZ2VyUHJpbnQoKSB7XG4gICAgdGhpcy5fX2ZpbmdlclByaW50ID0gYCR7dGhpcy5fX2RpZmZ1c2VDdWJlTWFwICE9IG51bGwgPyB0aGlzLl9fZGlmZnVzZUN1YmVNYXAudGV4dHVyZVVJRCA6IC0xfSAke3RoaXMuX19zcGVjdWxhckN1YmVNYXAgIT0gbnVsbCA/IHRoaXMuX19zcGVjdWxhckN1YmVNYXAudGV4dHVyZVVJRCA6IC0xfSAke3RoaXMuX19zaGVlbkN1YmVNYXAgIT0gbnVsbCA/IHRoaXMuX19zaGVlbkN1YmVNYXAudGV4dHVyZVVJRCA6IC0xfWA7XG4gICAgdGhpcy5fX2ZpbmdlclByaW50SWQgPSBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19pbnRlcm5GaW5nZXJQcmludElkKHRoaXMuX19maW5nZXJQcmludCk7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2ludGVybkZpbmdlclByaW50SWQoZmluZ2VyUHJpbnQ6IHN0cmluZyk6IG51bWJlciB7XG4gICAgbGV0IGlkID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fZmluZ2VyUHJpbnRJZHMuZ2V0KGZpbmdlclByaW50KTtcbiAgICBpZiAoaWQgPT0gbnVsbCkge1xuICAgICAgaWQgPSArK01lc2hSZW5kZXJlckNvbXBvbmVudC5fX25leHRGaW5nZXJQcmludElkO1xuICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fZmluZ2VyUHJpbnRJZHMuc2V0KGZpbmdlclByaW50LCBpZCk7XG4gICAgfVxuICAgIHJldHVybiBpZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjdXJyZW50IGZpbmdlcnByaW50IG9mIHRoaXMgY29tcG9uZW50LlxuICAgKiBAcmV0dXJucyBUaGUgZmluZ2VycHJpbnQgc3RyaW5nXG4gICAqL1xuICBnZXRGaW5nZXJQcmludCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX2ZpbmdlclByaW50O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGludGVybmVkIG51bWVyaWMgaWQgb2YgdGhlIGZpbmdlcnByaW50LiBOdW1lcmljIGlkcyBrZWVwIHRoZSBwZXItZnJhbWVcbiAgICogbXVsdGktZHJhdyBzdGF0ZSBrZXlzIGNoZWFwIHRvIGNvbXBhcmUuXG4gICAqIEByZXR1cm5zIFRoZSBmaW5nZXJwcmludCBpZFxuICAgKi9cbiAgZ2V0RmluZ2VyUHJpbnRJZCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX2ZpbmdlclByaW50SWQ7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgSUJMIChJbWFnZS1CYXNlZCBMaWdodGluZykgY3ViZSBtYXBzIGZvciB0aGlzIG1lc2ggcmVuZGVyZXIuXG4gICAqIEBwYXJhbSBkaWZmdXNlQ3ViZVRleHR1cmUgLSBUaGUgZGlmZnVzZSBjdWJlIG1hcCB0ZXh0dXJlIGZvciBJQkxcbiAgICogQHBhcmFtIHNwZWN1bGFyQ3ViZVRleHR1cmUgLSBUaGUgc3BlY3VsYXIgY3ViZSBtYXAgdGV4dHVyZSBmb3IgSUJMXG4gICAqIEBwYXJhbSBzaGVlbkN1YmVUZXh0dXJlIC0gT3B0aW9uYWwgc2hlZW4gY3ViZSBtYXAgdGV4dHVyZSBmb3IgSUJMXG4gICAqL1xuICBzZXRJQkxDdWJlTWFwKFxuICAgIGRpZmZ1c2VDdWJlVGV4dHVyZTogQ3ViZVRleHR1cmUgfCBSZW5kZXJUYXJnZXRUZXh0dXJlQ3ViZSxcbiAgICBzcGVjdWxhckN1YmVUZXh0dXJlOiBDdWJlVGV4dHVyZSB8IFJlbmRlclRhcmdldFRleHR1cmVDdWJlLFxuICAgIHNoZWVuQ3ViZVRleHR1cmU/OiBDdWJlVGV4dHVyZSB8IFJlbmRlclRhcmdldFRleHR1cmVDdWJlXG4gICkge1xuICAgIGlmIChkaWZmdXNlQ3ViZVRleHR1cmUgPT0gbnVsbCB8fCBzcGVjdWxhckN1YmVUZXh0dXJlID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICB0aGlzLl9fZGlmZnVzZUN1YmVNYXAgPSBkaWZmdXNlQ3ViZVRleHR1cmU7XG4gICAgdGhpcy5fX3NwZWN1bGFyQ3ViZU1hcCA9IHNwZWN1bGFyQ3ViZVRleHR1cmU7XG4gICAgdGhpcy5fX3NoZWVuQ3ViZU1hcCA9IHNoZWVuQ3ViZVRleHR1cmU7XG5cbiAgICB0aGlzLmNhbGNGaW5nZXJQcmludCgpO1xuXG4gICAgdGhpcy5fX3VwZGF0ZUNvdW50Kys7XG4gICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fdXBkYXRlQ291bnQrKztcbiAgfVxuXG4gIC8qKlxuICAgKiBDb21tb24gbG9hZGluZyBtZXRob2QgdGhhdCBpbml0aWFsaXplcyB0aGUgcmVuZGVyaW5nIHN0cmF0ZWd5IGJhc2VkIG9uIHRoZSByZW5kZXIgYmFja2VuZC5cbiAgICogVGhpcyBtZXRob2Qgc2V0cyB1cCBlaXRoZXIgV2ViR1BVIG9yIFdlYkdMIHJlbmRlcmluZyBzdHJhdGVnaWVzLlxuICAgKiBAcGFyYW0gcmVuZGVyQmFja2VuZCAtIFRoZSByZW5kZXIgYmFja2VuZCB0byB1c2UgKFdlYkdQVSBvciBXZWJHTClcbiAgICovXG4gIHN0YXRpYyBjb21tb25fJGxvYWQoeyByZW5kZXJCYWNrZW5kLCBlbmdpbmUgfTogeyByZW5kZXJCYWNrZW5kOiBSZW5kZXJCYWNrZW5kRW51bTsgZW5naW5lOiBFbmdpbmUgfSkge1xuICAgIGNvbnN0IG1vZHVsZU1hbmFnZXIgPSBNb2R1bGVNYW5hZ2VyLmdldEluc3RhbmNlKCk7XG4gICAgY29uc3QgZW5naW5lVWlkID0gZW5naW5lLm9iamVjdFVJRDtcblxuICAgIC8vIFN0cmF0ZWd5XG4gICAgaWYgKHJlbmRlckJhY2tlbmQgPT09IFJlbmRlckJhY2tlbmQuV2ViR1BVKSB7XG4gICAgICBjb25zdCBtb2R1bGVOYW1lID0gJ3dlYmdwdSc7XG4gICAgICBjb25zdCB3ZWJncHVNb2R1bGUgPSBtb2R1bGVNYW5hZ2VyLmdldE1vZHVsZShtb2R1bGVOYW1lKSEgYXMgUm5XZWJHcHU7XG4gICAgICBpZiAoIU1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2NnQXBpUmVuZGVyaW5nU3RyYXRlZ3lNYXAuaGFzKGVuZ2luZVVpZCkpIHtcbiAgICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fY2dBcGlSZW5kZXJpbmdTdHJhdGVneU1hcC5zZXQoZW5naW5lVWlkLCB3ZWJncHVNb2R1bGUuV2ViR3B1U3RyYXRlZ3lCYXNpYy5pbml0KGVuZ2luZSkpO1xuICAgICAgfVxuICAgICAgKE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2NnQXBpUmVuZGVyaW5nU3RyYXRlZ3lNYXAuZ2V0KGVuZ2luZVVpZCkgYXMgV2ViR3B1U3RyYXRlZ3lCYXNpYykuY29tbW9uXyRsb2FkKCk7XG4gICAgfSBlbHNlIHtcbiAgICAgIGNvbnN0IG1vZHVsZU5hbWUgPSAnd2ViZ2wnO1xuICAgICAgY29uc3Qgd2ViZ2xNb2R1bGUgPSBtb2R1bGVNYW5hZ2VyLmdldE1vZHVsZShtb2R1bGVOYW1lKSEgYXMgUm5XZWJHTDtcbiAgICAgIGlmICghTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fY2dBcGlSZW5kZXJpbmdTdHJhdGVneU1hcC5oYXMoZW5naW5lVWlkKSkge1xuICAgICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19jZ0FwaVJlbmRlcmluZ1N0cmF0ZWd5TWFwLnNldChcbiAgICAgICAgICBlbmdpbmVVaWQsXG4gICAgICAgICAgd2ViZ2xNb2R1bGUuZ2V0UmVuZGVyaW5nU3RyYXRlZ3koZW5naW5lLCByZW5kZXJCYWNrZW5kKVxuICAgICAgICApO1xuICAgICAgfVxuICAgICAgKE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2NnQXBpUmVuZGVyaW5nU3RyYXRlZ3lNYXAuZ2V0KGVuZ2luZVVpZCkgYXMgV2ViR0xTdHJhdGVneSkuY29tbW9uXyRsb2FkKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIExvYWRzIGFuZCBpbml0aWFsaXplcyB0aGlzIG1lc2ggcmVuZGVyZXIgY29tcG9uZW50LlxuICAgKiBTZXRzIHVwIHRoZSBjb21wb25lbnQgZm9yIHJlbmRlcmluZyBieSBsb2FkaW5nIHRoZSBhc3NvY2lhdGVkIG1lc2guXG4gICAqL1xuICAkbG9hZCgpIHtcbiAgICBjb25zdCBtZXNoQ29tcG9uZW50ID0gdGhpcy5lbnRpdHkudHJ5VG9HZXRNZXNoKCk7XG4gICAgaWYgKG1lc2hDb21wb25lbnQ/Lm1lc2ggPT0gbnVsbCkge1xuICAgICAgLy8gTm90aGluZyB0byBsb2FkIHlldC4gTWVzaENvbXBvbmVudC5zZXRNZXNoIG1hcmtzIHRoaXMgcmVuZGVyZXIgYWdhaW4gd2hlbiBhIG1lc2ggaXMgc2V0LlxuICAgICAgdGhpcy5fX2NsZWFyUGVuZGluZ0xvYWQoKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCBzdHJhdGVneSA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2NnQXBpUmVuZGVyaW5nU3RyYXRlZ3lNYXAuZ2V0KHRoaXMuX19lbmdpbmUub2JqZWN0VUlEKTtcbiAgICBpZiAoc3RyYXRlZ3kgPT0gbnVsbCkge1xuICAgICAgLy8gVGhlIGJhY2tlbmQgc3RyYXRlZ3kgaXMgaW5pdGlhbGl6ZWQgYnkgY29tbW9uXyRsb2FkLiBLZWVwIHRoZSByZW5kZXJlciBwZW5kaW5nIHNvIHRoYXQgYVxuICAgICAgLy8gbGF0ZXIgTG9hZCBwYXNzIHJldHJpZXMuXG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgcmVhZHkgPSBzdHJhdGVneS4kbG9hZChtZXNoQ29tcG9uZW50KTtcbiAgICBpZiAoIXJlYWR5KSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIC8vIFRoZSBtZXNoIGlzIGRyYXdhYmxlIG5vdy4gQnVtcCB0aGUgdXBkYXRlIGNvdW50IHNvIHRoYXQgcmVuZGVyIGJ1bmRsZXMgcmVjb3JkZWQgYmVmb3JlIHRoZVxuICAgIC8vIExvYWQgc3RhZ2UgKHdoaWNoIG9taXQgdGhpcyBtZXNoIG9yIGRyYXcgdGhlIHByZXZpb3VzIG1lc2gpIGFyZSByZWNvcmRlZCBhZ2Fpbi5cbiAgICB0aGlzLl9fdXBkYXRlQ291bnQrKztcbiAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX191cGRhdGVDb3VudCsrO1xuICAgIHRoaXMuX19jbGVhclBlbmRpbmdMb2FkKCk7XG4gICAgdGhpcy5tb3ZlU3RhZ2VUbyhQcm9jZXNzU3RhZ2UuVW5rbm93bik7XG4gIH1cblxuICAvKipcbiAgICogU29ydHMgYW5kIGZpbHRlcnMgbWVzaCBjb21wb25lbnRzIGZvciByZW5kZXJpbmcgYmFzZWQgb24gY2FtZXJhIGZydXN0dW0gYW5kIG1hdGVyaWFsIHByb3BlcnRpZXMuXG4gICAqIFBlcmZvcm1zIGZydXN0dW0gY3VsbGluZyBhbmQgc29ydHMgcHJpbWl0aXZlcyBieSByZW5kZXIgb3JkZXIgYW5kIGRlcHRoLlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZVxuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFRoZSByZW5kZXIgcGFzcyBjb250YWluaW5nIG1lc2ggY29tcG9uZW50cyBhbmQgcmVuZGVyaW5nIGNvbnRleHRcbiAgICogQHJldHVybnMgQXJyYXkgb2YgcHJpbWl0aXZlIFVJRHMgc29ydGVkIGZvciBvcHRpbWFsIHJlbmRlcmluZ1xuICAgKi9cbiAgc3RhdGljIHNvcnRfJHJlbmRlcihlbmdpbmU6IEVuZ2luZSwgcmVuZGVyUGFzczogUmVuZGVyUGFzcyk6IENvbXBvbmVudFNJRFtdIHtcbiAgICBjb25zdCB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeSA9IGVuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjb25zdCBtdWx0aURyYXdHcm91cFZlcnNpb24gPVxuICAgICAgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkgIT0gbnVsbCA/IHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmdldE11bHRpRHJhd1JlcG9zaXRvcnkoZW5naW5lKS52ZXJzaW9uIDogMDtcbiAgICBjb25zdCBzY3JhdGNoID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fZ2V0U29ydFNjcmF0Y2gocmVuZGVyUGFzcyk7XG4gICAgY29uc3QgaXNHcHVDdWxsaW5nQWN0aXZlID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9pc0dwdUN1bGxpbmdBY3RpdmUoZW5naW5lLCByZW5kZXJQYXNzKTtcbiAgICBpZiAoXG4gICAgICBUcmFuc2Zvcm1Db21wb25lbnQuZ2V0VXBkYXRlQ291bnQoZW5naW5lKSA9PT0gcmVuZGVyUGFzcy5fbGFzdFRyYW5zZm9ybUNvbXBvbmVudHNVcGRhdGVDb3VudCAmJlxuICAgICAgX2dldENhbWVyYUNvbnRyb2xsZXJVcGRhdGVDb3VudChlbmdpbmUpID09PSByZW5kZXJQYXNzLl9sYXN0Q2FtZXJhQ29udHJvbGxlckNvbXBvbmVudHNVcGRhdGVDb3VudCAmJlxuICAgICAgU2NlbmVHcmFwaENvbXBvbmVudC5nZXRVcGRhdGVDb3VudChlbmdpbmUpID09PSByZW5kZXJQYXNzLl9sYXN0U2NlbmVHcmFwaENvbXBvbmVudHNVcGRhdGVDb3VudCAmJlxuICAgICAgbXVsdGlEcmF3R3JvdXBWZXJzaW9uID09PSByZW5kZXJQYXNzLl9sYXN0TXVsdGlEcmF3R3JvdXBWZXJzaW9uICYmXG4gICAgICBpc0dwdUN1bGxpbmdBY3RpdmUgPT09IHNjcmF0Y2guaXNHcHVDdWxsaW5nQWN0aXZlICYmXG4gICAgICBlbmdpbmUuY29uZmlnLmlzQ29tcHV0ZVNraW5uaW5nRW5hYmxlZCA9PT0gc2NyYXRjaC5pc0NvbXB1dGVTa2lubmluZ0VuYWJsZWRcbiAgICApIHtcbiAgICAgIHJldHVybiByZW5kZXJQYXNzLl9sYXN0UHJpbWl0aXZlVWlkcztcbiAgICB9XG4gICAgc2NyYXRjaC5pc0dwdUN1bGxpbmdBY3RpdmUgPSBpc0dwdUN1bGxpbmdBY3RpdmU7XG4gICAgLy8gTWVzaC5faXNHcHVDdWxsYWJsZSBvZiB0aGUgZGVmb3JtZWQgbWVzaGVzIGRlcGVuZHMgb24gaXQuXG4gICAgc2NyYXRjaC5pc0NvbXB1dGVTa2lubmluZ0VuYWJsZWQgPSBlbmdpbmUuY29uZmlnLmlzQ29tcHV0ZVNraW5uaW5nRW5hYmxlZDtcblxuICAgIC8vIGdldCBDYW1lcmFDb21wb25lbnRcbiAgICBsZXQgY2FtZXJhQ29tcG9uZW50ID0gcmVuZGVyUGFzcy5jYW1lcmFDb21wb25lbnQ7XG4gICAgLy8gSWYgdGhlIHJlbmRlclBhc3MgZG9lc24ndCBoYXZlIGEgY2FtZXJhQ29tcG9uZW50LCB0aGVuIHdlIGdldCBpdCBvZiB0aGUgbWFpbiBjYW1lcmFcbiAgICBpZiAoY2FtZXJhQ29tcG9uZW50ID09IG51bGwpIHtcbiAgICAgIGNhbWVyYUNvbXBvbmVudCA9IGVuZ2luZS5jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudChcbiAgICAgICAgQ2FtZXJhQ29tcG9uZW50LFxuICAgICAgICBDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudChlbmdpbmUpXG4gICAgICApIGFzIENhbWVyYUNvbXBvbmVudDtcbiAgICB9XG4gICAgaWYgKGNhbWVyYUNvbXBvbmVudCA9PSBudWxsKSB7XG4gICAgICBjb25zdCBjYW1lcmFDb21wb25lbnRzID0gZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50c1dpdGhUeXBlKENhbWVyYUNvbXBvbmVudCkgYXMgQ2FtZXJhQ29tcG9uZW50W107XG4gICAgICBjYW1lcmFDb21wb25lbnQgPSBjYW1lcmFDb21wb25lbnRzLmZpbmQoYyA9PiBjPy5faXNBbGl2ZSkhO1xuICAgICAgQ2FtZXJhQ29tcG9uZW50LnNldEN1cnJlbnQoZW5naW5lLCBjYW1lcmFDb21wb25lbnQuY29tcG9uZW50U0lEKTtcbiAgICB9XG4gICAgaWYgKHJlbmRlclBhc3MuaXNWclJlbmRlcmluZykge1xuICAgICAgY29uc3Qgd2VieHJTeXN0ZW0gPSBlbmdpbmUuX3dlYlhSU3lzdGVtSWZFbmFibGVkO1xuICAgICAgaWYgKHdlYnhyU3lzdGVtPy5pc1dlYlhSTW9kZSkge1xuICAgICAgICBjYW1lcmFDb21wb25lbnQgPSB3ZWJ4clN5c3RlbS5fZ2V0Q2FtZXJhQ29tcG9uZW50QXQoMCkgYXMgQ2FtZXJhQ29tcG9uZW50O1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIEZydXN0dW1DdWxsaW5nICh3cml0ZXMgaW50byB0aGUgcmV1c2FibGUgcGVyLXJlbmRlci1wYXNzIHNjcmF0Y2ggYXJyYXkpXG4gICAgY29uc3QgcHJpbWl0aXZlcyA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2N1bGxpbmdXaXRoVmlld0ZydXN0dW0oXG4gICAgICBjYW1lcmFDb21wb25lbnQsXG4gICAgICByZW5kZXJQYXNzLl9vcHRpbWl6ZWRNZXNoQ29tcG9uZW50cyxcbiAgICAgIHNjcmF0Y2gucHJpbWl0aXZlcyxcbiAgICAgIHNjcmF0Y2gsXG4gICAgICBpc0dwdUN1bGxpbmdBY3RpdmVcbiAgICApO1xuXG4gICAgLy8gQWZ0ZXIgRnJ1c3R1bSBDdWxsaW5nLCByZW1vdmUgZHVwbGljYXRlZCBQcmltaXRpdmVzXG4gICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fcmVtb3ZlRHVwbGljYXRlZFByaW1pdGl2ZXMocHJpbWl0aXZlcywgc2NyYXRjaCk7XG5cbiAgICAvLyBTb3J0IGJ5IHNvcnRrZXlcbiAgICBpZiAocHJpbWl0aXZlcy5sZW5ndGggPiAxKSB7XG4gICAgICBwcmltaXRpdmVzLnNvcnQoTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fY29tcGFyZVByaW1pdGl2ZXMpO1xuICAgIH1cblxuICAgIGxldCBfbGFzdE9wYXF1ZUluZGV4ID0gcHJpbWl0aXZlcy5sZW5ndGggLSAxO1xuICAgIGxldCBfbGFzdFRyYW5zbHVjZW50SW5kZXggPSBwcmltaXRpdmVzLmxlbmd0aCAtIDE7XG4gICAgbGV0IF9sYXN0QmxlbmRXaXRoWldyaXRlSW5kZXggPSBwcmltaXRpdmVzLmxlbmd0aCAtIDE7XG4gICAgbGV0IF9sYXN0QmxlbmRXaXRob3V0WldyaXRlSW5kZXggPSBwcmltaXRpdmVzLmxlbmd0aCAtIDE7XG5cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHByaW1pdGl2ZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IHByaW1pdGl2ZXNbaV07XG4gICAgICBjb25zdCB0cmFuc2x1Y2VuY3kgPSBpc1RyYW5zbHVjZW50KHByaW1pdGl2ZSk7XG4gICAgICBpZiAodHJhbnNsdWNlbmN5KSB7XG4gICAgICAgIF9sYXN0T3BhcXVlSW5kZXggPSBpIC0gMTtcbiAgICAgICAgYnJlYWs7XG4gICAgICB9XG4gICAgICBjb25zdCBibGVuZFdpdGhaV3JpdGUgPSBpc0JsZW5kV2l0aFpXcml0ZShwcmltaXRpdmUpO1xuICAgICAgaWYgKGJsZW5kV2l0aFpXcml0ZSkge1xuICAgICAgICBfbGFzdE9wYXF1ZUluZGV4ID0gaSAtIDE7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgICAgY29uc3QgYmxlbmRXaXRob3V0WldyaXRlID0gaXNCbGVuZFdpdGhvdXRaV3JpdGUocHJpbWl0aXZlKTtcbiAgICAgIGlmIChibGVuZFdpdGhvdXRaV3JpdGUpIHtcbiAgICAgICAgX2xhc3RPcGFxdWVJbmRleCA9IGkgLSAxO1xuICAgICAgICBicmVhaztcbiAgICAgIH1cbiAgICB9XG5cbiAgICBmb3IgKGxldCBpID0gX2xhc3RPcGFxdWVJbmRleCArIDE7IGkgPCBwcmltaXRpdmVzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBwcmltaXRpdmUgPSBwcmltaXRpdmVzW2ldO1xuICAgICAgY29uc3QgYmxlbmRXaXRoWldyaXRlID0gaXNCbGVuZFdpdGhaV3JpdGUocHJpbWl0aXZlKTtcbiAgICAgIGlmIChibGVuZFdpdGhaV3JpdGUpIHtcbiAgICAgICAgX2xhc3RUcmFuc2x1Y2VudEluZGV4ID0gaSAtIDE7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgICAgY29uc3QgYmxlbmRXaXRob3V0WldyaXRlID0gaXNCbGVuZFdpdGhvdXRaV3JpdGUocHJpbWl0aXZlKTtcbiAgICAgIGlmIChibGVuZFdpdGhvdXRaV3JpdGUpIHtcbiAgICAgICAgX2xhc3RUcmFuc2x1Y2VudEluZGV4ID0gaSAtIDE7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgIH1cblxuICAgIGZvciAobGV0IGkgPSBfbGFzdFRyYW5zbHVjZW50SW5kZXggKyAxOyBpIDwgcHJpbWl0aXZlcy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgcHJpbWl0aXZlID0gcHJpbWl0aXZlc1tpXTtcbiAgICAgIGNvbnN0IGJsZW5kV2l0aG91dFpXcml0ZSA9IGlzQmxlbmRXaXRob3V0WldyaXRlKHByaW1pdGl2ZSk7XG4gICAgICBpZiAoYmxlbmRXaXRob3V0WldyaXRlKSB7XG4gICAgICAgIF9sYXN0QmxlbmRXaXRoWldyaXRlSW5kZXggPSBpIC0gMTtcbiAgICAgICAgYnJlYWs7XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gUmVvcmRlciB0aGUgb3BhcXVlIHJhbmdlIGJ5IGVmZmVjdGl2ZSBtYXRlcmlhbCAoYW5kIG11bHRpLWRyYXcgZ3JvdXApIHNvIHRoYXRcbiAgICAvLyBjb25zZWN1dGl2ZSBkcmF3cyBzaGFyZSB0aGVpciBHUFUgc3RhdGUgYW5kIGNhbiBiZSBtZXJnZWQgYnkgV0VCR0xfbXVsdGlfZHJhdy5cbiAgICAvLyBPcGFxdWUgZHJhd3MgYXJlIGRlcHRoIHRlc3RlZCwgc28gdGhpcyByZW9yZGVyIGlzIHNhZmUuIFRyYW5zbHVjZW50L2JsZW5kIGJ1Y2tldHNcbiAgICAvLyBrZWVwIHRoZWlyIGRpc3RhbmNlIG9yZGVyLlxuICAgIGlmIChcbiAgICAgIF9sYXN0T3BhcXVlSW5kZXggPiAwICYmXG4gICAgICBlbmdpbmUuY29uZmlnLmlzTXVsdGlEcmF3RW5hYmxlZCAmJlxuICAgICAgUmVuZGVyQmFja2VuZC5pc1dlYkdMMkJhY2tlbmQoZW5naW5lLmVuZ2luZVN0YXRlLmN1cnJlbnRSZW5kZXJCYWNrZW5kKVxuICAgICkge1xuICAgICAgY29uc3Qgb3BhcXVlQ291bnQgPSBfbGFzdE9wYXF1ZUluZGV4ICsgMTtcbiAgICAgIGNvbnN0IGtleWVkID0gc2NyYXRjaC5rZXllZFByaW1pdGl2ZXM7XG4gICAgICBpZiAoa2V5ZWQubGVuZ3RoIDwgb3BhcXVlQ291bnQpIHtcbiAgICAgICAgZm9yIChsZXQgaSA9IGtleWVkLmxlbmd0aDsgaSA8IG9wYXF1ZUNvdW50OyBpKyspIHtcbiAgICAgICAgICBrZXllZC5wdXNoKHsgcHJpbWl0aXZlOiBudWxsLCBrZXlJZDogMCwgaW5kZXg6IDAgfSk7XG4gICAgICAgIH1cbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGtleWVkLmxlbmd0aCA9IG9wYXF1ZUNvdW50O1xuICAgICAgfVxuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBvcGFxdWVDb3VudDsgaSsrKSB7XG4gICAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IHByaW1pdGl2ZXNbaV07XG4gICAgICAgIGNvbnN0IG1hdGVyaWFsID0gcmVuZGVyUGFzcy5nZXRBcHByb3ByaWF0ZU1hdGVyaWFsKHByaW1pdGl2ZSk7XG4gICAgICAgIGNvbnN0IGVudHJ5ID0ga2V5ZWRbaV07XG4gICAgICAgIGVudHJ5LnByaW1pdGl2ZSA9IHByaW1pdGl2ZTtcbiAgICAgICAgZW50cnkuaW5kZXggPSBpO1xuICAgICAgICBlbnRyeS5rZXlJZCA9XG4gICAgICAgICAgZ2V0TXVsdGlEcmF3U3RhdGVLZXlJZChwcmltaXRpdmUsIG1hdGVyaWFsLCBnZXRQcmltaXRpdmVNZXNoUmVuZGVyZXJGaW5nZXJQcmludElkKHByaW1pdGl2ZSkpID8/XG4gICAgICAgICAgLShtYXRlcmlhbC5tYXRlcmlhbFVJRCArIDEpO1xuICAgICAgfVxuICAgICAga2V5ZWQuc29ydCgoYSwgYikgPT4gYS5rZXlJZCAtIGIua2V5SWQgfHwgYS5pbmRleCAtIGIuaW5kZXgpO1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBvcGFxdWVDb3VudDsgaSsrKSB7XG4gICAgICAgIHByaW1pdGl2ZXNbaV0gPSBrZXllZFtpXS5wcmltaXRpdmUhO1xuICAgICAgfVxuICAgIH1cblxuICAgIGNvbnN0IHByaW1pdGl2ZVVpZHMgPSBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19jcmVhdGVQcmltaXRpdmVVaWRzKHByaW1pdGl2ZXMpO1xuXG4gICAgbGV0IHJlc3VsdENoYW5nZWQgPSBmYWxzZTtcbiAgICBpZiAoX2xhc3RPcGFxdWVJbmRleCAhPT0gcmVuZGVyUGFzcy5fbGFzdE9wYXF1ZUluZGV4KSB7XG4gICAgICByZW5kZXJQYXNzLl9sYXN0T3BhcXVlSW5kZXggPSBfbGFzdE9wYXF1ZUluZGV4O1xuICAgICAgcmVzdWx0Q2hhbmdlZCB8fD0gdHJ1ZTtcbiAgICB9XG4gICAgaWYgKF9sYXN0VHJhbnNsdWNlbnRJbmRleCAhPT0gcmVuZGVyUGFzcy5fbGFzdFRyYW5zbHVjZW50SW5kZXgpIHtcbiAgICAgIHJlbmRlclBhc3MuX2xhc3RUcmFuc2x1Y2VudEluZGV4ID0gX2xhc3RUcmFuc2x1Y2VudEluZGV4O1xuICAgICAgcmVzdWx0Q2hhbmdlZCB8fD0gdHJ1ZTtcbiAgICB9XG4gICAgaWYgKF9sYXN0QmxlbmRXaXRoWldyaXRlSW5kZXggIT09IHJlbmRlclBhc3MuX2xhc3RCbGVuZFdpdGhaV3JpdGVJbmRleCkge1xuICAgICAgcmVuZGVyUGFzcy5fbGFzdEJsZW5kV2l0aFpXcml0ZUluZGV4ID0gX2xhc3RCbGVuZFdpdGhaV3JpdGVJbmRleDtcbiAgICAgIHJlc3VsdENoYW5nZWQgfHw9IHRydWU7XG4gICAgfVxuICAgIGlmIChfbGFzdEJsZW5kV2l0aG91dFpXcml0ZUluZGV4ICE9PSByZW5kZXJQYXNzLl9sYXN0QmxlbmRXaXRob3V0WldyaXRlSW5kZXgpIHtcbiAgICAgIHJlbmRlclBhc3MuX2xhc3RCbGVuZFdpdGhvdXRaV3JpdGVJbmRleCA9IF9sYXN0QmxlbmRXaXRob3V0WldyaXRlSW5kZXg7XG4gICAgICByZXN1bHRDaGFuZ2VkIHx8PSB0cnVlO1xuICAgIH1cblxuICAgIGlmIChwcmltaXRpdmVVaWRzLmxlbmd0aCAhPT0gcmVuZGVyUGFzcy5fbGFzdFByaW1pdGl2ZVVpZHMubGVuZ3RoKSB7XG4gICAgICByZXN1bHRDaGFuZ2VkIHx8PSB0cnVlO1xuICAgIH0gZWxzZSB7XG4gICAgICAvLyBDaGVjayBpZiBhIHByaW1pdGl2ZSBvciB0aGUgb3JkZXIgb2YgdGhlIHByaW1pdGl2ZXMgaGFzIGNoYW5nZWQuIEFsbCB0aGUgcmFuZ2VzIGFyZSBjb21wYXJlZDogdGhlIGN1bGxpbmdcbiAgICAgIC8vIGNhbiByZXBsYWNlIGFuIG9wYXF1ZSBwcmltaXRpdmUgd2l0aCBhbm90aGVyIG9uZSB3aGlsZSB0aGUgY291bnRzIHN0YXkgdGhlIHNhbWUsIGFuZCB0aGUgV2ViR1BVIHJlbmRlclxuICAgICAgLy8gYnVuZGxlcyBtdXN0IHRoZW4gYmUgcmUtcmVjb3JkZWQuXG4gICAgICBjb25zdCBsYXN0UHJpbWl0aXZlVWlkcyA9IHJlbmRlclBhc3MuX2xhc3RQcmltaXRpdmVVaWRzO1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBwcmltaXRpdmVVaWRzLmxlbmd0aDsgaSsrKSB7XG4gICAgICAgIGlmIChwcmltaXRpdmVVaWRzW2ldICE9PSBsYXN0UHJpbWl0aXZlVWlkc1tpXSkge1xuICAgICAgICAgIHJlc3VsdENoYW5nZWQgfHw9IHRydWU7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgcmVuZGVyUGFzcy5faXNDaGFuZ2VkU29ydFJlbmRlclJlc3VsdCA9IHJlc3VsdENoYW5nZWQ7XG5cbiAgICByZW5kZXJQYXNzLl9sYXN0UHJpbWl0aXZlVWlkcyA9IHByaW1pdGl2ZVVpZHM7XG4gICAgLy8gVGhlIHNjcmF0Y2ggYXJyYXkgaXMgb25seSByZWZpbGxlZCBieSB0aGUgbmV4dCBzb3J0LCB3aGljaCBhbHNvIHJlcGxhY2VzXG4gICAgLy8gYF9sYXN0UHJpbWl0aXZlVWlkc2AsIHNvIHRoZSBwYWlyIHN0YXlzIGNvbnNpc3RlbnQgZm9yIHRoZSByZW5kZXIgc3RyYXRlZ2llcy5cbiAgICByZW5kZXJQYXNzLl9sYXN0UHJpbWl0aXZlcyA9IHByaW1pdGl2ZXM7XG5cbiAgICByZW5kZXJQYXNzLl9sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gVHJhbnNmb3JtQ29tcG9uZW50LmdldFVwZGF0ZUNvdW50KGVuZ2luZSk7XG4gICAgcmVuZGVyUGFzcy5fbGFzdENhbWVyYUNvbnRyb2xsZXJDb21wb25lbnRzVXBkYXRlQ291bnQgPSBfZ2V0Q2FtZXJhQ29udHJvbGxlclVwZGF0ZUNvdW50KGVuZ2luZSk7XG4gICAgcmVuZGVyUGFzcy5fbGFzdFNjZW5lR3JhcGhDb21wb25lbnRzVXBkYXRlQ291bnQgPSBTY2VuZUdyYXBoQ29tcG9uZW50LmdldFVwZGF0ZUNvdW50KGVuZ2luZSk7XG4gICAgcmVuZGVyUGFzcy5fbGFzdE11bHRpRHJhd0dyb3VwVmVyc2lvbiA9IG11bHRpRHJhd0dyb3VwVmVyc2lvbjtcbiAgICBpZiAocmVzdWx0Q2hhbmdlZCkge1xuICAgICAgcmVuZGVyUGFzcy5fcmVuZGVyZWRTb21ldGhpbmdCZWZvcmUgPSB0cnVlO1xuICAgIH1cblxuICAgIHJldHVybiBwcmltaXRpdmVVaWRzO1xuICB9XG5cbiAgLyoqXG4gICAqIFBlcmZvcm1zIGZydXN0dW0gY3VsbGluZyBvbiBtZXNoIGNvbXBvbmVudHMgdXNpbmcgdGhlIGNhbWVyYSdzIHZpZXcgZnJ1c3R1bS5cbiAgICogRmlsdGVycyBvdXQgbWVzaCBjb21wb25lbnRzIHRoYXQgYXJlIG5vdCB2aXNpYmxlIGZyb20gdGhlIGNhbWVyYSdzIHBlcnNwZWN0aXZlLlxuICAgKiBAcGFyYW0gY2FtZXJhQ29tcG9uZW50IC0gVGhlIGNhbWVyYSBjb21wb25lbnQgdXNlZCBmb3IgZnJ1c3R1bSBjdWxsaW5nXG4gICAqIEBwYXJhbSBtZXNoQ29tcG9uZW50cyAtIEFycmF5IG9mIG1lc2ggY29tcG9uZW50cyB0byBiZSBjdWxsZWRcbiAgICogQHBhcmFtIG91dFByaW1pdGl2ZXMgLSBSZXVzYWJsZSBvdXRwdXQgYXJyYXkuIEl0IGlzIGNsZWFyZWQgYW5kIGZpbGxlZCB3aXRoIHRoZSBwcmltaXRpdmVzIHRoYXQgcGFzc2VkIGN1bGxpbmdcbiAgICogQHBhcmFtIHNjcmF0Y2ggLSBUaGUgc2NyYXRjaCBvZiB0aGUgcmVuZGVyIHBhc3MuIFRoZSBlbnRpdGllcyBjdWxsZWQgaW4gdGhpcyBwYXNzIGFyZSBzdGFtcGVkIGludG8gaXRcbiAgICogICAgICAgICAgICAgICAgICBzbyB0aGF0IGluc3RhbmNlZCBkcmF3IGNhbGxzIGNhbiBza2lwIHRoZWlyIGluc3RhbmNlc1xuICAgKiBAcGFyYW0gaXNHcHVDdWxsaW5nQWN0aXZlIC0gV2hldGhlciB0aGUgcmVuZGVyIHBhc3MgY3VsbHMgb24gdGhlIEdQVSAoc2VlIGBfaXNHcHVDdWxsaW5nQWN0aXZlYCkuIFRoZSBwcmltaXRpdmVzXG4gICAqICAgICAgICAgICAgICAgICAgb2YgdGhlIG1lc2hlcyBjdWxsZWQgb24gdGhlIEdQVSBhcmUga2VwdCByZWdhcmRsZXNzIG9mIHRoZWlyIHZpc2liaWxpdHksIHNvIHRoYXQgdGhlIHJlbmRlclxuICAgKiAgICAgICAgICAgICAgICAgIGxpc3QgKGFuZCB0aGUgV2ViR1BVIHJlbmRlciBidW5kbGVzKSBkb2VzIG5vdCBjaGFuZ2Ugd2hlbiB0aGUgY2FtZXJhIG1vdmVzXG4gICAqIEByZXR1cm5zIFRoZSBgb3V0UHJpbWl0aXZlc2AgYXJyYXkgKHNhbWUgcmVmZXJlbmNlKSBmb3IgY29udmVuaWVuY2VcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fY3VsbGluZ1dpdGhWaWV3RnJ1c3R1bShcbiAgICBjYW1lcmFDb21wb25lbnQ6IENhbWVyYUNvbXBvbmVudCxcbiAgICBtZXNoQ29tcG9uZW50czogTWVzaENvbXBvbmVudFtdLFxuICAgIG91dFByaW1pdGl2ZXM6IFByaW1pdGl2ZVtdLFxuICAgIHNjcmF0Y2g6IE1lc2hSZW5kZXJlclNvcnRTY3JhdGNoLFxuICAgIGlzR3B1Q3VsbGluZ0FjdGl2ZTogYm9vbGVhblxuICApOiBQcmltaXRpdmVbXSB7XG4gICAgb3V0UHJpbWl0aXZlcy5sZW5ndGggPSAwO1xuXG4gICAgbGV0IGN1bGxUaWNrID0gc2NyYXRjaC5jdWxsVGljayArIDE7XG4gICAgaWYgKGN1bGxUaWNrID09PSAweGZmZmZmZmZmKSB7XG4gICAgICAvLyBXcmFwIGFyb3VuZDogY2xlYXIgdGhlIHN0YW1wcyBzbyB0aGF0IG9sZCB2YWx1ZXMgY2Fubm90IGJlIG1pc3Rha2VuIGZvciB0aGUgY3VycmVudCB0aWNrLlxuICAgICAgc2NyYXRjaC5jdWxsZWRFbnRpdHlTdGFtcC5maWxsKDApO1xuICAgICAgc2NyYXRjaC5oYW5kbGVkRW50aXR5U3RhbXAuZmlsbCgwKTtcbiAgICAgIHNjcmF0Y2gubWVzaEN1bGxUaWNrID0gbmV3IFdlYWtNYXAoKTtcbiAgICAgIHNjcmF0Y2gubWVzaEFwcGVuZFRpY2sgPSBuZXcgV2Vha01hcCgpO1xuICAgICAgY3VsbFRpY2sgPSAxO1xuICAgIH1cbiAgICBzY3JhdGNoLmN1bGxUaWNrID0gY3VsbFRpY2s7XG4gICAgc2NyYXRjaC5jdWxsZWRFbnRpdHlDb3VudCA9IDA7XG4gICAgY29uc3QgY3VsbGVkSW5zdGFuY2VkTWVzaENvbXBvbmVudHMgPSBzY3JhdGNoLmN1bGxlZEluc3RhbmNlZE1lc2hDb21wb25lbnRzO1xuICAgIGN1bGxlZEluc3RhbmNlZE1lc2hDb21wb25lbnRzLmxlbmd0aCA9IDA7XG4gICAgc2NyYXRjaC5jdWxsaW5nSWQgPSArK01lc2hSZW5kZXJlckNvbXBvbmVudC5fX2N1bGxpbmdJZENvdW50ZXI7XG5cbiAgICAvLyBBIHNpbmdsZSBwYXNzIG92ZXIgdGhlIG1lc2ggY29tcG9uZW50czogY3VsbCwgdXBkYXRlIHZpc2liaWxpdHkgZmxhZ3MgYW5kXG4gICAgLy8gY29sbGVjdCBwcmltaXRpdmVzLiBUaGUgcHJldmlvdXMgaW1wbGVtZW50YXRpb24gYWxsb2NhdGVkIGEgZmlsdGVyZWQgYXJyYXlcbiAgICAvLyBhbmQgYW4gaW5uZXIgY2xvc3VyZSBwZXIgY2FsbC5cbiAgICBjb25zdCBpc0ZydXN0dW1DdWxsaW5nRW5hYmxlZCA9IGNhbWVyYUNvbXBvbmVudCAhPSBudWxsICYmIE1lc2hSZW5kZXJlckNvbXBvbmVudC5faXNGcnVzdHVtQ3VsbGluZ0VuYWJsZWQ7XG4gICAgbGV0IGZydXN0dW06IENhbWVyYUNvbXBvbmVudFsnZnJ1c3R1bSddIHwgdW5kZWZpbmVkO1xuICAgIGlmIChpc0ZydXN0dW1DdWxsaW5nRW5hYmxlZCkge1xuICAgICAgY2FtZXJhQ29tcG9uZW50LnVwZGF0ZUZydXN0dW0oKTtcbiAgICAgIGZydXN0dW0gPSBjYW1lcmFDb21wb25lbnQuZnJ1c3R1bTtcbiAgICB9XG5cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IG1lc2hDb21wb25lbnRzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBtZXNoQ29tcG9uZW50ID0gbWVzaENvbXBvbmVudHNbaV07XG4gICAgICBpZiAoIW1lc2hDb21wb25lbnQuX2lzQWxpdmUpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICAvLyBBIHJlbmRlciBwYXNzIGtlZXBzIGl0cyBtZXNoIGNvbXBvbmVudHMgdW50aWwgaXQgaXMgcmVidWlsdCwgc28gdGhlIGVudGl0eSBvZiBhIGNvbXBvbmVudCBjYW5cbiAgICAgIC8vIGFscmVhZHkgYmUgZ29uZSBmcm9tIHRoZSBFbnRpdHlSZXBvc2l0b3J5IHdoZW4gYSBnaXptbyBlbnRpdHkgaXMgZGVsZXRlZC5cbiAgICAgIGNvbnN0IGVudGl0eSA9IG1lc2hDb21wb25lbnQuZW50aXR5O1xuICAgICAgaWYgKGVudGl0eSA9PSBudWxsKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3Qgc2NlbmVHcmFwaCA9IGVudGl0eS5nZXRTY2VuZUdyYXBoKCk7XG4gICAgICBzY3JhdGNoLmhhbmRsZWRFbnRpdHlTdGFtcCA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX3N0YW1wRW50aXR5KFxuICAgICAgICBzY3JhdGNoLmhhbmRsZWRFbnRpdHlTdGFtcCxcbiAgICAgICAgbWVzaENvbXBvbmVudC5lbnRpdHlVSUQsXG4gICAgICAgIGN1bGxUaWNrXG4gICAgICApO1xuICAgICAgaWYgKGlzR3B1Q3VsbGluZ0FjdGl2ZSAmJiBtZXNoQ29tcG9uZW50Lm1lc2g/Ll9pc0dwdUN1bGxhYmxlID09PSB0cnVlKSB7XG4gICAgICAgIC8vIEN1bGxlZCBwZXIgaW5zdGFuY2Ugb24gdGhlIEdQVSwgaW5jbHVkaW5nIHRoZSB2aXNpYmlsaXR5IGZsYWcgKFdlYkdwdUdwdUN1bGxpbmcpLlxuICAgICAgICBzY2VuZUdyYXBoLl9pc0N1bGxlZCA9IGZhbHNlO1xuICAgICAgICBjb25zdCBza2VsZXRhbCA9IG1lc2hDb21wb25lbnQuZW50aXR5LnRyeVRvR2V0U2tlbGV0YWwoKTtcbiAgICAgICAgaWYgKHNrZWxldGFsICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgICAvLyBUaGUgam9pbnRzIG9mIGEgc2tlbGV0b24gb3V0c2lkZSBvZiB0aGUgdmlldyBhcmUgbm90IHVwZGF0ZWQgKFNrZWxldGFsQ29tcG9uZW50LiRsb2dpYykuIFRoaXMga2VlcHMgdGhlXG4gICAgICAgICAgLy8gYXBwcm94aW1hdGUgdGVzdCBvZiB0aGUgQ1BVIGN1bGxpbmcgZm9yIGl0OyB0aGUgR1BVIGN1bGxpbmcgZGVjaWRlcyBmcm9tIHRoZSBkZWZvcm1lZCBib3VuZGluZyBib3ggd2hldGhlclxuICAgICAgICAgIC8vIHRoZSBtZXNoIGlzIGRyYXduLlxuICAgICAgICAgIGxldCB2aXNpYmxlID0gc2NlbmVHcmFwaC5pc1Zpc2libGU7XG4gICAgICAgICAgaWYgKHZpc2libGUgJiYgZnJ1c3R1bSAhPSBudWxsICYmIG1lc2hDb21wb25lbnQuZW50aXR5LmdldFRhZ1ZhbHVlKCd0eXBlJykgIT09ICdiYWNrZ3JvdW5kLWFzc2V0cycpIHtcbiAgICAgICAgICAgIHZpc2libGUgPSBmcnVzdHVtLmN1bGxpbmcobWVzaENvbXBvbmVudCk7XG4gICAgICAgICAgfVxuICAgICAgICAgIHNrZWxldGFsLl9pc0N1bGxlZCA9ICF2aXNpYmxlO1xuICAgICAgICB9XG4gICAgICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2FwcGVuZFByaW1pdGl2ZXNPZk1lc2hDb21wb25lbnQobWVzaENvbXBvbmVudCwgY2FtZXJhQ29tcG9uZW50LCBvdXRQcmltaXRpdmVzKTtcbiAgICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fbWFya01lc2hBcHBlbmRlZChtZXNoQ29tcG9uZW50LCBzY3JhdGNoLCBjdWxsVGljayk7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgaWYgKCFzY2VuZUdyYXBoLmlzVmlzaWJsZSkge1xuICAgICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19zdGFtcEN1bGxlZEVudGl0eShzY3JhdGNoLCBtZXNoQ29tcG9uZW50LmVudGl0eVVJRCwgY3VsbFRpY2spO1xuICAgICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19kZWZlckN1bGxlZEluc3RhbmNlZE1lc2gobWVzaENvbXBvbmVudCwgc2NyYXRjaCk7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuXG4gICAgICBpZiAoZnJ1c3R1bSAhPSBudWxsKSB7XG4gICAgICAgIGNvbnN0IGlzQmFja2dyb3VuZEFzc2V0ID0gbWVzaENvbXBvbmVudC5lbnRpdHkuZ2V0VGFnVmFsdWUoJ3R5cGUnKSA9PT0gJ2JhY2tncm91bmQtYXNzZXRzJztcbiAgICAgICAgY29uc3QgdmlzaWJsZSA9IGlzQmFja2dyb3VuZEFzc2V0ID8gdHJ1ZSA6IGZydXN0dW0uY3VsbGluZyhtZXNoQ29tcG9uZW50KTtcbiAgICAgICAgc2NlbmVHcmFwaC5faXNDdWxsZWQgPSAhdmlzaWJsZTtcbiAgICAgICAgY29uc3Qgc2tlbGV0YWwgPSBtZXNoQ29tcG9uZW50LmVudGl0eS50cnlUb0dldFNrZWxldGFsKCk7XG4gICAgICAgIGlmIChza2VsZXRhbCAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgICAgc2tlbGV0YWwuX2lzQ3VsbGVkID0gIXZpc2libGU7XG4gICAgICAgIH1cbiAgICAgICAgaWYgKCF2aXNpYmxlKSB7XG4gICAgICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fc3RhbXBDdWxsZWRFbnRpdHkoc2NyYXRjaCwgbWVzaENvbXBvbmVudC5lbnRpdHlVSUQsIGN1bGxUaWNrKTtcbiAgICAgICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19kZWZlckN1bGxlZEluc3RhbmNlZE1lc2gobWVzaENvbXBvbmVudCwgc2NyYXRjaCk7XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fYXBwZW5kUHJpbWl0aXZlc09mTWVzaENvbXBvbmVudChtZXNoQ29tcG9uZW50LCBjYW1lcmFDb21wb25lbnQsIG91dFByaW1pdGl2ZXMpO1xuICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fbWFya01lc2hBcHBlbmRlZChtZXNoQ29tcG9uZW50LCBzY3JhdGNoLCBjdWxsVGljayk7XG4gICAgfVxuXG4gICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fY3VsbFNpYmxpbmdJbnN0YW5jZXMobWVzaENvbXBvbmVudHMsIGZydXN0dW0sIHNjcmF0Y2gsIGN1bGxUaWNrLCBpc0dwdUN1bGxpbmdBY3RpdmUpO1xuICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2FwcGVuZFByaW1pdGl2ZXNPZkN1bGxlZEluc3RhbmNlZE1lc2hlcyhjYW1lcmFDb21wb25lbnQsIG91dFByaW1pdGl2ZXMsIHNjcmF0Y2gsIGN1bGxUaWNrKTtcblxuICAgIHJldHVybiBvdXRQcmltaXRpdmVzO1xuICB9XG5cbiAgLyoqXG4gICAqIEN1bGxzIHRoZSBpbnN0YW5jZXMgdGhhdCBzaGFyZSBhIG1lc2ggd2l0aCB0aGUgbWVzaCBjb21wb25lbnRzIG9mIHRoZSByZW5kZXIgcGFzcyBidXQgYXJlIG5vdFxuICAgKiByZWdpc3RlcmVkIGluIHRoZSByZW5kZXIgcGFzcyB0aGVtc2VsdmVzLlxuICAgKlxuICAgKiBJbnN0YW5jZWQgZHJhdyBjYWxscyByZW5kZXIgZXZlcnkgZW50aXR5IHNoYXJpbmcgYSBtZXNoLiBGb3IgZXhhbXBsZSwgdGhlIFZSTSBvdXRsaW5lIHBhc3Mgb25seSBob2xkc1xuICAgKiB0aGUgb3JpZ2luYWwgbW9kZWwsIHdoaWxlIGl0cyBzaGFsbG93IGNvcGllcyBhcmUgZHJhd24gdGhyb3VnaCBpbnN0YW5jaW5nLiBTdWNoIHNpYmxpbmcgaW5zdGFuY2VzIGFyZVxuICAgKiBjdWxsZWQgd2l0aCB0aGUgY2FtZXJhIG9mIHRoaXMgcmVuZGVyIHBhc3MgYXMgd2VsbCwgb25jZSBwZXIgbWVzaC4gVGhlaXIgdmlzaWJpbGl0eSBmbGFncyBhcmUgbGVmdFxuICAgKiB1bnRvdWNoZWQgYmVjYXVzZSB0aGV5IGJlbG9uZyB0byB0aGUgcmVuZGVyIHBhc3NlcyB0aGUgZW50aXRpZXMgYXJlIHJlZ2lzdGVyZWQgaW4uXG4gICAqXG4gICAqIFRoZSBtZXNoZXMgY3VsbGVkIG9uIHRoZSBHUFUgKGBpc0dwdUN1bGxpbmdBY3RpdmVgIGFuZCBgTWVzaC5faXNHcHVDdWxsYWJsZWApIGFyZSBza2lwcGVkOiB0aGVpciBpbnN0YW5jZXMsXG4gICAqIHNpYmxpbmdzIGluY2x1ZGVkLCBhcmUgY3VsbGVkIHBlciBpbnN0YW5jZSBieSB0aGUgY3VsbGluZyBjb21wdXRlIHBhc3MsIHNvIHRlc3RpbmcgdGhlbSBoZXJlIHdvdWxkIG9ubHkgY29zdFxuICAgKiBDUFUgdGltZS5cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fY3VsbFNpYmxpbmdJbnN0YW5jZXMoXG4gICAgbWVzaENvbXBvbmVudHM6IE1lc2hDb21wb25lbnRbXSxcbiAgICBmcnVzdHVtOiBDYW1lcmFDb21wb25lbnRbJ2ZydXN0dW0nXSB8IHVuZGVmaW5lZCxcbiAgICBzY3JhdGNoOiBNZXNoUmVuZGVyZXJTb3J0U2NyYXRjaCxcbiAgICBjdWxsVGljazogbnVtYmVyLFxuICAgIGlzR3B1Q3VsbGluZ0FjdGl2ZTogYm9vbGVhblxuICApIHtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IG1lc2hDb21wb25lbnRzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBtZXNoQ29tcG9uZW50ID0gbWVzaENvbXBvbmVudHNbaV07XG4gICAgICBpZiAoIW1lc2hDb21wb25lbnQuX2lzQWxpdmUpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBtZXNoID0gbWVzaENvbXBvbmVudC5tZXNoO1xuICAgICAgaWYgKG1lc2ggPT09IHVuZGVmaW5lZCkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGlmIChpc0dwdUN1bGxpbmdBY3RpdmUgJiYgbWVzaC5faXNHcHVDdWxsYWJsZSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IHNpYmxpbmdzID0gbWVzaC5tZXNoRW50aXRpZXNJbm5lcjtcbiAgICAgIGlmIChzaWJsaW5ncy5sZW5ndGggPD0gMSB8fCBzY3JhdGNoLm1lc2hDdWxsVGljay5nZXQobWVzaCkgPT09IGN1bGxUaWNrKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgc2NyYXRjaC5tZXNoQ3VsbFRpY2suc2V0KG1lc2gsIGN1bGxUaWNrKTtcblxuICAgICAgZm9yIChsZXQgaiA9IDA7IGogPCBzaWJsaW5ncy5sZW5ndGg7IGorKykge1xuICAgICAgICBjb25zdCBzaWJsaW5nID0gc2libGluZ3Nbal07XG4gICAgICAgIGNvbnN0IGVudGl0eVVJRCA9IHNpYmxpbmcuZW50aXR5VUlEO1xuICAgICAgICBpZiAoZW50aXR5VUlEIDwgc2NyYXRjaC5oYW5kbGVkRW50aXR5U3RhbXAubGVuZ3RoICYmIHNjcmF0Y2guaGFuZGxlZEVudGl0eVN0YW1wW2VudGl0eVVJRF0gPT09IGN1bGxUaWNrKSB7XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cbiAgICAgICAgbGV0IHZpc2libGUgPSBzaWJsaW5nLmdldFNjZW5lR3JhcGgoKS5pc1Zpc2libGU7XG4gICAgICAgIGlmICh2aXNpYmxlICYmIGZydXN0dW0gIT0gbnVsbCAmJiBzaWJsaW5nLmdldFRhZ1ZhbHVlKCd0eXBlJykgIT09ICdiYWNrZ3JvdW5kLWFzc2V0cycpIHtcbiAgICAgICAgICB2aXNpYmxlID0gZnJ1c3R1bS5jdWxsaW5nKHNpYmxpbmcuZ2V0TWVzaCgpKTtcbiAgICAgICAgfVxuICAgICAgICBpZiAoIXZpc2libGUpIHtcbiAgICAgICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19zdGFtcEN1bGxlZEVudGl0eShzY3JhdGNoLCBlbnRpdHlVSUQsIGN1bGxUaWNrKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBSZW1lbWJlcnMgYSBjdWxsZWQgbWVzaCBjb21wb25lbnQgd2hvc2UgbWVzaCBpcyBzaGFyZWQgYnkgb3RoZXIgaW5zdGFuY2VzOiBhbiBpbnN0YW5jZWQgZHJhdyBjYWxsIHJlbmRlcnNcbiAgICogZXZlcnkgaW5zdGFuY2Ugb2YgdGhlIG1lc2gsIHNvIHRoZSBtZXNoIG11c3Qgc3RpbGwgYmUgZHJhd24gd2hlbiBhbm90aGVyIGluc3RhbmNlIGlzIHZpc2libGUuXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2RlZmVyQ3VsbGVkSW5zdGFuY2VkTWVzaChtZXNoQ29tcG9uZW50OiBNZXNoQ29tcG9uZW50LCBzY3JhdGNoOiBNZXNoUmVuZGVyZXJTb3J0U2NyYXRjaCkge1xuICAgIGNvbnN0IG1lc2ggPSBtZXNoQ29tcG9uZW50Lm1lc2g7XG4gICAgaWYgKG1lc2ggIT09IHVuZGVmaW5lZCAmJiBtZXNoLm1lc2hFbnRpdGllc0lubmVyLmxlbmd0aCA+IDEpIHtcbiAgICAgIHNjcmF0Y2guY3VsbGVkSW5zdGFuY2VkTWVzaENvbXBvbmVudHMucHVzaChtZXNoQ29tcG9uZW50KTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX21hcmtNZXNoQXBwZW5kZWQobWVzaENvbXBvbmVudDogTWVzaENvbXBvbmVudCwgc2NyYXRjaDogTWVzaFJlbmRlcmVyU29ydFNjcmF0Y2gsIGN1bGxUaWNrOiBudW1iZXIpIHtcbiAgICBjb25zdCBtZXNoID0gbWVzaENvbXBvbmVudC5tZXNoO1xuICAgIGlmIChtZXNoICE9PSB1bmRlZmluZWQpIHtcbiAgICAgIHNjcmF0Y2gubWVzaEFwcGVuZFRpY2suc2V0KG1lc2gsIGN1bGxUaWNrKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQXBwZW5kcyB0aGUgcHJpbWl0aXZlcyBvZiB0aGUgaW5zdGFuY2VkIG1lc2hlcyB3aG9zZSByZWdpc3RlcmVkIGluc3RhbmNlcyB3ZXJlIGFsbCBjdWxsZWQgYnV0IHdoaWNoIGhhdmVcbiAgICogYW5vdGhlciBpbnN0YW5jZSB0aGF0IHdhcyBub3QgY3VsbGVkLlxuICAgKlxuICAgKiBUaGUgY3VsbGluZyBpcyBkZWNpZGVkIHBlciBlbnRpdHkgcmVnaXN0ZXJlZCBpbiB0aGUgcmVuZGVyIHBhc3MsIHdoaWxlIGFuIGluc3RhbmNlZCBkcmF3IGNhbGwgcmVuZGVycyBldmVyeVxuICAgKiBlbnRpdHkgc2hhcmluZyB0aGUgbWVzaCAoZS5nLiBhIHRlbXBsYXRlIGVudGl0eSByZWdpc3RlcmVkIGluIHRoZSByZW5kZXIgcGFzcyBhbmQgaXRzIHNoYWxsb3cgY29waWVzKS4gRHJvcHBpbmdcbiAgICogdGhlIG1lc2ggYmVjYXVzZSBpdHMgcmVnaXN0ZXJlZCBlbnRpdHkgaXMgb3V0c2lkZSBvZiB0aGUgdmlldyB3b3VsZCBhbHNvIGRyb3AgaXRzIHZpc2libGUgY29waWVzLiBUaGUgY3VsbGVkXG4gICAqIGVudGl0aWVzIHN0YXkgc3RhbXBlZCBpbiBgY3VsbGVkRW50aXR5U3RhbXBgLCBzbyB0aGUgcGVyLWluc3RhbmNlIGN1bGxpbmcgb2YgdGhlIFdlYkdMIHN0cmF0ZWd5IGRvZXMgbm90IGRyYXdcbiAgICogdGhlbTsgdGhlIFdlYkdQVSBzdHJhdGVneSB3aXRob3V0IEdQVSBjdWxsaW5nIGRyYXdzIGV2ZXJ5IGluc3RhbmNlICh0aGUgaGlkZGVuIG9uZXMgYXJlIGNvbGxhcHNlZCBieSB0aGUgdmVydGV4XG4gICAqIHNoYWRlciBhbmQgdGhlIGN1bGxlZCBvbmVzIGFyZSBvdXRzaWRlIG9mIHRoZSB2aWV3KS5cbiAgICpcbiAgICogTXVzdCBydW4gYWZ0ZXIgYF9fY3VsbFNpYmxpbmdJbnN0YW5jZXNgLCB3aGljaCBzdGFtcHMgdGhlIGN1bGxlZCBpbnN0YW5jZXMgdGhhdCBhcmUgbm90IHJlZ2lzdGVyZWQgaW4gdGhlIHBhc3MuXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2FwcGVuZFByaW1pdGl2ZXNPZkN1bGxlZEluc3RhbmNlZE1lc2hlcyhcbiAgICBjYW1lcmFDb21wb25lbnQ6IENhbWVyYUNvbXBvbmVudCxcbiAgICBvdXRQcmltaXRpdmVzOiBQcmltaXRpdmVbXSxcbiAgICBzY3JhdGNoOiBNZXNoUmVuZGVyZXJTb3J0U2NyYXRjaCxcbiAgICBjdWxsVGljazogbnVtYmVyXG4gICkge1xuICAgIGNvbnN0IG1lc2hDb21wb25lbnRzID0gc2NyYXRjaC5jdWxsZWRJbnN0YW5jZWRNZXNoQ29tcG9uZW50cztcbiAgICBjb25zdCBjdWxsZWRFbnRpdHlTdGFtcCA9IHNjcmF0Y2guY3VsbGVkRW50aXR5U3RhbXA7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBtZXNoQ29tcG9uZW50cy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgbWVzaENvbXBvbmVudCA9IG1lc2hDb21wb25lbnRzW2ldO1xuICAgICAgY29uc3QgbWVzaCA9IG1lc2hDb21wb25lbnQubWVzaDtcbiAgICAgIGlmIChtZXNoID09PSB1bmRlZmluZWQgfHwgc2NyYXRjaC5tZXNoQXBwZW5kVGljay5nZXQobWVzaCkgPT09IGN1bGxUaWNrKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgLy8gRGVjaWRlZCBvbmNlIHBlciBtZXNoLCB3aGV0aGVyIG9yIG5vdCBpdCBpcyBkcmF3bi5cbiAgICAgIHNjcmF0Y2gubWVzaEFwcGVuZFRpY2suc2V0KG1lc2gsIGN1bGxUaWNrKTtcbiAgICAgIGNvbnN0IGluc3RhbmNlcyA9IG1lc2gubWVzaEVudGl0aWVzSW5uZXI7XG4gICAgICBsZXQgaGFzVmlzaWJsZUluc3RhbmNlID0gZmFsc2U7XG4gICAgICBmb3IgKGxldCBqID0gMDsgaiA8IGluc3RhbmNlcy5sZW5ndGg7IGorKykge1xuICAgICAgICBjb25zdCBlbnRpdHlVSUQgPSBpbnN0YW5jZXNbal0uZW50aXR5VUlEO1xuICAgICAgICBpZiAoZW50aXR5VUlEID49IGN1bGxlZEVudGl0eVN0YW1wLmxlbmd0aCB8fCBjdWxsZWRFbnRpdHlTdGFtcFtlbnRpdHlVSURdICE9PSBjdWxsVGljaykge1xuICAgICAgICAgIGhhc1Zpc2libGVJbnN0YW5jZSA9IHRydWU7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGlmIChoYXNWaXNpYmxlSW5zdGFuY2UpIHtcbiAgICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fYXBwZW5kUHJpbWl0aXZlc09mTWVzaENvbXBvbmVudChtZXNoQ29tcG9uZW50LCBjYW1lcmFDb21wb25lbnQsIG91dFByaW1pdGl2ZXMpO1xuICAgICAgfVxuICAgIH1cbiAgICBtZXNoQ29tcG9uZW50cy5sZW5ndGggPSAwO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19zdGFtcEN1bGxlZEVudGl0eShzY3JhdGNoOiBNZXNoUmVuZGVyZXJTb3J0U2NyYXRjaCwgZW50aXR5VUlEOiBFbnRpdHlVSUQsIGN1bGxUaWNrOiBudW1iZXIpIHtcbiAgICBzY3JhdGNoLmN1bGxlZEVudGl0eVN0YW1wID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fc3RhbXBFbnRpdHkoc2NyYXRjaC5jdWxsZWRFbnRpdHlTdGFtcCwgZW50aXR5VUlELCBjdWxsVGljayk7XG4gICAgc2NyYXRjaC5jdWxsZWRFbnRpdHlDb3VudCsrO1xuICB9XG5cbiAgLyoqXG4gICAqIFdyaXRlcyBgY3VsbFRpY2tgIGludG8gYHN0YW1wW2VudGl0eVVJRF1gLCBncm93aW5nIHRoZSBhcnJheSB1cCB0byB0aGUgbGFyZ2VzdCBFbnRpdHlVSUQgc2VlbiBzbyBmYXIuXG4gICAqIEByZXR1cm5zIFRoZSBzdGFtcCBhcnJheSwgd2hpY2ggaXMgYSBuZXcgYXJyYXkgd2hlbiBpdCBoYXMgZ3Jvd25cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fc3RhbXBFbnRpdHkoc3RhbXA6IFVpbnQzMkFycmF5LCBlbnRpdHlVSUQ6IEVudGl0eVVJRCwgY3VsbFRpY2s6IG51bWJlcik6IFVpbnQzMkFycmF5IHtcbiAgICBsZXQgcmVzdWx0ID0gc3RhbXA7XG4gICAgaWYgKGVudGl0eVVJRCA+PSBzdGFtcC5sZW5ndGgpIHtcbiAgICAgIHJlc3VsdCA9IG5ldyBVaW50MzJBcnJheShNYXRoLm1heChlbnRpdHlVSUQgKyAxLCBzdGFtcC5sZW5ndGggKiAyLCA2NCkpO1xuICAgICAgcmVzdWx0LnNldChzdGFtcCk7XG4gICAgfVxuICAgIHJlc3VsdFtlbnRpdHlVSURdID0gY3VsbFRpY2s7XG4gICAgcmV0dXJuIHJlc3VsdDtcbiAgfVxuXG4gIC8qKlxuICAgKiBXaGV0aGVyIHRoZSBtZXNoZXMgb2YgYSByZW5kZXIgcGFzcyBhcmUgZnJ1c3R1bSBjdWxsZWQgb24gdGhlIEdQVSAoV2ViR1BVLCBgQ29uZmlnLmlzR3B1Q3VsbGluZ0VuYWJsZWRgKS5cbiAgICogVGhlIENQVSBjdWxsaW5nIGFuZCB0aGUgV2ViR1BVIGRyYXcgcmVjb3JkaW5nIGJvdGggdXNlIHRoaXMsIHNvIHRoYXQgYSBtZXNoIHRoZSBDUFUga2VlcHMgZm9yIHRoZSBHUFUgaXNcbiAgICogcmVjb3JkZWQgYXMgYSBjdWxsZWQgaW5kaXJlY3QgZHJhdy4gTWVzaGVzIHdob3NlIGBNZXNoLl9pc0dwdUN1bGxhYmxlYCBpcyBmYWxzZSBrZWVwIHRoZSBDUFUgY3VsbGluZy5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBzdGF0aWMgX2lzR3B1Q3VsbGluZ0FjdGl2ZShlbmdpbmU6IEVuZ2luZSwgcmVuZGVyUGFzczogUmVuZGVyUGFzcyk6IGJvb2xlYW4ge1xuICAgIGlmIChcbiAgICAgICFlbmdpbmUuY29uZmlnLmlzR3B1Q3VsbGluZ0VuYWJsZWQgfHxcbiAgICAgICFNZXNoUmVuZGVyZXJDb21wb25lbnQuX2lzRnJ1c3R1bUN1bGxpbmdFbmFibGVkIHx8XG4gICAgICAhUmVuZGVyQmFja2VuZC5pc1dlYkdwdUJhY2tlbmQoZW5naW5lLmVuZ2luZVN0YXRlLmN1cnJlbnRSZW5kZXJCYWNrZW5kKSB8fFxuICAgICAgcmVuZGVyUGFzcy5pc0J1ZmZlckxlc3NSZW5kZXJpbmdNb2RlKClcbiAgICApIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgLy8gQSBtdWx0aS12aWV3IGRyYXcgcmVuZGVycyBib3RoIGV5ZXMsIHdoaWNoIGhhdmUgZGlmZmVyZW50IGZydXN0YS5cbiAgICBjb25zdCB3ZWJ4clN5c3RlbSA9IGVuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ7XG4gICAgaWYgKHJlbmRlclBhc3MuaXNWclJlbmRlcmluZyAmJiB3ZWJ4clN5c3RlbT8uaXNXZWJYUk1vZGUgJiYgd2VieHJTeXN0ZW0uaXNNdWx0aVZpZXcoKSkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBsYXRlc3QgY3VsbGluZyByZXN1bHQgb2YgYSByZW5kZXIgcGFzcyBmb3IgcGVyLWluc3RhbmNlIGN1bGxpbmcgb2YgaW5zdGFuY2VkIGRyYXcgY2FsbHMuXG4gICAqIFRoZSByZXN1bHQgc3RheXMgdmFsaWQgd2hpbGUgYHNvcnRfJHJlbmRlcmAgcmV1c2VzIGl0cyBjYWNoZWQgcHJpbWl0aXZlIGxpc3QgZm9yIHRoZSByZW5kZXIgcGFzcy5cbiAgICogQHBhcmFtIHJlbmRlclBhc3MgLSBUaGUgcmVuZGVyIHBhc3NcbiAgICogQHJldHVybnMgVGhlIGN1bGxpbmcgc3RhdGUsIG9yIHVuZGVmaW5lZCBpZiBubyBjdWxsaW5nIGhhcyBydW4gZm9yIHRoZSByZW5kZXIgcGFzc1xuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHN0YXRpYyBfZ2V0SW5zdGFuY2VDdWxsaW5nU3RhdGUocmVuZGVyUGFzczogUmVuZGVyUGFzcyk6IEluc3RhbmNlQ3VsbGluZ1N0YXRlIHwgdW5kZWZpbmVkIHtcbiAgICBjb25zdCBzY3JhdGNoID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fc29ydFNjcmF0Y2hNYXAuZ2V0KHJlbmRlclBhc3MpO1xuICAgIGlmIChzY3JhdGNoID09PSB1bmRlZmluZWQgfHwgc2NyYXRjaC5jdWxsVGljayA9PT0gMCkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgcmV0dXJuIHNjcmF0Y2g7XG4gIH1cblxuICAvKipcbiAgICogQXBwZW5kcyB0aGUgcHJpbWl0aXZlcyBvZiBhIG1lc2ggY29tcG9uZW50IHRvIGBvdXRQcmltaXRpdmVzYCBhbmQgY29tcHV0ZXMgdGhlXG4gICAqIHZpZXcgZGVwdGggZm9yIGJsZW5kZWQgcHJpbWl0aXZlcy5cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fYXBwZW5kUHJpbWl0aXZlc09mTWVzaENvbXBvbmVudChcbiAgICBtZXNoQ29tcG9uZW50OiBNZXNoQ29tcG9uZW50LFxuICAgIGNhbWVyYUNvbXBvbmVudDogQ2FtZXJhQ29tcG9uZW50LFxuICAgIG91dFByaW1pdGl2ZXM6IFByaW1pdGl2ZVtdXG4gICkge1xuICAgIGNvbnN0IG1lc2ggPSBtZXNoQ29tcG9uZW50Lm1lc2g7XG4gICAgaWYgKG1lc2ggPT09IHVuZGVmaW5lZCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCBtZXNoUHJpbWl0aXZlcyA9IG1lc2gucHJpbWl0aXZlcztcbiAgICBjb25zdCBwcmltaXRpdmVDb3VudCA9IG1lc2hQcmltaXRpdmVzLmxlbmd0aDtcbiAgICBsZXQgaXNCbGVuZEV4aXN0ID0gZmFsc2U7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBwcmltaXRpdmVDb3VudDsgaSsrKSB7XG4gICAgICBjb25zdCBwcmltaXRpdmUgPSBtZXNoUHJpbWl0aXZlc1tpXTtcbiAgICAgIG91dFByaW1pdGl2ZXMucHVzaChwcmltaXRpdmUpO1xuICAgICAgaWYgKCFpc0JsZW5kRXhpc3QgJiYgaXNCbGVuZChwcmltaXRpdmUpKSB7XG4gICAgICAgIGlzQmxlbmRFeGlzdCA9IHRydWU7XG4gICAgICB9XG4gICAgfVxuICAgIGlmIChpc0JsZW5kRXhpc3QpIHtcbiAgICAgIGNvbnN0IHZpZXdEZXB0aCA9IG1lc2hDb21wb25lbnQuY2FsY1ZpZXdEZXB0aChjYW1lcmFDb21wb25lbnQpO1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBwcmltaXRpdmVDb3VudDsgaSsrKSB7XG4gICAgICAgIG1lc2hQcmltaXRpdmVzW2ldLl92aWV3RGVwdGggPSB2aWV3RGVwdGg7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFJlbW92ZXMgZHVwbGljYXRlZCBwcmltaXRpdmVzIGluIHBsYWNlIHdpdGhvdXQgYWxsb2NhdGluZyBhIGBTZXRgIG9yIGEgbmV3IGFycmF5LlxuICAgKiBBIHByaW1pdGl2ZSBVSUQgaXMgdW5pcXVlLCBzbyBhIHN0YW1wIGFycmF5IGluZGV4ZWQgYnkgdGhlIFVJRCBpcyBlbm91Z2ggdG8gZGV0ZWN0XG4gICAqIGR1cGxpY2F0ZXMuIGBwcmltaXRpdmVzLmxlbmd0aGAgaXMgdXBkYXRlZCB0byB0aGUgZGVkdXBsaWNhdGVkIGxlbmd0aC5cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fcmVtb3ZlRHVwbGljYXRlZFByaW1pdGl2ZXMocHJpbWl0aXZlczogUHJpbWl0aXZlW10sIHNjcmF0Y2g6IE1lc2hSZW5kZXJlclNvcnRTY3JhdGNoKSB7XG4gICAgY29uc3QgbGVuZ3RoID0gcHJpbWl0aXZlcy5sZW5ndGg7XG4gICAgaWYgKGxlbmd0aCA8PSAxKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgbGV0IHN0YW1wID0gc2NyYXRjaC5zdGFtcDtcbiAgICBsZXQgc3RhbXBUaWNrID0gc2NyYXRjaC5zdGFtcFRpY2sgKyAxO1xuICAgIGlmIChzdGFtcFRpY2sgPT09IDB4ZmZmZmZmZmYpIHtcbiAgICAgIC8vIFdyYXAgYXJvdW5kOiBjbGVhciB0aGUgc3RhbXBzIHNvIHRoYXQgb2xkIHZhbHVlcyBjYW5ub3QgYmUgbWlzdGFrZW4gZm9yIHRoZSBjdXJyZW50IHRpY2suXG4gICAgICBzdGFtcC5maWxsKDApO1xuICAgICAgc3RhbXBUaWNrID0gMTtcbiAgICB9XG4gICAgc2NyYXRjaC5zdGFtcFRpY2sgPSBzdGFtcFRpY2s7XG5cbiAgICBsZXQgdW5pcXVlTGVuZ3RoID0gMDtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBwcmltaXRpdmUgPSBwcmltaXRpdmVzW2ldO1xuICAgICAgY29uc3QgcHJpbWl0aXZlVWlkID0gcHJpbWl0aXZlLnByaW1pdGl2ZVVpZDtcbiAgICAgIGlmIChwcmltaXRpdmVVaWQgPCAwKSB7XG4gICAgICAgIHByaW1pdGl2ZXNbdW5pcXVlTGVuZ3RoKytdID0gcHJpbWl0aXZlO1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGlmIChwcmltaXRpdmVVaWQgPj0gc3RhbXAubGVuZ3RoKSB7XG4gICAgICAgIC8vIEdyb3cgdGhlIHN0YW1wIGFycmF5IHVwIHRvIHRoZSBsYXJnZXN0IHByaW1pdGl2ZSBVSUQgc2VlbiBzbyBmYXIuXG4gICAgICAgIGNvbnN0IG5ld1N0YW1wID0gbmV3IFVpbnQzMkFycmF5KE1hdGgubWF4KHByaW1pdGl2ZVVpZCArIDEsIHN0YW1wLmxlbmd0aCAqIDIsIDY0KSk7XG4gICAgICAgIG5ld1N0YW1wLnNldChzdGFtcCk7XG4gICAgICAgIHNjcmF0Y2guc3RhbXAgPSBuZXdTdGFtcDtcbiAgICAgICAgc3RhbXAgPSBuZXdTdGFtcDtcbiAgICAgIH1cbiAgICAgIGlmIChzdGFtcFtwcmltaXRpdmVVaWRdID09PSBzdGFtcFRpY2spIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBzdGFtcFtwcmltaXRpdmVVaWRdID0gc3RhbXBUaWNrO1xuICAgICAgcHJpbWl0aXZlc1t1bmlxdWVMZW5ndGgrK10gPSBwcmltaXRpdmU7XG4gICAgfVxuICAgIHByaW1pdGl2ZXMubGVuZ3RoID0gdW5pcXVlTGVuZ3RoO1xuICB9XG5cbiAgLyoqIFNvcnQgY29tcGFyYXRvciBzaGFyZWQgYnkgZXZlcnkgcmVuZGVyIHBhc3MgKGF2b2lkcyBhbGxvY2F0aW5nIGEgY2xvc3VyZSBwZXIgZnJhbWUpLiAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2NvbXBhcmVQcmltaXRpdmVzKGE6IFByaW1pdGl2ZSwgYjogUHJpbWl0aXZlKSB7XG4gICAgY29uc3QgZGVsdGEgPSBhLl9zb3J0a2V5IC0gYi5fc29ydGtleTtcbiAgICBpZiAoZGVsdGEgIT09IDApIHtcbiAgICAgIHJldHVybiBkZWx0YTtcbiAgICB9XG4gICAgcmV0dXJuIGEuX3ZpZXdEZXB0aCAtIGIuX3ZpZXdEZXB0aDtcbiAgfVxuXG4gIC8qKlxuICAgKiBCdWlsZHMgdGhlIHByaW1pdGl2ZSBVSUQgbGlzdCB1c2VkIGZvciBkcmF3aW5nLiBUaGUgdHJhaWxpbmcgYC0xYCBpcyB0aGUgc2VudGluZWxcbiAgICogdGhhdCB0ZXJtaW5hdGVzIHRoZSBsaXN0LlxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19jcmVhdGVQcmltaXRpdmVVaWRzKHByaW1pdGl2ZXM6IFByaW1pdGl2ZVtdKTogQ29tcG9uZW50U0lEW10ge1xuICAgIGNvbnN0IHByaW1pdGl2ZUNvdW50ID0gcHJpbWl0aXZlcy5sZW5ndGg7XG4gICAgY29uc3QgcHJpbWl0aXZlVWlkcyA9IG5ldyBBcnJheTxDb21wb25lbnRTSUQ+KHByaW1pdGl2ZUNvdW50ICsgMSk7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBwcmltaXRpdmVDb3VudDsgaSsrKSB7XG4gICAgICBwcmltaXRpdmVVaWRzW2ldID0gcHJpbWl0aXZlc1tpXS5wcmltaXRpdmVVaWQ7XG4gICAgfVxuICAgIHByaW1pdGl2ZVVpZHNbcHJpbWl0aXZlQ291bnRdID0gLTE7XG4gICAgcmV0dXJuIHByaW1pdGl2ZVVpZHM7XG4gIH1cblxuICAvKiogUmV0dXJucyAoYW5kIGxhemlseSBjcmVhdGVzKSB0aGUgcmV1c2FibGUgc2NyYXRjaCBidWZmZXJzIG9mIGEgcmVuZGVyIHBhc3MuICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0U29ydFNjcmF0Y2gocmVuZGVyUGFzczogUmVuZGVyUGFzcyk6IE1lc2hSZW5kZXJlclNvcnRTY3JhdGNoIHtcbiAgICBsZXQgc2NyYXRjaCA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX3NvcnRTY3JhdGNoTWFwLmdldChyZW5kZXJQYXNzKTtcbiAgICBpZiAoc2NyYXRjaCA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICBzY3JhdGNoID0ge1xuICAgICAgICBwcmltaXRpdmVzOiBbXSxcbiAgICAgICAgc3RhbXA6IG5ldyBVaW50MzJBcnJheSg2NCksXG4gICAgICAgIHN0YW1wVGljazogMCxcbiAgICAgICAgY3VsbGVkRW50aXR5U3RhbXA6IG5ldyBVaW50MzJBcnJheSg2NCksXG4gICAgICAgIGhhbmRsZWRFbnRpdHlTdGFtcDogbmV3IFVpbnQzMkFycmF5KDY0KSxcbiAgICAgICAgbWVzaEN1bGxUaWNrOiBuZXcgV2Vha01hcCgpLFxuICAgICAgICBjdWxsVGljazogMCxcbiAgICAgICAgY3VsbGVkRW50aXR5Q291bnQ6IDAsXG4gICAgICAgIGN1bGxpbmdJZDogMCxcbiAgICAgICAga2V5ZWRQcmltaXRpdmVzOiBbXSxcbiAgICAgICAgaXNHcHVDdWxsaW5nQWN0aXZlOiB1bmRlZmluZWQsXG4gICAgICAgIGlzQ29tcHV0ZVNraW5uaW5nRW5hYmxlZDogdW5kZWZpbmVkLFxuICAgICAgICBjdWxsZWRJbnN0YW5jZWRNZXNoQ29tcG9uZW50czogW10sXG4gICAgICAgIG1lc2hBcHBlbmRUaWNrOiBuZXcgV2Vha01hcCgpLFxuICAgICAgfTtcbiAgICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX3NvcnRTY3JhdGNoTWFwLnNldChyZW5kZXJQYXNzLCBzY3JhdGNoKTtcbiAgICB9XG4gICAgcmV0dXJuIHNjcmF0Y2g7XG4gIH1cblxuICAvKipcbiAgICogQ29tbW9uIHByZS1yZW5kZXJpbmcgc2V0dXAgbWV0aG9kIHRoYXQgcHJlcGFyZXMgdGhlIHJlbmRlcmluZyBzdHJhdGVneS5cbiAgICogSW5pdGlhbGl6ZXMgdGhlIHJlbmRlcmluZyBzdHJhdGVneSBpZiBub3QgYWxyZWFkeSBzZXQgYW5kIGNhbGxzIGl0cyBwcmVyZW5kZXIgbWV0aG9kLlxuICAgKi9cbiAgc3RhdGljIGNvbW1vbl8kcHJlcmVuZGVyKGVuZ2luZTogRW5naW5lKSB7XG4gICAgY29uc3QgZW5naW5lVWlkID0gZW5naW5lLm9iamVjdFVJRDtcbiAgICAvLyBUaGlzIHJ1bnMgb25jZSBwZXIgZnJhbWUsIHNvIHRoZSBzdHJhdGVneSBpcyBtZW1vaXplZCBpbnN0ZWFkIG9mIGRvaW5nIGFcbiAgICAvLyBgTWFwLmhhc2AgKyBgTWFwLmdldGAgcGFpciBvbiBldmVyeSBmcmFtZS5cbiAgICBsZXQgc3RyYXRlZ3kgPSBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19wcmVyZW5kZXJTdHJhdGVneTtcbiAgICBpZiAoc3RyYXRlZ3kgPT09IHVuZGVmaW5lZCB8fCBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19wcmVyZW5kZXJTdHJhdGVneUVuZ2luZVVpZCAhPT0gZW5naW5lVWlkKSB7XG4gICAgICBzdHJhdGVneSA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2NnQXBpUmVuZGVyaW5nU3RyYXRlZ3lNYXAuZ2V0KGVuZ2luZVVpZCk7XG4gICAgICBpZiAoc3RyYXRlZ3kgPT09IHVuZGVmaW5lZCkge1xuICAgICAgICAvLyBQb3NzaWJsZSBpZiB0aGVyZSBpcyBubyBtZXNoIGVudGl0eSBpbiB0aGUgc2NlbmVcbiAgICAgICAgY29uc3QgcmVuZGVyQmFja2VuZCA9IGVuZ2luZS5lbmdpbmVTdGF0ZS5jdXJyZW50UmVuZGVyQmFja2VuZDtcbiAgICAgICAgdGhpcy5jb21tb25fJGxvYWQoeyByZW5kZXJCYWNrZW5kLCBlbmdpbmUgfSk7XG4gICAgICAgIHN0cmF0ZWd5ID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fY2dBcGlSZW5kZXJpbmdTdHJhdGVneU1hcC5nZXQoZW5naW5lVWlkKTtcbiAgICAgICAgaWYgKHN0cmF0ZWd5ID09PSB1bmRlZmluZWQpIHtcbiAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX3ByZXJlbmRlclN0cmF0ZWd5RW5naW5lVWlkID0gZW5naW5lVWlkO1xuICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fcHJlcmVuZGVyU3RyYXRlZ3kgPSBzdHJhdGVneTtcbiAgICB9XG4gICAgLy8gQ2FsbCBjb21tb25fJHByZXJlbmRlciBvZiB0aGUgV2ViR0wvV2ViR1BVIHJlbmRlcmluZyBzdHJhdGVneVxuICAgIHN0cmF0ZWd5LnByZXJlbmRlcigpO1xuICB9XG5cbiAgLyoqXG4gICAqIENvbW1vbiByZW5kZXJpbmcgbWV0aG9kIHRoYXQgZXhlY3V0ZXMgdGhlIGFjdHVhbCByZW5kZXJpbmcgb2YgcHJpbWl0aXZlcy5cbiAgICogRGVsZWdhdGVzIHRvIHRoZSBhcHByb3ByaWF0ZSByZW5kZXJpbmcgc3RyYXRlZ3kgKFdlYkdMIG9yIFdlYkdQVSkuXG4gICAqIEBwYXJhbSByZW5kZXJQYXNzIC0gVGhlIHJlbmRlciBwYXNzIGNvbnRleHRcbiAgICogQHBhcmFtIHJlbmRlclBhc3NUaWNrQ291bnQgLSBUaGUgdGljayBjb3VudCBmb3IgdGhpcyByZW5kZXIgcGFzc1xuICAgKiBAcGFyYW0gcHJpbWl0aXZlVWlkcyAtIEFycmF5IG9mIHByaW1pdGl2ZSBVSURzIHRvIHJlbmRlclxuICAgKiBAcGFyYW0gZGlzcGxheUlkeCAtIFRoZSBpbmRleCBvZiB0aGUgZGlzcGxheSB0byByZW5kZXIgdG9cbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAgICogQHJldHVybnMgVHJ1ZSBpZiByZW5kZXJpbmcgd2FzIHN1Y2Nlc3NmdWwsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgc3RhdGljIGNvbW1vbl8kcmVuZGVyKHtcbiAgICByZW5kZXJQYXNzLFxuICAgIHJlbmRlclBhc3NUaWNrQ291bnQsXG4gICAgcHJpbWl0aXZlVWlkcyxcbiAgICBkaXNwbGF5SWR4LFxuICAgIGVuZ2luZSxcbiAgfToge1xuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3M7XG4gICAgcmVuZGVyUGFzc1RpY2tDb3VudDogQ291bnQ7XG4gICAgcHJpbWl0aXZlVWlkczogUHJpbWl0aXZlVUlEW107XG4gICAgZGlzcGxheUlkeDogSW5kZXg7XG4gICAgZW5naW5lOiBFbmdpbmU7XG4gIH0pOiBib29sZWFuIHtcbiAgICAvLyBDYWxsIGNvbW1vbl8kcmVuZGVyIG9mIFdlYkdMUmVuZGVyaW5nU3RyYXRlZ3lcbiAgICByZXR1cm4gTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fY2dBcGlSZW5kZXJpbmdTdHJhdGVneU1hcFxuICAgICAgLmdldChlbmdpbmUub2JqZWN0VUlEKSFcbiAgICAgIC5jb21tb25fJHJlbmRlcihwcmltaXRpdmVVaWRzLCByZW5kZXJQYXNzLCByZW5kZXJQYXNzVGlja0NvdW50LCBkaXNwbGF5SWR4KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbnN0YW5jZS1zcGVjaWZpYyByZW5kZXIgbWV0aG9kIGZvciB0aGlzIG1lc2ggcmVuZGVyZXIgY29tcG9uZW50LlxuICAgKiBDdXJyZW50bHkgZW1wdHkgYXMgcmVuZGVyaW5nIGlzIGhhbmRsZWQgYnkgdGhlIHN0YXRpYyBjb21tb25fJHJlbmRlciBtZXRob2QuXG4gICAqIEBwYXJhbSBpIC0gVGhlIGluZGV4IG9mIHRoaXMgY29tcG9uZW50IGluIHRoZSByZW5kZXIgcXVldWVcbiAgICogQHBhcmFtIHJlbmRlclBhc3MgLSBUaGUgcmVuZGVyIHBhc3MgY29udGV4dFxuICAgKiBAcGFyYW0gcmVuZGVyUGFzc1RpY2tDb3VudCAtIFRoZSB0aWNrIGNvdW50IGZvciB0aGlzIHJlbmRlciBwYXNzXG4gICAqL1xuICAkcmVuZGVyKCkge31cblxuICAvKipcbiAgICogUGVyZm9ybXMgYSBzaGFsbG93IGNvcHkgb2YgcHJvcGVydGllcyBmcm9tIGFub3RoZXIgTWVzaFJlbmRlcmVyQ29tcG9uZW50LlxuICAgKiBDb3BpZXMgY3ViZSBtYXAgc2V0dGluZ3MgYW5kIGNvbnRyaWJ1dGlvbnMgd2l0aG91dCBkZWVwIGNsb25pbmcgdGhlIHRleHR1cmVzLlxuICAgKiBAcGFyYW0gY29tcG9uZW50XyAtIFRoZSBzb3VyY2UgY29tcG9uZW50IHRvIGNvcHkgZnJvbVxuICAgKi9cbiAgX3NoYWxsb3dDb3B5RnJvbShjb21wb25lbnRfOiBDb21wb25lbnQpOiB2b2lkIHtcbiAgICBjb25zdCBjb21wb25lbnQgPSBjb21wb25lbnRfIGFzIE1lc2hSZW5kZXJlckNvbXBvbmVudDtcblxuICAgIHRoaXMuX19kaWZmdXNlQ3ViZU1hcCA9IGNvbXBvbmVudC5fX2RpZmZ1c2VDdWJlTWFwO1xuICAgIHRoaXMuX19zcGVjdWxhckN1YmVNYXAgPSBjb21wb25lbnQuX19zcGVjdWxhckN1YmVNYXA7XG4gICAgdGhpcy5kaWZmdXNlQ3ViZU1hcENvbnRyaWJ1dGlvbiA9IGNvbXBvbmVudC5kaWZmdXNlQ3ViZU1hcENvbnRyaWJ1dGlvbjtcbiAgICB0aGlzLnNwZWN1bGFyQ3ViZU1hcENvbnRyaWJ1dGlvbiA9IGNvbXBvbmVudC5zcGVjdWxhckN1YmVNYXBDb250cmlidXRpb247XG4gICAgdGhpcy5yb3RhdGlvbk9mQ3ViZU1hcCA9IGNvbXBvbmVudC5yb3RhdGlvbk9mQ3ViZU1hcDtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZXN0cm95cyB0aGlzIGNvbXBvbmVudCBhbmQgY2xlYW5zIHVwIGl0cyByZXNvdXJjZXMuXG4gICAqIENsZWFycyBjdWJlIG1hcCByZWZlcmVuY2VzIGFuZCBjYWxscyB0aGUgcGFyZW50IGRlc3Ryb3kgbWV0aG9kLlxuICAgKi9cbiAgX2Rlc3Ryb3koKTogdm9pZCB7XG4gICAgc3VwZXIuX2Rlc3Ryb3koKTtcbiAgICB0aGlzLl9fY2xlYXJQZW5kaW5nTG9hZCgpO1xuICAgIHRoaXMuX19kaWZmdXNlQ3ViZU1hcCA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fc3BlY3VsYXJDdWJlTWFwID0gdW5kZWZpbmVkO1xuICB9XG5cbiAgLyoqXG4gICAqIEFkZHMgdGhlIE1lc2hSZW5kZXJlciBjb21wb25lbnQgZnVuY3Rpb25hbGl0eSB0byBhbiBlbnRpdHkgY2xhc3MuXG4gICAqIFRoaXMgbWV0aG9kIGV4dGVuZHMgdGhlIGVudGl0eSBiYXNlIGNsYXNzIHdpdGggbWVzaCByZW5kZXJlciBzcGVjaWZpYyBtZXRob2RzLlxuICAgKiBAcGFyYW0gYmFzZSAtIFRoZSB0YXJnZXQgZW50aXR5IGJhc2UgY2xhc3NcbiAgICogQHBhcmFtIF9jb21wb25lbnRDbGFzcyAtIFRoZSBjb21wb25lbnQgY2xhc3MgdG8gYWRkICh1bnVzZWQgcGFyYW1ldGVyIGZvciB0eXBlIHNhZmV0eSlcbiAgICogQHJldHVybnMgVGhlIGVuaGFuY2VkIGVudGl0eSBjbGFzcyB3aXRoIG1lc2ggcmVuZGVyZXIgbWV0aG9kc1xuICAgKi9cbiAgYWRkVGhpc0NvbXBvbmVudFRvRW50aXR5PEVudGl0eUJhc2UgZXh0ZW5kcyBJRW50aXR5LCBTb21lQ29tcG9uZW50Q2xhc3MgZXh0ZW5kcyB0eXBlb2YgQ29tcG9uZW50PihcbiAgICBiYXNlOiBFbnRpdHlCYXNlLFxuICAgIF9jb21wb25lbnRDbGFzczogU29tZUNvbXBvbmVudENsYXNzXG4gICkge1xuICAgIGNsYXNzIE1lc2hSZW5kZXJlckVudGl0eSBleHRlbmRzIChiYXNlLmNvbnN0cnVjdG9yIGFzIGFueSkge1xuICAgICAgZ2V0TWVzaFJlbmRlcmVyKCkge1xuICAgICAgICByZXR1cm4gdGhpcy5nZXRDb21wb25lbnRCeUNvbXBvbmVudFRJRChcbiAgICAgICAgICBXZWxsS25vd25Db21wb25lbnRUSURzLk1lc2hSZW5kZXJlckNvbXBvbmVudFRJRFxuICAgICAgICApIGFzIE1lc2hSZW5kZXJlckNvbXBvbmVudDtcbiAgICAgIH1cbiAgICB9XG4gICAgYXBwbHlNaXhpbnMoYmFzZSwgTWVzaFJlbmRlcmVyRW50aXR5KTtcbiAgICByZXR1cm4gYmFzZSBhcyB1bmtub3duIGFzIENvbXBvbmVudFRvQ29tcG9uZW50TWV0aG9kczxTb21lQ29tcG9uZW50Q2xhc3M+ICYgRW50aXR5QmFzZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDbGVhbnMgdXAgc3RhdGljIHJlc291cmNlcyBhc3NvY2lhdGVkIHdpdGggdGhlIHNwZWNpZmllZCBlbmdpbmUuXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlIHRvIGNsZWFuIHVwIHJlc291cmNlcyBmb3JcbiAgICogQGludGVybmFsXG4gICAqL1xuICBzdGF0aWMgX2NsZWFudXBGb3JFbmdpbmUoZW5naW5lOiBFbmdpbmUpOiB2b2lkIHtcbiAgICBjb25zdCBzdHJhdGVneSA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2NnQXBpUmVuZGVyaW5nU3RyYXRlZ3lNYXAuZ2V0KGVuZ2luZS5vYmplY3RVSUQpO1xuICAgIGlmIChzdHJhdGVneSAhPSBudWxsKSB7XG4gICAgICBzdHJhdGVneS5kZXN0cm95KCk7XG4gICAgfVxuICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2NnQXBpUmVuZGVyaW5nU3RyYXRlZ3lNYXAuZGVsZXRlKGVuZ2luZS5vYmplY3RVSUQpO1xuICAgIC8vIERyb3AgdGhlIG1lbW9pemVkIHN0cmF0ZWd5IHNvIHRoYXQgYSBzdGFsZSBpbnN0YW5jZSBpcyBuZXZlciByZXVzZWQuXG4gICAgaWYgKE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX3ByZXJlbmRlclN0cmF0ZWd5RW5naW5lVWlkID09PSBlbmdpbmUub2JqZWN0VUlEKSB7XG4gICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19wcmVyZW5kZXJTdHJhdGVneUVuZ2luZVVpZCA9IC0xO1xuICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fcHJlcmVuZGVyU3RyYXRlZ3kgPSB1bmRlZmluZWQ7XG4gICAgfVxuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBVUEsU0FBUyx3QkFBd0IsNkNBQTZDO0FBSTlFLFNBQVMsaUJBQWlCO0FBRTFCLFNBQVMsbUJBQTBDO0FBQ25ELFNBQVMsb0JBQW9CO0FBQzdCLFNBQVMscUJBQTZDO0FBRXRELFNBQVMsU0FBUyxzQkFBc0IsbUJBQW1CLHFCQUFxQjtBQUloRixTQUFTLHFCQUFxQjtBQUc5QixTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLHVDQUF1QztBQUdoRCxTQUFTLDJCQUEyQjtBQUNwQyxTQUFTLDBCQUEwQjtBQUNuQyxTQUFTLDhCQUE4QjtBQTZEaEMsSUFBTSx5QkFBTixNQUFNLCtCQUE4QixVQUFVO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBZ0RuRCxZQUNFLFFBQ0EsV0FDQSxjQUNBLGtCQUNBLFNBQ0E7QUFDQSxVQUFNLFFBQVEsV0FBVyxjQUFjLGtCQUFrQixPQUFPO0FBbkRsRSxTQUFRQSxLQUErQjtBQUN2QyxTQUFRQyxLQUFnQztBQUN4QyxTQUFRQyxLQUFzQjtBQUk5QixTQUFRQyxLQUFnQjtBQU14QixTQUFRQyxLQUFnQjtBQUN4QixTQUFRQyxLQUFrQjtBQXVDeEIsU0FBSyxnQkFBZ0I7QUFBQSxFQUN2QjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxXQUFXLGVBQWU7QUFDeEIsV0FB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SmtCLEtBQWtGLG9CQUFJLElBQUk7QUFUdEYsdUJBV0k3QixLQUFnQjtBQVhwQix1QkFZRywyQkFBMkI7QUFBQTtBQVo5Qix1QkFjSWtCLEtBQXFCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQWR6Qix1QkF1QklULEtBQW1CLG9CQUFJLElBQW9CO0FBdkIvQyx1QkF3QklDLEtBQXNCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQXhCMUIsdUJBK0JJSixLQUErQyxvQkFBSSxJQUFJO0FBQUE7QUEvQjNELHVCQWtDSW9CLEtBQWlFLG9CQUFJLFFBQVE7QUFBQTtBQWxDakYsdUJBcUNJRSxLQUEwQztBQXJDcEQsSUFBTSx3QkFBTjsiLAogICJuYW1lcyI6IFsiX19kaWZmdXNlQ3ViZU1hcENvbnRyaWJ1dGlvbiIsICJfX3NwZWN1bGFyQ3ViZU1hcENvbnRyaWJ1dGlvbiIsICJfX3JvdGF0aW9uT2ZDdWJlTWFwIiwgIl9fdXBkYXRlQ291bnQiLCAiX19maW5nZXJQcmludCIsICJfX2ZpbmdlclByaW50SWQiLCAiX19kaWZmdXNlQ3ViZU1hcCIsICJfX3NwZWN1bGFyQ3ViZU1hcCIsICJfX3NoZWVuQ3ViZU1hcCIsICJfX3BlbmRpbmdMb2FkU2V0IiwgIl9fY2xlYXJQZW5kaW5nTG9hZCIsICJfX2ludGVybkZpbmdlclByaW50SWQiLCAiX19maW5nZXJQcmludElkcyIsICJfX25leHRGaW5nZXJQcmludElkIiwgIl9fY2dBcGlSZW5kZXJpbmdTdHJhdGVneU1hcCIsICJfX2VuZ2luZSIsICJfX2dldFNvcnRTY3JhdGNoIiwgIl9fY3VsbGluZ1dpdGhWaWV3RnJ1c3R1bSIsICJfX3JlbW92ZUR1cGxpY2F0ZWRQcmltaXRpdmVzIiwgIl9fY29tcGFyZVByaW1pdGl2ZXMiLCAiX19jcmVhdGVQcmltaXRpdmVVaWRzIiwgIl9fY3VsbGluZ0lkQ291bnRlciIsICJfX3N0YW1wRW50aXR5IiwgIl9fYXBwZW5kUHJpbWl0aXZlc09mTWVzaENvbXBvbmVudCIsICJfX21hcmtNZXNoQXBwZW5kZWQiLCAiX19zdGFtcEN1bGxlZEVudGl0eSIsICJfX2RlZmVyQ3VsbGVkSW5zdGFuY2VkTWVzaCIsICJfX2N1bGxTaWJsaW5nSW5zdGFuY2VzIiwgIl9fYXBwZW5kUHJpbWl0aXZlc09mQ3VsbGVkSW5zdGFuY2VkTWVzaGVzIiwgIl9fc29ydFNjcmF0Y2hNYXAiLCAiX19wcmVyZW5kZXJTdHJhdGVneSIsICJfX3ByZXJlbmRlclN0cmF0ZWd5RW5naW5lVWlkIiwgIl9fc2hhZGVyUHJvZ3JhbUhhbmRsZU9mUHJpbWl0aXZlT2JqZWN0VWlkcyJdCn0K
