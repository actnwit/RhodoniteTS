import type { ShaderNodeJson, ShaderNodeJsonNode } from '../../../types/ShaderNodeJson';
import { ComponentType, type ComponentTypeEnum } from '../../definitions/ComponentType';
import { CompositionType, type CompositionTypeEnum } from '../../definitions/CompositionType';
import { Scalar } from '../../math/Scalar';
import { Vector2 } from '../../math/Vector2';
import { Vector3 } from '../../math/Vector3';
import { Vector4 } from '../../math/Vector4';
import { Logger } from '../../misc/Logger';
import { AbsShaderNode } from '../nodes/AbsShaderNode';
import { AcosShaderNode } from '../nodes/AcosShaderNode';
import { AddShaderNode } from '../nodes/AddShaderNode';
import { AlphaTestShaderNode } from '../nodes/AlphaTestShaderNode';
import { AndShaderNode } from '../nodes/AndShaderNode';
import { Atan2ShaderNode } from '../nodes/Atan2ShaderNode';
import { AttributeColorShaderNode } from '../nodes/AttributeColorShaderNode';
import { AttributeInstanceIdsShaderNode } from '../nodes/AttributeInstanceIdsShaderNode';
import { AttributeJointShaderNode } from '../nodes/AttributeJointShaderNode';
import { AttributeNormalShaderNode } from '../nodes/AttributeNormalShaderNode';
import { AttributePositionShaderNode } from '../nodes/AttributePositionShaderNode';
import { AttributeTangentShaderNode } from '../nodes/AttributeTangentShaderNode';
import { AttributeTexcoordShaderNode } from '../nodes/AttributeTexcoordShaderNode';
import { AttributeWeightShaderNode } from '../nodes/AttributeWeightShaderNode';
import { BranchShaderNode } from '../nodes/BranchShaderNode';
import { CalcBitangentShaderNode } from '../nodes/CalcBitangentShaderNode';
import { CastToFloatShaderNode } from '../nodes/CastToFloatShaderNode';
import { ClampShaderNode } from '../nodes/ClampShaderNode';
import { ClassicShaderNode } from '../nodes/ClassicShaderNode';
import { ConstantScalarVariableShaderNode } from '../nodes/ConstantScalarVariableShaderNode';
import { ConstantVector2VariableShaderNode } from '../nodes/ConstantVector2VariableShaderNode';
import { ConstantVector3VariableShaderNode } from '../nodes/ConstantVector3VariableShaderNode';
import { ConstantVector4VariableShaderNode } from '../nodes/ConstantVector4VariableShaderNode';
import { CosShaderNode } from '../nodes/CosShaderNode';
import { DiscardShaderNode } from '../nodes/DiscardShaderNode';
import { DotProductShaderNode } from '../nodes/DotProductShaderNode';
import { EqualShaderNode } from '../nodes/EqualShaderNode';
import { FlatShaderNode } from '../nodes/FlatShaderNode';
import { GreaterOrEqualShaderNode } from '../nodes/GreaterOrEqualShaderNode';
import { GreaterShaderNode } from '../nodes/GreaterShaderNode';
import { GreaterThanShaderNode } from '../nodes/GreaterThanShaderNode';
import { LengthShaderNode } from '../nodes/LengthShaderNode';
import { LessOrEqualShaderNode } from '../nodes/LessOrEqualShaderNode';
import { LessThanShaderNode } from '../nodes/LessThanShaderNode';
import { MergeVectorShaderNode } from '../nodes/MergeVectorShaderNode';
import { MinShaderNode } from '../nodes/MinShaderNode';
import { MultiplyShaderNode } from '../nodes/MultiplyShaderNode';
import { NormalizeShaderNode } from '../nodes/NormalizeShaderNode';
import { NormalMatrixShaderNode } from '../nodes/NormalMatrixShaderNode';
import { NotEqualShaderNode } from '../nodes/NotEqualShaderNode';
import { OrShaderNode } from '../nodes/OrShaderNode';
import { OutColorShaderNode } from '../nodes/OutColorShaderNode';
import { OutPositionShaderNode } from '../nodes/OutPositionShaderNode';
import { PbrAnisotropyPropsShaderNode } from '../nodes/PbrAnisotropyPropsShaderNode';
import { PbrAnisotropyRotationShaderNode } from '../nodes/PbrAnisotropyRotationShaderNode';
import { PbrBaseColorPropsShaderNode } from '../nodes/PbrBaseColorPropsShaderNode';
import { PbrClearcoatPropsShaderNode } from '../nodes/PbrClearcoatPropsShaderNode';
import { PbrDiffuseTransmissionPropsShaderNode } from '../nodes/PbrDiffuseTransmissionPropsShaderNode';
import { PbrEmissivePropsShaderNode } from '../nodes/PbrEmissivePropsShaderNode';
import { PbrIridescencePropsShaderNode } from '../nodes/PbrIridescencePropsShaderNode';
import { PbrMetallicRoughnessPropsShaderNode } from '../nodes/PbrMetallicRoughnessPropsShaderNode';
import { PbrNormalPropsShaderNode } from '../nodes/PbrNormalPropsShaderNode';
import { PbrOcclusionPropsShaderNode } from '../nodes/PbrOcclusionPropsShaderNode';
import { PbrShaderShaderNode } from '../nodes/PbrShaderShaderNode';
import { PbrSheenPropsShaderNode } from '../nodes/PbrSheenPropsShaderNode';
import { PbrSpecularPropsShaderNode } from '../nodes/PbrSpecularPropsShaderNode';
import { PbrTransmissionPropsShaderNode } from '../nodes/PbrTransmissionPropsShaderNode';
import { PbrVolumePropsShaderNode } from '../nodes/PbrVolumePropsShaderNode';
import { PremultipliedAlphaShaderNode } from '../nodes/PremultipliedAlphaShaderNode';
import { ProcessGeometryShaderNode } from '../nodes/ProcessGeometryShaderNode';
import { ProjectionMatrixShaderNode } from '../nodes/ProjectionMatrixShaderNode';
import { Random_HashPRNGShaderNode } from '../nodes/Random_HashPRNGShaderNode';
import { Random_SinHashShaderNode } from '../nodes/Random_SinHashShaderNode';
import { RemapShaderNode } from '../nodes/RemapShaderNode';
import { BendXYShaderNode } from '../nodes/raymarching/BendXYShaderNode';
import { BendXZShaderNode } from '../nodes/raymarching/BendXZShaderNode';
import { BendYXShaderNode } from '../nodes/raymarching/BendYXShaderNode';
import { BendYZShaderNode } from '../nodes/raymarching/BendYZShaderNode';
import { BendZXShaderNode } from '../nodes/raymarching/BendZXShaderNode';
import { BendZYShaderNode } from '../nodes/raymarching/BendZYShaderNode';
import { InitialPositionShaderNode } from '../nodes/raymarching/InitialPositionShaderNode';
import { OpSmoothIntersectionShaderNode } from '../nodes/raymarching/OpSmoothIntersectionShaderNode';
import { OpSmoothSubtractionShaderNode } from '../nodes/raymarching/OpSmoothSubtractionShaderNode';
import { OpSmoothUnionShaderNode } from '../nodes/raymarching/OpSmoothUnionShaderNode';
import { OpSubtractionShaderNode } from '../nodes/raymarching/OpSubtractionShaderNode';
import { OpUnionShaderNode } from '../nodes/raymarching/OpUnionShaderNode';
import { OutDistanceShaderNode } from '../nodes/raymarching/OutDistanceShaderNode';
import { OutShadingColorShaderNode } from '../nodes/raymarching/OutShadingColorShaderNode';
import { OutUnionShaderNode } from '../nodes/raymarching/OutUnionShaderNode';
import { RaymarchCameraPositionShaderNode } from '../nodes/raymarching/RaymarchCameraPositionShaderNode';
import { RaymarchHitDistanceShaderNode } from '../nodes/raymarching/RaymarchHitDistanceShaderNode';
import { RaymarchHitNormalShaderNode } from '../nodes/raymarching/RaymarchHitNormalShaderNode';
import { RaymarchHitPositionShaderNode } from '../nodes/raymarching/RaymarchHitPositionShaderNode';
import { RaymarchObjectIdShaderNode } from '../nodes/raymarching/RaymarchObjectIdShaderNode';
import { RaymarchObjectIdUniformShaderNode } from '../nodes/raymarching/RaymarchObjectIdUniformShaderNode';
import { RaymarchRayDirectionShaderNode } from '../nodes/raymarching/RaymarchRayDirectionShaderNode';
import { RaymarchTBNShaderNode } from '../nodes/raymarching/RaymarchTBNShaderNode';
import { RaymarchViewDirectionShaderNode } from '../nodes/raymarching/RaymarchViewDirectionShaderNode';
import { SdApplyTransformShaderNode } from '../nodes/raymarching/SdApplyTransformShaderNode';
import { SdApplyWorldMatrixShaderNode } from '../nodes/raymarching/SdApplyWorldMatrixShaderNode';
import { SdBarXShaderNode } from '../nodes/raymarching/SdBarXShaderNode';
import { SdBarYShaderNode } from '../nodes/raymarching/SdBarYShaderNode';
import { SdBarZShaderNode } from '../nodes/raymarching/SdBarZShaderNode';
import { SdBoxShaderNode } from '../nodes/raymarching/SdBoxShaderNode';
import { SdCapsuleShaderNode } from '../nodes/raymarching/SdCapsuleShaderNode';
import { SdRepeatShaderNode } from '../nodes/raymarching/SdRepeatShaderNode';
import { SdRepeatXShaderNode } from '../nodes/raymarching/SdRepeatXShaderNode';
import { SdRepeatXYShaderNode } from '../nodes/raymarching/SdRepeatXYShaderNode';
import { SdRepeatYShaderNode } from '../nodes/raymarching/SdRepeatYShaderNode';
import { SdRepeatYZShaderNode } from '../nodes/raymarching/SdRepeatYZShaderNode';
import { SdRepeatZShaderNode } from '../nodes/raymarching/SdRepeatZShaderNode';
import { SdRepeatZXShaderNode } from '../nodes/raymarching/SdRepeatZXShaderNode';
import { SdRoundBoxShaderNode } from '../nodes/raymarching/SdRoundBoxShaderNode';
import { SdSphereShaderNode } from '../nodes/raymarching/SdSphereShaderNode';
import { SdTorusShaderNode } from '../nodes/raymarching/SdTorusShaderNode';
import { SdTubeXShaderNode } from '../nodes/raymarching/SdTubeXShaderNode';
import { SdTubeYShaderNode } from '../nodes/raymarching/SdTubeYShaderNode';
import { SdTubeZShaderNode } from '../nodes/raymarching/SdTubeZShaderNode';
import { TwistXShaderNode } from '../nodes/raymarching/TwistXShaderNode';
import { TwistYShaderNode } from '../nodes/raymarching/TwistYShaderNode';
import { TwistZShaderNode } from '../nodes/raymarching/TwistZShaderNode';
import { SinShaderNode } from '../nodes/SinShaderNode';
import { SmoothStepShaderNode } from '../nodes/SmoothStepShaderNode';
import { SplitVectorShaderNode } from '../nodes/SplitVectorShaderNode';
import { StepShaderNode } from '../nodes/StepShaderNode';
import { TanShaderNode } from '../nodes/TanShaderNode';
import { Texture2DShaderNode } from '../nodes/Texture2DShaderNode';
import { TimeShaderNode } from '../nodes/TimeShaderNode';
import { TransformShaderNode } from '../nodes/TransformShaderNode';
import { UniformDataShaderNode } from '../nodes/UniformDataShaderNode';
import { ViewMatrixShaderNode } from '../nodes/ViewMatrixShaderNode';
import { WorldMatrixShaderNode } from '../nodes/WorldMatrixShaderNode';
import type { AbstractShaderNode } from './AbstractShaderNode';

/**
 * A texture that a `Texture2D` node of a JSON shader graph samples.
 */
export interface ShaderNodeTextureInfo {
  name: string;
  stage: string;
  defaultTexture: string;
}

/**
 * State shared by the factories while one JSON shader graph is converted.
 */
interface ShaderNodeFactoryContext {
  readonly textureInfos: ShaderNodeTextureInfo[];
}

/**
 * Creates the shader node for one JSON node, or returns `undefined` (after logging the reason)
 * when the JSON node cannot be converted.
 */
type ShaderNodeFactory = (
  node: ShaderNodeJsonNode,
  context: ShaderNodeFactoryContext
) => AbstractShaderNode | undefined;

type NodeConstructor = new () => AbstractShaderNode;
type CompositionTypedNodeConstructor = new (
  compositionType: CompositionTypeEnum,
  componentType: ComponentTypeEnum
) => AbstractShaderNode;
type ComponentTypedNodeConstructor = new (componentType: ComponentTypeEnum) => AbstractShaderNode;

// ---------------------------------------------------------------------------
// Socket name parsing
//
// Socket names of the node editor encode the value type, e.g. 'Vector3<float>' or 'Scalar<uint>'.
// ---------------------------------------------------------------------------

const SOCKET_COMPOSITION_PREFIXES: ReadonlyArray<readonly [string, CompositionTypeEnum]> = [
  ['Scalar', CompositionType.Scalar],
  ['Vector2', CompositionType.Vec2],
  ['Vector3', CompositionType.Vec3],
  ['Vector4', CompositionType.Vec4],
  ['Matrix2', CompositionType.Mat2],
  ['Matrix3', CompositionType.Mat3],
  ['Matrix4', CompositionType.Mat4],
];

const SOCKET_COMPONENT_TAGS: ReadonlyArray<readonly [string, ComponentTypeEnum]> = [
  ['<float>', ComponentType.Float],
  ['<int>', ComponentType.Int],
  ['<uint>', ComponentType.UnsignedInt],
  ['<bool>', ComponentType.Bool],
];

const SCALAR_AND_VECTORS = [
  CompositionType.Scalar,
  CompositionType.Vec2,
  CompositionType.Vec3,
  CompositionType.Vec4,
] as const;
const VECTORS = [CompositionType.Vec2, CompositionType.Vec3, CompositionType.Vec4] as const;
const SCALAR_VECTORS_AND_MATRICES = [
  ...SCALAR_AND_VECTORS,
  CompositionType.Mat2,
  CompositionType.Mat3,
  CompositionType.Mat4,
] as const;

/**
 * Returns the composition type that a socket name starts with, if it is one of `allowed`.
 */
function compositionTypeOfSocket(
  socketName: string,
  allowed: readonly CompositionTypeEnum[]
): CompositionTypeEnum | undefined {
  const entry = SOCKET_COMPOSITION_PREFIXES.find(([prefix]) => socketName.startsWith(prefix));
  return entry != null && allowed.includes(entry[1]) ? entry[1] : undefined;
}

/**
 * Returns the component type tagged in a socket name, if it is one of `allowed`.
 */
function componentTypeOfSocket(
  socketName: string,
  allowed: readonly ComponentTypeEnum[]
): ComponentTypeEnum | undefined {
  const entry = SOCKET_COMPONENT_TAGS.find(([tag]) => socketName.includes(tag));
  return entry != null && allowed.includes(entry[1]) ? entry[1] : undefined;
}

function logUnknownSocket(node: ShaderNodeJsonNode, socketName: string): undefined {
  Logger.default.error(`${node.name} node: Unknown socket name: ${socketName}`);
  return undefined;
}

function withShaderStage<T extends AbstractShaderNode>(nodeInstance: T, node: ShaderNodeJsonNode): T {
  nodeInstance.setShaderStage(node.controls.shaderStage.value);
  return nodeInstance;
}

// ---------------------------------------------------------------------------
// Factory builders for the common node shapes
// ---------------------------------------------------------------------------

/** A node without type parameters or settings. */
function plain(NodeClass: NodeConstructor): ShaderNodeFactory {
  return () => new NodeClass();
}

/** A node without type parameters whose shader stage is set by the node editor. */
function staged(NodeClass: NodeConstructor): ShaderNodeFactory {
  return node => withShaderStage(new NodeClass(), node);
}

/**
 * A float node whose composition type follows its first output socket (or first input socket).
 */
function compositionTyped(
  NodeClass: CompositionTypedNodeConstructor,
  allowed: readonly CompositionTypeEnum[],
  socket: 'out1' | 'in1' = 'out1'
): ShaderNodeFactory {
  return node => {
    const socketName = socket === 'out1' ? node.outputs.out1.socket.name : node.inputs.in1.socket.name;
    const compositionType = compositionTypeOfSocket(socketName, allowed);
    if (compositionType == null) {
      return logUnknownSocket(node, socketName);
    }
    return withShaderStage(new NodeClass(compositionType, ComponentType.Float), node);
  };
}

/** A comparison node whose component type follows its first input socket. */
function comparison(NodeClass: ComponentTypedNodeConstructor): ShaderNodeFactory {
  return node => {
    const socketName = node.inputs.in1.socket.name;
    const componentType = componentTypeOfSocket(socketName, [
      ComponentType.Float,
      ComponentType.Int,
      ComponentType.UnsignedInt,
    ]);
    if (componentType == null) {
      return logUnknownSocket(node, socketName);
    }
    return withShaderStage(new NodeClass(componentType), node);
  };
}

/** A raymarching node that reads a per-material uniform named by the node editor. */
function namedUniform(NodeClass: new () => AbstractShaderNode & { setUniformDataName(value: string): void }) {
  return (node: ShaderNodeJsonNode) => {
    const nodeInstance = new NodeClass();
    nodeInstance.setUniformDataName(node.controls.name.value);
    return nodeInstance;
  };
}

/** A raymarching terminal node (`OutDistance` / `OutUnion`). */
function raymarchingTerminal(
  NodeClass: new () => AbstractShaderNode & {
    setDistanceCorrectionUniformNames(uniformNames: readonly string[]): void;
  }
) {
  return (node: ShaderNodeJsonNode) => {
    const nodeInstance = new NodeClass();
    applyDistanceCorrectionUniformNames(nodeInstance, node);
    return nodeInstance;
  };
}

/**
 * Passes the per-component world matrix uniform names of a raymarching terminal node
 * to the generated function.
 *
 * `MaterialHelper.collectRrnJson` stamps them on the terminal nodes of each component
 * that uses `SdApplyWorldMatrix`, so the terminal function can convert the component's
 * local-space distance into a conservative world-space distance.
 *
 * @param nodeInstance - The terminal node instance (`OutUnion` or `OutDistance`)
 * @param node - The JSON node the instance was created from
 */
function applyDistanceCorrectionUniformNames(
  nodeInstance: {
    setDistanceCorrectionUniformNames: (uniformNames: readonly string[]) => void;
  },
  node: { controls?: Record<string, { value?: unknown }> }
) {
  const uniformNames = node.controls?.distanceCorrectionMatrices?.value;
  if (Array.isArray(uniformNames)) {
    const names = uniformNames.filter((name): name is string => typeof name === 'string' && name.length > 0);
    if (names.length > 0) {
      nodeInstance.setDistanceCorrectionUniformNames(names);
    }
  }
}

// ---------------------------------------------------------------------------
// Factories of the nodes with their own settings
// ---------------------------------------------------------------------------

function createUniformData(
  node: ShaderNodeJsonNode,
  compositionType: CompositionTypeEnum,
  value: Scalar | Vector2 | Vector3 | Vector4
) {
  const nodeInstance = new UniformDataShaderNode(compositionType, ComponentType.Float);
  nodeInstance.setDefaultInputValue('value', value);
  nodeInstance.setUniformDataName(node.controls.name.value);
  return nodeInstance;
}

function createTexture2D(node: ShaderNodeJsonNode, context: ShaderNodeFactoryContext) {
  const nodeInstance = new Texture2DShaderNode();
  const textureName = node.controls.name.value;
  const shaderStage = node.controls.shaderStage.value;
  // The node editor may omit the default texture; sample white then.
  const defaultTexture = node.controls.defaultTexture?.value ?? 'dummyWhiteTexture';
  nodeInstance.setTextureName(textureName);
  nodeInstance.setShaderStage(shaderStage);
  nodeInstance.setSrgbFlag(node.controls.sRGB?.value ?? true);
  context.textureInfos.push({ name: textureName, stage: shaderStage, defaultTexture });
  return nodeInstance;
}

function createLength(node: ShaderNodeJsonNode) {
  const socketName = node.inputs.in1.socket.name;
  const compositionType = compositionTypeOfSocket(socketName, VECTORS);
  if (compositionType == null) {
    return logUnknownSocket(node, socketName);
  }
  const componentType =
    componentTypeOfSocket(socketName, [ComponentType.Int, ComponentType.UnsignedInt]) ?? ComponentType.Float;
  return withShaderStage(new LengthShaderNode(compositionType, componentType), node);
}

/** The matrix type that transforms each vector type. */
const TRANSFORM_MATRIX_TYPES = new Map<CompositionTypeEnum, CompositionTypeEnum>([
  [CompositionType.Vec2, CompositionType.Mat2],
  [CompositionType.Vec3, CompositionType.Mat3],
  [CompositionType.Vec4, CompositionType.Mat4],
]);

function createTransform(node: ShaderNodeJsonNode) {
  const socketName = node.outputs.out1.socket.name;
  const vectorType = compositionTypeOfSocket(socketName, VECTORS);
  if (vectorType == null) {
    return logUnknownSocket(node, socketName);
  }
  const matrixType = TRANSFORM_MATRIX_TYPES.get(vectorType)!;
  return withShaderStage(
    new TransformShaderNode(matrixType, ComponentType.Float, vectorType, ComponentType.Float),
    node
  );
}

function createSplitVector(node: ShaderNodeJsonNode) {
  const inputSocketName =
    node.inputs.inXYZW?.socket?.name || node.inputs.inXYZ?.socket?.name || node.inputs.inXY?.socket?.name || '';
  const componentType =
    componentTypeOfSocket(inputSocketName, [ComponentType.Int, ComponentType.UnsignedInt]) ?? ComponentType.Float;
  return withShaderStage(new SplitVectorShaderNode(componentType), node);
}

function createMergeVector(node: ShaderNodeJsonNode) {
  const outputSocketName = node.outputs.outXYZW?.socket?.name || '';
  const componentType =
    componentTypeOfSocket(outputSocketName, [ComponentType.Int, ComponentType.UnsignedInt]) ?? ComponentType.Float;
  return withShaderStage(new MergeVectorShaderNode(componentType), node);
}

function createCastToFloat(node: ShaderNodeJsonNode) {
  const inputSocketName = node.inputs.in1?.socket?.name || '';
  const outputSocketName = node.outputs.out1?.socket?.name || '';
  const inputComponentType =
    componentTypeOfSocket(inputSocketName, [ComponentType.Bool, ComponentType.Int, ComponentType.UnsignedInt]) ??
    ComponentType.Int;
  const compositionType = compositionTypeOfSocket(outputSocketName, SCALAR_AND_VECTORS) ?? CompositionType.Scalar;
  return withShaderStage(new CastToFloatShaderNode(compositionType, inputComponentType), node);
}

function createBranch(node: ShaderNodeJsonNode) {
  const socketName = node.outputs.out1.socket.name;
  const compositionType = compositionTypeOfSocket(socketName, SCALAR_AND_VECTORS);
  if (compositionType == null) {
    return logUnknownSocket(node, socketName);
  }
  // Only the scalar branch supports integers.
  const componentType =
    compositionType === CompositionType.Scalar && socketName.includes('<int>')
      ? ComponentType.Int
      : ComponentType.Float;
  return withShaderStage(new BranchShaderNode(compositionType, componentType), node);
}

/** Shading model values of `ClassicShaderNode`. */
const CLASSIC_SHADING_MODELS: Record<string, number> = {
  Lambert: 1,
  'Blinn-Phong': 2,
  Phong: 3,
};
const DEFAULT_CLASSIC_SHADING_MODEL = CLASSIC_SHADING_MODELS['Blinn-Phong'];

function createClassicShader(node: ShaderNodeJsonNode) {
  const nodeInstance = withShaderStage(new ClassicShaderNode(), node);
  if (node.controls.shadingModel?.value != null) {
    nodeInstance.setShadingModel(
      CLASSIC_SHADING_MODELS[node.controls.shadingModel.value] ?? DEFAULT_CLASSIC_SHADING_MODEL
    );
  }
  return nodeInstance;
}

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

/**
 * Factories of the shader nodes that a JSON shader graph (from the node editor) can contain, by node name.
 * To support a new node type in JSON graphs, add its factory here.
 */
const SHADER_NODE_FACTORIES: ReadonlyMap<string, ShaderNodeFactory> = new Map<string, ShaderNodeFactory>(
  Object.entries({
    // Constants
    ConstantScalarBool: node => {
      const nodeInstance = new ConstantScalarVariableShaderNode(ComponentType.Bool);
      nodeInstance.setDefaultInputValue(Scalar.fromCopyNumber(node.controls.in1.value ? 1 : 0));
      return nodeInstance;
    },
    ConstantScalarFloat: node => {
      const nodeInstance = new ConstantScalarVariableShaderNode(ComponentType.Float);
      nodeInstance.setDefaultInputValue(Scalar.fromCopyNumber(node.controls.in1.value));
      return nodeInstance;
    },
    ConstantScalarUint: node => {
      const nodeInstance = new ConstantScalarVariableShaderNode(ComponentType.UnsignedInt);
      nodeInstance.setDefaultInputValue(Scalar.fromCopyNumber(node.controls.in1.value));
      return nodeInstance;
    },
    ConstantVector2Float: node => {
      const { in1, in2 } = node.controls;
      const nodeInstance = new ConstantVector2VariableShaderNode(ComponentType.Float);
      nodeInstance.setDefaultInputValue(Vector2.fromCopy2(in1.value, in2.value));
      return nodeInstance;
    },
    ConstantVector3Float: node => {
      const { in1, in2, in3 } = node.controls;
      const nodeInstance = new ConstantVector3VariableShaderNode(ComponentType.Float);
      nodeInstance.setDefaultInputValue(Vector3.fromCopy3(in1.value, in2.value, in3.value));
      return nodeInstance;
    },
    ConstantVector4Float: node => {
      const { in1, in2, in3, in4 } = node.controls;
      const nodeInstance = new ConstantVector4VariableShaderNode(ComponentType.Float);
      nodeInstance.setDefaultInputValue(Vector4.fromCopy4(in1.value, in2.value, in3.value, in4.value));
      return nodeInstance;
    },

    // Uniforms, textures and time
    UniformScalarFloat: node =>
      createUniformData(node, CompositionType.Scalar, Scalar.fromCopyNumber(node.controls.initialValue.value)),
    UniformVector2Float: node => {
      const { initialX, initialY } = node.controls;
      return createUniformData(node, CompositionType.Vec2, Vector2.fromCopy2(initialX.value, initialY.value));
    },
    UniformVector3Float: node => {
      const { initialX, initialY, initialZ } = node.controls;
      return createUniformData(
        node,
        CompositionType.Vec3,
        Vector3.fromCopy3(initialX.value, initialY.value, initialZ.value)
      );
    },
    UniformVector4Float: node => {
      const { initialX, initialY, initialZ, initialW } = node.controls;
      return createUniformData(
        node,
        CompositionType.Vec4,
        Vector4.fromCopyArray4([initialX.value, initialY.value, initialZ.value, initialW.value])
      );
    },
    Texture2D: createTexture2D,
    Time: plain(TimeShaderNode),

    // Math
    Add: compositionTyped(AddShaderNode, SCALAR_AND_VECTORS),
    Min: compositionTyped(MinShaderNode, SCALAR_AND_VECTORS),
    Abs: compositionTyped(AbsShaderNode, SCALAR_AND_VECTORS),
    Acos: compositionTyped(AcosShaderNode, SCALAR_AND_VECTORS),
    Atan2: compositionTyped(Atan2ShaderNode, SCALAR_AND_VECTORS),
    Sin: compositionTyped(SinShaderNode, SCALAR_AND_VECTORS),
    Cos: compositionTyped(CosShaderNode, SCALAR_AND_VECTORS),
    Tan: compositionTyped(TanShaderNode, SCALAR_AND_VECTORS),
    Step: compositionTyped(StepShaderNode, SCALAR_AND_VECTORS),
    SmoothStep: compositionTyped(SmoothStepShaderNode, SCALAR_AND_VECTORS),
    Clamp: compositionTyped(ClampShaderNode, SCALAR_AND_VECTORS),
    Remap: compositionTyped(RemapShaderNode, SCALAR_AND_VECTORS),
    Normalize: compositionTyped(NormalizeShaderNode, VECTORS),
    Dot: compositionTyped(DotProductShaderNode, VECTORS, 'in1'),
    Length: createLength,
    Multiply: compositionTyped(MultiplyShaderNode, SCALAR_VECTORS_AND_MATRICES),
    Transform: createTransform,

    // Vector composition and casts
    SplitVector: createSplitVector,
    MergeVector: createMergeVector,
    CastToFloat: createCastToFloat,

    // Vertex attributes and geometry
    ProcessGeometry: plain(ProcessGeometryShaderNode),
    AttributeColor: plain(AttributeColorShaderNode),
    AttributeNormal: plain(AttributeNormalShaderNode),
    AttributePosition: plain(AttributePositionShaderNode),
    AttributeTangent: plain(AttributeTangentShaderNode),
    AttributeTexcoord: plain(AttributeTexcoordShaderNode),
    AttributeJoint: plain(AttributeJointShaderNode),
    AttributeWeight: plain(AttributeWeightShaderNode),
    AttributeInstanceIds: plain(AttributeInstanceIdsShaderNode),
    CalcBitangent: plain(CalcBitangentShaderNode),

    // Matrices
    WorldMatrix: plain(WorldMatrixShaderNode),
    ViewMatrix: plain(ViewMatrixShaderNode),
    ProjectionMatrix: plain(ProjectionMatrixShaderNode),
    NormalMatrix: plain(NormalMatrixShaderNode),

    // Comparison, logic and branching
    Greater: () => new GreaterShaderNode(CompositionType.Scalar, ComponentType.Float),
    LessThan: comparison(LessThanShaderNode),
    LessOrEqual: comparison(LessOrEqualShaderNode),
    GreaterThan: comparison(GreaterThanShaderNode),
    GreaterOrEqual: comparison(GreaterOrEqualShaderNode),
    Equal: comparison(EqualShaderNode),
    NotEqual: comparison(NotEqualShaderNode),
    And: staged(AndShaderNode),
    Or: staged(OrShaderNode),
    Branch: createBranch,

    // Outputs
    OutPosition: plain(OutPositionShaderNode),
    OutColor: plain(OutColorShaderNode),
    Discard: plain(DiscardShaderNode),

    // Shading
    FlatShader: staged(FlatShaderNode),
    ClassicShader: createClassicShader,
    PbrShader: staged(PbrShaderShaderNode),
    PbrBaseColorProps: staged(PbrBaseColorPropsShaderNode),
    PbrNormalProps: staged(PbrNormalPropsShaderNode),
    PbrMetallicRoughnessProps: staged(PbrMetallicRoughnessPropsShaderNode),
    PbrOcclusionProps: staged(PbrOcclusionPropsShaderNode),
    PbrEmissiveProps: staged(PbrEmissivePropsShaderNode),
    PbrSpecularProps: staged(PbrSpecularPropsShaderNode),
    PbrClearcoatProps: staged(PbrClearcoatPropsShaderNode),
    PbrSheenProps: staged(PbrSheenPropsShaderNode),
    PbrAnisotropyProps: staged(PbrAnisotropyPropsShaderNode),
    PbrAnisotropyRotation: staged(PbrAnisotropyRotationShaderNode),
    PbrIridescenceProps: staged(PbrIridescencePropsShaderNode),
    PbrTransmissionProps: staged(PbrTransmissionPropsShaderNode),
    PbrDiffuseTransmissionProps: staged(PbrDiffuseTransmissionPropsShaderNode),
    PbrVolumeProps: staged(PbrVolumePropsShaderNode),
    PremultipliedAlpha: node => withShaderStage(new PremultipliedAlphaShaderNode(ComponentType.Float), node),
    AlphaTest: staged(AlphaTestShaderNode),

    // Random
    Random_HashPRNG: staged(Random_HashPRNGShaderNode),
    Random_SinHash: staged(Random_SinHashShaderNode),

    // Raymarching: terminals and hit information
    OutDistance: raymarchingTerminal(OutDistanceShaderNode),
    OutUnion: raymarchingTerminal(OutUnionShaderNode),
    OutShadingColor: plain(OutShadingColorShaderNode),
    InitialPosition: plain(InitialPositionShaderNode),
    RaymarchHitPosition: plain(RaymarchHitPositionShaderNode),
    RaymarchHitNormal: plain(RaymarchHitNormalShaderNode),
    RaymarchObjectId: plain(RaymarchObjectIdShaderNode),
    RaymarchObjectIdUniform: namedUniform(RaymarchObjectIdUniformShaderNode),
    RaymarchViewDirection: plain(RaymarchViewDirectionShaderNode),
    RaymarchCameraPosition: plain(RaymarchCameraPositionShaderNode),
    RaymarchHitDistance: plain(RaymarchHitDistanceShaderNode),
    RaymarchRayDirection: plain(RaymarchRayDirectionShaderNode),
    RaymarchTBN: plain(RaymarchTBNShaderNode),

    // Raymarching: signed distance functions
    SdSphere: plain(SdSphereShaderNode),
    SdBarX: plain(SdBarXShaderNode),
    SdBarY: plain(SdBarYShaderNode),
    SdBarZ: plain(SdBarZShaderNode),
    SdTubeX: plain(SdTubeXShaderNode),
    SdTubeY: plain(SdTubeYShaderNode),
    SdTubeZ: plain(SdTubeZShaderNode),
    SdBox: plain(SdBoxShaderNode),
    SdTorus: plain(SdTorusShaderNode),
    SdCapsule: plain(SdCapsuleShaderNode),
    SdRoundBox: plain(SdRoundBoxShaderNode),

    // Raymarching: domain operations
    SdRepeat: plain(SdRepeatShaderNode),
    SdRepeatX: plain(SdRepeatXShaderNode),
    SdRepeatXY: plain(SdRepeatXYShaderNode),
    SdRepeatY: plain(SdRepeatYShaderNode),
    SdRepeatYZ: plain(SdRepeatYZShaderNode),
    SdRepeatZ: plain(SdRepeatZShaderNode),
    SdRepeatZX: plain(SdRepeatZXShaderNode),
    TwistX: plain(TwistXShaderNode),
    TwistY: plain(TwistYShaderNode),
    TwistZ: plain(TwistZShaderNode),
    BendXY: plain(BendXYShaderNode),
    BendXZ: plain(BendXZShaderNode),
    BendYZ: plain(BendYZShaderNode),
    BendYX: plain(BendYXShaderNode),
    BendZX: plain(BendZXShaderNode),
    BendZY: plain(BendZYShaderNode),
    SdApplyTransform: plain(SdApplyTransformShaderNode),
    SdApplyWorldMatrix: namedUniform(SdApplyWorldMatrixShaderNode),

    // Raymarching: boolean operations
    OpUnion: plain(OpUnionShaderNode),
    OpSubtraction: plain(OpSubtractionShaderNode),
    OpSmoothUnion: plain(OpSmoothUnionShaderNode),
    OpSmoothSubtraction: plain(OpSmoothSubtractionShaderNode),
    OpSmoothIntersection: plain(OpSmoothIntersectionShaderNode),
  } satisfies Record<string, ShaderNodeFactory>)
);

// ---------------------------------------------------------------------------
// Graph construction
// ---------------------------------------------------------------------------

/**
 * Constructs concrete shader node instances from a JSON shader graph definition.
 * This function deserializes the JSON representation into actual shader node objects,
 * setting up their properties, connections, and default values based on the JSON data.
 * Nodes of unknown types are skipped.
 *
 * @param json - JSON object containing the complete shader graph definition with nodes and connections
 * @returns Object containing node instances record and array of texture names used
 */
export function constructShaderNodesFromJson(json: ShaderNodeJson): {
  nodeInstances: Record<string, AbstractShaderNode>;
  textureInfos: ShaderNodeTextureInfo[];
} {
  const nodeInstances: Record<string, AbstractShaderNode> = {};
  const nodes: Record<string, ShaderNodeJsonNode> = {};
  const context: ShaderNodeFactoryContext = { textureInfos: [] };
  for (const node of json.nodes) {
    nodes[node.id] = node;
    const nodeInstance = SHADER_NODE_FACTORIES.get(node.name)?.(node, context);
    if (nodeInstance != null) {
      nodeInstances[node.id] = nodeInstance;
    }
  }

  for (let i = 0; i < json.connections.length; i++) {
    const connection = json.connections[i];
    const inputNodeInstance = nodeInstances[connection.from.id] as AbstractShaderNode | undefined;
    const outputNodeInstance = nodeInstances[connection.to.id] as AbstractShaderNode | undefined;
    if (inputNodeInstance == null || outputNodeInstance == null) {
      Logger.default.error('inputNodeInstance or outputNodeInstance is null');
      continue;
    }

    // First, try to find sockets by name (for nodes with matching port names)
    let outputOfInputNode = inputNodeInstance.getOutput(connection.from.portName);
    let inputOfOutputNode = outputNodeInstance.getInput(connection.to.portName);

    // If name-based lookup fails for output, fall back to index-based lookup for output only
    if (outputOfInputNode == null) {
      let idx2 = 0;
      for (const key in nodes[connection.from.id].outputs) {
        if (key === connection.from.portName) {
          break;
        }
        idx2++;
      }
      outputOfInputNode = inputNodeInstance.getOutputs()[idx2];
    }

    // If name-based lookup fails for input, fall back to index-based lookup for input only
    if (inputOfOutputNode == null) {
      let idx = 0;
      for (const key in nodes[connection.to.id].inputs) {
        if (key === connection.to.portName) {
          break;
        }
        idx++;
      }
      inputOfOutputNode = outputNodeInstance.getInputs()[idx];
    }

    outputNodeInstance.addInputConnection(inputNodeInstance, outputOfInputNode, inputOfOutputNode);
  }

  applyTransformDistanceScales(json, nodeInstances);

  return { nodeInstances, textureInfos: context.textureInfos };
}

/**
 * Input ports that carry the SDF's spatial data (position or distance).
 * Everything else (translation, scale, smoothness, object id, ...) cannot connect
 * a transform node to the terminal's distance subtree, so it is not followed.
 */
const RAYMARCH_SPATIAL_INPUT_PORTS = new Set(['position', 'lhs', 'rhs', 'base', 'subtractor', 'value', 'in1']);

/**
 * Connects each raymarching terminal to the `SdApplyTransform` scale globals of its
 * distance subtree.
 *
 * A transform node scaled below 1 makes the local-space distances larger than the
 * world-space distances, so the terminal has to multiply them by the transform's
 * smallest axis scale (see {@link SdApplyTransformShader}). The traversal only follows
 * spatial ports, which guarantees that every collected transform is an ancestor of
 * the terminal in the SDF graph: its generated function call runs before the terminal
 * reads the global in every `map()` evaluation.
 *
 * @param json - JSON shader graph the node instances were created from
 * @param nodeInstances - Node instances of the graph
 */
function applyTransformDistanceScales(json: ShaderNodeJson, nodeInstances: Record<string, AbstractShaderNode>) {
  const incoming = new Map<string, { fromId: string; portName: string }[]>();
  for (const connection of json.connections) {
    let list = incoming.get(connection.to.id);
    if (list == null) {
      list = [];
      incoming.set(connection.to.id, list);
    }
    list.push({ fromId: connection.from.id, portName: connection.to.portName });
  }

  const pushSpatialInputs = (nodeId: string, stack: string[]) => {
    const connections = incoming.get(nodeId);
    if (connections == null) {
      return;
    }
    for (const connection of connections) {
      if (RAYMARCH_SPATIAL_INPUT_PORTS.has(connection.portName)) {
        stack.push(connection.fromId);
      }
    }
  };

  for (const node of json.nodes) {
    if (node.name !== 'OutUnion' && node.name !== 'OutDistance') {
      continue;
    }
    const terminal = nodeInstances[node.id] as
      | { setDistanceScaleGlobalNames?: (globalNames: readonly string[]) => void }
      | undefined;
    if (terminal?.setDistanceScaleGlobalNames == null) {
      continue;
    }

    const globalNames: string[] = [];
    const visited = new Set<string>();
    const stack: string[] = [];
    pushSpatialInputs(node.id, stack);
    while (stack.length > 0) {
      const nodeId = stack.pop()!;
      if (visited.has(nodeId)) {
        continue;
      }
      visited.add(nodeId);
      const instance = nodeInstances[nodeId];
      if (instance instanceof SdApplyTransformShaderNode) {
        globalNames.push(instance.distanceScaleGlobalName);
      }
      pushSpatialInputs(nodeId, stack);
    }

    if (globalNames.length > 0) {
      terminal.setDistanceScaleGlobalNames(globalNames);
    }
  }
}
