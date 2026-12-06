import type { IndexOf4Bytes, IndexOf16Bytes } from '../../types/CommonTypes';
import { type CompositionTypeEnum } from '../definitions/CompositionType';
import type { ShaderSemanticsName } from '../definitions/ShaderSemantics';
import type { ShaderSemanticsInfo } from '../definitions/ShaderSemanticsInfo';
import type { Engine } from '../system/Engine';
/**
 * Layout of the material and global shader properties in the GPU instance data
 * (the data texture in WebGL, the storage buffer in WebGPU).
 *
 * The GLSL and WGSL accessor generators (`get_<semantic>()`) and the debug decoder
 * (`webgl/debug/BufferLayoutDecoder`) all read the data through this module, so they
 * cannot disagree on where a value is or how it is fetched.
 *
 * Layout of a property:
 * - Each material type is split into buffer views of `materialCountPerBufferView` materials.
 *   `offsets[bufferView]` is where the property starts in each buffer view, in vec4 units.
 * - A material instance occupies `instanceSize` vec4s (`instanceSizeInScalar` scalars).
 * - An array element occupies `vec4Size` vec4s, or `scalarSize` scalars for the helpers
 *   that read values that are not 16-byte aligned.
 * - Global properties have a single offset and use instance 0.
 */
/**
 * The `fetch*` helper (defined in the prerequisites shader chunk of both backends) that reads
 * a property, and the index it takes.
 */
export type ShaderPropertyFetch = {
    /** Name of the helper function. */
    functionName: string;
    /** Shader variable of the index: `vec4_idx` (16-byte units) or `scalar_idx` (4-byte units). */
    index: 'vec4_idx' | 'scalar_idx';
};
/**
 * Returns how a property of the given composition type is fetched,
 * or `undefined` if the type cannot be stored in the GPU instance data.
 */
export declare function getShaderPropertyFetch(compositionType: CompositionTypeEnum): ShaderPropertyFetch | undefined;
/**
 * Sizes that the index of a property is computed from.
 */
export type ShaderPropertyStrides = {
    /** Whether the property is an array (indexed with `idxOfArray`). */
    isArray: boolean;
    /** Size of one value (one array element), in vec4 units. */
    vec4Size: IndexOf16Bytes;
    /** Number of scalars of one value (one array element), without padding. */
    scalarSize: IndexOf4Bytes;
    /** Size of the property of one material instance (all array elements), in vec4 units. */
    instanceSize: IndexOf16Bytes;
    /** Size of the property of one material instance in scalars, with each value padded to a vec4. */
    instanceSizeInScalar: IndexOf4Bytes;
};
/**
 * Returns the strides of a property. Arrays without `arrayLength` are treated as one element long.
 */
export declare function getShaderPropertyStrides(info: ShaderSemanticsInfo): ShaderPropertyStrides;
/**
 * Returns the indices that the generated accessors compute (`vec4_idx` and `scalar_idx`) for one value.
 * The GLSL and WGSL generators emit the same formula as shader expressions.
 *
 * @param strides - Strides of the property
 * @param baseOffset - Where the property starts in the buffer view, in vec4 units
 * @param instanceIndex - Index of the instance within the buffer view (0 for global properties)
 * @param elementIndex - Index of the array element (0 for non-array properties)
 * @returns `scalarIndex` is only read by the shaders for arrays; for other properties it is `vec4Index * 4`
 */
export declare function computeShaderPropertyIndices(strides: ShaderPropertyStrides, baseOffset: IndexOf16Bytes, instanceIndex: number, elementIndex: number): {
    vec4Index: IndexOf16Bytes;
    scalarIndex: IndexOf4Bytes;
};
/**
 * Returns where a material property starts in each buffer view of the material type, in vec4 units.
 */
export declare function getMaterialPropertyOffsets(engine: Engine, materialTypeName: string, semantic: ShaderSemanticsName): IndexOf16Bytes[];
/**
 * Returns where a global property starts, in vec4 units, or -1 if it is not registered.
 */
export declare function getGlobalPropertyOffset(engine: Engine, semantic: ShaderSemanticsName): IndexOf16Bytes;
