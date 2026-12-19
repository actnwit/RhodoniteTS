import { describe, expect, test } from 'vitest';
import { AlphaMode } from '../../definitions/AlphaMode';
import { Blend } from '../../definitions/Blend';
import { RenderBackend } from '../../definitions/RenderBackend';
import { ModelConverter } from '../../importer/ModelConverter';
import { Engine } from '../../system/Engine';
import { defineMaterialType } from '../schema/defineMaterialType';
import { param } from '../schema/MaterialParams';
import type { CullMode } from './MaterialRenderState';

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
        m.alphaMode = AlphaMode.Blend;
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
