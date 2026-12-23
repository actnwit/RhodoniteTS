/**
 * The classic uber material type: constant, Lambert, Blinn-Phong or Phong shading (`shadingModel`) of a diffuse color.
 * The diffuse color is stored as the glTF base color, the normal texture and the alpha cutoff as the glTF ones.
 *
 * ```ts
 * const material = ClassicUber.create(engine, { features: { lighting: true } });
 * material.params.diffuseColorFactor = [1, 0, 0, 1];
 * material.params.shadingModel = 2;
 * ```
 */
export declare const ClassicUber: import("../..").MaterialType<{
    readonly name: "ClassicUber";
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
    readonly defines: readonly ["RN_USE_NORMAL_TEXTURE", "RN_IS_SKINNING"];
    readonly features: {
        readonly lighting: {
            readonly define: "RN_IS_LIGHTING";
            readonly default: false;
        };
        readonly shadow: {
            readonly define: "RN_USE_SHADOW_MAPPING";
            readonly default: false;
            readonly available: (engine: import("../..").Engine) => boolean;
        };
        readonly skinning: {
            readonly default: true;
        };
        readonly morphing: {
            readonly default: false;
        };
    };
    readonly flags: {
        readonly lighting: "lighting";
        readonly skinning: "skinning";
        readonly morphing: "morphing";
    };
    readonly params: {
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
            readonly backends: readonly ["webgl"];
            readonly min: 0;
            readonly max: 100;
            readonly step: 0.1;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly pointDistanceAttenuation: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly stage: "vertex";
            readonly backends: readonly ["webgl"];
        } & {
            readonly kind: "vec3";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly shadingModel: {
            readonly min: 0;
            readonly max: 3;
            readonly step: 1;
            readonly webgpu: {
                readonly kind: "u32";
            };
        } & {
            readonly kind: "i32";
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
        readonly shininess: {
            readonly min: 0;
            readonly max: 100;
            readonly step: 0.1;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly diffuseColorFactor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly gltf: "/pbrMetallicRoughness/baseColorFactor";
        } & {
            readonly kind: "vec4";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly diffuseColorTexture: {
            readonly gltf: "/pbrMetallicRoughness/baseColorTexture";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly normalTexture: {
            readonly gltf: "/normalTexture";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        /** The scale (xy) and the offset (zw) of the diffuse color texture coordinates. */
        readonly diffuseColorTextureTransform: {
            readonly min: -10;
            readonly max: 10;
            readonly step: 0.001;
        } & {
            readonly kind: "vec4";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly diffuseColorTextureRotation: {
            readonly min: -6.2832;
            readonly max: 6.2832;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
    };
}>;
/** The classic uber material type's schema type. */
export type ClassicUberMaterialType = typeof ClassicUber;
