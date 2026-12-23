/**
 * The material type that prefilters a face of an environment cube map for image-based lighting.
 *
 * ```ts
 * const material = PrefilterIBL.create(engine);
 * material.params.roughness = 0.5;
 * ```
 */
export declare const PrefilterIBL: import("../..").MaterialType<{
    readonly name: "PrefilterIBL";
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
            readonly kind: "textureCube";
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
        distributionType: {
            readonly hidden: true;
            readonly min: 0;
            readonly max: 2;
            readonly step: 1;
        } & {
            readonly kind: "i32";
            readonly initial: import("../..").InitialParamValue;
        };
        roughness: {
            readonly hidden: true;
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        sampleCount: {
            readonly hidden: true;
            readonly min: 1;
            readonly max: 4096;
            readonly step: 1;
        } & {
            readonly kind: "i32";
            readonly initial: import("../..").InitialParamValue;
        };
    };
}>;
/** The PrefilterIBL material type's schema type. */
export type PrefilterIBLMaterialType = typeof PrefilterIBL;
