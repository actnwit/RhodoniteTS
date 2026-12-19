import { describe, expect, test } from 'vitest';
import { ComponentType } from '../../definitions/ComponentType';
import { CompositionType } from '../../definitions/CompositionType';
import type { ShaderSemanticsInfo } from '../../definitions/ShaderSemanticsInfo';
import { ShaderType } from '../../definitions/ShaderType';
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

function textureInfo(semantic: string, slot: number): ShaderSemanticsInfo {
  return {
    semantic,
    compositionType: CompositionType.Texture2D,
    componentType: ComponentType.Int,
    stage: ShaderType.PixelShader,
    min: 0,
    max: 1,
    isInternalSetting: false,
    initialValue: [slot, undefined],
  };
}

describe('AbstractMaterialContent.setShaderSemanticsInfoArray', () => {
  test('moves a texture whose slot an earlier texture uses to a free slot', () => {
    const content = new TestMaterialContent('slots');
    // A texture reflected from a shader at slot 1, then the textures a material type numbered (1, 2) and one
    // without a slot.
    content.setShaderSemanticsInfoArray([
      textureInfo('reflectedTexture', 1),
      textureInfo('schemaTexture', 1),
      textureInfo('otherSchemaTexture', 2),
      textureInfo('freeTexture', -1),
    ]);
    const slots = Object.fromEntries(content._semanticsInfoArray.map(info => [info.semantic, info.initialValue[0]]));
    expect(slots).toEqual({ reflectedTexture: 1, schemaTexture: 3, otherSchemaTexture: 2, freeTexture: 4 });
  });

  test('keeps the later definition of a semantic, at its slot', () => {
    const content = new TestMaterialContent('redeclared');
    content.setShaderSemanticsInfoArray([textureInfo('baseColorTexture', 1), textureInfo('baseColorTexture', 1)]);
    expect(content._semanticsInfoArray.map(info => info.initialValue[0])).toEqual([1]);
  });
});
