// src/foundation/components/MeshRenderer/MeshRendererComponent.ts
import { getMultiDrawStateKeyId, getPrimitiveMeshRendererFingerPrintId } from "../../../webgl/draw/MultiDraw.js";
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
    const aBlendClass = isBlendWithZWrite(a) ? 1 : isBlendWithoutZWrite(a) ? 2 : 0;
    const bBlendClass = isBlendWithZWrite(b) ? 1 : isBlendWithoutZWrite(b) ? 2 : 0;
    if (aBlendClass !== 0 && aBlendClass === bBlendClass) {
      return a._viewDepth - b._viewDepth;
    }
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
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vY29tcG9uZW50cy9NZXNoUmVuZGVyZXIvTWVzaFJlbmRlcmVyQ29tcG9uZW50LnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgdHlwZSB7XG4gIENHQVBJUmVzb3VyY2VIYW5kbGUsXG4gIENvbXBvbmVudFNJRCxcbiAgQ29tcG9uZW50VElELFxuICBDb3VudCxcbiAgRW50aXR5VUlELFxuICBJbmRleCxcbiAgT2JqZWN0VUlELFxuICBQcmltaXRpdmVVSUQsXG59IGZyb20gJy4uLy4uLy4uL3R5cGVzL0NvbW1vblR5cGVzJztcbmltcG9ydCB7IGdldE11bHRpRHJhd1N0YXRlS2V5SWQsIGdldFByaW1pdGl2ZU1lc2hSZW5kZXJlckZpbmdlclByaW50SWQgfSBmcm9tICcuLi8uLi8uLi93ZWJnbC9kcmF3L011bHRpRHJhdyc7XG5pbXBvcnQgdHlwZSB7IFJuV2ViR0wsIFdlYkdMU3RyYXRlZ3kgfSBmcm9tICcuLi8uLi8uLi93ZWJnbC9tYWluJztcbmltcG9ydCB0eXBlIHsgUm5XZWJHcHUgfSBmcm9tICcuLi8uLi8uLi93ZWJncHUvbWFpbic7XG5pbXBvcnQgdHlwZSB7IFdlYkdwdVN0cmF0ZWd5QmFzaWMgfSBmcm9tICcuLi8uLi8uLi93ZWJncHUvc3RyYXRlZ3kvV2ViR3B1U3RyYXRlZ3lCYXNpYyc7XG5pbXBvcnQgeyBDb21wb25lbnQgfSBmcm9tICcuLi8uLi9jb3JlL0NvbXBvbmVudCc7XG5pbXBvcnQgdHlwZSB7IElFbnRpdHkgfSBmcm9tICcuLi8uLi9jb3JlL0VudGl0eSc7XG5pbXBvcnQgeyBhcHBseU1peGlucywgdHlwZSBFbnRpdHlSZXBvc2l0b3J5IH0gZnJvbSAnLi4vLi4vY29yZS9FbnRpdHlSZXBvc2l0b3J5JztcbmltcG9ydCB7IFByb2Nlc3NTdGFnZSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1Byb2Nlc3NTdGFnZSc7XG5pbXBvcnQgeyBSZW5kZXJCYWNrZW5kLCB0eXBlIFJlbmRlckJhY2tlbmRFbnVtIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvUmVuZGVyQmFja2VuZCc7XG5pbXBvcnQgdHlwZSB7IFByaW1pdGl2ZSB9IGZyb20gJy4uLy4uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgeyBpc0JsZW5kLCBpc0JsZW5kV2l0aG91dFpXcml0ZSwgaXNCbGVuZFdpdGhaV3JpdGUsIGlzVHJhbnNsdWNlbnQgfSBmcm9tICcuLi8uLi9nZW9tZXRyeS90eXBlcy9HZW9tZXRyeVR5cGVzJztcbmltcG9ydCB0eXBlIHsgQ0dBUElTdHJhdGVneSB9IGZyb20gJy4uLy4uL3JlbmRlcmVyL0NHQVBJU3RyYXRlZ3knO1xuaW1wb3J0IHR5cGUgeyBSZW5kZXJQYXNzIH0gZnJvbSAnLi4vLi4vcmVuZGVyZXIvUmVuZGVyUGFzcyc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uLy4uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHsgTW9kdWxlTWFuYWdlciB9IGZyb20gJy4uLy4uL3N5c3RlbS9Nb2R1bGVNYW5hZ2VyJztcbmltcG9ydCB0eXBlIHsgQ3ViZVRleHR1cmUgfSBmcm9tICcuLi8uLi90ZXh0dXJlcy9DdWJlVGV4dHVyZSc7XG5pbXBvcnQgdHlwZSB7IFJlbmRlclRhcmdldFRleHR1cmVDdWJlIH0gZnJvbSAnLi4vLi4vdGV4dHVyZXMvUmVuZGVyVGFyZ2V0VGV4dHVyZUN1YmUnO1xuaW1wb3J0IHsgQ2FtZXJhQ29tcG9uZW50IH0gZnJvbSAnLi4vQ2FtZXJhL0NhbWVyYUNvbXBvbmVudCc7XG5pbXBvcnQgeyBfZ2V0Q2FtZXJhQ29udHJvbGxlclVwZGF0ZUNvdW50IH0gZnJvbSAnLi4vQ2FtZXJhQ29udHJvbGxlci9DYW1lcmFDb250cm9sbGVyVXBkYXRlQ291bnQnO1xuaW1wb3J0IHR5cGUgeyBDb21wb25lbnRUb0NvbXBvbmVudE1ldGhvZHMgfSBmcm9tICcuLi9Db21wb25lbnRUeXBlcyc7XG5pbXBvcnQgdHlwZSB7IE1lc2hDb21wb25lbnQgfSBmcm9tICcuLi9NZXNoL01lc2hDb21wb25lbnQnO1xuaW1wb3J0IHsgU2NlbmVHcmFwaENvbXBvbmVudCB9IGZyb20gJy4uL1NjZW5lR3JhcGgvU2NlbmVHcmFwaENvbXBvbmVudCc7XG5pbXBvcnQgeyBUcmFuc2Zvcm1Db21wb25lbnQgfSBmcm9tICcuLi9UcmFuc2Zvcm0vVHJhbnNmb3JtQ29tcG9uZW50JztcbmltcG9ydCB7IFdlbGxLbm93bkNvbXBvbmVudFRJRHMgfSBmcm9tICcuLi9XZWxsS25vd25Db21wb25lbnRUSURzJztcblxuLyoqXG4gKiBSZXVzYWJsZSB3b3JraW5nIGJ1ZmZlcnMgZm9yIG9uZSByZW5kZXIgcGFzcy5cbiAqXG4gKiBgc29ydF8kcmVuZGVyYCBydW5zIGV2ZXJ5IGZyYW1lIGFuZCB1c2VkIHRvIGFsbG9jYXRlIGEgZmlsdGVyZWQgbWVzaCBjb21wb25lbnRcbiAqIGFycmF5LCBhIGBTZXRgLCBhIG1hcHBlZCBhcnJheSBhbmQgc2V2ZXJhbCBjbG9zdXJlcyBwZXIgY2FsbC4gQWxsIG9mIHRoZW0gYXJlXG4gKiByZXBsYWNlZCBieSB0aGVzZSBwZXItcmVuZGVyLXBhc3Mgc2NyYXRjaCBidWZmZXJzLlxuICovXG50eXBlIE1lc2hSZW5kZXJlclNvcnRTY3JhdGNoID0ge1xuICAvKiogUHJpbWl0aXZlcyBjb2xsZWN0ZWQgYnkgdGhlIGN1bGxpbmcgcGFzcy4gKi9cbiAgcHJpbWl0aXZlczogUHJpbWl0aXZlW107XG4gIC8qKiBQZXItcHJpbWl0aXZlIHN0YW1wIHVzZWQgdG8gcmVtb3ZlIGR1cGxpY2F0ZXMgd2l0aG91dCBhIGBTZXRgLiAqL1xuICBzdGFtcDogVWludDMyQXJyYXk7XG4gIC8qKiBDdXJyZW50IHN0YW1wIHZhbHVlOyBhIHByaW1pdGl2ZSBpcyBhIGR1cGxpY2F0ZSB3aGlsZSBgc3RhbXBbdWlkXSA9PT0gc3RhbXBUaWNrYC4gKi9cbiAgc3RhbXBUaWNrOiBudW1iZXI7XG4gIC8qKiBQZXItRW50aXR5VUlEIHN0YW1wOyBhbiBlbnRpdHkgd2FzIGN1bGxlZCBieSB0aGUgbGF0ZXN0IGN1bGxpbmcgd2hpbGUgYGN1bGxlZEVudGl0eVN0YW1wW3VpZF0gPT09IGN1bGxUaWNrYC4gKi9cbiAgY3VsbGVkRW50aXR5U3RhbXA6IFVpbnQzMkFycmF5O1xuICAvKiogUGVyLUVudGl0eVVJRCBzdGFtcDsgYW4gZW50aXR5IHdhcyBoYW5kbGVkIGJ5IHRoZSBsYXRlc3QgY3VsbGluZyB3aGlsZSBgaGFuZGxlZEVudGl0eVN0YW1wW3VpZF0gPT09IGN1bGxUaWNrYC4gKi9cbiAgaGFuZGxlZEVudGl0eVN0YW1wOiBVaW50MzJBcnJheTtcbiAgLyoqIFBlci1tZXNoIHN0YW1wOyB0aGUgaW5zdGFuY2VzIHNoYXJpbmcgYSBtZXNoIHdlcmUgY3VsbGVkIGJ5IHRoZSBsYXRlc3QgY3VsbGluZyB3aGlsZSBpdCBlcXVhbHMgYGN1bGxUaWNrYC4gKi9cbiAgbWVzaEN1bGxUaWNrOiBXZWFrTWFwPG9iamVjdCwgbnVtYmVyPjtcbiAgLyoqIFN0YW1wIHZhbHVlIG9mIHRoZSBsYXRlc3QgY3VsbGluZyBvZiB0aGlzIHJlbmRlciBwYXNzICgwIG1lYW5zIG5vIGN1bGxpbmcgaGFzIHJ1biB5ZXQpLiAqL1xuICBjdWxsVGljazogbnVtYmVyO1xuICAvKiogTnVtYmVyIG9mIGVudGl0aWVzIGN1bGxlZCBieSB0aGUgbGF0ZXN0IGN1bGxpbmcuIDAgbWVhbnMgZXZlcnkgaW5zdGFuY2Ugc3RheXMgdmlzaWJsZS4gKi9cbiAgY3VsbGVkRW50aXR5Q291bnQ6IG51bWJlcjtcbiAgLyoqIEdsb2JhbGx5IHVuaXF1ZSBpZCBvZiB0aGUgbGF0ZXN0IGN1bGxpbmcsIHVzZWQgdG8gdmlzaXQgZWFjaCBtZXNoIG9uY2UgaW4gdGhlIGluc3RhbmNlIHByZXBhc3MuICovXG4gIGN1bGxpbmdJZDogbnVtYmVyO1xuICAvKiogUmV1c2VkIG9iamVjdHMgb2YgdGhlIG9wYXF1ZSBtdWx0aS1kcmF3IHJlb3JkZXIsIHNvIGEgc29ydCBkb2VzIG5vdCBhbGxvY2F0ZSBwZXIgcHJpbWl0aXZlLiAqL1xuICBrZXllZFByaW1pdGl2ZXM6IHsgcHJpbWl0aXZlOiBQcmltaXRpdmUgfCBudWxsOyBrZXlJZDogbnVtYmVyOyBpbmRleDogbnVtYmVyIH1bXTtcbiAgLyoqIFdoZXRoZXIgdGhlIGxhdGVzdCBzb3J0IHJhbiB3aXRoIEdQVSBjdWxsaW5nIGFjdGl2ZSAoc2VlIGBfaXNHcHVDdWxsaW5nQWN0aXZlYCk7IHVuZGVmaW5lZCBiZWZvcmUgdGhlIGZpcnN0LiAqL1xuICBpc0dwdUN1bGxpbmdBY3RpdmU6IGJvb2xlYW4gfCB1bmRlZmluZWQ7XG4gIC8qKiBgQ29uZmlnLmlzQ29tcHV0ZVNraW5uaW5nRW5hYmxlZGAgb2YgdGhlIGxhdGVzdCBzb3J0OyB1bmRlZmluZWQgYmVmb3JlIHRoZSBmaXJzdC4gKi9cbiAgaXNDb21wdXRlU2tpbm5pbmdFbmFibGVkOiBib29sZWFuIHwgdW5kZWZpbmVkO1xuICAvKipcbiAgICogVGhlIGN1bGxlZCBtZXNoIGNvbXBvbmVudHMgb2YgdGhlIGxhdGVzdCBjdWxsaW5nIHdob3NlIG1lc2ggaXMgc2hhcmVkIGJ5IG90aGVyIGluc3RhbmNlcy4gVGhlaXIgcHJpbWl0aXZlcyBhcmVcbiAgICogc3RpbGwgZHJhd24gd2hlbiBhbm90aGVyIGluc3RhbmNlIG9mIHRoZSBtZXNoIGlzIHZpc2libGUgKHNlZSBgX19hcHBlbmRQcmltaXRpdmVzT2ZDdWxsZWRJbnN0YW5jZWRNZXNoZXNgKS5cbiAgICovXG4gIGN1bGxlZEluc3RhbmNlZE1lc2hDb21wb25lbnRzOiBNZXNoQ29tcG9uZW50W107XG4gIC8qKiBQZXItbWVzaCBzdGFtcDsgdGhlIHByaW1pdGl2ZXMgb2YgdGhlIG1lc2ggd2VyZSBhcHBlbmRlZCBieSB0aGUgbGF0ZXN0IGN1bGxpbmcgd2hpbGUgaXQgZXF1YWxzIGBjdWxsVGlja2AuICovXG4gIG1lc2hBcHBlbmRUaWNrOiBXZWFrTWFwPG9iamVjdCwgbnVtYmVyPjtcbn07XG5cbi8qKlxuICogQ3VsbGluZyByZXN1bHQgb2YgYSByZW5kZXIgcGFzcyBmb3IgcGVyLWluc3RhbmNlIGN1bGxpbmcgb2YgaW5zdGFuY2VkIGRyYXcgY2FsbHMuXG4gKiBBbiBlbnRpdHkgd2FzIGN1bGxlZCBpbiB0aGUgcmVuZGVyIHBhc3Mgd2hpbGUgYGN1bGxlZEVudGl0eVN0YW1wW2VudGl0eVVJRF0gPT09IGN1bGxUaWNrYC5cbiAqL1xuZXhwb3J0IHR5cGUgSW5zdGFuY2VDdWxsaW5nU3RhdGUgPSB7XG4gIHJlYWRvbmx5IGN1bGxlZEVudGl0eVN0YW1wOiBVaW50MzJBcnJheTtcbiAgcmVhZG9ubHkgY3VsbFRpY2s6IG51bWJlcjtcbiAgLyoqIE51bWJlciBvZiBlbnRpdGllcyBjdWxsZWQgYnkgdGhlIGxhdGVzdCBjdWxsaW5nLiAwIG1lYW5zIGV2ZXJ5IGluc3RhbmNlIHN0YXlzIHZpc2libGUuICovXG4gIHJlYWRvbmx5IGN1bGxlZEVudGl0eUNvdW50OiBudW1iZXI7XG4gIC8qKiBHbG9iYWxseSB1bmlxdWUgaWQgb2YgdGhlIGxhdGVzdCBjdWxsaW5nLiAqL1xuICByZWFkb25seSBjdWxsaW5nSWQ6IG51bWJlcjtcbn07XG5cbi8qKlxuICogTWVzaFJlbmRlcmVyQ29tcG9uZW50IGlzIGEgY29tcG9uZW50IHRoYXQgbWFuYWdlcyB0aGUgcmVuZGVyaW5nIG9mIGEgbWVzaCBlbnRpdHkuXG4gKiBJdCBoYW5kbGVzIG1lc2ggcmVuZGVyaW5nIHBpcGVsaW5lLCBJQkwgKEltYWdlLUJhc2VkIExpZ2h0aW5nKSBjdWJlIG1hcHMsIGZydXN0dW0gY3VsbGluZyxcbiAqIGFuZCByZW5kZXJpbmcgb3B0aW1pemF0aW9uIHRocm91Z2ggdmFyaW91cyBzdHJhdGVnaWVzLlxuICovXG5leHBvcnQgY2xhc3MgTWVzaFJlbmRlcmVyQ29tcG9uZW50IGV4dGVuZHMgQ29tcG9uZW50IHtcbiAgcHJpdmF0ZSBfX2RpZmZ1c2VDdWJlTWFwPzogQ3ViZVRleHR1cmUgfCBSZW5kZXJUYXJnZXRUZXh0dXJlQ3ViZTtcbiAgcHJpdmF0ZSBfX3NwZWN1bGFyQ3ViZU1hcD86IEN1YmVUZXh0dXJlIHwgUmVuZGVyVGFyZ2V0VGV4dHVyZUN1YmU7XG4gIHByaXZhdGUgX19zaGVlbkN1YmVNYXA/OiBDdWJlVGV4dHVyZSB8IFJlbmRlclRhcmdldFRleHR1cmVDdWJlO1xuICBwcml2YXRlIF9fZGlmZnVzZUN1YmVNYXBDb250cmlidXRpb24gPSAxLjA7XG4gIHByaXZhdGUgX19zcGVjdWxhckN1YmVNYXBDb250cmlidXRpb24gPSAxLjA7XG4gIHByaXZhdGUgX19yb3RhdGlvbk9mQ3ViZU1hcCA9IDA7XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19jZ0FwaVJlbmRlcmluZ1N0cmF0ZWd5TWFwOiBNYXA8T2JqZWN0VUlELCBDR0FQSVN0cmF0ZWd5PiA9IG5ldyBNYXAoKTtcbiAgc3RhdGljIF9fc2hhZGVyUHJvZ3JhbUhhbmRsZU9mUHJpbWl0aXZlT2JqZWN0VWlkczogTWFwPE9iamVjdFVJRCwgQ0dBUElSZXNvdXJjZUhhbmRsZT4gPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgX191cGRhdGVDb3VudCA9IDA7XG4gIHByaXZhdGUgc3RhdGljIF9fdXBkYXRlQ291bnQgPSAwO1xuICBwdWJsaWMgc3RhdGljIF9pc0ZydXN0dW1DdWxsaW5nRW5hYmxlZCA9IHRydWU7XG4gIC8qKiBNb25vdG9uaWMgaWQgb2YgdGhlIGxhdGVzdCBjdWxsaW5nIHBhc3MsIHVzZWQgYXMgYSBwZXItbWVzaCB2aXNpdCBzdGFtcC4gKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19jdWxsaW5nSWRDb3VudGVyID0gMDtcblxuICBwcml2YXRlIF9fZmluZ2VyUHJpbnQgPSAnJztcbiAgcHJpdmF0ZSBfX2ZpbmdlclByaW50SWQgPSAwO1xuICAvKipcbiAgICogSW50ZXJuZWQgaWRzIG9mIG1lc2ggcmVuZGVyZXIgZmluZ2VycHJpbnRzLiBUaGUgZmluZ2VycHJpbnQgY2hhbmdlcyBvbmx5IHdoZW4gdGhlIElCTCBjdWJlXG4gICAqIG1hcHMgY2hhbmdlLCBhbmQgdHdvIG1lc2ggcmVuZGVyZXJzIHdpdGggdGhlIHNhbWUgY3ViZSBtYXBzIG11c3Qgc2hhcmUgYSBtdWx0aS1kcmF3IGJhdGNoLFxuICAgKiBzbyB0aGUgaWQgaXMgaW50ZXJuZWQgYnkgdmFsdWUgaW5zdGVhZCBvZiBiZWluZyB1bmlxdWUgcGVyIGNvbXBvbmVudC5cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZmluZ2VyUHJpbnRJZHMgPSBuZXcgTWFwPHN0cmluZywgbnVtYmVyPigpO1xuICBwcml2YXRlIHN0YXRpYyBfX25leHRGaW5nZXJQcmludElkID0gMDtcblxuICAvKipcbiAgICogUmVuZGVyZXJzIHdob3NlIG1lc2ggd2FzIGFzc2lnbmVkLCByZXBsYWNlZCBvciB3aG9zZSB2ZXJ0ZXggZGF0YSBjaGFuZ2VkIGFuZCB0aGF0IHN0aWxsXG4gICAqIGhhdmUgdG8gdmlzaXQgdGhlIExvYWQgc3RhZ2UuIFJlcG9ydGVkIHRvIHRoZSBFbmdpbmUgc28gdGhhdCB0aGUgTG9hZCBzdGFnZSBydW5zIGV2ZW4gd2hpbGVcbiAgICogdGhlIHNjZW5lIGlzIG90aGVyd2lzZSBzdGF0aWMgKHNlZSBgaGFzUGVuZGluZ0xvYWRgKS5cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fcGVuZGluZ0xvYWRTZXQ6IFNldDxNZXNoUmVuZGVyZXJDb21wb25lbnQ+ID0gbmV3IFNldCgpO1xuXG4gIC8qKiBQZXItcmVuZGVyLXBhc3Mgc2NyYXRjaCBidWZmZXJzIHJldXNlZCBieSBzb3J0XyRyZW5kZXIgdG8gYXZvaWQgcGVyLWZyYW1lIGFsbG9jYXRpb25zLiAqL1xuICBwcml2YXRlIHN0YXRpYyBfX3NvcnRTY3JhdGNoTWFwOiBXZWFrTWFwPFJlbmRlclBhc3MsIE1lc2hSZW5kZXJlclNvcnRTY3JhdGNoPiA9IG5ldyBXZWFrTWFwKCk7XG5cbiAgLyoqIE1lbW9pemVkIHJlbmRlcmluZyBzdHJhdGVneSBmb3IgY29tbW9uXyRwcmVyZW5kZXIgKHRoZSBob3QgcGF0aCBydW5zIG9uY2UgcGVyIGZyYW1lKS4gKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19wcmVyZW5kZXJTdHJhdGVneUVuZ2luZVVpZDogT2JqZWN0VUlEID0gLTE7XG4gIHByaXZhdGUgc3RhdGljIF9fcHJlcmVuZGVyU3RyYXRlZ3k6IENHQVBJU3RyYXRlZ3kgfCB1bmRlZmluZWQ7XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBuZXcgTWVzaFJlbmRlcmVyQ29tcG9uZW50IGluc3RhbmNlLlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZVxuICAgKiBAcGFyYW0gZW50aXR5VWlkIC0gVGhlIHVuaXF1ZSBpZGVudGlmaWVyIG9mIHRoZSBlbnRpdHkgdGhpcyBjb21wb25lbnQgYmVsb25ncyB0b1xuICAgKiBAcGFyYW0gY29tcG9uZW50U2lkIC0gVGhlIGNvbXBvbmVudCdzIHN5c3RlbSBpZGVudGlmaWVyXG4gICAqIEBwYXJhbSBlbnRpdHlSZXBvc2l0b3J5IC0gVGhlIHJlcG9zaXRvcnkgbWFuYWdpbmcgZW50aXRpZXNcbiAgICogQHBhcmFtIGlzUmVVc2UgLSBXaGV0aGVyIHRoaXMgY29tcG9uZW50IGlzIGJlaW5nIHJldXNlZCBmcm9tIGEgcG9vbFxuICAgKi9cbiAgY29uc3RydWN0b3IoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgZW50aXR5VWlkOiBFbnRpdHlVSUQsXG4gICAgY29tcG9uZW50U2lkOiBDb21wb25lbnRTSUQsXG4gICAgZW50aXR5UmVwb3NpdG9yeTogRW50aXR5UmVwb3NpdG9yeSxcbiAgICBpc1JlVXNlOiBib29sZWFuXG4gICkge1xuICAgIHN1cGVyKGVuZ2luZSwgZW50aXR5VWlkLCBjb21wb25lbnRTaWQsIGVudGl0eVJlcG9zaXRvcnksIGlzUmVVc2UpO1xuICAgIHRoaXMuY2FsY0ZpbmdlclByaW50KCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY29tcG9uZW50IHR5cGUgSUQgZm9yIE1lc2hSZW5kZXJlckNvbXBvbmVudC5cbiAgICogQHJldHVybnMgVGhlIGNvbXBvbmVudCB0eXBlIElEXG4gICAqL1xuICBzdGF0aWMgZ2V0IGNvbXBvbmVudFRJRCgpIHtcbiAgICByZXR1cm4gV2VsbEtub3duQ29tcG9uZW50VElEcy5NZXNoUmVuZGVyZXJDb21wb25lbnRUSUQ7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY29tcG9uZW50IHR5cGUgSUQgZm9yIHRoaXMgaW5zdGFuY2UuXG4gICAqIEByZXR1cm5zIFRoZSBjb21wb25lbnQgdHlwZSBJRFxuICAgKi9cbiAgZ2V0IGNvbXBvbmVudFRJRCgpOiBDb21wb25lbnRUSUQge1xuICAgIHJldHVybiBXZWxsS25vd25Db21wb25lbnRUSURzLk1lc2hSZW5kZXJlckNvbXBvbmVudFRJRDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBkaWZmdXNlIGN1YmUgbWFwIHVzZWQgZm9yIElCTCBsaWdodGluZy5cbiAgICogQHJldHVybnMgVGhlIGRpZmZ1c2UgY3ViZSBtYXAgdGV4dHVyZSBvciB1bmRlZmluZWQgaWYgbm90IHNldFxuICAgKi9cbiAgZ2V0IGRpZmZ1c2VDdWJlTWFwKCkge1xuICAgIHJldHVybiB0aGlzLl9fZGlmZnVzZUN1YmVNYXA7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgc3BlY3VsYXIgY3ViZSBtYXAgdXNlZCBmb3IgSUJMIGxpZ2h0aW5nLlxuICAgKiBAcmV0dXJucyBUaGUgc3BlY3VsYXIgY3ViZSBtYXAgdGV4dHVyZSBvciB1bmRlZmluZWQgaWYgbm90IHNldFxuICAgKi9cbiAgZ2V0IHNwZWN1bGFyQ3ViZU1hcCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3NwZWN1bGFyQ3ViZU1hcDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBzaGVlbiBjdWJlIG1hcCB1c2VkIGZvciBJQkwgbGlnaHRpbmcuXG4gICAqIEByZXR1cm5zIFRoZSBzaGVlbiBjdWJlIG1hcCB0ZXh0dXJlIG9yIHVuZGVmaW5lZCBpZiBub3Qgc2V0XG4gICAqL1xuICBnZXQgc2hlZW5DdWJlTWFwKCkge1xuICAgIHJldHVybiB0aGlzLl9fc2hlZW5DdWJlTWFwO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHVwZGF0ZSBjb3VudCBmb3IgdGhpcyBjb21wb25lbnQgaW5zdGFuY2UuXG4gICAqIEByZXR1cm5zIFRoZSBjdXJyZW50IHVwZGF0ZSBjb3VudFxuICAgKi9cbiAgZ2V0IHVwZGF0ZUNvdW50KCkge1xuICAgIHJldHVybiB0aGlzLl9fdXBkYXRlQ291bnQ7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgZ2xvYmFsIHVwZGF0ZSBjb3VudCBmb3IgYWxsIE1lc2hSZW5kZXJlckNvbXBvbmVudCBpbnN0YW5jZXMuXG4gICAqIEByZXR1cm5zIFRoZSBnbG9iYWwgdXBkYXRlIGNvdW50XG4gICAqL1xuICBzdGF0aWMgZ2V0IHVwZGF0ZUNvdW50KCkge1xuICAgIHJldHVybiBNZXNoUmVuZGVyZXJDb21wb25lbnQuX191cGRhdGVDb3VudDtcbiAgfVxuXG4gIC8qKlxuICAgKiBXaGV0aGVyIGFueSBtZXNoIHJlbmRlcmVyIHN0aWxsIGhhcyB0byB2aXNpdCB0aGUgTG9hZCBzdGFnZS5cbiAgICpcbiAgICogVGhlIEVuZ2luZSBza2lwcyB0aGUgTG9hZCBhbmQgTG9naWMgc3RhZ2VzIHdoaWxlIG5vdGhpbmcgY2hhbmdlZC4gQSBtZXNoIGFzc2lnbmVkIG9yIHJlcGxhY2VkXG4gICAqIGFmdGVyIGl0cyByZW5kZXJlciB3YXMgbG9hZGVkIChgTWVzaENvbXBvbmVudC5zZXRNZXNoYCkgc3RpbGwgbmVlZHMgdGhlIExvYWQgc3RhZ2UgdG8gY3JlYXRlXG4gICAqIGl0cyBHUFUgdmVydGV4IGRhdGEsIHNvIHRoZSBFbmdpbmUgaW5jbHVkZXMgdGhpcyBzdGF0ZSBpbiBpdHMgc3RhZ2UgZ2F0ZS4gQSBjb3VudGVyIGlzIG5vdFxuICAgKiBlbm91Z2ggZm9yIHRoaXM6IHRoZSBFbmdpbmUgcmVjb3JkcyBpdHMgY291bnRlcnMgYXQgdGhlIGVuZCBvZiBhIGZyYW1lLCB3aGljaCB3b3VsZCBzd2FsbG93IGFcbiAgICogY2hhbmdlIG1hZGUgbGF0ZXIgaW4gdGhhdCBzYW1lIGZyYW1lIChmb3IgZXhhbXBsZSBmcm9tIHRoZSBMb2dpYyBzdGFnZSkuXG4gICAqXG4gICAqIEByZXR1cm5zIFRydWUgd2hpbGUgYXQgbGVhc3Qgb25lIHJlbmRlcmVyIGlzIHdhaXRpbmcgZm9yIHRoZSBMb2FkIHN0YWdlXG4gICAqL1xuICBzdGF0aWMgZ2V0IGhhc1BlbmRpbmdMb2FkKCkge1xuICAgIHJldHVybiBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19wZW5kaW5nTG9hZFNldC5zaXplID4gMDtcbiAgfVxuXG4gIC8qKlxuICAgKiBNYXJrcyB0aGlzIHJlbmRlcmVyIGFzIG5lZWRpbmcgdGhlIExvYWQgc3RhZ2UgYmVjYXVzZSBpdHMgbWVzaCB3YXMgYXNzaWduZWQsIHJlcGxhY2VkIG9yIGl0c1xuICAgKiB2ZXJ0ZXggZGF0YSBjaGFuZ2VkLiBUaGUgcmVuZGVyZXIgaXMgcHJvY2Vzc2VkIGJ5IHRoZSBuZXh0IExvYWQgc3RhZ2UsIHdoaWNoIGFsc28gcnVucyB3aGlsZVxuICAgKiB0aGUgc2NlbmUgaXMgb3RoZXJ3aXNlIHN0YXRpYyAoc2VlIGBoYXNQZW5kaW5nTG9hZGApLlxuICAgKi9cbiAgbWFya05lZWRzTG9hZCgpOiB2b2lkIHtcbiAgICB0aGlzLl9fdXBkYXRlQ291bnQrKztcbiAgICAvLyBSZW5kZXIgYnVuZGxlcyByZWNvcmRlZCBiZWZvcmUgdGhpcyBwb2ludCBtYXkgb21pdCB0aGUgbWVzaCAoaXQgaGFkIG5vIHZlcnRleCBkYXRhIHlldCkgb3JcbiAgICAvLyBkcmF3IHRoZSBwcmV2aW91cyBtZXNoLCBzbyB0aGV5IGhhdmUgdG8gYmUgcmVjb3JkZWQgYWdhaW4gYWZ0ZXIgdGhlIExvYWQgc3RhZ2UgZmluaXNoZWQuXG4gICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fdXBkYXRlQ291bnQrKztcbiAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19wZW5kaW5nTG9hZFNldC5hZGQodGhpcyk7XG4gICAgdGhpcy5tb3ZlU3RhZ2VUbyhQcm9jZXNzU3RhZ2UuTG9hZCk7XG4gIH1cblxuICAvKipcbiAgICogUmVtb3ZlcyB0aGlzIHJlbmRlcmVyIGZyb20gdGhlIHNldCB0aGF0IGtlZXBzIHRoZSBMb2FkIHN0YWdlIHJ1bm5pbmcuXG4gICAqL1xuICBwcml2YXRlIF9fY2xlYXJQZW5kaW5nTG9hZCgpOiB2b2lkIHtcbiAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19wZW5kaW5nTG9hZFNldC5kZWxldGUodGhpcyk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY29udHJpYnV0aW9uIGZhY3RvciBmb3IgdGhlIGRpZmZ1c2UgY3ViZSBtYXAgaW4gSUJMIGNhbGN1bGF0aW9ucy5cbiAgICogQHJldHVybnMgVGhlIGRpZmZ1c2UgY3ViZSBtYXAgY29udHJpYnV0aW9uIGZhY3RvciAoMC4wIHRvIDEuMClcbiAgICovXG4gIGdldCBkaWZmdXNlQ3ViZU1hcENvbnRyaWJ1dGlvbigpIHtcbiAgICByZXR1cm4gdGhpcy5fX2RpZmZ1c2VDdWJlTWFwQ29udHJpYnV0aW9uO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGNvbnRyaWJ1dGlvbiBmYWN0b3IgZm9yIHRoZSBkaWZmdXNlIGN1YmUgbWFwIGluIElCTCBjYWxjdWxhdGlvbnMuXG4gICAqIEBwYXJhbSBjb250cmlidXRpb24gLSBUaGUgY29udHJpYnV0aW9uIGZhY3RvciAoMC4wIHRvIDEuMClcbiAgICovXG4gIHNldCBkaWZmdXNlQ3ViZU1hcENvbnRyaWJ1dGlvbihjb250cmlidXRpb246IG51bWJlcikge1xuICAgIHRoaXMuX19kaWZmdXNlQ3ViZU1hcENvbnRyaWJ1dGlvbiA9IGNvbnRyaWJ1dGlvbjtcbiAgICB0aGlzLl9fdXBkYXRlQ291bnQrKztcbiAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX191cGRhdGVDb3VudCsrO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGNvbnRyaWJ1dGlvbiBmYWN0b3IgZm9yIHRoZSBzcGVjdWxhciBjdWJlIG1hcCBpbiBJQkwgY2FsY3VsYXRpb25zLlxuICAgKiBAcmV0dXJucyBUaGUgc3BlY3VsYXIgY3ViZSBtYXAgY29udHJpYnV0aW9uIGZhY3RvciAoMC4wIHRvIDEuMClcbiAgICovXG4gIGdldCBzcGVjdWxhckN1YmVNYXBDb250cmlidXRpb24oKSB7XG4gICAgcmV0dXJuIHRoaXMuX19zcGVjdWxhckN1YmVNYXBDb250cmlidXRpb247XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgY29udHJpYnV0aW9uIGZhY3RvciBmb3IgdGhlIHNwZWN1bGFyIGN1YmUgbWFwIGluIElCTCBjYWxjdWxhdGlvbnMuXG4gICAqIEBwYXJhbSBjb250cmlidXRpb24gLSBUaGUgY29udHJpYnV0aW9uIGZhY3RvciAoMC4wIHRvIDEuMClcbiAgICovXG4gIHNldCBzcGVjdWxhckN1YmVNYXBDb250cmlidXRpb24oY29udHJpYnV0aW9uOiBudW1iZXIpIHtcbiAgICB0aGlzLl9fc3BlY3VsYXJDdWJlTWFwQ29udHJpYnV0aW9uID0gY29udHJpYnV0aW9uO1xuICAgIHRoaXMuX191cGRhdGVDb3VudCsrO1xuICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX3VwZGF0ZUNvdW50Kys7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgcm90YXRpb24gYW5nbGUgb2YgdGhlIGN1YmUgbWFwIGluIHJhZGlhbnMuXG4gICAqIEByZXR1cm5zIFRoZSByb3RhdGlvbiBhbmdsZSBpbiByYWRpYW5zXG4gICAqL1xuICBnZXQgcm90YXRpb25PZkN1YmVNYXAoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19yb3RhdGlvbk9mQ3ViZU1hcDtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSByb3RhdGlvbiBhbmdsZSBvZiB0aGUgY3ViZSBtYXAgaW4gcmFkaWFucy5cbiAgICogQHBhcmFtIHJvdGF0aW9uIC0gVGhlIHJvdGF0aW9uIGFuZ2xlIGluIHJhZGlhbnNcbiAgICovXG4gIHNldCByb3RhdGlvbk9mQ3ViZU1hcChyb3RhdGlvbjogbnVtYmVyKSB7XG4gICAgdGhpcy5fX3JvdGF0aW9uT2ZDdWJlTWFwID0gcm90YXRpb247XG4gICAgdGhpcy5fX3VwZGF0ZUNvdW50Kys7XG4gICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fdXBkYXRlQ291bnQrKztcbiAgfVxuXG4gIC8qKlxuICAgKiBDYWxjdWxhdGVzIGFuZCB1cGRhdGVzIHRoZSBmaW5nZXJwcmludCBmb3IgdGhpcyBjb21wb25lbnQgYmFzZWQgb24gY3VycmVudCBjdWJlIG1hcCBzZXR0aW5ncy5cbiAgICogVGhlIGZpbmdlcnByaW50IGlzIHVzZWQgZm9yIGNhY2hpbmcgYW5kIG9wdGltaXphdGlvbiBwdXJwb3Nlcy5cbiAgICovXG4gIGNhbGNGaW5nZXJQcmludCgpIHtcbiAgICB0aGlzLl9fZmluZ2VyUHJpbnQgPSBgJHt0aGlzLl9fZGlmZnVzZUN1YmVNYXAgIT0gbnVsbCA/IHRoaXMuX19kaWZmdXNlQ3ViZU1hcC50ZXh0dXJlVUlEIDogLTF9ICR7dGhpcy5fX3NwZWN1bGFyQ3ViZU1hcCAhPSBudWxsID8gdGhpcy5fX3NwZWN1bGFyQ3ViZU1hcC50ZXh0dXJlVUlEIDogLTF9ICR7dGhpcy5fX3NoZWVuQ3ViZU1hcCAhPSBudWxsID8gdGhpcy5fX3NoZWVuQ3ViZU1hcC50ZXh0dXJlVUlEIDogLTF9YDtcbiAgICB0aGlzLl9fZmluZ2VyUHJpbnRJZCA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2ludGVybkZpbmdlclByaW50SWQodGhpcy5fX2ZpbmdlclByaW50KTtcbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIF9faW50ZXJuRmluZ2VyUHJpbnRJZChmaW5nZXJQcmludDogc3RyaW5nKTogbnVtYmVyIHtcbiAgICBsZXQgaWQgPSBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19maW5nZXJQcmludElkcy5nZXQoZmluZ2VyUHJpbnQpO1xuICAgIGlmIChpZCA9PSBudWxsKSB7XG4gICAgICBpZCA9ICsrTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fbmV4dEZpbmdlclByaW50SWQ7XG4gICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19maW5nZXJQcmludElkcy5zZXQoZmluZ2VyUHJpbnQsIGlkKTtcbiAgICB9XG4gICAgcmV0dXJuIGlkO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGN1cnJlbnQgZmluZ2VycHJpbnQgb2YgdGhpcyBjb21wb25lbnQuXG4gICAqIEByZXR1cm5zIFRoZSBmaW5nZXJwcmludCBzdHJpbmdcbiAgICovXG4gIGdldEZpbmdlclByaW50KCkge1xuICAgIHJldHVybiB0aGlzLl9fZmluZ2VyUHJpbnQ7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgaW50ZXJuZWQgbnVtZXJpYyBpZCBvZiB0aGUgZmluZ2VycHJpbnQuIE51bWVyaWMgaWRzIGtlZXAgdGhlIHBlci1mcmFtZVxuICAgKiBtdWx0aS1kcmF3IHN0YXRlIGtleXMgY2hlYXAgdG8gY29tcGFyZS5cbiAgICogQHJldHVybnMgVGhlIGZpbmdlcnByaW50IGlkXG4gICAqL1xuICBnZXRGaW5nZXJQcmludElkKCkge1xuICAgIHJldHVybiB0aGlzLl9fZmluZ2VyUHJpbnRJZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBJQkwgKEltYWdlLUJhc2VkIExpZ2h0aW5nKSBjdWJlIG1hcHMgZm9yIHRoaXMgbWVzaCByZW5kZXJlci5cbiAgICogQHBhcmFtIGRpZmZ1c2VDdWJlVGV4dHVyZSAtIFRoZSBkaWZmdXNlIGN1YmUgbWFwIHRleHR1cmUgZm9yIElCTFxuICAgKiBAcGFyYW0gc3BlY3VsYXJDdWJlVGV4dHVyZSAtIFRoZSBzcGVjdWxhciBjdWJlIG1hcCB0ZXh0dXJlIGZvciBJQkxcbiAgICogQHBhcmFtIHNoZWVuQ3ViZVRleHR1cmUgLSBPcHRpb25hbCBzaGVlbiBjdWJlIG1hcCB0ZXh0dXJlIGZvciBJQkxcbiAgICovXG4gIHNldElCTEN1YmVNYXAoXG4gICAgZGlmZnVzZUN1YmVUZXh0dXJlOiBDdWJlVGV4dHVyZSB8IFJlbmRlclRhcmdldFRleHR1cmVDdWJlLFxuICAgIHNwZWN1bGFyQ3ViZVRleHR1cmU6IEN1YmVUZXh0dXJlIHwgUmVuZGVyVGFyZ2V0VGV4dHVyZUN1YmUsXG4gICAgc2hlZW5DdWJlVGV4dHVyZT86IEN1YmVUZXh0dXJlIHwgUmVuZGVyVGFyZ2V0VGV4dHVyZUN1YmVcbiAgKSB7XG4gICAgaWYgKGRpZmZ1c2VDdWJlVGV4dHVyZSA9PSBudWxsIHx8IHNwZWN1bGFyQ3ViZVRleHR1cmUgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIHRoaXMuX19kaWZmdXNlQ3ViZU1hcCA9IGRpZmZ1c2VDdWJlVGV4dHVyZTtcbiAgICB0aGlzLl9fc3BlY3VsYXJDdWJlTWFwID0gc3BlY3VsYXJDdWJlVGV4dHVyZTtcbiAgICB0aGlzLl9fc2hlZW5DdWJlTWFwID0gc2hlZW5DdWJlVGV4dHVyZTtcblxuICAgIHRoaXMuY2FsY0ZpbmdlclByaW50KCk7XG5cbiAgICB0aGlzLl9fdXBkYXRlQ291bnQrKztcbiAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX191cGRhdGVDb3VudCsrO1xuICB9XG5cbiAgLyoqXG4gICAqIENvbW1vbiBsb2FkaW5nIG1ldGhvZCB0aGF0IGluaXRpYWxpemVzIHRoZSByZW5kZXJpbmcgc3RyYXRlZ3kgYmFzZWQgb24gdGhlIHJlbmRlciBiYWNrZW5kLlxuICAgKiBUaGlzIG1ldGhvZCBzZXRzIHVwIGVpdGhlciBXZWJHUFUgb3IgV2ViR0wgcmVuZGVyaW5nIHN0cmF0ZWdpZXMuXG4gICAqIEBwYXJhbSByZW5kZXJCYWNrZW5kIC0gVGhlIHJlbmRlciBiYWNrZW5kIHRvIHVzZSAoV2ViR1BVIG9yIFdlYkdMKVxuICAgKi9cbiAgc3RhdGljIGNvbW1vbl8kbG9hZCh7IHJlbmRlckJhY2tlbmQsIGVuZ2luZSB9OiB7IHJlbmRlckJhY2tlbmQ6IFJlbmRlckJhY2tlbmRFbnVtOyBlbmdpbmU6IEVuZ2luZSB9KSB7XG4gICAgY29uc3QgbW9kdWxlTWFuYWdlciA9IE1vZHVsZU1hbmFnZXIuZ2V0SW5zdGFuY2UoKTtcbiAgICBjb25zdCBlbmdpbmVVaWQgPSBlbmdpbmUub2JqZWN0VUlEO1xuXG4gICAgLy8gU3RyYXRlZ3lcbiAgICBpZiAocmVuZGVyQmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHUFUpIHtcbiAgICAgIGNvbnN0IG1vZHVsZU5hbWUgPSAnd2ViZ3B1JztcbiAgICAgIGNvbnN0IHdlYmdwdU1vZHVsZSA9IG1vZHVsZU1hbmFnZXIuZ2V0TW9kdWxlKG1vZHVsZU5hbWUpISBhcyBSbldlYkdwdTtcbiAgICAgIGlmICghTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fY2dBcGlSZW5kZXJpbmdTdHJhdGVneU1hcC5oYXMoZW5naW5lVWlkKSkge1xuICAgICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19jZ0FwaVJlbmRlcmluZ1N0cmF0ZWd5TWFwLnNldChlbmdpbmVVaWQsIHdlYmdwdU1vZHVsZS5XZWJHcHVTdHJhdGVneUJhc2ljLmluaXQoZW5naW5lKSk7XG4gICAgICB9XG4gICAgICAoTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fY2dBcGlSZW5kZXJpbmdTdHJhdGVneU1hcC5nZXQoZW5naW5lVWlkKSBhcyBXZWJHcHVTdHJhdGVneUJhc2ljKS5jb21tb25fJGxvYWQoKTtcbiAgICB9IGVsc2Uge1xuICAgICAgY29uc3QgbW9kdWxlTmFtZSA9ICd3ZWJnbCc7XG4gICAgICBjb25zdCB3ZWJnbE1vZHVsZSA9IG1vZHVsZU1hbmFnZXIuZ2V0TW9kdWxlKG1vZHVsZU5hbWUpISBhcyBSbldlYkdMO1xuICAgICAgaWYgKCFNZXNoUmVuZGVyZXJDb21wb25lbnQuX19jZ0FwaVJlbmRlcmluZ1N0cmF0ZWd5TWFwLmhhcyhlbmdpbmVVaWQpKSB7XG4gICAgICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2NnQXBpUmVuZGVyaW5nU3RyYXRlZ3lNYXAuc2V0KFxuICAgICAgICAgIGVuZ2luZVVpZCxcbiAgICAgICAgICB3ZWJnbE1vZHVsZS5nZXRSZW5kZXJpbmdTdHJhdGVneShlbmdpbmUsIHJlbmRlckJhY2tlbmQpXG4gICAgICAgICk7XG4gICAgICB9XG4gICAgICAoTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fY2dBcGlSZW5kZXJpbmdTdHJhdGVneU1hcC5nZXQoZW5naW5lVWlkKSBhcyBXZWJHTFN0cmF0ZWd5KS5jb21tb25fJGxvYWQoKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogTG9hZHMgYW5kIGluaXRpYWxpemVzIHRoaXMgbWVzaCByZW5kZXJlciBjb21wb25lbnQuXG4gICAqIFNldHMgdXAgdGhlIGNvbXBvbmVudCBmb3IgcmVuZGVyaW5nIGJ5IGxvYWRpbmcgdGhlIGFzc29jaWF0ZWQgbWVzaC5cbiAgICovXG4gICRsb2FkKCkge1xuICAgIGNvbnN0IG1lc2hDb21wb25lbnQgPSB0aGlzLmVudGl0eS50cnlUb0dldE1lc2goKTtcbiAgICBpZiAobWVzaENvbXBvbmVudD8ubWVzaCA9PSBudWxsKSB7XG4gICAgICAvLyBOb3RoaW5nIHRvIGxvYWQgeWV0LiBNZXNoQ29tcG9uZW50LnNldE1lc2ggbWFya3MgdGhpcyByZW5kZXJlciBhZ2FpbiB3aGVuIGEgbWVzaCBpcyBzZXQuXG4gICAgICB0aGlzLl9fY2xlYXJQZW5kaW5nTG9hZCgpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IHN0cmF0ZWd5ID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fY2dBcGlSZW5kZXJpbmdTdHJhdGVneU1hcC5nZXQodGhpcy5fX2VuZ2luZS5vYmplY3RVSUQpO1xuICAgIGlmIChzdHJhdGVneSA9PSBudWxsKSB7XG4gICAgICAvLyBUaGUgYmFja2VuZCBzdHJhdGVneSBpcyBpbml0aWFsaXplZCBieSBjb21tb25fJGxvYWQuIEtlZXAgdGhlIHJlbmRlcmVyIHBlbmRpbmcgc28gdGhhdCBhXG4gICAgICAvLyBsYXRlciBMb2FkIHBhc3MgcmV0cmllcy5cbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCByZWFkeSA9IHN0cmF0ZWd5LiRsb2FkKG1lc2hDb21wb25lbnQpO1xuICAgIGlmICghcmVhZHkpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgLy8gVGhlIG1lc2ggaXMgZHJhd2FibGUgbm93LiBCdW1wIHRoZSB1cGRhdGUgY291bnQgc28gdGhhdCByZW5kZXIgYnVuZGxlcyByZWNvcmRlZCBiZWZvcmUgdGhlXG4gICAgLy8gTG9hZCBzdGFnZSAod2hpY2ggb21pdCB0aGlzIG1lc2ggb3IgZHJhdyB0aGUgcHJldmlvdXMgbWVzaCkgYXJlIHJlY29yZGVkIGFnYWluLlxuICAgIHRoaXMuX191cGRhdGVDb3VudCsrO1xuICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX3VwZGF0ZUNvdW50Kys7XG4gICAgdGhpcy5fX2NsZWFyUGVuZGluZ0xvYWQoKTtcbiAgICB0aGlzLm1vdmVTdGFnZVRvKFByb2Nlc3NTdGFnZS5Vbmtub3duKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTb3J0cyBhbmQgZmlsdGVycyBtZXNoIGNvbXBvbmVudHMgZm9yIHJlbmRlcmluZyBiYXNlZCBvbiBjYW1lcmEgZnJ1c3R1bSBhbmQgbWF0ZXJpYWwgcHJvcGVydGllcy5cbiAgICogUGVyZm9ybXMgZnJ1c3R1bSBjdWxsaW5nIGFuZCBzb3J0cyBwcmltaXRpdmVzIGJ5IHJlbmRlciBvcmRlciBhbmQgZGVwdGguXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlXG4gICAqIEBwYXJhbSByZW5kZXJQYXNzIC0gVGhlIHJlbmRlciBwYXNzIGNvbnRhaW5pbmcgbWVzaCBjb21wb25lbnRzIGFuZCByZW5kZXJpbmcgY29udGV4dFxuICAgKiBAcmV0dXJucyBBcnJheSBvZiBwcmltaXRpdmUgVUlEcyBzb3J0ZWQgZm9yIG9wdGltYWwgcmVuZGVyaW5nXG4gICAqL1xuICBzdGF0aWMgc29ydF8kcmVuZGVyKGVuZ2luZTogRW5naW5lLCByZW5kZXJQYXNzOiBSZW5kZXJQYXNzKTogQ29tcG9uZW50U0lEW10ge1xuICAgIGNvbnN0IHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5ID0gZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGNvbnN0IG11bHRpRHJhd0dyb3VwVmVyc2lvbiA9XG4gICAgICB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeSAhPSBudWxsID8gd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0TXVsdGlEcmF3UmVwb3NpdG9yeShlbmdpbmUpLnZlcnNpb24gOiAwO1xuICAgIGNvbnN0IHNjcmF0Y2ggPSBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19nZXRTb3J0U2NyYXRjaChyZW5kZXJQYXNzKTtcbiAgICBjb25zdCBpc0dwdUN1bGxpbmdBY3RpdmUgPSBNZXNoUmVuZGVyZXJDb21wb25lbnQuX2lzR3B1Q3VsbGluZ0FjdGl2ZShlbmdpbmUsIHJlbmRlclBhc3MpO1xuICAgIGlmIChcbiAgICAgIFRyYW5zZm9ybUNvbXBvbmVudC5nZXRVcGRhdGVDb3VudChlbmdpbmUpID09PSByZW5kZXJQYXNzLl9sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50ICYmXG4gICAgICBfZ2V0Q2FtZXJhQ29udHJvbGxlclVwZGF0ZUNvdW50KGVuZ2luZSkgPT09IHJlbmRlclBhc3MuX2xhc3RDYW1lcmFDb250cm9sbGVyQ29tcG9uZW50c1VwZGF0ZUNvdW50ICYmXG4gICAgICBTY2VuZUdyYXBoQ29tcG9uZW50LmdldFVwZGF0ZUNvdW50KGVuZ2luZSkgPT09IHJlbmRlclBhc3MuX2xhc3RTY2VuZUdyYXBoQ29tcG9uZW50c1VwZGF0ZUNvdW50ICYmXG4gICAgICBtdWx0aURyYXdHcm91cFZlcnNpb24gPT09IHJlbmRlclBhc3MuX2xhc3RNdWx0aURyYXdHcm91cFZlcnNpb24gJiZcbiAgICAgIGlzR3B1Q3VsbGluZ0FjdGl2ZSA9PT0gc2NyYXRjaC5pc0dwdUN1bGxpbmdBY3RpdmUgJiZcbiAgICAgIGVuZ2luZS5jb25maWcuaXNDb21wdXRlU2tpbm5pbmdFbmFibGVkID09PSBzY3JhdGNoLmlzQ29tcHV0ZVNraW5uaW5nRW5hYmxlZFxuICAgICkge1xuICAgICAgcmV0dXJuIHJlbmRlclBhc3MuX2xhc3RQcmltaXRpdmVVaWRzO1xuICAgIH1cbiAgICBzY3JhdGNoLmlzR3B1Q3VsbGluZ0FjdGl2ZSA9IGlzR3B1Q3VsbGluZ0FjdGl2ZTtcbiAgICAvLyBNZXNoLl9pc0dwdUN1bGxhYmxlIG9mIHRoZSBkZWZvcm1lZCBtZXNoZXMgZGVwZW5kcyBvbiBpdC5cbiAgICBzY3JhdGNoLmlzQ29tcHV0ZVNraW5uaW5nRW5hYmxlZCA9IGVuZ2luZS5jb25maWcuaXNDb21wdXRlU2tpbm5pbmdFbmFibGVkO1xuXG4gICAgLy8gZ2V0IENhbWVyYUNvbXBvbmVudFxuICAgIGxldCBjYW1lcmFDb21wb25lbnQgPSByZW5kZXJQYXNzLmNhbWVyYUNvbXBvbmVudDtcbiAgICAvLyBJZiB0aGUgcmVuZGVyUGFzcyBkb2Vzbid0IGhhdmUgYSBjYW1lcmFDb21wb25lbnQsIHRoZW4gd2UgZ2V0IGl0IG9mIHRoZSBtYWluIGNhbWVyYVxuICAgIGlmIChjYW1lcmFDb21wb25lbnQgPT0gbnVsbCkge1xuICAgICAgY2FtZXJhQ29tcG9uZW50ID0gZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50KFxuICAgICAgICBDYW1lcmFDb21wb25lbnQsXG4gICAgICAgIENhbWVyYUNvbXBvbmVudC5nZXRDdXJyZW50KGVuZ2luZSlcbiAgICAgICkgYXMgQ2FtZXJhQ29tcG9uZW50O1xuICAgIH1cbiAgICBpZiAoY2FtZXJhQ29tcG9uZW50ID09IG51bGwpIHtcbiAgICAgIGNvbnN0IGNhbWVyYUNvbXBvbmVudHMgPSBlbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnRzV2l0aFR5cGUoQ2FtZXJhQ29tcG9uZW50KSBhcyBDYW1lcmFDb21wb25lbnRbXTtcbiAgICAgIGNhbWVyYUNvbXBvbmVudCA9IGNhbWVyYUNvbXBvbmVudHMuZmluZChjID0+IGM/Ll9pc0FsaXZlKSE7XG4gICAgICBDYW1lcmFDb21wb25lbnQuc2V0Q3VycmVudChlbmdpbmUsIGNhbWVyYUNvbXBvbmVudC5jb21wb25lbnRTSUQpO1xuICAgIH1cbiAgICBpZiAocmVuZGVyUGFzcy5pc1ZyUmVuZGVyaW5nKSB7XG4gICAgICBjb25zdCB3ZWJ4clN5c3RlbSA9IGVuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ7XG4gICAgICBpZiAod2VieHJTeXN0ZW0/LmlzV2ViWFJNb2RlKSB7XG4gICAgICAgIGNhbWVyYUNvbXBvbmVudCA9IHdlYnhyU3lzdGVtLl9nZXRDYW1lcmFDb21wb25lbnRBdCgwKSBhcyBDYW1lcmFDb21wb25lbnQ7XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gRnJ1c3R1bUN1bGxpbmcgKHdyaXRlcyBpbnRvIHRoZSByZXVzYWJsZSBwZXItcmVuZGVyLXBhc3Mgc2NyYXRjaCBhcnJheSlcbiAgICBjb25zdCBwcmltaXRpdmVzID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fY3VsbGluZ1dpdGhWaWV3RnJ1c3R1bShcbiAgICAgIGNhbWVyYUNvbXBvbmVudCxcbiAgICAgIHJlbmRlclBhc3MuX29wdGltaXplZE1lc2hDb21wb25lbnRzLFxuICAgICAgc2NyYXRjaC5wcmltaXRpdmVzLFxuICAgICAgc2NyYXRjaCxcbiAgICAgIGlzR3B1Q3VsbGluZ0FjdGl2ZVxuICAgICk7XG5cbiAgICAvLyBBZnRlciBGcnVzdHVtIEN1bGxpbmcsIHJlbW92ZSBkdXBsaWNhdGVkIFByaW1pdGl2ZXNcbiAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19yZW1vdmVEdXBsaWNhdGVkUHJpbWl0aXZlcyhwcmltaXRpdmVzLCBzY3JhdGNoKTtcblxuICAgIC8vIFNvcnQgYnkgc29ydGtleVxuICAgIGlmIChwcmltaXRpdmVzLmxlbmd0aCA+IDEpIHtcbiAgICAgIHByaW1pdGl2ZXMuc29ydChNZXNoUmVuZGVyZXJDb21wb25lbnQuX19jb21wYXJlUHJpbWl0aXZlcyk7XG4gICAgfVxuXG4gICAgbGV0IF9sYXN0T3BhcXVlSW5kZXggPSBwcmltaXRpdmVzLmxlbmd0aCAtIDE7XG4gICAgbGV0IF9sYXN0VHJhbnNsdWNlbnRJbmRleCA9IHByaW1pdGl2ZXMubGVuZ3RoIC0gMTtcbiAgICBsZXQgX2xhc3RCbGVuZFdpdGhaV3JpdGVJbmRleCA9IHByaW1pdGl2ZXMubGVuZ3RoIC0gMTtcbiAgICBsZXQgX2xhc3RCbGVuZFdpdGhvdXRaV3JpdGVJbmRleCA9IHByaW1pdGl2ZXMubGVuZ3RoIC0gMTtcblxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgcHJpbWl0aXZlcy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgcHJpbWl0aXZlID0gcHJpbWl0aXZlc1tpXTtcbiAgICAgIGNvbnN0IHRyYW5zbHVjZW5jeSA9IGlzVHJhbnNsdWNlbnQocHJpbWl0aXZlKTtcbiAgICAgIGlmICh0cmFuc2x1Y2VuY3kpIHtcbiAgICAgICAgX2xhc3RPcGFxdWVJbmRleCA9IGkgLSAxO1xuICAgICAgICBicmVhaztcbiAgICAgIH1cbiAgICAgIGNvbnN0IGJsZW5kV2l0aFpXcml0ZSA9IGlzQmxlbmRXaXRoWldyaXRlKHByaW1pdGl2ZSk7XG4gICAgICBpZiAoYmxlbmRXaXRoWldyaXRlKSB7XG4gICAgICAgIF9sYXN0T3BhcXVlSW5kZXggPSBpIC0gMTtcbiAgICAgICAgYnJlYWs7XG4gICAgICB9XG4gICAgICBjb25zdCBibGVuZFdpdGhvdXRaV3JpdGUgPSBpc0JsZW5kV2l0aG91dFpXcml0ZShwcmltaXRpdmUpO1xuICAgICAgaWYgKGJsZW5kV2l0aG91dFpXcml0ZSkge1xuICAgICAgICBfbGFzdE9wYXF1ZUluZGV4ID0gaSAtIDE7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgIH1cblxuICAgIGZvciAobGV0IGkgPSBfbGFzdE9wYXF1ZUluZGV4ICsgMTsgaSA8IHByaW1pdGl2ZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IHByaW1pdGl2ZXNbaV07XG4gICAgICBjb25zdCBibGVuZFdpdGhaV3JpdGUgPSBpc0JsZW5kV2l0aFpXcml0ZShwcmltaXRpdmUpO1xuICAgICAgaWYgKGJsZW5kV2l0aFpXcml0ZSkge1xuICAgICAgICBfbGFzdFRyYW5zbHVjZW50SW5kZXggPSBpIC0gMTtcbiAgICAgICAgYnJlYWs7XG4gICAgICB9XG4gICAgICBjb25zdCBibGVuZFdpdGhvdXRaV3JpdGUgPSBpc0JsZW5kV2l0aG91dFpXcml0ZShwcmltaXRpdmUpO1xuICAgICAgaWYgKGJsZW5kV2l0aG91dFpXcml0ZSkge1xuICAgICAgICBfbGFzdFRyYW5zbHVjZW50SW5kZXggPSBpIC0gMTtcbiAgICAgICAgYnJlYWs7XG4gICAgICB9XG4gICAgfVxuXG4gICAgZm9yIChsZXQgaSA9IF9sYXN0VHJhbnNsdWNlbnRJbmRleCArIDE7IGkgPCBwcmltaXRpdmVzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBwcmltaXRpdmUgPSBwcmltaXRpdmVzW2ldO1xuICAgICAgY29uc3QgYmxlbmRXaXRob3V0WldyaXRlID0gaXNCbGVuZFdpdGhvdXRaV3JpdGUocHJpbWl0aXZlKTtcbiAgICAgIGlmIChibGVuZFdpdGhvdXRaV3JpdGUpIHtcbiAgICAgICAgX2xhc3RCbGVuZFdpdGhaV3JpdGVJbmRleCA9IGkgLSAxO1xuICAgICAgICBicmVhaztcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBSZW9yZGVyIHRoZSBvcGFxdWUgcmFuZ2UgYnkgZWZmZWN0aXZlIG1hdGVyaWFsIChhbmQgbXVsdGktZHJhdyBncm91cCkgc28gdGhhdFxuICAgIC8vIGNvbnNlY3V0aXZlIGRyYXdzIHNoYXJlIHRoZWlyIEdQVSBzdGF0ZSBhbmQgY2FuIGJlIG1lcmdlZCBieSBXRUJHTF9tdWx0aV9kcmF3LlxuICAgIC8vIE9wYXF1ZSBkcmF3cyBhcmUgZGVwdGggdGVzdGVkLCBzbyB0aGlzIHJlb3JkZXIgaXMgc2FmZS4gVHJhbnNsdWNlbnQvYmxlbmQgYnVja2V0c1xuICAgIC8vIGtlZXAgdGhlaXIgZGlzdGFuY2Ugb3JkZXIuXG4gICAgaWYgKFxuICAgICAgX2xhc3RPcGFxdWVJbmRleCA+IDAgJiZcbiAgICAgIGVuZ2luZS5jb25maWcuaXNNdWx0aURyYXdFbmFibGVkICYmXG4gICAgICBSZW5kZXJCYWNrZW5kLmlzV2ViR0wyQmFja2VuZChlbmdpbmUuZW5naW5lU3RhdGUuY3VycmVudFJlbmRlckJhY2tlbmQpXG4gICAgKSB7XG4gICAgICBjb25zdCBvcGFxdWVDb3VudCA9IF9sYXN0T3BhcXVlSW5kZXggKyAxO1xuICAgICAgY29uc3Qga2V5ZWQgPSBzY3JhdGNoLmtleWVkUHJpbWl0aXZlcztcbiAgICAgIGlmIChrZXllZC5sZW5ndGggPCBvcGFxdWVDb3VudCkge1xuICAgICAgICBmb3IgKGxldCBpID0ga2V5ZWQubGVuZ3RoOyBpIDwgb3BhcXVlQ291bnQ7IGkrKykge1xuICAgICAgICAgIGtleWVkLnB1c2goeyBwcmltaXRpdmU6IG51bGwsIGtleUlkOiAwLCBpbmRleDogMCB9KTtcbiAgICAgICAgfVxuICAgICAgfSBlbHNlIHtcbiAgICAgICAga2V5ZWQubGVuZ3RoID0gb3BhcXVlQ291bnQ7XG4gICAgICB9XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IG9wYXF1ZUNvdW50OyBpKyspIHtcbiAgICAgICAgY29uc3QgcHJpbWl0aXZlID0gcHJpbWl0aXZlc1tpXTtcbiAgICAgICAgY29uc3QgbWF0ZXJpYWwgPSByZW5kZXJQYXNzLmdldEFwcHJvcHJpYXRlTWF0ZXJpYWwocHJpbWl0aXZlKTtcbiAgICAgICAgY29uc3QgZW50cnkgPSBrZXllZFtpXTtcbiAgICAgICAgZW50cnkucHJpbWl0aXZlID0gcHJpbWl0aXZlO1xuICAgICAgICBlbnRyeS5pbmRleCA9IGk7XG4gICAgICAgIGVudHJ5LmtleUlkID1cbiAgICAgICAgICBnZXRNdWx0aURyYXdTdGF0ZUtleUlkKHByaW1pdGl2ZSwgbWF0ZXJpYWwsIGdldFByaW1pdGl2ZU1lc2hSZW5kZXJlckZpbmdlclByaW50SWQocHJpbWl0aXZlKSkgPz9cbiAgICAgICAgICAtKG1hdGVyaWFsLm1hdGVyaWFsVUlEICsgMSk7XG4gICAgICB9XG4gICAgICBrZXllZC5zb3J0KChhLCBiKSA9PiBhLmtleUlkIC0gYi5rZXlJZCB8fCBhLmluZGV4IC0gYi5pbmRleCk7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IG9wYXF1ZUNvdW50OyBpKyspIHtcbiAgICAgICAgcHJpbWl0aXZlc1tpXSA9IGtleWVkW2ldLnByaW1pdGl2ZSE7XG4gICAgICB9XG4gICAgfVxuXG4gICAgY29uc3QgcHJpbWl0aXZlVWlkcyA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2NyZWF0ZVByaW1pdGl2ZVVpZHMocHJpbWl0aXZlcyk7XG5cbiAgICBsZXQgcmVzdWx0Q2hhbmdlZCA9IGZhbHNlO1xuICAgIGlmIChfbGFzdE9wYXF1ZUluZGV4ICE9PSByZW5kZXJQYXNzLl9sYXN0T3BhcXVlSW5kZXgpIHtcbiAgICAgIHJlbmRlclBhc3MuX2xhc3RPcGFxdWVJbmRleCA9IF9sYXN0T3BhcXVlSW5kZXg7XG4gICAgICByZXN1bHRDaGFuZ2VkIHx8PSB0cnVlO1xuICAgIH1cbiAgICBpZiAoX2xhc3RUcmFuc2x1Y2VudEluZGV4ICE9PSByZW5kZXJQYXNzLl9sYXN0VHJhbnNsdWNlbnRJbmRleCkge1xuICAgICAgcmVuZGVyUGFzcy5fbGFzdFRyYW5zbHVjZW50SW5kZXggPSBfbGFzdFRyYW5zbHVjZW50SW5kZXg7XG4gICAgICByZXN1bHRDaGFuZ2VkIHx8PSB0cnVlO1xuICAgIH1cbiAgICBpZiAoX2xhc3RCbGVuZFdpdGhaV3JpdGVJbmRleCAhPT0gcmVuZGVyUGFzcy5fbGFzdEJsZW5kV2l0aFpXcml0ZUluZGV4KSB7XG4gICAgICByZW5kZXJQYXNzLl9sYXN0QmxlbmRXaXRoWldyaXRlSW5kZXggPSBfbGFzdEJsZW5kV2l0aFpXcml0ZUluZGV4O1xuICAgICAgcmVzdWx0Q2hhbmdlZCB8fD0gdHJ1ZTtcbiAgICB9XG4gICAgaWYgKF9sYXN0QmxlbmRXaXRob3V0WldyaXRlSW5kZXggIT09IHJlbmRlclBhc3MuX2xhc3RCbGVuZFdpdGhvdXRaV3JpdGVJbmRleCkge1xuICAgICAgcmVuZGVyUGFzcy5fbGFzdEJsZW5kV2l0aG91dFpXcml0ZUluZGV4ID0gX2xhc3RCbGVuZFdpdGhvdXRaV3JpdGVJbmRleDtcbiAgICAgIHJlc3VsdENoYW5nZWQgfHw9IHRydWU7XG4gICAgfVxuXG4gICAgaWYgKHByaW1pdGl2ZVVpZHMubGVuZ3RoICE9PSByZW5kZXJQYXNzLl9sYXN0UHJpbWl0aXZlVWlkcy5sZW5ndGgpIHtcbiAgICAgIHJlc3VsdENoYW5nZWQgfHw9IHRydWU7XG4gICAgfSBlbHNlIHtcbiAgICAgIC8vIENoZWNrIGlmIGEgcHJpbWl0aXZlIG9yIHRoZSBvcmRlciBvZiB0aGUgcHJpbWl0aXZlcyBoYXMgY2hhbmdlZC4gQWxsIHRoZSByYW5nZXMgYXJlIGNvbXBhcmVkOiB0aGUgY3VsbGluZ1xuICAgICAgLy8gY2FuIHJlcGxhY2UgYW4gb3BhcXVlIHByaW1pdGl2ZSB3aXRoIGFub3RoZXIgb25lIHdoaWxlIHRoZSBjb3VudHMgc3RheSB0aGUgc2FtZSwgYW5kIHRoZSBXZWJHUFUgcmVuZGVyXG4gICAgICAvLyBidW5kbGVzIG11c3QgdGhlbiBiZSByZS1yZWNvcmRlZC5cbiAgICAgIGNvbnN0IGxhc3RQcmltaXRpdmVVaWRzID0gcmVuZGVyUGFzcy5fbGFzdFByaW1pdGl2ZVVpZHM7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IHByaW1pdGl2ZVVpZHMubGVuZ3RoOyBpKyspIHtcbiAgICAgICAgaWYgKHByaW1pdGl2ZVVpZHNbaV0gIT09IGxhc3RQcmltaXRpdmVVaWRzW2ldKSB7XG4gICAgICAgICAgcmVzdWx0Q2hhbmdlZCB8fD0gdHJ1ZTtcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgICByZW5kZXJQYXNzLl9pc0NoYW5nZWRTb3J0UmVuZGVyUmVzdWx0ID0gcmVzdWx0Q2hhbmdlZDtcblxuICAgIHJlbmRlclBhc3MuX2xhc3RQcmltaXRpdmVVaWRzID0gcHJpbWl0aXZlVWlkcztcbiAgICAvLyBUaGUgc2NyYXRjaCBhcnJheSBpcyBvbmx5IHJlZmlsbGVkIGJ5IHRoZSBuZXh0IHNvcnQsIHdoaWNoIGFsc28gcmVwbGFjZXNcbiAgICAvLyBgX2xhc3RQcmltaXRpdmVVaWRzYCwgc28gdGhlIHBhaXIgc3RheXMgY29uc2lzdGVudCBmb3IgdGhlIHJlbmRlciBzdHJhdGVnaWVzLlxuICAgIHJlbmRlclBhc3MuX2xhc3RQcmltaXRpdmVzID0gcHJpbWl0aXZlcztcblxuICAgIHJlbmRlclBhc3MuX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgPSBUcmFuc2Zvcm1Db21wb25lbnQuZ2V0VXBkYXRlQ291bnQoZW5naW5lKTtcbiAgICByZW5kZXJQYXNzLl9sYXN0Q2FtZXJhQ29udHJvbGxlckNvbXBvbmVudHNVcGRhdGVDb3VudCA9IF9nZXRDYW1lcmFDb250cm9sbGVyVXBkYXRlQ291bnQoZW5naW5lKTtcbiAgICByZW5kZXJQYXNzLl9sYXN0U2NlbmVHcmFwaENvbXBvbmVudHNVcGRhdGVDb3VudCA9IFNjZW5lR3JhcGhDb21wb25lbnQuZ2V0VXBkYXRlQ291bnQoZW5naW5lKTtcbiAgICByZW5kZXJQYXNzLl9sYXN0TXVsdGlEcmF3R3JvdXBWZXJzaW9uID0gbXVsdGlEcmF3R3JvdXBWZXJzaW9uO1xuICAgIGlmIChyZXN1bHRDaGFuZ2VkKSB7XG4gICAgICByZW5kZXJQYXNzLl9yZW5kZXJlZFNvbWV0aGluZ0JlZm9yZSA9IHRydWU7XG4gICAgfVxuXG4gICAgcmV0dXJuIHByaW1pdGl2ZVVpZHM7XG4gIH1cblxuICAvKipcbiAgICogUGVyZm9ybXMgZnJ1c3R1bSBjdWxsaW5nIG9uIG1lc2ggY29tcG9uZW50cyB1c2luZyB0aGUgY2FtZXJhJ3MgdmlldyBmcnVzdHVtLlxuICAgKiBGaWx0ZXJzIG91dCBtZXNoIGNvbXBvbmVudHMgdGhhdCBhcmUgbm90IHZpc2libGUgZnJvbSB0aGUgY2FtZXJhJ3MgcGVyc3BlY3RpdmUuXG4gICAqIEBwYXJhbSBjYW1lcmFDb21wb25lbnQgLSBUaGUgY2FtZXJhIGNvbXBvbmVudCB1c2VkIGZvciBmcnVzdHVtIGN1bGxpbmdcbiAgICogQHBhcmFtIG1lc2hDb21wb25lbnRzIC0gQXJyYXkgb2YgbWVzaCBjb21wb25lbnRzIHRvIGJlIGN1bGxlZFxuICAgKiBAcGFyYW0gb3V0UHJpbWl0aXZlcyAtIFJldXNhYmxlIG91dHB1dCBhcnJheS4gSXQgaXMgY2xlYXJlZCBhbmQgZmlsbGVkIHdpdGggdGhlIHByaW1pdGl2ZXMgdGhhdCBwYXNzZWQgY3VsbGluZ1xuICAgKiBAcGFyYW0gc2NyYXRjaCAtIFRoZSBzY3JhdGNoIG9mIHRoZSByZW5kZXIgcGFzcy4gVGhlIGVudGl0aWVzIGN1bGxlZCBpbiB0aGlzIHBhc3MgYXJlIHN0YW1wZWQgaW50byBpdFxuICAgKiAgICAgICAgICAgICAgICAgIHNvIHRoYXQgaW5zdGFuY2VkIGRyYXcgY2FsbHMgY2FuIHNraXAgdGhlaXIgaW5zdGFuY2VzXG4gICAqIEBwYXJhbSBpc0dwdUN1bGxpbmdBY3RpdmUgLSBXaGV0aGVyIHRoZSByZW5kZXIgcGFzcyBjdWxscyBvbiB0aGUgR1BVIChzZWUgYF9pc0dwdUN1bGxpbmdBY3RpdmVgKS4gVGhlIHByaW1pdGl2ZXNcbiAgICogICAgICAgICAgICAgICAgICBvZiB0aGUgbWVzaGVzIGN1bGxlZCBvbiB0aGUgR1BVIGFyZSBrZXB0IHJlZ2FyZGxlc3Mgb2YgdGhlaXIgdmlzaWJpbGl0eSwgc28gdGhhdCB0aGUgcmVuZGVyXG4gICAqICAgICAgICAgICAgICAgICAgbGlzdCAoYW5kIHRoZSBXZWJHUFUgcmVuZGVyIGJ1bmRsZXMpIGRvZXMgbm90IGNoYW5nZSB3aGVuIHRoZSBjYW1lcmEgbW92ZXNcbiAgICogQHJldHVybnMgVGhlIGBvdXRQcmltaXRpdmVzYCBhcnJheSAoc2FtZSByZWZlcmVuY2UpIGZvciBjb252ZW5pZW5jZVxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19jdWxsaW5nV2l0aFZpZXdGcnVzdHVtKFxuICAgIGNhbWVyYUNvbXBvbmVudDogQ2FtZXJhQ29tcG9uZW50LFxuICAgIG1lc2hDb21wb25lbnRzOiBNZXNoQ29tcG9uZW50W10sXG4gICAgb3V0UHJpbWl0aXZlczogUHJpbWl0aXZlW10sXG4gICAgc2NyYXRjaDogTWVzaFJlbmRlcmVyU29ydFNjcmF0Y2gsXG4gICAgaXNHcHVDdWxsaW5nQWN0aXZlOiBib29sZWFuXG4gICk6IFByaW1pdGl2ZVtdIHtcbiAgICBvdXRQcmltaXRpdmVzLmxlbmd0aCA9IDA7XG5cbiAgICBsZXQgY3VsbFRpY2sgPSBzY3JhdGNoLmN1bGxUaWNrICsgMTtcbiAgICBpZiAoY3VsbFRpY2sgPT09IDB4ZmZmZmZmZmYpIHtcbiAgICAgIC8vIFdyYXAgYXJvdW5kOiBjbGVhciB0aGUgc3RhbXBzIHNvIHRoYXQgb2xkIHZhbHVlcyBjYW5ub3QgYmUgbWlzdGFrZW4gZm9yIHRoZSBjdXJyZW50IHRpY2suXG4gICAgICBzY3JhdGNoLmN1bGxlZEVudGl0eVN0YW1wLmZpbGwoMCk7XG4gICAgICBzY3JhdGNoLmhhbmRsZWRFbnRpdHlTdGFtcC5maWxsKDApO1xuICAgICAgc2NyYXRjaC5tZXNoQ3VsbFRpY2sgPSBuZXcgV2Vha01hcCgpO1xuICAgICAgc2NyYXRjaC5tZXNoQXBwZW5kVGljayA9IG5ldyBXZWFrTWFwKCk7XG4gICAgICBjdWxsVGljayA9IDE7XG4gICAgfVxuICAgIHNjcmF0Y2guY3VsbFRpY2sgPSBjdWxsVGljaztcbiAgICBzY3JhdGNoLmN1bGxlZEVudGl0eUNvdW50ID0gMDtcbiAgICBjb25zdCBjdWxsZWRJbnN0YW5jZWRNZXNoQ29tcG9uZW50cyA9IHNjcmF0Y2guY3VsbGVkSW5zdGFuY2VkTWVzaENvbXBvbmVudHM7XG4gICAgY3VsbGVkSW5zdGFuY2VkTWVzaENvbXBvbmVudHMubGVuZ3RoID0gMDtcbiAgICBzY3JhdGNoLmN1bGxpbmdJZCA9ICsrTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fY3VsbGluZ0lkQ291bnRlcjtcblxuICAgIC8vIEEgc2luZ2xlIHBhc3Mgb3ZlciB0aGUgbWVzaCBjb21wb25lbnRzOiBjdWxsLCB1cGRhdGUgdmlzaWJpbGl0eSBmbGFncyBhbmRcbiAgICAvLyBjb2xsZWN0IHByaW1pdGl2ZXMuIFRoZSBwcmV2aW91cyBpbXBsZW1lbnRhdGlvbiBhbGxvY2F0ZWQgYSBmaWx0ZXJlZCBhcnJheVxuICAgIC8vIGFuZCBhbiBpbm5lciBjbG9zdXJlIHBlciBjYWxsLlxuICAgIGNvbnN0IGlzRnJ1c3R1bUN1bGxpbmdFbmFibGVkID0gY2FtZXJhQ29tcG9uZW50ICE9IG51bGwgJiYgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9pc0ZydXN0dW1DdWxsaW5nRW5hYmxlZDtcbiAgICBsZXQgZnJ1c3R1bTogQ2FtZXJhQ29tcG9uZW50WydmcnVzdHVtJ10gfCB1bmRlZmluZWQ7XG4gICAgaWYgKGlzRnJ1c3R1bUN1bGxpbmdFbmFibGVkKSB7XG4gICAgICBjYW1lcmFDb21wb25lbnQudXBkYXRlRnJ1c3R1bSgpO1xuICAgICAgZnJ1c3R1bSA9IGNhbWVyYUNvbXBvbmVudC5mcnVzdHVtO1xuICAgIH1cblxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbWVzaENvbXBvbmVudHMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IG1lc2hDb21wb25lbnQgPSBtZXNoQ29tcG9uZW50c1tpXTtcbiAgICAgIGlmICghbWVzaENvbXBvbmVudC5faXNBbGl2ZSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIC8vIEEgcmVuZGVyIHBhc3Mga2VlcHMgaXRzIG1lc2ggY29tcG9uZW50cyB1bnRpbCBpdCBpcyByZWJ1aWx0LCBzbyB0aGUgZW50aXR5IG9mIGEgY29tcG9uZW50IGNhblxuICAgICAgLy8gYWxyZWFkeSBiZSBnb25lIGZyb20gdGhlIEVudGl0eVJlcG9zaXRvcnkgd2hlbiBhIGdpem1vIGVudGl0eSBpcyBkZWxldGVkLlxuICAgICAgY29uc3QgZW50aXR5ID0gbWVzaENvbXBvbmVudC5lbnRpdHk7XG4gICAgICBpZiAoZW50aXR5ID09IG51bGwpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBzY2VuZUdyYXBoID0gZW50aXR5LmdldFNjZW5lR3JhcGgoKTtcbiAgICAgIHNjcmF0Y2guaGFuZGxlZEVudGl0eVN0YW1wID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fc3RhbXBFbnRpdHkoXG4gICAgICAgIHNjcmF0Y2guaGFuZGxlZEVudGl0eVN0YW1wLFxuICAgICAgICBtZXNoQ29tcG9uZW50LmVudGl0eVVJRCxcbiAgICAgICAgY3VsbFRpY2tcbiAgICAgICk7XG4gICAgICBpZiAoaXNHcHVDdWxsaW5nQWN0aXZlICYmIG1lc2hDb21wb25lbnQubWVzaD8uX2lzR3B1Q3VsbGFibGUgPT09IHRydWUpIHtcbiAgICAgICAgLy8gQ3VsbGVkIHBlciBpbnN0YW5jZSBvbiB0aGUgR1BVLCBpbmNsdWRpbmcgdGhlIHZpc2liaWxpdHkgZmxhZyAoV2ViR3B1R3B1Q3VsbGluZykuXG4gICAgICAgIHNjZW5lR3JhcGguX2lzQ3VsbGVkID0gZmFsc2U7XG4gICAgICAgIGNvbnN0IHNrZWxldGFsID0gbWVzaENvbXBvbmVudC5lbnRpdHkudHJ5VG9HZXRTa2VsZXRhbCgpO1xuICAgICAgICBpZiAoc2tlbGV0YWwgIT09IHVuZGVmaW5lZCkge1xuICAgICAgICAgIC8vIFRoZSBqb2ludHMgb2YgYSBza2VsZXRvbiBvdXRzaWRlIG9mIHRoZSB2aWV3IGFyZSBub3QgdXBkYXRlZCAoU2tlbGV0YWxDb21wb25lbnQuJGxvZ2ljKS4gVGhpcyBrZWVwcyB0aGVcbiAgICAgICAgICAvLyBhcHByb3hpbWF0ZSB0ZXN0IG9mIHRoZSBDUFUgY3VsbGluZyBmb3IgaXQ7IHRoZSBHUFUgY3VsbGluZyBkZWNpZGVzIGZyb20gdGhlIGRlZm9ybWVkIGJvdW5kaW5nIGJveCB3aGV0aGVyXG4gICAgICAgICAgLy8gdGhlIG1lc2ggaXMgZHJhd24uXG4gICAgICAgICAgbGV0IHZpc2libGUgPSBzY2VuZUdyYXBoLmlzVmlzaWJsZTtcbiAgICAgICAgICBpZiAodmlzaWJsZSAmJiBmcnVzdHVtICE9IG51bGwgJiYgbWVzaENvbXBvbmVudC5lbnRpdHkuZ2V0VGFnVmFsdWUoJ3R5cGUnKSAhPT0gJ2JhY2tncm91bmQtYXNzZXRzJykge1xuICAgICAgICAgICAgdmlzaWJsZSA9IGZydXN0dW0uY3VsbGluZyhtZXNoQ29tcG9uZW50KTtcbiAgICAgICAgICB9XG4gICAgICAgICAgc2tlbGV0YWwuX2lzQ3VsbGVkID0gIXZpc2libGU7XG4gICAgICAgIH1cbiAgICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fYXBwZW5kUHJpbWl0aXZlc09mTWVzaENvbXBvbmVudChtZXNoQ29tcG9uZW50LCBjYW1lcmFDb21wb25lbnQsIG91dFByaW1pdGl2ZXMpO1xuICAgICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19tYXJrTWVzaEFwcGVuZGVkKG1lc2hDb21wb25lbnQsIHNjcmF0Y2gsIGN1bGxUaWNrKTtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBpZiAoIXNjZW5lR3JhcGguaXNWaXNpYmxlKSB7XG4gICAgICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX3N0YW1wQ3VsbGVkRW50aXR5KHNjcmF0Y2gsIG1lc2hDb21wb25lbnQuZW50aXR5VUlELCBjdWxsVGljayk7XG4gICAgICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2RlZmVyQ3VsbGVkSW5zdGFuY2VkTWVzaChtZXNoQ29tcG9uZW50LCBzY3JhdGNoKTtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG5cbiAgICAgIGlmIChmcnVzdHVtICE9IG51bGwpIHtcbiAgICAgICAgY29uc3QgaXNCYWNrZ3JvdW5kQXNzZXQgPSBtZXNoQ29tcG9uZW50LmVudGl0eS5nZXRUYWdWYWx1ZSgndHlwZScpID09PSAnYmFja2dyb3VuZC1hc3NldHMnO1xuICAgICAgICBjb25zdCB2aXNpYmxlID0gaXNCYWNrZ3JvdW5kQXNzZXQgPyB0cnVlIDogZnJ1c3R1bS5jdWxsaW5nKG1lc2hDb21wb25lbnQpO1xuICAgICAgICBzY2VuZUdyYXBoLl9pc0N1bGxlZCA9ICF2aXNpYmxlO1xuICAgICAgICBjb25zdCBza2VsZXRhbCA9IG1lc2hDb21wb25lbnQuZW50aXR5LnRyeVRvR2V0U2tlbGV0YWwoKTtcbiAgICAgICAgaWYgKHNrZWxldGFsICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgICBza2VsZXRhbC5faXNDdWxsZWQgPSAhdmlzaWJsZTtcbiAgICAgICAgfVxuICAgICAgICBpZiAoIXZpc2libGUpIHtcbiAgICAgICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19zdGFtcEN1bGxlZEVudGl0eShzY3JhdGNoLCBtZXNoQ29tcG9uZW50LmVudGl0eVVJRCwgY3VsbFRpY2spO1xuICAgICAgICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2RlZmVyQ3VsbGVkSW5zdGFuY2VkTWVzaChtZXNoQ29tcG9uZW50LCBzY3JhdGNoKTtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19hcHBlbmRQcmltaXRpdmVzT2ZNZXNoQ29tcG9uZW50KG1lc2hDb21wb25lbnQsIGNhbWVyYUNvbXBvbmVudCwgb3V0UHJpbWl0aXZlcyk7XG4gICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19tYXJrTWVzaEFwcGVuZGVkKG1lc2hDb21wb25lbnQsIHNjcmF0Y2gsIGN1bGxUaWNrKTtcbiAgICB9XG5cbiAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19jdWxsU2libGluZ0luc3RhbmNlcyhtZXNoQ29tcG9uZW50cywgZnJ1c3R1bSwgc2NyYXRjaCwgY3VsbFRpY2ssIGlzR3B1Q3VsbGluZ0FjdGl2ZSk7XG4gICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fYXBwZW5kUHJpbWl0aXZlc09mQ3VsbGVkSW5zdGFuY2VkTWVzaGVzKGNhbWVyYUNvbXBvbmVudCwgb3V0UHJpbWl0aXZlcywgc2NyYXRjaCwgY3VsbFRpY2spO1xuXG4gICAgcmV0dXJuIG91dFByaW1pdGl2ZXM7XG4gIH1cblxuICAvKipcbiAgICogQ3VsbHMgdGhlIGluc3RhbmNlcyB0aGF0IHNoYXJlIGEgbWVzaCB3aXRoIHRoZSBtZXNoIGNvbXBvbmVudHMgb2YgdGhlIHJlbmRlciBwYXNzIGJ1dCBhcmUgbm90XG4gICAqIHJlZ2lzdGVyZWQgaW4gdGhlIHJlbmRlciBwYXNzIHRoZW1zZWx2ZXMuXG4gICAqXG4gICAqIEluc3RhbmNlZCBkcmF3IGNhbGxzIHJlbmRlciBldmVyeSBlbnRpdHkgc2hhcmluZyBhIG1lc2guIEZvciBleGFtcGxlLCB0aGUgVlJNIG91dGxpbmUgcGFzcyBvbmx5IGhvbGRzXG4gICAqIHRoZSBvcmlnaW5hbCBtb2RlbCwgd2hpbGUgaXRzIHNoYWxsb3cgY29waWVzIGFyZSBkcmF3biB0aHJvdWdoIGluc3RhbmNpbmcuIFN1Y2ggc2libGluZyBpbnN0YW5jZXMgYXJlXG4gICAqIGN1bGxlZCB3aXRoIHRoZSBjYW1lcmEgb2YgdGhpcyByZW5kZXIgcGFzcyBhcyB3ZWxsLCBvbmNlIHBlciBtZXNoLiBUaGVpciB2aXNpYmlsaXR5IGZsYWdzIGFyZSBsZWZ0XG4gICAqIHVudG91Y2hlZCBiZWNhdXNlIHRoZXkgYmVsb25nIHRvIHRoZSByZW5kZXIgcGFzc2VzIHRoZSBlbnRpdGllcyBhcmUgcmVnaXN0ZXJlZCBpbi5cbiAgICpcbiAgICogVGhlIG1lc2hlcyBjdWxsZWQgb24gdGhlIEdQVSAoYGlzR3B1Q3VsbGluZ0FjdGl2ZWAgYW5kIGBNZXNoLl9pc0dwdUN1bGxhYmxlYCkgYXJlIHNraXBwZWQ6IHRoZWlyIGluc3RhbmNlcyxcbiAgICogc2libGluZ3MgaW5jbHVkZWQsIGFyZSBjdWxsZWQgcGVyIGluc3RhbmNlIGJ5IHRoZSBjdWxsaW5nIGNvbXB1dGUgcGFzcywgc28gdGVzdGluZyB0aGVtIGhlcmUgd291bGQgb25seSBjb3N0XG4gICAqIENQVSB0aW1lLlxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19jdWxsU2libGluZ0luc3RhbmNlcyhcbiAgICBtZXNoQ29tcG9uZW50czogTWVzaENvbXBvbmVudFtdLFxuICAgIGZydXN0dW06IENhbWVyYUNvbXBvbmVudFsnZnJ1c3R1bSddIHwgdW5kZWZpbmVkLFxuICAgIHNjcmF0Y2g6IE1lc2hSZW5kZXJlclNvcnRTY3JhdGNoLFxuICAgIGN1bGxUaWNrOiBudW1iZXIsXG4gICAgaXNHcHVDdWxsaW5nQWN0aXZlOiBib29sZWFuXG4gICkge1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbWVzaENvbXBvbmVudHMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IG1lc2hDb21wb25lbnQgPSBtZXNoQ29tcG9uZW50c1tpXTtcbiAgICAgIGlmICghbWVzaENvbXBvbmVudC5faXNBbGl2ZSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IG1lc2ggPSBtZXNoQ29tcG9uZW50Lm1lc2g7XG4gICAgICBpZiAobWVzaCA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgaWYgKGlzR3B1Q3VsbGluZ0FjdGl2ZSAmJiBtZXNoLl9pc0dwdUN1bGxhYmxlKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3Qgc2libGluZ3MgPSBtZXNoLm1lc2hFbnRpdGllc0lubmVyO1xuICAgICAgaWYgKHNpYmxpbmdzLmxlbmd0aCA8PSAxIHx8IHNjcmF0Y2gubWVzaEN1bGxUaWNrLmdldChtZXNoKSA9PT0gY3VsbFRpY2spIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBzY3JhdGNoLm1lc2hDdWxsVGljay5zZXQobWVzaCwgY3VsbFRpY2spO1xuXG4gICAgICBmb3IgKGxldCBqID0gMDsgaiA8IHNpYmxpbmdzLmxlbmd0aDsgaisrKSB7XG4gICAgICAgIGNvbnN0IHNpYmxpbmcgPSBzaWJsaW5nc1tqXTtcbiAgICAgICAgY29uc3QgZW50aXR5VUlEID0gc2libGluZy5lbnRpdHlVSUQ7XG4gICAgICAgIGlmIChlbnRpdHlVSUQgPCBzY3JhdGNoLmhhbmRsZWRFbnRpdHlTdGFtcC5sZW5ndGggJiYgc2NyYXRjaC5oYW5kbGVkRW50aXR5U3RhbXBbZW50aXR5VUlEXSA9PT0gY3VsbFRpY2spIHtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgICBsZXQgdmlzaWJsZSA9IHNpYmxpbmcuZ2V0U2NlbmVHcmFwaCgpLmlzVmlzaWJsZTtcbiAgICAgICAgaWYgKHZpc2libGUgJiYgZnJ1c3R1bSAhPSBudWxsICYmIHNpYmxpbmcuZ2V0VGFnVmFsdWUoJ3R5cGUnKSAhPT0gJ2JhY2tncm91bmQtYXNzZXRzJykge1xuICAgICAgICAgIHZpc2libGUgPSBmcnVzdHVtLmN1bGxpbmcoc2libGluZy5nZXRNZXNoKCkpO1xuICAgICAgICB9XG4gICAgICAgIGlmICghdmlzaWJsZSkge1xuICAgICAgICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX3N0YW1wQ3VsbGVkRW50aXR5KHNjcmF0Y2gsIGVudGl0eVVJRCwgY3VsbFRpY2spO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFJlbWVtYmVycyBhIGN1bGxlZCBtZXNoIGNvbXBvbmVudCB3aG9zZSBtZXNoIGlzIHNoYXJlZCBieSBvdGhlciBpbnN0YW5jZXM6IGFuIGluc3RhbmNlZCBkcmF3IGNhbGwgcmVuZGVyc1xuICAgKiBldmVyeSBpbnN0YW5jZSBvZiB0aGUgbWVzaCwgc28gdGhlIG1lc2ggbXVzdCBzdGlsbCBiZSBkcmF3biB3aGVuIGFub3RoZXIgaW5zdGFuY2UgaXMgdmlzaWJsZS5cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZGVmZXJDdWxsZWRJbnN0YW5jZWRNZXNoKG1lc2hDb21wb25lbnQ6IE1lc2hDb21wb25lbnQsIHNjcmF0Y2g6IE1lc2hSZW5kZXJlclNvcnRTY3JhdGNoKSB7XG4gICAgY29uc3QgbWVzaCA9IG1lc2hDb21wb25lbnQubWVzaDtcbiAgICBpZiAobWVzaCAhPT0gdW5kZWZpbmVkICYmIG1lc2gubWVzaEVudGl0aWVzSW5uZXIubGVuZ3RoID4gMSkge1xuICAgICAgc2NyYXRjaC5jdWxsZWRJbnN0YW5jZWRNZXNoQ29tcG9uZW50cy5wdXNoKG1lc2hDb21wb25lbnQpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIF9fbWFya01lc2hBcHBlbmRlZChtZXNoQ29tcG9uZW50OiBNZXNoQ29tcG9uZW50LCBzY3JhdGNoOiBNZXNoUmVuZGVyZXJTb3J0U2NyYXRjaCwgY3VsbFRpY2s6IG51bWJlcikge1xuICAgIGNvbnN0IG1lc2ggPSBtZXNoQ29tcG9uZW50Lm1lc2g7XG4gICAgaWYgKG1lc2ggIT09IHVuZGVmaW5lZCkge1xuICAgICAgc2NyYXRjaC5tZXNoQXBwZW5kVGljay5zZXQobWVzaCwgY3VsbFRpY2spO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBBcHBlbmRzIHRoZSBwcmltaXRpdmVzIG9mIHRoZSBpbnN0YW5jZWQgbWVzaGVzIHdob3NlIHJlZ2lzdGVyZWQgaW5zdGFuY2VzIHdlcmUgYWxsIGN1bGxlZCBidXQgd2hpY2ggaGF2ZVxuICAgKiBhbm90aGVyIGluc3RhbmNlIHRoYXQgd2FzIG5vdCBjdWxsZWQuXG4gICAqXG4gICAqIFRoZSBjdWxsaW5nIGlzIGRlY2lkZWQgcGVyIGVudGl0eSByZWdpc3RlcmVkIGluIHRoZSByZW5kZXIgcGFzcywgd2hpbGUgYW4gaW5zdGFuY2VkIGRyYXcgY2FsbCByZW5kZXJzIGV2ZXJ5XG4gICAqIGVudGl0eSBzaGFyaW5nIHRoZSBtZXNoIChlLmcuIGEgdGVtcGxhdGUgZW50aXR5IHJlZ2lzdGVyZWQgaW4gdGhlIHJlbmRlciBwYXNzIGFuZCBpdHMgc2hhbGxvdyBjb3BpZXMpLiBEcm9wcGluZ1xuICAgKiB0aGUgbWVzaCBiZWNhdXNlIGl0cyByZWdpc3RlcmVkIGVudGl0eSBpcyBvdXRzaWRlIG9mIHRoZSB2aWV3IHdvdWxkIGFsc28gZHJvcCBpdHMgdmlzaWJsZSBjb3BpZXMuIFRoZSBjdWxsZWRcbiAgICogZW50aXRpZXMgc3RheSBzdGFtcGVkIGluIGBjdWxsZWRFbnRpdHlTdGFtcGAsIHNvIHRoZSBwZXItaW5zdGFuY2UgY3VsbGluZyBvZiB0aGUgV2ViR0wgc3RyYXRlZ3kgZG9lcyBub3QgZHJhd1xuICAgKiB0aGVtOyB0aGUgV2ViR1BVIHN0cmF0ZWd5IHdpdGhvdXQgR1BVIGN1bGxpbmcgZHJhd3MgZXZlcnkgaW5zdGFuY2UgKHRoZSBoaWRkZW4gb25lcyBhcmUgY29sbGFwc2VkIGJ5IHRoZSB2ZXJ0ZXhcbiAgICogc2hhZGVyIGFuZCB0aGUgY3VsbGVkIG9uZXMgYXJlIG91dHNpZGUgb2YgdGhlIHZpZXcpLlxuICAgKlxuICAgKiBNdXN0IHJ1biBhZnRlciBgX19jdWxsU2libGluZ0luc3RhbmNlc2AsIHdoaWNoIHN0YW1wcyB0aGUgY3VsbGVkIGluc3RhbmNlcyB0aGF0IGFyZSBub3QgcmVnaXN0ZXJlZCBpbiB0aGUgcGFzcy5cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fYXBwZW5kUHJpbWl0aXZlc09mQ3VsbGVkSW5zdGFuY2VkTWVzaGVzKFxuICAgIGNhbWVyYUNvbXBvbmVudDogQ2FtZXJhQ29tcG9uZW50LFxuICAgIG91dFByaW1pdGl2ZXM6IFByaW1pdGl2ZVtdLFxuICAgIHNjcmF0Y2g6IE1lc2hSZW5kZXJlclNvcnRTY3JhdGNoLFxuICAgIGN1bGxUaWNrOiBudW1iZXJcbiAgKSB7XG4gICAgY29uc3QgbWVzaENvbXBvbmVudHMgPSBzY3JhdGNoLmN1bGxlZEluc3RhbmNlZE1lc2hDb21wb25lbnRzO1xuICAgIGNvbnN0IGN1bGxlZEVudGl0eVN0YW1wID0gc2NyYXRjaC5jdWxsZWRFbnRpdHlTdGFtcDtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IG1lc2hDb21wb25lbnRzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBtZXNoQ29tcG9uZW50ID0gbWVzaENvbXBvbmVudHNbaV07XG4gICAgICBjb25zdCBtZXNoID0gbWVzaENvbXBvbmVudC5tZXNoO1xuICAgICAgaWYgKG1lc2ggPT09IHVuZGVmaW5lZCB8fCBzY3JhdGNoLm1lc2hBcHBlbmRUaWNrLmdldChtZXNoKSA9PT0gY3VsbFRpY2spIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICAvLyBEZWNpZGVkIG9uY2UgcGVyIG1lc2gsIHdoZXRoZXIgb3Igbm90IGl0IGlzIGRyYXduLlxuICAgICAgc2NyYXRjaC5tZXNoQXBwZW5kVGljay5zZXQobWVzaCwgY3VsbFRpY2spO1xuICAgICAgY29uc3QgaW5zdGFuY2VzID0gbWVzaC5tZXNoRW50aXRpZXNJbm5lcjtcbiAgICAgIGxldCBoYXNWaXNpYmxlSW5zdGFuY2UgPSBmYWxzZTtcbiAgICAgIGZvciAobGV0IGogPSAwOyBqIDwgaW5zdGFuY2VzLmxlbmd0aDsgaisrKSB7XG4gICAgICAgIGNvbnN0IGVudGl0eVVJRCA9IGluc3RhbmNlc1tqXS5lbnRpdHlVSUQ7XG4gICAgICAgIGlmIChlbnRpdHlVSUQgPj0gY3VsbGVkRW50aXR5U3RhbXAubGVuZ3RoIHx8IGN1bGxlZEVudGl0eVN0YW1wW2VudGl0eVVJRF0gIT09IGN1bGxUaWNrKSB7XG4gICAgICAgICAgaGFzVmlzaWJsZUluc3RhbmNlID0gdHJ1ZTtcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgaWYgKGhhc1Zpc2libGVJbnN0YW5jZSkge1xuICAgICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19hcHBlbmRQcmltaXRpdmVzT2ZNZXNoQ29tcG9uZW50KG1lc2hDb21wb25lbnQsIGNhbWVyYUNvbXBvbmVudCwgb3V0UHJpbWl0aXZlcyk7XG4gICAgICB9XG4gICAgfVxuICAgIG1lc2hDb21wb25lbnRzLmxlbmd0aCA9IDA7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX3N0YW1wQ3VsbGVkRW50aXR5KHNjcmF0Y2g6IE1lc2hSZW5kZXJlclNvcnRTY3JhdGNoLCBlbnRpdHlVSUQ6IEVudGl0eVVJRCwgY3VsbFRpY2s6IG51bWJlcikge1xuICAgIHNjcmF0Y2guY3VsbGVkRW50aXR5U3RhbXAgPSBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19zdGFtcEVudGl0eShzY3JhdGNoLmN1bGxlZEVudGl0eVN0YW1wLCBlbnRpdHlVSUQsIGN1bGxUaWNrKTtcbiAgICBzY3JhdGNoLmN1bGxlZEVudGl0eUNvdW50Kys7XG4gIH1cblxuICAvKipcbiAgICogV3JpdGVzIGBjdWxsVGlja2AgaW50byBgc3RhbXBbZW50aXR5VUlEXWAsIGdyb3dpbmcgdGhlIGFycmF5IHVwIHRvIHRoZSBsYXJnZXN0IEVudGl0eVVJRCBzZWVuIHNvIGZhci5cbiAgICogQHJldHVybnMgVGhlIHN0YW1wIGFycmF5LCB3aGljaCBpcyBhIG5ldyBhcnJheSB3aGVuIGl0IGhhcyBncm93blxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19zdGFtcEVudGl0eShzdGFtcDogVWludDMyQXJyYXksIGVudGl0eVVJRDogRW50aXR5VUlELCBjdWxsVGljazogbnVtYmVyKTogVWludDMyQXJyYXkge1xuICAgIGxldCByZXN1bHQgPSBzdGFtcDtcbiAgICBpZiAoZW50aXR5VUlEID49IHN0YW1wLmxlbmd0aCkge1xuICAgICAgcmVzdWx0ID0gbmV3IFVpbnQzMkFycmF5KE1hdGgubWF4KGVudGl0eVVJRCArIDEsIHN0YW1wLmxlbmd0aCAqIDIsIDY0KSk7XG4gICAgICByZXN1bHQuc2V0KHN0YW1wKTtcbiAgICB9XG4gICAgcmVzdWx0W2VudGl0eVVJRF0gPSBjdWxsVGljaztcbiAgICByZXR1cm4gcmVzdWx0O1xuICB9XG5cbiAgLyoqXG4gICAqIFdoZXRoZXIgdGhlIG1lc2hlcyBvZiBhIHJlbmRlciBwYXNzIGFyZSBmcnVzdHVtIGN1bGxlZCBvbiB0aGUgR1BVIChXZWJHUFUsIGBDb25maWcuaXNHcHVDdWxsaW5nRW5hYmxlZGApLlxuICAgKiBUaGUgQ1BVIGN1bGxpbmcgYW5kIHRoZSBXZWJHUFUgZHJhdyByZWNvcmRpbmcgYm90aCB1c2UgdGhpcywgc28gdGhhdCBhIG1lc2ggdGhlIENQVSBrZWVwcyBmb3IgdGhlIEdQVSBpc1xuICAgKiByZWNvcmRlZCBhcyBhIGN1bGxlZCBpbmRpcmVjdCBkcmF3LiBNZXNoZXMgd2hvc2UgYE1lc2guX2lzR3B1Q3VsbGFibGVgIGlzIGZhbHNlIGtlZXAgdGhlIENQVSBjdWxsaW5nLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHN0YXRpYyBfaXNHcHVDdWxsaW5nQWN0aXZlKGVuZ2luZTogRW5naW5lLCByZW5kZXJQYXNzOiBSZW5kZXJQYXNzKTogYm9vbGVhbiB7XG4gICAgaWYgKFxuICAgICAgIWVuZ2luZS5jb25maWcuaXNHcHVDdWxsaW5nRW5hYmxlZCB8fFxuICAgICAgIU1lc2hSZW5kZXJlckNvbXBvbmVudC5faXNGcnVzdHVtQ3VsbGluZ0VuYWJsZWQgfHxcbiAgICAgICFSZW5kZXJCYWNrZW5kLmlzV2ViR3B1QmFja2VuZChlbmdpbmUuZW5naW5lU3RhdGUuY3VycmVudFJlbmRlckJhY2tlbmQpIHx8XG4gICAgICByZW5kZXJQYXNzLmlzQnVmZmVyTGVzc1JlbmRlcmluZ01vZGUoKVxuICAgICkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICAvLyBBIG11bHRpLXZpZXcgZHJhdyByZW5kZXJzIGJvdGggZXllcywgd2hpY2ggaGF2ZSBkaWZmZXJlbnQgZnJ1c3RhLlxuICAgIGNvbnN0IHdlYnhyU3lzdGVtID0gZW5naW5lLl93ZWJYUlN5c3RlbUlmRW5hYmxlZDtcbiAgICBpZiAocmVuZGVyUGFzcy5pc1ZyUmVuZGVyaW5nICYmIHdlYnhyU3lzdGVtPy5pc1dlYlhSTW9kZSAmJiB3ZWJ4clN5c3RlbS5pc011bHRpVmlldygpKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGxhdGVzdCBjdWxsaW5nIHJlc3VsdCBvZiBhIHJlbmRlciBwYXNzIGZvciBwZXItaW5zdGFuY2UgY3VsbGluZyBvZiBpbnN0YW5jZWQgZHJhdyBjYWxscy5cbiAgICogVGhlIHJlc3VsdCBzdGF5cyB2YWxpZCB3aGlsZSBgc29ydF8kcmVuZGVyYCByZXVzZXMgaXRzIGNhY2hlZCBwcmltaXRpdmUgbGlzdCBmb3IgdGhlIHJlbmRlciBwYXNzLlxuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFRoZSByZW5kZXIgcGFzc1xuICAgKiBAcmV0dXJucyBUaGUgY3VsbGluZyBzdGF0ZSwgb3IgdW5kZWZpbmVkIGlmIG5vIGN1bGxpbmcgaGFzIHJ1biBmb3IgdGhlIHJlbmRlciBwYXNzXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgc3RhdGljIF9nZXRJbnN0YW5jZUN1bGxpbmdTdGF0ZShyZW5kZXJQYXNzOiBSZW5kZXJQYXNzKTogSW5zdGFuY2VDdWxsaW5nU3RhdGUgfCB1bmRlZmluZWQge1xuICAgIGNvbnN0IHNjcmF0Y2ggPSBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19zb3J0U2NyYXRjaE1hcC5nZXQocmVuZGVyUGFzcyk7XG4gICAgaWYgKHNjcmF0Y2ggPT09IHVuZGVmaW5lZCB8fCBzY3JhdGNoLmN1bGxUaWNrID09PSAwKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICByZXR1cm4gc2NyYXRjaDtcbiAgfVxuXG4gIC8qKlxuICAgKiBBcHBlbmRzIHRoZSBwcmltaXRpdmVzIG9mIGEgbWVzaCBjb21wb25lbnQgdG8gYG91dFByaW1pdGl2ZXNgIGFuZCBjb21wdXRlcyB0aGVcbiAgICogdmlldyBkZXB0aCBmb3IgYmxlbmRlZCBwcmltaXRpdmVzLlxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19hcHBlbmRQcmltaXRpdmVzT2ZNZXNoQ29tcG9uZW50KFxuICAgIG1lc2hDb21wb25lbnQ6IE1lc2hDb21wb25lbnQsXG4gICAgY2FtZXJhQ29tcG9uZW50OiBDYW1lcmFDb21wb25lbnQsXG4gICAgb3V0UHJpbWl0aXZlczogUHJpbWl0aXZlW11cbiAgKSB7XG4gICAgY29uc3QgbWVzaCA9IG1lc2hDb21wb25lbnQubWVzaDtcbiAgICBpZiAobWVzaCA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IG1lc2hQcmltaXRpdmVzID0gbWVzaC5wcmltaXRpdmVzO1xuICAgIGNvbnN0IHByaW1pdGl2ZUNvdW50ID0gbWVzaFByaW1pdGl2ZXMubGVuZ3RoO1xuICAgIGxldCBpc0JsZW5kRXhpc3QgPSBmYWxzZTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHByaW1pdGl2ZUNvdW50OyBpKyspIHtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IG1lc2hQcmltaXRpdmVzW2ldO1xuICAgICAgb3V0UHJpbWl0aXZlcy5wdXNoKHByaW1pdGl2ZSk7XG4gICAgICBpZiAoIWlzQmxlbmRFeGlzdCAmJiBpc0JsZW5kKHByaW1pdGl2ZSkpIHtcbiAgICAgICAgaXNCbGVuZEV4aXN0ID0gdHJ1ZTtcbiAgICAgIH1cbiAgICB9XG4gICAgaWYgKGlzQmxlbmRFeGlzdCkge1xuICAgICAgY29uc3Qgdmlld0RlcHRoID0gbWVzaENvbXBvbmVudC5jYWxjVmlld0RlcHRoKGNhbWVyYUNvbXBvbmVudCk7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IHByaW1pdGl2ZUNvdW50OyBpKyspIHtcbiAgICAgICAgbWVzaFByaW1pdGl2ZXNbaV0uX3ZpZXdEZXB0aCA9IHZpZXdEZXB0aDtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUmVtb3ZlcyBkdXBsaWNhdGVkIHByaW1pdGl2ZXMgaW4gcGxhY2Ugd2l0aG91dCBhbGxvY2F0aW5nIGEgYFNldGAgb3IgYSBuZXcgYXJyYXkuXG4gICAqIEEgcHJpbWl0aXZlIFVJRCBpcyB1bmlxdWUsIHNvIGEgc3RhbXAgYXJyYXkgaW5kZXhlZCBieSB0aGUgVUlEIGlzIGVub3VnaCB0byBkZXRlY3RcbiAgICogZHVwbGljYXRlcy4gYHByaW1pdGl2ZXMubGVuZ3RoYCBpcyB1cGRhdGVkIHRvIHRoZSBkZWR1cGxpY2F0ZWQgbGVuZ3RoLlxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19yZW1vdmVEdXBsaWNhdGVkUHJpbWl0aXZlcyhwcmltaXRpdmVzOiBQcmltaXRpdmVbXSwgc2NyYXRjaDogTWVzaFJlbmRlcmVyU29ydFNjcmF0Y2gpIHtcbiAgICBjb25zdCBsZW5ndGggPSBwcmltaXRpdmVzLmxlbmd0aDtcbiAgICBpZiAobGVuZ3RoIDw9IDEpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBsZXQgc3RhbXAgPSBzY3JhdGNoLnN0YW1wO1xuICAgIGxldCBzdGFtcFRpY2sgPSBzY3JhdGNoLnN0YW1wVGljayArIDE7XG4gICAgaWYgKHN0YW1wVGljayA9PT0gMHhmZmZmZmZmZikge1xuICAgICAgLy8gV3JhcCBhcm91bmQ6IGNsZWFyIHRoZSBzdGFtcHMgc28gdGhhdCBvbGQgdmFsdWVzIGNhbm5vdCBiZSBtaXN0YWtlbiBmb3IgdGhlIGN1cnJlbnQgdGljay5cbiAgICAgIHN0YW1wLmZpbGwoMCk7XG4gICAgICBzdGFtcFRpY2sgPSAxO1xuICAgIH1cbiAgICBzY3JhdGNoLnN0YW1wVGljayA9IHN0YW1wVGljaztcblxuICAgIGxldCB1bmlxdWVMZW5ndGggPSAwO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IHByaW1pdGl2ZXNbaV07XG4gICAgICBjb25zdCBwcmltaXRpdmVVaWQgPSBwcmltaXRpdmUucHJpbWl0aXZlVWlkO1xuICAgICAgaWYgKHByaW1pdGl2ZVVpZCA8IDApIHtcbiAgICAgICAgcHJpbWl0aXZlc1t1bmlxdWVMZW5ndGgrK10gPSBwcmltaXRpdmU7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgaWYgKHByaW1pdGl2ZVVpZCA+PSBzdGFtcC5sZW5ndGgpIHtcbiAgICAgICAgLy8gR3JvdyB0aGUgc3RhbXAgYXJyYXkgdXAgdG8gdGhlIGxhcmdlc3QgcHJpbWl0aXZlIFVJRCBzZWVuIHNvIGZhci5cbiAgICAgICAgY29uc3QgbmV3U3RhbXAgPSBuZXcgVWludDMyQXJyYXkoTWF0aC5tYXgocHJpbWl0aXZlVWlkICsgMSwgc3RhbXAubGVuZ3RoICogMiwgNjQpKTtcbiAgICAgICAgbmV3U3RhbXAuc2V0KHN0YW1wKTtcbiAgICAgICAgc2NyYXRjaC5zdGFtcCA9IG5ld1N0YW1wO1xuICAgICAgICBzdGFtcCA9IG5ld1N0YW1wO1xuICAgICAgfVxuICAgICAgaWYgKHN0YW1wW3ByaW1pdGl2ZVVpZF0gPT09IHN0YW1wVGljaykge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIHN0YW1wW3ByaW1pdGl2ZVVpZF0gPSBzdGFtcFRpY2s7XG4gICAgICBwcmltaXRpdmVzW3VuaXF1ZUxlbmd0aCsrXSA9IHByaW1pdGl2ZTtcbiAgICB9XG4gICAgcHJpbWl0aXZlcy5sZW5ndGggPSB1bmlxdWVMZW5ndGg7XG4gIH1cblxuICAvKiogU29ydCBjb21wYXJhdG9yIHNoYXJlZCBieSBldmVyeSByZW5kZXIgcGFzcyAoYXZvaWRzIGFsbG9jYXRpbmcgYSBjbG9zdXJlIHBlciBmcmFtZSkuICovXG4gIHByaXZhdGUgc3RhdGljIF9fY29tcGFyZVByaW1pdGl2ZXMoYTogUHJpbWl0aXZlLCBiOiBQcmltaXRpdmUpIHtcbiAgICAvLyBCbGVuZCBwcmltaXRpdmVzIG11c3QgYmUgY29tcG9zaXRlZCBiYWNrLXRvLWZyb250LiBLZWVwIHRoZSB0cmFuc2x1Y2VuY3lcbiAgICAvLyBjbGFzc2VzIChvcGFxdWUgLyB0cmFuc2x1Y2VudCAvIGJsZW5kIHdpdGggb3Igd2l0aG91dCBaV3JpdGUpIGdyb3VwZWQgYnlcbiAgICAvLyB0aGUgc29ydCBrZXksIGJ1dCBvcmRlciBwcmltaXRpdmVzIHdpdGhpbiB0aGUgc2FtZSBibGVuZCBjbGFzcyBieSB2aWV3XG4gICAgLy8gZGVwdGggaW5zdGVhZCBvZiBieSBtYXRlcmlhbC5cbiAgICBjb25zdCBhQmxlbmRDbGFzcyA9IGlzQmxlbmRXaXRoWldyaXRlKGEpID8gMSA6IGlzQmxlbmRXaXRob3V0WldyaXRlKGEpID8gMiA6IDA7XG4gICAgY29uc3QgYkJsZW5kQ2xhc3MgPSBpc0JsZW5kV2l0aFpXcml0ZShiKSA/IDEgOiBpc0JsZW5kV2l0aG91dFpXcml0ZShiKSA/IDIgOiAwO1xuICAgIGlmIChhQmxlbmRDbGFzcyAhPT0gMCAmJiBhQmxlbmRDbGFzcyA9PT0gYkJsZW5kQ2xhc3MpIHtcbiAgICAgIHJldHVybiBhLl92aWV3RGVwdGggLSBiLl92aWV3RGVwdGg7XG4gICAgfVxuICAgIGNvbnN0IGRlbHRhID0gYS5fc29ydGtleSAtIGIuX3NvcnRrZXk7XG4gICAgaWYgKGRlbHRhICE9PSAwKSB7XG4gICAgICByZXR1cm4gZGVsdGE7XG4gICAgfVxuICAgIHJldHVybiBhLl92aWV3RGVwdGggLSBiLl92aWV3RGVwdGg7XG4gIH1cblxuICAvKipcbiAgICogQnVpbGRzIHRoZSBwcmltaXRpdmUgVUlEIGxpc3QgdXNlZCBmb3IgZHJhd2luZy4gVGhlIHRyYWlsaW5nIGAtMWAgaXMgdGhlIHNlbnRpbmVsXG4gICAqIHRoYXQgdGVybWluYXRlcyB0aGUgbGlzdC5cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fY3JlYXRlUHJpbWl0aXZlVWlkcyhwcmltaXRpdmVzOiBQcmltaXRpdmVbXSk6IENvbXBvbmVudFNJRFtdIHtcbiAgICBjb25zdCBwcmltaXRpdmVDb3VudCA9IHByaW1pdGl2ZXMubGVuZ3RoO1xuICAgIGNvbnN0IHByaW1pdGl2ZVVpZHMgPSBuZXcgQXJyYXk8Q29tcG9uZW50U0lEPihwcmltaXRpdmVDb3VudCArIDEpO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgcHJpbWl0aXZlQ291bnQ7IGkrKykge1xuICAgICAgcHJpbWl0aXZlVWlkc1tpXSA9IHByaW1pdGl2ZXNbaV0ucHJpbWl0aXZlVWlkO1xuICAgIH1cbiAgICBwcmltaXRpdmVVaWRzW3ByaW1pdGl2ZUNvdW50XSA9IC0xO1xuICAgIHJldHVybiBwcmltaXRpdmVVaWRzO1xuICB9XG5cbiAgLyoqIFJldHVybnMgKGFuZCBsYXppbHkgY3JlYXRlcykgdGhlIHJldXNhYmxlIHNjcmF0Y2ggYnVmZmVycyBvZiBhIHJlbmRlciBwYXNzLiAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2dldFNvcnRTY3JhdGNoKHJlbmRlclBhc3M6IFJlbmRlclBhc3MpOiBNZXNoUmVuZGVyZXJTb3J0U2NyYXRjaCB7XG4gICAgbGV0IHNjcmF0Y2ggPSBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19zb3J0U2NyYXRjaE1hcC5nZXQocmVuZGVyUGFzcyk7XG4gICAgaWYgKHNjcmF0Y2ggPT09IHVuZGVmaW5lZCkge1xuICAgICAgc2NyYXRjaCA9IHtcbiAgICAgICAgcHJpbWl0aXZlczogW10sXG4gICAgICAgIHN0YW1wOiBuZXcgVWludDMyQXJyYXkoNjQpLFxuICAgICAgICBzdGFtcFRpY2s6IDAsXG4gICAgICAgIGN1bGxlZEVudGl0eVN0YW1wOiBuZXcgVWludDMyQXJyYXkoNjQpLFxuICAgICAgICBoYW5kbGVkRW50aXR5U3RhbXA6IG5ldyBVaW50MzJBcnJheSg2NCksXG4gICAgICAgIG1lc2hDdWxsVGljazogbmV3IFdlYWtNYXAoKSxcbiAgICAgICAgY3VsbFRpY2s6IDAsXG4gICAgICAgIGN1bGxlZEVudGl0eUNvdW50OiAwLFxuICAgICAgICBjdWxsaW5nSWQ6IDAsXG4gICAgICAgIGtleWVkUHJpbWl0aXZlczogW10sXG4gICAgICAgIGlzR3B1Q3VsbGluZ0FjdGl2ZTogdW5kZWZpbmVkLFxuICAgICAgICBpc0NvbXB1dGVTa2lubmluZ0VuYWJsZWQ6IHVuZGVmaW5lZCxcbiAgICAgICAgY3VsbGVkSW5zdGFuY2VkTWVzaENvbXBvbmVudHM6IFtdLFxuICAgICAgICBtZXNoQXBwZW5kVGljazogbmV3IFdlYWtNYXAoKSxcbiAgICAgIH07XG4gICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19zb3J0U2NyYXRjaE1hcC5zZXQocmVuZGVyUGFzcywgc2NyYXRjaCk7XG4gICAgfVxuICAgIHJldHVybiBzY3JhdGNoO1xuICB9XG5cbiAgLyoqXG4gICAqIENvbW1vbiBwcmUtcmVuZGVyaW5nIHNldHVwIG1ldGhvZCB0aGF0IHByZXBhcmVzIHRoZSByZW5kZXJpbmcgc3RyYXRlZ3kuXG4gICAqIEluaXRpYWxpemVzIHRoZSByZW5kZXJpbmcgc3RyYXRlZ3kgaWYgbm90IGFscmVhZHkgc2V0IGFuZCBjYWxscyBpdHMgcHJlcmVuZGVyIG1ldGhvZC5cbiAgICovXG4gIHN0YXRpYyBjb21tb25fJHByZXJlbmRlcihlbmdpbmU6IEVuZ2luZSkge1xuICAgIGNvbnN0IGVuZ2luZVVpZCA9IGVuZ2luZS5vYmplY3RVSUQ7XG4gICAgLy8gVGhpcyBydW5zIG9uY2UgcGVyIGZyYW1lLCBzbyB0aGUgc3RyYXRlZ3kgaXMgbWVtb2l6ZWQgaW5zdGVhZCBvZiBkb2luZyBhXG4gICAgLy8gYE1hcC5oYXNgICsgYE1hcC5nZXRgIHBhaXIgb24gZXZlcnkgZnJhbWUuXG4gICAgbGV0IHN0cmF0ZWd5ID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fcHJlcmVuZGVyU3RyYXRlZ3k7XG4gICAgaWYgKHN0cmF0ZWd5ID09PSB1bmRlZmluZWQgfHwgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fcHJlcmVuZGVyU3RyYXRlZ3lFbmdpbmVVaWQgIT09IGVuZ2luZVVpZCkge1xuICAgICAgc3RyYXRlZ3kgPSBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19jZ0FwaVJlbmRlcmluZ1N0cmF0ZWd5TWFwLmdldChlbmdpbmVVaWQpO1xuICAgICAgaWYgKHN0cmF0ZWd5ID09PSB1bmRlZmluZWQpIHtcbiAgICAgICAgLy8gUG9zc2libGUgaWYgdGhlcmUgaXMgbm8gbWVzaCBlbnRpdHkgaW4gdGhlIHNjZW5lXG4gICAgICAgIGNvbnN0IHJlbmRlckJhY2tlbmQgPSBlbmdpbmUuZW5naW5lU3RhdGUuY3VycmVudFJlbmRlckJhY2tlbmQ7XG4gICAgICAgIHRoaXMuY29tbW9uXyRsb2FkKHsgcmVuZGVyQmFja2VuZCwgZW5naW5lIH0pO1xuICAgICAgICBzdHJhdGVneSA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2NnQXBpUmVuZGVyaW5nU3RyYXRlZ3lNYXAuZ2V0KGVuZ2luZVVpZCk7XG4gICAgICAgIGlmIChzdHJhdGVneSA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19wcmVyZW5kZXJTdHJhdGVneUVuZ2luZVVpZCA9IGVuZ2luZVVpZDtcbiAgICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX3ByZXJlbmRlclN0cmF0ZWd5ID0gc3RyYXRlZ3k7XG4gICAgfVxuICAgIC8vIENhbGwgY29tbW9uXyRwcmVyZW5kZXIgb2YgdGhlIFdlYkdML1dlYkdQVSByZW5kZXJpbmcgc3RyYXRlZ3lcbiAgICBzdHJhdGVneS5wcmVyZW5kZXIoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb21tb24gcmVuZGVyaW5nIG1ldGhvZCB0aGF0IGV4ZWN1dGVzIHRoZSBhY3R1YWwgcmVuZGVyaW5nIG9mIHByaW1pdGl2ZXMuXG4gICAqIERlbGVnYXRlcyB0byB0aGUgYXBwcm9wcmlhdGUgcmVuZGVyaW5nIHN0cmF0ZWd5IChXZWJHTCBvciBXZWJHUFUpLlxuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFRoZSByZW5kZXIgcGFzcyBjb250ZXh0XG4gICAqIEBwYXJhbSByZW5kZXJQYXNzVGlja0NvdW50IC0gVGhlIHRpY2sgY291bnQgZm9yIHRoaXMgcmVuZGVyIHBhc3NcbiAgICogQHBhcmFtIHByaW1pdGl2ZVVpZHMgLSBBcnJheSBvZiBwcmltaXRpdmUgVUlEcyB0byByZW5kZXJcbiAgICogQHBhcmFtIGRpc3BsYXlJZHggLSBUaGUgaW5kZXggb2YgdGhlIGRpc3BsYXkgdG8gcmVuZGVyIHRvXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlXG4gICAqIEByZXR1cm5zIFRydWUgaWYgcmVuZGVyaW5nIHdhcyBzdWNjZXNzZnVsLCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIHN0YXRpYyBjb21tb25fJHJlbmRlcih7XG4gICAgcmVuZGVyUGFzcyxcbiAgICByZW5kZXJQYXNzVGlja0NvdW50LFxuICAgIHByaW1pdGl2ZVVpZHMsXG4gICAgZGlzcGxheUlkeCxcbiAgICBlbmdpbmUsXG4gIH06IHtcbiAgICByZW5kZXJQYXNzOiBSZW5kZXJQYXNzO1xuICAgIHJlbmRlclBhc3NUaWNrQ291bnQ6IENvdW50O1xuICAgIHByaW1pdGl2ZVVpZHM6IFByaW1pdGl2ZVVJRFtdO1xuICAgIGRpc3BsYXlJZHg6IEluZGV4O1xuICAgIGVuZ2luZTogRW5naW5lO1xuICB9KTogYm9vbGVhbiB7XG4gICAgLy8gQ2FsbCBjb21tb25fJHJlbmRlciBvZiBXZWJHTFJlbmRlcmluZ1N0cmF0ZWd5XG4gICAgcmV0dXJuIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2NnQXBpUmVuZGVyaW5nU3RyYXRlZ3lNYXBcbiAgICAgIC5nZXQoZW5naW5lLm9iamVjdFVJRCkhXG4gICAgICAuY29tbW9uXyRyZW5kZXIocHJpbWl0aXZlVWlkcywgcmVuZGVyUGFzcywgcmVuZGVyUGFzc1RpY2tDb3VudCwgZGlzcGxheUlkeCk7XG4gIH1cblxuICAvKipcbiAgICogSW5zdGFuY2Utc3BlY2lmaWMgcmVuZGVyIG1ldGhvZCBmb3IgdGhpcyBtZXNoIHJlbmRlcmVyIGNvbXBvbmVudC5cbiAgICogQ3VycmVudGx5IGVtcHR5IGFzIHJlbmRlcmluZyBpcyBoYW5kbGVkIGJ5IHRoZSBzdGF0aWMgY29tbW9uXyRyZW5kZXIgbWV0aG9kLlxuICAgKiBAcGFyYW0gaSAtIFRoZSBpbmRleCBvZiB0aGlzIGNvbXBvbmVudCBpbiB0aGUgcmVuZGVyIHF1ZXVlXG4gICAqIEBwYXJhbSByZW5kZXJQYXNzIC0gVGhlIHJlbmRlciBwYXNzIGNvbnRleHRcbiAgICogQHBhcmFtIHJlbmRlclBhc3NUaWNrQ291bnQgLSBUaGUgdGljayBjb3VudCBmb3IgdGhpcyByZW5kZXIgcGFzc1xuICAgKi9cbiAgJHJlbmRlcigpIHt9XG5cbiAgLyoqXG4gICAqIFBlcmZvcm1zIGEgc2hhbGxvdyBjb3B5IG9mIHByb3BlcnRpZXMgZnJvbSBhbm90aGVyIE1lc2hSZW5kZXJlckNvbXBvbmVudC5cbiAgICogQ29waWVzIGN1YmUgbWFwIHNldHRpbmdzIGFuZCBjb250cmlidXRpb25zIHdpdGhvdXQgZGVlcCBjbG9uaW5nIHRoZSB0ZXh0dXJlcy5cbiAgICogQHBhcmFtIGNvbXBvbmVudF8gLSBUaGUgc291cmNlIGNvbXBvbmVudCB0byBjb3B5IGZyb21cbiAgICovXG4gIF9zaGFsbG93Q29weUZyb20oY29tcG9uZW50XzogQ29tcG9uZW50KTogdm9pZCB7XG4gICAgY29uc3QgY29tcG9uZW50ID0gY29tcG9uZW50XyBhcyBNZXNoUmVuZGVyZXJDb21wb25lbnQ7XG5cbiAgICB0aGlzLl9fZGlmZnVzZUN1YmVNYXAgPSBjb21wb25lbnQuX19kaWZmdXNlQ3ViZU1hcDtcbiAgICB0aGlzLl9fc3BlY3VsYXJDdWJlTWFwID0gY29tcG9uZW50Ll9fc3BlY3VsYXJDdWJlTWFwO1xuICAgIHRoaXMuZGlmZnVzZUN1YmVNYXBDb250cmlidXRpb24gPSBjb21wb25lbnQuZGlmZnVzZUN1YmVNYXBDb250cmlidXRpb247XG4gICAgdGhpcy5zcGVjdWxhckN1YmVNYXBDb250cmlidXRpb24gPSBjb21wb25lbnQuc3BlY3VsYXJDdWJlTWFwQ29udHJpYnV0aW9uO1xuICAgIHRoaXMucm90YXRpb25PZkN1YmVNYXAgPSBjb21wb25lbnQucm90YXRpb25PZkN1YmVNYXA7XG4gIH1cblxuICAvKipcbiAgICogRGVzdHJveXMgdGhpcyBjb21wb25lbnQgYW5kIGNsZWFucyB1cCBpdHMgcmVzb3VyY2VzLlxuICAgKiBDbGVhcnMgY3ViZSBtYXAgcmVmZXJlbmNlcyBhbmQgY2FsbHMgdGhlIHBhcmVudCBkZXN0cm95IG1ldGhvZC5cbiAgICovXG4gIF9kZXN0cm95KCk6IHZvaWQge1xuICAgIHN1cGVyLl9kZXN0cm95KCk7XG4gICAgdGhpcy5fX2NsZWFyUGVuZGluZ0xvYWQoKTtcbiAgICB0aGlzLl9fZGlmZnVzZUN1YmVNYXAgPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5fX3NwZWN1bGFyQ3ViZU1hcCA9IHVuZGVmaW5lZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBBZGRzIHRoZSBNZXNoUmVuZGVyZXIgY29tcG9uZW50IGZ1bmN0aW9uYWxpdHkgdG8gYW4gZW50aXR5IGNsYXNzLlxuICAgKiBUaGlzIG1ldGhvZCBleHRlbmRzIHRoZSBlbnRpdHkgYmFzZSBjbGFzcyB3aXRoIG1lc2ggcmVuZGVyZXIgc3BlY2lmaWMgbWV0aG9kcy5cbiAgICogQHBhcmFtIGJhc2UgLSBUaGUgdGFyZ2V0IGVudGl0eSBiYXNlIGNsYXNzXG4gICAqIEBwYXJhbSBfY29tcG9uZW50Q2xhc3MgLSBUaGUgY29tcG9uZW50IGNsYXNzIHRvIGFkZCAodW51c2VkIHBhcmFtZXRlciBmb3IgdHlwZSBzYWZldHkpXG4gICAqIEByZXR1cm5zIFRoZSBlbmhhbmNlZCBlbnRpdHkgY2xhc3Mgd2l0aCBtZXNoIHJlbmRlcmVyIG1ldGhvZHNcbiAgICovXG4gIGFkZFRoaXNDb21wb25lbnRUb0VudGl0eTxFbnRpdHlCYXNlIGV4dGVuZHMgSUVudGl0eSwgU29tZUNvbXBvbmVudENsYXNzIGV4dGVuZHMgdHlwZW9mIENvbXBvbmVudD4oXG4gICAgYmFzZTogRW50aXR5QmFzZSxcbiAgICBfY29tcG9uZW50Q2xhc3M6IFNvbWVDb21wb25lbnRDbGFzc1xuICApIHtcbiAgICBjbGFzcyBNZXNoUmVuZGVyZXJFbnRpdHkgZXh0ZW5kcyAoYmFzZS5jb25zdHJ1Y3RvciBhcyBhbnkpIHtcbiAgICAgIGdldE1lc2hSZW5kZXJlcigpIHtcbiAgICAgICAgcmV0dXJuIHRoaXMuZ2V0Q29tcG9uZW50QnlDb21wb25lbnRUSUQoXG4gICAgICAgICAgV2VsbEtub3duQ29tcG9uZW50VElEcy5NZXNoUmVuZGVyZXJDb21wb25lbnRUSURcbiAgICAgICAgKSBhcyBNZXNoUmVuZGVyZXJDb21wb25lbnQ7XG4gICAgICB9XG4gICAgfVxuICAgIGFwcGx5TWl4aW5zKGJhc2UsIE1lc2hSZW5kZXJlckVudGl0eSk7XG4gICAgcmV0dXJuIGJhc2UgYXMgdW5rbm93biBhcyBDb21wb25lbnRUb0NvbXBvbmVudE1ldGhvZHM8U29tZUNvbXBvbmVudENsYXNzPiAmIEVudGl0eUJhc2U7XG4gIH1cblxuICAvKipcbiAgICogQ2xlYW5zIHVwIHN0YXRpYyByZXNvdXJjZXMgYXNzb2NpYXRlZCB3aXRoIHRoZSBzcGVjaWZpZWQgZW5naW5lLlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZSB0byBjbGVhbiB1cCByZXNvdXJjZXMgZm9yXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgc3RhdGljIF9jbGVhbnVwRm9yRW5naW5lKGVuZ2luZTogRW5naW5lKTogdm9pZCB7XG4gICAgY29uc3Qgc3RyYXRlZ3kgPSBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19jZ0FwaVJlbmRlcmluZ1N0cmF0ZWd5TWFwLmdldChlbmdpbmUub2JqZWN0VUlEKTtcbiAgICBpZiAoc3RyYXRlZ3kgIT0gbnVsbCkge1xuICAgICAgc3RyYXRlZ3kuZGVzdHJveSgpO1xuICAgIH1cbiAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19jZ0FwaVJlbmRlcmluZ1N0cmF0ZWd5TWFwLmRlbGV0ZShlbmdpbmUub2JqZWN0VUlEKTtcbiAgICAvLyBEcm9wIHRoZSBtZW1vaXplZCBzdHJhdGVneSBzbyB0aGF0IGEgc3RhbGUgaW5zdGFuY2UgaXMgbmV2ZXIgcmV1c2VkLlxuICAgIGlmIChNZXNoUmVuZGVyZXJDb21wb25lbnQuX19wcmVyZW5kZXJTdHJhdGVneUVuZ2luZVVpZCA9PT0gZW5naW5lLm9iamVjdFVJRCkge1xuICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fcHJlcmVuZGVyU3RyYXRlZ3lFbmdpbmVVaWQgPSAtMTtcbiAgICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX3ByZXJlbmRlclN0cmF0ZWd5ID0gdW5kZWZpbmVkO1xuICAgIH1cbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQVVBLFNBQVMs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LElBQW9CO0FBdkIvQyx1QkF3QklDLEtBQXNCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQXhCMUIsdUJBK0JJSixLQUErQyxvQkFBSSxJQUFJO0FBQUE7QUEvQjNELHVCQWtDSW9CLEtBQWlFLG9CQUFJLFFBQVE7QUFBQTtBQWxDakYsdUJBcUNJRSxLQUEwQztBQXJDcEQsSUFBTSx3QkFBTjsiLAogICJuYW1lcyI6IFsiX19kaWZmdXNlQ3ViZU1hcENvbnRyaWJ1dGlvbiIsICJfX3NwZWN1bGFyQ3ViZU1hcENvbnRyaWJ1dGlvbiIsICJfX3JvdGF0aW9uT2ZDdWJlTWFwIiwgIl9fdXBkYXRlQ291bnQiLCAiX19maW5nZXJQcmludCIsICJfX2ZpbmdlclByaW50SWQiLCAiX19kaWZmdXNlQ3ViZU1hcCIsICJfX3NwZWN1bGFyQ3ViZU1hcCIsICJfX3NoZWVuQ3ViZU1hcCIsICJfX3BlbmRpbmdMb2FkU2V0IiwgIl9fY2xlYXJQZW5kaW5nTG9hZCIsICJfX2ludGVybkZpbmdlclByaW50SWQiLCAiX19maW5nZXJQcmludElkcyIsICJfX25leHRGaW5nZXJQcmludElkIiwgIl9fY2dBcGlSZW5kZXJpbmdTdHJhdGVneU1hcCIsICJfX2VuZ2luZSIsICJfX2dldFNvcnRTY3JhdGNoIiwgIl9fY3VsbGluZ1dpdGhWaWV3RnJ1c3R1bSIsICJfX3JlbW92ZUR1cGxpY2F0ZWRQcmltaXRpdmVzIiwgIl9fY29tcGFyZVByaW1pdGl2ZXMiLCAiX19jcmVhdGVQcmltaXRpdmVVaWRzIiwgIl9fY3VsbGluZ0lkQ291bnRlciIsICJfX3N0YW1wRW50aXR5IiwgIl9fYXBwZW5kUHJpbWl0aXZlc09mTWVzaENvbXBvbmVudCIsICJfX21hcmtNZXNoQXBwZW5kZWQiLCAiX19zdGFtcEN1bGxlZEVudGl0eSIsICJfX2RlZmVyQ3VsbGVkSW5zdGFuY2VkTWVzaCIsICJfX2N1bGxTaWJsaW5nSW5zdGFuY2VzIiwgIl9fYXBwZW5kUHJpbWl0aXZlc09mQ3VsbGVkSW5zdGFuY2VkTWVzaGVzIiwgIl9fc29ydFNjcmF0Y2hNYXAiLCAiX19wcmVyZW5kZXJTdHJhdGVneSIsICJfX3ByZXJlbmRlclN0cmF0ZWd5RW5naW5lVWlkIiwgIl9fc2hhZGVyUHJvZ3JhbUhhbmRsZU9mUHJpbWl0aXZlT2JqZWN0VWlkcyJdCn0K
