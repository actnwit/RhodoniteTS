import { DepthEncodeMaterialContent } from '../../materials/contents/DepthEncodeMaterialContent';
/**
 * The material type that encodes the depth from the camera of the render pass into the color (the classic shadow
 * map). Before a material is drawn, it reads the near and far planes of that camera. WebGL2 only.
 *
 * ```ts
 * const material = DepthEncode.create(engine, { features: { skinning: true } });
 * material.params.depthPow = 1.5;
 * ```
 */
export declare const DepthEncode: import("../..").MaterialType<{
    readonly name: "DepthEncode";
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
    readonly content: typeof DepthEncodeMaterialContent;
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
        readonly zNearInner: {
            readonly owner: "engine";
            readonly internal: true;
            readonly min: 0.0001;
            readonly max: 10000;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly zFarInner: {
            readonly owner: "engine";
            readonly internal: true;
            readonly min: 0.0001;
            readonly max: 10000;
            readonly step: 0.001;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly isPointLight: {
            readonly min: 0;
            readonly max: 1;
            readonly step: 1;
        } & {
            readonly kind: "bool";
            readonly initial: import("../..").InitialParamValue;
        };
        readonly depthPow: {
            readonly min: 1;
            readonly max: 2;
            readonly step: 0.01;
        } & {
            readonly kind: "f32";
            readonly initial: import("../..").InitialParamValue;
        };
    };
}>;
/** The DepthEncode material type's schema type. */
export type DepthEncodeMaterialType = typeof DepthEncode;
