'use strict';

const fs = require('fs');
const path = require('path');
const { parseFile } = require('./commentParser');

/**
 * Writes new content to disk ONLY if:
 *   1) it still parses successfully with the same parser we used to
 *      read it (catches any accidental syntax corruption), and
 *   2) the write itself is atomic (write to a temp file in the same
 *      directory, then rename — rename is atomic on the same filesystem,
 *      so a crash/interrupt mid-write can never leave a half-written,
 *      corrupted file behind).
 *
 * Throws on any failure; caller is expected to treat that file as
 * "not modified" and move on / report it.
 */
function safeWriteFile(absPath, newContent) {
  // 1) Verify the result is still syntactically valid.
  parseFile(absPath, newContent); // throws SyntaxError on invalid code

  // 2) Atomic write.
  const dir = path.dirname(absPath);
  const tmpPath = path.join(
    dir,
    `.${path.basename(absPath)}.tmp-${process.pid}-${Date.now()}`
  );
  fs.writeFileSync(tmpPath, newContent, 'utf8');
  fs.renameSync(tmpPath, absPath);
}

module.exports = { safeWriteFile };
