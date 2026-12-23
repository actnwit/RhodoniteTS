/**
 * The full screen material type that converts a linear color to sRGB.
 *
 * ```ts
 * const material = GammaCorrection.create(engine);
 * material.params.baseColorTexture = texture;
 * ```
 */
export declare const GammaCorrection: import("../..").MaterialType<{
    readonly name: "GammaCorrection";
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
        baseColorTexture: import("../..").CommonParamOptions & {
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
        enableLinearToSrgb: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 1;
        } & {
            readonly kind: "bool";
            readonly initial: import("../..").InitialParamValue;
        };
    };
}>;
/** The GammaCorrection material type's schema type. */
export type GammaCorrectionMaterialType = typeof GammaCorrection;
