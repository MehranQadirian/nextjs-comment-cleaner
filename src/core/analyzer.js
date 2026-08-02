'use strict';

const fs = require('fs');
const path = require('path');
const { scanProject } = require('./scanner');
const { parseFile, extractComments } = require('./commentParser');
const { classifyAll } = require('./classifier');

/**
 * Scans + parses + classifies the whole project.
 * Returns { files, errors, totals } where `files` only includes files
 * that actually contain at least one comment (nothing to do otherwise).
 */
function analyzeProject(projectRoot, config, { onProgress } = {}) {
  const allFiles = scanProject(projectRoot, config);
  const files = [];
  const errors = [];
  const totals = {};

  for (const absPath of allFiles) {
    const relPath = path.relative(projectRoot, absPath);
    if (onProgress) onProgress(relPath);

    let code;
    try {
      code = fs.readFileSync(absPath, 'utf8');
    } catch (err) {
      errors.push({ relPath, stage: 'read', message: err.message });
      continue;
    }

    let ast;
    try {
      ast = parseFile(absPath, code);
    } catch (err) {
      errors.push({ relPath, stage: 'parse', message: err.message });
      continue;
    }

    const rawComments = extractComments(code, ast);
    if (rawComments.length === 0) continue;

    const classified = classifyAll(rawComments, config);
    for (const c of classified) {
      totals[c.category] = (totals[c.category] || 0) + 1;
    }

    files.push({ absPath, relPath, code, comments: classified });
  }

  return { files, errors, totals };
}

module.exports = { analyzeProject };
