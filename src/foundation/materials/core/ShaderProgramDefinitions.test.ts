import { describe, expect, test } from 'vitest';
import { ComponentType, type ComponentTypeEnum } from '../../definitions/ComponentType';
import type { Primitive } from '../../geometry/Primitive';
import type { Engine } from '../../system/Engine';
import type { Material } from './Material';
import {
  getAlphaModeShaderDefinitions,
  getMaterialShaderDefinitions,
  getShaderProgramCacheKeyPrefix,
  getVertexAttributeDefines,
} from './ShaderProgramDefinitions';

type AttributeStub = { componentType: ComponentTypeEnum; normalized?: boolean };

function createPrimitive(attributes: Record<string, AttributeStub>, targetCount = 0) {
  return {
    attributeSemantics: Object.keys(attributes),
    getAttribute: (semantic: string) => attributes[semantic],
    targets: targetCount > 0 ? new Array(targetCount).fill(new Map()) : [],
  } as unknown as Primitive;
}

function createMaterial({
  contentDefinitions = '',
  shaderDefines = [] as string[],
  blend = false,
  mask = false,
  typeName = 'TestMaterial',
  variantName = 'variant',
  fingerPrint = 'fingerprint',
} = {}) {
  return {
    __materialTypeName: typeName,
    _materialContent: {
      getDefinitions: () => contentDefinitions,
      getMaterialSemanticsVariantName: () => variantName,
    },
    getShaderDefines: () => new Set(shaderDefines),
    isBlend: () => blend,
    isMask: () => mask,
    _getFingerPrint: () => fingerPrint,
  } as unknown as Material;
}

function createEngine(componentStateVersion: number, bufferViewVersion: number) {
  return {
    componentMemoryRegistry: { getStateVersion: () => componentStateVersion },
    materialRepository: { _getBufferViewVersion: () => bufferViewVersion },
  } as unknown as Engine;
}

describe('getVertexAttributeDefines', () => {
  test('defines the attributes of the primitive with the type of the position and color', () => {
    const defines = getVertexAttributeDefines(
      createPrimitive({
        POSITION: { componentType: ComponentType.Float },
        NORMAL: { componentType: ComponentType.Float },
        TEXCOORD_0: { componentType: ComponentType.Float },
        COLOR_0: { componentType: ComponentType.UnsignedByte },
        JOINTS_0: { componentType: ComponentType.UnsignedShort },
        WEIGHTS_0: { componentType: ComponentType.Float },
      })
    );

    expect(defines).toBe(
      '#define RN_USE_POSITION\n#define RN_USE_POSITION_FLOAT\n' +
        '#define RN_USE_NORMAL\n' +
        '#define RN_USE_TEXCOORD_0\n' +
        '#define RN_USE_COLOR_0\n#define RN_USE_COLOR_0_UINT\n' +
        '#define RN_USE_JOINTS_0\n' +
        '#define RN_USE_WEIGHTS_0\n' +
        '#define RN_USE_INSTANCE\n'
    );
  });

  test('a normalized integer color is read as float, and morph targets are defined', () => {
    const defines = getVertexAttributeDefines(
      createPrimitive(
        {
          POSITION: { componentType: ComponentType.Short },
          COLOR_0: { componentType: ComponentType.UnsignedByte, normalized: true },
        },
        2
      )
    );

    expect(defines).toBe(
      '#define RN_USE_POSITION\n#define RN_USE_POSITION_INT\n' +
        '#define RN_USE_COLOR_0\n#define RN_USE_COLOR_0_FLOAT\n' +
        '#define RN_IS_MORPHING\n' +
        '#define RN_USE_INSTANCE\n'
    );
  });
});

describe('getMaterialShaderDefinitions', () => {
  test('joins the header, the content definitions, the shader defines and the attribute definitions in order', () => {
    const material = createMaterial({ contentDefinitions: '#define CONTENT\n', shaderDefines: ['A', 'B 1'] });

    expect(getMaterialShaderDefinitions(material, '#define ATTR\n', '// header\n')).toBe(
      '// header\n#define CONTENT\n#define A\n#define B 1\n#define ATTR\n'
    );
    expect(getMaterialShaderDefinitions(material, '#define ATTR\n')).toBe(
      '#define CONTENT\n#define A\n#define B 1\n#define ATTR\n'
    );
  });
});

describe('getAlphaModeShaderDefinitions', () => {
  test('defines the blend and mask modes, and nothing for opaque materials', () => {
    expect(getAlphaModeShaderDefinitions(createMaterial({ blend: true }))).toBe('#define RN_IS_ALPHA_MODE_BLEND\n');
    expect(getAlphaModeShaderDefinitions(createMaterial({ mask: true }))).toBe('#define RN_IS_ALPHA_MODE_MASK\n');
    expect(getAlphaModeShaderDefinitions(createMaterial())).toBe('');
  });
});

describe('getShaderProgramCacheKeyPrefix', () => {
  test('starts with the sum of the component state and buffer view versions, as the key always did', () => {
    // The two versions are numbers, so they are added before the strings are appended.
    const key = getShaderProgramCacheKeyPrefix(
      createEngine(3, 4),
      createMaterial({ typeName: 'Pbr', variantName: '|v', fingerPrint: '|fp' }),
      '|attr',
      '|defs'
    );

    expect(key).toBe('7Pbr|v|attr|fp|defs');
  });

  test('changes with every input that the shader depends on', () => {
    const base = { typeName: 'Pbr', variantName: 'v', fingerPrint: 'fp' };
    const key = (engine: Engine, material: Material, attributes = 'attr', definitions = 'defs') =>
      getShaderProgramCacheKeyPrefix(engine, material, attributes, definitions);
    const reference = key(createEngine(1, 0), createMaterial(base));

    const variations = [
      key(createEngine(2, 0), createMaterial(base)),
      key(createEngine(1, 0), createMaterial({ ...base, typeName: 'Unlit' })),
      key(createEngine(1, 0), createMaterial({ ...base, variantName: 'w' })),
      key(createEngine(1, 0), createMaterial({ ...base, fingerPrint: 'fp2' })),
      key(createEngine(1, 0), createMaterial(base), 'attr2'),
      key(createEngine(1, 0), createMaterial(base), 'attr', 'defs2'),
    ];
    for (const variation of variations) {
      expect(variation).not.toBe(reference);
    }
  });
});
