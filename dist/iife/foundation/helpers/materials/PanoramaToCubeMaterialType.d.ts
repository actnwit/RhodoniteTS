/**
 * The material type that renders a face of a cube map from an equirectangular panorama.
 *
 * ```ts
 * const material = PanoramaToCube.create(engine);
 * material.params.cubeMapFaceId = 2;
 * ```
 */
export declare const PanoramaToCube: import("../..").MaterialType<{
    readonly name: "PanoramaToCube";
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
        cubeMapFaceId: {
            readonly hidden: true;
            readonly min: 0;
            readonly max: 5;
            readonly step: 1;
        } & {
            readonly kind: "i32";
            readonly initial: import("../..").InitialParamValue;
        };
    };
}>;
/** The PanoramaToCube material type's schema type. */
export type PanoramaToCubeMaterialType = typeof PanoramaToCube;
