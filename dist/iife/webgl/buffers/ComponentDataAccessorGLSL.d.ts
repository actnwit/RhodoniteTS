import { type ShaderTypeEnum } from '../../foundation/definitions/ShaderType';
import type { Engine } from '../../foundation/system/Engine';
/**
 * method definitions for component data access for data texture-based rendering.
 * Provides GLSL functions for accessing component data through data textures.
 * @param shaderType - The shader type (VertexShader or PixelShader)
 * @returns GLSL shader code string for the component data access method definitions
 */
export declare function getGlslComponentDataAccessors(engine: Engine, shaderType: ShaderTypeEnum): string;
