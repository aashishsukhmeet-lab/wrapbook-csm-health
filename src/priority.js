/**
 * Priority ranking.
 *
 *   priority = (risk + urgencyBonus) × value
 *
 * Health score alone is the wrong sort order: a small account in freefall
 * should not displace a large one sliding quietly, and a renewal date changes
 * what "this week" means. Every multiplier and cut-off comes from config.js.
 */

import { priority as cfg, tiers as tierCfg, maxScore } from './config.js';
import { daysUntil, isFuture } from './dates.js';
import { scoreAccount } from './scoring.js';
import { selectPlay } from './plays.js';

const round2 = (n) => Math.round(n * 100) / 100;

/** maxScore − healthScore. */
export function riskFor(healthScore) {
  return maxScore - healthScore;
}

/** annualPayrollVolume, log-scaled between fixed anchors and clamped to the multiplier range. */
export function valueFor(annualPayrollVolume) {
  const { minVolume, maxVolume, minMultiplier, maxMultiplier, volumeFloor } = cfg.value;
  const v = Math.max(annualPayrollVolume ?? 0, volumeFloor);
  const t = (Math.log10(v) - Math.log10(minVolume)) / (Math.log10(maxVolume) - Math.log10(minVolume));
  const clamped = Math.min(1, Math.max(0, t));
  return round2(minMultiplier + (maxMultiplier - minMultiplier) * clamped);
}

/** Additive bump for a renewal inside the window. Zero otherwise. */
export function urgencyBonusFor(msaRenewalDate) {
  const days = daysUntil(msaRenewalDate);
  return days != null && days <= cfg.urgency.renewalWithinDays ? cfg.urgency.bonus : cfg.urgency.default;
}

/** Score, select a play, and rank one account. */
export function evaluateAccount(bundle) {
  const { account } = bundle;
  const score = scoreAccount(bundle);
  const selection = selectPlay(bundle, score);

  const factors = {
    risk: round2(riskFor(score.total)),
    urgencyBonus: urgencyBonusFor(account.msaRenewalDate),
    value: valueFor(account.annualPayrollVolume),
  };

  const priority = round2((factors.risk + factors.urgencyBonus) * factors.value);

  return {
    account,
    bundle,
    score,
    ...selection,
    factors,
    priority,
    snoozed: isFuture(account.snoozedUntil),
    daysToRenewal: daysUntil(account.msaRenewalDate),
  };
}

/**
 * Tier by annualPayrollVolume: top 10% Tier 1, next 30% Tier 2, rest Tier 3.
 * Tiering decides automation routing, not rank.
 */
export function assignTiers(entries) {
  const ranked = [...entries].sort((a, b) => b.account.annualPayrollVolume - a.account.annualPayrollVolume);
  ranked.forEach((entry, i) => {
    const percentile = (i + 1) / ranked.length;
    const cut = tierCfg.cutoffs.find((c) => percentile <= c.topFraction) ?? tierCfg.cutoffs.at(-1);
    entry.tier = cut.tier;
    entry.tierLabel = cut.label;
    entry.tierHandling = cut.handling;
  });
  return entries;
}

/**
 * Evaluate the whole book and rank it.
 *
 * Snoozed accounts are excluded from the queue entirely, per spec section 4.
 * They are still returned (evaluated and ranked) so the list view can reveal
 * them behind a toggle without recomputing.
 */
export function buildQueue(book) {
  const entries = assignTiers(book.map(evaluateAccount));
  const byPriority = (a, b) => b.priority - a.priority || a.account.name.localeCompare(b.account.name);

  const all = [...entries].sort(byPriority);
  return {
    all,
    queue: all.filter((e) => !e.snoozed),
    snoozed: all.filter((e) => e.snoozed),
  };
}
