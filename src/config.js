/**
 * Single source of truth for every tunable value in the model.
 *
 * Everything a CS lead should be able to change without a release lives here:
 * component weights, thresholds, band cut-offs, severity mappings, stage
 * benchmarks, priority multipliers, the play library, its evaluation order,
 * tier cut-offs, promotion triggers, and the AI prompt.
 *
 * The scoring and play engines contain no numbers of their own. If you find a
 * literal in scoring.js, plays.js or priority.js, it is a bug.
 */

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

export const scoring = {
  /** Points available per component. Must total 100. */
  weights: {
    cadence: 25,
    volume: 25,
    pipeline: 15,
    support: 20,
    onboarding: 15,
  },

  labels: {
    cadence: 'Activity cadence',
    volume: 'Volume trend',
    pipeline: 'Pipeline',
    support: 'Support health',
    onboarding: 'Onboarding',
  },

  /** daysSinceLastPayrollRun / historicalCadenceDays. First matching tier wins. */
  cadence: {
    tiers: [
      { maxRatio: 1.0, points: 25 },
      { maxRatio: 1.5, points: 18 },
      { maxRatio: 2.0, points: 9 },
      { maxRatio: Infinity, points: 0 },
    ],
    /** A booked next project floors this component — a gap with work behind it is not a gap. */
    scheduledProjectFloor: 17,
  },

  /** Percent change, payrollVolume90d vs payrollVolumePrior90d. First matching tier wins. */
  volume: {
    /** Both 90-day windows empty on an account that has run payroll before. */
    dormantPoints: 0,
    tiers: [
      { minChangePct: 0, points: 25 },
      { minChangePct: -20, points: 19 },
      { minChangePct: -40, points: 10 },
      { minChangePct: -Infinity, points: 0 },
    ],
  },

  pipeline: {
    pointsWithPipeline: 15,
    pointsWithoutPipeline: 0,
  },

  support: {
    base: 20,
    floor: 0,
    severityPenalty: { critical: 8, high: 4, medium: 1.5, low: 0.5 },
    /** Two or more open cases on one systemic theme reads as a pattern, not a queue. */
    sharedThemePenalty: 6,
    sharedThemeMinCases: 2,
    agedCasePenalty: 2,
    agedCaseDays: 14,
    /**
     * Themes excluded from the shared-theme signal. Per the spec: "Three
     * access-permission tickets is noise. Two fringe-calculation disputes is a
     * churn signal." Admin churn concentrates naturally and means nothing.
     */
    noiseThemes: ['access_permissions'],
  },

  onboarding: {
    /** Expected days in each stage. */
    stageBenchmarkDays: {
      kickoff: 5,
      setup: 10,
      first_project: 7,
      first_payroll: 14,
    },
    pointsAtOrUnderBenchmark: 15,
    pointsUpToMultiple: 8,
    pointsOverMultipleOrBlocked: 0,
    /** "Up to 2x benchmark" — the 2. */
    benchmarkMultiple: 2,
    blockedStatus: 'blocked',
  },

  /** The stage at which the onboarding component stops applying. */
  steadyStateStage: 'steady_state',

  /**
   * In steady_state the onboarding points are redistributed proportionally
   * across the remaining components, so the score stays on a 0-100 scale.
   */
  redistributeOnboardingInSteadyState: true,

  /**
   * An account that has never run payroll has no cadence and no volume trend to
   * measure. Scoring those components as zero reads a brand-new account as
   * terminal; scoring them full reads it as thriving. Credit them at a neutral
   * fraction so the onboarding and support components carry the band.
   */
  noPayrollHistory: {
    cadenceCreditFraction: 0.6,
    volumeCreditFraction: 0.6,
  },
};

/**
 * The score scale. Derived from the weights rather than declared, so the two
 * can never drift apart — `risk = maxScore − healthScore` stays correct if a
 * CS lead retunes the component weights.
 */
export const maxScore = Object.values(scoring.weights).reduce((a, b) => a + b, 0);

/** Ordered high-to-low. First band whose `min` the score meets wins. */
export const bands = [
  { id: 'healthy', label: 'Healthy', min: 80 },
  { id: 'watch', label: 'Watch', min: 60 },
  { id: 'at_risk', label: 'At Risk', min: 40 },
  { id: 'critical', label: 'Critical', min: 0 },
];

// ---------------------------------------------------------------------------
// Priority queue
// ---------------------------------------------------------------------------

export const priority = {
  /** annualPayrollVolume, log-scaled between fixed anchors and clamped. */
  value: {
    minVolume: 100_000,
    maxVolume: 25_000_000,
    minMultiplier: 0.5,
    maxMultiplier: 2.0,
    /** log10 needs a positive input; new accounts have zero trailing volume. */
    volumeFloor: 1_000,
  },

  /**
   * Urgency is additive, not multiplicative. risk = 100 − healthScore has
   * almost no dynamic range at the top, so multiplying a healthy account's
   * risk of 1.8 cannot lift it past an unmultiplied 7.7 — a renewal cliff
   * would sort below accounts the engine has already said to ignore. Adding
   * the bump to risk before the value multiplier fixes that without a floor.
   */
  urgency: {
    renewalWithinDays: 45,
    bonus: 15,
    default: 0,
  },
};

// ---------------------------------------------------------------------------
// Play library
// ---------------------------------------------------------------------------

/** Numeric inputs to the trigger predicates below. Tunable without touching logic. */
export const playThresholds = {
  p1MinCadenceRatio: 1.5,
  p2MaxVolumeChangePct: -40,
  /** "while activity looks normal" — cadence is not itself flagging. */
  p2MaxCadenceRatio: 1.5,
  p5MinSharedThemeCases: 2,
  p6MinCases: 3,
  p7RenewalWithinDays: 45,
  p8MinHealthScore: 80,
  p8MinVolumeChangePct: 5,
  p9MinCadenceRatio: 3.0,
  p9MaxDaysSinceCsmTouch: 90,
  p10MinHealthScore: 80,
};

/**
 * The play table. `requiresCsm: false` marks a play whose answer is "nobody
 * needs to do anything" — those accounts are partitioned out of the working
 * queue rather than ranked inside it. Being able to say that confidently is
 * what makes the queue trustworthy at 500 accounts.
 *
 * `when` receives a derived context (see plays.js buildContext)
 * and returns a boolean. Trigger conditions, channels and evaluation order are
 * all configuration; the engine only walks the list.
 *
 * The library's `actionability` column is deliberately absent: the priority
 * formula is risk × value × urgency, and a play's actionability no longer
 * weights the ranking. Plays still decide what the CSM does — just not where
 * the account sorts.
 */
export const plays = {
  P1_PIPELINE_CHECK: {
    id: 'P1_PIPELINE_CHECK',
    requiresCsm: true,
    route: 'CSM',
    action: "Ask what's next on the slate; confirm they're still bidding work",
    channel: 'call',
    triggerLabel: 'Cadence ratio > 1.5 and no active or scheduled project',
    when: (x) => x.cadenceRatio != null && x.cadenceRatio > playThresholds.p1MinCadenceRatio && !x.hasPipeline,
  },

  P2_VOLUME_DIAGNOSTIC: {
    id: 'P2_VOLUME_DIAGNOSTIC',
    requiresCsm: true,
    route: 'CSM',
    action: 'Diagnose the drop — lost bids, budget shift, or work moving to a competitor',
    channel: 'call',
    triggerLabel: 'Volume down > 40% while activity looks normal',
    when: (x) =>
      x.volumeChangePct != null &&
      x.volumeChangePct < playThresholds.p2MaxVolumeChangePct &&
      x.cadenceRatio != null &&
      x.cadenceRatio <= playThresholds.p2MaxCadenceRatio,
  },

  P3_ONBOARDING_NUDGE: {
    id: 'P3_ONBOARDING_NUDGE',
    requiresCsm: true,
    route: 'Automated → CSM',
    action: 'Sequenced reminder to the blocking contact with the specific item named',
    channel: 'email',
    triggerLabel: 'Onboarding item blocked, reason is customer-side',
    when: (x) => x.blockedItem != null && x.blockedItem.blockedSide === 'customer',
  },

  P4_ONBOARDING_ESCALATE: {
    id: 'P4_ONBOARDING_ESCALATE',
    requiresCsm: true,
    route: 'CSM (internal)',
    action: 'Escalate internally; own the unblock and set a date with the customer',
    channel: 'internal',
    triggerLabel: 'Onboarding item blocked, reason is Wrapbook-side',
    when: (x) => x.blockedItem != null && x.blockedItem.blockedSide === 'wrapbook',
  },

  P5_THEME_ESCALATION: {
    id: 'P5_THEME_ESCALATION',
    requiresCsm: true,
    route: 'CSM (internal)',
    action: 'Loop in the paymaster or support lead on the pattern, not the individual tickets',
    channel: 'internal',
    triggerLabel: '2+ open cases sharing a theme',
    when: (x) => x.sharedThemeCaseCount >= playThresholds.p5MinSharedThemeCases,
  },

  P6_SUPPORT_ROUTE: {
    id: 'P6_SUPPORT_ROUTE',
    requiresCsm: false,
    route: 'Automated',
    action: 'No CSM action. Confirm support SLA is holding; suppress from queue',
    channel: null,
    triggerLabel: '3+ open cases, all low severity, no shared theme concentration',
    when: (x) =>
      x.openCaseCount >= playThresholds.p6MinCases &&
      x.allOpenCasesLowSeverity &&
      x.sharedThemeCaseCount < playThresholds.p5MinSharedThemeCases,
  },

  P7_RENEWAL_PREP: {
    id: 'P7_RENEWAL_PREP',
    requiresCsm: true,
    route: 'Automated brief → CSM',
    action: 'Generate a renewal brief (volume trend, case history, value delivered); CSM runs the conversation',
    channel: 'email',
    triggerLabel: 'MSA renewal within 45 days',
    when: (x) => x.daysToRenewal != null && x.daysToRenewal <= playThresholds.p7RenewalWithinDays,
  },

  P8_EXPANSION: {
    id: 'P8_EXPANSION',
    requiresCsm: true,
    route: 'Automated → CSM at Tier 1',
    action: 'Introduce AP automation, PO workflows, or additional entity setup',
    channel: 'email',
    triggerLabel: 'Health ≥ 80 and volume trending up',
    when: (x) =>
      x.healthScore >= playThresholds.p8MinHealthScore &&
      x.volumeChangePct != null &&
      x.volumeChangePct >= playThresholds.p8MinVolumeChangePct,
  },

  P9_WINBACK: {
    id: 'P9_WINBACK',
    requiresCsm: true,
    route: 'CSM',
    action: 'One win-back attempt, then confirm dormant or offboard',
    channel: 'email',
    triggerLabel: 'Cadence ratio > 3.0, no cases, no contact',
    when: (x) =>
      x.cadenceRatio != null &&
      x.cadenceRatio > playThresholds.p9MinCadenceRatio &&
      x.openCaseCount === 0 &&
      x.daysSinceLastCsmTouch >= playThresholds.p9MaxDaysSinceCsmTouch,
  },

  P10_NONE: {
    id: 'P10_NONE',
    requiresCsm: false,
    route: 'Automated',
    action: 'No action. Excluded from queue',
    channel: null,
    triggerLabel: 'Health ≥ 80, no other trigger fires',
    when: (x) => x.healthScore >= playThresholds.p10MinHealthScore,
  },
};

/**
 * Ordered trigger evaluation — first match wins.
 *
 * Two deliberate orderings:
 *  - P2 above P1, per the play library: a silent decliner with a scheduled
 *    project is the more urgent problem.
 *  - P9 above P1, which departs from the library's table order. P1's trigger
 *    (ratio > 1.5, no pipeline) strictly contains P9's (ratio > 3.0, no cases,
 *    no contact), so in table order P9 can never fire for the dormant account
 *    it was written for. Move 'P9_WINBACK' back below 'P1_PIPELINE_CHECK' to
 *    restore the literal spec order. See ASSUMPTIONS.md.
 */
export const playEvaluationOrder = [
  'P2_VOLUME_DIAGNOSTIC',
  'P9_WINBACK',
  'P1_PIPELINE_CHECK',
  'P3_ONBOARDING_NUDGE',
  'P4_ONBOARDING_ESCALATE',
  'P5_THEME_ESCALATION',
  'P6_SUPPORT_ROUTE',
  'P7_RENEWAL_PREP',
  'P8_EXPANSION',
  'P10_NONE',
];

// ---------------------------------------------------------------------------
// Tiering and automation routing
// ---------------------------------------------------------------------------

export const tiers = {
  /** Top N by annualPayrollVolume. Cut-offs are fractions of the book. */
  cutoffs: [
    { tier: 1, topFraction: 0.1, label: 'Tier 1', handling: 'Every play CSM-executed. Never fully automated' },
    { tier: 2, topFraction: 0.4, label: 'Tier 2', handling: 'Automated where the play allows; promoted on trigger' },
    { tier: 3, topFraction: 1.0, label: 'Tier 3', handling: 'Automated by default; enters the CSM queue only on promotion' },
  ],
};

/**
 * NOT IMPLEMENTED — design intent only, deliberately kept rather than deleted.
 * Nothing evaluates these. Three of the four need data a static fixture cannot
 * hold: a previous scoring cycle's band (score history), automated-send
 * attempt counts, and response detection. All three are core build; see
 * CONFIG-VS-BUILD.md. The values below record what should fire, not what does.
 */
export const promotion = {
  /** A Tier 2/3 account enters the human queue when any of these fire. */
  bandDropFullBand: true,
  automatedPlayRunsWithoutResponse: 2,
  caseSeverityPromotes: ['high', 'critical'],
  renewalWithinDays: 45,
  playsThatAlwaysPromote: ['P2_VOLUME_DIAGNOSTIC', 'P4_ONBOARDING_ESCALATE'],
};

// ---------------------------------------------------------------------------
// AI layer
// ---------------------------------------------------------------------------

export const ui = {
  /** How long the detail-view snooze control parks an account. */
  snoozeDurationDays: 14,
};

export const ai = {
  systemPrompt: `You are assisting a Customer Success Manager at Wrapbook, which provides payroll and accounting to film and commercial production companies. Revenue is a percentage of payroll processed, and customers work in bursty project cycles, so gaps in activity are not automatically bad.

You will receive one account's health score, the component signals behind it, its open cases, and its onboarding state. Write a brief situation read and recommend one next action.

Rules: reference only the signals provided — never invent history, contacts, or context. If the signals are ambiguous, say so rather than guessing. Recommend exactly one action, the highest-leverage one. Keep the situation read under 45 words.

You will also receive the play library and the playId selected by the rules engine. Do not choose a different play and do not invent one. Explain in the account's own terms why this play fits, and draft the message for the play's channel. If the selected play is P6_SUPPORT_ROUTE or P10_NONE, state plainly that no CSM action is needed and why — do not manufacture a reason to reach out.

Respond only with JSON, no markdown fences:
{"situation": string, "primaryDriver": string, "playId": string, "suggestedAction": {"rationale": string, "channel": "email" | "call" | "internal"}, "draftMessage": string}`,
  situationWordLimit: 45,
};

export default {
  scoring,
  maxScore,
  bands,
  priority,
  ui,
  plays,
  playThresholds,
  playEvaluationOrder,
  tiers,
  promotion,
  ai,
};
