import type { Material } from '../../materials/core/Material';
import { type GltfMaterialBindings } from '../../materials/schema/GltfMaterialBindings';
/**
 * The PBR uber material type: glTF metallic-roughness PBR with the `KHR_materials_*` extensions as features.
 *
 * The parameters are declared here only; the shaders read them through the generated `get_<name>()` accessors.
 * WebGL2 and WebGPU declare a few parameters differently (the texture coordinate index types, the point size
 * parameters), which the per-backend overrides keep as they were.
 *
 * ```ts
 * const material = PbrUber.create(engine, { features: { clearcoat: true } });
 * material.params.baseColorFactor = [1, 0.5, 0, 1];
 * material.params.clearcoatFactor = 1; // a type error without `clearcoat: true`
 * ```
 */
export declare const PbrUber: import("../..").MaterialType<{
    readonly name: "PbrUber";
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
            readonly define: "RN_IS_LIGHTING";
            readonly default: true;
        };
        readonly shadow: {
            readonly define: "RN_USE_SHADOW_MAPPING";
            readonly default: false;
            readonly available: (engine: import("../..").Engine) => boolean;
        };
        readonly skinning: {
            readonly define: "RN_IS_SKINNING";
            readonly default: true;
        };
        readonly morphing: {
            readonly define: "RN_IS_MORPHING";
            readonly default: true;
        };
        readonly normalTexture: {
            readonly define: "RN_USE_NORMAL_TEXTURE";
            readonly default: true;
        };
        readonly occlusion: {
            readonly define: "RN_USE_OCCLUSION_TEXTURE";
            readonly default: false;
        };
        readonly emissive: {
            readonly define: "RN_USE_EMISSIVE_TEXTURE";
            readonly default: false;
        };
        readonly clearcoat: {
            readonly define: "RN_USE_CLEARCOAT";
            readonly default: false;
        };
        readonly transmission: {
            readonly define: "RN_USE_TRANSMISSION";
            readonly default: false;
        };
        readonly volume: {
            readonly define: "RN_USE_VOLUME";
            readonly default: false;
        };
        readonly sheen: {
            readonly define: "RN_USE_SHEEN";
            readonly default: false;
            readonly onEnable: (engine: import("../..").Engine) => void;
        };
        readonly specular: {
            readonly define: "RN_USE_SPECULAR";
            readonly default: false;
        };
        readonly iridescence: {
            readonly define: "RN_USE_IRIDESCENCE";
            readonly default: false;
        };
        readonly anisotropy: {
            readonly define: "RN_USE_ANISOTROPY";
            readonly default: false;
        };
        readonly dispersion: {
            readonly define: "RN_USE_DISPERSION";
            readonly default: false;
        };
        readonly emissiveStrength: {
            readonly define: "RN_USE_EMISSIVE_STRENGTH";
            readonly default: false;
        };
        readonly diffuseTransmission: {
            readonly define: "RN_USE_DIFFUSE_TRANSMISSION";
            readonly default: false;
        };
        readonly clearcoatTexture: {
            readonly define: "RN_USE_CLEARCOAT_TEXTURE";
            readonly default: true;
            readonly requires: "clearcoat";
        };
        readonly clearcoatRoughnessTexture: {
            readonly define: "RN_USE_CLEARCOAT_ROUGHNESS_TEXTURE";
            readonly default: true;
            readonly requires: "clearcoat";
        };
        readonly clearcoatNormalTexture: {
            readonly define: "RN_USE_CLEARCOAT_NORMAL_TEXTURE";
            readonly default: true;
            readonly requires: "clearcoat";
        };
        readonly transmissionTexture: {
            readonly define: "RN_USE_TRANSMISSION_TEXTURE";
            readonly default: true;
            readonly requires: "transmission";
        };
        readonly thicknessTexture: {
            readonly define: "RN_USE_THICKNESS_TEXTURE";
            readonly default: true;
            readonly requires: "volume";
        };
        readonly sheenColorTexture: {
            readonly define: "RN_USE_SHEEN_COLOR_TEXTURE";
            readonly default: true;
            readonly requires: "sheen";
        };
        readonly sheenRoughnessTexture: {
            readonly define: "RN_USE_SHEEN_ROUGHNESS_TEXTURE";
            readonly default: true;
            readonly requires: "sheen";
        };
        readonly specularTexture: {
            readonly define: "RN_USE_SPECULAR_TEXTURE";
            readonly default: true;
            readonly requires: "specular";
        };
        readonly specularColorTexture: {
            readonly define: "RN_USE_SPECULAR_COLOR_TEXTURE";
            readonly default: true;
            readonly requires: "specular";
        };
        readonly iridescenceTexture: {
            readonly define: "RN_USE_IRIDESCENCE_TEXTURE";
            readonly default: true;
            readonly requires: "iridescence";
        };
        readonly iridescenceThicknessTexture: {
            readonly define: "RN_USE_IRIDESCENCE_THICKNESS_TEXTURE";
            readonly default: true;
            readonly requires: "iridescence";
        };
        readonly anisotropyTexture: {
            readonly define: "RN_USE_ANISOTROPY_TEXTURE";
            readonly default: true;
            readonly requires: "anisotropy";
        };
        readonly diffuseTransmissionTexture: {
            readonly define: "RN_USE_DIFFUSE_TRANSMISSION_TEXTURE";
            readonly default: true;
            readonly requires: "diffuseTransmission";
        };
        readonly diffuseTransmissionColorTexture: {
            readonly define: "RN_USE_DIFFUSE_TRANSMISSION_COLOR_TEXTURE";
            readonly default: true;
            readonly requires: "diffuseTransmission";
        };
    };
    readonly flags: {
        readonly lighting: "lighting";
        readonly skinning: "skinning";
        readonly morphing: "morphing";
    };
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
        readonly depthTexture: {
            readonly min: 0;
            readonly sampler: "clamp";
            readonly when: "shadow";
            readonly owner: "engine";
        } & {
            readonly kind: "texture2dArray";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly paraboloidDepthTexture: {
            readonly min: 0;
            readonly sampler: "clamp";
            readonly when: "shadow";
            readonly owner: "engine";
        } & {
            readonly kind: "texture2dArray";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly depthTextureIndexList: {
            readonly when: "shadow";
            readonly owner: "engine";
            readonly hidden: true;
            readonly min: 0;
            readonly step: 1;
        } & {
            kind: "i32[]";
            initial: import("../..").InitialParamValue;
            arrayLength: number | ((engine: import("../..").Engine) => number);
        };
        readonly depthBiasPV: {
            readonly when: "shadow";
            readonly owner: "engine";
            readonly hidden: true;
            readonly min: 0;
            readonly step: 0.001;
        } & {
            kind: "mat4[]";
            initial: import("../..").InitialParamValue;
            arrayLength: number | ((engine: import("../..").Engine) => number);
        };
        readonly pointLightFarPlane: {
            readonly when: "shadow";
            readonly owner: "engine";
            readonly hidden: true;
            readonly min: 0;
            readonly max: 10000;
            readonly step: 1;
        } & {
            kind: "f32[]";
            initial: import("../..").InitialParamValue;
            arrayLength: number | ((engine: import("../..").Engine) => number);
        };
        readonly pointLightShadowMapUvScale: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly when: "shadow";
            readonly owner: "engine";
            readonly hidden: true;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly pointSize: {
            readonly stage: "vertex";
            readonly solo: true;
            readonly backends: readonly ["webgl"];
            readonly min: 0;
            readonly max: 100;
            readonly step: 0.1;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly pointDistanceAttenuation: {
            readonly stage: "vertex";
            readonly solo: true;
            readonly backends: readonly ["webgl"];
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "vec3";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly lightIndex: {
            readonly when: "shadow";
            readonly stage: "vertex";
            readonly owner: "engine";
            readonly backends: readonly ["webgl"];
            readonly hidden: true;
            readonly min: 0;
            readonly max: 1023;
            readonly step: 1;
        } & {
            readonly kind: "i32";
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
        readonly isOutputHDR: {
            readonly backends: readonly ["webgl"];
            readonly min: 0;
            readonly max: 1;
            readonly step: 1;
        } & {
            readonly kind: "bool";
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
        readonly baseColorFactor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly gltf: "/pbrMetallicRoughness/baseColorFactor";
        } & {
            readonly kind: "vec4";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly baseColorTexture: {
            readonly webgpu: {
                readonly sampler: 'repeat';
            };
            readonly gltf: "/pbrMetallicRoughness/baseColorTexture";
            readonly textureInfo: true;
            readonly colorSpace: "srgb";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly metallicFactor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly gltf: {
                readonly pointer: "/pbrMetallicRoughness/metallicFactor";
                readonly default: 1;
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly roughnessFactor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly gltf: {
                readonly pointer: "/pbrMetallicRoughness/roughnessFactor";
                readonly default: 1;
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly metallicRoughnessTexture: {
            readonly webgpu: {
                readonly sampler: 'repeat';
            };
            readonly gltf: "/pbrMetallicRoughness/metallicRoughnessTexture";
            readonly textureInfo: true;
            readonly colorSpace: "linear";
        } & {
            readonly kind: "texture2d";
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
        readonly ior: {
            readonly min: 1;
            readonly max: 2.5;
            readonly step: 0.001;
            readonly gltf: {
                minimum?: number;
                exclusiveMinimum?: number;
                pointer: string;
                default: number | readonly number[];
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly normalTexture: {
            readonly webgpu: {
                readonly sampler: 'repeat';
            };
            readonly when: "normalTexture";
            readonly gltf: "/normalTexture";
            readonly textureInfo: {
                readonly when: "always";
            };
            readonly colorSpace: "linear";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly normalScale: {
            readonly when: "normalTexture";
            readonly min: 0;
            readonly max: 2;
            readonly step: 0.01;
            readonly gltf: "/normalTexture/scale";
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly occlusionTexture: {
            readonly webgpu: {
                readonly sampler: 'repeat';
            };
            readonly when: "occlusion";
            readonly gltf: "/occlusionTexture";
            readonly textureInfo: true;
            readonly colorSpace: "linear";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly occlusionStrength: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly when: "occlusion";
            readonly gltf: "/occlusionTexture/strength";
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly emissiveTexture: {
            readonly webgpu: {
                readonly sampler: 'repeat';
            };
            readonly when: "emissive";
            readonly gltf: "/emissiveTexture";
            readonly textureInfo: true;
            readonly colorSpace: "srgb";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly emissiveFactor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly gltf: "/emissiveFactor";
        } & {
            readonly kind: "vec3";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly emissiveStrength: {
            readonly when: "emissiveStrength";
            readonly min: 0;
            readonly max: 100;
            readonly step: 0.01;
            readonly gltf: {
                minimum?: number;
                exclusiveMinimum?: number;
                pointer: string;
                default: number | readonly number[];
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly clearcoatFactor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly when: "clearcoat";
            readonly gltf: {
                minimum?: number;
                exclusiveMinimum?: number;
                pointer: string;
                default: number | readonly number[];
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly clearcoatRoughnessFactor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly when: "clearcoat";
            readonly gltf: {
                minimum?: number;
                exclusiveMinimum?: number;
                pointer: string;
                default: number | readonly number[];
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly clearcoatTexture: {
            readonly min: 0;
            readonly sampler: 'clamp';
            readonly when: "clearcoatTexture";
            readonly gltf: string;
            readonly textureInfo: true;
            readonly colorSpace: "linear";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly clearcoatRoughnessTexture: {
            readonly min: 0;
            readonly sampler: 'clamp';
            readonly when: "clearcoatRoughnessTexture";
            readonly gltf: string;
            readonly textureInfo: true;
            readonly colorSpace: "linear";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly clearcoatNormalTexture: {
            readonly min: 0;
            readonly sampler: 'clamp';
            readonly when: "clearcoatNormalTexture";
            readonly gltf: string;
            readonly textureInfo: true;
            readonly colorSpace: "linear";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly transmissionFactor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly when: "transmission";
            readonly gltf: {
                minimum?: number;
                exclusiveMinimum?: number;
                pointer: string;
                default: number | readonly number[];
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly transmissionTexture: {
            readonly min: 0;
            readonly sampler: 'clamp';
            readonly when: "transmissionTexture";
            readonly gltf: string;
            readonly textureInfo: true;
            readonly colorSpace: "linear";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly backBufferTexture: {
            readonly min: 0;
            readonly sampler: 'clamp';
            readonly when: "transmission";
            readonly owner: "engine";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly thicknessFactor: {
            readonly when: readonly ["volume", "transmission"];
            readonly min: 0;
            readonly max: 10;
            readonly step: 0.001;
            readonly gltf: {
                minimum?: number;
                exclusiveMinimum?: number;
                pointer: string;
                default: number | readonly number[];
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly thicknessTexture: {
            readonly min: 0;
            readonly sampler: 'clamp';
            readonly when: "thicknessTexture";
            readonly gltf: string;
            readonly textureInfo: true;
            readonly colorSpace: "linear";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly attenuationDistance: {
            readonly when: readonly ["volume", "transmission"];
            readonly min: 0;
            readonly max: 100;
            readonly step: 0.000001;
            readonly gltf: {
                minimum?: number;
                exclusiveMinimum?: number;
                pointer: string;
                default: number | readonly number[];
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly attenuationColor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly when: readonly ["volume", "transmission"];
            readonly gltf: {
                minimum?: number;
                exclusiveMinimum?: number;
                pointer: string;
                default: number | readonly number[];
            };
        } & {
            readonly kind: "vec3";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly sheenColorFactor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly when: "sheen";
            readonly gltf: {
                minimum?: number;
                exclusiveMinimum?: number;
                pointer: string;
                default: number | readonly number[];
            };
        } & {
            readonly kind: "vec3";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly sheenRoughnessFactor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly when: "sheen";
            readonly gltf: {
                minimum?: number;
                exclusiveMinimum?: number;
                pointer: string;
                default: number | readonly number[];
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly sheenColorTexture: {
            readonly min: 0;
            readonly sampler: 'clamp';
            readonly when: "sheenColorTexture";
            readonly gltf: string;
            readonly textureInfo: true;
            readonly colorSpace: "srgb";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly sheenRoughnessTexture: {
            readonly min: 0;
            readonly sampler: 'clamp';
            readonly when: "sheenRoughnessTexture";
            readonly gltf: string;
            readonly textureInfo: true;
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly sheenLutTexture: {
            readonly min: 0;
            readonly sampler: 'clamp';
            readonly when: "sheen";
            readonly owner: "engine";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly sheenEnvTexture: {
            readonly min: 0;
            readonly sampler: 'clamp';
            readonly when: "sheen";
            readonly owner: "engine";
            readonly internal: true;
        } & {
            readonly kind: "textureCube";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly specularFactor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly when: "specular";
            readonly gltf: {
                minimum?: number;
                exclusiveMinimum?: number;
                pointer: string;
                default: number | readonly number[];
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly specularColorFactor: {
            readonly when: "specular";
            readonly min: 0;
            readonly max: 2;
            readonly step: 0.001;
            readonly gltf: {
                minimum?: number;
                exclusiveMinimum?: number;
                pointer: string;
                default: number | readonly number[];
            };
        } & {
            readonly kind: "vec3";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly specularTexture: {
            readonly min: 0;
            readonly sampler: 'clamp';
            readonly when: "specularTexture";
            readonly gltf: string;
            readonly textureInfo: true;
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly specularColorTexture: {
            readonly min: 0;
            readonly sampler: 'clamp';
            readonly when: "specularColorTexture";
            readonly gltf: string;
            readonly textureInfo: true;
            readonly colorSpace: "srgb";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly iridescenceFactor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly when: "iridescence";
            readonly gltf: {
                minimum?: number;
                exclusiveMinimum?: number;
                pointer: string;
                default: number | readonly number[];
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly iridescenceIor: {
            readonly when: "iridescence";
            readonly min: 1;
            readonly max: 2.5;
            readonly step: 0.001;
            readonly gltf: {
                minimum?: number;
                exclusiveMinimum?: number;
                pointer: string;
                default: number | readonly number[];
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly iridescenceThicknessMinimum: {
            readonly when: "iridescence";
            readonly min: 0;
            readonly max: 1000;
            readonly step: 1;
            readonly gltf: {
                minimum?: number;
                exclusiveMinimum?: number;
                pointer: string;
                default: number | readonly number[];
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly iridescenceThicknessMaximum: {
            readonly when: "iridescence";
            readonly min: 0;
            readonly max: 1000;
            readonly step: 1;
            readonly gltf: {
                minimum?: number;
                exclusiveMinimum?: number;
                pointer: string;
                default: number | readonly number[];
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly iridescenceTexture: {
            readonly min: 0;
            readonly sampler: 'clamp';
            readonly when: "iridescenceTexture";
            readonly gltf: string;
            readonly textureInfo: true;
            readonly colorSpace: "linear";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly iridescenceThicknessTexture: {
            readonly min: 0;
            readonly sampler: 'clamp';
            readonly when: "iridescenceThicknessTexture";
            readonly gltf: string;
            readonly textureInfo: true;
            readonly colorSpace: "linear";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly anisotropyStrength: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly when: "anisotropy";
            readonly gltf: {
                minimum?: number;
                exclusiveMinimum?: number;
                pointer: string;
                default: number | readonly number[];
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly anisotropyRotation: {
            readonly when: "anisotropy";
            readonly min: -1;
            readonly max: 1;
            readonly step: 0.001;
            readonly gltf: {
                readonly minimum?: number;
                readonly exclusiveMinimum?: number;
                readonly pointer: string;
                readonly default: number | readonly number[];
                readonly encoding: "angleToDirection";
            };
        } & {
            readonly kind: "vec2";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly anisotropyTexture: {
            readonly min: 0;
            readonly sampler: 'clamp';
            readonly when: "anisotropyTexture";
            readonly gltf: string;
            readonly textureInfo: true;
            readonly colorSpace: "linear";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly diffuseTransmissionFactor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly when: "diffuseTransmission";
            readonly gltf: {
                minimum?: number;
                exclusiveMinimum?: number;
                pointer: string;
                default: number | readonly number[];
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly diffuseTransmissionColorFactor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly when: "diffuseTransmission";
            readonly gltf: {
                minimum?: number;
                exclusiveMinimum?: number;
                pointer: string;
                default: number | readonly number[];
            };
        } & {
            readonly kind: "vec3";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly diffuseTransmissionTexture: {
            readonly min: 0;
            readonly sampler: 'clamp';
            readonly when: "diffuseTransmissionTexture";
            readonly gltf: string;
            readonly textureInfo: true;
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly diffuseTransmissionColorTexture: {
            readonly min: 0;
            readonly sampler: 'clamp';
            readonly when: "diffuseTransmissionColorTexture";
            readonly gltf: string;
            readonly textureInfo: true;
            readonly colorSpace: "srgb";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly dispersion: {
            readonly when: "dispersion";
            readonly min: 0;
            readonly max: 10;
            readonly step: 0.01;
            readonly gltf: {
                minimum?: number;
                exclusiveMinimum?: number;
                pointer: string;
                default: number | readonly number[];
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly alphaCutoff: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly gltf: {
                readonly pointer: '/alphaCutoff';
                readonly default: 0.5;
                readonly minimum: 0;
                readonly import: false;
                readonly export: false;
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
    };
}>;
/** The PBR uber material type's schema type. */
export type PbrUberMaterialType = typeof PbrUber;
/**
 * Returns the glTF bindings of a material: those of its material type, or the PbrUber ones for a material without a
 * schema (node-based, MToon, ...), whose glTF parameters have the same names. The glTF importer and exporter read
 * the material parameters by name through these bindings.
 * @param material - The material
 * @returns The bindings
 */
export declare function getGltfMaterialBindingsOf(material: Material): GltfMaterialBindings;
