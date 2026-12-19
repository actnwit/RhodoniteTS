import { expect, test } from 'vitest';
// The PbrUber shaders are embedded by the build, so this test exports and imports through the built package.
import Rn from '../../../dist/esm';
// The tracked dist may predate the schema API (CI type-checks against it), so the bindings are read from the sources.
import { PbrUber } from '../helpers/materials/PbrUberMaterialType';
import { getGltfMaterialBindings } from '../materials/schema/GltfMaterialBindings';

/** Values other than the initial values and the glTF defaults, for every PbrUber parameter with a glTF binding. */
const VALUES: Record<string, number | number[]> = {
  baseColorFactor: [0.5, 0.25, 1, 0.75],
  metallicFactor: 0.3,
  roughnessFactor: 0.6,
  emissiveFactor: [0.1, 0.2, 0.3],
  emissiveStrength: 3,
  clearcoatFactor: 0.5,
  clearcoatRoughnessFactor: 0.2,
  transmissionFactor: 0.8,
  thicknessFactor: 0.3,
  attenuationDistance: 2,
  attenuationColor: [0.9, 0.8, 0.7],
  sheenColorFactor: [0.2, 0.3, 0.4],
  sheenRoughnessFactor: 0.5,
  specularFactor: 0.5,
  specularColorFactor: [0.9, 1, 0.8],
  ior: 1.33,
  iridescenceFactor: 0.6,
  iridescenceIor: 1.4,
  iridescenceThicknessMinimum: 50,
  iridescenceThicknessMaximum: 500,
  anisotropyStrength: 0.4,
  anisotropyRotation: [Math.cos(0.7), Math.sin(0.7)],
  dispersion: 0.2,
  diffuseTransmissionFactor: 0.25,
  diffuseTransmissionColorFactor: [0.5, 0.6, 0.7],
  alphaCutoff: 0.3,
};

// The tracked dist that CI type-checks against predates the by-name parameter API (CI runs the tests against a fresh
// build), so these functions are typed here.
const { setParamByName } = Rn as unknown as {
  setParamByName(material: Rn.Material, name: string, value: unknown): { isOk(): boolean };
};
/** The value object of a parameter (a math object), as the material stores it. */
const valueObject = (material: Rn.Material, name: string): unknown =>
  (material as unknown as { _getParameterValue(name: string): unknown })._getParameterValue(name);

const toParameter = (value: number | number[]) => {
  switch (typeof value === 'number' ? 1 : value.length) {
    case 1:
      return value as number;
    case 2:
      return Rn.Vector2.fromCopyArray2(value as [number, number]);
    case 3:
      return Rn.Vector3.fromCopyArray3(value as [number, number, number]);
    default:
      return Rn.Vector4.fromCopyArray4(value as [number, number, number, number]);
  }
};

const toNumbers = (value: unknown): number[] =>
  typeof value === 'number' ? [value] : Array.from((value as { _v: ArrayLike<number> })._v);

/** Splits a GLB into its glTF JSON, with the binary chunk as a data URI buffer, for Gltf2Importer._loadInner. */
function glbToGltf(glb: ArrayBuffer) {
  const view = new DataView(glb);
  const jsonLength = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, jsonLength)));
  const binOffset = 20 + jsonLength;
  const binLength = view.getUint32(binOffset, true);
  const bin = new Uint8Array(glb, binOffset + 8, binLength);
  let binary = '';
  for (const byte of bin) {
    binary += String.fromCharCode(byte);
  }
  json.buffers[0].uri = `data:application/octet-stream;base64,${btoa(binary)}`;
  // The loader options GltfImporter fills in before the conversion.
  json.asset.extras = { rnLoaderOptions: { defaultMaterialHelperArgumentArray: [{}] } };
  return json;
}

/** The render state of a material, declared here because the tracked dist predates it. */
function renderStateOf(material: Rn.Material): { cullMode: string } {
  return (material as unknown as { renderState: { cullMode: string } }).renderState;
}

test('a PbrUber material survives a glTF export and import through its schema bindings', async () => {
  const engine = await Rn.Engine.init({
    backend: Rn.RenderBackend.None,
    canvas: document.createElement('canvas'),
    notToDisplayRnInfoAtInit: true,
  });
  const material = Rn.createPbrUberMaterial(engine, {
    isClearcoat: true,
    isTransmission: true,
    isVolume: true,
    isSheen: true,
    isSpecular: true,
    isIridescence: true,
    isAnisotropy: true,
    isDispersion: true,
    isEmissiveStrength: true,
    isDiffuseTransmission: true,
  });
  for (const [name, value] of Object.entries(VALUES)) {
    expect(setParamByName(material, name, toParameter(value)).isOk(), name).toBe(true);
  }
  material.alphaMode = Rn.AlphaMode.Mask;
  // The tracked dist that CI type-checks against predates renderState (CI runs the tests against a fresh build).
  renderStateOf(material).cullMode = 'none';

  const entity = Rn.MeshHelper.createPlane(engine, { material });
  const glb = await Rn.Gltf2Exporter.export(engine, 'MaterialRoundTrip', {
    entities: [entity],
    type: Rn.GLTF2_EXPORT_NO_DOWNLOAD,
  });

  const gltf = glbToGltf(glb);
  await Rn.Gltf2Importer._loadInner(gltf as never, {}, {});
  Rn.ModelConverter.convertToRhodoniteObjectSimple(engine, gltf as never);
  const rnEntities = (gltf.asset.extras as { rnEntities: Rn.ISceneGraphEntity[] }).rnEntities;
  const meshEntity = rnEntities.find(e => e.tryToGetMesh?.()?.mesh != null) as Rn.IMeshEntity;
  const imported = meshEntity.getMesh().mesh!.getPrimitiveAt(0).material;

  // Every value bound to glTF comes back (the alpha cutoff through the alpha mode MASK).
  const bindings = getGltfMaterialBindings(PbrUber.schema);
  for (const name of Object.keys(VALUES)) {
    expect(bindings.byParam(name), name).toBeDefined();
    const actual = toNumbers(valueObject(imported, name));
    const expected = toNumbers(valueObject(material, name));
    expect(actual.length, name).toBe(expected.length);
    actual.forEach((component, i) => {
      expect(component, `${name}[${i}]`).toBeCloseTo(expected[i], 5);
    });
  }
  expect(imported.alphaMode).toBe(Rn.AlphaMode.Mask);
  expect(renderStateOf(imported).cullMode).toBe('none');
});
