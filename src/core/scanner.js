'use strict';

const fs = require('fs');
const path = require('path');

/**
 * Very small, dependency-free .gitignore matcher.
 * Not a 100% spec-complete implementation, but handles the common cases
 * (directory names, wildcard patterns, leading slash, trailing slash).
 */
function loadGitignore(rootDir) {
  const gitignorePath = path.join(rootDir, '.gitignore');
  if (!fs.existsSync(gitignorePath)) return [];
  const lines = fs.readFileSync(gitignorePath, 'utf8').split('\n');
  return lines
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((pattern) => {
      const negated = pattern.startsWith('!');
      if (negated) pattern = pattern.slice(1);
      const anchored = pattern.startsWith('/');
      if (anchored) pattern = pattern.slice(1);
      if (pattern.endsWith('/')) pattern = pattern.slice(0, -1);
      const regexStr =
        '^' +
        pattern
          .replace(/[.+^${}()|[\]\\]/g, '\\$&')
          .replace(/\*\*/g, '§DOUBLESTAR§')
          .replace(/\*/g, '[^/]*')
          .replace(/§DOUBLESTAR§/g, '.*') +
        '(/.*)?$';
      return { regex: new RegExp(regexStr), negated, anchored };
    });
}

function isGitignored(relPath, patterns) {
  let ignored = false;
  for (const p of patterns) {
    const target = p.anchored ? relPath : relPath.split(path.sep).pop() + '$MATCHALL$' + relPath;
    if (p.regex.test(relPath) || (!p.anchored && p.regex.test(path.basename(relPath)))) {
      ignored = !p.negated;
    }
  }
  return ignored;
}

/**
 * Walk the project and return a list of absolute file paths matching the
 * configured extensions, skipping ignored directories / gitignored paths.
 */
function scanProject(rootDir, config, { onEnterDir } = {}) {
  const results = [];
  const ignoreDirs = new Set(config.ignoreDirs || []);
  const extensions = new Set(config.extensions || []);
  const gitignorePatterns = config.respectGitignore ? loadGitignore(rootDir) : [];
  const maxBytes = (config.maxFileSizeKb || 2000) * 1024;

  function walk(dir) {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    if (onEnterDir) onEnterDir(dir);

    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      const rel = path.relative(rootDir, full);

      if (entry.isDirectory()) {
        if (ignoreDirs.has(entry.name)) continue;
        if (entry.name.startsWith('.') && entry.name !== '.') {
          // allow .storybook etc. through, but skip typical hidden/system dirs
          if (['.git', '.next', '.vercel', '.turbo', '.cache'].includes(entry.name)) continue;
        }
        if (config.respectGitignore && isGitignored(rel, gitignorePatterns)) continue;
        walk(full);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name);
        if (!extensions.has(ext)) continue;
        if (config.respectGitignore && isGitignored(rel, gitignorePatterns)) continue;
        try {
          const stat = fs.statSync(full);
          if (stat.size > maxBytes) continue; // safety: skip abnormally huge files
        } catch {
          continue;
        }
        results.push(full);
      }
    }
  }

  walk(rootDir);
  return results;
}

module.exports = { scanProject, loadGitignore, isGitignored };
