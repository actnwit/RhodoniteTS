import { ComponentType } from '../../foundation/definitions/ComponentType';
import type { Accessor } from '../../foundation/memory/Accessor';

const EmptyAccessOption = {};

/**
 * Reads the components of the vertex attributes as the vertex fetch of the GPU does
 * (WebGpuResourceRepository.__getVertexFormat): a normalized 8 or 16 bit accessor with 2 or 4 components is
 * converted to [0, 1] / [-1, 1], the other values are read as they are. The missing components are (0, 0, 0, 1).
 */
export class AttributeReader {
  private __accessor?: Accessor;
  private __componentCount = 0;
  private __byteSize = 4;
  private __scale = 1;
  private __isSigned = false;
  private __isNormalized = false;

  constructor(accessor: Accessor | undefined) {
    this.__accessor = accessor;
    if (accessor === undefined) {
      return;
    }
    this.__componentCount = Math.min(accessor.numberOfComponents, 4);
    this.__byteSize = accessor.componentSizeInBytes;
    const componentType = accessor.componentType;
    const hasNormalizedFormat = accessor.numberOfComponents === 2 || accessor.numberOfComponents === 4;
    if (accessor.normalized && hasNormalizedFormat) {
      if (componentType === ComponentType.UnsignedByte) {
        this.__isNormalized = true;
        this.__scale = 255;
      } else if (componentType === ComponentType.Byte) {
        this.__isNormalized = true;
        this.__scale = 127;
        this.__isSigned = true;
      } else if (componentType === ComponentType.UnsignedShort) {
        this.__isNormalized = true;
        this.__scale = 65535;
      } else if (componentType === ComponentType.Short) {
        this.__isNormalized = true;
        this.__scale = 32767;
        this.__isSigned = true;
      }
    }
  }

  get exists() {
    return this.__accessor !== undefined;
  }

  /** Reads the component `c` of the element `i`. */
  read(i: number, c: number): number {
    const accessor = this.__accessor;
    if (accessor === undefined || c >= this.__componentCount) {
      return c === 3 ? 1 : 0;
    }
    const value = accessor.getScalarAt(i, c * this.__byteSize, EmptyAccessOption);
    if (!this.__isNormalized) {
      return value;
    }
    const normalized = value / this.__scale;
    return this.__isSigned ? Math.max(normalized, -1) : normalized;
  }
}
