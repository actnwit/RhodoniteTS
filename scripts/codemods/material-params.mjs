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
// project. It only rewrites calls whose meaning stays the same, and lists the others for a manual change:
// reads (`getParameter`, `getTextureParameter`), animated values, the base color textures (whose
// `setTextureParameter` also sets the alpha mode), and calls used as values.
//
// Usage: node material-params.mjs [--project tsconfig.json] [--write] [--import-from rhodonite]
//                                 [--exclude <regexp>] [files...]
//   --project      The tsconfig.json of the files (default: ./tsconfig.json)
//   --write        Writes the changes (default: prints them)
//   --import-from  The module that `setParamByName` is imported from when the file does not import the `Rn`
//                  namespace (default: rhodonite). A path to a file is imported relatively from each file.
//   --exclude      Skips the files whose path matches the regular expression
//   files          The files to rewrite (default: every source file of the project outside node_modules)

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SyntaxKind } from 'typescript/unstable/ast';
import { API, SymbolFlags } from 'typescript/unstable/sync';

const SETTERS = new Set(['setParameter', 'setTextureParameter']);
const MANUAL = new Map([
  ['getParameter', 'reads a parameter: use material.params.<name> or getParam (they return plain values)'],
  ['getTextureParameter', 'reads a texture parameter: use material.params.<name> or getParam'],
  ['setTextureParameterAsPromise', 'sets a texture from a promise: await it and set the parameter'],
]);
/** `setTextureParameter` sets the alpha mode to Blend for a transparent texture of these parameters. */
const ALPHA_TEXTURES = new Set(['baseColorTexture', 'diffuseColorTexture']);
const MATERIAL_DECLARATION = /[/\\]materials[/\\]core[/\\]Material\.(d\.)?ts$/i; // Paths can be lower-cased.
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/**
 * Parses the command line.
 * @param {readonly string[]} args - The arguments
 */
export function parseArgs(args) {
  const options = { project: 'tsconfig.json', write: false, importFrom: 'rhodonite', exclude: undefined, files: [] };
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
        options.exclude = new RegExp(value);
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
 * @returns {{ changes: { file: string, text: string, count: number }[], manual: { file: string, line: number, column: number, call: string, reason: string }[] }}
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
    ).filter(file => !file.endsWith('.d.ts') && (options.exclude == null || !options.exclude.test(file)));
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
        changes.push({ file, text: result.text, count: result.count });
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
  const namespaceName = findRnNamespace(checker, sourceFile);
  const setParamByName = namespaceName != null ? `${namespaceName}.setParamByName` : 'setParamByName';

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
    if (receiverText.includes('?.') || (isOptional && !isSimpleReference(receiver))) {
      report(node, 'optional chain on a receiver that is evaluated twice: store it in a variable first');
      return;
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
      report(node, 'animated value: keep setParameter');
      return;
    }
    const valueText =
      args.length === 3
        ? `{ texture: ${valueArg.getText(sourceFile)}, sampler: ${args[2].getText(sourceFile)} }`
        : valueArg.getText(sourceFile);

    let replacement;
    const paramType = name != null ? getRequiredParamType(checker, materialType, name) : undefined;
    if (
      paramType != null &&
      (isTexture || (valueType != null && checker.isTypeAssignableTo(valueType, paramType)))
    ) {
      const access = IDENTIFIER.test(name) ? `.params.${name}` : `.params[${nameArg.getText(sourceFile)}]`;
      replacement = `${receiverText}${access} = ${valueText}`;
    } else {
      replacement = `${setParamByName}(${receiverText}, ${nameArg.getText(sourceFile)}, ${valueText})`;
      needsImport ||= namespaceName == null;
    }
    if (isOptional) {
      const start = statement.getStart(sourceFile);
      const indent = text.slice(text.lastIndexOf('\n', start - 1) + 1, start);
      edits.push({
        start,
        end: statement.end,
        text: `if (${receiverText}) {\n${indent}  ${replacement};\n${indent}}`,
      });
    } else {
      edits.push({ start: node.getStart(sourceFile), end: node.end, text: replacement });
    }
  };
  sourceFile.forEachChild(visit);

  if (edits.length === 0) {
    return { text, count: 0, manual };
  }
  let result = text;
  for (const edit of edits.sort((a, b) => b.start - a.start)) {
    result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
  }
  if (needsImport && !importsSetParamByName(sourceFile)) {
    const specifier = moduleSpecifier(importFrom, file, cwd);
    if (specifier != null) {
      result = addImport(result, sourceFile, `import { setParamByName } from '${specifier}';`);
    }
  }
  return { text: result, count: edits.length, manual };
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

/** An expression that can be evaluated twice: an identifier, `this` or a property chain of them. */
function isSimpleReference(node) {
  if (node.kind === SyntaxKind.Identifier || node.kind === SyntaxKind.ThisKeyword) {
    return true;
  }
  return node.kind === SyntaxKind.PropertyAccessExpression && isSimpleReference(node.expression);
}

/** The name of a default or namespace import that exports `setParamByName` (the `Rn` namespace), if any. */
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
        return identifier.text;
      }
    }
  }
  return undefined;
}

function importsSetParamByName(sourceFile) {
  return sourceFile.statements.some(
    statement =>
      statement.kind === SyntaxKind.ImportDeclaration &&
      statement.importClause?.namedBindings?.kind === SyntaxKind.NamedImports &&
      statement.importClause.namedBindings.elements.some(element => element.name.text === 'setParamByName')
  );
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

/** Inserts an import declaration after the last import of the original file (the edits come after it). */
function addImport(text, sourceFile, declaration) {
  const imports = sourceFile.statements.filter(statement => statement.kind === SyntaxKind.ImportDeclaration);
  if (imports.length === 0) {
    return `${declaration}\n${text}`;
  }
  const end = imports[imports.length - 1].end;
  return `${text.slice(0, end)}\n${declaration}${text.slice(end)}`;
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
  for (const change of changes) {
    if (options.write) {
      fs.writeFileSync(change.file, change.text);
    }
    console.log(`${options.write ? 'rewrote' : 'would rewrite'} ${change.count} call(s) in ${path.relative(cwd, change.file)}`);
  }
  if (manual.length > 0) {
    console.log(`\n${manual.length} call(s) to change by hand:`);
    for (const entry of manual) {
      console.log(`${path.relative(cwd, entry.file)}:${entry.line}:${entry.column}  ${entry.call}\n  ${entry.reason}`);
    }
  }
  const total = changes.reduce((sum, change) => sum + change.count, 0);
  console.log(`\n${total} call(s) ${options.write ? 'rewritten' : 'to rewrite (run with --write)'}, ${manual.length} left.`);
}

if (process.argv[1] != null && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main();
}
