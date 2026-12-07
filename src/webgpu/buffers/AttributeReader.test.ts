import { describe, expect, test, vi } from 'vitest';
import { ComponentType, type ComponentTypeEnum } from '../../foundation/definitions/ComponentType';
import { AttributeReader } from './AttributeReader';

/** An accessor whose components are read from a flat array. */
function accessor({
  numberOfComponents = 4,
  componentSizeInBytes = 4,
  componentType = ComponentType.Float,
  normalized = false,
  values = [] as number[],
}: {
  numberOfComponents?: number;
  componentSizeInBytes?: number;
  componentType?: ComponentTypeEnum;
  normalized?: boolean;
  values?: number[];
} = {}) {
  return {
    numberOfComponents,
    componentSizeInBytes,
    componentType,
    normalized,
    getScalarAt: vi.fn((i: number, byteOffset: number) => {
      const component = byteOffset / componentSizeInBytes;
      return values[i * numberOfComponents + component] ?? 0;
    }),
  } as any;
}

describe('AttributeReader', () => {
  test('reports no value for a missing accessor', () => {
    const reader = new AttributeReader(undefined);

    expect(reader.exists).toBe(false);
    expect(reader.read(0, 0)).toBe(0);
    expect(reader.read(0, 3)).toBe(1);
  });

  test('reads the components of an unnormalized accessor', () => {
    const source = accessor({ numberOfComponents: 3, values: [1, 2, 3, 4, 5, 6] });
    const reader = new AttributeReader(source);

    expect(reader.exists).toBe(true);
    expect(reader.read(0, 0)).toBe(1);
    expect(reader.read(1, 2)).toBe(6);
    // The missing components are (0, 0, 0, 1).
    expect(reader.read(0, 3)).toBe(1);
    expect(reader.read(0, 4)).toBe(0);
    expect(source.getScalarAt).toHaveBeenCalledWith(1, 2 * 4, {});
  });

  test('normalizes the unsigned byte components to [0, 1]', () => {
    const reader = new AttributeReader(
      accessor({
        numberOfComponents: 4,
        componentSizeInBytes: 1,
        componentType: ComponentType.UnsignedByte,
        normalized: true,
        values: [0, 127, 255, 10],
      })
    );

    expect(reader.read(0, 0)).toBe(0);
    expect(reader.read(0, 2)).toBe(1);
  });

  test('normalizes the signed byte and short components and clamps them to [-1, 1]', () => {
    const bytes = new AttributeReader(
      accessor({
        numberOfComponents: 2,
        componentSizeInBytes: 1,
        componentType: ComponentType.Byte,
        normalized: true,
        values: [-128, 127],
      })
    );
    expect(bytes.read(0, 0)).toBe(-1);
    expect(bytes.read(0, 1)).toBe(1);

    const shorts = new AttributeReader(
      accessor({
        numberOfComponents: 2,
        componentSizeInBytes: 2,
        componentType: ComponentType.Short,
        normalized: true,
        values: [-32768, 32767],
      })
    );
    expect(shorts.read(0, 0)).toBe(-1);
    expect(shorts.read(0, 1)).toBe(1);

    const unsignedShorts = new AttributeReader(
      accessor({
        numberOfComponents: 2,
        componentSizeInBytes: 2,
        componentType: ComponentType.UnsignedShort,
        normalized: true,
        values: [0, 65535],
      })
    );
    expect(unsignedShorts.read(0, 1)).toBe(1);
  });

  test('keeps the values when the component count cannot be normalized', () => {
    // The vertex fetch only normalizes the 2 and 4 component formats.
    const reader = new AttributeReader(
      accessor({
        numberOfComponents: 3,
        componentSizeInBytes: 1,
        componentType: ComponentType.UnsignedByte,
        normalized: true,
        values: [10, 20, 30],
      })
    );

    expect(reader.read(0, 0)).toBe(10);
  });
});
