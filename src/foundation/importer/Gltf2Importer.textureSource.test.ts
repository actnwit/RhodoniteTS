import { expect, test } from 'vitest';
import type { RnM2 } from '../../types';
import { Gltf2Importer } from './Gltf2Importer';

function createModel(textures: unknown[]): RnM2 {
  return {
    asset: { version: '2.0', extras: {} },
    images: [{ bufferView: 0, mimeType: 'image/webp' }, { uri: 'fallback.png' }],
    samplers: [{}],
    textures,
  } as unknown as RnM2;
}

test('resolves the image source stored in EXT_texture_webp', () => {
  const gltfModel = createModel([{ sampler: 0, extensions: { EXT_texture_webp: { source: 0 } } }]);

  Gltf2Importer._loadDependenciesOfTextures(gltfModel);

  expect(gltfModel.textures![0].source).toBe(0);
  expect(gltfModel.textures![0].sourceObject).toBe(gltfModel.images![0]);
});

test('prefers the EXT_texture_webp source over the core fallback source', () => {
  const gltfModel = createModel([{ sampler: 0, source: 1, extensions: { EXT_texture_webp: { source: 0 } } }]);

  Gltf2Importer._loadDependenciesOfTextures(gltfModel);

  expect(gltfModel.textures![0].sourceObject).toBe(gltfModel.images![0]);
});

test('keeps resolving the core source of textures without texture extensions', () => {
  const gltfModel = createModel([{ sampler: 0, source: 1 }]);

  Gltf2Importer._loadDependenciesOfTextures(gltfModel);

  expect(gltfModel.textures![0].sourceObject).toBe(gltfModel.images![1]);
});

test('keeps the KHR_texture_basisu source ahead of EXT_texture_webp', () => {
  const gltfModel = createModel([
    {
      sampler: 0,
      extensions: { KHR_texture_basisu: { source: 1 }, EXT_texture_webp: { source: 0 } },
    },
  ]);

  Gltf2Importer._loadDependenciesOfTextures(gltfModel);

  expect(gltfModel.textures![0].source).toBe(1);
  expect(gltfModel.textures![0].sourceObject).toBe(gltfModel.images![1]);
});
