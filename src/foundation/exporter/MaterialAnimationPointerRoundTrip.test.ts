import { expect, test, vi } from 'vitest';
// The PbrUber shaders are embedded by the build, so this test imports and exports through the built package.
import Rn from '../../../dist/esm';

function dataUri(arrays: Float32Array[]) {
  const total = arrays.reduce((sum, array) => sum + array.byteLength, 0);
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const array of arrays) {
    bytes.set(new Uint8Array(array.buffer), offset);
    offset += array.byteLength;
  }
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return { uri: `data:application/octet-stream;base64,${btoa(binary)}`, byteLength: total };
}

/** A triangle with one material and an animation whose channels are KHR_animation_pointer material targets. */
function createGltf(pointers: { pointer: string; type: 'SCALAR' | 'VEC2' | 'VEC4'; values: number[] }[]) {
  const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const times = new Float32Array([0, 1]);
  const outputs = pointers.map(target => new Float32Array(target.values));
  const buffer = dataUri([positions, times, ...outputs]);

  const bufferViews = [
    { buffer: 0, byteOffset: 0, byteLength: positions.byteLength },
    { buffer: 0, byteOffset: positions.byteLength, byteLength: times.byteLength },
  ];
  const accessors: Record<string, unknown>[] = [
    { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] },
    { bufferView: 1, componentType: 5126, count: 2, type: 'SCALAR', min: [0], max: [1] },
  ];
  let byteOffset = positions.byteLength + times.byteLength;
  pointers.forEach((target, i) => {
    bufferViews.push({ buffer: 0, byteOffset, byteLength: outputs[i].byteLength });
    accessors.push({ bufferView: bufferViews.length - 1, componentType: 5126, count: 2, type: target.type });
    byteOffset += outputs[i].byteLength;
  });

  return {
    // The loader options GltfImporter fills in before the conversion.
    asset: { version: '2.0', extras: { rnLoaderOptions: { defaultMaterialHelperArgumentArray: [{}] } } },
    extensionsUsed: ['KHR_animation_pointer', 'KHR_materials_anisotropy'],
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
    materials: [
      {
        pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1] },
        extensions: { KHR_materials_anisotropy: { anisotropyStrength: 0.5 } },
      },
    ],
    buffers: [buffer],
    bufferViews,
    accessors,
    animations: [
      {
        name: 'MaterialAnimation',
        samplers: pointers.map((_, i) => ({ input: 1, output: 2 + i, interpolation: 'LINEAR' })),
        channels: pointers.map((target, i) => ({
          sampler: i,
          target: { path: 'pointer', extensions: { KHR_animation_pointer: { pointer: target.pointer } } },
        })),
      },
    ],
  };
}

function parseGlbJson(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  const jsonLength = view.getUint32(12, true);
  return JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLength)));
}

test('material KHR_animation_pointer targets survive an import and an export through the schema bindings', async () => {
  const warn = vi.spyOn(Rn.Logger.default, 'warn').mockImplementation(() => {});
  const engine = await Rn.Engine.init({
    backend: Rn.RenderBackend.None,
    canvas: document.createElement('canvas'),
    notToDisplayRnInfoAtInit: true,
  });
  const baseColorPointer = '/materials/0/pbrMetallicRoughness/baseColorFactor';
  const offsetPointer = '/materials/0/pbrMetallicRoughness/baseColorTexture/extensions/KHR_texture_transform/offset';
  const rotationPointer = '/materials/0/extensions/KHR_materials_anisotropy/anisotropyRotation';
  const gltf = createGltf([
    { pointer: baseColorPointer, type: 'VEC4', values: [1, 0, 0, 1, 0, 1, 0, 1] },
    { pointer: offsetPointer, type: 'VEC2', values: [0, 0, 0.5, 0.25] },
    // Stored as [cos, sin] in the material, so it cannot be animated through a pointer: skipped with a warning.
    { pointer: rotationPointer, type: 'SCALAR', values: [0, 1] },
  ]);

  await Rn.Gltf2Importer._loadInner(gltf as never, {}, {});
  Rn.ModelConverter.convertToRhodoniteObjectSimple(engine, gltf as never);
  const rnEntities = (gltf.asset.extras as unknown as { rnEntities: Rn.ISceneGraphEntity[] }).rnEntities;
  const meshEntity = rnEntities.find(entity => entity.tryToGetMesh?.() != null) as Rn.IMeshEntity;
  const material = meshEntity.getMesh().mesh!.getPrimitiveAt(0).material;

  expect(material.getParameter('baseColorFactor')).toBeInstanceOf(Rn.AnimatedVector4);
  expect(material.getParameter('baseColorTextureTransformOffset')).toBeInstanceOf(Rn.AnimatedVector2);
  expect(material.getParameter('anisotropyRotation')).not.toBeInstanceOf(Rn.AnimatedScalar);
  expect(warn.mock.calls.some(([message]) => String(message).includes('anisotropyRotation'))).toBe(true);

  const glb = await Rn.Gltf2Exporter.export(engine, 'MaterialAnimation', {
    entities: rnEntities,
    type: Rn.GLTF2_EXPORT_NO_DOWNLOAD,
  });
  const json = parseGlbJson(glb);
  const pointers = json.animations
    .flatMap((animation: { channels: { target: { extensions?: Record<string, { pointer: string }> } }[] }) =>
      animation.channels.map(channel => channel.target.extensions?.KHR_animation_pointer?.pointer)
    )
    .filter((pointer: string | undefined) => pointer?.startsWith('/materials/'))
    .sort();
  expect(pointers).toEqual([baseColorPointer, offsetPointer].sort());
  expect(json.extensionsUsed).toContain('KHR_animation_pointer');
  warn.mockRestore();
});
