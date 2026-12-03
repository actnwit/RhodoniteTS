import { describe, expect, test } from 'vitest';
import type { Primitive } from '../../geometry/Primitive';
import type { Engine } from '../../system/Engine';
import { AbstractMaterialContent } from './AbstractMaterialContent';

class TestMaterialContent extends AbstractMaterialContent {
  callSetMorphInfo(engine: Engine, shaderProgram: WebGLProgram, primitive: Primitive) {
    this.setMorphInfo(engine, shaderProgram, primitive);
  }
}

const program = {} as WebGLProgram;

/** An engine whose WebGL repository records the uniform values it is asked to set. */
function createEngine(calls: unknown[][]) {
  return {
    webglResourceRepository: { setUniformValue: (...args: unknown[]) => calls.push(args) },
  } as unknown as Engine;
}

/** A primitive that is the `morphIndex`-th primitive with morph targets. */
function createPrimitive(targetCount: number, morphIndex = 3) {
  return {
    constructor: { getPrimitiveIdxHasMorph: (primitiveUid: number) => (primitiveUid === 42 ? morphIndex : undefined) },
    primitiveUid: 42,
    targets: new Array(targetCount).fill(new Map()),
  } as unknown as Primitive;
}

describe('AbstractMaterialContent.setMorphInfo', () => {
  test('sets the index of the primitive among the primitives with morph targets', () => {
    const calls: unknown[][] = [];
    const content = new TestMaterialContent('morphing', { isMorphing: true });

    content.callSetMorphInfo(createEngine(calls), program, createPrimitive(2));

    expect(calls).toEqual([[program, 'currentPrimitiveIdx', true, 3]]);
  });

  test('sets nothing for a primitive without morph targets', () => {
    const calls: unknown[][] = [];
    const content = new TestMaterialContent('morphing', { isMorphing: true });

    content.callSetMorphInfo(createEngine(calls), program, createPrimitive(0));

    expect(calls).toEqual([]);
  });

  test('sets nothing for a material content that is not morphing', () => {
    const calls: unknown[][] = [];
    const content = new TestMaterialContent('notMorphing');

    content.callSetMorphInfo(createEngine(calls), program, createPrimitive(2));

    expect(calls).toEqual([]);
  });
});
