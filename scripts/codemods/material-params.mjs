#!/usr/bin/env node
// Rewrites the name-based material parameter calls to the typed material API.
//
//   material.setParameter('roughness', 0.5)
//     -> material.params.roughness = 0.5                when the material is typed and always has the parameter
//     -> setParamByName(material, 'roughness', 0.5)     otherwise
//   material.setTextureParameter('normalTexture', texture, sampler)
//     -> material.params.normalTexture = { texture, sampler } / setParamByName(material, 'normalTexture', { ... })
//
// It uses the TypeScript 7 API (`typescript/unstable/sync`) to read the types, so it needs `typescript` 7 in the
// project. Rhodonite has removed these methods, and the codemod recognizes a call by the declaration of `Material`, so
// run it while the project still uses a Rhodonite release that has them, then upgrade. It only rewrites calls whose meaning stays the same, and lists the others for a manual change:
// reads (`getParameter`, `getTextureParameter`), animated values, the base color textures (whose
// `setTextureParameter` also sets the alpha mode), calls used as values, spread arguments, calls nested in the
// arguments of another rewritten call, and calls where the helper's name is shadowed or names another function.
//
// Run it on a clean working tree, with no editor or generator writing the files, so that `git diff` shows the changes
// and `git checkout` undoes them. Each file is replaced atomically, and a file that changed between the codemod
// reading it and writing it is skipped (a save that lands in the instant between that check and the rename is not
// detected).
//
// Usage: node material-params.mjs [--project tsconfig.json] [--write] [--import-from rhodonite]
//                                 [--exclude <text>]... [files...]
//   --project      The tsconfig.json of the files (default: ./tsconfig.json)
//   --write        Writes the changes (default: prints them)
//   --import-from  The module that `setParamByName` is imported from when the file does not import the `Rn`
//                  namespace (default: rhodonite). A path to a file is imported relatively from each file.
//   --exclude      Skips the files whose path contains the text (repeatable)
//   files          The files to rewrite (default: every source file of the project outside node_modules)

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SyntaxKind } from 'typescript/unstable/ast';
import { API, SymbolFlags } from 'typescript/unstable/sync';

const SETTERS = new Set(['setParameter', 'setTextureParameter']);
const MANUAL = new Map([
  [
    'getParameter',
    'reads a parameter: use material.params.<name> or getParamByName (they return plain values, not the value object)',
  ],
  [
    'getTextureParameter',
    'reads a texture parameter: use material.params.<name> or getParamByName (they return { texture, sampler })',
  ],
  [
    'setTextureParameterAsPromise',
    'sets a texture from a promise: await it and set the parameter with the sampler it needs (it bound none, so WebGL2 sampled a 2D texture with linear clamp-to-edge; a texture without a sampler now gets linear repeat)',
  ],
]);
/** `setTextureParameter` sets the alpha mode to Blend for a transparent texture of these parameters. */
const ALPHA_TEXTURES = new Set(['baseColorTexture', 'diffuseColorTexture']);
const MATERIAL_DECLARATION = /[/\\]materials[/\\]core[/\\]Material\.(d\.)?ts$/i; // Paths can be lower-cased.
const HELPER_DECLARATION = /[/\\]materials[/\\]schema[/\\]defineMaterialType\.(d\.)?ts$/i;
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;
/** The nodes whose statements are a list, where a statement can be replaced by an if statement. */
const STATEMENT_LISTS = new Set([SyntaxKind.Block, SyntaxKind.SourceFile, SyntaxKind.CaseClause, SyntaxKind.DefaultClause]);

/**
 * Parses the command line.
 * @param {readonly string[]} args - The arguments
 */
export function parseArgs(args) {
  const options = { project: 'tsconfig.json', write: false, importFrom: 'rhodonite', excludes: [], files: [] };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--write') {
      options.write = true;
    } else if (arg === '--project' || arg === '--import-from' || arg === '--exclude') {
      const value = args[++i];
      if (value == null) {
        throw new Error(`${arg} needs a value.`);
      }
      if (arg === '--project') {
        options.project = value;
      } else if (arg === '--import-from') {
        options.importFrom = value;
      } else {
        options.excludes.push(value);
      }
    } else if (arg.startsWith('--')) {
      throw new Error(`Unknown option ${arg}.`);
    } else {
      options.files.push(arg);
    }
  }
  return options;
}

/**
 * Rewrites the files of a project.
 * @param {ReturnType<typeof parseArgs>} options - The options
 * @param {string} cwd - The directory the paths are relative to
 * @returns {{ changes: { file: string, original: string, text: string, count: number }[], manual: { file: string, line: number, column: number, call: string, reason: string }[] }}
 */
export function run(options, cwd = process.cwd()) {
  const api = new API({ cwd });
  try {
    const configFile = path.resolve(cwd, options.project);
    const snapshot = api.updateSnapshot({ openProjects: [configFile] });
    const project = snapshot.getProject(configFile) ?? snapshot.getProjects()[0];
    if (project == null) {
      throw new Error(`Cannot open the project ${configFile}.`);
    }
    const files = (
      options.files.length > 0
        ? options.files.map(file => path.resolve(cwd, file))
        : project.program.getSourceFileNames().filter(file => !/[/\\]node_modules[/\\]/.test(file))
    ).filter(file => !file.endsWith('.d.ts') && !options.excludes.some(text => file.includes(text)));
    const changes = [];
    const manual = [];
    for (const file of files) {
      const sourceFile = project.program.getSourceFile(file);
      if (sourceFile == null) {
        throw new Error(`${file} is not in the project ${configFile}.`);
      }
      const result = rewriteFile(project.checker, sourceFile, file, options.importFrom, cwd);
      for (const entry of result.manual) {
        manual.push({ file, ...entry });
      }
      if (result.count > 0) {
        changes.push({ file, original: sourceFile.text, text: result.text, count: result.count });
      }
    }
    return { changes, manual };
  } finally {
    api.close();
  }
}

function rewriteFile(checker, sourceFile, file, importFrom, cwd) {
  const text = sourceFile.text;
  const edits = [];
  const manual = [];
  let needsImport = false;
  let count = 0;
  const namespace = findRnNamespace(checker, sourceFile);
  const helperName = namespace?.name ?? 'setParamByName';
  const setParamByName = namespace != null ? `${namespace.name}.setParamByName` : 'setParamByName';
  // The symbol the helper's name must resolve to at a call: the namespace import, the existing import of
  // setParamByName, or nothing (the import the codemod adds).
  const helperImport = namespace == null ? findSetParamByNameImport(checker, sourceFile) : undefined;
  const helperSymbol = namespace?.symbol ?? helperImport?.symbol;

  const report = (node, reason) => {
    const { line, column } = lineAndColumn(text, node.getStart(sourceFile));
    const call = node.getText(sourceFile).replace(/\s+/g, ' ');
    manual.push({ line, column, call: call.length > 100 ? `${call.slice(0, 97)}...` : call, reason });
  };

  const visit = node => {
    node.forEachChild(visit);
    if (node.kind !== SyntaxKind.CallExpression || node.expression.kind !== SyntaxKind.PropertyAccessExpression) {
      return;
    }
    const callee = node.expression;
    const method = callee.name.text;
    if (!SETTERS.has(method) && !MANUAL.has(method)) {
      return;
    }
    const receiver = callee.expression;
    const receiverType = checker.getTypeAtLocation(receiver);
    const materialType = receiverType && checker.getNonNullableType(receiverType);
    const methodSymbol = materialType && checker.getPropertyOfType(materialType, method);
    const declaration = methodSymbol?.declarations?.[0];
    if (declaration == null || !MATERIAL_DECLARATION.test(declaration.path ?? '')) {
      // Another class's method of the same name (e.g. WebGL2RenderingContext.getParameter).
      return;
    }
    if (MANUAL.has(method)) {
      report(node, MANUAL.get(method));
      return;
    }
    const args = node.arguments;
    const isTexture = method === 'setTextureParameter';
    if (args.some(arg => arg.kind === SyntaxKind.SpreadElement)) {
      report(node, 'spread arguments: pass the name, the value (and the sampler) separately');
      return;
    }
    if (args.length < 2 || args.length > (isTexture ? 3 : 2)) {
      report(node, 'unexpected arguments');
      return;
    }
    const statement = node.parent;
    if (statement?.kind !== SyntaxKind.ExpressionStatement) {
      report(node, 'the call is used as a value');
      return;
    }
    const isOptional = callee.questionDotToken != null || node.questionDotToken != null;
    const receiverText = receiver.getText(sourceFile);
    if (receiverText.includes('?.') || (isOptional && receiver.kind !== SyntaxKind.Identifier)) {
      // A guard would evaluate the receiver twice (a getter can return another material the second time).
      report(node, 'optional call on a receiver that is not a variable: store it in a variable first');
      return;
    }
    let guardIndent;
    if (isOptional) {
      const start = statement.getStart(sourceFile);
      guardIndent = text.slice(text.lastIndexOf('\n', start - 1) + 1, start);
      if (!STATEMENT_LISTS.has(statement.parent?.kind) || !/^[ \t]*$/.test(guardIndent)) {
        // The body of an unbraced if / loop, or a statement after other code on its line: the guard could take an
        // enclosing else, or the closing brace would land after that code.
        report(node, 'optional call that is not on its own line in a block: add braces first');
        return;
      }
    }
    const nameArg = args[0];
    const name = nameArg.kind === SyntaxKind.StringLiteral ? nameArg.text : undefined;
    if (isTexture && (name == null || ALPHA_TEXTURES.has(name))) {
      report(
        node,
        name == null
          ? 'texture parameter of a computed name: setTextureParameter also sets the alpha mode of base color textures'
          : 'setTextureParameter also sets the alpha mode to Blend for a transparent texture: set material.alphaMode too'
      );
      return;
    }
    const valueArg = args[1];
    const valueType = checker.getTypeAtLocation(valueArg);
    if (!isTexture && valueType != null && isAnimatedValue(checker, valueType)) {
      report(node, 'animated value: call bindAnimatedValue(material, name, value)');
      return;
    }
    const valueText =
      args.length === 3
        ? `{ texture: ${valueArg.getText(sourceFile)}, sampler: ${args[2].getText(sourceFile)} }`
        : valueArg.getText(sourceFile);

    let replacement;
    const usesHelper = () => {
      const resolved = checker.resolveName(helperName, SymbolFlags.Value, node);
      return (resolved?.id ?? undefined) === (helperSymbol?.id ?? undefined);
    };
    const paramType = name != null ? getRequiredParamType(checker, materialType, name) : undefined;
    if (
      paramType != null &&
      (isTexture || (valueType != null && checker.isTypeAssignableTo(valueType, paramType)))
    ) {
      const access = IDENTIFIER.test(name) ? `.params.${name}` : `.params[${nameArg.getText(sourceFile)}]`;
      replacement = `${receiverText}${access} = ${valueText}`;
    } else {
      if (helperImport != null && !helperImport.isRhodonite) {
        report(node, "the file imports another function named 'setParamByName': call Rhodonite's by hand");
        return;
      }
      if (!usesHelper()) {
        report(node, `'${helperName}' is shadowed here: call setParamByName by hand`);
        return;
      }
      replacement = `${setParamByName}(${receiverText}, ${nameArg.getText(sourceFile)}, ${valueText})`;
      needsImport ||= namespace == null;
    }
    const edit = isOptional
      ? {
          start: statement.getStart(sourceFile),
          end: statement.end,
          text: `if (${receiverText}) {\n${guardIndent}  ${replacement};\n${guardIndent}}`,
        }
      : { start: node.getStart(sourceFile), end: node.end, text: replacement };
    // The children are visited first, so a call rewritten inside this call's arguments (e.g. in a callback) is
    // already an edit; the replacement copies the original argument text, which would undo or corrupt it.
    if (edits.some(other => other.start < edit.end && edit.start < other.end)) {
      report(node, 'another rewritten call is nested in its arguments: rewrite it by hand');
      return;
    }
    edits.push(edit);
    count++;
  };
  sourceFile.forEachChild(visit);

  if (edits.length === 0) {
    return { text, count: 0, manual };
  }
  if (needsImport && helperSymbol == null) {
    const specifier = moduleSpecifier(importFrom, file, cwd);
    if (specifier != null) {
      edits.push(importEdit(sourceFile, `import { setParamByName } from '${specifier}';`));
    }
  }
  // Every edit is in the coordinates of the original text, so they are applied from the end.
  let result = text;
  for (const edit of edits.sort((a, b) => b.start - a.start)) {
    result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
  }
  return { text: result, count, manual };
}

/** The type of a parameter that a material always has, or undefined (an untyped material, an optional parameter). */
function getRequiredParamType(checker, materialType, name) {
  const paramsSymbol = checker.getPropertyOfType(materialType, 'params');
  const paramsType = paramsSymbol && checker.getTypeOfSymbol(paramsSymbol);
  if (paramsType == null) {
    return undefined;
  }
  const param = checker.getPropertyOfType(paramsType, name);
  if (param == null || (param.flags & SymbolFlags.Optional) !== 0) {
    return undefined;
  }
  return checker.getTypeOfSymbol(param);
}

/**
 * Whether a value is (or may be) an animated value (`AnimatedScalar`, `IAnimatedValue`, ...), which `setParameter`
 * keeps as the parameter's value object so that the animation updates it.
 */
function isAnimatedValue(checker, type) {
  return /Animated/.test(checker.typeToString(type)) || checker.getPropertyOfType(type, 'setFloat32Array') != null;
}

/** The default or namespace import that exports `setParamByName` (the `Rn` namespace), if any. */
function findRnNamespace(checker, sourceFile) {
  for (const statement of sourceFile.statements) {
    if (statement.kind !== SyntaxKind.ImportDeclaration || statement.importClause == null) {
      continue;
    }
    const clause = statement.importClause;
    const candidates = [clause.name, clause.namedBindings?.kind === SyntaxKind.NamespaceImport && clause.namedBindings.name];
    for (const identifier of candidates) {
      if (!identifier) {
        continue;
      }
      const type = checker.getTypeAtLocation(identifier);
      if (type != null && checker.getPropertyOfType(type, 'setParamByName') != null) {
        return { name: identifier.text, symbol: checker.getSymbolAtLocation(identifier) };
      }
    }
  }
  return undefined;
}

/**
 * An existing `import { setParamByName }`, if any: its symbol, and whether it is Rhodonite's (an unresolved module
 * counts as Rhodonite's, since its declaration cannot be checked).
 */
function findSetParamByNameImport(checker, sourceFile) {
  for (const statement of sourceFile.statements) {
    const bindings = statement.kind === SyntaxKind.ImportDeclaration ? statement.importClause?.namedBindings : undefined;
    if (bindings?.kind !== SyntaxKind.NamedImports) {
      continue;
    }
    const element = bindings.elements.find(element => element.name.text === 'setParamByName');
    if (element != null) {
      const symbol = checker.getSymbolAtLocation(element.name);
      const target = symbol != null ? checker.getAliasedSymbol(symbol) : undefined;
      const declarations = target?.declarations ?? [];
      const isRhodonite =
        declarations.length === 0 || declarations.some(declaration => HELPER_DECLARATION.test(declaration.path ?? ''));
      return { symbol, isRhodonite };
    }
  }
  return undefined;
}

/** The module specifier for a file: a bare specifier as it is, a path relative to the file (without `.ts`). */
function moduleSpecifier(importFrom, file, cwd) {
  const resolved = path.resolve(cwd, importFrom);
  if (!importFrom.startsWith('.') && !path.isAbsolute(importFrom) && !fs.existsSync(resolved)) {
    return importFrom;
  }
  const target = resolved.replace(/\.ts$/, '');
  if (target === file.replace(/\.ts$/, '')) {
    return undefined;
  }
  let relative = path.relative(path.dirname(file), target).split(path.sep).join('/');
  if (!relative.startsWith('.')) {
    relative = `./${relative}`;
  }
  return relative;
}

/** The edit that inserts an import declaration after the last import of the file (or at its start). */
function importEdit(sourceFile, declaration) {
  const imports = sourceFile.statements.filter(statement => statement.kind === SyntaxKind.ImportDeclaration);
  if (imports.length === 0) {
    return { start: 0, end: 0, text: `${declaration}\n` };
  }
  const end = imports[imports.length - 1].end;
  return { start: end, end, text: `\n${declaration}` };
}

function lineAndColumn(text, position) {
  const before = text.slice(0, position);
  const line = before.split('\n').length;
  return { line, column: position - before.lastIndexOf('\n') };
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const { changes, manual } = run(options);
  const cwd = process.cwd();
  let skipped = 0;
  let total = 0;
  for (const change of changes) {
    const relative = path.relative(cwd, change.file);
    if (options.write && !writeChange(change)) {
      skipped++;
      console.log(`skipped ${relative}: it changed since the codemod read it; run the codemod again`);
      continue;
    }
    total += change.count;
    console.log(`${options.write ? 'rewrote' : 'would rewrite'} ${change.count} call(s) in ${relative}`);
  }
  if (manual.length > 0) {
    console.log(`\n${manual.length} call(s) to change by hand:`);
    for (const entry of manual) {
      console.log(`${path.relative(cwd, entry.file)}:${entry.line}:${entry.column}  ${entry.call}\n  ${entry.reason}`);
    }
  }
  console.log(`\n${total} call(s) ${options.write ? 'rewritten' : 'to rewrite (run with --write)'}, ${manual.length} left.`);
  if (skipped > 0) {
    console.log(`${skipped} file(s) skipped.`);
    process.exitCode = 1;
  }
}

/**
 * Replaces a file with its rewritten text, unless it changed since the codemod read it. The text is written to a
 * temporary file next to it and renamed over it, so an interrupted run leaves either version, never a partial one.
 * @returns Whether the file was written
 */
export function writeChange(change) {
  if (fs.readFileSync(change.file, 'utf8') !== change.original) {
    return false;
  }
  const temporary = `${change.file}.${process.pid}.codemod-tmp`;
  fs.writeFileSync(temporary, change.text, { mode: fs.statSync(change.file).mode });
  fs.renameSync(temporary, change.file);
  return true;
}

if (process.argv[1] != null && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main();
}
