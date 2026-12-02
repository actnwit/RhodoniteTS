import { expect, test } from 'vitest';
import type { RnM2 } from '../../types';
import { createLightEntity } from '../components/Light/createLightEntity';
import { LightType } from '../definitions/LightType';
import { ProcessApproach } from '../definitions/ProcessApproach';
import { createLightWithCameraEntity, type ISceneGraphEntity } from '../helpers/EntityHelper';
import { Gltf2Importer } from '../importer/Gltf2Importer';
import { ModelConverter } from '../importer/ModelConverter';
import { Vector3 } from '../math/Vector3';
import { Engine } from '../system/Engine';
import { GLTF2_EXPORT_NO_DOWNLOAD, Gltf2Exporter } from './Gltf2Exporter';

function parseGlbJson(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  const jsonLength = view.getUint32(12, true);
  return JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLength)));
}

async function createEngine() {
  return Engine.init({
    approach: ProcessApproach.None,
    canvas: document.createElement('canvas'),
    notToDisplayRnInfoAtInit: true,
  });
}

async function exportAmbientLight(options: { enable?: boolean; withCamera?: boolean } = {}) {
  const engine = await createEngine();
  // Editor-created lights have a camera on the same entity (createLightWithCameraEntity).
  const lightEntity = options.withCamera ? createLightWithCameraEntity(engine) : createLightEntity(engine);
  lightEntity.tryToSetUniqueName('Ambient Light', true);
  const light = lightEntity.getLight();
  light.type = LightType.Ambient;
  light.color = Vector3.fromCopy3(1, 0.5, 0.25);
  light.intensity = 0.75;
  if (options.enable != null) {
    light.enable = options.enable;
  }
  const buffer = await Gltf2Exporter.export(engine, 'AmbientLight', {
    entities: [lightEntity as unknown as ISceneGraphEntity],
    type: GLTF2_EXPORT_NO_DOWNLOAD,
  });
  return parseGlbJson(buffer);
}

test('exports an ambient light to the Rhodonite extras of the node, not to KHR_lights_punctual', async () => {
  const json = await exportAmbientLight();
  expect(json.nodes).toHaveLength(1);
  expect(json.nodes[0].extras.rhodonite.ambientLight).toEqual({ color: [1, 0.5, 0.25], intensity: 0.75 });
  expect(json.nodes[0].extensions?.KHR_lights_punctual).toBeUndefined();
  expect(json.extensions?.KHR_lights_punctual).toBeUndefined();
  expect(json.extensionsUsed ?? []).not.toContain('KHR_lights_punctual');
});

test('does not export a disabled ambient light, like the other light types', async () => {
  const json = await exportAmbientLight({ enable: false });
  expect(json.nodes[0].extras?.rhodonite?.ambientLight).toBeUndefined();
});

async function importGltfJson(gltfModel: RnM2) {
  gltfModel.asset.extras ??= {};
  const engine = await createEngine();
  await Gltf2Importer._loadInner(gltfModel, {}, {});
  ModelConverter.convertToRhodoniteObjectSimple(engine, gltfModel);
  return (gltfModel.asset.extras as { rnEntities: ISceneGraphEntity[] }).rnEntities;
}

test.each([
  ['a light-only node', false],
  ['a node with a camera (editor-created light)', true],
])('restores an exported ambient light on import: %s', async (_, withCamera) => {
  const gltfModel = (await exportAmbientLight({ withCamera })) as RnM2;
  if (withCamera) {
    expect(gltfModel.nodes[0].camera).toBeDefined();
  }
  const rnEntities = await importGltfJson(gltfModel);

  const lightEntities = rnEntities.filter(entity => entity.tryToGetLight() != null);
  expect(lightEntities).toHaveLength(1);
  const light = lightEntities[0].tryToGetLight()!;
  expect(light.type).toBe(LightType.Ambient);
  expect(Array.from(light.color._v)).toEqual([1, 0.5, 0.25]);
  expect(light.intensity).toBe(0.75);
  // The exporting entity still holds the name in this process, so the imported one gets a unique suffix.
  expect(lightEntities[0].uniqueName.startsWith('Ambient Light')).toBe(true);
});
