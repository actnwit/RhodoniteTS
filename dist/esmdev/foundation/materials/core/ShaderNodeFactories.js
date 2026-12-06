// src/foundation/materials/core/ShaderNodeFactories.ts
import { ComponentType } from "../../definitions/ComponentType.js";
import { CompositionType } from "../../definitions/CompositionType.js";
import { Scalar } from "../../math/Scalar.js";
import { Vector2 } from "../../math/Vector2.js";
import { Vector3 } from "../../math/Vector3.js";
import { Vector4 } from "../../math/Vector4.js";
import { Logger } from "../../misc/Logger.js";
import { AbsShaderNode } from "../nodes/AbsShaderNode.js";
import { AcosShaderNode } from "../nodes/AcosShaderNode.js";
import { AddShaderNode } from "../nodes/AddShaderNode.js";
import { AlphaTestShaderNode } from "../nodes/AlphaTestShaderNode.js";
import { AndShaderNode } from "../nodes/AndShaderNode.js";
import { Atan2ShaderNode } from "../nodes/Atan2ShaderNode.js";
import { AttributeColorShaderNode } from "../nodes/AttributeColorShaderNode.js";
import { AttributeInstanceIdsShaderNode } from "../nodes/AttributeInstanceIdsShaderNode.js";
import { AttributeJointShaderNode } from "../nodes/AttributeJointShaderNode.js";
import { AttributeNormalShaderNode } from "../nodes/AttributeNormalShaderNode.js";
import { AttributePositionShaderNode } from "../nodes/AttributePositionShaderNode.js";
import { AttributeTangentShaderNode } from "../nodes/AttributeTangentShaderNode.js";
import { AttributeTexcoordShaderNode } from "../nodes/AttributeTexcoordShaderNode.js";
import { AttributeWeightShaderNode } from "../nodes/AttributeWeightShaderNode.js";
import { BranchShaderNode } from "../nodes/BranchShaderNode.js";
import { CalcBitangentShaderNode } from "../nodes/CalcBitangentShaderNode.js";
import { CastToFloatShaderNode } from "../nodes/CastToFloatShaderNode.js";
import { ClampShaderNode } from "../nodes/ClampShaderNode.js";
import { ClassicShaderNode } from "../nodes/ClassicShaderNode.js";
import { ConstantScalarVariableShaderNode } from "../nodes/ConstantScalarVariableShaderNode.js";
import { ConstantVector2VariableShaderNode } from "../nodes/ConstantVector2VariableShaderNode.js";
import { ConstantVector3VariableShaderNode } from "../nodes/ConstantVector3VariableShaderNode.js";
import { ConstantVector4VariableShaderNode } from "../nodes/ConstantVector4VariableShaderNode.js";
import { CosShaderNode } from "../nodes/CosShaderNode.js";
import { DiscardShaderNode } from "../nodes/DiscardShaderNode.js";
import { DotProductShaderNode } from "../nodes/DotProductShaderNode.js";
import { EqualShaderNode } from "../nodes/EqualShaderNode.js";
import { FlatShaderNode } from "../nodes/FlatShaderNode.js";
import { GreaterOrEqualShaderNode } from "../nodes/GreaterOrEqualShaderNode.js";
import { GreaterShaderNode } from "../nodes/GreaterShaderNode.js";
import { GreaterThanShaderNode } from "../nodes/GreaterThanShaderNode.js";
import { LengthShaderNode } from "../nodes/LengthShaderNode.js";
import { LessOrEqualShaderNode } from "../nodes/LessOrEqualShaderNode.js";
import { LessThanShaderNode } from "../nodes/LessThanShaderNode.js";
import { MergeVectorShaderNode } from "../nodes/MergeVectorShaderNode.js";
import { MinShaderNode } from "../nodes/MinShaderNode.js";
import { MultiplyShaderNode } from "../nodes/MultiplyShaderNode.js";
import { NormalizeShaderNode } from "../nodes/NormalizeShaderNode.js";
import { NormalMatrixShaderNode } from "../nodes/NormalMatrixShaderNode.js";
import { NotEqualShaderNode } from "../nodes/NotEqualShaderNode.js";
import { OrShaderNode } from "../nodes/OrShaderNode.js";
import { OutColorShaderNode } from "../nodes/OutColorShaderNode.js";
import { OutPositionShaderNode } from "../nodes/OutPositionShaderNode.js";
import { PbrAnisotropyPropsShaderNode } from "../nodes/PbrAnisotropyPropsShaderNode.js";
import { PbrAnisotropyRotationShaderNode } from "../nodes/PbrAnisotropyRotationShaderNode.js";
import { PbrBaseColorPropsShaderNode } from "../nodes/PbrBaseColorPropsShaderNode.js";
import { PbrClearcoatPropsShaderNode } from "../nodes/PbrClearcoatPropsShaderNode.js";
import { PbrDiffuseTransmissionPropsShaderNode } from "../nodes/PbrDiffuseTransmissionPropsShaderNode.js";
import { PbrEmissivePropsShaderNode } from "../nodes/PbrEmissivePropsShaderNode.js";
import { PbrIridescencePropsShaderNode } from "../nodes/PbrIridescencePropsShaderNode.js";
import { PbrMetallicRoughnessPropsShaderNode } from "../nodes/PbrMetallicRoughnessPropsShaderNode.js";
import { PbrNormalPropsShaderNode } from "../nodes/PbrNormalPropsShaderNode.js";
import { PbrOcclusionPropsShaderNode } from "../nodes/PbrOcclusionPropsShaderNode.js";
import { PbrShaderShaderNode } from "../nodes/PbrShaderShaderNode.js";
import { PbrSheenPropsShaderNode } from "../nodes/PbrSheenPropsShaderNode.js";
import { PbrSpecularPropsShaderNode } from "../nodes/PbrSpecularPropsShaderNode.js";
import { PbrTransmissionPropsShaderNode } from "../nodes/PbrTransmissionPropsShaderNode.js";
import { PbrVolumePropsShaderNode } from "../nodes/PbrVolumePropsShaderNode.js";
import { PremultipliedAlphaShaderNode } from "../nodes/PremultipliedAlphaShaderNode.js";
import { ProcessGeometryShaderNode } from "../nodes/ProcessGeometryShaderNode.js";
import { ProjectionMatrixShaderNode } from "../nodes/ProjectionMatrixShaderNode.js";
import { Random_HashPRNGShaderNode } from "../nodes/Random_HashPRNGShaderNode.js";
import { Random_SinHashShaderNode } from "../nodes/Random_SinHashShaderNode.js";
import { RemapShaderNode } from "../nodes/RemapShaderNode.js";
import { BendXYShaderNode } from "../nodes/raymarching/BendXYShaderNode.js";
import { BendXZShaderNode } from "../nodes/raymarching/BendXZShaderNode.js";
import { BendYXShaderNode } from "../nodes/raymarching/BendYXShaderNode.js";
import { BendYZShaderNode } from "../nodes/raymarching/BendYZShaderNode.js";
import { BendZXShaderNode } from "../nodes/raymarching/BendZXShaderNode.js";
import { BendZYShaderNode } from "../nodes/raymarching/BendZYShaderNode.js";
import { InitialPositionShaderNode } from "../nodes/raymarching/InitialPositionShaderNode.js";
import { OpSmoothIntersectionShaderNode } from "../nodes/raymarching/OpSmoothIntersectionShaderNode.js";
import { OpSmoothSubtractionShaderNode } from "../nodes/raymarching/OpSmoothSubtractionShaderNode.js";
import { OpSmoothUnionShaderNode } from "../nodes/raymarching/OpSmoothUnionShaderNode.js";
import { OpSubtractionShaderNode } from "../nodes/raymarching/OpSubtractionShaderNode.js";
import { OpUnionShaderNode } from "../nodes/raymarching/OpUnionShaderNode.js";
import { OutDistanceShaderNode } from "../nodes/raymarching/OutDistanceShaderNode.js";
import { OutShadingColorShaderNode } from "../nodes/raymarching/OutShadingColorShaderNode.js";
import { OutUnionShaderNode } from "../nodes/raymarching/OutUnionShaderNode.js";
import { RaymarchCameraPositionShaderNode } from "../nodes/raymarching/RaymarchCameraPositionShaderNode.js";
import { RaymarchHitDistanceShaderNode } from "../nodes/raymarching/RaymarchHitDistanceShaderNode.js";
import { RaymarchHitNormalShaderNode } from "../nodes/raymarching/RaymarchHitNormalShaderNode.js";
import { RaymarchHitPositionShaderNode } from "../nodes/raymarching/RaymarchHitPositionShaderNode.js";
import { RaymarchObjectIdShaderNode } from "../nodes/raymarching/RaymarchObjectIdShaderNode.js";
import { RaymarchObjectIdUniformShaderNode } from "../nodes/raymarching/RaymarchObjectIdUniformShaderNode.js";
import { RaymarchRayDirectionShaderNode } from "../nodes/raymarching/RaymarchRayDirectionShaderNode.js";
import { RaymarchTBNShaderNode } from "../nodes/raymarching/RaymarchTBNShaderNode.js";
import { RaymarchViewDirectionShaderNode } from "../nodes/raymarching/RaymarchViewDirectionShaderNode.js";
import { SdApplyTransformShaderNode } from "../nodes/raymarching/SdApplyTransformShaderNode.js";
import { SdApplyWorldMatrixShaderNode } from "../nodes/raymarching/SdApplyWorldMatrixShaderNode.js";
import { SdBarXShaderNode } from "../nodes/raymarching/SdBarXShaderNode.js";
import { SdBarYShaderNode } from "../nodes/raymarching/SdBarYShaderNode.js";
import { SdBarZShaderNode } from "../nodes/raymarching/SdBarZShaderNode.js";
import { SdBoxShaderNode } from "../nodes/raymarching/SdBoxShaderNode.js";
import { SdCapsuleShaderNode } from "../nodes/raymarching/SdCapsuleShaderNode.js";
import { SdRepeatShaderNode } from "../nodes/raymarching/SdRepeatShaderNode.js";
import { SdRepeatXShaderNode } from "../nodes/raymarching/SdRepeatXShaderNode.js";
import { SdRepeatXYShaderNode } from "../nodes/raymarching/SdRepeatXYShaderNode.js";
import { SdRepeatYShaderNode } from "../nodes/raymarching/SdRepeatYShaderNode.js";
import { SdRepeatYZShaderNode } from "../nodes/raymarching/SdRepeatYZShaderNode.js";
import { SdRepeatZShaderNode } from "../nodes/raymarching/SdRepeatZShaderNode.js";
import { SdRepeatZXShaderNode } from "../nodes/raymarching/SdRepeatZXShaderNode.js";
import { SdRoundBoxShaderNode } from "../nodes/raymarching/SdRoundBoxShaderNode.js";
import { SdSphereShaderNode } from "../nodes/raymarching/SdSphereShaderNode.js";
import { SdTorusShaderNode } from "../nodes/raymarching/SdTorusShaderNode.js";
import { SdTubeXShaderNode } from "../nodes/raymarching/SdTubeXShaderNode.js";
import { SdTubeYShaderNode } from "../nodes/raymarching/SdTubeYShaderNode.js";
import { SdTubeZShaderNode } from "../nodes/raymarching/SdTubeZShaderNode.js";
import { TwistXShaderNode } from "../nodes/raymarching/TwistXShaderNode.js";
import { TwistYShaderNode } from "../nodes/raymarching/TwistYShaderNode.js";
import { TwistZShaderNode } from "../nodes/raymarching/TwistZShaderNode.js";
import { SinShaderNode } from "../nodes/SinShaderNode.js";
import { SmoothStepShaderNode } from "../nodes/SmoothStepShaderNode.js";
import { SplitVectorShaderNode } from "../nodes/SplitVectorShaderNode.js";
import { StepShaderNode } from "../nodes/StepShaderNode.js";
import { TanShaderNode } from "../nodes/TanShaderNode.js";
import { Texture2DShaderNode } from "../nodes/Texture2DShaderNode.js";
import { TimeShaderNode } from "../nodes/TimeShaderNode.js";
import { TransformShaderNode } from "../nodes/TransformShaderNode.js";
import { UniformDataShaderNode } from "../nodes/UniformDataShaderNode.js";
import { ViewMatrixShaderNode } from "../nodes/ViewMatrixShaderNode.js";
import { WorldMatrixShaderNode } from "../nodes/WorldMatrixShaderNode.js";
var SOCKET_COMPOSITION_PREFIXES = [
  ["Scalar", CompositionType.Scalar],
  ["Vector2", CompositionType.Vec2],
  ["Vector3", CompositionType.Vec3],
  ["Vector4", CompositionType.Vec4],
  ["Matrix2", CompositionType.Mat2],
  ["Matrix3", CompositionType.Mat3],
  ["Matrix4", CompositionType.Mat4]
];
var SOCKET_COMPONENT_TAGS = [
  ["<float>", ComponentType.Float],
  ["<int>", ComponentType.Int],
  ["<uint>", ComponentType.UnsignedInt],
  ["<bool>", ComponentType.Bool]
];
var SCALAR_AND_VECTORS = [
  CompositionType.Scalar,
  CompositionType.Vec2,
  CompositionType.Vec3,
  CompositionType.Vec4
];
var VECTORS = [CompositionType.Vec2, CompositionType.Vec3, CompositionType.Vec4];
var SCALAR_VECTORS_AND_MATRICES = [
  ...SCALAR_AND_VECTORS,
  CompositionType.Mat2,
  CompositionType.Mat3,
  CompositionType.Mat4
];
function compositionTypeOfSocket(socketName, allowed) {
  const entry = SOCKET_COMPOSITION_PREFIXES.find(([prefix]) => socketName.startsWith(prefix));
  return entry != null && allowed.includes(entry[1]) ? entry[1] : void 0;
}
function componentTypeOfSocket(socketName, allowed) {
  const entry = SOCKET_COMPONENT_TAGS.find(([tag]) => socketName.includes(tag));
  return entry != null && allowed.includes(entry[1]) ? entry[1] : void 0;
}
function logUnknownSocket(node, socketName) {
  Logger.default.error(`${node.name} node: Unknown socket name: ${socketName}`);
  return void 0;
}
function withShaderStage(nodeInstance, node) {
  nodeInstance.setShaderStage(node.controls.shaderStage.value);
  return nodeInstance;
}
function plain(NodeClass) {
  return () => new NodeClass();
}
function staged(NodeClass) {
  return (node) => withShaderStage(new NodeClass(), node);
}
function compositionTyped(NodeClass, allowed, socket = "out1") {
  return (node) => {
    const socketName = socket === "out1" ? node.outputs.out1.socket.name : node.inputs.in1.socket.name;
    const compositionType = compositionTypeOfSocket(socketName, allowed);
    if (compositionType == null) {
      return logUnknownSocket(node, socketName);
    }
    return withShaderStage(new NodeClass(compositionType, ComponentType.Float), node);
  };
}
function comparison(NodeClass) {
  return (node) => {
    const socketName = node.inputs.in1.socket.name;
    const componentType = componentTypeOfSocket(socketName, [
      ComponentType.Float,
      ComponentType.Int,
      ComponentType.UnsignedInt
    ]);
    if (componentType == null) {
      return logUnknownSocket(node, socketName);
    }
    return withShaderStage(new NodeClass(componentType), node);
  };
}
function namedUniform(NodeClass) {
  return (node) => {
    const nodeInstance = new NodeClass();
    nodeInstance.setUniformDataName(node.controls.name.value);
    return nodeInstance;
  };
}
function raymarchingTerminal(NodeClass) {
  return (node) => {
    const nodeInstance = new NodeClass();
    applyDistanceCorrectionUniformNames(nodeInstance, node);
    return nodeInstance;
  };
}
function applyDistanceCorrectionUniformNames(nodeInstance, node) {
  var _a, _b;
  const uniformNames = (_b = (_a = node.controls) == null ? void 0 : _a.distanceCorrectionMatrices) == null ? void 0 : _b.value;
  if (Array.isArray(uniformNames)) {
    const names = uniformNames.filter((name) => typeof name === "string" && name.length > 0);
    if (names.length > 0) {
      nodeInstance.setDistanceCorrectionUniformNames(names);
    }
  }
}
function createUniformData(node, compositionType, value) {
  const nodeInstance = new UniformDataShaderNode(compositionType, ComponentType.Float);
  nodeInstance.setDefaultInputValue("value", value);
  nodeInstance.setUniformDataName(node.controls.name.value);
  return nodeInstance;
}
function createTexture2D(node, context) {
  var _a, _b, _c, _d;
  const nodeInstance = new Texture2DShaderNode();
  const textureName = node.controls.name.value;
  const shaderStage = node.controls.shaderStage.value;
  const defaultTexture = (_b = (_a = node.controls.defaultTexture) == null ? void 0 : _a.value) != null ? _b : "dummyWhiteTexture";
  nodeInstance.setTextureName(textureName);
  nodeInstance.setShaderStage(shaderStage);
  nodeInstance.setSrgbFlag((_d = (_c = node.controls.sRGB) == null ? void 0 : _c.value) != null ? _d : true);
  context.textureInfos.push({ name: textureName, stage: shaderStage, defaultTexture });
  return nodeInstance;
}
function createLength(node) {
  var _a;
  const socketName = node.inputs.in1.socket.name;
  const compositionType = compositionTypeOfSocket(socketName, VECTORS);
  if (compositionType == null) {
    return logUnknownSocket(node, socketName);
  }
  const componentType = (_a = componentTypeOfSocket(socketName, [ComponentType.Int, ComponentType.UnsignedInt])) != null ? _a : ComponentType.Float;
  return withShaderStage(new LengthShaderNode(compositionType, componentType), node);
}
var TRANSFORM_MATRIX_TYPES = /* @__PURE__ */ new Map([
  [CompositionType.Vec2, CompositionType.Mat2],
  [CompositionType.Vec3, CompositionType.Mat3],
  [CompositionType.Vec4, CompositionType.Mat4]
]);
function createTransform(node) {
  const socketName = node.outputs.out1.socket.name;
  const vectorType = compositionTypeOfSocket(socketName, VECTORS);
  if (vectorType == null) {
    return logUnknownSocket(node, socketName);
  }
  const matrixType = TRANSFORM_MATRIX_TYPES.get(vectorType);
  return withShaderStage(
    new TransformShaderNode(matrixType, ComponentType.Float, vectorType, ComponentType.Float),
    node
  );
}
function createSplitVector(node) {
  var _a, _b, _c, _d, _e, _f, _g;
  const inputSocketName = ((_b = (_a = node.inputs.inXYZW) == null ? void 0 : _a.socket) == null ? void 0 : _b.name) || ((_d = (_c = node.inputs.inXYZ) == null ? void 0 : _c.socket) == null ? void 0 : _d.name) || ((_f = (_e = node.inputs.inXY) == null ? void 0 : _e.socket) == null ? void 0 : _f.name) || "";
  const componentType = (_g = componentTypeOfSocket(inputSocketName, [ComponentType.Int, ComponentType.UnsignedInt])) != null ? _g : ComponentType.Float;
  return withShaderStage(new SplitVectorShaderNode(componentType), node);
}
function createMergeVector(node) {
  var _a, _b, _c;
  const outputSocketName = ((_b = (_a = node.outputs.outXYZW) == null ? void 0 : _a.socket) == null ? void 0 : _b.name) || "";
  const componentType = (_c = componentTypeOfSocket(outputSocketName, [ComponentType.Int, ComponentType.UnsignedInt])) != null ? _c : ComponentType.Float;
  return withShaderStage(new MergeVectorShaderNode(componentType), node);
}
function createCastToFloat(node) {
  var _a, _b, _c, _d, _e, _f;
  const inputSocketName = ((_b = (_a = node.inputs.in1) == null ? void 0 : _a.socket) == null ? void 0 : _b.name) || "";
  const outputSocketName = ((_d = (_c = node.outputs.out1) == null ? void 0 : _c.socket) == null ? void 0 : _d.name) || "";
  const inputComponentType = (_e = componentTypeOfSocket(inputSocketName, [ComponentType.Bool, ComponentType.Int, ComponentType.UnsignedInt])) != null ? _e : ComponentType.Int;
  const compositionType = (_f = compositionTypeOfSocket(outputSocketName, SCALAR_AND_VECTORS)) != null ? _f : CompositionType.Scalar;
  return withShaderStage(new CastToFloatShaderNode(compositionType, inputComponentType), node);
}
function createBranch(node) {
  const socketName = node.outputs.out1.socket.name;
  const compositionType = compositionTypeOfSocket(socketName, SCALAR_AND_VECTORS);
  if (compositionType == null) {
    return logUnknownSocket(node, socketName);
  }
  const componentType = compositionType === CompositionType.Scalar && socketName.includes("<int>") ? ComponentType.Int : ComponentType.Float;
  return withShaderStage(new BranchShaderNode(compositionType, componentType), node);
}
var CLASSIC_SHADING_MODELS = {
  Lambert: 1,
  "Blinn-Phong": 2,
  Phong: 3
};
var DEFAULT_CLASSIC_SHADING_MODEL = CLASSIC_SHADING_MODELS["Blinn-Phong"];
function createClassicShader(node) {
  var _a, _b;
  const nodeInstance = withShaderStage(new ClassicShaderNode(), node);
  if (((_a = node.controls.shadingModel) == null ? void 0 : _a.value) != null) {
    nodeInstance.setShadingModel(
      (_b = CLASSIC_SHADING_MODELS[node.controls.shadingModel.value]) != null ? _b : DEFAULT_CLASSIC_SHADING_MODEL
    );
  }
  return nodeInstance;
}
var SHADER_NODE_FACTORIES = new Map(
  Object.entries({
    // Constants
    ConstantScalarBool: (node) => {
      const nodeInstance = new ConstantScalarVariableShaderNode(ComponentType.Bool);
      nodeInstance.setDefaultInputValue(Scalar.fromCopyNumber(node.controls.in1.value ? 1 : 0));
      return nodeInstance;
    },
    ConstantScalarFloat: (node) => {
      const nodeInstance = new ConstantScalarVariableShaderNode(ComponentType.Float);
      nodeInstance.setDefaultInputValue(Scalar.fromCopyNumber(node.controls.in1.value));
      return nodeInstance;
    },
    ConstantScalarUint: (node) => {
      const nodeInstance = new ConstantScalarVariableShaderNode(ComponentType.UnsignedInt);
      nodeInstance.setDefaultInputValue(Scalar.fromCopyNumber(node.controls.in1.value));
      return nodeInstance;
    },
    ConstantVector2Float: (node) => {
      const { in1, in2 } = node.controls;
      const nodeInstance = new ConstantVector2VariableShaderNode(ComponentType.Float);
      nodeInstance.setDefaultInputValue(Vector2.fromCopy2(in1.value, in2.value));
      return nodeInstance;
    },
    ConstantVector3Float: (node) => {
      const { in1, in2, in3 } = node.controls;
      const nodeInstance = new ConstantVector3VariableShaderNode(ComponentType.Float);
      nodeInstance.setDefaultInputValue(Vector3.fromCopy3(in1.value, in2.value, in3.value));
      return nodeInstance;
    },
    ConstantVector4Float: (node) => {
      const { in1, in2, in3, in4 } = node.controls;
      const nodeInstance = new ConstantVector4VariableShaderNode(ComponentType.Float);
      nodeInstance.setDefaultInputValue(Vector4.fromCopy4(in1.value, in2.value, in3.value, in4.value));
      return nodeInstance;
    },
    // Uniforms, textures and time
    UniformScalarFloat: (node) => createUniformData(node, CompositionType.Scalar, Scalar.fromCopyNumber(node.controls.initialValue.value)),
    UniformVector2Float: (node) => {
      const { initialX, initialY } = node.controls;
      return createUniformData(node, CompositionType.Vec2, Vector2.fromCopy2(initialX.value, initialY.value));
    },
    UniformVector3Float: (node) => {
      const { initialX, initialY, initialZ } = node.controls;
      return createUniformData(
        node,
        CompositionType.Vec3,
        Vector3.fromCopy3(initialX.value, initialY.value, initialZ.value)
      );
    },
    UniformVector4Float: (node) => {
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
    Dot: compositionTyped(DotProductShaderNode, VECTORS, "in1"),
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
    PremultipliedAlpha: (node) => withShaderStage(new PremultipliedAlphaShaderNode(ComponentType.Float), node),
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
    OpSmoothIntersection: plain(OpSmoothIntersectionShaderNode)
  })
);
function constructShaderNodesFromJson(json) {
  var _a;
  const nodeInstances = {};
  const nodes = {};
  const context = { textureInfos: [] };
  for (const node of json.nodes) {
    nodes[node.id] = node;
    const nodeInstance = (_a = SHADER_NODE_FACTORIES.get(node.name)) == null ? void 0 : _a(node, context);
    if (nodeInstance != null) {
      nodeInstances[node.id] = nodeInstance;
    }
  }
  for (let i = 0; i < json.connections.length; i++) {
    const connection = json.connections[i];
    const inputNodeInstance = nodeInstances[connection.from.id];
    const outputNodeInstance = nodeInstances[connection.to.id];
    if (inputNodeInstance == null || outputNodeInstance == null) {
      Logger.default.error("inputNodeInstance or outputNodeInstance is null");
      continue;
    }
    let outputOfInputNode = inputNodeInstance.getOutput(connection.from.portName);
    let inputOfOutputNode = outputNodeInstance.getInput(connection.to.portName);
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
var RAYMARCH_SPATIAL_INPUT_PORTS = /* @__PURE__ */ new Set(["position", "lhs", "rhs", "base", "subtractor", "value", "in1"]);
function applyTransformDistanceScales(json, nodeInstances) {
  const incoming = /* @__PURE__ */ new Map();
  for (const connection of json.connections) {
    let list = incoming.get(connection.to.id);
    if (list == null) {
      list = [];
      incoming.set(connection.to.id, list);
    }
    list.push({ fromId: connection.from.id, portName: connection.to.portName });
  }
  const pushSpatialInputs = (nodeId, stack) => {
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
    if (node.name !== "OutUnion" && node.name !== "OutDistance") {
      continue;
    }
    const terminal = nodeInstances[node.id];
    if ((terminal == null ? void 0 : terminal.setDistanceScaleGlobalNames) == null) {
      continue;
    }
    const globalNames = [];
    const visited = /* @__PURE__ */ new Set();
    const stack = [];
    pushSpatialInputs(node.id, stack);
    while (stack.length > 0) {
      const nodeId = stack.pop();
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
export {
  constructShaderNodesFromJson
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vbWF0ZXJpYWxzL2NvcmUvU2hhZGVyTm9kZUZhY3Rvcmllcy50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBTaGFkZXJOb2RlSnNvbiwgU2hhZGVyTm9kZUpzb25Ob2RlIH0gZnJvbSAnLi4vLi4vLi4vdHlwZXMvU2hhZGVyTm9kZUpzb24nO1xuaW1wb3J0IHsgQ29tcG9uZW50VHlwZSwgdHlwZSBDb21wb25lbnRUeXBlRW51bSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL0NvbXBvbmVudFR5cGUnO1xuaW1wb3J0IHsgQ29tcG9zaXRpb25UeXBlLCB0eXBlIENvbXBvc2l0aW9uVHlwZUVudW0gfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9Db21wb3NpdGlvblR5cGUnO1xuaW1wb3J0IHsgU2NhbGFyIH0gZnJvbSAnLi4vLi4vbWF0aC9TY2FsYXInO1xuaW1wb3J0IHsgVmVjdG9yMiB9IGZyb20gJy4uLy4uL21hdGgvVmVjdG9yMic7XG5pbXBvcnQgeyBWZWN0b3IzIH0gZnJvbSAnLi4vLi4vbWF0aC9WZWN0b3IzJztcbmltcG9ydCB7IFZlY3RvcjQgfSBmcm9tICcuLi8uLi9tYXRoL1ZlY3RvcjQnO1xuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vLi4vbWlzYy9Mb2dnZXInO1xuaW1wb3J0IHsgQWJzU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL0Fic1NoYWRlck5vZGUnO1xuaW1wb3J0IHsgQWNvc1NoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9BY29zU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBBZGRTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvQWRkU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBBbHBoYVRlc3RTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvQWxwaGFUZXN0U2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBBbmRTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvQW5kU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBBdGFuMlNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9BdGFuMlNoYWRlck5vZGUnO1xuaW1wb3J0IHsgQXR0cmlidXRlQ29sb3JTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvQXR0cmlidXRlQ29sb3JTaGFkZXJOb2RlJztcbmltcG9ydCB7IEF0dHJpYnV0ZUluc3RhbmNlSWRzU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL0F0dHJpYnV0ZUluc3RhbmNlSWRzU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBBdHRyaWJ1dGVKb2ludFNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9BdHRyaWJ1dGVKb2ludFNoYWRlck5vZGUnO1xuaW1wb3J0IHsgQXR0cmlidXRlTm9ybWFsU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL0F0dHJpYnV0ZU5vcm1hbFNoYWRlck5vZGUnO1xuaW1wb3J0IHsgQXR0cmlidXRlUG9zaXRpb25TaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvQXR0cmlidXRlUG9zaXRpb25TaGFkZXJOb2RlJztcbmltcG9ydCB7IEF0dHJpYnV0ZVRhbmdlbnRTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvQXR0cmlidXRlVGFuZ2VudFNoYWRlck5vZGUnO1xuaW1wb3J0IHsgQXR0cmlidXRlVGV4Y29vcmRTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvQXR0cmlidXRlVGV4Y29vcmRTaGFkZXJOb2RlJztcbmltcG9ydCB7IEF0dHJpYnV0ZVdlaWdodFNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9BdHRyaWJ1dGVXZWlnaHRTaGFkZXJOb2RlJztcbmltcG9ydCB7IEJyYW5jaFNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9CcmFuY2hTaGFkZXJOb2RlJztcbmltcG9ydCB7IENhbGNCaXRhbmdlbnRTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvQ2FsY0JpdGFuZ2VudFNoYWRlck5vZGUnO1xuaW1wb3J0IHsgQ2FzdFRvRmxvYXRTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvQ2FzdFRvRmxvYXRTaGFkZXJOb2RlJztcbmltcG9ydCB7IENsYW1wU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL0NsYW1wU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBDbGFzc2ljU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL0NsYXNzaWNTaGFkZXJOb2RlJztcbmltcG9ydCB7IENvbnN0YW50U2NhbGFyVmFyaWFibGVTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvQ29uc3RhbnRTY2FsYXJWYXJpYWJsZVNoYWRlck5vZGUnO1xuaW1wb3J0IHsgQ29uc3RhbnRWZWN0b3IyVmFyaWFibGVTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvQ29uc3RhbnRWZWN0b3IyVmFyaWFibGVTaGFkZXJOb2RlJztcbmltcG9ydCB7IENvbnN0YW50VmVjdG9yM1ZhcmlhYmxlU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL0NvbnN0YW50VmVjdG9yM1ZhcmlhYmxlU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBDb25zdGFudFZlY3RvcjRWYXJpYWJsZVNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9Db25zdGFudFZlY3RvcjRWYXJpYWJsZVNoYWRlck5vZGUnO1xuaW1wb3J0IHsgQ29zU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL0Nvc1NoYWRlck5vZGUnO1xuaW1wb3J0IHsgRGlzY2FyZFNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9EaXNjYXJkU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBEb3RQcm9kdWN0U2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL0RvdFByb2R1Y3RTaGFkZXJOb2RlJztcbmltcG9ydCB7IEVxdWFsU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL0VxdWFsU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBGbGF0U2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL0ZsYXRTaGFkZXJOb2RlJztcbmltcG9ydCB7IEdyZWF0ZXJPckVxdWFsU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL0dyZWF0ZXJPckVxdWFsU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBHcmVhdGVyU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL0dyZWF0ZXJTaGFkZXJOb2RlJztcbmltcG9ydCB7IEdyZWF0ZXJUaGFuU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL0dyZWF0ZXJUaGFuU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBMZW5ndGhTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvTGVuZ3RoU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBMZXNzT3JFcXVhbFNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9MZXNzT3JFcXVhbFNoYWRlck5vZGUnO1xuaW1wb3J0IHsgTGVzc1RoYW5TaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvTGVzc1RoYW5TaGFkZXJOb2RlJztcbmltcG9ydCB7IE1lcmdlVmVjdG9yU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL01lcmdlVmVjdG9yU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBNaW5TaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvTWluU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBNdWx0aXBseVNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9NdWx0aXBseVNoYWRlck5vZGUnO1xuaW1wb3J0IHsgTm9ybWFsaXplU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL05vcm1hbGl6ZVNoYWRlck5vZGUnO1xuaW1wb3J0IHsgTm9ybWFsTWF0cml4U2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL05vcm1hbE1hdHJpeFNoYWRlck5vZGUnO1xuaW1wb3J0IHsgTm90RXF1YWxTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvTm90RXF1YWxTaGFkZXJOb2RlJztcbmltcG9ydCB7IE9yU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL09yU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBPdXRDb2xvclNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9PdXRDb2xvclNoYWRlck5vZGUnO1xuaW1wb3J0IHsgT3V0UG9zaXRpb25TaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvT3V0UG9zaXRpb25TaGFkZXJOb2RlJztcbmltcG9ydCB7IFBickFuaXNvdHJvcHlQcm9wc1NoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9QYnJBbmlzb3Ryb3B5UHJvcHNTaGFkZXJOb2RlJztcbmltcG9ydCB7IFBickFuaXNvdHJvcHlSb3RhdGlvblNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9QYnJBbmlzb3Ryb3B5Um90YXRpb25TaGFkZXJOb2RlJztcbmltcG9ydCB7IFBickJhc2VDb2xvclByb3BzU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL1BickJhc2VDb2xvclByb3BzU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBQYnJDbGVhcmNvYXRQcm9wc1NoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9QYnJDbGVhcmNvYXRQcm9wc1NoYWRlck5vZGUnO1xuaW1wb3J0IHsgUGJyRGlmZnVzZVRyYW5zbWlzc2lvblByb3BzU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL1BickRpZmZ1c2VUcmFuc21pc3Npb25Qcm9wc1NoYWRlck5vZGUnO1xuaW1wb3J0IHsgUGJyRW1pc3NpdmVQcm9wc1NoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9QYnJFbWlzc2l2ZVByb3BzU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBQYnJJcmlkZXNjZW5jZVByb3BzU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL1BicklyaWRlc2NlbmNlUHJvcHNTaGFkZXJOb2RlJztcbmltcG9ydCB7IFBick1ldGFsbGljUm91Z2huZXNzUHJvcHNTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvUGJyTWV0YWxsaWNSb3VnaG5lc3NQcm9wc1NoYWRlck5vZGUnO1xuaW1wb3J0IHsgUGJyTm9ybWFsUHJvcHNTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvUGJyTm9ybWFsUHJvcHNTaGFkZXJOb2RlJztcbmltcG9ydCB7IFBick9jY2x1c2lvblByb3BzU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL1Bick9jY2x1c2lvblByb3BzU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBQYnJTaGFkZXJTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvUGJyU2hhZGVyU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBQYnJTaGVlblByb3BzU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL1BiclNoZWVuUHJvcHNTaGFkZXJOb2RlJztcbmltcG9ydCB7IFBiclNwZWN1bGFyUHJvcHNTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvUGJyU3BlY3VsYXJQcm9wc1NoYWRlck5vZGUnO1xuaW1wb3J0IHsgUGJyVHJhbnNtaXNzaW9uUHJvcHNTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvUGJyVHJhbnNtaXNzaW9uUHJvcHNTaGFkZXJOb2RlJztcbmltcG9ydCB7IFBiclZvbHVtZVByb3BzU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL1BiclZvbHVtZVByb3BzU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBQcmVtdWx0aXBsaWVkQWxwaGFTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvUHJlbXVsdGlwbGllZEFscGhhU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBQcm9jZXNzR2VvbWV0cnlTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvUHJvY2Vzc0dlb21ldHJ5U2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBQcm9qZWN0aW9uTWF0cml4U2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL1Byb2plY3Rpb25NYXRyaXhTaGFkZXJOb2RlJztcbmltcG9ydCB7IFJhbmRvbV9IYXNoUFJOR1NoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9SYW5kb21fSGFzaFBSTkdTaGFkZXJOb2RlJztcbmltcG9ydCB7IFJhbmRvbV9TaW5IYXNoU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL1JhbmRvbV9TaW5IYXNoU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBSZW1hcFNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9SZW1hcFNoYWRlck5vZGUnO1xuaW1wb3J0IHsgQmVuZFhZU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL3JheW1hcmNoaW5nL0JlbmRYWVNoYWRlck5vZGUnO1xuaW1wb3J0IHsgQmVuZFhaU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL3JheW1hcmNoaW5nL0JlbmRYWlNoYWRlck5vZGUnO1xuaW1wb3J0IHsgQmVuZFlYU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL3JheW1hcmNoaW5nL0JlbmRZWFNoYWRlck5vZGUnO1xuaW1wb3J0IHsgQmVuZFlaU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL3JheW1hcmNoaW5nL0JlbmRZWlNoYWRlck5vZGUnO1xuaW1wb3J0IHsgQmVuZFpYU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL3JheW1hcmNoaW5nL0JlbmRaWFNoYWRlck5vZGUnO1xuaW1wb3J0IHsgQmVuZFpZU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL3JheW1hcmNoaW5nL0JlbmRaWVNoYWRlck5vZGUnO1xuaW1wb3J0IHsgSW5pdGlhbFBvc2l0aW9uU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL3JheW1hcmNoaW5nL0luaXRpYWxQb3NpdGlvblNoYWRlck5vZGUnO1xuaW1wb3J0IHsgT3BTbW9vdGhJbnRlcnNlY3Rpb25TaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvcmF5bWFyY2hpbmcvT3BTbW9vdGhJbnRlcnNlY3Rpb25TaGFkZXJOb2RlJztcbmltcG9ydCB7IE9wU21vb3RoU3VidHJhY3Rpb25TaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvcmF5bWFyY2hpbmcvT3BTbW9vdGhTdWJ0cmFjdGlvblNoYWRlck5vZGUnO1xuaW1wb3J0IHsgT3BTbW9vdGhVbmlvblNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9yYXltYXJjaGluZy9PcFNtb290aFVuaW9uU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBPcFN1YnRyYWN0aW9uU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL3JheW1hcmNoaW5nL09wU3VidHJhY3Rpb25TaGFkZXJOb2RlJztcbmltcG9ydCB7IE9wVW5pb25TaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvcmF5bWFyY2hpbmcvT3BVbmlvblNoYWRlck5vZGUnO1xuaW1wb3J0IHsgT3V0RGlzdGFuY2VTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvcmF5bWFyY2hpbmcvT3V0RGlzdGFuY2VTaGFkZXJOb2RlJztcbmltcG9ydCB7IE91dFNoYWRpbmdDb2xvclNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9yYXltYXJjaGluZy9PdXRTaGFkaW5nQ29sb3JTaGFkZXJOb2RlJztcbmltcG9ydCB7IE91dFVuaW9uU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL3JheW1hcmNoaW5nL091dFVuaW9uU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBSYXltYXJjaENhbWVyYVBvc2l0aW9uU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL3JheW1hcmNoaW5nL1JheW1hcmNoQ2FtZXJhUG9zaXRpb25TaGFkZXJOb2RlJztcbmltcG9ydCB7IFJheW1hcmNoSGl0RGlzdGFuY2VTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvcmF5bWFyY2hpbmcvUmF5bWFyY2hIaXREaXN0YW5jZVNoYWRlck5vZGUnO1xuaW1wb3J0IHsgUmF5bWFyY2hIaXROb3JtYWxTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvcmF5bWFyY2hpbmcvUmF5bWFyY2hIaXROb3JtYWxTaGFkZXJOb2RlJztcbmltcG9ydCB7IFJheW1hcmNoSGl0UG9zaXRpb25TaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvcmF5bWFyY2hpbmcvUmF5bWFyY2hIaXRQb3NpdGlvblNoYWRlck5vZGUnO1xuaW1wb3J0IHsgUmF5bWFyY2hPYmplY3RJZFNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9yYXltYXJjaGluZy9SYXltYXJjaE9iamVjdElkU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBSYXltYXJjaE9iamVjdElkVW5pZm9ybVNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9yYXltYXJjaGluZy9SYXltYXJjaE9iamVjdElkVW5pZm9ybVNoYWRlck5vZGUnO1xuaW1wb3J0IHsgUmF5bWFyY2hSYXlEaXJlY3Rpb25TaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvcmF5bWFyY2hpbmcvUmF5bWFyY2hSYXlEaXJlY3Rpb25TaGFkZXJOb2RlJztcbmltcG9ydCB7IFJheW1hcmNoVEJOU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL3JheW1hcmNoaW5nL1JheW1hcmNoVEJOU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBSYXltYXJjaFZpZXdEaXJlY3Rpb25TaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvcmF5bWFyY2hpbmcvUmF5bWFyY2hWaWV3RGlyZWN0aW9uU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBTZEFwcGx5VHJhbnNmb3JtU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL3JheW1hcmNoaW5nL1NkQXBwbHlUcmFuc2Zvcm1TaGFkZXJOb2RlJztcbmltcG9ydCB7IFNkQXBwbHlXb3JsZE1hdHJpeFNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9yYXltYXJjaGluZy9TZEFwcGx5V29ybGRNYXRyaXhTaGFkZXJOb2RlJztcbmltcG9ydCB7IFNkQmFyWFNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9yYXltYXJjaGluZy9TZEJhclhTaGFkZXJOb2RlJztcbmltcG9ydCB7IFNkQmFyWVNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9yYXltYXJjaGluZy9TZEJhcllTaGFkZXJOb2RlJztcbmltcG9ydCB7IFNkQmFyWlNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9yYXltYXJjaGluZy9TZEJhclpTaGFkZXJOb2RlJztcbmltcG9ydCB7IFNkQm94U2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL3JheW1hcmNoaW5nL1NkQm94U2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBTZENhcHN1bGVTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvcmF5bWFyY2hpbmcvU2RDYXBzdWxlU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBTZFJlcGVhdFNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9yYXltYXJjaGluZy9TZFJlcGVhdFNoYWRlck5vZGUnO1xuaW1wb3J0IHsgU2RSZXBlYXRYU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL3JheW1hcmNoaW5nL1NkUmVwZWF0WFNoYWRlck5vZGUnO1xuaW1wb3J0IHsgU2RSZXBlYXRYWVNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9yYXltYXJjaGluZy9TZFJlcGVhdFhZU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBTZFJlcGVhdFlTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvcmF5bWFyY2hpbmcvU2RSZXBlYXRZU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBTZFJlcGVhdFlaU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL3JheW1hcmNoaW5nL1NkUmVwZWF0WVpTaGFkZXJOb2RlJztcbmltcG9ydCB7IFNkUmVwZWF0WlNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9yYXltYXJjaGluZy9TZFJlcGVhdFpTaGFkZXJOb2RlJztcbmltcG9ydCB7IFNkUmVwZWF0WlhTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvcmF5bWFyY2hpbmcvU2RSZXBlYXRaWFNoYWRlck5vZGUnO1xuaW1wb3J0IHsgU2RSb3VuZEJveFNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9yYXltYXJjaGluZy9TZFJvdW5kQm94U2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBTZFNwaGVyZVNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9yYXltYXJjaGluZy9TZFNwaGVyZVNoYWRlck5vZGUnO1xuaW1wb3J0IHsgU2RUb3J1c1NoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9yYXltYXJjaGluZy9TZFRvcnVzU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBTZFR1YmVYU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL3JheW1hcmNoaW5nL1NkVHViZVhTaGFkZXJOb2RlJztcbmltcG9ydCB7IFNkVHViZVlTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvcmF5bWFyY2hpbmcvU2RUdWJlWVNoYWRlck5vZGUnO1xuaW1wb3J0IHsgU2RUdWJlWlNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9yYXltYXJjaGluZy9TZFR1YmVaU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBUd2lzdFhTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvcmF5bWFyY2hpbmcvVHdpc3RYU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBUd2lzdFlTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvcmF5bWFyY2hpbmcvVHdpc3RZU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBUd2lzdFpTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvcmF5bWFyY2hpbmcvVHdpc3RaU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBTaW5TaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvU2luU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBTbW9vdGhTdGVwU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL1Ntb290aFN0ZXBTaGFkZXJOb2RlJztcbmltcG9ydCB7IFNwbGl0VmVjdG9yU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL1NwbGl0VmVjdG9yU2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBTdGVwU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL1N0ZXBTaGFkZXJOb2RlJztcbmltcG9ydCB7IFRhblNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9UYW5TaGFkZXJOb2RlJztcbmltcG9ydCB7IFRleHR1cmUyRFNoYWRlck5vZGUgfSBmcm9tICcuLi9ub2Rlcy9UZXh0dXJlMkRTaGFkZXJOb2RlJztcbmltcG9ydCB7IFRpbWVTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvVGltZVNoYWRlck5vZGUnO1xuaW1wb3J0IHsgVHJhbnNmb3JtU2hhZGVyTm9kZSB9IGZyb20gJy4uL25vZGVzL1RyYW5zZm9ybVNoYWRlck5vZGUnO1xuaW1wb3J0IHsgVW5pZm9ybURhdGFTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvVW5pZm9ybURhdGFTaGFkZXJOb2RlJztcbmltcG9ydCB7IFZpZXdNYXRyaXhTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvVmlld01hdHJpeFNoYWRlck5vZGUnO1xuaW1wb3J0IHsgV29ybGRNYXRyaXhTaGFkZXJOb2RlIH0gZnJvbSAnLi4vbm9kZXMvV29ybGRNYXRyaXhTaGFkZXJOb2RlJztcbmltcG9ydCB0eXBlIHsgQWJzdHJhY3RTaGFkZXJOb2RlIH0gZnJvbSAnLi9BYnN0cmFjdFNoYWRlck5vZGUnO1xuXG4vKipcbiAqIEEgdGV4dHVyZSB0aGF0IGEgYFRleHR1cmUyRGAgbm9kZSBvZiBhIEpTT04gc2hhZGVyIGdyYXBoIHNhbXBsZXMuXG4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgU2hhZGVyTm9kZVRleHR1cmVJbmZvIHtcbiAgbmFtZTogc3RyaW5nO1xuICBzdGFnZTogc3RyaW5nO1xuICBkZWZhdWx0VGV4dHVyZTogc3RyaW5nO1xufVxuXG4vKipcbiAqIFN0YXRlIHNoYXJlZCBieSB0aGUgZmFjdG9yaWVzIHdoaWxlIG9uZSBKU09OIHNoYWRlciBncmFwaCBpcyBjb252ZXJ0ZWQuXG4gKi9cbmludGVyZmFjZSBTaGFkZXJOb2RlRmFjdG9yeUNvbnRleHQge1xuICByZWFkb25seSB0ZXh0dXJlSW5mb3M6IFNoYWRlck5vZGVUZXh0dXJlSW5mb1tdO1xufVxuXG4vKipcbiAqIENyZWF0ZXMgdGhlIHNoYWRlciBub2RlIGZvciBvbmUgSlNPTiBub2RlLCBvciByZXR1cm5zIGB1bmRlZmluZWRgIChhZnRlciBsb2dnaW5nIHRoZSByZWFzb24pXG4gKiB3aGVuIHRoZSBKU09OIG5vZGUgY2Fubm90IGJlIGNvbnZlcnRlZC5cbiAqL1xudHlwZSBTaGFkZXJOb2RlRmFjdG9yeSA9IChcbiAgbm9kZTogU2hhZGVyTm9kZUpzb25Ob2RlLFxuICBjb250ZXh0OiBTaGFkZXJOb2RlRmFjdG9yeUNvbnRleHRcbikgPT4gQWJzdHJhY3RTaGFkZXJOb2RlIHwgdW5kZWZpbmVkO1xuXG50eXBlIE5vZGVDb25zdHJ1Y3RvciA9IG5ldyAoKSA9PiBBYnN0cmFjdFNoYWRlck5vZGU7XG50eXBlIENvbXBvc2l0aW9uVHlwZWROb2RlQ29uc3RydWN0b3IgPSBuZXcgKFxuICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZUVudW0sXG4gIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGVFbnVtXG4pID0+IEFic3RyYWN0U2hhZGVyTm9kZTtcbnR5cGUgQ29tcG9uZW50VHlwZWROb2RlQ29uc3RydWN0b3IgPSBuZXcgKGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGVFbnVtKSA9PiBBYnN0cmFjdFNoYWRlck5vZGU7XG5cbi8vIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLVxuLy8gU29ja2V0IG5hbWUgcGFyc2luZ1xuLy9cbi8vIFNvY2tldCBuYW1lcyBvZiB0aGUgbm9kZSBlZGl0b3IgZW5jb2RlIHRoZSB2YWx1ZSB0eXBlLCBlLmcuICdWZWN0b3IzPGZsb2F0Picgb3IgJ1NjYWxhcjx1aW50PicuXG4vLyAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cblxuY29uc3QgU09DS0VUX0NPTVBPU0lUSU9OX1BSRUZJWEVTOiBSZWFkb25seUFycmF5PHJlYWRvbmx5IFtzdHJpbmcsIENvbXBvc2l0aW9uVHlwZUVudW1dPiA9IFtcbiAgWydTY2FsYXInLCBDb21wb3NpdGlvblR5cGUuU2NhbGFyXSxcbiAgWydWZWN0b3IyJywgQ29tcG9zaXRpb25UeXBlLlZlYzJdLFxuICBbJ1ZlY3RvcjMnLCBDb21wb3NpdGlvblR5cGUuVmVjM10sXG4gIFsnVmVjdG9yNCcsIENvbXBvc2l0aW9uVHlwZS5WZWM0XSxcbiAgWydNYXRyaXgyJywgQ29tcG9zaXRpb25UeXBlLk1hdDJdLFxuICBbJ01hdHJpeDMnLCBDb21wb3NpdGlvblR5cGUuTWF0M10sXG4gIFsnTWF0cml4NCcsIENvbXBvc2l0aW9uVHlwZS5NYXQ0XSxcbl07XG5cbmNvbnN0IFNPQ0tFVF9DT01QT05FTlRfVEFHUzogUmVhZG9ubHlBcnJheTxyZWFkb25seSBbc3RyaW5nLCBDb21wb25lbnRUeXBlRW51bV0+ID0gW1xuICBbJzxmbG9hdD4nLCBDb21wb25lbnRUeXBlLkZsb2F0XSxcbiAgWyc8aW50PicsIENvbXBvbmVudFR5cGUuSW50XSxcbiAgWyc8dWludD4nLCBDb21wb25lbnRUeXBlLlVuc2lnbmVkSW50XSxcbiAgWyc8Ym9vbD4nLCBDb21wb25lbnRUeXBlLkJvb2xdLFxuXTtcblxuY29uc3QgU0NBTEFSX0FORF9WRUNUT1JTID0gW1xuICBDb21wb3NpdGlvblR5cGUuU2NhbGFyLFxuICBDb21wb3NpdGlvblR5cGUuVmVjMixcbiAgQ29tcG9zaXRpb25UeXBlLlZlYzMsXG4gIENvbXBvc2l0aW9uVHlwZS5WZWM0LFxuXSBhcyBjb25zdDtcbmNvbnN0IFZFQ1RPUlMgPSBbQ29tcG9zaXRpb25UeXBlLlZlYzIsIENvbXBvc2l0aW9uVHlwZS5WZWMzLCBDb21wb3NpdGlvblR5cGUuVmVjNF0gYXMgY29uc3Q7XG5jb25zdCBTQ0FMQVJfVkVDVE9SU19BTkRfTUFUUklDRVMgPSBbXG4gIC4uLlNDQUxBUl9BTkRfVkVDVE9SUyxcbiAgQ29tcG9zaXRpb25UeXBlLk1hdDIsXG4gIENvbXBvc2l0aW9uVHlwZS5NYXQzLFxuICBDb21wb3NpdGlvblR5cGUuTWF0NCxcbl0gYXMgY29uc3Q7XG5cbi8qKlxuICogUmV0dXJucyB0aGUgY29tcG9zaXRpb24gdHlwZSB0aGF0IGEgc29ja2V0IG5hbWUgc3RhcnRzIHdpdGgsIGlmIGl0IGlzIG9uZSBvZiBgYWxsb3dlZGAuXG4gKi9cbmZ1bmN0aW9uIGNvbXBvc2l0aW9uVHlwZU9mU29ja2V0KFxuICBzb2NrZXROYW1lOiBzdHJpbmcsXG4gIGFsbG93ZWQ6IHJlYWRvbmx5IENvbXBvc2l0aW9uVHlwZUVudW1bXVxuKTogQ29tcG9zaXRpb25UeXBlRW51bSB8IHVuZGVmaW5lZCB7XG4gIGNvbnN0IGVudHJ5ID0gU09DS0VUX0NPTVBPU0lUSU9OX1BSRUZJWEVTLmZpbmQoKFtwcmVmaXhdKSA9PiBzb2NrZXROYW1lLnN0YXJ0c1dpdGgocHJlZml4KSk7XG4gIHJldHVybiBlbnRyeSAhPSBudWxsICYmIGFsbG93ZWQuaW5jbHVkZXMoZW50cnlbMV0pID8gZW50cnlbMV0gOiB1bmRlZmluZWQ7XG59XG5cbi8qKlxuICogUmV0dXJucyB0aGUgY29tcG9uZW50IHR5cGUgdGFnZ2VkIGluIGEgc29ja2V0IG5hbWUsIGlmIGl0IGlzIG9uZSBvZiBgYWxsb3dlZGAuXG4gKi9cbmZ1bmN0aW9uIGNvbXBvbmVudFR5cGVPZlNvY2tldChcbiAgc29ja2V0TmFtZTogc3RyaW5nLFxuICBhbGxvd2VkOiByZWFkb25seSBDb21wb25lbnRUeXBlRW51bVtdXG4pOiBDb21wb25lbnRUeXBlRW51bSB8IHVuZGVmaW5lZCB7XG4gIGNvbnN0IGVudHJ5ID0gU09DS0VUX0NPTVBPTkVOVF9UQUdTLmZpbmQoKFt0YWddKSA9PiBzb2NrZXROYW1lLmluY2x1ZGVzKHRhZykpO1xuICByZXR1cm4gZW50cnkgIT0gbnVsbCAmJiBhbGxvd2VkLmluY2x1ZGVzKGVudHJ5WzFdKSA/IGVudHJ5WzFdIDogdW5kZWZpbmVkO1xufVxuXG5mdW5jdGlvbiBsb2dVbmtub3duU29ja2V0KG5vZGU6IFNoYWRlck5vZGVKc29uTm9kZSwgc29ja2V0TmFtZTogc3RyaW5nKTogdW5kZWZpbmVkIHtcbiAgTG9nZ2VyLmRlZmF1bHQuZXJyb3IoYCR7bm9kZS5uYW1lfSBub2RlOiBVbmtub3duIHNvY2tldCBuYW1lOiAke3NvY2tldE5hbWV9YCk7XG4gIHJldHVybiB1bmRlZmluZWQ7XG59XG5cbmZ1bmN0aW9uIHdpdGhTaGFkZXJTdGFnZTxUIGV4dGVuZHMgQWJzdHJhY3RTaGFkZXJOb2RlPihub2RlSW5zdGFuY2U6IFQsIG5vZGU6IFNoYWRlck5vZGVKc29uTm9kZSk6IFQge1xuICBub2RlSW5zdGFuY2Uuc2V0U2hhZGVyU3RhZ2Uobm9kZS5jb250cm9scy5zaGFkZXJTdGFnZS52YWx1ZSk7XG4gIHJldHVybiBub2RlSW5zdGFuY2U7XG59XG5cbi8vIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLVxuLy8gRmFjdG9yeSBidWlsZGVycyBmb3IgdGhlIGNvbW1vbiBub2RlIHNoYXBlc1xuLy8gLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tXG5cbi8qKiBBIG5vZGUgd2l0aG91dCB0eXBlIHBhcmFtZXRlcnMgb3Igc2V0dGluZ3MuICovXG5mdW5jdGlvbiBwbGFpbihOb2RlQ2xhc3M6IE5vZGVDb25zdHJ1Y3Rvcik6IFNoYWRlck5vZGVGYWN0b3J5IHtcbiAgcmV0dXJuICgpID0+IG5ldyBOb2RlQ2xhc3MoKTtcbn1cblxuLyoqIEEgbm9kZSB3aXRob3V0IHR5cGUgcGFyYW1ldGVycyB3aG9zZSBzaGFkZXIgc3RhZ2UgaXMgc2V0IGJ5IHRoZSBub2RlIGVkaXRvci4gKi9cbmZ1bmN0aW9uIHN0YWdlZChOb2RlQ2xhc3M6IE5vZGVDb25zdHJ1Y3Rvcik6IFNoYWRlck5vZGVGYWN0b3J5IHtcbiAgcmV0dXJuIG5vZGUgPT4gd2l0aFNoYWRlclN0YWdlKG5ldyBOb2RlQ2xhc3MoKSwgbm9kZSk7XG59XG5cbi8qKlxuICogQSBmbG9hdCBub2RlIHdob3NlIGNvbXBvc2l0aW9uIHR5cGUgZm9sbG93cyBpdHMgZmlyc3Qgb3V0cHV0IHNvY2tldCAob3IgZmlyc3QgaW5wdXQgc29ja2V0KS5cbiAqL1xuZnVuY3Rpb24gY29tcG9zaXRpb25UeXBlZChcbiAgTm9kZUNsYXNzOiBDb21wb3NpdGlvblR5cGVkTm9kZUNvbnN0cnVjdG9yLFxuICBhbGxvd2VkOiByZWFkb25seSBDb21wb3NpdGlvblR5cGVFbnVtW10sXG4gIHNvY2tldDogJ291dDEnIHwgJ2luMScgPSAnb3V0MSdcbik6IFNoYWRlck5vZGVGYWN0b3J5IHtcbiAgcmV0dXJuIG5vZGUgPT4ge1xuICAgIGNvbnN0IHNvY2tldE5hbWUgPSBzb2NrZXQgPT09ICdvdXQxJyA/IG5vZGUub3V0cHV0cy5vdXQxLnNvY2tldC5uYW1lIDogbm9kZS5pbnB1dHMuaW4xLnNvY2tldC5uYW1lO1xuICAgIGNvbnN0IGNvbXBvc2l0aW9uVHlwZSA9IGNvbXBvc2l0aW9uVHlwZU9mU29ja2V0KHNvY2tldE5hbWUsIGFsbG93ZWQpO1xuICAgIGlmIChjb21wb3NpdGlvblR5cGUgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIGxvZ1Vua25vd25Tb2NrZXQobm9kZSwgc29ja2V0TmFtZSk7XG4gICAgfVxuICAgIHJldHVybiB3aXRoU2hhZGVyU3RhZ2UobmV3IE5vZGVDbGFzcyhjb21wb3NpdGlvblR5cGUsIENvbXBvbmVudFR5cGUuRmxvYXQpLCBub2RlKTtcbiAgfTtcbn1cblxuLyoqIEEgY29tcGFyaXNvbiBub2RlIHdob3NlIGNvbXBvbmVudCB0eXBlIGZvbGxvd3MgaXRzIGZpcnN0IGlucHV0IHNvY2tldC4gKi9cbmZ1bmN0aW9uIGNvbXBhcmlzb24oTm9kZUNsYXNzOiBDb21wb25lbnRUeXBlZE5vZGVDb25zdHJ1Y3Rvcik6IFNoYWRlck5vZGVGYWN0b3J5IHtcbiAgcmV0dXJuIG5vZGUgPT4ge1xuICAgIGNvbnN0IHNvY2tldE5hbWUgPSBub2RlLmlucHV0cy5pbjEuc29ja2V0Lm5hbWU7XG4gICAgY29uc3QgY29tcG9uZW50VHlwZSA9IGNvbXBvbmVudFR5cGVPZlNvY2tldChzb2NrZXROYW1lLCBbXG4gICAgICBDb21wb25lbnRUeXBlLkZsb2F0LFxuICAgICAgQ29tcG9uZW50VHlwZS5JbnQsXG4gICAgICBDb21wb25lbnRUeXBlLlVuc2lnbmVkSW50LFxuICAgIF0pO1xuICAgIGlmIChjb21wb25lbnRUeXBlID09IG51bGwpIHtcbiAgICAgIHJldHVybiBsb2dVbmtub3duU29ja2V0KG5vZGUsIHNvY2tldE5hbWUpO1xuICAgIH1cbiAgICByZXR1cm4gd2l0aFNoYWRlclN0YWdlKG5ldyBOb2RlQ2xhc3MoY29tcG9uZW50VHlwZSksIG5vZGUpO1xuICB9O1xufVxuXG4vKiogQSByYXltYXJjaGluZyBub2RlIHRoYXQgcmVhZHMgYSBwZXItbWF0ZXJpYWwgdW5pZm9ybSBuYW1lZCBieSB0aGUgbm9kZSBlZGl0b3IuICovXG5mdW5jdGlvbiBuYW1lZFVuaWZvcm0oTm9kZUNsYXNzOiBuZXcgKCkgPT4gQWJzdHJhY3RTaGFkZXJOb2RlICYgeyBzZXRVbmlmb3JtRGF0YU5hbWUodmFsdWU6IHN0cmluZyk6IHZvaWQgfSkge1xuICByZXR1cm4gKG5vZGU6IFNoYWRlck5vZGVKc29uTm9kZSkgPT4ge1xuICAgIGNvbnN0IG5vZGVJbnN0YW5jZSA9IG5ldyBOb2RlQ2xhc3MoKTtcbiAgICBub2RlSW5zdGFuY2Uuc2V0VW5pZm9ybURhdGFOYW1lKG5vZGUuY29udHJvbHMubmFtZS52YWx1ZSk7XG4gICAgcmV0dXJuIG5vZGVJbnN0YW5jZTtcbiAgfTtcbn1cblxuLyoqIEEgcmF5bWFyY2hpbmcgdGVybWluYWwgbm9kZSAoYE91dERpc3RhbmNlYCAvIGBPdXRVbmlvbmApLiAqL1xuZnVuY3Rpb24gcmF5bWFyY2hpbmdUZXJtaW5hbChcbiAgTm9kZUNsYXNzOiBuZXcgKCkgPT4gQWJzdHJhY3RTaGFkZXJOb2RlICYge1xuICAgIHNldERpc3RhbmNlQ29ycmVjdGlvblVuaWZvcm1OYW1lcyh1bmlmb3JtTmFtZXM6IHJlYWRvbmx5IHN0cmluZ1tdKTogdm9pZDtcbiAgfVxuKSB7XG4gIHJldHVybiAobm9kZTogU2hhZGVyTm9kZUpzb25Ob2RlKSA9PiB7XG4gICAgY29uc3Qgbm9kZUluc3RhbmNlID0gbmV3IE5vZGVDbGFzcygpO1xuICAgIGFwcGx5RGlzdGFuY2VDb3JyZWN0aW9uVW5pZm9ybU5hbWVzKG5vZGVJbnN0YW5jZSwgbm9kZSk7XG4gICAgcmV0dXJuIG5vZGVJbnN0YW5jZTtcbiAgfTtcbn1cblxuLyoqXG4gKiBQYXNzZXMgdGhlIHBlci1jb21wb25lbnQgd29ybGQgbWF0cml4IHVuaWZvcm0gbmFtZXMgb2YgYSByYXltYXJjaGluZyB0ZXJtaW5hbCBub2RlXG4gKiB0byB0aGUgZ2VuZXJhdGVkIGZ1bmN0aW9uLlxuICpcbiAqIGBNYXRlcmlhbEhlbHBlci5jb2xsZWN0UnJuSnNvbmAgc3RhbXBzIHRoZW0gb24gdGhlIHRlcm1pbmFsIG5vZGVzIG9mIGVhY2ggY29tcG9uZW50XG4gKiB0aGF0IHVzZXMgYFNkQXBwbHlXb3JsZE1hdHJpeGAsIHNvIHRoZSB0ZXJtaW5hbCBmdW5jdGlvbiBjYW4gY29udmVydCB0aGUgY29tcG9uZW50J3NcbiAqIGxvY2FsLXNwYWNlIGRpc3RhbmNlIGludG8gYSBjb25zZXJ2YXRpdmUgd29ybGQtc3BhY2UgZGlzdGFuY2UuXG4gKlxuICogQHBhcmFtIG5vZGVJbnN0YW5jZSAtIFRoZSB0ZXJtaW5hbCBub2RlIGluc3RhbmNlIChgT3V0VW5pb25gIG9yIGBPdXREaXN0YW5jZWApXG4gKiBAcGFyYW0gbm9kZSAtIFRoZSBKU09OIG5vZGUgdGhlIGluc3RhbmNlIHdhcyBjcmVhdGVkIGZyb21cbiAqL1xuZnVuY3Rpb24gYXBwbHlEaXN0YW5jZUNvcnJlY3Rpb25Vbmlmb3JtTmFtZXMoXG4gIG5vZGVJbnN0YW5jZToge1xuICAgIHNldERpc3RhbmNlQ29ycmVjdGlvblVuaWZvcm1OYW1lczogKHVuaWZvcm1OYW1lczogcmVhZG9ubHkgc3RyaW5nW10pID0+IHZvaWQ7XG4gIH0sXG4gIG5vZGU6IHsgY29udHJvbHM/OiBSZWNvcmQ8c3RyaW5nLCB7IHZhbHVlPzogdW5rbm93biB9PiB9XG4pIHtcbiAgY29uc3QgdW5pZm9ybU5hbWVzID0gbm9kZS5jb250cm9scz8uZGlzdGFuY2VDb3JyZWN0aW9uTWF0cmljZXM/LnZhbHVlO1xuICBpZiAoQXJyYXkuaXNBcnJheSh1bmlmb3JtTmFtZXMpKSB7XG4gICAgY29uc3QgbmFtZXMgPSB1bmlmb3JtTmFtZXMuZmlsdGVyKChuYW1lKTogbmFtZSBpcyBzdHJpbmcgPT4gdHlwZW9mIG5hbWUgPT09ICdzdHJpbmcnICYmIG5hbWUubGVuZ3RoID4gMCk7XG4gICAgaWYgKG5hbWVzLmxlbmd0aCA+IDApIHtcbiAgICAgIG5vZGVJbnN0YW5jZS5zZXREaXN0YW5jZUNvcnJlY3Rpb25Vbmlmb3JtTmFtZXMobmFtZXMpO1xuICAgIH1cbiAgfVxufVxuXG4vLyAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cbi8vIEZhY3RvcmllcyBvZiB0aGUgbm9kZXMgd2l0aCB0aGVpciBvd24gc2V0dGluZ3Ncbi8vIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLVxuXG5mdW5jdGlvbiBjcmVhdGVVbmlmb3JtRGF0YShcbiAgbm9kZTogU2hhZGVyTm9kZUpzb25Ob2RlLFxuICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZUVudW0sXG4gIHZhbHVlOiBTY2FsYXIgfCBWZWN0b3IyIHwgVmVjdG9yMyB8IFZlY3RvcjRcbikge1xuICBjb25zdCBub2RlSW5zdGFuY2UgPSBuZXcgVW5pZm9ybURhdGFTaGFkZXJOb2RlKGNvbXBvc2l0aW9uVHlwZSwgQ29tcG9uZW50VHlwZS5GbG9hdCk7XG4gIG5vZGVJbnN0YW5jZS5zZXREZWZhdWx0SW5wdXRWYWx1ZSgndmFsdWUnLCB2YWx1ZSk7XG4gIG5vZGVJbnN0YW5jZS5zZXRVbmlmb3JtRGF0YU5hbWUobm9kZS5jb250cm9scy5uYW1lLnZhbHVlKTtcbiAgcmV0dXJuIG5vZGVJbnN0YW5jZTtcbn1cblxuZnVuY3Rpb24gY3JlYXRlVGV4dHVyZTJEKG5vZGU6IFNoYWRlck5vZGVKc29uTm9kZSwgY29udGV4dDogU2hhZGVyTm9kZUZhY3RvcnlDb250ZXh0KSB7XG4gIGNvbnN0IG5vZGVJbnN0YW5jZSA9IG5ldyBUZXh0dXJlMkRTaGFkZXJOb2RlKCk7XG4gIGNvbnN0IHRleHR1cmVOYW1lID0gbm9kZS5jb250cm9scy5uYW1lLnZhbHVlO1xuICBjb25zdCBzaGFkZXJTdGFnZSA9IG5vZGUuY29udHJvbHMuc2hhZGVyU3RhZ2UudmFsdWU7XG4gIC8vIFRoZSBub2RlIGVkaXRvciBtYXkgb21pdCB0aGUgZGVmYXVsdCB0ZXh0dXJlOyBzYW1wbGUgd2hpdGUgdGhlbi5cbiAgY29uc3QgZGVmYXVsdFRleHR1cmUgPSBub2RlLmNvbnRyb2xzLmRlZmF1bHRUZXh0dXJlPy52YWx1ZSA/PyAnZHVtbXlXaGl0ZVRleHR1cmUnO1xuICBub2RlSW5zdGFuY2Uuc2V0VGV4dHVyZU5hbWUodGV4dHVyZU5hbWUpO1xuICBub2RlSW5zdGFuY2Uuc2V0U2hhZGVyU3RhZ2Uoc2hhZGVyU3RhZ2UpO1xuICBub2RlSW5zdGFuY2Uuc2V0U3JnYkZsYWcobm9kZS5jb250cm9scy5zUkdCPy52YWx1ZSA/PyB0cnVlKTtcbiAgY29udGV4dC50ZXh0dXJlSW5mb3MucHVzaCh7IG5hbWU6IHRleHR1cmVOYW1lLCBzdGFnZTogc2hhZGVyU3RhZ2UsIGRlZmF1bHRUZXh0dXJlIH0pO1xuICByZXR1cm4gbm9kZUluc3RhbmNlO1xufVxuXG5mdW5jdGlvbiBjcmVhdGVMZW5ndGgobm9kZTogU2hhZGVyTm9kZUpzb25Ob2RlKSB7XG4gIGNvbnN0IHNvY2tldE5hbWUgPSBub2RlLmlucHV0cy5pbjEuc29ja2V0Lm5hbWU7XG4gIGNvbnN0IGNvbXBvc2l0aW9uVHlwZSA9IGNvbXBvc2l0aW9uVHlwZU9mU29ja2V0KHNvY2tldE5hbWUsIFZFQ1RPUlMpO1xuICBpZiAoY29tcG9zaXRpb25UeXBlID09IG51bGwpIHtcbiAgICByZXR1cm4gbG9nVW5rbm93blNvY2tldChub2RlLCBzb2NrZXROYW1lKTtcbiAgfVxuICBjb25zdCBjb21wb25lbnRUeXBlID1cbiAgICBjb21wb25lbnRUeXBlT2ZTb2NrZXQoc29ja2V0TmFtZSwgW0NvbXBvbmVudFR5cGUuSW50LCBDb21wb25lbnRUeXBlLlVuc2lnbmVkSW50XSkgPz8gQ29tcG9uZW50VHlwZS5GbG9hdDtcbiAgcmV0dXJuIHdpdGhTaGFkZXJTdGFnZShuZXcgTGVuZ3RoU2hhZGVyTm9kZShjb21wb3NpdGlvblR5cGUsIGNvbXBvbmVudFR5cGUpLCBub2RlKTtcbn1cblxuLyoqIFRoZSBtYXRyaXggdHlwZSB0aGF0IHRyYW5zZm9ybXMgZWFjaCB2ZWN0b3IgdHlwZS4gKi9cbmNvbnN0IFRSQU5TRk9STV9NQVRSSVhfVFlQRVMgPSBuZXcgTWFwPENvbXBvc2l0aW9uVHlwZUVudW0sIENvbXBvc2l0aW9uVHlwZUVudW0+KFtcbiAgW0NvbXBvc2l0aW9uVHlwZS5WZWMyLCBDb21wb3NpdGlvblR5cGUuTWF0Ml0sXG4gIFtDb21wb3NpdGlvblR5cGUuVmVjMywgQ29tcG9zaXRpb25UeXBlLk1hdDNdLFxuICBbQ29tcG9zaXRpb25UeXBlLlZlYzQsIENvbXBvc2l0aW9uVHlwZS5NYXQ0XSxcbl0pO1xuXG5mdW5jdGlvbiBjcmVhdGVUcmFuc2Zvcm0obm9kZTogU2hhZGVyTm9kZUpzb25Ob2RlKSB7XG4gIGNvbnN0IHNvY2tldE5hbWUgPSBub2RlLm91dHB1dHMub3V0MS5zb2NrZXQubmFtZTtcbiAgY29uc3QgdmVjdG9yVHlwZSA9IGNvbXBvc2l0aW9uVHlwZU9mU29ja2V0KHNvY2tldE5hbWUsIFZFQ1RPUlMpO1xuICBpZiAodmVjdG9yVHlwZSA9PSBudWxsKSB7XG4gICAgcmV0dXJuIGxvZ1Vua25vd25Tb2NrZXQobm9kZSwgc29ja2V0TmFtZSk7XG4gIH1cbiAgY29uc3QgbWF0cml4VHlwZSA9IFRSQU5TRk9STV9NQVRSSVhfVFlQRVMuZ2V0KHZlY3RvclR5cGUpITtcbiAgcmV0dXJuIHdpdGhTaGFkZXJTdGFnZShcbiAgICBuZXcgVHJhbnNmb3JtU2hhZGVyTm9kZShtYXRyaXhUeXBlLCBDb21wb25lbnRUeXBlLkZsb2F0LCB2ZWN0b3JUeXBlLCBDb21wb25lbnRUeXBlLkZsb2F0KSxcbiAgICBub2RlXG4gICk7XG59XG5cbmZ1bmN0aW9uIGNyZWF0ZVNwbGl0VmVjdG9yKG5vZGU6IFNoYWRlck5vZGVKc29uTm9kZSkge1xuICBjb25zdCBpbnB1dFNvY2tldE5hbWUgPVxuICAgIG5vZGUuaW5wdXRzLmluWFlaVz8uc29ja2V0Py5uYW1lIHx8IG5vZGUuaW5wdXRzLmluWFlaPy5zb2NrZXQ/Lm5hbWUgfHwgbm9kZS5pbnB1dHMuaW5YWT8uc29ja2V0Py5uYW1lIHx8ICcnO1xuICBjb25zdCBjb21wb25lbnRUeXBlID1cbiAgICBjb21wb25lbnRUeXBlT2ZTb2NrZXQoaW5wdXRTb2NrZXROYW1lLCBbQ29tcG9uZW50VHlwZS5JbnQsIENvbXBvbmVudFR5cGUuVW5zaWduZWRJbnRdKSA/PyBDb21wb25lbnRUeXBlLkZsb2F0O1xuICByZXR1cm4gd2l0aFNoYWRlclN0YWdlKG5ldyBTcGxpdFZlY3RvclNoYWRlck5vZGUoY29tcG9uZW50VHlwZSksIG5vZGUpO1xufVxuXG5mdW5jdGlvbiBjcmVhdGVNZXJnZVZlY3Rvcihub2RlOiBTaGFkZXJOb2RlSnNvbk5vZGUpIHtcbiAgY29uc3Qgb3V0cHV0U29ja2V0TmFtZSA9IG5vZGUub3V0cHV0cy5vdXRYWVpXPy5zb2NrZXQ/Lm5hbWUgfHwgJyc7XG4gIGNvbnN0IGNvbXBvbmVudFR5cGUgPVxuICAgIGNvbXBvbmVudFR5cGVPZlNvY2tldChvdXRwdXRTb2NrZXROYW1lLCBbQ29tcG9uZW50VHlwZS5JbnQsIENvbXBvbmVudFR5cGUuVW5zaWduZWRJbnRdKSA/PyBDb21wb25lbnRUeXBlLkZsb2F0O1xuICByZXR1cm4gd2l0aFNoYWRlclN0YWdlKG5ldyBNZXJnZVZlY3RvclNoYWRlck5vZGUoY29tcG9uZW50VHlwZSksIG5vZGUpO1xufVxuXG5mdW5jdGlvbiBjcmVhdGVDYXN0VG9GbG9hdChub2RlOiBTaGFkZXJOb2RlSnNvbk5vZGUpIHtcbiAgY29uc3QgaW5wdXRTb2NrZXROYW1lID0gbm9kZS5pbnB1dHMuaW4xPy5zb2NrZXQ/Lm5hbWUgfHwgJyc7XG4gIGNvbnN0IG91dHB1dFNvY2tldE5hbWUgPSBub2RlLm91dHB1dHMub3V0MT8uc29ja2V0Py5uYW1lIHx8ICcnO1xuICBjb25zdCBpbnB1dENvbXBvbmVudFR5cGUgPVxuICAgIGNvbXBvbmVudFR5cGVPZlNvY2tldChpbnB1dFNvY2tldE5hbWUsIFtDb21wb25lbnRUeXBlLkJvb2wsIENvbXBvbmVudFR5cGUuSW50LCBDb21wb25lbnRUeXBlLlVuc2lnbmVkSW50XSkgPz9cbiAgICBDb21wb25lbnRUeXBlLkludDtcbiAgY29uc3QgY29tcG9zaXRpb25UeXBlID0gY29tcG9zaXRpb25UeXBlT2ZTb2NrZXQob3V0cHV0U29ja2V0TmFtZSwgU0NBTEFSX0FORF9WRUNUT1JTKSA/PyBDb21wb3NpdGlvblR5cGUuU2NhbGFyO1xuICByZXR1cm4gd2l0aFNoYWRlclN0YWdlKG5ldyBDYXN0VG9GbG9hdFNoYWRlck5vZGUoY29tcG9zaXRpb25UeXBlLCBpbnB1dENvbXBvbmVudFR5cGUpLCBub2RlKTtcbn1cblxuZnVuY3Rpb24gY3JlYXRlQnJhbmNoKG5vZGU6IFNoYWRlck5vZGVKc29uTm9kZSkge1xuICBjb25zdCBzb2NrZXROYW1lID0gbm9kZS5vdXRwdXRzLm91dDEuc29ja2V0Lm5hbWU7XG4gIGNvbnN0IGNvbXBvc2l0aW9uVHlwZSA9IGNvbXBvc2l0aW9uVHlwZU9mU29ja2V0KHNvY2tldE5hbWUsIFNDQUxBUl9BTkRfVkVDVE9SUyk7XG4gIGlmIChjb21wb3NpdGlvblR5cGUgPT0gbnVsbCkge1xuICAgIHJldHVybiBsb2dVbmtub3duU29ja2V0KG5vZGUsIHNvY2tldE5hbWUpO1xuICB9XG4gIC8vIE9ubHkgdGhlIHNjYWxhciBicmFuY2ggc3VwcG9ydHMgaW50ZWdlcnMuXG4gIGNvbnN0IGNvbXBvbmVudFR5cGUgPVxuICAgIGNvbXBvc2l0aW9uVHlwZSA9PT0gQ29tcG9zaXRpb25UeXBlLlNjYWxhciAmJiBzb2NrZXROYW1lLmluY2x1ZGVzKCc8aW50PicpXG4gICAgICA/IENvbXBvbmVudFR5cGUuSW50XG4gICAgICA6IENvbXBvbmVudFR5cGUuRmxvYXQ7XG4gIHJldHVybiB3aXRoU2hhZGVyU3RhZ2UobmV3IEJyYW5jaFNoYWRlck5vZGUoY29tcG9zaXRpb25UeXBlLCBjb21wb25lbnRUeXBlKSwgbm9kZSk7XG59XG5cbi8qKiBTaGFkaW5nIG1vZGVsIHZhbHVlcyBvZiBgQ2xhc3NpY1NoYWRlck5vZGVgLiAqL1xuY29uc3QgQ0xBU1NJQ19TSEFESU5HX01PREVMUzogUmVjb3JkPHN0cmluZywgbnVtYmVyPiA9IHtcbiAgTGFtYmVydDogMSxcbiAgJ0JsaW5uLVBob25nJzogMixcbiAgUGhvbmc6IDMsXG59O1xuY29uc3QgREVGQVVMVF9DTEFTU0lDX1NIQURJTkdfTU9ERUwgPSBDTEFTU0lDX1NIQURJTkdfTU9ERUxTWydCbGlubi1QaG9uZyddO1xuXG5mdW5jdGlvbiBjcmVhdGVDbGFzc2ljU2hhZGVyKG5vZGU6IFNoYWRlck5vZGVKc29uTm9kZSkge1xuICBjb25zdCBub2RlSW5zdGFuY2UgPSB3aXRoU2hhZGVyU3RhZ2UobmV3IENsYXNzaWNTaGFkZXJOb2RlKCksIG5vZGUpO1xuICBpZiAobm9kZS5jb250cm9scy5zaGFkaW5nTW9kZWw/LnZhbHVlICE9IG51bGwpIHtcbiAgICBub2RlSW5zdGFuY2Uuc2V0U2hhZGluZ01vZGVsKFxuICAgICAgQ0xBU1NJQ19TSEFESU5HX01PREVMU1tub2RlLmNvbnRyb2xzLnNoYWRpbmdNb2RlbC52YWx1ZV0gPz8gREVGQVVMVF9DTEFTU0lDX1NIQURJTkdfTU9ERUxcbiAgICApO1xuICB9XG4gIHJldHVybiBub2RlSW5zdGFuY2U7XG59XG5cbi8vIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLVxuLy8gUmVnaXN0cnlcbi8vIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLVxuXG4vKipcbiAqIEZhY3RvcmllcyBvZiB0aGUgc2hhZGVyIG5vZGVzIHRoYXQgYSBKU09OIHNoYWRlciBncmFwaCAoZnJvbSB0aGUgbm9kZSBlZGl0b3IpIGNhbiBjb250YWluLCBieSBub2RlIG5hbWUuXG4gKiBUbyBzdXBwb3J0IGEgbmV3IG5vZGUgdHlwZSBpbiBKU09OIGdyYXBocywgYWRkIGl0cyBmYWN0b3J5IGhlcmUuXG4gKi9cbmNvbnN0IFNIQURFUl9OT0RFX0ZBQ1RPUklFUzogUmVhZG9ubHlNYXA8c3RyaW5nLCBTaGFkZXJOb2RlRmFjdG9yeT4gPSBuZXcgTWFwPHN0cmluZywgU2hhZGVyTm9kZUZhY3Rvcnk+KFxuICBPYmplY3QuZW50cmllcyh7XG4gICAgLy8gQ29uc3RhbnRzXG4gICAgQ29uc3RhbnRTY2FsYXJCb29sOiBub2RlID0+IHtcbiAgICAgIGNvbnN0IG5vZGVJbnN0YW5jZSA9IG5ldyBDb25zdGFudFNjYWxhclZhcmlhYmxlU2hhZGVyTm9kZShDb21wb25lbnRUeXBlLkJvb2wpO1xuICAgICAgbm9kZUluc3RhbmNlLnNldERlZmF1bHRJbnB1dFZhbHVlKFNjYWxhci5mcm9tQ29weU51bWJlcihub2RlLmNvbnRyb2xzLmluMS52YWx1ZSA/IDEgOiAwKSk7XG4gICAgICByZXR1cm4gbm9kZUluc3RhbmNlO1xuICAgIH0sXG4gICAgQ29uc3RhbnRTY2FsYXJGbG9hdDogbm9kZSA9PiB7XG4gICAgICBjb25zdCBub2RlSW5zdGFuY2UgPSBuZXcgQ29uc3RhbnRTY2FsYXJWYXJpYWJsZVNoYWRlck5vZGUoQ29tcG9uZW50VHlwZS5GbG9hdCk7XG4gICAgICBub2RlSW5zdGFuY2Uuc2V0RGVmYXVsdElucHV0VmFsdWUoU2NhbGFyLmZyb21Db3B5TnVtYmVyKG5vZGUuY29udHJvbHMuaW4xLnZhbHVlKSk7XG4gICAgICByZXR1cm4gbm9kZUluc3RhbmNlO1xuICAgIH0sXG4gICAgQ29uc3RhbnRTY2FsYXJVaW50OiBub2RlID0+IHtcbiAgICAgIGNvbnN0IG5vZGVJbnN0YW5jZSA9IG5ldyBDb25zdGFudFNjYWxhclZhcmlhYmxlU2hhZGVyTm9kZShDb21wb25lbnRUeXBlLlVuc2lnbmVkSW50KTtcbiAgICAgIG5vZGVJbnN0YW5jZS5zZXREZWZhdWx0SW5wdXRWYWx1ZShTY2FsYXIuZnJvbUNvcHlOdW1iZXIobm9kZS5jb250cm9scy5pbjEudmFsdWUpKTtcbiAgICAgIHJldHVybiBub2RlSW5zdGFuY2U7XG4gICAgfSxcbiAgICBDb25zdGFudFZlY3RvcjJGbG9hdDogbm9kZSA9PiB7XG4gICAgICBjb25zdCB7IGluMSwgaW4yIH0gPSBub2RlLmNvbnRyb2xzO1xuICAgICAgY29uc3Qgbm9kZUluc3RhbmNlID0gbmV3IENvbnN0YW50VmVjdG9yMlZhcmlhYmxlU2hhZGVyTm9kZShDb21wb25lbnRUeXBlLkZsb2F0KTtcbiAgICAgIG5vZGVJbnN0YW5jZS5zZXREZWZhdWx0SW5wdXRWYWx1ZShWZWN0b3IyLmZyb21Db3B5MihpbjEudmFsdWUsIGluMi52YWx1ZSkpO1xuICAgICAgcmV0dXJuIG5vZGVJbnN0YW5jZTtcbiAgICB9LFxuICAgIENvbnN0YW50VmVjdG9yM0Zsb2F0OiBub2RlID0+IHtcbiAgICAgIGNvbnN0IHsgaW4xLCBpbjIsIGluMyB9ID0gbm9kZS5jb250cm9scztcbiAgICAgIGNvbnN0IG5vZGVJbnN0YW5jZSA9IG5ldyBDb25zdGFudFZlY3RvcjNWYXJpYWJsZVNoYWRlck5vZGUoQ29tcG9uZW50VHlwZS5GbG9hdCk7XG4gICAgICBub2RlSW5zdGFuY2Uuc2V0RGVmYXVsdElucHV0VmFsdWUoVmVjdG9yMy5mcm9tQ29weTMoaW4xLnZhbHVlLCBpbjIudmFsdWUsIGluMy52YWx1ZSkpO1xuICAgICAgcmV0dXJuIG5vZGVJbnN0YW5jZTtcbiAgICB9LFxuICAgIENvbnN0YW50VmVjdG9yNEZsb2F0OiBub2RlID0+IHtcbiAgICAgIGNvbnN0IHsgaW4xLCBpbjIsIGluMywgaW40IH0gPSBub2RlLmNvbnRyb2xzO1xuICAgICAgY29uc3Qgbm9kZUluc3RhbmNlID0gbmV3IENvbnN0YW50VmVjdG9yNFZhcmlhYmxlU2hhZGVyTm9kZShDb21wb25lbnRUeXBlLkZsb2F0KTtcbiAgICAgIG5vZGVJbnN0YW5jZS5zZXREZWZhdWx0SW5wdXRWYWx1ZShWZWN0b3I0LmZyb21Db3B5NChpbjEudmFsdWUsIGluMi52YWx1ZSwgaW4zLnZhbHVlLCBpbjQudmFsdWUpKTtcbiAgICAgIHJldHVybiBub2RlSW5zdGFuY2U7XG4gICAgfSxcblxuICAgIC8vIFVuaWZvcm1zLCB0ZXh0dXJlcyBhbmQgdGltZVxuICAgIFVuaWZvcm1TY2FsYXJGbG9hdDogbm9kZSA9PlxuICAgICAgY3JlYXRlVW5pZm9ybURhdGEobm9kZSwgQ29tcG9zaXRpb25UeXBlLlNjYWxhciwgU2NhbGFyLmZyb21Db3B5TnVtYmVyKG5vZGUuY29udHJvbHMuaW5pdGlhbFZhbHVlLnZhbHVlKSksXG4gICAgVW5pZm9ybVZlY3RvcjJGbG9hdDogbm9kZSA9PiB7XG4gICAgICBjb25zdCB7IGluaXRpYWxYLCBpbml0aWFsWSB9ID0gbm9kZS5jb250cm9scztcbiAgICAgIHJldHVybiBjcmVhdGVVbmlmb3JtRGF0YShub2RlLCBDb21wb3NpdGlvblR5cGUuVmVjMiwgVmVjdG9yMi5mcm9tQ29weTIoaW5pdGlhbFgudmFsdWUsIGluaXRpYWxZLnZhbHVlKSk7XG4gICAgfSxcbiAgICBVbmlmb3JtVmVjdG9yM0Zsb2F0OiBub2RlID0+IHtcbiAgICAgIGNvbnN0IHsgaW5pdGlhbFgsIGluaXRpYWxZLCBpbml0aWFsWiB9ID0gbm9kZS5jb250cm9scztcbiAgICAgIHJldHVybiBjcmVhdGVVbmlmb3JtRGF0YShcbiAgICAgICAgbm9kZSxcbiAgICAgICAgQ29tcG9zaXRpb25UeXBlLlZlYzMsXG4gICAgICAgIFZlY3RvcjMuZnJvbUNvcHkzKGluaXRpYWxYLnZhbHVlLCBpbml0aWFsWS52YWx1ZSwgaW5pdGlhbFoudmFsdWUpXG4gICAgICApO1xuICAgIH0sXG4gICAgVW5pZm9ybVZlY3RvcjRGbG9hdDogbm9kZSA9PiB7XG4gICAgICBjb25zdCB7IGluaXRpYWxYLCBpbml0aWFsWSwgaW5pdGlhbFosIGluaXRpYWxXIH0gPSBub2RlLmNvbnRyb2xzO1xuICAgICAgcmV0dXJuIGNyZWF0ZVVuaWZvcm1EYXRhKFxuICAgICAgICBub2RlLFxuICAgICAgICBDb21wb3NpdGlvblR5cGUuVmVjNCxcbiAgICAgICAgVmVjdG9yNC5mcm9tQ29weUFycmF5NChbaW5pdGlhbFgudmFsdWUsIGluaXRpYWxZLnZhbHVlLCBpbml0aWFsWi52YWx1ZSwgaW5pdGlhbFcudmFsdWVdKVxuICAgICAgKTtcbiAgICB9LFxuICAgIFRleHR1cmUyRDogY3JlYXRlVGV4dHVyZTJELFxuICAgIFRpbWU6IHBsYWluKFRpbWVTaGFkZXJOb2RlKSxcblxuICAgIC8vIE1hdGhcbiAgICBBZGQ6IGNvbXBvc2l0aW9uVHlwZWQoQWRkU2hhZGVyTm9kZSwgU0NBTEFSX0FORF9WRUNUT1JTKSxcbiAgICBNaW46IGNvbXBvc2l0aW9uVHlwZWQoTWluU2hhZGVyTm9kZSwgU0NBTEFSX0FORF9WRUNUT1JTKSxcbiAgICBBYnM6IGNvbXBvc2l0aW9uVHlwZWQoQWJzU2hhZGVyTm9kZSwgU0NBTEFSX0FORF9WRUNUT1JTKSxcbiAgICBBY29zOiBjb21wb3NpdGlvblR5cGVkKEFjb3NTaGFkZXJOb2RlLCBTQ0FMQVJfQU5EX1ZFQ1RPUlMpLFxuICAgIEF0YW4yOiBjb21wb3NpdGlvblR5cGVkKEF0YW4yU2hhZGVyTm9kZSwgU0NBTEFSX0FORF9WRUNUT1JTKSxcbiAgICBTaW46IGNvbXBvc2l0aW9uVHlwZWQoU2luU2hhZGVyTm9kZSwgU0NBTEFSX0FORF9WRUNUT1JTKSxcbiAgICBDb3M6IGNvbXBvc2l0aW9uVHlwZWQoQ29zU2hhZGVyTm9kZSwgU0NBTEFSX0FORF9WRUNUT1JTKSxcbiAgICBUYW46IGNvbXBvc2l0aW9uVHlwZWQoVGFuU2hhZGVyTm9kZSwgU0NBTEFSX0FORF9WRUNUT1JTKSxcbiAgICBTdGVwOiBjb21wb3NpdGlvblR5cGVkKFN0ZXBTaGFkZXJOb2RlLCBTQ0FMQVJfQU5EX1ZFQ1RPUlMpLFxuICAgIFNtb290aFN0ZXA6IGNvbXBvc2l0aW9uVHlwZWQoU21vb3RoU3RlcFNoYWRlck5vZGUsIFNDQUxBUl9BTkRfVkVDVE9SUyksXG4gICAgQ2xhbXA6IGNvbXBvc2l0aW9uVHlwZWQoQ2xhbXBTaGFkZXJOb2RlLCBTQ0FMQVJfQU5EX1ZFQ1RPUlMpLFxuICAgIFJlbWFwOiBjb21wb3NpdGlvblR5cGVkKFJlbWFwU2hhZGVyTm9kZSwgU0NBTEFSX0FORF9WRUNUT1JTKSxcbiAgICBOb3JtYWxpemU6IGNvbXBvc2l0aW9uVHlwZWQoTm9ybWFsaXplU2hhZGVyTm9kZSwgVkVDVE9SUyksXG4gICAgRG90OiBjb21wb3NpdGlvblR5cGVkKERvdFByb2R1Y3RTaGFkZXJOb2RlLCBWRUNUT1JTLCAnaW4xJyksXG4gICAgTGVuZ3RoOiBjcmVhdGVMZW5ndGgsXG4gICAgTXVsdGlwbHk6IGNvbXBvc2l0aW9uVHlwZWQoTXVsdGlwbHlTaGFkZXJOb2RlLCBTQ0FMQVJfVkVDVE9SU19BTkRfTUFUUklDRVMpLFxuICAgIFRyYW5zZm9ybTogY3JlYXRlVHJhbnNmb3JtLFxuXG4gICAgLy8gVmVjdG9yIGNvbXBvc2l0aW9uIGFuZCBjYXN0c1xuICAgIFNwbGl0VmVjdG9yOiBjcmVhdGVTcGxpdFZlY3RvcixcbiAgICBNZXJnZVZlY3RvcjogY3JlYXRlTWVyZ2VWZWN0b3IsXG4gICAgQ2FzdFRvRmxvYXQ6IGNyZWF0ZUNhc3RUb0Zsb2F0LFxuXG4gICAgLy8gVmVydGV4IGF0dHJpYnV0ZXMgYW5kIGdlb21ldHJ5XG4gICAgUHJvY2Vzc0dlb21ldHJ5OiBwbGFpbihQcm9jZXNzR2VvbWV0cnlTaGFkZXJOb2RlKSxcbiAgICBBdHRyaWJ1dGVDb2xvcjogcGxhaW4oQXR0cmlidXRlQ29sb3JTaGFkZXJOb2RlKSxcbiAgICBBdHRyaWJ1dGVOb3JtYWw6IHBsYWluKEF0dHJpYnV0ZU5vcm1hbFNoYWRlck5vZGUpLFxuICAgIEF0dHJpYnV0ZVBvc2l0aW9uOiBwbGFpbihBdHRyaWJ1dGVQb3NpdGlvblNoYWRlck5vZGUpLFxuICAgIEF0dHJpYnV0ZVRhbmdlbnQ6IHBsYWluKEF0dHJpYnV0ZVRhbmdlbnRTaGFkZXJOb2RlKSxcbiAgICBBdHRyaWJ1dGVUZXhjb29yZDogcGxhaW4oQXR0cmlidXRlVGV4Y29vcmRTaGFkZXJOb2RlKSxcbiAgICBBdHRyaWJ1dGVKb2ludDogcGxhaW4oQXR0cmlidXRlSm9pbnRTaGFkZXJOb2RlKSxcbiAgICBBdHRyaWJ1dGVXZWlnaHQ6IHBsYWluKEF0dHJpYnV0ZVdlaWdodFNoYWRlck5vZGUpLFxuICAgIEF0dHJpYnV0ZUluc3RhbmNlSWRzOiBwbGFpbihBdHRyaWJ1dGVJbnN0YW5jZUlkc1NoYWRlck5vZGUpLFxuICAgIENhbGNCaXRhbmdlbnQ6IHBsYWluKENhbGNCaXRhbmdlbnRTaGFkZXJOb2RlKSxcblxuICAgIC8vIE1hdHJpY2VzXG4gICAgV29ybGRNYXRyaXg6IHBsYWluKFdvcmxkTWF0cml4U2hhZGVyTm9kZSksXG4gICAgVmlld01hdHJpeDogcGxhaW4oVmlld01hdHJpeFNoYWRlck5vZGUpLFxuICAgIFByb2plY3Rpb25NYXRyaXg6IHBsYWluKFByb2plY3Rpb25NYXRyaXhTaGFkZXJOb2RlKSxcbiAgICBOb3JtYWxNYXRyaXg6IHBsYWluKE5vcm1hbE1hdHJpeFNoYWRlck5vZGUpLFxuXG4gICAgLy8gQ29tcGFyaXNvbiwgbG9naWMgYW5kIGJyYW5jaGluZ1xuICAgIEdyZWF0ZXI6ICgpID0+IG5ldyBHcmVhdGVyU2hhZGVyTm9kZShDb21wb3NpdGlvblR5cGUuU2NhbGFyLCBDb21wb25lbnRUeXBlLkZsb2F0KSxcbiAgICBMZXNzVGhhbjogY29tcGFyaXNvbihMZXNzVGhhblNoYWRlck5vZGUpLFxuICAgIExlc3NPckVxdWFsOiBjb21wYXJpc29uKExlc3NPckVxdWFsU2hhZGVyTm9kZSksXG4gICAgR3JlYXRlclRoYW46IGNvbXBhcmlzb24oR3JlYXRlclRoYW5TaGFkZXJOb2RlKSxcbiAgICBHcmVhdGVyT3JFcXVhbDogY29tcGFyaXNvbihHcmVhdGVyT3JFcXVhbFNoYWRlck5vZGUpLFxuICAgIEVxdWFsOiBjb21wYXJpc29uKEVxdWFsU2hhZGVyTm9kZSksXG4gICAgTm90RXF1YWw6IGNvbXBhcmlzb24oTm90RXF1YWxTaGFkZXJOb2RlKSxcbiAgICBBbmQ6IHN0YWdlZChBbmRTaGFkZXJOb2RlKSxcbiAgICBPcjogc3RhZ2VkKE9yU2hhZGVyTm9kZSksXG4gICAgQnJhbmNoOiBjcmVhdGVCcmFuY2gsXG5cbiAgICAvLyBPdXRwdXRzXG4gICAgT3V0UG9zaXRpb246IHBsYWluKE91dFBvc2l0aW9uU2hhZGVyTm9kZSksXG4gICAgT3V0Q29sb3I6IHBsYWluKE91dENvbG9yU2hhZGVyTm9kZSksXG4gICAgRGlzY2FyZDogcGxhaW4oRGlzY2FyZFNoYWRlck5vZGUpLFxuXG4gICAgLy8gU2hhZGluZ1xuICAgIEZsYXRTaGFkZXI6IHN0YWdlZChGbGF0U2hhZGVyTm9kZSksXG4gICAgQ2xhc3NpY1NoYWRlcjogY3JlYXRlQ2xhc3NpY1NoYWRlcixcbiAgICBQYnJTaGFkZXI6IHN0YWdlZChQYnJTaGFkZXJTaGFkZXJOb2RlKSxcbiAgICBQYnJCYXNlQ29sb3JQcm9wczogc3RhZ2VkKFBickJhc2VDb2xvclByb3BzU2hhZGVyTm9kZSksXG4gICAgUGJyTm9ybWFsUHJvcHM6IHN0YWdlZChQYnJOb3JtYWxQcm9wc1NoYWRlck5vZGUpLFxuICAgIFBick1ldGFsbGljUm91Z2huZXNzUHJvcHM6IHN0YWdlZChQYnJNZXRhbGxpY1JvdWdobmVzc1Byb3BzU2hhZGVyTm9kZSksXG4gICAgUGJyT2NjbHVzaW9uUHJvcHM6IHN0YWdlZChQYnJPY2NsdXNpb25Qcm9wc1NoYWRlck5vZGUpLFxuICAgIFBickVtaXNzaXZlUHJvcHM6IHN0YWdlZChQYnJFbWlzc2l2ZVByb3BzU2hhZGVyTm9kZSksXG4gICAgUGJyU3BlY3VsYXJQcm9wczogc3RhZ2VkKFBiclNwZWN1bGFyUHJvcHNTaGFkZXJOb2RlKSxcbiAgICBQYnJDbGVhcmNvYXRQcm9wczogc3RhZ2VkKFBickNsZWFyY29hdFByb3BzU2hhZGVyTm9kZSksXG4gICAgUGJyU2hlZW5Qcm9wczogc3RhZ2VkKFBiclNoZWVuUHJvcHNTaGFkZXJOb2RlKSxcbiAgICBQYnJBbmlzb3Ryb3B5UHJvcHM6IHN0YWdlZChQYnJBbmlzb3Ryb3B5UHJvcHNTaGFkZXJOb2RlKSxcbiAgICBQYnJBbmlzb3Ryb3B5Um90YXRpb246IHN0YWdlZChQYnJBbmlzb3Ryb3B5Um90YXRpb25TaGFkZXJOb2RlKSxcbiAgICBQYnJJcmlkZXNjZW5jZVByb3BzOiBzdGFnZWQoUGJySXJpZGVzY2VuY2VQcm9wc1NoYWRlck5vZGUpLFxuICAgIFBiclRyYW5zbWlzc2lvblByb3BzOiBzdGFnZWQoUGJyVHJhbnNtaXNzaW9uUHJvcHNTaGFkZXJOb2RlKSxcbiAgICBQYnJEaWZmdXNlVHJhbnNtaXNzaW9uUHJvcHM6IHN0YWdlZChQYnJEaWZmdXNlVHJhbnNtaXNzaW9uUHJvcHNTaGFkZXJOb2RlKSxcbiAgICBQYnJWb2x1bWVQcm9wczogc3RhZ2VkKFBiclZvbHVtZVByb3BzU2hhZGVyTm9kZSksXG4gICAgUHJlbXVsdGlwbGllZEFscGhhOiBub2RlID0+IHdpdGhTaGFkZXJTdGFnZShuZXcgUHJlbXVsdGlwbGllZEFscGhhU2hhZGVyTm9kZShDb21wb25lbnRUeXBlLkZsb2F0KSwgbm9kZSksXG4gICAgQWxwaGFUZXN0OiBzdGFnZWQoQWxwaGFUZXN0U2hhZGVyTm9kZSksXG5cbiAgICAvLyBSYW5kb21cbiAgICBSYW5kb21fSGFzaFBSTkc6IHN0YWdlZChSYW5kb21fSGFzaFBSTkdTaGFkZXJOb2RlKSxcbiAgICBSYW5kb21fU2luSGFzaDogc3RhZ2VkKFJhbmRvbV9TaW5IYXNoU2hhZGVyTm9kZSksXG5cbiAgICAvLyBSYXltYXJjaGluZzogdGVybWluYWxzIGFuZCBoaXQgaW5mb3JtYXRpb25cbiAgICBPdXREaXN0YW5jZTogcmF5bWFyY2hpbmdUZXJtaW5hbChPdXREaXN0YW5jZVNoYWRlck5vZGUpLFxuICAgIE91dFVuaW9uOiByYXltYXJjaGluZ1Rlcm1pbmFsKE91dFVuaW9uU2hhZGVyTm9kZSksXG4gICAgT3V0U2hhZGluZ0NvbG9yOiBwbGFpbihPdXRTaGFkaW5nQ29sb3JTaGFkZXJOb2RlKSxcbiAgICBJbml0aWFsUG9zaXRpb246IHBsYWluKEluaXRpYWxQb3NpdGlvblNoYWRlck5vZGUpLFxuICAgIFJheW1hcmNoSGl0UG9zaXRpb246IHBsYWluKFJheW1hcmNoSGl0UG9zaXRpb25TaGFkZXJOb2RlKSxcbiAgICBSYXltYXJjaEhpdE5vcm1hbDogcGxhaW4oUmF5bWFyY2hIaXROb3JtYWxTaGFkZXJOb2RlKSxcbiAgICBSYXltYXJjaE9iamVjdElkOiBwbGFpbihSYXltYXJjaE9iamVjdElkU2hhZGVyTm9kZSksXG4gICAgUmF5bWFyY2hPYmplY3RJZFVuaWZvcm06IG5hbWVkVW5pZm9ybShSYXltYXJjaE9iamVjdElkVW5pZm9ybVNoYWRlck5vZGUpLFxuICAgIFJheW1hcmNoVmlld0RpcmVjdGlvbjogcGxhaW4oUmF5bWFyY2hWaWV3RGlyZWN0aW9uU2hhZGVyTm9kZSksXG4gICAgUmF5bWFyY2hDYW1lcmFQb3NpdGlvbjogcGxhaW4oUmF5bWFyY2hDYW1lcmFQb3NpdGlvblNoYWRlck5vZGUpLFxuICAgIFJheW1hcmNoSGl0RGlzdGFuY2U6IHBsYWluKFJheW1hcmNoSGl0RGlzdGFuY2VTaGFkZXJOb2RlKSxcbiAgICBSYXltYXJjaFJheURpcmVjdGlvbjogcGxhaW4oUmF5bWFyY2hSYXlEaXJlY3Rpb25TaGFkZXJOb2RlKSxcbiAgICBSYXltYXJjaFRCTjogcGxhaW4oUmF5bWFyY2hUQk5TaGFkZXJOb2RlKSxcblxuICAgIC8vIFJheW1hcmNoaW5nOiBzaWduZWQgZGlzdGFuY2UgZnVuY3Rpb25zXG4gICAgU2RTcGhlcmU6IHBsYWluKFNkU3BoZXJlU2hhZGVyTm9kZSksXG4gICAgU2RCYXJYOiBwbGFpbihTZEJhclhTaGFkZXJOb2RlKSxcbiAgICBTZEJhclk6IHBsYWluKFNkQmFyWVNoYWRlck5vZGUpLFxuICAgIFNkQmFyWjogcGxhaW4oU2RCYXJaU2hhZGVyTm9kZSksXG4gICAgU2RUdWJlWDogcGxhaW4oU2RUdWJlWFNoYWRlck5vZGUpLFxuICAgIFNkVHViZVk6IHBsYWluKFNkVHViZVlTaGFkZXJOb2RlKSxcbiAgICBTZFR1YmVaOiBwbGFpbihTZFR1YmVaU2hhZGVyTm9kZSksXG4gICAgU2RCb3g6IHBsYWluKFNkQm94U2hhZGVyTm9kZSksXG4gICAgU2RUb3J1czogcGxhaW4oU2RUb3J1c1NoYWRlck5vZGUpLFxuICAgIFNkQ2Fwc3VsZTogcGxhaW4oU2RDYXBzdWxlU2hhZGVyTm9kZSksXG4gICAgU2RSb3VuZEJveDogcGxhaW4oU2RSb3VuZEJveFNoYWRlck5vZGUpLFxuXG4gICAgLy8gUmF5bWFyY2hpbmc6IGRvbWFpbiBvcGVyYXRpb25zXG4gICAgU2RSZXBlYXQ6IHBsYWluKFNkUmVwZWF0U2hhZGVyTm9kZSksXG4gICAgU2RSZXBlYXRYOiBwbGFpbihTZFJlcGVhdFhTaGFkZXJOb2RlKSxcbiAgICBTZFJlcGVhdFhZOiBwbGFpbihTZFJlcGVhdFhZU2hhZGVyTm9kZSksXG4gICAgU2RSZXBlYXRZOiBwbGFpbihTZFJlcGVhdFlTaGFkZXJOb2RlKSxcbiAgICBTZFJlcGVhdFlaOiBwbGFpbihTZFJlcGVhdFlaU2hhZGVyTm9kZSksXG4gICAgU2RSZXBlYXRaOiBwbGFpbihTZFJlcGVhdFpTaGFkZXJOb2RlKSxcbiAgICBTZFJlcGVhdFpYOiBwbGFpbihTZFJlcGVhdFpYU2hhZGVyTm9kZSksXG4gICAgVHdpc3RYOiBwbGFpbihUd2lzdFhTaGFkZXJOb2RlKSxcbiAgICBUd2lzdFk6IHBsYWluKFR3aXN0WVNoYWRlck5vZGUpLFxuICAgIFR3aXN0WjogcGxhaW4oVHdpc3RaU2hhZGVyTm9kZSksXG4gICAgQmVuZFhZOiBwbGFpbihCZW5kWFlTaGFkZXJOb2RlKSxcbiAgICBCZW5kWFo6IHBsYWluKEJlbmRYWlNoYWRlck5vZGUpLFxuICAgIEJlbmRZWjogcGxhaW4oQmVuZFlaU2hhZGVyTm9kZSksXG4gICAgQmVuZFlYOiBwbGFpbihCZW5kWVhTaGFkZXJOb2RlKSxcbiAgICBCZW5kWlg6IHBsYWluKEJlbmRaWFNoYWRlck5vZGUpLFxuICAgIEJlbmRaWTogcGxhaW4oQmVuZFpZU2hhZGVyTm9kZSksXG4gICAgU2RBcHBseVRyYW5zZm9ybTogcGxhaW4oU2RBcHBseVRyYW5zZm9ybVNoYWRlck5vZGUpLFxuICAgIFNkQXBwbHlXb3JsZE1hdHJpeDogbmFtZWRVbmlmb3JtKFNkQXBwbHlXb3JsZE1hdHJpeFNoYWRlck5vZGUpLFxuXG4gICAgLy8gUmF5bWFyY2hpbmc6IGJvb2xlYW4gb3BlcmF0aW9uc1xuICAgIE9wVW5pb246IHBsYWluKE9wVW5pb25TaGFkZXJOb2RlKSxcbiAgICBPcFN1YnRyYWN0aW9uOiBwbGFpbihPcFN1YnRyYWN0aW9uU2hhZGVyTm9kZSksXG4gICAgT3BTbW9vdGhVbmlvbjogcGxhaW4oT3BTbW9vdGhVbmlvblNoYWRlck5vZGUpLFxuICAgIE9wU21vb3RoU3VidHJhY3Rpb246IHBsYWluKE9wU21vb3RoU3VidHJhY3Rpb25TaGFkZXJOb2RlKSxcbiAgICBPcFNtb290aEludGVyc2VjdGlvbjogcGxhaW4oT3BTbW9vdGhJbnRlcnNlY3Rpb25TaGFkZXJOb2RlKSxcbiAgfSBzYXRpc2ZpZXMgUmVjb3JkPHN0cmluZywgU2hhZGVyTm9kZUZhY3Rvcnk+KVxuKTtcblxuLy8gLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tXG4vLyBHcmFwaCBjb25zdHJ1Y3Rpb25cbi8vIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLVxuXG4vKipcbiAqIENvbnN0cnVjdHMgY29uY3JldGUgc2hhZGVyIG5vZGUgaW5zdGFuY2VzIGZyb20gYSBKU09OIHNoYWRlciBncmFwaCBkZWZpbml0aW9uLlxuICogVGhpcyBmdW5jdGlvbiBkZXNlcmlhbGl6ZXMgdGhlIEpTT04gcmVwcmVzZW50YXRpb24gaW50byBhY3R1YWwgc2hhZGVyIG5vZGUgb2JqZWN0cyxcbiAqIHNldHRpbmcgdXAgdGhlaXIgcHJvcGVydGllcywgY29ubmVjdGlvbnMsIGFuZCBkZWZhdWx0IHZhbHVlcyBiYXNlZCBvbiB0aGUgSlNPTiBkYXRhLlxuICogTm9kZXMgb2YgdW5rbm93biB0eXBlcyBhcmUgc2tpcHBlZC5cbiAqXG4gKiBAcGFyYW0ganNvbiAtIEpTT04gb2JqZWN0IGNvbnRhaW5pbmcgdGhlIGNvbXBsZXRlIHNoYWRlciBncmFwaCBkZWZpbml0aW9uIHdpdGggbm9kZXMgYW5kIGNvbm5lY3Rpb25zXG4gKiBAcmV0dXJucyBPYmplY3QgY29udGFpbmluZyBub2RlIGluc3RhbmNlcyByZWNvcmQgYW5kIGFycmF5IG9mIHRleHR1cmUgbmFtZXMgdXNlZFxuICovXG5leHBvcnQgZnVuY3Rpb24gY29uc3RydWN0U2hhZGVyTm9kZXNGcm9tSnNvbihqc29uOiBTaGFkZXJOb2RlSnNvbik6IHtcbiAgbm9kZUluc3RhbmNlczogUmVjb3JkPHN0cmluZywgQWJzdHJhY3RTaGFkZXJOb2RlPjtcbiAgdGV4dHVyZUluZm9zOiBTaGFkZXJOb2RlVGV4dHVyZUluZm9bXTtcbn0ge1xuICBjb25zdCBub2RlSW5zdGFuY2VzOiBSZWNvcmQ8c3RyaW5nLCBBYnN0cmFjdFNoYWRlck5vZGU+ID0ge307XG4gIGNvbnN0IG5vZGVzOiBSZWNvcmQ8c3RyaW5nLCBTaGFkZXJOb2RlSnNvbk5vZGU+ID0ge307XG4gIGNvbnN0IGNvbnRleHQ6IFNoYWRlck5vZGVGYWN0b3J5Q29udGV4dCA9IHsgdGV4dHVyZUluZm9zOiBbXSB9O1xuICBmb3IgKGNvbnN0IG5vZGUgb2YganNvbi5ub2Rlcykge1xuICAgIG5vZGVzW25vZGUuaWRdID0gbm9kZTtcbiAgICBjb25zdCBub2RlSW5zdGFuY2UgPSBTSEFERVJfTk9ERV9GQUNUT1JJRVMuZ2V0KG5vZGUubmFtZSk/Lihub2RlLCBjb250ZXh0KTtcbiAgICBpZiAobm9kZUluc3RhbmNlICE9IG51bGwpIHtcbiAgICAgIG5vZGVJbnN0YW5jZXNbbm9kZS5pZF0gPSBub2RlSW5zdGFuY2U7XG4gICAgfVxuICB9XG5cbiAgZm9yIChsZXQgaSA9IDA7IGkgPCBqc29uLmNvbm5lY3Rpb25zLmxlbmd0aDsgaSsrKSB7XG4gICAgY29uc3QgY29ubmVjdGlvbiA9IGpzb24uY29ubmVjdGlvbnNbaV07XG4gICAgY29uc3QgaW5wdXROb2RlSW5zdGFuY2UgPSBub2RlSW5zdGFuY2VzW2Nvbm5lY3Rpb24uZnJvbS5pZF0gYXMgQWJzdHJhY3RTaGFkZXJOb2RlIHwgdW5kZWZpbmVkO1xuICAgIGNvbnN0IG91dHB1dE5vZGVJbnN0YW5jZSA9IG5vZGVJbnN0YW5jZXNbY29ubmVjdGlvbi50by5pZF0gYXMgQWJzdHJhY3RTaGFkZXJOb2RlIHwgdW5kZWZpbmVkO1xuICAgIGlmIChpbnB1dE5vZGVJbnN0YW5jZSA9PSBudWxsIHx8IG91dHB1dE5vZGVJbnN0YW5jZSA9PSBudWxsKSB7XG4gICAgICBMb2dnZXIuZGVmYXVsdC5lcnJvcignaW5wdXROb2RlSW5zdGFuY2Ugb3Igb3V0cHV0Tm9kZUluc3RhbmNlIGlzIG51bGwnKTtcbiAgICAgIGNvbnRpbnVlO1xuICAgIH1cblxuICAgIC8vIEZpcnN0LCB0cnkgdG8gZmluZCBzb2NrZXRzIGJ5IG5hbWUgKGZvciBub2RlcyB3aXRoIG1hdGNoaW5nIHBvcnQgbmFtZXMpXG4gICAgbGV0IG91dHB1dE9mSW5wdXROb2RlID0gaW5wdXROb2RlSW5zdGFuY2UuZ2V0T3V0cHV0KGNvbm5lY3Rpb24uZnJvbS5wb3J0TmFtZSk7XG4gICAgbGV0IGlucHV0T2ZPdXRwdXROb2RlID0gb3V0cHV0Tm9kZUluc3RhbmNlLmdldElucHV0KGNvbm5lY3Rpb24udG8ucG9ydE5hbWUpO1xuXG4gICAgLy8gSWYgbmFtZS1iYXNlZCBsb29rdXAgZmFpbHMgZm9yIG91dHB1dCwgZmFsbCBiYWNrIHRvIGluZGV4LWJhc2VkIGxvb2t1cCBmb3Igb3V0cHV0IG9ubHlcbiAgICBpZiAob3V0cHV0T2ZJbnB1dE5vZGUgPT0gbnVsbCkge1xuICAgICAgbGV0IGlkeDIgPSAwO1xuICAgICAgZm9yIChjb25zdCBrZXkgaW4gbm9kZXNbY29ubmVjdGlvbi5mcm9tLmlkXS5vdXRwdXRzKSB7XG4gICAgICAgIGlmIChrZXkgPT09IGNvbm5lY3Rpb24uZnJvbS5wb3J0TmFtZSkge1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICB9XG4gICAgICAgIGlkeDIrKztcbiAgICAgIH1cbiAgICAgIG91dHB1dE9mSW5wdXROb2RlID0gaW5wdXROb2RlSW5zdGFuY2UuZ2V0T3V0cHV0cygpW2lkeDJdO1xuICAgIH1cblxuICAgIC8vIElmIG5hbWUtYmFzZWQgbG9va3VwIGZhaWxzIGZvciBpbnB1dCwgZmFsbCBiYWNrIHRvIGluZGV4LWJhc2VkIGxvb2t1cCBmb3IgaW5wdXQgb25seVxuICAgIGlmIChpbnB1dE9mT3V0cHV0Tm9kZSA9PSBudWxsKSB7XG4gICAgICBsZXQgaWR4ID0gMDtcbiAgICAgIGZvciAoY29uc3Qga2V5IGluIG5vZGVzW2Nvbm5lY3Rpb24udG8uaWRdLmlucHV0cykge1xuICAgICAgICBpZiAoa2V5ID09PSBjb25uZWN0aW9uLnRvLnBvcnROYW1lKSB7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIH1cbiAgICAgICAgaWR4Kys7XG4gICAgICB9XG4gICAgICBpbnB1dE9mT3V0cHV0Tm9kZSA9IG91dHB1dE5vZGVJbnN0YW5jZS5nZXRJbnB1dHMoKVtpZHhdO1xuICAgIH1cblxuICAgIG91dHB1dE5vZGVJbnN0YW5jZS5hZGRJbnB1dENvbm5lY3Rpb24oaW5wdXROb2RlSW5zdGFuY2UsIG91dHB1dE9mSW5wdXROb2RlLCBpbnB1dE9mT3V0cHV0Tm9kZSk7XG4gIH1cblxuICBhcHBseVRyYW5zZm9ybURpc3RhbmNlU2NhbGVzKGpzb24sIG5vZGVJbnN0YW5jZXMpO1xuXG4gIHJldHVybiB7IG5vZGVJbnN0YW5jZXMsIHRleHR1cmVJbmZvczogY29udGV4dC50ZXh0dXJlSW5mb3MgfTtcbn1cblxuLyoqXG4gKiBJbnB1dCBwb3J0cyB0aGF0IGNhcnJ5IHRoZSBTREYncyBzcGF0aWFsIGRhdGEgKHBvc2l0aW9uIG9yIGRpc3RhbmNlKS5cbiAqIEV2ZXJ5dGhpbmcgZWxzZSAodHJhbnNsYXRpb24sIHNjYWxlLCBzbW9vdGhuZXNzLCBvYmplY3QgaWQsIC4uLikgY2Fubm90IGNvbm5lY3RcbiAqIGEgdHJhbnNmb3JtIG5vZGUgdG8gdGhlIHRlcm1pbmFsJ3MgZGlzdGFuY2Ugc3VidHJlZSwgc28gaXQgaXMgbm90IGZvbGxvd2VkLlxuICovXG5jb25zdCBSQVlNQVJDSF9TUEFUSUFMX0lOUFVUX1BPUlRTID0gbmV3IFNldChbJ3Bvc2l0aW9uJywgJ2xocycsICdyaHMnLCAnYmFzZScsICdzdWJ0cmFjdG9yJywgJ3ZhbHVlJywgJ2luMSddKTtcblxuLyoqXG4gKiBDb25uZWN0cyBlYWNoIHJheW1hcmNoaW5nIHRlcm1pbmFsIHRvIHRoZSBgU2RBcHBseVRyYW5zZm9ybWAgc2NhbGUgZ2xvYmFscyBvZiBpdHNcbiAqIGRpc3RhbmNlIHN1YnRyZWUuXG4gKlxuICogQSB0cmFuc2Zvcm0gbm9kZSBzY2FsZWQgYmVsb3cgMSBtYWtlcyB0aGUgbG9jYWwtc3BhY2UgZGlzdGFuY2VzIGxhcmdlciB0aGFuIHRoZVxuICogd29ybGQtc3BhY2UgZGlzdGFuY2VzLCBzbyB0aGUgdGVybWluYWwgaGFzIHRvIG11bHRpcGx5IHRoZW0gYnkgdGhlIHRyYW5zZm9ybSdzXG4gKiBzbWFsbGVzdCBheGlzIHNjYWxlIChzZWUge0BsaW5rIFNkQXBwbHlUcmFuc2Zvcm1TaGFkZXJ9KS4gVGhlIHRyYXZlcnNhbCBvbmx5IGZvbGxvd3NcbiAqIHNwYXRpYWwgcG9ydHMsIHdoaWNoIGd1YXJhbnRlZXMgdGhhdCBldmVyeSBjb2xsZWN0ZWQgdHJhbnNmb3JtIGlzIGFuIGFuY2VzdG9yIG9mXG4gKiB0aGUgdGVybWluYWwgaW4gdGhlIFNERiBncmFwaDogaXRzIGdlbmVyYXRlZCBmdW5jdGlvbiBjYWxsIHJ1bnMgYmVmb3JlIHRoZSB0ZXJtaW5hbFxuICogcmVhZHMgdGhlIGdsb2JhbCBpbiBldmVyeSBgbWFwKClgIGV2YWx1YXRpb24uXG4gKlxuICogQHBhcmFtIGpzb24gLSBKU09OIHNoYWRlciBncmFwaCB0aGUgbm9kZSBpbnN0YW5jZXMgd2VyZSBjcmVhdGVkIGZyb21cbiAqIEBwYXJhbSBub2RlSW5zdGFuY2VzIC0gTm9kZSBpbnN0YW5jZXMgb2YgdGhlIGdyYXBoXG4gKi9cbmZ1bmN0aW9uIGFwcGx5VHJhbnNmb3JtRGlzdGFuY2VTY2FsZXMoanNvbjogU2hhZGVyTm9kZUpzb24sIG5vZGVJbnN0YW5jZXM6IFJlY29yZDxzdHJpbmcsIEFic3RyYWN0U2hhZGVyTm9kZT4pIHtcbiAgY29uc3QgaW5jb21pbmcgPSBuZXcgTWFwPHN0cmluZywgeyBmcm9tSWQ6IHN0cmluZzsgcG9ydE5hbWU6IHN0cmluZyB9W10+KCk7XG4gIGZvciAoY29uc3QgY29ubmVjdGlvbiBvZiBqc29uLmNvbm5lY3Rpb25zKSB7XG4gICAgbGV0IGxpc3QgPSBpbmNvbWluZy5nZXQoY29ubmVjdGlvbi50by5pZCk7XG4gICAgaWYgKGxpc3QgPT0gbnVsbCkge1xuICAgICAgbGlzdCA9IFtdO1xuICAgICAgaW5jb21pbmcuc2V0KGNvbm5lY3Rpb24udG8uaWQsIGxpc3QpO1xuICAgIH1cbiAgICBsaXN0LnB1c2goeyBmcm9tSWQ6IGNvbm5lY3Rpb24uZnJvbS5pZCwgcG9ydE5hbWU6IGNvbm5lY3Rpb24udG8ucG9ydE5hbWUgfSk7XG4gIH1cblxuICBjb25zdCBwdXNoU3BhdGlhbElucHV0cyA9IChub2RlSWQ6IHN0cmluZywgc3RhY2s6IHN0cmluZ1tdKSA9PiB7XG4gICAgY29uc3QgY29ubmVjdGlvbnMgPSBpbmNvbWluZy5nZXQobm9kZUlkKTtcbiAgICBpZiAoY29ubmVjdGlvbnMgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBmb3IgKGNvbnN0IGNvbm5lY3Rpb24gb2YgY29ubmVjdGlvbnMpIHtcbiAgICAgIGlmIChSQVlNQVJDSF9TUEFUSUFMX0lOUFVUX1BPUlRTLmhhcyhjb25uZWN0aW9uLnBvcnROYW1lKSkge1xuICAgICAgICBzdGFjay5wdXNoKGNvbm5lY3Rpb24uZnJvbUlkKTtcbiAgICAgIH1cbiAgICB9XG4gIH07XG5cbiAgZm9yIChjb25zdCBub2RlIG9mIGpzb24ubm9kZXMpIHtcbiAgICBpZiAobm9kZS5uYW1lICE9PSAnT3V0VW5pb24nICYmIG5vZGUubmFtZSAhPT0gJ091dERpc3RhbmNlJykge1xuICAgICAgY29udGludWU7XG4gICAgfVxuICAgIGNvbnN0IHRlcm1pbmFsID0gbm9kZUluc3RhbmNlc1tub2RlLmlkXSBhc1xuICAgICAgfCB7IHNldERpc3RhbmNlU2NhbGVHbG9iYWxOYW1lcz86IChnbG9iYWxOYW1lczogcmVhZG9ubHkgc3RyaW5nW10pID0+IHZvaWQgfVxuICAgICAgfCB1bmRlZmluZWQ7XG4gICAgaWYgKHRlcm1pbmFsPy5zZXREaXN0YW5jZVNjYWxlR2xvYmFsTmFtZXMgPT0gbnVsbCkge1xuICAgICAgY29udGludWU7XG4gICAgfVxuXG4gICAgY29uc3QgZ2xvYmFsTmFtZXM6IHN0cmluZ1tdID0gW107XG4gICAgY29uc3QgdmlzaXRlZCA9IG5ldyBTZXQ8c3RyaW5nPigpO1xuICAgIGNvbnN0IHN0YWNrOiBzdHJpbmdbXSA9IFtdO1xuICAgIHB1c2hTcGF0aWFsSW5wdXRzKG5vZGUuaWQsIHN0YWNrKTtcbiAgICB3aGlsZSAoc3RhY2subGVuZ3RoID4gMCkge1xuICAgICAgY29uc3Qgbm9kZUlkID0gc3RhY2sucG9wKCkhO1xuICAgICAgaWYgKHZpc2l0ZWQuaGFzKG5vZGVJZCkpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICB2aXNpdGVkLmFkZChub2RlSWQpO1xuICAgICAgY29uc3QgaW5zdGFuY2UgPSBub2RlSW5zdGFuY2VzW25vZGVJZF07XG4gICAgICBpZiAoaW5zdGFuY2UgaW5zdGFuY2VvZiBTZEFwcGx5VHJhbnNmb3JtU2hhZGVyTm9kZSkge1xuICAgICAgICBnbG9iYWxOYW1lcy5wdXNoKGluc3RhbmNlLmRpc3RhbmNlU2NhbGVHbG9iYWxOYW1lKTtcbiAgICAgIH1cbiAgICAgIHB1c2hTcGF0aWFsSW5wdXRzKG5vZGVJZCwgc3RhY2spO1xuICAgIH1cblxuICAgIGlmIChnbG9iYWxOYW1lcy5sZW5ndGggPiAwKSB7XG4gICAgICB0ZXJtaW5hbC5zZXREaXN0YW5jZVNjYWxlR2xvYmFsTmFtZXMoZ2xvYmFsTmFtZXMpO1xuICAgIH1cbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUNBLFNBQVMscUJBQTZDO0FBQ3RELFNBQVMsdUJBQWlEO0FBQzFELFNBQVMsY0FBYztBQUN2QixTQUFTLGVBQWU7QUFDeEIsU0FBUyxlQUFlO0FBQ3hCLFNBQVMsZUFBZTtBQUN4QixTQUFTLGNBQWM7QUFDdkIsU0FBUyxxQkFBcUI7QUFDOUIsU0FBUyxzQkFBc0I7QUFDL0IsU0FBUyxxQkFBcUI7QUFDOUIsU0FBUywyQkFBMkI7QUFDcEMsU0FBUyxxQkFBcUI7QUFDOUIsU0FBUyx1QkFBdUI7QUFDaEMsU0FBUyxnQ0FBZ0M7QUFDekMsU0FBUyxzQ0FBc0M7QUFDL0MsU0FBUyxnQ0FBZ0M7QUFDekMsU0FBUyxpQ0FBaUM7QUFDMUMsU0FBUyxtQ0FBbUM7QUFDNUMsU0FBUyxrQ0FBa0M7QUFDM0MsU0FBUyxtQ0FBbUM7QUFDNUMsU0FBUyxpQ0FBaUM7QUFDMUMsU0FBUyx3QkFBd0I7QUFDakMsU0FBUywrQkFBK0I7QUFDeEMsU0FBUyw2QkFBNkI7QUFDdEMsU0FBUyx1QkFBdUI7QUFDaEMsU0FBUyx5QkFBeUI7QUFDbEMsU0FBUyx3Q0FBd0M7QUFDakQsU0FBUyx5Q0FBeUM7QUFDbEQsU0FBUyx5Q0FBeUM7QUFDbEQsU0FBUyx5Q0FBeUM7QUFDbEQsU0FBUyxxQkFBcUI7QUFDOUIsU0FBUyx5QkFBeUI7QUFDbEMsU0FBUyw0QkFBNEI7QUFDckMsU0FBUyx1QkFBdUI7QUFDaEMsU0FBUyxzQkFBc0I7QUFDL0IsU0FBUyxnQ0FBZ0M7QUFDekMsU0FBUyx5QkFBeUI7QUFDbEMsU0FBUyw2QkFBNkI7QUFDdEMsU0FBUyx3QkFBd0I7QUFDakMsU0FBUyw2QkFBNkI7QUFDdEMsU0FBUywwQkFBMEI7QUFDbkMsU0FBUyw2QkFBNkI7QUFDdEMsU0FBUyxxQkFBcUI7QUFDOUIsU0FBUywwQkFBMEI7QUFDbkMsU0FBUywyQkFBMkI7QUFDcEMsU0FBUyw4QkFBOEI7QUFDdkMsU0FBUywwQkFBMEI7QUFDbkMsU0FBUyxvQkFBb0I7QUFDN0IsU0FBUywwQkFBMEI7QUFDbkMsU0FBUyw2QkFBNkI7QUFDdEMsU0FBUyxvQ0FBb0M7QUFDN0MsU0FBUyx1Q0FBdUM7QUFDaEQsU0FBUyxtQ0FBbUM7QUFDNUMsU0FBUyxtQ0FBbUM7QUFDNUMsU0FBUyw2Q0FBNkM7QUFDdEQsU0FBUyxrQ0FBa0M7QUFDM0MsU0FBUyxxQ0FBcUM7QUFDOUMsU0FBUywyQ0FBMkM7QUFDcEQsU0FBUyxnQ0FBZ0M7QUFDekMsU0FBUyxtQ0FBbUM7QUFDNUMsU0FBUywyQkFBMkI7QUFDcEMsU0FBUywrQkFBK0I7QUFDeEMsU0FBUyxrQ0FBa0M7QUFDM0MsU0FBUyxzQ0FBc0M7QUFDL0MsU0FBUyxnQ0FBZ0M7QUFDekMsU0FBUyxvQ0FBb0M7QUFDN0MsU0FBUyxpQ0FBaUM7QUFDMUMsU0FBUyxrQ0FBa0M7QUFDM0MsU0FBUyxpQ0FBaUM7QUFDMUMsU0FBUyxnQ0FBZ0M7QUFDekMsU0FBUyx1QkFBdUI7QUFDaEMsU0FBUyx3QkFBd0I7QUFDakMsU0FBUyx3QkFBd0I7QUFDakMsU0FBUyx3QkFBd0I7QUFDakMsU0FBUyx3QkFBd0I7QUFDakMsU0FBUyx3QkFBd0I7QUFDakMsU0FBUyx3QkFBd0I7QUFDakMsU0FBUyxpQ0FBaUM7QUFDMUMsU0FBUyxzQ0FBc0M7QUFDL0MsU0FBUyxxQ0FBcUM7QUFDOUMsU0FBUywrQkFBK0I7QUFDeEMsU0FBUywrQkFBK0I7QUFDeEMsU0FBUyx5QkFBeUI7QUFDbEMsU0FBUyw2QkFBNkI7QUFDdEMsU0FBUyxpQ0FBaUM7QUFDMUMsU0FBUywwQkFBMEI7QUFDbkMsU0FBUyx3Q0FBd0M7QUFDakQsU0FBUyxxQ0FBcUM7QUFDOUMsU0FBUyxtQ0FBbUM7QUFDNUMsU0FBUyxxQ0FBcUM7QUFDOUMsU0FBUyxrQ0FBa0M7QUFDM0MsU0FBUyx5Q0FBeUM7QUFDbEQsU0FBUyxzQ0FBc0M7QUFDL0MsU0FBUyw2QkFBNkI7QUFDdEMsU0FBUyx1Q0FBdUM7QUFDaEQsU0FBUyxrQ0FBa0M7QUFDM0MsU0FBUyxvQ0FBb0M7QUFDN0MsU0FBUyx3QkFBd0I7QUFDakMsU0FBUyx3QkFBd0I7QUFDakMsU0FBUyx3QkFBd0I7QUFDakMsU0FBUyx1QkFBdUI7QUFDaEMsU0FBUywyQkFBMkI7QUFDcEMsU0FBUywwQkFBMEI7QUFDbkMsU0FBUywyQkFBMkI7QUFDcEMsU0FBUyw0QkFBNEI7QUFDckMsU0FBUywyQkFBMkI7QUFDcEMsU0FBUyw0QkFBNEI7QUFDckMsU0FBUywyQkFBMkI7QUFDcEMsU0FBUyw0QkFBNEI7QUFDckMsU0FBUyw0QkFBNEI7QUFDckMsU0FBUywwQkFBMEI7QUFDbkMsU0FBUyx5QkFBeUI7QUFDbEMsU0FBUyx5QkFBeUI7QUFDbEMsU0FBUyx5QkFBeUI7QUFDbEMsU0FBUyx5QkFBeUI7QUFDbEMsU0FBUyx3QkFBd0I7QUFDakMsU0FBUyx3QkFBd0I7QUFDakMsU0FBUyx3QkFBd0I7QUFDakMsU0FBUyxxQkFBcUI7QUFDOUIsU0FBUyw0QkFBNEI7QUFDckMsU0FBUyw2QkFBNkI7QUFDdEMsU0FBUyxzQkFBc0I7QUFDL0IsU0FBUyxxQkFBcUI7QUFDOUIsU0FBUywyQkFBMkI7QUFDcEMsU0FBUyxzQkFBc0I7QUFDL0IsU0FBUywyQkFBMkI7QUFDcEMsU0FBUyw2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
