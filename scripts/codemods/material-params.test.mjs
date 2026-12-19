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
      '32: animated value: call bindAnimatedValue(material, name, value)',
      '33: animated value: call bindAnimatedValue(material, name, value)',
      '34: reads a parameter: use material.params.<name> or getParamByName (they return plain values, not the value object)',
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

  test('leaves spread arguments and calls nested in a rewritten call, and adds the import in place', () => {
    const { text, count, manual } = rewrite('edge.ts', '--import-from', './materials/schema/defineMaterialType.ts');
    expect(count).toBe(1);
    expect(manual).toEqual([
      '5: spread arguments: pass the name, the value (and the sampler) separately',
      '6: spread arguments: pass the name, the value (and the sampler) separately',
      '7: another rewritten call is nested in its arguments: rewrite it by hand',
    ]);
    expect(text).toContain("    setParamByName(material, 'metallic', 1);\n");
    expect(text).toContain("material.setParameter(\n  'roughness',");
    // After the last import of the file, which comes after the rewritten call.
    expect(text).toContain(
      "import { setParamByName as unrelated } from './other';\nimport { setParamByName } from './materials/schema/defineMaterialType';\nunrelated(1);"
    );
  });

  test('leaves the calls when the file imports another function named setParamByName', () => {
    const { text, count, manual } = rewrite('foreign.ts');
    expect(count).toBe(0);
    expect(text).toBeUndefined();
    expect(manual).toEqual(["5: the file imports another function named 'setParamByName': call Rhodonite's by hand"]);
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

  test('rewrites the render state fields and methods whose meaning stays the same', () => {
    const { text, count, manual } = rewrite('renderState.ts');
    const body = text.slice(text.indexOf("material.renderState.cullMode = 'none'"));
    expect(body.split('\n')).toEqual([
      "material.renderState.cullMode = 'none';",
      'material.cullFace = !doubleSided;',
      'material.cullFaceBack = false;',
      "material.renderState.frontFace = 'cw';",
      "material.renderState.frontFace = (doubleSided) ? 'ccw' : 'cw';",
      'material.renderState.colorWriteMask = [true, true, false, false];',
      'holder.material.renderState.depthWriteWhenBlend = true;',
      "material.renderState.alphaToCoverage = (material.renderState.cullMode !== 'none');",
      'const src = material.renderState.blendColor.srcFactor + material.renderState.blendAlpha.operation;',
      'const mask = maybe?.renderState.colorWriteMask;',
      'material.colorWriteMask[0] = false;',
      'material.renderState.blendColor = material.renderState.blendAlpha = { srcFactor: 1, dstFactor: 2 };',
      // A receiver that is not a variable is evaluated once, and every argument before either channel changes.
      '{',
      '  const renderState = holder.material.renderState;',
      '  const blendColor = { srcFactor: 1, dstFactor: 2 };',
      '  const blendAlpha = { srcFactor: 3, dstFactor: 4 };',
      '  renderState.blendColor = blendColor;',
      '  renderState.blendAlpha = blendAlpha;',
      '}',
      'material.renderState.blendColor = material.renderState.blendAlpha = { operation: 5 };',
      'material.renderState.blendColor = { operation: 5 };',
      'material.renderState.blendAlpha = { operation: 6 };',
      '{',
      '  const renderState = getMaterial().renderState;',
      '  renderState.blendColor = renderState.blendAlpha = { srcFactor: 1, dstFactor: 2 };',
      '}',
      'material.calcFingerPrint();',
      'const back = material.cullFaceBack;',
      '[material.cullFace] = [true];',
      '({ a: material.cullFrontFaceCCW = false } = {});',
      'const ccw = maybeHolder?.material.cullFrontFaceCCW;',
      'material.colorWriteMask.fill(true);',
      'const firstChannel = material.renderState.colorWriteMask[0] === true;',
      'material.colorWriteMask = booleans;',
      'material.renderState.colorWriteMask = tuple;',
      // The alpha operation fell back to the color one when it was undefined.
      'material.renderState.blendColor = { operation: 5 };',
      'material.renderState.blendAlpha = { operation: alphaMode ?? 5 };',
      // An argument with side effects is evaluated in order before either channel changes; the names of the block
      // avoid the names the arguments use.
      '{',
      '  const renderState2 = material.renderState;',
      '  const blendColor = { srcFactor: factor(), dstFactor: 2 };',
      '  const blendAlpha = { srcFactor: renderState, dstFactor: 4 };',
      '  renderState2.blendColor = blendColor;',
      '  renderState2.blendAlpha = blendAlpha;',
      '}',
      '(material.colorWriteMask)[1] = false;',
      'material.colorWriteMask.length = 0;',
      "material.colorWriteMask['reverse']();",
      'const red = (material.renderState.colorWriteMask)[0];',
      // An escaped name is the name it spells.
      '{',
      '  const renderState2 = material.renderState;',
      '  renderState2.blendColor = renderState2.blendAlpha = { srcFactor: renderSt\\u0061te, dstFactor: factor() };',
      '}',
      'material.renderState.blendColor = { operation: 5 };',
      'material.renderState.blendAlpha = { operation: Blend.Max };',
      '',
    ]);
    expect(count).toBe(22);
    expect(manual).toEqual([
      "17: cullFace also depends on cullFaceBack: set material.renderState.cullMode to 'back', 'front' or 'none'",
      "18: cullFaceBack only applies while cullFace is true: set material.renderState.cullMode to 'back', 'front' or 'none'",
      "26: changes the color write mask in place (it is now frozen): assign a new mask",
      "32: calcFingerPrint was removed: the render state setters keep the render state key up to date; delete the call",
      "33: cullFaceBack is ambiguous while culling is off: read material.renderState.cullMode",
      "34: a render state field is written by a destructuring assignment, in parentheses or by a for-in/of loop: rewrite it by hand",
      "35: a render state field is written by a destructuring assignment, in parentheses or by a for-in/of loop: rewrite it by hand",
      "36: optional read of a culling field: read material.renderState.cullMode / frontFace by hand",
      "37: changes the color write mask in place (it is now frozen): assign a new mask",
      "39: the mask must be a four-element tuple (ColorWriteMask): type it as one, then assign it to material.renderState.colorWriteMask",
      "43: changes the color write mask in place (it is now frozen): assign a new mask",
      "44: changes the color write mask in place (it is now frozen): assign a new mask",
      "45: changes the color write mask in place (it is now frozen): assign a new mask",
    ]);
  });

  test('keeps the alpha operation fallback for every non-literal value without strict null checks', () => {
    // Without strict null checks a value typed as a Blend value can still be undefined.
    const { text } = rewrite('renderState.ts', '--project', 'tsconfig.loose.json');
    expect(text).toContain('material.renderState.blendAlpha = { operation: Blend.Max ?? 5 };');
    expect(text).toContain('material.renderState.blendAlpha = { operation: 6 };');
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
