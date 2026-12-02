// src/foundation/helpers/materials/nodeBasedMaterialCommon.ts
import { ProcessApproach, TextureParameter } from "../../definitions/index.js";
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
  if (engine.engineState.currentProcessApproach === ProcessApproach.WebGPU) {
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
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vaGVscGVycy9tYXRlcmlhbHMvbm9kZUJhc2VkTWF0ZXJpYWxDb21tb24udHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7IFByb2Nlc3NBcHByb2FjaCwgVGV4dHVyZVBhcmFtZXRlciB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zJztcbmltcG9ydCB7IENvbXBvbmVudFR5cGUgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9Db21wb25lbnRUeXBlJztcbmltcG9ydCB7IENvbXBvc2l0aW9uVHlwZSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL0NvbXBvc2l0aW9uVHlwZSc7XG5pbXBvcnQgdHlwZSB7IFNoYWRlclNlbWFudGljc0luZm8gfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9TaGFkZXJTZW1hbnRpY3NJbmZvJztcbmltcG9ydCB7IFNoYWRlclR5cGUsIHR5cGUgU2hhZGVyVHlwZUVudW0gfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9TaGFkZXJUeXBlJztcbmltcG9ydCB7IEN1c3RvbU1hdGVyaWFsQ29udGVudCB9IGZyb20gJy4uLy4uL21hdGVyaWFscy9jb250ZW50cy9DdXN0b21NYXRlcmlhbENvbnRlbnQnO1xuaW1wb3J0IHR5cGUgeyBNYXRlcmlhbCB9IGZyb20gJy4uLy4uL21hdGVyaWFscy9jb3JlL01hdGVyaWFsJztcbmltcG9ydCB7IFNjYWxhciB9IGZyb20gJy4uLy4uL21hdGgvU2NhbGFyJztcbmltcG9ydCB7IFZlY3RvcjIgfSBmcm9tICcuLi8uLi9tYXRoL1ZlY3RvcjInO1xuaW1wb3J0IHsgVmVjdG9yNCB9IGZyb20gJy4uLy4uL21hdGgvVmVjdG9yNCc7XG5pbXBvcnQgeyBWZWN0b3JOIH0gZnJvbSAnLi4vLi4vbWF0aC9WZWN0b3JOJztcbmltcG9ydCB7IERhdGFVdGlsIH0gZnJvbSAnLi4vLi4vbWlzYy9EYXRhVXRpbCc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uLy4uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHsgZ2V0U2hhcmVkU2FtcGxlciB9IGZyb20gJy4uLy4uL3RleHR1cmVzL1NhbXBsZXInO1xuaW1wb3J0IHsgcmV1c2VPclJlY3JlYXRlTWF0ZXJpYWwgfSBmcm9tICcuL2NyZWF0ZU1hdGVyaWFsJztcbmltcG9ydCB0eXBlIHsgUGJyVWJlck1hdGVyaWFsT3B0aW9ucyB9IGZyb20gJy4vY3JlYXRlUGJyVWJlck1hdGVyaWFsJztcblxuLyoqXG4gKiBSZXVzZXMgYW4gZXhpc3RpbmcgY3VzdG9tIG1hdGVyaWFsIG9yIHJlY3JlYXRlcyBpdCB3aXRoIG5ldyBzaGFkZXIgY29kZS5cbiAqIFRoaXMgZnVuY3Rpb24gb3B0aW1pemVzIHBlcmZvcm1hbmNlIGJ5IHJldXNpbmcgbWF0ZXJpYWxzIHdoZW4gcG9zc2libGUgd2hpbGUgYWxsb3dpbmcgc2hhZGVyIHVwZGF0ZXMuXG4gKlxuICogQHBhcmFtIGN1cnJlbnRNYXRlcmlhbCAtIFRoZSBleGlzdGluZyBtYXRlcmlhbCB0byBwb3RlbnRpYWxseSByZXVzZVxuICogQHBhcmFtIHZlcnRleFNoYWRlclN0ciAtIFZlcnRleCBzaGFkZXIgc291cmNlIGNvZGUgc3RyaW5nXG4gKiBAcGFyYW0gcGl4ZWxTaGFkZXJTdHIgLSBQaXhlbC9mcmFnbWVudCBzaGFkZXIgc291cmNlIGNvZGUgc3RyaW5nXG4gKiBAcGFyYW0gb3B0aW9ucyAtIENvbmZpZ3VyYXRpb24gb2JqZWN0IGZvciB0aGUgY3VzdG9tIG1hdGVyaWFsXG4gKiBAcGFyYW0gb3B0aW9ucy5tYXhJbnN0YW5jZXNOdW1iZXIgLSBNYXhpbXVtIG51bWJlciBvZiBtYXRlcmlhbCBpbnN0YW5jZXNcbiAqIEBwYXJhbSBvcHRpb25zLmlzU2tpbm5pbmcgLSBFbmFibGUgc2tlbGV0YWwgYW5pbWF0aW9uIHN1cHBvcnRcbiAqIEBwYXJhbSBvcHRpb25zLmlzTGlnaHRpbmcgLSBFbmFibGUgbGlnaHRpbmcgY2FsY3VsYXRpb25zXG4gKiBAcGFyYW0gb3B0aW9ucy5pc01vcnBoaW5nIC0gRW5hYmxlIG1vcnBoIHRhcmdldCBhbmltYXRpb24gc3VwcG9ydFxuICogQHBhcmFtIG9wdGlvbnMuYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mbyAtIEFkZGl0aW9uYWwgc2hhZGVyIHNlbWFudGljIGluZm8gZm9yIHRleHR1cmVzIGV0Yy5cbiAqIEByZXR1cm5zIEEgcmV1c2VkIG9yIG5ld2x5IGNyZWF0ZWQgQ3VzdG9tIE1hdGVyaWFsIGluc3RhbmNlXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiByZXVzZU9yUmVjcmVhdGVDdXN0b21NYXRlcmlhbChcbiAgZW5naW5lOiBFbmdpbmUsXG4gIHZlcnRleFNoYWRlclN0cjogc3RyaW5nLFxuICBwaXhlbFNoYWRlclN0cjogc3RyaW5nLFxuICBvcHRpb25zOiBQYnJVYmVyTWF0ZXJpYWxPcHRpb25zID0ge30sXG4gIGN1cnJlbnRNYXRlcmlhbD86IE1hdGVyaWFsXG4pIHtcbiAgY29uc3QgaGFzaCA9IERhdGFVdGlsLnRvQ1JDMzIodmVydGV4U2hhZGVyU3RyICsgcGl4ZWxTaGFkZXJTdHIpO1xuICBjb25zdCBtYXRlcmlhbE5hbWUgPSBgQ3VzdG9tXyR7aGFzaH1gO1xuXG4gIC8vIENyZWF0ZSBhIGNvcHkgb2YgdGhlIFNldCB0byBhdm9pZCBtdXRhdGluZyB0aGUgb3JpZ2luYWwgbWF0ZXJpYWwncyBzaGFkZXIgZGVmaW5lc1xuICAvLyBpZiB0aGUgbWF0ZXJpYWwgaXMgbm90IGNvbXBhdGlibGUgYW5kIGEgbmV3IG9uZSBuZWVkcyB0byBiZSBjcmVhdGVkXG4gIGNvbnN0IGRlZmluaXRpb25zID0gY3VycmVudE1hdGVyaWFsID8gbmV3IFNldChjdXJyZW50TWF0ZXJpYWwuZ2V0U2hhZGVyRGVmaW5lcygpKSA6IG5ldyBTZXQ8c3RyaW5nPigpO1xuICBpZiAob3B0aW9ucy5pc1Bicikge1xuICAgIGRlZmluaXRpb25zLmFkZCgnUk5fVVNFX1BCUicpO1xuICB9IGVsc2Uge1xuICAgIGRlZmluaXRpb25zLmRlbGV0ZSgnUk5fVVNFX1BCUicpO1xuICB9XG4gIC8vIENyZWF0ZSBhIGxvY2FsIGNvcHkgb2YgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mbyB0byBhdm9pZCBtdXRhdGluZyB0aGUgaW5wdXQgb3B0aW9ucyBvYmplY3QuXG4gIC8vIFRoaXMgcHJldmVudHMgYWNjdW11bGF0aW9uIG9mIGR1cGxpY2F0ZSBzaGFkb3cgZW50cmllcyB3aGVuIHRoZSBzYW1lIG9wdGlvbnMgb2JqZWN0IGlzIHJldXNlZC5cbiAgbGV0IGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8gPSBvcHRpb25zLmFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm9cbiAgICA/IFsuLi5vcHRpb25zLmFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm9dXG4gICAgOiBbXTtcblxuICBpZiAob3B0aW9ucy5pc0xpZ2h0aW5nKSB7XG4gICAgZGVmaW5pdGlvbnMuYWRkKCdSTl9JU19MSUdIVElORycpO1xuICAgIGlmIChvcHRpb25zLmlzU2hhZG93ICYmIGVuZ2luZS5jb25maWcubWF4TGlnaHROdW1iZXIgPiAwKSB7XG4gICAgICBkZWZpbml0aW9ucy5hZGQoJ1JOX1VTRV9TSEFET1dfTUFQUElORycpO1xuXG4gICAgICBjb25zdCBzYW1wbGVyID0gZ2V0U2hhcmVkU2FtcGxlcihlbmdpbmUsIHtcbiAgICAgICAgbWluRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcixcbiAgICAgICAgbWFnRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcixcbiAgICAgICAgd3JhcFM6IFRleHR1cmVQYXJhbWV0ZXIuQ2xhbXBUb0VkZ2UsXG4gICAgICAgIHdyYXBUOiBUZXh0dXJlUGFyYW1ldGVyLkNsYW1wVG9FZGdlLFxuICAgICAgfSk7XG5cbiAgICAgIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8ucHVzaCh7XG4gICAgICAgIHNlbWFudGljOiAnZGVwdGhUZXh0dXJlJyxcbiAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5JbnQsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlRleHR1cmUyREFycmF5LFxuICAgICAgICBzdGFnZTogU2hhZGVyVHlwZS5WZXJ0ZXhBbmRQaXhlbFNoYWRlcixcbiAgICAgICAgaW5pdGlhbFZhbHVlOiBbLTEsIGVuZ2luZS5kdW1teVRleHR1cmVzLmR1bW15RGVwdGhNb21lbnRUZXh0dXJlQXJyYXksIHNhbXBsZXJdLFxuICAgICAgICBtaW46IDAsXG4gICAgICAgIG1heDogTnVtYmVyLk1BWF9WQUxVRSxcbiAgICAgIH0pO1xuICAgICAgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mby5wdXNoKHtcbiAgICAgICAgc2VtYW50aWM6ICdwYXJhYm9sb2lkRGVwdGhUZXh0dXJlJyxcbiAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5JbnQsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlRleHR1cmUyREFycmF5LFxuICAgICAgICBzdGFnZTogU2hhZGVyVHlwZS5WZXJ0ZXhBbmRQaXhlbFNoYWRlcixcbiAgICAgICAgaW5pdGlhbFZhbHVlOiBbLTEsIGVuZ2luZS5kdW1teVRleHR1cmVzLmR1bW15RGVwdGhNb21lbnRUZXh0dXJlQXJyYXksIHNhbXBsZXJdLFxuICAgICAgICBtaW46IDAsXG4gICAgICAgIG1heDogTnVtYmVyLk1BWF9WQUxVRSxcbiAgICAgIH0pO1xuICAgICAgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mby5wdXNoKHtcbiAgICAgICAgc2VtYW50aWM6ICdkZXB0aFRleHR1cmVJbmRleExpc3QnLFxuICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkludCxcbiAgICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuU2NhbGFyQXJyYXksXG4gICAgICAgIGFycmF5TGVuZ3RoOiBlbmdpbmUuY29uZmlnLm1heExpZ2h0TnVtYmVyLFxuICAgICAgICBzdGFnZTogU2hhZGVyVHlwZS5WZXJ0ZXhBbmRQaXhlbFNoYWRlcixcbiAgICAgICAgaXNIaWRkZW5JbkVkaXRvcjogdHJ1ZSxcbiAgICAgICAgaW5pdGlhbFZhbHVlOiBuZXcgVmVjdG9yTihuZXcgSW50MzJBcnJheShlbmdpbmUuY29uZmlnLm1heExpZ2h0TnVtYmVyKSksXG4gICAgICAgIG1pbjogMCxcbiAgICAgICAgbWF4OiBOdW1iZXIuTUFYX1ZBTFVFLFxuICAgICAgICB2YWx1ZVN0ZXA6IDEsXG4gICAgICB9KTtcbiAgICAgIC8vIEJpYXNNYXRyaXggKiBMaWdodFByb2plY3Rpb25NYXRyaXggKiBMaWdodFZpZXdNYXRyaXgsIFNlZTogaHR0cDovL3d3dy5vcGVuZ2wtdHV0b3JpYWwub3JnL2ludGVybWVkaWF0ZS10dXRvcmlhbHMvdHV0b3JpYWwtMTYtc2hhZG93LW1hcHBpbmcvI2Jhc2ljLXNoYWRlclxuICAgICAgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mby5wdXNoKHtcbiAgICAgICAgc2VtYW50aWM6ICdkZXB0aEJpYXNQVicsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLk1hdDRBcnJheSxcbiAgICAgICAgYXJyYXlMZW5ndGg6IGVuZ2luZS5jb25maWcubWF4TGlnaHROdW1iZXIsXG4gICAgICAgIHN0YWdlOiBTaGFkZXJUeXBlLlZlcnRleEFuZFBpeGVsU2hhZGVyLFxuICAgICAgICBpc0hpZGRlbkluRWRpdG9yOiB0cnVlLFxuICAgICAgICBpbml0aWFsVmFsdWU6IG5ldyBWZWN0b3JOKG5ldyBGbG9hdDMyQXJyYXkoZW5naW5lLmNvbmZpZy5tYXhMaWdodE51bWJlciAqIDE2KSksXG4gICAgICAgIG1pbjogMCxcbiAgICAgICAgbWF4OiBOdW1iZXIuTUFYX1ZBTFVFLFxuICAgICAgICB2YWx1ZVN0ZXA6IDAuMDAxLFxuICAgICAgfSk7XG4gICAgICBhZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvLnB1c2goe1xuICAgICAgICBzZW1hbnRpYzogJ3BvaW50TGlnaHRGYXJQbGFuZScsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlNjYWxhckFycmF5LFxuICAgICAgICBhcnJheUxlbmd0aDogZW5naW5lLmNvbmZpZy5tYXhMaWdodE51bWJlcixcbiAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuVmVydGV4QW5kUGl4ZWxTaGFkZXIsXG4gICAgICAgIGlzSGlkZGVuSW5FZGl0b3I6IHRydWUsXG4gICAgICAgIGluaXRpYWxWYWx1ZTogbmV3IFZlY3Rvck4obmV3IEZsb2F0MzJBcnJheShlbmdpbmUuY29uZmlnLm1heExpZ2h0TnVtYmVyKS5maWxsKDEwMDAuMCkpLFxuICAgICAgICBtaW46IDAsXG4gICAgICAgIG1heDogMTAwMDAsXG4gICAgICAgIHZhbHVlU3RlcDogMSxcbiAgICAgIH0pO1xuICAgICAgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mby5wdXNoKHtcbiAgICAgICAgc2VtYW50aWM6ICdwb2ludExpZ2h0U2hhZG93TWFwVXZTY2FsZScsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlNjYWxhcixcbiAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuVmVydGV4QW5kUGl4ZWxTaGFkZXIsXG4gICAgICAgIGlzSGlkZGVuSW5FZGl0b3I6IHRydWUsXG4gICAgICAgIGluaXRpYWxWYWx1ZTogU2NhbGFyLmZyb21Db3B5TnVtYmVyKDAuOTMpLFxuICAgICAgICBtaW46IDAsXG4gICAgICAgIG1heDogMSxcbiAgICAgICAgdmFsdWVTdGVwOiAwLjAwMSxcbiAgICAgIH0pO1xuICAgIH0gZWxzZSB7XG4gICAgICBkZWZpbml0aW9ucy5kZWxldGUoJ1JOX1VTRV9TSEFET1dfTUFQUElORycpO1xuICAgIH1cbiAgfSBlbHNlIHtcbiAgICBkZWZpbml0aW9ucy5kZWxldGUoJ1JOX0lTX0xJR0hUSU5HJyk7XG4gICAgZGVmaW5pdGlvbnMuZGVsZXRlKCdSTl9VU0VfU0hBRE9XX01BUFBJTkcnKTtcbiAgfVxuICBpZiAob3B0aW9ucy5pc1NraW5uaW5nKSB7XG4gICAgZGVmaW5pdGlvbnMuYWRkKCdSTl9JU19TS0lOTklORycpO1xuICB9XG4gIGlmIChvcHRpb25zLmlzTW9ycGhpbmcpIHtcbiAgICBkZWZpbml0aW9ucy5hZGQoJ1JOX0lTX01PUlBISU5HJyk7XG4gIH1cbiAgaWYgKG9wdGlvbnMuaXNPY2NsdXNpb24pIHtcbiAgICBkZWZpbml0aW9ucy5hZGQoJ1JOX1VTRV9PQ0NMVVNJT05fVEVYVFVSRScpO1xuICB9IGVsc2Uge1xuICAgIGRlZmluaXRpb25zLmRlbGV0ZSgnUk5fVVNFX09DQ0xVU0lPTl9URVhUVVJFJyk7XG4gIH1cbiAgaWYgKG9wdGlvbnMudXNlTm9ybWFsVGV4dHVyZSkge1xuICAgIGRlZmluaXRpb25zLmFkZCgnUk5fVVNFX05PUk1BTF9URVhUVVJFJyk7XG4gIH0gZWxzZSB7XG4gICAgZGVmaW5pdGlvbnMuZGVsZXRlKCdSTl9VU0VfTk9STUFMX1RFWFRVUkUnKTtcbiAgfVxuICBpZiAob3B0aW9ucy5pc1NwZWN1bGFyKSB7XG4gICAgZGVmaW5pdGlvbnMuYWRkKCdSTl9VU0VfU1BFQ1VMQVInKTtcbiAgfSBlbHNlIHtcbiAgICBkZWZpbml0aW9ucy5kZWxldGUoJ1JOX1VTRV9TUEVDVUxBUicpO1xuICB9XG4gIGlmIChvcHRpb25zLmlzU2hlZW4pIHtcbiAgICBkZWZpbml0aW9ucy5hZGQoJ1JOX1VTRV9TSEVFTicpO1xuICB9IGVsc2Uge1xuICAgIGRlZmluaXRpb25zLmRlbGV0ZSgnUk5fVVNFX1NIRUVOJyk7XG4gIH1cbiAgaWYgKG9wdGlvbnMuaXNJcmlkZXNjZW5jZSkge1xuICAgIGRlZmluaXRpb25zLmFkZCgnUk5fVVNFX0lSSURFU0NFTkNFJyk7XG4gIH0gZWxzZSB7XG4gICAgZGVmaW5pdGlvbnMuZGVsZXRlKCdSTl9VU0VfSVJJREVTQ0VOQ0UnKTtcbiAgfVxuICBpZiAob3B0aW9ucy5pc0NsZWFyY29hdCkge1xuICAgIGRlZmluaXRpb25zLmFkZCgnUk5fVVNFX0NMRUFSQ09BVCcpO1xuICB9IGVsc2Uge1xuICAgIGRlZmluaXRpb25zLmRlbGV0ZSgnUk5fVVNFX0NMRUFSQ09BVCcpO1xuICB9XG4gIGlmIChvcHRpb25zLmlzVHJhbnNtaXNzaW9uKSB7XG4gICAgZGVmaW5pdGlvbnMuYWRkKCdSTl9VU0VfVFJBTlNNSVNTSU9OJyk7XG4gIH0gZWxzZSB7XG4gICAgZGVmaW5pdGlvbnMuZGVsZXRlKCdSTl9VU0VfVFJBTlNNSVNTSU9OJyk7XG4gIH1cbiAgaWYgKG9wdGlvbnMuaXNWb2x1bWUpIHtcbiAgICBkZWZpbml0aW9ucy5hZGQoJ1JOX1VTRV9WT0xVTUUnKTtcbiAgfSBlbHNlIHtcbiAgICBkZWZpbml0aW9ucy5kZWxldGUoJ1JOX1VTRV9WT0xVTUUnKTtcbiAgfVxuICBpZiAob3B0aW9ucy5pc0FuaXNvdHJvcHkpIHtcbiAgICBkZWZpbml0aW9ucy5hZGQoJ1JOX1VTRV9BTklTT1RST1BZJyk7XG4gIH0gZWxzZSB7XG4gICAgZGVmaW5pdGlvbnMuZGVsZXRlKCdSTl9VU0VfQU5JU09UUk9QWScpO1xuICB9XG4gIGlmIChvcHRpb25zLmlzRGlmZnVzZVRyYW5zbWlzc2lvbikge1xuICAgIGRlZmluaXRpb25zLmFkZCgnUk5fVVNFX0RJRkZVU0VfVFJBTlNNSVNTSU9OJyk7XG4gIH0gZWxzZSB7XG4gICAgZGVmaW5pdGlvbnMuZGVsZXRlKCdSTl9VU0VfRElGRlVTRV9UUkFOU01JU1NJT04nKTtcbiAgfVxuICBpZiAob3B0aW9ucy5pc0Rpc3BlcnNpb24pIHtcbiAgICBkZWZpbml0aW9ucy5hZGQoJ1JOX1VTRV9ESVNQRVJTSU9OJyk7XG4gIH0gZWxzZSB7XG4gICAgZGVmaW5pdGlvbnMuZGVsZXRlKCdSTl9VU0VfRElTUEVSU0lPTicpO1xuICB9XG5cbiAgbGV0IG1hdGVyaWFsQ29udGVudDogQ3VzdG9tTWF0ZXJpYWxDb250ZW50O1xuICBpZiAoZW5naW5lLmVuZ2luZVN0YXRlLmN1cnJlbnRQcm9jZXNzQXBwcm9hY2ggPT09IFByb2Nlc3NBcHByb2FjaC5XZWJHUFUpIHtcbiAgICBtYXRlcmlhbENvbnRlbnQgPSBuZXcgQ3VzdG9tTWF0ZXJpYWxDb250ZW50KGVuZ2luZSwge1xuICAgICAgbmFtZTogbWF0ZXJpYWxOYW1lLFxuICAgICAgaXNTa2lubmluZzogb3B0aW9ucy5pc1NraW5uaW5nID8/IHRydWUsXG4gICAgICBpc0xpZ2h0aW5nOiBvcHRpb25zLmlzTGlnaHRpbmcgPz8gdHJ1ZSxcbiAgICAgIGlzTW9ycGhpbmc6IG9wdGlvbnMuaXNNb3JwaGluZyA/PyB0cnVlLFxuICAgICAgdmVydGV4U2hhZGVyV2ViR3B1OiB7XG4gICAgICAgIGNvZGU6IHZlcnRleFNoYWRlclN0cixcbiAgICAgICAgc2hhZGVyU3RhZ2U6ICd2ZXJ0ZXgnLFxuICAgICAgICBpc0ZyYWdtZW50U2hhZGVyOiBmYWxzZSxcbiAgICAgIH0sXG4gICAgICBwaXhlbFNoYWRlcldlYkdwdToge1xuICAgICAgICBjb2RlOiBwaXhlbFNoYWRlclN0cixcbiAgICAgICAgc2hhZGVyU3RhZ2U6ICdmcmFnbWVudCcsXG4gICAgICAgIGlzRnJhZ21lbnRTaGFkZXI6IHRydWUsXG4gICAgICB9LFxuICAgICAgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mbyxcbiAgICAgIGRlZmluaXRpb25zOiBBcnJheS5mcm9tKGRlZmluaXRpb25zKSxcbiAgICB9KTtcbiAgfSBlbHNlIHtcbiAgICBtYXRlcmlhbENvbnRlbnQgPSBuZXcgQ3VzdG9tTWF0ZXJpYWxDb250ZW50KGVuZ2luZSwge1xuICAgICAgbmFtZTogbWF0ZXJpYWxOYW1lLFxuICAgICAgaXNTa2lubmluZzogb3B0aW9ucy5pc1NraW5uaW5nID8/IHRydWUsXG4gICAgICBpc0xpZ2h0aW5nOiBvcHRpb25zLmlzTGlnaHRpbmcgPz8gdHJ1ZSxcbiAgICAgIGlzTW9ycGhpbmc6IG9wdGlvbnMuaXNNb3JwaGluZyA/PyB0cnVlLFxuICAgICAgdmVydGV4U2hhZGVyOiB7XG4gICAgICAgIGNvZGU6IHZlcnRleFNoYWRlclN0cixcbiAgICAgICAgc2hhZGVyU3RhZ2U6ICd2ZXJ0ZXgnLFxuICAgICAgICBpc0ZyYWdtZW50U2hhZGVyOiBmYWxzZSxcbiAgICAgIH0sXG4gICAgICBwaXhlbFNoYWRlcjoge1xuICAgICAgICBjb2RlOiBwaXhlbFNoYWRlclN0cixcbiAgICAgICAgc2hhZGVyU3RhZ2U6ICdmcmFnbWVudCcsXG4gICAgICAgIGlzRnJhZ21lbnRTaGFkZXI6IHRydWUsXG4gICAgICB9LFxuICAgICAgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mbyxcbiAgICAgIGRlZmluaXRpb25zOiBBcnJheS5mcm9tKGRlZmluaXRpb25zKSxcbiAgICB9KTtcbiAgfVxuXG4gIGNvbnN0IG1hdGVyaWFsID0gcmV1c2VPclJlY3JlYXRlTWF0ZXJpYWwoZW5naW5lLCBtYXRlcmlhbENvbnRlbnQsIG9wdGlvbnMubWF4SW5zdGFuY2VzTnVtYmVyID8/IDEsIGN1cnJlbnRNYXRlcmlhbCk7XG5cbiAgZm9yIChjb25zdCBkZWZpbml0aW9uIG9mIGRlZmluaXRpb25zKSB7XG4gICAgbWF0ZXJpYWwuYWRkU2hhZGVyRGVmaW5lKGRlZmluaXRpb24pO1xuICB9XG5cbiAgcmV0dXJuIG1hdGVyaWFsO1xufVxuXG4vKipcbiAqIFJlc3VsdCBvZiBjcmVhdGluZyBhIG5vZGUtYmFzZWQgY3VzdG9tIG1hdGVyaWFsXG4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgTm9kZUJhc2VkTWF0ZXJpYWxSZXN1bHQge1xuICAvKiogVGhlIGNyZWF0ZWQgb3IgcmV1c2VkIG1hdGVyaWFsICovXG4gIG1hdGVyaWFsOiBNYXRlcmlhbDtcbiAgLyoqIFdoZXRoZXIgdGhlIHNoYWRlciBub2RlIGdyYXBoIGNvbnRhaW5zIGEgUGJyU2hhZGVyIG5vZGUgKi9cbiAgaGFzUGJyU2hhZGVyTm9kZTogYm9vbGVhbjtcbiAgLyoqIFdoZXRoZXIgdGhlIHNoYWRlciBub2RlIGdyYXBoIGNvbnRhaW5zIGEgQ2xhc3NpY1NoYWRlciBub2RlICovXG4gIGhhc0NsYXNzaWNTaGFkZXJOb2RlOiBib29sZWFuO1xufVxuXG4vKipcbiAqIEJ1aWxkcyBTaGFkZXJTZW1hbnRpY0luZm8gYXJyYXkgZm9yIHRleHR1cmVzIHVzZWQgaW4gdGhlIHNoYWRlciBub2RlIGdyYXBoLlxuICpcbiAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlXG4gKiBAcGFyYW0gdGV4dHVyZUluZm9zIC0gQXJyYXkgb2YgdGV4dHVyZSBpbmZvIG9iamVjdHMgY29udGFpbmluZyBuYW1lLCBzdGFnZSwgYW5kIGRlZmF1bHRUZXh0dXJlXG4gKiBAcmV0dXJucyBBcnJheSBvZiBTaGFkZXJTZW1hbnRpY3NJbmZvIGZvciB0ZXh0dXJlc1xuICovXG5leHBvcnQgZnVuY3Rpb24gYnVpbGRUZXh0dXJlU2VtYW50aWNJbmZvKFxuICBlbmdpbmU6IEVuZ2luZSxcbiAgdGV4dHVyZUluZm9zOiB7IG5hbWU6IHN0cmluZzsgc3RhZ2U6IHN0cmluZzsgZGVmYXVsdFRleHR1cmU6IHN0cmluZyB9W11cbik6IFNoYWRlclNlbWFudGljc0luZm9bXSB7XG4gIGNvbnN0IGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm86IFNoYWRlclNlbWFudGljc0luZm9bXSA9IFtdO1xuXG4gIC8vIENyZWF0ZSBhIGRlZmF1bHQgc2FtcGxlciBmb3IgdGV4dHVyZXNcbiAgY29uc3Qgc2FtcGxlciA9IGdldFNoYXJlZFNhbXBsZXIoZW5naW5lLCB7XG4gICAgbWluRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhck1pcG1hcExpbmVhcixcbiAgICBtYWdGaWx0ZXI6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyLFxuICAgIHdyYXBTOiBUZXh0dXJlUGFyYW1ldGVyLlJlcGVhdCxcbiAgICB3cmFwVDogVGV4dHVyZVBhcmFtZXRlci5SZXBlYXQsXG4gIH0pO1xuXG4gIGZvciAoY29uc3QgdGV4dHVyZUluZm8gb2YgdGV4dHVyZUluZm9zKSB7XG4gICAgLy8gTWFwIHNoYWRlciBzdGFnZSBzdHJpbmcgdG8gUmhvZG9uaXRlIFNoYWRlclR5cGVcbiAgICBsZXQgc2hhZGVyU3RhZ2U6ICh0eXBlb2YgU2hhZGVyVHlwZSlba2V5b2YgdHlwZW9mIFNoYWRlclR5cGVdO1xuICAgIHN3aXRjaCAodGV4dHVyZUluZm8uc3RhZ2UpIHtcbiAgICAgIGNhc2UgJ1ZlcnRleCc6XG4gICAgICAgIHNoYWRlclN0YWdlID0gU2hhZGVyVHlwZS5WZXJ0ZXhTaGFkZXI7XG4gICAgICAgIGJyZWFrO1xuICAgICAgY2FzZSAnRnJhZ21lbnQnOlxuICAgICAgICBzaGFkZXJTdGFnZSA9IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXI7XG4gICAgICAgIGJyZWFrO1xuICAgICAgZGVmYXVsdDogLy8gTmV1dHJhbFxuICAgICAgICBzaGFkZXJTdGFnZSA9IFNoYWRlclR5cGUuVmVydGV4QW5kUGl4ZWxTaGFkZXI7XG4gICAgICAgIGJyZWFrO1xuICAgIH1cblxuICAgIC8vIFNlbGVjdCB0aGUgYXBwcm9wcmlhdGUgZHVtbXkgdGV4dHVyZSBiYXNlZCBvbiB0aGUgZGVmYXVsdFRleHR1cmUgc2V0dGluZ1xuICAgIGxldCBkdW1teVRleHR1cmUgPSBlbmdpbmUuZHVtbXlUZXh0dXJlcy5kdW1teVdoaXRlVGV4dHVyZTtcbiAgICBzd2l0Y2ggKHRleHR1cmVJbmZvLmRlZmF1bHRUZXh0dXJlKSB7XG4gICAgICBjYXNlICdkdW1teUJsYWNrVGV4dHVyZSc6XG4gICAgICAgIGR1bW15VGV4dHVyZSA9IGVuZ2luZS5kdW1teVRleHR1cmVzLmR1bW15QmxhY2tUZXh0dXJlO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgJ2R1bW15Qmx1ZVRleHR1cmUnOlxuICAgICAgICBkdW1teVRleHR1cmUgPSBlbmdpbmUuZHVtbXlUZXh0dXJlcy5kdW1teUJsdWVUZXh0dXJlO1xuICAgICAgICBicmVhaztcbiAgICAgIGRlZmF1bHQ6IC8vIGR1bW15V2hpdGVUZXh0dXJlXG4gICAgICAgIGR1bW15VGV4dHVyZSA9IGVuZ2luZS5kdW1teVRleHR1cmVzLmR1bW15V2hpdGVUZXh0dXJlO1xuICAgICAgICBicmVhaztcbiAgICB9XG5cbiAgICBhZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvLnB1c2goe1xuICAgICAgc2VtYW50aWM6IHRleHR1cmVJbmZvLm5hbWUsXG4gICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkludCxcbiAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlRleHR1cmUyRCxcbiAgICAgIHN0YWdlOiBzaGFkZXJTdGFnZSxcbiAgICAgIGluaXRpYWxWYWx1ZTogWy0xLCBkdW1teVRleHR1cmUsIHNhbXBsZXJdLFxuICAgICAgbWluOiAwLFxuICAgICAgbWF4OiBOdW1iZXIuTUFYX1ZBTFVFLFxuICAgIH0pO1xuICB9XG5cbiAgcmV0dXJuIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm87XG59XG5cbi8qKlxuICogQWRkcyBJQkwgKEltYWdlLUJhc2VkIExpZ2h0aW5nKSByZWxhdGVkIHNlbWFudGljIGluZm8gZm9yIFBCUiBzaGFkaW5nLlxuICpcbiAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlXG4gKiBAcGFyYW0gYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mbyAtIEFycmF5IHRvIGFkZCBzZW1hbnRpYyBpbmZvIHRvXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBhZGRQYnJJYmxTZW1hbnRpY0luZm8oZW5naW5lOiBFbmdpbmUsIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm86IFNoYWRlclNlbWFudGljc0luZm9bXSkge1xuICAvLyBDcmVhdGUgYSBzYW1wbGVyIGZvciBjdWJlIHRleHR1cmVzXG4gIGNvbnN0IHNhbXBsZXIgPSBnZXRTaGFyZWRTYW1wbGVyKGVuZ2luZSwge1xuICAgIG1pbkZpbHRlcjogVGV4dHVyZVBhcmFtZXRlci5MaW5lYXJNaXBtYXBMaW5lYXIsXG4gICAgbWFnRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcixcbiAgICB3cmFwUzogVGV4dHVyZVBhcmFtZXRlci5DbGFtcFRvRWRnZSxcbiAgICB3cmFwVDogVGV4dHVyZVBhcmFtZXRlci5DbGFtcFRvRWRnZSxcbiAgICB3cmFwUjogVGV4dHVyZVBhcmFtZXRlci5DbGFtcFRvRWRnZSxcbiAgfSk7XG5cbiAgY29uc3Qgc2hhZGVyU3RhZ2UgPSBTaGFkZXJUeXBlLlZlcnRleEFuZFBpeGVsU2hhZGVyO1xuXG4gIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8ucHVzaCh7XG4gICAgc2VtYW50aWM6ICdkaWZmdXNlRW52VGV4dHVyZScsXG4gICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5JbnQsXG4gICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVGV4dHVyZUN1YmUsXG4gICAgc3RhZ2U6IHNoYWRlclN0YWdlLFxuICAgIGluaXRpYWxWYWx1ZTogWy0xLCBlbmdpbmUuZHVtbXlUZXh0dXJlcy5kdW1teUJsYWNrQ3ViZVRleHR1cmUsIHNhbXBsZXJdLFxuICAgIG1pbjogMCxcbiAgICBtYXg6IE51bWJlci5NQVhfVkFMVUUsXG4gICAgaXNJbnRlcm5hbFNldHRpbmc6IHRydWUsXG4gIH0pO1xuXG4gIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8ucHVzaCh7XG4gICAgc2VtYW50aWM6ICdzcGVjdWxhckVudlRleHR1cmUnLFxuICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuSW50LFxuICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlRleHR1cmVDdWJlLFxuICAgIHN0YWdlOiBzaGFkZXJTdGFnZSxcbiAgICBpbml0aWFsVmFsdWU6IFstMSwgZW5naW5lLmR1bW15VGV4dHVyZXMuZHVtbXlCbGFja0N1YmVUZXh0dXJlLCBzYW1wbGVyXSxcbiAgICBtaW46IDAsXG4gICAgbWF4OiBOdW1iZXIuTUFYX1ZBTFVFLFxuICAgIGlzSW50ZXJuYWxTZXR0aW5nOiB0cnVlLFxuICB9KTtcblxuICBhZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvLnB1c2goe1xuICAgIHNlbWFudGljOiAnaW52ZXJzZUVudmlyb25tZW50JyxcbiAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkJvb2wsXG4gICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuU2NhbGFyLFxuICAgIHN0YWdlOiBzaGFkZXJTdGFnZSxcbiAgICBpbml0aWFsVmFsdWU6IFNjYWxhci5mcm9tQ29weU51bWJlcigwKSxcbiAgICBtaW46IDAsXG4gICAgbWF4OiAxLFxuICAgIHZhbHVlU3RlcDogMSxcbiAgfSk7XG5cbiAgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mby5wdXNoKHtcbiAgICBzZW1hbnRpYzogJ2libFBhcmFtZXRlcicsXG4gICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5WZWM0LFxuICAgIHN0YWdlOiBzaGFkZXJTdGFnZSxcbiAgICBpbml0aWFsVmFsdWU6IFZlY3RvcjQuZnJvbUNvcHk0KDEsIDEsIDEsIDEpLFxuICAgIG1pbjogMCxcbiAgICBtYXg6IDEwLFxuICAgIHZhbHVlU3RlcDogMC4wMDEsXG4gICAgaXNIaWRkZW5JbkVkaXRvcjogdHJ1ZSxcbiAgfSk7XG5cbiAgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mby5wdXNoKHtcbiAgICBzZW1hbnRpYzogJ2libE1pcExldmVsU2tpcCcsXG4gICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIsXG4gICAgc3RhZ2U6IHNoYWRlclN0YWdlLFxuICAgIGluaXRpYWxWYWx1ZTogU2NhbGFyLmZyb21Db3B5TnVtYmVyKDApLFxuICAgIG1pbjogMCxcbiAgICBtYXg6IDEwLFxuICAgIHZhbHVlU3RlcDogMC4xLFxuICAgIGlzSGlkZGVuSW5FZGl0b3I6IHRydWUsXG4gIH0pO1xuXG4gIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8ucHVzaCh7XG4gICAgc2VtYW50aWM6ICdoZHJpRm9ybWF0JyxcbiAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkludCxcbiAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5WZWMyLFxuICAgIHN0YWdlOiBzaGFkZXJTdGFnZSxcbiAgICBpbml0aWFsVmFsdWU6IFZlY3RvcjIuZnJvbUNvcHkyKDAsIDApLFxuICAgIG1pbjogMCxcbiAgICBtYXg6IDUsXG4gICAgdmFsdWVTdGVwOiAxLFxuICAgIGlzSGlkZGVuSW5FZGl0b3I6IHRydWUsXG4gIH0pO1xuICBhZGRCYWNrQnVmZmVyVGV4dHVyZVNlbWFudGljSW5mbyhlbmdpbmUsIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8sIHNoYWRlclN0YWdlKTtcbn1cblxuLyoqXG4gKiBBZGRzIHRoZSB0cmFuc21pc3Npb24gYmFjayBidWZmZXIgdGV4dHVyZSBzZW1hbnRpYy5cbiAqXG4gKiBUaGUgdGV4dHVyZSBpcyB0aGUgcmVzb2x2ZWQgc2NlbmUgY29sb3Igc3VwcGxpZWQgYnkgRm9yd2FyZFJlbmRlclBpcGVsaW5lIG9uIGVhY2hcbiAqIGZyYW1lIChzZWUgRm9yd2FyZFJlbmRlclBpcGVsaW5lLl9fc2V0dXBSYXltYXJjaGluZ0V4cHJlc3Npb24gYW5kXG4gKiBfX3NldFRyYW5zcGFyZW50RXhwcmVzc2lvbnNGb3JUcmFuc21pc3Npb24pLCBzbyB0aGlzIGlzIG5vdCBhbiBpbnRlcm5hbCBzZXR0aW5nOlxuICogdGhlIHBpcGVsaW5lIGFzc2lnbnMgaXQgdGhyb3VnaCBzZXRUZXh0dXJlUGFyYW1ldGVyIGFuZCB0aGUgbWF0ZXJpYWwgYXV0by1iaW5kcyBpdFxuICogb24gZXZlcnkgZHJhdy5cbiAqXG4gKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZVxuICogQHBhcmFtIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8gLSBBcnJheSB0byBhZGQgc2VtYW50aWMgaW5mbyB0b1xuICogQHBhcmFtIHN0YWdlIC0gU2hhZGVyIHN0YWdlIHRoYXQgZGVjbGFyZXMgdGhlIHRleHR1cmVcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGFkZEJhY2tCdWZmZXJUZXh0dXJlU2VtYW50aWNJbmZvKFxuICBlbmdpbmU6IEVuZ2luZSxcbiAgYWRkaXRpb25hbFNoYWRlclNlbWFudGljSW5mbzogU2hhZGVyU2VtYW50aWNzSW5mb1tdLFxuICBzdGFnZTogU2hhZGVyVHlwZUVudW1cbikge1xuICBjb25zdCBzYW1wbGVyID0gZ2V0U2hhcmVkU2FtcGxlcihlbmdpbmUsIHtcbiAgICBtaW5GaWx0ZXI6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyTWlwbWFwTGluZWFyLFxuICAgIG1hZ0ZpbHRlcjogVGV4dHVyZVBhcmFtZXRlci5MaW5lYXIsXG4gICAgd3JhcFM6IFRleHR1cmVQYXJhbWV0ZXIuQ2xhbXBUb0VkZ2UsXG4gICAgd3JhcFQ6IFRleHR1cmVQYXJhbWV0ZXIuQ2xhbXBUb0VkZ2UsXG4gIH0pO1xuICBhZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvLnB1c2goe1xuICAgIHNlbWFudGljOiAnYmFja0J1ZmZlclRleHR1cmUnLFxuICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuSW50LFxuICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlRleHR1cmUyRCxcbiAgICBzdGFnZSxcbiAgICBpbml0aWFsVmFsdWU6IFstMSwgZW5naW5lLmR1bW15VGV4dHVyZXMuZHVtbXlCbGFja1RleHR1cmUsIHNhbXBsZXJdLFxuICAgIG1pbjogMCxcbiAgICBtYXg6IE51bWJlci5NQVhfVkFMVUUsXG4gIH0pO1xufVxuXG4vKipcbiAqIEFkZHMgU2hlZW4gcmVsYXRlZCBzZW1hbnRpYyBpbmZvIGZvciBQQlIgc2hhZGluZyB3aXRoIHNoZWVuLlxuICogVGhpcyBhZGRzIHRoZSBzaGVlbkx1dFRleHR1cmUgbmVlZGVkIGZvciBzaGVlbiBCUkRGIGNhbGN1bGF0aW9ucy5cbiAqXG4gKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZVxuICogQHBhcmFtIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8gLSBBcnJheSB0byBhZGQgc2VtYW50aWMgaW5mbyB0b1xuICovXG5leHBvcnQgZnVuY3Rpb24gYWRkUGJyU2hlZW5TZW1hbnRpY0luZm8oXG4gIGVuZ2luZTogRW5naW5lLFxuICBhZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvOiBTaGFkZXJTZW1hbnRpY3NJbmZvW10sXG4gIHsgc2hlZW5FbnZJc0ludGVybmFsU2V0dGluZyA9IHRydWUgfTogeyBzaGVlbkVudklzSW50ZXJuYWxTZXR0aW5nPzogYm9vbGVhbiB9ID0ge31cbikge1xuICAvLyBUaGUgTFVUIGltYWdlIGlzIGxvYWRlZCBvbiBkZW1hbmQgc28gYXBwbGljYXRpb25zIHdpdGhvdXQgc2hlZW4gbmV2ZXIgZG93bmxvYWQgaXQuXG4gIGVuZ2luZS5kdW1teVRleHR1cmVzLnJlcXVlc3RTaGVlbkx1dFRleHR1cmUoKTtcblxuICAvLyBDcmVhdGUgYSBzYW1wbGVyIGZvciBzaGVlbiBMVVQgdGV4dHVyZVxuICBjb25zdCBzYW1wbGVyID0gZ2V0U2hhcmVkU2FtcGxlcihlbmdpbmUsIHtcbiAgICBtaW5GaWx0ZXI6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyLFxuICAgIG1hZ0ZpbHRlcjogVGV4dHVyZVBhcmFtZXRlci5MaW5lYXIsXG4gICAgd3JhcFM6IFRleHR1cmVQYXJhbWV0ZXIuQ2xhbXBUb0VkZ2UsXG4gICAgd3JhcFQ6IFRleHR1cmVQYXJhbWV0ZXIuQ2xhbXBUb0VkZ2UsXG4gIH0pO1xuXG4gIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm8ucHVzaCh7XG4gICAgc2VtYW50aWM6ICdzaGVlbkx1dFRleHR1cmUnLFxuICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuSW50LFxuICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlRleHR1cmUyRCxcbiAgICBzdGFnZTogU2hhZGVyVHlwZS5WZXJ0ZXhBbmRQaXhlbFNoYWRlcixcbiAgICBpbml0aWFsVmFsdWU6IFstMSwgZW5naW5lLmR1bW15VGV4dHVyZXMuc2hlZW5MdXRUZXh0dXJlLCBzYW1wbGVyXSxcbiAgICBtaW46IDAsXG4gICAgbWF4OiBOdW1iZXIuTUFYX1ZBTFVFLFxuICB9KTtcblxuICAvLyBDcmVhdGUgYSBzYW1wbGVyIGZvciBzaGVlbiBlbnZpcm9ubWVudCB0ZXh0dXJlIChjdWJlIG1hcClcbiAgY29uc3QgY3ViZVNhbXBsZXIgPSBnZXRTaGFyZWRTYW1wbGVyKGVuZ2luZSwge1xuICAgIG1pbkZpbHRlcjogVGV4dHVyZVBhcmFtZXRlci5MaW5lYXJNaXBtYXBMaW5lYXIsXG4gICAgbWFnRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcixcbiAgICB3cmFwUzogVGV4dHVyZVBhcmFtZXRlci5DbGFtcFRvRWRnZSxcbiAgICB3cmFwVDogVGV4dHVyZVBhcmFtZXRlci5DbGFtcFRvRWRnZSxcbiAgICB3cmFwUjogVGV4dHVyZVBhcmFtZXRlci5DbGFtcFRvRWRnZSxcbiAgfSk7XG5cbiAgLy8gQWRkIHNoZWVuRW52VGV4dHVyZSBmb3IgSUJMIHNoZWVuIGNhbGN1bGF0aW9uc1xuICBhZGRpdGlvbmFsU2hhZGVyU2VtYW50aWNJbmZvLnB1c2goe1xuICAgIHNlbWFudGljOiAnc2hlZW5FbnZUZXh0dXJlJyxcbiAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkludCxcbiAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5UZXh0dXJlQ3ViZSxcbiAgICBzdGFnZTogU2hhZGVyVHlwZS5WZXJ0ZXhBbmRQaXhlbFNoYWRlcixcbiAgICBpc0ludGVybmFsU2V0dGluZzogc2hlZW5FbnZJc0ludGVybmFsU2V0dGluZyxcbiAgICBpbml0aWFsVmFsdWU6IFstMSwgZW5naW5lLmR1bW15VGV4dHVyZXMuZHVtbXlCbGFja0N1YmVUZXh0dXJlLCBjdWJlU2FtcGxlcl0sXG4gICAgbWluOiAwLFxuICAgIG1heDogTnVtYmVyLk1BWF9WQUxVRSxcbiAgfSk7XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUEsU0FBUyxpQkFBaUIsd0JBQXdCO0FBQ2xELFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsdUJBQXVCO0FBRWhDLFNBQVMsa0JBQXVDO0FBQ2hELFNBQVMsNkJBQTZCO0FBRXRDLFNBQVMsY0FBYztBQUN2QixTQUFTLGVBQWU7QUFDeEIsU0FBUyxlQUFlO0FBQ3hCLFNBQVMsZUFBZTtBQUN4QixTQUFTLGdCQUFnQjtBQUV6QixTQUFTLHdCQUF3QjtBQUNqQyxTQUFTLCtCQUErQjtBQWtCakMsU0FBUyw4QkFDZCxRQUNBLGlCQUNBLGdCQUNBLFVBQWtDLENBQUMsR0FDbkMsaUJBQ0E7QUF0Q0Y7QUF1Q0UsUUFBTSxPQUFPLFNBQVMsUUFBUSxrQkFBa0IsY0FBYztBQUM5RCxRQUFNLGVBQWUsVUFBVSxJQUFJO0FBSW5DLFFBQU0sY0FBYyxrQkFBa0IsSUFBSSxJQUFJLGdCQUFnQixpQkFBaUIsQ0FBQyxJQUFJLG9CQUFJLElBQVk7QUFDcEcsTUFBSSxRQUFRLE9BQU87QUFDakIsZ0JBQVksSUFBSSxZQUFZO0FBQUEsRUFDOUIsT0FBTztBQUNMLGdCQUFZLE9BQU8sWUFBWTtBQUFBLEVBQ2pDO0FBR0EsTUFBSSwrQkFBK0IsUUFBUSwrQkFDdkMsQ0FBQyxHQUFHLFFBQVEsNEJBQTRCLElBQ3hDLENBQUM7QUFFTCxNQUFJLFFBQVEsWUFBWTtBQUN0QixnQkFBWSxJQUFJLGdCQUFnQjtBQUNoQyxRQUFJLFFBQVEsWUFBWSxPQUFPLE9BQU8saUJBQWlCLEdBQUc7QUFDeEQsa0JBQVksSUFBSSx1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
