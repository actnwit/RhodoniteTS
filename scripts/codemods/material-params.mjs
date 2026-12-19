#!/usr/bin/env node
// Rewrites the name-based material parameter calls to the typed material API, and the render state fields and
// methods of Material to material.renderState.
//
//   material.setParameter('roughness', 0.5)
//     -> material.params.roughness = 0.5                when the material is typed and always has the parameter
//     -> setParamByName(material, 'roughness', 0.5)     otherwise
//   material.setTextureParameter('normalTexture', texture, sampler)
//     -> material.params.normalTexture = { texture, sampler } / setParamByName(material, 'normalTexture', { ... })
//   material.cullFace = false                     -> material.renderState.cullMode = 'none'
//   material.colorWriteMask = mask                -> material.renderState.colorWriteMask = mask
//   material.zWriteWhenBlend = true               -> material.renderState.depthWriteWhenBlend = true
//   material.setBlendFuncFactor(src, dst)
//     -> material.renderState.blendColor = material.renderState.blendAlpha = { srcFactor: src, dstFactor: dst }
//
// The render state is rewritten where the meaning stays the same. A blend call whose receiver is not a variable or
// whose arguments may have side effects becomes a block that evaluates the receiver once and every argument before
// setting either channel, as the method did. `cullFace = <not false>`, `cullFaceBack`, in-place changes of
// `colorWriteMask`, a mask that is not a four-element tuple, destructuring writes and `calcFingerPrint()` are listed for
// a manual change.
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
/**
 * The render state fields of Material: the path under `renderState` when read and when written, or a reason to
 * change it by hand. `read` / `write` may be functions of the receiver access and the value.
 */
const RENDER_STATE_FIELDS = new Map([
  ['colorWriteMask', { read: 'colorWriteMask', write: 'colorWriteMask' }],
  ['zWriteWhenBlend', { read: 'depthWriteWhenBlend', write: 'depthWriteWhenBlend' }],
  ['alphaToCoverage', { read: 'alphaToCoverage', write: 'alphaToCoverage' }],
  ['blendFuncSrcFactor', { read: 'blendColor.srcFactor' }],
  ['blendFuncDstFactor', { read: 'blendColor.dstFactor' }],
  ['blendFuncAlphaSrcFactor', { read: 'blendAlpha.srcFactor' }],
  ['blendFuncAlphaDstFactor', { read: 'blendAlpha.dstFactor' }],
  ['blendEquationMode', { read: 'blendColor.operation' }],
  ['blendEquationModeAlpha', { read: 'blendAlpha.operation' }],
  ['cullFace', { readExpression: access => `(${access}cullMode !== 'none')`, writeCullFace: true }],
  ['cullFrontFaceCCW', { readExpression: access => `(${access}frontFace === 'ccw')`, writeFrontFace: true }],
  ['cullFaceBack', {}],
]);
const RENDER_STATE_METHODS = new Set(['setBlendFuncFactor', 'setBlendFuncSeparateFactor', 'setBlendEquationMode']);
const CULL_MODE_HELP = "set material.renderState.cullMode to 'back', 'front' or 'none'";
/** An argument without side effects in practice: a variable or a chain of property accesses (`Blend.One`). */
const PROPERTY_CHAIN = /^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)*$/;
const LITERALS = new Set([
  SyntaxKind.NumericLiteral,
  SyntaxKind.StringLiteral,
  SyntaxKind.TrueKeyword,
  SyntaxKind.FalseKeyword,
  SyntaxKind.NullKeyword,
]);
/** The array methods that change the array in place. */
const MUTATING_ARRAY_METHODS = new Set(['copyWithin', 'fill', 'pop', 'push', 'reverse', 'shift', 'sort', 'splice', 'unshift']);
const isAssignmentOperator = kind => kind >= SyntaxKind.FirstAssignment && kind <= SyntaxKind.LastAssignment;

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
      const result = rewriteFile(project.checker, sourceFile, file, options.importFrom, cwd, hasStrictNullChecks(project));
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

function rewriteFile(checker, sourceFile, file, importFrom, cwd, strictNullChecks) {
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

  /** Whether a property access names a member that Rhodonite's Material declares (not another class's). */
  const isMaterialMember = access => {
    const receiverType = checker.getTypeAtLocation(access.expression);
    const materialType = receiverType && checker.getNonNullableType(receiverType);
    const symbol = materialType && checker.getPropertyOfType(materialType, access.name.text);
    const declaration = symbol?.declarations?.[0];
    return declaration != null && MATERIAL_DECLARATION.test(declaration.path ?? '') ? materialType : undefined;
  };

  /** Adds the edits of one rewrite. */
  const addEdit = (node, ...rewrite) => {
    // The children are visited first, so an edit inside this node is already there; one that copies the original
    // text over it would undo or corrupt it.
    if (rewrite.some(edit => edits.some(other => other.start < edit.end && edit.start < other.end))) {
      report(node, 'another rewritten call is nested in its arguments: rewrite it by hand');
      return;
    }
    edits.push(...rewrite);
    count++;
  };

  /** Rewrites a read or a write of a render state field of Material. */
  const visitRenderStateField = node => {
    const field = RENDER_STATE_FIELDS.get(node.name.text);
    if (field == null || !isMaterialMember(node)) {
      return;
    }
    const receiverText = node.expression.getText(sourceFile);
    const isOptional = node.questionDotToken != null;
    // An optional access earlier in the chain makes the whole read undefined too.
    const isInOptionalChain = isOptional || receiverText.includes('?.');
    const access = `${receiverText}${isOptional ? '?.' : '.'}renderState.`;
    const parent = node.parent;
    if (isDestructuringTarget(node)) {
      report(node, 'a render state field is written by a destructuring assignment, in parentheses or by a for-in/of loop: rewrite it by hand');
      return;
    }
    const isAssigned =
      parent?.kind === SyntaxKind.BinaryExpression && parent.left === node && isAssignmentOperator(parent.operatorToken.kind);
    if (isAssigned) {
      if (parent.operatorToken.kind !== SyntaxKind.EqualsToken) {
        report(parent, 'compound assignment of a render state field: rewrite it by hand');
        return;
      }
      if (parent.parent?.kind !== SyntaxKind.ExpressionStatement) {
        report(parent, 'the assignment is used as a value: rewrite it by hand');
        return;
      }
      // The target and the value are edited separately, so that rewrites inside the value stay.
      const value = parent.right;
      const isLiteral = kind => value.kind === kind;
      const target = text => ({ start: node.getStart(sourceFile), end: node.end, text });
      const replaceValue = text => ({ start: value.getStart(sourceFile), end: value.end, text });
      if (field.write === 'colorWriteMask' && !isFourTuple(checker, value)) {
        report(parent, 'the mask must be a four-element tuple (ColorWriteMask): type it as one, then assign it to material.renderState.colorWriteMask');
        return;
      }
      if (field.write != null) {
        addEdit(parent, target(`${access}${field.write}`));
      } else if (field.writeCullFace) {
        if (!isLiteral(SyntaxKind.FalseKeyword)) {
          report(parent, `cullFace also depends on cullFaceBack: ${CULL_MODE_HELP}`);
          return;
        }
        addEdit(parent, target(`${access}cullMode`), replaceValue("'none'"));
      } else if (field.writeFrontFace) {
        const valueEdits = isLiteral(SyntaxKind.TrueKeyword)
          ? [replaceValue("'ccw'")]
          : isLiteral(SyntaxKind.FalseKeyword)
            ? [replaceValue("'cw'")]
            : [
                { start: value.getStart(sourceFile), end: value.getStart(sourceFile), text: '(' },
                { start: value.end, end: value.end, text: ") ? 'ccw' : 'cw'" },
              ];
        addEdit(parent, target(`${access}frontFace`), ...valueEdits);
      } else {
        report(parent, `cullFaceBack only applies while cullFace is true: ${CULL_MODE_HELP}`);
      }
      return;
    }
    if (isUpdated(node)) {
      report(parent, 'increment or deletion of a render state field: rewrite it by hand');
      return;
    }
    const member = changedInPlace(node);
    if (member != null) {
      report(member, 'changes the color write mask in place (it is now frozen): assign a new mask');
      return;
    }
    let replacement;
    if (field.read != null) {
      replacement = `${access}${field.read}`;
    } else if (field.readExpression != null && !isInOptionalChain) {
      replacement = field.readExpression(access);
    } else {
      report(
        node,
        field.readExpression != null
          ? 'optional read of a culling field: read material.renderState.cullMode / frontFace by hand'
          : `cullFaceBack is ambiguous while culling is off: read material.renderState.cullMode`
      );
      return;
    }
    addEdit(node, { start: node.getStart(sourceFile), end: node.end, text: replacement });
  };

  /** Rewrites a blend method call of Material, or lists calcFingerPrint. */
  const visitRenderStateMethod = (node, callee, method) => {
    if (method === 'calcFingerPrint') {
      report(node, 'calcFingerPrint was removed: the render state setters keep the render state key up to date; delete the call');
      return;
    }
    const args = node.arguments;
    const statement = node.parent;
    if (args.some(arg => arg.kind === SyntaxKind.SpreadElement)) {
      report(node, 'spread arguments: set material.renderState.blendColor / blendAlpha by hand');
      return;
    }
    if (statement?.kind !== SyntaxKind.ExpressionStatement) {
      report(node, 'the call is used as a value');
      return;
    }
    const receiverText = callee.expression.getText(sourceFile);
    if (callee.questionDotToken != null || node.questionDotToken != null || receiverText.includes('?.')) {
      report(node, 'optional call: store the material in a variable and check it first');
      return;
    }
    const expected = { setBlendFuncFactor: [2], setBlendFuncSeparateFactor: [4], setBlendEquationMode: [1, 2] }[method];
    if (!expected.includes(args.length)) {
      report(node, 'unexpected arguments');
      return;
    }
    const arg = i => args[i].getText(sourceFile);
    // setBlendEquationMode used the color operation for the alpha when the alpha one was undefined. Without strict null
    // checks a type does not show that, so only a literal can go without the fallback.
    const isAlphaNullable = () =>
      !LITERALS.has(args[1].kind) && (!strictNullChecks || mayBeNullish(checker, args[1]));
    const alphaOperation = (alpha, color) => (isAlphaNullable() ? `${alpha} ?? ${color}` : alpha);
    const factors = (src, dst) => `{ srcFactor: ${src}, dstFactor: ${dst} }`;

    // The method evaluated the receiver once and every argument before changing either channel. Without a variable
    // receiver and arguments free of side effects, a block keeps that order.
    const isVariable = kind => kind === SyntaxKind.Identifier || kind === SyntaxKind.ThisKeyword;
    const isPure = node => LITERALS.has(node.kind) || PROPERTY_CHAIN.test(node.getText(sourceFile));
    const start = statement.getStart(sourceFile);
    const lineStart = text.lastIndexOf('\n', start - 1) + 1;
    const indent = /^[ \t]*/.exec(text.slice(lineStart))[0];
    const isOwnStatement = STATEMENT_LISTS.has(statement.parent?.kind) && lineStart + indent.length === start;
    if (isVariable(callee.expression.kind) && args.every(isPure)) {
      const color = `${receiverText}.renderState.blendColor`;
      const alpha = `${receiverText}.renderState.blendAlpha`;
      let lines;
      if (method === 'setBlendFuncFactor') {
        lines = [`${color} = ${alpha} = ${factors(arg(0), arg(1))}`];
      } else if (method === 'setBlendEquationMode' && args.length === 1) {
        lines = [`${color} = ${alpha} = { operation: ${arg(0)} }`];
      } else if (method === 'setBlendEquationMode') {
        lines = [`${color} = { operation: ${arg(0)} }`, `${alpha} = { operation: ${alphaOperation(arg(1), arg(0))} }`];
      } else {
        lines = [`${color} = ${factors(arg(0), arg(1))}`, `${alpha} = ${factors(arg(2), arg(3))}`];
      }
      if (lines.length === 1 || isOwnStatement) {
        addEdit(node, { start: node.getStart(sourceFile), end: node.end, text: lines.join(`;\n${indent}`) });
        return;
      }
    }
    // Names that none of the original expressions use (they would see the constants of the block). The names come from
    // the syntax tree, whose identifiers have their escapes resolved (renderSt\u0061te is renderState).
    const used = new Set();
    const collect = node => {
      if (node.kind === SyntaxKind.Identifier) {
        used.add(node.text);
      }
      node.forEachChild(collect);
    };
    for (const expression of [callee.expression, ...args]) {
      collect(expression);
    }
    const free = base => {
      let name = base;
      for (let i = 2; used.has(name); i++) {
        name = `${base}${i}`;
      }
      used.add(name);
      return name;
    };
    const state = free('renderState');
    const lines = [`const ${state} = ${receiverText}.renderState`];
    if (method === 'setBlendFuncFactor') {
      lines.push(`${state}.blendColor = ${state}.blendAlpha = ${factors(arg(0), arg(1))}`);
    } else if (method === 'setBlendEquationMode' && args.length === 1) {
      lines.push(`${state}.blendColor = ${state}.blendAlpha = { operation: ${arg(0)} }`);
    } else if (method === 'setBlendEquationMode') {
      const [color, alpha] = [free('operation'), free('alphaOperation')];
      lines.push(
        `const ${color} = ${arg(0)}`,
        `const ${alpha} = ${arg(1)}`,
        `${state}.blendColor = { operation: ${color} }`,
        `${state}.blendAlpha = { operation: ${alphaOperation(alpha, color)} }`
      );
    } else {
      const [color, alpha] = [free('blendColor'), free('blendAlpha')];
      lines.push(
        `const ${color} = ${factors(arg(0), arg(1))}`,
        `const ${alpha} = ${factors(arg(2), arg(3))}`,
        `${state}.blendColor = ${color}`,
        `${state}.blendAlpha = ${alpha}`
      );
    }
    addEdit(node, {
      start,
      end: statement.end,
      text: `{\n${lines.map(line => `${indent}  ${line};\n`).join('')}${indent}}`,
    });
  };

  const visit = node => {
    node.forEachChild(visit);
    if (node.kind === SyntaxKind.PropertyAccessExpression && RENDER_STATE_FIELDS.has(node.name.text)) {
      visitRenderStateField(node);
      return;
    }
    if (node.kind !== SyntaxKind.CallExpression || node.expression.kind !== SyntaxKind.PropertyAccessExpression) {
      return;
    }
    const callee = node.expression;
    const method = callee.name.text;
    if (RENDER_STATE_METHODS.has(method) || method === 'calcFingerPrint') {
      if (isMaterialMember(callee)) {
        visitRenderStateMethod(node, callee, method);
      }
      return;
    }
    if (!SETTERS.has(method) && !MANUAL.has(method)) {
      return;
    }
    const receiver = callee.expression;
    const materialType = isMaterialMember(callee);
    if (materialType == null) {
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
    addEdit(node, edit);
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
  // At the same start, a replacement goes before an insertion, so that the insertion lands in front of its text.
  for (const edit of edits.sort((a, b) => b.start - a.start || b.end - a.end)) {
    result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
  }
  return { text: result, count, manual };
}

/** Whether the compiler options turn strict null checks on (TypeScript 7 does not turn them on by default). */
function hasStrictNullChecks(project) {
  const options = project.compilerOptions ?? {};
  return options.strictNullChecks ?? options.strict === true;
}

/** Skips the parentheses around an expression: the outermost parenthesized expression. */
function outermostParentheses(node) {
  let outer = node;
  while (outer.parent?.kind === SyntaxKind.ParenthesizedExpression) {
    outer = outer.parent;
  }
  return outer;
}

/**
 * The member access through which an array is changed in place, or undefined: an element or `length` write
 * (`a[0] = x`, `a.length = 0`, `[a[0]] = ...`) or a mutating method call (`a.fill(x)`, `a['fill'](x)`), through
 * parentheses. Reads (`a[0]`, `a.map(...)`) are not changes.
 */
function changedInPlace(node) {
  const array = outermostParentheses(node);
  const member = array.parent;
  const isMember =
    (member?.kind === SyntaxKind.ElementAccessExpression || member?.kind === SyntaxKind.PropertyAccessExpression) &&
    member.expression === array;
  if (!isMember) {
    return undefined;
  }
  const outer = outermostParentheses(member);
  if (isWritten(outer) || isDestructuringTarget(outer)) {
    return member;
  }
  const name =
    member.kind === SyntaxKind.PropertyAccessExpression
      ? member.name.text
      : member.argumentExpression?.kind === SyntaxKind.StringLiteral ||
          member.argumentExpression?.kind === SyntaxKind.NoSubstitutionTemplateLiteral
        ? member.argumentExpression.text
        : undefined;
  const call = outer.parent;
  return MUTATING_ARRAY_METHODS.has(name) && call?.kind === SyntaxKind.CallExpression && call.expression === outer
    ? member
    : undefined;
}

/** Whether an expression is written by `++`, `--` or `delete`. */
function isUpdated(node) {
  const parent = node.parent;
  return (
    ((parent?.kind === SyntaxKind.PrefixUnaryExpression || parent?.kind === SyntaxKind.PostfixUnaryExpression) &&
      (parent.operator === SyntaxKind.PlusPlusToken || parent.operator === SyntaxKind.MinusMinusToken)) ||
    parent?.kind === SyntaxKind.DeleteExpression
  );
}

/** Whether an expression is written: the target of an assignment, `++`, `--` or `delete`. */
function isWritten(node) {
  const parent = node.parent;
  return (
    (parent?.kind === SyntaxKind.BinaryExpression &&
      parent.left === node &&
      isAssignmentOperator(parent.operatorToken.kind)) ||
    isUpdated(node)
  );
}

/**
 * Whether an expression is a target of a destructuring assignment (`[a.b] = ...`, `({ x: a.b } = ...)`, nested, with
 * a default value or a rest element) or the variable of a for-in / for-of loop.
 */
function isDestructuringTarget(node) {
  let child = node;
  let parent = node.parent;
  let isInPattern = false;
  while (parent != null) {
    const kind = parent.kind;
    if (kind === SyntaxKind.ParenthesizedExpression) {
      // (a.b) = ... is still a write.
    } else if (
      kind === SyntaxKind.BinaryExpression &&
      parent.left === child &&
      parent.operatorToken.kind === SyntaxKind.EqualsToken &&
      isPatternElement(parent)
    ) {
      // A default value: [a.b = 1] = ...
    } else if (
      kind === SyntaxKind.ArrayLiteralExpression ||
      kind === SyntaxKind.ObjectLiteralExpression ||
      kind === SyntaxKind.SpreadElement ||
      kind === SyntaxKind.SpreadAssignment ||
      (kind === SyntaxKind.PropertyAssignment && parent.initializer === child)
    ) {
      isInPattern = true;
    } else {
      break;
    }
    child = parent;
    parent = parent.parent;
  }
  if (parent == null) {
    return false;
  }
  if ((parent.kind === SyntaxKind.ForOfStatement || parent.kind === SyntaxKind.ForInStatement) && parent.initializer === child) {
    return true;
  }
  // A parenthesized target ((a.b) = ...) is a write too.
  return (
    (isInPattern || child !== node) &&
    parent.kind === SyntaxKind.BinaryExpression &&
    parent.left === child &&
    (isInPattern ? parent.operatorToken.kind === SyntaxKind.EqualsToken : isAssignmentOperator(parent.operatorToken.kind))
  );
}

/** Whether a node is an element of an array or object literal (a pattern, if the literal is assigned to). */
function isPatternElement(node) {
  const kind = node.parent?.kind;
  return (
    kind === SyntaxKind.ArrayLiteralExpression ||
    (kind === SyntaxKind.PropertyAssignment && node.parent.initializer === node)
  );
}

/** Whether a value can be assigned to a ColorWriteMask: an array literal of four elements or a four-element tuple. */
function isFourTuple(checker, value) {
  let node = value;
  while (node.kind === SyntaxKind.ParenthesizedExpression) {
    node = node.expression;
  }
  if (node.kind === SyntaxKind.ArrayLiteralExpression) {
    return (
      node.elements.length === 4 &&
      node.elements.every(element => element.kind !== SyntaxKind.SpreadElement && element.kind !== SyntaxKind.OmittedExpression)
    );
  }
  const type = checker.getTypeAtLocation(node);
  return type != null && /^(readonly )?\[[^,[\]]+(, [^,[\]]+){3}\]$/.test(checker.typeToString(type));
}

/** Whether an argument may be null or undefined (or is not typed). */
function mayBeNullish(checker, node) {
  const type = checker.getTypeAtLocation(node);
  return type == null || /\b(undefined|null|any|unknown|void)\b/.test(checker.typeToString(type));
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
