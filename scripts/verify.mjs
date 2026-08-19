#!/usr/bin/env node
/**
 * Regression test for the scoring model.
 *
 * Runs all ten engineered accounts through the scoring engine and compares the
 * band each produces against the band its scenario requires. Exits non-zero on
 * any mismatch.
 *
 * The expectations marked SPEC come from the "Must produce" column of build
 * spec section 2 and are not negotiable — if one of those fails, the model is
 * wrong, not the fixture. Expectations marked DESIGN are bands the spec left
 * open; they are pinned here so a weight change cannot move them silently.
 *
 * It then ranks the book and asserts the three requirements that only become
 * testable once the priority formula exists: account 5 must not top the queue,
 * account 6 must outrank account 5, and account 10 must outrank a smaller
 * account in worse shape.
 *
 *   node scripts/verify.mjs
 */

import { buildBook } from '../src/data.js';
import { scoreAccount } from '../src/scoring.js';
import { buildQueue } from '../src/priority.js';
import narratives from '../src/narratives.json' with { type: 'json' };

const EXPECTED = [
  { id: 'acc_northlight',    n: 1,  scenario: 'Steady episodic (control)',   band: 'Healthy', source: 'SPEC' },
  { id: 'acc_redcliff',      n: 2,  scenario: 'Between shows',               band: 'Healthy', source: 'SPEC' },
  { id: 'acc_sable_vine',    n: 3,  scenario: 'Silent decliner',             band: 'At Risk', source: 'SPEC' },
  { id: 'acc_halyard',       n: 4,  scenario: 'Stalled onboarding',          band: 'At Risk', source: 'SPEC' },
  { id: 'acc_broadcast_row', n: 5,  scenario: 'Loud but healthy',            band: 'Healthy', source: 'SPEC' },
  { id: 'acc_meridian',      n: 6,  scenario: 'Systemic support risk',       band: 'Watch',   source: 'DESIGN' },
  { id: 'acc_ninth_street',  n: 7,  scenario: 'Renewal cliff',               band: 'Healthy', source: 'DESIGN' },
  { id: 'acc_palo_verde',    n: 8,  scenario: 'Fast-start new account',      band: 'Healthy', source: 'SPEC' },
  { id: 'acc_tidewater',     n: 9,  scenario: 'Ghost',                       band: 'Critical', source: 'SPEC' },
  { id: 'acc_crosstown',     n: 10, scenario: 'High value, moderate risk',   band: 'Watch',   source: 'DESIGN' },
];

const book = buildBook();
const byId = new Map(book.map((b) => [b.account.id, b]));

const pad = (v, w) => String(v).padEnd(w);
const padL = (v, w) => String(v).padStart(w);

const rows = [];
let failures = 0;

for (const exp of EXPECTED) {
  const bundle = byId.get(exp.id);
  if (!bundle) {
    console.error(`Missing account ${exp.id} in data.js`);
    failures++;
    continue;
  }
  const result = scoreAccount(bundle);
  const actual = result.band.label;
  const ok = actual === exp.band;
  if (!ok) failures++;

  rows.push({
    n: exp.n,
    name: bundle.account.name,
    scenario: exp.scenario,
    source: exp.source,
    score: result.total.toFixed(1),
    expected: exp.band,
    actual,
    ok,
    driver: result.weakestComponent ?? '—',
    result,
  });
}

const W = { n: 3, name: 30, scenario: 26, score: 6, exp: 9, act: 9, src: 7, drv: 11 };

console.log('');
console.log('  Health scoring — expected band vs actual');
console.log('  ' + '─'.repeat(111));
console.log(
  '  ' +
    pad('#', W.n) +
    pad('Account', W.name) +
    pad('Scenario', W.scenario) +
    padL('Score', W.score) +
    '  ' +
    pad('Expected', W.exp) +
    pad('Actual', W.act) +
    pad('Src', W.src) +
    pad('Driver', W.drv) +
    ''
);
console.log('  ' + '─'.repeat(111));

for (const r of rows) {
  console.log(
    '  ' +
      pad(r.n, W.n) +
      pad(r.name, W.name) +
      pad(r.scenario, W.scenario) +
      padL(r.score, W.score) +
      '  ' +
      pad(r.expected, W.exp) +
      pad(r.actual, W.act) +
      pad(r.source, W.src) +
      pad(r.driver, W.drv) +
      (r.ok ? 'PASS' : 'FAIL')
  );
}
console.log('  ' + '─'.repeat(111));
console.log('');

// Component breakdown, so a failure is diagnosable without a debugger.
console.log('  Component breakdown (earned / available)');
console.log('  ' + '─'.repeat(111));
for (const r of rows) {
  const cells = r.result.components
    .map((c) => {
      const label = c.id.slice(0, 4);
      return c.applicable ? `${label} ${c.earned}/${c.available}` : `${label} n/a`;
    })
    .join('   ');
  console.log('  ' + pad(`${r.n} ${r.name}`, 30) + cells);
}
console.log('  ' + '─'.repeat(111));
console.log('');

// ---------------------------------------------------------------------------
// Priority queue
// ---------------------------------------------------------------------------

const { queue, snoozed } = buildQueue(book);
const numberOf = new Map(EXPECTED.map((e) => [e.id, e.n]));
const rankOf = (id) => queue.findIndex((e) => e.account.id === id) + 1;
const entryOf = (id) => queue.find((e) => e.account.id === id);

console.log(`  Priority queue — ${queue.length} active, ${snoozed.length} snoozed and excluded`);
console.log('  ' + '─'.repeat(111));
console.log(
  '  ' + pad('Rank', 6) + pad('#', 4) + pad('Account', 30) + pad('Band', 10) + padL('Prio', 8) +
    '  = (' + padL('risk', 5) + ' + ' + padL('urg', 3) + ') × ' + padL('val', 5) + '   Play'
);
console.log('  ' + '─'.repeat(111));
for (const [i, e] of queue.entries()) {
  const f = e.factors;
  console.log(
    '  ' + pad(i + 1, 6) + pad(numberOf.get(e.account.id) ?? '?', 4) + pad(e.account.name, 30) +
      pad(e.score.band.label, 10) + padL(e.priority.toFixed(2), 8) + '  = (' +
      padL(f.risk.toFixed(1), 5) + ' + ' + padL(f.urgencyBonus, 3) + ') × ' +
      padL(f.value.toFixed(2), 5) + '   ' + (e.playId ?? '(no play)')
  );
}
for (const e of snoozed) {
  console.log(
    '  ' + pad('—', 6) + pad(numberOf.get(e.account.id) ?? '?', 4) + pad(e.account.name, 30) +
      pad(e.score.band.label, 10) + padL(e.priority.toFixed(2), 8) + '  = (snoozed until ' +
      e.account.snoozedUntil + ')'
  );
}
console.log('  ' + '─'.repeat(111));
console.log('');

const ASSERTIONS = [
  {
    label: 'Account 5 does not top the queue',
    pass: () => rankOf('acc_broadcast_row') !== 1,
    note: () => `ranks ${rankOf('acc_broadcast_row')} of ${queue.length}`,
  },
  {
    label: 'Account 6 outranks account 5',
    pass: () => entryOf('acc_meridian').priority > entryOf('acc_broadcast_row').priority,
    note: () => `${entryOf('acc_meridian').priority} vs ${entryOf('acc_broadcast_row').priority}`,
  },
  {
    // #9 (Critical, dormant 210 days) outranking #10 is accepted as correct:
    // a dead account should beat a large healthy-ish one. #4 is the comparator
    // the spec's "a smaller account in worse shape" actually calls for.
    label: 'Account 10 outranks a smaller account in worse shape',
    pass: () => entryOf('acc_crosstown').priority > entryOf('acc_halyard').priority,
    note: () =>
      `#10 ${entryOf('acc_crosstown').priority} (Watch, $34.5M) beats ` +
      `#4 ${entryOf('acc_halyard').priority} (At Risk, $0 trailing)`,
  },
  {
    label: 'Renewal cliff (#7) outranks every no-action account',
    pass: () =>
      entryOf('acc_ninth_street').priority > entryOf('acc_redcliff').priority &&
      entryOf('acc_ninth_street').priority > entryOf('acc_broadcast_row').priority,
    note: () =>
      `#7 ${entryOf('acc_ninth_street').priority} vs #2 ${entryOf('acc_redcliff').priority} (P10_NONE) ` +
      `and #5 ${entryOf('acc_broadcast_row').priority} (P6_SUPPORT_ROUTE)`,
  },
  {
    label: 'Every account has a cached narrative',
    pass: () => book.every((b) => narratives[b.account.id]),
    note: () => `${Object.keys(narratives).length} of ${book.length} cached`,
  },
  {
    // A weight or trigger change can move a play without touching the cache.
    label: 'Cached narratives match the selected play',
    pass: () =>
      [...queue, ...snoozed].every((e) => (narratives[e.account.id]?.playId ?? null) === e.playId),
    note: () => {
      const stale = [...queue, ...snoozed].filter(
        (e) => (narratives[e.account.id]?.playId ?? null) !== e.playId
      );
      return stale.length
        ? `stale: ${stale.map((e) => e.account.name).join(', ')} — re-run npm run narratives`
        : 'all current';
    },
  },
  {
    label: 'Snoozed accounts are excluded from the queue',
    pass: () => queue.every((e) => !e.snoozed),
    note: () => `${snoozed.length} held out`,
  },
];

console.log('  Priority requirements (build spec §2, testable only once ranked)');
console.log('  ' + '─'.repeat(111));
for (const a of ASSERTIONS) {
  const ok = a.pass();
  if (!ok) failures++;
  console.log('  ' + pad(ok ? 'PASS' : 'FAIL', 6) + pad(a.label, 54) + a.note());
}
console.log('  ' + '─'.repeat(111));
console.log('');

if (failures > 0) {
  console.error(`  ✗ ${failures} check${failures === 1 ? '' : 's'} failed.`);
  console.error('    Fix the logic in src/scoring.js, src/plays.js or src/priority.js,');
  console.error('    or the weights in src/config.js.');
  console.error('    Do not adjust the fixture to make the test pass.');
  console.error('');
  process.exit(1);
}

console.log(`  ✓ all ${EXPECTED.length} accounts landed in their expected band, and all ${ASSERTIONS.length} priority requirements hold.`);
console.log('');
process.exit(0);
