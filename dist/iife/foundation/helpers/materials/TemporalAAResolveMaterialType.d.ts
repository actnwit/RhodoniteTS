/**
 * The full screen material type that resolves temporal anti-aliasing. See {@link createTemporalAAResolveMaterial}
 * for its parameters.
 * @internal
 */
export declare const TemporalAAResolve: import("../..").MaterialType<{
    readonly name: "TemporalAAResolve";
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
        historyTexture: import("../..").CommonParamOptions & {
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
        velocityTexture: import("../..").CommonParamOptions & {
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
        framebufferSize: {
            readonly hidden: true;
            readonly min: 0;
            readonly max: number;
            readonly step: 0.001;
        } & {
            readonly kind: "vec2";
            readonly initial: import("../..").InitialParamValue;
        };
        currentJitter: {
            readonly hidden: true;
            readonly min: -1;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "vec2";
            readonly initial: import("../..").InitialParamValue;
        };
        currentFrameWeight: {
            readonly hidden: true;
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        staticFrameWeight: {
            readonly hidden: true;
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        historyFrameCount: {
            readonly hidden: true;
            readonly min: 0;
            readonly max: 1024;
            readonly step: 1;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        varianceClipGamma: {
            readonly hidden: true;
            readonly min: 0;
            readonly max: 4;
            readonly step: 0.01;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        isHistoryValid: {
            readonly hidden: true;
            readonly min: 0;
            readonly max: 1;
            readonly step: 1;
        } & {
            readonly kind: "bool";
            readonly initial: import("../..").InitialParamValue;
        };
    };
}>;
/** The TemporalAAResolve material type's schema type. */
export type TemporalAAResolveMaterialType = typeof TemporalAAResolve;
