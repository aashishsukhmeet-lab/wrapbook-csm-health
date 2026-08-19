# Light configuration vs. core build

What I'd own and tune myself, versus what I'd hand to a Systems Architect.

## The test I used

Not "easy vs. hard." The line I drew is:

**Light configuration** — changing it is a *business judgment*. It has no schema,
no persisted state, and no integration surface. Getting it wrong is recoverable
by changing it back, and someone in CS can tell whether it's right by looking at
the output.

**Core build** — it needs data that doesn't exist yet, writes to a system of
record, runs on infrastructure, or fails in ways that aren't "the number was
wrong." Getting it wrong loses data or sends something to a customer.

Stated as a pattern: **the rule is configuration; the machinery that acts on the
rule is core build.** The play table is config. Sending the email is not. Tier
cut-offs are config. The job that promotes accounts across them is not.

## Light configuration — I'd own this

All of it lives in [`src/config.js`](src/config.js), and this is a demonstrable
property of the mock rather than a claim about intent:

- Every tunable value in the model is in that one file — component weights,
  cadence and volume tier tables, severity penalties, the systemic-theme
  penalty and its noise-theme exclusion list, case-ageing threshold, onboarding
  stage benchmarks, band cut-offs, the value-multiplier anchors, the renewal
  urgency window and bonus, the full play table with its trigger conditions and
  evaluation order, tier cut-offs, promotion trigger definitions, the AI system
  prompt, and the snooze duration.
- `scoring.js`, `plays.js` and `priority.js` contain **no tunable literals**.
  The only numbers in them are decimal-rounding helpers and percentage unit
  conversions. `risk = maxScore − healthScore` derives `maxScore` from the sum
  of the configured weights rather than hardcoding 100, so reweighting the model
  can't silently break the priority formula.
- `npm run verify` re-scores all ten accounts and re-ranks the book, and exits
  non-zero if any account lands in the wrong band or the ranking requirements
  break. A CS lead can retune a weight and immediately see whether they've
  broken the model — the guardrail travels with the config.

**The one call worth defending:** the play *trigger conditions* are in config,
as predicate functions. Functions feel like code. But "volume down more than 40%
while activity looks normal" is a business rule, and both of its thresholds are
named values in the same file a few lines above. In a real CS stack this is a
custom metadata row with a formula field and an evaluation-order column; I
modeled it as a predicate because JavaScript has no metadata layer. The boundary
is identical — a CS lead changes the condition, nobody ships code.

## Core build — hand to the Systems Architect

**Data the model depends on and does not have:**

1. **Rolling 90-day payroll volume and per-account historical cadence**, computed
   from payroll records. `historicalCadenceDays` — the median gap between an
   account's own projects — is the single most important field in the model. It
   is what separates "between shows" from "leaving," and the entire thesis rests
   on it being correct. Everything else degrades gracefully; this doesn't.
2. **Case-theme classification.** Theme drives the systemic-support signal and
   the P5 trigger. Free-text subjects can't be counted on.
3. **Blocking party on onboarding checklist items.** *This one the build
   surfaced.* P3 and P4 branch on whether a blocked item is the customer's fault
   or Wrapbook's, and the entity model only gives free-text `blockedReason`. I
   added a `blockedSide` enum to make the mock work. Making it real is either a
   required picklist at data entry — a **process** change, not just a schema
   change — or a classifier. Worth raising with CS early, because the process
   version is cheap and the classifier version is not.
4. **Contracted or expected payroll volume.** *Also surfaced by building.* The
   value multiplier uses trailing 12-month volume, which is $0 for an account
   that hasn't run payroll yet. Account 4 in the mock is a stalled onboarding
   with a shoot booked in 18 days that ranks 6th partly because of this. There
   is no field for expected volume in the entity model.

**Machinery:**

5. **Scheduled recalculation** of scores across the book.
6. **Write-back of snooze and CSM-touch events** into the system of record.
7. **Automated send infrastructure and sequencing** for the plays routed
   "Automated → CSM."
8. **Response detection**, without which the promotion trigger "an automated play
   runs twice with no response" cannot be evaluated.
9. **The promotion job** that moves Tier 2/3 accounts into the human queue.
10. **Play-outcome audit logging** — which play fired on which account, and what
    happened.

## What the mock proves, and what it doesn't

It proves the configuration boundary holds. Every number is in one file, the
engines have none, and a test fails if tuning breaks the model.

It does not prove the write-back boundary, because nothing in the mock persists.
Snooze lives in React state and disappears on refresh. That's deliberate — it
marks precisely where the system-of-record integration goes, and it's the
cleanest example of the split: *deciding* to snooze for 14 days is configuration
(`ui.snoozeDurationDays`), *recording* that decision somewhere durable is core
build.

Tiering is computed in the mock; promotion is not. The promotion triggers exist
as config values that nothing evaluates, because three of the four need data
sources (#8 above) that a static fixture can't fake. That gap is visible in the
code on purpose.

## One recommendation on sequencing

If the core-build items get prioritized in the order above, **audit logging
(#10) will land last, and it should land first.**

Every weight, threshold and cut-off in `config.js` is currently a hypothesis. I
picked 25/25/15/20/15 for the component weights because they felt proportionate,
not because anything told me they predict churn. The config layer only creates
value if someone can learn what to set it to — and that requires knowing which
plays fired, on which accounts, and what happened next. Without outcome logging,
a CS lead can tune the model freely and will never find out whether any of it
worked.

Ship the logging with the first version of the scoring job, even before the
automated sends exist. It is the cheapest item on the core-build list and the
one everything else compounds on.
