import { describe, expect, test } from 'vitest';
import {
  GL_ALWAYS,
  GL_DECR,
  GL_DECR_WRAP,
  GL_EQUAL,
  GL_GEQUAL,
  GL_GREATER,
  GL_INCR,
  GL_INCR_WRAP,
  GL_INVERT,
  GL_KEEP,
  GL_LEQUAL,
  GL_LESS,
  GL_NEVER,
  GL_NOTEQUAL,
  GL_REPLACE,
  GL_ZERO,
} from '../../../types/WebGLConstants';
import { AlphaMode } from '../../definitions/AlphaMode';
import { Blend } from '../../definitions/Blend';
import { RenderBackend } from '../../definitions/RenderBackend';
import { ModelConverter } from '../../importer/ModelConverter';
import { Engine } from '../../system/Engine';
import { defineMaterialType } from '../schema/defineMaterialType';
import { param } from '../schema/MaterialParams';
import {
  _getWebGLDepthFunc,
  _getWebGLStencilOp,
  _isColorWriteMaskFull,
  _isDrawOrderIndependent,
  _isSameColorWriteMask,
  _isStencilUsed,
  type CullMode,
  type DepthCompare,
  type StencilOperation,
} from './MaterialRenderState';

const engine = await Engine.init({
  backend: RenderBackend.None,
  canvas: document.createElement('canvas'),
  notToDisplayRnInfoAtInit: true,
});

const emptyShader = (isFragmentShader: boolean) => ({
  code: '',
  shaderStage: isFragmentShader ? ('fragment' as const) : ('vertex' as const),
  isFragmentShader,
});
const RenderStateTest = defineMaterialType({
  name: 'RenderStateTest',
  shaders: () => ({
    webgl: { vertex: emptyShader(false), pixel: emptyShader(true) },
    webgpu: { vertex: emptyShader(false), pixel: emptyShader(true) },
  }),
  features: {},
  params: { factor: param.f32(1) },
});

describe('Material.renderState', () => {
  test('has the defaults, and a material that keeps them has the default key', () => {
    const material = RenderStateTest.create(engine);
    const other = RenderStateTest.create(engine);
    const state = material.renderState;
    expect(state.cullMode).toBe('back');
    expect(state.frontFace).toBe('ccw');
    expect(state.colorWriteMask).toEqual([true, true, true, true]);
    expect(state.blendColor).toEqual({
      srcFactor: Blend.One,
      dstFactor: Blend.OneMinusSrcAlpha,
      operation: Blend.EquationFuncAdd,
    });
    expect(state.blendAlpha).toBe(state.blendColor);
    expect(state.depthCompare).toBe('less');
    expect(state.depthWrite).toBe(true);
    expect(state.depthWriteWhenBlend).toBe(false);
    expect(state.alphaToCoverage).toBe(false);
    // Writing a default does not change the key.
    state.cullMode = 'back';
    expect(material._renderStateKey).toBe(other._renderStateKey);
  });

  test('changes the key and the pipeline version only when the state changes, in any order', () => {
    // The glTF importer sets the alpha mode before the culling: the culling must still reach the key.
    const singleSided = RenderStateTest.create(engine);
    const doubleSided = RenderStateTest.create(engine);
    for (const material of [singleSided, doubleSided]) {
      material.alphaMode = AlphaMode.Opaque;
    }
    const version = doubleSided.pipelineStateVersion;
    const stateVersion = doubleSided.stateVersion;
    doubleSided.renderState.cullMode = 'none';
    expect(doubleSided._renderStateKey).not.toBe(singleSided._renderStateKey);
    expect(doubleSided.pipelineStateVersion).toBe(version + 1);
    expect(doubleSided.stateVersion).toBeGreaterThan(stateVersion);

    doubleSided.renderState.cullMode = 'none';
    expect(doubleSided.pipelineStateVersion).toBe(version + 1);

    // Every field is part of the key, the color write mask included.
    const keys = new Set<number>([singleSided._renderStateKey, doubleSided._renderStateKey]);
    const changes: ((material: typeof singleSided) => void)[] = [
      m => {
        m.renderState.frontFace = 'cw';
      },
      m => {
        m.renderState.colorWriteMask = [true, true, false, false];
      },
      m => {
        m.renderState.blendColor = { srcFactor: Blend.SrcAlpha };
      },
      m => {
        m.renderState.blendAlpha = { dstFactor: Blend.Zero };
      },
      m => {
        m.renderState.depthWriteWhenBlend = true;
      },
      m => {
        m.renderState.alphaToCoverage = true;
      },
      m => {
        m.renderState.depthWrite = false;
      },
      ...(['never', 'equal', 'less-equal', 'greater', 'not-equal', 'greater-equal', 'always'] as const).map(
        compare => (m: typeof singleSided) => {
          m.renderState.depthCompare = compare;
        }
      ),
      m => {
        m.renderState.depthCompare = 'always';
        m.renderState.depthWrite = false;
      },
      m => {
        m.alphaMode = AlphaMode.Blend;
      },
      m => {
        // The bits above the 32 of the bitwise operators stay apart from the material's own state.
        m.renderState.depthCompare = 'always';
        m.renderState.depthWrite = false;
        m.alphaMode = AlphaMode.Blend;
        m.isTranslucent = true;
      },
      m => {
        m.isTranslucent = true;
      },
    ];
    for (const change of changes) {
      const material = RenderStateTest.create(engine);
      change(material);
      expect(keys.has(material._renderStateKey)).toBe(false);
      keys.add(material._renderStateKey);
    }
  });

  test('keeps the omitted blend fields, and forces the factors of min and max to one', () => {
    const material = RenderStateTest.create(engine);
    material.renderState.blendColor = { srcFactor: Blend.SrcAlpha };
    expect(material.renderState.blendColor).toEqual({
      srcFactor: Blend.SrcAlpha,
      dstFactor: Blend.OneMinusSrcAlpha,
      operation: Blend.EquationFuncAdd,
    });
    material.renderState.blendAlpha = { operation: Blend.Max };
    expect(material.renderState.blendAlpha).toEqual({
      srcFactor: Blend.One,
      dstFactor: Blend.One,
      operation: Blend.Max,
    });
  });

  test('rejects invalid values and leaves the state unchanged', () => {
    const material = RenderStateTest.create(engine);
    const key = material._renderStateKey;
    const state = material.renderState;
    expect(() => {
      state.cullMode = 'both' as never;
    }).toThrow(TypeError);
    expect(() => {
      state.frontFace = 'left' as never;
    }).toThrow(TypeError);
    expect(() => {
      state.colorWriteMask = [true, true] as never;
    }).toThrow(TypeError);
    expect(() => {
      state.blendColor = { srcFactor: Blend.Min };
    }).toThrow(TypeError);
    expect(() => {
      state.blendColor = { operation: Blend.One };
    }).toThrow(TypeError);
    expect(() => {
      state.blendColor = { src: Blend.One } as never;
    }).toThrow(/no field 'src'/);
    expect(() => {
      state.alphaToCoverage = 1 as never;
    }).toThrow(TypeError);
    expect(() => {
      state.depthCompare = 'lequal' as never;
    }).toThrow(/'less-equal'/);
    expect(() => {
      state.depthWrite = 0 as never;
    }).toThrow(TypeError);
    // null is not an omitted field.
    expect(() => {
      state.blendAlpha = { srcFactor: null as never };
    }).toThrow(TypeError);
    // A hole of a sparse array is not a boolean.
    const sparse = [true, true, true] as boolean[];
    sparse.length = 4;
    expect(() => {
      state.colorWriteMask = sparse as never;
    }).toThrow(TypeError);
    expect(material._renderStateKey).toBe(key);
  });

  test('stores a frozen copy of the color write mask', () => {
    const material = RenderStateTest.create(engine);
    const mask: [boolean, boolean, boolean, boolean] = [false, true, true, true];
    material.renderState.colorWriteMask = mask;
    mask[0] = true;
    expect(material.renderState.colorWriteMask).toEqual([false, true, true, true]);
    expect(Object.isFrozen(material.renderState.colorWriteMask)).toBe(true);
  });
});

describe('the glTF doubleSided import', () => {
  const importDoubleSided = (doubleSided: boolean | undefined, cullMode: CullMode, isOutline = false) => {
    const material = RenderStateTest.create(engine);
    material.renderState.cullMode = cullMode;
    const gltfModel = { asset: { extras: { rnLoaderOptions: {} } } };
    (ModelConverter as unknown as { setParametersToMaterial: (...args: unknown[]) => void }).setParametersToMaterial(
      { doubleSided },
      gltfModel,
      material,
      [],
      [],
      isOutline
    );
    return material.renderState.cullMode;
  };

  test('turns culling off for a double-sided material', () => {
    expect(importDoubleSided(true, 'back')).toBe('none');
    expect(importDoubleSided(true, 'front')).toBe('none');
  });

  test('keeps the culled face the factory chose for a single-sided material', () => {
    // A VRM 0.x MToon material can cull the front faces.
    expect(importDoubleSided(false, 'front')).toBe('front');
    expect(importDoubleSided(false, 'back')).toBe('back');
    expect(importDoubleSided(false, 'none')).toBe('back');
  });

  test('leaves the culling of an outline, or of a material without doubleSided, as it is', () => {
    expect(importDoubleSided(true, 'front', true)).toBe('front');
    expect(importDoubleSided(undefined, 'none')).toBe('none');
  });
});

describe('_getWebGLDepthFunc', () => {
  test('gives the WebGL comparison function of each depth compare', () => {
    const expected: [DepthCompare, number][] = [
      ['never', GL_NEVER],
      ['less', GL_LESS],
      ['equal', GL_EQUAL],
      ['less-equal', GL_LEQUAL],
      ['greater', GL_GREATER],
      ['not-equal', GL_NOTEQUAL],
      ['greater-equal', GL_GEQUAL],
      ['always', GL_ALWAYS],
    ];
    for (const [compare, func] of expected) {
      expect(_getWebGLDepthFunc(compare)).toBe(func);
    }
  });
});

describe('_isDrawOrderIndependent', () => {
  test('holds only for materials that write depth and compare with less or less-equal', () => {
    const material = RenderStateTest.create(engine);
    const state = material.renderState;
    expect(_isDrawOrderIndependent(state)).toBe(true);
    state.depthCompare = 'less-equal';
    expect(_isDrawOrderIndependent(state)).toBe(true);
    state.depthWrite = false;
    expect(_isDrawOrderIndependent(state)).toBe(false);
    state.depthWrite = true;
    for (const compare of ['never', 'equal', 'greater', 'not-equal', 'greater-equal', 'always'] as const) {
      state.depthCompare = compare;
      expect(_isDrawOrderIndependent(state)).toBe(false);
    }
  });

  test('tells whether a state writes every color channel', () => {
    const state = RenderStateTest.create(engine).renderState;
    expect(_isColorWriteMaskFull(state)).toBe(true);
    state.colorWriteMask = [true, true, true, false];
    expect(_isColorWriteMaskFull(state)).toBe(false);
    expect(_isSameColorWriteMask(state.colorWriteMask, [true, true, true, false])).toBe(true);
    expect(_isSameColorWriteMask(state.colorWriteMask, [true, true, false, true])).toBe(false);
  });

  test('bumps the draw order version when the color write mask of a material changes', () => {
    const state = RenderStateTest.create(engine).renderState;
    const version = () => engine.materialRepository._drawOrderVersion;
    const start = version();
    state.colorWriteMask = [true, false, false, false];
    expect(version()).toBe(start + 1);
    // Draws that wrote the same channels as this one may now write other ones, so the reorder compares them again.
    state.colorWriteMask = [false, true, false, false];
    expect(version()).toBe(start + 2);
    state.cullMode = 'none';
    expect(version()).toBe(start + 2);
    state.colorWriteMask = [true, true, true, true];
    expect(version()).toBe(start + 3);
  });

  test('bumps the depth order version of the repository only when the order dependence changes', () => {
    const material = RenderStateTest.create(engine);
    const state = material.renderState;
    const version = () => engine.materialRepository._drawOrderVersion;
    const start = version();
    state.depthCompare = 'less-equal';
    state.cullMode = 'none';
    expect(version()).toBe(start);
    state.depthCompare = 'always';
    expect(version()).toBe(start + 1);
    state.depthWrite = false;
    expect(version()).toBe(start + 1);
    state.depthCompare = 'less';
    expect(version()).toBe(start + 1);
    state.depthWrite = true;
    expect(version()).toBe(start + 2);
  });
});

describe('renderState.stencil', () => {
  test('defaults to a test that always passes and writes nothing', () => {
    const state = RenderStateTest.create(engine).renderState;
    expect(state.stencil).toEqual({
      compare: 'always',
      passOp: 'keep',
      failOp: 'keep',
      depthFailOp: 'keep',
      readMask: 255,
      writeMask: 255,
    });
    expect(Object.isFrozen(state.stencil)).toBe(true);
    expect(_isStencilUsed(state.stencil)).toBe(false);
    expect(state._stencilKeyId).toBe(0);
  });

  test('keeps the omitted fields and gives materials with the same stencil the same key', () => {
    const a = RenderStateTest.create(engine);
    const b = RenderStateTest.create(engine);
    const plain = RenderStateTest.create(engine);
    const keyBefore = a._renderStateKey;
    const stencilKeyBefore = a._stencilKeyId;
    a.renderState.stencil = { passOp: 'replace' };
    a.renderState.stencil = { writeMask: 0x0f };
    expect(a.renderState.stencil).toEqual({
      compare: 'always',
      passOp: 'replace',
      failOp: 'keep',
      depthFailOp: 'keep',
      readMask: 255,
      writeMask: 0x0f,
    });
    // The stencil has a key of its own: the numeric key, exact below 2^53, does not depend on how many stencil states
    // were created.
    expect(a._stencilKeyId).not.toBe(stencilKeyBefore);
    expect(a._stencilKeyId).toBe(a.renderState._stencilKeyId);
    expect(a._renderStateKey).toBe(keyBefore);
    b.renderState.stencil = { writeMask: 0x0f, passOp: 'replace' };
    expect(b._stencilKeyId).toBe(a._stencilKeyId);
    b.renderState.stencil = { readMask: 1 };
    expect(b._stencilKeyId).not.toBe(a._stencilKeyId);
    // The other state still changes the numeric key of a material with a stencil.
    a.renderState.cullMode = 'none';
    expect(a._renderStateKey).not.toBe(keyBefore);
    a.renderState.cullMode = 'back';
    // Setting the default state back restores the keys of a material without stencil.
    a.renderState.stencil = { passOp: 'keep', writeMask: 255 };
    expect(a._stencilKeyId).toBe(0);
    expect(a._renderStateKey).toBe(plain._renderStateKey);
  });

  test('bumps the pipeline version only when the stencil changes', () => {
    const material = RenderStateTest.create(engine);
    const version = material.pipelineStateVersion;
    material.renderState.stencil = {};
    material.renderState.stencil = { compare: 'always' };
    expect(material.pipelineStateVersion).toBe(version);
    material.renderState.stencil = { compare: 'equal' };
    expect(material.pipelineStateVersion).toBe(version + 1);
  });

  test('rejects invalid values and leaves the stencil unchanged', () => {
    const state = RenderStateTest.create(engine).renderState;
    state.stencil = { compare: 'equal' };
    const stencil = state.stencil;
    const invalid: unknown[] = [
      null,
      'equal',
      { compare: 'less-than' },
      { compare: null },
      { passOp: 'increment' },
      { failOp: undefined, depthFailOp: 'wrap' },
      { readMask: 256 },
      { writeMask: -1 },
      { writeMask: 1.5 },
      { reference: 1 },
    ];
    for (const value of invalid) {
      expect(() => {
        state.stencil = value as never;
      }).toThrow(TypeError);
      expect(state.stencil).toBe(stencil);
    }
  });

  test('makes the draws order dependent and bumps the draw order version', () => {
    const material = RenderStateTest.create(engine);
    const state = material.renderState;
    const version = () => engine.materialRepository._drawOrderVersion;
    const start = version();
    // Only testing the stencil reads what the draws before wrote.
    state.stencil = { compare: 'equal' };
    expect(_isDrawOrderIndependent(state)).toBe(false);
    expect(version()).toBe(start + 1);
    state.stencil = { compare: 'always', passOp: 'replace' };
    expect(_isDrawOrderIndependent(state)).toBe(false);
    expect(version()).toBe(start + 1);
    state.stencil = { passOp: 'keep' };
    expect(_isDrawOrderIndependent(state)).toBe(true);
    expect(version()).toBe(start + 2);
  });
});

describe('_getWebGLStencilOp', () => {
  test('gives the WebGL operation of each stencil operation', () => {
    const expected: [StencilOperation, number][] = [
      ['keep', GL_KEEP],
      ['zero', GL_ZERO],
      ['replace', GL_REPLACE],
      ['invert', GL_INVERT],
      ['increment-clamp', GL_INCR],
      ['decrement-clamp', GL_DECR],
      ['increment-wrap', GL_INCR_WRAP],
      ['decrement-wrap', GL_DECR_WRAP],
    ];
    for (const [operation, glOperation] of expected) {
      expect(_getWebGLStencilOp(operation)).toBe(glOperation);
    }
  });
});

describe('Material._isQueueDepthWritable', () => {
  test('lets a blended material write depth only with depthWriteWhenBlend', () => {
    const material = RenderStateTest.create(engine);
    expect(material._isQueueDepthWritable()).toBe(true);
    material.alphaMode = AlphaMode.Blend;
    expect(material._isQueueDepthWritable()).toBe(false);
    material.renderState.depthWriteWhenBlend = true;
    expect(material._isQueueDepthWritable()).toBe(true);
  });
});
