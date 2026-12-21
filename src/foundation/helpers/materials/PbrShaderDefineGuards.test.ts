import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';

/**
 * The PBR shader chunks declare their functions under the defines of the features that use them. A function declared
 * under a define that one of its callers is not under fails to compile for the variants that enable only the caller's
 * features (e.g. volumeAttenuation, declared under RN_USE_TRANSMISSION but also called for diffuse transmission with
 * volume). Shaders are compiled only in a browser, so this checks the define guards statically.
 */

type Guarded = { readonly name: string; readonly line: number; readonly guards: readonly string[] };

/**
 * Returns the functions declared in a shader source and the calls to them, each with the conditions of the
 * preprocessor blocks around it (a define name, '!NAME' for #ifndef or an #else branch, '(expression)' for #if).
 */
function collectGuards(source: string, language: 'glsl' | 'wgsl') {
  const declaration =
    language === 'wgsl' ? /^\s*fn\s+(\w+)\s*\(/ : /^\s*(?:(?:highp|mediump|lowp)\s+)?\w+\s+(\w+)\s*\([^;]*$/;
  const stack: string[] = [];
  const declarations = new Map<string, Guarded>();
  const calls: Guarded[] = [];
  source.split('\n').forEach((text, index) => {
    const line = index + 1;
    const trimmed = text.trim();
    // #ifdef NAME, #ifndef NAME or #if expression.
    const opening = trimmed.match(/^#(ifdef|ifndef|if)\s+(.*)$/);
    if (opening != null) {
      const condition = opening[2].trim();
      stack.push(opening[1] === 'ifdef' ? condition : opening[1] === 'ifndef' ? `!${condition}` : `(${condition})`);
    } else if (trimmed.startsWith('#elif')) {
      stack.pop();
      stack.push(`(#elif at ${line})`);
    } else if (trimmed.startsWith('#else')) {
      const condition = stack.pop()!;
      stack.push(condition.startsWith('!') ? condition.slice(1) : `!${condition}`);
    } else if (trimmed.startsWith('#endif')) {
      stack.pop();
    } else {
      const code = text.replace(/\/\/.*$/, '');
      const declared = code.match(declaration);
      if (declared != null && !['if', 'for', 'while', 'switch', 'return'].includes(declared[1])) {
        declarations.set(declared[1], { name: declared[1], line, guards: [...stack] });
        return;
      }
      for (const call of code.matchAll(/\b(\w+)\s*\(/g)) {
        calls.push({ name: call[1], line, guards: [...stack] });
      }
    }
  });
  expect(stack, 'unbalanced preprocessor blocks').toEqual([]);
  return { declarations, calls };
}

/** The calls to a declared function from a place without all the guards of its declaration. */
function findUnguardedCalls(source: string, language: 'glsl' | 'wgsl'): string[] {
  const { declarations, calls } = collectGuards(source, language);
  const problems: string[] = [];
  for (const call of calls) {
    const declared = declarations.get(call.name);
    if (declared == null) {
      continue;
    }
    const missing = declared.guards.filter(guard => !call.guards.includes(guard));
    if (missing.length > 0) {
      problems.push(
        `${call.name} is called at line ${call.line} without ${missing.join(', ')}, under which it is declared (line ${declared.line})`
      );
    }
  }
  return problems;
}

function readShaderChunks(backend: 'webgl' | 'webgpu', names: readonly string[]): string {
  const extension = backend === 'webgl' ? 'glsl' : 'wgsl';
  return names
    .map(name =>
      // From the repository root, where the tests run (import.meta.url is not a file URL under happy-dom).
      readFileSync(resolve(process.cwd(), 'src', backend, 'shaderity_shaders/common', `${name}.${extension}`), 'utf8')
    )
    .join('\n');
}

describe('PBR shader define guards', () => {
  // iblDefinition calls functions of pbrDefinition, which the shaders include before it.
  const chunks = ['pbrDefinition', 'iblDefinition'];

  test('declares every PBR function the WebGL shaders call under the defines of its callers', () => {
    expect(findUnguardedCalls(readShaderChunks('webgl', chunks), 'glsl')).toEqual([]);
  });

  test('declares every PBR function the WebGPU shaders call under the defines of its callers', () => {
    expect(findUnguardedCalls(readShaderChunks('webgpu', chunks), 'wgsl')).toEqual([]);
  });

  test('reports a function called outside the define it is declared under', () => {
    const source = [
      '#ifdef RN_USE_A',
      'vec3 helper(vec3 x)',
      '{',
      '  return x;',
      '}',
      '#endif',
      '#ifdef RN_USE_B',
      '  color = helper(color);',
      '#else',
      '  color = vec3(0.0);',
      '#endif',
    ].join('\n');
    expect(findUnguardedCalls(source, 'glsl')).toEqual([
      'helper is called at line 8 without RN_USE_A, under which it is declared (line 2)',
    ]);
  });
});
