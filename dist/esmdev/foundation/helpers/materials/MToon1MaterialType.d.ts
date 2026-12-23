/**
 * The MToon 1.0 material type (VRMC_materials_mtoon), the toon shading of VRM 1.0 avatars.
 *
 * The parameters stored in glTF declare their bindings: the core glTF properties (base color, normal, emissive) and
 * the VRMC_materials_mtoon properties, which the glTF importer sets. `outlineWidthMode` is a string in glTF, so
 * `createMToon1Material` sets it.
 *
 * ```ts
 * const material = MToon1.create(engine, { features: { outline: true } });
 * material.params.outlineWidthFactor = 0.002;
 * ```
 */
export declare const MToon1: import("../..").MaterialType<{
    readonly name: "MToon1";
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
        readonly outline: {
            readonly define: readonly ["RN_USE_OUTLINE", "RN_MTOON_IS_OUTLINE"];
            readonly default: false;
        };
        readonly normalTexture: {
            readonly define: "RN_USE_NORMAL_TEXTURE";
            readonly default: false;
        };
        readonly alphaTest: {
            readonly define: "RN_ALPHATEST_ON";
            readonly default: false;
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
        readonly outlineWidthMode: {
            readonly stage: "vertex";
            readonly min: 0;
            readonly max: 2;
            readonly step: 1;
        } & {
            readonly kind: "i32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly outlineWidthFactor: {
            readonly stage: "vertex";
            readonly min: 0;
            readonly max: 0.1;
            readonly step: 0.0001;
            readonly gltf: {
                readonly pointer: `/extensions/VRMC_materials_mtoon/${string}`;
                readonly export: false;
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly outlineWidthMultiplyTexture: {
            readonly stage: "vertex";
            readonly gltf: {
                readonly pointer: `/extensions/VRMC_materials_mtoon/${string}`;
                readonly export: false;
            };
            readonly colorSpace: "linear";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly wireframe: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "vec3";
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
            readonly gltf: string;
            readonly textureInfo: true;
            readonly colorSpace: "srgb";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly normalTexture: {
            readonly gltf: string;
            readonly textureInfo: true;
            readonly colorSpace: "linear";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly normalScale: {
            readonly min: 0;
            readonly max: 2;
            readonly step: 0.01;
            readonly gltf: `${string}/scale`;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly shadingShiftFactor: {
            readonly min: -1;
            readonly max: 1;
            readonly step: 0.001;
            readonly gltf: {
                readonly pointer: `/extensions/VRMC_materials_mtoon/${string}`;
                readonly export: false;
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly shadingShiftTexture: {
            readonly gltf: {
                readonly pointer: `/extensions/VRMC_materials_mtoon/${string}`;
                readonly export: false;
            };
            readonly colorSpace: "linear";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly shadingShiftTexcoordIndex: {
            readonly min: 0;
            readonly max: 7;
            readonly step: 1;
            readonly webgpu: {
                readonly kind: 'f32';
            };
            readonly gltf: {
                readonly pointer: `/extensions/VRMC_materials_mtoon/${string}`;
                readonly export: false;
            };
        } & {
            readonly kind: "i32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly shadingShiftTextureScale: {
            readonly min: 0;
            readonly max: 2;
            readonly step: 0.01;
            readonly gltf: {
                readonly pointer: `/extensions/VRMC_materials_mtoon/${string}`;
                readonly export: false;
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly shadingToonyFactor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly gltf: {
                readonly pointer: `/extensions/VRMC_materials_mtoon/${string}`;
                readonly export: false;
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly shadeColorFactor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly gltf: {
                readonly pointer: `/extensions/VRMC_materials_mtoon/${string}`;
                readonly export: false;
            };
        } & {
            readonly kind: "vec3";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly shadeMultiplyTexture: {
            readonly gltf: {
                readonly pointer: `/extensions/VRMC_materials_mtoon/${string}`;
                readonly export: false;
            };
            readonly colorSpace: "srgb";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly shadeMultiplyTexcoordIndex: {
            readonly min: 0;
            readonly max: 7;
            readonly step: 1;
            readonly webgpu: {
                readonly kind: 'f32';
            };
            readonly gltf: {
                readonly pointer: `/extensions/VRMC_materials_mtoon/${string}`;
                readonly export: false;
            };
        } & {
            readonly kind: "i32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly giEqualizationFactor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly gltf: {
                readonly pointer: `/extensions/VRMC_materials_mtoon/${string}`;
                readonly export: false;
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly matcapTexture: {
            readonly gltf: {
                readonly pointer: `/extensions/VRMC_materials_mtoon/${string}`;
                readonly export: false;
            };
            readonly colorSpace: "srgb";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly matcapFactor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly gltf: {
                readonly pointer: `/extensions/VRMC_materials_mtoon/${string}`;
                readonly export: false;
            };
        } & {
            readonly kind: "vec3";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly parametricRimColorFactor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly gltf: {
                readonly pointer: `/extensions/VRMC_materials_mtoon/${string}`;
                readonly export: false;
            };
        } & {
            readonly kind: "vec3";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly parametricRimFresnelPowerFactor: {
            readonly min: 0;
            readonly max: 100;
            readonly step: 0.01;
            readonly gltf: {
                readonly pointer: `/extensions/VRMC_materials_mtoon/${string}`;
                readonly export: false;
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly parametricRimLiftFactor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly gltf: {
                readonly pointer: `/extensions/VRMC_materials_mtoon/${string}`;
                readonly export: false;
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly rimMultiplyTexture: {
            readonly gltf: {
                readonly pointer: `/extensions/VRMC_materials_mtoon/${string}`;
                readonly export: false;
            };
            readonly colorSpace: "srgb";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly rimMultiplyTexcoordIndex: {
            readonly min: 0;
            readonly max: 7;
            readonly step: 1;
            readonly webgpu: {
                readonly kind: 'f32';
            };
            readonly gltf: {
                readonly pointer: `/extensions/VRMC_materials_mtoon/${string}`;
                readonly export: false;
            };
        } & {
            readonly kind: "i32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly rimLightingMixFactor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly gltf: {
                readonly pointer: `/extensions/VRMC_materials_mtoon/${string}`;
                readonly export: false;
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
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
        readonly emissiveTexture: {
            readonly gltf: string;
            readonly colorSpace: "srgb";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly emissiveTexcoordIndex: {
            readonly min: 0;
            readonly max: 7;
            readonly step: 1;
            readonly webgpu: {
                readonly kind: 'f32';
            };
            readonly gltf: `${string}/texCoord`;
        } & {
            readonly kind: "i32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly outlineColorFactor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly gltf: {
                readonly pointer: `/extensions/VRMC_materials_mtoon/${string}`;
                readonly export: false;
            };
        } & {
            readonly kind: "vec3";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly outlineLightingMixFactor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly gltf: {
                readonly pointer: `/extensions/VRMC_materials_mtoon/${string}`;
                readonly export: false;
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly uvAnimationMaskTexture: {
            readonly gltf: {
                readonly pointer: `/extensions/VRMC_materials_mtoon/${string}`;
                readonly export: false;
            };
            readonly colorSpace: "linear";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly uvAnimationMaskTexcoordIndex: {
            readonly min: 0;
            readonly max: 7;
            readonly step: 1;
            readonly webgpu: {
                readonly kind: 'f32';
            };
            readonly gltf: {
                readonly pointer: `/extensions/VRMC_materials_mtoon/${string}`;
                readonly export: false;
            };
        } & {
            readonly kind: "i32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly uvAnimationScrollXSpeedFactor: {
            readonly min: -10;
            readonly max: 10;
            readonly step: 0.001;
            readonly gltf: {
                readonly pointer: `/extensions/VRMC_materials_mtoon/${string}`;
                readonly export: false;
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly uvAnimationScrollYSpeedFactor: {
            readonly min: -10;
            readonly max: 10;
            readonly step: 0.001;
            readonly gltf: {
                readonly pointer: `/extensions/VRMC_materials_mtoon/${string}`;
                readonly export: false;
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly uvAnimationRotationSpeedFactor: {
            readonly min: -10;
            readonly max: 10;
            readonly step: 0.001;
            readonly gltf: {
                readonly pointer: `/extensions/VRMC_materials_mtoon/${string}`;
                readonly export: false;
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly inverseEnvironment: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 1;
        } & {
            readonly kind: "bool";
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
        readonly makeOutputSrgb: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 1;
        } & {
            readonly kind: "bool";
            readonly initial: import("../..").InitialParamValue;
        };
    };
}>;
/** The MToon 1.0 material type. */
export type MToon1MaterialType = typeof MToon1;
