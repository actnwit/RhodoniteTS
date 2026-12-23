/**
 * The material type that encodes depth moments into the shadow maps of the variance shadow mapping.
 *
 * ```ts
 * const material = DepthMomentEncode.create(engine, { features: { morphing: true } });
 * ```
 */
export declare const DepthMomentEncode: import("../..").MaterialType<{
    readonly name: "DepthMomentEncode";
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
        readonly skinning: "skinning";
        readonly morphing: "morphing";
    };
    readonly params: {
        pointSize: {
            readonly stage: "vertex";
            readonly backends: readonly ["webgl"];
            readonly solo: true;
            readonly min: 0;
            readonly max: 100;
            readonly step: 0.1;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        pointDistanceAttenuation: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.001;
            readonly stage: "vertex";
            readonly backends: readonly ["webgl"];
            readonly solo: true;
        } & {
            readonly kind: "vec3";
            readonly initial: import("../..").InitialParamValue;
        };
    };
}>;
/** The DepthMomentEncode material type's schema type. */
export type DepthMomentEncodeMaterialType = typeof DepthMomentEncode;
