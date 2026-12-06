import { describe, expect, test } from 'vitest';
import { CompositionType, type CompositionTypeEnum } from '../../foundation/definitions/CompositionType';
import type { Material } from '../../foundation/materials/core/Material';
import type { Engine } from '../../foundation/system/Engine';
import type { RenderingArgWebGL } from '../types/CommonTypes';
import {
  _setMaterialParametersToGpuWebGL,
  _setMaterialParametersToGpuWebGLWithoutInternalSetting,
  _setupMaterialUniformLocations,
} from './WebGLMaterialParameters';

type Call = [string, ...unknown[]];

const program = {} as WebGLProgram;
const config = { name: 'config' };

function info(
  semantic: string,
  compositionType: CompositionTypeEnum,
  { needUniformInDataTextureMode = false, isInternalSetting = false } = {}
) {
  return { semantic, compositionType, needUniformInDataTextureMode, isInternalSetting };
}

function variables(...entries: { info: ReturnType<typeof info>; value: unknown }[]) {
  return new Map(entries.map(entry => [entry.info.semantic, entry]));
}

/** An engine whose WebGL repository records every call, in order, into `calls`. */
function createEngine(calls: Call[], soloDatumFields = new Map<string, Map<string, unknown>>()) {
  const webglResourceRepository = new Proxy(
    {},
    {
      get:
        (_target, name) =>
        (...args: unknown[]) =>
          calls.push([String(name), ...args]),
    }
  );
  return {
    config,
    webglResourceRepository,
    materialRepository: { _soloDatumFields: soloDatumFields },
  } as unknown as Engine;
}

function createMaterial(calls: Call[], { semanticsInfoArray = [] as unknown[], withContent = true } = {}) {
  const baseColor = info('baseColorTexture', CompositionType.Texture2D);
  const factor = info('baseColorFactor', CompositionType.Vec4, { needUniformInDataTextureMode: true });
  const dataTextureOnly = info('metallicFactor', CompositionType.Scalar);
  return {
    __materialTypeName: 'TestMaterial',
    _autoTextureFieldVariablesOnly: variables({ info: baseColor, value: 'baseColorValue' }),
    _autoUniformFieldVariablesOnly: variables(
      { info: factor, value: 'factorValue' },
      { info: dataTextureOnly, value: 'metallicValue' }
    ),
    _materialContent: withContent
      ? {
          _semanticsInfoArray: semanticsInfoArray,
          _setInternalSettingParametersToGpuWebGLPerMaterial: (params: unknown) => calls.push(['content', params]),
        }
      : undefined,
  } as unknown as Material;
}

function soloDatumFields() {
  const texture = info('lutTexture', CompositionType.Texture2D);
  const internalTexture = info('internalTexture', CompositionType.Texture2D, { isInternalSetting: true });
  const scalar = info('soloScalar', CompositionType.Scalar);
  return new Map([
    [
      'TestMaterial',
      variables(
        { info: texture, value: 'lutValue' },
        { info: internalTexture, value: 'internalValue' },
        { info: scalar, value: 'scalarValue' }
      ) as Map<string, unknown>,
    ],
  ]);
}

describe('_setupMaterialUniformLocations', () => {
  test('sets up the basic, the material content and the point sprite uniforms of the program, in order', () => {
    const calls: Call[] = [];
    const semanticsInfoArray = [{ semantic: 'baseColorFactor' }];

    _setupMaterialUniformLocations(createEngine(calls), createMaterial(calls, { semanticsInfoArray }), 7);

    expect(calls.map(call => call.slice(0, 3))).toEqual([
      ['setupBasicUniformLocations', 7],
      ['setupUniformLocations', config, 7],
      ['setupUniformLocations', config, 7],
    ]);
    expect(calls[1][3]).toEqual(semanticsInfoArray);
    expect(calls[1][3]).not.toBe(semanticsInfoArray);
    expect((calls[2][3] as { semantic: string }[]).map(i => i.semantic)).toEqual([
      'pointSize',
      'pointDistanceAttenuation',
    ]);
  });

  test('a material without content sets up no content uniforms', () => {
    const calls: Call[] = [];

    _setupMaterialUniformLocations(createEngine(calls), createMaterial(calls, { withContent: false }), 7);

    expect(calls[1]).toEqual(['setupUniformLocations', config, 7, []]);
  });
});

describe('_setMaterialParametersToGpuWebGL', () => {
  const args = { name: 'args' } as unknown as RenderingArgWebGL;

  test('the first time, binds the texture units and sets the uniforms, then the content and solo datum ones', () => {
    const calls: Call[] = [];
    const engine = createEngine(calls, soloDatumFields());
    const material = createMaterial(calls);

    _setMaterialParametersToGpuWebGL({ engine, material, shaderProgram: program, firstTime: true, args });

    expect(calls).toEqual([
      ['setUniform1iForTexture', program, 'baseColorTexture', 'baseColorValue'],
      // Only the uniforms that are not read from the data texture.
      ['setUniformValue', program, 'baseColorFactor', true, 'factorValue'],
      ['content', { engine, material, shaderProgram: program, firstTime: true, args }],
      // Only the solo datum textures that the material content does not set itself.
      ['setUniformValue', program, 'lutTexture', true, 'lutValue'],
    ]);
  });

  test('later, binds the textures to their units', () => {
    const calls: Call[] = [];
    const engine = createEngine(calls, soloDatumFields());
    const material = createMaterial(calls);

    _setMaterialParametersToGpuWebGL({ engine, material, shaderProgram: program, firstTime: false, args });

    expect(calls.map(call => call.slice(0, 2))).toEqual([
      ['bindTexture', expect.objectContaining({ semantic: 'baseColorTexture' })],
      ['setUniformValue', program],
      ['content', expect.objectContaining({ firstTime: false })],
      ['bindTexture', expect.objectContaining({ semantic: 'lutTexture' })],
    ]);
    expect(calls[0][2]).toBe('baseColorValue');
    expect(calls[1]).toEqual(['setUniformValue', program, 'baseColorFactor', false, 'factorValue']);
    expect(calls[3][2]).toBe('lutValue');
  });

  test('a material type without solo datum fields sets only its own parameters', () => {
    const calls: Call[] = [];
    const engine = createEngine(calls);

    _setMaterialParametersToGpuWebGL({
      engine,
      material: createMaterial(calls),
      shaderProgram: program,
      firstTime: true,
      args,
    });

    expect(calls.map(call => call[0])).toEqual(['setUniform1iForTexture', 'setUniformValue', 'content']);
  });
});

describe('_setMaterialParametersToGpuWebGLWithoutInternalSetting', () => {
  test('sets the auto and solo datum parameters without calling the material content', () => {
    const calls: Call[] = [];

    _setMaterialParametersToGpuWebGLWithoutInternalSetting(
      createEngine(calls, soloDatumFields()),
      createMaterial(calls),
      program,
      true
    );

    expect(calls).toEqual([
      ['setUniform1iForTexture', program, 'baseColorTexture', 'baseColorValue'],
      ['setUniformValue', program, 'baseColorFactor', true, 'factorValue'],
      ['setUniformValue', program, 'lutTexture', true, 'lutValue'],
    ]);
  });
});
