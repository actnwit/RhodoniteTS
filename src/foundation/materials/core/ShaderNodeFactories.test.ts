import { expect, test } from 'vitest';
import type { ShaderNodeJson, ShaderNodeJsonNode } from '../../../types/ShaderNodeJson';
import type { AbstractShaderNode } from './AbstractShaderNode';
import { constructShaderNodesFromJson } from './ShaderNodeFactories';

/**
 * Every node name that the JSON shader graph format supports, plus one unknown name.
 */
const NODE_NAMES = [
  'ConstantScalarBool',
  'ConstantScalarFloat',
  'ConstantScalarUint',
  'ConstantVector2Float',
  'ConstantVector3Float',
  'ConstantVector4Float',
  'UniformScalarFloat',
  'UniformVector2Float',
  'UniformVector3Float',
  'UniformVector4Float',
  'Texture2D',
  'Time',
  'Add',
  'Min',
  'Abs',
  'Acos',
  'Atan2',
  'Sin',
  'Cos',
  'Tan',
  'Step',
  'SmoothStep',
  'Clamp',
  'Remap',
  'Normalize',
  'Dot',
  'Length',
  'Multiply',
  'Transform',
  'SplitVector',
  'MergeVector',
  'CastToFloat',
  'ProcessGeometry',
  'AttributeColor',
  'AttributeNormal',
  'AttributePosition',
  'AttributeTangent',
  'AttributeTexcoord',
  'AttributeJoint',
  'AttributeWeight',
  'AttributeInstanceIds',
  'WorldMatrix',
  'ViewMatrix',
  'ProjectionMatrix',
  'NormalMatrix',
  'Greater',
  'LessThan',
  'LessOrEqual',
  'GreaterThan',
  'GreaterOrEqual',
  'Equal',
  'NotEqual',
  'And',
  'Or',
  'Branch',
  'OutPosition',
  'OutColor',
  'Discard',
  'FlatShader',
  'ClassicShader',
  'PbrShader',
  'PbrBaseColorProps',
  'PbrNormalProps',
  'PbrMetallicRoughnessProps',
  'PbrOcclusionProps',
  'PbrEmissiveProps',
  'PbrSpecularProps',
  'PbrClearcoatProps',
  'PbrSheenProps',
  'PbrAnisotropyProps',
  'PbrAnisotropyRotation',
  'PbrIridescenceProps',
  'PbrTransmissionProps',
  'PbrDiffuseTransmissionProps',
  'PbrVolumeProps',
  'PremultipliedAlpha',
  'AlphaTest',
  'CalcBitangent',
  'Random_HashPRNG',
  'Random_SinHash',
  'OutDistance',
  'OutUnion',
  'OutShadingColor',
  'RaymarchHitPosition',
  'RaymarchHitNormal',
  'RaymarchObjectId',
  'RaymarchObjectIdUniform',
  'RaymarchViewDirection',
  'RaymarchCameraPosition',
  'RaymarchHitDistance',
  'RaymarchRayDirection',
  'RaymarchTBN',
  'SdSphere',
  'SdBarX',
  'SdBarY',
  'SdBarZ',
  'SdTubeX',
  'SdTubeY',
  'SdTubeZ',
  'SdBox',
  'SdTorus',
  'SdCapsule',
  'SdRoundBox',
  'SdRepeat',
  'SdRepeatX',
  'SdRepeatXY',
  'SdRepeatY',
  'SdRepeatYZ',
  'SdRepeatZ',
  'SdRepeatZX',
  'OpUnion',
  'OpSubtraction',
  'OpSmoothUnion',
  'OpSmoothSubtraction',
  'OpSmoothIntersection',
  'TwistX',
  'TwistY',
  'TwistZ',
  'BendXY',
  'BendXZ',
  'BendYZ',
  'BendYX',
  'BendZX',
  'BendZY',
  'SdApplyTransform',
  'SdApplyWorldMatrix',
  'InitialPosition',
  'UnknownNodeName',
] as const;

/**
 * Socket names that select the composition and component types of the type-dependent nodes.
 * 'Unknown' exercises the error path of the nodes that reject unsupported sockets.
 */
const SOCKET_VARIANTS = [
  'Scalar<float>',
  'Scalar<int>',
  'Vector2<int>',
  'Vector3<uint>',
  'Vector4<float>',
  'Vector4<bool>',
  'Matrix2<float>',
  'Matrix3<float>',
  'Matrix4<float>',
  'Unknown',
] as const;

function createJsonNode(name: string, socketName: string, index: number): ShaderNodeJsonNode {
  const socket = { name: socketName };
  const input = () => ({ type: 'socket', value: undefined, socket });
  const output = (id: string) => ({ id, label: id, socket });
  return {
    id: `${name}_${index}`,
    name,
    inputs: {
      in1: input(),
      inXYZW: input(),
      inXYZ: input(),
      inXY: input(),
    },
    outputs: {
      out1: output('out1'),
      outXYZW: output('outXYZW'),
    },
    position: { x: 0, y: 0 },
    controls: {
      shaderStage: { value: 'Fragment' },
      in1: { value: 1.5 },
      in2: { value: 2.5 },
      in3: { value: 3.5 },
      in4: { value: 4.5 },
      initialValue: { value: 0.25 },
      initialX: { value: 0.1 },
      initialY: { value: 0.2 },
      initialZ: { value: 0.3 },
      initialW: { value: 0.4 },
      name: { value: `u_${name}` },
      defaultTexture: { value: 'dummyBlackTexture' },
      sRGB: { value: false },
      shadingModel: { value: 'Phong' },
      distanceCorrectionMatrices: { value: ['u_distanceCorrection'] },
    },
  };
}

/**
 * Describes a value of a node's settings in a stable form.
 */
function describeValue(value: unknown, seen: Set<unknown> = new Set()): unknown {
  if (typeof value === 'string') {
    // Some nodes suffix their function and global names with their node UID ('outUnion_12').
    return value.replace(/^([A-Za-z][A-Za-z0-9_]*?)_\d+$/, '$1_N');
  }
  if (value == null || typeof value !== 'object') {
    return value;
  }
  const record = value as Record<string, unknown>;
  // Enum objects of definitions/*
  if (typeof record.str === 'string' && typeof record.index === 'number') {
    return record.str;
  }
  // Math objects
  if (ArrayBuffer.isView(record._v)) {
    return `${record.constructor.name}(${Array.from(record._v as Float32Array).join(',')})`;
  }
  if (seen.has(value)) {
    return '[circular]';
  }
  seen.add(value);
  if (Array.isArray(value)) {
    return value.map(item => describeValue(item, seen));
  }
  const result: Record<string, unknown> = { class: record.constructor?.name };
  for (const key of Object.keys(record).sort()) {
    result[key] = describeValue(record[key], seen);
  }
  return result;
}

type NodeSocket = ReturnType<AbstractShaderNode['getInputs']>[number];

function describeSocketType(socket: NodeSocket | undefined): string {
  return socket == null ? '-' : `${socket.compositionType.str}<${socket.componentType.str}>`;
}

/**
 * Describes what the factory decided for a node: the class, the shader stage, the value types
 * (seen on the first input and output sockets) and the settings read from the JSON.
 * The socket lists themselves are defined by the node classes, so they are not described.
 */
function describeNode(instance: AbstractShaderNode): string {
  const parts = [
    instance.constructor.name,
    `stage=${instance.getShaderStage()}`,
    `in=${describeSocketType(instance.getInputs()[0])}`,
    `out=${describeSocketType(instance.getOutputs()[0])}`,
  ];
  // Names, constant values and flags from the JSON controls are stored in the node's shader part.
  const commonPart = (instance as unknown as { __commonPart?: object }).__commonPart;
  if (commonPart != null) {
    parts.push(`settings=${JSON.stringify(describeValue(commonPart))}`);
  }
  // ClassicShaderNode stores the shading model as the default value of an input socket.
  const shadingModel = instance.getInputs().find(socket => socket.name === 'shadingModel');
  if (shadingModel != null) {
    parts.push(`shadingModel=${describeValue(shadingModel.defaultValue)}`);
  }
  return parts.join(' ');
}

test('constructs every JSON shader node with the expected types and settings', async () => {
  const json: ShaderNodeJson = { nodes: [], connections: [] };
  for (const name of NODE_NAMES) {
    SOCKET_VARIANTS.forEach((socketName, index) => {
      json.nodes.push(createJsonNode(name, socketName, index));
    });
  }

  const { nodeInstances, textureInfos } = constructShaderNodesFromJson(json);

  // Group the socket variants that produce identical nodes to keep the snapshot readable.
  const lines: string[] = [];
  for (const name of NODE_NAMES) {
    const groups = new Map<string, string[]>();
    SOCKET_VARIANTS.forEach((socketName, index) => {
      const instance = nodeInstances[`${name}_${index}`];
      const key = instance == null ? '(not created)' : describeNode(instance);
      const variants = groups.get(key) ?? [];
      variants.push(socketName);
      groups.set(key, variants);
    });
    for (const [key, variants] of groups) {
      lines.push(`${name} [${variants.join(' ')}]: ${key}`);
    }
  }
  lines.push(`textureInfos: ${JSON.stringify(textureInfos)}`);

  await expect(`${lines.join('\n')}\n`).toMatchFileSnapshot('./__snapshots__/ShaderNodeFactories.test.ts.txt');
});
