import type { ShaderSemanticsInfo } from '../../foundation/definitions/ShaderSemanticsInfo';
import type { Engine } from '../../foundation/system/Engine';
/**
 * Returns the GLSL accessor of a material property.
 * The instance ID is the material's SID.
 */
export declare function getGlslMaterialPropertyAccessor(engine: Engine, materialTypeName: string, info: ShaderSemanticsInfo): string;
/**
 * Returns the GLSL accessor of a global property.
 */
export declare function getGlslGlobalPropertyAccessor(engine: Engine, info: ShaderSemanticsInfo): string;
