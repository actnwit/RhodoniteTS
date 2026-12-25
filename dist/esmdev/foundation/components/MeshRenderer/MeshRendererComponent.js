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
function _isSameUidRange(a, offsetA, b, offsetB, count) {
  for (let i = 0; i < count; i++) {
    if (a[offsetA + i] !== b[offsetB + i]) {
      return false;
    }
  }
  return true;
}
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
    const lastPrimitiveUids = renderPass._lastPrimitiveUids;
    const isFirstSort = lastPrimitiveUids.length === 0;
    const opaquePartCount = _lastTranslucentIndex + 1;
    const lastOpaquePartCount = renderPass._lastTranslucentIndex + 1;
    const isOpaquePartChanged = isDrawStateChanged || isFirstSort || _lastOpaqueIndex !== renderPass._lastOpaqueIndex || opaquePartCount !== lastOpaquePartCount || !_isSameUidRange(primitiveUids, 0, lastPrimitiveUids, 0, opaquePartCount);
    const blendPartCount = primitives.length - opaquePartCount;
    const isBlendPartChanged = isDrawStateChanged || isFirstSort || blendPartCount !== renderPass._lastBlendWithoutZWriteIndex + 1 - lastOpaquePartCount || _lastBlendWithZWriteIndex - _lastTranslucentIndex !== renderPass._lastBlendWithZWriteIndex - renderPass._lastTranslucentIndex || !_isSameUidRange(primitiveUids, opaquePartCount, lastPrimitiveUids, lastOpaquePartCount, blendPartCount);
    renderPass._isOpaquePartChanged = isOpaquePartChanged;
    renderPass._isBlendPartChanged = isBlendPartChanged;
    renderPass._lastOpaqueIndex = _lastOpaqueIndex;
    renderPass._lastTranslucentIndex = _lastTranslucentIndex;
    renderPass._lastBlendWithZWriteIndex = _lastBlendWithZWriteIndex;
    renderPass._lastBlendWithoutZWriteIndex = _lastBlendWithoutZWriteIndex;
    renderPass._lastPrimitiveUids = primitiveUids;
    renderPass._lastPrimitives = primitives;
    renderPass._lastTransformComponentsUpdateCount = TransformComponent.getUpdateCount(engine);
    renderPass._lastCameraControllerComponentsUpdateCount = _getCameraControllerUpdateCount(engine);
    renderPass._lastSceneGraphComponentsUpdateCount = SceneGraphComponent.getUpdateCount(engine);
    renderPass._lastMultiDrawGroupVersion = multiDrawGroupVersion;
    if (isOpaquePartChanged || isBlendPartChanged) {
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
   * view depth for blended primitives. The opaque primitives of the same mesh do not get one: they are not sorted
   * by it (see `__comparePrimitives`).
   */
  static be(meshComponent, cameraComponent, outPrimitives) {
    const mesh = meshComponent.mesh;
    if (mesh === void 0) {
      return;
    }
    const meshPrimitives = mesh.primitives;
    const primitiveCount = meshPrimitives.length;
    let viewDepth;
    for (let i = 0; i < primitiveCount; i++) {
      const primitive = meshPrimitives[i];
      outPrimitives.push(primitive);
      if (isBlend(primitive)) {
        viewDepth != null ? viewDepth : viewDepth = meshComponent.calcViewDepth(cameraComponent);
        primitive._viewDepth = viewDepth;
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
  /**
   * Sort comparator shared by every render pass (avoids allocating a closure per frame).
   *
   * Only blended primitives are ordered by view depth. The others with the same sort key keep the order they were
   * collected in: their distance would change their order whenever something moves, which makes the WebGPU backend
   * record their draws again.
   */
  static ke(a, b) {
    const delta = a._sortkey - b._sortkey;
    if (delta !== 0) {
      return delta;
    }
    return isBlend(a) ? a._viewDepth - b._viewDepth : 0;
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
   * @param part - The part of the render pass to render (WebGPU only). When omitted, the whole pass is rendered
   * @returns True if rendering was successful, false otherwise
   */
  static common_$render({
    renderPass,
    renderPassTickCount,
    primitiveUids,
    displayIdx,
    engine,
    part
  }) {
    return _MeshRendererComponent.Xd.get(engine.objectUID).common_$render(primitiveUids, renderPass, renderPassTickCount, displayIdx, part);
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
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vY29tcG9uZW50cy9NZXNoUmVuZGVyZXIvTWVzaFJlbmRlcmVyQ29tcG9uZW50LnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgdHlwZSB7XG4gIENHQVBJUmVzb3VyY2VIYW5kbGUsXG4gIENvbXBvbmVudFNJRCxcbiAgQ29tcG9uZW50VElELFxuICBDb3VudCxcbiAgRW50aXR5VUlELFxuICBJbmRleCxcbiAgT2JqZWN0VUlELFxuICBQcmltaXRpdmVVSUQsXG59IGZyb20gJy4uLy4uLy4uL3R5cGVzL0NvbW1vblR5cGVzJztcbmltcG9ydCB7IGdldE11bHRpRHJhd1N0YXRlS2V5SWQgfSBmcm9tICcuLi8uLi8uLi93ZWJnbC9kcmF3L011bHRpRHJhdyc7XG5pbXBvcnQgdHlwZSB7IFJuV2ViR0wsIFdlYkdMU3RyYXRlZ3kgfSBmcm9tICcuLi8uLi8uLi93ZWJnbC9tYWluJztcbmltcG9ydCB0eXBlIHsgUm5XZWJHcHUgfSBmcm9tICcuLi8uLi8uLi93ZWJncHUvbWFpbic7XG5pbXBvcnQgdHlwZSB7IFdlYkdwdVN0cmF0ZWd5QmFzaWMgfSBmcm9tICcuLi8uLi8uLi93ZWJncHUvc3RyYXRlZ3kvV2ViR3B1U3RyYXRlZ3lCYXNpYyc7XG5pbXBvcnQgeyBDb21wb25lbnQgfSBmcm9tICcuLi8uLi9jb3JlL0NvbXBvbmVudCc7XG5pbXBvcnQgdHlwZSB7IElFbnRpdHkgfSBmcm9tICcuLi8uLi9jb3JlL0VudGl0eSc7XG5pbXBvcnQgeyBhcHBseU1peGlucywgdHlwZSBFbnRpdHlSZXBvc2l0b3J5IH0gZnJvbSAnLi4vLi4vY29yZS9FbnRpdHlSZXBvc2l0b3J5JztcbmltcG9ydCB7IFByb2Nlc3NTdGFnZSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1Byb2Nlc3NTdGFnZSc7XG5pbXBvcnQgeyBSZW5kZXJCYWNrZW5kLCB0eXBlIFJlbmRlckJhY2tlbmRFbnVtIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvUmVuZGVyQmFja2VuZCc7XG5pbXBvcnQgdHlwZSB7IFByaW1pdGl2ZSB9IGZyb20gJy4uLy4uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgeyBpc0JsZW5kLCBpc0JsZW5kV2l0aG91dFpXcml0ZSwgaXNCbGVuZFdpdGhaV3JpdGUsIGlzVHJhbnNsdWNlbnQgfSBmcm9tICcuLi8uLi9nZW9tZXRyeS90eXBlcy9HZW9tZXRyeVR5cGVzJztcbmltcG9ydCB7XG4gIF9pc0NvbG9yV3JpdGVNYXNrRnVsbCxcbiAgX2lzRHJhd09yZGVySW5kZXBlbmRlbnQsXG4gIF9pc1NhbWVDb2xvcldyaXRlTWFzayxcbn0gZnJvbSAnLi4vLi4vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWxSZW5kZXJTdGF0ZSc7XG5pbXBvcnQgdHlwZSB7IENHQVBJU3RyYXRlZ3kgfSBmcm9tICcuLi8uLi9yZW5kZXJlci9DR0FQSVN0cmF0ZWd5JztcbmltcG9ydCB0eXBlIHsgUmVuZGVyUGFzcyB9IGZyb20gJy4uLy4uL3JlbmRlcmVyL1JlbmRlclBhc3MnO1xuaW1wb3J0IHR5cGUgeyBSZW5kZXJQYXNzUGFydCB9IGZyb20gJy4uLy4uL3JlbmRlcmVyL1JlbmRlclBhc3NQYXJ0JztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vLi4vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgeyBNb2R1bGVNYW5hZ2VyIH0gZnJvbSAnLi4vLi4vc3lzdGVtL01vZHVsZU1hbmFnZXInO1xuaW1wb3J0IHsgQ2FtZXJhQ29tcG9uZW50IH0gZnJvbSAnLi4vQ2FtZXJhL0NhbWVyYUNvbXBvbmVudCc7XG5pbXBvcnQgeyBfZ2V0Q2FtZXJhQ29udHJvbGxlclVwZGF0ZUNvdW50IH0gZnJvbSAnLi4vQ2FtZXJhQ29udHJvbGxlci9DYW1lcmFDb250cm9sbGVyVXBkYXRlQ291bnQnO1xuaW1wb3J0IHR5cGUgeyBDb21wb25lbnRUb0NvbXBvbmVudE1ldGhvZHMgfSBmcm9tICcuLi9Db21wb25lbnRUeXBlcyc7XG5pbXBvcnQgdHlwZSB7IE1lc2hDb21wb25lbnQgfSBmcm9tICcuLi9NZXNoL01lc2hDb21wb25lbnQnO1xuaW1wb3J0IHsgU2NlbmVHcmFwaENvbXBvbmVudCB9IGZyb20gJy4uL1NjZW5lR3JhcGgvU2NlbmVHcmFwaENvbXBvbmVudCc7XG5pbXBvcnQgeyBUcmFuc2Zvcm1Db21wb25lbnQgfSBmcm9tICcuLi9UcmFuc2Zvcm0vVHJhbnNmb3JtQ29tcG9uZW50JztcbmltcG9ydCB7IFdlbGxLbm93bkNvbXBvbmVudFRJRHMgfSBmcm9tICcuLi9XZWxsS25vd25Db21wb25lbnRUSURzJztcblxuLyoqXG4gKiBSZXVzYWJsZSB3b3JraW5nIGJ1ZmZlcnMgZm9yIG9uZSByZW5kZXIgcGFzcy5cbiAqXG4gKiBgc29ydF8kcmVuZGVyYCBydW5zIGV2ZXJ5IGZyYW1lIGFuZCB1c2VkIHRvIGFsbG9jYXRlIGEgZmlsdGVyZWQgbWVzaCBjb21wb25lbnRcbiAqIGFycmF5LCBhIGBTZXRgLCBhIG1hcHBlZCBhcnJheSBhbmQgc2V2ZXJhbCBjbG9zdXJlcyBwZXIgY2FsbC4gQWxsIG9mIHRoZW0gYXJlXG4gKiByZXBsYWNlZCBieSB0aGVzZSBwZXItcmVuZGVyLXBhc3Mgc2NyYXRjaCBidWZmZXJzLlxuICovXG50eXBlIE1lc2hSZW5kZXJlclNvcnRTY3JhdGNoID0ge1xuICAvKiogUHJpbWl0aXZlcyBjb2xsZWN0ZWQgYnkgdGhlIGN1bGxpbmcgcGFzcy4gKi9cbiAgcHJpbWl0aXZlczogUHJpbWl0aXZlW107XG4gIC8qKiBQZXItcHJpbWl0aXZlIHN0YW1wIHVzZWQgdG8gcmVtb3ZlIGR1cGxpY2F0ZXMgd2l0aG91dCBhIGBTZXRgLiAqL1xuICBzdGFtcDogVWludDMyQXJyYXk7XG4gIC8qKiBDdXJyZW50IHN0YW1wIHZhbHVlOyBhIHByaW1pdGl2ZSBpcyBhIGR1cGxpY2F0ZSB3aGlsZSBgc3RhbXBbdWlkXSA9PT0gc3RhbXBUaWNrYC4gKi9cbiAgc3RhbXBUaWNrOiBudW1iZXI7XG4gIC8qKiBQZXItRW50aXR5VUlEIHN0YW1wOyBhbiBlbnRpdHkgd2FzIGN1bGxlZCBieSB0aGUgbGF0ZXN0IGN1bGxpbmcgd2hpbGUgYGN1bGxlZEVudGl0eVN0YW1wW3VpZF0gPT09IGN1bGxUaWNrYC4gKi9cbiAgY3VsbGVkRW50aXR5U3RhbXA6IFVpbnQzMkFycmF5O1xuICAvKiogUGVyLUVudGl0eVVJRCBzdGFtcDsgYW4gZW50aXR5IHdhcyBoYW5kbGVkIGJ5IHRoZSBsYXRlc3QgY3VsbGluZyB3aGlsZSBgaGFuZGxlZEVudGl0eVN0YW1wW3VpZF0gPT09IGN1bGxUaWNrYC4gKi9cbiAgaGFuZGxlZEVudGl0eVN0YW1wOiBVaW50MzJBcnJheTtcbiAgLyoqIFBlci1tZXNoIHN0YW1wOyB0aGUgaW5zdGFuY2VzIHNoYXJpbmcgYSBtZXNoIHdlcmUgY3VsbGVkIGJ5IHRoZSBsYXRlc3QgY3VsbGluZyB3aGlsZSBpdCBlcXVhbHMgYGN1bGxUaWNrYC4gKi9cbiAgbWVzaEN1bGxUaWNrOiBXZWFrTWFwPG9iamVjdCwgbnVtYmVyPjtcbiAgLyoqIFN0YW1wIHZhbHVlIG9mIHRoZSBsYXRlc3QgY3VsbGluZyBvZiB0aGlzIHJlbmRlciBwYXNzICgwIG1lYW5zIG5vIGN1bGxpbmcgaGFzIHJ1biB5ZXQpLiAqL1xuICBjdWxsVGljazogbnVtYmVyO1xuICAvKiogTnVtYmVyIG9mIGVudGl0aWVzIGN1bGxlZCBieSB0aGUgbGF0ZXN0IGN1bGxpbmcuIDAgbWVhbnMgZXZlcnkgaW5zdGFuY2Ugc3RheXMgdmlzaWJsZS4gKi9cbiAgY3VsbGVkRW50aXR5Q291bnQ6IG51bWJlcjtcbiAgLyoqIEdsb2JhbGx5IHVuaXF1ZSBpZCBvZiB0aGUgbGF0ZXN0IGN1bGxpbmcsIHVzZWQgdG8gdmlzaXQgZWFjaCBtZXNoIG9uY2UgaW4gdGhlIGluc3RhbmNlIHByZXBhc3MuICovXG4gIGN1bGxpbmdJZDogbnVtYmVyO1xuICAvKiogUmV1c2VkIG9iamVjdHMgb2YgdGhlIG9wYXF1ZSBtdWx0aS1kcmF3IHJlb3JkZXIsIHNvIGEgc29ydCBkb2VzIG5vdCBhbGxvY2F0ZSBwZXIgcHJpbWl0aXZlLiAqL1xuICBrZXllZFByaW1pdGl2ZXM6IHsgcHJpbWl0aXZlOiBQcmltaXRpdmUgfCBudWxsOyBzZWdtZW50OiBudW1iZXI7IGtleUlkOiBudW1iZXI7IGluZGV4OiBudW1iZXIgfVtdO1xuICAvKiogV2hldGhlciB0aGUgbGF0ZXN0IHNvcnQgcmFuIHdpdGggR1BVIGN1bGxpbmcgYWN0aXZlIChzZWUgYF9pc0dwdUN1bGxpbmdBY3RpdmVgKTsgdW5kZWZpbmVkIGJlZm9yZSB0aGUgZmlyc3QuICovXG4gIGlzR3B1Q3VsbGluZ0FjdGl2ZTogYm9vbGVhbiB8IHVuZGVmaW5lZDtcbiAgLyoqIGBDb25maWcuaXNDb21wdXRlU2tpbm5pbmdFbmFibGVkYCBvZiB0aGUgbGF0ZXN0IHNvcnQ7IHVuZGVmaW5lZCBiZWZvcmUgdGhlIGZpcnN0LiAqL1xuICBpc0NvbXB1dGVTa2lubmluZ0VuYWJsZWQ6IGJvb2xlYW4gfCB1bmRlZmluZWQ7XG4gIC8qKiBgTWF0ZXJpYWxSZXBvc2l0b3J5Ll9kcmF3T3JkZXJWZXJzaW9uYCBvZiB0aGUgbGF0ZXN0IHNvcnQgKHRoZSBtdWx0aS1kcmF3IHJlb3JkZXIgZGVwZW5kcyBvbiBpdCk7IC0xIGJlZm9yZSB0aGUgZmlyc3QuICovXG4gIGRyYXdPcmRlclZlcnNpb246IG51bWJlcjtcbiAgLyoqIGBSZW5kZXJQYXNzLl9kcmF3U3RhdGVWZXJzaW9uYCBvZiB0aGUgbGF0ZXN0IHNvcnQgKHRoZSBtdWx0aS1kcmF3IHJlb3JkZXIgZGVwZW5kcyBvbiBpdCk7IC0xIGJlZm9yZSB0aGUgZmlyc3QuICovXG4gIGRyYXdTdGF0ZVZlcnNpb246IG51bWJlcjtcbiAgLyoqXG4gICAqIFRoZSBjdWxsZWQgbWVzaCBjb21wb25lbnRzIG9mIHRoZSBsYXRlc3QgY3VsbGluZyB3aG9zZSBtZXNoIGlzIHNoYXJlZCBieSBvdGhlciBpbnN0YW5jZXMuIFRoZWlyIHByaW1pdGl2ZXMgYXJlXG4gICAqIHN0aWxsIGRyYXduIHdoZW4gYW5vdGhlciBpbnN0YW5jZSBvZiB0aGUgbWVzaCBpcyB2aXNpYmxlIChzZWUgYF9fYXBwZW5kUHJpbWl0aXZlc09mQ3VsbGVkSW5zdGFuY2VkTWVzaGVzYCkuXG4gICAqL1xuICBjdWxsZWRJbnN0YW5jZWRNZXNoQ29tcG9uZW50czogTWVzaENvbXBvbmVudFtdO1xuICAvKiogUGVyLW1lc2ggc3RhbXA7IHRoZSBwcmltaXRpdmVzIG9mIHRoZSBtZXNoIHdlcmUgYXBwZW5kZWQgYnkgdGhlIGxhdGVzdCBjdWxsaW5nIHdoaWxlIGl0IGVxdWFscyBgY3VsbFRpY2tgLiAqL1xuICBtZXNoQXBwZW5kVGljazogV2Vha01hcDxvYmplY3QsIG51bWJlcj47XG59O1xuXG4vKipcbiAqIEN1bGxpbmcgcmVzdWx0IG9mIGEgcmVuZGVyIHBhc3MgZm9yIHBlci1pbnN0YW5jZSBjdWxsaW5nIG9mIGluc3RhbmNlZCBkcmF3IGNhbGxzLlxuICogQW4gZW50aXR5IHdhcyBjdWxsZWQgaW4gdGhlIHJlbmRlciBwYXNzIHdoaWxlIGBjdWxsZWRFbnRpdHlTdGFtcFtlbnRpdHlVSURdID09PSBjdWxsVGlja2AuXG4gKi9cbmV4cG9ydCB0eXBlIEluc3RhbmNlQ3VsbGluZ1N0YXRlID0ge1xuICByZWFkb25seSBjdWxsZWRFbnRpdHlTdGFtcDogVWludDMyQXJyYXk7XG4gIHJlYWRvbmx5IGN1bGxUaWNrOiBudW1iZXI7XG4gIC8qKiBOdW1iZXIgb2YgZW50aXRpZXMgY3VsbGVkIGJ5IHRoZSBsYXRlc3QgY3VsbGluZy4gMCBtZWFucyBldmVyeSBpbnN0YW5jZSBzdGF5cyB2aXNpYmxlLiAqL1xuICByZWFkb25seSBjdWxsZWRFbnRpdHlDb3VudDogbnVtYmVyO1xuICAvKiogR2xvYmFsbHkgdW5pcXVlIGlkIG9mIHRoZSBsYXRlc3QgY3VsbGluZy4gKi9cbiAgcmVhZG9ubHkgY3VsbGluZ0lkOiBudW1iZXI7XG59O1xuXG4vKiogV2hldGhlciBgY291bnRgIHByaW1pdGl2ZSBVSURzIG9mIGBhYCBmcm9tIGBvZmZzZXRBYCBhcmUgdGhlIG9uZXMgb2YgYGJgIGZyb20gYG9mZnNldEJgLCBpbiB0aGUgc2FtZSBvcmRlci4gKi9cbmZ1bmN0aW9uIF9pc1NhbWVVaWRSYW5nZShcbiAgYTogcmVhZG9ubHkgUHJpbWl0aXZlVUlEW10sXG4gIG9mZnNldEE6IEluZGV4LFxuICBiOiByZWFkb25seSBQcmltaXRpdmVVSURbXSxcbiAgb2Zmc2V0QjogSW5kZXgsXG4gIGNvdW50OiBDb3VudFxuKTogYm9vbGVhbiB7XG4gIGZvciAobGV0IGkgPSAwOyBpIDwgY291bnQ7IGkrKykge1xuICAgIGlmIChhW29mZnNldEEgKyBpXSAhPT0gYltvZmZzZXRCICsgaV0pIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gIH1cbiAgcmV0dXJuIHRydWU7XG59XG5cbi8qKlxuICogTWVzaFJlbmRlcmVyQ29tcG9uZW50IGlzIGEgY29tcG9uZW50IHRoYXQgbWFuYWdlcyB0aGUgcmVuZGVyaW5nIG9mIGEgbWVzaCBlbnRpdHkuXG4gKiBJdCBoYW5kbGVzIHRoZSBtZXNoIHJlbmRlcmluZyBwaXBlbGluZSwgZnJ1c3R1bSBjdWxsaW5nLCBhbmQgcmVuZGVyaW5nIG9wdGltaXphdGlvbiB0aHJvdWdoIHZhcmlvdXNcbiAqIHN0cmF0ZWdpZXMuIFRoZSBpbWFnZS1iYXNlZCBsaWdodGluZyBjb21lcyBmcm9tIHRoZSBlbnZpcm9ubWVudCBvZiB0aGUgcmVuZGVyIHBhc3MgKHNlZSBgRW52aXJvbm1lbnRgKS5cbiAqL1xuZXhwb3J0IGNsYXNzIE1lc2hSZW5kZXJlckNvbXBvbmVudCBleHRlbmRzIENvbXBvbmVudCB7XG4gIHByaXZhdGUgc3RhdGljIF9fY2dBcGlSZW5kZXJpbmdTdHJhdGVneU1hcDogTWFwPE9iamVjdFVJRCwgQ0dBUElTdHJhdGVneT4gPSBuZXcgTWFwKCk7XG4gIHN0YXRpYyBfX3NoYWRlclByb2dyYW1IYW5kbGVPZlByaW1pdGl2ZU9iamVjdFVpZHM6IE1hcDxPYmplY3RVSUQsIENHQVBJUmVzb3VyY2VIYW5kbGU+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIF9fdXBkYXRlQ291bnQgPSAwO1xuICBwcml2YXRlIHN0YXRpYyBfX3VwZGF0ZUNvdW50ID0gMDtcbiAgcHVibGljIHN0YXRpYyBfaXNGcnVzdHVtQ3VsbGluZ0VuYWJsZWQgPSB0cnVlO1xuICAvKiogTW9ub3RvbmljIGlkIG9mIHRoZSBsYXRlc3QgY3VsbGluZyBwYXNzLCB1c2VkIGFzIGEgcGVyLW1lc2ggdmlzaXQgc3RhbXAuICovXG4gIHByaXZhdGUgc3RhdGljIF9fY3VsbGluZ0lkQ291bnRlciA9IDA7XG5cbiAgLyoqXG4gICAqIFJlbmRlcmVycyB3aG9zZSBtZXNoIHdhcyBhc3NpZ25lZCwgcmVwbGFjZWQgb3Igd2hvc2UgdmVydGV4IGRhdGEgY2hhbmdlZCBhbmQgdGhhdCBzdGlsbFxuICAgKiBoYXZlIHRvIHZpc2l0IHRoZSBMb2FkIHN0YWdlLiBSZXBvcnRlZCB0byB0aGUgRW5naW5lIHNvIHRoYXQgdGhlIExvYWQgc3RhZ2UgcnVucyBldmVuIHdoaWxlXG4gICAqIHRoZSBzY2VuZSBpcyBvdGhlcndpc2Ugc3RhdGljIChzZWUgYGhhc1BlbmRpbmdMb2FkYCkuXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX3BlbmRpbmdMb2FkU2V0OiBTZXQ8TWVzaFJlbmRlcmVyQ29tcG9uZW50PiA9IG5ldyBTZXQoKTtcblxuICAvKiogUGVyLXJlbmRlci1wYXNzIHNjcmF0Y2ggYnVmZmVycyByZXVzZWQgYnkgc29ydF8kcmVuZGVyIHRvIGF2b2lkIHBlci1mcmFtZSBhbGxvY2F0aW9ucy4gKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19zb3J0U2NyYXRjaE1hcDogV2Vha01hcDxSZW5kZXJQYXNzLCBNZXNoUmVuZGVyZXJTb3J0U2NyYXRjaD4gPSBuZXcgV2Vha01hcCgpO1xuXG4gIC8qKiBNZW1vaXplZCByZW5kZXJpbmcgc3RyYXRlZ3kgZm9yIGNvbW1vbl8kcHJlcmVuZGVyICh0aGUgaG90IHBhdGggcnVucyBvbmNlIHBlciBmcmFtZSkuICovXG4gIHByaXZhdGUgc3RhdGljIF9fcHJlcmVuZGVyU3RyYXRlZ3lFbmdpbmVVaWQ6IE9iamVjdFVJRCA9IC0xO1xuICBwcml2YXRlIHN0YXRpYyBfX3ByZXJlbmRlclN0cmF0ZWd5OiBDR0FQSVN0cmF0ZWd5IHwgdW5kZWZpbmVkO1xuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgbmV3IE1lc2hSZW5kZXJlckNvbXBvbmVudCBpbnN0YW5jZS5cbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAgICogQHBhcmFtIGVudGl0eVVpZCAtIFRoZSB1bmlxdWUgaWRlbnRpZmllciBvZiB0aGUgZW50aXR5IHRoaXMgY29tcG9uZW50IGJlbG9uZ3MgdG9cbiAgICogQHBhcmFtIGNvbXBvbmVudFNpZCAtIFRoZSBjb21wb25lbnQncyBzeXN0ZW0gaWRlbnRpZmllclxuICAgKiBAcGFyYW0gZW50aXR5UmVwb3NpdG9yeSAtIFRoZSByZXBvc2l0b3J5IG1hbmFnaW5nIGVudGl0aWVzXG4gICAqIEBwYXJhbSBpc1JlVXNlIC0gV2hldGhlciB0aGlzIGNvbXBvbmVudCBpcyBiZWluZyByZXVzZWQgZnJvbSBhIHBvb2xcbiAgICovXG4gIGNvbnN0cnVjdG9yKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIGVudGl0eVVpZDogRW50aXR5VUlELFxuICAgIGNvbXBvbmVudFNpZDogQ29tcG9uZW50U0lELFxuICAgIGVudGl0eVJlcG9zaXRvcnk6IEVudGl0eVJlcG9zaXRvcnksXG4gICAgaXNSZVVzZTogYm9vbGVhblxuICApIHtcbiAgICBzdXBlcihlbmdpbmUsIGVudGl0eVVpZCwgY29tcG9uZW50U2lkLCBlbnRpdHlSZXBvc2l0b3J5LCBpc1JlVXNlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjb21wb25lbnQgdHlwZSBJRCBmb3IgTWVzaFJlbmRlcmVyQ29tcG9uZW50LlxuICAgKiBAcmV0dXJucyBUaGUgY29tcG9uZW50IHR5cGUgSURcbiAgICovXG4gIHN0YXRpYyBnZXQgY29tcG9uZW50VElEKCkge1xuICAgIHJldHVybiBXZWxsS25vd25Db21wb25lbnRUSURzLk1lc2hSZW5kZXJlckNvbXBvbmVudFRJRDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjb21wb25lbnQgdHlwZSBJRCBmb3IgdGhpcyBpbnN0YW5jZS5cbiAgICogQHJldHVybnMgVGhlIGNvbXBvbmVudCB0eXBlIElEXG4gICAqL1xuICBnZXQgY29tcG9uZW50VElEKCk6IENvbXBvbmVudFRJRCB7XG4gICAgcmV0dXJuIFdlbGxLbm93bkNvbXBvbmVudFRJRHMuTWVzaFJlbmRlcmVyQ29tcG9uZW50VElEO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHVwZGF0ZSBjb3VudCBmb3IgdGhpcyBjb21wb25lbnQgaW5zdGFuY2UuXG4gICAqIEByZXR1cm5zIFRoZSBjdXJyZW50IHVwZGF0ZSBjb3VudFxuICAgKi9cbiAgZ2V0IHVwZGF0ZUNvdW50KCkge1xuICAgIHJldHVybiB0aGlzLl9fdXBkYXRlQ291bnQ7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgZ2xvYmFsIHVwZGF0ZSBjb3VudCBmb3IgYWxsIE1lc2hSZW5kZXJlckNvbXBvbmVudCBpbnN0YW5jZXMuXG4gICAqIEByZXR1cm5zIFRoZSBnbG9iYWwgdXBkYXRlIGNvdW50XG4gICAqL1xuICBzdGF0aWMgZ2V0IHVwZGF0ZUNvdW50KCkge1xuICAgIHJldHVybiBNZXNoUmVuZGVyZXJDb21wb25lbnQuX191cGRhdGVDb3VudDtcbiAgfVxuXG4gIC8qKlxuICAgKiBXaGV0aGVyIGFueSBtZXNoIHJlbmRlcmVyIHN0aWxsIGhhcyB0byB2aXNpdCB0aGUgTG9hZCBzdGFnZS5cbiAgICpcbiAgICogVGhlIEVuZ2luZSBza2lwcyB0aGUgTG9hZCBhbmQgTG9naWMgc3RhZ2VzIHdoaWxlIG5vdGhpbmcgY2hhbmdlZC4gQSBtZXNoIGFzc2lnbmVkIG9yIHJlcGxhY2VkXG4gICAqIGFmdGVyIGl0cyByZW5kZXJlciB3YXMgbG9hZGVkIChgTWVzaENvbXBvbmVudC5zZXRNZXNoYCkgc3RpbGwgbmVlZHMgdGhlIExvYWQgc3RhZ2UgdG8gY3JlYXRlXG4gICAqIGl0cyBHUFUgdmVydGV4IGRhdGEsIHNvIHRoZSBFbmdpbmUgaW5jbHVkZXMgdGhpcyBzdGF0ZSBpbiBpdHMgc3RhZ2UgZ2F0ZS4gQSBjb3VudGVyIGlzIG5vdFxuICAgKiBlbm91Z2ggZm9yIHRoaXM6IHRoZSBFbmdpbmUgcmVjb3JkcyBpdHMgY291bnRlcnMgYXQgdGhlIGVuZCBvZiBhIGZyYW1lLCB3aGljaCB3b3VsZCBzd2FsbG93IGFcbiAgICogY2hhbmdlIG1hZGUgbGF0ZXIgaW4gdGhhdCBzYW1lIGZyYW1lIChmb3IgZXhhbXBsZSBmcm9tIHRoZSBMb2dpYyBzdGFnZSkuXG4gICAqXG4gICAqIEByZXR1cm5zIFRydWUgd2hpbGUgYXQgbGVhc3Qgb25lIHJlbmRlcmVyIGlzIHdhaXRpbmcgZm9yIHRoZSBMb2FkIHN0YWdlXG4gICAqL1xuICBzdGF0aWMgZ2V0IGhhc1BlbmRpbmdMb2FkKCkge1xuICAgIHJldHVybiBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19wZW5kaW5nTG9hZFNldC5zaXplID4gMDtcbiAgfVxuXG4gIC8qKlxuICAgKiBNYXJrcyB0aGlzIHJlbmRlcmVyIGFzIG5lZWRpbmcgdGhlIExvYWQgc3RhZ2UgYmVjYXVzZSBpdHMgbWVzaCB3YXMgYXNzaWduZWQsIHJlcGxhY2VkIG9yIGl0c1xuICAgKiB2ZXJ0ZXggZGF0YSBjaGFuZ2VkLiBUaGUgcmVuZGVyZXIgaXMgcHJvY2Vzc2VkIGJ5IHRoZSBuZXh0IExvYWQgc3RhZ2UsIHdoaWNoIGFsc28gcnVucyB3aGlsZVxuICAgKiB0aGUgc2NlbmUgaXMgb3RoZXJ3aXNlIHN0YXRpYyAoc2VlIGBoYXNQZW5kaW5nTG9hZGApLlxuICAgKi9cbiAgbWFya05lZWRzTG9hZCgpOiB2b2lkIHtcbiAgICB0aGlzLl9fdXBkYXRlQ291bnQrKztcbiAgICAvLyBSZW5kZXIgYnVuZGxlcyByZWNvcmRlZCBiZWZvcmUgdGhpcyBwb2ludCBtYXkgb21pdCB0aGUgbWVzaCAoaXQgaGFkIG5vIHZlcnRleCBkYXRhIHlldCkgb3JcbiAgICAvLyBkcmF3IHRoZSBwcmV2aW91cyBtZXNoLCBzbyB0aGV5IGhhdmUgdG8gYmUgcmVjb3JkZWQgYWdhaW4gYWZ0ZXIgdGhlIExvYWQgc3RhZ2UgZmluaXNoZWQuXG4gICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fdXBkYXRlQ291bnQrKztcbiAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19wZW5kaW5nTG9hZFNldC5hZGQodGhpcyk7XG4gICAgdGhpcy5tb3ZlU3RhZ2VUbyhQcm9jZXNzU3RhZ2UuTG9hZCk7XG4gIH1cblxuICAvKipcbiAgICogUmVtb3ZlcyB0aGlzIHJlbmRlcmVyIGZyb20gdGhlIHNldCB0aGF0IGtlZXBzIHRoZSBMb2FkIHN0YWdlIHJ1bm5pbmcuXG4gICAqL1xuICBwcml2YXRlIF9fY2xlYXJQZW5kaW5nTG9hZCgpOiB2b2lkIHtcbiAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19wZW5kaW5nTG9hZFNldC5kZWxldGUodGhpcyk7XG4gIH1cblxuICAvKipcbiAgICogQ29tbW9uIGxvYWRpbmcgbWV0aG9kIHRoYXQgaW5pdGlhbGl6ZXMgdGhlIHJlbmRlcmluZyBzdHJhdGVneSBiYXNlZCBvbiB0aGUgcmVuZGVyIGJhY2tlbmQuXG4gICAqIFRoaXMgbWV0aG9kIHNldHMgdXAgZWl0aGVyIFdlYkdQVSBvciBXZWJHTCByZW5kZXJpbmcgc3RyYXRlZ2llcy5cbiAgICogQHBhcmFtIHJlbmRlckJhY2tlbmQgLSBUaGUgcmVuZGVyIGJhY2tlbmQgdG8gdXNlIChXZWJHUFUgb3IgV2ViR0wpXG4gICAqL1xuICBzdGF0aWMgY29tbW9uXyRsb2FkKHsgcmVuZGVyQmFja2VuZCwgZW5naW5lIH06IHsgcmVuZGVyQmFja2VuZDogUmVuZGVyQmFja2VuZEVudW07IGVuZ2luZTogRW5naW5lIH0pIHtcbiAgICBjb25zdCBtb2R1bGVNYW5hZ2VyID0gTW9kdWxlTWFuYWdlci5nZXRJbnN0YW5jZSgpO1xuICAgIGNvbnN0IGVuZ2luZVVpZCA9IGVuZ2luZS5vYmplY3RVSUQ7XG5cbiAgICAvLyBTdHJhdGVneVxuICAgIGlmIChyZW5kZXJCYWNrZW5kID09PSBSZW5kZXJCYWNrZW5kLldlYkdQVSkge1xuICAgICAgY29uc3QgbW9kdWxlTmFtZSA9ICd3ZWJncHUnO1xuICAgICAgY29uc3Qgd2ViZ3B1TW9kdWxlID0gbW9kdWxlTWFuYWdlci5nZXRNb2R1bGUobW9kdWxlTmFtZSkhIGFzIFJuV2ViR3B1O1xuICAgICAgaWYgKCFNZXNoUmVuZGVyZXJDb21wb25lbnQuX19jZ0FwaVJlbmRlcmluZ1N0cmF0ZWd5TWFwLmhhcyhlbmdpbmVVaWQpKSB7XG4gICAgICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2NnQXBpUmVuZGVyaW5nU3RyYXRlZ3lNYXAuc2V0KGVuZ2luZVVpZCwgd2ViZ3B1TW9kdWxlLldlYkdwdVN0cmF0ZWd5QmFzaWMuaW5pdChlbmdpbmUpKTtcbiAgICAgIH1cbiAgICAgIChNZXNoUmVuZGVyZXJDb21wb25lbnQuX19jZ0FwaVJlbmRlcmluZ1N0cmF0ZWd5TWFwLmdldChlbmdpbmVVaWQpIGFzIFdlYkdwdVN0cmF0ZWd5QmFzaWMpLmNvbW1vbl8kbG9hZCgpO1xuICAgIH0gZWxzZSB7XG4gICAgICBjb25zdCBtb2R1bGVOYW1lID0gJ3dlYmdsJztcbiAgICAgIGNvbnN0IHdlYmdsTW9kdWxlID0gbW9kdWxlTWFuYWdlci5nZXRNb2R1bGUobW9kdWxlTmFtZSkhIGFzIFJuV2ViR0w7XG4gICAgICBpZiAoIU1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2NnQXBpUmVuZGVyaW5nU3RyYXRlZ3lNYXAuaGFzKGVuZ2luZVVpZCkpIHtcbiAgICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fY2dBcGlSZW5kZXJpbmdTdHJhdGVneU1hcC5zZXQoXG4gICAgICAgICAgZW5naW5lVWlkLFxuICAgICAgICAgIHdlYmdsTW9kdWxlLmdldFJlbmRlcmluZ1N0cmF0ZWd5KGVuZ2luZSwgcmVuZGVyQmFja2VuZClcbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICAgIChNZXNoUmVuZGVyZXJDb21wb25lbnQuX19jZ0FwaVJlbmRlcmluZ1N0cmF0ZWd5TWFwLmdldChlbmdpbmVVaWQpIGFzIFdlYkdMU3RyYXRlZ3kpLmNvbW1vbl8kbG9hZCgpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBMb2FkcyBhbmQgaW5pdGlhbGl6ZXMgdGhpcyBtZXNoIHJlbmRlcmVyIGNvbXBvbmVudC5cbiAgICogU2V0cyB1cCB0aGUgY29tcG9uZW50IGZvciByZW5kZXJpbmcgYnkgbG9hZGluZyB0aGUgYXNzb2NpYXRlZCBtZXNoLlxuICAgKi9cbiAgJGxvYWQoKSB7XG4gICAgY29uc3QgbWVzaENvbXBvbmVudCA9IHRoaXMuZW50aXR5LnRyeVRvR2V0TWVzaCgpO1xuICAgIGlmIChtZXNoQ29tcG9uZW50Py5tZXNoID09IG51bGwpIHtcbiAgICAgIC8vIE5vdGhpbmcgdG8gbG9hZCB5ZXQuIE1lc2hDb21wb25lbnQuc2V0TWVzaCBtYXJrcyB0aGlzIHJlbmRlcmVyIGFnYWluIHdoZW4gYSBtZXNoIGlzIHNldC5cbiAgICAgIHRoaXMuX19jbGVhclBlbmRpbmdMb2FkKCk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3Qgc3RyYXRlZ3kgPSBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19jZ0FwaVJlbmRlcmluZ1N0cmF0ZWd5TWFwLmdldCh0aGlzLl9fZW5naW5lLm9iamVjdFVJRCk7XG4gICAgaWYgKHN0cmF0ZWd5ID09IG51bGwpIHtcbiAgICAgIC8vIFRoZSBiYWNrZW5kIHN0cmF0ZWd5IGlzIGluaXRpYWxpemVkIGJ5IGNvbW1vbl8kbG9hZC4gS2VlcCB0aGUgcmVuZGVyZXIgcGVuZGluZyBzbyB0aGF0IGFcbiAgICAgIC8vIGxhdGVyIExvYWQgcGFzcyByZXRyaWVzLlxuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IHJlYWR5ID0gc3RyYXRlZ3kuJGxvYWQobWVzaENvbXBvbmVudCk7XG4gICAgaWYgKCFyZWFkeSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICAvLyBUaGUgbWVzaCBpcyBkcmF3YWJsZSBub3cuIEJ1bXAgdGhlIHVwZGF0ZSBjb3VudCBzbyB0aGF0IHJlbmRlciBidW5kbGVzIHJlY29yZGVkIGJlZm9yZSB0aGVcbiAgICAvLyBMb2FkIHN0YWdlICh3aGljaCBvbWl0IHRoaXMgbWVzaCBvciBkcmF3IHRoZSBwcmV2aW91cyBtZXNoKSBhcmUgcmVjb3JkZWQgYWdhaW4uXG4gICAgdGhpcy5fX3VwZGF0ZUNvdW50Kys7XG4gICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fdXBkYXRlQ291bnQrKztcbiAgICB0aGlzLl9fY2xlYXJQZW5kaW5nTG9hZCgpO1xuICAgIHRoaXMubW92ZVN0YWdlVG8oUHJvY2Vzc1N0YWdlLlVua25vd24pO1xuICB9XG5cbiAgLyoqXG4gICAqIFNvcnRzIGFuZCBmaWx0ZXJzIG1lc2ggY29tcG9uZW50cyBmb3IgcmVuZGVyaW5nIGJhc2VkIG9uIGNhbWVyYSBmcnVzdHVtIGFuZCBtYXRlcmlhbCBwcm9wZXJ0aWVzLlxuICAgKiBQZXJmb3JtcyBmcnVzdHVtIGN1bGxpbmcgYW5kIHNvcnRzIHByaW1pdGl2ZXMgYnkgcmVuZGVyIG9yZGVyIGFuZCBkZXB0aC5cbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAgICogQHBhcmFtIHJlbmRlclBhc3MgLSBUaGUgcmVuZGVyIHBhc3MgY29udGFpbmluZyBtZXNoIGNvbXBvbmVudHMgYW5kIHJlbmRlcmluZyBjb250ZXh0XG4gICAqIEByZXR1cm5zIEFycmF5IG9mIHByaW1pdGl2ZSBVSURzIHNvcnRlZCBmb3Igb3B0aW1hbCByZW5kZXJpbmdcbiAgICovXG4gIHN0YXRpYyBzb3J0XyRyZW5kZXIoZW5naW5lOiBFbmdpbmUsIHJlbmRlclBhc3M6IFJlbmRlclBhc3MpOiBDb21wb25lbnRTSURbXSB7XG4gICAgY29uc3Qgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkgPSBlbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgY29uc3QgbXVsdGlEcmF3R3JvdXBWZXJzaW9uID1cbiAgICAgIHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5ICE9IG51bGwgPyB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5nZXRNdWx0aURyYXdSZXBvc2l0b3J5KGVuZ2luZSkudmVyc2lvbiA6IDA7XG4gICAgY29uc3Qgc2NyYXRjaCA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2dldFNvcnRTY3JhdGNoKHJlbmRlclBhc3MpO1xuICAgIGNvbnN0IGlzR3B1Q3VsbGluZ0FjdGl2ZSA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5faXNHcHVDdWxsaW5nQWN0aXZlKGVuZ2luZSwgcmVuZGVyUGFzcyk7XG4gICAgY29uc3QgZHJhd09yZGVyVmVyc2lvbiA9IGVuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuX2RyYXdPcmRlclZlcnNpb247XG4gICAgaWYgKFxuICAgICAgVHJhbnNmb3JtQ29tcG9uZW50LmdldFVwZGF0ZUNvdW50KGVuZ2luZSkgPT09IHJlbmRlclBhc3MuX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgJiZcbiAgICAgIF9nZXRDYW1lcmFDb250cm9sbGVyVXBkYXRlQ291bnQoZW5naW5lKSA9PT0gcmVuZGVyUGFzcy5fbGFzdENhbWVyYUNvbnRyb2xsZXJDb21wb25lbnRzVXBkYXRlQ291bnQgJiZcbiAgICAgIFNjZW5lR3JhcGhDb21wb25lbnQuZ2V0VXBkYXRlQ291bnQoZW5naW5lKSA9PT0gcmVuZGVyUGFzcy5fbGFzdFNjZW5lR3JhcGhDb21wb25lbnRzVXBkYXRlQ291bnQgJiZcbiAgICAgIG11bHRpRHJhd0dyb3VwVmVyc2lvbiA9PT0gcmVuZGVyUGFzcy5fbGFzdE11bHRpRHJhd0dyb3VwVmVyc2lvbiAmJlxuICAgICAgaXNHcHVDdWxsaW5nQWN0aXZlID09PSBzY3JhdGNoLmlzR3B1Q3VsbGluZ0FjdGl2ZSAmJlxuICAgICAgZW5naW5lLmNvbmZpZy5pc0NvbXB1dGVTa2lubmluZ0VuYWJsZWQgPT09IHNjcmF0Y2guaXNDb21wdXRlU2tpbm5pbmdFbmFibGVkICYmXG4gICAgICBkcmF3T3JkZXJWZXJzaW9uID09PSBzY3JhdGNoLmRyYXdPcmRlclZlcnNpb24gJiZcbiAgICAgIHJlbmRlclBhc3MuX2RyYXdTdGF0ZVZlcnNpb24gPT09IHNjcmF0Y2guZHJhd1N0YXRlVmVyc2lvblxuICAgICkge1xuICAgICAgcmV0dXJuIHJlbmRlclBhc3MuX2xhc3RQcmltaXRpdmVVaWRzO1xuICAgIH1cbiAgICBzY3JhdGNoLmlzR3B1Q3VsbGluZ0FjdGl2ZSA9IGlzR3B1Q3VsbGluZ0FjdGl2ZTtcbiAgICAvLyBNZXNoLl9pc0dwdUN1bGxhYmxlIG9mIHRoZSBkZWZvcm1lZCBtZXNoZXMgZGVwZW5kcyBvbiBpdC5cbiAgICBzY3JhdGNoLmlzQ29tcHV0ZVNraW5uaW5nRW5hYmxlZCA9IGVuZ2luZS5jb25maWcuaXNDb21wdXRlU2tpbm5pbmdFbmFibGVkO1xuICAgIC8vIFRoZSBtdWx0aS1kcmF3IHJlb3JkZXIga2VlcHMgdGhlIGRyYXdzIHdob3NlIGRlcHRoIHN0YXRlIGRlcGVuZHMgb24gdGhlIG9yZGVyIGluIHBsYWNlLlxuICAgIHNjcmF0Y2guZHJhd09yZGVyVmVyc2lvbiA9IGRyYXdPcmRlclZlcnNpb247XG4gICAgLy8gQSBjaGFuZ2VkIG1hdGVyaWFsIG92ZXJyaWRlIG9yIGRlcHRoIGZsYWcgb2YgdGhlIHBhc3MgY2hhbmdlcyB3aGF0IGl0IGRyYXdzIHdpdGggd2l0aG91dCBjaGFuZ2luZyB0aGVcbiAgICAvLyBwcmltaXRpdmVzLCBzbyBpdCBjb3VudHMgYXMgYSBjaGFuZ2VkIHJlc3VsdCBiZWxvdzogdGhlIFdlYkdQVSByZW5kZXIgYnVuZGxlcyByZWNvcmRlZCBiZWZvcmUgbXVzdCBub3QgYmVcbiAgICAvLyByZXBsYXllZC5cbiAgICBjb25zdCBpc0RyYXdTdGF0ZUNoYW5nZWQgPSByZW5kZXJQYXNzLl9kcmF3U3RhdGVWZXJzaW9uICE9PSBzY3JhdGNoLmRyYXdTdGF0ZVZlcnNpb247XG4gICAgc2NyYXRjaC5kcmF3U3RhdGVWZXJzaW9uID0gcmVuZGVyUGFzcy5fZHJhd1N0YXRlVmVyc2lvbjtcblxuICAgIC8vIGdldCBDYW1lcmFDb21wb25lbnRcbiAgICBsZXQgY2FtZXJhQ29tcG9uZW50ID0gcmVuZGVyUGFzcy5jYW1lcmFDb21wb25lbnQ7XG4gICAgLy8gSWYgdGhlIHJlbmRlclBhc3MgZG9lc24ndCBoYXZlIGEgY2FtZXJhQ29tcG9uZW50LCB0aGVuIHdlIGdldCBpdCBvZiB0aGUgbWFpbiBjYW1lcmFcbiAgICBpZiAoY2FtZXJhQ29tcG9uZW50ID09IG51bGwpIHtcbiAgICAgIGNhbWVyYUNvbXBvbmVudCA9IGVuZ2luZS5jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudChcbiAgICAgICAgQ2FtZXJhQ29tcG9uZW50LFxuICAgICAgICBDYW1lcmFDb21wb25lbnQuZ2V0Q3VycmVudChlbmdpbmUpXG4gICAgICApIGFzIENhbWVyYUNvbXBvbmVudDtcbiAgICB9XG4gICAgaWYgKGNhbWVyYUNvbXBvbmVudCA9PSBudWxsKSB7XG4gICAgICBjb25zdCBjYW1lcmFDb21wb25lbnRzID0gZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50c1dpdGhUeXBlKENhbWVyYUNvbXBvbmVudCkgYXMgQ2FtZXJhQ29tcG9uZW50W107XG4gICAgICBjYW1lcmFDb21wb25lbnQgPSBjYW1lcmFDb21wb25lbnRzLmZpbmQoYyA9PiBjPy5faXNBbGl2ZSkhO1xuICAgICAgQ2FtZXJhQ29tcG9uZW50LnNldEN1cnJlbnQoZW5naW5lLCBjYW1lcmFDb21wb25lbnQuY29tcG9uZW50U0lEKTtcbiAgICB9XG4gICAgaWYgKHJlbmRlclBhc3MuaXNWclJlbmRlcmluZykge1xuICAgICAgY29uc3Qgd2VieHJTeXN0ZW0gPSBlbmdpbmUuX3dlYlhSU3lzdGVtSWZFbmFibGVkO1xuICAgICAgaWYgKHdlYnhyU3lzdGVtPy5pc1dlYlhSTW9kZSkge1xuICAgICAgICBjYW1lcmFDb21wb25lbnQgPSB3ZWJ4clN5c3RlbS5fZ2V0Q2FtZXJhQ29tcG9uZW50QXQoMCkgYXMgQ2FtZXJhQ29tcG9uZW50O1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIEZydXN0dW1DdWxsaW5nICh3cml0ZXMgaW50byB0aGUgcmV1c2FibGUgcGVyLXJlbmRlci1wYXNzIHNjcmF0Y2ggYXJyYXkpXG4gICAgY29uc3QgcHJpbWl0aXZlcyA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2N1bGxpbmdXaXRoVmlld0ZydXN0dW0oXG4gICAgICBjYW1lcmFDb21wb25lbnQsXG4gICAgICByZW5kZXJQYXNzLl9vcHRpbWl6ZWRNZXNoQ29tcG9uZW50cyxcbiAgICAgIHNjcmF0Y2gucHJpbWl0aXZlcyxcbiAgICAgIHNjcmF0Y2gsXG4gICAgICBpc0dwdUN1bGxpbmdBY3RpdmVcbiAgICApO1xuXG4gICAgLy8gQWZ0ZXIgRnJ1c3R1bSBDdWxsaW5nLCByZW1vdmUgZHVwbGljYXRlZCBQcmltaXRpdmVzXG4gICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fcmVtb3ZlRHVwbGljYXRlZFByaW1pdGl2ZXMocHJpbWl0aXZlcywgc2NyYXRjaCk7XG5cbiAgICAvLyBTb3J0IGJ5IHNvcnRrZXlcbiAgICBpZiAocHJpbWl0aXZlcy5sZW5ndGggPiAxKSB7XG4gICAgICBwcmltaXRpdmVzLnNvcnQoTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fY29tcGFyZVByaW1pdGl2ZXMpO1xuICAgIH1cblxuICAgIGxldCBfbGFzdE9wYXF1ZUluZGV4ID0gcHJpbWl0aXZlcy5sZW5ndGggLSAxO1xuICAgIGxldCBfbGFzdFRyYW5zbHVjZW50SW5kZXggPSBwcmltaXRpdmVzLmxlbmd0aCAtIDE7XG4gICAgbGV0IF9sYXN0QmxlbmRXaXRoWldyaXRlSW5kZXggPSBwcmltaXRpdmVzLmxlbmd0aCAtIDE7XG4gICAgbGV0IF9sYXN0QmxlbmRXaXRob3V0WldyaXRlSW5kZXggPSBwcmltaXRpdmVzLmxlbmd0aCAtIDE7XG5cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHByaW1pdGl2ZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IHByaW1pdGl2ZXNbaV07XG4gICAgICBjb25zdCB0cmFuc2x1Y2VuY3kgPSBpc1RyYW5zbHVjZW50KHByaW1pdGl2ZSk7XG4gICAgICBpZiAodHJhbnNsdWNlbmN5KSB7XG4gICAgICAgIF9sYXN0T3BhcXVlSW5kZXggPSBpIC0gMTtcbiAgICAgICAgYnJlYWs7XG4gICAgICB9XG4gICAgICBjb25zdCBibGVuZFdpdGhaV3JpdGUgPSBpc0JsZW5kV2l0aFpXcml0ZShwcmltaXRpdmUpO1xuICAgICAgaWYgKGJsZW5kV2l0aFpXcml0ZSkge1xuICAgICAgICBfbGFzdE9wYXF1ZUluZGV4ID0gaSAtIDE7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgICAgY29uc3QgYmxlbmRXaXRob3V0WldyaXRlID0gaXNCbGVuZFdpdGhvdXRaV3JpdGUocHJpbWl0aXZlKTtcbiAgICAgIGlmIChibGVuZFdpdGhvdXRaV3JpdGUpIHtcbiAgICAgICAgX2xhc3RPcGFxdWVJbmRleCA9IGkgLSAxO1xuICAgICAgICBicmVhaztcbiAgICAgIH1cbiAgICB9XG5cbiAgICBmb3IgKGxldCBpID0gX2xhc3RPcGFxdWVJbmRleCArIDE7IGkgPCBwcmltaXRpdmVzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBwcmltaXRpdmUgPSBwcmltaXRpdmVzW2ldO1xuICAgICAgY29uc3QgYmxlbmRXaXRoWldyaXRlID0gaXNCbGVuZFdpdGhaV3JpdGUocHJpbWl0aXZlKTtcbiAgICAgIGlmIChibGVuZFdpdGhaV3JpdGUpIHtcbiAgICAgICAgX2xhc3RUcmFuc2x1Y2VudEluZGV4ID0gaSAtIDE7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgICAgY29uc3QgYmxlbmRXaXRob3V0WldyaXRlID0gaXNCbGVuZFdpdGhvdXRaV3JpdGUocHJpbWl0aXZlKTtcbiAgICAgIGlmIChibGVuZFdpdGhvdXRaV3JpdGUpIHtcbiAgICAgICAgX2xhc3RUcmFuc2x1Y2VudEluZGV4ID0gaSAtIDE7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgIH1cblxuICAgIGZvciAobGV0IGkgPSBfbGFzdFRyYW5zbHVjZW50SW5kZXggKyAxOyBpIDwgcHJpbWl0aXZlcy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgcHJpbWl0aXZlID0gcHJpbWl0aXZlc1tpXTtcbiAgICAgIGNvbnN0IGJsZW5kV2l0aG91dFpXcml0ZSA9IGlzQmxlbmRXaXRob3V0WldyaXRlKHByaW1pdGl2ZSk7XG4gICAgICBpZiAoYmxlbmRXaXRob3V0WldyaXRlKSB7XG4gICAgICAgIF9sYXN0QmxlbmRXaXRoWldyaXRlSW5kZXggPSBpIC0gMTtcbiAgICAgICAgYnJlYWs7XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gUmVvcmRlciB0aGUgb3BhcXVlIHJhbmdlIGJ5IGVmZmVjdGl2ZSBtYXRlcmlhbCAoYW5kIG11bHRpLWRyYXcgZ3JvdXApIHNvIHRoYXRcbiAgICAvLyBjb25zZWN1dGl2ZSBkcmF3cyBzaGFyZSB0aGVpciBHUFUgc3RhdGUgYW5kIGNhbiBiZSBtZXJnZWQgYnkgV0VCR0xfbXVsdGlfZHJhdy5cbiAgICAvLyBEcmF3cyB0aGF0IHdyaXRlIGRlcHRoIGFuZCBjb21wYXJlIHdpdGggbGVzcyAvIGxlc3MtZXF1YWwgZ2l2ZSB0aGUgc2FtZSByZXN1bHQgaW4gYW55XG4gICAgLy8gb3JkZXIsIHNvIG9ubHkgdGhleSBtb3ZlOiBhIGRyYXcgd2hvc2UgZGVwdGggc3RhdGUgZGVwZW5kcyBvbiB0aGUgb3JkZXIgKGFub3RoZXIgZGVwdGhcbiAgICAvLyBjb21wYXJlLCBvciBubyBkZXB0aCB3cml0ZSkgc3BsaXRzIHRoZSByYW5nZSwgYW5kIGVhY2ggZHJhdyBzdGF5cyBpbiBpdHMgc2VnbWVudC5cbiAgICAvLyBUcmFuc2x1Y2VudC9ibGVuZCBidWNrZXRzIGtlZXAgdGhlaXIgZGlzdGFuY2Ugb3JkZXIuXG4gICAgaWYgKFxuICAgICAgX2xhc3RPcGFxdWVJbmRleCA+IDAgJiZcbiAgICAgIGVuZ2luZS5jb25maWcuaXNNdWx0aURyYXdFbmFibGVkICYmXG4gICAgICBSZW5kZXJCYWNrZW5kLmlzV2ViR0wyQmFja2VuZChlbmdpbmUuZW5naW5lU3RhdGUuY3VycmVudFJlbmRlckJhY2tlbmQpXG4gICAgKSB7XG4gICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19yZW9yZGVyT3BhcXVlRm9yTXVsdGlEcmF3KHByaW1pdGl2ZXMsIF9sYXN0T3BhcXVlSW5kZXggKyAxLCBzY3JhdGNoLCByZW5kZXJQYXNzKTtcbiAgICB9XG5cbiAgICBjb25zdCBwcmltaXRpdmVVaWRzID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fY3JlYXRlUHJpbWl0aXZlVWlkcyhwcmltaXRpdmVzKTtcblxuICAgIC8vIENoZWNrIGlmIGEgcHJpbWl0aXZlIG9yIHRoZSBvcmRlciBvZiB0aGUgcHJpbWl0aXZlcyBoYXMgY2hhbmdlZDogdGhlIFdlYkdQVSByZW5kZXIgYnVuZGxlcyBtdXN0IHRoZW4gYmVcbiAgICAvLyByZS1yZWNvcmRlZC4gVGhlIGN1bGxpbmcgY2FuIGFsc28gcmVwbGFjZSBhbiBvcGFxdWUgcHJpbWl0aXZlIHdpdGggYW5vdGhlciBvbmUgd2hpbGUgdGhlIGNvdW50cyBzdGF5IHRoZSBzYW1lLlxuICAgIC8vIFRoZSBvcGFxdWUgYW5kIHRoZSBibGVuZCBwYXJ0IGFyZSByZWNvcmRlZCBpbnRvIHNlcGFyYXRlIGJ1bmRsZXMsIHNvIHRoZXkgYXJlIGNvbXBhcmVkIHNlcGFyYXRlbHkuIFRoZSBibGVuZFxuICAgIC8vIHBhcnQgaXMgY29tcGFyZWQgYnkgaXRzIG93biBwb3NpdGlvbnM6IGl0IGlzIHRoZSBzYW1lIHdoZW4gb25seSB0aGUgbnVtYmVyIG9mIHRoZSBkcmF3cyBiZWZvcmUgaXQgY2hhbmdlZC5cbiAgICBjb25zdCBsYXN0UHJpbWl0aXZlVWlkcyA9IHJlbmRlclBhc3MuX2xhc3RQcmltaXRpdmVVaWRzO1xuICAgIGNvbnN0IGlzRmlyc3RTb3J0ID0gbGFzdFByaW1pdGl2ZVVpZHMubGVuZ3RoID09PSAwO1xuICAgIGNvbnN0IG9wYXF1ZVBhcnRDb3VudCA9IF9sYXN0VHJhbnNsdWNlbnRJbmRleCArIDE7XG4gICAgY29uc3QgbGFzdE9wYXF1ZVBhcnRDb3VudCA9IHJlbmRlclBhc3MuX2xhc3RUcmFuc2x1Y2VudEluZGV4ICsgMTtcbiAgICBjb25zdCBpc09wYXF1ZVBhcnRDaGFuZ2VkID1cbiAgICAgIGlzRHJhd1N0YXRlQ2hhbmdlZCB8fFxuICAgICAgaXNGaXJzdFNvcnQgfHxcbiAgICAgIF9sYXN0T3BhcXVlSW5kZXggIT09IHJlbmRlclBhc3MuX2xhc3RPcGFxdWVJbmRleCB8fFxuICAgICAgb3BhcXVlUGFydENvdW50ICE9PSBsYXN0T3BhcXVlUGFydENvdW50IHx8XG4gICAgICAhX2lzU2FtZVVpZFJhbmdlKHByaW1pdGl2ZVVpZHMsIDAsIGxhc3RQcmltaXRpdmVVaWRzLCAwLCBvcGFxdWVQYXJ0Q291bnQpO1xuICAgIGNvbnN0IGJsZW5kUGFydENvdW50ID0gcHJpbWl0aXZlcy5sZW5ndGggLSBvcGFxdWVQYXJ0Q291bnQ7XG4gICAgY29uc3QgaXNCbGVuZFBhcnRDaGFuZ2VkID1cbiAgICAgIGlzRHJhd1N0YXRlQ2hhbmdlZCB8fFxuICAgICAgaXNGaXJzdFNvcnQgfHxcbiAgICAgIGJsZW5kUGFydENvdW50ICE9PSByZW5kZXJQYXNzLl9sYXN0QmxlbmRXaXRob3V0WldyaXRlSW5kZXggKyAxIC0gbGFzdE9wYXF1ZVBhcnRDb3VudCB8fFxuICAgICAgX2xhc3RCbGVuZFdpdGhaV3JpdGVJbmRleCAtIF9sYXN0VHJhbnNsdWNlbnRJbmRleCAhPT1cbiAgICAgICAgcmVuZGVyUGFzcy5fbGFzdEJsZW5kV2l0aFpXcml0ZUluZGV4IC0gcmVuZGVyUGFzcy5fbGFzdFRyYW5zbHVjZW50SW5kZXggfHxcbiAgICAgICFfaXNTYW1lVWlkUmFuZ2UocHJpbWl0aXZlVWlkcywgb3BhcXVlUGFydENvdW50LCBsYXN0UHJpbWl0aXZlVWlkcywgbGFzdE9wYXF1ZVBhcnRDb3VudCwgYmxlbmRQYXJ0Q291bnQpO1xuICAgIHJlbmRlclBhc3MuX2lzT3BhcXVlUGFydENoYW5nZWQgPSBpc09wYXF1ZVBhcnRDaGFuZ2VkO1xuICAgIHJlbmRlclBhc3MuX2lzQmxlbmRQYXJ0Q2hhbmdlZCA9IGlzQmxlbmRQYXJ0Q2hhbmdlZDtcblxuICAgIHJlbmRlclBhc3MuX2xhc3RPcGFxdWVJbmRleCA9IF9sYXN0T3BhcXVlSW5kZXg7XG4gICAgcmVuZGVyUGFzcy5fbGFzdFRyYW5zbHVjZW50SW5kZXggPSBfbGFzdFRyYW5zbHVjZW50SW5kZXg7XG4gICAgcmVuZGVyUGFzcy5fbGFzdEJsZW5kV2l0aFpXcml0ZUluZGV4ID0gX2xhc3RCbGVuZFdpdGhaV3JpdGVJbmRleDtcbiAgICByZW5kZXJQYXNzLl9sYXN0QmxlbmRXaXRob3V0WldyaXRlSW5kZXggPSBfbGFzdEJsZW5kV2l0aG91dFpXcml0ZUluZGV4O1xuICAgIHJlbmRlclBhc3MuX2xhc3RQcmltaXRpdmVVaWRzID0gcHJpbWl0aXZlVWlkcztcbiAgICAvLyBUaGUgc2NyYXRjaCBhcnJheSBpcyBvbmx5IHJlZmlsbGVkIGJ5IHRoZSBuZXh0IHNvcnQsIHdoaWNoIGFsc28gcmVwbGFjZXNcbiAgICAvLyBgX2xhc3RQcmltaXRpdmVVaWRzYCwgc28gdGhlIHBhaXIgc3RheXMgY29uc2lzdGVudCBmb3IgdGhlIHJlbmRlciBzdHJhdGVnaWVzLlxuICAgIHJlbmRlclBhc3MuX2xhc3RQcmltaXRpdmVzID0gcHJpbWl0aXZlcztcblxuICAgIHJlbmRlclBhc3MuX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgPSBUcmFuc2Zvcm1Db21wb25lbnQuZ2V0VXBkYXRlQ291bnQoZW5naW5lKTtcbiAgICByZW5kZXJQYXNzLl9sYXN0Q2FtZXJhQ29udHJvbGxlckNvbXBvbmVudHNVcGRhdGVDb3VudCA9IF9nZXRDYW1lcmFDb250cm9sbGVyVXBkYXRlQ291bnQoZW5naW5lKTtcbiAgICByZW5kZXJQYXNzLl9sYXN0U2NlbmVHcmFwaENvbXBvbmVudHNVcGRhdGVDb3VudCA9IFNjZW5lR3JhcGhDb21wb25lbnQuZ2V0VXBkYXRlQ291bnQoZW5naW5lKTtcbiAgICByZW5kZXJQYXNzLl9sYXN0TXVsdGlEcmF3R3JvdXBWZXJzaW9uID0gbXVsdGlEcmF3R3JvdXBWZXJzaW9uO1xuICAgIGlmIChpc09wYXF1ZVBhcnRDaGFuZ2VkIHx8IGlzQmxlbmRQYXJ0Q2hhbmdlZCkge1xuICAgICAgcmVuZGVyUGFzcy5fcmVuZGVyZWRTb21ldGhpbmdCZWZvcmUgPSB0cnVlO1xuICAgIH1cblxuICAgIHJldHVybiBwcmltaXRpdmVVaWRzO1xuICB9XG5cbiAgLyoqXG4gICAqIFBlcmZvcm1zIGZydXN0dW0gY3VsbGluZyBvbiBtZXNoIGNvbXBvbmVudHMgdXNpbmcgdGhlIGNhbWVyYSdzIHZpZXcgZnJ1c3R1bS5cbiAgICogRmlsdGVycyBvdXQgbWVzaCBjb21wb25lbnRzIHRoYXQgYXJlIG5vdCB2aXNpYmxlIGZyb20gdGhlIGNhbWVyYSdzIHBlcnNwZWN0aXZlLlxuICAgKiBAcGFyYW0gY2FtZXJhQ29tcG9uZW50IC0gVGhlIGNhbWVyYSBjb21wb25lbnQgdXNlZCBmb3IgZnJ1c3R1bSBjdWxsaW5nXG4gICAqIEBwYXJhbSBtZXNoQ29tcG9uZW50cyAtIEFycmF5IG9mIG1lc2ggY29tcG9uZW50cyB0byBiZSBjdWxsZWRcbiAgICogQHBhcmFtIG91dFByaW1pdGl2ZXMgLSBSZXVzYWJsZSBvdXRwdXQgYXJyYXkuIEl0IGlzIGNsZWFyZWQgYW5kIGZpbGxlZCB3aXRoIHRoZSBwcmltaXRpdmVzIHRoYXQgcGFzc2VkIGN1bGxpbmdcbiAgICogQHBhcmFtIHNjcmF0Y2ggLSBUaGUgc2NyYXRjaCBvZiB0aGUgcmVuZGVyIHBhc3MuIFRoZSBlbnRpdGllcyBjdWxsZWQgaW4gdGhpcyBwYXNzIGFyZSBzdGFtcGVkIGludG8gaXRcbiAgICogICAgICAgICAgICAgICAgICBzbyB0aGF0IGluc3RhbmNlZCBkcmF3IGNhbGxzIGNhbiBza2lwIHRoZWlyIGluc3RhbmNlc1xuICAgKiBAcGFyYW0gaXNHcHVDdWxsaW5nQWN0aXZlIC0gV2hldGhlciB0aGUgcmVuZGVyIHBhc3MgY3VsbHMgb24gdGhlIEdQVSAoc2VlIGBfaXNHcHVDdWxsaW5nQWN0aXZlYCkuIFRoZSBwcmltaXRpdmVzXG4gICAqICAgICAgICAgICAgICAgICAgb2YgdGhlIG1lc2hlcyBjdWxsZWQgb24gdGhlIEdQVSBhcmUga2VwdCByZWdhcmRsZXNzIG9mIHRoZWlyIHZpc2liaWxpdHksIHNvIHRoYXQgdGhlIHJlbmRlclxuICAgKiAgICAgICAgICAgICAgICAgIGxpc3QgKGFuZCB0aGUgV2ViR1BVIHJlbmRlciBidW5kbGVzKSBkb2VzIG5vdCBjaGFuZ2Ugd2hlbiB0aGUgY2FtZXJhIG1vdmVzXG4gICAqIEByZXR1cm5zIFRoZSBgb3V0UHJpbWl0aXZlc2AgYXJyYXkgKHNhbWUgcmVmZXJlbmNlKSBmb3IgY29udmVuaWVuY2VcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fY3VsbGluZ1dpdGhWaWV3RnJ1c3R1bShcbiAgICBjYW1lcmFDb21wb25lbnQ6IENhbWVyYUNvbXBvbmVudCxcbiAgICBtZXNoQ29tcG9uZW50czogTWVzaENvbXBvbmVudFtdLFxuICAgIG91dFByaW1pdGl2ZXM6IFByaW1pdGl2ZVtdLFxuICAgIHNjcmF0Y2g6IE1lc2hSZW5kZXJlclNvcnRTY3JhdGNoLFxuICAgIGlzR3B1Q3VsbGluZ0FjdGl2ZTogYm9vbGVhblxuICApOiBQcmltaXRpdmVbXSB7XG4gICAgb3V0UHJpbWl0aXZlcy5sZW5ndGggPSAwO1xuXG4gICAgbGV0IGN1bGxUaWNrID0gc2NyYXRjaC5jdWxsVGljayArIDE7XG4gICAgaWYgKGN1bGxUaWNrID09PSAweGZmZmZmZmZmKSB7XG4gICAgICAvLyBXcmFwIGFyb3VuZDogY2xlYXIgdGhlIHN0YW1wcyBzbyB0aGF0IG9sZCB2YWx1ZXMgY2Fubm90IGJlIG1pc3Rha2VuIGZvciB0aGUgY3VycmVudCB0aWNrLlxuICAgICAgc2NyYXRjaC5jdWxsZWRFbnRpdHlTdGFtcC5maWxsKDApO1xuICAgICAgc2NyYXRjaC5oYW5kbGVkRW50aXR5U3RhbXAuZmlsbCgwKTtcbiAgICAgIHNjcmF0Y2gubWVzaEN1bGxUaWNrID0gbmV3IFdlYWtNYXAoKTtcbiAgICAgIHNjcmF0Y2gubWVzaEFwcGVuZFRpY2sgPSBuZXcgV2Vha01hcCgpO1xuICAgICAgY3VsbFRpY2sgPSAxO1xuICAgIH1cbiAgICBzY3JhdGNoLmN1bGxUaWNrID0gY3VsbFRpY2s7XG4gICAgc2NyYXRjaC5jdWxsZWRFbnRpdHlDb3VudCA9IDA7XG4gICAgY29uc3QgY3VsbGVkSW5zdGFuY2VkTWVzaENvbXBvbmVudHMgPSBzY3JhdGNoLmN1bGxlZEluc3RhbmNlZE1lc2hDb21wb25lbnRzO1xuICAgIGN1bGxlZEluc3RhbmNlZE1lc2hDb21wb25lbnRzLmxlbmd0aCA9IDA7XG4gICAgc2NyYXRjaC5jdWxsaW5nSWQgPSArK01lc2hSZW5kZXJlckNvbXBvbmVudC5fX2N1bGxpbmdJZENvdW50ZXI7XG5cbiAgICAvLyBBIHNpbmdsZSBwYXNzIG92ZXIgdGhlIG1lc2ggY29tcG9uZW50czogY3VsbCwgdXBkYXRlIHZpc2liaWxpdHkgZmxhZ3MgYW5kXG4gICAgLy8gY29sbGVjdCBwcmltaXRpdmVzLiBUaGUgcHJldmlvdXMgaW1wbGVtZW50YXRpb24gYWxsb2NhdGVkIGEgZmlsdGVyZWQgYXJyYXlcbiAgICAvLyBhbmQgYW4gaW5uZXIgY2xvc3VyZSBwZXIgY2FsbC5cbiAgICBjb25zdCBpc0ZydXN0dW1DdWxsaW5nRW5hYmxlZCA9IGNhbWVyYUNvbXBvbmVudCAhPSBudWxsICYmIE1lc2hSZW5kZXJlckNvbXBvbmVudC5faXNGcnVzdHVtQ3VsbGluZ0VuYWJsZWQ7XG4gICAgbGV0IGZydXN0dW06IENhbWVyYUNvbXBvbmVudFsnZnJ1c3R1bSddIHwgdW5kZWZpbmVkO1xuICAgIGlmIChpc0ZydXN0dW1DdWxsaW5nRW5hYmxlZCkge1xuICAgICAgY2FtZXJhQ29tcG9uZW50LnVwZGF0ZUZydXN0dW0oKTtcbiAgICAgIGZydXN0dW0gPSBjYW1lcmFDb21wb25lbnQuZnJ1c3R1bTtcbiAgICB9XG5cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IG1lc2hDb21wb25lbnRzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBtZXNoQ29tcG9uZW50ID0gbWVzaENvbXBvbmVudHNbaV07XG4gICAgICBpZiAoIW1lc2hDb21wb25lbnQuX2lzQWxpdmUpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICAvLyBBIHJlbmRlciBwYXNzIGtlZXBzIGl0cyBtZXNoIGNvbXBvbmVudHMgdW50aWwgaXQgaXMgcmVidWlsdCwgc28gdGhlIGVudGl0eSBvZiBhIGNvbXBvbmVudCBjYW5cbiAgICAgIC8vIGFscmVhZHkgYmUgZ29uZSBmcm9tIHRoZSBFbnRpdHlSZXBvc2l0b3J5IHdoZW4gYSBnaXptbyBlbnRpdHkgaXMgZGVsZXRlZC5cbiAgICAgIGNvbnN0IGVudGl0eSA9IG1lc2hDb21wb25lbnQuZW50aXR5O1xuICAgICAgaWYgKGVudGl0eSA9PSBudWxsKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3Qgc2NlbmVHcmFwaCA9IGVudGl0eS5nZXRTY2VuZUdyYXBoKCk7XG4gICAgICBzY3JhdGNoLmhhbmRsZWRFbnRpdHlTdGFtcCA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX3N0YW1wRW50aXR5KFxuICAgICAgICBzY3JhdGNoLmhhbmRsZWRFbnRpdHlTdGFtcCxcbiAgICAgICAgbWVzaENvbXBvbmVudC5lbnRpdHlVSUQsXG4gICAgICAgIGN1bGxUaWNrXG4gICAgICApO1xuICAgICAgaWYgKGlzR3B1Q3VsbGluZ0FjdGl2ZSAmJiBtZXNoQ29tcG9uZW50Lm1lc2g/Ll9pc0dwdUN1bGxhYmxlID09PSB0cnVlKSB7XG4gICAgICAgIC8vIEN1bGxlZCBwZXIgaW5zdGFuY2Ugb24gdGhlIEdQVSwgaW5jbHVkaW5nIHRoZSB2aXNpYmlsaXR5IGZsYWcgKFdlYkdwdUdwdUN1bGxpbmcpLlxuICAgICAgICBzY2VuZUdyYXBoLl9pc0N1bGxlZCA9IGZhbHNlO1xuICAgICAgICBjb25zdCBza2VsZXRhbCA9IG1lc2hDb21wb25lbnQuZW50aXR5LnRyeVRvR2V0U2tlbGV0YWwoKTtcbiAgICAgICAgaWYgKHNrZWxldGFsICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgICAvLyBUaGUgam9pbnRzIG9mIGEgc2tlbGV0b24gb3V0c2lkZSBvZiB0aGUgdmlldyBhcmUgbm90IHVwZGF0ZWQgKFNrZWxldGFsQ29tcG9uZW50LiRsb2dpYykuIFRoaXMga2VlcHMgdGhlXG4gICAgICAgICAgLy8gYXBwcm94aW1hdGUgdGVzdCBvZiB0aGUgQ1BVIGN1bGxpbmcgZm9yIGl0OyB0aGUgR1BVIGN1bGxpbmcgZGVjaWRlcyBmcm9tIHRoZSBkZWZvcm1lZCBib3VuZGluZyBib3ggd2hldGhlclxuICAgICAgICAgIC8vIHRoZSBtZXNoIGlzIGRyYXduLlxuICAgICAgICAgIGxldCB2aXNpYmxlID0gc2NlbmVHcmFwaC5pc1Zpc2libGU7XG4gICAgICAgICAgaWYgKHZpc2libGUgJiYgZnJ1c3R1bSAhPSBudWxsICYmIG1lc2hDb21wb25lbnQuZW50aXR5LmdldFRhZ1ZhbHVlKCd0eXBlJykgIT09ICdiYWNrZ3JvdW5kLWFzc2V0cycpIHtcbiAgICAgICAgICAgIHZpc2libGUgPSBmcnVzdHVtLmN1bGxpbmcobWVzaENvbXBvbmVudCk7XG4gICAgICAgICAgfVxuICAgICAgICAgIHNrZWxldGFsLl9pc0N1bGxlZCA9ICF2aXNpYmxlO1xuICAgICAgICB9XG4gICAgICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2FwcGVuZFByaW1pdGl2ZXNPZk1lc2hDb21wb25lbnQobWVzaENvbXBvbmVudCwgY2FtZXJhQ29tcG9uZW50LCBvdXRQcmltaXRpdmVzKTtcbiAgICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fbWFya01lc2hBcHBlbmRlZChtZXNoQ29tcG9uZW50LCBzY3JhdGNoLCBjdWxsVGljayk7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgaWYgKCFzY2VuZUdyYXBoLmlzVmlzaWJsZSkge1xuICAgICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19zdGFtcEN1bGxlZEVudGl0eShzY3JhdGNoLCBtZXNoQ29tcG9uZW50LmVudGl0eVVJRCwgY3VsbFRpY2spO1xuICAgICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19kZWZlckN1bGxlZEluc3RhbmNlZE1lc2gobWVzaENvbXBvbmVudCwgc2NyYXRjaCk7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuXG4gICAgICBpZiAoZnJ1c3R1bSAhPSBudWxsKSB7XG4gICAgICAgIGNvbnN0IGlzQmFja2dyb3VuZEFzc2V0ID0gbWVzaENvbXBvbmVudC5lbnRpdHkuZ2V0VGFnVmFsdWUoJ3R5cGUnKSA9PT0gJ2JhY2tncm91bmQtYXNzZXRzJztcbiAgICAgICAgY29uc3QgdmlzaWJsZSA9IGlzQmFja2dyb3VuZEFzc2V0ID8gdHJ1ZSA6IGZydXN0dW0uY3VsbGluZyhtZXNoQ29tcG9uZW50KTtcbiAgICAgICAgc2NlbmVHcmFwaC5faXNDdWxsZWQgPSAhdmlzaWJsZTtcbiAgICAgICAgY29uc3Qgc2tlbGV0YWwgPSBtZXNoQ29tcG9uZW50LmVudGl0eS50cnlUb0dldFNrZWxldGFsKCk7XG4gICAgICAgIGlmIChza2VsZXRhbCAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgICAgc2tlbGV0YWwuX2lzQ3VsbGVkID0gIXZpc2libGU7XG4gICAgICAgIH1cbiAgICAgICAgaWYgKCF2aXNpYmxlKSB7XG4gICAgICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fc3RhbXBDdWxsZWRFbnRpdHkoc2NyYXRjaCwgbWVzaENvbXBvbmVudC5lbnRpdHlVSUQsIGN1bGxUaWNrKTtcbiAgICAgICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19kZWZlckN1bGxlZEluc3RhbmNlZE1lc2gobWVzaENvbXBvbmVudCwgc2NyYXRjaCk7XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fYXBwZW5kUHJpbWl0aXZlc09mTWVzaENvbXBvbmVudChtZXNoQ29tcG9uZW50LCBjYW1lcmFDb21wb25lbnQsIG91dFByaW1pdGl2ZXMpO1xuICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fbWFya01lc2hBcHBlbmRlZChtZXNoQ29tcG9uZW50LCBzY3JhdGNoLCBjdWxsVGljayk7XG4gICAgfVxuXG4gICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fY3VsbFNpYmxpbmdJbnN0YW5jZXMobWVzaENvbXBvbmVudHMsIGZydXN0dW0sIHNjcmF0Y2gsIGN1bGxUaWNrLCBpc0dwdUN1bGxpbmdBY3RpdmUpO1xuICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2FwcGVuZFByaW1pdGl2ZXNPZkN1bGxlZEluc3RhbmNlZE1lc2hlcyhjYW1lcmFDb21wb25lbnQsIG91dFByaW1pdGl2ZXMsIHNjcmF0Y2gsIGN1bGxUaWNrKTtcblxuICAgIHJldHVybiBvdXRQcmltaXRpdmVzO1xuICB9XG5cbiAgLyoqXG4gICAqIEN1bGxzIHRoZSBpbnN0YW5jZXMgdGhhdCBzaGFyZSBhIG1lc2ggd2l0aCB0aGUgbWVzaCBjb21wb25lbnRzIG9mIHRoZSByZW5kZXIgcGFzcyBidXQgYXJlIG5vdFxuICAgKiByZWdpc3RlcmVkIGluIHRoZSByZW5kZXIgcGFzcyB0aGVtc2VsdmVzLlxuICAgKlxuICAgKiBJbnN0YW5jZWQgZHJhdyBjYWxscyByZW5kZXIgZXZlcnkgZW50aXR5IHNoYXJpbmcgYSBtZXNoLiBGb3IgZXhhbXBsZSwgdGhlIFZSTSBvdXRsaW5lIHBhc3Mgb25seSBob2xkc1xuICAgKiB0aGUgb3JpZ2luYWwgbW9kZWwsIHdoaWxlIGl0cyBzaGFsbG93IGNvcGllcyBhcmUgZHJhd24gdGhyb3VnaCBpbnN0YW5jaW5nLiBTdWNoIHNpYmxpbmcgaW5zdGFuY2VzIGFyZVxuICAgKiBjdWxsZWQgd2l0aCB0aGUgY2FtZXJhIG9mIHRoaXMgcmVuZGVyIHBhc3MgYXMgd2VsbCwgb25jZSBwZXIgbWVzaC4gVGhlaXIgdmlzaWJpbGl0eSBmbGFncyBhcmUgbGVmdFxuICAgKiB1bnRvdWNoZWQgYmVjYXVzZSB0aGV5IGJlbG9uZyB0byB0aGUgcmVuZGVyIHBhc3NlcyB0aGUgZW50aXRpZXMgYXJlIHJlZ2lzdGVyZWQgaW4uXG4gICAqXG4gICAqIFRoZSBtZXNoZXMgY3VsbGVkIG9uIHRoZSBHUFUgKGBpc0dwdUN1bGxpbmdBY3RpdmVgIGFuZCBgTWVzaC5faXNHcHVDdWxsYWJsZWApIGFyZSBza2lwcGVkOiB0aGVpciBpbnN0YW5jZXMsXG4gICAqIHNpYmxpbmdzIGluY2x1ZGVkLCBhcmUgY3VsbGVkIHBlciBpbnN0YW5jZSBieSB0aGUgY3VsbGluZyBjb21wdXRlIHBhc3MsIHNvIHRlc3RpbmcgdGhlbSBoZXJlIHdvdWxkIG9ubHkgY29zdFxuICAgKiBDUFUgdGltZS5cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fY3VsbFNpYmxpbmdJbnN0YW5jZXMoXG4gICAgbWVzaENvbXBvbmVudHM6IE1lc2hDb21wb25lbnRbXSxcbiAgICBmcnVzdHVtOiBDYW1lcmFDb21wb25lbnRbJ2ZydXN0dW0nXSB8IHVuZGVmaW5lZCxcbiAgICBzY3JhdGNoOiBNZXNoUmVuZGVyZXJTb3J0U2NyYXRjaCxcbiAgICBjdWxsVGljazogbnVtYmVyLFxuICAgIGlzR3B1Q3VsbGluZ0FjdGl2ZTogYm9vbGVhblxuICApIHtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IG1lc2hDb21wb25lbnRzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBtZXNoQ29tcG9uZW50ID0gbWVzaENvbXBvbmVudHNbaV07XG4gICAgICBpZiAoIW1lc2hDb21wb25lbnQuX2lzQWxpdmUpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBtZXNoID0gbWVzaENvbXBvbmVudC5tZXNoO1xuICAgICAgaWYgKG1lc2ggPT09IHVuZGVmaW5lZCkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGlmIChpc0dwdUN1bGxpbmdBY3RpdmUgJiYgbWVzaC5faXNHcHVDdWxsYWJsZSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IHNpYmxpbmdzID0gbWVzaC5tZXNoRW50aXRpZXNJbm5lcjtcbiAgICAgIGlmIChzaWJsaW5ncy5sZW5ndGggPD0gMSB8fCBzY3JhdGNoLm1lc2hDdWxsVGljay5nZXQobWVzaCkgPT09IGN1bGxUaWNrKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgc2NyYXRjaC5tZXNoQ3VsbFRpY2suc2V0KG1lc2gsIGN1bGxUaWNrKTtcblxuICAgICAgZm9yIChsZXQgaiA9IDA7IGogPCBzaWJsaW5ncy5sZW5ndGg7IGorKykge1xuICAgICAgICBjb25zdCBzaWJsaW5nID0gc2libGluZ3Nbal07XG4gICAgICAgIGNvbnN0IGVudGl0eVVJRCA9IHNpYmxpbmcuZW50aXR5VUlEO1xuICAgICAgICBpZiAoZW50aXR5VUlEIDwgc2NyYXRjaC5oYW5kbGVkRW50aXR5U3RhbXAubGVuZ3RoICYmIHNjcmF0Y2guaGFuZGxlZEVudGl0eVN0YW1wW2VudGl0eVVJRF0gPT09IGN1bGxUaWNrKSB7XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cbiAgICAgICAgbGV0IHZpc2libGUgPSBzaWJsaW5nLmdldFNjZW5lR3JhcGgoKS5pc1Zpc2libGU7XG4gICAgICAgIGlmICh2aXNpYmxlICYmIGZydXN0dW0gIT0gbnVsbCAmJiBzaWJsaW5nLmdldFRhZ1ZhbHVlKCd0eXBlJykgIT09ICdiYWNrZ3JvdW5kLWFzc2V0cycpIHtcbiAgICAgICAgICB2aXNpYmxlID0gZnJ1c3R1bS5jdWxsaW5nKHNpYmxpbmcuZ2V0TWVzaCgpKTtcbiAgICAgICAgfVxuICAgICAgICBpZiAoIXZpc2libGUpIHtcbiAgICAgICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19zdGFtcEN1bGxlZEVudGl0eShzY3JhdGNoLCBlbnRpdHlVSUQsIGN1bGxUaWNrKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBSZW1lbWJlcnMgYSBjdWxsZWQgbWVzaCBjb21wb25lbnQgd2hvc2UgbWVzaCBpcyBzaGFyZWQgYnkgb3RoZXIgaW5zdGFuY2VzOiBhbiBpbnN0YW5jZWQgZHJhdyBjYWxsIHJlbmRlcnNcbiAgICogZXZlcnkgaW5zdGFuY2Ugb2YgdGhlIG1lc2gsIHNvIHRoZSBtZXNoIG11c3Qgc3RpbGwgYmUgZHJhd24gd2hlbiBhbm90aGVyIGluc3RhbmNlIGlzIHZpc2libGUuXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2RlZmVyQ3VsbGVkSW5zdGFuY2VkTWVzaChtZXNoQ29tcG9uZW50OiBNZXNoQ29tcG9uZW50LCBzY3JhdGNoOiBNZXNoUmVuZGVyZXJTb3J0U2NyYXRjaCkge1xuICAgIGNvbnN0IG1lc2ggPSBtZXNoQ29tcG9uZW50Lm1lc2g7XG4gICAgaWYgKG1lc2ggIT09IHVuZGVmaW5lZCAmJiBtZXNoLm1lc2hFbnRpdGllc0lubmVyLmxlbmd0aCA+IDEpIHtcbiAgICAgIHNjcmF0Y2guY3VsbGVkSW5zdGFuY2VkTWVzaENvbXBvbmVudHMucHVzaChtZXNoQ29tcG9uZW50KTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX21hcmtNZXNoQXBwZW5kZWQobWVzaENvbXBvbmVudDogTWVzaENvbXBvbmVudCwgc2NyYXRjaDogTWVzaFJlbmRlcmVyU29ydFNjcmF0Y2gsIGN1bGxUaWNrOiBudW1iZXIpIHtcbiAgICBjb25zdCBtZXNoID0gbWVzaENvbXBvbmVudC5tZXNoO1xuICAgIGlmIChtZXNoICE9PSB1bmRlZmluZWQpIHtcbiAgICAgIHNjcmF0Y2gubWVzaEFwcGVuZFRpY2suc2V0KG1lc2gsIGN1bGxUaWNrKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQXBwZW5kcyB0aGUgcHJpbWl0aXZlcyBvZiB0aGUgaW5zdGFuY2VkIG1lc2hlcyB3aG9zZSByZWdpc3RlcmVkIGluc3RhbmNlcyB3ZXJlIGFsbCBjdWxsZWQgYnV0IHdoaWNoIGhhdmVcbiAgICogYW5vdGhlciBpbnN0YW5jZSB0aGF0IHdhcyBub3QgY3VsbGVkLlxuICAgKlxuICAgKiBUaGUgY3VsbGluZyBpcyBkZWNpZGVkIHBlciBlbnRpdHkgcmVnaXN0ZXJlZCBpbiB0aGUgcmVuZGVyIHBhc3MsIHdoaWxlIGFuIGluc3RhbmNlZCBkcmF3IGNhbGwgcmVuZGVycyBldmVyeVxuICAgKiBlbnRpdHkgc2hhcmluZyB0aGUgbWVzaCAoZS5nLiBhIHRlbXBsYXRlIGVudGl0eSByZWdpc3RlcmVkIGluIHRoZSByZW5kZXIgcGFzcyBhbmQgaXRzIHNoYWxsb3cgY29waWVzKS4gRHJvcHBpbmdcbiAgICogdGhlIG1lc2ggYmVjYXVzZSBpdHMgcmVnaXN0ZXJlZCBlbnRpdHkgaXMgb3V0c2lkZSBvZiB0aGUgdmlldyB3b3VsZCBhbHNvIGRyb3AgaXRzIHZpc2libGUgY29waWVzLiBUaGUgY3VsbGVkXG4gICAqIGVudGl0aWVzIHN0YXkgc3RhbXBlZCBpbiBgY3VsbGVkRW50aXR5U3RhbXBgLCBzbyB0aGUgcGVyLWluc3RhbmNlIGN1bGxpbmcgb2YgdGhlIFdlYkdMIHN0cmF0ZWd5IGRvZXMgbm90IGRyYXdcbiAgICogdGhlbTsgdGhlIFdlYkdQVSBzdHJhdGVneSB3aXRob3V0IEdQVSBjdWxsaW5nIGRyYXdzIGV2ZXJ5IGluc3RhbmNlICh0aGUgaGlkZGVuIG9uZXMgYXJlIGNvbGxhcHNlZCBieSB0aGUgdmVydGV4XG4gICAqIHNoYWRlciBhbmQgdGhlIGN1bGxlZCBvbmVzIGFyZSBvdXRzaWRlIG9mIHRoZSB2aWV3KS5cbiAgICpcbiAgICogTXVzdCBydW4gYWZ0ZXIgYF9fY3VsbFNpYmxpbmdJbnN0YW5jZXNgLCB3aGljaCBzdGFtcHMgdGhlIGN1bGxlZCBpbnN0YW5jZXMgdGhhdCBhcmUgbm90IHJlZ2lzdGVyZWQgaW4gdGhlIHBhc3MuXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2FwcGVuZFByaW1pdGl2ZXNPZkN1bGxlZEluc3RhbmNlZE1lc2hlcyhcbiAgICBjYW1lcmFDb21wb25lbnQ6IENhbWVyYUNvbXBvbmVudCxcbiAgICBvdXRQcmltaXRpdmVzOiBQcmltaXRpdmVbXSxcbiAgICBzY3JhdGNoOiBNZXNoUmVuZGVyZXJTb3J0U2NyYXRjaCxcbiAgICBjdWxsVGljazogbnVtYmVyXG4gICkge1xuICAgIGNvbnN0IG1lc2hDb21wb25lbnRzID0gc2NyYXRjaC5jdWxsZWRJbnN0YW5jZWRNZXNoQ29tcG9uZW50cztcbiAgICBjb25zdCBjdWxsZWRFbnRpdHlTdGFtcCA9IHNjcmF0Y2guY3VsbGVkRW50aXR5U3RhbXA7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBtZXNoQ29tcG9uZW50cy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgbWVzaENvbXBvbmVudCA9IG1lc2hDb21wb25lbnRzW2ldO1xuICAgICAgY29uc3QgbWVzaCA9IG1lc2hDb21wb25lbnQubWVzaDtcbiAgICAgIGlmIChtZXNoID09PSB1bmRlZmluZWQgfHwgc2NyYXRjaC5tZXNoQXBwZW5kVGljay5nZXQobWVzaCkgPT09IGN1bGxUaWNrKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgLy8gRGVjaWRlZCBvbmNlIHBlciBtZXNoLCB3aGV0aGVyIG9yIG5vdCBpdCBpcyBkcmF3bi5cbiAgICAgIHNjcmF0Y2gubWVzaEFwcGVuZFRpY2suc2V0KG1lc2gsIGN1bGxUaWNrKTtcbiAgICAgIGNvbnN0IGluc3RhbmNlcyA9IG1lc2gubWVzaEVudGl0aWVzSW5uZXI7XG4gICAgICBsZXQgaGFzVmlzaWJsZUluc3RhbmNlID0gZmFsc2U7XG4gICAgICBmb3IgKGxldCBqID0gMDsgaiA8IGluc3RhbmNlcy5sZW5ndGg7IGorKykge1xuICAgICAgICBjb25zdCBlbnRpdHlVSUQgPSBpbnN0YW5jZXNbal0uZW50aXR5VUlEO1xuICAgICAgICBpZiAoZW50aXR5VUlEID49IGN1bGxlZEVudGl0eVN0YW1wLmxlbmd0aCB8fCBjdWxsZWRFbnRpdHlTdGFtcFtlbnRpdHlVSURdICE9PSBjdWxsVGljaykge1xuICAgICAgICAgIGhhc1Zpc2libGVJbnN0YW5jZSA9IHRydWU7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGlmIChoYXNWaXNpYmxlSW5zdGFuY2UpIHtcbiAgICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fYXBwZW5kUHJpbWl0aXZlc09mTWVzaENvbXBvbmVudChtZXNoQ29tcG9uZW50LCBjYW1lcmFDb21wb25lbnQsIG91dFByaW1pdGl2ZXMpO1xuICAgICAgfVxuICAgIH1cbiAgICBtZXNoQ29tcG9uZW50cy5sZW5ndGggPSAwO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19zdGFtcEN1bGxlZEVudGl0eShzY3JhdGNoOiBNZXNoUmVuZGVyZXJTb3J0U2NyYXRjaCwgZW50aXR5VUlEOiBFbnRpdHlVSUQsIGN1bGxUaWNrOiBudW1iZXIpIHtcbiAgICBzY3JhdGNoLmN1bGxlZEVudGl0eVN0YW1wID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fc3RhbXBFbnRpdHkoc2NyYXRjaC5jdWxsZWRFbnRpdHlTdGFtcCwgZW50aXR5VUlELCBjdWxsVGljayk7XG4gICAgc2NyYXRjaC5jdWxsZWRFbnRpdHlDb3VudCsrO1xuICB9XG5cbiAgLyoqXG4gICAqIFdyaXRlcyBgY3VsbFRpY2tgIGludG8gYHN0YW1wW2VudGl0eVVJRF1gLCBncm93aW5nIHRoZSBhcnJheSB1cCB0byB0aGUgbGFyZ2VzdCBFbnRpdHlVSUQgc2VlbiBzbyBmYXIuXG4gICAqIEByZXR1cm5zIFRoZSBzdGFtcCBhcnJheSwgd2hpY2ggaXMgYSBuZXcgYXJyYXkgd2hlbiBpdCBoYXMgZ3Jvd25cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fc3RhbXBFbnRpdHkoc3RhbXA6IFVpbnQzMkFycmF5LCBlbnRpdHlVSUQ6IEVudGl0eVVJRCwgY3VsbFRpY2s6IG51bWJlcik6IFVpbnQzMkFycmF5IHtcbiAgICBsZXQgcmVzdWx0ID0gc3RhbXA7XG4gICAgaWYgKGVudGl0eVVJRCA+PSBzdGFtcC5sZW5ndGgpIHtcbiAgICAgIHJlc3VsdCA9IG5ldyBVaW50MzJBcnJheShNYXRoLm1heChlbnRpdHlVSUQgKyAxLCBzdGFtcC5sZW5ndGggKiAyLCA2NCkpO1xuICAgICAgcmVzdWx0LnNldChzdGFtcCk7XG4gICAgfVxuICAgIHJlc3VsdFtlbnRpdHlVSURdID0gY3VsbFRpY2s7XG4gICAgcmV0dXJuIHJlc3VsdDtcbiAgfVxuXG4gIC8qKlxuICAgKiBXaGV0aGVyIHRoZSBtZXNoZXMgb2YgYSByZW5kZXIgcGFzcyBhcmUgZnJ1c3R1bSBjdWxsZWQgb24gdGhlIEdQVSAoV2ViR1BVLCBgQ29uZmlnLmlzR3B1Q3VsbGluZ0VuYWJsZWRgKS5cbiAgICogVGhlIENQVSBjdWxsaW5nIGFuZCB0aGUgV2ViR1BVIGRyYXcgcmVjb3JkaW5nIGJvdGggdXNlIHRoaXMsIHNvIHRoYXQgYSBtZXNoIHRoZSBDUFUga2VlcHMgZm9yIHRoZSBHUFUgaXNcbiAgICogcmVjb3JkZWQgYXMgYSBjdWxsZWQgaW5kaXJlY3QgZHJhdy4gTWVzaGVzIHdob3NlIGBNZXNoLl9pc0dwdUN1bGxhYmxlYCBpcyBmYWxzZSBrZWVwIHRoZSBDUFUgY3VsbGluZy5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBzdGF0aWMgX2lzR3B1Q3VsbGluZ0FjdGl2ZShlbmdpbmU6IEVuZ2luZSwgcmVuZGVyUGFzczogUmVuZGVyUGFzcyk6IGJvb2xlYW4ge1xuICAgIGlmIChcbiAgICAgICFlbmdpbmUuY29uZmlnLmlzR3B1Q3VsbGluZ0VuYWJsZWQgfHxcbiAgICAgICFNZXNoUmVuZGVyZXJDb21wb25lbnQuX2lzRnJ1c3R1bUN1bGxpbmdFbmFibGVkIHx8XG4gICAgICAhUmVuZGVyQmFja2VuZC5pc1dlYkdwdUJhY2tlbmQoZW5naW5lLmVuZ2luZVN0YXRlLmN1cnJlbnRSZW5kZXJCYWNrZW5kKSB8fFxuICAgICAgcmVuZGVyUGFzcy5pc0J1ZmZlckxlc3NSZW5kZXJpbmdNb2RlKClcbiAgICApIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgLy8gQSBtdWx0aS12aWV3IGRyYXcgcmVuZGVycyBib3RoIGV5ZXMsIHdoaWNoIGhhdmUgZGlmZmVyZW50IGZydXN0YS5cbiAgICBjb25zdCB3ZWJ4clN5c3RlbSA9IGVuZ2luZS5fd2ViWFJTeXN0ZW1JZkVuYWJsZWQ7XG4gICAgaWYgKHJlbmRlclBhc3MuaXNWclJlbmRlcmluZyAmJiB3ZWJ4clN5c3RlbT8uaXNXZWJYUk1vZGUgJiYgd2VieHJTeXN0ZW0uaXNNdWx0aVZpZXcoKSkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBsYXRlc3QgY3VsbGluZyByZXN1bHQgb2YgYSByZW5kZXIgcGFzcyBmb3IgcGVyLWluc3RhbmNlIGN1bGxpbmcgb2YgaW5zdGFuY2VkIGRyYXcgY2FsbHMuXG4gICAqIFRoZSByZXN1bHQgc3RheXMgdmFsaWQgd2hpbGUgYHNvcnRfJHJlbmRlcmAgcmV1c2VzIGl0cyBjYWNoZWQgcHJpbWl0aXZlIGxpc3QgZm9yIHRoZSByZW5kZXIgcGFzcy5cbiAgICogQHBhcmFtIHJlbmRlclBhc3MgLSBUaGUgcmVuZGVyIHBhc3NcbiAgICogQHJldHVybnMgVGhlIGN1bGxpbmcgc3RhdGUsIG9yIHVuZGVmaW5lZCBpZiBubyBjdWxsaW5nIGhhcyBydW4gZm9yIHRoZSByZW5kZXIgcGFzc1xuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHN0YXRpYyBfZ2V0SW5zdGFuY2VDdWxsaW5nU3RhdGUocmVuZGVyUGFzczogUmVuZGVyUGFzcyk6IEluc3RhbmNlQ3VsbGluZ1N0YXRlIHwgdW5kZWZpbmVkIHtcbiAgICBjb25zdCBzY3JhdGNoID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fc29ydFNjcmF0Y2hNYXAuZ2V0KHJlbmRlclBhc3MpO1xuICAgIGlmIChzY3JhdGNoID09PSB1bmRlZmluZWQgfHwgc2NyYXRjaC5jdWxsVGljayA9PT0gMCkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgcmV0dXJuIHNjcmF0Y2g7XG4gIH1cblxuICAvKipcbiAgICogQXBwZW5kcyB0aGUgcHJpbWl0aXZlcyBvZiBhIG1lc2ggY29tcG9uZW50IHRvIGBvdXRQcmltaXRpdmVzYCBhbmQgY29tcHV0ZXMgdGhlXG4gICAqIHZpZXcgZGVwdGggZm9yIGJsZW5kZWQgcHJpbWl0aXZlcy4gVGhlIG9wYXF1ZSBwcmltaXRpdmVzIG9mIHRoZSBzYW1lIG1lc2ggZG8gbm90IGdldCBvbmU6IHRoZXkgYXJlIG5vdCBzb3J0ZWRcbiAgICogYnkgaXQgKHNlZSBgX19jb21wYXJlUHJpbWl0aXZlc2ApLlxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19hcHBlbmRQcmltaXRpdmVzT2ZNZXNoQ29tcG9uZW50KFxuICAgIG1lc2hDb21wb25lbnQ6IE1lc2hDb21wb25lbnQsXG4gICAgY2FtZXJhQ29tcG9uZW50OiBDYW1lcmFDb21wb25lbnQsXG4gICAgb3V0UHJpbWl0aXZlczogUHJpbWl0aXZlW11cbiAgKSB7XG4gICAgY29uc3QgbWVzaCA9IG1lc2hDb21wb25lbnQubWVzaDtcbiAgICBpZiAobWVzaCA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IG1lc2hQcmltaXRpdmVzID0gbWVzaC5wcmltaXRpdmVzO1xuICAgIGNvbnN0IHByaW1pdGl2ZUNvdW50ID0gbWVzaFByaW1pdGl2ZXMubGVuZ3RoO1xuICAgIGxldCB2aWV3RGVwdGg6IG51bWJlciB8IHVuZGVmaW5lZDtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHByaW1pdGl2ZUNvdW50OyBpKyspIHtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IG1lc2hQcmltaXRpdmVzW2ldO1xuICAgICAgb3V0UHJpbWl0aXZlcy5wdXNoKHByaW1pdGl2ZSk7XG4gICAgICBpZiAoaXNCbGVuZChwcmltaXRpdmUpKSB7XG4gICAgICAgIHZpZXdEZXB0aCA/Pz0gbWVzaENvbXBvbmVudC5jYWxjVmlld0RlcHRoKGNhbWVyYUNvbXBvbmVudCk7XG4gICAgICAgIHByaW1pdGl2ZS5fdmlld0RlcHRoID0gdmlld0RlcHRoO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBSZW1vdmVzIGR1cGxpY2F0ZWQgcHJpbWl0aXZlcyBpbiBwbGFjZSB3aXRob3V0IGFsbG9jYXRpbmcgYSBgU2V0YCBvciBhIG5ldyBhcnJheS5cbiAgICogQSBwcmltaXRpdmUgVUlEIGlzIHVuaXF1ZSwgc28gYSBzdGFtcCBhcnJheSBpbmRleGVkIGJ5IHRoZSBVSUQgaXMgZW5vdWdoIHRvIGRldGVjdFxuICAgKiBkdXBsaWNhdGVzLiBgcHJpbWl0aXZlcy5sZW5ndGhgIGlzIHVwZGF0ZWQgdG8gdGhlIGRlZHVwbGljYXRlZCBsZW5ndGguXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX3JlbW92ZUR1cGxpY2F0ZWRQcmltaXRpdmVzKHByaW1pdGl2ZXM6IFByaW1pdGl2ZVtdLCBzY3JhdGNoOiBNZXNoUmVuZGVyZXJTb3J0U2NyYXRjaCkge1xuICAgIGNvbnN0IGxlbmd0aCA9IHByaW1pdGl2ZXMubGVuZ3RoO1xuICAgIGlmIChsZW5ndGggPD0gMSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGxldCBzdGFtcCA9IHNjcmF0Y2guc3RhbXA7XG4gICAgbGV0IHN0YW1wVGljayA9IHNjcmF0Y2guc3RhbXBUaWNrICsgMTtcbiAgICBpZiAoc3RhbXBUaWNrID09PSAweGZmZmZmZmZmKSB7XG4gICAgICAvLyBXcmFwIGFyb3VuZDogY2xlYXIgdGhlIHN0YW1wcyBzbyB0aGF0IG9sZCB2YWx1ZXMgY2Fubm90IGJlIG1pc3Rha2VuIGZvciB0aGUgY3VycmVudCB0aWNrLlxuICAgICAgc3RhbXAuZmlsbCgwKTtcbiAgICAgIHN0YW1wVGljayA9IDE7XG4gICAgfVxuICAgIHNjcmF0Y2guc3RhbXBUaWNrID0gc3RhbXBUaWNrO1xuXG4gICAgbGV0IHVuaXF1ZUxlbmd0aCA9IDA7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBsZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgcHJpbWl0aXZlID0gcHJpbWl0aXZlc1tpXTtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZVVpZCA9IHByaW1pdGl2ZS5wcmltaXRpdmVVaWQ7XG4gICAgICBpZiAocHJpbWl0aXZlVWlkIDwgMCkge1xuICAgICAgICBwcmltaXRpdmVzW3VuaXF1ZUxlbmd0aCsrXSA9IHByaW1pdGl2ZTtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBpZiAocHJpbWl0aXZlVWlkID49IHN0YW1wLmxlbmd0aCkge1xuICAgICAgICAvLyBHcm93IHRoZSBzdGFtcCBhcnJheSB1cCB0byB0aGUgbGFyZ2VzdCBwcmltaXRpdmUgVUlEIHNlZW4gc28gZmFyLlxuICAgICAgICBjb25zdCBuZXdTdGFtcCA9IG5ldyBVaW50MzJBcnJheShNYXRoLm1heChwcmltaXRpdmVVaWQgKyAxLCBzdGFtcC5sZW5ndGggKiAyLCA2NCkpO1xuICAgICAgICBuZXdTdGFtcC5zZXQoc3RhbXApO1xuICAgICAgICBzY3JhdGNoLnN0YW1wID0gbmV3U3RhbXA7XG4gICAgICAgIHN0YW1wID0gbmV3U3RhbXA7XG4gICAgICB9XG4gICAgICBpZiAoc3RhbXBbcHJpbWl0aXZlVWlkXSA9PT0gc3RhbXBUaWNrKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgc3RhbXBbcHJpbWl0aXZlVWlkXSA9IHN0YW1wVGljaztcbiAgICAgIHByaW1pdGl2ZXNbdW5pcXVlTGVuZ3RoKytdID0gcHJpbWl0aXZlO1xuICAgIH1cbiAgICBwcmltaXRpdmVzLmxlbmd0aCA9IHVuaXF1ZUxlbmd0aDtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZW9yZGVycyB0aGUgb3BhcXVlIHJhbmdlIChgcHJpbWl0aXZlc1swLCBvcGFxdWVDb3VudClgKSBieSBlZmZlY3RpdmUgbWF0ZXJpYWwgYW5kIG11bHRpLWRyYXcgZ3JvdXAsIHNvIHRoYXRcbiAgICogY29uc2VjdXRpdmUgZHJhd3Mgc2hhcmUgdGhlaXIgR1BVIHN0YXRlIGFuZCBjYW4gYmUgbWVyZ2VkLiBBIGRyYXcgd2hvc2UgZGVwdGggc3RhdGUgZGVwZW5kcyBvbiB0aGUgZHJhdyBvcmRlclxuICAgKiAoYF9pc0RyYXdPcmRlckluZGVwZW5kZW50YCkga2VlcHMgaXRzIHBsYWNlOiB0aGUgZHJhd3MgYmVmb3JlIGFuZCBhZnRlciBpdCBhcmUgcmVvcmRlcmVkIHNlcGFyYXRlbHkuIFNvIGRvZXMgYVxuICAgKiBkcmF3IHRoYXQgZG9lcyBub3Qgd3JpdGUgZXZlcnkgY29sb3IgY2hhbm5lbCB3aGVuIHRoZSByYW5nZSBoYXMgZHJhd3Mgd2l0aCBvdGhlciBjb2xvciB3cml0ZSBtYXNrcyAoc2VlXG4gICAqIGBfaXNDb2xvcldyaXRlTWFza0Z1bGxgKTsgZHJhd3MgdGhhdCBhbGwgd3JpdGUgdGhlIHNhbWUgY2hhbm5lbHMgKGUuZy4gdGhlIG1vbWVudHMgb2YgYSBwb2ludCBsaWdodCBzaGFkb3cgbWFwKVxuICAgKiBhcmUgc3RpbGwgcmVvcmRlcmVkLlxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19yZW9yZGVyT3BhcXVlRm9yTXVsdGlEcmF3KFxuICAgIHByaW1pdGl2ZXM6IFByaW1pdGl2ZVtdLFxuICAgIG9wYXF1ZUNvdW50OiBudW1iZXIsXG4gICAgc2NyYXRjaDogTWVzaFJlbmRlcmVyU29ydFNjcmF0Y2gsXG4gICAgcmVuZGVyUGFzczogUmVuZGVyUGFzc1xuICApIHtcbiAgICBjb25zdCBrZXllZCA9IHNjcmF0Y2gua2V5ZWRQcmltaXRpdmVzO1xuICAgIGlmIChrZXllZC5sZW5ndGggPCBvcGFxdWVDb3VudCkge1xuICAgICAgZm9yIChsZXQgaSA9IGtleWVkLmxlbmd0aDsgaSA8IG9wYXF1ZUNvdW50OyBpKyspIHtcbiAgICAgICAga2V5ZWQucHVzaCh7IHByaW1pdGl2ZTogbnVsbCwgc2VnbWVudDogMCwga2V5SWQ6IDAsIGluZGV4OiAwIH0pO1xuICAgICAgfVxuICAgIH0gZWxzZSB7XG4gICAgICBrZXllZC5sZW5ndGggPSBvcGFxdWVDb3VudDtcbiAgICB9XG4gICAgbGV0IGhhc01peGVkQ29sb3JXcml0ZU1hc2tzID0gZmFsc2U7XG4gICAgaWYgKG9wYXF1ZUNvdW50ID4gMCkge1xuICAgICAgY29uc3QgZmlyc3RNYXNrID0gcmVuZGVyUGFzcy5nZXRBcHByb3ByaWF0ZU1hdGVyaWFsKHByaW1pdGl2ZXNbMF0pLnJlbmRlclN0YXRlLmNvbG9yV3JpdGVNYXNrO1xuICAgICAgZm9yIChsZXQgaSA9IDE7IGkgPCBvcGFxdWVDb3VudDsgaSsrKSB7XG4gICAgICAgIGNvbnN0IG1hc2sgPSByZW5kZXJQYXNzLmdldEFwcHJvcHJpYXRlTWF0ZXJpYWwocHJpbWl0aXZlc1tpXSkucmVuZGVyU3RhdGUuY29sb3JXcml0ZU1hc2s7XG4gICAgICAgIGlmICghX2lzU2FtZUNvbG9yV3JpdGVNYXNrKGZpcnN0TWFzaywgbWFzaykpIHtcbiAgICAgICAgICBoYXNNaXhlZENvbG9yV3JpdGVNYXNrcyA9IHRydWU7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgbGV0IHNlZ21lbnQgPSAwO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgb3BhcXVlQ291bnQ7IGkrKykge1xuICAgICAgY29uc3QgcHJpbWl0aXZlID0gcHJpbWl0aXZlc1tpXTtcbiAgICAgIGNvbnN0IG1hdGVyaWFsID0gcmVuZGVyUGFzcy5nZXRBcHByb3ByaWF0ZU1hdGVyaWFsKHByaW1pdGl2ZSk7XG4gICAgICBjb25zdCByZW5kZXJTdGF0ZSA9IG1hdGVyaWFsLnJlbmRlclN0YXRlO1xuICAgICAgY29uc3QgaXNPcmRlckRlcGVuZGVudCA9XG4gICAgICAgICFfaXNEcmF3T3JkZXJJbmRlcGVuZGVudChyZW5kZXJTdGF0ZSkgfHwgKGhhc01peGVkQ29sb3JXcml0ZU1hc2tzICYmICFfaXNDb2xvcldyaXRlTWFza0Z1bGwocmVuZGVyU3RhdGUpKTtcbiAgICAgIGlmIChpc09yZGVyRGVwZW5kZW50KSB7XG4gICAgICAgIHNlZ21lbnQrKztcbiAgICAgIH1cbiAgICAgIGNvbnN0IGVudHJ5ID0ga2V5ZWRbaV07XG4gICAgICBlbnRyeS5wcmltaXRpdmUgPSBwcmltaXRpdmU7XG4gICAgICBlbnRyeS5zZWdtZW50ID0gc2VnbWVudDtcbiAgICAgIGVudHJ5LmluZGV4ID0gaTtcbiAgICAgIGVudHJ5LmtleUlkID0gZ2V0TXVsdGlEcmF3U3RhdGVLZXlJZChwcmltaXRpdmUsIG1hdGVyaWFsKSA/PyAtKG1hdGVyaWFsLm1hdGVyaWFsVUlEICsgMSk7XG4gICAgICBpZiAoaXNPcmRlckRlcGVuZGVudCkge1xuICAgICAgICBzZWdtZW50Kys7XG4gICAgICB9XG4gICAgfVxuICAgIGtleWVkLnNvcnQoKGEsIGIpID0+IGEuc2VnbWVudCAtIGIuc2VnbWVudCB8fCBhLmtleUlkIC0gYi5rZXlJZCB8fCBhLmluZGV4IC0gYi5pbmRleCk7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBvcGFxdWVDb3VudDsgaSsrKSB7XG4gICAgICBwcmltaXRpdmVzW2ldID0ga2V5ZWRbaV0ucHJpbWl0aXZlITtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogU29ydCBjb21wYXJhdG9yIHNoYXJlZCBieSBldmVyeSByZW5kZXIgcGFzcyAoYXZvaWRzIGFsbG9jYXRpbmcgYSBjbG9zdXJlIHBlciBmcmFtZSkuXG4gICAqXG4gICAqIE9ubHkgYmxlbmRlZCBwcmltaXRpdmVzIGFyZSBvcmRlcmVkIGJ5IHZpZXcgZGVwdGguIFRoZSBvdGhlcnMgd2l0aCB0aGUgc2FtZSBzb3J0IGtleSBrZWVwIHRoZSBvcmRlciB0aGV5IHdlcmVcbiAgICogY29sbGVjdGVkIGluOiB0aGVpciBkaXN0YW5jZSB3b3VsZCBjaGFuZ2UgdGhlaXIgb3JkZXIgd2hlbmV2ZXIgc29tZXRoaW5nIG1vdmVzLCB3aGljaCBtYWtlcyB0aGUgV2ViR1BVIGJhY2tlbmRcbiAgICogcmVjb3JkIHRoZWlyIGRyYXdzIGFnYWluLlxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19jb21wYXJlUHJpbWl0aXZlcyhhOiBQcmltaXRpdmUsIGI6IFByaW1pdGl2ZSkge1xuICAgIGNvbnN0IGRlbHRhID0gYS5fc29ydGtleSAtIGIuX3NvcnRrZXk7XG4gICAgaWYgKGRlbHRhICE9PSAwKSB7XG4gICAgICByZXR1cm4gZGVsdGE7XG4gICAgfVxuICAgIHJldHVybiBpc0JsZW5kKGEpID8gYS5fdmlld0RlcHRoIC0gYi5fdmlld0RlcHRoIDogMDtcbiAgfVxuXG4gIC8qKlxuICAgKiBCdWlsZHMgdGhlIHByaW1pdGl2ZSBVSUQgbGlzdCB1c2VkIGZvciBkcmF3aW5nLiBUaGUgdHJhaWxpbmcgYC0xYCBpcyB0aGUgc2VudGluZWxcbiAgICogdGhhdCB0ZXJtaW5hdGVzIHRoZSBsaXN0LlxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19jcmVhdGVQcmltaXRpdmVVaWRzKHByaW1pdGl2ZXM6IFByaW1pdGl2ZVtdKTogQ29tcG9uZW50U0lEW10ge1xuICAgIGNvbnN0IHByaW1pdGl2ZUNvdW50ID0gcHJpbWl0aXZlcy5sZW5ndGg7XG4gICAgY29uc3QgcHJpbWl0aXZlVWlkcyA9IG5ldyBBcnJheTxDb21wb25lbnRTSUQ+KHByaW1pdGl2ZUNvdW50ICsgMSk7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBwcmltaXRpdmVDb3VudDsgaSsrKSB7XG4gICAgICBwcmltaXRpdmVVaWRzW2ldID0gcHJpbWl0aXZlc1tpXS5wcmltaXRpdmVVaWQ7XG4gICAgfVxuICAgIHByaW1pdGl2ZVVpZHNbcHJpbWl0aXZlQ291bnRdID0gLTE7XG4gICAgcmV0dXJuIHByaW1pdGl2ZVVpZHM7XG4gIH1cblxuICAvKiogUmV0dXJucyAoYW5kIGxhemlseSBjcmVhdGVzKSB0aGUgcmV1c2FibGUgc2NyYXRjaCBidWZmZXJzIG9mIGEgcmVuZGVyIHBhc3MuICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0U29ydFNjcmF0Y2gocmVuZGVyUGFzczogUmVuZGVyUGFzcyk6IE1lc2hSZW5kZXJlclNvcnRTY3JhdGNoIHtcbiAgICBsZXQgc2NyYXRjaCA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX3NvcnRTY3JhdGNoTWFwLmdldChyZW5kZXJQYXNzKTtcbiAgICBpZiAoc2NyYXRjaCA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICBzY3JhdGNoID0ge1xuICAgICAgICBwcmltaXRpdmVzOiBbXSxcbiAgICAgICAgc3RhbXA6IG5ldyBVaW50MzJBcnJheSg2NCksXG4gICAgICAgIHN0YW1wVGljazogMCxcbiAgICAgICAgY3VsbGVkRW50aXR5U3RhbXA6IG5ldyBVaW50MzJBcnJheSg2NCksXG4gICAgICAgIGhhbmRsZWRFbnRpdHlTdGFtcDogbmV3IFVpbnQzMkFycmF5KDY0KSxcbiAgICAgICAgbWVzaEN1bGxUaWNrOiBuZXcgV2Vha01hcCgpLFxuICAgICAgICBjdWxsVGljazogMCxcbiAgICAgICAgY3VsbGVkRW50aXR5Q291bnQ6IDAsXG4gICAgICAgIGN1bGxpbmdJZDogMCxcbiAgICAgICAga2V5ZWRQcmltaXRpdmVzOiBbXSxcbiAgICAgICAgaXNHcHVDdWxsaW5nQWN0aXZlOiB1bmRlZmluZWQsXG4gICAgICAgIGlzQ29tcHV0ZVNraW5uaW5nRW5hYmxlZDogdW5kZWZpbmVkLFxuICAgICAgICBkcmF3T3JkZXJWZXJzaW9uOiAtMSxcbiAgICAgICAgZHJhd1N0YXRlVmVyc2lvbjogLTEsXG4gICAgICAgIGN1bGxlZEluc3RhbmNlZE1lc2hDb21wb25lbnRzOiBbXSxcbiAgICAgICAgbWVzaEFwcGVuZFRpY2s6IG5ldyBXZWFrTWFwKCksXG4gICAgICB9O1xuICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fc29ydFNjcmF0Y2hNYXAuc2V0KHJlbmRlclBhc3MsIHNjcmF0Y2gpO1xuICAgIH1cbiAgICByZXR1cm4gc2NyYXRjaDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb21tb24gcHJlLXJlbmRlcmluZyBzZXR1cCBtZXRob2QgdGhhdCBwcmVwYXJlcyB0aGUgcmVuZGVyaW5nIHN0cmF0ZWd5LlxuICAgKiBJbml0aWFsaXplcyB0aGUgcmVuZGVyaW5nIHN0cmF0ZWd5IGlmIG5vdCBhbHJlYWR5IHNldCBhbmQgY2FsbHMgaXRzIHByZXJlbmRlciBtZXRob2QuXG4gICAqL1xuICBzdGF0aWMgY29tbW9uXyRwcmVyZW5kZXIoZW5naW5lOiBFbmdpbmUpIHtcbiAgICBjb25zdCBlbmdpbmVVaWQgPSBlbmdpbmUub2JqZWN0VUlEO1xuICAgIC8vIFRoaXMgcnVucyBvbmNlIHBlciBmcmFtZSwgc28gdGhlIHN0cmF0ZWd5IGlzIG1lbW9pemVkIGluc3RlYWQgb2YgZG9pbmcgYVxuICAgIC8vIGBNYXAuaGFzYCArIGBNYXAuZ2V0YCBwYWlyIG9uIGV2ZXJ5IGZyYW1lLlxuICAgIGxldCBzdHJhdGVneSA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX3ByZXJlbmRlclN0cmF0ZWd5O1xuICAgIGlmIChzdHJhdGVneSA9PT0gdW5kZWZpbmVkIHx8IE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX3ByZXJlbmRlclN0cmF0ZWd5RW5naW5lVWlkICE9PSBlbmdpbmVVaWQpIHtcbiAgICAgIHN0cmF0ZWd5ID0gTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fY2dBcGlSZW5kZXJpbmdTdHJhdGVneU1hcC5nZXQoZW5naW5lVWlkKTtcbiAgICAgIGlmIChzdHJhdGVneSA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICAgIC8vIFBvc3NpYmxlIGlmIHRoZXJlIGlzIG5vIG1lc2ggZW50aXR5IGluIHRoZSBzY2VuZVxuICAgICAgICBjb25zdCByZW5kZXJCYWNrZW5kID0gZW5naW5lLmVuZ2luZVN0YXRlLmN1cnJlbnRSZW5kZXJCYWNrZW5kO1xuICAgICAgICB0aGlzLmNvbW1vbl8kbG9hZCh7IHJlbmRlckJhY2tlbmQsIGVuZ2luZSB9KTtcbiAgICAgICAgc3RyYXRlZ3kgPSBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19jZ0FwaVJlbmRlcmluZ1N0cmF0ZWd5TWFwLmdldChlbmdpbmVVaWQpO1xuICAgICAgICBpZiAoc3RyYXRlZ3kgPT09IHVuZGVmaW5lZCkge1xuICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fcHJlcmVuZGVyU3RyYXRlZ3lFbmdpbmVVaWQgPSBlbmdpbmVVaWQ7XG4gICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19wcmVyZW5kZXJTdHJhdGVneSA9IHN0cmF0ZWd5O1xuICAgIH1cbiAgICAvLyBDYWxsIGNvbW1vbl8kcHJlcmVuZGVyIG9mIHRoZSBXZWJHTC9XZWJHUFUgcmVuZGVyaW5nIHN0cmF0ZWd5XG4gICAgc3RyYXRlZ3kucHJlcmVuZGVyKCk7XG4gIH1cblxuICAvKipcbiAgICogQ29tbW9uIHJlbmRlcmluZyBtZXRob2QgdGhhdCBleGVjdXRlcyB0aGUgYWN0dWFsIHJlbmRlcmluZyBvZiBwcmltaXRpdmVzLlxuICAgKiBEZWxlZ2F0ZXMgdG8gdGhlIGFwcHJvcHJpYXRlIHJlbmRlcmluZyBzdHJhdGVneSAoV2ViR0wgb3IgV2ViR1BVKS5cbiAgICogQHBhcmFtIHJlbmRlclBhc3MgLSBUaGUgcmVuZGVyIHBhc3MgY29udGV4dFxuICAgKiBAcGFyYW0gcmVuZGVyUGFzc1RpY2tDb3VudCAtIFRoZSB0aWNrIGNvdW50IGZvciB0aGlzIHJlbmRlciBwYXNzXG4gICAqIEBwYXJhbSBwcmltaXRpdmVVaWRzIC0gQXJyYXkgb2YgcHJpbWl0aXZlIFVJRHMgdG8gcmVuZGVyXG4gICAqIEBwYXJhbSBkaXNwbGF5SWR4IC0gVGhlIGluZGV4IG9mIHRoZSBkaXNwbGF5IHRvIHJlbmRlciB0b1xuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZVxuICAgKiBAcGFyYW0gcGFydCAtIFRoZSBwYXJ0IG9mIHRoZSByZW5kZXIgcGFzcyB0byByZW5kZXIgKFdlYkdQVSBvbmx5KS4gV2hlbiBvbWl0dGVkLCB0aGUgd2hvbGUgcGFzcyBpcyByZW5kZXJlZFxuICAgKiBAcmV0dXJucyBUcnVlIGlmIHJlbmRlcmluZyB3YXMgc3VjY2Vzc2Z1bCwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBzdGF0aWMgY29tbW9uXyRyZW5kZXIoe1xuICAgIHJlbmRlclBhc3MsXG4gICAgcmVuZGVyUGFzc1RpY2tDb3VudCxcbiAgICBwcmltaXRpdmVVaWRzLFxuICAgIGRpc3BsYXlJZHgsXG4gICAgZW5naW5lLFxuICAgIHBhcnQsXG4gIH06IHtcbiAgICByZW5kZXJQYXNzOiBSZW5kZXJQYXNzO1xuICAgIHJlbmRlclBhc3NUaWNrQ291bnQ6IENvdW50O1xuICAgIHByaW1pdGl2ZVVpZHM6IFByaW1pdGl2ZVVJRFtdO1xuICAgIGRpc3BsYXlJZHg6IEluZGV4O1xuICAgIGVuZ2luZTogRW5naW5lO1xuICAgIHBhcnQ/OiBSZW5kZXJQYXNzUGFydDtcbiAgfSk6IGJvb2xlYW4ge1xuICAgIC8vIENhbGwgY29tbW9uXyRyZW5kZXIgb2YgV2ViR0xSZW5kZXJpbmdTdHJhdGVneVxuICAgIHJldHVybiBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19jZ0FwaVJlbmRlcmluZ1N0cmF0ZWd5TWFwXG4gICAgICAuZ2V0KGVuZ2luZS5vYmplY3RVSUQpIVxuICAgICAgLmNvbW1vbl8kcmVuZGVyKHByaW1pdGl2ZVVpZHMsIHJlbmRlclBhc3MsIHJlbmRlclBhc3NUaWNrQ291bnQsIGRpc3BsYXlJZHgsIHBhcnQpO1xuICB9XG5cbiAgLyoqXG4gICAqIEluc3RhbmNlLXNwZWNpZmljIHJlbmRlciBtZXRob2QgZm9yIHRoaXMgbWVzaCByZW5kZXJlciBjb21wb25lbnQuXG4gICAqIEN1cnJlbnRseSBlbXB0eSBhcyByZW5kZXJpbmcgaXMgaGFuZGxlZCBieSB0aGUgc3RhdGljIGNvbW1vbl8kcmVuZGVyIG1ldGhvZC5cbiAgICogQHBhcmFtIGkgLSBUaGUgaW5kZXggb2YgdGhpcyBjb21wb25lbnQgaW4gdGhlIHJlbmRlciBxdWV1ZVxuICAgKiBAcGFyYW0gcmVuZGVyUGFzcyAtIFRoZSByZW5kZXIgcGFzcyBjb250ZXh0XG4gICAqIEBwYXJhbSByZW5kZXJQYXNzVGlja0NvdW50IC0gVGhlIHRpY2sgY291bnQgZm9yIHRoaXMgcmVuZGVyIHBhc3NcbiAgICovXG4gICRyZW5kZXIoKSB7fVxuXG4gIC8qKlxuICAgKiBQZXJmb3JtcyBhIHNoYWxsb3cgY29weSBvZiBwcm9wZXJ0aWVzIGZyb20gYW5vdGhlciBNZXNoUmVuZGVyZXJDb21wb25lbnQuXG4gICAqIENvcGllcyBjdWJlIG1hcCBzZXR0aW5ncyBhbmQgY29udHJpYnV0aW9ucyB3aXRob3V0IGRlZXAgY2xvbmluZyB0aGUgdGV4dHVyZXMuXG4gICAqIEBwYXJhbSBjb21wb25lbnRfIC0gVGhlIHNvdXJjZSBjb21wb25lbnQgdG8gY29weSBmcm9tXG4gICAqL1xuICBfc2hhbGxvd0NvcHlGcm9tKF9jb21wb25lbnQ6IENvbXBvbmVudCk6IHZvaWQge1xuICAgIC8vIFRoZSBtZXNoIHJlbmRlcmVyIGhhcyBubyBzZXR0aW5ncyBvZiBpdHMgb3duIHRvIGNvcHk6IHRoZSBpbWFnZS1iYXNlZCBsaWdodGluZyBiZWxvbmdzIHRvIHRoZSByZW5kZXIgcGFzcy5cbiAgfVxuXG4gIC8qKlxuICAgKiBEZXN0cm95cyB0aGlzIGNvbXBvbmVudCBhbmQgY2xlYW5zIHVwIGl0cyByZXNvdXJjZXMuXG4gICAqIENsZWFycyBjdWJlIG1hcCByZWZlcmVuY2VzIGFuZCBjYWxscyB0aGUgcGFyZW50IGRlc3Ryb3kgbWV0aG9kLlxuICAgKi9cbiAgX2Rlc3Ryb3koKTogdm9pZCB7XG4gICAgc3VwZXIuX2Rlc3Ryb3koKTtcbiAgICB0aGlzLl9fY2xlYXJQZW5kaW5nTG9hZCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEFkZHMgdGhlIE1lc2hSZW5kZXJlciBjb21wb25lbnQgZnVuY3Rpb25hbGl0eSB0byBhbiBlbnRpdHkgY2xhc3MuXG4gICAqIFRoaXMgbWV0aG9kIGV4dGVuZHMgdGhlIGVudGl0eSBiYXNlIGNsYXNzIHdpdGggbWVzaCByZW5kZXJlciBzcGVjaWZpYyBtZXRob2RzLlxuICAgKiBAcGFyYW0gYmFzZSAtIFRoZSB0YXJnZXQgZW50aXR5IGJhc2UgY2xhc3NcbiAgICogQHBhcmFtIF9jb21wb25lbnRDbGFzcyAtIFRoZSBjb21wb25lbnQgY2xhc3MgdG8gYWRkICh1bnVzZWQgcGFyYW1ldGVyIGZvciB0eXBlIHNhZmV0eSlcbiAgICogQHJldHVybnMgVGhlIGVuaGFuY2VkIGVudGl0eSBjbGFzcyB3aXRoIG1lc2ggcmVuZGVyZXIgbWV0aG9kc1xuICAgKi9cbiAgYWRkVGhpc0NvbXBvbmVudFRvRW50aXR5PEVudGl0eUJhc2UgZXh0ZW5kcyBJRW50aXR5LCBTb21lQ29tcG9uZW50Q2xhc3MgZXh0ZW5kcyB0eXBlb2YgQ29tcG9uZW50PihcbiAgICBiYXNlOiBFbnRpdHlCYXNlLFxuICAgIF9jb21wb25lbnRDbGFzczogU29tZUNvbXBvbmVudENsYXNzXG4gICkge1xuICAgIGNsYXNzIE1lc2hSZW5kZXJlckVudGl0eSBleHRlbmRzIChiYXNlLmNvbnN0cnVjdG9yIGFzIGFueSkge1xuICAgICAgZ2V0TWVzaFJlbmRlcmVyKCkge1xuICAgICAgICByZXR1cm4gdGhpcy5nZXRDb21wb25lbnRCeUNvbXBvbmVudFRJRChcbiAgICAgICAgICBXZWxsS25vd25Db21wb25lbnRUSURzLk1lc2hSZW5kZXJlckNvbXBvbmVudFRJRFxuICAgICAgICApIGFzIE1lc2hSZW5kZXJlckNvbXBvbmVudDtcbiAgICAgIH1cbiAgICB9XG4gICAgYXBwbHlNaXhpbnMoYmFzZSwgTWVzaFJlbmRlcmVyRW50aXR5KTtcbiAgICByZXR1cm4gYmFzZSBhcyB1bmtub3duIGFzIENvbXBvbmVudFRvQ29tcG9uZW50TWV0aG9kczxTb21lQ29tcG9uZW50Q2xhc3M+ICYgRW50aXR5QmFzZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDbGVhbnMgdXAgc3RhdGljIHJlc291cmNlcyBhc3NvY2lhdGVkIHdpdGggdGhlIHNwZWNpZmllZCBlbmdpbmUuXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlIHRvIGNsZWFuIHVwIHJlc291cmNlcyBmb3JcbiAgICogQGludGVybmFsXG4gICAqL1xuICBzdGF0aWMgX2NsZWFudXBGb3JFbmdpbmUoZW5naW5lOiBFbmdpbmUpOiB2b2lkIHtcbiAgICBjb25zdCBzdHJhdGVneSA9IE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2NnQXBpUmVuZGVyaW5nU3RyYXRlZ3lNYXAuZ2V0KGVuZ2luZS5vYmplY3RVSUQpO1xuICAgIGlmIChzdHJhdGVneSAhPSBudWxsKSB7XG4gICAgICBzdHJhdGVneS5kZXN0cm95KCk7XG4gICAgfVxuICAgIE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX2NnQXBpUmVuZGVyaW5nU3RyYXRlZ3lNYXAuZGVsZXRlKGVuZ2luZS5vYmplY3RVSUQpO1xuICAgIC8vIERyb3AgdGhlIG1lbW9pemVkIHN0cmF0ZWd5IHNvIHRoYXQgYSBzdGFsZSBpbnN0YW5jZSBpcyBuZXZlciByZXVzZWQuXG4gICAgaWYgKE1lc2hSZW5kZXJlckNvbXBvbmVudC5fX3ByZXJlbmRlclN0cmF0ZWd5RW5naW5lVWlkID09PSBlbmdpbmUub2JqZWN0VUlEKSB7XG4gICAgICBNZXNoUmVuZGVyZXJDb21wb25lbnQuX19wcmVyZW5kZXJTdHJhdGVneUVuZ2luZVVpZCA9IC0xO1xuICAgICAgTWVzaFJlbmRlcmVyQ29tcG9uZW50Ll9fcHJlcmVuZGVyU3RyYXRlZ3kgPSB1bmRlZmluZWQ7XG4gICAgfVxuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBVUEsU0FBUyw4QkFBOEI7QUFJdkMsU0FBUyxpQkFBaUI7QUFFMUIsU0FBUyxtQkFBMEM7QUFDbkQsU0FBUyxvQkFBb0I7QUFDN0IsU0FBUyxxQkFBNkM7QUFFdEQsU0FBUyxTQUFTLHNCQUFzQixtQkFBbUIscUJBQXFCO0FBQ2hGO0FBQUEsRUFDRTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsT0FDSztBQUtQLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMsdUNBQXVDO0FBR2hELFNBQVMsMkJBQTJCO0FBQ3BDLFNBQVMsMEJBQTBCO0FBQ25DLFNBQVMsOEJBQThCO0FBNkR2QyxTQUFTLGdCQUNQLEdBQ0EsU0FDQSxHQUNBLFNBQ0EsT0FDUztBQUNULFdBQVMsSUFBSSxHQUFHLElBQUksT0FBTyxLQUFLO0FBQzlCLFFBQUksRUFBRSxVQUFVLENBQUMsTUFBTSxFQUFFLFVBQVUsQ0FBQyxHQUFHO0FBQ3JDLGFBQU87QUFBQSxJQUNUO0FBQUEsRUFDRjtBQUNBLFNBQU87QUFDVDtBQU9PLElBQU0seUJBQU4sTUFBTSwrQkFBOEIsVUFBVTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQStCbkQsWUFDRSxRQUNBLFdBQ0EsY0FDQSxrQkFDQSxTQUNBO0FBQ0EsVUFBTSxRQUFRLFdBQVcsY0FBYyxrQkFBa0IsT0FBTztBQW5DbEUsU0FBUUEsS0FBZ0I7QUFBQSxFQW9DeEI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsV0FBVyxlQUFlO0FBQ3hCLFdBQU8sdUJBQXVCO0FBQUEsRUFDaEM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsSUFBSSxlQUE2QjtBQUMvQixXQUFPLHVCQUF1QjtBQUFBLEVBQ2hDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLElBQUksY0FBYztBQUNoQixXQUFPLEtBQUtBO0FBQUEsRUFDZDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxXQUFXLGNBQWM7QUFDdkIsV0FBTyx1QkFBc0JBO0FBQUEsRUFDL0I7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFhQSxXQUFXLGlCQUFpQjtBQUMxQixXQUFPLHVCQUFzQkMsR0FBaUIsT0FBTztBQUFBLEVBQ3ZEO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT0EsZ0JBQXNCO0FBQ3BCLFNBQUtEO0FBR0wsMkJBQXNCQTtBQUN0QiwyQkFBc0JDLEdBQWlCLElBQUksSUFBSTtBQUMvQyxTQUFLLFlBQVksYUFBYSxJQUFJO0FBQUEsRUFDcEM7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQUtRQyxLQUEyQjtBQUNqQywyQkFBc0JELEdBQWlCLE9BQU8sSUFBSTtBQUFBLEVBQ3BEO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT0EsT0FBTyxhQUFhLEVBQUUsZUFBZSxPQUFPLEdBQXlEO0FBQ25HLFVBQU0sZ0JBQWdCLGNBQWMsWUFBWTtBQUNoRCxVQUFNLFlBQVksT0FBTztBQUd6QixRQUFJLGtCQUFrQixjQUFjLFFBQVE7QUFDMUMsWUFBTSxhQUFhO0FBQ25CLFlBQU0sZUFBZSxjQUFjLFVBQVUsVUFBVTtBQUN2RCxVQUFJLENBQUMsdUJBQXNCRSxHQUE0QixJQUFJLFNBQVMsR0FBRztBQUNyRSwrQkFBc0JBLEdBQTRCLElBQUksV0FBVyxhQUFhLG9CQUFvQixLQUFLLE1BQU0sQ0FBQztBQUFBLE1BQ2hIO0FBQ0EsTUFBQyx1QkFBc0JBLEdBQTRCLElBQUksU0FBUyxFQUEwQixhQUFhO0FBQUEsSUFDekcsT0FBTztBQUNMLFlBQU0sYUFBYTtBQUNuQixZQUFNLGNBQWMsY0FBYyxVQUFVLFVBQVU7QUFDdEQsVUFBSSxDQUFDLHVCQUFzQkEsR0FBNEIsSUFBSSxTQUFTLEdBQUc7QUFDckUsK0JBQXNCQSxHQUE0QjtBQUFBLFVBQ2hEO0FBQUEsVUFDQSxZQUFZLHFCQUFxQixRQUFRLGFBQWE7QUFBQSxRQUN4RDtBQUFBLE1BQ0Y7QUFDQSxNQUFDLHVCQUFzQkEsR0FBNEIsSUFBSSxTQUFTLEVBQW9CLGFBQWE7QUFBQSxJQUNuRztBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsUUFBUTtBQUNOLFVBQU0sZ0JBQWdCLEtBQUssT0FBTyxhQUFhO0FBQy9DLFNBQUksK0NBQWUsU0FBUSxNQUFNO0FBRS9CLFdBQUtELEdBQW1CO0FBQ3hCO0FBQUEsSUFDRjtBQUVBLFVBQU0sV0FBVyx1QkFBc0JDLEdBQTRCLElBQUksS0FBS0MsRUFBUyxTQUFTO0FBQzlGLFFBQUksWUFBWSxNQUFNO0FBR3BCO0FBQUEsSUFDRjtBQUVBLFVBQU0sUUFBUSxTQUFTLE1BQU0sYUFBYTtBQUMxQyxRQUFJLENBQUMsT0FBTztBQUNWO0FBQUEsSUFDRjtBQUdBLFNBQUtKO0FBQ0wsMkJBQXNCQTtBQUN0QixTQUFLRSxHQUFtQjtBQUN4QixTQUFLLFlBQVksYUFBYSxPQUFPO0FBQUEsRUFDdkM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBU0EsT0FBTyxhQUFhLFFBQWdCLFlBQXdDO0FBQzFFLFVBQU0sMEJBQTBCLE9BQU87QUFDdkMsVUFBTSx3QkFDSiwyQkFBMkIsT0FBTyx3QkFBd0IsdUJBQXVCLE1BQU0sRUFBRSxVQUFVO0FBQ3JHLFVBQU0sVUFBVSx1QkFBc0JHLEdBQWlCLFVBQVU7QUFDakUsVUFBTSxxQkFBcUIsdUJBQXNCLG9CQUFvQixRQUFRLFVBQVU7QUFDdkYsVUFBTSxtQkFBbUIsT0FBTyxtQkFBbUI7QUFDbkQsUUFDRSxtQkFBbUIsZUFBZSxNQUFNLE1BQU0sV0FBVyx1Q0FDekQsZ0NBQWdDLE1BQU0sTUFBTSxXQUFXLDhDQUN2RCxvQkFBb0IsZUFBZSxNQUFNLE1BQU0sV0FBVyx3Q0FDMUQsMEJBQTBCLFdBQVcsOEJBQ3JDLHVCQUF1QixRQUFRLHNCQUMvQixPQUFPLE9BQU8sNkJBQTZCLFFBQVEsNEJBQ25ELHFCQUFxQixRQUFRLG9CQUM3QixXQUFXLHNCQUFzQixRQUFRLGtCQUN6QztBQUNBLGFBQU8sV0FBVztBQUFBLElBQ3BCO0FBQ0EsWUFBUSxxQkFBcUI7QUFFN0IsWUFBUSwyQkFBMkIsT0FBTyxPQUFPO0FBRWpELFlBQVEsbUJBQW1CO0FBSTNCLFVBQU0scUJBQXFCLFdBQVcsc0JBQXNCLFFBQVE7QUFDcEUsWUFBUSxtQkFBbUIsV0FBVztBQUd0QyxRQUFJLGtCQUFrQixXQUFXO0FBRWpDLFFBQUksbUJBQW1CLE1BQU07QUFDM0Isd0JBQWtCLE9BQU8sb0JBQW9CO0FBQUEsUUFDM0M7QUFBQSxRQUNBLGdCQUFnQixXQUFXLE1BQU07QUFBQSxNQUNuQztBQUFBLElBQ0Y7QUFDQSxRQUFJLG1CQUFtQixNQUFNO0FBQzNCLFlBQU0sbUJBQW1CLE9BQU8sb0JBQW9CLHNCQUFzQixlQUFlO0FBQ3pGLHdCQUFrQixpQkFBaUIsS0FBSyxPQUFLLHVCQUFHLFFBQVE7QUFDeEQsc0JBQWdCLFdBQVcsUUFBUSxnQkFBZ0IsWUFBWTtBQUFBLElBQ2pFO0FBQ0EsUUFBSSxXQUFXLGVBQWU7QUFDNUIsWUFBTSxjQUFjLE9BQU87QUFDM0IsVUFBSSwyQ0FBYSxhQUFhO0FBQzVCLDBCQUFrQixZQUFZLHNCQUFzQixDQUFDO0FBQUEsTUFDdkQ7QUFBQSxJQUNGO0FBR0EsVUFBTSxhQUFhLHVCQUFzQkM7QUFBQSxNQUN2QztBQUFBLE1BQ0EsV0FBVztBQUFBLE1BQ1gsUUFBUTtBQUFBLE1BQ1I7QUFBQSxNQUNBO0FBQUEsSUFDRjtBQUdBLDJCQUFzQkMsR0FBNkIsWUFBWSxPQUFPO0FBR3RFLFFBQUksV0FBVyxTQUFTLEdBQUc7QUFDekIsaUJBQVcsS0FBSyx1QkFBc0JDLEVBQW1CO0FBQUEsSUFDM0Q7QUFFQSxRQUFJLG1CQUFtQixXQUFXLFNBQVM7QUFDM0MsUUFBSSx3QkFBd0IsV0FBVyxTQUFTO0FBQ2hELFFBQUksNEJBQTRCLFdBQVcsU0FBUztBQUNwRCxRQUFJLCtCQUErQixXQUFXLFNBQVM7QUFFdkQsYUFBUyxJQUFJLEdBQUcsSUFBSSxXQUFXLFFBQVEsS0FBSztBQUMxQyxZQUFNLFlBQVksV0FBVyxDQUFDO0FBQzlCLFlBQU0sZUFBZSxjQUFjLFNBQVM7QUFDNUMsVUFBSSxjQUFjO0FBQ2hCLDJCQUFtQixJQUFJO0FBQ3ZCO0FBQUEsTUFDRjtBQUNBLFlBQU0sa0JBQWtCLGtCQUFrQixTQUFTO0FBQ25ELFVBQUksaUJBQWlCO0FBQ25CLDJCQUFtQixJQUFJO0FBQ3ZCO0FBQUEsTUFDRjtBQUNBLFlBQU0scUJBQXFCLHFCQUFxQixTQUFTO0FBQ3pELFVBQUksb0JBQW9CO0FBQ3RCLDJCQUFtQixJQUFJO0FBQ3ZCO0FBQUEsTUFDRjtBQUFBLElBQ0Y7QUFFQSxhQUFTLElBQUksbUJBQW1CLEdBQUcsSUFBSSxXQUFXLFFBQVEsS0FBSztBQUM3RCxZQUFNLFlBQVksV0FBVyxDQUFDO0FBQzlCLFlBQU0sa0JBQWtCLGtCQUFrQixTQUFTO0FBQ25ELFVBQUksaUJBQWlCO0FBQ25CLGdDQUF3QixJQUFJO0FBQzVCO0FBQUEsTUFDRjtBQUNBLFlBQU0scUJBQXFCLHFCQUFxQixTQUFTO0FBQ3pELFVBQUksb0JBQW9CO0FBQ3RCLGdDQUF3QixJQUFJO0FBQzVCO0FBQUEsTUFDRjtBQUFBLElBQ0Y7QUFFQSxhQUFTLElBQUksd0JBQXdCLEdBQUcsSUFBSSxXQUFXLFFBQVEsS0FBSztBQUNsRSxZQUFNLFlBQVksV0FBVyxDQUFDO0FBQzlCLFlBQU0scUJBQXFCLHFCQUFxQixTQUFTO0FBQ3pELFVBQUksb0JBQW9CO0FBQ3RCLG9DQUE0QixJQUFJO0FBQ2hDO0FBQUEsTUFDRjtBQUFBLElBQ0Y7QUFRQSxRQUNFLG1CQUFtQixLQUNuQixPQUFPLE9BQU8sc0JBQ2QsY0FBYyxnQkFBZ0IsT0FBTyxZQUFZLG9CQUFvQixHQUNyRTtBQUNBLDZCQUFzQkMsR0FBNEIsWUFBWSxtQkFBbUIsR0FBRyxTQUFTLFVBQVU7QUFBQSxJQUN6RztBQUVBLFVBQU0sZ0JBQWdCLHVCQUFzQkMsR0FBc0IsVUFBVTtBQU01RSxVQUFNLG9CQUFvQixXQUFXO0FBQ3JDLFVBQU0sY0FBYyxrQkFBa0IsV0FBVztBQUNqRCxVQUFNLGtCQUFrQix3QkFBd0I7QUFDaEQsVUFBTSxzQkFBc0IsV0FBVyx3QkFBd0I7QUFDL0QsVUFBTSxzQkFDSixzQkFDQSxlQUNBLHFCQUFxQixXQUFXLG9CQUNoQyxvQkFBb0IsdUJBQ3BCLENBQUMsZ0JBQWdCLGVBQWUsR0FBRyxtQkFBbUIsR0FBRyxlQUFlO0FBQzFFLFVBQU0saUJBQWlCLFdBQVcsU0FBUztBQUMzQyxVQUFNLHFCQUNKLHNCQUNBLGVBQ0EsbUJBQW1CLFdBQVcsK0JBQStCLElBQUksdUJBQ2pFLDRCQUE0QiwwQkFDMUIsV0FBVyw0QkFBNEIsV0FBVyx5QkFDcEQsQ0FBQyxnQkFBZ0IsZUFBZSxpQkFBaUIsbUJBQW1CLHFCQUFxQixjQUFjO0FBQ3pHLGVBQVcsdUJBQXVCO0FBQ2xDLGVBQVcsc0JBQXNCO0FBRWpDLGVBQVcsbUJBQW1CO0FBQzlCLGVBQVcsd0JBQXdCO0FBQ25DLGVBQVcsNEJBQTRCO0FBQ3ZDLGVBQVcsK0JBQStCO0FBQzFDLGVBQVcscUJBQXFCO0FBR2hDLGVBQVcsa0JBQWtCO0FBRTdCLGVBQVcsc0NBQXNDLG1CQUFtQixlQUFlLE1BQU07QUFDekYsZUFBVyw2Q0FBNkMsZ0NBQWdDLE1BQU07QUFDOUYsZUFBVyx1Q0FBdUMsb0JBQW9CLGVBQWUsTUFBTTtBQUMzRixlQUFXLDZCQUE2QjtBQUN4QyxRQUFJLHVCQUF1QixvQkFBb0I7QUFDN0MsaUJBQVcsMkJBQTJCO0FBQUEsSUFDeEM7QUFFQSxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFlQSxPQUFlSixHQUNiLGlCQUNBLGdCQUNBLGVBQ0EsU0FDQSxvQkFDYTtBQTFlakI7QUEyZUksa0JBQWMsU0FBUztBQUV2QixRQUFJLFdBQVcsUUFBUSxXQUFXO0FBQ2xDLFFBQUksYUFBYSxZQUFZO0FBRTNCLGNBQVEsa0JBQWtCLEtBQUssQ0FBQztBQUNoQyxjQUFRLG1CQUFtQixLQUFLLENBQUM7QUFDakMsY0FBUSxlQUFlLG9CQUFJLFFBQVE7QUFDbkMsY0FBUSxpQkFBaUIsb0JBQUksUUFBUTtBQUNyQyxpQkFBVztBQUFBLElBQ2I7QUFDQSxZQUFRLFdBQVc7QUFDbkIsWUFBUSxvQkFBb0I7QUFDNUIsVUFBTSxnQ0FBZ0MsUUFBUTtBQUM5QyxrQ0FBOEIsU0FBUztBQUN2QyxZQUFRLFlBQVksRUFBRSx1QkFBc0JLO0FBSzVDLFVBQU0sMEJBQTBCLG1CQUFtQixRQUFRLHVCQUFzQjtBQUNqRixRQUFJO0FBQ0osUUFBSSx5QkFBeUI7QUFDM0Isc0JBQWdCLGNBQWM7QUFDOUIsZ0JBQVUsZ0JBQWdCO0FBQUEsSUFDNUI7QUFFQSxhQUFTLElBQUksR0FBRyxJQUFJLGVBQWUsUUFBUSxLQUFLO0FBQzlDLFlBQU0sZ0JBQWdCLGVBQWUsQ0FBQztBQUN0QyxVQUFJLENBQUMsY0FBYyxVQUFVO0FBQzNCO0FBQUEsTUFDRjtBQUdBLFlBQU0sU0FBUyxjQUFjO0FBQzdCLFVBQUksVUFBVSxNQUFNO0FBQ2xCO0FBQUEsTUFDRjtBQUNBLFlBQU0sYUFBYSxPQUFPLGNBQWM7QUFDeEMsY0FBUSxxQkFBcUIsdUJBQXNCQztBQUFBLFFBQ2pELFFBQVE7QUFBQSxRQUNSLGNBQWM7QUFBQSxRQUNkO0FBQUEsTUFDRjtBQUNBLFVBQUksd0JBQXNCLG1CQUFjLFNBQWQsbUJBQW9CLG9CQUFtQixNQUFNO0FBRXJFLG1CQUFXLFlBQVk7QUFDdkIsY0FBTSxXQUFXLGNBQWMsT0FBTyxpQkFBaUI7QUFDdkQsWUFBSSxhQUFhLFFBQVc7QUFJMUIsY0FBSSxVQUFVLFdBQVc7QUFDekIsY0FBSSxXQUFXLFdBQVcsUUFBUSxjQUFjLE9BQU8sWUFBWSxNQUFNLE1BQU0scUJBQXFCO0FBQ2xHLHNCQUFVLFFBQVEsUUFBUSxhQUFhO0FBQUEsVUFDekM7QUFDQSxtQkFBUyxZQUFZLENBQUM7QUFBQSxRQUN4QjtBQUNBLCtCQUFzQkMsR0FBa0MsZUFBZSxpQkFBaUIsYUFBYTtBQUNyRywrQkFBc0JDLEdBQW1CLGVBQWUsU0FBUyxRQUFRO0FBQ3pFO0FBQUEsTUFDRjtBQUNBLFVBQUksQ0FBQyxXQUFXLFdBQVc7QUFDekIsK0JBQXNCQyxHQUFvQixTQUFTLGNBQWMsV0FBVyxRQUFRO0FBQ3BGLCtCQUFzQkMsR0FBMkIsZUFBZSxPQUFPO0FBQ3ZFO0FBQUEsTUFDRjtBQUVBLFVBQUksV0FBVyxNQUFNO0FBQ25CLGNBQU0sb0JBQW9CLGNBQWMsT0FBTyxZQUFZLE1BQU0sTUFBTTtBQUN2RSxjQUFNLFVBQVUsb0JBQW9CLE9BQU8sUUFBUSxRQUFRLGFBQWE7QUFDeEUsbUJBQVcsWUFBWSxDQUFDO0FBQ3hCLGNBQU0sV0FBVyxjQUFjLE9BQU8saUJBQWlCO0FBQ3ZELFlBQUksYUFBYSxRQUFXO0FBQzFCLG1CQUFTLFlBQVksQ0FBQztBQUFBLFFBQ3hCO0FBQ0EsWUFBSSxDQUFDLFNBQVM7QUFDWixpQ0FBc0JELEdBQW9CLFNBQVMsY0FBYyxXQUFXLFFBQVE7QUFDcEYsaUNBQXNCQyxHQUEyQixlQUFlLE9BQU87QUFDdkU7QUFBQSxRQUNGO0FBQUEsTUFDRjtBQUVBLDZCQUFzQkgsR0FBa0MsZUFBZSxpQkFBaUIsYUFBYTtBQUNyRyw2QkFBc0JDLEdBQW1CLGVBQWUsU0FBUyxRQUFRO0FBQUEsSUFDM0U7QUFFQSwyQkFBc0JHLEdBQXVCLGdCQUFnQixTQUFTLFNBQVMsVUFBVSxrQkFBa0I7QUFDM0csMkJBQXNCQyxHQUEwQyxpQkFBaUIsZUFBZSxTQUFTLFFBQVE7QUFFakgsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBZUEsT0FBZUQsR0FDYixnQkFDQSxTQUNBLFNBQ0EsVUFDQSxvQkFDQTtBQUNBLGFBQVMsSUFBSSxHQUFHLElBQUksZUFBZSxRQUFRLEtBQUs7QUFDOUMsWUFBTSxnQkFBZ0IsZUFBZSxDQUFDO0FBQ3RDLFVBQUksQ0FBQyxjQUFjLFVBQVU7QUFDM0I7QUFBQSxNQUNGO0FBQ0EsWUFBTSxPQUFPLGNBQWM7QUFDM0IsVUFBSSxTQUFTLFFBQVc7QUFDdEI7QUFBQSxNQUNGO0FBQ0EsVUFBSSxzQkFBc0IsS0FBSyxnQkFBZ0I7QUFDN0M7QUFBQSxNQUNGO0FBQ0EsWUFBTSxXQUFXLEtBQUs7QUFDdEIsVUFBSSxTQUFTLFVBQVUsS0FBSyxRQUFRLGFBQWEsSUFBSSxJQUFJLE1BQU0sVUFBVTtBQUN2RTtBQUFBLE1BQ0Y7QUFDQSxjQUFRLGFBQWEsSUFBSSxNQUFNLFFBQVE7QUFFdkMsZUFBUyxJQUFJLEdBQUcsSUFBSSxTQUFTLFFBQVEsS0FBSztBQUN4QyxjQUFNLFVBQVUsU0FBUyxDQUFDO0FBQzFCLGNBQU0sWUFBWSxRQUFRO0FBQzFCLFlBQUksWUFBWSxRQUFRLG1CQUFtQixVQUFVLFFBQVEsbUJBQW1CLFNBQVMsTUFBTSxVQUFVO0FBQ3ZHO0FBQUEsUUFDRjtBQUNBLFlBQUksVUFBVSxRQUFRLGNBQWMsRUFBRTtBQUN0QyxZQUFJLFdBQVcsV0FBVyxRQUFRLFFBQVEsWUFBWSxNQUFNLE1BQU0scUJBQXFCO0FBQ3JGLG9CQUFVLFFBQVEsUUFBUSxRQUFRLFFBQVEsQ0FBQztBQUFBLFFBQzdDO0FBQ0EsWUFBSSxDQUFDLFNBQVM7QUFDWixpQ0FBc0JGLEdBQW9CLFNBQVMsV0FBVyxRQUFRO0FBQUEsUUFDeEU7QUFBQSxNQUNGO0FBQUEsSUFDRjtBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsT0FBZUMsR0FBMkIsZUFBOEIsU0FBa0M7QUFDeEcsVUFBTSxPQUFPLGNBQWM7QUFDM0IsUUFBSSxTQUFTLFVBQWEsS0FBSyxrQkFBa0IsU0FBUyxHQUFHO0FBQzNELGNBQVEsOEJBQThCLEtBQUssYUFBYTtBQUFBLElBQzFEO0FBQUEsRUFDRjtBQUFBLEVBRUEsT0FBZUYsR0FBbUIsZUFBOEIsU0FBa0MsVUFBa0I7QUFDbEgsVUFBTSxPQUFPLGNBQWM7QUFDM0IsUUFBSSxTQUFTLFFBQVc7QUFDdEIsY0FBUSxlQUFlLElBQUksTUFBTSxRQUFRO0FBQUEsSUFDM0M7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQWVBLE9BQWVJLEdBQ2IsaUJBQ0EsZUFDQSxTQUNBLFVBQ0E7QUFDQSxVQUFNLGlCQUFpQixRQUFRO0FBQy9CLFVBQU0sb0JBQW9CLFFBQVE7QUFDbEMsYUFBUyxJQUFJLEdBQUcsSUFBSSxlQUFlLFFBQVEsS0FBSztBQUM5QyxZQUFNLGdCQUFnQixlQUFlLENBQUM7QUFDdEMsWUFBTSxPQUFPLGNBQWM7QUFDM0IsVUFBSSxTQUFTLFVBQWEsUUFBUSxlQUFlLElBQUksSUFBSSxNQUFNLFVBQVU7QUFDdkU7QUFBQSxNQUNGO0FBRUEsY0FBUSxlQUFlLElBQUksTUFBTSxRQUFRO0FBQ3pDLFlBQU0sWUFBWSxLQUFLO0FBQ3ZCLFVBQUkscUJBQXFCO0FBQ3pCLGVBQVMsSUFBSSxHQUFHLElBQUksVUFBVSxRQUFRLEtBQUs7QUFDekMsY0FBTSxZQUFZLFVBQVUsQ0FBQyxFQUFFO0FBQy9CLFlBQUksYUFBYSxrQkFBa0IsVUFBVSxrQkFBa0IsU0FBUyxNQUFNLFVBQVU7QUFDdEYsK0JBQXFCO0FBQ3JCO0FBQUEsUUFDRjtBQUFBLE1BQ0Y7QUFDQSxVQUFJLG9CQUFvQjtBQUN0QiwrQkFBc0JMLEdBQWtDLGVBQWUsaUJBQWlCLGFBQWE7QUFBQSxNQUN2RztBQUFBLElBQ0Y7QUFDQSxtQkFBZSxTQUFTO0FBQUEsRUFDMUI7QUFBQSxFQUVBLE9BQWVFLEdBQW9CLFNBQWtDLFdBQXNCLFVBQWtCO0FBQzNHLFlBQVEsb0JBQW9CLHVCQUFzQkgsR0FBYyxRQUFRLG1CQUFtQixXQUFXLFFBQVE7QUFDOUcsWUFBUTtBQUFBLEVBQ1Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsT0FBZUEsR0FBYyxPQUFvQixXQUFzQixVQUErQjtBQUNwRyxRQUFJLFNBQVM7QUFDYixRQUFJLGFBQWEsTUFBTSxRQUFRO0FBQzdCLGVBQVMsSUFBSSxZQUFZLEtBQUssSUFBSSxZQUFZLEdBQUcsTUFBTSxTQUFTLEdBQUcsRUFBRSxDQUFDO0FBQ3RFLGFBQU8sSUFBSSxLQUFLO0FBQUEsSUFDbEI7QUFDQSxXQUFPLFNBQVMsSUFBSTtBQUNwQixXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUUEsT0FBTyxvQkFBb0IsUUFBZ0IsWUFBaUM7QUFDMUUsUUFDRSxDQUFDLE9BQU8sT0FBTyx1QkFDZixDQUFDLHVCQUFzQiw0QkFDdkIsQ0FBQyxjQUFjLGdCQUFnQixPQUFPLFlBQVksb0JBQW9CLEtBQ3RFLFdBQVcsMEJBQTBCLEdBQ3JDO0FBQ0EsYUFBTztBQUFBLElBQ1Q7QUFFQSxVQUFNLGNBQWMsT0FBTztBQUMzQixRQUFJLFdBQVcsa0JBQWlCLDJDQUFhLGdCQUFlLFlBQVksWUFBWSxHQUFHO0FBQ3JGLGFBQU87QUFBQSxJQUNUO0FBQ0EsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBU0EsT0FBTyx5QkFBeUIsWUFBMEQ7QUFDeEYsVUFBTSxVQUFVLHVCQUFzQk8sR0FBaUIsSUFBSSxVQUFVO0FBQ3JFLFFBQUksWUFBWSxVQUFhLFFBQVEsYUFBYSxHQUFHO0FBQ25ELGFBQU87QUFBQSxJQUNUO0FBQ0EsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPQSxPQUFlTixHQUNiLGVBQ0EsaUJBQ0EsZUFDQTtBQUNBLFVBQU0sT0FBTyxjQUFjO0FBQzNCLFFBQUksU0FBUyxRQUFXO0FBQ3RCO0FBQUEsSUFDRjtBQUNBLFVBQU0saUJBQWlCLEtBQUs7QUFDNUIsVUFBTSxpQkFBaUIsZUFBZTtBQUN0QyxRQUFJO0FBQ0osYUFBUyxJQUFJLEdBQUcsSUFBSSxnQkFBZ0IsS0FBSztBQUN2QyxZQUFNLFlBQVksZUFBZSxDQUFDO0FBQ2xDLG9CQUFjLEtBQUssU0FBUztBQUM1QixVQUFJLFFBQVEsU0FBUyxHQUFHO0FBQ3RCLG9EQUFjLGNBQWMsY0FBYyxlQUFlO0FBQ3pELGtCQUFVLGFBQWE7QUFBQSxNQUN6QjtBQUFBLElBQ0Y7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT0EsT0FBZU4sR0FBNkIsWUFBeUIsU0FBa0M7QUFDckcsVUFBTSxTQUFTLFdBQVc7QUFDMUIsUUFBSSxVQUFVLEdBQUc7QUFDZjtBQUFBLElBQ0Y7QUFFQSxRQUFJLFFBQVEsUUFBUTtBQUNwQixRQUFJLFlBQVksUUFBUSxZQUFZO0FBQ3BDLFFBQUksY0FBYyxZQUFZO0FBRTVCLFlBQU0sS0FBSyxDQUFDO0FBQ1osa0JBQVk7QUFBQSxJQUNkO0FBQ0EsWUFBUSxZQUFZO0FBRXBCLFFBQUksZUFBZTtBQUNuQixhQUFTLElBQUksR0FBRyxJQUFJLFFBQVEsS0FBSztBQUMvQixZQUFNLFlBQVksV0FBVyxDQUFDO0FBQzlCLFlBQU0sZUFBZSxVQUFVO0FBQy9CLFVBQUksZUFBZSxHQUFHO0FBQ3BCLG1CQUFXLGNBQWMsSUFBSTtBQUM3QjtBQUFBLE1BQ0Y7QUFDQSxVQUFJLGdCQUFnQixNQUFNLFFBQVE7QUFFaEMsY0FBTSxXQUFXLElBQUksWUFBWSxLQUFLLElBQUksZUFBZSxHQUFHLE1BQU0sU0FBUyxHQUFHLEVBQUUsQ0FBQztBQUNqRixpQkFBUyxJQUFJLEtBQUs7QUFDbEIsZ0JBQVEsUUFBUTtBQUNoQixnQkFBUTtBQUFBLE1BQ1Y7QUFDQSxVQUFJLE1BQU0sWUFBWSxNQUFNLFdBQVc7QUFDckM7QUFBQSxNQUNGO0FBQ0EsWUFBTSxZQUFZLElBQUk7QUFDdEIsaUJBQVcsY0FBYyxJQUFJO0FBQUEsSUFDL0I7QUFDQSxlQUFXLFNBQVM7QUFBQSxFQUN0QjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVVBLE9BQWVFLEdBQ2IsWUFDQSxhQUNBLFNBQ0EsWUFDQTtBQTMwQko7QUE0MEJJLFVBQU0sUUFBUSxRQUFRO0FBQ3RCLFFBQUksTUFBTSxTQUFTLGFBQWE7QUFDOUIsZUFBUyxJQUFJLE1BQU0sUUFBUSxJQUFJLGFBQWEsS0FBSztBQUMvQyxjQUFNLEtBQUssRUFBRSxXQUFXLE1BQU0sU0FBUyxHQUFHLE9BQU8sR0FBRyxPQUFPLEVBQUUsQ0FBQztBQUFBLE1BQ2hFO0FBQUEsSUFDRixPQUFPO0FBQ0wsWUFBTSxTQUFTO0FBQUEsSUFDakI7QUFDQSxRQUFJLDBCQUEwQjtBQUM5QixRQUFJLGNBQWMsR0FBRztBQUNuQixZQUFNLFlBQVksV0FBVyx1QkFBdUIsV0FBVyxDQUFDLENBQUMsRUFBRSxZQUFZO0FBQy9FLGVBQVMsSUFBSSxHQUFHLElBQUksYUFBYSxLQUFLO0FBQ3BDLGNBQU0sT0FBTyxXQUFXLHVCQUF1QixXQUFXLENBQUMsQ0FBQyxFQUFFLFlBQVk7QUFDMUUsWUFBSSxDQUFDLHNCQUFzQixXQUFXLElBQUksR0FBRztBQUMzQyxvQ0FBMEI7QUFDMUI7QUFBQSxRQUNGO0FBQUEsTUFDRjtBQUFBLElBQ0Y7QUFDQSxRQUFJLFVBQVU7QUFDZCxhQUFTLElBQUksR0FBRyxJQUFJLGFBQWEsS0FBSztBQUNwQyxZQUFNLFlBQVksV0FBVyxDQUFDO0FBQzlCLFlBQU0sV0FBVyxXQUFXLHVCQUF1QixTQUFTO0FBQzVELFlBQU0sY0FBYyxTQUFTO0FBQzdCLFlBQU0sbUJBQ0osQ0FBQyx3QkFBd0IsV0FBVyxLQUFNLDJCQUEyQixDQUFDLHNCQUFzQixXQUFXO0FBQ3pHLFVBQUksa0JBQWtCO0FBQ3BCO0FBQUEsTUFDRjtBQUNBLFlBQU0sUUFBUSxNQUFNLENBQUM7QUFDckIsWUFBTSxZQUFZO0FBQ2xCLFlBQU0sVUFBVTtBQUNoQixZQUFNLFFBQVE7QUFDZCxZQUFNLFNBQVEsNEJBQXVCLFdBQVcsUUFBUSxNQUExQyxZQUErQyxFQUFFLFNBQVMsY0FBYztBQUN0RixVQUFJLGtCQUFrQjtBQUNwQjtBQUFBLE1BQ0Y7QUFBQSxJQUNGO0FBQ0EsVUFBTSxLQUFLLENBQUMsR0FBRyxNQUFNLEVBQUUsVUFBVSxFQUFFLFdBQVcsRUFBRSxRQUFRLEVBQUUsU0FBUyxFQUFFLFFBQVEsRUFBRSxLQUFLO0FBQ3BGLGFBQVMsSUFBSSxHQUFHLElBQUksYUFBYSxLQUFLO0FBQ3BDLGlCQUFXLENBQUMsSUFBSSxNQUFNLENBQUMsRUFBRTtBQUFBLElBQzNCO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFTQSxPQUFlRCxHQUFvQixHQUFjLEdBQWM7QUFDN0QsVUFBTSxRQUFRLEVBQUUsV0FBVyxFQUFFO0FBQzdCLFFBQUksVUFBVSxHQUFHO0FBQ2YsYUFBTztBQUFBLElBQ1Q7QUFDQSxXQUFPLFFBQVEsQ0FBQyxJQUFJLEVBQUUsYUFBYSxFQUFFLGFBQWE7QUFBQSxFQUNwRDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxPQUFlRSxHQUFzQixZQUF5QztBQUM1RSxVQUFNLGlCQUFpQixXQUFXO0FBQ2xDLFVBQU0sZ0JBQWdCLElBQUksTUFBb0IsaUJBQWlCLENBQUM7QUFDaEUsYUFBUyxJQUFJLEdBQUcsSUFBSSxnQkFBZ0IsS0FBSztBQUN2QyxvQkFBYyxDQUFDLElBQUksV0FBVyxDQUFDLEVBQUU7QUFBQSxJQUNuQztBQUNBLGtCQUFjLGNBQWMsSUFBSTtBQUNoQyxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUEsRUFHQSxPQUFlTCxHQUFpQixZQUFpRDtBQUMvRSxRQUFJLFVBQVUsdUJBQXNCYyxHQUFpQixJQUFJLFVBQVU7QUFDbkUsUUFBSSxZQUFZLFFBQVc7QUFDekIsZ0JBQVU7QUFBQSxRQUNSLFlBQVksQ0FBQztBQUFBLFFBQ2IsT0FBTyxJQUFJLFlBQVksRUFBRTtBQUFBLFFBQ3pCLFdBQVc7QUFBQSxRQUNYLG1CQUFtQixJQUFJLFlBQVksRUFBRTtBQUFBLFFBQ3JDLG9CQUFvQixJQUFJLFlBQVksRUFBRTtBQUFBLFFBQ3RDLGNBQWMsb0JBQUksUUFBUTtBQUFBLFFBQzFCLFVBQVU7QUFBQSxRQUNWLG1CQUFtQjtBQUFBLFFBQ25CLFdBQVc7QUFBQSxRQUNYLGlCQUFpQixDQUFDO0FBQUEsUUFDbEIsb0JBQW9CO0FBQUEsUUFDcEIsMEJBQTBCO0FBQUEsUUFDMUIsa0JBQWtCO0FBQUEsUUFDbEIsa0JBQWtCO0FBQUEsUUFDbEIsK0JBQStCLENBQUM7QUFBQSxRQUNoQyxnQkFBZ0Isb0JBQUksUUFBUTtBQUFBLE1BQzlCO0FBQ0EsNkJBQXNCQSxHQUFpQixJQUFJLFlBQVksT0FBTztBQUFBLElBQ2hFO0FBQ0EsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsT0FBTyxrQkFBa0IsUUFBZ0I7QUFDdkMsVUFBTSxZQUFZLE9BQU87QUFHekIsUUFBSSxXQUFXLHVCQUFzQkM7QUFDckMsUUFBSSxhQUFhLFVBQWEsdUJBQXNCQyxPQUFpQyxXQUFXO0FBQzlGLGlCQUFXLHVCQUFzQmxCLEdBQTRCLElBQUksU0FBUztBQUMxRSxVQUFJLGFBQWEsUUFBVztBQUUxQixjQUFNLGdCQUFnQixPQUFPLFlBQVk7QUFDekMsYUFBSyxhQUFhLEVBQUUsZUFBZSxPQUFPLENBQUM7QUFDM0MsbUJBQVcsdUJBQXNCQSxHQUE0QixJQUFJLFNBQVM7QUFDMUUsWUFBSSxhQUFhLFFBQVc7QUFDMUI7QUFBQSxRQUNGO0FBQUEsTUFDRjtBQUNBLDZCQUFzQmtCLEtBQStCO0FBQ3JELDZCQUFzQkQsS0FBc0I7QUFBQSxJQUM5QztBQUVBLGFBQVMsVUFBVTtBQUFBLEVBQ3JCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBYUEsT0FBTyxlQUFlO0FBQUEsSUFDcEI7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLEVBQ0YsR0FPWTtBQUVWLFdBQU8sdUJBQXNCakIsR0FDMUIsSUFBSSxPQUFPLFNBQVMsRUFDcEIsZUFBZSxlQUFlLFlBQVkscUJBQXFCLFlBQVksSUFBSTtBQUFBLEVBQ3BGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVNBLFVBQVU7QUFBQSxFQUFDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBT1gsaUJBQWlCLFlBQTZCO0FBQUEsRUFFOUM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsV0FBaUI7QUFDZixVQUFNLFNBQVM7QUFDZixTQUFLRCxHQUFtQjtBQUFBLEVBQzFCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVNBLHlCQUNFLE1BQ0EsaUJBQ0E7QUFBQSxJQUNBLE1BQU0sMkJBQTRCLEtBQUssWUFBb0I7QUFBQSxNQUN6RCxrQkFBa0I7QUFDaEIsZUFBTyxLQUFLO0FBQUEsVUFDVix1QkFBdUI7QUFBQSxRQUN6QjtBQUFBLE1BQ0Y7QUFBQSxJQUNGO0FBQ0EsZ0JBQVksTUFBTSxrQkFBa0I7QUFDcEMsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPQSxPQUFPLGtCQUFrQixRQUFzQjtBQUM3QyxVQUFNLFdBQVcsdUJBQXNCQyxHQUE0QixJQUFJLE9BQU8sU0FBUztBQUN2RixRQUFJLFlBQVksTUFBTTtBQUNwQixlQUFTLFFBQVE7QUFBQSxJQUNuQjtBQUNBLDJCQUFzQkEsR0FBNEIsT0FBTyxPQUFPLFNBQVM7QUFFekUsUUFBSSx1QkFBc0JrQixPQUFpQyxPQUFPLFdBQVc7QUFDM0UsNkJBQXNCQSxLQUErQjtBQUNyRCw2QkFBc0JELEtBQXNCO0FBQUEsSUFDOUM7QUFBQSxFQUNGO0FBQ0Y7QUF2N0JhLHVCQUNJakIsS0FBNkQsb0JBQUksSUFBSTtBQUR6RSx1QkFFSm1CLEtBQWtGLG9CQUFJLElBQUk7QUFGdEYsdUJBSUl0QixLQUFnQjtBQUpwQix1QkFLRywyQkFBMkI7QUFBQTtBQUw5Qix1QkFPSVcsS0FBcUI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBUHpCLHVCQWNJVixLQUErQyxvQkFBSSxJQUFJO0FBQUE7QUFkM0QsdUJBaUJJa0IsS0FBaUUsb0JBQUksUUFBUTtBQUFBO0FBakJqRix1QkFvQklFLEtBQTBDO0FBcEJwRCxJQUFNLHdCQUFOOyIsCiAgIm5hbWVzIjogWyJfX3VwZGF0ZUNvdW50IiwgIl9fcGVuZGluZ0xvYWRTZXQiLCAiX19jbGVhclBlbmRpbmdMb2FkIiwgIl9fY2dBcGlSZW5kZXJpbmdTdHJhdGVneU1hcCIsICJfX2VuZ2luZSIsICJfX2dldFNvcnRTY3JhdGNoIiwgIl9fY3VsbGluZ1dpdGhWaWV3RnJ1c3R1bSIsICJfX3JlbW92ZUR1cGxpY2F0ZWRQcmltaXRpdmVzIiwgIl9fY29tcGFyZVByaW1pdGl2ZXMiLCAiX19yZW9yZGVyT3BhcXVlRm9yTXVsdGlEcmF3IiwgIl9fY3JlYXRlUHJpbWl0aXZlVWlkcyIsICJfX2N1bGxpbmdJZENvdW50ZXIiLCAiX19zdGFtcEVudGl0eSIsICJfX2FwcGVuZFByaW1pdGl2ZXNPZk1lc2hDb21wb25lbnQiLCAiX19tYXJrTWVzaEFwcGVuZGVkIiwgIl9fc3RhbXBDdWxsZWRFbnRpdHkiLCAiX19kZWZlckN1bGxlZEluc3RhbmNlZE1lc2giLCAiX19jdWxsU2libGluZ0luc3RhbmNlcyIsICJfX2FwcGVuZFByaW1pdGl2ZXNPZkN1bGxlZEluc3RhbmNlZE1lc2hlcyIsICJfX3NvcnRTY3JhdGNoTWFwIiwgIl9fcHJlcmVuZGVyU3RyYXRlZ3kiLCAiX19wcmVyZW5kZXJTdHJhdGVneUVuZ2luZVVpZCIsICJfX3NoYWRlclByb2dyYW1IYW5kbGVPZlByaW1pdGl2ZU9iamVjdFVpZHMiXQp9Cg==
