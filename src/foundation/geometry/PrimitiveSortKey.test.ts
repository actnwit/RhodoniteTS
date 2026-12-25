import { afterEach, expect, test, vi } from 'vitest';
import { PrimitiveMode } from '../definitions/PrimitiveMode';
import type { Material } from '../materials/core/Material';
import { Logger } from '../misc/Logger';
import { Primitive } from './Primitive';
import {
  PrimitiveSortKey_BitLength_Material,
  PrimitiveSortKey_BitOffset_Material,
  PrimitiveSortKey_BitOffset_TranslucencyType,
} from './types/GeometryTypes';

/** The part of a primitive that the sort key methods use. */
function createPrimitive(translucencyType: number, materialUid = 0): Primitive {
  const primitive = Object.create(Primitive.prototype) as Primitive;
  Object.assign(primitive, { __engine: { materialRepository: { _incrementDrawOrderVersion: () => {} } } });
  primitive._sortkey = translucencyType << PrimitiveSortKey_BitOffset_TranslucencyType;
  primitive.setSortKey(PrimitiveSortKey_BitOffset_Material, PrimitiveSortKey_BitLength_Material, materialUid);
  return primitive;
}

afterEach(() => {
  vi.restoreAllMocks();
});

test('every render queue has a place of its own, between the materials and the translucency types', () => {
  const warn = vi.spyOn(Logger.default, 'warn').mockImplementation(() => {});
  let previous = -1;
  for (let queue = 0; queue <= Primitive.maxRenderQueue; queue++) {
    const primitive = createPrimitive(2);
    primitive.setRenderQueue(queue);
    expect(primitive._sortkey).toBeGreaterThan(previous);
    previous = primitive._sortkey;
  }
  expect(Primitive.maxRenderQueue).toBe(1023);
  expect(createPrimitive(3)._sortkey).toBeGreaterThan(previous);

  const lastMaterial = createPrimitive(0, 1023);
  const nextQueue = createPrimitive(0, 0);
  nextQueue.setRenderQueue(1);
  expect(nextQueue._sortkey).toBeGreaterThan(lastMaterial._sortkey);
  expect(warn).not.toHaveBeenCalled();
});

test('setRenderQueue warns about a value that has no place', () => {
  const warn = vi.spyOn(Logger.default, 'warn').mockImplementation(() => {});
  const sortKeyOf = (queue: number) => {
    const primitive = createPrimitive(3);
    primitive.setRenderQueue(queue);
    return primitive._sortkey;
  };
  const first = sortKeyOf(0);
  const last = sortKeyOf(Primitive.maxRenderQueue);
  expect(warn).not.toHaveBeenCalled();

  expect(sortKeyOf(Primitive.maxRenderQueue + 1)).toBe(last);
  expect(sortKeyOf(-1)).toBe(first);
  expect(sortKeyOf(0.5)).toBe(first);
  expect(sortKeyOf(Number.NaN)).toBe(first);
  // Values beyond 32 bits do not wrap around.
  expect(sortKeyOf(2 ** 31)).toBe(last);
  expect(sortKeyOf(2 ** 32 + 5)).toBe(last);
  expect(sortKeyOf(Number.POSITIVE_INFINITY)).toBe(last);
  expect(sortKeyOf(-(2 ** 31) - 1)).toBe(first);
  expect(warn).toHaveBeenCalledTimes(8);
});

test('replacing the material of a primitive that may be drawn drops the recorded draws', () => {
  const createMaterial = () =>
    ({
      isBlend: () => false,
      isTranslucentOpaque: () => false,
      materialUID: 1,
      _addBelongPrimitive: () => {},
    }) as unknown as Material;
  const first = createMaterial();
  const primitive = createPrimitive(0);
  const internals = primitive as unknown as { __mode: unknown; __vertexHandles: unknown };
  internals.__mode = PrimitiveMode.Triangles;
  const initialCount = Primitive.variantUpdateCount;

  // Not loaded yet, so nothing is recorded.
  primitive.material = first;
  expect(Primitive.variantUpdateCount).toBe(initialCount);

  internals.__vertexHandles = {};
  primitive.material = first;
  expect(Primitive.variantUpdateCount).toBe(initialCount);
  primitive.material = createMaterial();
  expect(Primitive.variantUpdateCount).toBe(initialCount + 1);
});
