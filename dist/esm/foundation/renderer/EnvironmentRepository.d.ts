import type { Index } from '../../types/CommonTypes';
import type { Engine } from '../system/Engine';
import { type Sampler } from '../textures/Sampler';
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
export declare class EnvironmentRepository {
    private __engine;
    private __environments;
    private __empty?;
    private __bindingVersion;
    private __bindingKeys;
    private __isCreatingEmpty;
    private __cubeSamplers?;
    private __finalizationRegistry;
    private __values;
    constructor(engine: Engine);
    /**
     * Creates the built-in empty environment in slot 0. Called by `Engine.init` after the global data (which holds
     * the environment table) was initialized.
     *
     * @internal
     */
    _initialize(): void;
    /**
     * The built-in empty environment (slot 0): no cube maps and no contribution. Render passes without an
     * environment draw with it, so the materials skip the image-based lighting.
     */
    get empty(): Environment;
    /** The number of slots of the table (`Config.maxEnvironmentNumber`). */
    get capacity(): number;
    /**
     * Incremented when the cube maps that the draws bind may have changed: an environment was created or destroyed,
     * its cube maps changed or became ready, or a render pass got another environment.
     */
    get bindingVersion(): number;
    /**
     * Returns the environment of a slot.
     * @param environmentSID - The slot
     */
    getEnvironment(environmentSID: Index): Environment | undefined;
    /**
     * The samplers that WebGL2 binds with the IBL cube maps: the irradiance cube map is sampled without mipmaps, and
     * the prefiltered radiance and sheen cube maps with trilinear filtering. (WebGPU uses the samplers of the cube
     * textures.)
     *
     * @internal
     */
    _getCubeSamplers(): {
        diffuse: Sampler;
        specular: Sampler;
    };
    /** @internal */
    _allocate(environment: Environment): Index;
    /** @internal */
    _release(environment: Environment): void;
    /**
     * Records that the cube maps bound by the draws may have changed.
     * @internal
     */
    _markBindingChanged(): void;
    /**
     * Writes the IBL values of every environment into its slot of the GPU data. Called once per frame by
     * `Engine.process`, before the render stage. Marks the GPU data dirty only when a value changed.
     *
     * @internal
     */
    _update(): void;
    /**
     * Frees a slot, unless it was already given to another environment, and resets its values to the empty
     * environment so that stale references (a destroyed environment) draw without image-based lighting.
     */
    private __releaseSlot;
}
