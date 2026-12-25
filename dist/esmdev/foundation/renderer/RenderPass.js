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
    this.uy = [];
    this.oy = [];
    this.py = [];
    this.qy = [];
    this.ny = /* @__PURE__ */ new Map();
    // Public RenderPass Settings
    /** Whether to clear the color buffer before rendering */
    this.toClearColorBuffer = false;
    /** Whether to clear the depth buffer before rendering */
    this.toClearDepthBuffer = true;
    /** Whether to clear the stencil buffer before rendering */
    this.toClearStencilBuffer = false;
    this.By = true;
    this.Cy = true;
    this.yy = 0;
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
    /** @internal Whether the last sort changed the draws of the opaque part (see `RenderPassPart`) */
    this._isOpaquePartChanged = false;
    /** @internal Whether the last sort changed the draws of the blend part (see `RenderPassPart`) */
    this._isBlendPartChanged = false;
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
    this.Ey = ++_RenderPass.hl;
  }
  /**
   * The image-based lighting environment of the draws of this pass.
   *
   * @remarks
   * Every material drawn by this pass reads the IBL cube maps and settings of this environment. Undefined (the
   * default) or a destroyed environment draws without image-based lighting (the engine's empty environment).
   */
  get environment() {
    return this.ty;
  }
  set environment(environment) {
    if (this.ty === environment) {
      return;
    }
    this.ty = environment;
    this.c.environmentRepository._markBindingChanged();
  }
  /**
   * The environment that the draws of this pass read: {@link environment}, or the engine's empty environment when
   * it is undefined or destroyed.
   *
   * @internal
   */
  _getEffectiveEnvironment() {
    const environment = this.ty;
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
    this.xy();
  }
  /**
   * Sets whether to render blend without Z-write primitives in this render pass.
   * @param toRender - True to render blend without Z-write primitives, false to skip them
   */
  setToRenderBlendWithoutZWritePrimitives(toRender) {
    this._toRenderBlendWithoutZWritePrimitives = toRender;
    this.xy();
  }
  /**
   * Sets whether to render blend with Z-write primitives in this render pass.
   * @param toRender - True to render blend with Z-write primitives, false to skip them
   */
  setToRenderBlendWithZWritePrimitives(toRender) {
    this._toRenderBlendWithZWritePrimitives = toRender;
    this.xy();
  }
  /**
   * Sets whether to render translucent primitives in this render pass.
   * @param toRender - True to render translucent primitives, false to skip them
   */
  setToRenderTranslucentPrimitives(toRender) {
    this._toRenderTranslucentPrimitives = toRender;
    this.xy();
  }
  /**
   * Checks if this render pass is in buffer-less rendering mode.
   * @returns True if buffer-less rendering is enabled (vertex count > 0)
   */
  isBufferLessRenderingMode() {
    return this._drawVertexNumberForBufferLessRendering > 0;
  }
  /**
   * Whether the last sort left something to draw in a part of this render pass.
   * @param part - The part of the render pass
   * @internal
   */
  _hasDrawsOfPart(part) {
    if (this.isBufferLessRenderingMode()) {
      return part === "opaque";
    }
    if (part === "opaque") {
      return this._toRenderOpaquePrimitives && this._lastOpaqueIndex >= 0 || this._toRenderTranslucentPrimitives && this._lastTranslucentIndex > this._lastOpaqueIndex;
    }
    return this._toRenderBlendWithZWritePrimitives && this._lastBlendWithZWriteIndex > this._lastTranslucentIndex || this._toRenderBlendWithoutZWritePrimitives && this._lastBlendWithoutZWriteIndex > this._lastBlendWithZWriteIndex;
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
    this.Dy(material);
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
    this.Dy(material);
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
    renderPass.uy = this.uy.concat();
    renderPass.oy = this.oy.concat();
    renderPass.py = this.py.concat();
    renderPass.qy = this.qy.concat();
    renderPass.ly = this.ly;
    renderPass.sy = this.sy;
    renderPass.my = this.my;
    renderPass.ry = (_a = this.ry) == null ? void 0 : _a.clone();
    renderPass.toClearColorBuffer = this.toClearColorBuffer;
    renderPass.toClearDepthBuffer = this.toClearDepthBuffer;
    renderPass.toClearStencilBuffer = this.toClearStencilBuffer;
    renderPass.isDepthTest = this.isDepthTest;
    renderPass.clearColor = this.clearColor.clone();
    renderPass.clearDepth = this.clearDepth;
    renderPass.clearStencil = this.clearStencil;
    renderPass.yy = this.yy;
    renderPass.cameraComponent = this.cameraComponent;
    renderPass.ty = this.ty;
    renderPass.Gl = this.Gl;
    renderPass.ny = new Map(this.ny);
    renderPass.isVrRendering = this.isVrRendering;
    renderPass.isOutputForVr = this.isOutputForVr;
    renderPass._toRenderOpaquePrimitives = this._toRenderOpaquePrimitives;
    renderPass._toRenderTranslucentPrimitives = this._toRenderTranslucentPrimitives;
    renderPass._toRenderBlendWithoutZWritePrimitives = this._toRenderBlendWithoutZWritePrimitives;
    renderPass.vy = this.vy;
    renderPass.wy = this.wy;
    renderPass.zy = (_b = this.zy) == null ? void 0 : _b.concat();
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
    renderPass._isOpaquePartChanged = this._isOpaquePartChanged;
    renderPass._isBlendPartChanged = this._isBlendPartChanged;
    return renderPass;
  }
  /**
   * Sets a function to be called before each render operation.
   * This can be used for custom setup logic before rendering begins.
   *
   * @param func - The function to call before rendering
   */
  setPreRenderFunction(func) {
    this.vy = func;
  }
  /**
   * Sets a function to be called after each render operation.
   * This can be used for custom cleanup logic after rendering completes.
   *
   * @param func - The function to call after rendering
   */
  setPostRenderFunction(func) {
    this.wy = func;
  }
  /**
   * Executes the pre-render function if one has been set.
   * This method is called internally by the rendering system.
   *
   * @internal
   */
  doPreRender() {
    if (this.vy != null) {
      this.vy();
    }
  }
  /**
   * Executes the post-render function if one has been set.
   * This method is called internally by the rendering system.
   *
   * @internal
   */
  doPostRender() {
    if (this.wy != null) {
      this.wy();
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
      this.uy.push(sceneGraphComponent);
      const collectedSgComponents = flattenHierarchy(sceneGraphComponent, false);
      const collectedEntities = collectedSgComponents.map((sg) => sg.entity).filter((e) => e != null);
      const map = this.Wi.concat(collectedEntities).reduce((map2, entity2) => {
        map2.set(entity2.entityUID, entity2);
        return map2;
      }, /* @__PURE__ */ new Map());
      this.Wi = Array.from(map.values());
    }
    this.xy();
    this.oy = [];
    this.Iy();
  }
  /**
   * Recalculates and updates the mesh components collections.
   * This includes both the complete list and the optimized list based on rendering flags.
   *
   * @private
   */
  xy() {
    this.py = [];
    this.qy = [];
    this.Jy();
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
    this.py = [];
    this.qy = [];
    this.oy = [];
    this.uy = [];
    this.Wi = [];
  }
  /**
   * Collects and organizes the top-level scene graph components.
   * This method traverses the hierarchy to find root-level components.
   *
   * @private
   */
  Iy() {
    const goToTopLevel = (sg) => {
      if (sg.parent) {
        goToTopLevel(sg.parent);
      }
      return sg;
    };
    this.oy = this.uy.map((sg) => {
      return goToTopLevel(sg);
    });
    const set = new Set(this.oy);
    this.oy = Array.from(set);
  }
  /**
   * Collects mesh components from entities and creates optimized collections.
   * The optimized collection excludes components based on rendering flags.
   *
   * @private
   */
  Jy() {
    this.py = [];
    this.qy = [];
    for (const entity of this.Wi) {
      const meshComponent = entity.getComponentByComponentTID(WellKnownComponentTIDs.MeshComponentTID);
      if (meshComponent != null && meshComponent.mesh != null) {
        this.py.push(meshComponent);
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
        this.qy.push(meshComponent);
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
    return this.py;
  }
  /**
   * Gets the optimized mesh components collection for rendering.
   * This collection is filtered based on the rendering flags for different primitive types.
   *
   * @returns An array of mesh components that should be rendered
   * @internal
   */
  get _optimizedMeshComponents() {
    return this.qy;
  }
  /**
   * Gets all top-level scene graph components in this render pass.
   * These are the root components of the scene graph hierarchies.
   *
   * @returns An array of top-level scene graph components
   */
  get sceneTopLevelGraphComponents() {
    return this.oy;
  }
  /**
   * Sets the target framebuffer for this render pass.
   * If multiple render passes share a framebuffer, they will render to the same target.
   * Setting a framebuffer automatically configures the viewport to match the framebuffer size.
   *
   * @param framebuffer - The framebuffer to render to, or undefined to render to the default framebuffer
   */
  setFramebuffer(framebuffer) {
    this.ly = framebuffer;
    if (framebuffer != null) {
      this.setViewport(Vector4.fromCopyArray([0, 0, framebuffer.width, framebuffer.height]));
    } else {
      this.ry = void 0;
    }
  }
  /**
   * Sets the color attachment targets for rendering.
   * This specifies which color attachments of the framebuffer should be rendered to.
   *
   * @param indeces - Array of render buffer target enums, or undefined to use default targets
   */
  setRenderTargetColorAttachments(indeces) {
    this.zy = indeces;
  }
  /**
   * Gets the current render target color attachments.
   * @returns Array of render buffer target enums, or undefined if using defaults
   */
  getRenderTargetColorAttachments() {
    return this.zy;
  }
  /**
   * Gets the current framebuffer assigned to this render pass.
   * @returns The framebuffer, or undefined if rendering to the default framebuffer
   */
  getFramebuffer() {
    return this.ly;
  }
  /**
   * Removes the current framebuffer assignment.
   * After calling this, the render pass will render to the default framebuffer.
   */
  removeFramebuffer() {
    this.ly = void 0;
  }
  /**
   * Sets the viewport for this render pass.
   * The viewport defines the rectangular area of the framebuffer that will be rendered to.
   *
   * @param vec - A Vector4 containing (x, y, width, height) of the viewport
   */
  setViewport(vec) {
    if (this.ry != null) {
      this.ry.copyComponents(vec);
    } else {
      this.ry = MutableVector4.fromCopyArray([vec.x, vec.y, vec.z, vec.w]);
    }
  }
  /**
   * Gets the current viewport settings.
   * @returns A Vector4 containing (x, y, width, height) of the viewport, or undefined if not set
   */
  getViewport() {
    let viewport = this.ry;
    if (viewport != null) {
      viewport = _RenderPass.Hy.copyComponents(viewport);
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
      this.Ay = void 0;
      return;
    }
    this.Ay = {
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
    return this.Ay;
  }
  /**
   * Sets the resolve framebuffer for multisampling.
   * The resolve framebuffer is used as the destination when resolving multisampled content.
   *
   * @param framebuffer - The resolve framebuffer, or undefined to disable resolving
   */
  setResolveFramebuffer(framebuffer) {
    this.sy = framebuffer;
  }
  /**
   * Gets the current resolve framebuffer.
   * @returns The resolve framebuffer, or undefined if not set
   */
  getResolveFramebuffer() {
    return this.sy;
  }
  /**
   * Sets the secondary resolve framebuffer.
   * This can be used for additional resolve operations or multi-target resolving.
   *
   * @param framebuffer - The secondary resolve framebuffer, or undefined to disable
   */
  setResolveFramebuffer2(framebuffer) {
    this.my = framebuffer;
  }
  /**
   * Gets the current secondary resolve framebuffer.
   * @returns The secondary resolve framebuffer, or undefined if not set
   */
  getResolveFramebuffer2() {
    return this.my;
  }
  /**
   * Copies the main framebuffer content to both resolve framebuffers using WebGL.
   * This method handles the blit operations for multisampling resolve.
   *
   * @internal
   */
  _copyFramebufferToResolveFramebuffersWebGL() {
    this.Gy(this.sy);
    this.Gy(this.my);
  }
  /**
   * Internal helper method for copying framebuffer content to a resolve framebuffer.
   *
   * @param resolveFrameBuffer - The target resolve framebuffer
   * @private
   */
  Gy(resolveFrameBuffer) {
    if (resolveFrameBuffer == null) {
      return;
    }
    const repo = this.c.webglResourceRepository;
    const webGLResourceFrameBuffer = repo.getWebGLResource(this.ly.cgApiResourceUid);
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
      this.ly.width,
      this.ly.height,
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
    const source = (_a = this.sy) != null ? _a : this.ly;
    if (source == null || this.my == null) {
      return;
    }
    const webGpuResourceRepository = this.c.webGpuResourceRepository;
    for (let i = 0; i < source.colorAttachments.length; i++) {
      if (source.colorAttachments[i] == null || this.my.colorAttachments[i] == null || !(source.colorAttachments[i]._textureResourceUid >= 0) || // A multisampled attachment cannot be copied (it needs a resolve target).
      ((_b = source.colorAttachments[i].sampleCount) != null ? _b : 1) > 1 || this.my.colorAttachments[i]._textureResourceUid === -1) {
        continue;
      }
      webGpuResourceRepository.copyTextureData(
        source.colorAttachments[i]._textureResourceUid,
        this.my.colorAttachments[i]._textureResourceUid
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
    if (((_a = this.ny.get(primitive.objectUID)) == null ? void 0 : _a.deref()) === material) {
      return;
    }
    this.ny.set(primitive.objectUID, new WeakRef(material));
    this._drawStateVersion++;
    _RenderPass.Ky().register(material, {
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
    this.Dy(material);
  }
  /**
   * The stencil reference of the draws of this pass (0 to 255): the value their material's `renderState.stencil`
   * compares with and writes with `'replace'`. Defaults to 0. A pass that needs other references is split into passes.
   */
  get stencilReference() {
    return this.yy;
  }
  set stencilReference(value) {
    if (!Number.isInteger(value) || value < 0 || value > 255) {
      throw new TypeError(`RenderPass.stencilReference must be an integer from 0 to 255, but ${value} was given.`);
    }
    this.yy = value;
  }
  /** Whether to enable depth testing during rendering */
  get isDepthTest() {
    return this.By;
  }
  set isDepthTest(value) {
    if (value !== this.By) {
      this.By = value;
      this._drawStateVersion++;
    }
  }
  /**
   * Depth write mask for primitives drawing.
   * When false, depth values are not written to the depth buffer, but depth clear is still performed.
   */
  get depthWriteMask() {
    return this.Cy;
  }
  set depthWriteMask(value) {
    if (value !== this.Cy) {
      this.Cy = value;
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
    const materialRef = this.ny.get(primitive.objectUID);
    if (materialRef === void 0) {
      return void 0;
    }
    const material = materialRef.deref();
    if (material === void 0) {
      this.ny.delete(primitive.objectUID);
      this._drawStateVersion++;
    }
    return material;
  }
  /** Created on first use, so that importing the module does no work. */
  static Ky() {
    var _a, _b;
    (_b = _RenderPass[_a = "Fy"]) != null ? _b : _RenderPass[_a] = new FinalizationRegistry(_RenderPass._onOverrideCollected);
    return _RenderPass.Fy;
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
    const materialRef = renderPass == null ? void 0 : renderPass.ny.get(primitiveObjectUID);
    if (renderPass !== void 0 && materialRef !== void 0 && materialRef.deref() === void 0) {
      renderPass.ny.delete(primitiveObjectUID);
      renderPass._drawStateVersion++;
    }
  }
  /**
   * Sets the material for all primitives (`setMaterial`) or of the buffer-less rendering, and records the change of the
   * override (see `_drawStateVersion`).
   */
  Dy(material) {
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
    let material = this.ny.size !== 0 ? this._getMaterialOf(primitive) : void 0;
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
    return this.Ey;
  }
};
/** @internal Temporary Vector4 for internal calculations */
_RenderPass.Hy = MutableVector4.zero();
/** @internal Static counter for generating unique mesh UIDs */
_RenderPass.hl = -1;
var RenderPass = _RenderPass;
export {
  RenderPass
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vcmVuZGVyZXIvUmVuZGVyUGFzcy50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBFbnRpdHlVSUQsIFJlbmRlclBhc3NVSUQgfSBmcm9tICcuLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgdHlwZSB7IENhbWVyYUNvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvQ2FtZXJhL0NhbWVyYUNvbXBvbmVudCc7XG5pbXBvcnQgdHlwZSB7IE1lc2hDb21wb25lbnQgfSBmcm9tICcuLi9jb21wb25lbnRzL01lc2gvTWVzaENvbXBvbmVudCc7XG5pbXBvcnQgdHlwZSB7IFNjZW5lR3JhcGhDb21wb25lbnQgfSBmcm9tICcuLi9jb21wb25lbnRzL1NjZW5lR3JhcGgvU2NlbmVHcmFwaENvbXBvbmVudCc7XG5pbXBvcnQgeyBmbGF0dGVuSGllcmFyY2h5IH0gZnJvbSAnLi4vY29tcG9uZW50cy9TY2VuZUdyYXBoL1NjZW5lR3JhcGhPcHMnO1xuaW1wb3J0IHsgV2VsbEtub3duQ29tcG9uZW50VElEcyB9IGZyb20gJy4uL2NvbXBvbmVudHMvV2VsbEtub3duQ29tcG9uZW50VElEcyc7XG5pbXBvcnQgeyBSbk9iamVjdCB9IGZyb20gJy4uL2NvcmUvUm5PYmplY3QnO1xuaW1wb3J0IHsgUHJpbWl0aXZlTW9kZSwgdHlwZSBQcmltaXRpdmVNb2RlRW51bSB9IGZyb20gJy4uL2RlZmluaXRpb25zL1ByaW1pdGl2ZU1vZGUnO1xuaW1wb3J0IHR5cGUgeyBSZW5kZXJCdWZmZXJUYXJnZXRFbnVtIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvUmVuZGVyQnVmZmVyVGFyZ2V0JztcbmltcG9ydCB7IFByaW1pdGl2ZSB9IGZyb20gJy4uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgdHlwZSB7IElNZXNoRW50aXR5LCBJU2NlbmVHcmFwaEVudGl0eSB9IGZyb20gJy4uL2hlbHBlcnMvRW50aXR5SGVscGVyJztcbmltcG9ydCB0eXBlIHsgTWF0ZXJpYWwgfSBmcm9tICcuLi9tYXRlcmlhbHMvY29yZS9NYXRlcmlhbCc7XG5pbXBvcnQgdHlwZSB7IElWZWN0b3I0IH0gZnJvbSAnLi4vbWF0aC9JVmVjdG9yJztcbmltcG9ydCB7IE11dGFibGVWZWN0b3I0IH0gZnJvbSAnLi4vbWF0aC9NdXRhYmxlVmVjdG9yNCc7XG5pbXBvcnQgeyBWZWN0b3I0IH0gZnJvbSAnLi4vbWF0aC9WZWN0b3I0JztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgdHlwZSB7IEVudmlyb25tZW50IH0gZnJvbSAnLi9FbnZpcm9ubWVudCc7XG5pbXBvcnQgdHlwZSB7IEZyYW1lQnVmZmVyIH0gZnJvbSAnLi9GcmFtZUJ1ZmZlcic7XG5pbXBvcnQgdHlwZSB7IFJlbmRlclBhc3NQYXJ0IH0gZnJvbSAnLi9SZW5kZXJQYXNzUGFydCc7XG5cbnR5cGUgUHJpbWl0aXZlUm5PYmplY3RVSUQgPSBudW1iZXI7XG5cbi8qKlxuICogQSBzY2lzc29yIHJlY3RhbmdsZSBpbiByZW5kZXItdGFyZ2V0IHBpeGVscy5cbiAqXG4gKiBUaGUgb3JpZ2luIGlzIHRoZSB0b3AtbGVmdCBjb3JuZXIgb2YgdGhlIHJlbmRlciB0YXJnZXQgKHRoZSBzYW1lIGNvbnZlbnRpb24gYXNcbiAqIFdlYkdQVSdzIGBzZXRTY2lzc29yUmVjdGApOyB0aGUgV2ViR0wgcGF0aCBjb252ZXJ0cyBpdCB0byB0aGUgYm90dG9tLWxlZnQgb3JpZ2luLlxuICovXG5leHBvcnQgdHlwZSBSZW5kZXJQYXNzU2Npc3NvclJlY3QgPSB7XG4gIHg6IG51bWJlcjtcbiAgeTogbnVtYmVyO1xuICB3aWR0aDogbnVtYmVyO1xuICBoZWlnaHQ6IG51bWJlcjtcbn07XG5cbi8qKlxuICogQSByZW5kZXIgcGFzcyByZXByZXNlbnRzIGEgY29sbGVjdGlvbiBvZiByZW5kZXJpbmcgcmVzb3VyY2VzIGFuZCBzZXR0aW5ncyB1c2VkIGluIHRoZSByZW5kZXJpbmcgcGlwZWxpbmUuXG4gKiBJdCBtYW5hZ2VzIGVudGl0aWVzLCBtYXRlcmlhbHMsIGZyYW1lYnVmZmVycywgYW5kIHZhcmlvdXMgcmVuZGVyaW5nIHN0YXRlcyB0byBjb250cm9sIGhvdyBvYmplY3RzIGFyZSByZW5kZXJlZC5cbiAqXG4gKiBAZXhhbXBsZVxuICogYGBgdHlwZXNjcmlwdFxuICogY29uc3QgcmVuZGVyUGFzcyA9IG5ldyBSZW5kZXJQYXNzKCk7XG4gKiByZW5kZXJQYXNzLmFkZEVudGl0aWVzKFtlbnRpdHkxLCBlbnRpdHkyXSk7XG4gKiByZW5kZXJQYXNzLnNldEZyYW1lYnVmZmVyKGZyYW1lYnVmZmVyKTtcbiAqIHJlbmRlclBhc3MudG9DbGVhckNvbG9yQnVmZmVyID0gdHJ1ZTtcbiAqIHJlbmRlclBhc3MuY2xlYXJDb2xvciA9IFZlY3RvcjQuZnJvbUNvcHlBcnJheShbMC4yLCAwLjMsIDAuNCwgMS4wXSk7XG4gKiBgYGBcbiAqL1xuZXhwb3J0IGNsYXNzIFJlbmRlclBhc3MgZXh0ZW5kcyBSbk9iamVjdCB7XG4gIHByaXZhdGUgcmVhZG9ubHkgX19lbmdpbmU6IEVuZ2luZTtcbiAgcHJpdmF0ZSByZWFkb25seSBfX3JlbmRlclBhc3NVSUQ6IFJlbmRlclBhc3NVSUQ7XG4gIHByaXZhdGUgX19lbnRpdGllczogKElNZXNoRW50aXR5IHwgSVNjZW5lR3JhcGhFbnRpdHkpW10gPSBbXTtcbiAgcHJpdmF0ZSBfX3NjZW5lR3JhcGhEaXJlY3RseUFkZGVkOiBTY2VuZUdyYXBoQ29tcG9uZW50W10gPSBbXTtcbiAgcHJpdmF0ZSBfX3RvcExldmVsU2NlbmVHcmFwaENvbXBvbmVudHM6IFNjZW5lR3JhcGhDb21wb25lbnRbXSA9IFtdO1xuICBwcml2YXRlIF9fbWVzaENvbXBvbmVudHM6IE1lc2hDb21wb25lbnRbXSA9IFtdO1xuICBwcml2YXRlIF9fb3B0aW1pemVkTWVzaENvbXBvbmVudHM6IE1lc2hDb21wb25lbnRbXSA9IFtdO1xuICBwcml2YXRlIF9fZnJhbWVCdWZmZXI/OiBGcmFtZUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX3Jlc29sdmVGcmFtZUJ1ZmZlcj86IEZyYW1lQnVmZmVyO1xuICBwcml2YXRlIF9fcmVzb2x2ZUZyYW1lQnVmZmVyMj86IEZyYW1lQnVmZmVyO1xuICBwcml2YXRlIF9fdmlld3BvcnQ/OiBNdXRhYmxlVmVjdG9yNDtcbiAgcHJpdmF0ZSBfX3NjaXNzb3JSZWN0PzogUmVuZGVyUGFzc1NjaXNzb3JSZWN0O1xuICBwcml2YXRlIF9fbWF0ZXJpYWw/OiBNYXRlcmlhbDtcbiAgcHJpdmF0ZSBfX2Vudmlyb25tZW50PzogRW52aXJvbm1lbnQ7XG4gIHByaXZhdGUgX19wcmltaXRpdmVNYXRlcmlhbDogTWFwPFByaW1pdGl2ZVJuT2JqZWN0VUlELCBXZWFrUmVmPE1hdGVyaWFsPj4gPSBuZXcgTWFwKCk7XG5cbiAgLy8gUHVibGljIFJlbmRlclBhc3MgU2V0dGluZ3NcbiAgLyoqIFdoZXRoZXIgdG8gY2xlYXIgdGhlIGNvbG9yIGJ1ZmZlciBiZWZvcmUgcmVuZGVyaW5nICovXG4gIHB1YmxpYyB0b0NsZWFyQ29sb3JCdWZmZXIgPSBmYWxzZTtcbiAgLyoqIFdoZXRoZXIgdG8gY2xlYXIgdGhlIGRlcHRoIGJ1ZmZlciBiZWZvcmUgcmVuZGVyaW5nICovXG4gIHB1YmxpYyB0b0NsZWFyRGVwdGhCdWZmZXIgPSB0cnVlO1xuICAvKiogV2hldGhlciB0byBjbGVhciB0aGUgc3RlbmNpbCBidWZmZXIgYmVmb3JlIHJlbmRlcmluZyAqL1xuICBwdWJsaWMgdG9DbGVhclN0ZW5jaWxCdWZmZXIgPSBmYWxzZTtcbiAgcHJpdmF0ZSBfX2lzRGVwdGhUZXN0ID0gdHJ1ZTtcbiAgcHJpdmF0ZSBfX2RlcHRoV3JpdGVNYXNrID0gdHJ1ZTtcbiAgcHJpdmF0ZSBfX3N0ZW5jaWxSZWZlcmVuY2UgPSAwO1xuXG4gIC8qKiBUaGUgY29sb3IgdmFsdWUgdXNlZCB0byBjbGVhciB0aGUgY29sb3IgYnVmZmVyIChSR0JBIGZvcm1hdCkgKi9cbiAgcHVibGljIGNsZWFyQ29sb3IgPSBWZWN0b3I0LmZyb21Db3B5QXJyYXkoWzEsIDEsIDEsIDFdKTtcbiAgLyoqIFRoZSBkZXB0aCB2YWx1ZSB1c2VkIHRvIGNsZWFyIHRoZSBkZXB0aCBidWZmZXIgKHR5cGljYWxseSAxLjAgZm9yIGZhciBwbGFuZSkgKi9cbiAgcHVibGljIGNsZWFyRGVwdGggPSAxO1xuICAvKiogVGhlIHN0ZW5jaWwgdmFsdWUgdXNlZCB0byBjbGVhciB0aGUgc3RlbmNpbCBidWZmZXIgKi9cbiAgcHVibGljIGNsZWFyU3RlbmNpbCA9IDA7XG4gIC8qKiBUaGUgY2FtZXJhIGNvbXBvbmVudCB1c2VkIGZvciByZW5kZXJpbmcgdGhpcyBwYXNzICovXG4gIHB1YmxpYyBjYW1lcmFDb21wb25lbnQ/OiBDYW1lcmFDb21wb25lbnQ7XG5cbiAgLyoqXG4gICAqIFRoZSBpbWFnZS1iYXNlZCBsaWdodGluZyBlbnZpcm9ubWVudCBvZiB0aGUgZHJhd3Mgb2YgdGhpcyBwYXNzLlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBFdmVyeSBtYXRlcmlhbCBkcmF3biBieSB0aGlzIHBhc3MgcmVhZHMgdGhlIElCTCBjdWJlIG1hcHMgYW5kIHNldHRpbmdzIG9mIHRoaXMgZW52aXJvbm1lbnQuIFVuZGVmaW5lZCAodGhlXG4gICAqIGRlZmF1bHQpIG9yIGEgZGVzdHJveWVkIGVudmlyb25tZW50IGRyYXdzIHdpdGhvdXQgaW1hZ2UtYmFzZWQgbGlnaHRpbmcgKHRoZSBlbmdpbmUncyBlbXB0eSBlbnZpcm9ubWVudCkuXG4gICAqL1xuICBnZXQgZW52aXJvbm1lbnQoKTogRW52aXJvbm1lbnQgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fZW52aXJvbm1lbnQ7XG4gIH1cblxuICBzZXQgZW52aXJvbm1lbnQoZW52aXJvbm1lbnQ6IEVudmlyb25tZW50IHwgdW5kZWZpbmVkKSB7XG4gICAgaWYgKHRoaXMuX19lbnZpcm9ubWVudCA9PT0gZW52aXJvbm1lbnQpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgdGhpcy5fX2Vudmlyb25tZW50ID0gZW52aXJvbm1lbnQ7XG4gICAgdGhpcy5fX2VuZ2luZS5lbnZpcm9ubWVudFJlcG9zaXRvcnkuX21hcmtCaW5kaW5nQ2hhbmdlZCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBlbnZpcm9ubWVudCB0aGF0IHRoZSBkcmF3cyBvZiB0aGlzIHBhc3MgcmVhZDoge0BsaW5rIGVudmlyb25tZW50fSwgb3IgdGhlIGVuZ2luZSdzIGVtcHR5IGVudmlyb25tZW50IHdoZW5cbiAgICogaXQgaXMgdW5kZWZpbmVkIG9yIGRlc3Ryb3llZC5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBfZ2V0RWZmZWN0aXZlRW52aXJvbm1lbnQoKTogRW52aXJvbm1lbnQge1xuICAgIGNvbnN0IGVudmlyb25tZW50ID0gdGhpcy5fX2Vudmlyb25tZW50O1xuICAgIGlmIChlbnZpcm9ubWVudCA9PSBudWxsIHx8IGVudmlyb25tZW50LmlzRGVzdHJveWVkKSB7XG4gICAgICByZXR1cm4gdGhpcy5fX2VuZ2luZS5lbnZpcm9ubWVudFJlcG9zaXRvcnkuZW1wdHk7XG4gICAgfVxuICAgIHJldHVybiBlbnZpcm9ubWVudDtcbiAgfVxuXG4gIC8qKlxuICAgKiBJZiB0aGlzIHZhbHVlIGlzIGdyZWF0ZXIgdGhhbiAxLCBidWZmZXItbGVzcyByZW5kZXJpbmcgaXMgcGVyZm9ybWVkIHdpdGggdGhlIHNwZWNpZmllZCBudW1iZXIgb2YgdmVydGljZXMuXG4gICAqIEluIHRoaXMgY2FzZSwgcmVnaXN0ZXJlZCBlbnRpdGllcyBhcmUgaWdub3JlZCBhbmQgbm90IHJlbmRlcmVkLlxuICAgKi9cbiAgcHVibGljIF9kcmF3VmVydGV4TnVtYmVyRm9yQnVmZmVyTGVzc1JlbmRlcmluZyA9IDA7XG4gIC8qKiBUaGUgcHJpbWl0aXZlIG1vZGUgdXNlZCBmb3IgYnVmZmVyLWxlc3MgcmVuZGVyaW5nICovXG4gIHB1YmxpYyBfcHJpbWl0aXZlTW9kZUZvckJ1ZmZlckxlc3NSZW5kZXJpbmcgPSBQcmltaXRpdmVNb2RlLlRyaWFuZ2xlcztcbiAgLyoqIEEgZHVtbXkgcHJpbWl0aXZlIHVzZWQgZm9yIGJ1ZmZlci1sZXNzIHJlbmRlcmluZyAqL1xuICBwdWJsaWMgX2R1bW15UHJpbWl0aXZlRm9yQnVmZmVyTGVzc1JlbmRlcmluZzogUHJpbWl0aXZlO1xuXG4gIC8vIFZSXG4gIC8qKiBXaGV0aGVyIFZSIHJlbmRlcmluZyBpcyBlbmFibGVkIGZvciB0aGlzIHJlbmRlciBwYXNzICovXG4gIHB1YmxpYyBpc1ZyUmVuZGVyaW5nID0gdHJ1ZTtcbiAgLyoqIFdoZXRoZXIgdGhpcyByZW5kZXIgcGFzcyBvdXRwdXRzIGZvciBWUiBkaXNwbGF5ICovXG4gIHB1YmxpYyBpc091dHB1dEZvclZyID0gZmFsc2U7XG5cbiAgLy8gSW50ZXJuYWwgdXNlXG4gIC8qKiBAaW50ZXJuYWwgTGFzdCBpbmRleCBvZiBvcGFxdWUgcHJpbWl0aXZlcyBpbiB0aGUgcmVuZGVyIHF1ZXVlICovXG4gIHB1YmxpYyBfbGFzdE9wYXF1ZUluZGV4ID0gLTE7XG4gIC8qKiBAaW50ZXJuYWwgTGFzdCBpbmRleCBvZiB0cmFuc2x1Y2VudCBwcmltaXRpdmVzIGluIHRoZSByZW5kZXIgcXVldWUgKi9cbiAgcHVibGljIF9sYXN0VHJhbnNsdWNlbnRJbmRleCA9IC0xO1xuICAvKiogQGludGVybmFsIExhc3QgaW5kZXggb2YgYmxlbmQgd2l0aCBaLXdyaXRlIHByaW1pdGl2ZXMgaW4gdGhlIHJlbmRlciBxdWV1ZSAqL1xuICBwdWJsaWMgX2xhc3RCbGVuZFdpdGhaV3JpdGVJbmRleCA9IC0xO1xuICAvKiogQGludGVybmFsIExhc3QgaW5kZXggb2YgYmxlbmQgd2l0aG91dCBaLXdyaXRlIHByaW1pdGl2ZXMgaW4gdGhlIHJlbmRlciBxdWV1ZSAqL1xuICBwdWJsaWMgX2xhc3RCbGVuZFdpdGhvdXRaV3JpdGVJbmRleCA9IC0xO1xuICAvKiogQGludGVybmFsIEFycmF5IG9mIGxhc3QgcHJpbWl0aXZlIFVJRHMgZm9yIG9wdGltaXphdGlvbiAqL1xuICBwdWJsaWMgX2xhc3RQcmltaXRpdmVVaWRzOiBudW1iZXJbXSA9IFtdO1xuICAvKipcbiAgICogQGludGVybmFsIFByaW1pdGl2ZXMgaW4gdGhlIHNhbWUgb3JkZXIgYXMgYF9sYXN0UHJpbWl0aXZlVWlkc2AsIHNvIHRoZSByZW5kZXIgc3RyYXRlZ3kgY2FuXG4gICAqIGF2b2lkIGEgcGVyLXByaW1pdGl2ZSByZXBvc2l0b3J5IGxvb2t1cC4gVmFsaWQgb25seSB3aGlsZSBgX2xhc3RQcmltaXRpdmVVaWRzYCBpcyB0aGUgYXJyYXlcbiAgICogdGhlIHN0cmF0ZWd5IHdhcyBjYWxsZWQgd2l0aC5cbiAgICovXG4gIHB1YmxpYyBfbGFzdFByaW1pdGl2ZXM6IFByaW1pdGl2ZVtdIHwgbnVsbCA9IG51bGw7XG4gIC8qKiBAaW50ZXJuYWwgTGFzdCB0cmFuc2Zvcm0gY29tcG9uZW50cyB1cGRhdGUgY291bnQgZm9yIGNoYW5nZSBkZXRlY3Rpb24gKi9cbiAgcHVibGljIF9sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gIC8qKiBAaW50ZXJuYWwgTGFzdCBjYW1lcmEgY29udHJvbGxlciBjb21wb25lbnRzIHVwZGF0ZSBjb3VudCBmb3IgY2hhbmdlIGRldGVjdGlvbiAqL1xuICBwdWJsaWMgX2xhc3RDYW1lcmFDb250cm9sbGVyQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gIC8qKiBAaW50ZXJuYWwgTGFzdCBzY2VuZSBncmFwaCBjb21wb25lbnRzIHVwZGF0ZSBjb3VudCBmb3IgY2hhbmdlIGRldGVjdGlvbiAqL1xuICBwdWJsaWMgX2xhc3RTY2VuZUdyYXBoQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gIC8qKiBAaW50ZXJuYWwgTGFzdCBtdWx0aS1kcmF3IGdyb3VwIHZlcnNpb24gZm9yIGNoYW5nZSBkZXRlY3Rpb24gKi9cbiAgcHVibGljIF9sYXN0TXVsdGlEcmF3R3JvdXBWZXJzaW9uID0gLTE7XG4gIC8qKlxuICAgKiBAaW50ZXJuYWwgSW5jcmVtZW50ZWQgd2hlbiB3aGF0IHRoZSBwYXNzIGRyYXdzIHdpdGggY2hhbmdlcyB3aXRob3V0IGNoYW5naW5nIHdoYXQgaXQgZHJhd3M6IGEgbWF0ZXJpYWwgb3ZlcnJpZGVcbiAgICogKGBzZXRNYXRlcmlhbGAsIGBzZXRNYXRlcmlhbEZvclByaW1pdGl2ZWAsIHRoZSBidWZmZXItbGVzcyBzZXR0ZXJzLCBhIGNvbGxlY3RlZCBwcmltaXRpdmUgb3ZlcnJpZGUpLCB0aGUgZGVwdGhcbiAgICogdGVzdCBvciB0aGUgZGVwdGggd3JpdGUgbWFzay4gVGhlIHNvcnRlZCBkcmF3IG9yZGVyIGRlcGVuZHMgb24gdGhlIG1hdGVyaWFscyAodGhlIFdlYkdMMiBtdWx0aS1kcmF3IHJlb3JkZXIpLCBhbmRcbiAgICogdGhlIFdlYkdQVSByZW5kZXIgYnVuZGxlcyByZWNvcmRlZCBiZWZvcmUgYXJlIG5vdCByZXBsYXllZC5cbiAgICovXG4gIHB1YmxpYyBfZHJhd1N0YXRlVmVyc2lvbiA9IDA7XG4gIC8qKiBAaW50ZXJuYWwgV2hldGhlciBzb21ldGhpbmcgd2FzIHJlbmRlcmVkIGluIHRoZSBwcmV2aW91cyBmcmFtZSAqL1xuICBwdWJsaWMgX3JlbmRlcmVkU29tZXRoaW5nQmVmb3JlID0gdHJ1ZTtcbiAgLyoqIEBpbnRlcm5hbCBXaGV0aGVyIHRoZSBsYXN0IHNvcnQgY2hhbmdlZCB0aGUgZHJhd3Mgb2YgdGhlIG9wYXF1ZSBwYXJ0IChzZWUgYFJlbmRlclBhc3NQYXJ0YCkgKi9cbiAgcHVibGljIF9pc09wYXF1ZVBhcnRDaGFuZ2VkID0gZmFsc2U7XG4gIC8qKiBAaW50ZXJuYWwgV2hldGhlciB0aGUgbGFzdCBzb3J0IGNoYW5nZWQgdGhlIGRyYXdzIG9mIHRoZSBibGVuZCBwYXJ0IChzZWUgYFJlbmRlclBhc3NQYXJ0YCkgKi9cbiAgcHVibGljIF9pc0JsZW5kUGFydENoYW5nZWQgPSBmYWxzZTtcblxuICAvKiogV2hldGhlciB0byByZW5kZXIgb3BhcXVlIHByaW1pdGl2ZXMgY29udGFpbmVkIGluIHRoaXMgcmVuZGVyIHBhc3MgKi9cbiAgcHVibGljIF90b1JlbmRlck9wYXF1ZVByaW1pdGl2ZXMgPSB0cnVlO1xuXG4gIC8qKiBXaGV0aGVyIHRvIHJlbmRlciB0cmFuc2x1Y2VudCBwcmltaXRpdmVzIGNvbnRhaW5lZCBpbiB0aGlzIHJlbmRlciBwYXNzICovXG4gIHB1YmxpYyBfdG9SZW5kZXJUcmFuc2x1Y2VudFByaW1pdGl2ZXMgPSB0cnVlO1xuXG4gIC8qKiBXaGV0aGVyIHRvIHJlbmRlciBibGVuZCB3aXRoIFotd3JpdGUgcHJpbWl0aXZlcyBjb250YWluZWQgaW4gdGhpcyByZW5kZXIgcGFzcyAqL1xuICBwdWJsaWMgX3RvUmVuZGVyQmxlbmRXaXRoWldyaXRlUHJpbWl0aXZlcyA9IHRydWU7XG5cbiAgLyoqIFdoZXRoZXIgdG8gcmVuZGVyIGJsZW5kIHdpdGhvdXQgWi13cml0ZSBwcmltaXRpdmVzIGNvbnRhaW5lZCBpbiB0aGlzIHJlbmRlciBwYXNzICovXG4gIHB1YmxpYyBfdG9SZW5kZXJCbGVuZFdpdGhvdXRaV3JpdGVQcmltaXRpdmVzID0gdHJ1ZTtcblxuICAvKiogV2hldGhlciB0byByZW5kZXIgRWZmZWtzZWVyIGVmZmVjdHMgaW4gdGhpcyByZW5kZXIgcGFzcyAqL1xuICBwdWJsaWMgdG9SZW5kZXJFZmZla3NlZXJFZmZlY3RzID0gZmFsc2U7XG4gIC8qKiBAaW50ZXJuYWwgQ29sb3IgYXR0YWNobWVudCB0YXJnZXRzIGZvciByZW5kZXJpbmcgKi9cbiAgcHVibGljIF9fcmVuZGVyVGFyZ2V0Q29sb3JBdHRhY2htZW50cz86IFJlbmRlckJ1ZmZlclRhcmdldEVudW1bXTtcbiAgLyoqIEBpbnRlcm5hbCBGdW5jdGlvbiBjYWxsZWQgYmVmb3JlIGVhY2ggcmVuZGVyIG9wZXJhdGlvbiAqL1xuICBwcml2YXRlIF9fcHJlRWFjaFJlbmRlckZ1bmM/OiAoKSA9PiB2b2lkO1xuICAvKiogQGludGVybmFsIEZ1bmN0aW9uIGNhbGxlZCBhZnRlciBlYWNoIHJlbmRlciBvcGVyYXRpb24gKi9cbiAgcHJpdmF0ZSBfX3Bvc3RFYWNoUmVuZGVyRnVuYz86ICgpID0+IHZvaWQ7XG4gIC8qKiBAaW50ZXJuYWwgVGVtcG9yYXJ5IFZlY3RvcjQgZm9yIGludGVybmFsIGNhbGN1bGF0aW9ucyAqL1xuICBwcml2YXRlIHN0YXRpYyBfX3RtcF9WZWN0b3I0XzAgPSBNdXRhYmxlVmVjdG9yNC56ZXJvKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fb3ZlcnJpZGVSZWdpc3RyeTpcbiAgICB8IEZpbmFsaXphdGlvblJlZ2lzdHJ5PHsgcmVuZGVyUGFzc1JlZjogV2Vha1JlZjxSZW5kZXJQYXNzPjsgcHJpbWl0aXZlT2JqZWN0VUlEOiBQcmltaXRpdmVSbk9iamVjdFVJRCB9PlxuICAgIHwgdW5kZWZpbmVkO1xuXG4gIC8qKiBAaW50ZXJuYWwgU3RhdGljIGNvdW50ZXIgZm9yIGdlbmVyYXRpbmcgdW5pcXVlIG1lc2ggVUlEcyAqL1xuICBwdWJsaWMgc3RhdGljIF9fbWVzaF91aWRfY291bnQgPSAtMTtcblxuICAvKipcbiAgICogQ3JlYXRlcyBhIG5ldyBSZW5kZXJQYXNzIGluc3RhbmNlLlxuICAgKiBBdXRvbWF0aWNhbGx5IGFzc2lnbnMgYSB1bmlxdWUgcmVuZGVyIHBhc3MgVUlELlxuICAgKi9cbiAgY29uc3RydWN0b3IoZW5naW5lOiBFbmdpbmUpIHtcbiAgICBzdXBlcigpO1xuICAgIHRoaXMuX19lbmdpbmUgPSBlbmdpbmU7XG4gICAgdGhpcy5fZHVtbXlQcmltaXRpdmVGb3JCdWZmZXJMZXNzUmVuZGVyaW5nID0gbmV3IFByaW1pdGl2ZShlbmdpbmUpO1xuICAgIHRoaXMuX19yZW5kZXJQYXNzVUlEID0gKytSZW5kZXJQYXNzLl9fbWVzaF91aWRfY291bnQ7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB3aGV0aGVyIHRvIHJlbmRlciBvcGFxdWUgcHJpbWl0aXZlcyBpbiB0aGlzIHJlbmRlciBwYXNzLlxuICAgKiBAcGFyYW0gdG9SZW5kZXIgLSBUcnVlIHRvIHJlbmRlciBvcGFxdWUgcHJpbWl0aXZlcywgZmFsc2UgdG8gc2tpcCB0aGVtXG4gICAqL1xuICBzZXRUb1JlbmRlck9wYXF1ZVByaW1pdGl2ZXModG9SZW5kZXI6IGJvb2xlYW4pIHtcbiAgICB0aGlzLl90b1JlbmRlck9wYXF1ZVByaW1pdGl2ZXMgPSB0b1JlbmRlcjtcbiAgICB0aGlzLl9fY2FsY01lc2hDb21wb25lbnRzKCk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB3aGV0aGVyIHRvIHJlbmRlciBibGVuZCB3aXRob3V0IFotd3JpdGUgcHJpbWl0aXZlcyBpbiB0aGlzIHJlbmRlciBwYXNzLlxuICAgKiBAcGFyYW0gdG9SZW5kZXIgLSBUcnVlIHRvIHJlbmRlciBibGVuZCB3aXRob3V0IFotd3JpdGUgcHJpbWl0aXZlcywgZmFsc2UgdG8gc2tpcCB0aGVtXG4gICAqL1xuICBzZXRUb1JlbmRlckJsZW5kV2l0aG91dFpXcml0ZVByaW1pdGl2ZXModG9SZW5kZXI6IGJvb2xlYW4pIHtcbiAgICB0aGlzLl90b1JlbmRlckJsZW5kV2l0aG91dFpXcml0ZVByaW1pdGl2ZXMgPSB0b1JlbmRlcjtcbiAgICB0aGlzLl9fY2FsY01lc2hDb21wb25lbnRzKCk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB3aGV0aGVyIHRvIHJlbmRlciBibGVuZCB3aXRoIFotd3JpdGUgcHJpbWl0aXZlcyBpbiB0aGlzIHJlbmRlciBwYXNzLlxuICAgKiBAcGFyYW0gdG9SZW5kZXIgLSBUcnVlIHRvIHJlbmRlciBibGVuZCB3aXRoIFotd3JpdGUgcHJpbWl0aXZlcywgZmFsc2UgdG8gc2tpcCB0aGVtXG4gICAqL1xuICBzZXRUb1JlbmRlckJsZW5kV2l0aFpXcml0ZVByaW1pdGl2ZXModG9SZW5kZXI6IGJvb2xlYW4pIHtcbiAgICB0aGlzLl90b1JlbmRlckJsZW5kV2l0aFpXcml0ZVByaW1pdGl2ZXMgPSB0b1JlbmRlcjtcbiAgICB0aGlzLl9fY2FsY01lc2hDb21wb25lbnRzKCk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB3aGV0aGVyIHRvIHJlbmRlciB0cmFuc2x1Y2VudCBwcmltaXRpdmVzIGluIHRoaXMgcmVuZGVyIHBhc3MuXG4gICAqIEBwYXJhbSB0b1JlbmRlciAtIFRydWUgdG8gcmVuZGVyIHRyYW5zbHVjZW50IHByaW1pdGl2ZXMsIGZhbHNlIHRvIHNraXAgdGhlbVxuICAgKi9cbiAgc2V0VG9SZW5kZXJUcmFuc2x1Y2VudFByaW1pdGl2ZXModG9SZW5kZXI6IGJvb2xlYW4pIHtcbiAgICB0aGlzLl90b1JlbmRlclRyYW5zbHVjZW50UHJpbWl0aXZlcyA9IHRvUmVuZGVyO1xuICAgIHRoaXMuX19jYWxjTWVzaENvbXBvbmVudHMoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhpcyByZW5kZXIgcGFzcyBpcyBpbiBidWZmZXItbGVzcyByZW5kZXJpbmcgbW9kZS5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiBidWZmZXItbGVzcyByZW5kZXJpbmcgaXMgZW5hYmxlZCAodmVydGV4IGNvdW50ID4gMClcbiAgICovXG4gIGlzQnVmZmVyTGVzc1JlbmRlcmluZ01vZGUoKSB7XG4gICAgcmV0dXJuIHRoaXMuX2RyYXdWZXJ0ZXhOdW1iZXJGb3JCdWZmZXJMZXNzUmVuZGVyaW5nID4gMDtcbiAgfVxuXG4gIC8qKlxuICAgKiBXaGV0aGVyIHRoZSBsYXN0IHNvcnQgbGVmdCBzb21ldGhpbmcgdG8gZHJhdyBpbiBhIHBhcnQgb2YgdGhpcyByZW5kZXIgcGFzcy5cbiAgICogQHBhcmFtIHBhcnQgLSBUaGUgcGFydCBvZiB0aGUgcmVuZGVyIHBhc3NcbiAgICogQGludGVybmFsXG4gICAqL1xuICBfaGFzRHJhd3NPZlBhcnQocGFydDogUmVuZGVyUGFzc1BhcnQpOiBib29sZWFuIHtcbiAgICBpZiAodGhpcy5pc0J1ZmZlckxlc3NSZW5kZXJpbmdNb2RlKCkpIHtcbiAgICAgIHJldHVybiBwYXJ0ID09PSAnb3BhcXVlJztcbiAgICB9XG4gICAgaWYgKHBhcnQgPT09ICdvcGFxdWUnKSB7XG4gICAgICByZXR1cm4gKFxuICAgICAgICAodGhpcy5fdG9SZW5kZXJPcGFxdWVQcmltaXRpdmVzICYmIHRoaXMuX2xhc3RPcGFxdWVJbmRleCA+PSAwKSB8fFxuICAgICAgICAodGhpcy5fdG9SZW5kZXJUcmFuc2x1Y2VudFByaW1pdGl2ZXMgJiYgdGhpcy5fbGFzdFRyYW5zbHVjZW50SW5kZXggPiB0aGlzLl9sYXN0T3BhcXVlSW5kZXgpXG4gICAgICApO1xuICAgIH1cbiAgICByZXR1cm4gKFxuICAgICAgKHRoaXMuX3RvUmVuZGVyQmxlbmRXaXRoWldyaXRlUHJpbWl0aXZlcyAmJiB0aGlzLl9sYXN0QmxlbmRXaXRoWldyaXRlSW5kZXggPiB0aGlzLl9sYXN0VHJhbnNsdWNlbnRJbmRleCkgfHxcbiAgICAgICh0aGlzLl90b1JlbmRlckJsZW5kV2l0aG91dFpXcml0ZVByaW1pdGl2ZXMgJiYgdGhpcy5fbGFzdEJsZW5kV2l0aG91dFpXcml0ZUluZGV4ID4gdGhpcy5fbGFzdEJsZW5kV2l0aFpXcml0ZUluZGV4KVxuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogQ29uZmlndXJlcyB0aGlzIHJlbmRlciBwYXNzIGZvciBidWZmZXItbGVzcyByZW5kZXJpbmcgbW9kZS5cbiAgICogSW4gYnVmZmVyLWxlc3MgcmVuZGVyaW5nLCB2ZXJ0aWNlcyBhcmUgZ2VuZXJhdGVkIHByb2NlZHVyYWxseSB3aXRob3V0IHZlcnRleCBidWZmZXJzLlxuICAgKiBUaGlzIGlzIHVzZWZ1bCBmb3IgZnVsbC1zY3JlZW4gZWZmZWN0cyBvciBwcm9jZWR1cmFsIGdlb21ldHJ5LlxuICAgKiBXaGVuIGVuYWJsZWQsIHJlZ2lzdGVyZWQgZW50aXRpZXMgYXJlIGlnbm9yZWQgYW5kIG5vdCByZW5kZXJlZC5cbiAgICpcbiAgICogQHBhcmFtIHByaW1pdGl2ZU1vZGUgLSBUaGUgcHJpbWl0aXZlIG1vZGUgdG8gdXNlIGZvciByZW5kZXJpbmdcbiAgICogQHBhcmFtIGRyYXdWZXJ0ZXhOdW1iZXJXaXRob3V0RW50aXRpZXMgLSBOdW1iZXIgb2YgdmVydGljZXMgdG8gZ2VuZXJhdGUgYW5kIHJlbmRlclxuICAgKiBAcGFyYW0gbWF0ZXJpYWwgLSBUaGUgbWF0ZXJpYWwgdG8gdXNlIGZvciByZW5kZXJpbmdcbiAgICovXG4gIHNldEJ1ZmZlckxlc3NSZW5kZXJpbmcoXG4gICAgcHJpbWl0aXZlTW9kZTogUHJpbWl0aXZlTW9kZUVudW0sXG4gICAgZHJhd1ZlcnRleE51bWJlcldpdGhvdXRFbnRpdGllczogbnVtYmVyLFxuICAgIG1hdGVyaWFsOiBNYXRlcmlhbFxuICApIHtcbiAgICB0aGlzLl9wcmltaXRpdmVNb2RlRm9yQnVmZmVyTGVzc1JlbmRlcmluZyA9IHByaW1pdGl2ZU1vZGU7XG4gICAgdGhpcy5fZHJhd1ZlcnRleE51bWJlckZvckJ1ZmZlckxlc3NSZW5kZXJpbmcgPSBkcmF3VmVydGV4TnVtYmVyV2l0aG91dEVudGl0aWVzO1xuICAgIHRoaXMuX19zZXREZWZhdWx0TWF0ZXJpYWwobWF0ZXJpYWwpO1xuXG4gICAgLy8gRW5zdXJlIHRoaXMgcmVuZGVyIHBhc3MgaXMgcHJvY2Vzc2VkIG9uIHRoZSBuZXh0IGZyYW1lXG4gICAgLy8gVGhpcyBpcyBuZWNlc3NhcnkgYmVjYXVzZSB0aGUgcmVuZGVyIHBhc3MgbWF5IGhhdmUgYmVlbiBza2lwcGVkIHByZXZpb3VzbHlcbiAgICAvLyB3aGVuIGl0IGhhZCBubyBtYXRlcmlhbCBvciBwcmltaXRpdmVzIHRvIHJlbmRlclxuICAgIHRoaXMuX3JlbmRlcmVkU29tZXRoaW5nQmVmb3JlID0gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb25maWd1cmVzIHRoaXMgcmVuZGVyIHBhc3MgZm9yIGZ1bGwtc2NyZWVuIGJ1ZmZlci1sZXNzIHJlbmRlcmluZy5cbiAgICogVGhpcyBpcyBhIGNvbnZlbmllbmNlIG1ldGhvZCB0aGF0IHNldHMgdXAgdHJpYW5nbGUtYmFzZWQgZnVsbC1zY3JlZW4gcmVuZGVyaW5nXG4gICAqIHdpdGggMyB2ZXJ0aWNlcywgY29tbW9ubHkgdXNlZCBmb3IgcG9zdC1wcm9jZXNzaW5nIGVmZmVjdHMuXG4gICAqXG4gICAqIEBwYXJhbSBtYXRlcmlhbCAtIFRoZSBtYXRlcmlhbCB0byB1c2UgZm9yIGZ1bGwtc2NyZWVuIHJlbmRlcmluZ1xuICAgKi9cbiAgc2V0QnVmZmVyTGVzc0Z1bGxTY3JlZW5SZW5kZXJpbmcobWF0ZXJpYWw6IE1hdGVyaWFsKSB7XG4gICAgdGhpcy5fcHJpbWl0aXZlTW9kZUZvckJ1ZmZlckxlc3NSZW5kZXJpbmcgPSBQcmltaXRpdmVNb2RlLlRyaWFuZ2xlcztcbiAgICB0aGlzLl9kcmF3VmVydGV4TnVtYmVyRm9yQnVmZmVyTGVzc1JlbmRlcmluZyA9IDM7XG4gICAgdGhpcy5fX3NldERlZmF1bHRNYXRlcmlhbChtYXRlcmlhbCk7XG5cbiAgICAvLyBFbnN1cmUgdGhpcyByZW5kZXIgcGFzcyBpcyBwcm9jZXNzZWQgb24gdGhlIG5leHQgZnJhbWVcbiAgICAvLyBUaGlzIGlzIG5lY2Vzc2FyeSBiZWNhdXNlIHRoZSByZW5kZXIgcGFzcyBtYXkgaGF2ZSBiZWVuIHNraXBwZWQgcHJldmlvdXNseVxuICAgIC8vIHdoZW4gaXQgaGFkIG5vIG1hdGVyaWFsIG9yIHByaW1pdGl2ZXMgdG8gcmVuZGVyXG4gICAgdGhpcy5fcmVuZGVyZWRTb21ldGhpbmdCZWZvcmUgPSB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBkZWVwIGNsb25lIG9mIHRoaXMgcmVuZGVyIHBhc3MuXG4gICAqIEFsbCBwcm9wZXJ0aWVzIGFuZCBjb2xsZWN0aW9ucyBhcmUgY29waWVkLCBjcmVhdGluZyBhbiBpbmRlcGVuZGVudCBpbnN0YW5jZS5cbiAgICpcbiAgICogQHJldHVybnMgQSBuZXcgUmVuZGVyUGFzcyBpbnN0YW5jZSB0aGF0IGlzIGEgY29weSBvZiB0aGlzIG9uZVxuICAgKi9cbiAgY2xvbmUoKSB7XG4gICAgY29uc3QgcmVuZGVyUGFzcyA9IG5ldyBSZW5kZXJQYXNzKHRoaXMuX19lbmdpbmUpO1xuICAgIHJlbmRlclBhc3MudHJ5VG9TZXRVbmlxdWVOYW1lKGAke3RoaXMudW5pcXVlTmFtZX1fY2xvbmVkYCwgdHJ1ZSk7XG4gICAgcmVuZGVyUGFzcy5fX2VudGl0aWVzID0gdGhpcy5fX2VudGl0aWVzLmNvbmNhdCgpO1xuICAgIHJlbmRlclBhc3MuX19zY2VuZUdyYXBoRGlyZWN0bHlBZGRlZCA9IHRoaXMuX19zY2VuZUdyYXBoRGlyZWN0bHlBZGRlZC5jb25jYXQoKTtcbiAgICByZW5kZXJQYXNzLl9fdG9wTGV2ZWxTY2VuZUdyYXBoQ29tcG9uZW50cyA9IHRoaXMuX190b3BMZXZlbFNjZW5lR3JhcGhDb21wb25lbnRzLmNvbmNhdCgpO1xuICAgIHJlbmRlclBhc3MuX19tZXNoQ29tcG9uZW50cyA9IHRoaXMuX19tZXNoQ29tcG9uZW50cy5jb25jYXQoKTtcbiAgICByZW5kZXJQYXNzLl9fb3B0aW1pemVkTWVzaENvbXBvbmVudHMgPSB0aGlzLl9fb3B0aW1pemVkTWVzaENvbXBvbmVudHMuY29uY2F0KCk7XG4gICAgcmVuZGVyUGFzcy5fX2ZyYW1lQnVmZmVyID0gdGhpcy5fX2ZyYW1lQnVmZmVyO1xuICAgIHJlbmRlclBhc3MuX19yZXNvbHZlRnJhbWVCdWZmZXIgPSB0aGlzLl9fcmVzb2x2ZUZyYW1lQnVmZmVyO1xuICAgIHJlbmRlclBhc3MuX19yZXNvbHZlRnJhbWVCdWZmZXIyID0gdGhpcy5fX3Jlc29sdmVGcmFtZUJ1ZmZlcjI7XG4gICAgcmVuZGVyUGFzcy5fX3ZpZXdwb3J0ID0gdGhpcy5fX3ZpZXdwb3J0Py5jbG9uZSgpO1xuICAgIHJlbmRlclBhc3MudG9DbGVhckNvbG9yQnVmZmVyID0gdGhpcy50b0NsZWFyQ29sb3JCdWZmZXI7XG4gICAgcmVuZGVyUGFzcy50b0NsZWFyRGVwdGhCdWZmZXIgPSB0aGlzLnRvQ2xlYXJEZXB0aEJ1ZmZlcjtcbiAgICByZW5kZXJQYXNzLnRvQ2xlYXJTdGVuY2lsQnVmZmVyID0gdGhpcy50b0NsZWFyU3RlbmNpbEJ1ZmZlcjtcbiAgICByZW5kZXJQYXNzLmlzRGVwdGhUZXN0ID0gdGhpcy5pc0RlcHRoVGVzdDtcbiAgICByZW5kZXJQYXNzLmNsZWFyQ29sb3IgPSB0aGlzLmNsZWFyQ29sb3IuY2xvbmUoKTtcbiAgICByZW5kZXJQYXNzLmNsZWFyRGVwdGggPSB0aGlzLmNsZWFyRGVwdGg7XG4gICAgcmVuZGVyUGFzcy5jbGVhclN0ZW5jaWwgPSB0aGlzLmNsZWFyU3RlbmNpbDtcbiAgICByZW5kZXJQYXNzLl9fc3RlbmNpbFJlZmVyZW5jZSA9IHRoaXMuX19zdGVuY2lsUmVmZXJlbmNlO1xuICAgIHJlbmRlclBhc3MuY2FtZXJhQ29tcG9uZW50ID0gdGhpcy5jYW1lcmFDb21wb25lbnQ7XG4gICAgcmVuZGVyUGFzcy5fX2Vudmlyb25tZW50ID0gdGhpcy5fX2Vudmlyb25tZW50O1xuICAgIHJlbmRlclBhc3MuX19tYXRlcmlhbCA9IHRoaXMuX19tYXRlcmlhbDtcbiAgICByZW5kZXJQYXNzLl9fcHJpbWl0aXZlTWF0ZXJpYWwgPSBuZXcgTWFwKHRoaXMuX19wcmltaXRpdmVNYXRlcmlhbCk7XG4gICAgcmVuZGVyUGFzcy5pc1ZyUmVuZGVyaW5nID0gdGhpcy5pc1ZyUmVuZGVyaW5nO1xuICAgIHJlbmRlclBhc3MuaXNPdXRwdXRGb3JWciA9IHRoaXMuaXNPdXRwdXRGb3JWcjtcbiAgICByZW5kZXJQYXNzLl90b1JlbmRlck9wYXF1ZVByaW1pdGl2ZXMgPSB0aGlzLl90b1JlbmRlck9wYXF1ZVByaW1pdGl2ZXM7XG4gICAgcmVuZGVyUGFzcy5fdG9SZW5kZXJUcmFuc2x1Y2VudFByaW1pdGl2ZXMgPSB0aGlzLl90b1JlbmRlclRyYW5zbHVjZW50UHJpbWl0aXZlcztcbiAgICByZW5kZXJQYXNzLl90b1JlbmRlckJsZW5kV2l0aG91dFpXcml0ZVByaW1pdGl2ZXMgPSB0aGlzLl90b1JlbmRlckJsZW5kV2l0aG91dFpXcml0ZVByaW1pdGl2ZXM7XG4gICAgcmVuZGVyUGFzcy5fX3ByZUVhY2hSZW5kZXJGdW5jID0gdGhpcy5fX3ByZUVhY2hSZW5kZXJGdW5jO1xuICAgIHJlbmRlclBhc3MuX19wb3N0RWFjaFJlbmRlckZ1bmMgPSB0aGlzLl9fcG9zdEVhY2hSZW5kZXJGdW5jO1xuICAgIHJlbmRlclBhc3MuX19yZW5kZXJUYXJnZXRDb2xvckF0dGFjaG1lbnRzID0gdGhpcy5fX3JlbmRlclRhcmdldENvbG9yQXR0YWNobWVudHM/LmNvbmNhdCgpO1xuICAgIHJlbmRlclBhc3MuX2xhc3RPcGFxdWVJbmRleCA9IHRoaXMuX2xhc3RPcGFxdWVJbmRleDtcbiAgICByZW5kZXJQYXNzLl9sYXN0VHJhbnNsdWNlbnRJbmRleCA9IHRoaXMuX2xhc3RUcmFuc2x1Y2VudEluZGV4O1xuICAgIHJlbmRlclBhc3MuX2xhc3RCbGVuZFdpdGhaV3JpdGVJbmRleCA9IHRoaXMuX2xhc3RCbGVuZFdpdGhaV3JpdGVJbmRleDtcbiAgICByZW5kZXJQYXNzLl9sYXN0QmxlbmRXaXRob3V0WldyaXRlSW5kZXggPSB0aGlzLl9sYXN0QmxlbmRXaXRob3V0WldyaXRlSW5kZXg7XG4gICAgcmVuZGVyUGFzcy5fbGFzdFByaW1pdGl2ZVVpZHMgPSB0aGlzLl9sYXN0UHJpbWl0aXZlVWlkcy5jb25jYXQoKTtcbiAgICByZW5kZXJQYXNzLl9kcmF3U3RhdGVWZXJzaW9uID0gdGhpcy5fZHJhd1N0YXRlVmVyc2lvbjtcbiAgICByZW5kZXJQYXNzLl9sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gdGhpcy5fbGFzdFRyYW5zZm9ybUNvbXBvbmVudHNVcGRhdGVDb3VudDtcbiAgICByZW5kZXJQYXNzLl9sYXN0Q2FtZXJhQ29udHJvbGxlckNvbXBvbmVudHNVcGRhdGVDb3VudCA9IHRoaXMuX2xhc3RDYW1lcmFDb250cm9sbGVyQ29tcG9uZW50c1VwZGF0ZUNvdW50O1xuICAgIHJlbmRlclBhc3MuX2xhc3RTY2VuZUdyYXBoQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gdGhpcy5fbGFzdFNjZW5lR3JhcGhDb21wb25lbnRzVXBkYXRlQ291bnQ7XG4gICAgcmVuZGVyUGFzcy5fcmVuZGVyZWRTb21ldGhpbmdCZWZvcmUgPSB0aGlzLl9yZW5kZXJlZFNvbWV0aGluZ0JlZm9yZTtcbiAgICByZW5kZXJQYXNzLl9pc09wYXF1ZVBhcnRDaGFuZ2VkID0gdGhpcy5faXNPcGFxdWVQYXJ0Q2hhbmdlZDtcbiAgICByZW5kZXJQYXNzLl9pc0JsZW5kUGFydENoYW5nZWQgPSB0aGlzLl9pc0JsZW5kUGFydENoYW5nZWQ7XG5cbiAgICByZXR1cm4gcmVuZGVyUGFzcztcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIGEgZnVuY3Rpb24gdG8gYmUgY2FsbGVkIGJlZm9yZSBlYWNoIHJlbmRlciBvcGVyYXRpb24uXG4gICAqIFRoaXMgY2FuIGJlIHVzZWQgZm9yIGN1c3RvbSBzZXR1cCBsb2dpYyBiZWZvcmUgcmVuZGVyaW5nIGJlZ2lucy5cbiAgICpcbiAgICogQHBhcmFtIGZ1bmMgLSBUaGUgZnVuY3Rpb24gdG8gY2FsbCBiZWZvcmUgcmVuZGVyaW5nXG4gICAqL1xuICBzZXRQcmVSZW5kZXJGdW5jdGlvbihmdW5jOiAoKSA9PiB2b2lkKSB7XG4gICAgdGhpcy5fX3ByZUVhY2hSZW5kZXJGdW5jID0gZnVuYztcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIGEgZnVuY3Rpb24gdG8gYmUgY2FsbGVkIGFmdGVyIGVhY2ggcmVuZGVyIG9wZXJhdGlvbi5cbiAgICogVGhpcyBjYW4gYmUgdXNlZCBmb3IgY3VzdG9tIGNsZWFudXAgbG9naWMgYWZ0ZXIgcmVuZGVyaW5nIGNvbXBsZXRlcy5cbiAgICpcbiAgICogQHBhcmFtIGZ1bmMgLSBUaGUgZnVuY3Rpb24gdG8gY2FsbCBhZnRlciByZW5kZXJpbmdcbiAgICovXG4gIHNldFBvc3RSZW5kZXJGdW5jdGlvbihmdW5jOiAoKSA9PiB2b2lkKSB7XG4gICAgdGhpcy5fX3Bvc3RFYWNoUmVuZGVyRnVuYyA9IGZ1bmM7XG4gIH1cblxuICAvKipcbiAgICogRXhlY3V0ZXMgdGhlIHByZS1yZW5kZXIgZnVuY3Rpb24gaWYgb25lIGhhcyBiZWVuIHNldC5cbiAgICogVGhpcyBtZXRob2QgaXMgY2FsbGVkIGludGVybmFsbHkgYnkgdGhlIHJlbmRlcmluZyBzeXN0ZW0uXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgZG9QcmVSZW5kZXIoKSB7XG4gICAgaWYgKHRoaXMuX19wcmVFYWNoUmVuZGVyRnVuYyAhPSBudWxsKSB7XG4gICAgICB0aGlzLl9fcHJlRWFjaFJlbmRlckZ1bmMoKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogRXhlY3V0ZXMgdGhlIHBvc3QtcmVuZGVyIGZ1bmN0aW9uIGlmIG9uZSBoYXMgYmVlbiBzZXQuXG4gICAqIFRoaXMgbWV0aG9kIGlzIGNhbGxlZCBpbnRlcm5hbGx5IGJ5IHRoZSByZW5kZXJpbmcgc3lzdGVtLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIGRvUG9zdFJlbmRlcigpIHtcbiAgICBpZiAodGhpcy5fX3Bvc3RFYWNoUmVuZGVyRnVuYyAhPSBudWxsKSB7XG4gICAgICB0aGlzLl9fcG9zdEVhY2hSZW5kZXJGdW5jKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEFkZHMgZW50aXRpZXMgdG8gYmUgcmVuZGVyZWQgaW4gdGhpcyByZW5kZXIgcGFzcy5cbiAgICogVGhlIGVudGl0aWVzIGFuZCB0aGVpciBoaWVyYXJjaGllcyBhcmUgZmxhdHRlbmVkIGFuZCBjb2xsZWN0ZWQgZm9yIHJlbmRlcmluZy5cbiAgICogRHVwbGljYXRlIGVudGl0aWVzIGFyZSBhdXRvbWF0aWNhbGx5IGVsaW1pbmF0ZWQuXG4gICAqXG4gICAqIEBwYXJhbSBlbnRpdGllcyAtIEFuIGFycmF5IG9mIHNjZW5lIGdyYXBoIGVudGl0aWVzIHRvIGFkZFxuICAgKi9cbiAgYWRkRW50aXRpZXMoZW50aXRpZXM6IElTY2VuZUdyYXBoRW50aXR5W10pIHtcbiAgICBmb3IgKGNvbnN0IGVudGl0eSBvZiBlbnRpdGllcykge1xuICAgICAgLy8gRGVmZW5zaXZlOiBlbnRpdHkgY2FuIGJlIG1pc3NpbmcgaWYgaXQgaGFzIGJlZW4gZGVsZXRlZCBidXQgc3RpbGwgcmVmZXJlbmNlZCBzb21ld2hlcmUuXG4gICAgICBpZiAoZW50aXR5ID09PSB1bmRlZmluZWQpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBzY2VuZUdyYXBoQ29tcG9uZW50ID0gZW50aXR5LmdldFNjZW5lR3JhcGgoKTtcbiAgICAgIHRoaXMuX19zY2VuZUdyYXBoRGlyZWN0bHlBZGRlZC5wdXNoKHNjZW5lR3JhcGhDb21wb25lbnQpO1xuICAgICAgY29uc3QgY29sbGVjdGVkU2dDb21wb25lbnRzID0gZmxhdHRlbkhpZXJhcmNoeShzY2VuZUdyYXBoQ29tcG9uZW50LCBmYWxzZSk7XG4gICAgICAvLyBOT1RFOlxuICAgICAgLy8gYFNjZW5lR3JhcGhDb21wb25lbnQuZW50aXR5YCBpcyB0eXBlZCBhcyBhbHdheXMgZXhpc3RpbmcsIGJ1dCBpdCBjYW4gYmVjb21lIGB1bmRlZmluZWRgXG4gICAgICAvLyBhdCBydW50aW1lIHdoZW4gdGhlIGNvcnJlc3BvbmRpbmcgZW50aXR5IGhhcyBiZWVuIGRlbGV0ZWQgZnJvbSBgRW50aXR5UmVwb3NpdG9yeWAuXG4gICAgICAvLyBXZSBmaWx0ZXIgb3V0IHN1Y2ggc3RhbGUgcmVmZXJlbmNlcyB0byBhdm9pZCBjcmFzaGluZyBkdXJpbmcgcmVuZGVyIHBhc3Mgc2V0dXAuXG4gICAgICBjb25zdCBjb2xsZWN0ZWRFbnRpdGllcyA9IGNvbGxlY3RlZFNnQ29tcG9uZW50c1xuICAgICAgICAubWFwKChzZzogU2NlbmVHcmFwaENvbXBvbmVudCkgPT4gc2cuZW50aXR5IGFzIHVua25vd24gYXMgSU1lc2hFbnRpdHkgfCBJU2NlbmVHcmFwaEVudGl0eSB8IHVuZGVmaW5lZClcbiAgICAgICAgLmZpbHRlcigoZSk6IGUgaXMgSU1lc2hFbnRpdHkgfCBJU2NlbmVHcmFwaEVudGl0eSA9PiBlICE9IG51bGwpO1xuXG4gICAgICAvLyBFbGltaW5hdGUgZHVwbGljYXRlc1xuICAgICAgY29uc3QgbWFwOiBNYXA8RW50aXR5VUlELCBJTWVzaEVudGl0eSB8IElTY2VuZUdyYXBoRW50aXR5PiA9IHRoaXMuX19lbnRpdGllc1xuICAgICAgICAuY29uY2F0KGNvbGxlY3RlZEVudGl0aWVzKVxuICAgICAgICAucmVkdWNlKChtYXA6IE1hcDxFbnRpdHlVSUQsIElNZXNoRW50aXR5IHwgSVNjZW5lR3JhcGhFbnRpdHk+LCBlbnRpdHk6IElNZXNoRW50aXR5IHwgSVNjZW5lR3JhcGhFbnRpdHkpID0+IHtcbiAgICAgICAgICBtYXAuc2V0KGVudGl0eS5lbnRpdHlVSUQsIGVudGl0eSk7XG4gICAgICAgICAgcmV0dXJuIG1hcDtcbiAgICAgICAgfSwgbmV3IE1hcCgpKTtcblxuICAgICAgdGhpcy5fX2VudGl0aWVzID0gQXJyYXkuZnJvbShtYXAudmFsdWVzKCkpO1xuICAgIH1cblxuICAgIHRoaXMuX19jYWxjTWVzaENvbXBvbmVudHMoKTtcbiAgICB0aGlzLl9fdG9wTGV2ZWxTY2VuZUdyYXBoQ29tcG9uZW50cyA9IFtdO1xuICAgIHRoaXMuX19jb2xsZWN0VG9wTGV2ZWxTY2VuZUdyYXBoQ29tcG9uZW50cygpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlY2FsY3VsYXRlcyBhbmQgdXBkYXRlcyB0aGUgbWVzaCBjb21wb25lbnRzIGNvbGxlY3Rpb25zLlxuICAgKiBUaGlzIGluY2x1ZGVzIGJvdGggdGhlIGNvbXBsZXRlIGxpc3QgYW5kIHRoZSBvcHRpbWl6ZWQgbGlzdCBiYXNlZCBvbiByZW5kZXJpbmcgZmxhZ3MuXG4gICAqXG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIF9fY2FsY01lc2hDb21wb25lbnRzKCkge1xuICAgIHRoaXMuX19tZXNoQ29tcG9uZW50cyA9IFtdO1xuICAgIHRoaXMuX19vcHRpbWl6ZWRNZXNoQ29tcG9uZW50cyA9IFtdO1xuICAgIHRoaXMuX19jb2xsZWN0TWVzaENvbXBvbmVudHMoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBsaXN0IG9mIGFsbCBlbnRpdGllcyBpbiB0aGlzIHJlbmRlciBwYXNzLlxuICAgKiBAcmV0dXJucyBBbiBhcnJheSBvZiBzY2VuZSBncmFwaCBlbnRpdGllc1xuICAgKi9cbiAgZ2V0IGVudGl0aWVzKCk6IElTY2VuZUdyYXBoRW50aXR5W10ge1xuICAgIHJldHVybiB0aGlzLl9fZW50aXRpZXM7XG4gIH1cblxuICAvKipcbiAgICogUmVtb3ZlcyBhbGwgZW50aXRpZXMgZnJvbSB0aGlzIHJlbmRlciBwYXNzIGFuZCBjbGVhcnMgcmVsYXRlZCBjb2xsZWN0aW9ucy5cbiAgICogVGhpcyBlZmZlY3RpdmVseSBlbXB0aWVzIHRoZSByZW5kZXIgcGFzcyBvZiBhbGwgcmVuZGVyYWJsZSBjb250ZW50LlxuICAgKlxuICAgKiBAcmVtYXJrc1xuICAgKiBgX19zY2VuZUdyYXBoRGlyZWN0bHlBZGRlZGAgbXVzdCBiZSBjbGVhcmVkIHRvZ2V0aGVyIHdpdGggdGhlIG90aGVyIGNvbGxlY3Rpb25zOlxuICAgKiBgYWRkRW50aXRpZXNgIGFwcGVuZHMgdG8gaXQgb24gZXZlcnkgY2FsbCwgYW5kIGBwcm9jZXNzQXV0b2Atc3R5bGUgY2FsbGVycyBjYWxsXG4gICAqIGBjbGVhckVudGl0aWVzYCArIGBhZGRFbnRpdGllc2Agb25jZSBwZXIgZnJhbWUuIExlYXZpbmcgaXQgdW50b3VjaGVkIG1ha2VzIGl0IGdyb3dcbiAgICogYnkgdGhlIGVudGl0eSBjb3VudCBldmVyeSBmcmFtZSAoa2VlcGluZyBldmVyeSBzY2VuZSBncmFwaCBpdCBldmVyIHNhdyBhbGl2ZSkgYW5kXG4gICAqIG1ha2VzIGBzY2VuZVRvcExldmVsR3JhcGhDb21wb25lbnRzYCByZXRhaW4gdGhlIHJvb3RzIG9mIHByZXZpb3VzbHkgY2xlYXJlZCBlbnRpdGllcy5cbiAgICovXG4gIGNsZWFyRW50aXRpZXMoKSB7XG4gICAgdGhpcy5fX21lc2hDb21wb25lbnRzID0gW107XG4gICAgdGhpcy5fX29wdGltaXplZE1lc2hDb21wb25lbnRzID0gW107XG4gICAgdGhpcy5fX3RvcExldmVsU2NlbmVHcmFwaENvbXBvbmVudHMgPSBbXTtcbiAgICB0aGlzLl9fc2NlbmVHcmFwaERpcmVjdGx5QWRkZWQgPSBbXTtcbiAgICB0aGlzLl9fZW50aXRpZXMgPSBbXTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb2xsZWN0cyBhbmQgb3JnYW5pemVzIHRoZSB0b3AtbGV2ZWwgc2NlbmUgZ3JhcGggY29tcG9uZW50cy5cbiAgICogVGhpcyBtZXRob2QgdHJhdmVyc2VzIHRoZSBoaWVyYXJjaHkgdG8gZmluZCByb290LWxldmVsIGNvbXBvbmVudHMuXG4gICAqXG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIF9fY29sbGVjdFRvcExldmVsU2NlbmVHcmFwaENvbXBvbmVudHMoKSB7XG4gICAgY29uc3QgZ29Ub1RvcExldmVsID0gKHNnOiBTY2VuZUdyYXBoQ29tcG9uZW50KSA9PiB7XG4gICAgICBpZiAoc2cucGFyZW50KSB7XG4gICAgICAgIGdvVG9Ub3BMZXZlbChzZy5wYXJlbnQpO1xuICAgICAgfVxuICAgICAgcmV0dXJuIHNnO1xuICAgIH07XG4gICAgdGhpcy5fX3RvcExldmVsU2NlbmVHcmFwaENvbXBvbmVudHMgPSB0aGlzLl9fc2NlbmVHcmFwaERpcmVjdGx5QWRkZWQubWFwKChzZzogU2NlbmVHcmFwaENvbXBvbmVudCkgPT4ge1xuICAgICAgcmV0dXJuIGdvVG9Ub3BMZXZlbChzZyk7XG4gICAgfSk7XG4gICAgY29uc3Qgc2V0ID0gbmV3IFNldCh0aGlzLl9fdG9wTGV2ZWxTY2VuZUdyYXBoQ29tcG9uZW50cyk7XG4gICAgdGhpcy5fX3RvcExldmVsU2NlbmVHcmFwaENvbXBvbmVudHMgPSBBcnJheS5mcm9tKHNldCk7XG4gIH1cblxuICAvKipcbiAgICogQ29sbGVjdHMgbWVzaCBjb21wb25lbnRzIGZyb20gZW50aXRpZXMgYW5kIGNyZWF0ZXMgb3B0aW1pemVkIGNvbGxlY3Rpb25zLlxuICAgKiBUaGUgb3B0aW1pemVkIGNvbGxlY3Rpb24gZXhjbHVkZXMgY29tcG9uZW50cyBiYXNlZCBvbiByZW5kZXJpbmcgZmxhZ3MuXG4gICAqXG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIF9fY29sbGVjdE1lc2hDb21wb25lbnRzKCkge1xuICAgIHRoaXMuX19tZXNoQ29tcG9uZW50cyA9IFtdO1xuICAgIHRoaXMuX19vcHRpbWl6ZWRNZXNoQ29tcG9uZW50cyA9IFtdO1xuICAgIGZvciAoY29uc3QgZW50aXR5IG9mIHRoaXMuX19lbnRpdGllcykge1xuICAgICAgY29uc3QgbWVzaENvbXBvbmVudCA9IGVudGl0eS5nZXRDb21wb25lbnRCeUNvbXBvbmVudFRJRChXZWxsS25vd25Db21wb25lbnRUSURzLk1lc2hDb21wb25lbnRUSUQpIGFzXG4gICAgICAgIHwgTWVzaENvbXBvbmVudFxuICAgICAgICB8IHVuZGVmaW5lZDtcbiAgICAgIGlmIChtZXNoQ29tcG9uZW50ICE9IG51bGwgJiYgbWVzaENvbXBvbmVudC5tZXNoICE9IG51bGwpIHtcbiAgICAgICAgdGhpcy5fX21lc2hDb21wb25lbnRzIS5wdXNoKG1lc2hDb21wb25lbnQpO1xuICAgICAgICBpZiAoIXRoaXMuX3RvUmVuZGVyT3BhcXVlUHJpbWl0aXZlcyAmJiBtZXNoQ29tcG9uZW50Lm1lc2guaXNFeGlzdE9wYXF1ZSgpKSB7XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cblxuICAgICAgICBpZiAoIXRoaXMuX3RvUmVuZGVyVHJhbnNsdWNlbnRQcmltaXRpdmVzICYmIG1lc2hDb21wb25lbnQubWVzaC5pc0V4aXN0VHJhbnNsdWNlbnQoKSkge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIGlmICghdGhpcy5fdG9SZW5kZXJCbGVuZFdpdGhaV3JpdGVQcmltaXRpdmVzICYmIG1lc2hDb21wb25lbnQubWVzaC5pc0V4aXN0QmxlbmRXaXRoWldyaXRlKCkpIHtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgICBpZiAoIXRoaXMuX3RvUmVuZGVyQmxlbmRXaXRob3V0WldyaXRlUHJpbWl0aXZlcyAmJiBtZXNoQ29tcG9uZW50Lm1lc2guaXNFeGlzdEJsZW5kV2l0aG91dFpXcml0ZSgpKSB7XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cbiAgICAgICAgdGhpcy5fX29wdGltaXplZE1lc2hDb21wb25lbnRzIS5wdXNoKG1lc2hDb21wb25lbnQpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIGFsbCBtZXNoIGNvbXBvbmVudHMgZnJvbSBlbnRpdGllcyBpbiB0aGlzIHJlbmRlciBwYXNzLlxuICAgKiBUaGlzIGluY2x1ZGVzIGFsbCBtZXNoIGNvbXBvbmVudHMgcmVnYXJkbGVzcyBvZiByZW5kZXJpbmcgZmxhZ3MuXG4gICAqXG4gICAqIEByZXR1cm5zIEFuIGFycmF5IG9mIGFsbCBtZXNoIGNvbXBvbmVudHNcbiAgICovXG4gIGdldCBtZXNoQ29tcG9uZW50cygpIHtcbiAgICByZXR1cm4gdGhpcy5fX21lc2hDb21wb25lbnRzO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIG9wdGltaXplZCBtZXNoIGNvbXBvbmVudHMgY29sbGVjdGlvbiBmb3IgcmVuZGVyaW5nLlxuICAgKiBUaGlzIGNvbGxlY3Rpb24gaXMgZmlsdGVyZWQgYmFzZWQgb24gdGhlIHJlbmRlcmluZyBmbGFncyBmb3IgZGlmZmVyZW50IHByaW1pdGl2ZSB0eXBlcy5cbiAgICpcbiAgICogQHJldHVybnMgQW4gYXJyYXkgb2YgbWVzaCBjb21wb25lbnRzIHRoYXQgc2hvdWxkIGJlIHJlbmRlcmVkXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgZ2V0IF9vcHRpbWl6ZWRNZXNoQ29tcG9uZW50cygpIHtcbiAgICByZXR1cm4gdGhpcy5fX29wdGltaXplZE1lc2hDb21wb25lbnRzO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgYWxsIHRvcC1sZXZlbCBzY2VuZSBncmFwaCBjb21wb25lbnRzIGluIHRoaXMgcmVuZGVyIHBhc3MuXG4gICAqIFRoZXNlIGFyZSB0aGUgcm9vdCBjb21wb25lbnRzIG9mIHRoZSBzY2VuZSBncmFwaCBoaWVyYXJjaGllcy5cbiAgICpcbiAgICogQHJldHVybnMgQW4gYXJyYXkgb2YgdG9wLWxldmVsIHNjZW5lIGdyYXBoIGNvbXBvbmVudHNcbiAgICovXG4gIGdldCBzY2VuZVRvcExldmVsR3JhcGhDb21wb25lbnRzKCk6IFNjZW5lR3JhcGhDb21wb25lbnRbXSB7XG4gICAgcmV0dXJuIHRoaXMuX190b3BMZXZlbFNjZW5lR3JhcGhDb21wb25lbnRzO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIHRhcmdldCBmcmFtZWJ1ZmZlciBmb3IgdGhpcyByZW5kZXIgcGFzcy5cbiAgICogSWYgbXVsdGlwbGUgcmVuZGVyIHBhc3NlcyBzaGFyZSBhIGZyYW1lYnVmZmVyLCB0aGV5IHdpbGwgcmVuZGVyIHRvIHRoZSBzYW1lIHRhcmdldC5cbiAgICogU2V0dGluZyBhIGZyYW1lYnVmZmVyIGF1dG9tYXRpY2FsbHkgY29uZmlndXJlcyB0aGUgdmlld3BvcnQgdG8gbWF0Y2ggdGhlIGZyYW1lYnVmZmVyIHNpemUuXG4gICAqXG4gICAqIEBwYXJhbSBmcmFtZWJ1ZmZlciAtIFRoZSBmcmFtZWJ1ZmZlciB0byByZW5kZXIgdG8sIG9yIHVuZGVmaW5lZCB0byByZW5kZXIgdG8gdGhlIGRlZmF1bHQgZnJhbWVidWZmZXJcbiAgICovXG4gIHNldEZyYW1lYnVmZmVyKGZyYW1lYnVmZmVyPzogRnJhbWVCdWZmZXIpIHtcbiAgICB0aGlzLl9fZnJhbWVCdWZmZXIgPSBmcmFtZWJ1ZmZlcjtcbiAgICBpZiAoZnJhbWVidWZmZXIgIT0gbnVsbCkge1xuICAgICAgdGhpcy5zZXRWaWV3cG9ydChWZWN0b3I0LmZyb21Db3B5QXJyYXkoWzAsIDAsIGZyYW1lYnVmZmVyLndpZHRoLCBmcmFtZWJ1ZmZlci5oZWlnaHRdKSk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuX192aWV3cG9ydCA9IHVuZGVmaW5lZDtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgY29sb3IgYXR0YWNobWVudCB0YXJnZXRzIGZvciByZW5kZXJpbmcuXG4gICAqIFRoaXMgc3BlY2lmaWVzIHdoaWNoIGNvbG9yIGF0dGFjaG1lbnRzIG9mIHRoZSBmcmFtZWJ1ZmZlciBzaG91bGQgYmUgcmVuZGVyZWQgdG8uXG4gICAqXG4gICAqIEBwYXJhbSBpbmRlY2VzIC0gQXJyYXkgb2YgcmVuZGVyIGJ1ZmZlciB0YXJnZXQgZW51bXMsIG9yIHVuZGVmaW5lZCB0byB1c2UgZGVmYXVsdCB0YXJnZXRzXG4gICAqL1xuICBzZXRSZW5kZXJUYXJnZXRDb2xvckF0dGFjaG1lbnRzKGluZGVjZXM/OiBSZW5kZXJCdWZmZXJUYXJnZXRFbnVtW10pIHtcbiAgICB0aGlzLl9fcmVuZGVyVGFyZ2V0Q29sb3JBdHRhY2htZW50cyA9IGluZGVjZXM7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY3VycmVudCByZW5kZXIgdGFyZ2V0IGNvbG9yIGF0dGFjaG1lbnRzLlxuICAgKiBAcmV0dXJucyBBcnJheSBvZiByZW5kZXIgYnVmZmVyIHRhcmdldCBlbnVtcywgb3IgdW5kZWZpbmVkIGlmIHVzaW5nIGRlZmF1bHRzXG4gICAqL1xuICBnZXRSZW5kZXJUYXJnZXRDb2xvckF0dGFjaG1lbnRzKCk6IFJlbmRlckJ1ZmZlclRhcmdldEVudW1bXSB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19yZW5kZXJUYXJnZXRDb2xvckF0dGFjaG1lbnRzO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGN1cnJlbnQgZnJhbWVidWZmZXIgYXNzaWduZWQgdG8gdGhpcyByZW5kZXIgcGFzcy5cbiAgICogQHJldHVybnMgVGhlIGZyYW1lYnVmZmVyLCBvciB1bmRlZmluZWQgaWYgcmVuZGVyaW5nIHRvIHRoZSBkZWZhdWx0IGZyYW1lYnVmZmVyXG4gICAqL1xuICBnZXRGcmFtZWJ1ZmZlcigpOiBGcmFtZUJ1ZmZlciB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19mcmFtZUJ1ZmZlcjtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZW1vdmVzIHRoZSBjdXJyZW50IGZyYW1lYnVmZmVyIGFzc2lnbm1lbnQuXG4gICAqIEFmdGVyIGNhbGxpbmcgdGhpcywgdGhlIHJlbmRlciBwYXNzIHdpbGwgcmVuZGVyIHRvIHRoZSBkZWZhdWx0IGZyYW1lYnVmZmVyLlxuICAgKi9cbiAgcmVtb3ZlRnJhbWVidWZmZXIoKSB7XG4gICAgdGhpcy5fX2ZyYW1lQnVmZmVyID0gdW5kZWZpbmVkO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIHZpZXdwb3J0IGZvciB0aGlzIHJlbmRlciBwYXNzLlxuICAgKiBUaGUgdmlld3BvcnQgZGVmaW5lcyB0aGUgcmVjdGFuZ3VsYXIgYXJlYSBvZiB0aGUgZnJhbWVidWZmZXIgdGhhdCB3aWxsIGJlIHJlbmRlcmVkIHRvLlxuICAgKlxuICAgKiBAcGFyYW0gdmVjIC0gQSBWZWN0b3I0IGNvbnRhaW5pbmcgKHgsIHksIHdpZHRoLCBoZWlnaHQpIG9mIHRoZSB2aWV3cG9ydFxuICAgKi9cbiAgc2V0Vmlld3BvcnQodmVjOiBJVmVjdG9yNCkge1xuICAgIGlmICh0aGlzLl9fdmlld3BvcnQgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX3ZpZXdwb3J0LmNvcHlDb21wb25lbnRzKHZlYyk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuX192aWV3cG9ydCA9IE11dGFibGVWZWN0b3I0LmZyb21Db3B5QXJyYXkoW3ZlYy54LCB2ZWMueSwgdmVjLnosIHZlYy53XSk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGN1cnJlbnQgdmlld3BvcnQgc2V0dGluZ3MuXG4gICAqIEByZXR1cm5zIEEgVmVjdG9yNCBjb250YWluaW5nICh4LCB5LCB3aWR0aCwgaGVpZ2h0KSBvZiB0aGUgdmlld3BvcnQsIG9yIHVuZGVmaW5lZCBpZiBub3Qgc2V0XG4gICAqL1xuICBnZXRWaWV3cG9ydCgpIHtcbiAgICBsZXQgdmlld3BvcnQgPSB0aGlzLl9fdmlld3BvcnQ7XG4gICAgaWYgKHZpZXdwb3J0ICE9IG51bGwpIHtcbiAgICAgIHZpZXdwb3J0ID0gUmVuZGVyUGFzcy5fX3RtcF9WZWN0b3I0XzAuY29weUNvbXBvbmVudHModmlld3BvcnQpO1xuICAgIH1cblxuICAgIHJldHVybiB2aWV3cG9ydDtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIGEgc2Npc3NvciByZWN0YW5nbGUgdGhhdCBsaW1pdHMgcmVuZGVyaW5nIHRvIHRoZSBnaXZlbiBwaXhlbHMuXG4gICAqXG4gICAqIFRoZSByZWN0YW5nbGUgaXMgaW4gcmVuZGVyLXRhcmdldCBwaXhlbHMgd2l0aCBhIHRvcC1sZWZ0IG9yaWdpbi4gSXQgaXMgYVxuICAgKiBjdWxsaW5nIGhpbnQgKGZvciBleGFtcGxlLCB0aGUgc2NyZWVuIHByb2plY3Rpb24gb2YgYW4gU0RGJ3Mgd29ybGQgQUFCQiksIHNvXG4gICAqIGJhY2tlbmRzIHRoYXQgY2Fubm90IGFwcGx5IGl0IHNpbXBseSByZW5kZXIgdGhlIHdob2xlIHRhcmdldC5cbiAgICpcbiAgICogQHBhcmFtIHJlY3QgLSBUaGUgc2Npc3NvciByZWN0YW5nbGUsIG9yIHVuZGVmaW5lZCB0byByZW5kZXIgdGhlIHdob2xlIHRhcmdldFxuICAgKi9cbiAgc2V0U2Npc3NvclJlY3QocmVjdD86IFJlbmRlclBhc3NTY2lzc29yUmVjdCkge1xuICAgIGlmIChyZWN0ID09IG51bGwpIHtcbiAgICAgIHRoaXMuX19zY2lzc29yUmVjdCA9IHVuZGVmaW5lZDtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgdGhpcy5fX3NjaXNzb3JSZWN0ID0ge1xuICAgICAgeDogTWF0aC5mbG9vcihyZWN0LngpLFxuICAgICAgeTogTWF0aC5mbG9vcihyZWN0LnkpLFxuICAgICAgd2lkdGg6IE1hdGgubWF4KDAsIE1hdGguZmxvb3IocmVjdC53aWR0aCkpLFxuICAgICAgaGVpZ2h0OiBNYXRoLm1heCgwLCBNYXRoLmZsb29yKHJlY3QuaGVpZ2h0KSksXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBzY2lzc29yIHJlY3RhbmdsZSBvZiB0aGlzIHBhc3MuXG4gICAqIEByZXR1cm5zIFRoZSBzY2lzc29yIHJlY3RhbmdsZSwgb3IgdW5kZWZpbmVkIHdoZW4gdGhlIHdob2xlIHRhcmdldCBpcyByZW5kZXJlZFxuICAgKi9cbiAgZ2V0U2Npc3NvclJlY3QoKTogUmVuZGVyUGFzc1NjaXNzb3JSZWN0IHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3NjaXNzb3JSZWN0O1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIHJlc29sdmUgZnJhbWVidWZmZXIgZm9yIG11bHRpc2FtcGxpbmcuXG4gICAqIFRoZSByZXNvbHZlIGZyYW1lYnVmZmVyIGlzIHVzZWQgYXMgdGhlIGRlc3RpbmF0aW9uIHdoZW4gcmVzb2x2aW5nIG11bHRpc2FtcGxlZCBjb250ZW50LlxuICAgKlxuICAgKiBAcGFyYW0gZnJhbWVidWZmZXIgLSBUaGUgcmVzb2x2ZSBmcmFtZWJ1ZmZlciwgb3IgdW5kZWZpbmVkIHRvIGRpc2FibGUgcmVzb2x2aW5nXG4gICAqL1xuICBzZXRSZXNvbHZlRnJhbWVidWZmZXIoZnJhbWVidWZmZXI/OiBGcmFtZUJ1ZmZlcikge1xuICAgIHRoaXMuX19yZXNvbHZlRnJhbWVCdWZmZXIgPSBmcmFtZWJ1ZmZlcjtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjdXJyZW50IHJlc29sdmUgZnJhbWVidWZmZXIuXG4gICAqIEByZXR1cm5zIFRoZSByZXNvbHZlIGZyYW1lYnVmZmVyLCBvciB1bmRlZmluZWQgaWYgbm90IHNldFxuICAgKi9cbiAgZ2V0UmVzb2x2ZUZyYW1lYnVmZmVyKCk6IEZyYW1lQnVmZmVyIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3Jlc29sdmVGcmFtZUJ1ZmZlcjtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBzZWNvbmRhcnkgcmVzb2x2ZSBmcmFtZWJ1ZmZlci5cbiAgICogVGhpcyBjYW4gYmUgdXNlZCBmb3IgYWRkaXRpb25hbCByZXNvbHZlIG9wZXJhdGlvbnMgb3IgbXVsdGktdGFyZ2V0IHJlc29sdmluZy5cbiAgICpcbiAgICogQHBhcmFtIGZyYW1lYnVmZmVyIC0gVGhlIHNlY29uZGFyeSByZXNvbHZlIGZyYW1lYnVmZmVyLCBvciB1bmRlZmluZWQgdG8gZGlzYWJsZVxuICAgKi9cbiAgc2V0UmVzb2x2ZUZyYW1lYnVmZmVyMihmcmFtZWJ1ZmZlcj86IEZyYW1lQnVmZmVyKSB7XG4gICAgdGhpcy5fX3Jlc29sdmVGcmFtZUJ1ZmZlcjIgPSBmcmFtZWJ1ZmZlcjtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjdXJyZW50IHNlY29uZGFyeSByZXNvbHZlIGZyYW1lYnVmZmVyLlxuICAgKiBAcmV0dXJucyBUaGUgc2Vjb25kYXJ5IHJlc29sdmUgZnJhbWVidWZmZXIsIG9yIHVuZGVmaW5lZCBpZiBub3Qgc2V0XG4gICAqL1xuICBnZXRSZXNvbHZlRnJhbWVidWZmZXIyKCk6IEZyYW1lQnVmZmVyIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX3Jlc29sdmVGcmFtZUJ1ZmZlcjI7XG4gIH1cblxuICAvKipcbiAgICogQ29waWVzIHRoZSBtYWluIGZyYW1lYnVmZmVyIGNvbnRlbnQgdG8gYm90aCByZXNvbHZlIGZyYW1lYnVmZmVycyB1c2luZyBXZWJHTC5cbiAgICogVGhpcyBtZXRob2QgaGFuZGxlcyB0aGUgYmxpdCBvcGVyYXRpb25zIGZvciBtdWx0aXNhbXBsaW5nIHJlc29sdmUuXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2NvcHlGcmFtZWJ1ZmZlclRvUmVzb2x2ZUZyYW1lYnVmZmVyc1dlYkdMKCkge1xuICAgIHRoaXMuX19jb3B5RnJhbWVidWZmZXJUb1Jlc29sdmVGcmFtZWJ1ZmZlcklubmVyKHRoaXMuX19yZXNvbHZlRnJhbWVCdWZmZXIpO1xuICAgIHRoaXMuX19jb3B5RnJhbWVidWZmZXJUb1Jlc29sdmVGcmFtZWJ1ZmZlcklubmVyKHRoaXMuX19yZXNvbHZlRnJhbWVCdWZmZXIyKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbnRlcm5hbCBoZWxwZXIgbWV0aG9kIGZvciBjb3B5aW5nIGZyYW1lYnVmZmVyIGNvbnRlbnQgdG8gYSByZXNvbHZlIGZyYW1lYnVmZmVyLlxuICAgKlxuICAgKiBAcGFyYW0gcmVzb2x2ZUZyYW1lQnVmZmVyIC0gVGhlIHRhcmdldCByZXNvbHZlIGZyYW1lYnVmZmVyXG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIF9fY29weUZyYW1lYnVmZmVyVG9SZXNvbHZlRnJhbWVidWZmZXJJbm5lcihyZXNvbHZlRnJhbWVCdWZmZXI/OiBGcmFtZUJ1ZmZlcikge1xuICAgIGlmIChyZXNvbHZlRnJhbWVCdWZmZXIgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCByZXBvID0gdGhpcy5fX2VuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjb25zdCB3ZWJHTFJlc291cmNlRnJhbWVCdWZmZXIgPSByZXBvLmdldFdlYkdMUmVzb3VyY2UodGhpcy5fX2ZyYW1lQnVmZmVyIS5jZ0FwaVJlc291cmNlVWlkKSBhcyBXZWJHTEZyYW1lYnVmZmVyO1xuICAgIGNvbnN0IHdlYkdMUmVzb3VyY2VSZXNvbHZlRnJhbWVidWZmZXIgPSByZXBvLmdldFdlYkdMUmVzb3VyY2UoXG4gICAgICByZXNvbHZlRnJhbWVCdWZmZXIhLmNnQXBpUmVzb3VyY2VVaWRcbiAgICApIGFzIFdlYkdMRnJhbWVidWZmZXI7XG5cbiAgICBpZiAod2ViR0xSZXNvdXJjZUZyYW1lQnVmZmVyID09IG51bGwgfHwgd2ViR0xSZXNvdXJjZVJlc29sdmVGcmFtZWJ1ZmZlciA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgZ2x3ID0gcmVwby5jdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlciE7XG4gICAgY29uc3QgZ2wgPSBnbHcuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG4gICAgZ2wuYmluZEZyYW1lYnVmZmVyKGdsLlJFQURfRlJBTUVCVUZGRVIsIHdlYkdMUmVzb3VyY2VGcmFtZUJ1ZmZlcik7XG4gICAgZ2wuYmluZEZyYW1lYnVmZmVyKGdsLkRSQVdfRlJBTUVCVUZGRVIsIHdlYkdMUmVzb3VyY2VSZXNvbHZlRnJhbWVidWZmZXIpO1xuICAgIGdsLmJsaXRGcmFtZWJ1ZmZlcihcbiAgICAgIDAsXG4gICAgICAwLFxuICAgICAgdGhpcy5fX2ZyYW1lQnVmZmVyIS53aWR0aCxcbiAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlciEuaGVpZ2h0LFxuICAgICAgMCxcbiAgICAgIDAsXG4gICAgICByZXNvbHZlRnJhbWVCdWZmZXIhLndpZHRoLFxuICAgICAgcmVzb2x2ZUZyYW1lQnVmZmVyIS5oZWlnaHQsXG4gICAgICBnbC5DT0xPUl9CVUZGRVJfQklUIHwgZ2wuREVQVEhfQlVGRkVSX0JJVCxcbiAgICAgIGdsLk5FQVJFU1RcbiAgICApO1xuICAgIGdsLmJpbmRGcmFtZWJ1ZmZlcihnbC5SRUFEX0ZSQU1FQlVGRkVSLCBudWxsKTtcbiAgICBnbC5iaW5kRnJhbWVidWZmZXIoZ2wuRFJBV19GUkFNRUJVRkZFUiwgbnVsbCk7XG4gIH1cblxuICAvKipcbiAgICogQ29waWVzIHRleHR1cmUgZGF0YSBmcm9tIHRoZSBmaXJzdCByZXNvbHZlIGZyYW1lYnVmZmVyIHRvIHRoZSBzZWNvbmQgdXNpbmcgV2ViR1BVLlxuICAgKiBUaGlzIG1ldGhvZCBoYW5kbGVzIHRleHR1cmUgY29weWluZyBvcGVyYXRpb25zIGZvciBXZWJHUFUtYmFzZWQgcmVuZGVyaW5nLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9jb3B5UmVzb2x2ZTFUb1Jlc29sdmUyV2ViR3B1KCkge1xuICAgIC8vIFdpdGhvdXQgYSAoTVNBQSkgcmVzb2x2ZSB0YXJnZXQsIHRoZSByZW5kZXIgdGFyZ2V0IGl0c2VsZiBpcyBjb3BpZWQsIGFzIGluIFdlYkdMXG4gICAgLy8gKF9jb3B5RnJhbWVidWZmZXJUb1Jlc29sdmVGcmFtZWJ1ZmZlcnNXZWJHTCBibGl0cyB0aGUgcmVuZGVyIHRhcmdldCBpbnRvIHRoZSBzZWNvbmQgcmVzb2x2ZSB0YXJnZXQpLlxuICAgIGNvbnN0IHNvdXJjZSA9IHRoaXMuX19yZXNvbHZlRnJhbWVCdWZmZXIgPz8gdGhpcy5fX2ZyYW1lQnVmZmVyO1xuICAgIGlmIChzb3VyY2UgPT0gbnVsbCB8fCB0aGlzLl9fcmVzb2x2ZUZyYW1lQnVmZmVyMiA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUud2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgc291cmNlLmNvbG9yQXR0YWNobWVudHMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGlmIChcbiAgICAgICAgc291cmNlLmNvbG9yQXR0YWNobWVudHNbaV0gPT0gbnVsbCB8fFxuICAgICAgICB0aGlzLl9fcmVzb2x2ZUZyYW1lQnVmZmVyMi5jb2xvckF0dGFjaG1lbnRzW2ldID09IG51bGwgfHxcbiAgICAgICAgIShzb3VyY2UuY29sb3JBdHRhY2htZW50c1tpXS5fdGV4dHVyZVJlc291cmNlVWlkID49IDApIHx8XG4gICAgICAgIC8vIEEgbXVsdGlzYW1wbGVkIGF0dGFjaG1lbnQgY2Fubm90IGJlIGNvcGllZCAoaXQgbmVlZHMgYSByZXNvbHZlIHRhcmdldCkuXG4gICAgICAgICgoc291cmNlLmNvbG9yQXR0YWNobWVudHNbaV0gYXMgeyBzYW1wbGVDb3VudD86IG51bWJlciB9KS5zYW1wbGVDb3VudCA/PyAxKSA+IDEgfHxcbiAgICAgICAgdGhpcy5fX3Jlc29sdmVGcmFtZUJ1ZmZlcjIuY29sb3JBdHRhY2htZW50c1tpXS5fdGV4dHVyZVJlc291cmNlVWlkID09PSAtMVxuICAgICAgKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuXG4gICAgICAvLyBpZiAoXG4gICAgICAvLyAgIHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5pc01pcHBtYXBwZWRUZXh0dXJlKFxuICAgICAgLy8gICAgIHRoaXMuX19yZXNvbHZlRnJhbWVCdWZmZXIyLmNvbG9yQXR0YWNobWVudHNbaV0uX3RleHR1cmVSZXNvdXJjZVVpZFxuICAgICAgLy8gICApXG4gICAgICAvLyApIHtcbiAgICAgIHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5jb3B5VGV4dHVyZURhdGEoXG4gICAgICAgIHNvdXJjZS5jb2xvckF0dGFjaG1lbnRzW2ldLl90ZXh0dXJlUmVzb3VyY2VVaWQsXG4gICAgICAgIHRoaXMuX19yZXNvbHZlRnJhbWVCdWZmZXIyLmNvbG9yQXR0YWNobWVudHNbaV0uX3RleHR1cmVSZXNvdXJjZVVpZFxuICAgICAgKTtcbiAgICAgIC8vIH0gZWxzZSB7XG4gICAgICAvLyAgIHdlYkdwdVJlc291cmNlUmVwb3NpdG9yeS5kZWxldGVUZXh0dXJlKFxuICAgICAgLy8gICAgIHRoaXMuX19yZXNvbHZlRnJhbWVCdWZmZXIyLmNvbG9yQXR0YWNobWVudHNbaV0uX3RleHR1cmVSZXNvdXJjZVVpZFxuICAgICAgLy8gICApO1xuICAgICAgLy8gICBbXG4gICAgICAvLyAgICAgdGhpcy5fX3Jlc29sdmVGcmFtZUJ1ZmZlcjIuY29sb3JBdHRhY2htZW50c1tpXS5fdGV4dHVyZVJlc291cmNlVWlkLFxuICAgICAgLy8gICAgIHRoaXMuX19yZXNvbHZlRnJhbWVCdWZmZXIyLmNvbG9yQXR0YWNobWVudHNbaV0uX3RleHR1cmVWaWV3UmVzb3VyY2VVaWQsXG4gICAgICAvLyAgIF0gPSB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuZHVwbGljYXRlVGV4dHVyZUFzTWlwbWFwcGVkKFxuICAgICAgLy8gICAgIHRoaXMuX19yZXNvbHZlRnJhbWVCdWZmZXIuY29sb3JBdHRhY2htZW50c1tpXS5fdGV4dHVyZVJlc291cmNlVWlkXG4gICAgICAvLyAgICk7XG4gICAgICAvLyB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEFzc29jaWF0ZXMgYSBzcGVjaWZpYyBtYXRlcmlhbCB3aXRoIGEgcHJpbWl0aXZlIGZvciB0aGlzIHJlbmRlciBwYXNzLlxuICAgKiBXaGVuIHJlbmRlcmluZyB0aGUgc3BlY2lmaWVkIHByaW1pdGl2ZSwgdGhlIHJlbmRlciBwYXNzIHdpbGwgdXNlIHRoaXMgbWF0ZXJpYWxcbiAgICogaW5zdGVhZCBvZiB0aGUgcHJpbWl0aXZlJ3MgZGVmYXVsdCBtYXRlcmlhbC5cbiAgICpcbiAgICogQHBhcmFtIG1hdGVyaWFsIC0gVGhlIG1hdGVyaWFsIHRvIHVzZSBmb3IgdGhlIHByaW1pdGl2ZVxuICAgKiBAcGFyYW0gcHJpbWl0aXZlIC0gVGhlIHRhcmdldCBwcmltaXRpdmUgdG8gb3ZlcnJpZGUgdGhlIG1hdGVyaWFsIGZvclxuICAgKi9cbiAgc2V0TWF0ZXJpYWxGb3JQcmltaXRpdmUobWF0ZXJpYWw6IE1hdGVyaWFsLCBwcmltaXRpdmU6IFByaW1pdGl2ZSkge1xuICAgIGlmICh0aGlzLl9fcHJpbWl0aXZlTWF0ZXJpYWwuZ2V0KHByaW1pdGl2ZS5vYmplY3RVSUQpPy5kZXJlZigpID09PSBtYXRlcmlhbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICB0aGlzLl9fcHJpbWl0aXZlTWF0ZXJpYWwuc2V0KHByaW1pdGl2ZS5vYmplY3RVSUQsIG5ldyBXZWFrUmVmKG1hdGVyaWFsKSk7XG4gICAgdGhpcy5fZHJhd1N0YXRlVmVyc2lvbisrO1xuICAgIC8vIE5vdGhpbmcgcmVhZHMgdGhlIG92ZXJyaWRlIHdoaWxlIGEgV2ViR1BVIHJlbmRlciBidW5kbGUgaXMgcmVwbGF5ZWQsIHNvIGl0cyBjb2xsZWN0aW9uIGlzIG5vdGljZWQgaGVyZS5cbiAgICBSZW5kZXJQYXNzLl9fZ2V0T3ZlcnJpZGVSZWdpc3RyeSgpLnJlZ2lzdGVyKG1hdGVyaWFsLCB7XG4gICAgICByZW5kZXJQYXNzUmVmOiBuZXcgV2Vha1JlZih0aGlzKSxcbiAgICAgIHByaW1pdGl2ZU9iamVjdFVJRDogcHJpbWl0aXZlLm9iamVjdFVJRCxcbiAgICB9KTtcblxuICAgIC8vIHRoaXMuX19zZXR1cE1hdGVyaWFsKG1hdGVyaWFsLCBwcmltaXRpdmUpO3NcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIGEgZGVmYXVsdCBtYXRlcmlhbCBmb3IgYWxsIHByaW1pdGl2ZXMgaW4gdGhpcyByZW5kZXIgcGFzcy5cbiAgICogVGhpcyBtYXRlcmlhbCB3aWxsIGJlIHVzZWQgZm9yIGFueSBwcmltaXRpdmUgdGhhdCBkb2Vzbid0IGhhdmUgYSBzcGVjaWZpY1xuICAgKiBtYXRlcmlhbCBvdmVycmlkZSBzZXQgdmlhIHNldE1hdGVyaWFsRm9yUHJpbWl0aXZlKCkuXG4gICAqXG4gICAqIEBwYXJhbSBtYXRlcmlhbCAtIFRoZSBkZWZhdWx0IG1hdGVyaWFsIHRvIHVzZSBmb3IgYWxsIHByaW1pdGl2ZXNcbiAgICovXG4gIHNldE1hdGVyaWFsKG1hdGVyaWFsOiBNYXRlcmlhbCkge1xuICAgIHRoaXMuX19zZXREZWZhdWx0TWF0ZXJpYWwobWF0ZXJpYWwpO1xuXG4gICAgLy8gdGhpcy5fX3NldHVwTWF0ZXJpYWwobWF0ZXJpYWwpO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBzdGVuY2lsIHJlZmVyZW5jZSBvZiB0aGUgZHJhd3Mgb2YgdGhpcyBwYXNzICgwIHRvIDI1NSk6IHRoZSB2YWx1ZSB0aGVpciBtYXRlcmlhbCdzIGByZW5kZXJTdGF0ZS5zdGVuY2lsYFxuICAgKiBjb21wYXJlcyB3aXRoIGFuZCB3cml0ZXMgd2l0aCBgJ3JlcGxhY2UnYC4gRGVmYXVsdHMgdG8gMC4gQSBwYXNzIHRoYXQgbmVlZHMgb3RoZXIgcmVmZXJlbmNlcyBpcyBzcGxpdCBpbnRvIHBhc3Nlcy5cbiAgICovXG4gIGdldCBzdGVuY2lsUmVmZXJlbmNlKCk6IG51bWJlciB7XG4gICAgcmV0dXJuIHRoaXMuX19zdGVuY2lsUmVmZXJlbmNlO1xuICB9XG5cbiAgc2V0IHN0ZW5jaWxSZWZlcmVuY2UodmFsdWU6IG51bWJlcikge1xuICAgIGlmICghTnVtYmVyLmlzSW50ZWdlcih2YWx1ZSkgfHwgdmFsdWUgPCAwIHx8IHZhbHVlID4gMHhmZikge1xuICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcihgUmVuZGVyUGFzcy5zdGVuY2lsUmVmZXJlbmNlIG11c3QgYmUgYW4gaW50ZWdlciBmcm9tIDAgdG8gMjU1LCBidXQgJHt2YWx1ZX0gd2FzIGdpdmVuLmApO1xuICAgIH1cbiAgICB0aGlzLl9fc3RlbmNpbFJlZmVyZW5jZSA9IHZhbHVlO1xuICB9XG5cbiAgLyoqIFdoZXRoZXIgdG8gZW5hYmxlIGRlcHRoIHRlc3RpbmcgZHVyaW5nIHJlbmRlcmluZyAqL1xuICBnZXQgaXNEZXB0aFRlc3QoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX19pc0RlcHRoVGVzdDtcbiAgfVxuXG4gIHNldCBpc0RlcHRoVGVzdCh2YWx1ZTogYm9vbGVhbikge1xuICAgIGlmICh2YWx1ZSAhPT0gdGhpcy5fX2lzRGVwdGhUZXN0KSB7XG4gICAgICB0aGlzLl9faXNEZXB0aFRlc3QgPSB2YWx1ZTtcbiAgICAgIC8vIFRoZSByZWNvcmRlZCBXZWJHUFUgcmVuZGVyIGJ1bmRsZXMgaG9sZCBwaXBlbGluZXMgd2l0aCB0aGUgcHJldmlvdXMgZGVwdGggc3RhdGUuXG4gICAgICB0aGlzLl9kcmF3U3RhdGVWZXJzaW9uKys7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIERlcHRoIHdyaXRlIG1hc2sgZm9yIHByaW1pdGl2ZXMgZHJhd2luZy5cbiAgICogV2hlbiBmYWxzZSwgZGVwdGggdmFsdWVzIGFyZSBub3Qgd3JpdHRlbiB0byB0aGUgZGVwdGggYnVmZmVyLCBidXQgZGVwdGggY2xlYXIgaXMgc3RpbGwgcGVyZm9ybWVkLlxuICAgKi9cbiAgZ2V0IGRlcHRoV3JpdGVNYXNrKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9fZGVwdGhXcml0ZU1hc2s7XG4gIH1cblxuICBzZXQgZGVwdGhXcml0ZU1hc2sodmFsdWU6IGJvb2xlYW4pIHtcbiAgICBpZiAodmFsdWUgIT09IHRoaXMuX19kZXB0aFdyaXRlTWFzaykge1xuICAgICAgdGhpcy5fX2RlcHRoV3JpdGVNYXNrID0gdmFsdWU7XG4gICAgICB0aGlzLl9kcmF3U3RhdGVWZXJzaW9uKys7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGRlZmF1bHQgbWF0ZXJpYWwgYXNzaWduZWQgdG8gdGhpcyByZW5kZXIgcGFzcy5cbiAgICogQHJldHVybnMgVGhlIGRlZmF1bHQgbWF0ZXJpYWwsIG9yIHVuZGVmaW5lZCBpZiBub25lIGlzIHNldFxuICAgKi9cbiAgZ2V0IG1hdGVyaWFsKCkge1xuICAgIHJldHVybiB0aGlzLl9fbWF0ZXJpYWw7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgc3BlY2lmaWMgbWF0ZXJpYWwgYXNzaWduZWQgdG8gYSBwcmltaXRpdmUsIGlmIGFueS5cbiAgICpcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBwcmltaXRpdmUgdG8gZ2V0IHRoZSBtYXRlcmlhbCBmb3JcbiAgICogQHJldHVybnMgVGhlIG1hdGVyaWFsIGFzc2lnbmVkIHRvIHRoZSBwcmltaXRpdmUsIG9yIHVuZGVmaW5lZCBpZiBub25lIGlzIHNldFxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9nZXRNYXRlcmlhbE9mKHByaW1pdGl2ZTogUHJpbWl0aXZlKSB7XG4gICAgY29uc3QgbWF0ZXJpYWxSZWYgPSB0aGlzLl9fcHJpbWl0aXZlTWF0ZXJpYWwuZ2V0KHByaW1pdGl2ZS5vYmplY3RVSUQpO1xuICAgIGlmIChtYXRlcmlhbFJlZiA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICBjb25zdCBtYXRlcmlhbCA9IG1hdGVyaWFsUmVmLmRlcmVmKCk7XG4gICAgaWYgKG1hdGVyaWFsID09PSB1bmRlZmluZWQpIHtcbiAgICAgIC8vIFRoZSBvdmVycmlkZSB3YXMgY29sbGVjdGVkLCBzbyB0aGUgcHJpbWl0aXZlIGZhbGxzIGJhY2sgdG8gYW5vdGhlciBtYXRlcmlhbDogdGhlIHNvcnRlZCBkcmF3IG9yZGVyIGFuZCB0aGVcbiAgICAgIC8vIHJlY29yZGVkIFdlYkdQVSByZW5kZXIgYnVuZGxlcyB3ZXJlIG1hZGUgZm9yIHRoZSBvdmVycmlkZSwgYW5kIGFyZSBtYWRlIGFnYWluIGZyb20gdGhlIG5leHQgZnJhbWUgb24uXG4gICAgICB0aGlzLl9fcHJpbWl0aXZlTWF0ZXJpYWwuZGVsZXRlKHByaW1pdGl2ZS5vYmplY3RVSUQpO1xuICAgICAgdGhpcy5fZHJhd1N0YXRlVmVyc2lvbisrO1xuICAgIH1cbiAgICByZXR1cm4gbWF0ZXJpYWw7XG4gIH1cblxuICAvKiogQ3JlYXRlZCBvbiBmaXJzdCB1c2UsIHNvIHRoYXQgaW1wb3J0aW5nIHRoZSBtb2R1bGUgZG9lcyBubyB3b3JrLiAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2dldE92ZXJyaWRlUmVnaXN0cnkoKSB7XG4gICAgUmVuZGVyUGFzcy5fX292ZXJyaWRlUmVnaXN0cnkgPz89IG5ldyBGaW5hbGl6YXRpb25SZWdpc3RyeShSZW5kZXJQYXNzLl9vbk92ZXJyaWRlQ29sbGVjdGVkKTtcbiAgICByZXR1cm4gUmVuZGVyUGFzcy5fX292ZXJyaWRlUmVnaXN0cnk7XG4gIH1cblxuICAvKipcbiAgICogQ2FsbGVkIGFmdGVyIGEgbWF0ZXJpYWwgZ2l2ZW4gdG8gYHNldE1hdGVyaWFsRm9yUHJpbWl0aXZlYCB3YXMgY29sbGVjdGVkOiBpZiB0aGUgcHJpbWl0aXZlJ3Mgb3ZlcnJpZGUgaXMgZ29uZSAoaXRcbiAgICogd2FzIG5vdCByZXBsYWNlZCBieSBhIGxpdmUgbWF0ZXJpYWwgc2luY2UpLCB0aGUgcHJpbWl0aXZlIGZhbGxzIGJhY2sgdG8gYW5vdGhlciBtYXRlcmlhbCwgc28gdGhlIHBhc3Mgc29ydHMgYW5kXG4gICAqIHJlY29yZHMgaXRzIFdlYkdQVSByZW5kZXIgYnVuZGxlcyBhZ2Fpbi5cbiAgICogQGludGVybmFsIEV4cG9ydGVkIGZvciB0aGUgdGVzdHNcbiAgICovXG4gIHN0YXRpYyBfb25PdmVycmlkZUNvbGxlY3RlZCh7XG4gICAgcmVuZGVyUGFzc1JlZixcbiAgICBwcmltaXRpdmVPYmplY3RVSUQsXG4gIH06IHtcbiAgICByZW5kZXJQYXNzUmVmOiBXZWFrUmVmPFJlbmRlclBhc3M+O1xuICAgIHByaW1pdGl2ZU9iamVjdFVJRDogUHJpbWl0aXZlUm5PYmplY3RVSUQ7XG4gIH0pIHtcbiAgICBjb25zdCByZW5kZXJQYXNzID0gcmVuZGVyUGFzc1JlZi5kZXJlZigpO1xuICAgIGNvbnN0IG1hdGVyaWFsUmVmID0gcmVuZGVyUGFzcz8uX19wcmltaXRpdmVNYXRlcmlhbC5nZXQocHJpbWl0aXZlT2JqZWN0VUlEKTtcbiAgICBpZiAocmVuZGVyUGFzcyAhPT0gdW5kZWZpbmVkICYmIG1hdGVyaWFsUmVmICE9PSB1bmRlZmluZWQgJiYgbWF0ZXJpYWxSZWYuZGVyZWYoKSA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICByZW5kZXJQYXNzLl9fcHJpbWl0aXZlTWF0ZXJpYWwuZGVsZXRlKHByaW1pdGl2ZU9iamVjdFVJRCk7XG4gICAgICByZW5kZXJQYXNzLl9kcmF3U3RhdGVWZXJzaW9uKys7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIG1hdGVyaWFsIGZvciBhbGwgcHJpbWl0aXZlcyAoYHNldE1hdGVyaWFsYCkgb3Igb2YgdGhlIGJ1ZmZlci1sZXNzIHJlbmRlcmluZywgYW5kIHJlY29yZHMgdGhlIGNoYW5nZSBvZiB0aGVcbiAgICogb3ZlcnJpZGUgKHNlZSBgX2RyYXdTdGF0ZVZlcnNpb25gKS5cbiAgICovXG4gIHByaXZhdGUgX19zZXREZWZhdWx0TWF0ZXJpYWwobWF0ZXJpYWw6IE1hdGVyaWFsKSB7XG4gICAgaWYgKHRoaXMuX19tYXRlcmlhbCA9PT0gbWF0ZXJpYWwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgdGhpcy5fX21hdGVyaWFsID0gbWF0ZXJpYWw7XG4gICAgdGhpcy5fZHJhd1N0YXRlVmVyc2lvbisrO1xuICB9XG5cbiAgLyoqXG4gICAqIERldGVybWluZXMgdGhlIGFwcHJvcHJpYXRlIG1hdGVyaWFsIHRvIHVzZSBmb3IgcmVuZGVyaW5nIGEgcHJpbWl0aXZlLlxuICAgKiBUaGUgcHJpb3JpdHkgb3JkZXIgaXM6XG4gICAqIDEuIFByaW1pdGl2ZS1zcGVjaWZpYyBtYXRlcmlhbCAoc2V0IHZpYSBzZXRNYXRlcmlhbEZvclByaW1pdGl2ZSlcbiAgICogMi4gUmVuZGVyIHBhc3MgZGVmYXVsdCBtYXRlcmlhbCAoc2V0IHZpYSBzZXRNYXRlcmlhbClcbiAgICogMy4gUHJpbWl0aXZlJ3Mgb3duIG1hdGVyaWFsXG4gICAqXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIHRvIGdldCB0aGUgbWF0ZXJpYWwgZm9yXG4gICAqIEByZXR1cm5zIFRoZSBtYXRlcmlhbCB0aGF0IHNob3VsZCBiZSB1c2VkIGZvciByZW5kZXJpbmcgdGhlIHByaW1pdGl2ZVxuICAgKi9cbiAgZ2V0QXBwcm9wcmlhdGVNYXRlcmlhbChwcmltaXRpdmU6IFByaW1pdGl2ZSk6IE1hdGVyaWFsIHtcbiAgICAvLyBNb3N0IHBhc3NlcyBoYXZlIG5vIHBlci1wcmltaXRpdmUgb3ZlcnJpZGVzOyBza2lwIHRoZSBtYXAgbG9va3VwIGluIHRoYXQgY29tbW9uIGNhc2UuXG4gICAgbGV0IG1hdGVyaWFsID0gdGhpcy5fX3ByaW1pdGl2ZU1hdGVyaWFsLnNpemUgIT09IDAgPyB0aGlzLl9nZXRNYXRlcmlhbE9mKHByaW1pdGl2ZSkgOiB1bmRlZmluZWQ7XG5cbiAgICBpZiAobWF0ZXJpYWwgIT0gbnVsbCkge1xuICAgIH0gZWxzZSBpZiAodGhpcy5fX21hdGVyaWFsICE9IG51bGwpIHtcbiAgICAgIG1hdGVyaWFsID0gdGhpcy5fX21hdGVyaWFsO1xuICAgIH0gZWxzZSB7XG4gICAgICBtYXRlcmlhbCA9IHByaW1pdGl2ZS5tYXRlcmlhbDtcbiAgICB9XG4gICAgcmV0dXJuIG1hdGVyaWFsO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHVuaXF1ZSBpZGVudGlmaWVyIGZvciB0aGlzIHJlbmRlciBwYXNzLlxuICAgKiBAcmV0dXJucyBUaGUgcmVuZGVyIHBhc3MgVUlEXG4gICAqL1xuICBnZXQgcmVuZGVyUGFzc1VJRCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3JlbmRlclBhc3NVSUQ7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFJQSxTQUFTLHdCQUF3QjtBQUNqQyxTQUFTLDhCQUE4QjtBQUN2QyxTQUFTLGdCQUFnQjtBQUN6QixTQUFTLHFCQUE2QztBQUV0RCxTQUFTLGlCQUFpQjtBQUkxQixTQUFTLHNCQUFzQjtBQUMvQixTQUFTLGVBQWU7QUFrQ2pCLElBQU0sY0FBTixNQUFNLG9CQUFtQixTQUFTO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQThKdkMsWUFBWSxRQUFnQjtBQUMxQixVQUFNO0FBNUpSLFNBQVFBLEtBQWtELENBQUM7QUFDM0QsU0FBUUMsS0FBbUQsQ0FBQztBQUM1RCxTQUFRQyxLQUF3RCxDQUFDO0FBQ2pFLFNBQVFDLEtBQW9DLENBQUM7QUFDN0MsU0FBUUMsS0FBNkMsQ0FBQztBQVF0RCxTQUFRQyxLQUFvRSxvQkFBSSxJQUFJO0FBSXBGO0FBQUE7QUFBQSxTQUFPLHFCQUFxQjtBQUU1QjtBQUFBLFNBQU8scUJBQXFCO0FBRTVCO0FBQUEsU0FBTyx1QkFBdUI7QUFDOUIsU0FBUUMsS0FBZ0I7QUFDeEIsU0FBUUMsS0FBbUI7QUFDM0IsU0FBUUMsS0FBcUI7QUFHN0I7QUFBQSxTQUFPLGFBQWEsUUFBUSxjQUFjLENBQUMsR0FBRyxHQUFHLEdBQUcsQ0FBQyxDQUFDO0FBRXREO0FBQUEsU0FBTyxhQUFhO0FBRXBCO0FBQUEsU0FBTyxlQUFlO0FBeUN0QjtBQUFBO0FBQUE7QUFBQTtBQUFBLFNBQU8sMENBQTBDO0FBRWpEO0FBQUEsU0FBTyx1Q0FBdUMsY0FBYztBQU01RDtBQUFBO0FBQUEsU0FBTyxnQkFBZ0I7QUFFdkI7QUFBQSxTQUFPLGdCQUFnQjtBQUl2QjtBQUFBO0FBQUEsU0FBTyxtQkFBbUI7QUFFMUI7QUFBQSxTQUFPLHdCQUF3QjtBQUUvQjtBQUFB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QTtBQUFBLEVBQ3BCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRQSxPQUFPLHFCQUFxQjtBQUFBLElBQzFCO0FBQUEsSUFDQTtBQUFBLEVBQ0YsR0FHRztBQUNELFVBQU0sYUFBYSxjQUFjLE1BQU07QUFDdkMsVUFBTSxjQUFjLHlDQUFZMUIsR0FBb0IsSUFBSTtBQUN4RCxRQUFJLGVBQWUsVUFBYSxnQkFBZ0IsVUFBYSxZQUFZLE1BQU0sTUFBTSxRQUFXO0FBQzlGLGlCQUFXQSxHQUFvQixPQUFPLGtCQUFrQjtBQUN4RCxpQkFBVztBQUFBLElBQ2I7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1RUyxHQUFxQixVQUFvQjtBQUMvQyxRQUFJLEtBQUtLLE9BQWUsVUFBVTtBQUNoQztBQUFBLElBQ0Y7QUFDQSxTQUFLQSxLQUFhO0FBQ2xCLFNBQUs7QUFBQSxFQUNQO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVlBLHVCQUF1QixXQUFnQztBQUVyRCxRQUFJLFdBQVcsS0FBS2QsR0FBb0IsU0FBUyxJQUFJLEtBQUssZUFBZSxTQUFTLElBQUk7QUFFdEYsUUFBSSxZQUFZLE1BQU07QUFBQSxJQUN0QixXQUFXLEtBQUtjLE1BQWMsTUFBTTtBQUNsQyxpQkFBVyxLQUFLQTtBQUFBLElBQ2xCLE9BQU87QUFDTCxpQkFBVyxVQUFVO0FBQUEsSUFDdkI7QUFDQSxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLGdCQUFnQjtBQUNsQixXQUFPLEtBQUtUO0FBQUEsRUFDZDtBQUNGO0FBQUE7QUEzN0JhLFlBa0pJaUIsS0FBa0IsZUFBZSxLQUFLO0FBQUE7QUFsSjFDLFlBd0pHaEIsS0FBbUI7QUF4SjVCLElBQU0sYUFBTjsiLAogICJuYW1lcyI6IFsiX19lbnRpdGllcyIsICJfX3NjZW5lR3JhcGhEaXJlY3RseUFkZGVkIiwgIl9fdG9wTGV2ZWxTY2VuZUdyYXBoQ29tcG9uZW50cyIsICJfX21lc2hDb21wb25lbnRzIiwgIl9fb3B0aW1pemVkTWVzaENvbXBvbmVudHMiLCAiX19wcmltaXRpdmVNYXRlcmlhbCIsICJfX2lzRGVwdGhUZXN0IiwgIl9fZGVwdGhXcml0ZU1hc2siLCAiX19zdGVuY2lsUmVmZXJlbmNlIiwgIl9fZW5naW5lIiwgIl9fcmVuZGVyUGFzc1VJRCIsICJfX21lc2hfdWlkX2NvdW50IiwgIl9fZW52aXJvbm1lbnQiLCAiX19jYWxjTWVzaENvbXBvbmVudHMiLCAiX19zZXREZWZhdWx0TWF0ZXJpYWwiLCAiX19mcmFtZUJ1ZmZlciIsICJfX3Jlc29sdmVGcmFtZUJ1ZmZlciIsICJfX3Jlc29sdmVGcmFtZUJ1ZmZlcjIiLCAiX192aWV3cG9ydCIsICJfX21hdGVyaWFsIiwgIl9fcHJlRWFjaFJlbmRlckZ1bmMiLCAiX19wb3N0RWFjaFJlbmRlckZ1bmMiLCAiX19yZW5kZXJUYXJnZXRDb2xvckF0dGFjaG1lbnRzIiwgIm1hcCIsICJlbnRpdHkiLCAiX19jb2xsZWN0VG9wTGV2ZWxTY2VuZUdyYXBoQ29tcG9uZW50cyIsICJfX2NvbGxlY3RNZXNoQ29tcG9uZW50cyIsICJfX3RtcF9WZWN0b3I0XzAiLCAiX19zY2lzc29yUmVjdCIsICJfX2NvcHlGcmFtZWJ1ZmZlclRvUmVzb2x2ZUZyYW1lYnVmZmVySW5uZXIiLCAiX19nZXRPdmVycmlkZVJlZ2lzdHJ5IiwgIl9fb3ZlcnJpZGVSZWdpc3RyeSJdCn0K
