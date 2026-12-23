import type { ShaderSemanticsName } from '../../definitions/ShaderSemantics';
import type { Sampler } from '../../textures/Sampler';
/**
 * The IBL cube maps. Their samplers come from the environment of the render pass at draw time, not from the material,
 * so each one has a sampler binding of its own.
 */
export declare const ENVIRONMENT_TEXTURE_SEMANTICS: ReadonlySet<ShaderSemanticsName>;
/**
 * The sampler bindings (WebGPU bind group 2) of a material's textures. Textures whose samplers sample identically
 * (`Sampler._descriptorKey`) share one binding, so that a material can read more textures than the device allows
 * samplers in a shader stage.
 */
export type SamplerAssignment = {
    /** The sampler binding of each texture parameter, by shader semantic. */
    readonly bindings: ReadonlyMap<ShaderSemanticsName, number>;
    /** The number of sampler bindings; they are numbered from 0. */
    readonly count: number;
    /** Identifies the assignment in shader program cache keys: the binding of each texture in declaration order. */
    readonly key: string;
};
/**
 * Assigns the sampler bindings of a material's textures, in declaration order. Textures whose samplers have the same
 * descriptor share a binding (textures with no sampler share one too); each IBL cube map has a binding of its own.
 *
 * @param textures - The texture parameters of the material, in declaration order, with their bound samplers
 */
export declare function assignSamplerBindings(textures: Iterable<{
    readonly semantic: ShaderSemanticsName;
    readonly sampler: Sampler | undefined;
}>): SamplerAssignment;
