/**
 * The payload handed to the LLM, and the client used to fetch a fresh one.
 *
 * Built in one place so the offline generator (scripts/generate-narratives.mjs)
 * and the in-app regenerate button send byte-identical requests. The model
 * receives the computed score and the signals behind it — it calculates
 * nothing and it does not choose the play.
 */

import { ai, plays as library, playEvaluationOrder } from './config.js';

export const NARRATIVE_MODEL = 'claude-sonnet-5';
export const MAX_TOKENS = 1024;

/** The play table as the model sees it — id, trigger, action, channel. */
function playLibraryForPrompt() {
  return playEvaluationOrder.map((id) => {
    const p = library[id];
    return { id: p.id, trigger: p.triggerLabel, route: p.route, action: p.action, channel: p.channel };
  });
}

/** Structured signals for one ranked account. No prose, no computation. */
export function buildNarrativePayload(entry) {
  const { account, bundle, score, playId, factors, priority, tierLabel, daysToRenewal } = entry;

  return {
    account: {
      name: account.name,
      segment: account.segment,
      onboardingStage: account.onboardingStage,
      annualPayrollVolume: account.annualPayrollVolume,
      tier: tierLabel,
      daysToMsaRenewal: daysToRenewal,
      daysSinceLastCsmTouch: account.daysSinceLastCsmTouch,
    },
    health: {
      score: score.total,
      band: score.band.label,
      components: score.components.map((c) => ({
        component: c.label,
        earned: c.earned,
        available: c.available,
        signal: c.signal,
        detail: c.detail,
        applicable: c.applicable,
      })),
      weakestComponent: score.weakestComponent,
    },
    priority: { score: priority, risk: factors.risk, urgencyBonus: factors.urgencyBonus, valueMultiplier: factors.value },
    openCases: bundle.cases
      .filter((c) => c.status === 'open')
      .map((c) => ({ subject: c.subject, theme: c.theme, severity: c.severity, ageDays: c.ageDays })),
    onboarding: {
      stage: account.onboardingStage,
      daysInCurrentStage: account.daysInCurrentStage,
      timeToFirstPayrollDays: account.timeToFirstPayrollDays,
      checklist: bundle.checklist.map((i) => ({
        label: i.label,
        status: i.status,
        blockedReason: i.blockedReason,
        blockedSide: i.blockedSide,
      })),
    },
    selectedPlayId: playId,
    playLibrary: playLibraryForPrompt(),
  };
}

export function buildUserMessage(entry) {
  return [
    'Account signals (JSON):',
    JSON.stringify(buildNarrativePayload(entry), null, 2),
    '',
    `The rules engine selected playId: ${entry.playId ?? 'NONE — no trigger matched'}.`,
    'Use that play. Do not choose a different one and do not invent one.',
  ].join('\n');
}

/** Strip a stray ```json fence if the model adds one despite the instruction. */
export function parseNarrative(text) {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '');
  return JSON.parse(cleaned);
}

/**
 * Live call from the browser. Only reachable when VITE_ANTHROPIC_API_KEY is set
 * — the app otherwise reads the committed cache in src/narratives.json.
 */
export async function regenerateNarrative(entry, apiKey) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: NARRATIVE_MODEL,
      max_tokens: MAX_TOKENS,
      system: ai.systemPrompt,
      messages: [{ role: 'user', content: buildUserMessage(entry) }],
    }),
  });

  if (!res.ok) throw new Error(`Anthropic API ${res.status}: ${await res.text()}`);
  const body = await res.json();
  return parseNarrative(body.content.map((b) => b.text ?? '').join(''));
}
