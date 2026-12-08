import type { ShaderSemanticsInfo } from '../../foundation/definitions/ShaderSemanticsInfo';
import type { Engine } from '../../foundation/system/Engine';
/**
 * Returns the WGSL accessor (or texture bindings) of a material property.
 * The instance ID is the material's SID.
 */
export declare function getWgslMaterialPropertyAccessor(engine: Engine, materialTypeName: string, info: ShaderSemanticsInfo): string;
/**
 * Returns the WGSL accessor (or texture bindings) of a global property.
 */
export declare function getWgslGlobalPropertyAccessor(engine: Engine, info: ShaderSemanticsInfo): string;
