import type { Primitive } from '../../foundation/geometry/Primitive';
import type { Material } from '../../foundation/materials/core/Material';
import { Scalar } from '../../foundation/math/Scalar';
import { Vector3 } from '../../foundation/math/Vector3';
import type { Vector4 } from '../../foundation/math/Vector4';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import type { Index } from '../../types/CommonTypes';
import type { WebXRSystem } from '../../xr/WebXRSystem';
import type { WebGLStrategy } from './WebGLStrategy';
/**
 * Cleans up WebGL state cache for a specific Engine instance.
 * This should be called when the Engine is destroyed.
 * @param engine - The Engine instance being destroyed
 * @internal Called from Engine.destroy()
 */
export declare function _cleanupWebGLStatesCacheForEngine(engine: Engine): void;
/**
 * Sets WebGL rendering parameters for the given material.
 * This includes culling, blending, alpha-to-coverage, and color write mask settings.
 *
 * @param engine - The engine instance
 * @param material - The material containing rendering parameters to apply
 * @param gl - The WebGL rendering context
 */
declare function setWebGLParameters(engine: Engine, material: Material, gl: WebGLRenderingContext): void;
/**
 * Sets whether the draws that follow may write depth (the render pass's depth write mask and render queue); each draw
 * combines it with its material's `renderState.depthWrite` ({@link setDepthState}). The applied depth state is
 * forgotten, so that the next draw applies it again even if other code changed it in between.
 *
 * @param engine - The engine instance
 * @param allowed - Whether depth may be written
 */
declare function setDepthWriteAllowed(engine: Engine, allowed: boolean): void;
/**
 * Restores the default depth state (depth writes on, `gl.LESS`) at the end of a render pass, for the clears of the next
 * pass and for other renderers.
 *
 * @param engine - The engine instance
 * @param gl - The WebGL rendering context
 */
declare function resetDepthState(engine: Engine, gl: WebGLRenderingContext): void;
/**
 * Sets the stencil reference of the draws that follow (the render pass's `stencilReference`).
 *
 * @param engine - The engine instance
 * @param reference - The stencil reference
 */
declare function setStencilReference(engine: Engine, reference: number): void;
/**
 * Restores the default stencil state (the test disabled, all bits writable) at the end of a render pass and before a
 * stencil clear, which the stencil write mask also masks.
 *
 * @param engine - The engine instance
 * @param gl - The WebGL rendering context
 */
declare function resetStencilState(engine: Engine, gl: WebGLRenderingContext): void;
/**
 * Applies the stencil state of a material for a draw. Without a stencil buffer the test always passes and nothing is
 * written, as on WebGPU.
 *
 * @param engine - The engine instance
 * @param material - The material to draw with
 * @param gl - The WebGL rendering context
 */
declare function setStencilState(engine: Engine, material: Material, gl: WebGLRenderingContext): void;
/**
 * Applies the depth function and depth mask of a material for a draw. Called for every draw (not only when the
 * material changes), since the depth writes the render pass allows change between its queues.
 *
 * @param engine - The engine instance
 * @param material - The material to draw with
 * @param gl - The WebGL rendering context
 */
declare function setDepthState(engine: Engine, material: Material, gl: WebGLRenderingContext): void;
/**
 * Gets the viewport configuration for the given render pass.
 * If the render pass doesn't specify a viewport, returns the default viewport from the WebGL context.
 *
 * @param engine - The engine instance
 * @param renderPass - The render pass to get viewport for
 * @returns The viewport as a Vector4 containing [x, y, width, height]
 */
declare function getViewport(engine: Engine, renderPass: RenderPass): Vector4;
/**
 * Sets the viewport for VR rendering based on the specified display index.
 * Only applies viewport changes when in WebXR mode.
 *
 * @param engine - The engine instance
 * @param renderPass - The render pass being processed
 * @param displayIdx - The index of the display/eye (0 for left eye, 1 for right eye)
 */
declare function setVRViewport(engine: Engine, _renderPass: RenderPass, displayIdx: Index): void;
/**
 * Determines the number of displays/eyes to render for based on VR mode and configuration.
 * Returns 1 for non-VR mode, multiview VR, or non-main VR passes.
 * Returns 2 for standard stereo VR rendering on main passes.
 *
 * @param isVRMainPass - Whether this is a main VR rendering pass
 * @param webxrSystem - The WebXR system instance
 * @returns 1 or 2 depending on the rendering configuration
 */
declare function getDisplayCount(isVRMainPass: boolean, webxrSystem: WebXRSystem | undefined): 1 | 2;
/**
 * Determines if the given render pass is a VR main rendering pass.
 * A VR main pass is one that renders to VR displays when WebXR mode is active.
 *
 * @param renderPass - The render pass to check
 * @returns True if this is a VR main pass, false otherwise
 */
declare function isVrMainPass(engine: Engine, renderPass: RenderPass): boolean;
/**
 * Returns shader semantics information for point sprite rendering.
 * Provides configuration for point size and distance attenuation parameters.
 *
 * @returns Array of shader semantic information objects for point sprites
 */
declare function getPointSpriteShaderSemanticsInfoArray(): ({
    semantic: string;
    compositionType: {
        toString(): string;
        toJSON(): number;
        readonly __numberOfComponents: number;
        readonly __glslStr: string;
        readonly __hlslStr: string;
        readonly __webgpuStr: string;
        readonly __wgslStr: string;
        readonly __isArray: boolean;
        readonly __vec4SizeOfProperty: import("../..").IndexOf16Bytes;
        readonly __dummyStr: "SCALAR";
        get webgpu(): string;
        get wgsl(): string;
        getNumberOfComponents(): import("../..").Count;
        getGlslStr(componentType: import("../..").ComponentTypeEnum): string;
        getGlslInitialValue(componentType: import("../..").ComponentTypeEnum): string;
        getWgslInitialValue(componentType: import("../..").ComponentTypeEnum): string;
        toWGSLType(componentType: import("../..").ComponentTypeEnum): string;
        getVec4SizeOfProperty(): import("../..").IndexOf16Bytes;
        readonly index: number;
        readonly symbol: symbol;
        readonly str: string;
    };
    componentType: import("../..").ComponentTypeClass<"FLOAT">;
    stage: import("../..").EnumIO;
    initialValue: Scalar;
    min: number;
    max: number;
    isInternalSetting: boolean;
} | {
    semantic: string;
    compositionType: {
        toString(): string;
        toJSON(): number;
        readonly __numberOfComponents: number;
        readonly __glslStr: string;
        readonly __hlslStr: string;
        readonly __webgpuStr: string;
        readonly __wgslStr: string;
        readonly __isArray: boolean;
        readonly __vec4SizeOfProperty: import("../..").IndexOf16Bytes;
        readonly __dummyStr: "VEC3";
        get webgpu(): string;
        get wgsl(): string;
        getNumberOfComponents(): import("../..").Count;
        getGlslStr(componentType: import("../..").ComponentTypeEnum): string;
        getGlslInitialValue(componentType: import("../..").ComponentTypeEnum): string;
        getWgslInitialValue(componentType: import("../..").ComponentTypeEnum): string;
        toWGSLType(componentType: import("../..").ComponentTypeEnum): string;
        getVec4SizeOfProperty(): import("../..").IndexOf16Bytes;
        readonly index: number;
        readonly symbol: symbol;
        readonly str: string;
    };
    componentType: import("../..").ComponentTypeClass<"FLOAT">;
    stage: import("../..").EnumIO;
    initialValue: Vector3;
    min: number;
    max: number;
    isInternalSetting: boolean;
})[];
/**
 * Sets up and compiles shader programs for the given material and primitive.
 * Handles shader compilation errors by backing up and restoring valid materials.
 * If shader compilation fails, attempts to restore from a backup and retry.
 *
 * @param material - The material requiring shader setup
 * @param primitive - The primitive that will use the material
 * @param webglStrategy - The WebGL strategy for shader compilation
 */
export declare function setupShaderProgram(material: Material, primitive: Primitive, webglStrategy: WebGLStrategy): void;
/**
 * Common WebGL strategy methods for rendering operations.
 * Provides utilities for WebGL parameter management, VR rendering support,
 * and shader semantics configuration.
 */
declare const _default: Readonly<{
    setWebGLParameters: typeof setWebGLParameters;
    setDepthWriteAllowed: typeof setDepthWriteAllowed;
    setDepthState: typeof setDepthState;
    resetDepthState: typeof resetDepthState;
    setStencilReference: typeof setStencilReference;
    setStencilState: typeof setStencilState;
    resetStencilState: typeof resetStencilState;
    setVRViewport: typeof setVRViewport;
    getViewport: typeof getViewport;
    getDisplayCount: typeof getDisplayCount;
    isVrMainPass: typeof isVrMainPass;
    getPointSpriteShaderSemanticsInfoArray: typeof getPointSpriteShaderSemanticsInfoArray;
}>;
export default _default;
