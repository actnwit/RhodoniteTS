// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { parseArgs, run, writeChange } from './material-params.mjs';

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
      '31: optional call on a receiver that is not a variable: store it in a variable first',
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
    const { text, manual } = rewrite('namespace.ts');
    expect(text).toContain("Rn.setParamByName(material, 'roughness', 0.5);");
    expect(text).not.toContain('import { setParamByName }');
    // A parameter named Rn shadows the namespace.
    expect(text).toContain("material.setParameter('roughness', Rn);");
    expect(manual).toEqual(["7: 'Rn' is shadowed here: call setParamByName by hand"]);
  });

  test('leaves the calls where the imported helper would be shadowed', () => {
    const { text, manual } = rewrite('shadow.ts');
    expect(text).toContain("material.setParameter('roughness', setParamByName);");
    expect(text).toContain("setParamByName(material, 'roughness', 1);");
    expect(manual).toEqual(["6: 'setParamByName' is shadowed here: call setParamByName by hand"]);
  });

  test('guards optional calls only where the structure and the receiver stay the same', () => {
    const { text, count, manual } = rewrite('guards.ts');
    expect(text).toContain("if (ready) maybe?.setParameter('roughness', 0.5);\nelse maybe?.setParameter('roughness', 1);");
    expect(text).toContain(
      "if (ready) {\n  if (maybe) {\n    setParamByName(maybe, 'roughness', 0.25);\n  }\n}"
    );
    expect(text).toContain("holder.material?.setParameter('roughness', 0.75);");
    expect(count).toBe(1);
    expect(manual).toEqual([
      '7: optional call that is not on its own line in a block: add braces first',
      '8: optional call that is not on its own line in a block: add braces first',
      '12: optional call on a receiver that is not a variable: store it in a variable first',
    ]);
  });

  test('writes a file only when it did not change since it was read', () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'material-params-')), 'a.ts');
    fs.writeFileSync(file, 'old');
    expect(writeChange({ file, original: 'other', text: 'new' })).toBe(false);
    expect(fs.readFileSync(file, 'utf8')).toBe('old');
    expect(writeChange({ file, original: 'old', text: 'new' })).toBe(true);
    expect(fs.readFileSync(file, 'utf8')).toBe('new');
    expect(fs.readdirSync(path.dirname(file))).toEqual(['a.ts']);
  });

  test('parses the options', () => {
    expect(parseArgs(['--write', '--project', 'a.json', '--exclude', '.test.', '--exclude', '(', 'b.ts'])).toMatchObject({
      write: true,
      project: 'a.json',
      excludes: ['.test.', '('],
      files: ['b.ts'],
    });
    expect(() => parseArgs(['--unknown'])).toThrow('Unknown option');
    expect(() => parseArgs(['--project'])).toThrow('needs a value');
  });
});
