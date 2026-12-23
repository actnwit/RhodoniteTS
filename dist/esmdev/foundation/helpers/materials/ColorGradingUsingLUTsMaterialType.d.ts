/**
 * The full screen material type that grades the colors of a texture with a lookup table texture (a 256x16 strip of
 * 16 slices). WebGL2 only.
 *
 * ```ts
 * const material = ColorGradingUsingLUTs.create(engine);
 * material.params.baseColorTexture = renderTargetTexture;
 * material.params.lookupTableTexture = { texture: lut, sampler: nearestClampSampler };
 * ```
 */
export declare const ColorGradingUsingLUTs: import("../..").MaterialType<{
    readonly name: "ColorGradingUsingLUTs";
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
        lookupTableTexture: import("../..").CommonParamOptions & {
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
    };
}>;
/** The ColorGradingUsingLUTs material type's schema type. */
export type ColorGradingUsingLUTsMaterialType = typeof ColorGradingUsingLUTs;
