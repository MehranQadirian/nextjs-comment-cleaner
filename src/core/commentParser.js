'use strict';

const { parse } = require('@babel/parser');
const path = require('path');

/**
 * Parses a source file with a real JS/TS/JSX parser so we ONLY ever see
 * genuine comment tokens — never text that merely *looks* like a comment
 * inside a string, template literal, or regex literal.
 */
function parseFile(filePath, code) {
  const ext = path.extname(filePath);
  const isTS = ext === '.ts' || ext === '.tsx';
  const isJSX = ext === '.jsx' || ext === '.tsx' || ext === '.js' || ext === '.mjs' || ext === '.cjs';

  const plugins = [];
  if (isTS) plugins.push('typescript');
  if (isJSX) plugins.push('jsx');
  plugins.push(
    'classProperties',
    'classPrivateProperties',
    'classPrivateMethods',
    'decorators-legacy',
    'objectRestSpread',
    'optionalChaining',
    'nullishCoalescingOperator',
    'topLevelAwait',
    'importAssertions'
  );

  return parse(code, {
    sourceType: 'module',
    allowImportExportEverywhere: true,
    allowReturnOutsideFunction: true,
    errorRecovery: false,
    attachComment: true,
    plugins,
  });
}

/**
 * Given source code and a parsed AST, return an enriched list of comment
 * descriptors: raw comment + positional context (own line vs trailing,
 * JSX-wrapped vs plain, the line(s) of code text it touches, etc).
 */
function extractComments(code, ast) {
  const lines = code.split('\n');
  const comments = ast.comments || [];

  return comments.map((c, idx) => {
    const startLine = c.loc.start.line; // 1-indexed
    const endLine = c.loc.end.line;
    const lineText = lines[startLine - 1] || '';
    const beforeOnLine = lineText.slice(0, c.loc.start.column);
    const afterOnLine = lines[endLine - 1].slice(c.loc.end.column);

    const isOwnLine = beforeOnLine.trim() === '';
    const isTrailing = !isOwnLine; // code precedes it on the same line
    const restOfLineAfterIsEmpty = afterOnLine.trim() === '';

    // Heuristic: is this a JSX expression-container comment {/* ... */} ?
    const charBefore = beforeOnLine.trimEnd().slice(-1);
    const charAfter = afterOnLine.trimStart().slice(0, 1);
    const looksLikeJsxComment =
      c.type === 'CommentBlock' && charBefore === '{' && charAfter === '}';

    return {
      id: idx,
      type: c.type, // 'CommentLine' | 'CommentBlock'
      value: c.value, // content without // or /* */
      raw: c.type === 'CommentLine' ? `//${c.value}` : `/*${c.value}*/`,
      start: c.start,
      end: c.end,
      loc: c.loc,
      startLine,
      endLine,
      isOwnLine,
      isTrailing,
      restOfLineAfterIsEmpty,
      looksLikeJsxComment,
      isShebang: startLine === 1 && c.value.startsWith('!') === false && code.slice(0, 2) === '#!',
      isJSDoc: c.type === 'CommentBlock' && c.value.startsWith('*'),
    };
  });
}

module.exports = { parseFile, extractComments };
