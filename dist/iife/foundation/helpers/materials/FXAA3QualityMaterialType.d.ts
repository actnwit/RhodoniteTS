/**
 * The full screen material type of FXAA 3 (quality preset). WebGL2 only.
 *
 * ```ts
 * const material = FXAA3Quality.create(engine);
 * material.params.baseColorTexture = texture;
 * ```
 */
export declare const FXAA3Quality: import("../..").MaterialType<{
    readonly name: "FXAA3Quality";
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
    };
}>;
/** The FXAA3Quality material type's schema type. */
export type FXAA3QualityMaterialType = typeof FXAA3Quality;
