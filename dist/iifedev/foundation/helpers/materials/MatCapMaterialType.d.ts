/**
 * The MatCap (material capture) material type: it shades with a texture of a lit sphere, looked up by the view-space
 * normal. WebGL2 only.
 *
 * ```ts
 * const material = MatCap.create(engine, { features: { skinning: true } });
 * material.params.matCapTexture = texture;
 * ```
 */
export declare const MatCap: import("../..").MaterialType<{
    readonly name: "MatCap";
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
    readonly features: {
        readonly skinning: {
            readonly define: "RN_IS_SKINNING";
            readonly default: false;
        };
    };
    readonly flags: {
        readonly skinning: "skinning";
    };
    readonly params: {
        readonly pointSize: {
            readonly stage: "vertex";
            readonly solo: true;
            readonly min: 0;
            readonly max: 100;
            readonly step: 0.1;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly pointDistanceAttenuation: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly stage: "vertex";
            readonly solo: true;
        } & {
            readonly kind: "vec3";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly wireframe: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "vec3";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly matCapTexture: import("../..").CommonParamOptions & {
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
/** The MatCap material type's schema type. */
export type MatCapMaterialType = typeof MatCap;
