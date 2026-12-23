/**
 * The material type that writes the entity UID of each pixel (for picking). WebGL2 only.
 *
 * ```ts
 * const material = EntityUIDOutput.create(engine);
 * ```
 */
export declare const EntityUIDOutput: import("../..").MaterialType<{
    readonly name: "EntityUIDOutput";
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
    readonly defines: readonly ["RN_IS_SKINNING"];
    readonly features: {};
    readonly flags: {
        readonly skinning: true;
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
    };
}>;
/** The EntityUIDOutput material type's schema type. */
export type EntityUIDOutputMaterialType = typeof EntityUIDOutput;
