/**
 * The full screen material type that blurs encoded depth (the soft shadows of the variance shadow mapping) in one
 * direction. WebGL2 only.
 *
 * ```ts
 * const material = GaussianBlurForEncodedDepth.create(engine);
 * material.params.isHorizontal = false;
 * ```
 */
export declare const GaussianBlurForEncodedDepth: import("../..").MaterialType<{
    readonly name: "GaussianBlurForEncodedDepth";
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
        readonly gaussianRatio: {
            readonly hidden: true;
            readonly uniform: true;
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            kind: "f32[]";
            initial: import("../..").InitialParamValue;
            arrayLength: number | ((engine: import("../..").Engine) => number);
        };
    };
}>;
/** The GaussianBlurForEncodedDepth material type's schema type. */
export type GaussianBlurForEncodedDepthMaterialType = typeof GaussianBlurForEncodedDepth;
