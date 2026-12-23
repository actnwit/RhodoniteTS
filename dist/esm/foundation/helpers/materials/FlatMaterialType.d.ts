/**
 * The flat material type: an unlit diffuse color, stored as the glTF base color.
 *
 * ```ts
 * const material = Flat.create(engine);
 * material.params.diffuseColorFactor = [1, 0, 0, 1];
 * ```
 */
export declare const Flat: import("../..").MaterialType<{
    readonly name: "Flat";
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
    readonly defines: readonly ["RN_IS_SKINNING"];
    readonly features: {
        readonly skinning: {
            readonly default: true;
        };
        readonly morphing: {
            readonly default: false;
        };
    };
    readonly flags: {
        readonly skinning: "skinning";
        readonly morphing: "morphing";
    };
    readonly params: {
        pointSize: {
            readonly stage: "vertex";
            readonly backends: readonly ["webgl"];
            readonly min: 0;
            readonly max: 100;
            readonly step: 0.1;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        pointDistanceAttenuation: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly stage: "vertex";
            readonly backends: readonly ["webgl"];
        } & {
            readonly kind: "vec3";
            readonly initial: import("../..").InitialParamValue;
        };
        shadingModel: {
            readonly backends: readonly ["webgl"];
            readonly min: 0;
            readonly max: 3;
            readonly step: 1;
        } & {
            readonly kind: "i32";
            readonly initial: import("../..").InitialParamValue;
        };
        alphaCutoff: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly backends: readonly ["webgl"];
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
        diffuseColorFactor: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly gltf: "/pbrMetallicRoughness/baseColorFactor";
        } & {
            readonly kind: "vec4";
            readonly initial: import("../..").InitialParamValue;
        };
        diffuseColorTexture: {
            readonly gltf: string;
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        normalTexture: {
            readonly backends: readonly ["webgl"];
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        diffuseColorTextureTransformScale: {
            readonly min: 0;
            readonly max: 10;
            readonly step: 0.001;
            readonly gltf: {
                readonly pointer: `${string}/extensions/KHR_texture_transform/scale`;
                readonly default: readonly [1, 1];
            };
        } & {
            readonly kind: "vec2";
            readonly initial: import("../..").InitialParamValue;
        };
        diffuseColorTextureTransformOffset: {
            readonly min: -10;
            readonly max: 10;
            readonly step: 0.001;
            readonly gltf: {
                readonly pointer: `${string}/extensions/KHR_texture_transform/offset`;
                readonly default: readonly [0, 0];
            };
        } & {
            readonly kind: "vec2";
            readonly initial: import("../..").InitialParamValue;
        };
        diffuseColorTextureRotation: {
            readonly min: -6.2832;
            readonly max: 6.2832;
            readonly step: 0.001;
            readonly gltf: {
                readonly pointer: `${string}/extensions/KHR_texture_transform/rotation`;
                readonly default: 0;
            };
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
    };
}>;
/** The flat material type's schema type. */
export type FlatMaterialType = typeof Flat;
