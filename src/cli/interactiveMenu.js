'use strict';

const path = require('path');
const { C, FLAGS } = require('../ui/theme');
const { printBanner, printBox } = require('../ui/banner');
const { quote } = require('../ui/quotes');
const { confirm, select, selectWithAbort, ask } = require('./prompts');
const { analyzeProject } = require('../core/analyzer');
const { executePlan } = require('../core/executor');
const { CATEGORY_LABELS } = require('../core/classifier');
const { BackupManager } = require('../core/backupManager');
const { getGitStatus } = require('../utils/gitCheck');

const REMOVABLE_CATEGORIES = ['standalone', 'inline', 'jsdoc', 'jsx', 'deadCode', 'todo'];

function snippet(code, comment, context = 1) {
  const lines = code.split('\n');
  const from = Math.max(0, comment.startLine - 1 - context);
  const to = Math.min(lines.length, comment.endLine + context);
  const out = [];
  for (let i = from; i < to; i++) {
    const marker = i + 1 >= comment.startLine && i + 1 <= comment.endLine ? C.brightRed + '›' + C.reset : ' ';
    out.push(`   ${marker} ${C.dim}${String(i + 1).padStart(4)}${C.reset} │ ${lines[i]}`);
  }
  return out.join('\n');
}

async function runGitSafetyCheck(projectRoot) {
  const status = getGitStatus(projectRoot);
  if (!status.isRepo) {
    console.log(`${FLAGS.WARNING} This folder is not a git repository. It is recommended to have a backup (git init + commit, or a copy of the project) before continuing.`);
    const proceed = await confirm('Continue anyway?', { defaultYes: false });
    if (!proceed) return false;
    return true;
  }
  console.log(`${FLAGS.GIT} Current branch: ${C.cyan}${status.branch}${C.reset}`);
  if (status.isDirty) {
    console.log(`${FLAGS.WARNING} ${status.dirtyFileCount} uncommitted file(s). Strong recommendation: commit or stash your current changes before cleaning comments, so you can easily review the result with git diff.`);
    const proceed = await confirm('Continue despite this warning?', { defaultYes: false });
    if (!proceed) return false;
  } else {
    console.log(`${FLAGS.INFO} working tree is clean — great, any change will be visible in git diff.`);
  }
  return true;
}

async function scanAndAnalyze(projectRoot, config) {
  console.log(`\n${FLAGS.SCANNING} ${quote('scanning')}`);
  let count = 0;
  const result = analyzeProject(projectRoot, config, {
    onProgress: () => {
      count++;
      if (count % 25 === 0) process.stdout.write(`\r${FLAGS.SCANNING} ${count} files scanned...`);
    },
  });
  process.stdout.write(`\r${' '.repeat(60)}\r`);
  console.log(`${FLAGS.FOUND} ${result.files.length} file(s) contain comments, out of all scanned files.`);
  if (result.errors.length) {
    console.log(`${FLAGS.WARNING} ${result.errors.length} file(s) skipped due to parse errors (left untouched):`);
    result.errors.slice(0, 5).forEach((e) => console.log(`   ${C.dim}- ${e.relPath}: ${e.message}${C.reset}`));
    if (result.errors.length > 5) console.log(`   ${C.dim}... and ${result.errors.length - 5} more${C.reset}`);
  }
  return result;
}

function printCategorySummary(totals) {
  console.log(`\n${C.bold}${C.underline}Summary of comments found, by category:${C.reset}`);
  const rows = Object.entries(totals).sort((a, b) => b[1] - a[1]);
  for (const [cat, count] of rows) {
    const label = CATEGORY_LABELS[cat] || cat;
    const tag = cat === 'protected' || cat === 'shebang' ? FLAGS.PROTECTED : FLAGS.CLASSIFIED;
    console.log(`  ${tag} ${label}: ${C.bold}${count}${C.reset}`);
  }
}

/** Category-based (semi-automatic) review — recommended default flow. */
async function categoryReviewFlow(analysis) {
  const chosen = new Set();
  console.log(
    `\n${C.dim}In this mode, you review and approve each category separately. Protected/shebang comments are never offered for removal.${C.reset}`
  );

  for (const cat of REMOVABLE_CATEGORIES) {
    const count = analysis.totals[cat] || 0;
    if (count === 0) continue;

    console.log(`\n${C.bold}${C.cyan}── ${CATEGORY_LABELS[cat]} (${count} item(s)) ──${C.reset}`);
    const sampleFile = analysis.files.find((f) => f.comments.some((c) => c.category === cat));
    if (sampleFile) {
      const sampleComment = sampleFile.comments.find((c) => c.category === cat);
      console.log(`${C.dim}Example from ${sampleFile.relPath}:${C.reset}`);
      console.log(snippet(sampleFile.code, sampleComment));
    }

    const choice = await selectWithAbort(`What should happen to this category?`, [
      'Remove all items in this category',
      'Keep all items in this category',
      'Review one by one (manual) for this category only',
    ]);
    if (choice === 'ABORT') return 'ABORT';
    if (choice === 0) chosen.add(cat);
    if (choice === 2) chosen.add(`manual:${cat}`);
  }
  return chosen;
}

/** Fully manual, one comment at a time, with live abort support. */
async function manualReviewFlow(analysis, filterCategory = null) {
  const decisions = new Map(); // key: `${relPath}#${id}` -> true(remove)/false(keep)
  outer: for (const file of analysis.files) {
    const targets = file.comments.filter(
      (c) => !c.protected && (!filterCategory || c.category === filterCategory)
    );
    if (targets.length === 0) continue;

    console.log(`\n${C.bold}${C.blue}▶ ${file.relPath}${C.reset} ${C.dim}(${targets.length} comment(s) to review)${C.reset}`);
    for (const c of targets) {
      console.log(`\n${C.dim}[${CATEGORY_LABELS[c.category]}]${C.reset}`);
      console.log(snippet(file.code, c));
      const choice = await selectWithAbort('Decision for this comment:', [
        'Remove it',
        'Keep it',
        'Remove all remaining in this file',
        'Keep all remaining in this file',
      ]);
      if (choice === 'ABORT') break outer;
      if (choice === 0) decisions.set(`${file.relPath}#${c.id}`, true);
      if (choice === 1) decisions.set(`${file.relPath}#${c.id}`, false);
      if (choice === 2) {
        for (const rest of targets) decisions.set(`${file.relPath}#${rest.id}`, true);
        break;
      }
      if (choice === 3) {
        for (const rest of targets) decisions.set(`${file.relPath}#${rest.id}`, false);
        break;
      }
    }
  }
  return decisions;
}

function buildPlanFromCategories(analysis, categoriesToRemove) {
  const plan = [];
  for (const file of analysis.files) {
    const commentsToRemove = file.comments.filter(
      (c) => !c.protected && categoriesToRemove.has(c.category)
    );
    plan.push({ ...file, commentsToRemove });
  }
  return plan;
}

function buildPlanFromDecisions(analysis, decisions) {
  const plan = [];
  for (const file of analysis.files) {
    const commentsToRemove = file.comments.filter(
      (c) => decisions.get(`${file.relPath}#${c.id}`) === true
    );
    plan.push({ ...file, commentsToRemove });
  }
  return plan;
}

async function previewPlan(plan) {
  const affected = plan.filter((f) => f.commentsToRemove.length > 0);
  const totalRemovals = affected.reduce((s, f) => s + f.commentsToRemove.length, 0);
  printBox(
    [
      `${C.bold}Final operation preview${C.reset}`,
      `Files affected: ${C.bold}${affected.length}${C.reset}`,
      `Comments to be removed: ${C.bold}${totalRemovals}${C.reset}`,
      `${C.dim}No file has been changed yet — this is only a preview.${C.reset}`,
    ],
    'brightMagenta'
  );
  if (affected.length > 0) {
    console.log(`\n${C.dim}A few sample affected files:${C.reset}`);
    affected.slice(0, 8).forEach((f) => console.log(`  - ${f.relPath} ${C.dim}(${f.commentsToRemove.length} items)${C.reset}`));
    if (affected.length > 8) console.log(`  ${C.dim}... and ${affected.length - 8} more file(s)${C.reset}`);
  }
  return { affected, totalRemovals };
}

async function runExecution(plan, backupManager) {
  console.log(`\n${FLAGS.BACKUP} ${quote('beforeWrite')}`);
  let aborted = false;
  const sigintHandler = () => {
    console.log(`\n${FLAGS.WARNING} Stop signal received — will stop safely after the current file finishes...`);
    aborted = true;
  };
  process.on('SIGINT', sigintHandler);

  const results = await executePlan(plan, backupManager, {
    shouldAbort: () => aborted,
    onFileStart: (item) => {
      if (item.commentsToRemove.length > 0) {
        process.stdout.write(`${FLAGS.WRITING} ${item.relPath} ${C.dim}(${item.commentsToRemove.length} items)${C.reset}`);
      }
    },
    onFileDone: (item, status) => {
      if (item.commentsToRemove.length === 0) return;
      if (status === 'written') console.log(`  ${FLAGS.DONE}`);
      else if (status === 'failed') console.log(`  ${FLAGS.ERROR} (restoring from backup is recommended)`);
    },
  });

  process.removeListener('SIGINT', sigintHandler);
  return results;
}

async function mainCleanFlow(projectRoot, config, options = {}) {
  printBanner();
  console.log(`${FLAGS.BOOT} ${quote('boot')}`);
  console.log(`${FLAGS.INFO} Project path: ${C.cyan}${projectRoot}${C.reset}\n`);

  const gitOk = await runGitSafetyCheck(projectRoot);
  if (!gitOk) {
    console.log(`${FLAGS.ABORTED} Operation cancelled by user. No files were changed.`);
    return;
  }

  const analysis = await scanAndAnalyze(projectRoot, config);
  if (analysis.files.length === 0) {
    console.log(`${FLAGS.INFO} No comments found to review. Nothing to do.`);
    return;
  }
  printCategorySummary(analysis.totals);

  const modeChoice = await select('Choose a cleaning method:', [
    'Review by category (recommended) — approve each comment type separately',
    'Fully manual — decide for each comment one by one',
    'Fully automatic — remove all non-critical categories (final confirmation required)',
    'Exit without changes',
  ]);

  if (modeChoice === 3) {
    console.log(`${FLAGS.ABORTED} Exiting without any changes.`);
    return;
  }

  let plan;

  if (modeChoice === 2) {
    const categories = new Set(REMOVABLE_CATEGORIES);
    plan = buildPlanFromCategories(analysis, categories);
  } else if (modeChoice === 0) {
    const chosen = await categoryReviewFlow(analysis);
    if (chosen === 'ABORT') {
      console.log(`\n${FLAGS.ABORTED} ${quote('abort')}`);
      return;
    }
    const autoCats = new Set([...chosen].filter((c) => !c.startsWith('manual:')));
    plan = buildPlanFromCategories(analysis, autoCats);

    const manualCats = [...chosen].filter((c) => c.startsWith('manual:')).map((c) => c.split(':')[1]);
    for (const cat of manualCats) {
      const decisions = await manualReviewFlow(analysis, cat);
      const manualPlan = buildPlanFromDecisions(analysis, decisions);
      for (let i = 0; i < plan.length; i++) {
        plan[i].commentsToRemove = [
          ...plan[i].commentsToRemove,
          ...manualPlan[i].commentsToRemove,
        ];
      }
    }
  } else {
    const decisions = await manualReviewFlow(analysis);
    plan = buildPlanFromDecisions(analysis, decisions);
  }

  const { affected, totalRemovals } = await previewPlan(plan);
  if (totalRemovals === 0) {
    console.log(`\n${FLAGS.INFO} No comments were selected for removal. No files were changed.`);
    return;
  }

  const finalOk = await confirm(
    `Are you sure? ${totalRemovals} comment(s) from ${affected.length} file(s) will be removed (a full backup is created before any change).`,
    { defaultYes: false }
  );
  if (!finalOk) {
    console.log(`${FLAGS.ABORTED} ${quote('abort')}`);
    return;
  }

  const backupManager = new BackupManager(projectRoot);
  const sessionId = backupManager.startSession({ totalRemovals, fileCount: affected.length });
  console.log(`${FLAGS.BACKUP} Backup session ID: ${C.cyan}${sessionId}${C.reset}`);

  const results = await runExecution(plan, backupManager);
  backupManager.finishSession(results.aborted ? 'aborted' : 'completed');

  console.log();
  if (results.aborted) {
    printBox(
      [
        `${C.bold}${C.yellow}Operation stopped midway${C.reset}`,
        `Files written so far: ${results.written.length}`,
        `${quote('abort')}`,
        `To fully revert: ${C.cyan}node bin/cleaner.js revert${C.reset}`,
      ],
      'yellow'
    );
  } else {
    printBox(
      [
        `${C.bold}${C.green}${FLAGS.DONE.replace(/\x1b\[[0-9;]*m/g, '')}${C.reset}`,
        `Success: ${results.written.length}   Failed: ${results.failed.length}   Unchanged: ${results.skipped.length}`,
        `${quote('success')}`,
        `To revert this session: ${C.cyan}node bin/cleaner.js revert${C.reset}`,
      ],
      'green'
    );
  }
  if (results.failed.length) {
    console.log(`\n${FLAGS.ERROR} Failed files (left unchanged, backup preserved):`);
    results.failed.forEach((f) => console.log(`  - ${f.relPath}: ${C.dim}${f.error}${C.reset}`));
  }
}

module.exports = { mainCleanFlow, snippet };
