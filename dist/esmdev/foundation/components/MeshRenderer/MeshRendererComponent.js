// src/foundation/components/MeshRenderer/MeshRendererComponent.ts
import { getMultiDrawStateKeyId } from "../../../webgl/draw/MultiDraw.js";
import { Component } from "../../core/Component.js";
import { applyMixins } from "../../core/EntityRepository.js";
import { ProcessStage } from "../../definitions/ProcessStage.js";
import { RenderBackend } from "../../definitions/RenderBackend.js";
import { isBlend, isBlendWithoutZWrite, isBlendWithZWrite, isTranslucent } from "../../geometry/types/GeometryTypes.js";
import {
  _isColorWriteMaskFull,
  _isDrawOrderIndependent,
  _isSameColorWriteMask
} from "../../materials/core/MaterialRenderState.js";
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
    this.ia = 0;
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
    return _MeshRendererComponent.Zd.size > 0;
  }
  /**
   * Marks this renderer as needing the Load stage because its mesh was assigned, replaced or its
   * vertex data changed. The renderer is processed by the next Load stage, which also runs while
   * the scene is otherwise static (see `hasPendingLoad`).
   */
  markNeedsLoad() {
    this.ia++;
    _MeshRendererComponent.ia++;
    _MeshRendererComponent.Zd.add(this);
    this.moveStageTo(ProcessStage.Load);
  }
  /**
   * Removes this renderer from the set that keeps the Load stage running.
   */
  ae() {
    _MeshRendererComponent.Zd.delete(this);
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
      this.ae();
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
    this.ae();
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
    const webglResourceRepository = engine.webglResourceRepository;
    const multiDrawGroupVersion = webglResourceRepository != null ? webglResourceRepository.getMultiDrawRepository(engine).version : 0;
    const scratch = _MeshRendererComponent.he(renderPass);
    const isGpuCullingActive = _MeshRendererComponent._isGpuCullingActive(engine, renderPass);
    const drawOrderVersion = engine.materialRepository._drawOrderVersion;
    if (TransformComponent.getUpdateCount(engine) === renderPass._lastTransformComponentsUpdateCount && _getCameraControllerUpdateCount(engine) === renderPass._lastCameraControllerComponentsUpdateCount && SceneGraphComponent.getUpdateCount(engine) === renderPass._lastSceneGraphComponentsUpdateCount && multiDrawGroupVersion === renderPass._lastMultiDrawGroupVersion && isGpuCullingActive === scratch.isGpuCullingActive && engine.config.isComputeSkinningEnabled === scratch.isComputeSkinningEnabled && drawOrderVersion === scratch.drawOrderVersion && renderPass._drawStateVersion === scratch.drawStateVersion) {
      return renderPass._lastPrimitiveUids;
    }
    scratch.isGpuCullingActive = isGpuCullingActive;
    scratch.isComputeSkinningEnabled = engine.config.isComputeSkinningEnabled;
    scratch.drawOrderVersion = drawOrderVersion;
    const isDrawStateChanged = renderPass._drawStateVersion !== scratch.drawStateVersion;
    scratch.drawStateVersion = renderPass._drawStateVersion;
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
    const primitives = _MeshRendererComponent.ie(
      cameraComponent,
      renderPass._optimizedMeshComponents,
      scratch.primitives,
      scratch,
      isGpuCullingActive
    );
    _MeshRendererComponent.je(primitives, scratch);
    if (primitives.length > 1) {
      primitives.sort(_MeshRendererComponent.ke);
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
      _MeshRendererComponent.le(primitives, _lastOpaqueIndex + 1, scratch, renderPass);
    }
    const primitiveUids = _MeshRendererComponent.me(primitives);
    let resultChanged = isDrawStateChanged;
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
  static ie(cameraComponent, meshComponents, outPrimitives, scratch, isGpuCullingActive) {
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
    scratch.cullingId = ++_MeshRendererComponent.ge;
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
      scratch.handledEntityStamp = _MeshRendererComponent.de(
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
        _MeshRendererComponent.be(meshComponent, cameraComponent, outPrimitives);
        _MeshRendererComponent.ee(meshComponent, scratch, cullTick);
        continue;
      }
      if (!sceneGraph.isVisible) {
        _MeshRendererComponent.ce(scratch, meshComponent.entityUID, cullTick);
        _MeshRendererComponent.fe(meshComponent, scratch);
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
          _MeshRendererComponent.ce(scratch, meshComponent.entityUID, cullTick);
          _MeshRendererComponent.fe(meshComponent, scratch);
          continue;
        }
      }
      _MeshRendererComponent.be(meshComponent, cameraComponent, outPrimitives);
      _MeshRendererComponent.ee(meshComponent, scratch, cullTick);
    }
    _MeshRendererComponent.ne(meshComponents, frustum, scratch, cullTick, isGpuCullingActive);
    _MeshRendererComponent.oe(cameraComponent, outPrimitives, scratch, cullTick);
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
  static ne(meshComponents, frustum, scratch, cullTick, isGpuCullingActive) {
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
          _MeshRendererComponent.ce(scratch, entityUID, cullTick);
        }
      }
    }
  }
  /**
   * Remembers a culled mesh component whose mesh is shared by other instances: an instanced draw call renders
   * every instance of the mesh, so the mesh must still be drawn when another instance is visible.
   */
  static fe(meshComponent, scratch) {
    const mesh = meshComponent.mesh;
    if (mesh !== void 0 && mesh.meshEntitiesInner.length > 1) {
      scratch.culledInstancedMeshComponents.push(meshComponent);
    }
  }
  static ee(meshComponent, scratch, cullTick) {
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
  static oe(cameraComponent, outPrimitives, scratch, cullTick) {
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
        _MeshRendererComponent.be(meshComponent, cameraComponent, outPrimitives);
      }
    }
    meshComponents.length = 0;
  }
  static ce(scratch, entityUID, cullTick) {
    scratch.culledEntityStamp = _MeshRendererComponent.de(scratch.culledEntityStamp, entityUID, cullTick);
    scratch.culledEntityCount++;
  }
  /**
   * Writes `cullTick` into `stamp[entityUID]`, growing the array up to the largest EntityUID seen so far.
   * @returns The stamp array, which is a new array when it has grown
   */
  static de(stamp, entityUID, cullTick) {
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
    const scratch = _MeshRendererComponent._d.get(renderPass);
    if (scratch === void 0 || scratch.cullTick === 0) {
      return void 0;
    }
    return scratch;
  }
  /**
   * Appends the primitives of a mesh component to `outPrimitives` and computes the
   * view depth for blended primitives.
   */
  static be(meshComponent, cameraComponent, outPrimitives) {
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
  static je(primitives, scratch) {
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
  /**
   * Reorders the opaque range (`primitives[0, opaqueCount)`) by effective material and multi-draw group, so that
   * consecutive draws share their GPU state and can be merged. A draw whose depth state depends on the draw order
   * (`_isDrawOrderIndependent`) keeps its place: the draws before and after it are reordered separately. So does a
   * draw that does not write every color channel when the range has draws with other color write masks (see
   * `_isColorWriteMaskFull`); draws that all write the same channels (e.g. the moments of a point light shadow map)
   * are still reordered.
   */
  static le(primitives, opaqueCount, scratch, renderPass) {
    var _a;
    const keyed = scratch.keyedPrimitives;
    if (keyed.length < opaqueCount) {
      for (let i = keyed.length; i < opaqueCount; i++) {
        keyed.push({ primitive: null, segment: 0, keyId: 0, index: 0 });
      }
    } else {
      keyed.length = opaqueCount;
    }
    let hasMixedColorWriteMasks = false;
    if (opaqueCount > 0) {
      const firstMask = renderPass.getAppropriateMaterial(primitives[0]).renderState.colorWriteMask;
      for (let i = 1; i < opaqueCount; i++) {
        const mask = renderPass.getAppropriateMaterial(primitives[i]).renderState.colorWriteMask;
        if (!_isSameColorWriteMask(firstMask, mask)) {
          hasMixedColorWriteMasks = true;
          break;
        }
      }
    }
    let segment = 0;
    for (let i = 0; i < opaqueCount; i++) {
      const primitive = primitives[i];
      const material = renderPass.getAppropriateMaterial(primitive);
      const renderState = material.renderState;
      const isOrderDependent = !_isDrawOrderIndependent(renderState) || hasMixedColorWriteMasks && !_isColorWriteMaskFull(renderState);
      if (isOrderDependent) {
        segment++;
      }
      const entry = keyed[i];
      entry.primitive = primitive;
      entry.segment = segment;
      entry.index = i;
      entry.keyId = (_a = getMultiDrawStateKeyId(primitive, material)) != null ? _a : -(material.materialUID + 1);
      if (isOrderDependent) {
        segment++;
      }
    }
    keyed.sort((a, b) => a.segment - b.segment || a.keyId - b.keyId || a.index - b.index);
    for (let i = 0; i < opaqueCount; i++) {
      primitives[i] = keyed[i].primitive;
    }
  }
  /** Sort comparator shared by every render pass (avoids allocating a closure per frame). */
  static ke(a, b) {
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
  static me(primitives) {
    const primitiveCount = primitives.length;
    const primitiveUids = new Array(primitiveCount + 1);
    for (let i = 0; i < primitiveCount; i++) {
      primitiveUids[i] = primitives[i].primitiveUid;
    }
    primitiveUids[primitiveCount] = -1;
    return primitiveUids;
  }
  /** Returns (and lazily creates) the reusable scratch buffers of a render pass. */
  static he(renderPass) {
    let scratch = _MeshRendererComponent._d.get(renderPass);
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
        drawOrderVersion: -1,
        drawStateVersion: -1,
        culledInstancedMeshComponents: [],
        meshAppendTick: /* @__PURE__ */ new WeakMap()
      };
      _MeshRendererComponent._d.set(renderPass, scratch);
    }
    return scratch;
  }
  /**
   * Common pre-rendering setup method that prepares the rendering strategy.
   * Initializes the rendering strategy if not already set and calls its prerender method.
   */
  static common_$prerender(engine) {
    const engineUid = engine.objectUID;
    let strategy = _MeshRendererComponent.$d;
    if (strategy === void 0 || _MeshRendererComponent.Yd !== engineUid) {
      strategy = _MeshRendererComponent.Xd.get(engineUid);
      if (strategy === void 0) {
        const renderBackend = engine.engineState.currentRenderBackend;
        this.common_$load({ renderBackend, engine });
        strategy = _MeshRendererComponent.Xd.get(engineUid);
        if (strategy === void 0) {
          return;
        }
      }
      _MeshRendererComponent.Yd = engineUid;
      _MeshRendererComponent.$d = strategy;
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
  _shallowCopyFrom(_component) {
  }
  /**
   * Destroys this component and cleans up its resources.
   * Clears cube map references and calls the parent destroy method.
   */
  _destroy() {
    super._destroy();
    this.ae();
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
    if (_MeshRendererComponent.Yd === engine.objectUID) {
      _MeshRendererComponent.Yd = -1;
      _MeshRendererComponent.$d = void 0;
    }
  }
};
_MeshRendererComponent.Xd = /* @__PURE__ */ new Map();
_MeshRendererComponent.pe = /* @__PURE__ */ new Map();
_MeshRendererComponent.ia = 0;
_MeshRendererComponent._isFrustumCullingEnabled = true;
/** Monotonic id of the latest culling pass, used as a per-mesh visit stamp. */
_MeshRendererComponent.ge = 0;
/**
 * Renderers whose mesh was assigned, replaced or whose vertex data changed and that still
 * have to visit the Load stage. Reported to the Engine so that the Load stage runs even while
 * the scene is otherwise static (see `hasPendingLoad`).
 */
_MeshRendererComponent.Zd = /* @__PURE__ */ new Set();
/** Per-render-pass scratch buffers reused by sort_$render to avoid per-frame allocations. */
_MeshRendererComponent._d = /* @__PURE__ */ new WeakMap();
/** Memoized rendering strategy for common_$prerender (the hot path runs once per frame). */
_MeshRendererComponent.Yd = -1;
var MeshRendererComponent = _MeshRendererComponent;
export {
  MeshRendererComponent
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vY29tcG9uZW50cy9NZXNoUmVuZGVyZXIvTWVzaFJlbmRlcmVyQ29tcG9uZW50LnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgdHlwZSB7XG4gIENHQVBJUmVzb3VyY2VIYW5kbGUsXG4gIENvbXBvbmVudFNJRCxcbiAgQ29tcG9uZW50VElELFxuICBDb3VudCxcbiAgRW50aXR5VUlELFxuICBJbmRleCxcbiAgT2JqZWN0VUlELFxuICBQcmltaXRpdmVVSUQsXG59IGZyb20gJy4uLy4uLy4uL3R5cGVzL0NvbW1vblR5cGVzJztcbmltcG9ydCB7IGdldE11bHRpRHJhd1N0YXRlS2V5SWQgfSBmcm9tICcuLi8uLi8uLi93ZWJnbC9kcmF3L011bHRpRHJhdyc7XG5pbXBvcnQgdHlwZSB7IFJuV2ViR0wsIFdlYkdMU3RyYXRlZ3kgfSBmcm9tICcuLi8uLi8uLi93ZWJnbC9tYWluJztcbmltcG9ydCB0eXBlIHsgUm5XZWJHcHUgfSBmcm9tICcuLi8uLi8uLi93ZWJncHUvbWFpbic7XG5pbXBvcnQgdHlwZSB7IFdlYkdwdVN0cmF0ZWd5QmFzaWMgfSBmcm9tICcuLi8uLi8uLi93ZWJncHUvc3RyYXRlZ3kvV2ViR3B1U3RyYXRlZ3lCYXNpYyc7XG5pbXBvcnQgeyBDb21wb25lbnQgfSBmcm9tICcuLi8uLi9jb3JlL0NvbXBvbmVudCc7XG5pbXBvcnQgdHlwZSB7IElFbnRpdHkgfSBmcm9tICcuLi8uLi9jb3JlL0VudGl0eSc7XG5pbXBvcnQgeyBhcHBseU1peGlucywgdHlwZSBFbnRpdHlSZXBvc2l0b3J5IH0gZnJvbSAnLi4vLi4vY29yZS9FbnRpdHlSZXBvc2l0b3J5JztcbmltcG9ydCB7IFByb2Nlc3NTdGFnZSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1Byb2Nlc3NTdGFnZSc7XG5pbXBvcnQgeyBSZW5kZXJCYWNrZW5kLCB0eXBlIFJlbmRlckJhY2tlbmRFbnVtIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvUmVuZGVyQmFja2VuZCc7XG5pbXBvcnQgdHlwZSB7IFByaW1pdGl2ZSB9IGZyb20gJy4uLy4uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgeyBpc0JsZW5kLCBpc0JsZW5kV2l0aG91dFpXcml0ZSwgaXNCbGVuZFdpdGhaV3JpdGUsIGlzVHJhbnNsdWNlbnQgfSBmcm9tICcuLi8uLi9nZW9tZXRyeS90eXBlcy9HZW9tZXRyeVR5cGVzJztcbmltcG9ydCB7XG4gIF9pc0NvbG9yV3JpdGVNYXNrRnVsbCxcbiAgX2lzRHJhd09yZGVySW5kZXBlbmRlbnQsXG4gIF9pc1NhbWVDb2xvcldyaXRlTWFzayxcbn0gZnJvbSAnLi4vLi4vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWxSZW5kZXJTdGF0ZSc7XG5pbXBvcnQgdHlwZSB7IENHQVBJU3RyYXRlZ3kgfSBmcm9tICcuLi8uLi9yZW5kZXJlci9DR0FQSVN0cmF0ZWd5JztcbmltcG9ydCB0eXBlIHsgUmVuZGVyUGFzcyB9IGZyb20gJy4uLy4uL3JlbmRlcmVyL1JlbmRlclBhc3MnO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB7IE1vZHVsZU1hbmFnZXIgfSBmcm9tICcuLi8uLi9zeXN0ZW0vTW9kdWxlTWFuYWdlcic7XG5pbXBvcnQgeyBDYW1lcmFDb21wb25lbnQgfSBmcm9tICcuLi9DYW1lcmEvQ2FtZXJhQ29tcG9uZW50JztcbmltcG9ydCB7IF9nZXRDYW1lcmFDb250cm9sbGVyVXBkYXRlQ291bnQgfSBmcm9tICcuLi9DYW1lcmFDb250cm9sbGVyL0NhbWVyYUNvbnRyb2xsZXJVcGRhdGVDb3VudCc7XG5pbXBvcnQgdHlwZSB7IENvbXBvbmVudFRvQ29tcG9uZW50TWV0aG9kcyB9IGZyb20gJy4uL0NvbXBvbmVudFR5cGVzJztcbmltcG9ydCB0eXBlIHsgTWVzaENvbXBvbmVudCB9IGZyb20gJy4uL01lc2gvTWVzaENvbXBvbmVudCc7XG5pbXBvcnQgeyBTY2VuZUdyYXBoQ29tcG9uZW50IH0gZnJvbSAnLi4vU2NlbmVHcmFwaC9TY2VuZUdyYXBoQ29tcG9uZW50JztcbmltcG9ydCB7IFRyYW5zZm9ybUNvbXBvbmVudCB9IGZyb20gJy4uL1RyYW5zZm9ybS9UcmFuc2Zvcm1Db21wb25lbnQnO1xuaW1wb3J0IHsgV2VsbEtub3duQ29tcG9uZW50VElEcyB9IGZyb20gJy4uL1dlbGxLbm93bkNvbXBvbmVudFRJRHMnO1xuXG4vKipcbiAqIFJldXNhYmxlIHdvcmtpbmcgYnVmZmVycyBmb3Igb25lIHJlbmRlciBwYXNzLlxuICpcbiAqIGBzb3J0XyRyZW5kZXJgIHJ1bnMgZXZlcnkgZnJhbWUgYW5kIHVzZWQgdG8gYWxsb2NhdGUgYSBmaWx0ZXJlZCBtZXNoIGNvbXBvbmVudFxuICogYXJyYXksIGEgYFNldGAsIGEgbWFwcGVkIGFycmF5IGFuZCBzZXZlcmFsIGNsb3N1cmVzIHBlciBjYWxsLiBBbGwgb2YgdGhlbSBhcmVcbiAqIHJlcGxhY2VkIGJ5IHRoZXNlIHBlci1yZW5kZXItcGFzcyBzY3JhdGNoIGJ1ZmZlcnMuXG4gKi9cbnR5cGUgTWVzaFJlbmRlcmVyU29ydFNjcmF0Y2ggPSB7XG4gIC8qKiBQcmltaXRpdmVzIGNvbGxlY3RlZCBieSB0aGUgY3VsbGluZyBwYXNzLiAqL1xuICBwcmltaXRpdmVzOiBQcmltaXRpdmVbXTtcbiAgLyoqIFBlci1wcmltaXRpdmUgc3RhbXAgdXNlZCB0byByZW1vdmUgZHVwbGljYXRlcyB3aXRob3V0IGEgYFNldGAuICovXG4gIHN0YW1wOiBVaW50MzJBcnJheTtcbiAgLyoqIEN1cnJlbnQgc3RhbXAgdmFsdWU7IGEgcHJpbWl0aXZlIGlzIGEgZHVwbGljYXRlIHdoaWxlIGBzdGFtcFt1aWRdID09PSBzdGFtcFRpY2tgLiAqL1xuICBzdGFtcFRpY2s6IG51bWJlcjtcbiAgLyoqIFBlci1FbnRpdHlVSUQgc3RhbXA7IGFuIGVudGl0eSB3YXMgY3VsbGVkIGJ5IHRoZSBsYXRlc3QgY3VsbGluZyB3aGlsZSBgY3VsbGVkRW50aXR5U3RhbXBbdWlkXSA9PT0gY3VsbFRpY2tgLiAqL1xuICBjdWxsZWRFbnRpdHlTdGFtcDogVWludDMyQXJyYXk7XG4gIC8qKiBQZXItRW50aXR5VUlEIHN0YW1wOyBhbiBlbnRpdHkgd2FzIGhhbmRsZWQgYnkgdGhlIGxhdGVzdCBjdWxsaW5nIHdoaWxlIGBoYW5kbGVkRW50aXR5U3RhbXBbdWlkXSA9PT0gY3VsbFRpY2tgLiAqL1xuICBoYW5kbGVkRW50aXR5U3RhbXA6IFVpbnQzMkFycmF5O1xuICAvKiogUGVyLW1lc2ggc3RhbXA7IHRoZSBpbnN0YW5jZXMgc2hhcmluZyBhIG1lc2ggd2VyZSBjdWxsZWQgYnkgdGhlIGxhdGVzdCBjdWxsaW5nIHdoaWxlIGl0IGVxdWFscyBgY3VsbFRpY2tgLiAqL1xuICBtZXNoQ3VsbFRpY2s6IFdlYWtNYXA8b2JqZWN0LCBudW1iZXI+O1xuICAvKiogU3RhbXAgdmFsdWUgb2YgdGhlIGxhdGVzdCBjdWxsaW5nIG9mIHRoaXMgcmVuZGVyIHBhc3MgKDAgbWVhbnMgbm8gY3VsbGluZyBoYXMgcnVuIHlldCkuICovXG4gIGN1bGxUaWNrOiBudW1iZXI7XG4gIC8qKiBOdW1iZXIgb2YgZW50aXRpZXMgY3VsbGVkIGJ5IHRoZSBsYXRlc3QgY3VsbGluZy4gMCBtZWFucyBldmVyeSBpbnN0YW5jZSBzdGF5cyB2aXNpYmxlLiAqL1xuICBjdWxsZWRFbnRpdHlDb3VudDogbnVtYmVyO1xuICAvKiogR2xvYmFsbHkgdW5pcXVlIGlkIG9mIHRoZSBsYXRlc3QgY3VsbGluZywgdXNlZCB0byB2aXNpdCBlYWNoIG1lc2ggb25jZSBpbiB0aGUgaW5zdGFuY2UgcHJlcGFzcy4gKi9cbiAgY3VsbGluZ0lkOiBudW1iZXI7XG4gIC8qKiBSZXVzZWQgb2JqZWN0cyBvZiB0aGUgb3BhcXVlIG11bHRpLWRyYXcgcmVvcmRlciwgc28gYSBzb3J0IGRvZXMgbm90IGFsbG9jYXRlIHBlciBwcmltaXRpdmUuICovXG4gIGtleWVkUHJpbWl0aXZlczogeyBwcmltaXRpdmU6IFByaW1pdGl2ZSB8IG51bGw7IHNlZ21lbnQ6IG51bWJlcjsga2V5SWQ6IG51bWJlcjsgaW5kZXg6IG51bWJlciB9W107XG4gIC8qKiBXaGV0aGVyIHRoZSBsYXRlc3Qgc29ydCByYW4gd2l0aCBHUFUgY3VsbGluZyBhY3RpdmUgKHNlZSBgX2lzR3B1Q3VsbGluZ0FjdGl2ZWApOyB1bmRlZmluZWQgYmVmb3JlIHRoZSBmaXJzdC4gKi9cbiAgaXNHcHVDdWxsaW5nQWN0aXZlOiBib29sZWFuIHwgdW5kZWZpbmVkO1xuICAvKiogYENvbmZpZy5pc0NvbXB1dGVTa2lubmluZ0VuYWJsZWRgIG9mIHRoZSBsYXRlc3Qgc29ydDsgdW5kZWZpbmVkIGJlZm9yZSB0aGUgZmlyc3QuICovXG4gIGlzQ29tcHV0ZVNraW5uaW5nRW5hYmxlZDogYm9vbGVhbiB8IHVuZGVmaW5lZDtcbiAgLyoqIGBNYXRlcmlhbFJlcG9zaXRvcnkuX2RyYXdPcmRlclZlcnNpb25gIG9mIHRoZSBsYXRlc3Qgc29ydCAodGhlIG11bHRpLWRyYXcgcmVvcmRlciBkZXBlbmRzIG9uIGl0KTsgLTEgYmVmb3JlIHRoZSBmaXJzdC4gKi9cbiAgZHJhd09yZGVyVmVyc2lvbjogbnVtYmVyO1xuICAvKiogYFJlbmRlclBhc3MuX2RyYXdTdGF0ZVZlcnNpb25gIG9mIHRoZSBsYXRlc3Qgc29ydCAodGhlIG11bHRpLWRyYXcgcmVvcmRlciBkZXBlbmRzIG9uIGl0KTsgLTEgYmVmb3JlIHRoZSBmaXJzdC4gKi9cbiAgZHJhd1N0YXRlVmVyc2lvbjogbnVtYmVyO1xuICAvKipcbiAgICogVGhlIGN1bGxlZCBtZXNoIGNvbXBvbmVudHMgb2YgdGhlIGxhdGVzdCBjdWxsaW5nIHdob3NlIG1lc2ggaXMgc2hhcmVkIGJ5IG90aGVyIGluc3RhbmNlcy4gVGhlaXIgcHJpbWl0aXZlcyBhcmVcbiAgICogc3RpbGwgZHJhd24gd2hlbiBhbm90aGVyIGluc3RhbmNlIG9mIHRoZSBtZXNoIGlzIHZpc2libGUgKHNlZSBgX19hcHBlbmRQcmltaXRpdmVzT2ZDdWxsZWRJbnN0YW5jZWRNZXNoZXNgKS5cbiAgICovXG4gIGN1bGxlZEluc3RhbmNlZE1lc2hDb21wb25lbnRzOiBNZXNoQ29tcG9uZW50W107XG4gIC8qKiBQZXItbWVzaCBzdGFtcDsgdGhlIHByaW1pdGl2ZXMgb2YgdGhlIG1lc2ggd2VyZSBhcHBlbmRlZCBieSB0aGUgbGF0ZXN0IGN1bGxpbmcgd2hpbGUgaXQgZXF1YWxzIGBjdWxsVGlja2AuICovXG4gIG1lc2hBcHBlbmRUaWNrOiBXZWFrTWFwPG9iamVjdCwgbnVtYmVyPjtcbn07XG5cbi8qKlxuICogQ3VsbGluZyByZXN1bHQgb2YgYSByZW5kZXIgcGFzcyBmb3IgcGVyLWluc3RhbmNlIGN1bGxpbmcgb2YgaW5zdGFuY2VkIGRyYXcgY2FsbHMuXG4gKiBBbiBlbnRpdHkgd2FzIGN1bGxlZCBpbiB0aGUgcmVuZGVyIHBhc3Mgd2hpbGUgYGN1bGxlZEVudGl0eVN0YW1wW2VudGl0eVVJRF0gPT09IGN1bGxUaWNrYC5cbiAqL1xuZXhwb3J0IHR5cGUgSW5zdGFuY2VDdWxsaW5nU3RhdGUgPSB7XG4gIHJlYWRvbmx5IGN1bGxlZEVudGl0eVN0YW1wOiBVaW50MzJBcnJheTtcbiAgcmVhZG9ubHkgY3VsbFRpY2s6IG51bWJlcjtcbiAgLyoqIE51bWJlciBvZiBlbnRpdGllcyBjdWxsZWQgYnkgdGhlIGxhdGVzdCBjdWxsaW5nLiAwIG1lYW5zIGV2ZXJ5IGluc3RhbmNlIHN0YXlzIHZpc2libGUuICovXG4gIHJlYWRvbmx5IGN1bGxlZEVudGl0eUNvdW50OiBudW1iZXI7XG4gIC8qKiBHbG9iYWxseSB1bmlxdWUgaWQgb2YgdGhlIGxhdGVzdCBjdWxsaW5nLiAqL1xuICByZWFkb25seSBjdWxsaW5nSWQ6IG51bWJlcjtcbn07XG5cbi8qKlxuICogTWVzaFJlbmRlcmVyQ29tcG9uZW50IGlzIGEgY29tcG9uZW50IHRoYXQgbWFuYWdlcyB0aGUgcmVuZGVyaW5nIG9mIGEgbWVzaCBlbnRpdHkuXG4gKiBJdCBoYW5kbGVzIHRoZSBtZXNoIHJlbmRlcmluZyBwaXBlbGluZSwgZnJ1c3R1bSBjdWxsaW5nLCBhbmQgcmVuZGVyaW5nIG9wdGltaXphdGlvbiB0aHJvdWdoIHZhcmlvdXNcbiAqIHN0cmF0ZWdpZXMuIFRoZSBpbWFnZS1iYXNlZCBsaWdodGluZyBjb21lcyBmcm9tIHRoZSBlbnZpcm9ubWVudCBvZiB0aGUgcmVuZGVyIHBhc3MgKHNlZSBgRW52aXJvbm1lbnRgKS5cbiAqL1xuZXhwb3J0IGNsYXNzIE1lc2hSZW5kZXJlckNvbXBvbmVudCBleHRlbmRzIENvbXBvbmVudCB7XG4gIHByaXZhdGUgc3RhdGljIF9fY2dBcGlSZW5kZXJpbmdTdHJhdGVneU1hcDogTWFwPE9iamVjdFVJRCwgQ0dBUElTdHJhdGVneT4gPSBuZXcgTWFwKCk7XG4gIHN0YXRpYyBfX3NoYWRlclByb2dyYW1IYW5kbGVPZlByaW1pdGl2ZU9iamVjdFVpZHM6IE1hcDxPYmplY3RVSUQsIENHQVBJUmVzb3VyY2VIYW5kbGU+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIF9fdXBkYXRlQ291bnQgPSAwO1xuICBwcml2YXRlIHN0YXRpYyBfX3VwZGF0ZUNvdW50ID0gMDtcbiAgcHVibGljIHN0YXRpYyBfaXNGcnVzdHVtQ3VsbGluZ0VuYWJsZWQgPSB0cnVlO1xuICAvKiogTW9ub3RvbmljIGlkIG9mIHRoZSBsYXRlc3QgY3VsbGluZyBwYXNzLCB1c2VkIGFzIGEgcGVyLW1lc2ggdmlzaXQgc3RhbXAuICovXG4gIHByaXZhdGUgc3RhdGljIF9fY3VsbGluZ0lkQ291bnRlciA9IDA7XG5cbiAgLyoqXG4gICAqIFJlbmRlcmVycyB3aG9zZSBtZXNoIHdhcyBhc3NpZ25lZCwgcmVwbGFjZWQgb3Igd2hvc2UgdmVydGV4IGRhdGEgY2hhbmdlZCBhbmQgdGhhdCBzdGlsbFxuICAgKiBoYXZlIHRvIHZpc2l0IHRoZSBMb2FkIHN0YWdlLiBSZXBvcnRlZCB0byB0aGUgRW5naW5lIHNvIHRoYXQgdGhlIExvYWQgc3RhZ2UgcnVucyBldmVuIHdoaWxlXG4gICAqIHRoZSBzY2VuZSBpcyBvdGhlcndpc2Ugc3RhdGljIChzZWUgYGhhc1BlbmRpbmdMb2FkYCkuXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX3BlbmRpbmdMb2FkU2V0OiBTZXQ8TWVzaFJlbmRlcmVyQ29tcG9uZW50PiA9IG5ldyBTZXQoKTtcblxuICAvKiogUGVyLXJlbmRlci1wYXNzIHNjcmF0Y2ggYnVmZmVycyByZXVzZWQgYnkgc29ydF8kcmVuZGVyIHRvIGF2b2lkIHBlci1mcmFtZSBhbGxvY2F0aW9ucy4gKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19zb3J0U2NyYXRjaE1hcDogV2Vha01hcDxSZW5kZXJQYXNzLCBNZXNoUmVuZGVyZXJTb3J0U2NyYXRjaD4gPSBuZXcgV2Vha01hcCgpO1xuXG4gIC8qKiBNZW1vaXplZCByZW5kZXJpbmcgc3RyYXRlZ3kgZm9yIGNvbW1vbl8kcHJlcmVuZGVyICh0aGUgaG90IHBhdGggcnVucyBvbmNlIHBlciBmcmFtZSkuICovXG4gIHByaXZhdGUgc3RhdGljIF9fcHJlcmVuZGVyU3RyYXRlZ3lFbmdpbmVVaWQ6IE9iamVjdFVJRCA9IC0xO1xuICBwcml2YXRlIHN0YXRpYyBfX3ByZXJlbmRlclN0cmF0ZWd5OiBDR0FQSVN0cmF0ZWd5IHwgdW5kZWZpbmVkO1xuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgbmV3IE1lc2hSZW5kZXJlckNvbXBvbmVudCBpbnN0YW5jZS5cbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAgICogQHBhcmFtIGVudGl0eVVpZCAtIFRoZSB1bmlxdWUgaWRlbnRpZmllciBvZiB0aGUgZW50aXR5IHRoaXMgY29tcG9uZW50IGJlbG9uZ3MgdG9cbiAgICogQHBhcmFtIGNvbXBvbmVudFNpZCAtIFRoZSBjb21wb25lbnQncyBzeXN0ZW0gaWRlbnRpZmllclxuICAgKiBAcGFyYW0gZW50aXR5UmVwb3NpdG9yeSAtIFRoZSByZXBvc2l0b3J5IG1hbmFnaW5nIGVudGl0aWVzXG4gICAqIEBwYXJhbSBpc1JlVXNlIC0gV2hldGhlciB0aGlzIGNvbXBvbmVudCBpcyBiZWluZyByZXVzZWQgZnJvbSBhIHBvb2xcbiAgICovXG4gIGNvbnN0cnVjdG9yKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIGVudGl0eVVpZDogRW50aXR5VUlELFxuICAgIGNvbXBvbmVudFNpZDogQ29tcG9uZW50U0lELFxuICAgIGVudGl0eVJlcG9zaXRvcnk6IEVudGl0eVJlcG9zaXRvcnksXG4gICAgaXNSZVVzZTogYm9vbGVhblxuICApIHtcbiAgICBzdXBlcihlbmdpbmUsIGVudGl0eVVpZCwgY29tcG9uZW50U2lkLCBlbnRpdHlSZXBvc2l0b3J5LCBpc1JlVXNlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjb21wb25lbnQgdHlwZSBJRCBmb3IgTWVzaFJlbmRlcmVyQ29tcG9uZW50LlxuICAgKiBAcmV0dXJucyBUaGUgY29tcG9uZW50IHR5cGUgSURcbiAgICovXG4gIHN0YXRpYyBnZXQgY29tcG9uZW50VElEKCkge1xuICAgIHJldHVybiBXZWxsS25vd25Db21wb25lbnRUSURzLk1lc2hSZW5kZXJlckNvbXBvbmVudFRJRDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjb21wb25lbnQgdHlwZSBJRCBmb3IgdGhpcyBpbnN0YW5jZS5cbiAgICogQHJldHVybnMgVGhlIGNvbXBvbmVudCB0eXBlIElEXG4gICAqL1xuICBnZXQgY29tcG9uZW50VElEKCk6IENvbXBvbmVudFRJRCB7XG4gICAgcmV0dXJuIFdlbGxLbm93bkNvbXBvbmVudFRJRHMuTWVzaFJlbmRlcmVyQ29tcG9uZW50VElEO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHVwZGF0ZSBjb3VudCBmb3IgdGhpcyBjb21wb25lbnQgaW5zdGFuY2UuXG4gICAqIEByZXR1cm5zIFRoZSBjdXJyZW50IHVwZGF0ZSBjb3VudFxuICAgKi9cbiAgZ2V0IHVwZGF0ZUNvdW50KCkge1xuICAgIHJldHVybiB0aGlzLl9fdXBkYXRlQ291bnQ7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgZ2xvYmFsIHVwZGF0ZSBjb3VudCBmb3IgYWxsIE1lc2hSZW5kZXJlckNvbXBvbmVudCBpbnN0YW5jZXMuXG4gICAqIEByZXR1cm5zIFRoZSBnbG9iYWwgdXBkYXRlIGNvdW50XG4gICAqL1xuICBzdGF0aWMgZ2V0IHVwZGF0ZUNvdW50KCkge1xuICAgIHJldHVybiBNZXNoUmVuZGVyZXJDb21wb25lbnQuX191cGRhdGVDb3VudDtcbiAgfVxuXG4gIC8qKlxuICAgKiBXaGV0aGVyIGFueSBtZXNoIHJlbmRlcmVyIHN0aWxsIGhhcyB0byB2aXNpdCB0aGUgTG9hZCBzdGFnZS5cbiAgICpcbiAgICogVGhlIEVuZ2luZSBza2lwcyB0aGUgTG9hZCBhbmQgTG9naWMgc3RhZ2VzIHdoaWxlIG5vdGhpbmcgY2hhbmdlZC4gQSBtZXNoIGFzc2lnbmVkIG9yIHJlcGxhY2VkXG4gICAqIGFmdGVyIGl0cyByZW5kZXJlciB3YXMgbG9hZGVkIChgTWVzaENvbXBvbmVudC5zZXRNZXNoYCkgc3RpbGwgbmVlZHMgdGhlIExvYWQgc3RhZ2UgdG8gY3JlYXRlXG4gICAqIGl0cyBHUFUgdmVydGV4IGRhdGEsIHNvIHRoZSBFbmdpbmUgaW5jbHVkZXMgdGhpcyBzdGF0ZSBpbiBpdHMgc3RhZ2UgZ2F0ZS4gQSBjb3VudGVyIGlzIG5vdFxuICAgKiBlbm91Z2ggZm9yIHRoaXM6IHRoZSBFbmdpbmUgcmVjb3JkcyBpdHMgY291bnRlcnMgYXQgdGhlIGVuZCBvZiBhIGZyYW1lLCB3aGljaCB3b3VsZCBzd2FsbG93IGFcbiAgICogY2hhbmdlIG1hZGUgbGF0ZXIgaW4gdGhhdCBzYW1lIGZyYW1lIChmb3IgZXhhbXBsZSBmcm9tIHRoZSBMb2dpYyBzdGFnZSkuXG4gICAqXG4gICAqIEByZXR1cm5zIFRydWUgd2hpbGUgYXQgbGVhc3Qgb25lIHJlbmRlcmVyIGlzIHdhaXRpbmcgZm9yIHRoZSBMb2FkIHN0YWdlXG4gICAqL1xuICBzdGF0aWMgZ2V0IGhhc1BlbmRpbmdMb2FkKCkge1xuICAgIHJldHVybiBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19wZW5kaW5nTG9hZFNldC5zaXplID4gMDtcbiAgfVxuXG4gIC8qKlxuICAgKiBNYXJrcyB0aGlzIHJlbmRlcmVyIGFzIG5lZWRpbmcgdGhlIExvYWQgc3RhZ2UgYmVjYXVzZSBpdHMgbWVzaCB3YXMgYXNzaWduZWQsIHJlcGxhY2VkIG9yIGl0c1xuICAgKiB2ZXJ0ZXggZGF0YSBjaGFuZ2VkLiBUaGUgcmVuZGVyZXIgaXMgcHJvY2Vzc2VkIGJ5IHRoZSBuZXh0IExvYWQgc3RhZ2UsIHdoaWNoIGFsc28gcnVucyB3aGlsZVxuICAgKiB0aGUgc2NlbmUgaXMgb3RoZXJ3aXNlIHN0YXRpYyAoc2VlIGBoYXNQZW5kaW5nTG9hZGApLlxuICAgKi9cbiAgbWFya05lZWRzTG9hZCgpOiB2b2lkIHtcbiAgICB0aGlzLl9fdXBkYXRlQ291bnQrKztcbiAgICAvLyBSZW5kZXIgYnVuZGxlcyByZWNvcmRlZCBiZWZvcmUgdGhpcyBwb2ludCBtYXkgb21pdCB0aGUgbWVzaCAoaXQgaGFkIG5vIHZlcnRleCBkYXRhIHlldCkgb3JcbiAgICAvLyBkcmF3IHRoZSBwcmV2aW91cyBtZXNoLCBzbyB0aGV5IGhhdmUgdG8gYmUgcmVjb3JkZWQgYWdhaW4gYWZ0ZXIgdGhlIExvYWQgc3RhZ2UgZmluaXNoZWQuXG4gICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fdXBkYXRlQ291bnQrKztcbiAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19wZW5kaW5nTG9hZFNldC5hZGQodGhpcyk7XG4gICAgdGhpcy5tb3ZlU3RhZ2VUbyhQcm9jZXNzU3RhZ2UuTG9hZCk7XG4gIH1cblxuICAvKipcbiAgICogUmVtb3ZlcyB0aGlzIHJlbmRlcmVyIGZyb20gdGhlIHNldCB0aGF0IGtlZXBzIHRoZSBMb2FkIHN0YWdlIHJ1bm5pbmcuXG4gICAqL1xuICBwcml2YXRlIF9fY2xlYXJQZW5kaW5nTG9hZCgpOiB2b2lkIHtcbiAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19wZW5kaW5nTG9hZFNldC5kZWxldGUodGhpcyk7XG4gIH1cblxuICAvKipcbiAgICogQ29tbW9uIGxvYWRpbmcgbWV0aG9kIHRoYXQgaW5pdGlhbGl6ZXMgdGhlIHJlbmRlcmluZyBzdHJhdGVneSBiYXNlZCBvbiB0aGUgcmVuZGVyIGJhY2tlbmQuXG4gICAqIFRoaXMgbWV0aG9kIHNldHMgdXAgZWl0aGVyIFdlYkdQVSBvciBXZWJHTCByZW5kZXJpbmcgc3RyYXRlZ2llcy5cbiAgICogQHBhcmFtIHJlbmRlckJhY2tlbmQgLSBUaGUgcmVuZGVyIGJhY2tlbmQgdG8gdXNlIChXZWJHUFUgb3IgV2ViR0wpXG4gICAqL1xuICBzdGF0aWMgY29tbW9uXyRsb2FkKHsgcmVuZGVyQmFja2VuZCwgZW5naW5lIH06IHsgcmVuZGVyQmFja2VuZDogUmVuZGVyQmFja2VuZEVudW07IGVuZ2luZTogRW5naW5lIH0pIHtcbiAgICBjb25zdCBtb2R1bGVNYW5hZ2VyID0gTW9kdWxlTWFuYWdlci5nZXRJbnN0YW5jZSgpO1xuICAgIGNvbnN0IGVuZ2luZVVpZCA9IGVuZ2luZS5vYmplY3RVSUQ7XG5cbiAgICAvLyBTdHJhdGVneVxuICAgIGlmIChyZW5kZXJCYWNrZW5kID09PSBSZW5kZXJCYWNrZW5kLldlYkdQVSkge1xuICAgICAgY29uc3QgbW9kdWxlTmFtZSA9ICd3ZWJncHUnO1xuICAgICAgY29uc3Qgd2ViZ3B1TW9kdWxlID0gbW9kdWxlTWFuYWdlci5nZXRNb2R1bGUobW9kdWxlTmFtZSkhIGFzIFJuV2ViR3B1O1xuICAgICAgaWYgKCFNZXNoUmVuZGVyZXJDb21wb25lbnQuX19jZ0FwaVJlbmRlcmluZ1N0cmF0ZWd5TWFwLmhhcyhlbmdpbmVVaWQpKSB7XG4gICAgICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2NnQXBpUmVuZGVyaW5nU3RyYXRlZ3lNYXAuc2V0KGVuZ2luZVVpZCwgd2ViZ3B1TW9kdWxlLldlYkdwdVN0cmF0ZWd5QmFzaWMuaW5pdChlbmdpbmUpKTtcbiAgICAgIH1cbiAgICAgIChNZXNoUmVuZGVyZXJDb21wb25lbnQuX19jZ0FwaVJlbmRlcmluZ1N0cmF0ZWd5TWFwLmdldChlbmdpbmVVaWQpIGFzIFdlYkdwdVN0cmF0ZWd5QmFzaWMpLmNvbW1vbl8kbG9hZCgpO1xuICAgIH0gZWxzZSB7XG4gICAgICBjb25zdCBtb2R1bGVOYW1lID0gJ3dlYmdsJztcbiAgICAgIGNvbnN0IHdlYmdsTW9kdWxlID0gbW9kdWxlTWFuYWdlci5nZXRNb2R1bGUobW9kdWxlTmFtZSkhIGFzIFJuV2ViR0w7XG4gICAgICBpZiAoIU1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2NnQXBpUmVuZGVyaW5nU3RyYXRlZ3lNYXAuaGFzKGVuZ2luZVVpZCkpIHtcbiAgICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fY2dBcGlSZW5kZXJpbmdTdHJhdGVneU1hcC5zZXQoXG4gICAgICAgICAgZW5naW5lVWlkLFxuICAgICAgICAgIHdlYmdsTW9kdWxlLmdldFJlbmRlcmluZ1N0cmF0ZWd5KGVuZ2luZSwgcmVuZGVyQmFja2VuZClcbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICAgIChNZXNoUmVuZGVyZXJDb21wb25lbnQuX19jZ0FwaVJlbmRlcmluZ1N0cmF0ZWd5TWFwLmdldChlbmdpbmVVaWQpIGFzIFdlYkdMU3RyYXRlZ3kpLmNvbW1vbl8kbG9hZCgpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBMb2FkcyBhbmQgaW5pdGlhbGl6ZXMgdGhpcyBtZXNoIHJlbmRlcmVyIGNvbXBvbmVudC5cbiAgICogU2V0cyB1cCB0aGUgY29tcG9uZW50IGZvciByZW5kZXJpbmcgYnkgbG9hZGluZyB0aGUgYXNzb2NpYXRlZCBtZXNoLlxuICAgKi9cbiAgJGxvYWQoKSB7XG4gICAgY29uc3QgbWVzaENvbXBvbmVudCA9IHRoaXMuZW50aXR5LnRyeVRvR2V0TWVzaCgpO1xuICAgIGlmIChtZXNoQ29tcG9uZW50Py5tZXNoID09IG51bGwpIHtcbiAgICAgIC8vIE5vdGhpbmcgdG8gbG9hZCB5ZXQuIE1lc2hDb21wb25lbnQuc2V0TWVzaCBtYXJrcyB0aGlzIHJlbmRlcmVyIGFnYWluIHdoZW4gYSBtZXNoIGlzIHNldC5cbiAgICAgIHRoaXMuX19jbGVhclBlbmRpbmdMb2FkKCk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3Qgc3RyYXRlZ3kgPSBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19jZ0FwaVJlbmRlcmluZ1N0cmF0ZWd5TWFwLmdldCh0aGlzLl9fZW5naW5lLm9iamVjdFVJRCk7XG4gICAgaWYgKHN0cmF0ZWd5ID09IG51bGwpIHtcbiAgICAgIC8vIFRoZSBiYWNrZW5kIHN0cmF0ZWd5IGlzIGluaXRpYWxpemVkIGJ5IGNvbW1vbl8kbG9hZC4gS2VlcCB0aGUgcmVuZGVyZXIgcGVuZGluZyBzbyB0aGF0IGFcbiAgICAgIC8vIGxhdGVyIExvYWQgcGFzcyByZXRyaWVzLlxuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IHJlYWR5ID0gc3RyYXRlZ3kuJGxvYWQobWVzaENvbXBvbmVudCk7XG4gICAgaWYgKCFyZWFkeSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICAvLyBUaGUgbWVzaCBpcyBkcmF3YWJsZSBub3cuIEJ1bXAgdGhlIHVwZGF0ZSBjb3VudCBzbyB0aGF0IHJlbmRlciBidW5kbGVzIHJlY29yZGVkIGJlZm9yZSB0aGVcbiAgICAvLyBMb2FkIHN0YWdlICh3aGljaCBvbWl0IHRoaXMgbWVzaCBvciBkcmF3IHRoZSBwcmV2aW91cyBtZXNoKSBhcmUgcmVjb3JkZWQgYWdhaW4uXG4gICAgdGhpcy5fX3VwZGF0ZUNvdW50Kys7XG4gICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fdXBkYXRlQ291bnQrKztcbiAgICB0aGlzLl9fY2xlYXJQZW5kaW5nTG9hZCgpO1xuICAgIHRoaXMubW92ZVN0YWdlVG8oUHJvY2Vzc1N0YWdlLlVua25vd24pO1xuICB9XG5cbiAgLyoqXG4gICAqIFNvcnRzIGFuZCBmaWx0ZXJzIG1lc2ggY29tcG9uZW50cyBmb3IgcmVuZGVyaW5nIGJhc2VkIG9uIGNhbWVyYSBmcnVzdHVtIGFuZCBtYXRlcmlhbCBwcm9wZXJ0aWVzLlxuICAgKiBQZXJmb3JtcyBmcnVzdHVtIGN1bGxpbmcgYW5kIHNvcnRzIHByaW1pdGl2ZXMgYnkgcmVuZGVyIG9yZGVyIGFuZCBkZXB0aC5cbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAgICogQHBhcmFtIHJlbmRlclBhc3MgLSBUaGUgcmVuZGVyIHBhc3MgY29udGFpbmluZyBtZXNoIGNvbXBvbmVudHMgYW5kIHJlbmRlcmluZyBjb250ZXh0XG4gICAqIEByZXR1cm5zIEFycmF5IG9mIHByaW1pdGl2ZSBVSURzIHNvcnRlZCBmb3Igb3B0aW1hbCByZW5kZXJpbmdcbiAgICovXG4gIHN0YXRpYyBzb3J0XyRyZW5kZXIoZW5naW5lOiBFbmdpbmUsIHJlbmRlclBhc3M6IFJlbmRlclBhc3MpOiBDb21wb25lbnRTSURbXSB7XG4gICAgY29uc3Qgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkgPSBlbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgY29uc3QgbXVsdGlEcmF3R3JvdXBWZXJzaW9uID1cbiAgICAgIHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5ICE9IG51bGwgPyB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5nZXRNdWx0aURyYXdSZXBvc2l0b3J5KGVuZ2luZSkudmVyc2lvbiA6IDA7XG4gICAgY29uc3Qgc2NyYXRjaCA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2dldFNvcnRTY3JhdGNoKHJlbmRlclBhc3MpO1xuICAgIGNvbnN0IGlzR3B1Q3VsbGluZ0FjdGl2ZSA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5faXNHcHVDdWxsaW5nQWN0aXZlKGVuZ2luZSwgcmVuZGVyUGFzcyk7XG4gICAgY29uc3QgZHJhd09yZGVyVmVyc2lvbiA9IGVuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuX2RyYXdPcmRlclZlcnNpb247XG4gICAgaWYgKFxuICAgICAgVHJhbnNmb3JtQ29tcG9uZW50LmdldFVwZGF0ZUNvdW50KGVuZ2luZSkgPT09IHJlbmRlclBhc3MuX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgJiZcbiAgICAgIF9nZXRDYW1lcmFDb250cm9sbGVyVXBkYXRlQ291bnQoZW5naW5lKSA9PT0gcmVuZGVyUGFzcy5fbGFzdENhbWVyYUNvbnRyb2xsZXJDb21wb25lbnRzVXBkYXRlQ291bnQgJiZcbiAgICAgIFNjZW5lR3JhcGhDb21wb25lbnQuZ2V0VXBkYXRlQ291bnQoZW5naW5lKSA9PT0gcmVuZGVyUGFzcy5fbGFzdFNjZW5lR3JhcGhDb21wb25lbnRzVXBkYXRlQ291bnQgJiZcbiAgICAgIG11bHRpRHJhd0dyb3VwVmVyc2lvbiA9PT0gcmVuZGVyUGFzcy5fbGFzdE11bHRpRHJhd0dyb3VwVmVyc2lvbiAmJlxuICAgICAgaXNHcHVDdWxsaW5nQWN0aXZlID09PSBzY3JhdGNoLmlzR3B1Q3VsbGluZ0FjdGl2ZSAmJlxuICAgICAgZW5naW5lLmNvbmZpZy5pc0NvbXB1dGVTa2lubmluZ0VuYWJsZWQgPT09IHNjcmF0Y2guaXNDb21wdXRlU2tpbm5pbmdFbmFibGVkICYmXG4gICAgICBkcmF3T3JkZXJWZXJzaW9uID09PSBzY3JhdGNoLmRyYXdPcmRlclZlcnNpb24gJiZcbiAgICAgIHJlbmRlclBhc3MuX2RyYXdTdGF0ZVZlcnNpb24gPT09IHNjcmF0Y2guZHJhd1N0YXRlVmVyc2lvblxuICAgICkge1xuICAgICAgcmV0dXJuIHJlbmRlclBhc3MuX2xhc3RQcmltaXRpdmVVaWRzO1xuICAgIH1cbiAgICBzY3JhdGNoLmlzR3B1Q3VsbGluZ0FjdGl2ZSA9IGlzR3B1Q3VsbGluZ0FjdGl2ZTtcbiAgICAvLyBNZXNoLl9pc0dwdUN1bGxhYmxlIG9mIHRoZSBkZWZvcm1lZCBtZXNoZXMgZGVwZW5kcyBvbiBpdC5cbiAgICBzY3JhdGNoLmlzQ29tcHV0ZVNraW5uaW5nRW5hYmxlZCA9IGVuZ2luZS5jb25maWcuaXNDb21wdXRlU2tpbm5pbmdFbmFibGVkO1xuICAgIC8vIFRoZSBtdWx0aS1kcmF3IHJlb3JkZXIga2VlcHMgdGhlIGRyYXdzIHdob3NlIGRlcHRoIHN0YXRlIGRlcGVuZHMgb24gdGhlIG9yZGVyIGluIHBsYWNlLlxuICAgIHNjcmF0Y2guZHJhd09yZGVyVmVyc2lvbiA9IGRyYXdPcmRlclZlcnNpb247XG4gICAgLy8gQSBjaGFuZ2VkIG1hdGVyaWFsIG92ZXJyaWRlIG9yIGRlcHRoIGZsYWcgb2YgdGhlIHBhc3MgY2hhbmdlcyB3aGF0IGl0IGRyYXdzIHdpdGggd2l0aG91dCBjaGFuZ2luZyB0aGVcbiAgICAvLyBwcmltaXRpdmVzLCBzbyBpdCBjb3VudHMgYXMgYSBjaGFuZ2VkIHJlc3VsdCBiZWxvdzogdGhlIFdlYkdQVSByZW5kZXIgYnVuZGxlcyByZWNvcmRlZCBiZWZvcmUgbXVzdCBub3QgYmVcbiAgICAvLyByZXBsYXllZC5cbiAgICBjb25zdCBpc0RyYXdTdGF0ZUNoYW5nZWQgPSByZW5kZXJQYXNzLl9kcmF3U3RhdGVWZXJzaW9uICE9PSBzY3JhdGNoLmRyYXdTdGF0ZVZlcnNpb247XG4gICAgc2NyYXRjaC5kcmF3U3RhdGVWZXJzaW9uID0gcmVuZGVyUGFzcy5fZHJhd1N0YXRlVmVyc2lvbjtcblxuICAgIC8vIGdldCBDYW1lcmFDb21wb25lbnRcbiAgICBsZXQgY2FtZXJhQ29tcG9uZW50ID0gcmVuZGVyUGFzcy5jYW1lcmFDb21wb25lbnQ7XG4gICAgLy8gSWYgdGhlIHJlbmRlclBhc3MgZG9lc24ndCBoYXZlIGEgY2FtZXJhQ29tcG9uZW50LCB0aGVuIHdlIGdldCBpdCBvZiB0aGUgbWFpbiBjYW1lcmFcbiAgICBpZiAoY2FtZXJhQ29tcG9uZW50ID09IG51bGwpIHtcbiAgICAgIGNhbWVyYUNvbXBvbmVudCA9IGVuZ2luZS5jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudChcbiAgICAgICAgQ2FtZXJhQ29tcG9uZW50LFxuICAgICAgICBDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudChlbmdpbmUpXG4gICAgICApIGFzIENhbWVyYUNvbXBvbmVudDtcbiAgICB9XG4gICAgaWYgKGNhbWVyYUNvbXBvbmVudCA9PSBudWxsKSB7XG4gICAgICBjb25zdCBjYW1lcmFDb21wb25lbnRzID0gZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50c1dpdGhUeXBlKENhbWVyYUNvbXBvbmVudCkgYXMgQ2FtZXJhQ29tcG9uZW50W107XG4gICAgICBjYW1lcmFDb21wb25lbnQgPSBjYW1lcmFDb21wb25lbnRzLmZpbmQoYyA9PiBjPy5faXNBbGl2ZSkhO1xuICAgICAgQ2FtZXJhQ29tcG9uZW50LnNldEN1cnJlbnQoZW5naW5lLCBjYW1lcmFDb21wb25lbnQuY29tcG9uZW50U0lEKTtcbiAgICB9XG4gICAgaWYgKHJlbmRlclBhc3MuaXNWclJlbmRlcmluZykge1xuICAgICAgY29uc3Qgd2VieHJTeXN0ZW0gPSBlbmdpbmUuX3dlYlhSU3lzdGVtSWZFbmFibGVkO1xuICAgICAgaWYgKHdlYnhyU3lzdGVtPy5pc1dlYlhSTW9kZSkge1xuICAgICAgICBjYW1lcmFDb21wb25lbnQgPSB3ZWJ4clN5c3RlbS5fZ2V0Q2FtZXJhQ29tcG9uZW50QXQoMCkgYXMgQ2FtZXJhQ29tcG9uZW50O1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIEZydXN0dW1DdWxsaW5nICh3cml0ZXMgaW50byB0aGUgcmV1c2FibGUgcGVyLXJlbmRlci1wYXNzIHNjcmF0Y2ggYXJyYXkpXG4gICAgY29uc3QgcHJpbWl0aXZlcyA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2N1bGxpbmdXaXRoVmlld0ZydXN0dW0oXG4gICAgICBjYW1lcmFDb21wb25lbnQsXG4gICAgICByZW5kZXJQYXNzLl9vcHRpbWl6ZWRNZXNoQ29tcG9uZW50cyxcbiAgICAgIHNjcmF0Y2gucHJpbWl0aXZlcyxcbiAgICAgIHNjcmF0Y2gsXG4gICAgICBpc0dwdUN1bGxpbmdBY3RpdmVcbiAgICApO1xuXG4gICAgLy8gQWZ0ZXIgRnJ1c3R1bSBDdWxsaW5nLCByZW1vdmUgZHVwbGljYXRlZCBQcmltaXRpdmVzXG4gICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fcmVtb3ZlRHVwbGljYXRlZFByaW1pdGl2ZXMocHJpbWl0aXZlcywgc2NyYXRjaCk7XG5cbiAgICAvLyBTb3J0IGJ5IHNvcnRrZXlcbiAgICBpZiAocHJpbWl0aXZlcy5sZW5ndGggPiAxKSB7XG4gICAgICBwcmltaXRpdmVzLnNvcnQoTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fY29tcGFyZVByaW1pdGl2ZXMpO1xuICAgIH1cblxuICAgIGxldCBfbGFzdE9wYXF1ZUluZGV4ID0gcHJpbWl0aXZlcy5sZW5ndGggLSAxO1xuICAgIGxldCBfbGFzdFRyYW5zbHVjZW50SW5kZXggPSBwcmltaXRpdmVzLmxlbmd0aCAtIDE7XG4gICAgbGV0IF9sYXN0QmxlbmRXaXRoWldyaXRlSW5kZXggPSBwcmltaXRpdmVzLmxlbmd0aCAtIDE7XG4gICAgbGV0IF9sYXN0QmxlbmRXaXRob3V0WldyaXRlSW5kZXggPSBwcmltaXRpdmVzLmxlbmd0aCAtIDE7XG5cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHByaW1pdGl2ZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IHByaW1pdGl2ZXNbaV07XG4gICAgICBjb25zdCB0cmFuc2x1Y2VuY3kgPSBpc1RyYW5zbHVjZW50KHByaW1pdGl2ZSk7XG4gICAgICBpZiAodHJhbnNsdWNlbmN5KSB7XG4gICAgICAgIF9sYXN0T3BhcXVlSW5kZXggPSBpIC0gMTtcbiAgICAgICAgYnJlYWs7XG4gICAgICB9XG4gICAgICBjb25zdCBibGVuZFdpdGhaV3JpdGUgPSBpc0JsZW5kV2l0aFpXcml0ZShwcmltaXRpdmUpO1xuICAgICAgaWYgKGJsZW5kV2l0aFpXcml0ZSkge1xuICAgICAgICBfbGFzdE9wYXF1ZUluZGV4ID0gaSAtIDE7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgICAgY29uc3QgYmxlbmRXaXRob3V0WldyaXRlID0gaXNCbGVuZFdpdGhvdXRaV3JpdGUocHJpbWl0aXZlKTtcbiAgICAgIGlmIChibGVuZFdpdGhvdXRaV3JpdGUpIHtcbiAgICAgICAgX2xhc3RPcGFxdWVJbmRleCA9IGkgLSAxO1xuICAgICAgICBicmVhaztcbiAgICAgIH1cbiAgICB9XG5cbiAgICBmb3IgKGxldCBpID0gX2xhc3RPcGFxdWVJbmRleCArIDE7IGkgPCBwcmltaXRpdmVzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBwcmltaXRpdmUgPSBwcmltaXRpdmVzW2ldO1xuICAgICAgY29uc3QgYmxlbmRXaXRoWldyaXRlID0gaXNCbGVuZFdpdGhaV3JpdGUocHJpbWl0aXZlKTtcbiAgICAgIGlmIChibGVuZFdpdGhaV3JpdGUpIHtcbiAgICAgICAgX2xhc3RUcmFuc2x1Y2VudEluZGV4ID0gaSAtIDE7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgICAgY29uc3QgYmxlbmRXaXRob3V0WldyaXRlID0gaXNCbGVuZFdpdGhvdXRaV3JpdGUocHJpbWl0aXZlKTtcbiAgICAgIGlmIChibGVuZFdpdGhvdXRaV3JpdGUpIHtcbiAgICAgICAgX2xhc3RUcmFuc2x1Y2VudEluZGV4ID0gaSAtIDE7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgIH1cblxuICAgIGZvciAobGV0IGkgPSBfbGFzdFRyYW5zbHVjZW50SW5kZXggKyAxOyBpIDwgcHJpbWl0aXZlcy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgcHJpbWl0aXZlID0gcHJpbWl0aXZlc1tpXTtcbiAgICAgIGNvbnN0IGJsZW5kV2l0aG91dFpXcml0ZSA9IGlzQmxlbmRXaXRob3V0WldyaXRlKHByaW1pdGl2ZSk7XG4gICAgICBpZiAoYmxlbmRXaXRob3V0WldyaXRlKSB7XG4gICAgICAgIF9sYXN0QmxlbmRXaXRoWldyaXRlSW5kZXggPSBpIC0gMTtcbiAgICAgICAgYnJlYWs7XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gUmVvcmRlciB0aGUgb3BhcXVlIHJhbmdlIGJ5IGVmZmVjdGl2ZSBtYXRlcmlhbCAoYW5kIG11bHRpLWRyYXcgZ3JvdXApIHNvIHRoYXRcbiAgICAvLyBjb25zZWN1dGl2ZSBkcmF3cyBzaGFyZSB0aGVpciBHUFUgc3RhdGUgYW5kIGNhbiBiZSBtZXJnZWQgYnkgV0VCR0xfbXVsdGlfZHJhdy5cbiAgICAvLyBEcmF3cyB0aGF0IHdyaXRlIGRlcHRoIGFuZCBjb21wYXJlIHdpdGggbGVzcyAvIGxlc3MtZXF1YWwgZ2l2ZSB0aGUgc2FtZSByZXN1bHQgaW4gYW55XG4gICAgLy8gb3JkZXIsIHNvIG9ubHkgdGhleSBtb3ZlOiBhIGRyYXcgd2hvc2UgZGVwdGggc3RhdGUgZGVwZW5kcyBvbiB0aGUgb3JkZXIgKGFub3RoZXIgZGVwdGhcbiAgICAvLyBjb21wYXJlLCBvciBubyBkZXB0aCB3cml0ZSkgc3BsaXRzIHRoZSByYW5nZSwgYW5kIGVhY2ggZHJhdyBzdGF5cyBpbiBpdHMgc2VnbWVudC5cbiAgICAvLyBUcmFuc2x1Y2VudC9ibGVuZCBidWNrZXRzIGtlZXAgdGhlaXIgZGlzdGFuY2Ugb3JkZXIuXG4gICAgaWYgKFxuICAgICAgX2xhc3RPcGFxdWVJbmRleCA+IDAgJiZcbiAgICAgIGVuZ2luZS5jb25maWcuaXNNdWx0aURyYXdFbmFibGVkICYmXG4gICAgICBSZW5kZXJCYWNrZW5kLmlzV2ViR0wyQmFja2VuZChlbmdpbmUuZW5naW5lU3RhdGUuY3VycmVudFJlbmRlckJhY2tlbmQpXG4gICAgKSB7XG4gICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19yZW9yZGVyT3BhcXVlRm9yTXVsdGlEcmF3KHByaW1pdGl2ZXMsIF9sYXN0T3BhcXVlSW5kZXggKyAxLCBzY3JhdGNoLCByZW5kZXJQYXNzKTtcbiAgICB9XG5cbiAgICBjb25zdCBwcmltaXRpdmVVaWRzID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fY3JlYXRlUHJpbWl0aXZlVWlkcyhwcmltaXRpdmVzKTtcblxuICAgIGxldCByZXN1bHRDaGFuZ2VkID0gaXNEcmF3U3RhdGVDaGFuZ2VkO1xuICAgIGlmIChfbGFzdE9wYXF1ZUluZGV4ICE9PSByZW5kZXJQYXNzLl9sYXN0T3BhcXVlSW5kZXgpIHtcbiAgICAgIHJlbmRlclBhc3MuX2xhc3RPcGFxdWVJbmRleCA9IF9sYXN0T3BhcXVlSW5kZXg7XG4gICAgICByZXN1bHRDaGFuZ2VkIHx8PSB0cnVlO1xuICAgIH1cbiAgICBpZiAoX2xhc3RUcmFuc2x1Y2VudEluZGV4ICE9PSByZW5kZXJQYXNzLl9sYXN0VHJhbnNsdWNlbnRJbmRleCkge1xuICAgICAgcmVuZGVyUGFzcy5fbGFzdFRyYW5zbHVjZW50SW5kZXggPSBfbGFzdFRyYW5zbHVjZW50SW5kZXg7XG4gICAgICByZXN1bHRDaGFuZ2VkIHx8PSB0cnVlO1xuICAgIH1cbiAgICBpZiAoX2xhc3RCbGVuZFdpdGhaV3JpdGVJbmRleCAhPT0gcmVuZGVyUGFzcy5fbGFzdEJsZW5kV2l0aFpXcml0ZUluZGV4KSB7XG4gICAgICByZW5kZXJQYXNzLl9sYXN0QmxlbmRXaXRoWldyaXRlSW5kZXggPSBfbGFzdEJsZW5kV2l0aFpXcml0ZUluZGV4O1xuICAgICAgcmVzdWx0Q2hhbmdlZCB8fD0gdHJ1ZTtcbiAgICB9XG4gICAgaWYgKF9sYXN0QmxlbmRXaXRob3V0WldyaXRlSW5kZXggIT09IHJlbmRlclBhc3MuX2xhc3RCbGVuZFdpdGhvdXRaV3JpdGVJbmRleCkge1xuICAgICAgcmVuZGVyUGFzcy5fbGFzdEJsZW5kV2l0aG91dFpXcml0ZUluZGV4ID0gX2xhc3RCbGVuZFdpdGhvdXRaV3JpdGVJbmRleDtcbiAgICAgIHJlc3VsdENoYW5nZWQgfHw9IHRydWU7XG4gICAgfVxuXG4gICAgaWYgKHByaW1pdGl2ZVVpZHMubGVuZ3RoICE9PSByZW5kZXJQYXNzLl9sYXN0UHJpbWl0aXZlVWlkcy5sZW5ndGgpIHtcbiAgICAgIHJlc3VsdENoYW5nZWQgfHw9IHRydWU7XG4gICAgfSBlbHNlIHtcbiAgICAgIC8vIENoZWNrIGlmIGEgcHJpbWl0aXZlIG9yIHRoZSBvcmRlciBvZiB0aGUgcHJpbWl0aXZlcyBoYXMgY2hhbmdlZC4gQWxsIHRoZSByYW5nZXMgYXJlIGNvbXBhcmVkOiB0aGUgY3VsbGluZ1xuICAgICAgLy8gY2FuIHJlcGxhY2UgYW4gb3BhcXVlIHByaW1pdGl2ZSB3aXRoIGFub3RoZXIgb25lIHdoaWxlIHRoZSBjb3VudHMgc3RheSB0aGUgc2FtZSwgYW5kIHRoZSBXZWJHUFUgcmVuZGVyXG4gICAgICAvLyBidW5kbGVzIG11c3QgdGhlbiBiZSByZS1yZWNvcmRlZC5cbiAgICAgIGNvbnN0IGxhc3RQcmltaXRpdmVVaWRzID0gcmVuZGVyUGFzcy5fbGFzdFByaW1pdGl2ZVVpZHM7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IHByaW1pdGl2ZVVpZHMubGVuZ3RoOyBpKyspIHtcbiAgICAgICAgaWYgKHByaW1pdGl2ZVVpZHNbaV0gIT09IGxhc3RQcmltaXRpdmVVaWRzW2ldKSB7XG4gICAgICAgICAgcmVzdWx0Q2hhbmdlZCB8fD0gdHJ1ZTtcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgICByZW5kZXJQYXNzLl9pc0NoYW5nZWRTb3J0UmVuZGVyUmVzdWx0ID0gcmVzdWx0Q2hhbmdlZDtcblxuICAgIHJlbmRlclBhc3MuX2xhc3RQcmltaXRpdmVVaWRzID0gcHJpbWl0aXZlVWlkcztcbiAgICAvLyBUaGUgc2NyYXRjaCBhcnJheSBpcyBvbmx5IHJlZmlsbGVkIGJ5IHRoZSBuZXh0IHNvcnQsIHdoaWNoIGFsc28gcmVwbGFjZXNcbiAgICAvLyBgX2xhc3RQcmltaXRpdmVVaWRzYCwgc28gdGhlIHBhaXIgc3RheXMgY29uc2lzdGVudCBmb3IgdGhlIHJlbmRlciBzdHJhdGVnaWVzLlxuICAgIHJlbmRlclBhc3MuX2xhc3RQcmltaXRpdmVzID0gcHJpbWl0aXZlcztcblxuICAgIHJlbmRlclBhc3MuX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgPSBUcmFuc2Zvcm1Db21wb25lbnQuZ2V0VXBkYXRlQ291bnQoZW5naW5lKTtcbiAgICByZW5kZXJQYXNzLl9sYXN0Q2FtZXJhQ29udHJvbGxlckNvbXBvbmVudHNVcGRhdGVDb3VudCA9IF9nZXRDYW1lcmFDb250cm9sbGVyVXBkYXRlQ291bnQoZW5naW5lKTtcbiAgICByZW5kZXJQYXNzLl9sYXN0U2NlbmVHcmFwaENvbXBvbmVudHNVcGRhdGVDb3VudCA9IFNjZW5lR3JhcGhDb21wb25lbnQuZ2V0VXBkYXRlQ291bnQoZW5naW5lKTtcbiAgICByZW5kZXJQYXNzLl9sYXN0TXVsdGlEcmF3R3JvdXBWZXJzaW9uID0gbXVsdGlEcmF3R3JvdXBWZXJzaW9uO1xuICAgIGlmIChyZXN1bHRDaGFuZ2VkKSB7XG4gICAgICByZW5kZXJQYXNzLl9yZW5kZXJlZFNvbWV0aGluZ0JlZm9yZSA9IHRydWU7XG4gICAgfVxuXG4gICAgcmV0dXJuIHByaW1pdGl2ZVVpZHM7XG4gIH1cblxuICAvKipcbiAgICogUGVyZm9ybXMgZnJ1c3R1bSBjdWxsaW5nIG9uIG1lc2ggY29tcG9uZW50cyB1c2luZyB0aGUgY2FtZXJhJ3MgdmlldyBmcnVzdHVtLlxuICAgKiBGaWx0ZXJzIG91dCBtZXNoIGNvbXBvbmVudHMgdGhhdCBhcmUgbm90IHZpc2libGUgZnJvbSB0aGUgY2FtZXJhJ3MgcGVyc3BlY3RpdmUuXG4gICAqIEBwYXJhbSBjYW1lcmFDb21wb25lbnQgLSBUaGUgY2FtZXJhIGNvbXBvbmVudCB1c2VkIGZvciBmcnVzdHVtIGN1bGxpbmdcbiAgICogQHBhcmFtIG1lc2hDb21wb25lbnRzIC0gQXJyYXkgb2YgbWVzaCBjb21wb25lbnRzIHRvIGJlIGN1bGxlZFxuICAgKiBAcGFyYW0gb3V0UHJpbWl0aXZlcyAtIFJldXNhYmxlIG91dHB1dCBhcnJheS4gSXQgaXMgY2xlYXJlZCBhbmQgZmlsbGVkIHdpdGggdGhlIHByaW1pdGl2ZXMgdGhhdCBwYXNzZWQgY3VsbGluZ1xuICAgKiBAcGFyYW0gc2NyYXRjaCAtIFRoZSBzY3JhdGNoIG9mIHRoZSByZW5kZXIgcGFzcy4gVGhlIGVudGl0aWVzIGN1bGxlZCBpbiB0aGlzIHBhc3MgYXJlIHN0YW1wZWQgaW50byBpdFxuICAgKiAgICAgICAgICAgICAgICAgIHNvIHRoYXQgaW5zdGFuY2VkIGRyYXcgY2FsbHMgY2FuIHNraXAgdGhlaXIgaW5zdGFuY2VzXG4gICAqIEBwYXJhbSBpc0dwdUN1bGxpbmdBY3RpdmUgLSBXaGV0aGVyIHRoZSByZW5kZXIgcGFzcyBjdWxscyBvbiB0aGUgR1BVIChzZWUgYF9pc0dwdUN1bGxpbmdBY3RpdmVgKS4gVGhlIHByaW1pdGl2ZXNcbiAgICogICAgICAgICAgICAgICAgICBvZiB0aGUgbWVzaGVzIGN1bGxlZCBvbiB0aGUgR1BVIGFyZSBrZXB0IHJlZ2FyZGxlc3Mgb2YgdGhlaXIgdmlzaWJpbGl0eSwgc28gdGhhdCB0aGUgcmVuZGVyXG4gICAqICAgICAgICAgICAgICAgICAgbGlzdCAoYW5kIHRoZSBXZWJHUFUgcmVuZGVyIGJ1bmRsZXMpIGRvZXMgbm90IGNoYW5nZSB3aGVuIHRoZSBjYW1lcmEgbW92ZXNcbiAgICogQHJldHVybnMgVGhlIGBvdXRQcmltaXRpdmVzYCBhcnJheSAoc2FtZSByZWZlcmVuY2UpIGZvciBjb252ZW5pZW5jZVxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19jdWxsaW5nV2l0aFZpZXdGcnVzdHVtKFxuICAgIGNhbWVyYUNvbXBvbmVudDogQ2FtZXJhQ29tcG9uZW50LFxuICAgIG1lc2hDb21wb25lbnRzOiBNZXNoQ29tcG9uZW50W10sXG4gICAgb3V0UHJpbWl0aXZlczogUHJpbWl0aXZlW10sXG4gICAgc2NyYXRjaDogTWVzaFJlbmRlcmVyU29ydFNjcmF0Y2gsXG4gICAgaXNHcHVDdWxsaW5nQWN0aXZlOiBib29sZWFuXG4gICk6IFByaW1pdGl2ZVtdIHtcbiAgICBvdXRQcmltaXRpdmVzLmxlbmd0aCA9IDA7XG5cbiAgICBsZXQgY3VsbFRpY2sgPSBzY3JhdGNoLmN1bGxUaWNrICsgMTtcbiAgICBpZiAoY3VsbFRpY2sgPT09IDB4ZmZmZmZmZmYpIHtcbiAgICAgIC8vIFdyYXAgYXJvdW5kOiBjbGVhciB0aGUgc3RhbXBzIHNvIHRoYXQgb2xkIHZhbHVlcyBjYW5ub3QgYmUgbWlzdGFrZW4gZm9yIHRoZSBjdXJyZW50IHRpY2suXG4gICAgICBzY3JhdGNoLmN1bGxlZEVudGl0eVN0YW1wLmZpbGwoMCk7XG4gICAgICBzY3JhdGNoLmhhbmRsZWRFbnRpdHlTdGFtcC5maWxsKDApO1xuICAgICAgc2NyYXRjaC5tZXNoQ3VsbFRpY2sgPSBuZXcgV2Vha01hcCgpO1xuICAgICAgc2NyYXRjaC5tZXNoQXBwZW5kVGljayA9IG5ldyBXZWFrTWFwKCk7XG4gICAgICBjdWxsVGljayA9IDE7XG4gICAgfVxuICAgIHNjcmF0Y2guY3VsbFRpY2sgPSBjdWxsVGljaztcbiAgICBzY3JhdGNoLmN1bGxlZEVudGl0eUNvdW50ID0gMDtcbiAgICBjb25zdCBjdWxsZWRJbnN0YW5jZWRNZXNoQ29tcG9uZW50cyA9IHNjcmF0Y2guY3VsbGVkSW5zdGFuY2VkTWVzaENvbXBvbmVudHM7XG4gICAgY3VsbGVkSW5zdGFuY2VkTWVzaENvbXBvbmVudHMubGVuZ3RoID0gMDtcbiAgICBzY3JhdGNoLmN1bGxpbmdJZCA9ICsrTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fY3VsbGluZ0lkQ291bnRlcjtcblxuICAgIC8vIEEgc2luZ2xlIHBhc3Mgb3ZlciB0aGUgbWVzaCBjb21wb25lbnRzOiBjdWxsLCB1cGRhdGUgdmlzaWJpbGl0eSBmbGFncyBhbmRcbiAgICAvLyBjb2xsZWN0IHByaW1pdGl2ZXMuIFRoZSBwcmV2aW91cyBpbXBsZW1lbnRhdGlvbiBhbGxvY2F0ZWQgYSBmaWx0ZXJlZCBhcnJheVxuICAgIC8vIGFuZCBhbiBpbm5lciBjbG9zdXJlIHBlciBjYWxsLlxuICAgIGNvbnN0IGlzRnJ1c3R1bUN1bGxpbmdFbmFibGVkID0gY2FtZXJhQ29tcG9uZW50ICE9IG51bGwgJiYgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9pc0ZydXN0dW1DdWxsaW5nRW5hYmxlZDtcbiAgICBsZXQgZnJ1c3R1bTogQ2FtZXJhQ29tcG9uZW50WydmcnVzdHVtJ10gfCB1bmRlZmluZWQ7XG4gICAgaWYgKGlzRnJ1c3R1bUN1bGxpbmdFbmFibGVkKSB7XG4gICAgICBjYW1lcmFDb21wb25lbnQudXBkYXRlRnJ1c3R1bSgpO1xuICAgICAgZnJ1c3R1bSA9IGNhbWVyYUNvbXBvbmVudC5mcnVzdHVtO1xuICAgIH1cblxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbWVzaENvbXBvbmVudHMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IG1lc2hDb21wb25lbnQgPSBtZXNoQ29tcG9uZW50c1tpXTtcbiAgICAgIGlmICghbWVzaENvbXBvbmVudC5faXNBbGl2ZSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIC8vIEEgcmVuZGVyIHBhc3Mga2VlcHMgaXRzIG1lc2ggY29tcG9uZW50cyB1bnRpbCBpdCBpcyByZWJ1aWx0LCBzbyB0aGUgZW50aXR5IG9mIGEgY29tcG9uZW50IGNhblxuICAgICAgLy8gYWxyZWFkeSBiZSBnb25lIGZyb20gdGhlIEVudGl0eVJlcG9zaXRvcnkgd2hlbiBhIGdpem1vIGVudGl0eSBpcyBkZWxldGVkLlxuICAgICAgY29uc3QgZW50aXR5ID0gbWVzaENvbXBvbmVudC5lbnRpdHk7XG4gICAgICBpZiAoZW50aXR5ID09IG51bGwpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBzY2VuZUdyYXBoID0gZW50aXR5LmdldFNjZW5lR3JhcGgoKTtcbiAgICAgIHNjcmF0Y2guaGFuZGxlZEVudGl0eVN0YW1wID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fc3RhbXBFbnRpdHkoXG4gICAgICAgIHNjcmF0Y2guaGFuZGxlZEVudGl0eVN0YW1wLFxuICAgICAgICBtZXNoQ29tcG9uZW50LmVudGl0eVVJRCxcbiAgICAgICAgY3VsbFRpY2tcbiAgICAgICk7XG4gICAgICBpZiAoaXNHcHVDdWxsaW5nQWN0aXZlICYmIG1lc2hDb21wb25lbnQubWVzaD8uX2lzR3B1Q3VsbGFibGUgPT09IHRydWUpIHtcbiAgICAgICAgLy8gQ3VsbGVkIHBlciBpbnN0YW5jZSBvbiB0aGUgR1BVLCBpbmNsdWRpbmcgdGhlIHZpc2liaWxpdHkgZmxhZyAoV2ViR3B1R3B1Q3VsbGluZykuXG4gICAgICAgIHNjZW5lR3JhcGguX2lzQ3VsbGVkID0gZmFsc2U7XG4gICAgICAgIGNvbnN0IHNrZWxldGFsID0gbWVzaENvbXBvbmVudC5lbnRpdHkudHJ5VG9HZXRTa2VsZXRhbCgpO1xuICAgICAgICBpZiAoc2tlbGV0YWwgIT09IHVuZGVmaW5lZCkge1xuICAgICAgICAgIC8vIFRoZSBqb2ludHMgb2YgYSBza2VsZXRvbiBvdXRzaWRlIG9mIHRoZSB2aWV3IGFyZSBub3QgdXBkYXRlZCAoU2tlbGV0YWxDb21wb25lbnQuJGxvZ2ljKS4gVGhpcyBrZWVwcyB0aGVcbiAgICAgICAgICAvLyBhcHByb3hpbWF0ZSB0ZXN0IG9mIHRoZSBDUFUgY3VsbGluZyBmb3IgaXQ7IHRoZSBHUFUgY3VsbGluZyBkZWNpZGVzIGZyb20gdGhlIGRlZm9ybWVkIGJvdW5kaW5nIGJveCB3aGV0aGVyXG4gICAgICAgICAgLy8gdGhlIG1lc2ggaXMgZHJhd24uXG4gICAgICAgICAgbGV0IHZpc2libGUgPSBzY2VuZUdyYXBoLmlzVmlzaWJsZTtcbiAgICAgICAgICBpZiAodmlzaWJsZSAmJiBmcnVzdHVtICE9IG51bGwgJiYgbWVzaENvbXBvbmVudC5lbnRpdHkuZ2V0VGFnVmFsdWUoJ3R5cGUnKSAhPT0gJ2JhY2tncm91bmQtYXNzZXRzJykge1xuICAgICAgICAgICAgdmlzaWJsZSA9IGZydXN0dW0uY3VsbGluZyhtZXNoQ29tcG9uZW50KTtcbiAgICAgICAgICB9XG4gICAgICAgICAgc2tlbGV0YWwuX2lzQ3VsbGVkID0gIXZpc2libGU7XG4gICAgICAgIH1cbiAgICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fYXBwZW5kUHJpbWl0aXZlc09mTWVzaENvbXBvbmVudChtZXNoQ29tcG9uZW50LCBjYW1lcmFDb21wb25lbnQsIG91dFByaW1pdGl2ZXMpO1xuICAgICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19tYXJrTWVzaEFwcGVuZGVkKG1lc2hDb21wb25lbnQsIHNjcmF0Y2gsIGN1bGxUaWNrKTtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBpZiAoIXNjZW5lR3JhcGguaXNWaXNpYmxlKSB7XG4gICAgICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX3N0YW1wQ3VsbGVkRW50aXR5KHNjcmF0Y2gsIG1lc2hDb21wb25lbnQuZW50aXR5VUlELCBjdWxsVGljayk7XG4gICAgICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2RlZmVyQ3VsbGVkSW5zdGFuY2VkTWVzaChtZXNoQ29tcG9uZW50LCBzY3JhdGNoKTtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG5cbiAgICAgIGlmIChmcnVzdHVtICE9IG51bGwpIHtcbiAgICAgICAgY29uc3QgaXNCYWNrZ3JvdW5kQXNzZXQgPSBtZXNoQ29tcG9uZW50LmVudGl0eS5nZXRUYWdWYWx1ZSgndHlwZScpID09PSAnYmFja2dyb3VuZC1hc3NldHMnO1xuICAgICAgICBjb25zdCB2aXNpYmxlID0gaXNCYWNrZ3JvdW5kQXNzZXQgPyB0cnVlIDogZnJ1c3R1bS5jdWxsaW5nKG1lc2hDb21wb25lbnQpO1xuICAgICAgICBzY2VuZUdyYXBoLl9pc0N1bGxlZCA9ICF2aXNpYmxlO1xuICAgICAgICBjb25zdCBza2VsZXRhbCA9IG1lc2hDb21wb25lbnQuZW50aXR5LnRyeVRvR2V0U2tlbGV0YWwoKTtcbiAgICAgICAgaWYgKHNrZWxldGFsICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgICBza2VsZXRhbC5faXNDdWxsZWQgPSAhdmlzaWJsZTtcbiAgICAgICAgfVxuICAgICAgICBpZiAoIXZpc2libGUpIHtcbiAgICAgICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19zdGFtcEN1bGxlZEVudGl0eShzY3JhdGNoLCBtZXNoQ29tcG9uZW50LmVudGl0eVVJRCwgY3VsbFRpY2spO1xuICAgICAgICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2RlZmVyQ3VsbGVkSW5zdGFuY2VkTWVzaChtZXNoQ29tcG9uZW50LCBzY3JhdGNoKTtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19hcHBlbmRQcmltaXRpdmVzT2ZNZXNoQ29tcG9uZW50KG1lc2hDb21wb25lbnQsIGNhbWVyYUNvbXBvbmVudCwgb3V0UHJpbWl0aXZlcyk7XG4gICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19tYXJrTWVzaEFwcGVuZGVkKG1lc2hDb21wb25lbnQsIHNjcmF0Y2gsIGN1bGxUaWNrKTtcbiAgICB9XG5cbiAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19jdWxsU2libGluZ0luc3RhbmNlcyhtZXNoQ29tcG9uZW50cywgZnJ1c3R1bSwgc2NyYXRjaCwgY3VsbFRpY2ssIGlzR3B1Q3VsbGluZ0FjdGl2ZSk7XG4gICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fYXBwZW5kUHJpbWl0aXZlc09mQ3VsbGVkSW5zdGFuY2VkTWVzaGVzKGNhbWVyYUNvbXBvbmVudCwgb3V0UHJpbWl0aXZlcywgc2NyYXRjaCwgY3VsbFRpY2spO1xuXG4gICAgcmV0dXJuIG91dFByaW1pdGl2ZXM7XG4gIH1cblxuICAvKipcbiAgICogQ3VsbHMgdGhlIGluc3RhbmNlcyB0aGF0IHNoYXJlIGEgbWVzaCB3aXRoIHRoZSBtZXNoIGNvbXBvbmVudHMgb2YgdGhlIHJlbmRlciBwYXNzIGJ1dCBhcmUgbm90XG4gICAqIHJlZ2lzdGVyZWQgaW4gdGhlIHJlbmRlciBwYXNzIHRoZW1zZWx2ZXMuXG4gICAqXG4gICAqIEluc3RhbmNlZCBkcmF3IGNhbGxzIHJlbmRlciBldmVyeSBlbnRpdHkgc2hhcmluZyBhIG1lc2guIEZvciBleGFtcGxlLCB0aGUgVlJNIG91dGxpbmUgcGFzcyBvbmx5IGhvbGRzXG4gICAqIHRoZSBvcmlnaW5hbCBtb2RlbCwgd2hpbGUgaXRzIHNoYWxsb3cgY29waWVzIGFyZSBkcmF3biB0aHJvdWdoIGluc3RhbmNpbmcuIFN1Y2ggc2libGluZyBpbnN0YW5jZXMgYXJlXG4gICAqIGN1bGxlZCB3aXRoIHRoZSBjYW1lcmEgb2YgdGhpcyByZW5kZXIgcGFzcyBhcyB3ZWxsLCBvbmNlIHBlciBtZXNoLiBUaGVpciB2aXNpYmlsaXR5IGZsYWdzIGFyZSBsZWZ0XG4gICAqIHVudG91Y2hlZCBiZWNhdXNlIHRoZXkgYmVsb25nIHRvIHRoZSByZW5kZXIgcGFzc2VzIHRoZSBlbnRpdGllcyBhcmUgcmVnaXN0ZXJlZCBpbi5cbiAgICpcbiAgICogVGhlIG1lc2hlcyBjdWxsZWQgb24gdGhlIEdQVSAoYGlzR3B1Q3VsbGluZ0FjdGl2ZWAgYW5kIGBNZXNoLl9pc0dwdUN1bGxhYmxlYCkgYXJlIHNraXBwZWQ6IHRoZWlyIGluc3RhbmNlcyxcbiAgICogc2libGluZ3MgaW5jbHVkZWQsIGFyZSBjdWxsZWQgcGVyIGluc3RhbmNlIGJ5IHRoZSBjdWxsaW5nIGNvbXB1dGUgcGFzcywgc28gdGVzdGluZyB0aGVtIGhlcmUgd291bGQgb25seSBjb3N0XG4gICAqIENQVSB0aW1lLlxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19jdWxsU2libGluZ0luc3RhbmNlcyhcbiAgICBtZXNoQ29tcG9uZW50czogTWVzaENvbXBvbmVudFtdLFxuICAgIGZydXN0dW06IENhbWVyYUNvbXBvbmVudFsnZnJ1c3R1bSddIHwgdW5kZWZpbmVkLFxuICAgIHNjcmF0Y2g6IE1lc2hSZW5kZXJlclNvcnRTY3JhdGNoLFxuICAgIGN1bGxUaWNrOiBudW1iZXIsXG4gICAgaXNHcHVDdWxsaW5nQWN0aXZlOiBib29sZWFuXG4gICkge1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbWVzaENvbXBvbmVudHMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IG1lc2hDb21wb25lbnQgPSBtZXNoQ29tcG9uZW50c1tpXTtcbiAgICAgIGlmICghbWVzaENvbXBvbmVudC5faXNBbGl2ZSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IG1lc2ggPSBtZXNoQ29tcG9uZW50Lm1lc2g7XG4gICAgICBpZiAobWVzaCA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgaWYgKGlzR3B1Q3VsbGluZ0FjdGl2ZSAmJiBtZXNoLl9pc0dwdUN1bGxhYmxlKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3Qgc2libGluZ3MgPSBtZXNoLm1lc2hFbnRpdGllc0lubmVyO1xuICAgICAgaWYgKHNpYmxpbmdzLmxlbmd0aCA8PSAxIHx8IHNjcmF0Y2gubWVzaEN1bGxUaWNrLmdldChtZXNoKSA9PT0gY3VsbFRpY2spIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBzY3JhdGNoLm1lc2hDdWxsVGljay5zZXQobWVzaCwgY3VsbFRpY2spO1xuXG4gICAgICBmb3IgKGxldCBqID0gMDsgaiA8IHNpYmxpbmdzLmxlbmd0aDsgaisrKSB7XG4gICAgICAgIGNvbnN0IHNpYmxpbmcgPSBzaWJsaW5nc1tqXTtcbiAgICAgICAgY29uc3QgZW50aXR5VUlEID0gc2libGluZy5lbnRpdHlVSUQ7XG4gICAgICAgIGlmIChlbnRpdHlVSUQgPCBzY3JhdGNoLmhhbmRsZWRFbnRpdHlTdGFtcC5sZW5ndGggJiYgc2NyYXRjaC5oYW5kbGVkRW50aXR5U3RhbXBbZW50aXR5VUlEXSA9PT0gY3VsbFRpY2spIHtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgICBsZXQgdmlzaWJsZSA9IHNpYmxpbmcuZ2V0U2NlbmVHcmFwaCgpLmlzVmlzaWJsZTtcbiAgICAgICAgaWYgKHZpc2libGUgJiYgZnJ1c3R1bSAhPSBudWxsICYmIHNpYmxpbmcuZ2V0VGFnVmFsdWUoJ3R5cGUnKSAhPT0gJ2JhY2tncm91bmQtYXNzZXRzJykge1xuICAgICAgICAgIHZpc2libGUgPSBmcnVzdHVtLmN1bGxpbmcoc2libGluZy5nZXRNZXNoKCkpO1xuICAgICAgICB9XG4gICAgICAgIGlmICghdmlzaWJsZSkge1xuICAgICAgICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX3N0YW1wQ3VsbGVkRW50aXR5KHNjcmF0Y2gsIGVudGl0eVVJRCwgY3VsbFRpY2spO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFJlbWVtYmVycyBhIGN1bGxlZCBtZXNoIGNvbXBvbmVudCB3aG9zZSBtZXNoIGlzIHNoYXJlZCBieSBvdGhlciBpbnN0YW5jZXM6IGFuIGluc3RhbmNlZCBkcmF3IGNhbGwgcmVuZGVyc1xuICAgKiBldmVyeSBpbnN0YW5jZSBvZiB0aGUgbWVzaCwgc28gdGhlIG1lc2ggbXVzdCBzdGlsbCBiZSBkcmF3biB3aGVuIGFub3RoZXIgaW5zdGFuY2UgaXMgdmlzaWJsZS5cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZGVmZXJDdWxsZWRJbnN0YW5jZWRNZXNoKG1lc2hDb21wb25lbnQ6IE1lc2hDb21wb25lbnQsIHNjcmF0Y2g6IE1lc2hSZW5kZXJlclNvcnRTY3JhdGNoKSB7XG4gICAgY29uc3QgbWVzaCA9IG1lc2hDb21wb25lbnQubWVzaDtcbiAgICBpZiAobWVzaCAhPT0gdW5kZWZpbmVkICYmIG1lc2gubWVzaEVudGl0aWVzSW5uZXIubGVuZ3RoID4gMSkge1xuICAgICAgc2NyYXRjaC5jdWxsZWRJbnN0YW5jZWRNZXNoQ29tcG9uZW50cy5wdXNoKG1lc2hDb21wb25lbnQpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIF9fbWFya01lc2hBcHBlbmRlZChtZXNoQ29tcG9uZW50OiBNZXNoQ29tcG9uZW50LCBzY3JhdGNoOiBNZXNoUmVuZGVyZXJTb3J0U2NyYXRjaCwgY3VsbFRpY2s6IG51bWJlcikge1xuICAgIGNvbnN0IG1lc2ggPSBtZXNoQ29tcG9uZW50Lm1lc2g7XG4gICAgaWYgKG1lc2ggIT09IHVuZGVmaW5lZCkge1xuICAgICAgc2NyYXRjaC5tZXNoQXBwZW5kVGljay5zZXQobWVzaCwgY3VsbFRpY2spO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBBcHBlbmRzIHRoZSBwcmltaXRpdmVzIG9mIHRoZSBpbnN0YW5jZWQgbWVzaGVzIHdob3NlIHJlZ2lzdGVyZWQgaW5zdGFuY2VzIHdlcmUgYWxsIGN1bGxlZCBidXQgd2hpY2ggaGF2ZVxuICAgKiBhbm90aGVyIGluc3RhbmNlIHRoYXQgd2FzIG5vdCBjdWxsZWQuXG4gICAqXG4gICAqIFRoZSBjdWxsaW5nIGlzIGRlY2lkZWQgcGVyIGVudGl0eSByZWdpc3RlcmVkIGluIHRoZSByZW5kZXIgcGFzcywgd2hpbGUgYW4gaW5zdGFuY2VkIGRyYXcgY2FsbCByZW5kZXJzIGV2ZXJ5XG4gICAqIGVudGl0eSBzaGFyaW5nIHRoZSBtZXNoIChlLmcuIGEgdGVtcGxhdGUgZW50aXR5IHJlZ2lzdGVyZWQgaW4gdGhlIHJlbmRlciBwYXNzIGFuZCBpdHMgc2hhbGxvdyBjb3BpZXMpLiBEcm9wcGluZ1xuICAgKiB0aGUgbWVzaCBiZWNhdXNlIGl0cyByZWdpc3RlcmVkIGVudGl0eSBpcyBvdXRzaWRlIG9mIHRoZSB2aWV3IHdvdWxkIGFsc28gZHJvcCBpdHMgdmlzaWJsZSBjb3BpZXMuIFRoZSBjdWxsZWRcbiAgICogZW50aXRpZXMgc3RheSBzdGFtcGVkIGluIGBjdWxsZWRFbnRpdHlTdGFtcGAsIHNvIHRoZSBwZXItaW5zdGFuY2UgY3VsbGluZyBvZiB0aGUgV2ViR0wgc3RyYXRlZ3kgZG9lcyBub3QgZHJhd1xuICAgKiB0aGVtOyB0aGUgV2ViR1BVIHN0cmF0ZWd5IHdpdGhvdXQgR1BVIGN1bGxpbmcgZHJhd3MgZXZlcnkgaW5zdGFuY2UgKHRoZSBoaWRkZW4gb25lcyBhcmUgY29sbGFwc2VkIGJ5IHRoZSB2ZXJ0ZXhcbiAgICogc2hhZGVyIGFuZCB0aGUgY3VsbGVkIG9uZXMgYXJlIG91dHNpZGUgb2YgdGhlIHZpZXcpLlxuICAgKlxuICAgKiBNdXN0IHJ1biBhZnRlciBgX19jdWxsU2libGluZ0luc3RhbmNlc2AsIHdoaWNoIHN0YW1wcyB0aGUgY3VsbGVkIGluc3RhbmNlcyB0aGF0IGFyZSBub3QgcmVnaXN0ZXJlZCBpbiB0aGUgcGFzcy5cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fYXBwZW5kUHJpbWl0aXZlc09mQ3VsbGVkSW5zdGFuY2VkTWVzaGVzKFxuICAgIGNhbWVyYUNvbXBvbmVudDogQ2FtZXJhQ29tcG9uZW50LFxuICAgIG91dFByaW1pdGl2ZXM6IFByaW1pdGl2ZVtdLFxuICAgIHNjcmF0Y2g6IE1lc2hSZW5kZXJlclNvcnRTY3JhdGNoLFxuICAgIGN1bGxUaWNrOiBudW1iZXJcbiAgKSB7XG4gICAgY29uc3QgbWVzaENvbXBvbmVudHMgPSBzY3JhdGNoLmN1bGxlZEluc3RhbmNlZE1lc2hDb21wb25lbnRzO1xuICAgIGNvbnN0IGN1bGxlZEVudGl0eVN0YW1wID0gc2NyYXRjaC5jdWxsZWRFbnRpdHlTdGFtcDtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IG1lc2hDb21wb25lbnRzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBtZXNoQ29tcG9uZW50ID0gbWVzaENvbXBvbmVudHNbaV07XG4gICAgICBjb25zdCBtZXNoID0gbWVzaENvbXBvbmVudC5tZXNoO1xuICAgICAgaWYgKG1lc2ggPT09IHVuZGVmaW5lZCB8fCBzY3JhdGNoLm1lc2hBcHBlbmRUaWNrLmdldChtZXNoKSA9PT0gY3VsbFRpY2spIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICAvLyBEZWNpZGVkIG9uY2UgcGVyIG1lc2gsIHdoZXRoZXIgb3Igbm90IGl0IGlzIGRyYXduLlxuICAgICAgc2NyYXRjaC5tZXNoQXBwZW5kVGljay5zZXQobWVzaCwgY3VsbFRpY2spO1xuICAgICAgY29uc3QgaW5zdGFuY2VzID0gbWVzaC5tZXNoRW50aXRpZXNJbm5lcjtcbiAgICAgIGxldCBoYXNWaXNpYmxlSW5zdGFuY2UgPSBmYWxzZTtcbiAgICAgIGZvciAobGV0IGogPSAwOyBqIDwgaW5zdGFuY2VzLmxlbmd0aDsgaisrKSB7XG4gICAgICAgIGNvbnN0IGVudGl0eVVJRCA9IGluc3RhbmNlc1tqXS5lbnRpdHlVSUQ7XG4gICAgICAgIGlmIChlbnRpdHlVSUQgPj0gY3VsbGVkRW50aXR5U3RhbXAubGVuZ3RoIHx8IGN1bGxlZEVudGl0eVN0YW1wW2VudGl0eVVJRF0gIT09IGN1bGxUaWNrKSB7XG4gICAgICAgICAgaGFzVmlzaWJsZUluc3RhbmNlID0gdHJ1ZTtcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgaWYgKGhhc1Zpc2libGVJbnN0YW5jZSkge1xuICAgICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19hcHBlbmRQcmltaXRpdmVzT2ZNZXNoQ29tcG9uZW50KG1lc2hDb21wb25lbnQsIGNhbWVyYUNvbXBvbmVudCwgb3V0UHJpbWl0aXZlcyk7XG4gICAgICB9XG4gICAgfVxuICAgIG1lc2hDb21wb25lbnRzLmxlbmd0aCA9IDA7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX3N0YW1wQ3VsbGVkRW50aXR5KHNjcmF0Y2g6IE1lc2hSZW5kZXJlclNvcnRTY3JhdGNoLCBlbnRpdHlVSUQ6IEVudGl0eVVJRCwgY3VsbFRpY2s6IG51bWJlcikge1xuICAgIHNjcmF0Y2guY3VsbGVkRW50aXR5U3RhbXAgPSBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19zdGFtcEVudGl0eShzY3JhdGNoLmN1bGxlZEVudGl0eVN0YW1wLCBlbnRpdHlVSUQsIGN1bGxUaWNrKTtcbiAgICBzY3JhdGNoLmN1bGxlZEVudGl0eUNvdW50Kys7XG4gIH1cblxuICAvKipcbiAgICogV3JpdGVzIGBjdWxsVGlja2AgaW50byBgc3RhbXBbZW50aXR5VUlEXWAsIGdyb3dpbmcgdGhlIGFycmF5IHVwIHRvIHRoZSBsYXJnZXN0IEVudGl0eVVJRCBzZWVuIHNvIGZhci5cbiAgICogQHJldHVybnMgVGhlIHN0YW1wIGFycmF5LCB3aGljaCBpcyBhIG5ldyBhcnJheSB3aGVuIGl0IGhhcyBncm93blxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19zdGFtcEVudGl0eShzdGFtcDogVWludDMyQXJyYXksIGVudGl0eVVJRDogRW50aXR5VUlELCBjdWxsVGljazogbnVtYmVyKTogVWludDMyQXJyYXkge1xuICAgIGxldCByZXN1bHQgPSBzdGFtcDtcbiAgICBpZiAoZW50aXR5VUlEID49IHN0YW1wLmxlbmd0aCkge1xuICAgICAgcmVzdWx0ID0gbmV3IFVpbnQzMkFycmF5KE1hdGgubWF4KGVudGl0eVVJRCArIDEsIHN0YW1wLmxlbmd0aCAqIDIsIDY0KSk7XG4gICAgICByZXN1bHQuc2V0KHN0YW1wKTtcbiAgICB9XG4gICAgcmVzdWx0W2VudGl0eVVJRF0gPSBjdWxsVGljaztcbiAgICByZXR1cm4gcmVzdWx0O1xuICB9XG5cbiAgLyoqXG4gICAqIFdoZXRoZXIgdGhlIG1lc2hlcyBvZiBhIHJlbmRlciBwYXNzIGFyZSBmcnVzdHVtIGN1bGxlZCBvbiB0aGUgR1BVIChXZWJHUFUsIGBDb25maWcuaXNHcHVDdWxsaW5nRW5hYmxlZGApLlxuICAgKiBUaGUgQ1BVIGN1bGxpbmcgYW5kIHRoZSBXZWJHUFUgZHJhdyByZWNvcmRpbmcgYm90aCB1c2UgdGhpcywgc28gdGhhdCBhIG1lc2ggdGhlIENQVSBrZWVwcyBmb3IgdGhlIEdQVSBpc1xuICAgKiByZWNvcmRlZCBhcyBhIGN1bGxlZCBpbmRpcmVjdCBkcmF3LiBNZXNoZXMgd2hvc2UgYE1lc2guX2lzR3B1Q3VsbGFibGVgIGlzIGZhbHNlIGtlZXAgdGhlIENQVSBjdWxsaW5nLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHN0YXRpYyBfaXNHcHVDdWxsaW5nQWN0aXZlKGVuZ2luZTogRW5naW5lLCByZW5kZXJQYXNzOiBSZW5kZXJQYXNzKTogYm9vbGVhbiB7XG4gICAgaWYgKFxuICAgICAgIWVuZ2luZS5jb25maWcuaXNHcHVDdWxsaW5nRW5hYmxlZCB8fFxuICAgICAgIU1lc2hSZW5kZXJlckNvbXBvbmVudC5faXNGcnVzdHVtQ3VsbGluZ0VuYWJsZWQgfHxcbiAgICAgICFSZW5kZXJCYWNrZW5kLmlzV2ViR3B1QmFja2VuZChlbmdpbmUuZW5naW5lU3RhdGUuY3VycmVudFJlbmRlckJhY2tlbmQpIHx8XG4gICAgICByZW5kZXJQYXNzLmlzQnVmZmVyTGVzc1JlbmRlcmluZ01vZGUoKVxuICAgICkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICAvLyBBIG11bHRpLXZpZXcgZHJhdyByZW5kZXJzIGJvdGggZXllcywgd2hpY2ggaGF2ZSBkaWZmZXJlbnQgZnJ1c3RhLlxuICAgIGNvbnN0IHdlYnhyU3lzdGVtID0gZW5naW5lLl93ZWJYUlN5c3RlbUlmRW5hYmxlZDtcbiAgICBpZiAocmVuZGVyUGFzcy5pc1ZyUmVuZGVyaW5nICYmIHdlYnhyU3lzdGVtPy5pc1dlYlhSTW9kZSAmJiB3ZWJ4clN5c3RlbS5pc011bHRpVmlldygpKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGxhdGVzdCBjdWxsaW5nIHJlc3VsdCBvZiBhIHJlbmRlciBwYXNzIGZvciBwZXItaW5zdGFuY2UgY3VsbGluZyBvZiBpbnN0YW5jZWQgZHJhdyBjYWxscy5cbiAgICogVGhlIHJlc3VsdCBzdGF5cyB2YWxpZCB3aGlsZSBgc29ydF8kcmVuZGVyYCByZXVzZXMgaXRzIGNhY2hlZCBwcmltaXRpdmUgbGlzdCBmb3IgdGhlIHJlbmRlciBwYXNzLlxuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFRoZSByZW5kZXIgcGFzc1xuICAgKiBAcmV0dXJucyBUaGUgY3VsbGluZyBzdGF0ZSwgb3IgdW5kZWZpbmVkIGlmIG5vIGN1bGxpbmcgaGFzIHJ1biBmb3IgdGhlIHJlbmRlciBwYXNzXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgc3RhdGljIF9nZXRJbnN0YW5jZUN1bGxpbmdTdGF0ZShyZW5kZXJQYXNzOiBSZW5kZXJQYXNzKTogSW5zdGFuY2VDdWxsaW5nU3RhdGUgfCB1bmRlZmluZWQge1xuICAgIGNvbnN0IHNjcmF0Y2ggPSBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19zb3J0U2NyYXRjaE1hcC5nZXQocmVuZGVyUGFzcyk7XG4gICAgaWYgKHNjcmF0Y2ggPT09IHVuZGVmaW5lZCB8fCBzY3JhdGNoLmN1bGxUaWNrID09PSAwKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICByZXR1cm4gc2NyYXRjaDtcbiAgfVxuXG4gIC8qKlxuICAgKiBBcHBlbmRzIHRoZSBwcmltaXRpdmVzIG9mIGEgbWVzaCBjb21wb25lbnQgdG8gYG91dFByaW1pdGl2ZXNgIGFuZCBjb21wdXRlcyB0aGVcbiAgICogdmlldyBkZXB0aCBmb3IgYmxlbmRlZCBwcmltaXRpdmVzLlxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19hcHBlbmRQcmltaXRpdmVzT2ZNZXNoQ29tcG9uZW50KFxuICAgIG1lc2hDb21wb25lbnQ6IE1lc2hDb21wb25lbnQsXG4gICAgY2FtZXJhQ29tcG9uZW50OiBDYW1lcmFDb21wb25lbnQsXG4gICAgb3V0UHJpbWl0aXZlczogUHJpbWl0aXZlW11cbiAgKSB7XG4gICAgY29uc3QgbWVzaCA9IG1lc2hDb21wb25lbnQubWVzaDtcbiAgICBpZiAobWVzaCA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IG1lc2hQcmltaXRpdmVzID0gbWVzaC5wcmltaXRpdmVzO1xuICAgIGNvbnN0IHByaW1pdGl2ZUNvdW50ID0gbWVzaFByaW1pdGl2ZXMubGVuZ3RoO1xuICAgIGxldCBpc0JsZW5kRXhpc3QgPSBmYWxzZTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHByaW1pdGl2ZUNvdW50OyBpKyspIHtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IG1lc2hQcmltaXRpdmVzW2ldO1xuICAgICAgb3V0UHJpbWl0aXZlcy5wdXNoKHByaW1pdGl2ZSk7XG4gICAgICBpZiAoIWlzQmxlbmRFeGlzdCAmJiBpc0JsZW5kKHByaW1pdGl2ZSkpIHtcbiAgICAgICAgaXNCbGVuZEV4aXN0ID0gdHJ1ZTtcbiAgICAgIH1cbiAgICB9XG4gICAgaWYgKGlzQmxlbmRFeGlzdCkge1xuICAgICAgY29uc3Qgdmlld0RlcHRoID0gbWVzaENvbXBvbmVudC5jYWxjVmlld0RlcHRoKGNhbWVyYUNvbXBvbmVudCk7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IHByaW1pdGl2ZUNvdW50OyBpKyspIHtcbiAgICAgICAgbWVzaFByaW1pdGl2ZXNbaV0uX3ZpZXdEZXB0aCA9IHZpZXdEZXB0aDtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUmVtb3ZlcyBkdXBsaWNhdGVkIHByaW1pdGl2ZXMgaW4gcGxhY2Ugd2l0aG91dCBhbGxvY2F0aW5nIGEgYFNldGAgb3IgYSBuZXcgYXJyYXkuXG4gICAqIEEgcHJpbWl0aXZlIFVJRCBpcyB1bmlxdWUsIHNvIGEgc3RhbXAgYXJyYXkgaW5kZXhlZCBieSB0aGUgVUlEIGlzIGVub3VnaCB0byBkZXRlY3RcbiAgICogZHVwbGljYXRlcy4gYHByaW1pdGl2ZXMubGVuZ3RoYCBpcyB1cGRhdGVkIHRvIHRoZSBkZWR1cGxpY2F0ZWQgbGVuZ3RoLlxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19yZW1vdmVEdXBsaWNhdGVkUHJpbWl0aXZlcyhwcmltaXRpdmVzOiBQcmltaXRpdmVbXSwgc2NyYXRjaDogTWVzaFJlbmRlcmVyU29ydFNjcmF0Y2gpIHtcbiAgICBjb25zdCBsZW5ndGggPSBwcmltaXRpdmVzLmxlbmd0aDtcbiAgICBpZiAobGVuZ3RoIDw9IDEpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBsZXQgc3RhbXAgPSBzY3JhdGNoLnN0YW1wO1xuICAgIGxldCBzdGFtcFRpY2sgPSBzY3JhdGNoLnN0YW1wVGljayArIDE7XG4gICAgaWYgKHN0YW1wVGljayA9PT0gMHhmZmZmZmZmZikge1xuICAgICAgLy8gV3JhcCBhcm91bmQ6IGNsZWFyIHRoZSBzdGFtcHMgc28gdGhhdCBvbGQgdmFsdWVzIGNhbm5vdCBiZSBtaXN0YWtlbiBmb3IgdGhlIGN1cnJlbnQgdGljay5cbiAgICAgIHN0YW1wLmZpbGwoMCk7XG4gICAgICBzdGFtcFRpY2sgPSAxO1xuICAgIH1cbiAgICBzY3JhdGNoLnN0YW1wVGljayA9IHN0YW1wVGljaztcblxuICAgIGxldCB1bmlxdWVMZW5ndGggPSAwO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IHByaW1pdGl2ZXNbaV07XG4gICAgICBjb25zdCBwcmltaXRpdmVVaWQgPSBwcmltaXRpdmUucHJpbWl0aXZlVWlkO1xuICAgICAgaWYgKHByaW1pdGl2ZVVpZCA8IDApIHtcbiAgICAgICAgcHJpbWl0aXZlc1t1bmlxdWVMZW5ndGgrK10gPSBwcmltaXRpdmU7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgaWYgKHByaW1pdGl2ZVVpZCA+PSBzdGFtcC5sZW5ndGgpIHtcbiAgICAgICAgLy8gR3JvdyB0aGUgc3RhbXAgYXJyYXkgdXAgdG8gdGhlIGxhcmdlc3QgcHJpbWl0aXZlIFVJRCBzZWVuIHNvIGZhci5cbiAgICAgICAgY29uc3QgbmV3U3RhbXAgPSBuZXcgVWludDMyQXJyYXkoTWF0aC5tYXgocHJpbWl0aXZlVWlkICsgMSwgc3RhbXAubGVuZ3RoICogMiwgNjQpKTtcbiAgICAgICAgbmV3U3RhbXAuc2V0KHN0YW1wKTtcbiAgICAgICAgc2NyYXRjaC5zdGFtcCA9IG5ld1N0YW1wO1xuICAgICAgICBzdGFtcCA9IG5ld1N0YW1wO1xuICAgICAgfVxuICAgICAgaWYgKHN0YW1wW3ByaW1pdGl2ZVVpZF0gPT09IHN0YW1wVGljaykge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIHN0YW1wW3ByaW1pdGl2ZVVpZF0gPSBzdGFtcFRpY2s7XG4gICAgICBwcmltaXRpdmVzW3VuaXF1ZUxlbmd0aCsrXSA9IHByaW1pdGl2ZTtcbiAgICB9XG4gICAgcHJpbWl0aXZlcy5sZW5ndGggPSB1bmlxdWVMZW5ndGg7XG4gIH1cblxuICAvKipcbiAgICogUmVvcmRlcnMgdGhlIG9wYXF1ZSByYW5nZSAoYHByaW1pdGl2ZXNbMCwgb3BhcXVlQ291bnQpYCkgYnkgZWZmZWN0aXZlIG1hdGVyaWFsIGFuZCBtdWx0aS1kcmF3IGdyb3VwLCBzbyB0aGF0XG4gICAqIGNvbnNlY3V0aXZlIGRyYXdzIHNoYXJlIHRoZWlyIEdQVSBzdGF0ZSBhbmQgY2FuIGJlIG1lcmdlZC4gQSBkcmF3IHdob3NlIGRlcHRoIHN0YXRlIGRlcGVuZHMgb24gdGhlIGRyYXcgb3JkZXJcbiAgICogKGBfaXNEcmF3T3JkZXJJbmRlcGVuZGVudGApIGtlZXBzIGl0cyBwbGFjZTogdGhlIGRyYXdzIGJlZm9yZSBhbmQgYWZ0ZXIgaXQgYXJlIHJlb3JkZXJlZCBzZXBhcmF0ZWx5LiBTbyBkb2VzIGFcbiAgICogZHJhdyB0aGF0IGRvZXMgbm90IHdyaXRlIGV2ZXJ5IGNvbG9yIGNoYW5uZWwgd2hlbiB0aGUgcmFuZ2UgaGFzIGRyYXdzIHdpdGggb3RoZXIgY29sb3Igd3JpdGUgbWFza3MgKHNlZVxuICAgKiBgX2lzQ29sb3JXcml0ZU1hc2tGdWxsYCk7IGRyYXdzIHRoYXQgYWxsIHdyaXRlIHRoZSBzYW1lIGNoYW5uZWxzIChlLmcuIHRoZSBtb21lbnRzIG9mIGEgcG9pbnQgbGlnaHQgc2hhZG93IG1hcClcbiAgICogYXJlIHN0aWxsIHJlb3JkZXJlZC5cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fcmVvcmRlck9wYXF1ZUZvck11bHRpRHJhdyhcbiAgICBwcmltaXRpdmVzOiBQcmltaXRpdmVbXSxcbiAgICBvcGFxdWVDb3VudDogbnVtYmVyLFxuICAgIHNjcmF0Y2g6IE1lc2hSZW5kZXJlclNvcnRTY3JhdGNoLFxuICAgIHJlbmRlclBhc3M6IFJlbmRlclBhc3NcbiAgKSB7XG4gICAgY29uc3Qga2V5ZWQgPSBzY3JhdGNoLmtleWVkUHJpbWl0aXZlcztcbiAgICBpZiAoa2V5ZWQubGVuZ3RoIDwgb3BhcXVlQ291bnQpIHtcbiAgICAgIGZvciAobGV0IGkgPSBrZXllZC5sZW5ndGg7IGkgPCBvcGFxdWVDb3VudDsgaSsrKSB7XG4gICAgICAgIGtleWVkLnB1c2goeyBwcmltaXRpdmU6IG51bGwsIHNlZ21lbnQ6IDAsIGtleUlkOiAwLCBpbmRleDogMCB9KTtcbiAgICAgIH1cbiAgICB9IGVsc2Uge1xuICAgICAga2V5ZWQubGVuZ3RoID0gb3BhcXVlQ291bnQ7XG4gICAgfVxuICAgIGxldCBoYXNNaXhlZENvbG9yV3JpdGVNYXNrcyA9IGZhbHNlO1xuICAgIGlmIChvcGFxdWVDb3VudCA+IDApIHtcbiAgICAgIGNvbnN0IGZpcnN0TWFzayA9IHJlbmRlclBhc3MuZ2V0QXBwcm9wcmlhdGVNYXRlcmlhbChwcmltaXRpdmVzWzBdKS5yZW5kZXJTdGF0ZS5jb2xvcldyaXRlTWFzaztcbiAgICAgIGZvciAobGV0IGkgPSAxOyBpIDwgb3BhcXVlQ291bnQ7IGkrKykge1xuICAgICAgICBjb25zdCBtYXNrID0gcmVuZGVyUGFzcy5nZXRBcHByb3ByaWF0ZU1hdGVyaWFsKHByaW1pdGl2ZXNbaV0pLnJlbmRlclN0YXRlLmNvbG9yV3JpdGVNYXNrO1xuICAgICAgICBpZiAoIV9pc1NhbWVDb2xvcldyaXRlTWFzayhmaXJzdE1hc2ssIG1hc2spKSB7XG4gICAgICAgICAgaGFzTWl4ZWRDb2xvcldyaXRlTWFza3MgPSB0cnVlO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICAgIGxldCBzZWdtZW50ID0gMDtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IG9wYXF1ZUNvdW50OyBpKyspIHtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IHByaW1pdGl2ZXNbaV07XG4gICAgICBjb25zdCBtYXRlcmlhbCA9IHJlbmRlclBhc3MuZ2V0QXBwcm9wcmlhdGVNYXRlcmlhbChwcmltaXRpdmUpO1xuICAgICAgY29uc3QgcmVuZGVyU3RhdGUgPSBtYXRlcmlhbC5yZW5kZXJTdGF0ZTtcbiAgICAgIGNvbnN0IGlzT3JkZXJEZXBlbmRlbnQgPVxuICAgICAgICAhX2lzRHJhd09yZGVySW5kZXBlbmRlbnQocmVuZGVyU3RhdGUpIHx8IChoYXNNaXhlZENvbG9yV3JpdGVNYXNrcyAmJiAhX2lzQ29sb3JXcml0ZU1hc2tGdWxsKHJlbmRlclN0YXRlKSk7XG4gICAgICBpZiAoaXNPcmRlckRlcGVuZGVudCkge1xuICAgICAgICBzZWdtZW50Kys7XG4gICAgICB9XG4gICAgICBjb25zdCBlbnRyeSA9IGtleWVkW2ldO1xuICAgICAgZW50cnkucHJpbWl0aXZlID0gcHJpbWl0aXZlO1xuICAgICAgZW50cnkuc2VnbWVudCA9IHNlZ21lbnQ7XG4gICAgICBlbnRyeS5pbmRleCA9IGk7XG4gICAgICBlbnRyeS5rZXlJZCA9IGdldE11bHRpRHJhd1N0YXRlS2V5SWQocHJpbWl0aXZlLCBtYXRlcmlhbCkgPz8gLShtYXRlcmlhbC5tYXRlcmlhbFVJRCArIDEpO1xuICAgICAgaWYgKGlzT3JkZXJEZXBlbmRlbnQpIHtcbiAgICAgICAgc2VnbWVudCsrO1xuICAgICAgfVxuICAgIH1cbiAgICBrZXllZC5zb3J0KChhLCBiKSA9PiBhLnNlZ21lbnQgLSBiLnNlZ21lbnQgfHwgYS5rZXlJZCAtIGIua2V5SWQgfHwgYS5pbmRleCAtIGIuaW5kZXgpO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgb3BhcXVlQ291bnQ7IGkrKykge1xuICAgICAgcHJpbWl0aXZlc1tpXSA9IGtleWVkW2ldLnByaW1pdGl2ZSE7XG4gICAgfVxuICB9XG5cbiAgLyoqIFNvcnQgY29tcGFyYXRvciBzaGFyZWQgYnkgZXZlcnkgcmVuZGVyIHBhc3MgKGF2b2lkcyBhbGxvY2F0aW5nIGEgY2xvc3VyZSBwZXIgZnJhbWUpLiAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2NvbXBhcmVQcmltaXRpdmVzKGE6IFByaW1pdGl2ZSwgYjogUHJpbWl0aXZlKSB7XG4gICAgY29uc3QgZGVsdGEgPSBhLl9zb3J0a2V5IC0gYi5fc29ydGtleTtcbiAgICBpZiAoZGVsdGEgIT09IDApIHtcbiAgICAgIHJldHVybiBkZWx0YTtcbiAgICB9XG4gICAgcmV0dXJuIGEuX3ZpZXdEZXB0aCAtIGIuX3ZpZXdEZXB0aDtcbiAgfVxuXG4gIC8qKlxuICAgKiBCdWlsZHMgdGhlIHByaW1pdGl2ZSBVSUQgbGlzdCB1c2VkIGZvciBkcmF3aW5nLiBUaGUgdHJhaWxpbmcgYC0xYCBpcyB0aGUgc2VudGluZWxcbiAgICogdGhhdCB0ZXJtaW5hdGVzIHRoZSBsaXN0LlxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19jcmVhdGVQcmltaXRpdmVVaWRzKHByaW1pdGl2ZXM6IFByaW1pdGl2ZVtdKTogQ29tcG9uZW50U0lEW10ge1xuICAgIGNvbnN0IHByaW1pdGl2ZUNvdW50ID0gcHJpbWl0aXZlcy5sZW5ndGg7XG4gICAgY29uc3QgcHJpbWl0aXZlVWlkcyA9IG5ldyBBcnJheTxDb21wb25lbnRTSUQ+KHByaW1pdGl2ZUNvdW50ICsgMSk7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBwcmltaXRpdmVDb3VudDsgaSsrKSB7XG4gICAgICBwcmltaXRpdmVVaWRzW2ldID0gcHJpbWl0aXZlc1tpXS5wcmltaXRpdmVVaWQ7XG4gICAgfVxuICAgIHByaW1pdGl2ZVVpZHNbcHJpbWl0aXZlQ291bnRdID0gLTE7XG4gICAgcmV0dXJuIHByaW1pdGl2ZVVpZHM7XG4gIH1cblxuICAvKiogUmV0dXJucyAoYW5kIGxhemlseSBjcmVhdGVzKSB0aGUgcmV1c2FibGUgc2NyYXRjaCBidWZmZXJzIG9mIGEgcmVuZGVyIHBhc3MuICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0U29ydFNjcmF0Y2gocmVuZGVyUGFzczogUmVuZGVyUGFzcyk6IE1lc2hSZW5kZXJlclNvcnRTY3JhdGNoIHtcbiAgICBsZXQgc2NyYXRjaCA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX3NvcnRTY3JhdGNoTWFwLmdldChyZW5kZXJQYXNzKTtcbiAgICBpZiAoc2NyYXRjaCA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICBzY3JhdGNoID0ge1xuICAgICAgICBwcmltaXRpdmVzOiBbXSxcbiAgICAgICAgc3RhbXA6IG5ldyBVaW50MzJBcnJheSg2NCksXG4gICAgICAgIHN0YW1wVGljazogMCxcbiAgICAgICAgY3VsbGVkRW50aXR5U3RhbXA6IG5ldyBVaW50MzJBcnJheSg2NCksXG4gICAgICAgIGhhbmRsZWRFbnRpdHlTdGFtcDogbmV3IFVpbnQzMkFycmF5KDY0KSxcbiAgICAgICAgbWVzaEN1bGxUaWNrOiBuZXcgV2Vha01hcCgpLFxuICAgICAgICBjdWxsVGljazogMCxcbiAgICAgICAgY3VsbGVkRW50aXR5Q291bnQ6IDAsXG4gICAgICAgIGN1bGxpbmdJZDogMCxcbiAgICAgICAga2V5ZWRQcmltaXRpdmVzOiBbXSxcbiAgICAgICAgaXNHcHVDdWxsaW5nQWN0aXZlOiB1bmRlZmluZWQsXG4gICAgICAgIGlzQ29tcHV0ZVNraW5uaW5nRW5hYmxlZDogdW5kZWZpbmVkLFxuICAgICAgICBkcmF3T3JkZXJWZXJzaW9uOiAtMSxcbiAgICAgICAgZHJhd1N0YXRlVmVyc2lvbjogLTEsXG4gICAgICAgIGN1bGxlZEluc3RhbmNlZE1lc2hDb21wb25lbnRzOiBbXSxcbiAgICAgICAgbWVzaEFwcGVuZFRpY2s6IG5ldyBXZWFrTWFwKCksXG4gICAgICB9O1xuICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fc29ydFNjcmF0Y2hNYXAuc2V0KHJlbmRlclBhc3MsIHNjcmF0Y2gpO1xuICAgIH1cbiAgICByZXR1cm4gc2NyYXRjaDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb21tb24gcHJlLXJlbmRlcmluZyBzZXR1cCBtZXRob2QgdGhhdCBwcmVwYXJlcyB0aGUgcmVuZGVyaW5nIHN0cmF0ZWd5LlxuICAgKiBJbml0aWFsaXplcyB0aGUgcmVuZGVyaW5nIHN0cmF0ZWd5IGlmIG5vdCBhbHJlYWR5IHNldCBhbmQgY2FsbHMgaXRzIHByZXJlbmRlciBtZXRob2QuXG4gICAqL1xuICBzdGF0aWMgY29tbW9uXyRwcmVyZW5kZXIoZW5naW5lOiBFbmdpbmUpIHtcbiAgICBjb25zdCBlbmdpbmVVaWQgPSBlbmdpbmUub2JqZWN0VUlEO1xuICAgIC8vIFRoaXMgcnVucyBvbmNlIHBlciBmcmFtZSwgc28gdGhlIHN0cmF0ZWd5IGlzIG1lbW9pemVkIGluc3RlYWQgb2YgZG9pbmcgYVxuICAgIC8vIGBNYXAuaGFzYCArIGBNYXAuZ2V0YCBwYWlyIG9uIGV2ZXJ5IGZyYW1lLlxuICAgIGxldCBzdHJhdGVneSA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX3ByZXJlbmRlclN0cmF0ZWd5O1xuICAgIGlmIChzdHJhdGVneSA9PT0gdW5kZWZpbmVkIHx8IE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX3ByZXJlbmRlclN0cmF0ZWd5RW5naW5lVWlkICE9PSBlbmdpbmVVaWQpIHtcbiAgICAgIHN0cmF0ZWd5ID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fY2dBcGlSZW5kZXJpbmdTdHJhdGVneU1hcC5nZXQoZW5naW5lVWlkKTtcbiAgICAgIGlmIChzdHJhdGVneSA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICAgIC8vIFBvc3NpYmxlIGlmIHRoZXJlIGlzIG5vIG1lc2ggZW50aXR5IGluIHRoZSBzY2VuZVxuICAgICAgICBjb25zdCByZW5kZXJCYWNrZW5kID0gZW5naW5lLmVuZ2luZVN0YXRlLmN1cnJlbnRSZW5kZXJCYWNrZW5kO1xuICAgICAgICB0aGlzLmNvbW1vbl8kbG9hZCh7IHJlbmRlckJhY2tlbmQsIGVuZ2luZSB9KTtcbiAgICAgICAgc3RyYXRlZ3kgPSBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19jZ0FwaVJlbmRlcmluZ1N0cmF0ZWd5TWFwLmdldChlbmdpbmVVaWQpO1xuICAgICAgICBpZiAoc3RyYXRlZ3kgPT09IHVuZGVmaW5lZCkge1xuICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fcHJlcmVuZGVyU3RyYXRlZ3lFbmdpbmVVaWQgPSBlbmdpbmVVaWQ7XG4gICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19wcmVyZW5kZXJTdHJhdGVneSA9IHN0cmF0ZWd5O1xuICAgIH1cbiAgICAvLyBDYWxsIGNvbW1vbl8kcHJlcmVuZGVyIG9mIHRoZSBXZWJHTC9XZWJHUFUgcmVuZGVyaW5nIHN0cmF0ZWd5XG4gICAgc3RyYXRlZ3kucHJlcmVuZGVyKCk7XG4gIH1cblxuICAvKipcbiAgICogQ29tbW9uIHJlbmRlcmluZyBtZXRob2QgdGhhdCBleGVjdXRlcyB0aGUgYWN0dWFsIHJlbmRlcmluZyBvZiBwcmltaXRpdmVzLlxuICAgKiBEZWxlZ2F0ZXMgdG8gdGhlIGFwcHJvcHJpYXRlIHJlbmRlcmluZyBzdHJhdGVneSAoV2ViR0wgb3IgV2ViR1BVKS5cbiAgICogQHBhcmFtIHJlbmRlclBhc3MgLSBUaGUgcmVuZGVyIHBhc3MgY29udGV4dFxuICAgKiBAcGFyYW0gcmVuZGVyUGFzc1RpY2tDb3VudCAtIFRoZSB0aWNrIGNvdW50IGZvciB0aGlzIHJlbmRlciBwYXNzXG4gICAqIEBwYXJhbSBwcmltaXRpdmVVaWRzIC0gQXJyYXkgb2YgcHJpbWl0aXZlIFVJRHMgdG8gcmVuZGVyXG4gICAqIEBwYXJhbSBkaXNwbGF5SWR4IC0gVGhlIGluZGV4IG9mIHRoZSBkaXNwbGF5IHRvIHJlbmRlciB0b1xuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZVxuICAgKiBAcmV0dXJucyBUcnVlIGlmIHJlbmRlcmluZyB3YXMgc3VjY2Vzc2Z1bCwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBzdGF0aWMgY29tbW9uXyRyZW5kZXIoe1xuICAgIHJlbmRlclBhc3MsXG4gICAgcmVuZGVyUGFzc1RpY2tDb3VudCxcbiAgICBwcmltaXRpdmVVaWRzLFxuICAgIGRpc3BsYXlJZHgsXG4gICAgZW5naW5lLFxuICB9OiB7XG4gICAgcmVuZGVyUGFzczogUmVuZGVyUGFzcztcbiAgICByZW5kZXJQYXNzVGlja0NvdW50OiBDb3VudDtcbiAgICBwcmltaXRpdmVVaWRzOiBQcmltaXRpdmVVSURbXTtcbiAgICBkaXNwbGF5SWR4OiBJbmRleDtcbiAgICBlbmdpbmU6IEVuZ2luZTtcbiAgfSk6IGJvb2xlYW4ge1xuICAgIC8vIENhbGwgY29tbW9uXyRyZW5kZXIgb2YgV2ViR0xSZW5kZXJpbmdTdHJhdGVneVxuICAgIHJldHVybiBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19jZ0FwaVJlbmRlcmluZ1N0cmF0ZWd5TWFwXG4gICAgICAuZ2V0KGVuZ2luZS5vYmplY3RVSUQpIVxuICAgICAgLmNvbW1vbl8kcmVuZGVyKHByaW1pdGl2ZVVpZHMsIHJlbmRlclBhc3MsIHJlbmRlclBhc3NUaWNrQ291bnQsIGRpc3BsYXlJZHgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEluc3RhbmNlLXNwZWNpZmljIHJlbmRlciBtZXRob2QgZm9yIHRoaXMgbWVzaCByZW5kZXJlciBjb21wb25lbnQuXG4gICAqIEN1cnJlbnRseSBlbXB0eSBhcyByZW5kZXJpbmcgaXMgaGFuZGxlZCBieSB0aGUgc3RhdGljIGNvbW1vbl8kcmVuZGVyIG1ldGhvZC5cbiAgICogQHBhcmFtIGkgLSBUaGUgaW5kZXggb2YgdGhpcyBjb21wb25lbnQgaW4gdGhlIHJlbmRlciBxdWV1ZVxuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFRoZSByZW5kZXIgcGFzcyBjb250ZXh0XG4gICAqIEBwYXJhbSByZW5kZXJQYXNzVGlja0NvdW50IC0gVGhlIHRpY2sgY291bnQgZm9yIHRoaXMgcmVuZGVyIHBhc3NcbiAgICovXG4gICRyZW5kZXIoKSB7fVxuXG4gIC8qKlxuICAgKiBQZXJmb3JtcyBhIHNoYWxsb3cgY29weSBvZiBwcm9wZXJ0aWVzIGZyb20gYW5vdGhlciBNZXNoUmVuZGVyZXJDb21wb25lbnQuXG4gICAqIENvcGllcyBjdWJlIG1hcCBzZXR0aW5ncyBhbmQgY29udHJpYnV0aW9ucyB3aXRob3V0IGRlZXAgY2xvbmluZyB0aGUgdGV4dHVyZXMuXG4gICAqIEBwYXJhbSBjb21wb25lbnRfIC0gVGhlIHNvdXJjZSBjb21wb25lbnQgdG8gY29weSBmcm9tXG4gICAqL1xuICBfc2hhbGxvd0NvcHlGcm9tKF9jb21wb25lbnQ6IENvbXBvbmVudCk6IHZvaWQge1xuICAgIC8vIFRoZSBtZXNoIHJlbmRlcmVyIGhhcyBubyBzZXR0aW5ncyBvZiBpdHMgb3duIHRvIGNvcHk6IHRoZSBpbWFnZS1iYXNlZCBsaWdodGluZyBiZWxvbmdzIHRvIHRoZSByZW5kZXIgcGFzcy5cbiAgfVxuXG4gIC8qKlxuICAgKiBEZXN0cm95cyB0aGlzIGNvbXBvbmVudCBhbmQgY2xlYW5zIHVwIGl0cyByZXNvdXJjZXMuXG4gICAqIENsZWFycyBjdWJlIG1hcCByZWZlcmVuY2VzIGFuZCBjYWxscyB0aGUgcGFyZW50IGRlc3Ryb3kgbWV0aG9kLlxuICAgKi9cbiAgX2Rlc3Ryb3koKTogdm9pZCB7XG4gICAgc3VwZXIuX2Rlc3Ryb3koKTtcbiAgICB0aGlzLl9fY2xlYXJQZW5kaW5nTG9hZCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEFkZHMgdGhlIE1lc2hSZW5kZXJlciBjb21wb25lbnQgZnVuY3Rpb25hbGl0eSB0byBhbiBlbnRpdHkgY2xhc3MuXG4gICAqIFRoaXMgbWV0aG9kIGV4dGVuZHMgdGhlIGVudGl0eSBiYXNlIGNsYXNzIHdpdGggbWVzaCByZW5kZXJlciBzcGVjaWZpYyBtZXRob2RzLlxuICAgKiBAcGFyYW0gYmFzZSAtIFRoZSB0YXJnZXQgZW50aXR5IGJhc2UgY2xhc3NcbiAgICogQHBhcmFtIF9jb21wb25lbnRDbGFzcyAtIFRoZSBjb21wb25lbnQgY2xhc3MgdG8gYWRkICh1bnVzZWQgcGFyYW1ldGVyIGZvciB0eXBlIHNhZmV0eSlcbiAgICogQHJldHVybnMgVGhlIGVuaGFuY2VkIGVudGl0eSBjbGFzcyB3aXRoIG1lc2ggcmVuZGVyZXIgbWV0aG9kc1xuICAgKi9cbiAgYWRkVGhpc0NvbXBvbmVudFRvRW50aXR5PEVudGl0eUJhc2UgZXh0ZW5kcyBJRW50aXR5LCBTb21lQ29tcG9uZW50Q2xhc3MgZXh0ZW5kcyB0eXBlb2YgQ29tcG9uZW50PihcbiAgICBiYXNlOiBFbnRpdHlCYXNlLFxuICAgIF9jb21wb25lbnRDbGFzczogU29tZUNvbXBvbmVudENsYXNzXG4gICkge1xuICAgIGNsYXNzIE1lc2hSZW5kZXJlckVudGl0eSBleHRlbmRzIChiYXNlLmNvbnN0cnVjdG9yIGFzIGFueSkge1xuICAgICAgZ2V0TWVzaFJlbmRlcmVyKCkge1xuICAgICAgICByZXR1cm4gdGhpcy5nZXRDb21wb25lbnRCeUNvbXBvbmVudFRJRChcbiAgICAgICAgICBXZWxsS25vd25Db21wb25lbnRUSURzLk1lc2hSZW5kZXJlckNvbXBvbmVudFRJRFxuICAgICAgICApIGFzIE1lc2hSZW5kZXJlckNvbXBvbmVudDtcbiAgICAgIH1cbiAgICB9XG4gICAgYXBwbHlNaXhpbnMoYmFzZSwgTWVzaFJlbmRlcmVyRW50aXR5KTtcbiAgICByZXR1cm4gYmFzZSBhcyB1bmtub3duIGFzIENvbXBvbmVudFRvQ29tcG9uZW50TWV0aG9kczxTb21lQ29tcG9uZW50Q2xhc3M+ICYgRW50aXR5QmFzZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDbGVhbnMgdXAgc3RhdGljIHJlc291cmNlcyBhc3NvY2lhdGVkIHdpdGggdGhlIHNwZWNpZmllZCBlbmdpbmUuXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlIHRvIGNsZWFuIHVwIHJlc291cmNlcyBmb3JcbiAgICogQGludGVybmFsXG4gICAqL1xuICBzdGF0aWMgX2NsZWFudXBGb3JFbmdpbmUoZW5naW5lOiBFbmdpbmUpOiB2b2lkIHtcbiAgICBjb25zdCBzdHJhdGVneSA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2NnQXBpUmVuZGVyaW5nU3RyYXRlZ3lNYXAuZ2V0KGVuZ2luZS5vYmplY3RVSUQpO1xuICAgIGlmIChzdHJhdGVneSAhPSBudWxsKSB7XG4gICAgICBzdHJhdGVneS5kZXN0cm95KCk7XG4gICAgfVxuICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2NnQXBpUmVuZGVyaW5nU3RyYXRlZ3lNYXAuZGVsZXRlKGVuZ2luZS5vYmplY3RVSUQpO1xuICAgIC8vIERyb3AgdGhlIG1lbW9pemVkIHN0cmF0ZWd5IHNvIHRoYXQgYSBzdGFsZSBpbnN0YW5jZSBpcyBuZXZlciByZXVzZWQuXG4gICAgaWYgKE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX3ByZXJlbmRlclN0cmF0ZWd5RW5naW5lVWlkID09PSBlbmdpbmUub2JqZWN0VUlEKSB7XG4gICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19wcmVyZW5kZXJTdHJhdGVneUVuZ2luZVVpZCA9IC0xO1xuICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fcHJlcmVuZGVyU3RyYXRlZ3kgPSB1bmRlZmluZWQ7XG4gICAgfVxuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBVUEsU0FBUyw4QkFBOEI7QUFJdkMsU0FBUyxpQkFBaUI7QUFFMUIsU0FBUyxtQkFBMEM7QUFDbkQsU0FBUyxvQkFBb0I7QUFDN0IsU0FBUyxxQkFBNkM7QUFFdEQsU0FBUyxTQUFTLHNCQUFzQixtQkFBbUIscUJBQXFCO0FBQ2hGO0FBQUEsRUFDRTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsT0FDSztBQUlQLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMsdUNBQXVDO0FBR2hELFNBQVMsMkJBQTJCO0FBQ3BDLFNBQVMsMEJBQTBCO0FBQ25DLFNBQVMsOEJBQThCO0FBaUVoQyxJQUFNLHlCQUFOLE1BQU0sK0JBQThCLFVBQVU7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUErQm5ELFlBQ0UsUUFDQSxXQUNBLGNBQ0Esa0JBQ0EsU0FDQTtBQUNBLFVBQU0sUUFBUSxXQUFXLGNBQWMsa0JBQWtCLE9BQU87QUFuQ2xFLFNBQVFBLEtBQWdCO0FBQUEsRUFvQ3hCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLFdBQVcsZUFBZTtBQUN4QixXQUFPLHVCQUF1QjtBQUFBLEVBQ2hDO0FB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STtBQUZ0Rix1QkFJSXRCLEtBQWdCO0FBSnBCLHVCQUtHLDJCQUEyQjtBQUFBO0FBTDlCLHVCQU9JVyxLQUFxQjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFQekIsdUJBY0lWLEtBQStDLG9CQUFJLElBQUk7QUFBQTtBQWQzRCx1QkFpQklrQixLQUFpRSxvQkFBSSxRQUFRO0FBQUE7QUFqQmpGLHVCQW9CSUUsS0FBMEM7QUFwQnBELElBQU0sd0JBQU47IiwKICAibmFtZXMiOiBbIl9fdXBkYXRlQ291bnQiLCAiX19wZW5kaW5nTG9hZFNldCIsICJfX2NsZWFyUGVuZGluZ0xvYWQiLCAiX19jZ0FwaVJlbmRlcmluZ1N0cmF0ZWd5TWFwIiwgIl9fZW5naW5lIiwgIl9fZ2V0U29ydFNjcmF0Y2giLCAiX19jdWxsaW5nV2l0aFZpZXdGcnVzdHVtIiwgIl9fcmVtb3ZlRHVwbGljYXRlZFByaW1pdGl2ZXMiLCAiX19jb21wYXJlUHJpbWl0aXZlcyIsICJfX3Jlb3JkZXJPcGFxdWVGb3JNdWx0aURyYXciLCAiX19jcmVhdGVQcmltaXRpdmVVaWRzIiwgIl9fY3VsbGluZ0lkQ291bnRlciIsICJfX3N0YW1wRW50aXR5IiwgIl9fYXBwZW5kUHJpbWl0aXZlc09mTWVzaENvbXBvbmVudCIsICJfX21hcmtNZXNoQXBwZW5kZWQiLCAiX19zdGFtcEN1bGxlZEVudGl0eSIsICJfX2RlZmVyQ3VsbGVkSW5zdGFuY2VkTWVzaCIsICJfX2N1bGxTaWJsaW5nSW5zdGFuY2VzIiwgIl9fYXBwZW5kUHJpbWl0aXZlc09mQ3VsbGVkSW5zdGFuY2VkTWVzaGVzIiwgIl9fc29ydFNjcmF0Y2hNYXAiLCAiX19wcmVyZW5kZXJTdHJhdGVneSIsICJfX3ByZXJlbmRlclN0cmF0ZWd5RW5naW5lVWlkIiwgIl9fc2hhZGVyUHJvZ3JhbUhhbmRsZU9mUHJpbWl0aXZlT2JqZWN0VWlkcyJdCn0K
