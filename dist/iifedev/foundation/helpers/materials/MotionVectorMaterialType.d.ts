/**
 * The material type that renders the motion vectors (and the depth) of temporal anti-aliasing. See
 * {@link createMotionVectorMaterial}.
 * @internal
 */
export declare const MotionVector: import("../..").MaterialType<{
    readonly name: "MotionVector";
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
    readonly defines: readonly ["RN_IS_SKINNING", "RN_IS_MORPHING"];
    readonly features: {};
    readonly flags: {
        readonly skinning: true;
        readonly morphing: true;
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
        previousViewProjectionMatrix: {
            readonly stage: "vertex";
            readonly hidden: true;
            readonly step: 0.001;
        } & {
            readonly kind: "mat4";
            readonly initial: import("../..").InitialParamValue;
        };
        currentJitter: {
            readonly stage: "vertex";
            readonly hidden: true;
            readonly min: -1;
            readonly max: 1;
            readonly step: 0.001;
        } & {
            readonly kind: "vec2";
            readonly initial: import("../..").InitialParamValue;
        };
    };
}>;
/** The MotionVector material type's schema type. */
export type MotionVectorMaterialType = typeof MotionVector;
