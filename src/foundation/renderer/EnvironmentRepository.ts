import type { Index } from '../../types/CommonTypes';
import { ENVIRONMENT_SEMANTICS } from '../core/GlobalDataRepository';
import { TextureParameter } from '../definitions/TextureParameter';
import type { Scalar } from '../math/Scalar';
import type { Vector2 } from '../math/Vector2';
import type { Vector4 } from '../math/Vector4';
import type { Engine } from '../system/Engine';
import { getSharedSampler, type Sampler } from '../textures/Sampler';
import { Environment } from './Environment';

/**
 * The environment table of an engine: one slot per {@link Environment}, in the GPU data.
 *
 * @remarks
 * Slot 0 holds the built-in empty environment ({@link empty}), which render passes without an environment use.
 * The table size is `Config.maxEnvironmentNumber`. {@link _update} writes the IBL values of every environment into
 * its slot once per frame, so changes to the environments and to their cube textures (for example a cube texture
 * that finished loading) reach the shaders without the users marking anything.
 *
 * The table references the environments weakly: an environment that is no longer referenced (by a render pass, a
 * pipeline or the application) frees its slot when it is garbage collected, as if {@link Environment.destroy} had
 * been called.
 */
export class EnvironmentRepository {
  private __engine: Engine;
  private __environments: (WeakRef<Environment> | undefined)[];
  private __empty?: Environment;
  private __bindingVersion = 0;
  private __bindingKeys: string[] = [];
  private __isCreatingEmpty = false;
  private __cubeSamplers?: { diffuse: Sampler; specular: Sampler };
  private __finalizationRegistry = new FinalizationRegistry<{ sid: Index; ref: WeakRef<Environment> }>(held =>
    this.__releaseSlot(held.sid, held.ref)
  );
  private __values = {
    mipCount: 1,
    diffuseContribution: 0,
    specularContribution: 0,
    rotation: 0,
    diffuseHdriFormat: 0,
    specularHdriFormat: 0,
    iblMipLevelSkip: 0,
  };

  constructor(engine: Engine) {
    this.__engine = engine;
    this.__environments = new Array(Math.max(1, engine.config.maxEnvironmentNumber)).fill(undefined);
  }

  /**
   * Creates the built-in empty environment in slot 0. Called by `Engine.init` after the global data (which holds
   * the environment table) was initialized.
   *
   * @internal
   */
  _initialize() {
    this.__isCreatingEmpty = true;
    try {
      this.__empty = new Environment(this.__engine);
    } finally {
      this.__isCreatingEmpty = false;
    }
    this.__empty._makeReadOnly();
  }

  /**
   * The built-in empty environment (slot 0): no cube maps and no contribution. Render passes without an
   * environment draw with it, so the materials skip the image-based lighting.
   */
  get empty(): Environment {
    return this.__empty!;
  }

  /** The number of slots of the table (`Config.maxEnvironmentNumber`). */
  get capacity(): number {
    return this.__environments.length;
  }

  /**
   * Incremented when the cube maps that the draws bind may have changed: an environment was created or destroyed,
   * its cube maps changed or became ready, or a render pass got another environment.
   */
  get bindingVersion(): number {
    return this.__bindingVersion;
  }

  /**
   * Returns the environment of a slot.
   * @param environmentSID - The slot
   */
  getEnvironment(environmentSID: Index): Environment | undefined {
    return this.__environments[environmentSID]?.deref();
  }

  /**
   * The samplers that WebGL2 binds with the IBL cube maps: the irradiance cube map is sampled without mipmaps, and
   * the prefiltered radiance and sheen cube maps with trilinear filtering. (WebGPU uses the samplers of the cube
   * textures.)
   *
   * @internal
   */
  _getCubeSamplers(): { diffuse: Sampler; specular: Sampler } {
    const samplers = this.__cubeSamplers;
    if (samplers?.diffuse.created && samplers.specular.created) {
      return samplers;
    }
    const wrap = {
      wrapS: TextureParameter.ClampToEdge,
      wrapT: TextureParameter.ClampToEdge,
      wrapR: TextureParameter.ClampToEdge,
    };
    this.__cubeSamplers = {
      diffuse: getSharedSampler(this.__engine, {
        minFilter: TextureParameter.Linear,
        magFilter: TextureParameter.Linear,
        ...wrap,
      }),
      specular: getSharedSampler(this.__engine, {
        minFilter: TextureParameter.LinearMipmapLinear,
        magFilter: TextureParameter.Linear,
        ...wrap,
      }),
    };
    return this.__cubeSamplers;
  }

  /** @internal */
  _allocate(environment: Environment): Index {
    if (this.__isCreatingEmpty) {
      // The empty environment is referenced strongly by this repository, so it is never collected.
      this.__environments[0] = new WeakRef(environment);
      return 0;
    }
    for (let i = 1; i < this.__environments.length; i++) {
      if (this.__environments[i]?.deref() == null) {
        const ref = new WeakRef(environment);
        this.__environments[i] = ref;
        this.__bindingKeys[i] = '';
        this.__finalizationRegistry.register(environment, { sid: i, ref }, ref);
        this._markBindingChanged();
        return i;
      }
    }
    throw new Error(
      `No free slot in the environment table (Config.maxEnvironmentNumber = ${this.__environments.length}, ` +
        'including the empty environment). Destroy unused environments or raise Config.maxEnvironmentNumber.'
    );
  }

  /** @internal */
  _release(environment: Environment) {
    const sid = environment.environmentSID;
    const ref = this.__environments[sid];
    if (ref != null && ref.deref() === environment) {
      this.__finalizationRegistry.unregister(ref);
      this.__releaseSlot(sid, ref);
    }
  }

  /**
   * Records that the cube maps bound by the draws may have changed.
   * @internal
   */
  _markBindingChanged() {
    this.__bindingVersion++;
  }

  /**
   * Writes the IBL values of every environment into its slot of the GPU data. Called once per frame by
   * `Engine.process`, before the render stage. Marks the GPU data dirty only when a value changed.
   *
   * @internal
   */
  _update() {
    const globalDataRepository = this.__engine.globalDataRepository;
    const values = this.__values;
    let isDataChanged = false;
    for (let sid = 0; sid < this.__environments.length; sid++) {
      const environment = this.__environments[sid]?.deref();
      if (environment == null) {
        continue;
      }
      environment._getShaderValues(values);
      const iblParameter = globalDataRepository.getValue(ENVIRONMENT_SEMANTICS.iblParameter, sid) as Vector4;
      const hdriFormat = globalDataRepository.getValue(ENVIRONMENT_SEMANTICS.hdriFormat, sid) as Vector2;
      const iblMipLevelSkip = globalDataRepository.getValue(ENVIRONMENT_SEMANTICS.iblMipLevelSkip, sid) as Scalar;
      isDataChanged = writeIfChanged(iblParameter._v, 0, values.mipCount) || isDataChanged;
      isDataChanged = writeIfChanged(iblParameter._v, 1, values.diffuseContribution) || isDataChanged;
      isDataChanged = writeIfChanged(iblParameter._v, 2, values.specularContribution) || isDataChanged;
      isDataChanged = writeIfChanged(iblParameter._v, 3, values.rotation) || isDataChanged;
      isDataChanged = writeIfChanged(hdriFormat._v, 0, values.diffuseHdriFormat) || isDataChanged;
      isDataChanged = writeIfChanged(hdriFormat._v, 1, values.specularHdriFormat) || isDataChanged;
      isDataChanged = writeIfChanged(iblMipLevelSkip._v, 0, values.iblMipLevelSkip) || isDataChanged;

      const bindingKey = environment._getBindingKey();
      if (this.__bindingKeys[sid] !== bindingKey) {
        this.__bindingKeys[sid] = bindingKey;
        this._markBindingChanged();
      }
    }
    if (isDataChanged) {
      this.__engine._markGpuInstanceDataDirty();
    }
  }

  /**
   * Frees a slot, unless it was already given to another environment, and resets its values to the empty
   * environment so that stale references (a destroyed environment) draw without image-based lighting.
   */
  private __releaseSlot(sid: Index, ref: WeakRef<Environment>) {
    if (this.__environments[sid] !== ref) {
      return;
    }
    this.__environments[sid] = undefined;
    this.__bindingKeys[sid] = '';
    const iblParameter = this.__engine.globalDataRepository.getValue(ENVIRONMENT_SEMANTICS.iblParameter, sid) as
      | Vector4
      | undefined;
    if (iblParameter != null) {
      iblParameter._v[0] = 1;
      iblParameter._v[1] = 0;
      iblParameter._v[2] = 0;
      iblParameter._v[3] = 0;
    }
    this._markBindingChanged();
    this.__engine._markGpuInstanceDataDirty();
  }
}

function writeIfChanged(array: Float32Array | ArrayLike<number>, index: number, value: number): boolean {
  const target = array as Float32Array;
  // Compare after the float32 conversion, otherwise a non-representable value would be written every frame.
  if (target[index] === Math.fround(value)) {
    return false;
  }
  target[index] = value;
  return true;
}
