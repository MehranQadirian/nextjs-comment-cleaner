'use strict';

const { execSync } = require('child_process');

function safeExec(cmd, cwd) {
  try {
    return execSync(cmd, { cwd, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return null;
  }
}

function getGitStatus(projectRoot) {
  const isRepo = safeExec('git rev-parse --is-inside-work-tree', projectRoot) === 'true';
  if (!isRepo) return { isRepo: false };

  const branch = safeExec('git rev-parse --abbrev-ref HEAD', projectRoot);
  const dirtyOutput = safeExec('git status --porcelain', projectRoot);
  const isDirty = !!(dirtyOutput && dirtyOutput.length > 0);
  const dirtyFileCount = isDirty ? dirtyOutput.split('\n').filter(Boolean).length : 0;

  return { isRepo: true, branch, isDirty, dirtyFileCount };
}

module.exports = { getGitStatus };
