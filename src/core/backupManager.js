'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const BACKUP_ROOT_NAME = '.comment-cleaner-backups';

function sha256(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

class BackupManager {
  constructor(projectRoot) {
    this.projectRoot = projectRoot;
    this.backupRoot = path.join(projectRoot, BACKUP_ROOT_NAME);
    this.sessionId = null;
    this.sessionDir = null;
    this.manifest = null;
  }

  ensureRoot() {
    if (!fs.existsSync(this.backupRoot)) {
      fs.mkdirSync(this.backupRoot, { recursive: true });
      // Make sure nobody accidentally commits gigabytes of backups.
      const gitignore = path.join(this.backupRoot, '.gitignore');
      if (!fs.existsSync(gitignore)) fs.writeFileSync(gitignore, '*\n');
    }
  }

  startSession(meta = {}) {
    this.ensureRoot();
    const now = new Date();
    this.sessionId = now.toISOString().replace(/[:.]/g, '-');
    this.sessionDir = path.join(this.backupRoot, this.sessionId);
    fs.mkdirSync(this.sessionDir, { recursive: true });
    this.manifest = {
      sessionId: this.sessionId,
      startedAt: now.toISOString(),
      finishedAt: null,
      status: 'in-progress',
      meta,
      files: [],
    };
    this._writeManifest();
    return this.sessionId;
  }

  /** Back up one file's ORIGINAL content before we ever touch it. */
  backupFile(absPath, originalContent) {
    const relPath = path.relative(this.projectRoot, absPath);
    const backupPath = path.join(this.sessionDir, relPath);
    fs.mkdirSync(path.dirname(backupPath), { recursive: true });
    fs.writeFileSync(backupPath, originalContent, 'utf8');

    const entry = {
      relPath,
      backupPath: path.relative(this.projectRoot, backupPath),
      originalHash: sha256(originalContent),
      newHash: null,
      status: 'backed-up',
    };
    this.manifest.files.push(entry);
    this._writeManifest();
    return entry;
  }

  markWritten(relPath, newContent) {
    const entry = this.manifest.files.find((f) => f.relPath === relPath);
    if (entry) {
      entry.newHash = sha256(newContent);
      entry.status = 'written';
      this._writeManifest();
    }
  }

  markFailed(relPath, errorMessage) {
    const entry = this.manifest.files.find((f) => f.relPath === relPath);
    if (entry) {
      entry.status = 'failed';
      entry.error = errorMessage;
      this._writeManifest();
    }
  }

  finishSession(status = 'completed') {
    this.manifest.finishedAt = new Date().toISOString();
    this.manifest.status = status;
    this._writeManifest();
  }

  _writeManifest() {
    fs.writeFileSync(
      path.join(this.sessionDir, 'manifest.json'),
      JSON.stringify(this.manifest, null, 2),
      'utf8'
    );
  }

  listSessions() {
    this.ensureRoot();
    return fs
      .readdirSync(this.backupRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => {
        const manifestPath = path.join(this.backupRoot, d.name, 'manifest.json');
        if (!fs.existsSync(manifestPath)) return null;
        try {
          return JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        } catch {
          return null;
        }
      })
      .filter(Boolean)
      .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));
  }

  /**
   * Revert a session. Returns { restored, skippedModifiedAfter, missing }.
   * Files that were modified again *after* the cleaning session (hash of
   * current file no longer matches the "newHash" we recorded) are SKIPPED
   * by default to avoid silently destroying newer work — the caller must
   * pass force:true to override per-file.
   */
  revertSession(sessionId, { force = false } = {}) {
    const sessionDir = path.join(this.backupRoot, sessionId);
    const manifestPath = path.join(sessionDir, 'manifest.json');
    if (!fs.existsSync(manifestPath)) {
      throw new Error(`Session not found: ${sessionId}`);
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

    const restored = [];
    const skippedModifiedAfter = [];
    const missing = [];

    for (const entry of manifest.files) {
      if (entry.status !== 'written') continue; // nothing changed, nothing to revert
      const absTarget = path.join(this.projectRoot, entry.relPath);
      const absBackup = path.join(this.projectRoot, entry.backupPath);

      if (!fs.existsSync(absBackup)) {
        missing.push(entry.relPath);
        continue;
      }

      if (fs.existsSync(absTarget) && !force) {
        const currentHash = sha256(fs.readFileSync(absTarget, 'utf8'));
        if (currentHash !== entry.newHash) {
          skippedModifiedAfter.push(entry.relPath);
          continue;
        }
      }

      const originalContent = fs.readFileSync(absBackup, 'utf8');
      fs.mkdirSync(path.dirname(absTarget), { recursive: true });
      fs.writeFileSync(absTarget, originalContent, 'utf8');
      restored.push(entry.relPath);
    }

    return { restored, skippedModifiedAfter, missing };
  }
}

module.exports = { BackupManager, BACKUP_ROOT_NAME };
