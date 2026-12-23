/**
 * The full screen material type that keeps the pixels of a texture whose luminance exceeds a criterion (the bright
 * pass of the bloom).
 *
 * ```ts
 * const material = DetectHighLuminance.create(engine);
 * material.params.baseColorTexture = hdrTexture;
 * material.params.luminanceCriterion = 1.5;
 * ```
 */
export declare const DetectHighLuminance: import("../..").MaterialType<{
    readonly name: "DetectHighLuminance";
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
        luminanceCriterion: {
            readonly min: 0;
            readonly max: 10;
            readonly step: 0.01;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        baseColorTexture: {
            readonly sampler: "clamp";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
    };
}>;
/** The DetectHighLuminance material type's schema type. */
export type DetectHighLuminanceMaterialType = typeof DetectHighLuminance;
