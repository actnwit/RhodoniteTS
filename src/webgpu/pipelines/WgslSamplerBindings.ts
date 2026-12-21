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
 * Only references to the module-scope sampler are replaced: a function parameter or local declaration with a sampler's
 * name (and its uses) is kept, as are member names, so that two locals never end up with the same name.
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
  const result =
    bindingBySamplerName.size > 0
      ? replaceModuleScopeReferences(code, name => {
          const binding = bindingBySamplerName.get(name);
          return binding === undefined ? undefined : getWgslMaterialSamplerName(binding);
        })
      : code;
  let declarations = '';
  for (let binding = 0; binding < assignment.count; binding++) {
    declarations += `@group(2) @binding(${binding}) var ${getWgslMaterialSamplerName(binding)}: sampler;\n`;
  }
  return `${result}\n${declarations}`;
}

interface WgslToken {
  text: string;
  start: number;
}

/** Comments, identifiers, numbers (so that `0x1f` is not read as an identifier) and single characters. */
const wgslTokenPattern = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|[A-Za-z_][A-Za-z0-9_]*|[0-9][A-Za-z0-9_.]*|\S/g;
const identifierPattern = /^[A-Za-z_]/;

/**
 * Replaces the identifiers of a WGSL module that refer to module-scope declarations, as `rename` maps them.
 *
 * Function parameters and the `let`, `var` and `const` declarations of a function body shadow module-scope names until
 * the end of their block; those declarations and their uses are kept, as are struct members and member accesses.
 */
function replaceModuleScopeReferences(code: string, rename: (name: string) => string | undefined): string {
  const tokens: WgslToken[] = [];
  for (const match of code.matchAll(wgslTokenPattern)) {
    if (!match[0].startsWith('//') && !match[0].startsWith('/*')) {
      tokens.push({ text: match[0], start: match.index });
    }
  }

  // The names declared in each open block: a function body's block starts with its parameters, a struct body is null.
  const scopes: (Set<string> | null)[] = [];
  let functionState: 'none' | 'header' | 'parameters' | 'body' = 'none';
  let parameters = new Set<string>();
  let parenthesisDepth = 0;
  let angleDepth = 0;
  let isStructHeader = false;
  // A local declaration's name is in scope from the end of its statement.
  let pendingDeclaration: { name: string; scope: Set<string> } | undefined;

  let result = '';
  let copiedUntil = 0;
  for (let i = 0; i < tokens.length; i++) {
    const { text, start } = tokens[i];
    const previous = tokens[i - 1]?.text;
    const next = tokens[i + 1]?.text;
    const currentScope = scopes[scopes.length - 1];

    if (functionState === 'parameters') {
      if (text === '(') {
        parenthesisDepth++;
      } else if (text === ')') {
        parenthesisDepth--;
        if (parenthesisDepth === 0) {
          functionState = 'body';
        }
      } else if (text === '<') {
        angleDepth++;
      } else if (text === '>') {
        angleDepth--;
      } else if (parenthesisDepth === 1 && angleDepth === 0 && next === ':' && identifierPattern.test(text)) {
        parameters.add(text);
        continue;
      }
    } else if (text === 'fn' && scopes.length === 0) {
      functionState = 'header';
      parameters = new Set();
      continue;
    } else if (functionState === 'header' && text === '(') {
      functionState = 'parameters';
      parenthesisDepth = 1;
      angleDepth = 0;
      continue;
    } else if (text === 'struct' && scopes.length === 0) {
      isStructHeader = true;
      continue;
    } else if (text === '{') {
      if (functionState === 'body') {
        scopes.push(parameters);
        functionState = 'none';
      } else if (isStructHeader) {
        scopes.push(null);
        isStructHeader = false;
      } else {
        scopes.push(currentScope === null ? null : new Set());
      }
      continue;
    } else if (text === '}') {
      scopes.pop();
      continue;
    } else if (text === ';' && pendingDeclaration !== undefined) {
      pendingDeclaration.scope.add(pendingDeclaration.name);
      pendingDeclaration = undefined;
      continue;
    } else if ((text === 'let' || text === 'var' || text === 'const') && currentScope != null) {
      // Skip the address space of a var (var<function>) to its name.
      let nameIndex = i + 1;
      if (tokens[nameIndex]?.text === '<') {
        while (nameIndex < tokens.length && tokens[nameIndex].text !== '>') {
          nameIndex++;
        }
        nameIndex++;
      }
      const name = tokens[nameIndex]?.text;
      if (name !== undefined && identifierPattern.test(name)) {
        pendingDeclaration = { name, scope: currentScope };
        i = nameIndex;
      }
      continue;
    }

    if (!identifierPattern.test(text) || previous === '.' || currentScope === null) {
      continue;
    }
    if (scopes.some(scope => scope?.has(text))) {
      continue;
    }
    const replacement = rename(text);
    if (replacement !== undefined) {
      result += code.slice(copiedUntil, start) + replacement;
      copiedUntil = start + text.length;
    }
  }
  return result + code.slice(copiedUntil);
}
