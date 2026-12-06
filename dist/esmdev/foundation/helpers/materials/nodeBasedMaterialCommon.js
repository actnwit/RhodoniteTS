// src/foundation/helpers/materials/nodeBasedMaterialCommon.ts
import { RenderBackend, TextureParameter } from "../../definitions/index.js";
import { ComponentType } from "../../definitions/ComponentType.js";
import { CompositionType } from "../../definitions/CompositionType.js";
import { ShaderType } from "../../definitions/ShaderType.js";
import { CustomMaterialContent } from "../../materials/contents/CustomMaterialContent.js";
import { Scalar } from "../../math/Scalar.js";
import { Vector2 } from "../../math/Vector2.js";
import { Vector4 } from "../../math/Vector4.js";
import { VectorN } from "../../math/VectorN.js";
import { DataUtil } from "../../misc/DataUtil.js";
import { getSharedSampler } from "../../textures/Sampler.js";
import { reuseOrRecreateMaterial } from "./createMaterial.js";
function reuseOrRecreateCustomMaterial(engine, vertexShaderStr, pixelShaderStr, options = {}, currentMaterial) {
  var _a, _b, _c, _d, _e, _f, _g;
  const hash = DataUtil.toCRC32(vertexShaderStr + pixelShaderStr);
  const materialName = `Custom_${hash}`;
  const definitions = currentMaterial ? new Set(currentMaterial.getShaderDefines()) : /* @__PURE__ */ new Set();
  if (options.isPbr) {
    definitions.add("RN_USE_PBR");
  } else {
    definitions.delete("RN_USE_PBR");
  }
  let additionalShaderSemanticInfo = options.additionalShaderSemanticInfo ? [...options.additionalShaderSemanticInfo] : [];
  if (options.isLighting) {
    definitions.add("RN_IS_LIGHTING");
    if (options.isShadow && engine.config.maxLightNumber > 0) {
      definitions.add("RN_USE_SHADOW_MAPPING");
      const sampler = getSharedSampler(engine, {
        minFilter: TextureParameter.Linear,
        magFilter: TextureParameter.Linear,
        wrapS: TextureParameter.ClampToEdge,
        wrapT: TextureParameter.ClampToEdge
      });
      additionalShaderSemanticInfo.push({
        semantic: "depthTexture",
        componentType: ComponentType.Int,
        compositionType: CompositionType.Texture2DArray,
        stage: ShaderType.VertexAndPixelShader,
        initialValue: [-1, engine.dummyTextures.dummyDepthMomentTextureArray, sampler],
        min: 0,
        max: Number.MAX_VALUE
      });
      additionalShaderSemanticInfo.push({
        semantic: "paraboloidDepthTexture",
        componentType: ComponentType.Int,
        compositionType: CompositionType.Texture2DArray,
        stage: ShaderType.VertexAndPixelShader,
        initialValue: [-1, engine.dummyTextures.dummyDepthMomentTextureArray, sampler],
        min: 0,
        max: Number.MAX_VALUE
      });
      additionalShaderSemanticInfo.push({
        semantic: "depthTextureIndexList",
        componentType: ComponentType.Int,
        compositionType: CompositionType.ScalarArray,
        arrayLength: engine.config.maxLightNumber,
        stage: ShaderType.VertexAndPixelShader,
        isHiddenInEditor: true,
        initialValue: new VectorN(new Int32Array(engine.config.maxLightNumber)),
        min: 0,
        max: Number.MAX_VALUE,
        valueStep: 1
      });
      additionalShaderSemanticInfo.push({
        semantic: "depthBiasPV",
        componentType: ComponentType.Float,
        compositionType: CompositionType.Mat4Array,
        arrayLength: engine.config.maxLightNumber,
        stage: ShaderType.VertexAndPixelShader,
        isHiddenInEditor: true,
        initialValue: new VectorN(new Float32Array(engine.config.maxLightNumber * 16)),
        min: 0,
        max: Number.MAX_VALUE,
        valueStep: 1e-3
      });
      additionalShaderSemanticInfo.push({
        semantic: "pointLightFarPlane",
        componentType: ComponentType.Float,
        compositionType: CompositionType.ScalarArray,
        arrayLength: engine.config.maxLightNumber,
        stage: ShaderType.VertexAndPixelShader,
        isHiddenInEditor: true,
        initialValue: new VectorN(new Float32Array(engine.config.maxLightNumber).fill(1e3)),
        min: 0,
        max: 1e4,
        valueStep: 1
      });
      additionalShaderSemanticInfo.push({
        semantic: "pointLightShadowMapUvScale",
        componentType: ComponentType.Float,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.VertexAndPixelShader,
        isHiddenInEditor: true,
        initialValue: Scalar.fromCopyNumber(0.93),
        min: 0,
        max: 1,
        valueStep: 1e-3
      });
    } else {
      definitions.delete("RN_USE_SHADOW_MAPPING");
    }
  } else {
    definitions.delete("RN_IS_LIGHTING");
    definitions.delete("RN_USE_SHADOW_MAPPING");
  }
  if (options.isSkinning) {
    definitions.add("RN_IS_SKINNING");
  }
  if (options.isMorphing) {
    definitions.add("RN_IS_MORPHING");
  }
  if (options.isOcclusion) {
    definitions.add("RN_USE_OCCLUSION_TEXTURE");
  } else {
    definitions.delete("RN_USE_OCCLUSION_TEXTURE");
  }
  if (options.useNormalTexture) {
    definitions.add("RN_USE_NORMAL_TEXTURE");
  } else {
    definitions.delete("RN_USE_NORMAL_TEXTURE");
  }
  if (options.isSpecular) {
    definitions.add("RN_USE_SPECULAR");
  } else {
    definitions.delete("RN_USE_SPECULAR");
  }
  if (options.isSheen) {
    definitions.add("RN_USE_SHEEN");
  } else {
    definitions.delete("RN_USE_SHEEN");
  }
  if (options.isIridescence) {
    definitions.add("RN_USE_IRIDESCENCE");
  } else {
    definitions.delete("RN_USE_IRIDESCENCE");
  }
  if (options.isClearcoat) {
    definitions.add("RN_USE_CLEARCOAT");
  } else {
    definitions.delete("RN_USE_CLEARCOAT");
  }
  if (options.isTransmission) {
    definitions.add("RN_USE_TRANSMISSION");
  } else {
    definitions.delete("RN_USE_TRANSMISSION");
  }
  if (options.isVolume) {
    definitions.add("RN_USE_VOLUME");
  } else {
    definitions.delete("RN_USE_VOLUME");
  }
  if (options.isAnisotropy) {
    definitions.add("RN_USE_ANISOTROPY");
  } else {
    definitions.delete("RN_USE_ANISOTROPY");
  }
  if (options.isDiffuseTransmission) {
    definitions.add("RN_USE_DIFFUSE_TRANSMISSION");
  } else {
    definitions.delete("RN_USE_DIFFUSE_TRANSMISSION");
  }
  if (options.isDispersion) {
    definitions.add("RN_USE_DISPERSION");
  } else {
    definitions.delete("RN_USE_DISPERSION");
  }
  let materialContent;
  if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
    materialContent = new CustomMaterialContent(engine, {
      name: materialName,
      isSkinning: (_a = options.isSkinning) != null ? _a : true,
      isLighting: (_b = options.isLighting) != null ? _b : true,
      isMorphing: (_c = options.isMorphing) != null ? _c : true,
      vertexShaderWebGpu: {
        code: vertexShaderStr,
        shaderStage: "vertex",
        isFragmentShader: false
      },
      pixelShaderWebGpu: {
        code: pixelShaderStr,
        shaderStage: "fragment",
        isFragmentShader: true
      },
      additionalShaderSemanticInfo,
      definitions: Array.from(definitions)
    });
  } else {
    materialContent = new CustomMaterialContent(engine, {
      name: materialName,
      isSkinning: (_d = options.isSkinning) != null ? _d : true,
      isLighting: (_e = options.isLighting) != null ? _e : true,
      isMorphing: (_f = options.isMorphing) != null ? _f : true,
      vertexShader: {
        code: vertexShaderStr,
        shaderStage: "vertex",
        isFragmentShader: false
      },
      pixelShader: {
        code: pixelShaderStr,
        shaderStage: "fragment",
        isFragmentShader: true
      },
      additionalShaderSemanticInfo,
      definitions: Array.from(definitions)
    });
  }
  const material = reuseOrRecreateMaterial(engine, materialContent, (_g = options.maxInstancesNumber) != null ? _g : 1, currentMaterial);
  for (const definition of definitions) {
    material.addShaderDefine(definition);
  }
  return material;
}
function buildTextureSemanticInfo(engine, textureInfos) {
  const additionalShaderSemanticInfo = [];
  const sampler = getSharedSampler(engine, {
    minFilter: TextureParameter.LinearMipmapLinear,
    magFilter: TextureParameter.Linear,
    wrapS: TextureParameter.Repeat,
    wrapT: TextureParameter.Repeat
  });
  for (const textureInfo of textureInfos) {
    let shaderStage;
    switch (textureInfo.stage) {
      case "Vertex":
        shaderStage = ShaderType.VertexShader;
        break;
      case "Fragment":
        shaderStage = ShaderType.PixelShader;
        break;
      default:
        shaderStage = ShaderType.VertexAndPixelShader;
        break;
    }
    let dummyTexture = engine.dummyTextures.dummyWhiteTexture;
    switch (textureInfo.defaultTexture) {
      case "dummyBlackTexture":
        dummyTexture = engine.dummyTextures.dummyBlackTexture;
        break;
      case "dummyBlueTexture":
        dummyTexture = engine.dummyTextures.dummyBlueTexture;
        break;
      default:
        dummyTexture = engine.dummyTextures.dummyWhiteTexture;
        break;
    }
    additionalShaderSemanticInfo.push({
      semantic: textureInfo.name,
      componentType: ComponentType.Int,
      compositionType: CompositionType.Texture2D,
      stage: shaderStage,
      initialValue: [-1, dummyTexture, sampler],
      min: 0,
      max: Number.MAX_VALUE
    });
  }
  return additionalShaderSemanticInfo;
}
function addPbrIblSemanticInfo(engine, additionalShaderSemanticInfo) {
  const sampler = getSharedSampler(engine, {
    minFilter: TextureParameter.LinearMipmapLinear,
    magFilter: TextureParameter.Linear,
    wrapS: TextureParameter.ClampToEdge,
    wrapT: TextureParameter.ClampToEdge,
    wrapR: TextureParameter.ClampToEdge
  });
  const shaderStage = ShaderType.VertexAndPixelShader;
  additionalShaderSemanticInfo.push({
    semantic: "diffuseEnvTexture",
    componentType: ComponentType.Int,
    compositionType: CompositionType.TextureCube,
    stage: shaderStage,
    initialValue: [-1, engine.dummyTextures.dummyBlackCubeTexture, sampler],
    min: 0,
    max: Number.MAX_VALUE,
    isInternalSetting: true
  });
  additionalShaderSemanticInfo.push({
    semantic: "specularEnvTexture",
    componentType: ComponentType.Int,
    compositionType: CompositionType.TextureCube,
    stage: shaderStage,
    initialValue: [-1, engine.dummyTextures.dummyBlackCubeTexture, sampler],
    min: 0,
    max: Number.MAX_VALUE,
    isInternalSetting: true
  });
  additionalShaderSemanticInfo.push({
    semantic: "inverseEnvironment",
    componentType: ComponentType.Bool,
    compositionType: CompositionType.Scalar,
    stage: shaderStage,
    initialValue: Scalar.fromCopyNumber(0),
    min: 0,
    max: 1,
    valueStep: 1
  });
  additionalShaderSemanticInfo.push({
    semantic: "iblParameter",
    componentType: ComponentType.Float,
    compositionType: CompositionType.Vec4,
    stage: shaderStage,
    initialValue: Vector4.fromCopy4(1, 1, 1, 1),
    min: 0,
    max: 10,
    valueStep: 1e-3,
    isHiddenInEditor: true
  });
  additionalShaderSemanticInfo.push({
    semantic: "iblMipLevelSkip",
    componentType: ComponentType.Float,
    compositionType: CompositionType.Scalar,
    stage: shaderStage,
    initialValue: Scalar.fromCopyNumber(0),
    min: 0,
    max: 10,
    valueStep: 0.1,
    isHiddenInEditor: true
  });
  additionalShaderSemanticInfo.push({
    semantic: "hdriFormat",
    componentType: ComponentType.Int,
    compositionType: CompositionType.Vec2,
    stage: shaderStage,
    initialValue: Vector2.fromCopy2(0, 0),
    min: 0,
    max: 5,
    valueStep: 1,
    isHiddenInEditor: true
  });
  addBackBufferTextureSemanticInfo(engine, additionalShaderSemanticInfo, shaderStage);
}
function addBackBufferTextureSemanticInfo(engine, additionalShaderSemanticInfo, stage) {
  const sampler = getSharedSampler(engine, {
    minFilter: TextureParameter.LinearMipmapLinear,
    magFilter: TextureParameter.Linear,
    wrapS: TextureParameter.ClampToEdge,
    wrapT: TextureParameter.ClampToEdge
  });
  additionalShaderSemanticInfo.push({
    semantic: "backBufferTexture",
    componentType: ComponentType.Int,
    compositionType: CompositionType.Texture2D,
    stage,
    initialValue: [-1, engine.dummyTextures.dummyBlackTexture, sampler],
    min: 0,
    max: Number.MAX_VALUE
  });
}
function addPbrSheenSemanticInfo(engine, additionalShaderSemanticInfo, { sheenEnvIsInternalSetting = true } = {}) {
  engine.dummyTextures.requestSheenLutTexture();
  const sampler = getSharedSampler(engine, {
    minFilter: TextureParameter.Linear,
    magFilter: TextureParameter.Linear,
    wrapS: TextureParameter.ClampToEdge,
    wrapT: TextureParameter.ClampToEdge
  });
  additionalShaderSemanticInfo.push({
    semantic: "sheenLutTexture",
    componentType: ComponentType.Int,
    compositionType: CompositionType.Texture2D,
    stage: ShaderType.VertexAndPixelShader,
    initialValue: [-1, engine.dummyTextures.sheenLutTexture, sampler],
    min: 0,
    max: Number.MAX_VALUE
  });
  const cubeSampler = getSharedSampler(engine, {
    minFilter: TextureParameter.LinearMipmapLinear,
    magFilter: TextureParameter.Linear,
    wrapS: TextureParameter.ClampToEdge,
    wrapT: TextureParameter.ClampToEdge,
    wrapR: TextureParameter.ClampToEdge
  });
  additionalShaderSemanticInfo.push({
    semantic: "sheenEnvTexture",
    componentType: ComponentType.Int,
    compositionType: CompositionType.TextureCube,
    stage: ShaderType.VertexAndPixelShader,
    isInternalSetting: sheenEnvIsInternalSetting,
    initialValue: [-1, engine.dummyTextures.dummyBlackCubeTexture, cubeSampler],
    min: 0,
    max: Number.MAX_VALUE
  });
}
export {
  addBackBufferTextureSemanticInfo,
  addPbrIblSemanticInfo,
  addPbrSheenSemanticInfo,
  buildTextureSemanticInfo,
  reuseOrRecreateCustomMaterial
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vaGVscGVycy9tYXRlcmlhbHMvbm9kZUJhc2VkTWF0ZXJpYWxDb21tb24udHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7IFJlbmRlckJhY2tlbmQsIFRleHR1cmVQYXJhbWV0ZXIgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucyc7XG5pbXBvcnQgeyBDb21wb25lbnRUeXBlIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvQ29tcG9uZW50VHlwZSc7XG5pbXBvcnQgeyBDb21wb3NpdGlvblR5cGUgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9Db21wb3NpdGlvblR5cGUnO1xuaW1wb3J0IHR5cGUgeyBTaGFkZXJTZW1hbnRpY3NJbmZvIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvU2hhZGVyU2VtYW50aWNzSW5mbyc7XG5pbXBvcnQgeyBTaGFkZXJUeXBlLCB0eXBlIFNoYWRlclR5cGVFbnVtIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvU2hhZGVyVHlwZSc7XG5pbXBvcnQgeyBDdXN0b21NYXRlcmlhbENvbnRlbnQgfSBmcm9tICcuLi8uLi9tYXRlcmlhbHMvY29udGVudHMvQ3VzdG9tTWF0ZXJpYWxDb250ZW50JztcbmltcG9ydCB0eXBlIHsgTWF0ZXJpYWwgfSBmcm9tICcuLi8uLi9tYXRlcmlhbHMvY29yZS9NYXRlcmlhbCc7XG5pbXBvcnQgeyBTY2FsYXIgfSBmcm9tICcuLi8uLi9tYXRoL1NjYWxhcic7XG5pbXBvcnQgeyBWZWN0b3IyIH0gZnJvbSAnLi4vLi4vbWF0aC9WZWN0b3IyJztcbmltcG9ydCB7IFZlY3RvcjQgfSBmcm9tICcuLi8uLi9tYXRoL1ZlY3RvcjQnO1xuaW1wb3J0IHsgVmVjdG9yTiB9IGZyb20gJy4uLy4uL21hdGgvVmVjdG9yTic7XG5pbXBvcnQgeyBEYXRhVXRpbCB9IGZyb20gJy4uLy4uL21pc2MvRGF0YVV0aWwnO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB7IGdldFNoYXJlZFNhbXBsZXIgfSBmcm9tICcuLi8uLi90ZXh0dXJlcy9TYW1wbGVyJztcbmltcG9ydCB7IHJldXNlT3JSZWNyZWF0ZU1hdGVyaWFsIH0gZnJvbSAnLi9jcmVhdGVNYXRlcmlhbCc7XG5pbXBvcnQgdHlwZSB7IFBiclViZXJNYXRlcmlhbE9wdGlvbnMgfSBmcm9tICcuL2NyZWF0ZVBiclViZXJNYXRlcmlhbCc7XG5cbi8qKlxuICogUmV1c2VzIGFuIGV4aXN0aW5nIGN1c3RvbSBtYXRlcmlhbCBvciByZWNyZWF0ZXMgaXQgd2l0aCBuZXcgc2hhZGVyIGNvZGUuXG4gKiBUaGlzIGZ1bmN0aW9uIG9wdGltaXplcyBwZXJmb3JtYW5jZSBieSByZXVzaW5nIG1hdGVyaWFscyB3aGVuIHBvc3NpYmxlIHdoaWxlIGFsbG93aW5nIHNoYWRlciB1cGRhdGVzLlxuICpcbiAqIEBwYXJhbSBjdXJyZW50TWF0ZXJpYWwgLSBUaGUgZXhpc3RpbmcgbWF0ZXJpYWwgdG8gcG90ZW50aWFsbHkgcmV1c2VcbiAqIEBwYXJhbSB2ZXJ0ZXhTaGFkZXJTdHIgLSBWZXJ0ZXggc2hhZGVyIHNvdXJjZSBjb2RlIHN0cmluZ1xuICogQHBhcmFtIHBpeGVsU2hhZGVyU3RyIC0gUGl4ZWwvZnJhZ21lbnQgc2hhZGVyIHNvdXJjZSBjb2RlIHN0cmluZ1xuICogQHBhcmFtIG9wdGlvbnMgLSBDb25maWd1cmF0aW9uIG9iamVjdCBmb3IgdGhlIGN1c3RvbSBtYXRlcmlhbFxuICogQHBhcmFtIG9wdGlvbnMubWF4SW5zdGFuY2VzTnVtYmVyIC0gTWF4aW11bSBudW1iZXIgb2YgbWF0ZXJpYWwgaW5zdGFuY2VzXG4gKiBAcGFyYW0gb3B0aW9ucy5pc1NraW5uaW5nIC0gRW5hYmxlIHNrZWxldGFsIGFuaW1hdGlvbiBzdXBwb3J0XG4gKiBAcGFyYW0gb3B0aW9ucy5pc0xpZ2h0aW5nIC0gRW5hYmxlIGxpZ2h0aW5nIGNhbGN1bGF0aW9uc1xuICogQHBhcmFtIG9wdGlvbnMuaXNNb3JwaGluZyAtIEVuYWJsZSBtb3JwaCB0YXJnZXQgYW5pbWF0aW9uIHN1cHBvcnRcbiAqIEBwYXJhbSBvcHRpb25zLmFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8gLSBBZGRpdGlvbmFsIHNoYWRlciBzZW1hbnRpYyBpbmZvIGZvciB0ZXh0dXJlcyBldGMuXG4gKiBAcmV0dXJucyBBIHJldXNlZCBvciBuZXdseSBjcmVhdGVkIEN1c3RvbSBNYXRlcmlhbCBpbnN0YW5jZVxuICovXG5leHBvcnQgZnVuY3Rpb24gcmV1c2VPclJlY3JlYXRlQ3VzdG9tTWF0ZXJpYWwoXG4gIGVuZ2luZTogRW5naW5lLFxuICB2ZXJ0ZXhTaGFkZXJTdHI6IHN0cmluZyxcbiAgcGl4ZWxTaGFkZXJTdHI6IHN0cmluZyxcbiAgb3B0aW9uczogUGJyVWJlck1hdGVyaWFsT3B0aW9ucyA9IHt9LFxuICBjdXJyZW50TWF0ZXJpYWw/OiBNYXRlcmlhbFxuKSB7XG4gIGNvbnN0IGhhc2ggPSBEYXRhVXRpbC50b0NSQzMyKHZlcnRleFNoYWRlclN0ciArIHBpeGVsU2hhZGVyU3RyKTtcbiAgY29uc3QgbWF0ZXJpYWxOYW1lID0gYEN1c3RvbV8ke2hhc2h9YDtcblxuICAvLyBDcmVhdGUgYSBjb3B5IG9mIHRoZSBTZXQgdG8gYXZvaWQgbXV0YXRpbmcgdGhlIG9yaWdpbmFsIG1hdGVyaWFsJ3Mgc2hhZGVyIGRlZmluZXNcbiAgLy8gaWYgdGhlIG1hdGVyaWFsIGlzIG5vdCBjb21wYXRpYmxlIGFuZCBhIG5ldyBvbmUgbmVlZHMgdG8gYmUgY3JlYXRlZFxuICBjb25zdCBkZWZpbml0aW9ucyA9IGN1cnJlbnRNYXRlcmlhbCA/IG5ldyBTZXQoY3VycmVudE1hdGVyaWFsLmdldFNoYWRlckRlZmluZXMoKSkgOiBuZXcgU2V0PHN0cmluZz4oKTtcbiAgaWYgKG9wdGlvbnMuaXNQYnIpIHtcbiAgICBkZWZpbml0aW9ucy5hZGQoJ1JOX1VTRV9QQlInKTtcbiAgfSBlbHNlIHtcbiAgICBkZWZpbml0aW9ucy5kZWxldGUoJ1JOX1VTRV9QQlInKTtcbiAgfVxuICAvLyBDcmVhdGUgYSBsb2NhbCBjb3B5IG9mIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8gdG8gYXZvaWQgbXV0YXRpbmcgdGhlIGlucHV0IG9wdGlvbnMgb2JqZWN0LlxuICAvLyBUaGlzIHByZXZlbnRzIGFjY3VtdWxhdGlvbiBvZiBkdXBsaWNhdGUgc2hhZG93IGVudHJpZXMgd2hlbiB0aGUgc2FtZSBvcHRpb25zIG9iamVjdCBpcyByZXVzZWQuXG4gIGxldCBhZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvID0gb3B0aW9ucy5hZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvXG4gICAgPyBbLi4ub3B0aW9ucy5hZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvXVxuICAgIDogW107XG5cbiAgaWYgKG9wdGlvbnMuaXNMaWdodGluZykge1xuICAgIGRlZmluaXRpb25zLmFkZCgnUk5fSVNfTElHSFRJTkcnKTtcbiAgICBpZiAob3B0aW9ucy5pc1NoYWRvdyAmJiBlbmdpbmUuY29uZmlnLm1heExpZ2h0TnVtYmVyID4gMCkge1xuICAgICAgZGVmaW5pdGlvbnMuYWRkKCdSTl9VU0VfU0hBRE9XX01BUFBJTkcnKTtcblxuICAgICAgY29uc3Qgc2FtcGxlciA9IGdldFNoYXJlZFNhbXBsZXIoZW5naW5lLCB7XG4gICAgICAgIG1pbkZpbHRlcjogVGV4dHVyZVBhcmFtZXRlci5MaW5lYXIsXG4gICAgICAgIG1hZ0ZpbHRlcjogVGV4dHVyZVBhcmFtZXRlci5MaW5lYXIsXG4gICAgICAgIHdyYXBTOiBUZXh0dXJlUGFyYW1ldGVyLkNsYW1wVG9FZGdlLFxuICAgICAgICB3cmFwVDogVGV4dHVyZVBhcmFtZXRlci5DbGFtcFRvRWRnZSxcbiAgICAgIH0pO1xuXG4gICAgICBhZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvLnB1c2goe1xuICAgICAgICBzZW1hbnRpYzogJ2RlcHRoVGV4dHVyZScsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuSW50LFxuICAgICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5UZXh0dXJlMkRBcnJheSxcbiAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuVmVydGV4QW5kUGl4ZWxTaGFkZXIsXG4gICAgICAgIGluaXRpYWxWYWx1ZTogWy0xLCBlbmdpbmUuZHVtbXlUZXh0dXJlcy5kdW1teURlcHRoTW9tZW50VGV4dHVyZUFycmF5LCBzYW1wbGVyXSxcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IE51bWJlci5NQVhfVkFMVUUsXG4gICAgICB9KTtcbiAgICAgIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8ucHVzaCh7XG4gICAgICAgIHNlbWFudGljOiAncGFyYWJvbG9pZERlcHRoVGV4dHVyZScsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuSW50LFxuICAgICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5UZXh0dXJlMkRBcnJheSxcbiAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuVmVydGV4QW5kUGl4ZWxTaGFkZXIsXG4gICAgICAgIGluaXRpYWxWYWx1ZTogWy0xLCBlbmdpbmUuZHVtbXlUZXh0dXJlcy5kdW1teURlcHRoTW9tZW50VGV4dHVyZUFycmF5LCBzYW1wbGVyXSxcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IE51bWJlci5NQVhfVkFMVUUsXG4gICAgICB9KTtcbiAgICAgIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8ucHVzaCh7XG4gICAgICAgIHNlbWFudGljOiAnZGVwdGhUZXh0dXJlSW5kZXhMaXN0JyxcbiAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5JbnQsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlNjYWxhckFycmF5LFxuICAgICAgICBhcnJheUxlbmd0aDogZW5naW5lLmNvbmZpZy5tYXhMaWdodE51bWJlcixcbiAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuVmVydGV4QW5kUGl4ZWxTaGFkZXIsXG4gICAgICAgIGlzSGlkZGVuSW5FZGl0b3I6IHRydWUsXG4gICAgICAgIGluaXRpYWxWYWx1ZTogbmV3IFZlY3Rvck4obmV3IEludDMyQXJyYXkoZW5naW5lLmNvbmZpZy5tYXhMaWdodE51bWJlcikpLFxuICAgICAgICBtaW46IDAsXG4gICAgICAgIG1heDogTnVtYmVyLk1BWF9WQUxVRSxcbiAgICAgICAgdmFsdWVTdGVwOiAxLFxuICAgICAgfSk7XG4gICAgICAvLyBCaWFzTWF0cml4ICogTGlnaHRQcm9qZWN0aW9uTWF0cml4ICogTGlnaHRWaWV3TWF0cml4LCBTZWU6IGh0dHA6Ly93d3cub3BlbmdsLXR1dG9yaWFsLm9yZy9pbnRlcm1lZGlhdGUtdHV0b3JpYWxzL3R1dG9yaWFsLTE2LXNoYWRvdy1tYXBwaW5nLyNiYXNpYy1zaGFkZXJcbiAgICAgIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8ucHVzaCh7XG4gICAgICAgIHNlbWFudGljOiAnZGVwdGhCaWFzUFYnLFxuICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICAgICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5NYXQ0QXJyYXksXG4gICAgICAgIGFycmF5TGVuZ3RoOiBlbmdpbmUuY29uZmlnLm1heExpZ2h0TnVtYmVyLFxuICAgICAgICBzdGFnZTogU2hhZGVyVHlwZS5WZXJ0ZXhBbmRQaXhlbFNoYWRlcixcbiAgICAgICAgaXNIaWRkZW5JbkVkaXRvcjogdHJ1ZSxcbiAgICAgICAgaW5pdGlhbFZhbHVlOiBuZXcgVmVjdG9yTihuZXcgRmxvYXQzMkFycmF5KGVuZ2luZS5jb25maWcubWF4TGlnaHROdW1iZXIgKiAxNikpLFxuICAgICAgICBtaW46IDAsXG4gICAgICAgIG1heDogTnVtYmVyLk1BWF9WQUxVRSxcbiAgICAgICAgdmFsdWVTdGVwOiAwLjAwMSxcbiAgICAgIH0pO1xuICAgICAgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mby5wdXNoKHtcbiAgICAgICAgc2VtYW50aWM6ICdwb2ludExpZ2h0RmFyUGxhbmUnLFxuICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICAgICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5TY2FsYXJBcnJheSxcbiAgICAgICAgYXJyYXlMZW5ndGg6IGVuZ2luZS5jb25maWcubWF4TGlnaHROdW1iZXIsXG4gICAgICAgIHN0YWdlOiBTaGFkZXJUeXBlLlZlcnRleEFuZFBpeGVsU2hhZGVyLFxuICAgICAgICBpc0hpZGRlbkluRWRpdG9yOiB0cnVlLFxuICAgICAgICBpbml0aWFsVmFsdWU6IG5ldyBWZWN0b3JOKG5ldyBGbG9hdDMyQXJyYXkoZW5naW5lLmNvbmZpZy5tYXhMaWdodE51bWJlcikuZmlsbCgxMDAwLjApKSxcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IDEwMDAwLFxuICAgICAgICB2YWx1ZVN0ZXA6IDEsXG4gICAgICB9KTtcbiAgICAgIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8ucHVzaCh7XG4gICAgICAgIHNlbWFudGljOiAncG9pbnRMaWdodFNoYWRvd01hcFV2U2NhbGUnLFxuICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICAgICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIsXG4gICAgICAgIHN0YWdlOiBTaGFkZXJUeXBlLlZlcnRleEFuZFBpeGVsU2hhZGVyLFxuICAgICAgICBpc0hpZGRlbkluRWRpdG9yOiB0cnVlLFxuICAgICAgICBpbml0aWFsVmFsdWU6IFNjYWxhci5mcm9tQ29weU51bWJlcigwLjkzKSxcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IDEsXG4gICAgICAgIHZhbHVlU3RlcDogMC4wMDEsXG4gICAgICB9KTtcbiAgICB9IGVsc2Uge1xuICAgICAgZGVmaW5pdGlvbnMuZGVsZXRlKCdSTl9VU0VfU0hBRE9XX01BUFBJTkcnKTtcbiAgICB9XG4gIH0gZWxzZSB7XG4gICAgZGVmaW5pdGlvbnMuZGVsZXRlKCdSTl9JU19MSUdIVElORycpO1xuICAgIGRlZmluaXRpb25zLmRlbGV0ZSgnUk5fVVNFX1NIQURPV19NQVBQSU5HJyk7XG4gIH1cbiAgaWYgKG9wdGlvbnMuaXNTa2lubmluZykge1xuICAgIGRlZmluaXRpb25zLmFkZCgnUk5fSVNfU0tJTk5JTkcnKTtcbiAgfVxuICBpZiAob3B0aW9ucy5pc01vcnBoaW5nKSB7XG4gICAgZGVmaW5pdGlvbnMuYWRkKCdSTl9JU19NT1JQSElORycpO1xuICB9XG4gIGlmIChvcHRpb25zLmlzT2NjbHVzaW9uKSB7XG4gICAgZGVmaW5pdGlvbnMuYWRkKCdSTl9VU0VfT0NDTFVTSU9OX1RFWFRVUkUnKTtcbiAgfSBlbHNlIHtcbiAgICBkZWZpbml0aW9ucy5kZWxldGUoJ1JOX1VTRV9PQ0NMVVNJT05fVEVYVFVSRScpO1xuICB9XG4gIGlmIChvcHRpb25zLnVzZU5vcm1hbFRleHR1cmUpIHtcbiAgICBkZWZpbml0aW9ucy5hZGQoJ1JOX1VTRV9OT1JNQUxfVEVYVFVSRScpO1xuICB9IGVsc2Uge1xuICAgIGRlZmluaXRpb25zLmRlbGV0ZSgnUk5fVVNFX05PUk1BTF9URVhUVVJFJyk7XG4gIH1cbiAgaWYgKG9wdGlvbnMuaXNTcGVjdWxhcikge1xuICAgIGRlZmluaXRpb25zLmFkZCgnUk5fVVNFX1NQRUNVTEFSJyk7XG4gIH0gZWxzZSB7XG4gICAgZGVmaW5pdGlvbnMuZGVsZXRlKCdSTl9VU0VfU1BFQ1VMQVInKTtcbiAgfVxuICBpZiAob3B0aW9ucy5pc1NoZWVuKSB7XG4gICAgZGVmaW5pdGlvbnMuYWRkKCdSTl9VU0VfU0hFRU4nKTtcbiAgfSBlbHNlIHtcbiAgICBkZWZpbml0aW9ucy5kZWxldGUoJ1JOX1VTRV9TSEVFTicpO1xuICB9XG4gIGlmIChvcHRpb25zLmlzSXJpZGVzY2VuY2UpIHtcbiAgICBkZWZpbml0aW9ucy5hZGQoJ1JOX1VTRV9JUklERVNDRU5DRScpO1xuICB9IGVsc2Uge1xuICAgIGRlZmluaXRpb25zLmRlbGV0ZSgnUk5fVVNFX0lSSURFU0NFTkNFJyk7XG4gIH1cbiAgaWYgKG9wdGlvbnMuaXNDbGVhcmNvYXQpIHtcbiAgICBkZWZpbml0aW9ucy5hZGQoJ1JOX1VTRV9DTEVBUkNPQVQnKTtcbiAgfSBlbHNlIHtcbiAgICBkZWZpbml0aW9ucy5kZWxldGUoJ1JOX1VTRV9DTEVBUkNPQVQnKTtcbiAgfVxuICBpZiAob3B0aW9ucy5pc1RyYW5zbWlzc2lvbikge1xuICAgIGRlZmluaXRpb25zLmFkZCgnUk5fVVNFX1RSQU5TTUlTU0lPTicpO1xuICB9IGVsc2Uge1xuICAgIGRlZmluaXRpb25zLmRlbGV0ZSgnUk5fVVNFX1RSQU5TTUlTU0lPTicpO1xuICB9XG4gIGlmIChvcHRpb25zLmlzVm9sdW1lKSB7XG4gICAgZGVmaW5pdGlvbnMuYWRkKCdSTl9VU0VfVk9MVU1FJyk7XG4gIH0gZWxzZSB7XG4gICAgZGVmaW5pdGlvbnMuZGVsZXRlKCdSTl9VU0VfVk9MVU1FJyk7XG4gIH1cbiAgaWYgKG9wdGlvbnMuaXNBbmlzb3Ryb3B5KSB7XG4gICAgZGVmaW5pdGlvbnMuYWRkKCdSTl9VU0VfQU5JU09UUk9QWScpO1xuICB9IGVsc2Uge1xuICAgIGRlZmluaXRpb25zLmRlbGV0ZSgnUk5fVVNFX0FOSVNPVFJPUFknKTtcbiAgfVxuICBpZiAob3B0aW9ucy5pc0RpZmZ1c2VUcmFuc21pc3Npb24pIHtcbiAgICBkZWZpbml0aW9ucy5hZGQoJ1JOX1VTRV9ESUZGVVNFX1RSQU5TTUlTU0lPTicpO1xuICB9IGVsc2Uge1xuICAgIGRlZmluaXRpb25zLmRlbGV0ZSgnUk5fVVNFX0RJRkZVU0VfVFJBTlNNSVNTSU9OJyk7XG4gIH1cbiAgaWYgKG9wdGlvbnMuaXNEaXNwZXJzaW9uKSB7XG4gICAgZGVmaW5pdGlvbnMuYWRkKCdSTl9VU0VfRElTUEVSU0lPTicpO1xuICB9IGVsc2Uge1xuICAgIGRlZmluaXRpb25zLmRlbGV0ZSgnUk5fVVNFX0RJU1BFUlNJT04nKTtcbiAgfVxuXG4gIGxldCBtYXRlcmlhbENvbnRlbnQ6IEN1c3RvbU1hdGVyaWFsQ29udGVudDtcbiAgaWYgKGVuZ2luZS5lbmdpbmVTdGF0ZS5jdXJyZW50UmVuZGVyQmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHUFUpIHtcbiAgICBtYXRlcmlhbENvbnRlbnQgPSBuZXcgQ3VzdG9tTWF0ZXJpYWxDb250ZW50KGVuZ2luZSwge1xuICAgICAgbmFtZTogbWF0ZXJpYWxOYW1lLFxuICAgICAgaXNTa2lubmluZzogb3B0aW9ucy5pc1NraW5uaW5nID8/IHRydWUsXG4gICAgICBpc0xpZ2h0aW5nOiBvcHRpb25zLmlzTGlnaHRpbmcgPz8gdHJ1ZSxcbiAgICAgIGlzTW9ycGhpbmc6IG9wdGlvbnMuaXNNb3JwaGluZyA/PyB0cnVlLFxuICAgICAgdmVydGV4U2hhZGVyV2ViR3B1OiB7XG4gICAgICAgIGNvZGU6IHZlcnRleFNoYWRlclN0cixcbiAgICAgICAgc2hhZGVyU3RhZ2U6ICd2ZXJ0ZXgnLFxuICAgICAgICBpc0ZyYWdtZW50U2hhZGVyOiBmYWxzZSxcbiAgICAgIH0sXG4gICAgICBwaXhlbFNoYWRlcldlYkdwdToge1xuICAgICAgICBjb2RlOiBwaXhlbFNoYWRlclN0cixcbiAgICAgICAgc2hhZGVyU3RhZ2U6ICdmcmFnbWVudCcsXG4gICAgICAgIGlzRnJhZ21lbnRTaGFkZXI6IHRydWUsXG4gICAgICB9LFxuICAgICAgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mbyxcbiAgICAgIGRlZmluaXRpb25zOiBBcnJheS5mcm9tKGRlZmluaXRpb25zKSxcbiAgICB9KTtcbiAgfSBlbHNlIHtcbiAgICBtYXRlcmlhbENvbnRlbnQgPSBuZXcgQ3VzdG9tTWF0ZXJpYWxDb250ZW50KGVuZ2luZSwge1xuICAgICAgbmFtZTogbWF0ZXJpYWxOYW1lLFxuICAgICAgaXNTa2lubmluZzogb3B0aW9ucy5pc1NraW5uaW5nID8/IHRydWUsXG4gICAgICBpc0xpZ2h0aW5nOiBvcHRpb25zLmlzTGlnaHRpbmcgPz8gdHJ1ZSxcbiAgICAgIGlzTW9ycGhpbmc6IG9wdGlvbnMuaXNNb3JwaGluZyA/PyB0cnVlLFxuICAgICAgdmVydGV4U2hhZGVyOiB7XG4gICAgICAgIGNvZGU6IHZlcnRleFNoYWRlclN0cixcbiAgICAgICAgc2hhZGVyU3RhZ2U6ICd2ZXJ0ZXgnLFxuICAgICAgICBpc0ZyYWdtZW50U2hhZGVyOiBmYWxzZSxcbiAgICAgIH0sXG4gICAgICBwaXhlbFNoYWRlcjoge1xuICAgICAgICBjb2RlOiBwaXhlbFNoYWRlclN0cixcbiAgICAgICAgc2hhZGVyU3RhZ2U6ICdmcmFnbWVudCcsXG4gICAgICAgIGlzRnJhZ21lbnRTaGFkZXI6IHRydWUsXG4gICAgICB9LFxuICAgICAgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mbyxcbiAgICAgIGRlZmluaXRpb25zOiBBcnJheS5mcm9tKGRlZmluaXRpb25zKSxcbiAgICB9KTtcbiAgfVxuXG4gIGNvbnN0IG1hdGVyaWFsID0gcmV1c2VPclJlY3JlYXRlTWF0ZXJpYWwoZW5naW5lLCBtYXRlcmlhbENvbnRlbnQsIG9wdGlvbnMubWF4SW5zdGFuY2VzTnVtYmVyID8/IDEsIGN1cnJlbnRNYXRlcmlhbCk7XG5cbiAgZm9yIChjb25zdCBkZWZpbml0aW9uIG9mIGRlZmluaXRpb25zKSB7XG4gICAgbWF0ZXJpYWwuYWRkU2hhZGVyRGVmaW5lKGRlZmluaXRpb24pO1xuICB9XG5cbiAgcmV0dXJuIG1hdGVyaWFsO1xufVxuXG4vKipcbiAqIFJlc3VsdCBvZiBjcmVhdGluZyBhIG5vZGUtYmFzZWQgY3VzdG9tIG1hdGVyaWFsXG4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgTm9kZUJhc2VkTWF0ZXJpYWxSZXN1bHQge1xuICAvKiogVGhlIGNyZWF0ZWQgb3IgcmV1c2VkIG1hdGVyaWFsICovXG4gIG1hdGVyaWFsOiBNYXRlcmlhbDtcbiAgLyoqIFdoZXRoZXIgdGhlIHNoYWRlciBub2RlIGdyYXBoIGNvbnRhaW5zIGEgUGJyU2hhZGVyIG5vZGUgKi9cbiAgaGFzUGJyU2hhZGVyTm9kZTogYm9vbGVhbjtcbiAgLyoqIFdoZXRoZXIgdGhlIHNoYWRlciBub2RlIGdyYXBoIGNvbnRhaW5zIGEgQ2xhc3NpY1NoYWRlciBub2RlICovXG4gIGhhc0NsYXNzaWNTaGFkZXJOb2RlOiBib29sZWFuO1xufVxuXG4vKipcbiAqIEJ1aWxkcyBTaGFkZXJTZW1hbnRpY0luZm8gYXJyYXkgZm9yIHRleHR1cmVzIHVzZWQgaW4gdGhlIHNoYWRlciBub2RlIGdyYXBoLlxuICpcbiAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlXG4gKiBAcGFyYW0gdGV4dHVyZUluZm9zIC0gQXJyYXkgb2YgdGV4dHVyZSBpbmZvIG9iamVjdHMgY29udGFpbmluZyBuYW1lLCBzdGFnZSwgYW5kIGRlZmF1bHRUZXh0dXJlXG4gKiBAcmV0dXJucyBBcnJheSBvZiBTaGFkZXJTZW1hbnRpY3NJbmZvIGZvciB0ZXh0dXJlc1xuICovXG5leHBvcnQgZnVuY3Rpb24gYnVpbGRUZXh0dXJlU2VtYW50aWNJbmZvKFxuICBlbmdpbmU6IEVuZ2luZSxcbiAgdGV4dHVyZUluZm9zOiB7IG5hbWU6IHN0cmluZzsgc3RhZ2U6IHN0cmluZzsgZGVmYXVsdFRleHR1cmU6IHN0cmluZyB9W11cbik6IFNoYWRlclNlbWFudGljc0luZm9bXSB7XG4gIGNvbnN0IGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm86IFNoYWRlclNlbWFudGljc0luZm9bXSA9IFtdO1xuXG4gIC8vIENyZWF0ZSBhIGRlZmF1bHQgc2FtcGxlciBmb3IgdGV4dHVyZXNcbiAgY29uc3Qgc2FtcGxlciA9IGdldFNoYXJlZFNhbXBsZXIoZW5naW5lLCB7XG4gICAgbWluRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhck1pcG1hcExpbmVhcixcbiAgICBtYWdGaWx0ZXI6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyLFxuICAgIHdyYXBTOiBUZXh0dXJlUGFyYW1ldGVyLlJlcGVhdCxcbiAgICB3cmFwVDogVGV4dHVyZVBhcmFtZXRlci5SZXBlYXQsXG4gIH0pO1xuXG4gIGZvciAoY29uc3QgdGV4dHVyZUluZm8gb2YgdGV4dHVyZUluZm9zKSB7XG4gICAgLy8gTWFwIHNoYWRlciBzdGFnZSBzdHJpbmcgdG8gUmhvZG9uaXRlIFNoYWRlclR5cGVcbiAgICBsZXQgc2hhZGVyU3RhZ2U6ICh0eXBlb2YgU2hhZGVyVHlwZSlba2V5b2YgdHlwZW9mIFNoYWRlclR5cGVdO1xuICAgIHN3aXRjaCAodGV4dHVyZUluZm8uc3RhZ2UpIHtcbiAgICAgIGNhc2UgJ1ZlcnRleCc6XG4gICAgICAgIHNoYWRlclN0YWdlID0gU2hhZGVyVHlwZS5WZXJ0ZXhTaGFkZXI7XG4gICAgICAgIGJyZWFrO1xuICAgICAgY2FzZSAnRnJhZ21lbnQnOlxuICAgICAgICBzaGFkZXJTdGFnZSA9IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXI7XG4gICAgICAgIGJyZWFrO1xuICAgICAgZGVmYXVsdDogLy8gTmV1dHJhbFxuICAgICAgICBzaGFkZXJTdGFnZSA9IFNoYWRlclR5cGUuVmVydGV4QW5kUGl4ZWxTaGFkZXI7XG4gICAgICAgIGJyZWFrO1xuICAgIH1cblxuICAgIC8vIFNlbGVjdCB0aGUgYXBwcm9wcmlhdGUgZHVtbXkgdGV4dHVyZSBiYXNlZCBvbiB0aGUgZGVmYXVsdFRleHR1cmUgc2V0dGluZ1xuICAgIGxldCBkdW1teVRleHR1cmUgPSBlbmdpbmUuZHVtbXlUZXh0dXJlcy5kdW1teVdoaXRlVGV4dHVyZTtcbiAgICBzd2l0Y2ggKHRleHR1cmVJbmZvLmRlZmF1bHRUZXh0dXJlKSB7XG4gICAgICBjYXNlICdkdW1teUJsYWNrVGV4dHVyZSc6XG4gICAgICAgIGR1bW15VGV4dHVyZSA9IGVuZ2luZS5kdW1teVRleHR1cmVzLmR1bW15QmxhY2tUZXh0dXJlO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgJ2R1bW15Qmx1ZVRleHR1cmUnOlxuICAgICAgICBkdW1teVRleHR1cmUgPSBlbmdpbmUuZHVtbXlUZXh0dXJlcy5kdW1teUJsdWVUZXh0dXJlO1xuICAgICAgICBicmVhaztcbiAgICAgIGRlZmF1bHQ6IC8vIGR1bW15V2hpdGVUZXh0dXJlXG4gICAgICAgIGR1bW15VGV4dHVyZSA9IGVuZ2luZS5kdW1teVRleHR1cmVzLmR1bW15V2hpdGVUZXh0dXJlO1xuICAgICAgICBicmVhaztcbiAgICB9XG5cbiAgICBhZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvLnB1c2goe1xuICAgICAgc2VtYW50aWM6IHRleHR1cmVJbmZvLm5hbWUsXG4gICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkludCxcbiAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlRleHR1cmUyRCxcbiAgICAgIHN0YWdlOiBzaGFkZXJTdGFnZSxcbiAgICAgIGluaXRpYWxWYWx1ZTogWy0xLCBkdW1teVRleHR1cmUsIHNhbXBsZXJdLFxuICAgICAgbWluOiAwLFxuICAgICAgbWF4OiBOdW1iZXIuTUFYX1ZBTFVFLFxuICAgIH0pO1xuICB9XG5cbiAgcmV0dXJuIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm87XG59XG5cbi8qKlxuICogQWRkcyBJQkwgKEltYWdlLUJhc2VkIExpZ2h0aW5nKSByZWxhdGVkIHNlbWFudGljIGluZm8gZm9yIFBCUiBzaGFkaW5nLlxuICpcbiAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlXG4gKiBAcGFyYW0gYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mbyAtIEFycmF5IHRvIGFkZCBzZW1hbnRpYyBpbmZvIHRvXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBhZGRQYnJJYmxTZW1hbnRpY0luZm8oZW5naW5lOiBFbmdpbmUsIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm86IFNoYWRlclNlbWFudGljc0luZm9bXSkge1xuICAvLyBDcmVhdGUgYSBzYW1wbGVyIGZvciBjdWJlIHRleHR1cmVzXG4gIGNvbnN0IHNhbXBsZXIgPSBnZXRTaGFyZWRTYW1wbGVyKGVuZ2luZSwge1xuICAgIG1pbkZpbHRlcjogVGV4dHVyZVBhcmFtZXRlci5MaW5lYXJNaXBtYXBMaW5lYXIsXG4gICAgbWFnRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcixcbiAgICB3cmFwUzogVGV4dHVyZVBhcmFtZXRlci5DbGFtcFRvRWRnZSxcbiAgICB3cmFwVDogVGV4dHVyZVBhcmFtZXRlci5DbGFtcFRvRWRnZSxcbiAgICB3cmFwUjogVGV4dHVyZVBhcmFtZXRlci5DbGFtcFRvRWRnZSxcbiAgfSk7XG5cbiAgY29uc3Qgc2hhZGVyU3RhZ2UgPSBTaGFkZXJUeXBlLlZlcnRleEFuZFBpeGVsU2hhZGVyO1xuXG4gIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8ucHVzaCh7XG4gICAgc2VtYW50aWM6ICdkaWZmdXNlRW52VGV4dHVyZScsXG4gICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5JbnQsXG4gICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVGV4dHVyZUN1YmUsXG4gICAgc3RhZ2U6IHNoYWRlclN0YWdlLFxuICAgIGluaXRpYWxWYWx1ZTogWy0xLCBlbmdpbmUuZHVtbXlUZXh0dXJlcy5kdW1teUJsYWNrQ3ViZVRleHR1cmUsIHNhbXBsZXJdLFxuICAgIG1pbjogMCxcbiAgICBtYXg6IE51bWJlci5NQVhfVkFMVUUsXG4gICAgaXNJbnRlcm5hbFNldHRpbmc6IHRydWUsXG4gIH0pO1xuXG4gIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8ucHVzaCh7XG4gICAgc2VtYW50aWM6ICdzcGVjdWxhckVudlRleHR1cmUnLFxuICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuSW50LFxuICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlRleHR1cmVDdWJlLFxuICAgIHN0YWdlOiBzaGFkZXJTdGFnZSxcbiAgICBpbml0aWFsVmFsdWU6IFstMSwgZW5naW5lLmR1bW15VGV4dHVyZXMuZHVtbXlCbGFja0N1YmVUZXh0dXJlLCBzYW1wbGVyXSxcbiAgICBtaW46IDAsXG4gICAgbWF4OiBOdW1iZXIuTUFYX1ZBTFVFLFxuICAgIGlzSW50ZXJuYWxTZXR0aW5nOiB0cnVlLFxuICB9KTtcblxuICBhZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvLnB1c2goe1xuICAgIHNlbWFudGljOiAnaW52ZXJzZUVudmlyb25tZW50JyxcbiAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkJvb2wsXG4gICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuU2NhbGFyLFxuICAgIHN0YWdlOiBzaGFkZXJTdGFnZSxcbiAgICBpbml0aWFsVmFsdWU6IFNjYWxhci5mcm9tQ29weU51bWJlcigwKSxcbiAgICBtaW46IDAsXG4gICAgbWF4OiAxLFxuICAgIHZhbHVlU3RlcDogMSxcbiAgfSk7XG5cbiAgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mby5wdXNoKHtcbiAgICBzZW1hbnRpYzogJ2libFBhcmFtZXRlcicsXG4gICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5WZWM0LFxuICAgIHN0YWdlOiBzaGFkZXJTdGFnZSxcbiAgICBpbml0aWFsVmFsdWU6IFZlY3RvcjQuZnJvbUNvcHk0KDEsIDEsIDEsIDEpLFxuICAgIG1pbjogMCxcbiAgICBtYXg6IDEwLFxuICAgIHZhbHVlU3RlcDogMC4wMDEsXG4gICAgaXNIaWRkZW5JbkVkaXRvcjogdHJ1ZSxcbiAgfSk7XG5cbiAgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mby5wdXNoKHtcbiAgICBzZW1hbnRpYzogJ2libE1pcExldmVsU2tpcCcsXG4gICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIsXG4gICAgc3RhZ2U6IHNoYWRlclN0YWdlLFxuICAgIGluaXRpYWxWYWx1ZTogU2NhbGFyLmZyb21Db3B5TnVtYmVyKDApLFxuICAgIG1pbjogMCxcbiAgICBtYXg6IDEwLFxuICAgIHZhbHVlU3RlcDogMC4xLFxuICAgIGlzSGlkZGVuSW5FZGl0b3I6IHRydWUsXG4gIH0pO1xuXG4gIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8ucHVzaCh7XG4gICAgc2VtYW50aWM6ICdoZHJpRm9ybWF0JyxcbiAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkludCxcbiAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5WZWMyLFxuICAgIHN0YWdlOiBzaGFkZXJTdGFnZSxcbiAgICBpbml0aWFsVmFsdWU6IFZlY3RvcjIuZnJvbUNvcHkyKDAsIDApLFxuICAgIG1pbjogMCxcbiAgICBtYXg6IDUsXG4gICAgdmFsdWVTdGVwOiAxLFxuICAgIGlzSGlkZGVuSW5FZGl0b3I6IHRydWUsXG4gIH0pO1xuICBhZGRCYWNrQnVmZmVyVGV4dHVyZVNlbWFudGljSW5mbyhlbmdpbmUsIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8sIHNoYWRlclN0YWdlKTtcbn1cblxuLyoqXG4gKiBBZGRzIHRoZSB0cmFuc21pc3Npb24gYmFjayBidWZmZXIgdGV4dHVyZSBzZW1hbnRpYy5cbiAqXG4gKiBUaGUgdGV4dHVyZSBpcyB0aGUgcmVzb2x2ZWQgc2NlbmUgY29sb3Igc3VwcGxpZWQgYnkgRm9yd2FyZFJlbmRlclBpcGVsaW5lIG9uIGVhY2hcbiAqIGZyYW1lIChzZWUgRm9yd2FyZFJlbmRlclBpcGVsaW5lLl9fc2V0dXBSYXltYXJjaGluZ0V4cHJlc3Npb24gYW5kXG4gKiBfX3NldFRyYW5zcGFyZW50RXhwcmVzc2lvbnNGb3JUcmFuc21pc3Npb24pLCBzbyB0aGlzIGlzIG5vdCBhbiBpbnRlcm5hbCBzZXR0aW5nOlxuICogdGhlIHBpcGVsaW5lIGFzc2lnbnMgaXQgdGhyb3VnaCBzZXRUZXh0dXJlUGFyYW1ldGVyIGFuZCB0aGUgbWF0ZXJpYWwgYXV0by1iaW5kcyBpdFxuICogb24gZXZlcnkgZHJhdy5cbiAqXG4gKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZVxuICogQHBhcmFtIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8gLSBBcnJheSB0byBhZGQgc2VtYW50aWMgaW5mbyB0b1xuICogQHBhcmFtIHN0YWdlIC0gU2hhZGVyIHN0YWdlIHRoYXQgZGVjbGFyZXMgdGhlIHRleHR1cmVcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGFkZEJhY2tCdWZmZXJUZXh0dXJlU2VtYW50aWNJbmZvKFxuICBlbmdpbmU6IEVuZ2luZSxcbiAgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mbzogU2hhZGVyU2VtYW50aWNzSW5mb1tdLFxuICBzdGFnZTogU2hhZGVyVHlwZUVudW1cbikge1xuICBjb25zdCBzYW1wbGVyID0gZ2V0U2hhcmVkU2FtcGxlcihlbmdpbmUsIHtcbiAgICBtaW5GaWx0ZXI6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyTWlwbWFwTGluZWFyLFxuICAgIG1hZ0ZpbHRlcjogVGV4dHVyZVBhcmFtZXRlci5MaW5lYXIsXG4gICAgd3JhcFM6IFRleHR1cmVQYXJhbWV0ZXIuQ2xhbXBUb0VkZ2UsXG4gICAgd3JhcFQ6IFRleHR1cmVQYXJhbWV0ZXIuQ2xhbXBUb0VkZ2UsXG4gIH0pO1xuICBhZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvLnB1c2goe1xuICAgIHNlbWFudGljOiAnYmFja0J1ZmZlclRleHR1cmUnLFxuICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuSW50LFxuICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlRleHR1cmUyRCxcbiAgICBzdGFnZSxcbiAgICBpbml0aWFsVmFsdWU6IFstMSwgZW5naW5lLmR1bW15VGV4dHVyZXMuZHVtbXlCbGFja1RleHR1cmUsIHNhbXBsZXJdLFxuICAgIG1pbjogMCxcbiAgICBtYXg6IE51bWJlci5NQVhfVkFMVUUsXG4gIH0pO1xufVxuXG4vKipcbiAqIEFkZHMgU2hlZW4gcmVsYXRlZCBzZW1hbnRpYyBpbmZvIGZvciBQQlIgc2hhZGluZyB3aXRoIHNoZWVuLlxuICogVGhpcyBhZGRzIHRoZSBzaGVlbkx1dFRleHR1cmUgbmVlZGVkIGZvciBzaGVlbiBCUkRGIGNhbGN1bGF0aW9ucy5cbiAqXG4gKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZVxuICogQHBhcmFtIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8gLSBBcnJheSB0byBhZGQgc2VtYW50aWMgaW5mbyB0b1xuICovXG5leHBvcnQgZnVuY3Rpb24gYWRkUGJyU2hlZW5TZW1hbnRpY0luZm8oXG4gIGVuZ2luZTogRW5naW5lLFxuICBhZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvOiBTaGFkZXJTZW1hbnRpY3NJbmZvW10sXG4gIHsgc2hlZW5FbnZJc0ludGVybmFsU2V0dGluZyA9IHRydWUgfTogeyBzaGVlbkVudklzSW50ZXJuYWxTZXR0aW5nPzogYm9vbGVhbiB9ID0ge31cbikge1xuICAvLyBUaGUgTFVUIGltYWdlIGlzIGxvYWRlZCBvbiBkZW1hbmQgc28gYXBwbGljYXRpb25zIHdpdGhvdXQgc2hlZW4gbmV2ZXIgZG93bmxvYWQgaXQuXG4gIGVuZ2luZS5kdW1teVRleHR1cmVzLnJlcXVlc3RTaGVlbkx1dFRleHR1cmUoKTtcblxuICAvLyBDcmVhdGUgYSBzYW1wbGVyIGZvciBzaGVlbiBMVVQgdGV4dHVyZVxuICBjb25zdCBzYW1wbGVyID0gZ2V0U2hhcmVkU2FtcGxlcihlbmdpbmUsIHtcbiAgICBtaW5GaWx0ZXI6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyLFxuICAgIG1hZ0ZpbHRlcjogVGV4dHVyZVBhcmFtZXRlci5MaW5lYXIsXG4gICAgd3JhcFM6IFRleHR1cmVQYXJhbWV0ZXIuQ2xhbXBUb0VkZ2UsXG4gICAgd3JhcFQ6IFRleHR1cmVQYXJhbWV0ZXIuQ2xhbXBUb0VkZ2UsXG4gIH0pO1xuXG4gIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8ucHVzaCh7XG4gICAgc2VtYW50aWM6ICdzaGVlbkx1dFRleHR1cmUnLFxuICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuSW50LFxuICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlRleHR1cmUyRCxcbiAgICBzdGFnZTogU2hhZGVyVHlwZS5WZXJ0ZXhBbmRQaXhlbFNoYWRlcixcbiAgICBpbml0aWFsVmFsdWU6IFstMSwgZW5naW5lLmR1bW15VGV4dHVyZXMuc2hlZW5MdXRUZXh0dXJlLCBzYW1wbGVyXSxcbiAgICBtaW46IDAsXG4gICAgbWF4OiBOdW1iZXIuTUFYX1ZBTFVFLFxuICB9KTtcblxuICAvLyBDcmVhdGUgYSBzYW1wbGVyIGZvciBzaGVlbiBlbnZpcm9ubWVudCB0ZXh0dXJlIChjdWJlIG1hcClcbiAgY29uc3QgY3ViZVNhbXBsZXIgPSBnZXRTaGFyZWRTYW1wbGVyKGVuZ2luZSwge1xuICAgIG1pbkZpbHRlcjogVGV4dHVyZVBhcmFtZXRlci5MaW5lYXJNaXBtYXBMaW5lYXIsXG4gICAgbWFnRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcixcbiAgICB3cmFwUzogVGV4dHVyZVBhcmFtZXRlci5DbGFtcFRvRWRnZSxcbiAgICB3cmFwVDogVGV4dHVyZVBhcmFtZXRlci5DbGFtcFRvRWRnZSxcbiAgICB3cmFwUjogVGV4dHVyZVBhcmFtZXRlci5DbGFtcFRvRWRnZSxcbiAgfSk7XG5cbiAgLy8gQWRkIHNoZWVuRW52VGV4dHVyZSBmb3IgSUJMIHNoZWVuIGNhbGN1bGF0aW9uc1xuICBhZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvLnB1c2goe1xuICAgIHNlbWFudGljOiAnc2hlZW5FbnZUZXh0dXJlJyxcbiAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkludCxcbiAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5UZXh0dXJlQ3ViZSxcbiAgICBzdGFnZTogU2hhZGVyVHlwZS5WZXJ0ZXhBbmRQaXhlbFNoYWRlcixcbiAgICBpc0ludGVybmFsU2V0dGluZzogc2hlZW5FbnZJc0ludGVybmFsU2V0dGluZyxcbiAgICBpbml0aWFsVmFsdWU6IFstMSwgZW5naW5lLmR1bW15VGV4dHVyZXMuZHVtbXlCbGFja0N1YmVUZXh0dXJlLCBjdWJlU2FtcGxlcl0sXG4gICAgbWluOiAwLFxuICAgIG1heDogTnVtYmVyLk1BWF9WQUxVRSxcbiAgfSk7XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUEsU0FBUyxlQUFlLHdCQUF3QjtBQUNoRCxTQUFTLHFCQUFxQjtBQUM5QixTQUFTLHVCQUF1QjtBQUVoQyxTQUFTLGtCQUF1QztBQUNoRCxTQUFTLDZCQUE2QjtBQUV0QyxTQUFTLGNBQWM7QUFDdkIsU0FBUyxlQUFlO0FBQ3hCLFNBQVMsZUFBZTtBQUN4QixTQUFTLGVBQWU7QUFDeEIsU0FBUyxnQkFBZ0I7QUFFekIsU0FBUyx3QkFBd0I7QUFDakMsU0FBUywrQkFBK0I7QUFrQmpDLFNBQVMsOEJBQ2QsUUFDQSxpQkFDQSxnQkFDQSxVQUFrQyxDQUFDLEdBQ25DLGlCQUNBO0FBdENGO0FBdUNFLFFBQU0sT0FBTyxTQUFTLFFBQVEsa0JBQWtCLGNBQWM7QUFDOUQsUUFBTSxlQUFlLFVBQVUsSUFBSTtBQUluQyxRQUFNLGNBQWMsa0JBQWtCLElBQUksSUFBSSxnQkFBZ0IsaUJBQWlCLENBQUMsSUFBSSxvQkFBSSxJQUFZO0FBQ3BHLE1BQUksUUFBUSxPQUFPO0FBQ2pCLGdCQUFZLElBQUksWUFBWTtBQUFBLEVBQzlCLE9BQU87QUFDTCxnQkFBWSxPQUFPLFlBQVk7QUFBQSxFQUNqQztBQUdBLE1BQUksK0JBQStCLFFBQVEsK0JBQ3ZDLENBQUMsR0FBRyxRQUFRLDRCQUE0QixJQUN4QyxDQUFDO0FBRUwsTUFBSSxRQUFRLFlBQVk7QUFDdEIsZ0JBQVksSUFBSSxnQkFBZ0I7QUFDaEMsUUFBSSxRQUFRLFlBQVksT0FBTyxPQUFPLGlCQUFpQixHQUFHO0FBQ3hELGtCQUFZLElBQUksdUJBQXVCO0FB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
