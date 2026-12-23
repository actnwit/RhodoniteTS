import type { Material } from '../../materials/core/Material';
import type { Engine } from '../../system/Engine';
import type { AbstractTexture } from '../../textures/AbstractTexture';
import type { IRenderable } from '../../textures/IRenderable';
import type { Sampler } from '../../textures/Sampler';
/** The ranges of the material inspector shared by many parameters. */
export declare const unitRange: {
    readonly min: 0;
    readonly max: 1;
    readonly step: 0.001;
};
export declare const transformScaleRange: {
    readonly min: 0;
    readonly max: 10;
    readonly step: 0.001;
};
export declare const transformOffsetRange: {
    readonly min: -10;
    readonly max: 10;
    readonly step: 0.001;
};
export declare const transformRotationRange: {
    readonly min: -6.2832;
    readonly max: 6.2832;
    readonly step: 0.001;
};
/**
 * The glTF binding of the alpha cutoff. It applies to alpha mode MASK only, so the importer and the exporter handle it
 * with the alpha mode (`import: false`, `export: false`); the binding gives the exporter's alpha writer and
 * `KHR_animation_pointer` its pointer.
 */
export declare const gltfAlphaCutoff: {
    readonly pointer: '/alphaCutoff';
    readonly default: 0.5;
    readonly minimum: 0;
    readonly import: false;
    readonly export: false;
};
/**
 * The glTF bindings of a textureInfo object (see `GltfParamBinding`): the texture, its texture coordinate set and its
 * `KHR_texture_transform` values with their glTF defaults.
 * @param path - The JSON pointer of the textureInfo, relative to the material
 */
export declare const gltfTextureInfo: (path: string) => {
    readonly texture: string;
    readonly texCoord: `${string}/texCoord`;
    readonly scale: {
        readonly pointer: `${string}/extensions/KHR_texture_transform/scale`;
        readonly default: readonly [1, 1];
    };
    readonly offset: {
        readonly pointer: `${string}/extensions/KHR_texture_transform/offset`;
        readonly default: readonly [0, 0];
    };
    readonly rotation: {
        readonly pointer: `${string}/extensions/KHR_texture_transform/rotation`;
        readonly default: 0;
    };
};
/** The image-based lighting cube maps, bound from the environment of the render pass. */
export declare const iblEnvironmentTextureParams: {
    readonly diffuseEnvTexture: {
        readonly owner: "engine";
        readonly webgl: {
            readonly internal: true;
        };
        readonly webgpu: {
            readonly sampler: "repeat";
        };
    } & {
        readonly kind: "textureCube";
        readonly fallback: import("../..").FallbackTextureName;
    };
    readonly specularEnvTexture: {
        readonly owner: "engine";
        readonly webgl: {
            readonly internal: true;
        };
        readonly webgpu: {
            readonly sampler: "repeat";
        };
    } & {
        readonly kind: "textureCube";
        readonly fallback: import("../..").FallbackTextureName;
    };
};
/**
 * The shadow map parameters, written by the shadow system, of a material type with a `shadow` feature (the
 * `RN_USE_SHADOW_MAPPING` shader code). Spread them into the schema's `params`.
 */
export declare const shadowMapParams: {
    readonly depthTexture: {
        readonly min: 0;
        readonly sampler: "clamp";
        readonly when: "shadow";
        readonly owner: "engine";
    } & {
        readonly kind: "texture2dArray";
        readonly fallback: import("../..").FallbackTextureName;
    };
    readonly paraboloidDepthTexture: {
        readonly min: 0;
        readonly sampler: "clamp";
        readonly when: "shadow";
        readonly owner: "engine";
    } & {
        readonly kind: "texture2dArray";
        readonly fallback: import("../..").FallbackTextureName;
    };
    readonly depthTextureIndexList: {
        readonly when: "shadow";
        readonly owner: "engine";
        readonly hidden: true;
        readonly min: 0;
        readonly step: 1;
    } & {
        kind: "i32[]";
        initial: import("../..").InitialParamValue;
        arrayLength: number | ((engine: Engine) => number);
    };
    readonly depthBiasPV: {
        readonly when: "shadow";
        readonly owner: "engine";
        readonly hidden: true;
        readonly min: 0;
        readonly step: 0.001;
    } & {
        kind: "mat4[]";
        initial: import("../..").InitialParamValue;
        arrayLength: number | ((engine: Engine) => number);
    };
    readonly pointLightFarPlane: {
        readonly when: "shadow";
        readonly owner: "engine";
        readonly hidden: true;
        readonly min: 0;
        readonly max: 10000;
        readonly step: 1;
    } & {
        kind: "f32[]";
        initial: import("../..").InitialParamValue;
        arrayLength: number | ((engine: Engine) => number);
    };
    readonly pointLightShadowMapUvScale: {
        readonly min: 0;
        readonly max: 1;
        readonly step: 0.001;
        readonly when: "shadow";
        readonly owner: "engine";
        readonly hidden: true;
    } & {
        readonly kind: "f32";
        readonly initial: import("../..").InitialParamValue;
    };
};
/** The parameters of the materials that draw the environment cube map as the background. */
export declare const environmentBackgroundParams: {
    readonly envHdriFormat: {
        readonly min: 0;
        readonly max: 5;
        readonly step: 1;
    } & {
        readonly kind: "i32";
        readonly initial: import("../..").InitialParamValue;
    };
    readonly envRotation: {
        readonly min: -6.2832;
        readonly max: 6.2832;
        readonly step: 0.001;
    } & {
        readonly kind: "f32";
        readonly initial: import("../..").InitialParamValue;
    };
    readonly diffuseColorFactor: {
        readonly min: 0;
        readonly max: 1;
        readonly step: 0.001;
        readonly gltf: "/pbrMetallicRoughness/baseColorFactor";
    } & {
        readonly kind: "vec4";
        readonly initial: import("../..").InitialParamValue;
    };
    readonly colorEnvTexture: {
        readonly kind: "textureCube";
        readonly fallback: import("../..").FallbackTextureName;
    };
    readonly makeOutputSrgb: {
        readonly min: 0;
        readonly max: 1;
        readonly step: 1;
    } & {
        readonly kind: "bool";
        readonly initial: import("../..").InitialParamValue;
    };
    readonly inverseEnvironment: {
        readonly min: 0;
        readonly max: 1;
        readonly step: 1;
    } & {
        readonly kind: "bool";
        readonly initial: import("../..").InitialParamValue;
    };
};
/** The parameters of the materials that blur a texture in one direction. */
export declare const gaussianBlurParams: {
    readonly isHorizontal: {
        readonly hidden: true;
        readonly min: 0;
        readonly max: 1;
        readonly step: 1;
    } & {
        readonly kind: "bool";
        readonly initial: import("../..").InitialParamValue;
    };
    readonly gaussianRatio: {
        readonly min: 0;
        readonly max: 1;
        readonly step: 0.001;
        readonly hidden: true;
    } & {
        kind: "f32[]";
        initial: import("../..").InitialParamValue;
        arrayLength: number | ((engine: Engine) => number);
    };
    readonly gaussianKernelSize: {
        readonly hidden: true;
        readonly min: 1;
        readonly max: 30;
        readonly step: 1;
    } & {
        readonly kind: "i32";
        readonly initial: import("../..").InitialParamValue;
    };
    readonly framebufferSize: {
        readonly hidden: true;
        readonly min: 0;
        readonly max: number;
        readonly step: 0.001;
    } & {
        readonly kind: "vec2";
        readonly initial: import("../..").InitialParamValue;
    };
    readonly baseColorTexture: {
        readonly kind: "texture2d";
        readonly fallback: import("../..").FallbackTextureName;
    };
};
/** The point size and its distance attenuation (WebGL2 point clouds), read by the vertex shader. */
export declare const pointCloudParams: {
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
/**
 * The near and far planes of the camera that encodes the depth, which the material content sets before a material is
 * drawn.
 */
export declare const depthCameraPlaneParams: {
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
};
/** The features of the classic shadow map decoding material types (`ShadowMapDecodeClassic`, its variance version). */
export declare const classicShadowDecodeFeatures: {
    readonly morphing: {
        readonly define: 'RN_IS_MORPHING';
        readonly default: false;
    };
    readonly skinning: {
        readonly define: 'RN_IS_SKINNING';
        readonly default: false;
    };
    readonly lighting: {
        readonly define: 'RN_IS_LIGHTING';
        readonly default: true;
    };
    readonly debugging: {
        readonly define: 'RN_IS_DEBUGGING';
        readonly default: false;
    };
};
/** The light's view projection matrix of the classic shadow map decoding material types, set by their contents. */
export declare const lightViewProjectionMatrixParam: {
    readonly stage: "vertex";
    readonly owner: "engine";
    readonly hidden: true;
    readonly step: 0.001;
} & {
    readonly kind: "mat4";
    readonly initial: import("../..").InitialParamValue;
};
/**
 * Binds a texture to a texture parameter of a material, with a sampler or with the sampler the parameter has (none, or
 * the schema's initial sampler). Unlike `setTextureParameter`, it neither adds a sampler nor changes the alpha mode:
 * the `create*Material` factories bind the textures their options give as the materials used to start with them.
 * @param material - The material
 * @param name - The texture parameter
 * @param texture - The texture, or a color attachment of a framebuffer (a render target texture)
 * @param sampler - The sampler; the parameter's current sampler when omitted
 */
export declare function bindInitialTexture(material: Material, name: string, texture: AbstractTexture | IRenderable, sampler?: Sampler): void;
