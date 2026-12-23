/**
 * The material type that encodes depth moments into the paraboloid shadow maps of point lights.
 *
 * ```ts
 * const material = ParaboloidDepthMomentEncode.create(engine);
 * material.params.farPlane = 100;
 * ```
 */
export declare const ParaboloidDepthMomentEncode: import("../..").MaterialType<{
    readonly name: "ParaboloidDepthMomentEncode";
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
    readonly defines: readonly ["RN_IS_SKINNING"];
    readonly features: {
        readonly skinning: {
            readonly default: true;
        };
        readonly morphing: {
            readonly default: false;
        };
    };
    readonly flags: {
        readonly lighting: true;
        readonly skinning: "skinning";
        readonly morphing: "morphing";
    };
    readonly params: {
        frontHemisphere: {
            readonly stage: "both";
            readonly hidden: true;
            readonly min: 0;
            readonly max: 1;
            readonly step: 1;
        } & {
            readonly kind: "bool";
            readonly initial: import("../..").InitialParamValue;
        };
        lightIndex: {
            readonly stage: "vertex";
            readonly webgpu: {
                readonly kind: "u32";
            };
            readonly hidden: true;
            readonly min: 0;
            readonly max: 1023;
            readonly step: 1;
        } & {
            readonly kind: "i32";
            readonly initial: import("../..").InitialParamValue;
        };
        farPlane: {
            readonly stage: "vertex";
            readonly hidden: true;
            readonly min: 0;
            readonly max: 10000;
            readonly step: 1;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
    };
}>;
/** The ParaboloidDepthMomentEncode material type's schema type. */
export type ParaboloidDepthMomentEncodeMaterialType = typeof ParaboloidDepthMomentEncode;
