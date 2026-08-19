# Assumptions

Decisions made during the build where the two spec documents left a gap. One line
each: what I assumed, and what I would confirm with a CS stakeholder before this
was real. Strategic assumptions (billing model, health signals, tiering) are
documented elsewhere and are not restated here.

## Data shape

- **`blockedSide` added to `OnboardingChecklistItem`.** The entity model gives
  `blockedReason` as free text, but P3 and P4 branch on whether the block is
  customer-side or Wrapbook-side, which free text cannot answer reliably.
  Modelled as an explicit enum field. — *Confirm: is blocking party already
  captured on the checklist item, or would it need to be derived from the reason
  text by a classifier?*

- **Day offsets are the source of truth, dates are derived.** `ageDays`,
  `daysSinceLastPayrollRun`, `daysInCurrentStage` and every ISO date in
  `data.js` are computed from an offset against today at module load, so the
  fixture does not rot. In production these would come the other way round.

- **A closed case is still a case.** `cases` includes a few `closed` records so
  the detail view has history. Only `status === 'open'` cases feed the score.

## Scoring edge cases

- **Accounts with no payroll history score cadence and volume at 60% credit.**
  A brand-new account has no cadence ratio and no prior-period baseline. Zero
  reads it as terminal, full credit reads it as thriving; both are wrong. 60%
  (`scoring.noPayrollHistory` in config) leaves onboarding and support to carry
  the band. — *Confirm: should a pre-first-payroll account be scored on this
  scale at all, or held out of the health model until first run?*

- **A dormant account with two empty 90-day windows scores volume at zero.**
  Distinguished from "no history" by whether the account has ever run payroll.
  Without this, the ghost account would fall into the no-history branch and be
  credited 60% for having no revenue at all.

- **Volume resuming from a zero baseline scores as growth.** If the prior 90-day
  window is empty but the trailing one is not, percent change is undefined;
  treated as the top tier rather than as a divide-by-zero.

- **Threshold boundaries resolve to the more generous tier.** The cadence table
  has no rule for exactly 1.5 and the volume table has a gap between "≥ 0%" and
  "−1% to −20%". Implemented as `ratio <= tier.maxRatio` and
  `changePct >= tier.minChangePct`, so 1.5 scores 18 and −0.5% scores 19.

- **`access_permissions` is excluded from the shared-theme signal.** The spec
  says three access-permission tickets is noise and two fringe disputes is a
  churn signal, so a raw theme count cannot be the trigger. Noise themes are a
  config list (`scoring.support.noiseThemes`); they still cost severity points,
  they just do not fire the −6 systemic penalty or P5. This is what makes
  account 5 vs account 6 a real test. — *Confirm the noise list with support —
  `integrations` may belong on it too.*

- **The systemic penalty applies once, not per theme.** An account with two
  concentrated themes is deducted 6, not 12.

- **The redistribution rule is general, not special-cased.** Any component that
  does not apply is dropped and its weight is spread proportionally across the
  rest. `steady_state` onboarding is the only case that fires today; an unknown
  onboarding stage would behave the same way rather than scoring zero.

- **Component scores are rounded to one decimal before summing**, so the
  displayed breakdown always adds up to the displayed total.

## Priority queue

- **The formula is `risk × value × urgency`.** Actionability and recency were
  dropped by decision, along with the `riskFloor` patch that compensated for
  `risk = 100 − healthScore` compressing at the top of the range. Two known
  consequences, both accepted rather than patched around: account 7 (renewal
  cliff, healthy on every signal) sorts below two accounts whose selected play
  is "no action", because a 1.5× on a risk of 1.8 cannot beat an unmultiplied
  risk of 7.7; and account 9 (ghost) now outranks account 10, because the 0.5
  actionability that used to hold a dormant account back is gone.

- **A play no longer affects rank, only what the CSM does about it.** The play
  library's `actionability` column is therefore unused and has been removed from
  config. P6 and P10 still say "no action needed" — they just no longer push the
  account down the queue, so a healthy, no-action account sorts purely on its
  residual risk.

- **`value` normalises against fixed anchors, not the current book.** Log-scaled
  between $100K and $25M rather than between the book's own min and max, so one
  account's numbers do not shift when another account changes.

- **New-account value is based on trailing volume, which is a known blind spot.**
  Account 4 is a stalled onboarding with a shoot booked and real contracted work,
  but zero trailing payroll, so its value multiplier floors at 0.5 and it ranks
  below larger accounts in better shape. A contracted-volume proxy would fix it;
  we chose not to add one, to keep the formula simple. — *Confirm: if this bites
  in practice, is expected or contracted volume available at signature to use
  instead?*

## Plays

- **P9 is evaluated before P1.** P1's trigger (cadence ratio > 1.5, no pipeline)
  strictly contains P9's (ratio > 3.0, no cases, no contact), so in the library's
  listed order P9 can never fire for the dormant account it exists to serve — the
  ghost would get a pipeline-check call instead of a win-back. Evaluation order
  is a config array; move `P9_WINBACK` back below `P1_PIPELINE_CHECK` to restore
  the literal order. — *Confirm with the CS lead: is a 3.5× dormant account a
  win-back or a pipeline conversation?*

- **"Activity looks normal" in P2 means cadence ratio ≤ 1.5.** The library states
  the condition in prose; pinned to the same threshold P1 uses so the two plays
  partition cleanly.

- **"Volume trending up" in P8 means ≥ +5%.** The library says only "trending
  up"; +5% avoids firing an expansion play on statistical noise.

- **"No contact" in P9 means ≥ 90 days since last CSM touch.** Unquantified in
  the library.

- **P6's "no shared theme concentration" uses the same noise-filtered theme
  count as P5**, so the two conditions are exact complements and no account can
  match both readings.

- **An account below 80 with no trigger match gets no play at all.** P10 is
  explicitly gated at ≥ 80, so it is not a catch-all. Such an account still
  ranks normally on risk × value × urgency; the detail view has to say plainly
  that the rules engine had nothing to offer.

- **A renewal already past still counts as urgent.** `daysToRenewal <= 45`
  includes negative values, so an overdue MSA keeps the 1.5× multiplier rather
  than silently dropping back to 1.0.

- **Ties in the queue break alphabetically by account name**, so the order is
  stable across runs.

- **Tiering is computed; promotion is not.** Tier cut-offs are applied in
  `priority.js` because the play library routes on them. The promotion triggers
  are captured in config but not executed — the play library puts the promotion
  job, response detection and audit logging on the core-build side, and none of
  them have a data source in a static mock.
