import type { ShaderSemanticsInfo } from '../../definitions/ShaderSemanticsInfo';
import type { Engine } from '../../system/Engine';
import { type ParamBackend, type ParamDef, type ParamKind, type ValueParamDef } from './MaterialParams';
/**
 * Returns the array length of a value parameter (undefined for non-array kinds).
 */
export declare function resolveArrayLength(engine: Engine, def: ValueParamDef): number | undefined;
/**
 * Returns whether a parameter is declared for the backend.
 */
export declare function isParamDeclaredFor(def: ParamDef, backend: ParamBackend): boolean;
/**
 * Creates the `ShaderSemanticsInfo` of a parameter for the backend.
 *
 * @param textureSlot - The slot of a texture parameter (WebGL2 texture unit, WebGPU binding), which the material type
 *   variant assigns. -1 lets `AbstractMaterialContent.setShaderSemanticsInfoArray` pick a free slot.
 */
export declare function createShaderSemanticsInfo(engine: Engine, name: string, def: ParamDef, backend: ParamBackend, textureSlot?: number): ShaderSemanticsInfo;
/** The number of scalars of a value parameter (all elements of an array parameter). */
export declare function getValueParamScalarCount(kind: ParamKind, arrayLength: number | undefined): number;
