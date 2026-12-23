/**
 * The full screen material type of the white furnace test, which checks the energy conservation of the PBR BRDF.
 * WebGL2 only.
 *
 * ```ts
 * const material = FurnaceTest.create(engine);
 * material.params.screenInfo = [width, height];
 * material.params.g_type = 3;
 * ```
 */
export declare const FurnaceTest: import("../..").MaterialType<{
    readonly name: "FurnaceTest";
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
        debugView: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 1;
        } & {
            readonly kind: "i32";
            readonly initial: import("../..").InitialParamValue;
        };
        disable_fresnel: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 1;
        } & {
            readonly kind: "i32";
            readonly initial: import("../..").InitialParamValue;
        };
        f0: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        g_type: {
            readonly min: 0;
            readonly max: 3;
            readonly step: 1;
        } & {
            readonly kind: "i32";
            readonly initial: import("../..").InitialParamValue;
        };
        mode: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 1;
        } & {
            readonly kind: "i32";
            readonly initial: import("../..").InitialParamValue;
        };
        screenInfo: {
            readonly hidden: true;
            readonly min: 0;
            readonly max: number;
            readonly step: 0.001;
        } & {
            readonly kind: "vec2";
            readonly initial: import("../..").InitialParamValue;
        };
        metallicRoughnessFactor: {
            readonly min: 0;
            readonly max: 2;
            readonly step: 0.001;
        } & {
            readonly kind: "vec2";
            readonly initial: import("../..").InitialParamValue;
        };
        metallicRoughnessTexture: import("../..").CommonParamOptions & {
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
/** The FurnaceTest material type's schema type. */
export type FurnaceTestMaterialType = typeof FurnaceTest;
