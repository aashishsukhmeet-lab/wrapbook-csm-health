/**
 * Mock book of business for one CSM.
 *
 * Every date is derived from an offset against "today" at module load, so the
 * fixture never rots. Offsets are the source of truth; the ISO dates required
 * by the entity model are computed from them.
 *
 * The ten accounts are engineered test cases. Each one exists to prove the
 * scoring model catches (or correctly ignores) one specific pattern. See
 * scripts/verify.mjs for the expected outcome of each.
 */

export { TODAY, daysAgo, daysFromNow, daysUntil } from './dates.js';

import { daysAgo, daysFromNow } from './dates.js';

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

export const accounts = [
  {
    // #1 Steady episodic. Control case — guards against false positives.
    id: 'acc_northlight',
    name: 'Northlight Pictures',
    segment: 'episodic',
    csmOwner: 'Renée Okafor',
    onboardingStage: 'steady_state',
    onboardingStartDate: daysAgo(612),
    daysInCurrentStage: 578,
    msaRenewalDate: daysFromNow(203),
    annualPayrollVolume: 4_200_000,
    historicalCadenceDays: 14,
    daysSinceLastPayrollRun: 12,
    payrollVolume90d: 1_118_000,
    payrollVolumePrior90d: 1_085_000,
    activeProjectCount: 1,
    nextProjectScheduled: true,
    nextProjectStartDate: daysFromNow(34),
    timeToFirstPayrollDays: 17,
    daysSinceLastCsmTouch: 12,
    snoozedUntil: daysFromNow(23), // CSM confirmed the slate through Q3 and parked it.
  },
  {
    // #2 Between shows. THE signature test: naive models flag this and burn
    // CSM attention on a customer who is fine.
    id: 'acc_redcliff',
    name: 'Redcliff Entertainment',
    segment: 'episodic',
    csmOwner: 'Renée Okafor',
    onboardingStage: 'steady_state',
    onboardingStartDate: daysAgo(1_045),
    daysInCurrentStage: 1_002,
    msaRenewalDate: daysFromNow(151),
    annualPayrollVolume: 5_800_000,
    historicalCadenceDays: 90,
    daysSinceLastPayrollRun: 70,
    payrollVolume90d: 1_276_000,
    payrollVolumePrior90d: 1_450_000, // -12%: last block's payroll straddles the window edge
    activeProjectCount: 0,
    nextProjectScheduled: true,
    nextProjectStartDate: daysFromNow(26),
    timeToFirstPayrollDays: 21,
    daysSinceLastCsmTouch: 21,
    snoozedUntil: null,
  },
  {
    // #3 Silent decliner. Activity looks normal, revenue is evaporating.
    id: 'acc_sable_vine',
    name: 'Sable & Vine Studios',
    segment: 'commercial_house',
    csmOwner: 'Marcus Delgado',
    onboardingStage: 'steady_state',
    onboardingStartDate: daysAgo(783),
    daysInCurrentStage: 744,
    msaRenewalDate: daysFromNow(118),
    annualPayrollVolume: 2_800_000,
    historicalCadenceDays: 30,
    daysSinceLastPayrollRun: 9,
    payrollVolume90d: 268_000,
    payrollVolumePrior90d: 670_000, // -60%
    activeProjectCount: 0,
    nextProjectScheduled: false,
    nextProjectStartDate: null,
    timeToFirstPayrollDays: 24,
    daysSinceLastCsmTouch: 31,
    snoozedUntil: null,
  },
  {
    // #4 Stalled onboarding. Day 44, blocked at banking, customer-side.
    // Has a shoot booked they will not be able to pay crew for.
    id: 'acc_halyard',
    name: 'Halyard Films',
    segment: 'indie_feature',
    csmOwner: 'Priya Raman',
    onboardingStage: 'setup',
    onboardingStartDate: daysAgo(44),
    daysInCurrentStage: 31,
    msaRenewalDate: daysFromNow(321),
    annualPayrollVolume: 0, // trailing 12mo: has never run payroll
    historicalCadenceDays: null,
    daysSinceLastPayrollRun: null,
    payrollVolume90d: 0,
    payrollVolumePrior90d: 0,
    activeProjectCount: 0,
    nextProjectScheduled: true,
    nextProjectStartDate: daysFromNow(18),
    timeToFirstPayrollDays: null,
    daysSinceLastCsmTouch: 9,
    snoozedUntil: null,
  },
  {
    // #5 Loud but healthy. Six low-severity access tickets. Count-vs-theme test.
    id: 'acc_broadcast_row',
    name: 'Broadcast Row Media',
    segment: 'branded_content',
    csmOwner: 'Marcus Delgado',
    onboardingStage: 'steady_state',
    onboardingStartDate: daysAgo(430),
    daysInCurrentStage: 398,
    msaRenewalDate: daysFromNow(174),
    annualPayrollVolume: 1_150_000,
    historicalCadenceDays: 21,
    daysSinceLastPayrollRun: 8,
    payrollVolume90d: 352_000,
    payrollVolumePrior90d: 288_000, // +22%
    activeProjectCount: 2,
    nextProjectScheduled: true,
    nextProjectStartDate: daysFromNow(19),
    timeToFirstPayrollDays: 19,
    daysSinceLastCsmTouch: 16,
    snoozedUntil: null,
  },
  {
    // #6 Systemic support risk. Half the cases of #5, must outrank it.
    id: 'acc_meridian',
    name: 'Meridian Television Group',
    segment: 'episodic',
    csmOwner: 'Priya Raman',
    onboardingStage: 'steady_state',
    onboardingStartDate: daysAgo(896),
    daysInCurrentStage: 851,
    msaRenewalDate: daysFromNow(139),
    annualPayrollVolume: 6_900_000,
    historicalCadenceDays: 28,
    daysSinceLastPayrollRun: 16,
    payrollVolume90d: 1_582_000,
    payrollVolumePrior90d: 1_720_000, // -8%
    activeProjectCount: 1,
    nextProjectScheduled: false,
    nextProjectStartDate: null,
    timeToFirstPayrollDays: 22,
    daysSinceLastCsmTouch: 9,
    snoozedUntil: null,
  },
  {
    // #7 Renewal cliff. Fundamentally fine, but renews in 28 days with no
    // relationship contact in 3 months. Lifted by the urgency multiplier.
    id: 'acc_ninth_street',
    name: 'Ninth Street Commercial',
    segment: 'commercial_house',
    csmOwner: 'Renée Okafor',
    onboardingStage: 'steady_state',
    onboardingStartDate: daysAgo(1_310),
    daysInCurrentStage: 1_268,
    msaRenewalDate: daysFromNow(28),
    annualPayrollVolume: 3_400_000,
    historicalCadenceDays: 24,
    daysSinceLastPayrollRun: 20,
    payrollVolume90d: 861_000,
    payrollVolumePrior90d: 852_000, // +1%
    activeProjectCount: 1,
    nextProjectScheduled: false,
    nextProjectStartDate: null,
    timeToFirstPayrollDays: 26,
    daysSinceLastCsmTouch: 94,
    snoozedUntil: null,
  },
  {
    // #8 Fast-start new account. Expansion play, not a rescue.
    id: 'acc_palo_verde',
    name: 'Palo Verde Content Co.',
    segment: 'commercial_house',
    csmOwner: 'Priya Raman',
    onboardingStage: 'steady_state',
    onboardingStartDate: daysAgo(105),
    daysInCurrentStage: 96,
    msaRenewalDate: daysFromNow(260),
    annualPayrollVolume: 1_900_000,
    historicalCadenceDays: 14,
    daysSinceLastPayrollRun: 6,
    payrollVolume90d: 480_000,
    payrollVolumePrior90d: 95_000, // first payroll only; steep ramp
    activeProjectCount: 2,
    nextProjectScheduled: true,
    nextProjectStartDate: daysFromNow(12),
    timeToFirstPayrollDays: 9,
    daysSinceLastCsmTouch: 4,
    snoozedUntil: null,
  },
  {
    // #9 Ghost. Silence is not health.
    id: 'acc_tidewater',
    name: 'Tidewater Motion Picture Co.',
    segment: 'indie_feature',
    csmOwner: 'Marcus Delgado',
    onboardingStage: 'steady_state',
    onboardingStartDate: daysAgo(940),
    daysInCurrentStage: 889,
    msaRenewalDate: daysFromNow(96),
    annualPayrollVolume: 340_000,
    historicalCadenceDays: 60,
    daysSinceLastPayrollRun: 210,
    payrollVolume90d: 0,
    payrollVolumePrior90d: 0,
    activeProjectCount: 0,
    nextProjectScheduled: false,
    nextProjectStartDate: null,
    timeToFirstPayrollDays: 31,
    daysSinceLastCsmTouch: 240,
    snoozedUntil: null,
  },
  {
    // #10 High value, moderate risk. Value multiplier test.
    id: 'acc_crosstown',
    name: 'Crosstown Studios Group',
    segment: 'episodic',
    csmOwner: 'Marcus Delgado',
    onboardingStage: 'steady_state',
    onboardingStartDate: daysAgo(1_620),
    daysInCurrentStage: 1_571,
    msaRenewalDate: daysFromNow(188),
    annualPayrollVolume: 34_500_000,
    historicalCadenceDays: 18,
    daysSinceLastPayrollRun: 11,
    payrollVolume90d: 7_310_000,
    payrollVolumePrior90d: 8_500_000, // -14%
    activeProjectCount: 3,
    nextProjectScheduled: true,
    nextProjectStartDate: daysFromNow(21),
    timeToFirstPayrollDays: 20,
    daysSinceLastCsmTouch: 13,
    snoozedUntil: null,
  },
];

// ---------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------

const p = (id, accountId, name, type, status, startsInDays, endsInDays, payrollVolume, workerCount, isUnion) => ({
  id,
  accountId,
  name,
  type,
  status,
  startDate: startsInDays <= 0 ? daysAgo(-startsInDays) : daysFromNow(startsInDays),
  endDate: endsInDays == null ? null : endsInDays <= 0 ? daysAgo(-endsInDays) : daysFromNow(endsInDays),
  payrollVolume,
  workerCount,
  isUnion,
});

export const projects = [
  // #1 Northlight
  p('prj_nl_1', 'acc_northlight', 'Harbor Lights S3 — Block A', 'episodic', 'active', -48, 26, 612_000, 94, true),
  p('prj_nl_2', 'acc_northlight', 'Harbor Lights S3 — Block B', 'episodic', 'setup', 34, 112, 640_000, 96, true),
  p('prj_nl_3', 'acc_northlight', 'Harbor Lights S2 — Finish', 'episodic', 'wrapped', -190, -101, 588_000, 88, true),

  // #2 Redcliff — wrapped, next block booked
  p('prj_rc_1', 'acc_redcliff', 'The Quarry — Season 2', 'episodic', 'wrapped', -158, -72, 1_402_000, 141, true),
  p('prj_rc_2', 'acc_redcliff', 'The Quarry — Season 3', 'episodic', 'setup', 26, 148, 1_510_000, 148, true),

  // #3 Sable & Vine — one small job, nothing behind it
  p('prj_sv_1', 'acc_sable_vine', 'Cassia Skincare — Spring Spot', 'commercial', 'wrapped', -21, -11, 118_000, 38, false),
  p('prj_sv_2', 'acc_sable_vine', 'Wend Athletic — Q1 Campaign', 'commercial', 'wrapped', -84, -71, 150_000, 41, false),

  // #4 Halyard — booked, cannot fund
  p('prj_hf_1', 'acc_halyard', 'Salt & Static (feature)', 'feature', 'setup', 18, 76, 890_000, 112, true),

  // #5 Broadcast Row — busy and fine
  p('prj_br_1', 'acc_broadcast_row', 'Vantage Bank — Brand Films', 'branded', 'active', -14, 9, 96_000, 27, false),
  p('prj_br_2', 'acc_broadcast_row', 'Corda Health — Explainer Series', 'branded', 'active', -6, 22, 74_000, 19, false),
  p('prj_br_3', 'acc_broadcast_row', 'Vantage Bank — Q4 Refresh', 'branded', 'setup', 19, 47, 88_000, 24, false),

  // #6 Meridian
  p('prj_md_1', 'acc_meridian', 'Ridgeway — Season 4', 'episodic', 'active', -61, 38, 1_460_000, 166, true),
  p('prj_md_2', 'acc_meridian', 'Ridgeway — Season 3', 'episodic', 'wrapped', -244, -140, 1_690_000, 171, true),

  // #7 Ninth Street
  p('prj_ns_1', 'acc_ninth_street', 'Auberge Hotels — Launch Spot', 'commercial', 'active', -29, 6, 268_000, 52, true),
  p('prj_ns_2', 'acc_ninth_street', 'Marlowe Motors — Summer Flight', 'commercial', 'wrapped', -76, -57, 301_000, 58, true),

  // #8 Palo Verde
  p('prj_pv_1', 'acc_palo_verde', 'Kestrel Outdoor — Series One', 'commercial', 'active', -22, 14, 196_000, 41, false),
  p('prj_pv_2', 'acc_palo_verde', 'Juniper Foods — Holiday', 'commercial', 'active', -9, 27, 164_000, 36, false),
  p('prj_pv_3', 'acc_palo_verde', 'Kestrel Outdoor — Series Two', 'commercial', 'setup', 12, 54, 210_000, 44, false),
  p('prj_pv_4', 'acc_palo_verde', 'Onboarding Pilot — Kestrel Test', 'commercial', 'wrapped', -96, -89, 95_000, 22, false),

  // #9 Tidewater — nothing since last year
  p('prj_tw_1', 'acc_tidewater', 'Low Country (feature)', 'feature', 'wrapped', -287, -214, 338_000, 61, false),

  // #10 Crosstown
  p('prj_ct_1', 'acc_crosstown', 'Ironwood — Season 6', 'episodic', 'active', -73, 41, 3_180_000, 288, true),
  p('prj_ct_2', 'acc_crosstown', 'Nightjar — Limited Series', 'episodic', 'active', -36, 58, 2_640_000, 231, true),
  p('prj_ct_3', 'acc_crosstown', 'Pale Harbor — Pilot', 'episodic', 'active', -12, 33, 1_490_000, 154, true),
  p('prj_ct_4', 'acc_crosstown', 'Ironwood — Season 5', 'episodic', 'wrapped', -320, -188, 3_410_000, 296, true),
  p('prj_ct_5', 'acc_crosstown', 'Nightjar — Presentation', 'episodic', 'setup', 21, 96, 2_900_000, 240, true),
];

// ---------------------------------------------------------------------------
// Cases
// ---------------------------------------------------------------------------

const c = (id, accountId, subject, theme, severity, ageDays, status = 'open') => ({
  id,
  accountId,
  subject,
  theme,
  severity,
  status,
  openedDate: daysAgo(ageDays),
  ageDays,
});

export const cases = [
  // #1 — background noise only
  c('case_nl_1', 'acc_northlight', 'Add second AP approver to Block A', 'access_permissions', 'low', 4),

  // #2 — prepping the next block
  c('case_rc_1', 'acc_redcliff', 'Startwork template refresh for S3 crew', 'startwork_onboarding', 'low', 4),

  // #3 — nothing loud; that is the point
  c('case_sv_1', 'acc_sable_vine', 'Final invoice timing on Cassia spot', 'payment_timing', 'medium', 6),

  // #4 — stuck and accumulating
  c('case_hf_1', 'acc_halyard', 'State withholding registration not accepted', 'tax_compliance', 'high', 21),
  c('case_hf_2', 'acc_halyard', 'Crew startwork packets bouncing back', 'startwork_onboarding', 'medium', 16),

  // #5 — six low-severity access tickets: volume without signal
  c('case_br_1', 'acc_broadcast_row', 'Producer cannot see Corda project', 'access_permissions', 'low', 16),
  c('case_br_2', 'acc_broadcast_row', 'Add freelance coordinator to Vantage', 'access_permissions', 'low', 11),
  c('case_br_3', 'acc_broadcast_row', 'Remove departed PA from all projects', 'access_permissions', 'low', 9),
  c('case_br_4', 'acc_broadcast_row', 'Reset login for line producer', 'access_permissions', 'low', 6),
  c('case_br_5', 'acc_broadcast_row', 'Bookkeeper needs read-only reports role', 'access_permissions', 'low', 4),
  c('case_br_6', 'acc_broadcast_row', 'Duplicate user record for same coordinator', 'access_permissions', 'low', 2),

  // #6 — three cases, one theme, one aged, one high: a pattern
  c('case_md_1', 'acc_meridian', 'IATSE pension contribution short on wk 6', 'union_fringe_calc', 'high', 23),
  c('case_md_2', 'acc_meridian', 'Health & welfare rate wrong for dailies', 'union_fringe_calc', 'medium', 11),
  c('case_md_3', 'acc_meridian', 'Vacation/holiday fringe missing on 2nd unit', 'union_fringe_calc', 'medium', 6),

  // #7 — quiet
  c('case_ns_1', 'acc_ninth_street', 'Agency PO reference missing on invoice', 'ap_invoicing', 'medium', 12),

  // #8 — normal new-account friction
  c('case_pv_1', 'acc_palo_verde', 'QuickBooks class mapping question', 'integrations', 'low', 5),

  // #9 — no cases at all. Silence.

  // #10 — two aging mediums sharing a theme
  c('case_ct_1', 'acc_crosstown', 'Ironwood S6 invoices posting to wrong entity', 'ap_invoicing', 'medium', 26),
  c('case_ct_2', 'acc_crosstown', 'Nightjar AP batch missing cost-center split', 'ap_invoicing', 'medium', 19),

  // A few closed cases so the detail view has history rather than a blank slate.
  c('case_ct_3', 'acc_crosstown', 'Season 5 wrap reconciliation', 'ap_invoicing', 'medium', 61, 'closed'),
  c('case_md_4', 'acc_meridian', 'Meal penalty calc on S3 finale', 'union_fringe_calc', 'low', 74, 'closed'),
  c('case_sv_2', 'acc_sable_vine', 'W-2 correction for two crew', 'tax_compliance', 'low', 96, 'closed'),
];

// ---------------------------------------------------------------------------
// Onboarding checklists
// ---------------------------------------------------------------------------

/** The standard sequence, in order. */
export const ONBOARDING_SEQUENCE = [
  'Entity & company profile',
  'Banking and funding verified',
  "Workers' comp bound",
  'First project created',
  'Startwork templates configured',
  'First crew onboarded',
  'First payroll run',
  'Accounting integration connected',
];

const item = (accountId, index, status, completedDaysAgo = null, blockedReason = null, blockedSide = null) => ({
  id: `chk_${accountId}_${index + 1}`,
  accountId,
  label: ONBOARDING_SEQUENCE[index],
  status,
  completedDate: completedDaysAgo == null ? null : daysAgo(completedDaysAgo),
  blockedReason,
  // `blockedSide` is not in the entity model but the play library needs to tell
  // P3 (customer-side) from P4 (Wrapbook-side). See ASSUMPTIONS.md.
  blockedSide,
});

/** Every step complete, finishing `spanDays` after onboarding started. */
function completedChecklist(accountId, startedDaysAgo, spanDays) {
  return ONBOARDING_SEQUENCE.map((_, i) => {
    const offset = Math.round((spanDays * (i + 1)) / ONBOARDING_SEQUENCE.length);
    return item(accountId, i, 'complete', startedDaysAgo - offset);
  });
}

export const checklistItems = [
  ...completedChecklist('acc_northlight', 612, 24),
  ...completedChecklist('acc_redcliff', 1_045, 29),
  ...completedChecklist('acc_sable_vine', 783, 33),

  // #4 Halyard — everything moving except the one item that gates payroll.
  item('acc_halyard', 0, 'complete', 41),
  item(
    'acc_halyard',
    1,
    'blocked',
    null,
    'Awaiting voided check and bank verification letter from the customer; two requests sent, no response since day 13.',
    'customer'
  ),
  item('acc_halyard', 2, 'complete', 27),
  item('acc_halyard', 3, 'complete', 22),
  item('acc_halyard', 4, 'in_progress'),
  item('acc_halyard', 5, 'not_started'),
  item('acc_halyard', 6, 'not_started'),
  item('acc_halyard', 7, 'not_started'),

  ...completedChecklist('acc_broadcast_row', 430, 26),
  ...completedChecklist('acc_meridian', 896, 30),
  ...completedChecklist('acc_ninth_street', 1_310, 34),

  // #8 Palo Verde — nine days start to first payroll.
  ...completedChecklist('acc_palo_verde', 105, 9),

  ...completedChecklist('acc_tidewater', 940, 38),
  ...completedChecklist('acc_crosstown', 1_620, 27),
];

// ---------------------------------------------------------------------------
// Joins
// ---------------------------------------------------------------------------

/** One account with its related records resolved. This is what scoring consumes. */
export function bundleFor(account) {
  return {
    account,
    projects: projects.filter((x) => x.accountId === account.id),
    cases: cases.filter((x) => x.accountId === account.id),
    checklist: checklistItems.filter((x) => x.accountId === account.id),
  };
}

/** The whole book, as bundles. */
export function buildBook() {
  return accounts.map(bundleFor);
}
