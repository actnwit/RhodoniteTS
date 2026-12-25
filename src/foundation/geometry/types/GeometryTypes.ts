import type { MeshComponent, Primitive } from '../../../import';
import type { MeshUID } from '../../../types/CommonTypes';
import type { RaymarchingComponent } from '../../components/Raymarching/RaymarchingComponent';
import type { IVector3 } from '../../math/IVector';

/**
 * Result of a basic raycast operation against geometry.
 */
export interface RaycastResult {
  result: boolean;
  data?: {
    t: number; // t must be set valid value if result is true
    u: number; // intersected position in the triangle
    v: number; // intersected position in the triangle
  };
}

/**
 * Extended raycast result that includes the intersection position in world space.
 */
export interface RaycastResultEx1 {
  result: boolean;
  data?: {
    t: number; // t must be set valid value if result is true
    u: number; // intersected position in the triangle
    v: number; // intersected position in the triangle
    position: IVector3; // position must be set valid value if result is true
  };
}

/**
 * Extended raycast result that includes the intersection position and the selected component.
 * Exactly one of selectedMeshComponent and selectedRaymarchingComponent is set when result is true.
 */
export interface RaycastResultEx2 {
  result: boolean;
  data?: {
    t: number; // t must be set valid value if result is true
    u: number; // intersected position in the triangle
    v: number; // intersected position in the triangle
    position: IVector3; // position must be set valid value if result is true
    selectedMeshComponent?: MeshComponent;
    selectedRaymarchingComponent?: RaymarchingComponent;
  };
}

/**
 * Primitive sort key used for depth sorting and rendering order optimization.
 *
 * See: http://realtimecollisiondetection.net/blog/?p=86
 *
 * Bit Field Layout (lower 25 bits of the sort key from LSB):
 * --- 0
 *  3 bits: Primitive Type (0: POINTS, 1: LINES, 2: LINE_LOOP, 3: LINE_STRIP, 4: TRIANGLES, 5: TRIANGLE_STRIP, 6: TRIANGLE_FAN)
 * 10 bits: Material UID
 * 10 bits: Render queue (larger value draws later inside the same translucency bucket)
 *  2 bits: Translucency type (0: Opaque, 1: Translucent, 2: Blend with ZWrite, 3: Blend without ZWrite)
 * --- 24
 *
 * Depth Field:
 * 32 bits: Depth
 *
 * Sorting compares the sort key first and, for blend primitives, uses the view depth as the tiebreak.
 * Blend primitives zero their Material UID and Primitive Type bits, so within
 * a blend bucket the sort keys are equal and the depth tiebreak orders them
 * back-to-front. The Render Queue bits stay usable as an explicit override
 * inside a bucket.
 */
export type PrimitiveSortKey = number;
export const PrimitiveSortKey_BitLength_TranslucencyType = 2;
export const PrimitiveSortKey_BitLength_Material = 10;
export const PrimitiveSortKey_BitLength_PrimitiveType = 3;
export const PrimitiveSortKey_BitLength_RenderQueue = 10;

export const PrimitiveSortKey_BitOffset_PrimitiveType = 0;
export const PrimitiveSortKey_BitOffset_Material = PrimitiveSortKey_BitLength_PrimitiveType;
export const PrimitiveSortKey_BitOffset_RenderQueue =
  PrimitiveSortKey_BitLength_PrimitiveType + PrimitiveSortKey_BitLength_Material;
export const PrimitiveSortKey_BitOffset_TranslucencyType =
  PrimitiveSortKey_BitLength_PrimitiveType +
  PrimitiveSortKey_BitLength_Material +
  PrimitiveSortKey_BitLength_RenderQueue;

export type PrimitiveSortKeyLength =
  | typeof PrimitiveSortKey_BitLength_Material
  | typeof PrimitiveSortKey_BitLength_TranslucencyType
  | typeof PrimitiveSortKey_BitLength_PrimitiveType
  | typeof PrimitiveSortKey_BitLength_RenderQueue;
export type PrimitiveSortKeyOffset =
  | typeof PrimitiveSortKey_BitOffset_Material
  | typeof PrimitiveSortKey_BitOffset_TranslucencyType
  | typeof PrimitiveSortKey_BitOffset_RenderQueue;

export const PrimitiveSortKey_BitLength_Depth = 32;

/**
 * Interface representing a mesh with a unique identifier.
 */
export interface IMesh {
  meshUID: MeshUID;
}

// export function isTranslucent(primitive: Primitive) {
//   return primitive._sortkey & 0b00000000_00000000_00000000_00000001;
// }

/**
 * Reads bits from a primitive's sort key at the specified offset with the given length.
 * @param primitive - The primitive to read bits from
 * @param offset - The bit offset to start reading from
 * @param length - The number of bits to read
 * @returns The extracted bits as a number
 */
function readBits(primitive: Primitive, offset: PrimitiveSortKeyOffset, length: PrimitiveSortKeyLength) {
  // Creates a mask with the specified bit length
  let mask = (1 << length) - 1;
  // Read data from a specified offset
  return (primitive._sortkey >> offset) & mask;
}

// const translucencyBitOffset = PrimitiveSortKey_BitOffset_TranslucencyType + 1;
// export function isTranslucent(primitive: Primitive) {
//   return (primitive._sortkey >> translucencyBitOffset) & 1;
// }

/**
 * Checks if the primitive uses blending (either with or without Z-write).
 * @param primitive - The primitive to check
 * @returns True if the primitive uses blending, false otherwise
 */
export function isBlend(primitive: Primitive) {
  const bit = readBits(
    primitive,
    PrimitiveSortKey_BitOffset_TranslucencyType,
    PrimitiveSortKey_BitLength_TranslucencyType
  );
  return (
    bit === 2 || bit === 3 // blend
  );
}

/**
 * Checks if the primitive uses blending with Z-write enabled.
 * @param primitive - The primitive to check
 * @returns True if the primitive uses blending with Z-write, false otherwise
 */
export function isBlendWithZWrite(primitive: Primitive) {
  const bit = readBits(
    primitive,
    PrimitiveSortKey_BitOffset_TranslucencyType,
    PrimitiveSortKey_BitLength_TranslucencyType
  );
  return bit === 2; // blend with ZWrite
}

/**
 * Checks if the primitive uses blending without Z-write (depth writing disabled).
 * @param primitive - The primitive to check
 * @returns True if the primitive uses blending without Z-write, false otherwise
 */
export function isBlendWithoutZWrite(primitive: Primitive) {
  const bit = readBits(
    primitive,
    PrimitiveSortKey_BitOffset_TranslucencyType,
    PrimitiveSortKey_BitLength_TranslucencyType
  );
  return bit === 3; // blend without ZWrite
}

/**
 * Checks if the primitive is translucent (partially transparent).
 * @param primitive - The primitive to check
 * @returns True if the primitive is translucent, false otherwise
 */
export function isTranslucent(primitive: Primitive) {
  return (
    readBits(primitive, PrimitiveSortKey_BitOffset_TranslucencyType, PrimitiveSortKey_BitLength_TranslucencyType) === 1 // translucent
  );
}

/**
 * Checks if the primitive is opaque (fully solid, not transparent).
 * @param primitive - The primitive to check
 * @returns True if the primitive is opaque, false otherwise
 */
export function isOpaque(primitive: Primitive) {
  return (
    readBits(primitive, PrimitiveSortKey_BitOffset_TranslucencyType, PrimitiveSortKey_BitLength_TranslucencyType) === 0 // opaque
  );
}
