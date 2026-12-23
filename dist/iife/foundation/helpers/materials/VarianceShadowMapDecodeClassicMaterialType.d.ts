import { VarianceShadowMapDecodeClassicMaterialContent } from '../../materials/contents/VarianceShadowMapDecodeClassicMaterialContent';
/**
 * The material type that shades with a classic variance shadow map: the depth and the squared depth that `DepthEncode`
 * materials encoded from the light. Before a material is drawn, its content reads the light's matrices from the depth
 * camera, which `createVarianceShadowMapDecodeClassicSingleMaterial` binds (with the depth textures). WebGL2 only.
 */
export declare const VarianceShadowMapDecodeClassic: import("../..").MaterialType<{
    readonly name: "VarianceShadowMapDecodeClassic";
    readonly shaders: () => {
        webgl: {
            vertex: any;
            pixel: any;
        };
        webgpu: {
            vertex: undefined;
            pixel: undefined;
        };
    };
    readonly features: {
        readonly morphing: {
            readonly define: 'RN_IS_MORPHING';
            readonly default: false;
        };
        readonly skinning: {
            readonly define: 'RN_IS_SKINNING';
            readonly default: false;
        };
        readonly lighting: {
            readonly define: 'RN_IS_LIGHTING';
            readonly default: true;
        };
        readonly debugging: {
            readonly define: 'RN_IS_DEBUGGING';
            readonly default: false;
        };
    };
    readonly flags: {
        readonly lighting: "lighting";
        readonly skinning: "skinning";
        readonly morphing: "morphing";
    };
    readonly content: typeof VarianceShadowMapDecodeClassicMaterialContent;
    readonly params: {
        readonly pointSize: {
            readonly stage: "vertex";
            readonly solo: true;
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
            readonly solo: true;
        } & {
            readonly kind: "vec3";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly zNearInner: {
            readonly owner: "engine";
            readonly internal: true;
            readonly min: 0.0001;
            readonly max: 10000;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly zFarInner: {
            readonly owner: "engine";
            readonly internal: true;
            readonly min: 0.0001;
            readonly max: 10000;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly lightViewProjectionMatrix: {
            readonly stage: "vertex";
            readonly owner: "engine";
            readonly hidden: true;
            readonly step: 0.001;
        } & {
            readonly kind: "mat4";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly shadingModel: {
            readonly min: 0;
            readonly max: 3;
            readonly step: 1;
        } & {
            readonly kind: "i32";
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
        readonly allowableDepthError: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly shadowColor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "vec4";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly diffuseColorFactor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "vec4";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly isPointLight: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 1;
        } & {
            readonly kind: "bool";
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
        readonly depthAdjustment: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly lightBleedingParameter: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly minimumVariance: {
            readonly min: 0;
            readonly max: 0.01;
            readonly step: 1e-7;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly textureDepthAdjustment: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly normalTexture: import("../..").CommonParamOptions & {
            readonly sampler?: import("../..").InitialSamplerName;
            readonly webgl?: import("../..").TextureParamBackendOverride;
            readonly webgpu?: import("../..").TextureParamBackendOverride;
            readonly textureInfo?: true | {
                readonly when: string | readonly string[];
            };
            readonly colorSpace?: import("../..").TextureColorSpace;
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly diffuseColorTexture: import("../..").CommonParamOptions & {
            readonly sampler?: import("../..").InitialSamplerName;
            readonly webgl?: import("../..").TextureParamBackendOverride;
            readonly webgpu?: import("../..").TextureParamBackendOverride;
            readonly textureInfo?: true | {
                readonly when: string | readonly string[];
            };
            readonly colorSpace?: import("../..").TextureColorSpace;
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly depthTexture: import("../..").CommonParamOptions & {
            readonly sampler?: import("../..").InitialSamplerName;
            readonly webgl?: import("../..").TextureParamBackendOverride;
            readonly webgpu?: import("../..").TextureParamBackendOverride;
            readonly textureInfo?: true | {
                readonly when: string | readonly string[];
            };
            readonly colorSpace?: import("../..").TextureColorSpace;
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly squareDepthTexture: import("../..").CommonParamOptions & {
            readonly sampler?: import("../..").InitialSamplerName;
            readonly webgl?: import("../..").TextureParamBackendOverride;
            readonly webgpu?: import("../..").TextureParamBackendOverride;
            readonly textureInfo?: true | {
                readonly when: string | readonly string[];
            };
            readonly colorSpace?: import("../..").TextureColorSpace;
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly debugColorFactor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly when: "debugging";
        } & {
            readonly kind: "vec4";
            readonly initial: import("../..").InitialParamValue;
        };
    };
}>;
/** The VarianceShadowMapDecodeClassic material type's schema type. */
export type VarianceShadowMapDecodeClassicMaterialType = typeof VarianceShadowMapDecodeClassic;
