/**
 * The environment material type: draws the environment cube map (`colorEnvTexture`) on a mesh, typically a sky sphere.
 *
 * ```ts
 * const material = EnvConstant.create(engine);
 * material.params.colorEnvTexture = [cubeTexture, sampler];
 * material.params.envRotation = Math.PI / 2;
 * ```
 */
export declare const EnvConstant: import("../..").MaterialType<{
    readonly name: "EnvConstant";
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
    readonly features: {};
    readonly params: {
        readonly envHdriFormat: {
            readonly min: 0;
            readonly max: 5;
            readonly step: 1;
        } & {
            readonly kind: "i32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly envRotation: {
            readonly min: -6.2832;
            readonly max: 6.2832;
            readonly step: 0.001;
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
        readonly colorEnvTexture: {
            readonly kind: "textureCube";
            readonly fallback: import("../..").FallbackTextureName;
        };
        readonly makeOutputSrgb: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 1;
        } & {
            readonly kind: "bool";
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
        /** Whether the view rotation applies; when false the mesh is drawn in view space. */
        readonly enableViewMatrix: {
            readonly stage: "vertex";
            readonly min: 0;
            readonly max: 1;
            readonly step: 1;
        } & {
            readonly kind: "bool";
            readonly initial: import("../..").InitialParamValue;
        };
    };
}>;
/** The environment material type's schema type. */
export type EnvConstantMaterialType = typeof EnvConstant;
