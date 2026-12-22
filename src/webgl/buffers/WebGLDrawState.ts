import { Vector4 } from '../../foundation/math/Vector4';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import type { CGAPIResourceHandle, Index, Size, WebGLResourceHandle } from '../../types/CommonTypes';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import type { WebGLResource } from '../resources/WebGLResourceRepository';
import WebGLStrategyCommonMethod from '../strategy/WebGLStrategyCommonMethod';

/**
 * What `WebGLDrawState` needs from the resource repository that owns it.
 */
export interface WebGLDrawStateResources {
  /** The current WebGL context wrapper, which is replaced when a context is added. */
  getContextWrapper(): WebGLContextWrapper | undefined;
  /** Registers a WebGL object and returns its resource handle. */
  registerResource(obj: WebGLResource): WebGLResourceHandle;
  /** Returns the WebGL object of a resource handle. */
  getWebGLResource(handle: WebGLResourceHandle): WebGLResource | null;
  /** Removes a resource handle from the repository. */
  deleteWebGLResource(handle: WebGLResourceHandle): void;
}

/**
 * Sets the WebGL draw state: the viewport, the scissor rectangle, the clear values and the depth test, resizes
 * the canvas, creates the transform feedback objects and caches the canvas context attributes.
 *
 * Owned by `WebGLResourceRepository`, which exposes these operations through its public methods.
 */
export class WebGLDrawState {
  private __resources: WebGLDrawStateResources;
  private __canvasContextAttributes?: { depth: boolean; stencil: boolean };
  private __canvasContextAttributesOwner?: WebGLContextWrapper;

  constructor(resources: WebGLDrawStateResources) {
    this.__resources = resources;
  }

  private get __glw(): WebGLContextWrapper | undefined {
    return this.__resources.getContextWrapper();
  }

  private __registerResource(obj: WebGLResource): WebGLResourceHandle {
    return this.__resources.registerResource(obj);
  }

  private getWebGLResource(handle: WebGLResourceHandle): WebGLResource | null {
    return this.__resources.getWebGLResource(handle);
  }

  createTransformFeedback() {
    const gl = this.__glw!.getRawContextAsWebGL2();
    const transformFeedback = gl.createTransformFeedback();
    const resourceHandle = this.__registerResource(transformFeedback!);

    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, transformFeedback);

    return resourceHandle;
  }

  deleteTransformFeedback(transformFeedbackUid: WebGLResourceHandle) {
    const gl = this.__glw!.getRawContextAsWebGL2();

    const transformFeedback = this.getWebGLResource(transformFeedbackUid)!;
    gl.deleteTransformFeedback(transformFeedback as WebGLTransformFeedback);
    this.__resources.deleteWebGLResource(transformFeedbackUid);
  }

  setViewport(engine: Engine, viewport?: Vector4) {
    if (viewport) {
      this.__glw?.setViewportAsVector4(viewport);
      engine.engineState.viewportAspectRatio = (viewport.z - viewport.x) / (viewport.w - viewport.y);
    } else {
      this.__glw?.setViewport(0, 0, this.__glw!.width, this.__glw!.height);
      engine.engineState.viewportAspectRatio = this.__glw!.width / this.__glw!.height;
    }
  }

  /**
   * Applies the scissor rectangle of a render pass (a culling hint for the draw).
   *
   * The rectangle uses a top-left origin; WebGL's scissor origin is the bottom-left,
   * so the y coordinate is flipped against the render target height.
   *
   * @param renderPass - The pass whose scissor rectangle is applied, or undefined
   * to render the whole target
   */
  setScissorRect(renderPass?: RenderPass) {
    const gl = this.__glw!.getRawContextAsWebGL2();
    const rect = renderPass?.getScissorRect();
    if (rect == null) {
      gl.disable(gl.SCISSOR_TEST);
      return;
    }
    const framebuffer = renderPass!.getFramebuffer();
    const targetHeight = framebuffer?.height ?? this.__glw!.canvas.height;
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(rect.x, targetHeight - (rect.y + rect.height), rect.width, rect.height);
  }

  clearFrameBuffer(engine: Engine, renderPass: RenderPass, _ = 0) {
    const gl = this.__glw!.getRawContext();
    // When the render pass targets the canvas (see Engine.bindFramebufferWebGL) and the canvas was
    // created without a depth/stencil buffer, clearing it is a no-op, so the bits are left out.
    const isCanvasTarget =
      renderPass.getFramebuffer() == null &&
      !(engine._webXRSystemIfEnabled?.isWebXRMode && renderPass.isOutputForVr) &&
      !engine._webARSystemIfEnabled?.isWebARMode;
    let bufferBit = 0;
    if (renderPass.toClearColorBuffer) {
      gl.clearColor(renderPass.clearColor.x, renderPass.clearColor.y, renderPass.clearColor.z, renderPass.clearColor.w);
      bufferBit |= gl.COLOR_BUFFER_BIT;
    }
    if (renderPass.toClearDepthBuffer && !(isCanvasTarget && !this.__getCanvasContextAttributes().depth)) {
      // The depth mask also masks the clear. A pass restores it when it ends, but not when a draw throws, so the clear
      // establishes it (with the default depth state) itself.
      WebGLStrategyCommonMethod.resetDepthState(engine, gl);
      gl.clearDepth(renderPass.clearDepth);
      bufferBit |= gl.DEPTH_BUFFER_BIT;
    }
    if (renderPass.toClearStencilBuffer && !(isCanvasTarget && !this.__getCanvasContextAttributes().stencil)) {
      // The stencil write mask also masks the clear: the default stencil state writes every bit.
      WebGLStrategyCommonMethod.resetStencilState(engine, gl);
      gl.clearStencil(renderPass.clearStencil);
      bufferBit |= gl.STENCIL_BUFFER_BIT;
    }
    if (bufferBit !== 0) {
      gl.clear(bufferBit);
    }
  }

  /**
   * Whether the canvas (default framebuffer) has a depth / stencil buffer. Cached because
   * getContextAttributes() allocates a new object on every call. While the context is lost the
   * attributes are unknown, so both are reported as present and nothing is skipped.
   */
  private __getCanvasContextAttributes(): { depth: boolean; stencil: boolean } {
    const glw = this.__glw!;
    let attributes = this.__canvasContextAttributes;
    if (attributes == null || this.__canvasContextAttributesOwner !== glw) {
      const contextAttributes = glw.getRawContext().getContextAttributes();
      if (contextAttributes == null) {
        return { depth: true, stencil: true };
      }
      attributes = { depth: contextAttributes.depth !== false, stencil: contextAttributes.stencil === true };
      this.__canvasContextAttributes = attributes;
      this.__canvasContextAttributesOwner = glw;
    }
    return attributes;
  }

  resizeCanvas(width: Size, height: Size) {
    this.__glw!.width = width;
    this.__glw!.height = height;
    this.__glw!.canvas.width = width;
    this.__glw!.canvas.height = height;
    this.__glw!.setViewportAsVector4(Vector4.fromCopyArray([0, 0, width, height]));
  }

  switchDepthTest(flag: boolean) {
    const gl = this.__glw!.getRawContext();
    if (flag) {
      gl.enable(gl.DEPTH_TEST);
    } else {
      gl.disable(gl.DEPTH_TEST);
    }
  }

  /**
   * Binds a 2D texture to the specified texture slot.
   *
   * @param textureSlotIndex - The texture slot index to bind to
   * @param textureUid - The handle of the texture to bind
   */
  bindTexture2D(textureSlotIndex: Index, textureUid: CGAPIResourceHandle) {
    // const texture = this.getWebGLResource(textureUid) as WebGLTexture;
    const texture = this.getWebGLResource(textureUid) as WebGLTexture;
    this.__glw!.bindTexture2D(textureSlotIndex, texture);
  }

  /**
   * Binds a texture sampler to the specified texture slot.
   *
   * @param textureSlotIndex - The texture slot index to bind to
   * @param samplerUid - The handle of the sampler to bind, or -1 to unbind
   */
  bindTextureSampler(textureSlotIndex: Index, samplerUid: CGAPIResourceHandle) {
    if (samplerUid === -1) {
      this.__glw!.bindTextureSampler(textureSlotIndex, null as any);
    } else {
      const sampler = this.getWebGLResource(samplerUid) as WebGLSampler;
      this.__glw!.bindTextureSampler(textureSlotIndex, sampler);
    }
  }

  /**
   * Binds a cube texture to the specified texture slot.
   *
   * @param textureSlotIndex - The texture slot index to bind to
   * @param textureUid - The handle of the cube texture to bind
   */
  bindTextureCube(textureSlotIndex: Index, textureUid: CGAPIResourceHandle) {
    const texture = this.getWebGLResource(textureUid) as WebGLTexture;
    this.__glw!.bindTextureCube(textureSlotIndex, texture);
  }

  /**
   * Binds a 2D texture array to the specified texture slot.
   *
   * @param textureSlotIndex - The texture slot index to bind to
   * @param textureUid - The handle of the 2D texture array to bind
   */
  bindTexture2DArray(textureSlotIndex: Index, textureUid: CGAPIResourceHandle) {
    const texture = this.getWebGLResource(textureUid) as WebGLTexture;
    this.__glw!.bindTexture2DArray(textureSlotIndex, texture);
  }
}
