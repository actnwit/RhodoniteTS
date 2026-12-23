import { MToon0xMaterialContent } from '../../materials/contents/MToon0xMaterialContent';
/**
 * The MToon 0.x material type, the toon shading of VRM 0.x avatars.
 *
 * VRM 0.x stores the material as Unity shader properties (`_Color`, `_OutlineWidthMode`, ...), not as glTF material
 * properties, so `createMToon0xMaterial` maps them to the features, the parameters and the render state. Its
 * material content sets the camera's up vector (and the aspect ratio of screen space outlines) before drawing.
 *
 * ```ts
 * const material = MToon0x.create(engine, { features: { outline: true, outlineWidthWorld: true } });
 * material.params.outlineWidth = 0.2;
 * ```
 */
export declare const MToon0x: import("../..").MaterialType<{
    readonly name: "MToon0x";
    readonly shaders: () => {
        webgl: {
            vertex: any;
            pixel: any;
        };
        webgpu: {
            vertex: any;
            pixel: any;
        };
    };
    readonly defines: readonly ["RN_USE_PBR"];
    readonly features: {
        readonly lighting: {
            readonly define: readonly ["RN_USE_LIGHTING", "RN_IS_LIGHTING"];
            readonly default: true;
        };
        readonly skinning: {
            readonly define: "RN_IS_SKINNING";
            readonly default: false;
        };
        readonly morphing: {
            readonly define: "RN_IS_MORPHING";
            readonly default: false;
        };
        readonly tangentAttribute: {
            readonly define: "RN_USE_TANGENT_ATTRIBUTE";
            readonly default: false;
        };
        readonly outline: {
            readonly define: readonly ["RN_USE_OUTLINE", "RN_MTOON_IS_OUTLINE"];
            readonly default: false;
        };
        readonly outlineNone: {
            readonly define: "RN_MTOON_OUTLINE_NONE";
            readonly default: false;
        };
        readonly outlineWidthWorld: {
            readonly define: "RN_MTOON_OUTLINE_WIDTH_WORLD";
            readonly default: false;
        };
        readonly outlineWidthScreen: {
            readonly define: "RN_MTOON_OUTLINE_WIDTH_SCREEN";
            readonly default: false;
        };
        readonly outlineColorFixed: {
            readonly define: "RN_MTOON_OUTLINE_COLOR_FIXED";
            readonly default: false;
        };
        readonly outlineColorMixed: {
            readonly define: "RN_MTOON_OUTLINE_COLOR_MIXED";
            readonly default: false;
        };
        readonly bumpMap: {
            readonly define: "RN_MTOON_HAS_BUMPMAP";
            readonly default: false;
        };
        readonly outlineWidthTexture: {
            readonly define: "RN_MTOON_HAS_OUTLINE_WIDTH_TEXTURE";
            readonly default: false;
        };
        readonly debugNormal: {
            readonly define: "RN_MTOON_DEBUG_NORMAL";
            readonly default: false;
        };
        readonly debugLitShadeRate: {
            readonly define: "RN_MTOON_DEBUG_LITSHADERATE";
            readonly default: false;
        };
        readonly alphaTest: {
            readonly define: "RN_ALPHATEST_ON";
            readonly default: false;
        };
        readonly alphaBlend: {
            readonly define: "RN_ALPHABLEND_ON";
            readonly default: false;
        };
    };
    readonly flags: {
        readonly lighting: "lighting";
        readonly skinning: "skinning";
        readonly morphing: "morphing";
    };
    readonly content: typeof MToon0xMaterialContent;
    readonly params: {
        readonly diffuseEnvTexture: {
            readonly owner: "engine";
            readonly webgl: {
                readonly internal: true;
            };
            readonly webgpu: {
                readonly sampler: "repeat";
            };
        } & {
            readonly kind: "textureCube";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly specularEnvTexture: {
            readonly owner: "engine";
            readonly webgl: {
                readonly internal: true;
            };
            readonly webgpu: {
                readonly sampler: "repeat";
            };
        } & {
            readonly kind: "textureCube";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly inverseEnvironment: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 1;
        } & {
            readonly kind: "bool";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly cutoff: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly litColor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "vec4";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly shadeColor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "vec3";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly bumpScale: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly receiveShadowRate: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly shadingGradeRate: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly shadeShift: {
            readonly min: -1;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly shadeToony: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly lightColorAttenuation: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly indirectLightIntensity: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly rimColor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "vec3";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly rimLightingMix: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly rimFresnelPower: {
            readonly min: 0;
            readonly max: 100;
            readonly step: 0.01;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly rimLift: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly cameraUp: {
            readonly owner: "engine";
            readonly solo: true;
            readonly hidden: true;
            readonly min: -1;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "vec3";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly emissionColor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "vec3";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly uvAnimationScrollXSpeedFactor: {
            readonly min: -10;
            readonly max: 10;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly uvAnimationScrollYSpeedFactor: {
            readonly min: -10;
            readonly max: 10;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly uvAnimationRotationSpeedFactor: {
            readonly min: -10;
            readonly max: 10;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly wireframe: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "vec3";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly makeOutputSrgb: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 1;
        } & {
            readonly kind: "bool";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly outlineWidth: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly stage: "vertex";
            readonly when: "outline";
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly outlineScaledMaxDistance: {
            readonly stage: "vertex";
            readonly when: "outline";
            readonly min: 0;
            readonly max: 10;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly outlineColor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly when: "outline";
        } & {
            readonly kind: "vec3";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly outlineLightingMix: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly when: "outline";
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly aspect: {
            readonly stage: "vertex";
            readonly when: "outline";
            readonly owner: "engine";
            readonly internal: true;
            readonly solo: true;
            readonly min: 0.1;
            readonly max: 10;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly litColorTexture: {
            readonly colorSpace: "srgb";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly shadeColorTexture: {
            readonly colorSpace: "srgb";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly receiveShadowTexture: {
            readonly colorSpace: "linear";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly shadingGradeTexture: {
            readonly colorSpace: "linear";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly rimTexture: {
            readonly colorSpace: "srgb";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly matCapTexture: {
            readonly colorSpace: "srgb";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly emissionTexture: {
            readonly colorSpace: "srgb";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly normalTexture: {
            readonly gltf: "/normalTexture";
            readonly colorSpace: "linear";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly uvAnimationMaskTexture: {
            readonly colorSpace: "linear";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly outlineWidthTexture: {
            readonly stage: "vertex";
            readonly when: "outline";
            readonly colorSpace: "linear";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
    };
}>;
/** The MToon 0.x material type. */
export type MToon0xMaterialType = typeof MToon0x;
