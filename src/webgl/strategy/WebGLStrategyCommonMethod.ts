import { AlphaMode } from '../../foundation/definitions/AlphaMode';
import { ComponentType } from '../../foundation/definitions/ComponentType';
import { CompositionType } from '../../foundation/definitions/CompositionType';
import { ShaderType } from '../../foundation/definitions/ShaderType';
import type { Primitive } from '../../foundation/geometry/Primitive';
import type { Material } from '../../foundation/materials/core/Material';
import { _getWebGLDepthFunc, _getWebGLStencilOp } from '../../foundation/materials/core/MaterialRenderState';
import { Scalar } from '../../foundation/math/Scalar';
import { Vector3 } from '../../foundation/math/Vector3';
import type { Vector4 } from '../../foundation/math/Vector4';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import type { Index } from '../../types/CommonTypes';
import type { WebXRSystem } from '../../xr/WebXRSystem';
import type { WebGLStrategy } from './WebGLStrategy';

/**
 * WebGL state cache structure for each Engine instance.
 * These values are used to minimize redundant WebGL state changes.
 */
interface WebGLStateCache {
  lastIsTransparentMode?: boolean;
  lastBlendEquationMode?: number;
  lastBlendEquationModeAlpha?: number;
  lastBlendFuncSrcFactor?: number;
  lastBlendFuncDstFactor?: number;
  lastBlendFuncAlphaSrcFactor?: number;
  lastBlendFuncAlphaDstFactor?: number;
  lastCullFace?: boolean;
  lastFrontFaceCCW?: boolean;
  lastCullFaceBack?: boolean;
  lastAlphaToCoverage?: boolean;
  lastColorWriteMask?: readonly boolean[];
  /** Whether the current queue of a render pass may write depth (combined with each material's depthWrite). */
  depthWriteAllowed: boolean;
  /** The applied depth mask and depth function; undefined when they must be applied again. */
  lastDepthMask?: boolean;
  lastDepthFunc?: number;
  /** The stencil reference of the current render pass. */
  stencilReference: number;
  /**
   * The id of the applied stencil state (`MaterialRenderState._stencilKeyId`; 0 with the stencil test disabled), or
   * undefined when it must be applied again.
   */
  lastStencilKeyId?: number;
}

/** WebGL state caches managed per-Engine. Key is Engine.objectUID */
const __webGLStateCachePerEngine: Map<number, WebGLStateCache> = new Map();

/**
 * Gets the WebGL state cache for a specific engine.
 * Creates a new cache with default values if it doesn't exist.
 */
function __getStateCache(engine: Engine): WebGLStateCache {
  let cache = __webGLStateCachePerEngine.get(engine.objectUID);
  if (!cache) {
    cache = {
      lastCullFace: false,
      lastFrontFaceCCW: true,
      lastCullFaceBack: true,
      lastAlphaToCoverage: false,
      lastColorWriteMask: [true, true, true, true],
      depthWriteAllowed: true,
      stencilReference: 0,
    };
    __webGLStateCachePerEngine.set(engine.objectUID, cache);
  }
  return cache;
}

/**
 * Cleans up WebGL state cache for a specific Engine instance.
 * This should be called when the Engine is destroyed.
 * @param engine - The Engine instance being destroyed
 * @internal Called from Engine.destroy()
 */
export function _cleanupWebGLStatesCacheForEngine(engine: Engine): void {
  __webGLStateCachePerEngine.delete(engine.objectUID);
}

/**
 * Sets WebGL rendering parameters for the given material.
 * This includes culling, blending, alpha-to-coverage, and color write mask settings.
 *
 * @param engine - The engine instance
 * @param material - The material containing rendering parameters to apply
 * @param gl - The WebGL rendering context
 */
function setWebGLParameters(engine: Engine, material: Material, gl: WebGLRenderingContext) {
  const cache = __getStateCache(engine);
  setCull(cache, material, gl);
  setBlendSettings(cache, material, gl);
  setAlphaToCoverage(cache, material, gl);
  setColorWriteMask(cache, material, gl);
}

/**
 * Sets whether the draws that follow may write depth (the render pass's depth write mask and render queue); each draw
 * combines it with its material's `renderState.depthWrite` ({@link setDepthState}). The applied depth state is
 * forgotten, so that the next draw applies it again even if other code changed it in between.
 *
 * @param engine - The engine instance
 * @param allowed - Whether depth may be written
 */
function setDepthWriteAllowed(engine: Engine, allowed: boolean) {
  const cache = __getStateCache(engine);
  cache.depthWriteAllowed = allowed;
  cache.lastDepthMask = undefined;
  cache.lastDepthFunc = undefined;
}

/**
 * Restores the default depth state (depth writes on, `gl.LESS`) at the end of a render pass, for the clears of the next
 * pass and for other renderers.
 *
 * @param engine - The engine instance
 * @param gl - The WebGL rendering context
 */
function resetDepthState(engine: Engine, gl: WebGLRenderingContext) {
  gl.depthMask(true);
  gl.depthFunc(gl.LESS);
  setDepthWriteAllowed(engine, true);
}

/**
 * Sets the stencil reference of the draws that follow (the render pass's `stencilReference`).
 *
 * @param engine - The engine instance
 * @param reference - The stencil reference
 */
function setStencilReference(engine: Engine, reference: number) {
  const cache = __getStateCache(engine);
  if (reference !== cache.stencilReference) {
    cache.stencilReference = reference;
    cache.lastStencilKeyId = undefined;
  }
}

/**
 * Restores the default stencil state (the test disabled, all bits writable) at the end of a render pass and before a
 * stencil clear, which the stencil write mask also masks.
 *
 * @param engine - The engine instance
 * @param gl - The WebGL rendering context
 */
function resetStencilState(engine: Engine, gl: WebGLRenderingContext) {
  const cache = __getStateCache(engine);
  if (cache.lastStencilKeyId !== 0) {
    gl.disable(gl.STENCIL_TEST);
    gl.stencilMask(0xff);
    cache.lastStencilKeyId = 0;
  }
  cache.stencilReference = 0;
}

/**
 * Applies the stencil state of a material for a draw. Without a stencil buffer the test always passes and nothing is
 * written, as on WebGPU.
 *
 * @param engine - The engine instance
 * @param material - The material to draw with
 * @param gl - The WebGL rendering context
 */
function setStencilState(engine: Engine, material: Material, gl: WebGLRenderingContext) {
  const cache = __getStateCache(engine);
  const renderState = material.renderState;
  const stencilKeyId = renderState._stencilKeyId;
  if (stencilKeyId === cache.lastStencilKeyId) {
    return;
  }
  cache.lastStencilKeyId = stencilKeyId;
  if (stencilKeyId === 0) {
    gl.disable(gl.STENCIL_TEST);
    gl.stencilMask(0xff);
    return;
  }
  const stencil = renderState.stencil;
  gl.enable(gl.STENCIL_TEST);
  gl.stencilFunc(_getWebGLDepthFunc(stencil.compare), cache.stencilReference, stencil.readMask);
  gl.stencilOp(
    _getWebGLStencilOp(stencil.failOp),
    _getWebGLStencilOp(stencil.depthFailOp),
    _getWebGLStencilOp(stencil.passOp)
  );
  gl.stencilMask(stencil.writeMask);
}

/**
 * Applies the depth function and depth mask of a material for a draw. Called for every draw (not only when the
 * material changes), since the depth writes the render pass allows change between its queues.
 *
 * @param engine - The engine instance
 * @param material - The material to draw with
 * @param gl - The WebGL rendering context
 */
function setDepthState(engine: Engine, material: Material, gl: WebGLRenderingContext) {
  const cache = __getStateCache(engine);
  const renderState = material.renderState;
  const depthMask = cache.depthWriteAllowed && renderState.depthWrite;
  if (depthMask !== cache.lastDepthMask) {
    gl.depthMask(depthMask);
    cache.lastDepthMask = depthMask;
  }
  const depthFunc = _getWebGLDepthFunc(renderState.depthCompare);
  if (depthFunc !== cache.lastDepthFunc) {
    gl.depthFunc(depthFunc);
    cache.lastDepthFunc = depthFunc;
  }
}

/**
 * Configures face culling settings for the WebGL context based on material properties.
 * Only updates WebGL state when values differ from the last set values to optimize performance.
 *
 * @param cache - The WebGL state cache for the current engine
 * @param material - The material containing culling configuration
 * @param gl - The WebGL rendering context
 */
function setCull(cache: WebGLStateCache, material: Material, gl: WebGLRenderingContext) {
  const { cullMode, frontFace } = material.renderState;
  const cullFace = cullMode !== 'none';
  const cullFrontFaceCCW = frontFace === 'ccw';
  // The culled face is kept when culling is off, as the previous fields did.
  const cullFaceBack = cullMode === 'none' ? cache.lastCullFaceBack : cullMode === 'back';
  if (cache.lastCullFace !== cullFace) {
    if (cullFace) {
      gl.enable(gl.CULL_FACE);
    } else {
      gl.disable(gl.CULL_FACE);
    }
    cache.lastCullFace = cullFace;
  }

  if (cullFace === true && cache.lastFrontFaceCCW !== cullFrontFaceCCW) {
    if (cullFrontFaceCCW) {
      gl.frontFace(gl.CCW);
    } else {
      gl.frontFace(gl.CW);
    }
    cache.lastFrontFaceCCW = cullFrontFaceCCW;
  }

  if (cullFaceBack !== cache.lastCullFaceBack) {
    if (cullFaceBack) {
      gl.cullFace(gl.BACK);
    } else {
      gl.cullFace(gl.FRONT);
    }
    cache.lastCullFaceBack = cullFaceBack;
  }
}

/**
 * Configures blending settings for the WebGL context based on material properties.
 * Handles enabling/disabling blending and setting blend equation and function parameters.
 *
 * @param cache - The WebGL state cache for the current engine
 * @param material - The material containing blending configuration
 * @param gl - The WebGL rendering context
 */
function setBlendSettings(cache: WebGLStateCache, material: Material, gl: WebGLRenderingContext) {
  const isBlendMode = material.isBlend();
  if (cache.lastIsTransparentMode !== isBlendMode) {
    if (isBlendMode) {
      gl.enable(gl.BLEND);
    } else {
      gl.disable(gl.BLEND);
    }
    cache.lastIsTransparentMode = isBlendMode;
  }

  if (material.alphaMode === AlphaMode.Blend) {
    const { blendColor, blendAlpha } = material.renderState;
    setBlendEquationMode(cache, blendColor.operation.index, blendAlpha.operation.index, gl);
    setBlendFuncSrcFactor(
      cache,
      blendColor.srcFactor.index,
      blendColor.dstFactor.index,
      blendAlpha.srcFactor.index,
      blendAlpha.dstFactor.index,
      gl
    );
  }
}

/**
 * Sets the blend equation mode for RGB and alpha channels separately.
 * Only updates WebGL state when values differ from previously set values.
 *
 * @param cache - The WebGL state cache for the current engine
 * @param blendEquationMode - The blend equation mode for RGB channels
 * @param blendEquationModeAlpha - The blend equation mode for alpha channel
 * @param gl - The WebGL rendering context
 */
function setBlendEquationMode(
  cache: WebGLStateCache,
  blendEquationMode: number,
  blendEquationModeAlpha: number,
  gl: WebGLRenderingContext
) {
  if (
    cache.lastBlendEquationMode !== blendEquationMode ||
    cache.lastBlendEquationModeAlpha !== blendEquationModeAlpha
  ) {
    gl.blendEquationSeparate(blendEquationMode, blendEquationModeAlpha);
    cache.lastBlendEquationMode = blendEquationMode;
    cache.lastBlendEquationModeAlpha = blendEquationModeAlpha;
  }
}

/**
 * Sets the blend function source and destination factors for RGB and alpha channels.
 * Only updates WebGL state when values differ from previously set values.
 *
 * @param cache - The WebGL state cache for the current engine
 * @param blendFuncSrcFactor - Source factor for RGB channels
 * @param blendFuncDstFactor - Destination factor for RGB channels
 * @param blendFuncAlphaSrcFactor - Source factor for alpha channel
 * @param blendFuncAlphaDstFactor - Destination factor for alpha channel
 * @param gl - The WebGL rendering context
 */
function setBlendFuncSrcFactor(
  cache: WebGLStateCache,
  blendFuncSrcFactor: number,
  blendFuncDstFactor: number,
  blendFuncAlphaSrcFactor: number,
  blendFuncAlphaDstFactor: number,
  gl: WebGLRenderingContext
) {
  if (
    cache.lastBlendFuncSrcFactor !== blendFuncSrcFactor ||
    cache.lastBlendFuncDstFactor !== blendFuncDstFactor ||
    cache.lastBlendFuncAlphaSrcFactor !== blendFuncAlphaSrcFactor ||
    cache.lastBlendFuncAlphaDstFactor !== blendFuncAlphaDstFactor
  ) {
    gl.blendFuncSeparate(blendFuncSrcFactor, blendFuncDstFactor, blendFuncAlphaSrcFactor, blendFuncAlphaDstFactor);
    cache.lastBlendFuncSrcFactor = blendFuncSrcFactor;
    cache.lastBlendFuncDstFactor = blendFuncDstFactor;
    cache.lastBlendFuncAlphaSrcFactor = blendFuncAlphaSrcFactor;
    cache.lastBlendFuncAlphaDstFactor = blendFuncAlphaDstFactor;
  }
}

/**
 * Configures alpha-to-coverage multisampling setting based on material properties.
 * Only updates WebGL state when the value differs from the last set value.
 *
 * @param cache - The WebGL state cache for the current engine
 * @param material - The material containing alpha-to-coverage configuration
 * @param gl - The WebGL rendering context
 */
function setAlphaToCoverage(cache: WebGLStateCache, material: Material, gl: WebGLRenderingContext) {
  const alphaToCoverage = material.renderState.alphaToCoverage;
  if (alphaToCoverage !== cache.lastAlphaToCoverage) {
    if (alphaToCoverage) {
      gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    } else {
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    }
    cache.lastAlphaToCoverage = alphaToCoverage;
  }
}

/**
 * Sets the color write mask to control which color channels are written to the framebuffer.
 * Only updates WebGL state when values differ from previously set values.
 *
 * @param cache - The WebGL state cache for the current engine
 * @param material - The material containing color write mask configuration
 * @param gl - The WebGL rendering context
 */
function setColorWriteMask(cache: WebGLStateCache, material: Material, gl: WebGLRenderingContext) {
  const colorWriteMask = material.renderState.colorWriteMask;
  if (
    cache.lastColorWriteMask == null ||
    colorWriteMask[0] !== cache.lastColorWriteMask[0] ||
    colorWriteMask[1] !== cache.lastColorWriteMask[1] ||
    colorWriteMask[2] !== cache.lastColorWriteMask[2] ||
    colorWriteMask[3] !== cache.lastColorWriteMask[3]
  ) {
    gl.colorMask(colorWriteMask[0], colorWriteMask[1], colorWriteMask[2], colorWriteMask[3]);
    cache.lastColorWriteMask = colorWriteMask;
  }
}

/**
 * Gets the viewport configuration for the given render pass.
 * If the render pass doesn't specify a viewport, returns the default viewport from the WebGL context.
 *
 * @param engine - The engine instance
 * @param renderPass - The render pass to get viewport for
 * @returns The viewport as a Vector4 containing [x, y, width, height]
 */
function getViewport(engine: Engine, renderPass: RenderPass) {
  const webglResourceRepository = engine.webglResourceRepository;
  let viewport = renderPass.getViewport() as Vector4;
  if (viewport == null) {
    viewport = webglResourceRepository.currentWebGLContextWrapper!.defaultViewport;
  }
  return viewport!;
}

/**
 * Sets the viewport for VR rendering based on the specified display index.
 * Only applies viewport changes when in WebXR mode.
 *
 * @param engine - The engine instance
 * @param renderPass - The render pass being processed
 * @param displayIdx - The index of the display/eye (0 for left eye, 1 for right eye)
 */
function setVRViewport(engine: Engine, _renderPass: RenderPass, displayIdx: Index) {
  const webglResourceRepository = engine.webglResourceRepository;
  const webxrSystem = engine._webXRSystemIfEnabled;
  if (webxrSystem?.isWebXRMode) {
    webglResourceRepository.setViewport(engine, webxrSystem._getViewportAt(displayIdx));
  }
}

/**
 * Determines the number of displays/eyes to render for based on VR mode and configuration.
 * Returns 1 for non-VR mode, multiview VR, or non-main VR passes.
 * Returns 2 for standard stereo VR rendering on main passes.
 *
 * @param isVRMainPass - Whether this is a main VR rendering pass
 * @param webxrSystem - The WebXR system instance
 * @returns 1 or 2 depending on the rendering configuration
 */
function getDisplayCount(isVRMainPass: boolean, webxrSystem: WebXRSystem | undefined): 1 | 2 {
  if (webxrSystem?.isWebXRMode) {
    if (webxrSystem.isMultiView()) {
      return 1;
    }
    if (isVRMainPass) {
      return 2;
    }
    return 1;
  }
  return 1;
}

/**
 * Determines if the given render pass is a VR main rendering pass.
 * A VR main pass is one that renders to VR displays when WebXR mode is active.
 *
 * @param renderPass - The render pass to check
 * @returns True if this is a VR main pass, false otherwise
 */
function isVrMainPass(engine: Engine, renderPass: RenderPass) {
  const webxrSystem = engine._webXRSystemIfEnabled;
  const isVRMainPass = (webxrSystem?.isWebXRMode ?? false) && renderPass.isVrRendering;
  return isVRMainPass;
}

/**
 * Returns shader semantics information for point sprite rendering.
 * Provides configuration for point size and distance attenuation parameters.
 *
 * @returns Array of shader semantic information objects for point sprites
 */
function getPointSpriteShaderSemanticsInfoArray() {
  return [
    {
      semantic: 'pointSize',
      compositionType: CompositionType.Scalar,
      componentType: ComponentType.Float,
      stage: ShaderType.PixelShader,
      initialValue: Scalar.fromCopyNumber(30.0),
      min: 0,
      max: Number.MAX_VALUE,
      isInternalSetting: false,
    },
    {
      semantic: 'pointDistanceAttenuation',
      compositionType: CompositionType.Vec3,
      componentType: ComponentType.Float,
      stage: ShaderType.PixelShader,
      initialValue: Vector3.fromCopyArray([0.0, 0.1, 0.01]),
      min: 0,
      max: 1,
      isInternalSetting: false,
    },
  ];
}

/**
 * Sets up and compiles shader programs for the given material and primitive.
 * Handles shader compilation errors by backing up and restoring valid materials.
 * If shader compilation fails, attempts to restore from a backup and retry.
 *
 * @param material - The material requiring shader setup
 * @param primitive - The primitive that will use the material
 * @param webglStrategy - The WebGL strategy for shader compilation
 */
export function setupShaderProgram(material: Material, primitive: Primitive, webglStrategy: WebGLStrategy): void {
  if (material == null) {
    return;
  }

  if (material.isShaderProgramReady(primitive)) {
    return;
  }

  try {
    primitive?._backupMaterial();
    webglStrategy.setupShaderForMaterial(material, primitive);
  } catch (e) {
    // It is possible that a shader compilation error may occur, for example, in the middle of shader editing.
    // In this case, restore the shaders from a backup of the valid material.
    console.log(e);
    primitive?._restoreMaterial();
    webglStrategy.setupShaderForMaterial(material, primitive);
  }
}

/**
 * Common WebGL strategy methods for rendering operations.
 * Provides utilities for WebGL parameter management, VR rendering support,
 * and shader semantics configuration.
 */
export default Object.freeze({
  setWebGLParameters,
  setDepthWriteAllowed,
  setDepthState,
  resetDepthState,
  setStencilReference,
  setStencilState,
  resetStencilState,
  setVRViewport,
  getViewport,
  getDisplayCount,
  isVrMainPass,
  getPointSpriteShaderSemanticsInfoArray,
});
