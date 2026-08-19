#!/usr/bin/env node
/**
 * Generates the cached AI narrative for every account and writes
 * src/narratives.json, which is committed so the app demos with no API key.
 *
 * The model receives the computed score, the signals behind it, the play
 * library, and the playId the rules engine already selected. It calculates
 * nothing and it does not choose the play — it converts structured signals
 * into a situation read and drafts the message for the play's channel.
 *
 *   ANTHROPIC_API_KEY=sk-... node scripts/generate-narratives.mjs
 *   ANTHROPIC_API_KEY=sk-... node scripts/generate-narratives.mjs acc_halyard
 */

import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import Anthropic from '@anthropic-ai/sdk';

import { buildBook } from '../src/data.js';
import { buildQueue } from '../src/priority.js';
import { ai } from '../src/config.js';
import { buildUserMessage, parseNarrative, NARRATIVE_MODEL, MAX_TOKENS } from '../src/narrative.js';

// The one place the model string is set. Change it here and nowhere else.
const MODEL = NARRATIVE_MODEL; // 'claude-sonnet-5'

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../src/narratives.json');

const apiKey = process.env.ANTHROPIC_API_KEY;
if (!apiKey) {
  console.error('ANTHROPIC_API_KEY is not set.');
  console.error('The app reads the committed cache at src/narratives.json, so it still demos without one.');
  console.error('Set the key and re-run to refresh the cache:');
  console.error('  ANTHROPIC_API_KEY=sk-... npm run narratives');
  process.exit(1);
}

const client = new Anthropic({ apiKey });
const only = process.argv.slice(2);

const { all } = buildQueue(buildBook());
const targets = only.length ? all.filter((e) => only.includes(e.account.id)) : all;

if (!targets.length) {
  console.error(`No accounts matched ${only.join(', ')}`);
  process.exit(1);
}

const cache = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};

console.log(`\nmodel: ${MODEL}`);
console.log(`generating ${targets.length} narrative${targets.length === 1 ? '' : 's'}\n`);

let failures = 0;
let written = 0;

for (const entry of targets) {
  const label = entry.account.name.padEnd(30);
  try {
    const res = await client.messages.create({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      system: ai.systemPrompt,
      messages: [{ role: 'user', content: buildUserMessage(entry) }],
    });

    const text = res.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
    const narrative = parseNarrative(text);

    // The rules engine owns play selection. If the model returned a different
    // playId, that is a prompt failure worth seeing, not something to paper over.
    if (narrative.playId && narrative.playId !== entry.playId) {
      console.warn(`  ${label} WARN  model returned ${narrative.playId}, engine selected ${entry.playId}`);
    }
    narrative.playId = entry.playId;
    narrative.generatedWith = MODEL;

    cache[entry.account.id] = narrative;
    written++;
    console.log(`  ${label} ok    ${entry.playId ?? '(no play)'}`);
  } catch (err) {
    failures++;
    console.error(`  ${label} FAIL  ${err.message ?? err}`);
  }
}

// Don't touch the committed cache if nothing succeeded — a bad key should be a
// no-op, not a rewrite.
if (written > 0) {
  writeFileSync(OUT, JSON.stringify(cache, null, 2) + '\n');
  console.log(`\nwrote ${written} narrative${written === 1 ? '' : 's'} to ${OUT}`);
} else {
  console.log(`\nno narratives generated; ${OUT} left untouched`);
}

if (failures) {
  console.error(`${failures} account${failures === 1 ? '' : 's'} failed; existing cache entries kept.`);
  process.exit(1);
}
