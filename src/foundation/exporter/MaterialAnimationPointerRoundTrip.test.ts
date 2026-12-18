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

// The tracked dist that CI type-checks against predates the by-name parameter API (CI runs the tests against a fresh
// build), so these functions are typed here.
const { setParamByName } = Rn as unknown as {
  setParamByName(material: Rn.Material, name: string, value: unknown): { isOk(): boolean };
};
/** The value object of a parameter: the math object, or the animated value bound to it. */
const valueObject = (material: Rn.Material, name: string): unknown =>
  (material as unknown as { _getParameterValue(name: string): unknown })._getParameterValue(name);

/**
 * A triangle with one material and an animation whose channels are KHR_animation_pointer material targets. The base
 * color texture has a KHR_texture_transform, the target of the offset animation.
 */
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
    extensionsUsed: ['KHR_animation_pointer', 'KHR_materials_anisotropy', 'KHR_texture_transform'],
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
    materials: [
      {
        pbrMetallicRoughness: {
          baseColorFactor: [1, 1, 1, 1],
          baseColorTexture: { index: 0, extensions: { KHR_texture_transform: { offset: [0, 0] } } },
        },
        extensions: { KHR_materials_anisotropy: { anisotropyStrength: 0.5 } },
      },
    ],
    // A KTX2 image given through the files option is read without being decoded.
    images: [{ uri: 'baseColor.ktx2' }],
    textures: [{ source: 0 }],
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

  await Rn.Gltf2Importer._loadInner(gltf as never, { 'baseColor.ktx2': new ArrayBuffer(0) }, {});
  Rn.ModelConverter.convertToRhodoniteObjectSimple(engine, gltf as never);
  const rnEntities = (gltf.asset.extras as unknown as { rnEntities: Rn.ISceneGraphEntity[] }).rnEntities;
  const meshEntity = rnEntities.find(entity => entity.tryToGetMesh?.() != null) as Rn.IMeshEntity;
  const material = meshEntity.getMesh().mesh!.getPrimitiveAt(0).material;

  // The simple conversion does not load images. Bind an exportable texture in place of the loaded one (images cannot
  // be decoded here): ready, 1x1, without pixels to encode.
  const texture = new Rn.Texture(engine);
  for (const [property, value] of [
    ['isTextureReady', true],
    ['width', 1],
    ['height', 1],
    ['htmlCanvasElement', undefined],
  ] as const) {
    Object.defineProperty(texture, property, { value });
  }
  expect(setParamByName(material, 'baseColorTexture', texture).isOk()).toBe(true);

  expect(valueObject(material, 'baseColorFactor')).toBeInstanceOf(Rn.AnimatedVector4);
  expect(valueObject(material, 'baseColorTextureTransformOffset')).toBeInstanceOf(Rn.AnimatedVector2);
  expect(valueObject(material, 'anisotropyRotation')).not.toBeInstanceOf(Rn.AnimatedScalar);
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

  // The targets exist in the exported material: the offset's textureInfo refers to an exported texture.
  const exported = json.materials[0].pbrMetallicRoughness;
  expect(exported.baseColorFactor).toHaveLength(4);
  const baseColorTexture = exported.baseColorTexture;
  expect(json.textures[baseColorTexture.index]).toBeDefined();
  expect(baseColorTexture.extensions.KHR_texture_transform.offset).toHaveLength(2);
  expect(json.extensionsUsed).toContain('KHR_texture_transform');
  warn.mockRestore();
});

test('a material animation whose textureInfo is not exported is skipped with a warning', async () => {
  const warn = vi.spyOn(Rn.Logger.default, 'warn').mockImplementation(() => {});
  const engine = await Rn.Engine.init({
    backend: Rn.RenderBackend.None,
    canvas: document.createElement('canvas'),
    notToDisplayRnInfoAtInit: true,
  });
  const offsetPointer = '/materials/0/pbrMetallicRoughness/baseColorTexture/extensions/KHR_texture_transform/offset';
  const gltf = createGltf([{ pointer: offsetPointer, type: 'VEC2', values: [0, 0, 0.5, 0.25] }]);

  // The image is not loaded, so the material keeps its fallback texture, which is not exported.
  await Rn.Gltf2Importer._loadInner(gltf as never, { 'baseColor.ktx2': new ArrayBuffer(0) }, {});
  Rn.ModelConverter.convertToRhodoniteObjectSimple(engine, gltf as never);
  const rnEntities = (gltf.asset.extras as unknown as { rnEntities: Rn.ISceneGraphEntity[] }).rnEntities;

  const glb = await Rn.Gltf2Exporter.export(engine, 'MaterialAnimation', {
    entities: rnEntities,
    type: Rn.GLTF2_EXPORT_NO_DOWNLOAD,
  });
  const json = parseGlbJson(glb);
  const pointers = (json.animations ?? []).flatMap(
    (animation: { channels: { target: { extensions?: Record<string, { pointer: string }> } }[] }) =>
      animation.channels.map(channel => channel.target.extensions?.KHR_animation_pointer?.pointer)
  );
  expect(pointers).not.toContain(offsetPointer);
  expect(json.materials[0].pbrMetallicRoughness?.baseColorTexture).toBeUndefined();
  expect(warn.mock.calls.some(([message]) => String(message).includes('baseColorTextureTransformOffset'))).toBe(true);
  warn.mockRestore();
});
