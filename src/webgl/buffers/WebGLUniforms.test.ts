import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Config } from '../../foundation/core/Config';
import { ComponentType, type ComponentTypeEnum } from '../../foundation/definitions/ComponentType';
import { CompositionType, type CompositionTypeEnum } from '../../foundation/definitions/CompositionType';
import type { ShaderSemanticsInfo } from '../../foundation/definitions/ShaderSemanticsInfo';
import { Logger } from '../../foundation/misc/Logger';
import type { AbstractTexture } from '../../foundation/textures/AbstractTexture';
import type { Sampler } from '../../foundation/textures/Sampler';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import { type WebGLUniformResources, WebGLUniforms } from './WebGLUniforms';

type Call = [string, ...unknown[]];

const CLAMP_TO_EDGE_LINEAR_SAMPLER = 901;
const SHADOW_SAMPLER = 902;

/**
 * A WebGL2 context and resource repository that record every call. Uniform locations are `loc:<name>`, except the
 * names in `missingUniforms`, which have none.
 */
function setup({ missingUniforms = [] as string[] } = {}) {
  const calls: Call[] = [];
  const gl = new Proxy(
    {},
    {
      get:
        (_, prop: string) =>
        (...args: unknown[]) => {
          calls.push([prop, ...args]);
          if (prop === 'getUniformLocation') {
            const name = args[1] as string;
            return missingUniforms.includes(name) ? null : `loc:${name}`;
          }
          return undefined;
        },
    }
  );
  const glw = { getRawContext: () => gl } as unknown as WebGLContextWrapper;
  const programs = new Map<number, object>();
  const resources: WebGLUniformResources = {
    currentWebGLContextWrapper: glw,
    getWebGLResource: handle => (programs.get(handle) as WebGLProgram | undefined) ?? null,
    bindTexture2D: (slot, uid) => {
      calls.push(['bindTexture2D', slot, uid]);
    },
    bindTextureCube: (slot, uid) => {
      calls.push(['bindTextureCube', slot, uid]);
    },
    bindTexture2DArray: (slot, uid) => {
      calls.push(['bindTexture2DArray', slot, uid]);
    },
    bindTextureSampler: (slot, uid) => {
      calls.push(['bindTextureSampler', slot, uid]);
    },
    createOrGetTextureSamplerClampToEdgeLinear: () => CLAMP_TO_EDGE_LINEAR_SAMPLER,
    createOrGetTextureSamplerShadow: () => SHADOW_SAMPLER,
  };
  return { uniforms: new WebGLUniforms(resources), calls, programs };
}

function info(
  semantic: string,
  compositionType: CompositionTypeEnum,
  componentType: ComponentTypeEnum = ComponentType.Float,
  needUniformInDataTextureMode = true
) {
  return { semantic, compositionType, componentType, needUniformInDataTextureMode } as unknown as ShaderSemanticsInfo;
}

/** A linked program whose uniform locations were already set up for `infos`. */
function program(infos: ShaderSemanticsInfo[], { withoutLocation = [] as string[] } = {}) {
  const shaderProgram: Record<string, unknown> = {
    _shaderSemanticsInfoMap: new Map(infos.map(i => [i.semantic, i])),
  };
  for (const i of infos) {
    if (!withoutLocation.includes(i.semantic)) {
      shaderProgram[i.semantic] = `loc:u_${i.semantic}`;
    }
  }
  return shaderProgram as unknown as WebGLProgram;
}

const texture = (uid: number) => ({ _textureResourceUid: uid }) as unknown as AbstractTexture;
const sampler = (uid: number) => ({ _samplerResourceUid: uid }) as unknown as Sampler;
const config = (cgApiDebugConsoleOutput: boolean) => ({ cgApiDebugConsoleOutput }) as unknown as Config;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('WebGLUniforms.setupUniformLocations', () => {
  test('records every info and looks up u_<semantic> only for data texture mode uniforms and textures', () => {
    const { uniforms, calls, programs } = setup();
    const shaderProgram = {} as Record<string, unknown>;
    (shaderProgram as { _shaderSemanticsInfoMap: Map<string, unknown> })._shaderSemanticsInfoMap = new Map();
    programs.set(5, shaderProgram);
    const infos = [
      info('baseColorFactor', CompositionType.Vec4),
      info('worldMatrix', CompositionType.Mat4, ComponentType.Float, false),
      info('baseColorTexture', CompositionType.Texture2D, ComponentType.Int, false),
    ];

    const result = uniforms.setupUniformLocations(config(false), 5, infos);

    expect(result).toBe(shaderProgram);
    expect([...(shaderProgram._shaderSemanticsInfoMap as Map<string, unknown>).keys()]).toEqual([
      'baseColorFactor',
      'worldMatrix',
      'baseColorTexture',
    ]);
    expect(calls).toEqual([
      ['getUniformLocation', shaderProgram, 'u_baseColorFactor'],
      ['getUniformLocation', shaderProgram, 'u_baseColorTexture'],
    ]);
    expect(shaderProgram.baseColorFactor).toBe('loc:u_baseColorFactor');
    expect(shaderProgram.baseColorTexture).toBe('loc:u_baseColorTexture');
    expect('worldMatrix' in shaderProgram).toBe(false);
  });

  test('reports a uniform without a location only when the debug output is enabled', () => {
    const logInfo = vi.spyOn(Logger.default, 'info').mockImplementation(() => {});
    for (const debugOutput of [false, true]) {
      const { uniforms, programs } = setup({ missingUniforms: ['u_unused'] });
      const shaderProgram = { _shaderSemanticsInfoMap: new Map() } as Record<string, unknown>;
      programs.set(1, shaderProgram);

      uniforms.setupUniformLocations(config(debugOutput), 1, [info('unused', CompositionType.Scalar)]);

      expect(shaderProgram.unused).toBeNull();
    }
    expect(logInfo).toHaveBeenCalledTimes(1);
    expect(logInfo.mock.calls[0][0]).toContain('u_unused');
  });
});

describe('WebGLUniforms.setupBasicUniformLocations', () => {
  test('looks up the data texture, component SID and light cluster uniforms', () => {
    const { uniforms, programs } = setup();
    const shaderProgram = {} as Record<string, unknown>;
    programs.set(2, shaderProgram);

    uniforms.setupBasicUniformLocations(2);

    expect(shaderProgram).toEqual({
      dataTexture: 'loc:u_dataTexture',
      currentComponentSIDs: 'loc:u_currentComponentSIDs',
      lightClusterView: 'loc:u_lightClusterView',
    });
  });
});

describe('WebGLUniforms.setUniform1iForTexture', () => {
  test('does nothing for a semantic the program does not have', () => {
    const { uniforms, calls } = setup();

    uniforms.setUniform1iForTexture(program([]), 'baseColorTexture', [0, texture(10), sampler(20)]);

    expect(calls).toEqual([]);
  });

  test('sets the texture unit only when it changes, and binds the texture every time', () => {
    const { uniforms, calls } = setup();
    const shaderProgram = program([info('baseColorTexture', CompositionType.Texture2D, ComponentType.Int)]);

    uniforms.setUniform1iForTexture(shaderProgram, 'baseColorTexture', [3, texture(10), sampler(20)]);
    uniforms.setUniform1iForTexture(shaderProgram, 'baseColorTexture', [3, texture(11), sampler(21)]);
    uniforms.setUniform1iForTexture(shaderProgram, 'baseColorTexture', [4, texture(12), sampler(22)]);

    expect(calls).toEqual([
      ['uniform1i', 'loc:u_baseColorTexture', 3],
      ['bindTexture2D', 3, 10],
      ['bindTextureSampler', 3, 20],
      ['bindTexture2D', 3, 11],
      ['bindTextureSampler', 3, 21],
      ['uniform1i', 'loc:u_baseColorTexture', 4],
      ['bindTexture2D', 4, 12],
      ['bindTextureSampler', 4, 22],
    ]);
  });
});

describe('WebGLUniforms.setUniformValue', () => {
  const f32 = (length: number) => Float32Array.from({ length }, (_, i) => i + 1);
  const i32 = (length: number) => Int32Array.from({ length }, (_, i) => i + 1);

  test.each([
    ['Mat4', CompositionType.Mat4, ComponentType.Float, { _v: f32(16) }, ['uniformMatrix4fv', false, f32(16)]],
    ['Mat3', CompositionType.Mat3, ComponentType.Float, { _v: f32(9) }, ['uniformMatrix3fv', false, f32(9)]],
    [
      'Mat4Array',
      CompositionType.Mat4Array,
      ComponentType.Float,
      { _v: f32(32) },
      ['uniformMatrix4fv', false, f32(32)],
    ],
    [
      'Mat3Array',
      CompositionType.Mat3Array,
      ComponentType.Float,
      { _v: f32(18) },
      ['uniformMatrix3fv', false, f32(18)],
    ],
    ['ScalarArray', CompositionType.ScalarArray, ComponentType.Float, f32(3), ['uniform1fv', f32(3)]],
    ['ScalarArray of Int', CompositionType.ScalarArray, ComponentType.Int, i32(3), ['uniform1iv', i32(3)]],
    ['ScalarArray with _v', CompositionType.ScalarArray, ComponentType.Float, { _v: f32(3) }, ['uniform1fv', f32(3)]],
    ['Vec2Array', CompositionType.Vec2Array, ComponentType.Float, f32(4), ['uniform2fv', f32(4)]],
    ['Vec3Array of Short', CompositionType.Vec3Array, ComponentType.Short, i32(6), ['uniform3iv', i32(6)]],
    ['Vec4Array of Byte', CompositionType.Vec4Array, ComponentType.Byte, { _v: i32(8) }, ['uniform4iv', i32(8)]],
    ['Scalar', CompositionType.Scalar, ComponentType.Float, 0.5, ['uniform1f', 0.5]],
    ['Scalar of Int', CompositionType.Scalar, ComponentType.Int, 3, ['uniform1i', 3]],
    ['Scalar with _v', CompositionType.Scalar, ComponentType.Float, { _v: f32(1) }, ['uniform1fv', f32(1)]],
    ['Scalar of Int with _v', CompositionType.Scalar, ComponentType.Int, { _v: i32(1) }, ['uniform1iv', i32(1)]],
    ['Vec2', CompositionType.Vec2, ComponentType.Float, { x: 1, y: 2 }, ['uniform2f', 1, 2]],
    ['Vec2 of Int', CompositionType.Vec2, ComponentType.Int, { x: 1, y: 2 }, ['uniform2i', 1, 2]],
    ['Vec3', CompositionType.Vec3, ComponentType.Float, { x: 1, y: 2, z: 3 }, ['uniform3f', 1, 2, 3]],
    ['Vec3 of Short', CompositionType.Vec3, ComponentType.Short, { x: 1, y: 2, z: 3 }, ['uniform3i', 1, 2, 3]],
    ['Vec4', CompositionType.Vec4, ComponentType.Float, { x: 1, y: 2, z: 3, w: 4 }, ['uniform4f', 1, 2, 3, 4]],
    ['Vec4 of Byte', CompositionType.Vec4, ComponentType.Byte, { x: 1, y: 2, z: 3, w: 4 }, ['uniform4i', 1, 2, 3, 4]],
    ['Vec2 with _v', CompositionType.Vec2, ComponentType.Float, { _v: f32(2) }, ['uniform2fv', f32(2)]],
    ['Vec3 of Int with _v', CompositionType.Vec3, ComponentType.Int, { _v: i32(3) }, ['uniform3iv', i32(3)]],
    ['Vec4 with _v', CompositionType.Vec4, ComponentType.Float, { _v: f32(4) }, ['uniform4fv', f32(4)]],
    ['Scalar of UnsignedInt', CompositionType.Scalar, ComponentType.UnsignedInt, 7, ['uniform1f', 7]],
  ] as const)('%s', (_name, compositionType, componentType, value, [functionName, ...args]) => {
    const { uniforms, calls } = setup();
    const shaderProgram = program([info('value', compositionType, componentType)]);

    const updated = uniforms.setUniformValue(shaderProgram, 'value', false, value);

    expect(updated).toBe(true);
    expect(calls).toEqual([[functionName, 'loc:u_value', ...args]]);
  });

  test('sets the texture unit of a texture and binds it', () => {
    const { uniforms, calls } = setup();
    const shaderProgram = program([info('envTexture', CompositionType.TextureCube, ComponentType.Int)]);

    const updated = uniforms.setUniformValue(shaderProgram, 'envTexture', true, [2, texture(10), sampler(20)]);

    expect(updated).toBe(true);
    expect(calls).toEqual([
      ['uniform1i', 'loc:u_envTexture', 2],
      ['bindTextureCube', 2, 10],
      ['bindTextureSampler', 2, 20],
    ]);
  });

  test('returns false for a semantic the program does not have', () => {
    const { uniforms, calls } = setup();

    expect(uniforms.setUniformValue(program([]), 'value', false, 1)).toBe(false);
    expect(calls).toEqual([]);
  });

  test('returns false without a uniform location, but still binds a texture', () => {
    const { uniforms, calls } = setup();
    const shaderProgram = program(
      [info('value', CompositionType.Vec4), info('baseColorTexture', CompositionType.Texture2D, ComponentType.Int)],
      { withoutLocation: ['value', 'baseColorTexture'] }
    );

    expect(uniforms.setUniformValue(shaderProgram, 'value', false, { _v: f32(4) })).toBe(false);
    expect(uniforms.setUniformValue(shaderProgram, 'baseColorTexture', false, [1, texture(10), sampler(20)])).toBe(
      false
    );
    expect(calls).toEqual([
      ['bindTexture2D', 1, 10],
      ['bindTextureSampler', 1, 20],
    ]);
  });
});

describe('WebGLUniforms.bindTexture', () => {
  test.each([
    ['Texture2D', CompositionType.Texture2D, 'bindTexture2D'],
    ['Texture2DShadow', CompositionType.Texture2DShadow, 'bindTexture2D'],
    ['TextureCube', CompositionType.TextureCube, 'bindTextureCube'],
    ['Texture2DArray', CompositionType.Texture2DArray, 'bindTexture2DArray'],
  ] as const)('binds a %s with the given sampler', (_name, compositionType, bindFunction) => {
    const { uniforms, calls } = setup();

    uniforms.bindTexture(info('t', compositionType), [5, texture(10), sampler(20)]);

    expect(calls).toEqual([
      [bindFunction, 5, 10],
      ['bindTextureSampler', 5, 20],
    ]);
  });

  test.each([
    ['Texture2D', CompositionType.Texture2D, 'bindTexture2D', CLAMP_TO_EDGE_LINEAR_SAMPLER],
    ['Texture2DShadow', CompositionType.Texture2DShadow, 'bindTexture2D', SHADOW_SAMPLER],
    ['Texture2DArray', CompositionType.Texture2DArray, 'bindTexture2DArray', CLAMP_TO_EDGE_LINEAR_SAMPLER],
  ] as const)('binds a %s without a sampler with the default sampler', (_name, compositionType, bindFunction, uid) => {
    const { uniforms, calls } = setup();

    uniforms.bindTexture(info('t', compositionType), [5, texture(10), undefined as unknown as Sampler]);

    expect(calls).toEqual([
      [bindFunction, 5, 10],
      ['bindTextureSampler', 5, uid],
    ]);
  });

  test('binds a cube texture without a sampler with its recommended sampler, or unbinds the sampler', () => {
    const { uniforms, calls } = setup();
    const withRecommended = { _textureResourceUid: 10, _recommendedTextureSampler: sampler(30) };
    const withoutRecommended = { _textureResourceUid: 11 };

    uniforms.bindTexture(info('t', CompositionType.TextureCube), [
      1,
      withRecommended as unknown as AbstractTexture,
      undefined as unknown as Sampler,
    ]);
    uniforms.bindTexture(info('t', CompositionType.TextureCube), [
      2,
      withoutRecommended as unknown as AbstractTexture,
      undefined as unknown as Sampler,
    ]);

    expect(calls).toEqual([
      ['bindTextureCube', 1, 10],
      ['bindTextureSampler', 1, 30],
      ['bindTextureCube', 2, 11],
      ['bindTextureSampler', 2, -1],
    ]);
  });

  test('binds nothing for other composition types', () => {
    const { uniforms, calls } = setup();

    uniforms.bindTexture(info('t', CompositionType.Texture2DRect), [5, texture(10), sampler(20)]);
    uniforms.bindTexture(info('t', CompositionType.Vec4), [5, texture(10), sampler(20)]);

    expect(calls).toEqual([]);
  });
});
