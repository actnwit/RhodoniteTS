import type { Index } from '../../types/CommonTypes';
import type { Engine } from '../system/Engine';
import type { CubeTexture } from '../textures/CubeTexture';
import type { RenderTargetTextureCube } from '../textures/RenderTargetTextureCube';
/** A cube texture that an {@link Environment} can use for image-based lighting. */
export type EnvironmentCubeTexture = CubeTexture | RenderTargetTextureCube;
/** The initial settings of an {@link Environment}. */
export type EnvironmentDescriptor = {
    /** The irradiance (diffuse) cube map. */
    diffuse?: EnvironmentCubeTexture;
    /** The prefiltered radiance (specular) cube map. Its mip levels map to the roughness. */
    specular?: EnvironmentCubeTexture;
    /** The prefiltered sheen cube map. The specular cube map is used when it is not set. */
    sheen?: EnvironmentCubeTexture;
    /** The scale of the diffuse IBL term (default 1). */
    diffuseContribution?: number;
    /** The scale of the specular IBL terms: specular, clearcoat and sheen (default 1). */
    specularContribution?: number;
    /** The rotation of the environment around the Y axis, in radians (default 0). */
    rotation?: number;
};
/**
 * The image-based lighting of a scene: the IBL cube maps and how they are applied.
 *
 * @remarks
 * An environment belongs to the render passes that draw a scene (see `RenderPass.environment`), not to the
 * materials or the entities. Every material drawn by a render pass reads the environment of that pass, so materials
 * can be shared freely, and draws with the same material stay in one batch.
 *
 * Each environment occupies one slot of the engine's environment table (`Config.maxEnvironmentNumber` slots,
 * including the built-in empty environment of slot 0). The values that the shaders need are written into the GPU
 * data of that slot once per frame, before the render stage. Call {@link destroy} to free the slot.
 *
 * The HDRI format, the mip level count and `iblMipLevelSkip` are properties of the cube textures, and are read from
 * them every frame.
 *
 * @example
 * ```typescript
 * const environment = new Rn.Environment(engine, { diffuse: diffuseCube, specular: specularCube });
 * renderPass.environment = environment;
 * environment.specularContribution = 0.5;
 * ```
 */
export declare class Environment {
    private __engine;
    private __environmentSID;
    private __diffuseCubeMap?;
    private __specularCubeMap?;
    private __sheenCubeMap?;
    private __diffuseContribution;
    private __specularContribution;
    private __rotation;
    private __isDestroyed;
    private __isReadOnly;
    /**
     * Creates an environment and assigns it a slot of the engine's environment table.
     *
     * @param engine - The engine
     * @param descriptor - The initial cube maps and settings
     * @throws When every slot of the environment table is used. Destroy unused environments, or raise
     *   `Config.maxEnvironmentNumber`.
     */
    constructor(engine: Engine, descriptor?: EnvironmentDescriptor);
    /**
     * The slot of this environment in the environment table. The shaders read the IBL values of a draw with the
     * environment SID of its render pass.
     */
    get environmentSID(): Index;
    /** Whether {@link destroy} was called. */
    get isDestroyed(): boolean;
    /** The irradiance (diffuse) cube map. */
    get diffuseCubeMap(): EnvironmentCubeTexture | undefined;
    /** The prefiltered radiance (specular) cube map. */
    get specularCubeMap(): EnvironmentCubeTexture | undefined;
    /** The prefiltered sheen cube map, if any. Draws use the specular cube map when it is undefined. */
    get sheenCubeMap(): EnvironmentCubeTexture | undefined;
    /**
     * Sets the IBL cube maps. The diffuse and the specular cube maps are required for image-based lighting:
     * without them, the shaders skip the IBL terms.
     *
     * @param diffuse - The irradiance (diffuse) cube map
     * @param specular - The prefiltered radiance (specular) cube map
     * @param sheen - The prefiltered sheen cube map (optional)
     */
    setCubeMaps(diffuse?: EnvironmentCubeTexture, specular?: EnvironmentCubeTexture, sheen?: EnvironmentCubeTexture): void;
    /** The scale of the diffuse IBL term. */
    get diffuseContribution(): number;
    set diffuseContribution(value: number);
    /** The scale of the specular IBL terms (specular, clearcoat and sheen). */
    get specularContribution(): number;
    set specularContribution(value: number);
    /** The rotation of the environment around the Y axis, in radians. */
    get rotation(): number;
    set rotation(value: number);
    /**
     * Frees the slot of this environment. Render passes that still reference it draw without image-based
     * lighting, as with the empty environment.
     */
    destroy(): void;
    /**
     * The values that the shaders read from the slot of this environment.
     *
     * A cube map that is not set contributes nothing: the shaders bind the black fallback cube map instead, and a
     * contribution of 0 lets them skip the IBL work when both contributions are 0.
     *
     * @internal
     */
    _getShaderValues(out: {
        mipCount: number;
        diffuseContribution: number;
        specularContribution: number;
        rotation: number;
        diffuseHdriFormat: number;
        specularHdriFormat: number;
        iblMipLevelSkip: number;
    }): void;
    /**
     * A key of the cube maps that the draws bind (texture UIDs and readiness). The WebGPU render bundles record the
     * bind groups of these textures, so they are recorded again when the key changes.
     *
     * @internal
     */
    _getBindingKey(): string;
    /**
     * Makes the environment read-only. Used for the built-in empty environment.
     *
     * @internal
     */
    _makeReadOnly(): void;
    private __assertWritable;
}
