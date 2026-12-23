// src/foundation/renderer/RenderPass.ts
import { flattenHierarchy } from "../components/SceneGraph/SceneGraphOps.js";
import { WellKnownComponentTIDs } from "../components/WellKnownComponentTIDs.js";
import { RnObject } from "../core/RnObject.js";
import { PrimitiveMode } from "../definitions/PrimitiveMode.js";
import { Primitive } from "../geometry/Primitive.js";
import { MutableVector4 } from "../math/MutableVector4.js";
import { Vector4 } from "../math/Vector4.js";
var _RenderPass = class _RenderPass extends RnObject {
  /**
   * Creates a new RenderPass instance.
   * Automatically assigns a unique render pass UID.
   */
  constructor(engine) {
    super();
    this.Wi = [];
    this.ty = [];
    this.ny = [];
    this.oy = [];
    this.py = [];
    this.my = /* @__PURE__ */ new Map();
    // Public RenderPass Settings
    /** Whether to clear the color buffer before rendering */
    this.toClearColorBuffer = false;
    /** Whether to clear the depth buffer before rendering */
    this.toClearDepthBuffer = true;
    /** Whether to clear the stencil buffer before rendering */
    this.toClearStencilBuffer = false;
    this.Ay = true;
    this.By = true;
    this.xy = 0;
    /** The color value used to clear the color buffer (RGBA format) */
    this.clearColor = Vector4.fromCopyArray([1, 1, 1, 1]);
    /** The depth value used to clear the depth buffer (typically 1.0 for far plane) */
    this.clearDepth = 1;
    /** The stencil value used to clear the stencil buffer */
    this.clearStencil = 0;
    /**
     * If this value is greater than 1, buffer-less rendering is performed with the specified number of vertices.
     * In this case, registered entities are ignored and not rendered.
     */
    this._drawVertexNumberForBufferLessRendering = 0;
    /** The primitive mode used for buffer-less rendering */
    this._primitiveModeForBufferLessRendering = PrimitiveMode.Triangles;
    // VR
    /** Whether VR rendering is enabled for this render pass */
    this.isVrRendering = true;
    /** Whether this render pass outputs for VR display */
    this.isOutputForVr = false;
    // Internal use
    /** @internal Last index of opaque primitives in the render queue */
    this._lastOpaqueIndex = -1;
    /** @internal Last index of translucent primitives in the render queue */
    this._lastTranslucentIndex = -1;
    /** @internal Last index of blend with Z-write primitives in the render queue */
    this._lastBlendWithZWriteIndex = -1;
    /** @internal Last index of blend without Z-write primitives in the render queue */
    this._lastBlendWithoutZWriteIndex = -1;
    /** @internal Array of last primitive UIDs for optimization */
    this._lastPrimitiveUids = [];
    /**
     * @internal Primitives in the same order as `_lastPrimitiveUids`, so the render strategy can
     * avoid a per-primitive repository lookup. Valid only while `_lastPrimitiveUids` is the array
     * the strategy was called with.
     */
    this._lastPrimitives = null;
    /** @internal Last transform components update count for change detection */
    this._lastTransformComponentsUpdateCount = -1;
    /** @internal Last camera controller components update count for change detection */
    this._lastCameraControllerComponentsUpdateCount = -1;
    /** @internal Last scene graph components update count for change detection */
    this._lastSceneGraphComponentsUpdateCount = -1;
    /** @internal Last multi-draw group version for change detection */
    this._lastMultiDrawGroupVersion = -1;
    /**
     * @internal Incremented when what the pass draws with changes without changing what it draws: a material override
     * (`setMaterial`, `setMaterialForPrimitive`, the buffer-less setters, a collected primitive override), the depth
     * test or the depth write mask. The sorted draw order depends on the materials (the WebGL2 multi-draw reorder), and
     * the WebGPU render bundles recorded before are not replayed.
     */
    this._drawStateVersion = 0;
    /** @internal Whether something was rendered in the previous frame */
    this._renderedSomethingBefore = true;
    /** @internal Whether the sort render result has changed */
    this._isChangedSortRenderResult = false;
    /** Whether to render opaque primitives contained in this render pass */
    this._toRenderOpaquePrimitives = true;
    /** Whether to render translucent primitives contained in this render pass */
    this._toRenderTranslucentPrimitives = true;
    /** Whether to render blend with Z-write primitives contained in this render pass */
    this._toRenderBlendWithZWritePrimitives = true;
    /** Whether to render blend without Z-write primitives contained in this render pass */
    this._toRenderBlendWithoutZWritePrimitives = true;
    /** Whether to render Effekseer effects in this render pass */
    this.toRenderEffekseerEffects = false;
    this.c = engine;
    this._dummyPrimitiveForBufferLessRendering = new Primitive(engine);
    this.Dy = ++_RenderPass.hl;
  }
  /**
   * The image-based lighting environment of the draws of this pass.
   *
   * @remarks
   * Every material drawn by this pass reads the IBL cube maps and settings of this environment. Undefined (the
   * default) or a destroyed environment draws without image-based lighting (the engine's empty environment).
   */
  get environment() {
    return this.sy;
  }
  set environment(environment) {
    if (this.sy === environment) {
      return;
    }
    this.sy = environment;
    this.c.environmentRepository._markBindingChanged();
  }
  /**
   * The environment that the draws of this pass read: {@link environment}, or the engine's empty environment when
   * it is undefined or destroyed.
   *
   * @internal
   */
  _getEffectiveEnvironment() {
    const environment = this.sy;
    if (environment == null || environment.isDestroyed) {
      return this.c.environmentRepository.empty;
    }
    return environment;
  }
  /**
   * Sets whether to render opaque primitives in this render pass.
   * @param toRender - True to render opaque primitives, false to skip them
   */
  setToRenderOpaquePrimitives(toRender) {
    this._toRenderOpaquePrimitives = toRender;
    this.wy();
  }
  /**
   * Sets whether to render blend without Z-write primitives in this render pass.
   * @param toRender - True to render blend without Z-write primitives, false to skip them
   */
  setToRenderBlendWithoutZWritePrimitives(toRender) {
    this._toRenderBlendWithoutZWritePrimitives = toRender;
    this.wy();
  }
  /**
   * Sets whether to render blend with Z-write primitives in this render pass.
   * @param toRender - True to render blend with Z-write primitives, false to skip them
   */
  setToRenderBlendWithZWritePrimitives(toRender) {
    this._toRenderBlendWithZWritePrimitives = toRender;
    this.wy();
  }
  /**
   * Sets whether to render translucent primitives in this render pass.
   * @param toRender - True to render translucent primitives, false to skip them
   */
  setToRenderTranslucentPrimitives(toRender) {
    this._toRenderTranslucentPrimitives = toRender;
    this.wy();
  }
  /**
   * Checks if this render pass is in buffer-less rendering mode.
   * @returns True if buffer-less rendering is enabled (vertex count > 0)
   */
  isBufferLessRenderingMode() {
    return this._drawVertexNumberForBufferLessRendering > 0;
  }
  /**
   * Configures this render pass for buffer-less rendering mode.
   * In buffer-less rendering, vertices are generated procedurally without vertex buffers.
   * This is useful for full-screen effects or procedural geometry.
   * When enabled, registered entities are ignored and not rendered.
   *
   * @param primitiveMode - The primitive mode to use for rendering
   * @param drawVertexNumberWithoutEntities - Number of vertices to generate and render
   * @param material - The material to use for rendering
   */
  setBufferLessRendering(primitiveMode, drawVertexNumberWithoutEntities, material) {
    this._primitiveModeForBufferLessRendering = primitiveMode;
    this._drawVertexNumberForBufferLessRendering = drawVertexNumberWithoutEntities;
    this.Cy(material);
    this._renderedSomethingBefore = true;
  }
  /**
   * Configures this render pass for full-screen buffer-less rendering.
   * This is a convenience method that sets up triangle-based full-screen rendering
   * with 3 vertices, commonly used for post-processing effects.
   *
   * @param material - The material to use for full-screen rendering
   */
  setBufferLessFullScreenRendering(material) {
    this._primitiveModeForBufferLessRendering = PrimitiveMode.Triangles;
    this._drawVertexNumberForBufferLessRendering = 3;
    this.Cy(material);
    this._renderedSomethingBefore = true;
  }
  /**
   * Creates a deep clone of this render pass.
   * All properties and collections are copied, creating an independent instance.
   *
   * @returns A new RenderPass instance that is a copy of this one
   */
  clone() {
    var _a, _b;
    const renderPass = new _RenderPass(this.c);
    renderPass.tryToSetUniqueName(`${this.uniqueName}_cloned`, true);
    renderPass.Wi = this.Wi.concat();
    renderPass.ty = this.ty.concat();
    renderPass.ny = this.ny.concat();
    renderPass.oy = this.oy.concat();
    renderPass.py = this.py.concat();
    renderPass.ky = this.ky;
    renderPass.ry = this.ry;
    renderPass.ly = this.ly;
    renderPass.qy = (_a = this.qy) == null ? void 0 : _a.clone();
    renderPass.toClearColorBuffer = this.toClearColorBuffer;
    renderPass.toClearDepthBuffer = this.toClearDepthBuffer;
    renderPass.toClearStencilBuffer = this.toClearStencilBuffer;
    renderPass.isDepthTest = this.isDepthTest;
    renderPass.clearColor = this.clearColor.clone();
    renderPass.clearDepth = this.clearDepth;
    renderPass.clearStencil = this.clearStencil;
    renderPass.xy = this.xy;
    renderPass.cameraComponent = this.cameraComponent;
    renderPass.sy = this.sy;
    renderPass.Gl = this.Gl;
    renderPass.my = new Map(this.my);
    renderPass.isVrRendering = this.isVrRendering;
    renderPass.isOutputForVr = this.isOutputForVr;
    renderPass._toRenderOpaquePrimitives = this._toRenderOpaquePrimitives;
    renderPass._toRenderTranslucentPrimitives = this._toRenderTranslucentPrimitives;
    renderPass._toRenderBlendWithoutZWritePrimitives = this._toRenderBlendWithoutZWritePrimitives;
    renderPass.uy = this.uy;
    renderPass.vy = this.vy;
    renderPass.yy = (_b = this.yy) == null ? void 0 : _b.concat();
    renderPass._lastOpaqueIndex = this._lastOpaqueIndex;
    renderPass._lastTranslucentIndex = this._lastTranslucentIndex;
    renderPass._lastBlendWithZWriteIndex = this._lastBlendWithZWriteIndex;
    renderPass._lastBlendWithoutZWriteIndex = this._lastBlendWithoutZWriteIndex;
    renderPass._lastPrimitiveUids = this._lastPrimitiveUids.concat();
    renderPass._drawStateVersion = this._drawStateVersion;
    renderPass._lastTransformComponentsUpdateCount = this._lastTransformComponentsUpdateCount;
    renderPass._lastCameraControllerComponentsUpdateCount = this._lastCameraControllerComponentsUpdateCount;
    renderPass._lastSceneGraphComponentsUpdateCount = this._lastSceneGraphComponentsUpdateCount;
    renderPass._renderedSomethingBefore = this._renderedSomethingBefore;
    renderPass._isChangedSortRenderResult = this._isChangedSortRenderResult;
    return renderPass;
  }
  /**
   * Sets a function to be called before each render operation.
   * This can be used for custom setup logic before rendering begins.
   *
   * @param func - The function to call before rendering
   */
  setPreRenderFunction(func) {
    this.uy = func;
  }
  /**
   * Sets a function to be called after each render operation.
   * This can be used for custom cleanup logic after rendering completes.
   *
   * @param func - The function to call after rendering
   */
  setPostRenderFunction(func) {
    this.vy = func;
  }
  /**
   * Executes the pre-render function if one has been set.
   * This method is called internally by the rendering system.
   *
   * @internal
   */
  doPreRender() {
    if (this.uy != null) {
      this.uy();
    }
  }
  /**
   * Executes the post-render function if one has been set.
   * This method is called internally by the rendering system.
   *
   * @internal
   */
  doPostRender() {
    if (this.vy != null) {
      this.vy();
    }
  }
  /**
   * Adds entities to be rendered in this render pass.
   * The entities and their hierarchies are flattened and collected for rendering.
   * Duplicate entities are automatically eliminated.
   *
   * @param entities - An array of scene graph entities to add
   */
  addEntities(entities) {
    for (const entity of entities) {
      if (entity === void 0) {
        continue;
      }
      const sceneGraphComponent = entity.getSceneGraph();
      this.ty.push(sceneGraphComponent);
      const collectedSgComponents = flattenHierarchy(sceneGraphComponent, false);
      const collectedEntities = collectedSgComponents.map((sg) => sg.entity).filter((e) => e != null);
      const map = this.Wi.concat(collectedEntities).reduce((map2, entity2) => {
        map2.set(entity2.entityUID, entity2);
        return map2;
      }, /* @__PURE__ */ new Map());
      this.Wi = Array.from(map.values());
    }
    this.wy();
    this.ny = [];
    this.Hy();
  }
  /**
   * Recalculates and updates the mesh components collections.
   * This includes both the complete list and the optimized list based on rendering flags.
   *
   * @private
   */
  wy() {
    this.oy = [];
    this.py = [];
    this.Iy();
  }
  /**
   * Gets the list of all entities in this render pass.
   * @returns An array of scene graph entities
   */
  get entities() {
    return this.Wi;
  }
  /**
   * Removes all entities from this render pass and clears related collections.
   * This effectively empties the render pass of all renderable content.
   *
   * @remarks
   * `__sceneGraphDirectlyAdded` must be cleared together with the other collections:
   * `addEntities` appends to it on every call, and `processAuto`-style callers call
   * `clearEntities` + `addEntities` once per frame. Leaving it untouched makes it grow
   * by the entity count every frame (keeping every scene graph it ever saw alive) and
   * makes `sceneTopLevelGraphComponents` retain the roots of previously cleared entities.
   */
  clearEntities() {
    this.oy = [];
    this.py = [];
    this.ny = [];
    this.ty = [];
    this.Wi = [];
  }
  /**
   * Collects and organizes the top-level scene graph components.
   * This method traverses the hierarchy to find root-level components.
   *
   * @private
   */
  Hy() {
    const goToTopLevel = (sg) => {
      if (sg.parent) {
        goToTopLevel(sg.parent);
      }
      return sg;
    };
    this.ny = this.ty.map((sg) => {
      return goToTopLevel(sg);
    });
    const set = new Set(this.ny);
    this.ny = Array.from(set);
  }
  /**
   * Collects mesh components from entities and creates optimized collections.
   * The optimized collection excludes components based on rendering flags.
   *
   * @private
   */
  Iy() {
    this.oy = [];
    this.py = [];
    for (const entity of this.Wi) {
      const meshComponent = entity.getComponentByComponentTID(WellKnownComponentTIDs.MeshComponentTID);
      if (meshComponent != null && meshComponent.mesh != null) {
        this.oy.push(meshComponent);
        if (!this._toRenderOpaquePrimitives && meshComponent.mesh.isExistOpaque()) {
          continue;
        }
        if (!this._toRenderTranslucentPrimitives && meshComponent.mesh.isExistTranslucent()) {
          continue;
        }
        if (!this._toRenderBlendWithZWritePrimitives && meshComponent.mesh.isExistBlendWithZWrite()) {
          continue;
        }
        if (!this._toRenderBlendWithoutZWritePrimitives && meshComponent.mesh.isExistBlendWithoutZWrite()) {
          continue;
        }
        this.py.push(meshComponent);
      }
    }
  }
  /**
   * Gets all mesh components from entities in this render pass.
   * This includes all mesh components regardless of rendering flags.
   *
   * @returns An array of all mesh components
   */
  get meshComponents() {
    return this.oy;
  }
  /**
   * Gets the optimized mesh components collection for rendering.
   * This collection is filtered based on the rendering flags for different primitive types.
   *
   * @returns An array of mesh components that should be rendered
   * @internal
   */
  get _optimizedMeshComponents() {
    return this.py;
  }
  /**
   * Gets all top-level scene graph components in this render pass.
   * These are the root components of the scene graph hierarchies.
   *
   * @returns An array of top-level scene graph components
   */
  get sceneTopLevelGraphComponents() {
    return this.ny;
  }
  /**
   * Sets the target framebuffer for this render pass.
   * If multiple render passes share a framebuffer, they will render to the same target.
   * Setting a framebuffer automatically configures the viewport to match the framebuffer size.
   *
   * @param framebuffer - The framebuffer to render to, or undefined to render to the default framebuffer
   */
  setFramebuffer(framebuffer) {
    this.ky = framebuffer;
    if (framebuffer != null) {
      this.setViewport(Vector4.fromCopyArray([0, 0, framebuffer.width, framebuffer.height]));
    } else {
      this.qy = void 0;
    }
  }
  /**
   * Sets the color attachment targets for rendering.
   * This specifies which color attachments of the framebuffer should be rendered to.
   *
   * @param indeces - Array of render buffer target enums, or undefined to use default targets
   */
  setRenderTargetColorAttachments(indeces) {
    this.yy = indeces;
  }
  /**
   * Gets the current render target color attachments.
   * @returns Array of render buffer target enums, or undefined if using defaults
   */
  getRenderTargetColorAttachments() {
    return this.yy;
  }
  /**
   * Gets the current framebuffer assigned to this render pass.
   * @returns The framebuffer, or undefined if rendering to the default framebuffer
   */
  getFramebuffer() {
    return this.ky;
  }
  /**
   * Removes the current framebuffer assignment.
   * After calling this, the render pass will render to the default framebuffer.
   */
  removeFramebuffer() {
    this.ky = void 0;
  }
  /**
   * Sets the viewport for this render pass.
   * The viewport defines the rectangular area of the framebuffer that will be rendered to.
   *
   * @param vec - A Vector4 containing (x, y, width, height) of the viewport
   */
  setViewport(vec) {
    if (this.qy != null) {
      this.qy.copyComponents(vec);
    } else {
      this.qy = MutableVector4.fromCopyArray([vec.x, vec.y, vec.z, vec.w]);
    }
  }
  /**
   * Gets the current viewport settings.
   * @returns A Vector4 containing (x, y, width, height) of the viewport, or undefined if not set
   */
  getViewport() {
    let viewport = this.qy;
    if (viewport != null) {
      viewport = _RenderPass.Gy.copyComponents(viewport);
    }
    return viewport;
  }
  /**
   * Sets a scissor rectangle that limits rendering to the given pixels.
   *
   * The rectangle is in render-target pixels with a top-left origin. It is a
   * culling hint (for example, the screen projection of an SDF's world AABB), so
   * backends that cannot apply it simply render the whole target.
   *
   * @param rect - The scissor rectangle, or undefined to render the whole target
   */
  setScissorRect(rect) {
    if (rect == null) {
      this.zy = void 0;
      return;
    }
    this.zy = {
      x: Math.floor(rect.x),
      y: Math.floor(rect.y),
      width: Math.max(0, Math.floor(rect.width)),
      height: Math.max(0, Math.floor(rect.height))
    };
  }
  /**
   * Gets the scissor rectangle of this pass.
   * @returns The scissor rectangle, or undefined when the whole target is rendered
   */
  getScissorRect() {
    return this.zy;
  }
  /**
   * Sets the resolve framebuffer for multisampling.
   * The resolve framebuffer is used as the destination when resolving multisampled content.
   *
   * @param framebuffer - The resolve framebuffer, or undefined to disable resolving
   */
  setResolveFramebuffer(framebuffer) {
    this.ry = framebuffer;
  }
  /**
   * Gets the current resolve framebuffer.
   * @returns The resolve framebuffer, or undefined if not set
   */
  getResolveFramebuffer() {
    return this.ry;
  }
  /**
   * Sets the secondary resolve framebuffer.
   * This can be used for additional resolve operations or multi-target resolving.
   *
   * @param framebuffer - The secondary resolve framebuffer, or undefined to disable
   */
  setResolveFramebuffer2(framebuffer) {
    this.ly = framebuffer;
  }
  /**
   * Gets the current secondary resolve framebuffer.
   * @returns The secondary resolve framebuffer, or undefined if not set
   */
  getResolveFramebuffer2() {
    return this.ly;
  }
  /**
   * Copies the main framebuffer content to both resolve framebuffers using WebGL.
   * This method handles the blit operations for multisampling resolve.
   *
   * @internal
   */
  _copyFramebufferToResolveFramebuffersWebGL() {
    this.Fy(this.ry);
    this.Fy(this.ly);
  }
  /**
   * Internal helper method for copying framebuffer content to a resolve framebuffer.
   *
   * @param resolveFrameBuffer - The target resolve framebuffer
   * @private
   */
  Fy(resolveFrameBuffer) {
    if (resolveFrameBuffer == null) {
      return;
    }
    const repo = this.c.webglResourceRepository;
    const webGLResourceFrameBuffer = repo.getWebGLResource(this.ky.cgApiResourceUid);
    const webGLResourceResolveFramebuffer = repo.getWebGLResource(
      resolveFrameBuffer.cgApiResourceUid
    );
    if (webGLResourceFrameBuffer == null || webGLResourceResolveFramebuffer == null) {
      return;
    }
    const glw = repo.currentWebGLContextWrapper;
    const gl = glw.getRawContextAsWebGL2();
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, webGLResourceFrameBuffer);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, webGLResourceResolveFramebuffer);
    gl.blitFramebuffer(
      0,
      0,
      this.ky.width,
      this.ky.height,
      0,
      0,
      resolveFrameBuffer.width,
      resolveFrameBuffer.height,
      gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT,
      gl.NEAREST
    );
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  }
  /**
   * Copies texture data from the first resolve framebuffer to the second using WebGPU.
   * This method handles texture copying operations for WebGPU-based rendering.
   *
   * @internal
   */
  _copyResolve1ToResolve2WebGpu() {
    var _a, _b;
    const source = (_a = this.ry) != null ? _a : this.ky;
    if (source == null || this.ly == null) {
      return;
    }
    const webGpuResourceRepository = this.c.webGpuResourceRepository;
    for (let i = 0; i < source.colorAttachments.length; i++) {
      if (source.colorAttachments[i] == null || this.ly.colorAttachments[i] == null || !(source.colorAttachments[i]._textureResourceUid >= 0) || // A multisampled attachment cannot be copied (it needs a resolve target).
      ((_b = source.colorAttachments[i].sampleCount) != null ? _b : 1) > 1 || this.ly.colorAttachments[i]._textureResourceUid === -1) {
        continue;
      }
      webGpuResourceRepository.copyTextureData(
        source.colorAttachments[i]._textureResourceUid,
        this.ly.colorAttachments[i]._textureResourceUid
      );
    }
  }
  /**
   * Associates a specific material with a primitive for this render pass.
   * When rendering the specified primitive, the render pass will use this material
   * instead of the primitive's default material.
   *
   * @param material - The material to use for the primitive
   * @param primitive - The target primitive to override the material for
   */
  setMaterialForPrimitive(material, primitive) {
    var _a;
    if (((_a = this.my.get(primitive.objectUID)) == null ? void 0 : _a.deref()) === material) {
      return;
    }
    this.my.set(primitive.objectUID, new WeakRef(material));
    this._drawStateVersion++;
    _RenderPass.Jy().register(material, {
      renderPassRef: new WeakRef(this),
      primitiveObjectUID: primitive.objectUID
    });
  }
  /**
   * Sets a default material for all primitives in this render pass.
   * This material will be used for any primitive that doesn't have a specific
   * material override set via setMaterialForPrimitive().
   *
   * @param material - The default material to use for all primitives
   */
  setMaterial(material) {
    this.Cy(material);
  }
  /**
   * The stencil reference of the draws of this pass (0 to 255): the value their material's `renderState.stencil`
   * compares with and writes with `'replace'`. Defaults to 0. A pass that needs other references is split into passes.
   */
  get stencilReference() {
    return this.xy;
  }
  set stencilReference(value) {
    if (!Number.isInteger(value) || value < 0 || value > 255) {
      throw new TypeError(`RenderPass.stencilReference must be an integer from 0 to 255, but ${value} was given.`);
    }
    this.xy = value;
  }
  /** Whether to enable depth testing during rendering */
  get isDepthTest() {
    return this.Ay;
  }
  set isDepthTest(value) {
    if (value !== this.Ay) {
      this.Ay = value;
      this._drawStateVersion++;
    }
  }
  /**
   * Depth write mask for primitives drawing.
   * When false, depth values are not written to the depth buffer, but depth clear is still performed.
   */
  get depthWriteMask() {
    return this.By;
  }
  set depthWriteMask(value) {
    if (value !== this.By) {
      this.By = value;
      this._drawStateVersion++;
    }
  }
  /**
   * Gets the default material assigned to this render pass.
   * @returns The default material, or undefined if none is set
   */
  get material() {
    return this.Gl;
  }
  /**
   * Gets the specific material assigned to a primitive, if any.
   *
   * @param primitive - The primitive to get the material for
   * @returns The material assigned to the primitive, or undefined if none is set
   * @internal
   */
  _getMaterialOf(primitive) {
    const materialRef = this.my.get(primitive.objectUID);
    if (materialRef === void 0) {
      return void 0;
    }
    const material = materialRef.deref();
    if (material === void 0) {
      this.my.delete(primitive.objectUID);
      this._drawStateVersion++;
    }
    return material;
  }
  /** Created on first use, so that importing the module does no work. */
  static Jy() {
    var _a, _b;
    (_b = _RenderPass[_a = "Ey"]) != null ? _b : _RenderPass[_a] = new FinalizationRegistry(_RenderPass._onOverrideCollected);
    return _RenderPass.Ey;
  }
  /**
   * Called after a material given to `setMaterialForPrimitive` was collected: if the primitive's override is gone (it
   * was not replaced by a live material since), the primitive falls back to another material, so the pass sorts and
   * records its WebGPU render bundles again.
   * @internal Exported for the tests
   */
  static _onOverrideCollected({
    renderPassRef,
    primitiveObjectUID
  }) {
    const renderPass = renderPassRef.deref();
    const materialRef = renderPass == null ? void 0 : renderPass.my.get(primitiveObjectUID);
    if (renderPass !== void 0 && materialRef !== void 0 && materialRef.deref() === void 0) {
      renderPass.my.delete(primitiveObjectUID);
      renderPass._drawStateVersion++;
    }
  }
  /**
   * Sets the material for all primitives (`setMaterial`) or of the buffer-less rendering, and records the change of the
   * override (see `_drawStateVersion`).
   */
  Cy(material) {
    if (this.Gl === material) {
      return;
    }
    this.Gl = material;
    this._drawStateVersion++;
  }
  /**
   * Determines the appropriate material to use for rendering a primitive.
   * The priority order is:
   * 1. Primitive-specific material (set via setMaterialForPrimitive)
   * 2. Render pass default material (set via setMaterial)
   * 3. Primitive's own material
   *
   * @param primitive - The primitive to get the material for
   * @returns The material that should be used for rendering the primitive
   */
  getAppropriateMaterial(primitive) {
    let material = this.my.size !== 0 ? this._getMaterialOf(primitive) : void 0;
    if (material != null) {
    } else if (this.Gl != null) {
      material = this.Gl;
    } else {
      material = primitive.material;
    }
    return material;
  }
  /**
   * Gets the unique identifier for this render pass.
   * @returns The render pass UID
   */
  get renderPassUID() {
    return this.Dy;
  }
};
/** @internal Temporary Vector4 for internal calculations */
_RenderPass.Gy = MutableVector4.zero();
/** @internal Static counter for generating unique mesh UIDs */
_RenderPass.hl = -1;
var RenderPass = _RenderPass;
export {
  RenderPass
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vcmVuZGVyZXIvUmVuZGVyUGFzcy50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBFbnRpdHlVSUQsIFJlbmRlclBhc3NVSUQgfSBmcm9tICcuLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgdHlwZSB7IENhbWVyYUNvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvQ2FtZXJhL0NhbWVyYUNvbXBvbmVudCc7XG5pbXBvcnQgdHlwZSB7IE1lc2hDb21wb25lbnQgfSBmcm9tICcuLi9jb21wb25lbnRzL01lc2gvTWVzaENvbXBvbmVudCc7XG5pbXBvcnQgdHlwZSB7IFNjZW5lR3JhcGhDb21wb25lbnQgfSBmcm9tICcuLi9jb21wb25lbnRzL1NjZW5lR3JhcGgvU2NlbmVHcmFwaENvbXBvbmVudCc7XG5pbXBvcnQgeyBmbGF0dGVuSGllcmFyY2h5IH0gZnJvbSAnLi4vY29tcG9uZW50cy9TY2VuZUdyYXBoL1NjZW5lR3JhcGhPcHMnO1xuaW1wb3J0IHsgV2VsbEtub3duQ29tcG9uZW50VElEcyB9IGZyb20gJy4uL2NvbXBvbmVudHMvV2VsbEtub3duQ29tcG9uZW50VElEcyc7XG5pbXBvcnQgeyBSbk9iamVjdCB9IGZyb20gJy4uL2NvcmUvUm5PYmplY3QnO1xuaW1wb3J0IHsgUHJpbWl0aXZlTW9kZSwgdHlwZSBQcmltaXRpdmVNb2RlRW51bSB9IGZyb20gJy4uL2RlZmluaXRpb25zL1ByaW1pdGl2ZU1vZGUnO1xuaW1wb3J0IHR5cGUgeyBSZW5kZXJCdWZmZXJUYXJnZXRFbnVtIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvUmVuZGVyQnVmZmVyVGFyZ2V0JztcbmltcG9ydCB7IFByaW1pdGl2ZSB9IGZyb20gJy4uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgdHlwZSB7IElNZXNoRW50aXR5LCBJU2NlbmVHcmFwaEVudGl0eSB9IGZyb20gJy4uL2hlbHBlcnMvRW50aXR5SGVscGVyJztcbmltcG9ydCB0eXBlIHsgTWF0ZXJpYWwgfSBmcm9tICcuLi9tYXRlcmlhbHMvY29yZS9NYXRlcmlhbCc7XG5pbXBvcnQgdHlwZSB7IElWZWN0b3I0IH0gZnJvbSAnLi4vbWF0aC9JVmVjdG9yJztcbmltcG9ydCB7IE11dGFibGVWZWN0b3I0IH0gZnJvbSAnLi4vbWF0aC9NdXRhYmxlVmVjdG9yNCc7XG5pbXBvcnQgeyBWZWN0b3I0IH0gZnJvbSAnLi4vbWF0aC9WZWN0b3I0JztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgdHlwZSB7IEVudmlyb25tZW50IH0gZnJvbSAnLi9FbnZpcm9ubWVudCc7XG5pbXBvcnQgdHlwZSB7IEZyYW1lQnVmZmVyIH0gZnJvbSAnLi9GcmFtZUJ1ZmZlcic7XG5cbnR5cGUgUHJpbWl0aXZlUm5PYmplY3RVSUQgPSBudW1iZXI7XG5cbi8qKlxuICogQSBzY2lzc29yIHJlY3RhbmdsZSBpbiByZW5kZXItdGFyZ2V0IHBpeGVscy5cbiAqXG4gKiBUaGUgb3JpZ2luIGlzIHRoZSB0b3AtbGVmdCBjb3JuZXIgb2YgdGhlIHJlbmRlciB0YXJnZXQgKHRoZSBzYW1lIGNvbnZlbnRpb24gYXNcbiAqIFdlYkdQVSdzIGBzZXRTY2lzc29yUmVjdGApOyB0aGUgV2ViR0wgcGF0aCBjb252ZXJ0cyBpdCB0byB0aGUgYm90dG9tLWxlZnQgb3JpZ2luLlxuICovXG5leHBvcnQgdHlwZSBSZW5kZXJQYXNzU2Npc3NvclJlY3QgPSB7XG4gIHg6IG51bWJlcjtcbiAgeTogbnVtYmVyO1xuICB3aWR0aDogbnVtYmVyO1xuICBoZWlnaHQ6IG51bWJlcjtcbn07XG5cbi8qKlxuICogQSByZW5kZXIgcGFzcyByZXByZXNlbnRzIGEgY29sbGVjdGlvbiBvZiByZW5kZXJpbmcgcmVzb3VyY2VzIGFuZCBzZXR0aW5ncyB1c2VkIGluIHRoZSByZW5kZXJpbmcgcGlwZWxpbmUuXG4gKiBJdCBtYW5hZ2VzIGVudGl0aWVzLCBtYXRlcmlhbHMsIGZyYW1lYnVmZmVycywgYW5kIHZhcmlvdXMgcmVuZGVyaW5nIHN0YXRlcyB0byBjb250cm9sIGhvdyBvYmplY3RzIGFyZSByZW5kZXJlZC5cbiAqXG4gKiBAZXhhbXBsZVxuICogYGBgdHlwZXNjcmlwdFxuICogY29uc3QgcmVuZGVyUGFzcyA9IG5ldyBSZW5kZXJQYXNzKCk7XG4gKiByZW5kZXJQYXNzLmFkZEVudGl0aWVzKFtlbnRpdHkxLCBlbnRpdHkyXSk7XG4gKiByZW5kZXJQYXNzLnNldEZyYW1lYnVmZmVyKGZyYW1lYnVmZmVyKTtcbiAqIHJlbmRlclBhc3MudG9DbGVhckNvbG9yQnVmZmVyID0gdHJ1ZTtcbiAqIHJlbmRlclBhc3MuY2xlYXJDb2xvciA9IFZlY3RvcjQuZnJvbUNvcHlBcnJheShbMC4yLCAwLjMsIDAuNCwgMS4wXSk7XG4gKiBgYGBcbiAqL1xuZXhwb3J0IGNsYXNzIFJlbmRlclBhc3MgZXh0ZW5kcyBSbk9iamVjdCB7XG4gIHByaXZhdGUgcmVhZG9ubHkgX19lbmdpbmU6IEVuZ2luZTtcbiAgcHJpdmF0ZSByZWFkb25seSBfX3JlbmRlclBhc3NVSUQ6IFJlbmRlclBhc3NVSUQ7XG4gIHByaXZhdGUgX19lbnRpdGllczogKElNZXNoRW50aXR5IHwgSVNjZW5lR3JhcGhFbnRpdHkpW10gPSBbXTtcbiAgcHJpdmF0ZSBfX3NjZW5lR3JhcGhEaXJlY3RseUFkZGVkOiBTY2VuZUdyYXBoQ29tcG9uZW50W10gPSBbXTtcbiAgcHJpdmF0ZSBfX3RvcExldmVsU2NlbmVHcmFwaENvbXBvbmVudHM6IFNjZW5lR3JhcGhDb21wb25lbnRbXSA9IFtdO1xuICBwcml2YXRlIF9fbWVzaENvbXBvbmVudHM6IE1lc2hDb21wb25lbnRbXSA9IFtdO1xuICBwcml2YXRlIF9fb3B0aW1pemVkTWVzaENvbXBvbmVudHM6IE1lc2hDb21wb25lbnRbXSA9IFtdO1xuICBwcml2YXRlIF9fZnJhbWVCdWZmZXI/OiBGcmFtZUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX3Jlc29sdmVGcmFtZUJ1ZmZlcj86IEZyYW1lQnVmZmVyO1xuICBwcml2YXRlIF9fcmVzb2x2ZUZyYW1lQnVmZmVyMj86IEZyYW1lQnVmZmVyO1xuICBwcml2YXRlIF9fdmlld3BvcnQ/OiBNdXRhYmxlVmVjdG9yNDtcbiAgcHJpdmF0ZSBfX3NjaXNzb3JSZWN0PzogUmVuZGVyUGFzc1NjaXNzb3JSZWN0O1xuICBwcml2YXRlIF9fbWF0ZXJpYWw/OiBNYXRlcmlhbDtcbiAgcHJpdmF0ZSBfX2Vudmlyb25tZW50PzogRW52aXJvbm1lbnQ7XG4gIHByaXZhdGUgX19wcmltaXRpdmVNYXRlcmlhbDogTWFwPFByaW1pdGl2ZVJuT2JqZWN0VUlELCBXZWFrUmVmPE1hdGVyaWFsPj4gPSBuZXcgTWFwKCk7XG5cbiAgLy8gUHVibGljIFJlbmRlclBhc3MgU2V0dGluZ3NcbiAgLyoqIFdoZXRoZXIgdG8gY2xlYXIgdGhlIGNvbG9yIGJ1ZmZlciBiZWZvcmUgcmVuZGVyaW5nICovXG4gIHB1YmxpYyB0b0NsZWFyQ29sb3JCdWZmZXIgPSBmYWxzZTtcbiAgLyoqIFdoZXRoZXIgdG8gY2xlYXIgdGhlIGRlcHRoIGJ1ZmZlciBiZWZvcmUgcmVuZGVyaW5nICovXG4gIHB1YmxpYyB0b0NsZWFyRGVwdGhCdWZmZXIgPSB0cnVlO1xuICAvKiogV2hldGhlciB0byBjbGVhciB0aGUgc3RlbmNpbCBidWZmZXIgYmVmb3JlIHJlbmRlcmluZyAqL1xuICBwdWJsaWMgdG9DbGVhclN0ZW5jaWxCdWZmZXIgPSBmYWxzZTtcbiAgcHJpdmF0ZSBfX2lzRGVwdGhUZXN0ID0gdHJ1ZTtcbiAgcHJpdmF0ZSBfX2RlcHRoV3JpdGVNYXNrID0gdHJ1ZTtcbiAgcHJpdmF0ZSBfX3N0ZW5jaWxSZWZlcmVuY2UgPSAwO1xuXG4gIC8qKiBUaGUgY29sb3IgdmFsdWUgdXNlZCB0byBjbGVhciB0aGUgY29sb3IgYnVmZmVyIChSR0JBIGZvcm1hdCkgKi9cbiAgcHVibGljIGNsZWFyQ29sb3IgPSBWZWN0b3I0LmZyb21Db3B5QXJyYXkoWzEsIDEsIDEsIDFdKTtcbiAgLyoqIFRoZSBkZXB0aCB2YWx1ZSB1c2VkIHRvIGNsZWFyIHRoZSBkZXB0aCBidWZmZXIgKHR5cGljYWxseSAxLjAgZm9yIGZhciBwbGFuZSkgKi9cbiAgcHVibGljIGNsZWFyRGVwdGggPSAxO1xuICAvKiogVGhlIHN0ZW5jaWwgdmFsdWUgdXNlZCB0byBjbGVhciB0aGUgc3RlbmNpbCBidWZmZXIgKi9cbiAgcHVibGljIGNsZWFyU3RlbmNpbCA9IDA7XG4gIC8qKiBUaGUgY2FtZXJhIGNvbXBvbmVudCB1c2VkIGZvciByZW5kZXJpbmcgdGhpcyBwYXNzICovXG4gIHB1YmxpYyBjYW1lcmFDb21wb25lbnQ/OiBDYW1lcmFDb21wb25lbnQ7XG5cbiAgLyoqXG4gICAqIFRoZSBpbWFnZS1iYXNlZCBsaWdodGluZyBlbnZpcm9ubWVudCBvZiB0aGUgZHJhd3Mgb2YgdGhpcyBwYXNzLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBFdmVyeSBtYXRlcmlhbCBkcmF3biBieSB0aGlzIHBhc3MgcmVhZHMgdGhlIElCTCBjdWJlIG1hcHMgYW5kIHNldHRpbmdzIG9mIHRoaXMgZW52aXJvbm1lbnQuIFVuZGVmaW5lZCAodGhlXG4gICAqIGRlZmF1bHQpIG9yIGEgZGVzdHJveWVkIGVudmlyb25tZW50IGRyYXdzIHdpdGhvdXQgaW1hZ2UtYmFzZWQgbGlnaHRpbmcgKHRoZSBlbmdpbmUncyBlbXB0eSBlbnZpcm9ubWVudCkuXG4gICAqL1xuICBnZXQgZW52aXJvbm1lbnQoKTogRW52aXJvbm1lbnQgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fZW52aXJvbm1lbnQ7XG4gIH1cblxuICBzZXQgZW52aXJvbm1lbnQoZW52aXJvbm1lbnQ6IEVudmlyb25tZW50IHwgdW5kZWZpbmVkKSB7XG4gICAgaWYgKHRoaXMuX19lbnZpcm9ubWVudCA9PT0gZW52aXJvbm1lbnQpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgdGhpcy5fX2Vudmlyb25tZW50ID0gZW52aXJvbm1lbnQ7XG4gICAgdGhpcy5fX2VuZ2luZS5lbnZpcm9ubWVudFJlcG9zaXRvcnkuX21hcmtCaW5kaW5nQ2hhbmdlZCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBlbnZpcm9ubWVudCB0aGF0IHRoZSBkcmF3cyBvZiB0aGlzIHBhc3MgcmVhZDoge0BsaW5rIGVudmlyb25tZW50fSwgb3IgdGhlIGVuZ2luZSdzIGVtcHR5IGVudmlyb25tZW50IHdoZW5cbiAgICogaXQgaXMgdW5kZWZpbmVkIG9yIGRlc3Ryb3llZC5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBfZ2V0RWZmZWN0aXZlRW52aXJvbm1lbnQoKTogRW52aXJvbm1lbnQge1xuICAgIGNvbnN0IGVudmlyb25tZW50ID0gdGhpcy5fX2Vudmlyb25tZW50O1xuICAgIGlmIChlbnZpcm9ubWVudCA9PSBudWxsIHx8IGVudmlyb25tZW50LmlzRGVzdHJveWVkKSB7XG4gICAgICByZXR1cm4gdGhpcy5fX2VuZ2luZS5lbnZpcm9ubWVudFJlcG9zaXRvcnkuZW1wdHk7XG4gICAgfVxuICAgIHJldHVybiBlbnZpcm9ubWVudDtcbiAgfVxuXG4gIC8qKlxuICAgKiBJZiB0aGlzIHZhbHVlIGlzIGdyZWF0ZXIgdGhhbiAxLCBidWZmZXItbGVzcyByZW5kZXJpbmcgaXMgcGVyZm9ybWVkIHdpdGggdGhlIHNwZWNpZmllZCBudW1iZXIgb2YgdmVydGljZXMuXG4gICAqIEluIHRoaXMgY2FzZSwgcmVnaXN0ZXJlZCBlbnRpdGllcyBhcmUgaWdub3JlZCBhbmQgbm90IHJlbmRlcmVkLlxuICAgKi9cbiAgcHVibGljIF9kcmF3VmVydGV4TnVtYmVyRm9yQnVmZmVyTGVzc1JlbmRlcmluZyA9IDA7XG4gIC8qKiBUaGUgcHJpbWl0aXZlIG1vZGUgdXNlZCBmb3IgYnVmZmVyLWxlc3MgcmVuZGVyaW5nICovXG4gIHB1YmxpYyBfcHJpbWl0aXZlTW9kZUZvckJ1ZmZlckxlc3NSZW5kZXJpbmcgPSBQcmltaXRpdmVNb2RlLlRyaWFuZ2xlcztcbiAgLyoqIEEgZHVtbXkgcHJpbWl0aXZlIHVzZWQgZm9yIGJ1ZmZlci1sZXNzIHJlbmRlcmluZyAqL1xuICBwdWJsaWMgX2R1bW15UHJpbWl0aXZlRm9yQnVmZmVyTGVzc1JlbmRlcmluZzogUHJpbWl0aXZlO1xuXG4gIC8vIFZSXG4gIC8qKiBXaGV0aGVyIFZSIHJlbmRlcmluZyBpcyBlbmFibGVkIGZvciB0aGlzIHJlbmRlciBwYXNzICovXG4gIHB1YmxpYyBpc1ZyUmVuZGVyaW5nID0gdHJ1ZTtcbiAgLyoqIFdoZXRoZXIgdGhpcyByZW5kZXIgcGFzcyBvdXRwdXRzIGZvciBWUiBkaXNwbGF5ICovXG4gIHB1YmxpYyBpc091dHB1dEZvclZyID0gZmFsc2U7XG5cbiAgLy8gSW50ZXJuYWwgdXNlXG4gIC8qKiBAaW50ZXJuYWwgTGFzdCBpbmRleCBvZiBvcGFxdWUgcHJpbWl0aXZlcyBpbiB0aGUgcmVuZGVyIHF1ZXVlICovXG4gIHB1YmxpYyBfbGFzdE9wYXF1ZUluZGV4ID0gLTE7XG4gIC8qKiBAaW50ZXJuYWwgTGFzdCBpbmRleCBvZiB0cmFuc2x1Y2VudCBwcmltaXRpdmVzIGluIHRoZSByZW5kZXIgcXVldWUgKi9cbiAgcHVibGljIF9sYXN0VHJhbnNsdWNlbnRJbmRleCA9IC0xO1xuICAvKiogQGludGVybmFsIExhc3QgaW5kZXggb2YgYmxlbmQgd2l0aCBaLXdyaXRlIHByaW1pdGl2ZXMgaW4gdGhlIHJlbmRlciBxdWV1ZSAqL1xuICBwdWJsaWMgX2xhc3RCbGVuZFdpdGhaV3JpdGVJbmRleCA9IC0xO1xuICAvKiogQGludGVybmFsIExhc3QgaW5kZXggb2YgYmxlbmQgd2l0aG91dCBaLXdyaXRlIHByaW1pdGl2ZXMgaW4gdGhlIHJlbmRlciBxdWV1ZSAqL1xuICBwdWJsaWMgX2xhc3RCbGVuZFdpdGhvdXRaV3JpdGVJbmRleCA9IC0xO1xuICAvKiogQGludGVybmFsIEFycmF5IG9mIGxhc3QgcHJpbWl0aXZlIFVJRHMgZm9yIG9wdGltaXphdGlvbiAqL1xuICBwdWJsaWMgX2xhc3RQcmltaXRpdmVVaWRzOiBudW1iZXJbXSA9IFtdO1xuICAvKipcbiAgICogQGludGVybmFsIFByaW1pdGl2ZXMgaW4gdGhlIHNhbWUgb3JkZXIgYXMgYF9sYXN0UHJpbWl0aXZlVWlkc2AsIHNvIHRoZSByZW5kZXIgc3RyYXRlZ3kgY2FuXG4gICAqIGF2b2lkIGEgcGVyLXByaW1pdGl2ZSByZXBvc2l0b3J5IGxvb2t1cC4gVmFsaWQgb25seSB3aGlsZSBgX2xhc3RQcmltaXRpdmVVaWRzYCBpcyB0aGUgYXJyYXlcbiAgICogdGhlIHN0cmF0ZWd5IHdhcyBjYWxsZWQgd2l0aC5cbiAgICovXG4gIHB1YmxpYyBfbGFzdFByaW1pdGl2ZXM6IFByaW1pdGl2ZVtdIHwgbnVsbCA9IG51bGw7XG4gIC8qKiBAaW50ZXJuYWwgTGFzdCB0cmFuc2Zvcm0gY29tcG9uZW50cyB1cGRhdGUgY291bnQgZm9yIGNoYW5nZSBkZXRlY3Rpb24gKi9cbiAgcHVibGljIF9sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gIC8qKiBAaW50ZXJuYWwgTGFzdCBjYW1lcmEgY29udHJvbGxlciBjb21wb25lbnRzIHVwZGF0ZSBjb3VudCBmb3IgY2hhbmdlIGRldGVjdGlvbiAqL1xuICBwdWJsaWMgX2xhc3RDYW1lcmFDb250cm9sbGVyQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gIC8qKiBAaW50ZXJuYWwgTGFzdCBzY2VuZSBncmFwaCBjb21wb25lbnRzIHVwZGF0ZSBjb3VudCBmb3IgY2hhbmdlIGRldGVjdGlvbiAqL1xuICBwdWJsaWMgX2xhc3RTY2VuZUdyYXBoQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gIC8qKiBAaW50ZXJuYWwgTGFzdCBtdWx0aS1kcmF3IGdyb3VwIHZlcnNpb24gZm9yIGNoYW5nZSBkZXRlY3Rpb24gKi9cbiAgcHVibGljIF9sYXN0TXVsdGlEcmF3R3JvdXBWZXJzaW9uID0gLTE7XG4gIC8qKlxuICAgKiBAaW50ZXJuYWwgSW5jcmVtZW50ZWQgd2hlbiB3aGF0IHRoZSBwYXNzIGRyYXdzIHdpdGggY2hhbmdlcyB3aXRob3V0IGNoYW5naW5nIHdoYXQgaXQgZHJhd3M6IGEgbWF0ZXJpYWwgb3ZlcnJpZGVcbiAgICogKGBzZXRNYXRlcmlhbGAsIGBzZXRNYXRlcmlhbEZvclByaW1pdGl2ZWAsIHRoZSBidWZmZXItbGVzcyBzZXR0ZXJzLCBhIGNvbGxlY3RlZCBwcmltaXRpdmUgb3ZlcnJpZGUpLCB0aGUgZGVwdGhcbiAgICogdGVzdCBvciB0aGUgZGVwdGggd3JpdGUgbWFzay4gVGhlIHNvcnRlZCBkcmF3IG9yZGVyIGRlcGVuZHMgb24gdGhlIG1hdGVyaWFscyAodGhlIFdlYkdMMiBtdWx0aS1kcmF3IHJlb3JkZXIpLCBhbmRcbiAgICogdGhlIFdlYkdQVSByZW5kZXIgYnVuZGxlcyByZWNvcmRlZCBiZWZvcmUgYXJlIG5vdCByZXBsYXllZC5cbiAgICovXG4gIHB1YmxpYyBfZHJhd1N0YXRlVmVyc2lvbiA9IDA7XG4gIC8qKiBAaW50ZXJuYWwgV2hldGhlciBzb21ldGhpbmcgd2FzIHJlbmRlcmVkIGluIHRoZSBwcmV2aW91cyBmcmFtZSAqL1xuICBwdWJsaWMgX3JlbmRlcmVkU29tZXRoaW5nQmVmb3JlID0gdHJ1ZTtcbiAgLyoqIEBpbnRlcm5hbCBXaGV0aGVyIHRoZSBzb3J0IHJlbmRlciByZXN1bHQgaGFzIGNoYW5nZWQgKi9cbiAgcHVibGljIF9pc0NoYW5nZWRTb3J0UmVuZGVyUmVzdWx0ID0gZmFsc2U7XG5cbiAgLyoqIFdoZXRoZXIgdG8gcmVuZGVyIG9wYXF1ZSBwcmltaXRpdmVzIGNvbnRhaW5lZCBpbiB0aGlzIHJlbmRlciBwYXNzICovXG4gIHB1YmxpYyBfdG9SZW5kZXJPcGFxdWVQcmltaXRpdmVzID0gdHJ1ZTtcblxuICAvKiogV2hldGhlciB0byByZW5kZXIgdHJhbnNsdWNlbnQgcHJpbWl0aXZlcyBjb250YWluZWQgaW4gdGhpcyByZW5kZXIgcGFzcyAqL1xuICBwdWJsaWMgX3RvUmVuZGVyVHJhbnNsdWNlbnRQcmltaXRpdmVzID0gdHJ1ZTtcblxuICAvKiogV2hldGhlciB0byByZW5kZXIgYmxlbmQgd2l0aCBaLXdyaXRlIHByaW1pdGl2ZXMgY29udGFpbmVkIGluIHRoaXMgcmVuZGVyIHBhc3MgKi9cbiAgcHVibGljIF90b1JlbmRlckJsZW5kV2l0aFpXcml0ZVByaW1pdGl2ZXMgPSB0cnVlO1xuXG4gIC8qKiBXaGV0aGVyIHRvIHJlbmRlciBibGVuZCB3aXRob3V0IFotd3JpdGUgcHJpbWl0aXZlcyBjb250YWluZWQgaW4gdGhpcyByZW5kZXIgcGFzcyAqL1xuICBwdWJsaWMgX3RvUmVuZGVyQmxlbmRXaXRob3V0WldyaXRlUHJpbWl0aXZlcyA9IHRydWU7XG5cbiAgLyoqIFdoZXRoZXIgdG8gcmVuZGVyIEVmZmVrc2VlciBlZmZlY3RzIGluIHRoaXMgcmVuZGVyIHBhc3MgKi9cbiAgcHVibGljIHRvUmVuZGVyRWZmZWtzZWVyRWZmZWN0cyA9IGZhbHNlO1xuICAvKiogQGludGVybmFsIENvbG9yIGF0dGFjaG1lbnQgdGFyZ2V0cyBmb3IgcmVuZGVyaW5nICovXG4gIHB1YmxpYyBfX3JlbmRlclRhcmdldENvbG9yQXR0YWNobWVudHM/OiBSZW5kZXJCdWZmZXJUYXJnZXRFbnVtW107XG4gIC8qKiBAaW50ZXJuYWwgRnVuY3Rpb24gY2FsbGVkIGJlZm9yZSBlYWNoIHJlbmRlciBvcGVyYXRpb24gKi9cbiAgcHJpdmF0ZSBfX3ByZUVhY2hSZW5kZXJGdW5jPzogKCkgPT4gdm9pZDtcbiAgLyoqIEBpbnRlcm5hbCBGdW5jdGlvbiBjYWxsZWQgYWZ0ZXIgZWFjaCByZW5kZXIgb3BlcmF0aW9uICovXG4gIHByaXZhdGUgX19wb3N0RWFjaFJlbmRlckZ1bmM/OiAoKSA9PiB2b2lkO1xuICAvKiogQGludGVybmFsIFRlbXBvcmFyeSBWZWN0b3I0IGZvciBpbnRlcm5hbCBjYWxjdWxhdGlvbnMgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX190bXBfVmVjdG9yNF8wID0gTXV0YWJsZVZlY3RvcjQuemVybygpO1xuICBwcml2YXRlIHN0YXRpYyBfX292ZXJyaWRlUmVnaXN0cnk6XG4gICAgfCBGaW5hbGl6YXRpb25SZWdpc3RyeTx7IHJlbmRlclBhc3NSZWY6IFdlYWtSZWY8UmVuZGVyUGFzcz47IHByaW1pdGl2ZU9iamVjdFVJRDogUHJpbWl0aXZlUm5PYmplY3RVSUQgfT5cbiAgICB8IHVuZGVmaW5lZDtcblxuICAvKiogQGludGVybmFsIFN0YXRpYyBjb3VudGVyIGZvciBnZW5lcmF0aW5nIHVuaXF1ZSBtZXNoIFVJRHMgKi9cbiAgcHVibGljIHN0YXRpYyBfX21lc2hfdWlkX2NvdW50ID0gLTE7XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBuZXcgUmVuZGVyUGFzcyBpbnN0YW5jZS5cbiAgICogQXV0b21hdGljYWxseSBhc3NpZ25zIGEgdW5pcXVlIHJlbmRlciBwYXNzIFVJRC5cbiAgICovXG4gIGNvbnN0cnVjdG9yKGVuZ2luZTogRW5naW5lKSB7XG4gICAgc3VwZXIoKTtcbiAgICB0aGlzLl9fZW5naW5lID0gZW5naW5lO1xuICAgIHRoaXMuX2R1bW15UHJpbWl0aXZlRm9yQnVmZmVyTGVzc1JlbmRlcmluZyA9IG5ldyBQcmltaXRpdmUoZW5naW5lKTtcbiAgICB0aGlzLl9fcmVuZGVyUGFzc1VJRCA9ICsrUmVuZGVyUGFzcy5fX21lc2hfdWlkX2NvdW50O1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgd2hldGhlciB0byByZW5kZXIgb3BhcXVlIHByaW1pdGl2ZXMgaW4gdGhpcyByZW5kZXIgcGFzcy5cbiAgICogQHBhcmFtIHRvUmVuZGVyIC0gVHJ1ZSB0byByZW5kZXIgb3BhcXVlIHByaW1pdGl2ZXMsIGZhbHNlIHRvIHNraXAgdGhlbVxuICAgKi9cbiAgc2V0VG9SZW5kZXJPcGFxdWVQcmltaXRpdmVzKHRvUmVuZGVyOiBib29sZWFuKSB7XG4gICAgdGhpcy5fdG9SZW5kZXJPcGFxdWVQcmltaXRpdmVzID0gdG9SZW5kZXI7XG4gICAgdGhpcy5fX2NhbGNNZXNoQ29tcG9uZW50cygpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgd2hldGhlciB0byByZW5kZXIgYmxlbmQgd2l0aG91dCBaLXdyaXRlIHByaW1pdGl2ZXMgaW4gdGhpcyByZW5kZXIgcGFzcy5cbiAgICogQHBhcmFtIHRvUmVuZGVyIC0gVHJ1ZSB0byByZW5kZXIgYmxlbmQgd2l0aG91dCBaLXdyaXRlIHByaW1pdGl2ZXMsIGZhbHNlIHRvIHNraXAgdGhlbVxuICAgKi9cbiAgc2V0VG9SZW5kZXJCbGVuZFdpdGhvdXRaV3JpdGVQcmltaXRpdmVzKHRvUmVuZGVyOiBib29sZWFuKSB7XG4gICAgdGhpcy5fdG9SZW5kZXJCbGVuZFdpdGhvdXRaV3JpdGVQcmltaXRpdmVzID0gdG9SZW5kZXI7XG4gICAgdGhpcy5fX2NhbGNNZXNoQ29tcG9uZW50cygpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgd2hldGhlciB0byByZW5kZXIgYmxlbmQgd2l0aCBaLXdyaXRlIHByaW1pdGl2ZXMgaW4gdGhpcyByZW5kZXIgcGFzcy5cbiAgICogQHBhcmFtIHRvUmVuZGVyIC0gVHJ1ZSB0byByZW5kZXIgYmxlbmQgd2l0aCBaLXdyaXRlIHByaW1pdGl2ZXMsIGZhbHNlIHRvIHNraXAgdGhlbVxuICAgKi9cbiAgc2V0VG9SZW5kZXJCbGVuZFdpdGhaV3JpdGVQcmltaXRpdmVzKHRvUmVuZGVyOiBib29sZWFuKSB7XG4gICAgdGhpcy5fdG9SZW5kZXJCbGVuZFdpdGhaV3JpdGVQcmltaXRpdmVzID0gdG9SZW5kZXI7XG4gICAgdGhpcy5fX2NhbGNNZXNoQ29tcG9uZW50cygpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgd2hldGhlciB0byByZW5kZXIgdHJhbnNsdWNlbnQgcHJpbWl0aXZlcyBpbiB0aGlzIHJlbmRlciBwYXNzLlxuICAgKiBAcGFyYW0gdG9SZW5kZXIgLSBUcnVlIHRvIHJlbmRlciB0cmFuc2x1Y2VudCBwcmltaXRpdmVzLCBmYWxzZSB0byBza2lwIHRoZW1cbiAgICovXG4gIHNldFRvUmVuZGVyVHJhbnNsdWNlbnRQcmltaXRpdmVzKHRvUmVuZGVyOiBib29sZWFuKSB7XG4gICAgdGhpcy5fdG9SZW5kZXJUcmFuc2x1Y2VudFByaW1pdGl2ZXMgPSB0b1JlbmRlcjtcbiAgICB0aGlzLl9fY2FsY01lc2hDb21wb25lbnRzKCk7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIHRoaXMgcmVuZGVyIHBhc3MgaXMgaW4gYnVmZmVyLWxlc3MgcmVuZGVyaW5nIG1vZGUuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgYnVmZmVyLWxlc3MgcmVuZGVyaW5nIGlzIGVuYWJsZWQgKHZlcnRleCBjb3VudCA+IDApXG4gICAqL1xuICBpc0J1ZmZlckxlc3NSZW5kZXJpbmdNb2RlKCkge1xuICAgIHJldHVybiB0aGlzLl9kcmF3VmVydGV4TnVtYmVyRm9yQnVmZmVyTGVzc1JlbmRlcmluZyA+IDA7XG4gIH1cblxuICAvKipcbiAgICogQ29uZmlndXJlcyB0aGlzIHJlbmRlciBwYXNzIGZvciBidWZmZXItbGVzcyByZW5kZXJpbmcgbW9kZS5cbiAgICogSW4gYnVmZmVyLWxlc3MgcmVuZGVyaW5nLCB2ZXJ0aWNlcyBhcmUgZ2VuZXJhdGVkIHByb2NlZHVyYWxseSB3aXRob3V0IHZlcnRleCBidWZmZXJzLlxuICAgKiBUaGlzIGlzIHVzZWZ1bCBmb3IgZnVsbC1zY3JlZW4gZWZmZWN0cyBvciBwcm9jZWR1cmFsIGdlb21ldHJ5LlxuICAgKiBXaGVuIGVuYWJsZWQsIHJlZ2lzdGVyZWQgZW50aXRpZXMgYXJlIGlnbm9yZWQgYW5kIG5vdCByZW5kZXJlZC5cbiAgICpcbiAgICogQHBhcmFtIHByaW1pdGl2ZU1vZGUgLSBUaGUgcHJpbWl0aXZlIG1vZGUgdG8gdXNlIGZvciByZW5kZXJpbmdcbiAgICogQHBhcmFtIGRyYXdWZXJ0ZXhOdW1iZXJXaXRob3V0RW50aXRpZXMgLSBOdW1iZXIgb2YgdmVydGljZXMgdG8gZ2VuZXJhdGUgYW5kIHJlbmRlclxuICAgKiBAcGFyYW0gbWF0ZXJpYWwgLSBUaGUgbWF0ZXJpYWwgdG8gdXNlIGZvciByZW5kZXJpbmdcbiAgICovXG4gIHNldEJ1ZmZlckxlc3NSZW5kZXJpbmcoXG4gICAgcHJpbWl0aXZlTW9kZTogUHJpbWl0aXZlTW9kZUVudW0sXG4gICAgZHJhd1ZlcnRleE51bWJlcldpdGhvdXRFbnRpdGllczogbnVtYmVyLFxuICAgIG1hdGVyaWFsOiBNYXRlcmlhbFxuICApIHtcbiAgICB0aGlzLl9wcmltaXRpdmVNb2RlRm9yQnVmZmVyTGVzc1JlbmRlcmluZyA9IHByaW1pdGl2ZU1vZGU7XG4gICAgdGhpcy5fZHJhd1ZlcnRleE51bWJlckZvckJ1ZmZlckxlc3NSZW5kZXJpbmcgPSBkcmF3VmVydGV4TnVtYmVyV2l0aG91dEVudGl0aWVzO1xuICAgIHRoaXMuX19zZXREZWZhdWx0TWF0ZXJpYWwobWF0ZXJpYWwpO1xuXG4gICAgLy8gRW5zdXJlIHRoaXMgcmVuZGVyIHBhc3MgaXMgcHJvY2Vzc2VkIG9uIHRoZSBuZXh0IGZyYW1lXG4gICAgLy8gVGhpcyBpcyBuZWNlc3NhcnkgYmVjYXVzZSB0aGUgcmVuZGVyIHBhc3MgbWF5IGhhdmUgYmVlbiBza2lwcGVkIHByZXZpb3VzbHlcbiAgICAvLyB3aGVuIGl0IGhhZCBubyBtYXRlcmlhbCBvciBwcmltaXRpdmVzIHRvIHJlbmRlclxuICAgIHRoaXMuX3JlbmRlcmVkU29tZXRoaW5nQmVmb3JlID0gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb25maWd1cmVzIHRoaXMgcmVuZGVyIHBhc3MgZm9yIGZ1bGwtc2NyZWVuIGJ1ZmZlci1sZXNzIHJlbmRlcmluZy5cbiAgICogVGhpcyBpcyBhIGNvbnZlbmllbmNlIG1ldGhvZCB0aGF0IHNldHMgdXAgdHJpYW5nbGUtYmFzZWQgZnVsbC1zY3JlZW4gcmVuZGVyaW5nXG4gICAqIHdpdGggMyB2ZXJ0aWNlcywgY29tbW9ubHkgdXNlZCBmb3IgcG9zdC1wcm9jZXNzaW5nIGVmZmVjdHMuXG4gICAqXG4gICAqIEBwYXJhbSBtYXRlcmlhbCAtIFRoZSBtYXRlcmlhbCB0byB1c2UgZm9yIGZ1bGwtc2NyZWVuIHJlbmRlcmluZ1xuICAgKi9cbiAgc2V0QnVmZmVyTGVzc0Z1bGxTY3JlZW5SZW5kZXJpbmcobWF0ZXJpYWw6IE1hdGVyaWFsKSB7XG4gICAgdGhpcy5fcHJpbWl0aXZlTW9kZUZvckJ1ZmZlckxlc3NSZW5kZXJpbmcgPSBQcmltaXRpdmVNb2RlLlRyaWFuZ2xlcztcbiAgICB0aGlzLl9kcmF3VmVydGV4TnVtYmVyRm9yQnVmZmVyTGVzc1JlbmRlcmluZyA9IDM7XG4gICAgdGhpcy5fX3NldERlZmF1bHRNYXRlcmlhbChtYXRlcmlhbCk7XG5cbiAgICAvLyBFbnN1cmUgdGhpcyByZW5kZXIgcGFzcyBpcyBwcm9jZXNzZWQgb24gdGhlIG5leHQgZnJhbWVcbiAgICAvLyBUaGlzIGlzIG5lY2Vzc2FyeSBiZWNhdXNlIHRoZSByZW5kZXIgcGFzcyBtYXkgaGF2ZSBiZWVuIHNraXBwZWQgcHJldmlvdXNseVxuICAgIC8vIHdoZW4gaXQgaGFkIG5vIG1hdGVyaWFsIG9yIHByaW1pdGl2ZXMgdG8gcmVuZGVyXG4gICAgdGhpcy5fcmVuZGVyZWRTb21ldGhpbmdCZWZvcmUgPSB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBkZWVwIGNsb25lIG9mIHRoaXMgcmVuZGVyIHBhc3MuXG4gICAqIEFsbCBwcm9wZXJ0aWVzIGFuZCBjb2xsZWN0aW9ucyBhcmUgY29waWVkLCBjcmVhdGluZyBhbiBpbmRlcGVuZGVudCBpbnN0YW5jZS5cbiAgICpcbiAgICogQHJldHVybnMgQSBuZXcgUmVuZGVyUGFzcyBpbnN0YW5jZSB0aGF0IGlzIGEgY29weSBvZiB0aGlzIG9uZVxuICAgKi9cbiAgY2xvbmUoKSB7XG4gICAgY29uc3QgcmVuZGVyUGFzcyA9IG5ldyBSZW5kZXJQYXNzKHRoaXMuX19lbmdpbmUpO1xuICAgIHJlbmRlclBhc3MudHJ5VG9TZXRVbmlxdWVOYW1lKGAke3RoaXMudW5pcXVlTmFtZX1fY2xvbmVkYCwgdHJ1ZSk7XG4gICAgcmVuZGVyUGFzcy5fX2VudGl0aWVzID0gdGhpcy5fX2VudGl0aWVzLmNvbmNhdCgpO1xuICAgIHJlbmRlclBhc3MuX19zY2VuZUdyYXBoRGlyZWN0bHlBZGRlZCA9IHRoaXMuX19zY2VuZUdyYXBoRGlyZWN0bHlBZGRlZC5jb25jYXQoKTtcbiAgICByZW5kZXJQYXNzLl9fdG9wTGV2ZWxTY2VuZUdyYXBoQ29tcG9uZW50cyA9IHRoaXMuX190b3BMZXZlbFNjZW5lR3JhcGhDb21wb25lbnRzLmNvbmNhdCgpO1xuICAgIHJlbmRlclBhc3MuX19tZXNoQ29tcG9uZW50cyA9IHRoaXMuX19tZXNoQ29tcG9uZW50cy5jb25jYXQoKTtcbiAgICByZW5kZXJQYXNzLl9fb3B0aW1pemVkTWVzaENvbXBvbmVudHMgPSB0aGlzLl9fb3B0aW1pemVkTWVzaENvbXBvbmVudHMuY29uY2F0KCk7XG4gICAgcmVuZGVyUGFzcy5fX2ZyYW1lQnVmZmVyID0gdGhpcy5fX2ZyYW1lQnVmZmVyO1xuICAgIHJlbmRlclBhc3MuX19yZXNvbHZlRnJhbWVCdWZmZXIgPSB0aGlzLl9fcmVzb2x2ZUZyYW1lQnVmZmVyO1xuICAgIHJlbmRlclBhc3MuX19yZXNvbHZlRnJhbWVCdWZmZXIyID0gdGhpcy5fX3Jlc29sdmVGcmFtZUJ1ZmZlcjI7XG4gICAgcmVuZGVyUGFzcy5fX3ZpZXdwb3J0ID0gdGhpcy5fX3ZpZXdwb3J0Py5jbG9uZSgpO1xuICAgIHJlbmRlclBhc3MudG9DbGVhckNvbG9yQnVmZmVyID0gdGhpcy50b0NsZWFyQ29sb3JCdWZmZXI7XG4gICAgcmVuZGVyUGFzcy50b0NsZWFyRGVwdGhCdWZmZXIgPSB0aGlzLnRvQ2xlYXJEZXB0aEJ1ZmZlcjtcbiAgICByZW5kZXJQYXNzLnRvQ2xlYXJTdGVuY2lsQnVmZmVyID0gdGhpcy50b0NsZWFyU3RlbmNpbEJ1ZmZlcjtcbiAgICByZW5kZXJQYXNzLmlzRGVwdGhUZXN0ID0gdGhpcy5pc0RlcHRoVGVzdDtcbiAgICByZW5kZXJQYXNzLmNsZWFyQ29sb3IgPSB0aGlzLmNsZWFyQ29sb3IuY2xvbmUoKTtcbiAgICByZW5kZXJQYXNzLmNsZWFyRGVwdGggPSB0aGlzLmNsZWFyRGVwdGg7XG4gICAgcmVuZGVyUGFzcy5jbGVhclN0ZW5jaWwgPSB0aGlzLmNsZWFyU3RlbmNpbDtcbiAgICByZW5kZXJQYXNzLl9fc3RlbmNpbFJlZmVyZW5jZSA9IHRoaXMuX19zdGVuY2lsUmVmZXJlbmNlO1xuICAgIHJlbmRlclBhc3MuY2FtZXJhQ29tcG9uZW50ID0gdGhpcy5jYW1lcmFDb21wb25lbnQ7XG4gICAgcmVuZGVyUGFzcy5fX2Vudmlyb25tZW50ID0gdGhpcy5fX2Vudmlyb25tZW50O1xuICAgIHJlbmRlclBhc3MuX19tYXRlcmlhbCA9IHRoaXMuX19tYXRlcmlhbDtcbiAgICByZW5kZXJQYXNzLl9fcHJpbWl0aXZlTWF0ZXJpYWwgPSBuZXcgTWFwKHRoaXMuX19wcmltaXRpdmVNYXRlcmlhbCk7XG4gICAgcmVuZGVyUGFzcy5pc1ZyUmVuZGVyaW5nID0gdGhpcy5pc1ZyUmVuZGVyaW5nO1xuICAgIHJlbmRlclBhc3MuaXNPdXRwdXRGb3JWciA9IHRoaXMuaXNPdXRwdXRGb3JWcjtcbiAgICByZW5kZXJQYXNzLl90b1JlbmRlck9wYXF1ZVByaW1pdGl2ZXMgPSB0aGlzLl90b1JlbmRlck9wYXF1ZVByaW1pdGl2ZXM7XG4gICAgcmVuZGVyUGFzcy5fdG9SZW5kZXJUcmFuc2x1Y2VudFByaW1pdGl2ZXMgPSB0aGlzLl90b1JlbmRlclRyYW5zbHVjZW50UHJpbWl0aXZlcztcbiAgICByZW5kZXJQYXNzLl90b1JlbmRlckJsZW5kV2l0aG91dFpXcml0ZVByaW1pdGl2ZXMgPSB0aGlzLl90b1JlbmRlckJsZW5kV2l0aG91dFpXcml0ZVByaW1pdGl2ZXM7XG4gICAgcmVuZGVyUGFzcy5fX3ByZUVhY2hSZW5kZXJGdW5jID0gdGhpcy5fX3ByZUVhY2hSZW5kZXJGdW5jO1xuICAgIHJlbmRlclBhc3MuX19wb3N0RWFjaFJlbmRlckZ1bmMgPSB0aGlzLl9fcG9zdEVhY2hSZW5kZXJGdW5jO1xuICAgIHJlbmRlclBhc3MuX19yZW5kZXJUYXJnZXRDb2xvckF0dGFjaG1lbnRzID0gdGhpcy5fX3JlbmRlclRhcmdldENvbG9yQXR0YWNobWVudHM/LmNvbmNhdCgpO1xuICAgIHJlbmRlclBhc3MuX2xhc3RPcGFxdWVJbmRleCA9IHRoaXMuX2xhc3RPcGFxdWVJbmRleDtcbiAgICByZW5kZXJQYXNzLl9sYXN0VHJhbnNsdWNlbnRJbmRleCA9IHRoaXMuX2xhc3RUcmFuc2x1Y2VudEluZGV4O1xuICAgIHJlbmRlclBhc3MuX2xhc3RCbGVuZFdpdGhaV3JpdGVJbmRleCA9IHRoaXMuX2xhc3RCbGVuZFdpdGhaV3JpdGVJbmRleDtcbiAgICByZW5kZXJQYXNzLl9sYXN0QmxlbmRXaXRob3V0WldyaXRlSW5kZXggPSB0aGlzLl9sYXN0QmxlbmRXaXRob3V0WldyaXRlSW5kZXg7XG4gICAgcmVuZGVyUGFzcy5fbGFzdFByaW1pdGl2ZVVpZHMgPSB0aGlzLl9sYXN0UHJpbWl0aXZlVWlkcy5jb25jYXQoKTtcbiAgICByZW5kZXJQYXNzLl9kcmF3U3RhdGVWZXJzaW9uID0gdGhpcy5fZHJhd1N0YXRlVmVyc2lvbjtcbiAgICByZW5kZXJQYXNzLl9sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gdGhpcy5fbGFzdFRyYW5zZm9ybUNvbXBvbmVudHNVcGRhdGVDb3VudDtcbiAgICByZW5kZXJQYXNzLl9sYXN0Q2FtZXJhQ29udHJvbGxlckNvbXBvbmVudHNVcGRhdGVDb3VudCA9IHRoaXMuX2xhc3RDYW1lcmFDb250cm9sbGVyQ29tcG9uZW50c1VwZGF0ZUNvdW50O1xuICAgIHJlbmRlclBhc3MuX2xhc3RTY2VuZUdyYXBoQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gdGhpcy5fbGFzdFNjZW5lR3JhcGhDb21wb25lbnRzVXBkYXRlQ291bnQ7XG4gICAgcmVuZGVyUGFzcy5fcmVuZGVyZWRTb21ldGhpbmdCZWZvcmUgPSB0aGlzLl9yZW5kZXJlZFNvbWV0aGluZ0JlZm9yZTtcbiAgICByZW5kZXJQYXNzLl9pc0NoYW5nZWRTb3J0UmVuZGVyUmVzdWx0ID0gdGhpcy5faXNDaGFuZ2VkU29ydFJlbmRlclJlc3VsdDtcblxuICAgIHJldHVybiByZW5kZXJQYXNzO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgYSBmdW5jdGlvbiB0byBiZSBjYWxsZWQgYmVmb3JlIGVhY2ggcmVuZGVyIG9wZXJhdGlvbi5cbiAgICogVGhpcyBjYW4gYmUgdXNlZCBmb3IgY3VzdG9tIHNldHVwIGxvZ2ljIGJlZm9yZSByZW5kZXJpbmcgYmVnaW5zLlxuICAgKlxuICAgKiBAcGFyYW0gZnVuYyAtIFRoZSBmdW5jdGlvbiB0byBjYWxsIGJlZm9yZSByZW5kZXJpbmdcbiAgICovXG4gIHNldFByZVJlbmRlckZ1bmN0aW9uKGZ1bmM6ICgpID0+IHZvaWQpIHtcbiAgICB0aGlzLl9fcHJlRWFjaFJlbmRlckZ1bmMgPSBmdW5jO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgYSBmdW5jdGlvbiB0byBiZSBjYWxsZWQgYWZ0ZXIgZWFjaCByZW5kZXIgb3BlcmF0aW9uLlxuICAgKiBUaGlzIGNhbiBiZSB1c2VkIGZvciBjdXN0b20gY2xlYW51cCBsb2dpYyBhZnRlciByZW5kZXJpbmcgY29tcGxldGVzLlxuICAgKlxuICAgKiBAcGFyYW0gZnVuYyAtIFRoZSBmdW5jdGlvbiB0byBjYWxsIGFmdGVyIHJlbmRlcmluZ1xuICAgKi9cbiAgc2V0UG9zdFJlbmRlckZ1bmN0aW9uKGZ1bmM6ICgpID0+IHZvaWQpIHtcbiAgICB0aGlzLl9fcG9zdEVhY2hSZW5kZXJGdW5jID0gZnVuYztcbiAgfVxuXG4gIC8qKlxuICAgKiBFeGVjdXRlcyB0aGUgcHJlLXJlbmRlciBmdW5jdGlvbiBpZiBvbmUgaGFzIGJlZW4gc2V0LlxuICAgKiBUaGlzIG1ldGhvZCBpcyBjYWxsZWQgaW50ZXJuYWxseSBieSB0aGUgcmVuZGVyaW5nIHN5c3RlbS5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBkb1ByZVJlbmRlcigpIHtcbiAgICBpZiAodGhpcy5fX3ByZUVhY2hSZW5kZXJGdW5jICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX19wcmVFYWNoUmVuZGVyRnVuYygpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBFeGVjdXRlcyB0aGUgcG9zdC1yZW5kZXIgZnVuY3Rpb24gaWYgb25lIGhhcyBiZWVuIHNldC5cbiAgICogVGhpcyBtZXRob2QgaXMgY2FsbGVkIGludGVybmFsbHkgYnkgdGhlIHJlbmRlcmluZyBzeXN0ZW0uXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgZG9Qb3N0UmVuZGVyKCkge1xuICAgIGlmICh0aGlzLl9fcG9zdEVhY2hSZW5kZXJGdW5jICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX19wb3N0RWFjaFJlbmRlckZ1bmMoKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQWRkcyBlbnRpdGllcyB0byBiZSByZW5kZXJlZCBpbiB0aGlzIHJlbmRlciBwYXNzLlxuICAgKiBUaGUgZW50aXRpZXMgYW5kIHRoZWlyIGhpZXJhcmNoaWVzIGFyZSBmbGF0dGVuZWQgYW5kIGNvbGxlY3RlZCBmb3IgcmVuZGVyaW5nLlxuICAgKiBEdXBsaWNhdGUgZW50aXRpZXMgYXJlIGF1dG9tYXRpY2FsbHkgZWxpbWluYXRlZC5cbiAgICpcbiAgICogQHBhcmFtIGVudGl0aWVzIC0gQW4gYXJyYXkgb2Ygc2NlbmUgZ3JhcGggZW50aXRpZXMgdG8gYWRkXG4gICAqL1xuICBhZGRFbnRpdGllcyhlbnRpdGllczogSVNjZW5lR3JhcGhFbnRpdHlbXSkge1xuICAgIGZvciAoY29uc3QgZW50aXR5IG9mIGVudGl0aWVzKSB7XG4gICAgICAvLyBEZWZlbnNpdmU6IGVudGl0eSBjYW4gYmUgbWlzc2luZyBpZiBpdCBoYXMgYmVlbiBkZWxldGVkIGJ1dCBzdGlsbCByZWZlcmVuY2VkIHNvbWV3aGVyZS5cbiAgICAgIGlmIChlbnRpdHkgPT09IHVuZGVmaW5lZCkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IHNjZW5lR3JhcGhDb21wb25lbnQgPSBlbnRpdHkuZ2V0U2NlbmVHcmFwaCgpO1xuICAgICAgdGhpcy5fX3NjZW5lR3JhcGhEaXJlY3RseUFkZGVkLnB1c2goc2NlbmVHcmFwaENvbXBvbmVudCk7XG4gICAgICBjb25zdCBjb2xsZWN0ZWRTZ0NvbXBvbmVudHMgPSBmbGF0dGVuSGllcmFyY2h5KHNjZW5lR3JhcGhDb21wb25lbnQsIGZhbHNlKTtcbiAgICAgIC8vIE5PVEU6XG4gICAgICAvLyBgU2NlbmVHcmFwaENvbXBvbmVudC5lbnRpdHlgIGlzIHR5cGVkIGFzIGFsd2F5cyBleGlzdGluZywgYnV0IGl0IGNhbiBiZWNvbWUgYHVuZGVmaW5lZGBcbiAgICAgIC8vIGF0IHJ1bnRpbWUgd2hlbiB0aGUgY29ycmVzcG9uZGluZyBlbnRpdHkgaGFzIGJlZW4gZGVsZXRlZCBmcm9tIGBFbnRpdHlSZXBvc2l0b3J5YC5cbiAgICAgIC8vIFdlIGZpbHRlciBvdXQgc3VjaCBzdGFsZSByZWZlcmVuY2VzIHRvIGF2b2lkIGNyYXNoaW5nIGR1cmluZyByZW5kZXIgcGFzcyBzZXR1cC5cbiAgICAgIGNvbnN0IGNvbGxlY3RlZEVudGl0aWVzID0gY29sbGVjdGVkU2dDb21wb25lbnRzXG4gICAgICAgIC5tYXAoKHNnOiBTY2VuZUdyYXBoQ29tcG9uZW50KSA9PiBzZy5lbnRpdHkgYXMgdW5rbm93biBhcyBJTWVzaEVudGl0eSB8IElTY2VuZUdyYXBoRW50aXR5IHwgdW5kZWZpbmVkKVxuICAgICAgICAuZmlsdGVyKChlKTogZSBpcyBJTWVzaEVudGl0eSB8IElTY2VuZUdyYXBoRW50aXR5ID0+IGUgIT0gbnVsbCk7XG5cbiAgICAgIC8vIEVsaW1pbmF0ZSBkdXBsaWNhdGVzXG4gICAgICBjb25zdCBtYXA6IE1hcDxFbnRpdHlVSUQsIElNZXNoRW50aXR5IHwgSVNjZW5lR3JhcGhFbnRpdHk+ID0gdGhpcy5fX2VudGl0aWVzXG4gICAgICAgIC5jb25jYXQoY29sbGVjdGVkRW50aXRpZXMpXG4gICAgICAgIC5yZWR1Y2UoKG1hcDogTWFwPEVudGl0eVVJRCwgSU1lc2hFbnRpdHkgfCBJU2NlbmVHcmFwaEVudGl0eT4sIGVudGl0eTogSU1lc2hFbnRpdHkgfCBJU2NlbmVHcmFwaEVudGl0eSkgPT4ge1xuICAgICAgICAgIG1hcC5zZXQoZW50aXR5LmVudGl0eVVJRCwgZW50aXR5KTtcbiAgICAgICAgICByZXR1cm4gbWFwO1xuICAgICAgICB9LCBuZXcgTWFwKCkpO1xuXG4gICAgICB0aGlzLl9fZW50aXRpZXMgPSBBcnJheS5mcm9tKG1hcC52YWx1ZXMoKSk7XG4gICAgfVxuXG4gICAgdGhpcy5fX2NhbGNNZXNoQ29tcG9uZW50cygpO1xuICAgIHRoaXMuX190b3BMZXZlbFNjZW5lR3JhcGhDb21wb25lbnRzID0gW107XG4gICAgdGhpcy5fX2NvbGxlY3RUb3BMZXZlbFNjZW5lR3JhcGhDb21wb25lbnRzKCk7XG4gIH1cblxuICAvKipcbiAgICogUmVjYWxjdWxhdGVzIGFuZCB1cGRhdGVzIHRoZSBtZXNoIGNvbXBvbmVudHMgY29sbGVjdGlvbnMuXG4gICAqIFRoaXMgaW5jbHVkZXMgYm90aCB0aGUgY29tcGxldGUgbGlzdCBhbmQgdGhlIG9wdGltaXplZCBsaXN0IGJhc2VkIG9uIHJlbmRlcmluZyBmbGFncy5cbiAgICpcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19jYWxjTWVzaENvbXBvbmVudHMoKSB7XG4gICAgdGhpcy5fX21lc2hDb21wb25lbnRzID0gW107XG4gICAgdGhpcy5fX29wdGltaXplZE1lc2hDb21wb25lbnRzID0gW107XG4gICAgdGhpcy5fX2NvbGxlY3RNZXNoQ29tcG9uZW50cygpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGxpc3Qgb2YgYWxsIGVudGl0aWVzIGluIHRoaXMgcmVuZGVyIHBhc3MuXG4gICAqIEByZXR1cm5zIEFuIGFycmF5IG9mIHNjZW5lIGdyYXBoIGVudGl0aWVzXG4gICAqL1xuICBnZXQgZW50aXRpZXMoKTogSVNjZW5lR3JhcGhFbnRpdHlbXSB7XG4gICAgcmV0dXJuIHRoaXMuX19lbnRpdGllcztcbiAgfVxuXG4gIC8qKlxuICAgKiBSZW1vdmVzIGFsbCBlbnRpdGllcyBmcm9tIHRoaXMgcmVuZGVyIHBhc3MgYW5kIGNsZWFycyByZWxhdGVkIGNvbGxlY3Rpb25zLlxuICAgKiBUaGlzIGVmZmVjdGl2ZWx5IGVtcHRpZXMgdGhlIHJlbmRlciBwYXNzIG9mIGFsbCByZW5kZXJhYmxlIGNvbnRlbnQuXG4gICAqXG4gICAqIEByZW1hcmtzXG4gICAqIGBfX3NjZW5lR3JhcGhEaXJlY3RseUFkZGVkYCBtdXN0IGJlIGNsZWFyZWQgdG9nZXRoZXIgd2l0aCB0aGUgb3RoZXIgY29sbGVjdGlvbnM6XG4gICAqIGBhZGRFbnRpdGllc2AgYXBwZW5kcyB0byBpdCBvbiBldmVyeSBjYWxsLCBhbmQgYHByb2Nlc3NBdXRvYC1zdHlsZSBjYWxsZXJzIGNhbGxcbiAgICogYGNsZWFyRW50aXRpZXNgICsgYGFkZEVudGl0aWVzYCBvbmNlIHBlciBmcmFtZS4gTGVhdmluZyBpdCB1bnRvdWNoZWQgbWFrZXMgaXQgZ3Jvd1xuICAgKiBieSB0aGUgZW50aXR5IGNvdW50IGV2ZXJ5IGZyYW1lIChrZWVwaW5nIGV2ZXJ5IHNjZW5lIGdyYXBoIGl0IGV2ZXIgc2F3IGFsaXZlKSBhbmRcbiAgICogbWFrZXMgYHNjZW5lVG9wTGV2ZWxHcmFwaENvbXBvbmVudHNgIHJldGFpbiB0aGUgcm9vdHMgb2YgcHJldmlvdXNseSBjbGVhcmVkIGVudGl0aWVzLlxuICAgKi9cbiAgY2xlYXJFbnRpdGllcygpIHtcbiAgICB0aGlzLl9fbWVzaENvbXBvbmVudHMgPSBbXTtcbiAgICB0aGlzLl9fb3B0aW1pemVkTWVzaENvbXBvbmVudHMgPSBbXTtcbiAgICB0aGlzLl9fdG9wTGV2ZWxTY2VuZUdyYXBoQ29tcG9uZW50cyA9IFtdO1xuICAgIHRoaXMuX19zY2VuZUdyYXBoRGlyZWN0bHlBZGRlZCA9IFtdO1xuICAgIHRoaXMuX19lbnRpdGllcyA9IFtdO1xuICB9XG5cbiAgLyoqXG4gICAqIENvbGxlY3RzIGFuZCBvcmdhbml6ZXMgdGhlIHRvcC1sZXZlbCBzY2VuZSBncmFwaCBjb21wb25lbnRzLlxuICAgKiBUaGlzIG1ldGhvZCB0cmF2ZXJzZXMgdGhlIGhpZXJhcmNoeSB0byBmaW5kIHJvb3QtbGV2ZWwgY29tcG9uZW50cy5cbiAgICpcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19jb2xsZWN0VG9wTGV2ZWxTY2VuZUdyYXBoQ29tcG9uZW50cygpIHtcbiAgICBjb25zdCBnb1RvVG9wTGV2ZWwgPSAoc2c6IFNjZW5lR3JhcGhDb21wb25lbnQpID0+IHtcbiAgICAgIGlmIChzZy5wYXJlbnQpIHtcbiAgICAgICAgZ29Ub1RvcExldmVsKHNnLnBhcmVudCk7XG4gICAgICB9XG4gICAgICByZXR1cm4gc2c7XG4gICAgfTtcbiAgICB0aGlzLl9fdG9wTGV2ZWxTY2VuZUdyYXBoQ29tcG9uZW50cyA9IHRoaXMuX19zY2VuZUdyYXBoRGlyZWN0bHlBZGRlZC5tYXAoKHNnOiBTY2VuZUdyYXBoQ29tcG9uZW50KSA9PiB7XG4gICAgICByZXR1cm4gZ29Ub1RvcExldmVsKHNnKTtcbiAgICB9KTtcbiAgICBjb25zdCBzZXQgPSBuZXcgU2V0KHRoaXMuX190b3BMZXZlbFNjZW5lR3JhcGhDb21wb25lbnRzKTtcbiAgICB0aGlzLl9fdG9wTGV2ZWxTY2VuZUdyYXBoQ29tcG9uZW50cyA9IEFycmF5LmZyb20oc2V0KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb2xsZWN0cyBtZXNoIGNvbXBvbmVudHMgZnJvbSBlbnRpdGllcyBhbmQgY3JlYXRlcyBvcHRpbWl6ZWQgY29sbGVjdGlvbnMuXG4gICAqIFRoZSBvcHRpbWl6ZWQgY29sbGVjdGlvbiBleGNsdWRlcyBjb21wb25lbnRzIGJhc2VkIG9uIHJlbmRlcmluZyBmbGFncy5cbiAgICpcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19jb2xsZWN0TWVzaENvbXBvbmVudHMoKSB7XG4gICAgdGhpcy5fX21lc2hDb21wb25lbnRzID0gW107XG4gICAgdGhpcy5fX29wdGltaXplZE1lc2hDb21wb25lbnRzID0gW107XG4gICAgZm9yIChjb25zdCBlbnRpdHkgb2YgdGhpcy5fX2VudGl0aWVzKSB7XG4gICAgICBjb25zdCBtZXNoQ29tcG9uZW50ID0gZW50aXR5LmdldENvbXBvbmVudEJ5Q29tcG9uZW50VElEKFdlbGxLbm93bkNvbXBvbmVudFRJRHMuTWVzaENvbXBvbmVudFRJRCkgYXNcbiAgICAgICAgfCBNZXNoQ29tcG9uZW50XG4gICAgICAgIHwgdW5kZWZpbmVkO1xuICAgICAgaWYgKG1lc2hDb21wb25lbnQgIT0gbnVsbCAmJiBtZXNoQ29tcG9uZW50Lm1lc2ggIT0gbnVsbCkge1xuICAgICAgICB0aGlzLl9fbWVzaENvbXBvbmVudHMhLnB1c2gobWVzaENvbXBvbmVudCk7XG4gICAgICAgIGlmICghdGhpcy5fdG9SZW5kZXJPcGFxdWVQcmltaXRpdmVzICYmIG1lc2hDb21wb25lbnQubWVzaC5pc0V4aXN0T3BhcXVlKCkpIHtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuXG4gICAgICAgIGlmICghdGhpcy5fdG9SZW5kZXJUcmFuc2x1Y2VudFByaW1pdGl2ZXMgJiYgbWVzaENvbXBvbmVudC5tZXNoLmlzRXhpc3RUcmFuc2x1Y2VudCgpKSB7XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cbiAgICAgICAgaWYgKCF0aGlzLl90b1JlbmRlckJsZW5kV2l0aFpXcml0ZVByaW1pdGl2ZXMgJiYgbWVzaENvbXBvbmVudC5tZXNoLmlzRXhpc3RCbGVuZFdpdGhaV3JpdGUoKSkge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIGlmICghdGhpcy5fdG9SZW5kZXJCbGVuZFdpdGhvdXRaV3JpdGVQcmltaXRpdmVzICYmIG1lc2hDb21wb25lbnQubWVzaC5pc0V4aXN0QmxlbmRXaXRob3V0WldyaXRlKCkpIHtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgICB0aGlzLl9fb3B0aW1pemVkTWVzaENvbXBvbmVudHMhLnB1c2gobWVzaENvbXBvbmVudCk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgYWxsIG1lc2ggY29tcG9uZW50cyBmcm9tIGVudGl0aWVzIGluIHRoaXMgcmVuZGVyIHBhc3MuXG4gICAqIFRoaXMgaW5jbHVkZXMgYWxsIG1lc2ggY29tcG9uZW50cyByZWdhcmRsZXNzIG9mIHJlbmRlcmluZyBmbGFncy5cbiAgICpcbiAgICogQHJldHVybnMgQW4gYXJyYXkgb2YgYWxsIG1lc2ggY29tcG9uZW50c1xuICAgKi9cbiAgZ2V0IG1lc2hDb21wb25lbnRzKCkge1xuICAgIHJldHVybiB0aGlzLl9fbWVzaENvbXBvbmVudHM7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgb3B0aW1pemVkIG1lc2ggY29tcG9uZW50cyBjb2xsZWN0aW9uIGZvciByZW5kZXJpbmcuXG4gICAqIFRoaXMgY29sbGVjdGlvbiBpcyBmaWx0ZXJlZCBiYXNlZCBvbiB0aGUgcmVuZGVyaW5nIGZsYWdzIGZvciBkaWZmZXJlbnQgcHJpbWl0aXZlIHR5cGVzLlxuICAgKlxuICAgKiBAcmV0dXJucyBBbiBhcnJheSBvZiBtZXNoIGNvbXBvbmVudHMgdGhhdCBzaG91bGQgYmUgcmVuZGVyZWRcbiAgICogQGludGVybmFsXG4gICAqL1xuICBnZXQgX29wdGltaXplZE1lc2hDb21wb25lbnRzKCkge1xuICAgIHJldHVybiB0aGlzLl9fb3B0aW1pemVkTWVzaENvbXBvbmVudHM7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBhbGwgdG9wLWxldmVsIHNjZW5lIGdyYXBoIGNvbXBvbmVudHMgaW4gdGhpcyByZW5kZXIgcGFzcy5cbiAgICogVGhlc2UgYXJlIHRoZSByb290IGNvbXBvbmVudHMgb2YgdGhlIHNjZW5lIGdyYXBoIGhpZXJhcmNoaWVzLlxuICAgKlxuICAgKiBAcmV0dXJucyBBbiBhcnJheSBvZiB0b3AtbGV2ZWwgc2NlbmUgZ3JhcGggY29tcG9uZW50c1xuICAgKi9cbiAgZ2V0IHNjZW5lVG9wTGV2ZWxHcmFwaENvbXBvbmVudHMoKTogU2NlbmVHcmFwaENvbXBvbmVudFtdIHtcbiAgICByZXR1cm4gdGhpcy5fX3RvcExldmVsU2NlbmVHcmFwaENvbXBvbmVudHM7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgdGFyZ2V0IGZyYW1lYnVmZmVyIGZvciB0aGlzIHJlbmRlciBwYXNzLlxuICAgKiBJZiBtdWx0aXBsZSByZW5kZXIgcGFzc2VzIHNoYXJlIGEgZnJhbWVidWZmZXIsIHRoZXkgd2lsbCByZW5kZXIgdG8gdGhlIHNhbWUgdGFyZ2V0LlxuICAgKiBTZXR0aW5nIGEgZnJhbWVidWZmZXIgYXV0b21hdGljYWxseSBjb25maWd1cmVzIHRoZSB2aWV3cG9ydCB0byBtYXRjaCB0aGUgZnJhbWVidWZmZXIgc2l6ZS5cbiAgICpcbiAgICogQHBhcmFtIGZyYW1lYnVmZmVyIC0gVGhlIGZyYW1lYnVmZmVyIHRvIHJlbmRlciB0bywgb3IgdW5kZWZpbmVkIHRvIHJlbmRlciB0byB0aGUgZGVmYXVsdCBmcmFtZWJ1ZmZlclxuICAgKi9cbiAgc2V0RnJhbWVidWZmZXIoZnJhbWVidWZmZXI/OiBGcmFtZUJ1ZmZlcikge1xuICAgIHRoaXMuX19mcmFtZUJ1ZmZlciA9IGZyYW1lYnVmZmVyO1xuICAgIGlmIChmcmFtZWJ1ZmZlciAhPSBudWxsKSB7XG4gICAgICB0aGlzLnNldFZpZXdwb3J0KFZlY3RvcjQuZnJvbUNvcHlBcnJheShbMCwgMCwgZnJhbWVidWZmZXIud2lkdGgsIGZyYW1lYnVmZmVyLmhlaWdodF0pKTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5fX3ZpZXdwb3J0ID0gdW5kZWZpbmVkO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBjb2xvciBhdHRhY2htZW50IHRhcmdldHMgZm9yIHJlbmRlcmluZy5cbiAgICogVGhpcyBzcGVjaWZpZXMgd2hpY2ggY29sb3IgYXR0YWNobWVudHMgb2YgdGhlIGZyYW1lYnVmZmVyIHNob3VsZCBiZSByZW5kZXJlZCB0by5cbiAgICpcbiAgICogQHBhcmFtIGluZGVjZXMgLSBBcnJheSBvZiByZW5kZXIgYnVmZmVyIHRhcmdldCBlbnVtcywgb3IgdW5kZWZpbmVkIHRvIHVzZSBkZWZhdWx0IHRhcmdldHNcbiAgICovXG4gIHNldFJlbmRlclRhcmdldENvbG9yQXR0YWNobWVudHMoaW5kZWNlcz86IFJlbmRlckJ1ZmZlclRhcmdldEVudW1bXSkge1xuICAgIHRoaXMuX19yZW5kZXJUYXJnZXRDb2xvckF0dGFjaG1lbnRzID0gaW5kZWNlcztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjdXJyZW50IHJlbmRlciB0YXJnZXQgY29sb3IgYXR0YWNobWVudHMuXG4gICAqIEByZXR1cm5zIEFycmF5IG9mIHJlbmRlciBidWZmZXIgdGFyZ2V0IGVudW1zLCBvciB1bmRlZmluZWQgaWYgdXNpbmcgZGVmYXVsdHNcbiAgICovXG4gIGdldFJlbmRlclRhcmdldENvbG9yQXR0YWNobWVudHMoKTogUmVuZGVyQnVmZmVyVGFyZ2V0RW51bVtdIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3JlbmRlclRhcmdldENvbG9yQXR0YWNobWVudHM7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY3VycmVudCBmcmFtZWJ1ZmZlciBhc3NpZ25lZCB0byB0aGlzIHJlbmRlciBwYXNzLlxuICAgKiBAcmV0dXJucyBUaGUgZnJhbWVidWZmZXIsIG9yIHVuZGVmaW5lZCBpZiByZW5kZXJpbmcgdG8gdGhlIGRlZmF1bHQgZnJhbWVidWZmZXJcbiAgICovXG4gIGdldEZyYW1lYnVmZmVyKCk6IEZyYW1lQnVmZmVyIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX2ZyYW1lQnVmZmVyO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlbW92ZXMgdGhlIGN1cnJlbnQgZnJhbWVidWZmZXIgYXNzaWdubWVudC5cbiAgICogQWZ0ZXIgY2FsbGluZyB0aGlzLCB0aGUgcmVuZGVyIHBhc3Mgd2lsbCByZW5kZXIgdG8gdGhlIGRlZmF1bHQgZnJhbWVidWZmZXIuXG4gICAqL1xuICByZW1vdmVGcmFtZWJ1ZmZlcigpIHtcbiAgICB0aGlzLl9fZnJhbWVCdWZmZXIgPSB1bmRlZmluZWQ7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgdmlld3BvcnQgZm9yIHRoaXMgcmVuZGVyIHBhc3MuXG4gICAqIFRoZSB2aWV3cG9ydCBkZWZpbmVzIHRoZSByZWN0YW5ndWxhciBhcmVhIG9mIHRoZSBmcmFtZWJ1ZmZlciB0aGF0IHdpbGwgYmUgcmVuZGVyZWQgdG8uXG4gICAqXG4gICAqIEBwYXJhbSB2ZWMgLSBBIFZlY3RvcjQgY29udGFpbmluZyAoeCwgeSwgd2lkdGgsIGhlaWdodCkgb2YgdGhlIHZpZXdwb3J0XG4gICAqL1xuICBzZXRWaWV3cG9ydCh2ZWM6IElWZWN0b3I0KSB7XG4gICAgaWYgKHRoaXMuX192aWV3cG9ydCAhPSBudWxsKSB7XG4gICAgICB0aGlzLl9fdmlld3BvcnQuY29weUNvbXBvbmVudHModmVjKTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5fX3ZpZXdwb3J0ID0gTXV0YWJsZVZlY3RvcjQuZnJvbUNvcHlBcnJheShbdmVjLngsIHZlYy55LCB2ZWMueiwgdmVjLnddKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY3VycmVudCB2aWV3cG9ydCBzZXR0aW5ncy5cbiAgICogQHJldHVybnMgQSBWZWN0b3I0IGNvbnRhaW5pbmcgKHgsIHksIHdpZHRoLCBoZWlnaHQpIG9mIHRoZSB2aWV3cG9ydCwgb3IgdW5kZWZpbmVkIGlmIG5vdCBzZXRcbiAgICovXG4gIGdldFZpZXdwb3J0KCkge1xuICAgIGxldCB2aWV3cG9ydCA9IHRoaXMuX192aWV3cG9ydDtcbiAgICBpZiAodmlld3BvcnQgIT0gbnVsbCkge1xuICAgICAgdmlld3BvcnQgPSBSZW5kZXJQYXNzLl9fdG1wX1ZlY3RvcjRfMC5jb3B5Q29tcG9uZW50cyh2aWV3cG9ydCk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHZpZXdwb3J0O1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgYSBzY2lzc29yIHJlY3RhbmdsZSB0aGF0IGxpbWl0cyByZW5kZXJpbmcgdG8gdGhlIGdpdmVuIHBpeGVscy5cbiAgICpcbiAgICogVGhlIHJlY3RhbmdsZSBpcyBpbiByZW5kZXItdGFyZ2V0IHBpeGVscyB3aXRoIGEgdG9wLWxlZnQgb3JpZ2luLiBJdCBpcyBhXG4gICAqIGN1bGxpbmcgaGludCAoZm9yIGV4YW1wbGUsIHRoZSBzY3JlZW4gcHJvamVjdGlvbiBvZiBhbiBTREYncyB3b3JsZCBBQUJCKSwgc29cbiAgICogYmFja2VuZHMgdGhhdCBjYW5ub3QgYXBwbHkgaXQgc2ltcGx5IHJlbmRlciB0aGUgd2hvbGUgdGFyZ2V0LlxuICAgKlxuICAgKiBAcGFyYW0gcmVjdCAtIFRoZSBzY2lzc29yIHJlY3RhbmdsZSwgb3IgdW5kZWZpbmVkIHRvIHJlbmRlciB0aGUgd2hvbGUgdGFyZ2V0XG4gICAqL1xuICBzZXRTY2lzc29yUmVjdChyZWN0PzogUmVuZGVyUGFzc1NjaXNzb3JSZWN0KSB7XG4gICAgaWYgKHJlY3QgPT0gbnVsbCkge1xuICAgICAgdGhpcy5fX3NjaXNzb3JSZWN0ID0gdW5kZWZpbmVkO1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICB0aGlzLl9fc2Npc3NvclJlY3QgPSB7XG4gICAgICB4OiBNYXRoLmZsb29yKHJlY3QueCksXG4gICAgICB5OiBNYXRoLmZsb29yKHJlY3QueSksXG4gICAgICB3aWR0aDogTWF0aC5tYXgoMCwgTWF0aC5mbG9vcihyZWN0LndpZHRoKSksXG4gICAgICBoZWlnaHQ6IE1hdGgubWF4KDAsIE1hdGguZmxvb3IocmVjdC5oZWlnaHQpKSxcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHNjaXNzb3IgcmVjdGFuZ2xlIG9mIHRoaXMgcGFzcy5cbiAgICogQHJldHVybnMgVGhlIHNjaXNzb3IgcmVjdGFuZ2xlLCBvciB1bmRlZmluZWQgd2hlbiB0aGUgd2hvbGUgdGFyZ2V0IGlzIHJlbmRlcmVkXG4gICAqL1xuICBnZXRTY2lzc29yUmVjdCgpOiBSZW5kZXJQYXNzU2Npc3NvclJlY3QgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fc2Npc3NvclJlY3Q7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgcmVzb2x2ZSBmcmFtZWJ1ZmZlciBmb3IgbXVsdGlzYW1wbGluZy5cbiAgICogVGhlIHJlc29sdmUgZnJhbWVidWZmZXIgaXMgdXNlZCBhcyB0aGUgZGVzdGluYXRpb24gd2hlbiByZXNvbHZpbmcgbXVsdGlzYW1wbGVkIGNvbnRlbnQuXG4gICAqXG4gICAqIEBwYXJhbSBmcmFtZWJ1ZmZlciAtIFRoZSByZXNvbHZlIGZyYW1lYnVmZmVyLCBvciB1bmRlZmluZWQgdG8gZGlzYWJsZSByZXNvbHZpbmdcbiAgICovXG4gIHNldFJlc29sdmVGcmFtZWJ1ZmZlcihmcmFtZWJ1ZmZlcj86IEZyYW1lQnVmZmVyKSB7XG4gICAgdGhpcy5fX3Jlc29sdmVGcmFtZUJ1ZmZlciA9IGZyYW1lYnVmZmVyO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGN1cnJlbnQgcmVzb2x2ZSBmcmFtZWJ1ZmZlci5cbiAgICogQHJldHVybnMgVGhlIHJlc29sdmUgZnJhbWVidWZmZXIsIG9yIHVuZGVmaW5lZCBpZiBub3Qgc2V0XG4gICAqL1xuICBnZXRSZXNvbHZlRnJhbWVidWZmZXIoKTogRnJhbWVCdWZmZXIgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fcmVzb2x2ZUZyYW1lQnVmZmVyO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIHNlY29uZGFyeSByZXNvbHZlIGZyYW1lYnVmZmVyLlxuICAgKiBUaGlzIGNhbiBiZSB1c2VkIGZvciBhZGRpdGlvbmFsIHJlc29sdmUgb3BlcmF0aW9ucyBvciBtdWx0aS10YXJnZXQgcmVzb2x2aW5nLlxuICAgKlxuICAgKiBAcGFyYW0gZnJhbWVidWZmZXIgLSBUaGUgc2Vjb25kYXJ5IHJlc29sdmUgZnJhbWVidWZmZXIsIG9yIHVuZGVmaW5lZCB0byBkaXNhYmxlXG4gICAqL1xuICBzZXRSZXNvbHZlRnJhbWVidWZmZXIyKGZyYW1lYnVmZmVyPzogRnJhbWVCdWZmZXIpIHtcbiAgICB0aGlzLl9fcmVzb2x2ZUZyYW1lQnVmZmVyMiA9IGZyYW1lYnVmZmVyO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGN1cnJlbnQgc2Vjb25kYXJ5IHJlc29sdmUgZnJhbWVidWZmZXIuXG4gICAqIEByZXR1cm5zIFRoZSBzZWNvbmRhcnkgcmVzb2x2ZSBmcmFtZWJ1ZmZlciwgb3IgdW5kZWZpbmVkIGlmIG5vdCBzZXRcbiAgICovXG4gIGdldFJlc29sdmVGcmFtZWJ1ZmZlcjIoKTogRnJhbWVCdWZmZXIgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fcmVzb2x2ZUZyYW1lQnVmZmVyMjtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb3BpZXMgdGhlIG1haW4gZnJhbWVidWZmZXIgY29udGVudCB0byBib3RoIHJlc29sdmUgZnJhbWVidWZmZXJzIHVzaW5nIFdlYkdMLlxuICAgKiBUaGlzIG1ldGhvZCBoYW5kbGVzIHRoZSBibGl0IG9wZXJhdGlvbnMgZm9yIG11bHRpc2FtcGxpbmcgcmVzb2x2ZS5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBfY29weUZyYW1lYnVmZmVyVG9SZXNvbHZlRnJhbWVidWZmZXJzV2ViR0woKSB7XG4gICAgdGhpcy5fX2NvcHlGcmFtZWJ1ZmZlclRvUmVzb2x2ZUZyYW1lYnVmZmVySW5uZXIodGhpcy5fX3Jlc29sdmVGcmFtZUJ1ZmZlcik7XG4gICAgdGhpcy5fX2NvcHlGcmFtZWJ1ZmZlclRvUmVzb2x2ZUZyYW1lYnVmZmVySW5uZXIodGhpcy5fX3Jlc29sdmVGcmFtZUJ1ZmZlcjIpO1xuICB9XG5cbiAgLyoqXG4gICAqIEludGVybmFsIGhlbHBlciBtZXRob2QgZm9yIGNvcHlpbmcgZnJhbWVidWZmZXIgY29udGVudCB0byBhIHJlc29sdmUgZnJhbWVidWZmZXIuXG4gICAqXG4gICAqIEBwYXJhbSByZXNvbHZlRnJhbWVCdWZmZXIgLSBUaGUgdGFyZ2V0IHJlc29sdmUgZnJhbWVidWZmZXJcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19jb3B5RnJhbWVidWZmZXJUb1Jlc29sdmVGcmFtZWJ1ZmZlcklubmVyKHJlc29sdmVGcmFtZUJ1ZmZlcj86IEZyYW1lQnVmZmVyKSB7XG4gICAgaWYgKHJlc29sdmVGcmFtZUJ1ZmZlciA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IHJlcG8gPSB0aGlzLl9fZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGNvbnN0IHdlYkdMUmVzb3VyY2VGcmFtZUJ1ZmZlciA9IHJlcG8uZ2V0V2ViR0xSZXNvdXJjZSh0aGlzLl9fZnJhbWVCdWZmZXIhLmNnQXBpUmVzb3VyY2VVaWQpIGFzIFdlYkdMRnJhbWVidWZmZXI7XG4gICAgY29uc3Qgd2ViR0xSZXNvdXJjZVJlc29sdmVGcmFtZWJ1ZmZlciA9IHJlcG8uZ2V0V2ViR0xSZXNvdXJjZShcbiAgICAgIHJlc29sdmVGcmFtZUJ1ZmZlciEuY2dBcGlSZXNvdXJjZVVpZFxuICAgICkgYXMgV2ViR0xGcmFtZWJ1ZmZlcjtcblxuICAgIGlmICh3ZWJHTFJlc291cmNlRnJhbWVCdWZmZXIgPT0gbnVsbCB8fCB3ZWJHTFJlc291cmNlUmVzb2x2ZUZyYW1lYnVmZmVyID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCBnbHcgPSByZXBvLmN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyITtcbiAgICBjb25zdCBnbCA9IGdsdy5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcbiAgICBnbC5iaW5kRnJhbWVidWZmZXIoZ2wuUkVBRF9GUkFNRUJVRkZFUiwgd2ViR0xSZXNvdXJjZUZyYW1lQnVmZmVyKTtcbiAgICBnbC5iaW5kRnJhbWVidWZmZXIoZ2wuRFJBV19GUkFNRUJVRkZFUiwgd2ViR0xSZXNvdXJjZVJlc29sdmVGcmFtZWJ1ZmZlcik7XG4gICAgZ2wuYmxpdEZyYW1lYnVmZmVyKFxuICAgICAgMCxcbiAgICAgIDAsXG4gICAgICB0aGlzLl9fZnJhbWVCdWZmZXIhLndpZHRoLFxuICAgICAgdGhpcy5fX2ZyYW1lQnVmZmVyIS5oZWlnaHQsXG4gICAgICAwLFxuICAgICAgMCxcbiAgICAgIHJlc29sdmVGcmFtZUJ1ZmZlciEud2lkdGgsXG4gICAgICByZXNvbHZlRnJhbWVCdWZmZXIhLmhlaWdodCxcbiAgICAgIGdsLkNPTE9SX0JVRkZFUl9CSVQgfCBnbC5ERVBUSF9CVUZGRVJfQklULFxuICAgICAgZ2wuTkVBUkVTVFxuICAgICk7XG4gICAgZ2wuYmluZEZyYW1lYnVmZmVyKGdsLlJFQURfRlJBTUVCVUZGRVIsIG51bGwpO1xuICAgIGdsLmJpbmRGcmFtZWJ1ZmZlcihnbC5EUkFXX0ZSQU1FQlVGRkVSLCBudWxsKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb3BpZXMgdGV4dHVyZSBkYXRhIGZyb20gdGhlIGZpcnN0IHJlc29sdmUgZnJhbWVidWZmZXIgdG8gdGhlIHNlY29uZCB1c2luZyBXZWJHUFUuXG4gICAqIFRoaXMgbWV0aG9kIGhhbmRsZXMgdGV4dHVyZSBjb3B5aW5nIG9wZXJhdGlvbnMgZm9yIFdlYkdQVS1iYXNlZCByZW5kZXJpbmcuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2NvcHlSZXNvbHZlMVRvUmVzb2x2ZTJXZWJHcHUoKSB7XG4gICAgLy8gV2l0aG91dCBhIChNU0FBKSByZXNvbHZlIHRhcmdldCwgdGhlIHJlbmRlciB0YXJnZXQgaXRzZWxmIGlzIGNvcGllZCwgYXMgaW4gV2ViR0xcbiAgICAvLyAoX2NvcHlGcmFtZWJ1ZmZlclRvUmVzb2x2ZUZyYW1lYnVmZmVyc1dlYkdMIGJsaXRzIHRoZSByZW5kZXIgdGFyZ2V0IGludG8gdGhlIHNlY29uZCByZXNvbHZlIHRhcmdldCkuXG4gICAgY29uc3Qgc291cmNlID0gdGhpcy5fX3Jlc29sdmVGcmFtZUJ1ZmZlciA/PyB0aGlzLl9fZnJhbWVCdWZmZXI7XG4gICAgaWYgKHNvdXJjZSA9PSBudWxsIHx8IHRoaXMuX19yZXNvbHZlRnJhbWVCdWZmZXIyID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3Qgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS53ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBzb3VyY2UuY29sb3JBdHRhY2htZW50cy5sZW5ndGg7IGkrKykge1xuICAgICAgaWYgKFxuICAgICAgICBzb3VyY2UuY29sb3JBdHRhY2htZW50c1tpXSA9PSBudWxsIHx8XG4gICAgICAgIHRoaXMuX19yZXNvbHZlRnJhbWVCdWZmZXIyLmNvbG9yQXR0YWNobWVudHNbaV0gPT0gbnVsbCB8fFxuICAgICAgICAhKHNvdXJjZS5jb2xvckF0dGFjaG1lbnRzW2ldLl90ZXh0dXJlUmVzb3VyY2VVaWQgPj0gMCkgfHxcbiAgICAgICAgLy8gQSBtdWx0aXNhbXBsZWQgYXR0YWNobWVudCBjYW5ub3QgYmUgY29waWVkIChpdCBuZWVkcyBhIHJlc29sdmUgdGFyZ2V0KS5cbiAgICAgICAgKChzb3VyY2UuY29sb3JBdHRhY2htZW50c1tpXSBhcyB7IHNhbXBsZUNvdW50PzogbnVtYmVyIH0pLnNhbXBsZUNvdW50ID8/IDEpID4gMSB8fFxuICAgICAgICB0aGlzLl9fcmVzb2x2ZUZyYW1lQnVmZmVyMi5jb2xvckF0dGFjaG1lbnRzW2ldLl90ZXh0dXJlUmVzb3VyY2VVaWQgPT09IC0xXG4gICAgICApIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG5cbiAgICAgIC8vIGlmIChcbiAgICAgIC8vICAgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LmlzTWlwcG1hcHBlZFRleHR1cmUoXG4gICAgICAvLyAgICAgdGhpcy5fX3Jlc29sdmVGcmFtZUJ1ZmZlcjIuY29sb3JBdHRhY2htZW50c1tpXS5fdGV4dHVyZVJlc291cmNlVWlkXG4gICAgICAvLyAgIClcbiAgICAgIC8vICkge1xuICAgICAgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LmNvcHlUZXh0dXJlRGF0YShcbiAgICAgICAgc291cmNlLmNvbG9yQXR0YWNobWVudHNbaV0uX3RleHR1cmVSZXNvdXJjZVVpZCxcbiAgICAgICAgdGhpcy5fX3Jlc29sdmVGcmFtZUJ1ZmZlcjIuY29sb3JBdHRhY2htZW50c1tpXS5fdGV4dHVyZVJlc291cmNlVWlkXG4gICAgICApO1xuICAgICAgLy8gfSBlbHNlIHtcbiAgICAgIC8vICAgd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LmRlbGV0ZVRleHR1cmUoXG4gICAgICAvLyAgICAgdGhpcy5fX3Jlc29sdmVGcmFtZUJ1ZmZlcjIuY29sb3JBdHRhY2htZW50c1tpXS5fdGV4dHVyZVJlc291cmNlVWlkXG4gICAgICAvLyAgICk7XG4gICAgICAvLyAgIFtcbiAgICAgIC8vICAgICB0aGlzLl9fcmVzb2x2ZUZyYW1lQnVmZmVyMi5jb2xvckF0dGFjaG1lbnRzW2ldLl90ZXh0dXJlUmVzb3VyY2VVaWQsXG4gICAgICAvLyAgICAgdGhpcy5fX3Jlc29sdmVGcmFtZUJ1ZmZlcjIuY29sb3JBdHRhY2htZW50c1tpXS5fdGV4dHVyZVZpZXdSZXNvdXJjZVVpZCxcbiAgICAgIC8vICAgXSA9IHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5kdXBsaWNhdGVUZXh0dXJlQXNNaXBtYXBwZWQoXG4gICAgICAvLyAgICAgdGhpcy5fX3Jlc29sdmVGcmFtZUJ1ZmZlci5jb2xvckF0dGFjaG1lbnRzW2ldLl90ZXh0dXJlUmVzb3VyY2VVaWRcbiAgICAgIC8vICAgKTtcbiAgICAgIC8vIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQXNzb2NpYXRlcyBhIHNwZWNpZmljIG1hdGVyaWFsIHdpdGggYSBwcmltaXRpdmUgZm9yIHRoaXMgcmVuZGVyIHBhc3MuXG4gICAqIFdoZW4gcmVuZGVyaW5nIHRoZSBzcGVjaWZpZWQgcHJpbWl0aXZlLCB0aGUgcmVuZGVyIHBhc3Mgd2lsbCB1c2UgdGhpcyBtYXRlcmlhbFxuICAgKiBpbnN0ZWFkIG9mIHRoZSBwcmltaXRpdmUncyBkZWZhdWx0IG1hdGVyaWFsLlxuICAgKlxuICAgKiBAcGFyYW0gbWF0ZXJpYWwgLSBUaGUgbWF0ZXJpYWwgdG8gdXNlIGZvciB0aGUgcHJpbWl0aXZlXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgdGFyZ2V0IHByaW1pdGl2ZSB0byBvdmVycmlkZSB0aGUgbWF0ZXJpYWwgZm9yXG4gICAqL1xuICBzZXRNYXRlcmlhbEZvclByaW1pdGl2ZShtYXRlcmlhbDogTWF0ZXJpYWwsIHByaW1pdGl2ZTogUHJpbWl0aXZlKSB7XG4gICAgaWYgKHRoaXMuX19wcmltaXRpdmVNYXRlcmlhbC5nZXQocHJpbWl0aXZlLm9iamVjdFVJRCk/LmRlcmVmKCkgPT09IG1hdGVyaWFsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHRoaXMuX19wcmltaXRpdmVNYXRlcmlhbC5zZXQocHJpbWl0aXZlLm9iamVjdFVJRCwgbmV3IFdlYWtSZWYobWF0ZXJpYWwpKTtcbiAgICB0aGlzLl9kcmF3U3RhdGVWZXJzaW9uKys7XG4gICAgLy8gTm90aGluZyByZWFkcyB0aGUgb3ZlcnJpZGUgd2hpbGUgYSBXZWJHUFUgcmVuZGVyIGJ1bmRsZSBpcyByZXBsYXllZCwgc28gaXRzIGNvbGxlY3Rpb24gaXMgbm90aWNlZCBoZXJlLlxuICAgIFJlbmRlclBhc3MuX19nZXRPdmVycmlkZVJlZ2lzdHJ5KCkucmVnaXN0ZXIobWF0ZXJpYWwsIHtcbiAgICAgIHJlbmRlclBhc3NSZWY6IG5ldyBXZWFrUmVmKHRoaXMpLFxuICAgICAgcHJpbWl0aXZlT2JqZWN0VUlEOiBwcmltaXRpdmUub2JqZWN0VUlELFxuICAgIH0pO1xuXG4gICAgLy8gdGhpcy5fX3NldHVwTWF0ZXJpYWwobWF0ZXJpYWwsIHByaW1pdGl2ZSk7c1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgYSBkZWZhdWx0IG1hdGVyaWFsIGZvciBhbGwgcHJpbWl0aXZlcyBpbiB0aGlzIHJlbmRlciBwYXNzLlxuICAgKiBUaGlzIG1hdGVyaWFsIHdpbGwgYmUgdXNlZCBmb3IgYW55IHByaW1pdGl2ZSB0aGF0IGRvZXNuJ3QgaGF2ZSBhIHNwZWNpZmljXG4gICAqIG1hdGVyaWFsIG92ZXJyaWRlIHNldCB2aWEgc2V0TWF0ZXJpYWxGb3JQcmltaXRpdmUoKS5cbiAgICpcbiAgICogQHBhcmFtIG1hdGVyaWFsIC0gVGhlIGRlZmF1bHQgbWF0ZXJpYWwgdG8gdXNlIGZvciBhbGwgcHJpbWl0aXZlc1xuICAgKi9cbiAgc2V0TWF0ZXJpYWwobWF0ZXJpYWw6IE1hdGVyaWFsKSB7XG4gICAgdGhpcy5fX3NldERlZmF1bHRNYXRlcmlhbChtYXRlcmlhbCk7XG5cbiAgICAvLyB0aGlzLl9fc2V0dXBNYXRlcmlhbChtYXRlcmlhbCk7XG4gIH1cblxuICAvKipcbiAgICogVGhlIHN0ZW5jaWwgcmVmZXJlbmNlIG9mIHRoZSBkcmF3cyBvZiB0aGlzIHBhc3MgKDAgdG8gMjU1KTogdGhlIHZhbHVlIHRoZWlyIG1hdGVyaWFsJ3MgYHJlbmRlclN0YXRlLnN0ZW5jaWxgXG4gICAqIGNvbXBhcmVzIHdpdGggYW5kIHdyaXRlcyB3aXRoIGAncmVwbGFjZSdgLiBEZWZhdWx0cyB0byAwLiBBIHBhc3MgdGhhdCBuZWVkcyBvdGhlciByZWZlcmVuY2VzIGlzIHNwbGl0IGludG8gcGFzc2VzLlxuICAgKi9cbiAgZ2V0IHN0ZW5jaWxSZWZlcmVuY2UoKTogbnVtYmVyIHtcbiAgICByZXR1cm4gdGhpcy5fX3N0ZW5jaWxSZWZlcmVuY2U7XG4gIH1cblxuICBzZXQgc3RlbmNpbFJlZmVyZW5jZSh2YWx1ZTogbnVtYmVyKSB7XG4gICAgaWYgKCFOdW1iZXIuaXNJbnRlZ2VyKHZhbHVlKSB8fCB2YWx1ZSA8IDAgfHwgdmFsdWUgPiAweGZmKSB7XG4gICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKGBSZW5kZXJQYXNzLnN0ZW5jaWxSZWZlcmVuY2UgbXVzdCBiZSBhbiBpbnRlZ2VyIGZyb20gMCB0byAyNTUsIGJ1dCAke3ZhbHVlfSB3YXMgZ2l2ZW4uYCk7XG4gICAgfVxuICAgIHRoaXMuX19zdGVuY2lsUmVmZXJlbmNlID0gdmFsdWU7XG4gIH1cblxuICAvKiogV2hldGhlciB0byBlbmFibGUgZGVwdGggdGVzdGluZyBkdXJpbmcgcmVuZGVyaW5nICovXG4gIGdldCBpc0RlcHRoVGVzdCgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5fX2lzRGVwdGhUZXN0O1xuICB9XG5cbiAgc2V0IGlzRGVwdGhUZXN0KHZhbHVlOiBib29sZWFuKSB7XG4gICAgaWYgKHZhbHVlICE9PSB0aGlzLl9faXNEZXB0aFRlc3QpIHtcbiAgICAgIHRoaXMuX19pc0RlcHRoVGVzdCA9IHZhbHVlO1xuICAgICAgLy8gVGhlIHJlY29yZGVkIFdlYkdQVSByZW5kZXIgYnVuZGxlcyBob2xkIHBpcGVsaW5lcyB3aXRoIHRoZSBwcmV2aW91cyBkZXB0aCBzdGF0ZS5cbiAgICAgIHRoaXMuX2RyYXdTdGF0ZVZlcnNpb24rKztcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogRGVwdGggd3JpdGUgbWFzayBmb3IgcHJpbWl0aXZlcyBkcmF3aW5nLlxuICAgKiBXaGVuIGZhbHNlLCBkZXB0aCB2YWx1ZXMgYXJlIG5vdCB3cml0dGVuIHRvIHRoZSBkZXB0aCBidWZmZXIsIGJ1dCBkZXB0aCBjbGVhciBpcyBzdGlsbCBwZXJmb3JtZWQuXG4gICAqL1xuICBnZXQgZGVwdGhXcml0ZU1hc2soKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX19kZXB0aFdyaXRlTWFzaztcbiAgfVxuXG4gIHNldCBkZXB0aFdyaXRlTWFzayh2YWx1ZTogYm9vbGVhbikge1xuICAgIGlmICh2YWx1ZSAhPT0gdGhpcy5fX2RlcHRoV3JpdGVNYXNrKSB7XG4gICAgICB0aGlzLl9fZGVwdGhXcml0ZU1hc2sgPSB2YWx1ZTtcbiAgICAgIHRoaXMuX2RyYXdTdGF0ZVZlcnNpb24rKztcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgZGVmYXVsdCBtYXRlcmlhbCBhc3NpZ25lZCB0byB0aGlzIHJlbmRlciBwYXNzLlxuICAgKiBAcmV0dXJucyBUaGUgZGVmYXVsdCBtYXRlcmlhbCwgb3IgdW5kZWZpbmVkIGlmIG5vbmUgaXMgc2V0XG4gICAqL1xuICBnZXQgbWF0ZXJpYWwoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19tYXRlcmlhbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBzcGVjaWZpYyBtYXRlcmlhbCBhc3NpZ25lZCB0byBhIHByaW1pdGl2ZSwgaWYgYW55LlxuICAgKlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlIC0gVGhlIHByaW1pdGl2ZSB0byBnZXQgdGhlIG1hdGVyaWFsIGZvclxuICAgKiBAcmV0dXJucyBUaGUgbWF0ZXJpYWwgYXNzaWduZWQgdG8gdGhlIHByaW1pdGl2ZSwgb3IgdW5kZWZpbmVkIGlmIG5vbmUgaXMgc2V0XG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2dldE1hdGVyaWFsT2YocHJpbWl0aXZlOiBQcmltaXRpdmUpIHtcbiAgICBjb25zdCBtYXRlcmlhbFJlZiA9IHRoaXMuX19wcmltaXRpdmVNYXRlcmlhbC5nZXQocHJpbWl0aXZlLm9iamVjdFVJRCk7XG4gICAgaWYgKG1hdGVyaWFsUmVmID09PSB1bmRlZmluZWQpIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIGNvbnN0IG1hdGVyaWFsID0gbWF0ZXJpYWxSZWYuZGVyZWYoKTtcbiAgICBpZiAobWF0ZXJpYWwgPT09IHVuZGVmaW5lZCkge1xuICAgICAgLy8gVGhlIG92ZXJyaWRlIHdhcyBjb2xsZWN0ZWQsIHNvIHRoZSBwcmltaXRpdmUgZmFsbHMgYmFjayB0byBhbm90aGVyIG1hdGVyaWFsOiB0aGUgc29ydGVkIGRyYXcgb3JkZXIgYW5kIHRoZVxuICAgICAgLy8gcmVjb3JkZWQgV2ViR1BVIHJlbmRlciBidW5kbGVzIHdlcmUgbWFkZSBmb3IgdGhlIG92ZXJyaWRlLCBhbmQgYXJlIG1hZGUgYWdhaW4gZnJvbSB0aGUgbmV4dCBmcmFtZSBvbi5cbiAgICAgIHRoaXMuX19wcmltaXRpdmVNYXRlcmlhbC5kZWxldGUocHJpbWl0aXZlLm9iamVjdFVJRCk7XG4gICAgICB0aGlzLl9kcmF3U3RhdGVWZXJzaW9uKys7XG4gICAgfVxuICAgIHJldHVybiBtYXRlcmlhbDtcbiAgfVxuXG4gIC8qKiBDcmVhdGVkIG9uIGZpcnN0IHVzZSwgc28gdGhhdCBpbXBvcnRpbmcgdGhlIG1vZHVsZSBkb2VzIG5vIHdvcmsuICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0T3ZlcnJpZGVSZWdpc3RyeSgpIHtcbiAgICBSZW5kZXJQYXNzLl9fb3ZlcnJpZGVSZWdpc3RyeSA/Pz0gbmV3IEZpbmFsaXphdGlvblJlZ2lzdHJ5KFJlbmRlclBhc3MuX29uT3ZlcnJpZGVDb2xsZWN0ZWQpO1xuICAgIHJldHVybiBSZW5kZXJQYXNzLl9fb3ZlcnJpZGVSZWdpc3RyeTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDYWxsZWQgYWZ0ZXIgYSBtYXRlcmlhbCBnaXZlbiB0byBgc2V0TWF0ZXJpYWxGb3JQcmltaXRpdmVgIHdhcyBjb2xsZWN0ZWQ6IGlmIHRoZSBwcmltaXRpdmUncyBvdmVycmlkZSBpcyBnb25lIChpdFxuICAgKiB3YXMgbm90IHJlcGxhY2VkIGJ5IGEgbGl2ZSBtYXRlcmlhbCBzaW5jZSksIHRoZSBwcmltaXRpdmUgZmFsbHMgYmFjayB0byBhbm90aGVyIG1hdGVyaWFsLCBzbyB0aGUgcGFzcyBzb3J0cyBhbmRcbiAgICogcmVjb3JkcyBpdHMgV2ViR1BVIHJlbmRlciBidW5kbGVzIGFnYWluLlxuICAgKiBAaW50ZXJuYWwgRXhwb3J0ZWQgZm9yIHRoZSB0ZXN0c1xuICAgKi9cbiAgc3RhdGljIF9vbk92ZXJyaWRlQ29sbGVjdGVkKHtcbiAgICByZW5kZXJQYXNzUmVmLFxuICAgIHByaW1pdGl2ZU9iamVjdFVJRCxcbiAgfToge1xuICAgIHJlbmRlclBhc3NSZWY6IFdlYWtSZWY8UmVuZGVyUGFzcz47XG4gICAgcHJpbWl0aXZlT2JqZWN0VUlEOiBQcmltaXRpdmVSbk9iamVjdFVJRDtcbiAgfSkge1xuICAgIGNvbnN0IHJlbmRlclBhc3MgPSByZW5kZXJQYXNzUmVmLmRlcmVmKCk7XG4gICAgY29uc3QgbWF0ZXJpYWxSZWYgPSByZW5kZXJQYXNzPy5fX3ByaW1pdGl2ZU1hdGVyaWFsLmdldChwcmltaXRpdmVPYmplY3RVSUQpO1xuICAgIGlmIChyZW5kZXJQYXNzICE9PSB1bmRlZmluZWQgJiYgbWF0ZXJpYWxSZWYgIT09IHVuZGVmaW5lZCAmJiBtYXRlcmlhbFJlZi5kZXJlZigpID09PSB1bmRlZmluZWQpIHtcbiAgICAgIHJlbmRlclBhc3MuX19wcmltaXRpdmVNYXRlcmlhbC5kZWxldGUocHJpbWl0aXZlT2JqZWN0VUlEKTtcbiAgICAgIHJlbmRlclBhc3MuX2RyYXdTdGF0ZVZlcnNpb24rKztcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgbWF0ZXJpYWwgZm9yIGFsbCBwcmltaXRpdmVzIChgc2V0TWF0ZXJpYWxgKSBvciBvZiB0aGUgYnVmZmVyLWxlc3MgcmVuZGVyaW5nLCBhbmQgcmVjb3JkcyB0aGUgY2hhbmdlIG9mIHRoZVxuICAgKiBvdmVycmlkZSAoc2VlIGBfZHJhd1N0YXRlVmVyc2lvbmApLlxuICAgKi9cbiAgcHJpdmF0ZSBfX3NldERlZmF1bHRNYXRlcmlhbChtYXRlcmlhbDogTWF0ZXJpYWwpIHtcbiAgICBpZiAodGhpcy5fX21hdGVyaWFsID09PSBtYXRlcmlhbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICB0aGlzLl9fbWF0ZXJpYWwgPSBtYXRlcmlhbDtcbiAgICB0aGlzLl9kcmF3U3RhdGVWZXJzaW9uKys7XG4gIH1cblxuICAvKipcbiAgICogRGV0ZXJtaW5lcyB0aGUgYXBwcm9wcmlhdGUgbWF0ZXJpYWwgdG8gdXNlIGZvciByZW5kZXJpbmcgYSBwcmltaXRpdmUuXG4gICAqIFRoZSBwcmlvcml0eSBvcmRlciBpczpcbiAgICogMS4gUHJpbWl0aXZlLXNwZWNpZmljIG1hdGVyaWFsIChzZXQgdmlhIHNldE1hdGVyaWFsRm9yUHJpbWl0aXZlKVxuICAgKiAyLiBSZW5kZXIgcGFzcyBkZWZhdWx0IG1hdGVyaWFsIChzZXQgdmlhIHNldE1hdGVyaWFsKVxuICAgKiAzLiBQcmltaXRpdmUncyBvd24gbWF0ZXJpYWxcbiAgICpcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBwcmltaXRpdmUgdG8gZ2V0IHRoZSBtYXRlcmlhbCBmb3JcbiAgICogQHJldHVybnMgVGhlIG1hdGVyaWFsIHRoYXQgc2hvdWxkIGJlIHVzZWQgZm9yIHJlbmRlcmluZyB0aGUgcHJpbWl0aXZlXG4gICAqL1xuICBnZXRBcHByb3ByaWF0ZU1hdGVyaWFsKHByaW1pdGl2ZTogUHJpbWl0aXZlKTogTWF0ZXJpYWwge1xuICAgIC8vIE1vc3QgcGFzc2VzIGhhdmUgbm8gcGVyLXByaW1pdGl2ZSBvdmVycmlkZXM7IHNraXAgdGhlIG1hcCBsb29rdXAgaW4gdGhhdCBjb21tb24gY2FzZS5cbiAgICBsZXQgbWF0ZXJpYWwgPSB0aGlzLl9fcHJpbWl0aXZlTWF0ZXJpYWwuc2l6ZSAhPT0gMCA/IHRoaXMuX2dldE1hdGVyaWFsT2YocHJpbWl0aXZlKSA6IHVuZGVmaW5lZDtcblxuICAgIGlmIChtYXRlcmlhbCAhPSBudWxsKSB7XG4gICAgfSBlbHNlIGlmICh0aGlzLl9fbWF0ZXJpYWwgIT0gbnVsbCkge1xuICAgICAgbWF0ZXJpYWwgPSB0aGlzLl9fbWF0ZXJpYWw7XG4gICAgfSBlbHNlIHtcbiAgICAgIG1hdGVyaWFsID0gcHJpbWl0aXZlLm1hdGVyaWFsO1xuICAgIH1cbiAgICByZXR1cm4gbWF0ZXJpYWw7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgdW5pcXVlIGlkZW50aWZpZXIgZm9yIHRoaXMgcmVuZGVyIHBhc3MuXG4gICAqIEByZXR1cm5zIFRoZSByZW5kZXIgcGFzcyBVSURcbiAgICovXG4gIGdldCByZW5kZXJQYXNzVUlEKCkge1xuICAgIHJldHVybiB0aGlzLl9fcmVuZGVyUGFzc1VJRDtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUlBLFNBQVMsd0JBQXdCO0FBQ2pDLFNBQVMsOEJBQThCO0FBQ3ZDLFNBQVMsZ0JBQWdCO0FBQ3pCLFNBQVMscUJBQTZDO0FBRXRELFNBQVMsaUJBQWlCO0FBSTFCLFNBQVMsc0JBQXNCO0FBQy9CLFNBQVMsZUFBZTtBQWlDakIsSUFBTSxjQUFOLE1BQU0sb0JBQW1CLFNBQVM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBNEp2QyxZQUFZLFFBQWdCO0FBQzFCLFVBQU07QUExSlIsU0FBUUEsS0FBa0QsQ0FBQztBQUMzRCxTQUFRQyxLQUFtRCxDQUFDO0FBQzVELFNBQVFDLEtBQXdELENBQUM7QUFDakUsU0FBUUMsS0FBb0MsQ0FBQztBQUM3QyxTQUFRQyxLQUE2QyxDQUFDO0FBUXRELFNBQVFDLEtBQW9FLG9CQUFJLElBQUk7QUFJcEY7QUFBQTtBQUFBLFNBQU8scUJBQXFCO0FBRTVCO0FBQUEsU0FBTyxxQkFBcUI7QUFFNUI7QUFBQSxTQUFPLHVCQUF1QjtBQUM5QixTQUFRQyxLQUFnQjtBQUN4QixTQUFRQyxLQUFtQjtBQUMzQixTQUFRQyxLQUFxQjtBQUc3QjtBQUFBLFNBQU8sYUFBYSxRQUFRLGNBQWMsQ0FBQyxHQUFHLEdBQUcsR0FBRyxDQUFDLENBQUM7QUFFdEQ7QUFBQSxTQUFPLGFBQWE7QUFFcEI7QUFBQSxTQUFPLGVBQWU7QUF5Q3RCO0FBQUE7QUFBQTtBQUFBO0FBQUEsU0FBTywwQ0FBMEM7QUFFakQ7QUFBQSxTQUFPLHVDQUF1QyxjQUFjO0FBTTVEO0FBQUE7QUFBQSxTQUFPLGdCQUFnQjtBQUV2QjtBQUFBLFNBQU8sZ0JBQWdCO0FBSXZCO0FBQUE7QUFBQSxTQUFPLG1CQUFtQjtBQUUxQjtBQUFBLFNBQU8sd0JBQXdCO0FBRS9CO0FBQUEsU0FBTyw0QkFBNEI7QUFFbkM7QUFBQSxTQUFPLCtCQUErQjtBQUV0QztBQUFBLFNBQU8scUJBQStCLENBQUM7QUFNdkM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLFNBQU8sa0JBQXNDO0FBRTdDO0FBQUEsU0FBTyxzQ0FBc0M7QUFFN0M7QUFBQSxTQUFPLDZDQUE2QztBQUVwRDtBQUFBLFNBQU8sdUNBQXVDO0FBRTlDO0FBQUEsU0FBTyw2QkFBNkI7QUFPcEM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsU0FBTyxvQkFBb0I7QUFFM0I7QUFBQSxTQUFPLDJCQUEyQjtBQUVsQztBQUFBLFNBQU8sNkJBQTZCO0FBR3BDO0FBQUEsU0FBTyw0QkFBNEI7QUFHbkM7QUFBQSxTQUFPLGlDQUFpQztBQUd4QztBQUFBLFNBQU8scUNBQXFDO0FBRzVDO0FBQUEsU0FBTyx3Q0FBd0M7QUFHL0M7QUFBQSxTQUFPLDJCQUEyQjtBQXNCaEMsU0FBS0MsSUFBVztBQUNoQixTQUFLLHdDQUF3QyxJQUFJLFVBQVUsTUFBTTtBQUNqRSxTQUFLQyxLQUFrQixFQUFFLFlBQVdDO0FBQUEsRUFDdEM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBckhBLElBQUksY0FBdUM7QUFDekMsV0FBTyxLQUFLQztBQUFBLEVBQ2Q7QUFBQSxFQUVBLElBQUksWUFBWSxhQUFzQztBQUNwRCxRQUFJLEtBQUtBLE9BQWtCLGFBQWE7QUFDdEM7QUFBQSxJQUNGO0FBQ0EsU0FBS0EsS0FBZ0I7QUFDckIsU0FBS0gsRUFBUyxzQkFBc0Isb0JBQW9CO0FBQUEsRUFDMUQ7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFBLDJCQUF3QztBQUN0QyxVQUFNLGNBQWMsS0FBS0c7QUFDekIsUUFBSSxlQUFlLFFBQVEsWUFBWSxhQUFhO0FBQ2xELGFBQU8sS0FBS0gsRUFBUyxzQkFBc0I7QUFBQSxJQUM3QztBQUNBLFdBQU87QUFBQSxFQUNUO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQW1HQSw0QkFBNEIsVUFBbUI7QUFDN0MsU0FBSyw0QkFBNEI7QUFDakMsU0FBS0ksR0FBcUI7QUFBQSxFQUM1QjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSx3Q0FBd0MsVUFBbUI7QUFDekQsU0FBSyx3Q0FBd0M7QUFDN0MsU0FBS0EsR0FBcUI7QUFBQSxFQUM1QjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxxQ0FBcUMsVUFBbUI7QUFDdEQsU0FBSyxxQ0FBcUM7QUFDMUMsU0FBS0EsR0FBcUI7QUFBQSxFQUM1QjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxpQ0FBaUMsVUFBbUI7QUFDbEQsU0FBSyxpQ0FBaUM7QUFDdEMsU0FBS0EsR0FBcUI7QUFBQSxFQUM1QjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSw0QkFBNEI7QUFDMUIsV0FBTyxLQUFLLDBDQUEwQztBQUFBLEVBQ3hEO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVlBLHVCQUNFLGVBQ0EsaUNBQ0EsVUFDQTtBQUNBLFNBQUssdUNBQXVDO0FBQzVDLFNBQUssMENBQTBDO0FBQy9DLFNBQUtDLEdBQXFCLFFBQVE7QUFLbEMsU0FBSywyQkFBMkI7QUFBQSxFQUNsQztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFTQSxpQ0FBaUMsVUFBb0I7QUFDbkQsU0FBSyx1Q0FBdUMsY0FBYztBQUMxRCxTQUFLLDBDQUEwQztBQUMvQyxTQUFLQSxHQUFxQixRQUFRO0FBS2xDLFNBQUssMkJBQTJCO0FBQUEsRUFDbEM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFBLFFBQVE7QUEvU1Y7QUFnVEksVUFBTSxhQUFhLElBQUksWUFBVyxLQUFLTCxDQUFRO0FBQy9DLGVBQVcsbUJBQW1CLEdBQUcsS0FBSyxVQUFVLFdBQVcsSUFBSTtBQUMvRCxlQUFXVCxLQUFhLEtBQUtBLEdBQVcsT0FBTztBQUMvQyxlQUFXQyxLQUE0QixLQUFLQSxHQUEwQixPQUFPO0FBQzdFLGVBQVdDLEtBQWlDLEtBQUtBLEdBQStCLE9BQU87QUFDdkYsZUFBV0MsS0FBbUIsS0FBS0EsR0FBaUIsT0FBTztBQUMzRCxlQUFXQyxLQUE0QixLQUFLQSxHQUEwQixPQUFPO0FBQzdFLGVBQVdXLEtBQWdCLEtBQUtBO0FBQ2hDLGVBQVdDLEtBQXVCLEtBQUtBO0FBQ3ZDLGVBQVdDLEtBQXdCLEtBQUtBO0FBQ3hDLGVBQVdDLE1BQWEsVUFBS0EsT0FBTCxtQkFBaUI7QUFDekMsZUFBVyxxQkFBcUIsS0FBSztBQUNyQyxlQUFXLHFCQUFxQixLQUFLO0FBQ3JDLGVBQVcsdUJBQXVCLEtBQUs7QUFDdkMsZUFBVyxjQUFjLEtBQUs7QUFDOUIsZUFBVyxhQUFhLEtBQUssV0FBVyxNQUFNO0FBQzlDLGVBQVcsYUFBYSxLQUFLO0FBQzdCLGVBQVcsZUFBZSxLQUFLO0FBQy9CLGVBQVdWLEtBQXFCLEtBQUtBO0FBQ3JDLGVBQVcsa0JBQWtCLEtBQUs7QUFDbEMsZUFBV0ksS0FBZ0IsS0FBS0E7QUFDaEMsZUFBV08sS0FBYSxLQUFLQTtBQUM3QixlQUFXZCxLQUFzQixJQUFJLElBQUksS0FBS0EsRUFBbUI7QUFDakUsZUFBVyxnQkFBZ0IsS0FBSztBQUNoQyxlQUFXLGdCQUFnQixLQUFLO0FBQ2hDLGVBQVcsNEJBQTRCLEtBQUs7QUFDNUMsZUFBVyxpQ0FBaUMsS0FBSztBQUNqRCxlQUFXLHdDQUF3QyxLQUFLO0FBQ3hELGVBQVdlLEtBQXNCLEtBQUtBO0FBQ3RDLGVBQVdDLEtBQXVCLEtBQUtBO0FBQ3ZDLGVBQVdDLE1BQWlDLFVBQUtBLE9BQUwsbUJBQXFDO0FBQ2pGLGVBQVcsbUJBQW1CLEtBQUs7QUFDbkMsZUFBVyx3QkFBd0IsS0FBSztBQUN4QyxlQUFXLDRCQUE0QixLQUFLO0FBQzVDLGVBQVcsK0JBQStCLEtBQUs7QUFDL0MsZUFBVyxxQkFBcUIsS0FBSyxtQkFBbUIsT0FBTztBQUMvRCxlQUFXLG9CQUFvQixLQUFLO0FBQ3BDLGVBQVcsc0NBQXNDLEtBQUs7QUFDdEQsZUFBVyw2Q0FBNkMsS0FBSztBQUM3RCxlQUFXLHVDQUF1QyxLQUFLO0FBQ3ZELGVBQVcsMkJBQTJCLEtBQUs7QUFDM0MsZUFBVyw2QkFBNkIsS0FBSztBQUU3QyxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUUEscUJBQXFCLE1BQWtCO0FBQ3JDLFNBQUtGLEtBQXNCO0FBQUEsRUFDN0I7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFBLHNCQUFzQixNQUFrQjtBQUN0QyxTQUFLQyxLQUF1QjtBQUFBLEVBQzlCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRQSxjQUFjO0FBQ1osUUFBSSxLQUFLRCxNQUF1QixNQUFNO0FBQ3BDLFdBQUtBLEdBQW9CO0FBQUEsSUFDM0I7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRQSxlQUFlO0FBQ2IsUUFBSSxLQUFLQyxNQUF3QixNQUFNO0FBQ3JDLFdBQUtBLEdBQXFCO0FBQUEsSUFDNUI7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVNBLFlBQVksVUFBK0I7QUFDekMsZUFBVyxVQUFVLFVBQVU7QUFFN0IsVUFBSSxXQUFXLFFBQVc7QUFDeEI7QUFBQSxNQUNGO0FBQ0EsWUFBTSxzQkFBc0IsT0FBTyxjQUFjO0FBQ2pELFdBQUtwQixHQUEwQixLQUFLLG1CQUFtQjtBQUN2RCxZQUFNLHdCQUF3QixpQkFBaUIscUJBQXFCLEtBQUs7QUFLekUsWUFBTSxvQkFBb0Isc0JBQ3ZCLElBQUksQ0FBQyxPQUE0QixHQUFHLE1BQWdFLEVBQ3BHLE9BQU8sQ0FBQyxNQUE0QyxLQUFLLElBQUk7QUFHaEUsWUFBTSxNQUF1RCxLQUFLRCxHQUMvRCxPQUFPLGlCQUFpQixFQUN4QixPQUFPLENBQUN1QixNQUFzREMsWUFBNEM7QUFDekcsUUFBQUQsS0FBSSxJQUFJQyxRQUFPLFdBQVdBLE9BQU07QUFDaEMsZUFBT0Q7QUFBQSxNQUNULEdBQUcsb0JBQUksSUFBSSxDQUFDO0FBRWQsV0FBS3ZCLEtBQWEsTUFBTSxLQUFLLElBQUksT0FBTyxDQUFDO0FBQUEsSUFDM0M7QUFFQSxTQUFLYSxHQUFxQjtBQUMxQixTQUFLWCxLQUFpQyxDQUFDO0FBQ3ZDLFNBQUt1QixHQUFzQztBQUFBLEVBQzdDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRUVosS0FBdUI7QUFDN0IsU0FBS1YsS0FBbUIsQ0FBQztBQUN6QixTQUFLQyxLQUE0QixDQUFDO0FBQ2xDLFNBQUtzQixHQUF3QjtBQUFBLEVBQy9CO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLElBQUksV0FBZ0M7QUFDbEMsV0FBTyxLQUFLMUI7QUFBQSxFQUNkO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBYUEsZ0JBQWdCO0FBQ2QsU0FBS0csS0FBbUIsQ0FBQztBQUN6QixTQUFLQyxLQUE0QixDQUFDO0FBQ2xDLFNBQUtGLEtBQWlDLENBQUM7QUFDdkMsU0FBS0QsS0FBNEIsQ0FBQztBQUNsQyxTQUFLRCxLQUFhLENBQUM7QUFBQSxFQUNyQjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUVF5QixLQUF3QztBQUM5QyxVQUFNLGVBQWUsQ0FBQyxPQUE0QjtBQUNoRCxVQUFJLEdBQUcsUUFBUTtBQUNiLHFCQUFhLEdBQUcsTUFBTTtBQUFBLE1BQ3hCO0FBQ0EsYUFBTztBQUFBLElBQ1Q7QUFDQSxTQUFLdkIsS0FBaUMsS0FBS0QsR0FBMEIsSUFBSSxDQUFDLE9BQTRCO0FBQ3BHLGFBQU8sYUFBYSxFQUFFO0FBQUEsSUFDeEIsQ0FBQztBQUNELFVBQU0sTUFBTSxJQUFJLElBQUksS0FBS0MsRUFBOEI7QUFDdkQsU0FBS0EsS0FBaUMsTUFBTSxLQUFLLEdBQUc7QUFBQSxFQUN0RDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUVF3QixLQUEwQjtBQUNoQyxTQUFLdkIsS0FBbUIsQ0FBQztBQUN6QixTQUFLQyxLQUE0QixDQUFDO0FBQ2xDLGVBQVcsVUFBVSxLQUFLSixJQUFZO0FBQ3BDLFlBQU0sZ0JBQWdCLE9BQU8sMkJBQTJCLHVCQUF1QixnQkFBZ0I7QUFHL0YsVUFBSSxpQkFBaUIsUUFBUSxjQUFjLFFBQVEsTUFBTTtBQUN2RCxhQUFLRyxHQUFrQixLQUFLLGFBQWE7QUFDekMsWUFBSSxDQUFDLEtBQUssNkJBQTZCLGNBQWMsS0FBSyxjQUFjLEdBQUc7QUFDekU7QUFBQSxRQUNGO0FBRUEsWUFBSSxDQUFDLEtBQUssa0NBQWtDLGNBQWMsS0FBSyxtQkFBbUIsR0FBRztBQUNuRjtBQUFBLFFBQ0Y7QUFDQSxZQUFJLENBQUMsS0FBSyxzQ0FBc0MsY0FBYyxLQUFLLHVCQUF1QixHQUFHO0FBQzNGO0FBQUEsUUFDRjtBQUNBLFlBQUksQ0FBQyxLQUFLLHlDQUF5QyxjQUFjLEtBQUssMEJBQTBCLEdBQUc7QUFDakc7QUFBQSxRQUNGO0FBQ0EsYUFBS0MsR0FBMkIsS0FBSyxhQUFhO0FBQUEsTUFDcEQ7QUFBQSxJQUNGO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUUEsSUFBSSxpQkFBaUI7QUFDbkIsV0FBTyxLQUFLRDtBQUFBLEVBQ2Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBU0EsSUFBSSwyQkFBMkI7QUFDN0IsV0FBTyxLQUFLQztBQUFBLEVBQ2Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFBLElBQUksK0JBQXNEO0FBQ3hELFdBQU8sS0FBS0Y7QUFBQSxFQUNkO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVNBLGVBQWUsYUFBMkI7QUFDeEMsU0FBS2EsS0FBZ0I7QUFDckIsUUFBSSxlQUFlLE1BQU07QUFDdkIsV0FBSyxZQUFZLFFBQVEsY0FBYyxDQUFDLEdBQUcsR0FBRyxZQUFZLE9BQU8sWUFBWSxNQUFNLENBQUMsQ0FBQztBQUFBLElBQ3ZGLE9BQU87QUFDTCxXQUFLRyxLQUFhO0FBQUEsSUFDcEI7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRQSxnQ0FBZ0MsU0FBb0M7QUFDbEUsU0FBS0ksS0FBaUM7QUFBQSxFQUN4QztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxrQ0FBd0U7QUFDdEUsV0FBTyxLQUFLQTtBQUFBLEVBQ2Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsaUJBQTBDO0FBQ3hDLFdBQU8sS0FBS1A7QUFBQSxFQUNkO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLG9CQUFvQjtBQUNsQixTQUFLQSxLQUFnQjtBQUFBLEVBQ3ZCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRQSxZQUFZLEtBQWU7QUFDekIsUUFBSSxLQUFLRyxNQUFjLE1BQU07QUFDM0IsV0FBS0EsR0FBVyxlQUFlLEdBQUc7QUFBQSxJQUNwQyxPQUFPO0FBQ0wsV0FBS0EsS0FBYSxlQUFlLGNBQWMsQ0FBQyxJQUFJLEdBQUcsSUFBSSxHQUFHLElBQUksR0FBRyxJQUFJLENBQUMsQ0FBQztBQUFBLElBQzdFO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxjQUFjO0FBQ1osUUFBSSxXQUFXLEtBQUtBO0FBQ3BCLFFBQUksWUFBWSxNQUFNO0FBQ3BCLGlCQUFXLFlBQVdTLEdBQWdCLGVBQWUsUUFBUTtBQUFBLElBQy9EO0FBRUEsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVdBLGVBQWUsTUFBOEI7QUFDM0MsUUFBSSxRQUFRLE1BQU07QUFDaEIsV0FBS0MsS0FBZ0I7QUFDckI7QUFBQSxJQUNGO0FBQ0EsU0FBS0EsS0FBZ0I7QUFBQSxNQUNuQixHQUFHLEtBQUssTUFBTSxLQUFLLENBQUM7QUFBQSxNQUNwQixHQUFHLEtBQUssTUFBTSxLQUFLLENBQUM7QUFBQSxNQUNwQixPQUFPLEtBQUssSUFBSSxHQUFHLEtBQUssTUFBTSxLQUFLLEtBQUssQ0FBQztBQUFBLE1BQ3pDLFFBQVEsS0FBSyxJQUFJLEdBQUcsS0FBSyxNQUFNLEtBQUssTUFBTSxDQUFDO0FBQUEsSUFDN0M7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLGlCQUFvRDtBQUNsRCxXQUFPLEtBQUtBO0FBQUEsRUFDZDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUUEsc0JBQXNCLGFBQTJCO0FBQy9DLFNBQUtaLEtBQXVCO0FBQUEsRUFDOUI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsd0JBQWlEO0FBQy9DLFdBQU8sS0FBS0E7QUFBQSxFQUNkO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRQSx1QkFBdUIsYUFBMkI7QUFDaEQsU0FBS0MsS0FBd0I7QUFBQSxFQUMvQjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSx5QkFBa0Q7QUFDaEQsV0FBTyxLQUFLQTtBQUFBLEVBQ2Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFBLDZDQUE2QztBQUMzQyxTQUFLWSxHQUEyQyxLQUFLYixFQUFvQjtBQUN6RSxTQUFLYSxHQUEyQyxLQUFLWixFQUFxQjtBQUFBLEVBQzVFO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRUVksR0FBMkMsb0JBQWtDO0FBQ25GLFFBQUksc0JBQXNCLE1BQU07QUFDOUI7QUFBQSxJQUNGO0FBQ0EsVUFBTSxPQUFPLEtBQUtwQixFQUFTO0FBQzNCLFVBQU0sMkJBQTJCLEtBQUssaUJBQWlCLEtBQUtNLEdBQWUsZ0JBQWdCO0FBQzNGLFVBQU0sa0NBQWtDLEtBQUs7QUFBQSxNQUMzQyxtQkFBb0I7QUFBQSxJQUN0QjtBQUVBLFFBQUksNEJBQTRCLFFBQVEsbUNBQW1DLE1BQU07QUFDL0U7QUFBQSxJQUNGO0FBRUEsVUFBTSxNQUFNLEtBQUs7QUFDakIsVUFBTSxLQUFLLElBQUksc0JBQXNCO0FBQ3JDLE9BQUcsZ0JBQWdCLEdBQUcsa0JBQWtCLHdCQUF3QjtBQUNoRSxPQUFHLGdCQUFnQixHQUFHLGtCQUFrQiwrQkFBK0I7QUFDdkUsT0FBRztBQUFBLE1BQ0Q7QUFBQSxNQUNBO0FBQUEsTUFDQSxLQUFLQSxHQUFlO0FBQUEsTUFDcEIsS0FBS0EsR0FBZTtBQUFBLE1BQ3BCO0FBQUEsTUFDQTtBQUFBLE1BQ0EsbUJBQW9CO0FBQUEsTUFDcEIsbUJBQW9CO0FBQUEsTUFDcEIsR0FBRyxtQkFBbUIsR0FBRztBQUFBLE1BQ3pCLEdBQUc7QUFBQSxJQUNMO0FBQ0EsT0FBRyxnQkFBZ0IsR0FBRyxrQkFBa0IsSUFBSTtBQUM1QyxPQUFHLGdCQUFnQixHQUFHLGtCQUFrQixJQUFJO0FBQUEsRUFDOUM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFBLGdDQUFnQztBQXJ2QmxDO0FBd3ZCSSxVQUFNLFVBQVMsVUFBS0MsT0FBTCxZQUE2QixLQUFLRDtBQUNqRCxRQUFJLFVBQVUsUUFBUSxLQUFLRSxNQUF5QixNQUFNO0FBQ3hEO0FBQUEsSUFDRjtBQUNBLFVBQU0sMkJBQTJCLEtBQUtSLEVBQVM7QUFDL0MsYUFBUyxJQUFJLEdBQUcsSUFBSSxPQUFPLGlCQUFpQixRQUFRLEtBQUs7QUFDdkQsVUFDRSxPQUFPLGlCQUFpQixDQUFDLEtBQUssUUFDOUIsS0FBS1EsR0FBc0IsaUJBQWlCLENBQUMsS0FBSyxRQUNsRCxFQUFFLE9BQU8saUJBQWlCLENBQUMsRUFBRSx1QkFBdUI7QUFBQSxRQUVsRCxZQUFPLGlCQUFpQixDQUFDLEVBQStCLGdCQUF4RCxZQUF1RSxLQUFLLEtBQzlFLEtBQUtBLEdBQXNCLGlCQUFpQixDQUFDLEVBQUUsd0JBQXdCLElBQ3ZFO0FBQ0E7QUFBQSxNQUNGO0FBT0EsK0JBQXlCO0FBQUEsUUFDdkIsT0FBTyxpQkFBaUIsQ0FBQyxFQUFFO0FBQUEsUUFDM0IsS0FBS0EsR0FBc0IsaUJBQWlCLENBQUMsRUFBRTtBQUFBLE1BQ2pEO0FBQUEsSUFZRjtBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFVQSx3QkFBd0IsVUFBb0IsV0FBc0I7QUF4eUJwRTtBQXl5QkksVUFBSSxVQUFLWixHQUFvQixJQUFJLFVBQVUsU0FBUyxNQUFoRCxtQkFBbUQsYUFBWSxVQUFVO0FBQzNFO0FBQUEsSUFDRjtBQUNBLFNBQUtBLEdBQW9CLElBQUksVUFBVSxXQUFXLElBQUksUUFBUSxRQUFRLENBQUM7QUFDdkUsU0FBSztBQUVMLGdCQUFXeUIsR0FBc0IsRUFBRSxTQUFTLFVBQVU7QUFBQSxNQUNwRCxlQUFlLElBQUksUUFBUSxJQUFJO0FBQUEsTUFDL0Isb0JBQW9CLFVBQVU7QUFBQSxJQUNoQyxDQUFDO0FBQUEsRUFHSDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFTQSxZQUFZLFVBQW9CO0FBQzlCLFNBQUtoQixHQUFxQixRQUFRO0FBQUEsRUFHcEM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsSUFBSSxtQkFBMkI7QUFDN0IsV0FBTyxLQUFLTjtBQUFBLEVBQ2Q7QUFBQSxFQUVBLElBQUksaUJBQWlCLE9BQWU7QUFDbEMsUUFBSSxDQUFDLE9BQU8sVUFBVSxLQUFLLEtBQUssUUFBUSxLQUFLLFFBQVEsS0FBTTtBQUN6RCxZQUFNLElBQUksVUFBVSxxRUFBcUUsS0FBSyxhQUFhO0FBQUEsSUFDN0c7QUFDQSxTQUFLQSxLQUFxQjtBQUFBLEVBQzVCO0FBQUE7QUFBQSxFQUdBLElBQUksY0FBdUI7QUFDekIsV0FBTyxLQUFLRjtBQUFBLEVBQ2Q7QUFBQSxFQUVBLElBQUksWUFBWSxPQUFnQjtBQUM5QixRQUFJLFVBQVUsS0FBS0EsSUFBZTtBQUNoQyxXQUFLQSxLQUFnQjtBQUVyQixXQUFLO0FBQUEsSUFDUDtBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsSUFBSSxpQkFBMEI7QUFDNUIsV0FBTyxLQUFLQztBQUFBLEVBQ2Q7QUFBQSxFQUVBLElBQUksZUFBZSxPQUFnQjtBQUNqQyxRQUFJLFVBQVUsS0FBS0EsSUFBa0I7QUFDbkMsV0FBS0EsS0FBbUI7QUFDeEIsV0FBSztBQUFBLElBQ1A7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLElBQUksV0FBVztBQUNiLFdBQU8sS0FBS1k7QUFBQSxFQUNkO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVNBLGVBQWUsV0FBc0I7QUFDbkMsVUFBTSxjQUFjLEtBQUtkLEdBQW9CLElBQUksVUFBVSxTQUFTO0FBQ3BFLFFBQUksZ0JBQWdCLFFBQVc7QUFDN0IsYUFBTztBQUFBLElBQ1Q7QUFDQSxVQUFNLFdBQVcsWUFBWSxNQUFNO0FBQ25DLFFBQUksYUFBYSxRQUFXO0FBRzFCLFdBQUtBLEdBQW9CLE9BQU8sVUFBVSxTQUFTO0FBQ25ELFdBQUs7QUFBQSxJQUNQO0FBQ0EsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBLEVBR0EsT0FBZXlCLEtBQXdCO0FBOTRCekM7QUErNEJJLDJCQUFXQyxVQUFYLDhCQUFrQyxJQUFJLHFCQUFxQixZQUFXLG9CQUFvQjtBQUMxRixXQUFPLFlBQVdBO0FBQUEsRUFDcEI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFBLE9BQU8scUJBQXFCO0FBQUEsSUFDMUI7QUFBQSxJQUNBO0FBQUEsRUFDRixHQUdHO0FBQ0QsVUFBTSxhQUFhLGNBQWMsTUFBTTtBQUN2QyxVQUFNLGNBQWMseUNBQVkxQixHQUFvQixJQUFJO0FBQ3hELFFBQUksZUFBZSxVQUFhLGdCQUFnQixVQUFhLFlBQVksTUFBTSxNQUFNLFFBQVc7QUFDOUYsaUJBQVdBLEdBQW9CLE9BQU8sa0JBQWtCO0FBQ3hELGlCQUFXO0FBQUEsSUFDYjtBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTVFTLEdBQXFCLFVBQW9CO0FBQy9DLFFBQUksS0FBS0ssT0FBZSxVQUFVO0FBQ2hDO0FBQUEsSUFDRjtBQUNBLFNBQUtBLEtBQWE7QUFDbEIsU0FBSztBQUFBLEVBQ1A7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBWUEsdUJBQXVCLFdBQWdDO0FBRXJELFFBQUksV0FBVyxLQUFLZCxHQUFvQixTQUFTLElBQUksS0FBSyxlQUFlLFNBQVMsSUFBSTtBQUV0RixRQUFJLFlBQVksTUFBTTtBQUFBLElBQ3RCLFdBQVcsS0FBS2MsTUFBYyxNQUFNO0FBQ2xDLGlCQUFXLEtBQUtBO0FBQUEsSUFDbEIsT0FBTztBQUNMLGlCQUFXLFVBQVU7QUFBQSxJQUN2QjtBQUNBLFdBQU87QUFBQSxFQUNUO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLElBQUksZ0JBQWdCO0FBQ2xCLFdBQU8sS0FBS1Q7QUFBQSxFQUNkO0FBQ0Y7QUFBQTtBQW42QmEsWUFnSklpQixLQUFrQixlQUFlLEtBQUs7QUFBQTtBQWhKMUMsWUFzSkdoQixLQUFtQjtBQXRKNUIsSUFBTSxhQUFOOyIsCiAgIm5hbWVzIjogWyJfX2VudGl0aWVzIiwgIl9fc2NlbmVHcmFwaERpcmVjdGx5QWRkZWQiLCAiX190b3BMZXZlbFNjZW5lR3JhcGhDb21wb25lbnRzIiwgIl9fbWVzaENvbXBvbmVudHMiLCAiX19vcHRpbWl6ZWRNZXNoQ29tcG9uZW50cyIsICJfX3ByaW1pdGl2ZU1hdGVyaWFsIiwgIl9faXNEZXB0aFRlc3QiLCAiX19kZXB0aFdyaXRlTWFzayIsICJfX3N0ZW5jaWxSZWZlcmVuY2UiLCAiX19lbmdpbmUiLCAiX19yZW5kZXJQYXNzVUlEIiwgIl9fbWVzaF91aWRfY291bnQiLCAiX19lbnZpcm9ubWVudCIsICJfX2NhbGNNZXNoQ29tcG9uZW50cyIsICJfX3NldERlZmF1bHRNYXRlcmlhbCIsICJfX2ZyYW1lQnVmZmVyIiwgIl9fcmVzb2x2ZUZyYW1lQnVmZmVyIiwgIl9fcmVzb2x2ZUZyYW1lQnVmZmVyMiIsICJfX3ZpZXdwb3J0IiwgIl9fbWF0ZXJpYWwiLCAiX19wcmVFYWNoUmVuZGVyRnVuYyIsICJfX3Bvc3RFYWNoUmVuZGVyRnVuYyIsICJfX3JlbmRlclRhcmdldENvbG9yQXR0YWNobWVudHMiLCAibWFwIiwgImVudGl0eSIsICJfX2NvbGxlY3RUb3BMZXZlbFNjZW5lR3JhcGhDb21wb25lbnRzIiwgIl9fY29sbGVjdE1lc2hDb21wb25lbnRzIiwgIl9fdG1wX1ZlY3RvcjRfMCIsICJfX3NjaXNzb3JSZWN0IiwgIl9fY29weUZyYW1lYnVmZmVyVG9SZXNvbHZlRnJhbWVidWZmZXJJbm5lciIsICJfX2dldE92ZXJyaWRlUmVnaXN0cnkiLCAiX19vdmVycmlkZVJlZ2lzdHJ5Il0KfQo=
