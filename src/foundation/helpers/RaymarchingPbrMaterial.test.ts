import { expect, test } from 'vitest';
import { CompositionType } from '../definitions/CompositionType';
import { RenderBackend } from '../definitions/RenderBackend';
import { Engine } from '../system/Engine';
import { MaterialHelper } from './MaterialHelper';

function createSphereGraph(): any {
  return {
    nodes: [
      {
        id: 'initial',
        name: 'InitialPosition',
        outputs: { outPosition: { id: 'initial_out', label: 'Out Position', socket: { name: 'Vector3<float>' } } },
        inputs: {},
        controls: {},
        position: { x: 0, y: 0 },
      },
      {
        id: 'sphere',
        name: 'SdSphere',
        outputs: { outDistance: { id: 'sphere_out', label: 'Out Distance', socket: { name: 'Scalar<float>' } } },
        inputs: {
          position: { id: 'sphere_in', label: 'Position', socket: { name: 'Vector3<float>' } },
          radius: { id: 'sphere_radius', label: 'Radius', socket: { name: 'Scalar<float>' } },
        },
        controls: {},
        position: { x: 0, y: 0 },
      },
      {
        id: 'out',
        name: 'OutUnion',
        outputs: {},
        inputs: { in1: { id: 'out_in', label: 'In Scalar<float>', socket: { name: 'Scalar<float>' } } },
        controls: {},
        position: { x: 0, y: 0 },
      },
    ],
    connections: [
      { id: 'c1', from: { id: 'initial', portName: 'outPosition' }, to: { id: 'sphere', portName: 'position' } },
      { id: 'c2', from: { id: 'sphere', portName: 'outDistance' }, to: { id: 'out', portName: 'in1' } },
    ],
  };
}

test('raymarching material enables PBR shading and its material parameters', async () => {
  const engine = await Engine.init({
    backend: RenderBackend.None,
    canvas: document.createElement('canvas'),
  });

  const result = MaterialHelper.createNodeBasedRaymarchingCustomMaterial(engine, createSphereGraph());
  expect(result).toBeDefined();
  const material = result!.material;

  const defines = material.getShaderDefines();
  expect(defines).toContain('RN_USE_PBR');
  expect(defines).toContain('RN_IS_LIGHTING');

  for (const semantic of [
    'raymarchingBaseColor',
    'raymarchingMetallic',
    'raymarchingRoughness',
    'raymarchingEmissive',
    'raymarchingIor',
    'raymarchingSpecularWeight',
    'raymarchingSpecularColor',
  ]) {
    expect(material._allFieldsInfo.has(semantic)).toBe(true);
  }

  // Environment textures: bound from the environment of the render pass, not set on the material.
  for (const semantic of ['diffuseEnvTexture', 'specularEnvTexture', 'inverseEnvironment']) {
    expect(material._allFieldsInfo.has(semantic)).toBe(true);
  }
  // The IBL parameters live in the environment table of the global data, not in material slots.
  for (const semantic of ['iblParameter', 'hdriFormat', 'iblMipLevelSkip']) {
    expect(material._allFieldsInfo.has(semantic)).toBe(false);
  }
  // The transmission back buffer texture is not used without RN_USE_TRANSMISSION.
  expect(material._allFieldsInfo.has('backBufferTexture')).toBe(false);

  // Shadow mapping: the pipeline feeds the shadow maps and parameters to this material.
  expect(defines).toContain('RN_USE_SHADOW_MAPPING');
  for (const semantic of [
    'depthTexture',
    'paraboloidDepthTexture',
    'depthTextureIndexList',
    'depthBiasPV',
    'pointLightFarPlane',
    'pointLightShadowMapUvScale',
  ]) {
    expect(material._allFieldsInfo.has(semantic)).toBe(true);
  }

  // The far plane is per shadow slot, because each point light can use its own effective range.
  const farPlaneInfo = material._allFieldsInfo.get('pointLightFarPlane');
  expect(farPlaneInfo?.compositionType).toBe(CompositionType.ScalarArray);
  expect(farPlaneInfo?.arrayLength).toBe(engine.config.maxLightNumber);
});

test('raymarching material exposes Texture2D semantics and enables normal mapping', async () => {
  const engine = await Engine.init({
    backend: RenderBackend.None,
    canvas: document.createElement('canvas'),
  });

  const vector2 = { name: 'Vector2<float>' };
  const vector3 = { name: 'Vector3<float>' };
  const vector4 = { name: 'Vector4<float>' };
  const graph = createSphereGraph();
  graph.nodes.push(
    {
      id: 'hitPosition',
      name: 'RaymarchHitPosition',
      outputs: { outPosition: { id: 'hitPosition_out', label: 'Out Position', socket: vector4 } },
      inputs: {},
      controls: {},
      position: { x: 0, y: 0 },
    },
    {
      id: 'hitNormal',
      name: 'RaymarchHitNormal',
      outputs: { outNormal: { id: 'hitNormal_out', label: 'Out Normal', socket: vector3 } },
      inputs: {},
      controls: {},
      position: { x: 0, y: 0 },
    },
    {
      id: 'normalTexture',
      name: 'Texture2D',
      outputs: { rgba: { id: 'normalTexture_rgba', label: 'rgba Out', socket: vector4 } },
      inputs: { uv: { id: 'normalTexture_uv', label: 'In UV', socket: vector2 } },
      controls: {
        shaderStage: { value: 'Neutral' },
        name: { value: 'raymarchNormalTexture' },
        defaultTexture: { value: 'dummyWhiteTexture' },
        sRGB: { value: false },
      },
      position: { x: 0, y: 0 },
    },
    {
      id: 'normalProps',
      name: 'PbrNormalProps',
      outputs: {
        outNormalInWorld: { id: 'normalProps_normal', label: 'Out Normal', socket: vector3 },
        outTBN: { id: 'normalProps_tbn', label: 'Out TBN', socket: { name: 'Matrix3<float>' } },
      },
      inputs: {
        positionInWorld: { id: 'normalProps_position', label: 'In Position', socket: vector4 },
        normalInWorld: { id: 'normalProps_normalIn', label: 'In Normal', socket: vector3 },
        normalTexture: { id: 'normalProps_texture', label: 'In Normal Texture', socket: vector4 },
      },
      controls: { shaderStage: { value: 'Neutral' } },
      position: { x: 0, y: 0 },
    },
    {
      id: 'pbr',
      name: 'PbrShader',
      outputs: { outColor: { id: 'pbr_out', label: 'Out Color', socket: vector4 } },
      inputs: {
        positionInWorld: { id: 'pbr_position', label: 'In Position', socket: vector4 },
        normalInWorld: { id: 'pbr_normal', label: 'In Normal', socket: vector3 },
      },
      controls: { shaderStage: { value: 'Neutral' } },
      position: { x: 0, y: 0 },
    },
    {
      id: 'outShading',
      name: 'OutShadingColor',
      outputs: {},
      inputs: { value: { id: 'outShading_in', label: 'In Color', socket: vector4 } },
      controls: {},
      position: { x: 0, y: 0 },
    }
  );
  graph.connections.push(
    {
      id: 's1',
      from: { id: 'hitPosition', portName: 'outPosition' },
      to: { id: 'pbr', portName: 'positionInWorld' },
    },
    {
      id: 's2',
      from: { id: 'hitPosition', portName: 'outPosition' },
      to: { id: 'normalProps', portName: 'positionInWorld' },
    },
    {
      id: 's3',
      from: { id: 'hitNormal', portName: 'outNormal' },
      to: { id: 'normalProps', portName: 'normalInWorld' },
    },
    {
      id: 's4',
      from: { id: 'normalTexture', portName: 'rgba' },
      to: { id: 'normalProps', portName: 'normalTexture' },
    },
    {
      id: 's5',
      from: { id: 'normalProps', portName: 'outNormalInWorld' },
      to: { id: 'pbr', portName: 'normalInWorld' },
    },
    {
      id: 's6',
      from: { id: 'pbr', portName: 'outColor' },
      to: { id: 'outShading', portName: 'value' },
    }
  );

  const result = MaterialHelper.createNodeBasedRaymarchingCustomMaterial(engine, graph);
  expect(result).toBeDefined();
  const material = result!.material;

  // The Texture2D node's texture name becomes a material texture semantic.
  expect(material._allFieldsInfo.has('raymarchNormalTexture')).toBe(true);
  // A normal texture on PbrNormalProps enables normal mapping in the shared PBR shader.
  expect(material.getShaderDefines()).toContain('RN_USE_NORMAL_TEXTURE');
});

test('enables the PBR extension features connected to the PbrShader node', async () => {
  const engine = await Engine.init({
    backend: RenderBackend.None,
    canvas: document.createElement('canvas'),
  });

  const vector3 = { name: 'Vector3<float>' };
  const vector4 = { name: 'Vector4<float>' };
  const graph = createSphereGraph();
  const propsDefinitions = [
    { id: 'clearcoatProps', name: 'PbrClearcoatProps', output: 'outClearcoatProps', port: 'clearcoatProps' },
    { id: 'sheenProps', name: 'PbrSheenProps', output: 'outSheenProps', port: 'sheenProps' },
    { id: 'anisotropyProps', name: 'PbrAnisotropyProps', output: 'outAnisotropyProps', port: 'anisotropyProps' },
    { id: 'iridescenceProps', name: 'PbrIridescenceProps', output: 'outIridescenceProps', port: 'iridescenceProps' },
    {
      id: 'diffuseTransmissionProps',
      name: 'PbrDiffuseTransmissionProps',
      output: 'outDiffuseTransmissionProps',
      port: 'diffuseTransmissionProps',
    },
  ];

  graph.nodes.push(
    {
      id: 'hitPosition',
      name: 'RaymarchHitPosition',
      outputs: { outPosition: { id: 'hitPosition_out', label: 'Out Position', socket: vector4 } },
      inputs: {},
      controls: {},
      position: { x: 0, y: 0 },
    },
    {
      id: 'hitNormal',
      name: 'RaymarchHitNormal',
      outputs: { outNormal: { id: 'hitNormal_out', label: 'Out Normal', socket: vector3 } },
      inputs: {},
      controls: {},
      position: { x: 0, y: 0 },
    },
    ...propsDefinitions.map(definition => ({
      id: definition.id,
      name: definition.name,
      outputs: {
        [definition.output]: { id: `${definition.id}_out`, label: 'Out Props', socket: { name: 'Struct' } },
      },
      inputs: {},
      controls: { shaderStage: { value: 'Neutral' } },
      position: { x: 0, y: 0 },
    })),
    {
      id: 'pbr',
      name: 'PbrShader',
      outputs: { outColor: { id: 'pbr_out', label: 'Out Color', socket: vector4 } },
      inputs: {
        positionInWorld: { id: 'pbr_position', label: 'In Position', socket: vector4 },
        normalInWorld: { id: 'pbr_normal', label: 'In Normal', socket: vector3 },
        ...Object.fromEntries(
          propsDefinitions.map(definition => [
            definition.port,
            { id: `pbr_${definition.port}`, label: 'In Props', socket: { name: 'Struct' } },
          ])
        ),
      },
      controls: { shaderStage: { value: 'Neutral' } },
      position: { x: 0, y: 0 },
    },
    {
      id: 'outShading',
      name: 'OutShadingColor',
      outputs: {},
      inputs: { value: { id: 'outShading_in', label: 'In Color', socket: vector4 } },
      controls: {},
      position: { x: 0, y: 0 },
    }
  );
  graph.connections.push(
    {
      id: 'e1',
      from: { id: 'hitPosition', portName: 'outPosition' },
      to: { id: 'pbr', portName: 'positionInWorld' },
    },
    {
      id: 'e2',
      from: { id: 'hitNormal', portName: 'outNormal' },
      to: { id: 'pbr', portName: 'normalInWorld' },
    },
    ...propsDefinitions.map((definition, index) => ({
      id: `e_props_${index}`,
      from: { id: definition.id, portName: definition.output },
      to: { id: 'pbr', portName: definition.port },
    })),
    {
      id: 'e3',
      from: { id: 'pbr', portName: 'outColor' },
      to: { id: 'outShading', portName: 'value' },
    }
  );

  const result = MaterialHelper.createNodeBasedRaymarchingCustomMaterial(engine, graph);
  expect(result).toBeDefined();
  const material = result!.material;

  for (const define of [
    'RN_USE_CLEARCOAT',
    'RN_USE_SHEEN',
    'RN_USE_ANISOTROPY',
    'RN_USE_IRIDESCENCE',
    'RN_USE_DIFFUSE_TRANSMISSION',
  ]) {
    expect(material.getShaderDefines()).toContain(define);
  }
  // Sheen needs its LUT and environment cube textures.
  expect(material._allFieldsInfo.has('sheenLutTexture')).toBe(true);
  expect(material._allFieldsInfo.has('sheenEnvTexture')).toBe(true);
});

test('enables transmission and volume with the back buffer texture used by refraction', async () => {
  const engine = await Engine.init({
    backend: RenderBackend.None,
    canvas: document.createElement('canvas'),
  });

  const vector3 = { name: 'Vector3<float>' };
  const vector4 = { name: 'Vector4<float>' };
  const scalar = { name: 'Scalar<float>' };
  const graph = createSphereGraph();

  graph.nodes.push(
    {
      id: 'hitPosition',
      name: 'RaymarchHitPosition',
      outputs: { outPosition: { id: 'hitPosition_out', label: 'Out Position', socket: vector4 } },
      inputs: {},
      controls: {},
      position: { x: 0, y: 0 },
    },
    {
      id: 'hitNormal',
      name: 'RaymarchHitNormal',
      outputs: { outNormal: { id: 'hitNormal_out', label: 'Out Normal', socket: vector3 } },
      inputs: {},
      controls: {},
      position: { x: 0, y: 0 },
    },
    {
      id: 'transmissionProps',
      name: 'PbrTransmissionProps',
      outputs: { outTransmission: { id: 'transmission_out', label: 'Out Transmission', socket: scalar } },
      inputs: {},
      controls: { shaderStage: { value: 'Neutral' } },
      position: { x: 0, y: 0 },
    },
    {
      id: 'volumeProps',
      name: 'PbrVolumeProps',
      outputs: { outVolumeProps: { id: 'volume_out', label: 'Out Volume Props', socket: { name: 'Struct' } } },
      inputs: {},
      controls: { shaderStage: { value: 'Neutral' } },
      position: { x: 0, y: 0 },
    },
    {
      id: 'specularProps',
      name: 'PbrSpecularProps',
      outputs: { outSpecularProps: { id: 'specular_out', label: 'Out Specular Props', socket: { name: 'Struct' } } },
      inputs: {},
      controls: { shaderStage: { value: 'Neutral' } },
      position: { x: 0, y: 0 },
    },
    {
      id: 'dispersion',
      name: 'ConstantScalarFloat',
      outputs: { out1: { id: 'dispersion_out', label: 'Scalar<float>Out', socket: scalar } },
      inputs: {},
      controls: { shaderStage: { value: 'Neutral' }, in1: { value: 0 } },
      position: { x: 0, y: 0 },
    },
    {
      id: 'pbr',
      name: 'PbrShader',
      outputs: { outColor: { id: 'pbr_out', label: 'Out Color', socket: vector4 } },
      inputs: {
        positionInWorld: { id: 'pbr_position', label: 'In Position', socket: vector4 },
        normalInWorld: { id: 'pbr_normal', label: 'In Normal', socket: vector3 },
        transmission: { id: 'pbr_transmission', label: 'In Transmission', socket: scalar },
        volumeProps: { id: 'pbr_volume', label: 'In Volume Props', socket: { name: 'Struct' } },
        specularProps: { id: 'pbr_specular', label: 'In Specular Props', socket: { name: 'Struct' } },
        dispersion: { id: 'pbr_dispersion', label: 'In Dispersion', socket: scalar },
      },
      controls: { shaderStage: { value: 'Neutral' } },
      position: { x: 0, y: 0 },
    },
    {
      id: 'outShading',
      name: 'OutShadingColor',
      outputs: {},
      inputs: { value: { id: 'outShading_in', label: 'In Color', socket: vector4 } },
      controls: {},
      position: { x: 0, y: 0 },
    }
  );
  graph.connections.push(
    { id: 't1', from: { id: 'hitPosition', portName: 'outPosition' }, to: { id: 'pbr', portName: 'positionInWorld' } },
    { id: 't2', from: { id: 'hitNormal', portName: 'outNormal' }, to: { id: 'pbr', portName: 'normalInWorld' } },
    {
      id: 't3',
      from: { id: 'transmissionProps', portName: 'outTransmission' },
      to: { id: 'pbr', portName: 'transmission' },
    },
    { id: 't4', from: { id: 'volumeProps', portName: 'outVolumeProps' }, to: { id: 'pbr', portName: 'volumeProps' } },
    {
      id: 't5',
      from: { id: 'specularProps', portName: 'outSpecularProps' },
      to: { id: 'pbr', portName: 'specularProps' },
    },
    { id: 't6', from: { id: 'dispersion', portName: 'out1' }, to: { id: 'pbr', portName: 'dispersion' } },
    { id: 't7', from: { id: 'pbr', portName: 'outColor' }, to: { id: 'outShading', portName: 'value' } }
  );

  const result = MaterialHelper.createNodeBasedRaymarchingCustomMaterial(engine, graph);
  expect(result).toBeDefined();
  const material = result!.material;

  for (const define of ['RN_USE_TRANSMISSION', 'RN_USE_VOLUME', 'RN_USE_SPECULAR', 'RN_USE_DISPERSION']) {
    expect(material.getShaderDefines()).toContain(define);
  }
  // The transmission shading samples the resolved scene color the pipeline assigns.
  expect(material._allFieldsInfo.has('backBufferTexture')).toBe(true);
});
