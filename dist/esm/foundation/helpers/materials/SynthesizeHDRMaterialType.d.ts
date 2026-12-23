/**
 * The full screen material type that adds up to six textures, each weighted by its `synthesizeCoefficient` (e.g. the
 * glare of the bloom). Unused textures stay black.
 *
 * ```ts
 * const material = SynthesizeHDR.create(engine);
 * material.params.synthesize0Texture = sceneTexture;
 * material.params.synthesize1Texture = blurredTexture;
 * material.params.synthesizeCoefficient = [1, 0.5, 0, 0, 0, 0];
 * ```
 */
export declare const SynthesizeHDR: import("../..").MaterialType<{
    readonly name: "SynthesizeHDR";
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
        synthesizeCoefficient: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly hidden: true;
            readonly uniform: true;
        } & {
            kind: "f32[]";
            initial: import("../..").InitialParamValue;
            arrayLength: number | ((engine: import("../..").Engine) => number);
        };
        synthesize0Texture: {
            readonly sampler: "clamp";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        synthesize1Texture: {
            readonly sampler: "clamp";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        synthesize2Texture: {
            readonly sampler: "clamp";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        synthesize3Texture: {
            readonly sampler: "clamp";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        synthesize4Texture: {
            readonly sampler: "clamp";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
        synthesize5Texture: {
            readonly sampler: "clamp";
        } & {
            readonly kind: "texture2d";
            readonly fallback: import("../..").FallbackTextureName;
        };
    };
}>;
/** The SynthesizeHDR material type's schema type. */
export type SynthesizeHDRMaterialType = typeof SynthesizeHDR;
