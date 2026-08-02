'use strict';

function computeLineStarts(code) {
  const starts = [0];
  for (let i = 0; i < code.length; i++) {
    if (code[i] === '\n') starts.push(i + 1);
  }
  return starts;
}

function lineEndOf(code, offset) {
  const idx = code.indexOf('\n', offset);
  return idx === -1 ? code.length : idx;
}

/**
 * Try to widen a comment's range to include its JSX `{ }` wrapper,
 * e.g.  {/* hello *\/}  ->  removes the braces too, not just the comment.
 * Returns the same range if no wrapper is found.
 */
function widenForJsxWrapper(code, start, end) {
  let s = start;
  while (s > 0 && /\s/.test(code[s - 1])) s--;
  const hasOpenBrace = code[s - 1] === '{';

  let e = end;
  while (e < code.length && /\s/.test(code[e])) e++;
  const hasCloseBrace = code[e] === '}';

  if (hasOpenBrace && hasCloseBrace) {
    return { start: s - 1, end: e + 1 };
  }
  return { start, end };
}

/**
 * Given the full source and a list of comments-to-remove (already
 * classified/decided), compute the final deletion ranges, accounting for:
 *  - whole standalone lines (comment is the only thing on its line(s))
 *  - trailing same-line comments (only trim from end of code to EOL)
 *  - JSX {/* *\/} wrappers
 */
function computeRemovalRanges(code, commentsToRemove) {
  const lineStarts = computeLineStarts(code);
  const ranges = [];

  for (const c of commentsToRemove) {
    let start = c.start;
    let end = c.end;

    if (c.looksLikeJsxComment) {
      const widened = widenForJsxWrapper(code, start, end);
      start = widened.start;
      end = widened.end;
    }

    // Find the line containing `start`.
    let lineIdx = c.startLine - 1;
    // In case widening pushed us onto a different logical line start, reconfirm:
    while (lineIdx > 0 && lineStarts[lineIdx] > start) lineIdx--;
    const lineStart = lineStarts[lineIdx];
    const lineEnd = lineEndOf(code, end);

    const before = code.slice(lineStart, start);
    const after = code.slice(end, lineEnd);

    if (before.trim() === '' && after.trim() === '') {
      // Entire line(s) are just this comment -> remove the whole line,
      // including its trailing newline so we don't leave a blank gap.
      const nextLineStart = lineEnd < code.length ? lineEnd + 1 : code.length;
      ranges.push({ start: lineStart, end: nextLineStart });
    } else {
      // Trim back over any pure whitespace immediately preceding the
      // comment on this line (so we don't leave "foo();    " dangling),
      // but leave everything else on the line untouched.
      let trimmedStart = start;
      while (trimmedStart > lineStart && /[ \t]/.test(code[trimmedStart - 1])) {
        trimmedStart--;
      }
      ranges.push({ start: trimmedStart, end });
    }
  }

  // Merge/sort ranges so overlapping/adjacent deletions don't corrupt output.
  ranges.sort((a, b) => a.start - b.start);
  const merged = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r.start <= last.end) {
      last.end = Math.max(last.end, r.end);
    } else {
      merged.push({ ...r });
    }
  }
  return merged;
}

/** Apply the computed ranges to produce the final, cleaned source. */
function applyRemovals(code, ranges) {
  if (ranges.length === 0) return code;
  let result = '';
  let cursor = 0;
  for (const r of ranges) {
    result += code.slice(cursor, r.start);
    cursor = r.end;
  }
  result += code.slice(cursor);
  return result;
}

function removeComments(code, commentsToRemove) {
  const ranges = computeRemovalRanges(code, commentsToRemove);
  return applyRemovals(code, ranges);
}

module.exports = { removeComments, computeRemovalRanges, applyRemovals };
