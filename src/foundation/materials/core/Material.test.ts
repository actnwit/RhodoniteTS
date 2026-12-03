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

describe('Material._registerShaderProgram', () => {
  function createEngine() {
    const state = { componentStateVersion: 1, materialStateVersion: 0 };
    const engine = {
      componentMemoryRegistry: { getStateVersion: () => state.componentStateVersion },
      materialRepository: {
        _incrementStateVersion: () => {
          state.materialStateVersion++;
        },
      },
    } as unknown as Engine;
    return { engine, state };
  }

  function createPrimitive(fingerPrint: string) {
    return { _getFingerPrint: () => fingerPrint } as unknown as Primitive;
  }

  test('stores the program for the fingerprint of the primitive and bumps the material state version', () => {
    const { engine, state } = createEngine();
    const material = new Material(engine, 0, 0, 0, 'TestMaterial', undefined as any);
    const primitive = createPrimitive('a');
    expect(material.getShaderProgramUid(primitive)).toBe(-1);
    expect(material.isShaderProgramReady(primitive)).toBe(false);

    material._registerShaderProgram(primitive, 5);

    expect(material.getShaderProgramUid(primitive)).toBe(5);
    expect(material.getShaderProgramUid(createPrimitive('b'))).toBe(-1);
    expect(material.isShaderProgramReady(primitive)).toBe(true);
    expect(state.materialStateVersion).toBe(1);
  });

  test('the program is no longer ready once the component state changes', () => {
    const { engine, state } = createEngine();
    const material = new Material(engine, 0, 0, 0, 'TestMaterial', undefined as any);
    const primitive = createPrimitive('a');
    material._registerShaderProgram(primitive, 5);

    state.componentStateVersion = 2;

    expect(material.isShaderProgramReady(primitive)).toBe(false);
    expect(material.getShaderProgramUid(primitive)).toBe(-1);
  });
});
