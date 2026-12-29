#!/usr/bin/env node
/**
 * DeluluPrompt Prompt Vault Quality Gate
 * Validates all modular JSON packs under apps/web/src/data/prompts/*.json
 * Checks: unique IDs, required fields, non-empty prompts, valid artifact kinds.
 */

import fs from 'node:fs';
import path from 'node:path';

const PROMPTS_DIR = path.join(process.cwd(), 'apps/web/src/data/prompts');
const VALID_ARTIFACTS = new Set([
  'skill-md',
  'design-artboard',
  'copy-note',
  'terminal-diff',
  'bot-chat',
  'metric-pivot',
]);

const files = fs
  .readdirSync(PROMPTS_DIR)
  .filter((f) => f.endsWith('.json'))
  .sort();

const seenIds = new Set();
let total = 0;
let freeCount = 0;
let proCount = 0;
let errors = 0;

for (const file of files) {
  const full = path.join(PROMPTS_DIR, file);
  const list = JSON.parse(fs.readFileSync(full, 'utf8'));
  if (!Array.isArray(list)) {
    console.error(`FAIL ${file}: root must be an array`);
    errors++;
    continue;
  }
  for (const item of list) {
    total++;
    if (item.tier === 'free') freeCount++;
    else if (item.tier === 'pro') proCount++;
    else {
      console.error(`FAIL ${file} [${item.id}]: invalid tier "${item.tier}"`);
      errors++;
    }

    if (!item.id || seenIds.has(item.id)) {
      console.error(`FAIL ${file}: missing or duplicate id "${item.id}"`);
      errors++;
    }
    seenIds.add(item.id);

    for (const field of ['title', 'oneLiner', 'fullPrompt', 'category']) {
      if (!item[field] || String(item[field]).trim().length < 2) {
        console.error(`FAIL ${file} [${item.id}]: missing field "${field}"`);
        errors++;
      }
    }
    if (!item.artifact || !VALID_ARTIFACTS.has(item.artifact.kind)) {
      console.error(
        `FAIL ${file} [${item.id}]: invalid artifact kind "${item.artifact?.kind}"`
      );
      errors++;
    }
  }
  console.log(`  PASS  ${file.padEnd(16)} (${list.length} templates)`);
}

console.log(
  `\nTotal: ${total} templates (Free: ${freeCount}, Pro: ${proCount})`
);
if (errors > 0) {
  console.error(`❌ Prompt Vault check failed with ${errors} error(s).`);
  process.exit(1);
}
console.log('✅ Prompt Vault JSON packs verified cleanly.');
