import { describe, expect, test } from 'vitest';
import type { Primitive } from '../../geometry/Primitive';
import type { Engine } from '../../system/Engine';
import { Material } from './Material';

// The constructor only stores its arguments, so a bare object is enough for the ownership tests below.
function createMaterial() {
  return new Material({} as Engine, 0, 0, 0, 'TestMaterial', undefined as any);
}

function createPrimitiveStub(primitiveUid: number) {
  return { primitiveUid } as unknown as Primitive;
}

describe('Material', () => {
  test('getBelongPrimitives resolves live primitives for the readers', () => {
    const material = createMaterial();
    const primitive = createPrimitiveStub(1);

    material._addBelongPrimitive(primitive);

    expect(material.getBelongPrimitives().get(1)).toBe(primitive);
  });

  test('a belonging primitive is stored weakly', () => {
    // A reachable material (for example a shared one) must not keep a destroyed primitive, and with it the
    // primitive's CPU vertex data, alive. WeakRef storage is the invariant behind that; it is checked here
    // instead of by forcing a collection.
    const material = createMaterial();
    const primitive = createPrimitiveStub(2);
    material._addBelongPrimitive(primitive);

    const entries = (material as unknown as { __belongPrimitives: Map<number, WeakRef<Primitive>> }).__belongPrimitives;
    expect(entries.get(2)).toBeInstanceOf(WeakRef);
    expect(entries.get(2)!.deref()).toBe(primitive);
  });
});
