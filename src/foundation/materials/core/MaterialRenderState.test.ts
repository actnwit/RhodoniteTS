import { describe, expect, test } from 'vitest';
import {
  GL_ALWAYS,
  GL_EQUAL,
  GL_GEQUAL,
  GL_GREATER,
  GL_LEQUAL,
  GL_LESS,
  GL_NEVER,
  GL_NOTEQUAL,
} from '../../../types/WebGLConstants';
import { AlphaMode } from '../../definitions/AlphaMode';
import { Blend } from '../../definitions/Blend';
import { RenderBackend } from '../../definitions/RenderBackend';
import { ModelConverter } from '../../importer/ModelConverter';
import { Engine } from '../../system/Engine';
import { defineMaterialType } from '../schema/defineMaterialType';
import { param } from '../schema/MaterialParams';
import { _getWebGLDepthFunc, _isDepthOrderIndependent, type CullMode, type DepthCompare } from './MaterialRenderState';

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

describe('_isDepthOrderIndependent', () => {
  test('holds only for materials that write depth and compare with less or less-equal', () => {
    const material = RenderStateTest.create(engine);
    const state = material.renderState;
    expect(_isDepthOrderIndependent(state)).toBe(true);
    state.depthCompare = 'less-equal';
    expect(_isDepthOrderIndependent(state)).toBe(true);
    state.depthWrite = false;
    expect(_isDepthOrderIndependent(state)).toBe(false);
    state.depthWrite = true;
    for (const compare of ['never', 'equal', 'greater', 'not-equal', 'greater-equal', 'always'] as const) {
      state.depthCompare = compare;
      expect(_isDepthOrderIndependent(state)).toBe(false);
    }
  });

  test('bumps the depth order version of the repository only when the order dependence changes', () => {
    const material = RenderStateTest.create(engine);
    const state = material.renderState;
    const version = () => engine.materialRepository._depthOrderVersion;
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
