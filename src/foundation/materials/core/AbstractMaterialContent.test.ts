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

  test('moves a texture at slot 0, the data texture slot, to a free slot', () => {
    const content = new TestMaterialContent('slotZero');
    content.setShaderSemanticsInfoArray([textureInfo('zeroTexture', 0), textureInfo('firstTexture', 1)]);
    const slots = Object.fromEntries(content._semanticsInfoArray.map(info => [info.semantic, info.initialValue[0]]));
    expect(slots).toEqual({ zeroTexture: 2, firstTexture: 1 });
  });

  test('copies an info whose slot changes, so that shared infos stay unchanged', () => {
    // Reflected infos are cached and shared by the material contents of a shader variant.
    const texture = {};
    const reflected = textureInfo('reflectedTexture', 1);
    const unslotted = { ...textureInfo('unslottedTexture', -1), initialValue: [-1, texture] };
    const schema = textureInfo('schemaTexture', 1);
    for (const name of ['first', 'second']) {
      const content = new TestMaterialContent(name);
      content.setShaderSemanticsInfoArray([reflected, unslotted, schema]);
      const [first, second, third] = content._semanticsInfoArray;
      expect(first).toBe(reflected);
      expect(second.initialValue).toEqual([2, texture]);
      expect(second.initialValue[1]).toBe(texture);
      expect(third.initialValue[0]).toBe(3);
    }
    expect(unslotted.initialValue[0]).toBe(-1);
    expect(schema.initialValue[0]).toBe(1);
  });

  test('keeps the later definition of a semantic, at its slot', () => {
    const content = new TestMaterialContent('redeclared');
    content.setShaderSemanticsInfoArray([textureInfo('baseColorTexture', 1), textureInfo('baseColorTexture', 1)]);
    expect(content._semanticsInfoArray.map(info => info.initialValue[0])).toEqual([1]);
  });
});
