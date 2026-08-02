'use strict';

/**
 * Turns raw comment descriptors (from commentParser) into a classification
 * the interactive/automatic engine can make decisions on.
 *
 * Categories:
 *  - protected   : directive comments that change program/tooling behavior.
 *                  NEVER removed automatically, always require an explicit,
 *                  separate opt-in even in manual mode.
 *  - shebang     : `#!/usr/bin/env node` — always protected.
 *  - jsdoc       : `/** ... *\/` doc blocks above functions/classes/types.
 *  - todo        : TODO / FIXME / HACK / NOTE / XXX markers.
 *  - jsx         : `{/* ... *\/}` comments inside JSX.
 *  - inline      : trailing comment on the same line as code.
 *  - deadCode    : comment whose content looks like commented-out code.
 *  - standalone  : a normal, plain, own-line explanatory comment.
 */
function buildMatchers(config) {
  const protectedRegex = new RegExp(config.protectedPatterns.join('|'), 'i');
  const todoRegex = new RegExp(`\\b(${config.todoPatterns.join('|')})\\b`, 'i');
  const deadCodeRegexes = config.deadCodeHints.map((p) => new RegExp(p));
  return { protectedRegex, todoRegex, deadCodeRegexes };
}

function looksLikeDeadCode(value, deadCodeRegexes) {
  const text = value.replace(/^\*+/, '').trim();
  if (!text) return false;
  const linesOfText = text.split('\n').map((l) => l.replace(/^\s*\*?\s?/, '').trim()).filter(Boolean);
  if (linesOfText.length === 0) return false;
  let hits = 0;
  for (const line of linesOfText) {
    if (deadCodeRegexes.some((re) => re.test(line))) hits++;
  }
  // Require a decent proportion of lines to look like code, not just one keyword.
  return hits / linesOfText.length >= 0.5;
}

function classifyComment(comment, matchers) {
  const value = comment.value;

  if (comment.isShebang) {
    return { category: 'shebang', protected: true, reason: 'Shebang line' };
  }
  if (matchers.protectedRegex.test(value)) {
    return { category: 'protected', protected: true, reason: 'Directive/tooling comment' };
  }
  if (comment.isJSDoc) {
    return { category: 'jsdoc', protected: false, reason: 'JSDoc documentation block' };
  }
  if (comment.looksLikeJsxComment) {
    return { category: 'jsx', protected: false, reason: 'JSX inline comment' };
  }
  if (matchers.todoRegex.test(value)) {
    return { category: 'todo', protected: false, reason: 'TODO/FIXME style marker' };
  }
  if (looksLikeDeadCode(value, matchers.deadCodeRegexes)) {
    return { category: 'deadCode', protected: false, reason: 'Looks like commented-out code' };
  }
  if (comment.isTrailing) {
    return { category: 'inline', protected: false, reason: 'Trailing same-line comment' };
  }
  return { category: 'standalone', protected: false, reason: 'Plain explanatory comment' };
}

function classifyAll(comments, config) {
  const matchers = buildMatchers(config);
  return comments.map((c) => ({ ...c, ...classifyComment(c, matchers) }));
}

const CATEGORY_LABELS = {
  protected: 'Protected / Critical (Directive)',
  shebang: 'Shebang line',
  jsdoc: 'JSDoc documentation',
  jsx: 'JSX comment {/* */}',
  todo: 'TODO / FIXME / NOTE',
  deadCode: 'Dead code (commented-out)',
  inline: 'Inline (same-line) comment',
  standalone: 'Standalone comment',
};

module.exports = { classifyAll, buildMatchers, looksLikeDeadCode, CATEGORY_LABELS };
