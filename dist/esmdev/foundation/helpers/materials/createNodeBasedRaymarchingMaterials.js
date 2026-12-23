// src/foundation/helpers/materials/createNodeBasedRaymarchingMaterials.ts
import { RaymarchingShaderPart } from "../../../webgl/shaders/RaymarchingShaderPart.js";
import {
  RaymarchingShadowShaderPart
} from "../../../webgl/shaders/RaymarchingShadowShaderPart.js";
import { WellKnownComponentTIDs } from "../../components/WellKnownComponentTIDs.js";
import { TextureParameter } from "../../definitions/index.js";
import { ComponentType } from "../../definitions/ComponentType.js";
import { CompositionType } from "../../definitions/CompositionType.js";
import { ShaderType } from "../../definitions/ShaderType.js";
import { ShaderGraphResolver } from "../../materials/core/ShaderGraphResolver.js";
import { Matrix44 } from "../../math/Matrix44.js";
import { Scalar } from "../../math/Scalar.js";
import { Vector2 } from "../../math/Vector2.js";
import { Vector3 } from "../../math/Vector3.js";
import { Vector4 } from "../../math/Vector4.js";
import { getSharedSampler } from "../../textures/Sampler.js";
import {
  addBackBufferTextureSemanticInfo,
  addPbrSheenSemanticInfo,
  buildTextureSemanticInfo,
  reuseOrRecreateCustomMaterial
} from "./nodeBasedMaterialCommon.js";
function addRaymarchingPbrSemanticInfo(additionalShaderSemanticInfo) {
  additionalShaderSemanticInfo.push({
    semantic: "raymarchingBaseColor",
    componentType: ComponentType.Float,
    compositionType: CompositionType.Vec4,
    stage: ShaderType.PixelShader,
    initialValue: Vector4.fromCopy4(0.8, 0.8, 0.8, 1),
    min: 0,
    max: 1,
    valueStep: 1e-3
  });
  additionalShaderSemanticInfo.push({
    semantic: "raymarchingMetallic",
    componentType: ComponentType.Float,
    compositionType: CompositionType.Scalar,
    stage: ShaderType.PixelShader,
    initialValue: Scalar.fromCopyNumber(0),
    min: 0,
    max: 1,
    valueStep: 1e-3
  });
  additionalShaderSemanticInfo.push({
    semantic: "raymarchingRoughness",
    componentType: ComponentType.Float,
    compositionType: CompositionType.Scalar,
    stage: ShaderType.PixelShader,
    initialValue: Scalar.fromCopyNumber(0.5),
    min: 0,
    max: 1,
    valueStep: 1e-3
  });
  additionalShaderSemanticInfo.push({
    semantic: "raymarchingEmissive",
    componentType: ComponentType.Float,
    compositionType: CompositionType.Vec3,
    stage: ShaderType.PixelShader,
    initialValue: Vector3.fromCopy3(0, 0, 0),
    min: 0,
    max: 1,
    valueStep: 1e-3
  });
  additionalShaderSemanticInfo.push({
    semantic: "raymarchingEmissiveStrength",
    componentType: ComponentType.Float,
    compositionType: CompositionType.Scalar,
    stage: ShaderType.PixelShader,
    initialValue: Scalar.fromCopyNumber(1),
    min: 0,
    max: 100,
    valueStep: 0.01
  });
  additionalShaderSemanticInfo.push({
    semantic: "raymarchingIor",
    componentType: ComponentType.Float,
    compositionType: CompositionType.Scalar,
    stage: ShaderType.PixelShader,
    initialValue: Scalar.fromCopyNumber(1.5),
    min: 1,
    max: 2.5,
    valueStep: 1e-3
  });
  additionalShaderSemanticInfo.push({
    semantic: "raymarchingSpecularWeight",
    componentType: ComponentType.Float,
    compositionType: CompositionType.Scalar,
    stage: ShaderType.PixelShader,
    initialValue: Scalar.fromCopyNumber(1),
    min: 0,
    max: 1,
    valueStep: 1e-3
  });
  additionalShaderSemanticInfo.push({
    semantic: "raymarchingSpecularColor",
    componentType: ComponentType.Float,
    compositionType: CompositionType.Vec3,
    stage: ShaderType.PixelShader,
    initialValue: Vector3.fromCopy3(1, 1, 1),
    min: 0,
    max: 1,
    valueStep: 1e-3
  });
}
function addRaymarchingPbrIblSemanticInfo(engine, additionalShaderSemanticInfo) {
  const cubeSampler = getSharedSampler(engine, {
    minFilter: TextureParameter.LinearMipmapLinear,
    magFilter: TextureParameter.Linear,
    wrapS: TextureParameter.ClampToEdge,
    wrapT: TextureParameter.ClampToEdge,
    wrapR: TextureParameter.ClampToEdge
  });
  const stage = ShaderType.VertexAndPixelShader;
  additionalShaderSemanticInfo.push({
    semantic: "diffuseEnvTexture",
    componentType: ComponentType.Int,
    compositionType: CompositionType.TextureCube,
    stage,
    initialValue: [-1, engine.dummyTextures.dummyBlackCubeTexture, cubeSampler],
    min: 0,
    max: Number.MAX_VALUE,
    // Bound from the environment of the render pass (see Environment)
    isInternalSetting: true
  });
  additionalShaderSemanticInfo.push({
    semantic: "specularEnvTexture",
    componentType: ComponentType.Int,
    compositionType: CompositionType.TextureCube,
    stage,
    initialValue: [-1, engine.dummyTextures.dummyBlackCubeTexture, cubeSampler],
    min: 0,
    max: Number.MAX_VALUE,
    // Bound from the environment of the render pass (see Environment)
    isInternalSetting: true
  });
  additionalShaderSemanticInfo.push({
    semantic: "inverseEnvironment",
    componentType: ComponentType.Bool,
    compositionType: CompositionType.Scalar,
    stage,
    initialValue: Scalar.fromCopyNumber(0),
    min: 0,
    max: 1,
    valueStep: 1
  });
}
function addRaymarchingComponentSemanticsInfo(shaderNodeJson) {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _A, _B, _C, _D, _E, _F, _G, _H;
  const additionalShaderSemanticInfo = [];
  const addedSemantics = /* @__PURE__ */ new Set();
  for (const node of shaderNodeJson.nodes) {
    if (node.name === "SdApplyWorldMatrix" && node.controls.name.value) {
      if (addedSemantics.has(node.controls.name.value)) {
        continue;
      }
      addedSemantics.add(node.controls.name.value);
      additionalShaderSemanticInfo.push({
        semantic: node.controls.name.value,
        componentType: ComponentType.Float,
        compositionType: CompositionType.Mat4,
        stage: ShaderType.PixelShader,
        initialValue: Matrix44.fromCopy16RowMajor(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1),
        min: 0,
        max: Number.MAX_VALUE
      });
    }
    if (node.name === "RaymarchObjectIdUniform" && ((_b = (_a = node.controls) == null ? void 0 : _a.name) == null ? void 0 : _b.value)) {
      if (addedSemantics.has(node.controls.name.value)) {
        continue;
      }
      addedSemantics.add(node.controls.name.value);
      additionalShaderSemanticInfo.push({
        semantic: node.controls.name.value,
        componentType: ComponentType.Float,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.PixelShader,
        initialValue: Scalar.fromCopyNumber(0),
        min: 0,
        max: Number.MAX_VALUE
      });
    }
    const uniformName = (_d = (_c = node.controls) == null ? void 0 : _c.name) == null ? void 0 : _d.value;
    if (typeof uniformName === "string" && uniformName.length > 0) {
      if (node.name === "UniformScalarFloat" && !addedSemantics.has(uniformName)) {
        addedSemantics.add(uniformName);
        additionalShaderSemanticInfo.push({
          semantic: uniformName,
          componentType: ComponentType.Float,
          compositionType: CompositionType.Scalar,
          stage: ShaderType.PixelShader,
          initialValue: Scalar.fromCopyNumber((_g = (_f = (_e = node.controls) == null ? void 0 : _e.initialValue) == null ? void 0 : _f.value) != null ? _g : 0),
          min: 0,
          max: Number.MAX_VALUE
        });
      } else if (node.name === "UniformVector2Float" && !addedSemantics.has(uniformName)) {
        addedSemantics.add(uniformName);
        additionalShaderSemanticInfo.push({
          semantic: uniformName,
          componentType: ComponentType.Float,
          compositionType: CompositionType.Vec2,
          stage: ShaderType.PixelShader,
          initialValue: Vector2.fromCopy2((_j = (_i = (_h = node.controls) == null ? void 0 : _h.initialX) == null ? void 0 : _i.value) != null ? _j : 0, (_m = (_l = (_k = node.controls) == null ? void 0 : _k.initialY) == null ? void 0 : _l.value) != null ? _m : 0),
          min: 0,
          max: Number.MAX_VALUE
        });
      } else if (node.name === "UniformVector3Float" && !addedSemantics.has(uniformName)) {
        addedSemantics.add(uniformName);
        additionalShaderSemanticInfo.push({
          semantic: uniformName,
          componentType: ComponentType.Float,
          compositionType: CompositionType.Vec3,
          stage: ShaderType.PixelShader,
          initialValue: Vector3.fromCopy3(
            (_p = (_o = (_n = node.controls) == null ? void 0 : _n.initialX) == null ? void 0 : _o.value) != null ? _p : 0,
            (_s = (_r = (_q = node.controls) == null ? void 0 : _q.initialY) == null ? void 0 : _r.value) != null ? _s : 0,
            (_v = (_u = (_t = node.controls) == null ? void 0 : _t.initialZ) == null ? void 0 : _u.value) != null ? _v : 0
          ),
          min: 0,
          max: Number.MAX_VALUE
        });
      } else if (node.name === "UniformVector4Float" && !addedSemantics.has(uniformName)) {
        addedSemantics.add(uniformName);
        additionalShaderSemanticInfo.push({
          semantic: uniformName,
          componentType: ComponentType.Float,
          compositionType: CompositionType.Vec4,
          stage: ShaderType.PixelShader,
          initialValue: Vector4.fromCopy4(
            (_y = (_x = (_w = node.controls) == null ? void 0 : _w.initialX) == null ? void 0 : _x.value) != null ? _y : 0,
            (_B = (_A = (_z = node.controls) == null ? void 0 : _z.initialY) == null ? void 0 : _A.value) != null ? _B : 0,
            (_E = (_D = (_C = node.controls) == null ? void 0 : _C.initialZ) == null ? void 0 : _D.value) != null ? _E : 0,
            (_H = (_G = (_F = node.controls) == null ? void 0 : _F.initialW) == null ? void 0 : _G.value) != null ? _H : 1
          ),
          min: 0,
          max: Number.MAX_VALUE
        });
      }
    }
  }
  return additionalShaderSemanticInfo;
}
function addRaymarchingAabbSemanticInfo(additionalShaderSemanticInfo) {
  const unbounded = 1e20;
  additionalShaderSemanticInfo.push({
    semantic: "raymarchAabbMin",
    componentType: ComponentType.Float,
    compositionType: CompositionType.Vec3,
    stage: ShaderType.PixelShader,
    isHiddenInEditor: true,
    initialValue: Vector3.fromCopy3(-unbounded, -unbounded, -unbounded),
    min: -Number.MAX_VALUE,
    max: Number.MAX_VALUE,
    valueStep: 1e-3
  });
  additionalShaderSemanticInfo.push({
    semantic: "raymarchAabbMax",
    componentType: ComponentType.Float,
    compositionType: CompositionType.Vec3,
    stage: ShaderType.PixelShader,
    isHiddenInEditor: true,
    initialValue: Vector3.fromCopy3(unbounded, unbounded, unbounded),
    min: -Number.MAX_VALUE,
    max: Number.MAX_VALUE,
    valueStep: 1e-3
  });
}
function detectRaymarchingPbrFeatures(shaderNodeJson) {
  const nodes = shaderNodeJson.nodes;
  const connections = shaderNodeJson.connections;
  if (nodes == null || connections == null) {
    return {
      useNormalTexture: false,
      isOcclusion: false,
      isClearcoat: false,
      isSheen: false,
      isIridescence: false,
      isAnisotropy: false,
      isDiffuseTransmission: false,
      isSpecular: false,
      isTransmission: false,
      isVolume: false,
      isDispersion: false
    };
  }
  const findNode = (name) => nodes.find((node) => node.name === name);
  const isConnectedTo = (targetNodeId, portName) => connections.find((connection) => connection.to.id === targetNodeId && connection.to.portName === portName);
  const pbrShaderNode = findNode("PbrShader");
  const normalPropsNode = findNode("PbrNormalProps");
  const isPropsConnected = (sourceName, portName) => {
    var _a;
    if (pbrShaderNode == null) return false;
    const connection = isConnectedTo(pbrShaderNode.id, portName);
    if (connection == null) return false;
    return ((_a = nodes.find((node) => node.id === connection.from.id)) == null ? void 0 : _a.name) === sourceName;
  };
  const useNormalTexture = (() => {
    var _a;
    if (pbrShaderNode == null || normalPropsNode == null) return false;
    const normalConnection = isConnectedTo(normalPropsNode.id, "normalTexture");
    if (normalConnection == null) return false;
    const sourceNode = nodes.find((node) => node.id === normalConnection.from.id);
    if ((sourceNode == null ? void 0 : sourceNode.name) !== "Texture2D") return false;
    return ((_a = isConnectedTo(pbrShaderNode.id, "normalInWorld")) == null ? void 0 : _a.from.id) === normalPropsNode.id;
  })();
  const isOcclusion = isPropsConnected("PbrOcclusionProps", "occlusionProps");
  const isClearcoat = isPropsConnected("PbrClearcoatProps", "clearcoatProps");
  const isSheen = isPropsConnected("PbrSheenProps", "sheenProps");
  const isIridescence = isPropsConnected("PbrIridescenceProps", "iridescenceProps");
  const isAnisotropy = isPropsConnected("PbrAnisotropyProps", "anisotropyProps");
  const isDiffuseTransmission = isPropsConnected("PbrDiffuseTransmissionProps", "diffuseTransmissionProps");
  const isSpecular = isPropsConnected("PbrSpecularProps", "specularProps");
  const isVolume = isPropsConnected("PbrVolumeProps", "volumeProps");
  const isTransmission = pbrShaderNode != null && isConnectedTo(pbrShaderNode.id, "transmission") != null;
  const isDispersion = pbrShaderNode != null && isConnectedTo(pbrShaderNode.id, "dispersion") != null;
  return {
    useNormalTexture,
    isOcclusion,
    isClearcoat,
    isSheen,
    isIridescence,
    isAnisotropy,
    isDiffuseTransmission,
    isSpecular,
    isTransmission,
    isVolume,
    isDispersion
  };
}
function createNodeBasedRaymarchingCustomMaterial(engine, shaderNodeJson, currentMaterial) {
  const raymarchingShaderPart = new RaymarchingShaderPart();
  const shaderCode = ShaderGraphResolver.generateShaderCodeFromJson(engine, shaderNodeJson, raymarchingShaderPart);
  if (!shaderCode) {
    return void 0;
  }
  const additionalShaderSemanticInfo = addRaymarchingComponentSemanticsInfo(shaderNodeJson);
  addRaymarchingAabbSemanticInfo(additionalShaderSemanticInfo);
  addRaymarchingPbrIblSemanticInfo(engine, additionalShaderSemanticInfo);
  addRaymarchingPbrSemanticInfo(additionalShaderSemanticInfo);
  additionalShaderSemanticInfo.push(...buildTextureSemanticInfo(engine, shaderCode.textureInfos));
  const pbrFeatures = detectRaymarchingPbrFeatures(shaderNodeJson);
  if (pbrFeatures.isSheen) {
    addPbrSheenSemanticInfo(engine, additionalShaderSemanticInfo);
  }
  if (pbrFeatures.isTransmission) {
    if (!additionalShaderSemanticInfo.some((info) => info.semantic === "backBufferTexture")) {
      addBackBufferTextureSemanticInfo(engine, additionalShaderSemanticInfo, ShaderType.PixelShader);
    }
  }
  const material = reuseOrRecreateCustomMaterial(
    engine,
    shaderCode.vertexShader,
    shaderCode.pixelShader,
    {
      isLighting: true,
      isPbr: true,
      // The raymarching material receives shadows from mesh casters. ForwardRenderPipeline
      // feeds the shadow maps/parameters to it because it is not attached to a primitive.
      isShadow: true,
      useNormalTexture: pbrFeatures.useNormalTexture,
      isOcclusion: pbrFeatures.isOcclusion,
      isClearcoat: pbrFeatures.isClearcoat,
      isSheen: pbrFeatures.isSheen,
      isIridescence: pbrFeatures.isIridescence,
      isAnisotropy: pbrFeatures.isAnisotropy,
      isDiffuseTransmission: pbrFeatures.isDiffuseTransmission,
      isSpecular: pbrFeatures.isSpecular,
      isTransmission: pbrFeatures.isTransmission,
      isVolume: pbrFeatures.isVolume,
      isDispersion: pbrFeatures.isDispersion,
      additionalShaderSemanticInfo
    },
    currentMaterial
  );
  material.shaderNodeJson = shaderNodeJson;
  return {
    material,
    hasPbrShaderNode: false,
    hasClassicShaderNode: false
  };
}
function createNodeBasedRaymarchingShadowMaterials(engine, shaderNodeJson, currentMaterials) {
  const regular = createNodeBasedRaymarchingShadowMaterial(
    engine,
    shaderNodeJson,
    "regular",
    currentMaterials == null ? void 0 : currentMaterials.regular
  );
  const paraboloidFront = createNodeBasedRaymarchingShadowMaterial(
    engine,
    shaderNodeJson,
    "paraboloidFront",
    currentMaterials == null ? void 0 : currentMaterials.paraboloidFront
  );
  const paraboloidBack = createNodeBasedRaymarchingShadowMaterial(
    engine,
    shaderNodeJson,
    "paraboloidBack",
    currentMaterials == null ? void 0 : currentMaterials.paraboloidBack
  );
  if (regular == null || paraboloidFront == null || paraboloidBack == null) {
    return void 0;
  }
  return { regular, paraboloidFront, paraboloidBack };
}
function createNodeBasedRaymarchingShadowMaterial(engine, shaderNodeJson, kind, currentMaterial) {
  const shaderPart = new RaymarchingShadowShaderPart(kind);
  const shaderCode = ShaderGraphResolver.generateShaderCodeFromJson(engine, shaderNodeJson, shaderPart, [
    "outDistance",
    "outUnion"
  ]);
  if (!shaderCode) {
    return void 0;
  }
  const additionalShaderSemanticInfo = addRaymarchingComponentSemanticsInfo(shaderNodeJson);
  addRaymarchingAabbSemanticInfo(additionalShaderSemanticInfo);
  additionalShaderSemanticInfo.push(...buildTextureSemanticInfo(engine, shaderCode.textureInfos));
  if (kind !== "regular") {
    additionalShaderSemanticInfo.push({
      semantic: "lightIndex",
      componentType: ComponentType.Int,
      compositionType: CompositionType.Scalar,
      stage: ShaderType.PixelShader,
      isHiddenInEditor: true,
      initialValue: Scalar.fromCopyNumber(0),
      min: 0,
      max: 1023,
      valueStep: 1
    });
    additionalShaderSemanticInfo.push({
      semantic: "shadowFarPlane",
      componentType: ComponentType.Float,
      compositionType: CompositionType.Scalar,
      stage: ShaderType.PixelShader,
      isHiddenInEditor: true,
      initialValue: Scalar.fromCopyNumber(1e3),
      min: 0,
      max: 1e4,
      valueStep: 1
    });
  }
  const material = reuseOrRecreateCustomMaterial(
    engine,
    shaderCode.vertexShader,
    shaderCode.pixelShader,
    {
      isLighting: false,
      isPbr: false,
      isShadow: false,
      additionalShaderSemanticInfo
    },
    currentMaterial
  );
  if (kind === "paraboloidFront") {
    material.renderState.colorWriteMask = [true, true, false, false];
  } else if (kind === "paraboloidBack") {
    material.renderState.colorWriteMask = [false, false, true, true];
  } else {
    material.renderState.colorWriteMask = [true, true, false, false];
  }
  material.shaderNodeJson = shaderNodeJson;
  return material;
}
function collectRrnJson(engine, { castShadowOnly = false } = {}) {
  var _a, _b, _c, _d, _e, _f;
  const collectedRrnJson = {
    nodes: [],
    connections: []
  };
  const raymarchingComponents = engine.componentRepository.getComponentsWithTID(
    WellKnownComponentTIDs.RaymarchingComponentTID
  );
  for (const component of raymarchingComponents) {
    const raymarchingComponent = component;
    if (castShadowOnly && !raymarchingComponent.castShadow) {
      continue;
    }
    const rrnJson = raymarchingComponent.rrnJson;
    const prefix = `comp${raymarchingComponent.componentSID}_`;
    const prefixedNodes = rrnJson.nodes.map((node) => {
      const newNode = { ...node, id: `${prefix}${node.id}` };
      if (node.inputs) {
        newNode.inputs = {};
        for (const [key, input] of Object.entries(node.inputs)) {
          newNode.inputs[key] = { ...input, id: `${prefix}${input.id}` };
        }
      }
      if (node.outputs) {
        newNode.outputs = {};
        for (const [key, output] of Object.entries(node.outputs)) {
          newNode.outputs[key] = { ...output, id: `${prefix}${output.id}` };
        }
      }
      return newNode;
    });
    const uniformNodeNames = /* @__PURE__ */ new Set([
      "UniformScalarFloat",
      "UniformVector2Float",
      "UniformVector3Float",
      "UniformVector4Float"
    ]);
    for (const node of prefixedNodes) {
      if (uniformNodeNames.has(node.name)) {
        const name = (_b = (_a = node.controls) == null ? void 0 : _a.name) == null ? void 0 : _b.value;
        if (typeof name === "string" && name.length > 0) {
          node.controls = {
            ...(_c = node.controls) != null ? _c : {},
            name: { value: `${name}_${raymarchingComponent.componentSID}` }
          };
        }
      }
    }
    const prefixedConnections = rrnJson.connections.map((conn) => ({
      ...conn,
      id: `${prefix}${conn.id}`,
      from: { ...conn.from, id: `${prefix}${conn.from.id}` },
      to: { ...conn.to, id: `${prefix}${conn.to.id}` }
    }));
    const objectIdNodeId = `${prefix}__raymarchObjectId`;
    const objectIdOutputId = `${prefix}__raymarchObjectIdOut`;
    const terminalsWithoutObjectId = prefixedNodes.filter(
      (node) => (node.name === "OutUnion" || node.name === "OutDistance") && !prefixedConnections.some((connection) => connection.to.id === node.id && connection.to.portName === "objectId")
    );
    if (terminalsWithoutObjectId.length > 0) {
      prefixedNodes.push({
        id: objectIdNodeId,
        name: "RaymarchObjectIdUniform",
        outputs: {
          out1: { id: objectIdOutputId, label: "Out Object Id", socket: { name: "Scalar<float>" } }
        },
        inputs: {},
        controls: { name: { value: `raymarchObjectId_${raymarchingComponent.componentSID}` } },
        position: { x: 0, y: 0 }
      });
      for (const terminal of terminalsWithoutObjectId) {
        prefixedConnections.push({
          id: `${prefix}__raymarchObjectId_${terminal.id}`,
          from: { id: objectIdNodeId, portName: "out1" },
          to: { id: terminal.id, portName: "objectId" }
        });
      }
    }
    const worldMatrixUniformNames = [];
    for (const node of prefixedNodes) {
      if (node.name === "SdApplyWorldMatrix") {
        const name = (_e = (_d = node.controls) == null ? void 0 : _d.name) == null ? void 0 : _e.value;
        if (typeof name === "string" && name.length > 0) {
          worldMatrixUniformNames.push(name);
        }
      }
    }
    if (worldMatrixUniformNames.length > 0) {
      for (const node of prefixedNodes) {
        if (node.name !== "OutUnion" && node.name !== "OutDistance") {
          continue;
        }
        node.controls = {
          ...(_f = node.controls) != null ? _f : {},
          distanceCorrectionMatrices: { value: [...worldMatrixUniformNames] }
        };
      }
    }
    collectedRrnJson.nodes.push(...prefixedNodes);
    collectedRrnJson.connections.push(...prefixedConnections);
  }
  return collectedRrnJson;
}
var RAYMARCHING_COMPONENT_WORLD_MATRIX_SEMANTIC = "raymarchingWorldMatrix";
function createRaymarchingComponentShaderJson(component) {
  var _a, _b;
  const json = JSON.parse(JSON.stringify(component.rrnJson));
  let usesWorldMatrix = false;
  for (const node of json.nodes) {
    if (node.name === "SdApplyWorldMatrix") {
      node.controls = {
        ...(_a = node.controls) != null ? _a : {},
        name: { value: RAYMARCHING_COMPONENT_WORLD_MATRIX_SEMANTIC }
      };
      usesWorldMatrix = true;
    }
  }
  if (usesWorldMatrix) {
    for (const node of json.nodes) {
      if (node.name === "OutUnion" || node.name === "OutDistance") {
        node.controls = {
          ...(_b = node.controls) != null ? _b : {},
          distanceCorrectionMatrices: { value: [RAYMARCHING_COMPONENT_WORLD_MATRIX_SEMANTIC] }
        };
      }
    }
  }
  return json;
}
function createNodeBasedRaymarchingComponentMaterial(engine, component, currentMaterial) {
  const json = createRaymarchingComponentShaderJson(component);
  return createNodeBasedRaymarchingCustomMaterial(engine, json, currentMaterial);
}
function createNodeBasedRaymarchingComponentShadowMaterial(engine, component, kind, currentMaterial) {
  const json = createRaymarchingComponentShaderJson(component);
  return createNodeBasedRaymarchingShadowMaterial(engine, json, kind, currentMaterial);
}
export {
  RAYMARCHING_COMPONENT_WORLD_MATRIX_SEMANTIC,
  addRaymarchingAabbSemanticInfo,
  addRaymarchingComponentSemanticsInfo,
  addRaymarchingPbrIblSemanticInfo,
  addRaymarchingPbrSemanticInfo,
  collectRrnJson,
  createNodeBasedRaymarchingComponentMaterial,
  createNodeBasedRaymarchingComponentShadowMaterial,
  createNodeBasedRaymarchingCustomMaterial,
  createNodeBasedRaymarchingShadowMaterial,
  createNodeBasedRaymarchingShadowMaterials,
  createRaymarchingComponentShaderJson,
  detectRaymarchingPbrFeatures
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vaGVscGVycy9tYXRlcmlhbHMvY3JlYXRlTm9kZUJhc2VkUmF5bWFyY2hpbmdNYXRlcmlhbHMudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB0eXBlIHsgTm9kZUpTT04gfSBmcm9tICcuLi8uLi8uLi90eXBlcyc7XG5pbXBvcnQgdHlwZSB7IFNoYWRlck5vZGVKc29uIH0gZnJvbSAnLi4vLi4vLi4vdHlwZXMvU2hhZGVyTm9kZUpzb24nO1xuaW1wb3J0IHsgUmF5bWFyY2hpbmdTaGFkZXJQYXJ0IH0gZnJvbSAnLi4vLi4vLi4vd2ViZ2wvc2hhZGVycy9SYXltYXJjaGluZ1NoYWRlclBhcnQnO1xuaW1wb3J0IHtcbiAgUmF5bWFyY2hpbmdTaGFkb3dTaGFkZXJQYXJ0LFxuICB0eXBlIFJheW1hcmNoaW5nU2hhZG93U2hhZGVyUGFydEtpbmQsXG59IGZyb20gJy4uLy4uLy4uL3dlYmdsL3NoYWRlcnMvUmF5bWFyY2hpbmdTaGFkb3dTaGFkZXJQYXJ0JztcbmltcG9ydCB0eXBlIHsgUmF5bWFyY2hpbmdDb21wb25lbnQgfSBmcm9tICcuLi8uLi9jb21wb25lbnRzL1JheW1hcmNoaW5nL1JheW1hcmNoaW5nQ29tcG9uZW50JztcbmltcG9ydCB7IFdlbGxLbm93bkNvbXBvbmVudFRJRHMgfSBmcm9tICcuLi8uLi9jb21wb25lbnRzL1dlbGxLbm93bkNvbXBvbmVudFRJRHMnO1xuaW1wb3J0IHsgVGV4dHVyZVBhcmFtZXRlciB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zJztcbmltcG9ydCB7IENvbXBvbmVudFR5cGUgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9Db21wb25lbnRUeXBlJztcbmltcG9ydCB7IENvbXBvc2l0aW9uVHlwZSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL0NvbXBvc2l0aW9uVHlwZSc7XG5pbXBvcnQgdHlwZSB7IFNoYWRlclNlbWFudGljc0luZm8gfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9TaGFkZXJTZW1hbnRpY3NJbmZvJztcbmltcG9ydCB7IFNoYWRlclR5cGUgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9TaGFkZXJUeXBlJztcbmltcG9ydCB0eXBlIHsgTWF0ZXJpYWwgfSBmcm9tICcuLi8uLi9tYXRlcmlhbHMvY29yZS9NYXRlcmlhbCc7XG5pbXBvcnQgeyBTaGFkZXJHcmFwaFJlc29sdmVyIH0gZnJvbSAnLi4vLi4vbWF0ZXJpYWxzL2NvcmUvU2hhZGVyR3JhcGhSZXNvbHZlcic7XG5pbXBvcnQgeyBNYXRyaXg0NCB9IGZyb20gJy4uLy4uL21hdGgvTWF0cml4NDQnO1xuaW1wb3J0IHsgU2NhbGFyIH0gZnJvbSAnLi4vLi4vbWF0aC9TY2FsYXInO1xuaW1wb3J0IHsgVmVjdG9yMiB9IGZyb20gJy4uLy4uL21hdGgvVmVjdG9yMic7XG5pbXBvcnQgeyBWZWN0b3IzIH0gZnJvbSAnLi4vLi4vbWF0aC9WZWN0b3IzJztcbmltcG9ydCB7IFZlY3RvcjQgfSBmcm9tICcuLi8uLi9tYXRoL1ZlY3RvcjQnO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB7IGdldFNoYXJlZFNhbXBsZXIgfSBmcm9tICcuLi8uLi90ZXh0dXJlcy9TYW1wbGVyJztcbmltcG9ydCB7XG4gIGFkZEJhY2tCdWZmZXJUZXh0dXJlU2VtYW50aWNJbmZvLFxuICBhZGRQYnJTaGVlblNlbWFudGljSW5mbyxcbiAgYnVpbGRUZXh0dXJlU2VtYW50aWNJbmZvLFxuICB0eXBlIE5vZGVCYXNlZE1hdGVyaWFsUmVzdWx0LFxuICByZXVzZU9yUmVjcmVhdGVDdXN0b21NYXRlcmlhbCxcbn0gZnJvbSAnLi9ub2RlQmFzZWRNYXRlcmlhbENvbW1vbic7XG5cbi8qKlxuICogQWRkcyB0aGUgbWF0ZXJpYWwgcGFyYW1ldGVycyB1c2VkIGJ5IHRoZSBmaXhlZCBQQlIgc2hhZGluZyBvZiB0aGUgcmF5bWFyY2hpbmdcbiAqIG1hdGVyaWFsIChiYXNlIGNvbG9yLCBtZXRhbGxpYywgcm91Z2huZXNzLCBlbWlzc2l2ZSBhbmQgdGhlIHNwZWN1bGFyL0YwIHRlcm1zKS5cbiAqXG4gKiBAcGFyYW0gYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mbyAtIEFycmF5IHRvIGFkZCBzZW1hbnRpYyBpbmZvIHRvXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBhZGRSYXltYXJjaGluZ1BiclNlbWFudGljSW5mbyhhZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvOiBTaGFkZXJTZW1hbnRpY3NJbmZvW10pIHtcbiAgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mby5wdXNoKHtcbiAgICBzZW1hbnRpYzogJ3JheW1hcmNoaW5nQmFzZUNvbG9yJyxcbiAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlZlYzQsXG4gICAgc3RhZ2U6IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIsXG4gICAgaW5pdGlhbFZhbHVlOiBWZWN0b3I0LmZyb21Db3B5NCgwLjgsIDAuOCwgMC44LCAxLjApLFxuICAgIG1pbjogMCxcbiAgICBtYXg6IDEsXG4gICAgdmFsdWVTdGVwOiAwLjAwMSxcbiAgfSk7XG4gIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8ucHVzaCh7XG4gICAgc2VtYW50aWM6ICdyYXltYXJjaGluZ01ldGFsbGljJyxcbiAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlNjYWxhcixcbiAgICBzdGFnZTogU2hhZGVyVHlwZS5QaXhlbFNoYWRlcixcbiAgICBpbml0aWFsVmFsdWU6IFNjYWxhci5mcm9tQ29weU51bWJlcigwLjApLFxuICAgIG1pbjogMCxcbiAgICBtYXg6IDEsXG4gICAgdmFsdWVTdGVwOiAwLjAwMSxcbiAgfSk7XG4gIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8ucHVzaCh7XG4gICAgc2VtYW50aWM6ICdyYXltYXJjaGluZ1JvdWdobmVzcycsXG4gICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIsXG4gICAgc3RhZ2U6IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIsXG4gICAgaW5pdGlhbFZhbHVlOiBTY2FsYXIuZnJvbUNvcHlOdW1iZXIoMC41KSxcbiAgICBtaW46IDAsXG4gICAgbWF4OiAxLFxuICAgIHZhbHVlU3RlcDogMC4wMDEsXG4gIH0pO1xuICBhZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvLnB1c2goe1xuICAgIHNlbWFudGljOiAncmF5bWFyY2hpbmdFbWlzc2l2ZScsXG4gICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5WZWMzLFxuICAgIHN0YWdlOiBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyLFxuICAgIGluaXRpYWxWYWx1ZTogVmVjdG9yMy5mcm9tQ29weTMoMC4wLCAwLjAsIDAuMCksXG4gICAgbWluOiAwLFxuICAgIG1heDogMSxcbiAgICB2YWx1ZVN0ZXA6IDAuMDAxLFxuICB9KTtcbiAgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mby5wdXNoKHtcbiAgICBzZW1hbnRpYzogJ3JheW1hcmNoaW5nRW1pc3NpdmVTdHJlbmd0aCcsXG4gICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIsXG4gICAgc3RhZ2U6IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIsXG4gICAgaW5pdGlhbFZhbHVlOiBTY2FsYXIuZnJvbUNvcHlOdW1iZXIoMS4wKSxcbiAgICBtaW46IDAsXG4gICAgbWF4OiAxMDAsXG4gICAgdmFsdWVTdGVwOiAwLjAxLFxuICB9KTtcbiAgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mby5wdXNoKHtcbiAgICBzZW1hbnRpYzogJ3JheW1hcmNoaW5nSW9yJyxcbiAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlNjYWxhcixcbiAgICBzdGFnZTogU2hhZGVyVHlwZS5QaXhlbFNoYWRlcixcbiAgICBpbml0aWFsVmFsdWU6IFNjYWxhci5mcm9tQ29weU51bWJlcigxLjUpLFxuICAgIG1pbjogMSxcbiAgICBtYXg6IDIuNSxcbiAgICB2YWx1ZVN0ZXA6IDAuMDAxLFxuICB9KTtcbiAgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mby5wdXNoKHtcbiAgICBzZW1hbnRpYzogJ3JheW1hcmNoaW5nU3BlY3VsYXJXZWlnaHQnLFxuICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuU2NhbGFyLFxuICAgIHN0YWdlOiBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyLFxuICAgIGluaXRpYWxWYWx1ZTogU2NhbGFyLmZyb21Db3B5TnVtYmVyKDEuMCksXG4gICAgbWluOiAwLFxuICAgIG1heDogMSxcbiAgICB2YWx1ZVN0ZXA6IDAuMDAxLFxuICB9KTtcbiAgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mby5wdXNoKHtcbiAgICBzZW1hbnRpYzogJ3JheW1hcmNoaW5nU3BlY3VsYXJDb2xvcicsXG4gICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5WZWMzLFxuICAgIHN0YWdlOiBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyLFxuICAgIGluaXRpYWxWYWx1ZTogVmVjdG9yMy5mcm9tQ29weTMoMS4wLCAxLjAsIDEuMCksXG4gICAgbWluOiAwLFxuICAgIG1heDogMSxcbiAgICB2YWx1ZVN0ZXA6IDAuMDAxLFxuICB9KTtcbn1cblxuLyoqXG4gKiBBZGRzIHRoZSBJQkwgc2VtYW50aWNzIHVzZWQgYnkgdGhlIFBCUiBzaGFkaW5nIG9mIHRoZSByYXltYXJjaGluZyBtYXRlcmlhbC5cbiAqXG4gKiBVbmxpa2UgdGhlIG1lc2ggbWF0ZXJpYWwgSUJMIHNlbWFudGljcywgdGhlc2UgYXJlIG5vdCBpbnRlcm5hbCBzZXR0aW5nczogdGhlXG4gKiByYXltYXJjaGluZyBmdWxsLXNjcmVlbiBkcmF3IGhhcyBubyBtZXNoIHJlbmRlcmVyIGNvbXBvbmVudCwgc28gdGhlIHBpcGVsaW5lXG4gKiBzZXRzIHRoZSBlbnZpcm9ubWVudCB0ZXh0dXJlcyBhbmQgcGFyYW1ldGVycyBvbiB0aGUgbWF0ZXJpYWwgZGlyZWN0bHkgYW5kIHRoZVxuICogZ2VuZXJpYyBwZXItbWF0ZXJpYWwgdXBsb2FkIHBhdGggaGFzIHRvIHNlZSB0aGVtLlxuICpcbiAqIFRoZSB0cmFuc21pc3Npb24gYmFjayBidWZmZXIgdGV4dHVyZSBpcyBpbnRlbnRpb25hbGx5IG9taXR0ZWQgKHVudXNlZCB3aXRob3V0XG4gKiBSTl9VU0VfVFJBTlNNSVNTSU9OKS5cbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGFkZFJheW1hcmNoaW5nUGJySWJsU2VtYW50aWNJbmZvKGVuZ2luZTogRW5naW5lLCBhZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvOiBTaGFkZXJTZW1hbnRpY3NJbmZvW10pIHtcbiAgY29uc3QgY3ViZVNhbXBsZXIgPSBnZXRTaGFyZWRTYW1wbGVyKGVuZ2luZSwge1xuICAgIG1pbkZpbHRlcjogVGV4dHVyZVBhcmFtZXRlci5MaW5lYXJNaXBtYXBMaW5lYXIsXG4gICAgbWFnRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcixcbiAgICB3cmFwUzogVGV4dHVyZVBhcmFtZXRlci5DbGFtcFRvRWRnZSxcbiAgICB3cmFwVDogVGV4dHVyZVBhcmFtZXRlci5DbGFtcFRvRWRnZSxcbiAgICB3cmFwUjogVGV4dHVyZVBhcmFtZXRlci5DbGFtcFRvRWRnZSxcbiAgfSk7XG4gIGNvbnN0IHN0YWdlID0gU2hhZGVyVHlwZS5WZXJ0ZXhBbmRQaXhlbFNoYWRlcjtcblxuICBhZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvLnB1c2goe1xuICAgIHNlbWFudGljOiAnZGlmZnVzZUVudlRleHR1cmUnLFxuICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuSW50LFxuICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlRleHR1cmVDdWJlLFxuICAgIHN0YWdlLFxuICAgIGluaXRpYWxWYWx1ZTogWy0xLCBlbmdpbmUuZHVtbXlUZXh0dXJlcy5kdW1teUJsYWNrQ3ViZVRleHR1cmUsIGN1YmVTYW1wbGVyXSxcbiAgICBtaW46IDAsXG4gICAgbWF4OiBOdW1iZXIuTUFYX1ZBTFVFLFxuICAgIC8vIEJvdW5kIGZyb20gdGhlIGVudmlyb25tZW50IG9mIHRoZSByZW5kZXIgcGFzcyAoc2VlIEVudmlyb25tZW50KVxuICAgIGlzSW50ZXJuYWxTZXR0aW5nOiB0cnVlLFxuICB9KTtcbiAgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mby5wdXNoKHtcbiAgICBzZW1hbnRpYzogJ3NwZWN1bGFyRW52VGV4dHVyZScsXG4gICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5JbnQsXG4gICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVGV4dHVyZUN1YmUsXG4gICAgc3RhZ2UsXG4gICAgaW5pdGlhbFZhbHVlOiBbLTEsIGVuZ2luZS5kdW1teVRleHR1cmVzLmR1bW15QmxhY2tDdWJlVGV4dHVyZSwgY3ViZVNhbXBsZXJdLFxuICAgIG1pbjogMCxcbiAgICBtYXg6IE51bWJlci5NQVhfVkFMVUUsXG4gICAgLy8gQm91bmQgZnJvbSB0aGUgZW52aXJvbm1lbnQgb2YgdGhlIHJlbmRlciBwYXNzIChzZWUgRW52aXJvbm1lbnQpXG4gICAgaXNJbnRlcm5hbFNldHRpbmc6IHRydWUsXG4gIH0pO1xuICBhZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvLnB1c2goe1xuICAgIHNlbWFudGljOiAnaW52ZXJzZUVudmlyb25tZW50JyxcbiAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkJvb2wsXG4gICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuU2NhbGFyLFxuICAgIHN0YWdlLFxuICAgIGluaXRpYWxWYWx1ZTogU2NhbGFyLmZyb21Db3B5TnVtYmVyKDApLFxuICAgIG1pbjogMCxcbiAgICBtYXg6IDEsXG4gICAgdmFsdWVTdGVwOiAxLFxuICB9KTtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGFkZFJheW1hcmNoaW5nQ29tcG9uZW50U2VtYW50aWNzSW5mbyhzaGFkZXJOb2RlSnNvbjogU2hhZGVyTm9kZUpzb24pIHtcbiAgY29uc3QgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mbzogU2hhZGVyU2VtYW50aWNzSW5mb1tdID0gW107XG4gIGNvbnN0IGFkZGVkU2VtYW50aWNzID0gbmV3IFNldDxzdHJpbmc+KCk7XG4gIGZvciAoY29uc3Qgbm9kZSBvZiBzaGFkZXJOb2RlSnNvbi5ub2Rlcykge1xuICAgIGlmIChub2RlLm5hbWUgPT09ICdTZEFwcGx5V29ybGRNYXRyaXgnICYmIG5vZGUuY29udHJvbHMubmFtZS52YWx1ZSkge1xuICAgICAgLy8gQSBwZXItY29tcG9uZW50IG1hdGVyaWFsIG5vcm1hbGl6ZXMgZXZlcnkgd29ybGQgbWF0cml4IG5vZGUgdG8gb25lIHNlbWFudGljXG4gICAgICAvLyBuYW1lLCBzbyB0aGUgc2FtZSBuYW1lIGNhbiBhcHBlYXIgb24gc2V2ZXJhbCBub2RlcyBvZiB0aGUgZ3JhcGguXG4gICAgICBpZiAoYWRkZWRTZW1hbnRpY3MuaGFzKG5vZGUuY29udHJvbHMubmFtZS52YWx1ZSkpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBhZGRlZFNlbWFudGljcy5hZGQobm9kZS5jb250cm9scy5uYW1lLnZhbHVlKTtcbiAgICAgIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8ucHVzaCh7XG4gICAgICAgIHNlbWFudGljOiBub2RlLmNvbnRyb2xzLm5hbWUudmFsdWUsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLk1hdDQsXG4gICAgICAgIHN0YWdlOiBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyLFxuICAgICAgICBpbml0aWFsVmFsdWU6IE1hdHJpeDQ0LmZyb21Db3B5MTZSb3dNYWpvcigxLCAwLCAwLCAwLCAwLCAxLCAwLCAwLCAwLCAwLCAxLCAwLCAwLCAwLCAwLCAxKSxcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IE51bWJlci5NQVhfVkFMVUUsXG4gICAgICB9KTtcbiAgICB9XG4gICAgLy8gT25seSB0aGUgaW5qZWN0ZWQgcGVyLWNvbXBvbmVudCBpZCBub2RlIGhhcyBhIG5hbWUgY29udHJvbDsgdGhlIHNoYWRpbmcgbm9kZVxuICAgIC8vICh1c2VkIGluIHRoZSBzaGFkaW5nIHNlY3Rpb24pIGhhcyBub25lLlxuICAgIGlmIChub2RlLm5hbWUgPT09ICdSYXltYXJjaE9iamVjdElkVW5pZm9ybScgJiYgbm9kZS5jb250cm9scz8ubmFtZT8udmFsdWUpIHtcbiAgICAgIGlmIChhZGRlZFNlbWFudGljcy5oYXMobm9kZS5jb250cm9scy5uYW1lLnZhbHVlKSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGFkZGVkU2VtYW50aWNzLmFkZChub2RlLmNvbnRyb2xzLm5hbWUudmFsdWUpO1xuICAgICAgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mby5wdXNoKHtcbiAgICAgICAgc2VtYW50aWM6IG5vZGUuY29udHJvbHMubmFtZS52YWx1ZSxcbiAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuU2NhbGFyLFxuICAgICAgICBzdGFnZTogU2hhZGVyVHlwZS5QaXhlbFNoYWRlcixcbiAgICAgICAgaW5pdGlhbFZhbHVlOiBTY2FsYXIuZnJvbUNvcHlOdW1iZXIoMCksXG4gICAgICAgIG1pbjogMCxcbiAgICAgICAgbWF4OiBOdW1iZXIuTUFYX1ZBTFVFLFxuICAgICAgfSk7XG4gICAgfVxuICAgIC8vIFVuaWZvcm0gbm9kZXMgYmVjb21lIG9uZSBtYXRlcmlhbCBwYXJhbWV0ZXIgZWFjaC4gQSBwZXItY29tcG9uZW50IG1hdGVyaWFsXG4gICAgLy8ga2VlcHMgdGhlIGF1dGhvcmVkIG5hbWUsIHNvIHRoZSBncmFwaCdzIHVuaWZvcm1zIGFyZSBpbmRlcGVuZGVudDsgdGhlIG1lcmdlZFxuICAgIC8vIGdyYXBoIHBvc3RmaXhlcyB0aGVtIHdpdGggdGhlIGNvbXBvbmVudCBTSUQgaW4gY29sbGVjdFJybkpzb24uXG4gICAgY29uc3QgdW5pZm9ybU5hbWUgPSBub2RlLmNvbnRyb2xzPy5uYW1lPy52YWx1ZTtcbiAgICBpZiAodHlwZW9mIHVuaWZvcm1OYW1lID09PSAnc3RyaW5nJyAmJiB1bmlmb3JtTmFtZS5sZW5ndGggPiAwKSB7XG4gICAgICBpZiAobm9kZS5uYW1lID09PSAnVW5pZm9ybVNjYWxhckZsb2F0JyAmJiAhYWRkZWRTZW1hbnRpY3MuaGFzKHVuaWZvcm1OYW1lKSkge1xuICAgICAgICBhZGRlZFNlbWFudGljcy5hZGQodW5pZm9ybU5hbWUpO1xuICAgICAgICBhZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvLnB1c2goe1xuICAgICAgICAgIHNlbWFudGljOiB1bmlmb3JtTmFtZSxcbiAgICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICAgICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlNjYWxhcixcbiAgICAgICAgICBzdGFnZTogU2hhZGVyVHlwZS5QaXhlbFNoYWRlcixcbiAgICAgICAgICBpbml0aWFsVmFsdWU6IFNjYWxhci5mcm9tQ29weU51bWJlcihub2RlLmNvbnRyb2xzPy5pbml0aWFsVmFsdWU/LnZhbHVlID8/IDApLFxuICAgICAgICAgIG1pbjogMCxcbiAgICAgICAgICBtYXg6IE51bWJlci5NQVhfVkFMVUUsXG4gICAgICAgIH0pO1xuICAgICAgfSBlbHNlIGlmIChub2RlLm5hbWUgPT09ICdVbmlmb3JtVmVjdG9yMkZsb2F0JyAmJiAhYWRkZWRTZW1hbnRpY3MuaGFzKHVuaWZvcm1OYW1lKSkge1xuICAgICAgICBhZGRlZFNlbWFudGljcy5hZGQodW5pZm9ybU5hbWUpO1xuICAgICAgICBhZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvLnB1c2goe1xuICAgICAgICAgIHNlbWFudGljOiB1bmlmb3JtTmFtZSxcbiAgICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICAgICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlZlYzIsXG4gICAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIsXG4gICAgICAgICAgaW5pdGlhbFZhbHVlOiBWZWN0b3IyLmZyb21Db3B5Mihub2RlLmNvbnRyb2xzPy5pbml0aWFsWD8udmFsdWUgPz8gMCwgbm9kZS5jb250cm9scz8uaW5pdGlhbFk/LnZhbHVlID8/IDApLFxuICAgICAgICAgIG1pbjogMCxcbiAgICAgICAgICBtYXg6IE51bWJlci5NQVhfVkFMVUUsXG4gICAgICAgIH0pO1xuICAgICAgfSBlbHNlIGlmIChub2RlLm5hbWUgPT09ICdVbmlmb3JtVmVjdG9yM0Zsb2F0JyAmJiAhYWRkZWRTZW1hbnRpY3MuaGFzKHVuaWZvcm1OYW1lKSkge1xuICAgICAgICBhZGRlZFNlbWFudGljcy5hZGQodW5pZm9ybU5hbWUpO1xuICAgICAgICBhZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvLnB1c2goe1xuICAgICAgICAgIHNlbWFudGljOiB1bmlmb3JtTmFtZSxcbiAgICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICAgICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlZlYzMsXG4gICAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIsXG4gICAgICAgICAgaW5pdGlhbFZhbHVlOiBWZWN0b3IzLmZyb21Db3B5MyhcbiAgICAgICAgICAgIG5vZGUuY29udHJvbHM/LmluaXRpYWxYPy52YWx1ZSA/PyAwLFxuICAgICAgICAgICAgbm9kZS5jb250cm9scz8uaW5pdGlhbFk/LnZhbHVlID8/IDAsXG4gICAgICAgICAgICBub2RlLmNvbnRyb2xzPy5pbml0aWFsWj8udmFsdWUgPz8gMFxuICAgICAgICAgICksXG4gICAgICAgICAgbWluOiAwLFxuICAgICAgICAgIG1heDogTnVtYmVyLk1BWF9WQUxVRSxcbiAgICAgICAgfSk7XG4gICAgICB9IGVsc2UgaWYgKG5vZGUubmFtZSA9PT0gJ1VuaWZvcm1WZWN0b3I0RmxvYXQnICYmICFhZGRlZFNlbWFudGljcy5oYXModW5pZm9ybU5hbWUpKSB7XG4gICAgICAgIGFkZGVkU2VtYW50aWNzLmFkZCh1bmlmb3JtTmFtZSk7XG4gICAgICAgIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8ucHVzaCh7XG4gICAgICAgICAgc2VtYW50aWM6IHVuaWZvcm1OYW1lLFxuICAgICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVmVjNCxcbiAgICAgICAgICBzdGFnZTogU2hhZGVyVHlwZS5QaXhlbFNoYWRlcixcbiAgICAgICAgICBpbml0aWFsVmFsdWU6IFZlY3RvcjQuZnJvbUNvcHk0KFxuICAgICAgICAgICAgbm9kZS5jb250cm9scz8uaW5pdGlhbFg/LnZhbHVlID8/IDAsXG4gICAgICAgICAgICBub2RlLmNvbnRyb2xzPy5pbml0aWFsWT8udmFsdWUgPz8gMCxcbiAgICAgICAgICAgIG5vZGUuY29udHJvbHM/LmluaXRpYWxaPy52YWx1ZSA/PyAwLFxuICAgICAgICAgICAgbm9kZS5jb250cm9scz8uaW5pdGlhbFc/LnZhbHVlID8/IDFcbiAgICAgICAgICApLFxuICAgICAgICAgIG1pbjogMCxcbiAgICAgICAgICBtYXg6IE51bWJlci5NQVhfVkFMVUUsXG4gICAgICAgIH0pO1xuICAgICAgfVxuICAgIH1cbiAgfVxuICByZXR1cm4gYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mbztcbn1cblxuLyoqXG4gKiBBZGRzIHRoZSB3b3JsZC1zcGFjZSBBQUJCIG9mIHRoZSBTREYgdXNlZCBieSB0aGUgcmF5bWFyY2ggbG9vcCBhcyBhIHJheSBpbnRlcnZhbC5cbiAqXG4gKiBUaGUgYm91bmRzIGFyZSB0aGUgY29uc2VydmF0aXZlIHdvcmxkIEFBQkIgb2YgdGhlIGRpc3RhbmNlIGdyYXBoLiBUaGUgcGlwZWxpbmVcbiAqIHJlcGxhY2VzIHRoZSBkZWZhdWx0cyAoYW4gZWZmZWN0aXZlbHkgdW5ib3VuZGVkIGJveCkgcGVyIGNvbXBvbmVudDsgdGhlIHNoYWRlclxuICogb25seSBtYXJjaGVzIGluc2lkZSB0aGUgaW50ZXJ2YWwsIHNvIHJheXMgdGhhdCBtaXNzIHRoZSBTREYgZXhpdCBpbW1lZGlhdGVseS5cbiAqXG4gKiBAcGFyYW0gYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mbyAtIEFycmF5IHRvIGFkZCBzZW1hbnRpYyBpbmZvIHRvXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBhZGRSYXltYXJjaGluZ0FhYmJTZW1hbnRpY0luZm8oYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mbzogU2hhZGVyU2VtYW50aWNzSW5mb1tdKSB7XG4gIGNvbnN0IHVuYm91bmRlZCA9IDFlMjA7XG4gIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8ucHVzaCh7XG4gICAgc2VtYW50aWM6ICdyYXltYXJjaEFhYmJNaW4nLFxuICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVmVjMyxcbiAgICBzdGFnZTogU2hhZGVyVHlwZS5QaXhlbFNoYWRlcixcbiAgICBpc0hpZGRlbkluRWRpdG9yOiB0cnVlLFxuICAgIGluaXRpYWxWYWx1ZTogVmVjdG9yMy5mcm9tQ29weTMoLXVuYm91bmRlZCwgLXVuYm91bmRlZCwgLXVuYm91bmRlZCksXG4gICAgbWluOiAtTnVtYmVyLk1BWF9WQUxVRSxcbiAgICBtYXg6IE51bWJlci5NQVhfVkFMVUUsXG4gICAgdmFsdWVTdGVwOiAwLjAwMSxcbiAgfSk7XG4gIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8ucHVzaCh7XG4gICAgc2VtYW50aWM6ICdyYXltYXJjaEFhYmJNYXgnLFxuICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVmVjMyxcbiAgICBzdGFnZTogU2hhZGVyVHlwZS5QaXhlbFNoYWRlcixcbiAgICBpc0hpZGRlbkluRWRpdG9yOiB0cnVlLFxuICAgIGluaXRpYWxWYWx1ZTogVmVjdG9yMy5mcm9tQ29weTModW5ib3VuZGVkLCB1bmJvdW5kZWQsIHVuYm91bmRlZCksXG4gICAgbWluOiAtTnVtYmVyLk1BWF9WQUxVRSxcbiAgICBtYXg6IE51bWJlci5NQVhfVkFMVUUsXG4gICAgdmFsdWVTdGVwOiAwLjAwMSxcbiAgfSk7XG59XG5cbi8qKlxuICogRGV0ZWN0cyB0aGUgUEJSIGZlYXR1cmVzIHRoZSByYXltYXJjaGluZyBncmFwaCB1c2VzIHNvIHRoYXQgdGhlIG1hdGVyaWFsXG4gKiBlbmFibGVzIHRoZSBtYXRjaGluZyBzaGFkZXIgZGVmaW5lcy5cbiAqXG4gKiBOb3JtYWwgbWFwcGluZyBhZGRpdGlvbmFsbHkgcmVsaWVzIG9uIHRoZSByYXltYXJjaGluZy1zcGVjaWZpYyBnZXRUQk4gdmFyaWFudFxuICogKFJOX1JBWU1BUkNISU5HX1NIQURJTkcpLCBiZWNhdXNlIHRoZSBzaGFkaW5nIHNlY3Rpb24gcnVucyBpbiBub24tdW5pZm9ybVxuICogY29udHJvbCBmbG93IHdoZXJlIGRlcml2YXRpdmVzIGFyZSBub3QgYWxsb3dlZC5cbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGRldGVjdFJheW1hcmNoaW5nUGJyRmVhdHVyZXMoc2hhZGVyTm9kZUpzb246IFNoYWRlck5vZGVKc29uKSB7XG4gIGNvbnN0IG5vZGVzID0gc2hhZGVyTm9kZUpzb24ubm9kZXMgYXMgQXJyYXk8eyBpZDogc3RyaW5nOyBuYW1lOiBzdHJpbmcgfT4gfCB1bmRlZmluZWQ7XG4gIGNvbnN0IGNvbm5lY3Rpb25zID0gc2hhZGVyTm9kZUpzb24uY29ubmVjdGlvbnMgYXNcbiAgICB8IEFycmF5PHsgZnJvbTogeyBpZDogc3RyaW5nOyBwb3J0TmFtZTogc3RyaW5nIH07IHRvOiB7IGlkOiBzdHJpbmc7IHBvcnROYW1lOiBzdHJpbmcgfSB9PlxuICAgIHwgdW5kZWZpbmVkO1xuICBpZiAobm9kZXMgPT0gbnVsbCB8fCBjb25uZWN0aW9ucyA9PSBudWxsKSB7XG4gICAgcmV0dXJuIHtcbiAgICAgIHVzZU5vcm1hbFRleHR1cmU6IGZhbHNlLFxuICAgICAgaXNPY2NsdXNpb246IGZhbHNlLFxuICAgICAgaXNDbGVhcmNvYXQ6IGZhbHNlLFxuICAgICAgaXNTaGVlbjogZmFsc2UsXG4gICAgICBpc0lyaWRlc2NlbmNlOiBmYWxzZSxcbiAgICAgIGlzQW5pc290cm9weTogZmFsc2UsXG4gICAgICBpc0RpZmZ1c2VUcmFuc21pc3Npb246IGZhbHNlLFxuICAgICAgaXNTcGVjdWxhcjogZmFsc2UsXG4gICAgICBpc1RyYW5zbWlzc2lvbjogZmFsc2UsXG4gICAgICBpc1ZvbHVtZTogZmFsc2UsXG4gICAgICBpc0Rpc3BlcnNpb246IGZhbHNlLFxuICAgIH07XG4gIH1cblxuICBjb25zdCBmaW5kTm9kZSA9IChuYW1lOiBzdHJpbmcpID0+IG5vZGVzLmZpbmQobm9kZSA9PiBub2RlLm5hbWUgPT09IG5hbWUpO1xuICBjb25zdCBpc0Nvbm5lY3RlZFRvID0gKHRhcmdldE5vZGVJZDogc3RyaW5nLCBwb3J0TmFtZTogc3RyaW5nKSA9PlxuICAgIGNvbm5lY3Rpb25zLmZpbmQoY29ubmVjdGlvbiA9PiBjb25uZWN0aW9uLnRvLmlkID09PSB0YXJnZXROb2RlSWQgJiYgY29ubmVjdGlvbi50by5wb3J0TmFtZSA9PT0gcG9ydE5hbWUpO1xuXG4gIGNvbnN0IHBiclNoYWRlck5vZGUgPSBmaW5kTm9kZSgnUGJyU2hhZGVyJyk7XG4gIGNvbnN0IG5vcm1hbFByb3BzTm9kZSA9IGZpbmROb2RlKCdQYnJOb3JtYWxQcm9wcycpO1xuXG4gIGNvbnN0IGlzUHJvcHNDb25uZWN0ZWQgPSAoc291cmNlTmFtZTogc3RyaW5nLCBwb3J0TmFtZTogc3RyaW5nKSA9PiB7XG4gICAgaWYgKHBiclNoYWRlck5vZGUgPT0gbnVsbCkgcmV0dXJuIGZhbHNlO1xuICAgIGNvbnN0IGNvbm5lY3Rpb24gPSBpc0Nvbm5lY3RlZFRvKHBiclNoYWRlck5vZGUuaWQsIHBvcnROYW1lKTtcbiAgICBpZiAoY29ubmVjdGlvbiA9PSBudWxsKSByZXR1cm4gZmFsc2U7XG4gICAgcmV0dXJuIG5vZGVzLmZpbmQobm9kZSA9PiBub2RlLmlkID09PSBjb25uZWN0aW9uLmZyb20uaWQpPy5uYW1lID09PSBzb3VyY2VOYW1lO1xuICB9O1xuXG4gIC8vIEEgbm9ybWFsIHRleHR1cmUgYWZmZWN0cyBzaGFkaW5nIG9ubHkgd2hlbiB0aGUgbm9ybWFsIHByb3BzIG5vZGUgc2FtcGxlcyBhXG4gIC8vIFRleHR1cmUyRCBhbmQgZmVlZHMgdGhlIFBCUiBzaGFkZXIncyBub3JtYWwuXG4gIGNvbnN0IHVzZU5vcm1hbFRleHR1cmUgPSAoKCkgPT4ge1xuICAgIGlmIChwYnJTaGFkZXJOb2RlID09IG51bGwgfHwgbm9ybWFsUHJvcHNOb2RlID09IG51bGwpIHJldHVybiBmYWxzZTtcbiAgICBjb25zdCBub3JtYWxDb25uZWN0aW9uID0gaXNDb25uZWN0ZWRUbyhub3JtYWxQcm9wc05vZGUuaWQsICdub3JtYWxUZXh0dXJlJyk7XG4gICAgaWYgKG5vcm1hbENvbm5lY3Rpb24gPT0gbnVsbCkgcmV0dXJuIGZhbHNlO1xuICAgIGNvbnN0IHNvdXJjZU5vZGUgPSBub2Rlcy5maW5kKG5vZGUgPT4gbm9kZS5pZCA9PT0gbm9ybWFsQ29ubmVjdGlvbi5mcm9tLmlkKTtcbiAgICBpZiAoc291cmNlTm9kZT8ubmFtZSAhPT0gJ1RleHR1cmUyRCcpIHJldHVybiBmYWxzZTtcbiAgICByZXR1cm4gaXNDb25uZWN0ZWRUbyhwYnJTaGFkZXJOb2RlLmlkLCAnbm9ybWFsSW5Xb3JsZCcpPy5mcm9tLmlkID09PSBub3JtYWxQcm9wc05vZGUuaWQ7XG4gIH0pKCk7XG5cbiAgY29uc3QgaXNPY2NsdXNpb24gPSBpc1Byb3BzQ29ubmVjdGVkKCdQYnJPY2NsdXNpb25Qcm9wcycsICdvY2NsdXNpb25Qcm9wcycpO1xuICBjb25zdCBpc0NsZWFyY29hdCA9IGlzUHJvcHNDb25uZWN0ZWQoJ1BickNsZWFyY29hdFByb3BzJywgJ2NsZWFyY29hdFByb3BzJyk7XG4gIGNvbnN0IGlzU2hlZW4gPSBpc1Byb3BzQ29ubmVjdGVkKCdQYnJTaGVlblByb3BzJywgJ3NoZWVuUHJvcHMnKTtcbiAgY29uc3QgaXNJcmlkZXNjZW5jZSA9IGlzUHJvcHNDb25uZWN0ZWQoJ1BicklyaWRlc2NlbmNlUHJvcHMnLCAnaXJpZGVzY2VuY2VQcm9wcycpO1xuICBjb25zdCBpc0FuaXNvdHJvcHkgPSBpc1Byb3BzQ29ubmVjdGVkKCdQYnJBbmlzb3Ryb3B5UHJvcHMnLCAnYW5pc290cm9weVByb3BzJyk7XG4gIGNvbnN0IGlzRGlmZnVzZVRyYW5zbWlzc2lvbiA9IGlzUHJvcHNDb25uZWN0ZWQoJ1BickRpZmZ1c2VUcmFuc21pc3Npb25Qcm9wcycsICdkaWZmdXNlVHJhbnNtaXNzaW9uUHJvcHMnKTtcbiAgY29uc3QgaXNTcGVjdWxhciA9IGlzUHJvcHNDb25uZWN0ZWQoJ1BiclNwZWN1bGFyUHJvcHMnLCAnc3BlY3VsYXJQcm9wcycpO1xuICBjb25zdCBpc1ZvbHVtZSA9IGlzUHJvcHNDb25uZWN0ZWQoJ1BiclZvbHVtZVByb3BzJywgJ3ZvbHVtZVByb3BzJyk7XG4gIC8vIFRyYW5zbWlzc2lvbiBhbmQgZGlzcGVyc2lvbiBhY2NlcHQgYW55IHNjYWxhciBzb3VyY2UgKGEgcHJvcHMgbm9kZSBvciBhIGNvbnN0YW50KSxcbiAgLy8gbWF0Y2hpbmcgdGhlIG1lc2ggbm9kZSBtYXRlcmlhbCBwYXRoIChjcmVhdGVOb2RlQmFzZWRDdXN0b21NYXRlcmlhbCkuXG4gIGNvbnN0IGlzVHJhbnNtaXNzaW9uID0gcGJyU2hhZGVyTm9kZSAhPSBudWxsICYmIGlzQ29ubmVjdGVkVG8ocGJyU2hhZGVyTm9kZS5pZCwgJ3RyYW5zbWlzc2lvbicpICE9IG51bGw7XG4gIGNvbnN0IGlzRGlzcGVyc2lvbiA9IHBiclNoYWRlck5vZGUgIT0gbnVsbCAmJiBpc0Nvbm5lY3RlZFRvKHBiclNoYWRlck5vZGUuaWQsICdkaXNwZXJzaW9uJykgIT0gbnVsbDtcblxuICByZXR1cm4ge1xuICAgIHVzZU5vcm1hbFRleHR1cmUsXG4gICAgaXNPY2NsdXNpb24sXG4gICAgaXNDbGVhcmNvYXQsXG4gICAgaXNTaGVlbixcbiAgICBpc0lyaWRlc2NlbmNlLFxuICAgIGlzQW5pc290cm9weSxcbiAgICBpc0RpZmZ1c2VUcmFuc21pc3Npb24sXG4gICAgaXNTcGVjdWxhcixcbiAgICBpc1RyYW5zbWlzc2lvbixcbiAgICBpc1ZvbHVtZSxcbiAgICBpc0Rpc3BlcnNpb24sXG4gIH07XG59XG5cbi8qKlxuICpcbiAqIENyZWF0ZXMgYSBub2RlLWJhc2VkIHJheW1hcmNoaW5nIGN1c3RvbSBtYXRlcmlhbC5cbiAqIEBwYXJhbSBlbmdpbmVcbiAqIEBwYXJhbSBzaGFkZXJOb2RlSnNvblxuICogQHJldHVybnMgT2JqZWN0IGNvbnRhaW5pbmcgdGhlIG1hdGVyaWFsIGFuZCBzaGFkZXIgbm9kZSBmbGFncywgb3IgbnVsbCBpZiBnZW5lcmF0aW9uIGZhaWxzXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBjcmVhdGVOb2RlQmFzZWRSYXltYXJjaGluZ0N1c3RvbU1hdGVyaWFsKFxuICBlbmdpbmU6IEVuZ2luZSxcbiAgc2hhZGVyTm9kZUpzb246IFNoYWRlck5vZGVKc29uLFxuICBjdXJyZW50TWF0ZXJpYWw/OiBNYXRlcmlhbFxuKTogTm9kZUJhc2VkTWF0ZXJpYWxSZXN1bHQgfCB1bmRlZmluZWQge1xuICBjb25zdCByYXltYXJjaGluZ1NoYWRlclBhcnQgPSBuZXcgUmF5bWFyY2hpbmdTaGFkZXJQYXJ0KCk7XG4gIGNvbnN0IHNoYWRlckNvZGUgPSBTaGFkZXJHcmFwaFJlc29sdmVyLmdlbmVyYXRlU2hhZGVyQ29kZUZyb21Kc29uKGVuZ2luZSwgc2hhZGVyTm9kZUpzb24sIHJheW1hcmNoaW5nU2hhZGVyUGFydCk7XG5cbiAgaWYgKCFzaGFkZXJDb2RlKSB7XG4gICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgfVxuXG4gIGNvbnN0IGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8gPSBhZGRSYXltYXJjaGluZ0NvbXBvbmVudFNlbWFudGljc0luZm8oc2hhZGVyTm9kZUpzb24pO1xuICBhZGRSYXltYXJjaGluZ0FhYmJTZW1hbnRpY0luZm8oYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mbyk7XG5cbiAgLy8gVGhlIHJheW1hcmNoaW5nIHNoYWRlciBzaGFkZXMgaGl0IHBvaW50cyB3aXRoIHRoZSBzaGFyZWQgUEJSIHNoYWRlciBmdW5jdGlvbixcbiAgLy8gc28gdGhlIG1hdGVyaWFsIG5lZWRzIHRoZSBsaWdodGluZy9QQlIgZGVmaW5lcyBhbmQgdGhlIElCTC9QQlIgcGFyYW1ldGVycy5cbiAgYWRkUmF5bWFyY2hpbmdQYnJJYmxTZW1hbnRpY0luZm8oZW5naW5lLCBhZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvKTtcbiAgYWRkUmF5bWFyY2hpbmdQYnJTZW1hbnRpY0luZm8oYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mbyk7XG4gIC8vIFRleHR1cmUyRCBub2RlcyBpbiB0aGUgZ3JhcGggc2FtcGxlIHRoZXNlIG1hdGVyaWFsIHRleHR1cmVzLlxuICBhZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvLnB1c2goLi4uYnVpbGRUZXh0dXJlU2VtYW50aWNJbmZvKGVuZ2luZSwgc2hhZGVyQ29kZS50ZXh0dXJlSW5mb3MpKTtcblxuICBjb25zdCBwYnJGZWF0dXJlcyA9IGRldGVjdFJheW1hcmNoaW5nUGJyRmVhdHVyZXMoc2hhZGVyTm9kZUpzb24pO1xuICBpZiAocGJyRmVhdHVyZXMuaXNTaGVlbikge1xuICAgIC8vIFRoZSBzaGVlbiBlbnZpcm9ubWVudCB0ZXh0dXJlIG11c3QgYmUgc2V0dGFibGUgYnkgdGhlIHBpcGVsaW5lIG9uIHRoZVxuICAgIC8vIGJ1ZmZlci1sZXNzIHJheW1hcmNoaW5nIGRyYXcsIHNvIGl0IGlzIG5vdCBhbiBpbnRlcm5hbCBzZXR0aW5nIGhlcmUuXG4gICAgYWRkUGJyU2hlZW5TZW1hbnRpY0luZm8oZW5naW5lLCBhZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvKTtcbiAgfVxuICBpZiAocGJyRmVhdHVyZXMuaXNUcmFuc21pc3Npb24pIHtcbiAgICAvLyBUaGUgdHJhbnNtaXNzaW9uIHNoYWRpbmcgc2FtcGxlcyB0aGUgcmVzb2x2ZWQgc2NlbmUgY29sb3IsIHdoaWNoIHRoZSBwaXBlbGluZVxuICAgIC8vIGFzc2lnbnMgdG8gdGhlIG1hdGVyaWFsIGJlZm9yZSB0aGUgcmF5bWFyY2hpbmcgZHJhdy4gQSBUZXh0dXJlMkQgbm9kZSB3aXRoIHRoZVxuICAgIC8vIHNhbWUgbmFtZSBhbHJlYWR5IGRlY2xhcmVzIHRoZSBzZW1hbnRpYywgc28gZG8gbm90IGFkZCBhIGR1cGxpY2F0ZS5cbiAgICBpZiAoIWFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8uc29tZShpbmZvID0+IGluZm8uc2VtYW50aWMgPT09ICdiYWNrQnVmZmVyVGV4dHVyZScpKSB7XG4gICAgICBhZGRCYWNrQnVmZmVyVGV4dHVyZVNlbWFudGljSW5mbyhlbmdpbmUsIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8sIFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIpO1xuICAgIH1cbiAgfVxuICBjb25zdCBtYXRlcmlhbCA9IHJldXNlT3JSZWNyZWF0ZUN1c3RvbU1hdGVyaWFsKFxuICAgIGVuZ2luZSxcbiAgICBzaGFkZXJDb2RlLnZlcnRleFNoYWRlcixcbiAgICBzaGFkZXJDb2RlLnBpeGVsU2hhZGVyLFxuICAgIHtcbiAgICAgIGlzTGlnaHRpbmc6IHRydWUsXG4gICAgICBpc1BicjogdHJ1ZSxcbiAgICAgIC8vIFRoZSByYXltYXJjaGluZyBtYXRlcmlhbCByZWNlaXZlcyBzaGFkb3dzIGZyb20gbWVzaCBjYXN0ZXJzLiBGb3J3YXJkUmVuZGVyUGlwZWxpbmVcbiAgICAgIC8vIGZlZWRzIHRoZSBzaGFkb3cgbWFwcy9wYXJhbWV0ZXJzIHRvIGl0IGJlY2F1c2UgaXQgaXMgbm90IGF0dGFjaGVkIHRvIGEgcHJpbWl0aXZlLlxuICAgICAgaXNTaGFkb3c6IHRydWUsXG4gICAgICB1c2VOb3JtYWxUZXh0dXJlOiBwYnJGZWF0dXJlcy51c2VOb3JtYWxUZXh0dXJlLFxuICAgICAgaXNPY2NsdXNpb246IHBickZlYXR1cmVzLmlzT2NjbHVzaW9uLFxuICAgICAgaXNDbGVhcmNvYXQ6IHBickZlYXR1cmVzLmlzQ2xlYXJjb2F0LFxuICAgICAgaXNTaGVlbjogcGJyRmVhdHVyZXMuaXNTaGVlbixcbiAgICAgIGlzSXJpZGVzY2VuY2U6IHBickZlYXR1cmVzLmlzSXJpZGVzY2VuY2UsXG4gICAgICBpc0FuaXNvdHJvcHk6IHBickZlYXR1cmVzLmlzQW5pc290cm9weSxcbiAgICAgIGlzRGlmZnVzZVRyYW5zbWlzc2lvbjogcGJyRmVhdHVyZXMuaXNEaWZmdXNlVHJhbnNtaXNzaW9uLFxuICAgICAgaXNTcGVjdWxhcjogcGJyRmVhdHVyZXMuaXNTcGVjdWxhcixcbiAgICAgIGlzVHJhbnNtaXNzaW9uOiBwYnJGZWF0dXJlcy5pc1RyYW5zbWlzc2lvbixcbiAgICAgIGlzVm9sdW1lOiBwYnJGZWF0dXJlcy5pc1ZvbHVtZSxcbiAgICAgIGlzRGlzcGVyc2lvbjogcGJyRmVhdHVyZXMuaXNEaXNwZXJzaW9uLFxuICAgICAgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mbyxcbiAgICB9LFxuICAgIGN1cnJlbnRNYXRlcmlhbFxuICApO1xuXG4gIC8vIFN0b3JlIHRoZSBzaGFkZXIgbm9kZSBKU09OIGZvciBsYXRlciByZXRyaWV2YWwgKGUuZy4sIGluIGVkaXRvciBvciBleHBvcnQpXG4gIG1hdGVyaWFsLnNoYWRlck5vZGVKc29uID0gc2hhZGVyTm9kZUpzb247XG5cbiAgcmV0dXJuIHtcbiAgICBtYXRlcmlhbCxcbiAgICBoYXNQYnJTaGFkZXJOb2RlOiBmYWxzZSxcbiAgICBoYXNDbGFzc2ljU2hhZGVyTm9kZTogZmFsc2UsXG4gIH07XG59XG5cbi8qKlxuICogU2hhZG93IGNhc3RlciBtYXRlcmlhbHMgYnVpbHQgZnJvbSBhIG1lcmdlZCByYXltYXJjaGluZyBncmFwaC5cbiAqXG4gKiBgcmVndWxhcmAgd3JpdGVzIHRoZSBsaW5lYXIgZGVwdGggbW9tZW50cyBvZiBzcG90IC8gZGlyZWN0aW9uYWwgc2hhZG93IG1hcHMsIHdoaWxlXG4gKiB0aGUgcGFyYWJvbG9pZCB2YXJpYW50cyB3cml0ZSB0aGUgZnJvbnQgKHIsZykgYW5kIGJhY2sgKGIsYSkgaGVtaXNwaGVyZXMgb2YgdGhlXG4gKiBwb2ludCBsaWdodCBzaGFkb3cgbWFwcy5cbiAqL1xuZXhwb3J0IHR5cGUgUmF5bWFyY2hpbmdTaGFkb3dNYXRlcmlhbHMgPSB7XG4gIHJlZ3VsYXI/OiBNYXRlcmlhbDtcbiAgcGFyYWJvbG9pZEZyb250PzogTWF0ZXJpYWw7XG4gIHBhcmFib2xvaWRCYWNrPzogTWF0ZXJpYWw7XG59O1xuXG4vKipcbiAqIENyZWF0ZXMgdGhlIHNoYWRvdyBjYXN0ZXIgbWF0ZXJpYWxzIHRoYXQgcmVuZGVyIHRoZSBtZXJnZWQgU0RGIGdyYXBoIGludG8gdGhlXG4gKiBzaGFkb3cgbWFwcy5cbiAqXG4gKiBUaGUgc2hhZGVyIHBhcnQgaXMgYSBSYXltYXJjaGluZ1NoYWRvd1NoYWRlclBhcnQsIHNvIHRoZSBkaXN0YW5jZSBmdW5jdGlvbiBgbWFwKClgXG4gKiBpcyB0aGUgc2FtZSBhcyBpbiB0aGUgdmlzaWJsZSByYXltYXJjaGluZyBtYXRlcmlhbCB3aGlsZSB0aGUgZnJhZ21lbnQgbWFpbiB3cml0ZXNcbiAqIHRoZSB2YXJpYW5jZSBzaGFkb3cgbWFwIG1vbWVudHMgYW5kIHRoZSBmcmFnbWVudCBkZXB0aC4gVGhlIHJlY2VpdmVyIG1hdGVyaWFsIGlzIG5vdFxuICogcGFzc2VkIGFzIGBjdXJyZW50TWF0ZXJpYWxgOiBvbmx5IHRoZSBwcmV2aW91cyBzaGFkb3cgbWF0ZXJpYWxzIGFyZSByZXVzZWQuXG4gKlxuICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAqIEBwYXJhbSBzaGFkZXJOb2RlSnNvbiAtIFRoZSBtZXJnZWQgcmF5bWFyY2hpbmcgZ3JhcGggKGNhc3RTaGFkb3dPbmx5KVxuICogQHBhcmFtIGN1cnJlbnRNYXRlcmlhbHMgLSBTaGFkb3cgbWF0ZXJpYWxzIG9mIHRoZSBwcmV2aW91cyBidWlsZCwgcmV1c2VkIHdoZW4gcG9zc2libGVcbiAqIEByZXR1cm5zIFRoZSB0aHJlZSBzaGFkb3cgbWF0ZXJpYWxzLCBvciB1bmRlZmluZWQgd2hlbiBjb2RlIGdlbmVyYXRpb24gZmFpbHNcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGNyZWF0ZU5vZGVCYXNlZFJheW1hcmNoaW5nU2hhZG93TWF0ZXJpYWxzKFxuICBlbmdpbmU6IEVuZ2luZSxcbiAgc2hhZGVyTm9kZUpzb246IFNoYWRlck5vZGVKc29uLFxuICBjdXJyZW50TWF0ZXJpYWxzPzogUmF5bWFyY2hpbmdTaGFkb3dNYXRlcmlhbHNcbik6IFJheW1hcmNoaW5nU2hhZG93TWF0ZXJpYWxzIHwgdW5kZWZpbmVkIHtcbiAgY29uc3QgcmVndWxhciA9IGNyZWF0ZU5vZGVCYXNlZFJheW1hcmNoaW5nU2hhZG93TWF0ZXJpYWwoXG4gICAgZW5naW5lLFxuICAgIHNoYWRlck5vZGVKc29uLFxuICAgICdyZWd1bGFyJyxcbiAgICBjdXJyZW50TWF0ZXJpYWxzPy5yZWd1bGFyXG4gICk7XG4gIGNvbnN0IHBhcmFib2xvaWRGcm9udCA9IGNyZWF0ZU5vZGVCYXNlZFJheW1hcmNoaW5nU2hhZG93TWF0ZXJpYWwoXG4gICAgZW5naW5lLFxuICAgIHNoYWRlck5vZGVKc29uLFxuICAgICdwYXJhYm9sb2lkRnJvbnQnLFxuICAgIGN1cnJlbnRNYXRlcmlhbHM/LnBhcmFib2xvaWRGcm9udFxuICApO1xuICBjb25zdCBwYXJhYm9sb2lkQmFjayA9IGNyZWF0ZU5vZGVCYXNlZFJheW1hcmNoaW5nU2hhZG93TWF0ZXJpYWwoXG4gICAgZW5naW5lLFxuICAgIHNoYWRlck5vZGVKc29uLFxuICAgICdwYXJhYm9sb2lkQmFjaycsXG4gICAgY3VycmVudE1hdGVyaWFscz8ucGFyYWJvbG9pZEJhY2tcbiAgKTtcbiAgaWYgKHJlZ3VsYXIgPT0gbnVsbCB8fCBwYXJhYm9sb2lkRnJvbnQgPT0gbnVsbCB8fCBwYXJhYm9sb2lkQmFjayA9PSBudWxsKSB7XG4gICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgfVxuICByZXR1cm4geyByZWd1bGFyLCBwYXJhYm9sb2lkRnJvbnQsIHBhcmFib2xvaWRCYWNrIH07XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBjcmVhdGVOb2RlQmFzZWRSYXltYXJjaGluZ1NoYWRvd01hdGVyaWFsKFxuICBlbmdpbmU6IEVuZ2luZSxcbiAgc2hhZGVyTm9kZUpzb246IFNoYWRlck5vZGVKc29uLFxuICBraW5kOiBSYXltYXJjaGluZ1NoYWRvd1NoYWRlclBhcnRLaW5kLFxuICBjdXJyZW50TWF0ZXJpYWw/OiBNYXRlcmlhbFxuKTogTWF0ZXJpYWwgfCB1bmRlZmluZWQge1xuICBjb25zdCBzaGFkZXJQYXJ0ID0gbmV3IFJheW1hcmNoaW5nU2hhZG93U2hhZGVyUGFydChraW5kKTtcbiAgY29uc3Qgc2hhZGVyQ29kZSA9IFNoYWRlckdyYXBoUmVzb2x2ZXIuZ2VuZXJhdGVTaGFkZXJDb2RlRnJvbUpzb24oZW5naW5lLCBzaGFkZXJOb2RlSnNvbiwgc2hhZGVyUGFydCwgW1xuICAgICdvdXREaXN0YW5jZScsXG4gICAgJ291dFVuaW9uJyxcbiAgXSk7XG4gIGlmICghc2hhZGVyQ29kZSkge1xuICAgIHJldHVybiB1bmRlZmluZWQ7XG4gIH1cblxuICBjb25zdCBhZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvID0gYWRkUmF5bWFyY2hpbmdDb21wb25lbnRTZW1hbnRpY3NJbmZvKHNoYWRlck5vZGVKc29uKTtcbiAgYWRkUmF5bWFyY2hpbmdBYWJiU2VtYW50aWNJbmZvKGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8pO1xuICAvLyBUZXh0dXJlMkQgbm9kZXMgaW4gdGhlIGRpc3RhbmNlIGZ1bmN0aW9uIHNhbXBsZSB0aGVzZSBtYXRlcmlhbCB0ZXh0dXJlcy5cbiAgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mby5wdXNoKC4uLmJ1aWxkVGV4dHVyZVNlbWFudGljSW5mbyhlbmdpbmUsIHNoYWRlckNvZGUudGV4dHVyZUluZm9zKSk7XG4gIGlmIChraW5kICE9PSAncmVndWxhcicpIHtcbiAgICAvLyBQb2ludCBsaWdodCBwYXJhYm9sb2lkIHBhc3NlczogdGhlIGxpZ2h0IGluZGV4IGFuZCB0aGUgcGVyLXNsb3QgZmFyIHBsYW5lIGFyZVxuICAgIC8vIHNldCBieSB0aGUgcGlwZWxpbmUgd2hlbiB0aGUgcGVyLXNsb3QgbWF0ZXJpYWwgaXMgY3JlYXRlZCAvIHVwZGF0ZWQuXG4gICAgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mby5wdXNoKHtcbiAgICAgIHNlbWFudGljOiAnbGlnaHRJbmRleCcsXG4gICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkludCxcbiAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlNjYWxhcixcbiAgICAgIHN0YWdlOiBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyLFxuICAgICAgaXNIaWRkZW5JbkVkaXRvcjogdHJ1ZSxcbiAgICAgIGluaXRpYWxWYWx1ZTogU2NhbGFyLmZyb21Db3B5TnVtYmVyKDApLFxuICAgICAgbWluOiAwLFxuICAgICAgbWF4OiAxMDIzLFxuICAgICAgdmFsdWVTdGVwOiAxLFxuICAgIH0pO1xuICAgIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8ucHVzaCh7XG4gICAgICBzZW1hbnRpYzogJ3NoYWRvd0ZhclBsYW5lJyxcbiAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIsXG4gICAgICBzdGFnZTogU2hhZGVyVHlwZS5QaXhlbFNoYWRlcixcbiAgICAgIGlzSGlkZGVuSW5FZGl0b3I6IHRydWUsXG4gICAgICBpbml0aWFsVmFsdWU6IFNjYWxhci5mcm9tQ29weU51bWJlcigxMDAwKSxcbiAgICAgIG1pbjogMCxcbiAgICAgIG1heDogMTAwMDAsXG4gICAgICB2YWx1ZVN0ZXA6IDEsXG4gICAgfSk7XG4gIH1cblxuICBjb25zdCBtYXRlcmlhbCA9IHJldXNlT3JSZWNyZWF0ZUN1c3RvbU1hdGVyaWFsKFxuICAgIGVuZ2luZSxcbiAgICBzaGFkZXJDb2RlLnZlcnRleFNoYWRlcixcbiAgICBzaGFkZXJDb2RlLnBpeGVsU2hhZGVyLFxuICAgIHtcbiAgICAgIGlzTGlnaHRpbmc6IGZhbHNlLFxuICAgICAgaXNQYnI6IGZhbHNlLFxuICAgICAgaXNTaGFkb3c6IGZhbHNlLFxuICAgICAgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mbyxcbiAgICB9LFxuICAgIGN1cnJlbnRNYXRlcmlhbFxuICApO1xuXG4gIGlmIChraW5kID09PSAncGFyYWJvbG9pZEZyb250Jykge1xuICAgIG1hdGVyaWFsLnJlbmRlclN0YXRlLmNvbG9yV3JpdGVNYXNrID0gW3RydWUsIHRydWUsIGZhbHNlLCBmYWxzZV07XG4gIH0gZWxzZSBpZiAoa2luZCA9PT0gJ3BhcmFib2xvaWRCYWNrJykge1xuICAgIG1hdGVyaWFsLnJlbmRlclN0YXRlLmNvbG9yV3JpdGVNYXNrID0gW2ZhbHNlLCBmYWxzZSwgdHJ1ZSwgdHJ1ZV07XG4gIH0gZWxzZSB7XG4gICAgLy8gVGhlIHJlZ3VsYXIgc2hhZG93IHRhcmdldCBpcyBSRzE2RiAobW9tZW50cyBNMSBhbmQgTTIpLlxuICAgIG1hdGVyaWFsLnJlbmRlclN0YXRlLmNvbG9yV3JpdGVNYXNrID0gW3RydWUsIHRydWUsIGZhbHNlLCBmYWxzZV07XG4gIH1cblxuICBtYXRlcmlhbC5zaGFkZXJOb2RlSnNvbiA9IHNoYWRlck5vZGVKc29uO1xuXG4gIHJldHVybiBtYXRlcmlhbDtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGNvbGxlY3RScm5Kc29uKFxuICBlbmdpbmU6IEVuZ2luZSxcbiAgeyBjYXN0U2hhZG93T25seSA9IGZhbHNlIH06IHsgY2FzdFNoYWRvd09ubHk/OiBib29sZWFuIH0gPSB7fVxuKTogTm9kZUpTT04ge1xuICBjb25zdCBjb2xsZWN0ZWRScm5Kc29uOiBOb2RlSlNPTiA9IHtcbiAgICBub2RlczogW10sXG4gICAgY29ubmVjdGlvbnM6IFtdLFxuICB9O1xuXG4gIGNvbnN0IHJheW1hcmNoaW5nQ29tcG9uZW50cyA9IGVuZ2luZS5jb21wb25lbnRSZXBvc2l0b3J5LmdldENvbXBvbmVudHNXaXRoVElEKFxuICAgIFdlbGxLbm93bkNvbXBvbmVudFRJRHMuUmF5bWFyY2hpbmdDb21wb25lbnRUSURcbiAgKTtcbiAgZm9yIChjb25zdCBjb21wb25lbnQgb2YgcmF5bWFyY2hpbmdDb21wb25lbnRzKSB7XG4gICAgY29uc3QgcmF5bWFyY2hpbmdDb21wb25lbnQgPSBjb21wb25lbnQgYXMgUmF5bWFyY2hpbmdDb21wb25lbnQ7XG4gICAgaWYgKGNhc3RTaGFkb3dPbmx5ICYmICFyYXltYXJjaGluZ0NvbXBvbmVudC5jYXN0U2hhZG93KSB7XG4gICAgICAvLyBBIG5vbi1jYXN0aW5nIFNERiBtdXN0IGJlIGFic2VudCBmcm9tIHRoZSBzaGFkb3cgZ3JhcGg6IGluY2x1ZGluZyBpdCBpbiB0aGVcbiAgICAgIC8vIHVuaW9uIHdvdWxkIGxldCBpdCBvY2NsdWRlIGNhc3RpbmcgU0RGcyBiZWhpbmQgaXQuXG4gICAgICBjb250aW51ZTtcbiAgICB9XG4gICAgY29uc3QgcnJuSnNvbiA9IHJheW1hcmNoaW5nQ29tcG9uZW50LnJybkpzb247XG5cbiAgICAvLyBQcmVmaXggbm9kZSBpZHMgd2l0aCB0aGUgY29tcG9uZW50IFNJRCB0byBhdm9pZCBjb2xsaXNpb25zIGFuZCB0byBrZWVwIHRoZVxuICAgIC8vIG9iamVjdCBpZCAodXNlZCBieSB0aGUgcGVyLWNvbXBvbmVudCBzaGFkaW5nIGRpc3BhdGNoKSBzdGFibGUgd2hlbiBvdGhlclxuICAgIC8vIGNvbXBvbmVudHMgYXJlIGFkZGVkIG9yIHJlbW92ZWQuXG4gICAgY29uc3QgcHJlZml4ID0gYGNvbXAke3JheW1hcmNoaW5nQ29tcG9uZW50LmNvbXBvbmVudFNJRH1fYDtcblxuICAgIC8vIENsb25lIGFuZCB1cGRhdGUgbm9kZSBpZHMgd2l0aCBwcmVmaXhcbiAgICBjb25zdCBwcmVmaXhlZE5vZGVzID0gcnJuSnNvbi5ub2Rlcy5tYXAobm9kZSA9PiB7XG4gICAgICBjb25zdCBuZXdOb2RlID0geyAuLi5ub2RlLCBpZDogYCR7cHJlZml4fSR7bm9kZS5pZH1gIH07XG5cbiAgICAgIC8vIFVwZGF0ZSBpbnB1dCBpZHNcbiAgICAgIGlmIChub2RlLmlucHV0cykge1xuICAgICAgICBuZXdOb2RlLmlucHV0cyA9IHt9O1xuICAgICAgICBmb3IgKGNvbnN0IFtrZXksIGlucHV0XSBvZiBPYmplY3QuZW50cmllcyhub2RlLmlucHV0cykpIHtcbiAgICAgICAgICBuZXdOb2RlLmlucHV0c1trZXldID0geyAuLi5pbnB1dCwgaWQ6IGAke3ByZWZpeH0ke2lucHV0LmlkfWAgfTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICAvLyBVcGRhdGUgb3V0cHV0IGlkc1xuICAgICAgaWYgKG5vZGUub3V0cHV0cykge1xuICAgICAgICBuZXdOb2RlLm91dHB1dHMgPSB7fTtcbiAgICAgICAgZm9yIChjb25zdCBba2V5LCBvdXRwdXRdIG9mIE9iamVjdC5lbnRyaWVzKG5vZGUub3V0cHV0cykpIHtcbiAgICAgICAgICBuZXdOb2RlLm91dHB1dHNba2V5XSA9IHsgLi4ub3V0cHV0LCBpZDogYCR7cHJlZml4fSR7b3V0cHV0LmlkfWAgfTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICByZXR1cm4gbmV3Tm9kZTtcbiAgICB9KTtcblxuICAgIC8vIFVuaWZvcm0gbm9kZXMgYXJlIHBlciBjb21wb25lbnQ6IHBvc3RmaXggdGhlaXIgbmFtZSB3aXRoIHRoZSBjb21wb25lbnQgU0lEIHNvXG4gICAgLy8gY29tcG9uZW50cyB0aGF0IHNoYXJlIHRoZSBzYW1lIGdyYXBoIGNhbiBjYXJyeSBkaWZmZXJlbnQgdmFsdWVzLiBUaGUgbWVyZ2VkXG4gICAgLy8gbWF0ZXJpYWwgdGhlbiBoYXMgb25lIHVuaWZvcm0gcGVyIGNvbXBvbmVudCAoZm9yIGV4YW1wbGUgXCJyb3VnaG5lc3NfMFwiKS5cbiAgICBjb25zdCB1bmlmb3JtTm9kZU5hbWVzID0gbmV3IFNldChbXG4gICAgICAnVW5pZm9ybVNjYWxhckZsb2F0JyxcbiAgICAgICdVbmlmb3JtVmVjdG9yMkZsb2F0JyxcbiAgICAgICdVbmlmb3JtVmVjdG9yM0Zsb2F0JyxcbiAgICAgICdVbmlmb3JtVmVjdG9yNEZsb2F0JyxcbiAgICBdKTtcbiAgICBmb3IgKGNvbnN0IG5vZGUgb2YgcHJlZml4ZWROb2Rlcykge1xuICAgICAgaWYgKHVuaWZvcm1Ob2RlTmFtZXMuaGFzKG5vZGUubmFtZSkpIHtcbiAgICAgICAgY29uc3QgbmFtZSA9IG5vZGUuY29udHJvbHM/Lm5hbWU/LnZhbHVlO1xuICAgICAgICBpZiAodHlwZW9mIG5hbWUgPT09ICdzdHJpbmcnICYmIG5hbWUubGVuZ3RoID4gMCkge1xuICAgICAgICAgIG5vZGUuY29udHJvbHMgPSB7XG4gICAgICAgICAgICAuLi4obm9kZS5jb250cm9scyA/PyB7fSksXG4gICAgICAgICAgICBuYW1lOiB7IHZhbHVlOiBgJHtuYW1lfV8ke3JheW1hcmNoaW5nQ29tcG9uZW50LmNvbXBvbmVudFNJRH1gIH0sXG4gICAgICAgICAgfTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cblxuICAgIC8vIENsb25lIGFuZCB1cGRhdGUgY29ubmVjdGlvbiBpZHMgd2l0aCBwcmVmaXhcbiAgICBjb25zdCBwcmVmaXhlZENvbm5lY3Rpb25zID0gcnJuSnNvbi5jb25uZWN0aW9ucy5tYXAoY29ubiA9PiAoe1xuICAgICAgLi4uY29ubixcbiAgICAgIGlkOiBgJHtwcmVmaXh9JHtjb25uLmlkfWAsXG4gICAgICBmcm9tOiB7IC4uLmNvbm4uZnJvbSwgaWQ6IGAke3ByZWZpeH0ke2Nvbm4uZnJvbS5pZH1gIH0sXG4gICAgICB0bzogeyAuLi5jb25uLnRvLCBpZDogYCR7cHJlZml4fSR7Y29ubi50by5pZH1gIH0sXG4gICAgfSkpO1xuXG4gICAgLy8gUmVjb3JkIHdoaWNoIGNvbXBvbmVudCB3YXMgaGl0OiBhZGQgYW4gb2JqZWN0IGlkIG5vZGUgYW5kIGZlZWQgaXQgdG8gZXZlcnlcbiAgICAvLyBPdXRVbmlvbiBvZiB0aGUgY29tcG9uZW50LiBVbmlvbnMgdGhhdCBhbHJlYWR5IGhhdmUgYW4gb2JqZWN0SWQgY29ubmVjdGlvblxuICAgIC8vIGtlZXAgdGhlIGdyYXBoIHRoZSB1c2VyIGF1dGhvcmVkLlxuICAgIGNvbnN0IG9iamVjdElkTm9kZUlkID0gYCR7cHJlZml4fV9fcmF5bWFyY2hPYmplY3RJZGA7XG4gICAgY29uc3Qgb2JqZWN0SWRPdXRwdXRJZCA9IGAke3ByZWZpeH1fX3JheW1hcmNoT2JqZWN0SWRPdXRgO1xuICAgIGNvbnN0IHRlcm1pbmFsc1dpdGhvdXRPYmplY3RJZCA9IHByZWZpeGVkTm9kZXMuZmlsdGVyKFxuICAgICAgbm9kZSA9PlxuICAgICAgICAobm9kZS5uYW1lID09PSAnT3V0VW5pb24nIHx8IG5vZGUubmFtZSA9PT0gJ091dERpc3RhbmNlJykgJiZcbiAgICAgICAgIXByZWZpeGVkQ29ubmVjdGlvbnMuc29tZShjb25uZWN0aW9uID0+IGNvbm5lY3Rpb24udG8uaWQgPT09IG5vZGUuaWQgJiYgY29ubmVjdGlvbi50by5wb3J0TmFtZSA9PT0gJ29iamVjdElkJylcbiAgICApO1xuICAgIGlmICh0ZXJtaW5hbHNXaXRob3V0T2JqZWN0SWQubGVuZ3RoID4gMCkge1xuICAgICAgcHJlZml4ZWROb2Rlcy5wdXNoKHtcbiAgICAgICAgaWQ6IG9iamVjdElkTm9kZUlkLFxuICAgICAgICBuYW1lOiAnUmF5bWFyY2hPYmplY3RJZFVuaWZvcm0nLFxuICAgICAgICBvdXRwdXRzOiB7XG4gICAgICAgICAgb3V0MTogeyBpZDogb2JqZWN0SWRPdXRwdXRJZCwgbGFiZWw6ICdPdXQgT2JqZWN0IElkJywgc29ja2V0OiB7IG5hbWU6ICdTY2FsYXI8ZmxvYXQ+JyB9IH0sXG4gICAgICAgIH0sXG4gICAgICAgIGlucHV0czoge30sXG4gICAgICAgIGNvbnRyb2xzOiB7IG5hbWU6IHsgdmFsdWU6IGByYXltYXJjaE9iamVjdElkXyR7cmF5bWFyY2hpbmdDb21wb25lbnQuY29tcG9uZW50U0lEfWAgfSB9LFxuICAgICAgICBwb3NpdGlvbjogeyB4OiAwLCB5OiAwIH0sXG4gICAgICB9KTtcbiAgICAgIGZvciAoY29uc3QgdGVybWluYWwgb2YgdGVybWluYWxzV2l0aG91dE9iamVjdElkKSB7XG4gICAgICAgIHByZWZpeGVkQ29ubmVjdGlvbnMucHVzaCh7XG4gICAgICAgICAgaWQ6IGAke3ByZWZpeH1fX3JheW1hcmNoT2JqZWN0SWRfJHt0ZXJtaW5hbC5pZH1gLFxuICAgICAgICAgIGZyb206IHsgaWQ6IG9iamVjdElkTm9kZUlkLCBwb3J0TmFtZTogJ291dDEnIH0sXG4gICAgICAgICAgdG86IHsgaWQ6IHRlcm1pbmFsLmlkLCBwb3J0TmFtZTogJ29iamVjdElkJyB9LFxuICAgICAgICB9KTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBDb252ZXJ0IGVhY2ggY29tcG9uZW50J3MgbG9jYWwtc3BhY2UgZGlzdGFuY2UgaW50byBhIGNvbnNlcnZhdGl2ZSB3b3JsZC1zcGFjZVxuICAgIC8vIGRpc3RhbmNlLiBUaGUgU0RGIGdyYXBoIGlzIGV2YWx1YXRlZCBpbiB0aGUgc3BhY2UgcHJvZHVjZWQgYnkgU2RBcHBseVdvcmxkTWF0cml4XG4gICAgLy8gKHRoZSBjb21wb25lbnQncyBsb2NhbCBzcGFjZSksIHNvIHNjYWxpbmcgYW4gZW50aXR5IGJlbG93IDEgbWFrZXMgdGhlIGdyYXBoJ3NcbiAgICAvLyBkaXN0YW5jZSBsYXJnZXIgdGhhbiB0aGUgcmVhbCB3b3JsZCBkaXN0YW5jZSBhbmQgc3BoZXJlIHRyYWNpbmcgb3ZlcnNob290cyB0aGVcbiAgICAvLyBzdXJmYWNlIChwYXJ0cyBvZiB0aGUgc2hhcGUgZGlzYXBwZWFyLCBjYW1lcmEtZGVwZW5kZW50KS4gVGhlIHRlcm1pbmFsIG5vZGVzXG4gICAgLy8gcmVhZCB0aGUgYWxyZWFkeSBkZWNsYXJlZCBwZXItY29tcG9uZW50IHdvcmxkIG1hdHJpeCB1bmlmb3JtIGFuZCBtdWx0aXBseSB0aGVcbiAgICAvLyBkaXN0YW5jZSBieSB0aGUgc21hbGxlc3QgYXhpcyBzY2FsZSwgd2hpY2ggaXMgYSB2YWxpZCB3b3JsZC1zcGFjZSBzdGVwIGJvdW5kLlxuICAgIGNvbnN0IHdvcmxkTWF0cml4VW5pZm9ybU5hbWVzOiBzdHJpbmdbXSA9IFtdO1xuICAgIGZvciAoY29uc3Qgbm9kZSBvZiBwcmVmaXhlZE5vZGVzKSB7XG4gICAgICBpZiAobm9kZS5uYW1lID09PSAnU2RBcHBseVdvcmxkTWF0cml4Jykge1xuICAgICAgICBjb25zdCBuYW1lID0gbm9kZS5jb250cm9scz8ubmFtZT8udmFsdWU7XG4gICAgICAgIGlmICh0eXBlb2YgbmFtZSA9PT0gJ3N0cmluZycgJiYgbmFtZS5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgd29ybGRNYXRyaXhVbmlmb3JtTmFtZXMucHVzaChuYW1lKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgICBpZiAod29ybGRNYXRyaXhVbmlmb3JtTmFtZXMubGVuZ3RoID4gMCkge1xuICAgICAgZm9yIChjb25zdCBub2RlIG9mIHByZWZpeGVkTm9kZXMpIHtcbiAgICAgICAgaWYgKG5vZGUubmFtZSAhPT0gJ091dFVuaW9uJyAmJiBub2RlLm5hbWUgIT09ICdPdXREaXN0YW5jZScpIHtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgICBub2RlLmNvbnRyb2xzID0ge1xuICAgICAgICAgIC4uLihub2RlLmNvbnRyb2xzID8/IHt9KSxcbiAgICAgICAgICBkaXN0YW5jZUNvcnJlY3Rpb25NYXRyaWNlczogeyB2YWx1ZTogWy4uLndvcmxkTWF0cml4VW5pZm9ybU5hbWVzXSB9LFxuICAgICAgICB9O1xuICAgICAgfVxuICAgIH1cblxuICAgIGNvbGxlY3RlZFJybkpzb24ubm9kZXMucHVzaCguLi5wcmVmaXhlZE5vZGVzKTtcbiAgICBjb2xsZWN0ZWRScm5Kc29uLmNvbm5lY3Rpb25zLnB1c2goLi4ucHJlZml4ZWRDb25uZWN0aW9ucyk7XG4gIH1cblxuICByZXR1cm4gY29sbGVjdGVkUnJuSnNvbjtcbn1cblxuLyoqXG4gKiBTZW1hbnRpYyBuYW1lIG9mIHRoZSBjb21wb25lbnQgd29ybGQgbWF0cml4IGluc2lkZSBhIHBlci1jb21wb25lbnQgcmF5bWFyY2hpbmdcbiAqIG1hdGVyaWFsLiBFdmVyeSBgU2RBcHBseVdvcmxkTWF0cml4YCBub2RlIG9mIHRoZSBjb21wb25lbnQgaXMgbm9ybWFsaXplZCB0byB0aGlzXG4gKiBuYW1lIHdoZW4gaXRzIG1hdGVyaWFsIGlzIGJ1aWx0LCBzbyB0aGUgcGlwZWxpbmUgc2V0cyBvbmUgdW5pZm9ybSBwZXIgbWF0ZXJpYWwuXG4gKi9cbmV4cG9ydCBjb25zdCBSQVlNQVJDSElOR19DT01QT05FTlRfV09STERfTUFUUklYX1NFTUFOVElDID0gJ3JheW1hcmNoaW5nV29ybGRNYXRyaXgnO1xuXG4vKipcbiAqIEJ1aWxkcyB0aGUgc2hhZGVyIGdyYXBoIEpTT04gb2Ygb25lIHJheW1hcmNoaW5nIGNvbXBvbmVudCBmb3IgaXRzIG93biBtYXRlcmlhbC5cbiAqXG4gKiBVbmxpa2Uge0BsaW5rIGNvbGxlY3RScm5Kc29ufSwgdGhlIGdyYXBoIGlzIG5vdCBtZXJnZWQgd2l0aCBvdGhlciBjb21wb25lbnRzOlxuICogbm9kZSBpZHMgYW5kIHVuaWZvcm0gbmFtZXMgc3RheSBhcyBhdXRob3JlZC4gYFNkQXBwbHlXb3JsZE1hdHJpeGAgdW5pZm9ybXMgYXJlXG4gKiBub3JtYWxpemVkIHRvIHtAbGluayBSQVlNQVJDSElOR19DT01QT05FTlRfV09STERfTUFUUklYX1NFTUFOVElDfSwgYW5kIHRoZVxuICogZGlzdGFuY2UgdGVybWluYWxzIGFyZSBzdGFtcGVkIHdpdGggdGhhdCBzZW1hbnRpYyBzbyBhIHNjYWxlZCBlbnRpdHkgY29udmVydHMgaXRzXG4gKiBsb2NhbCBkaXN0YW5jZXMgdG8gd29ybGQtc3BhY2UgcmF5IG1hcmNoaW5nIHN0ZXBzLlxuICpcbiAqIEBwYXJhbSBjb21wb25lbnQgLSBUaGUgY29tcG9uZW50IHdob3NlIGdyYXBoIGlzIHByZXBhcmVkXG4gKiBAcmV0dXJucyBBIGNsb25lZCBncmFwaCBKU09OIGZvciB7QGxpbmsgY3JlYXRlTm9kZUJhc2VkUmF5bWFyY2hpbmdDdXN0b21NYXRlcmlhbH1cbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGNyZWF0ZVJheW1hcmNoaW5nQ29tcG9uZW50U2hhZGVySnNvbihjb21wb25lbnQ6IFJheW1hcmNoaW5nQ29tcG9uZW50KTogTm9kZUpTT04ge1xuICBjb25zdCBqc29uID0gSlNPTi5wYXJzZShKU09OLnN0cmluZ2lmeShjb21wb25lbnQucnJuSnNvbikpIGFzIE5vZGVKU09OO1xuICBsZXQgdXNlc1dvcmxkTWF0cml4ID0gZmFsc2U7XG4gIGZvciAoY29uc3Qgbm9kZSBvZiBqc29uLm5vZGVzKSB7XG4gICAgaWYgKG5vZGUubmFtZSA9PT0gJ1NkQXBwbHlXb3JsZE1hdHJpeCcpIHtcbiAgICAgIG5vZGUuY29udHJvbHMgPSB7XG4gICAgICAgIC4uLihub2RlLmNvbnRyb2xzID8/IHt9KSxcbiAgICAgICAgbmFtZTogeyB2YWx1ZTogUkFZTUFSQ0hJTkdfQ09NUE9ORU5UX1dPUkxEX01BVFJJWF9TRU1BTlRJQyB9LFxuICAgICAgfTtcbiAgICAgIHVzZXNXb3JsZE1hdHJpeCA9IHRydWU7XG4gICAgfVxuICB9XG4gIGlmICh1c2VzV29ybGRNYXRyaXgpIHtcbiAgICBmb3IgKGNvbnN0IG5vZGUgb2YganNvbi5ub2Rlcykge1xuICAgICAgaWYgKG5vZGUubmFtZSA9PT0gJ091dFVuaW9uJyB8fCBub2RlLm5hbWUgPT09ICdPdXREaXN0YW5jZScpIHtcbiAgICAgICAgbm9kZS5jb250cm9scyA9IHtcbiAgICAgICAgICAuLi4obm9kZS5jb250cm9scyA/PyB7fSksXG4gICAgICAgICAgZGlzdGFuY2VDb3JyZWN0aW9uTWF0cmljZXM6IHsgdmFsdWU6IFtSQVlNQVJDSElOR19DT01QT05FTlRfV09STERfTUFUUklYX1NFTUFOVElDXSB9LFxuICAgICAgICB9O1xuICAgICAgfVxuICAgIH1cbiAgfVxuICByZXR1cm4ganNvbjtcbn1cblxuLyoqXG4gKiBDcmVhdGVzIHRoZSByYXltYXJjaGluZyBtYXRlcmlhbCBvZiBhIHNpbmdsZSBSYXltYXJjaGluZ0NvbXBvbmVudC5cbiAqXG4gKiBFYWNoIGNvbXBvbmVudCBvd25zIGEgbWF0ZXJpYWwgYW5kIGEgYnVmZmVyLWxlc3MgZnVsbC1zY3JlZW4gcGFzcyAoc2VlXG4gKiBgRm9yd2FyZFJlbmRlclBpcGVsaW5lLnNldFJheW1hcmNoaW5nQ29tcG9uZW50TWF0ZXJpYWxgKSwgc28gaXRzIHVuaWZvcm1zIGFuZFxuICogdGV4dHVyZXMgYXJlIGluZGVwZW5kZW50OiBuYW1lcyBhcmUgbm90IHBvc3RmaXhlZCwgYW5kIHRoZSB0ZXh0dXJlLXNsb3QgbGltaXRcbiAqIGFwcGxpZXMgdG8gdGhlIGNvbXBvbmVudCdzIG93biBncmFwaCBpbnN0ZWFkIG9mIHRoZSBtZXJnZWQgZ3JhcGggb2YgZXZlcnlcbiAqIGNvbXBvbmVudC5cbiAqXG4gKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZVxuICogQHBhcmFtIGNvbXBvbmVudCAtIFRoZSBjb21wb25lbnQgdGhhdCBvd25zIHRoZSBtYXRlcmlhbFxuICogQHBhcmFtIGN1cnJlbnRNYXRlcmlhbCAtIEFuIGV4aXN0aW5nIG1hdGVyaWFsIG9mIHRoZSBzYW1lIGNvbXBvbmVudCB0aGF0IGNhbiBiZSByZXVzZWRcbiAqIEByZXR1cm5zIFRoZSBtYXRlcmlhbCBhbmQgZmVhdHVyZSBmbGFncywgb3IgdW5kZWZpbmVkIHdoZW4gZ2VuZXJhdGlvbiBmYWlsc1xuICovXG5leHBvcnQgZnVuY3Rpb24gY3JlYXRlTm9kZUJhc2VkUmF5bWFyY2hpbmdDb21wb25lbnRNYXRlcmlhbChcbiAgZW5naW5lOiBFbmdpbmUsXG4gIGNvbXBvbmVudDogUmF5bWFyY2hpbmdDb21wb25lbnQsXG4gIGN1cnJlbnRNYXRlcmlhbD86IE1hdGVyaWFsXG4pOiBOb2RlQmFzZWRNYXRlcmlhbFJlc3VsdCB8IHVuZGVmaW5lZCB7XG4gIGNvbnN0IGpzb24gPSBjcmVhdGVSYXltYXJjaGluZ0NvbXBvbmVudFNoYWRlckpzb24oY29tcG9uZW50KTtcbiAgcmV0dXJuIGNyZWF0ZU5vZGVCYXNlZFJheW1hcmNoaW5nQ3VzdG9tTWF0ZXJpYWwoZW5naW5lLCBqc29uIGFzIHVua25vd24gYXMgU2hhZGVyTm9kZUpzb24sIGN1cnJlbnRNYXRlcmlhbCk7XG59XG5cbi8qKlxuICogQ3JlYXRlcyB0aGUgU0RGIHNoYWRvdyBjYXN0ZXIgbWF0ZXJpYWwgb2YgYSBzaW5nbGUgUmF5bWFyY2hpbmdDb21wb25lbnQuXG4gKlxuICogTGlrZSB0aGUgdmlzaWJsZSBwZXItY29tcG9uZW50IG1hdGVyaWFsLCB0aGUgY29tcG9uZW50J3MgZ3JhcGggaXMgdXNlZCBhcyBhdXRob3JlZFxuICogKHdpdGggaXRzIHdvcmxkIG1hdHJpeCBub3JtYWxpemVkIHRvIG9uZSBzZW1hbnRpYyksIHNvIHNoYWRvdyBjYXN0ZXJzIGFyZSBubyBsb25nZXJcbiAqIG9uZSBtZXJnZWQgbWF0ZXJpYWw6IGVhY2ggY29tcG9uZW50IGtlZXBzIGl0cyBvd24gdGV4dHVyZXMgYW5kIHVuaWZvcm1zIGluIHRoZVxuICogc2hhZG93IG1hcHMgdG9vLCBhbmQgdGhlIHRleHR1cmUtc2xvdCBsaW1pdCBhcHBsaWVzIHBlciBjb21wb25lbnQuXG4gKlxuICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAqIEBwYXJhbSBjb21wb25lbnQgLSBUaGUgY2FzdFNoYWRvdyBjb21wb25lbnQgdGhlIG1hdGVyaWFsIHJlbmRlcnNcbiAqIEBwYXJhbSBraW5kIC0gV2hpY2ggc2hhZG93IG1hcCB2YXJpYW50IHRoZSBtYXRlcmlhbCB3cml0ZXNcbiAqIEBwYXJhbSBjdXJyZW50TWF0ZXJpYWwgLSBBbiBleGlzdGluZyBtYXRlcmlhbCBvZiB0aGUgc2FtZSBjb21wb25lbnQgdGhhdCBjYW4gYmUgcmV1c2VkXG4gKiBAcmV0dXJucyBUaGUgc2hhZG93IGNhc3RlciBtYXRlcmlhbCwgb3IgdW5kZWZpbmVkIHdoZW4gZ2VuZXJhdGlvbiBmYWlsc1xuICovXG5leHBvcnQgZnVuY3Rpb24gY3JlYXRlTm9kZUJhc2VkUmF5bWFyY2hpbmdDb21wb25lbnRTaGFkb3dNYXRlcmlhbChcbiAgZW5naW5lOiBFbmdpbmUsXG4gIGNvbXBvbmVudDogUmF5bWFyY2hpbmdDb21wb25lbnQsXG4gIGtpbmQ6IFJheW1hcmNoaW5nU2hhZG93U2hhZGVyUGFydEtpbmQsXG4gIGN1cnJlbnRNYXRlcmlhbD86IE1hdGVyaWFsXG4pOiBNYXRlcmlhbCB8IHVuZGVmaW5lZCB7XG4gIGNvbnN0IGpzb24gPSBjcmVhdGVSYXltYXJjaGluZ0NvbXBvbmVudFNoYWRlckpzb24oY29tcG9uZW50KTtcbiAgcmV0dXJuIGNyZWF0ZU5vZGVCYXNlZFJheW1hcmNoaW5nU2hhZG93TWF0ZXJpYWwoZW5naW5lLCBqc29uIGFzIHVua25vd24gYXMgU2hhZGVyTm9kZUpzb24sIGtpbmQsIGN1cnJlbnRNYXRlcmlhbCk7XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBRUEsU0FBUyw2QkFBNkI7QUFDdEM7QUFBQSxFQUNFO0FBQUEsT0FFSztBQUVQLFNBQVMsOEJBQThCO0FBQ3ZDLFNBQVMsd0JBQXdCO0FBQ2pDLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsdUJBQXVCO0FBRWhDLFNBQVMsa0JBQWtCO0FBRTNCLFNBQVMsMkJBQTJCO0FBQ3BDLFNBQVMsZ0JBQWdCO0FBQ3pCLFNBQVMsY0FBYztBQUN2QixTQUFTLGVBQWU7QUFDeEIsU0FBUyxlQUFlO0FBQ3hCLFNBQVMsZUFBZTtBQUV4QixTQUFTLHdCQUF3QjtBQUNqQztBQUFBLEVBQ0U7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBRUE7QUFBQSxPQUNLO0FBUUEsU0FBUyw4QkFBOEIsOEJBQXFEO0FBQ2pHLCtCQUE2QixLQUFLO0FBQUEsSUFDaEMsVUFBVTtBQUFBLElBQ1YsZUFBZSxjQUFjO0FBQUEsSUFDN0IsaUJBQWlCLGdCQUFnQjtBQUFBLElBQ2pDLE9BQU8sV0FBVztBQUFBLElBQ2xCLGNBQWMsUUFBUSxVQUFVLEtBQUssS0FBSyxLQUFLLENBQUc7QUFBQSxJQUNsRCxLQUFLO0FBQUEsSUFDTCxLQUFLO0FBQUEsSUFDTCxXQUFXO0FBQUEsRUFDYixDQUFDO0FBQ0QsK0JBQTZCLEtBQUs7QUFBQSxJQUNoQyxVQUFVO0FBQUEsSUFDVixlQUFlLGNBQWM7QUFBQSxJQUM3QixpQkFBaUIsZ0JBQWdCO0FBQUEsSUFDakMsT0FBTyxXQUFXO0FBQUEsSUFDbEIsY0FBYyxPQUFPLGVBQWUsQ0FBRztBQUFBLElBQ3ZDLEtBQUs7QUFBQSxJQUNMLEtBQUs7QUFBQSxJQUNMLFdBQVc7QUFBQSxFQUNiLENBQUM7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
