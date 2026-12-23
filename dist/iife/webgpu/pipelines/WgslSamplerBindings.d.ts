import type { SamplerAssignment } from '../../foundation/materials/core/MaterialSamplerAssignment';
/**
 * Declares the sampler bindings of a material in a WGSL module and makes each texture's sampler name (for example
 * `baseColorSampler`) refer to the binding that the assignment gives it.
 *
 * WGSL cannot alias a sampler (a `let` cannot hold one) and two variables cannot share a group and binding, so the
 * names are replaced in the source. Module-scope declarations can follow their uses, so the declarations are appended.
 * Only references to the module-scope sampler are replaced: a function parameter or local declaration with a sampler's
 * name (and its uses) is kept, as are member names, so that two locals never end up with the same name. A binding is
 * named `rnMaterialSampler<binding>`, with underscores added to the prefix while an identifier of the module starts
 * with it, so that no declaration of the module can capture a replaced reference.
 *
 * @param code - The preprocessed WGSL module
 * @param assignment - The sampler bindings of the material's textures
 * @returns The module with the sampler declarations
 */
export declare function applyWgslSamplerAssignment(code: string, assignment: SamplerAssignment): string;
