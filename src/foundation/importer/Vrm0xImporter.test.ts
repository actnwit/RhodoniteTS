import { expect, test, vi } from 'vitest';
import type { RnM2 } from '../../types/RnM2';
import type { Vrm0x, Vrm0xMaterialProperty } from '../../types/VRM0x';
import type { ISceneGraphEntity } from '../helpers/EntityHelper';
import { MToon0x } from '../helpers/materials/MToon0xMaterialType';
import type { TextureParamDef } from '../materials/schema/MaterialParams';
import type { Engine } from '../system/Engine';
import type { Texture } from '../textures/Texture';
import { ModelConverter } from './ModelConverter';
import { getVrm0xMToonTextureColorSpaces, VRM0X_MTOON_TEXTURE_COLOR_SPACES, Vrm0xImporter } from './Vrm0xImporter';

test('registers VRM 0.x custom expressions by their group name', () => {
  const setVrmExpressions = vi.fn();
  const vrmComponent = { setVrmExpressions, _version: '' };
  const rootEntity = {
    engine: {
      entityRepository: {
        addComponentToEntity: () => ({ getVrm: () => vrmComponent }),
      },
    },
  } as unknown as ISceneGraphEntity;
  const gltfModel = {
    extensions: {
      VRM: {
        blendShapeMaster: {
          blendShapeGroups: [
            {
              name: 'Joy',
              presetName: 'joy',
              isBinary: false,
              binds: [],
              materialValues: [],
            },
            {
              name: 'smirk',
              presetName: 'unknown',
              isBinary: false,
              binds: [],
              materialValues: [],
            },
          ],
        },
      },
    },
    nodes: [],
    extras: {
      rnEntities: [],
    },
  } as unknown as Vrm0x;

  Vrm0xImporter._readBlendShapeGroup(gltfModel, rootEntity);

  expect(setVrmExpressions).toHaveBeenCalledWith([
    {
      name: 'joy',
      isBinary: false,
      binds: [],
    },
    {
      name: 'smirk',
      isBinary: false,
      binds: [],
    },
  ]);
  expect(vrmComponent._version).toBe('0.x');
});

test('the VRM 0.x MToon slots expect the color spaces of the MToon0x parameters they are bound to', () => {
  const paramOfSlot: Record<string, string> = {
    _MainTex: 'litColorTexture',
    _ShadeTexture: 'shadeColorTexture',
    _RimTexture: 'rimTexture',
    _SphereAdd: 'matCapTexture',
    _EmissionMap: 'emissionTexture',
    _BumpMap: 'normalTexture',
    _ReceiveShadowTexture: 'receiveShadowTexture',
    _ShadingGradeTexture: 'shadingGradeTexture',
    _OutlineWidthTexture: 'outlineWidthTexture',
    _UvAnimMaskTexture: 'uvAnimationMaskTexture',
  };
  expect(Object.keys(VRM0X_MTOON_TEXTURE_COLOR_SPACES).sort()).toEqual(Object.keys(paramOfSlot).sort());
  for (const [slot, paramName] of Object.entries(paramOfSlot)) {
    const def = MToon0x.schema.params[paramName as keyof typeof MToon0x.schema.params] as TextureParamDef;
    expect(VRM0X_MTOON_TEXTURE_COLOR_SPACES[slot]).toBe(def.colorSpace);
  }
});

test('classifies the glTF textures of a VRM 0.x model from the MToon slots that use them', () => {
  const materialProperties = [
    { shader: 'VRM/MToon', textureProperties: { _MainTex: 0, _ShadeTexture: 0, _BumpMap: 1, _EmissionMap: 2 } },
    // Used both ways: unknown.
    { shader: 'VRM/MToon', textureProperties: { _MainTex: 2, _ShadingGradeTexture: 2 } },
    // A material that is not MToon: unknown.
    { shader: 'VRM/UnlitTexture', textureProperties: { _MainTex: 3 } },
    { shader: 'VRM/MToon', textureProperties: { _MainTex: 3 } },
  ] as unknown as Vrm0xMaterialProperty[];

  expect(getVrm0xMToonTextureColorSpaces(materialProperties, 5)).toEqual([
    'srgb',
    'linear',
    undefined,
    undefined,
    undefined, // not used
  ]);
});

type LoaderOptionsCase = {
  loaderExtension?: { generateMaterial: boolean };
  defaultMaterialHelper?: boolean;
  otherShader?: string;
};

test.each<[string, LoaderOptionsCase, (string | undefined)[]]>([
  ['no loader extension or helper', {}, ['srgb', 'linear']],
  [
    'a loader extension that can replace the materials',
    { loaderExtension: { generateMaterial: true } },
    [undefined, undefined],
  ],
  // Without generateMaterial, the importer still creates the MToon materials.
  ['a loader extension without generateMaterial', { loaderExtension: { generateMaterial: false } }, ['srgb', 'linear']],
  ['a default material helper that only MToon materials bypass', { defaultMaterialHelper: true }, ['srgb', 'linear']],
  [
    'a default material helper that creates the materials that are not MToon',
    { defaultMaterialHelper: true, otherShader: 'VRM/UnlitTexture' },
    [undefined, undefined],
  ],
])('classifies the VRM 0.x textures it creates with %s', async (_name, options, expected) => {
  const createTexture = vi
    .spyOn(ModelConverter, '_createTexture')
    .mockImplementation(async () => ({}) as unknown as Texture);
  const isNeededToUseThisMaterial = vi.fn(() => true);
  try {
    const rnLoaderOptions = {
      loaderExtension:
        options.loaderExtension != null
          ? {
              isNeededToUseThisMaterial,
              generateMaterial: options.loaderExtension.generateMaterial ? () => ({}) : undefined,
            }
          : undefined,
      defaultMaterialHelper: options.defaultMaterialHelper ? () => ({}) : undefined,
    };
    const materialProperties = [{ shader: 'VRM/MToon', textureProperties: { _MainTex: 0, _BumpMap: 1 } }];
    if (options.otherShader != null) {
      materialProperties.push({ shader: options.otherShader, textureProperties: {} as never });
    }
    const gltfModel = {
      asset: { version: '2.0', extras: { rnLoaderOptions } },
      textures: [{ sourceObject: {} }, { sourceObject: {} }],
      extensions: { VRM: { materialProperties } },
    } as unknown as RnM2;

    await Vrm0xImporter._createTextures({} as Engine, gltfModel);

    expect(createTexture.mock.calls.map(call => call[3]?.colorSpace)).toEqual(expected);
    // The loader extension decides when the materials are created, not before the textures are.
    expect(isNeededToUseThisMaterial).not.toHaveBeenCalled();
  } finally {
    createTexture.mockRestore();
  }
});
