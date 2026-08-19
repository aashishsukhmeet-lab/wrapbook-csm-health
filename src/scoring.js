/**
 * Deterministic health scoring. Pure functions, no I/O, no LLM.
 *
 * Every number used here comes from src/config.js. Input is one account bundle
 * ({ account, projects, cases, checklist }); output is the total, the band, and
 * a per-component breakdown carrying points earned, points available, and the
 * raw signal behind each. A score a CSM cannot interrogate is a score they will
 * not trust, so the breakdown is a first-class return value, not a debug aid.
 */

import { scoring as cfg, bands } from './config.js';

const round1 = (n) => Math.round(n * 10) / 10;

// ---------------------------------------------------------------------------
// Derived signals
// ---------------------------------------------------------------------------

/** Facts read off the bundle once, shared by the components and the play engine. */
export function deriveSignals(bundle) {
  const { account, cases, checklist } = bundle;
  const openCases = cases.filter((c) => c.status === 'open');

  const hasPayrollHistory =
    account.historicalCadenceDays != null && account.daysSinceLastPayrollRun != null;

  const cadenceRatio = hasPayrollHistory
    ? account.daysSinceLastPayrollRun / account.historicalCadenceDays
    : null;

  const prior = account.payrollVolumePrior90d;
  const current = account.payrollVolume90d;
  const volumeChangePct = hasPayrollHistory && prior > 0 ? ((current - prior) / prior) * 100 : null;

  // Case themes that concentrate meaningfully. Admin themes are filtered out:
  // three access-permission tickets is noise, two fringe disputes is a signal.
  const themeCounts = {};
  for (const c of openCases) {
    if (cfg.support.noiseThemes.includes(c.theme)) continue;
    themeCounts[c.theme] = (themeCounts[c.theme] || 0) + 1;
  }
  const sharedThemes = Object.entries(themeCounts)
    .filter(([, n]) => n >= cfg.support.sharedThemeMinCases)
    .sort((a, b) => b[1] - a[1]);

  const agedCases = openCases.filter((c) => c.ageDays > cfg.support.agedCaseDays);
  const blockedItem = checklist.find((i) => i.status === cfg.onboarding.blockedStatus) || null;

  return {
    openCases,
    openCaseCount: openCases.length,
    hasPayrollHistory,
    cadenceRatio,
    volumeChangePct,
    dormant: hasPayrollHistory && prior <= 0 && current <= 0,
    themeCounts,
    sharedThemes,
    sharedThemeCaseCount: sharedThemes.length ? sharedThemes[0][1] : 0,
    sharedThemeName: sharedThemes.length ? sharedThemes[0][0] : null,
    agedCases,
    agedCaseCount: agedCases.length,
    allOpenCasesLowSeverity: openCases.length > 0 && openCases.every((c) => c.severity === 'low'),
    blockedItem,
    hasPipeline: account.activeProjectCount > 0 || account.nextProjectScheduled === true,
    isSteadyState: account.onboardingStage === cfg.steadyStateStage,
  };
}

// ---------------------------------------------------------------------------
// Components
// ---------------------------------------------------------------------------

/** First tier whose ceiling the ratio meets. */
function pointsForRatio(ratio) {
  return cfg.cadence.tiers.find((t) => ratio <= t.maxRatio).points;
}

/** First tier whose floor the change meets. */
function pointsForVolumeChange(changePct) {
  return cfg.volume.tiers.find((t) => changePct >= t.minChangePct).points;
}

function cadenceComponent(account, s) {
  const available = cfg.weights.cadence;

  if (!s.hasPayrollHistory) {
    return {
      points: available * cfg.noPayrollHistory.cadenceCreditFraction,
      available,
      signal: 'No payroll history yet',
      detail: `Account has never run payroll, so there is no cadence to measure. Credited at ${Math.round(
        cfg.noPayrollHistory.cadenceCreditFraction * 100
      )}% pending first run.`,
    };
  }

  let points = pointsForRatio(s.cadenceRatio);
  let floored = false;
  if (account.nextProjectScheduled && points < cfg.cadence.scheduledProjectFloor) {
    points = cfg.cadence.scheduledProjectFloor;
    floored = true;
  }

  return {
    points,
    available,
    signal: `${account.daysSinceLastPayrollRun}d since last payroll vs ${account.historicalCadenceDays}d cadence (${s.cadenceRatio.toFixed(2)}×)`,
    detail: floored
      ? `Gap exceeds cadence, but a next project is scheduled — floored at ${cfg.cadence.scheduledProjectFloor}.`
      : s.cadenceRatio <= cfg.cadence.tiers[0].maxRatio
        ? 'Within this account’s own historical rhythm.'
        : `Running ${s.cadenceRatio.toFixed(2)}× this account’s normal gap.`,
  };
}

function volumeComponent(account, s) {
  const available = cfg.weights.volume;

  if (!s.hasPayrollHistory) {
    return {
      points: available * cfg.noPayrollHistory.volumeCreditFraction,
      available,
      signal: 'No payroll history yet',
      detail: `No prior period to compare against. Credited at ${Math.round(
        cfg.noPayrollHistory.volumeCreditFraction * 100
      )}% pending first run.`,
    };
  }

  if (s.dormant) {
    return {
      points: cfg.volume.dormantPoints,
      available,
      signal: 'No payroll in either 90-day window',
      detail: 'Both the trailing and prior 90-day windows are empty.',
    };
  }

  if (account.payrollVolumePrior90d <= 0) {
    return {
      points: cfg.volume.tiers[0].points,
      available,
      signal: `${usd(account.payrollVolume90d)} in trailing 90d, no prior-period baseline`,
      detail: 'Volume resumed or began inside the trailing window; scored as growth.',
    };
  }

  return {
    points: pointsForVolumeChange(s.volumeChangePct),
    available,
    signal: `${usd(account.payrollVolume90d)} vs ${usd(account.payrollVolumePrior90d)} prior 90d (${fmtPct(s.volumeChangePct)})`,
    detail:
      s.volumeChangePct >= 0
        ? 'Trailing 90-day payroll is flat or growing.'
        : `Trailing 90-day payroll is down ${Math.abs(s.volumeChangePct).toFixed(0)}%.`,
  };
}

function pipelineComponent(account, s) {
  const available = cfg.weights.pipeline;
  const parts = [];
  if (account.activeProjectCount > 0) {
    parts.push(`${account.activeProjectCount} active project${account.activeProjectCount === 1 ? '' : 's'}`);
  }
  if (account.nextProjectScheduled) parts.push(`next project ${account.nextProjectStartDate}`);

  return {
    points: s.hasPipeline ? cfg.pipeline.pointsWithPipeline : cfg.pipeline.pointsWithoutPipeline,
    available,
    signal: parts.length ? parts.join(', ') : 'No active project, nothing scheduled',
    detail: s.hasPipeline ? 'Work is booked or running.' : 'Nothing on the slate.',
  };
}

function supportComponent(s) {
  const available = cfg.weights.support;
  const deductions = [];
  let points = cfg.support.base;

  for (const c of s.openCases) {
    const penalty = cfg.support.severityPenalty[c.severity] ?? 0;
    points -= penalty;
  }
  if (s.openCases.length) {
    const bySeverity = {};
    for (const c of s.openCases) bySeverity[c.severity] = (bySeverity[c.severity] || 0) + 1;
    const summary = Object.entries(bySeverity)
      .map(([sev, n]) => `${n} ${sev}`)
      .join(', ');
    const total = s.openCases.reduce((a, c) => a + (cfg.support.severityPenalty[c.severity] ?? 0), 0);
    deductions.push(`−${round1(total)} severity (${summary})`);
  }

  if (s.sharedThemeCaseCount >= cfg.support.sharedThemeMinCases) {
    points -= cfg.support.sharedThemePenalty;
    deductions.push(
      `−${cfg.support.sharedThemePenalty} systemic (${s.sharedThemeCaseCount} × ${s.sharedThemeName})`
    );
  }

  if (s.agedCaseCount > 0) {
    points -= cfg.support.agedCasePenalty * s.agedCaseCount;
    deductions.push(
      `−${cfg.support.agedCasePenalty * s.agedCaseCount} ageing (${s.agedCaseCount} over ${cfg.support.agedCaseDays}d)`
    );
  }

  points = Math.max(cfg.support.floor, points);

  return {
    points,
    available,
    signal: s.openCaseCount === 0 ? 'No open cases' : `${s.openCaseCount} open case${s.openCaseCount === 1 ? '' : 's'}`,
    detail: deductions.length ? deductions.join(' · ') : 'Nothing deducted.',
  };
}

function onboardingComponent(account, s) {
  const available = cfg.weights.onboarding;

  if (s.isSteadyState) return { applicable: false, points: 0, available, signal: 'Steady state', detail: 'Not applicable; points redistributed.' };

  const benchmark = cfg.onboarding.stageBenchmarkDays[account.onboardingStage];
  if (benchmark == null) {
    return { applicable: false, points: 0, available, signal: `No benchmark for stage "${account.onboardingStage}"`, detail: 'Not applicable; points redistributed.' };
  }

  const days = account.daysInCurrentStage;
  const base = `${days}d in ${account.onboardingStage} vs ${benchmark}d benchmark`;

  if (s.blockedItem) {
    return {
      applicable: true,
      points: cfg.onboarding.pointsOverMultipleOrBlocked,
      available,
      signal: `Blocked: ${s.blockedItem.label}`,
      detail: `${base}. ${s.blockedItem.blockedReason}`,
    };
  }
  if (days <= benchmark) {
    return { applicable: true, points: cfg.onboarding.pointsAtOrUnderBenchmark, available, signal: base, detail: 'On or ahead of benchmark.' };
  }
  if (days <= benchmark * cfg.onboarding.benchmarkMultiple) {
    return { applicable: true, points: cfg.onboarding.pointsUpToMultiple, available, signal: base, detail: `Over benchmark but under ${cfg.onboarding.benchmarkMultiple}×.` };
  }
  return {
    applicable: true,
    points: cfg.onboarding.pointsOverMultipleOrBlocked,
    available,
    signal: base,
    detail: `Past ${cfg.onboarding.benchmarkMultiple}× the stage benchmark.`,
  };
}

// ---------------------------------------------------------------------------
// Assembly
// ---------------------------------------------------------------------------

export function bandFor(score) {
  return bands.find((b) => score >= b.min) ?? bands[bands.length - 1];
}

/**
 * Score one account bundle.
 *
 * Components that do not apply (onboarding in steady_state) are dropped and
 * their weight is redistributed proportionally across the rest, so the total
 * always sits on the same 0-100 scale the band cut-offs assume.
 */
export function scoreAccount(bundle) {
  const { account } = bundle;
  const s = deriveSignals(bundle);

  const raw = {
    cadence: cadenceComponent(account, s),
    volume: volumeComponent(account, s),
    pipeline: pipelineComponent(account, s),
    support: supportComponent(s),
    onboarding: onboardingComponent(account, s),
  };

  const applicableIds = Object.keys(raw).filter((id) => raw[id].applicable !== false);
  const applicableWeight = applicableIds.reduce((sum, id) => sum + raw[id].available, 0);
  const totalWeight = Object.values(cfg.weights).reduce((a, b) => a + b, 0);

  const scale =
    cfg.redistributeOnboardingInSteadyState && applicableWeight > 0 ? totalWeight / applicableWeight : 1;

  const components = Object.keys(raw).map((id) => {
    const r = raw[id];
    const applicable = r.applicable !== false;
    return {
      id,
      label: cfg.labels[id],
      applicable,
      earned: applicable ? round1(r.points * scale) : 0,
      available: applicable ? round1(r.available * scale) : 0,
      baseWeight: r.available,
      redistributed: applicable && scale !== 1,
      signal: r.signal,
      detail: r.detail,
    };
  });

  const total = round1(components.reduce((sum, c) => sum + c.earned, 0));
  const band = bandFor(total);

  // Weakest applicable component, as a deterministic hint for the narrative.
  const weakest = components
    .filter((c) => c.applicable && c.available > 0)
    .sort((a, b) => a.earned / a.available - b.earned / b.available)[0];

  return {
    accountId: account.id,
    total,
    band,
    components,
    weakestComponent: weakest ? weakest.id : null,
    signals: s,
  };
}

// ---------------------------------------------------------------------------
// Formatting helpers (display only — no scoring logic)
// ---------------------------------------------------------------------------

export function usd(n) {
  if (n == null) return '—';
  if (n === 0) return '$0';
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(n >= 10_000_000 ? 1 : 2)}M`;
  if (n >= 1_000) return `$${Math.round(n / 1_000)}K`;
  return `$${n}`;
}

export function fmtPct(n) {
  if (n == null) return '—';
  return `${n >= 0 ? '+' : ''}${n.toFixed(0)}%`;
}
