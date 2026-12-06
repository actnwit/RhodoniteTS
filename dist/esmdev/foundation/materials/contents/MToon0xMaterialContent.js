// src/foundation/materials/contents/MToon0xMaterialContent.ts
import {
  GL_DST_ALPHA,
  GL_DST_COLOR,
  GL_ONE,
  GL_ONE_MINUS_DST_ALPHA,
  GL_ONE_MINUS_DST_COLOR,
  GL_ONE_MINUS_SRC_ALPHA,
  GL_ONE_MINUS_SRC_COLOR,
  GL_SRC_ALPHA,
  GL_SRC_ALPHA_SATURATE,
  GL_SRC_COLOR,
  GL_ZERO
} from "../../../types/index.js";
import mToonSingleShaderFragment_ from "../../../webgl/shaderity_shaders/MToon0xSingleShader/MToon0xSingleShader.frag.glsl.js";
import mToonSingleShaderVertex_ from "../../../webgl/shaderity_shaders/MToon0xSingleShader/MToon0xSingleShader.vert.glsl.js";
import mToonSingleShaderFragmentWebGpu_ from "../../../webgpu/shaderity_shaders/MToon0xSingleShader/MToon0xSingleShader.frag.wgsl.js";
import mToonSingleShaderVertexWebGpu_ from "../../../webgpu/shaderity_shaders/MToon0xSingleShader/MToon0xSingleShader.vert.wgsl.js";
import { CameraComponent } from "../../components/Camera/CameraComponent.js";
import { WellKnownComponentTIDs } from "../../components/WellKnownComponentTIDs.js";
import { HdriFormat, RenderBackend, TextureParameter } from "../../definitions/index.js";
import { AlphaMode } from "../../definitions/AlphaMode.js";
import { Blend } from "../../definitions/Blend.js";
import { ComponentType } from "../../definitions/ComponentType.js";
import { CompositionType } from "../../definitions/CompositionType.js";
import { ShaderSemantics, ShaderSemanticsClass } from "../../definitions/ShaderSemantics.js";
import { ShaderType } from "../../definitions/ShaderType.js";
import { MutableVector2 } from "../../math/MutableVector2.js";
import { MutableVector4 } from "../../math/MutableVector4.js";
import { Scalar } from "../../math/Scalar.js";
import { Vector3 } from "../../math/Vector3.js";
import { Vector4 } from "../../math/Vector4.js";
import { Sampler } from "../../textures/Sampler.js";
import { AbstractMaterialContent } from "../core/AbstractMaterialContent.js";
var mToonSingleShaderFragment = typeof __RN_WEBGL__ === "undefined" || __RN_WEBGL__ ? mToonSingleShaderFragment_ : void 0;
var mToonSingleShaderVertex = typeof __RN_WEBGL__ === "undefined" || __RN_WEBGL__ ? mToonSingleShaderVertex_ : void 0;
var mToonSingleShaderFragmentWebGpu = typeof __RN_WEBGPU__ === "undefined" || __RN_WEBGPU__ ? mToonSingleShaderFragmentWebGpu_ : void 0;
var mToonSingleShaderVertexWebGpu = typeof __RN_WEBGPU__ === "undefined" || __RN_WEBGPU__ ? mToonSingleShaderVertexWebGpu_ : void 0;
var _MToon0xMaterialContent = class _MToon0xMaterialContent extends AbstractMaterialContent {
  /**
   * Creates a new MToon 0.x material content instance.
   *
   * @param engine - The engine instance
   * @param isOutline - Whether this material is for outline rendering
   * @param materialProperties - VRM material properties from the glTF file
   * @param textures - Array of textures used by the material
   * @param samplers - Array of samplers for texture sampling configuration
   * @param isMorphing - Whether morphing (blend shapes) is enabled
   * @param isSkinning - Whether skeletal animation is enabled
   * @param isLighting - Whether lighting calculations are enabled
   * @param useTangentAttribute - Whether to use tangent attributes for normal mapping
   * @param debugMode - Debug visualization mode (optional)
   * @param makeOutputSrgb - Whether to convert output to sRGB color space
   * @param materialName - Name identifier for the material
   * @param definitions - Additional shader preprocessor definitions
   */
  constructor(engine, isOutline, materialProperties, textures, samplers, isMorphing, isSkinning, isLighting, useTangentAttribute, debugMode, makeOutputSrgb, materialName, definitions) {
    var _a, _b, _c;
    super(materialName, {
      isMorphing,
      isSkinning,
      isLighting
    });
    this.Hr = false;
    this.Dr = {};
    this.Gr = {};
    this.Er = {};
    const shaderSemanticsInfoArray = this.doShaderReflection(
      engine,
      mToonSingleShaderVertex,
      mToonSingleShaderFragment,
      mToonSingleShaderVertexWebGpu,
      mToonSingleShaderFragmentWebGpu,
      definitions
    );
    this.ur = new Sampler(engine, {
      minFilter: TextureParameter.Linear,
      magFilter: TextureParameter.Linear,
      wrapS: TextureParameter.ClampToEdge,
      wrapT: TextureParameter.ClampToEdge,
      wrapR: TextureParameter.ClampToEdge
    });
    this.tr = new Sampler(engine, {
      minFilter: TextureParameter.LinearMipmapLinear,
      magFilter: TextureParameter.Linear,
      wrapS: TextureParameter.ClampToEdge,
      wrapT: TextureParameter.ClampToEdge,
      wrapR: TextureParameter.ClampToEdge
    });
    if (!this.ur.created) {
      this.ur.create();
    }
    if (!this.tr.created) {
      this.tr.create();
    }
    if (materialProperties != null) {
      this.Dr = materialProperties.floatProperties;
      this.Gr = materialProperties.vectorProperties;
      this.Er = JSON.parse(JSON.stringify(materialProperties.textureProperties));
    } else {
      this.Dr._BlendMode = 0;
      this.Dr._BumpScale = 1;
      this.Dr._CullMode = 2;
      this.Dr._Cutoff = 0.5;
      this.Dr._DebugMode = 0;
      this.Dr._DstBlend = 0;
      this.Dr._IndirectLightIntensity = 0.1;
      this.Dr._LightColorAttenuation = 0;
      this.Dr._OutlineColorMode = 0;
      this.Dr._OutlineCullMode = 1;
      this.Dr._OutlineLightingMix = 1;
      this.Dr._OutlineScaledMaxDistance = 1;
      this.Dr._OutlineWidth = 0.5;
      this.Dr._OutlineWidthMode = 0;
      this.Dr._ReceiveShadowRate = 1;
      this.Dr._RimFresnelPower = 1;
      this.Dr._RimLift = 0;
      this.Dr._RimLightingMix = 0;
      this.Dr._ShadeShift = 0;
      this.Dr._ShadeToony = 0.9;
      this.Dr._ShadingGradeRate = 1;
      this.Dr._SrcBlend = 1;
      this.Dr._ZWrite = 1;
      this.Dr._UvAnimScrollX = 0;
      this.Dr._UvAnimScrollY = 0;
      this.Dr._UvAnimRotation = 0;
      this.Gr._Color = [1, 1, 1, 1];
      this.Gr._EmissionColor = [0, 0, 0];
      this.Gr._OutlineColor = [0, 0, 0, 1];
      this.Gr._ShadeColor = [0.97, 0.81, 0.86, 1];
      this.Gr._RimColor = [0, 0, 0];
    }
    if (debugMode) {
      this.Dr._DebugMode = debugMode;
    }
    shaderSemanticsInfoArray.push(
      {
        semantic: "cutoff",
        componentType: ComponentType.Float,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.PixelShader,
        initialValue: Scalar.fromCopyNumber(this.Dr._Cutoff),
        min: 0,
        max: 1,
        valueStep: 1e-3
      },
      {
        semantic: "litColor",
        componentType: ComponentType.Float,
        compositionType: CompositionType.Vec4,
        stage: ShaderType.PixelShader,
        initialValue: Vector4.fromCopyArray(this.Gr._Color),
        min: 0,
        max: 1,
        valueStep: 1e-3
      },
      {
        semantic: "shadeColor",
        componentType: ComponentType.Float,
        compositionType: CompositionType.Vec3,
        stage: ShaderType.PixelShader,
        initialValue: Vector3.fromCopyArray(this.Gr._ShadeColor),
        min: 0,
        max: 1,
        valueStep: 1e-3
      },
      {
        semantic: "bumpScale",
        componentType: ComponentType.Float,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.PixelShader,
        initialValue: Scalar.fromCopyNumber(this.Dr._BumpScale),
        min: 0,
        max: 1,
        valueStep: 1e-3
      },
      {
        semantic: "receiveShadowRate",
        componentType: ComponentType.Float,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.PixelShader,
        initialValue: Scalar.fromCopyNumber(this.Dr._ReceiveShadowRate),
        min: 0,
        max: 1,
        valueStep: 1e-3
      },
      {
        semantic: "shadingGradeRate",
        componentType: ComponentType.Float,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.PixelShader,
        initialValue: Scalar.fromCopyNumber(this.Dr._ShadingGradeRate),
        min: 0,
        max: 1,
        valueStep: 1e-3
      },
      {
        semantic: "shadeShift",
        componentType: ComponentType.Float,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.PixelShader,
        initialValue: Scalar.fromCopyNumber(this.Dr._ShadeShift),
        min: -1,
        max: 1,
        valueStep: 1e-3
      },
      {
        semantic: "shadeToony",
        componentType: ComponentType.Float,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.PixelShader,
        initialValue: Scalar.fromCopyNumber(this.Dr._ShadeToony),
        min: 0,
        max: 1,
        valueStep: 1e-3
      },
      {
        semantic: "lightColorAttenuation",
        componentType: ComponentType.Float,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.PixelShader,
        initialValue: Scalar.fromCopyNumber(this.Dr._LightColorAttenuation),
        min: 0,
        max: 1,
        valueStep: 1e-3
      },
      {
        semantic: "indirectLightIntensity",
        componentType: ComponentType.Float,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.PixelShader,
        initialValue: Scalar.fromCopyNumber(this.Dr._IndirectLightIntensity),
        min: 0,
        max: 1,
        valueStep: 1e-3
      },
      {
        semantic: "rimColor",
        componentType: ComponentType.Float,
        compositionType: CompositionType.Vec3,
        stage: ShaderType.PixelShader,
        initialValue: Vector3.fromCopyArray(this.Gr._RimColor),
        min: 0,
        max: 1,
        valueStep: 1e-3
      },
      {
        semantic: "rimLightingMix",
        componentType: ComponentType.Float,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.PixelShader,
        initialValue: Scalar.fromCopyNumber(this.Dr._RimLightingMix),
        min: 0,
        max: 1,
        valueStep: 1e-3
      },
      {
        semantic: "rimFresnelPower",
        componentType: ComponentType.Float,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.PixelShader,
        initialValue: Scalar.fromCopyNumber(this.Dr._RimFresnelPower),
        min: 0,
        max: 100,
        valueStep: 0.01
      },
      {
        semantic: "rimLift",
        componentType: ComponentType.Float,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.PixelShader,
        initialValue: Scalar.fromCopyNumber(this.Dr._RimLift),
        min: 0,
        max: 1,
        valueStep: 1e-3
      },
      {
        semantic: "cameraUp",
        componentType: ComponentType.Float,
        compositionType: CompositionType.Vec3,
        stage: ShaderType.PixelShader,
        isHiddenInEditor: true,
        soloDatum: true,
        initialValue: Vector3.fromCopyArray([0, 1, 0]),
        min: -1,
        max: 1,
        valueStep: 1e-3
      },
      {
        semantic: "emissionColor",
        componentType: ComponentType.Float,
        compositionType: CompositionType.Vec3,
        stage: ShaderType.PixelShader,
        initialValue: Vector3.fromCopyArray(this.Gr._EmissionColor),
        min: 0,
        max: 1,
        valueStep: 1e-3
      },
      {
        semantic: "uvAnimationScrollXSpeedFactor",
        componentType: ComponentType.Float,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.PixelShader,
        isInternalSetting: false,
        initialValue: Scalar.fromCopyNumber((_a = this.Dr._UvAnimScrollX) != null ? _a : 0),
        min: -10,
        max: 10,
        valueStep: 1e-3
      },
      {
        semantic: "uvAnimationScrollYSpeedFactor",
        componentType: ComponentType.Float,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.PixelShader,
        isInternalSetting: false,
        initialValue: Scalar.fromCopyNumber((_b = this.Dr._UvAnimScrollY) != null ? _b : 0),
        min: -10,
        max: 10,
        valueStep: 1e-3
      },
      {
        semantic: "uvAnimationRotationSpeedFactor",
        componentType: ComponentType.Float,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.PixelShader,
        isInternalSetting: false,
        initialValue: Scalar.fromCopyNumber((_c = this.Dr._UvAnimRotation) != null ? _c : 0),
        min: -10,
        max: 10,
        valueStep: 1e-3
      },
      {
        semantic: "wireframe",
        componentType: ComponentType.Float,
        compositionType: CompositionType.Vec3,
        stage: ShaderType.PixelShader,
        initialValue: Vector3.fromCopyArray([0, 0, 1]),
        min: 0,
        max: 1,
        valueStep: 1e-3
      },
      {
        semantic: "makeOutputSrgb",
        compositionType: CompositionType.Scalar,
        componentType: ComponentType.Bool,
        stage: ShaderType.PixelShader,
        min: 0,
        max: 1,
        valueStep: 1,
        initialValue: Scalar.fromCopyNumber(makeOutputSrgb ? 1 : 0)
      }
    );
    switch (this.Dr._DebugMode) {
      case 1:
        this.Fr += "#define RN_MTOON_DEBUG_NORMAL\n";
        break;
      case 2:
        this.Fr += "#define RN_MTOON_DEBUG_LITSHADERATE\n";
        break;
    }
    if (isOutline) {
      this.Fr += "#define RN_MTOON_IS_OUTLINE\n";
      switch (this.Dr._OutlineWidthMode) {
        case 0:
          this.Fr += "#define RN_MTOON_OUTLINE_NONE\n";
          break;
        case 1:
          this.Fr += "#define RN_MTOON_OUTLINE_WIDTH_WORLD\n";
          break;
        case 2:
          this.Fr += "#define RN_MTOON_OUTLINE_WIDTH_SCREEN\n";
          this.Hr = true;
          break;
      }
      switch (this.Dr._OutlineColorMode) {
        case 0:
          this.Fr += "#define RN_MTOON_OUTLINE_COLOR_FIXED\n";
          break;
        case 1:
          this.Fr += "#define RN_MTOON_OUTLINE_COLOR_MIXED\n";
          break;
      }
      shaderSemanticsInfoArray.push(
        {
          semantic: "outlineWidth",
          componentType: ComponentType.Float,
          compositionType: CompositionType.Scalar,
          stage: ShaderType.VertexShader,
          initialValue: Scalar.fromCopyNumber(this.Dr._OutlineWidth),
          min: 0,
          max: 1,
          valueStep: 1e-3
        },
        {
          semantic: "outlineScaledMaxDistance",
          componentType: ComponentType.Float,
          compositionType: CompositionType.Scalar,
          stage: ShaderType.VertexShader,
          initialValue: Scalar.fromCopyNumber(this.Dr._OutlineScaledMaxDistance),
          min: 0,
          max: 10,
          valueStep: 1e-3
        },
        {
          semantic: "outlineColor",
          componentType: ComponentType.Float,
          compositionType: CompositionType.Vec3,
          stage: ShaderType.PixelShader,
          initialValue: Vector4.fromCopyArray(this.Gr._OutlineColor),
          min: 0,
          max: 1,
          valueStep: 1e-3
        },
        {
          semantic: "outlineLightingMix",
          componentType: ComponentType.Float,
          compositionType: CompositionType.Scalar,
          stage: ShaderType.PixelShader,
          initialValue: Scalar.fromCopyNumber(this.Dr._OutlineLightingMix),
          min: 0,
          max: 1,
          valueStep: 1e-3
        },
        {
          semantic: "aspect",
          componentType: ComponentType.Float,
          compositionType: CompositionType.Scalar,
          stage: ShaderType.VertexShader,
          isInternalSetting: true,
          soloDatum: true,
          initialValue: Scalar.fromCopyNumber(1),
          min: 0.1,
          max: 10,
          valueStep: 1e-3
        }
      );
    }
    if (isLighting) {
      this.Fr += "#define RN_IS_LIGHTING\n";
    }
    if (isSkinning) {
      this.Fr += "#define RN_IS_SKINNING\n";
    }
    if (isMorphing) {
      this.Fr += "#define RN_IS_MORPHING\n";
    }
    if (useTangentAttribute) {
      this.Fr += "#define RN_USE_TANGENT_ATTRIBUTE\n";
    }
    if (this.Er._BumpMap >= 0) {
      this.Fr += "#define RN_MTOON_HAS_BUMPMAP\n";
    }
    if (this.Er._OutlineWidthTexture >= 0) {
      this.Fr += "#define RN_MTOON_HAS_OUTLINE_WIDTH_TEXTURE\n";
    }
    textures = [engine.dummyTextures.dummyWhiteTexture, engine.dummyTextures.dummyBlackTexture];
    this.Er._BumpMap = 0;
    this.Er._EmissionMap = 1;
    this.Er._MainTex = 0;
    this.Er._OutlineWidthTexture = 0;
    this.Er._UvAnimMaskTexture = 0;
    this.Er._ReceiveShadowTexture = 0;
    this.Er._RimTexture = 1;
    this.Er._ShadeTexture = 0;
    this.Er._ShadingGradeTexture = 0;
    this.Er._SphereAdd = 1;
    this.Ir(textures, samplers, shaderSemanticsInfoArray, isOutline);
    this.setShaderSemanticsInfoArray(shaderSemanticsInfoArray);
  }
  /**
   * Sets up dummy textures and their associated shader semantics information.
   * This method configures default texture bindings for various MToon texture slots
   * and adds corresponding shader semantics entries.
   *
   * @param textures - Array of available textures
   * @param samplers - Array of texture samplers
   * @param shaderSemanticsInfoArray - Array to populate with shader semantics information
   * @param isOutline - Whether outline textures should be included
   * @private
   */
  Ir(textures, samplers, shaderSemanticsInfoArray, isOutline) {
    shaderSemanticsInfoArray.push(
      {
        semantic: "litColorTexture",
        componentType: ComponentType.Int,
        compositionType: CompositionType.Texture2D,
        stage: ShaderType.PixelShader,
        initialValue: [1, textures[this.Er._MainTex], samplers[this.Er._MainTex]],
        min: 0,
        max: Number.MAX_SAFE_INTEGER
      },
      {
        semantic: "shadeColorTexture",
        componentType: ComponentType.Int,
        compositionType: CompositionType.Texture2D,
        stage: ShaderType.PixelShader,
        initialValue: [
          2,
          textures[this.Er._ShadeTexture],
          samplers[this.Er._ShadeTexture]
        ],
        min: 0,
        max: Number.MAX_SAFE_INTEGER
      },
      {
        semantic: "receiveShadowTexture",
        componentType: ComponentType.Int,
        compositionType: CompositionType.Texture2D,
        stage: ShaderType.PixelShader,
        initialValue: [
          3,
          textures[this.Er._ReceiveShadowTexture],
          samplers[this.Er._ReceiveShadowTexture]
        ],
        min: 0,
        max: Number.MAX_SAFE_INTEGER
      },
      {
        semantic: "shadingGradeTexture",
        componentType: ComponentType.Int,
        compositionType: CompositionType.Texture2D,
        stage: ShaderType.PixelShader,
        initialValue: [
          4,
          textures[this.Er._ShadingGradeTexture],
          samplers[this.Er._ShadingGradeTexture]
        ],
        min: 0,
        max: Number.MAX_SAFE_INTEGER
      },
      {
        semantic: "rimTexture",
        componentType: ComponentType.Int,
        compositionType: CompositionType.Texture2D,
        stage: ShaderType.PixelShader,
        initialValue: [
          5,
          textures[this.Er._RimTexture],
          samplers[this.Er._RimTexture]
        ],
        min: 0,
        max: Number.MAX_SAFE_INTEGER
      },
      {
        semantic: "matCapTexture",
        componentType: ComponentType.Int,
        compositionType: CompositionType.Texture2D,
        stage: ShaderType.PixelShader,
        initialValue: [9, textures[this.Er._SphereAdd], samplers[this.Er._SphereAdd]],
        min: 0,
        max: Number.MAX_SAFE_INTEGER
      },
      {
        semantic: "emissionTexture",
        componentType: ComponentType.Int,
        compositionType: CompositionType.Texture2D,
        stage: ShaderType.PixelShader,
        initialValue: [
          10,
          textures[this.Er._EmissionMap],
          samplers[this.Er._EmissionMap]
        ],
        min: 0,
        max: Number.MAX_SAFE_INTEGER
      }
    );
    shaderSemanticsInfoArray.push(
      {
        // number 0 of texture is the data Texture
        semantic: "normalTexture",
        componentType: ComponentType.Int,
        compositionType: CompositionType.Texture2D,
        stage: ShaderType.PixelShader,
        initialValue: [11, textures[this.Er._BumpMap], samplers[this.Er._BumpMap]],
        min: 0,
        max: Number.MAX_SAFE_INTEGER
      },
      {
        semantic: "uvAnimationMaskTexture",
        componentType: ComponentType.Int,
        compositionType: CompositionType.Texture2D,
        stage: ShaderType.PixelShader,
        initialValue: [
          12,
          textures[this.Er._UvAnimMaskTexture],
          samplers[this.Er._UvAnimMaskTexture]
        ],
        min: 0,
        max: Number.MAX_SAFE_INTEGER
      }
    );
    if (isOutline) {
      shaderSemanticsInfoArray.push({
        semantic: "outlineWidthTexture",
        componentType: ComponentType.Int,
        compositionType: CompositionType.Texture2D,
        stage: ShaderType.VertexShader,
        initialValue: [
          13,
          textures[this.Er._OutlineWidthTexture],
          samplers[this.Er._OutlineWidthTexture]
        ],
        min: 0,
        max: Number.MAX_SAFE_INTEGER
      });
    }
  }
  /**
   * Configures material parameters based on MToon properties.
   * This method sets up blending modes, culling, and other rendering states
   * based on the material's MToon properties.
   *
   * @param material - The material instance to configure
   * @param isOutline - Whether this is an outline material
   */
  setMaterialParameters(engine, material, isOutline) {
    if (this.Dr._BlendMode !== 0) {
      switch (this.Dr._BlendMode) {
        case 1:
          this.Fr += "#define RN_ALPHATEST_ON\n";
          material.alphaMode = AlphaMode.Mask;
          break;
        case 2:
          this.Fr += "#define RN_ALPHABLEND_ON\n";
          material.alphaMode = AlphaMode.Blend;
          break;
        case 3:
          this.Fr += "#define RN_ALPHABLEND_ON\n";
          material.alphaMode = AlphaMode.Blend;
          break;
      }
      const blendEquationMode = 32774;
      const blendEquationModeAlpha = _MToon0xMaterialContent.Jr(engine);
      const blendFuncSrcFactor = _MToon0xMaterialContent.unityBlendEnumCorrespondence(this.Dr._SrcBlend);
      const blendFuncDstFactor = _MToon0xMaterialContent.unityBlendEnumCorrespondence(this.Dr._DstBlend);
      material.setBlendEquationMode(
        Blend.from(blendEquationMode),
        blendEquationModeAlpha != null ? Blend.from(blendEquationModeAlpha) : void 0
      );
      material.setBlendFuncFactor(Blend.from(blendFuncSrcFactor), Blend.from(blendFuncDstFactor));
    }
    if (isOutline) {
      switch (this.Dr._OutlineCullMode) {
        case 0:
          material.cullFace = false;
          break;
        case 1:
          material.cullFace = true;
          material.cullFaceBack = false;
          break;
        case 2:
          material.cullFace = true;
          material.cullFaceBack = true;
          break;
      }
    } else {
      switch (this.Dr._CullMode) {
        case 0:
          material.cullFace = false;
          break;
        case 1:
          material.cullFace = true;
          material.cullFaceBack = false;
          break;
        case 2:
          material.cullFace = true;
          material.cullFaceBack = true;
          break;
      }
    }
    material.zWriteWhenBlend = this.Dr._ZWrite === 1;
  }
  /**
   * Gets the usable blend equation mode for alpha blending.
   * This method determines the appropriate blend equation mode based on
   * the current rendering API and available extensions.
   *
   * @param engine - The engine instance
   * @returns The blend equation mode for alpha channel
   * @private
   */
  static Jr(engine) {
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      return 32776;
    }
    const webGLResourceRepository = engine.webglResourceRepository;
    const glw = webGLResourceRepository.currentWebGLContextWrapper;
    const gl = glw.getRawContextAsWebGL2();
    if (glw.isWebGL2) {
      return gl.MAX;
    }
    if (glw.webgl1ExtBM) {
      return glw.webgl1ExtBM.MAX_EXT;
    }
    return gl.FUNC_ADD;
  }
  /**
   * Sets internal shader parameters for WebGPU rendering.
   * This method configures camera-related and IBL (Image-Based Lighting) parameters
   * that are managed internally by the material system.
   *
   * @param params - Object containing material and rendering arguments
   * @param params.material - The material instance to configure
   * @param params.args - WebGPU rendering arguments
   */
  _setInternalSettingParametersToGpuWebGpu({
    engine,
    material,
    args
  }) {
    let cameraComponent = engine.componentRepository.getComponentFromComponentTID(
      WellKnownComponentTIDs.CameraComponentTID,
      args.cameraComponentSid
    );
    material.setParameter("cameraUp", cameraComponent.upInner);
    if (this.Hr) {
      material.setParameter("aspect", cameraComponent.aspect);
    }
    const {
      mipmapLevelNumber,
      iblMipLevelSkip,
      meshRenderComponent,
      diffuseHdriType,
      specularHdriType,
      diffuseContribution,
      specularContribution
    } = _MToon0xMaterialContent.xr(args);
    const tmp_vector4 = AbstractMaterialContent.zr;
    tmp_vector4.x = mipmapLevelNumber;
    tmp_vector4.y = diffuseContribution;
    tmp_vector4.z = specularContribution;
    tmp_vector4.w = meshRenderComponent.rotationOfCubeMap;
    material.setParameter("iblParameter", tmp_vector4);
    material.setParameter("iblMipLevelSkip", iblMipLevelSkip);
    const tmp_vector2 = AbstractMaterialContent.Ar;
    tmp_vector2.x = diffuseHdriType;
    tmp_vector2.y = specularHdriType;
    material.setParameter("hdriFormat", tmp_vector2);
    const meshRendererComponent = args.entity.tryToGetMeshRenderer();
    if (meshRendererComponent != null && meshRendererComponent.diffuseCubeMap != null && meshRendererComponent.specularCubeMap != null) {
      const iblParameterVec4 = MutableVector4.zero();
      const hdriFormatVec2 = MutableVector2.zero();
      iblParameterVec4.x = meshRendererComponent.specularCubeMap.mipmapLevelNumber;
      iblParameterVec4.y = meshRendererComponent.diffuseCubeMapContribution;
      iblParameterVec4.z = meshRendererComponent.specularCubeMapContribution;
      iblParameterVec4.w = meshRendererComponent.rotationOfCubeMap;
      material.setParameter("iblParameter", iblParameterVec4);
      material.setParameter("iblMipLevelSkip", meshRendererComponent.specularCubeMap.iblMipLevelSkip);
      hdriFormatVec2.x = meshRendererComponent.diffuseCubeMap.hdriFormat.index;
      hdriFormatVec2.y = meshRendererComponent.specularCubeMap.hdriFormat.index;
      material.setParameter("hdriFormat", hdriFormatVec2);
    }
  }
  /**
   * Sets shader-specific internal parameters for WebGL rendering.
   * This method is called once per shader program and sets up
   * IBL environment textures and other program-level uniforms.
   *
   * @param params - Object containing rendering parameters
   * @param params.shaderProgram - The WebGL shader program
   * @param params.args - WebGL rendering arguments
   */
  _setInternalSettingParametersToGpuWebGLPerShaderProgram({
    engine,
    material,
    shaderProgram,
    args
  }) {
    var _a;
    const webglResourceRepository = engine.webglResourceRepository;
    const diffuseEnv = material.getTextureParameter(ShaderSemantics.DiffuseEnvTexture.str);
    if (diffuseEnv != null) {
      const diffuseEnvSlot = diffuseEnv[0];
      if ((_a = args.diffuseCube) == null ? void 0 : _a.isTextureReady) {
        webglResourceRepository.setUniform1iForTexture(shaderProgram, ShaderSemantics.DiffuseEnvTexture.str, [
          diffuseEnvSlot,
          args.diffuseCube,
          this.ur
        ]);
      } else {
        webglResourceRepository.setUniform1iForTexture(shaderProgram, ShaderSemantics.DiffuseEnvTexture.str, [
          diffuseEnvSlot,
          engine.dummyTextures.dummyBlackCubeTexture
        ]);
      }
    }
  }
  /**
   * Sets material-specific internal parameters for WebGL rendering.
   * This method is called per material and configures matrices, lighting,
   * morphing, skinning, and other per-material uniforms.
   *
   * @param params - Object containing rendering parameters
   * @param params.engine - The engine instance
   * @param params.material - The material instance
   * @param params.shaderProgram - The WebGL shader program
   * @param params.firstTime - Whether this is the first time setup
   * @param params.args - WebGL rendering arguments
   */
  _setInternalSettingParametersToGpuWebGLPerMaterial({
    engine,
    material,
    shaderProgram,
    firstTime,
    args
  }) {
    let cameraComponent = args.renderPass.cameraComponent;
    if (cameraComponent == null) {
      cameraComponent = engine.componentRepository.getComponent(
        CameraComponent,
        CameraComponent.getCurrent(engine)
      );
    }
    material.setParameter("cameraUp", cameraComponent.upInner);
    if (this.Hr) {
      material.setParameter("aspect", cameraComponent.aspect);
    }
    const {
      mipmapLevelNumber,
      iblMipLevelSkip,
      meshRenderComponent,
      diffuseHdriType,
      specularHdriType,
      diffuseContribution,
      specularContribution
    } = _MToon0xMaterialContent.xr(args);
    const tmp_vector4 = AbstractMaterialContent.zr;
    tmp_vector4.x = mipmapLevelNumber;
    tmp_vector4.y = diffuseContribution;
    tmp_vector4.z = specularContribution;
    tmp_vector4.w = meshRenderComponent.rotationOfCubeMap;
    material.setParameter("iblParameter", tmp_vector4);
    material.setParameter("iblMipLevelSkip", iblMipLevelSkip);
    const tmp_vector2 = AbstractMaterialContent.Ar;
    tmp_vector2.x = diffuseHdriType;
    tmp_vector2.y = specularHdriType;
    material.setParameter("hdriFormat", tmp_vector2);
    this.setMorphInfo(engine, shaderProgram, args.primitive);
  }
  /**
   * Converts Unity blend mode enum values to corresponding WebGL blend constants.
   * This method maps Unity's blend mode enumeration to the appropriate
   * WebGL blend function constants for proper alpha blending.
   *
   * @param enumNumber - Unity blend mode enum value
   * @returns Corresponding WebGL blend constant
   */
  static unityBlendEnumCorrespondence(enumNumber) {
    let result = GL_ZERO;
    switch (enumNumber) {
      case 0:
        result = GL_ZERO;
        break;
      case 1:
        result = GL_ONE;
        break;
      case 2:
        result = GL_DST_COLOR;
        break;
      case 3:
        result = GL_SRC_COLOR;
        break;
      case 4:
        result = GL_ONE_MINUS_DST_COLOR;
        break;
      case 5:
        result = GL_SRC_ALPHA;
        break;
      case 6:
        result = GL_ONE_MINUS_SRC_COLOR;
        break;
      case 7:
        result = GL_DST_ALPHA;
        break;
      case 8:
        result = GL_ONE_MINUS_DST_ALPHA;
        break;
      case 9:
        result = GL_SRC_ALPHA_SATURATE;
        break;
      case 10:
        result = GL_ONE_MINUS_SRC_ALPHA;
        break;
    }
    return result;
  }
  /**
   * Sets up HDRI (High Dynamic Range Imaging) parameters for IBL.
   * This method extracts and prepares HDRI-related parameters from the
   * rendering arguments for use in image-based lighting calculations.
   *
   * @param args - WebGL or WebGPU rendering arguments
   * @returns Object containing HDRI parameters
   * @private
   */
  static xr(args) {
    let mipmapLevelNumber = 1;
    let iblMipLevelSkip = 0;
    if (args.specularCube) {
      mipmapLevelNumber = args.specularCube.mipmapLevelNumber;
      iblMipLevelSkip = args.specularCube.iblMipLevelSkip;
    }
    const meshRenderComponent = args.entity.getMeshRenderer();
    let diffuseHdriType = HdriFormat.LDR_SRGB.index;
    let specularHdriType = HdriFormat.LDR_SRGB.index;
    if (meshRenderComponent.diffuseCubeMap) {
      diffuseHdriType = meshRenderComponent.diffuseCubeMap.hdriFormat.index;
    }
    if (meshRenderComponent.specularCubeMap) {
      specularHdriType = meshRenderComponent.specularCubeMap.hdriFormat.index;
    }
    const diffuseContribution = meshRenderComponent.diffuseCubeMap != null ? meshRenderComponent.diffuseCubeMapContribution : 0;
    const specularContribution = meshRenderComponent.specularCubeMap != null ? meshRenderComponent.specularCubeMapContribution : 0;
    return {
      mipmapLevelNumber,
      iblMipLevelSkip,
      meshRenderComponent,
      diffuseHdriType,
      specularHdriType,
      diffuseContribution,
      specularContribution
    };
  }
};
_MToon0xMaterialContent._Cutoff = new ShaderSemanticsClass({ str: "cutoff" });
_MToon0xMaterialContent._Color = new ShaderSemanticsClass({ str: "litColor" });
_MToon0xMaterialContent._ShadeColor = new ShaderSemanticsClass({ str: "shadeColor" });
_MToon0xMaterialContent._litColorTexture = new ShaderSemanticsClass({ str: "litColorTexture" });
_MToon0xMaterialContent._shadeColorTexture = new ShaderSemanticsClass({
  str: "shadeColorTexture"
});
_MToon0xMaterialContent._BumpScale = new ShaderSemanticsClass({ str: "normalScale" });
_MToon0xMaterialContent._normalTexture = new ShaderSemanticsClass({ str: "normalTexture" });
_MToon0xMaterialContent._ReceiveShadowRate = new ShaderSemanticsClass({
  str: "receiveShadowRate"
});
_MToon0xMaterialContent._receiveShadowTexture = new ShaderSemanticsClass({
  str: "receiveShadowTexture"
});
_MToon0xMaterialContent._ShadingGradeRate = new ShaderSemanticsClass({
  str: "shadingGradeRate"
});
_MToon0xMaterialContent._shadingGradeTexture = new ShaderSemanticsClass({
  str: "shadingGradeTexture"
});
_MToon0xMaterialContent._ShadeShift = new ShaderSemanticsClass({ str: "shadeShift" });
_MToon0xMaterialContent._ShadeToony = new ShaderSemanticsClass({ str: "shadeToony" });
_MToon0xMaterialContent._LightColorAttenuation = new ShaderSemanticsClass({
  str: "lightColorAttenuation"
});
_MToon0xMaterialContent._AmbientColor = new ShaderSemanticsClass({
  str: "ambientColor"
});
_MToon0xMaterialContent._IndirectLightIntensity = new ShaderSemanticsClass({
  str: "indirectLightIntensity"
});
_MToon0xMaterialContent._rimTexture = new ShaderSemanticsClass({ str: "rimTexture" });
_MToon0xMaterialContent._RimColor = new ShaderSemanticsClass({ str: "rimColor" });
_MToon0xMaterialContent._RimLightingMix = new ShaderSemanticsClass({
  str: "rimLightingMix"
});
_MToon0xMaterialContent._RimFresnelPower = new ShaderSemanticsClass({
  str: "rimFresnelPower"
});
_MToon0xMaterialContent._RimLift = new ShaderSemanticsClass({ str: "rimLift" });
_MToon0xMaterialContent._matCapTexture = new ShaderSemanticsClass({ str: "matCapTexture" });
_MToon0xMaterialContent._EmissionColor = new ShaderSemanticsClass({
  str: "emissionColor"
});
_MToon0xMaterialContent._emissionTexture = new ShaderSemanticsClass({
  str: "emissionTexture"
});
_MToon0xMaterialContent._OutlineWidthTexture = new ShaderSemanticsClass({
  str: "outlineWidthTexture"
});
_MToon0xMaterialContent._OutlineWidth = new ShaderSemanticsClass({
  str: "outlineWidth"
});
_MToon0xMaterialContent._OutlineScaledMaxDistance = new ShaderSemanticsClass({
  str: "outlineScaledMaxDistance"
});
_MToon0xMaterialContent._OutlineColor = new ShaderSemanticsClass({
  str: "outlineColor"
});
_MToon0xMaterialContent._OutlineLightingMix = new ShaderSemanticsClass({
  str: "outlineLightingMix"
});
_MToon0xMaterialContent.Aspect = new ShaderSemanticsClass({ str: "aspect" });
_MToon0xMaterialContent.CameraUp = new ShaderSemanticsClass({ str: "cameraUp" });
var MToon0xMaterialContent = _MToon0xMaterialContent;
export {
  MToon0xMaterialContent
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vbWF0ZXJpYWxzL2NvbnRlbnRzL01Ub29uMHhNYXRlcmlhbENvbnRlbnQudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7XG4gIEdMX0RTVF9BTFBIQSxcbiAgR0xfRFNUX0NPTE9SLFxuICBHTF9PTkUsXG4gIEdMX09ORV9NSU5VU19EU1RfQUxQSEEsXG4gIEdMX09ORV9NSU5VU19EU1RfQ09MT1IsXG4gIEdMX09ORV9NSU5VU19TUkNfQUxQSEEsXG4gIEdMX09ORV9NSU5VU19TUkNfQ09MT1IsXG4gIEdMX1NSQ19BTFBIQSxcbiAgR0xfU1JDX0FMUEhBX1NBVFVSQVRFLFxuICBHTF9TUkNfQ09MT1IsXG4gIEdMX1pFUk8sXG4gIHR5cGUgVnJtMHhNYXRlcmlhbFByb3BlcnR5LFxufSBmcm9tICcuLi8uLi8uLi90eXBlcyc7XG5pbXBvcnQgdHlwZSB7IEFycmF5MywgQXJyYXk0LCBDb3VudCB9IGZyb20gJy4uLy4uLy4uL3R5cGVzL0NvbW1vblR5cGVzJztcbmltcG9ydCBtVG9vblNpbmdsZVNoYWRlckZyYWdtZW50XyBmcm9tICcuLi8uLi8uLi93ZWJnbC9zaGFkZXJpdHlfc2hhZGVycy9NVG9vbjB4U2luZ2xlU2hhZGVyL01Ub29uMHhTaW5nbGVTaGFkZXIuZnJhZy5nbHNsJztcbmltcG9ydCBtVG9vblNpbmdsZVNoYWRlclZlcnRleF8gZnJvbSAnLi4vLi4vLi4vd2ViZ2wvc2hhZGVyaXR5X3NoYWRlcnMvTVRvb24weFNpbmdsZVNoYWRlci9NVG9vbjB4U2luZ2xlU2hhZGVyLnZlcnQuZ2xzbCc7XG5pbXBvcnQgdHlwZSB7IFJlbmRlcmluZ0FyZ1dlYkdMLCBSZW5kZXJpbmdBcmdXZWJHcHUgfSBmcm9tICcuLi8uLi8uLi93ZWJnbC90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgbVRvb25TaW5nbGVTaGFkZXJGcmFnbWVudFdlYkdwdV8gZnJvbSAnLi4vLi4vLi4vd2ViZ3B1L3NoYWRlcml0eV9zaGFkZXJzL01Ub29uMHhTaW5nbGVTaGFkZXIvTVRvb24weFNpbmdsZVNoYWRlci5mcmFnLndnc2wnO1xuaW1wb3J0IG1Ub29uU2luZ2xlU2hhZGVyVmVydGV4V2ViR3B1XyBmcm9tICcuLi8uLi8uLi93ZWJncHUvc2hhZGVyaXR5X3NoYWRlcnMvTVRvb24weFNpbmdsZVNoYWRlci9NVG9vbjB4U2luZ2xlU2hhZGVyLnZlcnQud2dzbCc7XG5pbXBvcnQgeyBDYW1lcmFDb21wb25lbnQgfSBmcm9tICcuLi8uLi9jb21wb25lbnRzL0NhbWVyYS9DYW1lcmFDb21wb25lbnQnO1xuaW1wb3J0IHsgV2VsbEtub3duQ29tcG9uZW50VElEcyB9IGZyb20gJy4uLy4uL2NvbXBvbmVudHMvV2VsbEtub3duQ29tcG9uZW50VElEcyc7XG5pbXBvcnQgeyBIZHJpRm9ybWF0LCBSZW5kZXJCYWNrZW5kLCBUZXh0dXJlUGFyYW1ldGVyIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMnO1xuaW1wb3J0IHsgQWxwaGFNb2RlIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvQWxwaGFNb2RlJztcbmltcG9ydCB7IEJsZW5kIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvQmxlbmQnO1xuaW1wb3J0IHsgQ29tcG9uZW50VHlwZSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL0NvbXBvbmVudFR5cGUnO1xuaW1wb3J0IHsgQ29tcG9zaXRpb25UeXBlIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvQ29tcG9zaXRpb25UeXBlJztcbmltcG9ydCB7IFNoYWRlclNlbWFudGljcywgU2hhZGVyU2VtYW50aWNzQ2xhc3MgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9TaGFkZXJTZW1hbnRpY3MnO1xuaW1wb3J0IHR5cGUgeyBTaGFkZXJTZW1hbnRpY3NJbmZvIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvU2hhZGVyU2VtYW50aWNzSW5mbyc7XG5pbXBvcnQgeyBTaGFkZXJUeXBlIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvU2hhZGVyVHlwZSc7XG5pbXBvcnQgeyBNdXRhYmxlVmVjdG9yMiB9IGZyb20gJy4uLy4uL21hdGgvTXV0YWJsZVZlY3RvcjInO1xuaW1wb3J0IHsgTXV0YWJsZVZlY3RvcjQgfSBmcm9tICcuLi8uLi9tYXRoL011dGFibGVWZWN0b3I0JztcbmltcG9ydCB7IFNjYWxhciB9IGZyb20gJy4uLy4uL21hdGgvU2NhbGFyJztcbmltcG9ydCB7IFZlY3RvcjMgfSBmcm9tICcuLi8uLi9tYXRoL1ZlY3RvcjMnO1xuaW1wb3J0IHsgVmVjdG9yNCB9IGZyb20gJy4uLy4uL21hdGgvVmVjdG9yNCc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uLy4uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHsgU2FtcGxlciB9IGZyb20gJy4uLy4uL3RleHR1cmVzL1NhbXBsZXInO1xuaW1wb3J0IHR5cGUgeyBUZXh0dXJlIH0gZnJvbSAnLi4vLi4vdGV4dHVyZXMvVGV4dHVyZSc7XG5pbXBvcnQgeyBBYnN0cmFjdE1hdGVyaWFsQ29udGVudCB9IGZyb20gJy4uL2NvcmUvQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQnO1xuaW1wb3J0IHR5cGUgeyBNYXRlcmlhbCB9IGZyb20gJy4uL2NvcmUvTWF0ZXJpYWwnO1xuXG4vLyBTaGFkZXJzIG9mIGEgYmFja2VuZCBleGNsdWRlZCBhdCBidWlsZCB0aW1lIChzZWUgc3JjL2JhY2tlbmRGbGFncy5kLnRzKSBhcmUgZHJvcHBlZCBieSB0aGUgYnVuZGxlci5cbmNvbnN0IG1Ub29uU2luZ2xlU2hhZGVyRnJhZ21lbnQgPVxuICB0eXBlb2YgX19STl9XRUJHTF9fID09PSAndW5kZWZpbmVkJyB8fCBfX1JOX1dFQkdMX18gPyBtVG9vblNpbmdsZVNoYWRlckZyYWdtZW50XyA6IHVuZGVmaW5lZDtcbmNvbnN0IG1Ub29uU2luZ2xlU2hhZGVyVmVydGV4ID1cbiAgdHlwZW9mIF9fUk5fV0VCR0xfXyA9PT0gJ3VuZGVmaW5lZCcgfHwgX19STl9XRUJHTF9fID8gbVRvb25TaW5nbGVTaGFkZXJWZXJ0ZXhfIDogdW5kZWZpbmVkO1xuY29uc3QgbVRvb25TaW5nbGVTaGFkZXJGcmFnbWVudFdlYkdwdSA9XG4gIHR5cGVvZiBfX1JOX1dFQkdQVV9fID09PSAndW5kZWZpbmVkJyB8fCBfX1JOX1dFQkdQVV9fID8gbVRvb25TaW5nbGVTaGFkZXJGcmFnbWVudFdlYkdwdV8gOiB1bmRlZmluZWQ7XG5jb25zdCBtVG9vblNpbmdsZVNoYWRlclZlcnRleFdlYkdwdSA9XG4gIHR5cGVvZiBfX1JOX1dFQkdQVV9fID09PSAndW5kZWZpbmVkJyB8fCBfX1JOX1dFQkdQVV9fID8gbVRvb25TaW5nbGVTaGFkZXJWZXJ0ZXhXZWJHcHVfIDogdW5kZWZpbmVkO1xuXG4vKipcbiAqIE1hdGVyaWFsIGNvbnRlbnQgaW1wbGVtZW50YXRpb24gZm9yIE1Ub29uIDAueCBzaGFkZXIuXG4gKiBUaGlzIGNsYXNzIGhhbmRsZXMgdGhlIGNyZWF0aW9uIGFuZCBjb25maWd1cmF0aW9uIG9mIE1Ub29uIG1hdGVyaWFscyxcbiAqIHdoaWNoIGFyZSBjb21tb25seSB1c2VkIGZvciB0b29uLXN0eWxlIHJlbmRlcmluZyBpbiBWUk0gbW9kZWxzLlxuICovXG5leHBvcnQgY2xhc3MgTVRvb24weE1hdGVyaWFsQ29udGVudCBleHRlbmRzIEFic3RyYWN0TWF0ZXJpYWxDb250ZW50IHtcbiAgcHJpdmF0ZSBfX2RpZmZ1c2VJYmxDdWJlTWFwU2FtcGxlcjogU2FtcGxlcjtcbiAgcHJpdmF0ZSBfX3NwZWN1bGFySWJsQ3ViZU1hcFNhbXBsZXI6IFNhbXBsZXI7XG4gIHN0YXRpYyByZWFkb25seSBfQ3V0b2ZmID0gbmV3IFNoYWRlclNlbWFudGljc0NsYXNzKHsgc3RyOiAnY3V0b2ZmJyB9KTtcbiAgc3RhdGljIHJlYWRvbmx5IF9Db2xvciA9IG5ldyBTaGFkZXJTZW1hbnRpY3NDbGFzcyh7IHN0cjogJ2xpdENvbG9yJyB9KTtcbiAgc3RhdGljIHJlYWRvbmx5IF9TaGFkZUNvbG9yID0gbmV3IFNoYWRlclNlbWFudGljc0NsYXNzKHsgc3RyOiAnc2hhZGVDb2xvcicgfSk7XG4gIHB1YmxpYyBzdGF0aWMgcmVhZG9ubHkgX2xpdENvbG9yVGV4dHVyZSA9IG5ldyBTaGFkZXJTZW1hbnRpY3NDbGFzcyh7IHN0cjogJ2xpdENvbG9yVGV4dHVyZScgfSk7XG4gIHB1YmxpYyBzdGF0aWMgcmVhZG9ubHkgX3NoYWRlQ29sb3JUZXh0dXJlID0gbmV3IFNoYWRlclNlbWFudGljc0NsYXNzKHtcbiAgICBzdHI6ICdzaGFkZUNvbG9yVGV4dHVyZScsXG4gIH0pO1xuICBzdGF0aWMgcmVhZG9ubHkgX0J1bXBTY2FsZSA9IG5ldyBTaGFkZXJTZW1hbnRpY3NDbGFzcyh7IHN0cjogJ25vcm1hbFNjYWxlJyB9KTtcbiAgcHVibGljIHN0YXRpYyByZWFkb25seSBfbm9ybWFsVGV4dHVyZSA9IG5ldyBTaGFkZXJTZW1hbnRpY3NDbGFzcyh7IHN0cjogJ25vcm1hbFRleHR1cmUnIH0pO1xuICBzdGF0aWMgcmVhZG9ubHkgX1JlY2VpdmVTaGFkb3dSYXRlID0gbmV3IFNoYWRlclNlbWFudGljc0NsYXNzKHtcbiAgICBzdHI6ICdyZWNlaXZlU2hhZG93UmF0ZScsXG4gIH0pO1xuICBwdWJsaWMgc3RhdGljIHJlYWRvbmx5IF9yZWNlaXZlU2hhZG93VGV4dHVyZSA9IG5ldyBTaGFkZXJTZW1hbnRpY3NDbGFzcyh7XG4gICAgc3RyOiAncmVjZWl2ZVNoYWRvd1RleHR1cmUnLFxuICB9KTtcbiAgc3RhdGljIHJlYWRvbmx5IF9TaGFkaW5nR3JhZGVSYXRlID0gbmV3IFNoYWRlclNlbWFudGljc0NsYXNzKHtcbiAgICBzdHI6ICdzaGFkaW5nR3JhZGVSYXRlJyxcbiAgfSk7XG4gIHB1YmxpYyBzdGF0aWMgcmVhZG9ubHkgX3NoYWRpbmdHcmFkZVRleHR1cmUgPSBuZXcgU2hhZGVyU2VtYW50aWNzQ2xhc3Moe1xuICAgIHN0cjogJ3NoYWRpbmdHcmFkZVRleHR1cmUnLFxuICB9KTtcbiAgc3RhdGljIHJlYWRvbmx5IF9TaGFkZVNoaWZ0ID0gbmV3IFNoYWRlclNlbWFudGljc0NsYXNzKHsgc3RyOiAnc2hhZGVTaGlmdCcgfSk7XG4gIHN0YXRpYyByZWFkb25seSBfU2hhZGVUb29ueSA9IG5ldyBTaGFkZXJTZW1hbnRpY3NDbGFzcyh7IHN0cjogJ3NoYWRlVG9vbnknIH0pO1xuICBzdGF0aWMgcmVhZG9ubHkgX0xpZ2h0Q29sb3JBdHRlbnVhdGlvbiA9IG5ldyBTaGFkZXJTZW1hbnRpY3NDbGFzcyh7XG4gICAgc3RyOiAnbGlnaHRDb2xvckF0dGVudWF0aW9uJyxcbiAgfSk7XG4gIHN0YXRpYyByZWFkb25seSBfQW1iaWVudENvbG9yID0gbmV3IFNoYWRlclNlbWFudGljc0NsYXNzKHtcbiAgICBzdHI6ICdhbWJpZW50Q29sb3InLFxuICB9KTtcbiAgc3RhdGljIHJlYWRvbmx5IF9JbmRpcmVjdExpZ2h0SW50ZW5zaXR5ID0gbmV3IFNoYWRlclNlbWFudGljc0NsYXNzKHtcbiAgICBzdHI6ICdpbmRpcmVjdExpZ2h0SW50ZW5zaXR5JyxcbiAgfSk7XG4gIHB1YmxpYyBzdGF0aWMgcmVhZG9ubHkgX3JpbVRleHR1cmUgPSBuZXcgU2hhZGVyU2VtYW50aWNzQ2xhc3MoeyBzdHI6ICdyaW1UZXh0dXJlJyB9KTtcbiAgc3RhdGljIHJlYWRvbmx5IF9SaW1Db2xvciA9IG5ldyBTaGFkZXJTZW1hbnRpY3NDbGFzcyh7IHN0cjogJ3JpbUNvbG9yJyB9KTtcbiAgc3RhdGljIHJlYWRvbmx5IF9SaW1MaWdodGluZ01peCA9IG5ldyBTaGFkZXJTZW1hbnRpY3NDbGFzcyh7XG4gICAgc3RyOiAncmltTGlnaHRpbmdNaXgnLFxuICB9KTtcbiAgc3RhdGljIHJlYWRvbmx5IF9SaW1GcmVzbmVsUG93ZXIgPSBuZXcgU2hhZGVyU2VtYW50aWNzQ2xhc3Moe1xuICAgIHN0cjogJ3JpbUZyZXNuZWxQb3dlcicsXG4gIH0pO1xuICBzdGF0aWMgcmVhZG9ubHkgX1JpbUxpZnQgPSBuZXcgU2hhZGVyU2VtYW50aWNzQ2xhc3MoeyBzdHI6ICdyaW1MaWZ0JyB9KTtcbiAgcHVibGljIHN0YXRpYyByZWFkb25seSBfbWF0Q2FwVGV4dHVyZSA9IG5ldyBTaGFkZXJTZW1hbnRpY3NDbGFzcyh7IHN0cjogJ21hdENhcFRleHR1cmUnIH0pO1xuICBzdGF0aWMgcmVhZG9ubHkgX0VtaXNzaW9uQ29sb3IgPSBuZXcgU2hhZGVyU2VtYW50aWNzQ2xhc3Moe1xuICAgIHN0cjogJ2VtaXNzaW9uQ29sb3InLFxuICB9KTtcbiAgcHVibGljIHN0YXRpYyByZWFkb25seSBfZW1pc3Npb25UZXh0dXJlID0gbmV3IFNoYWRlclNlbWFudGljc0NsYXNzKHtcbiAgICBzdHI6ICdlbWlzc2lvblRleHR1cmUnLFxuICB9KTtcbiAgcHVibGljIHN0YXRpYyByZWFkb25seSBfT3V0bGluZVdpZHRoVGV4dHVyZSA9IG5ldyBTaGFkZXJTZW1hbnRpY3NDbGFzcyh7XG4gICAgc3RyOiAnb3V0bGluZVdpZHRoVGV4dHVyZScsXG4gIH0pO1xuICBzdGF0aWMgcmVhZG9ubHkgX091dGxpbmVXaWR0aCA9IG5ldyBTaGFkZXJTZW1hbnRpY3NDbGFzcyh7XG4gICAgc3RyOiAnb3V0bGluZVdpZHRoJyxcbiAgfSk7XG4gIHN0YXRpYyByZWFkb25seSBfT3V0bGluZVNjYWxlZE1heERpc3RhbmNlID0gbmV3IFNoYWRlclNlbWFudGljc0NsYXNzKHtcbiAgICBzdHI6ICdvdXRsaW5lU2NhbGVkTWF4RGlzdGFuY2UnLFxuICB9KTtcbiAgc3RhdGljIHJlYWRvbmx5IF9PdXRsaW5lQ29sb3IgPSBuZXcgU2hhZGVyU2VtYW50aWNzQ2xhc3Moe1xuICAgIHN0cjogJ291dGxpbmVDb2xvcicsXG4gIH0pO1xuICBzdGF0aWMgcmVhZG9ubHkgX091dGxpbmVMaWdodGluZ01peCA9IG5ldyBTaGFkZXJTZW1hbnRpY3NDbGFzcyh7XG4gICAgc3RyOiAnb3V0bGluZUxpZ2h0aW5nTWl4JyxcbiAgfSk7XG5cbiAgc3RhdGljIHJlYWRvbmx5IEFzcGVjdCA9IG5ldyBTaGFkZXJTZW1hbnRpY3NDbGFzcyh7IHN0cjogJ2FzcGVjdCcgfSk7XG4gIHN0YXRpYyByZWFkb25seSBDYW1lcmFVcCA9IG5ldyBTaGFkZXJTZW1hbnRpY3NDbGFzcyh7IHN0cjogJ2NhbWVyYVVwJyB9KTtcblxuICBwcml2YXRlIF9fT3V0bGluZVdpZHRoTW9kZUlzU2NyZWVuID0gZmFsc2U7XG5cbiAgcHJpdmF0ZSBfX2Zsb2F0UHJvcGVydGllczoge1xuICAgIFtzOiBzdHJpbmddOiBudW1iZXI7XG4gIH0gPSB7fTtcbiAgcHJpdmF0ZSBfX3ZlY3RvclByb3BlcnRpZXM6IHtcbiAgICBbczogc3RyaW5nXTogQXJyYXkzPG51bWJlcj4gfCBBcnJheTQ8bnVtYmVyPjtcbiAgfSA9IHt9O1xuICBwcml2YXRlIF9fdGV4dHVyZVByb3BlcnRpZXM6IGFueSA9IHt9O1xuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgbmV3IE1Ub29uIDAueCBtYXRlcmlhbCBjb250ZW50IGluc3RhbmNlLlxuICAgKlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZVxuICAgKiBAcGFyYW0gaXNPdXRsaW5lIC0gV2hldGhlciB0aGlzIG1hdGVyaWFsIGlzIGZvciBvdXRsaW5lIHJlbmRlcmluZ1xuICAgKiBAcGFyYW0gbWF0ZXJpYWxQcm9wZXJ0aWVzIC0gVlJNIG1hdGVyaWFsIHByb3BlcnRpZXMgZnJvbSB0aGUgZ2xURiBmaWxlXG4gICAqIEBwYXJhbSB0ZXh0dXJlcyAtIEFycmF5IG9mIHRleHR1cmVzIHVzZWQgYnkgdGhlIG1hdGVyaWFsXG4gICAqIEBwYXJhbSBzYW1wbGVycyAtIEFycmF5IG9mIHNhbXBsZXJzIGZvciB0ZXh0dXJlIHNhbXBsaW5nIGNvbmZpZ3VyYXRpb25cbiAgICogQHBhcmFtIGlzTW9ycGhpbmcgLSBXaGV0aGVyIG1vcnBoaW5nIChibGVuZCBzaGFwZXMpIGlzIGVuYWJsZWRcbiAgICogQHBhcmFtIGlzU2tpbm5pbmcgLSBXaGV0aGVyIHNrZWxldGFsIGFuaW1hdGlvbiBpcyBlbmFibGVkXG4gICAqIEBwYXJhbSBpc0xpZ2h0aW5nIC0gV2hldGhlciBsaWdodGluZyBjYWxjdWxhdGlvbnMgYXJlIGVuYWJsZWRcbiAgICogQHBhcmFtIHVzZVRhbmdlbnRBdHRyaWJ1dGUgLSBXaGV0aGVyIHRvIHVzZSB0YW5nZW50IGF0dHJpYnV0ZXMgZm9yIG5vcm1hbCBtYXBwaW5nXG4gICAqIEBwYXJhbSBkZWJ1Z01vZGUgLSBEZWJ1ZyB2aXN1YWxpemF0aW9uIG1vZGUgKG9wdGlvbmFsKVxuICAgKiBAcGFyYW0gbWFrZU91dHB1dFNyZ2IgLSBXaGV0aGVyIHRvIGNvbnZlcnQgb3V0cHV0IHRvIHNSR0IgY29sb3Igc3BhY2VcbiAgICogQHBhcmFtIG1hdGVyaWFsTmFtZSAtIE5hbWUgaWRlbnRpZmllciBmb3IgdGhlIG1hdGVyaWFsXG4gICAqIEBwYXJhbSBkZWZpbml0aW9ucyAtIEFkZGl0aW9uYWwgc2hhZGVyIHByZXByb2Nlc3NvciBkZWZpbml0aW9uc1xuICAgKi9cbiAgY29uc3RydWN0b3IoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgaXNPdXRsaW5lOiBib29sZWFuLFxuICAgIG1hdGVyaWFsUHJvcGVydGllczogVnJtMHhNYXRlcmlhbFByb3BlcnR5IHwgdW5kZWZpbmVkLFxuICAgIHRleHR1cmVzOiBhbnksXG4gICAgc2FtcGxlcnM6IFNhbXBsZXJbXSxcbiAgICBpc01vcnBoaW5nOiBib29sZWFuLFxuICAgIGlzU2tpbm5pbmc6IGJvb2xlYW4sXG4gICAgaXNMaWdodGluZzogYm9vbGVhbixcbiAgICB1c2VUYW5nZW50QXR0cmlidXRlOiBib29sZWFuLFxuICAgIGRlYnVnTW9kZTogQ291bnQgfCB1bmRlZmluZWQsXG4gICAgbWFrZU91dHB1dFNyZ2I6IGJvb2xlYW4sXG4gICAgbWF0ZXJpYWxOYW1lOiBzdHJpbmcsXG4gICAgZGVmaW5pdGlvbnM6IHN0cmluZ1tdXG4gICkge1xuICAgIHN1cGVyKG1hdGVyaWFsTmFtZSwge1xuICAgICAgaXNNb3JwaGluZzogaXNNb3JwaGluZyxcbiAgICAgIGlzU2tpbm5pbmc6IGlzU2tpbm5pbmcsXG4gICAgICBpc0xpZ2h0aW5nOiBpc0xpZ2h0aW5nLFxuICAgIH0pO1xuXG4gICAgY29uc3Qgc2hhZGVyU2VtYW50aWNzSW5mb0FycmF5OiBTaGFkZXJTZW1hbnRpY3NJbmZvW10gPSB0aGlzLmRvU2hhZGVyUmVmbGVjdGlvbihcbiAgICAgIGVuZ2luZSxcbiAgICAgIG1Ub29uU2luZ2xlU2hhZGVyVmVydGV4LFxuICAgICAgbVRvb25TaW5nbGVTaGFkZXJGcmFnbWVudCxcbiAgICAgIG1Ub29uU2luZ2xlU2hhZGVyVmVydGV4V2ViR3B1LFxuICAgICAgbVRvb25TaW5nbGVTaGFkZXJGcmFnbWVudFdlYkdwdSxcbiAgICAgIGRlZmluaXRpb25zXG4gICAgKTtcblxuICAgIHRoaXMuX19kaWZmdXNlSWJsQ3ViZU1hcFNhbXBsZXIgPSBuZXcgU2FtcGxlcihlbmdpbmUsIHtcbiAgICAgIG1pbkZpbHRlcjogVGV4dHVyZVBhcmFtZXRlci5MaW5lYXIsXG4gICAgICBtYWdGaWx0ZXI6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyLFxuICAgICAgd3JhcFM6IFRleHR1cmVQYXJhbWV0ZXIuQ2xhbXBUb0VkZ2UsXG4gICAgICB3cmFwVDogVGV4dHVyZVBhcmFtZXRlci5DbGFtcFRvRWRnZSxcbiAgICAgIHdyYXBSOiBUZXh0dXJlUGFyYW1ldGVyLkNsYW1wVG9FZGdlLFxuICAgIH0pO1xuICAgIHRoaXMuX19zcGVjdWxhcklibEN1YmVNYXBTYW1wbGVyID0gbmV3IFNhbXBsZXIoZW5naW5lLCB7XG4gICAgICBtaW5GaWx0ZXI6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyTWlwbWFwTGluZWFyLFxuICAgICAgbWFnRmlsdGVyOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcixcbiAgICAgIHdyYXBTOiBUZXh0dXJlUGFyYW1ldGVyLkNsYW1wVG9FZGdlLFxuICAgICAgd3JhcFQ6IFRleHR1cmVQYXJhbWV0ZXIuQ2xhbXBUb0VkZ2UsXG4gICAgICB3cmFwUjogVGV4dHVyZVBhcmFtZXRlci5DbGFtcFRvRWRnZSxcbiAgICB9KTtcbiAgICBpZiAoIXRoaXMuX19kaWZmdXNlSWJsQ3ViZU1hcFNhbXBsZXIuY3JlYXRlZCkge1xuICAgICAgdGhpcy5fX2RpZmZ1c2VJYmxDdWJlTWFwU2FtcGxlci5jcmVhdGUoKTtcbiAgICB9XG5cbiAgICBpZiAoIXRoaXMuX19zcGVjdWxhcklibEN1YmVNYXBTYW1wbGVyLmNyZWF0ZWQpIHtcbiAgICAgIHRoaXMuX19zcGVjdWxhcklibEN1YmVNYXBTYW1wbGVyLmNyZWF0ZSgpO1xuICAgIH1cblxuICAgIGlmIChtYXRlcmlhbFByb3BlcnRpZXMgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX2Zsb2F0UHJvcGVydGllcyA9IG1hdGVyaWFsUHJvcGVydGllcy5mbG9hdFByb3BlcnRpZXM7XG4gICAgICB0aGlzLl9fdmVjdG9yUHJvcGVydGllcyA9IG1hdGVyaWFsUHJvcGVydGllcy52ZWN0b3JQcm9wZXJ0aWVzO1xuICAgICAgdGhpcy5fX3RleHR1cmVQcm9wZXJ0aWVzID0gSlNPTi5wYXJzZShKU09OLnN0cmluZ2lmeShtYXRlcmlhbFByb3BlcnRpZXMudGV4dHVyZVByb3BlcnRpZXMpKTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5fX2Zsb2F0UHJvcGVydGllcy5fQmxlbmRNb2RlID0gMC4wO1xuICAgICAgdGhpcy5fX2Zsb2F0UHJvcGVydGllcy5fQnVtcFNjYWxlID0gMS4wO1xuICAgICAgdGhpcy5fX2Zsb2F0UHJvcGVydGllcy5fQ3VsbE1vZGUgPSAyLjA7XG4gICAgICB0aGlzLl9fZmxvYXRQcm9wZXJ0aWVzLl9DdXRvZmYgPSAwLjU7XG4gICAgICB0aGlzLl9fZmxvYXRQcm9wZXJ0aWVzLl9EZWJ1Z01vZGUgPSAwLjA7XG4gICAgICB0aGlzLl9fZmxvYXRQcm9wZXJ0aWVzLl9Ec3RCbGVuZCA9IDAuMDtcbiAgICAgIHRoaXMuX19mbG9hdFByb3BlcnRpZXMuX0luZGlyZWN0TGlnaHRJbnRlbnNpdHkgPSAwLjE7XG4gICAgICB0aGlzLl9fZmxvYXRQcm9wZXJ0aWVzLl9MaWdodENvbG9yQXR0ZW51YXRpb24gPSAwLjA7XG4gICAgICB0aGlzLl9fZmxvYXRQcm9wZXJ0aWVzLl9PdXRsaW5lQ29sb3JNb2RlID0gMC4wO1xuICAgICAgdGhpcy5fX2Zsb2F0UHJvcGVydGllcy5fT3V0bGluZUN1bGxNb2RlID0gMS4wO1xuICAgICAgdGhpcy5fX2Zsb2F0UHJvcGVydGllcy5fT3V0bGluZUxpZ2h0aW5nTWl4ID0gMS4wO1xuICAgICAgdGhpcy5fX2Zsb2F0UHJvcGVydGllcy5fT3V0bGluZVNjYWxlZE1heERpc3RhbmNlID0gMS4wO1xuICAgICAgdGhpcy5fX2Zsb2F0UHJvcGVydGllcy5fT3V0bGluZVdpZHRoID0gMC41O1xuICAgICAgdGhpcy5fX2Zsb2F0UHJvcGVydGllcy5fT3V0bGluZVdpZHRoTW9kZSA9IDAuMDtcbiAgICAgIHRoaXMuX19mbG9hdFByb3BlcnRpZXMuX1JlY2VpdmVTaGFkb3dSYXRlID0gMS4wO1xuICAgICAgdGhpcy5fX2Zsb2F0UHJvcGVydGllcy5fUmltRnJlc25lbFBvd2VyID0gMS4wO1xuICAgICAgdGhpcy5fX2Zsb2F0UHJvcGVydGllcy5fUmltTGlmdCA9IDAuMDtcbiAgICAgIHRoaXMuX19mbG9hdFByb3BlcnRpZXMuX1JpbUxpZ2h0aW5nTWl4ID0gMC4wO1xuICAgICAgdGhpcy5fX2Zsb2F0UHJvcGVydGllcy5fU2hhZGVTaGlmdCA9IDAuMDtcbiAgICAgIHRoaXMuX19mbG9hdFByb3BlcnRpZXMuX1NoYWRlVG9vbnkgPSAwLjk7XG4gICAgICB0aGlzLl9fZmxvYXRQcm9wZXJ0aWVzLl9TaGFkaW5nR3JhZGVSYXRlID0gMS4wO1xuICAgICAgdGhpcy5fX2Zsb2F0UHJvcGVydGllcy5fU3JjQmxlbmQgPSAxLjA7XG4gICAgICB0aGlzLl9fZmxvYXRQcm9wZXJ0aWVzLl9aV3JpdGUgPSAxLjA7XG4gICAgICB0aGlzLl9fZmxvYXRQcm9wZXJ0aWVzLl9VdkFuaW1TY3JvbGxYID0gMC4wO1xuICAgICAgdGhpcy5fX2Zsb2F0UHJvcGVydGllcy5fVXZBbmltU2Nyb2xsWSA9IDAuMDtcbiAgICAgIHRoaXMuX19mbG9hdFByb3BlcnRpZXMuX1V2QW5pbVJvdGF0aW9uID0gMC4wO1xuXG4gICAgICB0aGlzLl9fdmVjdG9yUHJvcGVydGllcy5fQ29sb3IgPSBbMSwgMSwgMSwgMV07XG4gICAgICB0aGlzLl9fdmVjdG9yUHJvcGVydGllcy5fRW1pc3Npb25Db2xvciA9IFswLCAwLCAwXTtcbiAgICAgIHRoaXMuX192ZWN0b3JQcm9wZXJ0aWVzLl9PdXRsaW5lQ29sb3IgPSBbMCwgMCwgMCwgMV07XG4gICAgICB0aGlzLl9fdmVjdG9yUHJvcGVydGllcy5fU2hhZGVDb2xvciA9IFswLjk3LCAwLjgxLCAwLjg2LCAxXTtcbiAgICAgIHRoaXMuX192ZWN0b3JQcm9wZXJ0aWVzLl9SaW1Db2xvciA9IFswLCAwLCAwXTtcbiAgICAgIC8vIHRoaXMuX192ZWN0b3JQcm9wZXJ0aWVzLl9CdW1wTWFwID0gWzAsIDAsIDEsIDFdO1xuICAgICAgLy8gdGhpcy5fX3ZlY3RvclByb3BlcnRpZXMuX0VtaXNzaW9uTWFwID0gWzAsIDAsIDEsIDFdO1xuICAgICAgLy8gdGhpcy5fX3ZlY3RvclByb3BlcnRpZXMuX01haW5UZXggPSBbMCwgMCwgMSwgMV07XG4gICAgICAvLyB0aGlzLl9fdmVjdG9yUHJvcGVydGllcy5fT3V0bGluZVdpZHRoVGV4dHVyZSA9IFswLCAwLCAxLCAxXTtcbiAgICAgIC8vIHRoaXMuX192ZWN0b3JQcm9wZXJ0aWVzLl9SZWNlaXZlU2hhZG93VGV4dHVyZSA9IFswLCAwLCAxLCAxXTtcbiAgICAgIC8vIHRoaXMuX192ZWN0b3JQcm9wZXJ0aWVzLl9TaGFkZVRleHR1cmUgPSBbMCwgMCwgMSwgMV07XG4gICAgICAvLyB0aGlzLl9fdmVjdG9yUHJvcGVydGllcy5fU2hhZGluZ0dyYWRlVGV4dHVyZSA9IFswLCAwLCAxLCAxXTtcbiAgICAgIC8vIHRoaXMuX192ZWN0b3JQcm9wZXJ0aWVzLl9TcGhlcmVBZGQgPSBbMCwgMCwgMSwgMV07XG4gICAgfVxuXG4gICAgaWYgKGRlYnVnTW9kZSkge1xuICAgICAgdGhpcy5fX2Zsb2F0UHJvcGVydGllcy5fRGVidWdNb2RlID0gZGVidWdNb2RlO1xuICAgIH1cblxuICAgIC8vIG5vbi1UZXh0dXJlXG4gICAgc2hhZGVyU2VtYW50aWNzSW5mb0FycmF5LnB1c2goXG4gICAgICB7XG4gICAgICAgIHNlbWFudGljOiAnY3V0b2ZmJyxcbiAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuU2NhbGFyLFxuICAgICAgICBzdGFnZTogU2hhZGVyVHlwZS5QaXhlbFNoYWRlcixcbiAgICAgICAgaW5pdGlhbFZhbHVlOiBTY2FsYXIuZnJvbUNvcHlOdW1iZXIodGhpcy5fX2Zsb2F0UHJvcGVydGllcy5fQ3V0b2ZmKSxcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IDEsXG4gICAgICAgIHZhbHVlU3RlcDogMC4wMDEsXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBzZW1hbnRpYzogJ2xpdENvbG9yJyxcbiAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVmVjNCxcbiAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIsXG4gICAgICAgIGluaXRpYWxWYWx1ZTogVmVjdG9yNC5mcm9tQ29weUFycmF5KHRoaXMuX192ZWN0b3JQcm9wZXJ0aWVzLl9Db2xvciBhcyBBcnJheTQ8bnVtYmVyPiksXG4gICAgICAgIG1pbjogMCxcbiAgICAgICAgbWF4OiAxLFxuICAgICAgICB2YWx1ZVN0ZXA6IDAuMDAxLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgc2VtYW50aWM6ICdzaGFkZUNvbG9yJyxcbiAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVmVjMyxcbiAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIsXG4gICAgICAgIGluaXRpYWxWYWx1ZTogVmVjdG9yMy5mcm9tQ29weUFycmF5KHRoaXMuX192ZWN0b3JQcm9wZXJ0aWVzLl9TaGFkZUNvbG9yKSxcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IDEsXG4gICAgICAgIHZhbHVlU3RlcDogMC4wMDEsXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBzZW1hbnRpYzogJ2J1bXBTY2FsZScsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlNjYWxhcixcbiAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIsXG4gICAgICAgIGluaXRpYWxWYWx1ZTogU2NhbGFyLmZyb21Db3B5TnVtYmVyKHRoaXMuX19mbG9hdFByb3BlcnRpZXMuX0J1bXBTY2FsZSksXG4gICAgICAgIG1pbjogMCxcbiAgICAgICAgbWF4OiAxLFxuICAgICAgICB2YWx1ZVN0ZXA6IDAuMDAxLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgc2VtYW50aWM6ICdyZWNlaXZlU2hhZG93UmF0ZScsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlNjYWxhcixcbiAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIsXG4gICAgICAgIGluaXRpYWxWYWx1ZTogU2NhbGFyLmZyb21Db3B5TnVtYmVyKHRoaXMuX19mbG9hdFByb3BlcnRpZXMuX1JlY2VpdmVTaGFkb3dSYXRlKSxcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IDEsXG4gICAgICAgIHZhbHVlU3RlcDogMC4wMDEsXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBzZW1hbnRpYzogJ3NoYWRpbmdHcmFkZVJhdGUnLFxuICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICAgICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIsXG4gICAgICAgIHN0YWdlOiBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyLFxuICAgICAgICBpbml0aWFsVmFsdWU6IFNjYWxhci5mcm9tQ29weU51bWJlcih0aGlzLl9fZmxvYXRQcm9wZXJ0aWVzLl9TaGFkaW5nR3JhZGVSYXRlKSxcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IDEsXG4gICAgICAgIHZhbHVlU3RlcDogMC4wMDEsXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBzZW1hbnRpYzogJ3NoYWRlU2hpZnQnLFxuICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICAgICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIsXG4gICAgICAgIHN0YWdlOiBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyLFxuICAgICAgICBpbml0aWFsVmFsdWU6IFNjYWxhci5mcm9tQ29weU51bWJlcih0aGlzLl9fZmxvYXRQcm9wZXJ0aWVzLl9TaGFkZVNoaWZ0KSxcbiAgICAgICAgbWluOiAtMSxcbiAgICAgICAgbWF4OiAxLFxuICAgICAgICB2YWx1ZVN0ZXA6IDAuMDAxLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgc2VtYW50aWM6ICdzaGFkZVRvb255JyxcbiAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuU2NhbGFyLFxuICAgICAgICBzdGFnZTogU2hhZGVyVHlwZS5QaXhlbFNoYWRlcixcbiAgICAgICAgaW5pdGlhbFZhbHVlOiBTY2FsYXIuZnJvbUNvcHlOdW1iZXIodGhpcy5fX2Zsb2F0UHJvcGVydGllcy5fU2hhZGVUb29ueSksXG4gICAgICAgIG1pbjogMCxcbiAgICAgICAgbWF4OiAxLFxuICAgICAgICB2YWx1ZVN0ZXA6IDAuMDAxLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgc2VtYW50aWM6ICdsaWdodENvbG9yQXR0ZW51YXRpb24nLFxuICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICAgICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIsXG4gICAgICAgIHN0YWdlOiBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyLFxuICAgICAgICBpbml0aWFsVmFsdWU6IFNjYWxhci5mcm9tQ29weU51bWJlcih0aGlzLl9fZmxvYXRQcm9wZXJ0aWVzLl9MaWdodENvbG9yQXR0ZW51YXRpb24pLFxuICAgICAgICBtaW46IDAsXG4gICAgICAgIG1heDogMSxcbiAgICAgICAgdmFsdWVTdGVwOiAwLjAwMSxcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIHNlbWFudGljOiAnaW5kaXJlY3RMaWdodEludGVuc2l0eScsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlNjYWxhcixcbiAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIsXG4gICAgICAgIGluaXRpYWxWYWx1ZTogU2NhbGFyLmZyb21Db3B5TnVtYmVyKHRoaXMuX19mbG9hdFByb3BlcnRpZXMuX0luZGlyZWN0TGlnaHRJbnRlbnNpdHkpLFxuICAgICAgICBtaW46IDAsXG4gICAgICAgIG1heDogMSxcbiAgICAgICAgdmFsdWVTdGVwOiAwLjAwMSxcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIHNlbWFudGljOiAncmltQ29sb3InLFxuICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICAgICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5WZWMzLFxuICAgICAgICBzdGFnZTogU2hhZGVyVHlwZS5QaXhlbFNoYWRlcixcbiAgICAgICAgaW5pdGlhbFZhbHVlOiBWZWN0b3IzLmZyb21Db3B5QXJyYXkodGhpcy5fX3ZlY3RvclByb3BlcnRpZXMuX1JpbUNvbG9yIGFzIEFycmF5MzxudW1iZXI+KSxcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IDEsXG4gICAgICAgIHZhbHVlU3RlcDogMC4wMDEsXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBzZW1hbnRpYzogJ3JpbUxpZ2h0aW5nTWl4JyxcbiAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuU2NhbGFyLFxuICAgICAgICBzdGFnZTogU2hhZGVyVHlwZS5QaXhlbFNoYWRlcixcbiAgICAgICAgaW5pdGlhbFZhbHVlOiBTY2FsYXIuZnJvbUNvcHlOdW1iZXIodGhpcy5fX2Zsb2F0UHJvcGVydGllcy5fUmltTGlnaHRpbmdNaXgpLFxuICAgICAgICBtaW46IDAsXG4gICAgICAgIG1heDogMSxcbiAgICAgICAgdmFsdWVTdGVwOiAwLjAwMSxcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIHNlbWFudGljOiAncmltRnJlc25lbFBvd2VyJyxcbiAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuU2NhbGFyLFxuICAgICAgICBzdGFnZTogU2hhZGVyVHlwZS5QaXhlbFNoYWRlcixcbiAgICAgICAgaW5pdGlhbFZhbHVlOiBTY2FsYXIuZnJvbUNvcHlOdW1iZXIodGhpcy5fX2Zsb2F0UHJvcGVydGllcy5fUmltRnJlc25lbFBvd2VyKSxcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IDEwMCxcbiAgICAgICAgdmFsdWVTdGVwOiAwLjAxLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgc2VtYW50aWM6ICdyaW1MaWZ0JyxcbiAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuU2NhbGFyLFxuICAgICAgICBzdGFnZTogU2hhZGVyVHlwZS5QaXhlbFNoYWRlcixcbiAgICAgICAgaW5pdGlhbFZhbHVlOiBTY2FsYXIuZnJvbUNvcHlOdW1iZXIodGhpcy5fX2Zsb2F0UHJvcGVydGllcy5fUmltTGlmdCksXG4gICAgICAgIG1pbjogMCxcbiAgICAgICAgbWF4OiAxLFxuICAgICAgICB2YWx1ZVN0ZXA6IDAuMDAxLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgc2VtYW50aWM6ICdjYW1lcmFVcCcsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlZlYzMsXG4gICAgICAgIHN0YWdlOiBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyLFxuICAgICAgICBpc0hpZGRlbkluRWRpdG9yOiB0cnVlLFxuICAgICAgICBzb2xvRGF0dW06IHRydWUsXG4gICAgICAgIGluaXRpYWxWYWx1ZTogVmVjdG9yMy5mcm9tQ29weUFycmF5KFswLCAxLCAwXSksXG4gICAgICAgIG1pbjogLTEsXG4gICAgICAgIG1heDogMSxcbiAgICAgICAgdmFsdWVTdGVwOiAwLjAwMSxcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIHNlbWFudGljOiAnZW1pc3Npb25Db2xvcicsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlZlYzMsXG4gICAgICAgIHN0YWdlOiBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyLFxuICAgICAgICBpbml0aWFsVmFsdWU6IFZlY3RvcjMuZnJvbUNvcHlBcnJheSh0aGlzLl9fdmVjdG9yUHJvcGVydGllcy5fRW1pc3Npb25Db2xvciBhcyBBcnJheTM8bnVtYmVyPiksXG4gICAgICAgIG1pbjogMCxcbiAgICAgICAgbWF4OiAxLFxuICAgICAgICB2YWx1ZVN0ZXA6IDAuMDAxLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgc2VtYW50aWM6ICd1dkFuaW1hdGlvblNjcm9sbFhTcGVlZEZhY3RvcicsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlNjYWxhcixcbiAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIsXG4gICAgICAgIGlzSW50ZXJuYWxTZXR0aW5nOiBmYWxzZSxcbiAgICAgICAgaW5pdGlhbFZhbHVlOiBTY2FsYXIuZnJvbUNvcHlOdW1iZXIodGhpcy5fX2Zsb2F0UHJvcGVydGllcy5fVXZBbmltU2Nyb2xsWCA/PyAwLjApLFxuICAgICAgICBtaW46IC0xMCxcbiAgICAgICAgbWF4OiAxMCxcbiAgICAgICAgdmFsdWVTdGVwOiAwLjAwMSxcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIHNlbWFudGljOiAndXZBbmltYXRpb25TY3JvbGxZU3BlZWRGYWN0b3InLFxuICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICAgICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIsXG4gICAgICAgIHN0YWdlOiBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyLFxuICAgICAgICBpc0ludGVybmFsU2V0dGluZzogZmFsc2UsXG4gICAgICAgIGluaXRpYWxWYWx1ZTogU2NhbGFyLmZyb21Db3B5TnVtYmVyKHRoaXMuX19mbG9hdFByb3BlcnRpZXMuX1V2QW5pbVNjcm9sbFkgPz8gMC4wKSxcbiAgICAgICAgbWluOiAtMTAsXG4gICAgICAgIG1heDogMTAsXG4gICAgICAgIHZhbHVlU3RlcDogMC4wMDEsXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBzZW1hbnRpYzogJ3V2QW5pbWF0aW9uUm90YXRpb25TcGVlZEZhY3RvcicsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlNjYWxhcixcbiAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIsXG4gICAgICAgIGlzSW50ZXJuYWxTZXR0aW5nOiBmYWxzZSxcbiAgICAgICAgaW5pdGlhbFZhbHVlOiBTY2FsYXIuZnJvbUNvcHlOdW1iZXIodGhpcy5fX2Zsb2F0UHJvcGVydGllcy5fVXZBbmltUm90YXRpb24gPz8gMC4wKSxcbiAgICAgICAgbWluOiAtMTAsXG4gICAgICAgIG1heDogMTAsXG4gICAgICAgIHZhbHVlU3RlcDogMC4wMDEsXG4gICAgICB9LFxuXG4gICAgICB7XG4gICAgICAgIHNlbWFudGljOiAnd2lyZWZyYW1lJyxcbiAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVmVjMyxcbiAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIsXG4gICAgICAgIGluaXRpYWxWYWx1ZTogVmVjdG9yMy5mcm9tQ29weUFycmF5KFswLCAwLCAxXSksXG4gICAgICAgIG1pbjogMCxcbiAgICAgICAgbWF4OiAxLFxuICAgICAgICB2YWx1ZVN0ZXA6IDAuMDAxLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgc2VtYW50aWM6ICdtYWtlT3V0cHV0U3JnYicsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlNjYWxhcixcbiAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5Cb29sLFxuICAgICAgICBzdGFnZTogU2hhZGVyVHlwZS5QaXhlbFNoYWRlcixcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IDEsXG4gICAgICAgIHZhbHVlU3RlcDogMSxcbiAgICAgICAgaW5pdGlhbFZhbHVlOiBTY2FsYXIuZnJvbUNvcHlOdW1iZXIobWFrZU91dHB1dFNyZ2IgPyAxIDogMCksXG4gICAgICB9XG4gICAgKTtcblxuICAgIC8vIF9EZWJ1Z01vZGVcbiAgICBzd2l0Y2ggKHRoaXMuX19mbG9hdFByb3BlcnRpZXMuX0RlYnVnTW9kZSkge1xuICAgICAgY2FzZSAxOlxuICAgICAgICB0aGlzLl9fZGVmaW5pdGlvbnMgKz0gJyNkZWZpbmUgUk5fTVRPT05fREVCVUdfTk9STUFMXFxuJztcbiAgICAgICAgYnJlYWs7XG4gICAgICBjYXNlIDI6XG4gICAgICAgIHRoaXMuX19kZWZpbml0aW9ucyArPSAnI2RlZmluZSBSTl9NVE9PTl9ERUJVR19MSVRTSEFERVJBVEVcXG4nO1xuICAgICAgICBicmVhaztcbiAgICB9XG5cbiAgICBpZiAoaXNPdXRsaW5lKSB7XG4gICAgICB0aGlzLl9fZGVmaW5pdGlvbnMgKz0gJyNkZWZpbmUgUk5fTVRPT05fSVNfT1VUTElORVxcbic7XG5cbiAgICAgIC8vIF9PdXRsaW5lV2lkdGhNb2RlXG4gICAgICBzd2l0Y2ggKHRoaXMuX19mbG9hdFByb3BlcnRpZXMuX091dGxpbmVXaWR0aE1vZGUpIHtcbiAgICAgICAgY2FzZSAwOlxuICAgICAgICAgIHRoaXMuX19kZWZpbml0aW9ucyArPSAnI2RlZmluZSBSTl9NVE9PTl9PVVRMSU5FX05PTkVcXG4nO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlIDE6XG4gICAgICAgICAgdGhpcy5fX2RlZmluaXRpb25zICs9ICcjZGVmaW5lIFJOX01UT09OX09VVExJTkVfV0lEVEhfV09STERcXG4nO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlIDI6XG4gICAgICAgICAgdGhpcy5fX2RlZmluaXRpb25zICs9ICcjZGVmaW5lIFJOX01UT09OX09VVExJTkVfV0lEVEhfU0NSRUVOXFxuJztcbiAgICAgICAgICB0aGlzLl9fT3V0bGluZVdpZHRoTW9kZUlzU2NyZWVuID0gdHJ1ZTtcbiAgICAgICAgICBicmVhaztcbiAgICAgIH1cblxuICAgICAgLy8gX091dGxpbmVDb2xvck1vZGVcbiAgICAgIHN3aXRjaCAodGhpcy5fX2Zsb2F0UHJvcGVydGllcy5fT3V0bGluZUNvbG9yTW9kZSkge1xuICAgICAgICBjYXNlIDA6XG4gICAgICAgICAgdGhpcy5fX2RlZmluaXRpb25zICs9ICcjZGVmaW5lIFJOX01UT09OX09VVExJTkVfQ09MT1JfRklYRURcXG4nO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlIDE6XG4gICAgICAgICAgdGhpcy5fX2RlZmluaXRpb25zICs9ICcjZGVmaW5lIFJOX01UT09OX09VVExJTkVfQ09MT1JfTUlYRURcXG4nO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgfVxuXG4gICAgICBzaGFkZXJTZW1hbnRpY3NJbmZvQXJyYXkucHVzaChcbiAgICAgICAge1xuICAgICAgICAgIHNlbWFudGljOiAnb3V0bGluZVdpZHRoJyxcbiAgICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICAgICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlNjYWxhcixcbiAgICAgICAgICBzdGFnZTogU2hhZGVyVHlwZS5WZXJ0ZXhTaGFkZXIsXG4gICAgICAgICAgaW5pdGlhbFZhbHVlOiBTY2FsYXIuZnJvbUNvcHlOdW1iZXIodGhpcy5fX2Zsb2F0UHJvcGVydGllcy5fT3V0bGluZVdpZHRoKSxcbiAgICAgICAgICBtaW46IDAsXG4gICAgICAgICAgbWF4OiAxLFxuICAgICAgICAgIHZhbHVlU3RlcDogMC4wMDEsXG4gICAgICAgIH0sXG4gICAgICAgIHtcbiAgICAgICAgICBzZW1hbnRpYzogJ291dGxpbmVTY2FsZWRNYXhEaXN0YW5jZScsXG4gICAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICAgICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIsXG4gICAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuVmVydGV4U2hhZGVyLFxuICAgICAgICAgIGluaXRpYWxWYWx1ZTogU2NhbGFyLmZyb21Db3B5TnVtYmVyKHRoaXMuX19mbG9hdFByb3BlcnRpZXMuX091dGxpbmVTY2FsZWRNYXhEaXN0YW5jZSksXG4gICAgICAgICAgbWluOiAwLFxuICAgICAgICAgIG1heDogMTAsXG4gICAgICAgICAgdmFsdWVTdGVwOiAwLjAwMSxcbiAgICAgICAgfSxcbiAgICAgICAge1xuICAgICAgICAgIHNlbWFudGljOiAnb3V0bGluZUNvbG9yJyxcbiAgICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICAgICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlZlYzMsXG4gICAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIsXG4gICAgICAgICAgaW5pdGlhbFZhbHVlOiBWZWN0b3I0LmZyb21Db3B5QXJyYXkodGhpcy5fX3ZlY3RvclByb3BlcnRpZXMuX091dGxpbmVDb2xvciBhcyBBcnJheTQ8bnVtYmVyPiksXG4gICAgICAgICAgbWluOiAwLFxuICAgICAgICAgIG1heDogMSxcbiAgICAgICAgICB2YWx1ZVN0ZXA6IDAuMDAxLFxuICAgICAgICB9LFxuICAgICAgICB7XG4gICAgICAgICAgc2VtYW50aWM6ICdvdXRsaW5lTGlnaHRpbmdNaXgnLFxuICAgICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuU2NhbGFyLFxuICAgICAgICAgIHN0YWdlOiBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyLFxuICAgICAgICAgIGluaXRpYWxWYWx1ZTogU2NhbGFyLmZyb21Db3B5TnVtYmVyKHRoaXMuX19mbG9hdFByb3BlcnRpZXMuX091dGxpbmVMaWdodGluZ01peCksXG4gICAgICAgICAgbWluOiAwLFxuICAgICAgICAgIG1heDogMSxcbiAgICAgICAgICB2YWx1ZVN0ZXA6IDAuMDAxLFxuICAgICAgICB9LFxuICAgICAgICB7XG4gICAgICAgICAgc2VtYW50aWM6ICdhc3BlY3QnLFxuICAgICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuU2NhbGFyLFxuICAgICAgICAgIHN0YWdlOiBTaGFkZXJUeXBlLlZlcnRleFNoYWRlcixcbiAgICAgICAgICBpc0ludGVybmFsU2V0dGluZzogdHJ1ZSxcbiAgICAgICAgICBzb2xvRGF0dW06IHRydWUsXG4gICAgICAgICAgaW5pdGlhbFZhbHVlOiBTY2FsYXIuZnJvbUNvcHlOdW1iZXIoMS4wKSxcbiAgICAgICAgICBtaW46IDAuMSxcbiAgICAgICAgICBtYXg6IDEwLFxuICAgICAgICAgIHZhbHVlU3RlcDogMC4wMDEsXG4gICAgICAgIH1cbiAgICAgICk7XG4gICAgfVxuXG4gICAgaWYgKGlzTGlnaHRpbmcpIHtcbiAgICAgIHRoaXMuX19kZWZpbml0aW9ucyArPSAnI2RlZmluZSBSTl9JU19MSUdIVElOR1xcbic7XG4gICAgfVxuXG4gICAgaWYgKGlzU2tpbm5pbmcpIHtcbiAgICAgIHRoaXMuX19kZWZpbml0aW9ucyArPSAnI2RlZmluZSBSTl9JU19TS0lOTklOR1xcbic7XG4gICAgfVxuXG4gICAgaWYgKGlzTW9ycGhpbmcpIHtcbiAgICAgIHRoaXMuX19kZWZpbml0aW9ucyArPSAnI2RlZmluZSBSTl9JU19NT1JQSElOR1xcbic7XG4gICAgfVxuXG4gICAgaWYgKHVzZVRhbmdlbnRBdHRyaWJ1dGUpIHtcbiAgICAgIHRoaXMuX19kZWZpbml0aW9ucyArPSAnI2RlZmluZSBSTl9VU0VfVEFOR0VOVF9BVFRSSUJVVEVcXG4nO1xuICAgIH1cblxuICAgIC8vIFRleHR1cmVcbiAgICBpZiAodGhpcy5fX3RleHR1cmVQcm9wZXJ0aWVzLl9CdW1wTWFwID49IDApIHtcbiAgICAgIC8vdGV4dHVyZXMubGVuZ3RoIC0gMiBpcyBkdW1teVRleHR1cmVcbiAgICAgIHRoaXMuX19kZWZpbml0aW9ucyArPSAnI2RlZmluZSBSTl9NVE9PTl9IQVNfQlVNUE1BUFxcbic7XG4gICAgfVxuICAgIGlmICh0aGlzLl9fdGV4dHVyZVByb3BlcnRpZXMuX091dGxpbmVXaWR0aFRleHR1cmUgPj0gMCkge1xuICAgICAgLy90ZXh0dXJlcy5sZW5ndGggLSAyIGlzIGR1bW15VGV4dHVyZVxuICAgICAgdGhpcy5fX2RlZmluaXRpb25zICs9ICcjZGVmaW5lIFJOX01UT09OX0hBU19PVVRMSU5FX1dJRFRIX1RFWFRVUkVcXG4nO1xuICAgIH1cbiAgICB0ZXh0dXJlcyA9IFtlbmdpbmUuZHVtbXlUZXh0dXJlcy5kdW1teVdoaXRlVGV4dHVyZSwgZW5naW5lLmR1bW15VGV4dHVyZXMuZHVtbXlCbGFja1RleHR1cmVdO1xuICAgIHRoaXMuX190ZXh0dXJlUHJvcGVydGllcy5fQnVtcE1hcCA9IDA7XG4gICAgdGhpcy5fX3RleHR1cmVQcm9wZXJ0aWVzLl9FbWlzc2lvbk1hcCA9IDE7XG4gICAgdGhpcy5fX3RleHR1cmVQcm9wZXJ0aWVzLl9NYWluVGV4ID0gMDtcbiAgICB0aGlzLl9fdGV4dHVyZVByb3BlcnRpZXMuX091dGxpbmVXaWR0aFRleHR1cmUgPSAwO1xuICAgIHRoaXMuX190ZXh0dXJlUHJvcGVydGllcy5fVXZBbmltTWFza1RleHR1cmUgPSAwO1xuICAgIHRoaXMuX190ZXh0dXJlUHJvcGVydGllcy5fUmVjZWl2ZVNoYWRvd1RleHR1cmUgPSAwO1xuICAgIHRoaXMuX190ZXh0dXJlUHJvcGVydGllcy5fUmltVGV4dHVyZSA9IDE7XG4gICAgdGhpcy5fX3RleHR1cmVQcm9wZXJ0aWVzLl9TaGFkZVRleHR1cmUgPSAwO1xuICAgIHRoaXMuX190ZXh0dXJlUHJvcGVydGllcy5fU2hhZGluZ0dyYWRlVGV4dHVyZSA9IDA7XG4gICAgdGhpcy5fX3RleHR1cmVQcm9wZXJ0aWVzLl9TcGhlcmVBZGQgPSAxO1xuICAgIC8vIHRoaXMuX190ZXh0dXJlUHJvcGVydGllcy5fVXZBbmltTWFza1RleHR1cmUgPSAwO1xuICAgIHRoaXMuX19zZXREdW1teVRleHR1cmVzKHRleHR1cmVzLCBzYW1wbGVycywgc2hhZGVyU2VtYW50aWNzSW5mb0FycmF5LCBpc091dGxpbmUpO1xuXG4gICAgdGhpcy5zZXRTaGFkZXJTZW1hbnRpY3NJbmZvQXJyYXkoc2hhZGVyU2VtYW50aWNzSW5mb0FycmF5KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHVwIGR1bW15IHRleHR1cmVzIGFuZCB0aGVpciBhc3NvY2lhdGVkIHNoYWRlciBzZW1hbnRpY3MgaW5mb3JtYXRpb24uXG4gICAqIFRoaXMgbWV0aG9kIGNvbmZpZ3VyZXMgZGVmYXVsdCB0ZXh0dXJlIGJpbmRpbmdzIGZvciB2YXJpb3VzIE1Ub29uIHRleHR1cmUgc2xvdHNcbiAgICogYW5kIGFkZHMgY29ycmVzcG9uZGluZyBzaGFkZXIgc2VtYW50aWNzIGVudHJpZXMuXG4gICAqXG4gICAqIEBwYXJhbSB0ZXh0dXJlcyAtIEFycmF5IG9mIGF2YWlsYWJsZSB0ZXh0dXJlc1xuICAgKiBAcGFyYW0gc2FtcGxlcnMgLSBBcnJheSBvZiB0ZXh0dXJlIHNhbXBsZXJzXG4gICAqIEBwYXJhbSBzaGFkZXJTZW1hbnRpY3NJbmZvQXJyYXkgLSBBcnJheSB0byBwb3B1bGF0ZSB3aXRoIHNoYWRlciBzZW1hbnRpY3MgaW5mb3JtYXRpb25cbiAgICogQHBhcmFtIGlzT3V0bGluZSAtIFdoZXRoZXIgb3V0bGluZSB0ZXh0dXJlcyBzaG91bGQgYmUgaW5jbHVkZWRcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19zZXREdW1teVRleHR1cmVzKFxuICAgIHRleHR1cmVzOiBUZXh0dXJlW10sXG4gICAgc2FtcGxlcnM6IFNhbXBsZXJbXSxcbiAgICBzaGFkZXJTZW1hbnRpY3NJbmZvQXJyYXk6IFNoYWRlclNlbWFudGljc0luZm9bXSxcbiAgICBpc091dGxpbmU6IGJvb2xlYW5cbiAgKSB7XG4gICAgc2hhZGVyU2VtYW50aWNzSW5mb0FycmF5LnB1c2goXG4gICAgICB7XG4gICAgICAgIHNlbWFudGljOiAnbGl0Q29sb3JUZXh0dXJlJyxcbiAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5JbnQsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlRleHR1cmUyRCxcbiAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIsXG4gICAgICAgIGluaXRpYWxWYWx1ZTogWzEsIHRleHR1cmVzW3RoaXMuX190ZXh0dXJlUHJvcGVydGllcy5fTWFpblRleF0sIHNhbXBsZXJzW3RoaXMuX190ZXh0dXJlUHJvcGVydGllcy5fTWFpblRleF1dLFxuICAgICAgICBtaW46IDAsXG4gICAgICAgIG1heDogTnVtYmVyLk1BWF9TQUZFX0lOVEVHRVIsXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBzZW1hbnRpYzogJ3NoYWRlQ29sb3JUZXh0dXJlJyxcbiAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5JbnQsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlRleHR1cmUyRCxcbiAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIsXG4gICAgICAgIGluaXRpYWxWYWx1ZTogW1xuICAgICAgICAgIDIsXG4gICAgICAgICAgdGV4dHVyZXNbdGhpcy5fX3RleHR1cmVQcm9wZXJ0aWVzLl9TaGFkZVRleHR1cmVdLFxuICAgICAgICAgIHNhbXBsZXJzW3RoaXMuX190ZXh0dXJlUHJvcGVydGllcy5fU2hhZGVUZXh0dXJlXSxcbiAgICAgICAgXSxcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IE51bWJlci5NQVhfU0FGRV9JTlRFR0VSLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgc2VtYW50aWM6ICdyZWNlaXZlU2hhZG93VGV4dHVyZScsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuSW50LFxuICAgICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5UZXh0dXJlMkQsXG4gICAgICAgIHN0YWdlOiBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyLFxuICAgICAgICBpbml0aWFsVmFsdWU6IFtcbiAgICAgICAgICAzLFxuICAgICAgICAgIHRleHR1cmVzW3RoaXMuX190ZXh0dXJlUHJvcGVydGllcy5fUmVjZWl2ZVNoYWRvd1RleHR1cmVdLFxuICAgICAgICAgIHNhbXBsZXJzW3RoaXMuX190ZXh0dXJlUHJvcGVydGllcy5fUmVjZWl2ZVNoYWRvd1RleHR1cmVdLFxuICAgICAgICBdLFxuICAgICAgICBtaW46IDAsXG4gICAgICAgIG1heDogTnVtYmVyLk1BWF9TQUZFX0lOVEVHRVIsXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBzZW1hbnRpYzogJ3NoYWRpbmdHcmFkZVRleHR1cmUnLFxuICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkludCxcbiAgICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVGV4dHVyZTJELFxuICAgICAgICBzdGFnZTogU2hhZGVyVHlwZS5QaXhlbFNoYWRlcixcbiAgICAgICAgaW5pdGlhbFZhbHVlOiBbXG4gICAgICAgICAgNCxcbiAgICAgICAgICB0ZXh0dXJlc1t0aGlzLl9fdGV4dHVyZVByb3BlcnRpZXMuX1NoYWRpbmdHcmFkZVRleHR1cmVdLFxuICAgICAgICAgIHNhbXBsZXJzW3RoaXMuX190ZXh0dXJlUHJvcGVydGllcy5fU2hhZGluZ0dyYWRlVGV4dHVyZV0sXG4gICAgICAgIF0sXG4gICAgICAgIG1pbjogMCxcbiAgICAgICAgbWF4OiBOdW1iZXIuTUFYX1NBRkVfSU5URUdFUixcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIHNlbWFudGljOiAncmltVGV4dHVyZScsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuSW50LFxuICAgICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5UZXh0dXJlMkQsXG4gICAgICAgIHN0YWdlOiBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyLFxuICAgICAgICBpbml0aWFsVmFsdWU6IFtcbiAgICAgICAgICA1LFxuICAgICAgICAgIHRleHR1cmVzW3RoaXMuX190ZXh0dXJlUHJvcGVydGllcy5fUmltVGV4dHVyZV0sXG4gICAgICAgICAgc2FtcGxlcnNbdGhpcy5fX3RleHR1cmVQcm9wZXJ0aWVzLl9SaW1UZXh0dXJlXSxcbiAgICAgICAgXSxcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IE51bWJlci5NQVhfU0FGRV9JTlRFR0VSLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgc2VtYW50aWM6ICdtYXRDYXBUZXh0dXJlJyxcbiAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5JbnQsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlRleHR1cmUyRCxcbiAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIsXG4gICAgICAgIGluaXRpYWxWYWx1ZTogWzksIHRleHR1cmVzW3RoaXMuX190ZXh0dXJlUHJvcGVydGllcy5fU3BoZXJlQWRkXSwgc2FtcGxlcnNbdGhpcy5fX3RleHR1cmVQcm9wZXJ0aWVzLl9TcGhlcmVBZGRdXSxcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IE51bWJlci5NQVhfU0FGRV9JTlRFR0VSLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgc2VtYW50aWM6ICdlbWlzc2lvblRleHR1cmUnLFxuICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkludCxcbiAgICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVGV4dHVyZTJELFxuICAgICAgICBzdGFnZTogU2hhZGVyVHlwZS5QaXhlbFNoYWRlcixcbiAgICAgICAgaW5pdGlhbFZhbHVlOiBbXG4gICAgICAgICAgMTAsXG4gICAgICAgICAgdGV4dHVyZXNbdGhpcy5fX3RleHR1cmVQcm9wZXJ0aWVzLl9FbWlzc2lvbk1hcF0sXG4gICAgICAgICAgc2FtcGxlcnNbdGhpcy5fX3RleHR1cmVQcm9wZXJ0aWVzLl9FbWlzc2lvbk1hcF0sXG4gICAgICAgIF0sXG4gICAgICAgIG1pbjogMCxcbiAgICAgICAgbWF4OiBOdW1iZXIuTUFYX1NBRkVfSU5URUdFUixcbiAgICAgIH1cbiAgICApO1xuXG4gICAgc2hhZGVyU2VtYW50aWNzSW5mb0FycmF5LnB1c2goXG4gICAgICB7XG4gICAgICAgIC8vIG51bWJlciAwIG9mIHRleHR1cmUgaXMgdGhlIGRhdGEgVGV4dHVyZVxuICAgICAgICBzZW1hbnRpYzogJ25vcm1hbFRleHR1cmUnLFxuICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkludCxcbiAgICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVGV4dHVyZTJELFxuICAgICAgICBzdGFnZTogU2hhZGVyVHlwZS5QaXhlbFNoYWRlcixcbiAgICAgICAgaW5pdGlhbFZhbHVlOiBbMTEsIHRleHR1cmVzW3RoaXMuX190ZXh0dXJlUHJvcGVydGllcy5fQnVtcE1hcF0sIHNhbXBsZXJzW3RoaXMuX190ZXh0dXJlUHJvcGVydGllcy5fQnVtcE1hcF1dLFxuICAgICAgICBtaW46IDAsXG4gICAgICAgIG1heDogTnVtYmVyLk1BWF9TQUZFX0lOVEVHRVIsXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBzZW1hbnRpYzogJ3V2QW5pbWF0aW9uTWFza1RleHR1cmUnLFxuICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkludCxcbiAgICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVGV4dHVyZTJELFxuICAgICAgICBzdGFnZTogU2hhZGVyVHlwZS5QaXhlbFNoYWRlcixcbiAgICAgICAgaW5pdGlhbFZhbHVlOiBbXG4gICAgICAgICAgMTIsXG4gICAgICAgICAgdGV4dHVyZXNbdGhpcy5fX3RleHR1cmVQcm9wZXJ0aWVzLl9VdkFuaW1NYXNrVGV4dHVyZV0sXG4gICAgICAgICAgc2FtcGxlcnNbdGhpcy5fX3RleHR1cmVQcm9wZXJ0aWVzLl9VdkFuaW1NYXNrVGV4dHVyZV0sXG4gICAgICAgIF0sXG4gICAgICAgIG1pbjogMCxcbiAgICAgICAgbWF4OiBOdW1iZXIuTUFYX1NBRkVfSU5URUdFUixcbiAgICAgIH1cbiAgICApO1xuXG4gICAgaWYgKGlzT3V0bGluZSkge1xuICAgICAgc2hhZGVyU2VtYW50aWNzSW5mb0FycmF5LnB1c2goe1xuICAgICAgICBzZW1hbnRpYzogJ291dGxpbmVXaWR0aFRleHR1cmUnLFxuICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkludCxcbiAgICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVGV4dHVyZTJELFxuICAgICAgICBzdGFnZTogU2hhZGVyVHlwZS5WZXJ0ZXhTaGFkZXIsXG4gICAgICAgIGluaXRpYWxWYWx1ZTogW1xuICAgICAgICAgIDEzLFxuICAgICAgICAgIHRleHR1cmVzW3RoaXMuX190ZXh0dXJlUHJvcGVydGllcy5fT3V0bGluZVdpZHRoVGV4dHVyZV0sXG4gICAgICAgICAgc2FtcGxlcnNbdGhpcy5fX3RleHR1cmVQcm9wZXJ0aWVzLl9PdXRsaW5lV2lkdGhUZXh0dXJlXSxcbiAgICAgICAgXSxcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IE51bWJlci5NQVhfU0FGRV9JTlRFR0VSLFxuICAgICAgfSk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENvbmZpZ3VyZXMgbWF0ZXJpYWwgcGFyYW1ldGVycyBiYXNlZCBvbiBNVG9vbiBwcm9wZXJ0aWVzLlxuICAgKiBUaGlzIG1ldGhvZCBzZXRzIHVwIGJsZW5kaW5nIG1vZGVzLCBjdWxsaW5nLCBhbmQgb3RoZXIgcmVuZGVyaW5nIHN0YXRlc1xuICAgKiBiYXNlZCBvbiB0aGUgbWF0ZXJpYWwncyBNVG9vbiBwcm9wZXJ0aWVzLlxuICAgKlxuICAgKiBAcGFyYW0gbWF0ZXJpYWwgLSBUaGUgbWF0ZXJpYWwgaW5zdGFuY2UgdG8gY29uZmlndXJlXG4gICAqIEBwYXJhbSBpc091dGxpbmUgLSBXaGV0aGVyIHRoaXMgaXMgYW4gb3V0bGluZSBtYXRlcmlhbFxuICAgKi9cbiAgc2V0TWF0ZXJpYWxQYXJhbWV0ZXJzKGVuZ2luZTogRW5naW5lLCBtYXRlcmlhbDogTWF0ZXJpYWwsIGlzT3V0bGluZTogYm9vbGVhbikge1xuICAgIGlmICh0aGlzLl9fZmxvYXRQcm9wZXJ0aWVzLl9CbGVuZE1vZGUgIT09IDApIHtcbiAgICAgIHN3aXRjaCAodGhpcy5fX2Zsb2F0UHJvcGVydGllcy5fQmxlbmRNb2RlKSB7XG4gICAgICAgIGNhc2UgMTpcbiAgICAgICAgICB0aGlzLl9fZGVmaW5pdGlvbnMgKz0gJyNkZWZpbmUgUk5fQUxQSEFURVNUX09OXFxuJztcbiAgICAgICAgICBtYXRlcmlhbC5hbHBoYU1vZGUgPSBBbHBoYU1vZGUuTWFzaztcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSAyOlxuICAgICAgICAgIHRoaXMuX19kZWZpbml0aW9ucyArPSAnI2RlZmluZSBSTl9BTFBIQUJMRU5EX09OXFxuJztcbiAgICAgICAgICBtYXRlcmlhbC5hbHBoYU1vZGUgPSBBbHBoYU1vZGUuQmxlbmQ7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgMzpcbiAgICAgICAgICB0aGlzLl9fZGVmaW5pdGlvbnMgKz0gJyNkZWZpbmUgUk5fQUxQSEFCTEVORF9PTlxcbic7XG4gICAgICAgICAgbWF0ZXJpYWwuYWxwaGFNb2RlID0gQWxwaGFNb2RlLkJsZW5kO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgfVxuXG4gICAgICBjb25zdCBibGVuZEVxdWF0aW9uTW9kZSA9IDMyNzc0OyAvLyBnbC5GVU5DX0FERFxuICAgICAgY29uc3QgYmxlbmRFcXVhdGlvbk1vZGVBbHBoYSA9IE1Ub29uMHhNYXRlcmlhbENvbnRlbnQuX19nZXRVc2FibGVCbGVuZEVxdWF0aW9uTW9kZUFscGhhKGVuZ2luZSk7XG4gICAgICBjb25zdCBibGVuZEZ1bmNTcmNGYWN0b3IgPSBNVG9vbjB4TWF0ZXJpYWxDb250ZW50LnVuaXR5QmxlbmRFbnVtQ29ycmVzcG9uZGVuY2UodGhpcy5fX2Zsb2F0UHJvcGVydGllcy5fU3JjQmxlbmQpO1xuICAgICAgY29uc3QgYmxlbmRGdW5jRHN0RmFjdG9yID0gTVRvb24weE1hdGVyaWFsQ29udGVudC51bml0eUJsZW5kRW51bUNvcnJlc3BvbmRlbmNlKHRoaXMuX19mbG9hdFByb3BlcnRpZXMuX0RzdEJsZW5kKTtcblxuICAgICAgbWF0ZXJpYWwuc2V0QmxlbmRFcXVhdGlvbk1vZGUoXG4gICAgICAgIEJsZW5kLmZyb20oYmxlbmRFcXVhdGlvbk1vZGUpLFxuICAgICAgICBibGVuZEVxdWF0aW9uTW9kZUFscGhhICE9IG51bGwgPyBCbGVuZC5mcm9tKGJsZW5kRXF1YXRpb25Nb2RlQWxwaGEpIDogdW5kZWZpbmVkXG4gICAgICApO1xuICAgICAgbWF0ZXJpYWwuc2V0QmxlbmRGdW5jRmFjdG9yKEJsZW5kLmZyb20oYmxlbmRGdW5jU3JjRmFjdG9yKSwgQmxlbmQuZnJvbShibGVuZEZ1bmNEc3RGYWN0b3IpKTtcbiAgICB9XG5cbiAgICBpZiAoaXNPdXRsaW5lKSB7XG4gICAgICBzd2l0Y2ggKHRoaXMuX19mbG9hdFByb3BlcnRpZXMuX091dGxpbmVDdWxsTW9kZSkge1xuICAgICAgICBjYXNlIDA6XG4gICAgICAgICAgbWF0ZXJpYWwuY3VsbEZhY2UgPSBmYWxzZTtcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSAxOlxuICAgICAgICAgIG1hdGVyaWFsLmN1bGxGYWNlID0gdHJ1ZTtcbiAgICAgICAgICBtYXRlcmlhbC5jdWxsRmFjZUJhY2sgPSBmYWxzZTtcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSAyOlxuICAgICAgICAgIG1hdGVyaWFsLmN1bGxGYWNlID0gdHJ1ZTtcbiAgICAgICAgICBtYXRlcmlhbC5jdWxsRmFjZUJhY2sgPSB0cnVlO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgIH0gZWxzZSB7XG4gICAgICBzd2l0Y2ggKHRoaXMuX19mbG9hdFByb3BlcnRpZXMuX0N1bGxNb2RlKSB7XG4gICAgICAgIGNhc2UgMDpcbiAgICAgICAgICBtYXRlcmlhbC5jdWxsRmFjZSA9IGZhbHNlO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlIDE6XG4gICAgICAgICAgbWF0ZXJpYWwuY3VsbEZhY2UgPSB0cnVlO1xuICAgICAgICAgIG1hdGVyaWFsLmN1bGxGYWNlQmFjayA9IGZhbHNlO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlIDI6XG4gICAgICAgICAgbWF0ZXJpYWwuY3VsbEZhY2UgPSB0cnVlO1xuICAgICAgICAgIG1hdGVyaWFsLmN1bGxGYWNlQmFjayA9IHRydWU7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICB9XG4gICAgfVxuXG4gICAgbWF0ZXJpYWwueldyaXRlV2hlbkJsZW5kID0gdGhpcy5fX2Zsb2F0UHJvcGVydGllcy5fWldyaXRlID09PSAxO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHVzYWJsZSBibGVuZCBlcXVhdGlvbiBtb2RlIGZvciBhbHBoYSBibGVuZGluZy5cbiAgICogVGhpcyBtZXRob2QgZGV0ZXJtaW5lcyB0aGUgYXBwcm9wcmlhdGUgYmxlbmQgZXF1YXRpb24gbW9kZSBiYXNlZCBvblxuICAgKiB0aGUgY3VycmVudCByZW5kZXJpbmcgQVBJIGFuZCBhdmFpbGFibGUgZXh0ZW5zaW9ucy5cbiAgICpcbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAgICogQHJldHVybnMgVGhlIGJsZW5kIGVxdWF0aW9uIG1vZGUgZm9yIGFscGhhIGNoYW5uZWxcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0VXNhYmxlQmxlbmRFcXVhdGlvbk1vZGVBbHBoYShlbmdpbmU6IEVuZ2luZSk6IG51bWJlciB7XG4gICAgaWYgKGVuZ2luZS5lbmdpbmVTdGF0ZS5jdXJyZW50UmVuZGVyQmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHUFUpIHtcbiAgICAgIHJldHVybiAzMjc3NjsgLy8gZ2wuTUFYXG4gICAgfVxuICAgIGNvbnN0IHdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5ID0gZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIGNvbnN0IGdsdyA9IHdlYkdMUmVzb3VyY2VSZXBvc2l0b3J5LmN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyO1xuICAgIGNvbnN0IGdsID0gZ2x3IS5nZXRSYXdDb250ZXh0QXNXZWJHTDIoKTtcbiAgICBpZiAoZ2x3IS5pc1dlYkdMMikge1xuICAgICAgcmV0dXJuIGdsLk1BWDtcbiAgICB9XG4gICAgaWYgKGdsdyEud2ViZ2wxRXh0Qk0pIHtcbiAgICAgIHJldHVybiBnbHchLndlYmdsMUV4dEJNLk1BWF9FWFQ7XG4gICAgfVxuICAgIHJldHVybiBnbC5GVU5DX0FERDtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIGludGVybmFsIHNoYWRlciBwYXJhbWV0ZXJzIGZvciBXZWJHUFUgcmVuZGVyaW5nLlxuICAgKiBUaGlzIG1ldGhvZCBjb25maWd1cmVzIGNhbWVyYS1yZWxhdGVkIGFuZCBJQkwgKEltYWdlLUJhc2VkIExpZ2h0aW5nKSBwYXJhbWV0ZXJzXG4gICAqIHRoYXQgYXJlIG1hbmFnZWQgaW50ZXJuYWxseSBieSB0aGUgbWF0ZXJpYWwgc3lzdGVtLlxuICAgKlxuICAgKiBAcGFyYW0gcGFyYW1zIC0gT2JqZWN0IGNvbnRhaW5pbmcgbWF0ZXJpYWwgYW5kIHJlbmRlcmluZyBhcmd1bWVudHNcbiAgICogQHBhcmFtIHBhcmFtcy5tYXRlcmlhbCAtIFRoZSBtYXRlcmlhbCBpbnN0YW5jZSB0byBjb25maWd1cmVcbiAgICogQHBhcmFtIHBhcmFtcy5hcmdzIC0gV2ViR1BVIHJlbmRlcmluZyBhcmd1bWVudHNcbiAgICovXG4gIF9zZXRJbnRlcm5hbFNldHRpbmdQYXJhbWV0ZXJzVG9HcHVXZWJHcHUoe1xuICAgIGVuZ2luZSxcbiAgICBtYXRlcmlhbCxcbiAgICBhcmdzLFxuICB9OiB7XG4gICAgZW5naW5lOiBFbmdpbmU7XG4gICAgbWF0ZXJpYWw6IE1hdGVyaWFsO1xuICAgIGFyZ3M6IFJlbmRlcmluZ0FyZ1dlYkdwdTtcbiAgfSkge1xuICAgIGxldCBjYW1lcmFDb21wb25lbnQgPSBlbmdpbmUuY29tcG9uZW50UmVwb3NpdG9yeS5nZXRDb21wb25lbnRGcm9tQ29tcG9uZW50VElEKFxuICAgICAgV2VsbEtub3duQ29tcG9uZW50VElEcy5DYW1lcmFDb21wb25lbnRUSUQsXG4gICAgICBhcmdzLmNhbWVyYUNvbXBvbmVudFNpZFxuICAgICkgYXMgQ2FtZXJhQ29tcG9uZW50O1xuICAgIG1hdGVyaWFsLnNldFBhcmFtZXRlcignY2FtZXJhVXAnLCBjYW1lcmFDb21wb25lbnQudXBJbm5lcik7XG5cbiAgICBpZiAodGhpcy5fX091dGxpbmVXaWR0aE1vZGVJc1NjcmVlbikge1xuICAgICAgbWF0ZXJpYWwuc2V0UGFyYW1ldGVyKCdhc3BlY3QnLCBjYW1lcmFDb21wb25lbnQuYXNwZWN0KTtcbiAgICB9XG5cbiAgICBjb25zdCB7XG4gICAgICBtaXBtYXBMZXZlbE51bWJlcixcbiAgICAgIGlibE1pcExldmVsU2tpcCxcbiAgICAgIG1lc2hSZW5kZXJDb21wb25lbnQsXG4gICAgICBkaWZmdXNlSGRyaVR5cGUsXG4gICAgICBzcGVjdWxhckhkcmlUeXBlLFxuICAgICAgZGlmZnVzZUNvbnRyaWJ1dGlvbixcbiAgICAgIHNwZWN1bGFyQ29udHJpYnV0aW9uLFxuICAgIH0gPSBNVG9vbjB4TWF0ZXJpYWxDb250ZW50Ll9fc2V0dXBIZHJpUGFyYW1ldGVycyhhcmdzKTtcbiAgICBjb25zdCB0bXBfdmVjdG9yNCA9IEFic3RyYWN0TWF0ZXJpYWxDb250ZW50Ll9fdG1wX3ZlY3RvcjQ7XG4gICAgdG1wX3ZlY3RvcjQueCA9IG1pcG1hcExldmVsTnVtYmVyO1xuICAgIHRtcF92ZWN0b3I0LnkgPSBkaWZmdXNlQ29udHJpYnV0aW9uO1xuICAgIHRtcF92ZWN0b3I0LnogPSBzcGVjdWxhckNvbnRyaWJ1dGlvbjtcbiAgICB0bXBfdmVjdG9yNC53ID0gbWVzaFJlbmRlckNvbXBvbmVudCEucm90YXRpb25PZkN1YmVNYXA7XG4gICAgbWF0ZXJpYWwuc2V0UGFyYW1ldGVyKCdpYmxQYXJhbWV0ZXInLCB0bXBfdmVjdG9yNCk7XG4gICAgbWF0ZXJpYWwuc2V0UGFyYW1ldGVyKCdpYmxNaXBMZXZlbFNraXAnLCBpYmxNaXBMZXZlbFNraXApO1xuICAgIGNvbnN0IHRtcF92ZWN0b3IyID0gQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQuX190bXBfdmVjdG9yMjtcbiAgICB0bXBfdmVjdG9yMi54ID0gZGlmZnVzZUhkcmlUeXBlO1xuICAgIHRtcF92ZWN0b3IyLnkgPSBzcGVjdWxhckhkcmlUeXBlO1xuICAgIG1hdGVyaWFsLnNldFBhcmFtZXRlcignaGRyaUZvcm1hdCcsIHRtcF92ZWN0b3IyKTtcblxuICAgIGNvbnN0IG1lc2hSZW5kZXJlckNvbXBvbmVudCA9IGFyZ3MuZW50aXR5LnRyeVRvR2V0TWVzaFJlbmRlcmVyKCk7XG4gICAgaWYgKFxuICAgICAgbWVzaFJlbmRlcmVyQ29tcG9uZW50ICE9IG51bGwgJiZcbiAgICAgIG1lc2hSZW5kZXJlckNvbXBvbmVudC5kaWZmdXNlQ3ViZU1hcCAhPSBudWxsICYmXG4gICAgICBtZXNoUmVuZGVyZXJDb21wb25lbnQuc3BlY3VsYXJDdWJlTWFwICE9IG51bGxcbiAgICApIHtcbiAgICAgIGNvbnN0IGlibFBhcmFtZXRlclZlYzQgPSBNdXRhYmxlVmVjdG9yNC56ZXJvKCk7XG4gICAgICBjb25zdCBoZHJpRm9ybWF0VmVjMiA9IE11dGFibGVWZWN0b3IyLnplcm8oKTtcblxuICAgICAgaWJsUGFyYW1ldGVyVmVjNC54ID0gbWVzaFJlbmRlcmVyQ29tcG9uZW50LnNwZWN1bGFyQ3ViZU1hcC5taXBtYXBMZXZlbE51bWJlcjtcbiAgICAgIGlibFBhcmFtZXRlclZlYzQueSA9IG1lc2hSZW5kZXJlckNvbXBvbmVudC5kaWZmdXNlQ3ViZU1hcENvbnRyaWJ1dGlvbjtcbiAgICAgIGlibFBhcmFtZXRlclZlYzQueiA9IG1lc2hSZW5kZXJlckNvbXBvbmVudC5zcGVjdWxhckN1YmVNYXBDb250cmlidXRpb247XG4gICAgICBpYmxQYXJhbWV0ZXJWZWM0LncgPSBtZXNoUmVuZGVyZXJDb21wb25lbnQucm90YXRpb25PZkN1YmVNYXA7XG4gICAgICBtYXRlcmlhbC5zZXRQYXJhbWV0ZXIoJ2libFBhcmFtZXRlcicsIGlibFBhcmFtZXRlclZlYzQpO1xuICAgICAgbWF0ZXJpYWwuc2V0UGFyYW1ldGVyKCdpYmxNaXBMZXZlbFNraXAnLCBtZXNoUmVuZGVyZXJDb21wb25lbnQuc3BlY3VsYXJDdWJlTWFwLmlibE1pcExldmVsU2tpcCk7XG5cbiAgICAgIGhkcmlGb3JtYXRWZWMyLnggPSBtZXNoUmVuZGVyZXJDb21wb25lbnQuZGlmZnVzZUN1YmVNYXAuaGRyaUZvcm1hdC5pbmRleDtcbiAgICAgIGhkcmlGb3JtYXRWZWMyLnkgPSBtZXNoUmVuZGVyZXJDb21wb25lbnQuc3BlY3VsYXJDdWJlTWFwLmhkcmlGb3JtYXQuaW5kZXg7XG4gICAgICBtYXRlcmlhbC5zZXRQYXJhbWV0ZXIoJ2hkcmlGb3JtYXQnLCBoZHJpRm9ybWF0VmVjMik7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgc2hhZGVyLXNwZWNpZmljIGludGVybmFsIHBhcmFtZXRlcnMgZm9yIFdlYkdMIHJlbmRlcmluZy5cbiAgICogVGhpcyBtZXRob2QgaXMgY2FsbGVkIG9uY2UgcGVyIHNoYWRlciBwcm9ncmFtIGFuZCBzZXRzIHVwXG4gICAqIElCTCBlbnZpcm9ubWVudCB0ZXh0dXJlcyBhbmQgb3RoZXIgcHJvZ3JhbS1sZXZlbCB1bmlmb3Jtcy5cbiAgICpcbiAgICogQHBhcmFtIHBhcmFtcyAtIE9iamVjdCBjb250YWluaW5nIHJlbmRlcmluZyBwYXJhbWV0ZXJzXG4gICAqIEBwYXJhbSBwYXJhbXMuc2hhZGVyUHJvZ3JhbSAtIFRoZSBXZWJHTCBzaGFkZXIgcHJvZ3JhbVxuICAgKiBAcGFyYW0gcGFyYW1zLmFyZ3MgLSBXZWJHTCByZW5kZXJpbmcgYXJndW1lbnRzXG4gICAqL1xuICBfc2V0SW50ZXJuYWxTZXR0aW5nUGFyYW1ldGVyc1RvR3B1V2ViR0xQZXJTaGFkZXJQcm9ncmFtKHtcbiAgICBlbmdpbmUsXG4gICAgbWF0ZXJpYWwsXG4gICAgc2hhZGVyUHJvZ3JhbSxcbiAgICBhcmdzLFxuICB9OiB7XG4gICAgZW5naW5lOiBFbmdpbmU7XG4gICAgbWF0ZXJpYWw6IE1hdGVyaWFsO1xuICAgIHNoYWRlclByb2dyYW06IFdlYkdMUHJvZ3JhbTtcbiAgICBhcmdzOiBSZW5kZXJpbmdBcmdXZWJHTDtcbiAgfSkge1xuICAgIGNvbnN0IHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5ID0gZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5O1xuICAgIC8vIElCTCBFbnYgbWFwXG4gICAgY29uc3QgZGlmZnVzZUVudiA9IG1hdGVyaWFsLmdldFRleHR1cmVQYXJhbWV0ZXIoU2hhZGVyU2VtYW50aWNzLkRpZmZ1c2VFbnZUZXh0dXJlLnN0cik7XG4gICAgaWYgKGRpZmZ1c2VFbnYgIT0gbnVsbCkge1xuICAgICAgY29uc3QgZGlmZnVzZUVudlNsb3QgPSBkaWZmdXNlRW52WzBdO1xuICAgICAgaWYgKGFyZ3MuZGlmZnVzZUN1YmU/LmlzVGV4dHVyZVJlYWR5KSB7XG4gICAgICAgIHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LnNldFVuaWZvcm0xaUZvclRleHR1cmUoc2hhZGVyUHJvZ3JhbSwgU2hhZGVyU2VtYW50aWNzLkRpZmZ1c2VFbnZUZXh0dXJlLnN0ciwgW1xuICAgICAgICAgIGRpZmZ1c2VFbnZTbG90LFxuICAgICAgICAgIGFyZ3MuZGlmZnVzZUN1YmUsXG4gICAgICAgICAgdGhpcy5fX2RpZmZ1c2VJYmxDdWJlTWFwU2FtcGxlcixcbiAgICAgICAgXSk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICB3ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5zZXRVbmlmb3JtMWlGb3JUZXh0dXJlKHNoYWRlclByb2dyYW0sIFNoYWRlclNlbWFudGljcy5EaWZmdXNlRW52VGV4dHVyZS5zdHIsIFtcbiAgICAgICAgICBkaWZmdXNlRW52U2xvdCxcbiAgICAgICAgICBlbmdpbmUuZHVtbXlUZXh0dXJlcy5kdW1teUJsYWNrQ3ViZVRleHR1cmUsXG4gICAgICAgIF0pO1xuICAgICAgfVxuICAgIH1cbiAgICAvLyBpZiAoYXJncy5zcGVjdWxhckN1YmUgJiYgYXJncy5zcGVjdWxhckN1YmUuaXNUZXh0dXJlUmVhZHkpIHtcbiAgICAvLyAgIHdlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LnNldFVuaWZvcm0xaUZvclRleHR1cmUoXG4gICAgLy8gICAgIHNoYWRlclByb2dyYW0sXG4gICAgLy8gICAgIFNoYWRlclNlbWFudGljcy5TcGVjdWxhckVudlRleHR1cmUuc3RyLFxuICAgIC8vICAgICBbNywgYXJncy5zcGVjdWxhckN1YmUsIE1Ub29uMHhNYXRlcmlhbENvbnRlbnQuX19zcGVjdWxhcklibEN1YmVNYXBTYW1wbGVyXVxuICAgIC8vICAgKTtcbiAgICAvLyB9IGVsc2Uge1xuICAgIC8vICAgd2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuc2V0VW5pZm9ybTFpRm9yVGV4dHVyZShcbiAgICAvLyAgICAgc2hhZGVyUHJvZ3JhbSxcbiAgICAvLyAgICAgU2hhZGVyU2VtYW50aWNzLlNwZWN1bGFyRW52VGV4dHVyZS5zdHIsXG4gICAgLy8gICAgIFs3LCBkdW1teUJsYWNrQ3ViZVRleHR1cmVdXG4gICAgLy8gICApO1xuICAgIC8vIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIG1hdGVyaWFsLXNwZWNpZmljIGludGVybmFsIHBhcmFtZXRlcnMgZm9yIFdlYkdMIHJlbmRlcmluZy5cbiAgICogVGhpcyBtZXRob2QgaXMgY2FsbGVkIHBlciBtYXRlcmlhbCBhbmQgY29uZmlndXJlcyBtYXRyaWNlcywgbGlnaHRpbmcsXG4gICAqIG1vcnBoaW5nLCBza2lubmluZywgYW5kIG90aGVyIHBlci1tYXRlcmlhbCB1bmlmb3Jtcy5cbiAgICpcbiAgICogQHBhcmFtIHBhcmFtcyAtIE9iamVjdCBjb250YWluaW5nIHJlbmRlcmluZyBwYXJhbWV0ZXJzXG4gICAqIEBwYXJhbSBwYXJhbXMuZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZVxuICAgKiBAcGFyYW0gcGFyYW1zLm1hdGVyaWFsIC0gVGhlIG1hdGVyaWFsIGluc3RhbmNlXG4gICAqIEBwYXJhbSBwYXJhbXMuc2hhZGVyUHJvZ3JhbSAtIFRoZSBXZWJHTCBzaGFkZXIgcHJvZ3JhbVxuICAgKiBAcGFyYW0gcGFyYW1zLmZpcnN0VGltZSAtIFdoZXRoZXIgdGhpcyBpcyB0aGUgZmlyc3QgdGltZSBzZXR1cFxuICAgKiBAcGFyYW0gcGFyYW1zLmFyZ3MgLSBXZWJHTCByZW5kZXJpbmcgYXJndW1lbnRzXG4gICAqL1xuICBfc2V0SW50ZXJuYWxTZXR0aW5nUGFyYW1ldGVyc1RvR3B1V2ViR0xQZXJNYXRlcmlhbCh7XG4gICAgZW5naW5lLFxuICAgIG1hdGVyaWFsLFxuICAgIHNoYWRlclByb2dyYW0sXG4gICAgZmlyc3RUaW1lLFxuICAgIGFyZ3MsXG4gIH06IHtcbiAgICBlbmdpbmU6IEVuZ2luZTtcbiAgICBtYXRlcmlhbDogTWF0ZXJpYWw7XG4gICAgc2hhZGVyUHJvZ3JhbTogV2ViR0xQcm9ncmFtO1xuICAgIGZpcnN0VGltZTogYm9vbGVhbjtcbiAgICBhcmdzOiBSZW5kZXJpbmdBcmdXZWJHTDtcbiAgfSkge1xuICAgIGxldCBjYW1lcmFDb21wb25lbnQgPSBhcmdzLnJlbmRlclBhc3MuY2FtZXJhQ29tcG9uZW50O1xuICAgIGlmIChjYW1lcmFDb21wb25lbnQgPT0gbnVsbCkge1xuICAgICAgY2FtZXJhQ29tcG9uZW50ID0gZW5naW5lLmNvbXBvbmVudFJlcG9zaXRvcnkuZ2V0Q29tcG9uZW50KFxuICAgICAgICBDYW1lcmFDb21wb25lbnQsXG4gICAgICAgIENhbWVyYUNvbXBvbmVudC5nZXRDdXJyZW50KGVuZ2luZSlcbiAgICAgICkgYXMgQ2FtZXJhQ29tcG9uZW50O1xuICAgIH1cblxuICAgIG1hdGVyaWFsLnNldFBhcmFtZXRlcignY2FtZXJhVXAnLCBjYW1lcmFDb21wb25lbnQudXBJbm5lcik7XG5cbiAgICBpZiAodGhpcy5fX091dGxpbmVXaWR0aE1vZGVJc1NjcmVlbikge1xuICAgICAgbWF0ZXJpYWwuc2V0UGFyYW1ldGVyKCdhc3BlY3QnLCBjYW1lcmFDb21wb25lbnQuYXNwZWN0KTtcbiAgICB9XG5cbiAgICAvLyBJQkwgUGFyYW1ldGVyc1xuICAgIGNvbnN0IHtcbiAgICAgIG1pcG1hcExldmVsTnVtYmVyLFxuICAgICAgaWJsTWlwTGV2ZWxTa2lwLFxuICAgICAgbWVzaFJlbmRlckNvbXBvbmVudCxcbiAgICAgIGRpZmZ1c2VIZHJpVHlwZSxcbiAgICAgIHNwZWN1bGFySGRyaVR5cGUsXG4gICAgICBkaWZmdXNlQ29udHJpYnV0aW9uLFxuICAgICAgc3BlY3VsYXJDb250cmlidXRpb24sXG4gICAgfSA9IE1Ub29uMHhNYXRlcmlhbENvbnRlbnQuX19zZXR1cEhkcmlQYXJhbWV0ZXJzKGFyZ3MpO1xuICAgIGNvbnN0IHRtcF92ZWN0b3I0ID0gQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQuX190bXBfdmVjdG9yNDtcbiAgICB0bXBfdmVjdG9yNC54ID0gbWlwbWFwTGV2ZWxOdW1iZXI7XG4gICAgdG1wX3ZlY3RvcjQueSA9IGRpZmZ1c2VDb250cmlidXRpb247XG4gICAgdG1wX3ZlY3RvcjQueiA9IHNwZWN1bGFyQ29udHJpYnV0aW9uO1xuICAgIHRtcF92ZWN0b3I0LncgPSBtZXNoUmVuZGVyQ29tcG9uZW50IS5yb3RhdGlvbk9mQ3ViZU1hcDtcbiAgICBtYXRlcmlhbC5zZXRQYXJhbWV0ZXIoJ2libFBhcmFtZXRlcicsIHRtcF92ZWN0b3I0KTtcbiAgICBtYXRlcmlhbC5zZXRQYXJhbWV0ZXIoJ2libE1pcExldmVsU2tpcCcsIGlibE1pcExldmVsU2tpcCk7XG4gICAgY29uc3QgdG1wX3ZlY3RvcjIgPSBBYnN0cmFjdE1hdGVyaWFsQ29udGVudC5fX3RtcF92ZWN0b3IyO1xuICAgIHRtcF92ZWN0b3IyLnggPSBkaWZmdXNlSGRyaVR5cGU7XG4gICAgdG1wX3ZlY3RvcjIueSA9IHNwZWN1bGFySGRyaVR5cGU7XG4gICAgbWF0ZXJpYWwuc2V0UGFyYW1ldGVyKCdoZHJpRm9ybWF0JywgdG1wX3ZlY3RvcjIpO1xuXG4gICAgLy8gTW9ycGhcbiAgICB0aGlzLnNldE1vcnBoSW5mbyhlbmdpbmUsIHNoYWRlclByb2dyYW0sIGFyZ3MucHJpbWl0aXZlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb252ZXJ0cyBVbml0eSBibGVuZCBtb2RlIGVudW0gdmFsdWVzIHRvIGNvcnJlc3BvbmRpbmcgV2ViR0wgYmxlbmQgY29uc3RhbnRzLlxuICAgKiBUaGlzIG1ldGhvZCBtYXBzIFVuaXR5J3MgYmxlbmQgbW9kZSBlbnVtZXJhdGlvbiB0byB0aGUgYXBwcm9wcmlhdGVcbiAgICogV2ViR0wgYmxlbmQgZnVuY3Rpb24gY29uc3RhbnRzIGZvciBwcm9wZXIgYWxwaGEgYmxlbmRpbmcuXG4gICAqXG4gICAqIEBwYXJhbSBlbnVtTnVtYmVyIC0gVW5pdHkgYmxlbmQgbW9kZSBlbnVtIHZhbHVlXG4gICAqIEByZXR1cm5zIENvcnJlc3BvbmRpbmcgV2ViR0wgYmxlbmQgY29uc3RhbnRcbiAgICovXG4gIHN0YXRpYyB1bml0eUJsZW5kRW51bUNvcnJlc3BvbmRlbmNlKGVudW1OdW1iZXI6IG51bWJlcikge1xuICAgIGxldCByZXN1bHQgPSBHTF9aRVJPIGFzIG51bWJlcjsgLy8gZ2wuWkVST1xuICAgIHN3aXRjaCAoZW51bU51bWJlcikge1xuICAgICAgY2FzZSAwOlxuICAgICAgICByZXN1bHQgPSBHTF9aRVJPO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgMTpcbiAgICAgICAgcmVzdWx0ID0gR0xfT05FO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgMjpcbiAgICAgICAgcmVzdWx0ID0gR0xfRFNUX0NPTE9SO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgMzpcbiAgICAgICAgcmVzdWx0ID0gR0xfU1JDX0NPTE9SO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgNDpcbiAgICAgICAgcmVzdWx0ID0gR0xfT05FX01JTlVTX0RTVF9DT0xPUjtcbiAgICAgICAgYnJlYWs7XG4gICAgICBjYXNlIDU6XG4gICAgICAgIHJlc3VsdCA9IEdMX1NSQ19BTFBIQTtcbiAgICAgICAgYnJlYWs7XG4gICAgICBjYXNlIDY6XG4gICAgICAgIHJlc3VsdCA9IEdMX09ORV9NSU5VU19TUkNfQ09MT1I7XG4gICAgICAgIGJyZWFrO1xuICAgICAgY2FzZSA3OlxuICAgICAgICByZXN1bHQgPSBHTF9EU1RfQUxQSEE7XG4gICAgICAgIGJyZWFrO1xuICAgICAgY2FzZSA4OlxuICAgICAgICByZXN1bHQgPSBHTF9PTkVfTUlOVVNfRFNUX0FMUEhBO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgOTpcbiAgICAgICAgcmVzdWx0ID0gR0xfU1JDX0FMUEhBX1NBVFVSQVRFO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgMTA6XG4gICAgICAgIHJlc3VsdCA9IEdMX09ORV9NSU5VU19TUkNfQUxQSEE7XG4gICAgICAgIGJyZWFrO1xuICAgIH1cbiAgICByZXR1cm4gcmVzdWx0O1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdXAgSERSSSAoSGlnaCBEeW5hbWljIFJhbmdlIEltYWdpbmcpIHBhcmFtZXRlcnMgZm9yIElCTC5cbiAgICogVGhpcyBtZXRob2QgZXh0cmFjdHMgYW5kIHByZXBhcmVzIEhEUkktcmVsYXRlZCBwYXJhbWV0ZXJzIGZyb20gdGhlXG4gICAqIHJlbmRlcmluZyBhcmd1bWVudHMgZm9yIHVzZSBpbiBpbWFnZS1iYXNlZCBsaWdodGluZyBjYWxjdWxhdGlvbnMuXG4gICAqXG4gICAqIEBwYXJhbSBhcmdzIC0gV2ViR0wgb3IgV2ViR1BVIHJlbmRlcmluZyBhcmd1bWVudHNcbiAgICogQHJldHVybnMgT2JqZWN0IGNvbnRhaW5pbmcgSERSSSBwYXJhbWV0ZXJzXG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX3NldHVwSGRyaVBhcmFtZXRlcnMoYXJnczogUmVuZGVyaW5nQXJnV2ViR0wgfCBSZW5kZXJpbmdBcmdXZWJHcHUpIHtcbiAgICBsZXQgbWlwbWFwTGV2ZWxOdW1iZXIgPSAxO1xuICAgIGxldCBpYmxNaXBMZXZlbFNraXAgPSAwO1xuICAgIGlmIChhcmdzLnNwZWN1bGFyQ3ViZSkge1xuICAgICAgbWlwbWFwTGV2ZWxOdW1iZXIgPSBhcmdzLnNwZWN1bGFyQ3ViZS5taXBtYXBMZXZlbE51bWJlcjtcbiAgICAgIGlibE1pcExldmVsU2tpcCA9IGFyZ3Muc3BlY3VsYXJDdWJlLmlibE1pcExldmVsU2tpcDtcbiAgICB9XG4gICAgY29uc3QgbWVzaFJlbmRlckNvbXBvbmVudCA9IGFyZ3MuZW50aXR5LmdldE1lc2hSZW5kZXJlcigpO1xuICAgIGxldCBkaWZmdXNlSGRyaVR5cGUgPSBIZHJpRm9ybWF0LkxEUl9TUkdCLmluZGV4O1xuICAgIGxldCBzcGVjdWxhckhkcmlUeXBlID0gSGRyaUZvcm1hdC5MRFJfU1JHQi5pbmRleDtcbiAgICBpZiAobWVzaFJlbmRlckNvbXBvbmVudC5kaWZmdXNlQ3ViZU1hcCkge1xuICAgICAgZGlmZnVzZUhkcmlUeXBlID0gbWVzaFJlbmRlckNvbXBvbmVudC5kaWZmdXNlQ3ViZU1hcCEuaGRyaUZvcm1hdC5pbmRleDtcbiAgICB9XG4gICAgaWYgKG1lc2hSZW5kZXJDb21wb25lbnQuc3BlY3VsYXJDdWJlTWFwKSB7XG4gICAgICBzcGVjdWxhckhkcmlUeXBlID0gbWVzaFJlbmRlckNvbXBvbmVudC5zcGVjdWxhckN1YmVNYXAhLmhkcmlGb3JtYXQuaW5kZXg7XG4gICAgfVxuICAgIC8vIEFuIHVuc2V0IGN1YmUgbWFwIGJpbmRzIHRoZSBibGFjayBmYWxsYmFjayB0ZXh0dXJlLCBzbyBpdHMgY29udHJpYnV0aW9uIGlzIGVmZmVjdGl2ZWx5IDAuIFBhc3NpbmcgMCB0byB0aGVcbiAgICAvLyBzaGFkZXIgYWxzbyBsZXRzIGl0IHNraXAgdGhlIElCTCB3b3JrIHdoZW4gdGhlIGNvbnRyaWJ1dGlvbiBpcyAwLlxuICAgIGNvbnN0IGRpZmZ1c2VDb250cmlidXRpb24gPVxuICAgICAgbWVzaFJlbmRlckNvbXBvbmVudC5kaWZmdXNlQ3ViZU1hcCAhPSBudWxsID8gbWVzaFJlbmRlckNvbXBvbmVudC5kaWZmdXNlQ3ViZU1hcENvbnRyaWJ1dGlvbiA6IDA7XG4gICAgY29uc3Qgc3BlY3VsYXJDb250cmlidXRpb24gPVxuICAgICAgbWVzaFJlbmRlckNvbXBvbmVudC5zcGVjdWxhckN1YmVNYXAgIT0gbnVsbCA/IG1lc2hSZW5kZXJDb21wb25lbnQuc3BlY3VsYXJDdWJlTWFwQ29udHJpYnV0aW9uIDogMDtcbiAgICByZXR1cm4ge1xuICAgICAgbWlwbWFwTGV2ZWxOdW1iZXIsXG4gICAgICBpYmxNaXBMZXZlbFNraXAsXG4gICAgICBtZXNoUmVuZGVyQ29tcG9uZW50LFxuICAgICAgZGlmZnVzZUhkcmlUeXBlLFxuICAgICAgc3BlY3VsYXJIZHJpVHlwZSxcbiAgICAgIGRpZmZ1c2VDb250cmlidXRpb24sXG4gICAgICBzcGVjdWxhckNvbnRyaWJ1dGlvbixcbiAgICB9O1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUE7QUFBQSxFQUNFO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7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LDBCQUEwQixJQUFJLHFCQUFxQjtBQUFBLEVBQ2pFLEtBQUs7QUFDUCxDQUFDO0FBbENVLHdCQW1DWSxjQUFjLElBQUkscUJBQXFCLEVBQUUsS0FBSyxhQUFhLENBQUM7QUFuQ3hFLHdCQW9DSyxZQUFZLElBQUkscUJBQXFCLEVBQUUsS0FBSyxXQUFXLENBQUM7QUFwQzdELHdCQXFDSyxrQkFBa0IsSUFBSSxxQkFBcUI7QUFBQSxFQUN6RCxLQUFLO0FBQ1AsQ0FBQztBQXZDVSx3QkF3Q0ssbUJBQW1CLElBQUkscUJBQXFCO0FBQUEsRUFDMUQsS0FBSztBQUNQLENBQUM7QUExQ1Usd0JBMkNLLFdBQVcsSUFBSSxxQkFBcUIsRUFBRSxLQUFLLFVBQVUsQ0FBQztBQTNDM0Qsd0JBNENZLGlCQUFpQixJQUFJLHFCQUFxQixFQUFFLEtBQUssZ0JBQWdCLENBQUM7QUE1QzlFLHdCQTZDSyxpQkFBaUIsSUFBSSxxQkFBcUI7QUFBQSxFQUN4RCxLQUFLO0FBQ1AsQ0FBQztBQS9DVSx3QkFnRFksbUJBQW1CLElBQUkscUJBQXFCO0FBQUEsRUFDakUsS0FBSztBQUNQLENBQUM7QUFsRFUsd0JBbURZLHVCQUF1QixJQUFJLHFCQUFxQjtBQUFBLEVBQ3JFLEtBQUs7QUFDUCxDQUFDO0FBckRVLHdCQXNESyxnQkFBZ0IsSUFBSSxxQkFBcUI7QUFBQSxFQUN2RCxLQUFLO0FBQ1AsQ0FBQztBQXhEVSx3QkF5REssNEJBQTRCLElBQUkscUJBQXFCO0FBQUEsRUFDbkUsS0FBSztBQUNQLENBQUM7QUEzRFUsd0JBNERLLGdCQUFnQixJQUFJLHFCQUFxQjtBQUFBLEVBQ3ZELEtBQUs7QUFDUCxDQUFDO0FBOURVLHdCQStESyxzQkFBc0IsSUFBSSxxQkFBcUI7QUFBQSxFQUM3RCxLQUFLO0FBQ1AsQ0FBQztBQWpFVSx3QkFtRUssU0FBUyxJQUFJLHFCQUFxQixFQUFFLEtBQUssU0FBUyxDQUFDO0FBbkV4RCx3QkFvRUssV0FBVyxJQUFJLHFCQUFxQixFQUFFLEtBQUssV0FBVyxDQUFDO0FBcEVsRSxJQUFNLHlCQUFOOyIsCiAgIm5hbWVzIjogWyJfX091dGxpbmVXaWR0aE1vZGVJc1NjcmVlbiIsICJfX2Zsb2F0UHJvcGVydGllcyIsICJfX3ZlY3RvclByb3BlcnRpZXMiLCAiX190ZXh0dXJlUHJvcGVydGllcyIsICJfX2RpZmZ1c2VJYmxDdWJlTWFwU2FtcGxlciIsICJfX3NwZWN1bGFySWJsQ3ViZU1hcFNhbXBsZXIiLCAiX19kZWZpbml0aW9ucyIsICJfX3NldER1bW15VGV4dHVyZXMiLCAiX19nZXRVc2FibGVCbGVuZEVxdWF0aW9uTW9kZUFscGhhIiwgIl9fc2V0dXBIZHJpUGFyYW1ldGVycyIsICJfX3RtcF92ZWN0b3I0IiwgIl9fdG1wX3ZlY3RvcjIiXQp9Cg==
