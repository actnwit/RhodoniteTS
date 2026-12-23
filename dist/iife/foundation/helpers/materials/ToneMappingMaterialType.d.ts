/**
 * The full screen material type that maps an HDR color to the display range.
 *
 * ```ts
 * const material = ToneMapping.create(engine);
 * material.params.baseColorTexture = hdrTexture;
 * ```
 */
export declare const ToneMapping: import("../..").MaterialType<{
    readonly name: "ToneMapping";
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
    readonly defines: readonly ["RN_USE_GT_TONEMAP"];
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
/** The ToneMapping material type's schema type. */
export type ToneMappingMaterialType = typeof ToneMapping;
