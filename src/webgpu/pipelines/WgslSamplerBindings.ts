import { getTextureAndSamplerNames } from '../../foundation/helpers/ShaderHelper';
import type { SamplerAssignment } from '../../foundation/materials/core/MaterialSamplerAssignment';

/**
 * Returns the WGSL name of a sampler binding of a material (bind group 2).
 */
export function getWgslMaterialSamplerName(binding: number): string {
  return `rnMaterialSampler${binding}`;
}

/**
 * Declares the sampler bindings of a material in a WGSL module and makes each texture's sampler name (for example
 * `baseColorSampler`) refer to the binding that the assignment gives it.
 *
 * WGSL cannot alias a sampler (a `let` cannot hold one) and two variables cannot share a group and binding, so the
 * names are replaced in the source. Module-scope declarations can follow their uses, so the declarations are appended.
 *
 * @param code - The preprocessed WGSL module
 * @param assignment - The sampler bindings of the material's textures
 * @returns The module with the sampler declarations
 */
export function applyWgslSamplerAssignment(code: string, assignment: SamplerAssignment): string {
  const bindingBySamplerName = new Map<string, number>();
  for (const [semantic, binding] of assignment.bindings) {
    const { samplerName } = getTextureAndSamplerNames(semantic.replace('.', '_'));
    bindingBySamplerName.set(samplerName, binding);
  }
  let result = code;
  if (bindingBySamplerName.size > 0) {
    const pattern = new RegExp(`\\b(?:${[...bindingBySamplerName.keys()].join('|')})\\b`, 'g');
    result = code.replace(pattern, name => getWgslMaterialSamplerName(bindingBySamplerName.get(name)!));
  }
  let declarations = '';
  for (let binding = 0; binding < assignment.count; binding++) {
    declarations += `@group(2) @binding(${binding}) var ${getWgslMaterialSamplerName(binding)}: sampler;\n`;
  }
  return `${result}\n${declarations}`;
}
