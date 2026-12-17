import type { Index } from '../../types/CommonTypes';
import { HdriFormat } from '../definitions/HdriFormat';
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
export class Environment {
  private __engine: Engine;
  private __environmentSID: Index;
  private __diffuseCubeMap?: EnvironmentCubeTexture;
  private __specularCubeMap?: EnvironmentCubeTexture;
  private __sheenCubeMap?: EnvironmentCubeTexture;
  private __diffuseContribution: number;
  private __specularContribution: number;
  private __rotation: number;
  private __isDestroyed = false;
  private __isReadOnly = false;

  /**
   * Creates an environment and assigns it a slot of the engine's environment table.
   *
   * @param engine - The engine
   * @param descriptor - The initial cube maps and settings
   * @throws When every slot of the environment table is used. Destroy unused environments, or raise
   *   `Config.maxEnvironmentNumber`.
   */
  constructor(engine: Engine, descriptor: EnvironmentDescriptor = {}) {
    this.__engine = engine;
    this.__diffuseCubeMap = descriptor.diffuse;
    this.__specularCubeMap = descriptor.specular;
    this.__sheenCubeMap = descriptor.sheen;
    this.__diffuseContribution = descriptor.diffuseContribution ?? 1;
    this.__specularContribution = descriptor.specularContribution ?? 1;
    this.__rotation = descriptor.rotation ?? 0;
    this.__environmentSID = engine.environmentRepository._allocate(this);
  }

  /**
   * The slot of this environment in the environment table. The shaders read the IBL values of a draw with the
   * environment SID of its render pass.
   */
  get environmentSID(): Index {
    return this.__environmentSID;
  }

  /** Whether {@link destroy} was called. */
  get isDestroyed(): boolean {
    return this.__isDestroyed;
  }

  /** The irradiance (diffuse) cube map. */
  get diffuseCubeMap(): EnvironmentCubeTexture | undefined {
    return this.__diffuseCubeMap;
  }

  /** The prefiltered radiance (specular) cube map. */
  get specularCubeMap(): EnvironmentCubeTexture | undefined {
    return this.__specularCubeMap;
  }

  /** The prefiltered sheen cube map, if any. Draws use the specular cube map when it is undefined. */
  get sheenCubeMap(): EnvironmentCubeTexture | undefined {
    return this.__sheenCubeMap;
  }

  /**
   * Sets the IBL cube maps. The diffuse and the specular cube maps are required for image-based lighting:
   * without them, the shaders skip the IBL terms.
   *
   * @param diffuse - The irradiance (diffuse) cube map
   * @param specular - The prefiltered radiance (specular) cube map
   * @param sheen - The prefiltered sheen cube map (optional)
   */
  setCubeMaps(diffuse?: EnvironmentCubeTexture, specular?: EnvironmentCubeTexture, sheen?: EnvironmentCubeTexture) {
    this.__assertWritable();
    this.__diffuseCubeMap = diffuse;
    this.__specularCubeMap = specular;
    this.__sheenCubeMap = sheen;
  }

  /** The scale of the diffuse IBL term. */
  get diffuseContribution(): number {
    return this.__diffuseContribution;
  }

  set diffuseContribution(value: number) {
    this.__assertWritable();
    this.__diffuseContribution = value;
  }

  /** The scale of the specular IBL terms (specular, clearcoat and sheen). */
  get specularContribution(): number {
    return this.__specularContribution;
  }

  set specularContribution(value: number) {
    this.__assertWritable();
    this.__specularContribution = value;
  }

  /** The rotation of the environment around the Y axis, in radians. */
  get rotation(): number {
    return this.__rotation;
  }

  set rotation(value: number) {
    this.__assertWritable();
    this.__rotation = value;
  }

  /**
   * Frees the slot of this environment. Render passes that still reference it draw without image-based
   * lighting, as with the empty environment.
   */
  destroy() {
    if (this.__isDestroyed || this.__isReadOnly) {
      return;
    }
    this.__isDestroyed = true;
    this.__engine.environmentRepository._release(this);
  }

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
  }) {
    const diffuse = this.__diffuseCubeMap;
    const specular = this.__specularCubeMap;
    out.mipCount = specular?.mipmapLevelNumber ?? 1;
    out.diffuseContribution = diffuse != null ? this.__diffuseContribution : 0;
    out.specularContribution = specular != null ? this.__specularContribution : 0;
    out.rotation = this.__rotation;
    out.diffuseHdriFormat = diffuse?.hdriFormat.index ?? HdriFormat.LDR_SRGB.index;
    out.specularHdriFormat = specular?.hdriFormat.index ?? HdriFormat.LDR_SRGB.index;
    out.iblMipLevelSkip = specular?.iblMipLevelSkip ?? 0;
  }

  /**
   * A key of the cube maps that the draws bind (texture UIDs and readiness). The WebGPU render bundles record the
   * bind groups of these textures, so they are recorded again when the key changes.
   *
   * @internal
   */
  _getBindingKey(): string {
    const key = (texture?: EnvironmentCubeTexture) =>
      texture == null ? '-1' : `${texture.textureUID}${texture.isTextureReady ? '' : '?'}`;
    return `${key(this.__diffuseCubeMap)}/${key(this.__specularCubeMap)}/${key(this.__sheenCubeMap)}`;
  }

  /**
   * Makes the environment read-only. Used for the built-in empty environment.
   *
   * @internal
   */
  _makeReadOnly() {
    this.__isReadOnly = true;
  }

  private __assertWritable() {
    if (this.__isReadOnly) {
      throw new Error('The empty environment cannot be modified. Create an Environment and set it to the render pass.');
    }
  }
}
