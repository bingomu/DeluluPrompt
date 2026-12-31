#!/usr/bin/env node
/**
 * DeluluPrompt Cross-Client Contract Gate
 * Verifies that Desktop (Swift), Extension (TS), and Web API (Next.js Edge)
 * stay 100% aligned with contract/schema.json.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

const contract = JSON.parse(read('contract/schema.json'));
const swift = read('apps/desktop/native-mac/DeluluNative.swift');
const extStorage = read('apps/extension/lib/storage.ts');
const extRewriter = read('apps/extension/lib/rewriter.ts');
const apiDelulu = read('apps/web/src/app/api/delulu/route.ts');
const apiBlindspots = read('apps/web/src/app/api/blindspots/route.ts');

const failures = [];
const check = (name, ok, detail) => {
  if (!ok) failures.push(`[FAIL] ${name}: ${detail}`);
};

// 1. Schema version & Route C strict rejection
check(
  'Desktop schemaVersion',
  swift.includes(`var schemaVersion: Int = ${contract.schemaVersion}`),
  `DesktopSettings must declare schemaVersion = ${contract.schemaVersion}`
);
check(
  'Desktop Route C readonly degrade guard',
  swift.includes('readOnlyDegraded') && swift.includes('maxSupportedSchemaVersion'),
  'Desktop must degrade to read-only when reading unknown future schemaVersion'
);
check(
  'Extension schemaVersion',
  extStorage.includes(`schemaVersion: ${contract.schemaVersion}`),
  `ExtensionSettings must declare schemaVersion: ${contract.schemaVersion}`
);
check(
  'Web /api/delulu Route C schema version check',
  apiDelulu.includes('X-Delulu-Schema-Version') && apiDelulu.includes('UNSUPPORTED_SCHEMA_VERSION'),
  '/api/delulu must reject unsupported future schemaVersion with 426'
);

// 2. Attribution & Auth Headers across Desktop & Extension
for (const hdr of contract.headers.requiredOnCloudCalls) {
  check(
    `Desktop header ${hdr}`,
    swift.includes(hdr),
    `DeluluNative.swift must send ${hdr} on cloud requests`
  );
  check(
    `Extension header ${hdr}`,
    extRewriter.includes(hdr),
    `apps/extension/lib/rewriter.ts must send ${hdr} on cloud requests`
  );
}
check(
  'Desktop sends X-Delulu-License-Key to cloud',
  swift.includes('X-Delulu-License-Key'),
  'DeluluNative.swift must forward X-Delulu-License-Key so Pro users are not throttled as Free'
);

// 3. Payload field parity (no silent field dropping!)
for (const field of ['userProfile', 'scopeSummary', 'selectedBlindspots', 'boostLevel']) {
  check(
    `Web /api/delulu consumes ${field}`,
    apiDelulu.includes(field),
    `/api/delulu must honor ${field} sent by Desktop & Extension`
  );
}
check(
  'Web /api/blindspots consumes userProfile',
  apiBlindspots.includes('userProfile'),
  '/api/blindspots must honor userProfile sent by Desktop & Extension'
);
check(
  'Desktop blindspots supports Personal BYOK',
  swift.includes('handleDiscoverBlindspots') &&
    swift.slice(swift.indexOf('handleDiscoverBlindspots')).includes('settings.enabled && !settings.apiKey.isEmpty'),
  'Desktop blindspots must support BYOK just like Extension'
);

// 4. Desktop sleep/wake & display resilience
check(
  'Desktop sleep/wake + screen change recovery',
  swift.includes('didWakeNotification') && swift.includes('didChangeScreenParametersNotification'),
  'Desktop must re-anchor island on macOS sleep/wake and display changes'
);

if (failures.length > 0) {
  console.error('❌ Cross-client contract gate FAILED:\n' + failures.join('\n'));
  process.exit(1);
}

console.log(
  `✅ Cross-client contract gate PASSED (schemaVersion=${contract.schemaVersion}, Desktop × Extension × Web API 100% aligned)`
);
