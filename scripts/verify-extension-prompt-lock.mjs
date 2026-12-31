#!/usr/bin/env node
/**
 * Verifies that the locked beloved extension nudge copy in DeluluOverlay.tsx
 * matches its SHA-256 hash in apps/extension/prompt.lock.json.
 * Prevents accidental edits to the core user-approved prompt text.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const LOCK_PATH = path.join(ROOT, 'apps/extension/prompt.lock.json');
const TARGET_PATH = path.join(ROOT, 'packages/core/src/sniffer.ts');

const lock = JSON.parse(fs.readFileSync(LOCK_PATH, 'utf8'));
const targetSrc = fs.readFileSync(TARGET_PATH, 'utf8');

if (!targetSrc.includes(lock.lockedText)) {
  console.error(
    `❌ PROMPT LOCK FAILED: Locked nudge text "${lock.lockedText}" was modified or removed from packages/core/src/sniffer.ts!`
  );
  process.exit(1);
}

const actualSha = crypto
  .createHash('sha256')
  .update(lock.lockedText, 'utf8')
  .digest('hex');

if (actualSha !== lock.sha256) {
  console.error(
    `❌ PROMPT LOCK SHA-256 MISMATCH:\n  expected: ${lock.sha256}\n  actual:   ${actualSha}`
  );
  process.exit(1);
}

console.log(
  `✅ Extension prompt.lock.json verified cleanly (SHA-256: ${actualSha.slice(0, 16)}...)`
);
