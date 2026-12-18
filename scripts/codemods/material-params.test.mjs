// @vitest-environment node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { parseArgs, run } from './material-params.mjs';

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), '__fixtures__', 'material-params');

function rewrite(file, ...args) {
  const { changes, manual } = run(parseArgs([...args, file]), fixtures);
  return {
    text: changes[0]?.text,
    count: changes[0]?.count ?? 0,
    manual: manual.map(entry => `${entry.line}: ${entry.reason}`),
  };
}

describe('material-params codemod', () => {
  test('rewrites the calls whose meaning stays the same', () => {
    const { text, count, manual } = rewrite('typed.ts', '--import-from', './materials/schema/defineMaterialType.ts');
    const body = text.slice(text.indexOf('typed.params'));
    expect(body.split('\nconst read')[0]).toBe(
      [
        'typed.params.roughness = 0.5;',
        "typed.params['odd-name'] = 1;",
        // A number for a bool, and a parameter that only some materials of the type have.
        "setParamByName(typed, 'useFog', 1);",
        "setParamByName(typed, 'clearcoatFactor', 0.25);",
        'typed.params.normalTexture = { texture: texture, sampler: sampler };',
        'typed.params.normalTexture = texture;',
        "typed.setTextureParameter('baseColorTexture', texture);",
        "setParamByName(untyped, 'roughness', 0.5);",
        "setParamByName(untyped, 'normalTexture', texture);",
        'if (maybe) {',
        '  maybe.params.roughness = 0.5;',
        '}',
        "getMaterial()?.setParameter('roughness', 0.5);",
        "untyped.setParameter('roughness', new AnimatedScalar());",
        "untyped.setParameter('roughness', track);",
      ].join('\n')
    );
    expect(text).toContain("import { setParamByName } from './materials/schema/defineMaterialType';");
    // Another class's method of the same name.
    expect(text).toContain('gl.getParameter(1);');
    expect(count).toBe(9);
    expect(manual).toEqual([
      '27: setTextureParameter also sets the alpha mode to Blend for a transparent texture: set material.alphaMode too',
      '31: optional chain on a receiver that is evaluated twice: store it in a variable first',
      '32: animated value: keep setParameter',
      '33: animated value: keep setParameter',
      '34: reads a parameter: use material.params.<name> or getParam (they return plain values)',
      '35: the call is used as a value',
    ]);
  });

  test('imports setParamByName from a bare specifier by default', () => {
    const { text } = rewrite('typed.ts');
    expect(text).toContain("import { setParamByName } from 'rhodonite';");
  });

  test('calls setParamByName through the Rn namespace when the file imports it', () => {
    const { text } = rewrite('namespace.ts');
    expect(text).toContain("Rn.setParamByName(material, 'roughness', 0.5);");
    expect(text).not.toContain('import { setParamByName }');
  });

  test('parses the options', () => {
    expect(parseArgs(['--write', '--project', 'a.json', '--exclude', 'test', 'b.ts'])).toMatchObject({
      write: true,
      project: 'a.json',
      files: ['b.ts'],
    });
    expect(() => parseArgs(['--unknown'])).toThrow('Unknown option');
    expect(() => parseArgs(['--project'])).toThrow('needs a value');
  });
});
