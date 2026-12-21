import { getTextureAndSamplerNames } from '../../foundation/helpers/ShaderHelper';
import type { SamplerAssignment } from '../../foundation/materials/core/MaterialSamplerAssignment';

const samplerNamePrefix = 'rnMaterialSampler';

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
export function applyWgslSamplerAssignment(code: string, assignment: SamplerAssignment): string {
  const tokens = tokenizeWgsl(code);
  let prefix = samplerNamePrefix;
  while (tokens.some(token => token.text.startsWith(prefix))) {
    prefix += '_';
  }
  const bindingBySamplerName = new Map<string, number>();
  for (const [semantic, binding] of assignment.bindings) {
    const { samplerName } = getTextureAndSamplerNames(semantic.replace('.', '_'));
    bindingBySamplerName.set(samplerName, binding);
  }
  const result =
    bindingBySamplerName.size > 0
      ? replaceModuleScopeReferences(code, tokens, name => {
          const binding = bindingBySamplerName.get(name);
          return binding === undefined ? undefined : `${prefix}${binding}`;
        })
      : code;
  let declarations = '';
  for (let binding = 0; binding < assignment.count; binding++) {
    declarations += `@group(2) @binding(${binding}) var ${prefix}${binding}: sampler;\n`;
  }
  return `${result}\n${declarations}`;
}

interface WgslToken {
  text: string;
  start: number;
}

/**
 * Identifiers (Unicode, as WGSL defines them: XID_Start or an underscore, then XID_Continue), numbers (so that `0x1f`
 * is not read as an identifier) and single code points.
 */
const wgslTokenPattern = /[\p{XID_Start}_]\p{XID_Continue}*|[0-9][\p{XID_Continue}.]*|\S/uy;
const identifierPattern = /^[\p{XID_Start}_]/u;

/**
 * Splits a WGSL module into tokens, without its comments. Block comments nest in WGSL.
 */
function tokenizeWgsl(code: string): WgslToken[] {
  const tokens: WgslToken[] = [];
  let index = 0;
  while (index < code.length) {
    if (/\s/.test(code[index])) {
      index++;
    } else if (code.startsWith('//', index)) {
      const end = code.indexOf('\n', index);
      index = end === -1 ? code.length : end + 1;
    } else if (code.startsWith('/*', index)) {
      let depth = 1;
      index += 2;
      while (index < code.length && depth > 0) {
        if (code.startsWith('/*', index)) {
          depth++;
          index += 2;
        } else if (code.startsWith('*/', index)) {
          depth--;
          index += 2;
        } else {
          index++;
        }
      }
    } else {
      wgslTokenPattern.lastIndex = index;
      const text = wgslTokenPattern.exec(code)![0];
      tokens.push({ text, start: index });
      index += text.length;
    }
  }
  return tokens;
}

/**
 * The names declared in an open block. A function body's block starts with its parameters; a `for` statement has a
 * scope of its own for its initializer, which ends with the loop's body; a struct body declares no locals (`names` is
 * null).
 */
interface WgslScope {
  names: Set<string> | null;
  isForStatement: boolean;
}

/**
 * Replaces the identifiers of a WGSL module that refer to module-scope declarations, as `rename` maps them.
 *
 * Function parameters and the `let`, `var` and `const` declarations of a function body shadow module-scope names until
 * the end of their block (or of their `for` statement); those declarations and their uses are kept, as are struct
 * members and member accesses.
 */
function replaceModuleScopeReferences(
  code: string,
  tokens: readonly WgslToken[],
  rename: (name: string) => string | undefined
): string {
  const scopes: WgslScope[] = [];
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
    const currentNames = scopes[scopes.length - 1]?.names;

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
    } else if (text === 'for' && currentNames != null) {
      scopes.push({ names: new Set(), isForStatement: true });
      continue;
    } else if (text === '{') {
      if (functionState === 'body') {
        scopes.push({ names: parameters, isForStatement: false });
        functionState = 'none';
      } else if (isStructHeader) {
        scopes.push({ names: null, isForStatement: false });
        isStructHeader = false;
      } else {
        scopes.push({ names: currentNames === null ? null : new Set(), isForStatement: false });
      }
      continue;
    } else if (text === '}') {
      scopes.pop();
      // The body of a for statement closes the statement's scope too.
      if (scopes[scopes.length - 1]?.isForStatement) {
        scopes.pop();
      }
      continue;
    } else if (text === ';' && pendingDeclaration !== undefined) {
      pendingDeclaration.scope.add(pendingDeclaration.name);
      pendingDeclaration = undefined;
      continue;
    } else if ((text === 'let' || text === 'var' || text === 'const') && currentNames != null) {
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
        pendingDeclaration = { name, scope: currentNames };
        i = nameIndex;
      }
      continue;
    }

    if (!identifierPattern.test(text) || previous === '.' || currentNames === null) {
      continue;
    }
    if (scopes.some(scope => scope.names?.has(text))) {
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
