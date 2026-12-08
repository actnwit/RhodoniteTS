import { type ShaderTypeEnum } from '../../foundation/definitions/ShaderType';
import type { Engine } from '../../foundation/system/Engine';
/**
 * Generates vertex shader method definitions for storage buffer access.
 * These methods provide standardized access to transform matrices, visibility flags,
 * and morphing functionality in vertex shaders.
 *
 * @returns WGSL shader code containing helper functions for storage buffer access
 */
export declare function getVertexShaderMethodDefinitions_storageBuffer(engine: Engine, shaderType: ShaderTypeEnum): string;
/**
 * Generates the morphed position getters (blend shapes) used by the vertex shaders.
 * With `Engine._isPreviousMorphWeightsEnabled`, it also declares the getter of the previous frame's morphed
 * position for the motion vectors of temporal anti-aliasing.
 */
export declare function getMorphedPositionGetter(engine: Engine): string;
