import { afterEach, expect, test, vi } from 'vitest';
import { LightType } from '../../definitions/LightType';
import { RenderBackend } from '../../definitions/RenderBackend';
import type { Material } from '../../materials/core/Material';
import { defineMaterialType, getParamByName, setParamByName } from '../../materials/schema/defineMaterialType';
import { param } from '../../materials/schema/MaterialParams';
import { MutableMatrix44 } from '../../math/MutableMatrix44';
import { Engine } from '../../system/Engine';
import { createLightWithCameraEntity, type ISceneGraphEntity } from '../EntityHelper';
import { ShadowSystem } from './ShadowSystem';

vi.mock('../../materials/schema/defineMaterialType', async importOriginal => {
  const original = await importOriginal<typeof import('../../materials/schema/defineMaterialType')>();
  return { ...original, setParamByName: vi.fn(original.setParamByName) };
});

// The shadow maps need a graphics API, but these tests do not draw them.
vi.mock('./ShadowMap', () => ({ ShadowMap: class {} }));
vi.mock('./PointShadowMap', () => ({ PointShadowMap: class {} }));
// The fitting of the shadow cameras to the scene has tests of its own.
vi.mock('./ShadowDirectionalAutoFit', () => ({
  ShadowDirectionalAutoFit: class {
    update() {}
  },
}));
vi.mock('./ShadowSpotLightZNear', () => ({ updateSpotLightShadowZNear: () => {} }));
vi.mock('../RenderableHelper', () => ({ RenderableHelper: { createFrameBufferTextureArray: () => [] } }));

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

/** Only the variants with the shadow feature have the parameter, as with the materials of the engine. */
const TestType = defineMaterialType({
  name: 'ShadowSystemTest',
  shaders: () => ({
    webgl: { vertex: emptyShader(false), pixel: emptyShader(true) },
    webgpu: { vertex: emptyShader(false), pixel: emptyShader(true) },
  }),
  features: { shadow: { define: 'RN_USE_SHADOW_MAPPING', default: true } },
  params: {
    opacity: param.f32(1),
    depthBiasPV: param.mat4Array(engine.config.maxLightNumber, 0, { when: 'shadow', owner: 'engine' }),
  },
});

function entityWith(...materials: Material[]): ISceneGraphEntity {
  const mesh = {
    getPrimitiveNumber: () => materials.length,
    getPrimitiveAt: (index: number) => ({ material: materials[index] }),
  };
  return { tryToGetMesh: () => ({ mesh }) } as unknown as ISceneGraphEntity;
}

/** The materials that depthBiasPV was set on since the last call. */
function takeWrittenMaterials() {
  const { calls } = vi.mocked(setParamByName).mock;
  const materials = calls.filter(([, name]) => name === 'depthBiasPV').map(([material]) => material);
  vi.mocked(setParamByName).mockClear();
  return materials;
}

afterEach(() => {
  vi.restoreAllMocks();
  takeWrittenMaterials();
});

test('setDepthBiasPV never tries to set the matrices on materials without the parameter', () => {
  // Every attempt would fail and create an error with its stack trace, for each material and each frame.
  const receiver = TestType.create(engine);
  const effect = TestType.create(engine, { features: { shadow: false } });
  const additionalReceiver = TestType.create(engine);
  const additionalEffect = TestType.create(engine, { features: { shadow: false } });
  const shadowSystem = new ShadowSystem(engine, 16);

  shadowSystem.setDepthBiasPV([entityWith(effect, receiver)], [additionalEffect, additionalReceiver]);

  expect(takeWrittenMaterials()).toEqual([receiver, additionalReceiver]);
});

test('setDepthBiasPV sets the matrices again only when they changed or a material is new', () => {
  const light = createLightWithCameraEntity(engine);
  light.getLight().type = LightType.Spot;
  const matrix = MutableMatrix44.identity();
  vi.spyOn(light.getCamera(), 'biasViewProjectionMatrix', 'get').mockImplementation(() => matrix);
  const slot = light.getLight()._shadowSlot;
  const first = TestType.create(engine);
  const second = TestType.create(engine);
  const additional = TestType.create(engine);
  const shadowSystem = new ShadowSystem(engine, 16);
  const matrixOf = (material: Material) =>
    Array.from(getParamByName(material, 'depthBiasPV') as ArrayLike<number>).slice(slot * 16, (slot + 1) * 16);

  shadowSystem.setDepthBiasPV([entityWith(first)], [additional]);
  expect(takeWrittenMaterials()).toEqual([first, additional]);
  expect(matrixOf(first)).toEqual(Array.from(matrix._v));

  shadowSystem.setDepthBiasPV([entityWith(first)], [additional]);
  expect(takeWrittenMaterials()).toEqual([]);

  shadowSystem.setDepthBiasPV([entityWith(first, second)], [additional]);
  expect(takeWrittenMaterials()).toEqual([second]);

  matrix.m03 = 5;
  shadowSystem.setDepthBiasPV([entityWith(first, second)], [additional]);
  expect(takeWrittenMaterials()).toEqual([first, second, additional]);
  expect(matrixOf(second)).toEqual(Array.from(matrix._v));
  expect(matrixOf(additional)).toEqual(Array.from(matrix._v));
});
