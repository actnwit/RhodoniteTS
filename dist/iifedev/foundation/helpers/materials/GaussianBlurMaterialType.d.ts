/**
 * The full screen material type that blurs a texture in one direction (e.g. for bloom).
 *
 * ```ts
 * const material = GaussianBlurMaterial.create(engine);
 * material.params.gaussianKernelSize = 9;
 * ```
 */
export declare const GaussianBlurMaterial: import("../..").MaterialType<{
    readonly name: "GaussianBlur";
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
        readonly isHorizontal: {
            readonly hidden: true;
            readonly min: 0;
            readonly max: 1;
            readonly step: 1;
        } & {
            readonly kind: "bool";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly gaussianRatio: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly hidden: true;
        } & {
            kind: "f32[]";
            initial: import("../..").InitialParamValue;
            arrayLength: number | ((engine: import("../..").Engine) => number);
        };
        readonly gaussianKernelSize: {
            readonly hidden: true;
            readonly min: 1;
            readonly max: 30;
            readonly step: 1;
        } & {
            readonly kind: "i32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly framebufferSize: {
            readonly hidden: true;
            readonly min: 0;
            readonly max: number;
            readonly step: 0.001;
        } & {
            readonly kind: "vec2";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly baseColorTexture: {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
    };
}>;
/** The Gaussian blur material type's schema type. */
export type GaussianBlurMaterialType = typeof GaussianBlurMaterial;
