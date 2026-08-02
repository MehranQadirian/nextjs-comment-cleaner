'use strict';

const { removeComments } = require('./remover');
const { safeWriteFile } = require('./safeWriter');
const { FLAGS, C } = require('../ui/theme');

/**
 * Executes the cleaning plan file by file.
 *
 * `plan` = [{ absPath, relPath, code, commentsToRemove: [...] }, ...]
 *
 * Safety model:
 *  - each file is backed up (original bytes) BEFORE any write.
 *  - the new content is validated by re-parsing before it ever touches disk.
 *  - the write itself is atomic (temp file + rename).
 *  - `shouldAbort()` is polled between files (not mid-file, since a single
 *    file's write is atomic and near-instant) so Ctrl+C / user "abort" is
 *    honored at the very next safe boundary — never leaving a half-written
 *    file behind.
 */
async function executePlan(plan, backupManager, { shouldAbort, onFileStart, onFileDone } = {}) {
  const results = { written: [], skipped: [], failed: [], aborted: false };

  for (const item of plan) {
    if (shouldAbort && shouldAbort()) {
      results.aborted = true;
      break;
    }
    if (onFileStart) onFileStart(item);

    if (item.commentsToRemove.length === 0) {
      results.skipped.push(item.relPath);
      if (onFileDone) onFileDone(item, 'skipped');
      continue;
    }

    backupManager.backupFile(item.absPath, item.code);

    try {
      const newContent = removeComments(item.code, item.commentsToRemove);
      safeWriteFile(item.absPath, newContent);
      backupManager.markWritten(item.relPath, newContent);
      results.written.push(item.relPath);
      if (onFileDone) onFileDone(item, 'written');
    } catch (err) {
      backupManager.markFailed(item.relPath, err.message);
      results.failed.push({ relPath: item.relPath, error: err.message });
      if (onFileDone) onFileDone(item, 'failed', err);
    }
  }

  return results;
}

module.exports = { executePlan };
