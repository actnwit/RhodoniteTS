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
    this.ej = [];
    this.by = [];
    this.Yx = [];
    this.Zx = [];
    this._x = [];
    this.cy = /* @__PURE__ */ new Map();
    // Public RenderPass Settings
    /** Whether to clear the color buffer before rendering */
    this.toClearColorBuffer = false;
    /** Whether to clear the depth buffer before rendering */
    this.toClearDepthBuffer = true;
    /** Whether to clear the stencil buffer before rendering */
    this.toClearStencilBuffer = false;
    /** Whether to enable depth testing during rendering */
    this.isDepthTest = true;
    /**
     * Depth write mask for primitives drawing.
     * When false, depth values are not written to the depth buffer, but depth clear is still performed.
     */
    this.depthWriteMask = true;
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
    this.iy = ++_RenderPass.ql;
  }
  /**
   * Sets whether to render opaque primitives in this render pass.
   * @param toRender - True to render opaque primitives, false to skip them
   */
  setToRenderOpaquePrimitives(toRender) {
    this._toRenderOpaquePrimitives = toRender;
    this.fy();
  }
  /**
   * Sets whether to render blend without Z-write primitives in this render pass.
   * @param toRender - True to render blend without Z-write primitives, false to skip them
   */
  setToRenderBlendWithoutZWritePrimitives(toRender) {
    this._toRenderBlendWithoutZWritePrimitives = toRender;
    this.fy();
  }
  /**
   * Sets whether to render blend with Z-write primitives in this render pass.
   * @param toRender - True to render blend with Z-write primitives, false to skip them
   */
  setToRenderBlendWithZWritePrimitives(toRender) {
    this._toRenderBlendWithZWritePrimitives = toRender;
    this.fy();
  }
  /**
   * Sets whether to render translucent primitives in this render pass.
   * @param toRender - True to render translucent primitives, false to skip them
   */
  setToRenderTranslucentPrimitives(toRender) {
    this._toRenderTranslucentPrimitives = toRender;
    this.fy();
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
    this.Pl = material;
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
    this.Pl = material;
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
    renderPass.ej = this.ej.concat();
    renderPass.by = this.by.concat();
    renderPass.Yx = this.Yx.concat();
    renderPass.Zx = this.Zx.concat();
    renderPass._x = this._x.concat();
    renderPass.Wx = this.Wx;
    renderPass.ay = this.ay;
    renderPass.Xx = this.Xx;
    renderPass.$x = (_a = this.$x) == null ? void 0 : _a.clone();
    renderPass.toClearColorBuffer = this.toClearColorBuffer;
    renderPass.toClearDepthBuffer = this.toClearDepthBuffer;
    renderPass.toClearStencilBuffer = this.toClearStencilBuffer;
    renderPass.isDepthTest = this.isDepthTest;
    renderPass.clearColor = this.clearColor.clone();
    renderPass.clearDepth = this.clearDepth;
    renderPass.clearStencil = this.clearStencil;
    renderPass.cameraComponent = this.cameraComponent;
    renderPass.Pl = this.Pl;
    renderPass.cy = new Map(this.cy);
    renderPass.isVrRendering = this.isVrRendering;
    renderPass.isOutputForVr = this.isOutputForVr;
    renderPass._toRenderOpaquePrimitives = this._toRenderOpaquePrimitives;
    renderPass._toRenderTranslucentPrimitives = this._toRenderTranslucentPrimitives;
    renderPass._toRenderBlendWithoutZWritePrimitives = this._toRenderBlendWithoutZWritePrimitives;
    renderPass.dy = this.dy;
    renderPass.ey = this.ey;
    renderPass.gy = (_b = this.gy) == null ? void 0 : _b.concat();
    renderPass._lastOpaqueIndex = this._lastOpaqueIndex;
    renderPass._lastTranslucentIndex = this._lastTranslucentIndex;
    renderPass._lastBlendWithZWriteIndex = this._lastBlendWithZWriteIndex;
    renderPass._lastBlendWithoutZWriteIndex = this._lastBlendWithoutZWriteIndex;
    renderPass._lastPrimitiveUids = this._lastPrimitiveUids.concat();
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
    this.dy = func;
  }
  /**
   * Sets a function to be called after each render operation.
   * This can be used for custom cleanup logic after rendering completes.
   *
   * @param func - The function to call after rendering
   */
  setPostRenderFunction(func) {
    this.ey = func;
  }
  /**
   * Executes the pre-render function if one has been set.
   * This method is called internally by the rendering system.
   *
   * @internal
   */
  doPreRender() {
    if (this.dy != null) {
      this.dy();
    }
  }
  /**
   * Executes the post-render function if one has been set.
   * This method is called internally by the rendering system.
   *
   * @internal
   */
  doPostRender() {
    if (this.ey != null) {
      this.ey();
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
      this.by.push(sceneGraphComponent);
      const collectedSgComponents = flattenHierarchy(sceneGraphComponent, false);
      const collectedEntities = collectedSgComponents.map((sg) => sg.entity).filter((e) => e != null);
      const map = this.ej.concat(collectedEntities).reduce((map2, entity2) => {
        map2.set(entity2.entityUID, entity2);
        return map2;
      }, /* @__PURE__ */ new Map());
      this.ej = Array.from(map.values());
    }
    this.fy();
    this.Yx = [];
    this.ly();
  }
  /**
   * Recalculates and updates the mesh components collections.
   * This includes both the complete list and the optimized list based on rendering flags.
   *
   * @private
   */
  fy() {
    this.Zx = [];
    this._x = [];
    this.my();
  }
  /**
   * Gets the list of all entities in this render pass.
   * @returns An array of scene graph entities
   */
  get entities() {
    return this.ej;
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
    this.Zx = [];
    this._x = [];
    this.Yx = [];
    this.by = [];
    this.ej = [];
  }
  /**
   * Collects and organizes the top-level scene graph components.
   * This method traverses the hierarchy to find root-level components.
   *
   * @private
   */
  ly() {
    const goToTopLevel = (sg) => {
      if (sg.parent) {
        goToTopLevel(sg.parent);
      }
      return sg;
    };
    this.Yx = this.by.map((sg) => {
      return goToTopLevel(sg);
    });
    const set = new Set(this.Yx);
    this.Yx = Array.from(set);
  }
  /**
   * Collects mesh components from entities and creates optimized collections.
   * The optimized collection excludes components based on rendering flags.
   *
   * @private
   */
  my() {
    this.Zx = [];
    this._x = [];
    for (const entity of this.ej) {
      const meshComponent = entity.getComponentByComponentTID(WellKnownComponentTIDs.MeshComponentTID);
      if (meshComponent != null && meshComponent.mesh != null) {
        this.Zx.push(meshComponent);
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
        this._x.push(meshComponent);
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
    return this.Zx;
  }
  /**
   * Gets the optimized mesh components collection for rendering.
   * This collection is filtered based on the rendering flags for different primitive types.
   *
   * @returns An array of mesh components that should be rendered
   * @internal
   */
  get _optimizedMeshComponents() {
    return this._x;
  }
  /**
   * Gets all top-level scene graph components in this render pass.
   * These are the root components of the scene graph hierarchies.
   *
   * @returns An array of top-level scene graph components
   */
  get sceneTopLevelGraphComponents() {
    return this.Yx;
  }
  /**
   * Sets the target framebuffer for this render pass.
   * If multiple render passes share a framebuffer, they will render to the same target.
   * Setting a framebuffer automatically configures the viewport to match the framebuffer size.
   *
   * @param framebuffer - The framebuffer to render to, or undefined to render to the default framebuffer
   */
  setFramebuffer(framebuffer) {
    this.Wx = framebuffer;
    if (framebuffer != null) {
      this.setViewport(Vector4.fromCopyArray([0, 0, framebuffer.width, framebuffer.height]));
    } else {
      this.$x = void 0;
    }
  }
  /**
   * Sets the color attachment targets for rendering.
   * This specifies which color attachments of the framebuffer should be rendered to.
   *
   * @param indeces - Array of render buffer target enums, or undefined to use default targets
   */
  setRenderTargetColorAttachments(indeces) {
    this.gy = indeces;
  }
  /**
   * Gets the current render target color attachments.
   * @returns Array of render buffer target enums, or undefined if using defaults
   */
  getRenderTargetColorAttachments() {
    return this.gy;
  }
  /**
   * Gets the current framebuffer assigned to this render pass.
   * @returns The framebuffer, or undefined if rendering to the default framebuffer
   */
  getFramebuffer() {
    return this.Wx;
  }
  /**
   * Removes the current framebuffer assignment.
   * After calling this, the render pass will render to the default framebuffer.
   */
  removeFramebuffer() {
    this.Wx = void 0;
  }
  /**
   * Sets the viewport for this render pass.
   * The viewport defines the rectangular area of the framebuffer that will be rendered to.
   *
   * @param vec - A Vector4 containing (x, y, width, height) of the viewport
   */
  setViewport(vec) {
    if (this.$x != null) {
      this.$x.copyComponents(vec);
    } else {
      this.$x = MutableVector4.fromCopyArray([vec.x, vec.y, vec.z, vec.w]);
    }
  }
  /**
   * Gets the current viewport settings.
   * @returns A Vector4 containing (x, y, width, height) of the viewport, or undefined if not set
   */
  getViewport() {
    let viewport = this.$x;
    if (viewport != null) {
      viewport = _RenderPass.ky.copyComponents(viewport);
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
      this.hy = void 0;
      return;
    }
    this.hy = {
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
    return this.hy;
  }
  /**
   * Sets the resolve framebuffer for multisampling.
   * The resolve framebuffer is used as the destination when resolving multisampled content.
   *
   * @param framebuffer - The resolve framebuffer, or undefined to disable resolving
   */
  setResolveFramebuffer(framebuffer) {
    this.ay = framebuffer;
  }
  /**
   * Gets the current resolve framebuffer.
   * @returns The resolve framebuffer, or undefined if not set
   */
  getResolveFramebuffer() {
    return this.ay;
  }
  /**
   * Sets the secondary resolve framebuffer.
   * This can be used for additional resolve operations or multi-target resolving.
   *
   * @param framebuffer - The secondary resolve framebuffer, or undefined to disable
   */
  setResolveFramebuffer2(framebuffer) {
    this.Xx = framebuffer;
  }
  /**
   * Gets the current secondary resolve framebuffer.
   * @returns The secondary resolve framebuffer, or undefined if not set
   */
  getResolveFramebuffer2() {
    return this.Xx;
  }
  /**
   * Copies the main framebuffer content to both resolve framebuffers using WebGL.
   * This method handles the blit operations for multisampling resolve.
   *
   * @internal
   */
  _copyFramebufferToResolveFramebuffersWebGL() {
    this.jy(this.ay);
    this.jy(this.Xx);
  }
  /**
   * Internal helper method for copying framebuffer content to a resolve framebuffer.
   *
   * @param resolveFrameBuffer - The target resolve framebuffer
   * @private
   */
  jy(resolveFrameBuffer) {
    if (resolveFrameBuffer == null) {
      return;
    }
    const repo = this.c.webglResourceRepository;
    const webGLResourceFrameBuffer = repo.getWebGLResource(this.Wx.cgApiResourceUid);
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
      this.Wx.width,
      this.Wx.height,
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
    const source = (_a = this.ay) != null ? _a : this.Wx;
    if (source == null || this.Xx == null) {
      return;
    }
    const webGpuResourceRepository = this.c.webGpuResourceRepository;
    for (let i = 0; i < source.colorAttachments.length; i++) {
      if (source.colorAttachments[i] == null || this.Xx.colorAttachments[i] == null || !(source.colorAttachments[i]._textureResourceUid >= 0) || // A multisampled attachment cannot be copied (it needs a resolve target).
      ((_b = source.colorAttachments[i].sampleCount) != null ? _b : 1) > 1 || this.Xx.colorAttachments[i]._textureResourceUid === -1) {
        continue;
      }
      webGpuResourceRepository.copyTextureData(
        source.colorAttachments[i]._textureResourceUid,
        this.Xx.colorAttachments[i]._textureResourceUid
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
    this.cy.set(primitive.objectUID, new WeakRef(material));
  }
  /**
   * Sets a default material for all primitives in this render pass.
   * This material will be used for any primitive that doesn't have a specific
   * material override set via setMaterialForPrimitive().
   *
   * @param material - The default material to use for all primitives
   */
  setMaterial(material) {
    this.Pl = material;
  }
  /**
   * Gets the default material assigned to this render pass.
   * @returns The default material, or undefined if none is set
   */
  get material() {
    return this.Pl;
  }
  /**
   * Gets the specific material assigned to a primitive, if any.
   *
   * @param primitive - The primitive to get the material for
   * @returns The material assigned to the primitive, or undefined if none is set
   * @internal
   */
  _getMaterialOf(primitive) {
    var _a;
    return (_a = this.cy.get(primitive.objectUID)) == null ? void 0 : _a.deref();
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
    let material = this.cy.size !== 0 ? this._getMaterialOf(primitive) : void 0;
    if (material != null) {
    } else if (this.Pl != null) {
      material = this.Pl;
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
    return this.iy;
  }
};
/** @internal Temporary Vector4 for internal calculations */
_RenderPass.ky = MutableVector4.zero();
/** @internal Static counter for generating unique mesh UIDs */
_RenderPass.ql = -1;
var RenderPass = _RenderPass;
export {
  RenderPass
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vcmVuZGVyZXIvUmVuZGVyUGFzcy50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBFbnRpdHlVSUQsIFJlbmRlclBhc3NVSUQgfSBmcm9tICcuLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgdHlwZSB7IENhbWVyYUNvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvQ2FtZXJhL0NhbWVyYUNvbXBvbmVudCc7XG5pbXBvcnQgdHlwZSB7IE1lc2hDb21wb25lbnQgfSBmcm9tICcuLi9jb21wb25lbnRzL01lc2gvTWVzaENvbXBvbmVudCc7XG5pbXBvcnQgdHlwZSB7IFNjZW5lR3JhcGhDb21wb25lbnQgfSBmcm9tICcuLi9jb21wb25lbnRzL1NjZW5lR3JhcGgvU2NlbmVHcmFwaENvbXBvbmVudCc7XG5pbXBvcnQgeyBmbGF0dGVuSGllcmFyY2h5IH0gZnJvbSAnLi4vY29tcG9uZW50cy9TY2VuZUdyYXBoL1NjZW5lR3JhcGhPcHMnO1xuaW1wb3J0IHsgV2VsbEtub3duQ29tcG9uZW50VElEcyB9IGZyb20gJy4uL2NvbXBvbmVudHMvV2VsbEtub3duQ29tcG9uZW50VElEcyc7XG5pbXBvcnQgeyBSbk9iamVjdCB9IGZyb20gJy4uL2NvcmUvUm5PYmplY3QnO1xuaW1wb3J0IHsgUHJpbWl0aXZlTW9kZSwgdHlwZSBQcmltaXRpdmVNb2RlRW51bSB9IGZyb20gJy4uL2RlZmluaXRpb25zL1ByaW1pdGl2ZU1vZGUnO1xuaW1wb3J0IHR5cGUgeyBSZW5kZXJCdWZmZXJUYXJnZXRFbnVtIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvUmVuZGVyQnVmZmVyVGFyZ2V0JztcbmltcG9ydCB7IFByaW1pdGl2ZSB9IGZyb20gJy4uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgdHlwZSB7IElNZXNoRW50aXR5LCBJU2NlbmVHcmFwaEVudGl0eSB9IGZyb20gJy4uL2hlbHBlcnMvRW50aXR5SGVscGVyJztcbmltcG9ydCB0eXBlIHsgTWF0ZXJpYWwgfSBmcm9tICcuLi9tYXRlcmlhbHMvY29yZS9NYXRlcmlhbCc7XG5pbXBvcnQgdHlwZSB7IElWZWN0b3I0IH0gZnJvbSAnLi4vbWF0aC9JVmVjdG9yJztcbmltcG9ydCB7IE11dGFibGVWZWN0b3I0IH0gZnJvbSAnLi4vbWF0aC9NdXRhYmxlVmVjdG9yNCc7XG5pbXBvcnQgeyBWZWN0b3I0IH0gZnJvbSAnLi4vbWF0aC9WZWN0b3I0JztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgdHlwZSB7IEZyYW1lQnVmZmVyIH0gZnJvbSAnLi9GcmFtZUJ1ZmZlcic7XG5cbnR5cGUgUHJpbWl0aXZlUm5PYmplY3RVSUQgPSBudW1iZXI7XG5cbi8qKlxuICogQSBzY2lzc29yIHJlY3RhbmdsZSBpbiByZW5kZXItdGFyZ2V0IHBpeGVscy5cbiAqXG4gKiBUaGUgb3JpZ2luIGlzIHRoZSB0b3AtbGVmdCBjb3JuZXIgb2YgdGhlIHJlbmRlciB0YXJnZXQgKHRoZSBzYW1lIGNvbnZlbnRpb24gYXNcbiAqIFdlYkdQVSdzIGBzZXRTY2lzc29yUmVjdGApOyB0aGUgV2ViR0wgcGF0aCBjb252ZXJ0cyBpdCB0byB0aGUgYm90dG9tLWxlZnQgb3JpZ2luLlxuICovXG5leHBvcnQgdHlwZSBSZW5kZXJQYXNzU2Npc3NvclJlY3QgPSB7XG4gIHg6IG51bWJlcjtcbiAgeTogbnVtYmVyO1xuICB3aWR0aDogbnVtYmVyO1xuICBoZWlnaHQ6IG51bWJlcjtcbn07XG5cbi8qKlxuICogQSByZW5kZXIgcGFzcyByZXByZXNlbnRzIGEgY29sbGVjdGlvbiBvZiByZW5kZXJpbmcgcmVzb3VyY2VzIGFuZCBzZXR0aW5ncyB1c2VkIGluIHRoZSByZW5kZXJpbmcgcGlwZWxpbmUuXG4gKiBJdCBtYW5hZ2VzIGVudGl0aWVzLCBtYXRlcmlhbHMsIGZyYW1lYnVmZmVycywgYW5kIHZhcmlvdXMgcmVuZGVyaW5nIHN0YXRlcyB0byBjb250cm9sIGhvdyBvYmplY3RzIGFyZSByZW5kZXJlZC5cbiAqXG4gKiBAZXhhbXBsZVxuICogYGBgdHlwZXNjcmlwdFxuICogY29uc3QgcmVuZGVyUGFzcyA9IG5ldyBSZW5kZXJQYXNzKCk7XG4gKiByZW5kZXJQYXNzLmFkZEVudGl0aWVzKFtlbnRpdHkxLCBlbnRpdHkyXSk7XG4gKiByZW5kZXJQYXNzLnNldEZyYW1lYnVmZmVyKGZyYW1lYnVmZmVyKTtcbiAqIHJlbmRlclBhc3MudG9DbGVhckNvbG9yQnVmZmVyID0gdHJ1ZTtcbiAqIHJlbmRlclBhc3MuY2xlYXJDb2xvciA9IFZlY3RvcjQuZnJvbUNvcHlBcnJheShbMC4yLCAwLjMsIDAuNCwgMS4wXSk7XG4gKiBgYGBcbiAqL1xuZXhwb3J0IGNsYXNzIFJlbmRlclBhc3MgZXh0ZW5kcyBSbk9iamVjdCB7XG4gIHByaXZhdGUgcmVhZG9ubHkgX19lbmdpbmU6IEVuZ2luZTtcbiAgcHJpdmF0ZSByZWFkb25seSBfX3JlbmRlclBhc3NVSUQ6IFJlbmRlclBhc3NVSUQ7XG4gIHByaXZhdGUgX19lbnRpdGllczogKElNZXNoRW50aXR5IHwgSVNjZW5lR3JhcGhFbnRpdHkpW10gPSBbXTtcbiAgcHJpdmF0ZSBfX3NjZW5lR3JhcGhEaXJlY3RseUFkZGVkOiBTY2VuZUdyYXBoQ29tcG9uZW50W10gPSBbXTtcbiAgcHJpdmF0ZSBfX3RvcExldmVsU2NlbmVHcmFwaENvbXBvbmVudHM6IFNjZW5lR3JhcGhDb21wb25lbnRbXSA9IFtdO1xuICBwcml2YXRlIF9fbWVzaENvbXBvbmVudHM6IE1lc2hDb21wb25lbnRbXSA9IFtdO1xuICBwcml2YXRlIF9fb3B0aW1pemVkTWVzaENvbXBvbmVudHM6IE1lc2hDb21wb25lbnRbXSA9IFtdO1xuICBwcml2YXRlIF9fZnJhbWVCdWZmZXI/OiBGcmFtZUJ1ZmZlcjtcbiAgcHJpdmF0ZSBfX3Jlc29sdmVGcmFtZUJ1ZmZlcj86IEZyYW1lQnVmZmVyO1xuICBwcml2YXRlIF9fcmVzb2x2ZUZyYW1lQnVmZmVyMj86IEZyYW1lQnVmZmVyO1xuICBwcml2YXRlIF9fdmlld3BvcnQ/OiBNdXRhYmxlVmVjdG9yNDtcbiAgcHJpdmF0ZSBfX3NjaXNzb3JSZWN0PzogUmVuZGVyUGFzc1NjaXNzb3JSZWN0O1xuICBwcml2YXRlIF9fbWF0ZXJpYWw/OiBNYXRlcmlhbDtcbiAgcHJpdmF0ZSBfX3ByaW1pdGl2ZU1hdGVyaWFsOiBNYXA8UHJpbWl0aXZlUm5PYmplY3RVSUQsIFdlYWtSZWY8TWF0ZXJpYWw+PiA9IG5ldyBNYXAoKTtcblxuICAvLyBQdWJsaWMgUmVuZGVyUGFzcyBTZXR0aW5nc1xuICAvKiogV2hldGhlciB0byBjbGVhciB0aGUgY29sb3IgYnVmZmVyIGJlZm9yZSByZW5kZXJpbmcgKi9cbiAgcHVibGljIHRvQ2xlYXJDb2xvckJ1ZmZlciA9IGZhbHNlO1xuICAvKiogV2hldGhlciB0byBjbGVhciB0aGUgZGVwdGggYnVmZmVyIGJlZm9yZSByZW5kZXJpbmcgKi9cbiAgcHVibGljIHRvQ2xlYXJEZXB0aEJ1ZmZlciA9IHRydWU7XG4gIC8qKiBXaGV0aGVyIHRvIGNsZWFyIHRoZSBzdGVuY2lsIGJ1ZmZlciBiZWZvcmUgcmVuZGVyaW5nICovXG4gIHB1YmxpYyB0b0NsZWFyU3RlbmNpbEJ1ZmZlciA9IGZhbHNlO1xuICAvKiogV2hldGhlciB0byBlbmFibGUgZGVwdGggdGVzdGluZyBkdXJpbmcgcmVuZGVyaW5nICovXG4gIHB1YmxpYyBpc0RlcHRoVGVzdCA9IHRydWU7XG5cbiAgLyoqXG4gICAqIERlcHRoIHdyaXRlIG1hc2sgZm9yIHByaW1pdGl2ZXMgZHJhd2luZy5cbiAgICogV2hlbiBmYWxzZSwgZGVwdGggdmFsdWVzIGFyZSBub3Qgd3JpdHRlbiB0byB0aGUgZGVwdGggYnVmZmVyLCBidXQgZGVwdGggY2xlYXIgaXMgc3RpbGwgcGVyZm9ybWVkLlxuICAgKi9cbiAgcHVibGljIGRlcHRoV3JpdGVNYXNrID0gdHJ1ZTtcblxuICAvKiogVGhlIGNvbG9yIHZhbHVlIHVzZWQgdG8gY2xlYXIgdGhlIGNvbG9yIGJ1ZmZlciAoUkdCQSBmb3JtYXQpICovXG4gIHB1YmxpYyBjbGVhckNvbG9yID0gVmVjdG9yNC5mcm9tQ29weUFycmF5KFsxLCAxLCAxLCAxXSk7XG4gIC8qKiBUaGUgZGVwdGggdmFsdWUgdXNlZCB0byBjbGVhciB0aGUgZGVwdGggYnVmZmVyICh0eXBpY2FsbHkgMS4wIGZvciBmYXIgcGxhbmUpICovXG4gIHB1YmxpYyBjbGVhckRlcHRoID0gMTtcbiAgLyoqIFRoZSBzdGVuY2lsIHZhbHVlIHVzZWQgdG8gY2xlYXIgdGhlIHN0ZW5jaWwgYnVmZmVyICovXG4gIHB1YmxpYyBjbGVhclN0ZW5jaWwgPSAwO1xuICAvKiogVGhlIGNhbWVyYSBjb21wb25lbnQgdXNlZCBmb3IgcmVuZGVyaW5nIHRoaXMgcGFzcyAqL1xuICBwdWJsaWMgY2FtZXJhQ29tcG9uZW50PzogQ2FtZXJhQ29tcG9uZW50O1xuXG4gIC8qKlxuICAgKiBJZiB0aGlzIHZhbHVlIGlzIGdyZWF0ZXIgdGhhbiAxLCBidWZmZXItbGVzcyByZW5kZXJpbmcgaXMgcGVyZm9ybWVkIHdpdGggdGhlIHNwZWNpZmllZCBudW1iZXIgb2YgdmVydGljZXMuXG4gICAqIEluIHRoaXMgY2FzZSwgcmVnaXN0ZXJlZCBlbnRpdGllcyBhcmUgaWdub3JlZCBhbmQgbm90IHJlbmRlcmVkLlxuICAgKi9cbiAgcHVibGljIF9kcmF3VmVydGV4TnVtYmVyRm9yQnVmZmVyTGVzc1JlbmRlcmluZyA9IDA7XG4gIC8qKiBUaGUgcHJpbWl0aXZlIG1vZGUgdXNlZCBmb3IgYnVmZmVyLWxlc3MgcmVuZGVyaW5nICovXG4gIHB1YmxpYyBfcHJpbWl0aXZlTW9kZUZvckJ1ZmZlckxlc3NSZW5kZXJpbmcgPSBQcmltaXRpdmVNb2RlLlRyaWFuZ2xlcztcbiAgLyoqIEEgZHVtbXkgcHJpbWl0aXZlIHVzZWQgZm9yIGJ1ZmZlci1sZXNzIHJlbmRlcmluZyAqL1xuICBwdWJsaWMgX2R1bW15UHJpbWl0aXZlRm9yQnVmZmVyTGVzc1JlbmRlcmluZzogUHJpbWl0aXZlO1xuXG4gIC8vIFZSXG4gIC8qKiBXaGV0aGVyIFZSIHJlbmRlcmluZyBpcyBlbmFibGVkIGZvciB0aGlzIHJlbmRlciBwYXNzICovXG4gIHB1YmxpYyBpc1ZyUmVuZGVyaW5nID0gdHJ1ZTtcbiAgLyoqIFdoZXRoZXIgdGhpcyByZW5kZXIgcGFzcyBvdXRwdXRzIGZvciBWUiBkaXNwbGF5ICovXG4gIHB1YmxpYyBpc091dHB1dEZvclZyID0gZmFsc2U7XG5cbiAgLy8gSW50ZXJuYWwgdXNlXG4gIC8qKiBAaW50ZXJuYWwgTGFzdCBpbmRleCBvZiBvcGFxdWUgcHJpbWl0aXZlcyBpbiB0aGUgcmVuZGVyIHF1ZXVlICovXG4gIHB1YmxpYyBfbGFzdE9wYXF1ZUluZGV4ID0gLTE7XG4gIC8qKiBAaW50ZXJuYWwgTGFzdCBpbmRleCBvZiB0cmFuc2x1Y2VudCBwcmltaXRpdmVzIGluIHRoZSByZW5kZXIgcXVldWUgKi9cbiAgcHVibGljIF9sYXN0VHJhbnNsdWNlbnRJbmRleCA9IC0xO1xuICAvKiogQGludGVybmFsIExhc3QgaW5kZXggb2YgYmxlbmQgd2l0aCBaLXdyaXRlIHByaW1pdGl2ZXMgaW4gdGhlIHJlbmRlciBxdWV1ZSAqL1xuICBwdWJsaWMgX2xhc3RCbGVuZFdpdGhaV3JpdGVJbmRleCA9IC0xO1xuICAvKiogQGludGVybmFsIExhc3QgaW5kZXggb2YgYmxlbmQgd2l0aG91dCBaLXdyaXRlIHByaW1pdGl2ZXMgaW4gdGhlIHJlbmRlciBxdWV1ZSAqL1xuICBwdWJsaWMgX2xhc3RCbGVuZFdpdGhvdXRaV3JpdGVJbmRleCA9IC0xO1xuICAvKiogQGludGVybmFsIEFycmF5IG9mIGxhc3QgcHJpbWl0aXZlIFVJRHMgZm9yIG9wdGltaXphdGlvbiAqL1xuICBwdWJsaWMgX2xhc3RQcmltaXRpdmVVaWRzOiBudW1iZXJbXSA9IFtdO1xuICAvKipcbiAgICogQGludGVybmFsIFByaW1pdGl2ZXMgaW4gdGhlIHNhbWUgb3JkZXIgYXMgYF9sYXN0UHJpbWl0aXZlVWlkc2AsIHNvIHRoZSByZW5kZXIgc3RyYXRlZ3kgY2FuXG4gICAqIGF2b2lkIGEgcGVyLXByaW1pdGl2ZSByZXBvc2l0b3J5IGxvb2t1cC4gVmFsaWQgb25seSB3aGlsZSBgX2xhc3RQcmltaXRpdmVVaWRzYCBpcyB0aGUgYXJyYXlcbiAgICogdGhlIHN0cmF0ZWd5IHdhcyBjYWxsZWQgd2l0aC5cbiAgICovXG4gIHB1YmxpYyBfbGFzdFByaW1pdGl2ZXM6IFByaW1pdGl2ZVtdIHwgbnVsbCA9IG51bGw7XG4gIC8qKiBAaW50ZXJuYWwgTGFzdCB0cmFuc2Zvcm0gY29tcG9uZW50cyB1cGRhdGUgY291bnQgZm9yIGNoYW5nZSBkZXRlY3Rpb24gKi9cbiAgcHVibGljIF9sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gIC8qKiBAaW50ZXJuYWwgTGFzdCBjYW1lcmEgY29udHJvbGxlciBjb21wb25lbnRzIHVwZGF0ZSBjb3VudCBmb3IgY2hhbmdlIGRldGVjdGlvbiAqL1xuICBwdWJsaWMgX2xhc3RDYW1lcmFDb250cm9sbGVyQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gIC8qKiBAaW50ZXJuYWwgTGFzdCBzY2VuZSBncmFwaCBjb21wb25lbnRzIHVwZGF0ZSBjb3VudCBmb3IgY2hhbmdlIGRldGVjdGlvbiAqL1xuICBwdWJsaWMgX2xhc3RTY2VuZUdyYXBoQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gLTE7XG4gIC8qKiBAaW50ZXJuYWwgTGFzdCBtdWx0aS1kcmF3IGdyb3VwIHZlcnNpb24gZm9yIGNoYW5nZSBkZXRlY3Rpb24gKi9cbiAgcHVibGljIF9sYXN0TXVsdGlEcmF3R3JvdXBWZXJzaW9uID0gLTE7XG4gIC8qKiBAaW50ZXJuYWwgV2hldGhlciBzb21ldGhpbmcgd2FzIHJlbmRlcmVkIGluIHRoZSBwcmV2aW91cyBmcmFtZSAqL1xuICBwdWJsaWMgX3JlbmRlcmVkU29tZXRoaW5nQmVmb3JlID0gdHJ1ZTtcbiAgLyoqIEBpbnRlcm5hbCBXaGV0aGVyIHRoZSBzb3J0IHJlbmRlciByZXN1bHQgaGFzIGNoYW5nZWQgKi9cbiAgcHVibGljIF9pc0NoYW5nZWRTb3J0UmVuZGVyUmVzdWx0ID0gZmFsc2U7XG5cbiAgLyoqIFdoZXRoZXIgdG8gcmVuZGVyIG9wYXF1ZSBwcmltaXRpdmVzIGNvbnRhaW5lZCBpbiB0aGlzIHJlbmRlciBwYXNzICovXG4gIHB1YmxpYyBfdG9SZW5kZXJPcGFxdWVQcmltaXRpdmVzID0gdHJ1ZTtcblxuICAvKiogV2hldGhlciB0byByZW5kZXIgdHJhbnNsdWNlbnQgcHJpbWl0aXZlcyBjb250YWluZWQgaW4gdGhpcyByZW5kZXIgcGFzcyAqL1xuICBwdWJsaWMgX3RvUmVuZGVyVHJhbnNsdWNlbnRQcmltaXRpdmVzID0gdHJ1ZTtcblxuICAvKiogV2hldGhlciB0byByZW5kZXIgYmxlbmQgd2l0aCBaLXdyaXRlIHByaW1pdGl2ZXMgY29udGFpbmVkIGluIHRoaXMgcmVuZGVyIHBhc3MgKi9cbiAgcHVibGljIF90b1JlbmRlckJsZW5kV2l0aFpXcml0ZVByaW1pdGl2ZXMgPSB0cnVlO1xuXG4gIC8qKiBXaGV0aGVyIHRvIHJlbmRlciBibGVuZCB3aXRob3V0IFotd3JpdGUgcHJpbWl0aXZlcyBjb250YWluZWQgaW4gdGhpcyByZW5kZXIgcGFzcyAqL1xuICBwdWJsaWMgX3RvUmVuZGVyQmxlbmRXaXRob3V0WldyaXRlUHJpbWl0aXZlcyA9IHRydWU7XG5cbiAgLyoqIFdoZXRoZXIgdG8gcmVuZGVyIEVmZmVrc2VlciBlZmZlY3RzIGluIHRoaXMgcmVuZGVyIHBhc3MgKi9cbiAgcHVibGljIHRvUmVuZGVyRWZmZWtzZWVyRWZmZWN0cyA9IGZhbHNlO1xuICAvKiogQGludGVybmFsIENvbG9yIGF0dGFjaG1lbnQgdGFyZ2V0cyBmb3IgcmVuZGVyaW5nICovXG4gIHB1YmxpYyBfX3JlbmRlclRhcmdldENvbG9yQXR0YWNobWVudHM/OiBSZW5kZXJCdWZmZXJUYXJnZXRFbnVtW107XG4gIC8qKiBAaW50ZXJuYWwgRnVuY3Rpb24gY2FsbGVkIGJlZm9yZSBlYWNoIHJlbmRlciBvcGVyYXRpb24gKi9cbiAgcHJpdmF0ZSBfX3ByZUVhY2hSZW5kZXJGdW5jPzogKCkgPT4gdm9pZDtcbiAgLyoqIEBpbnRlcm5hbCBGdW5jdGlvbiBjYWxsZWQgYWZ0ZXIgZWFjaCByZW5kZXIgb3BlcmF0aW9uICovXG4gIHByaXZhdGUgX19wb3N0RWFjaFJlbmRlckZ1bmM/OiAoKSA9PiB2b2lkO1xuICAvKiogQGludGVybmFsIFRlbXBvcmFyeSBWZWN0b3I0IGZvciBpbnRlcm5hbCBjYWxjdWxhdGlvbnMgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX190bXBfVmVjdG9yNF8wID0gTXV0YWJsZVZlY3RvcjQuemVybygpO1xuXG4gIC8qKiBAaW50ZXJuYWwgU3RhdGljIGNvdW50ZXIgZm9yIGdlbmVyYXRpbmcgdW5pcXVlIG1lc2ggVUlEcyAqL1xuICBwdWJsaWMgc3RhdGljIF9fbWVzaF91aWRfY291bnQgPSAtMTtcblxuICAvKipcbiAgICogQ3JlYXRlcyBhIG5ldyBSZW5kZXJQYXNzIGluc3RhbmNlLlxuICAgKiBBdXRvbWF0aWNhbGx5IGFzc2lnbnMgYSB1bmlxdWUgcmVuZGVyIHBhc3MgVUlELlxuICAgKi9cbiAgY29uc3RydWN0b3IoZW5naW5lOiBFbmdpbmUpIHtcbiAgICBzdXBlcigpO1xuICAgIHRoaXMuX19lbmdpbmUgPSBlbmdpbmU7XG4gICAgdGhpcy5fZHVtbXlQcmltaXRpdmVGb3JCdWZmZXJMZXNzUmVuZGVyaW5nID0gbmV3IFByaW1pdGl2ZShlbmdpbmUpO1xuICAgIHRoaXMuX19yZW5kZXJQYXNzVUlEID0gKytSZW5kZXJQYXNzLl9fbWVzaF91aWRfY291bnQ7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB3aGV0aGVyIHRvIHJlbmRlciBvcGFxdWUgcHJpbWl0aXZlcyBpbiB0aGlzIHJlbmRlciBwYXNzLlxuICAgKiBAcGFyYW0gdG9SZW5kZXIgLSBUcnVlIHRvIHJlbmRlciBvcGFxdWUgcHJpbWl0aXZlcywgZmFsc2UgdG8gc2tpcCB0aGVtXG4gICAqL1xuICBzZXRUb1JlbmRlck9wYXF1ZVByaW1pdGl2ZXModG9SZW5kZXI6IGJvb2xlYW4pIHtcbiAgICB0aGlzLl90b1JlbmRlck9wYXF1ZVByaW1pdGl2ZXMgPSB0b1JlbmRlcjtcbiAgICB0aGlzLl9fY2FsY01lc2hDb21wb25lbnRzKCk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB3aGV0aGVyIHRvIHJlbmRlciBibGVuZCB3aXRob3V0IFotd3JpdGUgcHJpbWl0aXZlcyBpbiB0aGlzIHJlbmRlciBwYXNzLlxuICAgKiBAcGFyYW0gdG9SZW5kZXIgLSBUcnVlIHRvIHJlbmRlciBibGVuZCB3aXRob3V0IFotd3JpdGUgcHJpbWl0aXZlcywgZmFsc2UgdG8gc2tpcCB0aGVtXG4gICAqL1xuICBzZXRUb1JlbmRlckJsZW5kV2l0aG91dFpXcml0ZVByaW1pdGl2ZXModG9SZW5kZXI6IGJvb2xlYW4pIHtcbiAgICB0aGlzLl90b1JlbmRlckJsZW5kV2l0aG91dFpXcml0ZVByaW1pdGl2ZXMgPSB0b1JlbmRlcjtcbiAgICB0aGlzLl9fY2FsY01lc2hDb21wb25lbnRzKCk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB3aGV0aGVyIHRvIHJlbmRlciBibGVuZCB3aXRoIFotd3JpdGUgcHJpbWl0aXZlcyBpbiB0aGlzIHJlbmRlciBwYXNzLlxuICAgKiBAcGFyYW0gdG9SZW5kZXIgLSBUcnVlIHRvIHJlbmRlciBibGVuZCB3aXRoIFotd3JpdGUgcHJpbWl0aXZlcywgZmFsc2UgdG8gc2tpcCB0aGVtXG4gICAqL1xuICBzZXRUb1JlbmRlckJsZW5kV2l0aFpXcml0ZVByaW1pdGl2ZXModG9SZW5kZXI6IGJvb2xlYW4pIHtcbiAgICB0aGlzLl90b1JlbmRlckJsZW5kV2l0aFpXcml0ZVByaW1pdGl2ZXMgPSB0b1JlbmRlcjtcbiAgICB0aGlzLl9fY2FsY01lc2hDb21wb25lbnRzKCk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB3aGV0aGVyIHRvIHJlbmRlciB0cmFuc2x1Y2VudCBwcmltaXRpdmVzIGluIHRoaXMgcmVuZGVyIHBhc3MuXG4gICAqIEBwYXJhbSB0b1JlbmRlciAtIFRydWUgdG8gcmVuZGVyIHRyYW5zbHVjZW50IHByaW1pdGl2ZXMsIGZhbHNlIHRvIHNraXAgdGhlbVxuICAgKi9cbiAgc2V0VG9SZW5kZXJUcmFuc2x1Y2VudFByaW1pdGl2ZXModG9SZW5kZXI6IGJvb2xlYW4pIHtcbiAgICB0aGlzLl90b1JlbmRlclRyYW5zbHVjZW50UHJpbWl0aXZlcyA9IHRvUmVuZGVyO1xuICAgIHRoaXMuX19jYWxjTWVzaENvbXBvbmVudHMoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhpcyByZW5kZXIgcGFzcyBpcyBpbiBidWZmZXItbGVzcyByZW5kZXJpbmcgbW9kZS5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiBidWZmZXItbGVzcyByZW5kZXJpbmcgaXMgZW5hYmxlZCAodmVydGV4IGNvdW50ID4gMClcbiAgICovXG4gIGlzQnVmZmVyTGVzc1JlbmRlcmluZ01vZGUoKSB7XG4gICAgcmV0dXJuIHRoaXMuX2RyYXdWZXJ0ZXhOdW1iZXJGb3JCdWZmZXJMZXNzUmVuZGVyaW5nID4gMDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb25maWd1cmVzIHRoaXMgcmVuZGVyIHBhc3MgZm9yIGJ1ZmZlci1sZXNzIHJlbmRlcmluZyBtb2RlLlxuICAgKiBJbiBidWZmZXItbGVzcyByZW5kZXJpbmcsIHZlcnRpY2VzIGFyZSBnZW5lcmF0ZWQgcHJvY2VkdXJhbGx5IHdpdGhvdXQgdmVydGV4IGJ1ZmZlcnMuXG4gICAqIFRoaXMgaXMgdXNlZnVsIGZvciBmdWxsLXNjcmVlbiBlZmZlY3RzIG9yIHByb2NlZHVyYWwgZ2VvbWV0cnkuXG4gICAqIFdoZW4gZW5hYmxlZCwgcmVnaXN0ZXJlZCBlbnRpdGllcyBhcmUgaWdub3JlZCBhbmQgbm90IHJlbmRlcmVkLlxuICAgKlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlTW9kZSAtIFRoZSBwcmltaXRpdmUgbW9kZSB0byB1c2UgZm9yIHJlbmRlcmluZ1xuICAgKiBAcGFyYW0gZHJhd1ZlcnRleE51bWJlcldpdGhvdXRFbnRpdGllcyAtIE51bWJlciBvZiB2ZXJ0aWNlcyB0byBnZW5lcmF0ZSBhbmQgcmVuZGVyXG4gICAqIEBwYXJhbSBtYXRlcmlhbCAtIFRoZSBtYXRlcmlhbCB0byB1c2UgZm9yIHJlbmRlcmluZ1xuICAgKi9cbiAgc2V0QnVmZmVyTGVzc1JlbmRlcmluZyhcbiAgICBwcmltaXRpdmVNb2RlOiBQcmltaXRpdmVNb2RlRW51bSxcbiAgICBkcmF3VmVydGV4TnVtYmVyV2l0aG91dEVudGl0aWVzOiBudW1iZXIsXG4gICAgbWF0ZXJpYWw6IE1hdGVyaWFsXG4gICkge1xuICAgIHRoaXMuX3ByaW1pdGl2ZU1vZGVGb3JCdWZmZXJMZXNzUmVuZGVyaW5nID0gcHJpbWl0aXZlTW9kZTtcbiAgICB0aGlzLl9kcmF3VmVydGV4TnVtYmVyRm9yQnVmZmVyTGVzc1JlbmRlcmluZyA9IGRyYXdWZXJ0ZXhOdW1iZXJXaXRob3V0RW50aXRpZXM7XG4gICAgdGhpcy5fX21hdGVyaWFsID0gbWF0ZXJpYWw7XG5cbiAgICAvLyBFbnN1cmUgdGhpcyByZW5kZXIgcGFzcyBpcyBwcm9jZXNzZWQgb24gdGhlIG5leHQgZnJhbWVcbiAgICAvLyBUaGlzIGlzIG5lY2Vzc2FyeSBiZWNhdXNlIHRoZSByZW5kZXIgcGFzcyBtYXkgaGF2ZSBiZWVuIHNraXBwZWQgcHJldmlvdXNseVxuICAgIC8vIHdoZW4gaXQgaGFkIG5vIG1hdGVyaWFsIG9yIHByaW1pdGl2ZXMgdG8gcmVuZGVyXG4gICAgdGhpcy5fcmVuZGVyZWRTb21ldGhpbmdCZWZvcmUgPSB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIENvbmZpZ3VyZXMgdGhpcyByZW5kZXIgcGFzcyBmb3IgZnVsbC1zY3JlZW4gYnVmZmVyLWxlc3MgcmVuZGVyaW5nLlxuICAgKiBUaGlzIGlzIGEgY29udmVuaWVuY2UgbWV0aG9kIHRoYXQgc2V0cyB1cCB0cmlhbmdsZS1iYXNlZCBmdWxsLXNjcmVlbiByZW5kZXJpbmdcbiAgICogd2l0aCAzIHZlcnRpY2VzLCBjb21tb25seSB1c2VkIGZvciBwb3N0LXByb2Nlc3NpbmcgZWZmZWN0cy5cbiAgICpcbiAgICogQHBhcmFtIG1hdGVyaWFsIC0gVGhlIG1hdGVyaWFsIHRvIHVzZSBmb3IgZnVsbC1zY3JlZW4gcmVuZGVyaW5nXG4gICAqL1xuICBzZXRCdWZmZXJMZXNzRnVsbFNjcmVlblJlbmRlcmluZyhtYXRlcmlhbDogTWF0ZXJpYWwpIHtcbiAgICB0aGlzLl9wcmltaXRpdmVNb2RlRm9yQnVmZmVyTGVzc1JlbmRlcmluZyA9IFByaW1pdGl2ZU1vZGUuVHJpYW5nbGVzO1xuICAgIHRoaXMuX2RyYXdWZXJ0ZXhOdW1iZXJGb3JCdWZmZXJMZXNzUmVuZGVyaW5nID0gMztcbiAgICB0aGlzLl9fbWF0ZXJpYWwgPSBtYXRlcmlhbDtcblxuICAgIC8vIEVuc3VyZSB0aGlzIHJlbmRlciBwYXNzIGlzIHByb2Nlc3NlZCBvbiB0aGUgbmV4dCBmcmFtZVxuICAgIC8vIFRoaXMgaXMgbmVjZXNzYXJ5IGJlY2F1c2UgdGhlIHJlbmRlciBwYXNzIG1heSBoYXZlIGJlZW4gc2tpcHBlZCBwcmV2aW91c2x5XG4gICAgLy8gd2hlbiBpdCBoYWQgbm8gbWF0ZXJpYWwgb3IgcHJpbWl0aXZlcyB0byByZW5kZXJcbiAgICB0aGlzLl9yZW5kZXJlZFNvbWV0aGluZ0JlZm9yZSA9IHRydWU7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIGRlZXAgY2xvbmUgb2YgdGhpcyByZW5kZXIgcGFzcy5cbiAgICogQWxsIHByb3BlcnRpZXMgYW5kIGNvbGxlY3Rpb25zIGFyZSBjb3BpZWQsIGNyZWF0aW5nIGFuIGluZGVwZW5kZW50IGluc3RhbmNlLlxuICAgKlxuICAgKiBAcmV0dXJucyBBIG5ldyBSZW5kZXJQYXNzIGluc3RhbmNlIHRoYXQgaXMgYSBjb3B5IG9mIHRoaXMgb25lXG4gICAqL1xuICBjbG9uZSgpIHtcbiAgICBjb25zdCByZW5kZXJQYXNzID0gbmV3IFJlbmRlclBhc3ModGhpcy5fX2VuZ2luZSk7XG4gICAgcmVuZGVyUGFzcy50cnlUb1NldFVuaXF1ZU5hbWUoYCR7dGhpcy51bmlxdWVOYW1lfV9jbG9uZWRgLCB0cnVlKTtcbiAgICByZW5kZXJQYXNzLl9fZW50aXRpZXMgPSB0aGlzLl9fZW50aXRpZXMuY29uY2F0KCk7XG4gICAgcmVuZGVyUGFzcy5fX3NjZW5lR3JhcGhEaXJlY3RseUFkZGVkID0gdGhpcy5fX3NjZW5lR3JhcGhEaXJlY3RseUFkZGVkLmNvbmNhdCgpO1xuICAgIHJlbmRlclBhc3MuX190b3BMZXZlbFNjZW5lR3JhcGhDb21wb25lbnRzID0gdGhpcy5fX3RvcExldmVsU2NlbmVHcmFwaENvbXBvbmVudHMuY29uY2F0KCk7XG4gICAgcmVuZGVyUGFzcy5fX21lc2hDb21wb25lbnRzID0gdGhpcy5fX21lc2hDb21wb25lbnRzLmNvbmNhdCgpO1xuICAgIHJlbmRlclBhc3MuX19vcHRpbWl6ZWRNZXNoQ29tcG9uZW50cyA9IHRoaXMuX19vcHRpbWl6ZWRNZXNoQ29tcG9uZW50cy5jb25jYXQoKTtcbiAgICByZW5kZXJQYXNzLl9fZnJhbWVCdWZmZXIgPSB0aGlzLl9fZnJhbWVCdWZmZXI7XG4gICAgcmVuZGVyUGFzcy5fX3Jlc29sdmVGcmFtZUJ1ZmZlciA9IHRoaXMuX19yZXNvbHZlRnJhbWVCdWZmZXI7XG4gICAgcmVuZGVyUGFzcy5fX3Jlc29sdmVGcmFtZUJ1ZmZlcjIgPSB0aGlzLl9fcmVzb2x2ZUZyYW1lQnVmZmVyMjtcbiAgICByZW5kZXJQYXNzLl9fdmlld3BvcnQgPSB0aGlzLl9fdmlld3BvcnQ/LmNsb25lKCk7XG4gICAgcmVuZGVyUGFzcy50b0NsZWFyQ29sb3JCdWZmZXIgPSB0aGlzLnRvQ2xlYXJDb2xvckJ1ZmZlcjtcbiAgICByZW5kZXJQYXNzLnRvQ2xlYXJEZXB0aEJ1ZmZlciA9IHRoaXMudG9DbGVhckRlcHRoQnVmZmVyO1xuICAgIHJlbmRlclBhc3MudG9DbGVhclN0ZW5jaWxCdWZmZXIgPSB0aGlzLnRvQ2xlYXJTdGVuY2lsQnVmZmVyO1xuICAgIHJlbmRlclBhc3MuaXNEZXB0aFRlc3QgPSB0aGlzLmlzRGVwdGhUZXN0O1xuICAgIHJlbmRlclBhc3MuY2xlYXJDb2xvciA9IHRoaXMuY2xlYXJDb2xvci5jbG9uZSgpO1xuICAgIHJlbmRlclBhc3MuY2xlYXJEZXB0aCA9IHRoaXMuY2xlYXJEZXB0aDtcbiAgICByZW5kZXJQYXNzLmNsZWFyU3RlbmNpbCA9IHRoaXMuY2xlYXJTdGVuY2lsO1xuICAgIHJlbmRlclBhc3MuY2FtZXJhQ29tcG9uZW50ID0gdGhpcy5jYW1lcmFDb21wb25lbnQ7XG4gICAgcmVuZGVyUGFzcy5fX21hdGVyaWFsID0gdGhpcy5fX21hdGVyaWFsO1xuICAgIHJlbmRlclBhc3MuX19wcmltaXRpdmVNYXRlcmlhbCA9IG5ldyBNYXAodGhpcy5fX3ByaW1pdGl2ZU1hdGVyaWFsKTtcbiAgICByZW5kZXJQYXNzLmlzVnJSZW5kZXJpbmcgPSB0aGlzLmlzVnJSZW5kZXJpbmc7XG4gICAgcmVuZGVyUGFzcy5pc091dHB1dEZvclZyID0gdGhpcy5pc091dHB1dEZvclZyO1xuICAgIHJlbmRlclBhc3MuX3RvUmVuZGVyT3BhcXVlUHJpbWl0aXZlcyA9IHRoaXMuX3RvUmVuZGVyT3BhcXVlUHJpbWl0aXZlcztcbiAgICByZW5kZXJQYXNzLl90b1JlbmRlclRyYW5zbHVjZW50UHJpbWl0aXZlcyA9IHRoaXMuX3RvUmVuZGVyVHJhbnNsdWNlbnRQcmltaXRpdmVzO1xuICAgIHJlbmRlclBhc3MuX3RvUmVuZGVyQmxlbmRXaXRob3V0WldyaXRlUHJpbWl0aXZlcyA9IHRoaXMuX3RvUmVuZGVyQmxlbmRXaXRob3V0WldyaXRlUHJpbWl0aXZlcztcbiAgICByZW5kZXJQYXNzLl9fcHJlRWFjaFJlbmRlckZ1bmMgPSB0aGlzLl9fcHJlRWFjaFJlbmRlckZ1bmM7XG4gICAgcmVuZGVyUGFzcy5fX3Bvc3RFYWNoUmVuZGVyRnVuYyA9IHRoaXMuX19wb3N0RWFjaFJlbmRlckZ1bmM7XG4gICAgcmVuZGVyUGFzcy5fX3JlbmRlclRhcmdldENvbG9yQXR0YWNobWVudHMgPSB0aGlzLl9fcmVuZGVyVGFyZ2V0Q29sb3JBdHRhY2htZW50cz8uY29uY2F0KCk7XG4gICAgcmVuZGVyUGFzcy5fbGFzdE9wYXF1ZUluZGV4ID0gdGhpcy5fbGFzdE9wYXF1ZUluZGV4O1xuICAgIHJlbmRlclBhc3MuX2xhc3RUcmFuc2x1Y2VudEluZGV4ID0gdGhpcy5fbGFzdFRyYW5zbHVjZW50SW5kZXg7XG4gICAgcmVuZGVyUGFzcy5fbGFzdEJsZW5kV2l0aFpXcml0ZUluZGV4ID0gdGhpcy5fbGFzdEJsZW5kV2l0aFpXcml0ZUluZGV4O1xuICAgIHJlbmRlclBhc3MuX2xhc3RCbGVuZFdpdGhvdXRaV3JpdGVJbmRleCA9IHRoaXMuX2xhc3RCbGVuZFdpdGhvdXRaV3JpdGVJbmRleDtcbiAgICByZW5kZXJQYXNzLl9sYXN0UHJpbWl0aXZlVWlkcyA9IHRoaXMuX2xhc3RQcmltaXRpdmVVaWRzLmNvbmNhdCgpO1xuICAgIHJlbmRlclBhc3MuX2xhc3RUcmFuc2Zvcm1Db21wb25lbnRzVXBkYXRlQ291bnQgPSB0aGlzLl9sYXN0VHJhbnNmb3JtQ29tcG9uZW50c1VwZGF0ZUNvdW50O1xuICAgIHJlbmRlclBhc3MuX2xhc3RDYW1lcmFDb250cm9sbGVyQ29tcG9uZW50c1VwZGF0ZUNvdW50ID0gdGhpcy5fbGFzdENhbWVyYUNvbnRyb2xsZXJDb21wb25lbnRzVXBkYXRlQ291bnQ7XG4gICAgcmVuZGVyUGFzcy5fbGFzdFNjZW5lR3JhcGhDb21wb25lbnRzVXBkYXRlQ291bnQgPSB0aGlzLl9sYXN0U2NlbmVHcmFwaENvbXBvbmVudHNVcGRhdGVDb3VudDtcbiAgICByZW5kZXJQYXNzLl9yZW5kZXJlZFNvbWV0aGluZ0JlZm9yZSA9IHRoaXMuX3JlbmRlcmVkU29tZXRoaW5nQmVmb3JlO1xuICAgIHJlbmRlclBhc3MuX2lzQ2hhbmdlZFNvcnRSZW5kZXJSZXN1bHQgPSB0aGlzLl9pc0NoYW5nZWRTb3J0UmVuZGVyUmVzdWx0O1xuXG4gICAgcmV0dXJuIHJlbmRlclBhc3M7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyBhIGZ1bmN0aW9uIHRvIGJlIGNhbGxlZCBiZWZvcmUgZWFjaCByZW5kZXIgb3BlcmF0aW9uLlxuICAgKiBUaGlzIGNhbiBiZSB1c2VkIGZvciBjdXN0b20gc2V0dXAgbG9naWMgYmVmb3JlIHJlbmRlcmluZyBiZWdpbnMuXG4gICAqXG4gICAqIEBwYXJhbSBmdW5jIC0gVGhlIGZ1bmN0aW9uIHRvIGNhbGwgYmVmb3JlIHJlbmRlcmluZ1xuICAgKi9cbiAgc2V0UHJlUmVuZGVyRnVuY3Rpb24oZnVuYzogKCkgPT4gdm9pZCkge1xuICAgIHRoaXMuX19wcmVFYWNoUmVuZGVyRnVuYyA9IGZ1bmM7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyBhIGZ1bmN0aW9uIHRvIGJlIGNhbGxlZCBhZnRlciBlYWNoIHJlbmRlciBvcGVyYXRpb24uXG4gICAqIFRoaXMgY2FuIGJlIHVzZWQgZm9yIGN1c3RvbSBjbGVhbnVwIGxvZ2ljIGFmdGVyIHJlbmRlcmluZyBjb21wbGV0ZXMuXG4gICAqXG4gICAqIEBwYXJhbSBmdW5jIC0gVGhlIGZ1bmN0aW9uIHRvIGNhbGwgYWZ0ZXIgcmVuZGVyaW5nXG4gICAqL1xuICBzZXRQb3N0UmVuZGVyRnVuY3Rpb24oZnVuYzogKCkgPT4gdm9pZCkge1xuICAgIHRoaXMuX19wb3N0RWFjaFJlbmRlckZ1bmMgPSBmdW5jO1xuICB9XG5cbiAgLyoqXG4gICAqIEV4ZWN1dGVzIHRoZSBwcmUtcmVuZGVyIGZ1bmN0aW9uIGlmIG9uZSBoYXMgYmVlbiBzZXQuXG4gICAqIFRoaXMgbWV0aG9kIGlzIGNhbGxlZCBpbnRlcm5hbGx5IGJ5IHRoZSByZW5kZXJpbmcgc3lzdGVtLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIGRvUHJlUmVuZGVyKCkge1xuICAgIGlmICh0aGlzLl9fcHJlRWFjaFJlbmRlckZ1bmMgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX3ByZUVhY2hSZW5kZXJGdW5jKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEV4ZWN1dGVzIHRoZSBwb3N0LXJlbmRlciBmdW5jdGlvbiBpZiBvbmUgaGFzIGJlZW4gc2V0LlxuICAgKiBUaGlzIG1ldGhvZCBpcyBjYWxsZWQgaW50ZXJuYWxseSBieSB0aGUgcmVuZGVyaW5nIHN5c3RlbS5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBkb1Bvc3RSZW5kZXIoKSB7XG4gICAgaWYgKHRoaXMuX19wb3N0RWFjaFJlbmRlckZ1bmMgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX3Bvc3RFYWNoUmVuZGVyRnVuYygpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBBZGRzIGVudGl0aWVzIHRvIGJlIHJlbmRlcmVkIGluIHRoaXMgcmVuZGVyIHBhc3MuXG4gICAqIFRoZSBlbnRpdGllcyBhbmQgdGhlaXIgaGllcmFyY2hpZXMgYXJlIGZsYXR0ZW5lZCBhbmQgY29sbGVjdGVkIGZvciByZW5kZXJpbmcuXG4gICAqIER1cGxpY2F0ZSBlbnRpdGllcyBhcmUgYXV0b21hdGljYWxseSBlbGltaW5hdGVkLlxuICAgKlxuICAgKiBAcGFyYW0gZW50aXRpZXMgLSBBbiBhcnJheSBvZiBzY2VuZSBncmFwaCBlbnRpdGllcyB0byBhZGRcbiAgICovXG4gIGFkZEVudGl0aWVzKGVudGl0aWVzOiBJU2NlbmVHcmFwaEVudGl0eVtdKSB7XG4gICAgZm9yIChjb25zdCBlbnRpdHkgb2YgZW50aXRpZXMpIHtcbiAgICAgIC8vIERlZmVuc2l2ZTogZW50aXR5IGNhbiBiZSBtaXNzaW5nIGlmIGl0IGhhcyBiZWVuIGRlbGV0ZWQgYnV0IHN0aWxsIHJlZmVyZW5jZWQgc29tZXdoZXJlLlxuICAgICAgaWYgKGVudGl0eSA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3Qgc2NlbmVHcmFwaENvbXBvbmVudCA9IGVudGl0eS5nZXRTY2VuZUdyYXBoKCk7XG4gICAgICB0aGlzLl9fc2NlbmVHcmFwaERpcmVjdGx5QWRkZWQucHVzaChzY2VuZUdyYXBoQ29tcG9uZW50KTtcbiAgICAgIGNvbnN0IGNvbGxlY3RlZFNnQ29tcG9uZW50cyA9IGZsYXR0ZW5IaWVyYXJjaHkoc2NlbmVHcmFwaENvbXBvbmVudCwgZmFsc2UpO1xuICAgICAgLy8gTk9URTpcbiAgICAgIC8vIGBTY2VuZUdyYXBoQ29tcG9uZW50LmVudGl0eWAgaXMgdHlwZWQgYXMgYWx3YXlzIGV4aXN0aW5nLCBidXQgaXQgY2FuIGJlY29tZSBgdW5kZWZpbmVkYFxuICAgICAgLy8gYXQgcnVudGltZSB3aGVuIHRoZSBjb3JyZXNwb25kaW5nIGVudGl0eSBoYXMgYmVlbiBkZWxldGVkIGZyb20gYEVudGl0eVJlcG9zaXRvcnlgLlxuICAgICAgLy8gV2UgZmlsdGVyIG91dCBzdWNoIHN0YWxlIHJlZmVyZW5jZXMgdG8gYXZvaWQgY3Jhc2hpbmcgZHVyaW5nIHJlbmRlciBwYXNzIHNldHVwLlxuICAgICAgY29uc3QgY29sbGVjdGVkRW50aXRpZXMgPSBjb2xsZWN0ZWRTZ0NvbXBvbmVudHNcbiAgICAgICAgLm1hcCgoc2c6IFNjZW5lR3JhcGhDb21wb25lbnQpID0+IHNnLmVudGl0eSBhcyB1bmtub3duIGFzIElNZXNoRW50aXR5IHwgSVNjZW5lR3JhcGhFbnRpdHkgfCB1bmRlZmluZWQpXG4gICAgICAgIC5maWx0ZXIoKGUpOiBlIGlzIElNZXNoRW50aXR5IHwgSVNjZW5lR3JhcGhFbnRpdHkgPT4gZSAhPSBudWxsKTtcblxuICAgICAgLy8gRWxpbWluYXRlIGR1cGxpY2F0ZXNcbiAgICAgIGNvbnN0IG1hcDogTWFwPEVudGl0eVVJRCwgSU1lc2hFbnRpdHkgfCBJU2NlbmVHcmFwaEVudGl0eT4gPSB0aGlzLl9fZW50aXRpZXNcbiAgICAgICAgLmNvbmNhdChjb2xsZWN0ZWRFbnRpdGllcylcbiAgICAgICAgLnJlZHVjZSgobWFwOiBNYXA8RW50aXR5VUlELCBJTWVzaEVudGl0eSB8IElTY2VuZUdyYXBoRW50aXR5PiwgZW50aXR5OiBJTWVzaEVudGl0eSB8IElTY2VuZUdyYXBoRW50aXR5KSA9PiB7XG4gICAgICAgICAgbWFwLnNldChlbnRpdHkuZW50aXR5VUlELCBlbnRpdHkpO1xuICAgICAgICAgIHJldHVybiBtYXA7XG4gICAgICAgIH0sIG5ldyBNYXAoKSk7XG5cbiAgICAgIHRoaXMuX19lbnRpdGllcyA9IEFycmF5LmZyb20obWFwLnZhbHVlcygpKTtcbiAgICB9XG5cbiAgICB0aGlzLl9fY2FsY01lc2hDb21wb25lbnRzKCk7XG4gICAgdGhpcy5fX3RvcExldmVsU2NlbmVHcmFwaENvbXBvbmVudHMgPSBbXTtcbiAgICB0aGlzLl9fY29sbGVjdFRvcExldmVsU2NlbmVHcmFwaENvbXBvbmVudHMoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWNhbGN1bGF0ZXMgYW5kIHVwZGF0ZXMgdGhlIG1lc2ggY29tcG9uZW50cyBjb2xsZWN0aW9ucy5cbiAgICogVGhpcyBpbmNsdWRlcyBib3RoIHRoZSBjb21wbGV0ZSBsaXN0IGFuZCB0aGUgb3B0aW1pemVkIGxpc3QgYmFzZWQgb24gcmVuZGVyaW5nIGZsYWdzLlxuICAgKlxuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2NhbGNNZXNoQ29tcG9uZW50cygpIHtcbiAgICB0aGlzLl9fbWVzaENvbXBvbmVudHMgPSBbXTtcbiAgICB0aGlzLl9fb3B0aW1pemVkTWVzaENvbXBvbmVudHMgPSBbXTtcbiAgICB0aGlzLl9fY29sbGVjdE1lc2hDb21wb25lbnRzKCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgbGlzdCBvZiBhbGwgZW50aXRpZXMgaW4gdGhpcyByZW5kZXIgcGFzcy5cbiAgICogQHJldHVybnMgQW4gYXJyYXkgb2Ygc2NlbmUgZ3JhcGggZW50aXRpZXNcbiAgICovXG4gIGdldCBlbnRpdGllcygpOiBJU2NlbmVHcmFwaEVudGl0eVtdIHtcbiAgICByZXR1cm4gdGhpcy5fX2VudGl0aWVzO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlbW92ZXMgYWxsIGVudGl0aWVzIGZyb20gdGhpcyByZW5kZXIgcGFzcyBhbmQgY2xlYXJzIHJlbGF0ZWQgY29sbGVjdGlvbnMuXG4gICAqIFRoaXMgZWZmZWN0aXZlbHkgZW1wdGllcyB0aGUgcmVuZGVyIHBhc3Mgb2YgYWxsIHJlbmRlcmFibGUgY29udGVudC5cbiAgICpcbiAgICogQHJlbWFya3NcbiAgICogYF9fc2NlbmVHcmFwaERpcmVjdGx5QWRkZWRgIG11c3QgYmUgY2xlYXJlZCB0b2dldGhlciB3aXRoIHRoZSBvdGhlciBjb2xsZWN0aW9uczpcbiAgICogYGFkZEVudGl0aWVzYCBhcHBlbmRzIHRvIGl0IG9uIGV2ZXJ5IGNhbGwsIGFuZCBgcHJvY2Vzc0F1dG9gLXN0eWxlIGNhbGxlcnMgY2FsbFxuICAgKiBgY2xlYXJFbnRpdGllc2AgKyBgYWRkRW50aXRpZXNgIG9uY2UgcGVyIGZyYW1lLiBMZWF2aW5nIGl0IHVudG91Y2hlZCBtYWtlcyBpdCBncm93XG4gICAqIGJ5IHRoZSBlbnRpdHkgY291bnQgZXZlcnkgZnJhbWUgKGtlZXBpbmcgZXZlcnkgc2NlbmUgZ3JhcGggaXQgZXZlciBzYXcgYWxpdmUpIGFuZFxuICAgKiBtYWtlcyBgc2NlbmVUb3BMZXZlbEdyYXBoQ29tcG9uZW50c2AgcmV0YWluIHRoZSByb290cyBvZiBwcmV2aW91c2x5IGNsZWFyZWQgZW50aXRpZXMuXG4gICAqL1xuICBjbGVhckVudGl0aWVzKCkge1xuICAgIHRoaXMuX19tZXNoQ29tcG9uZW50cyA9IFtdO1xuICAgIHRoaXMuX19vcHRpbWl6ZWRNZXNoQ29tcG9uZW50cyA9IFtdO1xuICAgIHRoaXMuX190b3BMZXZlbFNjZW5lR3JhcGhDb21wb25lbnRzID0gW107XG4gICAgdGhpcy5fX3NjZW5lR3JhcGhEaXJlY3RseUFkZGVkID0gW107XG4gICAgdGhpcy5fX2VudGl0aWVzID0gW107XG4gIH1cblxuICAvKipcbiAgICogQ29sbGVjdHMgYW5kIG9yZ2FuaXplcyB0aGUgdG9wLWxldmVsIHNjZW5lIGdyYXBoIGNvbXBvbmVudHMuXG4gICAqIFRoaXMgbWV0aG9kIHRyYXZlcnNlcyB0aGUgaGllcmFyY2h5IHRvIGZpbmQgcm9vdC1sZXZlbCBjb21wb25lbnRzLlxuICAgKlxuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2NvbGxlY3RUb3BMZXZlbFNjZW5lR3JhcGhDb21wb25lbnRzKCkge1xuICAgIGNvbnN0IGdvVG9Ub3BMZXZlbCA9IChzZzogU2NlbmVHcmFwaENvbXBvbmVudCkgPT4ge1xuICAgICAgaWYgKHNnLnBhcmVudCkge1xuICAgICAgICBnb1RvVG9wTGV2ZWwoc2cucGFyZW50KTtcbiAgICAgIH1cbiAgICAgIHJldHVybiBzZztcbiAgICB9O1xuICAgIHRoaXMuX190b3BMZXZlbFNjZW5lR3JhcGhDb21wb25lbnRzID0gdGhpcy5fX3NjZW5lR3JhcGhEaXJlY3RseUFkZGVkLm1hcCgoc2c6IFNjZW5lR3JhcGhDb21wb25lbnQpID0+IHtcbiAgICAgIHJldHVybiBnb1RvVG9wTGV2ZWwoc2cpO1xuICAgIH0pO1xuICAgIGNvbnN0IHNldCA9IG5ldyBTZXQodGhpcy5fX3RvcExldmVsU2NlbmVHcmFwaENvbXBvbmVudHMpO1xuICAgIHRoaXMuX190b3BMZXZlbFNjZW5lR3JhcGhDb21wb25lbnRzID0gQXJyYXkuZnJvbShzZXQpO1xuICB9XG5cbiAgLyoqXG4gICAqIENvbGxlY3RzIG1lc2ggY29tcG9uZW50cyBmcm9tIGVudGl0aWVzIGFuZCBjcmVhdGVzIG9wdGltaXplZCBjb2xsZWN0aW9ucy5cbiAgICogVGhlIG9wdGltaXplZCBjb2xsZWN0aW9uIGV4Y2x1ZGVzIGNvbXBvbmVudHMgYmFzZWQgb24gcmVuZGVyaW5nIGZsYWdzLlxuICAgKlxuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2NvbGxlY3RNZXNoQ29tcG9uZW50cygpIHtcbiAgICB0aGlzLl9fbWVzaENvbXBvbmVudHMgPSBbXTtcbiAgICB0aGlzLl9fb3B0aW1pemVkTWVzaENvbXBvbmVudHMgPSBbXTtcbiAgICBmb3IgKGNvbnN0IGVudGl0eSBvZiB0aGlzLl9fZW50aXRpZXMpIHtcbiAgICAgIGNvbnN0IG1lc2hDb21wb25lbnQgPSBlbnRpdHkuZ2V0Q29tcG9uZW50QnlDb21wb25lbnRUSUQoV2VsbEtub3duQ29tcG9uZW50VElEcy5NZXNoQ29tcG9uZW50VElEKSBhc1xuICAgICAgICB8IE1lc2hDb21wb25lbnRcbiAgICAgICAgfCB1bmRlZmluZWQ7XG4gICAgICBpZiAobWVzaENvbXBvbmVudCAhPSBudWxsICYmIG1lc2hDb21wb25lbnQubWVzaCAhPSBudWxsKSB7XG4gICAgICAgIHRoaXMuX19tZXNoQ29tcG9uZW50cyEucHVzaChtZXNoQ29tcG9uZW50KTtcbiAgICAgICAgaWYgKCF0aGlzLl90b1JlbmRlck9wYXF1ZVByaW1pdGl2ZXMgJiYgbWVzaENvbXBvbmVudC5tZXNoLmlzRXhpc3RPcGFxdWUoKSkge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG5cbiAgICAgICAgaWYgKCF0aGlzLl90b1JlbmRlclRyYW5zbHVjZW50UHJpbWl0aXZlcyAmJiBtZXNoQ29tcG9uZW50Lm1lc2guaXNFeGlzdFRyYW5zbHVjZW50KCkpIHtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgICBpZiAoIXRoaXMuX3RvUmVuZGVyQmxlbmRXaXRoWldyaXRlUHJpbWl0aXZlcyAmJiBtZXNoQ29tcG9uZW50Lm1lc2guaXNFeGlzdEJsZW5kV2l0aFpXcml0ZSgpKSB7XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cbiAgICAgICAgaWYgKCF0aGlzLl90b1JlbmRlckJsZW5kV2l0aG91dFpXcml0ZVByaW1pdGl2ZXMgJiYgbWVzaENvbXBvbmVudC5tZXNoLmlzRXhpc3RCbGVuZFdpdGhvdXRaV3JpdGUoKSkge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIHRoaXMuX19vcHRpbWl6ZWRNZXNoQ29tcG9uZW50cyEucHVzaChtZXNoQ29tcG9uZW50KTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBhbGwgbWVzaCBjb21wb25lbnRzIGZyb20gZW50aXRpZXMgaW4gdGhpcyByZW5kZXIgcGFzcy5cbiAgICogVGhpcyBpbmNsdWRlcyBhbGwgbWVzaCBjb21wb25lbnRzIHJlZ2FyZGxlc3Mgb2YgcmVuZGVyaW5nIGZsYWdzLlxuICAgKlxuICAgKiBAcmV0dXJucyBBbiBhcnJheSBvZiBhbGwgbWVzaCBjb21wb25lbnRzXG4gICAqL1xuICBnZXQgbWVzaENvbXBvbmVudHMoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19tZXNoQ29tcG9uZW50cztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBvcHRpbWl6ZWQgbWVzaCBjb21wb25lbnRzIGNvbGxlY3Rpb24gZm9yIHJlbmRlcmluZy5cbiAgICogVGhpcyBjb2xsZWN0aW9uIGlzIGZpbHRlcmVkIGJhc2VkIG9uIHRoZSByZW5kZXJpbmcgZmxhZ3MgZm9yIGRpZmZlcmVudCBwcmltaXRpdmUgdHlwZXMuXG4gICAqXG4gICAqIEByZXR1cm5zIEFuIGFycmF5IG9mIG1lc2ggY29tcG9uZW50cyB0aGF0IHNob3VsZCBiZSByZW5kZXJlZFxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIGdldCBfb3B0aW1pemVkTWVzaENvbXBvbmVudHMoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19vcHRpbWl6ZWRNZXNoQ29tcG9uZW50cztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIGFsbCB0b3AtbGV2ZWwgc2NlbmUgZ3JhcGggY29tcG9uZW50cyBpbiB0aGlzIHJlbmRlciBwYXNzLlxuICAgKiBUaGVzZSBhcmUgdGhlIHJvb3QgY29tcG9uZW50cyBvZiB0aGUgc2NlbmUgZ3JhcGggaGllcmFyY2hpZXMuXG4gICAqXG4gICAqIEByZXR1cm5zIEFuIGFycmF5IG9mIHRvcC1sZXZlbCBzY2VuZSBncmFwaCBjb21wb25lbnRzXG4gICAqL1xuICBnZXQgc2NlbmVUb3BMZXZlbEdyYXBoQ29tcG9uZW50cygpOiBTY2VuZUdyYXBoQ29tcG9uZW50W10ge1xuICAgIHJldHVybiB0aGlzLl9fdG9wTGV2ZWxTY2VuZUdyYXBoQ29tcG9uZW50cztcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSB0YXJnZXQgZnJhbWVidWZmZXIgZm9yIHRoaXMgcmVuZGVyIHBhc3MuXG4gICAqIElmIG11bHRpcGxlIHJlbmRlciBwYXNzZXMgc2hhcmUgYSBmcmFtZWJ1ZmZlciwgdGhleSB3aWxsIHJlbmRlciB0byB0aGUgc2FtZSB0YXJnZXQuXG4gICAqIFNldHRpbmcgYSBmcmFtZWJ1ZmZlciBhdXRvbWF0aWNhbGx5IGNvbmZpZ3VyZXMgdGhlIHZpZXdwb3J0IHRvIG1hdGNoIHRoZSBmcmFtZWJ1ZmZlciBzaXplLlxuICAgKlxuICAgKiBAcGFyYW0gZnJhbWVidWZmZXIgLSBUaGUgZnJhbWVidWZmZXIgdG8gcmVuZGVyIHRvLCBvciB1bmRlZmluZWQgdG8gcmVuZGVyIHRvIHRoZSBkZWZhdWx0IGZyYW1lYnVmZmVyXG4gICAqL1xuICBzZXRGcmFtZWJ1ZmZlcihmcmFtZWJ1ZmZlcj86IEZyYW1lQnVmZmVyKSB7XG4gICAgdGhpcy5fX2ZyYW1lQnVmZmVyID0gZnJhbWVidWZmZXI7XG4gICAgaWYgKGZyYW1lYnVmZmVyICE9IG51bGwpIHtcbiAgICAgIHRoaXMuc2V0Vmlld3BvcnQoVmVjdG9yNC5mcm9tQ29weUFycmF5KFswLCAwLCBmcmFtZWJ1ZmZlci53aWR0aCwgZnJhbWVidWZmZXIuaGVpZ2h0XSkpO1xuICAgIH0gZWxzZSB7XG4gICAgICB0aGlzLl9fdmlld3BvcnQgPSB1bmRlZmluZWQ7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGNvbG9yIGF0dGFjaG1lbnQgdGFyZ2V0cyBmb3IgcmVuZGVyaW5nLlxuICAgKiBUaGlzIHNwZWNpZmllcyB3aGljaCBjb2xvciBhdHRhY2htZW50cyBvZiB0aGUgZnJhbWVidWZmZXIgc2hvdWxkIGJlIHJlbmRlcmVkIHRvLlxuICAgKlxuICAgKiBAcGFyYW0gaW5kZWNlcyAtIEFycmF5IG9mIHJlbmRlciBidWZmZXIgdGFyZ2V0IGVudW1zLCBvciB1bmRlZmluZWQgdG8gdXNlIGRlZmF1bHQgdGFyZ2V0c1xuICAgKi9cbiAgc2V0UmVuZGVyVGFyZ2V0Q29sb3JBdHRhY2htZW50cyhpbmRlY2VzPzogUmVuZGVyQnVmZmVyVGFyZ2V0RW51bVtdKSB7XG4gICAgdGhpcy5fX3JlbmRlclRhcmdldENvbG9yQXR0YWNobWVudHMgPSBpbmRlY2VzO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGN1cnJlbnQgcmVuZGVyIHRhcmdldCBjb2xvciBhdHRhY2htZW50cy5cbiAgICogQHJldHVybnMgQXJyYXkgb2YgcmVuZGVyIGJ1ZmZlciB0YXJnZXQgZW51bXMsIG9yIHVuZGVmaW5lZCBpZiB1c2luZyBkZWZhdWx0c1xuICAgKi9cbiAgZ2V0UmVuZGVyVGFyZ2V0Q29sb3JBdHRhY2htZW50cygpOiBSZW5kZXJCdWZmZXJUYXJnZXRFbnVtW10gfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fcmVuZGVyVGFyZ2V0Q29sb3JBdHRhY2htZW50cztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjdXJyZW50IGZyYW1lYnVmZmVyIGFzc2lnbmVkIHRvIHRoaXMgcmVuZGVyIHBhc3MuXG4gICAqIEByZXR1cm5zIFRoZSBmcmFtZWJ1ZmZlciwgb3IgdW5kZWZpbmVkIGlmIHJlbmRlcmluZyB0byB0aGUgZGVmYXVsdCBmcmFtZWJ1ZmZlclxuICAgKi9cbiAgZ2V0RnJhbWVidWZmZXIoKTogRnJhbWVCdWZmZXIgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fZnJhbWVCdWZmZXI7XG4gIH1cblxuICAvKipcbiAgICogUmVtb3ZlcyB0aGUgY3VycmVudCBmcmFtZWJ1ZmZlciBhc3NpZ25tZW50LlxuICAgKiBBZnRlciBjYWxsaW5nIHRoaXMsIHRoZSByZW5kZXIgcGFzcyB3aWxsIHJlbmRlciB0byB0aGUgZGVmYXVsdCBmcmFtZWJ1ZmZlci5cbiAgICovXG4gIHJlbW92ZUZyYW1lYnVmZmVyKCkge1xuICAgIHRoaXMuX19mcmFtZUJ1ZmZlciA9IHVuZGVmaW5lZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSB2aWV3cG9ydCBmb3IgdGhpcyByZW5kZXIgcGFzcy5cbiAgICogVGhlIHZpZXdwb3J0IGRlZmluZXMgdGhlIHJlY3Rhbmd1bGFyIGFyZWEgb2YgdGhlIGZyYW1lYnVmZmVyIHRoYXQgd2lsbCBiZSByZW5kZXJlZCB0by5cbiAgICpcbiAgICogQHBhcmFtIHZlYyAtIEEgVmVjdG9yNCBjb250YWluaW5nICh4LCB5LCB3aWR0aCwgaGVpZ2h0KSBvZiB0aGUgdmlld3BvcnRcbiAgICovXG4gIHNldFZpZXdwb3J0KHZlYzogSVZlY3RvcjQpIHtcbiAgICBpZiAodGhpcy5fX3ZpZXdwb3J0ICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX192aWV3cG9ydC5jb3B5Q29tcG9uZW50cyh2ZWMpO1xuICAgIH0gZWxzZSB7XG4gICAgICB0aGlzLl9fdmlld3BvcnQgPSBNdXRhYmxlVmVjdG9yNC5mcm9tQ29weUFycmF5KFt2ZWMueCwgdmVjLnksIHZlYy56LCB2ZWMud10pO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjdXJyZW50IHZpZXdwb3J0IHNldHRpbmdzLlxuICAgKiBAcmV0dXJucyBBIFZlY3RvcjQgY29udGFpbmluZyAoeCwgeSwgd2lkdGgsIGhlaWdodCkgb2YgdGhlIHZpZXdwb3J0LCBvciB1bmRlZmluZWQgaWYgbm90IHNldFxuICAgKi9cbiAgZ2V0Vmlld3BvcnQoKSB7XG4gICAgbGV0IHZpZXdwb3J0ID0gdGhpcy5fX3ZpZXdwb3J0O1xuICAgIGlmICh2aWV3cG9ydCAhPSBudWxsKSB7XG4gICAgICB2aWV3cG9ydCA9IFJlbmRlclBhc3MuX190bXBfVmVjdG9yNF8wLmNvcHlDb21wb25lbnRzKHZpZXdwb3J0KTtcbiAgICB9XG5cbiAgICByZXR1cm4gdmlld3BvcnQ7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyBhIHNjaXNzb3IgcmVjdGFuZ2xlIHRoYXQgbGltaXRzIHJlbmRlcmluZyB0byB0aGUgZ2l2ZW4gcGl4ZWxzLlxuICAgKlxuICAgKiBUaGUgcmVjdGFuZ2xlIGlzIGluIHJlbmRlci10YXJnZXQgcGl4ZWxzIHdpdGggYSB0b3AtbGVmdCBvcmlnaW4uIEl0IGlzIGFcbiAgICogY3VsbGluZyBoaW50IChmb3IgZXhhbXBsZSwgdGhlIHNjcmVlbiBwcm9qZWN0aW9uIG9mIGFuIFNERidzIHdvcmxkIEFBQkIpLCBzb1xuICAgKiBiYWNrZW5kcyB0aGF0IGNhbm5vdCBhcHBseSBpdCBzaW1wbHkgcmVuZGVyIHRoZSB3aG9sZSB0YXJnZXQuXG4gICAqXG4gICAqIEBwYXJhbSByZWN0IC0gVGhlIHNjaXNzb3IgcmVjdGFuZ2xlLCBvciB1bmRlZmluZWQgdG8gcmVuZGVyIHRoZSB3aG9sZSB0YXJnZXRcbiAgICovXG4gIHNldFNjaXNzb3JSZWN0KHJlY3Q/OiBSZW5kZXJQYXNzU2Npc3NvclJlY3QpIHtcbiAgICBpZiAocmVjdCA9PSBudWxsKSB7XG4gICAgICB0aGlzLl9fc2Npc3NvclJlY3QgPSB1bmRlZmluZWQ7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHRoaXMuX19zY2lzc29yUmVjdCA9IHtcbiAgICAgIHg6IE1hdGguZmxvb3IocmVjdC54KSxcbiAgICAgIHk6IE1hdGguZmxvb3IocmVjdC55KSxcbiAgICAgIHdpZHRoOiBNYXRoLm1heCgwLCBNYXRoLmZsb29yKHJlY3Qud2lkdGgpKSxcbiAgICAgIGhlaWdodDogTWF0aC5tYXgoMCwgTWF0aC5mbG9vcihyZWN0LmhlaWdodCkpLFxuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgc2Npc3NvciByZWN0YW5nbGUgb2YgdGhpcyBwYXNzLlxuICAgKiBAcmV0dXJucyBUaGUgc2Npc3NvciByZWN0YW5nbGUsIG9yIHVuZGVmaW5lZCB3aGVuIHRoZSB3aG9sZSB0YXJnZXQgaXMgcmVuZGVyZWRcbiAgICovXG4gIGdldFNjaXNzb3JSZWN0KCk6IFJlbmRlclBhc3NTY2lzc29yUmVjdCB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19zY2lzc29yUmVjdDtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSByZXNvbHZlIGZyYW1lYnVmZmVyIGZvciBtdWx0aXNhbXBsaW5nLlxuICAgKiBUaGUgcmVzb2x2ZSBmcmFtZWJ1ZmZlciBpcyB1c2VkIGFzIHRoZSBkZXN0aW5hdGlvbiB3aGVuIHJlc29sdmluZyBtdWx0aXNhbXBsZWQgY29udGVudC5cbiAgICpcbiAgICogQHBhcmFtIGZyYW1lYnVmZmVyIC0gVGhlIHJlc29sdmUgZnJhbWVidWZmZXIsIG9yIHVuZGVmaW5lZCB0byBkaXNhYmxlIHJlc29sdmluZ1xuICAgKi9cbiAgc2V0UmVzb2x2ZUZyYW1lYnVmZmVyKGZyYW1lYnVmZmVyPzogRnJhbWVCdWZmZXIpIHtcbiAgICB0aGlzLl9fcmVzb2x2ZUZyYW1lQnVmZmVyID0gZnJhbWVidWZmZXI7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY3VycmVudCByZXNvbHZlIGZyYW1lYnVmZmVyLlxuICAgKiBAcmV0dXJucyBUaGUgcmVzb2x2ZSBmcmFtZWJ1ZmZlciwgb3IgdW5kZWZpbmVkIGlmIG5vdCBzZXRcbiAgICovXG4gIGdldFJlc29sdmVGcmFtZWJ1ZmZlcigpOiBGcmFtZUJ1ZmZlciB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19yZXNvbHZlRnJhbWVCdWZmZXI7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgc2Vjb25kYXJ5IHJlc29sdmUgZnJhbWVidWZmZXIuXG4gICAqIFRoaXMgY2FuIGJlIHVzZWQgZm9yIGFkZGl0aW9uYWwgcmVzb2x2ZSBvcGVyYXRpb25zIG9yIG11bHRpLXRhcmdldCByZXNvbHZpbmcuXG4gICAqXG4gICAqIEBwYXJhbSBmcmFtZWJ1ZmZlciAtIFRoZSBzZWNvbmRhcnkgcmVzb2x2ZSBmcmFtZWJ1ZmZlciwgb3IgdW5kZWZpbmVkIHRvIGRpc2FibGVcbiAgICovXG4gIHNldFJlc29sdmVGcmFtZWJ1ZmZlcjIoZnJhbWVidWZmZXI/OiBGcmFtZUJ1ZmZlcikge1xuICAgIHRoaXMuX19yZXNvbHZlRnJhbWVCdWZmZXIyID0gZnJhbWVidWZmZXI7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY3VycmVudCBzZWNvbmRhcnkgcmVzb2x2ZSBmcmFtZWJ1ZmZlci5cbiAgICogQHJldHVybnMgVGhlIHNlY29uZGFyeSByZXNvbHZlIGZyYW1lYnVmZmVyLCBvciB1bmRlZmluZWQgaWYgbm90IHNldFxuICAgKi9cbiAgZ2V0UmVzb2x2ZUZyYW1lYnVmZmVyMigpOiBGcmFtZUJ1ZmZlciB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19yZXNvbHZlRnJhbWVCdWZmZXIyO1xuICB9XG5cbiAgLyoqXG4gICAqIENvcGllcyB0aGUgbWFpbiBmcmFtZWJ1ZmZlciBjb250ZW50IHRvIGJvdGggcmVzb2x2ZSBmcmFtZWJ1ZmZlcnMgdXNpbmcgV2ViR0wuXG4gICAqIFRoaXMgbWV0aG9kIGhhbmRsZXMgdGhlIGJsaXQgb3BlcmF0aW9ucyBmb3IgbXVsdGlzYW1wbGluZyByZXNvbHZlLlxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9jb3B5RnJhbWVidWZmZXJUb1Jlc29sdmVGcmFtZWJ1ZmZlcnNXZWJHTCgpIHtcbiAgICB0aGlzLl9fY29weUZyYW1lYnVmZmVyVG9SZXNvbHZlRnJhbWVidWZmZXJJbm5lcih0aGlzLl9fcmVzb2x2ZUZyYW1lQnVmZmVyKTtcbiAgICB0aGlzLl9fY29weUZyYW1lYnVmZmVyVG9SZXNvbHZlRnJhbWVidWZmZXJJbm5lcih0aGlzLl9fcmVzb2x2ZUZyYW1lQnVmZmVyMik7XG4gIH1cblxuICAvKipcbiAgICogSW50ZXJuYWwgaGVscGVyIG1ldGhvZCBmb3IgY29weWluZyBmcmFtZWJ1ZmZlciBjb250ZW50IHRvIGEgcmVzb2x2ZSBmcmFtZWJ1ZmZlci5cbiAgICpcbiAgICogQHBhcmFtIHJlc29sdmVGcmFtZUJ1ZmZlciAtIFRoZSB0YXJnZXQgcmVzb2x2ZSBmcmFtZWJ1ZmZlclxuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2NvcHlGcmFtZWJ1ZmZlclRvUmVzb2x2ZUZyYW1lYnVmZmVySW5uZXIocmVzb2x2ZUZyYW1lQnVmZmVyPzogRnJhbWVCdWZmZXIpIHtcbiAgICBpZiAocmVzb2x2ZUZyYW1lQnVmZmVyID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgcmVwbyA9IHRoaXMuX19lbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgY29uc3Qgd2ViR0xSZXNvdXJjZUZyYW1lQnVmZmVyID0gcmVwby5nZXRXZWJHTFJlc291cmNlKHRoaXMuX19mcmFtZUJ1ZmZlciEuY2dBcGlSZXNvdXJjZVVpZCkgYXMgV2ViR0xGcmFtZWJ1ZmZlcjtcbiAgICBjb25zdCB3ZWJHTFJlc291cmNlUmVzb2x2ZUZyYW1lYnVmZmVyID0gcmVwby5nZXRXZWJHTFJlc291cmNlKFxuICAgICAgcmVzb2x2ZUZyYW1lQnVmZmVyIS5jZ0FwaVJlc291cmNlVWlkXG4gICAgKSBhcyBXZWJHTEZyYW1lYnVmZmVyO1xuXG4gICAgaWYgKHdlYkdMUmVzb3VyY2VGcmFtZUJ1ZmZlciA9PSBudWxsIHx8IHdlYkdMUmVzb3VyY2VSZXNvbHZlRnJhbWVidWZmZXIgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IGdsdyA9IHJlcG8uY3VycmVudFdlYkdMQ29udGV4dFdyYXBwZXIhO1xuICAgIGNvbnN0IGdsID0gZ2x3LmdldFJhd0NvbnRleHRBc1dlYkdMMigpO1xuICAgIGdsLmJpbmRGcmFtZWJ1ZmZlcihnbC5SRUFEX0ZSQU1FQlVGRkVSLCB3ZWJHTFJlc291cmNlRnJhbWVCdWZmZXIpO1xuICAgIGdsLmJpbmRGcmFtZWJ1ZmZlcihnbC5EUkFXX0ZSQU1FQlVGRkVSLCB3ZWJHTFJlc291cmNlUmVzb2x2ZUZyYW1lYnVmZmVyKTtcbiAgICBnbC5ibGl0RnJhbWVidWZmZXIoXG4gICAgICAwLFxuICAgICAgMCxcbiAgICAgIHRoaXMuX19mcmFtZUJ1ZmZlciEud2lkdGgsXG4gICAgICB0aGlzLl9fZnJhbWVCdWZmZXIhLmhlaWdodCxcbiAgICAgIDAsXG4gICAgICAwLFxuICAgICAgcmVzb2x2ZUZyYW1lQnVmZmVyIS53aWR0aCxcbiAgICAgIHJlc29sdmVGcmFtZUJ1ZmZlciEuaGVpZ2h0LFxuICAgICAgZ2wuQ09MT1JfQlVGRkVSX0JJVCB8IGdsLkRFUFRIX0JVRkZFUl9CSVQsXG4gICAgICBnbC5ORUFSRVNUXG4gICAgKTtcbiAgICBnbC5iaW5kRnJhbWVidWZmZXIoZ2wuUkVBRF9GUkFNRUJVRkZFUiwgbnVsbCk7XG4gICAgZ2wuYmluZEZyYW1lYnVmZmVyKGdsLkRSQVdfRlJBTUVCVUZGRVIsIG51bGwpO1xuICB9XG5cbiAgLyoqXG4gICAqIENvcGllcyB0ZXh0dXJlIGRhdGEgZnJvbSB0aGUgZmlyc3QgcmVzb2x2ZSBmcmFtZWJ1ZmZlciB0byB0aGUgc2Vjb25kIHVzaW5nIFdlYkdQVS5cbiAgICogVGhpcyBtZXRob2QgaGFuZGxlcyB0ZXh0dXJlIGNvcHlpbmcgb3BlcmF0aW9ucyBmb3IgV2ViR1BVLWJhc2VkIHJlbmRlcmluZy5cbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBfY29weVJlc29sdmUxVG9SZXNvbHZlMldlYkdwdSgpIHtcbiAgICAvLyBXaXRob3V0IGEgKE1TQUEpIHJlc29sdmUgdGFyZ2V0LCB0aGUgcmVuZGVyIHRhcmdldCBpdHNlbGYgaXMgY29waWVkLCBhcyBpbiBXZWJHTFxuICAgIC8vIChfY29weUZyYW1lYnVmZmVyVG9SZXNvbHZlRnJhbWVidWZmZXJzV2ViR0wgYmxpdHMgdGhlIHJlbmRlciB0YXJnZXQgaW50byB0aGUgc2Vjb25kIHJlc29sdmUgdGFyZ2V0KS5cbiAgICBjb25zdCBzb3VyY2UgPSB0aGlzLl9fcmVzb2x2ZUZyYW1lQnVmZmVyID8/IHRoaXMuX19mcmFtZUJ1ZmZlcjtcbiAgICBpZiAoc291cmNlID09IG51bGwgfHwgdGhpcy5fX3Jlc29sdmVGcmFtZUJ1ZmZlcjIgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkgPSB0aGlzLl9fZW5naW5lLndlYkdwdVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHNvdXJjZS5jb2xvckF0dGFjaG1lbnRzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBpZiAoXG4gICAgICAgIHNvdXJjZS5jb2xvckF0dGFjaG1lbnRzW2ldID09IG51bGwgfHxcbiAgICAgICAgdGhpcy5fX3Jlc29sdmVGcmFtZUJ1ZmZlcjIuY29sb3JBdHRhY2htZW50c1tpXSA9PSBudWxsIHx8XG4gICAgICAgICEoc291cmNlLmNvbG9yQXR0YWNobWVudHNbaV0uX3RleHR1cmVSZXNvdXJjZVVpZCA+PSAwKSB8fFxuICAgICAgICAvLyBBIG11bHRpc2FtcGxlZCBhdHRhY2htZW50IGNhbm5vdCBiZSBjb3BpZWQgKGl0IG5lZWRzIGEgcmVzb2x2ZSB0YXJnZXQpLlxuICAgICAgICAoKHNvdXJjZS5jb2xvckF0dGFjaG1lbnRzW2ldIGFzIHsgc2FtcGxlQ291bnQ/OiBudW1iZXIgfSkuc2FtcGxlQ291bnQgPz8gMSkgPiAxIHx8XG4gICAgICAgIHRoaXMuX19yZXNvbHZlRnJhbWVCdWZmZXIyLmNvbG9yQXR0YWNobWVudHNbaV0uX3RleHR1cmVSZXNvdXJjZVVpZCA9PT0gLTFcbiAgICAgICkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cblxuICAgICAgLy8gaWYgKFxuICAgICAgLy8gICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuaXNNaXBwbWFwcGVkVGV4dHVyZShcbiAgICAgIC8vICAgICB0aGlzLl9fcmVzb2x2ZUZyYW1lQnVmZmVyMi5jb2xvckF0dGFjaG1lbnRzW2ldLl90ZXh0dXJlUmVzb3VyY2VVaWRcbiAgICAgIC8vICAgKVxuICAgICAgLy8gKSB7XG4gICAgICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuY29weVRleHR1cmVEYXRhKFxuICAgICAgICBzb3VyY2UuY29sb3JBdHRhY2htZW50c1tpXS5fdGV4dHVyZVJlc291cmNlVWlkLFxuICAgICAgICB0aGlzLl9fcmVzb2x2ZUZyYW1lQnVmZmVyMi5jb2xvckF0dGFjaG1lbnRzW2ldLl90ZXh0dXJlUmVzb3VyY2VVaWRcbiAgICAgICk7XG4gICAgICAvLyB9IGVsc2Uge1xuICAgICAgLy8gICB3ZWJHcHVSZXNvdXJjZVJlcG9zaXRvcnkuZGVsZXRlVGV4dHVyZShcbiAgICAgIC8vICAgICB0aGlzLl9fcmVzb2x2ZUZyYW1lQnVmZmVyMi5jb2xvckF0dGFjaG1lbnRzW2ldLl90ZXh0dXJlUmVzb3VyY2VVaWRcbiAgICAgIC8vICAgKTtcbiAgICAgIC8vICAgW1xuICAgICAgLy8gICAgIHRoaXMuX19yZXNvbHZlRnJhbWVCdWZmZXIyLmNvbG9yQXR0YWNobWVudHNbaV0uX3RleHR1cmVSZXNvdXJjZVVpZCxcbiAgICAgIC8vICAgICB0aGlzLl9fcmVzb2x2ZUZyYW1lQnVmZmVyMi5jb2xvckF0dGFjaG1lbnRzW2ldLl90ZXh0dXJlVmlld1Jlc291cmNlVWlkLFxuICAgICAgLy8gICBdID0gd2ViR3B1UmVzb3VyY2VSZXBvc2l0b3J5LmR1cGxpY2F0ZVRleHR1cmVBc01pcG1hcHBlZChcbiAgICAgIC8vICAgICB0aGlzLl9fcmVzb2x2ZUZyYW1lQnVmZmVyLmNvbG9yQXR0YWNobWVudHNbaV0uX3RleHR1cmVSZXNvdXJjZVVpZFxuICAgICAgLy8gICApO1xuICAgICAgLy8gfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBBc3NvY2lhdGVzIGEgc3BlY2lmaWMgbWF0ZXJpYWwgd2l0aCBhIHByaW1pdGl2ZSBmb3IgdGhpcyByZW5kZXIgcGFzcy5cbiAgICogV2hlbiByZW5kZXJpbmcgdGhlIHNwZWNpZmllZCBwcmltaXRpdmUsIHRoZSByZW5kZXIgcGFzcyB3aWxsIHVzZSB0aGlzIG1hdGVyaWFsXG4gICAqIGluc3RlYWQgb2YgdGhlIHByaW1pdGl2ZSdzIGRlZmF1bHQgbWF0ZXJpYWwuXG4gICAqXG4gICAqIEBwYXJhbSBtYXRlcmlhbCAtIFRoZSBtYXRlcmlhbCB0byB1c2UgZm9yIHRoZSBwcmltaXRpdmVcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSB0YXJnZXQgcHJpbWl0aXZlIHRvIG92ZXJyaWRlIHRoZSBtYXRlcmlhbCBmb3JcbiAgICovXG4gIHNldE1hdGVyaWFsRm9yUHJpbWl0aXZlKG1hdGVyaWFsOiBNYXRlcmlhbCwgcHJpbWl0aXZlOiBQcmltaXRpdmUpIHtcbiAgICB0aGlzLl9fcHJpbWl0aXZlTWF0ZXJpYWwuc2V0KHByaW1pdGl2ZS5vYmplY3RVSUQsIG5ldyBXZWFrUmVmKG1hdGVyaWFsKSk7XG5cbiAgICAvLyB0aGlzLl9fc2V0dXBNYXRlcmlhbChtYXRlcmlhbCwgcHJpbWl0aXZlKTtzXG4gIH1cblxuICAvKipcbiAgICogU2V0cyBhIGRlZmF1bHQgbWF0ZXJpYWwgZm9yIGFsbCBwcmltaXRpdmVzIGluIHRoaXMgcmVuZGVyIHBhc3MuXG4gICAqIFRoaXMgbWF0ZXJpYWwgd2lsbCBiZSB1c2VkIGZvciBhbnkgcHJpbWl0aXZlIHRoYXQgZG9lc24ndCBoYXZlIGEgc3BlY2lmaWNcbiAgICogbWF0ZXJpYWwgb3ZlcnJpZGUgc2V0IHZpYSBzZXRNYXRlcmlhbEZvclByaW1pdGl2ZSgpLlxuICAgKlxuICAgKiBAcGFyYW0gbWF0ZXJpYWwgLSBUaGUgZGVmYXVsdCBtYXRlcmlhbCB0byB1c2UgZm9yIGFsbCBwcmltaXRpdmVzXG4gICAqL1xuICBzZXRNYXRlcmlhbChtYXRlcmlhbDogTWF0ZXJpYWwpIHtcbiAgICB0aGlzLl9fbWF0ZXJpYWwgPSBtYXRlcmlhbDtcblxuICAgIC8vIHRoaXMuX19zZXR1cE1hdGVyaWFsKG1hdGVyaWFsKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBkZWZhdWx0IG1hdGVyaWFsIGFzc2lnbmVkIHRvIHRoaXMgcmVuZGVyIHBhc3MuXG4gICAqIEByZXR1cm5zIFRoZSBkZWZhdWx0IG1hdGVyaWFsLCBvciB1bmRlZmluZWQgaWYgbm9uZSBpcyBzZXRcbiAgICovXG4gIGdldCBtYXRlcmlhbCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX21hdGVyaWFsO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHNwZWNpZmljIG1hdGVyaWFsIGFzc2lnbmVkIHRvIGEgcHJpbWl0aXZlLCBpZiBhbnkuXG4gICAqXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIHRvIGdldCB0aGUgbWF0ZXJpYWwgZm9yXG4gICAqIEByZXR1cm5zIFRoZSBtYXRlcmlhbCBhc3NpZ25lZCB0byB0aGUgcHJpbWl0aXZlLCBvciB1bmRlZmluZWQgaWYgbm9uZSBpcyBzZXRcbiAgICogQGludGVybmFsXG4gICAqL1xuICBfZ2V0TWF0ZXJpYWxPZihwcmltaXRpdmU6IFByaW1pdGl2ZSkge1xuICAgIHJldHVybiB0aGlzLl9fcHJpbWl0aXZlTWF0ZXJpYWwuZ2V0KHByaW1pdGl2ZS5vYmplY3RVSUQpPy5kZXJlZigpO1xuICB9XG5cbiAgLyoqXG4gICAqIERldGVybWluZXMgdGhlIGFwcHJvcHJpYXRlIG1hdGVyaWFsIHRvIHVzZSBmb3IgcmVuZGVyaW5nIGEgcHJpbWl0aXZlLlxuICAgKiBUaGUgcHJpb3JpdHkgb3JkZXIgaXM6XG4gICAqIDEuIFByaW1pdGl2ZS1zcGVjaWZpYyBtYXRlcmlhbCAoc2V0IHZpYSBzZXRNYXRlcmlhbEZvclByaW1pdGl2ZSlcbiAgICogMi4gUmVuZGVyIHBhc3MgZGVmYXVsdCBtYXRlcmlhbCAoc2V0IHZpYSBzZXRNYXRlcmlhbClcbiAgICogMy4gUHJpbWl0aXZlJ3Mgb3duIG1hdGVyaWFsXG4gICAqXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIHRvIGdldCB0aGUgbWF0ZXJpYWwgZm9yXG4gICAqIEByZXR1cm5zIFRoZSBtYXRlcmlhbCB0aGF0IHNob3VsZCBiZSB1c2VkIGZvciByZW5kZXJpbmcgdGhlIHByaW1pdGl2ZVxuICAgKi9cbiAgZ2V0QXBwcm9wcmlhdGVNYXRlcmlhbChwcmltaXRpdmU6IFByaW1pdGl2ZSk6IE1hdGVyaWFsIHtcbiAgICAvLyBNb3N0IHBhc3NlcyBoYXZlIG5vIHBlci1wcmltaXRpdmUgb3ZlcnJpZGVzOyBza2lwIHRoZSBtYXAgbG9va3VwIGluIHRoYXQgY29tbW9uIGNhc2UuXG4gICAgbGV0IG1hdGVyaWFsID0gdGhpcy5fX3ByaW1pdGl2ZU1hdGVyaWFsLnNpemUgIT09IDAgPyB0aGlzLl9nZXRNYXRlcmlhbE9mKHByaW1pdGl2ZSkgOiB1bmRlZmluZWQ7XG5cbiAgICBpZiAobWF0ZXJpYWwgIT0gbnVsbCkge1xuICAgIH0gZWxzZSBpZiAodGhpcy5fX21hdGVyaWFsICE9IG51bGwpIHtcbiAgICAgIG1hdGVyaWFsID0gdGhpcy5fX21hdGVyaWFsO1xuICAgIH0gZWxzZSB7XG4gICAgICBtYXRlcmlhbCA9IHByaW1pdGl2ZS5tYXRlcmlhbDtcbiAgICB9XG4gICAgcmV0dXJuIG1hdGVyaWFsO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHVuaXF1ZSBpZGVudGlmaWVyIGZvciB0aGlzIHJlbmRlciBwYXNzLlxuICAgKiBAcmV0dXJucyBUaGUgcmVuZGVyIHBhc3MgVUlEXG4gICAqL1xuICBnZXQgcmVuZGVyUGFzc1VJRCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3JlbmRlclBhc3NVSUQ7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFJQSxTQUFTLHdCQUF3QjtBQUNqQyxTQUFTLDhCQUE4QjtBQUN2QyxTQUFTLGdCQUFnQjtBQUN6QixTQUFTLHFCQUE2QztBQUV0RCxTQUFTLGlCQUFpQjtBQUkxQixTQUFTLHNCQUFzQjtBQUMvQixTQUFTLGVBQWU7QUFnQ2pCLElBQU0sY0FBTixNQUFNLG9CQUFtQixTQUFTO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQXFIdkMsWUFBWSxRQUFnQjtBQUMxQixVQUFNO0FBbkhSLFNBQVFBLEtBQWtELENBQUM7QUFDM0QsU0FBUUMsS0FBbUQsQ0FBQztBQUM1RCxTQUFRQyxLQUF3RCxDQUFDO0FBQ2pFLFNBQVFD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dGx5QWRkZWQiLCAiX190b3BMZXZlbFNjZW5lR3JhcGhDb21wb25lbnRzIiwgIl9fbWVzaENvbXBvbmVudHMiLCAiX19vcHRpbWl6ZWRNZXNoQ29tcG9uZW50cyIsICJfX3ByaW1pdGl2ZU1hdGVyaWFsIiwgIl9fZW5naW5lIiwgIl9fcmVuZGVyUGFzc1VJRCIsICJfX21lc2hfdWlkX2NvdW50IiwgIl9fY2FsY01lc2hDb21wb25lbnRzIiwgIl9fbWF0ZXJpYWwiLCAiX19mcmFtZUJ1ZmZlciIsICJfX3Jlc29sdmVGcmFtZUJ1ZmZlciIsICJfX3Jlc29sdmVGcmFtZUJ1ZmZlcjIiLCAiX192aWV3cG9ydCIsICJfX3ByZUVhY2hSZW5kZXJGdW5jIiwgIl9fcG9zdEVhY2hSZW5kZXJGdW5jIiwgIl9fcmVuZGVyVGFyZ2V0Q29sb3JBdHRhY2htZW50cyIsICJtYXAiLCAiZW50aXR5IiwgIl9fY29sbGVjdFRvcExldmVsU2NlbmVHcmFwaENvbXBvbmVudHMiLCAiX19jb2xsZWN0TWVzaENvbXBvbmVudHMiLCAiX190bXBfVmVjdG9yNF8wIiwgIl9fc2Npc3NvclJlY3QiLCAiX19jb3B5RnJhbWVidWZmZXJUb1Jlc29sdmVGcmFtZWJ1ZmZlcklubmVyIl0KfQo=
